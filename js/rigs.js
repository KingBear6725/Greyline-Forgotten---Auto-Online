'use strict';
// Greyline, Forgotten - (0.26) two oil rigs out at sea, built with the tools of places026.js.
// THE OIL RIG, south of Hesk: held by Corvane's cleaners. Boats tie up at a pontoon on either side; stairs go up to the
// lower deck (the engine hall, the pipe walks, a locked store), from there to the main deck (drill tower, crane, tanks that
// blow up) and the block with the mess, the cabins and the control room, a helipad on its roof. Its flare is lit day and night.
// THE OLD RIG, to the east: empty for years, dark, its floors rusted through and its lowest level under water.
// They are put down after every older place, so every older number in a save still fits.
(function (G) {
  const BUILD = G.SITE_BUILD, { slab, lamp, post, cache, atY } = G.P15, T = G.KIT26, { bar, rail, stairs, runOf, gangway, dark, disc, pipe, winch, vent, engine, crate, tank, helm } = T, NS = { solid: false }, TH = { solid: false, thru: 1 };
  const CC = () => G._site.C;
  const YEL = [190, 146, 52], RUST = [132, 82, 52], RUSTD = [98, 62, 46], STEEL = [92, 98, 100], DECK = [88, 96, 92], DECKR = [104, 86, 72], DK = [42, 42, 44], WHT = [186, 182, 170], GREY = [120, 124, 122], RED = [160, 52, 42], ORG = [204, 98, 44], LEG = [170, 128, 52], WOOD = [118, 92, 64], IN = [150, 150, 140], GRN = [70, 100, 84], BLU = [64, 92, 120];
  G.RIG26 = { flares: [] };

  // ---------------------------------------------------------------- where they are: open sea, over three hundred meters from any older place
  const p15 = G.places15;
  G.places15 = function (w, api) {
    if (p15) p15(w, api);
    const add = s => { s.fixedY = true; s.noRoad = true; s.y = s.y || 0; s.biome = api.biomeAt(s.x, s.z); w.sites.push(s); return s; };
    const R = add({ type: 'oilrig', name: 'oilrig', title: 'The Oil Rig', x: 4010, z: 7030, r: 46, rot: 0, far: 1 });
    // (its locked store is a supply room like the others, f-rooms.js: number nine, on the lower deck, its door toward the pipe walks)
    const p = G.P15.W(R, -16.4, 13.0); add({ type: 'store23', name: 'store26', room: 9, x: p[0], z: p[1], r: 6, rot: R.rot - Math.PI / 2, y: 8 });
    add({ type: 'oldrig', name: 'oldrig', title: 'The Old Rig', x: 7580, z: 3020, r: 34, rot: 0.5, far: 1 });
  };

  // a leg of the rig, standing on the sea bed, with its bands of paint
  const leg = (B, x, z, r, y1, col, rust) => { B.cyl(x, -36, z, r, 36 + 1.6, 12, rust ? RUSTD : DK); B.cyl(x, 1.6, z, r, y1 - 1.6, 12, col); for (let y = 3; y < y1 - 0.5; y += 2.6) B.cyl(x, y, z, r + 0.05, 0.16, 12, rust ? RUST : DK, NS); };
  // a row of windows in a wall w long: openings from x0 with a gap between
  const wins = (n, a, w, gap, o) => Array.from({ length: n }, (_, i) => Object.assign({ at: a + i * (w + gap) + w / 2, w, y0: 1.0, y1: 2.0 }, o || {}));
  // a square lattice tower from half width a at y0 to b at y1, n bays
  const tower = (B, x, z, y0, y1, a, b, n, col, r) => {
    const h = t => a + (b - a) * t, C4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const c of C4) bar(B, [x + c[0] * a, y0, z + c[1] * a], [x + c[0] * b, y1, z + c[1] * b], r, col, 1);
    for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, p = h(t0), q = h(t1), ya = y0 + (y1 - y0) * t0, yb = y0 + (y1 - y0) * t1; for (let k = 0; k < 4; k++) { const c = C4[k], d = C4[(k + 1) & 3]; bar(B, [x + c[0] * q, yb, z + c[1] * q], [x + d[0] * q, yb, z + d[1] * q], r * 0.6, col); if (i || k !== 2) bar(B, [x + c[0] * p, ya, z + c[1] * p], [x + d[0] * q, yb, z + d[1] * q], r * 0.45, col); if (i) bar(B, [x + d[0] * p, ya, z + d[1] * p], [x + c[0] * q, yb, z + c[1] * q], r * 0.45, col); } }
  };
  const flood = (B, x, y, z, ax) => { B.box(x, y, z, 0.2, 0.2, 0.2, DK, NS); B.box(x + ax * 0.15, y - 0.04, z, 0.1, 0.22, 0.18, [240, 232, 200], { solid: false, e: 128 }); };

  // ================================================================ the oil rig
  BUILD.oilrig = function (B, s) {
    const C = CC(), A = 8, M = 14, F2 = M + 3, F3 = M + 6, RF = M + 9, FL = { floor: 1 };
    for (const x of [-16, 16]) for (const z of [-11, 11]) leg(B, x, z, 1.4, M - 0.3, LEG);
    for (const z of [-11, 11]) { bar(B, [-16, 2.4, z], [16, 7.2, z], 0.24, LEG, 1); bar(B, [16, 2.4, z], [-16, 7.2, z], 0.24, LEG, 1); } for (const x of [-16, 16]) { bar(B, [x, 2.4, -11], [x, 7.2, 11], 0.24, LEG, 1); bar(B, [x, 2.4, 11], [x, 7.2, -11], 0.24, LEG, 1); }
    // ---- the lower deck: walks all round, the engine hall on the west half, vessels and pipes on the east
    const g = { bottom: 1 }, HX0 = -17.4, HX1 = -2, HZ = 9.4;
    slab(B, -20, 20, -14, -HZ, A, 0.18, STEEL, [], FL); slab(B, -20, 20, HZ, 14, A, 0.18, STEEL, [], FL); slab(B, -20, HX0, -HZ, HZ, A, 0.18, STEEL, [], FL); slab(B, 17.6, 20, -HZ, HZ, A, 0.18, STEEL, [], FL); slab(B, HX1, 0.4, -HZ, HZ, A, 0.18, STEEL, [], FL); slab(B, 8.0, 10.4, -HZ, HZ, A, 0.18, STEEL, [], FL); slab(B, -20, -13, 14, 16, A, 0.18, STEEL, [], FL);
    slab(B, HX0, HX1, -HZ, HZ, A, 0.3, GREY, [], FL);
    const GE = -12.6, GW = 8.0;
    rail(B, [[20 - 0.06, GE - 1.35], [20 - 0.06, GE]], A, YEL); rail(B, [[19.94, GE + 1.2], [19.94, 13.94]], A, YEL); rail(B, [[-19.94, -13.94], [-19.94, GW - 1.2]], A, YEL); rail(B, [[-19.94, GW], [-19.94, 15.94]], A, YEL);
    rail(B, [[-19.94, -13.94], [-4.6, -13.94]], A, YEL); rail(B, [[-3.4, -13.94], [11.4, -13.94]], A, YEL); rail(B, [[12.6, -13.94], [19.94, -13.94]], A, YEL); rail(B, [[19.94, 13.94], [6.6, 13.94]], A, YEL); rail(B, [[5.4, 13.94], [-13.06, 13.94], [-13.06, 15.94], [-19.94, 15.94]], A, YEL);
    for (const q of [[0.4, 8.0], [10.4, 17.6]]) for (const z of [-HZ, HZ]) rail(B, [[q[0], z], [q[1], z]], A, YEL); for (const x of [0.4, 8.0, 10.4, 17.6]) rail(B, [[x, -HZ], [x, HZ]], A, YEL);
    gangway(B, s, 1, GE, 1, A, 20); gangway(B, s, -1, GW, -1, A, 20);
    B.ladder(12, -14.26, -4.6, A, 0, 1); B.ladder(-4, -14.26, -4.6, A, 0, 1); B.ladder(6, 14.26, -4.6, A, 0, -1);
    // the engine hall: three generators, a switchboard, pipes along the walls
    const hh = M - A - 0.5; B.wall(HX0, -HZ, HX1, -HZ, A, hh, 0.16, GRN, [{ at: 3, w: 1.6, y0: 0, y1: 2.3 }]); B.wall(HX0, HZ, HX1, HZ, A, hh, 0.16, GRN, [{ at: 11.6, w: 1.6, y0: 0, y1: 2.3 }]); B.wall(HX0, -HZ, HX0, HZ, A, hh, 0.16, GRN, wins(4, 2, 1.8, 2.4, { y0: 2.6, y1: 3.6, pane: 1 })); B.wall(HX1, -HZ, HX1, HZ, A, hh, 0.16, GRN, [{ at: 9.4, w: 2.0, y0: 0, y1: 2.4 }]);
    for (const x of [-14, -9.8, -5.6]) { engine(B, x, A, 0, 3.2); B.cyl(x, A + 1.8, -3.4, 0.22, hh - 1.9, 8, RUST, NS); }
    B.box(-9.8, A, -8.9, 3.2, 2.1, 0.35, GREY); for (let i = 0; i < 11; i++) disc(B, -12.6 + i * 0.56, A + 1.55, -8.53, 0, 1, 0.14, i % 4 ? WHT : [96, 168, 120], i % 4 ? 0 : 128); B.box(-15.8, A, 7.6, 0.45, 0.95, 1.4, WOOD); B.locker(-16.9, A, 4.4, Math.PI / 2); B.locker(-16.9, A, 3.7, Math.PI / 2); crate(B, -4, A, 6.6, 3);
    pipe(B, [HX0 + 0.5, A + 3.9, -9], [HX0 + 0.5, A + 3.9, 9], 0.14, RUST); pipe(B, [HX0 + 0.5, A + 4.3, -9], [HX0 + 0.5, A + 4.3, 9], 0.1, YEL); pipe(B, [-17, A + 4.4, 5.5], [-2.4, A + 4.4, 5.5], 0.12, RED);
    for (const x of [-13, -6]) lamp(B, x, A, 0, 4.3, 9.2, hh);
    // the pipe walks: vessels lying between the walks, valves, pipes, drums that blow up
    for (const q of [[4.2, -5.4, 1.5], [4.2, 0.2, 1.5], [14, -4, 1.9], [14, 4.4, 1.7]]) { bar(B, [q[0], A + 0.6, q[1] - 2.2], [q[0], A + 0.6, q[1] + 2.2], q[2], q[2] > 1.6 ? WHT : BLU, 1); for (const e of [-1.6, 1.6]) B.box(q[0], A - 1.8, q[1] + e, 0.3, 1.2, 0.2, STEEL); disc(B, q[0], A + 0.6, q[1] + 2.23, 0, 1, 0.5, DK); }
    for (const z of [-10.0, 10.0]) for (let i = 0; i < 3; i++) pipe(B, [0.8, A + 2.9 + i * 0.36, z + (z > 0 ? 3.6 : -3.6)], [19.4, A + 2.9 + i * 0.36, z + (z > 0 ? 3.6 : -3.6)], 0.13, [RUST, YEL, STEEL][i]); for (const x of [-1.6, 3, 7.6, 13]) for (const z of [-13.6, 13.6]) B.box(x, A, z, 0.08, 5.6, 0.08, STEEL);
    for (const q of [[8.6, 6.4], [9.9, -6.6], [18.0, 8.6], [18.0, -8.8], [0.0, -8.2]]) { pipe(B, [q[0], A, q[1]], [q[0], A + 1.0, q[1]], 0.09, RUST); disc(B, q[0], A + 1.12, q[1], 0, 1, 0.26, RED); }
    for (const q of [[18.2, 11.2], [18.9, 12.0], [10.0, -10.2], [-0.4, 10.4], [0.0, 11.3], [9.8, 10.2], [-18.9, -11.8]]) tank(B, q[0], A, q[1]);
    for (const q of [[19.6, 0, -1], [0.0, 13.6, 0], [9.2, -13.6, 0], [-19.6, 0, 1]]) { B.light(q[0], A + 3.4, q[1], 'lamp', { rad: 13 }); flood(B, q[0], A + 3.2, q[1], q[2]); B.box(q[0], A, q[1], 0.05, 3.2, 0.05, STEEL, NS); }
    // ---- stairs to the main deck: along the east walk, and behind the hall
    const L6 = runOf(M - A), S1 = [18.2, 19.4, -4.2, -4.2 + L6], S2 = [-13, -13 + L6, -13.2, -12.0];
    stairs(B, 18.8, S1[2], 0, 1, A, M, 1.0, STEEL); stairs(B, S2[0], -12.6, 1, 0, A, M, 1.0, STEEL);
    // ---- the main deck
    const HAT = [5.4, 8.6, -1.6, 1.6]; slab(B, -22, 22, -16, 16, M, 0.4, DECK, [S1, S2, HAT], FL);
    for (const x of [-21, -10, 0, 10, 21]) B.box(x, M - 1.0, 0, 0.16, 0.6, 15.8, LEG, NS); for (const z of [-15, 15]) B.box(0, M - 1.0, z, 21.8, 0.6, 0.16, LEG, NS);
    rail(B, [[-21.92, -15.92], [21.92, -15.92], [21.92, 15.92], [-21.92, 15.92], [-21.92, -15.92]], M, YEL);
    rail(B, [[S1[0], S1[3]], [S1[0], S1[2]], [S1[1], S1[2]], [S1[1], S1[3]]], M, YEL); rail(B, [[S2[1], S2[2]], [S2[0], S2[2]], [S2[0], S2[3]], [S2[1], S2[3]]], M, YEL);
    // the block, x -21 to -9, z -9.4 to 9.4: mess and washroom, cabins, control room
    const X0 = -21, X1 = -9, Z0 = -9.4, Z1 = 9.4, h = 2.8, SA = [-10.75, -9.6, 4.6, 4.6 + runOf(3)], SB = [-12.2, -11.05, 4.6, 4.6 + runOf(3)], o1 = z => ({ at: z - Z0, w: 1.0, y0: 0, y1: 2.1 });
    slab(B, X0, X1, Z0, Z1, F2, 0.2, IN, [SA]); slab(B, X0, X1, Z0, Z1, F3, 0.2, IN, [SB]);
    for (const y of [M, F2, F3]) { const top = y === F3; B.wall(X0, Z0, X0, Z1, y, h, 0.18, WHT, wins(6, 0.9, 1.4, 1.7, { pane: 1 })); B.wall(X0, Z0, X1, Z0, y, h, 0.18, WHT, y === M ? [{ at: 9.8, w: 1.0, y0: 0, y1: 2.1 }] : wins(3, 1.4, 1.6, 2.2, { pane: 1 })); B.wall(X0, Z1, X1, Z1, y, h, 0.18, WHT, y === M ? null : wins(2, 1.4, 1.6, 2.2, { pane: 1 })); B.wall(X1, Z0, X1, Z1, y, h, 0.18, WHT, top ? [o1(-8.2)].concat(wins(3, 3.0, 2.6, 0.5, { y0: 0.9, y1: 2.2 })) : y === M ? [o1(-1.4)].concat(wins(1, 14, 1.4, 0, { pane: 1 })) : wins(3, 1.4, 1.4, 3.0, { pane: 1 })); }
    for (const y of [M, F2, F3]) for (let z = Z0 + 1.6; z < Z1; z += 3.1) disc(B, X0 - 0.11, y + 2.45, z, -1, 0, 0.12, DK);
    stairs(B, -10.18, SA[2], 0, 1, M, F2, 1.0, STEEL, { side: 1 }); stairs(B, -11.62, SB[2], 0, 1, F2, F3, 1.0, STEEL, { side: 1 }); rail(B, [[SA[0], SA[3]], [SA[0], SA[2]], [SA[1], SA[2]]], F2, YEL); rail(B, [[SB[0], SB[3]], [SB[0], SB[2]], [SB[1], SB[2]], [SB[1], SB[3]]], F3, YEL);
    // mess and galley on the main deck, the washroom and lockers behind
    B.wall(X0, 4.2, -12.6, 4.2, M, h, 0.12, IN, [{ at: 6.6, w: 1.0, y0: 0, y1: 2.1 }]); B.wall(-12.6, 4.2, -12.6, Z1, M, h, 0.12, IN, null);
    for (const z of [-6.8, -3.4]) { B.table(-17, M, z, 0, 1.7, 0.45); for (const x of [-18.2, -17, -15.8]) { B.chair(x, M, z - 0.8, 0); B.chair(x, M, z + 0.8, Math.PI); } } B.box(-17.4, M, 1.2, 2.6, 0.95, 0.35, STEEL); B.stove(-20.2, M, 3.2, true); B.stove(-19.2, M, 3.2, false); B.shelf(-16.6, M, 3.8, Math.PI, 1.8); B.box(-14.4, M, 3.6, 0.45, 1.8, 0.35, WHT); disc(B, -20.88, M + 2.1, 0, 1, 0, 0.24, WHT);
    for (let i = 0; i < 6; i++) B.locker(-20.6, M, 5.0 + i * 0.62, Math.PI / 2); B.box(-17.4, M, 7.0, 1.4, 0.42, 0.25, WOOD); for (let i = 0; i < 3; i++) B.box(-14.6 + i * 0.7, M, 9.0, 0.28, 0.8, 0.25, WHT);
    // four crew cabins off a passage
    B.wall(-14.6, Z0, -14.6, Z1, F2, h, 0.12, IN, [{ at: 2.2, w: 0.95, y0: 0, y1: 2.05 }, { at: 7.0, w: 0.95, y0: 0, y1: 2.05 }, { at: 11.8, w: 0.95, y0: 0, y1: 2.05 }, { at: 16.4, w: 0.95, y0: 0, y1: 2.05 }]); for (const z of [-4.7, 0, 4.7]) B.wall(X0, z, -14.6, z, F2, h, 0.1, IN, null);
    for (let i = 0; i < 4; i++) { const z = Z0 + 0.65 + i * 4.7; B.bed(-19.7, F2, z + 0.25, 0); B.bed(-19.7, F2, z + 3.1, 0); B.locker(-16.2, F2, z - 0.1, 0); B.desk(-17.4, F2, z + 3.45, Math.PI, false); }
    // the control room: consoles along the windows, screens, the radio, a chart of the wells
    for (const z of [-4.4, -1.2, 2.0]) { B.box(-9.8, F3, z, 0.4, 0.85, 1.3, GREY); B.box(-9.7, F3 + 0.85, z, 0.22, 0.3, 1.2, STEEL, NS); for (let i = 0; i < 4; i++) B.box(-9.93, F3 + 0.92, z - 0.9 + i * 0.6, 0.015, 0.18, 0.2, [[96, 168, 120], [190, 146, 60], [96, 168, 120], [170, 80, 60]][i], { solid: false, e: 255 }); B.chair(-10.9, F3, z, Math.PI / 2); }
    B.box(-20.5, F3, -3, 0.35, 2.0, 2.6, GREY); for (let i = 0; i < 12; i++) B.box(-20.13, F3 + 0.6 + (i % 3) * 0.45, -5 + (i / 3 | 0) * 1.1, 0.015, 0.06, 0.06, i % 5 ? [96, 168, 120] : [220, 80, 60], { solid: false, e: 255 }); B.desk(-19.6, F3, 6.6, 0, true); B.table(-15.6, F3, 0.4, 0, 1.3, 0.7); B.box(-15.6, F3 + 0.8, 0.4, 1.1, 0.02, 0.55, [206, 214, 210], NS); B.locker(-18.6, F3, -9.0, 0); B.locker(-17.9, F3, -9.0, 0);
    for (const y of [M, F2, F3]) { lamp(B, -15, y, -4.6, 5.9, 4.7, h); lamp(B, -15, y, 6.0, 5.9, 3.3, h); }
    // out of the control room: a balcony, and stairs up to the helipad
    slab(B, X1, -7.4, Z0, -3.6, F3, 0.18, STEEL, []); rail(B, [[-8.9, -9.34], [-7.46, -9.34]], F3, YEL); rail(B, [[-7.46, -7.6 + 0.2], [-7.46, -3.66], [-8.9, -3.66]], F3, YEL);
    slab(B, -7.4, -6.0, Z0, -7.4, F3, 0.18, STEEL, []); const HL = runOf(RF - F3); stairs(B, -6.7, -7.4, 0, 1, F3, RF, 1.0, STEEL); rail(B, [[-7.4, -9.34], [-6.06, -9.34], [-6.06, -7.4]], F3, YEL);
    // the helipad
    slab(B, -23, -7.3, -9.0, 8.4, RF, 0.22, [74, 82, 80], []); slab(B, -7.3, -6.1, -7.4 + HL, -7.4 + HL + 1.3, RF, 0.22, [74, 82, 80], []); rail(B, [[-6.1, -7.35 + HL], [-6.1, -6.1 + HL], [-7.3, -6.1 + HL]], RF, YEL);
    const hx = -15.2, hz = -0.3; for (let i = 0; i < 20; i++) { const a = i * 0.31416, b = (i + 1) * 0.31416, p = (t, r) => [hx + Math.cos(t) * r, RF + 0.012, hz + Math.sin(t) * r]; B.lq(p(a, 6.2), p(b, 6.2), p(b, 6.6), p(a, 6.6), YEL, 1.1); } for (const q of [[-1.3, 0, 0.25, 2.2], [1.3, 0, 0.25, 2.2], [0, 0, 1.3, 0.25]]) B.lq([hx + q[0] - q[2], RF + 0.014, hz + q[1] - q[3]], [hx + q[0] + q[2], RF + 0.014, hz + q[1] - q[3]], [hx + q[0] + q[2], RF + 0.014, hz + q[1] + q[3]], [hx + q[0] - q[2], RF + 0.014, hz + q[1] + q[3]], WHT, 1.1);
    for (const q of [[-23, -9, -7.3, -9, 0, -1], [-23, 8.4, -7.3, 8.4, 0, 1], [-23, -9, -23, 8.4, -1, 0]]) { B.lq([q[0], RF - 0.05, q[1]], [q[2], RF - 0.05, q[3]], [q[2] + q[4] * 1.3, RF + 0.25, q[3] + q[5] * 1.3], [q[0] + q[4] * 1.3, RF + 0.25, q[1] + q[5] * 1.3], [60, 66, 64], 0.9); B.box((q[0] + q[2]) / 2 + q[4] * 0.65, RF - 0.04, (q[1] + q[3]) / 2 + q[5] * 0.65, q[4] ? 0.65 : (q[2] - q[0]) / 2, 0.14, q[5] ? 0.65 : (q[3] - q[1]) / 2, DK, { ghost: 1 }); }
    for (const q of [[-22.6, -8.6], [-22.6, 8.0], [-7.7, -8.6], [-7.7, 8.0]]) { B.box(q[0], RF, q[1], 0.1, 0.16, 0.1, [110, 200, 130], { solid: false, e: 128 }); } B.box(-21.6, RF, -8.4, 0.05, 2.6, 0.05, WHT, NS); bar(B, [-21.6, RF + 2.5, -8.4], [-20.2, RF + 2.3, -7.9], 0.14, ORG);
    B.box(-13, RF - 0.02, 9.0, 0.06, 5.5, 0.06, WHT); B.light(-13, RF + 5.6, 9.0, 'beacon', {}); disc(B, -13.4, RF + 3.6, 9.0, 0, 1, 0.7, WHT);
    // ---- the drill tower, with its ladders from stage to stage
    const TX = 7, H1 = M + 11, H2 = M + 22, H3 = M + 33; tower(B, TX, 0, M, H3 + 0.4, 4.3, 1.15, 7, RED, 0.17);
    slab(B, TX - 2.9, TX + 2.9, -2.9, 2.9, H1, 0.14, STEEL, [[TX - 0.5, TX + 0.5, -0.5, 0.5]]); slab(B, TX - 1.95, TX + 1.95, -1.95, 1.95, H2, 0.14, STEEL, [[TX - 0.4, TX + 0.4, -0.4, 0.4]]); slab(B, TX - 1.4, TX + 1.4, -1.4, 1.4, H3, 0.14, STEEL, []);
    B.ladder(TX - 2.95, 0, M, H1, 1, 0); B.ladder(TX + 2.0, 0, H1, H2, -1, 0); B.ladder(TX - 1.45, 0, H2, H3, 1, 0);
    rail(B, [[TX - 2.85, -0.6], [TX - 2.85, -2.85], [TX + 2.85, -2.85], [TX + 2.85, 2.85], [TX - 2.85, 2.85], [TX - 2.85, 0.6]], H1, YEL); rail(B, [[TX + 1.9, 0.6], [TX + 1.9, 1.9], [TX - 1.9, 1.9], [TX - 1.9, -1.9], [TX + 1.9, -1.9], [TX + 1.9, -0.6]], H2, YEL); rail(B, [[TX - 1.35, 0.55], [TX - 1.35, 1.35], [TX + 1.35, 1.35], [TX + 1.35, -1.35], [TX - 1.35, -1.35], [TX - 1.35, -0.55]], H3, YEL);
    bar(B, [TX, M - 6, 0], [TX, M + 17, 0], 0.13, STEEL, 1); B.box(TX, M + 17, 0, 0.4, 1.3, 0.3, YEL); for (const e of [-0.2, 0.2]) bar(B, [TX + e, M + 18.3, 0], [TX + e, H3 - 0.2, 0], 0.03, DK); B.cyl(TX, M, 0, 0.75, 0.3, 12, DK); B.light(TX, H3 + 1.9, 0, 'beacon', {}); B.box(TX, H3, 0, 0.05, 1.7, 0.05, DK, NS);
    for (const q of [[-1.62, 0], [1.62, 0], [0, -1.62], [0, 1.62]]) { const v = q[0] ? [[TX + q[0], -1.62], [TX + q[0], 1.62]] : [[TX - 1.62, q[1]], [TX + 1.62, q[1]]]; if (q[0] !== 1.62) rail(B, v, M, YEL); }
    for (let i = 0; i < 9; i++) bar(B, [TX + 2.2 + (i % 3) * 0.28, M + 0.1, 2.0 + (i / 3 | 0) * 0.3], [TX + 1.4 + (i % 3) * 0.2, H1 - 0.3, 1.6 + (i / 3 | 0) * 0.3], 0.09, STEEL); winch(B, 10.0, M, -3.0, 0); B.at(12.6, 5.4, 0, 0, () => { B.wall(-1.6, -1.4, 1.6, -1.4, M, 2.4, 0.12, BLU, [{ at: 1.6, w: 1.4, y0: 1.0, y1: 1.9 }]); B.wall(-1.6, 1.4, 1.6, 1.4, M, 2.4, 0.12, BLU, null); B.wall(1.6, -1.4, 1.6, 1.4, M, 2.4, 0.12, BLU, null); B.wall(-1.6, -1.4, -1.6, 1.4, M, 2.4, 0.12, BLU, [{ at: 1.4, w: 1.0, y0: 0, y1: 2.05 }]); B.box(0, M + 2.4, 0, 1.8, 0.12, 1.6, BLU, { bottom: 1 }); B.desk(0.6, M, 0.9, Math.PI, false); });
    // ---- the crane: a ladder up its post, and the boom out over the sea with a walk along it
    const KX = 17.5, KZ = 11.6, KY = M + 7; B.cyl(KX, M, KZ, 1.0, 7 - 0.2, 12, YEL); slab(B, KX - 1.9, KX + 2.1, KZ - 1.7, KZ + 1.7, KY, 0.2, STEEL, []); B.ladder(KX - 1.95, KZ - 0.9, M, KY, 1, 0);
    B.box(KX + 0.5, KY, KZ + 1.0, 0.9, 2.1, 0.6, YEL); B.box(KX + 1.42, KY + 0.9, KZ + 1.0, 0.02, 0.9, 0.45, [150, 170, 176], NS); B.box(KX - 1.2, KY, KZ + 0.9, 0.5, 1.3, 0.7, DK); rail(B, [[KX - 1.85, KZ - 0.35], [KX - 1.85, KZ + 1.65], [KX + 2.05, KZ + 1.65], [KX + 2.05, KZ + 0.1]], KY, YEL); rail(B, [[KX - 1.85, KZ - 1.65], [KX + 2.05, KZ - 1.65]], KY, YEL); rail(B, [[KX - 1.85, KZ - 1.65], [KX - 1.85, KZ - 1.4]], KY, YEL);
    const bz = KZ - 0.75, BL = 25; slab(B, KX + 2.1, KX + 2.1 + BL, bz - 0.42, bz + 0.42, KY, 0.1, STEEL, []); for (const e of [-0.8, 0.8]) { bar(B, [KX + 2.0, KY - 0.05, bz + e], [KX + 2.1 + BL, KY - 0.05, bz + e * 0.7], 0.09, YEL, 1); bar(B, [KX + 2.0, KY + 1.5, bz + e], [KX + 2.1 + BL, KY + 1.0, bz + e * 0.7], 0.07, YEL, 1); for (let i = 0; i < 12; i++) { const x = KX + 2.1 + i * BL / 12, y = 1.5 - i / 24; bar(B, [x, KY - 0.05, bz + e], [x + BL / 24, KY + y, bz + e * 0.95], 0.045, YEL); bar(B, [x + BL / 24, KY + y, bz + e * 0.95], [x + BL / 12, KY - 0.05, bz + e], 0.045, YEL); } }
    const ex = KX + 2.1 + BL; rail(B, [[ex - 0.05, bz - 0.6], [ex - 0.05, bz + 0.6]], KY, YEL); bar(B, [KX + 0.4, KY + 5.2, bz], [ex - 1.0, KY + 1.1, bz], 0.03, DK); bar(B, [KX - 0.8, KY, KZ - 0.2], [KX + 0.4, KY + 5.2, bz], 0.12, YEL, 1); bar(B, [KX + 1.8, KY, KZ + 0.2], [KX + 0.4, KY + 5.2, bz], 0.12, YEL, 1); bar(B, [ex - 0.5, KY - 0.1, bz], [ex - 0.5, KY - 9, bz], 0.025, DK); B.box(ex - 0.5, KY - 9.7, bz, 0.2, 0.7, 0.14, YEL); B.light(ex, KY + 1.3, bz, 'beacon', {});
    // ---- the flare: a boom out over the north-east corner, always burning (G.RIG26.flares, drawn by f-rig.js)
    const fa = [20.6, M, -14.6], fb = [35, M + 21, -29]; for (const q of [[0.9, 0], [-0.9, 0], [0, 0.9]]) bar(B, [fa[0] + q[0] * 0.7, fa[1] + q[1], fa[2] + q[0] * 0.7], [fb[0] + q[0] * 0.25, fb[1] + q[1] * 0.4, fb[2] + q[0] * 0.25], 0.13, RED, 1);
    for (let i = 0; i < 12; i++) { const P = (t, q) => { const k = 0.7 - 0.45 * t; return [fa[0] + (fb[0] - fa[0]) * t + q[0] * k, fa[1] + (fb[1] - fa[1]) * t + q[1], fa[2] + (fb[2] - fa[2]) * t + q[0] * k]; }, a = i / 12, b = (i + 1) / 12; bar(B, P(a, [0.9, 0]), P(b, [-0.9, 0]), 0.05, RED); bar(B, P(a, [-0.9, 0]), P(b, [0, 0.7]), 0.05, RED); bar(B, P(a, [0, 0.7]), P(b, [0.9, 0]), 0.05, RED); }
    B.cyl(fb[0], fb[1], fb[2], 0.35, 1.8, 9, DK); B.light(fb[0], fb[1] + 4, fb[2], 'fire', { rad: 48 }); G.RIG26.flares = [{ x: B.wx(fb[0], fb[2]), y: fb[1] + 2.0, z: B.wz(fb[0], fb[2]) }]; bar(B, [21.6, M, -10], [20.6, M + 9, -14.6], 0.05, DK); bar(B, [16, M, -15.6], [20.9, M + 9, -14.9], 0.05, DK);
    // ---- cargo, pipes, tanks and cover on the main deck
    for (let i = 0; i < 10; i++) bar(B, [14.2 + (i % 5) * 0.42, M + 0.45 + (i > 4 ? 0.36 : 0), -13.4], [14.2 + (i % 5) * 0.42, M + 0.45 + (i > 4 ? 0.36 : 0), -6.4], 0.17, i % 3 ? RUST : STEEL, 1); for (const z of [-12.6, -7.2]) B.box(15, M, z, 1.4, 0.28, 0.12, YEL);
    const cont = (x, y, z, yaw, col) => B.box(x, y, z, 1.25, 2.6, 3.05, col, { yaw }); cont(1.2, M, -11.8, Math.PI / 2, BLU); cont(1.2, M + 2.6, -11.8, Math.PI / 2, [150, 70, 50]); cont(-4.6, M, 12.4, Math.PI / 2, [80, 110, 70]); cont(3.0, M, 12.2, 0, [140, 126, 70]); cont(-5.6, M, -6.0, 0, [138, 64, 46]);
    // two big fuel tanks lying in their cradles, and drums by them
    for (const q of [[10.6, 12.6], [-5.2, 5.6]]) { B.prop('boom', { hp: 160 }, () => { bar(B, [q[0] - 1.9, M + 1.25, q[1]], [q[0] + 1.9, M + 1.25, q[1]], 0.85, [196, 190, 176], 1); for (const e of [-1.2, 1.2]) B.box(q[0] + e, M, q[1], 0.12, 0.5, 0.7, DK); disc(B, q[0] - 1.92, M + 1.25, q[1], -1, 0, 0.5, RED); disc(B, q[0] + 1.92, M + 1.25, q[1], 1, 0, 0.5, RED); }); }
    for (const q of [[8.2, 14.6], [7.4, 14.9], [13.4, 14.4], [-2.6, 6.4], [-2.8, 5.4], [1.2, 4.6], [11.0, -9.2], [11.8, -9.6], [19.6, 6.0], [-7.2, 14.8]]) tank(B, q[0], M, q[1]);
    crate(B, -0.6, M, 9.6, 3); crate(B, 16.4, M, 2.6, 3); crate(B, 5.6, M, -8.6, 2); vent(B, -7.0, M, 2.2, 0, 1, 1.4); vent(B, 20.8, M, -4.8, -1, 0, 1.4);
    for (const q of [[-8, 15.4, 0], [8, -15.4, 0], [21.4, 3, -1], [0.4, 15.4, 0], [-20, 15.4, 0]]) { B.light(q[0], M + 4.4, q[1], 'lamp', { rad: 15 }); flood(B, q[0], M + 4.2, q[1], q[2]); B.box(q[0], M, q[1], 0.06, 4.2, 0.06, STEEL, NS); }
    // ---- the men, taken in turn from every level: the first eleven are there however few you are
    const P = [[0, 8.6, M, 1, 0], [-17, -2, M, 1, 0], [-10.6, -3.0, F3, 1, 0], [19, -11.4, A, 1, 0], [-9.8, 4.6, A, 0, 1], [TX - 1.6, -1.6, H1, -1, -1], [KX + 0.2, KZ - 1.0, KY, 1, 0], [-15, -7.4, RF, 0, -1], [3.2, -6, M, 0, -1], [-19.2, 9.4, A, -1, 0], [-13.2, 2, F2, 1, 0],
      [15, 9.2, M, 1, 1], [9.2, 8, A, 0, 1], [-19.2, -8, M, -1, 0], [18.6, -14, M, 1, -1], [-16.6, 7.6, RF, 0, 1], [-11.8, 7, A, 1, 0], [-4, -12.8, A, 0, -1], [-15.6, 6.4, F3, -1, 0], [TX + 1.2, 1.2, H2, 1, 1], [0, -14.4, M, 0, -1], [-6.8, 9.4, M, 0, 1],
      [19, 9.6, A, 1, 0], [-13.4, -6, F2, 0, 1], [16.4, -2.2, M, 1, 0], [-4.4, -6, A, 1, 0], [KX + 18, bz, KY, 1, 0], [9.2, -8.4, A, 0, -1], [-1.2, 1.8, M, -1, 0], [-19, -12.6, A, -1, -1], [12.4, -14.6, M, 0, -1]];
    for (const q of P) post(s, q[0], q[1], q[2], q[3], q[4]);
    // ---- what is kept here
    cache(s, -4.2, -8.4, A + 0.6, { kind: 'crate', fl: 'mil' }); cache(s, -20.2, 8.9, M + 0.6, { kind: 'locker', fl: 'mil', tale: 'CORVANE OFFSHORE. SHIFT NOTICE. The well is dry and has been for two years. The flare stays lit: from the shore a rig with a flare is a rig at work, and nobody rows out to ask a rig at work what it is for.' });
    cache(s, -15.4, -8.6, F2 + 0.6, { kind: 'locker', fl: 'mil' }); cache(s, -20.0, 8.6, F3 + 0.6, { kind: 'case', fl: 'mil', tale: 'Control log. Cleaning teams go out by helicopter, two nights in the week. What comes back is weighed, numbered and shipped south. The heavy stores are locked on the lower deck. The key stays with one of the men, never on the board.' });
    cache(s, ex - 1.3, bz + 0.05, KY + 0.6, { kind: 'cache', fl: 'sea', tale: 'Lunch spot. Best view on the job and the foreman will not climb out here. If you found my tin, leave the tea.' }); cache(s, TX + 0.7, 0.7, H3 + 0.6, { kind: 'case', fl: 'mil' });
    cache(s, 13.1, 5.0, M + 0.6, { kind: 'crate', fl: 'mil' }); cache(s, 15.2, 12.0, A + 0.6, { kind: 'cache', fl: 'sea' });
  };

  // ================================================================ the old rig
  BUILD.oldrig = function (B, s) {
    const C = CC(), L0 = -1.3, L1 = 5, L2 = 9.2, X = 13, Z = 10, hx = 10.8, hz = 8.0, OW = [142, 138, 124], OI = [116, 110, 96];
    for (const x of [-11.4, 11.4]) for (const z of [-8.6, 8.6]) leg(B, x, z, 1.1, L1 - 0.2, RUST, 1); for (const x of [-11.4, 11.4]) bar(B, [x, 1.6, -8.6], [x, 4.4, 8.6], 0.2, RUSTD, 1); bar(B, [-11.4, 4.4, -8.6], [6, 1.9, -8.6], 0.2, RUSTD, 1);
    // ---- the flooded level: a steel box between the legs, its floor under the tide
    const SD = [2.0, 3.2, -5.6, -5.6 + Math.ceil((L1 - L0) / 0.3) * 0.27]; slab(B, -8.6, 8.6, -6.6, 6.6, L0, 0.25, RUSTD, []); for (const z of [-6.6, 6.6]) B.wall(-8.6, z, 8.6, z, L0 - 1.5, L1 - 0.2 - L0 + 1.5, 0.16, RUSTD, z > 0 ? [{ at: 4, w: 1.6, y0: 1.7, y1: 4.2 }] : null); for (const x of [-8.6, 8.6]) B.wall(x, -6.6, x, 6.6, L0 - 1.5, L1 - 0.2 - L0 + 1.5, 0.16, RUSTD, null); B.wall(-1.2, -6.6, -1.2, 6.6, L0, L1 - 0.2 - L0, 0.12, RUST, [{ at: 9.6, w: 1.1, y0: 0, y1: 2.3 }]);
    engine(B, 6.0, L0, 1.2, 2.4); B.cyl(-6.8, L0, -4.6, 1.0, 3.4, 11, RUST); B.cyl(-4.2, L0, -5.0, 0.8, 2.8, 11, RUSTD); pipe(B, [-8.2, L0 + 3.9, -6], [-8.2, L0 + 3.9, 6], 0.14, RUST); pipe(B, [-6.8, L0 + 3.4, -4.6], [-1.4, L0 + 4.4, -4.6], 0.1, RUST); pipe(B, [4.4, L0 + 4.4, 6.0], [8.3, L0 + 1.0, 6.2], 0.1, RUST); B.box(-3.2, L0, 4.6, 0.6, 1.4, 0.6, WOOD, { yaw: 0.5 }); B.shelf(-8.2, L0, 2.0, Math.PI / 2, 1.6); B.cyl(4.6, L0, -4.8, 0.32, 0.9, 8, RUST); bar(B, [0.4, L0, 5.6], [3.6, L0 + 2.6, 3.4], 0.12, RUST, 1);
    dark(B, -8.5, 8.5, -6.5, 6.5, L0 - 1, L1 - 0.2, 0.92);
    // ---- the living deck: a walk all round the outside; inside a passage, bunks, galley, workshop, sick bay; holes where the floor has gone
    const G1 = [-8.2, -5.9, -1.0, 1.3], G2 = [6.2, 8.4, -4.4, -2.6], G3 = [-2.6, -0.9, 3.6, 5.6]; slab(B, -X, X, -Z, Z, L1, 0.2, DECKR, [SD, G1, G2, G3]);
    for (const q of [G1, G2, G3]) for (let i = 0; i < 6; i++) { const t = i / 6, x = i % 2 ? q[0] + (q[1] - q[0]) * t : (i % 4 ? q[0] : q[1]), z = i % 2 ? (i % 3 ? q[2] : q[3]) : q[2] + (q[3] - q[2]) * t, dx = i % 2 ? 0 : (x === q[0] ? 0.35 : -0.35), dz = i % 2 ? (z === q[2] ? 0.35 : -0.35) : 0; B.lq([x - 0.2, L1 - 0.02, z - 0.2], [x + 0.2, L1 - 0.02, z + 0.2], [x + dx + 0.1, L1 - 0.5, z + dz], [x + dx - 0.1, L1 - 0.4, z + dz], RUST, 0.8); }
    const h = L2 - L1 - 0.25, br = (n, a, w, g) => wins(n, a, w, g, { y0: 1.1, y1: 2.0 });
    B.wall(-hx, -hz, hx, -hz, L1, h, 0.16, OW, [{ at: 3.2, w: 1.3, y0: 1.1, y1: 2.0 }, { at: 8.0, w: 1.1, y0: 0, y1: 2.1 }, { at: 14.6, w: 1.3, y0: 1.1, y1: 2.0 }, { at: 18.4, w: 1.3, y0: 1.1, y1: 2.0 }]); B.wall(-hx, hz, hx, hz, L1, h, 0.16, OW, br(2, 2, 1.3, 2.4).concat([{ at: 13.2, w: 1.1, y0: 0, y1: 2.1 }, { at: 18.6, w: 1.3, y0: 1.1, y1: 2.0 }])); B.wall(-hx, -hz, -hx, hz, L1, h, 0.16, OW, [{ at: 4, w: 1.3, y0: 1.1, y1: 2.0 }, { at: 12, w: 1.3, y0: 1.1, y1: 2.0 }]); B.wall(hx, -hz, hx, hz, L1, h, 0.16, OW, [{ at: 7.4, w: 1.1, y0: 0, y1: 2.1 }, { at: 12.4, w: 1.3, y0: 1.1, y1: 2.0 }]);
    // the passage across the middle, and the walls between the rooms
    B.wall(-hx, -1.6, 0.6, -1.6, L1, h, 0.12, OI, [{ at: 2.0, w: 1.0, y0: 0, y1: 2.05 }, { at: 9.4, w: 1.0, y0: 0, y1: 2.05 }]); B.wall(4.4, -1.6, hx, -1.6, L1, h, 0.12, OI, [{ at: 1.0, w: 1.0, y0: 0, y1: 2.05 }]); B.wall(-hx, 1.8, hx, 1.8, L1, h, 0.12, OI, [{ at: 3.0, w: 1.0, y0: 0, y1: 2.05 }, { at: 11.8, w: 1.0, y0: 0, y1: 2.05 }, { at: 18.2, w: 1.0, y0: 0, y1: 2.05 }]); B.wall(-4.6, -hz, -4.6, -1.6, L1, h, 0.12, OI, null); B.wall(4.4, -hz, 4.4, -1.6, L1, h, 0.12, OI, null); B.wall(-4.0, 1.8, -4.0, hz, L1, h, 0.12, OI, null); B.wall(4.4, 1.8, 4.4, hz, L1, h, 0.12, OI, null);
    stairs(B, 2.6, SD[2], 0, 1, L0, L1, 1.0, RUST, { rise: 0.3 }); B.box(-7.05, L1 - 0.02, 0.25, 1.4, 0.07, 0.26, WOOD, { bottom: 1, yaw: 0.04 }); rail(B, [[SD[0], SD[3] - 0.05], [SD[0], SD[2]], [SD[1], SD[2]], [SD[1], SD[3] - 0.05]], L1, RUST);
    for (const q of [[-9.9, -6.8, 0], [-7.8, -6.8, 0], [-5.6, -6.8, 0]]) B.bed(q[0], L1, q[1], q[2]); B.locker(-5.0, L1, -2.4, -Math.PI / 2); B.locker(-5.0, L1, -3.1, -Math.PI / 2); B.shelf(-3.4, L1, -7.7, 0, 1.4); B.box(0.2, L1, -7.4, 0.9, 0.95, 0.4, WOOD); B.box(0.6, L1 + 0.95, -7.4, 0.14, 0.16, 0.22, RED, NS); B.box(-3.9, L1, -4.2, 0.35, 0.95, 1.2, WOOD);
    B.bed(9.9, L1, -6.6, 0); B.bed(5.4, L1, -6.6, 0); B.box(9.8, L1, -2.2, 0.6, 1.7, 0.25, WHT); disc(B, 9.8, L1 + 1.2, -2.47, 0, -1, 0.16, RED);
    B.table(-7.6, L1, 5.4, 0.3, 1.2, 0.45); B.chair(-8.4, L1, 6.4, 2.6); B.chair(-6.6, L1, 4.4, 0.5); B.chair(-5.2, L1, 6.8, 1.2); B.stove(-10.2, L1, 7.3, false); B.shelf(-10.5, L1, 3.6, Math.PI / 2, 1.4); B.table(0.4, L1, 6.6, 0, 1.0, 0.45); B.chair(0.9, L1, 5.6, 0); B.box(1.9, L1, 2.6, 0.5, 1.6, 0.4, GREY, { yaw: 0.2 }); B.desk(9.2, L1, 7.4, Math.PI, true); B.shelf(10.5, L1, 4.4, -Math.PI / 2, 1.6); B.chair(8.6, L1, 5.8, 1.9);
    B.box(-3.2, L1, 0.6, 0.12, 0.12, 1.4, RUST, { yaw: 1.1 }); for (let i = 0; i < 5; i++) bar(B, [-9 + i * 4.1, L2 - 0.3, -1.2 + (i % 2) * 2.4], [-8.6 + i * 4.1, L2 - 1.1 - (i % 3) * 0.4, -0.9 + (i % 2) * 2], 0.02, DK);
    dark(B, -hx, hx, -hz, hz, L1 - 0.2, L2 - 0.2, 0.9); { const lx = 7.4, lz = 0; B.light(lx, L1 + 2.6, lz, 'lamp', { rad: 5, quiet: 1, always: 1, room: B.room(lx, lz, 3.4, 1.8, L1 - 0.4, L2, 0, 0, 0) }); B.box(lx, L1 + 2.7, lz, 0.1, 0.1, 0.18, [170, 60, 46], { solid: false, e: 255 }); }
    const GX = -6.6; rail(B, [[12.94, 3.4], [12.94, GX + 1.2]], L1, RUST); rail(B, [[12.94, GX], [12.94, -9.94], [2.2, -9.94]], L1, RUST); rail(B, [[-1.0, -9.94], [-6.2, -9.94]], L1, RUST); rail(B, [[-7.4, -9.94], [-12.94, -9.94], [-12.94, 1.8]], L1, RUST); rail(B, [[-12.94, 5.0], [-12.94, 9.94], [-4.0, 9.94]], L1, RUST); rail(B, [[-1.4, 9.94], [5.4, 9.94]], L1, RUST); rail(B, [[6.6, 9.94], [12.94, 9.94], [12.94, 7.2]], L1, RUST);
    gangway(B, s, 1, GX, 1, L1, X); B.ladder(-6.8, -10.26, -4.6, L1, 0, 1); B.ladder(6.0, 10.26, -4.6, L1, 0, -1); B.ladder(-13.26, 3.4, -4.6, L1, 1, 0);
    // ---- the top: rusted plates with gaps, the stump of the tower and the rest of it lying across, a radio hut, half a helipad
    const SU = [-12.6, -11.4, -7.6, -7.6 + runOf(L2 - L1)]; stairs(B, -12.0, SU[2], 0, 1, L1, L2, 1.0, RUST); slab(B, -X, X, -Z, Z, L2, 0.25, DECKR, [SU, [-2.4, 0.8, -6.4, -3.9], [7.6, 10.2, 2.4, 4.8]]);
    rail(B, [[-12.94, -9.94], [-3, -9.94]], L2, RUST); rail(B, [[1.2, -9.94], [12.94, -9.94], [12.94, -2.6]], L2, RUST); rail(B, [[12.94, 1.4], [12.94, 9.94], [3.6, 9.94]], L2, RUST); rail(B, [[-1, 9.94], [-12.94, 9.94], [-12.94, -9.94]], L2, RUST); rail(B, [[SU[1], SU[3] - 0.1], [SU[1], SU[2]], [-12.94, SU[2]]], L2, RUST);
    tower(B, 4.6, -1.4, L2, L2 + 9, 2.8, 2.0, 2, RUST, 0.15); slab(B, 2.5, 6.7, -3.5, 0.7, L2 + 9, 0.12, RUSTD, [[4.6, 6.7, -1.2, 0.7]]); B.ladder(2.44, -1.4, L2, L2 + 9, 1, 0);
    for (const e of [-1, 1]) for (const y of [0.35, 2.0]) bar(B, [1.6 + e * 0.8, L2 + 1.2 + y, 0.6 + e * 0.8], [-9.6 + e * 0.35, L2 + 0.2 + y * 0.6, 9.2 + e * 0.35], 0.11, RUST, 1); for (let i = 0; i < 7; i++) { const t = i / 7, u = (i + 1) / 7, p = (k, e, y) => [1.6 - 11.2 * k + e * (0.8 - 0.45 * k), L2 + 1.2 - k + y * (1 - 0.4 * k), 0.6 + 8.6 * k + e * (0.8 - 0.45 * k)]; bar(B, p(t, -1, 0.35), p(u, 1, 0.35), 0.045, RUST); bar(B, p(t, 1, 0.35), p(u, 1, 2.0), 0.045, RUST); bar(B, p(t, -1, 2.0), p(u, -1, 0.35), 0.045, RUST); }
    B.at(-8.4, -5.4, 0, 0, () => { B.wall(-2.2, -2.0, 2.2, -2.0, L2, 2.5, 0.12, OW, [{ at: 2.2, w: 1.4, y0: 1.0, y1: 1.9 }]); B.wall(-2.2, 2.0, 2.2, 2.0, L2, 2.5, 0.12, OW, [{ at: 3.2, w: 1.0, y0: 0, y1: 2.05 }]); B.wall(-2.2, -2.0, -2.2, 2.0, L2, 2.5, 0.12, OW, null); B.wall(2.2, -2.0, 2.2, 2.0, L2, 2.5, 0.12, OW, null); B.box(0, L2 + 2.5, 0, 2.4, 0.14, 2.2, OW, { bottom: 1 }); B.desk(-0.6, L2, -1.4, 0, true); B.chair(-0.6, L2, -0.4, 0.4); B.shelf(-1.9, L2, 0.8, Math.PI / 2, 1.2); B.box(1.8, L2 + 2.64, -1.6, 0.05, 5.2, 0.05, DK, NS); }); dark(B, -10.5, -6.3, -7.3, -3.5, L2 - 0.2, L2 + 2.5, 0.5);
    slab(B, 6.0, 16.6, 5.4, 9.9, L2 + 0.9, 0.2, [84, 80, 74], [[13.4, 15.2, 7.4, 9.9]]); for (const q of [[7, 6.2], [7, 9], [12, 6.2], [12, 9]]) B.box(q[0], L2, q[1], 0.12, 0.72, 0.12, RUST); stairs(B, 5.95 - runOf(0.9), 7.6, 1, 0, L2, L2 + 0.9, 1.2, RUST);
    for (let i = 0; i < 5; i++) B.cyl(10.6 + (i % 2) * 0.8, L2, -7.8 + (i >> 1) * 0.8, 0.33, 0.95, 8, i & 1 ? RUST : RUSTD); winch(B, 8.4, L2, -8.4, 0.2); vent(B, -4.6, L2, 3.4, 0, 1, 1.0); vent(B, 0.6, L2, 5.6, 0, 1, 1.0);
    B.box(13.6, L1, -8.6, 0.5, 0.1, 0.4, RUST, NS);
    // ---- what the crew left behind
    cache(s, -7.6, -3.0, L1 + 0.6, { kind: 'locker', fl: 'sea', tale: 'Bunk four. They told us six weeks more and then the helicopter. That was in October. The company radio plays the same message every hour and it is not even about us.' });
    cache(s, -1.8, 7.3, L1 + 0.6, { kind: 'cache', fl: 'sea', tale: 'Mess list, last page. Tins: 31. Men: 9. Somebody has crossed out the 9 and written 8. Somebody has crossed out the 8.' });
    cache(s, 7.0, -6.6, L1 + 0.6, { kind: 'case', fl: 'sea', tale: 'Sick bay. It is the noise that gets to them, not the cold. The legs groan on the turn of the tide and the men say it sounds like someone walking under the floor. I have counted the crew twice tonight.' });
    cache(s, -10.0, -5.2, L2 + 0.6, { kind: 'case', fl: 'mil', tale: 'Radio hut. No answer on any band but one. A man on it asked how many of us there were and whether anyone on Haldrey knew. I said nobody. I think that was the wrong thing to say.' });
    cache(s, -7.2, 5.4, L0 + 0.6, { kind: 'case', fl: 'mil', tale: 'If you are reading this the tide was low enough. They came at night with no lights, grey clothes, very polite. We put the good things down here where the water keeps them. Take them. Do not light a fire on the top deck. That is how they knew.' });
    cache(s, 5.6, -4.8, L0 + 0.6, { kind: 'crate', fl: 'sea' }); cache(s, 5.2, -2.8, L2 + 9.6, { kind: 'cache', fl: 'sea' });
  };
})(window.G);
