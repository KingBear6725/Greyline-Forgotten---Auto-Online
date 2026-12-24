'use strict';
// Greyline - the man-made world: where sites go, roads and footpaths, bridges, buildings and their lights.
(function (G) {
  const { sm, lerp, clamp } = G;
  const V = G.V, CELL = G.CELL, CN = G.CN, CM = G.CM, CS = G.CS;
  const NOOPT = {}, SIDE = [0.88, 0.76, 0.94, 0.82], USE = { shop: 1, pub: 1, church: 1, harbor: 1 };

  const C = {
    canvas: [86, 92, 66], canvasD: [70, 76, 56], sandbag: [150, 138, 104], crate: [112, 96, 68], concrete: [140, 138, 130], metal: [98, 104, 104],
    wood: [98, 80, 58], dark: [70, 58, 46], stone: [150, 146, 136], pane: [150, 128, 88], fire: [255, 170, 70], red: [255, 70, 50],
    plank: [128, 108, 80], bed: [120, 116, 100], drum: [96, 74, 58], lamp: [200, 180, 130], ash: [60, 58, 54]
  };
  // Buildings are made from what each biome has to hand.
  const STYLE = {
    desert: { wall: [180, 150, 112], trim: [150, 122, 90], roof: 'flat', roofCol: [168, 140, 104], floor: [150, 128, 100] },
    badlands: { wall: [170, 128, 96], trim: [140, 104, 80], roof: 'flat', roofCol: [158, 120, 92], floor: [140, 110, 88] },
    savannah: { wall: [164, 124, 88], trim: [120, 92, 66], roof: 'thatch', roofCol: [156, 134, 84], floor: [140, 112, 84] },
    plains: { wall: [182, 176, 156], trim: [110, 90, 70], roof: 'gable', roofCol: [124, 78, 60], floor: [120, 104, 84] },
    forest: { wall: [112, 86, 62], trim: [80, 62, 46], roof: 'gable', roofCol: [72, 66, 60], floor: [104, 86, 64] },
    snow: { wall: [94, 74, 58], trim: [66, 52, 42], roof: 'gable', roofCol: [212, 216, 222], floor: [100, 84, 66], steep: 1 },
    jungle: { wall: [132, 114, 76], trim: [92, 76, 52], roof: 'thatch', roofCol: [140, 126, 78], floor: [120, 100, 70], stilts: 1 },
    coast: { wall: [198, 192, 178], trim: [100, 104, 108], roof: 'gable', roofCol: [98, 106, 112], floor: [130, 118, 98] },
    swamp: { wall: [110, 92, 66], trim: [76, 62, 44], roof: 'thatch', roofCol: [118, 108, 70], floor: [100, 84, 60], stilts: 1 },
    tundra: { wall: [104, 96, 88], trim: [70, 64, 58], roof: 'gable', roofCol: [200, 206, 214], floor: [104, 92, 78], steep: 1 },
    terraces: { wall: [196, 184, 160], trim: [96, 70, 50], roof: 'gable', roofCol: [70, 74, 80], floor: [128, 110, 86], steep: 1 },
    moor: { wall: [128, 124, 116], trim: [74, 70, 66], roof: 'gable', roofCol: [78, 82, 88], floor: [110, 98, 82], steep: 1 }          // grey stone under slate
  };
  const MIL = { wall: C.concrete, trim: C.metal, roof: 'flat', roofCol: [120, 120, 114], floor: [110, 108, 102] };
  // What each colour in the builder's palette is made of, for the surface detail the renderer paints on it:
  // 1 brick, 2 boards, 3 corrugated sheet, 4 blockwork, 5 roof tiles, 6 stone, 7 plaster, earth or cloth.
  // (Carried in the vertex alpha below the glow range. The Detail setting turns it off, or draws it further out.)
  const MAT = new Map([[C.wood, 2], [C.plank, 2], [C.crate, 2], [C.drum, 3], [C.stone, 6], [C.concrete, 4], [C.metal, 3], [C.sandbag, 7], [C.canvas, 7], [C.canvasD, 7]]);
  for (const k in STYLE) { const s = STYLE[k], wood = k === 'forest' || k === 'snow' || k === 'jungle' || k === 'swamp' || k === 'tundra'; MAT.set(s.wall, wood ? 2 : k === 'plains' ? 1 : k === 'moor' ? 6 : 7); MAT.set(s.roofCol, s.roof === 'flat' ? 4 : s.roof === 'thatch' ? 7 : k === 'plains' || k === 'terraces' ? 5 : 3); MAT.set(s.floor, 2); }
  MAT.set(MIL.roofCol, 3); MAT.set(MIL.floor, 4);
  const matE = col => (G.settings && G.settings.detail === 0) ? 0 : (MAT.get(col) || 0) * 8;
  G.SITE_C = C; G.SITE_STYLE = STYLE; G.SITE_MIL = MIL;
  const RUIN = { wall: C.stone, trim: C.stone, roof: 'none', roofCol: C.stone, floor: [120, 116, 106] };

  // How far two noted boxes (at i and j in a flat list of x, z, half x, half z, turn, bottom, top) sink into each other
  // on the ground: the smallest push that parts them, 0 if they do not touch.
  function footPen(F, i, j) {
    let best = 1e9;
    for (let k = 0; k < 4; k++) {
      const ax = (k < 2 ? F[i + 4] : F[j + 4]) + (k & 1 ? Math.PI / 2 : 0), c = Math.cos(ax), s = Math.sin(ax);
      const pi = Math.abs(F[i + 2] * (Math.cos(F[i + 4]) * c + Math.sin(F[i + 4]) * s)) + Math.abs(F[i + 3] * (-Math.sin(F[i + 4]) * c + Math.cos(F[i + 4]) * s));
      const pj = Math.abs(F[j + 2] * (Math.cos(F[j + 4]) * c + Math.sin(F[j + 4]) * s)) + Math.abs(F[j + 3] * (-Math.sin(F[j + 4]) * c + Math.cos(F[j + 4]) * s));
      const o = pi + pj - Math.abs((F[i] - F[j]) * c + (F[i + 1] - F[j + 1]) * s); if (o <= 0) return 0; if (o < best) best = o;
    }
    return best;
  }
  G.footPen = footPen;
  const CRATE_TRY = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [0, 2]];
  const NUDGE = [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8], [1.4, 1.4], [-1.4, 1.4], [1.4, -1.4], [-1.4, -1.4], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4], [3.4, 2], [-3.4, -2]];
  // ------------------------------------------------------------------ geometry builder
  class Builder {
    constructor(w) { this.w = w; this.solids = []; this.smat = []; this.ladders = []; this._x = [0, 0, 0, 0]; this._z = [0, 0, 0, 0]; }
    begin(site) {
      this.runLater(); this.site = site; this.mb = site.mb = new G.MeshBuf(1024);
      this.ox = site.x; this.oz = site.z; this.oy = site.y; this.rot = site.rot; this.c = Math.cos(site.rot); this.s = Math.sin(site.rot);
      this.r = G.rng(G.hashI(site.x | 0, site.z | 0, this.w.seed + 31));
      this.foot = []; this.later = []; this._s0 = this.solids.length;
    }
    // 0.13: everything drawn in a place is noted (x, z, half sizes, turn, bottom, top), so loose things put down later can
    // find a clear spot. item(fn) draws a group of loose things and takes the whole group back out if any of it would
    // stand inside something already there (a wall, furniture, a fence, another thing). Paint and papers never count.
    item(fn) {
      const F = this.foot, w = this.w, n0 = this.mb.n, f0 = F.length, s0 = this.solids.length, l0 = w.lights ? w.lights.length : 0, p0 = w.props ? w.props.length : 0; fn();
      if (this.clearSince(f0)) return true;
      for (const L of [w._soft, w._round]) while (L.length && L[L.length - 1] >= s0) L.pop();
      this.mb.n = n0; F.length = f0; this.solids.length = s0; if (w.lights) w.lights.length = l0; if (w.props) w.props.length = p0; return false;
    }
    // a loose thing (a bench, a stall, a drum fire, a steel hedgehog) goes down at the first clear spot near where it was
    // meant to stand, or is left out
    // (left until the whole place is built, so it keeps clear of what comes after it too)
    nudge(lx, lz, draw) {
      const fr = [this.ox, this.oz, this.oy, this.rot, this.c, this.s, this.mb, this.site, this.foot];
      this.later.push(() => { [this.ox, this.oz, this.oy, this.rot, this.c, this.s, this.mb, this.site, this.foot] = fr; for (const q of NUDGE) if (this.item(() => draw(lx + q[0], lz + q[1]))) return; });
    }
    clearSince(f0) {
      const F = this.foot;
      for (let i = f0; i < F.length; i += 7) {
        if (Math.min(F[i + 2], F[i + 3]) < 0.012) continue;
        for (let j = 0; j < f0; j += 7) {
          if (Math.min(F[j + 2], F[j + 3]) < 0.012 || F[j + 6] - F[j + 5] < 0.1) continue;
          const dx = F[i] - F[j], dz = F[i + 1] - F[j + 1], rr = F[i + 2] + F[i + 3] + F[j + 2] + F[j + 3]; if (dx * dx + dz * dz > rr * rr) continue;
          if (Math.min(F[i + 6], F[j + 6]) - Math.max(F[i + 5], F[j + 5]) < 0.03) continue;
          if (footPen(F, i, j) > 0.03) return false;
        }
      }
      return true;
    }
    // things queued to be drawn once the whole place is built (so they can keep clear of all of it)
    runLater() {
      const L = this.later; if (!L || !L.length) return; this.later = [];
      const sv = [this.ox, this.oz, this.oy, this.rot, this.c, this.s, this.mb, this.site, this.foot];
      for (const f of L) f();
      [this.ox, this.oz, this.oy, this.rot, this.c, this.s, this.mb, this.site, this.foot] = sv;
    }
    wx(lx, lz) { return this.ox + lx * this.c - lz * this.s; }
    wz(lx, lz) { return this.oz + lx * this.s + lz * this.c; }
    // Run fn in a nested frame at local (lx, lz) turned by yaw. flat > 0 levels the ground there first.
    at(lx, lz, yaw, flat, fn) {
      const sv = [this.ox, this.oz, this.oy, this.rot, this.c, this.s];
      const x = this.wx(lx, lz), z = this.wz(lx, lz);
      this.ox = x; this.oz = z; this.rot += yaw; this.c = Math.cos(this.rot); this.s = Math.sin(this.rot);
      if (flat) this.oy = this.w.flatten(x, z, flat, 5);
      fn();
      this.ox = sv[0]; this.oz = sv[1]; this.oy = sv[2]; this.rot = sv[3]; this.c = sv[4]; this.s = sv[5];
    }
    _q(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, col, sh, e) {
      const m = this.mb, r = Math.min(255, col[0] * sh), g = Math.min(255, col[1] * sh), b = Math.min(255, col[2] * sh);
      m.v(ax, ay, az, r, g, b, e); m.v(bx, by, bz, r, g, b, e); m.v(cx, cy, cz, r, g, b, e);
      m.v(ax, ay, az, r, g, b, e); m.v(cx, cy, cz, r, g, b, e); m.v(dx, dy, dz, r, g, b, e);
    }
    // Box standing on local (lx, ly, lz) with half-widths hx, hz and height hy.
    // o: solid (default true), e (glow: 128 = lit at night, 255 = always), yaw (turn within the frame), ghost (solid only, not drawn).
    box(lx, ly, lz, hx, hy, hz, col, o) {
      o = o || NOOPT;
      const yaw = o.yaw || 0, e = o.e || (o.mat ? o.mat * 8 : matE(col)), cy = Math.cos(yaw), sy = Math.sin(yaw), X = this._x, Z = this._z;
      const y0 = this.oy + ly, y1 = y0 + hy;
      if (!o.ghost) {
        const jit = 0.97 + this.r() * 0.06;
        for (let k = 0; k < 4; k++) {
          const sx = k === 0 || k === 3 ? -1 : 1, sz = k < 2 ? -1 : 1;
          const px = lx + sx * hx * cy - sz * hz * sy, pz = lz + sx * hx * sy + sz * hz * cy;
          X[k] = this.wx(px, pz); Z[k] = this.wz(px, pz);
        }
        for (let k = 0; k < 4; k++) { const b = (k + 1) & 3; this._q(X[k], y0, Z[k], X[b], y0, Z[b], X[b], y1, Z[b], X[k], y1, Z[k], col, SIDE[k] * jit, e); }
        this._q(X[0], y1, Z[0], X[1], y1, Z[1], X[2], y1, Z[2], X[3], y1, Z[3], col, 1.08 * jit, e);
        if (o.bottom) this._q(X[0], y0, Z[0], X[1], y0, Z[1], X[2], y0, Z[2], X[3], y0, Z[3], col, 0.55 * jit, e);
      }
      if ((!o.ghost || o.foot || o.solid !== false) && !o.late && this.foot) this.foot.push(this.wx(lx, lz), this.wz(lx, lz), hx, hz, this.rot + yaw, y0, y1);
      if (o.solid !== false || this._stout(lx, ly, lz, hx, hy, hz, yaw, o)) { const a = this.rot + yaw; if (o.solid === false || o.late) this.w._soft.push(this.solids.length); if (this.smat) this.smat[this.solids.length >> 3] = o.mat || MAT.get(col) || (col[0] > col[2] + 24 && col[0] >= col[1] ? 2 : 4); if (this.under) this.w._under.push(this.solids.length); if (o.floor) this.w._floor.push(this.solids.length); this.solids.push(this.wx(lx, lz), this.wz(lx, lz), hx, hz, Math.cos(a), Math.sin(a), y0, y1); }
    }
    // (0.25.2) Something drawn as mere dressing that is stout enough to stop you all the same: a cupboard, a gravestone, a notice board, an open barn door,
    // a post, a railing. It becomes solid too, but only once everything loose has been put down (see G.harden in hit.js), so
    // nothing on the island is put anywhere else because of it. Lights, trim, wire mesh (thinner than 18 mm) and what is inside something solid do not count.
    _stout(lx, ly, lz, hx, hy, hz, yaw, o) {
      const a = Math.min(hx, hz), b = Math.max(hx, hz); if (o.ghost || o.thru || o.e >= 128 || this._slight) return false;
      if (!((a >= 0.1 && hy >= 0.3) || (a >= 0.018 && b >= 0.28 && hy >= 0.4) || (a >= 0.05 && hy >= 1.2))) return false;
      const S = this.solids, x = this.wx(lx, lz), z = this.wz(lx, lz), y = this.oy + ly, near = [], c = Math.cos(this.rot + yaw), s = Math.sin(this.rot + yaw);
      for (let i = this._s0; i < S.length; i += 8) if (S[i + 6] <= y + hy * 0.25 && S[i + 7] >= y + hy * 0.25 && Math.hypot(S[i] - x, S[i + 1] - z) < a + b + S[i + 2] + S[i + 3]) near.push(i);
      for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) for (const h of [0.25, 0.8]) {
        const ax = u * (hx - 0.02), az = v * (hz - 0.02), px = x + ax * c - az * s, pz = z + ax * s + az * c, py = y + hy * h;
        if (!near.some(i => { const dx = px - S[i], dz = pz - S[i + 1]; return py <= S[i + 7] && py >= S[i + 6] && Math.abs(dx * S[i + 4] + dz * S[i + 5]) <= S[i + 2] + 0.06 && Math.abs(-dx * S[i + 5] + dz * S[i + 4]) <= S[i + 3] + 0.06; })) return true;
      }
      return false;
    }
    // Pitched roof (or ridge tent): eaves at ly, ridge raised by rise, running along the longer side.
    roof(lx, ly, lz, hx, hz, rise, col, gcol) {
      const y0 = this.oy + ly, y1 = y0 + rise, alongX = hx >= hz, P = (x, z) => [this.wx(lx + x, lz + z), this.wz(lx + x, lz + z)];
      const a = P(-hx, -hz), b = P(hx, -hz), c = P(hx, hz), d = P(-hx, hz);
      if (alongX) {
        const r0 = P(-hx, 0), r1 = P(hx, 0);
        this._q(a[0], y0, a[1], b[0], y0, b[1], r1[0], y1, r1[1], r0[0], y1, r0[1], col, 0.86, matE(col));
        this._q(c[0], y0, c[1], d[0], y0, d[1], r0[0], y1, r0[1], r1[0], y1, r1[1], col, 1.02, matE(col));
        this._q(d[0], y0, d[1], a[0], y0, a[1], r0[0], y1, r0[1], r0[0], y1, r0[1], gcol, 0.9, matE(gcol));
        this._q(b[0], y0, b[1], c[0], y0, c[1], r1[0], y1, r1[1], r1[0], y1, r1[1], gcol, 0.8, matE(gcol));
      } else {
        const r0 = P(0, -hz), r1 = P(0, hz);
        this._q(d[0], y0, d[1], a[0], y0, a[1], r0[0], y1, r0[1], r1[0], y1, r1[1], col, 0.86, matE(col));
        this._q(b[0], y0, b[1], c[0], y0, c[1], r1[0], y1, r1[1], r0[0], y1, r0[1], col, 1.02, matE(col));
        this._q(a[0], y0, a[1], b[0], y0, b[1], r0[0], y1, r0[1], r0[0], y1, r0[1], gcol, 0.9, matE(gcol));
        this._q(c[0], y0, c[1], d[0], y0, d[1], r1[0], y1, r1[1], r1[0], y1, r1[1], gcol, 0.8, matE(gcol));
      }
      // solid in shallow steps, hollow as it is drawn: both slopes and the two gable ends, with the loft left open
      const n = Math.max(2, Math.min(9, Math.round(rise / 0.22))), L = alongX ? hx : hz, W = alongX ? hz : hx, o = { ghost: 1, late: 1 };
      const at = (u, y, v, hu, h, hv) => alongX ? this.box(lx + u, y, lz + v, hu, h, hv, col, o) : this.box(lx + v, y, lz + u, hv, h, hu, col, o);
      for (let j = 0; j < n; j++) {
        const k = 1 - (j + 0.5) / n, k2 = Math.max(0, k - 1 / n), b = Math.max(0, rise * j / n - 0.1), h = rise * (j + 1) / n - b;
        for (const s of [-1, 1]) { at(0, ly + b, s * W * (k + k2) / 2, L, h, W * (k - k2) / 2); if (k2 > 0) at(s * (L - 0.04), ly + b, 0, 0.04, h, W * k2); }
      }
    }
    cyl(lx, ly, lz, rad, h, n, col, o) {
      o = o || NOOPT;
      const y0 = this.oy + ly, y1 = y0 + h, cx = this.wx(lx, lz), cz = this.wz(lx, lz), top = o.cone ? y1 + o.cone : y1;
      for (let i = 0; i < n; i++) {
        const a0 = i / n * 6.283, a1 = (i + 1) / n * 6.283;
        const x0 = this.wx(lx + Math.cos(a0) * rad, lz + Math.sin(a0) * rad), z0 = this.wz(lx + Math.cos(a0) * rad, lz + Math.sin(a0) * rad);
        const x1 = this.wx(lx + Math.cos(a1) * rad, lz + Math.sin(a1) * rad), z1 = this.wz(lx + Math.cos(a1) * rad, lz + Math.sin(a1) * rad);
        this._q(x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y1, z0, col, 0.78 + 0.24 * (0.5 + 0.5 * Math.cos(a0 + 0.7)), o.e || matE(col));
        this._q(x0, y1, z0, x1, y1, z1, cx, top, cz, cx, top, cz, o.capCol || col, 1.05, o.e || 0);
      }
      if (this.foot) this.foot.push(cx, cz, rad * 0.75, rad * 0.75, this.rot, y0, y1);
      const big = rad >= 0.5; if (big && o.solid !== false) this.w._round.push(this.solids.length);
      if (o.solid !== false) this.box(lx, ly, lz, rad * 0.8, h, rad * 0.8, col, { ghost: 1 });
      else if (o.e >= 128 || o.thru || rad < 0.15 || h < 0.3) return;
      // The big ones are solid to their very sides: a box across from each side to the one facing it (or to the middle).
      if (!big) { if (o.solid === false) this.box(lx, ly, lz, rad * 0.8, h, rad * 0.8, col, { ghost: 1, late: 1 }); return; }
      const ap = rad * Math.cos(Math.PI / n), sd = rad * Math.sin(Math.PI / n), odd = n & 1;
      for (let i = 0; i < (odd ? n : n / 2); i++) { const a = (i + 0.5) * 6.2832 / n, q = odd ? ap / 2 : 0; this.box(lx + Math.cos(a) * q, ly, lz + Math.sin(a) * q, odd ? ap / 2 : ap, h, sd, col, { ghost: 1, late: 1, yaw: a }); }
    }
    // Straight wall in the frame's X or Z direction with door and window openings cut out.
    // ops (sorted): { at: centre along the wall, w: width, y0: sill, y1: top, pane: shuttered and lit at night }
    wall(x0, z0, x1, z1, ly, h, t, col, ops) {
      const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = alongX ? x1 - x0 : z1 - z0;
      const seg = (a, b, y0, y1, c, o, th) => {
        if (b - a < 0.03 || y1 - y0 < 0.03) return;
        const m = (a + b) / 2, hl = (b - a) / 2;
        if (alongX) this.box(x0 + m, ly + y0, z0, hl, y1 - y0, th / 2, c, o); else this.box(x0, ly + y0, z0 + m, th / 2, y1 - y0, hl, c, o);
      };
      let cur = 0;
      if (ops) for (const op of ops) {
        const a = op.at - op.w / 2, b = op.at + op.w / 2;
        seg(cur, a, 0, h, col, null, t); seg(a, b, 0, op.y0, col, null, t); seg(a, b, op.y1, h, col, null, t);
        if (op.win) this.window(alongX, x0, z0, a, b, ly + op.y0, ly + op.y1, t, op);
        else if (op.pane) seg(a, b, op.y0, op.y1, C.pane, { solid: false, e: 128 }, t * 0.3);
        cur = b;
      }
      seg(cur, L, 0, h, col, null, t);
    }
    // Ladder at local (lx, lz) climbing from ly0 to ly1; (ex, ez) points from the ladder onto whatever it reaches.
    ladder(lx, lz, ly0, ly1, ex, ez) {
      const px = -ez, pz = ex, yaw = Math.atan2(pz, px), o = { solid: false };
      this.box(lx + px * 0.27, ly0, lz + pz * 0.27, 0.035, ly1 - ly0 + 0.9, 0.035, C.dark, o);
      this.box(lx - px * 0.27, ly0, lz - pz * 0.27, 0.035, ly1 - ly0 + 0.9, 0.035, C.dark, o);
      for (let y = ly0 + 0.3; y < ly1; y += 0.4) this.box(lx, y, lz, 0.27, 0.04, 0.03, C.wood, { solid: false, yaw });
      this.ladders.push(this.wx(lx, lz), this.wz(lx, lz), this.oy + ly0, this.oy + ly1, ex * this.c - ez * this.s, ex * this.s + ez * this.c);
    }
    light(lx, ly, lz, kind, o) {
      const L = Object.assign({ kind, x: this.wx(lx, lz), y: this.oy + ly, z: this.wz(lx, lz), ph: this.r() * 6.283, site: this.site }, o || NOOPT);
      if (o && o.dir !== undefined) { const dx = Math.sin(o.dir), dz = -Math.cos(o.dir), wxd = dx * this.c - dz * this.s, wzd = dx * this.s + dz * this.c; L.yaw0 = Math.atan2(wxd, -wzd); }
      this.w.lights.push(L); return L;
    }

    // The room a lamp hangs in (see G.setRoom): a box round local (lx, lz), hx by hz, from ly0 to ly1, with a doorway from
    // x0 to x1 and up to top in its front wall.
    room(lx, lz, hx, hz, ly0, ly1, x0, x1, top) { return { b: [this.wx(lx, lz), this.wz(lx, lz), hx, hz, this.c, this.s, this.oy + ly0, this.oy + ly1], e: x1 > x0 ? [x0, x1, this.oy + top] : null, door: null }; }

    // ---------------------------------------------------------------- parts
    lampPole(lx, lz) {
      this.box(lx, 0, lz, 0.06, 3.6, 0.06, C.metal);
      const L = { kind: 'lamp', x: this.wx(lx, lz), y: this.oy + 3.4, z: this.wz(lx, lz), ph: this.r() * 6.283, rad: 14, site: this.site }; this.w.lights.push(L);
      this.prop('lamp', { light: L }, () => this.box(lx, 3.5, lz, 0.2, 0.16, 0.2, C.lamp, { e: 128 }));       // shoot it out and the light goes with it
    }
    crates(lx, lz, n) {
      for (let i = 0; i < n; i++) {
        const s = 0.32 + this.r() * 0.14, x0 = lx + (this.r() - 0.5) * 1.6, z0 = lz + (this.r() - 0.5) * 1.6, yw = this.r() * 0.6, up = this.r() < 0.3, yw2 = this.r();
        const draw = (x, z) => this.prop('crate', { hp: 70 }, () => {
          this.box(x, 0, z, s, s * 2, s, C.crate, { yaw: yw }); this.box(x, s * 0.9, z, s * 1.02, 0.04, s * 1.02, C.dark, { yaw: yw, solid: false });
          if (up) this.box(x, s * 2, z, s * 0.8, s * 1.6, s * 0.8, C.crate, { yaw: yw2 });
        });
        // (0.13: a crate goes beside the others, not through them or through a wall)
        if (!this.foot) { draw(x0, z0); continue; }
        const fr = [this.ox, this.oz, this.oy, this.rot, this.c, this.s, this.mb, this.site, this.foot];
        this.later.push(() => { [this.ox, this.oz, this.oy, this.rot, this.c, this.s, this.mb, this.site, this.foot] = fr; for (const q of CRATE_TRY) if (this.item(() => draw(x0 + q[0] * s * 2.3, z0 + q[1] * s * 2.3))) break; });
      }
    }
    sandbags(lx, lz, len, yaw) { this.box(lx, 0, lz, len / 2, 0.95, 0.32, C.sandbag, { yaw }); }
    campfire(lx, lz) {
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; this.box(lx + Math.cos(a) * 0.55, 0, lz + Math.sin(a) * 0.55, 0.14, 0.16, 0.12, C.stone, { solid: false, yaw: a }); }
      this.box(lx, 0, lz, 0.4, 0.08, 0.4, C.ash, { solid: false, yaw: 0.6 });
      this.box(lx, 0.06, lz, 0.16, 0.5, 0.16, C.fire, { solid: false, e: 255, yaw: 0.5 });
      this.box(lx + 0.14, 0.06, lz + 0.1, 0.09, 0.32, 0.09, C.fire, { solid: false, e: 255, yaw: 1.2 });
      this.light(lx, 0.7, lz, 'fire', { rad: 15 });
      (this.site.fires || (this.site.fires = [])).push([this.wx(lx, lz), this.wz(lx, lz)]);          // where the men gather to eat
    }
    // A piece of cloth that moves in the wind (drawn by cloth.js). (lx, ly, lz) = its top corner; (ax, az) = the way its
    // top edge runs in the frame; w, h = its size; col2 = a second colour for the lower half.
    cloth(kind, lx, ly, lz, w, h, ax, az, col, col2) {
      (this.w.cloth || (this.w.cloth = [])).push({ kind, x: this.wx(lx, lz), y: this.oy + ly, z: this.wz(lx, lz), dx: ax * this.c - az * this.s, dz: ax * this.s + az * this.c, w, h, col, col2: col2 || null, ph: this.r() * 6.283 });
    }
    flagPole(lx, lz, hgt, col, col2) { this.box(lx, 0, lz, 0.045, hgt, 0.045, C.metal, { solid: false }); this.box(lx, hgt, lz, 0.06, 0.06, 0.06, C.metal, { solid: false }); this.cloth('flag', lx + 0.05, hgt - 0.1, lz, 1.1, 0.7, 1, 0, col, col2); }
    // Where someone can sleep: a bunk, a bedroll in a tent. y = the top of the bed, yaw = the way the head points.
    bedAt(x, y, z, yaw) { (this.site.beds || (this.site.beds = [])).push({ x: this.wx(x, z), y: this.oy + y, z: this.wz(x, z), yaw: this.rot + yaw }); }
    tent(lx, lz, yaw) {
      this.at(lx, lz, yaw, 0, () => {
        this.roof(0, 0, 0, 1.5, 2.1, 1.9, C.canvas, C.canvasD);
        this.box(0, 0, 0, 1.15, 1.5, 2.0, C.canvas, { ghost: 1 });
        this.bedAt(-0.5, 0.05, 0, Math.PI); this.bedAt(0.5, 0.05, 0, Math.PI);
        this.cloth('flap', -0.6, 1.6, 2.12, 0.6, 1.45, 1, 0, C.canvasD);          // the door flap, tied back on one side
      });
    }
    // Watchtower: platform on four posts with a ladder up the front. search adds a sweeping searchlight.
    tower(lx, lz, yaw, hgt, search) {
      this.at(lx, lz, yaw, 0, () => {
        const top = hgt + 0.2;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box(sx * 1.25, 0, sz * 1.25, 0.1, hgt + 2.5, 0.1, C.wood);
        this.box(0, hgt, 0, 1.45, 0.2, 1.45, C.plank, { bottom: 1 });
        this.box(0, hgt + 2.5, 0, 1.75, 0.12, 1.75, C.dark, { bottom: 1 });
        this.box(0, top, -1.4, 1.45, 1.0, 0.05, C.wood); this.box(-1.4, top, 0, 0.05, 1.0, 1.45, C.wood); this.box(1.4, top, 0, 0.05, 1.0, 1.45, C.wood);
        this.box(-0.95, top, 1.4, 0.5, 1.0, 0.05, C.wood); this.box(0.95, top, 1.4, 0.5, 1.0, 0.05, C.wood);
        this.box(0, hgt * 0.5, -1.25, 1.25, 0.08, 0.05, C.wood, { solid: false }); this.box(-1.25, hgt * 0.5, 0, 0.05, 0.08, 1.25, C.wood, { solid: false });
        this.box(1.25, hgt * 0.5, 0, 0.05, 0.08, 1.25, C.wood, { solid: false });
        this.ladder(0, 1.62, 0, top, 0, -1);
        if (search) {
          // A post with a yoke on top; the lamp head itself turns with its beam (drawn each frame). Shoot the head and it is out.
          this.box(0.9, top, -0.9, 0.05, 0.85, 0.05, C.metal, { solid: false }); this.box(0.9, top + 0.85, -0.9, 0.12, 0.04, 0.12, C.metal, { solid: false });
          const L = this.light(0.9, top + 1.15, -0.9, 'search', { dir: 0, sweep: 1.1, speed: 0.22 + this.r() * 0.1, tilt: 0.2 + this.r() * 0.08, range: 95 });
          this.prop('lamp', { light: L, hp: 25 }, () => this.box(0.9, top + 0.95, -0.9, 0.24, 0.42, 0.24, C.metal, { ghost: 1 }));
        }
      });
    }
    // ---------------------------------------------------------------- things that can change after the world is built
    // A door that swings or a thing that breaks. Everything fn draws, and every solid it makes, belongs to the prop,
    // so it can be redrawn or taken away later.
    prop(kind, o, fn) {
      const v0 = this.mb.n, s0 = this.solids.length; fn();
      const p = Object.assign({ kind, site: this.site, v0, v1: this.mb.n, s0, s1: this.solids.length, hp: 1, gone: false }, o);
      if (p.x === undefined) {
        const f = this.mb.f, n = p.v1 - v0; let x = 0, y = 0, z = 0;
        if (n) { for (let i = v0; i < p.v1; i++) { x += f[i * 4]; y += f[i * 4 + 1]; z += f[i * 4 + 2]; } p.x = x / n; p.y = y / n; p.z = z / n; }
        else { p.x = this.solids[s0]; p.z = this.solids[s0 + 1]; p.y = (this.solids[s0 + 6] + this.solids[s0 + 7]) / 2; }
      }
      this.w.props.push(p); return p;
    }
    // A window in a wall that runs along the frame's X (or Z): sill, lintel, jambs, glazing bars, and glass that breaks.
    // A lit window has a drawn blind that glows at night; an unlit one is clear, so only the bars show.
    window(alongX, x0, z0, a, b, y0, y1, t, op) {
      const m = (a + b) / 2, hl = (b - a) / 2, trim = op.trim || C.dark, NS = { solid: false };
      const P = (u, y, hu, hy, th, col, oo) => { if (alongX) this.box(x0 + u, y, z0, hu, hy, th, col, oo); else this.box(x0, y, z0 + u, th, hy, hu, col, oo); };
      P(m, y0 - 0.06, hl + 0.08, 0.06, t / 2 + 0.05, trim, NS); P(m, y1, hl + 0.06, 0.05, t / 2 + 0.02, trim, NS);
      P(a - 0.03, y0, 0.03, y1 - y0, t / 2 + 0.02, trim, NS); P(b + 0.03, y0, 0.03, y1 - y0, t / 2 + 0.02, trim, NS);
      this.prop('glass', {}, () => {
        if (op.pane) P(m, y0, hl, y1 - y0, t * 0.15, C.pane, { e: 128 }); else P(m, y0, hl, y1 - y0, 0.02, C.pane, { ghost: 1 });
        P(m, y0, 0.02, y1 - y0, 0.035, trim, NS); P(m, (y0 + y1) / 2 - 0.02, hl, 0.04, 0.035, trim, NS);
      });
    }
    // A door in a wall along X (or Z), hinged at its low end and opening outward (out = +1 or -1 across the wall).
    // roll (0.18): a roll-up garage door instead, that winds up into a drum over the opening.
    door(cx, ly, cz, wd, h, col, alongX, out, open, roll) {
      const q = { open: !!open, f: [this.ox, this.oz, this.oy, this.rot], cx, ly, cz, wd, h, col, alongX, out, hp: 1e9, roll: !!roll };
      const p = this.prop('door', q, () => this._door(q));
      p.x = this.wx(cx, cz); p.z = this.wz(cx, cz); p.y = this.oy + ly; this.w.doors.push(p); return p;
    }
    // The leaf at any point of its swing: ang 0 shut, 1 wide open (a quarter turn about the hinge, toward q.out).
    _door(q) { this._slight = true; this._leaf(q); this._slight = false; }
    _leaf(q) {
      const hw = q.wd / 2, th = 0.035, NS = { solid: false }, hy = q.ly + q.h * 0.48, a = (q.ang === undefined ? (q.open ? 1 : 0) : q.ang) * Math.PI / 2;
      if (q.roll) {
        // the curtain is what is left below the drum; its ribs go up with it
        const k = a / (Math.PI / 2), y0 = q.ly + q.h * 0.94 * k, ht = q.h - (y0 - q.ly), ax = q.alongX, bx = (x, y, z, hx, h, hz, c, o) => ax ? this.box(x, y, z, hx, h, hz, c, o) : this.box(z, y, x, hz, h, hx, c, o), cx = ax ? q.cx : q.cz, cz = ax ? q.cz : q.cx;
        if (ht > 0.05) { bx(cx, y0, cz, hw, ht, th, q.col); for (let y = y0 + 0.16; y < q.ly + q.h - 0.05; y += 0.3) bx(cx, y, cz + q.out * 0.04, hw - 0.04, 0.05, 0.012, [92, 96, 96], NS); bx(cx, y0 + 0.05, cz + q.out * 0.05, 0.16, 0.06, 0.02, C.metal, NS); }
        bx(cx, q.ly + q.h, cz - q.out * 0.16, hw + 0.05, 0.32, 0.17, [70, 72, 72], NS);
        return;
      }
      if (q.alongX) {
        const yaw = q.out * a, c = Math.cos(yaw), s = Math.sin(yaw), hx = q.cx - hw, hz = q.cz;
        this.box(hx + c * hw, q.ly, hz + s * hw, hw, q.h, th, q.col, { yaw });
        this.box(hx + c * hw * 1.78 - s * 0.06 * q.out, hy, hz + s * hw * 1.78 + c * 0.06 * q.out, 0.03, 0.03, 0.03, C.metal, { solid: false, yaw });
      } else {
        const yaw = -q.out * a, c = Math.cos(yaw), s = Math.sin(yaw), hx = q.cx, hz = q.cz - hw;
        this.box(hx - s * hw, q.ly, hz + c * hw, th, q.h, hw, q.col, { yaw });
        this.box(hx - s * hw * 1.78 + c * 0.06 * q.out, hy, hz + c * hw * 1.78 + s * 0.06 * q.out, 0.03, 0.03, 0.03, C.metal, { solid: false, yaw });
      }
    }

    // ---------------------------------------------------------------- furniture (all placed in the current frame)
    _o(x, z, yaw, dx, dz) { const c = Math.cos(yaw), s = Math.sin(yaw); return [x + dx * c - dz * s, z + dx * s + dz * c]; }
    bed(x, y, z, yaw, col) {
      const NS = { solid: false, yaw }, p = this._o(x, z, yaw, 0, -0.68);
      this.box(x, y, z, 0.45, 0.3, 0.95, C.wood, { yaw }); this.box(x, y + 0.3, z, 0.43, 0.12, 0.93, col || C.bed, NS); this.box(p[0], y + 0.42, p[1], 0.3, 0.07, 0.18, [206, 200, 184], NS);
      const q = this._o(x, z, yaw, 0, -0.95); this.box(q[0], y, q[1], 0.45, 0.75, 0.03, C.dark, NS);
    }
    bunk(x, y, z, yaw) {
      const NS = { solid: false, yaw };
      this.box(x, y, z, 0.42, 0.28, 0.95, C.metal, { yaw }); this.box(x, y + 0.28, z, 0.4, 0.1, 0.93, [84, 92, 70], NS); this.bedAt(x, y + 0.38, z, yaw);
      this.box(x, y + 1.15, z, 0.42, 0.06, 0.95, C.metal, NS); this.box(x, y + 1.21, z, 0.4, 0.1, 0.93, [84, 92, 70], NS);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = this._o(x, z, yaw, sx * 0.4, sz * 0.92); this.box(p[0], y, p[1], 0.025, 1.6, 0.025, C.metal, { solid: false }); }
    }
    table(x, y, z, yaw, hx, hz) {
      hx = hx || 0.6; hz = hz || 0.4;
      this.box(x, y + 0.7, z, hx, 0.06, hz, C.wood, { yaw, solid: false }); this.box(x, y, z, hx * 0.8, 0.7, hz * 0.8, C.dark, { yaw, ghost: 1 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = this._o(x, z, yaw, sx * (hx - 0.07), sz * (hz - 0.07)); this.box(p[0], y, p[1], 0.035, 0.7, 0.035, C.dark, { solid: false }); }
    }
    chair(x, y, z, yaw) {
      const NS = { solid: false, yaw }, b = this._o(x, z, yaw, 0, -0.19);
      this.box(x, y + 0.42, z, 0.2, 0.04, 0.2, C.wood, NS); this.box(b[0], y + 0.46, b[1], 0.2, 0.42, 0.025, C.wood, NS);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = this._o(x, z, yaw, sx * 0.17, sz * 0.17); this.box(p[0], y, p[1], 0.025, 0.42, 0.025, C.dark, { solid: false }); }
    }
    // Shelves against a wall, facing +z of their own frame. what: 'bottles' (they break), 'boxes' or 'tins'.
    shelf(x, y, z, yaw, wid, what) {
      const hx = (wid || 1.6) / 2, NS = { solid: false, yaw };
      this.box(x, y, z, hx, 1.8, 0.18, C.wood, { yaw, ghost: 1 });
      for (const sx of [-1, 1]) { const p = this._o(x, z, yaw, sx * hx, 0); this.box(p[0], y, p[1], 0.03, 1.8, 0.18, C.dark, { solid: false, yaw }); }
      for (let k = 0; k < 4; k++) this.box(x, y + 0.12 + k * 0.52, z, hx, 0.03, 0.18, C.wood, NS);
      for (let k = 0; k < 3; k++) for (let u = -hx + 0.18; u < hx - 0.1; u += 0.3) {
        if (this.r() < 0.35) continue; const p = this._o(x, z, yaw, u, 0.02), yy = y + 0.15 + k * 0.52;
        if (what === 'bottles') { const c = [[70, 110, 70], [120, 84, 50], [150, 160, 150], [60, 80, 110]][(this.r() * 4) | 0]; this.prop('bottle', {}, () => { this.box(p[0], yy, p[1], 0.04, 0.2, 0.04, c); this.box(p[0], yy + 0.2, p[1], 0.018, 0.08, 0.018, c, { solid: false }); }); }
        else if (what === 'tins') this.box(p[0], yy, p[1], 0.07, 0.14 + this.r() * 0.08, 0.07, [[150, 60, 50], [180, 170, 150], [70, 90, 110]][(this.r() * 3) | 0], NS);
        else this.box(p[0], yy, p[1], 0.11, 0.2 + this.r() * 0.14, 0.13, C.crate, NS);
      }
    }
    stove(x, y, z, top) {
      const NS = { solid: false };
      this.box(x, y, z, 0.3, 0.75, 0.3, [52, 50, 50]); this.box(x, y + 0.75, z, 0.32, 0.04, 0.32, [70, 68, 68], NS); this.box(x, y + 0.28, z + 0.305, 0.14, 0.14, 0.01, [30, 28, 28], NS);
      this.box(x, y + 0.79, z - 0.15, 0.06, top - y - 0.79, 0.06, [60, 58, 58], NS); this.box(x + 0.12, y + 0.79, z + 0.1, 0.1, 0.1, 0.1, [40, 40, 44], NS);
    }
    locker(x, y, z, yaw) { this.box(x, y, z, 0.25, 1.8, 0.25, [86, 96, 88], { yaw }); const p = this._o(x, z, yaw, 0, 0.255); this.box(p[0], y + 0.1, p[1], 0.01, 1.6, 0.005, C.dark, { solid: false, yaw }); const q = this._o(x, z, yaw, 0.12, 0.26); this.box(q[0], y + 0.95, q[1], 0.02, 0.04, 0.01, C.metal, { solid: false, yaw }); }
    // A desk with a radio set, a lamp and papers on it.
    desk(x, y, z, yaw, radio) {
      const NS = { solid: false, yaw };
      this.table(x, y, z, yaw, 0.75, 0.38);
      if (radio) { const p = this._o(x, z, yaw, -0.35, -0.08); this.box(p[0], y + 0.76, p[1], 0.22, 0.2, 0.16, [60, 68, 56], NS); const a = this._o(x, z, yaw, -0.5, -0.15); this.box(a[0], y + 0.96, a[1], 0.008, 0.6, 0.008, C.metal, { solid: false }); const k = this._o(x, z, yaw, -0.35, 0.085); this.box(k[0], y + 0.84, k[1], 0.12, 0.05, 0.006, [200, 170, 80], { solid: false, yaw, e: 128 }); }
      const q = this._o(x, z, yaw, 0.3, 0.05); this.box(q[0], y + 0.76, q[1], 0.16, 0.012, 0.11, [226, 220, 196], NS);
      const l = this._o(x, z, yaw, 0.6, -0.22); this.box(l[0], y + 0.76, l[1], 0.02, 0.3, 0.02, C.metal, { solid: false }); this.box(l[0], y + 1.06, l[1], 0.08, 0.07, 0.08, C.lamp, { solid: false, e: 128 });
    }
    // A board on a wall (facing +z of its own frame) with a map and pins.
    board(x, y, z, yaw) { const NS = { solid: false, yaw }; this.box(x, y + 1.0, z, 0.7, 0.9, 0.02, C.wood, NS); const p = this._o(x, z, yaw, 0, 0.022); this.box(p[0], y + 1.08, p[1], 0.6, 0.74, 0.004, [196, 188, 150], NS); for (let i = 0; i < 4; i++) { const q = this._o(x, z, yaw, (this.r() - 0.5) * 1.0, 0.03); this.box(q[0], y + 1.2 + this.r() * 0.5, q[1], 0.02, 0.02, 0.004, [176, 44, 36], NS); } }
    // A rack of rifles against a wall.
    rack(x, y, z, yaw) { const NS = { solid: false, yaw }; this.box(x, y, z, 0.7, 0.12, 0.14, C.wood, { yaw }); this.box(x, y + 1.0, z, 0.7, 0.05, 0.05, C.wood, NS); for (let i = -2; i <= 2; i++) { const p = this._o(x, z, yaw, i * 0.26, 0.05); this.box(p[0], y + 0.12, p[1], 0.022, 1.05, 0.03, [40, 42, 44], { solid: false, yaw }); const q = this._o(x, z, yaw, i * 0.26, 0.05); this.box(q[0], y + 0.12, q[1], 0.03, 0.32, 0.04, C.wood, { solid: false, yaw }); } }
    bale(x, y, z, yaw) { this.box(x, y, z, 0.55, 0.5, 0.35, [186, 160, 92], { yaw }); this.box(x, y + 0.2, z, 0.56, 0.03, 0.36, [140, 116, 66], { solid: false, yaw }); }
    sacks(x, y, z, n) { for (let i = 0; i < n; i++) this.box(x + (i % 2) * 0.5 + (this.r() - 0.5) * 0.1, y + ((i / 2) | 0) * 0.26, z + (this.r() - 0.5) * 0.15, 0.3, 0.26, 0.2, [168, 152, 118], { yaw: (this.r() - 0.5) * 0.5, solid: i < 2 }); }

    // A building. st = style. o: lit (occupied: blinds glow at night and there is a lamp), stairs (outside, to a flat roof),
    // props (false = bare), h (storey height), bigDoor (a wide opening with doors standing open), kind (what it is used
    // for, which decides the furniture), floors (2 = an upper storey reached by stairs inside), loft (a hay loft on a ladder),
    // doorAt (metres along the front wall to the middle of the door, instead of anywhere), open (true or false: the door
    // stands open or shut, instead of either).
    house(lx, lz, yaw, wd, dp, st, o, flat) {
      o = o || NOOPT;
      this.at(lx, lz, yaw, flat || 0, () => {
        const h = o.h || 2.6, t = 0.25, hw = wd / 2, hd = dp / 2, by = st.stilts ? 1.2 : 0, lit = !!o.lit, r = this.r, mil = st === MIL, NS = { solid: false };
        const two = o.floors === 2 && !st.stilts && wd >= 6.4 && dp >= 4.6, topY = by + (two ? h * 2 + 0.15 : h), trim = st.trim, dkw = [st.wall[0] * 0.84, st.wall[1] * 0.84, st.wall[2] * 0.84];
        const kind = o.kind || (o.bigDoor ? 'store' : mil ? (wd < 4 ? 'guard' : 'barracks') : 'home');
        const win = (at, up) => ({ at, w: 1.0, y0: 0.95, y1: 1.95, win: 1, pane: lit && !up ? 1 : 0, trim });
        const doorW = o.bigDoor ? 2.6 : 1.1, doorAt = clamp(o.doorAt !== undefined ? o.doorAt : wd * (0.3 + r() * 0.4), doorW / 2 + 0.5, wd - doorW / 2 - 0.5), doorH = Math.min(h - 0.3, o.bigDoor ? 2.6 : 2.1), dx = -hw + doorAt;
        const X0 = -hw + t, X1 = hw - t, Z0 = -hd + t, Z1 = hd - t;
        this.box(0, by, 0, hw, 0.12, hd, st.floor, { bottom: !!st.stilts });
        if (st.stilts) {
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box(sx * (hw - 0.2), 0, sz * (hd - 0.2), 0.1, by, 0.1, st.trim);
          for (let i = 0; i < 4; i++) this.box(dx, 0, hd + 0.2 + (3 - i) * 0.3, 0.6, (i + 1) * 0.3, 0.15, st.trim);
        }
        // one storey of walls standing at height y
        // one storey of walls standing at height y. The ground-floor walls of a two-storey house run up past the upper
        // floor's thickness to meet the walls above, so there is no seam of daylight between them.
        const storey = (y, upper) => {
          const hh = two && !upper ? h + 0.16 : h;
          const front = upper ? [] : [{ at: doorAt, w: doorW, y0: 0, y1: doorH }];
          if (upper) for (let a = 1.3; a < wd - 1; a += 2.6) front.push(win(a, 1));
          else if (!o.bigDoor) { if (doorAt > 2.6) front.unshift(win(1.2)); else if (wd - doorAt > 2.6) front.push(win(wd - 1.2)); }
          this.wall(-hw, hd - t / 2, hw, hd - t / 2, y, hh, t, st.wall, front);
          this.wall(-hw, -hd + t / 2, hw, -hd + t / 2, y, hh, t, st.wall, wd > 4 ? (wd > 8.5 ? [win(wd * 0.27, upper), win(wd * 0.73, upper)] : [win(wd / 2, upper)]) : null);
          this.wall(-hw + t / 2, -hd + t, -hw + t / 2, hd - t, y, hh, t, st.wall, dp > 3.6 && !(two && !upper) ? [win((dp - 2 * t) / 2, upper)] : null);
          this.wall(hw - t / 2, -hd + t, hw - t / 2, hd - t, y, hh, t, st.wall, dp > 3.6 && (st.roof !== 'flat' || upper || o.stairs === false || two) ? [win((dp - 2 * t) / 2, upper)] : null);
        };
        storey(by, false);
        if (two) {
          // an upper floor, with stairs up along the back wall and a gap in the floor above them
          const uy = by + h, n = Math.ceil((h + 0.15 - 0.12) / 0.26), sh = (h + 0.15 - 0.12) / n, sx0 = X0 + 0.15, run = n * 0.28;
          for (let i = 0; i < n; i++) this.box(sx0 + (i + 0.5) * 0.28, by + 0.12, Z0 + 0.52, 0.14, (i + 1) * sh, 0.5, st.trim);
          this.box(0, uy, (Z0 + 1.08 + Z1) / 2, hw - t, 0.15, (Z1 - Z0 - 1.08) / 2, st.floor, { bottom: 1 });
          if (X1 - (sx0 + run + 0.25) > 0.2) this.box((sx0 + run + 0.25 + X1) / 2, uy, Z0 + 0.54, (X1 - (sx0 + run + 0.25)) / 2, 0.15, 0.54, st.floor, { bottom: 1 });
          this.box(sx0 + run * 0.5, uy + 0.15, Z0 + 1.1, run * 0.5, 0.9, 0.03, st.trim);                    // rail beside the stair well
          storey(uy + 0.15, true);
        }
        if (st.roof === 'flat') {
          const rt = topY + 0.2;
          this.box(0, topY, 0, hw + 0.2, 0.2, hd + 0.2, st.roofCol, { bottom: 1 });
          this.box(0, rt, -hd - 0.12, hw + 0.2, 0.35, 0.08, st.wall); this.box(-hw - 0.12, rt, 0, 0.08, 0.35, hd + 0.2, st.wall);
          this.box(0, rt, hd + 0.12, hw + 0.2, 0.35, 0.08, st.wall);
          if (o.stairs !== false && !two) {
            const n = Math.ceil((h + 0.2) / 0.28), sh = (h + 0.2) / n;
            for (let i = 0; i < n; i++) this.box(hw + 0.65, by, hd - 0.15 - i * 0.3, 0.45, (i + 1) * sh, 0.15, st.trim);
          } else this.box(hw + 0.12, rt, 0, 0.08, 0.35, hd + 0.2, st.wall);
          // on the roof: a vent or a water barrel, and an aerial on the places that have a radio
          if (mil) { this.box(-hw * 0.4, rt, -hd * 0.3, 0.3, 0.3, 0.3, C.metal, NS); if (kind === 'office' || kind === 'barracks') { this.box(hw * 0.5, rt, -hd * 0.5, 0.02, 3.2, 0.02, C.metal, NS); this.box(hw * 0.5, rt + 2.2, -hd * 0.5, 0.3, 0.015, 0.015, C.metal, NS); } }
          else if (r() < 0.5) this.cyl(-hw * 0.4, rt, -hd * 0.3, 0.32, 0.8, 6, C.drum, { solid: false });
        } else if (st.roof !== 'none') {
          const thatch = st.roof === 'thatch', ov = thatch ? 0.5 : 0.3, rise = thatch ? 1.9 : st.steep ? 2.2 : 1.4;
          this.box(0, topY - 0.02, 0, hw + ov * 0.6, 0.06, hd + ov * 0.6, st.trim, { solid: false, bottom: 1 });      // boarding under the eaves
          this.roof(0, topY, 0, hw + ov, hd + ov, rise, st.roofCol, st.wall);
          this.box(0, topY, 0, hw, 0.3, hd, st.wall, { ghost: 1 });                                                // the roof keeps the rain off
          if (kind === 'home' && r() < 0.8) {
            const cx = hw - 0.9, cz = -hd + 0.75;
            this.box(cx, topY, cz, 0.24, rise + 0.5, 0.24, C.stone, NS); this.box(cx, topY + rise + 0.5, cz, 0.28, 0.07, 0.28, C.dark, NS);
            if (lit) this.light(cx, topY + rise + 0.7, cz, 'smoke', {});
          }
        }
        // A light on the ceiling of each floor of a lived-in or militia building: on after dark, out if shot or if the place loses power.
        // Its light stays in the room, but for what falls out through an open front door.
        let hall = null;
        if (lit || mil) for (const fy of two ? [by, by + h + 0.15] : [by]) {
          const ly = fy + h - 0.32 + (two && fy === by ? 0 : 0), L = { kind: 'lamp', x: this.wx(0, 0), y: this.oy + ly - 0.1, z: this.wz(0, 0), ph: this.r() * 6.283, rad: Math.max(5, Math.min(9, Math.max(wd, dp) * 0.75)), site: this.site, indoor: 1, boost: lit && fy === by ? 1.7 : 1 };
          if (st.roof !== 'none') { L.room = fy === by ? this.room(0, 0, hw - t / 2, hd - t / 2, by + 0.02, two ? by + h + 0.06 : topY + 0.1, dx - doorW / 2, dx + doorW / 2, by + doorH) : this.room(0, 0, hw - t / 2, hd - t / 2, by + h + 0.06, topY + 0.1); if (fy === by) hall = L.room; }
          this.w.lights.push(L);
          this.prop('lamp', { light: L, hp: 1 }, () => { this.box(0, ly + 0.18, 0, 0.015, 0.14, 0.015, C.dark, NS); this.box(0, ly, 0, 0.11, 0.18, 0.11, C.lamp, { e: 128 }); });
        }
        // corner posts, and a darker band along the foot of the walls where the damp has got in
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box(sx * (hw + 0.012), by, sz * (hd + 0.012), 0.06, topY - by, 0.06, trim, NS);
        this.box(0, by, -hd - 0.012, hw, 0.3, 0.012, dkw, NS); this.box(-hw - 0.012, by, 0, 0.012, 0.3, hd, dkw, NS); this.box(hw + 0.012, by, 0, 0.012, 0.3, hd, dkw, NS);
        for (let i = 0; i < 3; i++) { const u = (r() - 0.5) * (wd - 1.6), hh = 0.3 + r() * 0.5; this.box(u, by + 0.3 + r() * (h - 1.1), -hd - 0.014, 0.3 + r() * 0.4, hh, 0.006, dkw, NS); }
        if (mil) { this.box(0, topY - 0.34, hd + 0.012, hw, 0.09, 0.008, [70, 76, 70], NS); this.box(0, topY - 0.34, -hd - 0.012, hw, 0.09, 0.008, [70, 76, 70], NS); }
        // Lived in (more of it with a higher Detail setting): a gutter and a downpipe under tiled or sheet eaves, a gas
        // bottle and a pot plant by the door, now and then an air-conditioner on the side wall or a dish on the roof, and
        // a painted board over a shop.
        const det = G.settings && G.settings.detail !== undefined ? G.settings.detail : 1;
        if (det > 0 && !st.stilts) {
          if (st.roof === 'gable') { for (const sz of [-1, 1]) this.box(0, topY - 0.12, sz * (hd + 0.36), hw + 0.3, 0.08, 0.05, C.metal, NS); this.box(hw + 0.28, by, hd + 0.38, 0.04, topY - by - 0.1, 0.04, C.metal, NS); }
          if (kind === 'home' || kind === 'store') {
            if (r() < 0.6) this.cyl(dx + doorW / 2 + 0.45, by, hd + 0.35, 0.16, 0.6, 6, [[196, 60, 44], [70, 110, 150], [210, 204, 190]][(r() * 3) | 0], NS);
            if (r() < 0.6) { const px = dx - doorW / 2 - 0.5; this.cyl(px, by, hd + 0.3, 0.2, 0.32, 6, [150, 92, 64], NS); this.box(px, by + 0.32, hd + 0.3, 0.2, 0.32, 0.2, [74, 112, 60], NS); }
            if (det > 1 && r() < 0.35) { this.box(hw + 0.2, by + h * 0.55, 0, 0.18, 0.4, 0.35, [196, 194, 186], NS); this.box(hw + 0.385, by + h * 0.55 + 0.05, 0, 0.006, 0.3, 0.28, [90, 90, 88], NS); }
            if (det > 1 && r() < 0.3) { const dy = topY + (st.roof === 'flat' ? 0.55 : 0.2); this.box(-hw + 0.5, dy, -hd + 0.4, 0.03, 0.5, 0.03, C.metal, NS); this.cyl(-hw + 0.5, dy + 0.42, -hd + 0.52, 0.32, 0.05, 8, [214, 212, 204], NS); }
          }
          if (kind === 'store' || o.bigDoor) this.box(dx, by + doorH + 0.18, hd + 0.06, Math.min(hw - 0.2, doorW / 2 + 0.8), 0.4, 0.03, [[176, 60, 44], [60, 96, 140], [200, 170, 60]][(r() * 3) | 0], NS);
        }
        // the way in: frame, step and door; or a wide opening with both doors standing open
        this.box(dx - doorW / 2 - 0.045, by, hd - t / 2, 0.045, doorH + 0.08, t / 2 + 0.03, trim, NS); this.box(dx + doorW / 2 + 0.045, by, hd - t / 2, 0.045, doorH + 0.08, t / 2 + 0.03, trim, NS);
        this.box(dx, by + doorH, hd - t / 2, doorW / 2 + 0.09, 0.08, t / 2 + 0.03, trim, NS);
        if (!st.stilts) this.box(dx, by, hd + 0.3, doorW / 2 + 0.15, 0.1, 0.28, C.stone, NS);
        if (o.bigDoor) { for (const sd of [-1, 1]) this.box(dx + sd * (doorW / 2 + 0.02), by + 0.05, hd + doorW / 4, 0.04, doorH - 0.05, doorW / 4, C.plank, NS); }
        else {
          const D = this.door(dx, by + 0.1, hd - t / 2, doorW - 0.04, doorH - 0.12, mil ? [80, 88, 84] : C.plank, true, 1, o.open !== undefined ? !!o.open : r() < (lit ? 0.3 : 0.55)); if (hall) hall.door = D;
          if (kind === 'home' && !st.stilts && r() < 0.45) { this.box(dx, by + doorH + 0.25, hd + 0.8, doorW / 2 + 0.5, 0.06, 0.8, st.roofCol, { solid: false, bottom: 1 }); for (const sd of [-1, 1]) this.box(dx + sd * (doorW / 2 + 0.4), by, hd + 1.5, 0.05, doorH + 0.25, 0.05, trim, NS); }
          if (kind === 'office' || kind === 'store') this.box(dx, by + doorH + 0.2, hd + 0.02, 0.5, 0.16, 0.015, [206, 198, 170], NS);
        }
        if (o.props !== false) this.furnish(kind, by + 0.12, X0, X1, Z0, Z1, dx, by + h, two, lit);
        if (USE[kind]) this.useOutside(kind, hw, hd, by, topY, dx, doorW, doorH, st);
        if (o.then) o.then({ hw, hd, by, topY, h, st, two, dx, doorW, rise: st.roof === 'thatch' ? 1.9 : st.steep ? 2.2 : 1.4 });
        if (two) { const fy = by + h + 0.15; this.bed(X1 - 0.6, fy, Z1 - 1.2, 0, [110, 84, 70]); if (wd > 7) this.bed(X1 - 1.8, fy, Z1 - 1.2, 0); this.shelf(-0.2, fy, Z1 - 0.2, Math.PI, 1.4, 'tins'); this.table(X0 + 1.2, fy, Z1 - 1.0, 0.3, 0.5, 0.35); this.chair(X0 + 1.2, fy, Z1 - 1.65, 0); }
        if (o.loft) {
          // a hay loft over the back half, reached by a ladder
          const ly = by + 2.45, lz2 = (Z0 + 0.2) / 2 - 0.1;
          this.box(0, ly, (Z0 - 0.2) / 2, hw - t, 0.12, (-0.2 - Z0) / 2, C.plank, { bottom: 1 });
          for (const sx of [-1, 0, 1]) this.box(sx * (hw - t - 0.2), by + 0.12, -0.2, 0.09, ly - by - 0.12, 0.09, C.dark);
          this.ladder(hw - t - 0.9, -0.05, by + 0.12, ly + 0.12, 0, -1);
          for (let i = 0; i < 4; i++) this.bale(X0 + 0.9 + i * 1.3, ly + 0.12, Z0 + 0.7 + (i % 2) * 0.5, (r() - 0.5) * 0.4);
          this.box(0, ly + 0.12, -0.25, hw - t - 1.6, 0.8, 0.03, C.wood, NS);
        }
        // (0.13: drawn once the whole place is built, so the loose things keep clear of everything in it)
        { const fr = [this.ox, this.oz, this.oy, this.rot, this.c, this.s, this.mb, this.site, this.foot], arg = { hw, hd, by, topY, h, two, st, kind, lit, mil, dx, doorW, doorH, wd, dp, X0, X1, Z0, Z1, t, props: o.props };
          this.later.push(() => { [this.ox, this.oz, this.oy, this.rot, this.c, this.s, this.mb, this.site, this.foot] = fr; this._more(arg); }); }
        if (lit) r();                                                             // (a second lamp used to hang here: the one on the ceiling is brighter instead, so shooting it out leaves the room dark)
      });
    }
    // More to look at on a building, inside and out (0.10). It draws from a random stream of its own, seeded by where the
    // building stands, and nothing here is solid, so loot, doors and everything else in the place stay where they were.
    _more(a) { const r0 = this.r; try { this._more2(a); } finally { this.r = r0; } }
    _more2(a) {
      const { hw, hd, by, topY, h, two, st, kind, lit, mil, dx, doorW, doorH, wd, dp, X0, X1, Z0, Z1, t } = a;
      const q = this.r = G.rng(G.hashI(Math.round(this.ox * 8), Math.round(this.oz * 8), 1013)), NS = { solid: false }, pick = L => L[(q() * L.length) | 0];   // (box() draws on this.r for its shading too)
      const W = st.wall, mul = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)], home = kind === 'home';
      const face = (side, u, y, hu, hy, col, off) => { const o = off || 0.016;
        if (side === 0) this.box(u, y, hd + o, hu, hy, 0.006, col, NS); else if (side === 1) this.box(u, y, -hd - o, hu, hy, 0.006, col, NS);
        else if (side === 2) this.box(hw + o, y, u, 0.006, hy, hu, col, NS); else this.box(-hw - o, y, u, 0.006, hy, hu, col, NS); };
      const span = side => side < 2 ? hw - 0.5 : hd - 0.5;
      // weathering: peeling paint and patches where the render has come away, streaks under the eaves, moss on the shady side
      const plaster = !mil && W[0] > 150;
      for (let i = 0, n = mil ? 3 : 4 + ((q() * 3) | 0); i < n; i++) {
        const side = 1 + ((q() * 3) | 0), u = (q() * 2 - 1) * span(side), y = by + 0.4 + q() * (topY - by - 1.2);
        face(side, u, y, 0.15 + q() * 0.35, 0.12 + q() * 0.3, plaster && q() < 0.5 ? [150, 96, 74] : q() < 0.5 ? mul(W, 1.1) : mul(W, 0.8));
      }
      for (let i = 0; i < 3; i++) { const side = (q() * 4) | 0, u = (q() * 2 - 1) * span(side), hy = 0.5 + q() * 1.1; face(side, u, topY - 0.12 - hy, 0.04 + q() * 0.06, hy, mil ? [124, 84, 58] : mul(W, 0.72), 0.018); }
      face(1, 0, by, hw, 0.16 + q() * 0.22, [84, 98, 68], 0.02);
      if (!mil && q() < 0.5) face(3, 0, by, hd, 0.1 + q() * 0.15, [84, 98, 68], 0.02);
      // shutters beside the windows at the back and on the side of a home; boards across them where nobody lives
      if (home && !st.stilts) {
        const sc = pick([[70, 96, 80], [60, 80, 110], [120, 60, 50], [96, 92, 84], [58, 66, 58]]), wy = by + 0.95;
        const back = wd > 4 ? (wd > 8.5 ? [-hw + wd * 0.27, -hw + wd * 0.73] : [0]) : [];
        for (const u of back) {
          if (!lit && q() < 0.45) { for (let k = 0; k < 3; k++) this.box(u, wy + 0.2 + k * 0.3, -hd - 0.05, 0.62, 0.07, 0.02, C.plank, { solid: false, yaw: (q() - 0.5) * 0.25 }); continue; }
          if (q() < 0.7) for (const sd of [-1, 1]) this.box(u + sd * 0.78, wy, -hd - 0.04, 0.24, 1.0, 0.02, q() < 0.12 ? mul(sc, 0.7) : sc, { solid: false, yaw: q() < 0.1 ? 0.3 * sd : 0 });
          if (lit && q() < 0.5) { this.box(u, wy - 0.3, -hd - 0.15, 0.55, 0.18, 0.12, [110, 84, 60], NS); for (let k = 0; k < 4; k++) this.box(u - 0.4 + k * 0.27, wy - 0.12, -hd - 0.15, 0.07, 0.09, 0.06, pick([[196, 60, 60], [220, 200, 70], [200, 120, 170], [80, 130, 60]]), NS); }
        }
        if (dp > 3.6) { const sx = -hw - 0.04; if (!lit && q() < 0.4) { for (let k = 0; k < 3; k++) this.box(sx - 0.01, wy + 0.2 + k * 0.3, 0, 0.02, 0.07, 0.62, C.plank, { solid: false, yaw: (q() - 0.5) * 0.25 }); } else if (q() < 0.6) for (const sd of [-1, 1]) this.box(sx, wy, sd * 0.78, 0.02, 1.0, 0.24, sc, NS); }
      }
      // by the door: a house number, a lamp over it, a boot scraper; on the side wall a meter box with its wire up to the eaves
      if (!mil) { this.box(dx + doorW / 2 + 0.3, by + 1.6, hd + 0.02, 0.07, 0.07, 0.008, [200, 196, 180], NS); if (q() < 0.5) { this.box(dx, by + doorH + 0.35, hd + 0.1, 0.06, 0.1, 0.1, C.dark, NS); this.box(dx, by + doorH + 0.22, hd + 0.16, 0.07, 0.1, 0.07, [230, 220, 170], NS); } }
      if (!st.stilts && q() < 0.7) this.item(() => { const mz = (q() - 0.5) * (dp - 1.4); this.box(hw + 0.07, by + 1.3, mz, 0.06, 0.35, 0.18, mil ? [96, 104, 98] : [150, 150, 144], NS); this.box(hw + 0.05, by + 1.65, mz, 0.015, topY - by - 1.75, 0.015, C.dark, NS); });
      if (mil) { this.box(-hw + 0.8, by + 1.9, hd + 0.02, 0.35, 0.18, 0.006, [236, 230, 210], NS); this.box(-hw + 0.8, by + 1.92, hd + 0.026, 0.25, 0.11, 0.004, [40, 44, 40], NS);
        if (q() < 0.5) this.item(() => { this.box(hw - 0.6, by + 1.2, hd + 0.05, 0.4, 0.04, 0.04, [180, 50, 40], NS); for (let k = 0; k < 3; k++) this.cyl(hw - 0.9 + k * 0.3, by + 0.75, hd + 0.12, 0.1, 0.3, 6, [190, 54, 44], NS); }); }
      // a rain barrel under the downpipe of a pitched roof
      if (st.roof === 'gable' && !st.stilts && q() < 0.6) { const bc = pick([[88, 96, 84], [70, 74, 80], [110, 84, 60]]); this.item(() => this.cyl(hw + 0.32, by, hd + 0.62, 0.3, 0.85, 7, bc, NS)); }
      // ---- what the people who lived here left behind when they went
      if (home && !st.stilts && !mil) {
        // a bicycle leaning on the side wall
        if (q() < 0.45 && dp > 3) { const bz = (q() - 0.5) * (dp - 2.4), bc = pick([[60, 70, 110], [130, 50, 46], [40, 44, 46], [70, 96, 70]]); this.item(() => {
          for (const wz of [-0.52, 0.52]) for (let k = 0; k < 10; k++) { const a = k / 10 * 6.2832; this.box(-hw - 0.2, by + 0.33 + Math.sin(a) * 0.3, bz + wz + Math.cos(a) * 0.3, 0.02, 0.03, 0.03, C.dark, NS); }
          this.box(-hw - 0.2, by + 0.62, bz, 0.015, 0.025, 0.42, bc, NS); this.box(-hw - 0.2, by + 0.45, bz + 0.1, 0.015, 0.2, 0.02, bc, NS);
          this.box(-hw - 0.2, by + 0.86, bz - 0.4, 0.04, 0.02, 0.07, [50, 40, 34], NS); this.box(-hw - 0.2, by + 0.9, bz + 0.48, 0.2, 0.015, 0.015, C.dark, NS); this.box(-hw - 0.2, by, bz, 0.05, 0.9, 0.85, C.dark, { ghost: 1, solid: false, foot: 1 }); }); }
        // a wheelbarrow tipped up against the back wall
        if (q() < 0.35) { const wx = (q() - 0.5) * (wd - 2.5), wc = pick([[90, 110, 90], [120, 120, 116], [150, 70, 50]]); this.item(() => {
          this.box(wx, by + 0.45, -hd - 0.45, 0.3, 0.32, 0.12, wc, NS); this.box(wx, by + 0.1, -hd - 0.62, 0.04, 0.1, 0.1, C.dark, NS);
          for (const sd of [-0.22, 0.22]) this.box(wx + sd, by + 0.6, -hd - 0.3, 0.02, 0.55, 0.02, C.wood, NS); }); }
        // a pile of split logs and the block they were chopped on
        if (q() < 0.45) { const lz = (q() - 0.5) * (dp - 2), ax = q() < 0.6; this.item(() => { for (let k = 0; k < 3; k++) this.box(hw + 0.25, by + 0.1 + k * 0.17, lz, 0.13, 0.08, 0.6 - k * 0.12, [120 - k * 6, 88, 60], NS);
          this.cyl(hw + 0.85, by, lz + 0.9, 0.24, 0.42, 7, [130, 100, 70], NS); if (ax) this.box(hw + 0.85, by + 0.6, lz + 0.9, 0.02, 0.2, 0.02, C.wood, { solid: false, yaw: 0.3 }); }); }
        // pots by the door, the plants in them dead or run wild
        if (q() < 0.5) for (let k = 0; k < 2 + ((q() * 2) | 0); k++) { const px = dx - doorW / 2 - 0.35 - k * 0.38, ph = 0.06 + q() * 0.14, pc = q() < 0.5 ? [96, 84, 60] : [70, 96, 60]; this.item(() => { this.cyl(px, by, hd + 0.25, 0.13, 0.24, 6, [150, 84, 60], NS); this.box(px, by + 0.24, hd + 0.25, 0.1, ph, 0.1, pc, NS); }); }
        // a suitcase dropped by the door, as if whoever carried it was told there was no room for it
        if (q() < 0.22) { const sx = dx + doorW / 2 + 0.6 + q() * 0.5, sc = pick([[96, 64, 44], [60, 64, 70], [110, 40, 40]]), sy = q() * 1.5; this.item(() => this.box(sx, by, hd + 0.7, 0.32, 0.22, 0.12, sc, { solid: false, yaw: sy })); }
        // a child's ball in the grass
        if (q() < 0.2) { const bx = dx + (q() - 0.5) * 4, bz = hd + 1.4 + q() * 2, bc = pick([[200, 60, 50], [60, 110, 190], [220, 190, 60]]); this.item(() => this.cyl(bx, by, bz, 0.11, 0.21, 7, bc, NS)); }
      }
      // ---- inside: pictures and a clock on the walls, curtains, a beam across the ceiling, and what each kind of room keeps
      if (a.props === false) return;
      const fy = by + 0.12, ceil = by + h, PI = Math.PI, IW = X1 - X0, ID = Z1 - Z0;
      const onBack = (u, y, hu, hy, col) => this.box(u, y, Z0 + 0.012, hu, hy, 0.008, col, NS), onLeft = (u, y, hu, hy, col) => this.box(X0 + 0.012, y, u, 0.008, hy, hu, col, NS);
      this.box(0, ceil - 0.18, (Z0 + Z1) / 2, IW / 2, 0.14, 0.09, mul(st.trim, 0.9), NS);
      if (!mil) {
        if (kind !== 'church') for (let i = 0; i < 2; i++) { const u = (q() * 2 - 1) * (IW / 2 - 1.2), c = pick([[150, 120, 80], [90, 104, 120], [120, 96, 70]]); onBack(u, fy + 1.45, 0.22 + q() * 0.12, 0.17 + q() * 0.1, mul(c, 0.6)); onBack(u, fy + 1.49, 0.18, 0.14, c); }
        if (IW > 4) { onBack(X1 - 1.4, fy + 1.75, 0.15, 0.15, [70, 60, 50]); onBack(X1 - 1.4, fy + 1.78, 0.12, 0.12, [226, 220, 200]); }
        if (ID > 3.5 && q() < 0.8) { const cc = pick([[150, 60, 56], [80, 100, 70], [190, 176, 140]]); for (const sd of [-1, 1]) onLeft(sd * 0.68, fy + 0.85, 0.12, 1.2, cc); }
      } else { onBack(-0.4, fy + 1.4, 0.4, 0.3, [196, 188, 150]); onBack(0.6, fy + 1.55, 0.18, 0.24, [226, 222, 210]); }
      if (home) {
        // a kitchen along the back wall: cupboards, a worktop, a sink under a shelf of plates; a wardrobe by the side wall
        if (IW > 6.2) { const k0 = X0 + 2.4, k1 = Math.min(X1 - 1.0, k0 + 2.2); if (k1 - k0 > 0.8) this.item(() => { const km = (k0 + k1) / 2, kh = (k1 - k0) / 2;
          this.box(km, fy, Z0 + 0.3, kh, 0.86, 0.29, [150, 140, 120], NS); this.box(km, fy + 0.86, Z0 + 0.3, kh + 0.02, 0.04, 0.31, [96, 84, 70], NS);
          this.box(km - kh * 0.4, fy + 0.8, Z0 + 0.3, 0.25, 0.08, 0.2, [180, 186, 190], NS); this.box(km, fy + 1.55, Z0 + 0.15, kh, 0.03, 0.14, C.wood, NS);
          for (let k = 0; k < 4; k++) this.box(km - kh + 0.25 + k * 0.3, fy + 1.58, Z0 + 0.12, 0.1, 0.1, 0.01, [214, 210, 196], NS); }); }
        if (ID > 4.2 && IW > 5) this.item(() => { this.box(X0 + 0.33, fy, Z0 + 2.9, 0.3, 1.9, 0.5, mul(C.wood, 0.9), NS); this.box(X0 + 0.64, fy + 0.2, Z0 + 2.9, 0.005, 1.5, 0.005, C.dark, NS); });
        if (lit) this.item(() => { this.box((X0 + X1) / 2 + 0.6, fy, Z1 - 0.9, 0.45, 0.42, 0.4, [110, 70, 54], NS); this.box((X0 + X1) / 2 + 0.6, fy + 0.42, Z1 - 0.62, 0.45, 0.35, 0.1, [110, 70, 54], NS); });
        // packed in a hurry: an open case on the floor with clothes spilling out, papers dropped and trodden in
        if (!lit && q() < 0.5 && IW > 4) { const cx = X0 + 1.2 + q() * (IW - 2.4), cz = Z0 + 2.3, cc = [0, 1, 2].map(() => [pick([[150, 140, 120], [90, 100, 130], [140, 70, 60]]), q()]); this.item(() => { this.box(cx, fy, cz, 0.36, 0.1, 0.24, [96, 64, 44], NS); this.box(cx, fy + 0.1, cz - 0.27, 0.36, 0.24, 0.02, [96, 64, 44], NS);
          for (let k = 0; k < 3; k++) this.box(cx - 0.2 + k * 0.2, fy + 0.1, cz + 0.05 + (k % 2) * 0.25, 0.14, 0.02, 0.12, cc[k][0], { solid: false, yaw: cc[k][1] }); }); }
        if (q() < 0.55) for (let k = 0; k < 3 + ((q() * 4) | 0); k++) this.box(X0 + 0.6 + q() * (IW - 1.2), fy + 0.004, Z0 + 0.6 + q() * (ID - 1.2), 0.1, 0.002, 0.14, [222, 218, 200], { solid: false, yaw: q() * 3 });
      } else if (kind === 'barracks') {
        // footlockers at the end of the bunks, coats on pegs, a stove with its pipe up through the roof
        for (let x = X0 + 0.55; x < X1 - 2.2; x += 1.25) { this.item(() => this.box(x, fy, Z0 + 2.2, 0.35, 0.32, 0.2, [70, 80, 62], NS)); if (q() < 0.5) { const cc = pick([[78, 90, 64], [60, 64, 58]]); this.item(() => this.box(x + 0.4, fy + 1.4, Z0 + 0.02, 0.15, 0.45, 0.06, cc, NS)); } }
        if (IW > 5) this.item(() => { const sx = (X0 + X1) / 2 + 0.8, sz = Z1 - 1.5; this.box(sx, fy, sz, 0.28, 0.6, 0.28, [52, 50, 50], NS); this.box(sx, fy + 0.6, sz, 0.06, ceil - fy - 0.6 + 0.6, 0.06, [60, 58, 58], NS); });
      } else if (kind === 'office') {
        // filing cabinets, a phone on the wall, a map pinned up, a waste bin
        for (let k = 0; k < 2; k++) this.item(() => this.box(X1 - 0.3, fy, Z1 - 0.6 - k * 0.55, 0.25, 1.3, 0.25, [96, 104, 98], NS));
        onLeft(Z0 + 1.2 > Z1 - 1 ? 0 : Z0 + 1.6, fy + 1.1, 0.5, 0.4, [190, 186, 160]); this.box(X0 + 0.02, fy + 1.45, Z1 - 0.8, 0.04, 0.2, 0.1, [40, 40, 42], NS);
        this.item(() => this.cyl(0.9, fy, Z0 + 1.0, 0.14, 0.35, 6, [70, 74, 70], NS));
      } else if (USE[kind]) {
        // (each has its own things: see furnishUse)
      } else if (kind === 'guard') {
        this.box(X1 - 0.25, fy + 1.3, Z1 - 0.5, 0.02, 0.35, 0.25, [196, 188, 150], NS); this.item(() => this.box(X0 + 0.25, fy, Z1 - 0.35, 0.2, 0.45, 0.15, [150, 60, 50], NS));
      } else {
        // a store, a barn or a workshop: a pegboard of tools, a vice on a bench, oil cans, a coil of rope, a lantern on a hook
        onBack((X0 + X1) / 2, fy + 1.3, Math.min(1.2, IW / 3), 0.5, [150, 128, 96]);
        for (let k = 0; k < 6; k++) onBack((X0 + X1) / 2 - 1.0 + k * 0.4, fy + 1.15 + (k % 2) * 0.25, 0.03, 0.22, C.metal);
        for (let k = 0; k < 3; k++) { const cc = pick([[170, 50, 40], [60, 90, 60], [190, 160, 60]]); this.item(() => this.cyl(X1 - 0.5 - k * 0.32, fy, Z1 - 0.4, 0.12, 0.35, 6, cc, NS)); }
        this.item(() => this.cyl(X0 + 0.6, fy, Z1 - 0.6, 0.35, 0.18, 8, [170, 150, 100], NS)); this.item(() => this.box(X0 + 0.4, ceil - 0.8, (Z0 + Z1) / 2, 0.08, 0.16, 0.08, [70, 66, 60], NS));
      }
    }
    // What goes inside, by what the place is for. The middle of the room and the way in from the door are left clear.
    furnish(kind, fy, X0, X1, Z0, Z1, dx, ceil, two, lit) {
      const r = this.r, wd = X1 - X0, dp = Z1 - Z0, PI = Math.PI, NS = { solid: false };
      const sx0 = two ? X0 + 3.6 : X0;                              // keep clear of the stairs in a two-storey house
      if (kind === 'home') {
        if (!two) { this.bed(X0 + 0.6, fy, Z0 + 1.1, 0, [[120, 116, 100], [110, 84, 70], [84, 98, 110]][(r() * 3) | 0]); if (wd > 5.2 && r() < 0.6) this.bed(X0 + 1.75, fy, Z0 + 1.1, 0); }
        if (ceil - fy > 2 && wd > 4.6) this.stove(X1 - 0.45, fy, Z0 + 0.45, ceil);
        if (wd > 4.4) { const tx = clamp(X1 - 1.5, sx0 + 1.2, X1 - 1.1), tz = dp > 3.8 ? 0.2 : Z0 + 1.6; this.table(tx, fy, tz, 0, 0.6, 0.42); this.chair(tx - 0.2, fy, tz + 0.7, PI); this.chair(tx + 0.25, fy, tz - 0.7, 0); this.prop('bottle', {}, () => this.box(tx + 0.2, fy + 0.76, tz, 0.04, 0.22, 0.04, [70, 110, 70])); this.prop('can', {}, () => { const r0 = this.r; this.r = () => 0.5; this.box(tx + 0.02, fy + 0.76, tz - 0.12, 0.033, 0.12, 0.033, [150, 152, 146]); this.box(tx + 0.02, fy + 0.8, tz - 0.12, 0.034, 0.05, 0.034, [176, 60, 44], { solid: false }); this.r = r0; }); this.box(tx - 0.2, fy + 0.76, tz + 0.1, 0.09, 0.02, 0.09, [200, 196, 180], NS); }
        if (dp > 4) this.shelf(X0 + 0.2, fy, Z1 - 1.2, PI / 2, 1.3, r() < 0.5 ? 'bottles' : 'tins');
        this.box((sx0 + X1) / 2, fy, (Z0 + Z1) / 2 + 0.3, Math.min(1.1, wd / 4), 0.012, 0.7, [[128, 70, 60], [70, 84, 110], [120, 104, 70]][(r() * 3) | 0], NS);        // rug
        if (r() < 0.6) this.box(X1 - 0.4, fy, Z1 - 0.5, 0.3, 0.55, 0.3, C.crate, { yaw: 0.2 });
      } else if (kind === 'barracks') {
        for (let x = X0 + 0.55; x < X1 - 2.2; x += 1.25) this.bunk(x, fy, Z0 + 1.05, 0);
        for (let i = 0; i < 3; i++) this.locker(X1 - 0.3, fy, Z0 + 0.4 + i * 0.55, -PI / 2);
        if (dp > 4.5) { this.rack(X0 + 0.16, fy, Z1 - 1.3, PI / 2); this.desk(X1 - 1.1, fy, Z1 - 0.7, PI, true); this.chair(X1 - 1.1, fy, Z1 - 1.35, 0); }
        this.crates(X1 - 1.2, 0.2, 1);
      } else if (kind === 'office') {
        this.desk(0.3, fy, Z0 + 1.0, 0, true); this.chair(0.3, fy, Z0 + 0.4, 0); this.board(-0.4, fy, Z0 + 0.02, 0);
        this.locker(X1 - 0.3, fy, Z0 + 0.4, -PI / 2); this.locker(X1 - 0.3, fy, Z0 + 0.95, -PI / 2);
        if (wd > 5) { this.shelf(X0 + 0.2, fy, 0, PI / 2, 1.4, 'boxes'); this.table(X0 + 1.3, fy, Z1 - 0.9, 0, 0.5, 0.4); this.chair(X0 + 1.3, fy, Z1 - 0.3, PI); this.prop('bottle', {}, () => this.box(X0 + 1.4, fy + 0.76, Z1 - 0.9, 0.04, 0.22, 0.04, [120, 84, 50])); this.prop('can', {}, () => { const r0 = this.r; this.r = () => 0.5; this.box(X0 + 1.2, fy + 0.76, Z1 - 0.8, 0.033, 0.12, 0.033, [150, 152, 146]); this.box(X0 + 1.2, fy + 0.8, Z1 - 0.8, 0.034, 0.05, 0.034, [70, 110, 150], { solid: false }); this.r = r0; }); }
      } else if (kind === 'guard') {
        this.table(X0 + 0.55, fy, Z0 + 0.5, 0, 0.42, 0.3); this.box(X0 + 0.5, fy + 0.76, Z0 + 0.45, 0.16, 0.16, 0.12, [60, 68, 56], NS); this.chair(X0 + 0.6, fy, Z0 + 1.1, PI);
        this.prop('bottle', {}, () => this.box(X0 + 0.85, fy + 0.76, Z0 + 0.55, 0.035, 0.2, 0.035, [70, 110, 70]));
        if (wd > 2.7) this.locker(X1 - 0.3, fy, Z0 + 0.35, -PI / 2);
      } else if (USE[kind]) {
        this.furnishUse(kind, fy, X0, X1, Z0, Z1, dx, ceil, two, sx0);
      } else if (kind === 'barn') {
        for (let i = 0; i < 5; i++) this.bale(X0 + 0.8 + (i % 3) * 1.2, fy + ((i / 3) | 0) * 0.5, Z0 + 0.6, (r() - 0.5) * 0.3);
        for (let i = 0; i < 2; i++) { const zz = Z0 + 2 + i * 1.6; if (zz < Z1 - 1) this.box(X1 - 1.1, fy, zz, 1.1, 1.1, 0.04, C.wood); }
        this.box(X0 + 0.1, fy + 1.3, 0.4, 0.03, 0.04, 0.6, C.dark, NS); for (let i = 0; i < 3; i++) this.box(X0 + 0.12, fy + 0.4, 0.4 + (i - 1) * 0.4, 0.02, 0.9, 0.02, C.wood, NS);        // tools on a rail
        this.sacks(X1 - 1.0, fy, Z1 - 0.6, 3); this.box(X0 + 0.5, fy, Z1 - 0.7, 0.35, 0.35, 0.5, C.metal);
      } else {
        // a store or a workshop: shelves down the back, drums and sacks, a bench
        for (let x = X0 + 1.0; x < X1 - 0.8; x += 1.9) this.shelf(x, fy, Z0 + 0.2, 0, 1.6, 'boxes');
        this.cyl(X1 - 0.5, fy, Z0 + 1.3, 0.34, 0.95, 6, C.drum); if (wd > 6) this.cyl(X1 - 0.5, fy, Z0 + 2.1, 0.34, 0.95, 6, [150, 60, 50]);
        this.sacks(X0 + 0.5, fy, Z0 + 1.4, 4);
        if (dp > 4.4) { this.table(X0 + 0.5, fy, Z1 - 1.3, PI / 2, 0.8, 0.4); this.box(X0 + 0.45, fy + 0.76, Z1 - 1.5, 0.12, 0.1, 0.2, [150, 60, 50], NS); this.box(X0 + 0.5, fy + 0.76, Z1 - 1.0, 0.04, 0.03, 0.2, C.metal, NS); }
      }
    }
    // ---- 0.13: places with somebody in them. Where that person stands goes on the site (posts: world x, z, floor y,
    // facing, what they do), and the islanders' code puts someone there.
    post(lx, ly, lz, fx, fz, role) { const s = this.site; if (!s) return; (s.posts || (s.posts = [])).push([this.wx(lx, lz), this.wz(lx, lz), this.oy + ly, Math.atan2(fx * this.c - fz * this.s, -(fx * this.s + fz * this.c)), role]); }
    // a counter along the back of the room, from a to b, standing at z
    counter(a, b, fy, z, col, top) { const m = (a + b) / 2, h = (b - a) / 2, NS = { solid: false }; this.box(m, fy, z, h, 0.98, 0.27, col); this.box(m, fy + 0.98, z, h + 0.04, 0.05, 0.31, top, NS); this.box(m, fy + 0.1, z + 0.272, h, 0.06, 0.004, [Math.max(0, col[0] - 30), Math.max(0, col[1] - 26), Math.max(0, col[2] - 20)], NS); }
    stool(x, fy, z) { const NS = { solid: false }; this.cyl(x, fy + 0.66, z, 0.17, 0.05, 7, [96, 70, 50], NS); this.box(x, fy, z, 0.03, 0.66, 0.03, C.dark, NS); this.box(x, fy + 0.22, z, 0.13, 0.02, 0.02, C.dark, NS); this.box(x, fy, z, 0.15, 0.7, 0.15, C.dark, { ghost: 1, solid: false, foot: 1 }); }
    furnishUse(kind, fy, X0, X1, Z0, Z1, dx, ceil, two, sx0) {
      const NS = { solid: false }, r = this.r, PI = Math.PI, wd = X1 - X0;
      const away = (L, d) => L.filter(x => Math.abs(x - dx) > d);         // keep the way in from the door clear
      if (kind === 'shop' || kind === 'pub') {
        const pub = kind === 'pub', a = Math.max(X0 + 0.4, sx0 + 0.25), b = X1 - (pub ? 0.4 : 1.1), cz = Z0 + 1.55;
        if (b - a > 1.0) {
          this.counter(a, b, fy, cz, pub ? [92, 60, 42] : [126, 100, 70], pub ? [70, 44, 30] : [96, 76, 54]);
          const m = (a + b) / 2;
          if (pub) {
            // bottles behind the bar, taps on it, stools in front, a slate of what there is
            for (let x = a + 0.8; x < b - 0.3; x += 1.7) if (!two || x > sx0 + 0.9) this.shelf(x, fy, Z0 + 0.2, 0, 1.5, 'bottles');
            for (let k = 0; k < 3; k++) this.box(m - 0.3 + k * 0.3, fy + 1.03, cz - 0.05, 0.02, 0.22, 0.02, [176, 150, 80], NS);
            for (let x = a + 0.4; x < b - 0.2; x += 0.85) this.stool(x, fy, cz + 0.7);
            this.box(m, fy + 1.03, cz + 0.12, 0.05, 0.12, 0.05, [150, 120, 60], NS); this.box(m + 0.5, fy + 1.03, cz + 0.05, 0.04, 0.1, 0.04, [200, 196, 180], NS);
          } else {
            // shelves of tins and jars, the till, a ledger, a scale
            for (let x = a + 0.8; x < b - 0.3; x += 1.7) if (!two || x > sx0 + 0.9) this.shelf(x, fy, Z0 + 0.2, 0, 1.5, r() < 0.5 ? 'tins' : 'bottles');
            this.box(m + (b - a) * 0.3, fy + 1.03, cz, 0.18, 0.15, 0.14, [70, 74, 70], NS); this.box(m + (b - a) * 0.3, fy + 1.18, cz + 0.06, 0.12, 0.05, 0.06, [40, 42, 40], NS);
            this.box(m - (b - a) * 0.25, fy + 1.03, cz, 0.16, 0.02, 0.12, [226, 220, 196], NS);
            this.box(m, fy + 1.03, cz - 0.05, 0.1, 0.03, 0.1, [170, 150, 90], NS); this.box(m, fy + 1.06, cz - 0.05, 0.02, 0.12, 0.02, [170, 150, 90], NS);
          }
          this.post(m, fy, Z0 + 0.82, 0, 1, kind);
        }
        if (pub) {
          // tables in the front half, a barrel or two, the stove
          for (const x of away([X0 + 1.2, X1 - 1.3], 1.5)) { const z = Z1 - 1.25; this.table(x, fy, z, 0, 0.5, 0.45); this.chair(x - 0.75, fy, z, PI / 2); this.chair(x + 0.75, fy, z, -PI / 2); this.box(x + 0.15, fy + 0.76, z, 0.05, 0.12, 0.05, [200, 196, 180], NS); }
          this.cyl(X1 - 0.45, fy, Z0 + 2.4, 0.36, 0.95, 8, [110, 76, 50]); this.box(X1 - 0.45, fy + 0.3, Z0 + 2.4, 0.37, 0.04, 0.37, C.dark, NS); this.box(X1 - 0.45, fy + 0.7, Z0 + 2.4, 0.37, 0.04, 0.37, C.dark, NS);
          if (ceil - fy > 2 && !two) this.stove(X0 + 0.45, fy, (Z0 + Z1) / 2 + 0.6, ceil);
          this.box(X0 + 0.015, fy + 1.4, Z0 + 2.2, 0.008, 0.3, 0.4, [40, 46, 40], NS); for (let k = 0; k < 3; k++) this.box(X0 + 0.022, fy + 1.55 - k * 0.1, Z0 + 2.2, 0.004, 0.012, 0.3, [220, 220, 210], NS);
        } else {
          // crates of what grows on the island, sacks of flour, a barrel of paraffin
          this.sacks(X1 - 0.8, fy, Z1 - 0.7, 3); this.cyl(X1 - 0.5, fy, Z0 + 2.5, 0.3, 0.85, 7, [150, 60, 50]);
          for (const x of away([X0 + 0.7, X0 + 1.5], 1.2)) { this.box(x, fy, Z1 - 0.55, 0.36, 0.42, 0.28, C.crate); this.box(x, fy + 0.42, Z1 - 0.55, 0.33, 0.06, 0.25, [[110, 140, 60], [190, 120, 50], [150, 60, 50], [200, 180, 120]][(r() * 4) | 0], NS); }
        }
      } else if (kind === 'church') {
        // pews either side of an aisle, the altar at the far end with candles and a cross, a lectern
        const pw = Math.min(1.3, (wd - 1.6) / 4), px = 0.75 + pw;
        for (let z = Z1 - 1.7; z > Z0 + 3.0; z -= 1.15) for (const sx of [-1, 1]) {
          this.box(sx * px, fy, z, pw, 0.45, 0.2, [104, 76, 52]); this.box(sx * px, fy + 0.45, z + 0.19, pw, 0.5, 0.03, [96, 70, 48], NS);
          this.box(sx * px, fy + 0.18, z - 0.42, pw * 0.95, 0.06, 0.08, [84, 62, 44], NS);
        }
        this.box(0, fy, Z0 + 1.0, 0.95, 0.95, 0.42, [170, 164, 150]); this.box(0, fy + 0.95, Z0 + 1.0, 1.0, 0.03, 0.46, [226, 222, 208], NS); this.box(0, fy + 0.5, Z0 + 1.43, 0.6, 0.42, 0.006, [140, 40, 44], NS);
        for (const sx of [-1, 1]) { this.box(sx * 0.7, fy + 0.98, Z0 + 0.95, 0.03, 0.08, 0.03, [180, 160, 110], NS); this.box(sx * 0.7, fy + 1.06, Z0 + 0.95, 0.02, 0.16, 0.02, [236, 230, 210], NS); this.box(sx * 0.7, fy + 1.22, Z0 + 0.95, 0.012, 0.03, 0.012, C.fire, { solid: false, e: 255 }); }
        this.box(0, fy + 2.15, Z0 + 0.015, 0.05, 0.75, 0.012, [150, 120, 60], NS); this.box(0, fy + 2.6, Z0 + 0.015, 0.28, 0.05, 0.012, [150, 120, 60], NS);
        this.box(1.5, fy, Z0 + 2.2, 0.16, 1.05, 0.16, [96, 70, 48]); this.box(1.5, fy + 1.05, Z0 + 2.15, 0.24, 0.04, 0.2, [96, 70, 48], NS);
        this.light(0, fy + 1.3, Z0 + 1.0, 'fire', { rad: 4 });
        this.post(-1.2, fy, Z0 + 1.9, 0, 1, 'church');
      } else if (kind === 'harbor') {
        // the harbor master's desk and charts, lockers of life jackets, rope, a ship's bell
        this.desk(0.4, fy, Z0 + 1.0, 0, true); this.board(-0.8, fy, Z0 + 0.02, 0);
        this.table(X1 - 1.3, fy, Z1 - 1.2, 0, 0.7, 0.5); this.box(X1 - 1.3, fy + 0.76, Z1 - 1.2, 0.6, 0.004, 0.42, [210, 204, 176], NS); this.box(X1 - 1.15, fy + 0.765, Z1 - 1.1, 0.25, 0.003, 0.2, [140, 170, 190], NS);
        this.locker(X1 - 0.3, fy, Z0 + 0.4, -PI / 2); for (let k = 0; k < 3; k++) this.box(X0 + 0.07, fy + 1.1, Z0 + 1.2 + k * 0.5, 0.05, 0.4, 0.17, [210, 110, 40], NS);
        this.cyl(X0 + 0.6, fy, Z1 - 0.6, 0.38, 0.2, 9, [170, 150, 100], NS); this.cyl(X0 + 0.6, fy + 0.2, Z1 - 0.6, 0.3, 0.12, 9, [160, 140, 92], NS);
        this.post(1.5, fy, Z0 + 0.75, 0, 1, 'harbor');
      }
    }
    // the board or sign outside each (in the house's own frame: the front is +z)
    useOutside(kind, hw, hd, by, topY, dx, doorW, doorH, st) {
      const NS = { solid: false }, side = dx + doorW / 2 + 0.75 < hw - 0.3 ? 1 : -1, sx = dx + side * (doorW / 2 + 0.75);
      if (kind === 'pub') {
        // a board on a bracket out from the wall, painted with a tankard
        this.box(sx, by + doorH + 0.55, hd + 0.45, 0.03, 0.03, 0.45, C.dark, NS); this.box(sx, by + doorH + 0.2, hd + 0.62, 0.03, 0.33, 0.3, [44, 70, 52], NS);
        for (const s2 of [-1, 1]) { this.box(sx + s2 * 0.032, by + doorH + 0.27, hd + 0.6, 0.002, 0.16, 0.1, [200, 170, 80], NS); this.box(sx + s2 * 0.032, by + doorH + 0.32, hd + 0.73, 0.002, 0.06, 0.03, [200, 170, 80], NS); }
        this.box(dx, by + doorH + 0.18, hd + 0.06, Math.min(hw - 0.2, doorW / 2 + 0.9), 0.36, 0.03, [44, 70, 52], NS); this.box(dx, by + doorH + 0.3, hd + 0.08, Math.min(hw - 0.4, doorW / 2 + 0.6), 0.1, 0.006, [200, 170, 80], NS);
      } else if (kind === 'shop') {
        // a striped awning over the front and the board over the door
        const aw = Math.min(hw - 0.15, 1.6), ac = clamp(dx, -hw + 0.1 + aw, hw - 0.1 - aw), ay = by + doorH + 0.45, n = 10;
        for (let k = 0; k < n; k++) this.box(ac - aw + (k + 0.5) * aw * 2 / n, ay, hd + 0.55, aw / n, 0.04, 0.55, k % 2 ? [206, 200, 186] : [150, 60, 50], { solid: false, bottom: 1 });
        this.box(ac, ay - 0.2, hd + 1.1, aw, 0.2, 0.01, [150, 60, 50], NS); for (const s2 of [-1, 1]) this.box(ac + s2 * aw, by, hd + 1.05, 0.03, ay - by, 0.03, C.wood, NS);
        this.box(dx, by + doorH + 0.12, hd + 0.04, Math.min(hw - 0.2, doorW / 2 + 0.8), 0.3, 0.025, [60, 96, 140], NS); this.box(dx, by + doorH + 0.22, hd + 0.067, Math.min(hw - 0.4, doorW / 2 + 0.5), 0.09, 0.005, [226, 220, 200], NS);
      } else if (kind === 'church') {
        this.box(sx, by + 0.9, hd + 0.03, 0.35, 0.45, 0.02, C.wood, NS); this.box(sx, by + 0.98, hd + 0.052, 0.28, 0.32, 0.004, [214, 208, 186], NS);
      } else if (kind === 'harbor') {
        // a life ring by the door, a ship's bell, and the board over the door
        for (let k = 0; k < 10; k++) { const a = k / 10 * 6.2832; this.box(sx + Math.cos(a) * 0.26, by + 1.5 + Math.sin(a) * 0.26, hd + 0.05, 0.085, 0.085, 0.04, k % 2 ? [226, 222, 210] : [210, 80, 40], { solid: false, yaw: 0 }); }
        this.box(-side * 0.3 + dx - side * (doorW / 2 + 0.2), by + doorH - 0.1, hd + 0.2, 0.02, 0.02, 0.2, C.dark, NS); this.cyl(-side * 0.3 + dx - side * (doorW / 2 + 0.2), by + doorH - 0.42, hd + 0.36, 0.12, 0.3, 8, [176, 140, 60], NS);
        this.box(dx, by + doorH + 0.12, hd + 0.04, Math.min(hw - 0.2, doorW / 2 + 0.8), 0.3, 0.025, [36, 52, 80], NS); this.box(dx, by + doorH + 0.22, hd + 0.067, Math.min(hw - 0.4, doorW / 2 + 0.5), 0.09, 0.005, [226, 220, 200], NS);
      }
    }
    // A church: a long hall with the door in the end wall, a bell turret on the ridge over the door, a cross on top.
    church(lx, lz, yaw, st, lit) {
      const wd = 7.4, dp = 13, h = 4.4;
      this.house(lx, lz, yaw, wd, dp, st, { h, kind: 'church', doorAt: wd / 2, lit, open: true, stairs: false, then: a => {
        const NS = { solid: false }, z = a.hd - 1.3, y0 = a.topY + a.rise * 0.45, y1 = a.topY + a.rise + 1.5;
        this.box(0, y0, z, 0.62, y1 - y0, 0.62, st.wall, NS); for (const s2 of [-1, 1]) { this.box(s2 * 0.63, y1 - 1.0, z, 0.006, 0.6, 0.3, C.dark, NS); this.box(0, y1 - 1.0, z + s2 * 0.63, 0.3, 0.6, 0.006, C.dark, NS); }
        this.cyl(0, y1 - 0.95, z, 0.24, 0.42, 8, [150, 120, 60], NS);
        this.box(0, y1, z, 0.7, 0.08, 0.7, st.trim, { solid: false, bottom: 1 }); this.roof(0, y1 + 0.08, z, 0.72, 0.72, 1.2, st.roofCol, st.wall);
        this.box(0, y1 + 1.25, z, 0.04, 0.8, 0.04, [60, 58, 54], NS); this.box(0, y1 + 1.75, z, 0.24, 0.045, 0.04, [60, 58, 54], NS);
      } }, 8);
    }
    // A big house: two floors, each split into a back and a front room by a wall with two doorways; a kitchen (with the
    // stairs) and a parlour below, bedrooms above.
    bigHouse(lx, lz, yaw, st, lit) {
      this.house(lx, lz, yaw, 12, 9, st, { floors: 2, lit, props: false, kind: 'home', then: a => {
        const t = 0.25, X0 = -a.hw + t, X1 = a.hw - t, Z0 = -a.hd + t, Z1 = a.hd - t, pz = Z0 + 3.4, NS = { solid: false }, PI = Math.PI, f0 = a.by + 0.12, f1 = a.by + a.h + 0.15, W = a.st.wall;
        this.wall(X0, pz, X1, pz, f0, a.h + 0.04, 0.15, W, [{ at: 4.5, w: 1.0, y0: 0, y1: 2.05 }, { at: 9.5, w: 1.0, y0: 0, y1: 2.05 }]);
        this.wall(X0, pz, X1, pz, f1, a.h, 0.15, W, [{ at: 4.5, w: 1.0, y0: 0, y1: 2.05 }, { at: 9.5, w: 1.0, y0: 0, y1: 2.05 }]);
        const clear = x => Math.abs(x - a.dx) > 1.3;
        // the kitchen: a run of cupboards and a sink along the back wall, the range, a table in the middle
        this.box((X0 + 3.7 + X1 - 1.0) / 2, f0, Z0 + 0.3, (X1 - 1.0 - X0 - 3.7) / 2, 0.86, 0.29, [150, 140, 120]); this.box((X0 + 3.7 + X1 - 1.0) / 2, f0 + 0.86, Z0 + 0.3, (X1 - 1.0 - X0 - 3.7) / 2 + 0.02, 0.04, 0.31, [96, 84, 70], NS);
        this.box(X0 + 5.2, f0 + 0.82, Z0 + 0.3, 0.3, 0.08, 0.2, [180, 186, 190], NS); this.stove(X1 - 0.45, f0, Z0 + 0.45, a.by + a.h);
        this.table(X0 + 7, f0, Z0 + 2.0, 0, 0.8, 0.45); for (const sx of [-1, 1]) this.chair(X0 + 7 + sx * 0.5, f0, Z0 + 2.7, PI); this.chair(X0 + 7, f0, Z0 + 1.3, 0);
        this.shelf(X1 - 0.2, f0, Z0 + 2.2, -PI / 2, 1.2, 'tins');
        // the parlour: the fireplace on the end wall, a settee and two chairs round a rug, a bookcase, a clock
        this.box(X0 + 0.3, f0, Z1 - 2.6, 0.3, 1.2, 0.8, C.stone); this.box(X0 + 0.45, f0 + 0.1, Z1 - 2.6, 0.16, 0.6, 0.45, [30, 28, 26], NS); this.box(X0 + 0.15, f0 + 1.2, Z1 - 2.6, 0.15, a.h - 1.2, 0.5, C.stone, NS);
        this.box(X0 + 2.6, f0, Z1 - 2.6, 1.3, 0.012, 0.9, [128, 70, 60], NS);
        this.box(X0 + 2.6, f0, Z1 - 3.95 + 0.4, 1.0, 0.42, 0.32, [96, 60, 50]); this.box(X0 + 2.6, f0 + 0.42, Z1 - 3.95 + 0.15, 1.0, 0.45, 0.1, [96, 60, 50], NS);
        for (const sx of [-1, 1]) if (clear(X0 + 2.6 + sx * 1.6)) this.chair(X0 + 2.6 + sx * 1.6, f0, Z1 - 2.0, PI + sx * 0.6);
        this.shelf(X1 - 0.2, f0, Z1 - 2.6, -PI / 2, 1.4, 'boxes'); this.box(X1 - 0.3, f0, pz + 0.4, 0.22, 1.9, 0.2, [96, 70, 48]); this.box(X1 - 0.52, f0 + 1.5, pz + 0.4, 0.004, 0.14, 0.14, [226, 220, 200], NS);
        // a back bedroom upstairs: a bed, a wardrobe, a washstand (the front room has the beds the house puts there)
        this.bed(X1 - 1.2, f1, Z0 + 2.2, PI / 2, [84, 98, 110]); this.box(X0 + 5.2, f1, Z0 + 0.4, 0.5, 1.9, 0.3, [110, 80, 56]); this.box(X0 + 7.0, f1, Z0 + 0.35, 0.35, 0.8, 0.25, [120, 96, 70]); this.cyl(X0 + 7.0, f1 + 0.8, Z0 + 0.35, 0.2, 0.08, 8, [220, 216, 206], NS);
      } }, 0);
    }
    // ---- 0.13: things about a village or a town street
    // a bin with its lid
    bin(lx, lz) { this.nudge(lx, lz, (lx, lz) => { const c = [[70, 84, 70], [60, 64, 70], [110, 104, 96]][(Math.abs(lx * 7 + lz * 3) | 0) % 3]; this.cyl(lx, 0, lz, 0.27, 0.78, 8, c); this.cyl(lx, 0.78, lz, 0.3, 0.05, 8, [Math.max(0, c[0] - 16), Math.max(0, c[1] - 16), Math.max(0, c[2] - 16)], { solid: false }); this.box(lx, 0.83, lz, 0.08, 0.03, 0.025, C.dark, { solid: false }); }); }
    // a hand cart with two wheels, its shafts down on the ground, something loaded on it
    handcart(lx, lz, yaw) { this.nudge(lx, lz, (lx, lz) => this.at(lx, lz, yaw, 0, () => { const NS = { solid: false }, W = [112, 86, 60];
      this.box(0, 0.5, 0, 0.6, 0.06, 0.9, W, NS); for (const s2 of [-1, 1]) { this.box(s2 * 0.58, 0.56, 0, 0.03, 0.25, 0.9, W, NS); this.box(s2 * 0.4, 0.05, 1.5, 0.03, 0.03, 0.62, W, { solid: false, yaw: 0 }); }
      for (const s2 of [-1, 1]) for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832; this.box(s2 * 0.68, 0.42 + Math.sin(a) * 0.36, Math.cos(a) * 0.36, 0.025, 0.06, 0.06, C.dark, { solid: false, yaw: 0 }); }
      this.box(0, 0.42, 0, 0.7, 0.03, 0.03, C.dark, NS);
      if ((lx * 13 | 0) % 2) this.sacks(-0.25, 0.56, -0.2, 3); else { this.box(-0.2, 0.56, 0.2, 0.3, 0.3, 0.3, C.crate, NS); this.box(0.25, 0.56, -0.35, 0.25, 0.25, 0.25, C.crate, NS); }
      this.box(0, 0, 0.2, 0.72, 1.0, 1.25, W, { ghost: 1 }); })); }
    // a low wooden fence (round a garden)
    picket(x0, z0, x1, z1) { const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), yaw = Math.atan2(dz, dx), n = Math.max(1, Math.round(len / 0.32)), c = [196, 190, 172];
      for (let i = 0; i <= n; i++) this.box(x0 + dx * i / n, 0, z0 + dz * i / n, 0.03, 0.85, 0.03, c, { solid: false, yaw });
      this.box((x0 + x1) / 2, 0.25, (z0 + z1) / 2, len / 2, 0.05, 0.02, c, { solid: false, yaw }); this.box((x0 + x1) / 2, 0.62, (z0 + z1) / 2, len / 2, 0.05, 0.02, c, { solid: false, yaw });
      this.box((x0 + x1) / 2, 0, (z0 + z1) / 2, len / 2, 0.85, 0.04, c, { ghost: 1, yaw }); }
    // A path on the ground through the local points P (each [x, z]): short flat pieces that follow the ground, w wide.
    path(P, w, col) {
      for (let i = 0; i + 1 < P.length; i++) {
        const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(L / 1.1)), yaw = Math.atan2(dz, dx);
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n, x = a[0] + dx * t, z = a[1] + dz * t, X = this.wx(x, z), Z = this.wz(x, z), g = this.w.heightAt(X, Z);
          if (this.w.waterAt(X, Z) > g - 0.05) continue;
          const j = ((G.hashI(Math.round(X * 4), Math.round(Z * 4), 991) & 255) / 255 - 0.5) * 0.12, cc = [col[0] * (1 + j), col[1] * (1 + j), col[2] * (1 + j)];
          this.box(x, g - this.oy - 0.03, z, L / n / 2 + 0.06, 0.055, w / 2 * (0.9 + Math.abs(j)), cc, { solid: false, yaw: yaw });
        }
      }
    }
    // Fence from local (x0, z0) to (x1, z1): posts with two rails, or wire mesh on steel posts. It blocks walking but can be climbed.
    fence(x0, z0, x1, z1, h, col, mesh) {
      const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), yaw = Math.atan2(dz, dx), n = Math.max(1, Math.round(len / 3)), o = { solid: false, yaw };
      for (let i = 0; i <= n; i++) this.box(x0 + dx * i / n, 0, z0 + dz * i / n, 0.06, h + 0.1, 0.06, col, { solid: false });
      // each stretch between two posts is its own panel: it can be shot to pieces or driven through
      for (let i = 0; i < n; i++) {
        const mx = x0 + dx * (i + 0.5) / n, mz = z0 + dz * (i + 0.5) / n, hl = len / n / 2;
        this.prop(mesh ? 'wire' : 'fence', { hp: mesh ? 160 : 110 }, () => {
          if (mesh) { this.box(mx, 0.1, mz, hl, h - 0.15, 0.015, [92, 98, 96], o); this.box(mx, h - 0.05, mz, hl, 0.05, 0.03, col, o); }
          else { this.box(mx, h * 0.45, mz, hl, 0.07, 0.03, col, o); this.box(mx, h * 0.85, mz, hl, 0.07, 0.03, col, o); }
          this.box(mx, 0, mz, hl, h, 0.06, col, { ghost: 1, yaw });
        });
      }
    }
    // ---------------------------------------------------------------- what stands around a place
    woodpile(lx, lz, yaw) { for (let k = 0; k < 3; k++) for (let i = 0; i < 5 - k; i++) { const p = this._o(lx, lz, yaw, (i - (4 - k) / 2) * 0.24, 0); this.box(p[0], k * 0.2, p[1], 0.11, 0.2, 0.5, [[112, 86, 60], [96, 74, 52], [124, 98, 70]][(i + k) % 3], { yaw, solid: k === 0 && (i === 0 || i === 4 - k) }); } this.box(lx, 0, lz, 0.6, 0.6, 0.5, C.wood, { yaw, ghost: 1 }); }
    // A block with an axe in it, and a few split logs.
    chopping(lx, lz) { this.cyl(lx, 0, lz, 0.28, 0.45, 6, [120, 96, 68]); this.box(lx + 0.05, 0.45, lz, 0.02, 0.45, 0.02, C.wood, { solid: false, yaw: 0.3 }); this.box(lx + 0.05, 0.8, lz + 0.06, 0.02, 0.08, 0.09, C.metal, { solid: false }); for (let i = 0; i < 3; i++) this.box(lx + 0.6 + this.r() * 0.5, 0, lz + (this.r() - 0.5), 0.07, 0.12, 0.2, [124, 98, 70], { solid: false, yaw: this.r() * 3 }); }
    // Two posts with a line between them and washing on it.
    washline(x0, z0, x1, z1) {
      const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), yaw = Math.atan2(dz, dx), NS = { solid: false };
      this.box(x0, 0, z0, 0.04, 1.9, 0.04, C.wood, NS); this.box(x1, 0, z1, 0.04, 1.9, 0.04, C.wood, NS); this.box((x0 + x1) / 2, 1.8, (z0 + z1) / 2, len / 2, 0.012, 0.012, C.dark, { solid: false, yaw });
      for (let u = 0.2; u < 0.85; u += 0.16 + this.r() * 0.1) { const hh = 0.3 + this.r() * 0.4, hw = 0.22 + this.r() * 0.12, col = [[206, 200, 186], [150, 60, 50], [84, 98, 120], [120, 116, 80], [190, 170, 110]][(this.r() * 5) | 0]; this.cloth('wash', x0 + dx * u - dx / len * hw, 1.79, z0 + dz * u - dz / len * hw, hw * 2, hh, dx / len, dz / len, col); }
    }
    outhouse(lx, lz, yaw) { this.at(lx, lz, yaw, 0, () => { const NS = { solid: false }; this.box(0, 0, -0.55, 0.55, 2.1, 0.04, C.plank); this.box(-0.55, 0, 0, 0.04, 2.1, 0.55, C.plank); this.box(0.55, 0, 0, 0.04, 2.1, 0.55, C.plank); this.box(0, 2.1, 0, 0.7, 0.06, 0.75, C.dark, { bottom: 1 }); this.box(0, 0, -0.2, 0.45, 0.45, 0.3, C.wood, NS); this.door(0, 0.03, 0.55, 1.02, 1.95, C.plank, true, 1, this.r() < 0.3); this.box(0, 1.6, 0.575, 0.06, 0.06, 0.005, C.dark, NS); }); }
    // Rows of something growing, inside a low border.
    garden(lx, lz, yaw, wd, dp, col) { this.at(lx, lz, yaw, 0, () => { const NS = { solid: false }; for (let x = -wd / 2 + 0.3; x < wd / 2; x += 0.7) { this.box(x, 0, 0, 0.22, 0.1, dp / 2, [86, 68, 48], NS); for (let z = -dp / 2 + 0.3; z < dp / 2; z += 0.5) if (this.r() < 0.85) this.box(x, 0.1, z, 0.1, 0.12 + this.r() * 0.2, 0.1, col || [96, 124, 62], NS); } for (const s of [-1, 1]) { this.box(0, 0, s * (dp / 2 + 0.1), wd / 2 + 0.1, 0.14, 0.04, C.wood, NS); this.box(s * (wd / 2 + 0.1), 0, 0, 0.04, 0.14, dp / 2 + 0.1, C.wood, NS); } }); }
    // A petrol generator on a skid, with a can beside it.
    // A generator that powers the place's lights: shoot or blow it up and the place goes dark.
    // A big diesel generating set in a yellow canopy, with fuel drums by it and a work lamp on a pole: you can hear it
    // and, after dark, see its lamp. At the big places it stands in its own wire pen. A few rounds into it and it dies,
    // and every lamp, floodlight and searchlight at the place goes out with it.
    powerGen(lx, lz, yaw, kind) {
      const mock = kind === 'mockgen', st = this.site && this.site.type, big = !mock && (st === 'compound' || st === 'airfield' || st === 'factory' || st === 'harbour' || st === 'dam'), NS = { solid: false }, YEL = [206, 168, 50], YD = [152, 120, 36];
      this.at(lx, lz, yaw, 0, () => {
        for (const q of [[1.85, 0.75], [1.85, -0.05], [2.5, 0.4]]) this.cyl(q[0], 0, q[1], 0.29, 0.88, 8, [150, 52, 40]);
        this.box(1.85, 0.88, 0.75, 0.05, 0.03, 0.05, C.metal, NS);
        if (big) { const X = 3.4, Z = 2.4; this.fence(-X, -Z, X, -Z, 2.2, C.metal, true); this.fence(-X, Z, X, Z, 2.2, C.metal, true); this.fence(-X, -Z, -X, Z, 2.2, C.metal, true); this.fence(X, -Z, X, -0.2, 2.2, C.metal, true); }
        // the work lamp
        this.box(-1.6, 0, 1.0, 0.04, 2.7, 0.04, C.metal, NS); this.box(-1.45, 2.6, 1.0, 0.18, 0.03, 0.03, C.metal, NS);
        const L = { kind: 'lamp', x: this.wx(-1.3, 1.0), y: this.oy + 2.5, z: this.wz(-1.3, 1.0), ph: this.r() * 6.283, rad: 7, site: this.site, mock, day: mock ? 1 : 0 }; this.w.lights.push(L);
        this.prop('lamp', { light: L, hp: 1 }, () => this.box(-1.3, 2.45, 1.0, 0.1, 0.12, 0.08, C.lamp, { e: 128 }));
      });
      this.prop(kind || 'generator', { hp: 120 }, () => this.at(lx, lz, yaw, 0, () => {
        this.box(0, 0, 0, 1.3, 0.14, 0.62, C.metal);                                                      // skid
        this.box(0, 0.14, 0, 1.15, 1.28, 0.55, YEL);                                                      // canopy
        this.box(0, 1.42, 0, 1.18, 0.05, 0.58, YD, NS);                                                   // roof lip
        this.box(1.16, 0.32, 0, 0.02, 0.9, 0.44, C.dark, NS);                                             // radiator grille
        for (let i = 0; i < 5; i++) this.box(1.17, 0.4 + i * 0.17, 0, 0.012, 0.03, 0.42, [70, 70, 66], NS);
        for (const sz of [-1, 1]) for (let i = 0; i < 4; i++) this.box(-0.55 + i * 0.32, 0.55, sz * 0.56, 0.1, 0.55, 0.01, YD, NS);   // louvres
        this.box(-1.16, 0.7, 0.22, 0.02, 0.38, 0.22, [40, 44, 40], NS); this.box(-1.18, 0.95, 0.12, 0.01, 0.04, 0.04, [90, 220, 110], { solid: false, e: 255 });   // control panel and its running light
        this.box(-0.7, 1.42, -0.3, 0.06, 0.7, 0.06, C.metal, NS); this.box(-0.7, 2.12, -0.3, 0.09, 0.04, 0.09, C.dark, NS);     // exhaust stack
        this.box(0.2, 1.47, 0.0, 0.3, 0.03, 0.2, [40, 40, 40], NS);                                       // a warning plate
      }));
      if (this.site && !mock) this.site.gen = { x: this.wx(lx, lz), y: this.oy + 1.5, z: this.wz(lx, lz) };
    }
    generator(lx, lz, yaw) { this.at(lx, lz, yaw, 0, () => { const NS = { solid: false }; this.box(0, 0.08, 0, 0.5, 0.55, 0.32, [150, 60, 50]); this.box(0, 0, 0, 0.55, 0.08, 0.36, C.metal, NS); this.box(-0.3, 0.63, 0, 0.14, 0.1, 0.2, [40, 40, 44], NS); this.box(0.3, 0.63, 0.1, 0.03, 0.45, 0.03, C.metal, NS); this.box(0.2, 0.2, 0.33, 0.12, 0.12, 0.01, C.dark, NS); this.box(0.95, 0, 0.1, 0.17, 0.45, 0.1, [70, 84, 66]); }); }
    // A canvas screen round a pit: the latrine.
    latrine(lx, lz, yaw) { this.at(lx, lz, yaw, 0, () => { const NS = { solid: false }; for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box(sx * 0.8, 0, sz * 0.8, 0.04, 1.9, 0.04, C.wood, NS); this.box(0, 0.3, -0.8, 0.8, 1.5, 0.015, C.canvasD, NS); this.box(-0.8, 0.3, 0, 0.015, 1.5, 0.8, C.canvas, NS); this.box(0.8, 0.3, 0, 0.015, 1.5, 0.8, C.canvas, NS); this.box(0, 0, -0.2, 0.5, 0.4, 0.2, C.plank); this.box(0, 0, 0, 0.8, 1.6, 0.8, C.canvas, { ghost: 1 }); }); }
    // A tarpaulin on poles with a table, a map and ammunition boxes under it.
    awning(lx, lz, yaw) { this.at(lx, lz, yaw, 0, () => { const NS = { solid: false }; for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box(sx * 1.5, 0, sz * 1.1, 0.04, sz < 0 ? 2.3 : 2.0, 0.04, C.wood, NS); this.box(0, 2.0, 0, 1.6, 0.03, 1.2, C.canvasD, { solid: false, bottom: 1 }); this.box(0, 2.15, -1.1, 1.6, 0.03, 0.1, C.canvas, NS); this.table(0, 0, 0, 0, 0.9, 0.5); this.box(0.1, 0.76, 0, 0.6, 0.008, 0.38, [196, 188, 150], NS); this.box(-0.6, 0.76, 0.2, 0.1, 0.1, 0.07, [60, 68, 56], NS); for (let i = 0; i < 3; i++) this.box(-1.1 + i * 0.42, 0, -0.75, 0.18, 0.22, 0.12, [70, 84, 66], { solid: i === 1 }); this.box(0, 2.0, 0, 1.6, 0.1, 1.2, C.canvas, { ghost: 1 }); }); }
    // An oil drum with a fire in it.
    // An oil drum left standing about: not part of the place's mesh but a loose thing that can be knocked over (f-phys.js).
    looseDrum(lx, lz, col) { (this.w.loose || (this.w.loose = [])).push({ x: this.wx(lx, lz), z: this.wz(lx, lz), y: this.oy, col: col || [150, 60, 50] }); }
    drumfire(lx, lz) { this.nudge(lx, lz, (lx, lz) => { this.cyl(lx, 0, lz, 0.34, 0.9, 6, [70, 54, 44]); this.box(lx, 0.82, lz, 0.2, 0.3, 0.2, C.fire, { solid: false, e: 255, yaw: 0.5 }); this.light(lx, 1.2, lz, 'fire', { rad: 9 }); }); }
    // Welded steel to stop a vehicle.
    hedgehog(lx, lz, yaw) { this.nudge(lx, lz, (lx, lz) => this._hedgehog(lx, lz, yaw)); }
    _hedgehog(lx, lz, yaw) { for (const a of [0, 1.05, 2.1]) this.box(lx, 0.45, lz, 0.75, 0.07, 0.07, [78, 70, 62], { yaw: yaw + a, solid: false }); this.box(lx, 0.1, lz, 0.07, 0.8, 0.07, [78, 70, 62], { solid: false }); this.box(lx, 0, lz, 0.45, 0.9, 0.45, C.metal, { ghost: 1 }); }
    // A sign on a post: plain boards, a red one for a warning.
    // A red triangle on a post with MINES under it.
    mineSign(lx, lz, yaw) { const NS = { solid: false, yaw }; this.box(lx, 0, lz, 0.04, 1.3, 0.04, C.wood, { solid: false }); this.box(lx, 1.05, lz, 0.32, 0.4, 0.018, [196, 40, 30], NS); this.box(lx, 1.12, lz, 0.18, 0.2, 0.02, [236, 226, 200], NS); this.box(lx, 1.17, lz, 0.05, 0.07, 0.025, [30, 28, 26], NS); }
    sign(lx, lz, yaw, warn) { const NS = { solid: false, yaw }; this.box(lx, 0, lz, 0.04, 1.9, 0.04, C.wood, { solid: false }); this.box(lx, 1.35, lz, 0.45, 0.28, 0.02, warn ? [176, 60, 44] : C.plank, NS); const p = this._o(lx, lz, yaw, 0, 0.022); this.box(p[0], 1.43, p[1], 0.3, 0.035, 0.003, warn ? [230, 226, 210] : C.dark, NS); this.box(p[0], 1.54, p[1], 0.22, 0.03, 0.003, warn ? [230, 226, 210] : C.dark, NS); }
    // Things on pallets under a tarpaulin.
    tarp(lx, lz, yaw) { this.box(lx, 0, lz, 0.7, 0.1, 0.55, C.plank, { yaw, solid: false }); this.box(lx, 0.1, lz, 0.68, 0.95, 0.53, [70, 80, 62], { yaw }); this.box(lx, 1.05, lz, 0.72, 0.04, 0.57, [58, 66, 52], { yaw, solid: false });
      this.at(lx, lz, yaw, 0, () => this.cloth('flap', -0.72, 1.06, 0.58, 1.44, 0.55, 1, 0, [58, 66, 52])); }          // the loose edge of the cover
    // A fishing net drying on a rack, a few floats and a coil of rope.
    nets(lx, lz, yaw) { this.at(lx, lz, yaw, 0, () => { const NS = { solid: false }; this.box(-1.2, 0, 0, 0.04, 1.6, 0.04, C.wood, NS); this.box(1.2, 0, 0, 0.04, 1.6, 0.04, C.wood, NS); this.box(0, 1.55, 0, 1.2, 0.03, 0.03, C.wood, NS); this.box(0, 0.5, 0, 1.15, 1.05, 0.02, [96, 104, 80], NS); for (let i = 0; i < 4; i++) this.box(-0.9 + i * 0.6, 0.45, 0.03, 0.07, 0.07, 0.07, [200, 110, 50], NS); this.cyl(1.8, 0, 0.6, 0.3, 0.16, 6, [176, 160, 120], { solid: false }); for (let i = 0; i < 3; i++) this.box(-2 + this.r() * 0.6, 0, 0.6 + i * 0.5, 0.3, 0.22, 0.2, [96, 118, 124], { solid: i === 0 }); }); }
    // A market stall or a cart.
    // ---------------------------------------------------------------- the airfield's things
    // A quad in the local frame (four corners [x, y, z]), drawn only (no solid).
    lq(a, b, c, d, col, sh, e) { this._q(this.wx(a[0], a[2]), this.oy + a[1], this.wz(a[0], a[2]), this.wx(b[0], b[2]), this.oy + b[1], this.wz(b[0], b[2]), this.wx(c[0], c[2]), this.oy + c[1], this.wz(c[0], c[2]), this.wx(d[0], d[2]), this.oy + d[1], this.wz(d[0], d[2]), col, sh, e === undefined ? matE(col) : e); }
    // An arched hangar of corrugated sheet, W wide and D long, H high at the crown, open at the front (+z) with its
    // doors folded back, ribs every few metres, a concrete floor, and inside a gallery along the back wall with stairs
    // up to it and a small office on it. fill(frame) puts whatever is being worked on inside.
    archHangar(lx, lz, yaw, W, D, H, fill) {
      this.at(lx, lz, yaw, 0, () => {
        const N = 12, SK = [132, 136, 134], RIB = [92, 96, 96], NS = { solid: false }, pt = i => { const t = i / N * Math.PI; return [-W / 2 * Math.cos(t), H * Math.sin(t)]; };
        this.box(0, 0, 0, W / 2, 0.06, D / 2, C.concrete, NS);
        for (let i = 0; i < N; i++) {
          const a = pt(i), b = pt(i + 1), sh = 0.8 + 0.25 * Math.sin((i + 0.5) / N * Math.PI);
          this.lq([a[0], a[1], -D / 2], [b[0], b[1], -D / 2], [b[0], b[1], D / 2], [a[0], a[1], D / 2], SK, sh, 24);
          for (let z = -D / 2; z <= D / 2 + 0.01; z += D / Math.round(D / 4)) this.lq([a[0] * 1.012, a[1] * 1.01, z - 0.14], [b[0] * 1.012, b[1] * 1.01, z - 0.14], [b[0] * 1.012, b[1] * 1.01, z + 0.14], [a[0] * 1.012, a[1] * 1.01, z + 0.14], RIB, sh * 0.9, 0);
          this.lq([0, 0, -D / 2], [a[0], a[1], -D / 2], [b[0], b[1], -D / 2], [0, 0, -D / 2], SK, 0.78, 24);        // the back wall
        }
        // the front: a heavy rim round the opening, and the doors folded back either side
        for (let i = 0; i < N; i++) { const a = pt(i), b = pt(i + 1); this.lq([a[0], a[1], D / 2], [b[0], b[1], D / 2], [b[0] * 0.95, b[1] * 0.95, D / 2 + 0.05], [a[0] * 0.95, a[1] * 0.95, D / 2 + 0.05], RIB, 0.9, 0); }
        for (const sx of [-1, 1]) { this.box(sx * (W / 2 + 0.25), 0, D / 2 - 2.2, 0.15, H * 0.5, 2.2, SK); this.box(sx * (W / 2 + 0.45), 0, D / 2 - 2.2, 0.05, H * 0.5 - 0.3, 2.0, RIB, NS); }
        // the walls you bump into (the curve itself is too high to reach)
        for (const sx of [-1, 1]) this.box(sx * (W / 2 - 0.4), 0, 0, 0.3, H * 0.45, D / 2, SK, { ghost: 1 });
        this.box(0, 0, -D / 2 + 0.2, W / 2, H * 0.8, 0.2, SK, { ghost: 1 });
        // the gallery along the back wall, stairs up the side, a railing, and the office up there
        const gy = 3.2, gz = -D / 2 + 1.5;
        this.box(0, gy, gz, W / 2 - 2.2, 0.15, 1.3, C.metal, { bottom: 1 });
        for (let x = -W / 2 + 2.4; x < W / 2 - 2.2; x += 1.6) this.box(x, gy + 0.15, gz + 1.25, 0.03, 1.0, 0.03, C.metal, NS);
        this.box(0, gy + 1.1, gz + 1.25, W / 2 - 2.3, 0.04, 0.03, C.metal, NS);
        const n = 12, sx0 = W / 2 - 2.9; for (let i = 0; i < n; i++) this.box(sx0, 0, gz + 1.45 + (n - 1 - i) * 0.3, 0.5, (i + 1) * (gy + 0.15) / n, 0.15, C.metal);
        const oy = this.oy; this.oy += gy + 0.15; this.house(-W / 2 + 4.4, gz - 0.1, 0, 4.4, 2.4, MIL, { kind: 'office', lit: true, stairs: false, h: 2.3 }); this.oy = oy;
        // lamps hung from the crown
        for (const z of [-D / 4, D / 4]) { this.box(0, H - 1.6, z, 0.02, 1.4, 0.02, C.dark, NS); this.light(0, H - 1.8, z, 'lamp', { rad: -17, day: 1, room: this.room(0, 0, W / 2 + 0.02, D / 2, -0.5, H, -W / 2 + 0.6, W / 2 - 0.6, H * 0.85) }); this.box(0, H - 1.9, z, 0.35, 0.18, 0.35, C.lamp, { solid: false, e: 128 }); }
        if (fill) fill();
      });
    }
    // A small single-engine plane with a high wing, tied down, going nowhere: no fuel, a flat tyre, a blanket over the
    // engine. Nose along local +z.
    lightPlane(lx, lz, yaw, col) {
      this.at(lx, lz, yaw, 0, () => {
        const WH = [212, 210, 202], K = col || [176, 54, 40], GL = [58, 72, 84], NS = { solid: false };
        this.box(0, 0.55, 0.2, 0.42, 0.78, 1.4, WH); this.box(0, 0.88, 0.2, 0.425, 0.07, 1.4, K, NS); this.box(0, 1.02, 0.55, 0.43, 0.26, 0.62, GL, NS);
        this.box(0, 0.72, -2.25, 0.24, 0.48, 0.9, WH, NS); this.box(0, 0.6, 1.75, 0.37, 0.62, 0.24, WH, NS); this.box(0, 0.55, 2.02, 0.32, 0.55, 0.05, [70, 74, 60], NS);   // cowl, with a canvas cover on the engine
        this.box(0, 0.3, 2.06, 0.05, 1.15, 0.03, C.dark, NS);                                        // the propeller, stopped
        this.box(0, 1.33, 0.45, 5.2, 0.07, 0.68, WH, NS); for (const sx of [-1, 1]) { this.box(sx * 4.8, 1.33, 0.45, 0.4, 0.075, 0.69, K, NS); this.box(sx * 1.45, 0.62, 0.45, 0.03, 0.7, 0.03, C.metal, NS); }
        this.box(0, 0.98, -3.0, 1.6, 0.05, 0.36, WH, NS); this.box(0, 1.0, -3.05, 0.04, 0.85, 0.42, K, NS);
        for (const q of [[-0.95, 0.65], [0.95, 0.65], [0, 1.6]]) { this.box(q[0], 0, q[1], 0.06, 0.32, 0.15, C.dark, NS); this.box(q[0] * 0.7, 0.3, q[1], 0.03, 0.3, 0.03, C.metal, NS); }
        this.box(0.95, 0, 0.65, 0.07, 0.2, 0.17, C.dark, NS);                                         // the flat
        for (const sx of [-1, 1]) { this.box(sx * 4.6, 0, 0.45, 0.012, 1.3, 0.012, [190, 170, 120], NS); this.box(sx * 4.6, 0, 0.45, 0.12, 0.1, 0.12, C.concrete, NS); }   // tie-downs
        for (const sz of [-0.5, 1.3]) this.box(0.95, 0, 0.65 + sz * 0.3, 0.06, 0.12, 0.06, [196, 160, 50], NS);   // chocks
      });
    }
    // An old jet fighter, grounded for good: faded paint, panels off and lying about. jacks: up on jacks with its
    // wheels off and an engine pulled out on a stand. Nose along local +z.
    jet(lx, lz, yaw, jacks) {
      this.at(lx, lz, yaw, 0, () => {
        const G1 = [112, 118, 108], G2 = [92, 100, 88], GL = [52, 66, 76], NS = { solid: false }, up = jacks ? 0.55 : 0;
        this.box(0, 0.9 + up, 0, 0.55, 1.05, 4.2, G1); this.box(0, 1.15 + up, 4.6, 0.36, 0.62, 0.45, G2, NS); this.box(0, 1.2 + up, 5.06, 0.3, 0.45, 0.04, C.dark, NS);
        this.box(0, 1.95 + up, 2.4, 0.38, 0.42, 0.9, GL, NS); this.box(0, 1.95 + up, 1.45, 0.4, 0.4, 0.06, G2, NS);
        this.box(0, 1.25 + up, -0.5, 3.7, 0.1, 1.3, G1, NS); for (const sx of [-1, 1]) this.box(sx * 3.3, 1.25 + up, -1.1, 0.55, 0.1, 0.7, G2, NS);
        this.box(0, 1.5 + up, -3.85, 1.9, 0.08, 0.6, G1, NS); this.box(0, 1.95 + up, -3.75, 0.06, 1.8, 0.85, G2, NS); this.box(0, 1.1 + up, -4.26, 0.42, 0.65, 0.06, [40, 40, 40], NS);
        this.box(0, 3.3 + up, -3.9, 0.07, 0.25, 0.45, [176, 40, 34], NS);                              // the old red star on the fin, half flaked off
        // panels off: dark holes in the skin, and the panels themselves on the ground
        for (const q of [[0.56, 1.3, 0.8], [-0.56, 1.1, -1.6], [0.56, 1.0, -2.4]]) this.box(q[0], q[1] + up, q[2], 0.01, 0.35, 0.5, [34, 34, 32], NS);
        for (const q of [[1.6, 2.2], [2.1, -2.6], [-1.8, 3.2]]) this.box(q[0], 0, q[1], 0.5, 0.02, 0.36, G1, { solid: false, yaw: q[0] });
        if (!jacks) for (const q of [[-1.3, -0.6], [1.3, -0.6], [0, 3.4]]) { this.box(q[0], 0, q[1], 0.12, 0.65, 0.2, [30, 30, 30], NS); this.box(q[0] * 0.8, 0.6, q[1], 0.05, 0.4, 0.05, C.metal, NS); }
        else {
          for (const q of [[-2.6, -0.5], [2.6, -0.5], [0, 3.2]]) { this.box(q[0], 0, q[1], 0.25, 0.08, 0.25, [196, 160, 50], NS); this.box(q[0], 0.08, q[1], 0.06, 1.2 + up - 0.1, 0.06, [196, 160, 50], NS); }
          for (const q of [[2.5, 2.6], [2.9, 3.4]]) this.box(q[0], 0, q[1], 0.16, 0.65, 0.33, [30, 30, 30], { solid: false, yaw: 0.4 });     // wheels off, leaning on each other
          this.box(-3.6, 0, -3.0, 0.5, 0.5, 0.9, [196, 160, 50]); this.box(-3.6, 0.5, -3.0, 0.42, 0.5, 1.0, [70, 72, 70], NS);      // the engine, out, on its stand
        }
      });
    }
    // A plane that burnt where it stopped: a blackened fuselage broken in two, one wing stub, scorched ground.
    planeWreck(lx, lz, yaw) {
      this.at(lx, lz, yaw, 0, () => {
        const B1 = [46, 42, 38], B2 = [64, 58, 52], NS = { solid: false };
        this.box(0, 0.01, 0, 7, 0.02, 9, [38, 36, 32], NS);
        this.box(0, 0, 1.5, 1.1, 2.0, 3.5, B1, { yaw: 0.1 }); this.box(0.6, 0, -4.2, 0.9, 1.6, 2.4, B2, { yaw: -0.35 }); this.box(-2.8, 0.5, 1.0, 2.4, 0.15, 1.3, B1, { solid: false, yaw: 0.15 });
        this.box(1.2, 0, -6.4, 0.08, 1.9, 0.8, B2, NS);
        for (let i = 0; i < 8; i++) this.box((this.r() - 0.5) * 10, 0, (this.r() - 0.5) * 14, 0.1 + this.r() * 0.5, 0.05 + this.r() * 0.3, 0.1 + this.r() * 0.6, this.r() < 0.5 ? B1 : B2, { solid: false, yaw: this.r() * 3 });
      });
    }
    // A fuselage and nothing else: wings and engines long since taken off it, sitting on its belly.
    hulk(lx, lz, yaw) {
      this.at(lx, lz, yaw, 0, () => { const A = [168, 170, 166], NS = { solid: false }; this.box(0, 0, 0, 1.4, 2.6, 7, A); this.box(0, 0.2, 7.3, 1.1, 1.9, 0.5, A, NS); this.box(0, 1.6, 7.6, 0.9, 0.7, 0.1, [40, 46, 52], NS); this.box(0, 0.5, -7.6, 0.9, 2.6, 0.8, A, NS); this.box(0, 2.6, -7.8, 0.08, 2.2, 1.2, A, NS); for (let z = -5; z < 6; z += 1.4) for (const sx of [-1, 1]) this.box(sx * 1.41, 1.6, z, 0.01, 0.28, 0.22, [40, 46, 52], NS); this.box(1.41, 0.2, 2.4, 0.01, 1.8, 0.6, [30, 30, 30], NS); });
    }
    // Airfield vehicles that will not be going anywhere: a fuel bowser, a tug, a fire tender, baggage carts.
    bowser(lx, lz, yaw) { this.at(lx, lz, yaw, 0, () => { const NS = { solid: false }; this.box(0, 0.35, 0, 1.15, 0.2, 3.2, C.dark); this.box(0, 0.55, 2.3, 1.1, 1.5, 0.85, [196, 160, 50]); this.box(0, 1.3, 3.0, 1.0, 0.55, 0.12, [58, 72, 84], NS); this.cyl(0, 0.55, -0.9, 1.05, 0.0001, 10, C.dark, NS); this.box(0, 0.75, -0.9, 1.0, 1.7, 2.2, [206, 206, 200]); this.box(0, 1.6, -0.9, 1.02, 0.12, 2.2, [196, 60, 44], NS); for (const q of [[-1.1, 2.3], [1.1, 2.3], [-1.1, -1.6], [1.1, -1.6]]) this.box(q[0], 0, q[1], 0.15, 0.55, 0.38, [30, 30, 30], NS); }); }
    tug(lx, lz, yaw) { this.at(lx, lz, yaw, 0, () => { const NS = { solid: false }; this.box(0, 0.2, 0, 0.9, 0.7, 1.4, [196, 160, 50]); this.box(0, 0.9, -0.5, 0.5, 0.06, 0.4, C.dark, NS); this.box(0, 0.9, 0.4, 0.04, 0.5, 0.04, C.dark, NS); for (const q of [[-0.85, 0.8], [0.85, 0.8], [-0.85, -0.8], [0.85, -0.8]]) this.box(q[0], 0, q[1], 0.15, 0.42, 0.28, [30, 30, 30], NS); }); }
    fireTender(lx, lz, yaw) { this.at(lx, lz, yaw, 0, () => { const NS = { solid: false }, RD = [176, 40, 34]; this.box(0, 0.4, 0, 1.2, 1.9, 3.6, RD); this.box(0, 1.5, 3.0, 1.1, 0.6, 0.6, [58, 72, 84], NS); this.box(0, 2.3, -1, 1.15, 0.08, 2.4, [206, 206, 200], NS); this.box(0, 2.38, -0.5, 0.12, 0.12, 2.0, C.metal, NS); for (const sx of [-1, 1]) this.box(sx * 0.6, 2.3, 3.2, 0.12, 0.08, 0.06, [60, 90, 200], { solid: false, e: 128 }); for (const q of [[-1.2, 2.4], [1.2, 2.4], [-1.2, -2.2], [1.2, -2.2]]) this.box(q[0], 0, q[1], 0.18, 0.62, 0.45, [30, 30, 30], NS); }); }
    cart(lx, lz, yaw) { this.at(lx, lz, yaw, 0, () => { const NS = { solid: false }; this.box(0, 0.3, 0, 0.75, 0.06, 1.2, C.metal); for (const sx of [-1, 1]) this.box(sx * 0.73, 0.36, 0, 0.02, 0.5, 1.2, C.metal, NS); for (let i = 0; i < 3; i++) this.box((this.r() - 0.5) * 0.6, 0.36, (i - 1) * 0.7, 0.3, 0.35 + this.r() * 0.3, 0.3, [[110, 84, 60], [70, 84, 100], [150, 140, 110]][i], NS); for (const q of [[-0.6, 0.9], [0.6, 0.9], [-0.6, -0.9], [0.6, -0.9]]) this.box(q[0], 0, q[1], 0.05, 0.28, 0.14, [30, 30, 30], NS); }); }
    // A windsock on its pole, streaming downwind (the way the wind blew when the map was made).
    windsock(lx, lz) { const NS = { solid: false }; this.box(lx, 0, lz, 0.05, 5.5, 0.05, [206, 206, 200], NS); this.at(lx, lz, Math.atan2(-(G.wind ? G.wind.x : 1), G.wind ? G.wind.z : 0) - this.rot, 0, () => { for (let i = 0; i < 4; i++) this.box(0, 5.15 - i * 0.05, 0.35 + i * 0.55, 0.32 - i * 0.05, 0.6 - i * 0.1, 0.27, i % 2 ? [226, 222, 214] : [232, 110, 40], NS); }); }
    // A sandbagged gun pit: a ring of bags and a machine gun on a tripod.
    gunPit(lx, lz, face) { for (let a = 0; a < 7; a++) this.sandbags(lx + Math.cos(a * 0.9) * 2.8, lz + Math.sin(a * 0.9) * 2.8, 2.6, a * 0.9 + 1.57); this.at(lx, lz, face, 0, () => { const NS = { solid: false }; for (const q of [[-0.3, -0.2], [0.3, -0.2], [0, 0.35]]) this.box(q[0] * 0.6, 0, q[1] * 0.6, 0.02, 0.85, 0.02, C.dark, NS); this.box(0, 0.85, 0.2, 0.06, 0.08, 0.6, [40, 40, 40], NS); this.box(-0.12, 0.8, 0.1, 0.08, 0.12, 0.1, [70, 76, 56], NS); }); }
    // A gate in a fence: a striped barrier pole and a small guard hut.
    gate(lx, lz, yaw, gap) { this.at(lx, lz, yaw, 0, () => { const NS = { solid: false }; this.box(-gap / 2 - 0.2, 0, 0, 0.15, 1.1, 0.15, [206, 206, 200]); for (let i = 0; i < 6; i++) this.box(-gap / 2 + 0.1 + (i + 0.5) * gap / 6, 1.0, 0, gap / 12, 0.1, 0.05, i % 2 ? [206, 206, 200] : [196, 40, 34], NS); this.house(-gap / 2 - 2.6, 2.6, Math.PI / 2, 2.4, 2.2, MIL, { kind: 'guard', lit: true, stairs: false, h: 2.3 }); }); }
    stall(lx, lz, yaw) { this.nudge(lx, lz, (lx, lz) => this._stall(lx, lz, yaw)); }
    _stall(lx, lz, yaw) { this.at(lx, lz, yaw, 0, () => { const NS = { solid: false }; for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box(sx * 1.1, 0, sz * 0.6, 0.04, 2.0, 0.04, C.wood, NS); this.box(0, 1.95, 0, 1.3, 0.04, 0.8, [[150, 60, 50], [84, 98, 120], [150, 132, 82]][(this.r() * 3) | 0], { solid: false, bottom: 1 }); this.box(0, 0, 0, 1.1, 0.8, 0.5, C.plank); for (let i = 0; i < 5; i++) this.box(-0.85 + i * 0.42, 0.8, (this.r() - 0.5) * 0.4, 0.14, 0.1 + this.r() * 0.12, 0.14, [[176, 150, 86], [150, 60, 50], [96, 124, 62], [200, 150, 60]][(this.r() * 4) | 0], NS); }); }
    bench(lx, lz, yaw) { this.nudge(lx, lz, (lx, lz) => this._bench(lx, lz, yaw)); }
    _bench(lx, lz, yaw) { this.box(lx, 0.38, lz, 0.75, 0.06, 0.2, C.plank, { yaw, solid: false }); for (const s of [-1, 1]) { const p = this._o(lx, lz, yaw, s * 0.6, 0); this.box(p[0], 0, p[1], 0.05, 0.38, 0.18, C.dark, { yaw, solid: false }); } this.box(lx, 0, lz, 0.7, 0.4, 0.18, C.plank, { yaw, ghost: 1 }); }
    // What is left of a building: broken walls of uneven height and scattered rubble.
    ruin(lx, lz, yaw, wd, dp) {
      this.at(lx, lz, yaw, 4.5, () => {
        const hw = wd / 2, hd = dp / 2, r = this.r;
        const run = (x0, z0, x1, z1) => {
          const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = alongX ? x1 - x0 : z1 - z0; let hh = 0.6 + r() * 2;
          for (let a = 0; a < L - 0.1; a += 1.2) {
            hh = clamp(hh + (r() - 0.5) * 1.6, 0, 2.8); if (r() < 0.14) hh = 0;
            if (hh < 0.3) continue;
            const hl = Math.min(0.6, (L - a) / 2), m = a + hl;
            if (alongX) this.box(x0 + m, 0, z0, hl, hh, 0.22, C.stone); else this.box(x0, 0, z0 + m, 0.22, hh, hl, C.stone);
          }
        };
        run(-hw, hd, hw, hd); run(-hw, -hd, hw, -hd); run(-hw, -hd, -hw, hd); run(hw, -hd, hw, hd);
        for (let i = 0; i < 7; i++) { const s = 0.15 + r() * 0.3; this.box((r() - 0.5) * (wd + 3), 0, (r() - 0.5) * (dp + 3), s, s * (0.8 + r()), s * 1.3, C.stone, { yaw: r() * 3, solid: s > 0.3 }); }
      });
    }
  }

  // what sites-places, sites-world and sites-props share with this file
  G._site = { sm, lerp, clamp, V, CELL, CN, CM, CS, NOOPT, SIDE, C, STYLE, MIL, MAT, matE, RUIN, Builder };
})(window.G);
