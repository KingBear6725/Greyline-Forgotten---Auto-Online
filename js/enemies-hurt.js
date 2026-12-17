'use strict';
// Greyline - the militia: being hit and what follows (wounded, down, giving up), climbing into vehicles, your knife and takedowns, bodies, and following you as a prisoner.
// Part of G.Militia (enemies.js holds the rest), kept in its own file so a slip here cannot stop the whole game loading.
(function (G) {
  const { clamp, sm, DIFFS, DARK, SKIN, SIGHT, GUN_FOR, CALM, SNIPE_AIM, SNIPE_DMG, SAY, gauss, angDiff, lerp3 } = G._mil;
  G.addMethods(G.Militia, class {
    // A bullet, a blast or a blade from the player has hit this soldier. silent = a knife in the back: no cry, and nobody nearby is any the wiser.
    // by = another armed man who fired the round (a firefight between the militia and another group), not you.
    hit(e, dmg, head, p, hy, silent, by) {
      // On a machine that only draws the men nothing happens to him here: the hit goes to the host (which calls its own
      // hit() and sends back what came of it). Only the red burst is shown at once, so the shot feels as if it landed.
      if (this.ghost) {
        const hY = hy === undefined ? e.y + (head ? 1.6 : 1.2) : hy, bd = (p && Math.hypot(p.x - e.x, p.z - e.z)) || 1, bx = p ? e.x + (p.x - e.x) / bd * 0.3 : e.x, bz = p ? e.z + (p.z - e.z) / bd * 0.3 : e.z;
        this.fx.puff(bx, hY, bz, 5, head ? 1.1 : 0.8); this.fx.puff(bx, hY + 0.1, bz, 5, 0.5);
        if (this.onGhostHit) this.onGhostHit(e.idx, dmg, !!head, hy, !!silent);
        return;
      }
      if (!e.alive) return;                     // (a late hit from a guest on a man already dead: nothing more happens to him)
      // Body armour takes most of a rifle round to the chest; a heavy gunner's full armour takes more. Nothing covers the
      // face: a head shot always kills. Blasts and blades go round it.
      if (e.vest && !head && !silent && dmg < 95) dmg *= e.vest === 2 ? 0.22 : 0.42;
      e.hp -= head ? 9999 : dmg;
      // Hit hard but not killed: he goes down, crawls, and keeps shooting until he bleeds out or you finish him.
      // Hit hard but not killed, now and then: he goes down, crawls for cover, bandages himself and gets back into it.
      if (e.hp > 0 && e.hp < 40 && !e.wounded && !e.kind && !e.riding && !e.elev && !silent && !by && !e.fac && Math.random() < 0.3) { e.wounded = true; e.bleed = 45 + Math.random() * 30; e.hp = Math.max(e.hp, 12); e.state = 'down'; e.downT = 0; e.bandT = 0; e.surr = false; e.dcov = this.downCover(e, p); e.prone = false; }
      // A red burst where the round struck, on the side facing the shooter.
      const hY = hy === undefined ? e.y + (head ? 1.6 : 1.2) : hy, bd = Math.hypot(p.x - e.x, p.z - e.z) || 1, bx = e.x + (p.x - e.x) / bd * 0.3, bz = e.z + (p.z - e.z) / bd * 0.3;
      this.fx.puff(bx, hY, bz, 5, head ? 1.1 : 0.8); this.fx.puff(bx, hY + 0.1, bz, 5, 0.5);
      this.emit({ t: silent ? 'thump' : e.hp <= 0 ? 'die' : 'grunt', x: e.x, y: e.y + 1.5, z: e.z }, e);
      e.hitT = 0.35;
      // Knocked back a step by the hit, away from the shooter. A man still standing clutches where he was hit; one hit
      // in the legs drops to a knee for a moment.
      { const k = (head ? 0.5 : 1) * Math.min(dmg >= 90 ? 3 : 1.6, dmg / 40); e.stagX = -(p.x - e.x) / bd * k; e.stagZ = -(p.z - e.z) / bd * k; e.stagT = 0.3; }
      const rel = hy === undefined ? 1.2 : hy - e.y;
      if (e.hp > 0) { e.clutchT = 0.9; e.clutchY = clamp(rel, 0.5, 1.5); if (rel < 0.8 && !e.wounded) e.legT = 1.3; }
      if (e.hp <= 0) {
        e.alive = false; e.diedAt = this.time; e.speed = 0; if (!by && !e.fac) this.kills++; e.sleep = false; e.glint = 0;
        // The weapon falls from his hands and lies beside him.
        if (e.gun && !e.riding) { const a = e.yaw + (Math.random() - 0.5) * 2, s = Math.random() < 0.5 ? -1 : 1; e.drop = { x: e.x + Math.cos(e.yaw) * 0.7 * s + Math.sin(e.yaw) * 0.4, z: e.z + Math.sin(e.yaw) * 0.7 * s - Math.cos(e.yaw) * 0.4, yaw: a }; e.drop.y = this.floor(e.drop.x, e.drop.z, e.y + 0.5) + 0.04; }
        // An officer down: his men lose their nerve and their direction for a while.
        if (e.officer) { for (const o of this.list) if (o.alive && o !== e && !o.kind && Math.hypot(o.x - e.x, o.z - e.z) < 90) o.conf = 45; this.emit({ t: 'officer-down' }); }
        // Fall away from the shot, and lie along whatever slope they land on.
        e.deadT = 0; e.fall = Math.abs(angDiff(Math.atan2(p.x - e.x, -(p.z - e.z)), e.yaw)) < 1.571 ? 1 : -1;
        // How he goes down depends on the hit: a head shot and he crumples where he stands; a blast or a heavy round throws
        // him back, fast; hit in the legs he pitches forward onto his face; a knife and he is lowered down slowly.
        e.dieHow = silent ? 'slump' : head ? 'crumple' : dmg >= 90 ? 'thrown' : rel < 0.8 ? 'pitch' : 'fall'; e.deadRate = e.dieHow === 'thrown' ? 1 / 0.45 : e.dieHow === 'crumple' ? 1 / 0.9 : e.dieHow === 'slump' ? 1 / 1.2 : 1 / 0.75;
        if (e.dieHow === 'pitch') e.fall = -1; if (e.dieHow === 'thrown') { e.fall = Math.abs(angDiff(Math.atan2(p.x - e.x, -(p.z - e.z)), e.yaw)) < 1.571 ? 1 : -1; e.stagT = 0.45; }
        const hx = e.x - Math.sin(e.yaw) * 1.7 * e.fall, hz = e.z + Math.cos(e.yaw) * 1.7 * e.fall; e.tilt = -Math.atan2(this.floor(hx, hz, e.y + 0.5) - e.y, 1.7);
        if (e.kind === 1) { this.targetDead = true; this.huntT = 0; if (this.held === e) this.held = null; if (this.onTargetDown) this.onTargetDown(!!by); }
        // A body lying where it fell can be found later, unless his friends saw him go down (then they already know).
        e.found = false; e.hid = this.hiddenAt(e.x, e.z) ? 1 : 0; e.hide = false; e.silentK = !!silent;
        if (!silent) for (const o of this.list) if (o.alive && o !== e && Math.hypot(o.x - e.x, o.z - e.z) < 45 && o.kind === 0) { e.found = true; if (o.state === 'combat' || o.state === 'brawl' || (by && (o.fac | 0) !== (e.fac | 0))) continue; o.aw = Math.max(o.aw, 0.9); o.lk = { x: p.x, z: p.z }; if (!o.elev) { o.state = 'search'; o.searchT = 0; } }
      }
      if (this.netNote) this.netNote(e.hp > 0 ? 'h' : 'd', e, hY, p, !!silent, !!head);
      // Shoot a policeman or a watchman and his whole place turns on you.
      if (e.cop && !by && e.place) { if (!(e.place.angry > 0)) this.emit({ t: 'cops', place: e.place }); e.place.angry = 150; }
      if (e.hp <= 0) { /* dead: handled above */ } else if (e.state === 'down') { /* on the ground: see down() */ } else if (by && e.cop) { /* the police do not join a fight between bands */ } else if (by && by.alive !== undefined) { if (e.kind === 1) this.flee(e, by); else if (e.state !== 'combat' && e.state !== 'flee' && e.state !== 'held' && !e.riding) { e.foe = by; e.state = 'brawl'; e.losT = 0; e.lostT = 0; e.fireT = 0.5; } }
      else if (e.state !== 'combat') this.engage(e, p);
    }
    // Walking over to the vehicle he has been sent off in, then climbing in: up into the cab by the door, or for the
    // gunner of a gun truck, over the tailgate into the back.
    boardStep(e, dt) {
      const V = e.boardV, VS = this.vehicles;
      if (!V || V.hp <= 0 || V.burnt || !VS) { e.state = 'search'; e.searchT = 0; e.lk = e.lk || { x: e.x, z: e.z }; e.boardV = null; e.climbT = 0; return; }
      const c = Math.cos(V.yaw), s = Math.sin(V.yaw), gunner = e.boardI === 1 && V.def.gun && !V.def.armour;
      const lx = gunner ? 0 : (e.boardI % 2 ? 1 : -1) * (V.def.wid / 2 + 0.55), lz = gunner ? -(V.def.len / 2 + 0.55) : 0.4;
      const tx = V.x + c * lx + s * lz, tz = V.z + s * lx - c * lz;
      if (e.climbT > 0) {
        e.climbT += dt; e.speed = 0;
        this.turn(e, gunner ? V.yaw : Math.atan2(V.x - e.x, -(V.z - e.z)), 6, dt);
        if (gunner) { const k = Math.min(1, e.climbT / 1.0); e.y = this.floor(e.x, e.z, e.y + 0.3) + k * 0.95; const fx = Math.sin(V.yaw), fz = -Math.cos(V.yaw); if (e.climbT > 0.5) { e.x += fx * dt * 1.1; e.z += fz * dt * 1.1; } }
        if (e.climbT > 1.05) VS.boarded(V, e);
        return;
      }
      if (this.go(e, tx, tz, 3.8, dt) || Math.hypot(tx - e.x, tz - e.z) < 0.7 || (e.boardT += dt) > 40) { e.climbT = 0.01; e.speed = 0; }
    }
    // Somewhere close to crawl to, out of your sight: behind a wall, a crate, a rock. Null if there is nothing near.
    downCover(e, p) {
      const w = this.w, ey = (p.y || 0) + (p.eye || 1.6); let best = null, bd = 1e9;
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * 6.2832, r = 2 + (i % 3) * 1.8, x = e.x + Math.sin(a) * r, z = e.z - Math.cos(a) * r;
        if (!this.nav.free(x, z)) continue; const y = this.floor(x, z, e.y + 0.5); if (Math.abs(y - e.y) > 1) continue;
        if (w.los(p.x, ey, p.z, x, y + 0.5, z)) continue;
        if (r < bd) { bd = r; best = { x, z }; }
      }
      return best;
    }
    // Wounded on the ground: he crawls for cover, sits up and bandages himself, then gets back into the fight with what
    // he has left. Get close while he can see you and he puts his hands up instead; he stays that way.
    down(e, p, d, dt) {
      e.aim = 0; e.aimT = 0; e.downT += dt;
      if (!e.surr && p && d < 4.5 && e.vis > 0 && !p.dead) { e.surr = true; e.bandT = 0; e.bleed = 1e9; this.emit({ t: 'grunt', x: e.x, y: e.y + 0.6, z: e.z }); }
      if (e.surr) { if (p) this.turn(e, Math.atan2(p.x - e.x, -(p.z - e.z)), 2, dt); return; }
      if (!(e.bandT > 0)) {
        const c = e.dcov;
        if (c && Math.hypot(c.x - e.x, c.z - e.z) > 0.5 && e.downT < 16) { this.step(e, c.x, c.z, 0.45, dt); if ((e.dstk = e.stuck > 0.3 ? (e.dstk || 0) + dt : 0) > 1.5) e.dcov = null; }
        else { e.bandT = 6 + Math.random() * 2.5; e.dcov = null; }
        return;
      }
      if ((e.bandT -= dt) <= 0) {
        // patched up: on his feet again, weaker, and back to it
        e.bandT = 0; e.wounded = false; e.bleed = 1e9; e.hp = Math.max(e.hp, 30); e.state = 'post'; e.aw = Math.max(e.aw, 1); if (p) e.lk = { x: p.x, z: p.z }; this.engage(e, p || e.lk || { x: e.x, z: e.z });
      }
    }
    // Would a body lying here be hidden? Long grass, a thick bush, or deep shadow at night away from any light.
    hiddenAt(x, z) {
      if (this.grassAt(x, z) > 0.45) return true;
      const B = this.chunks && this.chunks.bushes && this.chunks.bushes(x, z); if (B) for (let i = 0; i < B.length; i += 4) if (Math.hypot(B[i] - x, B[i + 1] - z) < B[i + 2] + 0.6) return true;
      if ((this.night || 0) > 0.5) { const L = this.lightBuf; let lamp = false; if (L) for (let i = 0; i < L.n; i++) { const ax = L.lp[i * 4] - x, az = L.lp[i * 4 + 2] - z; if (ax * ax + az * az < L.lp[i * 4 + 3] * L.lp[i * 4 + 3] && G.inRoom(L, i, x, this.w.heightAt(x, z) + 0.4, z)) lamp = true; } if (!lamp) return true; }
      return false;
    }
    // How well the plants at a spot hide something lying on the ground: 0 = bare, 0.75 = deep grass.
    grassAt(x, z) { const w = this.w, w3 = this._g3 || (this._g3 = [0, 0, 0]); w.weightsAt(x, z, w3); let g = 0; for (let k = 0; k < w.nb; k++) g += w3[k] * w.biomes[k].grass.d * w.biomes[k].grass.h; return clamp(g * 6, 0, 0.75); }
    // Who the knife would reach right now, and whether there is a body at your feet (for the prompts on the HUD).
    reach(p) {
      const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw); let e = null, bd = 2.1;
      for (const o of this.list) { if (!o.alive || o.riding || o.state === 'held') continue; const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz); if (d > bd || Math.abs(o.y - p.y) > 1.4 || (d > 0.5 && (dx * fx + dz * fz) / d < 0.45)) continue; bd = d; e = o; }
      return e;
    }
    bodyNear(p) { for (const o of this.list) if (!o.alive && !o.riding && !o.sunk && o.deadT >= 1 && Math.abs(o.x - p.x) < 2.2 && Math.abs(o.z - p.z) < 2.2 && Math.hypot(o.x - p.x, o.z - p.z) < 2.2 && Math.abs(o.y - p.y) < 1.6) return true; return false; }
    // The knife (K). Whoever is within arm's reach in front of you: a man who has not noticed you, or whose back is
    // turned, dies without a sound; one who is facing you is cut and fights on. Returns 'kill', 'silent', 'cut' or null.
    // Would the knife be a silent takedown on whoever is in reach right now (unaware of you, or with his back turned)?
    silentReach(p) { const e = this.reach(p); if (!e) return null; const behind = Math.abs(angDiff(Math.atan2(p.x - e.x, -(p.z - e.z)), e.yaw)) > 1.75; return CALM[e.state] || e.state === 'suspect' && behind || (behind && (e.state !== 'combat' || e.vis <= 0)) ? e : null; }
    // takedown = from behind, already decided (or a wounded man on the ground); front = only a slash, whoever it is.
    knife(p, takedown, front, who) {
      const e = who && who.alive ? who : this.reach(p);
      if (!e) return null;
      if (takedown || e.wounded) { this.hit(e, 999, false, p, undefined, true); this.silentKills++; return 'silent'; }
      if (front) { this.hit(e, 55, false, p); return e.alive ? 'cut' : 'kill'; }
      const behind = Math.abs(angDiff(Math.atan2(p.x - e.x, -(p.z - e.z)), e.yaw)) > 1.75;
      if (CALM[e.state] || (e.state === 'suspect' && behind) || (behind && (e.state !== 'combat' || e.vis <= 0))) { this.hit(e, 999, false, p, undefined, true); this.silentKills++; return 'silent'; }
      this.hit(e, 55, false, p); return e.alive ? 'cut' : 'kill';
    }
    // CO-OP OFF: canSeize / seize / carry / tail (taking the target alive, dragging a body) are left as they were in the
    // one-player game, but update() no longer moves a held man or a carried body, so canSeize() answers false and
    // carry() does nothing (this.solo is never set): held, carried, hunt and pRiding stay null / false.
    // Is the target close enough to lay hands on?
    canSeize(p) { if (!this.solo) return false; const t = this.target; return !!t && t.alive && t.state !== 'held' && !t.riding && Math.hypot(t.x - p.x, t.z - p.z) < 2.3 && Math.abs(t.y - p.y) < 1.5; }
    // Take the target alive: from here they go where you go. Their escort will not stand by.
    seize(p) {
      const e = this.target; e.state = 'held'; e.aw = 0; e.vis = 0; e.route = null; e.trail = []; e.wade = true; e.speed = 0; this.held = e; this.hunt = true; this.huntT = 20;
      for (const o of this.list) if (o.lead === e) { o.lead = null; o.base = 'post'; o.home = { x: o.x, z: o.z }; if (o.state === 'follow') o.state = 'post'; }
      this.raise(e, p.x, p.z);
    }
    // X: pick up the nearest body, or put down the one on your shoulder. Returns a line to show, or null if there is nothing to lift.
    carry(p) {
      if (!this.solo) return null;          // CO-OP OFF: nobody drags bodies (see the note above canSeize)
      const w = this.w;
      if (this.carried) {
        // Let go: it stays where it lies. Long grass, a bush, deep shadow or a roof hides it; water sinks it.
        const e = this.carried; this.carried = null; e.lift = false; this.settle(e);
        e.sunk = e.floatB || w.waterAt(e.x, e.z) - e.y > 0.6; e.hid = this.hiddenAt(e.x, e.z) ? 1 : 0;
        let roof = false; const bl = w.solidGrid.get(((e.z / 16) | 0) * G.GW + ((e.x / 16) | 0)), S = w.solids;
        if (bl) for (const o of bl) { if (S[o + 6] < e.y + 1.5 || S[o + 6] > e.y + 7) continue; const ax = e.x - S[o], az = e.z - S[o + 1]; if (Math.abs(ax * S[o + 4] + az * S[o + 5]) < S[o + 2] && Math.abs(-ax * S[o + 5] + az * S[o + 4]) < S[o + 3]) roof = true; }
        if (roof) e.hid = 1;
        return e.sunk ? 'The water takes the body. Nobody will find it.' : e.hid ? 'Body hidden. A man would have to walk right onto it.' : 'Body left in the open, where anyone passing will see it.';
      }
      let e = null, bd = 2.2;
      for (const o of this.list) { if (o.alive || o.riding || o.deadT < 1 || o.sunk) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < bd && Math.abs(o.y - p.y) < 1.6) { bd = d; e = o; } }
      if (!e) return null;
      this.carried = e; e.lift = true; return 'Dragging a body: you are slow and cannot shoot. X lets go. Grass, bushes, shadow or a roof will hide it.';
    }
    // A villager has come running to say where you are.
    tip(e, x, z) {
      if (this.ghost) return;
      e.aw = Math.max(e.aw, 0.85); e.lk = { x, z }; if (!e.elev && e.state !== 'combat') { e.state = 'search'; e.searchT = 0; e.wait = 0; }
      this.raise(e, x, z); this.emit({ t: 'shout', x: e.x, y: e.y + 1.6, z: e.z }, e);
    }
    // Something has startled the animals: men nearby look that way.
    spook(x, z, R) {
      if (this.ghost) return;
      for (const e of this.list) { if (!e.alive || e.riding || e.kind || !CALM[e.state] || Math.hypot(e.x - x, e.z - z) > R) continue; e.aw = Math.max(e.aw, 0.45); e.state = 'suspect'; e.susT = 0; e.lk = { x: x + gauss() * 6, z: z + gauss() * 6 }; }
    }
    // Someone walking in your footsteps (the target you have taken, or a prisoner you have freed): they follow the
    // line you walked, so stairs, doors and bridges work, and ride along when you drive.
    tail(e, p, dt, speedK) {
      const T = e.trail || (e.trail = []);
      if (this.pRiding) { e.hide = true; e.x = p.x; e.z = p.z; e.y = p.y; T.length = 0; e.speed = 0; return; }
      if (e.hide) { e.hide = false; e.x = p.x - Math.cos(p.yaw) * 1.3; e.z = p.z - Math.sin(p.yaw) * 1.3; e.y = this.floor(e.x, e.z, p.y + 0.5); e.yaw = p.yaw; }
      const last = T[T.length - 1]; if (!last || Math.hypot(last[0] - p.x, last[1] - p.z) > 0.8) { T.push([p.x, p.z]); if (T.length > 500) T.shift(); }
      const d = Math.hypot(p.x - e.x, p.z - e.z);
      if (d < 2.3 && Math.abs(p.y - e.y) < 2) { e.speed = 0; this.turn(e, Math.atan2(p.x - e.x, -(p.z - e.z)), 3, dt); T.length = 0; return; }
      while (T.length > 1 && Math.hypot(T[0][0] - e.x, T[0][1] - e.z) < 0.75) T.shift();
      const c = T[0] || [p.x, p.z];
      this.step(e, c[0], c[1], (d > 9 ? 6.6 : d > 4 ? 4.6 : 2.2) * (speedK || 1), dt);
    }

  });
})(window.G);
