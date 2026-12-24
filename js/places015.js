'use strict';
// Greyline, Forgotten - (0.15) new places: two deep bunkers dug under the moor (one still held by the garrison), a
// freighter driven up on the rocks that you can go through deck by deck, the old whaling station on Whaling Isle with
// a whale catcher sunk off its slipway and a light on the island's point, a quarry, and small spots: two camps in the
// hills, two hunting cabins, three high seats and a second radio mast.
//
// Every one of them is put down after everything older (G.places15, called at the very end of haldrey.js onRoads), and
// marked v15, so the crates, doors, men and lamps of the older places keep their numbers and old saves still fit. Their
// loot is put down last of all (f-loot.js): s.caches15 = [{ x, z, yh, kind, fl, tale, gun }], where yh is a height just
// above the floor the thing stands on. s.posts15 = [{ x, z, y, yaw }]: where the men stand (haldrey.js spotsOf).
(function (G) {
  const BUILD = G.SITE_BUILD, NS = { solid: false };
  const S0 = () => G._site, CC = () => G._site.C;
  const HULL = [104, 56, 44], HULLB = [46, 46, 48], RUST = [132, 82, 52], DECK = [96, 84, 70], WHT = [176, 170, 156], IN = [96, 62, 48], IN2 = [78, 70, 62];
  const CONC = [140, 140, 132], CONCD = [96, 96, 90], STEEL = [92, 98, 100], DK = [40, 40, 40], BONE = [214, 206, 184], BRICK = [128, 70, 54], YEL = [168, 132, 52];
  const SHED = { wall: [124, 116, 104], trim: [84, 80, 74], roof: 'gable', roofCol: [128, 86, 62], floor: [104, 98, 88] };

  // run fn with the builder's ground raised by ly (things put down inside it stand at that height)
  const atY = (B, ly, fn) => { B.oy += ly; try { fn(); } finally { B.oy -= ly; } };
  // a slab of floor from x0 to x1 and z0 to z1 with its top at ly, holes cut in it ([x0, x1, z0, z1] each)
  function slab(B, x0, x1, z0, z1, ly, th, col, holes, o) {
    const zs = [z0, z1]; for (const h of holes || []) for (const v of [h[2], h[3]]) if (v > z0 && v < z1) zs.push(v);
    zs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < zs.length; k++) {
      const a = zs[k], b = zs[k + 1]; if (b - a < 0.01) continue; const m = (a + b) / 2; let xs = [[x0, x1]];
      for (const h of holes || []) if (m > h[2] && m < h[3]) { const nx = []; for (const [p, q] of xs) { if (h[1] <= p || h[0] >= q) { nx.push([p, q]); continue; } if (h[0] > p) nx.push([p, h[0]]); if (h[1] < q) nx.push([h[1], q]); } xs = nx; }
      for (const [p, q] of xs) if (q - p > 0.01) B.box((p + q) / 2, ly - th, m, (q - p) / 2, th, (b - a) / 2, col, Object.assign({ bottom: 1 }, o || {}));
    }
  }
  // a lamp that is always lit, in a room of its own
  const lamp = (B, lx, ly, lz, hx, hz, h) => {
    B.light(lx, ly + h - 0.35, lz, 'lamp', { rad: 8, quiet: 1, always: 1, room: B.room(lx, lz, hx, hz, ly - 0.4, ly + h + 0.1, 0, 0, 0) });
    B.box(lx, ly + h - 0.5, lz, 0.1, 0.22, 0.1, [214, 196, 120], { solid: false, e: 255 });
  };
  // world point of a place's own (lx, lz), and the yaw (0 faces -z) of its own direction (dx, dz)
  const W = (s, lx, lz) => { const c = Math.cos(s.rot), n = Math.sin(s.rot); return [s.x + lx * c - lz * n, s.z + lx * n + lz * c]; };
  const yawOf = (s, dx, dz) => { const c = Math.cos(s.rot), n = Math.sin(s.rot); return Math.atan2(dx * c - dz * n, -(dx * n + dz * c)); };
  const post = (s, lx, lz, y, dx, dz) => { const p = W(s, lx, lz); (s.posts15 || (s.posts15 = [])).push({ x: p[0], z: p[1], y, yaw: yawOf(s, dx, dz) }); };
  const cache = (s, lx, lz, yh, o) => { const p = W(s, lx, lz); (s.caches15 || (s.caches15 = [])).push(Object.assign({ x: p[0], z: p[1], yh, yaw: s.rot }, o)); };

  G.P15 = { atY, slab, lamp, W, yawOf, post, cache };                                // (the ships and rigs of 0.26 use them too: places026.js)

  // ---------------------------------------------------------------- where they go
  G.places15 = function (w, api) {
    const M = G.HALDREY.mid || { x: 4296, z: 4096 }, CX = M.x, CZ = M.z, V = G.V, CELL = G.CELL;
    const hA = (x, z) => w.heightAt(x, z), wet = (x, z) => w.waterAt(x, z) > hA(x, z) - 0.3;
    const rotTo = (dx, dz) => Math.atan2(-dx, dz);
    const road = (x, z, R) => { for (let a = 0; a < 8; a++) for (const f of [0, 0.5, 1]) { const px = x + Math.cos(a * 0.785) * R * f, pz = z + Math.sin(a * 0.785) * R * f; if (w.roadMask[Math.round(pz / CELL) * V + Math.round(px / CELL)] > 60) return true; } return false; };
    const clear = (x, z, R, gap) => w.sites.every(s => Math.hypot(s.x - x, s.z - z) > (s.type === 'bridge' || s.type === 'falls' ? 30 : (s.r || 12)) + R + gap);
    const dry = (x, z, R) => { for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; for (const f of [0.5, 1]) if (wet(x + Math.cos(a) * R * f, z + Math.sin(a) * R * f)) return false; } return !wet(x, z); };
    // the flattest dry spot within S of (CX + u, CZ + v), off the roads and clear of every place
    const fit = (u, v, R, S, o) => {
      o = o || {}; let best = null, bs = 1e9;
      for (let rr = 0; rr <= S; rr += 15) { const n = rr ? Math.max(6, Math.round(rr / 10)) : 1;
        for (let k = 0; k < n; k++) { const a = k / n * 6.2832 + rr * 0.017, x = CX + u + Math.cos(a) * rr, z = CZ + v + Math.sin(a) * rr;
          if (hA(x, z) < (o.low || 4) || !clear(x, z, R, o.gap === undefined ? 40 : o.gap) || !dry(x, z, R + 10) || road(x, z, R + 4)) continue;
          const sc = w.survey(x, z, o.sv || R) * 2 + rr * 0.01 - (o.high ? hA(x, z) * 0.05 : 0); if (sc < bs && w.survey(x, z, o.sv || R) < (o.rough || 3.5)) { bs = sc; best = { x, z }; } } }
      return best;
    };
    const add = s => { s.v15 = 1; s.y = s.y || 0; s.biome = s.biome || api.biomeAt(s.x, s.z); w.sites.push(s); return s; };
    const put = (type, name, u, v, R, S, extra, o) => { const p = fit(u, v, R, S, o); if (!p) return null; return add(Object.assign({ type, name, x: p.x, z: p.z, r: R, rot: (o && o.rot) || 0 }, extra)); };

    // ---- the deep bunkers: under level moor, the second (empty) one near The Airstrip
    put('deepbunker', 'deepbunker1', -2000, -200, 14, 260, { men: 1, title: 'Deep Bunker' }, { sv: 40, rough: 3, gap: 70 });
    put('deepbunker', 'deepbunker2', -750, -1450, 14, 260, { men: 0, title: 'Deep Bunker' }, { sv: 40, rough: 3, gap: 70 });

    // ---- the freighter: up a gentle stretch of open shore, well away from everyone, bow on the rocks
    { let best = null, bs = -1e9;
      for (let k = 0; k < 180; k++) {
        const an = k / 180 * 6.2832, dx = Math.cos(an), dz = Math.sin(an); let d = 600; while (d < 4200 && !wet(CX + dx * d, CZ + dz * d)) d += 3;
        if (d >= 4200) continue; const x = CX + dx * d, z = CZ + dz * d;
        const in30 = hA(x - dx * 30, z - dz * 30), in60 = hA(x - dx * 60, z - dz * 60), out30 = hA(x + dx * 30, z + dz * 30), out60 = hA(x + dx * 60, z + dz * 60);
        if (in30 > 6 || in30 < 0.8 || in60 > 14 || out30 > -1 || out30 < -7 || out60 > -2) continue;
        if (!clear(x, z, 45, 260)) continue;
        let side = 0; for (const f of [-1, 1]) { const ex = -dz * f, ez = dx * f; if (wet(x + ex * 40, z + ez * 40)) side++; }
        const sc = -Math.abs(in30 - 2.5) - Math.abs(out30 + 3.5) * 0.6 + side;
        if (sc > bs) { bs = sc; best = { x, z, dx, dz }; }
      }
      if (best) {
        // the ship's long way runs 35 degrees off straight up the beach; its middle stands out in the water
        const f = 0.61, c = Math.cos(f), n = Math.sin(f), ax = -best.dx * c + best.dz * n, az = -best.dx * n - best.dz * c;
        const x = best.x + best.dx * 20, z = best.z + best.dz * 20, rot = rotTo(ax, az);
        // which of its sides (local x) faces the shore
        const sx = Math.cos(rot), sz = Math.sin(rot), shore = (sx * -best.dx + sz * -best.dz) > 0 ? 1 : -1;
        add({ type: 'freighter', name: 'freighter', x, z, rot, r: 36, y: 0, fixedY: true, noRoad: true, shore, title: 'Beached Freighter' });
      } }

    // ---- Whaling Isle (its shape is in haldrey.js): the station on the shore facing Haldrey, the catcher sunk off it,
    // and a light on the far point
    { const IX = CX - 400, IZ = CZ - 3050; let zs = IZ; while (zs < IZ + 600 && !wet(IX, zs)) zs += 2;
      const sx = IX, sz = zs - 48;
      add({ type: 'whaling', name: 'whaling', x: sx, z: sz, rot: 0, r: 40, fixedRot: true, title: 'Whaling Station' });
      let zc = zs; while (zc < zs + 400 && hA(IX + 34, zc) > -2.8) zc += 2;
      add({ type: 'catcher', name: 'catcher', x: IX + 34, z: zc + 4, rot: 2.3, r: 16, y: 0, fixedY: true, noRoad: true });
      let zn = IZ; while (zn > IZ - 600 && !wet(IX + 60, zn)) zn -= 2;
      add({ type: 'lighthouse', name: 'isleLight', x: IX + 60, z: zn + 20, r: 7, rot: 0.4, fixedRot: true }); }

    // ---- the quarry, cut into a hillside; the camps in the hills; the cabins, the high seats and the mast
    put('quarry', 'quarry', -1750, -750, 34, 240, { title: 'Quarry' }, { sv: 30, rough: 4, low: 10, gap: 50 });
    put('camp', 'hillcamp1', -650, -350, 15, 220, { noFlag: true, title: 'Hill Camp' }, { high: 1, gap: 60 });
    put('camp', 'hillcamp2', 400, 1000, 15, 220, { noFlag: true, title: 'Old Camp' }, { high: 1, gap: 60 });
    put('cabin', 'cabin6', -2650, -150, 14, 220, {}, { gap: 50 });
    put('cabin', 'cabin7', 1050, 1650, 14, 220, {}, { gap: 50 });
    put('hide', 'hide4', -1650, 900, 5, 200, {}, { gap: 40 });
    put('hide', 'hide5', 1900, -900, 5, 200, {}, { gap: 40 });
    put('hide', 'hide6', 100, 1650, 5, 200, {}, { gap: 40 });
    put('mast', 'mast2', -1150, -2050, 7, 260, { title: 'Radio Mast' }, { high: 1, gap: 50 });
  };

  // ---------------------------------------------------------------- a deep bunker
  // A concrete blockhouse with a stair going down seven metres, a passage to the barracks and the command room, and an
  // escape stair coming up through a hatch forty metres off.
  BUILD.deepbunker = function (B, s) {
    const w = B.w, y0 = s.y, Y = y0 - 7, P = (lx, lz, y, wd, h) => ({ x: B.wx(lx, lz), z: B.wz(lx, lz), y, w: wd, h });
    const ex = 14, exS = 30; const yt0 = w.surfAt(B.wx(ex, exS + 14), B.wz(ex, exS + 14)), L2 = Math.max(13, (yt0 - Y) * 1.86), exE = exS + L2, ytop = w.surfAt(B.wx(ex, exE), B.wz(ex, exE));
    const main = [P(0, -3.2, y0, 1.1, 2.5), P(0, 0, y0, 1.1, 2.5), P(0, 13, Y, 1.1, 2.5), P(0, 16, Y, 1.2, 2.5), P(0, 22, Y, 1.2, 2.5), P(0, 23, Y, 3.4, 2.8), P(0, 33, Y, 3.4, 2.8)];
    const west = [P(0, 18, Y, 1.1, 2.4), P(-8, 18, Y, 1.1, 2.4), P(-9, 18, Y, 2.8, 2.6), P(-19, 18, Y, 2.8, 2.6)];
    const east = [P(2, 29, Y, 1.0, 2.4), P(ex, 29, Y, 1.0, 2.4), P(ex, exS, Y, 1.0, 2.4), P(ex, exE, ytop, 1.0, 2.4), P(ex, exE + 2.5, ytop, 1.0, 2.4)];
    G.caveCarve(B, [{ pts: main, cap0: false, cap1: true }, { pts: west, cap1: true }, { pts: east, cap1: false }], { kind: 'war', allLid: true });
    // the blockhouse over the stairhead
    const C = CC(), MIL = S0().MIL;
    B.wall(-1.75, -4.6, 1.75, -4.6, 0, 2.7, 0.3, CONC, [{ at: 1.75, w: 1.2, y0: 0, y1: 2.1 }]);
    B.wall(-1.75, 6.8, 1.75, 6.8, -0.4, 3.1, 0.3, CONC, null);
    B.wall(-1.6, -4.6, -1.6, 6.8, -0.4, 3.1, 0.3, CONC, [{ at: 2.2, w: 0.8, y0: 1.6, y1: 1.9 }]);
    B.wall(1.6, -4.6, 1.6, 6.8, -0.4, 3.1, 0.3, CONC, [{ at: 2.2, w: 0.8, y0: 1.6, y1: 1.9 }]);
    B.box(0, 2.7, 1.1, 2.0, 0.35, 6.1, CONCD, { bottom: 1 });
    B.door(0, 0, -4.6, 1.2, 2.1, [70, 78, 70], true, -1, false);
    B.box(0, 0, -6.4, 2.6, 0.12, 1.4, CONC, NS); B.sandbags(-3.2, -5.6, 2.4, 0.5); B.sandbags(3.2, -5.6, 2.4, -0.5); B.sign(2.4, -7.8, 0, true);
    if (s.men) { B.lampPole(-3.4, -3); B.crates(3.6, -2.2, 2); B.powerGen(-3.8, 2.6, 1.57); }
    // the escape hatch: a concrete hood round the top of the stair, its steel lid thrown back
    atY(B, ytop - y0, () => {
      for (const sd of [-1, 1]) B.box(ex + sd * 1.3, -0.3, exE - 2.0, 0.15, 1.2, 4.0, CONC);
      B.box(ex, -0.3, exE - 6.1, 1.45, 1.2, 0.15, CONC);
      B.box(ex + 1.9, 0, exE + 1.2, 0.9, 0.06, 0.9, STEEL, { yaw: 0.3 });
    });
    // inside
    B.under = true;
    atY(B, Y - y0, () => {
      // the command room
      B.table(0, 0, 28, 0, 1.2, 0.7); B.chair(-1.4, 0, 28, Math.PI / 2); B.chair(1.4, 0, 28, -Math.PI / 2); B.box(0, 0.76, 28, 0.9, 0.01, 0.55, [196, 186, 150], NS);
      B.desk(-2.6, 0, 31.5, Math.PI / 2, true); B.locker(2.9, 0, 31.8, -Math.PI / 2); B.locker(2.9, 0, 30.9, -Math.PI / 2);
      B.box(0, 0.9, 32.9, 1.6, 1.1, 0.04, [150, 150, 128], NS); B.box(-2.9, 0, 24.2, 0.4, 1.4, 0.6, STEEL);
      lamp(B, 0, 0, 28, 3.4, 5, 2.8);
      // the barracks at the end of the west passage
      for (const z of [16.2, 19.8]) for (const x of [-12, -15, -18]) B.bunk(x, 0, z, Math.PI / 2);
      B.table(-10.4, 0, 18, 0, 0.5, 0.8); lamp(B, -14, 0, 18, 5, 2.8, 2.6);
      B.crates(-18.4, 18, 2);
      // the escape passage: a rack of tools, an old field telephone
      B.box(ex - 0.85, 0, 29, 0.15, 1.2, 0.7, STEEL); B.box(5, 1.2, 28.1, 0.15, 0.2, 0.08, DK, NS);
      lamp(B, 0, 0, 19.5, 1.2, 3, 2.5);
    });
    B.under = false;
    // what is kept there, and the men
    if (s.men) {
      cache(s, -10.2, 16.0, Y + 0.6, { kind: 'case', fl: 'mil', gun: 'brennan' });
      cache(s, 1.8, 24.6, Y + 0.6, { kind: 'locker', fl: 'mil' });
      cache(s, -10.6, 19.6, Y + 0.6, { kind: 'cache', fl: 'mil', tale: 'Rations for ninety days. The sergeant says the relief will come by sea. The radio has not said a word since the spring.' });
      post(s, -1.2, -7.6, y0, 0, -1); post(s, 1.2, -7.6, y0, 0, -1);
      post(s, 0, 20.5, Y, 0, -1); post(s, -14, 18, Y, 1, 0); post(s, -1.6, 30, Y, 0, -1); post(s, 9, 29, Y, -1, 0);
    } else {
      cache(s, 1.8, 24.6, Y + 0.6, { kind: 'case', fl: 'mil', gun: 'ferret46' });
      cache(s, -10.2, 16.0, Y + 0.6, { kind: 'cache', fl: 'mil' });
      cache(s, -10.6, 19.6, Y + 0.6, { kind: 'cache', fl: 'mil', tale: 'Shelter B: sealed. Water in the lower passage. Whoever reads this: the key to the hatch is on the hook by the stair.' });
    }
    void C; void MIL;
  };

  // ---------------------------------------------------------------- the whaling station
  // +z of its frame faces the sea. The flensing deck and the slipway down into the water, the winch house, the boiler
  // house and its chimney, three oil tanks, two sheds, rails, the manager's house, a pier with a ladder down to the
  // water, a jawbone arch. The smugglers keep their stores here.
  BUILD.whaling = function (B, s) {
    const C = CC(), st = S0().STYLE.coast, w = B.w;
    // the flensing deck, and the slipway in steps down under the sea
    B.box(0, -0.6, 14, 9, 0.8, 9, CONC);
    for (let i = 0; i < 30; i++) { const top = -0.06 - (i + 1) * 0.28, z = 23.7 + i * 1.4; if (s.y + top < -2.2) break; B.box(0, top - 3, z, 6, 3, 0.7, i % 2 ? CONC : CONCD); }
    for (const x of [-2.5, 2.5]) B.box(x, 0.2, 14, 0.12, 0.1, 9, C.wood, NS);
    // the winch house and its drum
    B.house(0, -1, 0, 5, 3.6, SHED, { kind: 'store', stairs: false, bigDoor: true, doorAt: 2.5, lit: false });
    B.cyl(0, 0.4, 3.2, 0.6, 0.2, 10, RUST, NS); B.box(0, 0.2, 3.2, 1.1, 0.6, 0.4, RUST);
    // the boiler house and its brick chimney
    B.house(-16, 2, 0, 8, 6, SHED, { kind: 'store', stairs: false, lit: false });
    B.box(-16, 0, -2.6, 1.0, 15, 1.0, BRICK); B.box(-16, 15, -2.6, 1.15, 0.4, 1.15, [96, 56, 46], NS);
    // the oil tanks: rust on grey, a ladder up the first, a pipe along the top to the boiler house
    for (const q of [[-31, -12], [-31, -2], [-23, -17]]) { B.cyl(q[0], 0, q[1], 3.6, 7, 14, [120, 112, 100]); B.cyl(q[0], 7, q[1], 3.62, 0.3, 14, RUST, NS); }
    B.ladder(-27.25, -12, 0, 7.05, -1, 0);
    B.box(-24.5, 5.5, -2, 3.0, 0.18, 0.18, RUST, NS); B.box(-20.6, 0, -2, 0.12, 5.5, 0.12, RUST, NS);
    // two sheds for the barrels and the bone meal, and the rails from the flensing deck to the first
    B.house(17, -4, 0, 10, 7, SHED, { kind: 'store', stairs: false, bigDoor: true, lit: false });
    B.house(19, -20, 0.2, 8, 6, SHED, { kind: 'store', stairs: false, lit: false });
    for (const x of [7.4, 8.6]) B.box(x, 0, 6, 0.04, 0.08, 9, STEEL, NS); for (let z = -2; z <= 14; z += 1.2) B.box(8, 0, z, 0.9, 0.05, 0.12, C.dark, NS);
    // the manager's house, up the slope behind, and the jawbones by its path
    B.house(-4, -26, 0, 7.2, 5.4, st, { floors: 2, kind: 'home', lit: false });
    for (const sx of [-1, 1]) for (let k = 0; k < 10; k++) { const t = k / 9, x = sx * (1.9 - t * t * 1.7), y = t * 5.2; B.box(6 + x, y, -31, 0.2, 0.6, 0.22, BONE, { solid: k < 2, yaw: sx * 0.2 }); }
    // the pier, along the east side of the slipway, with a ladder down to the boats
    const deep = z => w.heightAt(B.wx(10.5, z), B.wz(10.5, z));
    let zEnd = 22; while (zEnd < 54 && deep(zEnd) > -1.8) zEnd += 2;
    B.box(10.5, -0.3, (16 + zEnd) / 2, 1.4, 0.3, (zEnd - 16) / 2, C.plank, { bottom: 1 });
    for (let z = 18; z <= zEnd; z += 4) for (const x of [9.3, 11.7]) B.box(x, -5, z, 0.14, 5, 0.14, C.wood);
    B.ladder(10.5, zEnd + 0.4, -1.2 - s.y, 0, 0, -1);
    for (let z = 18; z <= zEnd; z += 3) B.box(11.85, 0, z, 0.05, 0.9, 0.05, C.wood, NS); B.box(11.85, 0.85, (16 + zEnd) / 2, 0.04, 0.05, (zEnd - 16) / 2, C.wood, NS);
    // the old harpoon gun on its stand by the pier, chains, barrels, nets, lamps
    B.box(10.5, 0, 17, 0.4, 0.9, 0.4, STEEL); B.box(10.5, 0.9, 17.4, 0.18, 0.18, 1.2, DK, NS);
    for (const q of [[13.5, 2], [14.2, 2.8], [13.2, 3.6], [-9, 9], [-9.6, 9.8]]) B.cyl(q[0], 0, q[1], 0.33, 0.95, 8, [96, 74, 58]);
    B.nets(-8, 16, 0.3); B.lampPole(-6, 6); B.lampPole(7, 22);
    // the smugglers: sandbags at the head of the slipway, a tarp over their stores, a fire drum
    B.sandbags(-4.5, 23, 3, 0); B.sandbags(4.5, 23, 3, 0); B.tarp(-9, -10, 0.2); B.crates(-9, -12, 3); B.drumfire(3, -10);
    // the men and the loot
    post(s, 0, 22, s.y, 0, 1); post(s, 10.5, zEnd - 2, s.y, 0, 1); post(s, -14, 12, s.y, 0, 1); post(s, 22, 6, s.y, 1, 0);
    post(s, -31, -12, s.y + 7, -1, 0.5); post(s, 0, -14, s.y, 0, -1); post(s, -14, -24, s.y, -1, -1); post(s, 26, -14, s.y, 1, -1);
    cache(s, -5.2, -26.2, s.y + 0.9, { kind: 'case', fl: 'civ', gun: 'drover44' });
    cache(s, 18.5, -6, s.y + 0.9, { kind: 'crate', fl: 'sea' });
    cache(s, -16, 4, s.y + 0.9, { kind: 'cache', fl: 'sea', tale: 'Last whale came up the slip in nineteen sixty-one. The company sent a boat for the men and left the rest to rust. Good walls, deep water, nobody looking: Marta says we can use it.' });
  };

  // ---------------------------------------------------------------- the quarry
  // A pit cut into the hill in two benches, a ramp down its east side, the crusher shed and the conveyor up to it, the
  // site office, the powder store, a digger left on the floor of the pit and heaps of stone.
  BUILD.quarry = function (B, s) {
    const w = B.w, H = w.H, V = G.V, CELL = G.CELL, y0 = s.y, C = CC(), MIL = S0().MIL;
    const depth = (lx, lz) => {
      if (Math.abs(lz) > 15 || lx < -22 || lx > 34) return 0;
      let d = lx <= 12 ? 9 : 9 * (34 - lx) / 22;
      if (Math.abs(lz) > 10.5 || lx < -17) d = Math.min(d, 4.5);
      return d;
    };
    const R = 40, c = Math.cos(s.rot), n = Math.sin(s.rot);
    for (let iz = Math.floor((s.z - R) / CELL); iz <= Math.ceil((s.z + R) / CELL); iz++) for (let ix = Math.floor((s.x - R) / CELL); ix <= Math.ceil((s.x + R) / CELL); ix++) {
      const X = ix * CELL - s.x, Z = iz * CELL - s.z, lx = X * c + Z * n, lz = -X * n + Z * c, d = depth(lx, lz); if (d <= 0) continue;
      const i = iz * V + ix, t = y0 - d; if (H[i] > t) H[i] = t;
    }
    // the rock faces of the pit, broken stone along them
    const ROCKS = [[118, 112, 102], [104, 98, 90], [132, 126, 114]];
    for (let lx = -20; lx <= 12; lx += 2.4) for (const sz of [-1, 1]) { const k = (lx * 7 + sz * 3) & 3; B.box(lx, -9, sz * 15.2, 1.3, 9 + (k % 2) * 0.3, 0.6 + k * 0.1, ROCKS[k % 3], { yaw: k * 0.05 }); }
    for (let lz = -14; lz <= 14; lz += 2.4) { const k = (lz * 5) & 3; B.box(-22.2, -9, lz, 0.6 + k * 0.1, 9 + (k % 2) * 0.3, 1.3, ROCKS[k % 3]); }
    for (let i = 0; i < 10; i++) B.box(-14 + (i * 37) % 26, -9, ((i * 13) % 18) - 9, 0.5 + (i % 3) * 0.3, 0.5 + (i % 2) * 0.4, 0.5 + (i % 4) * 0.2, ROCKS[i % 3], { yaw: i });
    // the digger on the pit floor: rusted yellow, its arm down
    atY(B, -9, () => {
      B.box(2, 0, -4, 1.6, 1.0, 2.2, DK); B.box(2, 1.0, -4, 1.5, 1.3, 1.6, YEL); B.box(1.3, 2.3, -4.6, 0.8, 1.2, 0.8, YEL);
      B.box(4.4, 1.6, -4, 1.6, 0.3, 0.3, YEL, { yaw: 1.57 }); B.box(6.2, 0, -4, 0.7, 1.6, 0.5, RUST);
    });
    // stone heaps, the conveyor up from the pit to the crusher, the crusher shed, the office, the powder store
    for (const q of [[22, -24, 3.4, 3], [28, -20, 2.6, 2.4], [-6, -22, 2.8, 2.4]]) B.cyl(q[0], 0, q[1], q[2], 0.3, 10, [132, 128, 120], { cone: q[3] });
    for (let k = 0; k < 7; k++) { const z = -13 - k * 1.8, y = -7 + k * 1.3; B.box(-6, y, z, 0.6, 0.12, 0.95, RUST, NS); B.box(-6, -9, z, 0.08, y + 9, 0.08, RUST, NS); }
    B.house(-6, -26, 0, 7, 5, S0().MIL, { kind: 'store', bigDoor: true, stairs: false, lit: false });
    B.house(10, -24, 0.1, 4.6, 3.6, SHED, { kind: 'office', stairs: false, lit: false });
    B.house(-24, -24, 0.3, 3, 2.6, MIL, { kind: 'guard', stairs: false, lit: false });
    B.sign(16, -18, 0, true); B.fence(-22, -16.5, 6, -16.5, 1.1, C.wood, false);
    cache(s, 3.2, -3, y0 - 9 + 2.6, { kind: 'cache', fl: 'civ', tale: 'Blasting Tuesday and Friday, 11 sharp. Sound the horn three times. Nobody in the pit, nobody on the ramp.' });
  };
})(window.G);
