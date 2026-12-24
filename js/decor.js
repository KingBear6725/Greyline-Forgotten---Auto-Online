'use strict';
// Greyline - what makes the land between the big places worth driving through: fuel stops and burnt-out wrecks by the
// roads, a crashed plane, radio towers, lighthouses and old ruined forts and temples to climb, power lines along the main
// roads, field walls, crops and haystacks round the farms, flower meadows, dead trees and reeds. And the clutter that
// makes every place look lived in: pavements and kerbs in the towns, gravel yards, barrels, pallets, tyres, jerrycans,
// washing, cooking pots, hammocks, card tables, ammunition boxes, weapon racks, string lights and training grounds at
// the militia's places. The Detail setting (Graphics) thins or drops the small clutter on slower computers.
(function (G) {
  const C = G.SITE_C, STYLE = G.SITE_STYLE, MIL = G.SITE_MIL, BUILD = G.SITE_BUILD;
  const NS = { solid: false };
  const detail = () => (G.settings && G.settings.detail !== undefined ? G.settings.detail : 1);
  const GRAVEL = [126, 118, 104], PAVE = [132, 128, 120], KERB = [160, 156, 148], RUST = [118, 80, 50], TYRE = [34, 34, 32], PALLET = [150, 124, 86], JERRY = [70, 84, 54];

  // ---------------------------------------------------------------- where the new places go (called while sites are built)
  G.placeDecor = function (w, ctx) {
    const { r, hAt, roads, mainRoads, roadDir, biomeAt, compound } = ctx;
    const clearOf = (x, z, pad) => { for (const s of w.sites) if (Math.hypot(s.x - x, s.z - z) < (s.r || 8) + pad) return false; return x > G.M0 + 80 && z > G.M0 + 80 && x < G.M1 - 80 && z < G.M1 - 80; };
    const dry = (x, z, R) => { for (let a = 0; a < 8; a++) { const px = x + Math.cos(a * 0.785) * R, pz = z + Math.sin(a * 0.785) * R; if (w.waterRaw(px, pz) > hAt(px, pz) - 0.3) return false; } return w.waterRaw(x, z) < hAt(x, z) - 0.3; };
    const roadside = (road, off) => { const i = 8 + ((r() * Math.max(1, road.pts.length - 16)) | 0), p = road.pts[i], rot = roadDir(road, i), sd = r() < 0.5 ? -1 : 1; return { x: p[0] + Math.cos(rot) * off * sd, z: p[1] + Math.sin(rot) * off * sd, rot: rot + (sd > 0 ? Math.PI / 2 : -Math.PI / 2) }; };
    // fuel stops on the main roads
    for (let k = 0, n = 0; k < 120 && n < 2 && mainRoads.length; k++) {
      const road = mainRoads[(r() * mainRoads.length) | 0]; if (road.pts.length < 40) continue;
      const q = roadside(road, 13); if (!clearOf(q.x, q.z, 160) || w.survey(q.x, q.z, 12) > 3 || !dry(q.x, q.z, 14)) continue;
      w.sites.push({ type: 'fuelstop', x: q.x, z: q.z, r: 13, rot: q.rot, y: 0, biome: biomeAt(q.x, q.z), onRoad: true }); n++;
    }
    // burnt-out wrecks by the roads, a few of them still smoking
    for (let k = 0, n = 0; k < 120 && n < 6 && roads.length; k++) {
      const road = roads[(r() * roads.length) | 0]; if (road.pts.length < 30) continue;
      const q = roadside(road, 6.5); if (!clearOf(q.x, q.z, 90) || w.survey(q.x, q.z, 4) > 2.5 || !dry(q.x, q.z, 4)) continue;
      w.sites.push({ type: 'wreck', x: q.x, z: q.z, r: 5, rot: q.rot + (r() - 0.5) * 1.2, y: 0, biome: biomeAt(q.x, q.z), onRoad: true, burning: n < 2 }); n++;
    }
    // roadside shrines and kilometre stones
    for (let k = 0, n = 0; k < 160 && n < 10 && roads.length; k++) {
      const road = roads[(r() * roads.length) | 0]; if (road.pts.length < 30) continue;
      const q = roadside(road, 4.5); if (!clearOf(q.x, q.z, 40) || !dry(q.x, q.z, 1.5)) continue;
      w.sites.push({ type: 'roadmark', x: q.x, z: q.z, r: 1.5, rot: q.rot, y: 0, biome: biomeAt(q.x, q.z), onRoad: true, kind: n % 3 === 0 ? 'shrine' : 'stone', fixedY: true }); w.sites[w.sites.length - 1].y = hAt(q.x, q.z); n++;
    }
    // a crashed plane in open country
    for (let k = 0; k < 300; k++) {
      const x = G.M0 + 300 + r() * (G.M1 - G.M0 - 600), z = G.M0 + 300 + r() * (G.M1 - G.M0 - 600);
      if (!clearOf(x, z, 200) || w.survey(x, z, 16) > 5 || !dry(x, z, 18)) continue;
      w.sites.push({ type: 'crashsite', x, z, r: 16, rot: r() * 6.283, y: 0, biome: biomeAt(x, z) }); break;
    }
    // radio towers on high ground, ruined forts and temples on hills
    const prom = (x, z) => { let s = 0; for (let a = 0; a < 8; a++) s += hAt(x + Math.cos(a * 0.785) * 160, z + Math.sin(a * 0.785) * 160); return hAt(x, z) - s / 8; };
    const hilltop = (type, R, n, gap, flat) => {
      for (let m = 0; m < n; m++) {
        let best = null, bs = -1e9;
        for (let k = 0; k < 500; k++) { const x = G.M0 + 200 + r() * (G.M1 - G.M0 - 400), z = G.M0 + 200 + r() * (G.M1 - G.M0 - 400); if (!clearOf(x, z, gap) || w.survey(x, z, R) > flat || !dry(x, z, R)) continue; const sc = prom(x, z) + r() * 4; if (sc > bs) { bs = sc; best = [x, z]; } }
        if (best) w.sites.push({ type, x: best[0], z: best[1], r: R, rot: r() * 6.283, y: 0, biome: biomeAt(best[0], best[1]) });
      }
    };
    hilltop('radiotower', 7, 2, 500, 4); hilltop('fort', 22, 1, 400, 7); hilltop('temple', 14, 1, 400, 5);
    // a lighthouse on a coast headland: dry ground with the sea close on most sides
    if (w.hasCoast) {
      let best = null, bs = -1e9;
      for (let k = 0; k < 1500; k++) {
        const x = G.M0 + 150 + r() * (G.M1 - G.M0 - 300), z = G.M0 + 150 + r() * (G.M1 - G.M0 - 300), h = hAt(x, z); if (h < 3 || !clearOf(x, z, 200) || w.survey(x, z, 6) > 2.5) continue;
        let sea = 0; for (let a = 0; a < 12; a++) if (hAt(x + Math.cos(a * 0.524) * 70, z + Math.sin(a * 0.524) * 70) < 0.6) sea++;
        const sc = sea * 2 + h * 0.1; if (sea >= 4 && sc > bs) { bs = sc; best = [x, z]; }
      }
      if (best) w.sites.push({ type: 'lighthouse', x: best[0], z: best[1], r: 7, rot: r() * 6.283, y: 0, biome: biomeAt(best[0], best[1]) });
    }
    // power lines along the main roads: one hidden place that holds every pole and wire
    if (mainRoads.length) w.sites.push({ type: 'powerline', x: 0, z: 0, r: 1, rot: 0, y: 0, fixedY: true, fixedRot: true, hidden: true, roads: mainRoads });
    // meadows, dead trees, reeds and field walls: small patches all over the open country
    if (detail() > 0) for (let k = 0, n = 0; k < 900 && n < (detail() > 1 ? 46 : 30); k++) {
      const x = G.M0 + 120 + r() * (G.M1 - G.M0 - 240), z = G.M0 + 120 + r() * (G.M1 - G.M0 - 240);
      if (!clearOf(x, z, 40) || w.slopeAt(x, z) > 0.3 || w.waterRaw(x, z) > hAt(x, z) - 0.1) continue;
      let wetNear = false; for (let a = 0; a < 8 && !wetNear; a++) if (w.waterRaw(x + Math.cos(a) * 18, z + Math.sin(a) * 18) > hAt(x + Math.cos(a) * 18, z + Math.sin(a) * 18)) wetNear = true;
      w.sites.push({ type: 'meadow', x, z, r: 14, rot: r() * 6.283, y: hAt(x, z), fixedY: true, biome: biomeAt(x, z), hidden: true, reeds: wetNear }); n++;
    }
  };

  // ---------------------------------------------------------------- builders for the new places
  BUILD.fuelstop = function (B, s) {
    const r = B.r, st = STYLE[s.biome] || STYLE.plains;
    B.box(0, -0.25, 0, 12, 0.3, 9, PAVE, { bottom: 1 });
    for (const x of [-3, 3]) { B.box(x, 0.05, 1, 0.6, 0.15, 0.9, KERB); B.box(x, 0.2, 1, 0.3, 1.6, 0.25, [196, 60, 44]); B.box(x, 1.2, 1.26, 0.22, 0.25, 0.01, [230, 226, 210], { solid: false, e: 60 }); B.box(x + 0.32, 0.9, 1, 0.03, 0.03, 0.3, TYRE, NS); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(sx * 5.5, 0.05, 1 + sz * 3, 0.15, 4.4, 0.15, [200, 196, 188]);
    B.box(0, 4.45, 1, 6.2, 0.35, 4, [210, 206, 196], { bottom: 1 }); B.box(0, 4.5, 5.02, 6.2, 0.25, 0.01, [196, 60, 44], NS);
    B.house(0, -5.5, 0, 8, 5, st, { lit: true, kind: 'store' });
    B.box(9, 0, -4, 0.06, 5, 0.06, C.metal); B.box(9, 4.2, -4, 1, 0.8, 0.06, [196, 60, 44], { solid: false });
    if (detail() > 0) { for (const q of [[6, -3], [6.6, -2.4], [7.2, -3.1]]) B.cyl(q[0], 0, q[1], 0.3, 0.9, 6, [150, 60, 40]); B.box(-7, 0, -2, 0.5, 0.5, 0.4, PALLET); for (let i = 0; i < 3; i++) B.cyl(-8.5, i * 0.25, 3, 0.36, 0.24, 8, TYRE, NS); B.bench(4, -2.6, 0); }
    B.lampPole(-9, 6); B.lampPole(9, 6);
  };
  BUILD.wreck = function (B, s) {
    const r = B.r, BURNT = [44, 38, 34], ASH = [70, 64, 58];
    B.box(0, 0.15, 0, 0.9, 0.55, 2.1, BURNT, { yaw: 0.1 }); B.box(0, 0.7, -0.2, 0.82, 0.5, 0.9, [36, 32, 30], { yaw: 0.1 });
    for (const q of [[-0.8, 1.3], [0.8, 1.3], [-0.8, -1.3], [0.8, -1.3]]) B.cyl(q[0], 0, q[1], 0.32, 0.14, 8, [30, 28, 26], NS);
    B.box(0, 0.01, 0, 2.2, 0.01, 3, ASH, NS);
    if (detail() > 0) for (let i = 0; i < 5; i++) B.box((r() - 0.5) * 5, 0, (r() - 0.5) * 6, 0.1 + r() * 0.3, 0.04 + r() * 0.1, 0.1 + r() * 0.3, BURNT, { solid: false, yaw: r() * 3 });
    if (s.burning) { B.light(0, 1, 0, 'fire', { rad: 7 }); B.light(0, 0.6, 0, 'smoke', {}); }
  };
  BUILD.roadmark = function (B, s) {
    if (s.kind === 'shrine') { B.box(0, 0, 0, 0.4, 0.9, 0.3, C.stone); B.box(0, 0.9, 0, 0.5, 0.5, 0.4, [220, 214, 196]); B.roof(0, 1.4, 0, 0.55, 0.45, 0.35, [150, 60, 40], [220, 214, 196]); B.box(0, 1.0, 0.41, 0.2, 0.25, 0.01, [80, 60, 120], NS); if (detail() > 0) B.cyl(0.3, 0.9, 0.38, 0.03, 0.12, 5, [240, 230, 180], { solid: false, e: 160 }); }
    else { B.box(0, 0, 0, 0.25, 0.6, 0.15, [214, 208, 192]); B.box(0, 0.6, 0, 0.25, 0.25, 0.15, [180, 60, 44]); }
  };
  BUILD.crashsite = function (B, s) {
    const r = B.r, SKIN = [168, 172, 170], DK = [60, 64, 64], BURNT = [50, 46, 42];
    // a broken twin-engine plane: the fuselage in two pieces, a wing torn off, an engine in the dirt, and a long scar
    B.box(0, -0.4, -12, 2.2, 0.4, 14, [92, 74, 54], NS);
    B.box(0, 0, 0, 1.3, 2.4, 5, SKIN, { yaw: 0.08 }); B.box(0, 0.3, 5.5, 1.1, 1.9, 1.2, SKIN, { yaw: 0.08 }); B.box(0, 0.6, 6.9, 0.8, 1.3, 0.4, [60, 76, 86], { yaw: 0.08 });
    B.box(1.5, -0.3, -8, 1.2, 2.0, 3.5, SKIN, { yaw: 0.5 }); B.box(1.6, 1.7, -10.5, 0.15, 2.2, 1.2, SKIN, { yaw: 0.5 }); B.box(1.5, 0.9, -10.6, 2.2, 0.12, 0.8, SKIN, { yaw: 0.5 });
    B.box(-6, 0.9, 0.5, 5, 0.18, 1.3, SKIN, { yaw: -0.05 }); B.box(7, 0, -3, 4, 0.18, 1.2, SKIN, { yaw: 0.8 });
    B.cyl(-4, 0.6, -0.4, 0.6, 1.6, 8, DK); B.cyl(9, 0, 3, 0.6, 1.4, 8, BURNT);
    for (let i = 0; i < 4; i++) B.box(-0.4 + i * 0.25, 0.1, -12 + i * 0.3, 0.06, 0.04, 1.2, DK, { solid: false, yaw: 0.6 + i });
    if (detail() > 0) { for (let i = 0; i < 12; i++) B.box((r() - 0.5) * 18, 0, (r() - 0.5) * 22, 0.1 + r() * 0.5, 0.02 + r() * 0.15, 0.1 + r() * 0.6, r() < 0.5 ? SKIN : BURNT, { solid: false, yaw: r() * 3 }); B.crates(3, 3, 3); B.crates(-3, -4, 2); }
    B.sign(-8, 9, 0.4, true);
  };
  BUILD.radiotower = function (B, s) {
    // a tall lattice mast: four legs, cross bracing, a ladder up one face to a platform near the top, guy wires
    const H = 38, MET = [150, 150, 146], RED = [190, 50, 40];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(sx * 1.1, 0, sz * 1.1, 0.08, H, 0.08, MET);
    for (let y = 2; y < H; y += 3) { const c = y / H > 0.5 && ((y / 3) | 0) % 2 ? RED : MET; B.box(0, y, -1.1, 1.1, 0.05, 0.05, c, NS); B.box(0, y, 1.1, 1.1, 0.05, 0.05, c, NS); B.box(-1.1, y, 0, 0.05, 0.05, 1.1, c, NS); B.box(1.1, y, 0, 0.05, 0.05, 1.1, c, NS); }
    B.box(0, H - 6, 0, 1.6, 0.12, 1.6, C.metal, { bottom: 1 }); for (const sz of [-1, 1]) B.box(0, H - 5.9, sz * 1.6, 1.6, 1.0, 0.03, C.metal, NS);
    B.ladder(0, -1.25, 0, H - 6, 0, 1); B.box(0, H, 0, 0.05, 4, 0.05, MET, NS); B.box(0, H + 4, 0, 0.12, 0.12, 0.12, [255, 60, 40], { solid: false, e: 255 });
    for (const q of [[-12, -12], [12, -12], [0, 14]]) B.box(q[0], 0, q[1], 0.3, 0.4, 0.3, C.concrete);
    B.house(5, 5, 0.3, 3.4, 2.8, MIL, { kind: 'store' }); B.powerGen(-4, 4, 0); B.light(0, H + 4, 0, 'beacon', { rad: 3, always: 1 });
  };
  BUILD.lighthouse = function (B, s) {
    // a white tower with a red band, a gallery and lantern at the top, a ladder up the outside, and the keeper's cottage
    // (0.13: hollow, floor by floor: a store at the foot, the keeper's watch room, a bunk room and the lamp works under
    // the lantern, each reached by a ladder through a hatch, the last one up onto the gallery)
    const H = 22, WH = [222, 218, 206], RD = [176, 50, 40], R = 2.6, T = 0.4, N = 16, FL = [0, 5.5, 11, 16.5], hl = R * Math.tan(Math.PI / N) + 0.02;
    const WIN = { 3: [1.5, 2.4], 9: [7.0, 7.9], 12: [14.6, 15.5], 5: [17.9, 18.8], 13: [7.0, 7.9] }, BAND = [[11, 14], [19.6, 21.4]];
    for (let i = 0; i < N; i++) {
      const a = i / N * 6.2832, yaw = -a, sx = Math.sin(a), sz = Math.cos(a), x = sx * (R - T / 2), z = sz * (R - T / 2), gaps = [];
      if (i === 0) gaps.push([0, 2.15]); if (WIN[i]) gaps.push(WIN[i]);
      let y = 0; for (const g of gaps.concat([[H, H]])) { if (g[0] - y > 0.02) B.box(x, y, z, hl, g[0] - y, T / 2, WH, { yaw }); y = g[1]; }
      if (WIN[i]) B.box(x, WIN[i][0], z, hl, WIN[i][1] - WIN[i][0], 0.03, [70, 90, 100], { solid: false, yaw, e: 128 });
      for (const b of BAND) B.box(sx * (R + 0.012), b[0], sz * (R + 0.012), hl + 0.01, b[1] - b[0], 0.006, RD, { solid: false, yaw });
    }
    B.door(0, 0.08, R - T / 2, 1.0, 2.02, C.plank, true, 1, false);
    B.box(0, 0.01, 0, R - T, 0.04, R - T, [120, 116, 108], NS);
    // a floor with a hatch on side sg (+1 east, -1 west), its top at y
    const floor = (y, sg) => { const E = 2.1, o = { bottom: 1 }, FC = [150, 132, 104];
      B.box(sg * (1.35 - E) / 2, y - 0.15, 0, (E + 1.35) / 2, 0.15, 1.0, FC, o);
      for (const s2 of [-1, 1]) B.box(sg * (1.35 + E) / 2, y - 0.15, s2 * 0.725, (E - 1.35) / 2, 0.15, 0.275, FC, o);
      B.box(0, y - 0.15, 0, 1.0, 0.15, E, FC, o); for (const s2 of [-1, 1]) for (const s3 of [-1, 1]) B.box(s2 * 1.3, y - 0.15, s3 * 1.3, 0.3, 0.15, 0.3, FC, o); };
    for (let k = 0; k < 4; k++) {
      const sg = k % 2 ? -1 : 1, y0 = FL[k], y1 = k < 3 ? FL[k + 1] : H;
      if (k < 3) floor(y1, sg); B.ladder(sg * 1.85, 0, y0, y1, -sg, 0);
      B.light(0, y1 - 0.5, 0, 'lamp', { rad: 4, indoor: 1, room: B.room(0, 0, R - T, R - T, y0, y1) });
    }
    // what is on each floor
    const F0 = 0, F1 = FL[1], F2 = FL[2], F3 = FL[3];
    for (const q of [[-1.2, -0.9], [-0.5, -1.5], [-1.5, -0.1]]) B.cyl(q[0], F0, q[1], 0.32, 0.9, 7, [150, 60, 50]); B.box(0.2, F0, -1.6, 0.4, 0.5, 0.3, C.crate); B.cyl(-1.3, F0, 1.1, 0.4, 0.18, 9, [170, 150, 100], NS); B.sacks(0.7, F0, -1.1, 2);
    B.table(0, F1, -1.2, 0, 0.55, 0.38); B.chair(0, F1, -0.55, Math.PI); B.box(0, F1 + 0.76, -1.2, 0.16, 0.03, 0.12, [110, 60, 44], NS); B.box(-0.35, F1 + 0.76, -1.35, 0.04, 0.2, 0.04, C.lamp, { solid: false, e: 128 });
    B.box(1.2, F1, 1.2, 0.35, 0.8, 0.3, [52, 50, 50]); B.box(0.0, F1 + 1.5, 2.1, 0.12, 0.12, 0.02, [150, 120, 60], NS); B.shelf(-0.2, F1, 1.95, Math.PI, 1.0, 'tins');
    B.bed(0.3, F2, -0.9, Math.PI / 2 + 0.1, [110, 84, 70]); B.box(0.6, F2, 1.2, 0.4, 0.4, 0.25, [110, 84, 60]); B.box(-1.2, F2, 1.0, 0.25, 0.55, 0.25, C.wood); B.box(-1.2, F2 + 0.55, 1.0, 0.08, 0.2, 0.08, [90, 110, 90], NS);
    B.box(0, F3, 0, 0.45, 1.2, 0.45, [70, 74, 70]); B.cyl(0, F3 + 1.2, 0, 0.4, 0.25, 10, [150, 120, 60], NS); B.box(0, F3 + 1.45, 0, 0.05, H - F3 - 1.6, 0.05, C.dark, NS);
    for (let k = 0; k < 3; k++) B.cyl(1.0 + k * 0.28, F3, 1.3, 0.11, 0.32, 6, [170, 50, 40], NS); B.box(0.4, F3, -1.65, 0.5, 1.4, 0.25, [96, 104, 98]);
    // the gallery deck all round the top, a hatch in it over the last ladder, the lantern
    B.box(1.0125, H, 0, 2.3875, 0.15, 3.4, C.metal, { bottom: 1 }); for (const s2 of [-1, 1]) B.box(-2.375, H, s2 * 1.925, 1.025, 0.15, 1.475, C.metal, { bottom: 1 }); B.box(-2.8, H, 0, 0.6, 0.15, 0.45, C.metal, { bottom: 1 });
    for (const sz of [-1, 1]) { B.box(0, H + 0.15, sz * 3.4, 3.4, 1.0, 0.03, C.metal, NS); B.box(sz * 3.4, H + 0.15, 0, 0.03, 1.0, 3.4, C.metal, NS); }
    for (const sz of [-1, 1]) { B.box(0, H + 0.15, sz * 3.4, 3.4, 1.0, 0.05, C.metal, { ghost: 1 }); B.box(sz * 3.4, H + 0.15, 0, 0.05, 1.0, 3.4, C.metal, { ghost: 1 }); }
    B.cyl(0, H + 0.15, 0, 1.5, 2.4, 10, [190, 200, 170], { solid: false, e: 160 }); B.cyl(0, H + 2.55, 0, 1.7, 0.4, 10, RD, { cone: 0.8, solid: false });
    B.light(0, H + 1.3, 0, 'beacon', { rad: 18, always: 1, lighthouse: 1 });
    B.house(8, 5, 0.2, 6, 5, STYLE[s.biome] || STYLE.plains, { lit: true });
  };
  BUILD.fort = function (B, s) {
    // an old stone fort on a hill: broken walls round a yard, two corner towers you can climb, a collapsed gatehouse
    const r = B.r, ST = [150, 140, 122], ST2 = [128, 118, 102], R = 15;
    B.wall(-R, R, R, R, 0, 3.2, 1.2, ST, [{ at: 6, w: 2.5, y0: 1.8, y1: 3.2 }, { at: R, w: 3.2, y0: 0, y1: 3.2 }]);
    B.wall(-R, -R, R, -R, 0, 2.6, 1.2, ST, [{ at: 20, w: 4, y0: 0.6, y1: 2.6 }]);
    B.wall(-R, -R, -R, R, 0, 3.4, 1.2, ST, [{ at: 9, w: 5, y0: 1.0, y1: 3.4 }]); B.wall(R, -R, R, R, 0, 2.2, 1.2, ST, [{ at: 24, w: 3, y0: 0, y1: 2.2 }]);
    for (const q of [[-R, -R], [R, R]]) { B.box(q[0], 0, q[1], 2.4, 7, 2.4, ST2); B.ladder(q[0] + (q[0] < 0 ? 2.55 : -2.55), q[1], 0, 7, q[0] < 0 ? -1 : 1, 0); for (let i = 0; i < 4; i++) B.box(q[0] - 1.8 + i * 1.2, 7, q[1] + (q[1] < 0 ? -2.2 : 2.2), 0.4, 0.6, 0.2, ST2); }
    B.box(R - 2.2, 0, -R + 2.2, 1.6, 2.4, 1.6, ST2); B.box(-R + 2.2, 0, R - 2.2, 1.4, 1.6, 1.4, ST2);
    if (detail() > 0) for (let i = 0; i < 16; i++) B.box((r() - 0.5) * 2 * R, 0, (r() - 0.5) * 2 * R, 0.2 + r() * 0.6, 0.15 + r() * 0.4, 0.2 + r() * 0.6, ST, { yaw: r() * 3, solid: r() < 0.4 });
    B.campfire(-3, 4); B.tarp(4, -5, 0.3);
  };
  BUILD.temple = function (B, s) {
    // a ruined hill temple: a stepped platform, broken columns, a roofless shrine and a stair up the front
    const r = B.r, ST = [176, 164, 140], ST2 = [150, 138, 116];
    B.box(0, 0, 0, 10, 0.8, 8, ST2); B.box(0, 0.8, 0, 8.5, 0.8, 6.5, ST);
    for (let i = 0; i < 4; i++) B.box(0, i * 0.4, 8.4 + (3 - i) * 0.5, 2.2, 0.4, 0.25 + (3 - i) * 0.5, ST);
    for (const x of [-6.5, -3.2, 0, 3.2, 6.5]) for (const z of [-5, 5]) { const hgt = r() < 0.35 ? 1 + r() * 2 : 4.5; B.cyl(x, 1.6, z, 0.45, hgt, 8, ST); if (hgt > 4) B.box(x, 1.6 + hgt, z, 0.6, 0.3, 0.6, ST2); }
    B.box(0, 1.6, -2, 2.6, 3.2, 0.4, ST2); B.box(-2.4, 1.6, -0.5, 0.3, 3.2, 1.5, ST2); B.box(2.4, 1.6, -0.5, 0.3, 2.2, 1.5, ST2);
    B.box(0, 1.6, -1.2, 0.6, 0.9, 0.4, [120, 110, 96]); B.box(0, 2.5, -1.2, 0.4, 0.6, 0.3, [150, 120, 70]);
    if (detail() > 0) for (let i = 0; i < 10; i++) B.box((r() - 0.5) * 22, 0, (r() - 0.5) * 18, 0.3 + r() * 0.4, 0.3 + r() * 0.4, 0.3 + r() * 0.4, ST, { yaw: r() * 3 });
  };
  // Poles and wires along every main road: a wooden pole every 45 m a few metres off the road, three wires between.
  BUILD.powerline = function (B, s) {
    const w = B.w, POLE = [86, 70, 52];
    for (const rd of s.roads) {
      let last = null;
      for (let i = 4; i < rd.pts.length - 4; i += 11) {
        const a = rd.pts[i - 1], b = rd.pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, x = rd.pts[i][0] - dz / L * 7, z = rd.pts[i][1] + dx / L * 7;
        const h = w.heightAt(x, z); if (w.waterRaw(x, z) > h - 0.2 || w.sites.some(q => q !== s && q.type !== 'meadow' && q.type !== 'powerline' && Math.hypot(q.x - x, q.z - z) < (q.r || 8) + 6)) { last = null; continue; }
        const yaw = Math.atan2(dz, dx);
        B.box(x, h, z, 0.12, 8, 0.12, POLE); B.box(x, h + 7.5, z, 0.08, 0.08, 1.1, POLE, { solid: false, yaw: yaw + Math.PI / 2 });
        if (last) for (const o of [-0.9, 0, 0.9]) { const ax = last[0] + Math.cos(last[3] + Math.PI / 2) * o, az = last[1] + Math.sin(last[3] + Math.PI / 2) * o, bx = x + Math.cos(yaw + Math.PI / 2) * o, bz = z + Math.sin(yaw + Math.PI / 2) * o, mx = (ax + bx) / 2, mz = (az + bz) / 2, LL = Math.hypot(bx - ax, bz - az);
          if (LL < 80) B.box(mx, (last[2] + h) / 2 + 7.55 - 0.35, mz, LL / 2, 0.012, 0.012, [30, 30, 30], { solid: false, yaw: Math.atan2(bz - az, bx - ax) }); }
        last = [x, z, h, yaw];
      }
    }
  };
  // A patch of open country: wild flowers, a dead tree or two, reeds if water is near, sometimes a run of old field wall.
  BUILD.meadow = function (B, s) {
    const r = B.r, b = s.biome, dryC = b === 'desert' || b === 'badlands' || b === 'savannah', cold = b === 'snow' || b === 'tundra';
    const FL = cold ? [[200, 200, 220], [160, 150, 190]] : dryC ? [[210, 170, 80], [196, 120, 60], [170, 150, 90]] : [[200, 60, 50], [230, 200, 70], [240, 236, 220], [150, 90, 170], [90, 120, 200]];
    const hAt = (lx, lz) => B.w.heightAt(B.wx(lx, lz), B.wz(lx, lz)) - B.oy;
    if (!cold && r() < 0.8) for (let i = 0; i < (detail() > 1 ? 70 : 40); i++) { const lx = (r() - 0.5) * 26, lz = (r() - 0.5) * 26, c = FL[(r() * FL.length) | 0]; B.box(lx, hAt(lx, lz) + 0.25, lz, 0.05, 0.05, 0.05, c, NS); B.box(lx, hAt(lx, lz), lz, 0.012, 0.25, 0.012, [70, 100, 50], NS); }
    if (r() < 0.45) { const lx = (r() - 0.5) * 14, lz = (r() - 0.5) * 14, y = hAt(lx, lz), D = [92, 80, 66]; B.box(lx, y, lz, 0.22, 4.2, 0.22, D); B.box(lx + 0.8, y + 3, lz, 0.9, 0.09, 0.09, D, { solid: false, yaw: 0.3 }); B.box(lx - 0.6, y + 3.8, lz + 0.2, 0.7, 0.08, 0.08, D, { solid: false, yaw: -0.6 }); B.box(lx, y + 4.2, lz, 0.08, 1, 0.08, D, NS); }
    if (s.reeds) for (let i = 0; i < 40; i++) { const lx = (r() - 0.5) * 30, lz = (r() - 0.5) * 30, X = B.wx(lx, lz), Z = B.wz(lx, lz), wl = B.w.waterRaw(X, Z), h = B.w.heightAt(X, Z); if (wl < h - 0.6 || wl > h + 0.7) continue; B.box(lx, h - B.oy, lz, 0.02, 1.4 + r() * 0.8, 0.02, [120, 130, 70], { solid: false, yaw: r() * 3 }); B.box(lx, h - B.oy + 1.5, lz, 0.04, 0.2, 0.04, [96, 70, 46], NS); }
    if (!cold && r() < 0.35) { const L = 10 + r() * 14, y0 = hAt(0, 0); for (let x = -L / 2; x < L / 2; x += 1.6) B.box(x, hAt(x, 6) - 0.05, 6, 0.85, 0.75 + r() * 0.2, 0.3, [138, 132, 118], { yaw: (r() - 0.5) * 0.1 }); void y0; }
  };

  // ---------------------------------------------------------------- clutter added to the places that were there already
  const pick = (r, a) => a[(r() * a.length) | 0];
  // (0.13: each lot of clutter goes down at the first clear spot near where it was meant to be, once the place is built)
  const N = (B, lx, lz, f) => (B.nudge && B.foot ? B.nudge(lx, lz, f) : f(lx, lz));
  const barrels = (B, lx, lz, n) => N(B, lx, lz, (lx, lz) => { const r = B.r; for (let i = 0; i < n; i++) B.cyl(lx + (i % 3) * 0.75 + (r() - 0.5) * 0.1, 0, lz + ((i / 3) | 0) * 0.75, 0.34, 0.95, 7, pick(r, [C.drum, [60, 80, 60], [130, 60, 40], [70, 74, 80]])); });
  const pallet = (B, lx, lz, yaw) => N(B, lx, lz, (lx, lz) => { B.box(lx, 0, lz, 0.6, 0.14, 0.5, PALLET, { yaw }); if (B.r() < 0.6) B.box(lx, 0.14, lz, 0.5, 0.5 + B.r() * 0.4, 0.42, pick(B.r, [C.crate, [150, 140, 120], [96, 104, 80]]), { yaw }); });
  const tyres = (B, lx, lz) => N(B, lx, lz, (lx, lz) => { for (let i = 0; i < 3 + ((B.r() * 3) | 0); i++) B.cyl(lx, i * 0.24, lz, 0.38, 0.24, 8, TYRE, NS); B.box(lx, 0, lz, 0.32, 0.24 * 3, 0.32, TYRE, { ghost: 1 }); });
  const jerry = (B, lx, lz) => N(B, lx, lz, (lx, lz) => { for (let i = 0; i < 2 + ((B.r() * 3) | 0); i++) B.box(lx + i * 0.2, 0, lz, 0.08, 0.34, 0.22, JERRY, NS); });
  const pot = (B, lx, lz) => N(B, lx, lz, (lx, lz) => { B.cyl(lx, 0.28, lz, 0.28, 0.32, 8, [60, 60, 58], NS); for (const a of [0, 2.1, 4.2]) B.box(lx + Math.cos(a) * 0.3, 0, lz + Math.sin(a) * 0.3, 0.025, 0.5, 0.025, C.dark, NS); });
  const hammock = (B, lx, lz, yaw) => N(B, lx, lz, (lx, lz) => { B.at(lx, lz, yaw, 0, () => { for (const sx of [-1, 1]) B.box(sx * 1.4, 0, 0, 0.06, 1.4, 0.06, C.wood); B.box(0, 0.75, 0, 1.2, 0.04, 0.3, [96, 110, 80], NS); }); });
  const cardTable = (B, lx, lz) => N(B, lx, lz, (lx, lz) => { B.table(lx, 0, lz, 0.2, 0.6, 0.45); B.box(lx, 0.77, lz, 0.3, 0.005, 0.2, [230, 226, 210], NS); for (const q of [[0.8, 0], [-0.8, 0], [0, 0.7]]) B.box(lx + q[0], 0, lz + q[1], 0.18, 0.45, 0.18, [128, 108, 80]); });
  const ammoBoxes = (B, lx, lz) => N(B, lx, lz, (lx, lz) => { for (let i = 0; i < 4; i++) B.box(lx + (i % 2) * 0.55, ((i / 2) | 0) * 0.32, lz, 0.25, 0.3, 0.14, [74, 84, 58]); });
  const stringLights = (B, x0, z0, x1, z1, y) => { const n = Math.max(2, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.6)); for (let i = 0; i <= n; i++) { const t = i / n; B.box(x0 + (x1 - x0) * t, y - Math.sin(t * Math.PI) * 0.4, z0 + (z1 - z0) * t, 0.05, 0.07, 0.05, [255, 220, 150], { solid: false, e: 255 }); } B.light((x0 + x1) / 2, y - 0.3, (z0 + z1) / 2, 'lamp', { rad: 6, quiet: 1 }); };
  const gravel = (B, hx, hz) => B.box(0, 0.005, 0, hx, 0.02, hz, GRAVEL, { solid: false });
  const targets = (B, lx, lz, yaw) => B.at(lx, lz, yaw, 0, () => { for (let i = 0; i < 4; i++) { B.box(-3 + i * 2, 0, 0, 0.04, 1.6, 0.04, C.wood, NS); B.box(-3 + i * 2, 1.0, 0, 0.35, 0.5, 0.02, [220, 214, 196], NS); B.box(-3 + i * 2, 1.25, -0.01, 0.12, 0.12, 0.01, [176, 40, 34], NS); } B.sandbags(0, 14, 6, 0); });
  const obstacle = (B, lx, lz, yaw) => B.at(lx, lz, yaw, 0, () => { B.box(0, 0, 0, 2, 1.0, 0.15, C.plank); B.box(0, 0, 5, 1.5, 1.6, 0.15, C.plank); for (let i = 0; i < 5; i++) B.cyl(-1 + (i % 2) * 2, 0, 9 + i * 1.2, 0.35, 0.25, 8, TYRE, NS); B.box(0, 0, 16, 0.08, 2.4, 1.5, C.wood); B.box(0, 2.3, 16, 0.08, 0.08, 1.5, C.wood, NS); });

  const DECOR = G.SITE_DECOR = {
    camp(B, s) {
      if (!detail()) return; const r = B.r;
      gravel(B, 10, 10); pot(B, 1.5, 3); hammock(B, -8, -2, 0.4); cardTable(B, 5, -4); ammoBoxes(B, -5, 6); jerry(B, 6, 6); barrels(B, 8, -8, 3); pallet(B, -9, 7, 0.3);
      B.rack(-6.5, 0, -6, 0); B.washline(-10, -6, -4, -9); stringLights(B, -6, 3, 6, 3, 2.6); for (const x of [-6, 6]) B.box(x, 0, 3, 0.05, 2.7, 0.05, C.wood, NS);
      if (r() < 0.5) targets(B, 0, -22, 0);
    },
    compound(B, s) {
      if (!detail()) return; const W2 = s.W2 || 30, D2 = s.D2 || 24, KW = 21, KD = 18;
      for (const q of [[-W2 + 3, 10], [W2 - 4, -12], [-12, KD + 3]]) barrels(B, q[0], q[1], 4);
      for (const q of [[KW + 2, -D2 + 3], [-KW - 3, KD + 2]]) { ammoBoxes(B, q[0], q[1]); pallet(B, q[0] + 2, q[1], 0.2); }
      tyres(B, W2 - 3, 4); jerry(B, -W2 + 2, -3); cardTable(B, 8, 13); pot(B, -1, 6); stringLights(B, -8, 13, 8, 13, 2.8);
      // a training ground outside the walls: targets and an obstacle course
      if ((s.tier || 1) >= 1) { targets(B, -W2 - 18, -6, Math.PI / 2); obstacle(B, W2 + 16, -12, 0); }
    },
    checkpoint(B, s) { if (!detail()) return; barrels(B, 6, -4, 2); jerry(B, -6, -5); B.washline(-7, 5, -3, 7); },
    roadblock(B, s) { if (!detail()) return; tyres(B, 6, 3); barrels(B, -6, 3, 2); },
    depot(B, s) { if (!detail()) return; gravel(B, 14, 14); barrels(B, 6, -9, 6); for (const q of [[-10, -6], [-11, -3]]) pallet(B, q[0], q[1], 0.2); tyres(B, 10, 9); jerry(B, -4, 10); ammoBoxes(B, 4, 11); },
    village(B, s) {
      if (!detail()) return; const r = B.r;
      for (let i = 0; i < 3; i++) { const a = r() * 6.283, d = 6 + r() * 12, c = pick(r, [[70, 74, 80], [120, 90, 60]]); N(B, Math.cos(a) * d, Math.sin(a) * d, (x, z) => B.cyl(x, 0, z, 0.3, 0.8, 7, c)); }
      B.stall(-8, 2, 0.3); B.bench(3, -9, 0.2); N(B, 9, -6, (x, z) => B.washline(x, z, x + 4, z + 4)); pallet(B, -10, -8, 0.5); N(B, 12, 10, (x, z) => B.garden(x, z, 0.2, 3, 2.4));
      if (r() < 0.6) N(B, 0, 0, (x, z) => { B.box(x, 0, z, 0.7, 0.6, 0.7, C.stone); B.box(x, 0.6, z, 0.05, 1.4, 0.05, C.wood, NS); B.box(x, 2, z, 0.6, 0.05, 0.05, C.wood, NS); });      // the well
    },
    farm(B, s) {
      if (!detail()) return; const r = B.r;
      // crop rows and haybales, a trough and a well, a scarecrow, field walls
      for (let i = 0; i < 10; i++) B.box(-24 + i * 1.6, 0, 18, 0.35, 0.5 + r() * 0.2, 8, pick(r, [[110, 140, 60], [150, 150, 70], [96, 120, 54]]), { solid: false, thru: 1 });
      for (let i = 0; i < 4; i++) B.cyl(14 + (i % 2) * 2.4, 0, 16 + ((i / 2) | 0) * 2.4, 0.75, 1.2, 8, [196, 170, 100], NS);
      B.box(-8, 0, 12, 1.2, 0.5, 0.35, C.wood); B.box(-14, 0, 12, 0.08, 1.6, 0.08, C.wood, NS); B.box(-14, 1.3, 12, 0.6, 0.06, 0.06, C.wood, NS); B.box(-14, 1.6, 12, 0.18, 0.2, 0.15, [160, 140, 90], NS); B.box(-14, 1.2, 12.02, 0.25, 0.35, 0.02, [110, 70, 50], NS);
      for (let x = -26; x < 26; x += 1.7) B.box(x, 0, 28, 0.85, 0.7 + r() * 0.2, 0.3, [138, 132, 118]);
    },
    town(B, s) {
      // pavements and kerbs along the main street, lamp posts, benches, bins, a bus stop, posters, wires between buildings
      const ZL = Math.min(62, s.r - 18), r = B.r;
      for (const sx of [-1, 1]) { B.box(sx * 5.6, 0, 0, 1.4, 0.16, ZL + 6, PAVE, { bottom: 1 }); B.box(sx * 4.2, 0, 0, 0.08, 0.17, ZL + 6, KERB, NS); }
      if (!detail()) return;
      for (let z = -ZL + 6; z <= ZL - 6; z += 18) { B.bench(6.4, z, Math.PI / 2); B.box(-6.4, 0, z + 5, 0.25, 0.8, 0.25, [70, 90, 76]); for (const sx of [-1, 1]) B.box(sx * 7.1, 1.6, z + 9, 0.02, 0.6, 0.4, pick(r, [[200, 180, 120], [180, 80, 60], [220, 220, 210]]), NS); }
      B.at(6.6, ZL - 14, Math.PI / 2, 0, () => { B.box(0, 0, -0.8, 1.6, 0.05, 0.05, C.metal, NS); for (const sx of [-1, 1]) B.box(sx * 1.5, 0, 0, 0.05, 2.4, 0.05, C.metal); B.box(0, 2.4, 0, 1.6, 0.06, 0.8, [120, 130, 140], { bottom: 1 }); B.bench(0, 0.3, 0); });
      for (let z = -ZL + 10; z <= ZL - 10; z += 24) B.box(0, 6.2, z, 7, 0.012, 0.012, [30, 30, 30], NS);
      for (let z = -ZL + 20; z <= ZL - 20; z += 34) B.stall(-6, z, Math.PI / 2);
    },
    airfield(B, s) { if (!detail()) return; for (const q of [[50, -40], [58, 40]]) barrels(B, q[0], q[1], 6); tyres(B, 46, 30); ammoBoxes(B, 60, -20); pallet(B, 40, -30, 0); },
    harbour(B, s) { if (!detail()) return; for (const q of [[-50, 6], [20, 8]]) pallet(B, q[0], q[1], 0.2); barrels(B, 34, 8, 4); B.nets(-40, 12, 0); B.nets(-10, 12, 0.3); tyres(B, 48, 36); },
    factory(B, s) { if (!detail()) return; for (const q of [[-14, -6], [14, 4], [-40, -48]]) barrels(B, q[0], q[1], 5); for (const q of [[8, -8], [-20, 4]]) pallet(B, q[0], q[1], 0.4); tyres(B, 30, -30); ammoBoxes(B, 4, 4); }
  };
})(window.G);
