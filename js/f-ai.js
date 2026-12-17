'use strict';
// Greyline, Forgotten - smarter enemies (0.13). Footprints and blood on soft ground (yours, theirs and the animals'),
// which searchers follow; callouts the rest act on (where you are, that you are reloading, that you are moving);
// grenades thrown to flush you out of cover, sometimes thrown back at you, and run from; the wounded dragged to cover
// and patched up by a mate; searches in pairs that check houses, sheds, bushes, long grass and cars; and a place that
// stays on edge for hours afterwards, with more men on watch. The men are run by the host (or the lone player); the
// prints are worked out on every machine from where everyone is.
(function (G) {
  const F = G.F, N = G.Net, { clamp } = G, gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.6;
  const A = F.ai = {};

  // ---------------------------------------------------------------- footprints and blood
  const FP = A.prints = [], FMAX = 2600, FLIFE = 14;                      // (game hours)
  const last = new WeakMap();                                                  // (weak: men from an old fill are let go with it)
  const soft = (x, z) => F.world.softAt(x, z) + (F.weather ? (F.weather.wet || 0) * 0.35 : 0) > 0.62;
  function stepAt(key, x, y, z, yaw, who, pid, blood, small) {
    let L = last.get(key); if (!L) { last.set(key, [x, z, 1]); return; }
    const d = Math.hypot(x - L[0], z - L[1]); if (d < (small ? 0.5 : 0.78)) return;
    L[0] = x; L[1] = z; L[2] = -L[2]; if (d > 5) return;                               // (a jump in place: a car, a boat, a respawn)
    const w = F.world; if (Math.abs(y - w.heightAt(x, z)) > 0.45 || w.waterAt(x, z) > y - 0.05) return;     // on a floor, or in water
    const foot = soft(x, z); if (!foot && !blood) return;
    const s = 0.12 * L[2] * (small ? 0.6 : 1);
    FP.push({ x: x + Math.cos(yaw) * s, z: z + Math.sin(yaw) * s, yaw, t: F.absH, who, pid, blood: !!blood, foot, small: !!small, sand: w.softAt(x, z) > 0.95 && y < 4 });
    if (FP.length > FMAX) FP.splice(0, FP.length - FMAX);
  }
  const pv = new WeakMap();                                                       // where each player was a moment ago, for speed
  function printsTick(dt) {
    const w = F.world, me = F.me; if (!w || !me) return;
    for (const e of F.squad) {
      if (!e.here || e.out) continue;
      const loc = e.local, c = F.ctl, x = loc ? c.x : e.x, y = loc ? c.y : e.y, z = loc ? c.z : e.z, yaw = loc ? c.yaw : e.yaw || 0;
      if (x === undefined || e.veh >= 0 || (loc && c.swimming)) { last.delete(e); continue; }
      const q = pv.get(e) || { x, z, v: 0 }; q.v = q.v * 0.8 + Math.hypot(x - q.x, z - q.z) / Math.max(dt, 1e-3) * 0.2; q.x = x; q.z = z; pv.set(e, q); e._spd = q.v;
      stepAt(e, x, y, z, yaw, 'p', e.id, (e.downed || e.hp < 45) && Math.random() < 0.6, false);
    }
    const foes = F.foes;
    if (foes) for (const e of foes.list) {
      if (!e.alive || e.riding || e.hide || e.elev || !(e.nd < 220)) continue;
      stepAt(e, e.x, e.y, e.z, e.yaw, 'e', 0, (e.wounded || e.hp < 40) && Math.random() < 0.5, false);
    }
    const W = F.wild && F.wild.list;
    if (W) for (const a of W) {
      if (!a.alive || Math.abs(a.x - me.x) > 200 || Math.abs(a.z - me.z) > 200) continue;
      stepAt(a, a.x, a.y, a.z, a.yaw, 'a', 0, a.hp < a.sp.hp * 0.75 && Math.random() < 0.7, true);
    }
  }
  // drawn after the tire tracks: two small marks a print (sole and heel), a hoof is a pair of dots, blood a dark red spot
  const trackWrite0 = F.phys.trackWrite;
  F.phys.trackWrite = function (mb, cam) {
    trackWrite0(mb, cam);
    const w = F.world, now = F.absH, rain = F.weather ? F.weather.rain || 0 : 0; let cut = 0;
    for (let i = 0; i < FP.length; i++) {
      const f = FP[i], age = (now - f.t) / (FLIFE * (1 - 0.6 * rain)); if (age >= 1) { cut = i + 1; continue; }
      if (Math.abs(f.x - cam.x) > 70 || Math.abs(f.z - cam.z) > 70) continue;
      const fx = Math.sin(f.yaw), fz = -Math.cos(f.yaw), sx = -fz, sz = fx, y = w.heightAt(f.x, f.z) + 0.03, k = 1 - age * age * 0.7;
      const quad = (cx, cz, hl, hw, c) => { mb.grow(6); const ax = fx * hl, az = fz * hl, bx = sx * hw, bz = sz * hw;
        mb.v(cx - ax - bx, y, cz - az - bz, c[0], c[1], c[2], 0); mb.v(cx - ax + bx, y, cz - az + bz, c[0], c[1], c[2], 0); mb.v(cx + ax + bx, y, cz + az + bz, c[0], c[1], c[2], 0);
        mb.v(cx - ax - bx, y, cz - az - bz, c[0], c[1], c[2], 0); mb.v(cx + ax + bx, y, cz + az + bz, c[0], c[1], c[2], 0); mb.v(cx + ax - bx, y, cz + az - bz, c[0], c[1], c[2], 0); };
      if (f.foot) {
        const c = f.sand ? [Math.round(112 * k + 150 * (1 - k)), Math.round(98 * k + 136 * (1 - k)), Math.round(76 * k + 104 * (1 - k))] : [Math.round(44 + 40 * (1 - k)), Math.round(38 + 40 * (1 - k)), Math.round(28 + 30 * (1 - k))];
        if (f.small) { quad(f.x + fx * 0.05, f.z + fz * 0.05, 0.035, 0.025, c); quad(f.x - fx * 0.05, f.z - fz * 0.05, 0.035, 0.025, c); }
        else { quad(f.x + fx * 0.05, f.z + fz * 0.05, 0.09, 0.05, c); quad(f.x - fx * 0.1, f.z - fz * 0.1, 0.04, 0.045, c); }
      }
      if (f.blood) { const r = (G.hashI((f.x * 10) | 0, (f.z * 10) | 0, 7) % 100) / 100; quad(f.x + sx * (r - 0.5) * 0.3, f.z + sz * (r - 0.5) * 0.3, 0.04 + r * 0.04, 0.035 + r * 0.03, [Math.round(96 * k + 70 * (1 - k)), 18, 16]); }
    }
    if (cut) FP.splice(0, cut);
    return mb;
  };

  // ---------------------------------------------------------------- the men (host only from here)
  const auth = () => F.auth && F.auth();
  const hostile = e => e.alive && !e.kind && !e.riding && !e.tied && e.state !== 'yield' && e.state !== 'held' && e.state !== 'down' && !e.wounded;
  const near = (a, b, r) => Math.abs(a.x - b.x) < r && Math.abs(a.z - b.z) < r && Math.hypot(a.x - b.x, a.z - b.z) < r;
  function say(e, text, force) {
    const foes = F.foes; if (!e.alive || (!force && (e.sayT || 0) > foes.time)) return false;
    e.sayT = foes.time + 4.5; foes.emit({ t: 'say', x: e.x, y: e.y + 1.9, z: e.z, text, fac: !!e.fac }, e); return true;
  }
  A.say = say;
  // what they shout shows over the man who shouted it, when you are near enough to make it out
  F.foeSay = function (ev) {
    const me = F.me; if (!me || !ev.text || !F.foes || Math.hypot(ev.x - me.x, ev.z - me.z) > 45) return;
    let best = null, bd = 3; for (const e of F.foes.list) { const d = Math.hypot(e.x - ev.x, e.z - ev.z); if (d < bd && e.alive) { bd = d; best = e; } }
    const o = best ? { here: true, out: false, get x() { return best.x; }, get y() { return best.y; }, get z() { return best.z; }, eye: 1.15 } : { here: true, out: false, x: ev.x, y: ev.y - 1.9, z: ev.z, eye: 1.15 };
    for (let i = F.bubbles.length - 1; i >= 0; i--) if (F.bubbles[i].foe === best && best) F.bubbles.splice(i, 1);
    F.bubbles.push({ e: o, text: ev.text, t: 3, foe: best });
  };
  const pick = L => L[(Math.random() * L.length) | 0];
  // somebody's word gets round: every man of his side within earshot knows where you are now
  function share(e, x, z, r) {
    for (const o of F.foes.list) {
      if (o === e || !hostile(o) || !o.fac !== !e.fac || o.sleep || !near(o, e, r)) continue;
      if (o.state === 'combat') { if (!(o.vis > 0)) { o.lk = { x, z }; o.seenT = Math.min(o.seenT || 0, 1); } continue; }
      o.aw = Math.max(o.aw || 0, 0.85); o.lk = { x: x + gauss() * 3, z: z + gauss() * 3 };
      if (!o.elev && o.state !== 'defend' && o.state !== 'flee' && o.state !== 'runner') { o.state = 'search'; o.searchT = 0; o.wait = 0; o.sp = null; }
    }
  }
  // what to call out about where you are: in a house, behind a car, in the trees, on the move
  function where(p) {
    const w = F.world;
    if (w.floorAt(p.x, p.z, p.y + 0.5) > w.heightAt(p.x, p.z) + 0.4 || w.doors.some(d => Math.abs(d.x - p.x) < 5 && Math.abs(d.z - p.z) < 5)) return pick(['He\'s in the house!', 'In the building!', 'He went inside!']);
    if (F.veh && F.veh.list.some(V => !V.def.boat && Math.abs(V.x - p.x) < 4 && Math.abs(V.z - p.z) < 4)) return pick(['Behind the car!', 'By the truck!']);
    if (p._mc && p._mc.cover > 0.3) return pick(['In the grass!', 'In the trees!', 'Down in the grass, there!']);
    return pick(['There! There he is!', 'Contact! Over there!', 'I see him!']);
  }
  let callT = 0;
  function callouts(dt) {
    const foes = F.foes; if ((callT -= dt) > 0) return; callT = 0.5;
    for (const p of F.squad) {
      if (!p.here || p.out || p.downed) continue;
      // the nearest man fighting him who can see him does the shouting
      let best = null, bd = 1e9;
      for (const e of foes.list) { if (!hostile(e) || e.state !== 'combat' || !(e.vis > 0)) continue; const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < bd && d < 140) { bd = d; best = e; } }
      if (!best || (p._callT || 0) > foes.time) continue;
      const reload = p.act && p.act.k === 'reload' && bd < 45, moving = (p._spd || 0) > 3.6;
      if (reload) {
        if (!say(best, pick(['He\'s reloading! Push!', 'Reloading! Go, go!', 'He\'s changing mags! Move up!']), true)) continue;
        // one or two of them use it to close in
        let n = 0; for (const o of foes.list) { if (n >= 2 || !hostile(o) || o.state !== 'combat' || o.elev || o.dp || o.sniper || o.medic || !near(o, p, 50) || !o.fac !== !best.fac) continue; o.tac = 'push'; o.tt = 0; o.pushNear = 7; o.lk = { x: p.x, z: p.z }; n++; }
      } else if (moving) { if (!say(best, pick(['He\'s moving!', 'He\'s running! Left, left!', 'Moving! Watch him!']))) continue; }
      else if (!say(best, where(p))) continue;
      p._callT = foes.time + 5 + Math.random() * 3;
      share(best, p.x, p.z, 75);
    }
  }

  // ---------------------------------------------------------------- grenades
  let nadeCd = 0;
  function nades(dt) {
    const foes = F.foes, NG = F.phys.NADES;
    if ((nadeCd -= dt) <= 0) for (const e of foes.list) {
      if (!hostile(e) || e.state !== 'combat' || e.elev || e.sniper || e.gunner || e.medic || !e.lk) continue;
      if (e.nades === undefined) e.nades = e.fac ? 1 + (Math.random() < 0.5 ? 1 : 0) : Math.random() < 0.4 * (foes.D.nade || 1) ? 1 : 0;
      if (e.nades <= 0 || (e.nadeT || 0) > foes.time) continue;
      const d = Math.hypot(e.lk.x - e.x, e.lk.z - e.z); if (d < 11 || d > 30) continue;
      // out of sight behind cover or in a building for a moment, or dug in and not moving: flush him out
      const p = e.tgt, dug = p && e.vis > 0 && (p._spd || 0) < 0.6 && (p._mc ? p._mc.cover > 0.3 : false) && e.cT > 6;
      if (!((!(e.vis > 0) && e.seenT > 1.2 && e.seenT < 9) || dug)) continue;
      if (foes.list.some(o => o !== e && o.alive && !o.fac === !e.fac && Math.hypot(o.x - e.lk.x, o.z - e.lk.z) < 8)) continue;    // not onto his own men
      e.nadeT = foes.time + 22 / (foes.D.nade || 1); if (Math.random() > 0.45 * (foes.D.nade || 1)) continue;
      e.nades--; nadeCd = (10 + Math.random() * 8) / (foes.D.nade || 1); throwFrom(e, e.lk.x + gauss() * 1.4, e.lk.z + gauss() * 1.4, 3.3);
      say(e, pick(['Fire in the hole!', 'Frag out!', 'Fire in the hole!']), true);
      break;
    }
    // a grenade at his feet: run from it, or now and then pick it up and throw it back
    for (let i = NG.length - 1; i >= 0; i--) {
      const g = NG[i];
      // (one of their own that fell short or bounced back off a wall: nobody throws it back, but everyone near gets clear of it)
      if (!g.foe && !g.back && g.t > 1.7 && Math.hypot(g.vx, g.vz) < 1.2 && Math.abs(g.vy) < 0.5) {
        let best = null, bd = 2.6;
        for (const e of foes.list) { if (!hostile(e) || e.elev || e.sleep) continue; const d = Math.hypot(e.x - g.x, e.z - g.z); if (d < bd && Math.abs(e.y - g.y) < 1.5) { bd = d; best = e; } }
        if (best) {
          g.back = true;
          if (Math.random() < 0.3) {
            let tp = null, td = 1e9; for (const p of F.squad) { if (!p.here || p.out) continue; const d = Math.hypot(p.x - best.x, p.z - best.z); if (d < td) { td = d; tp = p; } }
            if (tp && td < 35) { NG.splice(i, 1); N.send('gtk', [Math.round(g.x * 100), Math.round(g.z * 100)]); best.yaw = Math.atan2(tp.x - best.x, -(tp.z - best.z)); throwFrom(best, tp.x + gauss(), tp.z + gauss(), Math.max(1.1, g.t - 0.7)); say(best, pick(['Back at you!', 'Get it out of here!']), true); continue; }
          }
        }
      }
      // everyone close runs for it
      if (g.t < 3.2 && (!g.foe || (g.t < 2.8 && Math.hypot(g.vx, g.vz) < 1.5))) for (const e of foes.list) {
        if (!hostile(e) || e.elev || e.dp || e.gunner || !near(e, g, 7.5) || (e.runNade || 0) > foes.time) continue;
        const a = Math.atan2(e.x - g.x, e.z - g.z) + gauss() * 0.3, tx = g.x + Math.sin(a) * 11, tz = g.z + Math.cos(a) * 11; e.runNade = foes.time + 3;
        if (e.state === 'combat') { e.tac = 'flank'; e.fl = { x: tx, z: tz }; e.tp = 'move'; e.tt = 14; e.prone = false; }
        else if (CALMISH[e.state]) { e.state = 'search'; e.searchT = 0; e.wait = 0; e.sp = null; e.lk = { x: tx, z: tz }; e.aw = Math.max(e.aw, 0.9); }
        say(e, pick(['Grenade!', 'Move, move!', 'Get clear!']));
      }
    }
  }
  const CALMISH = { post: 1, routine: 1, patrol: 1, suspect: 1, search: 1, return: 1, follow: 1, travel: 1 };
  // a throw on a high arc from his hand to (tx, tz), landing with fuse seconds to go
  function throwFrom(e, tx, tz, fuse) {
    const w = F.world, hx = e.x, hy = e.y + 1.6, hz = e.z, ty = w.floorAt(tx, tz, (e.lk && e.lk.y !== undefined ? e.lk.y + 0.6 : e.y + 0.6)) + 0.1, D = Math.max(1, Math.hypot(tx - hx, tz - hz)), dy = ty - hy, g = 18;
    let th = 0.7, den = 2 * Math.cos(th) ** 2 * (D * Math.tan(th) - dy); if (den <= 0.5) { th = 1.0; den = 2 * Math.cos(th) ** 2 * (D * Math.tan(th) - dy); }
    const v = Math.min(23, Math.sqrt(g * D * D / Math.max(0.5, den))), vh = v * Math.cos(th);
    const n = [hx + (tx - hx) / D * 0.3, hy, hz + (tz - hz) / D * 0.3, (tx - hx) / D * vh, v * Math.sin(th), (tz - hz) / D * vh];
    e.yaw = Math.atan2(tx - hx, -(tz - hz)); e.aimT = 0.5; e.throwT = 0.6;
    F.phys.spawnNade(n, fuse, false, true);
    N.send('gtx', n.map(q => Math.round(q * 100)).concat([Math.round(fuse * 100)]));
  }
  N.on('gtk', m => { if (N.mode !== 'guest' || !m) return; const x = m[0] / 100, z = m[1] / 100, NG = F.phys.NADES; let bi = -1, bd = 3; NG.forEach((g, i) => { const d = Math.hypot(g.x - x, g.z - z); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) NG.splice(bi, 1); });

  // ---------------------------------------------------------------- the wounded
  function medics(dt) {
    const foes = F.foes;
    for (const W of foes.list) {
      if (!W.alive || W.state !== 'down' || !W.wounded || W.surr || W.helper || (W.medT || 0) > foes.time) continue;
      W.medT = foes.time + 1.5;
      let m = null, md = 35;
      for (const o of foes.list) { if (o === W || !hostile(o) || o.state !== 'combat' || o.elev || o.dp || o.sniper || o.gunner || o.medic || o.tac === 'flank' || !o.fac !== !W.fac) continue; const d = Math.hypot(o.x - W.x, o.z - W.z); if (d < md) { md = d; m = o; } }
      if (m && Math.random() < 0.6) { m.medic = W; m.medT0 = foes.time; W.helper = m; say(m, pick(['Man down! I\'ve got him!', 'Cover me, I\'m getting him!', 'Hold on, I\'m coming!']), true); }
    }
  }
  const M = G.Militia.prototype;
  // a man going to a wounded mate: runs to him, drags him out of your sight if he can, then kneels and patches him up
  const fight0 = M.fight;
  M.fight = function (e, p, d, dx, dz, dt) {
    const W = e.medic;
    if (!W) return fight0.call(this, e, p, d, dx, dz, dt);
    if (!W.alive || W.state !== 'down' || W.surr || this.time - e.medT0 > 45 || e.hitT > 0.3 && Math.random() < 0.3) { endHelp(e); return fight0.call(this, e, p, d, dx, dz, dt); }
    e.prone = false; e.tac = '';
    const dw = Math.hypot(W.x - e.x, W.z - e.z);
    if (dw > 1.3 && !e.dragTo) { this.go(e, W.x, W.z, 4.6, dt); return; }
    // in your sight where he lies? drag him away to somewhere you cannot see
    if (e.dragTo === undefined) e.dragTo = p && this.w.los(p.x, p.y + (p.eye || 1.5), p.z, W.x, W.y + 0.5, W.z) ? this.downCover(W, p) : null;
    if (e.dragTo) {
      const q = e.dragTo, dq = Math.hypot(q.x - e.x, q.z - e.z);
      if (dq > 0.6 && (e.dragT = (e.dragT || 0) + dt) < 12) {
        const yw = Math.atan2(e.x - q.x, -(e.z - q.z)); this.step(e, q.x, q.z, 1.3, dt); e.yaw = yw; e.duck = 0.6;
        W.dragBy = e; const fx = Math.sin(e.yaw), fz = -Math.cos(e.yaw); W.x = e.x + fx * 0.9; W.z = e.z + fz * 0.9; W.y = this.floor(W.x, W.z, e.y + 0.5); W.yaw = e.yaw + Math.PI;
        return;
      }
      e.dragTo = null;
    }
    W.dragBy = null;
    // patching him up: kneeling at his side
    e.duck = 1; e.speed = 0; this.turn(e, Math.atan2(W.x - e.x, -(W.z - e.z)), 5, dt);
    if (!(W.bandT > 0) || W.bandT > 4) { W.bandT = 3.5; W.dcov = null; }
  };
  function endHelp(e) { const W = e.medic; if (W) { W.helper = null; W.dragBy = null; } e.medic = null; e.dragTo = undefined; e.dragT = 0; }
  const down0 = M.down;
  M.down = function (e, p, d, dt) {
    if (e.dragBy) { const m = e.dragBy; if (m.alive && m.medic === e) { e.aim = 0; return; } e.dragBy = null; }
    const r = down0.call(this, e, p, d, dt);
    if (e.state !== 'down' && e.helper) { const m = e.helper; endHelp(m); e.helper = null; if (m.alive) say(m, pick(['You\'re good. Get up!', 'Up you get!']), false); }
    return r;
  };

  // ---------------------------------------------------------------- searching
  // the places worth checking round where they think you went: inside the houses, beside the cars, in the bushes and long grass
  function spotsNear(foes, x, z) {
    const w = F.world, out = [];
    for (const d of w.doors) {
      if (Math.abs(d.x - x) > 32 || Math.abs(d.z - z) > 32 || !d.f || d.y < w.heightAt(d.x, d.z) - 1.5) continue;
      const f = d.f, c = Math.cos(f[3]), s = Math.sin(f[3]), lx = d.alongX ? d.cx : d.cx - Math.sign(d.cx) * 1.7, lz = d.alongX ? d.cz - Math.sign(d.cz) * 1.7 : d.cz;
      out.push({ x: f[0] + lx * c - lz * s, z: f[1] + lx * s + lz * c, k: 'house', door: d });
    }
    if (F.veh) for (const V of F.veh.list) if (!V.def.boat && !V.driver && Math.abs(V.x - x) < 30 && Math.abs(V.z - z) < 30) out.push({ x: V.x + Math.cos(V.yaw) * 1.8, z: V.z + Math.sin(V.yaw) * 1.8, k: 'car' });
    const B = F.chunks && F.chunks.bushes && F.chunks.bushes(x, z);
    if (B) for (let i = 0; i < B.length; i += 4) if (Math.abs(B[i] - x) < 28 && Math.abs(B[i + 1] - z) < 28 && B[i + 2] > 0.6) out.push({ x: B[i] + B[i + 2] + 0.5, z: B[i + 1], k: 'bush' });
    for (let i = 0; i < 10; i++) { const a = i * 2.4, r = 6 + (i % 4) * 6, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (foes.grassAt(px, pz) > 0.4 && foes.nav.free(px, pz)) out.push({ x: px, z: pz, k: 'grass' }); }
    return out;
  }
  const claimed = new Map();                                                  // spot key -> until when nobody else goes there
  const keyOf = q => ((q.x * 2) | 0) + ':' + ((q.z * 2) | 0);
  let srchT = 0;
  function searches(dt) {
    const foes = F.foes; if ((srchT -= dt) > 0) return; srchT = 0.25;
    // (0.16.2) spots whose time is up are let go (a new fill starts its clock again, so those are let go too)
    for (const [k, t] of claimed) if (t < foes.time || t > foes.time + 91) claimed.delete(k);
    const L = foes.list.filter(e => e.alive && e.state === 'search' && !e.elev && !e.kind && !e.riding && !e.ward && e.lk);
    for (const e of L) {
      if (e.fadeK === undefined || e.fadeK < 2.4) e.fadeK = 2.6;                // they keep at it a good while longer
      // partners: the nearest other searcher on his side
      if (!e.buddy || e.buddy.state !== 'search' || !e.buddy.alive || e.buddy.buddy !== e) {
        e.buddy = null; let b = null, bd = 45;
        for (const o of L) { if (o === e || (o.buddy && o.buddy !== e) || !o.fac !== !e.fac) continue; const d = Math.hypot(o.x - e.x, o.z - e.z); if (d < bd) { bd = d; b = o; } }
        if (b) { e.buddy = b; b.buddy = e; }
      }
    }
    for (const e of L) {
      const lead = !e.buddy || foes.list.indexOf(e) < foes.list.indexOf(e.buddy) || Math.hypot(e.buddy.x - e.x, e.buddy.z - e.z) > 20;
      if (e.sp && !e.sp.done) continue;
      if (e.wait > 0.2) continue;
      if (lead) {
        // the next place to look: the nearest one nobody has checked lately
        const base = e.trail || e.lk, S = spotsNear(foes, base.x, base.z); let best = null, bd = 1e9;
        for (const q of S) { if ((claimed.get(keyOf(q)) || 0) > foes.time) continue; const d = Math.hypot(q.x - e.x, q.z - e.z) + Math.hypot(q.x - base.x, q.z - base.z) * 0.6; if (d < bd) { bd = d; best = q; } }
        if (!best) { e.sp = null; continue; }
        claimed.set(keyOf(best), foes.time + 90);
        e.sp = { x: best.x, z: best.z, k: best.k }; e.lk = { x: best.x, z: best.z }; e.wait = 0;
        if (best.door && best.door.locked === false && !best.door.open && G.setDoor) G.setDoor(F.world, best.door, true, { by: e, time: 0.4 });
        if (Math.random() < 0.3) say(e, best.k === 'house' ? pick(['Check the house.', 'I\'ll take the house, cover the door.']) : best.k === 'car' ? 'Check the car.' : best.k === 'bush' ? 'Check those bushes.' : 'Sweep the grass. Line up.');
        const b = e.buddy;
        // his partner keeps level with him a few metres to one side, or watches the door from outside
        if (b && b.state === 'search' && (!b.sp || b.sp.done || b.sp.follow)) {
          const a = Math.atan2(best.x - e.x, -(best.z - e.z)), off = best.k === 'house' ? 3.2 : 3.5;
          const bx = best.k === 'house' ? best.door.x + Math.cos(a) * off : best.x + Math.cos(a) * off, bz = best.k === 'house' ? best.door.z + Math.sin(a) * off : best.z + Math.sin(a) * off;
          if (foes.nav.free(bx, bz)) { b.sp = { x: bx, z: bz, k: 'cover', follow: true }; b.lk = { x: bx, z: bz }; b.wait = 0; }
        }
      } else if (!e.sp || e.sp.done) { e.sp = null; }
    }
    // a man checking a hiding place finds whoever is in it
    for (const e of L) for (const p of F.squad) {
      if (!p.here || p.out || p.downed) continue;
      const d = Math.hypot(p.x - e.x, p.z - e.z), r = e.torch ? 3.2 : 2.4;
      if (d < r && Math.abs(p.y - e.y) < 2 && F.world.los(e.x, e.y + 1.6, e.z, p.x, p.y + 0.6, p.z)) { foes.engage(e, p); say(e, pick(['Found him!', 'He\'s here!', 'Here! Here!']), true); share(e, p.x, p.z, 70); break; }
    }
  }
  // following tracks: a searcher who comes on fresh prints follows them on along the trail
  let trkT = 0;
  function tracking(dt) {
    const foes = F.foes; if ((trkT -= dt) > 0) return; trkT = 0.5;
    const now = F.absH;
    for (const e of foes.list) {
      // (a search that has ended leaves nothing behind: the next alarm starts from where he hears it, not an old trail)
      if (e.state !== 'search') { if (e.trail) e.trail = null; if (e.sp) e.sp = null; e.saidTrk = false; }
      if (!e.alive || e.state !== 'search' || e.elev || e.kind || e.riding) continue;
      let seen = null;
      for (let i = FP.length - 1; i >= 0; i--) { const f = FP[i]; if (now - f.t > 1.2) break; if (f.who !== 'p' || f.t <= (e.trkSeen || 0) || Math.abs(f.x - e.x) > 6 || Math.abs(f.z - e.z) > 6) continue; if (!seen || f.t > seen.t) seen = f; }
      if (!seen) continue;
      // the furthest print along the same trail within a few metres of that one
      let ahead = seen;
      for (let k = 0; k < 4; k++) { let nx = null; for (let i = FP.length - 1; i >= 0; i--) { const f = FP[i]; if (now - f.t > 1.2) break; if (f.who !== 'p' || f.pid !== ahead.pid || f.t <= ahead.t || Math.abs(f.x - ahead.x) > 9 || Math.abs(f.z - ahead.z) > 9) continue; if (!nx || f.t > nx.t) nx = f; } if (!nx) break; ahead = nx; }
      e.trkSeen = ahead.t; e.trail = { x: ahead.x, z: ahead.z }; e.lk = { x: ahead.x, z: ahead.z }; e.wait = 0; e.sp = { x: ahead.x, z: ahead.z, k: 'track' }; e.searchT = Math.min(e.searchT, 20);
      if (!e.saidTrk) { e.saidTrk = true; say(e, f0(seen) ? pick(['Blood. He\'s hit, this way.', 'Blood here. He\'s bleeding.']) : pick(['Tracks. He went this way.', 'Footprints, fresh. Follow them.']), true); }
    }
  }
  const f0 = f => FP.some(q => q.blood && q.who === 'p' && Math.abs(q.t - f.t) < 0.05 && Math.hypot(q.x - f.x, q.z - f.z) < 3);

  // ---------------------------------------------------------------- a place on edge
  const edge = A.edge = new Map();                                            // site name -> game hour it calms down
  let edgeT = 0;
  function onEdge(dt) {
    const foes = F.foes; if ((edgeT -= dt) > 0) return; edgeT = 1;
    for (const e of foes.list) if (e.alive && e.site && (e.state === 'combat' || e.state === 'search')) edge.set(e.site.name || e.site, F.absH + 4);
    for (const e of foes.list) {
      if (!e.alive || !e.site) continue;
      const until = edge.get(e.site.name || e.site) || 0, on = until > F.absH;
      e.edgeK = on ? 1.35 : 1;
      if (on) {
        // nobody sleeps or wanders off on his own business: everyone is at a post, watching
        if (e.sleep) { e.sleep = false; e.aw = Math.max(e.aw || 0, 0.3); }
        if (e.state === 'routine') { e.state = 'post'; e.wasRoutine = true; }
      } else if (e.wasRoutine && e.state === 'post') { e.wasRoutine = false; e.state = e.base || 'post'; }
    }
    for (const [k, t] of edge) if (t < F.absH) edge.delete(k);
  }

  A._t = { tracking: () => tracking(1), searches: () => searches(1) };
  A.tick = function (dt) {
    if (!F.world || !F.me || F.state !== 'play') return;
    printsTick(dt);
    if (!auth() || !F.foes) return;
    callouts(dt); nades(dt); medics(dt); searches(dt); tracking(dt); onEdge(dt);
    for (const e of F.foes.list) if (e.medic && (!e.alive || e.state !== 'combat')) endHelp(e);
  };
})(window.G);
