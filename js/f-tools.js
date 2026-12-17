'use strict';
// Greyline, Forgotten - (0.15) four tools.
//   Grappling line (E): aim at a roof edge, the top of a wall or a cliff top within 22 m; the hook catches and you go
//     up the line. A little noise.
//   Lockpicks: with them in your pack, hold F at a locked door to pick it, quietly but slowly (tap F still kicks it).
//     A steel door takes twice as long. Now and then one snaps.
//   Radio scanner: carried in your pack, it picks up their radios and tells you when a patrol, a truck or a patrol
//     boat comes within half a kilometre, and which way.
//   Flares (J): fired where you look, it lights the ground where it comes down for a minute and marks the spot for
//     the whole squad. Everyone near sees it, the enemy too.
(function (G) {
  const F = G.F, N = G.Net, T = F.tools = {};
  const toast = (t, s) => { if (F.hud) F.hud.toast(t, s || 3); };
  const snd = (k, pos, g, o) => { const R = G.Audio && G.Audio.rec; if (G.Audio && G.Audio.ok && R && R.play && R.play(k, pos, g, o)) return true; return false; };
  const compass = (dx, dz) => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(((Math.atan2(dx, -dz) + 6.2832) % 6.2832) / 0.7854) % 8];

  Object.assign(F.ITEMS, {
    grapple: { n: 'Grappling line', st: 1, w: 45, d: 'Press E (or your own key) looking at a roof edge, the top of a wall or a cliff top within 22 metres: the hook catches and you climb the line. A workbench makes one.' },
    lockpick: { n: 'Lockpicks', st: 5, w: 14, d: 'With these in your pack, hold F at a locked door to pick the lock: quiet, but slow (twice as slow on a steel door). Now and then one snaps. Tap F still kicks the door in.' },
    scanner: { n: 'Radio scanner', st: 1, w: 70, d: 'Carried in your pack, it listens to their radios: it tells you when a patrol, a truck or a patrol boat comes within half a kilometre, and which way.' },
    flare: { n: 'Flare', st: 6, w: 9, d: 'Press J (or your own key) to fire one where you look. It lights the ground where it lands for a minute and marks the spot for the squad. They will see it too.' }
  });

  // ---------------------------------------------------------------- the grappling line
  T.gr = null;
  T.grapple = function () {
    const me = F.me, c = F.ctl, w = F.world; if (!me || me.out || me.downed || me.veh >= 0 || F.uiOpen || T.gr || c.swimming || c.onLadder >= 0 || c.mantle) return;
    if (F.packCount('grapple') <= 0) { toast('You have no grappling line. A workbench makes one out of scrap and car parts.', 3); return; }
    const cp = Math.cos(c.pitch), dx = Math.sin(c.yaw) * cp, dy = Math.sin(c.pitch), dz = -Math.cos(c.yaw) * cp, ex = c.x, ey = c.eyeY(), ez = c.z;
    let hit = null;
    for (let t = 0.8; t <= 22; t += 0.2) { const x = ex + dx * t, y = ey + dy * t, z = ez + dz * t; if (y < w.heightAt(x, z) || (F.blocked && F.blocked(x, z, y - 0.05, y + 0.05, 0.04))) { hit = { x, y, z }; break; } }
    if (!hit) { toast('Nothing in reach of the hook (22 m).', 1.6); return; }
    // what it catches on: just past where it struck, the top of whatever it is, with room to stand
    const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw); let top = null;
    for (const push of [0.35, 0.7, 1.1, 1.6]) {
      const x = hit.x + fx * push, z = hit.z + fz * push, y = w.floorAt(x, z, hit.y + 2.4);
      if (y > hit.y - 0.7 && y > c.y + 1.4 && w.waterAt(x, z) < y - 0.2 && !(F.blocked && F.blocked(x, z, y + 0.2, y + 1.75, 0.28))) { top = { x, y, z }; break; }
    }
    if (!top) { toast('The hook finds nothing to catch on there. Aim at the top edge of a roof, a wall or a cliff.', 2.5); return; }
    const L = Math.hypot(top.x - c.x, top.y - c.y, top.z - c.z);
    T.gr = { x0: c.x, y0: c.y, z0: c.z, x: top.x, y: top.y, z: top.z, t: -0.35, T: 0.7 + L / 5.5 };
    if (F.phys) F.phys.act('tie', 0.5);
    if (!snd('t_grapple', [hit.x, hit.y, hit.z], 0.8) && G.Audio.ok) G.Audio.thud(hit.x, hit.y, hit.z, 0.5);
    if (F.foes && F.auth()) F.foes.noise(hit.x, hit.z, 20);
  };
  function grTick(dt) {
    const g = T.gr, c = F.ctl, me = F.me; if (!g) return;
    if (!me || me.out || me.downed || me.veh >= 0) { T.gr = null; return; }
    g.t += dt; if (g.t < 0) return;                                   // the hook in the air
    if (!g.rope) { g.rope = 1; g.rt = 0.2; snd('t_hook', [g.x, g.y, g.z], 0.7); snd('v_effort', null, 0.25); }
    if ((g.rt -= dt) <= 0) { g.rt = 0.42; snd('t_rope', null, 0.4); }
    const u = Math.min(1, g.t / g.T), up = Math.min(1, u * 1.35), side = u < 0.55 ? u * 0.25 : 0.14 + (u - 0.55) / 0.45 * 0.86;
    c.x = g.x0 + (g.x - g.x0) * side; c.z = g.z0 + (g.z - g.z0) * side; c.y = g.y0 + (g.y + 0.25 - g.y0) * up;
    c.vx = c.vy = c.vz = 0;
    if (u >= 1) { c.x = g.x; c.z = g.z; c.y = F.world.floorAt(g.x, g.z, g.y + 0.6); T.gr = null; if (F.phys) F.phys.act('swap', 0.3); }
  }

  // ---------------------------------------------------------------- lockpicks
  let pkT = 0, pkHold = 0, pkDoor = null, pkClick = 0;
  const quietOpen = d => { const w = F.world, i = w.doors.indexOf(d); if (F.auth()) { d.locked = false; G.setDoor(w, d, true, { by: F.me }); N.send('dkx', [i]); } else N.send('dpq', [i]); };
  N.on('dpq', (m, from) => { if (!N.isHost() || !m) return; const w = F.world, d = w.doors[m[0] | 0]; if (!d || d.sealed) return; if (d.locked) { d.locked = false; G.setDoor(w, d, true, { by: F.byId(from) || F.me }); } N.send('dkx', [m[0]]); });
  T.pick = function (d, dt, held) {
    if (!d || !d.locked || d.sealed || F.packCount('lockpick') <= 0) return false;
    const steel = F.phys.steel(d), need = steel ? 12 : 6;
    // a steel door when you carry a breach charge: standing, you set the charge; crouched, you pick the lock quietly
    if (steel && F.packCount('breach') > 0 && !F.ctl.stance) return false;
    if (d !== pkDoor) { pkDoor = d; pkT = 0; pkHold = 0; }
    F.prompt = steel ? 'Hold <b>F</b> to pick the steel door\'s lock (quiet, slow)' + (F.packCount('breach') > 0 ? ' · stand up to set a breach charge' : '') : 'Hold <b>F</b> to pick the lock (quiet, slow) · tap <b>F</b> to kick it in (loud)';
    if (held) {
      pkHold += dt; if (pkHold < 0.3) return true;
      pkT += dt; F.progress = Math.min(1, pkT / need); F.handsBusy = true; if (F.phys) F.phys.act('pick', 0.8);
      if ((pkClick -= dt) <= 0) { pkClick = 0.7 + Math.random() * 0.6; snd('t_lock', [d.x, d.y + 1, d.z], 0.35); }
      if (pkT >= need) {
        pkT = 0; pkHold = 0; quietOpen(d); snd('t_lock2', [d.x, d.y + 1, d.z], 0.5);
        if (Math.random() < 0.2 && F.packTake('lockpick', 1)) toast('The lock gives. One of the picks snapped.', 2.5); else toast('The lock gives.', 1.8);
      }
    } else {
      if (pkHold > 0 && pkHold < 0.3 && !steel) F.phys.kickDoor(d);
      pkHold = 0; if (pkT > 0) pkT = Math.max(0, pkT - dt * 0.5);      // (let go and the pins start to drop back)
    }
    return true;
  };
  { const br0 = F.phys && F.phys.breach; if (br0) F.phys.breach = function (d, dt, held) { if (T.pick(d, dt, held)) return true; return br0.apply(this, arguments); }; }

  // ---------------------------------------------------------------- the radio scanner
  const heard = new Map(); let scanT = 2;
  function scanTick(dt) {
    if ((scanT -= dt) > 0) return; scanT = 3;
    const me = F.me; if (!me || me.out || F.packCount('scanner') <= 0) return;
    const now = F.clock, say = [], fresh = k => { const t = heard.get(k); if (t !== undefined && now - t < 120) return false; heard.set(k, now); return true; };
    const tell = (x, z, what) => { const d = Math.hypot(x - me.x, z - me.z); say.push(what + ', ' + Math.max(50, Math.round(d / 50) * 50) + ' m to the ' + compass(x - me.x, z - me.z)); };
    if (F.veh) for (const V of F.veh.list) {
      if (V.driver !== 'ai' || V.burnt || V.hp <= 0) continue; const d = Math.hypot(V.x - me.x, V.z - me.z); if (d > 520 || !fresh(V)) continue;
      tell(V.x, V.z, V.def.boat ? 'A patrol boat' : 'A truck');
    }
    if (F.foes) for (const e of F.foes.list) {
      if (!e.alive || e.role !== 'patrol' || e.lead || e.state !== 'patrol') continue; const d = Math.hypot(e.x - me.x, e.z - me.z); if (d > 480 || d < 40 || !fresh(e)) continue;
      tell(e.x, e.z, 'A patrol on foot');
    }
    if (!say.length) return;
    snd('t_radio', null, 0.3, { dur: 0.7 }); snd('t_squelch', null, 0.4);
    toast('Scanner: ' + say.slice(0, 2).join('. ') + '.', 4);
  }

  // ---------------------------------------------------------------- flares
  const FL = [];
  T.flares = () => FL;
  function spawnFlare(n, mine) {
    const w = F.world; if (!w) return;
    const L = { kind: 'flare', x: n[0], y: n[1], z: n[2], rad: 38, ph: Math.random() * 6.28, k: 1 };
    w.lights.push(L); FL.push({ x: n[0], y: n[1], z: n[2], vx: n[3], vy: n[4], vz: n[5], air: 1, t: 0, L, mine });
    snd('t_flaregun', [n[0], n[1], n[2]], 0.5, { dur: 1.4 });
  }
  T.flare = function () {
    const me = F.me, c = F.ctl; if (!me || me.out || me.downed || F.uiOpen) return;
    if (F.clock < (T.flCd || 0)) return;
    if (F.packCount('flare') <= 0) { toast('No flares. They turn up in crates, the workbench makes them, and Marta and Iver sell them.', 2.5); return; }
    F.packTake('flare', 1); T.flCd = F.clock + 1.2;
    const cp = Math.cos(c.pitch + 0.12), sp = Math.sin(c.pitch + 0.12), ey = me.veh >= 0 ? (F.veh.list[me.veh].y + F.veh.list[me.veh].def.eye) : c.eyeY();
    const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw), v = 34;
    const ox = me.veh >= 0 ? me.x : c.x, oz = me.veh >= 0 ? me.z : c.z, n = [ox + fx * 0.5, ey, oz + fz * 0.5, fx * cp * v, sp * v + 4, fz * cp * v];
    spawnFlare(n, true); if (F.phys) F.phys.act('throw', 0.4);
    const m = n.map(q => Math.round(q * 100)); if (N.mode === 'guest') N.send('flq', m); else N.send('flx', m);
  };
  N.on('flq', (m, from) => { if (!N.isHost() || !m) return; N.sendBut(from, 'flx', m); spawnFlare(m.map(q => q / 100), false); });
  N.on('flx', m => { if (N.mode === 'guest' && m && F.live()) spawnFlare(m.map(q => q / 100), false); });
  function flareTick(dt) {
    const w = F.world; if (!w) return;
    for (let i = FL.length - 1; i >= 0; i--) {
      const f = FL[i]; f.t += dt;
      if (f.air) {
        for (let s = 0; s < 3; s++) {
          const h = dt / 3; f.vy -= 7.5 * h; f.vx *= 1 - 0.15 * h; f.vz *= 1 - 0.15 * h;
          const nx = f.x + f.vx * h, ny = f.y + f.vy * h, nz = f.z + f.vz * h, g = w.heightAt(nx, nz), wl = w.waterAt(nx, nz);
          if (ny < Math.max(g, wl) + 0.05 || (F.blocked && F.blocked(nx, nz, ny - 0.05, ny + 0.05, 0.05)) || f.t > 14) {
            f.air = 0; f.t = 0; f.x = nx; f.z = nz; f.y = Math.max(w.floorAt(nx, nz, ny + 0.5), wl); f.wet = wl > g + 0.05;
            f.L.rad = 32; snd('t_flare', [f.x, f.y, f.z], 0.55, { dur: 6 });
            if (f.mine) F.ping(f.x, f.y + 0.2, f.z);
            if (F.auth() && F.foes) F.foes.noise(f.x, f.z, 110);
            break;
          }
          f.x = nx; f.y = ny; f.z = nz;
        }
        if (Math.random() < dt * 30) F.fx.puff(f.x, f.y, f.z, 1, 0.6);
      } else {
        const life = f.wet ? 25 : 60; f.L.k = Math.min(1, (life - f.t) / 8);
        if (Math.random() < dt * 6) F.fx.puff(f.x + (Math.random() - 0.5) * 0.2, f.y + 0.2, f.z + (Math.random() - 0.5) * 0.2, 1, 1.2);
        if (f.t > life) { f.L.dead = true; const j = w.lights.indexOf(f.L); if (j >= 0) w.lights.splice(j, 1); FL.splice(i, 1); continue; }
      }
      f.L.x = f.x; f.L.y = f.y + (f.air ? 0 : 0.25); f.L.z = f.z;
    }
  }

  // every frame, after you have moved (chained after the other after-move work in f-phys.js)
  T.tick = function (dt) { grTick(dt); scanTick(dt); flareTick(dt); };
  { const P = F.phys; if (P && P.tick) { const t0 = P.tick; P.tick = function (dt) { t0.call(this, dt); T.tick(dt); }; } }
  T.reset = () => { T.gr = null; for (const f of FL) f.L.dead = true; FL.length = 0; heard.clear(); };
})(window.G);
