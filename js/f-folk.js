// Greyline, Forgotten: the islanders' days (0.14.0).
// f-world.js walks them about their village; this gives them a home with a door and a life around it:
//  - shooting nearby sends them running home: they go in, shut the door, and after a while peek out, then carry on
//  - in the evening each goes home at their own bedtime and comes out again in the morning; the lamp goes out late
//  - by day some go to the shop to talk, some sweep their doorstep
//  - point a gun at one and they back away with their hands up a little; a village that dislikes you looks away and
//    may go in and shut the door; one that likes you greets you
// The host runs their lives (F.folkLife, called by folkTick); every machine runs the lamps and the greetings for its
// own player.
(G => {
  'use strict';
  const F = G.F, TAU = Math.PI * 2;
  const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const hsh = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  const hour = () => F.absH % 24;
  const auth = () => (F.auth ? F.auth() : true);

  // ---------------------------------------------------------------- homes
  // homes[v]: one for each door of village v (site.homes from sites-places.js): the spot just outside (o), the door,
  // a spot just inside (i), whether it is the shop or the pub, and the lamps of that house.
  let W = null, homes = null;
  function roofed(w, x, z, y) {                                         // (as in f-loot.js)
    const S = w.solids, bl = w.solidGrid.get(((z / 16) | 0) * G.GW + ((x / 16) | 0)); if (!bl) return false;
    for (const o of bl) { if (S[o + 6] < y + 1.6 || S[o + 6] > y + 7) continue; const ax = x - S[o], az = z - S[o + 1]; if (Math.abs(ax * S[o + 4] + az * S[o + 5]) < S[o + 2] && Math.abs(-ax * S[o + 5] + az * S[o + 4]) < S[o + 3]) return true; }
    return false;
  }
  function setup() {
    const w = F.world; if (!w || !F.hamlets || !F.folk || !w.doors) return false;
    W = w; homes = F.hamlets.map(() => []);
    for (const s of w.sites) if (s.homes) {
      let vi = -1, bd = 1e9; F.hamlets.forEach((H, i) => { const d = Math.hypot(H.x - s.x, H.z - s.z); if (d < bd) { bd = d; vi = i; } });
      if (vi < 0 || bd > 160) continue;
      for (const d of s.homes) {
        let door = null, dd = 3; for (const p of w.doors) { const q = Math.hypot(p.x - d[0], p.z - d[1]); if (q < dd) { dd = q; door = p; } }
        if (!door) continue;
        const ux = door.x - d[0], uz = door.z - d[1], L = Math.hypot(ux, uz) || 1, nx = ux / L, nz = uz / L;
        const h = { ox: d[0], oz: d[1], fx: d[2], fz: d[3], ix: door.x + nx * 1.5, iz: door.z + nz * 1.5, nx, nz, door, shop: !!d[6], lamps: [], bed: 0, n: 0 };
        for (const l of w.lights) if (l.kind === 'lamp' && l.indoor && Math.hypot(l.x - (door.x + nx * 2.6), l.z - (door.z + nz * 2.6)) < 4.5 && Math.abs(l.y - door.y) < 6.5) h.lamps.push(l);
        homes[vi].push(h);
      }
    }
    // a farm has no list of its own: any unlocked door near it, inside being the side with a roof over it
    F.hamlets.forEach((H, vi) => {
      if (homes[vi].length) return;
      for (const door of w.doors) {
        if (door.locked || door.sealed || !door.f || Math.hypot(door.x - H.x, door.z - H.z) > 45) continue;
        const cs = Math.cos(door.f[3]), sn = Math.sin(door.f[3]); let nx = door.alongX ? -sn : cs, nz = door.alongX ? cs : sn;
        const inA = roofed(w, door.x + nx * 1.5, door.z + nz * 1.5, door.y), inB = roofed(w, door.x - nx * 1.5, door.z - nz * 1.5, door.y);
        if (inA === inB) continue; if (inB) { nx = -nx; nz = -nz; }
        homes[vi].push({ ox: door.x - nx * 1.1, oz: door.z - nz * 1.1, fx: door.x - nx * 2.4, fz: door.z - nz * 2.4, ix: door.x + nx * 1.5, iz: door.z + nz * 1.5, nx, nz, door, shop: false, lamps: [], bed: 0, n: 0 });
      }
    });
    // everyone who is not kept at a post gets a home in their own village (children share with the grown-ups)
    const cnt = homes.map(() => 0);
    for (const c of F.folk) {
      c.home = -1; c.here = true; c.eye = c.kid ? 1.15 : 1.62;
      c.bed = c.kid ? 19.2 + hsh(c.i, 1) * 1.2 : 19.6 + hsh(c.i, 1) * 2.8; c.wake = 5.5 + hsh(c.i, 2) * 1.8;
      if (c.post) continue;
      const L = homes[c.v]; if (!L || !L.length) continue;
      const own = L.filter(h => !h.shop).sort((p, q) => (q.lamps.length ? 1 : 0) - (p.lamps.length ? 1 : 0)), pool = own.length ? own : L, h = pool[cnt[c.v]++ % pool.length];
      c.home = L.indexOf(h); h.n++; h.bed = Math.max(h.bed, c.bed);
    }
    for (const L of homes) for (const h of L) h.off = h.n ? h.bed + 0.7 + hsh(h.ix | 0, 3) * 0.8 : 21.5 + hsh(h.ix | 0, 4) * 2.2;
    return true;
  }
  const homeOf = c => (c.home >= 0 && homes && homes[c.v] ? homes[c.v][c.home] : null);

  // ---------------------------------------------------------------- moving
  function follow(c, dt, sp) {
    const q = c.path[c.pi], dx = q[0] - c.x, dz = q[1] - c.z, d = Math.hypot(dx, dz);
    if (d < 0.45) { if (++c.pi >= c.path.length) { c.path = null; return true; } return false; }
    c.yaw += wrap(Math.atan2(dx, -dz) - c.yaw) * Math.min(1, dt * 6);
    const s = Math.min(d, sp * dt); c.x += dx / d * s; c.z += dz / d * s; c.walk = 1; c.stuck = (c.stuck || 0) + dt;
    return false;
  }
  // straight to a point (through a doorway, where the paths do not go)
  function step(c, dt, x, z, sp) {
    const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (d < 0.12) { c.walk = 0; return true; }
    c.yaw += wrap(Math.atan2(dx, -dz) - c.yaw) * Math.min(1, dt * 7);
    const s = Math.min(d, sp * dt); c.x += dx / d * s; c.z += dz / d * s; c.walk = 1; return false;
  }
  const speed = c => (c.run ? (c.kid ? 3.6 : 3.3) : (c.kid ? 2.0 : 1.25));
  function endTalk(c) {
    if (c.job === 1 && c.mate !== undefined) { const m = F.folk[c.mate]; if (m && m.job === 1 && m.mate === c.i) { m.job = 0; m.wait = Math.min(m.wait, 1 + Math.random() * 3); } }
    c.mate = undefined;
  }
  function walkTo(c, x, z, lf) {
    let path = null; try { path = F.nav.find(c.x, c.z, x, z); } catch (err) { path = null; }
    if (!path || !path.length) { if (Math.hypot(x - c.x, z - c.z) < 25) path = [[x, z]]; else return false; }
    endTalk(c); c.path = path; c.pi = 0; c.lf = lf; c.stuck = 0; c.tx = x; c.tz = z; c.job = 0; return true;
  }
  function goHome(c, hm, why) {
    if (c.navT > F.clock) return false;                       // (no way found a moment ago: do not search again every frame)
    if (!walkTo(c, hm.ox, hm.oz, 1)) { c.navT = F.clock + 8 + Math.random() * 6; if (why === 'flee') c.cower = 6 + Math.random() * 4; else c.wait = 10; return false; }
    c.why = why; c.run = why === 'flee' ? 1 : 0; return true;
  }
  const setDoor = (hm, open, c) => { if (!!hm.door.open !== open && !hm.door.locked) G.setDoor(W, hm.door, open, c ? { by: c } : {}); };

  // ---------------------------------------------------------------- who is about
  const wet = () => !!(F.weather && (F.weather.rain > 0.45 || F.weather.storm > 0.3));
  const players = () => F.squad.filter(e => e && e.here && !e.out && !e.dead && !e.downed);
  function aimedAt(c, e) {
    if (!(e.ads > 0.5)) return false;
    const dx = c.x - e.x, dz = c.z - e.z, d = Math.hypot(dx, dz); if (d > 22 || d < 0.5) return false;
    return (Math.sin(e.yaw) * dx - Math.cos(e.yaw) * dz) / d > 0.97;
  }
  const rankAt = v => { try { return v < 3 && F.fac && F.fac.rank ? F.fac.rank(v) : 0; } catch (err) { return 0; } };

  // ---------------------------------------------------------------- one islander, once a frame (host only)
  // lf: 0 their old day (f-world.js), 1 going home, 2 going in, 3 inside, 4 coming out, 5 on an errand, 6 backing off, 7 at the door looking out
  F.folkLife = function (c, dt) {
    if (W !== F.world && !setup()) return false;
    if (c.post) return false;
    if (c.scare > 0) c.scare -= dt;
    if (c.cower > 0) return false;
    const hm = homeOf(c), h = hour(), night = h >= c.bed || h < c.wake;
    switch (c.lf | 0) {
      case 0: {
        if (hm && c.scare > 0) { if (goHome(c, hm, 'flee')) return true; return false; }
        if (hm && night) { if (goHome(c, hm, 'night')) return true; return false; }
        // (0.16) a proper downpour sends most of them indoors until it eases; the hardy few carry on, hunched against it
        if (hm && wet() && !c.post && (c.i * 7) % 10 < 7) { if (goHome(c, hm, 'rain')) return true; }
        // a gun pointed at them
        for (const e of players()) if (aimedAt(c, e)) { endTalk(c); c.path = null; c.lf = 6; c.bk = 1.8 + Math.random() * 1.4; c.from = e; c.job = 11; c.run = 0; return true; }
        // somebody walks past: look at them, or away
        const pl = players(); let near = null, nd = 6;
        for (const e of pl) { const d = Math.hypot(e.x - c.x, e.z - c.z); if (d < nd) { nd = d; near = e; } }
        if (near && !c.path && c.job !== 1 && c.job !== 2 && c.job !== 3) {
          const rk = rankAt(c.v), to = Math.atan2(near.x - c.x, -(near.z - c.z));
          c.yaw += wrap((rk < 0 ? to + Math.PI : to) - c.yaw) * Math.min(1, dt * 2.5);
          // in a village that dislikes you, some go in and shut the door
          if (rk < 0 && hm && !c.kid && (c.shunT || 0) < F.clock && Math.hypot(hm.ox - c.x, hm.oz - c.z) < 25) {
            c.shunT = F.clock + 60;
            if (Math.random() < 0.45 && goHome(c, hm, 'shun')) { c.hold = 25 + Math.random() * 25; return true; }
          }
        }
        // about to set off somewhere: now and then an errand of their own instead
        if (!c.path && c.wait - dt <= 0 && !c.kid && hm) {
          const L = homes[c.v], shop = L.find(q => q.shop), q = Math.random();
          if (shop && h > 8 && h < 17.5 && q < 0.22) {
            const a = Math.random() * TAU, r = 1.2 + Math.random() * 2.4;
            if (walkTo(c, shop.fx + Math.sin(a) * r, shop.fz + Math.cos(a) * r, 5)) { c.after = 'market'; return true; }
          } else if (q < 0.4 && h > 7 && h < 18.5) {
            const sx = hm.ox - hm.nx * 0.6 + (Math.random() - 0.5) * 1.4 * hm.nz, sz = hm.oz - hm.nz * 0.6 - (Math.random() - 0.5) * 1.4 * hm.nx;
            if (walkTo(c, sx, sz, 5)) { c.after = 'sweep'; return true; }
          }
        }
        return false;
      }
      case 1: {                                                          // going home
        if (!hm) { c.lf = 0; return false; }
        if (c.why === 'night' && !night) { c.lf = 0; c.path = null; c.wait = 2; c.walk = 0; return true; }
        if (!c.path) { c.path = [[hm.ox, hm.oz]]; c.pi = 0; }
        if (follow(c, dt, speed(c)) || c.stuck > 90) { c.path = null; c.lf = 2; c.seg = 0; }
        return true;
      }
      case 2: {                                                          // in through the door
        if (c.seg === 0) { if (Math.hypot(hm.door.x - c.x, hm.door.z - c.z) < 1.7) setDoor(hm, true, c); if (step(c, dt, hm.door.x, hm.door.z, speed(c))) c.seg = 1; return true; }
        const side = (hsh(c.i, 5) - 0.5) * 1.2, deep = hsh(c.i, 6) * 0.6, ix = hm.ix + hm.nx * deep + hm.nz * side, iz = hm.iz + hm.nz * deep - hm.nx * side;
        if (step(c, dt, ix, iz, speed(c))) {
          c.lf = 3; c.walk = 0; c.run = 0; c.job = 0; c.inT = F.clock;
          // (the door is shut behind them, unless somebody else of the house is still on the way in)
          if (!F.folk.some(o => o !== c && o.lf === 2 && o.v === c.v && o.home === c.home && o.seg === 0)) setDoor(hm, false, null);
        }
        return true;
      }
      case 3: {                                                          // inside
        c.walk = 0; c.yaw += Math.sin(F.clock * 0.2 + c.i) * dt * 0.12;
        let out = false;
        if (c.why === 'flee') out = !(c.scare > 0) && !night;
        else if (c.why === 'night') out = !night;
        else if (c.why === 'rain') out = !wet();
        else { c.hold = (c.hold || 0) - dt; out = c.hold <= 0; }
        if (c.scare > 0) out = false;
        if (night && c.why !== 'night') c.why = 'night';
        if (out && F.clock - c.inT > 4) { c.lf = 4; c.seg = 0; c.peek = c.why === 'flee' ? 1 : 0; }
        return true;
      }
      case 4: {                                                          // out again
        if (c.scare > 0) { c.lf = 2; c.seg = 1; c.run = 1; return true; }
        if (c.seg === 0) { if (Math.hypot(hm.door.x - c.x, hm.door.z - c.z) < 1.9) setDoor(hm, true, c); if (step(c, dt, hm.door.x, hm.door.z, speed(c))) c.seg = 1; return true; }
        if (step(c, dt, hm.ox, hm.oz, speed(c))) {
          if (c.peek) { c.lf = 7; c.look = 5 + Math.random() * 5; c.yaw = Math.atan2(-hm.nx, hm.nz); }
          else { c.lf = 0; c.wait = 1 + Math.random() * 4; c.why = null; if (Math.random() < 0.5 && !F.folk.some(o => o !== c && o.home === c.home && o.v === c.v && (o.lf === 3 || o.lf === 4 || o.lf === 2))) setDoor(hm, false, null); }
        }
        return true;
      }
      case 7: {                                                          // at the door, looking out
        c.walk = 0; c.look -= dt;
        c.yaw = Math.atan2(-hm.nx, hm.nz) + Math.sin(F.clock * 0.9 + c.i) * 0.7;
        if (c.scare > 0 && F.clock - (c.scT || 0) < 3) { c.lf = 2; c.seg = 1; c.run = 1; c.why = 'flee'; return true; }
        if (c.look <= 0) { c.lf = 0; c.peek = 0; c.why = null; c.wait = 1 + Math.random() * 3; }
        return true;
      }
      case 5: {                                                          // on an errand
        if (hm && (c.scare > 0 || night)) { c.lf = 0; return false; }
        if (!c.path) { c.lf = 0; return false; }
        c.run = 0;
        if (follow(c, dt, speed(c)) || c.stuck > 60) {
          c.path = null; c.walk = 0; c.lf = 0;
          if (c.after === 'sweep') { c.job = 10; c.wait = 12 + Math.random() * 14; if (hm) c.yaw = Math.atan2(-hm.nx, hm.nz) + (Math.random() - 0.5) * 1.2; }
          else {
            c.job = 0; c.wait = 18 + Math.random() * 20;
            const m = F.folk.find(o => o !== c && o.v === c.v && !o.post && !o.kid && !o.path && !o.dead && (o.lf | 0) === 0 && o.job !== 1 && Math.hypot(o.x - c.x, o.z - c.z) < 3.4);
            if (m) { c.job = m.job = 1; c.mate = m.i; m.mate = c.i; m.wait = c.wait; c.yaw = Math.atan2(m.x - c.x, -(m.z - c.z)); m.yaw = c.yaw + Math.PI; }
          }
          c.after = null;
        }
        return true;
      }
      case 6: {                                                          // backing off from a gun
        const e = c.from; c.bk -= dt;
        if (!e || !e.here) { c.lf = 0; c.job = 0; return false; }
        const dx = c.x - e.x, dz = c.z - e.z, d = Math.hypot(dx, dz) || 1;
        c.yaw += wrap(Math.atan2(-dx, dz) - c.yaw) * Math.min(1, dt * 6);
        const nx = c.x + dx / d * 0.9 * dt, nz = c.z + dz / d * 0.9 * dt;
        if (F.nav && F.nav.clear(c.x, c.z, nx + dx / d * 0.3, nz + dz / d * 0.3)) { c.x = nx; c.z = nz; c.walk = 1; } else c.walk = 0;
        if (aimedAt(c, e)) c.bk = Math.max(c.bk, 0.6);
        if (c.bk <= 0) {
          c.walk = 0; c.lf = 0; c.from = null; c.job = 0;
          // a long look down a barrel is enough: home
          if (hm && Math.random() < 0.6) { c.scare = 25 + Math.random() * 20; goHome(c, hm, 'flee'); } else c.wait = 2 + Math.random() * 3;
        }
        return true;
      }
    }
    return false;
  };

  // Shooting nearby: the ones with a home to go to run for it (after a moment's start); the rest crouch where they are.
  F.folkScare = function (x, z, R) {
    if (!F.folk || !auth()) return; if (W !== F.world) setup(); R = R || 90;
    for (const c of F.folk) {
      if (c.dead) continue; const d = Math.hypot(c.x - x, c.z - z); if (d >= R) continue;
      if (c.post || !(c.home >= 0)) { c.cower = 7 + Math.random() * 5; continue; }
      if (!(c.scare > 0) && (c.lf | 0) !== 3) c.cower = 0.5 + Math.random() * 0.9;
      if (!(c.scare > 0) && d < 70 && F.clock > (F._scrT || 0) && Math.random() < 0.4 && G.Audio.rec && G.Audio.rec.play) { F._scrT = F.clock + 1.5; G.Audio.rec.play(c.kid ? 'v_screamkid' : 'v_scream', [c.x, c.y + 1.5, c.z], 0.6, { ref: 30, max: 400, rate: c.kid ? 1.12 : 0.9 + Math.random() * 0.2 }); }
      c.scare = 45 + Math.random() * 40; c.scT = F.clock;
    }
  };
  // after a rest the day starts afresh
  F.folkReset = function (c) { c.scare = 0; c.run = 0; c.from = null; if (c.lf === 1 || c.lf === 5 || c.lf === 6 || c.lf === 7) { c.lf = 0; c.path = null; } };

  // ---------------------------------------------------------------- on every machine
  // The lamps of a house go out a little after the last of it goes to bed.
  function lamps() {
    const h = hour();
    for (const L of homes) for (const hm of L) if (!hm.shop && hm.lamps.length) { const off = h >= hm.off || h < 5.2; for (const l of hm.lamps) l.off = off; }
  }
  // what they say to you as you go by
  const LINES = {
    '-1': ['Leave us alone.', 'Go away.', 'We don\'t want trouble here.', 'Not you again.', 'Keep walking.'],
    '0': ['Can I help you?', 'We don\'t see many new faces.', 'Hm.', 'You lost?', 'Watch yourself out there.'],
    '1': ['Hello.', 'Mind how you go.', 'Still about, then?', 'Quiet today.'],
    '2': ['Good to see you.', 'Thanks for your help.', 'Things are better since you came.', 'Stay safe out there.'],
    '3': ['Good to see you again, friend.', 'You\'re always welcome here.', 'Come by the pub later.', 'We owe you a lot.']
  };
  const KID = ['Hi!', 'Hello!', 'Is that a real gun?', 'Where are you from?', 'Are you a soldier?'];
  let sayT = 0;
  function say(c, text) { for (let i = F.bubbles.length - 1; i >= 0; i--) if (F.bubbles[i].e === c) F.bubbles.splice(i, 1); F.bubbles.push({ e: c, text, t: 3.2 }); }
  function talk(dt) {
    const me = F.me; if (!me || !me.here || me.out || !F.bubbles || (sayT -= dt) > 0) return;
    sayT = 0.4; const h = hour();
    let best = null, bd = 4.8;
    for (const c of F.folk) {
      if (c.dead || c.cower > 0 || !F.hamlets[c.v] || !F.hamlets[c.v].near) continue;
      const d = Math.hypot(c.x - me.x, c.z - me.z); if (d >= 18 || Math.abs(c.y - me.y) > 3) continue;
      if (aimedAt(c, me) && (c.saidT || 0) < F.clock) { c.saidT = F.clock + 8; say(c, c.kid ? 'Mum!' : ['Don\'t shoot!', 'Please, don\'t!', 'Easy! Easy!', 'Put that down!'][(Math.random() * 4) | 0]); sayT = 2; return; }
      if (d < bd && (c.saidT || 0) < F.clock && !c.walk) { bd = d; best = c; }
    }
    if (!best || me.ads > 0.5) return;
    const c = best, rk = rankAt(c.v);
    c.saidT = F.clock + 70 + Math.random() * 40; sayT = 5;
    if (Math.random() < 0.25) return;                                    // (not everyone says something)
    let text;
    if (c.kid) text = rk < 0 ? null : KID[(Math.random() * KID.length) | 0];
    else if ((h >= 21 || h < 5) && rk >= 0) text = ['It\'s late.', 'You should get indoors.', 'Can\'t sleep either?'][(Math.random() * 3) | 0];
    else if (rk >= 0 && rk <= 1 && Math.random() < 0.4) text = h < 12 ? 'Morning.' : h < 18 ? 'Afternoon.' : 'Evening.';
    else { const L = LINES[String(Math.max(-1, Math.min(3, rk)))]; text = L[(Math.random() * L.length) | 0]; }
    if (text && rk >= 1 && !c.post) c.wave = F.clock + 2.2;
    if (text) { say(c, text); if (!c.kid && G.Audio.rec && G.Audio.rec.play) G.Audio.rec.play('v_greet', [c.x, c.y + 1.6, c.z], 0.45, { ref: 8, max: 40, rate: c.vp || (c.vp = 0.88 + Math.random() * 0.22) }); }
  }
  const wt0 = F.worldTick;
  F.worldTick = function (dt, env) {
    wt0.call(this, dt, env);
    if (!F.folk || !F.world) return;
    if (W !== F.world && !setup()) return;
    lamps(); talk(dt);
  };
})(window.G = window.G || {});
