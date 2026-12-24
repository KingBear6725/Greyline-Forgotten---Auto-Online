'use strict';
// Greyline, Forgotten - stage 6: what there is to ride, and the sea.
// Dirt bikes, quads, old cars, tractors and trucks left about the island; fishing boats, inflatables, a speedboat and
// jet skis at the jetties; supplies in the back of a truck; rough water, boats that sink, and the smugglers' two patrol
// boats with the men who crew them. The host decides it all; every machine lays the same things in the same places.
// What has to last is kept with the island's shared things (F.isl.rd): the loads in the trucks and the jetty's fuel.
(function (G) {
  const N = G.Net, F = G.F, X = F.fac, J = F.jobs, IT = F.ITEMS, { clamp } = G, auth = () => N.mode !== 'guest', VB = G.VEHICLE_BY_ID;
  const R = F.rides = { T: [], boats: [], men: [[], []], sea: 0, CARGO: 12, fort: -1 };
  const H = () => F.world.spots.foes, toast = (t, s) => { if (F.hud) F.hud.toast(t, s || 4); };
  const wrap = a => { a %= 6.283185307; return a > 3.141592654 ? a - 6.283185307 : a < -3.141592654 ? a + 6.283185307 : a; };
  const site = n => F.world.sites.find(s => s.name === n), depth = (x, z) => F.world.waterAt(x, z) - F.world.heightAt(x, z);
  const night = () => { const h = F.absH % 24; return h < F.DAWN || h >= F.DUSK; };

  // ---------------------------------------------------------------- what is kept
  // cg = vehicle: the slots in its back; tk = cans in the fuel store at the jetties
  F.rideFresh = () => ({ cg: {}, tk: 0 });
  F.rideFix = function (i) {
    const o = F.rideFresh(); if (!i || typeof i !== 'object') return o;
    for (const k in i.cg || {}) { const A = F.slotsFix(i.cg[k], R.CARGO); if (A.some(Boolean)) o.cg[k | 0] = A; }
    o.tk = clamp(i.tk | 0, 0, 20); return o;
  };
  const S = R.s = () => F.isl.rd || (F.isl.rd = F.rideFresh());

  // ---------------------------------------------------------------- where everything is left
  // [vehicle, the place it stands by, how far from it at least, and at most]
  const LAND = [
    ['bike', 'landing', 18, 34], ['bike', 'cabin1', 6, 20], ['bike', 'shelter2', 5, 18], ['bike', 'tower2', 10, 24], ['bike', 'hide3', 5, 18],
    ['quad', 'farm1', 9, 26], ['quad', 'farm5', 9, 26], ['quad', 'airstrip', 60, 130], ['quad', 'manor1', 18, 34],
    ['car', 'hesk', 14, 36], ['car', 'keld', 14, 36], ['car', 'sandvoe', 14, 36], ['car', 'varnock', 24, 64], ['car', 'farm2', 9, 26], ['car', 'lighthouse', 10, 30],
    ['tractor', 'hesk', 26, 50], ['tractor', 'keld', 26, 50], ['tractor', 'farm3', 8, 26], ['tractor', 'farm7', 8, 26],
    ['truck', 'mine', 30, 80], ['truck', 'depot1', 8, 26]
  ];
  // [boat, jetty, which end of its head]
  const BOATS = [['rib', 'landing', 1], ['skiff', 'landing', -1], ['skiff', 'heskDock', 1], ['skiff', 'sandvoeDock', -1], ['skiff', 'keldDock', 1], ['rib', 'safe2Dock', 1], ['jetski', 'safe2Dock', -1], ['rib', 'morrowPier', -1]];
  const HARB = ['skiff', 'jetski', 'speedboat'];
  const SEATS = { car: [[-0.38, -0.1], [0.38, -0.1], [-0.38, -0.95], [0.38, -0.95]], rib: [[0.3, -1.2], [-0.6, -0.6], [0.6, 0.05], [-0.6, 0.6]], skiff: [[0.45, -1.6], [-0.35, -1.4], [0.35, 0.2], [-0.35, 0.2]], speedboat: [[0.35, -0.35], [-0.35, -0.35], [0.5, -1.9], [-0.5, -1.9]] };
  const own = (V, fuel) => { const n = (V.def.model.seats || [V.def.seat]).length; V.occ = new Array(n).fill(-1); V.buf = []; V.lightsOn = false; V.fuel = fuel; V.up = 0; V.x0 = V.x; V.z0 = V.z; V.yaw0 = V.yaw; return V; };
  // The mooring at either end of a jetty's head (side 1 or -1), or a boat's length further off (k), bow to the sea.
  R.moor = function (s, id, side, k) {
    const d = VB[id], c = Math.cos(s.rot || 0), n = Math.sin(s.rot || 0), lx = side * (3 + d.wid / 2 + 0.55 + (k || 0) * 3.2), lz = (s.len || 17) + 1.2 - (k || 0) * 1.5;
    return [s.x + lx * c - lz * n, s.z + lx * n + lz * c, (s.rot || 0) + Math.PI];
  };
  const veh0 = F.facVehicles;
  F.facVehicles = function (veh) {
    for (const k in SEATS) { VB[k].model.seats = SEATS[k]; if (VB[k].lo) VB[k].lo.seats = SEATS[k]; }
    veh0(veh); const w = F.world, rnd = G.rng(w.seed ^ 0x21DE5);
    const add = (id, x, z, yaw, fuel) => { const V = veh.add(id, x, z, yaw); V.id = veh.list.length - 1; return own(V, fuel); };
    R.addLand(veh, LAND, rnd);
    for (const [id, at, side] of BOATS) { const s = site(at); if (!s) continue; const p = R.moor(s, id, side); add(id, p[0], p[1], p[2], 30 + Math.round(rnd() * 40)); }
    if (site('harbourDock')) HARB.forEach((id, i) => { const p = R.moor(site('harbourDock'), id, i === 1 ? -1 : 1, i === 2 ? 1 : 0); add(id, p[0], p[1], p[2], 30 + Math.round(rnd() * 40)); });
    else { const h = site('harbour'), c = Math.cos(h.rot), n = Math.sin(h.rot); HARB.forEach((id, i) => { const q = h.boats[i]; add(id, h.x + q[0] * c - q[1] * n, h.z + q[0] * n + q[1] * c, h.rot + Math.PI, 30 + Math.round(rnd() * 40)); }); }
    // the smugglers' two patrol boats
    R.boats = beats().map((T, i) => { const V = add('speedboat', T.home[0], T.home[1], T.yaw, 70); V.truck = 80 + i; V.sea = i; return V; });
    R.hook(veh); R.crews();
  };
  // Land vehicles left by places: [vehicle, place, nearest, furthest], on flat open ground clear of doors, safehouses
  // and the village stalls. Also used by f-roads.js (0.17), which adds its own after everything else.
  R.addLand = function (veh, LIST, rnd) {
    const w = F.world, add = (id, x, z, yaw, fuel) => { const V = veh.add(id, x, z, yaw); V.id = veh.list.length - 1; return own(V, fuel); }, out = [];
    for (const [id, at, r0, r1] of LIST) {
      const s = site(at), d = VB[id]; let q = null; if (!s) continue;
      for (let i = 0; i < 160 && !q; i++) {
        const r = r0 + (r1 - r0) * (i / 160), a = rnd() * 6.2832, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r, g = w.heightAt(x, z);
        if (g < 1.2 || w.slopeAt(x, z) > 0.22 || w.floorAt(x, z, g + 2.5) - g > 0.25) continue;
        const p = veh.spot(d, x, z, rnd() * 6.2832); if (!p || Math.hypot(p[0] - x, p[1] - z) > 0.1) continue;
        const L = [[0, 0], [d.len / 2, 0], [-d.len / 2, 0]].map(o => [x + Math.sin(p[2]) * o[0], z - Math.cos(p[2]) * o[0]]);
        if (L.some(o => Math.abs(w.heightAt(o[0], o[1]) - g) > 0.7) || w.doors.some(o => Math.hypot(o.x - x, o.z - z) < d.len / 2 + 2) || w.spots.safehouses.some(o => Math.hypot(o.x - x, o.z - z) < 15)) continue;
        if (w.spots.villages.some(v => v.stand.some(o => Math.hypot((o.x === undefined ? o[0] : o.x) - x, (o.z === undefined ? o[1] : o.z) - z) < d.len / 2 + 1.2))) continue;
        q = p;
      }
      if (!q) q = veh.spot(d, s.x + r1, s.z, 0) || veh.spot(d, s.x + r1 + 10, s.z + 8, 0) || veh.spot(d, s.x - r1, s.z, 0) || [s.x + r1, s.z, 0];      // (0.13: never left standing inside a building)
      out.push(add(id, q[0], q[1], q[2], 18 + Math.round(rnd() * 45)));
    }
    return out;
  };
  R.own = own;

  // ---------------------------------------------------------------- names, seats, getting out of a boat
  const NAME = { pickup: 'gun truck', truck: 'truck', bike: 'dirt bike', quad: 'quad', car: 'old car', tractor: 'tractor', rib: 'inflatable', skiff: 'fishing boat', speedboat: 'speedboat', jetski: 'jet ski', wagon: 'old 4x4', muscle: 'old muscle car', mudder: 'mud truck', camper: 'camper', duck: 'amphibious truck' };
  F.carName = (V, cap) => { const n = NAME[V.def.id] || 'scout car'; return cap ? n[0].toUpperCase() + n.slice(1) : n; };
  // Standing seats: the gun in the back of a gun truck, and the back of a truck, where you can shoot over the cab.
  F.standSeat = (V, k) => F.gunSeat(V, k) || (V.def.id === 'truck' && k > 1);
  F.seatWord = (V, k) => {
    const d = V.def, n = F.carName(V, true), f = '   F get out.   Fuel ' + Math.round(V.fuel) + '%';
    if (k === 0) return d.boat ? n + ':  W S go and back off   A D steer   L lights' + f + '   Go gently to keep the engine low.' : n + ':  W S drive   A D steer   Space brake   L lights' + (d.hiBeam ? ' (again: high beam)' : '') + '   ' + F.keyOf('fire') + ' horn   ' + F.keyOf('reload') + ' radio' + (d.id === 'mudder' ? '   ' + F.keyOf('grapple') + ' winch' : '') + f;
    return F.gunSeat(V, k) ? 'You are on the machine gun.   F get down' : F.standSeat(V, k) ? 'You are standing in the back of the truck: you can shoot all round.   F get down' : 'You are a passenger: you can shoot from your seat.   F get out';
  };
  // Out of a boat: onto the jetty or the shore if it is near enough to step across, or else into the water beside it.
  F.boatOut = function (c, V, seat) {
    const w = F.world, s = (V.def.model.seats || [V.def.seat])[seat] || V.def.seat, cy = Math.cos(V.yaw), sy = Math.sin(V.yaw), x0 = V.x + cy * s[0] + sy * s[1], z0 = V.z + sy * s[0] - cy * s[1], wl = w.waterAt(V.x, V.z); let best = null, bd = 1e9;
    for (let r = 0.8; r < 6.6; r += 0.45) for (let i = 0; i < 20; i++) {
      const a = i * 0.31416, x = V.x + Math.cos(a) * (r + V.def.wid * 0.3), z = V.z + Math.sin(a) * (r + V.def.wid * 0.3), y = w.floorAt(x, z, wl + 1.7), d = Math.hypot(x - x0, z - z0);
      if (d >= bd || y < w.waterAt(x, z) + 0.05 || y > wl + 1.75 || F.blocked(x, z, y + 0.3, y + 1.6, 0.32)) continue; bd = d; best = [x, y, z];
    }
    if (best) { c.x = best[0]; c.y = best[1]; c.z = best[2]; return; }
    const sd = V.def.wid / 2 + 0.7; c.x = V.x + cy * sd; c.z = V.z + sy * sd; c.y = Math.max(w.heightAt(c.x, c.z), w.waterAt(c.x, c.z) - 1.35);
  };
  // Thrown off a bike that has gone over, or out of a boat by a wave.
  const thrown = (V, why, dmg) => { if (!F.me || F.me.veh !== V.id) return; const vx = Math.sin(V.yaw) * V.v, vz = -Math.cos(V.yaw) * V.v, sp = Math.abs(V.v); F.leaveSeat(true); if (!V.def.boat && F.phys) F.phys.throwOff(vx * 0.6, vz * 0.6, 2, sp); toast(why, 4); if (dmg > 0 && !F.godly) F.hurt(dmg, V.x, V.z, 'trap', null); };
  R.hook = function (veh) {
    veh.onThrown = (V, v) => thrown(V, V.def.two ? 'The bike goes out from under you.' : V.down ? 'It rolls over and you are thrown out.' : 'The crash throws you clear.', Math.min(38, 4 + v * 1.3));
    // 0.13.2: a crash hurts whoever is aboard, on every machine (on a bike or a quad far more than behind a windshield)
    veh.onCrashHurt = (V, sp) => { crashHurt(V, sp); if (V.occ.some(id => id >= 0 && id !== N.me)) N.send('vcr', [V.id, Math.round(sp)]); };
  };
  const crashHurt = (V, sp) => {
    if (!F.me || F.me.veh !== V.id || F.godly || !(sp > 8)) return; const dmg = Math.min(45, (sp - 8) * (G.OPEN_VEHICLE[V.def.id] ? 2.6 : 1.3));
    if (dmg >= 1) { F.hurt(dmg, V.x, V.z, 'trap', null); if (dmg > 12) toast(G.OPEN_VEHICLE[V.def.id] ? 'The crash knocks you about.' : 'You are thrown against the door in the crash.', 3); }
  };
  N.on('vcr', (m, from) => { if (!m || !F.veh || !F.live()) return; if (N.isHost()) N.sendBut(from, 'vcr', m); const V = F.veh.list[m[0] | 0]; if (V) crashHurt(V, +m[1]); });
  // Which parts are broken, in words (car parts put them all right).
  F.carBroken = V => [V.eng !== undefined && V.eng < 0.95 && 'engine', V.nflat > 0 && (V.lostW >= 0 ? 'a wheel' : V.nflat > 1 ? V.nflat + ' tires' : 'a tire'), V.leak > 0 && 'fuel tank', V.glassOff && V.def.model.glass && 'glass',
    (V.lampOut & 3) && ((V.lampOut & 3) === 3 ? 'headlamps' : 'a headlamp'), (V.lampOut & 12) && 'tail lamp', V.doorOut && 'a door', V.dented && !V.def.two && 'dents'].filter(Boolean);

  // ---------------------------------------------------------------- the water
  // How rough it is just here: 0.1 on a still day, 1 in the heart of a storm.
  R.rough = (x, z) => { const s = F.weather && F.weather.sample(F.absH % 96, x, z); return s ? 0.1 + 0.9 * clamp((s.I - 0.4) / 0.5, 0, 1) : 0.1; };
  const LITTLE = { rib: 1, jetski: 1.5 };
  let seaT = 0, knockT = 0, said = 0, bobT = 0;
  function water(dt) {
    const me = F.me, w = F.world, veh = F.veh, t = F.clock; bobT = t;
    if ((seaT -= dt) <= 0) { seaT = 1; R.seaW = R.rough(me.x, me.z); if (R.sea === undefined || Math.abs(R.seaW - R.sea) > 0.7) R.sea = R.seaW; } R.sea += ((R.seaW || 0.1) - R.sea) * Math.min(1, dt * 0.4);
    const k = R.sea, Sea = G.Sea; Sea.tick(dt, k, veh.list);
    for (const V of veh.list) {
      const d = V.def; if (!d.boat) continue;
      const wl = w.waterAt(V.x, V.z), g = w.heightAt(V.x, V.z), big = d.len > 4.5 ? 0.75 : 1.15;
      if (V.burnt) {                                                 // going down, and gone
        if (V.sink === undefined) V.sink = 0; V.sink = Math.min(1, V.sink + dt / 9); V.v *= 1 - Math.min(1, dt * 2);
        V.y = Math.max(g + 0.1, wl - 0.15 - V.sink * V.sink * Math.max(2, wl - g)); V.lean = V.sink * 0.6; V.dive = -V.sink * 0.5; if (V.sink > 0.2) V.smokeT = 1; continue;
      }
      V.sink = undefined; if (Math.abs(V.x - me.x) > 700 || Math.abs(V.z - me.z) > 700) continue;
      if (Sea.q && Math.abs(wl - G.tide) < 0.05) {
        // At sea it rides the swell you can see: bow, stern and both sides each sit on the water under them, and
        // another boat's wake lifts and rolls it (its own does not).
        const sy = Math.sin(V.yaw), cy = Math.cos(V.yaw), L = d.len * 0.4, W = d.wid * 0.45, dep = wl - g;
        const hb = Sea.at(V.x + sy * L, V.z - cy * L, wl, dep, null, V.id), hs = Sea.at(V.x - sy * L, V.z + cy * L, wl, dep, null, V.id);
        const hr = Sea.at(V.x + cy * W, V.z + sy * W, wl, dep, null, V.id), hl = Sea.at(V.x - cy * W, V.z - sy * W, wl, dep, null, V.id);
        // (0.13.2) It floats rather than being glued to the surface: the water pushes it up (it can never pull it
        // down), so at speed over a swell the sea drops away under it faster than it falls, it leaves the water off a
        // crest and slaps down on the next, with a thud and spray. On the plane it rides a little higher.
        const lag = Math.min(1, dt * (d.len > 4.5 ? 2.5 : 5)), sp = Math.abs(V.v), pk = sp / d.vmax, lift = clamp((pk - 0.15) / 0.35, 0, 1) * (d.len > 4.5 ? 0.12 : 0.08);
        const y = Math.max(g + 0.02, (hb + hs + hr + hl) * 0.25 - (d.sit || 0.15) + lift);
        if (V.seaY === undefined || Math.abs(V.seaY - y) > 3) { V.seaY = y; V.bvy = 0; }
        const air = V.seaY > y + 0.03, K = d.len > 4.5 ? 45 : 70, C = d.len > 4.5 ? 7 : 9;
        V.bvy += (air ? -9.8 : (y - V.seaY) * K - V.bvy * C) * Math.min(dt, 0.05); V.seaY += V.bvy * Math.min(dt, 0.05);
        if (V.seaY < y - 0.3) { V.seaY = y - 0.3; V.bvy = Math.max(V.bvy, 0); }
        if (V.inAir && !air && V.bvy < -1.1 && sp > 6) {            // down it comes, with a slap
          const hit = Math.min(1, (-V.bvy - 1.1) / 3); V.dive -= 0.06 + 0.1 * hit; V.v *= 1 - 0.05 * hit; V.bvy *= 0.25;
          if (G.settings.fx) for (let i = 0; i < 3; i++) F.fx.puff(V.x + sy * d.len * 0.3 + (Math.random() - 0.5) * d.wid, V.y + 0.3, V.z - cy * d.len * 0.3 + (Math.random() - 0.5) * d.wid, 1, 1.1 + hit * 1.2);
          if (Math.abs(V.x - me.x) < 120 && Math.abs(V.z - me.z) < 120 && G.Audio.ok) G.Audio.thud(V.x, V.y + 0.3, V.z, 0.35 + hit * 0.8);
          if (me.veh === V.id && F.ctl) F.ctl.kick = Math.min(1, (F.ctl.kick || 0) + 0.25 + hit * 0.6);
        }
        V.inAir = air; V.y = V.seaY;
        if (air) V.dive -= 0.22 * dt;                                // the bow drops while it is off the water
        else V.dive += (Math.atan2(hb - hs, 2 * L) - V.dive) * lag;
        V.lean += (Math.atan2(hl - hr, 2 * W) * 0.8 - V.lean) * lag;
        // spray thrown off the bow as it cuts into a wave at speed
        const v = Math.abs(V.v); if (v > 5 && G.settings.fx && (V.sprayT = (V.sprayT || 0) - dt) <= 0) { V.sprayT = 0.12; const rise = hb - (V.hb0 === undefined ? hb : V.hb0), s = Math.min(1.6, v / 14 + Math.max(0, rise) * 4 + k * 0.4); for (const side of [-1, 1]) F.fx.puff(V.x + sy * d.len * 0.45 + cy * side * d.wid * 0.45, V.y + 0.35, V.z - cy * d.len * 0.45 + sy * side * d.wid * 0.45, 1, 0.8 + s); }
        V.hb0 = hb;
      } else {
        const a = t * 1.05 + V.x * 0.05 + V.id, b = t * 0.83 + V.z * 0.06 + V.id * 2, up = (Math.sin(a) * 0.6 + Math.sin(b * 1.3) * 0.4) * (0.03 + 0.34 * k) * (wl - g > 1.5 ? 1 : 0.3);
        V.y = Math.max(g + 0.02, wl - (d.sit || 0.15) + up); V.dive = Math.cos(a) * (0.012 + 0.12 * k) * big; V.lean = Math.sin(b) * (0.016 + 0.15 * k) * big; V.seaY = undefined;
      }
    }
    // boats push off one another (the host moves those nobody is steering)
    for (const V of veh.list) {
      if (!V.def.boat || V.remote || V.burnt || Math.abs(V.v) < 0.15 && !V.nudge) continue; V.nudge = 0;
      for (const o of veh.list) { if (o === V || !o.def.boat || o.burnt) continue; const dx = V.x - o.x, dz = V.z - o.z, rr = (V.def.len + o.def.len) * 0.27, d = Math.hypot(dx, dz); if (d >= rr || d < 0.01) continue; const p = (rr - d); V.x += dx / d * p * 0.7; V.z += dz / d * p * 0.7; V.v *= 0.9; if (auth() && !o.remote && o.occ[0] === -1) { o.x -= dx / d * p * 0.3; o.z -= dz / d * p * 0.3; o.nudge = 1; } }
    }
    // your own boat in a sea: slower, knocked about, and you with it
    said = Math.max(0, said - dt); const V = me.veh >= 0 ? veh.list[me.veh] : null; if (!V || !V.def.boat || V.burnt) return;
    const d = V.def, v = Math.abs(V.v), rough = clamp((k - 0.3) / 0.6, 0, 1), top = d.vmax * (1 - 0.42 * rough * (LITTLE[d.id] ? 1.1 : 0.85));
    if (me.seat === 0 && v > top) V.v -= V.v * Math.min(1, dt * 1.4) * (1 - top / v) * 2.2;
    if (rough > 0.12 && v > 6 && (knockT -= dt) <= 0) {
      knockT = 1.3 + Math.random() * 3.2 - rough; const h = rough * Math.min(1, v / 16);
      if (me.seat === 0) { V.yaw += (Math.random() - 0.5) * 0.34 * h; V.v *= 1 - 0.22 * h; } if (F.ctl) F.ctl.kick = Math.min(1, (F.ctl.kick || 0) + h * 0.6); if (G.Audio.ok) G.Audio.thud(V.x, V.y + 0.3, V.z, 0.4 + h * 0.8);
      F.fx.puff(V.x + Math.sin(V.yaw) * d.len * 0.5, V.y + 0.5, V.z - Math.cos(V.yaw) * d.len * 0.5, 1, 1.4 + h);
    }
    const loose = LITTLE[d.id] && rough > 0.35 && v > d.vmax * 0.42;
    if (loose && !said) { said = 60; toast('The sea is getting up. Ease off, or a wave will have you over the side.', 5); }
    else if (loose && said < 57 && !F.godly && Math.random() < dt * 0.075 * LITTLE[d.id] * rough * (v / d.vmax)) thrown(V, 'A wave throws you into the sea! Get back aboard before the cold takes you.', 5);
  }

  // ---------------------------------------------------------------- supplies in the back of a truck
  R.load = V => (S().cg[V.id] || []);
  R.behind = V => { const me = F.me, dx = me.x - V.x, dz = me.z - V.z; return V.def.id === 'truck' && dx * Math.sin(V.yaw) - dz * Math.cos(V.yaw) < -V.def.len * 0.4 && Math.abs(dx * Math.cos(V.yaw) + dz * Math.sin(V.yaw)) < 0.95; };
  const V_ = i => (F.veh && F.veh.list[i | 0]) || null;
  const more0 = F.opMore;
  F.opMore = function (m, from, who) {
    const s = S(), e = F.byId(from);
    switch (m[0]) {
      case 'cgi': {                                                 // into the truck (already out of the sender's pack)
        const V = V_(m[1]), n = Math.max(0, m[3] | 0); if (!IT[m[2]] || !n) return false;
        if (!V || V.def.id !== 'truck' || V.burnt || !e || Math.hypot(e.x - V.x, e.z - V.z) > 9) { F.give(from, [[m[2], n]], 'The truck has gone.'); return false; }
        const A = s.cg[V.id] || (s.cg[V.id] = []); V.took = true; const left = F.slotsAdd(A, R.CARGO, m[2], n); if (left) F.give(from, [[m[2], left]], 'The truck is full.'); return true;
      }
      case 'cgo': {
        const V = V_(m[1]), A = V && s.cg[V.id], q = A && A[m[2] | 0]; if (!q || q[0] !== m[3] || !e || Math.hypot(e.x - V.x, e.z - V.z) > 9) return false; const n = Math.min(Math.max(1, m[4] | 0), q[1]);
        q[1] -= n; if (!q[1]) A[m[2] | 0] = null; if (!A.some(Boolean)) delete s.cg[V.id]; F.give(from, [[q[0], n]]); return true;
      }
      default: return more0(m, from, who);
    }
  };

  // ---------------------------------------------------------------- the patrol boats
  // Where each goes round, in metres east and south of the island's middle. `with` = it only sails while that place is held.
  const BEAT = [
    { at: 'harbour', shore: [330, 30], home: [440, 40], pts: [[620, 60], [1000, 130], [1350, 190], [1700, 260], [1850, 60], [1700, -190], [1350, -140], [950, -30]] },
    { at: 'fortrock', with: 'fortrock', shore: [2065, 10], home: [2190, 110], pts: [[2350, 190], [2750, 120], [3150, 0], [3250, -450], [3120, -900], [2950, -1350], [3150, -950], [3000, -500], [2600, -330], [2200, -330], [1880, -200], [1870, 160]] }
  ];
  function beats() {
    if (R.T.length && R.W === F.world) return R.T; R.W = F.world; const m = F.world.spots.mid;
    const wet = (x, z) => { for (let r = 0; r < 260; r += 12) for (let i = 0; i < 16; i++) { const a = i * 0.3927, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if ([[0, 0], [16, 0], [-16, 0], [0, 16], [0, -16]].every(q => depth(px + q[0], pz + q[1]) > 2)) return [px, pz]; } return [x, z]; };
    return (R.T = BEAT.map(T => { const home = wet(m.x + T.home[0], m.z + T.home[1]), pts = T.pts.map(q => wet(m.x + q[0], m.z + q[1])); return { at: T.at, with: T.with, shore: [m.x + T.shore[0], m.z + T.shore[1]], home, pts, yaw: Math.atan2(pts[0][0] - home[0], -(pts[0][1] - home[1])) }; }));
  }
  const place0 = F.placeFoes;
  F.placeFoes = function () {
    place0(); const foes = F.foes, Hs = H(); R.men = [[], []]; R.fort = Hs.findIndex(f => f.key === 'fortrock');
    beats().forEach((T, i) => {
      const k = T.with ? Hs.findIndex(f => f.key === T.with) : -1; if (k >= 0 && ((F.fill.e >> k) & 1)) return;
      for (let j = 0; j < 2; j++) {
        const e = X.dress(foes.addMan(T.shore[0] + j * 1.7, T.shore[1], { site: null, role: 'patrol', state: 'post', base: 'post', hold: -4 }), 0); if (!e) continue;
        e.keep = 0; if (j) { e.gunName = 'mg'; e.gun = G.Figure.GUNS.mg; } R.men[i].push(e);
      }
    });
    if (auth()) eyes(foes); R.crews();
  };
  // Host: the crews aboard, and away.
  // (again = only the boats whose crews are still waiting ashore, because somebody was too near when they should have put out)
  R.crews = function (again) {
    if (!auth() || !F.veh || !R.boats.length) return;
    const near = (x, z, r) => F.squad.some(e => e.here && Math.hypot(e.x - x, e.z - z) < r);
    R.boats.forEach((V, i) => {
      const T = R.T[i], men = (R.men[i] || []).filter(e => e.alive); if (again && (V.ai || V.took || men.length < 2 || men.some(e => e.riding || (e.state !== 'post' && e.state !== 'return') || near(e.x, e.z, 250)))) return; V.crew.length = 0; V.ai = null; if (V.occ[0] === -2) V.occ[0] = -1; if (V.driver === 'ai') V.driver = null;
      if (V.burnt && !near(V.x, V.z, 300) && !near(T.home[0], T.home[1], 300)) { V.burnt = false; V.saidBlown = false; V.fire = 0; V.hp = V.def.hp; V.eng = 1; F.veh.mendParts(V); V.took = false; V.sink = undefined; V.x = T.home[0]; V.z = T.home[1]; V.yaw = T.yaw; V.v = 0; }
      if (V.burnt || men.length < 2 || V.took || V.occ.some(o => o >= 0) || near(V.x, V.z, 380)) return;
      // it might be anywhere on its round
      let q = (Math.random() * T.pts.length) | 0; for (let n = 0; n < T.pts.length && near(T.pts[q][0], T.pts[q][1], 520); n++) q = (q + 1) % T.pts.length;
      if (near(T.pts[q][0], T.pts[q][1], 380)) return; const p = T.pts[q], nx = T.pts[(q + 1) % T.pts.length];
      V.x = p[0]; V.z = p[1]; V.yaw = Math.atan2(nx[0] - p[0], -(nx[1] - p[1])); V.v = 4; V.hp = V.def.hp; V.eng = 1; F.veh.mendParts(V); V.fire = 0; V.up = 0; V.fuel = 70;
      const [dr, gn] = men; V.ai = { mode: 'sea', step, T, i: (q + 1) % T.pts.length, dr, gn, dir: Math.random() < 0.5 ? 1 : -1, probe: 0, h: V.yaw, stuck: 0, back: 0, t: 0 };
      F.veh.board(V, men); V.occ[0] = -2; dr.elev = gn.elev = true; dr.inside = true; dr.exposed = true; gn.gunner = true; gn.sea = true; gn.ht = 1.8; dr.base = gn.base = 'ride';
    });
    F.veh.sync();
  };
  const clear = (V, a, L) => { const w = F.world, B = w.spots.bounds, s = Math.sin(a), c = -Math.cos(a); for (let r = 6; r <= L; r += 6) { const x = V.x + s * r, z = V.z + c * r; if (x < B.x0 + 30 || x > B.x1 - 30 || z < B.z0 + 30 || z > B.z1 - 30 || depth(x, z) < 1.2 || w.waterAt(x, z) > 0.7 || F.blocked(x, z, -0.3, 1.3, 1.6)) return false; } return true; };
  const TRY = [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, 3.1];
  function steer(V, A, gx, gz, want, dt) {
    if ((A.probe -= dt) <= 0) { A.probe = 0.25; const b = Math.atan2(gx - V.x, -(gz - V.z)), L = 18 + Math.abs(V.v) * 2.3; A.h = null; for (const o of TRY) { const a = b + (A.dir > 0 ? o : -o); if (clear(V, a, L)) { A.h = a; break; } } }
    if (A.back > 0) { A.back -= dt; F.veh.drive(V, -1, A.dir * 0.6, false, dt); return; }
    if (A.h === null) { F.veh.drive(V, V.v > 0.5 ? -1 : -0.6, A.dir, false, dt); return; }
    const err = wrap(A.h + (A.wv || 0) - V.yaw), w = want * (1 - Math.min(0.7, Math.abs(err) * 0.55)); F.veh.drive(V, V.v < w ? 0.8 : V.v > w + 3 ? -0.4 : 0, clamp(err * 1.6, -1, 1), false, dt);
    A.stuck = Math.abs(V.v) < 0.6 && want > 1 ? A.stuck + dt : 0; if (A.stuck > 3) { A.stuck = 0; A.back = 2.5; A.dir = -A.dir; }
  }
  const overboard = (V, e) => { F.veh.dropDead(V, e); e.sea = false; e.exposed = false; e.y = F.world.waterAt(e.x, e.z) - 0.2; const i = V.crew.indexOf(e); if (i >= 0) V.crew.splice(i, 1); };
  const aboard = (V, e, lx, ly, lz) => { F.veh.basis(V); e.x = V.x + V.r[0] * lx + V.f[0] * lz; e.z = V.z + V.r[2] * lx + V.f[2] * lz; e.y = V.y + ly + V.f[1] * lz; };
  // One step of a patrol boat: round its beat, over to look at what it heard, or circling whoever it has found.
  function step(V, dt) {
    const A = V.ai, { dr, gn } = A, nt = night();
    if (!dr.alive && dr.riding) overboard(V, dr); if (!gn.alive && gn.riding) overboard(V, gn);
    if (!dr.alive && !gn.alive) { V.ai = null; V.crew.length = 0; V.occ[0] = -1; V.driver = null; F.tellAll('There is nobody left aboard the patrol boat. It is the squad\'s if you want it.'); if (J.boatDone) J.boatDone(A.T.at); return; }
    if (dr.alive) { dr.state = 'ride'; dr.aw = 0; dr.tgt = null; dr.yaw = V.yaw; aboard(V, dr, 0.35, 0.2, -0.35); }
    if (gn.alive) { aboard(V, gn, 0, 0.22, -1.3); if (gn.state === 'ride') gn.yaw = V.yaw + Math.sin(F.clock * 0.45 + V.sea) * 1.5; if (gn.state === 'post' || gn.state === 'return') gn.state = 'ride'; }
    const rough = 1 - 0.35 * clamp((R.rough(V.x, V.z) - 0.3) / 0.6, 0, 1);
    if (!dr.alive) { F.veh.drive(V, 0, 0, false, dt); return; }                           // nobody at the wheel: it drifts, and the gunner fights on
    A.t += dt; A.wv = 0;
    if (gn.alive && gn.state === 'combat' && gn.lk) {
      const q = gn.lk, dx = V.x - q.x, dz = V.z - q.z, d = Math.hypot(dx, dz) || 1, a = Math.atan2(dz, dx) + A.dir * 0.75; A.saw = { x: q.x, z: q.z };
      // (0.16) the circle opens and closes, so it is never a steady target going round at one distance
      const r = 58 + Math.sin(A.t * 0.11 + V.sea * 2) * 22;
      // a boat that is running: aim where it will be, not where it was
      const tq = gn.tgt && gn.tgt.veh >= 0 && F.veh.list[gn.tgt.veh], lead = tq && tq.def.boat ? Math.min(6, d / 18) : 0, qx = q.x + (lead ? Math.sin(tq.yaw) * tq.v * lead : 0), qz = q.z - (lead ? Math.cos(tq.yaw) * tq.v * lead : 0);
      // shot at, the man at the wheel weaves, and the gunner hangs on
      if (dr.hitT > 0 || gn.hitT > 0 || gn.supT > 0) A.weave = 4;
      if (A.weave > 0) A.weave -= dt; A.wv = A.weave > 0 ? Math.sin(A.t * 2.6) * 0.5 : 0;
      if (d > 110) steer(V, A, qx, qz, 17 * rough, dt); else steer(V, A, qx + Math.cos(a) * r, qz + Math.sin(a) * r, (d > 80 ? 14 : 9) * (A.weave > 0 ? 1.35 : 1) * rough, dt);
      return;
    }
    if (gn.alive && (gn.state === 'suspect' || gn.state === 'search') && gn.lk) {
      const q = gn.lk, d = Math.hypot(V.x - q.x, V.z - q.z); if (gn.state === 'search' && gn.searchT > 45) gn.state = 'ride';
      steer(V, A, q.x, q.z, (d < 35 ? 2.5 : 13) * rough, dt); return;
    }
    const p = A.T.pts[A.i]; if (Math.hypot(p[0] - V.x, p[1] - V.z) < 45) { A.i = (A.i + 1) % A.T.pts.length; A.probe = 0; }
    steer(V, A, p[0], p[1], (gn.alive ? (nt ? 5.5 : 7.5) : 18) * rough, dt);
  }
  // What the boats' gunners and the lookout on Fort Rock make out over open water: half as far again as twice what a man sees
  // on land by day; by night only what a light is on. Fog hides a boat altogether.
  function eyes(foes) {
    const see0 = foes.see.bind(foes), w = F.world;
    foes.see = function (e, p, light) {
      const fort = e.hold === R.fort && R.fort >= 0 && e.elev; if (!e.sea && !fort) return see0(e, p, light);
      const V = p.veh >= 0 && F.veh ? F.veh.list[p.veh] : null, sea = depth(p.x, p.z) > 0.6; if (!sea) return see0(e, p, light);
      const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz), wx = this.weather; if (wx && d > wx.vis * 0.7) return 0;
      let lt = light; if (p.litT > F.clock) lt = Math.max(lt, 0.95);
      if (e.sea && e.riding && night() && d < 110 && Math.abs(wrap(Math.atan2(dx, -dz) - (e.riding.lamp && !e.riding.lamp.off ? e.riding.lamp.curYaw : e.riding.yaw))) < 0.2) lt = Math.max(lt, 0.85);           // in the beam of their searchlight
      if (V && V.lightsOn) lt = Math.max(lt, 0.7);
      if (!V) return see0(e, p, lt) * 0.5;                          // (a head in the water is hard to see)
      if (d < 22) return Math.max(see0(e, p, lt), see0(e, p, 0.5)); if (e.sleep || e.inside || !w.los(e.x, e.y + 1.6, e.z, p.x, p.y + 1.2, p.z)) return 0;
      const hot = e.state === 'combat' || e.state === 'search', far = 250 * (0.08 + 0.92 * Math.pow(clamp((lt - 0.12) / 0.88, 0, 1), 0.8)) * (wx ? Math.max(0.3, 1 - 0.6 * wx.rain - 0.4 * wx.snow) : 1) * (hot ? 1.3 : 1); if (d > far) return 0;
      const off = Math.abs(wrap(Math.atan2(dx, -dz) - e.yaw)), fov = off < 1.0 ? 1 : off < 1.8 ? 0.35 : 0;
      return 0.34 * fov * clamp(1.4 - d / far * 1.2, 0.15, 1) * (p.litT > F.clock ? 2 : 1) * (Math.abs(V.v) > 8 ? 1.2 : Math.abs(V.v) < 3 ? 0.75 : 1) * w.losK(e.x, e.y + 1.6, e.z, p.x, p.y + 1.2, p.z);
    };
  }
  R.beatsOf = beats;

  // ---------------------------------------------------------------- once a frame, after the vehicles have moved
  let slowT = 0;
  // Fort Rock's searchlight: it burns from dusk to dawn while the fort is held. A boat (or a swimmer) it passes over is lit
  // for a few seconds, and then the lookout and the gunners see it as they would by day.
  let crewT = 0, lamp = null, lampW = null, lampT = 0, litSaid = 0;
  function searchlight(dt) {
    const w = F.world; if (lampW !== w) { lampW = w; lamp = w.lights.find(l => l.sea) || null; litSaid = 0; } if (!lamp) return;
    lamp.off = R.fort < 0 || X.empty(R.fort); if (lamp.dead || lamp.off || !night() || (lampT -= dt) > 0) return; lampT = 0.05;
    const yaw = lamp.yaw0 + Math.sin(F.absH * 100 * lamp.speed + lamp.ph) * lamp.sweep;
    if (auth()) for (const e of X.men[R.fort] || []) if (e.alive && e.elev && e.role === 'sentry' && (e.state === 'post' || e.state === 'return')) e.yaw = yaw;          // the lookout looks where the light does
    for (const p of F.squad) {
      if (!p.here || p.out || (!p.local && !auth())) continue; const dx = p.x - lamp.x, dz = p.z - lamp.z, d = Math.hypot(dx, dz); if (d > lamp.range || d < 25 || depth(p.x, p.z) < 0.6) continue;
      if (Math.abs(wrap(Math.atan2(dx, -dz) - yaw)) > 0.04 + 4 / d || (F.foes.weather && F.foes.weather.vis < d * 1.2) || !w.los(lamp.x + dx / d * 2.6, lamp.y, lamp.z + dz / d * 2.6, p.x, p.y + 1.2, p.z)) continue;
      p.litT = F.clock + 5; if (p.local && F.clock > litSaid) { litSaid = F.clock + 25; toast('The searchlight on Fort Rock has found you.', 5); }
    }
  }
  R.lamp = () => lamp;
  // Each patrol boat carries a searchlight on its bow that sweeps the water ahead from dusk to dawn, while there is
  // someone aboard to work it.
  function boatLamps() {
    const w = F.world; if (!w || !R.boats) return;
    R.boats.forEach((V, i) => {
      if (!V.lamp || V.lampW !== w) { V.lampW = w; V.lamp = { kind: 'search', x: V.x, y: V.y + 2, z: V.z, yaw0: V.yaw, sweep: 0.55, speed: 0.45, ph: i * 2.1, tilt: 0.13, range: 120, boat: true }; w.lights.push(V.lamp); }
      const L = V.lamp, men = R.men[i] || [], b = V.def.len * 0.38;
      L.off = !!V.burnt || (auth() ? !men.some(e => e && e.alive && e.riding === V) : V.occ[0] !== -2);
      L.x = V.x + Math.sin(V.yaw) * b; L.z = V.z - Math.cos(V.yaw) * b; L.y = V.y + 1.9; L.yaw0 = V.yaw;
    });
  }
  R.tick = function (dt) {
    const veh = F.veh, me = F.me; if (!veh || !me) return; water(dt); searchlight(dt); boatLamps();
    // a guest sees the crews where the boats are
    if (!auth()) R.boats.forEach((V, i) => { const [dr, gn] = R.men[i] || []; V.crew.length = 0; if (V.occ[0] !== -2 || V.burnt) return; if (dr && dr.alive) V.crew.push(dr); if (gn && gn.alive && Math.hypot(gn.x - V.x, gn.z - V.z) < 12) aboard(V, gn, 0, 0.22, -1.3); });
    if (!auth()) return;
    for (const L of R.men) for (const e of L) if (!e.alive && e.riding) overboard(e.riding, e);
    if ((slowT -= dt) > 0) return; slowT = 0.5; const s = S(); let ch = false; if (F.clock > crewT) { crewT = F.clock + 15; if (R.boats.some(V => !V.ai)) R.crews(true); }
    for (const V of veh.list) {
      if (V.occ[0] >= 0) V.took = true;
      if (V.burnt && s.cg[V.id]) { const it = s.cg[V.id].filter(Boolean).map(q => [q[0], Math.ceil(q[1] * 0.7)]); delete s.cg[V.id]; ch = true; if (it.length) { F.op(['drop', V.x + Math.cos(V.yaw) * 2.6, V.y, V.z + Math.sin(V.yaw) * 2.6, it, 0]); F.tellAll('The truck is gone. What could be saved of its load is in a bag beside it.'); } }
      // a boat the squad has used and left out is knocked about by a storm, unless it lies at a jetty with proper moorings
      if (V.def.boat && V.took && !V.burnt && V.occ[0] === -1 && V.hp > V.def.hp * 0.35 && R.rough(V.x, V.z) > 0.62 && !(F.isl.jb.up.jt >= 3 && F.base.dockOf(V.x, V.z))) V.hp -= V.def.hp * 0.0005;
      // a boat driven hard in a storm takes a beating
      if (V.def.boat && V.occ[0] >= 0 && Math.abs(V.v) > 9) { const r = R.rough(V.x, V.z); if (r > 0.5) V.hp = Math.max(V.def.hp * 0.12, V.hp - (r - 0.5) * Math.abs(V.v) * 0.09); }
    }
    if (R.boats.some(V => V.burnt && !V.toldSunk)) for (const V of R.boats) if (V.burnt && !V.toldSunk) { V.toldSunk = true; if (J.boatDone) J.boatDone(R.T[V.sea].at); }
    for (const V of R.boats) if (!V.burnt) V.toldSunk = false;
    if (ch) F.islChanged();
  };
  // what the map shows of them in dev mode
  F.rideMap = function (g, MX, MZ) { if (!F.dev) return; g.strokeStyle = '#e0a050'; g.lineWidth = 1; for (const T of R.T) { g.beginPath(); T.pts.concat([T.pts[0]]).forEach((q, i) => (i ? g.lineTo(MX(q[0]), MZ(q[1])) : g.moveTo(MX(q[0]), MZ(q[1])))); g.stroke(); } };

  // ---------------------------------------------------------------- the truck's back, as a screen
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  R.html = function (vi, grid, pouch) {
    const V = V_(vi), A = V ? R.load(V) : [];
    return '<div class="cols"><div><h2>YOUR PACK</h2>' + grid(F.rec.pack, F.PACK, 'cput') + '<div class="note">Click to load a stack. Shift-click loads half.</div>' + pouch('kput', 'Click to load it.') + '</div><div><h2>IN THE TRUCK  (' + A.filter(Boolean).length + ' of ' + R.CARGO + ' slots)</h2>' + grid(A, R.CARGO, 'cget') + '<div class="note">Click to take a stack. Shift-click takes half. The load stays with this ' + esc(V ? F.carName(V) : 'truck') + ' and belongs to the whole squad. If the truck burns, most of it can be saved from beside it.</div></div></div>';
  };
  R.act = function (a, v, ev, vi) {
    if (a === 'cput') { const s = F.rec.pack[+v]; if (!s) return true; const n = ev.shiftKey ? Math.ceil(s[1] / 2) : s[1], id = s[0]; s[1] -= n; if (!s[1]) F.rec.pack[+v] = null; F.recChanged(); F.op(['cgi', vi, id, n]); return true; }
    if (a === 'kput') { const n = F.packCount(v); if (n && F.packTake(v, n)) F.op(['cgi', vi, v, n]); return true; }
    if (a === 'cget') { const V = V_(vi), s = V && R.load(V)[+v]; if (s) F.op(['cgo', vi, +v, s[0], ev.shiftKey ? Math.ceil(s[1] / 2) : s[1]]); return true; }
    return false;
  };
})(window.G);
