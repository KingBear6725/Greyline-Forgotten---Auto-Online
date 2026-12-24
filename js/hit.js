// (0.25.2) The hit shape of a rock is the rock: the very triangles that are drawn. People, vehicles, bullets, grenades
// and the soldiers' eyes all ask here. Rocks are found by 16 m squares that take in the ones just over a chunk's edge.
(function () {
  'use strict';
  const G = window.G, CHM = G.CHM, NC = G.NCH, P = G.Chunks.prototype;
  const ROCKS = new Set(['rock', 'boulder', 'spire', 'log', 'mound'].map(n => G.MODEL_ID[n]));

  // One model variant: its triangles and each one's bounds.
  function shape(t) {
    if (t.hit) return t.hit;
    const p = t.p, n = p.length / 9, b = new Float32Array(n * 6); let R = 0, lo = 1e9, hi = -1e9;
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      const a = p[i * 9 + k], c = p[i * 9 + 3 + k], d = p[i * 9 + 6 + k]; b[i * 6 + k] = Math.min(a, c, d); b[i * 6 + 3 + k] = Math.max(a, c, d);
    }
    for (let i = 0; i < p.length; i += 3) { R = Math.max(R, Math.hypot(p[i], p[i + 2])); lo = Math.min(lo, p[i + 1]); hi = Math.max(hi, p[i + 1]); }
    return t.hit = { p, n, b, R, lo, hi };
  }
  // The height of triangle i straight above or below (x, z), or -1e9 when it is not there.
  function heightOn(H, i, x, z) {
    const b = H.b, q = i * 6; if (x < b[q] || x > b[q + 3] || z < b[q + 2] || z > b[q + 5]) return -1e9;
    const p = H.p, o = i * 9, ax = p[o], az = p[o + 2], ux = p[o + 3] - ax, uz = p[o + 5] - az, vx = p[o + 6] - ax, vz = p[o + 8] - az, D = ux * vz - uz * vx;
    if (Math.abs(D) < 1e-9) return -1e9;
    const wx = x - ax, wz = z - az, s = (wx * vz - wz * vx) / D, t = (ux * wz - uz * wx) / D; if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) return -1e9;
    return p[o + 1] + s * (p[o + 4] - p[o + 1]) + t * (p[o + 7] - p[o + 1]);
  }
  // The part of triangle i between two heights, seen from above, into Q as x, z pairs. Returns how many corners.
  const Q = new Float64Array(24), T = new Float64Array(24);
  function slab(H, i, lo, hi) {
    const p = H.p, o = i * 9; let n = 3; for (let k = 0; k < 9; k++) Q[k] = p[o + k];
    if (H.b[i * 6 + 1] < lo) n = clip(n, lo, 1); if (n && H.b[i * 6 + 4] > hi) n = clip(n, hi, -1);
    return n;
  }
  function clip(n, y, sg) {
    let m = 0;
    for (let k = 0; k < n; k++) {
      const a = k * 3, b = ((k + 1) % n) * 3, da = (Q[a + 1] - y) * sg, db = (Q[b + 1] - y) * sg;
      if (da >= 0) { T[m++] = Q[a]; T[m++] = Q[a + 1]; T[m++] = Q[a + 2]; }
      if ((da >= 0) !== (db >= 0)) { const f = da / (da - db); T[m++] = Q[a] + (Q[b] - Q[a]) * f; T[m++] = y; T[m++] = Q[a + 2] + (Q[b + 2] - Q[a + 2]) * f; }
    }
    for (let k = 0; k < m; k++) Q[k] = T[k]; return m / 3;
  }
  // The nearest point of that part to (x, z), in NP; the distance, or 0 when (x, z) is over it.
  const NP = [0, 0];
  function near(n, x, z) {
    let best = 1e18, pos = 0, neg = 0;
    for (let k = 0; k < n; k++) {
      const a = k * 3, b = ((k + 1) % n) * 3, ax = Q[a], az = Q[a + 2], ex = Q[b] - ax, ez = Q[b + 2] - az, wx = x - ax, wz = z - az, cr = ex * wz - ez * wx, L = ex * ex + ez * ez;
      if (cr > 0) pos++; else if (cr < 0) neg++;
      const t = L > 1e-12 ? Math.max(0, Math.min(1, (wx * ex + wz * ez) / L)) : 0, qx = ax + ex * t, qz = az + ez * t, d = (x - qx) * (x - qx) + (z - qz) * (z - qz);
      if (d < best) { best = d; NP[0] = qx; NP[1] = qz; }
    }
    return n > 2 && (!pos || !neg) && pos + neg ? 0 : Math.sqrt(best);
  }
  const inside = (H, x, y, z) => { let c = 0; for (let i = 0; i < H.n; i++) if (heightOn(H, i, x, z) > y) c++; return c & 1; };

  // The rocks and tree trunks round a 16 m square, those just over a chunk's edge included, whether or not it is on show.
  const into = (M, x, z, e, add) => { for (let j = Math.floor((z - e) / 16); j <= Math.floor((z + e) / 16); j++) for (let i = Math.floor((x - e) / 16); i <= Math.floor((x + e) / 16); i++) { const k = j * 4096 + i, L = M.get(k); if (L) L.push(...add); else M.set(k, add.slice()); } };
  P._near = function (x, z) {
    const gx = Math.floor(x / 16), gz = Math.floor(z / 16), key = gz * 4096 + gx, S = this._sq || (this._sq = { done: new Map(), reg: new Set(), rocks: new Map(), trunks: new Map(), veg: new Map() });
    let a = S.done.get(key); if (a) return a;
    for (const q of [[-8, -8], [24, -8], [-8, 24], [24, 24]]) {
      const cx = Math.floor((gx * 16 + q[0]) / CHM), cz = Math.floor((gz * 16 + q[1]) / CHM), k = cz * NC + cx; if (cx < 0 || cz < 0 || cx >= NC || cz >= NC || S.reg.has(k)) continue;
      S.reg.add(k); const ch = this.map.get(k) || { cx, cz }, p = this.genProps(ch), T = ch.col;
      for (let o = 0; o < p.length; o += 9) {
        if (!ROCKS.has(p[o])) continue;
        const set = G.MODELS[p[o]].v, H = shape(set[((p[o + 5] * 1000) | 0) % set.length]), s = p[o + 4], y = p[o + 2], r = H.R * s;
        into(S.rocks, p[o + 1], p[o + 3], r + 3, [{ x: p[o + 1], y, z: p[o + 3], s, c: Math.cos(p[o + 5]), n: Math.sin(p[o + 5]), r, lo: y + H.lo * s, hi: y + H.hi * s, H }]);
      }
      for (let o = 0; o < T.length; o += 4) if (T[o + 3] > 1e8) into(S.trunks, T[o], T[o + 1], T[o + 2] + 3, [T[o], T[o + 1], T[o + 2], T[o + 3]]);
    }
    a = { rocks: S.rocks.get(key) || null, trunks: S.trunks.get(key) || null }; S.done.set(key, a); return a;
  };
  P.rocksAt = function (x, z) { return this._near(x, z).rocks; };
  P.trunksAt = function (x, z) { return this._near(x, z).trunks; };           // [x, z, radius, 1e9] each

  // Push an upright body (radius r, from y0 up to y1) out of any rock. Returns { x, z, hit }.
  const out = { x: 0, z: 0, hit: false };
  P.rockPush = function (x, z, r, y0, y1) {
    out.x = x; out.z = z; out.hit = false; const A = this.rocksAt(x, z); if (!A) return out;
    // (twice over, so that being pushed off one rock does not leave you in the one beside it)
    for (let q = 0; q < (out.hit ? 2 * A.length : A.length); q++) {
      const K = A[q % A.length];
      if (y1 <= K.lo || y0 >= K.hi) continue; const dx = out.x - K.x, dz = out.z - K.z, rr = r + K.r; if (dx * dx + dz * dz >= rr * rr) continue;
      const H = K.H, s = K.s, lo = (y0 - K.y) / s, hi = (y1 - K.y) / s, R = r / s, b = H.b, px = (dx * K.c + dz * K.n) / s, pz = (dz * K.c - dx * K.n) / s; let x1 = px, z1 = pz, deep = false;
      for (let pass = 0; pass < 3 && !deep; pass++) {
        let moved = false;
        for (let i = 0, q = 0; i < H.n; i++, q += 6) {
          if (b[q + 4] <= lo || b[q + 1] >= hi || x1 + R <= b[q] || x1 - R >= b[q + 3] || z1 + R <= b[q + 2] || z1 - R >= b[q + 5]) continue;
          const n = slab(H, i, lo, hi); if (!n) continue; const d = near(n, x1, z1); if (d >= R - 1e-6) continue;
          if (d < 1e-6) { deep = true; break; }
          const k = R / d; x1 = NP[0] + (x1 - NP[0]) * k; z1 = NP[1] + (z1 - NP[1]) * k; moved = true;
        }
        if (!moved) break;
      }
      if (deep || inside(H, x1, (Math.max(lo, H.lo) + Math.min(hi, H.hi)) / 2, z1)) {
        // the middle of the body is in the rock (dropped there, or very fast): out by the shortest way
        let best = 1e9, bx = 0, bz = 0;
        for (let a = 0; a < 16; a++) {
          const ux = Math.cos(a * 0.3927), uz = Math.sin(a * 0.3927); let far = -1e9;
          for (let i = 0; i < H.n; i++) { if (b[i * 6 + 4] <= lo || b[i * 6 + 1] >= hi) continue; const n = slab(H, i, lo, hi); for (let k = 0; k < n; k++) far = Math.max(far, Q[k * 3] * ux + Q[k * 3 + 2] * uz); }
          const d = far + R - (px * ux + pz * uz); if (d < best) { best = d; bx = ux; bz = uz; }
        }
        if (best < 1e8 && best > 0) { x1 = px + bx * best; z1 = pz + bz * best; }
      }
      if (x1 !== px || z1 !== pz) { out.x = K.x + (x1 * K.c - z1 * K.n) * s; out.z = K.z + (x1 * K.n + z1 * K.c) * s; out.hit = true; }
    }
    return out;
  };
  const hs = [];
  // The top of the rock under a point, no higher than y; -1e9 when there is none.
  P.rockFloor = function (x, z, y) {
    const A = this.rocksAt(x, z); let f = -1e9; if (!A) return f;
    for (const K of A) {
      if (K.hi <= f || K.lo > y) continue; const dx = x - K.x, dz = z - K.z; if (dx * dx + dz * dz > K.r * K.r) continue;
      const H = K.H, px = (dx * K.c + dz * K.n) / K.s, pz = (dz * K.c - dx * K.n) / K.s;
      // every face over or under the point; one with an even number above it is the top of something, not the underside
      let n = 0; for (let i = 0; i < H.n; i++) { const h = heightOn(H, i, px, pz); if (h < -1e8) continue; let j = n; while (j > 0 && hs[j - 1] < h) j--; if (Math.abs((hs[j - 1] || 1e9) - h) < 1e-5 || (j < n && Math.abs(hs[j] - h) < 1e-5)) continue; for (let k = n++; k > j; k--) hs[k] = hs[k - 1]; hs[j] = h; }
      for (let j = 0; j < n; j += 2) { const h = K.y + hs[j] * K.s; if (h <= y) { if (h > f) f = h; break; } }
    }
    return f;
  };
  // How far along the line from a to b the first rock is hit: 0 to 1, or 2 when nothing is.
  P.rockRay = function (ax, ay, az, bx, by, bz) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 8)), seen = n > 1 ? new Set() : null; let best = 2, last;
    for (let j = 0; j <= n; j++) {
      const f = j / n, A = this.rocksAt(ax + (bx - ax) * f, az + (bz - az) * f); if (!A || A === last) continue; last = A;
      for (const K of A) {
        if (seen) { if (seen.has(K)) continue; seen.add(K); }
        if (Math.min(ay, by) > K.hi || Math.max(ay, by) < K.lo) continue;
        const ox = ax - K.x, oz = az - K.z, ex = bx - ax, ez = bz - az, u = L > 1e-6 ? Math.max(0, Math.min(1, -(ox * ex + oz * ez) / (L * L))) : 0, qx = ox + ex * u, qz = oz + ez * u; if (qx * qx + qz * qz > K.r * K.r) continue;
        const s = K.s, H = K.H, p = H.p, Ox = (ox * K.c + oz * K.n) / s, Oy = (ay - K.y) / s, Oz = (oz * K.c - ox * K.n) / s, Dx = (ex * K.c + ez * K.n) / s, Dy = (by - ay) / s, Dz = (ez * K.c - ex * K.n) / s;
        for (let o = 0; o < p.length; o += 9) {
          const e1x = p[o + 3] - p[o], e1y = p[o + 4] - p[o + 1], e1z = p[o + 5] - p[o + 2], e2x = p[o + 6] - p[o], e2y = p[o + 7] - p[o + 1], e2z = p[o + 8] - p[o + 2];
          const hx = Dy * e2z - Dz * e2y, hy = Dz * e2x - Dx * e2z, hz = Dx * e2y - Dy * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (Math.abs(det) < 1e-12) continue;
          const sx = Ox - p[o], sy = Oy - p[o + 1], sz = Oz - p[o + 2], uu = (sx * hx + sy * hy + sz * hz) / det; if (uu < 0 || uu > 1) continue;
          const kx = sy * e1z - sz * e1y, ky = sz * e1x - sx * e1z, kz = sx * e1y - sy * e1x, v = (Dx * kx + Dy * ky + Dz * kz) / det; if (v < 0 || uu + v > 1) continue;
          const t = (e2x * kx + e2y * ky + e2z * kz) / det; if (t >= 0 && t <= 1 && t < best) best = t;
        }
      }
    }
    return best;
  };
  // A raid changes the land: everything is looked up afresh.
  const dispose0 = P.disposeAll; P.disposeAll = function () { this._sq = null; return dispose0.call(this); };

  // Make the late solids of the world (Builder._stout, roofs, the full round of a tank) count, or not. keep = things and
  // people already put down, as { x, y, z }: whatever would close over one of them, or a doorway, stays as it was.
  G.harden = function (w, on, keep) {
    const S = w.solids, g = w.solidGrid, fl = w.sflag, GW = G.GW;
    const cells = (o, f) => { const c = Math.abs(S[o + 4]), s = Math.abs(S[o + 5]), ex = S[o + 2] * c + S[o + 3] * s + 2.2, ez = S[o + 2] * s + S[o + 3] * c + 2.2; for (let z = Math.max(0, ((S[o + 1] - ez) / 16) | 0); z <= Math.min(GW - 1, ((S[o + 1] + ez) / 16) | 0); z++) for (let x = Math.max(0, ((S[o] - ex) / 16) | 0); x <= Math.min(GW - 1, ((S[o] + ex) / 16) | 0); x++) f(z * GW + x); };
    if (!!w.hard === !!on) return; w.hard = !!on;
    if (!on) { for (const o of w._round) S[o + 2] = S[o + 3] /= 0.6; for (const o of w._soft) if (fl[o >> 3] & 64) { fl[o >> 3] &= ~64; cells(o, k => { const a = g.get(k), i = a ? a.indexOf(o) : -1; if (i >= 0) a.splice(i, 1); }); } return; }
    const pts = new Map(), put = (x, y, z) => { const k = ((z / 16) | 0) * GW + ((x / 16) | 0), a = pts.get(k); if (a) a.push(x, y, z); else pts.set(k, [x, y, z]); };
    for (const q of keep || []) put(q.x, q.y, q.z);
    for (const d of w.doors) for (const out of [-0.8, -0.4, 0, 0.4, 0.8]) for (const u of [-0.2, 0, 0.2]) { const lx = d.alongX ? u : out, lz = d.alongX ? out : u, c = Math.cos(d.f[3]), s = Math.sin(d.f[3]); put(d.x + lx * c - lz * s, d.y, d.z + lx * s + lz * c); }
    for (const o of w._soft) {
      let shut = false; const c = S[o + 4], s = S[o + 5];
      cells(o, k => { const a = pts.get(k); if (a && !shut) for (let i = 0; i < a.length; i += 3) { if (S[o + 7] < a[i + 1] + 0.3 || S[o + 6] > a[i + 1] + 1.6) continue; const dx = a[i] - S[o], dz = a[i + 2] - S[o + 1]; if (Math.abs(dx * c + dz * s) < S[o + 2] + 0.25 && Math.abs(-dx * s + dz * c) < S[o + 3] + 0.25) { shut = true; break; } } });
      if (shut) continue; fl[o >> 3] |= 64; cells(o, k => { const a = g.get(k); if (a) a.push(o); else g.set(k, [o]); });
    }
    for (const o of w._round) S[o + 2] = S[o + 3] *= 0.6;
  };
})();
