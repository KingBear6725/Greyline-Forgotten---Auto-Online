'use strict';
// Greyline, Forgotten - (0.26) what happens on the ships and the two oil rigs (places026.js, rigs.js): the crates and notes
// aboard them, fuel tanks that blow up, the rig's flare, the groaning of old iron, their names on the map.
// Loaded last of all: its crates and names come after every older one, so what a save says about those still fits.
(function (G) {
  const F = G.F, N = G.Net, P = F.phys;
  const at = (s, lx, lz) => { const c = Math.cos(s.rot), n = Math.sin(s.rot); return [s.x + lx * c - lz * n, s.z + lx * n + lz * c]; };

  // ---------------------------------------------------------------- crates: [x, z, height of the floor + a little, turned by, kind, flavor, note]
  const HOLD = 2.2, DK = 5.6, BR = 8.2;                             // the wrecked coasters: hold, deck, bridge
  const ABOARD = {
    stackWreck: [[2.5, -19.0, BR, 0, 'cache', 'sea', 'Master\'s log, the Ellen Vane. Struck in fog, no light on the Stacks. The keeper was taken off the week before and nobody thought to tell the ships.']],
    ship76: [[-4.4, -1.6, HOLD, 1.57, 'crate', 'sea'], [3.6, -22.4, HOLD, 0, 'locker', 'civ', 'Engineer to master: she is taking water aft and the pumps are older than I am. If we go to Tolvick we go slowly, and we go now.'],
      [-1.6, -24.5, DK, 0, 'case', 'mil', 'We were told it was farm machinery. I opened one. I have closed it again and I have not slept since. If the owners ask, we never looked.'], [2.5, -19.0, BR, 0, 'cache', 'sea']],
    ship77: [[-4.4, -1.6, HOLD, 1.57, 'crate', 'mil'], [3.6, -22.4, HOLD, 0, 'locker', 'sea'],
      [-1.6, -24.5, DK, 0, 'cache', 'civ', 'Dear Ro, the money for this one trip will pay for the roof. Timber north, no questions, home by Sunday. Keep my chair by the fire free.'], [2.5, -19.0, BR, 0, 'case', 'sea', 'Chart table. A course ruled in pencil to the oil rig south of Hesk, rubbed out, and ruled again. Beside it: THEY PAY IN ADVANCE.']],
    ship75: [[2.4, 3.6, 1.8, 0, 'crate', 'sea'], [1.9, -9.0, 1.8, 0, 'locker', 'civ'],
      [1.25, -5.0, 6.4, 0, 'cache', 'sea', 'Catch book of the Bonny Wren. Monday, nothing. Tuesday, nothing. Wednesday, nets full of grey paint tins with the names scraped off. We put them back.']]
  };
  const MOVED = [[-4.4, -1.6, HOLD, 1.57], [3.6, -22.4, HOLD, 0], [-1.6, -24.5, DK, 0]];          // the three that were already on the wreck at the Stacks
  const loot0 = F.initLoot;
  F.initLoot = function () {
    loot0(); const w = F.world, L = F.loot; booms(w); if (w._loot26) return; w._loot26 = 1;
    const put = (s, q, o) => { const p = at(s, q[0], q[1]); return Object.assign(o, { x: p[0], z: p[1], y: w.floorAt(p[0], p[1], s.y + q[2]), yaw: s.rot + q[3] }); };
    const add = (s, o) => L.list.push(Object.assign({ id: L.list.length, kind: 'cache', fl: 'sea', site: s.name, gun: null, clue: -1, k: -1, rich: 1 }, o));
    const wreck = w.sites.find(s => s.name === 'stackWreck'); if (wreck) L.list.filter(c => c.site === 'stackWreck').forEach((c, i) => { if (MOVED[i]) put(wreck, MOVED[i], c); });
    for (const name in ABOARD) { const s = w.sites.find(q => q.name === name); if (s) for (const q of ABOARD[name]) add(s, put(s, q, Object.assign({ kind: q[4], fl: q[5] }, q[6] ? { tale: q[6] } : {}))); }
    for (const s of w.sites) if (s.type === 'oilrig' || s.type === 'oldrig') for (const q of s.caches15 || []) add(s, Object.assign({ x: q.x, z: q.z, y: w.floorAt(q.x, q.z, q.yh), yaw: q.yaw, kind: q.kind, fl: q.fl }, q.tale ? { tale: q.tale } : {}));
    const c = L.list.find(q => q.room === 9); if (c) { c.gun = 'skua40'; L.homes.skua40 = { c: c.id, where: 'in the locked store on the oil rig, south of Hesk' }; }
  };
  // 40 mm grenades are kept on the rig and hardly anywhere else
  const lootOf0 = F.lootOf;
  F.lootOf = function (c) { const o = lootOf0.apply(this, arguments); if (c.room === 9) o.items.push(['g40', 5]); else if (c.site === 'oilrig' && o.r() < 0.6) o.items.push(['g40', 1 + (o.r() < 0.35 ? 1 : 0)]); return o; };

  // their names on the map, once someone has been near enough to see them well
  const fv0 = F.facVehicles;
  F.facVehicles = function (veh) {
    fv0(veh); const w = F.world, L = w.spots && w.spots.places;
    for (const t of ['oilrig', 'oldrig']) { const s = w.sites.find(q => q.type === t); if (s && L && !L.some(p => p.name === s.title)) L.push({ name: s.title, kind: 'm', x: s.x, z: s.z, r: 420 }); }
  };

  // ---------------------------------------------------------------- fuel tanks (props of kind 'boom'): shot or caught in a blast, they go up
  const FIRES = []; let due = [], told = false, who = null;          // who = whose doing it is, if not yours: they get the credit
  const booms = w => w._booms || (w._booms = w.props.filter(p => p.kind === 'boom').map(p => (p.hp0 = p.hp, p)));
  const bp0 = G.breakProp;
  G.breakProp = function (w, p) {
    const was = p.gone; bp0.apply(this, arguments); if (was || !p.gone || p.kind !== 'boom' || w !== F.world) return;
    const big = p.hp0 > 100; if (!told) N.send('bmx', [booms(w).indexOf(p)]);
    P.blast(p.x, p.y + 0.6, p.z, big ? 12 : 6.5, big ? 240 : 140, false, who || F.me);
    for (let i = 0; i < (big ? 14 : 5); i++) F.fx.puff(p.x + (Math.random() - 0.5) * (big ? 6 : 2), p.y + 0.6 + Math.random() * (big ? 5 : 2), p.z + (Math.random() - 0.5) * (big ? 6 : 2), 7, 2.4);
    const l = { kind: 'fire', x: p.x, y: p.y + 0.5, z: p.z, rad: big ? 20 : 11, ph: Math.random() * 6, site: null }; w.lights.push(l); FIRES.push({ l, w, t: F.clock + (big ? 45 : 18), z: F.clock });
  };
  const hear = (i, w, e) => { const p = booms(w)[i | 0]; if (p && !p.gone) { told = true; who = e; try { G.breakProp(w, p); } finally { told = false; who = null; } } };
  // (whoever sees one go first tells the rest; each machine takes it away once, so it hurts the men once)
  N.on('bmx', (m, from) => { if (!F.world || !m) return; if (N.isHost()) N.sendBut(from, 'bmx', m); hear(m[0], F.world, (F.byId && F.byId(from)) || null); });
  const blast0 = P.blast;
  P.blast = function (x, y, z, R, dmg, send, src) {
    blast0.apply(this, arguments); const w = F.world; if (!w) return;
    for (const p of booms(w)) if (!p.gone && Math.abs(p.x - x) < R && Math.hypot(p.x - x, p.y - y, p.z - z) < R * 0.75) due.push([p, w, F.clock + 0.15 + Math.random() * 0.35, src]);
  };
  // new tanks are brought when the cleaners come back
  const place0 = F.placeFoes;
  F.placeFoes = function () {
    place0(); const w = F.world, k = w.spots.foes.findIndex(f => f.key === 'oilrig'); if (k < 0 || F.fac.empty(k)) return;
    for (const p of booms(w)) if (p.gone) { G.fixProp(w, p); p.hp = p.hp0; }
  };

  // ---------------------------------------------------------------- the flare: a tall flame at the end of its boom, seen from the shore by night
  const ul0 = G.updateLights;
  G.updateLights = function (w, cam, env, time, L) {
    ul0(w, cam, env, time, L); const k = 0.55 + 0.45 * L.night, lx = G.wind.x * G.wind.s, lz = G.wind.z * G.wind.s;
    for (const f of (w === F.world && G.RIG26.flares) || []) {
      const d = Math.hypot(f.x - cam.x, f.z - cam.z), big = 1 + Math.min(1.6, d / 450) * L.night;            // by night its glow carries, so it looks larger from the shore
      for (let i = 0; i < 22; i++) {
        const u = ((i >> 1) + (time * 2.2) % 1) / 11, fl = 0.75 + 0.25 * Math.sin(time * 17 + i * 2.3), wob = (Math.sin(time * 6 + i) * 0.35 * u + (i & 1 ? 0.7 : -0.7) * (1 - u)) * big;
        L.glow.v(f.x + lx * u * u * 5 + wob, f.y + u * 11 * big, f.z + lz * u * u * 5 + wob, 255 * k * fl * (1 - u * 0.5), (165 - 95 * u) * k * fl, (70 - 60 * u) * k * fl, 255 * (1 - u * 0.55));
      }
    }
  };

  // ---------------------------------------------------------------- old iron, groaning
  const IRON = { oldrig: 1, wreckship: 1, catcher: 1, freighter: 1 }; let t = 6;
  const tick0 = P.tick;
  P.tick = function (dt) {
    tick0.apply(this, arguments); const w = F.world, me = F.me; if (!w || !me) return;
    if (due.length) { const now = due.filter(q => q[2] <= F.clock); if (now.length) { due = due.filter(q => q[2] > F.clock); for (const q of now) if (!q[0].gone && q[1] === w) { who = q[3]; try { G.breakProp(w, q[0]); } finally { who = null; } } } }
    for (let i = FIRES.length - 1; i >= 0; i--) { const f = FIRES[i]; if (f.t > F.clock && f.w === w) continue; FIRES.splice(i, 1); const j = f.w.lights.indexOf(f.l); if (j >= 0) f.w.lights.splice(j, 1); }
    if ((t -= dt) > 0) return; t = 3 + Math.random() * 8;
    const s = w.sites.find(q => IRON[q.type] && Math.hypot(q.x - me.x, q.z - me.z) < (q.r || 15) + 8); if (!s || !G.Audio.ok) return;
    const a = Math.random() * 6.283, x = me.x + Math.cos(a) * 9, z = me.z + Math.sin(a) * 9; if (Math.random() < 0.45) G.Audio.groan(x, me.y - 2, z); else G.Audio.creak(x, me.y + 1, z);
  };
})(window.G);
