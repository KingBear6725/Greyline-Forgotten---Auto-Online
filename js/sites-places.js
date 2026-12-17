'use strict';
// Greyline - places on the map: the recipe for building each kind of place (camps, villages, towns, the airfield, factories, the harbour, the dam, the compound, Camp Halyard and the rest).
// Split out of sites.js (which holds the colours, the styles and the geometry builder), so a slip here cannot stop the whole game loading.
(function (G) {
  const { sm, lerp, clamp, V, CELL, CN, CM, CS, NOOPT, SIDE, C, STYLE, MIL, MAT, matE, RUIN, Builder } = G._site;
  // A small open boat hauled out on the shore, bow along +z of its own frame. up = turned over to keep the rain out of it.
  const rowboat = (B, lx, lz, yaw, col, up) => B.at(lx, lz, yaw, 0, () => {
    const NS = { solid: false }, dk = [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7];
    if (up) { B.box(0, 0, -0.2, 0.75, 0.42, 1.7, col, NS); B.box(0, 0.42, -0.2, 0.5, 0.14, 1.5, dk, NS); B.box(0, 0.56, -0.2, 0.05, 0.06, 1.6, C.dark, NS); B.box(0, 0, 1.8, 0.45, 0.36, 0.3, col, NS); }
    else {
      B.box(0, 0, -0.2, 0.7, 0.12, 1.7, dk, NS);                                                      // bottom boards
      for (const sx of [-1, 1]) B.box(sx * 0.72, 0, -0.2, 0.05, 0.5, 1.7, col, NS);                   // sides
      B.box(0, 0, -1.9, 0.72, 0.5, 0.05, col, NS);                                                    // transom
      for (const sx of [-1, 1]) B.box(sx * 0.36, 0, 2.0, 0.05, 0.52, 0.62, col, { solid: false, yaw: sx * 0.62 });   // the bow, drawn in to a point
      for (const z of [-1.0, 0.3]) B.box(0, 0.32, z, 0.7, 0.04, 0.13, C.plank, NS);                   // thwarts
      B.box(0.3, 0.36, -0.3, 0.03, 0.03, 1.3, C.wood, NS);                                            // an oar, shipped
    }
    B.box(0, 0, 0, 0.75, 0.5, 1.9, col, { ghost: 1 });
  });
  // ------------------------------------------------------------------ site builders
  // world point to the builder's local frame
  const toLX = (B, X, Z) => (X - B.ox) * B.c + (Z - B.oz) * B.s, toLZ = (B, X, Z) => -(X - B.ox) * B.s + (Z - B.oz) * B.c;
  // 0.13: worn paths from the doors to the well, a bin by some of the doors (by most shops and pubs), a hand cart.
  // doors: [x, z just outside, x, z further out, x, z beside the door, 1 if a shop or pub] in world space.
  function lifeAbout(B, s, doors, wellR) {
    const q = G.rng(G.hashI(s.x | 0, s.z | 0, 1311)), DIRT = [124, 104, 78];
    for (const d of doors) {
      const ax = toLX(B, d[0], d[1]), az = toLZ(B, d[0], d[1]), bx = toLX(B, d[2], d[3]), bz = toLZ(B, d[2], d[3]);
      if (wellR) { const L = Math.hypot(bx, bz) || 1; B.path([[ax, az], [bx, bz], [bx / L * (wellR + 0.7), bz / L * (wellR + 0.7)]], 0.95, DIRT); }
      if (q() < (d[6] ? 0.9 : 0.4)) B.bin(toLX(B, d[4], d[5]), toLZ(B, d[4], d[5]));
    }
    if (wellR) B.handcart(-3.6 + q() * 1.5, 5.6 + q(), q() * 6);
  }
  const BUILD = {
    camp(B, s) {
      const r = B.r, n = 3 + (r() * 3 | 0);
      B.campfire(0, 0);
      for (let i = 0; i < n; i++) { const a = 0.9 + i / n * 4.6 + r() * 0.3, d = 6.5 + r() * 2.5; B.tent(Math.sin(a) * d, -Math.cos(a) * d, a + Math.PI); }
      B.sandbags(-3.5, 10.5, 4, 0.2); B.sandbags(3.5, 10.5, 4, -0.2); B.sandbags(-9.5, 6, 3.4, 1.1); B.sandbags(9.5, 6, 3.4, -1.1);
      B.crates(4.5, 3.5, 4); B.crates(-5, 2.5, 2);
      B.lampPole(-2.2, 7.5);
      if (r() < 0.6) B.tower(10, -8, -0.8, 4.2, false);
      B.box(1.6, 0, -1.2, 0.5, 0.3, 0.16, C.wood, { yaw: 0.4 }); B.box(-1.5, 0, 1.3, 0.5, 0.3, 0.16, C.wood, { yaw: 2.1 });
      // the working end of the camp: the command hut (where whoever runs the place goes when shooting starts), the generator, washing, the latrine
      B.house(0, -9.8, 0, 4.6, 3.4, MIL, { lit: true, stairs: false, kind: 'office' }); B.powerGen(-7.4, 9.9, 0.4); B.latrine(-13.5, -8.5, 0.6); B.washline(-12.2, 2.5, -12.8, 6.2);
      // (s.noFlag: a camp that does not say whose it is: no warning sign at the way in, no flag)
      if (!s.noFlag) { B.sign(0.8, 14.2, 0, true); B.flagPole(3.4, -5, 5.5, [176, 40, 34], [40, 42, 40]); }
    },
    tower(B, s) {
      B.tower(0, 0, 0, 5.2, false);
      B.sandbags(0, 4.2, 3.4, 0); B.sandbags(-3.6, 1.5, 3, 1.2);
      if (B.r() < 0.6) { B.house(4.6, -1.5, 1.57, 2.8, 2.6, MIL, { lit: true, stairs: false, kind: 'guard' }); B.crates(3.5, 3, 2); }
      B.tarp(-3.6, -2.8, 0.3);
    },
    mast(B, s) {
      const Hh = 30, pt = 24.15;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(sx * 0.6, 0, sz * 0.6, 0.06, Hh, 0.06, C.metal);
      for (let y = 3; y < Hh; y += 3) {
        B.box(0, y, -0.6, 0.6, 0.06, 0.04, C.metal, { solid: false }); B.box(0, y, 0.6, 0.6, 0.06, 0.04, C.metal, { solid: false });
        B.box(-0.6, y, 0, 0.04, 0.06, 0.6, C.metal, { solid: false }); B.box(0.6, y, 0, 0.04, 0.06, 0.6, C.metal, { solid: false });
      }
      B.box(0, 24, 0, 1.6, 0.15, 1.6, C.metal, { bottom: 1 });
      B.box(0, pt, -1.55, 1.6, 1.0, 0.04, C.metal); B.box(-1.55, pt, 0, 0.04, 1.0, 1.6, C.metal); B.box(1.55, pt, 0, 0.04, 1.0, 1.6, C.metal);
      B.box(-1.05, pt, 1.55, 0.55, 1.0, 0.04, C.metal); B.box(1.05, pt, 1.55, 0.55, 1.0, 0.04, C.metal);
      B.ladder(0, 1.78, 0, pt, 0, -1);
      B.box(0, Hh, 0, 0.04, 6, 0.04, C.metal, { solid: false });
      B.box(0, Hh + 6, 0, 0.14, 0.2, 0.14, C.red, { solid: false, e: 255 });
      B.light(0, Hh + 6.1, 0, 'beacon', {});
      B.house(4.5, -3, 1.0, 2.8, 2.6, MIL, { lit: true, stairs: false, kind: 'guard' });
      B.powerGen(3.2, 2.6, 0.2); B.sign(-3, 3.2, 0.3, true); B.cyl(-3.4, 0, -2.6, 0.55, 0.5, 8, C.wood); B.fence(-6.5, 6.5, 6.5, 6.5, 1.6, C.metal, true); B.fence(-6.5, -6.5, -6.5, 6.5, 1.6, C.metal, true);
    },
    village(B, s) {
      const r = B.r, st = STYLE[s.biome], n = 5 + (r() * 5 | 0), placed = [], w = B.w, doors = [];
      B.cyl(0, 0, 0, 0.9, 0.8, 8, C.stone);
      B.box(-0.8, 0, 0, 0.07, 2.1, 0.07, C.wood); B.box(0.8, 0, 0, 0.07, 2.1, 0.07, C.wood); B.roof(0, 2.1, 0, 1.2, 0.8, 0.6, st.roofCol, st.trim);
      let litLeft = r() < 0.5 ? 1 : 0;
      for (let tries = 0; tries < 90 && placed.length < n; tries++) {
        const a = r() * 6.283, d = 9 + r() * 27, px = Math.sin(a) * d, pz = -Math.cos(a) * d, wd = 6.2 + r() * 2.4, dp = 4.9 + r() * 1.3;   // a cottage: 6 to 8.5 m by 5 to 6
        let ok = true; for (const p of placed) if (Math.hypot(p[0] - px, p[1] - pz) < 13.5) ok = false;
        const X = B.wx(px, pz), Z = B.wz(px, pz);
        if (!ok || w.survey(X, Z, 5.5) > 3.5 || w.roadMask[Math.round(Z / CELL) * V + Math.round(X / CELL)] > 90) continue;
        placed.push([px, pz]);
        const lit = litLeft-- > 0, big = placed.length === 1 || (wd >= 6.6 && dp >= 4.7 && r() < 0.3), hw2 = big ? Math.max(wd, 7.6) : wd, hd2 = big ? Math.max(dp, 5.6) : dp, yw = Math.atan2(px, -pz) + (r() - 0.5) * 0.7;
        const use = placed.length === 1 ? 'shop' : placed.length === 2 && n >= 7 ? 'pub' : undefined;
        B.house(px, pz, yw, hw2, hd2, st, { lit: lit || !!use, floors: big ? 2 : 1, kind: use, then: a => doors.push([B.wx(a.dx, a.hd + 0.9), B.wz(a.dx, a.hd + 0.9), B.wx(a.dx, a.hd + 2.2), B.wz(a.dx, a.hd + 2.2), B.wx(a.dx + a.doorW / 2 + 0.8, a.hd + 0.55), B.wz(a.dx + a.doorW / 2 + 0.8, a.hd + 0.55), use ? 1 : 0]) }, 6.5);
        B.at(px, pz, yw, 6.5, () => {
          // (0.13: each left out if something else already stands there)
          if (r() < 0.7) { const gw = 3 + r(); B.item(() => B.garden(0, -hd2 / 2 - 2.2, 0, gw, 2.4, s.biome === 'snow' ? [150, 140, 110] : null)); }
          if (r() < 0.75) B.item(() => B.woodpile(hw2 / 2 + 0.8, -0.6, Math.PI / 2));
          if (r() < 0.55) B.item(() => B.washline(-hw2 / 2 - 1.3, -1.6, -hw2 / 2 - 1.3, 1.9));
          if (r() < 0.35) B.item(() => B.outhouse(-hw2 / 2 - 2.4, -hd2 / 2 - 1.6, 0.3));
        });

      }
      // A water tower stands over some villages; its tank platform can be reached by ladder.
      if (r() < 0.65) for (let tries = 0; tries < 20; tries++) {
        const a = r() * 6.283, px = Math.sin(a) * 34, pz = -Math.cos(a) * 34; let ok = true;
        for (const p of placed) if (Math.hypot(p[0] - px, p[1] - pz) < 10) ok = false;
        if (!ok || w.survey(B.wx(px, pz), B.wz(px, pz), 4) > 3) continue;
        B.at(px, pz, a + Math.PI, 4.5, () => {
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(sx * 1.6, 0, sz * 1.6, 0.1, 7, 0.1, C.metal);
          B.box(0, 7, 0, 2.1, 0.15, 2.1, C.plank, { bottom: 1 });
          B.cyl(0, 7.15, 0, 1.3, 2.4, 8, C.metal, { cone: 0.7, capCol: C.dark });
          B.box(0, 7.15, -2.05, 2.1, 0.9, 0.04, C.metal); B.box(-2.05, 7.15, 0, 0.04, 0.9, 2.1, C.metal); B.box(2.05, 7.15, 0, 0.04, 0.9, 2.1, C.metal);
          B.box(-1.3, 7.15, 2.05, 0.8, 0.9, 0.04, C.metal); B.box(1.3, 7.15, 2.05, 0.8, 0.9, 0.04, C.metal);
          B.ladder(0, 2.28, 0, 7.15, 0, -1);
        });
        break;
      }
      B.crates(3, 2.5, 2);
      lifeAbout(B, s, doors, 1.6); s.homes = doors;
      // round the well: a bucket, a stall, somewhere to sit
      B.box(1.1, 0, 0.6, 0.14, 0.26, 0.14, C.metal, { solid: false }); B.stall(-5.2, 4.6, 0.4); B.bench(3.4, -3.6, 0.9); B.sign(-2.4, -4.6, 2.6);
      // (s.fishing: a fishing village: nets drying by the well, and boats hauled out on the side the village faces, +z)
      if (s.fishing) {
        B.nudge(-6.5, -5.5, (x, z) => B.nets(x, z, 0.5)); B.nudge(7.5, 3.5, (x, z) => B.nets(x, z, -0.7));
        const COLS = [[52, 94, 130], [150, 60, 46], [70, 110, 70], [176, 160, 120]];
        for (const q of [[-9, 30, 0.3, 0], [-3, 33, -0.2, 1], [5, 31, 0.15, 0]]) {
          const X = B.wx(q[0], q[1]), Z = B.wz(q[0], q[1]); if (B.w.waterAt(X, Z) > B.w.heightAt(X, Z) - 0.2 || B.w.slopeAt(X, Z) > 0.35) continue;
          const oy = B.oy, col = COLS[(r() * COLS.length) | 0]; B.oy = B.w.heightAt(X, Z); B.item(() => rowboat(B, q[0], q[1], q[2], col, q[3])); B.oy = oy;
        }
      }
    },
    ruins(B, s) {
      const r = B.r, n = 3 + (r() * 3 | 0), placed = [];
      for (let tries = 0; tries < 50 && placed.length < n; tries++) {
        const a = r() * 6.283, d = r() * 15, px = Math.sin(a) * d, pz = -Math.cos(a) * d; let ok = true;
        for (const p of placed) if (Math.hypot(p[0] - px, p[1] - pz) < 10) ok = false;
        if (!ok) continue;
        placed.push([px, pz]); B.ruin(px, pz, r() * 6.283, 5 + r() * 3, 4 + r() * 2);
      }
      // an old well and a row of broken columns
      B.at(4.5, 4.5, 0, 3, () => { B.cyl(0, 0, 0, 0.85, 0.55, 8, C.stone); for (let i = 0; i < 4; i++) B.cyl(-6 + i * 2.2, 0, -3.2, 0.3, 0.5 + r() * 2.2, 6, C.stone); B.box(2.6, 0, -2.2, 0.28, 0.28, 1.3, C.stone, { yaw: 0.4 }); });
    },
    cabin(B, s) {
      const r = B.r, st = STYLE[s.biome], farm = (s.biome === 'plains' || s.biome === 'savannah' || s.biome === 'coast') && r() < 0.6;
      B.house(0, 0, 0, 6 + r() * 1.5, 4.5 + r(), st, { lit: r() < 0.35 }, 7);
      if (farm) B.house(-11, -3, 0.5, 8, 5.5, Object.assign({}, st, { stilts: 0 }), { h: 4.6, bigDoor: true, kind: 'barn', loft: true, stairs: false }, 7.5);
      else B.house(7.5, -2, -0.6, 3.2, 2.8, Object.assign({}, st, { stilts: 0 }), { kind: 'store', stairs: false }, 4);
      B.woodpile(-0.8, -4.3, 0); B.chopping(1.8, -4.8); B.outhouse(4.2, -7.6, 0.3); B.washline(-8.2, 3.2, -8.4, 6.6);
      for (let i = 0; i < 3; i++) B.box(-4.6 + i * 0.05, i * 0.3, 2.6, 0.9 - i * 0.2, 0.3, 0.3, C.dark, { solid: i === 0 });
      B.crates(4.5, 4.5, 2);
    },
    checkpoint(B, s) {
      const r = B.r; B.flagPole(-6, -3, 5, [176, 40, 34], [40, 42, 40]);
      for (const sd of [-1, 1]) {
        B.box(sd * 3.6, 0, sd * 4, 0.12, 1.15, 0.12, C.metal);
        B.box(sd * 1.6, 0.98, sd * 4, 2.0, 0.1, 0.06, C.red);
        B.box(sd * 1.5, 0, -sd * 1.5, 0.9, 0.8, 0.3, C.concrete, { yaw: 0.25 * sd });
      }
      B.house(7.2, 0, 1.57, 3, 2.8, MIL, { lit: true, stairs: false, kind: 'guard' });
      // a roofed sandbag post, a drum fire to stand round, steel to stop anyone driving round the barrier, and warnings
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(-5.5 + sx * 1.9, 0, 5.9 + sz * 0.9, 0.05, 2.0, 0.05, C.wood, { solid: false }); B.box(-5.5, 2.0, 5.9, 2.1, 0.06, 1.1, C.metal, { bottom: 1 });
      B.drumfire(4.3, 3.5); B.hedgehog(4.9, 8.6, 0.3); B.hedgehog(-4.9, -8.6, 1.1); B.sign(-2.7, 9.6, 0, true); B.sign(2.7, -9.6, Math.PI, true);
      B.sandbags(-5.5, 5, 3.6, 0.3); B.sandbags(-5.5, -5, 3.6, -0.3); B.sandbags(5.2, 5.5, 3, 0);
      B.lampPole(-4.6, 0.5); B.lampPole(4.6, -4.5); B.powerGen(7.6, -4.2, 1.57);
      B.crates(-6.5, 0, 2);
      if (r() < 0.6) B.tower(-9, -3, 1.57, 4.6, true);
    },
    // ---- A town: a main street lined with houses (many with an upper floor), a market square with a fountain, stalls
    // and a bell tower, a shelled quarter of ruins, and militia checkpoints where the street leaves town.
    town(B, s) {
      const r = B.r, st = STYLE[s.biome], w = B.w, doors = [], backs = [], usedT = {}; s.street = [];
      // the market square
      B.cyl(0, 0, 0, 2.2, 0.6, 10, C.stone); B.cyl(0, 0.6, 0, 0.5, 1.4, 8, C.stone); B.box(0, 0.55, 0, 1.9, 0.02, 1.9, [70, 96, 110], { solid: false, yaw: 0.4 });
      const ok = (x, z) => w.roadMask[Math.round(B.wz(x, z) / CELL) * V + Math.round(B.wx(x, z) / CELL)] < 90 && w.survey(B.wx(x, z), B.wz(x, z), 7) < 3, kirk = ok(-22.5, 0) && ok(-27, 0) && ok(-18, 0);
      for (const q of [[-9, -10, 0.3], [9, -11, -0.2], [-10, 9, 3.4], [8, 12, 2.9], [-12, 0, 1.6]]) if (!kirk || q[1]) B.stall(q[0], q[1], q[2]);
      for (const q of [[-5, 6, 0], [5, -6, Math.PI], [6, 5, 1.6]]) B.bench(q[0], q[1], q[2]);
      // the bell tower: stone, with a ladder up the inside face to a lookout under the roof
      // (0.13: hollow, with a way in at the foot and the ladder up the inside to a hatch)
      B.wall(11.4, -11.625, 16.6, -11.625, 0, 13, 0.45, C.stone, [{ at: 2.6, w: 1.2, y0: 0, y1: 2.2 }]); B.wall(11.4, -16.375, 16.6, -16.375, 0, 13, 0.45, C.stone, [{ at: 2.6, w: 0.35, y0: 7.2, y1: 8.4 }]);
      B.wall(11.625, -15.85, 11.625, -12.15, 0, 13, 0.45, C.stone, [{ at: 1.85, w: 0.35, y0: 4.2, y1: 5.4 }]); B.wall(16.375, -15.85, 16.375, -12.15, 0, 13, 0.45, C.stone, [{ at: 1.85, w: 0.35, y0: 9.4, y1: 10.6 }]);
      B.box(14, 0, -14, 2.15, 0.06, 2.15, [96, 90, 80], { solid: false });
      B.box(14, 13, -13.3, 2.8, 0.25, 2.1, C.stone, { bottom: 1 }); B.box(12.375, 13, -16.1, 1.175, 0.25, 0.7, C.stone, { bottom: 1 }); B.box(15.625, 13, -16.1, 1.175, 0.25, 0.7, C.stone, { bottom: 1 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(14 + sx * 2.4, 13.25, -14 + sz * 2.4, 0.25, 2.4, 0.25, C.stone);
      B.box(14, 15.65, -14, 2.9, 0.2, 2.9, C.stone, { bottom: 1 }); B.roof(14, 15.85, -14, 3.0, 3.0, 2.6, st.roofCol, st.trim); B.ladder(14, -15.85, 0, 13.25, 0, 1);
      B.box(14, 15.2, -13, 0.03, 0.45, 0.03, C.dark, { solid: false }); B.cyl(14, 14.55, -13, 0.42, 0.65, 9, [150, 120, 60], { solid: false, cone: 0.6 });
      if (kirk) B.church(-22.5, 0, -Math.PI / 2, st, true);
      B.lampPole(-15, 15); B.lampPole(15, 15); B.lampPole(-15, -15); B.powerGen(-17, -16, 0.4);
      // houses both sides of the street, facing it; the far end on one side is a ruined quarter
      let lit = 4; const ZL = Math.min(62, s.r - 18);                                  // a smaller town has a shorter street
      for (const side of [-1, 1]) for (let z = -ZL; z <= ZL; z += 12.5) {
        if (Math.abs(z) < 20) continue;
        const ruined = side < 0 && z > 28, wd = 6.5 + r() * 2.5, dp = 5 + r() * 1.4, x = side * (10 + dp / 2);
        if (ruined) { B.ruin(x, z, side * Math.PI / 2, wd, dp); if (r() < 0.6) B.box(side * 6, 0, z + 4, 0.8 + r(), 0.5, 0.6, C.stone, { yaw: r() * 3 }); continue; }
        if (side > 0 && z + 12.5 > ZL) { B.bigHouse(side * 14.5, z, side * Math.PI / 2, st, true); continue; }       // (0.13: the big house at the end of the street)
        const use = !usedT[side] && z < 0 && z > -33 ? (side > 0 ? 'pub' : 'shop') : undefined; if (use) usedT[side] = 1;
        B.house(x, z, side * Math.PI / 2, wd, dp, st, { lit: lit-- > 0 || r() < 0.3 || !!use, floors: r() < 0.55 ? 2 : 1, kind: use, then: a => {
          doors.push([B.wx(a.dx, a.hd + 0.9), B.wz(a.dx, a.hd + 0.9), B.wx(a.dx, a.hd + 2.2), B.wz(a.dx, a.hd + 2.2), B.wx(a.dx + a.doorW / 2 + 0.8, a.hd + 0.55), B.wz(a.dx + a.doorW / 2 + 0.8, a.hd + 0.55), use ? 1 : 0]);
          backs.push([B.wx(0, -a.hd - 2.4), B.wz(0, -a.hd - 2.4), B.rot]); } }, 0);
        if (r() < 0.4) B.crates(side * 7, z + 3, 2);
      }
      for (let z = -ZL; z <= ZL; z += 24) if (Math.abs(z) > 18) B.lampPole(z > 0 ? 7 : -7, z);
      // checkpoints where the street leaves town
      for (const e of [-1, 1]) {
        const z = e * (ZL + 12); B.sandbags(-5.5, z, 3, 0.2); B.sandbags(5.5, z, 3, -0.2); B.box(-1.6, 0.98, z, 2.0, 0.1, 0.06, C.red, { solid: false }); B.box(-3.6, 0, z, 0.12, 1.15, 0.12, C.metal);
        B.sign(3, z + e * 4, e > 0 ? 0 : Math.PI, true); B.hedgehog(6.5, z + e * 3, 0.4); B.drumfire(-7.5, z - e * 2); s.street.push([0, z]);
      }
      s.square = [0, 0];
      // 0.13: paving on the square and along both sides of the street, gardens behind the houses, bins and carts
      const PAVE = [146, 140, 128];
      for (let x = -15; x <= 15; x += 2) B.path([[x, -16], [x, 16]], 2.02, PAVE);
      for (const sx of [-1, 1]) { B.path([[sx * 8.7, -ZL - 6], [sx * 8.7, -16]], 2.1, PAVE); B.path([[sx * 8.7, 16], [sx * 8.7, ZL + 6]], 2.1, PAVE); }
      const q = G.rng(G.hashI(s.x | 0, s.z | 0, 1307));
      for (const b of backs) { const lx = toLX(B, b[0], b[1]), lz = toLZ(B, b[0], b[1]); if (q() < 0.65) B.item(() => B.at(lx, lz, b[2] - B.rot, 0, () => { const gw = 3 + q(); B.garden(0, 0, 0, gw, 2.2); B.picket(-gw / 2 - 0.4, -1.5, gw / 2 + 0.4, -1.5); B.picket(-gw / 2 - 0.4, -1.5, -gw / 2 - 0.4, 1.3); B.picket(gw / 2 + 0.4, -1.5, gw / 2 + 0.4, 1.3); })); }
      lifeAbout(B, s, doors, 0); s.homes = doors;
      for (const c of [[-9, -14, 0.4], [10, 9, 2.2]]) B.handcart(c[0], c[1], c[2]);
    },
    // ---- An airfield: a runway, an apron with hangars, a control tower, fuel tanks that go up when hit, a radar that
    // watches the sky and an anti-aircraft gun. Helicopters are parked on the apron.
    airfield(B, s) {
      const r = B.r, NS = { solid: false };
      // runway, centre line and the taxiway to the apron
      const RW = Math.min(128, s.r - 10);                                              // a smaller airfield has a shorter runway
      B.box(0, 0.02, 0, 10, 0.04, RW, [62, 64, 62], NS); for (let z = -RW + 10; z < RW - 8; z += 14) B.box(0, 0.065, z, 0.25, 0.01, 4, [226, 222, 206], NS);
      for (const e of [-1, 1]) for (let i = -3; i <= 3; i++) B.box(i * 2.6, 0.065, e * (RW - 6), 0.9, 0.01, 3, [226, 222, 206], NS);
      B.box(25, 0.02, 0, 15, 0.04, 8, [66, 68, 64], NS); B.box(48, 0.02, 0, 16, 0.04, 70, [70, 72, 68], NS);
      s.helipads = [[46, 28], [46, -28]];
      for (const q of s.helipads) { B.box(q[0], 0.065, q[1], 7, 0.01, 7, [86, 88, 84], NS); B.box(q[0], 0.075, q[1], 0.6, 0.01, 3, [226, 222, 206], NS); B.box(q[0], 0.075, q[1], 2.4, 0.01, 0.6, [226, 222, 206], NS); }
      // hangars facing the apron, and the control tower with its glass cab
      // Two arched hangars opening onto the apron: an old fighter up on jacks being stripped in one, a light plane
      // with its engine out in the other; ladders, toolboxes and a workbench; a gallery and office at the back.
      const kit = (sx) => { B.box(sx * 5.5, 0, -2, 0.9, 0.9, 0.4, [110, 84, 60]); B.box(sx * 5.5, 0.9, -2, 0.3, 0.25, 0.2, [196, 40, 34], { solid: false }); for (let i = 0; i < 3; i++) B.box(sx * (3.5 + i * 0.5), 0, 4 + i * 0.4, 0.18, 0.22, 0.12, [176, 40, 34], { solid: false }); for (const q of [[-0.3, 0], [0.3, 0]]) B.box(sx * 4 + q[0], 0, 1 + q[1], 0.03, 2.2, 0.03, C.metal, { solid: false }); for (let y = 0.4; y < 2.2; y += 0.4) B.box(sx * 4, y, 1, 0.32, 0.03, 0.03, C.metal, { solid: false }); };
      B.archHangar(80, -22, Math.PI / 2, 22, 18, 9, () => { B.jet(0, 1.5, 0, true); kit(1); });
      B.archHangar(80, 22, Math.PI / 2, 22, 18, 9, () => { B.lightPlane(-1, 1, 0.3, [50, 90, 140]); B.box(3.6, 0, -1.5, 0.5, 0.5, 0.6, [196, 160, 50]); B.box(3.6, 0.5, -1.5, 0.35, 0.4, 0.45, [70, 72, 70], { solid: false }); kit(-1); });
      B.house(66, 62, Math.PI, 7, 6, MIL, { lit: true, floors: 2, kind: 'office' });
      B.box(66, 5.55, 62, 2.6, 0.12, 2.4, C.concrete, { bottom: 1 }); B.box(66, 5.67, 62, 2.5, 2.2, 2.3, [80, 110, 130], { solid: false }); B.box(66, 7.87, 62, 2.7, 0.15, 2.5, C.concrete, { bottom: 1 }); B.ladder(69.6, 62, 0, 5.67, -1, 0);
      B.box(66, 8.0, 62, 0.06, 4, 0.06, C.metal, NS); B.light(66, 12.1, 62, 'beacon', {});
      // fuel tanks: shoot one and it may set off the others
      for (const q of [[88, 58], [95, 50], [88, 42]]) B.prop('fuel', { hp: 90 }, () => { B.cyl(q[0], 0, q[1], 3.2, 5.5, 10, [176, 176, 168]); B.cyl(q[0], 5.5, q[1], 2.6, 0.5, 10, [150, 150, 144]); });
      // the radar and the anti-aircraft gun
      B.prop('radar', { hp: 120 }, () => { B.box(70, 0, -82, 0.25, 7, 0.25, C.metal); B.box(70, 7, -82, 2.6, 1.6, 0.12, [190, 190, 184], { yaw: 0.6 }); B.box(70, 7.6, -82, 0.3, 0.3, 0.6, C.dark); });
      B.light(70, 9, -82, 'beacon', {});
      for (let a = 0; a < 6; a++) B.sandbags(30 + Math.cos(a * 1.05) * 4, -60 + Math.sin(a * 1.05) * 4, 3.6, a * 1.05 + 1.57);
      B.prop('aagun', { hp: 160 }, () => { B.box(30, 0, -60, 0.8, 1.0, 0.8, C.metal); B.box(30, 1.0, -60, 0.5, 0.5, 0.5, [70, 76, 56]); for (const sx of [-1, 1]) B.box(30 + sx * 0.2, 1.4, -61.6, 0.06, 0.06, 1.4, C.dark, { yaw: 0 }); });
      s.aa = { lx: 30, lz: -60 };
      // wire round the apron, floodlights, and the place's own generator
      B.fence(28, -100, 104, -100, 2.4, C.metal, true); B.fence(104, -100, 104, -4.5, 2.4, C.metal, true); B.fence(104, 4.5, 104, 100, 2.4, C.metal, true); B.fence(104, 100, 28, 100, 2.4, C.metal, true);
      for (const q of [[56, -46], [56, 46], [90, 0], [40, 70], [40, -70]]) B.lampPole(q[0], q[1]);
      B.powerGen(96, -36, 1.57); B.flagPole(58, 70, 7, [176, 40, 34], [40, 42, 40]); B.crates(60, -48, 3); B.tower(100, -96, Math.PI * 0.75, 6, true);
      // On the apron and by the runway: light planes tied down, old fighters grounded for good, and the wrecks.
      B.lightPlane(21, -44, Math.PI / 2); B.lightPlane(21, 46, Math.PI / 2 + 0.2, [60, 110, 70]);
      B.jet(50, -50, Math.PI / 2, false); B.jet(50, 54, Math.PI / 2 + 0.15, false);
      B.planeWreck(-26, 58, 0.7); B.hulk(-22, -72, 0.3);
      // airfield vehicles going nowhere
      B.bowser(78, 50, 0.1); B.tug(36, 74, 1.2); B.fireTender(74, 74, Math.PI); for (let i = 0; i < 3; i++) B.cart(40 + i * 2.2, 80, 0.1);
      // runway lights (lit after dark), edge lines, a windsock, tyres stacked at the ends
      for (let z = -RW + 4; z <= RW - 4; z += 16) for (const sx of [-1, 1]) { B.box(sx * 10.6, 0, z, 0.12, 0.25, 0.12, C.metal, NS); B.box(sx * 10.6, 0.25, z, 0.1, 0.08, 0.1, z > RW - 30 ? [255, 90, 60] : z < -RW + 30 ? [90, 255, 120] : [255, 238, 200], { solid: false, e: 128 }); }
      for (const sx of [-1, 1]) B.box(sx * 9.4, 0.066, 0, 0.18, 0.01, RW - 2, [226, 222, 206], NS);
      B.box(25, 0.066, 0, 15, 0.01, 0.15, [214, 180, 60], NS); B.box(48, 0.066, 0, 0.15, 0.01, 68, [214, 180, 60], NS);
      B.windsock(-16, 20);
      for (const e of [-1, 1]) for (const sx of [-6, 6]) for (let i = 0; i < 4; i++) B.cyl(sx, i * 0.24, e * (RW + 5), 0.38, 0.24, 8, [34, 34, 32], NS);
      // a small terminal with its waiting room, and a barracks for the guards
      B.house(48, 88, Math.PI, 14, 8, STYLE[s.biome] || MIL, { lit: true, kind: 'store', stairs: false, h: 3 });
      for (let i = 0; i < 3; i++) B.bench(44 + i * 3.2, 89, Math.PI);
      B.house(86, -70, Math.PI / 2, 14, 7, MIL, { lit: true, kind: 'barracks', stairs: false });
      // defences: sandbagged gun pits at the corners, a second watchtower, and a guarded gate on the east side
      B.gunPit(99, 95, 0.8); B.gunPit(33, -95, -2.4); B.tower(33, 95, -Math.PI * 0.75, 6, true);
      B.gate(104, 0, Math.PI / 2, 8); s.gate = [104, 0];
    },
    // ---- An abandoned factory the militia have taken over: two great sheds, a tall chimney with a ladder, storage tanks
    // that go up in a chain if one is hit, pipes and a catwalk, and a drainage culvert running in under the fence.
    // ---- The big works: four halls, two brick chimneys, a row of silos with a catwalk across their tops, a water tower,
    // fuel tanks, a covered conveyor bridge between two hall roofs, a rail siding with wagons, an office, and a militia camp
    // in the yard. Wire all round, with a culvert under it on the west side. A smaller plot gets the old, smaller works.
    factory(B, s) {
      if ((s.r || 62) < 70) return BUILD.factorySmall(B, s);
      const r = B.r, NS = { solid: false }, RUST = { wall: [126, 104, 88], trim: [80, 70, 60], roof: 'flat', roofCol: [96, 90, 84], floor: [104, 100, 94] }, BRICK = [140, 96, 80], GREY = [170, 168, 160];
      B.house(-36, -24, 0, 30, 18, RUST, { h: 8, bigDoor: true, kind: 'store', stairs: false });
      // (0.13) inside the biggest hall: machines on the floor, and a gallery along the back wall up a ladder, with the foreman's desk
      B.at(-36, -24, 0, 0, () => {
        const M = [84, 92, 88], Y = [196, 160, 50], fy = 0.12;
        for (const x of [-10, -4.5, 4.5, 10]) B.item(() => { B.box(x, fy, -1.6, 1.1, 1.5, 0.8, M); B.box(x, fy + 1.5, -1.6, 0.5, 0.5, 0.4, [70, 76, 72]); B.box(x + 0.6, fy + 0.9, -0.78, 0.3, 0.06, 0.03, Y, NS); B.box(x - 0.5, fy + 1.1, -0.78, 0.12, 0.12, 0.02, [176, 40, 34], NS); });
        B.box(0, 3.6, -7.15, 14.6, 0.15, 1.6, C.metal, { bottom: 1 }); B.box(-0.7, 3.75, -5.57, 13.9, 1.0, 0.03, C.metal, NS); B.box(-0.7, 3.75, -5.57, 13.9, 1.0, 0.05, C.metal, { ghost: 1 });
        for (let x = -12; x <= 12; x += 6) B.box(x, fy, -5.65, 0.08, 3.48, 0.08, C.metal);
        B.ladder(13.9, -5.2, fy, 3.75, 0, -1);
        B.desk(-10, 3.75, -7.7, 0, false); B.chair(-10, 3.75, -7.0, Math.PI); B.locker(-14.2, 3.75, -7.3, Math.PI / 2); B.box(-6, 3.75, -8.4, 0.6, 1.2, 0.3, [96, 104, 98]);
        B.light(0, 6.6, 0, 'lamp', { rad: 10, indoor: 1 });
      });
      B.house(-2, -28, 0, 24, 14, RUST, { h: 8, bigDoor: true, kind: 'store', stairs: false });
      B.house(34, -14, Math.PI / 2, 24, 16, RUST, { h: 7, bigDoor: true, kind: 'store', stairs: false });
      B.house(-40, 12, 0, 20, 14, RUST, { h: 6, bigDoor: true, kind: 'store', stairs: false });
      B.house(26, 30, Math.PI, 12, 8, MIL, { lit: true, kind: 'office', floors: 2 });
      // ladders up the two big halls, and the covered conveyor bridge between their roofs
      B.ladder(-21 + 0.2, -16, 0, 8, -1, 0); B.ladder(-14 - 0.2, -22, 0, 8, 1, 0);
      B.box(-17.5, 8, -24, 3.5, 0.15, 1.1, C.metal, { bottom: 1 }); for (const sz of [-1, 1]) { B.box(-17.5, 8.15, -24 + sz * 1.05, 3.5, 1.1, 0.05, [120, 110, 96]); B.box(-17.5, 9.25, -24 + sz * 1.05, 3.5, 0.05, 0.08, C.metal); }
      B.box(-17.5, 9.4, -24, 3.6, 0.06, 1.2, [96, 90, 84], { bottom: 1, solid: false });
      // the chimneys
      for (const q of [[-56, 30], [-56, -44]]) { B.cyl(q[0], 0, q[1], 1.8, 34, 10, BRICK); for (let y = 6; y < 34; y += 7) B.cyl(q[0], y, q[1], 1.86, 0.3, 10, [110, 74, 60], NS); B.ladder(q[0], q[1] + 2.05, 0, 33, 0, -1); B.box(q[0], 33, q[1], 2.2, 0.12, 2.2, C.metal, { bottom: 1 }); }
      // silos with a catwalk across their tops and a ladder up the first
      const silos = [[0, 22], [8, 22], [16, 22]];
      for (const q of silos) { B.cyl(q[0], 0, q[1], 3, 16, 12, GREY, { cone: 1.4 }); B.cyl(q[0], 0, q[1], 3.05, 0.6, 12, [120, 118, 110], NS); }
      B.box(8, 17.4, 22, 9, 0.1, 0.6, C.metal, { bottom: 1 }); for (const sz of [-1, 1]) B.box(8, 17.5, 22 + sz * 0.6, 9, 1.0, 0.03, C.metal, NS);
      B.ladder(0, 18.8, 0, 17.4, 0, 1);
      for (const q of silos) B.box(q[0], 0, q[1] - 3.6, 0.6, 1.2, 0.6, C.metal);
      // fuel tanks joined by a catwalk, and the water tower
      const tanks = [[-8, 44], [4, 48], [-20, 48]];
      for (const q of tanks) B.prop('fuel', { hp: 140 }, () => { B.cyl(q[0], 0, q[1], 4, 8, 12, [150, 146, 136]); B.cyl(q[0], 8, q[1], 3.4, 0.6, 12, [126, 122, 114]); });
      for (let i = 0; i < tanks.length - 1; i++) { const a = tanks[i], b = tanks[i + 1]; B.box((a[0] + b[0]) / 2, 8.6, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, 0.08, 0.6, C.metal, { yaw: Math.atan2(b[1] - a[1], b[0] - a[0]), bottom: 1 }); }
      B.ladder(-8, 39.75, 0, 8.6, 0, 1);
      { const WX = 44, WZ = 14; for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(WX + sx * 2.2, 0, WZ + sz * 2.2, 0.18, 14, 0.18, C.metal); B.box(WX, 14, WZ, 3, 0.15, 3, C.metal, { bottom: 1 }); B.cyl(WX, 14.15, WZ, 2.6, 4.5, 12, [130, 120, 104], { cone: 0.8 }); B.ladder(WX + 2.4, WZ, 0, 14, -1, 0); }
      // the rail siding along the south side, with wagons standing on it
      for (const sz of [-1, 1]) B.box(0, 0, -50 + sz * 0.72, 66, 0.12, 0.05, C.metal, NS);
      for (let x = -64; x <= 64; x += 2.2) B.box(x, 0, -50, 0.12, 0.08, 1.2, [70, 58, 46], NS);
      for (const x of [-30, -16, 20]) { B.box(x, 0.55, -50, 6, 2.6, 1.45, x > 0 ? [80, 86, 70] : [118, 70, 50]); B.box(x, 3.15, -50, 6.1, 0.12, 1.55, [70, 70, 66], NS); for (const dx of [-4.2, 4.2]) for (const sz of [-1, 1]) B.cyl(x + dx, 0.1, -50 + sz * 0.72, 0.45, 0.1, 8, [40, 40, 40], NS); }
      // the yard: a militia camp, pipes, drums, crates, lamps, a generator
      B.campfire(6, 6); B.tent(-2, 10, 0.2); B.tent(12, 10, -0.3); B.awning(18, 2, Math.PI); B.crates(-8, -8, 4); B.crates(20, -36, 3);
      for (const q of [[-12, 6], [-11, 7], [-12.5, 7.4]]) B.looseDrum(q[0], q[1], C.drum);
      for (const q of [[-8, 44, -36, -15], [4, 48, 26, -14]]) { const dx = q[2] - q[0], dz = q[3] - q[1]; B.box((q[0] + q[2]) / 2, 3.5, (q[1] + q[3]) / 2, Math.hypot(dx, dz) / 2, 0.25, 0.25, [110, 96, 84], { yaw: Math.atan2(dz, dx) }); }
      for (const q of [[-30, 0], [30, 0], [0, -40], [0, 58], [-60, 0], [58, -40], [-40, 40]]) B.lampPole(q[0], q[1]); B.powerGen(30, 10, 0);
      // wire all round, with a gap where the culvert passes under it on the west side, and the main gate north
      B.fence(-68, -62, 68, -62, 2.4, C.metal, true); B.fence(68, -62, 68, 66, 2.4, C.metal, true); B.fence(68, 66, 6, 66, 2.4, C.metal, true); B.fence(-6, 66, -68, 66, 2.4, C.metal, true);
      B.fence(-68, 66, -68, 4, 2.4, C.metal, true); B.fence(-68, -4, -68, -62, 2.4, C.metal, true);
      B.box(-76, 0, -1.3, 16, 1.4, 0.25, C.concrete); B.box(-76, 0, 1.3, 16, 1.4, 0.25, C.concrete); B.box(-76, 1.4, 0, 16, 0.25, 1.55, C.concrete);
      B.box(-92.2, 0, 0, 0.2, 1.4, 1.1, [40, 40, 40], { ghost: 1, solid: false }); s.culvert = [[-93, 0], [-59, 0]];
      B.sign(-6, 68, 0, true); B.sandbags(-4, 70, 3, 0.3); B.sandbags(4, 70, 3, -0.3);
      s.big = true;
    },
    factorySmall(B, s) {
      const r = B.r, NS = { solid: false }, RUST = { wall: [126, 104, 88], trim: [80, 70, 60], roof: 'flat', roofCol: [96, 90, 84], floor: [104, 100, 94] };
      B.house(-18, -12, 0, 24, 16, RUST, { h: 7, bigDoor: true, kind: 'store', stairs: false });
      B.house(20, -20, 0.02, 18, 14, RUST, { h: 6, bigDoor: true, kind: 'store', stairs: false });
      B.house(22, 22, Math.PI, 8, 6, MIL, { lit: true, kind: 'office', floors: 2 });
      // the chimney
      B.cyl(-36, 0, 22, 1.6, 30, 10, [140, 96, 80]); B.ladder(-36, 23.75, 0, 29, 0, -1); B.box(-36, 29, 22, 2.0, 0.12, 2.0, C.metal, { bottom: 1 });
      // tanks in a row, joined by pipes, with a catwalk along their tops
      const tanks = [[-4, 30], [8, 34], [-16, 34]];
      for (const q of tanks) B.prop('fuel', { hp: 140 }, () => { B.cyl(q[0], 0, q[1], 4, 8, 12, [150, 146, 136]); B.cyl(q[0], 8, q[1], 3.4, 0.6, 12, [126, 122, 114]); });
      for (let i = 0; i < tanks.length - 1; i++) { const a = tanks[i], b = tanks[i + 1]; B.box((a[0] + b[0]) / 2, 8.6, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, 0.08, 0.6, C.metal, { yaw: Math.atan2(b[1] - a[1], b[0] - a[0]), bottom: 1 }); }
      B.ladder(-4, 25.75, 0, 8.6, 0, 1);
      for (const q of [[-4, 30, -18, -4], [8, 34, 20, -13]]) { const dx = q[2] - q[0], dz = q[3] - q[1]; B.box((q[0] + q[2]) / 2, 3.5, (q[1] + q[3]) / 2, Math.hypot(dx, dz) / 2, 0.25, 0.25, [110, 96, 84], { yaw: Math.atan2(dz, dx) }); }
      // a militia camp in the yard
      B.campfire(4, 8); B.tent(-2, 14, 0.2); B.tent(10, 14, -0.3); B.awning(14, 6, Math.PI);
      for (const q of [[-30, 0], [30, 0], [0, -34], [0, 44]]) B.lampPole(q[0], q[1]); B.powerGen(30, 8, 0); B.crates(-6, -2, 3);
      // wire all round, with a gap where the culvert passes under it on the west side
      B.fence(-50, -48, 50, -48, 2.4, C.metal, true); B.fence(50, -48, 50, 52, 2.4, C.metal, true); B.fence(50, 52, 6, 52, 2.4, C.metal, true); B.fence(-6, 52, -50, 52, 2.4, C.metal, true);
      B.fence(-50, 52, -50, 4, 2.4, C.metal, true); B.fence(-50, -4, -50, -48, 2.4, C.metal, true);
      // the culvert: a low concrete tunnel from outside the wire into the yard. Crawl or crouch through it.
      B.box(-58, 0, -1.3, 16, 1.4, 0.25, C.concrete); B.box(-58, 0, 1.3, 16, 1.4, 0.25, C.concrete); B.box(-58, 1.4, 0, 16, 0.25, 1.55, C.concrete);
      B.box(-74.2, 0, 0, 0.2, 1.4, 1.1, [40, 40, 40], { ghost: 1, solid: false }); s.culvert = [[-75, 0], [-41, 0]];
      B.sign(-6, 54, 0, true); B.sandbags(-4, 56, 3, 0.3); B.sandbags(4, 56, 3, -0.3);
    },
    // ---- The big harbour: a long quay with gantry cranes on rails, a cargo ship moored alongside that you can board
    // (decks, containers, a hold with a ladder down, a bridge to climb), a container yard, a row of warehouses, fuel
    // tanks, a customs office, a jetty for small boats, and a fence along the land side. Local +z points out to sea.
    harbour(B, s) {
      const r = B.r, NS = { solid: false }, COLS = [[150, 60, 46], [52, 94, 130], [176, 132, 50], [70, 110, 70], [120, 120, 116], [110, 60, 90]];
      const w60 = B.w.waterAt(B.wx(0, 60), B.wz(0, 60)), wl = G.clamp((w60 > -1000 ? w60 : B.w.hasCoast ? 0 : s.y - 1.5) - s.y, -3, -0.6);
      // the quay, out to 40 m, with bollards along its edge and crane rails along it
      B.box(0, wl - 1, 28, 58, 1.3 - wl, 12, C.concrete, { bottom: 1 });
      for (let x = -54; x <= 54; x += 8) B.box(x, 0.3, 39.6, 0.25, 0.4, 0.25, C.dark);
      for (const z of [22, 32]) B.box(0, 0.3, z, 56, 0.04, 0.08, C.metal, NS);
      B.box(48, wl - 1, 52, 3, 1.3 - wl, 12, C.concrete, { bottom: 1 }); for (const z of [44, 52, 60]) for (const sx of [-1, 1]) B.box(48 + sx * 2.8, 0.3, z, 0.18, 0.35, 0.18, C.dark);
      // the cargo ship: a hollow hull with a hold, a deck with a hatch, containers, a bridge block at the stern and a funnel
      const SX = -6, SZ = 48, HL = 30, HB = 6.5, deck = 4.6, hold = Math.max(wl + 0.7, -0.4), HULL = [58, 66, 76], RED = [140, 50, 40], WHT = [214, 210, 200], DECK = [96, 100, 94];
      // the berth is dredged: deep water all round the hull, whatever the shore did here
      { const w = B.w; for (let iz = Math.floor((s.z - 110) / CELL); iz <= Math.ceil((s.z + 110) / CELL); iz++) for (let ix = Math.floor((s.x - 110) / CELL); ix <= Math.ceil((s.x + 110) / CELL); ix++) {
          const X = ix * CELL - s.x, Z = iz * CELL - s.z, lx = X * B.c + Z * B.s, lz = -X * B.s + Z * B.c;
          if (Math.abs(lx - SX - 3) <= HL + 12 && lz >= 40.5 && lz <= SZ + HB + 9) { const i = iz * V + ix; w.H[i] = Math.min(w.H[i], s.y + wl - 4.5); w.W[i] = Math.max(w.W[i], s.y + wl); }
        } }
      B.box(SX, wl - 4, SZ, HL, hold - (wl - 4), HB, HULL, { bottom: 1 });
      for (const sz of [-1, 1]) { B.box(SX, hold, SZ + sz * (HB - 0.15), HL, deck - hold, 0.15, HULL); B.box(SX, wl - 0.25, SZ + sz * (HB + 0.01), HL, 0.5, 0.01, RED, NS); B.box(SX + 2, deck - 0.6, SZ + sz * (HB + 0.01), 3, 0.35, 0.01, WHT, NS); }
      B.box(SX - HL + 0.15, hold, SZ, 0.15, deck - hold, HB, HULL); B.box(SX + HL - 0.15, hold, SZ, 0.15, deck - hold, HB, HULL);
      for (let i = 0; i < 6; i++) B.box(SX + HL + 0.6 + i * 1.2, wl - 4 + i * 0.25, SZ, 0.6, deck + 0.35 - (wl - 4) - i * 0.18, HB * (1 - (i + 1) / 6.6), HULL, { bottom: 1 });
      // the deck, with a hatch over the hold between x = 2 and 10
      const plate = (x0, x1, z0, z1) => B.box((x0 + x1) / 2, deck - 0.2, (z0 + z1) / 2, (x1 - x0) / 2, 0.2, (z1 - z0) / 2, DECK, { bottom: 1, floor: 1 });
      plate(SX - HL, 2, SZ - HB, SZ + HB); plate(10, SX + HL, SZ - HB, SZ + HB); plate(2, 10, SZ - HB, SZ - 2.5); plate(2, 10, SZ + 2.5, SZ + HB);
      for (const sz of [-1, 1]) B.box(6, deck, SZ + sz * 2.6, 4.1, 0.45, 0.1, [150, 120, 40]); B.box(1.9, deck, SZ, 0.1, 0.45, 2.6, [150, 120, 40]); B.box(10.1, deck, SZ, 0.1, 0.45, 2.6, [150, 120, 40]);
      B.ladder(2.25, SZ, hold, deck + 0.3, -1, 0);
      // the hold: a floor, cargo, and a lamp
      B.box(SX, hold - 0.05, SZ, HL - 0.3, 0.05, HB - 0.3, [84, 80, 72], { bottom: 1 });
      for (const q of [[-6, -3], [-5, -2.2], [-2, 3], [-1.2, 3.6], [-14, -3.5]]) B.prop('crate', { hp: 70 }, () => B.box(q[0], hold, SZ + q[1], 0.42, 0.84, 0.42, C.crate, { yaw: r() * 0.5 }));
      B.sacks(-12, hold, SZ + 2, 6);
      for (let x = -2; x < 22; x += 6) B.at(x, SZ + (x % 12 ? 3.5 : -3.5), 0, 0, () => B.box(0, hold, 0, 1.3, 2.4, 1.1, COLS[(r() * COLS.length) | 0]));
      B.light(6, deck - 0.6, SZ, 'lamp', { rad: 6, quiet: 1, room: B.room(SX, SZ, HL, HB, hold - 0.1, deck - 0.1) });
      // a rail all round the deck edge, with a gap at the gangway
      for (const sz of [-1, 1]) { if (sz < 0) { B.box(SX - 6, deck, SZ - HB + 0.05, HL - 6, 1.0, 0.04, WHT); B.box(SX + 21.5, deck, SZ - HB + 0.05, 8.5, 1.0, 0.04, WHT); } else B.box(SX, deck, SZ + HB - 0.05, HL, 1.0, 0.04, WHT); }
      // containers stacked on the deck fore of the hatch
      for (let x = 13; x <= 20; x += 6.5) for (const sz of [-1, 1]) { const n = 1 + ((r() * 2) | 0); for (let k = 0; k < n; k++) B.box(x, deck + k * 2.6, SZ + sz * 3.2, 3, 2.6, 1.22, COLS[(r() * COLS.length) | 0]); }
      // the bridge block at the stern: climb its front to the roof; a funnel behind it and a mast with lights
      const BX = SX - HL + 6;
      // (0.13: hollow: the crew's mess below, the wheelhouse above with windows all round, a ladder between them)
      { const UP = deck + 3.5, GL = [70, 92, 104];
        B.wall(BX + 4.35, SZ - 5.5, BX + 4.35, SZ + 5.5, deck, 6.85, 0.3, WHT, [{ at: 2.75, w: 4.5, y0: 5.0, y1: 6.3, pane: 1 }, { at: 7.5, w: 1.1, y0: 0, y1: 2.1 }]);
        B.wall(BX - 4.35, SZ - 5.5, BX - 4.35, SZ + 5.5, deck, 6.85, 0.3, WHT, [{ at: 5.5, w: 3, y0: 5.0, y1: 6.3, pane: 1 }]);
        for (const sz of [-1, 1]) B.wall(BX - 4.2, SZ + sz * 5.35, BX + 4.2, SZ + sz * 5.35, deck, 6.85, 0.3, WHT, [{ at: 4.2, w: 5, y0: 5.0, y1: 6.3, pane: 1 }]);
        B.box(BX, deck + 6.85, SZ, 4.5, 0.15, 5.5, WHT, { bottom: 1 }); for (const sz of [-1, 1]) B.box(BX + 1, deck + 5.6, SZ + sz * 6.5, 2, 0.1, 1, WHT, { bottom: 1 });
        B.box(BX + 0.675, UP - 0.15, SZ, 3.675, 0.15, 5.2, [120, 110, 96], { bottom: 1 }); for (const sz of [-1, 1]) B.box(BX - 3.6, UP - 0.15, SZ + sz * 2.85, 0.6, 0.15, 2.35, [120, 110, 96], { bottom: 1 });
        B.ladder(BX - 3.75, SZ, deck, UP, 1, 0); B.door(BX + 4.35, deck + 0.05, SZ + 2, 1.05, 2.0, [110, 100, 90], false, 1, false);
        // the mess: a table and benches, bunks along one side, lockers
        B.table(BX + 0.5, deck, SZ - 0.6, 0, 1.0, 0.45); for (const sz of [-1, 1]) B.box(BX + 0.5, deck, SZ - 0.6 + sz * 0.8, 1.0, 0.45, 0.18, C.wood, { solid: false });
        for (const x of [-3.0, -1.0, 1.0]) B.bunk(BX + x, deck, SZ - 4.2, Math.PI / 2);
        for (let k = 0; k < 3; k++) B.locker(BX + 1.8 + k * 0.55, deck, SZ + 4.9, Math.PI);
        // the wheelhouse: the wheel, the console with its dials, a chart table, the captain's chair
        B.box(BX + 3.7, UP, SZ - 1.5, 0.35, 1.0, 2.2, [70, 76, 74]); for (let k = 0; k < 4; k++) B.box(BX + 3.34, UP + 0.8, SZ - 3 + k * 0.9, 0.01, 0.1, 0.1, [200, 180, 90], { solid: false, e: 128 });
        for (let k = 0; k < 10; k++) { const a = k / 10 * 6.2832; B.box(BX + 3.0, UP + 1.15 + Math.sin(a) * 0.36, SZ + 0.6 + Math.cos(a) * 0.36, 0.03, 0.06, 0.06, [110, 76, 50], NS); } B.box(BX + 3.2, UP, SZ + 0.6, 0.06, 1.15, 0.06, [96, 100, 98], NS);
        B.table(BX - 1.5, UP, SZ + 2.8, 0, 0.8, 0.55); B.box(BX - 1.5, UP + 0.76, SZ + 2.8, 0.7, 0.004, 0.45, [210, 204, 176], NS); B.chair(BX + 2.2, UP, SZ + 0.6, -Math.PI / 2);
        B.light(BX, deck + 3.0, SZ, 'lamp', { rad: 5, quiet: 1, indoor: 1, room: B.room(BX, SZ, 4.2, 5.2, deck, UP) }); B.light(BX, deck + 6.5, SZ, 'lamp', { rad: 5, quiet: 1, indoor: 1, room: B.room(BX, SZ, 4.2, 5.2, UP, deck + 6.85) }); }
      B.ladder(BX + 4.75, SZ - 2.5, deck, deck + 7, -1, 0);
      B.cyl(BX - 3, deck + 7, SZ, 1.4, 4.2, 10, RED); B.box(BX - 3, deck + 10.6, SZ, 1.42, 0.5, 1.42, [30, 30, 30], NS);
      B.box(BX + 2, deck + 7, SZ, 0.08, 6, 0.08, C.metal, NS); B.box(BX + 2, deck + 12.8, SZ, 0.12, 0.12, 0.12, C.lamp, { e: 200, solid: false });
      // the gangway: steps up from the quay to the gap in the rail
      const GX = SX + 13.5, z0 = 32.5, z1 = SZ - HB - 0.2, n = 15;
      for (let i = 0; i < n; i++) { const t = (i + 1) / n; B.box(GX, 0.3, z0 + (z1 - z0) * (i + 0.5) / n, 0.7, (deck - 0.3) * t, (z1 - z0) / n / 2, [110, 106, 98]); }
      for (const sx of [-1, 1]) for (let i = 0; i <= n; i += 3) B.box(GX + sx * 0.7, 0.3 + (deck - 0.3) * i / n, z0 + (z1 - z0) * i / n, 0.03, 1.0, 0.03, C.metal, NS);
      B.box(GX, deck - 0.1, z1 + 0.2, 0.7, 0.1, 0.25, [110, 106, 98], { bottom: 1 });
      s.ship = { x: SX, z: SZ, deck, HL, HB, hold, bx: BX };
      // two gantry cranes on the rails, their booms reaching out over the ship
      for (const cx of [-30, 22]) {
        for (const sx of [-1, 1]) for (const z of [22, 32]) B.box(cx + sx * 4.5, 0.3, z, 0.4, 22, 0.4, [196, 150, 40]);
        for (const sx of [-1, 1]) B.box(cx + sx * 4.5, 22.3, 27, 0.45, 0.8, 6, [196, 150, 40], { bottom: 1 });
        B.box(cx, 23.1, 36, 4.9, 0.8, 16, [196, 150, 40], { bottom: 1 }); B.box(cx, 20.4, 30, 1.6, 1.8, 1.6, [60, 66, 70]); B.box(cx, 13, 46, 0.03, 10, 0.03, C.dark, NS); B.box(cx, 12.5, 46, 1.5, 0.3, 1.2, [60, 60, 56], NS);
        B.ladder(cx + 4.9, 22, 0.3, 23.1, -1, 0); s.cranes = (s.cranes || []).concat([[cx, 27]]);
      }
      // the container yard: rows with lanes between, one to three high, some standing open
      for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) {
        if (r() < 0.16) continue;
        const x = -52 + i * 9 + (r() - 0.5) * 1.2, z = -4 + j * 6.5, h = 1 + ((r() * 3) | 0), yaw = (r() - 0.5) * 0.06;
        for (let k = 0; k < h; k++) {
          const col = COLS[(r() * COLS.length) | 0], open = k === 0 && r() < 0.22;
          if (open) { B.box(x, 0, z - 1.2, 3, 2.6, 0.06, col, { yaw }); B.box(x, 0, z + 1.2, 3, 2.6, 0.06, col, { yaw }); B.box(x - 2.95, 0, z, 0.06, 2.6, 1.2, col, { yaw }); B.box(x, 2.55, z, 3, 0.06, 1.25, col, { yaw, bottom: 1 }); B.crates(x - 1, z, 2); B.sacks(x + 0.8, 0, z - 0.4, 3); }
          else B.box(x, k * 2.6, z, 3, 2.6, 1.22, col, { yaw });
        }
      }
      // a row of warehouses, the customs office, the fuel tanks
      B.house(-40, -26, 0, 22, 12, MIL, { h: 7, bigDoor: true, kind: 'store', stairs: false }); B.house(-15, -26, 0, 22, 12, MIL, { h: 7, bigDoor: true, kind: 'store', stairs: false });
      B.house(12, -26, 0, 14, 9, MIL, { lit: true, kind: 'harbor', floors: 2 }); B.sign(4, -20.5, 0, false);
      for (const q of [[38, -10], [48, -10], [43, -24]]) B.prop('fuel', { hp: 140 }, () => { B.cyl(q[0], 0, q[1], 4, 7, 12, [176, 172, 160]); B.cyl(q[0], 7, q[1], 3.4, 0.5, 12, [150, 146, 138]); });
      B.box(43, 7.6, -10, 5, 0.08, 0.5, C.metal, { bottom: 1 }); B.ladder(38, -5.75, 0, 7.6, 0, -1);
      for (const q of [[-50, 14], [-20, 14], [10, 14], [40, 14], [48, 62], [-40, -38], [30, -38]]) B.lampPole(q[0], q[1]);
      B.powerGen(30, -20, 0); B.drumfire(-4, 12); for (let i = 0; i < 4; i++) B.looseDrum(-26 + i * 1.1, 12.5, C.drum);
      B.campfire(26, 4); B.tent(30, 0, 0.2); B.awning(-30, -14, 0);
      // the land side: a fence with a gate
      B.fence(-58, -42, -5, -42, 2.4, C.metal, true); B.fence(5, -42, 58, -42, 2.4, C.metal, true); B.fence(-58, -42, -58, 14, 2.4, C.metal, true); B.fence(58, -42, 58, 14, 2.4, C.metal, true);
      B.box(-5, 0, -42, 0.15, 2.6, 0.15, C.metal); B.box(5, 0, -42, 0.15, 2.6, 0.15, C.metal); B.sandbags(-7, -45, 3, 0.3);
      s.boats = [[42, 50], [54, 46], [42, 60], [54, 58]];
    },
    // ---- A concrete dam across a river: a road along the top between parapets, lamps, and a gatehouse on the crest
    // with rooms inside. Local x runs along the dam. s.len and s.bed are set when it is placed.
    // A dam: local +z runs downstream. The wall is built in 3 m sections, each from the ground under it up to the
    // crest, so no part of it hangs in the air; in the middle a spillway, lower than the lake, lets the water pour over
    // and down the downstream face, with a walkway across it. A gatehouse on the crest, lamps, a generator.
    dam(B, s) {
      const L = s.len, hw = L / 2 + 6, sp = (s.spill || 10) / 2, lv = (s.level !== undefined ? s.level : s.y - 1.6) - s.y, NS = { solid: false }, CON = [150, 146, 136], CON2 = [136, 132, 124];
      const ground = (x0, x1, z0, z1) => { let g = 1e9; for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [z0, (z0 + z1) / 2, z1]) g = Math.min(g, B.w.heightAt(B.wx(x, z), B.wz(x, z))); return g - B.oy; };
      for (let x = -hw; x < hw - 0.01; x += 3) {
        const x1 = Math.min(hw, x + 3), mid = (x + x1) / 2, inSpill = Math.abs(mid) < sp, top = inSpill ? lv - 0.35 : 0, bot = Math.min(ground(x, x1, -7, 7) - 0.6, top - 1);
        B.box(mid, bot, 0, (x1 - x) / 2, top - bot, 7, CON);
        // the downstream face steps out at the foot: a buttress under the wall where it stands high
        const gb = ground(x, x1, 7, 11); if (top - gb > 4) { const yb = Math.min(gb - 0.4, bot), yt = gb + (top - gb) * 0.55; B.box(mid, yb, 9, (x1 - x) / 2, yt - yb, 2, CON2); }
      }
      // the spillway: a walkway across it, and the apron the water lands on
      B.box(0, -0.3, -4.5, sp + 0.3, 0.3, 1.1, CON); for (const sz of [-5.6, -3.4]) B.box(0, 0, sz, sp + 0.3, 1.0, 0.06, C.metal, NS);
      for (const e of [-1, 1]) { B.box(e * (sp + 0.25), lv - 0.35, 0, 0.25, 0.35 - lv + 1.1, 7, CON2); }
      // parapets along the crest either side of the spillway, and lamps
      for (const sz of [-1, 1]) for (const e of [-1, 1]) { const a = sp + 0.5, b = hw, m = e * (a + b) / 2; B.box(m, 0, sz * 6.6, (b - a) / 2, 1.1, 0.25, [160, 156, 146]); }
      for (let x = -L / 2; x <= L / 2; x += 16) if (Math.abs(x) > sp + 2) B.lampPole(x, 5.8);
      const gx = Math.max(sp + 7, L / 2 - 5); B.house(gx, 0, 0, 9, 7, MIL, { lit: true, floors: 2, kind: 'office' });                       // the gatehouse
      B.powerGen(-Math.max(sp + 5, L / 2 - 2), -3, 0);
      for (const e of [-1, 1]) { B.sandbags(e * (L / 2 + 4), -3, 3, 1.57); B.sign(e * (L / 2 + 5.5), 3, e > 0 ? Math.PI / 2 : -Math.PI / 2, true); }
    },
    // ---- A waterfall: local +z runs downstream. Rocks frame the lip, a few break the water along it, boulders in the pool.
    falls(B, s) {
      const r = B.r, hw = s.wid / 2, ST = [116, 112, 104], ST2 = [96, 94, 88];
      for (const sx of [-1, 1]) { B.box(sx * (hw + 0.6), -1.2, -0.5, 1.6, 2.6 + r(), 1.8, ST, { yaw: r() * 0.6 }); B.box(sx * (hw - 0.4), -0.8, 1.0, 1.0, 1.4, 1.1, ST2, { yaw: r() }); }
      for (let i = 0; i < 3; i++) B.box((r() - 0.5) * hw * 1.4, -0.35, -0.2 + r() * 0.4, 0.5 + r() * 0.4, 0.5, 0.45, ST, { yaw: r() * 3 });
      for (let i = 0; i < 4; i++) B.box((r() - 0.5) * hw * 1.6, -s.drop - 0.6, 3 + r() * 5, 0.7 + r() * 0.6, 1.0 + r() * 0.5, 0.7, ST2, { yaw: r() * 3 });
    },
    // A roadblock thrown up on a main road: concrete blocks and sandbags narrowing it to one lane, a drum fire,
    // a lamp, warning signs, and a car parked at the roadside. Two men hold it.
    roadblock(B, s) {
      B.box(-2.4, 0, -2.2, 0.9, 0.85, 0.32, C.concrete, { yaw: 0.12 }); B.box(2.5, 0, 2.4, 0.9, 0.85, 0.32, C.concrete, { yaw: -0.1 });
      B.box(-2.6, 0, 2.6, 0.7, 0.85, 0.32, C.concrete, { yaw: 0.3 }); B.box(2.6, 0, -2.6, 0.7, 0.85, 0.32, C.concrete, { yaw: -0.25 });
      B.sandbags(-4.8, 1.6, 3, 1.45); B.sandbags(4.9, -1.4, 2.6, 1.6);
      B.drumfire(-5.2, -2.2); B.hedgehog(-3.4, 6.5, 0.4); B.hedgehog(3.5, -6.6, 1.2);
      B.sign(-2.2, 8.5, 0, true); B.sign(2.2, -8.5, Math.PI, true); B.lampPole(5.4, 1.6); B.powerGen(6.6, 4.2, 0.3);
      B.flagPole(-6.2, 3.6, 4.2, [176, 40, 34], [40, 42, 40]);
    },
    compound(B, s) {
      // The deeper into the network, the bigger the compound: tier 3 and up has wider walls and more buildings, tier 2 and up
      // an outer fence ring with more towers and floodlights, tier 3 and up a minefield between fence and wall.
      // Much bigger than it used to be, and bigger again the further up the network: an outer yard, an inner keep round
      // the headquarters, two bunkers joined underground, and a tunnel from the bunkers out past the wire.
      const T = B.w.tier || 1, r = B.r, W2 = [30, 36, 44, 52][Math.min(3, T - 1)], D2 = [24, 28, 34, 40][Math.min(3, T - 1)], h = 3.2, t = 0.5, NS = { solid: false };
      const KW = 21, KD = 18, TX = 18, TZ1 = -(D2 + (T >= 2 ? 11 : 0) + 9);            // keep half-size; the tunnel runs south at x = TX to TZ1
      s.W2 = W2; s.D2 = D2; s.tier = T; s.keep = [KW, KD]; s.tunnel = { x: TX, z: TZ1 };
      // ---- The bunker. The ground under the yard is dug out first; the yard itself is then a concrete slab laid over
      // the hole, so everything in the compound stands on the slab and the rooms lie beneath it.
      const bx = 4, bz = 0, FX = 6, FZ = 3.5, deep = 3.4;
      {
        const w = B.w, c = B.c, sn = B.s, R = Math.hypot(FX + 5.7 + Math.abs(bx), FZ + 5.7 + Math.abs(bz)) + 4;
        for (let iz = Math.floor((s.z - R) / CELL); iz <= Math.ceil((s.z + R) / CELL); iz++) for (let ix = Math.floor((s.x - R) / CELL); ix <= Math.ceil((s.x + R) / CELL); ix++) {
          const X = ix * CELL - s.x, Z = iz * CELL - s.z, lx = X * c + Z * sn - bx, lz = -X * sn + Z * c - bz;
          if (Math.abs(lx) <= FX + 5.7 && Math.abs(lz) <= FZ + 5.7) w.H[iz * V + ix] = s.y - deep;
        }
        // and for the second bunker and the tunnel south from it
        const R2 = Math.hypot(TX + 10, TZ1 - 6) + 6;
        for (let iz = Math.floor((s.z - R2) / CELL); iz <= Math.ceil((s.z + R2) / CELL); iz++) for (let ix = Math.floor((s.x - R2) / CELL); ix <= Math.ceil((s.x + R2) / CELL); ix++) {
          const X = ix * CELL - s.x, Z = iz * CELL - s.z, lx = X * c + Z * sn, lz = -X * sn + Z * c;
          if ((Math.abs(lx - TX) <= 9.7 && Math.abs(lz) <= 9.2) || (Math.abs(lx - TX) <= 5.5 && lz <= 0 && lz >= TZ1 - 5)) w.H[iz * V + ix] = Math.min(w.H[iz * V + ix], s.y - deep);
        }
      }
      // the yard: one slab from wall to wall, with a gap over the bunker stairs
      const hx0 = bx - 6.0, hx1 = bx - 4.6, hz0 = bz - 2.2, hz1 = bz + 2.0, e = W2 - t / 2, g = D2 - t / 2, slab = (x0, x1, z0, z1) => B.box((x0 + x1) / 2, -0.3, (z0 + z1) / 2, (x1 - x0) / 2, 0.32, (z1 - z0) / 2, [128, 126, 118], { bottom: 1, floor: 1 });
      slab(-e, hx0, -g, g); slab(hx1, e, -g, g); slab(hx0, hx1, -g, hz0); slab(hx0, hx1, hz1, g);
      B.under = true;
      {
        const fy = -deep, wh = deep - 0.3, cw = [118, 116, 108];
        B.box(bx, fy, bz, FX + 0.3, 0.05, FZ + 0.3, [104, 102, 96]);
        B.box(bx, fy, bz - FZ - 0.15, FX + 0.3, wh, 0.15, cw); B.box(bx, fy, bz + FZ + 0.15, FX + 0.3, wh, 0.15, cw); B.box(bx - FX - 0.15, fy, bz, 0.15, wh, FZ, cw);      // (the east wall has a doorway: below)
        // stairs down from the yard, walled off from the first room except at the bottom
        const ns = 13, sh = deep / ns;
        for (let i = 0; i < ns - 1; i++) B.box(bx - 5.3, fy, bz - 2.2 + (i + 0.5) * 0.3, 0.7, deep - (i + 1) * sh, 0.15, [110, 108, 102]);      // the top tread meets the edge of the yard
        B.box(bx - 4.5, fy, bz - 1.15, 0.1, wh, 2.35, cw);
        // the command room, the bunk room and the armoury, with doorways between them
        B.wall(bx - 0.1, bz - FZ, bx - 0.1, bz + FZ, fy, wh, 0.2, cw, [{ at: 4.6, w: 1.1, y0: 0, y1: 2.1 }]);
        B.wall(bx + 3.2, bz - FZ, bx + 3.2, bz + FZ, fy, wh, 0.2, cw, [{ at: 2.2, w: 1.1, y0: 0, y1: 2.1 }]);
        B.door(bx - 0.1, fy + 0.05, bz - FZ + 4.6, 1.06, 2.0, [80, 88, 84], false, 1, r() < 0.5); B.door(bx + 3.2, fy + 0.05, bz - FZ + 2.2, 1.06, 2.0, [80, 88, 84], false, 1, r() < 0.4);
        B.desk(bx - 2.3, fy + 0.05, bz - FZ + 0.9, 0, true); B.chair(bx - 2.3, fy + 0.05, bz - FZ + 0.3, 0); B.board(bx - 2.9, fy + 0.05, bz - FZ + 0.02, 0);
        B.table(bx - 2.2, fy + 0.05, bz + 1.6, 0.2, 0.9, 0.55); B.box(bx - 2.2, fy + 0.81, bz + 1.6, 0.7, 0.008, 0.42, [196, 188, 150], { solid: false, yaw: 0.2 }); B.chair(bx - 3.3, fy + 0.05, bz + 1.5, Math.PI / 2); B.chair(bx - 1.1, fy + 0.05, bz + 1.8, -Math.PI / 2);
        B.shelf(bx - 0.4, fy + 0.05, bz - 1.2, -Math.PI / 2, 1.5, 'tins');
        for (let i = 0; i < 2; i++) B.bunk(bx + 0.75 + i * 1.2, fy + 0.05, bz - FZ + 1.05, 0);
        B.locker(bx + 0.4, fy + 0.05, bz + FZ - 0.3, Math.PI); B.locker(bx + 0.95, fy + 0.05, bz + FZ - 0.3, Math.PI); B.sacks(bx + 2.2, fy + 0.05, bz + FZ - 0.5, 3);
        B.rack(bx + FX - 0.16, fy + 0.05, bz + 0.6, -Math.PI / 2); B.shelf(bx + 4.6, fy + 0.05, bz + FZ - 0.2, Math.PI, 1.8, 'boxes');
        for (let i = 0; i < 4; i++) { const cx = bx + 3.9 + (i % 2) * 0.8, cz = bz - FZ + 0.6 + ((i / 2) | 0) * 0.75; B.prop('crate', { hp: 70 }, () => B.box(cx, fy + 0.05, cz, 0.32, 0.5, 0.3, [70, 84, 66])); }
        // the second bunker, east of the first through a doorway: a store, and the head of the tunnel
        B.box(TX, fy, bz, 4.3, 0.05, FZ + 0.3, [104, 102, 96]);
        B.box(TX, fy, bz + FZ + 0.15, 4.3, wh, 0.15, cw); B.box(TX + 4.15, fy, bz, 0.15, wh, FZ, cw);
        B.wall(bx + FX + 0.15, bz - FZ, bx + FX + 0.15, bz + FZ, fy, wh, 0.3, cw, [{ at: FZ + 2.4, w: 1.2, y0: 0, y1: 2.1 }]);
        B.box((bx + FX + TX - 4.3) / 2 + 0.07, fy, bz - FZ - 0.15, (TX - 4.3 - bx - FX) / 2 + 0.2, wh, 0.15, cw); B.box((bx + FX + TX - 4.3) / 2 + 0.07, fy, bz + FZ + 0.15, (TX - 4.3 - bx - FX) / 2 + 0.2, wh, 0.15, cw);
        B.box((bx + FX + TX - 4.3) / 2 + 0.07, fy, bz, (TX - 4.3 - bx - FX) / 2 + 0.2, 0.05, FZ, [104, 102, 96]);
        B.shelf(TX + 3.8, fy + 0.05, bz - 1.4, -Math.PI / 2, 1.8, 'boxes'); B.sacks(TX + 2.2, fy + 0.05, bz + FZ - 0.6, 4); { const oy = B.oy; B.oy += fy; B.crates(TX - 2, bz + 2.4, 2); B.oy = oy; }
        // the tunnel: out through the south wall of the second bunker, under the yard, the wall and the wire, to a hatch
        // The tunnel: out through the south wall of the second bunker, south under the yard, the wall and the wire,
        // then up a stair into a small concrete hut. Your way in; the militia do not use it.
        const z0 = bz - FZ, sTop = TZ1 + 1.2, nsT = 13, L = z0 - sTop;
        B.box(TX - 2.225, fy, z0 - 0.15, 2.075, wh, 0.15, cw); B.box(TX + 2.625, fy, z0 - 0.15, 1.675, wh, 0.15, cw);
        B.door(TX + 0.4, fy + 0.05, z0 - 0.15, 1.06, 2.0, [80, 88, 84], true, -1, false);
        B.box(TX - 0.75, fy, z0 - (z0 - TZ1) / 2, 0.15, wh, (z0 - TZ1) / 2, cw); B.box(TX + 1.55, fy, z0 - (z0 - TZ1) / 2, 0.15, wh, (z0 - TZ1) / 2, cw); B.box(TX + 0.4, fy, z0 - (z0 - TZ1) / 2, 1.2, 0.05, (z0 - TZ1) / 2, [96, 94, 88]);
        B.box(TX + 0.4, -0.3, z0 - L / 2, 1.35, 0.32, L / 2, [128, 126, 118], { bottom: 1 });                         // the tunnel's own roof, just under the ground
        for (let z = z0 - 8; z > sTop + 3; z -= 12) { B.w.lights.push({ kind: 'lamp', x: B.wx(TX + 0.4, z), y: B.oy - 0.9, z: B.wz(TX + 0.4, z), ph: r() * 6.283, rad: 4, quiet: 1, always: 1, site: s, room: B.room(TX + 0.4, z, 1.2, 8, fy - 0.1, -0.1) }); B.box(TX + 0.4, -0.6, z, 0.12, 0.08, 0.12, C.lamp, { e: 128, solid: false }); }
        // a ladder up the end wall to a hatch in the floor of a little concrete hut
        B.box(TX + 0.4, fy, TZ1 - 0.35, 1.45, deep, 0.15, cw); B.ladder(TX + 0.4, TZ1 - 0.05, fy, 0, 0, -1); void nsT;
      }
      B.under = false;
      {
        const NS2 = { solid: false };
        B.box(TX - 0.95, 0, TZ1 + 2.6, 0.12, 2.3, 3.0, C.concrete); B.box(TX + 1.75, 0, TZ1 + 2.6, 0.12, 2.3, 3.0, C.concrete); B.box(TX + 0.4, 0, TZ1 + 5.55, 1.45, 2.3, 0.12, C.concrete);
        B.box(TX - 0.45, 0, TZ1 - 0.35, 0.5, 2.3, 0.12, C.concrete); B.box(TX + 1.25, 0, TZ1 - 0.35, 0.5, 2.3, 0.12, C.concrete); B.box(TX + 0.4, 2.05, TZ1 - 0.35, 0.4, 0.25, 0.12, C.concrete);
        B.box(TX + 0.4, 2.3, TZ1 + 2.6, 1.6, 0.15, 3.1, [120, 120, 114], { bottom: 1 }); B.door(TX + 0.4, 0.03, TZ1 - 0.35, 0.8, 2.0, [80, 88, 84], true, -1, false);
        B.box(TX + 0.4, -0.3, TZ1 + 3.3, 1.35, 0.32, 2.2, [110, 108, 102], { bottom: 1 }); B.box(TX + 1.3, -0.3, TZ1 + 0.6, 0.45, 0.32, 0.5, [110, 108, 102], { bottom: 1 });      // the hut floor, round the hatch
        // ground cover over the dug strip outside the walls, so the tunnel's line is just a run of old concrete
        // Ground cover over the dug strip outside the walls: earth the colour of the ground round it, with grass growing
        // through it, so the tunnel's line is hard to see from above.
        const pal = (G.BIOMES[s.biome] || G.BIOMES.plains).pal, gc = [pal.g1[0] * 255, pal.g1[1] * 255, pal.g1[2] * 255];
        const CC = [gc[0] * 0.96, gc[1] * 0.96, gc[2] * 0.94], SL = { bottom: 1 }, TUFT = [gc[0] * 0.8, gc[1] * 1.05, gc[2] * 0.7];
        const zw = -D2 - 0.3, zt = TZ1 + 5.7; if (zw > zt) B.box(TX + 0.4, -0.3, (zw + zt) / 2, 9.5, 0.32, (zw - zt) / 2, CC, SL);
        for (let i = 0; i < 90; i++) { const tx = TX + 0.4 + (r() - 0.5) * 18.5, tz = TZ1 - 9 + r() * (zw - TZ1 + 9); if (Math.abs(tx - TX - 0.4) < 2.2 && Math.abs(tz - TZ1 - 2.6) < 3.4) continue; B.box(tx, 0.02, tz, 0.06 + r() * 0.08, 0.25 + r() * 0.35, 0.03, TUFT, { solid: false, yaw: r() * 3 }); }
        B.box(TX + 0.4 - 5.25, -0.3, TZ1 + 2.6, 4.25, 0.32, 3.0, CC, SL); B.box(TX + 0.4 + 5.45, -0.3, TZ1 + 2.6, 4.05, 0.32, 3.0, CC, SL);      // either side of the hut
        B.box(TX + 0.4, -0.3, TZ1 - 5.0, 9.5, 0.32, 4.6, CC, SL); void NS2;                                                                     // beyond it
      }
      B.under = true;
      {
        for (const lx of [-2.3, 1.6, 4.7]) { const L = { kind: 'lamp', x: B.wx(bx + lx, bz), y: B.oy - 2.4, z: B.wz(bx + lx, bz), ph: r() * 6.283, rad: 4, quiet: 1, always: 1, site: s, room: B.room(bx + lx, bz, 12, 12, -4.5, -0.1) }; B.w.lights.push(L); B.prop('lamp', { light: L }, () => B.box(bx + lx, -0.5, bz, 0.12, 0.14, 0.12, C.lamp, { e: 255 })); }
      }
      B.under = false;
      // the way down: a concrete housing over the stairs, with a door on its north side
      B.box(hx0 - 0.15, 0, bz - 0.1, 0.12, 2.3, 2.15, C.concrete); B.box(hx1 + 0.15, 0, bz - 0.1, 0.12, 2.3, 2.15, C.concrete); B.box((hx0 + hx1) / 2, 0, hz1 + 0.05, 0.95, 2.3, 0.12, C.concrete);
      B.box((hx0 + hx1) / 2, 2.3, bz - 0.1, 1.1, 0.16, 2.3, [120, 120, 114], { bottom: 1 }); B.box((hx0 + hx1) / 2, 2.05, hz0 - 0.1, 0.95, 0.25, 0.12, C.concrete);
      B.door((hx0 + hx1) / 2, 0.03, hz0 - 0.1, 1.36, 2.0, [80, 88, 84], true, -1, false);
      B.box((hx0 + hx1) / 2, 1.5, hz0 - 0.235, 0.3, 0.2, 0.01, [176, 60, 44], NS); B.box((hx0 + hx1) / 2, 1.58, hz0 - 0.247, 0.2, 0.03, 0.003, [230, 226, 210], NS);
      // ---- walls, gate and buildings
      // Ways in on every side: the main gate north, a side gate south and east, a shell hole blown through the west wall,
      // and a drain under the north wall you can crawl through lying flat.
      const SG = -12, EG = D2 - 1.8, WB = -D2 + 1.9;
      B.wall(-W2, D2, W2, D2, 0, h, t, C.concrete, [{ at: W2 - 18, w: 1.1, y0: 0, y1: 0.85 }, { at: W2, w: 5, y0: 0, y1: h }]);
      B.wall(-W2, -D2, W2, -D2, 0, h, t, C.concrete, [{ at: W2 + SG, w: 3.2, y0: 0, y1: h }]);
      B.wall(-W2, -D2, -W2, D2, 0, h, t, C.concrete, [{ at: D2 + WB, w: 2.2, y0: 0, y1: h }]); B.wall(W2, -D2, W2, D2, 0, h, t, C.concrete, [{ at: D2 + EG, w: 2.6, y0: 0, y1: h }]);
      B.box(-2.9, 0, D2, 0.35, h + 0.5, 0.45, C.concrete); B.box(2.9, 0, D2, 0.35, h + 0.5, 0.45, C.concrete);
      B.box(SG - 1.9, 0, -D2, 0.3, h + 0.4, 0.4, C.concrete); B.box(SG + 1.9, 0, -D2, 0.3, h + 0.4, 0.4, C.concrete); B.sandbags(SG, -D2 - 2.5, 3, 0);
      B.box(W2, 0, EG - 1.6, 0.4, h + 0.4, 0.3, C.concrete); B.box(W2, 0, EG + 1.6, 0.4, h + 0.4, 0.3, C.concrete);
      for (let i = 0; i < 7; i++) B.box(-W2 + (r() - 0.5) * 2.4, 0, WB + (r() - 0.5) * 3, 0.2 + r() * 0.3, 0.12 + r() * 0.25, 0.2 + r() * 0.3, [118, 116, 108], { solid: false, yaw: r() * 3 });
      B.box(-W2, h - 0.25, WB - 1.35, 0.3, 0.25, 0.25, [110, 108, 100], { solid: false, yaw: 0.3 }); B.box(-W2, h - 0.35, WB + 1.3, 0.28, 0.35, 0.2, [110, 108, 100], { solid: false, yaw: -0.2 });
      B.cyl(W2 - 18 - W2, 0, D2 + 0.6, 0.5, 0.05, 8, [70, 70, 66], { solid: false }); B.box(-18, 0, D2 + 1.0, 0.7, 0.04, 0.6, [64, 58, 48], { solid: false });
      // where each way in is: a man is posted outside each side gate
      s.gates = [[0, D2 + 4], [SG, -D2 - 4], [W2 + 4, EG], [-W2 - 4, WB]];
      // the keep: a second wall round the headquarters, the bunkers and the siren, with its own gate facing the first
      B.wall(-KW, KD, KW, KD, 0, h, t, C.concrete, [{ at: KW, w: 4.5, y0: 0, y1: h }]); B.wall(-KW, -KD, KW, -KD, 0, h, t, C.concrete, null);
      B.wall(-KW, -KD, -KW, KD, 0, h, t, C.concrete, [{ at: KD - 3, w: 2.2, y0: 0, y1: h }]); B.wall(KW, -KD, KW, KD, 0, h, t, C.concrete, [{ at: KD - 3, w: 3, y0: 0, y1: h }]);
      for (let i = 0; i < 5; i++) B.box(-KW + (r() - 0.5) * 2, 0, -3 + (r() - 0.5) * 2.6, 0.2 + r() * 0.25, 0.1 + r() * 0.2, 0.2 + r() * 0.3, [118, 116, 108], { solid: false, yaw: r() * 3 });
      B.box(-2.6, 0, KD, 0.35, h + 0.6, 0.45, C.concrete); B.box(2.6, 0, KD, 0.35, h + 0.6, 0.45, C.concrete); B.sandbags(-4.5, KD + 2, 3, 0.4); B.sandbags(4.5, KD + 2, 3, -0.4);
      // the outer yard between the keep and the wall: barracks down the east side, sheds down the west, tents along the front
      for (let z = -D2 + 7; z <= D2 - 7; z += 11) { const ex = (KW + W2) / 2; if (W2 - KW > 8.5) B.house(ex, z, Math.PI / 2, 9, Math.min(6, W2 - KW - 2.5), MIL, { lit: r() < 0.5, stairs: false, kind: 'barracks' }); if (W2 - KW > 8.5 && r() < 0.75) B.house(-ex, z, -Math.PI / 2, 8, Math.min(6.5, W2 - KW - 2.5), MIL, { stairs: false, kind: 'store', bigDoor: true }); }
      for (let x = -W2 + 5; x <= W2 - 5; x += 8) if (Math.abs(x) > 8 && D2 - KD > 5) B.tent(x, (KD + D2) / 2 + 0.5, 0);
      if (D2 - KD > 9) for (let x = -W2 + 8; x <= W2 - 8; x += 13) if (Math.abs(x - TX) > 8) B.house(x, -(KD + D2) / 2, 0, 9, Math.min(6, D2 - KD - 3), MIL, { stairs: false, kind: 'store', bigDoor: r() < 0.5 });
      for (const q of [[KW + 3, D2 - 4], [-KW - 3, D2 - 4], [KW + 3, -D2 + 4], [-KW - 3, -D2 + 4]]) B.lampPole(q[0], q[1]);
      for (let x = -W2 + 1; x < W2; x += 2.2) { B.box(x, h, -D2, 0.03, 0.45, 0.03, C.metal, NS); if (Math.abs(x) > 3.6) B.box(x, h, D2, 0.03, 0.45, 0.03, C.metal, NS); }      // posts for the wire along the top
      B.box(0, h + 0.38, -D2, W2, 0.015, 0.015, C.metal, NS); B.box(-12.6, h + 0.38, D2, 9.4, 0.015, 0.015, C.metal, NS); B.box(12.6, h + 0.38, D2, 9.4, 0.015, 0.015, C.metal, NS);
      B.house(-10, -9.5, 0, 12, 7, MIL, { lit: true, h: 2.9, floors: 2, kind: 'office' });                       // headquarters, two storeys
      B.house(11.5, -10.5, 0, 9, 5, MIL, { lit: true, stairs: false, kind: 'barracks' });
      B.house(15.5, 4, 1.57, 5, 4, MIL, { stairs: false, kind: 'store', bigDoor: true });
      B.tower(-W2 + 3.2, D2 - 3.2, -2.36, 4.6, true); B.tower(W2 - 3.2, -D2 + 3.2, 0.79, 4.6, true);
      B.lampPole(-5, 13); B.lampPole(5, 13); B.lampPole(-18, -2); B.lampPole(4, -3);
      B.crates(8, 9, 5); B.crates(-15, 6, 4); B.crates(18, 11, 3);
      for (let i = 0; i < 5; i++) B.cyl(-19.5 + (i % 3) * 1.0, 0, 11 + ((i / 3) | 0) * 1.0, 0.36, 1.0, 6, C.drum);
      B.campfire(-2, 4);
      B.box(1.8, 0, -3.8, 0.05, 7, 0.05, C.metal, { solid: false }); B.cloth("flag", 1.85, 6.85, -3.8, 1.3, 0.85, 1, 0, C.red, [40, 42, 40]);
      B.powerGen(-19.3, -9.4, 1.57); B.latrine(19.9, -3.2, -1.57);
      // The alarm siren: horns on a pole by the headquarters, set off from a box at its foot. Shoot the horns, cut the cable
      // at the box, or kill the generator, and it cannot sound.
      B.box(1, 0, -15.2, 0.08, 8, 0.08, C.metal); B.box(1, 7.2, -15.2, 0.3, 0.06, 0.3, C.metal, NS);
      const horns = B.prop('siren', { hp: 45 }, () => { for (const a of [0, 1.571, 3.142, 4.712]) { const dx = Math.sin(a) * 0.32, dz = -Math.cos(a) * 0.32; B.box(1 + dx, 7.3, -15.2 + dz, 0.16, 0.34, 0.16, [176, 170, 150], { yaw: a }); B.box(1 + dx * 1.5, 7.38, -15.2 + dz * 1.5, 0.2, 0.2, 0.2, [150, 146, 130], { yaw: a, solid: false }); } });
      B.box(1.55, 0, -15.0, 0.24, 1.3, 0.14, [96, 104, 90]); B.box(1.55, 1.1, -14.85, 0.12, 0.1, 0.02, [176, 40, 34], NS); B.box(1.12, 0.05, -15.1, 0.03, 1.2, 0.03, [30, 30, 30], NS);
      B.w.siren = { site: s, prop: horns, x: B.wx(1, -15.2), y: B.oy + 7.5, z: B.wz(1, -15.2), bx: B.wx(1.55, -14.6), by: B.oy, bz: B.wz(1.55, -14.6), cut: false };
      // Where the men go to fight from when the alarm is up: gate, sandbags, yard cover, building doorways.
      s.defPts = [[-4, D2 - 2], [4, D2 - 2], [-6.5, D2 + 3.2], [6.5, D2 + 3.2], [8, 7.5], [-15, 4.6], [-10, -5.2], [11.5, -7], [13, 4], [-3, 2], [18, 10], [-18, -2], [0, D2 - 6], [W2 - 4, 0], [-W2 + 4, 8],
        [SG - 2.5, -D2 + 2], [SG + 2.5, -D2 + 2], [W2 - 2.5, EG - 2.5], [W2 - 2.5, EG + 0.5], [-W2 + 2.5, WB + 2.5], [-W2 + 3, WB - 0.5], [KW - 2, -1], [-KW + 2, -5], [W2 - 4, -D2 + 8], [-W2 + 4, D2 - 9]];
      if (T >= 2) {
        // An outer ring of razor wire with a gap at the gate lane, towers at its corners and floodlights along it.
        const OX = W2 + 11, OZ = D2 + 11, wire = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 3); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; B.box(x, 0, z, 0.05, 1.7, 0.05, C.metal, NS); } const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, yw = Math.atan2(z1 - z0, x1 - x0); for (const y of [0.4, 0.9, 1.4]) B.box(mx, y, mz, L / 2, 0.03, 0.12, [120, 124, 120], { yaw: -yw, solid: false }); B.box(mx, 0, mz, L / 2, 1.7, 0.08, C.metal, { yaw: -yw, ghost: 1 }); };
        wire(-OX, -OZ, SG - 3, -OZ); wire(SG + 3, -OZ, OX, -OZ); wire(-OX, -OZ, -OX, WB - 3); wire(-OX, WB + 3, -OX, OZ); wire(OX, -OZ, OX, EG - 3); wire(OX, EG + 3, OX, OZ); wire(-OX, OZ, -6, OZ); wire(6, OZ, OX, OZ);
        B.box(-6, 0, OZ, 0.15, 2.4, 0.15, C.metal); B.box(6, 0, OZ, 0.15, 2.4, 0.15, C.metal); B.sign(8, OZ + 1, 0, true);
        B.tower(-OX + 2, -OZ + 2, 0.79, 5, true); B.tower(OX - 2, -OZ + 2, -0.79, 5, true); if (T >= 3) { B.tower(-OX + 2, OZ - 2, 2.36, 5, true); B.tower(OX - 2, OZ - 2, -2.36, 5, true); }
        for (const q of [[-OX + 1, 0], [OX - 1, 0], [0, -OZ + 1], [-OX / 2, OZ - 1], [OX / 2, OZ - 1]]) B.lampPole(q[0], q[1]);
        s.outer = [OX, OZ];
        // red warning plates on the wire
        for (const q of [[-OX / 2, -OZ], [OX / 2, -OZ], [-OX, OZ / 2], [OX, -OZ / 2]]) B.box(q[0], 1.0, q[1], 0.18, 0.18, 0.18, [176, 40, 34], { solid: false, yaw: 0.785 });
      }
      if (T >= 3) {
        // More barracks along the back wall and a motor shed on the east side.
        B.house(0, -D2 + 2.6, 0, 13, 4.2, MIL, { lit: true, stairs: false, kind: 'barracks' });
        B.house(W2 - 3, 8, 1.571, 9, 4.4, MIL, { stairs: false, kind: 'store', bigDoor: true });
        // A minefield in the band between the outer wire and the wall, everywhere but the gate lane. Each mine is a small
        // patch of disturbed earth: you can pick them out by day, with care.
        const OX = W2 + 11, OZ = D2 + 11, mines = B.w.mines || (B.w.mines = []);
        for (let x = -OX + 2; x <= OX - 2; x += 3.4) for (let z = -OZ + 2; z <= OZ - 2; z += 3.4) {
          const jx = x + (r() - 0.5) * 2, jz = z + (r() - 0.5) * 2;
          if (Math.abs(jx) < W2 + 1.5 && Math.abs(jz) < D2 + 1.5) continue;          // inside the walls
          if (Math.abs(jx) < 7 && jz > 0) continue;                                    // the gate lane is kept clear
          if (Math.abs(jx - TX) < 11 && jz < 0) continue;                              // (and so is the ground over the tunnel)
          if ((Math.abs(jx - SG) < 5 && jz < 0) || (jx > 0 && Math.abs(jz - EG) < 5) || (jx < 0 && Math.abs(jz - WB) < 5)) continue;      // and the lanes to the side gates
          if (r() < 0.25) continue;
          B.box(jx, 0, jz, 0.26, 0.025, 0.22, [74, 60, 42], { solid: false, yaw: r() * 3 }); B.box(jx + 0.05, 0.02, jz, 0.06, 0.02, 0.06, [60, 62, 56], { solid: false });
          mines.push({ x: B.wx(jx, jz), z: B.wz(jx, jz), live: true });
        }
        // Red MINES boards along the outer wire, facing out, so nobody walks in by accident.
        for (let x = -OX + 6; x <= OX - 6; x += 12) { if (Math.abs(x) > 9) B.mineSign(x, OZ - 0.8, 0); B.mineSign(x, -OZ + 0.8, Math.PI); }
        for (let z = -OZ + 6; z <= OZ - 6; z += 12) { B.mineSign(OX - 0.8, z, Math.PI / 2); B.mineSign(-OX + 0.8, z, -Math.PI / 2); }
      } B.awning(-12.5, 12.3, Math.PI); B.tarp(-17.5, 2.5, 0.2); B.tarp(-17.3, 4.2, -0.1);
      B.sandbags(-6.5, D2 + 4, 4, 0.5); B.sandbags(6.5, D2 + 4, 4, -0.5); B.hedgehog(5.6, D2 + 8.5, 0.4); B.hedgehog(-5.6, D2 + 8.5, 1.3); B.sign(3.7, D2 + 1.6, 0, true);
    },
    // s.len = how far the jetty reaches (17 m unless set). s.hut = { x, z, yaw, w, d } puts a lived-in plank hut there
    // instead of the small shed that is only sometimes built: its door in the middle of its front (+z of its own frame),
    // standing open, a lamp inside. The yard things then stand on the ground as it is, wherever a set map levelled it.
    dock(B, s) {
      const r = B.r, wl = s.water, top = wl + 0.75 - s.y, L = s.len || 17, PLANK = { wall: C.plank, trim: C.dark, roof: 'gable', roofCol: C.dark, floor: C.plank };
      const lap = s.len ? 0.3 : 0;          // (a jetty of a set length has no gap in its deck where the head joins it)
      B.box(0, top - 0.25, L / 2 - 3 + lap / 2, 1.1, 0.25, L / 2 + 3 + lap / 2, C.plank, { bottom: 1 });
      B.box(0, top - 0.25, L + 1.4, 3, 0.25, 1.1, C.plank, { bottom: 1 });
      // (0.19) Stout piles every 3 m and under the corners of the head, a cap beam across under the deck at each pair,
      // stringers along its edges, and a brace low down; below high water the wood is dark and weeded.
      const hw0 = wl - s.y, WEED = [44, 52, 38];
      const pile = (x, z) => {
        const bed = B.w.heightAt(B.wx(x, z), B.wz(x, z)) - s.y;
        B.box(x, bed - 0.3, z, 0.13, top + 0.45 - bed + 0.3, 0.13, C.dark, { solid: false });
        if (bed < hw0) B.box(x, bed - 0.3, z, 0.145, hw0 - bed + 0.3, 0.145, WEED, { solid: false });
        return bed;
      };
      for (let z = 1; z <= L; z += 3) {
        const b0 = Math.min(pile(-1.0, z), pile(1.0, z));
        B.box(0, top - 0.5, z, 1.15, 0.25, 0.1, C.dark, { solid: false });
        if (b0 < hw0 - 0.5) B.box(0, hw0 - 0.5, z, 1.0, 0.14, 0.07, WEED, { solid: false });
      }
      for (const sx of [-1, 1]) { B.box(sx * 1.05, top - 0.5, L / 2, 0.08, 0.25, L / 2 + 0.6, C.dark, { solid: false }); for (const z of [L + 0.6, L + 2.2]) pile(sx * 2.8, z); pile(sx * 1.0, L + 2.2); }
      B.box(0, top - 0.5, L + 1.4, 3.0, 0.25, 0.1, C.dark, { solid: false });
      if (s.hut) {
        const h = s.hut, onGround = (lx, lz, fn) => { const oy = B.oy; B.oy = B.w.heightAt(B.wx(lx, lz), B.wz(lx, lz)); fn(); B.oy = oy; };
        B.house(h.x, h.z, h.yaw || 0, h.w, h.d, PLANK, { kind: 'home', lit: true, doorAt: h.w / 2, open: true }, Math.max(h.w, h.d) / 2 + 1.5);
        onGround(3.4, -5.5, () => { B.crates(3.4, -5.5, 3); B.lampPole(2.4, -3.4); });
        onGround(7.5, -9.5, () => B.nets(7.5, -9.5, 0.25)); onGround(1.9, -1.6, () => B.sign(1.9, -1.6, 0));
        return;
      }
      if (r() < 0.7) B.house(-5, -5.5, 0.2, 4.5, 3.6, PLANK, { kind: 'store', bigDoor: true }, 4.5);
      B.at(2.4, -4, 0, 2.5, () => { B.crates(0, 0, 3); B.lampPole(-0.8, 2); });
      B.at(6, -7.5, 0.25, 2.5, () => B.nets(0, 0, 0)); B.sign(1.9, -1.2, 0);
    },
    // A smallholding: house, barn, a fenced paddock, a strip of crops and haystacks.
    farm(B, s) {
      const r = B.r, st = STYLE[s.biome], low = Object.assign({}, st, { stilts: 0 });
      B.house(0, 2, 0, 6.5 + r() * 1.5, 4.8 + r(), st, { lit: r() < 0.5 });
      B.house(-12, -1, 0.35, 8.5, 6, low, { h: 4.6, bigDoor: true, kind: 'barn', loft: true, stairs: false });
      B.woodpile(6.4, 2.6, Math.PI / 2); B.chopping(7.4, 4.8); B.washline(-3, 7.2, 0.6, 7.5); B.outhouse(9.4, 0.6, -0.4); B.garden(11, 5.5, 0.1, 3.4, 2.6);
      B.fence(5, -4, 16, -4, 1.1, C.wood); B.fence(16, -4, 16, -14, 1.1, C.wood); B.fence(16, -14, 5, -14, 1.1, C.wood); B.fence(5, -14, 5, -7.5, 1.1, C.wood);
      B.box(13.5, 0, -12.5, 0.9, 0.5, 0.35, C.metal); B.box(7.5, 0, -12, 1.4, 1.5, 1.2, C.plank, { yaw: 0.1 }); B.roof(7.5, 1.5, -12, 1.7, 1.5, 0.7, st.roofCol, C.plank);
      for (let i = 0; i < 6; i++) { B.box(-9 + i * 1.5, 0, -13, 0.4, 0.14, 6, [86, 68, 48], { solid: false }); B.box(-9 + i * 1.5, 0.14, -13, 0.22, 0.22, 5.7, s.biome === 'snow' ? [150, 140, 110] : [96, 116, 62], { solid: false }); }
      for (let i = 0; i < 3; i++) B.cyl(-4.5 + i * 2.4 + r() * 0.5, 0, 10 + r() * 1.5, 1.05, 1.1, 7, [176, 150, 86], { cone: 0.6 });
      B.cyl(5.5, 0, 8.5, 0.8, 0.75, 8, C.stone); B.crates(-6, 5.5, 2);
      B.box(-17, 0, 7, 0.05, 1.6, 0.05, C.wood, { solid: false }); B.box(-17, 1.25, 7, 0.9, 0.05, 0.02, C.dark, { solid: false }); B.box(-17, 0.9, 7, 0.5, 0.3, 0.02, [150, 60, 50], { solid: false, yaw: 0.1 });
    },
    // Where the militia keep fuel and stores: a shed, an office, containers and drums behind a wire fence.
    depot(B, s) {
      const r = B.r, W2 = 13.5, D2 = 12;
      B.fence(-W2, D2, -3, D2, 2.1, C.metal, true); B.fence(3, D2, W2, D2, 2.1, C.metal, true); B.fence(-W2, -D2, W2, -D2, 2.1, C.metal, true);
      B.fence(-W2, -D2, -W2, D2, 2.1, C.metal, true); B.fence(W2, -D2, W2, D2, 2.1, C.metal, true);
      B.house(-6.5, -6, 0, 9, 5.5, MIL, { h: 3.2, bigDoor: true, kind: 'store', stairs: false });
      B.house(8, -7.5, 0, 4.4, 3.4, MIL, { lit: true, stairs: false, kind: 'office' });
      B.powerGen(11.2, 9.2, 0); B.tarp(2.6, 7.6, 0.2); B.tarp(4.3, 8.3, -0.1); B.sign(-4.4, 13.3, 0, true);
      B.box(10.9, 0, 2.7, 0.25, 1.3, 0.2, [150, 60, 50]); B.box(10.9, 1.0, 2.92, 0.14, 0.14, 0.01, [206, 198, 170], { solid: false });      // the fuel pump
      B.box(-9.5, 0, 5.5, 1.25, 2.5, 3.0, [116, 72, 56], { yaw: 0.06 }); B.box(-6.4, 0, 6, 1.25, 2.5, 3.0, [70, 92, 104], { yaw: -0.04 });
      for (let i = 0; i < 12; i++) B.cyl(5.5 + (i % 4) * 0.95, 0, 2 + ((i / 4) | 0) * 0.95, 0.36, 1.0, 6, i % 5 === 0 ? [150, 60, 50] : C.drum);
      B.box(9.6, 0, 6.5, 1.6, 0.25, 1.1, C.plank); for (let i = 0; i < 3; i++) B.box(8.6 + i * 1.0, 0.25, 6.5, 0.38, 0.9, 0.38, [70, 84, 66]);
      B.crates(-1.5, 4, 5); B.crates(1.5, -2, 3);
      B.lampPole(0, 9.5); B.lampPole(-11.5, -1); B.lampPole(11.5, -2.5);
      B.sandbags(-5.5, D2 + 3, 4, 0.35); B.sandbags(5.5, D2 + 3, 4, -0.35);
      if (r() < 0.55) B.tower(W2 - 2.6, D2 - 2.6, -2.36, 4.4, true);
    },
    // Halyard's forward base, outside the region: the helipad the helicopter flies from, a hangar, a command post and
    // barracks, a firing range and a training course (the tutorial is run here), all inside a wire fence.
    base(B, s) {
      const NS = { solid: false }, WH = [222, 218, 206], CO = [120, 120, 114], HAL = { wall: [150, 150, 140], trim: [70, 76, 80], roof: 'flat', roofCol: [96, 100, 104], floor: [110, 108, 102] };
      if (s.big) { BUILD.halyard(B, s, HAL); return; }
      // the helipad with its H and edge lights
      B.box(0, -0.2, 0, 9, 0.27, 9, CO, { bottom: 1 }); for (const x of [-2.2, 2.2]) B.box(x, 0.07, 0, 0.35, 0.012, 2.8, WH, NS); B.box(0, 0.07, 0, 2.2, 0.012, 0.35, WH, NS);
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; B.box(Math.cos(a) * 8.6, 0.07, Math.sin(a) * 8.6, 0.12, 0.1, 0.12, [240, 200, 90], { solid: false, e: 128 }); }
      B.house(-30, 4, 1.571, 18, 12, HAL, { h: 5.5, bigDoor: true, kind: 'store', stairs: false });
      B.house(27, -14, 0, 10, 7, HAL, { lit: true, h: 2.9, floors: 2, kind: 'office' });
      B.house(29, 12, 0, 11, 6, HAL, { lit: true, stairs: false, kind: 'barracks' });
      for (let i = 0; i < 6; i++) B.cyl(-18 + (i % 3) * 1.0, 0, -16 + ((i / 3) | 0) * 1.0, 0.36, 1.0, 6, C.drum);
      B.flagPole(10, 16, 7, [52, 70, 90], [210, 206, 196]); B.flagPole(12.5, 16, 6, [176, 40, 34], [40, 42, 40]);
      // the wire fence with a gate toward the region, towers and lights
      const F = 48; B.fence(-F, -F, F, -F, 2.2, C.metal, true); B.fence(-F, -F, -F, F, 2.2, C.metal, true); B.fence(F, -F, F, F, 2.2, C.metal, true); B.fence(-F, F, -5, F, 2.2, C.metal, true); B.fence(5, F, F, F, 2.2, C.metal, true);
      B.tower(-F + 3, F - 3, 2.36, 4.6, true); B.tower(F - 3, -F + 3, -0.79, 4.6, true);
      for (const q of [[-20, 20], [20, -30], [-20, -30], [36, 0], [0, 30]]) B.lampPole(q[0], q[1]);
      B.sandbags(-6, F + 3, 4, 0.4); B.sandbags(6, F + 3, 4, -0.4); B.sign(7, F + 1, 0, false);
      // the firing range: a bench, target boards that fall when hit, and an earth bank behind them
      s.range = { bench: [0, -22] }; B.box(0, 0, -22, 2.4, 0.8, 0.4, C.plank); B.box(-1.2, 0, -23, 0.5, 0.45, 0.3, C.plank, NS);
      s.targets = [];
      for (const q of [[-4, -38], [3, -46], [-1, -58]]) {
        B.box(q[0], 0, q[1], 0.05, 1.0, 0.05, C.wood, NS);
        s.targets.push(B.prop('target', { hp: 10 }, () => { B.box(q[0], 1.0, q[1], 0.35, 0.7, 0.04, [230, 224, 206]); B.box(q[0], 1.25, q[1] + 0.045, 0.14, 0.2, 0.005, [176, 40, 34], NS); }));
      }
      B.box(0, 0, -66, 14, 3, 2, [118, 100, 70]);
      // the training course: crates to climb, a wall to get over, and long grass beyond the east fence
      B.crates(-14, -6, 3); B.box(-18, 0, -4, 0.3, 1.2, 2.5, C.concrete); B.box(-10, 0, -12, 0.6, 1.1, 0.6, C.crate);
      B.table(18, 0, -2, 0, 0.8, 0.5); B.chair(18, 0, -1.3, Math.PI);
      s.course = { start: [6, 14], walk: [-12, 8], sprint: [-24, -16], climb: [-10, -12], table: [18, -2], prints: [[38, 30], [38, 38]], flag: [10, 16], beat: [[-40, -34], [-40, -42], [-34, -42]], grass: [56, -30] };
    },
    // ---- Camp Halyard on its own map: the campaign's home. Walk it; use the stations (F) for the armoury, your locker
    // and the briefing table; train in the warehouse. Busy with contractors, trucks and helicopters.
    halyard(B, s, HAL) {
      const r = B.r, NS = { solid: false }, WH = [222, 218, 206], CO = [120, 120, 114], F = 120, ASP = [64, 66, 64];
      // ---- the camp, in the east half. You only ever see it over the wire from the training course; between jobs Camp
      // Halyard is the menus.
      B.box(100, 0.02, 0, 9, 0.04, 105, ASP, NS); for (let z = -96; z < 100; z += 14) B.box(100, 0.065, z, 0.22, 0.01, 4, WH, NS);       // the airstrip
      s.pads = [[75, 40], [75, 70], [75, 100]];
      for (const q of s.pads) { B.box(q[0], -0.2, q[1], 9, 0.27, 9, CO, { bottom: 1 }); for (const x of [-2.2, 2.2]) B.box(q[0] + x, 0.07, q[1], 0.35, 0.012, 2.8, WH, NS); B.box(q[0], 0.07, q[1], 2.2, 0.012, 0.35, WH, NS); }
      B.house(10, -20, 0, 12, 8, HAL, { lit: true, h: 2.9, floors: 2, kind: 'office' }); B.awning(10, -10, 0); B.flagPole(2, -8, 8, [52, 70, 90], [210, 206, 196]); B.flagPole(4.5, -8, 7, [176, 40, 34], [40, 42, 40]);
      B.house(40, -20, 0, 14, 9, HAL, { lit: true, stairs: false, kind: 'store', bigDoor: true }); B.house(40, 14, Math.PI, 16, 7, HAL, { lit: true, stairs: false, kind: 'barracks' }); B.house(14, 20, Math.PI, 14, 7, HAL, { lit: true, stairs: false, kind: 'barracks' });
      B.house(20, 52, Math.PI, 12, 8, HAL, { lit: true, stairs: false, kind: 'office' });                   // the mess
      s.stations = { table: [10, -10], armoury: [40, -14.4], locker: [40, 9.4], warehouse: [-50, -60] };
      B.fence(-F, -F, F, -F, 2.4, C.metal, true); B.fence(-F, -F, -F, F, 2.4, C.metal, true); B.fence(F, -F, F, F, 2.4, C.metal, true); B.fence(-F, F, -6, F, 2.4, C.metal, true); B.fence(6, F, F, F, 2.4, C.metal, true);
      for (const q of [[-F + 3, F - 3, 2.36], [F - 3, -F + 3, -0.79], [-F + 3, -F + 3, 0.79], [F - 3, F - 3, -2.36]]) B.tower(q[0], q[1], q[2], 5, true);
      for (const q of [[30, -40], [0, 0], [50, 40], [70, -80], [30, 90], [60, -100]]) B.lampPole(q[0], q[1]);
      for (let i = 0; i < 6; i++) B.cyl(60 + (i % 3) * 1.0, 0, -60 + ((i / 3) | 0) * 1.0, 0.36, 1.0, 6, C.drum);
      B.campfire(30, 72); B.bench(27, 72, 1.57); B.bench(33, 72, 1.57); B.crates(56, -30, 4); s.course = null;

      // ---- the training course: the whole west half of the camp, sealed off. Plywood hoardings between the stages and
      // round the outside, high wire on the camp side so you can see the camp but not get to it. Seven stages in a line,
      // each gate opening when its stage is done and shutting behind you once you are well clear of it:
      //   the warehouse (MOVE AND CLIMB, SHOOT, SNEAK: three rooms in a row, the way out at the end of the third)
      //   -> the vehicle yard (VEHICLES, then MAP AND CLUES) -> the checkpoint pen (LIGHTS AND GUARDS) -> the LZ pen.
      const PLY = [176, 150, 108], YW = [168, 142, 104], SH = [150, 146, 136], HH = 3.6, WHH = 7, DK = [40, 40, 36];
      const wallX = (x0, x1, z, h, col, t, gaps) => { let a = x0; for (const g of (gaps || []).concat([[x1, x1]])) { if (g[0] - a > 0.05) B.box((a + g[0]) / 2, 0, z, (g[0] - a) / 2, h, t, col); a = g[1]; } };
      const wallZ = (x, z0, z1, h, col, t, gaps) => { let a = z0; for (const g of (gaps || []).concat([[z1, z1]])) { if (g[0] - a > 0.05) B.box(x, 0, (a + g[0]) / 2, t, h, (g[0] - a) / 2, col); a = g[1]; } };
      // see-through chain-link: posts, rails and strands you can look between, with a solid (unseen) wall behind them
      const wire = (x0, z0, x1, z1, h) => {
        const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), yaw = Math.atan2(dz, dx), n = Math.max(1, Math.round(len / 3)), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
        for (let i = 0; i <= n; i++) B.box(x0 + dx * i / n, 0, z0 + dz * i / n, 0.07, h + 0.2, 0.07, C.metal, NS);
        for (const y of [0.15, h * 0.5, h - 0.05]) B.box(mx, y, mz, len / 2, 0.04, 0.03, C.metal, { solid: false, yaw });
        for (let i = 0, m = Math.round(len / 0.7); i < m; i++) { const u = (i + 0.5) / m; B.box(x0 + dx * u, 0.1, z0 + dz * u, 0.012, h - 0.1, 0.012, [120, 126, 124], NS); }
        for (const y of [h + 0.1, h + 0.25]) B.box(mx, y, mz, len / 2, 0.015, 0.015, [70, 70, 66], { solid: false, yaw });           // barbed wire along the top
        B.box(mx, 0, mz, len / 2, h + 0.3, 0.1, C.metal, { ghost: 1, yaw });
      };
      // a board on a post: the shooting targets (facing +x, toward the firing line, unless o.face is set)
      const board = (x, z, y, hw, hh, kind, post) => B.prop(kind || 'target', { hp: 10 }, () => {
        if (post) B.box(x, 0, z, 0.05, y, 0.05, C.wood, NS);
        B.box(x, y, z, 0.04, hh, hw, [230, 224, 206]); B.box(x + 0.045, y + hh * 0.55, z, 0.005, hh * 0.3, hw * 0.4, [176, 40, 34], NS);
      });
      // a hanging lamp (it can be shot out): the light, a shade and a bright bulb, burning day and night
      const lamp = (x, z, y, rad) => { const L = { kind: 'lamp', x: B.wx(x, z), y: B.oy + y, z: B.wz(x, z), ph: 0, rad, site: s, day: 1, room: B.room(-76, -90, 32, 22, -0.5, WHH + 0.1) }; B.w.lights.push(L); B.box(x, y + 0.2, z, 0.015, WHH - y - 0.2, 0.015, C.dark, NS);
        return B.prop('lamp', { light: L, hp: 1 }, () => { B.box(x, y + 0.04, z, 0.34, 0.12, 0.34, C.metal, NS); B.box(x, y - 0.03, z, 0.2, 0.07, 0.2, C.lamp, { e: 255, solid: false }); B.box(x, y - 0.03, z, 0.3, 0.22, 0.3, C.metal, { ghost: 1 }); }); };
      const D = s.drill = {};
      // ---- the warehouse: x -108..-44, z -112..-68, its own shell with a roof. Three rooms in a row, each the full width.
      B.box(-76, 0.01, -90, 32, 0.05, 22, [104, 102, 96], NS);
      wallX(-108, -44, -112, WHH, SH, 0.25); wallX(-108, -44, -68, WHH, SH, 0.25, [[-54, -46]]); wallZ(-108, -112, -68, WHH, SH, 0.25); wallZ(-44, -112, -68, WHH, SH, 0.25);
      B.box(-76, WHH, -90, 32.3, 0.3, 22.3, [112, 112, 106]);
      for (let x = -104; x <= -48; x += 8) B.box(x, WHH - 0.6, -90, 0.12, 0.25, 22, C.metal, NS);                                       // roof girders
      wallX(-108, -44, -97, WHH, PLY, 0.12, [[-54, -48]]); wallX(-108, -44, -83, WHH, PLY, 0.12, [[-104, -98]]);
      for (const q of [[-76, -111.7, 'MOVE AND CLIMB'], [-76, -96.8, 'SHOOT'], [-76, -82.8, 'SNEAK']]) B.box(q[0], 3.2, q[1], 2.6, 0.45, 0.02, DK, NS);
      // the gates: boards that close each opening (put away until the course needs them)
      D.gates = [B.prop('gate', { hp: 1e9 }, () => B.box(-51, 0, -97, 3.1, 4.6, 0.16, [150, 128, 92])), B.prop('gate', { hp: 1e9 }, () => B.box(-101, 0, -83, 3.1, 4.6, 0.16, [150, 128, 92]))];
      D.exitGate = B.prop('gate', { hp: 1e9 }, () => { B.box(-50, 0, -68, 4.1, 5.2, 0.22, [120, 124, 118]); for (let y = 0.4; y < 5; y += 0.5) B.box(-50, y, -67.75, 4.1, 0.03, 0.02, [96, 100, 94], NS); });
      // room 1, MOVE AND CLIMB: crates to climb, a platform with a ladder; plenty of light
      B.crates(-80, -100, 2); B.box(-62, 0, -101, 2, 2.4, 1.5, PLY); B.ladder(-62, -102.6, 0, 2.4, 0, 1);
      for (const x of [-100, -84, -68, -52]) lamp(x, -104.5, 5, 10);
      // room 2, SHOOT: a firing line at the east end and a lane 50 m long. Three close boards, five that pop up, one that
      // slides on a rail, two at the far end.
      B.sandbags(-57, -91, 3, Math.PI / 2); B.box(-55, 0.02, -90, 0.06, 0.01, 6, [220, 200, 60], NS);
      D.targets = [-94, -90, -86].map(z => board(-64, z, 1.0, 0.35, 0.7, 'target', true));
      D.pop = [[-74, -94], [-78, -89], [-81, -94.5], [-76, -85], [-83, -87.5]].map(q => { B.box(q[0], 0, q[1], 0.25, 0.3, 0.45, C.metal); return board(q[0], q[1], 0.3, 0.35, 0.8, 'target', true); });
      B.box(-90, 0, -90, 0.12, 0.12, 5.5, C.metal, NS); D.mover = board(-90, -95, 0.6, 0.35, 0.8, 'target', true); D.rail = [-95, -85];
      D.long = [-93, -88].map(z => board(-103, z, 1.0, 0.45, 0.9, 'target', true));
      B.box(-106.5, 0, -90, 1, 2.6, 6.5, [118, 100, 70]);                                                                            // the sand bank behind
      for (const x of [-100, -84, -68, -52]) lamp(x, -90, 5, 10);
      // room 3, SNEAK: dark, with pools of light. The guard walks a loop in the middle under a lamp you can shoot out. A
      // quick way along the crates on the north side; a slow one, flat on your belly, under the shelving on the south side.
      for (const x of [-96, -84, -72, -62]) B.crates(x, -81.2, 2);
      for (let x = -98; x <= -58; x += 4) {
        for (const sx of [-1.9, 1.9]) for (const sz of [-1.1, 1.1]) B.box(x + sx, 0, -70 + sz, 0.04, 2.5, 0.04, C.metal, NS);
        for (const y of [0.7, 1.5, 2.3]) B.box(x, y, -70, 2, 0.06, 1.15, [128, 104, 72]);
        for (let k = 0; k < 3; k++) if (r() < 0.7) B.box(x - 1.3 + k * 1.3, 1.56 + (r() < 0.5 ? 0.8 : 0), -70 + (r() - 0.5) * 0.6, 0.4, 0.5, 0.4, C.crate, NS);
      }
      lamp(-88, -77, 4, 6); D.beatLamp = lamp(-74, -77, 4, 6); lamp(-60, -76, 4, 6); lamp(-50, -71, 4, 7);
      B.box(-105.5, 2.4, -71, 2.3, 0.06, 2.3, [40, 42, 36], { solid: false, bottom: 1 }); B.box(-106, 0, -74, 1.2, 1.6, 0.08, [176, 40, 34]);
      Object.assign(D, { start: [-104, -104], walk: [-94, -104], sprint: [-70, -108], climb: [-80, -100], ladder: [-62, -102.6], gate1: [-51, -97],
        gate2: [-101, -83], beat: [[-92, -79], [-58, -79], [-58, -75], [-92, -75]], dark: [-105, -71], lampAt: [-74, -77], crawl: [-99, -70], exit: [-50, -68], out: [-50, -60] });

      // ---- outside: the vehicle yard, x -112..-4, z -68..20, with the driving track; the way into the pens in its south wall
      wallX(-112, -108, -68, HH, YW, 0.15); wallX(-44, -4, -68, HH, YW, 0.15);
      wallZ(-112, -68, 112, HH, YW, 0.15); wire(-4, -68, -4, 112, 4);
      wallX(-112, -4, 20, HH, YW, 0.15, [[-104, -96]]); wallX(-112, -4, 68, HH, YW, 0.15, [[-18, -10]]); wallX(-112, -4, 112, HH, YW, 0.15);
      B.box(-100, HH + 0.1, 19.6, 4.4, 0.4, 0.05, DK, NS); B.box(-14, HH + 0.1, 67.6, 4.4, 0.4, 0.05, DK, NS);
      D.yardGates = [B.prop('gate', { hp: 1e9 }, () => B.box(-100, 0, 20, 4.2, HH, 0.18, [150, 128, 92])), B.prop('gate', { hp: 1e9 }, () => B.box(-14, 0, 68, 4.2, HH, 0.18, [150, 128, 92]))];
      for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, x = -58 + Math.cos(a) * 38, z = -24 + Math.sin(a) * 26; B.box(x, 0.02, z, 4, 0.04, 4, ASP, { solid: false, yaw: a }); if (i % 3 === 0) B.cyl(-58 + Math.cos(a) * 44, 0, -24 + Math.sin(a) * 32, 0.36, 1.0, 6, C.drum); }
      D.truckTargets = [-70, -82, -94].map(x => { B.box(x, 0, 15, 0.05, 1.4, 0.05, C.wood, NS); return board(x, 15, 1.4, 0.8, 1.1, 'target', false); });
      B.box(-108.5, 0, 15, 1.5, 3, 4.5, [118, 100, 70]);
      // pen one, the mock checkpoint (z 20..68): its own generator and lamps, a guard house, a barrier, cover
      B.house(-56, 54, Math.PI / 2, 3.2, 3, MIL, { kind: 'guard', stairs: false, h: 2.4 }); B.sandbags(-72, 52, 4, 0); B.sandbags(-28, 34, 4, 0); B.hedgehog(-62, 34, 0.4); B.crates(-96, 58, 3); B.crates(-48, 30, 3); B.crates(-24, 60, 3);
      B.box(-46, 0, 44, 0.15, 1.1, 0.15, [206, 206, 200]); for (let i = 0; i < 5; i++) B.box(-44.6 + i * 1.8, 1.0, 44, 0.9, 0.1, 0.05, i % 2 ? [206, 206, 200] : [196, 40, 34], NS);
      for (const q of [[-92, 34], [-64, 46], [-36, 56], [-20, 36]]) { B.box(q[0], 0, q[1], 0.06, 3.6, 0.06, C.metal, NS); const L = { kind: 'lamp', x: B.wx(q[0], q[1]), y: B.oy + 3.4, z: B.wz(q[0], q[1]), ph: 0, rad: 10, site: s, mock: 1, day: 1 }; B.w.lights.push(L); B.prop('lamp', { light: L, hp: 1 }, () => B.box(q[0], 3.5, q[1], 0.22, 0.16, 0.22, C.lamp, { e: 128 })); }
      B.powerGen(-82, 28, 0.3, 'mockgen');
      // pen two, the LZ (z 68..112): a watch tower, plywood screens to hide behind, the landing pad
      B.tower(-96, 104, 0, 5, false);
      for (const q of [[-62, 86, 0], [-48, 100, 1.57], [-84, 82, 0.3], [-40, 84, 0], [-70, 104, 0]]) B.box(q[0], 0, q[1], 3, 2.2, 0.12, YW, { yaw: q[2] });
      B.box(-30, 0.02, 98, 7, 0.04, 7, [120, 120, 114], NS); for (const sx of [-1.6, 1.6]) B.box(-30 + sx, 0.065, 98, 0.35, 0.01, 2.4, [226, 222, 206], NS); B.box(-30, 0.065, 98, 1.6, 0.01, 0.35, [226, 222, 206], NS);
      Object.assign(D, { bike: [-41, -57], far: [-96, -24], back: [-36, 8], truck: [-30, 13], yardGate: [-100, 16], radio: [-93, 17.5], penC: [-100, 26], gateA: [-100, 20], gateB: [-14, 68],
        instr: [[[-84, 42], [-34, 42]], [[-44, 58], [-8, 58]]], penD: [-14, 74], tower: [-96, 104], seen: [-78, 96], lz: [-30, 98],
        // where each stage starts (a skip, a restart or a paint hit puts you here), its facing, and the ground it covers [x0, z0, x1, z1]
        stage: [null, [[-104, -104], Math.PI / 2], [[-50, -93], -Math.PI / 2], [[-101, -79], Math.PI / 2], [[-50, -60], Math.PI], [[-36, 8], -Math.PI / 2], [[-100, 26], Math.PI], [[-14, 74], Math.PI]],
        rect: [null, [-108, -112, -44, -97], [-108, -97, -44, -83], [-108, -83, -44, -68], [-112, -68, -4, 20], [-112, -68, -4, 20], [-112, 20, -4, 68], [-112, 68, -4, 112]],
        wh: [-108, -112, -44, -68] });
    },
    // A hunter's stand: a small roofed platform up a ladder, with a cold fire ring below.
    hide(B, s) {
      const r = B.r, h = 3.3, top = h + 0.15, thatch = s.biome === 'jungle' || s.biome === 'savannah';
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(sx * 0.92, 0, sz * 0.92, 0.08, h + 2.0, 0.08, C.wood);
      B.box(0, h, 0, 1.08, 0.15, 1.08, C.plank, { bottom: 1 });
      B.box(0, top, -1.03, 1.08, 0.95, 0.04, C.wood); B.box(-1.03, top, 0, 0.04, 0.95, 1.08, C.wood); B.box(1.03, top, 0, 0.04, 0.95, 1.08, C.wood);
      B.box(-0.74, top, 1.03, 0.34, 0.95, 0.04, C.wood); B.box(0.74, top, 1.03, 0.34, 0.95, 0.04, C.wood);
      B.roof(0, h + 2.0, 0, 1.4, 1.4, thatch ? 0.9 : 0.5, thatch ? [150, 132, 82] : C.dark, C.dark);
      B.box(0, h * 0.5, -0.92, 0.92, 0.06, 0.04, C.wood, { solid: false }); B.box(-0.92, h * 0.5, 0, 0.04, 0.06, 0.92, C.wood, { solid: false }); B.box(0.92, h * 0.5, 0, 0.04, 0.06, 0.92, C.wood, { solid: false });
      B.ladder(0, 1.25, 0, top, 0, -1);
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; B.box(3.2 + Math.cos(a) * 0.5, 0, 2.2 + Math.sin(a) * 0.5, 0.13, 0.15, 0.11, C.stone, { solid: false, yaw: a }); }
      B.box(3.2, 0, 2.2, 0.35, 0.06, 0.35, C.ash, { solid: false, yaw: 0.5 }); B.box(4.4, 0, 1.4, 0.7, 0.3, 0.18, C.dark, { yaw: 0.7 });
      if (r() < 0.5) B.box(-2.4, 0, 1.2, 0.3, 0.6, 0.3, C.crate, { yaw: 0.3 });
    },
    // A roadside shelter: a roof on posts with a bench, a signpost and a drum or two.
    shelter(B, s) {
      const r = B.r, st = STYLE[s.biome];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(sx * 1.7, 0, sz * 1.2, 0.08, 2.3, 0.08, C.wood);
      B.roof(0, 2.3, 0, 2.1, 1.6, st.roof === 'thatch' ? 1.1 : 0.7, st.roofCol, st.trim);
      B.box(0, 0, -0.95, 1.4, 0.45, 0.2, C.plank); B.box(0, 0.45, -1.12, 1.4, 0.5, 0.04, C.plank, { solid: false });
      B.box(0.2, 0, 0.25, 0.55, 0.72, 0.38, C.wood);
      B.box(3.2, 0, 1.8, 0.05, 2.3, 0.05, C.wood, { solid: false }); B.box(3.2, 1.95, 1.8, 0.55, 0.13, 0.02, C.plank, { solid: false, yaw: 0.35 }); B.box(3.2, 1.62, 1.8, 0.48, 0.13, 0.02, C.plank, { solid: false, yaw: -0.6 });
      B.cyl(-2.7, 0, 0.9, 0.36, 1.0, 6, C.drum); if (r() < 0.5) B.cyl(-2.9, 0, -0.1, 0.36, 1.0, 6, C.drum);
      if (r() < 0.6) B.crates(2.2, -1.6, 2);
      B.sign(-3.3, -1.6, 0.5);
    },
    bridge(B, s) {
      if (s.crest > 0.5) { BUILD.highBridge(B, s); return; }
      const hw = s.kind ? 0.85 : 2.3, hl = s.len / 2 + 3, col = s.kind ? C.plank : C.concrete;
      B.box(0, 0, 0, hw, 0.4, hl, col, { bottom: 1 });
      B.box(-hw + 0.06, 0.4, 0, 0.06, 0.9, hl, s.kind ? C.wood : C.metal);
      if (!s.kind) B.box(hw - 0.06, 0.4, 0, 0.06, 0.9, hl, C.metal);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B.box(sx * (hw + 0.25), 0.2, sz * (hl + 0.6), 0.07, 1.0, 0.07, s.kind ? C.wood : C.concrete, { solid: false }); B.box(sx * (hw + 0.25), 0.95, sz * (hl + 0.6), 0.075, 0.12, 0.075, [176, 60, 44], { solid: false }); }
      for (let z = -hl + 5; z < hl - 3; z += s.kind ? 7 : 12) {
        const bed = B.w.heightAt(B.wx(0, z), B.wz(0, z)) - s.y;
        if (bed < -0.5) B.box(0, bed - 0.4, z, hw * 0.75, 0.4 - bed, s.kind ? 0.12 : 0.5, s.kind ? C.dark : C.concrete, { solid: false });
      }
    }
  };

  // A raised road bridge: the deck climbs from each bank to clear the water by a boat's height in the middle.
  BUILD.highBridge = function (B, s) {
    const hw = 2.4, hl = s.len / 2 + 3 + s.crest * 2.5, steel = s.style === 'steel', DECK = steel ? C.concrete : [150, 138, 118], STONE = [138, 128, 110], seg = 1.0, n = Math.ceil(hl * 2 / seg);
    const prof = u => steel ? Math.min(1, Math.min(u, 1 - u) / 0.28) : Math.pow(Math.sin(Math.PI * u), 0.6);
    for (let i = 0; i < n; i++) {
      const zc = -hl + (i + 0.5) * (hl * 2 / n), u = (zc + hl) / (hl * 2), y = s.crest * prof(u);
      B.box(0, y, zc, hw, 0.4, hl / n + 0.02, DECK, { bottom: 1 });
      if (steel) { for (const sx of [-1, 1]) if (i % 4 === 0) B.box(sx * (hw + 0.1), y + 0.4, zc, 0.08, 1.9, 0.08, C.metal); for (const sx of [-1, 1]) B.box(sx * (hw + 0.1), y + 2.3, zc, 0.1, 0.12, hl / n + 0.02, C.metal, { solid: false }); for (const sx of [-1, 1]) B.box(sx * (hw - 0.05), y + 0.4, zc, 0.05, 0.9, hl / n + 0.02, C.metal); }
      else { for (const sx of [-1, 1]) { B.box(sx * (hw - 0.15), y + 0.4, zc, 0.25, 0.7, hl / n + 0.02, STONE); B.box(sx * (hw - 0.1), y - 1.1, zc, 0.32, 1.1, hl / n + 0.02, STONE, { solid: false }); } }
    }
    // what holds it up: piers either side of the channel (steel), or the arch's springing stones at the banks (stone)
    for (const zc of steel ? [-hl * 0.55, hl * 0.55] : [-hl * 0.85, hl * 0.85]) { const bed = B.w.heightAt(B.wx(0, zc), B.wz(0, zc)) - s.y, top = s.crest * prof((zc + hl) / (hl * 2)); B.box(0, bed - 0.5, zc, hw * 0.8, top - bed + 0.5, steel ? 0.7 : 1.6, steel ? C.concrete : STONE); }
  };
  G.SITE_BUILD = BUILD;
})(window.G);
