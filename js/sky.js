'use strict';
// Greyline - time of day: sun and moon position, sky colours and light for the renderer.
(function (G) {
  // Keyed on sun height (-1 = midnight, 0 = horizon, 1 = overhead):
  // [height, zenith, horizon, light, ambient sky, ambient ground, sun glow]
  const K = [
    [-0.30, [0.030, 0.042, 0.085], [0.060, 0.075, 0.110], [0.17, 0.21, 0.31], [0.095, 0.115, 0.170], [0.040, 0.046, 0.066], [0.00, 0.00, 0.00]],
    [-0.10, [0.100, 0.120, 0.220], [0.300, 0.240, 0.280], [0.10, 0.11, 0.16], [0.150, 0.160, 0.220], [0.075, 0.070, 0.085], [0.35, 0.16, 0.10]],
    [0.00, [0.220, 0.280, 0.440], [0.740, 0.500, 0.360], [0.55, 0.30, 0.16], [0.260, 0.270, 0.330], [0.140, 0.120, 0.110], [0.90, 0.45, 0.20]],
    [0.12, [0.300, 0.400, 0.560], [0.800, 0.660, 0.500], [0.95, 0.66, 0.40], [0.360, 0.380, 0.440], [0.200, 0.180, 0.150], [0.80, 0.50, 0.25]],
    [0.35, [0.340, 0.460, 0.620], [0.700, 0.730, 0.720], [0.95, 0.88, 0.75], [0.500, 0.530, 0.580], [0.360, 0.340, 0.300], [0.35, 0.30, 0.20]],
    [1.00, [0.330, 0.460, 0.640], [0.680, 0.730, 0.750], [0.95, 0.92, 0.83], [0.520, 0.550, 0.600], [0.380, 0.360, 0.320], [0.25, 0.24, 0.20]]
  ];
  const l3 = (a, b, t, o) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; };

  G.makeEnv = function () {
    return { sunDir: [1, 0, 0], moonDir: [-1, 0, 0], lightDir: [0, 1, 0], zenith: [0, 0, 0], fog: [0, 0, 0], light: [0, 0, 0],
      ambSky: [0, 0, 0], ambGround: [0, 0, 0], glow: [0, 0, 0], sunDisc: [1, 0.95, 0.8], cloud: [1, 1, 1], stars: 0, sunVis: 1, cover: 0.5, sunH: 0 };
  };

  // hours: 0..24. haze: biome tint multiplied into the horizon colour.
  G.computeEnv = function (hours, haze, env) {
    const a = (hours - 6) / 12 * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
    const s = env.sunDir; s[0] = ca; s[1] = 0.906 * sa; s[2] = 0.42 * sa;
    const m = env.moonDir, ml = Math.hypot(ca, 0.906 * sa, 0.35 - 0.42 * sa);
    m[0] = -ca / ml; m[1] = -0.906 * sa / ml; m[2] = (0.35 - 0.42 * sa) / ml;
    const h = env.sunH = s[1];
    let i = 0; while (i < K.length - 2 && h > K[i + 1][0]) i++;
    const A = K[i], B = K[i + 1], t = G.clamp((h - A[0]) / (B[0] - A[0]), 0, 1);
    l3(A[1], B[1], t, env.zenith); l3(A[2], B[2], t, env.fog); l3(A[3], B[3], t, env.light);
    l3(A[4], B[4], t, env.ambSky); l3(A[5], B[5], t, env.ambGround); l3(A[6], B[6], t, env.glow);
    env.fog[0] *= haze[0]; env.fog[1] *= haze[1]; env.fog[2] *= haze[2];
    const L = env.lightDir;
    if (h > -0.1) { const y = Math.max(s[1], 0.06), l = Math.hypot(s[0], y, s[2]); L[0] = s[0] / l; L[1] = y / l; L[2] = s[2] / l; }
    else { const y = Math.max(m[1], 0.15), l = Math.hypot(m[0], y, m[2]); L[0] = m[0] / l; L[1] = y / l; L[2] = m[2] / l; }
    env.stars = 1 - G.sm(-0.22, -0.02, h);
    env.sunVis = G.sm(-0.03, 0.02, h);
    l3([1.0, 0.55, 0.30], [1.0, 0.96, 0.84], G.sm(0, 0.3, h), env.sunDisc);
    const day = G.sm(-0.12, 0.2, h);
    env.cloud[0] = 0.10 + 0.72 * day + env.glow[0] * 0.12; env.cloud[1] = 0.11 + 0.71 * day + env.glow[1] * 0.08; env.cloud[2] = 0.15 + 0.66 * day;
    // Ground shadows and cloud shadows are strong in daylight, faint under the moon and gone at dusk.
    const sun = G.sm(0.0, 0.25, h), moon = G.sm(-0.12, -0.3, h);
    env.shadow = 0.44 * sun + 0.16 * moon;
    env.cloudSh = 0.5 * sun + 0.25 * moon;
    // Moonlight goes with the moon's phase: a full moon lights the island, a new moon leaves it near black.
    // (0.13: much darker than before - a full moon is dim but readable, a new moon close to black away from any lamp)
    if (G.moonPh !== undefined) { const mk = 0.5 - 0.5 * Math.cos(G.moonPh * 6.2832), nk = 1 - G.sm(-0.12, 0.02, h), lk = 1 + (0.05 + 0.55 * mk - 1) * nk, ak = 1 + (0.1 + 0.36 * mk - 1) * nk,
        fk = 1 + (0.28 + 0.5 * mk - 1) * nk, zk = 1 + (0.35 + 0.55 * mk - 1) * nk;
      for (let i = 0; i < 3; i++) { env.light[i] *= lk; env.ambSky[i] *= ak; env.ambGround[i] *= ak; env.fog[i] *= fk; env.zenith[i] *= zk; } env.shadow *= 1 + (mk - 1) * nk; env.moonK = mk * nk; }
    return env;
  };
})(window.G);
