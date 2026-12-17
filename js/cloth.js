'use strict';
// Greyline - cloth that moves in the wind: flags, washing on the line, tent flaps and loose tarpaulins.
// Each piece is laid out by the site builder (w.cloth) and drawn fresh every frame as a small grid of quads.
(function (G) {
  const { clamp } = G;
  // kind: 'flag' (fixed along its left edge, streams downwind), 'wash' and 'flap' (hang from the top edge and swing).
  // x, y, z = the top corner at the pole or line; dx, dz = the way the cloth runs along its top edge; w, h = size.
  G.writeCloth = function (mb, w, cam, t) {
    const L = w.cloth; if (!L) return;
    const ws = G.wind.s, wx = G.wind.x, wz = G.wind.z, ext = clamp(ws / 7, 0.12, 1);
    for (const c of L) {
      const dcx = c.x - cam.x, dcz = c.z - cam.z; if (dcx * dcx + dcz * dcz > 160 * 160) continue;
      const flag = c.kind === 'flag', NU = flag ? 6 : 3, NV = flag ? 3 : 2, ph = c.ph;
      // a flag streams the way the wind blows and droops when it drops; washing and flaps swing about their own line
      let ax = c.dx, az = c.dz;
      if (flag) { const k = clamp(ws / 3, 0, 1); ax = ax * (1 - k) + wx * k; az = az * (1 - k) + wz * k; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l; }
      const nx = -az, nz = ax;
      const P = (u, v, o) => {
        let x, y, z;
        if (flag) {
          const wave = Math.sin(t * (3.5 + ws * 0.5) - u * 5.5 + v * 1.3 + ph) * 0.11 * u * (0.35 + ext);
          x = c.x + ax * u * c.w * (0.25 + 0.75 * ext) + nx * wave; z = c.z + az * u * c.w * (0.25 + 0.75 * ext) + nz * wave;
          y = c.y - v * c.h - u * c.w * (1 - ext) * 0.8;
        } else {
          const sw = Math.sin(t * (1.6 + ws * 0.25) + ph + u * 1.7) * (0.05 + 0.1 * ext) * v, push = 0.2 * ext * v * v;
          x = c.x + c.dx * u * c.w + nx * sw + wx * push; z = c.z + c.dz * u * c.w + nz * sw + wz * push; y = c.y - v * c.h + push * 0.3;
        }
        // walk into washing or a tent flap and it is pushed aside (its top edge stays on the line)
        if (!flag && v > 0) { const qx = x - cam.x, qz = z - cam.z, qd = Math.hypot(qx, qz); if (qd < 0.75 && y < cam.y + 0.25 && y > cam.y - 1.9) { const k = (0.75 - qd) / (qd || 0.05) * v * 0.9; x += qx * k; z += qz * k; y += (0.75 - qd) * v * 0.25; } }
        o[0] = x; o[1] = y; o[2] = z; return o;
      };
      const a = [0, 0, 0], b = [0, 0, 0], q = [0, 0, 0], d = [0, 0, 0];
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
        P(i / NU, j / NV, a); P((i + 1) / NU, j / NV, b); P((i + 1) / NU, (j + 1) / NV, q); P(i / NU, (j + 1) / NV, d);
        const col = c.col2 && j >= NV / 2 ? c.col2 : c.col, sh = 0.86 + 0.18 * Math.sin(t * 3 + i * 1.3 + ph);
        const r = Math.min(255, col[0] * sh), g = Math.min(255, col[1] * sh), bl = Math.min(255, col[2] * sh);
        mb.v(a[0], a[1], a[2], r, g, bl, 0); mb.v(b[0], b[1], b[2], r, g, bl, 0); mb.v(q[0], q[1], q[2], r, g, bl, 0);
        mb.v(a[0], a[1], a[2], r, g, bl, 0); mb.v(q[0], q[1], q[2], r, g, bl, 0); mb.v(d[0], d[1], d[2], r, g, bl, 0);
      }
    }
  };
})(window.G);
