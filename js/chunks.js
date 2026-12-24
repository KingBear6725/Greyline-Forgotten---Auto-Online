'use strict';
// Greyline - turns the generated world into meshes, 128 m chunk by chunk, as the player moves.
(function (G) {
  const { sm, lerp } = G;
  const V = G.V, CH = G.CH, CHM = G.CHM, CELL = G.CELL, NC = G.NCH;
  const ONE = [1, 1, 1], PER = 9;
  // (0.26) the oil rigs (s.far) are drawn out to this far on every setting; the camera sees that far only while one is in reach
  const FAR = 1500;
  G.farSee = (w, p, v) => { let m = v; for (const s of w.sites) if (s.far) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < FAR) m = Math.max(m, d + 90); } return m; };

  G.QUALITY = {
    low: { name: 'Low', view: 550, lod0: 180, lod1: 360, nearR: 130, grassR: 45, grassMul: 0.5 },
    med: { name: 'Medium', view: 950, lod0: 260, lod1: 560, nearR: 200, grassR: 85, grassMul: 1.25 },
    high: { name: 'High', view: 1700, lod0: 380, lod1: 820, nearR: 300, grassR: 120, grassMul: 1.7 },
    ultra: { name: 'Ultra', view: 2500, lod0: 560, lod1: 1200, nearR: 420, grassR: 160, grassMul: 2.1 }
  };

  function appendTpl(mb, t, x, y, z, s, rot, tr, tg, tb) {
    mb.grow(t.n);
    const f = mb.f, u = mb.u, p = t.p, c = t.c, cs = Math.cos(rot) * s, sn = Math.sin(rot) * s;
    let o = mb.n;
    for (let i = 0; i < t.n; i++, o++) {
      const px = p[i * 3], py = p[i * 3 + 1], pz = p[i * 3 + 2], fo = o * 4, uo = o * 16 + 12, ci = i * 4;
      f[fo] = x + px * cs - pz * sn; f[fo + 1] = y + py * s; f[fo + 2] = z + px * sn + pz * cs;
      const r = c[ci] * tr, g = c[ci + 1] * tg, b = c[ci + 2] * tb;
      u[uo] = r > 255 ? 255 : r; u[uo + 1] = g > 255 ? 255 : g; u[uo + 2] = b > 255 ? 255 : b; u[uo + 3] = c[ci + 3];
    }
    mb.n = o;
  }

  // (0.20) The way a river runs at a water point, for the water colours: the slope of the surface averaged over the
  // points round it (so it turns smoothly, never square by square), as out[0], out[1] = 128 + 127 x the downhill
  // direction x sqrt(slope / 0.25). Still water gives 128, 128.
  function flowAt(W, ix, iz, s, out) {
    let gx = 0, gz = 0, m = 0;
    for (let oz = -s; oz <= s; oz += s) for (let ox = -s; ox <= s; ox += s) {
      const x = ix + ox, z = iz + oz; if (x < s || z < s || x >= V - s || z >= V - s) continue;
      const k = z * V + x, a = W[k]; if (a < -1000) continue;
      const l = W[k - s], r = W[k + s], u = W[k - s * V], d = W[k + s * V];
      if (l > -1000 && r > -1000) gx += (r - l) / 2; else if (r > -1000) gx += r - a; else if (l > -1000) gx += a - l;
      if (u > -1000 && d > -1000) gz += (d - u) / 2; else if (d > -1000) gz += d - a; else if (u > -1000) gz += a - u;
      m++;
    }
    out[0] = out[1] = 128; if (!m) return;
    gx /= m * s * CELL; gz /= m * s * CELL;
    const sl = Math.hypot(gx, gz); if (sl < 1e-4) return;
    const k = 127 * Math.sqrt(Math.min(1, sl / 0.25)) / sl;
    out[0] = 128 - gx * k; out[1] = 128 - gz * k;
  }

  G.Chunks = class {
    constructor(world, R, quality) {
      this.world = world; this.R = R; this.map = new Map(); this.frame = 0; this.jobs = []; world.veg = this;
      this.stats = { chunks: 0, drawn: 0, tris: 0 };
      this.setQuality(quality);
    }
    setQuality(q) {
      this.q = G.QUALITY[q];
      for (const ch of this.map.values()) { this._free(ch, 'g'); }
    }
    _free(ch, key) { if (ch[key] && ch[key] !== 1) this.R.free(ch[key]); ch[key] = null; }
    _freeAll(ch) {
      for (let l = 0; l < 3; l++) {
        if (ch.t[l]) { this.R.free(ch.t[l]); ch.t[l] = null; }
        if (ch.w[l] && ch.w[l] !== 1) this.R.free(ch.w[l]); ch.w[l] = null;
      }
      this._free(ch, 'pn'); this._free(ch, 'ps'); this._free(ch, 'pf'); this._free(ch, 'g');
    }
    disposeAll() {
      for (const ch of this.map.values()) this._freeAll(ch); this.map.clear();
      for (const s of this.world.sites) if (s.mesh) { this.R.free(s.mesh); s.mesh = null; }
    }

    // Decide what is needed around the camera and build as much as fits in the time budget.
    update(camX, camZ, budgetMs) {
      const q = this.q, frame = ++this.frame, jobs = this.jobs; jobs.length = 0;
      const r = Math.ceil((q.view + CHM) / CHM), ccx = Math.floor(camX / CHM), ccz = Math.floor(camZ / CHM);
      for (let cz = ccz - r; cz <= ccz + r; cz++) {
        if (cz < 0 || cz >= NC) continue;
        for (let cx = ccx - r; cx <= ccx + r; cx++) {
          if (cx < 0 || cx >= NC) continue;
          const dx = Math.max(Math.abs(camX - (cx + 0.5) * CHM) - CHM / 2, 0), dz = Math.max(Math.abs(camZ - (cz + 0.5) * CHM) - CHM / 2, 0);
          const d = Math.sqrt(dx * dx + dz * dz);
          if (d > q.view) continue;
          if (this.only && ((cx + 1) * CHM < this.only[0] || (cz + 1) * CHM < this.only[1] || cx * CHM > this.only[2] || cz * CHM > this.only[3])) continue;          // (a raid: Haldrey is out of sight)
          const key = cz * NC + cx;
          let ch = this.map.get(key);
          if (!ch) {
            ch = { cx, cz, key, t: [null, null, null], w: [null, null, null], pn: null, ps: null, pf: null, g: null, props: null, col: null, shade: null, d: 0, lod: 0, seen: 0 };
            this.map.set(key, ch);
          }
          ch.d = d; ch.seen = frame;
          const lod = d < q.lod0 ? 0 : d < q.lod1 ? 1 : 2; ch.lod = lod;
          if (!ch.t[lod]) jobs.push({ p: d, ch, k: 0 });
          else for (let l = 0; l < 3; l++) if (l !== lod && ch.t[l]) { this.R.free(ch.t[l]); ch.t[l] = null; if (ch.w[l] && ch.w[l] !== 1) this.R.free(ch.w[l]); ch.w[l] = null; }
          if (!ch.pf) jobs.push({ p: d + 60, ch, k: 1 });
          if (d < q.nearR) { if (!ch.pn) jobs.push({ p: d + 10, ch, k: 2 }); } else if (ch.pn && d > q.nearR + 90) { this._free(ch, 'pn'); this._free(ch, 'ps'); }
          if (d < q.grassR) { if (!ch.g) jobs.push({ p: d * 0.5 + 5, ch, k: 3 }); } else if (ch.g && d > q.grassR + 50) this._free(ch, 'g');
        }
      }
      for (const [key, ch] of this.map) if (ch.seen !== frame) { this._freeAll(ch); this.map.delete(key); }
      if (jobs.length) {
        jobs.sort((a, b) => a.p - b.p);
        const t0 = performance.now(); let i = 0;
        for (; i < jobs.length; i++) {
          const j = jobs[i];
          if (j.k === 0) this.buildTerrain(j.ch, j.ch.lod); else if (j.k === 1) this.buildProps(j.ch, true);
          else if (j.k === 2) this.buildProps(j.ch, false); else this.buildGrass(j.ch);
          if (performance.now() - t0 > budgetMs) { i++; break; }
        }
        this.stats.chunks = this.map.size;
        return jobs.length - i;
      }
      this.stats.chunks = this.map.size;
      return 0;
    }

    buildTerrain(ch, lod) {
      const w = this.world, s = 1 << lod, n = CH / s, n1 = n + 1, x0 = ch.cx * CH, z0 = ch.cz * CH, col = [0, 0, 0];
      const mb = new G.MeshBuf(n1 * n1 + n1 * 4);
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const ix = x0 + i * s, iz = z0 + j * s;
        w.groundColor(ix, iz, col);
        mb.v(ix * CELL, lod ? w.lodH(ix, iz, s) : w.H[iz * V + ix], iz * CELL, col[0], col[1], col[2], 0);
      }
      // Skirts hide the seams between chunks of different detail.
      const sk = 5 + 5 * s, base = n1 * n1;
      for (let i = 0; i <= n; i++) mb.copyLower(i, sk);
      for (let i = 0; i <= n; i++) mb.copyLower(n * n1 + i, sk);
      for (let j = 0; j <= n; j++) mb.copyLower(j * n1, sk);
      for (let j = 0; j <= n; j++) mb.copyLower(j * n1 + n, sk);
      const idx = new Uint16Array(n * n * 6 + n * 24); let o = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const a = j * n1 + i, b = a + 1, c = a + n1, d = c + 1, F = mb.f;
        if (G.triSplit(F[a * 4 + 1], F[b * 4 + 1], F[c * 4 + 1], F[d * 4 + 1])) { idx[o++] = a; idx[o++] = c; idx[o++] = d; idx[o++] = a; idx[o++] = d; idx[o++] = b; }
        else { idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = d; }
      }
      const edge = (e0, e1, s0, s1) => { idx[o++] = e0; idx[o++] = e1; idx[o++] = s0; idx[o++] = e1; idx[o++] = s1; idx[o++] = s0; };
      for (let i = 0; i < n; i++) {
        edge(i, i + 1, base + i, base + i + 1);
        edge(n * n1 + i, n * n1 + i + 1, base + n1 + i, base + n1 + i + 1);
        edge(i * n1, (i + 1) * n1, base + 2 * n1 + i, base + 2 * n1 + i + 1);
        edge(i * n1 + n, (i + 1) * n1 + n, base + 3 * n1 + i, base + 3 * n1 + i + 1);
      }
      ch.t[lod] = this.R.mesh(mb, idx);
      ch.w[lod] = this.buildWater(ch, lod);
    }

    // How far each water point is from dry land, in half cells (0 on the shore, up to 60 = 30 cells out): surf rolls in
    // over the last stretch of it and breaks white on the shore. Worked out once, the first time water is built.
    shoreDist() {
      const w = this.world; if (w._shore) return w._shore;
      const wet = w.wet, D = w._shore = new Uint8Array(V * V), M = 60;
      for (let i = 0; i < V * V; i++) D[i] = wet[i] ? M : 0;
      for (let z = 1; z < V; z++) for (let x = 1; x < V - 1; x++) { const k = z * V + x; if (!D[k]) continue; D[k] = Math.min(D[k], D[k - 1] + 2, D[k - V] + 2, D[k - V - 1] + 3, D[k - V + 1] + 3); }
      for (let z = V - 2; z >= 0; z--) for (let x = V - 2; x > 0; x--) { const k = z * V + x; if (!D[k]) continue; D[k] = Math.min(D[k], D[k + 1] + 2, D[k + V] + 2, D[k + V + 1] + 3, D[k + V - 1] + 3); }
      return D;
    }

    buildWater(ch, lod) {
      const fl = [128, 128];
      const w = this.world, s = 1 << lod, n = CH / s, x0 = ch.cx * CH, z0 = ch.cz * CH, W = w.W, H = w.H, wet = w.wet, wt = [0, 0, 0];
      const ji = w.chain.indexOf('jungle') >= 0 ? w.chain.indexOf('jungle') : w.chain.indexOf('swamp');
      let mb = null;
      const cx4 = [0, 0, 0, 0], cy4 = [0, 0, 0, 0], cz4 = [0, 0, 0, 0], cd4 = [0, 0, 0, 0];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const ix0 = x0 + i * s, iz0 = z0 + j * s;
        let any = false, minW = 1e4;
        for (let dz = 0; dz <= s; dz++) for (let dx = 0; dx <= s; dx++) {
          const k = (iz0 + dz) * V + ix0 + dx;
          if (wet[k]) any = true; if (W[k] > -1000 && W[k] < minW) minW = W[k];
        }
        if (!any) continue;
        if (!mb) mb = new G.MeshBuf(256);
        let murk = 0;
        if (ji >= 0) { w.weightsAt((ix0 + s * 0.5) * CELL, (iz0 + s * 0.5) * CELL, wt); murk = wt[ji]; }
        for (let q = 0; q < 4; q++) {
          const ix = ix0 + (q & 1) * s, iz = iz0 + (q >> 1) * s, k = iz * V + ix;
          // a dry corner lies flat at the water's level, under a bank that rises above it (so the water meets the bank
          // where they cross, a natural shore), and just under the ground where the ground is lower (no sheet hangs over a drop)
          const gh = lod ? w.lodH(ix, iz, s) : H[k], wl = W[k] > -1000 ? W[k] : Math.min(minW, gh - 0.3);
          cx4[q] = ix * CELL; cy4[q] = wl; cz4[q] = iz * CELL; cd4[q] = wl - gh;
        }
        // The colours carry what the water shader needs (render.js, VS_WATER): depth, and whether this is the sea. The sea
        // has murk in g and the distance from the shore in a. (0.20) A river or lake has its flow in g and a, smooth from
        // corner to corner (the way downhill and how steep, render.js flowAt), and murk in b: 0-15, or 25-40 for a
        // square at the edge (part dry), which never shows a fall or rapids, however steeply its dry corner dips.
        const sea = Math.abs(cy4[0]) < 0.05 && Math.abs(cy4[3]) < 0.05 ? 255 : 0, SD = this.shoreDist();
        const edge = W[iz0 * V + ix0] < -1000 || W[iz0 * V + ix0 + s] < -1000 || W[(iz0 + s) * V + ix0] < -1000 || W[(iz0 + s) * V + ix0 + s] < -1000;
        const put = q => {
          const dp = Math.max(0, cd4[q]), ix = ix0 + (q & 1) * s, iz = iz0 + (q >> 1) * s, k = iz * V + ix;
          if (sea) { mb.v(cx4[q], cy4[q], cz4[q], Math.sqrt(Math.min(1, dp / 40)) * 255, murk * 255, sea, SD[k] * 4.25); return; }
          flowAt(W, ix, iz, s, fl);
          mb.v(cx4[q], cy4[q], cz4[q], Math.sqrt(Math.min(1, dp / 40)) * 255, fl[0], (edge ? 25 : 0) + murk * 15, fl[1]);
        };
        put(0); put(2); put(1); put(1); put(2); put(3);
      }
      // (0.19) Each fall in this chunk: a sheet of white water over the lip, bowing out as it drops (b = 100 tells the
      // shader), and a ring of foam where it lands in the pool (b = 60, alpha fading out from the middle).
      for (const f of w.falls || []) {
        if (f.x < x0 * CELL || f.x >= (x0 + CH) * CELL || f.z < z0 * CELL || f.z >= (z0 + CH) * CELL) continue;
        if (!mb) mb = new G.MeshBuf(256);
        const dx = Math.sin(f.dir), dz = -Math.cos(f.dir), px = Math.cos(f.dir), pz = Math.sin(f.dir), hw = f.w / 2 + 1, NR = 5, NC = 8;
        const at = (t, u) => { const al = -0.6 + 2.6 * t * t, ac = (u * 2 - 1) * hw * (1 + t * 0.12); return [f.x + dx * al + px * ac, f.top + 0.05 - (f.top - f.bottom + 0.25) * t, f.z + dz * al + pz * ac]; };
        for (let a = 0; a < NR; a++) for (let b = 0; b < NC; b++) {
          const P = [at(a / NR, b / NC), at(a / NR, (b + 1) / NC), at((a + 1) / NR, b / NC), at((a + 1) / NR, (b + 1) / NC)];
          for (const q of [0, 2, 1, 1, 2, 3]) mb.v(P[q][0], P[q][1], P[q][2], 70, 0, 100, 255);
        }
        const cx = f.x + dx * 3, cz = f.z + dz * 3, R = f.w * 0.6 + 2, y = f.bottom + 0.06;
        for (let k = 0; k < 14; k++) {
          const a0 = k / 14 * 6.2832, a1 = (k + 1) / 14 * 6.2832;
          mb.v(cx, y, cz, 40, 0, 60, 255); mb.v(cx + Math.cos(a0) * R, y, cz + Math.sin(a0) * R, 40, 0, 60, 0); mb.v(cx + Math.cos(a1) * R, y, cz + Math.sin(a1) * R, 40, 0, 60, 0);
        }
      }
      return mb ? this.R.mesh(mb, null) : 1;
    }

    // Deterministic list of plants and rocks in a chunk: [model, x, y, z, scale, rot, tintR, tintG, tintB] each.
    // Also fills ch.col, the solid things: [x, z, radius, top height or 1e9 for a tree] each. (A rock is only roughly there,
    // as something to take cover behind: its real shape is in hit.js.)
    genProps(ch) {
      if (ch.props) return ch.props;
      const w = this.world, r = G.rng(G.hashI(ch.cx, ch.cz, w.seed + 7)), B = w.biomes, wt = [0, 0, 0], out = [], col = [], bush = [];
      const N = Math.round(CHM * CHM / 1000 * w.vegMax), Nc = w.N.c;
      for (let k = 0; k < N; k++) {
        const x = (ch.cx + r()) * CHM, z = (ch.cz + r()) * CHM, pb = r(), pe = r() * w.vegMax, rs = r(), rr = r(), rt = r();
        w.weightsAt(x, z, wt);
        let bi = pb < wt[0] ? 0 : pb < wt[0] + wt[1] ? 1 : 2; if (bi >= w.nb) bi = w.nb - 1;
        const bio = B[bi], veg = bio.veg; let acc = 0, e = null, m = -1, open = -1;
        for (let q = 0; q < veg.length; q++) {
          const v = veg[q]; let d = v.d;
          if (v.cl) d *= sm(v.cl[1], v.cl[2], Nc.n2(x * v.cl[0] + q * 31.7, z * v.cl[0] + bi * 17.3));
          if (v.tree && bio.open) { if (open < 0) open = sm(bio.open[1], bio.open[2], Nc.n2(x * bio.open[0] + 77.7, z * bio.open[0] + bi * 9.1)); d *= open; }
          if (v.wet) { if (m < 0) m = w.moistAt(x, z); d *= sm(0.2, 0.55, m); }
          acc += d; if (pe < acc) { e = v; break; }
        }
        if (!e) continue;
        // Nothing grows on roads or on ground cleared for buildings.
        if (w.clear[Math.min(V - 1, (z / CELL + 0.5) | 0) * V + Math.min(V - 1, (x / CELL + 0.5) | 0)] > 150) continue;
        const h = w.heightAt(x, z), depth = w.waterRaw(x, z) - h;
        if (depth > (e.water || -0.05)) continue;
        if (e.hMax !== undefined && h > e.hMax) continue;
        if (e.hMin !== undefined && h < e.hMin) continue;
        if (w.slopeAt(x, z) > (e.sMax || 0.7)) continue;
        // Most plants are on the small side, with the occasional big one.
        const s = lerp(e.sc[0], e.sc[1], Math.pow(rs, 1.7)), kk = 0.82 + rt * 0.3, t = e.tint || ONE, id = G.MODEL_ID[e.t], M = G.MODELS[id];
        const y = h - 0.06 * s;
        out.push(id, x, y, z, s, rr * 6.283, t[0] * kk, t[1] * kk, t[2] * kk);
        if (M.cr) col.push(x, z, M.cr * s, M.top ? y + M.top * s : 1e9);
        if (e.t === 'bush' && s > 0.75) bush.push(x, z, 0.95 * s, y + 1.05 * s);          // thick enough to hide behind
      }
      for (const l of w.landmarks) {
        if (Math.floor(l.x / CHM) !== ch.cx || Math.floor(l.z / CHM) !== ch.cz) continue;
        const id = G.MODEL_ID[l.t];
        out.push(id, l.x, w.heightAt(l.x, l.z) - 0.3, l.z, l.s, 1.0, 1, 1, 1);
        col.push(l.x, l.z, G.MODELS[id].cr * l.s, 1e9);
      }
      // Boulders and broken rock along the sea shore, half in and half out of the water, more where the coast is steep.
      // (A random stream of their own, so the plants above stay put; never by a place people use, nor out where a boat goes.)
      if (w.hasCoast) {
        const q = G.rng(G.hashI(ch.cx, ch.cz, w.seed + 911)), SD = this.shoreDist(), W = w.W, wet = w.wet, RK = G.MODEL_ID.rock, BD = G.MODEL_ID.boulder;
        const sea = j => j >= 0 && j < V * V && wet[j] && Math.abs(W[j]) < 0.05;
        for (let k = 0; k < 600; k++) {
          const x = (ch.cx + q()) * CHM, z = (ch.cz + q()) * CHM, a = q(), b = q(), c = q(), ix = Math.round(x / CELL), iz = Math.round(z / CELL), i = iz * V + ix;
          if (ix < 2 || iz < 2 || ix > V - 3 || iz > V - 3 || w.clear[i] > 40) continue;
          const h = w.heightAt(x, z), sl = w.slopeAt(x, z);
          let ok = false; if (sea(i)) ok = SD[i] <= 3 && W[i] - h < 0.45; else if (h < 3.5) for (const d of [1, -1, V, -V, 2, -2, 2 * V, -2 * V]) if (sea(i + d)) { ok = true; break; }
          if (!ok || a > 0.4 + sl * 0.9) continue;
          let near = false; for (const s of w.sites) if (Math.abs(s.x - x) < s.r + 24 && Math.abs(s.z - z) < s.r + 24) { near = true; break; } if (near) continue;
          const big = b < 0.18, s = big ? 0.45 + c * 0.5 : 1.1 + c * c * 2.6, k2 = 0.82 + q() * 0.22, wetk = sea(i) ? 0.8 : 1, y = h - (big ? 0.5 : 0.28) * s;
          out.push(big ? BD : RK, x, y, z, s, q() * 6.283, k2 * wetk, k2 * wetk, (k2 - 0.03) * wetk);
          if (big) col.push(x, z, G.MODELS[BD].cr * s, y + G.MODELS[BD].top * s); else if (s > 1.75) col.push(x, z, 0.65 * s, y + 0.75 * s);
        }
      }
      ch.props = new Float32Array(out); ch.col = new Float32Array(col); ch.bush = new Float32Array(bush);
      return ch.props;
    }

    buildProps(ch, far) {
      const p = this.genProps(ch), n = p.length / PER, w = this.world;
      let mb = null, sb = null;
      for (let i = 0; i < n; i++) {
        const o = i * PER, M = G.MODELS[p[o]], set = far ? M.far : M.v;
        if (!set) continue;
        if (!mb) mb = new G.MeshBuf(far ? 2048 : 8192);
        appendTpl(mb, set[((p[o + 5] * 1000) | 0) % set.length], p[o + 1], p[o + 2], p[o + 3], p[o + 4], p[o + 5], p[o + 6], p[o + 7], p[o + 8]);
        if (!far && M.sh) {
          // Soft ground shadow: a disc draped on the terrain, dark in the middle and fading out at the rim.
          if (!sb) sb = new G.MeshBuf(1024);
          const x = p[o + 1], z = p[o + 3], R = M.sh * p[o + 4], cy = w.heightAt(x, z) + 0.08;
          let px = x + R, pz = z, py = w.heightAt(px, pz) + 0.08;
          for (let k = 1; k <= 6; k++) {
            const a = k / 6 * 6.283, qx = x + Math.cos(a) * R, qz = z + Math.sin(a) * R, qy = w.heightAt(qx, qz) + 0.08;
            sb.v(x, cy, z, 0, 0, 0, 255); sb.v(px, py, pz, 0, 0, 0, 0); sb.v(qx, qy, qz, 0, 0, 0, 0);
            px = qx; py = qy; pz = qz;
          }
        }
      }
      ch[far ? 'pf' : 'pn'] = mb ? this.R.mesh(mb, null) : 1;
      if (!far) ch.ps = sb ? this.R.mesh(sb, null) : 1;
    }

    // 4 m grid of how shaded the ground is by trees, so grass under a canopy is darker.
    _shade(ch) {
      if (ch.shade) return ch.shade;
      const p = this.genProps(ch), n = p.length / PER, sh = ch.shade = new Uint8Array(CH * CH), x0 = ch.cx * CHM, z0 = ch.cz * CHM;
      for (let i = 0; i < n; i++) {
        const o = i * PER, R = G.MODELS[p[o]].sh * p[o + 4];
        if (R < 1.2) continue;
        const x = p[o + 1] - x0, z = p[o + 3] - z0;
        const i0 = Math.max(0, Math.floor((x - R) / CELL)), i1 = Math.min(CH - 1, Math.floor((x + R) / CELL));
        const j0 = Math.max(0, Math.floor((z - R) / CELL)), j1 = Math.min(CH - 1, Math.floor((z + R) / CELL));
        for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) {
          const d = Math.hypot((q + 0.5) * CELL - x, (j + 0.5) * CELL - z), v = d < R ? 255 * (1 - d / R * 0.6) : 0;
          if (v > sh[j * CH + q]) sh[j * CH + q] = v;
        }
      }
      return sh;
    }

    buildGrass(ch) {
      const fr = v => v - Math.floor(v), H21 = (x, y) => { x = fr(x * 123.34); y = fr(y * 456.21); const d = x * (x + 45.32) + y * (y + 45.32); x += d; y += d; return fr(x * y); };
      // (the same value noise as vn() in the scene shader, so the grass and the ground under it share their patches)
      const VN = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        const a = H21(ix, iy), b = H21(ix + 1, iy), c = H21(ix, iy + 1), e = H21(ix + 1, iy + 1); return (a + (b - a) * fx) + ((c + (e - c) * fx) - (a + (b - a) * fx)) * fy; };
      const FLOWER = [[236, 232, 214], [226, 196, 70], [150, 104, 160], [236, 232, 214], [196, 52, 44], [92, 120, 196], [222, 140, 170], [240, 214, 80]];   // (0.19: poppies, cornflowers, campion, buttercups)
      const w = this.world, r = G.rng(G.hashI(ch.cx, ch.cz, w.seed + 99)), B = w.biomes, wt = [0, 0, 0], Nc = w.N.c;
      const N = Math.round(CHM * CHM * w.grassMax * this.q.grassMul), shade = this._shade(ch), x0 = ch.cx * CHM, z0 = ch.cz * CHM;
      const mb = new G.MeshBuf(Math.max(256, N * 5));
      for (let k = 0; k < N; k++) {
        const x = (ch.cx + r()) * CHM, z = (ch.cz + r()) * CHM, pb = r(), pa = r(), r1 = r(), r2 = r(), r3 = r();
        w.weightsAt(x, z, wt);
        let bi = pb < wt[0] ? 0 : pb < wt[0] + wt[1] ? 1 : 2; if (bi >= w.nb) bi = w.nb - 1;
        const g = B[bi].grass;
        if (pa * w.grassMax > g.d * (0.35 + 0.65 * sm(-0.4, 0.3, Nc.n2(x / 41 + 5.5, z / 41)))) continue;
        if (w.clear[Math.min(V - 1, (z / CELL + 0.5) | 0) * V + Math.min(V - 1, (x / CELL + 0.5) | 0)] > 60) continue;
        const h = w.heightAt(x, z);
        if (g.hMax !== undefined && h > g.hMax) continue;
        if (g.hMin !== undefined && h < g.hMin) continue;
        if (w.waterRaw(x, z) - h > -0.03 || w.slopeAt(x, z) > 0.85) continue;
        const sd = shade[Math.min(CH - 1, ((z - z0) / CELL) | 0) * CH + Math.min(CH - 1, ((x - x0) / CELL) | 0)] / 255;
        const bh = g.h * (0.55 + r1 * 0.9), kk = (0.8 + r2 * 0.35) * 255 * (1 - sd * 0.38);
        // patches of drier, yellower grass and lusher, darker grass, matching the ground under them (see uGnd in render.js)
        const dry = sm(0.55, 0.85, VN(x / 37 + 1.7, z / 37 - 3.1)) * (1 - sd), lush = sm(0.5, 0.8, VN(x / 19 - 6.3, z / 19 + 2.2)) * 0.6;
        const gr = g.c[0] * (1 + 0.13 * dry - 0.12 * lush), gg = g.c[1] * (1 - 0.03 * dry + 0.02 * lush), gb = g.c[2] * (1 - 0.2 * dry - 0.05 * lush);
        const tr = Math.min(255, gr * kk), tg = Math.min(255, gg * kk), tb = Math.min(255, gb * kk);
        // now and then a flowering head in open, green grass: white, yellow, or heather purple
        // (0.19) and here and there a whole meadow of them, mostly of one or two kinds
        const mead = sm(0.62, 0.86, VN(x / 53 + 9.1, z / 53 - 4.3)), fl = g.c[1] > g.c[0] * 1.05 && sd < 0.3 && ((r2 * 9973) % 1) < 0.045 + mead * 0.3 ? FLOWER[mead > 0.2 && r1 < 0.7 ? 4 + (((VN(x / 23, z / 23) * 8) | 0) % 4) : ((r1 * 7919) | 0) % FLOWER.length] : null;
        const br = tr * 0.66, bg = tg * 0.66, bb = tb * 0.66, sway = Math.min(255, 60 + bh * 110), wd = 0.09 + bh * 0.13;
        for (let j = 0; j < 4; j++) {
          const a = r3 * 6.283 + j * 1.571, bx = Math.cos(a + 1.57) * wd, bz = Math.sin(a + 1.57) * wd, ln = bh * (0.12 + j * 0.16);
          const ox = Math.cos(a) * 0.12 * j, oz = Math.sin(a) * 0.12 * j;
          mb.v(x + ox - bx, h - 0.04, z + oz - bz, br, bg, bb, 0);
          mb.v(x + ox + bx, h - 0.04, z + oz + bz, br, bg, bb, 0);
          if (fl && j < (mead > 0.2 ? 2 : 1)) mb.v(x + ox + Math.cos(a) * ln, h + bh * 1.08, z + oz + Math.sin(a) * ln, fl[0], fl[1], fl[2], sway);
          else mb.v(x + ox + Math.cos(a) * ln, h + bh * (1 - j * 0.16), z + oz + Math.sin(a) * ln, tr, tg, tb, sway);
        }
      }
      ch.g = mb.n ? this.R.mesh(mb, null) : 1;
    }

    // Bushes thick enough to hide a man: [x, z, radius, top] for each, in the chunk at (x, z).
    bushes(x, z) {
      const cx = Math.floor(x / CHM), cz = Math.floor(z / CHM);
      if (cx < 0 || cz < 0 || cx >= NC || cz >= NC) return null;
      const ch = this.map.get(cz * NC + cx); if (!ch) return null;
      if (!ch.bush) this.genProps(ch);
      return ch.bush;
    }
    colliders(x, z) {
      const cx = Math.floor(x / CHM), cz = Math.floor(z / CHM);
      if (cx < 0 || cz < 0 || cx >= NC || cz >= NC) return null;
      const ch = this.map.get(cz * NC + cx);
      if (!ch) return null;
      if (!ch.col) this.genProps(ch);
      return ch.col;
    }

    // Everything near that casts a sun shadow, into the shadow map (see Renderer.smBegin): trees, rocks and buildings.
    drawShadow(x, z, r) {
      const R = this.R, w = this.world, r2 = r + CHM;
      for (const ch of this.map.values()) {
        if (!ch.pn || ch.pn === 1) continue;
        const dx = Math.max(0, Math.abs(ch.cx * CHM + CHM / 2 - x) - CHM / 2), dz = Math.max(0, Math.abs(ch.cz * CHM + CHM / 2 - z) - CHM / 2);
        if (dx * dx + dz * dz < r2 * r2) R.draw(ch.pn);
      }
      for (const s of w.sites) {
        if (!s.mb || !s.mb.n || Math.hypot(s.x - x, s.z - z) > r + s.br) continue;
        if (!s.mesh) { s.mesh = R.mesh(s.mb, null); s.dirty = null; }
        else if (s.dirty) { R.patch(s.mesh, s.mb, s.dirty[0], s.dirty[1]); s.dirty = null; }
        R.draw(s.mesh);
      }
    }
    // under: draws what is part way under water, before the water goes over it (people swimming)
    draw(planes, under) {
      const R = this.R, q = this.q, w = this.world, vis = [];
      for (const ch of this.map.values()) {
        const x0 = ch.cx * CHM, z0 = ch.cz * CHM, y0 = w.cMin[ch.key] - 12, y1 = w.cMax[ch.key] + 50;
        let inside = true;
        for (let p = 0; p < 6 && inside; p++) {
          const pl = planes[p];
          if (pl[0] * (pl[0] > 0 ? x0 + CHM : x0) + pl[1] * (pl[1] > 0 ? y1 : y0) + pl[2] * (pl[2] > 0 ? z0 + CHM : z0) + pl[3] < 0) inside = false;
        }
        if (inside) vis.push(ch);
      }
      this.stats.drawn = vis.length;
      R.sceneBegin();
      R.fade(-1, 0, q.view * 0.9, q.view, 0);
      R.gnd(true);
      for (const ch of vis) { const m = ch.t[ch.lod] || ch.t[0] || ch.t[1] || ch.t[2]; if (m) R.draw(m); }
      R.gnd(false);
      R.fade(q.nearR * 0.85, q.nearR, q.view * 0.86, q.view * 0.97, 0);
      for (const ch of vis) if (ch.pf && ch.pf !== 1 && ch.d + CHM * 1.5 > q.nearR * 0.85) R.draw(ch.pf);
      R.fade(-1, 0, q.nearR * 0.85, q.nearR, 0);
      for (const ch of vis) if (ch.pn && ch.pn !== 1) R.draw(ch.pn);
      // Buildings, bridges and other man-made sites.
      R.emis(true);
      R.fade(-1, 0, q.view * 0.86, q.view * 0.97, 0);
      let sd = 0;
      for (const s of w.sites) {
        if (!s.mb || !s.mb.n) continue;
        const cy = (s.y + s.top) / 2, rad = s.br + (s.top - s.y) / 2, c = R.cam;
        // (0.16.2) a place left far behind gives its buildings back to the graphics card; they are sent again on the way back
        { const d = Math.hypot(s.x - c.x, s.z - c.z); const see = s.far ? Math.max(q.view, FAR) : q.view; if (d > see + s.br) { if (s.mesh && d > see + s.br + 300) { R.free(s.mesh); s.mesh = null; s.dirty = null; } continue; } }
        let inside = true;
        for (let p = 0; p < 6 && inside; p++) { const pl = planes[p], n = Math.hypot(pl[0], pl[1], pl[2]); if (pl[0] * s.x + pl[1] * cy + pl[2] * s.z + pl[3] < -rad * n) inside = false; }
        if (!inside) continue;
        if (!s.mesh) { s.mesh = R.mesh(s.mb, null); s.dirty = null; }
        else if (s.dirty) { R.patch(s.mesh, s.mb, s.dirty[0], s.dirty[1]); s.dirty = null; }
        if (s.far) { R.fade(-1, 0, FAR * 0.9, FAR, 0); R.haze(this.farHaze || 1); }                      // (0.26: the oil rigs stand out at sea, past where the land fades out)
        R.draw(s.mesh); sd++; if (s.far) { R.fade(-1, 0, q.view * 0.86, q.view * 0.97, 0); R.haze(1); }
      }
      this.stats.sites = sd;
      R.emis(false);
      R.fade(-1, 0, q.grassR * 0.65, q.grassR, 0.75);
      for (const ch of vis) if (ch.g && ch.g !== 1) R.draw(ch.g);
      R.shadowBegin();
      // (the blob shadows under trees and rocks take over only where the sun's shadow map ends)
      const sr = R.smUse ? R.smR || 0 : 0;
      R.fade(sr ? sr * 0.8 : -1, sr ? sr * 0.97 : 0, G.settings.shadows ? q.nearR * 0.7 : -3, G.settings.shadows ? q.nearR * 0.95 : -2, 0);
      for (const ch of vis) if (ch.ps && ch.ps !== 1) R.draw(ch.ps);
      R.shadowEnd();
      if (under) { R.objBegin(); under(); R.objEnd(); }
      R.waterBegin();
      R.fade(-1, 0, q.view * 0.9, q.view, 0);
      for (const ch of vis) { const m = ch.w[ch.lod] || ch.w[0] || ch.w[1] || ch.w[2]; if (m && m !== 1) R.draw(m); }
      R.waterEnd();
    }
  };
})(window.G);
