'use strict';
// Greyline, Forgotten - 0.24: raids. The squad leaves from a safehouse and lands on an island nobody has seen before,
// made on the spot in the empty sea off the north-west corner of the map: its own shape, country, weather and hour, and
// one of three kinds of base. Break in, take the strongbox, get back to the beach, hold until the boat comes.
// While a raid is on, Haldrey stands still: nobody there thinks, nothing is saved, and everything (the hour, the
// vehicles, the chart) is put back as it was when the squad comes home.
// The host picks the seed and decides what happens; every machine makes the same island from it (see make()).
(function (G) {
  const N = G.Net, F = G.F, X = F.fac, H = F.hud, V = G.V, CELL = G.CELL, { clamp, sm } = G, lerp = (a, b, t) => a + (b - a) * t;
  const NOWATER = -1e4, CM = 16, CN = 512, CV = CN + 1, auth = () => N.mode !== 'guest';
  const CX = 800, CZ = 800, HALF = 680, A0 = CX - HALF, A1 = CX + HALF;              // the empty sea the islands are made in
  const I0 = A0 / CELL, NI = (A1 - A0) / CELL + 1, C0 = Math.floor(A0 / CM), NC = Math.ceil(A1 / CM) - C0 + 1;
  const toast = (t, s) => { if (H) H.toast(t, s || 4); }, line = t => { if (H) H.line(null, t); };
  const pause = () => new Promise(r => setTimeout(r, 0));
  // which = what the squad votes on: 40, 41, 42 are the three raids on the board (see f-world.js)
  const R = F.raid = { WHICH: 40, on: false, ph: 0, t: 0, men: [], last: null };

  // ================================================================ the board
  R.KINDS = [
    { id: 'radar', name: 'Radar Camp', side: 1, what: 'a garrison radar camp' },
    { id: 'depot', name: 'Harbor Depot', side: 0, what: 'a smugglers\' depot by the water' },
    { id: 'quarry', name: 'Old Quarry', side: 0, what: 'an old quarry the smugglers use as a store' }
  ];
  const SNOW = [0.86, 0.88, 0.91], B0 = () => G.BIOMES;
  // the country: which of the three bands of country (inland is band 0 at c 0.25, band 1 at c 0.6) and what stands in band 0
  const LAND = [
    { id: 'pine', word: 'pine woods', c: 0.25 }, { id: 'moor', word: 'open moor', c: 0.6 },
    { id: 'snow', word: 'deep snow', c: 0.25, bio: () => Object.assign({}, B0().snow, { post(o, h) { const t = 0.92 * sm(1.4, 3.2, h); for (let i = 0; i < 3; i++) o[i] += (SNOW[i] - o[i]) * t; }, veg: B0().snow.veg.map(v => Object.assign({}, v, { hMax: undefined })) }) },
    { id: 'tundra', word: 'bare tundra', c: 0.25, bio: () => B0().tundra }
  ];
  const NAMES = ['Gull Rock', 'North Holm', 'Stone Island', 'Long Island', 'Crane Island', 'Heather Isle', 'Grey Holm', 'Seal Island', 'Raven Rock', 'Black Holm', 'Wind Island', 'Salt Isle', 'Anchor Island', 'Tern Holm', 'Iron Island', 'Storm Holm', 'Far Island', 'Otter Isle', 'Cold Island', 'Bell Rock'];
  const seedOf = (rz, k) => G.hashStr('raid:' + rz.b + ':' + rz.n + ':' + k);
  // One raid, worked out from its seed alone.
  R.plan = function (rz, k) {
    const seed = seedOf(rz, k), r = G.rng(seed), kind = (rz.n + k) % 3, land = (r() * LAND.length) | 0, hour = [6.5, 9, 13, 17.5, 21.5, 1][(r() * 6) | 0];
    return { seed, k, kind, land, hour, days: 1 + ((r() * 3) | 0), name: NAMES[(r() * NAMES.length) | 0] };
  };
  const partOfDay = h => (h < 4 ? 'in the dead of night' : h < 8 ? 'at first light' : h < 12 ? 'in the morning' : h < 16 ? 'in the afternoon' : h < 20 ? 'at dusk' : 'after dark');
  R.offer = k => { const p = R.plan(F.isl.rz, k), K = R.KINDS[p.kind]; return 'Raid ' + p.name + ': ' + K.what + ', ' + LAND[p.land].word + ', ' + partOfDay(p.hour); };
  R.word = which => { const p = R.plan(F.isl.rz, which - R.WHICH); return 'raid ' + p.name + ' (' + R.KINDS[p.kind].what + ')'; };
  // How much you own, 0 and up: guns past the ones everybody has, what the workbench has made of them, your gear, and your
  // own vehicles. It sets how hard a raid is, 1 to 5.
  R.score = function () {
    const C = F.chr; let s = Math.max(0, Object.keys(C.guns).length - F.STARTERS.length) * 0.8 + (C.gear.ar + C.gear.bp + C.gear.bl) * 3;
    for (const id in C.gl) s += C.gl[id].length * 0.4;
    for (const id in C.own) { const o = F.specOf(C.own[id]); s += 4 + (o.e + o.t + o.a + o.g + o.m * 2) * 0.8; }
    return Math.round(s * 10) / 10;
  };
  R.levelOf = scores => clamp(1 + Math.floor(scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length) / 16), 1, 5);
  N.on('rgs', (v, from) => { const e = F.byId(from); if (N.isHost() && e) e.gs = clamp(+v || 0, 0, 200); });
  // The vehicle that comes along: the nearest one parked by the safehouse the squad is in.
  R.car = function () {
    const S = F.world.spots.safehouses[Math.max(0, F.safeAt(F.me.x, F.me.z))]; let b = null, bd = 99;
    for (const c of F.veh.list) { const d = Math.hypot(c.x - S.x, c.z - S.z); const mine = F.GARIDS.indexOf(c.def.id) >= 0, k = d + (mine ? 0 : 50); if (d < 45 && k < bd && !c.burnt && !c.def.boat && c.truck === undefined && !c.vil && c.occ.every(o => o === -1)) { bd = k; b = c; } }          // (one of your own before anything else that stands nearer)
    return b;
  };

  // ================================================================ the land
  const FINE = ['H', 'W', 'wet', 'clear', 'roadMask'];
  let keep = null, inland = null;
  function saveLand(w) {
    keep = { bio: w.biomes, chain: w.chain, vegMax: w.vegMax, grassMax: w.grassMax };
    for (const k of FINE) { const a = keep[k] = new w[k].constructor(NI * NI); for (let z = 0; z < NI; z++) a.set(w[k].subarray((I0 + z) * V + I0, (I0 + z) * V + I0 + NI), z * NI); }
    keep.climC = new Float32Array(NC * NC); keep.moist = new w.moist.constructor(NC * NC);
    for (let z = 0; z < NC; z++) for (let x = 0; x < NC; x++) { keep.climC[z * NC + x] = w.climC[(C0 + z) * CV + C0 + x]; keep.moist[z * NC + x] = w.moist[(C0 + z) * CN + C0 + x]; }
  }
  function putLand(w) {
    for (const k of FINE) for (let z = 0; z < NI; z++) w[k].set(keep[k].subarray(z * NI, z * NI + NI), (I0 + z) * V + I0);
    for (let z = 0; z < NC; z++) for (let x = 0; x < NC; x++) { w.climC[(C0 + z) * CV + C0 + x] = keep.climC[z * NC + x]; w.moist[(C0 + z) * CN + C0 + x] = keep.moist[z * NC + x]; }
    w.biomes = keep.bio; w.chain = keep.chain; w.vegMax = keep.vegMax; w.grassMax = keep.grassMax; keep = null;
  }
  const settle = w => { w._shore = null; w._chunkBounds(); F.chunks.disposeAll(); G.paintMapPatch(w, I0, I0 + NI - 1, I0, I0 + NI - 1); F.mapDirty(); };

  // Shape the island and level the plots. Fills in L: where the beach, the base and the rest are.
  function shape(w, P) {
    const r = G.rng(P.seed ^ 0x5EED), no = new G.Noise(P.seed & 0x7ffffff), H = w.H, W = w.W, T = LAND[P.land], L = {};
    // the outline: a circle pushed in and out by a few slow waves
    const R0 = 385 + r() * 55, wave = [[2, 0.13], [3, 0.09], [4, 0.05], [5, 0.04], [7, 0.025]].map(([k, a]) => [k, a * (0.5 + r() * 0.7), r() * 6.2832]);
    const rim = a => { let q = 1; for (const [k, m, p] of wave) q += m * Math.cos(a * k + p); return clamp(R0 * q, 290, 480); };
    const at = (a, d) => [CX + Math.cos(a) * d, CZ + Math.sin(a) * d];
    const aL = r() * 6.2832, aB = aL + Math.PI + (r() - 0.5) * 1.5, shoreL = rim(aL) * 0.93, edgeB = rim(aB) * 0.92;
    const kind = R.KINDS[P.kind].id, dB = kind === 'depot' ? edgeB - 62 : edgeB * (0.38 + r() * 0.22);
    L.beach = at(aL, shoreL - 14); L.sea = at(aL, shoreL + 150); L.wash = at(aL, shoreL + 6); L.yaw = Math.atan2(-Math.cos(aL), Math.sin(aL));
    L.flag = [L.beach[0] - Math.cos(L.yaw) * 12, L.beach[1] - Math.sin(L.yaw) * 12];
    L.base = at(aB, dB);
    // hills, kept off the beach and the base
    const hills = []; for (let i = 0; i < 9 && hills.length < 4; i++) { const q = at(r() * 6.2832, r() * R0 * 0.62), rad = 90 + r() * 90; if (Math.hypot(q[0] - L.beach[0], q[1] - L.beach[1]) > rad + 60 && Math.hypot(q[0] - L.base[0], q[1] - L.base[1]) > rad * 0.7 + 45) hills.push([q[0], q[1], rad, 14 + r() * 24]); }
    const amp = T.id === 'tundra' ? 7 : T.id === 'moor' ? 11 : 15, inl = inland = new Float32Array(NI * NI), cA = Math.cos(aL), sA = Math.sin(aL);
    for (let z = 0; z < NI; z++) for (let x = 0; x < NI; x++) {
      const px = A0 + x * CELL, pz = A0 + z * CELL, dx = px - CX, dz = pz - CZ, d = Math.hypot(dx, dz), e = d / rim(Math.atan2(dz, dx)), j = z * NI + x, i = (I0 + z) * V + I0 + x; inl[j] = e;
      if (e > 1.42) continue;
      let h = 11 + no.fbm(px / 230, pz / 230, 4) * amp + no.n2(px / 38, pz / 38) * 0.9;
      for (const q of hills) { const t = Math.hypot(px - q[0], pz - q[1]) / q[2]; if (t < 1) h += q[3] * Math.cos(t * 1.5708) ** 2; }
      h = lerp(3, Math.max(3.2, h), 1 - sm(0.66, 0.95, e));                          // down to the shore
      h = lerp(h, -9, sm(0.93, 1.1, e));
      // the beach: a gentle slope up out of the water, 60 m wide, whatever the coast does on either side
      const al = dx * cA + dz * sA, ac = Math.abs(-dx * sA + dz * cA), b = (1 - sm(34, 74, ac)) * (1 - sm(70, 120, shoreL - al)) * (al > 0 ? 1 : 0);
      if (b > 0) h = lerp(h, clamp((shoreL - al) * 0.075 + 0.5, -9, 6), b);
      H[i] = lerp(h, keep.H[j], sm(1.12, 1.4, e)); w.clear[i] = b > 0.5 && al > shoreL - 34 ? 255 : 0;
    }
    // the track from the beach to the base: a bend through the middle, its grade eased, the ground beside it dressed to it
    const mx = (L.beach[0] + L.base[0]) / 2, mz = (L.beach[1] + L.base[1]) / 2, bx = L.base[0] - L.beach[0], bz = L.base[1] - L.beach[1], bl = Math.hypot(bx, bz), side = (r() < 0.5 ? -1 : 1) * (60 + r() * 90), C1 = [mx - bz / bl * side, mz + bx / bl * side];
    const gx = C1[0] - L.base[0], gz = C1[1] - L.base[1], gl = Math.hypot(gx, gz); L.rotB = Math.atan2(-gx / gl, gz / gl);          // (a place's own +z looks down the track)
    const gate = [L.base[0] + gx / gl * 36, L.base[1] + gz / gl * 36], n = Math.ceil(bl * 1.15 / 4), pts = [];
    for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t; pts.push([L.beach[0] * u * u + 2 * C1[0] * u * t + gate[0] * t * t, L.beach[1] * u * u + 2 * C1[1] * u * t + gate[1] * t * t]); }
    const ph = pts.map(q => Math.max(1.8, w.heightAt(q[0], q[1])));
    for (let s = 0; s < 14; s++) for (let k = 1; k < n; k++) ph[k] = (ph[k - 1] + ph[k] * 2 + ph[k + 1]) / 4;
    for (let k = 1; k <= n; k++) ph[k] = clamp(ph[k], ph[k - 1] - 0.6, ph[k - 1] + 0.6);
    const best = new Float32Array(NI * NI).fill(1e9), bh = new Float32Array(NI * NI);
    pts.forEach((q, k) => { const c = Math.round((q[0] - A0) / CELL), d = Math.round((q[1] - A0) / CELL); for (let z = d - 5; z <= d + 5; z++) for (let x = c - 5; x <= c + 5; x++) { if (x < 0 || z < 0 || x >= NI || z >= NI) continue; const D = Math.hypot(A0 + x * CELL - q[0], A0 + z * CELL - q[1]), j = z * NI + x; if (D < best[j]) { best[j] = D; bh[j] = ph[k]; } } });
    for (let j = 0; j < best.length; j++) if (best[j] < 18) { const i = (I0 + ((j / NI) | 0)) * V + I0 + j % NI, D = best[j]; H[i] = lerp(bh[j], H[i], sm(5, 18, D)); w.roadMask[i] = 235 * (1 - sm(1.6, 4.6, D)); if (D < 7) w.clear[i] = 255; }
    L.track = pts;
    // the places: [type, name, x, z, plot radius, turn]. The first is the base itself.
    const S = [{ type: 'raidbase', kind, x: L.base[0], z: L.base[1], r: 40, rot: L.rotB }], bio = T.id === 'pine' ? 'forest' : T.id;
    const cp = Math.round(n * (0.42 + r() * 0.12)), q0 = pts[cp], q1 = pts[cp + 1]; S.push({ type: 'checkpoint', x: q0[0], z: q0[1], r: 13, rot: Math.atan2(-(q0[0] - q1[0]), q0[1] - q1[1]) });
    const free = (x, z, rad) => { const j = Math.round((z - A0) / CELL) * NI + Math.round((x - A0) / CELL); return inl[j] < 0.8 && S.every(s => Math.hypot(s.x - x, s.z - z) > s.r + rad + 26) && Math.hypot(x - L.beach[0], z - L.beach[1]) > rad + 95 && w.survey(x, z, rad) < 14 && pts.every(p => Math.hypot(p[0] - x, p[1] - z) > rad + 9); };
    for (const [type, rad, count] of [['camp', 17, 1], ['tower', 8, 2], ['ruins', 12, 1], ['cabin', 8, 1]]) for (let c = 0; c < count; c++) for (let t = 0; t < 60; t++) {
      const q = at(r() * 6.2832, r() * R0 * 0.78); if (!free(q[0], q[1], rad)) continue; S.push({ type, x: q[0], z: q[1], r: rad, rot: r() * 6.2832 }); break;
    }
    for (let i = 0; i < NI * NI; i++) { const k = (I0 + ((i / NI) | 0)) * V + I0 + i % NI; W[k] = H[k] < 0.6 && inl[i] > 0.8 ? 0 : NOWATER; }
    S.forEach((s, i) => { Object.assign(s, { name: 'raid_' + i, raid: 1, biome: bio, onRoad: false }); s.y = w.pad(s.x, s.z, s.r, 8); });
    L.S = S;
    // what grows: the country inland, the shore round the edge
    if (T.bio) { w.biomes = [T.bio(), w.biomes[1], w.biomes[2]]; w.chain = [T.id, w.chain[1], w.chain[2]]; w.vegMax = w.grassMax = 0; for (const b of w.biomes) { let s = 0; for (const v of b.veg) s += v.d; w.vegMax = Math.max(w.vegMax, s); w.grassMax = Math.max(w.grassMax, b.grass.d); } }
    for (let z = 0; z < NC; z++) for (let x = 0; x < NC; x++) {
      const px = (C0 + x) * CM, pz = (C0 + z) * CM, e = Math.hypot(px - CX, pz - CZ) / rim(Math.atan2(pz - CZ, px - CX));
      w.climC[(C0 + z) * CV + C0 + x] = lerp(T.c, 0.9, sm(0.82, 0.96, e)); w.moist[(C0 + z) * CN + C0 + x] = clamp(0.3 + no.n2(px / 180 + 9, pz / 180) * 0.35, 0, 1);
    }
    return L;
  }
  // The water, once everything has been dug and levelled: the sea comes in below 0.6 m, never inland (a pit stays dry).
  function flood(w) { for (let j = 0; j < NI * NI; j++) { const i = (I0 + ((j / NI) | 0)) * V + I0 + j % NI; w.W[i] = w.H[i] < 0.6 && inland[j] > 0.8 ? 0 : NOWATER; w.wet[i] = w.W[i] > w.H[i] + 0.03 ? 1 : 0; } }

  // ================================================================ the buildings, added to an island already standing
  // w.solids and the rest are the arrays the whole game reads, so the new boxes go on the end of them and come off again.
  let mark = null;
  function build(w, S, seed) {
    const B = w._B, n0 = w.solids.length; if (B.solids.length !== n0) throw new Error('the building lists do not match');
    mark = { sol: n0, lad: w.ladders.length, props: w.props.length, doors: w.doors.length, cloth: w.cloth.length, loose: (w.loose || []).length, under: w._under.length, floor: w._floor.length, soft: w._soft.length, round: w._round.length, sites: w.sites.length, lights: new Set(w.lights), keys: [] };
    S.forEach((s, i) => {
      w.sites.push(s); B.begin(s); B.r = G.rng(G.hashI(seed | 0, i, 77)); G.SITE_BUILD[s.type](B, s); if (G.SITE_DECOR[s.type]) G.SITE_DECOR[s.type](B, s); B.runLater();
      let rr = 0, top = s.y; const f = s.mb.f; for (let k = 0; k < s.mb.n; k++) { const d = Math.hypot(f[k * 4] - s.x, f[k * 4 + 2] - s.z); if (d > rr) rr = d; if (f[k * 4 + 1] > top) top = f[k * 4 + 1]; } s.br = rr + 2; s.top = top;
    });
    B.foot = null;
    const more = (old, tail) => { const a = new old.constructor(old.length + tail.length); a.set(old); a.set(tail, old.length); return a; }, SO = w.solids = more(w.solids, B.solids.slice(n0)), q = n0 >> 3;
    w.smat = more(w.smat, B.smat.slice(q, SO.length >> 3).concat(new Array(Math.max(0, (SO.length >> 3) - B.smat.length)).fill(0))); w.ladders = more(w.ladders, B.ladders.slice(mark.lad)); const flag = w.sflag = more(w.sflag, new Uint8Array((SO.length >> 3) - q));
    for (let p = mark.props; p < w.props.length; p++) { const P = w.props[p], bit = P.kind === 'glass' ? 1 : P.kind === 'door' ? 4 : P.kind === 'fence' ? 2 | 32 : P.kind === 'wire' ? 32 : P.kind === 'crate' ? 2 : 0; for (let o = P.s0; o < P.s1; o += 8) { w.propOf.set(o, P); flag[o >> 3] |= bit; } }
    for (let k = mark.under; k < w._under.length; k++) flag[w._under[k] >> 3] |= 8; for (let k = mark.floor; k < w._floor.length; k++) flag[w._floor[k] >> 3] |= 16;
    for (let k = mark.doors; k < w.doors.length; k++) w.doors[k].locked = false;
    for (let k = mark.round; k < w._round.length; k++) SO[w._round[k] + 2] = SO[w._round[k] + 3] *= 0.6;
    for (let o = n0; o < SO.length; o += 8) {
      const c = Math.abs(SO[o + 4]), sn = Math.abs(SO[o + 5]), ex = SO[o + 2] * c + SO[o + 3] * sn, ez = SO[o + 2] * sn + SO[o + 3] * c, span = (a, e, s, m) => [Math.max(0, Math.floor((a - e) / s)), Math.min(m, Math.ceil((a + e) / s))];
      if (!(SO[o + 7] < SO[o + 6] + 0.25 && SO[o + 2] > 6)) { const x = span(SO[o], ex + 1.5, CELL, V - 1), z = span(SO[o + 1], ez + 1.5, CELL, V - 1); for (let vz = z[0]; vz <= z[1]; vz++) for (let vx = x[0]; vx <= x[1]; vx++) w.clear[vz * V + vx] = 255; }
      const x0 = Math.max(0, ((SO[o] - ex - 2.2) / CM) | 0), x1 = ((SO[o] + ex + 2.2) / CM) | 0, z0 = Math.max(0, ((SO[o + 1] - ez - 2.2) / CM) | 0), z1 = ((SO[o + 1] + ez + 2.2) / CM) | 0;
      for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) { const k = cz * CN + cx; let a = w.solidGrid.get(k); if (!a) { w.solidGrid.set(k, a = []); mark.keys.push(k); } a.push(o); }
    }
  }
  function unbuild(w) {
    const B = w._B, m = mark; F.chunks.disposeAll();                                  // (first, while the places are still listed: it hands their meshes back)
    w.sites.length = m.sites; w.props.length = m.props; w.doors.length = m.doors; w.cloth.length = m.cloth; if (w.loose) w.loose.length = m.loose; w._under.length = m.under; w._floor.length = m.floor; w._soft.length = m.soft; w._round.length = m.round;
    for (let o = m.sol; o < w.solids.length; o += 8) w.propOf.delete(o); for (const k of m.keys) w.solidGrid.delete(k);
    w.solids = w.solids.slice(0, m.sol); w.smat = w.smat.slice(0, m.sol >> 3); w.sflag = w.sflag.slice(0, m.sol >> 3); w.ladders = w.ladders.slice(0, m.lad);
    B.solids.length = m.sol; B.smat.length = m.sol >> 3; B.ladders.length = m.lad;
    for (let i = w.lights.length - 1; i >= 0; i--) if (!m.lights.has(w.lights[i])) w.lights.splice(i, 1);
    mark = null;
  }
  // The base. The heart of each is a place Haldrey already knows how to build; round it stand barracks, two manned towers,
  // sandbags at the way in and lamps, all inside a plot 40 m in radius with the track coming in from +z.
  G.SITE_BUILD.raidbase = function (B, s) {
    const M = G.SITE_MIL, C = G.SITE_C, SB = G.SITE_BUILD;
    SB[s.kind](B, s);
    const T = s.kind === 'quarry' ? [[-32, 20], [32, 24]] : [[-29, 24], [28, -25]]; s.tw = T; for (const [x, z] of T) B.tower(x, z, Math.atan2(-x, z), 4.6, true);
    if (s.kind !== 'quarry') { B.house(-30, -8, 1.571, 9, 5, M, { lit: true, stairs: false, kind: 'barracks' }); B.house(30, 8, -1.571, 8, 4.6, M, { lit: true, stairs: false, kind: 'barracks' }); B.crates(-24, 12, 4); B.crates(26, -10, 4); B.lampPole(-24, 2); B.lampPole(25, 14); }
    if (s.kind === 'depot') { for (const [x, z, y, c] of [[-20, -26, 0.1, [116, 72, 56]], [-10, -28, -0.05, [70, 92, 104]], [2, -27, 0.02, [92, 104, 70]], [14, -26, 0.12, [116, 72, 56]]]) B.box(x, 0, z, 3, 2.5, 1.25, c, { yaw: y }); }
    B.sandbags(-6, 33, 4.4, 0.25); B.sandbags(6, 33, 4.4, -0.25); B.lampPole(-3.6, 30); B.sign(4.4, 36, 0, true); B.gunPit(-13, 30, 0);
  };

  // ================================================================ where men stand
  const hit = (w, x, z, pad, y0, y1) => { const bl = w.solidGrid.get(((z / 16) | 0) * CN + ((x / 16) | 0)), S = w.solids; if (!bl) return false; for (const o of bl) { if (S[o + 7] <= y0 || S[o + 6] >= y1) continue; const dx = x - S[o], dz = z - S[o + 1], c = S[o + 4], s = S[o + 5]; if (Math.abs(dx * c + dz * s) <= S[o + 2] + pad && Math.abs(-dx * s + dz * c) <= S[o + 3] + pad) return true; } return false; };
  const stand = (w, x, z, pad) => { const h = w.heightAt(x, z); return w.waterAt(x, z) < h - 0.05 && w.slopeAt(x, z) < 0.5 && Math.abs(w.floorAt(x, z, h + 1) - h) < 0.05 && !hit(w, x, z, pad, h + 0.2, h + 30); };
  const loc = (s, lx, lz) => { const c = Math.cos(s.rot), n = Math.sin(s.rot); return [s.x + lx * c - lz * n, s.z + lx * n + lz * c]; };
  function ring(w, s, radii, per, gap) {
    const out = []; for (const q of radii) for (let k = 0; k < per; k++) { const a = (k + q * 0.37) / per * 6.2832, [x, z] = loc(s, Math.cos(a) * q, Math.sin(a) * q); if (stand(w, x, z, 0.55) && out.every(p => Math.hypot(p.x - x, p.z - z) >= gap)) out.push({ x, z, yaw: Math.atan2(x - s.x, -(z - s.z)) }); }
    return out;
  }
  // The strongbox stands under a roof at the base if there is a clear spot under one, else on the pit floor: the clear spot
  // nearest the middle of the plot that a man can walk to.
  function boxSpot(w, s) {
    let b = null, bs = 1e9; const nav = new G.Nav(w), far = loc(s, 0, 38);
    for (let lz = -26; lz <= 26; lz += 1) for (let lx = -26; lx <= 26; lx += 1) {
      const [x, z] = loc(s, lx, lz), g = w.heightAt(x, z), y = w.floorAt(x, z, g + 0.6); if (y - g > 0.5 || hit(w, x, z, 0.6, y + 0.15, y + 1.7)) continue;
      const roof = s.kind === 'quarry' ? g < s.y - 6 : hit(w, x, z, 0, y + 2, y + 5), sc = (roof ? 0 : 100) + Math.hypot(lx, lz) * 0.1; if (sc < bs) { let p = null; try { p = nav.find(far[0], far[1], x, z); } catch (e) { p = null; } if (p && p.length && Math.hypot(p[p.length - 1][0] - x, p[p.length - 1][1] - z) < 1.6) { bs = sc; b = { x, y, z }; } }
    }
    return b || { x: s.x, y: w.floorAt(s.x, s.z, s.y + 1), z: s.z };
  }
  const men = (base, cap) => Math.min(cap, F.siteMen(base, F.fill.p, F.fill.diff));
  function add(x, z, o, side) {
    const e = X.dress(F.foes.addMan(x, z, Object.assign({ role: 'guard', state: 'post', base: 'post', hold: -7 }, o)), side); if (!e) return null;
    const l = R.cur.lvl - 1; e.hp = Math.round(e.hp * (1 + 0.1 * l)); e.skill = (e.skill || 1) + 0.07 * l; e.cl = 1; if (o.yaw !== undefined) { e.yaw = o.yaw; e.home = { x, z, yaw: o.yaw }; }
    R.men.push(e); return e;
  }
  const place0 = F.placeFoes;
  F.placeFoes = function () {
    if (!R.on) return place0();
    // nobody on Haldrey while the squad is away: their crews are put ashore, so no truck or boat runs without its men
    const w = F.world, L = R.L, side = R.KINDS[R.cur.kind].side; R.men = []; X.men = w.spots.foes.map(() => []); X.crew = []; X.places = []; X.leanMen = null; X.pk = {}; X.relief = null; X.reliefAt = null; X.sirenOn = null; F.rides.men = [[], []];
    for (const s of L.S) {
      const P = s.posts0 || (s.posts0 = s.type === 'raidbase' ? ring(w, s, [9, 18, 27, 34, 14, 23], 9, 5) : s.type === 'camp' ? ring(w, s, [5, 11, 16], 7, 4) : s.type === 'checkpoint' ? ring(w, s, [6, 11, 14], 7, 4) : s.type === 'tower' ? ring(w, s, [6, 9], 5, 4) : []); if (!P.length) continue;
      const n = s.type === 'raidbase' ? men(7 + R.cur.lvl * 2, 30) : s.type === 'camp' ? men(3 + (R.cur.lvl >> 1), 9) : men(s.type === 'tower' ? 1 : 3, 6);
      for (let g = 0; g < n; g++) { const q = P[(g * 5 + ((g / P.length) | 0)) % P.length], k = Math.floor(g / P.length) * 1.5; add(q.x + k, q.z, { site: s, yaw: q.yaw, role: s.type === 'raidbase' && g % 9 === 8 ? 'heavy' : 'guard' }, side); }
      for (const t of s.tw || (s.type === 'tower' ? [[0, 0]] : [])) { const [x, z] = loc(s, t[0], t[1]), up = s.type === 'tower' ? 5.2 : 4.6; add(x, z, { site: s, elev: true, role: 'sentry', yHint: s.y + up + 0.6, yaw: Math.atan2(R.L.beach[0] - x, -(R.L.beach[1] - z)) }, side); }
    }
    if (auth()) {                                                                    // (their own kills count for XP here too)
      const foes = F.foes, hit0 = foes.hit.bind(foes);
      foes.hit = function (e, dmg, head, p, hy, silent, by) { const was = e.alive, q = hit0(e, dmg, head, p, hy, silent, by); if (was && !e.alive && p && p.id !== undefined && !by) F.perks.killed(e, p, silent); return q; };
    }
  };

  // ================================================================ out, and home again
  let home = null, chain = Promise.resolve(), goNow = false, ready = null, waiting = [], over = false;
  const CARF = ['x', 'y', 'z', 'yaw', 'hp', 'eng', 'fuel', 'nflat', 'pull', 'took', 'lostW', 'glassOff', 'dented', 'lampOut', 'doorOut', 'leak', 'grime', 'rust'];
  const carKeep = c => { const o = { flats: (c.flats || []).slice(), holes: (c.holes || []).slice() }; for (const k of CARF) o[k] = c[k]; return o; };
  function idle(c) { c.ai = null; c.crew.length = 0; c.occ.fill(-1); c.driver = null; c.v = 0; c.towBy = -1; }
  // One thing at a time, in order. If the island cannot be made on anyone's computer the whole squad goes home, nothing lost.
  function safeCall(f) { chain = chain.then(f).catch(async err => { console.error(err); await bail('The raid could not be made: ' + (err && err.message ? err.message : err)); }).catch(err => { console.error(err); play(); }); return chain; }
  async function bail(why) {
    const m = { ok: 0, quit: 1, gen: F.fill.gen + 2, n: F.isl.rz.n + 1 }; if (auth()) N.send('rdE', m); else N.send('rdy', 'x');
    if (R.on && auth()) await back(m); else if (!R.on) { if (auth()) { F.isl.rz.n = m.n; F.refill(F.mkFill(F.fill.p, F.fill.diff, m.gen)); } play(); } toast(why, 8);
  }
  // Host: why the squad cannot go, or ''. (f-world.js has checked that everyone is in the same safehouse and nobody is near.)
  R.block = () => (F.godly ? 'Raids work in a normal game or in dev mode at half power, not at full power.' : R.on ? 'The squad is on a raid already.' : '');
  R.depart = function (which) {
    const k = clamp(which - R.WHICH, 0, 2), here = F.squad.filter(e => e.here), p = clamp(here.length, 1, 4), c = R.car();
    F.saveIsland();
    const m = { rz: F.isl.rz, k, lvl: R.levelOf(here.map(e => (e.local ? R.score() : e.gs || 0))), car: c ? c.id : -1, fill: F.mkFill(p, F.cfg.diff, F.fill.gen + 1), absH: F.absH };
    ready = new Set(); N.send('rdG', m); safeCall(() => go(m));
  };
  function screen(text) { F.state = 'loading'; H.toggleMap(false); H.toggleRest(false); H.closeMenu(); if (F.ui && F.ui.close) F.ui.close(); H.screen('loading'); $('loadroom').textContent = ''; H.loading(0.05, text); }
  const $ = id => document.getElementById(id);
  function sum(w) { let s = 7; for (let z = 0; z < NI; z += 3) for (let x = 0; x < NI; x += 3) s = (s * 31 + Math.round(w.H[(I0 + z) * V + I0 + x] * 20)) | 0; for (let o = mark.sol; o < w.solids.length; o++) s = (s * 33 + Math.round(w.solids[o] * 50)) | 0; return s; }

  async function go(m) {
    const w = F.world, me = F.me, P = R.plan(m.rz, m.k); P.lvl = m.lvl; P.car = m.car; F.vote = null;
    if (F.jobs && F.jobs.mine && F.jobs.mine()) F.jobs.act('j-put'); if (F.leaveSeat) F.leaveSeat(true);
    screen('Crossing to ' + P.name + '...'); await pause();
    const at = Math.max(0, F.safeAt(me.x, me.z));
    home = { at, absH: m.absH, seen: F.seen.slice(), known: F.known.slice(), places: w.spots.places, bounds: w.spots.bounds, cars: F.veh.list.map(carKeep), zoom: F.mapZoom };
    for (const c of F.veh.list) idle(c);
    let L = null; try {
      saveLand(w); L = shape(w, P); H.loading(0.3, 'Crossing to ' + P.name + '...'); await pause();
      build(w, L.S, P.seed); flood(w); L.box = boxSpot(w, L.S[0]); settle(w); R.L = L; R.cur = P; R.on = true; H.loading(0.5); await pause();
    } catch (err) { if (mark) unbuild(w); if (keep) { putLand(w); settle(w); } R.on = false; F.veh.list.forEach((c, i) => Object.assign(c, home.cars[i])); F.fac.crews(); F.rides.crews(); home = null; throw err; }
    const K = R.KINDS[P.kind], S = L.S, NM = { checkpoint: 'Checkpoint', camp: 'Camp', tower: 'Watchtower' };
    w.spots.places = S.filter(s => s.type === 'raidbase' || NM[s.type]).map(s => ({ name: s.type === 'raidbase' ? K.name : NM[s.type], kind: 'm', x: s.x, z: s.z, r: 0, raid: 1 })); w.spots.places.push({ name: 'Landing beach', kind: 'm', x: L.beach[0], z: L.beach[1], r: 0, raid: 1 });
    F.known = w.spots.places.map(() => true); w.spots.bounds = { x0: A0, z0: A0, x1: A1, z1: A1 }; F.chunks.only = [A0 - 600, A0 - 600, A1 + 200, A1 + 200];
    F.seen.fill(0); F.loadSeen([], []); for (let z = 0; z < A1; z += 32) for (let x = 0; x < A1; x += 32) F.seen[((z / 32) | 0) * 256 + ((x / 32) | 0)] = 1; F.mapDirty(); F.mapZoom = 4;
    F.absH = F.absHWant = (Math.floor(m.absH / 24) + P.days) * 24 + P.hour;
    F.refill(m.fill); X.crews(); F.rides.crews();
    // the squad's vehicle, put down on the beach beside them
    const c = P.car >= 0 ? F.veh.list[P.car] : null; if (c) { const sx = Math.cos(L.yaw), sz = Math.sin(L.yaw), q = F.veh.spot(c.def, L.beach[0] + sx * 7, L.beach[1] + sz * 7, L.yaw) || [L.beach[0] + sx * 7, L.beach[1] + sz * 7, L.yaw]; c.x = q[0]; c.z = q[1]; c.yaw = q[2]; c.y = w.floorAt(c.x, c.z, w.heightAt(c.x, c.z) + 0.4); }
    F.veh.sync(); for (const V1 of F.veh.list) { V1.buf.length = 0; V1.rawM = null; }
    R.ph = 0; R.t = 0; R.wave = 0; R.hold = 0; R.quit = false; R.took = null; over = false; R.boat = 0;
    fit(); F.placeAt(0); await F.ground(F.ctl.x, F.ctl.z, 0.55, 'Coming in to the beach...');
    H.loading(1, N.mode === 'off' ? 'Ready' : 'Waiting for the others...');
    if (auth()) {
      const mine = sum(w), t0 = performance.now(), need = () => F.squad.filter(e => e.here && !e.local && !ready.has(e.id)); R.mine = mine;
      while (N.isHost() && need().length && performance.now() - t0 < 60000) await new Promise(r => setTimeout(r, 100));
      N.send('rdS', 1);
    } else { goNow = false; N.send('rdy', sum(w)); const t0 = performance.now(); while (!goNow && performance.now() - t0 < 90000) await new Promise(r => setTimeout(r, 50)); }
    play(); H.fade(P.name); toast(P.name + '. ' + K.what[0].toUpperCase() + K.what.slice(1) + ' stands at the end of the track. Take the strongbox and bring it back to this beach.', 9);
    line('Raid on ' + P.name + ', strength ' + P.lvl + ' of 5.' + (c ? ' The ' + F.carName(c) + ' came with you.' : ' No vehicle was parked by the safehouse, so you go on foot.'));
  }
  N.on('rdG', m => { if (N.mode === 'guest' && F.live() && m && m.fill) safeCall(() => go(m)); });
  N.on('rdS', () => { goNow = true; });
  N.on('rdy', (v, from) => {
    if (!N.isHost() || !ready) return; ready.add(from); if (v === 'x') { const end = () => { if (F.state === 'loading') setTimeout(end, 300); else { R.quit = true; finish(false); } }; end(); return; }
    const say = () => { if (R.mine === undefined) { setTimeout(say, 200); return; } if (v !== R.mine) F.say(F.nameOf(from) + '’s computer made a slightly different island. Things may not line up for them.', 2); }; say();
  });
  const play = () => { for (const e of F.squad) if (!e.local && e.buf) e.buf.length = 0; F.state = 'play'; H.screen(null); H.roster(); F.relock(); };
  // mended and restocked, as after a rest
  function fit() { const me = F.me; me.hp = 100; me.downed = me.out = me.dead = false; me.bleed = 0; F.bandages = F.beltMax(); F.nades = F.nadeMax(); for (const s of F.ars.slots) if (!s.def.rare) { s.mag = s.def.mag; s.reserve = s.def.mag * s.def.mags; } }

  // What is in the strongbox, worked out on every machine for its own player: upgrade kits for your vehicles, a paint you
  // do not have, and now and then the gun this kind of base is known for (at the latest the third time you win one).
  function prize(P) {
    const C = F.chr, gun = G.WEAPONS.find(d => d.raid === P.kind), won = ++C.rw[P.kind]; let kits = 4 + 2 * P.lvl; const got = [];
    const L = G.PAINTS.map((p, i) => i).filter(i => !(C.pnt & (1 << i)));
    if (L.length) { const i = L[(Math.random() * L.length) | 0]; C.pnt |= 1 << i; got.push('the paint ' + G.PAINTS[i][0]); } else kits += 2;
    if (gun && !C.guns[gun.id] && (won >= 3 || Math.random() < 0.35)) { C.guns[gun.id] = 1; got.push('the ' + gun.name + ' (in your LOADOUTS)'); }
    C.uk = Math.min(999, C.uk + kits); F.saveChr();
    const t = 'In the strongbox: ' + kits + ' upgrade kits' + (got.length > 1 ? ', ' + got[0] : '') + (got.length ? ' and ' + got[got.length - 1] : '') + '.';
    toast(t + ' Spend kits on your own vehicles at a safehouse: open the box, then MY VEHICLES.', 10); line(t);
  }
  // Host: it is over. ok = with the prize.
  function finish(ok) { if (over) return; over = true; const m = { ok: ok ? 1 : 0, quit: R.quit ? 1 : 0, gen: F.fill.gen + 1, n: F.isl.rz.n + 1 }; N.send('rdE', m); safeCall(() => back(m)); }
  R.wiped = () => finish(false);
  async function back(m) {
    if (!R.on) { play(); return; } const w = F.world, P = R.cur; if (F.leaveSeat) F.leaveSeat(true);
    screen(m.ok ? 'The boat takes you home...' : m.quit ? 'Home, empty-handed...' : 'Someone pulls you out of the surf...'); await pause();
    unbuild(w); putLand(w); settle(w); F.chunks.only = null; w.spots.places = home.places; w.spots.bounds = home.bounds; F.seen.set(home.seen); F.known = home.known; F.mapZoom = home.zoom; F.mapDirty();
    F.veh.list.forEach((c, i) => { idle(c); Object.assign(c, home.cars[i], { v: 0, pitch: 0, roll: 0, down: 0, tip: 0, sink: undefined, rawM: null }); c.buf.length = 0; if (c.burnt && i === P.car) { c.burnt = false; c.saidBlown = false; } if (i === P.car) c.fire = 0; }); F.veh.sync();
    R.on = false; R.men = []; F.absH = F.absHWant = home.absH; F.isl.rz.n = m.n;
    // whatever was put down on the island is waiting on the safehouse step
    const S = w.spots.safehouses[home.at], q = S.spawns[0] || S; for (const b of F.isl.bags) if (b.x < A1 + 200 && b.z < A1 + 200) { b.x = q.x; b.z = q.z; b.y = w.floorAt(q.x, q.z, w.heightAt(q.x, q.z) + 1); b.stock = -1; }
    F.refill(F.mkFill(F.fill.p, F.fill.diff, m.gen, N.mode === 'guest' ? F.fill : null)); if (F.initWild) F.initWild();
    fit(); F.placeAt(home.at); await F.ground(F.ctl.x, F.ctl.z, 0.4, 'Back to Haldrey...'); play();
    home = null; if (auth()) { F.islChanged(); F.saveIsland(); }          // (home cleared first: nothing is saved while it is set)
    if (m.ok) prize(P); else toast(m.quit ? 'You left without the strongbox. There are three new raids on the board.' : 'The squad went down and the prize is lost. You wake at the ' + S.name + ' with everything you took along.', 8);
    line(m.ok ? 'The raid on ' + P.name + ' is done. The board has three new ones.' : 'The raid on ' + P.name + ' failed. The board has three new ones.');
    const L = waiting; waiting = []; for (const [a, b] of L) F.onMe(a, b); if (auth()) F.resize();
  }
  N.on('rdE', m => { if (N.mode === 'guest' && m) { goNow = true; safeCall(() => back(m)); } });

  // Host: somebody joining while the squad is away waits until it is back.
  R.hold0 = function (m, from) { if (!R.on && !(ready && F.state === 'loading')) return false; waiting.push([m, from]); N.sendTo(from, 'rdW', 1); return true; };
  N.on('rdW', () => { F.raidWait = true; H.loading(1, 'The squad is away on a raid. You join them when they are back.'); });

  // ================================================================ Haldrey stands still
  for (const k of ['facTick', 'wildTick']) { const f = F[k]; F[k] = function (dt) { if (!R.on) return f.apply(this, arguments); if (k === 'facTick') X.gunTick(); }; }
  { const f = F.roads.tick; F.roads.tick = function () { if (!R.on) return f.apply(this, arguments); }; }
  { const f = F.jobTick; F.jobTick = function (dt) { if (R.on) tick(dt); else { gsTick(dt); f(dt); } }; }
  { const f = F.resize; F.resize = function () { return R.on ? false : f(); }; }
  { const f = F.saveIsland; F.saveIsland = function () { return R.on || home ? false : f(); }; }
  { const f = F.losePack; F.losePack = function () { if (!R.on) f(); }; }
  { const f = F.placeAt; F.placeAt = function (at) {
    if (!R.on) return f(at); const c = F.ctl, L = R.L, i = F.me.id % 4, sx = Math.cos(L.yaw), sz = Math.sin(L.yaw), o = (i - 1.5) * 1.6 - 2;
    c.x = L.beach[0] + sx * o; c.z = L.beach[1] + sz * o; c.y = F.world.floorAt(c.x, c.z, F.world.heightAt(c.x, c.z) + 1); c.vx = c.vy = c.vz = 0; c.yaw = L.yaw; c.pitch = 0; c.stance = 0; c.eye = 1.7; c.onGround = true; c.mantle = null; c.onLadder = -1; return { name: 'landing beach' };
  }; }
  let gsT = 0, gsWas = -1; function gsTick(dt) { if (N.mode !== 'guest' || (gsT -= dt) > 0) return; gsT = 5; const s = R.score(); if (s !== gsWas) { gsWas = s; N.send('rgs', s); } }

  // ================================================================ the raid itself
  // ph 0: get in and take the strongbox. 1: get it back to the beach. 2: the boat is called, hold until it is in.
  // 3: it is in, everyone aboard.
  const CALL = 75, REACH = 17;
  const d2 = (e, q) => Math.hypot(e.x - q[0], e.z - q[1]);
  function phase(ph, t, by) { R.ph = ph; R.t = t; news(ph, by); N.send('rdP', [ph, t, by, R.quit ? 1 : 0]); }
  N.on('rdP', m => { if (N.mode !== 'guest' || !R.on || !Array.isArray(m)) return; R.ph = m[0] | 0; R.t = +m[1] || 0; R.quit = !!m[3]; news(R.ph, m[2]); });
  function news(ph, by) {
    if (ph === 1) { toast((by === N.me ? 'You have' : F.nameOf(by) + ' has') + ' the strongbox, and the whole island knows it. Back to the beach!', 7); line(F.nameOf(by) + ' took the strongbox.'); sirenT = F.clock + 40; }
    if (ph === 2) { toast(R.quit ? 'The boat is coming. You leave without the strongbox.' : 'The boat is on its way. Hold the beach until it is in!', 6); if (G.Audio.ok) G.Audio.radio(); }
    if (ph === 3) { toast('The boat is in. Everyone aboard!', 6); if (G.Audio.ok) G.Audio.radio(); }
  }
  let sirenT = 0, aboardT = 0;
  function ask(what) { if (auth()) did(what, N.me); else N.send('rdA', what); }
  N.on('rdA', (what, from) => { if (N.isHost() && F.byId(from)) did(String(what), from); });
  function did(what, from) {
    if (!R.on || over) return; const e = F.byId(from), L = R.L; if (!e || e.downed || e.out) return;
    if (what === 'box' && R.ph === 0 && d2(e, [L.box.x, L.box.z]) < 6) {
      phase(1, 0, from); F.perks.give(60, 'Strongbox taken', from);
      for (const m of R.men) if (m.alive && !m.elev && Math.hypot(m.x - L.box.x, m.z - L.box.z) < 260 && m.state !== 'combat') { m.state = 'search'; m.searchT = 0; m.wait = 0; m.keep = 0; m.lk = { x: L.box.x, z: L.box.z }; m.aw = Math.max(m.aw || 0, 0.75); }
    } else if (what === 'call' && R.ph < 2 && d2(e, L.beach) < REACH + 14) { R.quit = R.ph === 0; R.wave = 0; phase(2, R.quit ? 25 : CALL, from); }
  }
  // A wave of men coming down on the beach: the same men, in the same order, on every machine.
  function wave(m) { const [x, z, n] = m, L = R.L, side = R.KINDS[R.cur.kind].side; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, e = add(x + Math.cos(a) * 3, z + Math.sin(a) * 3, { site: null, role: i === 3 ? 'heavy' : 'patrol', state: 'raid' }, side); if (!e) continue; e.goal = { x: L.beach[0] + Math.cos(a) * 9, z: L.beach[1] + Math.sin(a) * 9 }; e.home = { x: e.goal.x, z: e.goal.z, yaw: 0 }; e.keep = 0; e.aw = 0.35; e.wave = 1; } }
  N.on('rdM', m => { if (N.mode === 'guest' && R.on && Array.isArray(m)) wave([+m[0], +m[1], clamp(m[2] | 0, 1, 8)]); });
  function sendWave() {
    const w = F.world, L = R.L, up = Math.atan2(L.beach[1] - CZ, L.beach[0] - CX) + Math.PI;
    for (let t = 0; t < 40; t++) { const a = up + (Math.random() - 0.5) * 2, d = 115 + Math.random() * 45, x = L.beach[0] + Math.cos(a) * d, z = L.beach[1] + Math.sin(a) * d; if (!stand(w, x, z, 0.8) || F.squad.some(e => e.here && Math.hypot(e.x - x, e.z - z) < 60)) continue; const m = [Math.round(x), Math.round(z), Math.min(7, 2 + (R.cur.lvl >> 1) + F.fill.p)]; wave(m); N.send('rdM', m); return; }
  }
  const lvlWord = l => ['light', 'steady', 'strong', 'heavy', 'very heavy'][l - 1];
  let slowT = 0;
  function tick(dt) {
    const L = R.L, me = F.me; if (!L || over) return;
    if (R.ph >= 2) R.t = Math.max(0, R.t - dt); R.boat += ((R.ph === 3 ? 1 : R.ph === 2 ? 1 - Math.min(1, R.t / 25) : 0) - R.boat) * Math.min(1, dt * 2);
    const A = G.Audio; if (A.ok && A.loop) { if (F.clock < sirenT) A.loop('fsiren', 'siren', L.base[0], L.S[0].y + 8, L.base[1], 0.9, 1, false); if (R.ph >= 2) { const b = boatAt(); A.loop('rdboat', 'eng_truck', b[0], 1, b[1], 0.5, 0.8, false); } }
    if (!auth() || (slowT -= dt) > 0) return; slowT = 0.25;
    const up = F.squad.filter(e => e.here && !e.downed && !e.out);
    // the men sent after you make for the beach at a run until they see somebody
    if (R.ph >= 2) for (const e of R.men) if (e.wave && e.alive && (e.state === 'raid' || e.state === 'post' || e.state === 'return' || e.state === 'suspect' || e.state === 'search') && d2(e, L.beach) > 22) { if (e.state !== 'search') { e.wait = 0; e.path = null; } e.state = 'search'; e.searchT = 0; e.lk = { x: e.goal.x, z: e.goal.z }; e.aw = Math.max(e.aw, 0.6); }
    if (R.ph === 2) { if (!R.quit && R.wave < 3 && R.t < CALL - 2 - R.wave * 24) { R.wave++; sendWave(); } if (R.t <= 0) phase(3, 0, 0); }
    if (R.ph === 3) { aboardT = up.length && up.every(e => d2(e, L.beach) < REACH + 5) ? aboardT + 0.25 : 0; if (aboardT > 2.5) { aboardT = 0; F.perks.give(R.quit ? 0 : 120 + 40 * R.cur.lvl, 'Raid done', -1); finish(!R.quit); } }
  }
  // what F does on the island
  let holdT = 0;
  function holdF(dt, held, secs, what) { if (!held) { holdT = 0; return; } if (holdT < 0) return; holdT += dt; F.progress = Math.min(1, holdT / secs); F.handsBusy = true; if (holdT >= secs) { holdT = -1; ask(what); } }
  const int0 = F.jobInteract;
  F.jobInteract = function (dt, f, held) {
    if (!R.on) return int0(dt, f, held); const me = F.me, L = R.L; F.handsBusy = false;
    if (R.ph === 0 && Math.hypot(me.x - L.box.x, me.z - L.box.z) < 2.1 && Math.abs(me.y - L.box.y) < 1.8) { F.prompt = 'Hold <b>F</b> to break the strongbox loose (it sets off the alarm)'; holdF(dt, held, 6, 'box'); return true; }
    if (R.ph < 2 && d2(me, L.flag) < 2.6) { F.prompt = R.ph ? 'Hold <b>F</b> to call the boat in' : 'Hold <b>F</b> to call the boat and leave without the strongbox'; holdF(dt, held, R.ph ? 1.5 : 4, 'call'); return true; }
    holdT = 0; return false;
  };
  // the tracker and the marks (f-hud-more.js asks for these instead of the story and the jobs)
  R.rows = function (marks) {
    const L = R.L, me = F.me, c = '#e0a050', left = Math.ceil, aim = R.ph === 0 ? [L.box.x, L.box.z] : L.beach; if (!L) return [];
    marks.push({ x: aim[0], z: aim[1], k: 'pin', c, n: R.ph === 0 ? 'STRONGBOX' : 'BEACH' }); if (R.ph === 0) marks.push({ x: L.beach[0], z: L.beach[1], k: 'ring', c: '#a8c890', n: 'BEACH' });
    for (const p of F.pings) marks.push({ x: p.x, z: p.z, k: 'ping', c, n: 'PING  ' + F.nameOf(p.pid).toUpperCase() });
    for (const e of F.squad) if (e.here && !e.local && !e.out) marks.push({ x: e.x, z: e.z, k: 'mate', c: e.downed ? '#e05040' : '#a8c890', n: e.name.toUpperCase() + (e.downed ? '  DOWN' : ''), e });
    const T = ['Take the strongbox', 'Back to the beach', R.quit ? 'Wait for the boat' : 'Hold the beach', 'Everyone aboard'][R.ph];
    const h = ['Get into the ' + R.KINDS[R.cur.kind].name.toLowerCase() + ' and break the box loose. Resistance: ' + lvlWord(R.cur.lvl) + '.', 'Call the boat at the flag on the beach.', 'The boat is ' + left(R.t) + ' seconds away.', 'Everyone still standing by the boat, and it leaves.'][R.ph];
    return [{ c: 'k-nx', tag: 'RAID', t: T, h, d: d2(me, aim) }];
  };

  // the map shows the raid's own goal, not the story's and the jobs'
  { const f = F.jobMap; F.jobMap = function (g, MX, MZ, label) { if (!R.on) return f(g, MX, MZ, label); label(MX(R.L.box.x), MZ(R.L.box.z) + 16, R.ph ? 'STRONGBOX TAKEN' : 'STRONGBOX', '#e0a050'); }; }

  // ---------------------------------------------------------------- what is drawn: the strongbox, the flag, the boat
  const mk = fn => { const m = new G.Parts(); fn(m); return m; }, GR = [96, 102, 98], DK = [62, 66, 64], YE = [176, 138, 52];
  const BOX = mk(m => { m.box(0, 0.3, 0, 0.5, 0.3, 0.34, [74, 84, 72]); m.box(0, 0.62, 0, 0.52, 0.03, 0.36, DK); for (const x of [-0.36, 0.36]) m.box(x, 0.3, 0, 0.04, 0.32, 0.36, DK); m.box(0, 0.36, 0.35, 0.09, 0.1, 0.02, YE); });
  const FLAG = mk(m => { m.box(0, 1.3, 0, 0.03, 1.3, 0.03, DK); m.box(0.36, 2.3, 0, 0.34, 0.2, 0.012, [214, 104, 40]); m.box(0, 0.16, 0.3, 0.22, 0.16, 0.14, [70, 84, 66]); });
  // an old landing craft: a flat floor, high sides, the ramp at the front (down), a wheelhouse at the back
  const CRAFT = mk(m => { m.box(0, 0.1, 0, 2.1, 0.5, 5.2, DK); for (const x of [-2.05, 2.05]) m.box(x, 1.1, 0, 0.08, 0.7, 5.2, GR); m.box(0, 0.35, -6.2, 1.9, 0.06, 1.2, GR); m.box(0, 1.5, 4.2, 1.1, 1.0, 0.8, GR); m.box(0, 2.6, 4.2, 1.25, 0.08, 0.95, DK); m.box(0, 1.95, 3.39, 0.8, 0.25, 0.02, [150, 176, 184]); m.box(0, 3.3, 4.6, 0.03, 0.7, 0.03, DK); for (const z of [-3, 0, 3]) m.box(2.16, 0.9, z, 0.06, 0.24, 0.24, [40, 40, 42]); });
  const boatAt = () => { const L = R.L, k = sm(0, 1, R.boat); return [lerp(L.sea[0], L.wash[0], k), lerp(L.sea[1], L.wash[1], k)]; };
  const wj0 = F.writeJobs;
  F.writeJobs = function (mb, cam) {
    if (!R.on) return wj0(mb, cam); const L = R.L, w = F.world, c = Math.cos(L.yaw), s = Math.sin(L.yaw), r = [c, 0, s], u = [0, 1, 0], f = [-s, 0, c];
    if (R.ph === 0 && Math.abs(L.box.x - cam.x) < 90 && Math.abs(L.box.z - cam.z) < 90) BOX.emit(mb, L.box.x, L.box.y, L.box.z, [1, 0, 0], u, [0, 0, -1]);
    FLAG.emit(mb, L.flag[0], w.heightAt(L.flag[0], L.flag[1]), L.flag[1], r, u, f);
    const b = boatAt(), t = F.clock; CRAFT.emit(mb, b[0], Math.max(G.tide - 0.35 + Math.sin(t * 0.9) * 0.05, w.heightAt(b[0], b[1]) - 0.1), b[1], r, u, f);
  };
  R.test = { shape, sum, over: () => over, finish, phase, sendWave };
})(window.G);
