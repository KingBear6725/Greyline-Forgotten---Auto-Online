// Greyline, Forgotten: small life (0.19). Flocks of crows and small birds feeding on the open ground take off when you
// come near or a shot goes off; hens scratch about the villages and farms and scurry off if you walk at them; and now
// and then a fish jumps in a lake or off the shore. All of it is for looks only: each machine works out its own, from
// where its player is, so nothing is sent. How much of it there is follows the graphics setting.
(function () {
  'use strict';
  const F = G.F, TAU = Math.PI * 2;
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const fx = () => (G.settings && G.settings.fx !== undefined ? G.settings.fx : 1);
  // models face +z, standing on y = 0
  const CROW = new G.Parts(), SMALL = new G.Parts(), HEN = [new G.Parts(), new G.Parts()], FISH = new G.Parts();
  CROW.box(0, 0.09, 0, 0.055, 0.045, 0.1, [24, 24, 28]); CROW.box(0, 0.15, 0.09, 0.035, 0.035, 0.04, [20, 20, 24]); CROW.box(0, 0.145, 0.14, 0.012, 0.012, 0.03, [40, 38, 34]); CROW.box(0, 0.1, -0.14, 0.04, 0.012, 0.06, [22, 22, 26]);
  CROW.box(-0.02, 0.025, 0, 0.006, 0.025, 0.006, [40, 36, 30]); CROW.box(0.02, 0.025, 0, 0.006, 0.025, 0.006, [40, 36, 30]);
  SMALL.box(0, 0.05, 0, 0.03, 0.028, 0.05, [112, 92, 66]); SMALL.box(0, 0.085, 0.045, 0.022, 0.022, 0.022, [92, 74, 54]); SMALL.box(0, 0.06, -0.07, 0.02, 0.008, 0.03, [80, 64, 46]);
  for (const [k, M] of HEN.entries()) {
    const c = k ? [150, 96, 52] : [226, 220, 204];
    M.box(0, 0.2, 0, 0.1, 0.09, 0.14, c); M.box(0, 0.29, -0.13, 0.05, 0.08, 0.04, c); M.box(0, 0.34, 0.11, 0.045, 0.05, 0.045, c);
    M.box(0, 0.4, 0.11, 0.012, 0.02, 0.035, [196, 40, 34]); M.box(0, 0.33, 0.165, 0.012, 0.01, 0.02, [214, 160, 50]); M.box(0, 0.3, 0.14, 0.01, 0.02, 0.01, [190, 40, 34]);
    for (const sx of [-0.04, 0.04]) M.box(sx, 0.06, 0, 0.01, 0.06, 0.01, [214, 160, 50]);
  }
  // a bird in flight, wings up and wings down
  const FLY = [0, 1].map(k => [[24, 24, 28], [112, 92, 66]].map(c => { const M = new G.Parts(); M.box(0, 0, 0, 0.05, 0.04, 0.1, c); M.box(0, 0.03, 0.1, 0.03, 0.03, 0.035, c);
    for (const sx of [-1, 1]) M.seg(sx * 0.04, 0.01, 0, sx * 0.24, k ? 0.13 : -0.08, -0.02, 0.006, 0.05, c); return M; }));
  // a leaf coming down: green, yellow, or brown
  const LEAF = [[92, 116, 52], [196, 160, 58], [150, 92, 46]].map(c => { const M = new G.Parts(); M.box(0, 0, 0, 0.05, 0.004, 0.035, c); return M; });
  FISH.box(0, 0, 0, 0.035, 0.05, 0.16, [176, 184, 188]); FISH.box(0, 0, -0.19, 0.008, 0.06, 0.04, [120, 130, 136]);
  const R = [1, 0, 0], U = [0, 1, 0], Fw = [0, 0, 1];
  const basis = (yaw, s) => { s = s || 1; R[0] = Math.cos(yaw) * s; R[2] = Math.sin(yaw) * s; Fw[0] = Math.sin(yaw) * s; Fw[2] = -Math.cos(yaw) * s; U[1] = s; };     // (s: birds drawn a size larger, so a flock reads in long grass)

  const CELL = 72, gone = new Map(), L = F.life = { hens: null, fish: [], fishT: 2, fly: [], bugs: [], leaves: [] }, w3 = [0, 0, 0];
  let tNow = 0;
  // the flock in one cell of the ground, if there is one: where it sits and what it is
  const flock = (w, cx, cz) => {
    const q = hash(cx, cz); if (q > [0.12, 0.22, 0.3][fx()] || (gone.get(cx * 4096 + cz) || 0) > tNow) return null;
    const x = (cx + 0.2 + hash(cz, cx) * 0.6) * CELL, z = (cz + 0.2 + hash(cx + 7, cz) * 0.6) * CELL, h = w.surfAt(x, z);
    if (h < 1 || w.waterAt(x, z) > h - 0.3 || w.slopeAt(x, z) > 0.3 || F.blocked(x, z, h + 0.2, h + 1.2, 1.5)) return null;
    return { x, z, h, crow: q < 0.07, n: 4 + Math.floor(hash(cx * 3, cz) * 6) };
  };
  const scatter = (w, f, cx, cz) => {
    gone.set(cx * 4096 + cz, tNow + 90 + hash(cz, cx * 5) * 90);
    for (let i = 0; i < f.n && L.fly.length < 80; i++) { const a = hash(i, cx) * TAU, s = 4 + hash(cz, i) * 4; L.fly.push({ x: f.x + Math.cos(a) * 1.5, y: f.h + 0.2, z: f.z + Math.sin(a) * 1.5, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 2.5 + hash(i, cz) * 2, t: 0, ph: i * 1.3, crow: f.crow ? 0 : 1 }); }
    if (G.Audio && G.Audio.ok && G.Audio.flap) G.Audio.flap(f.x, f.h, f.z);
  };
  const scare0 = F.wildScare;
  F.wildScare = function (x, z, R0) {
    if (scare0) scare0.apply(this, arguments);
    const w = F.world; if (!w) return; const r = Math.min(R0 || 60, 200), c0 = Math.floor((x - r) / CELL), c1 = Math.floor((x + r) / CELL), d0 = Math.floor((z - r) / CELL), d1 = Math.floor((z + r) / CELL);
    for (let cx = c0; cx <= c1; cx++) for (let cz = d0; cz <= d1; cz++) { const f = flock(w, cx, cz); if (f && Math.hypot(f.x - x, f.z - z) < r) scatter(w, f, cx, cz); }
    if (L.hens) for (const h of L.hens) if (Math.hypot(h.x - x, h.z - z) < r) { h.run = 4; h.ra = Math.atan2(h.x - x, -(h.z - z)); }
  };

  // the hens: a few round the standing places of every village and farm, worked out once per world
  const hens = w => {
    if (L.hensW === w) return L.hens; L.hensW = w; L.hens = [];
    for (const v of (w.spots && w.spots.villages) || []) (v.stand || []).forEach((p, i) => {
      if (hash(i, Math.round(v.x)) > [0.3, 0.55, 0.7][fx()]) return;
      for (let k = 0, n = 2 + Math.floor(hash(Math.round(v.z), i) * 3); k < n; k++) {
        const a = hash(i * 7 + k, 3) * TAU, d = 2 + hash(k, i * 3) * 3, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, y = w.floorAt(x, z, w.surfAt(x, z) + 0.5);
        if (Math.abs(y - w.surfAt(x, z)) > 0.3 || F.blocked(x, z, y + 0.1, y + 0.5, 0.25)) continue;
        L.hens.push({ hx: x, hz: z, x, z, y, yaw: a, ph: hash(k, i) * 9, brown: hash(i, k) < 0.4 ? 1 : 0, run: 0, ra: 0, walk: 0 });
      }
    });
    return L.hens;
  };

  // the fireflies are drawn as points of light, with the sparks and fires (weapons.js Effects.write)
  const glowBugs = Lb => { for (const b of L.bugs) { const k = 0.25 + 0.75 * Math.max(0, Math.sin(tNow * 1.6 + b.ph * 3)); Lb.glow.v(b.x, b.y, b.z, 190 * k, 255 * k, 80 * k, 14); } };
  F.lifeTick = function (dt) {
    const w = F.world, me = F.me; if (!w || !me || F.state !== 'play') return; tNow += dt;
    if (F.fx && !F.fx._life) { const fw0 = F.fx.write; F.fx._life = 1; F.fx.write = function (Lb, b) { const r = fw0.call(this, Lb, b); glowBugs(Lb); return r; }; }
    const fast = me.veh >= 0 || Math.hypot(F.ctl.vx || 0, F.ctl.vz || 0) > 4, near = fast ? 26 : 13;
    // a flock you come too near takes off
    const c0 = Math.floor((me.x - near) / CELL), c1 = Math.floor((me.x + near) / CELL), d0 = Math.floor((me.z - near) / CELL), d1 = Math.floor((me.z + near) / CELL);
    for (let cx = c0; cx <= c1; cx++) for (let cz = d0; cz <= d1; cz++) { const f = flock(w, cx, cz); if (f && Math.hypot(f.x - me.x, f.z - me.z) < near) scatter(w, f, cx, cz); }
    // hens peck about their spot, and run from you
    for (const h of hens(w)) {
      const dx = h.x - me.x, dz = h.z - me.z, d = Math.hypot(dx, dz); if (d > 120) continue;
      if (d < (fast ? 9 : 3.2)) { h.run = 1.6; h.ra = Math.atan2(dx, -dz); }
      let sp = 0;
      if (h.run > 0) { h.run -= dt; sp = 3.2; h.yaw = h.ra + Math.sin(tNow * 9 + h.ph) * 0.4; }
      else { h.walk -= dt; if (h.walk < -2) { h.walk = 0.6 + Math.random(); h.yaw = Math.hypot(h.x - h.hx, h.z - h.hz) > 3 ? Math.atan2(h.hx - h.x, -(h.hz - h.z)) : h.yaw + (Math.random() - 0.5) * 2.4; } if (h.walk > 0) sp = 0.45; }
      if (sp) { const nx = h.x + Math.sin(h.yaw) * sp * dt, nz = h.z - Math.cos(h.yaw) * sp * dt, ny = w.floorAt(nx, nz, h.y + 0.4);
        if (Math.abs(ny - h.y) < 0.35 && !F.blocked(nx, nz, ny + 0.1, ny + 0.45, 0.2) && w.waterAt(nx, nz) < ny) { h.x = nx; h.z = nz; h.y = ny; } else { h.yaw += 2; h.walk = 0.4; } }
    }
    // now and then a fish jumps somewhere in the water in front of you
    if (fx() > 0 && (L.fishT -= dt) < 0) {
      L.fishT = (fx() > 1 ? 1.6 : 3) + Math.random() * 4;
      const a = (F.ctl ? F.ctl.yaw : 0) + (Math.random() - 0.5) * 1.6, d = 10 + Math.random() * 55, x = me.x + Math.sin(a) * d, z = me.z - Math.cos(a) * d, wl = w.waterAt(x, z);
      if (wl - w.heightAt(x, z) > 1.4 && !(w.falls || []).some(f => Math.hypot(f.x - x, f.z - z) < 30))
        L.fish.push({ x, z, y: G.Sea && wl <= 0.05 && wl >= -2 ? (G.tide || 0) : wl, yaw: Math.random() * TAU, t: 0, up: 0.5 + Math.random() * 0.7, len: 1 + Math.random() * 1.2 });
    }
    // (0.19) fireflies low over the grass on a dry night, and leaves drifting down in the woods
    const env = F.R && F.R.env, night = env ? 1 - Math.min(1, Math.max(0, (env.sunH + 0.05) / 0.19)) : 0, wx = F.weather, dry = !wx || (wx.rain < 0.1 && wx.snow < 0.1);
    w.weightsAt(me.x, me.z, w3); const iF = w.chain.indexOf('forest'), wood = iF >= 0 ? w3[iF] : 0, gh = w.surfAt(me.x, me.z), n = fx();
    const wantB = night > 0.6 && dry && me.y - gh < 30 ? [10, 26, 44][n] * (0.4 + wood * 0.8) : 0, wantL = dry || !wx ? [4, 12, 22][n] * Math.max(0, wood - 0.25) : 0;
    // (a set number of tries: out at sea there is no dry land in reach, and looking until one was found froze the game)
    for (let i = 0; i < 40 && L.bugs.length < wantB; i++) { const a = Math.random() * TAU, d = 3 + Math.random() * 22, x = me.x + Math.cos(a) * d, z = me.z + Math.sin(a) * d, h = w.surfAt(x, z);
      if (w.waterAt(x, z) > h) continue; L.bugs.push({ x, z, y: h + 0.4 + Math.random() * 1.6, h, ph: Math.random() * 9, sp: 0.4 + Math.random() * 0.5, yaw: a }); }
    for (let i = L.bugs.length - 1; i >= 0; i--) { const b = L.bugs[i]; b.yaw += (Math.random() - 0.5) * dt * 3; b.x += Math.sin(b.yaw) * b.sp * dt; b.z -= Math.cos(b.yaw) * b.sp * dt; b.y += Math.sin(tNow * 0.9 + b.ph) * dt * 0.25;
      if (L.bugs.length > wantB || Math.hypot(b.x - me.x, b.z - me.z) > 30) L.bugs.splice(i, 1); }
    while (L.leaves.length < wantL) { const a = Math.random() * TAU, d = 2 + Math.random() * 16, x = me.x + Math.cos(a) * d, z = me.z + Math.sin(a) * d, h = w.surfAt(x, z);
      L.leaves.push({ x, z, y: h + 4 + Math.random() * 6, h, ph: Math.random() * 9, k: Math.random() < 0.6 ? 0 : Math.random() < 0.6 ? 1 : 2 }); }
    for (let i = L.leaves.length - 1; i >= 0; i--) { const l = L.leaves[i], ws = G.wind ? G.wind.s : 1;
      l.y -= dt * (0.55 + 0.3 * Math.sin(tNow * 2 + l.ph)); l.x += ((G.wind ? G.wind.x : 0) * ws * 0.35 + Math.sin(tNow * 1.7 + l.ph) * 0.5) * dt; l.z += ((G.wind ? G.wind.z : 0) * ws * 0.35 + Math.cos(tNow * 1.3 + l.ph) * 0.5) * dt;
      if (l.y < l.h || L.leaves.length > wantL + 4 || Math.hypot(l.x - me.x, l.z - me.z) > 24) L.leaves.splice(i, 1); }
    for (let i = L.fly.length - 1; i >= 0; i--) { const b = L.fly[i]; b.t += dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt; b.vy = Math.max(0.6, b.vy - dt * 0.8); if (b.t > 9) L.fly.splice(i, 1); }
    for (let i = L.fish.length - 1; i >= 0; i--) {
      const f = L.fish[i], t0 = f.t; f.t += dt / 0.75;
      if (F.fx && t0 === 0) for (let k = 0; k < 3; k++) F.fx.puff(f.x, f.y + 0.05, f.z, 1, 0.6);
      if (F.fx && t0 < 1 && f.t >= 1) for (let k = 0; k < 4; k++) F.fx.puff(f.x + Math.sin(f.yaw) * f.len, f.y + 0.05, f.z - Math.cos(f.yaw) * f.len, 1, 0.7);
      if (f.t > 1.05) L.fish.splice(i, 1);
    }
  };

  const write0 = F.writeWild;
  F.writeWild = function (mb, cam) {
    write0.call(this, mb, cam);
    const w = F.world; if (!w || F.state !== 'play') return;
    const far = [70, 110, 150][fx()], c0 = Math.floor((cam.x - far) / CELL), c1 = Math.floor((cam.x + far) / CELL), d0 = Math.floor((cam.z - far) / CELL), d1 = Math.floor((cam.z + far) / CELL);
    for (let cx = c0; cx <= c1; cx++) for (let cz = d0; cz <= d1; cz++) {
      const f = flock(w, cx, cz); if (!f || Math.hypot(f.x - cam.x, f.z - cam.z) > far) continue;
      for (let i = 0; i < f.n; i++) {
        const a = hash(i, cz) * TAU, r = hash(cx, i) * 3.5, x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r, ph = tNow * 1.3 + i * 1.7, peck = Math.max(0, Math.sin(ph * 2.1)) > 0.8 ? -0.03 : 0;
        basis(a + Math.sin(ph * 0.4) * 1.2, 1.5); (f.crow ? CROW : SMALL).emit(mb, x, w.surfAt(x, z) + peck, z, R, U, Fw);
      }
    }
    for (const h of L.hens || []) {
      if (Math.abs(h.x - cam.x) > 90 || Math.abs(h.z - cam.z) > 90) continue;
      const bob = h.run > 0 ? Math.abs(Math.sin(tNow * 18 + h.ph)) * 0.04 : 0, pk = !h.run && h.walk <= 0 && Math.sin(tNow * 3 + h.ph) > 0.6;
      basis(h.yaw); HEN[h.brown].emit(mb, h.x, h.y + bob - (pk ? 0.05 : 0), h.z, R, U, Fw);
    }
    for (const l of L.leaves) { basis(tNow * 2 + l.ph); const tl = Math.sin(tNow * 3 + l.ph) * 0.8, Ul = [Math.sin(tl) * R[0], Math.cos(tl), Math.sin(tl) * R[2]]; LEAF[l.k].emit(mb, l.x, l.y, l.z, R, Ul, Fw); }
    for (const b of L.fly) { basis(Math.atan2(b.vx, -b.vz), 1.5); FLY[Math.sin(tNow * 16 + b.ph) > 0 ? 1 : 0][b.crow].emit(mb, b.x, b.y, b.z, R, U, Fw); }
    for (const f of L.fish) {
      const t = Math.min(1, f.t), along = f.len * t, y = f.y + f.up * 4 * t * (1 - t) - 0.1, pitch = (1 - 2 * t) * 1.1;
      basis(f.yaw); const cp = Math.cos(pitch), sp = Math.sin(pitch), Fp = [Fw[0] * cp, sp, Fw[2] * cp], Up = [-Fw[0] * sp, cp, -Fw[2] * sp];
      FISH.emit(mb, f.x + Fw[0] * along, y, f.z + Fw[2] * along, R, Up, Fp);
    }
  };
})();
