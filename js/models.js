'use strict';
// Greyline - low-poly prop models (trees, rocks, plants), built in code as coloured triangles.
(function (G) {
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
  const T = (1 + Math.sqrt(5)) / 2;
  const ICO = {
    v: [[-1, T, 0], [1, T, 0], [-1, -T, 0], [1, -T, 0], [0, -1, T], [0, 1, T], [0, -1, -T], [0, 1, -T], [T, 0, -1], [T, 0, 1], [-T, 0, -1], [-T, 0, 1]].map(norm),
    f: [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
  };
  const OCT = {
    v: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
    f: [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [0, 4, 3], [4, 1, 3], [1, 5, 3], [5, 0, 3]]
  };

  const C = {
    trunk: [84, 66, 50], bark: [62, 52, 44], pine: [48, 70, 50], oak: [74, 94, 54], jungle: [42, 76, 46],
    acacia: [104, 108, 62], palm: [78, 104, 60], cactus: [92, 112, 78], dry: [150, 130, 88], rock: [112, 108, 102],
    snow: [214, 218, 224], reed: [128, 132, 78], bush: [76, 92, 56], fern: [58, 96, 52], baobab: [118, 104, 92], red: [150, 98, 70],
    birch: [108, 128, 66], birchBark: [196, 192, 180], mound: [150, 112, 78]
  };

  class MB {
    constructor(seed, sway) { this.p = []; this.c = []; this.r = G.rng(seed); this.k = sway || 0; }
    vert(v, col, sh) {
      this.p.push(v[0], v[1], v[2]);
      this.c.push(Math.min(255, col[0] * sh) | 0, Math.min(255, col[1] * sh) | 0, Math.min(255, col[2] * sh) | 0,
        Math.max(0, Math.min(255, v[1] * this.k * 255)) | 0);
    }
    tri(a, b, c, col, sh) {
      if (sh === undefined) sh = 0.9 + this.r() * 0.2;
      this.vert(a, col, sh); this.vert(b, col, sh); this.vert(c, col, sh);
    }
    cone(cx, cy, cz, r, h, n, col) {
      const rot = this.r() * 6.283, ap = [cx, cy + h, cz];
      for (let i = 0; i < n; i++) {
        const a0 = rot + i / n * 6.283, a1 = rot + (i + 1) / n * 6.283;
        this.tri([cx + Math.cos(a0) * r, cy, cz + Math.sin(a0) * r], [cx + Math.cos(a1) * r, cy, cz + Math.sin(a1) * r], ap, col);
      }
    }
    // Tapered cylinder from (cx,cy,cz) up h, top centre shifted by (tx,tz) so it can lean.
    cyl(cx, cy, cz, r0, r1, h, n, col, tx, tz, cap) {
      tx = tx || 0; tz = tz || 0;
      for (let i = 0; i < n; i++) {
        const a0 = i / n * 6.283, a1 = (i + 1) / n * 6.283, sh = 0.82 + 0.28 * (0.5 + 0.5 * Math.cos(a0 + 0.6));
        const b0 = [cx + Math.cos(a0) * r0, cy, cz + Math.sin(a0) * r0], b1 = [cx + Math.cos(a1) * r0, cy, cz + Math.sin(a1) * r0];
        const t0 = [cx + tx + Math.cos(a0) * r1, cy + h, cz + tz + Math.sin(a0) * r1], t1 = [cx + tx + Math.cos(a1) * r1, cy + h, cz + tz + Math.sin(a1) * r1];
        this.tri(b0, b1, t1, col, sh); this.tri(b0, t1, t0, col, sh);
        if (cap) this.tri(t0, t1, [cx + tx, cy + h + r1 * 0.5, cz + tz], col, 1.05);
      }
    }
    blob(shape, cx, cy, cz, rx, ry, rz, col, jit) {
      const vs = shape.v.map(v => { const k = 1 + (this.r() - 0.5) * jit; return [cx + v[0] * rx * k, cy + v[1] * ry * k, cz + v[2] * rz * k]; });
      for (const f of shape.f) {
        const A = vs[f[0]], B = vs[f[1]], Cc = vs[f[2]];
        const ny = ((A[1] + B[1] + Cc[1]) / 3 - cy) / ry;
        this.tri(A, B, Cc, col, 0.74 + 0.26 * (ny * 0.5 + 0.5) + this.r() * 0.1);
      }
    }
    // A leaf/frond: two triangles arching out from a root point.
    frond(root, ang, len, rise, droop, width, col) {
      const dx = Math.cos(ang), dz = Math.sin(ang), px = -dz * width, pz = dx * width;
      const M = [root[0] + dx * len * 0.5, root[1] + rise, root[2] + dz * len * 0.5], Tp = [root[0] + dx * len, root[1] - droop, root[2] + dz * len];
      const m0 = [M[0] + px, M[1], M[2] + pz], m1 = [M[0] - px, M[1], M[2] - pz];
      this.tri(root, m0, m1, col); this.tri(m0, Tp, m1, col);
    }
    // Horizontal cylinder lying on the ground along X, with capped ends.
    beam(x0, x1, z, r, n, col) {
      const pt = (x, a) => [x, r + Math.sin(a) * r, z + Math.cos(a) * r];
      for (let i = 0; i < n; i++) {
        const a0 = i / n * 6.283, a1 = (i + 1) / n * 6.283, sh = 0.78 + 0.3 * (0.5 + 0.5 * Math.sin(a0 + 0.4));
        this.tri(pt(x0, a0), pt(x0, a1), pt(x1, a1), col, sh); this.tri(pt(x0, a0), pt(x1, a1), pt(x1, a0), col, sh);
        this.tri(pt(x0, a0), pt(x0, a1), [x0, r, z], col, 1.15); this.tri(pt(x1, a0), pt(x1, a1), [x1, r, z], col, 1.15);
      }
    }
    done() { return { p: new Float32Array(this.p), c: new Uint8Array(this.c), n: this.p.length / 3 }; }
  }

  const B = {
    pine(seed, snow) {
      const m = new MB(seed, 0.05);
      m.cyl(0, 0, 0, 0.24, 0.12, 2.6, 5, C.trunk);
      const L = [[1.5, 2.1, 3.0], [3.2, 1.6, 2.7], [4.8, 1.05, 2.6]];
      for (let i = 0; i < 3; i++) {
        const [y, r, h] = L[i];
        m.cone(0, y, 0, r, h, 6, [C.pine[0] + i * 5, C.pine[1] + i * 6, C.pine[2] + i * 4]);
        if (snow) m.cone(0, y + h * 0.4, 0, r * 0.6 + 0.1, h * 0.6 + 0.08, 6, C.snow);
      }
      return m.done();
    },
    pineFar(seed, snow) {
      const m = new MB(seed, 0.05);
      m.cone(0, 0.9, 0, 1.9, 6.5, 5, C.pine);
      if (snow) m.cone(0, 3.6, 0, 1.25, 3.9, 5, C.snow);
      return m.done();
    },
    oak(seed) {
      const m = new MB(seed, 0.035);
      m.cyl(0, 0, 0, 0.34, 0.2, 3.3, 6, C.trunk, 0.15, 0.1);
      m.blob(ICO, 0, 5.0, 0, 2.5, 2.0, 2.5, C.oak, 0.35);
      m.blob(ICO, 1.3, 4.2, 0.5, 1.6, 1.3, 1.6, C.oak, 0.35);
      m.blob(OCT, -1.1, 4.4, -0.9, 1.5, 1.2, 1.5, C.oak, 0.3);
      return m.done();
    },
    oakFar(seed) {
      const m = new MB(seed, 0.035);
      m.cyl(0, 0, 0, 0.32, 0.2, 3.2, 3, C.trunk);
      m.blob(OCT, 0, 4.8, 0, 2.9, 2.3, 2.9, C.oak, 0.3);
      return m.done();
    },
    acacia(seed) {
      const m = new MB(seed, 0.03);
      m.cyl(0, 0, 0, 0.26, 0.18, 2.4, 5, C.trunk, 0.4, 0.1);
      m.cyl(0.4, 2.4, 0.1, 0.16, 0.09, 2.2, 4, C.trunk, 1.2, 0.2);
      m.cyl(0.4, 2.4, 0.1, 0.16, 0.09, 2.0, 4, C.trunk, -1.3, 0.6);
      m.blob(ICO, 0.3, 4.9, 0.2, 3.6, 0.55, 3.3, C.acacia, 0.25);
      m.blob(OCT, 1.6, 4.5, -0.6, 2.0, 0.4, 1.8, C.acacia, 0.25);
      return m.done();
    },
    acaciaFar(seed) {
      const m = new MB(seed, 0.03);
      m.cyl(0, 0, 0, 0.26, 0.16, 4.5, 3, C.trunk, 0.4, 0.1);
      m.blob(OCT, 0.3, 4.8, 0.2, 3.8, 0.6, 3.5, C.acacia, 0.2);
      return m.done();
    },
    baobab(seed) {
      const m = new MB(seed, 0.01);
      m.cyl(0, 0, 0, 1.5, 1.1, 5.5, 7, C.baobab);
      m.cyl(0, 5.5, 0, 1.1, 0.5, 1.0, 7, C.baobab, 0, 0, true);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * 6.283 + m.r(), tx = Math.cos(a) * 1.9, tz = Math.sin(a) * 1.9;
        m.cyl(Math.cos(a) * 0.5, 5.9, Math.sin(a) * 0.5, 0.3, 0.12, 1.7, 4, C.baobab, tx, tz);
        m.blob(OCT, Math.cos(a) * 0.5 + tx, 7.9, Math.sin(a) * 0.5 + tz, 1.2, 0.6, 1.2, C.acacia, 0.3);
      }
      return m.done();
    },
    baobabFar(seed) {
      const m = new MB(seed, 0.01);
      m.cyl(0, 0, 0, 1.5, 0.9, 6.5, 4, C.baobab);
      m.blob(OCT, 0, 7.8, 0, 3.0, 0.8, 3.0, C.acacia, 0.2);
      return m.done();
    },
    palm(seed) {
      const m = new MB(seed, 0.04);
      m.cyl(0, 0, 0, 0.24, 0.2, 2.4, 5, C.bark, 0.25, 0);
      m.cyl(0.25, 2.4, 0, 0.2, 0.17, 2.4, 5, C.bark, 0.45, 0);
      m.cyl(0.7, 4.8, 0, 0.17, 0.13, 2.2, 5, C.bark, 0.5, 0);
      const top = [1.2, 7.0, 0];
      for (let i = 0; i < 7; i++) m.frond(top, i / 7 * 6.283 + m.r() * 0.5, 2.9 + m.r() * 0.6, 0.5, 0.9 + m.r() * 0.6, 0.45, C.palm);
      return m.done();
    },
    palmFar(seed) {
      const m = new MB(seed, 0.04);
      m.cyl(0, 0, 0, 0.24, 0.14, 7, 3, C.bark, 1.2, 0);
      const top = [1.2, 7.0, 0];
      for (let i = 0; i < 5; i++) m.frond(top, i / 5 * 6.283, 3.2, 0.5, 1.1, 0.55, C.palm);
      return m.done();
    },
    jungleTree(seed) {
      const m = new MB(seed, 0.025);
      m.cyl(0, 0, 0, 0.6, 0.32, 9, 6, C.bark, 0.3, 0.2);
      m.blob(ICO, 0, 11.2, 0, 4.6, 2.6, 4.6, C.jungle, 0.4);
      m.blob(ICO, 2.2, 9.6, 1.0, 2.6, 1.7, 2.6, C.jungle, 0.35);
      m.blob(OCT, -2.0, 10.0, -1.4, 2.5, 1.6, 2.5, C.jungle, 0.3);
      return m.done();
    },
    jungleTreeFar(seed) {
      const m = new MB(seed, 0.025);
      m.cyl(0, 0, 0, 0.55, 0.3, 9, 3, C.bark, 0.3, 0.2);
      m.blob(OCT, 0, 10.8, 0, 5.0, 2.8, 5.0, C.jungle, 0.3);
      return m.done();
    },
    deadTree(seed) {
      const m = new MB(seed, 0.01);
      m.cyl(0, 0, 0, 0.26, 0.13, 3.6, 5, C.bark, 0.3, -0.1);
      m.cyl(0.18, 2.2, -0.06, 0.1, 0.03, 1.6, 3, C.bark, 1.3, 0.4);
      m.cyl(0.24, 2.9, -0.08, 0.09, 0.03, 1.5, 3, C.bark, -1.1, 0.7);
      m.cyl(0.3, 3.6, -0.1, 0.1, 0.02, 1.6, 3, C.bark, 0.3, -0.9);
      return m.done();
    },
    cactus(seed) {
      const m = new MB(seed, 0);
      m.cyl(0, 0, 0, 0.34, 0.3, 3.0, 6, C.cactus, 0, 0, true);
      m.cyl(0, 1.4, 0, 0.2, 0.2, 0.25, 5, C.cactus, 0.8, 0);
      m.cyl(0.8, 1.55, 0, 0.2, 0.17, 1.2, 5, C.cactus, 0, 0, true);
      m.cyl(0, 1.9, 0, 0.18, 0.18, 0.2, 5, C.cactus, -0.7, 0.1);
      m.cyl(-0.7, 2.0, 0.1, 0.18, 0.15, 0.9, 5, C.cactus, 0, 0, true);
      return m.done();
    },
    bush(seed) {
      const m = new MB(seed, 0.06);
      m.blob(ICO, 0, 0.55, 0, 1.0, 0.7, 1.0, C.bush, 0.4);
      m.blob(OCT, 0.7, 0.4, 0.3, 0.6, 0.45, 0.6, C.bush, 0.3);
      return m.done();
    },
    dryBush(seed) {
      const m = new MB(seed, 0.08);
      for (let i = 0; i < 9; i++) {
        const a = m.r() * 6.283, l = 0.6 + m.r() * 0.5, h = 0.35 + m.r() * 0.6, b = a + 1.57;
        m.tri([Math.cos(b) * 0.1, 0, Math.sin(b) * 0.1], [-Math.cos(b) * 0.1, 0, -Math.sin(b) * 0.1], [Math.cos(a) * l, h, Math.sin(a) * l], C.dry);
      }
      return m.done();
    },
    fern(seed) {
      const m = new MB(seed, 0.1);
      for (let i = 0; i < 7; i++) m.frond([0, 0.1, 0], i / 7 * 6.283 + m.r() * 0.6, 1.0 + m.r() * 0.4, 0.5, -0.15, 0.22, C.fern);
      return m.done();
    },
    rock(seed) {
      const m = new MB(seed, 0);
      m.blob(ICO, 0, 0.25, 0, 0.8, 0.55, 0.7, C.rock, 0.5);
      return m.done();
    },
    boulder(seed) {
      const m = new MB(seed, 0);
      m.blob(ICO, 0, 1.0, 0, 2.3, 1.8, 2.0, C.rock, 0.45);
      m.blob(OCT, 1.8, 0.5, 0.6, 1.1, 0.9, 1.0, C.rock, 0.4);
      return m.done();
    },
    spire(seed) {
      const m = new MB(seed, 0);
      m.blob(ICO, 0, 2.5, 0, 1.7, 3.2, 1.6, C.red, 0.3);
      m.blob(ICO, 0.2, 6.5, 0.1, 1.2, 2.6, 1.2, C.red, 0.3);
      m.blob(ICO, 0.1, 9.6, 0, 1.5, 1.1, 1.5, C.red, 0.3);
      return m.done();
    },
    spireFar(seed) {
      const m = new MB(seed, 0);
      m.blob(OCT, 0, 3.0, 0, 1.7, 3.6, 1.6, C.red, 0.2);
      m.blob(OCT, 0.1, 8.0, 0, 1.4, 2.8, 1.4, C.red, 0.2);
      return m.done();
    },
    birch(seed) {
      const m = new MB(seed, 0.045);
      m.cyl(0, 0, 0, 0.17, 0.09, 5.2, 5, C.birchBark, 0.2, 0.1);
      m.blob(ICO, 0.2, 6.0, 0.1, 1.5, 2.0, 1.5, C.birch, 0.35);
      m.blob(OCT, 0.6, 4.5, 0.3, 1.1, 1.0, 1.1, C.birch, 0.3);
      return m.done();
    },
    birchFar(seed) {
      const m = new MB(seed, 0.045);
      m.cyl(0, 0, 0, 0.17, 0.09, 5.0, 3, C.birchBark, 0.2, 0.1);
      m.blob(OCT, 0.2, 5.8, 0.1, 1.6, 2.2, 1.6, C.birch, 0.25);
      return m.done();
    },
    log(seed) {
      const m = new MB(seed, 0);
      const len = 2.2 + m.r() * 1.6;
      m.beam(-len / 2, len / 2, 0, 0.28, 6, C.bark);
      m.cyl(len * 0.2, 0.3, 0.1, 0.07, 0.03, 0.7, 3, C.bark, 0.2, 0.3);
      return m.done();
    },
    mound(seed) {
      const m = new MB(seed, 0);
      m.blob(ICO, 0, 0.7, 0, 0.75, 1.5, 0.75, C.mound, 0.35);
      m.blob(OCT, 0.5, 0.35, 0.2, 0.45, 0.8, 0.45, C.mound, 0.3);
      return m.done();
    },
    reed(seed) {
      const m = new MB(seed, 0.2);
      for (let i = 0; i < 6; i++) {
        const a = m.r() * 6.283, d = m.r() * 0.28, h = 1.3 + m.r() * 0.6, x = Math.cos(a) * d, z = Math.sin(a) * d;
        m.tri([x - 0.05, 0, z], [x + 0.05, 0, z + 0.03], [x + Math.cos(a) * 0.25, h, z + Math.sin(a) * 0.25], C.reed);
      }
      return m.done();
    }
  };

  // [name, near model, far model, trunk collision radius (0 = walk through), ground shadow radius, climbable top height]
  const DEF = [
    ['pine', s => B.pine(s, false), s => B.pineFar(s, false), 0.22, 1.9, 0],
    ['pineSnow', s => B.pine(s, true), s => B.pineFar(s, true), 0.22, 1.9, 0],
    ['oak', B.oak, B.oakFar, 0.4, 3.0, 0],
    ['acacia', B.acacia, B.acaciaFar, 0.35, 3.6, 0],
    ['baobab', B.baobab, B.baobabFar, 1.6, 2.8, 0],
    ['palm', B.palm, B.palmFar, 0.3, 1.7, 0],
    ['jungleTree', B.jungleTree, B.jungleTreeFar, 0.65, 4.6, 0],
    ['deadTree', B.deadTree, null, 0.3, 0.7, 0],
    ['cactus', B.cactus, null, 0.4, 0.6, 0],
    ['bush', B.bush, null, 0, 1.1, 0],
    ['dryBush', B.dryBush, null, 0, 0, 0],
    ['fern', B.fern, null, 0, 0, 0],
    ['rock', B.rock, null, 0, 0.8, 0],
    ['boulder', B.boulder, B.boulder, 1.9, 2.7, 2.2],
    ['spire', B.spire, B.spireFar, 1.6, 1.9, 10],
    ['reed', B.reed, null, 0, 0, 0],
    ['birch', B.birch, B.birchFar, 0.19, 1.6, 0],
    ['log', B.log, null, 0, 0.9, 0],
    ['mound', B.mound, null, 0.6, 0.9, 1.6]
  ];
  G.MODELS = []; G.MODEL_ID = {};
  DEF.forEach((d, i) => {
    const near = [], far = [];
    for (let k = 0; k < 3; k++) { near.push(d[1](1000 + i * 37 + k * 7)); if (d[2]) far.push(d[2](2000 + i * 37 + k * 7)); }
    G.MODEL_ID[d[0]] = i;
    G.MODELS.push({ name: d[0], v: near, far: d[2] ? far : null, cr: d[3], sh: d[4], top: d[5] });
  });
})(window.G);
