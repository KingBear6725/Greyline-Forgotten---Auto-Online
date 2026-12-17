// Greyline, Forgotten: life round the falls (0.19). Mist billows up and spray flies where each fall lands in its pool,
// and the rush of water grows as you come near (the 'water' sound bed). The sheet of falling water and the foam on the
// pool are part of the water itself (chunks.js buildWater, render.js FS_WATER).
(function () {
  'use strict';
  const F = G.F;
  // called every frame with where you are; returns how loud the water should be (0 silent, up to 1.6 at the foot of a big fall)
  F.waterFx = function (dt, x, z) {
    const w = F.world; if (!w || !w.falls || !F.fx) return 0;
    let loud = 0;
    for (const f of w.falls) {
      const d = Math.hypot(f.x - x, f.z - z); if (d > 160) continue;
      const drop = f.top - f.bottom, big = Math.min(1, 0.35 + drop / 8) * (0.7 + f.w / 30);
      loud = Math.max(loud, Math.pow(1 - d / 160, 1.6) * big * 1.6);
      if (d > 110) continue;
      const dx = Math.sin(f.dir), dz = -Math.cos(f.dir), px = Math.cos(f.dir), pz = Math.sin(f.dir);
      const n = (0.8 + f.w * 0.12) * big * dt * (d < 60 ? 1 : 0.4);
      for (let i = 0, m = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); i < m; i++) {
        const ac = (Math.random() - 0.5) * f.w, al = 1.5 + Math.random() * 3.5, mist = Math.random() < 0.55;
        F.fx.puff(f.x + dx * al + px * ac, f.bottom + (mist ? 0.4 : 0.15), f.z + dz * al + pz * ac, mist ? 8 : 1, mist ? 1.4 + Math.random() * 1.6 : 1 + Math.random());
      }
    }
    return Math.min(1.6, loud);
  };
})();
