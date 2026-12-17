// Greyline, Forgotten: wipers and rain on the glass (0.18.3).
// Every vehicle with a glass windscreen gets two wipers that run by themselves in rain, faster the harder it rains, and
// park at the bottom when it stops; they are part of the vehicle, so you see them from outside too. In your own vehicle
// drops land on the windows themselves: on the windscreen until a blade clears them, on the side and back glass running
// back as you speed up. The panes are read from each model's glass, so no model needs its own numbers.
(function () {
  'use strict';
  const F = G.F, P0 = G.Vehicles.prototype, write0 = P0.write;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = a => Math.hypot(a[0], a[1], a[2]);
  const nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const T0 = 0.05, T1 = 1.85, PIV = [-0.6, 0.1];           // parked and full-sweep blade angles; pivots along the bottom edge

  // Each glass piece is one box of 36 corners (G.Parts.seg): corners 24, 25, 29 and 30 give its three edges.
  // The thinnest edge is the way the pane faces; side panes face sideways, the most forward of the rest is the windscreen.
  function panes(m) {
    if (m._panes) return m._panes;
    const out = [], p = m.glass.p;
    for (let i = 0; i + 108 <= p.length; i += 108) {
      const v = k => [p[i + k * 3], p[i + k * 3 + 1], p[i + k * 3 + 2]], o = v(24);
      const ax = [sub(v(25), o), sub(v(29), o), sub(v(30), o)].sort((a, b) => len(a) - len(b));
      const c = [0, 1, 2].map(j => o[j] + (ax[0][j] + ax[1][j] + ax[2][j]) / 2), n = nrm(ax[0]), side = Math.abs(n[0]) > 0.7;
      // A runs across (sideways on the windscreen, front to back on a side window), B runs up the glass
      let [A, B] = side ? (Math.abs(ax[1][2]) > Math.abs(ax[2][2]) ? [ax[1], ax[2]] : [ax[2], ax[1]]) : (Math.abs(ax[1][0]) > Math.abs(ax[2][0]) ? [ax[1], ax[2]] : [ax[2], ax[1]]);
      A = A.map(x => x / 2); B = B.map(x => x / 2);
      if ((side ? A[2] : A[0]) < 0) A = A.map(x => -x); if (B[1] < 0) B = B.map(x => -x);
      out.push({ c, A, B, a: len(A), b: len(B), Ah: nrm(A), Bh: nrm(B), N: side ? (c[0] > 0 ? [1, 0, 0] : [-1, 0, 0]) : (n[2] < 0 ? n.map(x => -x) : n), kind: side ? 's' : 'b' });
    }
    let fr = null; for (const q of out) if (q.kind !== 's' && (!fr || q.c[2] > fr.c[2])) fr = q;
    if (fr && fr.c[2] > 0) fr.kind = 'f';
    for (const q of out) if (q.kind === 'b') q.N = q.N.map(x => -x);      // the back glass faces backward
    m._panes = out; m._front = fr && fr.kind === 'f' ? fr : null;
    if (m._front) { const q = m._front; q.L = Math.min(q.b * 2 * 0.92, q.a * 0.75); }
    return out;
  }

  // a wiper arm along +z (the arm's length is stretched to fit each windscreen), its blade under it against the glass
  const ARM = new G.Parts(); ARM.seg(0, 0.016, 0, 0, 0.016, 1, 0.008, 0.005, [24, 24, 24]); ARM.seg(0, 0.006, 0.16, 0, 0.006, 1, 0.006, 0.007, [12, 12, 12]);
  const HUB = new G.Parts(); HUB.box(0, 0.012, 0, 0.018, 0.012, 0.018, [30, 30, 30]);
  const DROP = new G.Parts(); DROP.box(0, 0, 0, 0.5, 0.5, 0.5, [112, 122, 134], 210);     // always lit (alpha over 0.75): water catches the sky, it is not shaded by the roof

  const rainAt = mine => { const wx = F.weather; return wx ? Math.max(0, (wx.rain || 0) - (mine ? wx.shelter || 0 : 0)) : 0; };
  const ease = a => 0.5 - 0.5 * Math.cos(Math.PI * a);
  // the wipers sweep up and back, rest a moment in light rain, and finish their sweep and park when it stops
  function sweep(V, mine, dt) {
    const rain = rainAt(mine), on = rain > 0.03 && V.hp > 0 && V.occ && V.occ[0] !== -1 && V.occ[0] !== undefined && (V.fuel === undefined || V.fuel > 0);
    if (V.wpA === undefined) { V.wpA = 0; V.wpD = 1; V.wpW = Math.random() * 0.8; }
    V.wpPrev = T0 + (T1 - T0) * ease(V.wpA);
    if (V.wpW > 0) V.wpW -= dt;
    else if (on || V.wpA > 0) {
      V.wpA += V.wpD * (1.2 + rain * 1.3) * dt;
      if (V.wpA >= 1) { V.wpA = 1; V.wpD = -1; } else if (V.wpA <= 0) { V.wpA = 0; V.wpD = 1; V.wpW = on && rain < 0.6 ? 3.2 - rain * 5 : 0; }
    }
    V.wpTh = T0 + (T1 - T0) * ease(V.wpA);
  }

  // drops on the glass of the vehicle you are in
  let dropsOf = -1; const drops = [];
  function rainGlass(V, m, dt) {
    const P = panes(m), fr = m._front, rain = rainAt(true), sp = Math.abs(V.v || 0);
    if (dropsOf !== V.id) { drops.length = 0; dropsOf = V.id; }
    if (V.glassOff || V.hp <= 0) { drops.length = 0; return; }
    // new drops, more on the windscreen and more the faster you go
    let tot = 0; const wt = P.map(q => { const w = q.a * q.b * (q.kind === 'f' ? 2.2 + sp * 0.12 : 1); tot += w; return w; });
    const n = rain * (60 + sp * 5) * dt;
    for (let i = 0, m = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); i < m && drops.length < 480; i++) {
      let k = Math.random() * tot, j = 0; while (j < P.length - 1 && k > wt[j]) { k -= wt[j]; j++; }
      drops.push({ q: P[j], s: Math.random() * 2 - 1, t: Math.random() * 2 - 1, r: 0.005 + Math.random() * Math.random() * 0.009, age: 0 });
    }
    const swept = fr && (V.wpTh !== V.wpPrev), lo = Math.min(V.wpTh, V.wpPrev) - 0.05, hi = Math.max(V.wpTh, V.wpPrev) + 0.05;
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i], q = d.q; d.age += dt;
      const slide = 0.006 + d.r * 2.5;                     // big drops run down faster
      if (q.kind === 'f') d.t += (sp > 14 ? (sp - 14) * 0.012 : -slide) * dt / q.b;   // fast enough and the wind pushes them up the glass
      else if (q.kind === 's') { d.s -= (sp * 0.03 + 0.004) * dt / q.a; d.t -= slide * 0.6 * dt / q.b; }
      else d.t -= slide * dt / q.b;
      let gone = Math.abs(d.s) > 1 || Math.abs(d.t) > 1 || d.age > 16;
      if (!gone && swept && q === fr) for (const k of PIV) {
        const x = d.s * q.a - k * q.a, y = d.t * q.b + q.b, rr = Math.hypot(x, y), ang = Math.atan2(y, x);
        if (rr < q.L + 0.01 && rr > 0.05 && ang > lo && ang < hi) { gone = true; break; }
      }
      if (gone) drops.splice(i, 1);
    }
  }

  P0.write = function (cam, range) {
    const mb = write0.call(this, cam, range), now = performance.now() / 1000, me = F.me;
    const mine = me && me.veh >= 0 && !me.out ? this.list[me.veh] : null;
    if (!mine || !mine.def.model.glass || mine.def.boat) { drops.length = 0; dropsOf = -1; }
    for (const V of this.list) {
      const d = V.def, m = d.model; if (!m.glass || d.boat || V.hp <= 0 || V.burnt) continue;
      const dist = Math.hypot(V.x - cam.x, V.z - cam.z); if (dist > Math.min(range, 90)) continue;
      panes(m); const fr = m._front; if (!fr) continue;
      const dt = Math.min(0.1, V.wpT ? now - V.wpT : 0); V.wpT = now;
      sweep(V, V === mine, dt);
      if (V === mine) rainGlass(V, m, dt);
      this.basis(V); const r = V.r, u = V.u, f = V.f, sp = V.sy || 0, bx = V.x + u[0] * sp, by = V.y + u[1] * sp, bz = V.z + u[2] * sp;
      const W = v => [r[0] * v[0] + u[0] * v[1] + f[0] * v[2], r[1] * v[0] + u[1] * v[1] + f[1] * v[2], r[2] * v[0] + u[2] * v[1] + f[2] * v[2]];
      const at = p => { const w = W(p); return [bx + w[0], by + w[1], bz + w[2]]; };
      // the two wipers, side by side, both sweeping the same way
      const c = Math.cos(V.wpTh), s = Math.sin(V.wpTh), dir = [0, 1, 2].map(j => fr.Ah[j] * c + fr.Bh[j] * s);
      const fW = W(dir.map(x => x * fr.L)), uW = W(fr.N), rW = W(cross(fr.N, dir));
      for (const k of PIV) {
        const o = at([0, 1, 2].map(j => fr.c[j] + fr.A[j] * k - fr.B[j] * 0.98 + fr.N[j] * 0.006));
        ARM.emit(mb, o[0], o[1], o[2], rW, uW, fW); HUB.emit(mb, o[0], o[1], o[2], rW, uW, W(dir));
      }
      // the drops, sitting just outside the glass; on the side windows they draw out into streaks as you speed up
      if (V === mine && drops.length) {
        const sv = Math.abs(V.v || 0), st = Math.min(4, 1 + sv * 0.12);
        for (const dd of drops) {
          const q = dd.q, p = at([0, 1, 2].map(j => q.c[j] + q.A[j] * dd.s + q.B[j] * dd.t + q.N[j] * 0.008)), z = dd.r * 2;
          const along = q.kind === 's' ? st : 1, down = q.kind === 's' ? 1 : 1 + Math.min(1.5, dd.r * 60) * 0.3;
          DROP.emit(mb, p[0], p[1], p[2], W(q.Ah.map(x => x * z * along)), W(q.N.map(x => x * 0.003)), W(q.Bh.map(x => x * z * down)));
        }
      }
    }
    return mb;
  };
  F.wipers = { panes, drops };
})();
