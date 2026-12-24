'use strict';
// Greyline, Forgotten - Haldrey, the whole island. A solid oval about 6 km across with Skarn Bay cut into its east
// side, Gannet Head reaching out below the bay, Morrow Isle off the west coast, Fort Rock in the bay and a scatter of
// sea rocks. North is -z, east is +x. Everything comes from one fixed seed and the numbers in this file, so every
// player's computer makes the same land (world.checksum says whether it did).
(function (G) {
  const { sm, lerp, clamp } = G;
  // rev goes up whenever anything that changes the land changes (here or in the generator), so two players on
  // different versions never think they share a map.
  G.HALDREY = { seed: 'HALDREY-ISLAND-3', rev: 9 };

  const CX = 4296, CZ = 4096;                                     // the middle of the main island, in metres
  const HUT = { x: -8.5, z: -11, yaw: 0, w: 7, d: 5.2 };          // the jetty's safehouse, in the jetty's own frame (+z = out to sea)
  const SHINGLE = [0.60, 0.59, 0.55];
  // This map's own versions of the stock biomes: no oaks in the forest, grey shingle for sand, colder greens.
  const BIOMES = {
    forest: {
      name: 'Pine and Birch Forest', landmark: ['pine', 2.6],
      pal: { g1: [0.22, 0.31, 0.21], g2: [0.30, 0.35, 0.23], lush: [0.20, 0.33, 0.21], lushK: 0.6, dirt: [0.31, 0.27, 0.20], dirtK: 0.6, rock: [0.36, 0.36, 0.36], r0: 0.65, r1: 1.05 },
      veg: [
        { t: 'pine', d: 9, sc: [0.8, 1.7], cl: [1 / 260, -0.35, 0.05], tree: 1 },
        { t: 'birch', d: 5, sc: [0.8, 1.4], cl: [1 / 170, -0.1, 0.4], tree: 1 },
        { t: 'bush', d: 4, sc: [0.6, 1.3], tint: [0.82, 0.92, 0.85] },
        { t: 'fern', d: 5, sc: [0.7, 1.3] },
        { t: 'log', d: 0.6, sc: [0.7, 1.3] },
        { t: 'deadTree', d: 0.12, sc: [0.8, 1.2] },
        { t: 'rock', d: 0.6, sc: [0.6, 1.6], sMax: 1.4 },
        { t: 'boulder', d: 0.16, sc: [0.6, 1.4], sMax: 1.2 }
      ],
      grass: { d: 0.17, h: 0.45, c: [0.29, 0.39, 0.24] }
    },
    coast: {
      name: 'The Shore',
      pal: { g1: [0.40, 0.45, 0.31], g2: [0.46, 0.46, 0.33], lush: [0.33, 0.40, 0.27], lushK: 0.8, dirt: [0.47, 0.44, 0.36], dirtK: 0.5, rock: [0.42, 0.42, 0.42], r0: 0.6, r1: 1.0 },
      post(o, h, sl, n) { const t = 1 - sm(1.8, 4.2, h + n * 0.6); o[0] += (SHINGLE[0] - o[0]) * t; o[1] += (SHINGLE[1] - o[1]) * t; o[2] += (SHINGLE[2] - o[2]) * t; },
      grass: { d: 0.30, h: 0.55, c: [0.44, 0.49, 0.33], hMin: 2.2 }
    }
  };

  // ---------------------------------------------------------------- the shape of the land
  // How far inside an oval a point is, measured along the line out from its middle (negative outside).
  const ell = (x, z, ex, ez, a, b) => { const dx = x - ex, dz = z - ez, l = Math.hypot(dx, dz), k = Math.sqrt(dx * dx / (a * a) + dz * dz / (b * b)); return k < 1e-6 ? Math.min(a, b) : l / k - l; };
  // The same for a sausage that is ra wide at one end and rb at the other.
  const cap = (x, z, ax, az, bx, bz, ra, rb) => { const ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1); return lerp(ra, rb, t) - Math.hypot(x - ax - ex * t, z - az - ez * t); };
  // The islands. top = a sea stack: a rock pillar that high. bay = it stands in the bay.
  const ISLES = [
    { n: 'morrow', x: CX - 3540, z: CZ + 250, a: 300, b: 440, w: 25 },
    { n: 'fortrock', x: CX + 2050, z: CZ - 10, a: 96, b: 84, w: 8, bay: 1 },
    { n: 'stack1', x: CX + 2500, z: CZ - 1880, a: 60, b: 48, w: 5, top: 31 },
    { n: 'stack2', x: CX + 2660, z: CZ - 1760, a: 40, b: 36, w: 4, top: 24 },
    { n: 'stack3', x: CX + 2380, z: CZ - 2010, a: 32, b: 28, w: 3, top: 19 },
    { n: 'stackLow', x: CX + 2330, z: CZ - 1770, a: 84, b: 62, w: 6 },
    { n: 'skerryS', x: CX + 700, z: CZ + 2760, a: 62, b: 46, w: 6 },
    { n: 'skerrySW', x: CX - 1500, z: CZ + 2520, a: 52, b: 40, w: 5, top: 14 },
    { n: 'skerryNW', x: CX - 2120, z: CZ - 2060, a: 56, b: 46, w: 5 },
    { n: 'skerryW', x: CX - 3310, z: CZ - 460, a: 42, b: 36, w: 4, top: 12 },
    { n: 'range', x: CX + 2700, z: CZ + 2500, a: 380, b: 300, w: 22 },         // (0.13) Range Island, the army's test range
    { n: 'whaling', x: CX - 400, z: CZ - 3050, a: 330, b: 220, w: 18 }         // (0.15) Whaling Isle (places015.js)
  ];
  const HEAD = [CX + 2250, CZ + 950, CX + 3150, CZ + 740, 430, 240];          // Gannet Head
  // How far a point is from the sea, in metres: more than 0 on land, less in the water. Roughly: the real waterline
  // is wherever the ground ends up below 0.6 m.
  function coastD(x, z, N) {
    let d = ell(x, z, CX, CZ, 2900, 2300) + N.a.fbm(x / 1100 + 7.3, z / 1100 + 2.1, 3) * 170 + N.b.n2(x / 260 + 31.4, z / 260 + 5.2) * 45;
    d = Math.max(d, cap(x, z, HEAD[0], HEAD[1], HEAD[2], HEAD[3], HEAD[4], HEAD[5]) + N.b.n2(x / 300 + 3.1, z / 300 + 9.6) * 45);
    d = Math.min(d, -(cap(x, z, CX + 3300, CZ - 80, CX + 760, CZ + 60, 600, 430) + N.b.n2(x / 340 + 11.8, z / 340 + 17.3) * 55));          // Skarn Bay
    for (const I of ISLES) { const k = ell(x, z, I.x, I.z, I.a, I.b); if (k > -I.w * 2) d = Math.max(d, k + N.b.n2(x / 120 + I.x, z / 120 + 4.4) * I.w); }
    return d;
  }
  // Where the woods are: Arn Wood in the west, the wood above the landing coast, one behind the mine, and odd patches.
  function woods(x, z, N) {
    const f = Math.max(ell(x, z, CX - 1750, CZ + 150, 980, 820), ell(x, z, CX - 600, CZ + 1480, 470, 430), ell(x, z, CX + 950, CZ - 1150, 430, 330)) + N.a.fbm(x / 420 + 40.1, z / 420 + 12.7, 3) * 170;
    return Math.max(sm(-80, 80, f), sm(0.42, 0.60, N.b.n2(x / 600 + 81.5, z / 600 + 44.2)));
  }
  // The country, as the generator reads it: below 0.5 forest, 0.5 to 0.7 moor, above that the shore and then the sea.
  function clim(x, z, w) {
    const d = coastD(x, z, w.N);
    if (d <= 0) return 0.796 + clamp(-d / 300, 0, 1) * 0.204;
    if (d < 150) return lerp(0.796, 0.735, d / 150);
    if (d < 420) return lerp(0.735, 0.665, (d - 150) / 270);
    return lerp(0.665, 0.60 - 0.20 * woods(x, z, w.N), sm(420, 640, d));
  }
  // Hills, hollows and rocks of this map's own, put on once the generator has made its ground.
  function shape(w) {
    const H = w.H, V = G.V, CELL = G.CELL, N = w.N, hal = w.hal0 = {};
    const each = (x0, z0, x1, z1, fn) => { for (let iz = Math.max(0, Math.floor(z0 / CELL)); iz <= Math.min(V - 1, Math.ceil(z1 / CELL)); iz++) for (let ix = Math.max(0, Math.floor(x0 / CELL)); ix <= Math.min(V - 1, Math.ceil(x1 / CELL)); ix++) fn(ix * CELL, iz * CELL, iz * V + ix); };
    // Ward Fell, the highest hill, north-west of the middle
    { const X = CX - 350, Z = CZ - 700; hal.fell = { x: X, z: Z };
      each(X - 1400, Z - 1400, X + 1400, Z + 1400, (x, z, i) => { if (H[i] < 6) return; const r2 = (x - X) * (x - X) + (z - Z) * (z - Z); H[i] += 52 * Math.exp(-r2 / (540 * 540)) * sm(6, 24, H[i]); }); }
    // the valley of the Restricted Area, south-west of the middle
    { const X = CX - 520, Z = CZ + 470;
      each(X - 1300, Z - 1000, X + 1300, Z + 1000, (x, z, i) => { if (H[i] < 22) return; const k = (x - X) * (x - X) / (540 * 540) + (z - Z) * (z - Z) / (400 * 400); H[i] -= 15 * Math.exp(-k) * sm(22, 34, H[i]); }); }
    // Dunmore Moss: low, flat and wet, pocked with old test craters
    { const X = CX - 1750, Z = CZ + 1350;
      each(X - 800, Z - 620, X + 800, Z + 620, (x, z, i) => { if (H[i] < 8) return; const m = sm(0, 220, ell(x, z, X, Z, 720, 540)); H[i] = lerp(H[i], 31 + N.b.n2(x / 90 + 1.1, z / 90 + 7.7) * 1.5 + N.a.n2(x / 300 + 5.5, z / 300 + 2.2) * 3, 0.72 * m); });
      hal.craters = [[-260, -90, 17], [-90, 60, 13], [70, -150, 19], [210, 40, 14], [-380, 150, 12], [330, -220, 16], [120, 210, 13], [-170, -260, 15]].map(q => ({ x: X + q[0], z: Z + q[1], r: q[2] }));
      for (const c of hal.craters) each(c.x - c.r - 6, c.z - c.r - 6, c.x + c.r + 6, c.z + c.r + 6, (x, z, i) => { const r = Math.hypot(x - c.x, z - c.z); if (r < c.r) H[i] -= c.r * 0.24 * (1 - (r / c.r) * (r / c.r)); else if (r < c.r + 5) H[i] += 0.9 * (1 - (r - c.r) / 5); }); }
    // Gannet Head: the land stands up from its shore in a steep bank, highest toward the point
    each(CX + 2450, CZ + 350, CX + 3500, CZ + 1400, (x, z, i) => { if (H[i] < 2.5) return; H[i] += 17 * sm(2.5, 6, H[i]) * sm(CX + 2500, CX + 2850, x); });
    // the sea stacks
    for (const I of ISLES) if (I.top) each(I.x - I.a, I.z - I.b, I.x + I.a, I.z + I.b, (x, z, i) => { const k2 = (x - I.x) * (x - I.x) / (I.a * I.a) + (z - I.z) * (z - I.z) / (I.b * I.b); if (k2 < 1) H[i] = Math.max(H[i], I.top * (1 - k2 * k2) + N.b.n2(x / 14, z / 14) * 1.2); });
    // Port Varnock's quay at the head of the bay: firm ground behind it, deep water in front, open out into the bay
    { const zH = CZ + 60; let x = CX + 250, run = 0;
      for (; x < CX + 1500; x += 4) { run = w.heightAt(x, zH) < 0.6 ? run + 1 : 0; if (run >= 4) break; }
      const f = hal.harbour = { x: x - 12 - 22, z: zH, dx: 1, dz: 0, a: Math.PI / 2 };
      each(f.x - 80, f.z - 360, f.x + 340, f.z + 360, (px, pz, i) => {
        const lz = px - f.x, lx = Math.abs(pz - f.z), wide = 74 + Math.max(0, lz) * 0.8, e = Math.max(sm(wide, wide + 44, lx), sm(285, 335, lz), 1 - sm(-78, -50, lz));
        const tgt = lz < 12 ? Math.max(H[i], 2.0) : lz < 32 ? Math.min(H[i], lerp(2.0, -2.8, (lz - 12) / 20)) : Math.min(H[i], -2.8);
        H[i] = lerp(tgt, H[i], e);
      }); }
    // (0.15) Whaling Isle: a cove cut into its south cliffs, a level yard for the station above a beach that runs down
    // into deep water, so the slipway reaches the sea (places015.js)
    { const X = CX - 400, Z = CZ - 3050 + 130;
      each(X - 120, Z - 120, X + 120, Z + 140, (x, z, i) => {
        const lx = Math.abs(x - X), lz = z - Z, e = (1 - sm(68, 105, lx)) * sm(-95, -55, lz); if (e <= 0) return;
        const tgt = lz < 0 ? 4 : lz < 30 ? lerp(4, 2.5, lz / 30) : lz < 75 ? lerp(2.5, -2.5, (lz - 30) / 45) : lerp(-2.5, -6, Math.min(1, (lz - 75) / 35));
        H[i] = lerp(H[i], tgt, e);
      }); }
    // Morrow Causeway: a bar of sand and shingle from the west coast out to Morrow Isle, half a metre under the sea at
    // high water and dry for a few hours either side of low water (sea.js, G.tideAt)
    { const zc = CZ + 240; let ax = CX - 2400, bx = CX - 3300;
      for (let x = CX - 2400; x > CX - 3300; x -= 4) if (w.heightAt(x, zc) < 0.6) { ax = x + 30; break; }
      for (let x = CX - 3300; x < ax; x += 4) if (w.heightAt(x, zc) < 0.6) { bx = x - 30; break; }
      hal.causeway = { ax, bx, z: zc };
      each(bx - 10, zc - 60, ax + 10, zc + 60, (x, z, i) => {
        const u = clamp((x - bx) / (ax - bx), 0, 1), mid = zc + Math.sin(u * Math.PI) * 26 + N.b.n2(x / 140 + 3.3, 9.1) * 8, lat = Math.abs(z - mid);
        const e = 1 - sm(6, 24, lat); if (e <= 0) return;
        const tgt = -0.42 + N.b.n2(x / 26 + 1.7, z / 26 + 2.9) * 0.12 - lat * 0.012;
        if (H[i] < tgt) H[i] = lerp(H[i], tgt, e);
      }); }
  }

  // ---------------------------------------------------------------- places of this map's own
  const BUILD = G.SITE_BUILD, ST = G._site, C = ST.C, MIL = ST.MIL, STYLE = ST.STYLE, NS = { solid: false };
  const PLANK = { wall: C.plank, trim: C.dark, roof: 'gable', roofCol: C.dark, floor: C.plank };
  const CO = C.concrete, DK = [58, 62, 64], RUST = [122, 70, 48], STONE = [132, 128, 120];
  // A safehouse: a small hut with its door standing open in the middle of its front (+z), a lamp, and firewood.
  BUILD.safehouse = function (B, s) {
    const h = s.hut;
    B.house(0, 0, 0, h.w, h.d, s.stone ? STYLE.moor : PLANK, { kind: 'home', lit: true, doorAt: h.w / 2, open: true }, Math.max(h.w, h.d) / 2 + 1.5);
    B.crates(h.w / 2 + 1.8, 1.2, 3); B.lampPole(-h.w / 2 - 1.3, h.d / 2 + 1.9); B.woodpile(-h.w / 2 - 1.0, -1.0, Math.PI / 2); B.chopping(h.w / 2 + 2.2, -2.2); B.sign(2.4, h.d / 2 + 2.8, 0);
  };
  // Wire nobody gets through: the same mesh as any fence, but it cannot be cut down or driven over.
  function wire(B, x0, z0, x1, z1, h) {
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), yaw = Math.atan2(dz, dx), n = Math.max(1, Math.round(len / 4)), o = { solid: false, yaw };
    for (let i = 0; i <= n; i++) { B.box(x0 + dx * i / n, 0, z0 + dz * i / n, 0.07, h + 0.5, 0.07, C.metal, NS); B.box(x0 + dx * i / n, h + 0.45, z0 + dz * i / n, 0.3, 0.05, 0.05, C.metal, { solid: false, yaw: yaw + 1.57 }); }
    for (let i = 0; i < n; i++) { const mx = x0 + dx * (i + 0.5) / n, mz = z0 + dz * (i + 0.5) / n, hl = len / n / 2;
      B.prop('wire', { hp: 1e9 }, () => { B.box(mx, 0.1, mz, hl, h - 0.1, 0.015, [92, 98, 96], o); B.box(mx, h, mz, hl, 0.05, 0.03, C.metal, o); B.box(mx, h + 0.25, mz, hl, 0.03, 0.2, [70, 72, 70], o); B.box(mx, 0, mz, hl, h + 0.4, 0.08, C.metal, { ghost: 1, yaw }); }); }
  }
  // The Restricted Area: a prison behind a concrete wall and a wire fence, watchtowers at the corners. Nobody gets in
  // (yet): the gate is welded shut. The cell blocks stand well above the wall, so they are seen from all round.
  BUILD.prison = function (B, s) {
    const OX = 92, OZ = 70, WALL = [150, 150, 144], BLK = [140, 138, 130], WIN = [34, 38, 42];
    B.wall(-OX, -OZ, OX, -OZ, 0, 4.8, 0.6, WALL); B.wall(-OX, OZ, OX, OZ, 0, 4.8, 0.6, WALL); B.wall(-OX, -OZ, -OX, OZ, 0, 4.8, 0.6, WALL); B.wall(OX, -OZ, OX, OZ, 0, 4.8, 0.6, WALL);
    for (let x = -OX; x <= OX; x += 4) for (const z of [-OZ, OZ]) B.box(x, 4.8, z, 1.9, 0.5, 0.1, [70, 72, 70], NS);
    for (let z = -OZ; z <= OZ; z += 4) for (const x of [-OX, OX]) B.box(x, 4.8, z, 0.1, 0.5, 1.9, [70, 72, 70], NS);
    B.box(0, 0, OZ + 0.2, 4.2, 4.4, 0.35, DK); B.box(0, 2.1, OZ + 0.58, 4.2, 0.2, 0.03, [150, 60, 50], NS); B.box(0, 4.4, OZ + 0.2, 4.8, 0.7, 0.5, WALL);
    const E = 9; wire(B, -OX - E, -OZ - E, OX + E, -OZ - E, 3.6); wire(B, -OX - E, OZ + E, OX + E, OZ + E, 3.6); wire(B, -OX - E, -OZ - E, -OX - E, OZ + E, 3.6); wire(B, OX + E, -OZ - E, OX + E, OZ + E, 3.6);
    for (const q of [[-OX + 4, -OZ + 4, 0.8], [OX - 4, -OZ + 4, 2.3], [-OX + 4, OZ - 4, -0.8], [OX - 4, OZ - 4, -2.3], [0, -OZ + 4, 1.57]]) B.tower(q[0], q[1], q[2], 7.4, true);
    // three cell blocks, an administration block, the power house with its stack, a water tower
    const block = (x, z, hx, hz, h, floors) => {
      B.box(x, 0, z, hx, h, hz, BLK); B.box(x, h, z, hx + 0.4, 0.5, hz + 0.4, [112, 112, 108]);
      for (let f = 0; f < floors; f++) for (let k = -hz + 2.5; k <= hz - 2.5; k += 3.4) for (const sx of [-1, 1]) B.box(x + sx * (hx + 0.02), 1.5 + f * (h / floors), z + k, 0.02, 0.8, 0.45, WIN, NS);
      for (let f = 0; f < floors; f++) for (let k = -hx + 2.5; k <= hx - 2.5; k += 3.4) for (const sz of [-1, 1]) B.box(x + k, 1.5 + f * (h / floors), z + sz * (hz + 0.02), 0.45, 0.8, 0.02, WIN, NS);
    };
    block(-52, -18, 9, 30, 10.5, 3); block(-20, -18, 9, 30, 10.5, 3); if (G.labsBuild) G.labsBuild(B, s); else block(12, -18, 9, 30, 10.5, 3);
    block(56, -30, 16, 12, 7.4, 2); block(56, 22, 10, 9, 5, 1); B.cyl(66, 0, 32, 1.5, 26, 10, [120, 96, 84]); B.cyl(66, 26, 32, 1.7, 0.6, 10, DK, NS);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(-70 + sx * 2, 0, 40 + sz * 2, 0.14, 11, 0.14, C.metal); B.cyl(-70, 11, 40, 3.2, 3.4, 10, [120, 124, 120], { cone: 0.85 });
    for (let x = -60; x <= 30; x += 30) B.lampPole(x, 28); B.box(-20, 0.02, 40, 44, 0.02, 14, [118, 116, 110], NS);
    // warnings on the wire, and on the road in
    for (let x = -OX; x <= OX; x += 46) { B.sign(x, OZ + E + 1.2, 0, true); B.sign(x, -OZ - E - 1.2, Math.PI, true); }
    for (let z = -OZ + 20; z <= OZ - 20; z += 40) { B.mineSign(OX + E + 1.2, z, Math.PI / 2); B.mineSign(-OX - E - 1.2, z, -Math.PI / 2); }
    B.hedgehog(-5.5, OZ + E + 4, 0.4); B.hedgehog(5.5, OZ + E + 4, 1.2); B.box(0, 0, OZ + E, 4.5, 3.9, 0.12, DK); B.house(13, OZ + E + 5, 3.14, 3.2, 2.8, MIL, { stairs: false, kind: 'guard' });
  };
  // The quarantine station on Morrow Isle: a hospital block with two wings, four isolation huts, the incinerator.
  BUILD.quarantine = function (B, s) {
    const WH = [186, 184, 172], RF = [92, 98, 104], WIN = [36, 40, 46];
    const blk = (x, z, hx, hz, h, floors) => { B.box(x, 0, z, hx, h, hz, WH); B.roof(x, h, z, hx + 0.5, hz + 0.5, 2.6, RF, WH);
      for (let f = 0; f < floors; f++) for (let k = -hx + 2; k <= hx - 2; k += 3) for (const sz of [-1, 1]) B.box(x + k, 1.3 + f * (h / floors), z + sz * (hz + 0.02), 0.5, 1.1, 0.02, WIN, NS); };
    blk(0, 0, 22, 7, 10.5, 3); blk(-17, 13, 6, 9, 7.2, 2); blk(17, 13, 6, 9, 7.2, 2);
    for (let i = 0; i < 4; i++) if (i !== 1) blk(-30 + i * 20, -26, 7.5, 4, 3.4, 1);
    // the second hut from the left is the isolation ward, and it stands open: two rows of beds and a screen at the far end
    B.at(-10, -26, 0, 0, () => {
      const BED = [150, 156, 152], SH = [196, 194, 184];
      B.wall(-7.5, 4, 7.5, 4, 0, 3.2, 0.22, WH, [{ at: 4, w: 1.5, y0: 0, y1: 2.2 }, { at: 8.6, w: 1.2, y0: 1.2, y1: 2.3 }, { at: 12.2, w: 1.2, y0: 1.2, y1: 2.3 }]);
      B.wall(-7.5, -4, 7.5, -4, 0, 3.2, 0.22, WH, [{ at: 3, w: 1.2, y0: 1.2, y1: 2.3 }, { at: 7.5, w: 1.2, y0: 1.2, y1: 2.3 }, { at: 12, w: 1.2, y0: 1.2, y1: 2.3 }]);
      B.wall(-7.5, -4, -7.5, 4, 0, 3.2, 0.22, WH, []); B.wall(7.5, -4, 7.5, 4, 0, 3.2, 0.22, WH, []);
      B.box(0, 3.2, 0, 7.6, 0.18, 4.1, WH, { bottom: 1 }); B.roof(0, 3.38, 0, 8, 4.5, 2.2, RF, WH); B.box(0, 0.01, 0, 7.4, 0.03, 3.9, [112, 116, 110], NS);
      for (const x of [-1, 1.6, 4.2]) for (const sz of [-1, 1]) { if (sz > 0 && x < 0) continue; B.box(x, 0, sz * 2.7, 0.48, 0.42, 1.0, BED); B.box(x, 0.42, sz * 2.7, 0.44, 0.1, 0.96, SH, NS); B.box(x, 0.5, sz * 3.4, 0.3, 0.1, 0.18, WH, NS); B.box(x, 0, sz * 3.72, 0.48, 1.0, 0.04, BED, NS); }
      B.box(5.6, 0, 1.4, 0.04, 1.8, 1.0, [150, 168, 150], NS);
    });
    B.box(36, 0, -8, 5, 5, 5, [128, 110, 98]); B.cyl(36, 5, -8, 1.6, 21, 10, [120, 92, 80]); B.cyl(36, 26, -8, 1.8, 0.6, 10, DK, NS);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(-38 + sx * 1.8, 0, 6 + sz * 1.8, 0.12, 9, 0.12, C.metal); B.cyl(-38, 9, 6, 2.8, 3, 10, [128, 132, 128], { cone: 0.85 });
    B.box(0, 0.02, 24, 30, 0.02, 3, [120, 118, 110], NS); B.sign(4, 30, 0, true); B.flagPole(-6, 24, 8, [206, 196, 60], [40, 42, 40]);
    for (let i = 0; i < 9; i++) B.box(-34 + i * 8.5, 0, 34, 0.06, 1.5, 0.06, C.wood, NS);
  };
  // A ship on the rocks. s.kind 1 = a trawler pulled up a beach; otherwise a coaster broken in two.
  BUILD.wreckship = function (B, s) {
    const HULL = RUST, DECK = [96, 84, 70], WHT = [176, 170, 156];
    if (s.kind === 1) {
      B.box(0, -0.6, 0, 3.1, 3.4, 10, [60, 84, 100], { yaw: 0.06 }); B.box(0, 2.8, 0, 3.2, 0.25, 10.2, DECK, { yaw: 0.06 }); B.box(0, -0.4, 11.4, 2.0, 3.0, 1.6, [60, 84, 100], { yaw: 0.06 });
      B.box(0.2, 3.0, -5, 2.2, 2.6, 2.6, WHT, { yaw: 0.06 }); B.box(0.2, 5.6, -5, 2.4, 0.2, 2.8, DECK, NS); B.box(0.3, 3.0, 3, 0.12, 6.5, 0.12, DK, NS); B.box(0.3, 7.5, 5, 0.08, 0.08, 2.2, DK, NS);
      B.nets(-5, 2, 0.4); B.crates(4.6, -3, 2); return;
    }
    // the after part: hollow from its torn end (+z) to the stern, with a floor a metre above the sea. Steps of torn plate
    // run up to it out of the water; a bulkhead with a doorway parts the hold from the engine room.
    B.at(0, -17, 0.05, 0, () => {
      const IN = [96, 62, 48], IN2 = [78, 70, 62];
      B.box(0, -4, 0, 6.4, 4.95, 17, HULL); B.box(0, 0.95, 0, 6.1, 0.06, 16.9, IN2, NS);
      for (const sx of [-1, 1]) { B.box(sx * 6.25, 0.95, 0, 0.15, 4.55, 17, HULL); for (let z = -14; z <= 14; z += 4) B.box(sx * 5.98, 0.95, z, 0.12, 4.5, 0.1, IN, NS); }
      B.box(0, 0.95, -16.85, 6.1, 4.55, 0.15, HULL); B.box(0, 5.5, 0, 6.5, 0.3, 17.2, DECK, { bottom: 1 });
      B.wall(-6.1, -4, 6.1, -4, 0.95, 5.5, 0.2, IN, [{ at: 4.2, w: 1.5, y0: 0.95, y1: 3.1 }]);
      B.box(2.2, 0.95, -10.5, 1.3, 1.7, 3.2, [70, 76, 72]); B.box(2.2, 2.65, -10.5, 0.8, 0.5, 2.6, DK); B.cyl(2.2, 3.15, -12, 0.3, 2.35, 8, RUST, NS); B.box(-5.2, 0.95, -15.2, 0.8, 1.0, 1.2, IN);
      for (const q of [[4.6, 3, 1.1, 1.0], [4.5, 5.4, 0.9, 0.8], [-4.4, 8.2, 1.0, 1.2], [4.7, 12.5, 0.8, 1.1]]) B.box(q[0], 0.95, q[1], q[2], q[3] * 1.2, q[3], [118, 96, 66], { yaw: q[1] * 0.07 });
      for (let i = 0; i < 6; i++) B.box(-5.6 + i * 2.2, 4.6 - (i % 3) * 0.5, 17.1, 0.5, 0.9 + (i % 3) * 0.5, 0.06, IN, NS);
      for (let i = 0; i < 9; i++) B.box(-1.5, -4, 17.35 + i * 0.7, 2.4, 4.62 - i * 0.33, 0.35, i % 2 ? IN : HULL);
    });
    B.box(0, -4, -36, 4.2, 9, 3, HULL, { yaw: 0.05 });
    B.box(0.5, 5.8, -26, 5, 5.4, 6, WHT, { yaw: 0.05 }); B.box(0.5, 11.2, -26, 3.6, 2.6, 4, WHT, { yaw: 0.05 }); B.cyl(0.6, 13.8, -27, 1.1, 3.6, 8, [150, 60, 46]);
    B.box(2.5, -5, 15, 6.2, 8, 13, HULL, { yaw: 0.34 }); B.box(2.5, 3, 15, 6.3, 0.3, 13.2, DECK, { yaw: 0.34 }); B.box(7.4, -5, 29.5, 3.6, 7, 3, HULL, { yaw: 0.34 });
    B.box(1, 5.8, -6, 0.2, 9, 0.2, DK, NS); B.box(1, 13, -2, 0.12, 0.12, 4.5, DK, NS); B.box(3.2, 3.3, 14, 0.2, 7.5, 0.2, DK, NS);
    for (let i = 0; i < 6; i++) B.box(-7.5 - B.r() * 6, -1.2, -20 + i * 8 + B.r() * 4, 0.6 + B.r(), 1.6 + B.r() * 1.6, 0.6 + B.r(), [70, 70, 72], { yaw: B.r() * 3 });
  };
  // Fort Rock: an old coastal fort of the 1800s on the top of the rock in the bay. Thick grey stone walls with a walk
  // along the top behind a parapet; two gun bastions and a round gun platform on the side facing the open sea, each
  // with an old cannon still in its embrasure; vaulted rooms built into the north wall; a square stone keep with the
  // smugglers' searchlight on its roof, sweeping the water all round. A gate in the north wall (south in the fort's own
  // frame, -z), steps cut down the rock to a stone landing stage, and a machine gun on the west side, over the way in from Port Varnock. +x faces the sea.
  const fort0 = BUILD.fort;
  const FS = [138, 134, 124], FS2 = [116, 112, 104], FS3 = [158, 154, 144], ROCK = [104, 100, 94], IRON = [58, 56, 54];
  // an old muzzle-loading cannon on its wooden carriage, at local (x, y, z), pointing along yaw (+z of its own frame)
  const cannon = (B, x, y, z, yaw) => B.at(x, z, yaw, 0, () => {
    B.box(0, y, -0.1, 0.42, 0.42, 0.95, [92, 70, 50]); for (const sx of [-1, 1]) for (const sz of [-0.55, 0.45]) B.box(sx * 0.47, y, sz, 0.05, 0.3, 0.3, [70, 54, 40], NS);
    B.box(0, y + 0.62, -0.55, 0.22, 0.22, 0.45, IRON, NS); B.box(0, y + 0.66, 0.25, 0.17, 0.17, 0.6, IRON, NS); B.box(0, y + 0.69, 1.0, 0.14, 0.14, 0.4, IRON, NS);
    B.box(0, y + 0.66, 1.42, 0.17, 0.17, 0.05, IRON, NS); B.box(0, y + 0.62, -1.02, 0.1, 0.12, 0.1, IRON, NS); B.box(0, y + 0.42, 0, 0.5, 0.42, 1.4, IRON, { ghost: 1 });
  });
  function fortRock(B, s) {
    const r = B.r, X = 20, Z = 16, T = 2.4, H = 4.5, DN = -3.5, g = (x, z) => B.w.heightAt(B.wx(x, z), B.wz(x, z)) - B.oy;
    // the curtain walls, sunk into the rock; the gate in the south wall
    const GX = -6, GW = 3.4, GH = 3.6;
    B.wall(-X, Z, X, Z, DN, H - DN, T, FS, null);
    B.wall(-X, -Z, X, -Z, DN, H - DN, T, FS, [{ at: X + GX, w: GW, y0: 0, y1: GH - DN }]);
    B.wall(-X, -Z, -X, Z, DN, H - DN, T, FS, null); B.wall(X, -Z, X, Z, DN, H - DN, T, FS, null);
    B.box(GX, GH, -Z, GW / 2 + 0.6, 0.35, T / 2 + 0.05, FS3, NS); for (const sd of [-1, 1]) B.box(GX + sd * (GW / 2 + 0.25), 0, -Z - T / 2 - 0.1, 0.25, GH + 0.3, 0.15, FS3, NS);
    B.box(GX, GH + 0.5, -Z - T / 2 - 0.02, 0.9, 0.45, 0.02, [176, 170, 156], NS);                                      // the date stone over the gate
    // the parapet along the outer edge of the wall walk, and a coping of paler stone along the top
    const par = (x0, z0, x1, z1, gaps) => B.wall(x0, z0, x1, z1, H, 1.05, 0.6, FS2, gaps);
    const ox = X + T / 2 - 0.3, oz = Z + T / 2 - 0.3;
    par(-ox, oz, ox, oz, null); par(-ox, -oz, ox, -oz, null); par(-ox, -oz, -ox, oz, null);
    par(ox, -oz, ox, oz, [{ at: oz, w: 1.4, y0: 0.35, y1: 1.05 }]);
    for (const q of [[0, Z, X + T / 2, 0.06, T / 2], [0, -Z, X + T / 2, 0.06, T / 2]]) B.box(q[0], H - 0.04, q[1], q[2], q[3], q[4], FS3, NS);
    for (const sx of [-X, X]) B.box(sx, H - 0.04, 0, T / 2, 0.06, Z + T / 2, FS3, NS);
    // the gun bastions at the two seaward corners, and a round gun platform in the middle of the sea wall
    for (const sz of [-1, 1]) {
      const bx = X + 1.5, bz = sz * (Z + 1.5), hb = 4.6;
      B.box(bx, DN, bz, hb, H - DN, hb, FS); B.box(bx, H - 0.04, bz, hb + 0.05, 0.06, hb + 0.05, FS3, NS);
      B.wall(bx + hb - 0.3, bz - hb, bx + hb - 0.3, bz + hb, H, 1.05, 0.6, FS2, [{ at: hb, w: 1.4, y0: 0.35, y1: 1.05 }]);
      B.wall(bx - hb, bz + sz * (hb - 0.3), bx + hb, bz + sz * (hb - 0.3), H, 1.05, 0.6, FS2, [{ at: hb + 1.5, w: 1.4, y0: 0.35, y1: 1.05 }]);
      cannon(B, bx + 2.4, H, bz, -Math.PI / 2); cannon(B, bx + 1.5, H, bz + sz * 2.6, sz > 0 ? 0 : Math.PI);
      B.box(bx - 2.4, H, bz - sz * 2.2, 0.3, 0.3, 0.3, IRON, NS); B.box(bx - 1.7, H, bz - sz * 2.4, 0.3, 0.3, 0.3, IRON, NS);              // cannon balls
    }
    B.cyl(X + 1.2, DN, 0, 5.2, H - DN, 12, FS); B.cyl(X + 1.2, H - 0.04, 0, 5.25, 0.06, 12, FS3, NS); cannon(B, X + 2.2, H, 0, -Math.PI / 2);
    // steps up to the wall walk inside the west wall, and inside the east wall
    for (const q of [[-X + T / 2 + 0.85, 9], [X - T / 2 - 0.85, 13.6]]) for (let i = 0; i < 15; i++) B.box(q[0], 0, q[1] - i * 0.9, 0.85, 0.3 * (i + 1), 0.45, FS2);
    // vaulted rooms in the north wall: open arches on to the yard, bunks and stores inside
    const CZ0 = Z - T / 2 - 4.4, CZ1 = Z - T / 2;
    B.wall(-18, CZ0 + 0.3, 0, CZ0 + 0.3, 0, H, 0.6, FS, [{ at: 4.5, w: 2.4, y0: 0, y1: 2.6 }, { at: 13.5, w: 2.4, y0: 0, y1: 2.6 }]);
    B.box(-18 + 0.0, 0, (CZ0 + CZ1) / 2, 0.3, H, 2.2, FS); B.box(-9, 0, (CZ0 + CZ1) / 2, 0.3, H, 2.2, FS); B.box(0, 0, (CZ0 + CZ1) / 2, 0.3, H, 2.2, FS);
    B.box(-9, 3.4, (CZ0 + CZ1) / 2, 9, H - 3.4, 2.2, FS2, { bottom: 1 });
    B.bunk(-16.6, 0, 12.6, 0); B.bunk(-15.4, 0, 12.6, 0); B.table(-6.5, 0, 12.4, 0, 0.8, 0.5); B.chair(-6.5, 0, 11.5, Math.PI); B.box(-1.2, 0, 13.6, 0.5, 0.9, 0.5, [86, 70, 52]);
    // the keep: square, thick-walled, a doorway on the south face, slits for windows, a ladder inside up to the roof
    const KX = 6, KZ = 5, KH = 10.5, KW = 4.6, KT = 1.0;
    B.wall(KX - KW, KZ + KW - KT / 2, KX + KW, KZ + KW - KT / 2, 0, KH, KT, FS, null);
    B.wall(KX - KW, KZ - KW + KT / 2, KX + KW, KZ - KW + KT / 2, 0, KH, KT, FS, [{ at: KW, w: 1.3, y0: 0, y1: 2.2 }]);
    B.wall(KX - KW + KT / 2, KZ - KW, KX - KW + KT / 2, KZ + KW, 0, KH, KT, FS, null); B.wall(KX + KW - KT / 2, KZ - KW, KX + KW - KT / 2, KZ + KW, 0, KH, KT, FS, null);
    B.box(KX, KH, KZ - 0.9, KW, 0.3, KW - 0.9, FS3, { bottom: 1 }); B.box(KX - 1.25, KH, KZ + KW - 0.45, KW - 1.25, 0.3, 0.45, FS3, { bottom: 1 }); B.box(KX + KW - 0.75, KH, KZ + KW - 0.45, 0.75, 0.3, 0.45, FS3, { bottom: 1 });
    B.box(KX, 5.2, KZ - 0.6, KW - KT, 0.2, KW - KT - 0.6, [96, 78, 58], { bottom: 1 });                                         // a timber floor half way up
    B.ladder(KX + 2.5, KZ + KW - KT - 0.3, 0, KH + 0.3, 0, 1);
    for (const f of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const y of [3.0, 7.4]) B.box(KX + f[0] * (KW + 0.01), y, KZ + f[1] * (KW + 0.01), f[0] ? 0.02 : 0.18, 0.9, f[0] ? 0.18 : 0.02, [30, 32, 34], NS);
    for (let i = -2; i <= 2; i++) for (const sd of [-1, 1]) { B.box(KX + i * 1.9, KH + 0.3, KZ + sd * (KW - 0.3), 0.55, 1.0, 0.3, FS2); B.box(KX + sd * (KW - 0.3), KH + 0.3, KZ + i * 1.9, 0.3, 1.0, 0.55, FS2); }
    // the searchlight on the keep roof
    { const lx = KX + 1.6, lz = KZ - 1.6, top = KH + 0.3;
      B.box(lx, top, lz, 0.06, 0.85, 0.06, C.metal, NS); B.box(lx, top + 0.85, lz, 0.12, 0.04, 0.12, C.metal, NS);
      const L = B.light(lx, top + 1.15, lz, 'search', { dir: 0, sweep: 1.1, speed: 0.25, tilt: 0.22, range: 95 });
      B.prop('lamp', { light: L, hp: 25 }, () => B.box(lx, top + 0.95, lz, 0.24, 0.42, 0.24, C.metal, { ghost: 1 })); }
    // steps cut down the rock from the gate to a stone landing stage on the water
    { let y = 0, z = -Z - T / 2 - 0.6, x = GX; const ROW = 0.9;
      for (let i = 0; i < 120; i++) {
        const gy = g(x, z); if (gy + B.oy < 0.9) break;
        const top = Math.max(Math.min(y, gy + 0.12), y - 0.3); y = top;
        B.box(x, top - 1.4, z, 1.35, 1.4, ROW / 2 + 0.02, ROCK);
        for (const sd of [-1, 1]) { const sy = Math.max(top, g(x + sd * 1.9, z)); B.box(x + sd * 1.75, top - 0.6, z, 0.4, sy - top + 0.9, ROW / 2 + 0.02, ROCK, NS); }
        z -= ROW;
      }
      const qy = 1.1 - B.oy, qz = z - 4.6;
      B.box(x, qy - 4.5, qz, 3, 4.5, 5, FS); B.box(x, qy - 0.04, qz, 3.05, 0.06, 5.05, FS3, NS);
      for (const sd of [-1, 1]) B.cyl(x + sd * 2.4, qy, qz - 4.2, 0.2, 0.55, 7, IRON);
      B.ladder(x + 1.2, qz - 5.25, qy - 2.2, qy, 0, 1);
      s.landing = [B.wx(x, qz), B.wz(x, qz)];
    }
    // a sloped base (the plinth) and lines of stone courses round the outside, so the walls read as laid stone
    { const g0 = GX - GW / 2 - 0.6, g1 = GX + GW / 2 + 0.6, E = X + T / 2;
      // [middle, half length, along x?, the wall's line, how far out]: the south wall in two pieces either side of the gate
      const runs = [[0, E, 1, Z], [(-E + g0) / 2, (g0 + E) / 2, 1, -Z], [(g1 + E) / 2, (E - g1) / 2, 1, -Z], [0, Z + T / 2, 0, X], [0, Z + T / 2, 0, -X]];
      for (const q of runs) { const band = (y, h, o) => q[2] ? B.box(q[0], y, q[3], q[1], h, T / 2 + o, FS2, NS) : B.box(q[3], y, q[0], T / 2 + o, h, q[1], FS2, NS);
        band(DN, -DN + 0.9, 0.35); for (const y of [1.9, 2.8, 3.7]) band(y, 0.06, 0.02); } }
    for (const y of [2.6, 5.2, 7.8]) for (const sd of [-1, 1]) { B.box(KX, y, KZ + sd * (KW + 0.01), KW + 0.02, 0.07, 0.02, FS2, NS); B.box(KX + sd * (KW + 0.01), y, KZ, 0.02, 0.07, KW + 0.02, FS2, NS); }
    // weathering: darker stones and streaks down the walls
    for (let i = 0; i < 40; i++) { const side = (r() * 4) | 0, u = (r() - 0.5) * 2, y = r() * 3.4, w = 0.25 + r() * 0.5;
      const p = side === 0 ? [u * X, Z + T / 2 + 0.01, 0] : side === 1 ? [u * X, -Z - T / 2 - 0.01, 0] : side === 2 ? [X + T / 2 + 0.01, u * Z, 1] : [-X - T / 2 - 0.01, u * Z, 1];
      B.box(p[0], y, p[1], p[2] ? 0.02 : w, 0.2 + r() * 0.3, p[2] ? w : 0.02, r() < 0.5 ? FS2 : [96, 104, 84], NS); }
  }
  BUILD.fort = function (B, s) {
    if (s.name !== 'fortrock') return fort0(B, s);
    B.campfire(-2, -4);
    const n = B.w.lights.length; fortRock(B, s);
    for (let i = n; i < B.w.lights.length; i++) { const l = B.w.lights[i]; if (l.kind === 'search') Object.assign(l, { sea: 1, sweep: 3.1, speed: 0.1, tilt: 0.062, range: 260, ph: 0 }); }
    B.tarp(-12, 2, 0.3);
    { const gy = B.w.heightAt(B.wx(-40, 0), B.wz(-40, 0)) - B.oy; B.box(-41, gy - 0.4, 0, 0.35, 1.2, 1.9, [150, 138, 106]); for (const z of [-2.2, 2.2]) B.box(-39.4, gy - 0.4, z, 1.9, 1.15, 0.35, [142, 130, 100]); }
    B.crates(-14, 12.4, 2); B.crates(-5, 12.4, 3); B.nets(-12, -9, 0.3); B.lampPole(-8, -11);
  };
  // An old garrison pillbox: concrete, a firing slit toward the front (+z), a way in at the back.
  BUILD.bunker = function (B, s) {
    const T = 0.5, hx = 3.4, hz = 2.8, h = 2.4;
    B.wall(-hx, hz, hx, hz, 0, h, T, CO, [{ at: hx, w: 4.2, y0: 1.15, y1: 1.55 }]); B.wall(-hx, -hz, hx, -hz, 0, h, T, CO, [{ at: hx + 1.2, w: 1.2, y0: 0, y1: 2.0 }]);
    B.wall(-hx, -hz, -hx, hz, 0, h, T, CO, [{ at: hz, w: 1.6, y0: 1.15, y1: 1.55 }]); B.wall(hx, -hz, hx, hz, 0, h, T, CO, [{ at: hz, w: 1.6, y0: 1.15, y1: 1.55 }]);
    B.box(0, h, 0, hx + 0.5, 0.55, hz + 0.5, [128, 128, 122], { bottom: 1 }); B.box(0, 0.01, 0, hx, 0.02, hz, [96, 94, 88], NS);
    B.crates(-1.6, 0.6, 2); B.box(1.6, 0, 1.4, 0.5, 0.75, 0.3, C.wood); B.sandbags(0, hz + 2.2, 4, 0); B.sign(4.6, -3.6, 2.6, true);
    if (B.r() < 0.5) B.tarp(-5, 1, 0.4);
  };
  // A coast gun in its pit: a concrete ring, the gun on its mount, a shell store.
  BUILD.gunpit = function (B, s) {
    B.cyl(0, 0, 0, 5.2, 0.35, 14, CO); for (let a = 0; a < 9; a++) { const an = 0.5 + a * 0.6; B.box(Math.sin(an) * 5, 0.35, Math.cos(an) * 5, 1.5, 1.1, 0.4, CO, { yaw: -an }); }
    B.cyl(0, 0.35, 0, 1.3, 1.1, 10, DK); B.box(0, 1.45, 0.4, 0.9, 0.9, 1.3, [74, 80, 74]); B.box(0, 1.75, 4.2, 0.17, 0.34, 3.2, DK, NS); B.box(0, 1.2, 1.8, 1.5, 1.5, 0.08, [74, 80, 74]);
    B.house(-8.5, -3, 0.5, 3.2, 2.8, MIL, { stairs: false, kind: 'store' }); B.crates(4.5, -4, 3); B.sandbags(-3, 7.4, 4, 0.3); B.sandbags(3, 7.4, 4, -0.3);
    // (0.13) the first gun pit's tunnel to the bunker nearest it
    if (s.name === 'gunpit1' && G.warTunnel) { const b = B.w.sites.find(q => q.name === 'bunker3'); if (b && Math.hypot(b.x - s.x, b.z - s.z) < 420) s.caches = G.warTunnel(B, b, s, [0, -11], [0, -11.5]).caches; }
  };
  // A ring of standing stones on open ground, one of them fallen.
  BUILD.stones = function (B, s) {
    const r = B.r, n = 9;
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + 0.2, R = 7.4 + r() * 0.8, hh = 1.7 + r() * 1.5;
      if (i === 4) B.box(Math.sin(a) * R, 0, Math.cos(a) * R, 0.5, 0.45, 1.5, STONE, { yaw: -a + 0.5 }); else B.box(Math.sin(a) * R, 0, Math.cos(a) * R, 0.55 + r() * 0.2, hh, 0.28, STONE, { yaw: -a }); }
    B.box(0, 0, 0, 1.1, 0.5, 0.7, [120, 116, 108], { yaw: 0.4 }); for (let i = 0; i < 6; i++) B.box((r() - 0.5) * 20, 0, (r() - 0.5) * 20, 0.25 + r() * 0.3, 0.2 + r() * 0.25, 0.25 + r() * 0.3, STONE, { yaw: r() * 3, solid: false });
  };
  function graves(B, x0, z0, nx, nz) {
    const r = B.r;
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { if (r() < 0.2) continue; const x = x0 + i * 2.1 + (r() - 0.5) * 0.3, z = z0 + k * 2.6;
      if (r() < 0.25) { B.box(x, 0, z, 0.06, 1.2, 0.06, STONE, NS); B.box(x, 0.8, z, 0.3, 0.07, 0.06, STONE, NS); } else B.box(x, 0, z, 0.3, 0.55 + r() * 0.4, 0.07, STONE, { yaw: (r() - 0.5) * 0.25, solid: false }); }
  }
  // A roofless chapel with its burial ground inside a low wall.
  BUILD.chapel = function (B, s) {
    const hx = 4.2, hz = 7.5, h = 4.4, W = [142, 136, 126];
    B.wall(-hx, -hz, -hx, hz, 0, h, 0.6, W, [{ at: 4, w: 1.1, y0: 1.4, y1: 3.4 }, { at: 8.5, w: 1.1, y0: 1.4, y1: 3.4 }, { at: 12.5, w: 1.1, y0: 1.4, y1: 3.4 }]);
    B.wall(hx, -hz, hx, hz, 0, h, 0.6, W, [{ at: 4, w: 1.1, y0: 1.4, y1: 3.4 }, { at: 8.5, w: 1.1, y0: 1.4, y1: 2.6 }]);
    B.wall(-hx, -hz, hx, -hz, 0, h + 2.2, 0.6, W, [{ at: hx, w: 1.6, y0: 2.0, y1: 5.2 }]); B.wall(-hx, hz, hx, hz, 0, h + 1.2, 0.6, W, [{ at: hx, w: 1.5, y0: 0, y1: 2.6 }]);
    B.box(0, h + 2.2, -hz, 0.5, 1.6, 0.4, W); B.box(0, 0, -hz + 2, 1.1, 1.0, 0.6, STONE); B.box(0, 0.01, 0, hx, 0.02, hz, [112, 108, 100], NS);
    for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) B.box(sx * 2.2, 0, -2 + i * 2.6, 1.2, 0.45, 0.25, C.wood, { solid: false });
    for (const q of [[-17, -10, 17, -10], [-17, 12, 17, 12], [-17, -10, -17, 12], [17, -10, 17, 3]]) B.wall(q[0], q[1], q[2], q[3], 0, 0.9, 0.45, STONE);
    graves(B, -15.5, -8, 5, 7); graves(B, 7, -8, 5, 4); B.box(11, 0, 8, 0.25, 2.4, 0.25, STONE); B.box(11, 1.6, 8, 0.8, 0.22, 0.22, STONE, NS);
  };
  BUILD.graveyard = function (B, s) {
    for (const q of [[-9, -7, 9, -7], [-9, 7, 9, 7], [-9, -7, -9, 7], [9, -7, 9, 1.5]]) B.wall(q[0], q[1], q[2], q[3], 0, 0.9, 0.45, STONE);
    graves(B, -7.5, -5, 8, 4); B.box(0, 0, 5, 0.25, 2.2, 0.25, STONE); B.box(0, 1.5, 5, 0.75, 0.2, 0.2, STONE, NS); B.bench(6, 4.5, 0.3);
  };
  // A big house that burned: broken walls, three chimney stacks still standing, the gateposts, a dead garden.
  BUILD.manor = function (B, s) {
    const BR = [112, 100, 92], BURNT = [44, 40, 36];
    B.ruin(0, 0, 0, 20, 11); B.ruin(-15, 5, 0, 9, 8); B.ruin(14, -7, 0, 7, 6);
    for (const q of [[-8, 0], [6, -3], [-15, 7]]) { B.box(q[0], 0, q[1], 0.75, 7.5 + B.r() * 2, 0.6, BR); }
    for (let i = 0; i < 9; i++) B.box((B.r() - 0.5) * 18, 0.05, (B.r() - 0.5) * 9, 1.5 + B.r() * 2, 0.16, 0.14, BURNT, { yaw: B.r() * 3, solid: false });
    B.box(-3, 0, 17, 0.5, 2.6, 0.5, STONE); B.box(3, 0, 17, 0.5, 2.6, 0.5, STONE); B.wall(-22, 17, -3.5, 17, 0, 1.3, 0.45, STONE); B.wall(3.5, 17, 22, 17, 0, 1.3, 0.45, STONE);
    B.cyl(0, 0, 10, 1.6, 0.6, 10, STONE); B.garden(-9, 12, 0, 4, 3); B.garden(9, 12, 0, 4, 3);
  };
  // The Mine's pithead: the winding frame over the shaft, the winding house, spoil heaps, tubs on a length of rail.
  BUILD.minehead = function (B, s) {
    const IR = [86, 78, 70];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(sx * 2.2, 0, sz * 2.2, 0.16, 14, 0.16, IR);
    for (let y = 3.5; y < 14; y += 3.5) { B.box(0, y, -2.2, 2.2, 0.14, 0.1, IR, NS); B.box(0, y, 2.2, 2.2, 0.14, 0.1, IR, NS); B.box(-2.2, y, 0, 0.1, 0.14, 2.2, IR, NS); B.box(2.2, y, 0, 0.1, 0.14, 2.2, IR, NS); }
    B.box(0, 14, 0, 2.6, 0.2, 2.6, IR, { bottom: 1 }); B.box(0, 14.2, 0, 0.12, 2.6, 1.5, DK, NS); B.box(0, 14.2, 0, 1.5, 2.6, 0.12, DK, NS);
    for (const sx of [-1, 1]) B.box(sx * 2.4, 0.5, 0, 0.06, 1.0, 2.4, C.metal, NS);          // (0.13: the collar is round an open shaft now, see G.mineBuild)
    B.house(-11, -2, 0.1, 8, 5.5, STYLE.moor, { h: 3.6, bigDoor: true, kind: 'store', stairs: false }); B.house(9, -8, 0.3, 5, 4, STYLE.moor, { kind: 'office', lit: false });
    B.cyl(12, 0, 9, 6, 4.2, 9, [84, 80, 76], { cone: 0.25 }); B.cyl(2, 0, 14, 4.5, 3, 9, [78, 74, 70], { cone: 0.25 });
    B.box(0, 0.06, 7, 0.5, 0.06, 5, IR, NS); for (let i = 0; i < 3; i++) B.box(0, 0.12, 4 + i * 2.2, 0.55, 0.8, 0.9, [96, 70, 54]); B.sign(-4, 9, 0.2, true);
    if (G.mineBuild) G.mineBuild(B, s);
  };
  // The radar and listening station on Ward Fell: the mast, a dish on its plinth, the operators' block.
  BUILD.radar = function (B, s) {
    BUILD.radiotower(B, s);
    B.cyl(-11, 0, -7, 1.3, 5.2, 8, CO); B.cyl(-11, 5.2, -7, 4.6, 0.5, 14, [204, 204, 198]); B.cyl(-11, 5.7, -7, 4.6, 1.1, 14, [190, 190, 184], { cone: 0.2, solid: false }); B.box(-11, 5.7, -7, 0.08, 3, 0.08, DK, NS);
    B.house(12, -6, 0, 9, 6, MIL, { kind: 'office', lit: true }); B.house(11, 9, 0.1, 6, 4.5, MIL, { kind: 'barracks', stairs: false });
    B.fence(-20, 19, -3, 19, 2.1, C.metal, true); B.fence(3, 19, 22, 19, 2.1, C.metal, true); B.fence(-20, -18, 22, -18, 2.1, C.metal, true); B.fence(-20, -18, -20, 19, 2.1, C.metal, true); B.fence(22, -18, 22, 19, 2.1, C.metal, true);
    B.sign(-4.5, 20.5, 0, true); B.lampPole(4, 14); B.crates(-4, 8, 3);
  };

  // ---------------------------------------------------------------- where everything goes
  // Called by the generator once the land has its shape (see opts.only in sites-world.js). The sea is not filled in
  // yet: it is wherever the ground is below 0.6 m. Returns the places to build; what it found is kept in w.hal.
  function layout(w) {
    const hA = (x, z) => w.heightAt(x, z), sea = (x, z) => hA(x, z) < 0.6, wetLook = (x, z) => w.waterAt(x, z) > hA(x, z) - 0.3;
    const w3 = [0, 0, 0], iForest = w.chain.indexOf('forest');
    // the way to the sea from a point: the mean of the directions (of 24) in which there is sea R metres off
    const seaDir = (x, z, R) => { let sx = 0, sz = 0, n = 0; for (let k = 0; k < 24; k++) { const a = k / 24 * 6.2832, c = Math.cos(a), s = Math.sin(a); if (sea(x + c * R, z + s * R)) { sx += c; sz += s; n++; } } const l = Math.hypot(sx, sz); return n && l > 0.05 ? { dx: sx / l, dz: sz / l, n } : null; };
    // how far to the sea, to within a few metres, and the way to it
    const seaNear = (x, z, max) => { for (let d = 6; d <= max; d += 6) { const q = seaDir(x, z, d); if (q) return { d, dx: q.dx, dz: q.dz }; } return null; };
    // how uneven the ground is within R, or a huge number if any of it is sea or a river
    const rough = (x, z, R) => { let mn = hA(x, z), mx = mn; for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832; for (const f of [0.5, 1]) { const px = x + Math.cos(a) * R * f, pz = z + Math.sin(a) * R * f, h = hA(px, pz); if (h < 0.6 || wetLook(px, pz)) return 1e9; if (h < mn) mn = h; if (h > mx) mx = h; } } return mx - mn; };
    const dryRing = (x, z, R, low) => { for (let k = 0; k < 16; k++) { const a = k / 16 * 6.2832, px = x + Math.cos(a) * R, pz = z + Math.sin(a) * R; if (hA(px, pz) < low || wetLook(px, pz)) return false; } return true; };
    const wOf = (x, z, i) => { if (i < 0) return 0; w.weightsAt(x, z, w3); return w3[i]; };
    const rotTo = (dx, dz) => Math.atan2(-dx, dz);                // a frame whose +z points along (dx, dz)
    const list = [], ix = {}, tracks = [];
    const far = (x, z, gap) => list.every(s => Math.hypot(s.x - x, s.z - z) > (s.r || 16) + gap);
    const add = s => { ix[s.name] = list.length; list.push(s); return s; };
    const road = (a, b, kind) => { if (ix[a] !== undefined && ix[b] !== undefined) tracks.push([ix[a], ix[b], kind ? 1 : 0]); };
    // the flattest dry spot within S of a point for a plot of radius R, clear of every place put so far
    const fit = (x0, z0, R, S, o) => {
      o = o || {}; let best = null, bs = 1e9;
      for (let rr = 0; rr <= S; rr += 20) { const n = rr ? Math.max(6, Math.round(rr / 12)) : 1;
        for (let k = 0; k < n; k++) { const a = k / n * 6.2832 + rr * 0.013, x = x0 + Math.cos(a) * rr, z = z0 + Math.sin(a) * rr;
          if (hA(x, z) < (o.low || 3) || !far(x, z, R + (o.gap === undefined ? 50 : o.gap))) continue;
          const rg = rough(x, z, R); if (rg > 1e8 || !dryRing(x, z, R + 14, 1.8)) continue;
          const sc = rg + rr * 0.025; if (sc < bs) { bs = sc; best = { x, z }; } } }
      return best;
    };
    const put = (type, name, u, v, R, S, extra, o) => { const p = fit(CX + u, CZ + v, R, S || 160, o); if (!p) return null; return add(Object.assign({ type, name, x: p.x, z: p.z, r: R }, extra)); };

    // ---- the landing coast, on the south shore: the jetty on a low stretch of open beach with the sea in front of it
    let J = null, bs = -1e9;
    for (let x = CX - 1050; x <= CX - 150; x += 8) {
      let z = CZ + 2950; if (!sea(x, z)) continue;
      while (z > CZ + 1500 && sea(x, z)) z -= 2;
      if (z <= CZ + 1500) continue;
      const q = seaDir(x, z, 26); if (!q || q.dz < 0.6) continue;
      let ok = true;
      for (const d of [5, 10, 16, 22, 30, 45, 70, 110, 160]) if (!sea(x + q.dx * d, z + q.dz * d)) ok = false;
      for (const f of [-0.4, 0.4]) { const c = Math.cos(f), s = Math.sin(f), ex = q.dx * c - q.dz * s, ez = q.dx * s + q.dz * c; if (!sea(x + ex * 140, z + ez * 140)) ok = false; }
      for (const d of [4, 8, 14, 22, 32, 45, 60]) { const px = x - q.dx * d, pz = z - q.dz * d; if (sea(px, pz) || wetLook(px, pz)) ok = false; }
      if (!ok) continue;
      // the yard and the hut: all of it on land now, none of it up a cliff
      const rot = rotTo(q.dx, q.dz), c = Math.cos(rot), s = Math.sin(rot), yx = x + -4 * c - -10.5 * s, yz = z + -4 * s + -10.5 * c;
      let top = 0; for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832, h = hA(yx + Math.cos(a) * 12, yz + Math.sin(a) * 12); if (h > top) top = h; if (h < 0.6 && Math.cos(a) * q.dx + Math.sin(a) * q.dz < 0.2) ok = false; }
      if (!ok || top > 5.5) continue;
      const sc = -Math.abs(x - (CX - 600)) / 70 - top * 0.7 - Math.max(-3, hA(x + q.dx * 22, z + q.dz * 22)) * 0.8 + q.n * 0.05;
      if (sc > bs) { bs = sc; J = { x, z, dx: q.dx, dz: q.dz }; }
    }
    if (!J) throw new Error('Haldrey: no shore for the jetty (seed ' + w.seedStr + ')');
    while (!sea(J.x, J.z)) { J.x += J.dx * 0.5; J.z += J.dz * 0.5; }          // out to the waterline
    J.rot = rotTo(J.dx, J.dz);
    const inX = -J.dx, inZ = -J.dz;                                // the way inland from the jetty
    add({ type: 'dock', name: 'landing', sea: true, x: J.x, z: J.z, rot: J.rot, r: 16, len: 22, deep: 1.9, hut: HUT, yard: { x: -4, z: -10.5, R: 11.5, level: 1.1 }, gate: [2, -21.5] });

    // ---- Hesk: 250 to 350 m along the coast, a short walk back from the water, on the flattest ground there
    let Vg = null; bs = -1e9;
    for (let k = 0; k < 72; k++) for (let d = 250; d <= 350; d += 20) {
      const a = k / 72 * 6.2832, x = J.x + Math.cos(a) * d, z = J.z + Math.sin(a) * d;
      if (hA(x, z) < 2.5) continue;
      const q = seaNear(x, z, 126); if (!q || q.d < 64) continue;
      const rg = rough(x, z, 38); if (rg > 10 || !dryRing(x, z, 52, 1.8)) continue;
      const sc = -rg * 0.6 - Math.abs(d - 300) / 40 - Math.abs(q.d - 84) / 25;
      if (sc > bs) { bs = sc; Vg = { x, z, d, sea: q }; }
    }
    if (!Vg) throw new Error('Haldrey: no ground for Hesk (seed ' + w.seedStr + ')');
    // a fishing village faces the sea; the track stops short of the well, on the side it comes in from
    const village = (name, P, from) => { const q = seaDir(P.x, P.z, (P.sea ? P.sea.d : 100) + 14) || P.sea || { dx: 0, dz: 1 }, rot = rotTo(q.dx, q.dz);
      const l = Math.hypot(from.x - P.x, from.z - P.z) || 1, ox = (from.x - P.x) / l * 9, oz = (from.z - P.z) / l * 9, c = Math.cos(rot), s = Math.sin(rot);
      return add({ type: 'village', name, x: P.x, z: P.z, r: 38, rot, fishing: true, dx: q.dx, dz: q.dz, gate: [ox * c + oz * s, -ox * s + oz * c] }); };
    village('hesk', Vg, J);

    // ---- the smugglers' camp: 550 to 750 m inland, in the wood, on level dry ground, well away from the village
    let Cp = null; bs = -1e9;
    for (let k = 0; k < 96; k++) for (let d = 550; d <= 750; d += 20) {
      const a = k / 96 * 6.2832, ux = Math.cos(a), uz = Math.sin(a), x = J.x + ux * d, z = J.z + uz * d;
      if (ux * inX + uz * inZ < 0.72 || hA(x, z) < 6 || Math.hypot(x - Vg.x, z - Vg.z) < 420) continue;
      const rg = rough(x, z, 18); if (rg > 5 || !dryRing(x, z, 46, 3)) continue;
      const sc = wOf(x, z, iForest) * 4 - rg * 0.8 - Math.abs(d - 640) / 60 + (ux * inX + uz * inZ) * 2;
      if (sc > bs) { bs = sc; Cp = { x, z, d }; }
    }
    if (!Cp) throw new Error('Haldrey: no ground for the camp (seed ' + w.seedStr + ')');
    { const l = Math.hypot(J.x - Cp.x, J.z - Cp.z); add({ type: 'camp', name: 'camp', x: Cp.x, z: Cp.z, rot: rotTo((J.x - Cp.x) / l, (J.z - Cp.z) / l), r: 15, noFlag: true, gate: [0, 20] }); }
    road('landing', 'camp', 0); road('landing', 'hesk', 1);

    // a small jetty on the nearest open shore to a place (left out if the shore there will not take one)
    const jetty = (name, S, dx0, dz0, reach, len) => {
      for (const f of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8]) {
        const c = Math.cos(f), s = Math.sin(f), dx = dx0 * c - dz0 * s, dz = dx0 * s + dz0 * c;
        let d = (S.r || 12) + 2; while (d < reach && !sea(S.x + dx * d, S.z + dz * d)) d += 0.5;
        if (d >= reach) continue;
        const x = S.x + dx * d, z = S.z + dz * d; let ok = true;
        for (const e of [4, 8, 14, 20, 28, 40, 60]) if (!sea(x + dx * e, z + dz * e)) ok = false;
        for (const e of [4, 8, 13, 18]) if (sea(x - dx * e, z - dz * e) || wetLook(x - dx * e, z - dz * e) || hA(x - dx * e, z - dz * e) > 17) ok = false;          // (a bank behind it is cut down to a slipway when the yard is levelled)
        if (!ok || !far(x, z, 30)) continue;
        add({ type: 'dock', name, sea: true, x, z, rot: rotTo(dx, dz), r: 8, len: len || 17, yard: { x: -1.5, z: -7, R: 7, level: 1.0 }, gate: [2.5, -11] });
        road(name, S.name, 1); return true;
      }
      return false;
    };
    jetty('heskDock', list[ix.hesk], list[ix.hesk].dx, list[ix.hesk].dz, 170);

    // ---- Port Varnock at the head of Skarn Bay: the harbour on its quay (see shape) and the town behind it
    const hf = w.hal0.harbour;
    add({ type: 'harbour', name: 'harbour', x: hf.x - hf.dx * 8, z: hf.z - hf.dz * 8, r: 74, rot: Math.atan2(-hf.dx, hf.dz), fixedY: true, hf });
    put('town', 'varnock', (hf.x - 300) - CX, hf.z - CZ, 80, 200, {}, { gap: 110 });
    // ---- the other two villages of the islanders, each facing its own water
    const fishing = (name, u, v, from) => { const p = fit(CX + u, CZ + v, 38, 130, { gap: 80 }); if (!p) return; p.sea = seaNear(p.x, p.z, 300); const s = village(name, p, from); if (p.sea) jetty(name + 'Dock', s, s.dx, s.dz, 260); };
    const town = list[ix.varnock] || list[ix.harbour];
    fishing('sandvoe', 1900, -660, town); fishing('keld', -2730, 300, { x: CX - 1500, z: CZ });
    // ---- the mine and its village, the airstrip and the base, the radar station, the lighthouse, the Restricted Area
    put('village', 'tolvick', 250, -1650, 38, 220, {}, { gap: 80 });
    put('factory', 'mine', 780, -1480, 96, 240, { r: 86 }, { gap: 70 });
    put('minehead', 'minehead', 1010, -1700, 22, 200, {});
    put('airfield', 'airstrip', -1500, -1250, 140, 280, {}, { gap: 90 });
    put('base', 'garrison', -960, -930, 70, 240, { rot: 0, r: 52 }, { gap: 70 });
    put('radar', 'radar', w.hal0.fell.x - CX, w.hal0.fell.z - CZ, 30, 140, { rot: 0 });
    put('prison', 'restricted', -520, 470, 130, 180, { rot: 0, gate: [0, 96] }, { gap: 60 });
    put('lighthouse', 'lighthouse', 3060, 735, 16, 160, { r: 7 }, { gap: 30 });
    put('camp', 'gannet', 2840, 780, 15, 140, {}, { gap: 40 });
    put('quarantine', 'quarantine', -3540, 250, 52, 120, { rot: Math.PI / 2 }, { gap: 20 });
    put('fort', 'fortrock', 2050, -10, 22, 40, { rot: 0.3 }, { gap: 0, low: 2.2 });
    put('ruins', 'stackRuin', 2330, -1770, 20, 30, {}, { gap: 0, low: 2.2 });
    add({ type: 'wreckship', name: 'stackWreck', x: CX + 2600, z: CZ - 1845, r: 30, rot: 0.9, y: 0.4, fixedY: true, noRoad: true });
    { const q = list[ix.quarantine]; if (q) jetty('morrowPier', q, 1, 0, 330, 22); }

    // ---- the main roads
    road('camp', 'varnock', 0); road('varnock', 'harbour', 0); road('varnock', 'tolvick', 0); road('tolvick', 'mine', 0); road('mine', 'minehead', 0);
    road('tolvick', 'airstrip', 0); road('airstrip', 'garrison', 0); road('garrison', 'keld', 0); road('keld', 'camp', 0);
    road('varnock', 'sandvoe', 0); road('varnock', 'gannet', 0); road('gannet', 'lighthouse', 1);
    road('varnock', 'restricted', 0); road('restricted', 'garrison', 0); road('garrison', 'radar', 0);

    // ---- the other five safehouses, and everything small between the landmarks
    const hubs = list.filter(s => s.name !== 'quarantine' && s.name !== 'fortrock' && s.name !== 'stackRuin' && s.name !== 'stackWreck' && s.name !== 'morrowPier');
    const small = (type, name, u, v, R, extra, path, o) => {
      const s = put(type, name, u, v, R, 170, extra, o); if (!s) return null;
      if (path) { let b = null, bd = 1e9; for (const h of hubs) { const d = Math.hypot(h.x - s.x, h.z - s.z); if (h !== s && d < bd) { bd = d; b = h; } } if (b) tracks.push([ix[name], ix[b.name], path === 2 ? 0 : 1]); }
      hubs.push(s); return s;
    };
    const SH = { x: 0, z: 0, yaw: 0, w: 7, d: 5.2 };
    small('safehouse', 'safe1', -1500, 400, 10, { hut: SH, title: 'Forester\'s Lodge' }, 1);
    small('safehouse', 'safe2', -330, -1960, 10, { hut: SH, stone: 1, title: 'North Shore Bothy' }, 1);
    small('safehouse', 'safe3', 1500, -1230, 10, { hut: SH, stone: 1, title: 'Miner\'s Rest' }, 1);
    small('safehouse', 'safe4', 1650, 1270, 10, { hut: SH, stone: 1, title: 'Shepherd\'s Bothy' }, 1);
    small('safehouse', 'safe5', -2080, 1130, 10, { hut: SH, title: 'Peat Cutter\'s Hut' }, 1);
    const T = [
      ['farm', -1300, 1880, 40, { folk: 0, r: 19 }], ['farm', 620, 1720, 40, { folk: 2, r: 19 }], ['farm', 1420, 620, 40, { folk: 2, r: 19 }], ['farm', 1180, -1900, 40, { folk: 0, r: 19 }], ['farm', -2300, -520, 40, { folk: 2, r: 19 }], ['farm', -220, -1360, 40, { folk: 0, r: 19 }], ['farm', 2080, -1340, 40, { folk: 2, r: 19 }],
      ['cabin', -2220, 780, 16], ['cabin', 120, 1290, 16], ['cabin', 2020, 1520, 16], ['cabin', -720, -1800, 16], ['cabin', 1720, -1720, 16],
      ['ruins', -1100, 900, 20], ['ruins', 900, 920, 20], ['ruins', -1900, -1100, 20], ['ruins', 620, -900, 20], ['ruins', 2500, -900, 20],
      ['manor', 1020, 1360, 28], ['chapel', 180, 1900, 22], ['graveyard', -2450, 640, 12], ['stones', -1330, 1240, 12], ['stones', 20, -250, 12],
      ['tower', -2600, -900, 8], ['tower', 1500, -2000, 8], ['tower', 1900, 1900, 8], ['tower', -1150, 2050, 8],
      ['bunker', -1900, -1520, 8], ['bunker', -620, -2110, 8], ['bunker', 2700, -720, 8], ['bunker', 1300, 1960, 8], ['bunker', -2700, 1000, 8], ['bunker', -80, 320, 8],
      ['gunpit', 2480, -680, 12], ['gunpit', -2350, -1320, 12], ['gunpit', 300, 2180, 12],
      ['mast', 1700, -420, 8], ['depot', -1230, -640, 18], ['depot', 150, -520, 18], ['crashsite', -1020, -1720, 16],
      ['shelter', -200, 820, 6], ['shelter', 1100, -620, 6], ['shelter', -1900, 620, 6], ['hide', -1400, -100, 6], ['hide', 700, 600, 6], ['hide', -520, 1120, 6], ['fuelstop', 80, 520, 14]
    ];
    const cnt = {};
    for (const q of T) { const k = cnt[q[0]] = (cnt[q[0]] || 0) + 1; small(q[0], q[0] + k, q[1], q[2], q[3], q[4] || {}, q[0] === 'hide' || q[0] === 'stones' ? 0 : 1, q[0] === 'bunker' || q[0] === 'gunpit' || q[0] === 'tower' ? { gap: 30 } : null); }
    // ---- ships ashore: at the waterline out from three points of the coast (the first a trawler up a beach)
    for (const q of [[-2300, 1500, 1], [1300, -2100, 0], [2900, 1180, 0]]) {
      const x0 = CX + q[0], z0 = CZ + q[1], l = Math.hypot(q[0], q[1]), dx = q[0] / l, dz = q[1] / l; let d = 0; while (d < 900 && !sea(x0 + dx * d, z0 + dz * d)) d += 2;
      if (d >= 900) continue; const e = q[2] ? -6 : 22, x = x0 + dx * (d + e), z = z0 + dz * (d + e); if (!far(x, z, 40)) continue;
      add({ type: 'wreckship', name: 'ship' + list.length, x, z, r: q[2] ? 14 : 30, rot: rotTo(dx, dz) + (q[2] ? 0.2 : 1.2), kind: q[2], y: q[2] ? Math.max(0.5, hA(x, z)) : 0.4, fixedY: true, noRoad: true });
    }
    // two boat sheds: jetties below the north shore bothy and the peat cutter's hut
    { const a = list[ix.safe2], b = list[ix.safe4]; for (const s of [a, b]) { if (!s) continue; const q = seaNear(s.x, s.z, 420); if (q) jetty(s.name + 'Dock', s, q.dx, q.dz, 440); } }
    // the boats' own jetty at Port Varnock: the harbor wall stands seven metres above the sea, so it is on the low shore north of it
    for (const dz of [-95, -110, -80]) if (jetty('harbourDock', { name: 'harbour', x: CX + 340, z: CZ + dz, r: 0 }, 1, 0, 160, 22)) break;
    // (0.13) caves in the sea cliffs and the hills, and the hermit's hut (caves.js); last, so older places keep their numbers
    if (G.cavesLayout) G.cavesLayout(w, { hA, sea, far, add, CX, CZ, rotTo, list, rough, wetLook });
    // (0.13) the road round Morrow Isle for the garrison's trucks, with a spur up to the station's gate (laid last, so
    // the older roads keep their numbers; f-factions finds the loop by its corners in w.hal0.morrowLoop)
    { const q = list[ix.quarantine]; if (q) {
      const c = Math.cos(q.rot), s = Math.sin(q.rot), Wp = p => [Math.round(q.x + p[0] * c - p[1] * s), Math.round(q.z + p[0] * s + p[1] * c)];
      const L = [[-70, -50], [0, -58], [70, -58], [118, -62], [160, -35], [158, 0], [105, 12], [72, 26], [62, 45], [30, 62], [-30, 62], [-68, 42], [-76, 0]].map(Wp);
      for (let i = 0; i < L.length; i++) tracks.push([L[i], L[(i + 1) % L.length], 0]);
      tracks.push([Wp([0, -42]), L[1], 0]); w.hal0.morrowLoop = L;
    } }
    // (0.13) Range Island and its jetty, toward the main island
    { const r = put('range', 'range', 2700, 2500, 60, 200, { rot: -Math.PI / 4, noRoad: true }, { gap: 20 }); if (r) jetty('rangePier', r, -0.7071, -0.7071, 360, 22); }
    w.opts.tracks = tracks;
    w.hal = { J, Vg, Cp, ix };
    return list;
  }

  // Things that stand on the roads, put there once the roads are laid: three checkpoints and a few burnt-out cars.
  function onRoads(w, api) {
    const mains = w.roads.filter(r => r.kind === 0);
    const dirAt = (rd, i) => { const a = rd.pts[Math.max(0, i - 2)], b = rd.pts[Math.min(rd.pts.length - 1, i + 2)]; return Math.atan2(-(b[0] - a[0]), b[1] - a[1]); };
    const dry = (x, z, R) => { for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; for (const f of [0.5, 1]) { const px = x + Math.cos(a) * R * f, pz = z + Math.sin(a) * R * f; if (w.waterAt(px, pz) > api.hAt(px, pz) - 0.3) return false; } } return true; };
    const on = (type, name, u, v, R, gap, off, extra) => {
      let best = null, bd = 480;
      for (const rd of mains) for (let i = 8; i < rd.pts.length - 8; i++) {
        const p = rd.pts[i], d = Math.hypot(p[0] - CX - u, p[1] - CZ - v); if (d >= bd) continue;
        const rot = dirAt(rd, i), x = p[0] + Math.cos(rot) * off, z = p[1] + Math.sin(rot) * off;
        if (w.survey(x, z, R) > 4 || !dry(x, z, R + 26) || w.sites.some(s => Math.hypot(s.x - x, s.z - z) < (s.type === 'bridge' ? 40 : s.r + gap))) continue;
        bd = d; best = { x, z, rot };
      }
      if (best) w.sites.push(Object.assign({ type, name, x: best.x, z: best.z, r: R, rot: best.rot, y: 0, biome: api.biomeAt(best.x, best.z), onRoad: true }, extra));
    };
    on('checkpoint', 'cpNeck', 2560, 900, 11, 90, 0); on('checkpoint', 'cpHill', -150, 1050, 11, 110, 0); on('checkpoint', 'cpNorth', 300, -820, 11, 110, 0);
    let k = 0; for (const q of [[-900, 1350], [1250, 330], [-350, -1250], [-1900, -350], [1300, -420], [-1500, 900]]) on('wreck', 'wreck' + (++k), q[0], q[1], 4, 60, k % 2 ? 6 : -6, {});
    // (0.15) the new places, after every older one (places015.js)
    if (G.places15) G.places15(w, api);
  }

  // ---------------------------------------------------------------- the marked spots
  function spotsOf(w) {
    const S = w.solids, grid = w.solidGrid, V = G.V, CELL = G.CELL, named = n => w.sites.find(s => s.name === n);
    const at = (s, lx, lz) => { const c = Math.cos(s.rot), sn = Math.sin(s.rot); return [s.x + lx * c - lz * sn, s.z + lx * sn + lz * c]; };
    const yawTo = (dx, dz) => Math.atan2(dx, -dz);                // yaw 0 faces -z; forward = (sin yaw, 0, -cos yaw)
    const face = (s, lx, lz) => { const c = Math.cos(s.rot), sn = Math.sin(s.rot); return yawTo(lx * c - lz * sn, lx * sn + lz * c); };   // the yaw that looks along (lx, lz) of a place's own frame
    // is any solid box within pad of (x, z), anywhere between heights y0 and y1?
    const hit = (x, z, pad, y0, y1) => {
      const bl = grid.get(((z / 16) | 0) * G.GW + ((x / 16) | 0)); if (!bl) return false;
      for (let q = 0; q < bl.length; q++) { const o = bl[q]; if (S[o + 7] <= y0 || S[o + 6] >= y1) continue; const dx = x - S[o], dz = z - S[o + 1], c = S[o + 4], s = S[o + 5]; if (Math.abs(dx * c + dz * s) <= S[o + 2] + pad && Math.abs(-dx * s + dz * c) <= S[o + 3] + pad) return true; }
      return false;
    };
    // somewhere to stand out of doors: dry, not steep, on the ground itself, nothing solid within pad (nor a roof overhead)
    const stand = (x, z, pad) => { const h = w.heightAt(x, z); return w.waterAt(x, z) < h - 0.05 && w.slopeAt(x, z) < 0.45 && Math.abs(w.floorAt(x, z, h + 1) - h) < 0.05 && !hit(x, z, pad, h + 0.2, h + 30); };
    const apart = (list, x, z, d) => list.every(p => Math.hypot(p.x - x, p.z - z) >= d);
    // nothing grows on a marked spot: plants are cleared for a few metres round it (they are put in later, chunk by chunk)
    const clearAt = (x, z, R) => { for (let vz = Math.max(0, Math.floor((z - R) / CELL)); vz <= Math.min(V - 1, Math.ceil((z + R) / CELL)); vz++) for (let vx = Math.max(0, Math.floor((x - R) / CELL)); vx <= Math.min(V - 1, Math.ceil((x + R) / CELL)); vx++) if (Math.hypot(vx * CELL - x, vz * CELL - z) <= R) w.clear[vz * V + vx] = 255; };
    const sp = {}, dock = named('landing'), camp = named('camp');

    // the jetty: on the planks at its land end, looking inland
    { const p = at(dock, 0, -4.5); sp.jetty = { x: p[0], z: p[1], yaw: face(dock, 0, -1) }; }

    // the safehouses: each hut's middle, the way its door faces, the door itself, and four places to stand in front of it
    const hutSpot = (s, h, name, key) => {
      const c = Math.cos(h.yaw), sn = Math.sin(h.yaw), hl = (lx, lz) => at(s, h.x + lx * c - lz * sn, h.z + lx * sn + lz * c);
      const fx = -sn, fz = c, mid = hl(0, 0), door = hl(0, h.d / 2), yaw = face(s, fx, fz), spawns = [];
      const want = [[-0.9, 1.7], [0.9, 1.7], [-0.9, 3.2], [0.9, 3.2]], more = [];
      for (let lz = 1.7; lz <= 6.5; lz += 1.5) for (const lx of [-0.9, 0.9, -2.4, 2.4, -3.9, 3.9]) more.push([lx, lz]);
      for (const q of want.concat(more)) { if (spawns.length >= 4) break; const p = hl(q[0], h.d / 2 + q[1]); if (stand(p[0], p[1], 0.45) && apart(spawns, p[0], p[1], 1.2)) spawns.push({ x: p[0], z: p[1], yaw }); }
      if (!spawns.length) spawns.push({ x: door[0], z: door[1], yaw });
      // (the yaw of the hut itself, for telling whether a point is inside it)
      return { key, name, x: mid[0], z: mid[1], yaw: Math.atan2(Math.sin(s.rot + h.yaw), Math.cos(s.rot + h.yaw)), face: yaw, w: h.w, d: h.d, door: { x: door[0], z: door[1] }, spawns };
    };
    sp.safehouses = [hutSpot(dock, dock.hut, 'Jetty Hut', 'landing')];
    for (const s of w.sites) if (s.type === 'safehouse') sp.safehouses.push(hutSpot(s, s.hut, s.title, s.name));
    sp.safehouse = sp.safehouses[0];

    // the cars: one on the camp track a little way up from the jetty, and one beside each of eleven other places
    const cars = sp.cars = [];
    { const toCamp = w.roads[0].pts; let best = null, bs = 1e9, run = 0;
      for (let i = 1; i < toCamp.length - 1 && run < 34; i++) {
        run += Math.hypot(toCamp[i][0] - toCamp[i - 1][0], toCamp[i][1] - toCamp[i - 1][1]); if (run < 7) continue;
        const a = toCamp[i - 1], b = toCamp[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
        for (const side of [1.4, -1.4, 0]) {
          const x = toCamp[i][0] - uz * side, z = toCamp[i][1] + ux * side;
          if (Math.hypot(x - sp.jetty.x, z - sp.jetty.z) > 40 || !stand(x, z, 2.4)) continue;
          const sc = w.slopeAt(x, z) + Math.abs(run - 16) * 0.004; if (sc < bs) { bs = sc; best = { x, z, yaw: yawTo(ux, uz) }; }
        }
      }
      if (!best) { const p = toCamp[Math.min(toCamp.length - 1, 6)], q = toCamp[Math.min(toCamp.length - 1, 8)]; best = { x: p[0], z: p[1], yaw: yawTo(q[0] - p[0], q[1] - p[1]) }; }
      cars.push(best); }
    const park = (s, R0, R1) => { if (!s) return;
      let best = null, bs = 1e9;
      for (let R = R0; R <= R1; R += 3) for (let k = 0; k < 20; k++) { const a = k / 20 * 6.2832 + R * 0.21, x = s.x + Math.cos(a) * R, z = s.z + Math.sin(a) * R;
        if (!stand(x, z, 2.6) || !apart(cars, x, z, 8)) continue; const sc = w.slopeAt(x, z) * 10 + (R - R0) * 0.02 - (w.roadMask[Math.round(z / CELL) * V + Math.round(x / CELL)] > 60 ? 0.6 : 0); if (sc < bs) { bs = sc; best = { x, z, yaw: a }; } }
      if (best) cars.push(best); };
    for (const s of w.sites) if (s.type === 'safehouse') park(s, 9, 18);
    for (const n of ['hesk', 'sandvoe', 'keld']) park(named(n), 40, 52);
    park(named('varnock'), 84, 96); park(named('garrison'), 58, 72); park(named('mine'), 90, 104);
    for (const n of ['airstrip', 'tolvick', 'radar']) if (cars.length < 12) park(named(n), n === 'airstrip' ? 146 : n === 'radar' ? 28 : 42, n === 'airstrip' ? 160 : n === 'radar' ? 40 : 54);

    // the villages of the islanders: eight places each to stand out of doors, round the well and between the houses
    const standsOf = (s, RS, n) => { const out = [];
      for (let k = 0; k < n; k++) for (let t = 0; t < 8; t++) { const R = RS[(k + t) % RS.length], a = (k + 0.5) / n * 6.2832 + (t % 3 - 1) * 0.2, p = at(s, Math.cos(a) * R, Math.sin(a) * R); if (stand(p[0], p[1], 0.6) && apart(out, p[0], p[1], 3)) { out.push({ x: p[0], z: p[1] }); break; } }
      for (const R of RS.slice().sort((a, b) => a - b)) for (let k = 0; k < 10 && out.length < n; k++) { const a = k / 10 * 6.2832 + R * 0.37, p = at(s, Math.cos(a) * R, Math.sin(a) * R); if (stand(p[0], p[1], 0.6) && apart(out, p[0], p[1], 3)) out.push({ x: p[0], z: p[1] }); }
      return out; };
    sp.villages = [];
    for (const q of [['hesk', 'Hesk'], ['sandvoe', 'Sandvoe'], ['keld', 'Keld']]) { const s = named(q[0]); if (s) sp.villages.push({ key: q[0], name: q[1], x: s.x, z: s.z, r: s.r, n: 8, stand: standsOf(s, [5, 13, 8, 19, 6, 15, 9.5, 23], 8) }); }
    for (const s of w.sites) if (s.type === 'farm' && s.folk) sp.villages.push({ key: s.name, name: '', x: s.x, z: s.z, r: 24, n: s.folk, stand: standsOf(s, [6, 10, 14, 8, 12], 5) });
    sp.village = sp.villages[0];

    // where the smugglers stand. Each place: its posts (a man looks outward from his), and how many men hold it when
    // one player is on the island on Normal.
    const ring = (s, radii, per, max, gap) => { const out = [];
      for (const R of radii) for (let k = 0; k < per && out.length < max; k++) { const a = (k + R * 0.37) / per * 6.2832, p = at(s, Math.cos(a) * R, Math.sin(a) * R); if (stand(p[0], p[1], 0.55) && apart(out, p[0], p[1], gap)) out.push({ x: p[0], z: p[1], yaw: yawTo(p[0] - s.x, p[1] - s.z) }); }
      return out; };
    const campPosts = s => { const out = [], want = [[-3.5, 12.1], [3.5, 12.1], [-8.3, 5.2], [8.3, 5.2], [-10.8, 7.6], [10.8, 7.6], [2.6, 1.8], [0, -6.2]];
      for (const R of [17, 21, 13, 25]) for (let k = 0; k < 8; k++) { const a = (k + (R === 21 ? 0.5 : 0)) / 8 * 6.2832 + 0.39; want.push([Math.cos(a) * R, Math.sin(a) * R]); }
      for (const q of want) { if (out.length >= 10) break; const p = at(s, q[0], q[1]); if (stand(p[0], p[1], 0.55) && apart(out, p[0], p[1], 4)) out.push({ x: p[0], z: p[1], yaw: yawTo(p[0] - s.x, p[1] - s.z) }); }
      return out; };
    const cpPosts = s => { const out = [];
      for (const q of [[-2.6, 3.2], [2.6, -3.2], [-5.5, 7.6], [5.2, 7.4], [-7.5, -6], [8.5, -6.5], [0, 12], [0, -12]]) { const p = at(s, q[0], q[1]); if (stand(p[0], p[1], 0.55) && apart(out, p[0], p[1], 3)) out.push({ x: p[0], z: p[1], yaw: face(s, 0, q[1] >= 0 ? 1 : -1) }); }
      return out.length ? out : ring(s, [13, 16], 8, 6, 4); };
    sp.foes = [];
    const hold = (key, name, base, posts) => { const s = named(key); if (s && posts(s).length) sp.foes.push({ key, name, x: s.x, z: s.z, r: s.r, base, posts: posts(s) }); };
    hold('camp', 'Smuggler camp', 8, campPosts);
    hold('cpHill', 'Checkpoint', 3, cpPosts); hold('cpNeck', 'Checkpoint', 3, cpPosts); hold('cpNorth', 'Checkpoint', 3, cpPosts);
    hold('gannet', 'Gannet Head', 5, campPosts);
    hold('tolvick', 'Tolvick', 8, s => ring(s, [6, 14, 22, 30, 37], 8, 14, 7));
    hold('varnock', 'Port Varnock', 7, s => ring(s, [10, 24, 38, 52, 66], 10, 14, 10));
    hold('harbour', 'Port Varnock harbor', 5, s => ring(s, [12, 26, 40, 54], 10, 10, 9));
    // Stage 3: the garrison, holdouts still on duty. Their places come after the smugglers' eight (so that everything
    // numbered by place stays as it was). side 1 = garrison; border = a place that can change hands; up = a post up a
    // tower (metres above the ground there); mg = the first post is a machine gunner; noStock = no stockpile there.
    const gar = (key, name, base, posts, x) => { const s = named(key); if (!s) return; const P = posts(s); if (P.length) sp.foes.push(Object.assign({ key, name, x: s.x, z: s.z, r: s.r, base, posts: P, side: 1 }, x || {})); };
    const loc = (s, L) => { const out = []; for (const q of L) { const p = at(s, q[0], q[1]); if (q[4] || (stand(p[0], p[1], 0.5) && apart(out, p[0], p[1], 2.2))) out.push({ x: p[0], z: p[1], yaw: face(s, q[2], q[3]), up: q[4] || 0 }); } return out; };
    gar('garrison', 'Garrison Base', 10, s => ring(s, [16, 28, 40, 52], 8, 14, 8), { alarm: 1 });
    gar('airstrip', 'The Airstrip', 8, s => ring(s, [30, 60, 90, 120], 8, 12, 12), { alarm: 1 });
    gar('restricted', 'Restricted Area', 6, s => loc(s, [[-6, 86, 0, 1], [6, 86, 0, 1], [-88, -66, -1, -1, 7.9], [88, -66, 1, -1, 7.9], [-88, 66, -1, 1, 7.9], [88, 66, 1, 1, 7.9], [-40, 88, 0, 1], [40, 88, 0, 1], [-108, 20, -1, 0], [108, -20, 1, 0]]), { noStock: 1, alarm: 1, fence: 1 });
    for (let k = 1; k <= 6; k++) gar('bunker' + k, 'Bunker', 2, s => loc(s, [[0, 4.0, 0, 1], [3.2, -5.6, 0, -1], [-5.4, 0.6, -1, 0], [5.4, 0.6, 1, 0]]), { noStock: 1, mg: 1, border: k === 6 ? 1 : 0 });
    for (let k = 1; k <= 3; k++) gar('gunpit' + k, 'Gun Pit', 2, s => ring(s, [6, 9], 6, 4, 3), { noStock: 1 });
    for (let k = 1; k <= 4; k++) gar('tower' + k, 'Watchtower', 1, s => [{ x: s.x, z: s.z, yaw: 0, up: 6.5 }], { noStock: 1 });
    // (0.8) the two islands that are held. isle = no truck can come to their help; late = their stores are put down after
    // everything older, so that what a save says about crates still fits; gun = where the mounted gun stands and which way it looks.
    gar('quarantine', 'Quarantine Station', 14, s => loc(s, [[2, -35, 0, -1], [-43, -35, 0, -1, 5.7], [0, -11, 0, -1], [-4, -36, 0, -1], [43, -35, 0, -1, 5.7], [-30, -15, -1, 0], [43, 33, 1, 1, 5.7], [26, -16, 1, 0], [4, 29, 0, 1], [0, -4, 0, -1, 0.13], [-30, 30, -1, 1], [-8, 0, 1, 0, 0.13], [30, 30, 1, 1], [10, 0, -1, 0, 3.73], [-12, -4, 0, -1, 3.73], [17, -4, 1, 0, 7.33], [-17, 4, -1, 0, 7.33], [100, -20, 1, 0], [118, -24, 0, -1], [-42, 12, -1, 0]]), { isle: 1, late: 1 });
    gar('fortrock', 'Fort Rock', 6, s => loc(s, [[-39.3, 0, -1, 0], [5, 5, 0, 1, 11.2], [20.5, 19, 1, 1, 5.2], [20.5, -19, 1, -1, 5.2], [-3, 2, 0, -1], [-6, -12, 0, -1], [19, 0, 1, 0, 5.2], [-12, 6, -1, 0]]), { isle: 1, late: 1, side: 0, mg: 1, gun: [-39.95, 0, -1, 0] });
    // (0.13) the test range on Range Island: the hardest men left on Haldrey (tough), and their alarm brings them all
    gar('range', 'Test Range', 12, s => loc(s, [[2, -42, 0, -1], [-51, -41, 0, -1, 5.7], [-30, -15, 0, 1], [51, 41, 1, 1, 5.7], [30, -16, 0, 1], [-42, 8, 1, 0], [-20, 25, 0, 1], [51, -41, 0, -1, 5.7], [25, 26, 1, 0], [0, -10, 0, -1], [-4, -42, 0, -1], [45, -30, 1, 0], [-48, 30, -1, 0], [10, 40, 0, 1], [-10, 2, -1, 0], [-8, -31, 0, 1]]), { isle: 1, late: 1, tough: 1, alarm: 1 });
    // (0.15) the men at the new places (places015.js: s.posts15, each with the height of the floor it is on), after
    // every older place so each keeps its number. stock15 = its stockpile is put down after all the older loot.
    const p15 = s => (s.posts15 || []).map(p => { const up = p.y - (w.surfAt ? w.surfAt(p.x, p.z) : w.heightAt(p.x, p.z)); return { x: p.x, z: p.z, yaw: p.yaw, up: Math.abs(up) < 0.4 ? 0 : up }; });
    gar('deepbunker1', 'Deep Bunker', 5, p15, { noStock: 1, v15: 1 });
    gar('freighter', 'Beached Freighter', 5, p15, { noStock: 1, v15: 1, side: 0 });
    gar('whaling', 'Whaling Station', 10, s => { const c = named('catcher'); return p15(s).concat(c ? p15(c) : []); }, { noStock: 1, stock15: 1, v15: 1, side: 0, isle: 1 });
    gar('hillcamp1', 'Hill Camp', 6, campPosts, { noStock: 1, stock15: 1, v15: 1, side: 0 });
    // (0.26) Corvane's cleaners on the oil rig. shortcut: this is place 31, the last bit of the 32-bit masks (f-factions.js); one more place needs wider ones
    gar('oilrig', 'The Oil Rig', 11, p15, { noStock: 1, v15: 1, isle: 1, tough: 1, alarm: 1, who: 'Corvane\'s cleaners' });
    for (const f of sp.foes) { f.side = f.side | 0; if (f.key === 'cpNorth' || f.key === 'tolvick') f.border = 1; }
    sp.camp = sp.foes[0];

    for (const p of [sp.jetty].concat(cars)) clearAt(p.x, p.z, p === sp.jetty ? 6 : 7);
    for (const h of sp.safehouses) for (const p of h.spawns) clearAt(p.x, p.z, 6);
    for (const v of sp.villages) for (const p of v.stand) clearAt(p.x, p.z, 5);
    for (const f of sp.foes) for (const p of f.posts) clearAt(p.x, p.z, 5);

    // what the map names, and how near a player must come before it does (r). kind: s safehouse, v village, t town,
    // m military or industrial, h smugglers hold it, n a natural feature (named as soon as the map there is filled in).
    const places = sp.places = [];
    const mark = (name, kind, key, r, x, z) => { const s = key ? named(key) : null; if (key && !s) return; places.push({ name, kind, x: s ? s.x : x, z: s ? s.z : z, r }); };
    for (const h of sp.safehouses) places.push({ name: h.name, kind: 's', x: h.x, z: h.z, r: 0, safe: sp.safehouses.indexOf(h) });
    mark('Hesk', 'v', 'hesk', 110); mark('Sandvoe', 'v', 'sandvoe', 110); mark('Keld', 'v', 'keld', 110); mark('Tolvick', 'h', 'tolvick', 130);
    mark('Port Varnock', 'h', 'varnock', 190); mark('Smuggler Camp', 'h', 'camp', 90); mark('Lighthouse', 'h', 'lighthouse', 150);
    mark('Checkpoint', 'h', 'cpHill', 80); mark('Checkpoint', 'h', 'cpNeck', 80); mark('Checkpoint', 'h', 'cpNorth', 80);
    mark('The Mine', 'm', 'mine', 170); mark('The Airstrip', 'm', 'airstrip', 220); mark('Garrison Base', 'm', 'garrison', 140); mark('Radar Station', 'm', 'radar', 110);
    mark('Restricted Area', 'm', 'restricted', 260); mark('Quarantine Station', 'm', 'quarantine', 520); mark('Fort Rock', 'n', 'fortrock', 0);
    mark('Skarn Bay', 'n', null, 0, CX + 1180, CZ + 10); mark('Gannet Head', 'n', null, 0, CX + 2900, CZ + 900); mark('Ward Fell', 'n', null, 0, w.hal0.fell.x, w.hal0.fell.z + 110);
    mark('Arn Wood', 'n', null, 0, CX - 1800, CZ + 80); mark('Dunmore Moss', 'n', null, 0, CX - 1750, CZ + 1350); mark('Morrow Isle', 'n', null, 0, CX - 3540, CZ + 60); if (w.hal0.causeway) { const c = w.hal0.causeway; mark('Morrow Causeway (low tide)', 'n', null, 0, (c.ax + c.bx) / 2, c.z + 50); } mark('The Stacks', 'n', null, 0, CX + 2500, CZ - 1880);

    // (stage 3) the garrison's small places, named on the map once found. They come last, so older maps still fit.
    for (const f of sp.foes) if (f.side && /^(bunker|gunpit|tower)/.test(f.key)) places.push({ name: f.name, kind: 'g', x: f.x, z: f.z, r: 70 });
    // (0.13) the caves and the hermit's hut, named once someone has been near
    for (const s of w.sites) if (s.type === 'cave' || s.type === 'hermit') places.push({ name: s.title, kind: 'n', x: s.x, z: s.z, r: 50 });
    { const s = named('range'); if (s) { places.push({ name: 'Test Range', kind: 'm', x: s.x, z: s.z, r: 260 }); places.push({ name: 'Range Island', kind: 'n', x: CX + 2700, z: CZ + 2380, r: 0 }); } }
    // (0.15) the new places, named once found
    for (const q of [['deepbunker1', 'g', 70], ['deepbunker2', 'g', 70], ['freighter', 'h', 160], ['whaling', 'h', 220], ['quarry', 'm', 120], ['hillcamp1', 'h', 90], ['hillcamp2', 'n', 0], ['mast2', 'm', 80]]) { const s = named(q[0]); if (s) places.push({ name: s.title, kind: q[1], x: s.x, z: s.z, r: q[2] }); }
    if (named('whaling')) places.push({ name: 'Whaling Isle', kind: 'n', x: CX - 400, z: CZ - 3120, r: 0 });
    // you can go anywhere the world reaches
    sp.bounds = { x0: 24, z0: 24, x1: G.WORLD - 24, z1: G.WORLD - 24 };
    sp.mid = { x: CX, z: CZ };
    return sp;
  }

  // ---------------------------------------------------------------- the checksum
  // A hash of the ground and water heights (every bit of them), the solid boxes (how many, and each number to the
  // nearest centimetre) and the sites (kind, and place to the nearest metre). 16 hex digits.
  function checksum(w) {
    let a = 0x811C9DC5 | 0, b = 0x9E3779B9 | 0;
    const add = v => { a = Math.imul(a ^ v, 16777619); b = Math.imul(b ^ (v + (b << 6) + (b >>> 2)), 0x85EBCA6B); b ^= b >>> 13; };
    for (const arr of [w.H, w.W]) { const u = new Uint32Array(arr.buffer, arr.byteOffset, arr.length); add(u.length); for (let i = 0; i < u.length; i++) add(u[i]); }
    add(w.solids.length); for (let i = 0; i < w.solids.length; i++) add(Math.round(w.solids[i] * 100) | 0);
    add(w.sites.length); for (const s of w.sites) { for (let i = 0; i < s.type.length; i++) add(s.type.charCodeAt(i)); add(Math.round(s.x) | 0); add(Math.round(s.z) | 0); }
    const fin = h => { h ^= h >>> 16; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16; return (h >>> 0).toString(16).padStart(8, '0'); };
    return fin(a) + fin(b);
  }
  G.worldChecksum = checksum;

  // ---------------------------------------------------------------- making it
  // Generates Haldrey. progress(fraction, label) is awaited between steps, as world.generate does.
  // The result is an ordinary generated G.World with two extras: world.spots (where things are: see spotsOf) and
  // world.checksum. While it works the Detail setting is held at 1, because detail changes what is built.
  G.makeHaldrey = async function (progress) {
    progress = progress || (async () => {});
    const st = G.settings || (G.settings = {}), had = Object.prototype.hasOwnProperty.call(st, 'detail'), was = st.detail;
    st.detail = 1;
    try {
      const w = new G.World(G.HALDREY.seed, { area: 7680, chain: ['forest', 'moor', 'coast'], th: [0.50, 0.70], tier: 1, biomes: BIOMES, only: layout, clim, shape, onRoads, mapSize: 1024 });
      await w.generate(progress);
      await progress(0.95, 'Marking the island');
      w.spots = spotsOf(w);
      w.checksum = checksum(w);
      await progress(1, 'Ready');
      return w;
    } finally { if (had) st.detail = was; else delete st.detail; }
  };
  G.HALDREY.mid = { x: CX, z: CZ };
})(window.G);
