'use strict';
// Greyline, Forgotten - the militia over the network. One machine (the host) runs the men; the others (ghosts) are
// sent where each man is ten times a second, and the things that happen once, and only draw them.
// Part of G.Militia (enemies.js holds the rest). Everything that crosses the wire is a plain array of numbers and
// strings, whole numbers wherever it can be (centimetres, hundredths of a radian), to keep it short as JSON.
//
//   host:   a = netSnap(i0, i1)         where men i0..i1-1 are now (the dead are left out, unless afloat and drifting)
//           netEv                       things that happen once: send each entry reliably, then clear the array
//           full = netFull()            everything about every man, for someone who joins late
//           suppress(i)                 a ghost says its player's rounds are cracking past man i
//   ghost:  netApply(a, t)              t = the host's time when a was taken
//           ghostUpdate(dt, renderT, players)      every frame instead of update(); players is optional
//           netEvent(entry)             one entry of the host's netEv
//           netLoad(full, t)
//           hit() calls onGhostHit(i, dmg, head, hy, silent); noise() calls onGhostNoise(x, z, R, quiet);
//           rounds from this machine cracking past a man call onGhostSup(i)
(function (G) {
  const { clamp, CALM, angDiff } = G._mil;
  const STATES = ['post', 'patrol', 'follow', 'travel', 'return', 'ride', 'routine', 'raid', 'suspect', 'search', 'combat', 'flee', 'down', 'board', 'held', 'brawl', 'runner', 'defend', 'yield'];
  const SI = {}; STATES.forEach((s, i) => { SI[s] = i; });
  const HOW = ['fall', 'crumple', 'thrown', 'pitch', 'slump'], IDLE = ['', 'chat', 'smoke', 'watch', 'stretch'];
  const R = Math.round, cm = v => Math.round(v * 100), STRIDE = 11;
  const rateOf = how => how === 'thrown' ? 1 / 0.45 : how === 'crumple' ? 1 / 0.9 : how === 'slump' ? 1 / 1.2 : 1 / 0.75;
  const idOf = p => p && typeof p.id === 'number' ? p.id : -1;
  G.Militia.NET = { STATES, HOW, IDLE, STRIDE };

  G.addMethods(G.Militia, class {
    // ---------------------------------------------------------------- the host's side
    // What a man is doing, as bits: 1 alive, 2 kneeling, 4 ducked behind cover, 8 weapon up, 16 prone, 32 asleep,
    // 64 sitting (at the fire), 128 wounded on the ground, 256 hands up, 512 bandaging, 1024 hidden (not drawn),
    // 2048 has his player in sight, 4096 scope glinting, 8192 a body afloat.
    netFlags(e) {
      return (e.alive ? 1 : 0) | (e.pw & 1 ? 2 : 0) | (e.pw & 2 ? 4 : 0) | (e.pw & 4 ? 8 : 0) | (e.prone ? 16 : 0) | (e.sleep ? 32 : 0) | (e.sit && e.state === 'routine' ? 64 : 0)
        | (e.wounded ? 128 : 0) | (e.surr ? 256 : 0) | (e.bandT > 0 ? 512 : 0) | (e.hide || (e.riding && !e.gunner) ? 1024 : 0) | (e.vis > 0 ? 2048 : 0) | (e.glint > 0.05 ? 4096 : 0) | (e.floatB ? 8192 : 0) | (e.tied ? 16384 : 0);
    }
    // One man's eleven numbers, added to a:
    //   index, x cm, y cm, z cm, yaw (0..628, hundredths of a radian), speed (tenths of m/s), state (index into STATES),
    //   flags (netFlags), aim pitch (hundredths of a radian; 0 unless his weapon is up), head turn (hundredths of a
    //   radian, only at his post), and (the id of the player he is minding + 1, or 0) + 8 x (awareness in tenths, 0..12).
    netRec(e, a) {
      const yaw = ((e.yaw % 6.2832) + 6.2832) % 6.2832;
      a.push(e.idx, cm(e.x), cm(e.y), cm(e.z), R(yaw * 100), R(clamp(e.speed || 0, 0, 25) * 10), SI[e.state] || 0, this.netFlags(e),
        e.pw & 4 ? R((e.wp || 0) * 100) : 0, e.alive && e.state === 'post' ? R(angDiff(e.look, e.yaw) * 100) : 0, (e.tgt ? idOf(e.tgt) + 1 : 0) + 8 * R(clamp(e.aw || 0, 0, 1.2) * 10));
    }
    // Where men i0..i1-1 are right now (all of them if no range is given), eleven numbers a man, one after another in
    // one flat array. The dead are left out (what becomes of them goes by netEv), unless afloat and drifting; so is
    // the placeholder kept out of sight on a map that has no target.
    // (a freed prisoner who has walked off, e.gone, is still sent, hidden, so guests stop drawing him)
    netSnap(i0, i1) {
      const L = this.list, a = []; i0 = Math.max(0, i0 | 0); i1 = i1 === undefined ? L.length : Math.min(L.length, i1);
      for (let i = i0; i < i1; i++) { const e = L[i]; if ((!e.alive && !e.floatB && !e.gone) || (e.hide && e === this.target)) continue; this.netRec(e, a); }
      return a;
    }
    // Something has happened to a man that the others must be told once (called from the rest of the militia code).
    netNote(k, e, a, b, c, d, f, g, h, i2, j, m, n) {
      if (this.ghost) return;
      const N = this.netEv, i = e.idx; if (N.length > 4000) N.splice(0, 2000);          // (nobody is collecting them)
      switch (k) {
        // hurt and still alive: a = how high the hit was (world y), b = who fired, c = silent, d = head
        case 'h': N.push(['h', i, cm(clamp(a - e.y, -1, 3)), (e.legT === 1.3 ? 1 : 0) | (c ? 2 : 0) | (d ? 4 : 0), idOf(b), R(e.hp), cm(e.stagX || 0), cm(e.stagZ || 0)]); break;
        // killed: the same, and how and where he falls and where his weapon lands
        case 'd': { const q = e.drop; N.push(['d', i, cm(e.x), cm(e.y), cm(e.z), R(e.yaw * 100), Math.max(0, HOW.indexOf(e.dieHow)), e.fall || 1, R((e.tilt || 0) * 1000), (c ? 1 : 0) | (d ? 2 : 0) | (q ? 4 : 0), idOf(b),
          cm(clamp(a - e.y, -1, 3)), cm(e.stagX || 0), cm(e.stagZ || 0), R((e.stagT || 0) * 100), q ? cm(q.x) : 0, q ? cm(q.y) : 0, q ? cm(q.z) : 0, q ? R(q.yaw * 100) : 0]); break; }
        // his body has come to rest
        case 's': { const q = e.drop; N.push(['s', i, cm(e.x), cm(e.y), cm(e.z), R(e.yaw * 100), e.fall || 1, R((e.tilt || 0) * 1000), (e.sunk ? 1 : 0) | (e.floatB ? 2 : 0) | (q && q.gone ? 4 : 0) | (q ? 8 : 0), q ? cm(q.x) : 0, q ? cm(q.y) : 0, q ? cm(q.z) : 0]); break; }
        case 'r': N.push(['r', i, R((e.reloadDur || 2.4) * 100)]); break;           // changing his magazine
        case 'g': N.push(['g', i, R((e.windT || 0.75) * 100)]); break;              // winding up to throw a grenade
        case 'p': N.push(['p', i]); break;                                         // a hand out to push a door
        case 'i': { const I = e.idle; N.push(I ? ['i', i, Math.max(0, IDLE.indexOf(I.k)), R(I.dur * 10), I.mate ? I.mate.idx + 1 : 0] : ['i', i, 0]); break; }      // a smoke, a stretch, a look at his watch, a chat
        // a round fired: a b c = the muzzle, d f g = which way, h = speed, i2 = how it drops, j = damage, m = whose (1 the
        // militia, 2 a firefight between bands), n = the player it was meant for (null: covering fire, or another band)
        case 'f': N.push(['f', i, cm(a), cm(b), cm(c), R(d * 1e4), R(f * 1e4), R(g * 1e4), h, R(i2 * 10), R(j * 10), m, idOf(n)]); break;
      }
    }
    // A sound or a line (see emit in enemies.js) for the other machines: ['e', type, x cm, y cm, z cm] and, for a
    // spoken line, the text and whether it is the other band. Footsteps are worked out on each machine and shots go
    // with the round itself ('f'), so neither is sent here.
    netRelay(o) {
      const t = o.t; if (t === 'step' || t === 'shot' || t === 'officer' || t === 'cops') return;
      const a = ['e', t]; if (o.x !== undefined) { a.push(cm(o.x), cm(o.y || 0), cm(o.z)); if (t === 'say') a.push(o.text, o.fac ? 1 : 0); }
      if (this.netEv.length > 4000) this.netEv.splice(0, 2000); this.netEv.push(a);
    }
    // Everything about every man, for a machine that joins late: [how many men, one array per man in list order].
    //   every man:   x cm, y cm, z cm, yaw, speed, state, flags, aim pitch, head turn, player + awareness (as netRec, without the index), hp
    //   then alive:  idle (index into IDLE, 0 none), idle time so far (tenths s), idle length (tenths s), reload time left, reload length (hundredths s)
    //   or dead:     how (index into HOW), fall (1 / -1), tilt (thousandths rad), deadT (hundredths, 100 = down), bits (1 settled,
    //                2 sunk, 4 afloat, 8 dropped a weapon, 16 it is lost in water), the weapon's x y z cm and yaw
    netFull() {
      const L = this.list, out = [L.length];
      for (const e of L) {
        const r = []; this.netRec(e, r); r.shift(); r.push(R(e.hp));
        if (e.alive) { const I = e.idle; r.push(I ? Math.max(0, IDLE.indexOf(I.k)) : 0, I ? R(I.t * 10) : 0, I ? R(I.dur * 10) : 0, e.reloadT > 0 ? R(e.reloadT * 100) : 0, R((e.reloadDur || 0) * 100)); }
        else { const q = e.drop; r.push(Math.max(0, HOW.indexOf(e.dieHow)), e.fall || 1, R((e.tilt || 0) * 1000), R((e.deadT === undefined ? 1 : e.deadT) * 100), (e.settled ? 1 : 0) | (e.sunk ? 2 : 0) | (e.floatB ? 4 : 0) | (q ? 8 : 0) | (q && q.gone ? 16 : 0), q ? cm(q.x) : 0, q ? cm(q.y) : 0, q ? cm(q.z) : 0, q ? R(q.yaw * 100) : 0); }
        out.push(r);
      }
      return out;
    }
    // A ghost's player has rounds cracking past man i: he keeps his head down, as he would for the host's own player.
    suppress(i, secs) { const e = this.list[i]; if (e && e.alive) e.supT = Math.max(e.supT || 0, secs || 1.6); }

    // ---------------------------------------------------------------- a ghost's side
    // A netSnap array from the host, taken at the host's time t. Kept (a few per man) for ghostUpdate to draw between.
    netApply(a, t) {
      const L = this.list;
      for (let k = 0; k + STRIDE <= a.length; k += STRIDE) {
        const e = L[a[k]]; if (!e) continue; const fl = a[k + 7];
        if (!e.alive && (fl & 1)) continue;                              // late news of a man who has since died
        const B = e.nb || (e.nb = []); if (B.length && t <= B[B.length - 1][0]) continue;          // out of order
        B.push([t, a[k + 1] / 100, a[k + 2] / 100, a[k + 3] / 100, a[k + 4] / 100, a[k + 5] / 10, a[k + 6], fl, a[k + 8] / 100, a[k + 9] / 100, a[k + 10]]);
        if (B.length > 8) B.shift();
      }
    }
    // What a snapshot says a living man is doing, put onto him, and his bearing eased toward it exactly as the host
    // eases it (s = [t, x, y, z, yaw, speed, state, flags, pitch, head, player + awareness]; null = nothing heard yet).
    ghostPose(e, s, dt, players) {
      const fl = s ? s[7] : 0, sp = s ? s[5] : 0;
      if (s) {
        e.state = STATES[s[6]] || 'post'; e.prone = !!(fl & 16); e.sleep = !!(fl & 32); e.sit = fl & 64 ? 1 : 0; e.wounded = !!(fl & 128); e.surr = !!(fl & 256); e.tied = !!(fl & 16384); e.bandT = fl & 512 ? 1 : 0;
        e.hide = !!(fl & 1024); e.vis = fl & 2048 ? 1 : 0; e.pw = (fl >> 1) & 7; e.wp = s[8];
        const ta = s[10], id = (ta & 7) - 1; e.aw = (ta >> 3) / 10; e.tgtId = id; e.tgt = null;
        if (id >= 0 && players) for (const q of players) if (q && q.id === id) { e.tgt = q; break; }
        e.hy = (e.hy || 0) + (s[9] - (e.hy || 0)) * Math.min(1, dt * 10); e.look = e.yaw + e.hy;
      }
      if (e.sniper) e.glint = fl & 4096 ? 1 : Math.max(0, (e.glint || 0) - dt * 2);
      const up = e.wounded && (e.bandT > 0 || e.surr);
      this.carriage(e, dt, sp, CALM[e.state], fl & 2, fl & 4, fl & 8, s ? s[8] : 0, e.sleep || (e.wounded && !up) || e.prone, e.sit && e.state === 'routine');
      e.speed = sp;
    }
    // Every frame on a ghost, instead of update(). renderT = the host's time to show (a little in the past, so there
    // is always a snapshot either side of it). players (optional) = the players this machine knows about, each with id,
    // x, y, z: for footsteps near enough to hear and a sniper's red line; without it every footstep is reported.
    ghostUpdate(dt, renderT, players) {
      this.time = renderT; const P = players || null;
      for (const e of this.list) {
        if (e.markT > 0) e.markT -= dt;
        if (!e.alive) { this.ghostDead(e, dt); continue; }
        if (e.hitT > 0) e.hitT -= dt; if (e.aimT > 0) e.aimT -= dt; if (e.reloadT > 0) e.reloadT -= dt; if (e.clutchT > 0) e.clutchT -= dt; if (e.legT > 0) e.legT -= dt;
        if (e.pushT > 0) e.pushT -= dt; if (e.windT > 0) e.windT -= dt; if (e.mountT > 0) e.mountT -= dt;
        // this machine's own rounds cracking past him (set by the bullet test): the host is told, a couple of times a second at most
        if (e._ss > 0) e._ss -= dt;
        if (e.supT > 0) { if (e.supT > 1.5 && !(e._ss > 0) && this.onGhostSup) { e._ss = 0.5; this.onGhostSup(e.idx); } e.supT -= dt; }
        if (e.idle) { e.idle.t += dt; if (e.idle.t >= e.idle.dur) e.idle = null; }
        if (P) { let nd = 1e9; for (const q of P) if (q && !q.dead) { const dq = Math.hypot(q.x - e.x, q.z - e.z); if (dq < nd) nd = dq; } e.nd = nd; } else e.nd = 0;
        // between the snapshot before renderT and the one after it
        const B = e.nb; let s0 = null, s1 = null, sq = null;          // (sq: the one before s0, when s0 is the latest there is)
        if (B && B.length) {
          while (B.length > 2 && B[1][0] <= renderT) B.shift();
          if (B.length > 1 && B[1][0] <= renderT) { s0 = B[1]; sq = B[0]; } else { s0 = B[0]; s1 = B[0][0] <= renderT ? B[1] || null : null; }
        }
        const ox = e.x, oz = e.z, was = e.speed;
        if (s0) {
          if (s1 && Math.abs(s1[1] - s0[1]) + Math.abs(s1[3] - s0[3]) < 8) { const k = clamp((renderT - s0[0]) / (s1[0] - s0[0] || 1), 0, 1); e.x = s0[1] + (s1[1] - s0[1]) * k; e.y = s0[2] + (s1[2] - s0[2]) * k; e.z = s0[3] + (s1[3] - s0[3]) * k; e.yaw = s0[4] + angDiff(s1[4], s0[4]) * k; }
          else {
            // the next snapshot is late: a man on the move carries on the way he was going for a quarter of a second, then waits
            const span = sq ? s0[0] - sq[0] : 0, k = sq && s0[5] > 0 && span > 0.02 && span < 0.5 && Math.abs(s0[1] - sq[1]) + Math.abs(s0[3] - sq[3]) < 4 ? Math.min(0.25, renderT - s0[0]) / span : 0;
            e.x = s0[1] + (k ? (s0[1] - sq[1]) * k : 0); e.y = s0[2]; e.z = s0[3] + (k ? (s0[3] - sq[3]) * k : 0); e.yaw = s0[4];
          }
        }
        this.ghostPose(e, s0, dt, P);
        // his stride, from how far he really went this frame (as step() does on the host), and a footfall each half stride
        const moved = Math.hypot(e.x - ox, e.z - oz), sp = e.speed;
        if (moved > 1e-4 && moved < 3) { const n = e.ph + moved * (sp > 3 ? 2.6 : 3.8); if (Math.floor(e.ph / Math.PI) !== Math.floor(n / Math.PI) && e.nd < 40) this.ev.push({ t: 'step', x: e.x, y: e.y, z: e.z, run: sp > 3 }); e.ph = n; }
        if (sp === 0 && was > 0) e.ph = Math.round(e.ph / Math.PI) * Math.PI;
      }
    }
    // A dead man on a ghost: he goes down at the pace the way he died sets, slides if he was thrown back, eases onto the
    // place the host says he came to rest, and drifts with the host's body if he is afloat.
    ghostDead(e, dt) {
      if (e.deadT < 1) {
        e.deadT = Math.min(1, e.deadT + dt * (e.deadRate || 1 / 0.75));
        if (e.stagT > 0) { e.stagT -= dt; const k = dt / 0.3, nx = e.x + e.stagX * k, nz = e.z + e.stagZ * k; if (this.nav.free(nx, nz)) { e.x = nx; e.z = nz; } }
      }
      if (e.gT > 0) { const k = Math.min(1, dt / e.gT); e.x += e.gx * k; e.y += e.gy * k; e.z += e.gz * k; e.gx -= e.gx * k; e.gy -= e.gy * k; e.gz -= e.gz * k; e.gT -= dt; }
      if (e.floatB && e.nb && e.nb.length) { const s = e.nb[e.nb.length - 1], k = Math.min(1, dt * 3); e.x += (s[1] - e.x) * k; e.z += (s[3] - e.z) * k; e.y = this.w.waterAt(e.x, e.z) - 0.22 + Math.sin(this.time * 1.3 + e.seed) * 0.03; }
    }
    // Over the next secs seconds, ease a body from where this machine has it to where the host says it is.
    ghostGlide(e, x, y, z, secs) { e.gx = x - e.x; e.gy = y - e.y; e.gz = z - e.z; e.gT = secs; if (Math.abs(e.gx) + Math.abs(e.gz) > 12) { e.x = x; e.y = y; e.z = z; e.gT = 0; } }
    // One entry of the host's netEv.
    netEvent(a) {
      if (!a) return; const k = a[0];
      if (k === 'e') {
        // a sound or a spoken line, onto this machine's own list for the caller to play
        const o = { t: a[1] }; if (a.length > 2) { o.x = a[2] / 100; o.y = a[3] / 100; o.z = a[4] / 100; } if (a[1] === 'say') { o.text = a[5]; o.fac = !!a[6]; }
        this.ev.push(o); return;
      }
      const e = this.list[a[1]]; if (!e) return;
      switch (k) {
        case 'h': {
          if (!e.alive) return;
          const rel = a[2] / 100; e.hitT = 0.35; e.clutchT = 0.9; e.clutchY = clamp(rel, 0.5, 1.5); if (a[3] & 1) e.legT = 1.3; e.hp = a[5];
          this.ghostBlood(e, rel, a[6], a[7], !!(a[3] & 4), a[4]); break;
        }
        case 'd': {
          const how = HOW[a[6]] || 'fall'; e.alive = false; e.hp = 0; e.diedAt = this.time; e.speed = 0; e.sleep = false; e.glint = 0; e.hide = false; e.idle = null; e.hitT = 0.35; e.nb = null; e.settled = false;
          e.yaw = a[5] / 100; e.dieHow = how; e.deadRate = rateOf(how); e.deadT = 0; e.fall = a[7]; e.tilt = a[8] / 1000;
          e.stagX = a[12] / 100; e.stagZ = a[13] / 100; e.stagT = a[14] / 100;
          e.drop = a[9] & 4 ? { x: a[15] / 100, y: a[16] / 100, z: a[17] / 100, yaw: a[18] / 100 } : null;
          this.ghostGlide(e, a[2] / 100, a[3] / 100, a[4] / 100, 0.2);
          this.ghostBlood(e, a[11] / 100, a[12], a[13], !!(a[9] & 2), a[10]); break;
        }
        case 's': {
          if (e.alive) return;
          e.settled = true; e.stagT = 0; e.yaw = a[5] / 100; e.fall = a[6]; e.tilt = a[7] / 1000; e.sunk = !!(a[8] & 1); e.floatB = !!(a[8] & 2);
          if (a[8] & 8) { const q = e.drop || (e.drop = { yaw: 0 }); q.x = a[9] / 100; q.y = a[10] / 100; q.z = a[11] / 100; q.gone = !!(a[8] & 4); }
          this.ghostGlide(e, a[2] / 100, a[3] / 100, a[4] / 100, 0.25); break;
        }
        case 'r': e.reloadT = e.reloadDur = a[2] / 100; break;
        case 'g': e.windT = a[2] / 100; break;
        case 'p': e.pushT = 0.5; break;
        case 'i': e.idle = a[2] ? { k: IDLE[a[2]], t: 0, dur: a[3] / 10, mate: a[4] ? this.list[a[4] - 1] || null : null } : null; break;
        case 'f': {
          // a round: the muzzle smoke, the sound, and (unless ghostShots is off) the round itself in this machine's own
          // arsenal, so it can be seen, heard cracking past and can hit this machine's player
          const x = a[2] / 100, y = a[3] / 100, z = a[4] / 100, v = a[8];
          this.fx.puff(x, y, z, 2, e.sniper ? 1.4 : 1);
          this.ev.push({ t: 'shot', x, y, z, pistol: !!e.kind, gun: e.sniper ? 'dmr' : e.gunName, heavy: !!e.gunner, to: a[12] });
          if (this.ghostShots && this.ars) this.ars.spawn(x, y, z, a[5] / 1e4, a[6] / 1e4, a[7] / 1e4, v, a[9] / 10, a[10] / 10, a[11], e.fac | 0, e);
          break;
        }
      }
    }
    // The red burst where a round struck, on the side it came from: for everyone but the one who fired (who saw it at once).
    ghostBlood(e, rel, sx, sz, head, by) {
      if (by >= 0 && by === this.localId) return;
      const l = Math.hypot(sx, sz) || 1, bx = e.x - sx / l * 0.3, bz = e.z - sz / l * 0.3, hY = e.y + rel;
      this.fx.puff(bx, hY, bz, 5, head ? 1.1 : 0.8); this.fx.puff(bx, hY + 0.1, bz, 5, 0.5);
    }
    // Everything about every man, from the host's netFull(), taken at the host's time t.
    netLoad(full, t) {
      const L = this.list, n = Math.min(L.length, full[0] | 0);
      if (full[0] !== L.length) console.warn('militia: the host has ' + full[0] + ' men, this machine ' + L.length);
      for (let i = 0; i < n; i++) {
        const e = L[i], r = full[i + 1]; if (!r) continue; const fl = r[6];
        e.x = r[0] / 100; e.y = r[1] / 100; e.z = r[2] / 100; e.yaw = r[3] / 100; e.hp = r[10]; e.gT = 0; e.stagT = 0;
        const s = [t, e.x, e.y, e.z, e.yaw, r[4] / 10, r[5], fl, r[7] / 100, r[8] / 100, r[9]];
        if (fl & 1) {
          e.alive = true; e.deadT = undefined; e.drop = null; e.settled = false; e.floatB = false; e.sunk = false; e.nb = [s]; e.hy = s[9];
          this.ghostPose(e, s, 1, null);                              // (a whole second at once: straight to the pose, no easing in)
          e.idle = r[11] ? { k: IDLE[r[11]], t: r[12] / 10, dur: r[13] / 10, mate: null } : null; e.reloadT = r[14] / 100; e.reloadDur = r[15] / 100 || undefined;
        } else {
          const how = HOW[r[11]] || 'fall'; e.alive = false; e.state = STATES[r[5]] || 'post'; e.hide = !!(fl & 1024); e.speed = 0; e.sleep = false; e.glint = 0; e.idle = null; e.diedAt = t;
          e.dieHow = how; e.deadRate = rateOf(how); e.fall = r[12]; e.tilt = r[13] / 1000; e.deadT = r[14] / 100; e.settled = !!(r[15] & 1); e.sunk = !!(r[15] & 2); e.floatB = !!(r[15] & 4);
          e.drop = r[15] & 8 ? { x: r[16] / 100, y: r[17] / 100, z: r[18] / 100, yaw: r[19] / 100, gone: !!(r[15] & 16) } : null; e.nb = e.floatB ? [s] : null;
        }
      }
    }
  });
})(window.G);
