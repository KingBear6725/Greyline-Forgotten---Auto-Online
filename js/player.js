'use strict';
// Greyline - the soldier: first-person movement on foot, stances, diving prone, climbing, wading and swimming,
// (fly = held still while a cutscene shows you from outside).
(function (G) {
  const { sm, clamp } = G;
  const EYE = [1.7, 1.05, 0.38];        // standing, crouched, prone
  const SPEED = [4.5, 2.25, 1.0];      // walking, crouched, prone: about 15% quicker than before
  const SPRINT = 9.4, CLIMB_MAX = 2.5;
  const ROCK_STEP = 0.5;                // how high a part of a rock you walk up onto; anything higher stops you

  // Player preferences, saved between sessions by main.js.
  G.settings = { sens: 1, invert: false, crouchToggle: true, sprintToggle: false, difficulty: 'normal' };

  G.Player = class {
    constructor(world) {
      this.world = world;
      this.x = world.spawn.x; this.z = world.spawn.z; this.y = world.heightAt(this.x, this.z);
      this.yaw = world.spawn.yaw; this.pitch = 0;
      this.vx = 0; this.vy = 0; this.vz = 0;
      this.onGround = true; this.swimming = false; this.fly = false; this.sprinting = false;
      this.stance = 0; this.roll = 0; this.kick = 0; this.dip = 0; this.mantle = null;
      this.onLadder = -1; this.ladderCd = 0; this.load = 0;
      this.stamina = 100; this.rest = 0; this.eye = EYE[0]; this.bob = 0; this.bobY = 0; this.depth = 0;
      this.viewOff = 0; this.viewV = 0; this.gx = 0; this.gz = 0; this.scrT = 0;      // the view's own smooth ride over the ground (see _ride), and the slope underfoot
    }
    look(dx, dy) {
      const s = G.settings, k = 0.0023 * s.sens;
      this.yaw += dx * k;
      this.pitch = clamp(this.pitch - dy * k * (s.invert ? -1 : 1), -1.5, 1.5);
    }
    eyeY() { return this.y + this.viewOff + this.eye + this.bobY * (G.settings.bob === undefined ? 1 : G.settings.bob) - this.dip; }

    toggleStance(s) {
      this.cramped = 0; if (this.swimming || this.mantle || this.fly || this.diveT > 0) return;
      if (this.slideT > 0) { this.slideT = 0; if (s === 1) { this.stance = this.canStand(0) ? 0 : 1; return; } }
      let n = this.stance === s ? 0 : s;
      // Getting up under a low roof, a table or a pipe: only as high as there is room for.
      if (n < this.stance && !this.canStand(n)) { n = n === 0 && this.stance === 2 && this.canStand(1) ? 1 : this.stance; if (n === this.stance) this.cramped = 1; }
      this.stance = n;
    }
    // Is there head room to stand (0) or crouch (1) just here?
    canStand(s) { return this._roofAbove(this.x, this.z, this.y) - this.y > EYE[s] + 0.12; }
    // Crouch while sprinting: drop and slide on your hip into cover, keeping your speed for a moment (longer downhill).
    slide() {
      if (!this.sprinting || !this.onGround || this.swimming || this.mantle || this.onLadder >= 0 || this.depth > 0.3 || this.slideT > 0 || this.slideCd > 0 || this.stamina < 10) return false;
      const sp = Math.hypot(this.vx, this.vz); if (sp < 6) return false;
      const k = Math.max(sp, 8.8) / sp;
      this.vx *= k; this.vz *= k; this.slideT = 0.95; this.slideCd = 0.6; this.stance = 1; this.sprinting = false;
      this.stamina = Math.max(0, this.stamina - 9); this.rest = 0.9;
      if (this.onSlide) this.onSlide(this);
      return true;
    }
    // Going prone from a sprint throws you forward onto the ground. True if it happened.
    dive() {
      if (!this.sprinting || !this.onGround || this.swimming || this.mantle || this.onLadder >= 0 || this.depth > 0.3) return false;
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      this.vx = sy * 7.5; this.vz = -cy * 7.5; this.vy = 2.4; this.onGround = false; this.stance = 2; this.sprinting = false; this.diveT = 0.75; this.stamina = Math.max(0, this.stamina - 8); this.rest = 1;
      return true;
    }

    // Height of whatever is underfoot: the terrain, or the top of a climbable rock if we are above it.
    _floor(x, z, y) {
      let f = this.world.heightAt(x, z);
      if (this.world.veg) f = Math.max(f, this.world.veg.rockFloor(x, z, y + ROCK_STEP));
      // Floors, roofs, decks, steps and crates: stand on any box whose top is no more than a step above the feet.
      const bl = this._boxes(x, z);
      if (bl) {
        const S = this.world.solids;
        for (let q = 0; q < bl.length; q++) {
          const o = bl[q], top = S[o + 7];
          if (top <= f || y < top - 0.62) continue;
          const dx = x - S[o], dz = z - S[o + 1], c = S[o + 4], s = S[o + 5];
          if (Math.abs(dx * c + dz * s) <= S[o + 2] && Math.abs(-dx * s + dz * c) <= S[o + 3]) f = top;
        }
      }
      if (this.world.pontoon) { const t = this.world.pontoon(x, z); if (t > f && y >= t - 0.62) f = t; }          // (0.26: before, you sank through a floating pontoon)
      return f;
    }
    _boxes(x, z) { const g = this.world.solidGrid; return g ? g.get(((z / 16) | 0) * G.GW + ((x / 16) | 0)) || null : null; }

    // Ladders: walk into the bottom, or step off the top, to get on. W climbs (or descends if looking down),
    // S descends, Space lets go. Returns true while on a ladder.
    _ladder(dt, inp) {
      const L = this.world.ladders;
      if (!L || !L.length) return false;
      if (this.ladderCd > 0) { this.ladderCd -= dt; this.onLadder = -1; return false; }
      let i = this.onLadder;
      if (i < 0) {
        for (let k = 0; k < L.length; k += 6) {
          const dx = this.x - L[k], dz = this.z - L[k + 1];
          if (dx * dx + dz * dz > 0.49 || this.y < L[k + 2] - 0.3 || this.y > L[k + 3] + 0.15) continue;
          const facing = Math.sin(this.yaw) * L[k + 4] - Math.cos(this.yaw) * L[k + 5], atTop = this.y > L[k + 3] - 0.3;
          if ((!this.onGround && !atTop) || (!this.onGround && this.vy < -0.5) || (!atTop && inp.fwd > 0 && facing > 0.3) || (atTop && this.onGround && inp.fwd < 0 && facing > 0.3)) { i = k; break; }
        }
        if (i < 0) return false;
        this.onLadder = i;
      }
      const y0 = L[i + 2], y1 = L[i + 3], ex = L[i + 4], ez = L[i + 5], k = Math.min(1, dt * 10);
      this.x += (L[i] - ex * 0.34 - this.x) * k; this.z += (L[i + 1] - ez * 0.34 - this.z) * k;
      const dir = inp.fwd > 0 ? (this.pitch < -0.45 ? -1 : 1) : inp.fwd < 0 ? -1 : 0;
      this.y += dir * 1.7 * dt; this.vx = this.vy = this.vz = 0;              // hand over hand, the gun slung
      this.onGround = false; this.stance = 0; this.sprinting = false; this.swimming = false;
      if (dir > 0 && this.y >= y1) { this.x = L[i] + ex * 0.8; this.z = L[i + 1] + ez * 0.8; this.y = y1; this.onGround = true; this.onLadder = -1; }
      else if (dir < 0 && this.y <= y0) { this.y = y0; this.onGround = true; this.onLadder = -1; this.x = L[i] - ex * 0.6; this.z = L[i + 1] - ez * 0.6; }
      else if (inp.jumpPressed) { this.onLadder = -1; this.ladderCd = 0.6; this.vx = -ex * 3; this.vz = -ez * 3; this.vy = 1.5; }
      this.y = Math.max(y0, Math.min(y1, this.y));
      this.eye += (EYE[0] - this.eye) * Math.min(1, dt * 10);
      this.roll = 0; this.dip *= 1 - Math.min(1, dt * 7);
      this.bob += dt * Math.abs(dir) * 7; this.bobY = dir ? Math.sin(this.bob) * 0.03 : this.bobY * 0.9;
      this.kick += (0 - this.kick) * Math.min(1, dt * 5);
      return true;
    }

    // Look for a ledge or rock just ahead that is too high to walk up but low enough to climb.
    _tryMantle(col, dry, maxR) {
      const w = this.world, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), reach = maxR !== undefined ? maxR : CLIMB_MAX + (this.swimming ? 1.1 : 0);
      for (let d = 0.5; d < 2.0; d += 0.2) {
        const tx = this.x + sy * d, tz = this.z - cy * d;
        let ft = w.heightAt(tx, tz), rock = false, blocked = false;
        if (col) for (let i = 0; i < col.length; i += 4) { const ddx = tx - col[i], ddz = tz - col[i + 1], r = col[i + 2] + 0.25; if (ddx * ddx + ddz * ddz < r * r) blocked = true; }
        // (a rock: only up onto a part of it with room to stand)
        if (w.veg) { const top = w.veg.rockFloor(tx, tz, 1e9); if (top > ft) { const p = w.veg.rockPush(tx, tz, 0.3, top + ROCK_STEP, top + 1.7); if (top - this.y > reach || Math.hypot(p.x - tx, p.z - tz) > 0.12) blocked = true; else { ft = top; rock = true; } } }
        // Crates, sandbags, low walls and ledges of buildings can be climbed; anything taller blocks.
        const bl = this._boxes(tx, tz);
        if (bl) {
          const S = w.solids;
          for (let q = 0; q < bl.length; q++) {
            const o = bl[q], ddx = tx - S[o], ddz = tz - S[o + 1], c = S[o + 4], s = S[o + 5];
            if (Math.abs(ddx * c + ddz * s) > S[o + 2] || Math.abs(-ddx * s + ddz * c) > S[o + 3]) continue;
            const y0 = S[o + 6], y1 = S[o + 7];
            if (y1 - this.y > reach) { if (y0 < this.y + reach + 1.6) blocked = true; }
            else if (y1 > ft) { ft = y1; rock = true; }
          }
        }
        if (w.pontoon) { const t = w.pontoon(tx, tz); if (t > ft) { ft = t; rock = true; } }          // (out of the water onto a pontoon)
        if (blocked) continue;
        const rise = ft - this.y;
        // A terrain ledge must be steep in front and flat enough on top to stand on.
        if (rise > 0.45 && rise <= reach && (rock || (rise / d > 0.75 && w.slopeAt(tx, tz) < 0.95)) && w.waterAt(tx, tz) - ft < 0.5) {
          // no climbing up into a gap you could not even crouch in (under a roof, a shelf, a low ceiling)
          const room = this._roofAbove(tx, tz, ft) - ft;
          if (room < EYE[1] + 0.12) continue;
          // A fence or a thin wall no higher than your chest, with open ground just past it: over it in one go.
          if (rock && rise <= 1.35 && !this.swimming) {
            const bx = tx + sy * 0.85, bz = tz - cy * 0.85, fb = this._floor(bx, bz, this.y + 0.5);
            let wall = false; const bb = this._boxes(bx, bz);
            if (bb) { const S = w.solids; for (const o of bb) { const ddx = bx - S[o], ddz = bz - S[o + 1], c = S[o + 4], s = S[o + 5]; if (Math.abs(ddx * c + ddz * s) > S[o + 2] + 0.3 || Math.abs(-ddx * s + ddz * c) > S[o + 3] + 0.3) continue; if (S[o + 7] > fb + 0.6 && S[o + 6] < fb + 1.8) wall = true; } }
            if (w.veg && w.veg.rockPush(bx, bz, 0.3, fb + ROCK_STEP, fb + 1.7).hit) wall = true;
            if (!wall && ft - fb > 0.4 && this._roofAbove(bx, bz, fb) - fb > EYE[0] + 0.12 && Math.abs(fb - this.y) < 1.2 && w.waterAt(bx, bz) - fb < 0.5) {
              if (dry) return { x: bx, y: fb, z: bz, vault: true };
              this.mantle = { t: 0, dur: 0.5 + rise * 0.12, x0: this.x, y0: this.y, z0: this.z, x1: bx, y1: fb, z1: bz, vault: true, yp: ft + 0.2, ex: tx, ey: ft, ez: tz };
              this.stamina = Math.max(0, this.stamina - 5); this.rest = 0.8; return true;
            }
          }
          if (dry) return { x: tx, y: ft, z: tz, vault: false };
          this.mantle = { t: 0, dur: (0.36 + rise * 0.22) * 1.3 * (this.swimming ? 1.3 : 1), x0: this.x, y0: this.y, z0: this.z, x1: tx, y1: ft, z1: tz, ex: tx, ey: ft, ez: tz, st: room < EYE[0] + 0.12 ? 1 : 0 };
          this.stamina = Math.max(0, this.stamina - 6 - rise * 3); this.rest = 1.0;
          return true;
        }
      }
      return false;
    }

    // The underside of the lowest roof, floor or beam above a point (for flying into a ceiling).
    _roofAbove(x, z, y) {
      const bl = this._boxes(x, z); if (!bl) return 1e9; const S = this.world.solids; let r = 1e9;
      for (const o of bl) { const y0 = S[o + 6]; if (y0 < y + 0.5 || y0 >= r) continue; const c = S[o + 4], s = S[o + 5], dx = x - S[o], dz = z - S[o + 1]; if (Math.abs(dx * c + dz * s) <= S[o + 2] + 0.25 && Math.abs(-dx * s + dz * c) <= S[o + 3] + 0.25) r = y0; }
      return r;
    }
    update(dt, inp, chunks) { const y0 = this.y, g0 = this.onGround; this._move(dt, inp, chunks); this._ride(dt, y0, g0); }
    // The ground is made of flat 4 m facets, and on a hill every edge between two of them would jolt the view. The eye
    // keeps its own steady climbing speed instead and eases onto the new slope; a step or a kerb is eased over as well.
    _ride(dt, y0, g0) {
      const dy = this.y - y0;
      if (Math.abs(dy) > 1.2) { this.viewOff = this.viewV = 0; return; }              // put somewhere else
      if (this.onGround && g0 && !this.mantle) {
        const v = dy / dt, step = Math.abs(v) > 1.5 + Math.hypot(this.vx, this.vz) * 1.7;
        this.viewOff -= dy;
        if (!step) this.viewV += (v - this.viewV) * (1 - Math.exp(-dt * 11));
        this.viewOff += this.viewV * dt; this.viewOff *= Math.exp(-dt * 7);
      } else { this.viewV = this.vy; this.viewOff *= Math.exp(-dt * 9); }
      const m = Math.min(0.35, this.eye * 0.4); this.viewOff = clamp(this.viewOff, -m, m);
    }
    _move(dt, inp, chunks) {
      const w = this.world, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      let dx = sy * inp.fwd + cy * inp.side, dz = -cy * inp.fwd + sy * inp.side;
      const dl = Math.hypot(dx, dz); if (dl > 1) { dx /= dl; dz /= dl; }
      const lim = G.WORLD - 10;

      // (held still while being shown boarding the helicopter at the end)
      if (this.fly) { this.vx = this.vy = this.vz = 0; return; }

      const col = chunks && chunks.trunksAt(this.x, this.z);

      // Mid-climb: the body is carried up and over, no other control.
      if (this.mantle) {
        const m = this.mantle; m.t += dt / m.dur;
        if (m.vault) {
          // hands on the top, legs swung over, down the far side
          const t = Math.min(1, m.t), base = m.y0 + (m.y1 - m.y0) * sm(0.45, 1, t);
          this.x = m.x0 + (m.x1 - m.x0) * t; this.z = m.z0 + (m.z1 - m.z0) * t; this.y = base + Math.max(0, (m.yp - base) * Math.sin(Math.PI * Math.min(1, t * 1.15)));
        } else {
          const up = sm(0, 0.7, m.t), fw = sm(0.35, 1, m.t);
          this.x = m.x0 + (m.x1 - m.x0) * fw; this.z = m.z0 + (m.z1 - m.z0) * fw; this.y = m.y0 + (m.y1 - m.y0) * up;
        }
        this.vx = this.vy = this.vz = 0; this.sprinting = false; this.swimming = false;
        this.dip = Math.sin(Math.min(1, m.t) * Math.PI) * 0.25; this.bobY = 0;
        this.eye += (EYE[1] - this.eye) * Math.min(1, dt * 8);
        if (this.surfY !== undefined) this.eye = Math.max(this.eye, Math.min(EYE[0], this.surfY + 0.15 - this.y));          // (climbing out of the water: your head stays above it)
        this.roll = 0;
        this.diveT = 0; this.slideT = 0;
        if (m.t >= 1) { this.mantle = null; this.onGround = true; this.stance = m.st || 0; this.vy = 0; }
        return;
      }

      if (this._ladder(dt, inp)) { this.diveT = 0; this.slideT = 0; return; }

      // Water only counts if the feet are actually in it (not when crossing above it on a bridge or dock).
      const ground = w.heightAt(this.x, this.z), wl = w.waterAt(this.x, this.z), depth = this.depth = this.y < (this.surfY === undefined ? wl : Math.max(wl, this.surfY)) - 0.2 ? Math.max(0, wl - ground) : 0;
      const swim = this.swimming = depth > 1.35;
      if (!swim && depth < 0.5) this.under = 0;                 // (out of the water: the next swim starts at the surface)
      if (!swim) this.surfY = undefined;
      if (swim) this.stance = 0;
      else if (!G.settings.crouchToggle && this.stance !== 2 && !(this.slideT > 0)) this.stance = inp.crouchHeld || !this.canStand(0) ? 1 : 0;
      if (this.stance === 2 && depth > 0.3) this.stance = 1;

      // In a dive you are flying forward, then sliding to a stop on your front: no control until you are down.
      if (this.diveT > 0) { this.diveT -= dt; dx = 0; dz = 0; inp = Object.assign({}, inp, { jumpPressed: false, sprint: false }); }
      // Crouch held down while sprinting (hold-to-crouch): a slide, as with a tap in toggle mode.
      if (inp.crouchHeld && !this._ch && !G.settings.crouchToggle) this.slide();
      this._ch = inp.crouchHeld;
      if (this.slideCd > 0) this.slideCd -= dt;
      if (this.slideT > 0 && !swim) {
        this.slideT -= dt;
        // the slide carries on by itself: friction slows it, a downhill pulls it on, jump or a wall ends it
        inp = Object.assign({}, inp, { sprint: false });
        const sp0 = Math.hypot(this.vx, this.vz);
        if (this.slideT <= 0 || sp0 < 2.2 || !this.onGround && this.vy < -3 || depth > 0.3) this.slideT = 0;
      }
      const moving = dl > 0.1 && !(this.diveT > 0), wantSprint = inp.sprint && inp.fwd > 0 && moving && !inp.ads && !(this.slideT > 0);
      if (wantSprint && this.stance > 0) { if (this.canStand(0)) this.stance = 0; else inp = Object.assign({}, inp, { sprint: false }); }
      this.sprinting = wantSprint && inp.sprint && this.stamina > 1;
      // A heavier load of weapons tires you faster and slows you down a little.
      const chill = this.chill || 0;                             // wet and cold: you tire sooner and recover slower
      if (this.sprinting) { this.stamina = Math.max(0, this.stamina - (swim ? 8 : 3.4) * (this.staK || 1) * (1 + this.load / 22) * (1 + 0.45 * chill) * dt); this.rest = 1.2; }
      else if (this.rest > 0) this.rest -= dt;
      else this.stamina = Math.min(100, this.stamina + (moving ? 9 : this.stance ? 20 : 16) * (1 - 0.5 * chill) * dt);

      let speed = (this.sprinting ? SPRINT : SPEED[this.stance]) * (1 - 0.011 * Math.max(0, this.load - 5)) * (1 - (this.slow || 0));      // slow = mud or snow underfoot
      if (this.devFly) speed = inp.sprint ? 28 : 11;
      if (swim) speed = this.sprinting ? 2.5 : 1.7;
      else if (depth > 0.2) speed *= 1 - 0.55 * Math.min(1, depth / 1.35);

      // Acceleration: quick to start, a touch slower to stop, with only a little control in the air.
      const accel = this.diveT > 0 ? (this.onGround ? 3.2 : 0) : this.onGround || swim || this.devFly ? (moving ? 9 : 12) : 1.8, k = Math.min(1, dt * accel);
      if (this.slideT > 0) {
        // sliding: no steering but a touch, the ground slows you, a slope pulls you
        const f = Math.exp(-dt * (this.onGround ? 1.5 : 0.2)); this.vx *= f; this.vz *= f;
        if (this.onGround) { this.vx -= this.gx * 6 * dt; this.vz -= this.gz * 6 * dt; this.slideT += Math.max(0, -(this.vx * this.gx + this.vz * this.gz)) * dt * 0.12; }
        this.vx += dx * 0.8 * dt; this.vz += dz * 0.8 * dt;
      } else { this.vx += (dx * speed - this.vx) * k; this.vz += (dz * speed - this.vz) * k; }

      // Steep ground slows you uphill. However steep, you can always scramble up it slowly (hands busy: no shooting);
      // stop pushing on the very steepest ground and you slide back down.
      let scr = false; this.sliding = false;
      if (this.onGround && !swim && !this.devFly) {
        const e = 0.6, gx = (w.heightAt(this.x + e, this.z) - w.heightAt(this.x - e, this.z)) / (2 * e), gz = (w.heightAt(this.x, this.z + e) - w.heightAt(this.x, this.z - e)) / (2 * e), gk = Math.min(1, dt * 12);
        this.gx += (gx - this.gx) * gk; this.gz += (gz - this.gz) * gk;             // (eased, so crossing from one facet to the next does not jerk you)
        const sl = Math.hypot(this.gx, this.gz);
        if (sl > 0.5 && ground >= this.y - 0.05) {
          const ux = this.gx / sl, uz = this.gz / sl, up = this.vx * ux + this.vz * uz, climbing = moving && up > 0.15;
          if (up > 0) { const keep = Math.min(up, 0.9), cut = (up - keep) * sm(0.55, 1.15, sl); this.vx -= ux * cut; this.vz -= uz * cut; }
          if (sl > 1.15 && !climbing) { const s2 = Math.min(9, (sl - 1.15) * 9) * dt * 6; this.vx -= ux * s2; this.vz -= uz * s2; }
          // Very steep and not climbing it: you lose your footing and slide down on your backside, quicker and quicker.
          this.sliding = sl > 1.25 && !climbing && -(this.vx * ux + this.vz * uz) > 1.5;
          if (this.sliding) { const dn = Math.min(8.5, -(this.vx * ux + this.vz * uz) + dt * 6 * (sl - 1)); const side = this.vx * -uz + this.vz * ux; this.vx = -ux * dn + -uz * side * 0.9; this.vz = -uz * dn + ux * side * 0.9; this.sprinting = false; }
          scr = climbing && sl > (this.scramble ? 0.75 : 0.9);
        }
      }
      // Hands on the slope or back on the gun: only once it has been one or the other for a moment, so your aim is not snatched away and given back.
      if (scr === this.scramble) this.scrT = 0; else if ((this.scrT += dt) > (scr ? 0.15 : 0.3)) { this.scramble = scr; this.scrT = 0; }

      // Jump, stand up, or climb. Space while crouched or prone stands you up first.
      if (inp.jumpPressed && this.slideT > 0) { this.slideT = 0; if (this.canStand(0)) { this.stance = 0; this.vy = 5.2; this.onGround = false; this.jy = this.y; } }
      else if (inp.jumpPressed) {
        if (this.stance > 0) { if (this.canStand(0)) this.stance = 0; else if (this.stance === 2 && this.canStand(1)) this.stance = 1; }
        else if ((this.onGround || swim) && this.stamina > 8 && this._tryMantle(col)) return;
        else if (this.onGround && this.stamina > 5) { this.vy = 6.4; this.stamina -= 5; this.rest = 0.8; this.onGround = false; this.jy = this.y; this.grabT = 0; }
      }
      // Jump at a ledge and keep Jump held: catch the edge at the top of the jump and pull yourself up.
      else if (inp.jump && !this.onGround && !swim && this.jy !== undefined && this.vy < 2.5 && this.vy > -5 && inp.fwd > 0 && this.stamina > 8 && (this.grabT = (this.grabT || 0) - dt) <= 0) {
        this.grabT = 0.08;
        const r = Math.min(CLIMB_MAX, this.jy + CLIMB_MAX + 0.45 - this.y);
        if (r > 0.45 && this._tryMantle(col, false, r)) return;
      }
      if (this.onGround) this.jy = undefined;

      let nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
      // Tree trunks are solid. Rocks are solid just as they are drawn: a low part is stepped onto, a high one stops you.
      if (col) for (let i = 0; i < col.length; i += 4) {
        const cx = nx - col[i], cz = nz - col[i + 1], r = col[i + 2] + 0.3, d2 = cx * cx + cz * cz;
        if (d2 < r * r && d2 > 1e-6) { const d = Math.sqrt(d2); nx = col[i] + cx / d * r; nz = col[i + 1] + cz / d * r; }
      }
      if (chunks) { const p = chunks.rockPush(nx, nz, 0.3, this.y + ROCK_STEP, this.y + this.eye + 0.15); nx = p.x; nz = p.z; }
      // Walls and other solid boxes: pushed out sideways unless the box is low enough to step onto,
      // or overhead (a lintel, a roof, a barrier you are crawling under), which only stops a jump.
      const bl = this._boxes(nx, nz);
      if (bl) {
        const S = w.solids, bodyH = this.eye + 0.15, over = Math.min(1.2, bodyH - 0.1), PR = 0.3;
        // On stairs the tread you are stepping onto counts as your footing, so the tread after it is still only a step up
        // (otherwise the second tread ahead reads as a wall and you stick halfway up a steep flight).
        const foot = this.onGround ? Math.max(this.y, Math.min(this.y + 0.62, this._floor(nx, nz, this.y))) : this.y;
        for (let pass = 0; pass < 2; pass++) for (let q = 0; q < bl.length; q++) {
          const o = bl[q], y0 = S[o + 6], y1 = S[o + 7];
          if (foot >= y1 - 0.62 || this.y + bodyH <= y0) continue;
          const c = S[o + 4], s = S[o + 5], ddx = nx - S[o], ddz = nz - S[o + 1], lx = ddx * c + ddz * s, lz = -ddx * s + ddz * c, hx = S[o + 2], hz = S[o + 3];
          if (y0 >= this.y + over) { if (this.vy > 0 && Math.abs(lx) < hx + PR && Math.abs(lz) < hz + PR) this.vy = 0; continue; }
          const qx = lx < -hx ? -hx : lx > hx ? hx : lx, qz = lz < -hz ? -hz : lz > hz ? hz : lz, ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez;
          if (d2 >= PR * PR) continue;
          let px, pz;
          if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (PR - d) / d; px = ex * k; pz = ez * k; }
          else { const ax = hx - Math.abs(lx), az = hz - Math.abs(lz); if (ax < az) { px = (lx < 0 ? -1 : 1) * (ax + PR); pz = 0; } else { px = 0; pz = (lz < 0 ? -1 : 1) * (az + PR); } }
          nx += px * c - pz * s; nz += px * s + pz * c;
        }
      }
      // Vehicles are solid too, wherever they currently are.
      const DY = w.dyn;
      if (DY) for (let o = 0; o < DY.length; o += 8) {
        if (this.y >= DY[o + 7] - 0.3 || this.y + 1.7 <= DY[o + 6] || Math.abs(DY[o] - nx) > 5 || Math.abs(DY[o + 1] - nz) > 5) continue;
        const c = DY[o + 4], s = DY[o + 5], ddx = nx - DY[o], ddz = nz - DY[o + 1], lx = ddx * c + ddz * s, lz = -ddx * s + ddz * c, hx = DY[o + 2], hz = DY[o + 3], PR = 0.3;
        const qx = lx < -hx ? -hx : lx > hx ? hx : lx, qz = lz < -hz ? -hz : lz > hz ? hz : lz, ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez;
        if (d2 >= PR * PR) continue;
        let px, pz;
        if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (PR - d) / d; px = ex * k; pz = ez * k; }
        else { const ax = hx - Math.abs(lx), az = hz - Math.abs(lz); if (ax < az) { px = (lx < 0 ? -1 : 1) * (ax + PR); pz = 0; } else { px = 0; pz = (lz < 0 ? -1 : 1) * (az + PR); } }
        nx += px * c - pz * s; nz += px * s + pz * c;
      }
      this.x = clamp(nx, 10, lim); this.z = clamp(nz, 10, lim);

      const g2 = this._floor(this.x, this.z, this.y), wl2 = w.waterAt(this.x, this.z);
      if (!this.devFly && wl2 - g2 > 1.35) {
        // swimming: hold crouch to dive under, jump to come up; let go and you float back up
        const room = Math.max(0, wl2 - g2 - 1.75);
        if (inp.crouchHeld && room > 0.3) this.under = Math.min(room, (this.under || 0) + dt * 1.7);
        else this.under = Math.max(0, (this.under || 0) - dt * (inp.jump ? 2.6 : 0.9));
        // you ride the swell, as the boats do: surfY is the water's height right where you are
        const s0 = swim ? this.surfY : undefined; this.surfY = G.Sea ? G.Sea.at(this.x, this.z, wl2, wl2 - g2) : wl2;
        if (s0 !== undefined && Math.abs(this.surfY - s0) < 0.5) this.y += this.surfY - s0;          // (straight up and down with it: any lag and a fast wave goes over your head)
        const target = this.surfY - 1.5 - Math.min(this.under || 0, room);
        this.y += (target - this.y) * Math.min(1, dt * 6); if (this.y < g2) this.y = g2;
        this.vy = 0; this.onGround = false;
      } else if (this.devFly) {
        // dev mode: flying, but still solid. Space climbs, C sinks, nothing falls; walls, roofs and the ground still stop you.
        const want = (inp.jump ? 1 : 0) - (inp.crouchHeld ? 1 : 0); this.vy += (want * (inp.sprint ? 22 : 9) - this.vy) * Math.min(1, dt * 6);
        let ny = this.y + this.vy * dt; const roof = this._roofAbove ? this._roofAbove(this.x, this.z, this.y) : 1e9; if (ny + this.eye + 0.15 > roof) { ny = roof - this.eye - 0.15; this.vy = 0; }
        if (ny <= g2) { ny = g2; if (this.vy < 0) this.vy = 0; } this.y = ny; this.onGround = this.y - g2 < 0.05; this.stance = 0;
      } else {
        const was = this.onGround, fall = -this.vy;
        this.vy -= 22 * dt; this.y += this.vy * dt;
        if (this.y <= g2) {
          this.y = g2; this.vy = 0; this.onGround = true;
          if (!was && fall > 3) this.dip = Math.min(0.45, 0.06 + (fall - 3) * 0.035);
          if (!was && this.onLand) this.onLand(fall, this);
        }
        else if (was && this.vy <= 0 && this.y - g2 < 0.4) { this.y = g2; this.vy = 0; this.onGround = true; }
        else this.onGround = false;
      }

      // Camera feel: stance height, footstep bob, landing dip and a slight widening when sprinting.
      this.eye += ((this.slideT > 0 ? 0.82 : EYE[this.stance]) - this.eye) * Math.min(1, dt * (this.diveT > 0 || this.slideT > 0 ? 11 : this.stance === 2 ? 6 : 10));
      if (this.diveT > 0 && this.onGround && this.vy === 0 && !this.landed) { this.landed = true; this.dip = 0.22; }
      if (!(this.diveT > 0)) this.landed = false;

      this.dip *= 1 - Math.min(1, dt * 7);
      this.kick += ((this.sprinting ? 1 : 0) - this.kick) * Math.min(1, dt * 5);
      const sp = Math.hypot(this.vx, this.vz);
      let sway = 0;
      this.strokeK = (this.strokeK || 0) + ((swim && sp > 0.4 ? 1 : 0) - (this.strokeK || 0)) * Math.min(1, dt * 4);
      if (swim) {
        // swimming: a stroke every two seconds or so; you rise on the pull and settle in the glide (the arms: f-phys.js)
        if (sp > 0.4) this.bob += dt * (4.5 + sp * 1.25);
        this.bobY += (Math.cos(this.bob * 0.5 - 3) * 0.05 * this.strokeK - this.bobY) * Math.min(1, dt * 10);
      } else if (this.onGround && sp > 0.4 && moving && !(this.slideT > 0)) {                            // only your own steps bob the view, not sliding down a slope
        this.bob += dt * (4.5 + sp * 1.25);
        const amp = (this.sprinting ? 0.07 : 0.042) * Math.min(1, sp / 3) * (this.stance === 2 ? 0.4 : 1) * (1 - 0.5 * sm(0.3, 1, Math.hypot(this.gx, this.gz)));      // shorter, softer steps on a hillside
        this.bobY = Math.sin(this.bob * 2) * amp; sway = Math.sin(this.bob) * amp * 0.25;
      } else this.bobY *= 1 - Math.min(1, dt * 8);
      this.roll = sway;
    }
  };
})(window.G);
