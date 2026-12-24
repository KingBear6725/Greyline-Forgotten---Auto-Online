'use strict';
// Greyline, Forgotten - (0.26) ships and oil rigs: the tools they are all built with, and the six ships.
//
// A hull is a list of stations (how wide she is at each step from stern to bow) and a list of levels (keel to deck). What is
// drawn and what is solid come from the same numbers, so you bump into the plates just where you see them. Getting aboard:
// gangway() hangs stairs down her side to a landing, and s.floats puts a pontoon there that rides the tide (f-docks.js);
// B.ladder runs from under the water up to the deck. Dark rooms are listed in w.dark26 (x, z, half sizes, turn, y0, y1, how dark).
// The old wreckship, freighter and catcher sites keep their places in w.sites, so doors, crates and saves still fit.
(function (G) {
  const BUILD = G.SITE_BUILD, K = G.P15, { slab, lamp, post, cache, atY } = K, NS = { solid: false }, TH = { solid: false, thru: 1 };
  const CC = () => G._site.C;
  const ANTI = [104, 48, 42], RUST = [132, 82, 52], RUSTD = [98, 62, 46], DECK = [92, 88, 82], DECKR = [104, 92, 84], WHT = [186, 182, 170], STEEL = [92, 98, 100], DK = [42, 42, 44], GREY = [120, 124, 122], IN = [88, 84, 78], IN2 = [84, 82, 76], YEL = [190, 146, 52], RED = [150, 52, 42], ORG = [204, 98, 44], WOOD = [118, 92, 64], ROPE = [168, 150, 112], GLASS = [58, 72, 78], LIT = [150, 128, 88], ENG = [78, 96, 88];
  const kit = G.KIT26 = {};

  // ---------------------------------------------------------------- small parts
  // a straight bar from a to b, whichever way it leans; solid = as solid as it looks
  const bar = kit.bar = (B, a, b, r, col, solid) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], h = Math.hypot(d[0], d[2]), L = Math.hypot(h, d[1]); if (L < 1e-3) return;
    const u = h > 1e-4 ? [-d[2] / h, 0, d[0] / h] : [1, 0, 0], n = d.map(v => v / L), v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const at = (p, i, j) => [p[0] + (u[0] * i + v[0] * j) * r, p[1] + (u[1] * i + v[1] * j) * r, p[2] + (u[2] * i + v[2] * j) * r], C4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < 4; k++) { const p = C4[k], q = C4[(k + 1) & 3]; B.lq(at(a, p[0], p[1]), at(a, q[0], q[1]), at(b, q[0], q[1]), at(b, p[0], p[1]), col, [0.94, 0.84, 1.04, 0.76][k]); }
    if (!solid) return; const m = Math.max(1, Math.ceil(L / 0.7)), yaw = h > 1e-4 ? Math.atan2(d[2], d[0]) : 0;
    for (let i = 0; i < m; i++) { const t = (i + 0.5) / m, hy = Math.abs(d[1]) / m + r * 1.6; B.box(a[0] + d[0] * t, a[1] + d[1] * t - hy / 2, a[2] + d[2] * t, h / m / 2 + r, hy, r, col, { ghost: 1, mat: 3, yaw }); }
  };
  // a ship's railing along points [x, z]: posts and three bars, the upper two solid (you can shoot between them)
  const rail = kit.rail = (B, pts, y, col) => {
    col = col || WHT;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 0.05) continue; const yaw = Math.atan2(dz, dx), n = Math.max(1, Math.round(L / 1.7));
      for (const h of [1.02, 0.66]) B.box((ax + bx) / 2, y + h, (az + bz) / 2, L / 2 + 0.02, 0.05, 0.025, col, { yaw }); B.box((ax + bx) / 2, y + 0.3, (az + bz) / 2, L / 2, 0.04, 0.02, col, { yaw, solid: false });
      for (let k = 0; k <= n; k++) B.box(ax + dx * k / n, y, az + dz * k / n, 0.03, 1.07, 0.03, col, NS);
    }
  };
  // open steel stairs: from (x, z) at y0 along (ux, uz) up to y1, w wide. Returns how far they run.
  const RISE = 0.24, RUN = 0.27, runOf = kit.runOf = h => Math.ceil(h / RISE) * RUN;
  const stairs = kit.stairs = (B, x, z, ux, uz, y0, y1, w, col, o) => {
    col = col || STEEL; o = o || {}; const n = Math.ceil((y1 - y0) / (o.rise || RISE)), r = (y1 - y0) / n, L = n * RUN, px = -uz, pz = ux;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) * RUN; B.box(x + ux * t, y0 + (i + 1) * r - 0.05, z + uz * t, ux ? RUN / 2 + 0.02 : w / 2, 0.05, uz ? RUN / 2 + 0.02 : w / 2, i ? col : YEL, { bottom: 1 }); }
    for (const s of [-1, 1]) {
      if (o.side && o.side !== s) continue; const sx = x + px * s * w / 2, sz = z + pz * s * w / 2;
      bar(B, [sx, y0, sz], [sx + ux * L, y1 - 0.06, sz + uz * L], 0.05, col); bar(B, [sx, y0 + 1.0, sz], [sx + ux * L, y1 + 1.0, sz + uz * L], 0.03, YEL, 1); bar(B, [sx, y0 + 0.62, sz], [sx + ux * L, y1 + 0.62, sz + uz * L], 0.02, YEL);
      for (let k = 0; k <= 4; k++) { const t = k / 4; B.box(sx + ux * L * t, y0 + (y1 - y0) * t, sz + uz * L * t, 0.025, 1.0, 0.025, YEL, NS); }
    }
    return L;
  };
  // the way aboard: a platform outside a gap in the rail at (side, z), stairs down along her side to a landing just above
  // the sea, a ladder from the water up to it, and a pontoon beyond. dir = which way it runs (+1 to the bow), xw = her half width there
  const gangway = kit.gangway = (B, s, side, z, dir, y, xw, o) => {
    o = o || {}; const top = 1.5 - B.oy, w = 1.1, x = side * (xw + 0.2 + w / 2), L = runOf(y - top), zl = z + dir * (1.2 + L), zm = zl + dir * 0.8;
    B.box(x, y - 0.1, z + dir * 0.6, w / 2 + 0.2, 0.1, 0.62, STEEL, { bottom: 1 }); rail(B, [[x + side * w / 2, z], [x + side * w / 2, z + dir * 1.2]], y, YEL); rail(B, [[x - side * w / 2, z - dir * 0.02], [x + side * w / 2, z - dir * 0.02]], y, YEL);
    stairs(B, x, zl, 0, -dir, top, y, w);
    B.box(side * (xw + 1.3), top - 0.14, zm, 1.2, 0.14, 0.82, STEEL, { bottom: 1 }); for (const q of [0.35, 2.3]) for (const e of [-0.7, 0.7]) B.box(side * (xw + q), -5 - B.oy, zm + e, 0.08, 5 + 1.36, 0.08, RUSTD, NS);
    bar(B, [side * xw, y - 1.2, zm], [side * (xw + 2.3), top, zm], 0.03, DK);
    rail(B, [[side * (xw + 2.5), zl + dir * 0.05], [side * (xw + 2.5), zl + dir * 0.35]], top, YEL);
    B.ladder(side * (xw + 2.72), zm + dir * 0.3, -4.6 - B.oy, top, -side, 0);
    const lz = zl + dir * 1.55, lx = side * (xw + 1.75), f = { x: B.wx(lx, lz), z: B.wz(lx, lz), rot: B.rot + (dir < 0 ? Math.PI : 0), top: 1.43 };
    const c = Math.cos(f.rot), n = Math.sin(f.rot); f.x += 2.5 * n; f.z -= 2.5 * c; (s.floats || (s.floats = [])).push(f);     // (the ramp starts 2.5 m out from the float's own zero)
  };
  // a ladder up her side out of the sea, with its gap in the rail left to the caller
  const seaLadder = kit.seaLadder = (B, side, z, y, xw) => { B.ladder(side * (xw + 0.24), z, -4.6 - B.oy, y, -side, 0); B.box(side * (xw + 0.14), y - 0.25, z, 0.16, 0.06, 0.4, YEL, NS); };
  const dark = kit.dark = (B, x0, x1, z0, z1, y0, y1, k) => { const w = B.w; (w.dark26 || (w.dark26 = [])).push([B.wx((x0 + x1) / 2, (z0 + z1) / 2), B.wz((x0 + x1) / 2, (z0 + z1) / 2), (x1 - x0) / 2, (z1 - z0) / 2, B.c, B.s, B.oy + y0, B.oy + y1, k]); };
  // a disc of eight sides facing (nx, nz): portholes, wheels, gauges
  const disc = kit.disc = (B, x, y, z, nx, nz, r, col, e) => {
    const q = a => [x - nz * Math.cos(a) * r, y + Math.sin(a) * r, z + nx * Math.cos(a) * r], P = []; for (let i = 0; i < 8; i++) P.push(q((i + 0.5) * 0.7854));
    B.lq(P[0], P[1], P[2], P[3], col, 1, e); B.lq(P[0], P[3], P[4], P[7], col, 1, e); B.lq(P[4], P[5], P[6], P[7], col, 1, e);
  };
  const port = kit.port = (B, x, y, z, nx, nz, lit) => { disc(B, x + nx * 0.02, y, z + nz * 0.02, nx, nz, 0.27, STEEL); disc(B, x + nx * 0.035, y, z + nz * 0.035, nx, nz, 0.19, lit ? LIT : GLASS, lit ? 128 : 0); };
  const ring = (B, x, y, z, nx, nz) => { disc(B, x, y, z, nx, nz, 0.36, ORG); disc(B, x + nx * 0.015, y, z + nz * 0.015, nx, nz, 0.2, WHT); };
  const pipe = kit.pipe = (B, a, b, r, col) => { bar(B, a, b, r, col, r >= 0.08); };
  const winch = kit.winch = (B, x, y, z, yaw) => B.at(x, z, yaw || 0, 0, () => { B.box(0, y, 0, 0.9, 0.18, 0.6, DK); for (const s of [-1, 1]) { B.box(s * 0.75, y + 0.18, 0, 0.1, 0.75, 0.35, ENG); disc(B, s * 0.87, y + 0.6, 0, s, 0, 0.34, RUST); } B.box(0, y + 0.35, 0, 0.62, 0.42, 0.24, ROPE); B.box(0.35, y + 0.18, -0.5, 0.25, 0.4, 0.2, ENG, NS); });
  const vent = kit.vent = (B, x, y, z, nx, nz, h) => { B.cyl(x, y, z, 0.2, h || 1.1, 8, WHT); B.box(x + nx * 0.12, y + (h || 1.1) - 0.05, z + nz * 0.12, 0.26, 0.42, 0.26, WHT, NS); disc(B, x + nx * 0.39, y + (h || 1.1) + 0.16, z + nz * 0.39, nx, nz, 0.21, RED); };
  const bollard = kit.bollard = (B, x, y, z) => { B.box(x, y, z, 0.18, 0.08, 0.42, DK, NS); for (const e of [-0.24, 0.24]) B.cyl(x, y + 0.08, z + e, 0.11, 0.36, 6, DK); };
  // a ship's diesel: the block, its cylinder heads, pipes, a step to stand on
  const engine = kit.engine = (B, x, y, z, hl) => {
    B.box(x, y, z, 0.95, 0.5, hl + 0.2, DK); B.box(x, y + 0.5, z, 0.72, 1.0, hl, ENG); const n = Math.max(3, Math.round(hl * 1.6));
    for (let i = 0; i < n; i++) { const q = z - hl + (i + 0.5) * 2 * hl / n; B.box(x, y + 1.5, q, 0.42, 0.3, hl / n * 0.7, GREY, NS); bar(B, [x + 0.42, y + 1.62, q], [x + 0.72, y + 1.4, q], 0.05, RUST); }
    pipe(B, [x + 0.78, y + 1.42, z - hl], [x + 0.78, y + 1.42, z + hl], 0.12, RUST); disc(B, x, y + 0.95, z + hl + 0.02, 0, 1, 0.42, DK); for (const e of [-0.3, 0, 0.3]) disc(B, x - 0.73, y + 1.2, z + e, -1, 0, 0.11, WHT);
  };
  const boat = kit.boat = (B, x, y, z, yaw, col) => B.at(x, z, yaw || 0, 0, () => {      // a lifeboat, under its cover
    const L = [[-2.4, 0.35], [-1.8, 0.8], [0, 0.95], [1.6, 0.75], [2.6, 0.08]];
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const [a, p] = L[i], [b, q] = L[i + 1]; B.lq([s * p * 0.45, y, a], [s * q * 0.45, y, b], [s * q, y + 0.8, b], [s * p, y + 0.8, a], col || ORG, s > 0 ? 0.8 : 0.95); B.lq([0, y + 1.05, a], [0, y + 1.05, b], [s * q, y + 0.8, b], [s * p, y + 0.8, a], WHT, s > 0 ? 0.95 : 1.05); }
    B.box(0, y, 0, 0.8, 0.95, 1.9, ORG, { ghost: 1 }); for (const e of [-1.5, 1.5]) { B.box(0, y - 0.3, e, 0.5, 0.3, 0.1, DK); bar(B, [0.95, y - 0.3, e], [1.05, y + 1.5, e], 0.06, WHT); bar(B, [1.05, y + 1.5, e], [0.1, y + 1.95, e], 0.06, WHT); bar(B, [0.1, y + 1.95, e], [0, y + 1.0, e], 0.015, DK); }
  });
  const crate = kit.crate = (B, x, y, z, n) => atY(B, y, () => B.crates(x, z, n));
  // drums that blow up (f-rig.js): red, with a yellow band
  const tank = kit.tank = (B, x, y, z) => B.prop('boom', { hp: 60 }, () => { B.cyl(x, y, z, 0.34, 1.0, 10, [176, 44, 36]); B.cyl(x, y + 0.42, z, 0.35, 0.14, 10, YEL, NS); });

  // ---------------------------------------------------------------- a hull
  // H: { st: [[z, half width]...] stern to where the bow begins, bow: [z of the stem at the top level, rake, how many steps],
  //      lv: [levels], col(y, j), in: what color inside (from inY up), cut(side, z, y): nothing there, open: no stern plate }
  const hullPt = (H, i, y) => {
    const n = H.st.length; if (i < n) return H.st[i]; const m = H.bow[2], u = (i - n + 1) / m, top = H.lv[H.lv.length - 1], z0 = H.st[n - 1][0], w0 = H.st[n - 1][1], zb = H.bow[0] - (top - y) * H.bow[1];
    return [z0 + (zb - z0) * u, Math.max(0.1, w0 * (1 - Math.pow(u, 1.7 + 0.12 * Math.max(0, y + 1))))];
  };
  const nSt = H => H.st.length + (H.bow ? H.bow[2] : 0);
  // half width at any z
  const wAt = kit.wAt = (H, z, y) => { const n = nSt(H); let p = hullPt(H, 0, y); if (z <= p[0]) return p[1]; for (let i = 1; i < n; i++) { const q = hullPt(H, i, y); if (z <= q[0]) return p[1] + (q[1] - p[1]) * (z - p[0]) / Math.max(1e-6, q[0] - p[0]); p = q; } return p[1]; };
  const hull = kit.hull = (B, H) => {
    const n = nSt(H), lv = H.lv;
    for (const s of [-1, 1]) for (let i = 0; i + 1 < n; i++) {
      let run = null; const flush = () => { if (!run) return; const { a, b, y0, y1 } = run, dx = b[1] - a[1], dz = b[0] - a[0], L = Math.hypot(dx, dz); B.box(s * (a[1] + b[1]) / 2, y0, (a[0] + b[0]) / 2, L / 2 + 0.03, y1 - y0, 0.07, STEEL, { ghost: 1, mat: 3, yaw: Math.atan2(dz, s * dx) }); run = null; };
      for (let j = 0; j + 1 < lv.length; j++) {
        const y0 = lv[j], y1 = lv[j + 1], a0 = hullPt(H, i, y0), b0 = hullPt(H, i + 1, y0), a1 = hullPt(H, i, y1), b1 = hullPt(H, i + 1, y1), ym = (y0 + y1) / 2, a = hullPt(H, i, ym), b = hullPt(H, i + 1, ym);
        if (H.cut && H.cut(s, (a[0] + b[0]) / 2, ym)) { flush(); continue; }
        const sl = (b[1] - a[1]) / Math.max(0.1, b[0] - a[0]), sh = (s > 0 ? 0.8 : 0.95) - sl * 0.12;
        B.lq([s * a0[1], y0, a0[0]], [s * b0[1], y0, b0[0]], [s * b1[1], y1, b1[0]], [s * a1[1], y1, a1[0]], H.col(ym, j), sh);
        if (H.in && ym > H.inY) B.lq([s * (a0[1] - 0.08), y0, a0[0]], [s * (b0[1] - 0.08), y0, b0[0]], [s * (b1[1] - 0.08), y1, b1[0]], [s * (a1[1] - 0.08), y1, a1[0]], H.in, sh * 0.9);
        if (run && Math.abs(run.a[1] - a[1]) < 0.05 && Math.abs(run.b[1] - b[1]) < 0.05 && Math.abs(run.b[0] - b[0]) < 0.05) run.y1 = y1; else { flush(); run = { a, b, y0, y1 }; }
      }
      flush();
    }
    if (!H.open) { const [z, w] = H.st[0]; for (let j = 0; j + 1 < lv.length; j++) if (!H.cut || !H.cut(0, z, (lv[j] + lv[j + 1]) / 2)) B.box(0, lv[j], z, w, lv[j + 1] - lv[j], 0.07, H.col((lv[j] + lv[j + 1]) / 2, j)); }
    if (H.bow) { const p = hullPt(H, n - 1, lv[0]), q = hullPt(H, n - 1, lv[lv.length - 1]); bar(B, [0, lv[0], p[0]], [0, lv[lv.length - 1], q[0]], 0.13, H.col(lv[lv.length - 1], 9), 1); }
  };
  // a deck or an inside floor from za to zb at height y, shaped to the hull; holes [x0, x1, z0, z1] only where she is straight
  const deck = kit.deck = (B, H, za, zb, y, col, holes, inset) => {
    inset = inset || 0; const n = nSt(H), th = 0.16;
    for (let i = 0; i + 1 < n; i++) {
      const a = hullPt(H, i, y), b = hullPt(H, i + 1, y), z0 = Math.max(za, a[0]), z1 = Math.min(zb, b[0]); if (z1 - z0 < 0.02) continue;
      const w = z => a[1] + (b[1] - a[1]) * (z - a[0]) / (b[0] - a[0]) - inset;
      if (Math.abs(a[1] - b[1]) < 0.02) { slab(B, -w(z0), w(z0), z0 - 0.01, z1 + 0.01, y, th, col, (holes || []).filter(h => h[3] > z0 && h[2] < z1)); continue; }
      const p = w(z0), q = w(z1); B.lq([-p, y, z0], [p, y, z0], [q, y, z1], [-q, y, z1], col, 1.06); B.lq([-p, y - th, z0], [p, y - th, z0], [q, y - th, z1], [-q, y - th, z1], col, 0.6);
      const m = Math.max(1, Math.round((z1 - z0) / 0.6)); for (let k = 0; k < m; k++) { const c = z0 + (k + 0.5) * (z1 - z0) / m; B.box(0, y - th, c, Math.max(0.05, w(c)), th, (z1 - z0) / m / 2 + 0.01, col, { ghost: 1, mat: 3 }); }
    }
  };
  // her railing from za to zb on one side, following the hull, with gaps [z0, z1]
  const railOn = kit.railOn = (B, H, side, za, zb, y, gaps, col) => {
    const zs = [za, zb]; for (let i = 0; i < nSt(H); i++) { const z = hullPt(H, i, y)[0]; if (z > za && z < zb) zs.push(z); } for (const g of gaps || []) zs.push(g[0], g[1]); zs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < zs.length; i++) { const m = (zs[i] + zs[i + 1]) / 2; if (zs[i + 1] - zs[i] < 0.05 || (gaps || []).some(g => m > g[0] && m < g[1])) continue; rail(B, [[side * (wAt(H, zs[i], y) - 0.07), zs[i]], [side * (wAt(H, zs[i + 1], y) - 0.07), zs[i + 1]]], y, col); }
  };
  // rust run down her plates, and patches of it
  const weather = kit.weather = (B, H, n, y0, y1) => { const r = B.r, a = hullPt(H, 0, y1)[0], b = hullPt(H, nSt(H) - 1, y1)[0]; for (let i = 0; i < n; i++) { const s = r() < 0.5 ? -1 : 1, z = a + 0.6 + r() * (b - a - 2), hw = 0.06 + r() * 0.35, t = y1 - r() * (y1 - y0) * 0.6, d = Math.max(y0, t - 0.5 - r() * 1.8); if (H.cut && (H.cut(s, z, t) || H.cut(s, z, d) || H.cut(s, z + hw, (t + d) / 2))) continue; const x = (zz, y) => s * (wAt(H, zz, y) + 0.015); B.lq([x(z - hw * 0.4, d), d, z - hw * 0.4], [x(z + hw * 0.4, d), d, z + hw * 0.4], [x(z + hw, t), t, z + hw], [x(z - hw, t), t, z - hw], r() < 0.5 ? RUST : RUSTD, s > 0 ? 0.8 : 0.95); } };
  const ribs = kit.ribs = (B, H, za, zb, y0, y1, col) => { for (let z = za; z <= zb; z += 1.9) for (const s of [-1, 1]) if (!H.cut || !H.cut(s, z, (y0 + y1) / 2)) B.box(s * (wAt(H, z, (y0 + y1) / 2) - 0.14), y0, z, 0.06, y1 - y0, 0.05, col, TH); };
  // a wall across her at z, from side to side, with doorways [x, width] cut in it
  const bulk = kit.bulk = (B, H, z, y0, y1, col, doors) => { const w = wAt(H, z, (y0 + y1) / 2) - 0.04; B.wall(-w, z, w, z, y0, y1 - y0, 0.12, col, (doors || []).map(d => ({ at: w + d[0], w: d[1], y0: 0.0, y1: 2.05 }))); };
  // a mast with a derrick boom on each side of it and its rigging
  const mast = kit.mast = (B, x, y, z, h, col, booms) => {
    B.cyl(x, y, z, 0.22, h, 8, col); B.box(x, y + h * 0.72, z, 1.3, 0.12, 0.14, col, NS); B.box(x, y + h, z, 0.05, 1.2, 0.05, DK, NS);
    for (const q of booms || []) { bar(B, [x + q[0], y + 1.2, z], [x + q[1], y + q[2], z + q[3]], 0.11, col, 1); bar(B, [x + q[0], y + h * 0.95, z], [x + q[1], y + q[2], z + q[3]], 0.018, DK); bar(B, [x + q[1], y + q[2], z + q[3]], [x + q[1], y + q[2] - 1.6, z + q[3]], 0.018, DK); B.box(x + q[1], y + q[2] - 1.95, z + q[3], 0.1, 0.35, 0.1, YEL, NS); }
    for (const s of [-1, 1]) bar(B, [x, y + h, z], [x + s * 3.6, y + 0.1, z - 1.4], 0.016, DK);
  };
  // the wheel, the engine telegraph, the compass and a chart table
  const helm = kit.helm = (B, x, y, z, w) => { B.box(x, y, z, 0.12, 1.0, 0.12, WOOD); disc(B, x, y + 1.05, z - 0.16, 0, -1, 0.42, WOOD); disc(B, x, y + 1.05, z - 0.175, 0, -1, 0.3, IN); B.cyl(x + 0.85, y, z, 0.13, 0.95, 8, YEL); disc(B, x + 0.85, y + 1.12, z - 0.12, 0, -1, 0.17, WHT); B.box(x + 0.85, y + 0.95, z, 0.16, 0.34, 0.1, YEL, NS); B.box(x, y + 0.7, z + 0.5, w || 1.4, 0.16, 0.28, GREY); for (let i = -2; i <= 2; i++) disc(B, x + i * 0.32, y + 0.87, z + 0.21, 0, -1, 0.09, [96, 168, 120], 128); };
  const net = kit.net = (B, x, y, z) => { for (let i = 0; i < 4; i++) B.cyl(x + (i % 2) * 0.5, y + i * 0.05, z + (i >> 1) * 0.6, 0.55 - i * 0.05, 0.28, 7, i & 1 ? [58, 96, 84] : [92, 112, 70], i ? NS : null); for (let i = 0; i < 6; i++) B.box(x - 0.4 + i * 0.2, y + 0.28, z + 0.25 * (i & 1), 0.08, 0.1, 0.08, ORG, NS); };
  const anchor = (B, x, y, z, s) => { bar(B, [x, y + 0.9, z], [x, y - 0.5, z], 0.07, DK); bar(B, [x, y - 0.5, z - 0.45], [x, y - 0.1, z - 0.6], 0.06, DK); bar(B, [x, y - 0.5, z + 0.45], [x, y - 0.1, z + 0.6], 0.06, DK); B.box(x, y - 0.58, z, 0.08, 0.14, 0.5, DK, NS); };

  // ---------------------------------------------------------------- a coaster broken in two on the rocks (three of them)
  // stern half: engine room, crew's mess and two cabins, the bridge above, one hold open to the sea at the break. A fallen
  // derrick leads over to the bow half, lower in the water: a flooded hold, the bosun's store under the forecastle.
  const LOOK = {
    stackWreck: { hull: [58, 60, 66], band: [150, 60, 46], name: 'black', load: 0 }, ship76: { hull: [54, 82, 104], band: YEL, load: 1 }, ship77: { hull: [62, 88, 70], band: WHT, load: 2 }
  };
  BUILD.wreckship = function (B, s) { if (s.kind === 1) small(B, s, 0); else coaster(B, s, LOOK[s.name] || LOOK.stackWreck); };
  function coaster(B, s, v) {
    const C = CC(), FL = 1.6, MD = 5.0, BD = 7.6, W = 5.4;
    const col = y => (y < 0.2 ? ANTI : y < 0.5 ? WHT : v.hull), H = { st: [[-26, 3.3], [-25.2, 4.3], [-23.4, 5.05], [-20.5, W], [-14, W], [-6, W], [-0.6, W], [1.2, W], [2, W]], lv: [-4, 0.2, 0.5, 2.9, 4.0, MD], col, in: IN, inY: FL, cut: (sd, z, y) => (z > 1.2 && y > 4) || (sd > 0 && z > 1.2 && y > 0.5) || (sd < 0 && z > -0.6 && y > 4.0) };
    hull(B, H); weather(B, H, 46, 0.5, MD);
    // torn plates at the break
    for (let i = 0; i < 9; i++) { const x = -5.2 + i * 1.3, y = -1 + B.r() * 0.8; B.lq([x - 0.6, FL - 0.2, 2], [x + 0.6, FL - 0.2, 2], [x + 0.2, y, 2.5 + B.r()], [x - 0.3, y - 0.4, 2.3 + B.r()], RUSTD, 0.9); if (i % 2) B.lq([x - 0.5, MD - 0.1, 2], [x + 0.5, MD - 0.1, 2], [x + 0.3, MD - 0.7 - B.r(), 2.3], [x - 0.2, MD - 0.4 - B.r(), 2.4], DECKR, 0.8); }
    const ST = [2.5, 3.7, -19.35, -19.35 + runOf(MD - FL)], HA = [-2.6, 2.6, -10.5, -4];
    deck(B, H, -26, 2, FL, IN, null, 0.05); deck(B, H, -26, 2, MD, DECKR, [ST, HA], 0.02);
    ribs(B, H, -24, 1, FL, MD - 0.16, RUSTD);
    // the rail, the gangway to starboard, ladders out of the sea on both sides
    const GZ = -13; railOn(B, H, 1, -25.6, 1.9, MD, [[GZ, GZ + 1.2], [-22.5, -21.4]]); railOn(B, H, -1, -25.6, 1.9, MD, [[-3.5, -2.4]]); rail(B, [[-3.2, -25.85], [3.2, -25.85]], MD);
    gangway(B, s, 1, GZ, 1, MD, W); seaLadder(B, 1, -21.95, MD, W - 0.02); seaLadder(B, -1, -2.95, MD, W);
    for (let z = -23; z < -1; z += 2.6) for (const sd of [-1, 1]) port(B, sd * wAt(H, z, 3.4), 3.4, z, sd, 0, 0);
    // engine room and hold
    bulk(B, H, -13.6, FL, MD - 0.16, RUSTD, [[-3.4, 1.1]]);
    stairs(B, 3.1, ST[2], 0, 1, FL, MD, 1.0, STEEL);
    engine(B, -0.6, FL, -19.6, 2.6); bar(B, [-0.6, FL + 0.9, -22.4], [-0.6, FL + 0.7, -25.6], 0.13, STEEL, 1); B.cyl(-3.6, FL, -21.4, 0.7, 1.9, 10, GREY); B.cyl(-3.6, FL, -23.2, 0.5, 1.5, 10, RUST); pipe(B, [-3.6, FL + 2.5, -23.6], [-3.6, FL + 2.5, -14], 0.09, RUST); pipe(B, [-3.6, FL + 1.9, -21.4], [-3.6, FL + 2.5, -21.4], 0.09, RUST); pipe(B, [1.6, FL + 2.7, -25], [1.6, FL + 2.7, -14], 0.07, STEEL);
    B.box(-4.6, FL, -16.6, 0.4, 0.95, 1.4, WOOD); B.box(-4.6, FL + 0.95, -16.2, 0.12, 0.16, 0.2, RED, NS); B.box(-4.4, FL + 0.95, -17.1, 0.2, 0.08, 0.1, DK, NS); B.box(1.2, FL, -14.0, 0.8, 1.7, 0.2, GREY); for (let i = 0; i < 4; i++) disc(B, 0.6 + i * 0.4, FL + 1.3, -14.22, 0, -1, 0.13, WHT);
    dark(B, -5, 5, -25.5, -13.6, FL - 0.3, MD - 0.2, 0.6); dark(B, -5, 5, -13.4, -10.8, FL - 0.3, MD - 0.2, 0.4);
    // what she carried
    if (v.load === 0) { for (const q of [[-3.6, -9.5, 0.1], [-3.7, -6.6, -0.05]]) B.box(q[0], FL, q[1], 1.1, 1.3, 1.3, [122, 104, 72], { yaw: q[2] }); crate(B, 3.6, FL, -8, 3); for (let i = 0; i < 5; i++) B.cyl(3.4 + (i % 2) * 0.75, FL, -5.4 + (i >> 1) * 0.75, 0.32, 0.92, 8, i % 2 ? RUST : [62, 86, 100]); }
    if (v.load === 1) { for (let i = 0; i < 7; i++) B.box(-3.8 + (i % 2) * 1.2, FL + (i >> 2) * 0.5, -10 + (i % 4) * 1.4, 0.55, 0.48, 0.6, [150, 138, 108], { yaw: i * 0.13 }); B.box(3.4, FL, -7.5, 0.9, 1.5, 2.0, [64, 92, 70], { yaw: 0.06 }); B.cyl(3.6, FL, -3.6, 0.7, 0.7, 10, WOOD); }
    if (v.load === 2) { for (let i = 0; i < 6; i++) bar(B, [-4.2 + i * 0.42, FL + 0.2 + (i % 2) * 0.3, -11.6], [-4.0 + i * 0.4, FL + 0.2 + (i % 2) * 0.3, -3.2], 0.18, [132, 104, 72], 1); B.box(3.5, FL, -9, 1.0, 1.0, 1.3, [128, 110, 76], { yaw: -0.1 }); crate(B, 3.6, FL, -4.6, 2); }
    // the hatch: its coaming, two covers left on and one thrown off
    B.wall(-2.75, HA[2], -2.75, HA[3], MD, 0.75, 0.14, RUST); B.wall(2.75, HA[2], 2.75, HA[3], MD, 0.75, 0.14, RUST); B.wall(-2.8, HA[2] - 0.08, 2.8, HA[2] - 0.08, MD, 0.75, 0.14, RUST); B.wall(-2.8, HA[3] + 0.08, 2.8, HA[3] + 0.08, MD, 0.75, 0.14, RUST);
    B.box(0, MD + 0.75, -9.7, 2.85, 0.1, 0.8, DECK, { bottom: 1 }); B.box(0, MD + 0.75, -8.05, 2.85, 0.1, 0.8, DECK, { bottom: 1 }); B.box(3.9, MD, -1.6, 0.9, 0.12, 1.3, DECK, { yaw: 0.4 });
    B.ladder(2.3, HA[3] - 0.25, FL, MD + 0.76, 0, 1);
    // the house: mess and galley forward with the stairs down, two cabins aft
    const hw = 4.0, z0 = -25, z1 = -14, zc = -19.7, hh = BD - MD - 0.2;
    B.wall(-hw, z1, hw, z1, MD, hh, 0.14, WHT, [{ at: 2.4, w: 1.0, y0: 0, y1: 2.05 }]);
    B.wall(-hw, z0, -hw, z1, MD, hh, 0.14, WHT, [{ at: 2.4, w: 0.9, y0: 0, y1: 2.05 }]); B.wall(hw, z0, hw, z1, MD, hh, 0.14, WHT, null); B.wall(-hw, z0, hw, z0, MD, hh, 0.14, WHT, null);
    B.wall(-hw, zc, hw, zc, MD, hh, 0.1, IN, [{ at: 2.2, w: 0.9, y0: 0, y1: 2.0 }, { at: 5.0, w: 0.9, y0: 0, y1: 2.0 }]); B.wall(0, z0, 0, zc, MD, hh, 0.1, IN, null);
    for (const z of [-23.6, -21.4, -18, -16]) for (const sd of [-1, 1]) if (sd > 0 || z !== -23.6) { port(B, sd * (hw + 0.07), MD + 1.5, z, sd, 0, 0); port(B, sd * (hw - 0.07), MD + 1.5, z, -sd, 0, 0); }
    B.bed(-3.3, MD, -23.9, Math.PI / 2); B.locker(-0.4, MD, -24.6, 0); B.desk(-3.2, MD, -20.4, Math.PI, false); B.bed(3.3, MD, -23.9, -Math.PI / 2); B.shelf(1.5, MD, -24.75, 0, 1.6); B.chair(1.0, MD, -21.4, 0.6);
    B.table(-1.4, MD, -17, 0, 1.0, 0.45); B.chair(-1.9, MD, -16.1, Math.PI); B.chair(-0.7, MD, -17.9, 0.4); B.stove(-3.4, MD, -19.0, false); B.shelf(-3.75, MD, -16.4, Math.PI / 2, 1.4);
    rail(B, [[2.42, -19.3], [2.42, ST[3]]], MD, YEL);
    // the bridge deck, up the stairs to port
    slab(B, -4.4, 4.4, z0 - 0.4, z1 + 0.5, BD, 0.18, DECKR, []); const sr = runOf(BD - MD), sz = -15.2; stairs(B, -4.92, sz, 0, -1, MD, BD, 0.8, STEEL, { side: -1 }); B.box(-4.9, BD - 0.18, sz - sr - 0.55, 0.5, 0.18, 0.56, DECKR, { bottom: 1 });
    rail(B, [[-5.35, sz - sr - 1.1], [-5.35, sz - sr]], BD); rail(B, [[-5.35, sz - sr - 1.1], [-4.35, sz - sr - 1.1], [-4.35, z0 - 0.35], [4.35, z0 - 0.35], [4.35, z1 + 0.45], [-4.35, z1 + 0.45], [-4.35, sz - sr]], BD);
    const wh = 2.4, w1 = -14.6, w0 = -19.6; B.wall(-3.1, w1, 3.1, w1, BD, wh, 0.12, WHT, [{ at: 1.1, w: 1.5, y0: 1.0, y1: 1.95 }, { at: 3.1, w: 1.7, y0: 1.0, y1: 1.95 }, { at: 5.1, w: 1.5, y0: 1.0, y1: 1.95 }]); B.wall(-3.1, w0, 3.1, w0, BD, wh, 0.12, WHT, null);
    for (const sd of [-1, 1]) B.wall(sd * 3.1, w0, sd * 3.1, w1, BD, wh, 0.12, WHT, [{ at: 1.0, w: 0.9, y0: 0, y1: 2.0 }, { at: 3.4, w: 1.8, y0: 1.0, y1: 1.95 }]);
    B.box(0, BD + wh, (w0 + w1) / 2, 3.4, 0.14, 2.8, WHT, { bottom: 1 }); helm(B, 0, BD, -16.0, 1.5); B.box(-2.4, BD, -18.8, 0.55, 0.9, 0.5, WOOD); B.box(-2.4, BD + 0.9, -18.8, 0.45, 0.02, 0.35, [222, 214, 190], NS); B.chair(1.5, BD, -18.3, 2.4);
    B.ladder(1.8, w0 - 0.35, BD, BD + wh + 0.14, 0, 1); const RT = BD + wh + 0.14; B.box(0, RT, -17.6, 0.09, 3.6, 0.09, WHT); B.box(0, RT + 2.4, -17.6, 1.1, 0.08, 0.08, WHT, NS); B.box(0, RT + 1.5, -17.3, 0.8, 0.14, 0.12, GREY, NS); rail(B, [[3.3, -20.2], [3.3, -14.9], [-3.3, -14.9], [-3.3, -20.2]], RT);
    // the funnel, vents, a lifeboat hanging from one davit
    B.cyl(0, BD, -22.4, 1.05, 3.0, 12, v.hull); B.cyl(0, BD + 1.8, -22.4, 1.08, 0.6, 12, v.band, NS); B.cyl(0, BD + 3.0, -22.4, 0.7, 0.35, 10, DK, NS); vent(B, -2.6, BD, -21.2, 0, 1); vent(B, 2.6, BD, -21.2, 0, 1); boat(B, 3.1, BD + 0.35, -23.0, 0, ORG); ring(B, 0, BD + 0.75, w0 - 0.1, 0, -1);
    vent(B, -3.9, MD, -11.6, 0, 1, 0.9); vent(B, 3.9, MD, -11.6, 0, 1, 0.9); winch(B, 0, MD, -12.4, 0); mast(B, 0, MD, -2.6, 9, RUST, [[-0.9, -3.8, 5.5, -5], [0.9, 5.2, 2.6, 1.5]]); bollard(B, 4.7, MD, -24); bollard(B, -4.6, MD, -20.5);
    // the bow half, over the fallen derrick
    const by = -0.9, bx = 1.3, bz = 6.4, yw = -0.14; for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9; B.box(bx * t * 0.8 - 1.2, MD - 0.12 - (0.9 * t), 1.6 + t * 5.3, 0.55, 0.12, 0.36, i & 1 ? WOOD : RUST, { bottom: 1, yaw: 0.12 }); }
    B.at(bx, bz, yw, 0, () => atY(B, by, () => {
      const F2 = 0.2, FD = 7.1, zf = 8.4, colb = y => (y < 0.9 ? ANTI : y < 1.2 ? WHT : v.hull), HB = { st: [[0, W], [0.8, W], [3, W], [6, W], [zf, 5.1]], bow: [21, 0.42, 8], lv: [-3.6, 0.9, 1.2, 3.2, 4.2, MD, 6.0, FD], col: colb, in: IN, inY: F2, open: 1, cut: (sd, z, y) => (z < 0.8 && y > 3.2) || (z < zf && y > MD) };
      hull(B, HB); weather(B, HB, 34, 1.2, 6.8); deck(B, HB, 0, 21, F2, RUSTD, null, 0.05); deck(B, HB, 0, 21, MD, DECKR, [[-2.2, 2.2, 1.6, 5.4]], 0.02); deck(B, HB, zf, 21, FD, DECKR, null, 0.02); ribs(B, HB, 1.2, 8, F2, MD - 0.16, RUSTD);
      bulk(B, HB, zf, F2, MD - 0.16, RUSTD, null); bulk(B, HB, zf, MD, FD - 0.16, WHT, [[-2.6, 1.0]]);
      railOn(B, HB, 1, 0.8, zf, MD, []); railOn(B, HB, -1, 0.8, zf, MD, [[2.6, 3.7]]); seaLadder(B, -1, 3.15, MD, W); railOn(B, HB, 1, zf, 19.6, FD, []); railOn(B, HB, -1, zf, 19.6, FD, []);
      B.wall(-2.3, 1.6, -2.3, 5.4, MD, 0.6, 0.14, RUST); B.wall(2.3, 1.6, 2.3, 5.4, MD, 0.6, 0.14, RUST); B.wall(-2.35, 1.5, 2.35, 1.5, MD, 0.6, 0.14, RUST); B.wall(-2.35, 5.5, 2.35, 5.5, MD, 0.6, 0.14, RUST); B.ladder(1.8, 5.15, F2, MD + 0.6, 0, 1);
      B.box(-3.4, F2, 6.2, 1.0, 1.2, 1.2, [118, 96, 66], { yaw: 0.3 }); B.box(3.6, F2, 3.2, 0.8, 0.9, 1.0, [104, 90, 66], { yaw: -0.4 }); for (let i = 0; i < 3; i++) B.cyl(-3.8, F2, 2 + i * 0.9, 0.32, 0.9, 8, RUST);
      // the bosun's store: rope, paint, chain; stairs outside up to the forecastle
      stairs(B, 3.9, zf - 0.1 - runOf(FD - MD), 0, 1, MD, FD, 0.9, STEEL); B.shelf(-2.6, MD, 11.6, Math.PI / 2, 1.6); for (const q of [[2.6, 10, 0.5], [2.2, 11.2, 0.42]]) { B.cyl(q[0], MD, q[1], q[2], 0.34, 9, ROPE); } B.cyl(0, MD, 14.6, 0.5, FD - MD - 0.16, 8, RUST); for (let i = 0; i < 4; i++) B.cyl(-1.4 + i * 0.36, MD, 13.2, 0.16, 0.36, 7, [RED, WHT, v.hull, YEL][i], NS);
      dark(B, -4, 4, zf + 0.3, 16, MD - 0.2, FD - 0.1, 0.6); dark(B, -5, 5, 1, zf - 0.2, F2 - 0.4, MD - 0.4, 0.45);
      winch(B, 0, FD, 12.6, 0); for (const sd of [-1, 1]) { anchor(B, sd * (wAt(HB, 15.5, 5.2) + 0.12), 5.2, 15.5, sd); bar(B, [sd * 0.5, FD + 0.3, 13], [sd * 1.2, FD + 0.1, 15.6], 0.05, DK); bollard(B, sd * 2.6, FD, 11.4); port(B, sd * wAt(HB, 11, 6.2), 6.2, 11, sd, 0, 0); port(B, sd * wAt(HB, 13, 6.2), 6.2, 13, sd, 0, 0); } B.box(0, FD, 18.4, 0.06, 2.6, 0.06, WHT, NS);
    }));
    // the rock that broke her
    for (let i = 0; i < 9; i++) B.box(-1 + (i % 3 - 1) * 2.6 + B.r(), -7, 3.4 + (i % 4) * 0.9, 1.0 + B.r(), 6.2 + B.r() * 1.3, 1.0 + B.r(), [[92, 88, 80], [80, 78, 74], [104, 98, 88]][i % 3], { yaw: B.r() * 3 });
  }

  // ---------------------------------------------------------------- two small ships: the trawler ashore (0) and the whale catcher (1)
  function small(B, s, k) {
    const C = CC(), FL = 1.25 - (k ? 0 : 0.1), MD = 3.45, BD = MD + 2.4, W = 3.35, body = k ? [58, 66, 72] : [60, 96, 112], z0 = -8.6, z1 = -2.4, FD = MD + 1.5, zf = 5.4;
    const col = y => (y < 0.1 ? ANTI : y < 0.35 ? WHT : body), H = { st: [[-11, 1.9], [-10.5, 2.5], [-9.4, 3.05], [-7.6, W], [1.9, W], [3.0, W], [zf, 3.1]], bow: [13.6, 0.4, 7], lv: [-4, 0.1, 0.35, 2.4, MD, MD + 0.75, FD], col, in: IN, inY: FL, cut: (sd, z, y) => y > MD + 0.75 ? z < zf : y > MD && z < zf && ((sd > 0 && z > 1.9 && z < 3.0) || z > 1e9) };
    hull(B, H); weather(B, H, k ? 14 : 34, 0.35, MD);
    const HO = [-1.3, 1.3, 0.2, 2.8], SH = [0.75, 1.65, -7.9, -5.1];
    deck(B, H, -11, 12, FL, IN, null, 0.05); deck(B, H, -11, 13, MD, k ? DECK : WOOD, [HO, SH], 0.02); deck(B, H, zf, 13.6, FD, DECK, null, 0.02); ribs(B, H, -9, 5, FL, MD - 0.16, RUSTD);
    gangway(B, s, 1, 3.0, -1, MD, W); B.ladder(-(W + 0.28), -1.2, -4.6 - B.oy, MD + 0.76, 1, 0); B.box(-(W - 0.45), MD, -1.2, 0.3, 0.4, 0.4, WOOD); seaLadder(B, 1, -9.9, MD + 0.76, 2.85);
    for (let z = -8; z < 5; z += 2.2) for (const sd of [-1, 1]) port(B, sd * wAt(H, z, 2.5), 2.5, z, sd, 0, k && z < -2);
    // below: the engine room, the hold
    bulk(B, H, -2.2, FL, MD - 0.16, RUSTD, [[-1.7, 0.95]]); bulk(B, H, zf, FL, MD - 0.16, RUSTD, null); stairs(B, 1.2, SH[2], 0, 1, FL, MD, 0.9, STEEL); engine(B, -0.5, FL, -5.6, 1.5); bar(B, [-0.5, FL + 0.5, -7.2], [-0.5, FL + 0.4, -10.6], 0.1, STEEL, 1); B.cyl(-2.5, FL, -7.4, 0.4, 1.4, 9, RUST); B.box(-2.8, FL, -4, 0.28, 0.85, 0.7, WOOD); pipe(B, [-2.2, FL + 1.75, -9], [-2.2, FL + 1.75, -2.4], 0.07, RUST);
    dark(B, -3, 3, -9.5, -2.3, FL - 0.3, MD - 0.2, k ? 0.4 : 0.7); dark(B, -3, 3, -2, 0, FL - 0.3, MD - 0.2, 0.35); dark(B, -3, 3, 3, zf, FL - 0.3, MD - 0.2, 0.45);
    B.ladder(1.0, HO[3] - 0.2, FL, MD + 0.45, 0, 1); for (const q of [[-1.4, HO[2], -1.4, HO[3]], [1.4, HO[2], 1.4, HO[3]], [-1.45, HO[2] - 0.06, 1.45, HO[2] - 0.06], [-1.45, HO[3] + 0.06, 1.45, HO[3] + 0.06]]) B.wall(q[0], q[1], q[2], q[3], MD, 0.45, 0.1, RUST);
    if (k) { for (let i = 0; i < 6; i++) B.cyl(-2.3 + (i % 2) * 0.7, FL, -1.2 + (i >> 1) * 0.8, 0.3, 0.85, 8, i & 1 ? [96, 74, 58] : [70, 60, 52]); crate(B, 2.2, FL, 4, 2); for (let i = 0; i < 3; i++) bar(B, [2.7, FL + 0.35 + i * 0.3, -1.2], [2.7, FL + 0.35 + i * 0.3, 1.4], 0.04, STEEL); }
    else for (let i = 0; i < 8; i++) { B.box(-2.4 + (i % 2) * 0.85, FL + (i >> 2) * 0.32, -1.0 + (i % 4) * 0.95, 0.38, 0.3, 0.42, [[60, 110, 130], [176, 120, 60]][i & 1], { yaw: (i % 3) * 0.08 }); }
    // the cabin on deck, the stairs down in it; the wheelhouse above, up the stairs to port
    const hw = 2.25, hh = 2.22; B.wall(-hw, z1, hw, z1, MD, hh, 0.12, WHT, [{ at: 1.2, w: 0.9, y0: 0, y1: 2.0 }]); B.wall(-hw, z0, hw, z0, MD, hh, 0.12, WHT, null); for (const sd of [-1, 1]) { B.wall(sd * hw, z0, sd * hw, z1, MD, hh, 0.12, WHT, null); for (const z of [-7.4, -5.4, -3.6]) { port(B, sd * (hw + 0.06), MD + 1.4, z, sd, 0, k); port(B, sd * (hw - 0.06), MD + 1.4, z, -sd, 0, 0); } }
    B.bed(-1.65, MD, -7.6, Math.PI / 2); B.stove(-1.8, MD, -5.5, !!k); B.table(-0.6, MD, -4.0, 0, 0.55, 0.4); B.chair(-0.6, MD, -4.9, 0); B.shelf(1.95, MD, -3.6, -Math.PI / 2, 1.2); rail(B, [[0.68, -7.85], [0.68, -5.2]], MD, YEL);
    slab(B, -2.25, 2.4, z0 - 0.2, z1 + 0.3, BD, 0.18, DECK, []); const sr = runOf(BD - MD); stairs(B, -2.86, -3.2, 0, -1, MD, BD, 0.7, STEEL, { side: -1 }); B.box(-2.72, BD - 0.18, -3.2 - sr - 0.95, 0.5, 0.18, 0.96, DECK, { bottom: 1 });
    rail(B, [[-3.2, -3.2 - sr], [-3.2, -5.1 - sr], [-2.2, -5.1 - sr], [-2.2, z0 - 0.15], [2.35, z0 - 0.15], [2.35, z1 + 0.25]].concat(k ? [[0.55, z1 + 0.25]] : [[-2.2, z1 + 0.25], [-2.2, -3.2 - sr + 0.1]]), BD); if (k) rail(B, [[-0.55, z1 + 0.25], [-2.2, z1 + 0.25], [-2.2, -3.2 - sr + 0.1]], BD);
    const a0 = -6.4, a1 = -3.0; B.wall(-1.7, a1, 1.7, a1, BD, 2.25, 0.1, WHT, [{ at: 0.9, w: 1.3, y0: 0.95, y1: 1.85 }, { at: 2.5, w: 1.3, y0: 0.95, y1: 1.85 }]); B.wall(-1.7, a0, 1.7, a0, BD, 2.25, 0.1, WHT, [{ at: 0.85, w: 0.95, y0: 0, y1: 1.95 }]); for (const sd of [-1, 1]) B.wall(sd * 1.7, a0, sd * 1.7, a1, BD, 2.25, 0.1, WHT, [{ at: 2.0, w: 1.6, y0: 0.95, y1: 1.85 }]);
    B.box(0, BD + 2.25, (a0 + a1) / 2, 1.95, 0.12, 2.0, WHT, { bottom: 1 }); helm(B, -0.2, BD, -4.1, 0.9); B.box(1.2, BD, -6.0, 0.35, 0.9, 0.3, WOOD);
    const RT = BD + 2.37; B.box(0, RT, -5.2, 0.05, 2.6, 0.05, WHT, NS); B.box(0, RT + 1.6, -5.2, 0.7, 0.06, 0.06, WHT, NS); B.box(0, RT + 0.6, -4.2, 0.55, 0.12, 0.1, GREY, NS);
    B.cyl(0, BD, -8.0, k ? 0.68 : 0.5, k ? 3.4 : 2.0, 10, body); B.cyl(0, BD + (k ? 2.2 : 1.2), -8.0, k ? 0.7 : 0.52, 0.45, 10, k ? RED : ORG, NS); ring(B, 0, MD + 1.3, z0 - 0.08, 0, -1);
    // the bow: rail, winch, anchors; steps up to it
    B.wall(-(wAt(H, zf, MD) - 0.1), zf, wAt(H, zf, MD) - 0.1, zf, MD, FD - MD - 0.16, 0.1, body, null); stairs(B, -2.2, zf - 0.08 - runOf(FD - MD), 0, 1, MD, FD, 1.0, STEEL); railOn(B, H, 1, zf + 0.1, 12.2, FD, []); railOn(B, H, -1, zf + 0.1, 12.2, FD, []); for (const sd of [-1, 1]) { anchor(B, sd * (wAt(H, 9, 3.3) + 0.1), 3.3, 9, sd); bollard(B, sd * 1.9, FD, 7); }
    if (k) {
      // the harpoon gun on its platform, the catwalk to it from the bridge, the barrel at the masthead
      B.cyl(0, FD, 10.4, 1.15, 0.5, 10, STEEL); B.cyl(0, FD + 0.5, 10.4, 0.24, 0.7, 8, DK); B.box(0, FD + 1.2, 10.4, 0.2, 0.3, 0.34, DK); bar(B, [0, FD + 1.36, 10.1], [0, FD + 1.62, 12.0], 0.09, DK, 1); bar(B, [0, FD + 1.62, 12.0], [0, FD + 1.72, 12.8], 0.035, STEEL); bar(B, [0, FD + 1.34, 10.1], [0.35, FD + 1.1, 9.4], 0.03, DK); B.cyl(0.9, FD, 8.6, 0.5, 0.3, 9, ROPE);
      const cy = BD, cz0 = z1 + 0.3, cz1 = 7.4; for (let i = 0; i < 10; i++) { const t = (i + 0.5) / 10, z = cz0 + (cz1 - cz0) * t; B.box(0, cy - 0.1 - t * (BD - FD - 0.1), z, 0.42, 0.1, (cz1 - cz0) / 20 + 0.02, STEEL, { bottom: 1 }); } for (const sd of [-1, 1]) { bar(B, [sd * 0.45, cy + 0.95, cz0], [sd * 0.45, FD + 1.05, cz1], 0.03, YEL, 1); bar(B, [sd * 0.45, cy + 0.5, cz0], [sd * 0.45, FD + 0.6, cz1], 0.02, YEL); for (const t of [0.15, 0.5, 0.85]) B.box(sd * 0.45, cy - t * (BD - FD), cz0 + (cz1 - cz0) * t, 0.025, 1.0, 0.025, YEL, NS); }
      B.cyl(1.9, MD, 3.7, 0.16, 11, 8, WHT); B.cyl(1.9, MD + 9, 3.7, 0.55, 1.05, 9, WOOD); for (const sd of [-1, 1]) bar(B, [1.9, MD + 10.5, 3.7], [1.9 + sd * 1.2, FD, sd > 0 ? 8 : 5.6], 0.016, DK); winch(B, -0.2, MD, 4.3, 0);
      lamp(B, 0, MD, -5.5, hw, 3.1, hh); lamp(B, 0, FL, -5.6, 3.0, 3.2, MD - FL - 0.16); lamp(B, 0, BD, -4.7, 1.7, 1.7, 2.25);
    } else {
      // gallows and nets, the mast with its boom, a boat on the house
      for (const z of [-0.6, 4.4]) { for (const e of [-0.5, 0.5]) bar(B, [-2.7, MD, z + e], [-3.0, MD + 2.3, z + e * 0.3], 0.09, RUST, 1); B.box(-3.0, MD + 2.25, z, 0.12, 0.16, 0.4, RUST, NS); disc(B, -3.14, MD + 2.0, z, -1, 0, 0.2, DK); } mast(B, 0, MD, 3.9, 7.5, RUST, [[0.3, 1.0, 5.6, -3.6]]); winch(B, 0, MD, -1.4, 0); net(B, 2.1, MD, -0.6); net(B, -2.0, FD, 8.2); B.box(2.3, MD, 4.4, 0.5, 0.45, 0.5, [60, 110, 130]);
      bar(B, [2.4, MD + 0.75, -1], [2.7, MD + 0.8, -5], 0.05, ROPE);
    }
    // stones round her keel
    if (!k) for (let i = 0; i < 6; i++) B.box((i % 2 ? 1 : -1) * (3.6 + B.r()), -9, -9 + i * 1.3, 0.8 + B.r() * 0.5, 7.8 + B.r(), 0.8, [92, 88, 80], { yaw: B.r() * 3 });
  }
  // ---------------------------------------------------------------- the freighter driven up on the rocks, held by smugglers
  // +z is her bow. s.shore = the side toward the beach, where the hull is torn open. Three decks of house aft.
  // (Its three doors, and its crates, keep their order: what a save says about them still fits.)
  BUILD.freighter = function (B, s) {
    const C = CC(), Y0 = 1.5, MD = 5.6, L2 = MD + 3, L3 = MD + 6, sd = s.shore || 1, W = 6.4, FD = MD + 2.3, zf = 20.5, PNT = [96, 48, 42];
    const col = y => (y < 0.3 ? ANTI : y < 0.6 ? WHT : PNT), H = { st: [[-32, 3.6], [-31, 5.0], [-28.6, 6.0], [-25, W], [-10, W], [4, W], [8, W], [12, W], [15, W], [zf, 6.2]], bow: [33, 0.5, 9], lv: [-4, 0.3, 0.6, Y0, 4.2, MD, MD + 1.0, FD], col, in: IN, inY: Y0,
      cut: (q, z, y) => (y > MD + 1.0 && z < zf) || (y > MD && z < zf) || (q === sd && z > 8 && z < 12 && y > Y0 && y < 4.2) };
    hull(B, H); weather(B, H, 60, 0.6, MD);
    // the gash: torn plate, and rocks and wreckage piled up under it like steps out of the water
    for (let i = 0; i < 7; i++) { const z = 8.1 + i * 0.62; B.lq([sd * (W + 0.02), 4.2, z], [sd * (W + 0.02), 4.2, z + 0.6], [sd * (W + 0.5 + B.r() * 0.4), 3.5 - B.r() * 0.5, z + 0.5], [sd * (W + 0.3), 3.7, z + 0.1], i % 2 ? RUST : RUSTD, 0.9); }
    for (let i = 0; i < 5; i++) B.box(sd * (7.0 + i * 0.7), -2.5, 10 + (i % 2) * 0.4, 0.5, 2.5 + Y0 - 0.35 - i * 0.42, 1.6, i % 2 ? [92, 88, 80] : RUST, { yaw: i * 0.2 });
    // decks: the main deck with the hatch over the hold and the stairs down to the engine room
    const H1 = [-3, 3, 2, 12], H2 = [-5.5, -4.3, -17.7, -13.0], G0 = -11.5;
    deck(B, H, -32, 26, Y0, IN2, null, 0.05); deck(B, H, -32, 33, MD, DECK, [H1, H2], 0.02); deck(B, H, zf, 33, FD, DECK, null, 0.02); ribs(B, H, -28, 20, Y0, MD - 0.16, RUSTD);
    railOn(B, H, sd, -31.6, zf, MD, [[12.4, 13.5]]); railOn(B, H, -sd, -31.6, zf, MD, [[G0, G0 + 1.2], [14.3, 15.4]]); rail(B, [[-3.4, -31.85], [3.4, -31.85]], MD); seaLadder(B, sd, 12.95, MD, W); seaLadder(B, -sd, 14.85, MD, W - 0.02); gangway(B, s, -sd, G0, 1, MD, W);
    for (let z = -29; z < 20; z += 3.1) for (const q of [-1, 1]) if (!(q === sd && z > 7 && z < 13)) port(B, q * wAt(H, z, 3.6), 3.6, z, q, 0, z < -11);
    B.wall(-3.15, 2, -3.15, 12, MD, 0.75, 0.2, RUST); B.wall(3.15, 2, 3.15, 12, MD, 0.75, 0.2, RUST); B.wall(-3.2, 12.12, 3.2, 12.12, MD, 0.75, 0.2, RUST); B.wall(-3.2, 1.88, 3.2, 1.88, MD, 0.75, 0.2, RUST);
    for (const z of [6.0, 7.7, 9.4]) B.box(0, MD + 0.75, z, 3.25, 0.12, 0.82, DECK, { bottom: 1 }); B.box(-1.2, MD, 16.4, 3.0, 0.12, 0.85, DECK, { yaw: 0.3 }); B.box(-1.0, MD + 0.12, 16.6, 3.0, 0.12, 0.85, DECK, { yaw: 0.1 });
    B.ladder(-2.2, 2.25, Y0, MD + 0.76, 0, -1); stairs(B, -4.9, H2[2], 0, 1, Y0, MD, 1.0, STEEL); rail(B, [[-4.2, H2[2]], [-4.2, H2[3]]], MD, YEL); rail(B, [[-5.6, H2[2] - 0.05], [-4.2, H2[2] - 0.05]], MD, YEL);
    // the bulkheads: engine room, hold, forepeak
    bulk(B, H, -11, Y0, MD - 0.16, RUSTD, [[2.0, 1.4]]); bulk(B, H, zf, Y0, MD - 0.16, RUSTD, null);
    B.box(-3.6, Y0, 17, 1.25, 2.6, 3.05, [60, 96, 120], { yaw: 0.1 }); B.box(3.6, Y0, 14.6, 1.25, 2.6, 3.05, [150, 70, 50], { yaw: -0.12 }); B.box(-4.0, Y0, -4, 1.25, 2.6, 3.05, [80, 110, 70], { yaw: 0.2 }); B.box(3.4, Y0, -4.5, 1.25, 2.6, 3.05, [140, 126, 70], { yaw: 1.3 });
    crate(B, 0, Y0, 18.5, 3); crate(B, 4.2, Y0, 4, 2); crate(B, -4.6, Y0, 6.5, 2); for (let i = 0; i < 4; i++) B.cyl(4.6 - (i % 2) * 0.8, Y0, 0.4 + (i >> 1) * 0.8, 0.33, 0.95, 8, i & 1 ? RUST : [62, 86, 100]);
    lamp(B, 0, Y0, 6, 5.9, 16, MD - Y0 - 0.3); lamp(B, 0, Y0, -8, 5.9, 4, MD - Y0 - 0.3);
    // the engine room: the engine down the middle, the shaft, boilers, a switchboard, a workbench
    engine(B, 0.4, Y0, -21, 4.2); bar(B, [0.4, Y0 + 0.8, -25.4], [0.4, Y0 + 0.6, -30.6], 0.16, STEEL, 1); for (const z of [-24.4, -27]) { B.cyl(4.4, Y0, z, 0.95, 2.4, 11, GREY); B.cyl(4.4, Y0 + 2.4, z, 0.3, MD - Y0 - 2.5, 8, RUST, NS); } pipe(B, [4.4, Y0 + 3.2, -29], [4.4, Y0 + 3.2, -11.4], 0.11, RUST); pipe(B, [-5.0, Y0 + 3.3, -29], [-5.0, Y0 + 3.3, -18.4], 0.1, STEEL); pipe(B, [-4.6, Y0 + 3.0, -29], [-4.6, Y0 + 3.0, -18.4], 0.06, RED);
    B.box(-5.2, Y0, -23.6, 0.35, 2.0, 1.8, GREY); for (let i = 0; i < 6; i++) disc(B, -4.83, Y0 + 1.5, -25 + i * 0.55, 1, 0, 0.13, i % 3 ? WHT : [96, 168, 120], i % 3 ? 0 : 128); B.box(4.9, Y0, -16.4, 0.45, 0.95, 1.6, C.wood); B.box(4.9, Y0 + 0.95, -16, 0.13, 0.16, 0.2, RED, NS); disc(B, 5.4, Y0 + 1.7, -16.6, -1, 0, 0.2, DK);
    lamp(B, 0, Y0, -20, 5.9, 9, MD - Y0 - 0.3);
    // cargo on deck, the masts, winches, vents
    B.box(-3.4, MD, -5, 1.25, 2.6, 3.05, [70, 96, 128]); B.box(3.4, MD, -5, 1.25, 2.6, 3.05, [138, 64, 46]); B.box(3.4, MD + 2.6, -5, 1.25, 2.6, 3.05, [90, 110, 76]); for (const q of [[-3.4, 0], [3.4, 0], [3.4, 2.6]]) for (let i = -3; i <= 3; i++) for (const e of [-1, 1]) B.box(q[0] + e * 1.26, MD + q[1] + 0.12, -5 + i * 0.85, 0.02, 2.34, 0.06, [60, 60, 58], TH);
    for (const q of [[-4.5, 15.6], [-3.8, 18.6], [4.9, 19.4]]) B.cyl(q[0], MD, q[1], 0.32, 0.9, 8, [96, 74, 58]);
    mast(B, 0, MD, 14.2, 11, YEL, [[-1.1, -2.6, 7.5, -7.5], [1.1, 3.8, 6.2, -6.2]]); mast(B, 0, MD, 0.4, 9.5, YEL, [[1.1, 4.4, 5.2, -7]]); winch(B, 0, MD, -1.2, 0); vent(B, -5.4, MD, 1, 0, 1); vent(B, 5.4, MD, 1, 0, 1); for (const q of [-1, 1]) { bollard(B, q * 5.6, MD, 17); bollard(B, q * 5.6, MD, -20.5); }
    // the forecastle: steps up, the windlass, anchors, the store under it
    const fw = wAt(H, zf, MD + 1) - 0.1; B.wall(-fw, zf, fw, zf, MD, FD - MD - 0.16, 0.14, WHT, [{ at: fw - 2.4, w: 1.0, y0: 0, y1: 2.05 }]); stairs(B, 4.3, zf - 0.1 - runOf(FD - MD), 0, 1, MD, FD, 0.95, STEEL); railOn(B, H, 1, zf + 0.1, 31.4, FD, []); railOn(B, H, -1, zf + 0.1, 31.4, FD, []); rail(B, [[-fw, zf + 0.1], [3.75, zf + 0.1]], FD);
    winch(B, 0, FD, 25, 0); for (const q of [-1, 1]) { anchor(B, q * (wAt(H, 27.4, 5.4) + 0.12), 5.4, 27.4, q); bar(B, [q * 0.5, FD + 0.3, 25.4], [q * 1.4, FD + 0.1, 28], 0.05, DK); bollard(B, q * 3.2, FD, 23); } B.box(0, FD, 30.4, 0.07, 3.2, 0.07, WHT, NS); B.shelf(-2.8, MD, 23.4, Math.PI / 2, 1.6); B.cyl(2.2, MD, 23, 0.5, 0.36, 9, ROPE); B.cyl(1.6, MD, 24.4, 0.42, 0.3, 9, ROPE); dark(B, -4, 4, zf + 0.3, 28, MD - 0.2, FD - 0.1, 0.5);
    // the deckhouse aft: the mess on the main deck, the cabins above, the bridge on top
    const hx = 4.2, z0 = -30, z1 = -18, wh = 2.8;
    B.wall(-hx, z1, hx, z1, MD, wh, 0.2, WHT, [{ at: hx, w: 1.0, y0: 0, y1: 2.1 }]); B.wall(-hx, z0 + 1, -hx, z1, MD, wh, 0.2, WHT, null); B.wall(hx, z0 + 1, hx, z1, MD, wh, 0.2, WHT, null); B.wall(-hx, z0 + 1, hx, z0 + 1, MD, wh, 0.2, WHT, null);
    B.door(0, MD, z1, 1.0, 2.1, [150, 146, 134], true, 1, true);
    B.table(0, MD, -25, 0, 1.4, 0.5); for (const x of [-1, 0, 1]) { B.chair(x, MD, -25.8, 0); B.chair(x, MD, -24.2, Math.PI); }
    B.stove(-3.4, MD, -28, true); B.shelf(3.6, MD, -27, -Math.PI / 2, 1.6); B.table(2.9, MD, -20.6, 0, 0.6, 0.4); B.locker(-3.8, MD, -19, Math.PI / 2); B.locker(-3.8, MD, -19.7, Math.PI / 2);
    lamp(B, 0, MD, -24, hx, 6, wh);
    // the cabin deck: a walkway round it, two cabins; stairs up from the main deck on the starboard side
    const S2 = z1 + 1.5; slab(B, -5.9, 5.9, z0, S2, L2, 0.2, DECK, []); stairs(B, 5.35, S2 + runOf(L2 - MD), 0, -1, MD, L2, 0.95, STEEL);
    rail(B, [[-5.85, S2 - 0.05], [-5.85, z0 + 0.05], [5.85, z0 + 0.05], [5.85, S2 - 0.05]], L2); rail(B, [[-5.85, S2 - 0.05], [4.8, S2 - 0.05]], L2);
    B.wall(-hx, z1, hx, z1, L2, wh, 0.2, WHT, [{ at: 2.5, w: 1.0, y0: 1.0, y1: 1.8, pane: 1 }, { at: hx + 2.6, w: 1.0, y0: 1.0, y1: 1.8, pane: 1 }]);
    B.wall(-hx, z0 + 1, -hx, z1, L2, wh, 0.2, WHT, [{ at: 4, w: 1.0, y0: 0, y1: 2.1 }]); B.wall(hx, z0 + 1, hx, z1, L2, wh, 0.2, WHT, [{ at: 8, w: 1.0, y0: 0, y1: 2.1 }]);
    B.wall(-hx, z0 + 1, hx, z0 + 1, L2, wh, 0.2, WHT, null); B.wall(0, z0 + 1, 0, z1, L2, wh, 0.16, [150, 146, 134], [{ at: 6, w: 0.9, y0: 0, y1: 2.0 }]);
    B.door(-hx, L2, -25, 1.0, 2.1, [150, 146, 134], false, -1, true); B.door(hx, L2, -21, 1.0, 2.1, [150, 146, 134], false, 1, true);
    B.bed(-2.2, L2, -27.4, Math.PI / 2); B.desk(-2.8, L2, -21.2, Math.PI, false); B.bed(2.2, L2, -27.4, -Math.PI / 2); B.locker(3.6, L2, -20, -Math.PI / 2); B.table(1.4, L2, -23.4, 0, 0.5, 0.4); B.chair(1.4, L2, -24.4, 0);
    for (const y of [MD, L2]) for (const z of [-27.6, -26, -23, -19.4]) for (const q of [-1, 1]) if (!(y === L2 && ((q < 0 && z === -26) || (q > 0 && z === -19.4)))) port(B, q * (hx + 0.11), y + 1.6, z, q, 0, 1); ring(B, -2.6, L2 + 1.2, z0 + 0.88, 0, -1); ring(B, 3.4, L2 + 1.2, z1 + 0.12, 0, 1);
    lamp(B, -2.1, L2, -24, 2, 5.5, wh); lamp(B, 2.1, L2, -24, 2, 5.5, wh);
    // the bridge: wings out over both sides, windows all round the front; stairs up on the port side
    const W3 = [-5.65, -4.55, -22.9, -19.3]; slab(B, -7.2, 7.2, -28, -19.3, L3, 0.2, DECK, [W3]); stairs(B, -5.1, W3[3] + 0.06, 0, -1, L2, L3, 0.9, STEEL);
    rail(B, [[-5.7, -19.35], [-7.15, -19.35], [-7.15, -27.95], [7.15, -27.95], [7.15, -19.35], [4.3, -19.35]], L3); rail(B, [[-5.7, W3[2]], [-5.7, W3[3]]], L3, YEL); rail(B, [[-4.5, W3[2] + 0.8], [-4.5, W3[3]]], L3, YEL);
    B.wall(-hx, -20, hx, -20, L3, wh, 0.2, WHT, [{ at: 1.5, w: 2.2, y0: 1.0, y1: 2.1, pane: 1 }, { at: hx, w: 2.4, y0: 1.0, y1: 2.1, pane: 1 }, { at: hx * 2 - 1.5, w: 2.2, y0: 1.0, y1: 2.1, pane: 1 }]);
    B.wall(-hx, -28, -hx, -20, L3, wh, 0.2, WHT, [{ at: 2, w: 1.0, y0: 0, y1: 2.1 }]); B.wall(hx, -28, hx, -20, L3, wh, 0.2, WHT, [{ at: 2, w: 1.0, y0: 0, y1: 2.1 }]);
    B.wall(-hx, -28, hx, -28, L3, wh, 0.2, WHT, null); B.box(0, L3 + wh, -24, hx + 0.3, 0.2, 4.3, WHT, { bottom: 1 });
    helm(B, 0, L3, -21.4, 1.6); B.box(-2.6, L3, -26, 0.8, 0.9, 0.6, C.wood); B.box(-2.6, L3 + 0.9, -26, 0.7, 0.02, 0.5, [222, 214, 190], NS); B.shelf(1.2, L3, -27.7, 0, 1.6);
    lamp(B, 0, L3, -24, hx, 4, wh);
    const RT = L3 + wh + 0.2; B.cyl(0, RT, -26, 1.3, 4.2, 12, PNT); B.cyl(0, RT + 2.8, -26, 1.34, 0.8, 12, WHT, NS); B.cyl(0, RT + 4.2, -26, 0.9, 0.35, 10, DK, NS); B.box(0.4, RT, -22, 0.1, 4.6, 0.1, WHT); B.box(0.4, RT + 3.4, -22, 1.4, 0.08, 0.08, WHT, NS); B.box(0.4, RT + 2.2, -21.7, 1.0, 0.16, 0.14, GREY, NS); vent(B, -3, RT, -24, 0, 1); vent(B, 3, RT, -24, 0, 1);
    boat(B, 7.0, L2 + 0.35, -26.6, Math.PI, ORG);
    // rocks round her bow, and torn plate in the water by her stern
    for (let i = 0; i < 8; i++) B.box(-sd * (7.4 + B.r() * 4) * (i % 2 ? 1 : -1), -2, 20 + i * 2.2, 0.8 + B.r(), 1.6 + B.r() * 2, 0.8 + B.r(), [92, 88, 80], { yaw: B.r() * 3 });
    // the men and the loot
    post(s, 0, 18, MD, 0, 1); post(s, -3.4, -12, MD, -1, 0); post(s, 5.2, -24, L2, 1, 0); post(s, -6.4, -23.5, L3, -1, 0); post(s, 0.4, 7, Y0, 0, 1); post(s, 2.4, -13.4, Y0, 0, 1);
    cache(s, 1.6, 19.9, Y0 + 0.6, { kind: 'case', fl: 'mil', gun: 'kodiak12' });
    cache(s, 5.2, -13.2, Y0 + 0.6, { kind: 'locker', fl: 'sea' });
    cache(s, -2.8, -22.4, L2 + 0.6, { kind: 'cache', fl: 'sea', tale: 'Ran her up on the rocks in the storm with the steering gone. The crew went ashore in the boats. The cargo is still aboard: nobody from the island has come to claim it.' });
    cache(s, 2.4, -26.5, L3 + 0.6, { kind: 'crate', fl: 'sea' });
  };
  // how dark it is in one of the rooms listed above, 0 to 1: it deepens as you step in from the doorway (f-story.js does the rest)
  const ck0 = G.caveK;
  G.caveK = function (w, x, y, z) {
    let k = ck0(w, x, y, z); for (const r of w.dark26 || []) { const dx = x - r[0], dz = z - r[1], m = Math.min(r[2] - Math.abs(dx * r[4] + dz * r[5]), r[3] - Math.abs(-dx * r[5] + dz * r[4])); if (m > 0 && y > r[6] && y < r[7]) k = Math.max(k, r[8] * Math.min(1, 0.2 + m / 1.8)); }
    return k;
  };
  BUILD.catcher = function (B, s) {
    small(B, s, 1);
    post(s, 0, 9.0, 3.45 + 1.5, 0, 1); post(s, 0.2, -5.3, 3.45, 0, 1); post(s, 2.0, -8.1, 3.45 + 2.4, 1, -1);
    cache(s, -1.9, -3.2, 3.45 + 0.6, { kind: 'case', fl: 'sea', gun: 'lance10' });
  };
})(window.G);
