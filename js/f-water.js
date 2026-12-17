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
    return Math.min(1.6, Math.max(loud, rapids(w, x, z, dt)));
  };
  // (0.19.1) the rush of a fast stretch of river: the steepest water within 40 m, looked at twice a second
  let rT = 0, rL = 0;
  function rapids(w, x, z, dt) {
    if ((rT -= dt) > 0) return rL; rT = 0.5; rL = 0;
    const V = G.V, W = w.W, cx = Math.round(x / 4), cz = Math.round(z / 4);
    for (let oz = -10; oz <= 10; oz += 2) for (let ox = -10; ox <= 10; ox += 2) {
      const vx = cx + ox, vz = cz + oz; if (vx < 0 || vz < 0 || vx >= V - 1 || vz >= V - 1) continue;
      const k = vz * V + vx, a = W[k]; if (a < -1000 || a === 0) continue;                    // (dry, or the sea)
      const b = W[k + 1], c = W[k + V], g = Math.max(b > -1000 ? Math.abs(a - b) : 0, c > -1000 ? Math.abs(a - c) : 0) / 4;
      if (g > 1) continue;                                                                    // (a waterfall: heard on its own)
      const d = Math.hypot(ox, oz) * 4; if (d < 40) rL = Math.max(rL, G.sm(0.004, 0.04, g) * Math.pow(1 - d / 40, 1.2) * 0.9);
    }
    return rL;
  }
})();
