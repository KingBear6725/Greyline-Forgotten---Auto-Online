'use strict';
// Greyline, Forgotten - the shared world: the smugglers, the cars, the islanders, doors, safehouses and the time of day.
// One machine is in charge of all of these (the host, or your own when you play alone); the others are told
// what happened and show it.
(function (G) {
  const N = G.Net, F = G.F, { clamp, lerp } = G;
  const auth = F.auth = () => N.mode !== 'guest';                  // is this machine the one in charge of the world?
  const nowS = () => performance.now() / 1000;
  const wrap = a => { a %= 6.283185307; return a > 3.141592654 ? a - 6.283185307 : a < -3.141592654 ? a + 6.283185307 : a; };

  // ================================================================ the smugglers
  F.initFoes = function () {
    const w = F.world; w.opts = w.opts || {}; w.opts.noMilitia = true;
    const foes = F.foes = new G.Militia(w, F.chunks, F.ars, F.fx, F.DIFFS[F.fill.diff] || 'normal', 1);
    foes.weather = F.weather; F.ars.militia = foes; foes.perk = F.perks.has; if (F.cover) F.cover.hook(foes);
    // Every machine stands the same men in the same places, in the same order. Only the host's think for themselves;
    // on the others they are "ghosts", moved by the host's news.
    F.placeFoes(); foes.localId = N.me;
    if (!auth()) {
      foes.ghost = true; foes.ghostShots = true;
      const supT = {};
      foes.onGhostSup = i => { const t = nowS(); if (t - (supT[i] || 0) > 1) { supT[i] = t; N.send('fsup', i, false); } };
      foes.onGhostHit = (i, dmg, head, hy, silent) => N.send('fh', [i, Math.round(dmg), head ? 1 : 0, Math.round((hy || 0) * 100), silent ? 1 : 0, F.fill.gen]);
    }
  };
  // Who holds what. Each of the smugglers' places (world.spots.foes) has a number of men for one player on Normal;
  // every friend in the squad adds three eighths again, and Easy and Hard take a quarter off or add one. F.fill says
  // what the island was last filled for: p players, the difficulty, and gen, which goes up with every refill so that
  // old news about the men who were there before is thrown away. Every machine fills the island the same way.
  F.DIFFS = ['easy', 'normal', 'hard'];
  F.siteMen = (base, players, diff) => Math.max(1, Math.round(base * (1 + 0.375 * (clamp(players | 0, 1, 4) - 1)) * [0.75, 1, 1.25][clamp(diff | 0, 0, 2)]));
  F.menFor = (players, diff) => (F.world ? F.world.spots.foes.reduce((a, f) => a + F.siteMen(f.base, players, diff), 0) : 0);
  F.mkFill = (players, diff, gen) => { const p = clamp(players | 0 || 1, 1, 4), d = clamp(diff | 0, 0, 2); return { p, diff: d, gen: gen | 0, n: F.menFor(p, d) }; };
  // Guards on each place's posts, every other post first so that a small garrison is spread out, doubling up when
  // there are more men than posts. Nobody walks the roads: the smugglers keep to what they hold.
  F.placeFoes = function () {
    const foes = F.foes, w = F.world, p = F.fill.p | 0 || 1, diff = F.fill.diff;
    for (const f of w.spots.foes) {
      const site = w.sites.find(s => s.name === f.key) || null, P = f.posts, n = F.siteMen(f.base, p, diff), order = [];
      for (let i = 0; i < P.length; i += 2) order.push(i); for (let i = 1; i < P.length; i += 2) order.push(i);
      for (let g = 0; g < n; g++) {
        const q = P[order[g % P.length]], k = Math.floor(g / P.length), x = q.x + Math.cos(q.yaw || 0) * 1.6 * k, z = q.z + Math.sin(q.yaw || 0) * 1.6 * k;
        const e = foes.addMan(x, z, { site, role: 'guard', state: 'post', base: 'post', yaw: q.yaw }); if (e) { e.yaw = q.yaw; e.home = { x, z, yaw: q.yaw }; }
      }
    }
  };
  // Fill every place afresh (after a rest, or when the squad changes size before anyone has stirred the smugglers up).
  F.refill = function (fill) {
    F.fill = F.mkFill(fill.p, fill.diff, fill.gen, fill);
    F.initFoes(); if (F.veh) { F.veh.mil = F.foes; F.foes.vehicles = null; }
  };
  // Has nothing happened yet? (Every man alive and at his post, and no player anywhere near one of their places.)
  F.campFresh = function () {
    return F.foes.list.every(e => e.kind === 1 || !(e.hold >= 0) || (e.alive && (e.state === 'post' || e.state === 'patrol'))) && !F.world.spots.foes.some(c => F.squad.some(e => e.here && Math.hypot(e.x - c.x, e.z - c.z) < (c.r || 15) + 200));
  };
  // Host: the squad or the difficulty changed. An island nobody has stirred up is refilled to suit at once; otherwise at the next rest.
  F.resize = function () {
    if (!auth() || !F.foes) return false;
    const p = clamp(F.squad.filter(e => e.here).length, 1, 4);
    if ((p === F.fill.p && F.cfg.diff === F.fill.diff) || !F.campFresh()) return false;
    F.refill(F.mkFill(p, F.cfg.diff, F.fill.gen + 1)); N.send('refill', F.fill); return true;
  };
  N.on('refill', f => { if (N.mode === 'guest' && F.synced() && f && (f.gen | 0) !== F.fill.gen) F.refill(f); });
  let foeT = 0, foeN = 0, feT = 0;
  function foesTick(dt, env) {
    const foes = F.foes; if (!foes) return;
    if (auth()) {
      foes.hours = F.absH % 24;
      foes.update(dt, F.targets(), env, F.clock);
      if (N.peers.size) {
        // ten times a second: the men near a player or up to something; every man once in three seconds
        if ((foeT -= dt) <= 0) { foeT = 0.1; const all = foeN++ % 30 === 0, a = []; for (const e of foes.list) { if ((!e.alive && !e.floatB) || (e.hide && e === foes.target)) continue; if (all || e.nd < 520 || (e.state !== 'post' && e.nd < 1200)) foes.netRec(e, a); } if (a.length) N.send('fs', [N.time(), a, F.fill.gen], false); }
        // (0.16.2) the men's shots, reloads and shouts go out together, twenty times a second at most, not every frame
        if (foes.netEv && foes.netEv.length && (feT -= dt) <= 0) { feT = 0.05; N.send('fe', foes.netEv); foes.netEv = []; }
      } else if (foes.netEv) foes.netEv.length = 0;
    } else foes.ghostUpdate(dt, N.time() - 0.15, F.targets());
  }
  N.on('fs', m => { if (N.mode === 'guest' && F.synced() && F.foes && m[2] === F.fill.gen) F.foes.netApply(m[1], m[0]); });
  N.on('fe', L => {
    if (N.mode !== 'guest' || !F.synced() || !F.foes) return;
    for (const a of L) { F.foes.netEvent(a); if (a[0] === 'd' && a[10] === N.me && F.hud) F.hud.mark(!!(a[9] & 2), true); }          // (the host says your round killed him)
  });
  N.on('fh', (m, from) => {                                         // host: a guest's bullet hit one of them
    if (!N.isHost() || !F.foes || !m || m[5] !== F.fill.gen) return; const e = F.foes.list[m[0]], p = F.byId(from); if (!e || !p) return;
    F.foes.hit(e, clamp(m[1], 0, 2000), !!m[2], p, m[3] / 100, !!m[4]);          // (no seventh word: that one is for a round from the other band, and he would look for a soldier instead of the player)
  });
  N.on('fsup', (i, from) => { if (N.isHost() && F.foes && F.foes.suppress) F.foes.suppress(i | 0, F.perks.has(F.byId(from), 'pin') ? 2.8 : 1.6); });
  const tg = [];
  F.targets = function () { tg.length = 0; for (const e of F.squad) if (e.here) tg.push(e); return tg; };

  // ================================================================ the cars
  const SEATS = [[-0.4, -0.1], [0.4, -0.1], [-0.4, -1.15], [0.4, -1.15]];
  F.initVehicles = function () {
    const w = F.world; G.Vehicles.prototype.spawn = function () { };                    // nothing is parked by the old rules
    const sc = G.VEHICLE_BY_ID.scout; sc.model.seats = SEATS; if (sc.lo) sc.lo.seats = SEATS;
    const veh = F.veh = new G.Vehicles(w, F.chunks, F.foes, F.fx); F.foes.vehicles = null; F.ars.vehicles = veh;
    w.spots.cars.forEach((c, i) => { const V = veh.add('scout', c.x, c.z, c.yaw || 0); V.id = i; V.occ = [-1, -1, -1, -1]; V.buf = []; V.lightsOn = false; V.fuel = 30 + (i * 37) % 50; }); if (F.facVehicles) F.facVehicles(veh); veh.sync();      // (nobody left them with a full tank)
    // a car someone else is driving is moved by the news of it, not by this machine
    const drive0 = veh.drive.bind(veh); veh.drive = (V, thr, st, brake, dt) => { if (!V.remote) drive0(V, thr, st, brake, dt); };
    // Bullets striking the car. Only the machine in charge takes hit points off it; a guest reports its own hits.
    const dmg0 = F.carDamage = veh.damage.bind(veh);
    veh.damage = (V, dmg, p, age, hx, hy, hz, av) => {
      // (every machine draws the bullet holes where it saw the rounds go in)
      if (hx !== undefined && !V.def.armour && !V.burnt) { const H = V.holes || (V.holes = []), dx = hx - V.x, dz = hz - V.z; if (H.length >= 14) H.shift(); H.push([dx * Math.cos(V.yaw) + dz * Math.sin(V.yaw), hy - V.y, dx * Math.sin(V.yaw) - dz * Math.cos(V.yaw)]); V.rust = Math.min(1, (V.rust || 0) + 0.004); }
      if (p === F.REMOTE) return;                                                       // somebody else's round, drawn here only for show
      if (p && (p === F.me || p === F.ctl)) { if (auth()) dmg0(V, dmg, null, age, hx, hy, hz, av); else N.send('vd', [V.id, Math.round(dmg), Math.round(hx * 100), Math.round(hy * 100), Math.round(hz * 100)]); return; }
      // one of theirs: a round through the glass reaches you if you are in the line of it; a door stops most; the engine all
      if (F.me && F.me.veh === V.id && !G.OPEN_VEHICLE[V.def.id] && !V.def.armour) passHit(V, dmg, p, hx, hy, hz);
      if (auth()) dmg0(V, dmg, null, age, hx, hy, hz, av);
    };
  };
  function passHit(V, dmg, p, hx, hy, hz) {
    const d = V.def, zn = hx === undefined ? 'body' : veh0().zoneOf(V, hx, hy, hz), sp = F.own.spec(V), arm = V.up & 2 || sp.a;
    const k = zn === 'glass' ? (sp.g ? [1, 0.3, 0.06][sp.g] : arm ? 0.5 : 1) : zn === 'door' ? (V.doorOut ? 0.7 : arm ? 0.08 : 0.35) : zn === 'body' ? (arm ? 0.02 : 0.08) : 0;
    if (!(Math.random() < k)) return;
    // does the line of it, from the shooter on through the hole, come near your chest?
    if (p && hx !== undefined) {
      const c = F.seatPos(V, F.me.seat, d.seatY + 0.45), sy = (p.y === undefined ? V.y : p.y) + 1.45, ax = hx - p.x, ay = hy - sy, az = hz - p.z, L = Math.hypot(ax, ay, az) || 1;
      const qx = c[0] - hx, qy = c[1] - hy, qz = c[2] - hz, along = (qx * ax + qy * ay + qz * az) / L;
      const off = Math.hypot(qx - ax / L * along, qy - ay / L * along, qz - az / L * along); if (along < -0.2 || along > 3 || off > 0.5) return;
    }
    F.hurt(dmg * (zn === 'glass' ? 0.85 : 0.55), p ? p.x : V.x, p ? p.z : V.z, null, null);
  }
  const veh0 = () => F.veh;
  N.on('vd', m => { if (!N.isHost() || !F.veh || !m) return; const V = F.veh.list[m[0]]; if (V && F.carDamage) F.carDamage(V, clamp(m[1], 0, 400), null, 1, m[2] / 100, m[3] / 100, m[4] / 100, false); });

  // Seats. occ[k] = the id of the player in seat k, or -1. Seat 0 drives.
  function unseat(id) { let ch = false; for (const V of F.veh.list) for (let k = 0; k < V.occ.length; k++) if (V.occ[k] === id) { V.occ[k] = -1; ch = true; } return ch; }
  function seatSet(id, vi, k) {
    const V = F.veh.list[vi]; if (k < 0 || !V) { unseat(id); return; }
    const e = F.byId(id); if (!e || e.downed || e.out || V.burnt || V.occ[k] !== -1 || Math.hypot(e.x - V.x, e.z - V.z) > 9) return;
    unseat(id); V.occ[k] = id;
  }
  F.seatAsk = function (vi, k) { if (k >= 0) F.seatLeft = null; if (auth()) seatSet(N.me, vi, k); else N.send('seat', [vi, k]); };
  N.on('seat', (m, from) => { if (N.isHost() && F.veh && m) seatSet(from, m[0] | 0, m[1] | 0); });
  // a car on its side or roof pushed back onto its wheels (the host decides)
  F.carUp = function (V) { if (auth()) { V.down = 0; V.tip = 0; V.roll = 0; V.v = 0; } else N.send('vup', V.id); };
  N.on('vup', m => { if (N.isHost() && F.veh) { const V = F.veh.list[m | 0]; if (V) { V.down = 0; V.tip = 0; V.roll = 0; V.v = 0; } } });
  F.leaveSeat = function (now) {
    const me = F.me; if (!me || me.veh < 0) return;
    // (a guest stays out of that seat until the host agrees, however slow the answer: F.seatLeft, see seatSync)
    const vi = me.veh; F.seatAsk(vi, -1); F.seatLeft = { vi, t: nowS() + 8, ask: nowS() + 0.5 }; if (now) { F.seatHold = nowS() + 1.2; seatOut(me, F.veh.list[vi]); }
  };
  // The first free seat of a car near enough to climb into: the wheel if nobody has it, else a passenger seat.
  F.gunSeat = (V, k) => k === 2 && (V.def.id === 'pickup' || V.def.gunK === 2);
  F.carName = (V, cap) => { const n = V.def.id === 'pickup' ? 'gun truck' : V.def.id === 'truck' ? 'truck' : 'scout car'; return cap ? n[0].toUpperCase() + n.slice(1) : n; };
  F.freeSeat = function (V) {
    // at the tail of a gun truck, the gun first; anywhere else, the wheel first
    if ((V.def.id === 'pickup' || V.def.gunK) && V.occ[2] === -1 && F.me && (F.me.x - V.x) * Math.sin(V.yaw) - (F.me.z - V.z) * Math.cos(V.yaw) < -0.6 && Math.abs((F.me.x - V.x) * Math.cos(V.yaw) + (F.me.z - V.z) * Math.sin(V.yaw)) < 1) return 2;
    if (V.def.id === 'truck' && F.me && (F.me.x - V.x) * Math.sin(V.yaw) - (F.me.z - V.z) * Math.cos(V.yaw) < -0.5) for (const k of [2, 3]) if (V.occ[k] === -1) return k;          // (by the back of a truck: up into the back)
    for (let k = 0; k < V.occ.length; k++) if (V.occ[k] === -1) return k; return -1; };
  F.nearCar = function (x, y, z) {
    let best = null, bd = 1e9; if (!F.veh) return null;
    for (const V of F.veh.list) { if (V.burnt || V.occ[0] === -2) continue; const d = Math.hypot(V.x - x, V.z - z) - V.def.len * 0.35; if (d < 2.4 && d < bd && Math.abs(V.y - y) < 3) { bd = d; best = V; } }
    return best;
  };
  function seatOut(e, V) {
    e.veh = -1; e.seat = -1;
    if (!e.local) return;
    const c = F.ctl, w = F.world; F.ars.driving = null;
    if (V && V.def.boat) F.boatOut(c, V, e.wasSeat);
    else if (V) {
      // Out on the side you are looking towards (or your own seat's side), onto clear ground: never into a wall, a
      // rock, a tree or deep water. Failing both sides, the nearest clear spot all round it.
      const cy = Math.cos(V.yaw), sy = Math.sin(V.yaw), look = Math.sin(c.yaw - V.yaw), own = e.wasSeat % 2 ? 1 : -1;
      const pref = Math.abs(look) > 0.25 ? Math.sign(look) : own, sw = V.def.wid / 2 + 0.75, back = e.wasSeat > 1 ? -1.15 : V.def.id === 'truck' ? 1.9 : -0.1;
      const ok = (x, z) => { const g = w.heightAt(x, z); if (g < w.waterAt(x, z) - 0.6) return null; const y = w.floorAt(x, z, V.y + 1.2); if (Math.abs(y - V.y) > 2.2 || (F.blocked && F.blocked(x, z, y + 0.3, y + 1.6, 0.32))) return null; return y; };
      let spot = null;
      for (const sd of [pref, -pref]) { for (const b of [back, back - 1, back + 1, back - 2]) { const s = sw * sd, x = V.x + cy * s + sy * b, z = V.z + sy * s - cy * b, y = ok(x, z); if (y !== null) { spot = [x, y, z]; break; } } if (spot) break; }
      if (!spot) for (let r = V.def.len * 0.5 + 0.6; r < 7 && !spot; r += 0.5) for (let i = 0; i < 16; i++) { const a = i * 0.3927, x = V.x + Math.cos(a) * r, z = V.z + Math.sin(a) * r, y = ok(x, z); if (y !== null) { spot = [x, y, z]; break; } }
      if (spot) { c.x = spot[0]; c.y = spot[1]; c.z = spot[2]; }
      else { c.x = V.x + cy * sw * pref + sy * back; c.z = V.z + sy * sw * pref - cy * back; c.y = w.floorAt(c.x, c.z, V.y + 1); }
    }
    c.vx = c.vy = c.vz = 0; c.eye = 1.7; c.onGround = true; c.stance = e.downed ? 2 : 0;
  }
  function seatIn(e, V, k) {
    e.veh = V.id; e.seat = k; e.wasSeat = k;
    if (!e.local) return;
    const c = F.ctl; c.yaw = V.yaw; c.stance = 0; c.mantle = null; c.onLadder = -1; c.fly = false; F.ars.driving = V; if (k === 0 && V.def.two) { V.down = 0; V.tip = 0; }          // (a bike that was lying down is picked up)
    if (F.hud) F.hud.toast(F.gunSeat(V, k) ? 'You are on the truck\'s machine gun.   F get down' : F.seatWord(V, k), 5);
  }
  // Match every player to the seat the car says they are in. Run every frame on every machine.
  function seatSync() {
    const veh = F.veh;
    for (const e of F.squad) {
      let vi = -1, k = -1;
      for (const V of veh.list) { const i = V.occ.indexOf(e.id); if (i >= 0) { vi = V.id; k = i; } }
      if (e.local && F.seatLeft) {
        const L = F.seatLeft;
        if (vi !== L.vi || nowS() > L.t) F.seatLeft = null;                     // the host has let go of us (or never will: give up)
        else { vi = -1; k = -1; if (!auth() && nowS() > L.ask) { L.ask = nowS() + 0.5; N.send('seat', [L.vi, -1]); } }
      }
      if (e.local && (e.downed || e.out || nowS() < (F.seatHold || 0))) { vi = -1; k = -1; }
      if (!e.here) { vi = -1; k = -1; }
      if (vi === e.veh && k === e.seat) continue;
      const was = e.veh >= 0 ? veh.list[e.veh] : null;
      if (was) seatOut(e, was);
      if (vi >= 0) seatIn(e, veh.list[vi], k);
    }
    for (const V of veh.list) {
      // people who cannot be sitting there any more
      if (auth()) for (let k = 0; k < V.occ.length; k++) { const e = V.occ[k] >= 0 ? F.byId(V.occ[k]) : null; if (V.occ[k] >= 0 && (!e || !e.here || e.downed || e.out || V.burnt || (V.down && !V.def.two && !V.def.boat))) V.occ[k] = -1; }
      if (auth() && V.occ[0] === -2 && !V.ai) V.occ[0] = -1;          // (-2: one of theirs is at the wheel. His crew are out, so it is anybody's)
      V.driver = V.occ[0] >= 0 ? 'player' : V.occ[0] === -2 ? 'ai' : null;
      V.remote = V.occ[0] >= 0 ? V.occ[0] !== N.me : !auth();
    }
  }
  // The car I am driving on this machine, if any.
  F.myCar = function () { const me = F.me; return me && me.veh >= 0 && me.seat === 0 ? F.veh.list[me.veh] : null; };

  // ---- the car's news. How it moves comes from whoever is driving; its damage and its seats from the host.
  const motion = V => [V.id, Math.round(V.x * 100), V.def.boat && !V.def.amph ? 0 : Math.round(V.y * 100), Math.round(V.z * 100), Math.round(V.yaw * 1000), Math.round(V.pitch * 1000), Math.round(V.roll * 1000), Math.round(V.v * 100), Math.round(V.steer * 100), Math.round((V.thr || 0) * 10), (V.lightsOn ? 1 : 0) | (V.braking ? 2 : 0) | (V.down ? 4 : 0) | (V.down && V.downSide < 0 ? 8 : 0) | (V.def.amph && V.def.boat ? 16 : 0)];          // (a boat's height is worked out on each machine from the water it is on)
  F.packCar = motion;
  // The host's word on the cars: those in use or that have changed since last time, and all of them now and then.
  let carN = 0;
  F.packCars = function (all) {
    const out = [], full = all || carN++ % 30 === 0;
    for (const V of F.veh.list) {
      const row = [V.remote && V.rawM ? V.rawM : motion(V), Math.round(V.hp), Math.round((V.eng === undefined ? 1 : V.eng) * 100), V.nflat | 0, Math.round((V.pull || 0) * 10), (V.burnt ? 1 : 0) | (V.fire ? 2 : 0) | (V.took ? 4 : 0) | (V.glassOff ? 8 : 0) | (V.lostW >= 0 ? 16 : 0) | (V.dented ? 32 : 0) | ((V.covS | 0) << 6), V.occ, Math.round(V.fuel), V.up | 0, V.towBy >= 0 ? V.towBy * 200 + Math.round((V.towL || 5) * 10) + ((V.towEnd || 1) < 0 ? 100 : 0) : -1, (V.lampOut | 0) | (V.doorOut ? 16 : 0), Math.round((V.leak || 0) * 10), Math.round((V.grime || 0) * 20), Math.round((V.rust || 0) * 20), V.sp | 0], sig = JSON.stringify(row);
      if (full || sig !== V.sig || V.occ[0] !== -1) out.push(row); V.sig = sig;
    }
    return out;
  };
  function feedCar(V, m) {
    V.buf.push({ t: nowS(), x: m[1] / 100, y: m[2] / 100, z: m[3] / 100, yaw: m[4] / 1000, pitch: m[5] / 1000, roll: m[6] / 1000, v: m[7] / 100, steer: m[8] / 100 });
    if (V.buf.length > 10) V.buf.shift();
    V.thr = m[9] / 10; V.lightsOn = !!(m[10] & 1); V.braking = !!(m[10] & 2); V.down = m[10] & 4 ? V.down || 0.001 : 0; if (V.down) V.downSide = m[10] & 8 ? -1 : 1; if (V.def.amph) F.own.float(V, !!(m[10] & 16)); V.rawM = m;
  }
  // host: a guest who is driving says where the car is
  F.carFromDriver = function (e, m) { const V = F.veh.list[m[0]]; if (V && V.occ[0] === e.id) feedCar(V, m); };
  // guest: the host's word on every car
  F.carsFromHost = function (rows) {
    if (!F.veh) return;
    for (const r of rows) {
      const m = r[0], V = F.veh.list[m[0]]; if (!V) continue;
      const wasBurnt = V.burnt;
      V.occ = r[6]; V.hp = r[1]; V.eng = r[2] / 100; V.nflat = r[3]; V.pull = r[4] / 10; V.burnt = !!(r[5] & 1); V.took = !!(r[5] & 4); V.glassOff = !!(r[5] & 8); V.dented = !!(r[5] & 32); V.covS = (r[5] >> 6) & 3; if (r[5] & 16) { if (!(V.lostW >= 0)) { const W = V.def.model.wheels || [], s = Math.sign(V.pull || 0); V.lostW = Math.max(0, W.findIndex(q => q[3] && (!s || Math.sign(q[0]) === s))); } } else V.lostW = -1; V.fire = r[5] & 2 ? (V.fire || 0.01) : 0; if (r[7] !== undefined) V.fuel = r[7]; V.up = r[8] | 0; { const t = r[9]; if (t === undefined || t < 0) V.towBy = -1; else { const q = t % 200; V.towBy = Math.floor(t / 200); V.towEnd = q >= 100 ? -1 : 1; V.towL = (q % 100) / 10; } } if (r[10] !== undefined) { V.lampOut = r[10] & 15; V.doorOut = !!(r[10] & 16); V.leak = (r[11] | 0) / 10; V.grime = (r[12] | 0) / 20; V.rust = (r[13] | 0) / 20; F.own.set(V, r[14]); }
      if (V.burnt && !wasBurnt) blown(V);
      if (!(V.occ[0] === N.me && F.me.veh === V.id)) feedCar(V, m);
    }
  };
  function carInterp(V, dt) {
    const B = V.buf, n = B.length; if (!n) return;
    const t = nowS() - 0.13; let j = 0; while (j < n && B[j].t < t) j++;
    let a = B[Math.max(0, Math.min(n - 1, j - 1))], b = B[Math.min(n - 1, j)], k = j === 0 || j === n ? 0 : (t - a.t) / Math.max(1e-3, b.t - a.t);
    V.x = lerp(a.x, b.x, k); if (!V.def.boat || V.def.amph) V.y = lerp(a.y, b.y, k); V.z = lerp(a.z, b.z, k); V.yaw = a.yaw + wrap(b.yaw - a.yaw) * k; V.pitch = lerp(a.pitch, b.pitch, k); V.roll = lerp(a.roll, b.roll, k);
    V.v = lerp(a.v, b.v, k); V.steer = lerp(a.steer, b.steer, k); V.spin += V.v * dt / 0.37; V.dive = 0; V.lean = 0;
  }
  function blown(V) {
    const A = G.Audio; if (A.ok) A.explosion(V.x, V.y + 1, V.z, true);
    for (let i = 0; i < 8; i++) F.fx.puff(V.x + (Math.random() - 0.5) * 2, V.y + 0.8 + Math.random(), V.z + (Math.random() - 0.5) * 2, 7, 2.2);
    if (F.me && F.me.veh === V.id) { F.leaveSeat(true); F.hurt(55, V.x, V.z, null, null); }
  }
  let engT = 0;
  function carsTick(dt) {
    const veh = F.veh, me = F.me; if (!veh) return;
    seatSync();
    for (const V of veh.list) {
      if (V.remote) carInterp(V, dt); else V.buf.length = 0;
      if (auth() && V.burnt && !V.saidBlown) { V.saidBlown = true; blown(V); }
      // the host keeps the tank: a full one is about eight kilometres of driving
      // a holed tank runs dry whether anyone drives it or not (a bad leak empties a full one in about ten minutes)
      if (auth() && V.leak > 0 && V.fuel > 0 && !V.burnt) V.fuel = Math.max(0, V.fuel - V.leak * 0.17 * dt);
      if (auth() && V.occ[0] >= 0 && V.hp > 0 && V.fuel > 0) V.fuel = Math.max(0, V.fuel - (Math.abs(V.v) / 80 + 0.004) * 0.7 * (F.perks.has(F.byId(V.occ[0]), 'grease') ? 0.9 : 1) * (V.up & 4 ? 0.55 : 1) * dt);
    }
    veh.update(dt, me, F.clock, F.myCar()); if (F.wearTick) F.wearTick(dt); if (auth() && F.phys) F.phys.tows(dt); if (F.phys) F.phys.trackTick(); F.rides.tick(dt);
    // the smugglers hear an engine
    if (auth() && F.foes && (engT -= dt) <= 0) { engT = 1.5; for (const V of veh.list) if (V.driver === 'player' && Math.abs(V.v) > 2 && !(V.covS === 1 || V.covS === 2)) F.foes.noise(V.x, V.z, V.def.noise * clamp(Math.abs(V.v) / V.def.vmax, V.def.boat ? 0.2 : 0.45, 1) * (V.up & 8 ? 0.5 : 1) * (1 - 0.4 * (F.weather ? F.weather.mask : 0))); }
  }
  // Someone sitting in a car is where their seat is: used for your own view, and for what can hit you.
  const sv = [0, 0, 0];
  F.seatPos = function (V, k, up) {
    const s = (V.def.model.seats || [V.def.seat])[k] || V.def.seat, r = V.r; if (F.standSeat(V, k)) { const sy = V.def.standY || 1; up = up === V.def.eye ? (F.gunSeat(V, k) ? 1.6 : 1.65) + sy : up + sy; } const u = V.u, f = V.f; F.veh.basis(V);
    sv[0] = V.x + r[0] * s[0] + u[0] * up + f[0] * s[1]; sv[1] = V.y + r[1] * s[0] + u[1] * up + f[1] * s[1]; sv[2] = V.z + r[2] * s[0] + u[2] * up + f[2] * s[1]; return sv;
  };

  // ================================================================ the islanders
  // The people of Hesk, Sandvoe and Keld and of the farms that are still lived in: they go about between the houses
  // and the well, and get down when there is shooting. They take no side in this version and cannot be hurt.
  // Only the places with a player somewhere near are worked and sent.
  const pt = q => (q.x !== undefined ? [q.x, q.z] : q);
  // 0.13: what they work with and carry, the jobs they do while they stand about, the children, the fishermen at the
  // water's edge, and someone behind the counter of each shop and pub, in the church and in the harbor office.
  const TOOL = (() => {
    const W = [116, 88, 56], M = [96, 98, 100];
    const hoe = new G.Parts(); hoe.seg(0, 0, 0, 0, -1.1, 0, 0.016, 0.016, W); hoe.box(0, -1.1, 0.07, 0.09, 0.012, 0.07, M);
    const axe = new G.Parts(); axe.seg(0, 0.08, 0, 0, -0.72, 0, 0.018, 0.02, W); axe.box(0, -0.68, 0.07, 0.012, 0.06, 0.08, M);
    const rod = new G.Parts(); rod.seg(0, 0.25, 0, 0, -2.7, 0, 0.016, 0.007, [92, 72, 50]); rod.box(0, 0.05, 0.03, 0.03, 0.04, 0.03, [60, 60, 62]);
    const crate = new G.Parts(); crate.box(0, 0, 0, 0.22, 0.15, 0.16, [112, 96, 68]); crate.box(0, 0.16, 0, 0.19, 0.03, 0.13, [110, 140, 60]);
    const sack = new G.Parts(); sack.box(0, 0, 0, 0.21, 0.15, 0.15, [168, 152, 118]); sack.box(0, 0.16, 0, 0.06, 0.03, 0.06, [150, 136, 104]);
    const net = new G.Parts(); for (let i = -2; i <= 2; i++) { net.box(i * 0.08, 0, 0, 0.004, 0.18, 0.004, [104, 112, 96]); net.box(0, i * 0.08, 0, 0.18, 0.004, 0.004, [104, 112, 96]); }
    const broom = new G.Parts(); broom.seg(0, 0, 0, 0, -1.15, 0, 0.016, 0.016, W); broom.box(0, -1.2, 0, 0.15, 0.06, 0.045, [150, 122, 74]);
    return { hoe, axe, rod, crate, sack, net, broom };
  })();
  // job: 0 nothing, 1 talking, 2 hoeing, 3 chopping, 4 mending, 5 fishing, 6 carrying a crate, 7 a sack, 8 at the counter, 9 in the church,
  // 10 sweeping, 11 hands up (f-folk.js)
  const ROLE = { shop: 8, pub: 8, harbor: 8, church: 9 };
  F.initFolk = function () {
    const w = F.world, r = G.rng(G.hashStr ? G.hashStr('haldrey-folk') : 7741); F.folk = [];
    F.hamlets = w.spots.villages.map(v => ({ x: v.x, z: v.z, n: v.n, st: v.stand.map(pt), near: true, key: v.key }));
    F.hamlets.forEach((Hm, vi) => {
      for (let k = 0; k < Math.min(Hm.n, Hm.st.length); k++) {
        const kit = G.Figure.civKit(r, 'forest'), x = Hm.st[k][0], z = Hm.st[k][1];
        F.folk.push({ i: F.folk.length, v: vi, x, z, y: w.heightAt(x, z), yaw: r() * 6.283, tx: x, tz: z, tyaw: 0, kit, wait: 2 + r() * 18, path: null, pi: 0, walk: 0, cower: 0, ck: 0, ph: r() * 6, P: {}, job: 0 });
      }
    });
    // (the newcomers come after everyone above, from a random stream of their own, so the islanders who were here
    // before keep their numbers: a saved island remembers who was killed by number)
    const r2 = G.rng(G.hashStr ? G.hashStr('haldrey-folk-2') : 7742), add = (vi, x, z, yaw, kit, o) => { const c = Object.assign({ i: F.folk.length, v: vi, x, z, y: w.floorAt(x, z, w.heightAt(x, z) + 1.5), yaw, tx: x, tz: z, tyaw: yaw, kit, wait: 2 + r2() * 10, path: null, pi: 0, walk: 0, cower: 0, ck: 0, ph: r2() * 6, P: {}, job: 0 }, o); F.folk.push(c); return c; };
    const hamOf = s => { let i = F.hamlets.findIndex(H => H.key === s.name); if (i < 0) { i = F.hamlets.length; F.hamlets.push({ x: s.x, z: s.z, n: 0, st: [], near: true, key: s.name }); } return i; };
    // children: two in each of the three villages
    F.hamlets.slice(0, 3).forEach((Hm, vi) => { for (let k = 0; k < 2 && Hm.st.length; k++) { const q = Hm.st[(k * 3 + 1) % Hm.st.length]; add(vi, q[0] + 0.8, q[1], r2() * 6.283, G.Figure.kidKit(r2, 'forest'), { kid: 1 }); } });
    // fishermen at the water's edge in front of each fishing village, facing the sea
    for (const s of w.sites) if (s.type === 'village' && s.fishing) {
      const vi = hamOf(s), a0 = Math.atan2(s.dx || 0, s.dz || 1); let n = 0;
      for (const off of [-0.45, 0.4, 0.85, -0.9]) {
        if (n >= 2) break; const ux = Math.sin(a0 + off), uz = Math.cos(a0 + off); let last = null, prev = null;
        for (let d = 12; d < 170; d += 1.2) { const x = s.x + ux * d, z = s.z + uz * d; if (w.waterAt(x, z) > w.heightAt(x, z) + 0.1) { if (prev && w.slopeAt(prev[0], prev[1]) < 0.45) { add(vi, prev[0], prev[1], Math.atan2(ux, -uz), G.Figure.civKit(r2, 'forest'), { post: [prev[0], prev[1], Math.atan2(ux, -uz)], job: 5, still: 5 }); n++; } break; } prev = last; last = [x, z]; }
      }
    }
    // whoever keeps each shop, pub, church and harbor office
    const traded = w.spots.villages.slice(0, 3).map(v => v.key);                  // (a village shop is kept by its trader: f-loot.js)
    for (const s of w.sites) if (s.posts) for (const p of s.posts) if (!(p[4] === 'shop' && traded.includes(s.name))) add(hamOf(s), p[0], p[1], p[3], G.Figure.civKit(r2, 'forest'), { post: [p[0], p[1], p[3]], y: p[2], job: ROLE[p[4]] || 8, still: ROLE[p[4]] || 8 });
    F.nav = (F.foes && F.foes.nav) || new G.Nav(w);
  };
  F.folkScare = function (x, z, R) { if (!F.folk || !auth()) return; for (const c of F.folk) if (Math.hypot(c.x - x, c.z - z) < (R || 90)) c.cower = 7 + Math.random() * 5; };
  let hamT = 0;
  // somebody standing about with nothing to do picks something to do
  function pickJob(c) {
    if (c.kid) { c.job = 0; return; }
    const mate = F.folk.find(o => o !== c && o.v === c.v && !o.kid && !o.post && !o.path && !o.dead && o.cower <= 0 && (o.job === 0 || o.job > 5) && Math.hypot(o.x - c.x, o.z - c.z) < 3.2);
    if (mate) { c.job = mate.job = 1; c.wait = mate.wait = 14 + Math.random() * 18; c.yaw = Math.atan2(mate.x - c.x, -(mate.z - c.z)); mate.yaw = c.yaw + Math.PI; c.mate = mate.i; mate.mate = c.i; return; }
    // (0.16) or sit down a while on the grass or a step, when it is dry and light
    const q = Math.random(), h = F.absH % 24, dry = !(F.weather && F.weather.rain > 0.2);
    c.job = q < 0.22 ? 2 : q < 0.34 ? 3 : q < 0.48 ? 4 : q < 0.62 && dry && h > 9 && h < 20 ? 12 : 0;
  }
  function folkTick(dt) {
    const w = F.world; if (!F.folk) return;
    if (F.facTick) F.facTick(dt);
    if ((hamT -= dt) <= 0) { hamT = 1; for (const Hm of F.hamlets) Hm.near = F.squad.some(e => e.here && Math.hypot(e.x - Hm.x, e.z - Hm.z) < 520); }
    if (auth()) for (const c of F.folk) {
      if (!F.hamlets[c.v].near || c.dead) continue;
      if (F.folkLife && F.folkLife(c, dt)) continue;                       // (0.14: going home, errands, backing off: f-folk.js)
      if (c.cower > 0) { c.cower -= dt; c.walk = 0; if (c.job !== c.still) c.job = c.still | 0; continue; }
      if (c.post) { c.walk = 0; c.job = c.still; c.yaw += wrap(c.post[2] + Math.sin(F.clock * 0.21 + c.i) * 0.35 - c.yaw) * Math.min(1, dt * 1.5); continue; }
      if (c.path) {
        const q = c.path[c.pi], dx = q[0] - c.x, dz = q[1] - c.z, d = Math.hypot(dx, dz);
        if (d < 0.5) { if (++c.pi >= c.path.length) { c.path = null; c.wait = c.kid ? 2 + Math.random() * 6 : 6 + Math.random() * 22; c.walk = 0; pickJob(c); } continue; }
        const want = Math.atan2(dx, -dz); c.yaw += wrap(want - c.yaw) * Math.min(1, dt * 5);
        const sp = (c.kid ? 2.4 : 1.25) * dt; c.x += dx / d * sp; c.z += dz / d * sp; c.walk = 1;
        c.stuck = (c.stuck || 0) + dt; if (c.stuck > 60) { c.path = null; c.stuck = 0; c.wait = 5; }
      } else if ((c.wait -= dt) <= 0) {
        if (c.job === 1 && c.mate !== undefined) { const m = F.folk[c.mate]; if (m && m.job === 1 && m.mate === c.i) { m.job = 0; m.wait = Math.min(m.wait, 1 + Math.random() * 3); } c.mate = undefined; }
        // somewhere beside one of the standing places of their own village (two people may share one, to talk)
        const S = F.hamlets[c.v].st; if (!S.length) { c.wait = 30; continue; }
        const s0 = S[(Math.random() * S.length) | 0], an = Math.random() * 6.283, rr = Math.random() * 2.2;
        const s = [s0[0] + Math.sin(an) * rr, s0[1] + Math.cos(an) * rr];
        if (Math.hypot(s[0] - c.x, s[1] - c.z) < 4 || F.folk.some(o => o !== c && Math.hypot(o.tx - s[0], o.tz - s[1]) < 1.1)) { c.wait = 3; continue; }
        let path = null; try { path = F.nav.find(c.x, c.z, s[0], s[1]); } catch (err) { path = null; }
        if (path && path.length) { c.path = path; c.pi = 0; c.tx = s[0]; c.tz = s[1]; c.stuck = 0; const q = Math.random(); c.job = c.kid ? 0 : q < 0.2 ? 6 : q < 0.32 ? 7 : 0; } else c.wait = 8;
      } else { c.walk = 0; if (c.job !== 1) c.yaw += Math.sin(F.clock * 0.3 + c.i) * dt * 0.15; }
    }
    else for (const c of F.folk) { const k = Math.min(1, dt * 6); c.x += (c.tx - c.x) * k; c.z += (c.tz - c.z) * k; c.yaw += wrap(c.tyaw - c.yaw) * k; }
    for (const c of F.folk) { if (!F.hamlets[c.v].near) continue; c.y = w.floorAt(c.x, c.z, c.y + 0.7); c.ck += ((c.cower > 0 ? 1 : 0) - c.ck) * Math.min(1, dt * 5); if (c.walk) c.ph += dt * (c.kid ? 9.5 : 6.1); }
  }
  let folkN = 0;
  F.packFolk = function (all) { if (!F.folk || (!all && (folkN++ % 3))) return []; const out = []; for (const c of F.folk) if (all || F.hamlets[c.v].near) out.push([c.i, Math.round(c.x * 10), Math.round(c.z * 10), Math.round(c.yaw * 100), (c.walk ? 1 : 0) | (c.cower > 0 ? 2 : 0) | ((c.dead | 0) << 2) | ((c.job | 0) << 4) | (c.run ? 256 : 0)]); return out; };
  F.folkFromHost = function (rows, snap) {
    if (!F.folk || !rows || !rows.length) return;
    for (const r of rows) { const c = F.folk[r[0]]; if (!c) continue; c.tx = r[1] / 10; c.tz = r[2] / 10; c.tyaw = r[3] / 100; c.walk = r[4] & 1; c.cower = r[4] & 2 ? 1 : 0; c.dead = (r[4] >> 2) & 3; c.job = (r[4] >> 4) & 15; c.run = (r[4] >> 8) & 1; if (snap) { c.x = c.tx; c.z = c.tz; c.yaw = c.tyaw; } }
  };
  const lerpA = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  // what the hands are doing (P is the pose being written)
  function jobPose(c, P, t) {
    const sd = c.i * 0.37, j = c.cower > 0 || c.dead ? 0 : c.job;
    if (j === 1) {                                                   // talking: turns at speaking, with the hands
      const turn = Math.sin(t * 0.45 + (c.i % 2) * Math.PI) > 0, g = Math.sin(t * 4.2 + sd);
      if (turn) { P.armR = [0.2 + g * 0.05, 0.22 + Math.abs(g) * 0.1, 0.32]; P.armKR = 0.8; P.headYaw = Math.sin(t * 0.7 + sd) * 0.15; } else P.headPitch = 0.08;
    } else if (j === 2) {
      const ph = (t * 0.95 + sd) % 1, lift = ph < 0.6 ? G.sm(0, 0.6, ph) : 1 - G.sm(0.6, 0.72, ph);
      P.armR = lerpA([0.1, 0.1, 0.42], [0.12, 0.5, 0.32], lift); P.armL = lerpA([0.02, -0.06, 0.4], [0.05, 0.3, 0.38], lift); P.armKR = P.armKL = 1;
      P.tool = { m: TOOL.hoe, len: 1.1, to: lerpA([0.08, -0.9, 0.95], [0.12, 0.9, 0.55], lift) }; P.headPitch = 0.35;
    } else if (j === 3) {
      const ph = (t * 0.8 + sd) % 1, lift = ph < 0.65 ? G.sm(0, 0.65, ph) : 1 - G.sm(0.65, 0.78, ph);
      P.armR = lerpA([0.04, 0.25, 0.5], [0.05, 0.95, 0.08], lift); P.armL = lerpA([0.0, 0.2, 0.48], [0.02, 0.9, 0.1], lift); P.armKR = P.armKL = 1;
      P.tool = { m: TOOL.axe, len: 0.8, to: lerpA([0.04, -0.25, 1.1], [0.04, 1.55, -0.3], lift) };
    } else if (j === 4) { const g = Math.sin(t * 5 + sd) * 0.03; P.armR = [0.1 + g, 0.12, 0.34]; P.armL = [-0.1, 0.12 - g, 0.34]; P.armKR = P.armKL = 1; P.headPitch = 0.5; P.held = TOOL.net; }
    else if (j === 5) { const bob = Math.sin(t * 0.6 + sd) * 0.05 + (Math.sin(t * 0.11 + sd) > 0.97 ? 0.3 : 0); P.armR = [0.12, 0.18, 0.36]; P.armL = [0.0, 0.24, 0.42]; P.armKR = P.armKL = 1; P.tool = { m: TOOL.rod, len: 2.7, to: [0.1, 1.25 + bob, 2.4] }; P.headPitch = 0.1; }
    else if (j === 6 || j === 7) { if (c.walk) { P.armR = [0.16, 0.14, 0.3]; P.armL = [-0.16, 0.14, 0.3]; P.armKR = P.armKL = 1; P.held = j === 6 ? TOOL.crate : TOOL.sack; } }
    else if (j === 8) { const g = Math.sin(t * 0.25 + sd) > 0.2; if (g) { P.armR = [0.1 + Math.cos(t * 3 + sd) * 0.1, 0.32, 0.38 + Math.sin(t * 3 + sd) * 0.06]; P.armKR = 1; P.headPitch = 0.35; } }
    else if (j === 9) { P.armR = [0.03, 0.12, 0.24]; P.armL = [-0.03, 0.12, 0.24]; P.armKR = P.armKL = 1; P.headPitch = 0.25; }
    else if (j === 10) { const g = Math.sin(t * 2.4 + sd); P.armR = [0.08 + g * 0.1, 0.02, 0.36]; P.armL = [0.0 + g * 0.1, 0.22, 0.38]; P.armKR = P.armKL = 1; P.headPitch = 0.4; P.tool = { m: TOOL.broom, len: 1.2, to: [g * 0.5, -1.0, 0.75] }; }
    else if (j === 12 && !c.walk) { P.sit = 2; P.feet = [0.16, 0.3, 0.6]; P.armR = [0.16, -0.02, 0.34]; P.armL = [-0.16, -0.02, 0.34]; P.armKR = P.armKL = 1; P.headPitch = Math.sin(t * 0.13 + sd) * 0.12; P.headYaw = Math.sin(t * 0.09 + sd) * 0.4; }
    else if (j === 11) { const g = Math.sin(t * 7 + sd) * 0.03; P.armR = [0.3, 0.95 + g, 0.06]; P.armL = [-0.3, 0.95 - g, 0.06]; P.armKR = P.armKL = 0.35; P.headPitch = -0.05; }  // hands up, backing off
  }
  F.writeFolk = function (mb, cam) {
    if (!F.folk) return;
    for (const c of F.folk) {
      const d = Math.hypot(c.x - cam.x, c.z - cam.z); if (d > 420 || c.dead === 2) continue;
      const P = c.P; P.sit = 0; P.fp = false; P.noHead = false; P.dead = 0; P.lie = 0; P.aim = 0; P.aimPitch = 0; P.alert = 0; P.carry = 0; P.hands = P.feet = null; P.headYaw = 0; P.flinch = 0; P.gun = null; P.extra = null; P.handTurn = 0; P.wheelTurn = 0;
      P.armR = P.armL = null; P.armKR = P.armKL = 0; P.tool = null; P.onHead = null; P.held = null; P.headPitch = 0;
      P.t = F.clock; P.seed = 40 + c.i; P.ph = c.ph; P.walk = c.walk ? 1 : 0; P.run = c.walk && (c.kid || c.run) ? 1 : 0; P.crouch = c.ck; if (c.dead) { c.dk = Math.min(1, (c.dk || 0) + 0.04); P.dead = c.dk; P.walk = 0; P.crouch = 0; }
      if (d < 70) jobPose(c, P, F.clock);
      // a wave to a squad the village likes, when they say hello (only on the machine of whoever they greet)
      if (c.wave > F.clock && d < 70 && !c.walk) { const g = Math.sin(F.clock * 9 + c.i) * 0.1; P.armR = [0.34, 1.05 + g, 0.12 + g]; P.armKR = 0.4; }
      G.Figure.write(mb, c.kit, c.x, c.y - (P.sit ? 0.28 : 0), c.z, c.yaw, P, d > 60);
    }
  };

  // ================================================================ doors
  let sd0 = null;
  F.initDoors = function () {
    if (sd0) return; sd0 = G.setDoor;
    G.setDoor = function (w, p, open, o) { const was = p.open; sd0(w, p, open, o); if (N.isHost() && w === F.world && p.open !== was) N.send('dr', [w.doors.indexOf(p), p.open ? 1 : 0]); };
  };
  F.useDoor = function (p) {
    const w = F.world;
    if (p.locked || p.sealed) { if (F.hud) F.hud.toast('It is locked.', 2); return; }
    if (auth()) G.setDoor(w, p, !p.open, { by: F.me }); else N.send('drq', [w.doors.indexOf(p), p.open ? 0 : 1]);
  };
  N.on('drq', (m, from) => { if (!N.isHost() || !m) return; const p = F.world.doors[m[0]], e = F.byId(from); if (p && e && !p.locked && !p.sealed) G.setDoor(F.world, p, !!m[1], { by: e }); });
  N.on('dr', m => { if (N.mode !== 'guest' || !F.world || !F.synced()) return; const p = F.world.doors[m[0]]; if (p) sd0(F.world, p, !!m[1], {}); });

  // ================================================================ everything, once a frame
  F.worldTick = function (dt, env) {
    // the day is forty minutes long; the host keeps the clock
    F.absH += dt * 24 / 2400;
    if (!auth() && F.absHWant !== undefined) { const d = F.absHWant - F.absH; F.absH += Math.abs(d) > 0.4 ? d : d * Math.min(1, dt * 2); }
    G.tide = G.tideAt(F.absH); G.moonPh = (F.absH / 24 / 8 + 0.45) % 1;        // (the moon goes from new to full and back in eight days)                                    // (the same on every machine: it runs off the shared clock)
    foesTick(dt, env); folkTick(dt); carsTick(dt); G.updateDoors(F.world, dt); safeTick(dt);
    if (F.mapTick) F.mapTick(dt); if (F.wildTick) F.wildTick(dt); if (F.lifeTick) F.lifeTick(dt);
    if (F.vote) { F.vote.t -= dt; if (auth() ? F.vote.t <= 0 : F.vote.t < -4) { if (auth()) tally(true); else F.vote = null; } }
  };

  // ================================================================ the safehouses
  // Six huts about the island. The squad starts with the Jetty Hut; each of the others is the squad's from the moment
  // any one of them walks in. F.safeMask has a bit for each one found. In a found safehouse the squad can rest, and
  // whoever bleeds out comes round at the nearest.
  F.safeMask = 1;
  F.safeAt = function (x, z) {
    const L = F.world.spots.safehouses;
    for (let i = 0; i < L.length; i++) {
      const s = L[i], dx = x - s.x, dz = z - s.z; if (Math.abs(dx) > 9 || Math.abs(dz) > 9) continue;
      const c = Math.cos(s.yaw || 0), si = Math.sin(s.yaw || 0), a = Math.abs(dx * c + dz * si), b = Math.abs(-dx * si + dz * c);
      if (Math.max(a, b) < Math.max(s.w, s.d) / 2 - 0.1 && Math.min(a, b) < Math.min(s.w, s.d) / 2 - 0.1) return i;
    }
    return -1;
  };
  F.inSafehouse = (x, z) => { const i = F.safeAt(x, z); return i >= 0 && !!(F.safeMask & (1 << i)); };
  // The found safehouse nearest a place.
  F.nearSafe = function (x, z) { const L = F.world.spots.safehouses; let b = 0, bd = 1e18; for (let i = 0; i < L.length; i++) { if (!(F.safeMask & (1 << i))) continue; const d = Math.hypot(L[i].x - x, L[i].z - z); if (d < bd) { bd = d; b = i; } } return b; };
  function foundSafe(i, by) {
    F.perks.give(50, 'A safehouse', by);
    const s = F.world.spots.safehouses[i]; if (F.mapDirty) F.mapDirty(); if (!s || !F.hud) return;
    F.hud.line(null, F.nameOf(by) + ' found a safehouse: ' + s.name + '.');
    F.hud.toast('Safehouse found: ' + s.name + '. The squad can rest here (T), and comes round here after bleeding out nearby.', 7);
  }
  let safeT = 0;
  function safeTick(dt) {
    if (!auth() || (safeT -= dt) > 0) return; safeT = 0.5;
    for (const e of F.squad) { if (!e.here || e.out) continue; const i = F.safeAt(e.x, e.z); if (i >= 0 && !(F.safeMask & (1 << i))) { F.safeMask |= 1 << i; N.send('sf', [F.safeMask, i, e.id]); foundSafe(i, e.id); } }
  }
  N.on('sf', m => { if (N.mode !== 'guest' || !m) return; const was = F.safeMask; F.safeMask = (m[0] | 0) | 1; if (F.live() && F.safeMask !== was) foundSafe(m[1] | 0, m[2] | 0); });

  // ================================================================ resting at a safehouse
  // Anyone inside a safehouse the squad has found can ask to sleep until dawn or dusk. Everyone has to be inside the
  // same one; each player has one vote, more than half must say yes, and if it is even the host's vote settles it.
  // Resting mends everyone, restocks bandages and ammunition, and the smugglers fill their places again to suit the
  // squad as it now stands.
  F.DAWN = 6.25; F.DUSK = 18; F.vote = null;
  // which: 0 = rest until dawn, 1 = until dusk, 10 and up = go to that safehouse (fast travel: found ones only, the whole squad
  // together, everyone has to say yes, and the hours it takes to walk there go by).
  const RAID = 40, asWhich = w => { w |= 0; if (w >= RAID && w < RAID + 3) return w; return w >= 10 ? (w - 10 < F.world.spots.safehouses.length ? w : 0) : w ? 1 : 0; };
  const restWord = which => (which ? 'dusk' : 'dawn');
  F.voteWord = which => (which >= RAID ? F.raid.word(which) : which >= 10 ? 'go to the ' + F.world.spots.safehouses[which - 10].name : 'rest until ' + restWord(which));
  F.travelTime = function (a, b) { const L = F.world.spots.safehouses, km = Math.hypot(L[a].x - L[b].x, L[a].z - L[b].z) * 1.25 / 1000; return { km, h: km / 3.5 }; };
  function travelBlock(i, raid) {
    const live = F.squad.filter(e => e.here), X = F.fac, name = raid ? '' : F.world.spots.safehouses[i].name;
    if (F.vote) return 'A vote is already under way.';
    if (raid) { const why = F.raid.block(); if (why) return why; } else if (!(F.safeMask & (1 << i))) return 'The squad has not found that safehouse yet.';
    if (live.some(e => e.downed || e.out)) return 'Nobody can leave while someone is down.';
    { const at = live.map(e => (F.inSafehouse(e.x, e.z) ? F.safeAt(e.x, e.z) : -1)); if (at.some(k => k < 0 || k !== at[0])) return 'Everyone has to be inside the same safehouse before the squad can set out.'; if (!raid && at[0] === i) return 'The squad is at the ' + name + ' already.'; }
    if (X && ((X.sirenOn && X.sirenOn.until > F.clock) || (X.relief && X.relief.out))) return 'Not while the alarm is on. Wait until the garrison has settled down.';
    if (F.foes.list.some(e => e.alive && e.kind !== 1 && !e.wounded && (e.nd < 120 || (e.nd < 300 && (e.state === 'combat' || e.state === 'search' || e.state === 'suspect')) || (e.nd < 900 && e.state === 'combat')))) return 'Not with armed men this close.';
    return '';
  }
  const blockOf = which => (which >= RAID ? travelBlock(0, true) : which >= 10 ? travelBlock(which - 10) : restBlock());
  function travelDo(which) {
    if (which >= RAID) { F.raid.depart(which); return; }
    const i = which - 10, me = F.me, from = Math.max(0, F.safeAt(me.x, me.z)); F.absH += F.travelTime(from, i).h;
    N.send('rr', [1, which, F.absH]); F.travelled(i);
  }
  // You are there: only you and what you carry (vehicles stay where they are, and a job's goods are put down first).
  F.travelled = function (i) {
    F.vote = null; if (F.jobs && F.jobs.mine && F.jobs.mine()) F.jobs.act('j-put'); if (F.leaveSeat) F.leaveSeat(true);
    const S = F.placeAt(i); if (auth() && F.saveIsland) F.saveIsland(); const h = F.absH % 24, t = Math.floor(h) + ':' + ('0' + Math.floor((h % 1) * 60)).slice(-2);
    if (F.hud) { F.hud.fade('You walk to the ' + S.name + '.'); F.hud.line(null, 'The squad kept off the roads and reached the ' + S.name + ' at ' + t + '.'); }
  };
  function restBlock() {
    const live = F.squad.filter(e => e.here);
    if (F.vote) return 'A vote is already under way.';
    if (live.some(e => e.downed || e.out)) return 'Nobody can rest while someone is down.';
    { const at = live.map(e => (F.inSafehouse(e.x, e.z) ? F.safeAt(e.x, e.z) : -1)); if (at.some(i => i < 0 || i !== at[0])) { const why = F.own.campBlock(live); if (why) return why; } }
    if (F.foes.list.some(e => e.alive && e.kind !== 1 && e.nd < 900 && (e.state === 'combat' || e.state === 'search'))) return 'Not while armed men are out hunting close by.';
    return '';
  }
  const tell = (id, text) => { if (id === N.me) { if (F.hud) F.hud.toast(text, 4); } else N.sendTo(id, 'rno', text); };
  F.restAsk = function (which) { which = asWhich(which); if (auth()) restStart(which, N.me); else N.send('rq', which); };
  function restStart(which, by) {
    const why = blockOf(which); if (why) { tell(by, why); return; }
    const live = F.squad.filter(e => e.here);
    if (live.length < 2) { (which >= 10 ? travelDo : restDo)(which); return; }
    F.vote = { which, by, t: 20, votes: { [by]: 1 }, mine: by === N.me ? 1 : undefined }; N.send('rv', [which, by, 20]);
    if (F.hud) F.hud.line(null, F.nameOf(by) + ' wants the squad to ' + F.voteWord(which) + '.');
  }
  function tally(timeUp) {
    const v = F.vote, live = F.squad.filter(e => e.here); if (!v) return;
    if (!timeUp && live.some(e => v.votes[e.id] === undefined)) return;
    const go = v.which >= 10, yes = live.filter(e => v.votes[e.id] === 1).length, pass = go ? yes === live.length : yes * 2 > live.length || (yes * 2 === live.length && v.votes[0] === 1);
    F.vote = null; const why = pass ? blockOf(v.which) : go ? 'Not everyone agreed to go. The squad stays where it is.' : 'The squad did not agree to rest.';
    if (why) { N.send('rr', [0, why]); if (F.hud) F.hud.line(null, why); } else (go ? travelDo : restDo)(v.which);
  }
  function restDo(which) {
    const h = F.absH % 24; let add = (which ? F.DUSK : F.DAWN) - h; if (add <= 0.5) add += 24; F.absH += add;
    if (F.fac) F.fac.turn();
    F.refill(F.mkFill(F.squad.filter(e => e.here).length, F.cfg.diff, F.fill.gen + 1));
    if (F.folk) for (const c of F.folk) { c.path = null; c.cower = 0; c.walk = 0; c.wait = 2 + Math.random() * 15; if (F.folkReset) F.folkReset(c); }
    N.send('rr', [1, which, F.absH, F.fill]); F.rested(which); if (F.fac) F.fac.rested();
  }
  F.voteCast = function (yes) {
    const v = F.vote; if (!v || v.mine !== undefined) return; v.mine = yes ? 1 : 0;
    if (auth()) { v.votes[N.me] = v.mine; tally(false); } else N.send('rb', v.mine);
  };
  // You wake: mended and restocked.
  F.rested = function (which) {
    const me = F.me; F.vote = null; me.hp = 100; F.bandages = F.beltMax(); F.nades = F.nadeMax();
    if (F.ars) for (const s of F.ars.slots) if (!s.def.rare) { s.mag = s.def.mag; s.reserve = s.def.mag * s.def.mags; }
    if (F.initWild) F.initWild();                                 // the sheep and the deer are back where they graze
    if (auth() && F.saveIsland) F.saveIsland();
    if (F.hud) { F.hud.fade('You rest until ' + restWord(which) + '.'); F.hud.line(null, 'The squad rested until ' + restWord(which) + '. You are mended, and your guns and belt are restocked; men have come and gone at the places you did not clear.'); }
  };
  N.on('rq', (which, from) => { if (N.isHost() && F.live()) restStart(asWhich(which), from); });
  N.on('rno', why => { if (N.mode === 'guest' && F.hud) F.hud.toast(String(why), 4); });
  N.on('rv', m => { if (N.mode !== 'guest' || !F.live() || !m) return; F.vote = { which: asWhich(m[0]), by: m[1], t: m[2], mine: m[1] === N.me ? 1 : undefined }; if (F.hud) F.hud.line(null, F.nameOf(m[1]) + ' wants the squad to ' + F.voteWord(asWhich(m[0])) + '.'); });
  N.on('rb', (y, from) => { if (!N.isHost() || !F.vote) return; F.vote.votes[from] = y ? 1 : 0; tally(false); });
  N.on('rr', m => {
    if (N.mode !== 'guest' || !F.synced() || !m) return; F.vote = null;
    if (!m[0]) { if (F.hud) F.hud.line(null, String(m[1] || 'The squad did not rest.')); return; }
    F.absH = F.absHWant = m[2]; if (m[1] >= 10) { F.travelled(asWhich(m[1]) - 10); return; }
    if (m[3] && (m[3].gen | 0) !== F.fill.gen) F.refill(m[3]); F.rested(m[1]);
  });

  // ================================================================ someone joining a game already going
  F.fullState = function () {
    const w = F.world;
    return { v: F.VERSION, cfg: F.cfg, fill: F.fill, absH: F.absH, t: N.time(), who: F.roster(), foes: F.foes.netFull(), doors: w.doors.map(p => (p.open ? 1 : 0) | (p.locked ? 2 : 0)), cars: F.packCars(true), folk: F.packFolk(true),
      safe: F.safeMask, at: F.nearSafe(F.me.x, F.me.z), seen: F.packSeen(), known: F.known.map(k => (k ? 1 : 0)), wild: F.packWild(), isl: F.islShared() };
  };
  F.loadFull = function (m) {
    const w = F.world; F.gotFull = true; F.cfg = { ff: m.cfg.ff | 0, diff: clamp(m.cfg.diff | 0, 0, 2) }; F.absH = m.absH; F.absHWant = m.absH;
    if (m.fill && ((m.fill.gen | 0) !== F.fill.gen || (m.fill.p | 0) !== F.fill.p)) F.refill(m.fill);            // the island was filled again while this machine was getting ready
    F.applyRoster(m.who); F.foes.netLoad(m.foes, m.t);
    // (0.16.1) whether each door is still locked comes too: one the squad has kicked, picked or blown is open to a late friend
    m.doors.forEach((o, i) => { const p = w.doors[i]; if (!p) return; if (p.locked && !(o & 2)) p.locked = false; if (!!(o & 1) !== !!p.open) sd0(w, p, !!(o & 1), { now: true, quiet: true }); });
    F.carsFromHost(m.cars); for (const V of F.veh.list) { const s = V.buf[V.buf.length - 1]; if (s) { V.x = s.x; V.y = s.y; V.z = s.z; V.yaw = s.yaw; } }
    F.folkFromHost(m.folk, true);
    F.safeMask = (m.safe | 0) | 1; F.loadSeen(m.seen, m.known); F.wildFromHost(m.wild); F.islFromHost(m);
    return m.at | 0;                                              // the found safehouse nearest the host: where to start
  };

  // ================================================================ the weather
  // Haldrey's own: a front comes through every couple of hours, most of them only grey skies and passing rain, the
  // odd one a real blow; sea fog some mornings and some evenings. (The stock schedule is mostly clear.) Made from the
  // island's seed, so it is the same on every machine. In dev mode F.devWx overrides it: 1 clear, 2 rain, 3 storm, 4 fog.
  F.haldreyWeather = function (wx) {
    const r = G.rng(F.world.seed ^ 0x4A1D5EED); wx.fronts = []; wx.fogs = [];
    for (let t = 1.2 + r() * 2; t < 96;) {
      const strong = r() < 0.2, f = { t0: t, build: 0.4 + r() * 0.5, peak: 0.4 + r() * (strong ? 1.4 : 0.9), fade: 0.4 + r() * 0.6, I: strong ? 0.78 + r() * 0.22 : 0.3 + r() * 0.32 }, a = r() * 6.2832;
      f.dx = Math.cos(a); f.dz = Math.sin(a); wx.fronts.push(f); t += f.build + f.peak + f.fade + 1.2 + r() * 2.8;
    }
    for (let d = 0; d < 4; d++) {
      if (r() < 0.6) wx.fogs.push({ t0: d * 24 + 4.6 + r() * 1.4, build: 0.5, peak: 0.8 + r(), fade: 0.7, I: 0.45 + r() * 0.5 });
      if (r() < 0.45) wx.fogs.push({ t0: d * 24 + 18.6 + r() * 1.2, build: 0.5, peak: 0.7 + r() * 0.8, fade: 0.6, I: 0.4 + r() * 0.4 });
    }
    const s0 = wx.sample.bind(wx);
    wx.sample = function (t, x, z) {
      const m = F.dev ? F.devWx | 0 : 0; if (!m) return s0(t, x, z);
      const mix = wx.mix(x, z), I = [0, 0, 0.5, 1, 0][m], rain = I * mix[0];
      return { I, rain, sand: 0, snow: 0, fog: clamp((m === 4 ? 1 : 0) * (0.35 + 0.65 * mix[3]) + rain * 0.15, 0, 1) };
    };
  };
})(window.G);
