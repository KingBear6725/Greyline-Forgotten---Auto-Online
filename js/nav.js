'use strict';
// Greyline - finding a way round things on foot. The ground is checked a square metre at a time, only where
// somebody needs it, and remembered. Routes are found with A* inside a window around the walker and tidied
// into a few straight legs.
(function (G) {
  const T = 64, TW = Math.ceil(G.WORLD / T);          // remembered ground comes in tiles of 64 x 64 cells
  const W = 176, N = W * W, MAXN = 5200;              // search window in cells, and how many cells one search may open
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];

  G.Nav = class {
    // under = for those in a bunker below the yard: its own floor is the ground, not the slab above it.
    constructor(world, under) {
      this.w = world; this.tiles = new Map();
      this.g = new Float32Array(N); this.par = new Int32Array(N); this.st = new Uint16Array(N); this.cl = new Uint16Array(N); this.stamp = 0;
      this.hi = new Int32Array(1 << 18); this.hf = new Float32Array(1 << 18); this.hn = 0; this.under = !!under;
      // Which doorway a square belongs to: you may always walk along a doorway's own squares, however the wall falls across
      // them, as far as there is room on each side of it (an outhouse has its back wall a step behind the door).
      this.dw = new Map(); (world.doors || []).forEach((p, n) => {
        const rot = p.f[3], c = Math.cos(rot), s = Math.sin(rot), nx = p.alongX ? -s : c, nz = p.alongX ? c : s, put = k => this.dw.set(Math.floor(p.z + nz * k) * 8192 + Math.floor(p.x + nx * k), n);
        put(0); for (const q of [1, -1]) { const r = 0.3 + world.reach(p.x + nx * q * 0.3, p.y + 0.7, p.z + nz * q * 0.3, nx * q, 0, nz * q, 2.4); for (const k of [0.65, 1.3, 1.95]) if (k + 0.3 < r) put(k * q); }
      });
      // The militia know where their own mines are, and walk round them.
      this.block = new Set(); for (const m of world.mines || []) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) this.block.add((((m.z | 0) + dz) * 8192) + (m.x | 0) + dx);
    }
    // The height people walk at here: the ground, or a slab laid as the ground (the compound yard over its bunker).
    ground(x, z) {
      const w = this.w; let h = w.heightAt(x, z); if (this.under || !w.sflag) return h;
      const bl = w.solidGrid.get(((z / 16) | 0) * G.GW + ((x / 16) | 0)); if (!bl) return h;
      const S = w.solids; for (let q = 0; q < bl.length; q++) { const o = bl[q]; if (!(w.sflag[o >> 3] & 16)) continue; const c = S[o + 4], s = S[o + 5], ax = x - S[o], az = z - S[o + 1]; if (Math.abs(ax * c + az * s) <= S[o + 2] && Math.abs(-ax * s + az * c) <= S[o + 3] && S[o + 7] > h) h = S[o + 7]; }
      return h;
    }
    // Can someone stand at this spot? Not in deep water, not on a cliff face, not inside a wall or a crate.
    // wallsOnly = just the walls and crates.
    probe(x, z, wallsOnly) {
      const w = this.w, bl = w.solidGrid.get(((z / 16) | 0) * G.GW + ((x / 16) | 0)), h = this.ground(x, z), skip = this.under ? 4 | 16 : 28;
      if (!wallsOnly && h === w.heightAt(x, z)) {
        if (w.waterRaw(x, z) - h > 0.55) return true;
        const gx = w.heightAt(x + 0.5, z) - w.heightAt(x - 0.5, z), gz = w.heightAt(x, z + 0.5) - w.heightAt(x, z - 0.5);
        if (gx * gx + gz * gz > 1.9) return true;
      }
      if (bl) {
        const S = w.solids, R = 0.22;
        for (let q = 0; q < bl.length; q++) {
          const o = bl[q], y0 = S[o + 6], y1 = S[o + 7];
          if (w.sflag && (w.sflag[o >> 3] & skip)) continue;                       // doors (they open them), what lies under the ground, and slabs laid as ground
          if (h >= y1 - 0.5 || h + 1.8 <= y0 || y0 >= h + 1.2) continue;       // low enough to step onto, or overhead
          const c = S[o + 4], s = S[o + 5], ax = x - S[o], az = z - S[o + 1];
          if (Math.abs(ax * c + az * s) <= S[o + 2] + R && Math.abs(-ax * s + az * c) <= S[o + 3] + R) return true;
        }
      }
      return !this.under && !!w.veg && w.veg.rockPush(x, z, 0.22, h + 0.5, h + 1.7).hit;
    }
    // 1 = open ground, 2 = blocked. Worked out the first time a cell is asked about.
    cell(cx, cz) {
      if (cx < 1 || cz < 1 || cx >= G.WORLD - 1 || cz >= G.WORLD - 1) return 2;
      const k = (cz >> 6) * TW + (cx >> 6); let t = this.tiles.get(k); if (!t) { t = new Uint8Array(T * T); this.tiles.set(k, t); }
      const i = (cz & 63) * T + (cx & 63); let v = t[i] & 3; if (!v) { v = this.dw.has(cz * 8192 + cx) ? 1 : this.block.has(cz * 8192 + cx) || this.probe(cx + 0.5, cz + 0.5) ? 2 : 1; t[i] |= v; } return v;
    }
    free(x, z) { return this.cell(x | 0, z | 0) === 1; }
    // Can you step from one open square to the next one east (s = 2) or south (s = 4) of it? A thin wall can run between two
    // squares without touching the middle of either, so the line between them is looked at too, and remembered.
    edge(cx, cz, s) {
      const t = this.tiles.get((cz >> 6) * TW + (cx >> 6)), i = (cz & 63) * T + (cx & 63); let v = (t[i] >> s) & 3;
      if (!v) { const a = this.dw.get(cz * 8192 + cx), nx = cx + (s === 2 ? 1 : 0), nz = cz + (s === 4 ? 1 : 0); v = (a !== undefined && a === this.dw.get(nz * 8192 + nx)) || !this.probe(s === 2 ? cx + 1 : cx + 0.5, s === 4 ? cz + 1 : cz + 0.5, true) ? 1 : 2; t[i] |= v << s; }
      return v === 1;
    }
    // From a square to one of the eight round it: is the way open?
    pass(ax, az, bx, bz) {
      if (this.cell(ax, az) !== 1 || this.cell(bx, bz) !== 1) return false;
      if (az === bz) return ax === bx || this.edge(Math.min(ax, bx), az, 2);
      if (ax === bx) return this.edge(ax, Math.min(az, bz), 4);
      const d = this.dw.get(az * 8192 + ax); if (d !== undefined && d === this.dw.get(bz * 8192 + bx)) return true;
      // no squeezing diagonally past a blocked corner
      return this.cell(bx, az) === 1 && this.cell(ax, bz) === 1 && this.pass(ax, az, bx, az) && this.pass(bx, az, bx, bz) && this.pass(ax, az, ax, bz) && this.pass(ax, bz, bx, bz);
    }
    // Is the straight walk from a to b open all the way?
    clear(ax, az, bx, bz) {
      const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 0.3)); let px = ax | 0, pz = az | 0; if (this.cell(px, pz) !== 1) return false;
      for (let i = 1; i <= n; i++) { const t = i / n, x = (ax + (bx - ax) * t) | 0, z = (az + (bz - az) * t) | 0; if (x === px && z === pz) continue; if (!this.pass(px, pz, x, z)) return false; px = x; pz = z; }
      return true;
    }
    // The nearest open cell to a point, looking a few metres around it. Returns [cx, cz] or null.
    nearFree(cx, cz, rad) {
      if (this.cell(cx, cz) === 1) return [cx, cz];
      for (let r = 1; r <= rad; r++) for (let a = -r; a <= r; a++) for (const q of [[a, -r], [a, r], [-r, a], [r, a]]) if (this.cell(cx + q[0], cz + q[1]) === 1) return [cx + q[0], cz + q[1]];
      return null;
    }
    // The same for where someone stands: the nearest open square he can get to without going through a wall.
    from(x, z) {
      const cx = x | 0, cz = z | 0; if (this.cell(cx, cz) === 1) return [cx, cz];
      const w = this.w, h = this.ground(x, z) + 0.8; let best = null, bd = 1e9;
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const d = Math.hypot(cx + a + 0.5 - x, cz + b + 0.5 - z); if (d < bd && this.cell(cx + a, cz + b) === 1 && w.los(x, h, z, cx + a + 0.5, this.ground(cx + a + 0.5, cz + b + 0.5) + 0.8, cz + b + 0.5)) { bd = d; best = [cx + a, cz + b]; } }
      return best || this.nearFree(cx, cz, 2);
    }
    push(i, f) { let n = this.hn++; const hi = this.hi, hf = this.hf; while (n > 0) { const p = (n - 1) >> 1; if (hf[p] <= f) break; hi[n] = hi[p]; hf[n] = hf[p]; n = p; } hi[n] = i; hf[n] = f; }
    pop() {
      const hi = this.hi, hf = this.hf, top = hi[0], n = --this.hn; if (n > 0) { const li = hi[n], lf = hf[n]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && hf[c + 1] < hf[c]) c++; if (hf[c] >= lf) break; hi[i] = hi[c]; hf[i] = hf[c]; i = c; } hi[i] = li; hf[i] = lf; }
      return top;
    }
    // A walkable route from s to g as a short list of [x, z] points, not including the start. The list's .done is
    // true when it ends at the goal, false when it only gets part of the way (a far goal, or no way found yet).
    // Returns null when there is nothing better than walking straight at it.
    find(sx, sz, gx, gz, most) {
      const s0 = this.from(sx, sz); if (!s0) return null; most = most || MAXN;
      let tx = gx, tz = gz, far = false; const reach = W / 2 - 6, dx = gx - sx, dz = gz - sz, dd = Math.max(Math.abs(dx), Math.abs(dz));
      if (dd > reach * 1.7) { const k = reach * 0.95 / dd; tx = sx + dx * k; tz = sz + dz * k; far = true; }      // a long way off: head for the edge of what we can search
      const g0 = this.nearFree(tx | 0, tz | 0, 4); if (!g0) return null;
      const ox = (far ? s0[0] : (s0[0] + g0[0]) >> 1) - (W >> 1), oz = (far ? s0[1] : (s0[1] + g0[1]) >> 1) - (W >> 1);
      const si = (s0[1] - oz) * W + (s0[0] - ox), gcx = g0[0] - ox, gcz = g0[1] - oz, gi = gcz * W + gcx;
      if (gcx < 1 || gcz < 1 || gcx >= W - 1 || gcz >= W - 1) return null;
      if (si === gi) { const out = [[gx, gz]]; out.done = !far; return out; }
      if (++this.stamp > 65000) { this.st.fill(0); this.cl.fill(0); this.stamp = 1; }
      const stamp = this.stamp, g = this.g, par = this.par, st = this.st, cl = this.cl;
      const heur = i => { const ax = Math.abs((i % W) - gcx), az = Math.abs(((i / W) | 0) - gcz); return (ax + az) + (1.4142 - 2) * Math.min(ax, az); };
      this.hn = 0; g[si] = 0; par[si] = -1; st[si] = stamp; this.push(si, heur(si));
      let best = si, bestH = heur(si), opened = 0, found = false;
      while (this.hn > 0 && opened < most) {
        const i = this.pop(); if (cl[i] === stamp) continue; cl[i] = stamp; opened++;
        if (i === gi) { found = true; break; }
        const h = heur(i); if (h < bestH) { bestH = h; best = i; }
        const cx = i % W, cz = (i / W) | 0;
        for (let k = 0; k < 8; k++) {
          const nx = cx + DX[k], nz = cz + DZ[k]; if (nx < 0 || nz < 0 || nx >= W || nz >= W) continue;
          const j = nz * W + nx; if (cl[j] === stamp) continue;
          if (!this.pass(cx + ox, cz + oz, nx + ox, nz + oz)) continue;
          // a little extra for brushing along a wall, so routes keep off them where there is room
          let c = k > 3 ? 1.4142 : 1;
          if (this.cell(nx + 1 + ox, nz + oz) !== 1 || this.cell(nx - 1 + ox, nz + oz) !== 1 || this.cell(nx + ox, nz + 1 + oz) !== 1 || this.cell(nx + ox, nz - 1 + oz) !== 1) c += 0.7;
          const ng = g[i] + c;
          if (st[j] === stamp && ng >= g[j]) continue;
          g[j] = ng; par[j] = i; st[j] = stamp; this.push(j, ng + heur(j));
        }
      }
      const end = found ? gi : best; if (end === si) return null;
      const cells = []; for (let i = end; i !== -1 && cells.length < 4000; i = par[i]) cells.push(i);
      cells.reverse();
      // Straighten: from each point, skip ahead to the furthest one that can be walked to directly.
      const pts = cells.map(i => [(i % W) + ox + 0.5, ((i / W) | 0) + oz + 0.5]), out = [];
      if (found && !far) pts[pts.length - 1] = this.free(gx, gz) ? [gx, gz] : pts[pts.length - 1];
      let a = 0, px = sx, pz = sz; if (!this.free(sx, sz)) { out.push(pts[0]); px = pts[0][0]; pz = pts[0][1]; }      // first out to open ground
      while (a < pts.length - 1) {
        let b = Math.min(pts.length - 1, a + 48);
        while (b > a + 1 && !this.clear(px, pz, pts[b][0], pts[b][1])) b = a + ((b - a) >> 1);
        out.push(pts[b]); px = pts[b][0]; pz = pts[b][1]; a = b;
      }
      if (!out.length) out.push(pts[pts.length - 1]);
      out.done = found && !far;
      return out;
    }
  };
})(window.G);
