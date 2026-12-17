'use strict';
// Greyline, Forgotten - (0.13) Morrow Isle made over, and the test range on Range Island.
//
// Morrow Isle: the quarantine station is a walled compound now. Inside the wire: the hospital (three floors you can go
// all through, and a basement with the morgue and a cold room behind a steel door with a keypad), its two ward wings,
// the isolation huts, the incinerator room, the generator house and the laundry, watch towers and the gate. Outside it:
// the staff village (the doctor's house, the nurses' quarters, the canteen, a small chapel and its graves), a road
// round the island for the garrison's trucks, and a boathouse by the pier.
//
// Range Island: the army's test range, out beyond the south-east shore. Fenced; two bunkers, an observation post, a
// firing range with targets and a berm, wrecks shot to pieces, and a tunnel under it all. The garrison holdouts there
// are the hardest on Haldrey.
(function (G) {
  const BUILD = G.SITE_BUILD, C = G.SITE_C, STYLE = G.SITE_STYLE, MIL = G.SITE_MIL, NS = { solid: false };
  const WH = [186, 184, 172], WH2 = [202, 200, 190], RF = [92, 98, 104], TR = [104, 108, 112], LINO = [128, 134, 126], MET = [150, 154, 156], STEEL = [112, 120, 126];
  const TILE = [176, 186, 182], GREY = [130, 128, 122], BOARD = [120, 100, 74], CONC = [140, 140, 132], EARTH = [104, 92, 70], DK = [40, 40, 40];
  const HSP = { wall: WH, trim: TR, roof: 'gable', roofCol: RF, floor: LINO };
  const STONE = STYLE.moor, COAST = STYLE.coast;
  const PI = Math.PI;

  // the ground under a local point, as a height in the frame
  const gy = (B, lx, lz) => B.w.heightAt(B.wx(lx, lz), B.wz(lx, lz)) - B.oy;
  // a world point into the frame
  const toL = (B, x, z) => { const dx = x - B.ox, dz = z - B.oz; return [dx * B.c + dz * B.s, -dx * B.s + dz * B.c]; };

  // A high wire fence on steel posts that keeps to the ground, with barbed wire along the top. Each panel can be shot
  // through or driven down, like any wire fence.
  function wire(B, x0, z0, x1, z1, h) {
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), yaw = Math.atan2(dz, dx), n = Math.max(1, Math.round(len / 3)), o = { solid: false, yaw };
    for (let i = 0; i <= n; i++) { const x = x0 + dx * i / n, z = z0 + dz * i / n, y = gy(B, x, z); B.box(x, y - 0.3, z, 0.05, h + 0.75, 0.05, C.metal, NS); }
    for (let i = 0; i < n; i++) {
      const mx = x0 + dx * (i + 0.5) / n, mz = z0 + dz * (i + 0.5) / n, hl = len / n / 2, y = gy(B, mx, mz);
      B.prop('wire', { hp: 160 }, () => {
        B.box(mx, y + 0.05, mz, hl, h - 0.1, 0.015, [92, 98, 96], o); B.box(mx, y + h - 0.05, mz, hl, 0.05, 0.03, C.metal, o);
        for (const k of [0.2, 0.34]) B.box(mx, y + h + k, mz, hl, 0.012, 0.012, [58, 58, 58], o);
        B.box(mx, y - 0.2, mz, hl, h + 0.2, 0.06, C.metal, { ghost: 1, yaw });
      });
    }
  }
  // An old dry-stone wall, knee high, that keeps to the ground.
  function stoneWall(B, x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), yaw = Math.atan2(dz, dx), n = Math.max(1, Math.round(len / 1.4));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = x0 + dx * t, z = z0 + dz * t, y = gy(B, x, z), hh = 0.55 + B.r() * 0.35;
      if (B.r() < 0.08) continue;                                                // a gap where it has fallen
      B.box(x, y - 0.25, z, len / n / 2 + 0.04, hh + 0.25, 0.3, [[118, 114, 106], [104, 100, 94], [128, 124, 114]][(B.r() * 3) | 0], { yaw });
    }
  }
  // a hospital bed: a steel frame, a mattress, a rail at the head (the head toward -z of its own turn)
  function hbed(B, x, y, z, yaw, made) {
    const o = { solid: false, yaw }, h = B._o(x, z, yaw, 0, -0.98);
    B.box(x, y, z, 0.44, 0.42, 0.98, MET, { yaw, ghost: 1 });
    B.box(x, y + 0.36, z, 0.45, 0.06, 1.0, MET, o); B.box(x, y + 0.42, z, 0.42, 0.13, 0.96, made === false ? [150, 146, 132] : [214, 214, 206], o);
    if (made !== false) { const p = B._o(x, z, yaw, 0, -0.72); B.box(p[0], y + 0.55, p[1], 0.3, 0.07, 0.17, [226, 226, 220], o); }
    B.box(h[0], y, h[1], 0.45, 1.05, 0.03, MET, o);
    for (const sx of [-1, 1]) { const p = B._o(x, z, yaw, sx * 0.42, 0.95); B.box(p[0], y, p[1], 0.025, 0.36, 0.025, MET, NS); }
  }
  // a trolley on wheels, with a sheet over it now and then
  function gurney(B, x, y, z, yaw, sheet) {
    const o = { solid: false, yaw };
    B.box(x, y + 0.82, z, 0.33, 0.05, 0.95, MET, o); B.box(x, y + 0.87, z, 0.3, 0.06, 0.9, [196, 196, 188], o);
    if (sheet) B.box(x, y + 0.93, z, 0.24, 0.12, 0.8, [214, 212, 204], o);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = B._o(x, z, yaw, sx * 0.28, sz * 0.85); B.box(p[0], y + 0.07, p[1], 0.02, 0.76, 0.02, MET, NS); B.box(p[0], y, p[1], 0.05, 0.07, 0.05, DK, NS); }
    B.box(x, y, z, 0.3, 0.9, 0.9, MET, { yaw, ghost: 1 });
  }
  // a wheelchair
  function wheelchair(B, x, y, z, yaw) {
    const o = { solid: false, yaw };
    B.box(x, y + 0.45, z, 0.24, 0.04, 0.24, [70, 76, 80], o); const b = B._o(x, z, yaw, 0, -0.24); B.box(b[0], y + 0.49, b[1], 0.24, 0.45, 0.02, [70, 76, 80], o);
    for (const sx of [-1, 1]) { const p = B._o(x, z, yaw, sx * 0.27, -0.05); B.cyl(p[0], y, p[1], 0.3, 0.04, 10, DK, { solid: false }); }
  }
  // a lamp on the ceiling: on after dark while the garrison has power
  function lamp(B, x, y, z, rad, rm) {
    const L = B.light(x, y - 0.1, z, 'lamp', { rad, indoor: 1, room: rm });
    B.prop('lamp', { light: L, hp: 1 }, () => { B.box(x, y + 0.18, z, 0.015, 0.14, 0.015, C.dark, NS); B.box(x, y, z, 0.11, 0.18, 0.11, C.lamp, { e: 128 }); });
    return L;
  }
  // a filing cabinet against a wall (its front toward +z of its own turn)
  function cabinet(B, x, y, z, yaw) {
    B.box(x, y, z, 0.24, 1.3, 0.3, [96, 104, 100], { yaw });
    for (let k = 0; k < 4; k++) { const p = B._o(x, z, yaw, 0, 0.305); B.box(p[0], y + 0.18 + k * 0.3, p[1], 0.2, 0.12, 0.006, [80, 86, 84], { solid: false, yaw }); }
  }
  // papers scattered on a floor
  function papers(B, x, y, z, n) { for (let i = 0; i < n; i++) B.box(x + (B.r() - 0.5) * 1.6, y + 0.005, z + (B.r() - 0.5) * 1.2, 0.11, 0.003, 0.15, [222, 216, 196], { solid: false, yaw: B.r() * 3 }); }

  // ================================================================ the hospital
  // 44 m by 14, three floors of 3.6 m; a corridor down the middle of each floor with rooms either side; the stair up in
  // the east end of the back; the stair down to the basement in the west end of the ground floor. Local +z is the back.
  function hospital(B, s) {
    const HX = 22, HZ = 7, T = 0.3, XI = HX - T, ZI = HZ - T, FY = [0, 3.6, 7.2], TOP = 10.8, CZ = 1.3, PT = 0.15;
    const caches = s.caches || (s.caches = []), cache = (lx, y, lz, o) => caches.push(Object.assign({ x: B.wx(lx, lz), y: B.oy + y, z: B.wz(lx, lz), yaw: B.rot }, o));
    // which rooms each floor has, front and back: the partitions along x
    const PARTS = [{ f: [-13, -5, 5, 13], b: [-13, -3, 3, 15] }, { f: [0, 13], b: [-9, 3, 15] }, { f: [-15, -8, -1, 6, 13], b: [-9, 3, 15] }];
    let k = 0;
    const plank = [];
    const wop = (at, xc, side, f) => {
      const i = k++, y0 = 1.0, y1 = 2.45;
      if (i % 7 === 3 && side) { plank.push([xc, side, FY[f]]); return { at, w: 1.3, y0, y1 }; }      // boarded up
      if (i % 7 === 5) return { at, w: 1.3, y0, y1 };                                         // the glass long gone
      return { at, w: 1.3, y0, y1, win: 1, trim: TR };
    };
    // the windows of a long wall: evenly through each room, clear of the partitions (and of the door on the ground floor)
    const longWins = (parts, f, side, door) => {
      const out = [], edges = [-HX + 0.4].concat(parts, [HX - 0.4]);
      for (let i = 0; i + 1 < edges.length; i++) {
        const a = edges[i], b = edges[i + 1], n = Math.max(1, Math.floor((b - a) / 3.2));
        for (let j = 0; j < n; j++) { const x = a + (b - a) * (j + 0.5) / n; if (door && Math.abs(x) < door + 1.2) continue; if (b - a < 2.4) continue; out.push(wop(x + HX, x, side, f)); }
      }
      if (door) out.push({ at: HX, w: door * 2, y0: 0, y1: side < 0 ? 2.6 : 2.2 });
      return out.sort((p, q) => p.at - q.at);
    };
    for (let f = 0; f < 3; f++) {
      const y = FY[f], P = PARTS[f];
      B.wall(-HX, -HZ + T / 2, HX, -HZ + T / 2, y, 3.6, T, WH, longWins(P.f, f, -1, f === 0 ? 1.1 : 0));
      B.wall(-HX, HZ - T / 2, HX, HZ - T / 2, y, 3.6, T, WH, longWins(P.b, f, 1, f === 0 ? 0.7 : 0));
      for (const sx of [-1, 1]) B.wall(sx * (HX - T / 2), -ZI, sx * (HX - T / 2), ZI, y, 3.6, T, WH, [wop(2.55, 0, 0, f), wop(10.85, 0, 0, f)]);
    }
    for (const [x, side, y] of plank) for (let i = 0; i < 3; i++) B.box(x, y + 1.15 + i * 0.45, side * (HZ + 0.03), 0.78, 0.08, 0.02, BOARD, { solid: false, yaw: (i - 1) * 0.12 * side });
    // floors: the ground slab is open over the stair to the basement; each upper one over its flight of stairs
    const slab = (y, x0, x1, z0, z1, o) => B.box((x0 + x1) / 2, y, (z0 + z1) / 2, (x1 - x0) / 2, 0.12, (z1 - z0) / 2, LINO, o);
    { const a = -21.3, b = -13.8; slab(0, -XI, a, -ZI, ZI); slab(0, b, XI, -ZI, ZI); slab(0, a, b, -ZI, -1.2); slab(0, a, b, 1.2, ZI); }
    const SX0 = 16.5, SX1 = 20.4, F1Z = [1.95, 3.15], F2Z = [4.45, 5.65], BO = { bottom: 1 };
    for (const [y, hz] of [[3.6, F1Z], [7.2, F2Z]]) { slab(y, -XI, SX0, -ZI, ZI, BO); slab(y, SX1, XI, -ZI, ZI, BO); slab(y, SX0, SX1, -ZI, hz[0], BO); slab(y, SX0, SX1, hz[1], ZI, BO); }
    B.box(0, TOP, 0, HX, 0.14, HZ, [118, 120, 116], BO); B.roof(0, TOP + 0.14, 0, HX + 0.5, HZ + 0.5, 2.6, RF, WH);
    B.box(0, TOP + 0.14, 0, XI, 0.3, ZI, WH, { ghost: 1 });
    // the stairs: up along z 2.55 to the first floor, back along z 5.05 to the second
    { const n = 13, sh = 3.6 / n, run = (SX1 - SX0) / n;
      for (let i = 0; i < n; i++) B.box(SX0 + (i + 0.5) * run, 0.12, 2.55, run / 2, (i + 1) * sh, 0.58, [150, 150, 144]);
      for (let i = 0; i < n; i++) B.box(SX1 - (i + 0.5) * run, 3.72, 5.05, run / 2, (i + 1) * sh, 0.58, [150, 150, 144]);
      // rails round the holes
      const rail = (x0, z0, x1, z1, y) => { const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0); B.box((x0 + x1) / 2, y, (z0 + z1) / 2, alongX ? Math.abs(x1 - x0) / 2 : 0.03, 1.0, alongX ? 0.03 : Math.abs(z1 - z0) / 2, MET); };
      rail(SX0, F1Z[0] - 0.05, SX1, F1Z[0] - 0.05, 3.72); rail(SX0 - 0.05, F1Z[0] - 0.05, SX0 - 0.05, F1Z[1] + 0.05, 3.72); rail(SX0, F1Z[1] + 0.05, SX1, F1Z[1] + 0.05, 3.72);
      rail(SX0, F2Z[0] - 0.05, SX1, F2Z[0] - 0.05, 7.32); rail(SX1 + 0.05, F2Z[0] - 0.05, SX1 + 0.05, F2Z[1] + 0.05, 7.32); rail(SX0, F2Z[1] + 0.05, SX1, F2Z[1] + 0.05, 7.32);
      // the side of the first flight, where it rises out of the ground floor's corridor
      B.box((SX0 + SX1) / 2, 0.12, F1Z[0] - 0.05, (SX1 - SX0) / 2, 1.0, 0.03, MET, NS);
      // round the stair down to the basement: open at its west end, where it starts
      rail(-19.6, -1.33, -13.8, -1.33, 0.12); rail(-19.6, 1.33, -13.8, 1.33, 0.12); rail(-13.75, -1.33, -13.75, 1.33, 0.12); }
    // ---- inside walls: the corridor and the partitions, floor by floor. ops: doorways (x of each)
    const DW = 1.1, dOp = (x0, xs, w) => xs.map(x => ({ at: x - x0, w: w || DW, y0: 0, y1: 2.15 }));
    const cw = (fy, x0, x1, z, xs, w) => B.wall(x0, z, x1, z, fy + 0.12, 3.48, PT, WH2, dOp(x0, xs, w));
    const pw = (fy, x, z0, z1) => B.wall(x, z0, x, z1, fy + 0.12, 3.48, PT, WH2, null);
    // ground floor
    cw(0, -13, -5, -CZ, [-9]); cw(0, 5, 13, -CZ, [9]); cw(0, 13, XI, -CZ, [17]); cw(0, -13, -3, CZ, [-8]); cw(0, 3, 15, CZ, [9]);
    for (const x of [-13, -5, 5, 13]) pw(0, x, -ZI, -CZ - 0.075); for (const x of [-13, -3, 3, 15]) pw(0, x, CZ + 0.075, ZI);
    // first floor
    cw(3.6, -XI, XI, -CZ, [-11, 6.5, 17], 1.5); cw(3.6, -XI, 15, CZ, [-15, -3, 9], 1.5);
    for (const x of [0, 13]) pw(3.6, x, -ZI, -CZ - 0.075); for (const x of [-9, 3, 15]) pw(3.6, x, CZ + 0.075, ZI);
    // second floor
    const cells = [-18.35, -11.5, -4.5, 2.5, 9.5];
    cw(7.2, -XI, XI, -CZ, cells.concat([17.35])); cw(7.2, -XI, 15, CZ, [-15, -3, 9]);
    for (const x of [-15, -8, -1, 6, 13]) pw(7.2, x, -ZI, -CZ - 0.075); for (const x of [-9, 3, 15]) pw(7.2, x, CZ + 0.075, ZI);
    // doors that still hang: the offices, the records, the isolation rooms
    const door = (x, fy, side, open) => B.door(x, fy + 0.13, side * CZ, DW - 0.05, 2.05, [176, 178, 170], true, side, open);
    door(-9, 0, -1, true); door(9, 0, -1, false); door(17, 0, -1, true); door(-8, 0, 1, false); door(9, 0, 1, true);
    cells.forEach((x, i) => door(x, 7.2, -1, i % 2 === 0)); door(17.35, 7.2, -1, false);
    // ---- the way in: double doors long gone at the front, a canopy, steps; a plain door at the back
    B.box(0, 0, -HZ - 0.6, 2.2, 0.12, 0.6, C.stone, NS);
    B.box(0, 2.85, -HZ - 1.3, 2.4, 0.1, 1.3, [120, 122, 118], { solid: false, bottom: 1 }); for (const sx of [-1, 1]) B.box(sx * 2.2, 0, -HZ - 2.4, 0.07, 2.85, 0.07, MET, NS);
    B.box(0, 3.0, -HZ - 0.04, 2.6, 0.32, 0.03, [214, 210, 196], NS); B.box(0, 3.08, -HZ - 0.07, 2.2, 0.16, 0.005, [150, 40, 36], NS);
    B.door(0, 0.13, HZ - T / 2, 1.36, 2.1, [150, 154, 150], true, 1, true);
    // ---- what is in the rooms
    const f0 = 0.12, f1 = 3.72, f2 = 7.32;
    // ground floor: the hall and the desk
    B.box(-2.4, f0, -3.6, 1.6, 1.05, 0.3, [150, 140, 120]); B.box(-2.4, f0 + 1.05, -3.6, 1.65, 0.04, 0.34, [96, 84, 70], NS); B.box(-3.7, f0, -2.6, 0.3, 1.05, 0.7, [150, 140, 120]);
    for (const x of [1.6, 3.4]) B.box(x, f0, -6.2, 0.8, 0.42, 0.22, [110, 90, 66]);
    wheelchair(B, 3.8, f0, -3.0, 2.2); papers(B, 0.5, f0, -4.0, 6); B.board(-4.75, f0, -5.5, PI / 2);
    // offices, the pharmacy
    B.desk(-9, f0, -5.6, 0, false); B.chair(-9, f0, -4.9, PI); cabinet(B, -12.5, f0, -3.5, PI / 2); cabinet(B, -12.5, f0, -4.2, PI / 2); papers(B, -8.5, f0, -3.5, 5);
    B.shelf(9, f0, -6.45, 0, 2.4, 'bottles'); B.shelf(12.6, f0, -3.6, -PI / 2, 2.2, 'bottles'); B.box(7, f0, -3.2, 1.4, 0.95, 0.3, [140, 132, 116]);
    B.desk(19.5, f0, -5.7, 0, true); B.chair(19.5, f0, -5.0, PI); cabinet(B, 21.3, f0, -2.4, -PI / 2); B.locker(14, f0, -6.3, 0);
    // the records room: rows of shelves of files (one of them says what was done here)
    for (const z of [3.0, 5.0]) for (const x of [-11.2, -8.6, -6.0]) B.shelf(x, f0, z, 0, 2.2, 'boxes');
    papers(B, -5, f0, 2.4, 9); cabinet(B, -3.45, f0, 5.8, -PI / 2);
    cache(-4.2, f0, 2.0, { fl: 'civ', tale: 'Patient 31, from Gallery 4. Admitted with no fever and no cough. Given the course on day three, as ordered from the mainland. Pupils pinned by night; fits by morning. Moved to the basement.' });
    // the back hall, the consulting room, the stair hall
    for (const x of [-2.2, 2.2]) B.box(x, f0, 6.2, 0.9, 0.42, 0.25, [110, 90, 66]);
    B.desk(12.5, f0, 6.2, PI, false); B.chair(12.5, f0, 5.5, 0); hbed(B, 5, f0, 4.0, PI / 2, false); B.box(7.2, f0, 5.2, 0.04, 1.8, 0.9, [150, 168, 150], NS); cabinet(B, 14.6, f0, 2.4, -PI / 2);
    gurney(B, -18.5, f0, -4.6, PI / 2, false); gurney(B, -16, f0, 4.8, 1.4, true); wheelchair(B, -20.4, f0, 5.6, 0.6);
    // first floor: two long wards at the front, the theatre and a small ward at the back
    for (let x = -20; x <= -2; x += 2.6) hbed(B, x, f1, -5.6, 0, B.r() < 0.7);
    for (let x = 1.6; x <= 11.6; x += 2.5) { if (x > 9) { gurney(B, x, f1, -4.6, 0.3, B.r() < 0.5); continue; } hbed(B, x, f1, -5.6, 0, B.r() < 0.5); }
    cache(-6.3, f1, -2.6, { fl: 'civ', tale: 'Patient 12. A tremor, then the fits. The orderlies are told it is a fever and to wear the masks. The masks are no use against a fever, and every one of them knows it.' });
    B.desk(17.4, f1, -5.8, 0, false); B.chair(17.4, f1, -5.1, PI); B.shelf(21.45, f1, -3.6, -PI / 2, 2.0, 'tins'); cabinet(B, 13.5, f1, -4.5, PI / 2);
    // the operating theatre: tiles, a table under a big lamp, a trolley of instruments, a sink
    B.box(-15.35, f1 + 0.003, 4.0, 6.2, 0.005, 2.6, TILE, NS);
    B.box(-15.4, f1, 4.0, 0.3, 0.8, 0.3, MET); B.box(-15.4, f1 + 0.8, 4.0, 0.36, 0.1, 1.0, [96, 110, 104]);
    B.cyl(-15.4, 3.6 + 3.6 - 0.9, 4.0, 0.55, 0.22, 10, [200, 202, 196], { solid: false }); B.box(-15.4, 7.2 - 0.68, 4.0, 0.02, 0.68, 0.02, MET, NS);
    B.box(-13.6, f1, 3.0, 0.3, 0.85, 0.22, MET, { solid: false }); B.box(-13.6, f1 + 0.85, 3.0, 0.34, 0.03, 0.26, [190, 190, 184], NS);
    B.box(-20.8, f1, 5.8, 0.5, 0.88, 0.4, [196, 198, 192]); B.box(-20.8, f1 + 0.88, 5.8, 0.36, 0.05, 0.28, [160, 170, 176], NS); cabinet(B, -10, f1, 6.2, PI);
    // the scrub room, the small ward
    for (const x of [-7, -5.4, -3.8]) { B.box(x, f1, 6.35, 0.5, 0.88, 0.3, [196, 198, 192]); B.box(x, f1 + 0.88, 6.35, 0.38, 0.05, 0.22, [160, 170, 176], NS); }
    for (const x of [-0.2, 0.4, 1.0, 1.6]) B.locker(x, f1, 2.0, PI); gurney(B, -5, f1, 3.2, PI / 2, true);
    for (const x of [4.5, 7, 9.5, 12]) hbed(B, x, f1, 5.6, PI, B.r() < 0.6);
    // second floor: the isolation rooms, the director's office, the archive, the staff room, the dispensary
    for (const x of cells) { hbed(B, x + 1.4, f2, -5.6, 0, B.r() < 0.5); B.chair(x - 1.6, f2, -3.0, B.r() * 3); B.box(x - 1.6, f2, -6.35, 0.4, 0.75, 0.3, [120, 110, 96]); }
    B.desk(18.2, f2, -5.4, 0, false); B.chair(18.2, f2, -4.7, PI); B.shelf(21.45, f2, -4.0, -PI / 2, 2.4, 'boxes'); cabinet(B, 13.5, f2, -5.8, PI / 2); papers(B, 17, f2, -3, 6);
    cache(20.6, f2, -2.4, { fl: 'mil', tale: 'From the mainland, to the director: the cold room stays shut. The code is changed every week and kept by Dr Lennox alone. Nobody else goes down, and nothing comes up.' });
    for (const x of [-20, -17.4, -14.8, -12.2]) B.shelf(x, f2, 6.45, PI, 2.2, 'boxes'); papers(B, -16, f2, 3.2, 10);
    B.table(-3, f2, 4.4, 0, 1.1, 0.5); for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.chair(-3 + sx * 0.6, f2, 4.4 + sz * 0.85, sz > 0 ? PI : 0); B.stove(-8.3, f2, 6.2, 10.8);
    B.box(9, f2, 6.3, 5.6, 0.9, 0.36, [150, 150, 144]); B.box(9, f2 + 0.9, 6.3, 5.7, 0.04, 0.4, [80, 84, 82], NS); B.shelf(3.45, f2, 4.0, PI / 2, 2.0, 'bottles');
    // lamps: the garrison keeps the hall, the corridor and the first floor lit
    lamp(B, 0, 3.3, -4, 8, B.room(0, -4, 5, 2.7, 0.1, 3.6)); lamp(B, -6, 3.3, 0, 9, B.room(0, 0, 21.7, 1.3, 0.1, 3.6)); lamp(B, 6, 6.9, 0, 9, B.room(0, 0, 21.7, 1.3, 3.7, 7.2));
    // ---- the basement: the stair down from the west end of the ground floor, the morgue, the cold room behind its door
    basement(B, s);
  }

  function basement(B, s) {
    const y0 = B.oy + 0.12, yb = B.oy - 4.0, P = (lx, w, y) => ({ x: B.wx(lx, 0), z: B.wz(lx, 0), y: y === undefined ? yb : y, w, h: 2.6 });
    const pts = [P(-21.3, 1.2, y0), P(-19.6, 1.2, y0), P(-12.4, 1.2), P(-11.4, 1.2), P(-10.4, 3.0), P(-3.4, 3.0), P(-2.4, 1.2), P(3.6, 1.2), P(4.6, 3.0), P(12.6, 3.0)];
    const res = G.caveCarve(B, [{ pts, cap0: false, cap1: true }], { kind: 'war', allLid: true, flush: true });
    for (const S of res.S) for (const q of S) if (q.cov > 0.6) q.dk = Math.min(1, q.cov / 1.4);            // (a cellar with no window is darker than its rock would say)
    const fy = yb - B.oy, caches = s.caches || (s.caches = []);
    B.under = true;
    // the morgue: a wall of drawers, two steel tables, one with a sheet over it
    for (let x = -9.6; x <= -4.2; x += 1.35) for (let j = 0; j < 3; j++) { B.box(x, fy + 0.15 + j * 0.78, 2.72, 0.64, 0.36, 0.28, STEEL); B.box(x, fy + 0.33 + j * 0.78, 2.43, 0.12, 0.03, 0.02, MET, NS); }
    for (const x of [-8.4, -5.6]) { B.box(x, fy, -0.9, 0.08, 0.86, 0.08, MET); B.box(x, fy + 0.86, -0.9, 0.42, 0.05, 1.05, MET, NS); }
    B.box(-5.6, fy + 0.91, -0.9, 0.3, 0.14, 0.85, [214, 212, 204], NS); B.box(-7, fy + 0.005, -2.0, 0.12, 0.003, 0.12, DK, NS);
    // the cold room's door, in a wall across the passage
    for (const sz of [-1, 1]) B.box(3.0, fy, sz * 0.9, 0.12, 2.6, 0.3, CONC); B.box(3.0, fy + 2.1, 0, 0.12, 0.5, 0.6, CONC);
    { const d = B.door(3.0, fy + 0.02, 0, 1.16, 2.06, STEEL, false, -1, false); d.lock = 'morrow'; d.locked = d.sealed = true; d.keypad = 1; }
    B.box(2.86, fy + 1.25, -0.82, 0.02, 0.12, 0.08, [60, 64, 62], NS); B.box(2.845, fy + 1.3, -0.82, 0.005, 0.02, 0.05, [200, 60, 50], { solid: false, e: 160 });
    B.box(2.86, fy + 2.2, 0, 0.01, 0.2, 0.5, [196, 176, 60], NS);
    // the cold room: steel benches, the cold cabinets, a lamp on the old batteries
    B.box(8.6, fy, -2.55, 3.6, 0.9, 0.42, STEEL); B.box(8.6, fy + 0.9, -2.55, 3.65, 0.04, 0.45, [86, 92, 96], NS);
    for (let x = 5.4; x <= 11.8; x += 1.6) { B.box(x, fy, 2.6, 0.7, 2.0, 0.36, [206, 208, 204]); B.box(x + 0.5, fy + 1.0, 2.23, 0.03, 0.3, 0.02, MET, NS); }
    for (let i = 0; i < 5; i++) B.cyl(6 + i * 0.5, fy + 0.94, -2.6, 0.05, 0.16, 6, [150, 170, 160], { solid: false });
    B.box(12.2, fy, 0.2, 0.36, 0.75, 0.6, [150, 150, 144]);
    { const l = B.light(8.6, fy + 2.3, 0, 'lamp', { rad: 7, quiet: 1, always: 1, room: B.room(8.6, 0, 4.2, 3.2, fy - 0.4, fy + 2.7) }); B.box(8.6, fy + 2.45, 0, 0.18, 0.08, 0.12, [214, 214, 190], { solid: false, e: 255 }); l.dim = 1; }
    B.under = false;
    s.lab = { x: B.wx(8, 1.1), y: yb + 0.02, z: B.wz(8, 1.1) };
    caches.push({ x: B.wx(11.6, -1.5), y: yb + 0.02, z: B.wz(11.6, -1.5), yaw: B.rot, fl: 'mil', tale: 'Cold room stock. Batch 7: forty courses, Gallery 4. Batch 8 to follow by sea. On the back, in pencil: "They are not sick. Lennox."' });
    caches.push({ x: B.wx(6, 1.4), y: yb + 0.02, z: B.wz(6, 1.4), yaw: B.rot, fl: 'mil' });
  }

  // ================================================================ the station
  BUILD.quarantine = function (B, s) {
    s.caches = [];
    const blk = (x, z, hx, hz, h) => { B.box(x, 0, z, hx, h, hz, WH); B.roof(x, h, z, hx + 0.5, hz + 0.5, 2.2, RF, WH);
      for (let kx = -hx + 2; kx <= hx - 2; kx += 3) for (const sz of [-1, 1]) B.box(x + kx, 1.3, z + sz * (hz + 0.02), 0.5, 1.1, 0.02, [36, 40, 46], NS); };
    hospital(B, s);
    // the two ward wings behind it, two floors each
    for (const sx of [-1, 1]) B.house(sx * 17, 15.4, 0, 12, 16, HSP, { floors: 2, h: 3.2, kind: 'home', props: false, doorAt: 6, lit: false, open: true, then: a => {
      const X0 = -a.hw + 0.25, X1 = a.hw - 0.25, Z0 = -a.hd + 0.25, Z1 = a.hd - 0.25, g0 = a.by + 0.12, g1 = a.by + a.h + 0.15;
      for (let z = Z0 + 3.2; z <= Z1 - 1.6; z += 2.4) { hbed(B, X1 - 1.05, g0, z, PI / 2, B.r() < 0.6); if (Math.abs(z - Z1) > 2.4) hbed(B, X0 + 1.05, g0, z, -PI / 2, B.r() < 0.6); }
      for (let z = Z0 + 2.4; z <= Z1 - 2.8; z += 2.4) { hbed(B, X0 + 1.05, g1, z, -PI / 2, B.r() < 0.5); if (z < Z1 - 3.4) hbed(B, X1 - 1.05, g1, z, PI / 2, B.r() < 0.5); }
      gurney(B, 0.3, g0, Z0 + 4, 0.2, true);
    } }, 0);
    // the isolation huts in front; the second from the left stands open (beds, a screen); the third has lost its roof
    blk(-30, -26, 7.5, 4, 3.4); blk(30, -26, 7.5, 4, 3.4);
    B.at(-10, -26, 0, 0, () => {
      const BED = [150, 156, 152], SH = [196, 194, 184];
      B.wall(-7.5, 4, 7.5, 4, 0, 3.2, 0.22, WH, [{ at: 4, w: 1.5, y0: 0, y1: 2.2 }, { at: 8.6, w: 1.2, y0: 1.2, y1: 2.3 }, { at: 12.2, w: 1.2, y0: 1.2, y1: 2.3 }]);
      B.wall(-7.5, -4, 7.5, -4, 0, 3.2, 0.22, WH, [{ at: 3, w: 1.2, y0: 1.2, y1: 2.3 }, { at: 7.5, w: 1.2, y0: 1.2, y1: 2.3 }, { at: 12, w: 1.2, y0: 1.2, y1: 2.3 }]);
      B.wall(-7.5, -4, -7.5, 4, 0, 3.2, 0.22, WH, []); B.wall(7.5, -4, 7.5, 4, 0, 3.2, 0.22, WH, []);
      B.box(0, 3.2, 0, 7.6, 0.18, 4.1, WH, { bottom: 1 }); B.roof(0, 3.38, 0, 8, 4.5, 2.2, RF, WH); B.box(0, 0.01, 0, 7.4, 0.03, 3.9, [112, 116, 110], NS);
      for (const x of [-1, 1.6, 4.2]) for (const sz of [-1, 1]) { if (sz > 0 && x < 0) continue; B.box(x, 0, sz * 2.7, 0.48, 0.42, 1.0, BED); B.box(x, 0.42, sz * 2.7, 0.44, 0.1, 0.96, SH, NS); B.box(x, 0.5, sz * 3.4, 0.3, 0.1, 0.18, WH, NS); B.box(x, 0, sz * 3.72, 0.48, 1.0, 0.04, BED, NS); }
      B.box(5.6, 0, 1.4, 0.04, 1.8, 1.0, [150, 168, 150], NS);
    });
    B.at(10, -26, 0, 0, () => {
      B.wall(-7.5, -4, 7.5, -4, 0, 3.2, 0.22, WH, [{ at: 3, w: 1.2, y0: 1.2, y1: 2.3 }, { at: 7.5, w: 1.2, y0: 1.2, y1: 2.3 }, { at: 12, w: 1.2, y0: 1.2, y1: 2.3 }]);
      B.wall(-7.5, -4, -7.5, 4, 0, 3.2, 0.22, WH, []); B.wall(7.5, -4, 7.5, 4, 0, 1.6, 0.22, WH, []);
      B.wall(-7.5, 4, 7.5, 4, 0, 1.4, 0.22, WH, [{ at: 4, w: 1.5, y0: 0, y1: 1.4 }]);
      // the roof: fallen in, one edge still on the back wall, the other down among the beds
      B.lq([-7.6, 3.3, -4.2], [7.6, 3.3, -4.2], [7.6, 0.5, 3.4], [-7.6, 0.5, 3.4], RF, 0.9, 0);
      for (let i = 0; i < 6; i++) B.box(-6 + i * 2.4 + B.r(), 0, 2.5 + B.r() * 1.5, 0.3 + B.r() * 0.3, 0.12 + B.r() * 0.2, 0.25 + B.r() * 0.3, [[110, 112, 108], [176, 172, 160]][i % 2], { yaw: B.r() * 3, solid: false });
      hbed(B, -4, 0, -1.5, 1.2, false); hbed(B, 2, 0, -2.6, 0.1, false);
    });
    // the incinerator room: a furnace under the chimney, a door, a heap of ash outside
    B.house(36, -8, PI / 2, 6, 6, MIL, { h: 3.6, kind: 'store', props: false, stairs: false, then: a => {
      const fy = a.by + 0.12; B.box(0, fy, -1.7, 1.25, 1.5, 0.9, [56, 52, 50]); B.box(0, fy + 0.35, -0.78, 0.45, 0.4, 0.02, [220, 120, 40], { solid: false, e: 180 }); B.box(0, fy + 0.3, -0.76, 0.5, 0.5, 0.02, [36, 34, 32], NS);
      B.box(-1.9, fy, 1.4, 0.6, 0.5, 0.5, [70, 68, 64]); B.box(1.8, fy, 1.6, 0.5, 0.9, 0.6, C.crate);
    } }, 0);
    B.cyl(37.8, 3.82, -8, 1.3, 19, 10, [120, 92, 80]); B.cyl(37.8, 22.82, -8, 1.45, 0.5, 10, DK, NS);
    for (let i = 0; i < 4; i++) B.box(30.6 + B.r() * 1.2, 0, -12 + B.r() * 2, 0.5 + B.r() * 0.4, 0.15 + B.r() * 0.15, 0.5 + B.r() * 0.4, [80, 78, 74], { solid: false, yaw: B.r() * 3 });
    // the water tower, the generator house, the laundry and its lines
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(-38 + sx * 1.8, 0, 6 + sz * 1.8, 0.12, 9, 0.12, C.metal); B.cyl(-38, 9, 6, 2.8, 3, 10, [128, 132, 128], { cone: 0.85 });
    B.house(-36, 22, PI / 2, 6, 5, MIL, { h: 3.0, kind: 'store', props: false, stairs: false, lit: false, then: a => {
      const fy = a.by + 0.12; B.box(0, fy, -0.9, 1.6, 1.2, 0.7, [62, 84, 70]); B.box(-1.3, fy + 1.2, -0.9, 0.12, 1.6, 0.12, DK, NS); B.box(1.2, fy, 1.2, 0.36, 0.9, 0.36, C.drum);
      B.box(-1.8, fy + 1.4, -1.9, 0.3, 0.4, 0.1, [90, 96, 92], NS);
    } }, 0);
    B.house(36, 22, -PI / 2, 8, 6, COAST, { kind: 'home', props: false, lit: false, then: a => {
      const fy = a.by + 0.12; for (const x of [-2.4, -0.8]) { B.box(x, fy, -2.2, 0.6, 0.85, 0.4, [196, 198, 192]); B.box(x, fy + 0.85, -2.2, 0.5, 0.04, 0.32, [160, 170, 176], NS); }
      B.box(2.2, fy, -2.0, 0.6, 1.0, 0.6, [110, 114, 112]); B.cyl(2.2, fy + 1.0, -2.0, 0.18, 0.5, 8, [150, 150, 144], { solid: false }); B.table(1.6, fy, 1.2, 0, 1.0, 0.5);
      for (let i = 0; i < 5; i++) B.box(1.2 + i * 0.2, fy + 0.76, 1.2, 0.18, 0.04 + i * 0.03, 0.3, [214, 212, 204], NS);
    } }, 0);
    B.washline(41, 16, 41, 28);
    // the yard: the road along the back, a flagpole, beds and trolleys left out to rot
    B.box(0, 0.02, 28.5, 30, 0.02, 3, [120, 118, 110], NS); B.sign(4, 33, 0, true); B.flagPole(-6, 27, 8, [206, 196, 60], [40, 42, 40]);
    hbed(B, -6, 0, -12.5, 0.4, false); hbed(B, 7, 0, -15.5, 2.0, false); gurney(B, -2.5, 0, -16.5, 1.1, false); gurney(B, 25, 0, 27, 0.6, false); hbed(B, -28, 0, 28, 2.6, false);
    // ---- the wire round the compound: the main gate in front, a side gate east to the staff village
    const XW = 46, ZF = -38, ZB = 36;
    wire(B, -XW, ZF, -3, ZF, 3.0); wire(B, 3, ZF, XW, ZF, 3.0); wire(B, XW, ZF, XW, -16, 3.0); wire(B, XW, -12, XW, ZB, 3.0); wire(B, XW, ZB, -XW, ZB, 3.0); wire(B, -XW, ZB, -XW, ZF, 3.0);
    for (const sz of [-1, 1]) B.box(XW, 0, -14 + sz * 2.05, 0.1, 3.2, 0.1, C.metal);
    B.gate(0, ZF, 0, 5);
    for (let x = -40; x <= 40; x += 16) if (Math.abs(x) > 6) B.sign(x, ZF - 1.0, PI, true);
    B.sign(XW + 1, -18, PI / 2, true); B.sign(-XW - 1, 0, -PI / 2, true);
    B.tower(-43, -35, 0, 5.5, true); B.tower(43, -35, 0, 5.5, true); B.tower(43, 33, PI, 5.5, false);
    for (const p of [[-24, -36], [24, -36], [-24, 34], [24, 34]]) B.lampPole(p[0], p[1]);
    // gravel paths: the gate to the front door, the side gate to the village
    const GRAV = [150, 144, 132];
    B.path([[0, ZF - 6], [0, -8]], 2.4, GRAV); B.path([[0, 7.5], [0, 26]], 1.6, GRAV);
    // ---- the staff village, on the higher ground to the east
    village(B, s, GRAV);
    // ---- the boathouse by the pier
    boathouse(B, s);
  };

  function village(B, s, GRAV) {
    // the doctor's house: two floors of grey stone; under her bed, in a biscuit tin, the notebook with the cold room's code
    B.house(95, -8, PI / 2, 7.2, 6, STONE, { floors: 2, kind: 'home', doorAt: 3.6, lit: false, open: false, then: a => {
      const lx = a.hw - 0.85, lz = a.hd - 2.75;
      s.caches.push({ x: B.wx(lx, lz), y: B.oy + a.h + 0.15, z: B.wz(lx, lz), yaw: B.rot, fl: 'civ', clue: 19 });
    } }, 7);
    B.house(95, -30, PI / 2, 10, 6, COAST, { kind: 'home', doorAt: 5, lit: false }, 7);
    // the canteen: long tables, benches, a serving counter
    B.house(120, -6, PI, 10, 7, COAST, { kind: 'home', props: false, doorAt: 5, lit: false, then: a => {
      const fy = a.by + 0.12, X0 = -a.hw + 0.25, X1 = a.hw - 0.25, Z0 = -a.hd + 0.25;
      B.box(0, fy, Z0 + 0.4, 3.2, 0.95, 0.35, [150, 140, 120]); B.box(0, fy + 0.95, Z0 + 0.4, 3.25, 0.04, 0.38, [96, 84, 70], NS); B.stove(X1 - 0.5, fy, Z0 + 0.45, a.topY);
      for (const x of [-2.4, 1.2]) { B.table(x, fy, 0.9, 0, 1.2, 0.45); for (const sz of [-1, 1]) B.box(x, fy, 0.9 + sz * 0.8, 1.15, 0.42, 0.14, [110, 90, 66]); }
      B.shelf(X0 + 0.2, fy, Z0 + 2.2, PI / 2, 1.4, 'tins');
    } }, 7);
    // the chapel, and its graves inside a low wall
    B.church(121, -30, PI / 2, STONE, false);
    stoneWall(B, 130, -40, 143, -40); stoneWall(B, 143, -40, 143, -20); stoneWall(B, 143, -20, 130, -20); stoneWall(B, 130, -20, 130, -28.5); stoneWall(B, 130, -31.5, 130, -40);
    for (let x = 132.5; x <= 141; x += 2.2) for (let z = -37.5; z <= -22.5; z += 2.6) {
      if (B.r() < 0.15) continue; const y = gy(B, x, z), cross = B.r() < 0.3, tilt = (B.r() - 0.5) * 0.3;
      B.box(x - 0.9, y - 0.1, z, 0.75, 0.22, 0.45, [86, 96, 70], { solid: false });
      if (cross) { B.box(x + 0.05, y, z, 0.06, 0.95, 0.06, [150, 146, 138]); B.box(x + 0.05, y + 0.6, z, 0.06, 0.07, 0.28, [150, 146, 138], NS); }
      else B.box(x, y - 0.1, z, 0.08, 0.75 + B.r() * 0.3, 0.3, [[150, 146, 138], [128, 126, 120], [112, 112, 108]][(B.r() * 3) | 0], { yaw: tilt });
    }
    // gardens gone to seed, the paths between, old walls along the fields
    B.at(103.5, -8, 0, 4, () => B.garden(0, 0, PI / 2, 6, 4, [62, 84, 52]));
    B.at(104, -30, 0, 4, () => B.garden(0, 0, PI / 2, 7, 4, [70, 90, 56]));
    B.path([[46, -14], [70, -15], [88, -15]], 1.8, GRAV); B.path([[88, -15], [89, -8], [91.6, -8]], 1.4, GRAV); B.path([[88, -15], [89, -30], [91.6, -30]], 1.4, GRAV);
    B.path([[88, -15], [105, -18], [120, -13]], 1.6, GRAV); B.path([[105, -18], [110, -30], [114.2, -30]], 1.4, GRAV); B.path([[127, -30], [130, -30]], 1.2, GRAV);
    stoneWall(B, 84, -46, 128, -46); stoneWall(B, 84, 8, 112, 8);
    B.bench(108, -23, 0.4); B.washline(99, -38, 104, -38);
  }

  function boathouse(B, s) {
    const pq = B.w.sites.find(q => q.name === 'morrowPier'); if (!pq) return;
    const c = Math.cos(pq.rot || 0), n = Math.sin(pq.rot || 0);
    for (const sd of [1, -1]) {
      const wx = pq.x + sd * 9 * c - (-12) * n, wz = pq.z + sd * 9 * n + (-12) * c, h = B.w.heightAt(wx, wz);
      if (h < 1.0 || B.w.slopeAt(wx, wz) > 0.5) continue;
      const L = toL(B, wx, wz);
      B.house(L[0], L[1], (pq.rot || 0) - B.rot, 5, 7, COAST, { bigDoor: true, kind: 'store', props: false, lit: false, then: a => {
        const fy = a.by + 0.12; B.box(0, fy, -1, 0.9, 0.5, 2.2, [96, 74, 54]); B.box(0, fy + 0.5, -1, 0.75, 0.08, 2.0, [130, 104, 74], NS); B.cyl(1.5, fy, 1.8, 0.35, 0.25, 8, [150, 130, 90], { solid: false }); B.box(1.6, fy, 0.4, 0.3, 0.5, 0.3, C.crate);
      } }, 5);
      return;
    }
  }

  // ================================================================ Range Island
  // Local -z faces the pier. The range runs along x at z 0 to 16: the firing point at the west end, the targets, the
  // berm at the east end. The bunkers in front, the observation post and the wrecks behind; a tunnel from the
  // command bunker's yard to the observation post.
  BUILD.range = function (B, s) {
    s.caches = [];
    const XW = 56, ZF = -46, ZB = 46;
    wire(B, -XW, ZF, -3, ZF, 3.0); wire(B, 3, ZF, XW, ZF, 3.0); wire(B, XW, ZF, XW, ZB, 3.0); wire(B, XW, ZB, -XW, ZB, 3.0); wire(B, -XW, ZB, -XW, ZF, 3.0);
    B.gate(0, ZF, 0, 5);
    for (let x = -48; x <= 48; x += 16) if (Math.abs(x) > 6) B.sign(x, ZF - 1.0, PI, true);
    for (let z = -30; z <= 30; z += 30) { B.mineSign(XW + 1.2, z, PI / 2); B.mineSign(-XW - 1.2, z, -PI / 2); B.sign(z, ZB + 1.0, 0, true); }
    B.tower(-51, -41, 0, 5.5, true); B.tower(51, 41, PI, 5.5, true); B.tower(51, -41, 0, 5.5, false);
    // the command bunker and the store
    B.house(-30, -24, 0, 8, 6, MIL, { kind: 'barracks', lit: true, stairs: false }, 0);
    for (const sx of [-1, 1]) B.sandbags(-30 + sx * 5.6, -19.4, 2.4, 0); B.sandbags(-30, -16.6, 3.2, 0);
    B.house(30, -24, 0, 7, 5, MIL, { kind: 'store', lit: true, bigDoor: true }, 0);
    B.crates(36, -18, 4); B.crates(24, -18, 3); for (let i = 0; i < 4; i++) B.looseDrum(38.5 + (i % 2) * 0.8, -26 + ((i / 2) | 0) * 0.8);
    B.house(-8, -36, 0, 5, 4, MIL, { kind: 'office', lit: true, stairs: false }, 0);
    // the firing range: a roofed firing point with sandbags, lanes, target frames, the berm
    B.box(-44, 2.8, 8, 3, 0.1, 8, [110, 112, 104], { solid: false, bottom: 1 }); for (const sz of [-1, 1]) for (const sx of [-1, 1]) B.box(-44 + sx * 2.8, 0, 8 + sz * 7.8, 0.08, 2.8, 0.08, C.metal, NS);
    for (let z = 1.5; z <= 14.5; z += 3.25) { B.sandbags(-41.8, z, 2.2, PI / 2); B.box(-42.6, 0, z, 0.5, 0.75, 0.6, C.wood, NS); }
    for (let z = 0; z <= 16; z += 3.25) B.box(5, 0.01, z - 1.6, 46, 0.012, 0.04, [206, 204, 196], NS);
    for (const x of [-10, 8, 26, 40]) for (let z = 1.6; z <= 14.6; z += 3.25) {
      if (B.r() < 0.25) continue; const yaw = (B.r() - 0.5) * 0.3;
      for (const sd of [-1, 1]) { const p = B._o(x, z, yaw, 0, sd * 0.6); B.box(p[0], 0, p[1], 0.05, 1.9, 0.05, C.wood, { solid: false }); }
      B.box(x, 0.9, z, 0.02, 1.0, 0.62, [214, 206, 180], { yaw, solid: false }); B.box(x - 0.025, 1.2, z, 0.005, 0.32, 0.22, [40, 40, 40], { yaw, solid: false }); B.box(x - 0.03, 1.3, z, 0.005, 0.1, 0.07, [190, 40, 34], { yaw, solid: false });
    }
    for (let i = 0; i < 4; i++) B.box(50.5 + i * 1.1, 0, 8, 1.2, 3.2 - i * 0.75, 9.5 - i * 0.6, EARTH);
    // the observation post: a low concrete box with a slit toward the range, earth heaped on its roof
    B.at(-20, 32, 0, 0, () => {
      B.wall(-3, 2, 3, 2, 0, 2.3, 0.4, CONC, [{ at: 1.5, w: 1.1, y0: 0, y1: 2.0 }]);
      B.wall(-3, -2, 3, -2, 0, 2.3, 0.4, CONC, [{ at: 3, w: 4.2, y0: 1.2, y1: 1.5 }]);
      B.wall(-3, -1.8, -3, 1.8, 0, 2.3, 0.4, CONC, null); B.wall(3, -1.8, 3, 1.8, 0, 2.3, 0.4, CONC, null);
      B.box(0, 2.3, 0, 3.4, 0.3, 2.4, CONC, { bottom: 1 }); B.box(0, 2.6, 0, 3.0, 0.4, 2.0, EARTH, NS); B.box(0, 0, 0, 2.8, 0.1, 1.8, [96, 96, 92], NS);
      B.table(0, 0.1, -1.2, 0, 1.2, 0.35); B.chair(-0.6, 0.1, -0.5, PI); B.chair(0.7, 0.1, -0.5, PI);
    });
    // what the guns were tried on: tanks and trucks shot through, a car on its roof
    B.hulk(20, 31, 0.4); B.hulk(36, 34, 2.2); B.hulk(4, 36, 1.1);
    B.at(30, 24, 0.5, 0, () => { B.box(0, 0, 0, 1.6, 1.0, 3.2, [74, 80, 62]); B.box(0, 1.0, 0.4, 1.1, 0.6, 1.4, [70, 76, 58]); B.box(0, 1.35, 2.4, 0.09, 0.09, 1.8, [60, 64, 52], NS); for (const sx of [-1, 1]) B.box(sx * 1.75, 0, 0, 0.3, 0.75, 3.3, [52, 50, 46]); });
    B.at(12, 26, 2.4, 0, () => { B.box(0, 1.1, 0, 0.9, 0.5, 2.0, [130, 60, 48], { yaw: 0 }); B.box(0, 0.9, 0.2, 0.75, 0.2, 1.2, [60, 56, 54], NS); });
    for (let i = 0; i < 9; i++) { const x = -5 + B.r() * 45, z = 20 + B.r() * 22, sz = 0.4 + B.r() * 0.9; B.box(x, -0.2, z, sz, 0.4 + B.r() * 0.3, sz, EARTH, { yaw: B.r() * 3, solid: false }); }
    // a mast with the instruments, lamp poles
    B.box(-44, 0, 32, 0.08, 12, 0.08, C.metal, NS); B.box(-44, 12, 32, 0.4, 0.3, 0.4, [200, 200, 196], NS); B.cyl(-44, 9, 32.5, 0.5, 0.06, 10, [214, 212, 206], { solid: false });
    for (const p of [[-20, -10], [20, -10], [-30, 20], [30, 18]]) B.lampPole(p[0], p[1]);
    // the tunnel under it all, from the command bunker's yard to the observation post
    if (G.warTunnel) { const fr = { x: s.x, z: s.z, rot: s.rot }, r = G.warTunnel(B, fr, fr, [-20, -14], [-11, 31]); for (const q of r.caches) s.caches.push(q); r.caches[0].tale = 'Range log. Trial 14: the new round through the old hull at 300 metres, clean. Trial 15 cancelled: the observers will not come out from the mainland any more. Nobody says why.'; }
    s.caches.push({ free: [4, 40], fl: 'mil' }, { free: [8, 44], fl: 'mil' });
  };
})(window.G);
