'use strict';
// Greyline - the militia: moving about (turning, walking, following, finding a way), taking cover, fighting, sniping, shooting and reloading, firefights with other bands, and their torches and scope glints at night.
// Part of G.Militia (enemies.js holds the rest), kept in its own file so a slip here cannot stop the whole game loading.
(function (G) {
  const BN = 10;                  // how many sides a flashlight's beam has
  const { clamp, sm, DIFFS, DARK, SKIN, SIGHT, GUN_FOR, CALM, SNIPE_AIM, SNIPE_DMG, SAY, gauss, angDiff, lerp3 } = G._mil;
  G.addMethods(G.Militia, class {
    turn(e, want, rate, dt) { e.yaw += clamp(angDiff(want, e.yaw), -rate * dt, rate * dt); }
    // Walk or run toward a point, sliding around walls and refusing to wade into deep water. True once there.
    step(e, tx, tz, speed, dt) {
      const w = this.w; let dx = tx - e.x, dz = tz - e.z; const d = Math.hypot(dx, dz);
      if (d < 0.5) { e.speed = 0; return true; }
      dx /= d; dz /= d; e.wx = tx; e.wz = tz;
      if (e.det > 0) { e.det -= dt; const c = Math.cos(e.detA), s = Math.sin(e.detA), n = dx * c - dz * s; dz = dx * s + dz * c; dx = n; }
      if (e.wounded) speed = Math.min(speed, 0.4); else if (e.prone) speed = Math.min(speed, 0.7); else if (e.slow) speed = Math.min(speed, 3.2);
      const st = Math.min(d, speed * dt); let nx = e.x + dx * st, nz = e.z + dz * st;
      const fl = this.floor(nx, nz, e.y + 0.2);
      if (!e.wade && w.waterAt(nx, nz) - fl > 0.6) { nx = e.x; nz = e.z; }
      const bl = w.solidGrid.get(((nz / 16) | 0) * G.GW + ((nx / 16) | 0));
      if (bl) {
        const S = w.solids, PR = 0.32, foot = Math.max(e.y, Math.min(e.y + 0.5, fl));      // the tread being stepped onto counts as footing, so stairs do not read as walls
        for (let q = 0; q < bl.length; q++) {
          const o = bl[q], y0 = S[o + 6], y1 = S[o + 7];
          if (foot >= y1 - 0.5 || e.y + 1.8 <= y0 || y0 >= e.y + 1.2) continue;
          const c = S[o + 4], s = S[o + 5], ax = nx - S[o], az = nz - S[o + 1], lx = ax * c + az * s, lz = -ax * s + az * c, hx = S[o + 2], hz = S[o + 3];
          const qx = lx < -hx ? -hx : lx > hx ? hx : lx, qz = lz < -hz ? -hz : lz > hz ? hz : lz, ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez;
          if (d2 >= PR * PR) continue;
          let px, pz;
          if (d2 > 1e-9) { const dd = Math.sqrt(d2), k = (PR - dd) / dd; px = ex * k; pz = ez * k; }
          else { const bx = hx - Math.abs(lx), bz = hz - Math.abs(lz); if (bx < bz) { px = (lx < 0 ? -1 : 1) * (bx + PR); pz = 0; } else { px = 0; pz = (lz < 0 ? -1 : 1) * (bz + PR); } }
          nx += px * c - pz * s; nz += px * s + pz * c;
        }
      }
      // round tree trunks and boulders rather than through them
      const col = this.chunks && this.chunks.trunksAt(nx, nz);
      if (col) for (let q = 0; q < col.length; q += 4) { const r = col[q + 2] + 0.3, ax = nx - col[q], az = nz - col[q + 1], d2 = ax * ax + az * az; if (d2 < r * r && d2 > 1e-6) { const dd = Math.sqrt(d2), k = (r - dd) / dd; nx += ax * k; nz += az * k; const sd = (dx * -az + dz * ax) >= 0 ? 1 : -1; nx += -az / dd * sd * st * 0.7; nz += ax / dd * sd * st * 0.7; } }
      // round rocks, and round vehicles unless he is on his way into one: the side he first turns to is the side he keeps to
      const past = (ax, az) => { const L = Math.hypot(ax, az); if (L < 1e-6) return; if (this.time - (e.sideT || -9) > 1.2) e.side = dx * -az + dz * ax >= 0 ? 1 : -1; e.sideT = this.time; nx += ax - az / L * e.side * st * 0.8; nz += az + ax / L * e.side * st * 0.8; };
      if (this.chunks) { let p = this.chunks.rockPush(nx, nz, 0.3, e.y + 0.5, e.y + 1.7); if (p.hit) { past(p.x - nx, p.z - nz); p = this.chunks.rockPush(nx, nz, 0.3, e.y + 0.5, e.y + 1.7); nx = p.x; nz = p.z; } }
      if (e.nd < 150 && !e.boardV && G.F.veh) for (const V of G.F.veh.list) {
        const ax = nx - V.x, az = nz - V.z; if (Math.abs(ax) > 5 || Math.abs(az) > 5 || Math.abs(e.y - V.y) > 1.5) continue;
        const d = V.def, c = Math.cos(V.yaw), s = Math.sin(V.yaw), lx = ax * c + az * s, lz = ax * s - az * c, gx = (d.two ? 0.16 : d.wid / 2) + 0.3 - Math.abs(lx), gz = d.len / 2 + 0.3 - Math.abs(lz); if (gx <= 0 || gz <= 0) continue;
        if (gx < gz) past((lx < 0 ? -gx : gx) * c, (lx < 0 ? -gx : gx) * s); else past((lz < 0 ? -gz : gz) * s, (lz < 0 ? gz : -gz) * c);
      }
      const moved = Math.hypot(nx - e.x, nz - e.z);
      if (moved < st * 0.35) {
        e.stuck += dt; if (e.det > 0) e.det = 0;
        // Held up for half a second: step aside, but only to a side that is open.
        if (e.stuck > 0.5) { e.stuck = 0; const q = Math.random() < 0.5 ? -1 : 1, bx = (tx - e.x) / d, bz = (tz - e.z) / d; for (const a of [q, -q, q * 1.6, -q * 1.6, q * 2.4, -q * 2.4]) { const c = Math.cos(a), s = Math.sin(a); if (this.open(e, e.x + (bx * c - bz * s) * 1.4, e.z + (bx * s + bz * c) * 1.4, 1.4)) { e.det = 0.5 + Math.random() * 0.5; e.detA = a; break; } } }
      } else e.stuck = Math.max(0, e.stuck - dt * 0.5);
      const pr = speed > 3 ? 2.6 : 3.8;                       // a full stride every 2.4 m at a run, 1.65 m at a walk
      if (Math.floor(e.ph / Math.PI) !== Math.floor((e.ph + moved * pr) / Math.PI) && e.nd < 40) this.emit({ t: 'step', x: nx, y: e.y, z: nz, run: speed > 3 });
      // He faces the way he is really going: along a wall, not into it.
      if (moved < st * 0.9 && moved > st * 0.2) { dx = (nx - e.x) / moved; dz = (nz - e.z) / moved; }
      const faces = moved > st * 0.2;
      e.x = nx; e.z = nz; e.speed = moved / dt; e.ph += moved * pr;
      let f2 = this.floor(nx, nz, e.y + 0.2); if (e.wade) f2 = Math.max(f2, w.waterAt(nx, nz) - 1.35);      // those who follow you swim where you swim
      e.y += (f2 - e.y) * Math.min(1, dt * 12);
      if (faces) this.turn(e, Math.atan2(dx, -dz), 6, dt);
      return false;
    }
    // Is the next bit of the straight way to a point (L metres of it at most) clear of walls, crates, fences and shut doors?
    open(e, tx, tz, L) {
      const d = Math.hypot(tx - e.x, tz - e.z); if (d < 0.05) return true;
      const k = Math.min(d, L) / d, x = e.x + (tx - e.x) * k, z = e.z + (tz - e.z) * k, y = this.floor(x, z, e.y + 0.6), w = this.w;
      return Math.abs(y - e.y) < 0.8 + L * 0.5 && w.losK(e.x, e.y + 0.65, e.z, x, y + 0.65, z) === 1 && w.losK(e.x, e.y + 1.3, e.z, x, y + 1.3, z) === 1;
    }
    // Which ground he finds his way over: the surface, or the floor of the bunker he is in.
    navOf(e) { if (e.y > this.nav.ground(e.x, e.z) - 1.2) return this.nav; return this.navU || (this.navU = new G.Nav(this.w, true)); }
    // A shut door on the way to where he is stepping: he opens it (they have keys). Doors he only walks past stay shut.
    doorway(e) {
      const D = this.w.doors; if (!D || e.wx === undefined) return;
      // (0.16.2) only the doors in his own 16 m square and the ones round it, not every door on the island
      if (!D._g || D._gn !== D.length) { const g = D._g = new Map(); D._gn = D.length; for (const p of D) { const k = ((p.z / 16) | 0) * G.GW + ((p.x / 16) | 0); let L = g.get(k); if (!L) g.set(k, L = []); L.push(p); } }
      const near = [], cx = (e.x / 16) | 0, cz = (e.z / 16) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const L = D._g.get((cz + dz) * G.GW + cx + dx); if (L) for (const p of L) near.push(p); }
      for (const p of near) {
        if (p.open || p.sealed || Math.abs(p.x - e.x) > 1.7 || Math.abs(p.z - e.z) > 1.7 || Math.abs(p.y - e.y) > 1.6) continue;
        const c = Math.cos(p.f[3]), s = Math.sin(p.f[3]), nx = p.alongX ? -s : c, nz = p.alongX ? c : s, a = (e.x - p.x) * nx + (e.z - p.z) * nz, b = (e.wx - p.x) * nx + (e.wz - p.z) * nz;
        let hit = Math.hypot(e.wx - p.x, e.wz - p.z) < 0.9;
        if (!hit && a * b < 0) { const u = a / (a - b); hit = Math.hypot(e.x + (e.wx - e.x) * u - p.x, e.z + (e.wz - e.z) * u - p.z) < 1.1; }
        if (hit) { p.locked = false; G.setDoor(this.w, p, true, { by: e }); e.pushT = 0.5; if (this.netNote) this.netNote('p', e); }
      }
    }
    // Somewhere to look that is not a wall in front of his nose.
    lookAbout(e) {
      let best = e.yaw, br = -1; for (let i = 0; i < 5; i++) { const a = Math.random() * 6.283, r = this.w.reach(e.x, e.y + 1.4, e.z, Math.sin(a), 0, -Math.cos(a), 8); if (r > br) { br = r; best = a; } if (r > 5) break; }
      return best;
    }
    // Follow a list of points back and forth.
    follow(e, speed, dt, stopAtEnd) {
      const R = e.route, p = R[e.ri];
      // straight along the road; held up by something, a few seconds of finding a way round it
      if (e.stuck > 0.2) e.wayT = 5; if (e.wayT > 0) e.wayT -= dt;
      if ((e.wayT > 0 ? this.go(e, p[0], p[1], speed, dt) : this.step(e, p[0], p[1], speed, dt)) || Math.hypot(p[0] - e.x, p[1] - e.z) < 2) {
        const n = e.ri + e.rd;
        if (n < 0 || n >= R.length) { if (stopAtEnd) return true; e.rd = -e.rd; } else e.ri = n;
      }
      return false;
    }
    // No way there (or no nearer than this): he stays where he is and does not ask again for a few seconds.
    giveUp(e, tx, tz, secs) { e.gvx = tx; e.gvz = tz; e.gvT = this.time + (secs || 4); e.path = null; e.blk = 0; e.speed = 0; return true; }
    // Walk or run to a point by a route that goes round walls and water. True once there, or as near as he can get.
    go(e, tx, tz, speed, dt) {
      const d = Math.hypot(tx - e.x, tz - e.z);
      if (e.elev) return this.step(e, tx, tz, speed, dt);
      if (e.gvT > this.time && Math.hypot(e.gvx - tx, e.gvz - tz) < 1.5) { e.speed = 0; return true; }
      // close by with nothing between: straight there
      if (d < 4 && this.open(e, tx, tz, 4)) { e.blk = 0; return this.step(e, tx, tz, speed, dt); }
      if (e.stuck > 0.4) e.pathT = 0;                             // snagged: look for another way
      const shifted = e.path ? Math.hypot(e.pgx - tx, e.pgz - tz) : 1e9; let fresh = false;
      if ((!e.path || shifted > Math.max(2.5, d * 0.12) || (e.pathT -= dt) <= 0 || e.pi >= e.path.length) && this.plans > 0 && !(e.holdT > this.time)) {
        this.plans--; fresh = true; const N = this.navOf(e); let P = N.find(e.x, e.z, tx, tz);
        // nothing, or only a step or two: look much further afield before giving it up (a big search, so one man at a time)
        if (d < 130 && (!P || (!P.done && Math.hypot(P[P.length - 1][0] - e.x, P[P.length - 1][1] - e.z) < 4))) {
          if (this.wideT > this.time - 0.4 && this.wideT <= this.time) { if (!P && !this.open(e, tx, tz, 2)) { e.speed = 0; e.path = null; e.holdT = this.time + 0.3 + Math.random() * 0.4; return false; } }
          else { this.wideT = this.time; this.plans = 0; P = N.find(e.x, e.z, tx, tz, 11000) || P; }
        }
        e.path = P || []; e.pi = 0; e.pgx = tx; e.pgz = tz; e.pathT = e.path.done ? 4 + Math.random() * 3 : 1.6 + Math.random();
      }
      const P = e.path;
      // No route (a bridge, say, which is not ground): straight on while the way ahead is open, never into a wall.
      if (!P || !P.length || e.pi >= P.length) {
        if (this.open(e, tx, tz, 2)) return this.step(e, tx, tz, speed, dt);
        if (fresh) return this.giveUp(e, tx, tz);
        e.speed = 0; return false;
      }
      const wp = P[e.pi], last = e.pi === P.length - 1, wd = Math.hypot(wp[0] - e.x, wp[1] - e.z);
      if (this.step(e, wp[0], wp[1], speed, dt) || (!last && (wd < 0.35 || (wd < 0.9 && this.open(e, P[e.pi + 1][0], P[e.pi + 1][1], 3))))) { e.pi++; if (last && P.done) return Math.hypot(tx - e.x, tz - e.z) < 0.6 ? (e.path = null, true) : this.giveUp(e, tx, tz); }
      else if (e.speed < speed * 0.3) { if (e.think === undefined && e.stuck > 0.05) this.doorway(e); if ((e.blk = (e.blk || 0) + dt) > 2) return this.giveUp(e, tx, tz); }
      else if (e.blk > 0) e.blk -= dt;
      return false;
    }
    // Somewhere near e to fight from: a spot where a crouching man is hidden from p, with a way to shoot over it
    // (low cover) or from a step to one side (a corner). Null if there is nothing close.
    // ahead = only cover that is nearer to you (closing in from one piece of cover to the next).
    // wide = nothing close by: look further, and fall back to it if need be (0.14).
    findCover(e, p, ahead, wide) {
      const w = this.w, nav = this.nav, ey = p.y + p.eye, d0 = Math.hypot(p.x - e.x, p.z - e.z); let best = null, bs = -1e9;
      const crowded = (x, z) => { let n = 0; for (const o of this.list) if (o !== e && o.alive && o.state === 'combat' && Math.abs(o.x - x) < 5 && Math.abs(o.z - z) < 5) n++; return n; };
      // (co-op) cover from one of you is no good if another of you can see straight into it
      const others = (this.players || []).filter(q => q && q !== p && !q.dead && !q.out && Math.hypot(q.x - e.x, q.z - e.z) < 160);
      const seenByOthers = (x, y, z) => { let n = 0; for (const q of others) if (w.los(q.x, q.y + (q.eye || 1.6), q.z, x, y, z)) n++; return n; };
      // (0.14) a tree trunk or a big rock: crouched behind it on the far side from you, stepping out round it to shoot
      const CK = this.chunks, col = CK && CK.colliders ? (x, z) => CK.colliders(x, z) : null, R = wide ? 34 : ahead ? 28 : 22;
      if (col) for (const q of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]]) {
        const A = col(e.x + q[0], e.z + q[1]); if (!A) continue;
        for (let i = 0; i < A.length; i += 4) {
          const cr = A[i + 2]; if (cr < 0.21) continue;
          const ox = A[i], oz = A[i + 1], de = Math.hypot(ox - e.x, oz - e.z); if (de > R) continue;
          const dpo = Math.hypot(p.x - ox, p.z - oz); if (dpo < 9) continue;
          const ux = (ox - p.x) / dpo, uz = (oz - p.z) / dpo, x = ox + ux * (cr + 0.5), z = oz + uz * (cr + 0.5), dp = dpo + cr + 0.5;
          if (dp > (ahead ? d0 - 8 : d0 + (wide ? 30 : 14)) || !nav.free(x, z)) continue;
          const h = w.heightAt(x, z); if (Math.abs(h - e.y) > 3) continue;
          const tree = A[i + 3] > 1e8, top = tree ? 1e9 : A[i + 3] - h; if (!tree && top < 0.9) continue;
          if (!w.los(p.x, ey, p.z, ox, h + 0.95, oz)) continue;          // you cannot see the spot anyway: some other cover does the work
          let fx = x, fz = z, low = !tree && top < 1.5, alt = null;
          if (!low) { const sx = uz, sz = -ux, s0 = Math.random() < 0.5 ? 1 : -1; let ok = false; for (const sg of [s0, -s0]) { const qx = x + sx * sg * (cr + 0.6), qz = z + sz * sg * (cr + 0.6); if (nav.free(qx, qz)) { if (!ok) { fx = qx; fz = qz; ok = true; } else alt = [qx, qz]; } } if (!ok) continue; }
          let sc = -de - Math.abs(dp - Math.min(d0, 45)) * 0.3 + (low ? 3 : 0) - (tree && cr < 0.45 ? 2.5 : 0) - crowded(x, z) * 8;
          if (others.length && sc > bs) { for (const q of others) { const ax = x - q.x, az = z - q.z, L2 = ax * ax + az * az || 1, t = clamp(((ox - q.x) * ax + (oz - q.z) * az) / L2, 0, 1); if (Math.hypot(q.x + ax * t - ox, q.z + az * t - oz) > cr + 0.1) sc -= 9; } }
          if (sc > bs) { bs = sc; best = { x, z, fx, fz, low, ox, oz, or: cr, alt }; }
        }
      }
      for (let k = 0; k < (wide ? 40 : 30); k++) {
        const a = Math.random() * 6.283, r = 2 + Math.random() * (k < 8 ? 7 : wide ? 34 : ahead ? 28 : 20), x = e.x + Math.sin(a) * r, z = e.z + Math.cos(a) * r;
        const dp = Math.hypot(p.x - x, p.z - z); if (dp < 10 || dp > (ahead ? d0 - 8 : d0 + (wide ? 30 : 14)) || !nav.free(x, z)) continue;
        const h = this.floor(x, z, e.y); if (Math.abs(h - e.y) > 3) continue;
        if (w.los(p.x, ey, p.z, x, h + 0.95, z)) continue;               // crouched here, they would still be seen
        let fx = x, fz = z, low = false, alt = null;
        if (w.los(p.x, ey, p.z, x, h + 1.4, z)) low = true;              // can stand and shoot over it
        else {
          const ux = (p.z - z) / dp, uz = -(p.x - x) / dp; let ok = false;
          for (const s of [1.5, -1.5]) { const qx = x + ux * s, qz = z + uz * s; if (nav.free(qx, qz) && nav.clear(x, z, qx, qz) && w.los(p.x, ey, p.z, qx, this.floor(qx, qz, h) + 1.4, qz)) { if (!ok) { fx = qx; fz = qz; ok = true; } else alt = [qx, qz]; } }
          if (!ok) continue;
        }
        // spread out: never two men behind the same rock, where one burst would catch them both
        const crowd = crowded(x, z);
        let sc = -r - Math.abs(dp - Math.min(d0, 45)) * 0.3 + (low ? 3 : 0) - crowd * 8;
        if (others.length && sc > bs) sc -= seenByOthers(x, h + 0.95, z) * 9;
        if (sc > bs) { bs = sc; best = { x, z, fx, fz, low, alt }; }
      }
      return best;
    }
    // What this man does in the fight: get behind something, go wide round your side, close the distance, or stand his ground.
    pickTactic(e, p, d) {
      e.tp = 'move'; e.tt = 0; e.covT = 0;
      if (e.elev || e.kind || e.dp) { e.tac = 'hold'; return; }
      const t = this.D.tac, r = Math.random();
      // The smugglers come straight at you: another bound closer, whatever is in the way.
      if (e.rush && d > 16 && r < 0.25) { const a = Math.atan2(e.x - p.x, e.z - p.z) + (Math.random() - 0.5) * 1.1, R = Math.max(8, d * 0.5); e.fl = { x: p.x + Math.sin(a) * R, z: p.z + Math.cos(a) * R }; e.tac = 'flank'; return; }
      // Flanking goes in pairs: two go wide round one side while the rest keep you pinned down.
      if (this.fighting >= 2 && this.flankers < 2 && d > 24 && d < 140 && r < 0.5 * t) {
        const a = Math.atan2(e.x - p.x, e.z - p.z) + (Math.random() < 0.5 ? -1 : 1) * (1.1 + Math.random() * 0.7), R = Math.min(d, 30 + Math.random() * 15);
        e.fl = { x: p.x + Math.sin(a) * R, z: p.z + Math.cos(a) * R }; e.tac = 'flank'; this.flankers++;
        const mate = this.list.find(o => o !== e && o.alive && o.state === 'combat' && !o.elev && !o.dp && !o.kind && o.tac !== 'flank' && !o.fac === !e.fac && Math.hypot(o.x - e.x, o.z - e.z) < 30);
        if (mate) { mate.tac = 'flank'; mate.tp = 'move'; mate.tt = 0; mate.prone = false; mate.fl = { x: e.fl.x + Math.cos(a) * 4, z: e.fl.z - Math.sin(a) * 4 }; this.flankers++; }
        return;
      }
      // Otherwise from one piece of cover to the next, closing in a bound at a time when they mean to push; never a
      // stroll across the open. No cover to be had: they stay where they are, get low and shoot from there.
      // (0.14: they always look; nothing close by, they look further and will fall back to it)
      const c = this.findCover(e, p, (e.rush ? d > 12 : d > 55) && Math.random() < 0.55 * t + (e.rush ? 0.3 : 0)) || (d < 90 ? this.findCover(e, p, false, true) : null);
      if (c) { e.cov = c; e.tac = 'cover'; if (this.fighting > 1 && Math.hypot(c.x - e.x, c.z - e.z) > 6 && Math.random() < 0.3) this.say(e, 'move'); return; }
      e.tac = 'hold';
    }
    // One frame of a firefight for one man.
    fight(e, p, d, dx, dz, dt) {
      const toP = Math.atan2(dx, -dz); e.duck = 0;
      if (e.react > 0) { e.react -= dt; this.turn(e, toP, 7, dt); return; }
      if (e.sniper) { this.snipe(e, p, d, toP, dt); return; }
      // (0.15) hurt badly: once, he pulls back out of your reach and fights on from further off
      if (!e.fellBack && e.hp > 0 && e.hp < 55 && !e.kind && !e.elev && !e.dp && !e.gunner && !e.fac && !e.riding && d < 80) {
        e.fellBack = 1; const a = Math.atan2(e.x - p.x, e.z - p.z) + (Math.random() - 0.5) * 0.9, R = 14 + Math.random() * 10, tx = e.x + Math.sin(a) * R, tz = e.z + Math.cos(a) * R;
        if (this.nav.free(tx, tz)) { e.tac = 'back'; e.fl = { x: tx, z: tz }; e.tp = 'move'; e.tt = 0; e.prone = false; this.say(e, 'hit'); }
      }
      if (!e.tac && this.plans > 0) { this.plans--; this.pickTactic(e, p, d); }
      let expose = true, face = true;                              // up and able to shoot; turning to face you
      // Holding in the open with rounds flying: down on one knee, or flat in the grass if there is any.
      e.prone = e.tac === 'hold' && !e.elev && !e.dp && !e.gunner && d > 22 && (e.supT > 0 || this.fighting > 1) && this.grassAt(e.x, e.z) > 0.3;
      // A defender away from his position runs back to it before anything else.
      if (e.dp && Math.hypot(e.dp[0] - e.x, e.dp[1] - e.z) > 1.6) { this.go(e, e.dp[0], e.dp[1], 4.4, dt); expose = e.vis > 0 && d < 40; face = expose; }
      // They call to each other in a fight, loud enough to hear from a long way off.
      if ((e.callT = (e.callT || 2 + Math.random() * 4) - dt) <= 0) { e.callT = 5 + Math.random() * 6; if (e.nd < 350) this.emit({ t: 'shout', x: e.x, y: e.y + 1.6, z: e.z }, e); }
      switch (e.tac) {
        case 'cover': {
          const c = e.cov;
          if (e.tp === 'move') {
            expose = false; face = false;
            if (this.go(e, c.x, c.z, 4.4, dt) || Math.hypot(c.x - e.x, c.z - e.z) < 0.8) { if (Math.hypot(c.x - e.x, c.z - e.z) > 1.2) e.tac = 'hold'; else { e.tp = 'hide'; e.tt = 0.3 + Math.random() * 0.6; } }      // (no way to it: he fights from where he is)
            else if ((e.tt -= dt) < -12) e.tac = 'hold';             // never got there
          } else if (e.tp === 'hide') {
            expose = false; e.duck = 1;
            if (!c.low && Math.hypot(c.x - e.x, c.z - e.z) > 0.6 && this.open(e, c.x, c.z, 1.5)) { const yw = e.yaw; this.step(e, c.x, c.z, 2.6, dt); e.yaw = yw; }
            if ((e.tt -= dt * (this.movers > 0 ? 1.6 : 1)) <= 0 && (!(e.supT > 0) || e.tt < -1.2)) { e.tp = 'peek'; e.tt = 2 + Math.random() * 1.8 + e.brave * 1.5; e.burst = 0; e.fireT = 0.3 + Math.random() * 0.4;
              // (now and then the other side of his cover, so you cannot just watch the one corner)
              if (c.alt && Math.random() < 0.45) { const a = c.alt; c.alt = [c.fx, c.fz]; c.fx = a[0]; c.fz = a[1]; } }
          } else {
            if (!c.low && Math.hypot(c.fx - e.x, c.fz - e.z) > 0.5 && this.open(e, c.fx, c.fz, 1.5)) { const yw = e.yaw; this.step(e, c.fx, c.fz, 2.6, dt); e.yaw = yw; expose = false; }
            if ((e.tt -= dt) <= 0 || e.hitT > 0.3) {
              e.tp = 'hide'; e.tt = 1 + Math.random() * 1.5 * (1.3 - e.brave) + (e.supT > 0 ? 0.9 : 0);
              // After a few turns at the same spot they try something else: another position, a push, or a way round your side.
              if ((e.peeks = (e.peeks || 0) + 1) > 3 + e.brave * 4) { e.peeks = 0; e.tac = ''; }
            }
          }
          // You have moved round their cover, or are right on top of them: time to think again.
          if (e.tac === 'cover' && e.tp !== 'move' && (e.covT += dt) > 2.5) {
            e.covT = 0;
            // (behind a trunk or a rock the world's line of sight knows nothing of it: is the trunk still between you and him?)
            let open;
            if (c.or !== undefined) { const ax = c.x - p.x, az = c.z - p.z, L2 = ax * ax + az * az || 1, t = clamp(((c.ox - p.x) * ax + (c.oz - p.z) * az) / L2, 0, 1), qx = p.x + ax * t - c.ox, qz = p.z + az * t - c.oz; open = Math.hypot(qx, qz) > c.or + 0.15; }
            else open = this.w.los(p.x, p.y + p.eye, p.z, c.x, this.floor(c.x, c.z, e.y) + 0.95, c.z);
            if (d < 9 || open) e.tac = '';
          }
          break;
        }
        case 'back':                                                 // falling back, hurt: no shooting on the way
          expose = false; face = false;
          if (this.go(e, e.fl.x, e.fl.z, 4.0, dt) || (e.tt += dt) > 12) e.tac = '';
          break;
        case 'flank':
          expose = d < 22; face = expose;
          if (this.go(e, e.fl.x, e.fl.z, 4.4, dt) || (e.tt += dt) > 22 || e.hitT > 0.3 || (d < 26 && e.vis > 0)) e.tac = '';
          break;
        case 'push':
          if (d < (e.pushNear || 30) || (e.tt += dt) > (e.pushNear ? 7 : 30)) { e.tac = ''; e.pushNear = 0; }
          else if (e.fireT > 0.35 || e.vis <= 0) { this.go(e, e.lk.x, e.lk.z, 3.3, dt); expose = false; face = false; }
          break;
        default:
          // Standing their ground. Between bursts: back off if you are very close, otherwise sidestep now and then.
          // Standing their ground: no walking at you. Between bursts back off if you are very close, shuffle aside now and
          // then, and edge away from a mate who is too close.
          if (!e.elev && !e.dp && !e.prone && e.fireT > 0.3 && e.vis > 0) {
            if ((e.moveT -= dt) <= 0) { e.moveT = 2 + Math.random() * 2.5; e.mdir = d < 14 ? -2 : ((Math.random() * 3) | 0) - 1; const m = this.list.find(o => o !== e && o.alive && o.state === 'combat' && Math.abs(o.x - e.x) < 3.5 && Math.abs(o.z - e.z) < 3.5); if (m) e.mdir = ((m.x - e.x) * dz - (m.z - e.z) * dx) > 0 ? 1 : -1; }
            if (e.mdir) { const fx = dx / d, fz = dz / d, yw = e.yaw, sp = e.mdir === -2 ? 2.6 : 1.7, tx = e.mdir === -2 ? e.x - fx * 5 : e.x - fz * 4 * e.mdir, tz = e.mdir === -2 ? e.z - fz * 5 : e.z + fx * 4 * e.mdir; this.step(e, tx, tz, sp, dt); e.yaw = yw; }
          }
          if (e.tac === 'hold' && !e.elev && !e.kind && (e.tt += dt) > 4.5) e.tac = '';      // look again for something better (0.14: sooner)
      }
      // Covering fire: he has lost sight of you but knows roughly where you are, and sprays it to keep your head down
      // while his mates move (always while someone is going round your side).
      if (!(e.vis > 0) && e.lk && e.seenT < 5 && expose && !e.sniper && (this.flankers > 0 || this.movers > 0 || e.brave > 0.55)) {
        const toL = Math.atan2(e.lk.x - e.x, -(e.lk.z - e.z)); this.turn(e, toL, 6, dt); face = false;
        if ((e.supT2 = (e.supT2 || 0) - dt) <= 0 && Math.abs(angDiff(toL, e.yaw)) < 0.3) {
          if (!(e.burst > 0)) e.burst = 3 + ((Math.random() * 4) | 0); e.burst--; e.supT2 = e.burst > 0 ? 0.13 : 1.5 + Math.random() * 1.8; e.cT = 0;
          const q = this._sup || (this._sup = { x: 0, y: 0, z: 0, vx: 0, vz: 0, eye: 1.2 }); q.x = e.lk.x + gauss() * 3; q.z = e.lk.z + gauss() * 3; q.y = this.floor(q.x, q.z, p.y + 1); this.shoot(e, q);
        }
      }
      if (face) this.turn(e, toP, 7, dt);
      if (e.vis > 0) {
        e.cT = (e.cT || 0) + dt;
        if (expose && (e.fireT -= dt) <= 0) {
          if (e.burst <= 0) e.burst = (e.gun && e.gun.b0 || 2) + ((Math.random() * (e.gun && e.gun.b1 || 3)) | 0);
          if (Math.abs(angDiff(toP, e.yaw)) < 0.25) { this.shoot(e, p); e.burst--; e.fireT = e.burst > 0 ? 0.11 : (1.2 + Math.random() * 2.0 + (e.supT > 0 ? 0.9 : 0)) * (this.movers > 0 && e.tac !== 'push' && e.tac !== 'flank' ? 0.55 : 1); if (!e.burst && this.movers > 0 && Math.random() < 0.15) this.say(e, 'covering'); }
        }
      } else if ((expose || e.tac !== 'cover') && (e.seenT += dt) > 3) this.lostHim(e);
    }
    // Lost him (or the man he was fighting is down and there is nobody else to shoot at). Some hold where they are and
    // watch the place they last saw him; the rest come looking.
    lostHim(e) {
      const hold = !e.elev && Math.random() < 0.4; if (!e.lk) e.lk = { x: e.x, z: e.z };
      e.state = e.dp && e.site ? 'defend' : e.elev ? 'suspect' : 'search'; e.searchT = 0; e.susT = 0; e.aw = 0.9; e.tac = ''; e.path = null; e.duck = 0; e.glint = 0; this.say(e, 'lost');
      e.wait = hold ? 5 + Math.random() * 8 : 0; if (hold) { e.look = Math.atan2(e.lk.x - e.x, -(e.lk.z - e.z)); e.lookT = 3 + Math.random() * 2; }
    }
    // A sniper in his hide: while he has you in his scope the lens glints (or, after dark, his scope light shows), and
    // after a couple of seconds of steady aim he fires once. Break his line of sight and he has to find you again.
    snipe(e, p, d, toP, dt) {
      this.turn(e, toP, 2.2, dt); e.aimT = 0.3;
      if (e.vis > 0) {
        e.seenT = 0; e.glint = 1; e.aimHold = (e.aimHold || 0) + dt * (p.stance === 2 ? 0.8 : 1);
        if (!this.glintSaid) { this.glintSaid = true; this.emit({ t: 'glint', x: e.x, z: e.z }); }
        if ((e.fireT -= dt) <= 0 && e.aimHold > (SNIPE_AIM[this.diff] || 2.3) && Math.abs(angDiff(toP, e.yaw)) < 0.06) { this.shoot(e, p); e.aimHold = 0.4; e.fireT = 2.6; }
      } else {
        e.glint = Math.max(0, e.glint - dt * 2); e.aimHold = Math.max(0, (e.aimHold || 0) - dt * 0.7);
        // Lost you for a while: he watches the place he last saw you.
        if ((e.seenT += dt) > 9) { e.state = 'suspect'; e.susT = 0; e.aw = 0.9; e.glint = 0; }
      }
    }
    // A magazine runs out: he changes it, and for a couple of seconds he is not shooting (you can see him do it).
    reloadCheck(e) {
      if (e.reloadT > 0) return true;
      if (e.rounds === undefined) e.rounds = e.gun === G.Figure.GUNS.mg ? 60 : Math.round((e.gun && e.gun.rd || 22) * (0.8 + Math.random() * 0.5));
      if (--e.rounds <= 0) { e.rounds = e.gun === G.Figure.GUNS.mg ? 60 : (e.gun && e.gun.rd || 22) + ((Math.random() * 8) | 0); e.reloadT = e.reloadDur = (e.gun === G.Figure.GUNS.mg ? 4.5 : 2.2) + Math.random() * 0.8; if (this.netNote) this.netNote('r', e); if (this.fighting > 1 && Math.random() < 0.4) this.say(e, 'reload'); }
      return false;
    }
    shoot(e, p) {
      if (e.tutor) return;                                         // the training sentry carries no live rounds
      if (!e.sniper && this.reloadCheck(e)) return;
      if (e.sniper) {
        // One aimed round: hardly any spread, and it hits like a hammer.
        const fx = Math.sin(e.yaw), fz = -Math.cos(e.yaw), mx = e.x + fx * 0.7, my = e.y + e.ht - 0.3, mz = e.z + fz * 0.7, D = this.D;
        if (!this.w.los(e.x, my, e.z, mx, my, mz)) return;           // (the muzzle is through a wall: no round from the far side of it)
        const dd = Math.hypot(p.x - e.x, p.z - e.z), tof = dd / 850, ld = tof * 0.8;
        let dx = p.x + p.vx * ld - mx, dy = p.y + p.eye * 0.75 + 4.9 * tof * tof - my, dz = p.z + p.vz * ld - mz; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
        const s = D.spread / 1000 * 0.07 * (1 + Math.min(1, Math.hypot(p.vx, p.vz) / 5) * 2.5) * (1 + (p._mc ? p._mc.cover : 0) * 0.6);
        dx += gauss() * s; dy += gauss() * s; dz += gauss() * s;
        this.ars.spawn(mx, my, mz, dx, dy, dz, 850, 0.5, SNIPE_DMG * D.dmg, 1, e.fac | 0, e); this.fx.puff(mx, my, mz, 2, 1.4);
        if (this.netNote) this.netNote('f', e, mx, my, mz, dx, dy, dz, 850, 0.5, SNIPE_DMG * D.dmg, 1, p);
        this.emit({ t: 'shot', x: mx, y: my, z: mz, pistol: false, gun: 'dmr' }); return;
      }
      const D = this.D, f = [Math.sin(e.yaw), -Math.cos(e.yaw)], fo = e.gunner ? 1.5 : 0.7, mx = e.x + f[0] * fo, my = e.y + 1.42 - (e.kn || 0) * 0.33, mz = e.z + f[1] * fo;
      // pressed up against a wall or a door, the muzzle would be through it: he steps away and thinks again instead of shooting through
      if (!this.w.los(e.x, my, e.z, mx, my, mz)) { if (e.tac === 'cover' && e.tp !== 'move') e.tac = ''; return; }
      const d = Math.hypot(p.x - e.x, p.z - e.z), tof = d / 780, pv = Math.hypot(p.vx, p.vz);
      const ld = tof * (0.3 + Math.random() * 0.7);                 // they lead a moving man, but never perfectly
      let dx = p.x + p.vx * ld - mx, dy = p.y + p.eye * 0.7 + 4.9 * tof * tof - my, dz = p.z + p.vz * ld - mz; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
      // The first shots of a fight are hurried and wild, and settle over a few seconds. Rounds cracking past them,
      // a man on the move and one half hidden in the plants all spoil their aim.
      // (0.15) Worse far off and on the move, better settled (down on a knee, lying, up high, or a few seconds at the same
      // corner); the first rounds of a fight never land true, and how long that lasts is the difficulty.
      const mv = e._st !== undefined && this.time - e._st < 1.5 ? Math.hypot(e.x - e._sx, e.z - e._sz) / Math.max(0.05, this.time - e._st) : 0; e._sx = e.x; e._sz = e.z; e._st = this.time;
      const settled = e.prone || e.elev || (e.kn || 0) > 0.5 || (e.tac === 'cover' && e.tp === 'peek' && (e.cT || 0) > 2);
      const s = D.spread / 1000 * (1.6 - e.skill * 0.6) * (1 + Math.min(1, pv / 5) * 1.1) * (e.kind ? 1.8 : 1) * (e.conf > 0 ? 1.6 : 1)
        * (1 + 1.8 * Math.exp(-(e.cT || 0) / (D.warm || 2.5))) * ((e.cT || 0) < 0.5 ? 1.6 : 1) * (e.supT > 0 ? 1.8 : 1) * (1 + (p._mc ? p._mc.cover : 0) * 0.8)
        * Math.min(2.2, 1 + Math.max(0, d - 70) / 160 * (D.far || 1)) * (mv > 1.2 ? 1.7 : 1) * (settled ? 0.8 : 1);
      dx += gauss() * s; dy += gauss() * s; dz += gauss() * s;
      this.ars.spawn(mx, my, mz, dx, dy, dz, e.kind ? 380 : 800, 0.7, (e.kind ? 22 : e.gun && e.gun.dmg || 30) * D.dmg, 1, e.fac | 0, e);
      if (this.netNote) this.netNote('f', e, mx, my, mz, dx, dy, dz, e.kind ? 380 : 800, 0.7, (e.kind ? 22 : e.gun && e.gun.dmg || 30) * D.dmg, 1, p);
      this.fx.puff(mx, my, mz, 2, 1);
      this.emit({ t: 'shot', x: mx, y: my, z: mz, pistol: !!e.kind, gun: e.gunName, heavy: !!e.gunner });
    }
    // A round fired at another armed man (the militia and another group shooting it out). They shoot worse at each
    // other than at you, so a firefight goes on for a while; anything else in the way, you included, can still be hit.
    shootAt(e, o) {
      if (this.reloadCheck(e)) return;
      const fx = Math.sin(e.yaw), fz = -Math.cos(e.yaw), mx = e.x + fx * (e.gunner ? 1.5 : 0.7), my = e.y + 1.42 - (e.kn || 0) * 0.33, mz = e.z + fz * (e.gunner ? 1.5 : 0.7);
      let dx = o.x - mx, dy = o.y + 1.25 - (o.kn || 0) * 0.45 - my, dz = o.z - mz; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      const s = this.D.spread / 1000 * (1.6 - e.skill * 0.6) * 1.25 * (1 + Math.min(1, l / 120));
      dx += gauss() * s; dy += gauss() * s; dz += gauss() * s;
      this.ars.spawn(mx, my, mz, dx, dy, dz, 800, 0.7, 30, 2, e.fac | 0, e);
      if (this.netNote) this.netNote('f', e, mx, my, mz, dx, dy, dz, 800, 0.7, 30, 2, null);
      this.fx.puff(mx, my, mz, 2, 1);
      this.emit({ t: 'shot', x: mx, y: my, z: mz, pistol: false, gun: e.gunName, heavy: !!e.gunner });
      // The shooting carries: men within earshot come to see, and near the compound someone makes for the siren.
      if (this.time >= this.fightNoiseT) { this.fightNoiseT = this.time + 3; this.noise(e.x, e.z, 320); }
    }
    // Who each armed man near the other side can see of them, checked twice a second. Anyone who is not already busy
    // with you starts shooting at the nearest enemy he can see.
    scanBrawl(lit) {
      const R = [], M = []; for (const e of this.list) { if (!e.alive || (e.riding && !e.gunner) || e.kind || e.cop) continue; (e.fac ? R : M).push(e); }
      this.rivals = R.length; if (!R.length) return;
      const range = 55 + 60 * lit;
      for (const e of R.concat(M)) {
        if (e.sleep || e.state === 'brawl' || e.brawlNo > this.time || !(CALM[e.state] || e.state === 'suspect' || e.state === 'search' || e.state === 'defend')) continue;
        const foes = e.fac ? M : R; let best = null, bd = range;
        for (const o of foes) { const d = Math.hypot(o.x - e.x, o.z - e.z); if (d < bd && this.w.los(e.x, e.y + 1.6, e.z, o.x, o.y + 1.3, o.z)) { bd = d; best = o; } }
        if (!best) continue;
        e.foe = best; e.state = 'brawl'; e.losT = 0.6; e.lostT = 0; e.foeVis = true; e.fireT = 0.3 + Math.random() * 0.8; e.burst = 0; e.path = null;
        if (!e.fac) this.emit({ t: 'shout', x: e.x, y: e.y + 1.6, z: e.z }, e);
      }
    }
    // The man he was shooting at is down or gone: the other group pushes on, the militia go and look.
    brawlEnd(e, o) {
      e.foe = null; e.glint = 0;
      if (e.riding) { e.state = 'ride'; return; }                 // (a gunner on a truck: back to riding)
      if (e.base === 'patrol' || (e.base === 'follow' && e.lead && e.lead.alive)) { e.state = e.base; return; }
      if (e.keep) { e.state = e.elev ? 'post' : 'return'; return; }          // (a man with a post of his own goes back to it)
      if (e.fac) { e.state = e.goal && Math.hypot(e.goal.x - e.x, e.goal.z - e.z) > 4 ? 'raid' : 'post'; if (e.state === 'post') e.home = { x: e.x, z: e.z }; }
      else if (e.elev) { e.state = 'suspect'; e.susT = 0; e.lk = o ? { x: o.x, z: o.z } : { x: e.x, z: e.z }; }
      else { e.state = 'search'; e.searchT = 0; e.wait = 0; e.lk = o ? { x: o.x, z: o.z } : { x: e.x, z: e.z }; }
    }
    // At night men on foot carry flashlights: a bright point at the hand, a pool of light ahead (for the nearest few).
    torches(L, add, night, cam) {
      this.night = night; if (night < 0.5) { for (const e of this.list) e.torch = false; return; }
      const near = [];
      for (const e of this.list) {
        e.torch = e.alive && !e.riding && !e.elev && !e.kind && !e.sleep && !e.sniper && e.state !== 'routine' && e.state !== 'brawl' && e.state !== 'held' && e.state !== 'defend';
        if (!e.torch) continue;
        const d = Math.hypot(e.x - cam.x, e.z - cam.z); if (d > 400) continue;
        const T = e.tl || (e.tl = { t: -9, yaw: 0, x: 0, z: 0, h: 0.45, side: 0.2, seen: true, ring: new Float32Array(BN), px: 0, pz: 0, pr: 0 });
        const fx = Math.sin(e.yaw), fz = -Math.cos(e.yaw), rx = -fz, rz = fx, y = e.y + 1.25;
        // Everything below is measured from his body, several times a second and whenever he turns or moves: how far he can
        // hold the flashlight out, how far each side of the beam gets before a wall, and whether you can see the lens at all.
        const dt = this.time - T.t;
        if (dt < 0 || dt > (d < 60 ? 0.1 : 0.25) || Math.abs(angDiff(e.yaw, T.yaw)) > 0.1 || Math.abs(e.x - T.x) + Math.abs(e.z - T.z) > 0.35) {
          T.t = this.time; T.yaw = e.yaw; T.x = e.x; T.z = e.z;
          const w = this.w, ul = Math.hypot(0.45, 0.2), ux = (fx * 0.45 + rx * 0.2) / ul, uz = (fz * 0.45 + rz * 0.2) / ul, k = Math.max(0, Math.min(1, (w.reach(e.x, y, e.z, ux, 0, uz, 0.65) - 0.12) / ul)); T.h = 0.45 * k; T.side = 0.2 * k;
          const hx = e.x + fx * T.h + rx * T.side, hz = e.z + fz * T.h + rz * T.side;
          T.seen = w.los(cam.x, cam.y, cam.z, hx, y, hz);
          if (d < 260) for (let i = 0; i < BN; i++) {
            const q = d < 120 || !i ? i : -1; if (q < 0) { T.ring[i] = T.ring[0]; continue; }
            const a = i / BN * 6.2832, c = Math.cos(a) * 0.22, s = Math.sin(a) * 0.22, vx = fx + rx * c, vy = -0.14 + s, vz = fz + rz * c, l = Math.hypot(vx, vy, vz); T.ring[i] = Math.max(0, w.reach(hx, y, hz, vx / l, vy / l, vz / l, 16.5) - 0.06);
          }
          // The pool of light he throws, for the nearest few: in front of him, in the middle of the open space there, and no
          // wider than that space, so the other side of a wall stays dark.
          if (d < 120) {
            const R = w.reach(hx, y, hz, fx, 0, fz, 16), a = Math.min(8, R * 0.55), side = (x, z, gx, gz) => w.reach(x, y, z, gx, 0, gz, 9); let x = hx + fx * a, z = hz + fz * a;
            let l = side(x, z, -rx, -rz), r = side(x, z, rx, rz); const m = G.clamp((r - l) / 2, -2.5, 2.5); x += rx * m; z += rz * m; l += m; r -= m;
            let room = Math.min(l, r, side(x, z, fx, fz), side(x, z, -fx, -fz)); for (const q of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) room = Math.min(room, side(x, z, (fx * q[0] + rx * q[1]) * 0.7071, (fz * q[0] + rz * q[1]) * 0.7071));
            T.nx = x - e.x; T.nz = z - e.z; T.nr = Math.max(1.2, Math.min(9, room * 1.2)); if (!T.pr) { T.px = T.nx; T.pz = T.nz; T.pr = T.nr; }
          }
        }
        const hx = e.x + fx * T.h + rx * T.side, hz = e.z + fz * T.h + rz * T.side;
        if (T.seen) L.glow.v(hx, y, hz, 255, 244, 214, 22);                          // the lens: a small bright point, even far off
        if (d < 260 && L.beams) for (let i = 0; i < BN; i++) {                         // and its beam, each side of it as long as it gets
          const j = (i + 1) % BN, P = n => { const a = n / BN * 6.2832, c = Math.cos(a) * 0.22, s = Math.sin(a) * 0.22, vx = fx + rx * c, vy = -0.14 + s, vz = fz + rz * c, l = T.ring[n] / Math.hypot(vx, vy, vz); L.beams.v(hx + vx * l, y + vy * l, hz + vz * l, 255, 238, 196, 22 * Math.max(0, 1 - T.ring[n] / 16)); };
          L.beams.v(hx, y, hz, 255, 238, 196, 60); P(i); P(j);
        }
        if (d < 120) near.push([d, e]);
      }
      near.sort((a, b) => a[0] - b[0]);
      for (let i = 0; i < Math.min(2, near.length); i++) {
        const e = near[i][1], T = e.tl; if (!T.pr) continue; const k = 0.18; T.px += (T.nx - T.px) * k; T.pz += (T.nz - T.pz) * k; T.pr = T.nr < T.pr ? T.nr : T.pr + (T.nr - T.pr) * k;
        const x = e.x + T.px, z = e.z + T.pz; add(x, this.floor(x, z, e.y + 1) + 1, z, -T.pr, 0.9, 0.86, 0.72);
      }
    }
    // Scope glints by day and scope lights by night, for every sniper who has you in his sights.
    glints(L, night, cam, t) {
      // a cigarette end glowing in the dark: brighter as he draws on it
      if (night > 0.3) for (const e of this.list) {
        if (!e.alive || !e.idle || e.idle.k !== 'smoke' || Math.abs(e.x - cam.x) > 250 || Math.abs(e.z - cam.z) > 250) continue;
        const pf = this.puff(e), fx = Math.sin(e.yaw), fz = -Math.cos(e.yaw), rx = Math.cos(e.yaw), rz = Math.sin(e.yaw), s = e.kit ? e.kit.s : 1;
        const x = e.x + fx * (0.12 + 0.12 * (1 - pf)) - rx * 0.12 * (1 - pf), y = e.y + (1.55 - 0.42 * (1 - pf)) * s, z = e.z + fz * (0.12 + 0.12 * (1 - pf)) - rz * 0.12 * (1 - pf);
        L.glow.v(x, y, z, 255, 120, 40, (60 + 150 * pf) * night);
      }
      for (const e of this.list) {
        if (!e.sniper || !e.alive || !(e.glint > 0.05)) continue;
        const fx = Math.sin(e.yaw), fz = -Math.cos(e.yaw), sx = e.x + fx * 0.45, sy = e.y + e.ht - 0.28, sz = e.z + fz * 0.45;
        const dx = cam.x - sx, dz = cam.z - sz, d = Math.hypot(dx, dz) || 1, facing = (dx * fx + dz * fz) / d;
        if (night > 0.5) {
          // a thin red line toward you, and its spot
          // (to the player he has in his scope; on a machine that only draws him, the one ghostUpdate was told about)
          const T = e.tgt, tx = T ? T.x - sx : 0, tz = T ? T.z - sz : 0, td = Math.hypot(tx, tz) || 1, ty = T ? (T.y + 1.2) - sy : 0, n = T ? Math.min(90, Math.ceil(td / 3)) : 0;
          // points near your eye are drawn smaller (a glow's size grows as it comes closer), and none right in your face
          for (let i = 1; i <= n; i++) { const u = i / n, x = sx + tx * u, y = sy + ty * u, z = sz + tz * u, dc = Math.hypot(x - cam.x, y - cam.y, z - cam.z); if (dc < 4) continue; L.glow.v(x, y, z, 255, 30, 24, 14 * e.glint * clamp(dc / 60, 0.08, 1)); }
          L.glow.v(sx, sy, sz, 255, 60, 40, 60 * e.glint);
        } else if (facing > 0.9) {
          const fl = 0.55 + 0.45 * Math.sin(t * 7 + e.seed); L.glow.v(sx, sy, sz, 255, 232, 160, (170 + 85 * fl) * e.glint * clamp((facing - 0.9) * 12, 0, 1));
        }
      }
    }

  });
})(window.G);
