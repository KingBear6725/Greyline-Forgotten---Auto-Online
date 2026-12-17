'use strict';
// Greyline - shared constants, seeded random numbers, noise and mesh buffers.
window.G = {};
(function (G) {
  // 0.1 generated world, 0.2 tuning and controls, 0.3 roads, sites and night lights,
  // 0.4 title screen, mission planning, helicopter insertion and weapons, 0.5 militia, the target and extraction.
  G.VERSION = '0.43.2';
  // World grid: 2048 x 2048 cells of 4 m = 8192 m (Greyline's own was 1792: Haldrey and its islands need the sea room).
  G.CELL = 4; G.SIZE = 2048; G.V = G.SIZE + 1; G.WORLD = G.SIZE * G.CELL;
  G.CH = 32; G.CHM = G.CH * G.CELL; G.NCH = G.SIZE / G.CH;       // render chunks: 128 m
  G.CS = 4; G.CN = G.SIZE / G.CS; G.CM = G.CS * G.CELL;           // coarse grid: 16 m
  G.M0 = 512; G.M1 = G.WORLD - 512;                               // mission area bounds
  G.GW = G.CN;                                                     // width of the 16 m collision grid, in cells
  G.GRIDN = (G.M1 - G.M0) / 512;                                 // map squares across (512 m each), lettered from A

  G.clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  // A cone of light from (x, y, z) along (dx, dy, dz): len long, rad wide at the far end, brightest at the source (a 0-255).
  G.cone = (mb, x, y, z, dx, dy, dz, len, rad, r, g, b, a) => {
    if (!mb) return; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    let ux = -dz, uy = 0, uz = dx; const ul = Math.hypot(ux, uz); if (ul < 1e-3) { ux = 1; uz = 0; } else { ux /= ul; uz /= ul; }
    const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux, ex = x + dx * len, ey = y + dy * len, ez = z + dz * len, N = 8;
    for (let k = 0; k < N; k++) {
      const a0 = k / N * 6.2832, a1 = (k + 1) / N * 6.2832, c0 = Math.cos(a0) * rad, s0 = Math.sin(a0) * rad, c1 = Math.cos(a1) * rad, s1 = Math.sin(a1) * rad;
      mb.v(x, y, z, r, g, b, a); mb.v(ex + ux * c0 + vx * s0, ey + uy * c0 + vy * s0, ez + uz * c0 + vz * s0, r, g, b, 0); mb.v(ex + ux * c1 + vx * s1, ey + uy * c1 + vy * s1, ez + uz * c1 + vz * s1, r, g, b, 0);
    }
  };
  G.lerp = (a, b, t) => a + (b - a) * t;
  // (0.21) The ground over one 4 m square with corners a (x0 z0), b (x1 z0), c (x0 z1), d (x1 z1): two flat triangles,
  // split along whichever diagonal is the more level, so a cliff or bank running either way is drawn as a clean line,
  // not a saw-tooth. The ground mesh (chunks.js G.triSplit) uses the same split.
  G.triSplit = (a, b, c, d) => Math.abs(a - d) < Math.abs(b - c);
  G.triH = (a, b, c, d, fx, fz) => G.triSplit(a, b, c, d)
    ? (fx >= fz ? a + (b - a) * fx + (d - b) * fz : a + (c - a) * fz + (d - c) * fx)
    : (fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz));
  G.sm = (a, b, x) => { const t = (x - a) / (b - a); if (t <= 0) return 0; if (t >= 1) return 1; return t * t * (3 - 2 * t); };

  G.hashStr = function (s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  G.hashI = function (x, z, s) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(s | 0, 1013904223);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  };
  G.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // 2D simplex noise, seeded.
  const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
  const GX = [1, -1, 1, -1, 1, -1, 1, -1, 0, 0, 0, 0], GY = [1, 1, -1, -1, 0, 0, 0, 0, 1, -1, 1, -1];
  G.Noise = class {
    constructor(seed) {
      const r = G.rng(seed), p = new Uint8Array(256);
      for (let i = 0; i < 256; i++) p[i] = i;
      for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
      this.perm = new Uint8Array(512); this.pm = new Uint8Array(512);
      for (let i = 0; i < 512; i++) { this.perm[i] = p[i & 255]; this.pm[i] = this.perm[i] % 12; }
    }
    n2(x, y) {
      const perm = this.perm, pm = this.pm;
      const s = (x + y) * F2, i = Math.floor(x + s), j = Math.floor(y + s);
      const t = (i + j) * G2, x0 = x - (i - t), y0 = y - (j - t);
      const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
      const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
      const ii = i & 255, jj = j & 255;
      let n = 0, a = 0.5 - x0 * x0 - y0 * y0;
      if (a > 0) { const g = pm[ii + perm[jj]]; a *= a; n += a * a * (GX[g] * x0 + GY[g] * y0); }
      a = 0.5 - x1 * x1 - y1 * y1;
      if (a > 0) { const g = pm[ii + i1 + perm[jj + j1]]; a *= a; n += a * a * (GX[g] * x1 + GY[g] * y1); }
      a = 0.5 - x2 * x2 - y2 * y2;
      if (a > 0) { const g = pm[ii + 1 + perm[jj + 1]]; a *= a; n += a * a * (GX[g] * x2 + GY[g] * y2); }
      return 70 * n;
    }
    fbm(x, y, oct) {
      let a = 1, f = 1, s = 0, t = 0;
      for (let i = 0; i < oct; i++) { s += a * this.n2(x * f + i * 19.7, y * f - i * 7.3); t += a; a *= 0.5; f *= 2.03; }
      return s / t;
    }
    ridged(x, y, oct) {
      let a = 1, f = 1, s = 0, t = 0, w = 1;
      for (let i = 0; i < oct; i++) {
        let n = 1 - Math.abs(this.n2(x * f + i * 13.1, y * f + i * 5.9));
        n *= n; s += n * a * w; t += a; w = Math.min(1, n * 1.6); a *= 0.5; f *= 2.1;
      }
      return s / t;
    }
  };

  // A small model made of box-shaped parts in its own local space (guns, the helicopter).
  // Each frame it is written into a MeshBuf at any position and orientation.
  const FACE = [1.08, 0.6, 0.84, 0.94, 0.78, 0.9];
  // Add the methods of one class to another (a big class split over several files: each file adds its share).
  G.addMethods = function (Target, Src) {
    for (const k of Object.getOwnPropertyNames(Src.prototype)) if (k !== 'constructor') Object.defineProperty(Target.prototype, k, Object.getOwnPropertyDescriptor(Src.prototype, k));
  };
  G.Parts = class {
    constructor() { this.p = []; this.c = []; this.n = 0; }
    // Box running along the segment a -> b, hw wide (sideways) and hh tall on each side. e = glow (0..255).
    seg(ax, ay, az, bx, by, bz, hw, hh, col, e) {
      let dx = bx - ax, dy = by - ay, dz = bz - az; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      let rx, ry, rz;
      if (Math.abs(dy) > 0.97) { rx = 1; ry = 0; rz = 0; } else { rx = dz; ry = 0; rz = -dx; const rl = Math.hypot(rx, rz); rx /= rl; rz /= rl; }
      const ux = dy * rz - dz * ry, uy = dz * rx - dx * rz, uz = dx * ry - dy * rx;
      const P = [];
      for (let k = 0; k < 8; k++) {
        const s = k & 1 ? 1 : -1, t = k & 2 ? 1 : -1, e2 = k & 4, qx = e2 ? bx : ax, qy = e2 ? by : ay, qz = e2 ? bz : az;
        P.push([qx + rx * hw * s + ux * hh * t, qy + ry * hw * s + uy * hh * t, qz + rz * hw * s + uz * hh * t]);
      }
      const quad = (a, b, c, d, f) => {
        for (const i of [a, b, c, a, c, d]) { this.p.push(P[i][0], P[i][1], P[i][2]); this.c.push(Math.min(255, col[0] * FACE[f]), Math.min(255, col[1] * FACE[f]), Math.min(255, col[2] * FACE[f]), e || 0); }
      };
      quad(2, 3, 7, 6, 0); quad(0, 1, 5, 4, 1); quad(0, 2, 6, 4, 2); quad(1, 3, 7, 5, 3); quad(0, 1, 3, 2, 4); quad(4, 5, 7, 6, 5);
      this.n += 36;
    }
    box(cx, cy, cz, hx, hy, hz, col, e) { this.seg(cx, cy, cz - hz, cx, cy, cz + hz, hx, hy, col, e); }
    // The same shape in other colours: each channel times k plus add (worn paint, dust, a burnt-out shell). glow false = no glow.
    tint(k, add, glow) { const P = new G.Parts(); P.p = this.p; P.n = this.n; P.c = this.c.map((v, i) => (i & 3) === 3 ? (glow === false ? 0 : v) : Math.min(255, v * k[i & 3] + add[i & 3])); return P; }
    // Write into mb at origin o with right / up / forward unit vectors r, u, f.
    emit(mb, ox, oy, oz, r, u, f) {
      mb.grow(this.n);
      const p = this.p, c = this.c;
      for (let i = 0; i < this.n; i++) {
        const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
        mb.v(ox + r[0] * x + u[0] * y + f[0] * z, oy + r[1] * x + u[1] * y + f[1] * z, oz + r[2] * x + u[2] * y + f[2] * z, c[i * 4], c[i * 4 + 1], c[i * 4 + 2], c[i * 4 + 3]);
      }
    }
  };

  // For thermal sights: how hot the pieces from vertex i0 on are, 0 cold to 1 (kept in their alpha). With a centre and a
  // radius only what lies near it is hot, cooling toward the edge, and the rest is at k0. Skips what is already marked (man 254).
  // ---- weights, distances and speeds as the player reads them: metric, or miles, feet and pounds (a setting) ----
  const imp = () => !!G.settings && G.settings.units === 1;
  G.kg = (v, dp, bare) => { const us = imp(); return (us ? v * 2.20462 : v).toFixed(dp === undefined ? 1 : dp) + (bare ? '' : us ? ' lb' : ' kg'); };
  // A distance in meters. far: always in km or miles, with that many decimals.
  G.dist = (m, far) => {
    if (far !== undefined) return imp() ? (m / 1609.34).toFixed(far) + ' mi' : (m / 1000).toFixed(far) + ' km';
    if (!imp()) return Math.round(m) + ' m';
    const ft = m * 3.28084; return ft < 100 ? Math.round(ft) + ' ft' : ft < 1500 ? Math.round(ft / 10) * 10 + ' ft' : (m / 1609.34).toFixed(m < 1609 ? 2 : 1) + ' mi';
  };
  // Written text with metric figures in it ("up to 90 km/h", "about 35 m"), in the player's units.
  G.tx = s => !imp() || !s ? s : s.replace(/(\d+(?:\.\d+)?) (km\/h|km|kg|m)(?![\w\/])/g, (q, n, u) => u === 'km/h' ? G.speed(+n) : u === 'km' ? G.dist(n * 1000, 1) : u === 'kg' ? G.kg(+n) : G.dist(+n));
  G.speed = kmh => imp() ? Math.round(kmh / 1.60934) + ' mph' : Math.round(kmh) + ' km/h';
  G.warm = function (mb, i0, k, x, y, z, r, k0) {
    const u = mb.u, f = mb.f;
    for (let i = i0; i < mb.n; i++) {
      const a = i * 16 + 15; if (x === undefined) { u[a] = Math.min(254, k * 254); continue; }
      if (u[a] === 254) continue; const q = i * 4, d = Math.hypot(f[q] - x, f[q + 1] - y, f[q + 2] - z) / r; u[a] = Math.min(253, Math.max(k0 || 0, k * Math.min(1, 1.6 - d * 1.6)) * 253);
    }
  };

  // Growable vertex buffer: 16 bytes per vertex (xyz float32, rgba uint8).
  G.MeshBuf = class {
    constructor(cap) {
      this.cap = Math.max(64, cap | 0); this.n = 0;
      this.buf = new ArrayBuffer(this.cap * 16); this.f = new Float32Array(this.buf); this.u = new Uint8Array(this.buf);
    }
    grow(need) {
      if (this.n + need <= this.cap) return;
      let c = this.cap; while (c < this.n + need) c *= 2;
      const nb = new ArrayBuffer(c * 16), nu = new Uint8Array(nb);
      nu.set(this.u.subarray(0, this.n * 16));
      this.buf = nb; this.u = nu; this.f = new Float32Array(nb); this.cap = c;
    }
    v(x, y, z, r, g, b, a) {
      if (this.n >= this.cap) this.grow(1);
      const i = this.n++, fo = i * 4, uo = i * 16 + 12;
      this.f[fo] = x; this.f[fo + 1] = y; this.f[fo + 2] = z;
      this.u[uo] = r; this.u[uo + 1] = g; this.u[uo + 2] = b; this.u[uo + 3] = a;
    }
    copyLower(src, dy) {
      const fo = src * 4, uo = src * 16 + 12;
      this.v(this.f[fo], this.f[fo + 1] - dy, this.f[fo + 2], this.u[uo], this.u[uo + 1], this.u[uo + 2], this.u[uo + 3]);
    }
  };
})(window.G);
