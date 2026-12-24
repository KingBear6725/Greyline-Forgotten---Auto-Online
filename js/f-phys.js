'use strict';
// Greyline, Forgotten - your body under you: jumping out of a moving vehicle and rolling, falls that hurt by their
// height (and a limp after), being thrown out in a crash. F.phys is called from f-main (tick, cam, stunned, limp)
// and from player.js when you land (onLand).
(function (G) {
  const F = G.F, lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const P = F.phys = { tumble: 0, tumbleDur: 1, spin: 0, limpT: 0, limpK: 0 };
  const toast = (t, s) => F.hud && F.hud.toast(t, s);

  // ---- out of a moving vehicle: you go out the side and roll; it hurts more the faster it was going
  P.bail = function (V) {
    const me = F.me, c = F.ctl; if (!me || me.veh < 0) return;
    const sp = Math.abs(V.v), vx = Math.sin(V.yaw) * V.v, vz = -Math.cos(V.yaw) * V.v;
    F.leaveSeat(true);
    P.throwOff(vx * 0.55, vz * 0.55, 1.6, sp);
    const boat = V.def.boat, dmg = boat ? 0 : (sp - 4.2) * 2.3;
    toast(boat ? 'You go over the side.' : sp > 13 ? 'You throw yourself out and hit the ground hard.' : 'You jump out and roll.', 3);
    if (dmg > 0) F.hurt(dmg, V.x, V.z, 'fall', null);
  };
  // Sent sprawling: off a bike, out of a crash, out of a car door at speed.
  P.throwOff = function (vx, vz, up, sp) {
    const c = F.ctl; c.vx = vx; c.vz = vz; c.vy = up || 0; c.onGround = false;
    P.tumble = P.tumbleDur = clamp(0.6 + sp * 0.05, 0.6, 1.5); P.spin = 0; P.roll = Math.random() < 0.5 ? -1 : 1;
  };
  P.stunned = () => P.tumble > 0;

  // ---- a fall: nothing under 3 m; a hurt and a limp to 8 m; past that you go down; from very high it kills
  const GRAV = 22;
  P.onLand = function (fall, ctl) {
    const me = F.me; if (!me || me.out || me.downed || me.veh >= 0 || F.godly || ctl.swimming || ctl.depth > 0.8) return;
    const h = fall * fall / (2 * GRAV);
    if (h < 3) return;
    if (h < 8) {
      const dmg = Math.round(6 + (h - 3) * 7);                       // 6 at 3 m, 41 at 8 m
      P.limpT = 2 + (h - 3) * 0.9; P.limpK = clamp(0.25 + (h - 3) * 0.06, 0.25, 0.55);
      F.hurt(dmg, ctl.x, ctl.z, 'fall', null);
      if (F.me.hp > 0) toast(h > 5.5 ? 'A bad landing. You limp for a while.' : 'That hurt.', 2);
      if (h > 5.5) { P.tumble = P.tumbleDur = 0.5; P.spin = 0; P.roll = Math.random() < 0.5 ? -1 : 1; }
      return;
    }
    F.hurt(999, ctl.x, ctl.z, 'fall', null);
    if (h > 16 && me.downed) { me.bleed = Math.min(me.bleed || 1, 1.5); if (F.hud) F.hud.line(null, 'That fall was too far.'); }
  };
  // ---- a car on its side or roof: hold F beside it to push it back onto its wheels
  let pushT = 0, pushV = null;
  P.flipped = function (V, dt, held) {
    if (!V.down || V.def.two || V.def.boat) { if (pushV === V) { pushT = 0; pushV = null; } return false; }
    const need = V.def.len > 4.5 ? 4 : 2.5;
    F.prompt = 'Hold <b>F</b> to push the ' + F.carName(V) + ' back onto its wheels';
    if (held) { if (pushV !== V) { pushV = V; pushT = 0; } pushT += dt * (F.squad.filter(e => e.here && !e.local && Math.hypot(e.x - V.x, e.z - V.z) < 4).length + 1); F.progress = Math.min(1, pushT / need); F.handsBusy = true; if (pushT >= need) { pushT = 0; pushV = null; F.carUp(V); toast('Back on its wheels.', 2); } }
    else if (pushV === V) pushT = Math.max(0, pushT - dt);
    return true;
  };
  P.limp = () => (P.limpT > 0 ? P.limpK * clamp(P.limpT, 0, 1) : 0);

  // ---- a tow rope between a truck (or a tractor) and anything on wheels
  const TOWER = P.TOWER = { truck: 1, tractor: 1, pickup: 1, mudder: 1, camper: 1, duck: 1 };
  const fwd = V => [Math.sin(V.yaw), -Math.cos(V.yaw)];
  P.hitch = T => { const f = fwd(T), k = T.def.len * 0.5 + 0.15; return [T.x - f[0] * k, T.z - f[1] * k]; };
  P.towEnd = (V, end) => { const f = fwd(V), k = (V.def.len * 0.5 + 0.1) * end; return [V.x + f[0] * k, V.z + f[1] * k]; };
  const towable = V => !V.def.boat && !V.def.armour && !V.sink && V.def.id !== 'truck';
  // where you stand to tie or untie: between the back of the truck and the end of the car nearest it
  P.towSpot = function (me) {
    const L = F.veh.list; let best = null, bd = 2.2;
    for (const V of L) if (V.towBy >= 0) { const T = L[V.towBy]; if (!T) continue; const H = P.hitch(T), E = P.towEnd(V, V.towEnd || 1), d = Math.hypot((H[0] + E[0]) / 2 - me.x, (H[1] + E[1]) / 2 - me.z); if (d < bd && Math.abs(V.y - me.y) < 2.5) { bd = d; best = { V, T, tied: true }; } }
    if (best) return best;
    for (const T of L) {
      if (!TOWER[T.def.id] || T.burnt || T.def.armour || T.towBy >= 0 || Math.abs(T.x - me.x) > 16 || Math.abs(T.z - me.z) > 16) continue; const H = P.hitch(T);
      if (L.some(o => o.towBy === T.id)) continue;                  // one car on a rope at a time
      for (const V of L) {
        if (V === T || !towable(V) || V.towBy >= 0 || V.occ.some(o => o === -2) || Math.abs(V.y - me.y) > 2.5) continue;
        for (const end of [1, -1]) { const E = P.towEnd(V, end), gap = Math.hypot(E[0] - H[0], E[1] - H[1]); if (gap > 8.5 || gap < 0.6) continue; const d = Math.hypot((H[0] + E[0]) / 2 - me.x, (H[1] + E[1]) / 2 - me.z); if (d < bd) { bd = d; best = { V, T, end, tied: false }; } }
      }
    }
    return best;
  };
  // host: the rope pulls the towed car along behind, and a bike being pushed by hand creeps along
  P.tows = function (dt) {
    const L = F.veh && F.veh.list, w = F.world; if (!L) return;
    for (const V of L) {
      if (V.pushT > 0) {
        V.pushT -= dt; const d = V.pushD; if (!d || V.down) continue;
        const nx = V.x + d[0] * 1.7 * dt, nz = V.z + d[1] * 1.7 * dt;
        if (w.waterAt(nx, nz) < w.heightAt(nx, nz) + 0.3 && !F.blocked(nx, nz, V.y + 0.3, V.y + 1, 0.3)) { V.x = nx; V.z = nz; }
        let a = Math.atan2(d[0], -d[1]) - V.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) > Math.PI / 2) a = Math.atan2(Math.sin(a + Math.PI), Math.cos(a + Math.PI));
        V.yaw += a * Math.min(1, dt * 1.5); V.y = w.floorAt(V.x, V.z, V.y + 0.6);
      }
      if (!(V.towBy >= 0) || V.remote) continue;
      const T = L[V.towBy];
      if (!T || T.burnt || T.def.boat) { V.towBy = -1; continue; }
      const H = P.hitch(T), E = P.towEnd(V, V.towEnd || 1), dx = H[0] - E[0], dz = H[1] - E[1], d = Math.hypot(dx, dz), Lr = V.towL || 5;
      if (d > Lr * 2.5 + 6) { V.towBy = -1; if (F.me.veh === T.id) toast('The tow rope has come loose.', 3); continue; }
      if (d > Lr) {
        const k = (d - Lr) / d; V.x += dx * k; V.z += dz * k;
        // it swings round to trail the rope, and rolls at the truck's pace
        let a = Math.atan2(H[0] - V.x, -(H[1] - V.z)) + ((V.towEnd || 1) < 0 ? Math.PI : 0) - V.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
        V.yaw += a * Math.min(1, dt * 2.5 * Math.min(1, Math.abs(T.v) / 3 + 0.2));
        const fT = fwd(T), fV = fwd(V); V.v = T.v * (fT[0] * fV[0] + fT[1] * fV[1]);
        // the weight behind holds the truck back
        if (Math.abs(T.v) > 13) T.v *= 1 - Math.min(1, dt * 0.6); else T.v *= 1 - Math.min(0.05, dt * 0.06 * (V.def.len > 4.5 ? 2 : 1) * (V.nflat ? 2 : 1));
      }
    }
  };
  // a hand on a bike or a quad: walk into it and it is pushed along in front of you
  const SMALL = { bike: 1, ebike: 1, quad: 1 };
  let shove = 0, shoveSend = 0;
  function pushing(dt) {
    const me = F.me, c = F.ctl; if (!me || me.veh >= 0 || me.out || me.downed || !F.held('fwd') || c.stance === 2) { shove = 0; return; }
    const fx = Math.sin(me.yaw), fz = -Math.cos(me.yaw); let V = null;
    for (const o of F.veh.list) { if (!SMALL[o.def.id] || o.burnt || o.down || o.occ.some(k => k !== -1)) continue; const dx = o.x - me.x, dz = o.z - me.z, d = Math.hypot(dx, dz); if (d < 1.9 && d > 0.2 && (dx * fx + dz * fz) / d > 0.6 && Math.abs(o.y - me.y) < 1.2) { V = o; break; } }
    if (!V) { shove = 0; return; }
    shove += dt; if (shove < 0.35) return;
    P.pushing = V;
    if (F.auth()) { V.pushT = 0.25; V.pushD = [fx, fz]; }
    else if ((shoveSend -= dt) <= 0) { shoveSend = 0.2; F.op(['vpush', V.id, Math.round(fx * 100), Math.round(fz * 100)]); }
  }
  const more0 = F.opMore;
  F.opMore = function (m, from, who) {
    const L = F.veh && F.veh.list;
    if (m[0] === 'tow' && L) {
      const V = L[m[1] | 0], T = m[2] >= 0 ? L[m[2] | 0] : null; if (!V) return false;
      if (!T) { V.towBy = -1; return false; }
      // (0.16.1) the same rules as the asker's own check: one car on a rope per truck, and no two towing each other
      if (!TOWER[T.def.id] || T.burnt || V === T || T.towBy >= 0 || V.towBy >= 0 || L.some(o => o.towBy === T.id)) return false;
      const end = m[3] < 0 ? -1 : 1, H = P.hitch(T), E = P.towEnd(V, end);
      V.towBy = T.id; V.towEnd = end; V.towL = clamp(Math.hypot(H[0] - E[0], H[1] - E[1]), 2.5, 7); return false;
    }
    if (m[0] === 'vpush' && L) { const V = L[m[1] | 0]; if (V && SMALL[V.def.id] && !V.occ.some(k => k !== -1)) { V.pushT = 0.3; V.pushD = [m[2] / 100, m[3] / 100]; } return false; }
    return more0 ? more0(m, from, who) : false;
  };

  // ---- the horn: heard by everyone near, and it brings any men about to see what it is
  const N = G.Net, BIGHORN = { truck: 1, tractor: 1, apc: 1, armour: 1, camper: 1, duck: 1 };
  const honk = (V, mine) => { if (!G.Audio.ok) return; const h = V.def.hn; if (h > 1) G.Audio.hornTune(V.x, V.y + 1, V.z, mine, h); else G.Audio.horn(V.x, V.y + 1, V.z, mine, h === 1 || !!BIGHORN[V.def.id]); };
  P.horn = function (V) {
    honk(V, true); if (F.foes) F.foes.noise(V.x, V.z, 150);
    if (N.mode === 'guest') N.send('hrn', [V.id], false); else N.send('hrnx', [V.id], false);
  };
  N.on('hrn', (m, from) => { const V = F.veh && F.veh.list[m[0] | 0]; if (!V || !N.isHost()) return; N.sendBut(from, 'hrnx', [V.id], false); honk(V, false); });
  N.on('hrnx', m => { const V = F.veh && F.veh.list[m[0] | 0]; if (V && F.me && F.me.veh !== V.id) honk(V, false); });
  // ---- the car radio: off, then each tune in turn
  P.radio = function (V) {
    const A = G.Audio; if (!A.ok) return; const n = A.TUNES.length, k = A.radioOn(), nk = k + 1 >= n ? -1 : k + 1;
    A.carRadio(nk); V.radioK = nk; toast(nk < 0 ? 'Radio off.' : 'Radio: ' + A.TUNES[nk] + '   (' + F.keyOf('reload') + ' for the next tune)', 2);
  };
  P.radioCheck = function () { const A = G.Audio; if (!A.ok) return; const V = F.me && F.me.veh >= 0 ? F.veh.list[F.me.veh] : null; if (A.radioOn() >= 0 && (!V || V.def.boat || V.hp <= 0)) A.carRadio(-1); else if (V && V.radioK >= 0 && A.radioOn() < 0 && V.hp > 0) A.carRadio(V.radioK); A.radioTick(); };

  // ---- tire tracks: pressed into mud, sand and grass (never on a road), thinning away over a day
  const TR = [], TMAX = 1400, TLIFE = 24;                                  // (game hours)
  P.tracks = TR;
  P.trackTick = function () {
    const L = F.veh && F.veh.list, me = F.me, w = F.world; if (!L || !me) return;
    const wet = F.weather ? F.weather.wet || 0 : 0, w3 = P._w3 || (P._w3 = new Float32Array(8));
    for (const V of L) {
      const d = V.def; if (d.boat || V.air > 0 || V.burnt || Math.abs(V.v) < 0.6 || Math.abs(V.x - me.x) > 160 || Math.abs(V.z - me.z) > 160) { V.trk = null; continue; }
      if (V.onRoad || w.waterAt(V.x, V.z) > w.heightAt(V.x, V.z) + 0.1) { V.trk = null; continue; }
      const sy = Math.sin(V.yaw), cy = Math.cos(V.yaw), back = d.two ? 0 : d.wb * 0.5, half = d.two ? 0 : d.wid * 0.38;
      const cx = V.x - sy * back, cz = V.z + cy * back;
      if (V.trk && Math.hypot(cx - V.trk[0], cz - V.trk[1]) < 1.1) continue;
      if (V.trk) {
        w.weightsAt(cx, cz, w3); let b = 0; for (let k = 1; k < w.nb; k++) if (w3[k] > w3[b]) b = k;
        // the groove is the ground it is pressed into, darker (wet mud darkest, sand least)
        const sand = w.chain[b] === 'coast' && V.y < 3.5, gc = [0, 0, 0]; w.groundColor(clamp(Math.round(cx / G.CELL), 0, G.V - 1), clamp(Math.round(cz / G.CELL), 0, G.V - 1), gc);
        const dk = sand ? 0.8 : wet > 0.35 ? 0.5 : 0.64, col = [gc[0] * dk, gc[1] * dk * 0.97, gc[2] * dk * 0.92];
        const p = V.trk, wd = d.two ? 0.09 : d.wid > 2.2 ? 0.2 : 0.15;
        TR.push({ ax: p[0], az: p[1], bx: cx, bz: cz, h: half, wd, col, gc, t: F.absH, two: d.two });
        if (TR.length > TMAX) TR.splice(0, TR.length - TMAX);
      }
      V.trk = [cx, cz];
    }
  };
  // Each piece of track: a groove in bands (the tread), with a strip of pushed-up soil either side, fading into the ground.
  const TB = [1, 0.88, 1, 0.88], tc = [0, 0, 0], ec = [0, 0, 0];
  P.trackWrite = function (mb, cam) {
    const w = F.world, now = F.absH; mb.n = 0; let cut = 0;
    const quad = (x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, c) => { mb.grow(6); mb.v(x0, y0, z0, c[0], c[1], c[2], 0); mb.v(x1, y1, z1, c[0], c[1], c[2], 0); mb.v(x2, y2, z2, c[0], c[1], c[2], 0); mb.v(x0, y0, z0, c[0], c[1], c[2], 0); mb.v(x2, y2, z2, c[0], c[1], c[2], 0); mb.v(x3, y3, z3, c[0], c[1], c[2], 0); };
    for (let i = 0; i < TR.length; i++) {
      const s = TR[i], age = (now - s.t) / TLIFE; if (age >= 1) { cut = i + 1; continue; }
      if (Math.abs(s.bx - cam.x) > 140 || Math.abs(s.bz - cam.z) > 140) continue;
      const dx = s.bx - s.ax, dz = s.bz - s.az, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, k = s.wd, e = k + 0.05, f = age * age, c = s.col, g = s.gc || c;
      for (let q = 0; q < 3; q++) { tc[q] = c[q] + (g[q] - c[q]) * f; ec[q] = Math.min(255, (c[q] + g[q] * 1.6) / 2.6 * (1 - f) + g[q] * f); }
      for (const side of s.two ? [0] : [-1, 1]) {
        // (each piece runs 8 cm past both ends, so pieces overlap and no seam opens on a bend)
        const ox = nx * s.h * side, oz = nz * s.h * side, ux = dx / l * 0.08, uz = dz / l * 0.08, ax = s.ax + ox - ux, az = s.az + oz - uz, bx = s.bx + ox + ux, bz = s.bz + oz + uz;
        // in four steps, each laid on the ground where it is, so a bump between the ends doesn't swallow it
        let x0 = ax, z0 = az, y0 = w.heightAt(ax, az) + 0.04;
        for (let t = 1; t <= 4; t++) {
          const x1 = ax + (bx - ax) * t / 4, z1 = az + (bz - az) * t / 4, y1 = w.heightAt(x1, z1) + 0.04, m = TB[t - 1] + (1 - TB[t - 1]) * f, r = tc[0] * m, gg = tc[1] * m, bb = tc[2] * m;
          for (const sd of [-1, 1]) quad(x0 + nx * k * sd, y0 - 0.004, z0 + nz * k * sd, x0 + nx * e * sd, y0 - 0.004, z0 + nz * e * sd, x1 + nx * e * sd, y1 - 0.004, z1 + nz * e * sd, x1 + nx * k * sd, y1 - 0.004, z1 + nz * k * sd, ec);
          mb.grow(6);
          mb.v(x0 - nx * k, y0, z0 - nz * k, r, gg, bb, 0); mb.v(x0 + nx * k, y0, z0 + nz * k, r, gg, bb, 0); mb.v(x1 + nx * k, y1, z1 + nz * k, r, gg, bb, 0);
          mb.v(x0 - nx * k, y0, z0 - nz * k, r, gg, bb, 0); mb.v(x1 + nx * k, y1, z1 + nz * k, r, gg, bb, 0); mb.v(x1 - nx * k, y1, z1 - nz * k, r, gg, bb, 0);
          x0 = x1; z0 = z1; y0 = y1;
        }
      }
    }
    if (cut) TR.splice(0, cut);
    return mb;
  };

  const armP = new G.Parts(), ID = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  // ---- swimming. A breaststroke as points round one stroke [when 0..1, across, up, forward], joined by a smooth curve:
  // glide with the arms out in front, sweep out and round, gather the hands under the chest, reach out again.
  const FP_STROKE = [[0, 0.07, -0.25, 0.6], [0.14, 0.09, -0.25, 0.61], [0.32, 0.34, -0.25, 0.5], [0.48, 0.42, -0.3, 0.33], [0.62, 0.17, -0.36, 0.27], [0.78, 0.07, -0.31, 0.4]];
  const TP_STROKE = [[0, 0.09, 0.98, 0.1], [0.14, 0.12, 0.98, 0.12], [0.32, 0.42, 0.8, 0.16], [0.48, 0.46, 0.5, 0.2], [0.62, 0.16, 0.42, 0.24], [0.78, 0.09, 0.66, 0.18]];
  const stroke = (t, K) => {
    const n = K.length; let i = n - 1; while (i > 0 && K[i][0] > t) i--;
    const p = j => K[(j + n) % n], t0 = K[i][0], t1 = i + 1 < n ? K[i + 1][0] : 1, x = (t - t0) / (t1 - t0);
    return [1, 2, 3].map(c => { const a = p(i - 1)[c], b = p(i)[c], d = p(i + 1)[c], e = p(i + 2)[c]; return b + 0.5 * x * (d - a + x * (2 * a - 5 * b + 4 * d - e + x * (3 * (b - d) + e - a))); });
  };
  // What is under the surface takes the water's colour, more the deeper it is (the water is drawn before the people are).
  const SEA = [50, 72, 88];
  P.wetTint = function (mb, i0, surf) {
    const f = mb.f, u = mb.u;
    for (let i = i0; i < mb.n; i++) { const d = surf - f[i * 4 + 1]; if (d <= 0) continue; const k = Math.min(0.93, 0.35 + d * 2.2), o = i * 16 + 12; for (let c = 0; c < 3; c++) u[o + c] += (SEA[c] - u[o + c]) * k; }
  };
  // A friend in the water: laid out flat and stroking along, or upright and treading water. Returns how far to lift them.
  P.swimPose = function (e, Q) {
    const dt = clamp(F.clock - (e._swT || 0), 0, 0.1), sp = e._swV = (e._swV || 0) + (Math.hypot(e.vx, e.vz) - (e._swV || 0)) * Math.min(1, dt * 2.5); e._swT = F.clock;          // (evened out: over the net it comes in bursts)
    const k = e._swK = (e._swK || 0) + ((sp > 0.4 || e.downed ? 1 : 0) - (e._swK || 0)) * Math.min(1, dt * 3), a = F.clock * 2.1 + e.id, q = stroke(e.ph * 0.5 / (Math.PI * 2) % 1, TP_STROKE);
    Q.aim = Q.alert = Q.run = Q.tuck = Q.crouch = 0; Q.carry = 2; Q.lie = 0.1 + 0.78 * k; Q.headPitch = -0.1 + 0.35 * k;
    if (!e.downed) {
      if (sp <= 0.4) Q.ph = F.clock * 3; Q.walk = 0.55 + 0.3 * k;
      for (const s of [-1, 1]) { const b = a + s * 0.3; Q[s > 0 ? 'armR' : 'armL'] = [s * lerp(0.42 + 0.1 * Math.cos(b), q[0], k), lerp(0.36, q[1], k), lerp(0.3 + 0.08 * Math.sin(b), q[2], k)]; }
      Q.armKR = Q.armKL = 1;
    }
    return 1.37 * (1 - Math.cos(Q.lie * Math.PI / 2));          // (chest at the surface however far they lean)
  };
  // Under water: a dim green-blue that closes in after a dozen meters, darker the deeper you go. Returns how thick it is.
  P.murk = function (env, deep) {
    const k = Math.exp(-Math.max(0, deep) * 0.05), c = [env.fog[0] * 0.3 * k, env.fog[1] * 0.56 * k, env.fog[2] * 0.62 * k], dim = a => [a[0] * 0.5 * k, a[1] * 0.8 * k, a[2] * 0.9 * k];
    env.fog = c; env.zenith = c.map(v => v * 1.5); env.glow = [0, 0, 0]; env.sunDisc = [0, 0, 0]; env.light = dim(env.light); env.ambSky = dim(env.ambSky); env.ambGround = dim(env.ambGround);
    return 1 / 11;
  };
  // Droplets thrown up where a swimmer's hands sweep round and their feet kick (t: when in the stroke, far: hands this much further out).
  const DROP = [228, 236, 240], hsh = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
  P.spray = function (mb, x, y, z, yaw, t, far) {
    const sy = Math.sin(yaw), cy = Math.cos(yaw), q = stroke(t, FP_STROKE), T = F.clock * 3; armP.p.length = armP.c.length = armP.n = 0;
    for (let i = 0; i < 18; i++) {
      const n = Math.floor(T + i / 18) * 18 + i, u = (T + i / 18) % 1, foot = i >= 12; if (!foot && (t < 0.2 || t > 0.62) || foot && far) continue;
      const a = foot ? (hsh(n) - 0.5) * 0.4 : (i & 1 ? 1 : -1) * (q[0] + 0.1 + hsh(n) * 0.22), f = foot ? -1.25 - hsh(n + 0.3) * 0.4 : q[2] + far + (hsh(n + 0.3) - 0.5) * 0.3, r = (0.003 + 0.005 * hsh(n + 0.7)) * (far ? 0.6 : 1.5);
      armP.box(x + cy * a + sy * f, y - 0.01 + 4 * u * (1 - u) * (0.04 + 0.08 * hsh(n + 0.5)), z + sy * a - cy * f, r, r, r, DROP);
    }
    armP.emit(mb, 0, 0, 0, ID[0], ID[1], ID[2]);
  };

  // ---- your own arms in first person: gripping a ledge as you climb, and the strokes when you swim
  P.arms = function (mb, c, kit) {
    const o = (kit && kit.o) || {}, skin = o.skin || [150, 116, 90], sl = o.sleeves === 'short' || o.sleeves === 'rolled' ? skin : (o.shirt || [70, 74, 54]), hand = o.gloves || skin;
    const ex = c.x, ey = c.eyeY(), ez = c.z, yw = c.yaw, pt = c.pitch, cy = Math.cos(yw), sy = Math.sin(yw), cp = Math.cos(pt), sp = Math.sin(pt);
    const f = [sy * cp, sp, -cy * cp], r = [cy, 0, sy], u = [-sy * sp, cp, cy * sp];
    const L = (x, y, z) => [ex + r[0] * x + u[0] * y + f[0] * z, ey + r[1] * x + u[1] * y + f[1] * z, ez + r[2] * x + u[2] * y + f[2] * z];
    armP.p.length = 0; armP.c.length = 0; armP.n = 0;
    // (0.21.1) a full forearm and a real hand: a flat palm, the fingers and a thumb on the inside (s: -1 left, 1 right)
    const at = (h, d, a, b) => [h[0] + d[0] * a - r[0] * b, h[1] + d[1] * a - r[1] * b, h[2] + d[2] * a - r[2] * b];
    const arm = (e, h, d, s) => {
      armP.seg(e[0], e[1], e[2], h[0], h[1], h[2], 0.05, 0.046, sl);
      const p = at(h, d, 0.1, 0), t0 = at(h, d, 0.02, s * 0.04), t1 = at(h, d, 0.085, s * 0.068), cuff = [e[0] + (h[0] - e[0]) * 0.86, e[1] + (h[1] - e[1]) * 0.86, e[2] + (h[2] - e[2]) * 0.86];
      armP.seg(cuff[0], cuff[1], cuff[2], h[0], h[1], h[2], 0.054, 0.05, sl.map(v => v * 0.8));
      armP.seg(h[0], h[1], h[2], p[0], p[1], p[2], 0.042, 0.018, hand);
      // four fingers side by side, the two in the middle longest
      for (let i = 0; i < 4; i++) { const b = (i - 1.5) * 0.0225, a = at(h, d, 0.095, b), q = at(h, d, i % 3 ? 0.195 : 0.175, b * 1.12); armP.seg(a[0], a[1], a[2], q[0], q[1], q[2], 0.0092, 0.011, hand); }
      armP.seg(t0[0], t0[1], t0[2], t1[0], t1[1], t1[2], 0.016, 0.016, hand);
    };
    const m = c.mantle;
    if (m) {
      if (m.t > 0.85 || m.ex === undefined) return;
      // hands flat on the top edge; the elbows go from bent under you (pulling) to straight over them (pushing up)
      const t = Math.min(1, m.t), hx = sy, hz = -cy, k = -0.32 + 0.6 * t;
      for (const s of m.vault ? [-1] : [-1, 1]) {
        const h = [m.ex - hx * 0.18 + cy * s * 0.22, m.ey + 0.04, m.ez - hz * 0.18 + sy * s * 0.22];
        const e = [h[0] - hx * 0.22 + cy * s * 0.12, h[1] + k, h[2] - hz * 0.22 + sy * s * 0.12];
        arm(e, h, [hx, 0, hz], s);
      }
    } else if (c.swimming) {
      // each arm bends at the elbow like a real one: shoulder and hand known, the elbow out to the side and below
      const k = c.strokeK || 0, ph = (c.bob * 0.5 / (Math.PI * 2)) % 1, tr = F.clock * 2.1, surf = c.surfY === undefined ? ey - 0.2 : c.surfY, sunk = ey < surf - 0.05;
      const tp = sunk ? pt : clamp(pt, -0.5, 0.4) * 0.35, c2 = Math.cos(tp), s2 = Math.sin(tp), f3 = [sy * c2, s2, -cy * c2], u3 = [-sy * s2, c2, cy * s2];
      const Q = (x, y, z) => [ex + r[0] * x + u3[0] * y + f3[0] * z, ey + u3[1] * y + f3[1] * z, ez + r[2] * x + u3[2] * y + f3[2] * z];
      for (const s of [-1, 1]) {
        const q = stroke(ph, FP_STROKE), a = tr + (s > 0 ? 0.5 : 0);
        const hx = s * lerp(0.27 + 0.1 * Math.cos(a), q[0], k), hy = lerp(-0.31 + 0.02 * Math.sin(a * 2), q[1], k), hz = lerp(0.4 + 0.06 * Math.sin(a), q[2], k);
        const S = [s * 0.21, -0.36, 0.0], d = [hx - S[0], hy - S[1], hz - S[2]], D = Math.min(0.655, Math.hypot(d[0], d[1], d[2])), h2 = Math.sqrt(Math.max(0, 0.33 * 0.33 - D * D / 4));
        const e = Q(S[0] + d[0] * 0.5 + s * h2 * 0.8, S[1] + d[1] * 0.5 - h2 * 0.6, S[2] + d[2] * 0.5), h = Q(hx, hy, hz), l = Math.hypot(h[0] - e[0], h[1] - e[1], h[2] - e[2]) || 1;
        const g = [0, 1, 2].map(i => (h[i] - e[i]) / l * 0.6 + f3[i] * 0.55), gl = Math.hypot(g[0], g[1], g[2]) || 1;
        const S3 = Q(S[0] * 1.1, S[1], S[2] - 0.08); armP.seg(S3[0], S3[1], S3[2], e[0], e[1], e[2], 0.058, 0.056, sl);
        arm(e, h, g.map(v => v / gl), s);
      }
      const i0 = mb.n; armP.emit(mb, 0, 0, 0, ID[0], ID[1], ID[2]); if (!sunk) { P.wetTint(mb, i0, surf); if (k > 0.5) P.spray(mb, ex, surf, ez, yw, ph, 0.12); } return;
    } else return;
    armP.emit(mb, 0, 0, 0, ID[0], ID[1], ID[2]);
  };

  // ---- what your hands are doing, shown to the squad. Only the action and how long it lasts are sent; each machine
  // plays it from the moment it hears of it.
  const ACT = { throw: 1, search: 1, door: 1, pick: 1, stash: 1, band: 1, reload: 1, swap: 1, getin: 1, getout: 1, kick: 1, tie: 1, cast: 1, drag: 1, look: 1 };
  let lastAct = '', lastActT = -9;
  P.act = function (k, dur) {
    const me = F.me; if (!me || !ACT[k]) return; dur = dur || 1;
    const now = F.clock; if (k === lastAct && now - lastActT < dur * 0.6) return;          // (a held search is sent again now and then, not every frame)
    lastAct = k; lastActT = now; me.act = { k, t: now, dur };
    const d10 = Math.round(clamp(dur, 0.2, 12) * 10);
    if (N.mode === 'guest') N.send('pac', [k, d10]); else if (N.peers && N.peers.size) N.send('pacx', [me.id, k, d10]);
  };
  const heardAct = (id, k, d10) => { const e = F.byId(id); if (!e || e.local || !ACT[k]) return; e.act = { k, t: F.clock, dur: clamp((d10 | 0) / 10, 0.2, 12) }; };
  N.on('pac', (m, from) => { if (!N.isHost() || !m) return; N.sendBut(from, 'pacx', [from, m[0], m[1]]); heardAct(from, m[0], m[1]); });
  N.on('pacx', m => { if (N.mode === 'guest' && m && m[0] !== N.me) heardAct(m[0], m[1], m[2]); });
  // How someone else looks while doing it (arms in chest space: across, up, forward).
  P.actPose = function (e, Q) {
    Q.armR = Q.armL = null; Q.armKR = Q.armKL = 0; Q.headPitch = 0; Q.tuck = 0;
    // going down: a stagger and a crumple to the ground, not a drop
    if (e.downed) { if (!e._dn) e._dn = F.clock; const k = clamp((F.clock - e._dn) / 0.75, 0, 1); Q.lie = k * k * (3 - 2 * k); Q.crouch = Math.sin(Math.PI * k) * 0.6; } else e._dn = 0;
    const a = e.act; if (!a) return;
    const u = (F.clock - a.t) / a.dur; if (u > 1 || u < 0) { if (u > 1) e.act = null; return; }
    const env = Math.min(1, u * 6, (1 - u) * 6), w = F.clock * 7 + (e.id | 0), on = (r, l) => { Q.armR = r; Q.armL = l; Q.armKR = r ? env : 0; Q.armKL = l ? env : 0; };
    switch (a.k) {
      case 'search': Q.crouch = Math.max(Q.crouch, 0.7 * env); Q.tuck = env; Q.headPitch = -0.45 * env; on([0.12 + Math.cos(w) * 0.06, -0.02 + Math.sin(w * 1.3) * 0.07, 0.44], [-0.12 + Math.sin(w) * 0.06, 0.0, 0.42]); break;
      case 'pick': { const b = Math.sin(Math.PI * u); Q.crouch = Math.max(Q.crouch, 0.9 * b); Q.tuck = env; Q.headPitch = -0.5 * b; on([0.12, -0.3 * b + 0.1, 0.42], null); break; }
      case 'door': Q.tuck = env * 0.6; on(null, [-0.08, 0.42, 0.42 + 0.12 * Math.sin(Math.PI * u)]); break;
      case 'stash': Q.tuck = env; on([0.15, 0.22 + Math.sin(w) * 0.04, 0.46], [-0.15, 0.22, 0.46]); break;
      case 'band': Q.tuck = env; Q.headPitch = -0.35 * env; on([0.02 + Math.cos(w) * 0.06, 0.2 + Math.sin(w) * 0.05, 0.24], [-0.14, 0.16, 0.2]); break;
      case 'reload': Q.tuck = 0.35 * env; on(null, [-0.02, 0.1 + 0.08 * Math.sin(Math.PI * u * 2), 0.32]); break;
      case 'swap': Q.tuck = Math.sin(Math.PI * u); break;
      case 'getin': case 'getout': Q.crouch = Math.max(Q.crouch, 0.55 * Math.sin(Math.PI * u)); break;
      case 'kick': Q.lean = -0.35 * Math.sin(Math.PI * u); Q.tuck = env * 0.5; break;
      case 'tie': Q.crouch = Math.max(Q.crouch, 0.8 * env); Q.tuck = env; Q.headPitch = -0.5 * env; on([0.06 + Math.cos(w * 1.5) * 0.05, -0.05, 0.4], [-0.06, -0.05, 0.4]); break;
      case 'cast': { const b = u < 0.4 ? u / 0.4 : 1 - (u - 0.4) / 0.6; Q.tuck = env; on([0.18, 0.4 + 0.55 * b, 0.25 + 0.3 * (1 - b)], [-0.05, 0.15, 0.35]); break; }
      case 'drag': Q.crouch = Math.max(Q.crouch, 0.45 * env); Q.tuck = env; on([0.14, -0.05, 0.4], [-0.14, -0.05, 0.4]); break;
      case 'throw': { const b = u < 0.55 ? u / 0.55 : 1 - (u - 0.55) / 0.45; Q.tuck = env; on([0.3, 0.6 + 0.35 * b, -0.2 + 0.7 * (1 - b)], [-0.1, 0.4, 0.4]); break; }
      case 'look': Q.tuck = env; on([0.07, 0.62, 0.3], [-0.07, 0.62, 0.3]); break;            // binoculars up to the eyes
    }
  };
  // ---- dragging a downed friend: hold F beside them and walk; they come along behind you
  let dragE = null, dragSend = 0;
  P.dragging = () => dragE;
  P.drag = function (e, dt) {
    const me = F.me; dragE = e; P.act('drag', 1.2);
    if ((dragSend -= dt) > 0) return; dragSend = 0.1;
    const fx = Math.sin(me.yaw), fz = -Math.cos(me.yaw), x = me.x + fx * 0.9, z = me.z + fz * 0.9;          // (in front of you: you back away, pulling)
    if (N.mode === 'guest') N.send('drg', [e.id, Math.round(x * 10), Math.round(z * 10)], false); else N.sendTo(e.id, 'drgx', [Math.round(x * 10), Math.round(z * 10)], false);
  };
  P.dragStop = () => { dragE = null; };
  N.on('drg', (m, from) => { if (!N.isHost() || !m) return; if (m[0] === N.me) heldBy(m[1], m[2]); else N.sendTo(m[0], 'drgx', [m[1], m[2]], false); });
  N.on('drgx', m => { if (m) heldBy(m[0], m[1]); });
  let pull = null;
  function heldBy(x10, z10) { if (F.me && F.me.downed) pull = { x: x10 / 10, z: z10 / 10, t: F.clock + 0.35 }; }
  const down0 = F.goDown; F.goDown = function (by) { down0(by); P.fallT = 0.75; };
  // the things that start an action: hooked onto what already does them
  { const ud = F.useDoor; F.useDoor = function (d) { P.act('door', 0.6); return ud.apply(this, arguments); };
    const op0 = F.op; F.op = function (m) { if (m && m[0] === 'take') P.act('pick', 0.8); return op0.apply(this, arguments); };
    const ls0 = F.leaveSeat; F.leaveSeat = function (now) { const was = F.me && F.me.veh; const r = ls0.apply(this, arguments); if (was >= 0 && F.me.veh < 0) P.act('getout', 0.6); return r; };
    const sa0 = F.seatAsk; F.seatAsk = function (vi, k) { if (k >= 0 && F.me && F.me.veh < 0) P.act('getin', 0.6); return sa0.apply(this, arguments); }; }
  P.hookUi = function () { if (!F.ui || F.ui._actHook) return; const o0 = F.ui.open; F.ui.open = function (k) { if (k === 'stash' || k === 'cargo') P.act('stash', 1.2); return o0.apply(this, arguments); }; F.ui._actHook = true; };

  // ---- a blast (a breach charge): heard far off, hurts anyone close, brings everyone looking
  // src: who set it off (a player, credited with what it does), or {x, z} with no id for the men's own grenades.
  P.blast = function (x, y, z, R, dmg, send, src) {
    const A = G.Audio, me = F.me; if (A.ok) A.explosion(x, y + 0.5, z, false);
    for (let i = 0; i < 8; i++) F.fx.puff(x + (Math.random() - 0.5) * 1.5, y + 0.4 + Math.random() * 1.6, z + (Math.random() - 0.5) * 1.5, 7, 1.8);
    for (let i = 0; i < 5; i++) F.fx.puff(x, y + 1, z, 3, 2.2);
    const d = me && !me.out ? Math.hypot(me.x - x, me.y - y, me.z - z) : 99; if (d < R) F.hurt(dmg * (1 - d / R), x, z, null, null);
    if (F.auth()) { if (F.foes) { F.foes.noise(x, z, 300); for (const e of F.foes.list) { const de = Math.hypot(e.x - x, e.y - y, e.z - z); if (e.alive && de < R) F.foes.hit(e, dmg * (1 - de / R), false, src || me, undefined, false, src && src.id === undefined ? src : undefined); } } }
    if (drums) for (let i = 0; i < drums.length; i++) { const q = drums[i], dx = q.x - x, dz = q.z - z, dd = Math.hypot(dx, dz); if (dd < R && dd > 0.05) { const f = 9 * (1 - dd / R); q.vx += dx / dd * f; q.vz += dz / dd * f; q.vy = Math.max(q.vy, f * 0.5); if (!q.down) { q.down = 0.001; q.yaw = Math.atan2(dx, -dz) + Math.PI / 2; } } }
    if (send) { if (N.mode === 'guest') N.send('bls', [Math.round(x * 10), Math.round(y * 10), Math.round(z * 10), R, dmg]); else N.send('blx', [Math.round(x * 10), Math.round(y * 10), Math.round(z * 10), R, dmg]); }
  };
  N.on('bls', (m, from) => { if (!N.isHost() || !m) return; N.sendBut(from, 'blx', m); P.blast(m[0] / 10, m[1] / 10, m[2] / 10, m[3], m[4], false, (F.byId && F.byId(from)) || null); });
  N.on('blx', m => { if (N.mode === 'guest' && m) P.blast(m[0] / 10, m[1] / 10, m[2] / 10, m[3], m[4], false); });
  // ---- locked doors: a wooden one gives way after a few loud kicks; a steel one (the garrison's, or underground) needs a breach charge
  const STEEL = { camp: 1, depot: 1, checkpoint: 1, compound: 1, airfield: 1 };
  P.steel = d => !!d.room || !!(d.site && (STEEL[d.site.type] || d.y < (d.site.y || 0) - 1.2));
  let kickT = 0, charges = [];
  const unlock = (w, d, by) => { d.locked = false; G.setDoor(w, d, true, { by, kick: true, time: 0.15 }); };
  const askOpen = d => { if (d.room) { F.op(['rmo', d.room, 2]); return; } const w = F.world, i = w.doors.indexOf(d); if (F.auth()) { unlock(w, d, F.me); N.send('dkx', [i]); } else N.send('dkq', [i]); };
  N.on('dkq', (m, from) => { if (!N.isHost() || !m) return; const w = F.world, d = w.doors[m[0] | 0], e = F.byId(from); if (!d || d.sealed) return; if (d.locked) unlock(w, d, e || F.me); N.send('dkx', [m[0]]); });
  N.on('dkx', m => { if (N.mode !== 'guest' || !m || !F.world) return; const d = F.world.doors[m[0] | 0]; if (d) d.locked = false; });
  P.kickDoor = function (d) {
    const me = F.me; if (F.clock < kickT) return; kickT = F.clock + 0.75;
    if (P.steel(d)) {
      if (F.packCount('breach') > 0) { toast('A steel door. Hold F to set a breach charge on it.', 2.5); return; }
      toast('A steel door: kicking will not move it. It needs a breach charge (made at a safehouse workbench).', 3.5); return;
    }
    d.kicks = (d.kicks | 0) + 1; P.act('kick', 0.5); P.tumble = 0; if (G.Audio.ok) G.Audio.thud(d.x, d.y + 1, d.z, 1.4);
    if (F.foes) F.foes.noise(d.x, d.z, 70); if (F.ctl) F.ctl.dip = 0.12;
    const need = d.need || (d.need = 3 + (Math.random() < 0.4 ? 1 : 0));
    if (d.kicks >= need) { askOpen(d); toast('The door gives way.', 2); } else toast(d.kicks === 1 ? 'Locked. You kick it: it shakes in its frame. Again.' : 'It splinters round the lock. Again.', 1.8);
  };
  // setting a charge: held F at a steel door with one in your pack; it goes off five seconds later
  P.breach = function (d, dt, held) {
    if (!P.steel(d) || !d.locked || (d.sealed && !d.room) || F.packCount('breach') <= 0) return false;
    F.prompt = 'Hold <b>F</b> to set a breach charge on the steel door' + (F.packCount('lockpick') > 0 && !d.room ? ' · crouch to pick the lock instead' : '');
    if (held) { P.brT = (P.brT || 0) + dt; F.progress = Math.min(1, P.brT / 3); F.handsBusy = true; if (P.brT >= 3) { P.brT = 0; if (F.packTake('breach', 1)) { charges.push({ d, t: F.clock + 5 }); toast('Charge set. Get back!', 3); P.act('tie', 0.5); } } }
    else P.brT = 0;
    return true;
  };
  P.chargeTick = function () {
    for (let i = charges.length - 1; i >= 0; i--) { const c = charges[i]; if (F.clock < c.t) continue; charges.splice(i, 1); P.blast(c.d.x, c.d.y, c.d.z, 6, 120, true); askOpen(c.d); }
  };
  { const ud = F.useDoor; F.useDoor = function (d) { if (d && d.locked && !d.sealed) { P.kickDoor(d); return; } return ud.apply(this, arguments); }; }

  // ---- loose things: oil drums that are knocked over and roll, and the pieces that fly when a crate, a fence panel,
  // a pane or a bottle breaks (or a wheel comes off)
  const BITS = [], drumP = (() => { const q = new G.Parts(), n = 8, r = 0.3; for (let i = 0; i < n; i++) { const a0 = i / n * 6.283, a1 = (i + 1) / n * 6.283, x0 = Math.cos(a0) * r, z0 = Math.sin(a0) * r, x1 = Math.cos(a1) * r, z1 = Math.sin(a1) * r; q.seg((x0 + x1) / 2, 0, (z0 + z1) / 2, (x0 + x1) / 2, 0.92, (z0 + z1) / 2, 0.12, 0.02, [150, 60, 50]); } q.seg(0, 0.88, 0, 0, 0.92, 0, 0.27, 0.27, [120, 50, 42]); q.seg(0, 0.0, 0, 0, 0.04, 0, 0.27, 0.27, [120, 50, 42]); return q; })();
  const bitP = new G.Parts(), bitTint = {}; bitP.seg(0, 0, -0.5, 0, 0, 0.5, 0.5, 0.5, [255, 255, 255]);
  let drums = null;
  P.drums = () => drums;
  function makeDrums() {
    const w = F.world; drums = [];
    for (const q of w.loose || []) drums.push({ x: q.x, z: q.z, y: w.floorAt(q.x, q.z, q.y + 1), vx: 0, vz: 0, vy: 0, down: 0, yaw: 0, roll: 0, col: q.col, P: q.col ? drumP.tint([q.col[0] / 150, q.col[1] / 60, q.col[2] / 50, 1], [0, 0, 0, 0]) : drumP });
    // a couple beside each fuel pump
    if (F.loot && F.loot.pumps) for (const p of F.loot.pumps) for (const o of [[1.6, 0.4], [1.9, -0.3]]) { const x = p.x + o[0], z = p.z + o[1]; drums.push({ x, z, y: w.floorAt(x, z, w.heightAt(x, z) + 2), vx: 0, vz: 0, vy: 0, down: 0, yaw: 0, roll: 0, P: drumP }); }
  }
  P.knock = function (i, vx, vz, send) {
    const d = drums && drums[i]; if (!d) return; d.vx += vx; d.vz += vz; d.vy = Math.max(d.vy, Math.min(4, Math.hypot(vx, vz) * 0.25));
    if (!d.down && Math.hypot(vx, vz) > 2.2) { d.down = 0.001; d.yaw = Math.atan2(vx, -vz) + Math.PI / 2; if (G.Audio.ok) G.Audio.impact(2, d.x, d.y + 0.5, d.z); }
    if (send) { const m = [i, Math.round(vx * 10), Math.round(vz * 10)]; if (N.mode === 'guest') N.send('knk', m, false); else N.send('knx', m, false); }
  };
  N.on('knk', (m, from) => { if (!N.isHost() || !m) return; N.sendBut(from, 'knx', m, false); P.knock(m[0], m[1] / 10, m[2] / 10, false); });
  N.on('knx', m => { if (N.mode === 'guest' && m) P.knock(m[0], m[1] / 10, m[2] / 10, false); });
  P.bits = function (x, y, z, n, col, size, speed, life) {
    for (let i = 0; i < n && BITS.length < 220; i++) { const a = Math.random() * 6.283, s = speed * (0.4 + Math.random() * 0.8); BITS.push({ x, y, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: speed * (0.3 + Math.random() * 0.9), r: Math.random() * 6, rv: (Math.random() - 0.5) * 18, ax: [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5], sz: size * (0.6 + Math.random() * 0.8), long: size > 0.1 ? 2.5 + Math.random() * 2 : 1, col, t: life * (0.7 + Math.random() * 0.6) }); }
  };
  { const bp0 = G.breakProp; G.breakProp = function (w, p) { const was = p.gone; bp0.apply(this, arguments); if (was || w !== F.world || !p.gone) return;
      const near = F.me && Math.hypot(p.x - F.me.x, p.z - F.me.z) < 160; if (!near) return;
      if (p.kind === 'crate') P.bits(p.x, p.y + 0.4, p.z, 9, [124, 100, 70], 0.09, 3.5, 25);
      else if (p.kind === 'fence') P.bits(p.x, p.y + 0.6, p.z, 6, [110, 92, 70], 0.08, 3, 25);
      else if (p.kind === 'glass') P.bits(p.x, p.y + 0.3, p.z, 10, [170, 200, 210], 0.025, 2.2, 6);
      else if (p.kind === 'bottle' || p.kind === 'can' || p.kind === 'lamp') P.bits(p.x, p.y + 0.1, p.z, 4, [150, 160, 150], 0.02, 1.8, 5); } }
  P.looseTick = function (dt) {
    const w = F.world, me = F.me, c = F.ctl; if (!w || !me) return;
    if (!drums && F.loot && F.loot.ready) makeDrums();
    if (drums) for (let i = 0; i < drums.length; i++) {
      const d = drums[i]; if (Math.abs(d.x - me.x) > 150 || Math.abs(d.z - me.z) > 150) continue;
      // walked into on foot: nudged along, or knocked over at a run
      if (me.veh < 0 && !me.out) { const dx = d.x - c.x, dz = d.z - c.z, dd = Math.hypot(dx, dz); if (dd < 0.6 && dd > 0.01 && Math.abs(d.y - c.y) < 1.2) { const sp = Math.hypot(c.vx, c.vz), k = (0.6 - dd) / dd; d.x += dx * k; d.z += dz * k; if (sp > 5 && !d.down) P.knock(i, dx / dd * sp * 0.6, dz / dd * sp * 0.6, true); else if (d.down) { d.vx += dx / dd * sp * dt * 6; d.vz += dz / dd * sp * dt * 6; } } }
      // hit by any vehicle: sent flying
      if (F.veh) for (const V of F.veh.list) { if (Math.abs(V.v) < 1.5 || Math.abs(V.x - d.x) > 4 || Math.abs(V.z - d.z) > 4) continue; const dx = d.x - V.x, dz = d.z - V.z, dd = Math.hypot(dx, dz); if (dd < V.def.wid * 0.5 + 0.4 && Math.abs(d.y - V.y) < 1.6) { const fx = Math.sin(V.yaw) * V.v, fz = -Math.cos(V.yaw) * V.v; if (V.occ[0] === me.id || (F.auth() && V.occ[0] < 0)) P.knock(i, fx * 1.1 + dx / dd * 2, fz * 1.1 + dz / dd * 2, true); } }
      if (!d.down && d.vx === 0 && d.vz === 0 && d.vy === 0) continue;
      if (d.down > 0 && d.down < 1) d.down = Math.min(1, d.down + dt * 4);
      d.vy -= 18 * dt; let nx = d.x + d.vx * dt, nz = d.z + d.vz * dt;
      if ((F.blocked && F.blocked(nx, nz, d.y + 0.15, d.y + 0.8, 0.3)) || w.veg.rockPush(nx, nz, 0.3, d.y + 0.2, d.y + 0.8).hit) { d.vx *= -0.35; d.vz *= -0.35; nx = d.x; nz = d.z; if (G.Audio.ok && Math.random() < 0.3) G.Audio.impact(2, d.x, d.y + 0.4, d.z); }
      d.x = nx; d.z = nz; d.y += d.vy * dt; const g = w.floorAt(d.x, d.z, d.y + 0.6);
      if (d.y <= g) { d.y = g; if (d.vy < -3) { d.vy *= -0.3; if (G.Audio.ok) G.Audio.impact(2, d.x, d.y, d.z); } else d.vy = 0;
        const fr = d.down ? 1.1 : 6; const sp = Math.hypot(d.vx, d.vz); if (sp > 0) { const k = Math.max(0, sp - fr * dt) / sp; d.vx *= k; d.vz *= k; }
        // lying on a slope it rolls down it
        if (d.down && Math.abs(g - w.heightAt(d.x, d.z)) < 0.25) { const e = 0.5, gx = (w.heightAt(d.x + e, d.z) - w.heightAt(d.x - e, d.z)) / (2 * e), gz = (w.heightAt(d.x, d.z + e) - w.heightAt(d.x, d.z - e)) / (2 * e); if (Math.hypot(gx, gz) > 0.12) { d.vx -= gx * 5 * dt; d.vz -= gz * 5 * dt; } }
        if (Math.hypot(d.vx, d.vz) < 0.05) { d.vx = 0; d.vz = 0; } }
      if (d.down) { const ax = Math.cos(d.yaw), az = Math.sin(d.yaw); d.roll += (d.vx * -az + d.vz * ax) / 0.3 * dt * -1; if (Math.hypot(d.vx, d.vz) > 0.3) { const want = Math.atan2(d.vx, -d.vz) + Math.PI / 2; let a = want - d.yaw; a = Math.atan2(Math.sin(2 * a), Math.cos(2 * a)) / 2; d.yaw += a * Math.min(1, dt * 1.5); } }
    }
    for (let i = BITS.length - 1; i >= 0; i--) {
      const b = BITS[i]; b.t -= dt; if (b.t <= 0) { BITS.splice(i, 1); continue; }
      if (b.rest) continue;
      b.vy -= 18 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += b.rv * dt;
      const g = w.floorAt(b.x, b.z, b.y + 0.4); if (b.y <= g) { b.y = g + 0.01; if (b.vy < -2) { b.vy *= -0.3; b.vx *= 0.6; b.vz *= 0.6; b.rv *= 0.5; } else { b.rest = true; } }
    }
  };
  P.looseWrite = function (mb, cam) {
    const I = [0, 0, 0];
    if (drums) for (const d of drums) {
      if (Math.abs(d.x - cam.x) > 160 || Math.abs(d.z - cam.z) > 160) continue;
      if (!d.down) { d.P.emit(mb, d.x, d.y, d.z, [1, 0, 0], [0, 1, 0], [0, 0, 1]); continue; }
      // lying on its side: its length along (cos yaw, sin yaw), turned about that by how far it has rolled
      const k = Math.sin(d.down * Math.PI / 2), a = [Math.cos(d.yaw), 0, Math.sin(d.yaw)], side = [-a[2], 0, a[0]];
      // (tipping over: the drum's own up swings from straight up to along the ground)
      const U = [a[0] * k, Math.cos(d.down * Math.PI / 2), a[2] * k], Y = [-a[0] * Math.cos(d.down * Math.PI / 2), k, -a[2] * Math.cos(d.down * Math.PI / 2)], cr = Math.cos(d.roll), sr = Math.sin(d.roll);
      const R2 = [side[0] * cr + Y[0] * sr, Y[1] * sr, side[2] * cr + Y[2] * sr], F2 = [-side[0] * sr + Y[0] * cr, Y[1] * cr, -side[2] * sr + Y[2] * cr];
      d.P.emit(mb, d.x - a[0] * 0.46 * k, d.y + 0.3 * k, d.z - a[2] * 0.46 * k, R2, U, F2);
    }
    for (const b of BITS) {
      if (Math.abs(b.x - cam.x) > 120 || Math.abs(b.z - cam.z) > 120) continue;
      const c = Math.cos(b.r), s = Math.sin(b.r), q = b.sz, L = q * b.long;
      const R0 = [c * q, s * q, 0], U0 = [-s * q * 0.4, c * q * 0.4, 0], F0 = [0, 0, L];
      const key = b.col.join(','), T = bitTint[key] || (bitTint[key] = bitP.tint([b.col[0] / 255, b.col[1] / 255, b.col[2] / 255, 1], [0, 0, 0, 0]));
      T.emit(mb, b.x, b.y, b.z, R0, U0, F0);
    }
    return mb;
  };

  // ---- grenades: thrown where you look, bouncing off the ground and walls and rolling downhill, then the blast
  const NADES = P.NADES = [], nadeP = (() => { const q = new G.Parts(); q.seg(0, -0.05, 0, 0, 0.05, 0, 0.04, 0.04, [64, 72, 52]); q.seg(0, 0.05, 0, 0, 0.08, 0, 0.015, 0.015, [120, 120, 110]); return q; })();
  let nadeCd = 0;
  P.throwNade = function () {
    const me = F.me, c = F.ctl; if (!me || me.out || me.downed || F.clock < nadeCd) return;
    if (F.nades <= 0 && F.packCount('frag') <= 0) { toast('No grenades. They turn up in garrison crates, and a workbench can make them.', 2.5); return; }
    if (F.nades > 0) F.nades--; else F.packTake('frag', 1); nadeCd = F.clock + 1.1;
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch + 0.18), ey = me.veh >= 0 ? (F.veh.list[me.veh].y + F.veh.list[me.veh].def.eye) : c.eyeY();
    const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw), v = 15 + Math.max(0, c.pitch) * 4;
    const n = [me.x + fx * 0.4, ey - 0.15, me.z + fz * 0.4, fx * cp * v + c.vx * 0.5, sp * v + 1.5, fz * cp * v + c.vz * 0.5];
    spawnNade(n, 3.5, true); P.act('throw', 0.6); if (G.Audio.ok) G.Audio.toss();
    const m = n.map(q => Math.round(q * 100)); if (N.mode === 'guest') N.send('gth', m); else N.send('gtx', m);
  };
  function spawnNade(n, fuse, mine, foe, who) { NADES.push({ x: n[0], y: n[1], z: n[2], vx: n[3], vy: n[4], vz: n[5], t: fuse, mine, r: 0, foe: !!foe, who }); }
  P.spawnNade = spawnNade;                                                 // (0.13: the men throw them too, from f-ai.js)
  N.on('gth', (m, from) => { if (!N.isHost() || !m) return; N.sendBut(from, 'gtx', m); spawnNade(m.map(q => q / 100), 3.5, false, false, from); });
  N.on('gtx', m => { if (N.mode === 'guest' && m) { const a = m.map(q => q / 100); spawnNade(a.slice(0, 6), a[6] || 3.5, false, a.length > 6); } });
  P.nadeTick = function (dt) {
    const w = F.world;
    for (let i = NADES.length - 1; i >= 0; i--) {
      const g = NADES[i]; g.t -= dt;
      if (g.t <= 0) { NADES.splice(i, 1); P.blast(g.x, g.y, g.z, 9, 150, false, g.foe ? { x: g.x, y: g.y, z: g.z } : g.who !== undefined ? (F.byId && F.byId(g.who)) || null : F.me); if (F.auth()) { F.shotNear && F.shotNear(g.x, g.z, 400); } continue; }
      // a few small steps a frame, so it never passes through a wall
      for (let s = 0; s < 3; s++) {
        const h = dt / 3; g.vy -= 18 * h;
        let nx = g.x + g.vx * h, ny = g.y + g.vy * h, nz = g.z + g.vz * h;
        if (F.blocked && F.blocked(nx, nz, ny - 0.05, ny + 0.05, 0.06)) {
          // off a wall: whichever way it was going sideways is turned back
          const bx = F.blocked(nx, g.z, ny - 0.05, ny + 0.05, 0.06), bz = F.blocked(g.x, nz, ny - 0.05, ny + 0.05, 0.06);
          if (bx || !bz) g.vx *= -0.4; if (bz || !bx) g.vz *= -0.4; nx = g.x; nz = g.z; if (G.Audio.ok && Math.abs(g.vx) + Math.abs(g.vz) > 2) G.Audio.clink(g.x, g.y, g.z);
        }
        // off a rock, the way it is facing
        const rk = w.veg.rockPush(nx, nz, 0.06, ny - 0.05, ny + 0.05); if (rk.hit) { const ax = rk.x - nx, az = rk.z - nz, L = Math.hypot(ax, az) || 1, d = (g.vx * ax + g.vz * az) / L; if (d < 0) { g.vx -= ax / L * d * 1.4; g.vz -= az / L * d * 1.4; } nx = rk.x; nz = rk.z; }
        const fl = Math.max(w.floorAt(nx, nz, g.y + 0.2), w.veg.rockFloor(nx, nz, g.y + 0.15));
        if (ny <= fl + 0.05) {
          ny = fl + 0.05;
          if (g.vy < -2.5) { g.vy *= -0.32; g.vx *= 0.7; g.vz *= 0.7; if (G.Audio.ok) G.Audio.clink(nx, ny, nz); }
          else { g.vy = 0; const sp = Math.hypot(g.vx, g.vz), k = sp > 0 ? Math.max(0, sp - 3.2 * h) / sp : 0; g.vx *= k; g.vz *= k;
            // on a slope it rolls on down
            const e = 0.4, gx = (w.heightAt(nx + e, nz) - w.heightAt(nx - e, nz)) / (2 * e), gz = (w.heightAt(nx, nz + e) - w.heightAt(nx, nz - e)) / (2 * e); if (Math.hypot(gx, gz) > 0.1 && fl <= w.heightAt(nx, nz) + 0.05) { g.vx -= gx * 9 * h; g.vz -= gz * 9 * h; } }
        }
        if (w.waterAt(nx, nz) > ny) { g.vx *= 0.9; g.vz *= 0.9; g.vy = Math.max(g.vy, -1.5); }
        g.x = nx; g.y = ny; g.z = nz; g.r += Math.hypot(g.vx, g.vz) * h * 6;
      }
    }
  };
  P.nadeWrite = function (mb) { P.dripWrite(mb); for (const g of NADES) { const c = Math.cos(g.r), s = Math.sin(g.r); nadeP.emit(mb, g.x, g.y, g.z, [c, s, 0], [-s, c, 0], [0, 0, 1]); } };

  // ---- lightning that starts fires: now and then a strike on dry land catches the heather or the trees. The host
  // decides (its own strikes), tells everyone, and each machine burns the fire the same way. It spreads a little
  // downwind, burns for five to nine minutes (less in hard rain) and hurts anyone who stands in it.
  const FIRES = []; let wxHooked = null, fireCk = 0;
  const compass = (dx, dz) => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(((Math.atan2(dx, -dz) + 6.2832) % 6.2832) / 0.7854) % 8];
  function startFire(x, z, life, bolt) {
    const w = F.world; if (!w) return;
    FIRES.push({ x, z, y: w.heightAt(x, z), age: 0, life, rMax: 4 + Math.random() * 3, fl: 0, sm: 0, hurtT: 0 });
    if (bolt && F.weather) { const d = F.me ? Math.hypot(x - F.me.x, z - F.me.z) : 500; F.weather.strike0(x, z, d); F.weather.flash = 1; if (G.Audio.ok) G.Audio.thunder(d); }
    const me = F.me; if (me && !me.out) { const d = Math.hypot(x - me.x, z - me.z); if (d < 1400) toast('Lightning has set the ground alight ' + (d < 25 ? 'right beside you' : Math.round(d / 10) * 10 + ' m to the ' + compass(x - me.x, z - me.z)) + '.', 4); }
  }
  N.on('lfr', m => { if (N.mode !== 'guest' || !m || !F.live()) return; startFire(m[0] / 10, m[1] / 10, m[2], true); });
  function hookStrike() {
    const W = F.weather; if (!W || wxHooked === W) return; wxHooked = W; const o = W.strike0 = W.strike.bind(W);
    W.strike = function (bx, bz, dist) {
      o(bx, bz, dist); if (!F.live() || !F.auth() || FIRES.length >= 4 || Math.random() > 0.3) return;
      const w = F.world, g = w.heightAt(bx, bz); if (g < 1.5 || w.waterAt(bx, bz) > g - 0.3 || w.slopeAt(bx, bz) > 0.8 || (F.blocked && F.blocked(bx, bz, g + 0.2, g + 1.5, 1))) return;
      const life = Math.round(300 + Math.random() * 240); startFire(bx, bz, life, false); N.send('lfr', [Math.round(bx * 10), Math.round(bz * 10), life]);
    };
  }
  P.fireTick = function (dt) {
    hookStrike(); const W = F.weather, me = F.me, c = F.ctl, rain = W ? W.rain : 0;
    for (let i = FIRES.length - 1; i >= 0; i--) {
      const f = FIRES[i]; f.age += dt * (1 + rain * 1.5); if (f.age > f.life) { FIRES.splice(i, 1); continue; }
      const grow = Math.min(1, 0.3 + f.age / 50), fade = Math.min(1, (f.life - f.age) / 40), r = Math.max(0.6, f.rMax * grow * fade);
      f.x += G.wind.x * G.wind.s * 0.012 * dt; f.z += G.wind.z * G.wind.s * 0.012 * dt; f.y = F.world.heightAt(f.x, f.z);
      const far = me ? Math.hypot(f.x - me.x, f.z - me.z) : 0;
      if (far < 900 && (f.fl -= dt) <= 0) { f.fl = far < 150 ? 0.05 : 0.15; const n = Math.ceil(r / 2.5); for (let k = 0; k < n; k++) { const a = Math.random() * 6.2832, q = Math.sqrt(Math.random()) * r, px = f.x + Math.cos(a) * q, pz = f.z + Math.sin(a) * q; F.fx.puff(px, F.world.heightAt(px, pz) + 0.2 + Math.random() * 0.9, pz, 7, 0.9 + Math.random() * 0.9); if (Math.random() < 0.3) F.fx.puff(px, F.world.heightAt(px, pz) + 1 + Math.random() * 2, pz, 2, 1); } }
      if ((f.sm -= dt) <= 0) { f.sm = 1.3; F.fx.column(f.x, f.y + 1, f.z, 0.7 + r * 0.12); }
      // standing in it
      if (me && !me.out && me.veh < 0 && (f.hurtT -= dt) <= 0) { const d = Math.hypot(c.x - f.x, c.z - f.z); if (d < r && Math.abs(c.y - f.y) < 2.5) { f.hurtT = 0.5; F.hurt(6, f.x, f.z, null, null); if (F.clock > fireCk) { fireCk = F.clock + 6; toast('You are standing in the fire!', 2); } } }
      if (F.auth() && F.foes && Math.random() < dt * 2) for (const e of F.foes.list) if (e.alive && Math.abs(e.x - f.x) < r && Math.abs(e.z - f.z) < r && Math.hypot(e.x - f.x, e.z - f.z) < r) F.foes.hit(e, 8, false, null);
    }
  };
  P.fires = () => FIRES;

  // ---- drips: in the rain, water runs off the edges of roofs and out of the trees and falls in drops
  const DRIPS = [];
  P.dripTick = function (dt) {
    const W = F.weather, w = F.world, c = F.ctl; if (!W || !w || !c) return;
    const C = W.cov;
    if (W.rain > 0.12 && C && C.fresh && G.settings.fx > 0) {
      let n = W.rain * dt * 70; const N0 = C.n;
      while (n > 0 && DRIPS.length < 120) {
        if (n < 1 && Math.random() > n) break; n--;
        const x = c.x + (Math.random() - 0.5) * 18, z = c.z + (Math.random() - 0.5) * 18, i = Math.floor((x - C.ox) / C.cell), j = Math.floor((z - C.oz) / C.cell);
        if (i < 1 || j < 1 || i >= N0 - 1 || j >= N0 - 1) continue;
        const top = C.data[j * N0 + i], gx = C.ox + (i + 0.5) * C.cell, gz = C.oz + (j + 0.5) * C.cell; if (top - w.heightAt(gx, gz) < 1.6) continue;
        const o = [[1, 0], [-1, 0], [0, 1], [0, -1]][(Math.random() * 4) | 0], ox = gx + o[0] * C.cell, oz = gz + o[1] * C.cell;
        if (C.data[(j + o[1]) * N0 + i + o[0]] - w.heightAt(ox, oz) > 0.3) continue;              // not an edge
        DRIPS.push({ x: gx + o[0] * C.cell * 0.55, y: top - 0.05, z: gz + o[1] * C.cell * 0.55, vy: 0 });
      }
    }
    for (let i = DRIPS.length - 1; i >= 0; i--) {
      const d = DRIPS[i]; d.vy -= 9.8 * dt; d.y += d.vy * dt; const g = w.floorAt(d.x, d.z, d.y + 0.5);
      if (d.y <= g) { DRIPS.splice(i, 1); if (W.splashes.length < 150) W.splashes.push([d.x, Math.max(g, w.waterAt(d.x, d.z)), d.z, 0]); }
    }
  };
  const dripP = new G.Parts(); dripP.seg(0, 0, 0, 0, 0.14, 0, 0.012, 0.012, [200, 210, 225]);
  P.dripWrite = function (mb) { for (const d of DRIPS) dripP.emit(mb, d.x, d.y, d.z, [1, 0, 0], [0, 1, 0], [0, 0, 1]); };

  // ---- giving up: a man left alone in a fight, hurt or outnumbered and with the squad close, may throw down his gun
  // and put his hands up. Tie him (he counts as taken), or leave him and he slips away once nobody is near; untie a tied
  // man to let him go. A man shot with his hands up (or tied) is murder, and every village hears of it.
  let yT = 0, yk = '', yt = 0;
  P.yieldTick = function (dt) {
    if (!F.auth() || !F.foes || (yT -= dt) > 0) return; yT = 1;
    const ps = F.squad.filter(q => q.here && !q.downed && !q.out);
    for (const e of F.foes.list) {
      if (!e.alive || e.surr || e.wounded || e.kind || e.riding || e.elev || e.sniper || e.cop || e.hide || e.state !== 'combat') continue;
      e._hp0 = e._hp0 || Math.max(e.hp, 60);
      let nd = 1e9, close = 0; for (const q of ps) { const d = Math.hypot(q.x - e.x, q.z - e.z); if (d < nd) nd = d; if (d < 25) close++; }
      if (nd > 12) continue;
      let pals = 0; for (const o of F.foes.list) if (o !== e && o.alive && !o.surr && !o.wounded && !o.hide && Math.abs(o.x - e.x) < 40 && Math.abs(o.z - e.z) < 40) pals++;
      const hurt = e.hp < e._hp0 * 0.6; if (pals || (!hurt && close < 2)) continue;
      if ((e.yRoll = (e.yRoll || 0) + 1) > 6) continue;                 // he has made up his mind to fight it out
      if (Math.random() < (hurt ? 0.3 : 0.18)) { e.surr = true; e.state = 'yield'; e.yldT = 0; F.foes.emit({ t: 'grunt', x: e.x, y: e.y + 1.4, z: e.z }); yieldSay(e); N.send('yld', [e.idx, F.fill.gen]); }
    }
  };
  function yieldSay(e) { const me = F.me; if (me && Math.hypot(e.x - me.x, e.z - me.z) < 60) toast('He throws down his gun and puts his hands up. Hold F beside him to tie his hands, or leave him be.', 4); }
  N.on('yld', m => { if (N.mode !== 'guest' || !m || !F.foes || m[1] !== F.fill.gen) return; const e = F.foes.list[m[0] | 0]; if (e) yieldSay(e); });
  // what he does with his hands up: faces whoever is nearest; let go, he walks off and is gone
  G.Militia.prototype.yieldStep = function (e, p, d, dt) {
    e.aim = 0; e.aimT = 0; e.aw = Math.min(e.aw, 0.9);
    let near = 1e9, nq = null; for (const q of F.squad) if (q.here) { const dq = Math.hypot(q.x - e.x, q.z - e.z); if (dq < near) { near = dq; nq = q; } }
    if (e.freed) {
      if (!e.freeTo && nq) { const a = Math.atan2(e.x - nq.x, e.z - nq.z); e.freeTo = { x: e.x + Math.sin(a) * 220, z: e.z + Math.cos(a) * 220 }; }
      if (e.freeTo) this.go(e, e.freeTo.x, e.freeTo.z, 3.4, dt);
      if (near > 130 || (e.freeT = (e.freeT || 0) + dt) > 70) { e.alive = false; e.hide = true; e.gone = true; }
      return;
    }
    if (nq && !e.tied) this.turn(e, Math.atan2(nq.x - e.x, -(nq.z - e.z)), 2, dt);
    // left alone and untied, he takes his chance
    if (!e.tied && !e.wounded) { if (near > 22) { if ((e.yldT = (e.yldT || 0) + dt) > 25) { e.freed = true; e.surr = true; } } else e.yldT = 0; }
  };
  // shooting a man who gave up
  const hit0 = G.Militia.prototype.hit;
  G.Militia.prototype.hit = function (e, dmg, head, p) {
    const was = e && e.alive && e.surr && !this.ghost, r = hit0.apply(this, arguments);
    if (was && !e.alive && p && p.id !== undefined && F.byId && F.byId(p.id) && F.fac && F.fac.add) {
      const near = F.world.spots.villages.slice(0, 3).map(q => Math.hypot(q.x - e.x, q.z - e.z)), nv = near.indexOf(Math.min(...near));
      for (let v = 0; v < 3; v++) F.fac.add(v, v === nv ? -22 : -12, 'a man who had given up was shot');
      N.send('ymd', [1]); toast('He had his hands up. Word of this will get round the villages.', 4);
    }
    return r;
  };
  N.on('ymd', () => { if (N.mode === 'guest') toast('He had his hands up. Word of this will get round the villages.', 4); });
  // tie / untie (the host does it; a guest asks)
  function tieOp(i, tie) { const e = F.foes && F.foes.list[i]; if (!e || !e.alive || !e.surr) return; if (tie) { if (!e.tied && F.perks.give) F.perks.give(14, 'Taken alive', undefined, e.x, e.z); e.tied = true; e.freed = false; } else { e.tied = false; e.freed = true; e.freeTo = null; e.freeT = 0; } }
  N.on('ytie', (m, from) => { if (!N.isHost() || !m || m[2] !== F.fill.gen) return; tieOp(m[0] | 0, !!m[1]); });
  function yieldInteract(dt, held) {
    const me = F.me, foes = F.foes; if (!foes || !me || me.veh >= 0) return false;
    let best = null, bd = 1.9; for (const e of foes.list) { if (!e.alive || !e.surr || e.freed || e.hide || Math.abs(e.y - me.y) > 1.5) continue; const d = Math.hypot(e.x - me.x, e.z - me.z); if (d < bd) { bd = d; best = e; } }
    if (!best) return false; const e = best, key = (e.tied ? 'u' : 't') + e.idx;
    F.prompt = e.tied ? 'Hold <b>F</b> to cut him loose and let him go' : 'Hold <b>F</b> to tie his hands';
    if (yk !== key) { yk = key; yt = 0; } if (!held) { yt = 0; return true; } if (yt < 0) return true;
    yt += dt; F.progress = Math.min(1, yt / (e.tied ? 1 : 1.6)); F.handsBusy = true; P.act('tie', 0.4);
    if (yt >= (e.tied ? 1 : 1.6)) { yt = -1; const tie = !e.tied;
      if (F.auth()) tieOp(e.idx, tie); else { N.send('ytie', [e.idx, tie ? 1 : 0, F.fill.gen]); if (tie) e.tied = true; else { e.tied = false; e.freed = true; } }
      if (tie) { toast('His hands are tied. He will sit there until somebody finds him.', 3); }
      else toast('You cut him loose. He goes, fast, without looking back.', 3); }
    return true;
  }
  { const fi0 = F.facInteract; F.facInteract = function (dt, f, held, live) { if (live && yieldInteract(dt, held)) return true; const r = fi0(dt, f, held, live); if (!r && !live) return fishInteract(dt, held); return r; }; }

  // ---- fishing and cooking: with a line in your pack, hold F at the edge of deep water and wait for a bite. A raw fish
  // is cooked at any fire (or on a safehouse stove, at the workbench) and eaten from the pack for 30 health.
  let fishT = 0, fishNeed = 0, fishK = '', cookT = 0;
  const SEAFISH = ['a mackerel', 'a cod', 'a pollock', 'a herring', 'a small haddock'], LAKEFISH = ['a brown trout', 'a perch', 'a small pike'];
  function fishSpot() {
    const me = F.me, c = F.ctl, w = F.world; if (!me || me.veh >= 0 || me.out || me.downed || F.player && F.player.swim) return null;
    const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    for (const d of [2.5, 4, 6]) { const x = c.x + fx * d, z = c.z + fz * d, wl = w.waterAt(x, z); if (wl - w.heightAt(x, z) > 0.9 && wl < c.y + 0.3 && w.waterAt(c.x, c.z) < c.y - 0.2) return { x, z, sea: Math.abs(wl - G.tide) < 0.05 }; }
    return null;
  }
  function nearFire() {
    const me = F.me; if (!me) return false;
    for (const f of FIRES) if (Math.hypot(f.x - me.x, f.z - me.z) < 7) return true;
    for (const l of F.world.lights) if (l.kind === 'fire' && !l.dead && !l.off && Math.abs(l.x - me.x) < 2.6 && Math.abs(l.z - me.z) < 2.6 && Math.abs(l.y - me.y) < 2.5) return true;
    return false;
  }
  function fishInteract(dt, held) {
    // cooking first: beside a fire with a raw fish
    if (F.packCount('fishr') > 0 && nearFire()) {
      F.prompt = 'Hold <b>F</b> to cook a fish over the fire';
      if (!held) { cookT = 0; return true; } cookT += dt; F.progress = Math.min(1, cookT / 4); F.handsBusy = true; P.act('tie', 0.4);
      if (cookT >= 4) { cookT = 0; if (F.packTake('fishr', 1)) { if (F.packAdd('fish', 1) > 0) { F.packAdd('fishr', 1); toast('No room in your pack for a cooked one.', 2); } else toast('Cooked. Use it from your pack (Tab) to eat it.', 2.5); } }
      return true;
    }
    if (F.packCount('line') <= 0) return false;
    const s = fishSpot(); if (!s) { fishT = 0; return false; }
    if (!held) { if (fishT > 1) toast('You wind the line in.', 1.2); fishT = 0; F.prompt = 'Hold <b>F</b> to fish here'; return true; }
    if (fishT === 0) { fishNeed = 6 + Math.random() * 12 * (night() ? 0.7 : 1); fishK = s.sea ? 'sea' : 'lake'; if (G.Audio.ok) G.Audio.toss(); }
    fishT += dt; F.prompt = fishT < fishNeed - 1.2 ? 'Fishing... keep holding <b>F</b>' : 'Something is pulling! Keep holding <b>F</b>'; F.progress = Math.min(1, fishT / fishNeed); F.handsBusy = true; P.act('look', 0.5);
    if (fishT >= fishNeed) {
      fishT = 0;
      if (Math.random() < 0.72) { const n = (s.sea ? SEAFISH : LAKEFISH)[(Math.random() * (s.sea ? 5 : 3)) | 0]; if (F.packAdd('fishr', 1) > 0) toast('You land ' + n + ', but there is no room in your pack.', 3); else toast('You land ' + n + '.', 2.5); if (G.Audio.ok) G.Audio.impact(1, s.x, F.world.waterAt(s.x, s.z), s.z); }
      else if (Math.random() < 0.12) { F.packTake('line', 1); toast('It snaps the line and takes the hooks with it.', 3); }
      else toast('It got away.', 2);
    }
    return true;
  }
  function night() { const h = F.absH % 24; return h < F.DAWN || h >= F.DUSK; }
  { const u0 = F.useItem; F.useItem = function (id) {
    if (id !== 'fish') return u0 ? u0(id) : F.useBase(id);
    const me = F.me; if (!me || me.downed || me.out) return; if (me.hp >= 100) { toast('You are not hungry enough to waste it: you are not hurt.', 2); return; }
    if (F.packTake('fish', 1)) { me.hp = Math.min(100, me.hp + 30); P.act('band', 1.5); toast('You eat the fish. 30 health.', 2); if (G.Audio.ok) G.Audio.ui(); }
  }; }

  // ---- binoculars: a long look, and anyone you hold in the middle of them for a moment is marked for the whole squad
  P.binoOn = false; let gazeE = null, gazeT = 0, binoLook = 0;
  P.bino = function (on) {
    const me = F.me; if (on && (!me || me.out || me.downed || (me.veh >= 0 && me.seat === 0) || F.uiOpen)) return;
    P.binoOn = !!on; const el = document.getElementById('binoc'); if (el) el.style.display = on ? 'block' : 'none';
    if (on) { P.act('look', 30); if (!P.saidBino) { P.saidBino = true; toast('Binoculars. Hold a man in the middle for a moment to mark him for the squad. ' + F.keyOf('bino') + ' puts them away.', 4); } }
    else if (me && me.act && me.act.k === 'look') { me.act = null; P.act('swap', 0.3); }
  };
  P.binoTick = function (dt) {
    const me = F.me; if (!P.binoOn) return;
    if (!me || me.out || me.downed || (me.veh >= 0 && me.seat === 0) || F.uiOpen) { P.bino(false); return; }
    if ((binoLook -= dt) <= 0) { binoLook = 25; P.act('look', 30); }
    const foes = F.foes; if (!foes) return;
    const c = F.ctl, cp = Math.cos(c.pitch), fx = Math.sin(c.yaw) * cp, fy = Math.sin(c.pitch), fz = -Math.cos(c.yaw) * cp, ex = c.x, ey = c.eyeY(), ez = c.z; let best = null, bo = 1e9;
    for (const e of foes.list) { if (!e.alive || e.hide) continue; const dx = e.x - ex, dy = e.y + 1.1 - ey, dz = e.z - ez, al = dx * fx + dy * fy + dz * fz; if (al < 5 || al > 700) continue; const off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - al * al)) / al; if (off < 0.025 && off < bo) { bo = off; best = e; } }
    if (best && !F.world.los(ex, ey, ez, best.x, best.y + 1.4, best.z)) best = null;
    if (best !== gazeE) { gazeE = best; gazeT = 0; } else if (best && gazeT >= 0 && (gazeT += dt) > 0.5) { gazeT = -1; F.perks.markFoe(best, 45); if (G.Audio.ok) G.Audio.ui(); toast('Marked for the squad: ' + (best.kind === 1 ? 'an officer' : best.sniper ? 'a marksman' : 'a man') + ', ' + Math.round(Math.hypot(best.x - ex, best.z - ez)) + ' m off.', 2); }
  };

  // every frame, after you have moved
  P.tick = function (dt) {
    const c = F.ctl; if (!c) return;
    P.pushing = null; if (F.veh) pushing(dt); P.hookUi(); P.chargeTick(); P.looseTick(dt); P.nadeTick(dt); P.binoTick(dt); P.fireTick(dt); P.dripTick(dt); P.yieldTick(dt);
    if (F.handsBusy && F.progress > 0 && F.me && F.me.veh < 0) P.act('search', 1.0);
    // being dragged along by a friend
    if (pull && F.me && F.me.downed && F.clock < pull.t) { const k = Math.min(1, dt * 5), nx = c.x + (pull.x - c.x) * k, nz = c.z + (pull.z - c.z) * k; if (!F.blocked || !F.blocked(nx, nz, c.y + 0.2, c.y + 0.6, 0.25)) { c.x = nx; c.z = nz; c.y = F.world.floorAt(c.x, c.z, c.y + 0.5); } } else pull = null;
    if (P.fallT > 0) P.fallT -= dt;
    const me = F.me, w = F.world;
    // under water: your breath runs out, then it starts to hurt
    if (me && !me.out && me.veh < 0) {
      const wl = w.waterAt(c.x, c.z), under = c.swimming && c.y + c.eye < (c.surfY === undefined ? wl : c.surfY) - 0.12;
      if (P.breath === undefined) P.breath = 1;
      if (under) { P.breath = Math.max(0, P.breath - dt / 32); if (P.breath <= 0 && (P.drownT = (P.drownT || 0) - dt) <= 0) { P.drownT = 1; if (!F.godly) F.hurt(9, c.x, c.z, 'drown', null); } }
      else { P.breath = Math.min(1, P.breath + dt / 4); P.drownT = 0; }
      P.under = under;
      if (under && !P.saidDive) { P.saidDive = true; toast('Under water. Let go of ' + F.keyOf('crouch') + ' or hold ' + F.keyOf('jump') + ' to come up before your breath runs out.', 4); }
      // sliding down a steep slope: dust and grit kicked up
      if ((c.sliding || c.slideT > 0 && c.onGround && !c.depth) && F.fx && (P.slT = (P.slT || 0) - dt) <= 0) { P.slT = 0.09; F.fx.puff(c.x + (Math.random() - 0.5) * 0.6, c.y + 0.1, c.z + (Math.random() - 0.5) * 0.6, 0, 0.7); if (G.Audio.ok && Math.random() < 0.4) G.Audio.rustle(0.8); }
      // swimming next to something you could climb out onto: say so
      if (c.swimming && (P.outT = (P.outT || 0) - dt) <= 0) { P.outT = 0.3; P.canOut = !!(c._tryMantle && c._tryMantle(F.chunks && F.chunks.trunksAt(c.x, c.z), true)); }
      if (!c.swimming) P.canOut = false;
    } else { P.under = false; P.canOut = false; }
    const uw = document.getElementById('uwater'); if (uw) { const on = !!P.under; if (uw._on !== on) { uw._on = on; uw.style.opacity = on ? 1 : 0; } }
    const br = document.getElementById('breath'); if (br) { const on = P.breath < 0.999 && !!me && me.veh < 0; if (br._on !== on) { br._on = on; br.style.display = on ? 'block' : 'none'; } if (on) br.firstChild.style.width = Math.round(P.breath * 100) + '%'; }
    if (P.limpT > 0) P.limpT -= dt;
    if (P.tumble > 0) {
      P.tumble -= dt; P.spin += dt / P.tumbleDur;
      c.stance = 2; c.sprinting = false;
      if (c.onGround) { c.vx *= 1 - Math.min(1, dt * 3.5); c.vz *= 1 - Math.min(1, dt * 3.5); }
      if (P.tumble <= 0) { P.tumble = 0; c.stance = 1; }
    }
  };
  // the view while rolling: a turn over and a lurch down
  let slideK = 0, binoK = 0;
  P.cam = function (pose) {
    binoK += ((P.binoOn ? 1 : 0) - binoK) * 0.25; if (binoK > 0.01) pose.fov = pose.fov / (1 + 4 * binoK);
    const c = F.ctl; slideK += ((c && c.sliding ? 1 : 0) - slideK) * 0.15; if (slideK > 0.01) { pose.y -= 0.6 * slideK; pose.pitch -= 0.08 * slideK; }
    // a sprint slide: the view leans a little into it
    if (c && c.slideT > 0) pose.roll -= 0.05 * Math.min(1, c.slideT * 3);
    if (P.fallT > 0) { const k = 1 - P.fallT / 0.75; pose.roll += Math.sin(k * Math.PI) * 0.35; pose.pitch -= Math.sin(k * Math.PI * 0.5) * 0.25; }
    if (P.tumble <= 0) return;
    const k = clamp(P.spin || 0, 0, 1), s = Math.sin(k * Math.PI);
    pose.roll += (P.roll || 0) * s * 1.2; pose.pitch -= s * 0.5; pose.y -= s * 0.35;
  };
})(window.G);
