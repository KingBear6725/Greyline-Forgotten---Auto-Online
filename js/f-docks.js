// Greyline, Forgotten: floating pontoons (0.19). Past the head of every jetty on the sea a pontoon rides on the tide,
// rising and falling with it and settling on the bottom when the water goes out too far, joined to the head by a
// hinged ramp. Both are drawn each frame where the tide has them, and you can walk on both (world.floorAt).
(function () {
  'use strict';
  const F = G.F, clamp = G.clamp;
  const PL = [122, 100, 72], DK = [70, 58, 46], DRUM = [62, 66, 70], BK = [26, 26, 26];
  // the pontoon in its own frame (+z out to sea, its deck top at 0), and a ramp one metre long along +z
  const PON = new G.Parts();
  PON.box(0, -0.07, 0, 1.6, 0.07, 3.0, PL); for (let i = -5; i <= 5; i++) PON.box(0, 0.002, i * 0.55, 1.58, 0.004, 0.012, DK);
  for (const sx of [-1, 1]) { PON.box(sx * 1.1, -0.36, 0, 0.32, 0.22, 2.9, DRUM); PON.box(sx * 1.6, -0.1, 0, 0.05, 0.1, 3.0, DK); for (const z of [-1.8, 0, 1.8]) PON.box(sx * 1.68, -0.18, z, 0.07, 0.16, 0.18, BK); PON.box(sx * 1.35, 0.08, 2.6, 0.08, 0.08, 0.12, DK); }
  const RAMP = new G.Parts();
  RAMP.seg(0, 0.03, 0, 0, 0.03, 1, 0.5, 0.04, PL);
  for (const sx of [-1, 1]) { RAMP.seg(sx * 0.5, 0.6, 0, sx * 0.5, 0.6, 1, 0.025, 0.025, DK); RAMP.seg(sx * 0.5, 0.06, 0.5, sx * 0.5, 0.6, 0.5, 0.02, 0.02, DK); }

  // the pontoons of a world, worked out once: where each sits and how high the seabed under it comes
  function pons(w) {
    if (w._pons) return w._pons;
    w._pons = (w.sites || []).filter(s => s.type === 'dock' && s.sea).map(s => {
      const L = s.len || 17, c = Math.cos(s.rot), sn = Math.sin(s.rot), p = { x: s.x, z: s.z, c, s: sn, L, zc: L + 9.5, top: (s.water || 0) + 0.75, g: -99, seed: (s.x * 7 + s.z) % 6.28 };
      for (const lx of [-1.6, 0, 1.6]) for (const lz of [L + 6.5, L + 9.5, L + 12.5]) p.g = Math.max(p.g, w.heightAt(s.x + lx * c - lz * sn, s.z + lx * sn + lz * c));
      return p;
    });
    // (0.26) the pontoons beside the ships and the rigs (places026.js): they ride higher, clear of the swell out there
    for (const s of w.sites || []) for (const f of s.floats || []) {
      const c = Math.cos(f.rot), sn = Math.sin(f.rot), p = { x: f.x, z: f.z, c, s: sn, L: 0, zc: 9.5, top: f.top, g: -99, up: 0.75, seed: (f.x * 7 + f.z) % 6.28 };
      for (const lx of [-1.6, 0, 1.6]) for (const lz of [6.5, 9.5, 12.5]) p.g = Math.max(p.g, w.heightAt(f.x + lx * c - lz * sn, f.z + lx * sn + lz * c));
      w._pons.push(p);
    }
    return w._pons;
  }
  // how high the pontoon's deck is now: on the tide, or resting on the bottom, never above the jetty
  const deckY = p => clamp(Math.max((G.tide || 0) + (p.up || 0.3), p.g + 0.45), -9, p.top);
  const at = (p, lx, lz) => [p.x + lx * p.c - lz * p.s, p.z + lx * p.s + lz * p.c];

  // walking on them: the pontoon deck, and the ramp sloping between the head and the pontoon
  G.World.prototype.pontoon = function (x, z) {
    let f = -1e9;
    for (const p of pons(this)) {
      const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz > 1600) continue;
      const lx = dx * p.c + dz * p.s, lz = -dx * p.s + dz * p.c, yp = deckY(p);
      let t = -1e9;
      if (Math.abs(lx) <= 1.6 && Math.abs(lz - p.zc) <= 3) t = yp;
      else if (Math.abs(lx) <= 0.5 && lz >= p.L + 2.4 && lz <= p.L + 6.6) t = p.top + (yp - p.top) * clamp((lz - p.L - 2.5) / 4, 0, 1) + 0.07;
      if (t > f) f = t;
    }
    return f;
  };
  const floor0 = G.World.prototype.floorAt;
  G.World.prototype.floorAt = function (x, z, y) { const f = floor0.call(this, x, z, y), t = this.pontoon(x, z); return t > f && y >= t - 0.6 ? t : f; };

  // (0.19.1) a boat bumps against a pontoon instead of passing through it (the same push out as for walls, vehicles-drive.js)
  const push0 = G.Vehicles.prototype._push;
  G.Vehicles.prototype._push = function (x, z, r, y, h) {
    const out = push0.call(this, x, z, r, y, h), w = this.w; if (!w) return out;
    for (const p of pons(w)) {
      const yp = deckY(p); if (y >= yp - 0.05 || y + h <= yp - 0.55) continue;
      const ax = out.x - p.x, az = out.z - p.z, lx = ax * p.c + az * p.s, lz = -ax * p.s + az * p.c - p.zc;
      const qx = Math.max(-1.6, Math.min(1.6, lx)), qz = Math.max(-3, Math.min(3, lz)), ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez;
      if (d2 >= r * r) continue;
      let px, pz; if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; px = ex * k; pz = ez * k; } else if (1.6 - Math.abs(lx) < 3 - Math.abs(lz)) { px = Math.sign(lx || 1) * (1.6 - Math.abs(lx) + r); pz = 0; } else { px = 0; pz = Math.sign(lz || 1) * (3 - Math.abs(lz) + r); }
      out.x += px * p.c - pz * p.s; out.z += px * p.s + pz * p.c; out.hit = true;
    }
    return out;
  };
  const P0 = G.Vehicles.prototype, write0 = P0.write;
  P0.write = function (cam, range) {
    const mb = write0.call(this, cam, range), w = F.world; if (!w) return mb;
    const now = performance.now() / 1000;
    for (const p of pons(w)) {
      if (Math.hypot(p.x - cam.x, p.z - cam.z) > Math.min(range, 300)) continue;
      const yp = deckY(p) + (deckY(p) > p.g + 0.46 ? Math.sin(now * 1.3 + p.seed) * 0.025 : 0), R = [p.c, 0, p.s], Fw = [-p.s, 0, p.c];
      const o = at(p, 0, p.zc); PON.emit(mb, o[0], yp, o[1], R, [0, 1, 0], Fw);
      const a = at(p, 0, p.L + 2.5), b = at(p, 0, p.L + 6.5); RAMP.emit(mb, a[0], p.top, a[1], R, [0, 1, 0], [b[0] - a[0], yp - p.top, b[1] - a[1]]);
    }
    return mb;
  };
  F.docks = { pons, deckY };
})();
