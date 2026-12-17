'use strict';
// Greyline - world generation: biome layout, heightmap, lakes, rivers, sea, map image.
(function (G) {
  const { sm, lerp, clamp } = G;
  const V = G.V, CN = G.CN, CV = G.CN + 1, CS = G.CS, CELL = G.CELL, CM = G.CM;
  const RIVER_T = 1400;       // rain-weighted catchment (in 16 m cells) needed to start a river
  const NOWATER = -1e4;
  const PAD_K = 0.3, PAD_EXT = 200;   // a site's plot meets the land round it at no steeper than 3 in 10, out to 200 m

  const LANDMARK = {
    forest: ['oak', 3.4], plains: ['oak', 3.4], savannah: ['baobab', 2.2], desert: ['spire', 1.8],
    snow: ['pineSnow', 2.8], jungle: ['jungleTree', 2.0], badlands: ['spire', 2.0], coast: ['pine', 2.3],
    swamp: ['deadTree', 2.6], tundra: ['pineSnow', 2.4], terraces: ['oak', 3.0], moor: ['deadTree', 2.4]
  };

  G.World = class {
    // opts (optional): chain = the biomes to use instead of the seed's own; tier = how big and hard the compound is (1-4).
    constructor(seedStr, opts) {
      this.seedStr = seedStr; this.opts = opts || {}; this.tier = this.opts.tier || 1;
      // The mission area: 6 x 6 km for a single hunt, smaller and tighter for a story job. Everything that keeps to the
      // area (sites, drop zones, the out-of-bounds line, the map grid) reads these bounds.
      const A = this.area = this.opts.area || 6144; this.areaK = A / 6144;
      G.M0 = (G.WORLD - A) / 2; G.M1 = G.WORLD - G.M0; G.GRIDN = Math.round(A / 512);
      const seed = this.seed = G.hashStr(seedStr);
      this.N = { a: new G.Noise(seed + 101), b: new G.Noise(seed + 202), c: new G.Noise(seed + 303), w: new G.Noise(seed + 404) };
      const r = G.rng(seed ^ 0x51ED270B);
      this.chain = this.opts.chain ? this.opts.chain.slice() : G.pickChain(seed);
      // (opts.biomes = { id: { veg, pal, ... } }: this map's own version of a biome, laid over the stock one; the id stays)
      const own = this.opts.biomes || {};
      this.biomes = this.chain.map(id => own[id] ? Object.assign({}, G.BIOMES[id], own[id]) : G.BIOMES[id]);
      this.nb = this.chain.length;
      const coast = this.hasCoast = this.chain[this.nb - 1] === 'coast';
      if (this.nb === 2) this.th = [coast ? 0.58 + r() * 0.05 : 0.42 + r() * 0.16, 9];
      else this.th = [0.28 + r() * 0.08, coast ? 0.60 + r() * 0.04 : 0.62 + r() * 0.08];
      // (opts.th = where along the run of country one biome gives way to the next, instead of the seed's own)
      if (this.opts.th) { this.th[0] = this.opts.th[0]; if (this.nb === 3 && this.opts.th[1] !== undefined) this.th[1] = this.opts.th[1]; }
      // (opts.dir = the way the country runs, in radians, instead of the seed's own: the last biome, the sea on a coast map,
      // lies toward (cos dir, sin dir). 0 = +x, PI = -x.)
      const ang0 = r() * Math.PI * 2, ang = this.opts.dir !== undefined ? this.opts.dir : ang0;
      this.dx = Math.cos(ang); this.dz = Math.sin(ang);
      // (on a smaller story map the whole run of country, from the first kind to the last, is squeezed into the area)
      this.dn = (Math.abs(this.dx) + Math.abs(this.dz)) * (this.opts.area ? A + 512 : G.WORLD);
      this.vegMax = 0; this.grassMax = 0;
      for (const b of this.biomes) {
        let s = 0; for (const v of b.veg) s += v.d;
        this.vegMax = Math.max(this.vegMax, s); this.grassMax = Math.max(this.grassMax, b.grass.d);
      }
      this._w = [0, 0, 0]; this._c = [0, 0, 0];
    }

    climRaw(x, z) {
      if (this.opts.clim) return this.opts.clim(x, z, this);          // (a set map lays its own country out: see haldrey.js)
      return 0.5 + ((x - G.WORLD / 2) * this.dx + (z - G.WORLD / 2) * this.dz) / this.dn
        + this.N.w.fbm(x / 1300 + 1.7, z / 1300 + 5.3, 3) * 0.10;
    }

    weights(c, o) {
      const b = 0.035, t = this.th;
      if (this.nb === 2) { const a = sm(t[0] - b, t[0] + b, c); o[0] = 1 - a; o[1] = a; o[2] = 0; }
      else { const a = sm(t[0] - b, t[0] + b, c), d = sm(t[1] - b, t[1] + b, c); o[0] = 1 - a; o[1] = a - d; o[2] = d; }
    }

    // Bilinear sample of a (CV x CV) coarse-vertex field.
    _cv(arr, x, z) {
      let fx = x / CM, fz = z / CM;
      fx = fx < 0 ? 0 : fx > CN - 0.001 ? CN - 0.001 : fx; fz = fz < 0 ? 0 : fz > CN - 0.001 ? CN - 0.001 : fz;
      const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, i = iz * CV + ix;
      const a = arr[i], b = arr[i + 1], c = arr[i + CV], d = arr[i + CV + 1];
      return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
    }
    climAt(x, z) { return this._cv(this.climC, x, z); }
    weightsAt(x, z, o) { this.weights(this._cv(this.climC, x, z), o); }

    moistAt(x, z) {
      let fx = x / CM - 0.5, fz = z / CM - 0.5;
      fx = fx < 0 ? 0 : fx > CN - 1.001 ? CN - 1.001 : fx; fz = fz < 0 ? 0 : fz > CN - 1.001 ? CN - 1.001 : fz;
      const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, i = iz * CN + ix, m = this.moist;
      const a = m[i], b = m[i + 1], c = m[i + CN], d = m[i + CN + 1];
      return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
    }

    // Exact height on the terrain triangles.
    heightAt(x, z) {
      let fx = x / CELL, fz = z / CELL;
      const mx = G.SIZE - 0.0001;
      fx = fx < 0 ? 0 : fx > mx ? mx : fx; fz = fz < 0 ? 0 : fz > mx ? mx : fz;
      const ix = fx | 0, iz = fz | 0; fx -= ix; fz -= iz;
      const H = this.H, i = iz * V + ix, a = H[i], b = H[i + 1], c = H[i + V], d = H[i + V + 1];
      return G.triH(a, b, c, d, fx, fz);
    }
    slopeAt(x, z) {
      let fx = x / CELL, fz = z / CELL;
      const mx = G.SIZE - 0.0001;
      fx = fx < 0 ? 0 : fx > mx ? mx : fx; fz = fz < 0 ? 0 : fz > mx ? mx : fz;
      const H = this.H, i = (fz | 0) * V + (fx | 0), a = H[i], b = H[i + 1], c = H[i + V], d = H[i + V + 1];
      const sx = (b - a + d - c) / (2 * CELL), sz = (c - a + d - b) / (2 * CELL);
      return Math.sqrt(sx * sx + sz * sz);
    }
    // The water as the land was made, at high tide: for anything that places things (the same on every machine, any time).
    waterRaw(x, z) { this.genWater = true; const v = this.waterAt(x, z); this.genWater = false; return v; }
    // Water surface height at a point, or a very low number where there is no water.
    waterAt(x, z) {
      let fx = x / CELL, fz = z / CELL;
      const mx = G.SIZE - 0.0001;
      fx = fx < 0 ? 0 : fx > mx ? mx : fx; fz = fz < 0 ? 0 : fz > mx ? mx : fz;
      const W = this.W, i = (fz | 0) * V + (fx | 0);
      const m = Math.max(W[i], W[i + 1], W[i + V], W[i + V + 1]); return m === 0 && !this.genWater ? G.tide : m;          // the sea rises and falls with the tide (sea.js)
    }

    // Terrain height for low-detail meshes: keeps river channels visible from far away.
    lodH(ix, iz, s) {
      const h = s >> 1, H = this.H, wet = this.wet;
      const x0 = Math.max(0, ix - h), x1 = Math.min(V - 1, ix + h), z0 = Math.max(0, iz - h), z1 = Math.min(V - 1, iz + h);
      let any = false, mn = 1e9;
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * V + x; if (wet[i]) any = true; if (H[i] < mn) mn = H[i]; }
      return any ? mn : H[iz * V + ix];
    }

    // Ground colour at a grid vertex, as 0..255 rgb.
    groundColor(ix, iz, out) {
      const H = this.H, i = iz * V + ix, h = H[i], x = ix * CELL, z = iz * CELL;
      const xl = ix > 0 ? i - 1 : i, xr = ix < V - 1 ? i + 1 : i, zu = iz > 0 ? i - V : i, zd = iz < V - 1 ? i + V : i;
      const sx = (H[xr] - H[xl]) / (2 * CELL), sz = (H[zd] - H[zu]) / (2 * CELL), sl = Math.sqrt(sx * sx + sz * sz);
      const n = this.N.b.n2(x / 90 + 3.3, z / 90 + 8.1) * 0.6 + this.N.b.n2(x / 23 + 50.5, z / 23) * 0.4;
      const dn = this.N.c.n2(x / 37 + 91.3, z / 37 + 17.7) * 0.7 + this.N.c.n2(x / 150 + 4.4, z / 150 + 60.6) * 0.5;
      const m = this.moistAt(x, z), w = this._w, c = this._c;
      this.weights(this._cv(this.climC, x, z) + n * 0.012, w);
      let r = 0, g = 0, b = 0;
      for (let k = 0; k < this.nb; k++) {
        if (w[k] < 0.004) continue;
        G.biomeColor(this.biomes[k], c, h, sl, n, m, dn);
        r += c[0] * w[k]; g += c[1] * w[k]; b += c[2] * w[k];
      }
      // Under water the bed is dark silt; just above the waterline, a light band of wet sand or mud round every shore.
      let wl = this.W[i];
      if (wl <= NOWATER + 1) for (const q of [-1, 1, -V, V, -2, 2, -2 * V, 2 * V, -V - 1, V + 1, -V + 1, V - 1]) { const j2 = i + q; if (j2 >= 0 && j2 < this.W.length && this.W[j2] > wl) wl = this.W[j2]; }
      if (wl > NOWATER + 1) {
        if (wl > h) { const t = 0.55 + 0.3 * sm(0, 2, wl - h); r += (0.30 - r) * t; g += (0.29 - g) * t; b += (0.22 - b) * t; }
        else { const t = (1 - sm(0, 1.6, h - wl)) * 0.78; r += (0.60 - r) * t; g += (0.55 - g) * t; b += (0.42 - b) * t; }
      }
      // Round the sea: shingle (grey pebbles) on the steeper shores just above the water, and bare rock where the coast
      // rises steeply; inland, rock shows through on any slope too steep to hold soil.
      if (this.hasCoast && h > -0.5) {
        const near = wl > NOWATER + 1 && Math.abs(wl) < 0.05, pn = this.N.c.n2(x / 9 + 13.1, z / 9 + 4.7);
        if (near && h < 2.2 && sl > 0.1) { const t = (1 - sm(1.2, 2.2, h)) * sm(0.1, 0.22, sl) * (0.75 + 0.25 * pn); r += (0.47 + pn * 0.05 - r) * t; g += (0.46 + pn * 0.05 - g) * t; b += (0.43 + pn * 0.04 - b) * t; }
        const rk = sm(0.5, 0.95, sl) * (h < 14 ? 1 : 0.6); if (rk > 0) { const k = 0.9 + pn * 0.12; r += (0.41 * k - r) * rk; g += (0.4 * k - g) * rk; b += (0.38 * k - b) * rk; }
      }
      // Roads and footpaths are worn down to packed dirt.
      const rm = this.roadMask[i];
      if (rm) { const t = rm / 255 * 0.85; r += (r * 0.4 + 0.33 - r) * t; g += (g * 0.4 + 0.27 - g) * t; b += (b * 0.4 + 0.19 - b) * t;
        // and in the low, flat stretches of them the dirt has churned to mud
        const md = sm(0.15, 0.45, this.N.b.n2(x / 17 + 71.3, z / 17 + 5.9)) * (1 - sm(0.04, 0.12, sl)) * t; r += (0.25 - r) * md; g += (0.2 - g) * md; b += (0.14 - b) * md; }
      // Small per-vertex variation plus a broad light/dark drift across the region.
      const j = (0.955 + (G.hashI(ix, iz, 77) & 255) / 255 * 0.09) * (1 + this._cv(this.baseC, x, z) * 0.09);
      out[0] = Math.min(255, r * j * 255); out[1] = Math.min(255, g * j * 255); out[2] = Math.min(255, b * j * 255);
    }

    async generate(progress) {
      const N = this.N, w3 = [0, 0, 0], nb = this.nb, B = this.biomes;
      const H = this.H = new Float32Array(V * V);
      const W = this.W = new Float32Array(V * V).fill(NOWATER);

      // 1. Coarse fields: climate (biome layout) and a shared large-scale base.
      await progress(0.02, 'Laying out biomes');
      const climC = this.climC = new Float32Array(CV * CV), baseC = this.baseC = new Float32Array(CV * CV);
      for (let j = 0; j < CV; j++) for (let i = 0; i < CV; i++) {
        const x = i * CM, z = j * CM;
        climC[j * CV + i] = this.climRaw(x, z);
        baseC[j * CV + i] = this.opts.base ? this.opts.base(x, z, this) : N.a.fbm(x / 2000 + 3.7, z / 2000 + 9.1, 3);
      }

      // 2. Fine heightmap: blend each biome's own terrain shape by its weight.
      for (let iz = 0; iz < V; iz++) {
        if (iz % 80 === 0) await progress(0.05 + 0.55 * iz / V, 'Shaping terrain');
        const z = iz * CELL;
        for (let ix = 0; ix < V; ix++) {
          const x = ix * CELL, c = this._cv(climC, x, z), b = this._cv(baseC, x, z);
          this.weights(c, w3);
          const s = clamp((c - 0.66) / 0.34, 0, 1);
          let h = 0, tw = 0;
          for (let k = 0; k < nb; k++) if (w3[k] > 0.002) { h += w3[k] * B[k].height(x, z, b, s, N); tw += w3[k]; }
          H[iz * V + ix] = h / tw;
        }
      }

      // Structures first: a first look at where the water would run, then every site's plot is chosen on dry ground and
      // levelled, with gentle walkable slopes out into the land round it. Only then are the real rivers and lakes made,
      // and they run round the plots.
      await progress(0.60, 'Choosing places');
      this._capHeights();
      if (this.opts.shape) this.opts.shape(this);          // (a set map's own hills, valleys and sea rocks)
      this._soften();
      const H0 = H.slice();
      this._hydrology();
      G.buildSites(this, 'plan');
      H.set(H0); W.fill(NOWATER);
      await progress(0.66, 'Leveling the ground');
      this._padSites();
      await progress(0.68, 'Tracing rivers and lakes');
      this._hydrology(); this.floorH = null;
      await progress(0.72, 'Building roads and sites');
      G.buildSites(this, 'build');
      await progress(0.78, 'Finding the sea level');
      this._finishWater();
      await progress(0.84, 'Surveying');
      this._chunkBounds();
      this._placeSpawn();
      await progress(0.88, 'Drawing the map');
      this.mapCanvas = this._makeMap(this.opts.mapSize || Math.round(512 * Math.max(1, G.WORLD / (this.area + 700))));          // (sharper on a smaller story map, which the map shows closer)
      await progress(0.92, 'Growing vegetation');
    }

    // Level a round plot at `level` within R and ease it out over `blend` metres. Beyond that the ground is kept within a
    // walkable slope of the plot, so a plot on a hillside gets a gentle bank down (or a cutting up) to the land round it,
    // never a step. Water on the plot is filled in and the plot kept above any water near it, unless keepWet (a harbour).
    // Returns the level.
    // lock (optional): ground already taken by another plot, left as it is; this plot's own ground is added to it.
    pad(x, z, R, blend, level, keepVeg, keepWet, lock) {
      const H = this.H, W = this.W, clear = this.clear, ext = R + blend + PAD_EXT;
      if (level === undefined) { level = this.heightAt(x, z); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; level += this.heightAt(x + Math.cos(a) * R * 0.6, z + Math.sin(a) * R * 0.6); } level /= 9; }
      if (this.hasCoast && !keepWet && level < 1.8) level = 1.8;          // (on a coast map the sea comes in below 0.6 m)
      const x0 = Math.max(0, Math.floor((x - ext) / CELL)), x1 = Math.min(V - 1, Math.ceil((x + ext) / CELL));
      const z0 = Math.max(0, Math.floor((z - ext) / CELL)), z1 = Math.min(V - 1, Math.ceil((z + ext) / CELL));
      if (!keepWet) { let wmax = -1e9; const e2 = R + blend; for (let vz = Math.max(z0, Math.floor((z - e2) / CELL)); vz <= Math.min(z1, Math.ceil((z + e2) / CELL)); vz++) for (let vx = Math.max(x0, Math.floor((x - e2) / CELL)); vx <= Math.min(x1, Math.ceil((x + e2) / CELL)); vx++) { const i = vz * V + vx; if (W[i] > H[i] - 0.05 && Math.hypot(vx * CELL - x, vz * CELL - z) < e2) wmax = Math.max(wmax, W[i]); } if (wmax > -1e8) level = Math.max(level, wmax + 0.6); }
      for (let vz = z0; vz <= z1; vz++) for (let vx = x0; vx <= x1; vx++) {
        const d = Math.hypot(vx * CELL - x, vz * CELL - z); if (d > ext) continue;
        const i = vz * V + vx; if (lock && lock[i]) continue;
        if (W[i] > H[i] - 0.05) { if (keepWet || d > R) continue; W[i] = NOWATER; }          // filled in and dry
        const t = d > R ? d - R : 0, lim = t * PAD_K; let h = H[i] - level;
        h = h > lim ? lim : h < -lim ? -lim : h;
        if (t < blend) h *= sm(0, blend, t);
        H[i] = level + h;
        if (!keepVeg && clear && d < R + 3) { const c = 255 * (1 - sm(R - 1, R + 3, d)); if (c > clear[i]) clear[i] = c; }
      }
      // The first few dozen metres round the plot: no steeper than a gentle walk at first, easing to the land's own
      // slope further out. Worked outward from the plot, so a hill right beside it becomes a bank you can walk up.
      const SK = 64, st = this._pst || (this._pst = new Uint32Array(V * V)), mark = this._pstN = (this._pstN || 0) + 1, ring = [], rd = [];
      const e3 = R + SK, a0 = Math.max(0, Math.floor((x - e3) / CELL)), a1 = Math.min(V - 1, Math.ceil((x + e3) / CELL)), b0 = Math.max(0, Math.floor((z - e3) / CELL)), b1 = Math.min(V - 1, Math.ceil((z + e3) / CELL));
      for (let vz = b0; vz <= b1; vz++) for (let vx = a0; vx <= a1; vx++) {
        const d = Math.hypot(vx * CELL - x, vz * CELL - z), i = vz * V + vx; if (d > e3 || W[i] > H[i] - 0.05 || (lock && lock[i])) continue;
        if (d <= R) st[i] = mark; else { ring.push(ring.length); rd.push(d); }
      }
      const ids = []; for (let vz = b0, n = 0; vz <= b1; vz++) for (let vx = a0; vx <= a1; vx++) { const d = Math.hypot(vx * CELL - x, vz * CELL - z), i = vz * V + vx; if (d > e3 || W[i] > H[i] - 0.05 || d <= R || (lock && lock[i])) continue; ids[n++] = i; }
      ring.sort((p, q) => rd[p] - rd[q]);
      const NB = [1, -1, V, -V, V + 1, V - 1, -V + 1, -V - 1];
      for (const p of ring) {
        const i = ids[p], t = rd[p] - R, k = PAD_K + (1.6 - PAD_K) * sm(28, SK, t); let lo = -1e9, hi = 1e9;
        for (let q = 0; q < 8; q++) { const j = i + NB[q]; if (j < 0 || j >= H.length || st[j] !== mark) continue; const L = (q < 4 ? CELL : CELL * 1.4142) * k; if (H[j] - L > lo) lo = H[j] - L; if (H[j] + L < hi) hi = H[j] + L; }
        if (lo <= hi) { if (H[i] < lo) H[i] = lo; else if (H[i] > hi) H[i] = hi; } else H[i] = (lo + hi) / 2;
        st[i] = mark;
      }
      if (lock) { const e4 = R + blend * 0.5; for (let vz = b0; vz <= b1; vz++) for (let vx = a0; vx <= a1; vx++) if (Math.hypot(vx * CELL - x, vz * CELL - z) <= e4) lock[vz * V + vx] = 1; }
      return level;
    }
    // Level every planned plot (see buildSites 'plan'). Each one also sets how deep the rivers may cut round it: never
    // below its gentle bank, so the water runs round a plot instead of eating into it.
    _padSites() {
      const FL = this.floorH = new Float32Array(V * V).fill(-1e9);
      for (const s of this.sites) {
        if (!s.pad) continue;
        const q = s.pad; s.y = this.pad(s.x, s.z, q.R, q.blend, s.y, q.keepVeg, q.keepWet);
        const ext = q.R + q.blend + PAD_EXT, x0 = Math.max(0, Math.floor((s.x - ext) / CELL)), x1 = Math.min(V - 1, Math.ceil((s.x + ext) / CELL)), z0 = Math.max(0, Math.floor((s.z - ext) / CELL)), z1 = Math.min(V - 1, Math.ceil((s.z + ext) / CELL));
        for (let vz = z0; vz <= z1; vz++) for (let vx = x0; vx <= x1; vx++) { const d = Math.hypot(vx * CELL - s.x, vz * CELL - s.z); if (d > ext) continue; const f = s.y - 0.05 - PAD_K * Math.max(0, d - q.R), i = vz * V + vx; if (f > FL[i]) FL[i] = f; }
      }
    }

    _hydrology() {
      const H = this.H, W = this.W, n2 = CN * CN, w3 = [0, 0, 0], FL = this.floorH;
      const H16 = new Float32Array(n2), rain = new Float32Array(n2);
      for (let cz = 0; cz < CN; cz++) for (let cx = 0; cx < CN; cx++) {
        const vx = cx * CS, vz = cz * CS;
        H16[cz * CN + cx] = (H[(vz + 1) * V + vx + 1] + H[(vz + 1) * V + vx + 3] + H[(vz + 3) * V + vx + 1] + H[(vz + 3) * V + vx + 3] + H[(vz + 2) * V + vx + 2]) / 5;
        this.weightsAt((cx + 0.5) * CM, (cz + 0.5) * CM, w3);
        let rn = 0; for (let k = 0; k < this.nb; k++) rn += w3[k] * this.biomes[k].rain;
        rain[cz * CN + cx] = rn;
      }

      // Priority flood from the map edges and the sea: fills depressions and gives every cell a downhill route.
      const F = new Float32Array(n2), seen = new Uint8Array(n2), to = new Int32Array(n2).fill(-1), order = new Int32Array(n2);
      const heap = new Int32Array(n2); let hn = 0, on = 0;
      const push = c => {
        let i = hn++; heap[i] = c;
        while (i > 0) { const p = (i - 1) >> 1; if (F[heap[p]] <= F[heap[i]]) break; const t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; }
      };
      const pop = () => {
        const top = heap[0]; hn--;
        if (hn > 0) {
          heap[0] = heap[hn]; let i = 0;
          for (;;) {
            const l = 2 * i + 1, r = l + 1; let m = i;
            if (l < hn && F[heap[l]] < F[heap[m]]) m = l;
            if (r < hn && F[heap[r]] < F[heap[m]]) m = r;
            if (m === i) break;
            const t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m;
          }
        }
        return top;
      };
      const flood = () => {
        seen.fill(0); to.fill(-1); hn = 0; on = 0;
        for (let cz = 0; cz < CN; cz++) for (let cx = 0; cx < CN; cx++) {
          const c = cz * CN + cx;
          if (cx === 0 || cz === 0 || cx === CN - 1 || cz === CN - 1 || H16[c] < 0) { F[c] = H16[c]; seen[c] = 1; push(c); }
        }
        while (hn > 0) {
          const c = pop(); order[on++] = c;
          const cx = c % CN, cz = (c / CN) | 0;
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dz) continue;
            const nx = cx + dx, nz = cz + dz;
            if (nx < 0 || nz < 0 || nx >= CN || nz >= CN) continue;
            const n = nz * CN + nx;
            if (seen[n]) continue;
            seen[n] = 1; F[n] = Math.max(H16[n], F[c] + (dx && dz ? 0.0028 : 0.002)); to[n] = c; push(n);
          }
        }
      };
      // Visit each connected depression (a would-be lake): cb(cells, waterLevel, deepestCell).
      const mark = new Uint8Array(n2), stack = [];
      const basins = cb => {
        mark.fill(0);
        for (let c0 = 0; c0 < n2; c0++) {
          if (mark[c0] || F[c0] - H16[c0] <= 0.5) continue;
          const cells = []; let L = 1e9, pit = c0;
          stack.push(c0); mark[c0] = 1;
          while (stack.length) {
            const c = stack.pop(); cells.push(c);
            if (F[c] < L) L = F[c]; if (H16[c] < H16[pit]) pit = c;
            const cx = c % CN, cz = (c / CN) | 0;
            if (cx > 0) { const n = c - 1; if (!mark[n] && F[n] - H16[n] > 0.5) { mark[n] = 1; stack.push(n); } }
            if (cx < CN - 1) { const n = c + 1; if (!mark[n] && F[n] - H16[n] > 0.5) { mark[n] = 1; stack.push(n); } }
            if (cz > 0) { const n = c - CN; if (!mark[n] && F[n] - H16[n] > 0.5) { mark[n] = 1; stack.push(n); } }
            if (cz < CN - 1) { const n = c + CN; if (!mark[n] && F[n] - H16[n] > 0.5) { mark[n] = 1; stack.push(n); } }
          }
          cb(cells, L, pit);
        }
      };
      // Real valleys drain. Where a basin would fill deeper than a lake should be, cut an outlet gorge
      // from its lowest point through the ridge that dams it, then flood again.
      const H16o = new Float32Array(H16);
      for (let it = 0; it < 5; it++) {
        flood();
        if (it === 4) break;
        let cut = 0;
        basins((cells, L, pit) => {
          const hs = G.hashI(pit, 5, this.seed) / 4294967296;
          const cap = hs < 0.12 ? 7 + hs / 0.12 * 7 : 1.5 + ((hs * 7.31) % 1) * 3.0;
          if (L - H16[pit] <= cap + 0.5) return;
          let lv = H16[pit] + cap, k = to[pit];
          while (k >= 0 && F[k] >= lv) { lv -= 0.01; if (H16[k] > lv) H16[k] = lv; k = to[k]; }
          cut++;
        });
        if (!cut) break;
      }
      // Flow accumulation, upstream cells first.
      const acc = new Float32Array(rain);
      for (let k = on - 1; k >= 0; k--) { const c = order[k]; if (to[c] >= 0) acc[to[c]] += acc[c]; }

      // Lakes: what is left of the depressions. Dry-climate basins with no river feeding them stay dry.
      const lakeL = new Float32Array(n2).fill(NOWATER);
      basins((cells, L) => {
        let sumRain = 0, maxAcc = 0;
        for (const c of cells) { sumRain += rain[c]; if (acc[c] > maxAcc) maxAcc = acc[c]; }
        const meanRain = sumRain / cells.length;
        const thin = G.hashI(cells[0], 9, this.seed) / 4294967296;
        const keep = maxAcc >= RIVER_T || meanRain >= 1.2 || (meanRain >= 0.7 && cells.length >= 4 && thin < 0.45);
        if (keep) for (const c of cells) lakeL[c] = L;
      });
      // Apply lakes to the fine grid. Water spreads one coarse cell past the lake cells wherever the ground is
      // below the lake level (natural shallow shorelines); one cell further out, any ground still below the
      // level is raised into a low bank so water never ends in mid-air.
      const ring = lv => {
        const out = new Float32Array(n2).fill(NOWATER);
        for (let c = 0; c < n2; c++) {
          const L = lv[c]; if (L < NOWATER + 1) continue;
          const cx = c % CN, cz = (c / CN) | 0;
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx, nz = cz + dz;
            if (nx < 0 || nz < 0 || nx >= CN || nz >= CN) continue;
            const n = nz * CN + nx;
            if (lakeL[n] < NOWATER + 1 && lv !== lakeL && lv[n] > NOWATER + 1) continue;
            if (lakeL[n] < NOWATER + 1 && out[n] < L) out[n] = L;
          }
        }
        return out;
      };
      const ring1 = ring(lakeL), ring2 = ring(ring1), lake = new Uint8Array(V * V);
      for (let vz = 0; vz < V; vz++) for (let vx = 0; vx < V; vx++) {
        const c = Math.min(CN - 1, (vz / CS) | 0) * CN + Math.min(CN - 1, (vx / CS) | 0), i = vz * V + vx;

        if (lakeL[c] > NOWATER + 1) { W[i] = lakeL[c]; lake[i] = 1; }
        else if (ring1[c] > NOWATER + 1) { if (H[i] < ring1[c]) { W[i] = ring1[c]; lake[i] = 1; } }
        else if (ring2[c] > NOWATER + 1) { if (H[i] < ring2[c] + 0.12) H[i] = ring2[c] + 0.12; }
      }

      // Rivers: carve a channel along every cell with enough water flowing through it.
      const seed = this.seed, Nc = this.N.c;
      const px = c => ((c % CN) + 0.5 + (G.hashI(c, 1, seed) / 4294967296 - 0.5) * 0.6) * CM;
      const pz = c => (((c / CN) | 0) + 0.5 + (G.hashI(c, 2, seed) / 4294967296 - 0.5) * 0.6) * CM;
      let riverCells = 0;
      // Working up from the sea and the lakes, a river climbs gently (0.19: so it visibly runs downhill) and stays below
      // the ground until the ground has risen well above it, then steps up: there is a waterfall at that step. Most
      // steps are a few metres; where the land climbs steeply a single drop can be much bigger. Rivers are fewer and
      // wider than before (it takes more catchment to make one).
      const RT = RIVER_T * 1.8, RL = new Float32Array(n2).fill(NOWATER), falls = this.falls = [];
      const isRiver = c => c >= 0 && acc[c] >= RT && lakeL[c] < NOWATER + 1 && H16[c] >= 0;
      const outLevel = d => d < 0 ? NOWATER : lakeL[d] > NOWATER + 1 ? lakeL[d] : H16[d] < 0 ? 0 : RL[d] > NOWATER + 1 ? RL[d] : F[d] - 0.8;
      // (0.21) Where each river point lies: its jittered cell centre, then drawn toward the points above and below it
      // along the river, a few times over, so a river bends gently instead of following the cells' zigzag. A source,
      // a mouth and the meeting of two rivers stay put. The water is then drawn as curves through these points.
      const RX = new Float32Array(n2), RZ = new Float32Array(n2), up1 = new Int32Array(n2).fill(-1), sib = new Int32Array(n2).fill(-1);
      for (let c = 0; c < n2; c++) if (isRiver(c)) {
        RX[c] = px(c); RZ[c] = pz(c); const d = to[c];
        if (isRiver(d)) { sib[c] = up1[d]; up1[d] = c; }
      }
      for (let it = 0; it < 4; it++) {
        const nx = RX.slice(), nz = RZ.slice();
        for (let c = 0; c < n2; c++) {
          const b = up1[c], d = to[c]; if (b < 0 || sib[b] >= 0 || !isRiver(c) || !isRiver(d)) continue;   // (one river in, one out)
          nx[c] = (RX[b] + 2 * RX[c] + RX[d]) / 4; nz[c] = (RZ[b] + 2 * RZ[c] + RZ[d]) / 4;
        }
        RX.set(nx); RZ.set(nz);
      }
      const qx = c => isRiver(c) ? RX[c] : px(c), qz = c => isRiver(c) ? RZ[c] : pz(c);
      for (let k = 0; k < on; k++) {
        const c = order[k]; if (!isRiver(c)) continue;
        const d = to[c], Ld = outLevel(d), nat = F[c] - 0.8, step = 4 + (G.hashI(c, 7, seed) / 4294967296) * 3;
        if (Ld < NOWATER + 1 || nat - Ld < step) RL[c] = Ld < NOWATER + 1 ? nat : Ld + clamp((nat - Ld) * 0.35, 0.04, 0.35);
        else { RL[c] = nat; falls.push({ x: (qx(c) + qx(d)) / 2, z: (qz(c) + qz(d)) / 2, top: nat, bottom: Ld, dir: Math.atan2(qx(d) - qx(c), -(qz(d) - qz(c))), w: clamp(8 + Math.sqrt(acc[c] / RT) * 2.2, 8, 28) + 8 }); }          // (0.21: as wide as the water at the lip, hw + 4 each side)
      }
      // How a river is cut at a point: [half width, depth, how far the banks spread].
      const prm = c => {
        const a = acc[c], hw = clamp(8 + Math.sqrt(a / RT) * 2.2, 8, 28) / 2, ax = qx(c), az = qz(c);
        // Depth varies along the river so shallow fords appear between deeper pools.
        const ford = 0.45 + 0.55 * sm(-0.45, 0.25, Nc.n2(ax / 130 + 9.9, az / 130 + 2.2));
        const depth = clamp((0.3 + clamp((a - RIVER_T) / RIVER_T, 0, 1) * 0.5 + hw * 0.16) * ford, 0.3, 2.8);
        // Where the river was cut down through high ground (or lies well below it on a flat reach), the banks widen into a gorge.
        let bank = 7 + G.clamp(H16o[c] - F[c], 0, 45) * 0.9 + G.clamp(F[c] - 0.8 - RL[c], 0, 12) * 1.2;
        // Banks you can walk out of: wide enough for the climb they make, except the odd stretch of steep cut bank.
        { const rise = Math.max(H16o[c], F[c]) - (RL[c] - depth * 0.35), steep = G.hashI(c >> 3, 11, seed) / 4294967296 < 0.15; if (!steep) bank = Math.max(bank, clamp(rise * 2.6, 0, 70)); }
        return [hw, depth, bank];
      };
      // Cut one straight piece of river from (ax, az) to (bx, bz): water level s0 to s1, cut P0 to P1. Over a waterfall
      // the piece stops square at the lip (cut0 / cut1) instead of running on round the end.
      const piece = (ax, az, bx, bz, s0, s1, P0, P1, cut0, cut1) => {
        const ex = bx - ax, ez = bz - az, len2 = Math.max(1e-6, ex * ex + ez * ez), rad = Math.max(P0[0] + P0[2], P1[0] + P1[2]) + 2;
        const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - rad) / CELL)), x1 = Math.min(V - 1, Math.ceil((Math.max(ax, bx) + rad) / CELL));
        const z0 = Math.max(0, Math.floor((Math.min(az, bz) - rad) / CELL)), z1 = Math.min(V - 1, Math.ceil((Math.max(az, bz) + rad) / CELL));
        for (let vz = z0; vz <= z1; vz++) for (let vx = x0; vx <= x1; vx++) {
          const gx = vx * CELL, gz = vz * CELL, t0 = ((gx - ax) * ex + (gz - az) * ez) / len2;
          if ((cut0 && t0 < 0) || (cut1 && t0 > 1)) continue;
          const t = clamp(t0, 0, 1), ddx = gx - ax - ex * t, ddz = gz - az - ez * t, dist = Math.sqrt(ddx * ddx + ddz * ddz);
          const hw = lerp(P0[0], P1[0], t), depth = lerp(P0[1], P1[1], t), bank = lerp(P0[2], P1[2], t);
          if (dist > hw + bank + 2) continue;
          const surf = s0 + (s1 - s0) * t, i = vz * V + vx;
          let tgt;
          if (dist < hw) { const q = dist / hw; tgt = surf - depth * (0.35 + 0.65 * (1 - q * q)); }
          else { tgt = lerp(surf - depth * 0.35, H[i], sm(hw, hw + bank, dist)); }
          if (FL && tgt < FL[i]) tgt = FL[i];          // never into a site's plot or its bank
          if (H[i] > tgt) H[i] = tgt;
          if (dist < hw + 5 && W[i] < surf && !(FL && FL[i] > surf - 0.4)) W[i] = surf;          // (no water up a site's bank)
        }
      };
      // A curve from (ax, az) bending past (cx, cz) to (bx, bz), cut as a few straight pieces.
      const curve = (ax, az, cx, cz, bx, bz, s0, s1, P0, P1, cut0, cut1) => {
        const N = 4, at = u => [(1 - u) * (1 - u) * ax + 2 * u * (1 - u) * cx + u * u * bx, (1 - u) * (1 - u) * az + 2 * u * (1 - u) * cz + u * u * bz];
        const mix = (u) => [lerp(P0[0], P1[0], u), lerp(P0[1], P1[1], u), lerp(P0[2], P1[2], u)];
        for (let k = 0; k < N; k++) {
          const u0 = k / N, u1 = (k + 1) / N, A = at(u0), B = at(u1);
          piece(A[0], A[1], B[0], B[1], lerp(s0, s1, u0), lerp(s0, s1, u1), mix(u0), mix(u1), cut0 && k === 0, cut1 && k === N - 1);
        }
      };
      // Each river point: the curves arriving at it from the rivers above (from halfway along each, bending past this
      // point, to halfway on to the next), or a straight run from the point itself at a source; and where the next point
      // is a lake or the sea, a straight run on into it. Over a waterfall the level steps at the halfway point.
      const halfL = (c, d) => { const sc = RL[c], sd = Math.min(sc, outLevel(d)); return sc - sd > 2 ? [sc, sd, 1] : [(sc + sd) / 2, (sc + sd) / 2, 0]; };
      for (let k = on - 1; k >= 0; k--) {
        const c = order[k], d = to[c];
        if (d < 0 || !isRiver(c)) continue;
        riverCells++;
        const Pc = prm(c), sc = RL[c], sd = Math.min(sc, outLevel(d)), hc = halfL(c, d), mx = (qx(c) + qx(d)) / 2, mz = (qz(c) + qz(d)) / 2;
        if (up1[c] < 0) piece(qx(c), qz(c), mx, mz, sc, hc[0], Pc, Pc, false, !!hc[2]);
        for (let b = up1[c]; b >= 0; b = sib[b]) { const hb = halfL(b, c); curve((qx(b) + qx(c)) / 2, (qz(b) + qz(c)) / 2, qx(c), qz(c), mx, mz, hb[1], hc[0], prm(b), Pc, !!hb[2], !!hc[2]); }
        if (!isRiver(d)) piece(mx, mz, qx(d), qz(d), hc[1], sd, Pc, Pc, !!hc[2], false);
      }
      // (0.19) The pool below a fall lies at its own level right up to the fall: none of the water from the reach above
      // spills past the lip or round its sides, so the drop is one clean step.
      for (const f of falls) {
        const dx = Math.sin(f.dir), dz = -Math.cos(f.dir), R = f.w + 12;
        const x0 = Math.max(0, Math.floor((f.x - R) / CELL)), x1 = Math.min(V - 1, Math.ceil((f.x + R) / CELL)), z0 = Math.max(0, Math.floor((f.z - R) / CELL)), z1 = Math.min(V - 1, Math.ceil((f.z + R) / CELL));
        for (let vz = z0; vz <= z1; vz++) for (let vx = x0; vx <= x1; vx++) {
          const i = vz * V + vx, ax = vx * CELL - f.x, az = vz * CELL - f.z, al = ax * dx + az * dz;
          if (al > 0.5 && Math.hypot(ax, az) < R && W[i] > f.bottom + 0.3) W[i] = f.bottom;
        }
        // and upper water left standing over ground carved out for the pool, right beside the lower water, goes: it
        // joins the pool if its ground is that low, else that spot is dry (no hanging sheet of water round the lip)
        const drop = [];
        for (let vz = Math.max(1, z0); vz <= Math.min(V - 2, z1); vz++) for (let vx = Math.max(1, x0); vx <= Math.min(V - 2, x1); vx++) {
          const i = vz * V + vx; if (W[i] < f.bottom + 0.3 || W[i] - H[i] < 2 || Math.hypot(vx * CELL - f.x, vz * CELL - f.z) > R) continue;
          let low = false; for (let oz = -1; oz <= 1 && !low; oz++) for (let ox = -1; ox <= 1; ox++) { const wn = W[i + oz * V + ox]; if (wn > NOWATER + 1 && wn < W[i] - 1.5) { low = true; break; } }
          if (low) drop.push(i);
        }
        for (const i of drop) W[i] = H[i] < f.bottom - 0.1 ? f.bottom : NOWATER;
      }
      this._evenWater(lake, FL);
      this.stats = { riverCells, lakeCells: 0 };
      for (let c = 0; c < n2; c++) if (lakeL[c] > NOWATER + 1) this.stats.lakeCells++;
    }

    // (0.20) Water only steps down at a real waterfall. Where two waters meet at different levels anywhere else (a lake
    // beside the river below it, two reaches overlapping at a bend), the upper water joins the lower if the ground
    // there is low enough, else that spot is dry; small steps in a river are smoothed out up the stream, the bed dug
    // down with the water so it keeps its depth. Then the bank just past a river is raised where it would sit below the
    // water (a sheet of water hanging in the air).
    _evenWater(lake, FL) {
      const W = this.W, H = this.H, n = V * V, N4 = [1, -1, V, -V], N8 = [1, -1, V, -V, V + 1, V - 1, -V + 1, -V - 1];
      const zone = new Uint8Array(n);                                  // round each real fall: left as the falls pass made it
      for (const f of this.falls) {
        const R = f.w + 12, x0 = Math.max(0, Math.floor((f.x - R) / CELL)), x1 = Math.min(V - 1, Math.ceil((f.x + R) / CELL)), z0 = Math.max(0, Math.floor((f.z - R) / CELL)), z1 = Math.min(V - 1, Math.ceil((f.z + R) / CELL));
        for (let vz = z0; vz <= z1; vz++) for (let vx = x0; vx <= x1; vx++) if (Math.hypot(vx * CELL - f.x, vz * CELL - f.z) < R) zone[vz * V + vx] = 1;
      }
      const inner = i => { const x = i % V; return x > 0 && x < V - 1 && i >= V && i < n - V; };
      const list = []; for (let i = 0; i < n; i++) if (W[i] > NOWATER + 1 && W[i] !== 0 && !zone[i] && inner(i)) list.push(i);
      // big steps: join the lower water or go dry
      for (let pass = 0, ch = 1; ch && pass < 30; pass++) {
        ch = 0;
        for (const i of list) {
          if (W[i] < NOWATER + 1) continue;
          let low = 1e9; for (const d of N8) { const b = W[i + d]; if (b > NOWATER + 1 && b < low) low = b; }
          if (W[i] - low > 1.2) { W[i] = H[i] < low - 0.1 ? low : NOWATER; ch = 1; }
        }
      }
      // small steps: no more than 0.12 m above any river neighbour (3% slope); lakes stay flat
      const LIM = 0.12, h0 = Float32Array.from(list, i => W[i] - H[i]);
      for (let pass = 0, ch = 1; ch && pass < 80; pass++) {
        ch = 0;
        for (const i of list) {
          if (lake[i] || W[i] < NOWATER + 1) continue;
          let low = 1e9; for (const d of N4) { const b = W[i + d]; if (b > NOWATER + 1 && b < low) low = b; }
          if (W[i] > low + LIM + 1e-4) { W[i] = low + LIM; ch = 1; }
        }
      }
      list.forEach((i, k) => {
        if (W[i] < NOWATER + 1 || h0[k] <= 0) return;                 // (dry, or a bank point the water only reaches past)
        const want = W[i] - h0[k]; if (H[i] > want) H[i] = Math.max(want, FL ? FL[i] : -1e9);
      });
      // the bank one point past a river's edge never lies below its water; a lake's edge point beside low ground becomes
      // a dry lip just above the lake, so the lake ends at a rim instead of hanging over the drop
      const lip = [];
      for (const i of list) {
        if (W[i] < NOWATER + 1 || W[i] - H[i] < 0.05) continue;
        for (const d of N4) {
          const j = i + d; if (W[j] > NOWATER + 1 || zone[j] || H[j] >= W[i] - 0.3 || (FL && FL[j] > -1e8)) continue;
          if (lake[i]) { lip.push(i); break; }
          if (W[i] - H[j] < 4) H[j] = W[i] + 0.12;
        }
      }
      for (const i of lip) { H[i] = Math.max(H[i], W[i] + 0.12); W[i] = NOWATER; }
    }

    // Steep hillsides eased a little: wherever the ground between two neighbouring points climbs steeper than you can walk
    // but not so steep it is a true cliff, a little earth is moved from the top to the bottom. Real cliffs stay.
    // No high country: land more than about 45 m above the middle height of the map is pressed down, gently at first
    // and more firmly the higher it goes, so big hills stay but no peak or ridge towers over the rest.
    _capHeights() {
      const H = this.H, n = V * V, s = [];
      for (let i = 0; i < n; i += 37) if (H[i] > 1) s.push(H[i]);
      if (!s.length) return; s.sort((a, b) => a - b);
      const mid = s[(s.length / 2) | 0], cap = mid + 45, soft = 20;
      for (let i = 0; i < n; i++) { const h = H[i]; if (h > cap - soft) { const e = h - (cap - soft); H[i] = cap - soft + soft * (1 - Math.exp(-e / soft)) + Math.max(0, e - soft * 3) * 0.06; } }
    }
    _soften() {
      const H = this.H, n = V, WALK = 0.8 * CELL, CLIFF = 2.2 * CELL;
      for (let pass = 0; pass < 3; pass++) for (let z = 1; z < n - 1; z++) for (let x = 1; x < n - 1; x++) {
        const i = z * n + x;
        for (const j of [i + 1, i + n]) { const d = H[i] - H[j], a = Math.abs(d); if (a <= WALK || a >= CLIFF) continue; const m = (a - WALK) * 0.25 * Math.sign(d); H[i] -= m; H[j] += m; }
      }
    }
    // Swamp: wherever the ground dips below the water table it is flooded, knee to waist deep, except on roads and at sites.
    _swampWater() {
      const k = this.chain.indexOf('swamp'); if (k < 0) return;
      const H = this.H, W = this.W, w3 = [0, 0, 0], lvl0 = G.BIOMES.swamp.wetLevel, sites = this.sites || [];
      for (let iz = 0; iz < V; iz++) for (let ix = 0; ix < V; ix++) {
        const x = ix * CELL, z = iz * CELL, i = iz * V + ix;
        this.weights(this._cv(this.climC, x, z), w3); if (w3[k] < 0.55 || this.roadMask[i] > 20) continue;
        let near = false; for (const s of sites) { const dx = s.x - x, dz = s.z - z; if (dx * dx + dz * dz < ((s.r || 12) + 10) * ((s.r || 12) + 10)) { near = true; break; } }
        if (near) continue;
        const lvl = lvl0 + this.N.b.n2(x / 800 + 3.3, z / 800 + 9.9) * 0.4;
        if (H[i] < lvl && W[i] < H[i]) { H[i] = Math.max(H[i], lvl - 0.8); W[i] = lvl; }
      }
    }
    _finishWater() {
      const H = this.H, W = this.W, n = V * V;
      if (this.hasCoast) for (let i = 0; i < n; i++) if (H[i] < 0.6 && W[i] < 0) W[i] = 0;
      this._swampWater();
      const wet = this.wet = new Uint8Array(n);
      for (let i = 0; i < n; i++) wet[i] = W[i] > H[i] + 0.03 ? 1 : 0;
      // Moisture: how close a place is to water, blurred out over a few dozen metres.
      let a = new Float32Array(CN * CN), b = new Float32Array(CN * CN);
      for (let cz = 0; cz < CN; cz++) for (let cx = 0; cx < CN; cx++) {
        let s = 0;
        for (let dz = 0; dz < CS; dz++) for (let dx = 0; dx < CS; dx++) s += wet[(cz * CS + dz) * V + cx * CS + dx];
        a[cz * CN + cx] = s > 0 ? 1 : 0;
      }
      for (let pass = 0; pass < 3; pass++) {
        for (let cz = 0; cz < CN; cz++) for (let cx = 0; cx < CN; cx++) {
          let s = 0, c = 0;
          for (let d = -2; d <= 2; d++) { const x = cx + d; if (x >= 0 && x < CN) { s += a[cz * CN + x]; c++; } }
          b[cz * CN + cx] = s / c;
        }
        for (let cz = 0; cz < CN; cz++) for (let cx = 0; cx < CN; cx++) {
          let s = 0, c = 0;
          for (let d = -2; d <= 2; d++) { const z = cz + d; if (z >= 0 && z < CN) { s += b[z * CN + cx]; c++; } }
          a[cz * CN + cx] = s / c;
        }
      }
      for (let i = 0; i < a.length; i++) a[i] = Math.min(1, a[i] * 2.2);
      this.moist = a;
    }

    _chunkBounds() {
      const H = this.H, NC = G.NCH, CH = G.CH;
      this.cMin = new Float32Array(NC * NC); this.cMax = new Float32Array(NC * NC);
      for (let cz = 0; cz < NC; cz++) for (let cx = 0; cx < NC; cx++) {
        let mn = 1e9, mx = -1e9;
        for (let z = cz * CH; z <= cz * CH + CH; z++) for (let x = cx * CH; x <= cx * CH + CH; x++) {
          const h = H[z * V + x]; if (h < mn) mn = h; if (h > mx) mx = h;
        }
        this.cMin[cz * NC + cx] = mn; this.cMax[cz * NC + cx] = mx;
      }
    }

    // How well the ground at a point takes a footprint: 0 = not at all (rock, water, steep), 1 = snow, sand or mud.
    softAt(x, z) {
      const h = this.heightAt(x, z); if (this.waterAt(x, z) > h - 0.02 || this.slopeAt(x, z) > 0.9) return 0;
      if (this.roadMask[Math.min(V - 1, (z / CELL + 0.5) | 0) * V + Math.min(V - 1, (x / CELL + 0.5) | 0)] > 120) return 0.6;
      const w = this._w; this.weightsAt(x, z, w); let s = 0;
      for (let k = 0; k < this.nb; k++) { const id = this.chain[k]; s += w[k] * (id === 'desert' || id === 'tundra' ? 1 : id === 'swamp' ? 0.9 : id === 'moor' ? 0.7 : id === 'terraces' ? 0.7 : id === 'snow' ? (h > 135 ? 1 : 0.5) : id === 'badlands' ? 0.6 : id === 'coast' ? (h < 3.5 ? 1 : 0.4) : id === 'jungle' ? 0.6 : id === 'savannah' ? 0.5 : 0.35); }
      return this.moistAt(x, z) > 0.4 ? Math.max(s, 0.9) : s;
    }

    // Height of the ground or of any floor, deck or roof under a point, for something whose base is near y.
    floorAt(x, z, y) {
      let f = this.heightAt(x, z);
      const bl = this.solidGrid.get(((z / 16) | 0) * G.GW + ((x / 16) | 0));
      if (bl) {
        const S = this.solids;
        for (let q = 0; q < bl.length; q++) {
          const o = bl[q], top = S[o + 7]; if (top <= f || y < top - 0.5) continue;
          const dx = x - S[o], dz = z - S[o + 1], c = S[o + 4], s = S[o + 5];
          if (Math.abs(dx * c + dz * s) <= S[o + 2] && Math.abs(-dx * s + dz * c) <= S[o + 3]) f = top;
        }
      }
      return f;
    }

    // Line of sight between two points: blocked by terrain and by walls, not by vegetation.
    // Is the straight line from a to b clear of the ground and anything solid? Fences count as clear here; losK says how well.
    los(ax, ay, az, bx, by, bz) { return this.losK(ax, ay, az, bx, by, bz) > 0; }
    // How clearly a to b can be seen: 0 = blocked, 1 = clear, less for each fence the line passes through.
    losK(ax, ay, az, bx, by, bz) {
      const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dz), n = Math.max(2, Math.ceil(d / 3));
      for (let i = 1; i < n; i++) { const t = i / n; if (ay + dy * t < this.heightAt(ax + dx * t, az + dz * t) + 0.15) return 0; }
      const S = this.solids, g = this.solidGrid; let k = 1;
      if (!this._seen || this._seen.length < S.length / 8) { this._seen = new Uint32Array(S.length / 8 + 1); this._stamp = 0; }
      // checked every 4 m so that no 16 m cell the line crosses is ever skipped
      const stamp = ++this._stamp, seen = this._seen, m = Math.max(1, Math.ceil(d / 4));
      for (let i = 0; i <= m; i++) {
        const t = i / m, bl = g.get((((az + dz * t) / 16) | 0) * G.GW + (((ax + dx * t) / 16) | 0));
        if (!bl) continue;
        for (let q = 0; q < bl.length; q++) {
          const o = bl[q]; if (seen[o >> 3] === stamp) continue; seen[o >> 3] = stamp;
          const fl = this.sflag ? this.sflag[o >> 3] : 0;
          if (fl & 1) continue;                    // glass: you can see through it
          const c = S[o + 4], s = S[o + 5], px = ax - S[o], pz = az - S[o + 1], qx = bx - S[o], qz = bz - S[o + 1];
          const p0x = px * c + pz * s, p0z = -px * s + pz * c, ex = (qx * c + qz * s) - p0x, ez = (-qx * s + qz * c) - p0z;
          let t0 = 0, t1 = 1, ok = true;
          const slab = (p, e, lo, hi) => { if (Math.abs(e) < 1e-9) { if (p < lo || p > hi) ok = false; return; } let u0 = (lo - p) / e, u1 = (hi - p) / e; if (u0 > u1) { const k = u0; u0 = u1; u1 = k; } if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1; if (t0 > t1) ok = false; };
          slab(p0x, ex, -S[o + 2], S[o + 2]); if (ok) slab(ay, dy, S[o + 6], S[o + 7]); if (ok) slab(p0z, ez, -S[o + 3], S[o + 3]);
          if (ok) { if (fl & 32) { k *= 0.55; continue; } return 0; }
        }
      }
      return k;
    }

    // How far a light shines from a point along a direction (of length 1) before a wall or the ground stops it, up to L.
    // Glass and fences let it through.
    reach(x, y, z, dx, dy, dz, L) {
      let best = L; for (let s = 1; s < L; s += 1.5) if (y + dy * s < this.heightAt(x + dx * s, z + dz * s)) { best = s; break; }
      const S = this.solids, g = this.solidGrid, m = Math.max(1, Math.ceil(best / 4)); let last = null;
      for (let i = 0; i <= m; i++) {
        const t = best * i / m, bl = g.get((((z + dz * t) / 16) | 0) * G.GW + (((x + dx * t) / 16) | 0)); if (!bl || bl === last) continue; last = bl;
        for (let q = 0; q < bl.length; q++) {
          const o = bl[q], rx = x - S[o], rz = z - S[o + 1], hx = S[o + 2], hz = S[o + 3], rr = hx + hz + best; if (rx > rr || rx < -rr || rz > rr || rz < -rr) continue;
          if (this.sflag && (this.sflag[o >> 3] & 33)) continue;
          const c = S[o + 4], s = S[o + 5], px = rx * c + rz * s, pz = -rx * s + rz * c, ex = dx * c + dz * s, ez = -dx * s + dz * c; let t0 = 0, t1 = best, u0, u1;
          if (Math.abs(ex) < 1e-9) { if (px < -hx || px > hx) continue; } else { u0 = (-hx - px) / ex; u1 = (hx - px) / ex; if (u0 > u1) { const k = u0; u0 = u1; u1 = k; } if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1; if (t0 > t1) continue; }
          if (Math.abs(ez) < 1e-9) { if (pz < -hz || pz > hz) continue; } else { u0 = (-hz - pz) / ez; u1 = (hz - pz) / ez; if (u0 > u1) { const k = u0; u0 = u1; u1 = k; } if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1; if (t0 > t1) continue; }
          if (Math.abs(dy) < 1e-9) { if (y < S[o + 6] || y > S[o + 7]) continue; } else { u0 = (S[o + 6] - y) / dy; u1 = (S[o + 7] - y) / dy; if (u0 > u1) { const k = u0; u0 = u1; u1 = k; } if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1; if (t0 > t1) continue; }
          if (t0 < best) best = t0;
        }
      }
      return best;
    }

    isLand(x, z, maxSlope) {
      return this.waterRaw(x, z) < this.heightAt(x, z) - 0.2 && this.slopeAt(x, z) < maxSlope;
    }

    _placeSpawn() {
      const r = G.rng(this.seed ^ 0xA5A5F00D), w3 = [0, 0, 0];
      let sx = G.WORLD / 2, sz = G.WORLD / 2;
      // Insert on open ground well away from any site, and a long way from the compound.
      const clearOf = (x, z, pad) => { for (const s of this.sites) if (Math.hypot(s.x - x, s.z - z) < s.r + (s.type === 'compound' ? pad * 4 : pad)) return false; return true; };
      const clearVeg = (x, z, R) => {
        for (let vz = Math.max(0, Math.floor((z - R) / CELL)); vz <= Math.min(V - 1, Math.ceil((z + R) / CELL)); vz++)
          for (let vx = Math.max(0, Math.floor((x - R) / CELL)); vx <= Math.min(V - 1, Math.ceil((x + R) / CELL)); vx++)
            if (Math.hypot(vx * CELL - x, vz * CELL - z) < R) this.clear[vz * V + vx] = 255;
      };
      // (Drop zones are placed further down, once the hideout and the two lead sites are known.)
      const names = ['ALPHA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECHO'], zones = this.dropZones = [];
      // Staging area: a flat spot outside the mission area where the helicopter picks you up.
      this.staging = null;
      const base = this.sites.find(s => s.type === 'base'); if (base) { this.staging = { x: base.x, z: base.z, base }; clearVeg(base.x, base.z, 16); }
      for (let k = 0; k < 500 && !this.staging; k++) {
        const side = (r() * 4) | 0, t = 0.12 + r() * 0.76, d = 90 + r() * 250;
        const ac = G.M0 + t * (G.M1 - G.M0), x = side === 0 ? G.M0 - d : side === 1 ? G.M1 + d : ac, z = side === 2 ? G.M0 - d : side === 3 ? G.M1 + d : ac;
        if (this.isLand(x, z, 0.15) && this.survey(x, z, 13) < 3) { this.staging = { x, z }; clearVeg(x, z, 15); }
      }
      // The target: who they are and roughly where they were last seen.
      const pick = a => a[(r() * a.length) | 0];
      const HABITS = ['Moves between hideouts every few hours.', 'Rarely leaves the main hideout.', 'Travels slowly along the roads with a large escort.', 'Keeps to one camp and posts lookouts.'], mode = (r() * 4) | 0;
      const comp =this.sites.find(s => s.type === 'compound'), camps = this.sites.filter(s => s.type === 'camp');
      const hide = (comp && (this.tier >= 3 || r() < 0.7) ? comp : pick(camps)) || comp || { x: sx, z: sz, type: 'camp' };
      this.target = {
        codename: pick(['GREY', 'RED', 'IRON', 'PALE', 'BLACK', 'SILENT', 'BRASS', 'HOLLOW']) + ' ' + pick(['JACKAL', 'MAGPIE', 'SHRIKE', 'HERON', 'MASTIFF', 'LOCUST', 'ADDER', 'CORMORANT']),
        name: pick(['Anton', 'Marek', 'Idris', 'Tomas', 'Samir', 'Viktor', 'Rafael', 'Dario']) + ' ' + pick(['Vasko', 'Rhun', 'Okoro', 'Brandt', 'Halvar', 'Castel', 'Demir', 'Sorin']),
        role: pick(['former army colonel', 'arms broker', 'militia commander', 'smuggling financier', 'deserter turned warlord', 'bomb-maker']),
        militia: 14 + ((r() * 26) | 0),
        habit: HABITS[mode], mode, look: 'a pale coat and a red beret',
        site: hide, area: { x: hide.x + (r() - 0.5) * 600, z: hide.z + (r() - 0.5) * 600, r: 480 }
      };
      if (this.opts.target) Object.assign(this.target, this.opts.target);          // a story target: their own name and look
      // Where a story target hides fits who they are: the banker in the town, the smuggler at the harbour, and so on.
      if (this.target.hideAt) { const want = this.sites.filter(s => s.type === this.target.hideAt); if (want.length) { this.target.site = want[(r() * want.length) | 0]; } }
      const hideS = this.target.site;
      // The two lead sites the briefing marks: guarded places far from the hideout, well apart. Either one starts the
      // chain of clues that ends at the hideout.
      { const OK = { camp: 1, checkpoint: 1, depot: 1, roadblock: 1, tower: 1, town: 1, factory: 1, harbour: 1, dam: 1, airfield: 1, village: 1 };
        const inA = s => s.x > G.M0 + 200 && s.x < G.M1 - 200 && s.z > G.M0 + 200 && s.z < G.M1 - 200, dH = s => Math.hypot(s.x - hideS.x, s.z - hideS.z);
        const C = this.sites.filter(s => OK[s.type] && s !== hideS && inA(s) && dH(s) > 400).sort((a, b) => dH(b) - dH(a));
        // The leads sit a fair way out from the hideout, both on the same side of it, so the trail runs one way only.
        const k = Math.min(1, Math.max(0.55, this.areaK || 1));
        const mid = C.filter(s => dH(s) > 1200 * k && dH(s) < 2700 * k), far = mid.length >= 2 ? mid : C.slice(0, Math.max(2, Math.ceil(C.length * 0.45))); let A = far[(r() * far.length) | 0];
        const dAB = s => Math.hypot(s.x - A.x, s.z - A.z), near = C.filter(s => s !== A && dAB(s) > 350 * k && dAB(s) < 1300 * k && Math.abs(dH(s) - dH(A)) < 700 * k).sort((a, b) => dAB(a) - dAB(b));
        // (a story job can set what the first lead is: the farm where the meeting is meant to be)
        if (this.opts.lead) { const want = this.sites.find(s => s.type === this.opts.lead && s !== hideS); if (want) { A = want; near.length = 0; for (const s of C) if (s !== A && dAB(s) > 350 * k && dAB(s) < 1300 * k) near.push(s); near.sort((a, b) => dAB(a) - dAB(b)); } }
        const B = near[0] || far.filter(s => s !== A).sort((a, b) => dAB(a) - dAB(b))[0] || C.find(s => s !== A);
        this.leads = [A, B].filter(Boolean); this.chainPool = C; }
      // Drop zones: flat open ground away from every site. The first two are a short walk from each lead; the rest are
      // spread about the map for getting out.
      { const k = Math.min(1, Math.max(0.55, this.areaK || 1));
        const fits = (x, z, pass) => this.isLand(x, z, 0.2) && this.survey(x, z, 10) <= (pass ? 4.5 : 2.6) && clearOf(x, z, (pass ? 120 : 250) * k) && zones.every(q => Math.hypot(q.x - x, q.z - z) > (pass ? 450 : 800) * k) && x > G.M0 + 200 && x < G.M1 - 200 && z > G.M0 + 200 && z < G.M1 - 200;
        for (const L of this.leads) for (let pass = 0, done = false; pass < 2 && !done; pass++) for (let it = 0; it < 600 && !done; it++) {
          const a = r() * 6.283, d = (450 + r() * 450) * k, x = L.x + Math.sin(a) * d, z = L.z + Math.cos(a) * d;
          if (Math.hypot(x - hideS.x, z - hideS.z) < 900 * k || !fits(x, z, pass)) continue;
          zones.push({ x, z, name: 'LZ ' + names[zones.length], yaw: Math.atan2(L.x - x, -(L.z - z)) }); done = true;
        }
        for (let pass = 0; pass < 2 && zones.length < 5; pass++) for (let k = 0; k < 1500 && zones.length < 5; k++) {
          const x = G.M0 + 260 + r() * (G.M1 - G.M0 - 520), z = G.M0 + 260 + r() * (G.M1 - G.M0 - 520);
          if (fits(x, z, pass)) zones.push({ x, z, name: 'LZ ' + names[zones.length], yaw: Math.atan2(G.WORLD / 2 - x, -(G.WORLD / 2 - z)) });
        }
        if (!zones.length) zones.push({ x: sx, z: sz, name: 'LZ ALPHA', yaw: 0 });
        for (const q of zones) clearVeg(q.x, q.z, 11);
        this.spawn = { x: zones[0].x, z: zones[0].z, yaw: zones[0].yaw }; }
      this.target.tells = null;          // no tell-tale mast, smoke or generator any more: the clue chain finds the hideout
      // The trail. The target was last seen some hours ago, one to two kilometres from where they are now.
      // Between there and the hideout they camped twice; the second camp is still warm.
      const inArea = (x, z, pad) => x > G.M0 + pad && x < G.M1 - pad && z > G.M0 + pad && z < G.M1 - pad;
      let S = null;
      for (let k = 0; k < 600 && !S && false; k++) {          // the old trail from a last sighting is gone: the clue chain replaced it
        const a = r() * 6.283, d = (k < 400 ? 1100 : 700) + r() * 800, x = hide.x + Math.sin(a) * d, z = hide.z + Math.cos(a) * d;
        if (inArea(x, z, 200) && this.isLand(x, z, 0.3) && clearOf(x, z, 150)) S = { x, z };
      }
      if (S) {
        const dx = hide.x - S.x, dz = hide.z - S.z, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, camps = [];
        for (const f of [0.36, 0.7]) for (let k = 0; k < 40; k++) {
          const side = (r() - 0.5) * 420, along = len * f + (r() - 0.5) * 160, x = S.x + ux * along - uz * side, z = S.z + uz * along + ux * side;
          if (!inArea(x, z, 120) || !this.isLand(x, z, 0.25) || this.survey(x, z, 6) > 3 || !clearOf(x, z, 80)) continue;
          camps.push({ x, z, warm: f > 0.5 }); break;
        }
        const end = { x: hide.x - ux * ((hide.r || 12) + 14), z: hide.z - uz * ((hide.r || 12) + 14) };
        this.trail = { pts: [S].concat(camps, [end]), camps, party: mode === 2 ? 5 : 3, hours: 10 + ((r() * 5) | 0) };
        this.target.area = { x: S.x + (r() - 0.5) * 160, z: S.z + (r() - 0.5) * 160, r: 300 };
        for (const c of camps) G.buildTrailCamp(this, c.x, c.z, c.warm);
      } else this.trail = null;
      // Natural landmarks: a few oversized trees or rock pillars that stand out from far away.
      this.landmarks = [];
      for (let k = 0; k < 500 && this.landmarks.length < 5; k++) {
        const x = G.M0 + 150 + r() * (G.M1 - G.M0 - 300), z = G.M0 + 150 + r() * (G.M1 - G.M0 - 300), sc = 0.85 + r() * 0.3;
        if (!this.isLand(x, z, 0.22) || !clearOf(x, z, 40)) continue;
        let ok = true;
        for (const l of this.landmarks) if (Math.hypot(l.x - x, l.z - z) < 800) ok = false;
        if (!ok) continue;
        this.weightsAt(x, z, w3);
        let bi = 0; for (let q = 1; q < this.nb; q++) if (w3[q] > w3[bi]) bi = q;
        const L = this.biomes[bi].landmark || LANDMARK[this.chain[bi]];
        this.landmarks.push({ t: L[0], x, z, s: L[1] * sc });
      }
    }

    // Top-down paper map of the whole region.
    _makeMap(size) {
      const cv = document.createElement('canvas'); cv.width = cv.height = size;
      const ctx = cv.getContext('2d'), img = ctx.createImageData(size, size), d = img.data;
      const H = this.H, col = [0, 0, 0], k = G.SIZE / size;
      const hAt = (px, py) => H[Math.min(V - 1, Math.round(py * k)) * V + Math.min(V - 1, Math.round(px * k))];
      for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
        const ix = clamp(Math.round(px * k), 1, V - 2), iz = clamp(Math.round(py * k), 1, V - 2), i = iz * V + ix, h = H[i];
        let r, g, b;
        if (this.wet[i] || this.wet[i + 1] || this.wet[i + V]) { r = 92; g = 116; b = 124; }
        else {
          this.groundColor(ix, iz, col);
          const sh = 1 + clamp(((H[i + 1] - H[i - 1]) + (H[i + V] - H[i - V])) / (2 * CELL) * 0.55, -0.4, 0.4);
          r = col[0] * sh; g = col[1] * sh; b = col[2] * sh;
          const hb = Math.floor(h / 25);
          if (px > 0 && py > 0 && (Math.floor(hAt(px - 1, py) / 25) !== hb || Math.floor(hAt(px, py - 1) / 25) !== hb)) { r *= 0.78; g *= 0.78; b *= 0.78; }
        }
        const o = (py * size + px) * 4;
        d[o] = r * 0.8 + 196 * 0.2; d[o + 1] = g * 0.8 + 186 * 0.2; d[o + 2] = b * 0.8 + 158 * 0.2; d[o + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return cv;
    }
  };
})(window.G);
