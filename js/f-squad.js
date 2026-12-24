'use strict';
// Greyline, Forgotten - the squad: who is in the game, where each of them is, what each of them fires, going down
// and being helped up, and the chat, radio calls and pings between them.
//
// Who decides what: each player's own machine decides where that player is and how much health they have. The host
// decides everything else (the smugglers, the car's damage, doors, the time of day) and passes everyone's news on.
(function (G) {
  const N = G.Net, { clamp, lerp } = G, Fg = G.Figure;
  const F = G.F = {
    VERSION: '0.26.0', squad: [], me: null, ctl: null, ars: null, state: 'title', cfg: { ff: 0, diff: 1 }, fill: { p: 1, n: 0, diff: 1, gen: 1 }, absH: 9, clock: 0, dev: false, half: false, get godly() { return this.dev && !this.half; },
    pings: [], bubbles: [], myShots: [], foeShots: [], REMOTE: { remote: true }, bandages: 3
  };
  const WIDS = F.WIDS = G.WEAPONS.map(d => d.id);
  const nowS = () => performance.now() / 1000, LAG = 0.13;
  const wrap = a => { a %= 6.283185307; return a > 3.141592654 ? a - 6.283185307 : a < -3.141592654 ? a + 6.283185307 : a; };
  F.BLEED = 75; F.REVIVE = 4; F.FFK = [0, 0.35, 1];

  // ---- the people in the game
  F.live = () => F.state === 'play' || F.state === 'menu';
  // (0.16.1) a guest holds the squad's world from the moment the host's full picture is in, even while the ground
  // round it is still being made: from then on what changes in that world must not be thrown away
  F.synced = () => F.live() || (N.mode === 'guest' && !!F.gotFull);       // in the game (the menu does not stop it)
  F.codeText = c => (c && c.length === 6 ? c.slice(0, 3) + ' ' + c.slice(3) : c || '');      // a room code as it is shown: 482 913
  F.mkPlayer = function (id, name) {
    const e = {
      id, name: String(name || 'Player').slice(0, 14), here: false, local: false, look: {}, kit: null, wi: -1, gun: null, extra: null, def: null,
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, stance: 0, eye: 1.7, onGround: true, sprinting: false, swimming: false, ads: 0, light: false,
      hp: 100, downed: false, out: false, dead: false, bleed: 0, veh: -1, seat: -1, aw: 0, hot: 0, seen: 0, ph: 0, buf: [], P: {}, raw: null, fresh: 0,
      // (the smugglers' code asks a person these, as it used to ask the one player)
      onLadder: -1, mantle: null, fly: false, depth: 0, stamina: 100, headlights: false,
      eyeY() { return this.y + this.eye; }
    };
    F.setLook(e, {}, WIDS.indexOf('kr74'));
    return e;
  };
  F.setGun = function (e, wi) {
    const d = G.WEAPON_BY_ID[WIDS[wi]] || G.WEAPON_BY_ID.kr74; e.wi = wi; e.def = d; e.gun = G.tpGun(d.model); e.extra = d.model.tpx || null;
  };
  F.setLook = function (e, look, wi) { e.look = look || {}; e.kit = Fg.playerKit({ look: e.look }); F.setGun(e, wi); };
  F.byId = id => F.squad.find(e => e.id === id) || null;
  F.others = () => F.squad.filter(e => e.here && !e.local);
  F.nameOf = id => { const e = F.byId(id); return e ? e.name : 'Someone'; };

  // ---- one player's state as a short row of whole numbers, and back again
  F.pack = e => [Math.round(e.x * 100), Math.round(e.y * 100), Math.round(e.z * 100), Math.round(e.yaw * 1000), Math.round(e.pitch * 1000),
    (e.stance & 3) | (e.sprinting ? 4 : 0) | (e.onGround ? 8 : 0) | (e.downed ? 16 : 0) | (e.ads > 0.5 ? 32 : 0) | (e.light ? 64 : 0) | (e.swimming ? 128 : 0) | (e.out ? 256 : 0),
    Math.round(e.eye * 100), Math.round(Math.max(0, e.hp)), e.wi, Math.round(e.bleed)];
  // News of someone else has come in: keep it with the time it came, and take the things that do not need smoothing.
  F.feed = function (e, a) {
    const t = nowS(), B = e.buf;
    B.push({ t, x: a[0] / 100, y: a[1] / 100, z: a[2] / 100, yaw: a[3] / 1000, pitch: a[4] / 1000, eye: a[6] / 100 });
    if (B.length > 10) B.shift();
    const f = a[5], wasDown = e.downed;
    e.stance = f & 3; e.sprinting = !!(f & 4); e.onGround = !!(f & 8); e.downed = !!(f & 16); e.ads = f & 32 ? 1 : 0; e.light = !!(f & 64); e.swimming = !!(f & 128); e.out = !!(f & 256);
    e.hp = a[7]; if (a[8] !== e.wi) F.setGun(e, a[8]); e.bleed = a[9]; e.dead = e.downed || e.out; e.raw = a; e.fresh = t;
    if (e.downed && !wasDown && F.hud) { F.hud.toast(e.name + ' is down. Get to them and hold F to help them up.', 5); F.hud.line(null, e.name + ' is down.'); }
  };
  // Where someone else is right now: a moment behind the news, so they move smoothly between one report and the next.
  F.interp = function (e, dt) {
    const B = e.buf, n = B.length; if (!n) return;
    const t = nowS() - LAG; let j = 0; while (j < n && B[j].t < t) j++;
    let x, y, z, yaw, pitch, eye;
    if (j === 0 || j === n) { const s = B[j === 0 ? 0 : n - 1]; x = s.x; y = s.y; z = s.z; yaw = s.yaw; pitch = s.pitch; eye = s.eye; }
    else { const a = B[j - 1], b = B[j], k = (t - a.t) / Math.max(1e-3, b.t - a.t); x = lerp(a.x, b.x, k); y = lerp(a.y, b.y, k); z = lerp(a.z, b.z, k); yaw = a.yaw + wrap(b.yaw - a.yaw) * k; pitch = lerp(a.pitch, b.pitch, k); eye = lerp(a.eye, b.eye, k); }
    const dx = x - e.x, dz = z - e.z, far = dx * dx + dz * dz > 64 || dt <= 0;
    if (far) { e.vx = e.vz = 0; } else { e.vx += (dx / dt - e.vx) * 0.35; e.vz += (dz / dt - e.vz) * 0.35; }
    e.vy = 0; e.x = x; e.y = y; e.z = z; e.yaw = yaw; e.pitch = pitch; e.eye = eye;
    const sp = Math.hypot(e.vx, e.vz); if (sp > 0.3) e.ph += dt * (4.5 + sp * 1.25);
  };

  // ---- drawing the others (your own body is drawn by the main loop)
  F.pose = function (e, t) {
    const P = e.P, sp = Math.hypot(e.vx, e.vz);
    P.sit = 0; P.fp = false; P.noHead = false; P.dead = 0; P.alert = 1; P.carry = 0; P.hands = P.feet = null; P.headYaw = 0; P.flinch = 0; P.t = t; P.seed = 3 + e.id * 7; P.handTurn = 0; P.wheelTurn = 0;
    P.gun = e.gun; P.extra = e.extra; P.ph = e.ph; P.walk = e.onGround ? Math.min(1, sp / 1.5) : 0; P.run = e.sprinting ? 1 : 0;
    P.lie = e.downed ? 1 : e.stance === 2 ? clamp((1.1 - e.eye) / 0.6, 0, 1) : 0; P.crouch = P.lie ? 0 : clamp((1.7 - e.eye) / 0.6, 0, 1);
    P.aim = e.downed ? 0 : Math.max(e.ads, 0.25); P.aimPitch = e.pitch; P.lean = 0;
    if (F.phys) F.phys.actPose(e, P);
    return P;
  };
  // Someone swimming or wading. swim: draw only them (on their own, before the water, so it covers what is under it), or only the rest.
  F.inWater = e => e.veh < 0 && (e.swimming || e.y < F.world.waterAt(e.x, e.z) - 0.1);
  F.writeOthers = function (mb, cam, swim) {
    const veh = F.veh;
    for (const e of F.squad) {
      if (!e.here || e.local || e.out || !e.buf.length) continue;
      if (F.inWater(e) !== !!swim) continue;
      const d = Math.hypot(e.x - cam.x, e.z - cam.z), lo = d > 60;
      if (e.veh >= 0 && veh && veh.list[e.veh]) { const V = veh.list[e.veh], seats = V.def.model.seats || [V.def.seat]; veh.basis(V); if (F.standSeat(V, e.seat)) { const p = F.seatPos(V, e.seat, 0), P = F.pose(e, F.clock); P.walk = P.run = 0; P.crouch = 0; P.lie = 0; Fg.write(mb, e.kit, p[0], p[1], p[2], e.yaw, P, lo); continue; } let st = seats[e.seat] || seats[0]; const a = e.act; if (a && a.k === 'getin' && !V.def.two && !V.def.boat) { const u = clamp((F.clock - a.t) / a.dur, 0, 1); st = [st[0] + (st[0] >= 0 ? 1 : -1) * (1 - u) * 0.85, st[1]]; } veh.sit(mb, V, st, e.kit, e.seat === 0, e.seat === 0 ? null : e.gun, lo, false); continue; }
      const P = F.pose(e, F.clock), up = e.swimming ? F.phys.swimPose(e, P) : 0, back = 1.45 * P.lie;
      if (e.swimming && lo === false && e._swK > 0.5 && e.y + 1.5 > F.world.waterAt(e.x, e.z) - 0.6) F.phys.spray(mb, e.x, e.y + 1.52, e.z, e.yaw, e.ph * 0.5 / (Math.PI * 2) % 1, 0);
      Fg.write(mb, e.kit, e.x - Math.sin(e.yaw) * back, e.y + up, e.z + Math.cos(e.yaw) * back, e.yaw, P, lo);
    }
  };

  // ---- shots. Each machine works out what its own player's bullets hit; everyone else is sent the shot so they see
  // and hear it (and, with friendly fire on, can be hit by it).
  F.hookArsenal = function (ars) {
    const sp0 = ars.spawn.bind(ars); F.rawSpawn = sp0;
    ars.spawn = function (x, y, z, dx, dy, dz, v, drag, dmg, owner, fac, by) {
      const b = sp0(x, y, z, dx, dy, dz, v, drag, dmg, owner, fac, by);
      if (N.peers.size) {
        const row = [Math.round(x * 100), Math.round(y * 100), Math.round(z * 100), Math.round(dx * 10000), Math.round(dy * 10000), Math.round(dz * 10000), Math.round(v), Math.round(drag * 1000), Math.round(dmg)];
        if (owner === 0) F.myShots.push(row);
      }
      if (owner === 0 && F.me && F.me.veh >= 0 && F.veh) b.noV = F.veh.list[F.me.veh];
      return b;
    };
  };
  // Once a frame, after the guns have been worked: tell the others what was fired.
  F.flushShots = function () {
    const ars = F.ars, me = F.me;
    if (F.myShots.length) {
      const m = [me.wi, ars.slot.sup ? 1 : 0, Math.round(ars.noiseR), F.myShots]; F.myShots = [];
      if (N.isHost()) N.send('shx', [0, m]); else N.send('sh', m);
    }
  };
  function replay(pid, m) {
    const e = F.byId(pid), A = G.Audio, k = F.FFK[F.cfg.ff] || 0, d = G.WEAPON_BY_ID[WIDS[m[0]]], V = e && e.veh >= 0 && F.veh ? F.veh.list[e.veh] : null;
    for (const r of m[3]) {
      const b = F.rawSpawn(r[0] / 100, r[1] / 100, r[2] / 100, r[3] / 10000, r[4] / 10000, r[5] / 10000, r[6], r[7] / 1000, r[8], k ? 1 : -1, 0, F.REMOTE);
      b.pid = pid; if (k) b.ff = k; if (V) b.noV = V;
    }
    const r = m[3][0]; if (!r || !d) return;
    const x = r[0] / 100, y = r[1] / 100, z = r[2] / 100;
    if (!m[1]) {
      if (A.ok) A.enemyShot(x, y, z, !!d.model.pistol, /Shotgun|Grenade/.test(d.group) ? 'shotgun' : /Sub/.test(d.group) ? 'smg' : /Machine/.test(d.group) ? 'mg' : /Marksman|Sniper/.test(d.group) ? 'dmr' : d.model.pistol ? 'pistol' : 'carbine');
      if (F.fx) F.fx.flash = { x: x + r[3] / 10000 * 0.5, y: y + r[4] / 10000 * 0.5, z: z + r[5] / 10000 * 0.5, t: 0.05 };
    } else if (A.ok && F.me && Math.hypot(x - F.me.x, z - F.me.z) < 45) A.thud(x, y, z, 0.25);
    if (e) { e.ads = Math.max(e.ads, 0.6); if (!m[1]) { e.flash = true; setTimeout(() => { e.flash = false; }, 90); } }
  }
  N.on('sh', (m, from) => {                                         // host: a guest fired
    if (!N.isHost() || !m || !m[3] || m[3].length > 16) return;
    N.sendBut(from, 'shx', [from, m]); replay(from, m);
    const e = F.byId(from); if (e && F.foes) { F.foes.noise(e.x, e.z, clamp(m[2], 0, 400) * (1 - 0.4 * (F.weather ? F.weather.mask : 0))); if (F.cover) F.cover.shot(e); }
    if (e && m[2] > 100 && F.wildScare) F.wildScare(e.x, e.z, 170);
    if (e && F.shotNear) F.shotNear(e.x, e.z, m[2]);
  });
  N.on('shx', m => { if (N.mode === 'guest' && m[0] !== N.me && F.live()) replay(m[0], m[1]); });

  // ---- being hit, going down, bleeding out, being helped up
  F.hurt = function (dmg, fromX, fromZ, cause, b) {
    const me = F.me; if (!me || me.downed || me.out || F.state !== 'play' || F.godly) return;
    if (F.half) dmg = Math.min(dmg * 0.5, me.hp - 1);                  // (half power: half the harm, and never down)
    if (b && b.ff !== undefined) dmg *= b.ff;
    if (dmg <= 0) return;
    me.hp -= dmg; if (G.Audio.ok) G.Audio.hurt(); if (F.hud) F.hud.hit(fromX, fromZ);
    F.cancelBusy && F.cancelBusy();
    if (me.hp <= 0) F.goDown(b && b.pid !== undefined ? F.nameOf(b.pid) : null);
  };
  F.goDown = function (byFriend) {
    const me = F.me, c = F.ctl; me.hp = 0; me.downed = true; me.bleed = F.BLEED; me.dead = true;
    if (F.leaveSeat) F.leaveSeat(true);
    c.stance = 2; c.mantle = null; c.onLadder = -1; c.sprinting = false;
    if (F.ars) { const i = F.ars.slots.findIndex(s => s.def.model.pistol); if (i >= 0 && F.ars.cur !== i) { F.ars.swT = 0; F.ars.select(i); } }
    if (F.hud) F.hud.line(null, 'You are down' + (byFriend ? ' (hit by ' + byFriend + ').' : '.'));
  };
  // Stand at a safehouse, in front of its door (each player has a place of their own there).
  F.placeAt = function (at) {
    const me = F.me, c = F.ctl, L = F.world.spots.safehouses, S = L[at] || L[0], sp = S.spawns[me.id % S.spawns.length] || S;
    c.x = sp.x; c.z = sp.z; c.y = F.world.floorAt(c.x, c.z, F.world.heightAt(c.x, c.z) + 3); c.vx = c.vy = c.vz = 0; c.yaw = sp.yaw !== undefined ? sp.yaw : S.face || 0; c.pitch = 0; c.stance = 0; c.eye = 1.7; c.onGround = true; c.mantle = null; c.onLadder = -1; c.devFly = false;
    me.x = c.x; me.y = c.y; me.z = c.z;                             // (the save made right after a move writes down where you are now)
    return S;
  };
  // Come round at a safehouse the squad has found: the one given, or the nearest. A % in why is put as its name.
  F.respawn = function (why, at) {
    const me = F.me;
    if (F.leaveSeat) F.leaveSeat(true);
    const S = F.placeAt(at === undefined ? F.nearSafe(me.x, me.z) : at);
    me.hp = 100; me.downed = false; me.out = false; me.dead = false; me.bleed = 0; F.bandages = Math.max(F.bandages, 2); F.outT = 0;
    if (F.ars) for (const s of F.ars.slots) if (!s.def.rare) { s.mag = s.def.mag; s.reserve = Math.max(s.reserve, s.def.mag * 2); }
    if (why && F.hud) F.hud.toast(why.replace('%', 'the ' + S.name), 5);
  };
  // Run every frame for your own player.
  let wipeT = 0;
  F.squadTick = function (dt) {
    const me = F.me;
    if (me.downed) { me.bleed -= dt; if (me.bleed <= 0) { me.downed = false; me.out = true; me.dead = true; F.outT = 4; if (F.hud) F.hud.line(null, 'You bled out.'); if (F.losePack) F.losePack(); } }
    else if (me.out) { F.outT -= dt; if (F.outT <= 0) F.respawn('You bled out. You come round at %.'); }
    // Everyone down at once: nobody is left to help. The host calls it and the squad regroups at the nearest safehouse it has found.
    if (N.mode !== 'guest') {
      const live = F.squad.filter(e => e.here), allDown = live.length > 0 && live.every(e => e.downed || e.out) && live.some(e => e.downed);
      wipeT = allDown ? wipeT + dt : 0;
      if (wipeT > (live.length > 1 ? 3 : 4) && F.raid.on) { wipeT = 0; F.raid.wiped(); }
      else if (wipeT > (live.length > 1 ? 3 : 4)) { wipeT = 0; let cx = 0, cz = 0; for (const e of live) { cx += e.x / live.length; cz += e.z / live.length; } const at = F.nearSafe(cx, cz); N.send('wipe', at); F.wiped(live.length > 1, at); }
    }
    for (let i = F.pings.length - 1; i >= 0; i--) if ((F.pings[i].t -= dt) <= 0) F.pings.splice(i, 1);
    for (let i = F.bubbles.length - 1; i >= 0; i--) if ((F.bubbles[i].t -= dt) <= 0) F.bubbles.splice(i, 1);
  };
  F.wiped = function (many, at) { if (F.losePack && F.me && (F.me.downed || F.me.out)) F.losePack(); F.respawn(many ? 'The whole squad went down. You regroup at %.' : 'You went down with nobody to help. You come round at %.', at); if (F.foes && F.foes.calm) F.foes.calm(); };
  N.on('wipe', at => { if (N.mode === 'guest' && F.live()) F.wiped(true, at | 0); });
  // Helping someone up: asked of the host, who tells the person on the ground.
  // (shot: a revive shot was used, so they get up in better shape)
  // (0.16.1) only one helper is paid for getting someone up: two finishing together, the host counts the first
  const firstUp = t => { if (!t || !t.downed || (t.upPaid || 0) > F.clock) return false; t.upPaid = F.clock + 3; return true; };
  F.revive = function (e, shot) { shot = shot | 0; if (F.auth() && firstUp(e)) F.perks.give(30, 'Helped a friend up', N.me); if (N.isHost()) N.sendTo(e.id, 'rvd', [N.me, shot]); else N.send('rev', [e.id, shot]); };
  N.on('rev', (m, from) => { if (!N.isHost() || !m) return; if (firstUp(F.byId(m[0] | 0))) F.perks.give(30, 'Helped a friend up', from); if (m[0] === 0) F.revived(from, m[1]); else N.sendTo(m[0] | 0, 'rvd', [from, m[1] | 0]); });
  N.on('rvd', m => { if (N.mode === 'guest' && m) F.revived(m[0], m[1]); });
  F.revived = function (by, shot) {
    const me = F.me; if (!me || !me.downed) return;
    me.downed = false; me.dead = false; me.hp = shot === 2 ? 50 : shot ? 75 : 35; me.bleed = 0; F.ctl.stance = 1;
    if (F.hud) { F.hud.toast(F.nameOf(by) + ' got you back up. Use a bandage (H) when it is safe.', 5); F.hud.line(null, F.nameOf(by) + ' helped ' + me.name + ' up.'); }
    F.say(F.nameOf(by) + ' helped ' + me.name + ' up.', 2);
  };

  // ---- talking: typed chat (0), quick radio calls (1) and plain news lines (2)
  F.CALLS = ['Contact!', 'I need help here!', 'Moving up.', 'Hold here.', 'On me.', 'Going quiet.', 'Thanks.', 'Sorry!'];
  function heard(pid, text, kind) {
    const e = F.byId(pid);
    if (kind === 2) { if (F.hud) F.hud.line(null, text); return; }
    if (F.hud) F.hud.line(e ? e.name : '?', text, kind === 1);
    if (kind === 1 && G.Audio.ok) G.Audio.radio();
    if (e && !e.local) F.bubbles.push({ e, text, t: 4 });
  }
  F.say = function (text, kind) {
    text = String(text || '').slice(0, 120).trim(); if (!text) return; kind = kind | 0;
    if (kind !== 2) heard(N.me, text, kind);
    if (N.isHost()) N.send('chx', [N.me, text, kind]); else N.send('ch', [text, kind]);
  };
  N.on('ch', (m, from) => { if (!N.isHost() || !m) return; const text = String(m[0] || '').slice(0, 120), kind = m[1] | 0; N.sendBut(from, 'chx', [from, text, kind]); heard(from, text, kind); });
  N.on('chx', m => { if (N.mode === 'guest' && m[0] !== N.me) heard(m[0], m[1], m[2]); });
  // A ping: a mark in the world that everyone sees for a few seconds.
  function pinged(pid, x, y, z) { F.pings = F.pings.filter(p => p.pid !== pid); F.pings.push({ pid, x, y, z, t: 14 }); if (G.Audio.ok) G.Audio.ui(); }
  F.ping = function (x, y, z) { pinged(N.me, x, y, z); const m = [Math.round(x), Math.round(y * 10) / 10, Math.round(z)]; if (N.isHost()) N.send('pgx', [N.me, m]); else N.send('pg', m); };
  N.on('pg', (m, from) => { if (!N.isHost() || !m) return; N.sendBut(from, 'pgx', [from, m]); pinged(from, m[0], m[1], m[2]); });
  N.on('pgx', m => { if (N.mode === 'guest' && m[0] !== N.me) pinged(m[0], m[1][0], m[1][1], m[1][2]); });

  // ---- the list of players. The host keeps it and sends it whole whenever it changes.
  F.roster = () => F.squad.map(e => [e.id, e.name, e.look, e.wi, e.here ? 1 : 0]);
  F.sendRoster = function () { if (N.isHost()) N.send('who', F.roster()); if (F.hud) F.hud.roster(); };
  F.applyRoster = function (rows) {
    const keep = [];
    for (const r of rows) {
      r[0] |= 0; let e = F.byId(r[0]);
      if (!e) { e = F.mkPlayer(r[0], r[1]); }
      e.name = r[1]; if (!e.local) { F.setLook(e, r[2], r[3]); e.here = !!r[4]; }
      keep.push(e);
    }
    F.squad = keep; if (F.me && keep.indexOf(F.me) < 0) keep.push(F.me);
    F.squad.sort((a, b) => a.id - b.id); if (F.hud) F.hud.roster();
  };
  N.on('who', rows => { if (N.mode === 'guest' && F.me) F.applyRoster(rows); });
  // The room's rules (friendly fire, difficulty), set by the host.
  F.DIFFN = ['Easy', 'Normal', 'Hard'];
  F.sendCfg = function () { if (N.isHost()) N.send('cfg', F.cfg); };
  N.on('cfg', c => {
    if (N.mode !== 'guest' || !c) return; const was = F.cfg; F.cfg = { ff: c.ff | 0, diff: G.clamp(c.diff | 0, 0, 2) }; if (!F.hud || !F.live()) return;
    if (was.ff !== F.cfg.ff) F.hud.line(null, 'The host set friendly fire to ' + ['off', 'reduced', 'full'][F.cfg.ff] + '.');
  });

  // ---- the steady stream of where everybody is
  // A guest tells the host about itself 20 times a second (and about the car, while it is the one driving).
  F.sendMine = function () {
    const m = [F.pack(F.me)]; const V = F.myCar && F.myCar(); if (V) m.push(F.packCar(V));
    N.send('p', m, false);
  };
  N.on('p', (m, from) => {
    if (!N.isHost()) return; const e = F.byId(from); if (!e || !e.here || !m || !m[0]) return;
    F.feed(e, m[0]); if (m[1] && F.carFromDriver) F.carFromDriver(e, m[1]);
  });
  // The host tells everyone about everyone 15 times a second.
  F.sendAll = function () {
    const P = []; for (const e of F.squad) if (e.here) { const row = e.local ? F.pack(e) : e.raw; if (row) P.push([e.id, row, Math.round(e.aw * 100), Math.round(e.hot * 100), e.seen ? 1 : 0]); }
    N.send('s', [N.time(), Math.round(F.absH * 1000) / 1000, P, F.packCars ? F.packCars() : [], F.packFolk ? F.packFolk() : []], false);
  };
  N.on('s', m => {
    if (N.mode !== 'guest' || F.state !== 'play') return;
    F.absHWant = m[1];
    for (const r of m[2]) {
      const e = F.byId(r[0]); if (!e) continue;
      if (e.local) { e.aw = r[2] / 100; e.hot = r[3] / 100; e.seen = r[4]; } else F.feed(e, r[1]);
    }
    if (F.carsFromHost) F.carsFromHost(m[3]); if (F.folkFromHost) F.folkFromHost(m[4]);
  });
})(window.G);
