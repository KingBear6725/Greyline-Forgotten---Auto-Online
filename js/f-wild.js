'use strict';
// Greyline, Forgotten - what lives on Haldrey besides people: sheep gone wild on the open ground, red deer in the
// woods, and gulls over the cliffs and harbors. All of them can be shot. The host moves the sheep and the deer and
// tells the others; the gulls fly the same circles on every machine (worked out from the clock they share), so only
// a gull that is hit needs telling.
(function (G) {
  const N = G.Net, F = G.F, { clamp } = G, auth = () => N.mode !== 'guest';
  const wrap = a => { a %= 6.283185307; return a > 3.141592654 ? a - 6.283185307 : a < -3.141592654 ? a + 6.283185307 : a; };
  // ---- the animals. Models face +z; sw swings the legs for the two halves of a stride.
  const SP = [
    { name: 'sheep', len: 0.95, ht: 0.6, wid: 0.24, deep: 0.26, leg: 0.03, neck: 0.22, up: 0.6, nw: 0.08, head: 0.11, hw: 0.065, col: [204, 198, 182], hp: 40, run: 6.2, shy: 13 },
    { name: 'deer', len: 1.3, ht: 1.0, wid: 0.18, deep: 0.21, leg: 0.036, neck: 0.52, up: 0.8, nw: 0.075, head: 0.13, hw: 0.07, col: [146, 94, 62], antler: true, hp: 60, run: 10.5, shy: 44 }
  ];
  function build(sp, sw, male) {
    const m = new G.Parts(), L = sp.len, H = sp.ht, W = sp.wid, c = sp.col, dk = [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6], pale = [Math.min(255, c[0] * 1.2), Math.min(255, c[1] * 1.2), Math.min(255, c[2] * 1.2)], face = sp.antler ? c : [58, 54, 50];
    m.box(0, H, 0, W, sp.deep, L / 2, c); m.box(0, H - sp.deep * 0.7, 0, W * 0.8, sp.deep * 0.35, L * 0.4, pale);
    for (const q of [[-1, 1, 1], [1, 1, -1], [-1, -1, -1], [1, -1, 1]]) m.seg(q[0] * W * 0.7, H - sp.deep * 0.4, q[1] * L * 0.4, q[0] * W * 0.7, 0, q[1] * L * 0.4 + q[2] * sw * H * 0.45, sp.leg, sp.leg, dk);
    const nz = L / 2 - 0.04, hy = H + sp.deep * 0.3 + sp.neck * sp.up, hz = nz + sp.neck * (1 - sp.up) + 0.06;
    m.seg(0, H + sp.deep * 0.2, nz, 0, hy, hz, sp.nw, sp.nw, c);
    m.box(0, hy + 0.02, hz + sp.head * 0.5, sp.hw, sp.hw, sp.head, face); m.box(0, hy - 0.02, hz + sp.head * 1.45, sp.hw * 0.62, sp.hw * 0.55, sp.head * 0.5, dk);
    for (const sx of [-1, 1]) {
      m.box(sx * (sp.hw + 0.02), hy + sp.hw + 0.03, hz + 0.02, 0.018, 0.045, 0.025, dk);
      if (sp.antler && male) { m.seg(sx * 0.05, hy + 0.08, hz + 0.04, sx * 0.3, hy + 0.56, hz - 0.1, 0.017, 0.017, [206, 196, 166]); m.seg(sx * 0.17, hy + 0.32, hz - 0.03, sx * 0.22, hy + 0.5, hz + 0.18, 0.013, 0.013, [206, 196, 166]); m.seg(sx * 0.24, hy + 0.44, hz - 0.07, sx * 0.36, hy + 0.6, hz + 0.06, 0.012, 0.012, [206, 196, 166]); }
    }
    m.box(0, H + sp.deep * 0.4, -L / 2 - 0.04, 0.03, 0.08, 0.03, [234, 230, 218]);
    return m;
  }
  for (const sp of SP) sp.m = [0, 1].map(male => [build(sp, 0, male), build(sp, 1, male), build(sp, -1, male)]);
  // a gull: wings up, level, down
  const GULL = (() => {
    const W = [234, 234, 228], Gy = [156, 162, 170], Bk = [44, 44, 48];
    return [0.17, 0.03, -0.13].map(wy => {
      const P = new G.Parts(); P.box(0, 0, 0, 0.07, 0.06, 0.2, W); P.box(0, 0.05, 0.24, 0.045, 0.045, 0.06, W); P.box(0, 0.035, 0.33, 0.014, 0.014, 0.05, [222, 182, 60]); P.box(0, 0.01, -0.26, 0.06, 0.012, 0.08, W);
      for (const s of [-1, 1]) { P.seg(s * 0.06, 0.03, 0.02, s * 0.38, 0.03 + wy * 0.6, -0.02, 0.09, 0.01, Gy); P.seg(s * 0.38, 0.03 + wy * 0.6, -0.02, s * 0.7, 0.03 + wy * 1.25, -0.08, 0.06, 0.008, Bk); }
      return P;
    });
  })();

  const W = F.wild = { list: null, herds: [], gulls: [], near: [], t: 0, sendT: 0, n: 0, shot: 0 };
  // ---- who lives where. Worked out from the land with a fixed seed, so it is the same on every machine.
  F.initWild = function () {
    const w = F.world, r = G.rng(G.hashStr ? G.hashStr('haldrey-wild') : 9173), L = W.list = [], herds = W.herds = [], gulls = W.gulls = [], w3 = [0, 0, 0], iF = w.chain.indexOf('forest'), mid = w.spots.mid, V = G.V;
    W.near.length = 0;
    const ok = (x, z) => { const h = w.surfAt(x, z); return h > 4 && w.waterAt(x, z) < h - 0.2 && w.slopeAt(x, z) < 0.35 && !(w.roadMask && w.roadMask[Math.min(V - 1, Math.round(z / 4)) * V + Math.min(V - 1, Math.round(x / 4))] > 60) && w.sites.every(s => Math.hypot(s.x - x, s.z - z) > (s.r || 12) + 50); };
    const herd = (k, n0, n1, wood) => {
      for (let t = 0; t < 500; t++) {
        const a = r() * 6.2832, d = Math.sqrt(r()), x = mid.x + Math.cos(a) * d * 2700, z = mid.z + Math.sin(a) * d * 2150; if (!ok(x, z)) continue;
        w.weightsAt(x, z, w3); const f = iF >= 0 ? w3[iF] : 0; if (wood ? f < 0.4 : f > 0.3) continue;
        if (herds.some(h => Math.hypot(h.x - x, h.z - z) < 280)) continue;
        const Hd = { k, x, z, st: 0, t: 0, fa: 0, nd: 1e9 }; herds.push(Hd); const n = n0 + Math.floor(r() * (n1 - n0 + 1));
        for (let j = 0; j < n; j++) { const an = r() * 6.2832, rr = 2 + r() * 9, ax = x + Math.cos(an) * rr, az = z + Math.sin(an) * rr; L.push({ i: L.length, k, sp: SP[k], herd: Hd, x: ax, z: az, y: w.surfAt(ax, az), yaw: r() * 6.2832, head: 0, alive: true, hp: SP[k].hp, male: k === 1 && j === 0 ? 1 : 0, speed: 0, ph: r() * 6, wait: 2 + r() * 12, tx: ax, tz: az, go: false, nx: ax, nz: az, nyaw: 0, sig: '' }); }
        return;
      }
    };
    for (let i = 0; i < 10; i++) herd(0, 4, 6, false);
    for (let i = 0; i < 7; i++) herd(1, 3, 4, true);
    // the gulls: a flock wheeling over each of these
    const site = n => w.sites.find(s => s.name === n), spots = [w.spots.jetty, site('lighthouse'), site('harbour'), site('fortrock'), site('stackRuin'), site('quarantine'), site('keld'), site('sandvoe'), { x: mid.x + 700, z: mid.z + 2760 }, { x: mid.x - 2120, z: mid.z - 2060 }];
    for (const q of spots) {
      if (!q) continue; const Fk = { x: q.x, z: q.z, y: Math.max(w.surfAt(q.x, q.z), 0) + 20 + r() * 14 }, n = 5 + Math.floor(r() * 3);
      for (let j = 0; j < n; j++) gulls.push({ i: gulls.length, gull: true, f: Fk, R: 14 + r() * 36, w: (0.15 + r() * 0.13) * (r() < 0.5 ? 1 : -1), ph: r() * 6.2832, dy: (r() - 0.5) * 12, alive: true, x: Fk.x, y: Fk.y, z: Fk.z, yaw: 0, td: 0 });
    }
  };
  function gullAt(b, T) {
    const a = b.ph + T * b.w; b.x = b.f.x + Math.cos(a) * b.R; b.z = b.f.z + Math.sin(a) * b.R * 0.8; b.y = b.f.y + b.dy + Math.sin(T * 0.21 + b.ph * 3) * 3;
    b.yaw = Math.atan2(-Math.sin(a) * b.w, -Math.cos(a) * 0.8 * b.w);
  }

  // ---- the host's side: grazing, wandering a little, bolting from people and gunfire
  function bolt(Hd, x, z) {
    Hd.st = 1; Hd.t = 6 + Math.random() * 3; Hd.fa = Math.atan2(Hd.x - x, -(Hd.z - z));
    for (const a of W.list) if (a.herd === Hd && a.alive) { a.head = Hd.fa + (Math.random() - 0.5) * 0.7; a.go = false; }
  }
  // One step the way an animal is heading, round whatever is in the way. False if it is boxed in.
  function step(a, v, dt) {
    const w = F.world;
    for (const off of [0, 0.5, -0.5, 1.1, -1.1, 2.2]) {
      const h = a.head + off, sx = Math.sin(h), cz = -Math.cos(h), px = a.x + sx * 2.4, pz = a.z + cz * 2.4, gh = w.surfAt(px, pz);
      if (w.waterAt(px, pz) > gh - 0.15 || Math.abs(gh - a.y) > 2.6 || (F.nav && !F.nav.free(px, pz))) continue;
      a.x += sx * v * dt; a.z += cz * v * dt; a.y = w.surfAt(a.x, a.z); a.head = h; a.yaw += wrap(h - a.yaw) * Math.min(1, dt * 7); a.speed = v; a.ph += dt * (v > 3 ? 11 : 5); return true;
    }
    a.speed = 0; return false;
  }
  F.wildScare = function (x, z, R) { if (!auth() || !W.list) return; for (const Hd of W.herds) if (Hd.st === 0 && Math.hypot(Hd.x - x, Hd.z - z) < R) bolt(Hd, x, z); };
  const row = a => [a.i, Math.round(a.x * 10), Math.round(a.z * 10), Math.round(a.yaw * 100), (a.alive ? 1 : 0) | (a.speed > 0.2 ? 2 : 0) | (a.speed > 3 ? 4 : 0)];
  F.wildTick = function (dt) {
    const L = W.list, me = F.me; if (!L || !me) return; const T = N.time(), w = F.world;
    for (const b of W.gulls) if (b.alive) gullAt(b, T);
    if ((W.t -= dt) <= 0) {
      W.t = 0.5; W.near.length = 0;
      for (const a of L) if (Math.abs(a.x - me.x) < 320 && Math.abs(a.z - me.z) < 320) W.near.push(a);
      if (auth()) for (const Hd of W.herds) {
        let nd = 1e9, np = null; for (const e of F.squad) { if (!e.here || e.out) continue; const d = Math.hypot(e.x - Hd.x, e.z - Hd.z); if (d < nd) { nd = d; np = e; } }
        Hd.nd = nd; const shy = SP[Hd.k].shy;
        if (Hd.st === 0 && np && nd < shy + 30) {
          const k = np.veh >= 0 ? 1.5 : np.stance === 2 ? 0.35 : np.stance === 1 ? 0.6 : 1;
          for (const a of L) if (a.herd === Hd && a.alive && Math.hypot(a.x - np.x, a.z - np.z) < shy * k) { bolt(Hd, np.x, np.z); break; }
        }
      }
    }
    if (!auth()) {
      for (const a of W.near) { if (!a.alive) continue; const k = Math.min(1, dt * 5); a.x += (a.nx - a.x) * k; a.z += (a.nz - a.z) * k; a.yaw += wrap(a.nyaw - a.yaw) * k; a.y = w.surfAt(a.x, a.z); if (a.speed > 0.2) a.ph += dt * (a.speed > 3 ? 11 : 5); }
      return;
    }
    for (const Hd of W.herds) {
      if (Hd.st !== 1 || (Hd.t -= dt) > 0) continue;
      // they stop, and that is where they graze now
      Hd.st = 0; let n = 0, sx = 0, sz = 0; for (const a of L) if (a.herd === Hd && a.alive) { n++; sx += a.x; sz += a.z; a.speed = 0; a.go = false; a.wait = 3 + Math.random() * 8; }
      if (n) { Hd.x = sx / n; Hd.z = sz / n; }
    }
    for (const a of L) {
      const Hd = a.herd; if (!a.alive || Hd.nd > 460) continue;
      if (Hd.st === 1) { step(a, a.sp.run * (0.85 + 0.15 * Math.sin(a.i * 7.1)), dt); continue; }
      if (a.go) {
        const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
        if (d < 0.6) { a.go = false; a.speed = 0; a.wait = 4 + Math.random() * 14; } else { a.head = Math.atan2(dx, -dz); if (!step(a, 0.9, dt)) { a.go = false; a.wait = 3; } }
      } else if ((a.wait -= dt) <= 0) {
        const an = Math.random() * 6.2832, rr = 3 + Math.random() * 11; a.tx = Hd.x + Math.cos(an) * rr; a.tz = Hd.z + Math.sin(an) * rr;
        if (w.waterAt(a.tx, a.tz) > w.surfAt(a.tx, a.tz) - 0.2) a.wait = 2; else a.go = true;
      } else a.speed = 0;
    }
    // the news of them, four times a second: the ones that have changed, and now and then every one near a player
    if (N.peers.size && (W.sendT -= dt) <= 0) {
      W.sendT = 0.25; const all = W.n++ % 8 === 0, out = [];
      for (const a of L) { if (a.herd.nd > 460) continue; const q = row(a), s = q.join(); if (all || s !== a.sig) out.push(q); a.sig = s; }
      if (out.length) N.send('w', out, false);
    }
  };
  // hurt (on the machine in charge): x, z = where the shot came from
  function hurt(o, dmg, x, z) {
    if (!o.alive) return;
    if (o.gull) { o.alive = false; o.td = N.time(); N.send('wg', [o.i, Math.round(o.x * 100), Math.round(o.y * 100), Math.round(o.z * 100), o.td]); return; }
    o.hp -= dmg; if (o.herd.st !== 1) bolt(o.herd, x, z);
    if (o.hp <= 0) { o.alive = false; o.speed = 0; N.send('wd', row(o)); }
  }
  // ---- rounds. The guns ask these two (see ars.life in weapons.js): does a round going a -> b strike one, and what then.
  W.ray = function (ax, ay, az, bx, by, bz, t) {
    let best = null;
    const test = (o, rad, y0, y1) => {
      if (Math.abs(o.x - bx) > 6 || Math.abs(o.z - bz) > 6) return;
      const dx = bx - ax, dz = bz - az, ox = ax - o.x, oz = az - o.z, A = dx * dx + dz * dz, B = 2 * (ox * dx + oz * dz), C = ox * ox + oz * oz - rad * rad, disc = B * B - 4 * A * C; if (disc < 0 || A < 1e-9) return;
      const tc = (-B - Math.sqrt(disc)) / (2 * A); if (tc < 0 || tc > 1 || tc >= t) return;
      const yy = ay + (by - ay) * tc; if (yy < y0 || yy > y1) return; t = tc; best = o;
    };
    for (const a of W.near) if (a.alive) test(a, a.sp.len * 0.42, a.y, a.y + a.sp.ht + 0.4);
    for (const b of W.gulls) if (b.alive) test(b, 0.5, b.y - 0.35, b.y + 0.35);
    return best ? { t, o: best } : null;
  };
  W.hit = function (o, dmg, p) {
    if (!o.alive) return; if (F.fx) F.fx.puff(o.x, o.y + (o.gull ? 0 : o.sp.ht), o.z, 5, 0.8);
    if (auth()) hurt(o, dmg, p ? p.x : o.x + 1, p ? p.z : o.z); else N.send('wh', [o.gull ? 1 : 0, o.i, Math.round(dmg)]);
  };
  N.on('wh', (m, from) => { if (!N.isHost() || !W.list || !m) return; const o = (m[0] ? W.gulls : W.list)[m[1] | 0], e = F.byId(from); if (o && e) hurt(o, clamp(+m[2] || 0, 0, 600), e.x, e.z); });
  // ---- a guest's side
  function apply(q, snap) {
    const a = W.list[q[0]]; if (!a) return; a.nx = q[1] / 10; a.nz = q[2] / 10; a.nyaw = q[3] / 100; a.alive = !!(q[4] & 1); a.speed = !a.alive ? 0 : q[4] & 4 ? a.sp.run : q[4] & 2 ? 0.9 : 0;
    if (snap || !a.alive || Math.abs(a.nx - a.x) + Math.abs(a.nz - a.z) > 30) { a.x = a.nx; a.z = a.nz; a.yaw = a.nyaw; a.y = F.world.surfAt(a.x, a.z); }
  }
  N.on('w', rows => { if (N.mode === 'guest' && F.live() && W.list && rows) for (const q of rows) apply(q, false); });
  N.on('wd', q => { if (N.mode === 'guest' && F.synced() && W.list && q) apply(q, false); });
  const gullDown = m => { const b = W.gulls[m[0] | 0]; if (b) { b.alive = false; b.x = m[1] / 100; b.y = m[2] / 100; b.z = m[3] / 100; b.td = +m[4] || 0; } };
  N.on('wg', m => { if (N.mode === 'guest' && F.synced() && W.list && m) gullDown(m); });
  // everything about them, for someone who joins late
  F.packWild = function () { return W.list ? { a: W.list.map(row), g: W.gulls.filter(b => !b.alive).map(b => [b.i, Math.round(b.x * 100), Math.round(b.y * 100), Math.round(b.z * 100), b.td]) } : null; };
  F.wildFromHost = function (m) { if (!m || !W.list) return; for (const q of m.a || []) apply(q, true); for (const g of m.g || []) gullDown(g); };

  // ---- drawing them
  const U = [0, 1, 0], D = [0, -1, 0], Rv = [0, 0, 0], Fv = [0, 0, 0];
  F.writeWild = function (mb, cam) {
    const L = W.list; if (!L) return; const T = N.time(), w = F.world;
    for (const a of W.near) {
      const dx = a.x - cam.x, dz = a.z - cam.z, d = Math.hypot(dx, dz); if (d > 330 || (d > 25 && dx * cam.fwd[0] + dz * cam.fwd[2] < -0.2 * d)) continue;
      const sy = Math.sin(a.yaw), cy = Math.cos(a.yaw); Rv[0] = cy; Rv[2] = sy; Fv[0] = sy; Fv[2] = -cy; const m = a.sp.m[a.male];
      if (!a.alive) m[0].emit(mb, a.x, a.y + a.sp.wid, a.z, D, Rv, Fv);          // on its side
      else m[a.speed > 0.3 ? 1 + (Math.floor(a.ph / Math.PI) & 1) : 0].emit(mb, a.x, a.y, a.z, Rv, U, Fv);
    }
    for (const b of W.gulls) {
      const dx = b.x - cam.x, dz = b.z - cam.z, d = Math.hypot(dx, dz); if (d > 520 || (d > 40 && dx * cam.fwd[0] + dz * cam.fwd[2] < -0.2 * d)) continue;
      const sy = Math.sin(b.yaw), cy = Math.cos(b.yaw); Rv[0] = cy; Rv[2] = sy; Fv[0] = sy; Fv[2] = -cy;
      if (b.alive) { const fl = Math.sin(T * 3.4 + b.ph * 5); GULL[fl > 0.55 ? 0 : fl < -0.55 ? 2 : 1].emit(mb, b.x, b.y, b.z, Rv, U, Fv); continue; }
      // shot: it drops to the ground or the sea and lies there
      const tt = Math.max(0, T - b.td), floor = Math.max(w.surfAt(b.x, b.z), w.waterAt(b.x, b.z)) + 0.06, y = Math.max(floor, b.y - 4.9 * tt * tt);
      GULL[y > floor ? 0 : 1].emit(mb, b.x, y, b.z, Rv, y > floor ? D : U, Fv);
    }
  };
})(window.G);
