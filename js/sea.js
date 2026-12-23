'use strict';
// The sea's swell, surf and the wakes boats leave: the same sums the water shader draws (render.js, VS_WATER and
// FS_WATER), so a boat rides the very waves you see. Sea level is 0; lakes and reservoirs stand at their own levels and
// only ripple.
//   rough  0.1 on a still day, 1 in the heart of a storm (set from the weather each frame)
//   t      the sea's own clock in seconds (one clock for the picture and the boats)
//   q      picture setting: 0 Low (flat sea, as before), 1 Medium (swell, surf, wakes), 2 High (a fourth, shorter wave)
(function (G) {
  // The tide: the sea's level now. High water is the level the land was made for (0); low water is 1.2 m below it,
  // twice a day, which uncovers rock, sand and the causeway out to Morrow Isle. Lakes and rivers keep their own levels.
  G.tide = 0;
  G.tideAt = h => -0.6 + 0.6 * Math.cos((h - 3) / 12.42 * 2 * Math.PI);
  const S = G.Sea = { rough: 0.1, t: 0, q: 1, wakes: [], live: {}, MAXW: 64 };
  // [direction x, direction z, wavelength m, share of the height]. Speeds follow deep water: w = sqrt(g k).
  const WAVES = [[0.8, 0.6, 70, 0.5], [0.3, 0.954, 43, 0.3], [-0.6, 0.8, 27, 0.2], [0.94, -0.34, 13, 0.08]];
  S.W = WAVES.map(q => { const k = 2 * Math.PI / q[2]; return [q[0] * k, q[1] * k, Math.sqrt(9.8 * k), q[3]]; });
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // How tall the swell is over water this deep (m of depth; the sea only). Small in the bays, rolling out at sea.
  S.amp = depth => (0.05 + 0.5 * sm(0.4, 8, depth) + 0.65 * sm(8, 40, depth)) * (0.35 + 0.95 * S.rough);
  // The swell alone at (x, z), for a unit height; and its slope.
  S.swell = (x, z, out) => {
    let h = 0, gx = 0, gz = 0; const n = S.q > 1 ? 4 : 3;
    for (let i = 0; i < n; i++) { const w = S.W[i], a = w[0] * x + w[1] * z - w[2] * S.t, s = Math.sin(a), c = Math.cos(a); h += w[3] * s; gx += w[3] * w[0] * c; gz += w[3] * w[1] * c; }
    if (out) { out[0] = gx; out[1] = gz; } return h;
  };
  // A wake is the path a boat has run: points dropped behind it, each remembering when. The two arms of the V spread
  // out sideways from that path as they age, with churned foam down the middle (the same sums as the water shader).
  const AGE = 8, spread = s => 1.5 + 3.5 * s;
  S.drop = (x, z, s, id) => { const W = S.wakes; W.push({ x, z, t0: S.t, s, id }); if (W.length > S.MAXW) W.shift(); };
  // Nearest point of the wakes to (x, z): calls fn(sideways distance, age, strength) for each boat's path.
  const segs = (x, z, skip, fn) => {
    const W = S.wakes, last = {};
    for (let i = 0; i < W.length; i++) {
      const b = W[i], ai = last[b.id]; last[b.id] = i; if (ai === undefined || b.id === skip) continue;
      const a = W[ai], ab = S.t - a.t0; if (ab > AGE) continue;
      const ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1, u = ((x - a.x) * ex + (z - a.z) * ez) / L2; if (u < -0.03 || u > 1.03) continue;
      fn(Math.hypot(x - a.x - ex * u, z - a.z - ez * u), ab + (b.t0 - a.t0) * -u, b.s);
    }
  };
  S.wakeAt = (x, z, skip) => {
    let h = 0; segs(x, z, skip, (l, ag, s) => { const d = (l - ag * spread(s)) / (1 + ag * 0.3); h = Math.max(h, s * 0.2 * Math.exp(-d * d) * Math.exp(-ag * 0.35)); });
    return h;
  };
  // The water's height at (x, z) (level wl and depth there): flat, as before, on the Low setting.
  const tmp = [0, 0];
  S.at = (x, z, wl, depth, slope, skip) => {
    if (!S.q || Math.abs(wl - G.tide) > 0.05) { if (slope) { slope[0] = slope[1] = 0; } return wl; }
    const a = S.amp(depth), h = S.swell(x, z, tmp) * a;
    if (slope) { slope[0] = tmp[0] * a; slope[1] = tmp[1] * a; }
    return wl + h + S.wakeAt(x, z, skip);
  };
  // Each frame: the clock, how rough it is, and wakes from every boat under way.
  let dropT = 0;
  S.tick = function (dt, rough, boats) {
    S.t += dt; S.rough += ((rough || 0.1) - S.rough) * Math.min(1, dt * 0.3);
    while (S.wakes.length && S.t - S.wakes[0].t0 > AGE + 0.5) S.wakes.shift();
    if (!S.q) return;
    // where each boat under way is now, so its wake runs right up to the stern
    for (const V of boats) { if (!V.def.boat) continue; const v = Math.abs(V.v || 0), b = V.def.len * 0.45; if (v > 2.2 && !V.burnt && Math.abs(V.y + (V.def.sit || 0)) < 1.5) S.live[V.id] = { x: V.x - Math.sin(V.yaw) * b, z: V.z + Math.cos(V.yaw) * b, s: Math.min(1.3, v / 14) * (V.def.len > 4 ? 1 : 0.7) }; else delete S.live[V.id]; }
    if ((dropT -= dt) > 0) return; dropT = 0.25;
    for (const V of boats) { const v = Math.abs(V.v || 0); if (V.def.boat && v > 2.2 && !V.burnt && Math.abs(V.y + (V.def.sit || 0)) < 1.5) { const b = V.def.len * 0.45; S.drop(V.x - Math.sin(V.yaw) * b, V.z + Math.cos(V.yaw) * b, Math.min(1.3, v / 14) * (V.def.len > 4 ? 1 : 0.7), V.id); } }
  };
  // For the shader: the wakes near (cx, cz) as [x, z, age, strength], each boat's points in order; a negative strength
  // starts a new path (no segment from the point before it).
  S.pack = function (buf, cx, cz) {
    const by = {}; for (const p of S.wakes) { if (S.t - p.t0 > AGE + 0.5 || Math.abs(p.x - cx) > 400 || Math.abs(p.z - cz) > 400) continue; (by[p.id] = by[p.id] || []).push(p); }
    for (const id in by) { const p = S.live[id]; if (p) by[id].push({ x: p.x, z: p.z, t0: S.t, s: p.s }); }
    let n = 0; for (const id in by) { const L = by[id]; if (L.length < 2) continue; for (let i = 0; i < L.length && n < S.MAXW; i++) { const p = L[i]; buf[n * 4] = p.x; buf[n * 4 + 1] = p.z; buf[n * 4 + 2] = S.t - p.t0; buf[n * 4 + 3] = i ? p.s : -p.s; n++; } }
    return n;
  };
})(window.G);
