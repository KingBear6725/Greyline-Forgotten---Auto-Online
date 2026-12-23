'use strict';
// Greyline, Forgotten - 0.13.2: how the vehicles look as they are used.
// Wear that builds up and shows: road mud low down on the body and the tires (rain and deep water wash it off), rust
// patches that spread with use, knocks and bullet hits (left out here for years, most start a little rusty), bullet
// holes where the rounds went in, and lamps that stay dark once broken. From the seat: a fuel gauge by the
// speedometer and a dash that glows at night. On the water: red and green running lights and a white one at the stern.
// The wear is kept with the island and passed round by the host (f-world.js, f-save.js); car parts clean the rust back.
(function (G) {
  const F = G.F, N = G.Net, { clamp } = G, auth = () => N.mode !== 'guest';
  const MUD = [92, 78, 58], RUST = [124, 72, 40], RUST2 = [96, 58, 36], HOLE = [22, 20, 18], DEAD = [44, 42, 40];
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  // ---------------------------------------------------------------- the worn bodies
  // body.worn[g * 3 + r]: g = how muddy (0 clean, 1 splashed, 2 caked), r = how rusty (0 sound, 1 patches, 2 rotten).
  function wornSet(d) {
    const b = d.model.body, p = b.p, n = b.n; let mx = 0.01, mz = 0.01;
    for (let i = 0; i < n; i++) { mx = Math.max(mx, Math.abs(p[i * 3])); mz = Math.max(mz, Math.abs(p[i * 3 + 2])); }
    const W = d.model.wheels || [], wr = W.length ? W[0][1] : 0.3, hm = d.boat ? 0 : wr * 2 + 0.3;
    // a face is on the outside if it is near the edge of the vehicle or underneath (the seats and the dash stay clean)
    const outer = (x, y, z) => Math.abs(x) > mx * 0.78 || Math.abs(z) > mz * 0.84 || y < wr * 0.9;
    const out = [b];
    for (let g = 0; g < 3; g++) for (let r = 0; r < 3; r++) {
      if (!g && !r) continue;
      const P = new G.Parts(); P.p = p; P.n = n; const c = b.c.slice();
      for (let f = 0; f * 6 < n; f++) {
        const i0 = f * 6; let cx = 0, cy = 0, cz = 0; for (let k = 0; k < 6; k++) { cx += p[(i0 + k) * 3]; cy += p[(i0 + k) * 3 + 1]; cz += p[(i0 + k) * 3 + 2]; } cx /= 6; cy /= 6; cz /= 6;
        if (c[i0 * 4 + 3] > 0 || !outer(cx, cy, cz)) continue;                     // (lamps and the inside are left alone)
        // how big the face is: a whole panel only rusts in part, a small piece goes all at once
        const ax = p[(i0 + 1) * 3] - p[i0 * 3], ay = p[(i0 + 1) * 3 + 1] - p[i0 * 3 + 1], az = p[(i0 + 1) * 3 + 2] - p[i0 * 3 + 2], bx = p[(i0 + 2) * 3] - p[i0 * 3], by = p[(i0 + 2) * 3 + 1] - p[i0 * 3 + 1], bz = p[(i0 + 2) * 3 + 2] - p[i0 * 3 + 2];
        const area = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx), big = area > 0.12;
        const h = hash(f, d.id.length * 31 + d.id.charCodeAt(0)), rk = r ? (h < (r === 1 ? 0.18 : 0.4) ? (big ? 0.42 : 0.85) : r === 2 ? 0.15 : 0) : 0, RC = h < 0.06 ? RUST2 : RUST;
        for (let k = 0; k < 6; k++) {
          const i = i0 + k, y = p[i * 3 + 1], mk = g && hm ? clamp((hm - y) / hm * 1.6, 0, 1) * (g === 1 ? 0.55 : 0.88) : 0;
          for (let ch = 0; ch < 3; ch++) { let v = c[i * 4 + ch]; if (rk) v += (RC[ch] - v) * rk; if (r === 2) v *= 0.92; if (mk) v += (MUD[ch] - v) * mk; c[i * 4 + ch] = v; }
        }
      }
      P.c = c; out[g * 3 + r] = P;
    }
    d.model.worn = out;
    // and the tires carry the mud too
    if (d.model.wheel && !d.boat) d.model.wheelMud = d.model.wheel.tint([0.55, 0.52, 0.48], [44, 37, 26]);
  }

  // ---------------------------------------------------------------- what is added to the models
  function dial(P, x, y, z, rad) {
    P.box(x, y, z, rad, rad * 0.72, 0.006, [26, 28, 28]); P.box(x, y, z, rad * 0.72, rad, 0.006, [26, 28, 28]);
    for (let i = 0; i < 5; i++) { const a = -1.4 + i * 0.7; P.box(x + Math.sin(a) * rad * 0.78, y + Math.cos(a) * rad * 0.78, z - 0.007, rad * 0.09, rad * 0.09, 0.001, i === 0 ? [176, 40, 34] : [214, 212, 204], 60); }
  }
  function needle(rad) { const P = new G.Parts(); P.box(0, rad * 0.4, -0.009, rad * 0.08, rad * 0.42, 0.001, [236, 200, 80], 200); P.box(0, 0, -0.0095, rad * 0.16, rad * 0.16, 0.0015, [98, 102, 106]); return P; }
  // A fuel gauge beside the speedometer on every dashboard with a steering wheel; a mirror at the top of the windshield.
  const MIRROR = { muscle: [0, 1.16, 0.1], mudder: [0, 2.17, 0.58], camper: [0, 2.28, 2.92], wagon: [0, 1.56, 0.66], car: [0, 1.3, 0.36], scout: [0, 1.62, 0.47], pickup: [0, 1.6, 0.62], truck: [0, 2.08, 2.95] };
  const DOOR = { wagon: [0.85, 1.14, 0.42, 0.4], car: [0.8, 0.84, -0.12, 0.4], pickup: [0.86, 1.04, 0.42, 0.4] };
  function extras(d) {
    const m = d.model, b = m.body;
    if (m.np && m.sw && !d.armour) {
      const q = m.np, R = 0.028, x = q[0] + (q[0] < 0 ? 0.13 : -0.13), y = q[1] - 0.012, z = q[2] + 0.004;
      dial(b, x, y, z, R); m.fuelN = needle(R); m.fnp = [x, y, z - 0.001];
    }
    const M = MIRROR[d.id]; if (M) { b.box(M[0], M[1], M[2], 0.09, 0.028, 0.01, [26, 28, 28]); b.box(M[0], M[1], M[2] - 0.011, 0.08, 0.02, 0.001, [150, 166, 172], 40); b.box(M[0], M[1] + 0.05, M[2] + 0.01, 0.008, 0.03, 0.008, [26, 28, 28]); }
    const D = DOOR[d.id]; if (D) for (const sx of [-1, 1]) {
      // door trim inside: a panel, an arm rest, the handle and the window winder
      b.box(sx * D[0], D[1], D[2], 0.012, 0.07, D[3], [74, 64, 54]); b.box(sx * (D[0] - 0.035), D[1] + 0.02, D[2] - 0.05, 0.03, 0.018, D[3] * 0.5, [60, 52, 44]);
      b.box(sx * (D[0] - 0.02), D[1] + 0.05, D[2] + D[3] * 0.7, 0.008, 0.012, 0.03, [150, 156, 160]); b.box(sx * (D[0] - 0.02), D[1] - 0.03, D[2] + D[3] * 0.35, 0.01, 0.025, 0.006, [150, 156, 160]);
    }
    // where the running lights go on a boat: port (red, left), starboard (green, right), and a white one astern
    if (d.boat) { const y = d.hgt * 0.5 + 0.06, zb = d.len * 0.3; m.nav = [[-d.wid * 0.36, y, zb, 255, 40, 30], [d.wid * 0.36, y, zb, 40, 255, 90], [0, d.hgt + 0.35, -d.len * 0.46, 255, 250, 235]]; }
  }
  // (0.24: also done, once, to every painted model vehicles-own.js makes)
  F.vehFinish = function (d) { extras(d); d.model.burnt = d.model.body.tint([0.22, 0.2, 0.19], [18, 13, 9], false); wornSet(d); };
  for (const d of G.VEHICLES) F.vehFinish(d);
  const hole = (() => { const P = new G.Parts(); P.box(0, 0, 0, 0.022, 0.022, 0.022, HOLE); P.box(0, 0, 0, 0.034, 0.008, 0.034, [70, 66, 60]); return P; })();
  const lampDead = (() => { const P = new G.Parts(); P.box(0, 0, 0, 0.075, 0.045, 0.012, DEAD); P.box(0.02, 0.01, 0, 0.03, 0.004, 0.014, [90, 92, 90]); return P; })();

  // Which worn body to draw.
  const level = v => v < 0.3 ? 0 : v < 0.65 ? 1 : 2;
  const wearOf = V => level(V.grime || 0) * 3 + level(V.rust || 0);

  // ---------------------------------------------------------------- drawing
  const P0 = G.Vehicles.prototype, write0 = P0.write, lights0 = P0.lights;
  P0.write = function (cam, range) {
    for (const V of this.list) V.wear = wearOf(V);
    const mb = write0.call(this, cam, range);
    for (const V of this.list) {
      if (V.hp <= 0 || V.burnt) continue; const d = V.def, m = d.model;
      const dist = Math.hypot(V.x - cam.x, V.z - cam.z); if (dist > Math.min(range, 120)) continue;
      this.basis(V); const r = V.r, u = V.u, f = V.f, sp = V.sy || 0, bx = V.x + u[0] * sp, by = V.y + u[1] * sp, bz = V.z + u[2] * sp;
      const at = (q, e) => e.emit(mb, bx + r[0] * q[0] + u[0] * q[1] + f[0] * q[2], by + r[1] * q[0] + u[1] * q[1] + f[1] * q[2], bz + r[2] * q[0] + u[2] * q[1] + f[2] * q[2], r, u, f);
      if (V.holes && dist < 60) for (const q of V.holes) at(q, hole);
      if (V.lampOut) { const L = [].concat(m.lf || [], m.lr || []), nf = (m.lf || []).length; L.forEach((q, i) => { const bit = i < nf ? i : 2 + i - nf; if (V.lampOut & (1 << bit)) at([q[0], q[1], q[2] + (i < nf ? 0.008 : -0.008)], lampDead); }); }
      // the fuel gauge: empty at the left, full at the right
      if (m.fuelN && dist < 25) { const q = m.fnp, t = -1.4 + 2.8 * clamp((V.fuel === undefined ? 100 : V.fuel) / 100, 0, 1), c2 = Math.cos(t), s2 = Math.sin(t); m.fuelN.emit(mb, bx + r[0] * q[0] + u[0] * q[1] + f[0] * q[2], by + r[1] * q[0] + u[1] * q[1] + f[1] * q[2], bz + r[2] * q[0] + u[2] * q[1] + f[2] * q[2], [r[0] * c2 - u[0] * s2, r[1] * c2 - u[1] * s2, r[2] * c2 - u[2] * s2], [u[0] * c2 + r[0] * s2, u[1] * c2 + r[1] * s2, u[2] * c2 + r[2] * s2], f); }
    }
    return mb;
  };
  P0.lights = function (L, driven, add) {
    lights0.call(this, L, driven, add);
    const night = L.night >= 0.3; if (!night) return;
    for (const V of this.list) {
      if (V.hp <= 0 || V.burnt) continue; const m = V.def.model, live = V === driven || V.driver === 'ai' || (V.occ && V.occ[0] >= 0);
      if (!live) continue; this.basis(V); const r = V.r, u = V.u, f = V.f;
      const put = (q, R, Gc, B, a) => L.glow.v(V.x + r[0] * q[0] + u[0] * q[1] + f[0] * q[2], V.y + r[1] * q[0] + u[1] * q[1] + f[1] * q[2], V.z + r[2] * q[0] + u[2] * q[1] + f[2] * q[2], R, Gc, B, a);
      // running lights on the water
      if (m.nav) for (const q of m.nav) put(q, q[3], q[4], q[5], V === driven ? 7 : 30);
      // the dash glows a soft amber at night while the engine runs (your own only: it is small)
      if (V === driven && m.np && V.fuel > 0) { put(m.np, 255, 176, 90, 14); if (m.fnp) put(m.fnp, 255, 176, 90, 9); }
    }
  };

  // ---------------------------------------------------------------- the wear building up (the host keeps it)
  let tickT = 0;
  F.wearTick = function (dt) {
    if (!F.veh || (tickT -= dt) > 0) return; const step = 0.5 - tickT; tickT = 0.5;
    const W = F.weather, rain = W ? W.rain || 0 : 0, wet = W ? Math.max(W.wet || 0, rain) : 0;
    for (const V of F.veh.list) {
      const d = V.def; if (d.armour || V.burnt) continue;
      // left out for years: they start dirty and a little rusty (each one its own way)
      if (V.rust === undefined) V.rust = 0.08 + hash(V.id, 7) * (V.truck !== undefined ? 0.2 : 0.5);
      if (V.grime === undefined) V.grime = d.boat ? 0 : 0.1 + hash(V.id, 11) * 0.45;
      if (!auth()) continue;
      const sp = Math.abs(V.v || 0), wade = !d.boat && F.world.waterAt(V.x, V.z) - F.world.heightAt(V.x, V.z) > 0.3;
      if (!d.boat) {
        // mud thrown up off the ground (far more off the road and in the wet); rain and a ford wash it away
        V.grime = clamp((V.grime || 0) + sp * step * (V.onRoad ? 0.00004 : 0.00025) * (1 + wet * 2.5) - step * (wade ? 0.08 : 0) - step * rain * (sp < 1 ? 0.0025 : 0.001), 0, 1);
      }
      // rust: slowly with use, faster by the sea (boats)
      if (sp > 1) V.rust = Math.min(1, (V.rust || 0) + sp * step * (d.boat ? 0.000012 : 0.000006));
    }
  };
  // wheels drawn muddy: the shared write draws m.wheel, so the mud is swapped in while this vehicle's wheels are drawn
  const tyre0 = new Map();
  P0.muddy = function (V) { const m = V.def.model; if (!m.wheelMud) return; if (!tyre0.has(m)) tyre0.set(m, m.wheel); m.wheel = (V.grime || 0) > 0.45 ? m.wheelMud : tyre0.get(m); };
})(window.G);
