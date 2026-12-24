'use strict';
// Greyline, Forgotten - stage 7: what lies inside the Restricted Area. Block C, the one cell block you can walk into;
// the drain that runs to it from outside the north wire; and the labs dug out under the yard, on three floors, each
// deeper than the last and off to the side of the one above (so no floor lies over another).
// Called from BUILD.prison in haldrey.js. Everything the story needs to know (where the prisoners, the papers, the gas,
// the power and the guards are) is left on the site as s.lab, in world coordinates.
(function (G) {
  const C = G._site.C, NS = { solid: false };
  const WALL = [138, 136, 128], WALL2 = [150, 156, 150], FLOOR = [98, 98, 94], FLOOR2 = [118, 124, 120], CEIL = [116, 116, 110], BLK = [140, 138, 130];
  const DOOR = [80, 88, 84], STEEL = [74, 78, 80], YEL = [196, 168, 52], RED = [168, 52, 40], DRUM = [96, 104, 70], GLASS = [150, 168, 160], BED = [150, 156, 152];
  const D1 = -4.5, D2 = -8.5, D3 = -12.5, RH = 3.2, T = 0.24;
  G.LAB_DEPTH = [D1, D2, D3];
  G.labsBuild = function (B, s) {
    const w = B.w, V = G.V, CELL = G.CELL, c = Math.cos(s.rot || 0), sn = Math.sin(s.rot || 0);
    const lab = s.lab = { gas: [], proof: [], cells: [], cellDoor: [], posts: [[], [], [], [], []], under: [], masks: null, power: null, gate: null, y: B.oy };
    const W = (x, y, z) => [B.wx(x, z), B.oy + y, B.wz(x, z)];
    // the ground under a rectangle (in the site's frame) brought down to y
    const dig = (x0, x1, z0, z1, y) => {
      const R = Math.hypot(Math.max(-x0, x1), Math.max(-z0, z1)) + 8;
      for (let iz = Math.floor((s.z - R) / CELL); iz <= Math.ceil((s.z + R) / CELL); iz++) for (let ix = Math.floor((s.x - R) / CELL); ix <= Math.ceil((s.x + R) / CELL); ix++) {
        const X = ix * CELL - s.x, Z = iz * CELL - s.z, lx = X * c + Z * sn, lz = -X * sn + Z * c;
        if (lx >= x0 && lx <= x1 && lz >= z0 && lz <= z1) w.H[iz * V + ix] = Math.min(w.H[iz * V + ix], B.oy + y);
      }
    };
    const under = (x0, z0, x1, z1, y) => { const a = W(x0, 0, z0), b = W(x1, 0, z1); lab.under.push([Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[2], b[2]), B.oy + y]); };
    const slab = (x0, x1, z0, z1, col) => B.box((x0 + x1) / 2, -0.3, (z0 + z1) / 2, (x1 - x0) / 2, 0.32, (z1 - z0) / 2, col, { bottom: 1, floor: 1 });
    const op = (at, wd) => ({ at, w: wd || 1.2, y0: 0, y1: 2.15 });
    const wl = (x0, z0, x1, z1, y, ops, h, col) => B.wall(x0, z0, x1, z1, y, h || RH, T, col || WALL, ops);
    const floorCeil = (x0, x1, z0, z1, y, col) => { B.box((x0 + x1) / 2, y, (z0 + z1) / 2, (x1 - x0) / 2, 0.05, (z1 - z0) / 2, col || FLOOR); B.box((x0 + x1) / 2, y + RH, (z0 + z1) / 2, (x1 - x0) / 2 + 0.2, 0.2, (z1 - z0) / 2 + 0.2, CEIL, { bottom: 1 }); };
    // a bulb in a room: lit while the power is on (the labs), or always (lab: false)
    const lamp = (x, z, y, hx, hz, labLamp) => {
      const L = B.light(x, y + RH - 0.35, z, 'lamp', { rad: Math.max(5, Math.min(9, Math.max(hx, hz) * 1.1)), quiet: 1, always: 1, room: B.room(x, z, hx, hz, y - 0.1, y + RH) }); if (labLamp) L.lab = 1;
      B.box(x, y + RH - 0.12, z, 0.5, 0.06, 0.1, [214, 214, 196], NS); return L;
    };
    const post = (k, x, y, z, yaw) => lab.posts[k].push([...W(x, y, z), (s.rot || 0) + yaw]);
    // a box in the site's frame given as world [x0, z0, x1, z1, y0, y1]
    const rectW = (x0, z0, x1, z1, y0, y1) => { const a = W(x0, 0, z0), b = W(x1, 0, z1); return [Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[2], b[2]), B.oy + y0, B.oy + y1]; };
    B.under = true;

    // ================================================================ the drain, from outside the north wire to Block C
    // A small concrete hut over a stair (its gate is locked until the squad has Owen's code), the stair down, a long low
    // tunnel under the wire and the wall, and a stair up through the floor at the north end of Block C.
    dig(6.5, 17.5, -101, -40, D1); under(10.5, -96.5, 13.5, -42.7, 0.2);
    for (let i = 0; i < 14; i++) { const top = -(i + 1) * 0.3, z = -96.25 + (i + 0.5) * 0.55; B.box(12, D1, z, 1.45, top - D1, 0.275, C.concrete); }
    for (const x of [10.4, 13.6]) B.box(x, D1, -92.1, 0.1, -D1 + 0.01, 4.1, WALL);               // the stair's side walls, below the hut
    // the tunnel
    B.box(12, D1, -69.5, 1.6, 0.05, 18.5, FLOOR); for (const x of [10.4, 13.6]) B.box(x, D1, -69.5, 0.1, 2.6, 18.5, WALL2);
    B.box(12, D1 + 2.6, -69.5, 1.7, 0.2, 18.5, CEIL, { bottom: 1 }); B.box(12, D1 + 0.06, -69.5, 0.25, 0.02, 18.4, [70, 74, 70], NS);          // the gutter down the middle
    for (let z = -84; z <= -54; z += 10) { const L = B.light(12, D1 + 2.3, z, 'lamp', { rad: 6, quiet: 1, always: 1, room: B.room(12, z, 1.5, 6, D1 - 0.1, D1 + 2.6) }); void L; B.box(12, D1 + 2.48, z, 0.12, 0.1, 0.12, [214, 214, 196], NS); }
    // up into Block C: the flight starts under the block's north wall
    for (let i = 0; i < 15; i++) { const top = D1 + (i + 1) * 0.3, z = -51 + (i + 0.5) * 0.55; B.box(12, D1, z, 1.45, top - D1, 0.275, C.concrete); }
    lab.tunnel = rectW(10.5, -97, 13.5, -42.7, D1 - 1, 0.5);
    for (const x of [10.4, 13.6]) B.box(x, D1, -49.5, 0.1, -D1 + 1.0, 1.5, WALL2);
    for (const x of [10.4, 13.6]) B.box(x, 0, -45.2, 0.08, 1.0, 2.45, STEEL);                   // rails round the stairwell in the block
    B.under = false;
    // the hut over the top of the stair, its gate on the north side
    B.box(10.3, 0, -94.6, 0.15, 2.4, 2.6, C.concrete); B.box(13.7, 0, -94.6, 0.15, 2.4, 2.6, C.concrete); B.box(12, 0, -92.05, 1.85, 2.4, 0.15, C.concrete);
    B.box(10.85, 0, -97.15, 0.55, 2.4, 0.15, C.concrete); B.box(13.15, 0, -97.15, 0.55, 2.4, 0.15, C.concrete); B.box(12, 2.1, -97.15, 0.6, 0.3, 0.15, C.concrete);
    B.box(12, 2.4, -94.6, 2.0, 0.18, 2.8, [120, 120, 114], { bottom: 1 });
    { const g = B.door(12, 0.02, -97.15, 1.16, 2.05, BAR_COL(), true, -1, false); g.lock = 'drain'; g.locked = g.sealed = true; lab.gate = g; }
    B.box(12, 2.25, -97.32, 0.32, 0.12, 0.01, RED, NS); B.box(12, 2.29, -97.33, 0.24, 0.03, 0.004, [230, 226, 210], NS);
    lab.drain = W(12, 0, -98.4);
    // the ground over the dug strip: concrete inside the wall, earth outside it
    const pal = (G.BIOMES[s.biome] || G.BIOMES.coast || {}).pal, ec = pal ? [pal.g1[0] * 255, pal.g1[1] * 255, pal.g1[2] * 255] : [86, 98, 70];
    slab(2.5, 21.5, -70, -54, [118, 116, 110]); slab(2.5, 21.5, -92, -70, ec); slab(2.5, 21.5, -105, -97.3, ec); slab(2.5, 10.15, -97.3, -92, ec); slab(13.85, 21.5, -97.3, -92, ec);

    // ================================================================ Block C
    // The ground floor can be walked: a hall at the north end with the drain's stairwell, a corridor with cells on both
    // sides, and a guard room at the south end with the stair down to the labs. The floors above are shut.
    {
      const X0 = 3, X1 = 21, Z0 = -48, Z1 = 12, FH = 3.6, WIN = [34, 38, 42];
      B.wall(X0, Z0 + 0.2, X1, Z0 + 0.2, 0, FH, 0.4, BLK); B.wall(X0, Z1 - 0.2, X1, Z1 - 0.2, 0, FH, 0.4, BLK);
      B.wall(X0 + 0.2, Z0, X0 + 0.2, Z1, 0, FH, 0.4, BLK, [op(6, 1.3)]); B.wall(X1 - 0.2, Z0, X1 - 0.2, Z1, 0, FH, 0.4, BLK);
      { const d = B.door(X0 + 0.2, 0.02, Z0 + 6, 1.26, 2.1, DOOR, false, -1, false); d.lock = 'blockc'; d.locked = d.sealed = true; }
      lab.block = rectW(X0, Z0, X1, Z1, -0.5, FH);
      B.box(12, FH, -18, 9, 10.5 - FH, 30, BLK, { bottom: 1 }); B.box(12, 10.5, -18, 9.4, 0.5, 30.4, [112, 112, 108]);
      for (let f = 0; f < 3; f++) { for (let k = Z0 + 4; k <= Z1 - 4; k += 3.4) for (const sx of [-1, 1]) B.box(12 + sx * 9.02, 1.5 + f * 3.5, k, 0.02, 0.8, 0.45, WIN, NS); for (let k = X0 + 2.5; k <= X1 - 2.5; k += 3.4) for (const sz of [-1, 1]) B.box(k, 1.5 + f * 3.5, -18 + sz * 30.02, 0.45, 0.8, 0.02, WIN, NS); }
      // the floor: a slab over dug ground, with the two stairwells left open
      slab(X0 + 0.4, 10.5, Z0 + 0.4, Z1 - 0.4, FLOOR2); slab(13.5, X1 - 0.4, Z0 + 0.4, Z1 - 0.4, FLOOR2); slab(10.5, 13.5, -42.75, 2, FLOOR2); slab(10.5, 13.5, 10.25, Z1 - 0.4, FLOOR2);
      B.box(12, FH - 0.01, -18, 8.6, 0.01, 29.6, [128, 128, 122], { bottom: 1, solid: false });
      // cells: nine each side, 4 m wide, from z -36 to 0; a barred door in each, standing open but for three
      const PR = [[0, 2], [1, 5], [0, 7]];
      for (const side of [0, 1]) {
        const xf = side ? 15.6 : 8.4, xb = side ? X1 - 0.4 : X0 + 0.4, ops = [];
        for (let k = 0; k < 9; k++) ops.push(op(k * 4 + 2, 1.1));
        B.wall(xf, -36, xf, 0, 0, FH, 0.2, WALL, ops);
        for (let k = 0; k <= 9; k++) B.box((xf + xb) / 2, 0, -36 + k * 4, Math.abs(xb - xf) / 2, FH, 0.1, WALL);
        for (let k = 0; k < 9; k++) {
          const zc = -36 + k * 4 + 2, held = PR.some(q => q[0] === side && q[1] === k), cx = (xf + xb) / 2 + (side ? -0.4 : 0.4);
          const d = B.door(xf, 0.02, zc, 1.06, 2.05, BAR_COL(), false, side ? 1 : -1, !held); if (held) { d.lock = 'cell'; d.locked = d.sealed = true; lab.cells.push(W(cx, 0.05, zc)); lab.cellDoor.push(d); }
          B.bed(side ? xb - 1.0 : xb + 1.0, 0, zc - 0.9, Math.PI / 2, [120, 124, 118]); B.box(side ? xb - 0.4 : xb + 0.4, 0, zc + 1.2, 0.25, 0.42, 0.25, [170, 172, 168]);
        }
      }
      // the hall at the north end, and the guard room at the south end
      B.desk(17.5, 0, 6.5, 0, true); B.chair(17.5, 0, 7.3, Math.PI); B.board(19, 0, Z1 - 0.42, Math.PI); B.locker(4.2, 0, 4.5, Math.PI / 2); B.locker(4.2, 0, 5.1, Math.PI / 2); B.table(6, 0, 9, 0, 0.8, 0.5); B.chair(6.9, 0, 9, -Math.PI / 2);
      B.box(12, 0, 10.3, 1.7, 1.0, 0.08, STEEL); for (const x of [10.4, 13.6]) B.box(x, 0, 6.1, 0.08, 1.0, 4.1, STEEL);          // rails round the stair down
      for (let z = -42; z <= 8; z += 8) lamp(12, z, 0, 3.4, 4, false);
      for (const z of [-28, -10]) { post(0, 12, 0.05, z, z < -20 ? Math.PI : 0); }
      post(0, 7, 0.05, 6, Math.PI / 2);
      // down to the labs
      B.under = true;
      dig(6.5, 17.5, -2, 16, D1); under(10.5, 2, 13.5, 16, 0);
      for (let i = 0; i < 15; i++) { const top = -(i + 1) * 0.3, z = 2 + (i + 0.5) * 0.55; B.box(12, D1, z, 1.45, top - D1 + 0.0, 0.275, C.concrete); }
      for (const x of [10.4, 13.6]) B.box(x, D1, 9, 0.1, -D1 + 0.01, 7, WALL2);
      B.box(12, D1, 13.1, 1.6, 0.05, 2.9, FLOOR); B.box(12, D1 + 2.8, 13.1, 1.7, 0.2, 2.9, CEIL, { bottom: 1 });
      B.under = false;
    }

    // ================================================================ the labs
    B.under = true;
    // ---- level 1 (4.5 m down): offices, the kit room with the gas masks, quarters, security, the archive
    {
      const y = D1, x0 = -6, x1 = 40, z0 = 16, z1 = 56;
      dig(x0 - 4, x1 + 4, z0 - 4, z1 + 4, y); under(x0, z0, x1, z1, y + RH);
      floorCeil(x0, x1, z0, z1, y, FLOOR2);
      wl(x0, z0, x1, z0, y, [op(18, 3.0)]); wl(x0, z1, x1, z1, y); wl(x0, z0, x0, z1, y, [op(16, 4.0)]); wl(x1, z0, x1, z1, y);
      wl(x0, 30, x1, 30, y, [op(7), op(24), op(37)]); wl(x0, 34, x1, 34, y, [op(9), op(25), op(39)]);
      wl(8, z0, 8, 30, y); wl(22, z0, 22, 30, y); wl(12, 34, 12, z1, y); wl(26, 34, 26, z1, y);
      // records room
      for (let i = 0; i < 4; i++) B.shelf(-5.6 + i * 3.2, y + 0.05, 16.4, 0, 2.6, 'boxes'); B.table(1, y + 0.05, 24, 0, 1.2, 0.6); B.chair(1, y + 0.05, 24.8, Math.PI);
      // the office you come into from Block C
      B.desk(15, y + 0.05, 25, Math.PI, true); B.chair(15, y + 0.05, 24.2, 0); B.board(21.55, y + 0.05, 22, -Math.PI / 2); B.locker(8.4, y + 0.05, 27, Math.PI / 2);
      // the kit room: lockers along the walls, the gas masks in the last of them
      for (let i = 0; i < 8; i++) B.locker(23 + i * 0.6, y + 0.05, 16.4, 0); for (let i = 0; i < 6; i++) B.locker(39.6, y + 0.05, 18 + i * 0.6, -Math.PI / 2);
      B.table(31, y + 0.05, 24, 0, 1.4, 0.6); lab.masks = W(31, y + 0.82, 24);
      // quarters, security, the archive
      for (let i = 0; i < 4; i++) B.bunk(-5 + i * 2.4, y + 0.05, 54.9, 0); B.table(3, y + 0.05, 44, 0.2, 1.0, 0.6); B.chair(2, y + 0.05, 44, Math.PI / 2); B.chair(4, y + 0.05, 44.3, -Math.PI / 2);
      B.desk(15, y + 0.05, 40, 0, true); B.desk(21, y + 0.05, 40, 0, false); B.chair(15, y + 0.05, 40.8, Math.PI); B.board(19, y + 0.05, 55.55, Math.PI); B.rack(25.6, y + 0.05, 48, -Math.PI / 2);
      for (let i = 0; i < 4; i++) B.shelf(30.5 + (i % 2) * 5, y + 0.05, 40 + ((i / 2) | 0) * 7, 0, 3.4, 'boxes'); B.table(33, y + 0.05, 52, 0, 1.0, 0.6); lab.proof[0] = W(33, y + 0.82, 52);
      for (const q of [[1, 23, 7, 7], [15, 23, 7, 7], [31, 23, 9, 7], [17, 32, 23, 2], [3, 45, 9, 11], [19, 45, 7, 11], [33, 45, 7, 11]]) lamp(q[0], q[1], y, q[2], q[3], true);
      post(1, 15, y + 0.05, 32, Math.PI / 2); post(1, 2, y + 0.05, 32, -Math.PI / 2); post(1, 19, y + 0.05, 46, 0); post(1, 31, y + 0.05, 22, Math.PI);
      // the stair down to level 2, at the west end of the corridor
      dig(-17, -6.5, 26, 38, D2); under(-16, 30, x0, 34, D1 + RH);
      for (let i = 0; i < 16; i++) { const top = y - (i + 1) * 0.25, x = x0 - (i + 0.5) * 0.5; B.box(x, D2, 32, 0.25, top - D2, 1.9, C.concrete); }
      for (const z of [29.9, 34.1]) B.box(-11, D2, z, 5, y + RH - D2, 0.12, WALL); B.box(-11, y + RH, 32, 5.1, 0.2, 2.3, CEIL, { bottom: 1 });
      B.box(-15, D2, 32, 1.0, 0.05, 2.0, FLOOR);
    }
    // ---- level 2 (8.5 m down): three test rooms (they leak), the observation room, holding cells and the film room
    {
      const y = D2, x0 = -64, x1 = -16, z0 = 16, z1 = 56;
      dig(x0 - 4, x1 + 4, z0 - 4, z1 + 4, y); under(x0, z0, x1, z1, y + RH);
      floorCeil(x0, x1, z0, z1, y, [110, 116, 112]);
      wl(x0, z0, x1, z0, y, [op(25, 3.0)]); wl(x0, z1, x1, z1, y); wl(x0, z0, x0, z1, y); wl(x1, z0, x1, z1, y, [op(16, 4.0)]);
      wl(x0, 30, x1, 30, y, [op(8), op(24), op(40)]); wl(x0, 34, x1, 34, y, [op(8), op(24), op(40)]);
      wl(-48, z0, -48, 30, y); wl(-32, z0, -32, 30, y); wl(-48, 34, -48, z1, y); wl(-32, 34, -32, z1, y);
      // the test rooms: tiled, a chair with straps, a drain, a hatch in the ceiling, a sealed door with a warning on it
      const test = (cx, cz, zd, out, hz) => {
        B.box(cx, y + 0.06, cz, 7.6, 0.01, 6.6, [150, 160, 154], NS); B.box(cx, y, cz, 0.35, 0.5, 0.35, STEEL); B.box(cx, y + 0.5, cz, 0.32, 0.06, 0.32, [60, 60, 58], NS); B.box(cx, y + 0.56, cz - 0.3, 0.32, 0.6, 0.05, [60, 60, 58], NS);
        for (const sx of [-1, 1]) B.box(cx + sx * 0.36, y + 0.55, cz, 0.03, 0.03, 0.2, [40, 36, 30], NS);
        B.box(cx + 4, y + 0.06, cz + 3, 0.3, 0.01, 0.3, [40, 42, 40], NS); B.cyl(cx - 5, y + RH - 0.5, cz - 4, 0.4, 0.45, 8, STEEL, { solid: false });
        B.bed(cx + 5, y + 0.05, cz - 3, 0, BED); B.box(cx - 6.8, y, cz + 4, 0.5, 1.3, 0.5, [70, 80, 74]);
        const d = B.door(cx, y + 0.05, zd, 1.16, 2.1, [120, 116, 70], true, out, false); d.lock = 'gas';
        for (const s2 of [-1, 1]) B.box(cx + 1.0, y + 1.4, zd + s2 * 0.14, 0.3, 0.3, 0.01, YEL, NS);
        lab.gas.push(rectW(cx - 8, cz - hz, cx + 8, cz + hz, y - 0.5, y + RH));
      };
      test(-56, 23, 30, 1, 7); test(-24, 23, 30, 1, 7); test(-24, 45, 34, -1, 11);
      // the observation room between the first two, with the stair down at its back
      B.desk(-44, y + 0.05, 27, Math.PI, false); B.desk(-36, y + 0.05, 27, Math.PI, true); B.chair(-44, y + 0.05, 26.2, 0); B.box(-47.8, y + 1.0, 23, 0.06, 1.0, 3, GLASS, { solid: false, thru: 1 }); B.box(-32.2, y + 1.0, 23, 0.06, 1.0, 3, GLASS, { solid: false, thru: 1 });
      // holding cells: small pens behind bars
      for (let i = 0; i < 4; i++) { const cx = -62 + i * 4; B.box(cx + 2, y, 46, 0.08, RH, 10, WALL); B.box(cx, y, 40.2, 1.9, 2.3, 0.04, [64, 66, 68]); B.bed(cx, y + 0.05, 52, 0, BED); }
      // the film room: a projector, a screen, cans of film on a shelf
      B.box(-40, y + 1.2, 55.7, 3.2, 1.6, 0.04, [220, 218, 206], NS); B.table(-40, y + 0.05, 42, 0, 0.7, 0.5); B.box(-40, y + 0.81, 42, 0.25, 0.22, 0.3, [50, 52, 50], NS);
      B.shelf(-47.6, y + 0.05, 48, Math.PI / 2, 3.0, 'tins'); B.table(-35, y + 0.05, 52, 0, 0.9, 0.5); lab.proof[1] = W(-35, y + 0.82, 52);
      for (let i = 0; i < 3; i++) B.chair(-42 + i * 2, y + 0.05, 46, Math.PI);
      post(4, -38, y + 0.05, 44, Math.PI);
      for (const q of [[-56, 23, 7, 6], [-40, 23, 7, 6], [-24, 23, 7, 6], [-40, 32, 23, 2], [-56, 45, 7, 10], [-40, 45, 7, 10], [-24, 45, 7, 10]]) lamp(q[0], q[1], y, q[2], q[3], true);
      post(2, -40, y + 0.05, 32, Math.PI / 2); post(2, -40, y + 0.05, 24, Math.PI); post(2, -28, y + 0.05, 32, -Math.PI / 2);
      // the stair down to level 3, out of the back of the observation room
      dig(-44, -34, 4, 16, D3); under(-40.5, 8, -37.5, 16, D2 + RH);
      for (let i = 0; i < 16; i++) { const top = y - (i + 1) * 0.25, z = z0 - (i + 0.5) * 0.5; B.box(-39, D3, z, 1.4, top - D3, 0.25, C.concrete); }
      for (const x of [-40.6, -37.4]) B.box(x, D3, 12, 0.12, y + RH - D3, 4, WALL); B.box(-39, y + RH, 12, 1.7, 0.2, 4.1, CEIL, { bottom: 1 });
    }
    // ---- level 3 (12.5 m down): the stores, the cold store with the sample, the pump room, the workshop, the power room
    {
      const y = D3, x0 = -62, x1 = -12, z0 = -46, z1 = 8;
      dig(x0 - 4, x1 + 4, z0 - 4, z1 + 4, y); under(x0, z0, x1, z1, y + RH);
      floorCeil(x0, x1, z0, z1, y, [92, 96, 90]);
      wl(x0, z1, x1, z1, y, [op(23, 3.0)]); wl(x0, z0, x1, z0, y); wl(x0, z0, x0, z1, y); wl(x1, z0, x1, z1, y);
      wl(-40.5, z0, -40.5, z1, y, [op(8), op(25), op(44)]); wl(-37.5, z0, -37.5, z1, y, [op(10), op(29), op(46)]);
      wl(x0, -12, -40.5, -12, y); wl(x0, -30, -40.5, -30, y); wl(-37.5, -26, x1, -26, y); wl(-37.5, -8, x1, -8, y);
      // the power room: switchgear along the west wall; the main switch is the red one
      for (let i = 0; i < 5; i++) B.box(-61.5, y, -9 + i * 3, 0.4, 2.2, 1.2, [88, 96, 92]); B.box(-61.05, y + 1.1, -3, 0.04, 0.5, 0.35, RED, NS); lab.power = W(-60.4, y + 0.05, -3);
      B.cyl(-48, y, 0, 1.6, 2.4, 10, [70, 78, 72]); B.box(-48, y + 2.4, 0, 0.3, RH - 2.4, 0.3, STEEL, NS);
      // the stores: drums with the red mark, stacked
      for (const zz of [-21, -38]) for (let i = 0; i < 9; i++) { const dx = -58 + (i % 3) * 2.2, dz = zz - 3 + ((i / 3) | 0) * 2.4; B.cyl(dx, y, dz, 0.42, 1.0, 8, DRUM); B.box(dx, y + 0.5, dz + 0.42, 0.18, 0.18, 0.01, RED, NS); }
      for (const zz of [-21, -38]) B.shelf(-44, y + 0.05, zz, -Math.PI / 2, 4, 'boxes');
      // the cold store: frosted cabinets and a steel table
      for (let i = 0; i < 6; i++) B.box(-34 + i * 3.4, y, -45.5, 1.4, 2.0, 0.4, [196, 204, 206]); B.table(-24, y + 0.05, -40, 0, 1.0, 0.6); lab.proof[2] = W(-24, y + 0.82, -40);
      // the pump room and the workshop
      for (let i = 0; i < 3; i++) B.cyl(-30 + i * 6, y, -17, 1.2, 1.8, 10, [80, 92, 104]); B.box(-24, y + 2.4, -17, 10, 0.15, 0.15, STEEL, NS);
      B.table(-26, y + 0.05, 0, 0, 1.6, 0.7); post(4, -26, y + 0.05, 2.2, Math.PI); B.rack(-12.4, y + 0.05, -2, -Math.PI / 2); B.shelf(-20, y + 0.05, 7.6, Math.PI, 3, 'boxes');
      for (const q of [[-51, -2, 10, 9], [-51, -21, 10, 8], [-51, -38, 10, 7], [-39, -19, 1.5, 26], [-25, -36, 12, 9], [-25, -17, 12, 8], [-25, 0, 12, 7]]) lamp(q[0], q[1], y, q[2], q[3], true);
      post(3, -39, y + 0.05, -8, Math.PI); post(3, -39, y + 0.05, -32, 0); post(3, -25, y + 0.05, -36, 0); post(3, -52, y + 0.05, -2, Math.PI / 2);
    }
    B.under = false;
    // ---- the yard over all of it: one paved slab, in pieces round Block C
    slab(-72, 3, -54, 64, [118, 116, 110]); slab(21, 48, -54, 64, [118, 116, 110]); slab(3, 21, 12, 64, [118, 116, 110]); slab(3, 21, -54, -48, [118, 116, 110]);
    lab.levels = [rectW(-6, 10, 40, 56, D1 - 1, D1 + RH), rectW(-64, 16, -6, 56, D2 - 1, D2 + RH + 0.5), rectW(-62, -46, -12, 16, D3 - 1, D3 + RH + 0.5)];
    // ---- where the guards stand outside, on the doors
    lab.out = [W(-2, 0, -42), W(-2, 0, -36)];
  };
  function BAR_COL() { return [70, 74, 76]; }
})(window.G);
