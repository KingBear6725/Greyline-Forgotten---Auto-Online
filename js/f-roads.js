'use strict';
// Greyline, Forgotten - 0.17: more to drive, and people on the roads.
// About twice the vehicles left about the island, a burnt or sunk one back in its spot at the next dawn, dusk or rest
// (when nobody is near), and a few villagers driving old cars and tractors between the villages on the roads.
// Everything here is added after every other vehicle, so an older save still finds its cars where it left them.
(function (G) {
  const N = G.Net, F = G.F, X = F.fac, auth = () => N.mode !== 'guest', VB = G.VEHICLE_BY_ID;
  const site = n => F.world.sites.find(s => s.name === n);
  // [vehicle, the place it stands by, how far from it at least, and at most]: as in f-rides.js
  const LAND = [
    ['bike', 'cabin2', 6, 20], ['bike', 'cabin3', 6, 20], ['bike', 'shelter1', 5, 18], ['bike', 'shelter3', 5, 18], ['bike', 'hide1', 5, 18], ['bike', 'ruins1', 8, 22],
    ['quad', 'farm2', 9, 26], ['quad', 'farm4', 9, 26], ['quad', 'farm6', 9, 26], ['quad', 'cabin4', 6, 20], ['quad', 'lighthouse', 10, 30],
    ['car', 'tolvick', 14, 36], ['car', 'varnock', 24, 64], ['car', 'farm1', 9, 26], ['car', 'farm6', 9, 26], ['car', 'manor1', 18, 34], ['car', 'chapel1', 8, 24], ['car', 'fuelstop1', 8, 24],
    ['tractor', 'farm1', 8, 26], ['tractor', 'farm4', 8, 26], ['tractor', 'sandvoe', 26, 50],
    ['truck', 'depot2', 8, 26], ['truck', 'quarry', 20, 50]
  ];
  // [boat, jetty, which end of its head]: the end each jetty has free
  const BOATS = [['rib', 'heskDock', -1], ['rib', 'sandvoeDock', 1], ['skiff', 'keldDock', -1], ['skiff', 'morrowPier', 1]];
  // the villagers who drive: [vehicle, home village]
  const DRIVERS = [['car', 'hesk'], ['car', 'sandvoe'], ['tractor', 'keld'], ['car', 'tolvick'], ['car', 'varnock'], ['tractor', 'varnock']];
  const TOWNS = ['hesk', 'sandvoe', 'keld', 'tolvick', 'varnock'];
  const D = F.roads = { cars: [] };

  const veh0 = F.facVehicles;
  F.facVehicles = function (veh) {
    veh0(veh); const R = F.rides, rnd = G.rng(F.world.seed ^ 0x170A);
    // (the scouts were never given a home spot: a wreck goes back to where it first stood)
    for (const V of veh.list) if (V.x0 === undefined) { V.x0 = V.x; V.z0 = V.z; V.yaw0 = V.yaw; }
    R.addLand(veh, LAND, rnd);
    for (const [id, at, side] of BOATS) { const s = site(at); if (!s) continue; const p = R.moor(s, id, side), V = veh.add(id, p[0], p[1], p[2]); V.id = veh.list.length - 1; R.own(V, 30 + Math.round(rnd() * 40)); }
    D.cars = [];
    DRIVERS.forEach(([id, at]) => {
      const s = site(at); if (!s) return; const p = roadside(VB[id], s.x, s.z, veh.list);
      const V = p ? veh.add(id, p[0], p[1], p[2]) : null; if (V) { V.id = veh.list.length - 1; R.own(V, 40); }
      const U = V || R.addLand(veh, [[id, at, 12, 34]], rnd)[0]; if (U) { U.vil = { home: at, wait: 20 + rnd() * 120 }; U.civTraffic = true; D.cars.push(U); }          // (civTraffic: shot at, the car stops, see vehicles-crews.js dismount. shortcut: the driver just goes, nobody is seen walking off; give him a figure if it shows)
    });
  };
  // A place to pull in by the road near (x, z): a few metres to the side of it, on flat open ground, clear of other
  // vehicles. [x, z, yaw] along the road, or null.
  function roadside(d, x, z, list) {
    const w = F.world, { P, E } = roadNet(), C = P.map((p, i) => [Math.hypot(p[0] - x, p[1] - z), i]).filter(c => c[0] < 90).sort((a, b) => a[0] - b[0]);
    for (const [, i] of C) {
      const p = P[i], e = E[i]; if (!e.length) continue; const q = P[e[0]], a = Math.atan2(q[0] - p[0], -(q[1] - p[1]));
      for (const o of [6, -6, 8, -8]) {
        const sx = p[0] + Math.cos(a) * o, sz = p[1] + Math.sin(a) * o, g = w.heightAt(sx, sz);
        if (g < w.waterAt(sx, sz) + 0.4 || w.slopeAt(sx, sz) > 0.2 || w.floorAt(sx, sz, g + 2.5) - g > 0.25) continue;
        if (list.some(V => Math.hypot(V.x - sx, V.z - sz) < 7) || w.doors.some(o => Math.hypot(o.x - sx, o.z - sz) < d.len / 2 + 2)) continue;
        if (w.spots.villages.some(v => v.stand.some(o => Math.hypot((o.x === undefined ? o[0] : o.x) - sx, (o.z === undefined ? o[1] : o.z) - sz) < d.len / 2 + 1.2))) continue;
        const s = F.veh ? F.veh.spot(d, sx, sz, a) : null; if (s && Math.hypot(s[0] - sx, s[1] - sz) < 1.5) return [s[0], s[1], a];
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- the road map, for finding a way between villages
  // Every fourth point of each road, joined along the road and to any point of another road within 12 m.
  let net = null;
  function roadNet() {
    if (net && net.w === F.world) return net;
    const w = F.world, P = [], E = [];
    for (const r of w.roads) { let prev = -1; r.pts.forEach((q, i) => { if (i % 4 && i !== r.pts.length - 1) return; const k = P.length; P.push(q); E.push([]); if (prev >= 0) { const d = Math.hypot(q[0] - P[prev][0], q[1] - P[prev][1]); E[k].push(prev, d); E[prev].push(k, d); } prev = k; }); }
    const C = 24, g = new Map(), key = (a, b) => a * 100003 + b;
    P.forEach((p, i) => { const k = key(Math.floor(p[0] / C), Math.floor(p[1] / C)); if (!g.has(k)) g.set(k, []); g.get(k).push(i); });
    P.forEach((p, i) => { const cx = Math.floor(p[0] / C), cz = Math.floor(p[1] / C); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of g.get(key(cx + a, cz + b)) || []) { if (j <= i) continue; const d = Math.hypot(P[j][0] - p[0], P[j][1] - p[1]); if (d < 12) { E[i].push(j, d); E[j].push(i, d); } } });
    // the checkpoints and road blocks: a long way round is better than being held up at the barrier
    const pen = new Uint8Array(P.length), cps = w.sites.filter(s => s.type === 'checkpoint' || s.type === 'roadblock');
    P.forEach((p, i) => { if (cps.some(s => Math.hypot(s.x - p[0], s.z - p[1]) < 30)) pen[i] = 1; });
    const near = (x, z) => { let b = -1, bd = 1e9; P.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; b = i; } }); return b; };
    return (net = { w, P, E, near, pen });
  }
  // The way along the roads from (x, z) to the village, as a list of points; null if there is none.
  function way(x, z, to) {
    const { P, E, near, pen } = roadNet(), s = near(x, z), t = near(to.x, to.z); if (s < 0 || t < 0) return null;
    const dist = new Float64Array(P.length).fill(Infinity), from = new Int32Array(P.length).fill(-1), done = new Uint8Array(P.length), H = [[0, s]]; dist[s] = 0;
    // shortcut: a plain list for the queue (about 4000 points, a few dozen ms), fine for a trip every minute or two
    while (H.length) {
      let bi = 0; for (let i = 1; i < H.length; i++) if (H[i][0] < H[bi][0]) bi = i;
      const u = H[bi][1]; H[bi] = H[H.length - 1]; H.pop(); if (done[u]) continue; done[u] = 1; if (u === t) break;
      const e = E[u]; for (let k = 0; k < e.length; k += 2) { const v = e[k], c = dist[u] + e[k + 1] + (pen[v] && !pen[u] ? 4000 : 0); if (c < dist[v]) { dist[v] = c; from[v] = u; H.push([c, v]); } }
    }
    if (!done[t]) return null; const out = []; for (let u = t; u >= 0; u = from[u]) out.push(P[u]); out.reverse();
    return [[x, z]].concat(out);
  }
  D.way = way;

  // ---------------------------------------------------------------- host: the villagers' trips
  let cpL = null; const cps = () => (cpL && cpL.w === F.world ? cpL.l : (cpL = { w: F.world, l: F.world.sites.filter(s => s.type === 'checkpoint' || s.type === 'roadblock') }).l);
  const squadNear = (x, z, r) => F.squad.some(e => e.here && Math.hypot(e.x - x, e.z - z) < r);
  const park = V => { V.cpPass = false; V.ai = null; V.crew.length = 0; if (V.occ[0] === -2) V.occ[0] = -1; if (V.driver === 'ai') V.driver = null; };
  function setOff(V) {
    const w = F.world, here = TOWNS.map(site).filter(Boolean), at = here.reduce((b, s) => (Math.hypot(s.x - V.x, s.z - V.z) < Math.hypot(b.x - V.x, b.z - V.z) ? s : b), here[0]);
    // to one of the two nearest other villages: a run of a few minutes
    const others = here.filter(s => s !== at).sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z)).slice(0, 2), to = others[(Math.random() * others.length) | 0];
    const route = to && way(V.x, V.z, to); if (!route || route.length < 4) return false;
    // the last stop: by the road near the middle of the village, so it does not stand in the way of others
    const p = roadside(V.def, to.x, to.z, F.veh.list.filter(o => o !== V)); if (p) { const e = route[route.length - 1]; if (Math.hypot(p[0] - e[0], p[1] - e[1]) > 9) { const r2 = way(e[0], e[1], { x: p[0], z: p[1] }); if (r2) route.push(...r2.slice(2)); } route.push([p[0], p[1]]); }
    const sp = V.def.id === 'tractor' ? 7 : 9 + Math.random() * 2;
    V.ai = { mode: 'traffic', route, ri: 1, rd: 1, speed: sp, sp0: sp, stuck: 0, turn: false }; V.driver = 'ai'; V.occ[0] = -2; V.vil.go = F.clock; V.vil.wait = 45 + Math.random() * 60;          // (the wait, should the trip be cut short)
    return true;
  }
  let slowT = 0;
  D.tick = function (dt) {
    const veh = F.veh; if (!veh || !D.cars.length) return;
    // every machine: the driver sits at the wheel while the car is being driven by one of them
    for (const V of D.cars) {
      const on = V.occ[0] === -2 && !V.burnt;
      if (on && !V.crew.length) V.crew.push({ civ: true, kit: V.vil.kit || (V.vil.kit = G.Figure.civKit(G.rng(V.id * 7919 + 13), 'plains')), alive: true, state: 'ride', x: V.x, z: V.z, y: V.y, yaw: V.yaw });
      else if (!on && V.crew.length) V.crew.length = 0;
    }
    if (!auth() || (slowT -= dt) > 0) return; slowT = 0.5;
    for (const V of D.cars) {
      const L = V.vil, A = V.ai;
      // taken by the squad, burnt, or someone at the wheel: no longer theirs (the driver walks off)
      if (V.occ[0] >= 0) V.took = true;
      if (V.took || V.burnt || V.hp <= 0) { if (A) park(V); continue; }
      if (!A) {
        if (V.occ.some(o => o >= 0) || V.towBy >= 0) continue;
        if ((L.wait -= 0.5) <= 0) { if (!setOff(V)) L.wait = 60; }
        continue;
      }
      // there: it pulls in and waits a while before the next trip (or it has given up and come back to where it set off)
      const R = A.route, end = R[R.length - 1], st = R[0]; if (A.ri !== A.ri0) { A.ri0 = A.ri; A.tries = 0; }
      if (Math.hypot(end[0] - V.x, end[1] - V.z) < 8 || (A.rd < 0 && Math.hypot(st[0] - V.x, st[1] - V.z) < 10) || F.clock - L.go > 1200) { park(V); L.wait = 60 + Math.random() * 120; continue; }
      // a squad vehicle close behind: it slows down to let it by
      const fx = Math.sin(V.yaw), fz = -Math.cos(V.yaw); let behind = false;
      for (const e of F.squad) if (e.here && e.veh >= 0 && e.veh !== V.id) { const dx = e.x - V.x, dz = e.z - V.z, f = dx * fx + dz * fz; if (f < -2 && f > -28 && Math.abs(dx * fz - dz * fx) < 6) behind = true; }
      A.speed = behind ? Math.min(A.sp0, 4.5) : A.sp0;
      // at a checkpoint or road block they are waved through (the barrier would otherwise trap the car between its poles)
      V.cpPass = cps().some(s => Math.abs(s.x - V.x) < 35 && Math.abs(s.z - V.z) < 35);
    }
  };

  // ---------------------------------------------------------------- wrecks come back
  // At a quiet dawn or dusk, or a rest: a burnt or sunk vehicle that was left about the island is back in its spot, if
  // nobody is near the wreck or the spot. (The smugglers' and the garrison's own are seen to in f-factions and f-rides.)
  const turn0 = X.turn;
  X.turn = function () {
    turn0.apply(this, arguments);
    if (!auth() || !F.veh) return; const w = F.world; let n = 0;
    for (const V of F.veh.list) {
      if (!V.burnt || V.truck !== undefined || V.x0 === undefined || squadNear(V.x, V.z, 300) || squadNear(V.x0, V.z0, 300)) continue;
      const boat = V.def.boat; park(V);
      V.burnt = false; V.saidBlown = false; V.fire = 0; V.hp = V.def.hp; V.eng = 1; F.veh.mendParts(V); V.sink = undefined; V.flats = []; V.nflat = 0; V.pull = 0; V.down = 0; V.lean = 0; V.dive = 0;
      V.occ.fill(-1); V.driver = null; V.took = false; V.x = V.x0; V.z = V.z0; V.yaw = V.yaw0; V.v = 0; V.fuel = Math.max(V.fuel || 0, 25);
      V.y = boat ? w.waterAt(V.x, V.z) : w.floorAt(V.x, V.z, w.heightAt(V.x, V.z) + 0.4); if (V.vil) V.vil.wait = 60; n++;
    }
    if (n) F.veh.sync();
  };
})(window.G);
