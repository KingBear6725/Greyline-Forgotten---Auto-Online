'use strict';
// Greyline, Forgotten - (0.13) caves and tunnels: sea caves in the cliffs (two you walk into at low tide, one only a
// boat gets into), the old mine workings under the pithead, a wartime tunnel from a bunker to a gun pit, two caves in
// the hills with old camps in them, and a hermit's hut on a lonely shore.
//
// How a cave is made (G.caveCarve): a cave is one or more paths, each a line of points with a floor height, a half
// width and a height. The ground's grid points near a path are brought down to its floor (the old heights are kept in
// w._caveH0), so nothing of the ground stands inside it. Where there is rock enough over it (or always, for a dug
// tunnel) a lid is drawn over the hole at the old heights, in the old colours, with flat-topped solid columns under it
// to walk on; inside, rock or timber or concrete walls, a ceiling and a floor. Where the cover is thin the ground is
// left open: the way in is a cut in the hillside. w.caves lists each cave for the darkness inside (G.caveK).
(function (G) {
  const NS = { solid: false };
  const ROCK = [118, 110, 98], ROCK2 = [96, 90, 82], ROCK3 = [132, 122, 106], ROCKC = [72, 68, 62], ROCKD = [62, 58, 52], SAND = [132, 122, 98], DIRT = [62, 54, 44], TIMB = [132, 100, 64], TIMBD = [92, 72, 50];
  const rockCol = r => { const v = r(); return v < 0.4 ? ROCK : v < 0.75 ? ROCK2 : ROCK3; };
  const RAIL = [110, 104, 98], RUST = [132, 82, 52], CONC = [140, 140, 132], CONCD = [92, 92, 88], CONCF = [78, 78, 74], DK = [40, 40, 40];

  // a box given in world terms: (x, y, z) where it stands, a = which way its length runs (a frame whose +z points along
  // (dx, dz) has a = atan2(-dx, dz)); hx across, hz along
  function bx(B, x, y, z, hx, hy, hz, col, a, o) {
    const dx = x - B.ox, dz = z - B.oz;
    return B.box(dx * B.c + dz * B.s, y - B.oy, -dx * B.s + dz * B.c, hx, hy, hz, col, Object.assign({ yaw: (a || 0) - B.rot }, o));
  }
  const toL = (B, x, z) => { const dx = x - B.ox, dz = z - B.oz; return [dx * B.c + dz * B.s, -dx * B.s + dz * B.c]; };
  // run fn with the builder's frame moved to a world point (same turn), its ground at y
  function atW(B, x, y, z, fn) { const sv = [B.ox, B.oz, B.oy]; B.ox = x; B.oz = z; B.oy = y; try { fn(); } finally { B.ox = sv[0]; B.oz = sv[1]; B.oy = sv[2]; } }

  // the points along a path, about a metre apart (half that where it climbs, so stairs come out as steps)
  function samples(P) {
    const S = []; let t = 0;
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z) || 0.01, sl = Math.abs(b.y - a.y) / L, n = Math.max(1, Math.round(L / (sl > 0.2 ? 0.55 : 1)));
      const dx = (b.x - a.x) / L, dz = (b.z - a.z) / L;
      for (let k = i ? 1 : 0; k <= n; k++) { const f = k / n; S.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, y: a.y + (b.y - a.y) * f, w: a.w + (b.w - a.w) * f, h: a.h + (b.h - a.h) * f, dx, dz, t: t + L * f }); }
      t += L;
    }
    return S;
  }

  // The ground as it was before any cave was dug (the walkable top of a lid).
  G.World.prototype.surfAt = function (x, z) {
    const M = this._caveH0; if (!M || !M.size) return this.heightAt(x, z);
    const CELL = G.CELL, V = G.V, mx = G.SIZE - 0.0001; let fx = x / CELL, fz = z / CELL;
    fx = fx < 0 ? 0 : fx > mx ? mx : fx; fz = fz < 0 ? 0 : fz > mx ? mx : fz;
    const ix = fx | 0, iz = fz | 0, i = iz * V + ix; fx -= ix; fz -= iz;
    if (!M.has(i) && !M.has(i + 1) && !M.has(i + V) && !M.has(i + V + 1)) return this.heightAt(x, z);
    const H = this.H, g = k => { const v = M.get(k); return v === undefined ? H[k] : v; }, a = g(i), b = g(i + 1), c = g(i + V), d = g(i + V + 1);
    return G.triH(a, b, c, d, fx, fz);
  };

  // Far off, the ground is drawn coarser (world.lodH): there it keeps its old heights over a cave, so the coarse
  // triangles never dip into a trench beyond the edge of the lid.
  { const lod0 = G.World.prototype.lodH;
    G.World.prototype.lodH = function (ix, iz, s) {
      const M = this._caveH0; if (!M || !M.size) return lod0.call(this, ix, iz, s);
      const V = G.V, h = s >> 1, H = this.H, wet = this.wet, g = i => { const v = M.get(i); return v === undefined ? H[i] : v; };
      const x0 = Math.max(0, ix - h), x1 = Math.min(V - 1, ix + h), z0 = Math.max(0, iz - h), z1 = Math.min(V - 1, iz + h);
      let any = false, mn = 1e9;
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * V + x; if (wet[i] && !M.has(i)) any = true; const v = g(i); if (v < mn) mn = v; }
      return any ? mn : g(iz * V + ix);
    };
  }

  // How far inside a cave a point is, 0 (outside, or at the mouth) to 1 (deep in, where no daylight reaches).
  G.caveK = function (w, x, y, z) {
    const L = w.caves; if (!L) return 0;
    for (const c of L) {
      if (x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1) continue; let best = 0;
      for (const s of c.S) { const dx = x - s.x, dz = z - s.z, r = s.w + 0.8; if (dx * dx + dz * dz > r * r || y < s.y - 1.6 || y > s.y + s.h + 0.6) continue; if (s.dk > best) best = s.dk; }
      if (best) return best;
    }
    return 0;
  };

  // paths: [{ pts: [{ x, z, y, w, h }], cap0, cap1, rails }], in world terms. o: kind ('rock', 'mine' or 'war'),
  // allLid (a dug tunnel: lidded the whole way, the stair at each end let through the lid), holes ([x0, z0, x1, z1]
  // in world terms: shafts), flood (s => the water level at a point of a path, or null).
  G.caveCarve = function (B, paths, o) {
    o = o || {};
    const w = B.w, H = w.H, V = G.V, CELL = G.CELL, kind = o.kind || 'rock', r = B.r, war = kind === 'war', mine = kind === 'mine';
    const H0 = w._caveH0 || (w._caveH0 = new Map()), LR = w._caveLid || (w._caveLid = []);
    const oh = i => { const v = H0.get(i); return v === undefined ? H[i] : v; };
    const surf = (x, z) => { let fx = x / CELL, fz = z / CELL; const ix = fx | 0, iz = fz | 0; fx -= ix; fz -= iz; const i = iz * V + ix, a = oh(i), b = oh(i + 1), c = oh(i + V), d = oh(i + V + 1); return G.triH(a, b, c, d, fx, fz); };
    const PS = paths.map(p => samples(p.pts)), all = [];
    PS.forEach((S, pi) => { for (const s of S) { s.pi = pi; s.cov = surf(s.x, s.z) - (s.y + s.h); s.lid = !!o.allLid || s.cov >= 0.7; all.push(s); } });
    // how dark each point is: by the rock over it, and (for a cave with a mouth) how far it is from daylight
    PS.forEach(S => { let d = S[0].lid ? 30 : 0; for (const s of S) { d = s.lid ? d + 1 : 0; s.dk = o.allLid ? Math.min(1, Math.max(0, s.cov) / 2.5) : Math.min(1, d / 9, Math.max(0, s.cov) / 3); } });
    // the stair at each end of a dug tunnel comes up through the lid: no lid over it
    const holes = (o.holes || []).slice();
    if (o.allLid) PS.forEach(S => {
      let h = null;
      for (const s of S) {
        if (s.cov < 0.6) { const ex = Math.abs(s.dz) * s.w + Math.abs(s.dx) * 0.55, ez = Math.abs(s.dx) * s.w + Math.abs(s.dz) * 0.55; if (!h) holes.push(h = [1e9, 1e9, -1e9, -1e9]); h[0] = Math.min(h[0], s.x - ex); h[1] = Math.min(h[1], s.z - ez); h[2] = Math.max(h[2], s.x + ex); h[3] = Math.max(h[3], s.z + ez); }
        else h = null;
      }
    });
    const inHole = (x, z, m) => holes.some(h => x > h[0] - m && x < h[2] + m && z > h[1] - m && z < h[3] + m);

    // ---- the ground brought down
    const tgt = new Map();
    for (const s of all) {
      const R = s.w + 5.8, x0 = Math.max(1, Math.floor((s.x - R) / CELL)), x1 = Math.min(V - 2, Math.ceil((s.x + R) / CELL)), z0 = Math.max(1, Math.floor((s.z - R) / CELL)), z1 = Math.min(V - 2, Math.ceil((s.z + R) / CELL));
      for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) {
        const d = Math.hypot(ix * CELL - s.x, iz * CELL - s.z); if (d > R) continue;
        const i = iz * V + ix, t = s.y - 0.12 + (s.lid ? 0 : Math.max(0, d - s.w - 0.4) * 0.8), q = tgt.get(i);
        if (q === undefined || t < q) tgt.set(i, t);
      }
    }
    const dug = new Set();
    for (const [i, t] of tgt) if (H[i] > t) { if (!H0.has(i)) H0.set(i, H[i]); H[i] = t; dug.add(i); }
    if (o.flood) for (const s of all) {
      const lv = o.flood(s); if (lv === null || lv === undefined) continue; const R = s.w + 4.5;
      for (let iz = Math.floor((s.z - R) / CELL); iz <= Math.ceil((s.z + R) / CELL); iz++) for (let ix = Math.floor((s.x - R) / CELL); ix <= Math.ceil((s.x + R) / CELL); ix++) {
        if (Math.hypot(ix * CELL - s.x, iz * CELL - s.z) > R) continue; const i = iz * V + ix; if (w.W[i] < lv) w.W[i] = lv;
      }
    }

    // ---- the lid: every grid cell with a corner brought down, where the nearest point of the cave has rock over it
    const near = (x, z) => { let b = null, bd = 1e18; for (const s of all) { const d = (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z); if (d < bd) { bd = d; b = s; } } return b; };
    const cells = new Set(); for (const i of dug) for (const k of [i, i - 1, i - V, i - V - 1]) cells.add(k);
    const m = B.mb, lidCells = [];
    for (const k of cells) {
      const ix = k % V, iz = (k / V) | 0, X0 = ix * CELL, Z0 = iz * CELL, X1 = X0 + CELL, Z1 = Z0 + CELL, s = near(X0 + CELL / 2, Z0 + CELL / 2);
      if (!s || !s.lid) continue; lidCells.push(k);
      // (coloured once the island's moisture is known: G.caveColors)
      const put = (x, z) => { LR.push(m, m.n, k, (x - X0) / CELL, (z - Z0) / CELL); m.v(x, surf(x, z) + 0.05, z, 128, 128, 128, 0); };
      const quad = (xa, za, xb, zb) => { put(xa, za); put(xa, zb); put(xb, za); put(xb, za); put(xa, zb); put(xb, zb); };
      const hs = holes.filter(h => h[0] < X1 && h[2] > X0 && h[1] < Z1 && h[3] > Z0);
      if (!hs.length) { quad(X0, Z0, X1, Z1); continue; }
      const xs = [X0, X1], zs = [Z0, Z1];
      for (const h of hs) { for (const v of [h[0], h[2]]) if (v > X0 && v < X1) xs.push(v); for (const v of [h[1], h[3]]) if (v > Z0 && v < Z1) zs.push(v); }
      xs.sort((a, b) => a - b); zs.sort((a, b) => a - b);
      for (let a = 0; a + 1 < xs.length; a++) for (let b = 0; b + 1 < zs.length; b++) { const cx = (xs[a] + xs[a + 1]) / 2, cz = (zs[b] + zs[b + 1]) / 2; if (!inHole(cx, cz, 0)) quad(xs[a], zs[b], xs[a + 1], zs[b + 1]); }
    }
    // what you walk on over it: flat-topped solid columns (a metre square round a shaft, two metres elsewhere)
    const f0 = B.foot; B.foot = null; B.under = false;
    for (const k of lidCells) {
      const X0 = (k % V) * CELL, Z0 = ((k / V) | 0) * CELL, fine = holes.some(h => h[0] < X0 + CELL + 1 && h[2] > X0 - 1 && h[1] < Z0 + CELL + 1 && h[3] > Z0 - 1), n = fine ? 4 : 2, hw = CELL / n / 2;
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
        const cx = X0 + (a + 0.5) * CELL / n, cz = Z0 + (b + 0.5) * CELL / n; if (inHole(cx, cz, 0.35)) continue;
        const top = surf(cx, cz), q = near(cx, cz), bot = Math.min(q.y + q.h + 0.02, top - 0.3);
        bx(B, cx, bot, cz, hw, top - bot, hw, ROCK, 0, { ghost: 1, floor: 1 });
      }
    }
    B.foot = f0;

    // ---- the way in from daylight: a face of rock where the lid begins, with the opening in it
    if (!o.allLid) PS.forEach(S => {
      for (let k = 1; k < S.length; k++) {
        const a = S[k - 1], b = S[k]; if (a.lid === b.lid) continue;
        const s = b.lid ? b : a, sg = b.lid ? 1 : -1, dx = s.dx * sg, dz = s.dz * sg, ang = Math.atan2(-dx, dz), lx = dz, lz = -dx, R = s.w + 5.8;
        const cx = s.x - dx * 0.55, cz = s.z - dz * 0.55;
        const piece = (u0, u1, lintel) => { for (let u = u0; u < u1 - 0.01; u += 1.6) { const ue = Math.min(u1, u + 1.6), uc = (u + ue) / 2, px = cx + lx * uc, pz = cz + lz * uc, top = surf(px, pz) + 0.3, bot = lintel ? s.y + s.h : s.y - 0.6; if (top > bot + 0.1) bx(B, px, bot, pz, (ue - u) / 2 + 0.05, top - bot, 0.6, r() < 0.5 ? ROCK : ROCK2, ang); } };
        piece(-R, -s.w); piece(s.w, R); piece(-s.w, s.w, true);
      }
    });

    // ---- inside: a ring of walls, ceiling and floor every metre or two
    B.under = true;
    const inOther = (x, z, y, pi, m, before) => { for (const q of all) { if (q.pi === pi || (before && q.pi > pi)) continue; const d = Math.hypot(q.x - x, q.z - z); if (d < q.w + m && Math.abs(q.y - y) < 2.2) return true; } return false; };
    const wallT = war ? 0.3 : 0.8, floorC = war ? CONCF : mine ? DIRT : null;
    PS.forEach((S, pi) => {
      const P = paths[pi]; let next = -1, prev = null;
      for (let k = 0; k < S.length; k++) {
        const s = S[k]; if (s.t < next) continue;
        // (the steepest stretch of the next two metres sets the spacing, so a stair starts with a step, not a gap)
        let sl = 0; for (let j = k + 1; j < S.length && S[j - 1].t < s.t + 2.2; j++) sl = Math.max(sl, Math.abs(S[j].y - S[j - 1].y) / Math.max(0.3, S[j].t - S[j - 1].t));
        const ds = Math.max(0.5, Math.min(2, sl > 0.05 ? 0.3 / sl : 2));
        next = s.t + ds - 0.01;
        if (!s.lid || inOther(s.x, s.z, s.y, pi, 0.3, true)) { prev = null; continue; }
        // this ring reaches forward to where the next one stands (a tread runs on to the next riser)
        let tn = s.t + ds; for (let j = k + 1; j < S.length; j++) if (S[j].t >= s.t + ds - 0.01) { tn = S[j].t; break; }
        const L2 = Math.min(1.2, (tn - s.t) / 2), a = Math.atan2(-s.dx, s.dz), lx = s.dz, lz = -s.dx, at = (u, v) => [s.x + lx * u + s.dx * v, s.z + lz * u + s.dz * v], m0 = at(0, L2);
        const wet = s.y < 0.4, fc = floorC || (wet ? SAND : r() < 0.5 ? ROCKD : DIRT);
        bx(B, m0[0], s.y - 0.3, m0[1], s.w + 0.35, 0.32, L2 + 0.05, fc, a);
        for (const sd of [-1, 1]) {
          const wj = war ? 0 : (r() - 0.5) * 0.4, u = sd * (s.w + wallT / 2 + wj), p = at(u, L2);
          // (flush: a stair coming up through a building's floor; its walls stop at the floor)
          let wh = s.h + (war ? 0.3 : 0.9 + r() * 0.3); if (o.flush) wh = Math.min(wh, surf(s.x, s.z) + 0.1 - (s.y - 0.3));
          if (wh > 0.05 && !inOther(...at(sd * (s.w + 0.15), L2), s.y, pi, -0.1)) bx(B, p[0], s.y - 0.3, p[1], wallT / 2 + (war ? 0 : r() * 0.25), wh, L2 + (war ? 0.3 : 0.15), war ? CONC : rockCol(r), a + (war ? 0 : (r() - 0.5) * 0.25));
          // where the passage widens or narrows, a piece of wall across the step
          if (prev && Math.abs(prev.w - s.w) > 0.2) { const w0 = Math.min(prev.w, s.w), w1 = Math.max(prev.w, s.w) + wallT, q = at(sd * (w0 + w1) / 2, 0); bx(B, q[0], s.y - 0.3, q[1], (w1 - w0) / 2, s.h + 0.9, 0.2, war ? CONC : ROCK, a); }
        }
        if ((war || !inHole(m0[0], m0[1], 0.3)) && !(o.flush && s.y + s.h + 0.62 > surf(s.x, s.z))) bx(B, m0[0], s.y + s.h + (war ? 0 : (r() - 0.5) * 0.3), m0[1], s.w + wallT + 0.1, 0.6, L2 + 0.12, war ? CONCD : ROCKC, a, { bottom: 1 });
        if (kind === 'rock') {
          if (r() < 0.3) { const p = at((r() < 0.5 ? -1 : 1) * (s.w - 0.4 - r() * 0.4), (r() - 0.5) * ds), sz = 0.25 + r() * 0.35; bx(B, p[0], s.y, p[1], sz, sz * (0.8 + r()), sz * (0.8 + r() * 0.6), ROCK2, r() * 3); }
          if (r() < 0.4) { const p = at((r() - 0.5) * s.w * 1.4, (r() - 0.5) * ds), L = 0.3 + r() * 0.6; bx(B, p[0], s.y + s.h - L, p[1], 0.06 + r() * 0.05, L + 0.1, 0.06 + r() * 0.05, ROCK2, r() * 3, NS); }
        } else if (mine) {
          {
            for (const sd of [-1, 1]) { const p = at(sd * (s.w - 0.2), 0); bx(B, p[0], s.y, p[1], 0.11, s.h - 0.22, 0.11, TIMB, a); }
            bx(B, s.x, s.y + s.h - 0.25, s.z, s.w - 0.05, 0.22, 0.12, TIMB, a, NS);
            if (r() < 0.5) for (const sd of [-1, 1]) { const p = at(sd * (s.w - 0.07), 0); bx(B, p[0], s.y + 0.6, p[1], 0.03, 1.2, ds / 2, TIMBD, a, NS); }
          }
          if (P.rails) { for (const sd of [-1, 1]) { const p = at(sd * 0.42, 0); bx(B, p[0], s.y + 0.02, p[1], 0.03, 0.07, ds / 2 + 0.02, RAIL, a, NS); } bx(B, s.x, s.y + 0.02, s.z, 0.62, 0.05, 0.1, TIMBD, a, NS); }
          if (r() < 0.12) { const p = at(0, 0); bx(B, p[0], s.y + s.h - 0.75, p[1], 0.07, 0.24, 0.07, RUST, a, NS); }
        } else if (war) {
          { const p = at(s.w - 0.07, 0); bx(B, p[0], s.y + s.h - 0.35, p[1], 0.04, 0.07, ds / 2, DK, a, NS); }
          if (r() < 0.14) { const p = at(-s.w + 0.05, 0); bx(B, p[0], s.y + 1.3, p[1], 0.05, 0.5, 0.3, [70, 84, 72], a, NS); }
        }
        prev = s;
      }
      // a dead end
      for (const [want, s, sg] of [[P.cap0, S[0], -1], [P.cap1 !== false, S[S.length - 1], 1]]) {
        if (!want || !s.lid) continue; const a = Math.atan2(-s.dx, s.dz);
        bx(B, s.x + s.dx * sg * 0.5, s.y - 0.3, s.z + s.dz * sg * 0.5, s.w + wallT + 0.2, s.h + 0.9, 0.5, war ? CONC : ROCK, a);
      }
    });
    B.under = false;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const s of all) { x0 = Math.min(x0, s.x - s.w - 2); z0 = Math.min(z0, s.z - s.w - 2); x1 = Math.max(x1, s.x + s.w + 2); z1 = Math.max(z1, s.z + s.w + 2); }
    (w.caves || (w.caves = [])).push({ x0, z0, x1, z1, S: all, site: B.site.name });
    return { S: PS, surf };
  };

  // A shaft straight down from the surface (world-square, its middle at x, z), from ySurf to the floor of the
  // workings at yBot: a concrete collar round the top (half width ch), a lining, a frame round the bottom, a ladder.
  function shaft(B, x, z, yBot, ySurf, ch, ladZ) {
    const h = 0.9, top = ySurf + 0.5, ring = o => [[0, (h + o) / 2, o, (o - h) / 2], [0, -(h + o) / 2, o, (o - h) / 2], [(h + o) / 2, 0, (o - h) / 2, h], [-(h + o) / 2, 0, (o - h) / 2, h]];
    for (const [px, pz, hx, hz] of ring(ch)) bx(B, x + px, ySurf - 0.4, z + pz, hx, top - ySurf + 0.4, hz, CONC, 0);
    B.under = true;
    for (const [px, pz, hx, hz] of ring(2.4)) bx(B, x + px, yBot + 2.76, z + pz, hx, 0.62, hz, ROCK2, 0, { bottom: 1 });
    for (const [px, pz, hx, hz] of [[0, 0.96, 1.02, 0.06], [0, -0.96, 1.02, 0.06], [0.96, 0, 0.06, 0.9], [-0.96, 0, 0.06, 0.9]]) bx(B, x + px, yBot + 2.6, z + pz, hx, ySurf - 0.4 - (yBot + 2.6), hz, CONCD, 0);
    B.under = false;
    const l = toL(B, x, z + ladZ * 0.72), ex = -0 * B.c + ladZ * B.s, ez = 0 * B.s + ladZ * B.c;
    B.ladder(l[0], l[1], yBot - B.oy, top - B.oy, ex, ez);
    return [x - h, z - h, x + h, z + h];
  }

  // The lids take the colours the ground had before it was dug, worked out once the water and the moisture are known.
  G.caveColors = function (w) {
    const H = w.H, keep = new Map(), cache = new Map(), col = [0, 0, 0], V = G.V, L = w._caveLid;
    for (const [i, v] of w._caveH0) { keep.set(i, H[i]); H[i] = v; }
    const vc = k => { let c = cache.get(k); if (!c) { w.groundColor(k % V, (k / V) | 0, col); c = [col[0], col[1], col[2]]; cache.set(k, c); } return c; };
    for (let j = 0; j < L.length; j += 5) {
      const m = L[j], n = L[j + 1], k = L[j + 2], fx = L[j + 3], fz = L[j + 4], a = vc(k), b = vc(k + 1), c = vc(k + V), d = vc(k + V + 1);
      for (let e = 0; e < 3; e++) m.u[n * 16 + 12 + e] = (a[e] * (1 - fx) + b[e] * fx) * (1 - fz) + (c[e] * (1 - fx) + d[e] * fx) * fz;
    }
    for (const [i, v] of keep) H[i] = v;
    w._caveLid = null; w._caveVC = cache;          // (the ground keeps these colours too: see groundColor below)
  };
  { const gc0 = G.World.prototype.groundColor;
    G.World.prototype.groundColor = function (ix, iz, out) { const M = this._caveVC, c = M && M.get(iz * G.V + ix); if (!c) return gc0.call(this, ix, iz, out); out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; return out; }; }
  { const fw = G.World.prototype._finishWater; G.World.prototype._finishWater = function () { fw.call(this); if (this._caveLid) G.caveColors(this); }; }

  // ---- places for them, chosen with the rest of Haldrey (from layout() in haldrey.js)
  G.cavesLayout = function (w, A) {
    const { hA, sea, far, add, CX, CZ, rotTo, list } = A, wet = A.wetLook || (() => false);
    // three sea caves: the shore below the highest sea cliffs, well apart
    const shore = [];
    for (let k = 0; k < 96; k++) {
      const an = k / 96 * 6.2832, dx = Math.cos(an), dz = Math.sin(an); let d = 300; while (d < 4200 && !sea(CX + dx * d, CZ + dz * d)) d += 4;
      if (d >= 4200) continue; d -= 4; const x = CX + dx * d, z = CZ + dz * d;
      shore.push({ x, z, dx, dz, an, h20: hA(x - dx * 20, z - dz * 20), h40: hA(x - dx * 40, z - dz * 40), deep: hA(x + dx * 18, z + dz * 18) });
    }
    const pick = (L, n, gap, ok, score) => { const out = []; for (const q of L.filter(ok).sort((a, b) => score(b) - score(a))) { if (out.length >= n) break; if (out.every(p => Math.hypot(p.x - q.x, p.z - q.z) > gap)) out.push(q); } return out; };
    const sc = pick(shore, 3, 900, q => q.h20 > 6 && q.h40 > 10 && far(q.x, q.z, 70), q => q.h20 + q.h40 * 0.5);
    sc.forEach((q, i) => add({ type: 'cave', name: 'seacave' + (i + 1), kind: 'sea', boat: i === 1 ? 1 : 0, x: q.x, z: q.z, rot: rotTo(-q.dx, -q.dz), r: 10, y: 0.6, fixedY: true, title: 'Sea Cave' }));
    // two caves in the hills: where the ground rises steeply in front of a level spot
    const hill = [];
    for (let x = CX - 3000; x <= CX + 3000; x += 50) for (let z = CZ - 2400; z <= CZ + 2400; z += 50) {
      const h = hA(x, z); if (h < 14) continue; let best = null;
      for (let k = 0; k < 16; k++) { const an = k / 16 * 6.2832, dx = Math.cos(an), dz = Math.sin(an), r14 = hA(x + dx * 14, z + dz * 14) - h, r30 = hA(x + dx * 30, z + dz * 30) - h, back = hA(x - dx * 8, z - dz * 8) - h;
        if (r14 > 4.5 && r30 > 9 && back < 1 && (!best || r30 > best.r30)) best = { x, z, dx, dz, r30 }; }
      if (best) for (let d = -40; d <= 10 && best; d += 5) for (const sd of [-12, 0, 12]) if (wet(x + best.dx * d - best.dz * sd, z + best.dz * d + best.dx * sd)) { best = null; break; }
      if (best) hill.push(best);
    }
    const hc = pick(hill, 2, 1400, q => far(q.x, q.z, 120), q => q.r30);
    hc.forEach((q, i) => add({ type: 'cave', name: 'hillcave' + (i + 1), kind: 'rock', x: q.x, z: q.z, rot: rotTo(q.dx, q.dz), r: 10, y: hA(q.x, q.z), fixedY: true, title: 'Cave' }));
    // the hermit's hut: on the shore furthest from everyone
    let best = null, bd = 0;
    for (const q of shore) {
      const x = q.x - q.dx * 45, z = q.z - q.dz * 45; if (hA(x, z) < 3 || A.rough(x, z, 9) > 2.5) continue;
      let d = 1e9; for (const s of list) d = Math.min(d, Math.hypot(s.x - x, s.z - z) - (s.r || 16)); if (d > bd) { bd = d; best = { x, z, q }; }
    }
    if (best) add({ type: 'hermit', name: 'hermit', x: best.x, z: best.z, rot: rotTo(best.q.dx, best.q.dz), r: 12, title: 'Hermit\'s Hut' });
  };

  const BUILD = G.SITE_BUILD;
  // ---- a sea cave: in from the water under the cliff, to a dry chamber at the back where the smugglers keep things
  // ---- a cave in the hills: a cut into the slope, a winding passage, an old camp in the chamber at the end
  BUILD.cave = function (B, s) {
    const w = B.w, c = Math.cos(s.rot), sn = Math.sin(s.rot), P = (lx, lz, y, wd, h) => ({ x: s.x + lx * c - lz * sn, z: s.z + lx * sn + lz * c, y, w: wd, h });
    s.caches = [];
    if (s.kind === 'sea') {
      const boat = !!s.boat, y0 = boat ? -2.6 : -0.9, yc = boat ? 0.7 : 0.8, h0 = boat ? 4.6 : 3.7;
      const pts = boat
        ? [P(0, -18, y0, 3.8, h0), P(0.8, 0, y0, 3.8, h0), P(-1.4, 12, y0, 3.6, h0), P(0.4, 18, y0, 3.6, h0), P(0.6, 25, yc, 4.0, 3.4), P(-0.4, 30, yc, 4.6, 3.8), P(0, 35, yc + 0.2, 4.2, 3.4)]
        : [P(0, -16, y0, 3.2, h0), P(0.8, 0, y0, 3.2, h0), P(-1.2, 10, y0, 3.0, h0), P(0.2, 13, y0 + 0.2, 3.0, h0), P(0.6, 20, yc, 3.6, 3.2), P(-0.4, 25, yc, 4.4, 3.6), P(0, 31, yc + 0.2, 4.0, 3.2)];
      G.caveCarve(B, [{ pts, cap1: true }], { kind: 'rock' });
      const e = pts[pts.length - 2], f = pts[pts.length - 1], ex = (e.x + f.x) / 2, ez = (e.z + f.z) / 2, ey = Math.min(e.y, f.y);
      atW(B, ex, ey, ez, () => {
        B.crates(-2.2, 1.6, 3); B.crates(2.1, 1.2, 2);
        for (const q of [[-2.6, -1.2], [2.6, -0.6]]) B.item(() => { B.cyl(q[0], 0, q[1], 0.32, 0.9, 8, [70, 86, 96]); B.box(q[0], 0.9, q[1], 0.33, 0.03, 0.33, DK, NS); });
        B.item(() => B.box(0.6, 0, 2.6, 0.9, 0.42, 0.5, [70, 80, 62]));
        B.box(-1.4, 0, 2.3, 0.6, 0.02, 0.4, [60, 54, 46], NS);
        B.light(0.8, 1.2, 2.5, 'lamp', { rad: 7, quiet: 1, always: 1, room: B.room(0, 0, 4.2, 5, -0.5, 3.6) }); B.box(0.8, 0.84, 2.5, 0.1, 0.24, 0.1, [214, 196, 120], { solid: false, e: 255 });
      });
      for (const q of [[-1.2, 0.6, 'sea'], [1.3, -1.8, 'mil']]) { const x = ex + q[0] * c - q[1] * sn, z = ez + q[0] * sn + q[1] * c; s.caches.push({ x, y: ey + 0.02, z, yaw: s.rot, fl: q[2] }); }
      if (boat) atW(B, pts[3].x, -0.3, pts[3].z, () => B.item(() => { B.box(1.6, 0, 0, 0.75, 0.45, 2.1, [96, 74, 54]); B.box(1.6, 0.45, 0, 0.8, 0.05, 2.15, [70, 54, 40], NS); }));
      s.caches[0].tale = boat ? 'Only at slack water, and only with the engine off. The patrol boat cannot get under the arch.' : 'Low water at the new moon. Wait for the light on Gannet Head, then come in on foot round the rocks.';
    } else {
      const y = s.y, pts = [P(0, -8, y, 2.4, 3.2), P(0, 0, y + 0.1, 2.2, 3.0), P(1.6, 11, y + 0.5, 2.0, 2.8), P(-1.2, 22, y + 0.9, 2.2, 3.0), P(0.4, 28, y + 1.1, 3.8, 3.6), P(0, 35, y + 1.2, 3.6, 3.4)];
      G.caveCarve(B, [{ pts, cap1: true }], { kind: 'rock' });
      const e = pts[4], f = pts[5], ex = (e.x + f.x) / 2, ez = (e.z + f.z) / 2, ey = Math.min(e.y, f.y);
      atW(B, ex, ey, ez, () => {
        for (let i = 0; i < 7; i++) { const an = i / 7 * 6.283; B.box(Math.cos(an) * 0.5, 0, 0.4 + Math.sin(an) * 0.5, 0.13, 0.15, 0.11, [96, 92, 86], { solid: false, yaw: an }); }
        B.box(0, 0, 0.4, 0.36, 0.05, 0.36, [52, 48, 44], NS);
        B.item(() => B.box(-2.2, 0, 1.4, 0.4, 0.14, 1.0, [96, 88, 64]));                  // a bedroll
        B.item(() => B.box(2.3, 0, -0.6, 0.35, 0.5, 0.3, [110, 92, 70]));
        B.box(0.9, 0, 1.6, 0.16, 0.22, 0.16, [70, 70, 72], NS);                          // a pot
        B.crates(2.2, 2.0, 1);
      });
      { const x = ex - 2.0 * c - 2.4 * sn, z = ez - 2.0 * sn + 2.4 * c; s.caches.push({ x, y: ey + 0.02, z, yaw: s.rot, fl: 'civ', tale: s.name === 'hillcave1'
        ? 'Day nine up here. They took everyone from Tolvick who could walk. I am not going down until the trucks stop.'
        : 'If you find this, the guns from the depot are under the third cairn on the path north. Nobody came back for them.' }); }
    }
  };

  // ---- a hermit's hut: one stone room, a garden, a woodpile, nets drying, a boat turned over on the grass
  BUILD.hermit = function (B, s) {
    const C = G._site.C, ST = G._site.STYLE;
    B.house(0, 0, 0, 4.6, 3.8, ST.moor, { h: 2.5, stairs: false, kind: 'home', lit: false, props: false });
    B.item(() => B.garden(-1, 5.2, 0, 4, 2.4));
    B.item(() => B.woodpile(3.6, -0.5, Math.PI / 2));
    B.nets(-4.6, 0.5, Math.PI / 2);
    B.item(() => { B.box(3.4, 0, 4.2, 0.7, 0.42, 1.9, [92, 72, 54], { yaw: 0.4 }); });
    for (let i = 0; i < 5; i++) B.box(-4.5 + i * 0.12, i * 0.2, -3.5, 0.5 - i * 0.08, 0.2, 0.45 - i * 0.07, [120, 116, 108], { yaw: i });     // a cairn
    s.caches = [{ free: [0.5, 2.2], fl: 'civ',
      tale: 'Thirty-one years on this shore. The garrison came in the spring and the island went quiet. I will stay. The sea does not care who owns the land.' }];
    void C;
  };

  // ---- the mine workings: down the shaft under the winding frame to the old drift, two side galleries, water lying
  // in the dip, and a second shaft up to the moor at the far end
  G.mineBuild = function (B, s) {
    const w = B.w, mineS = w.sites.find(q => q.name === 'mine'); let ux = 0.72, uz = -0.69;
    if (mineS) { const l = Math.hypot(s.x - mineS.x, s.z - mineS.z) || 1; ux = (s.x - mineS.x) / l; uz = (s.z - mineS.z) / l; }
    const vx = -uz, vz = ux, Y = s.y - 14, Pt = (a, b, y, wd, h) => ({ x: s.x + ux * a + vx * b, z: s.z + uz * a + vz * b, y, w: wd, h });
    const surf0 = (x, z) => w.surfAt(x, z);
    const main = [Pt(-2.5, 0, Y, 1.7, 2.8), Pt(14, 0, Y, 1.7, 2.8), Pt(30, 1.5, Y, 1.7, 2.8), Pt(37, 0.8, Y - 0.2, 1.7, 2.8), Pt(45, 0, Y - 1.25, 1.7, 2.8), Pt(53, -0.6, Y - 0.2, 1.7, 2.8), Pt(62, -1, Y, 1.7, 2.8), Pt(82.5, 0, Y - 0.3, 1.7, 2.8)];
    const side1 = [Pt(22, 0, Y, 1.5, 2.6), Pt(22.4, 10, Y, 1.5, 2.6), Pt(24, 25, Y + 0.3, 1.5, 2.5)];
    const side2 = [Pt(64.5, -1, Y, 1.5, 2.6), Pt(64.5, -12, Y, 1.5, 2.6), Pt(61, -21, Y, 2.8, 3.0), Pt(60, -27, Y, 2.8, 3.0)];
    const top0 = surf0(s.x, s.z), A = Pt(80, 0, 0, 0, 0), topA = surf0(A.x, A.z);
    const holes = [[s.x - 0.9, s.z - 0.9, s.x + 0.9, s.z + 0.9], [A.x - 0.9, A.z - 0.9, A.x + 0.9, A.z + 0.9]];
    const dip0 = 37, dip1 = 53, lvl = Y - 0.35;
    G.caveCarve(B, [{ pts: main, cap0: true, rails: 1 }, { pts: side1, rails: 1 }, { pts: side2 }], { kind: 'mine', allLid: true, holes, flood: q => q.pi === 0 && q.t > dip0 + 2.5 && q.t < dip1 + 2.5 ? lvl : null });
    shaft(B, s.x, s.z, Y, top0, 2.6, -ux >= 0 ? -1 : 1);
    shaft(B, A.x, A.z, Y - 0.25, topA, 1.6, -1);
    // the headframe over the air shaft, and a fence round it
    { const l = toL(B, A.x, A.z), oy = topA - B.oy;
      for (const q of [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]]) bx(B, A.x + q[0], topA, A.z + q[1], 0.1, 4.2, 0.1, TIMB, 0);
      bx(B, A.x, topA + 4.2, A.z, 1.7, 0.16, 0.12, TIMB, 0, NS); bx(B, A.x, topA + 4.36, A.z, 0.14, 0.4, 0.14, RUST, 0, NS); void l; void oy; }
    // tubs on the rails, a fall of rock at the end of the first gallery, the store at the end of the second
    for (const q of [[8, 0], [27, 1.2], [70, -0.5]]) { const p = Pt(q[0], q[1], 0, 0, 0); atW(B, p.x, Y + 0.08, p.z, () => B.item(() => { bx(B, p.x, Y + 0.18, p.z, 0.5, 0.75, 0.75, RUST, Math.atan2(-ux, uz)); bx(B, p.x, Y + 0.08, p.z, 0.48, 0.12, 0.55, DK, Math.atan2(-ux, uz), NS); })); }
    { const e = side1[2], f = side1[1], l = Math.hypot(e.x - f.x, e.z - f.z), gx = (f.x - e.x) / l, gz = (f.z - e.z) / l; B.under = true; for (let i = 0; i < 9; i++) { const a = B.r() * 6.28, d = B.r() * 1.2, back = 0.6 + B.r() * 2.2, sz = 0.3 + B.r() * 0.45; bx(B, e.x + gx * back + Math.cos(a) * d, e.y, e.z + gz * back + Math.sin(a) * d, sz, sz * 1.2, sz, ROCK2, a); } B.under = false; }
    { const p = side2[3], q = side2[2], ex = (p.x + q.x) / 2, ez = (p.z + q.z) / 2, a = Math.atan2(-(p.x - q.x), p.z - q.z), ca = Math.cos(a), sa = Math.sin(a), Wp = (u, v) => [ex + u * ca - v * sa, ez + u * sa + v * ca];
      B.under = true;
      for (const u of [-2.1, 2.1]) { const p0 = Wp(u, 0); bx(B, p0[0], Y, p0[1], 0.3, 1.6, 2.2, TIMBD, a); bx(B, p0[0], Y + 0.8, p0[1], 0.32, 0.04, 2.2, TIMB, a, NS); }
      B.under = false;
      atW(B, ex, Y, ez, () => { B.crates(0, 1.8, 2); });
      const L0 = toL(B, ex, ez); B.light(L0[0], Y + 2.3 - B.oy, L0[1], 'lamp', { rad: 6, quiet: 1, always: 1, room: B.room(L0[0], L0[1], 3, 4, Y - 0.5 - B.oy, Y + 3 - B.oy) });
      bx(B, ex, Y + 2.25, ez, 0.08, 0.22, 0.08, [214, 196, 120], 0, { solid: false, e: 255 });
      for (const [u, v, fl] of [[-1.2, -1.6, 'mil'], [1.3, -0.8, 'civ']]) { const p0 = Wp(u, v); (s.caches || (s.caches = [])).push({ x: p0[0], y: Y + 0.02, z: p0[1], yaw: a, fl }); }
    }
    { const e = side1[1], f = side1[2]; (s.caches || (s.caches = [])).push({ x: e.x + (f.x - e.x) * 0.55, y: Y + 0.17, z: e.z + (f.z - e.z) * 0.55, yaw: 0, fl: 'civ', tale: 'Roof came in on number two gallery the week they shut us. Nobody has been past the water since. Whatever they keep at the far end, it is not coal.' }); }
  };

  // ---- the wartime tunnel: a stair down behind a bunker, a long concrete passage under the moor, a room halfway,
  // and a stair up beside the gun pit at the other end
  G.warTunnel = function (B, a, b, aAt, bAt) {
    const w = B.w, W = (s, lx, lz) => [s.x + lx * Math.cos(s.rot) - lz * Math.sin(s.rot), s.z + lx * Math.sin(s.rot) + lz * Math.cos(s.rot)];
    const A = W(a, aAt[0], aAt[1]), Bp = W(b, bAt[0], bAt[1]), sf = (x, z) => w.surfAt(x, z), Hh = 2.4, WD = 1.3;
    const axis = (fx, fz, tx, tz) => { const dx = tx - fx, dz = tz - fz; return Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)]; };
    const ea = axis(A[0], A[1], Bp[0], Bp[1]), eb = axis(Bp[0], Bp[1], A[0], A[1]);
    const ya = sf(A[0], A[1]), yb = sf(Bp[0], Bp[1]), D = 5.2, L = 9.6;
    const pt = (x, z, y, wd) => ({ x, z, y, w: wd || WD, h: Hh });
    const a0 = pt(A[0] - ea[0] * 1.4, A[1] - ea[1] * 1.4, ya), a1 = pt(A[0], A[1], ya), a2 = pt(A[0] + ea[0] * L, A[1] + ea[1] * L, ya - D), a3 = pt(a2.x + ea[0] * 2.5, a2.z + ea[1] * 2.5, ya - D);
    const b0 = pt(Bp[0] - eb[0] * 1.4, Bp[1] - eb[1] * 1.4, yb), b1 = pt(Bp[0], Bp[1], yb), b2 = pt(Bp[0] + eb[0] * L, Bp[1] + eb[1] * L, yb - D), b3 = pt(b2.x + eb[0] * 2.5, b2.z + eb[1] * 2.5, yb - D);
    // the passage between: under the ground by four and a half metres at least, never steeper than one in ten
    const n = Math.max(2, Math.round(Math.hypot(b3.x - a3.x, b3.z - a3.z) / 6)), mid = [];
    for (let i = 0; i <= n; i++) { const f = i / n, x = a3.x + (b3.x - a3.x) * f, z = a3.z + (b3.z - a3.z) * f; mid.push({ x, z, y: Math.min(a3.y + (b3.y - a3.y) * f, sf(x, z) - Hh - 2.2) }); }
    const step = Math.hypot(b3.x - a3.x, b3.z - a3.z) / n * 0.1;
    for (let i = 1; i <= n; i++) mid[i].y = Math.min(mid[i].y, mid[i - 1].y + step);
    for (let i = n - 1; i >= 0; i--) mid[i].y = Math.min(mid[i].y, mid[i + 1].y + step);
    // the stair bottoms meet the passage on the level
    const pts = [a0, a1, a2, a3];
    const lo0 = mid[0].y, lo1 = mid[n].y; a3.y = Math.min(a3.y, lo0); a2.y = a3.y; b3.y = Math.min(b3.y, lo1); b2.y = b3.y;
    const km = Math.floor(n / 2);
    for (let i = 1; i < n; i++) {
      const q = mid[i];
      if (i === km) { const dx = (b3.x - a3.x) / (n * 6), dz = (b3.z - a3.z) / (n * 6), l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
        pts.push(pt(q.x - ux * 6, q.z - uz * 6, q.y, WD), pt(q.x - ux * 5, q.z - uz * 5, q.y, 2.6), pt(q.x + ux * 5, q.z + uz * 5, q.y, 2.6), pt(q.x + ux * 6, q.z + uz * 6, q.y, WD)); }
      else if (Math.abs(i - km) > 1) pts.push(pt(q.x, q.z, q.y));
    }
    pts.push(b3, b2, b1, b0);
    // (a stair is as long as its drop needs: one step of 0.3 m to each 0.55 m)
    const res = G.caveCarve(B, [{ pts, cap0: false, cap1: false }], { kind: 'war', allLid: true });
    // the room halfway: bunks, a table, a lamp that still works off the old batteries
    const q = mid[km], dx = b3.x - a3.x, dz = b3.z - a3.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, an = Math.atan2(-ux, uz), cs = Math.cos(an), sn = Math.sin(an);
    const Wq = (u, v) => [q.x + u * cs - v * sn, q.z + u * sn + v * cs];
    B.under = true;
    for (const v of [-3, -0.5, 2]) { const p = Wq(-2.0, v); bx(B, p[0], q.y, p[1], 0.45, 0.5, 0.95, [92, 96, 84], an); bx(B, p[0], q.y + 1.3, p[1], 0.45, 0.08, 0.95, [92, 96, 84], an, NS); for (const e of [-0.9, 0.9]) { const p2 = Wq(-2.0 + 0.4, v + e); bx(B, p2[0], q.y, p2[1], 0.04, 1.4, 0.04, DK, an, NS); } }
    { const p = Wq(1.6, 0); bx(B, p[0], q.y, p[1], 0.5, 0.78, 0.9, [96, 80, 60], an); }
    B.under = false;
    { const p = Wq(0, 0), l0 = toL(B, p[0], p[1]); B.light(l0[0], q.y + Hh - 0.3 - B.oy, l0[1], 'lamp', { rad: 7, quiet: 1, always: 1, room: B.room(l0[0], l0[1], 2.8, 5.2, q.y - 0.4 - B.oy, q.y + Hh + 0.1 - B.oy) }); bx(B, p[0], q.y + Hh - 0.14, p[1], 0.18, 0.12, 0.1, [214, 214, 190], an, { solid: false, e: 255 }); }
    const caches = [];
    for (const [u, v, fl] of [[2.0, -3.2, 'mil'], [2.0, 3.0, 'mil']]) { const p = Wq(u, v); caches.push({ x: p[0], y: q.y + 0.02, z: p[1], yaw: an, fl }); }
    caches[0].tale = 'Shelter for the gun crews if the bunkers fall. Keep the batteries charged. Keep the door at each end shut.';
    return { caches, res };
  };
})(window.G);
