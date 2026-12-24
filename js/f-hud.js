'use strict';
// Greyline, Forgotten - what is on the screen over the picture: health, ammunition, the squad list, name tags,
// chat and radio calls, the map, and the title and squad menus.
(function (G) {
  const N = G.Net, F = G.F, $ = id => document.getElementById(id), H = F.hud = { typing: false, calls: false, mapOpen: false, resting: false };
  const show = (id, on, how) => { $(id).style.display = on ? (how || 'block') : 'none'; };
  const KEY = 'greyline-forgotten-settings';

  // ---- what you chose last time
  const S = F.opts = Object.assign({ name: '', uniform: 'olive', hat: 'beanie', primary: 'kr74', sens: 1, curs: 1, fov: 62, crouchT: 1, sprintT: 0, aimT: 0, vol: 0.8, sfx: 1, amb: 1, voice: 1, gfx: 'med', sharp: 0, invert: 0, raw: 0, ff: 0, diff: 1, slot: 0, devHalf: 0, txt: 1, cb: 0, strong: 0, fps: 1 }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })());
  if (!S.mouse2) { S.raw = 0; S.mouse2 = 1; }                     // 0.9.3: steady mouse starts off (it gives touchpads no movement)
  F.loadBinds();
  H.save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private window: nothing kept */ } };
  F.applyOpts = function () {
    const st = G.settings; st.sens = +S.sens || 1; st.invert = !!+S.invert; st.crouchToggle = !!+S.crouchT;
    G.Audio.volumes(+S.vol, +S.sfx, 0, +S.amb, +S.voice);
    if (F.setFov) F.setFov(+S.fov || 62);
    if (F.setQuality) F.setQuality(S.gfx);
    const b = document.body.classList; b.toggle('big1', +S.txt > 1.1 && +S.txt < 1.3); b.toggle('big2', +S.txt >= 1.3); b.toggle('cb', !!+S.cb); b.toggle('strong', !!+S.strong);
  };

  // ---- short messages
  let toastT = 0, hitT = 0, hitX = 0, hitZ = 0, markT = 0, hurtK = 0;
  const P_bino = () => !!(F.phys && F.phys.binoOn);
  H.toast = function (text, secs) { $('toast').textContent = F.kt(text); show('toast', true); toastT = secs || 3; };
  H.hit = function (x, z) { hitT = 1.3; hitX = x; hitZ = z; hurtK = Math.min(1, hurtK + 0.55); };
  // ---- the ring round the crosshair (0.13, as in Greyline): an arc toward every man noticing you, pale, then amber,
  // then red once they are fighting you; a red tick toward each shot fired at you; a wide red flash toward whoever hit
  // you; and a grenade mark toward any live grenade close by. It takes the place of the old SEEN bar.
  F.shotDirs = [];
  H.shotAt = function (a) { if (F.shotDirs.length < 14) F.shotDirs.push({ a, t: 1 }); };
  let ringS = 0, ringOn = false, ringPh = 0;
  // (0.13.1) an arc drawn twice: first wide and dark, then in its colour, so it shows over bright sky and sand
  function rim(ctx, path) { const st = ctx.strokeStyle, lw = ctx.lineWidth; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = lw + 3; ctx.beginPath(); path(); ctx.stroke(); ctx.strokeStyle = st; ctx.lineWidth = lw; ctx.beginPath(); path(); ctx.stroke(); }
  function drawRing(dt, me, hide) {
    const c = $('ring'); if (!c) return;
    if (hide) { if (ringOn) { c.getContext('2d').clearRect(0, 0, c.width, c.height); ringOn = false; } for (const s of F.shotDirs) s.t -= dt * 1.1; F.shotDirs = F.shotDirs.filter(s => s.t > 0); return; }
    const r = Math.round(Math.max(90, Math.min(innerWidth / 8, innerHeight * 0.24))), S = Math.round(r * 2.6);
    if (S !== ringS) { ringS = S; c.width = c.height = S; c.style.width = c.style.height = S + 'px'; c.style.margin = (-S / 2) + 'px 0 0 ' + (-S / 2) + 'px'; }
    const ctx = c.getContext('2d'), cx = S / 2, yaw = F.ctl.yaw, cb = !!(F.opts && F.opts.cb), wk = F.opts && F.opts.strong ? 1.7 : 1;
    const RED = cb ? '255,163,26' : '224,70,50', AMB = cb ? '124,192,255' : '224,160,80';
    ctx.clearRect(0, 0, S, S); ctx.lineCap = 'round'; ringOn = true; ringPh += dt;
    const near = [];
    if (F.foes) for (const e of F.foes.list) {
      if (!e.alive || (e.aw || 0) < 0.12 || e.tied || e.state === 'yield' || e.state === 'held') continue;
      const dx = e.x - me.x, dz = e.z - me.z; if (dx * dx + dz * dz > 320 * 320) continue;
      near.push([e.aw + (e.state === 'combat' ? 1 : 0), e, Math.atan2(dx, -dz) - yaw]);
    }
    near.sort((a, b) => b[0] - a[0]);
    for (let i = 0; i < Math.min(9, near.length); i++) {
      const e = near[i][1], a = near[i][2] - Math.PI / 2, k = Math.min(1, e.aw), span = 0.07 + k * 0.3, hot = e.state === 'combat';
      ctx.strokeStyle = hot ? 'rgba(' + RED + ',0.95)' : k > 0.4 ? 'rgba(' + AMB + ',' + (0.4 + k * 0.5).toFixed(2) + ')' : 'rgba(220,214,196,' + Math.min(1, 0.25 + k).toFixed(2) + ')';
      ctx.lineWidth = (hot ? 5 : 3) * wk; rim(ctx, () => ctx.arc(cx, cx, r, a - span, a + span));
    }
    for (let i = F.shotDirs.length - 1; i >= 0; i--) {
      const s = F.shotDirs[i]; if ((s.t -= dt * 1.1) <= 0) { F.shotDirs.splice(i, 1); continue; }
      const a = s.a - yaw - Math.PI / 2, co = Math.cos(a), sn = Math.sin(a), r0 = r * 1.09, r1 = r0 + (10 + 6 * s.t) * wk;
      ctx.strokeStyle = 'rgba(' + RED + ',' + Math.min(1, s.t * 1.4).toFixed(2) + ')'; ctx.lineWidth = 3 * wk; ctx.beginPath(); ctx.moveTo(cx + co * r0, cx + sn * r0); ctx.lineTo(cx + co * r1, cx + sn * r1); ctx.stroke();
    }
    if (hitT > 0) {
      const a = Math.atan2(hitX - me.x, -(hitZ - me.z)) - yaw - Math.PI / 2;
      ctx.strokeStyle = 'rgba(' + (cb ? '255,163,26' : '230,40,30') + ',' + Math.min(1, hitT).toFixed(2) + ')'; ctx.lineWidth = 9 * wk; rim(ctx, () => ctx.arc(cx, cx, r * 0.75, a - 0.3, a + 0.3));
    }
    // a live grenade within 16 m: a round mark on the ring, pulsing, and closer to the middle the nearer it is
    const NG = F.phys && F.phys.NADES;
    if (NG) for (const g of NG) {
      const dx = g.x - me.x, dz = g.z - me.z, d = Math.hypot(dx, dz); if (d > 16 || Math.abs(g.y - me.y) > 8) continue;
      const a = Math.atan2(dx, -dz) - yaw - Math.PI / 2, rr = r * (0.55 + 0.45 * d / 16), x = cx + Math.cos(a) * rr, y = cx + Math.sin(a) * rr, pu = 0.6 + 0.4 * Math.sin(ringPh * 14);
      ctx.fillStyle = 'rgba(20,20,18,0.75)'; ctx.beginPath(); ctx.arc(x, y, 9 * wk, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(' + RED + ',' + pu.toFixed(2) + ')'; ctx.lineWidth = 2.5 * wk; ctx.beginPath(); ctx.arc(x, y, 9 * wk, 0, 6.2832); ctx.stroke();
      ctx.fillStyle = 'rgba(' + RED + ',' + pu.toFixed(2) + ')'; ctx.beginPath(); ctx.arc(x, y + 1.5 * wk, 4 * wk, 0, 6.2832); ctx.fill(); ctx.fillRect(x - 1.5 * wk, y - 6 * wk, 3 * wk, 3.5 * wk);
    }
  }
  H.mark = function (head, kill) { markT = kill ? 0.5 : 0.22; $('hitmark').className = kill ? 'kill' : ''; if (G.Audio.ok && G.Audio.hitmark) G.Audio.hitmark(head, kill); };
  // a line in the chat: who said it (nobody = news), and whether it came over the radio
  const lines = [];
  H.line = function (who, text, radio) {
    const el = document.createElement('div');
    if (who) { const b = document.createElement('span'); b.className = 'who'; b.textContent = (radio ? '[RADIO] ' : '') + who + ':  '; el.appendChild(b); el.appendChild(document.createTextNode(text)); }
    else { el.className = 'sys'; el.textContent = F.kt(text); }
    $('chat').appendChild(el); lines.push({ el, t: 14 }); while (lines.length > 8) lines.shift().el.remove();
  };

  // ---- the list of players (top right, and in the squad menu)
  H.roster = function () {
    const L = F.squad.filter(e => e.here || e.local), el = $('plist'); el.innerHTML = '';
    for (const e of L) {
      const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span'); a.textContent = e.name + (e.local ? '  (you)' : ''); b.textContent = e.id === 0 && N.mode !== 'off' ? 'HOST' : ''; d.appendChild(a); d.appendChild(b); el.appendChild(d);
      if (N.mode === 'host' && !e.local) { const k = document.createElement('button'); k.className = 'kick'; k.textContent = 'KICK'; k.onclick = () => F.kick(e.id); b.appendChild(k); }
    }
    const room = $('menuroom'), bare = N.mode === 'host' && !N.code;
    if (N.mode === 'off') room.innerHTML = '<div class="note">You are playing alone. Open a room and friends can join you where you stand.</div>';
    else if (bare) room.innerHTML = '<div class="note">No lobby service could be reached from this computer, so the room has no code. You can still let friends in with an invite text (below), or try for a code again.</div>';
    else if (!N.code) room.innerHTML = '<div class="note">You joined this room by invite.</div>';
    else { room.innerHTML = '<div class="note">' + (N.mode === 'host' ? 'Give this code to your friends:' : 'You are in room:') + '</div><div class="codebig"></div>'; room.lastChild.textContent = F.codeText(N.code); }
    show('hostopts', N.mode !== 'guest'); show('hostinv', N.mode === 'host'); show('bopen', N.mode === 'off' || bare, 'inline-block'); $('bopen').textContent = bare ? 'TRY FOR A CODE' : 'OPEN A ROOM';
    $('ff').value = String(F.cfg.ff); $('diff').value = String(F.cfg.diff);
    $('fillnote').textContent = 'Smugglers and garrison together have ' + F.fill.n + ' men on the island (' + F.DIFFN[F.fill.diff] + ', for a squad of ' + F.fill.p + '). Numbers and difficulty change at dawn, at dusk and when the squad rests, or at once if nobody has stirred them up.';
  };

  // ---- from a place in the world to a place on the screen
  const sc = { x: 0, y: 0, d: 0 };
  function project(x, y, z) {
    const c = F.R.cam, dx = x - c.x, dy = y - c.y, dz = z - c.z, f = c.fwd, r = c.right, u = c.up, zc = dx * f[0] + dy * f[1] + dz * f[2];
    if (zc < 0.4) return false;
    const t = 1 / Math.tan(c.fov / 2); sc.x = (0.5 + 0.5 * (dx * r[0] + dy * r[1] + dz * r[2]) * t / (zc * F.R.aspect)) * innerWidth; sc.y = (0.5 - 0.5 * (dx * u[0] + dy * u[1] + dz * u[2]) * t / zc) * innerHeight; sc.d = zc;
    return sc.x > -80 && sc.x < innerWidth + 80 && sc.y > -40 && sc.y < innerHeight + 40;
  }
  const tagPool = []; let tagN = 0;
  function tag(cls, text, x, y, z) {
    if (!project(x, y, z)) return;
    let el = tagPool[tagN]; if (!el) { el = tagPool[tagN] = document.createElement('div'); $('tags').appendChild(el); }
    tagN++; el.className = 'tag ' + cls; if (el._t !== text) { el.textContent = text; el._t = text; } el.style.display = 'block'; el.style.left = sc.x.toFixed(0) + 'px'; el.style.top = sc.y.toFixed(0) + 'px';
  }

  // ---- once a frame
  let slow = 0;
  H.tick = function (dt) {
    const me = F.me, ars = F.ars; if (!me) return;
    // name tags over the others, marks where someone has pinged, and what was just said
    tagN = 0;
    for (const e of F.squad) {
      if (!e.here || e.local || e.out || !e.buf.length) continue;
      const d = Math.hypot(e.x - me.x, e.z - me.z), top = e.y + (e.downed ? 0.7 : e.eye + 0.42);
      tag(e.downed ? 'down' : '', e.downed ? e.name + '  DOWN ' + Math.max(0, e.bleed | 0) + 's' : e.name + (d > 25 ? '  ' + Math.round(d) + ' m' : ''), e.x, top, e.z);
    }
    for (const p of F.pings) tag('ping', '▼ ' + F.nameOf(p.pid) + '  ' + Math.round(Math.hypot(p.x - me.x, p.z - me.z)) + ' m', p.x, p.y + 0.6, p.z);
    F.perks.tags(tag);
    for (const b of F.bubbles) if (b.e.here && !b.e.out) tag('say', b.text, b.e.x, b.e.y + b.e.eye + 0.75, b.e.z);
    for (let i = tagN; i < tagPool.length; i++) if (tagPool[i].style.display !== 'none') tagPool[i].style.display = 'none';

    if (toastT > 0 && (toastT -= dt) <= 0) show('toast', false);
    for (let i = lines.length - 1; i >= 0; i--) { const l = lines[i]; l.t -= dt; if (l.t <= 0) { l.el.remove(); lines.splice(i, 1); } else if (l.t < 2) l.el.style.opacity = (l.t / 2).toFixed(2); }
    // being hit: red at the edges, and a mark on the side it came from
    hurtK *= 1 - Math.min(1, dt * 1.6); const low = me.downed ? 0.5 : me.hp < 35 ? (35 - me.hp) / 70 : 0;
    $('hurt').style.opacity = Math.min(1, hurtK + low).toFixed(2);
    const look = !!(ars && ars.scoped()) || P_bino();
    drawRing(dt, me, me.out || F.uiOpen || H.mapOpen || look);
    if (F.hudMore) F.hudMore.frame(dt, look || H.mapOpen);          // the compass strip and the minimap
    if (hitT > 0) hitT -= dt;
    if (markT > 0) { markT -= dt; $('hitmark').style.opacity = 1; } else $('hitmark').style.opacity = 0;
    if (ars && ars.mark) { H.mark(ars.mark.head, ars.mark.kill); ars.mark = null; }
    show('dot', !(ars && ars.ads > 0.5) && !me.downed && !me.out && !(me.veh >= 0 && me.seat === 0));
    // through a scope: the dark tube round the view, the cross with its lit middle, and what the scope is set to
    const sc = !!(ars && ars.scoped()) && !me.downed && !me.out && !F.uiOpen && !H.mapOpen; show('scope', sc);
    if (sc) { const d = ars.slot.def, th = !!d.therm; $('scope').classList.toggle('th', th && ars.thermOn); $('scopetxt').textContent = d.scope + 'x' + (th ? '  ' + (ars.thermOn ? 'THERMAL' : 'DAY') + (F.safeAt && F.safeAt(me.x, me.z) >= 0 ? '' : '     T  ' + (ars.thermOn ? 'normal view' : 'thermal')) : ''); }
    // what you can do here, and how far along you are with it
    const pr = F.prompt, pe = $('prompt'), ph = pr ? F.kt(pr).replace(/<(?!\/?b>)/g, '&lt;') : '';          // (0.22.2: only <b> counts as markup; a name in a prompt cannot bring its own)
    if (pr && pe._h !== ph) { pe._h = ph; pe.innerHTML = ph; } show('prompt', !!pr && !H.typing);
    show('progress', F.progress > 0); if (F.progress > 0) $('progress').firstChild.style.width = Math.round(F.progress * 100) + '%';
    show('downed', me.downed || me.out);
    // a vote to rest
    const v = F.vote; show('vote', !!v);
    if (v) { const el = $('vote'), txt = (v.by === N.me ? 'You asked' : F.nameOf(v.by) + ' asks') + ' to ' + F.voteWord(v.which) + '.' + (v.which >= 10 ? ' Everyone has to agree.' : '') + '   ' + (v.mine === undefined ? '1 yes   2 no' : v.mine ? 'You said yes.' : 'You said no.') + '   ' + Math.max(0, Math.ceil(v.t)) + ' s'; if (el._t !== txt) { el.textContent = txt; el._t = txt; } }
    if (me.downed) $('downtext').textContent = 'Bleeding out in ' + Math.max(0, Math.ceil(me.bleed)) + ' s.   ' + (F.others().some(e => !e.downed && !e.out) ? 'A squad mate can help you up: hold on. You can crawl, and use your pistol.' : 'Nobody is left standing to help.');
    else if (me.out) $('downtext').textContent = 'You bled out. You will come round at the nearest safehouse.';

    if ((slow -= dt) > 0) return; slow = 0.2;
    // the slower things, five times a second
    const extra = F.packCount ? F.packCount('band') : 0;
    $('hptext').textContent = 'HEALTH ' + Math.max(0, Math.round(me.hp)) + '    BANDAGES ' + F.bandages + (extra ? ' +' + extra : '') + (F.armorLeft() > 0 ? '    ARMOR ' + Math.ceil(F.armorLeft()) + '%' : '');
    $('hpfill').style.width = Math.max(0, Math.min(100, me.hp)) + '%'; $('hpfill').className = me.hp < 35 ? 'low' : '';
    if (ars && ars.slot) { const s = ars.slot; $('ammon').innerHTML = s.mag + ' <small>/ ' + s.reserve + '</small>'; $('ammow').textContent = s.def.name.toUpperCase() + (s.sup ? '  (SILENCED)' : '') + (s.def.auto ? (s.semi ? '  SEMI' : '  AUTO') : ''); const k = F.ammoKind ? F.ammoKind(s.def) : '', n = k ? F.packCount(k) : 0; $('ammok').textContent = n ? '+' + n + ' ' + F.ITEMS[k].n.toUpperCase() + ' IN YOUR PACK' : ''; }
    // in a car: what is in the tank, and what is wrong with it
    { const V = me.veh >= 0 && F.veh ? F.veh.list[me.veh] : null, el = $('carinfo'); show('carinfo', !!V, V && me.seat === 0 ? 'flex' : 'block');
      if (V) {
        // at the wheel: the dashboard (speed, gear, fuel, how much of a beating it has taken, and the warning lights)
        const fu = Math.round(V.fuel === undefined ? 100 : V.fuel), hpK = Math.max(0, Math.min(1, V.hp / V.def.hp)), drv = me.seat === 0;
        const warn = [V.nflat > 0 && (V.lostW >= 0 ? 'WHEEL OFF' : V.nflat + ' FLAT'), V.eng !== undefined && V.eng < 0.6 && 'ENGINE', V.fire > 0 && 'FIRE', V.leak > 0 && 'FUEL LEAK', fu < 15 && 'FUEL LOW', V.doorOut && '<u>DOOR LOOSE</u>', V.glassOff && V.def.model.glass && '<u>NO GLASS</u>', V.lightsOn && (V.lampOut & 3) && '<u>' + ((V.lampOut & 3) === 3 || (V.def.model.lf || []).length < 2 ? 'NO HEADLAMPS' : 'ONE HEADLAMP') + '</u>', F.veh.list.some(o => o.towBy === V.id) && '<i>TOWING</i>', V.towBy >= 0 && '<i>ON A ROPE</i>', V.lightsOn && '<i>LIGHTS</i>', G.Audio.ok && drv && G.Audio.radioOn() >= 0 && '<i>RADIO</i>'].filter(Boolean);
        const bar = (k, low) => '<span class="cbar"><span style="width:' + Math.round(k * 100) + '%"' + (low ? ' class="low"' : '') + '></span></span>';
        const tag = V.covS ? '<span class="ctag c' + V.covS + '">' + ['', 'DISGUISED', 'BEING WATCHED', 'COVER BLOWN'][V.covS] + '</span>' : '';
        const sp = /^(\S+)\s*(.*)$/.exec(G.speed(Math.abs(V.v) * 3.6)) || ['', '0', ''], grp = (l, b) => '<span class="cgrp"><span class="clab">' + l + '</span>' + b + '</span>';
        const t = tag + (drv ? '<span class="cspd"><b>' + sp[1] + '</b><i>' + sp[2] + '</i></span>' + (V.def.boat ? '' : '<span class="cgear">' + (V.v < -0.4 ? 'R' : Math.abs(V.v) < 0.3 ? 'N' : (V.gear || 1)) + '</span>') + grp('FUEL', bar(fu / 100, fu < 15)) + grp('CONDITION', bar(hpK, hpK < 0.35)) + (warn.length ? '<span class="cwarn">' + warn.map(w => '<b>' + w + '</b>').join('') + '</span>' : '')
          : 'FUEL <b' + (fu < 15 ? ' class="low"' : '') + '>' + fu + '%</b>' + (V.nflat > 0 ? '    <b class="low">' + V.nflat + ' FLAT</b>' : '') + (V.hp < V.def.hp * 0.35 ? '    <b class="low">BADLY DAMAGED</b>' : ''));
        el.classList.toggle('dash', drv); if (el._t !== t) { el.innerHTML = t; el._t = t; }
      } }
    if (F.ui) F.ui.tick();
    const n = F.squad.filter(e => e.here).length;
    $('room').innerHTML = N.mode === 'off' ? 'PLAYING ALONE' : 'ROOM <b></b>  ' + n + '/4'; if (N.mode !== 'off') $('room').querySelector('b').textContent = N.code ? F.codeText(N.code) : 'BY INVITE';
    if (F.hudMore) F.hudMore.slow();          // the squad panel, the tracker, the bars and the status marks (f-hud-more.js)
    const h = F.absH % 24, hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
    $('clock').textContent = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
    $('clock2').textContent = (F.weather && F.weather.label ? F.weather.label.toUpperCase() + '   ' : '') + (G.tide < -0.95 ? 'LOW TIDE' : G.tide > -0.25 ? 'HIGH TIDE' : G.tideAt(F.absH + 0.2) < G.tide ? 'TIDE GOING OUT' : 'TIDE COMING IN');
    $('fpsn').textContent = +S.fps && F.fps ? F.fps + ' FPS' : '';
    $('net').textContent = N.mode === 'guest' ? 'LINK ' + Math.round(N.rtt) + ' ms' : '';
    $('keys').textContent = me.veh >= 0 ? '' : 'Esc menu   ' + F.keyOf('map') + ' map   ' + F.keyOf('pack') + ' pack   ' + F.keyOf('chat') + ' chat   ' + F.keyOf('calls') + ' radio calls   ' + F.keyOf('ping') + ' ping';
    const dv = $('devtag'); show('devtag', F.dev); if (F.dev && !dv.textContent) dv.textContent = F.half ? 'DEV MODE, HALF POWER    [ ]: hour    O: weather    M + click: go there' : 'DEV MODE    Space twice: fly    [ ]: hour    O: weather    M + click: go there    T: Test Island';
    if (H.mapOpen) F.drawMap($('map'));
  };

  // ---- chat and the quick radio calls
  H.openChat = function () { if (H.typing) return; H.typing = true; show('chatin', true); const el = $('chatin'); el.value = ''; el.focus(); };
  H.closeChat = function (send) { if (!H.typing) return; const el = $('chatin'); if (send && el.value.trim()) F.say(el.value, 0); H.typing = false; el.blur(); show('chatin', false); if (F.relock) F.relock(); };
  H.toggleCalls = function (on) {
    H.calls = on === undefined ? !H.calls : on; if (H.calls) H.resting = false; show('calls', H.calls || H.resting);
    if (H.calls) $('calls').innerHTML = F.CALLS.map((c, i) => '<div><b>' + (i + 1) + '</b>  ' + c + '</div>').join('');
  };
  // the choice of when to wake, inside the safehouse
  H.toggleRest = function (on) {
    H.resting = on === undefined ? !H.resting : on; if (H.resting) H.calls = false; show('calls', H.calls || H.resting);
    if (H.resting) {
      const me = F.me, at = F.safeAt(me.x, me.z), L = F.world.spots.safehouses, hrs = h => (h < 0.75 ? 'about half an hour' : h < 1.25 ? 'about an hour' : h < 1.75 ? 'about an hour and a half' : 'about two hours'); H.restList = [0, 1];
      for (let i = 0; i < L.length; i++) if (at >= 0 && i !== at && (F.safeMask & (1 << i))) H.restList.push(10 + i); if (at >= 0) H.restList.push(40, 41, 42);
      $('calls').innerHTML = H.restList.map((w, k) => { if (w < 10) return '<div><b>' + (k + 1) + '</b>  Rest until ' + (w ? 'dusk' : 'dawn') + '</div>'; if (w >= 40) return (w === 40 ? '<div><b>RAID BOARD</b>  ' + (F.raid.car() ? 'The ' + F.carName(F.raid.car()) + ' outside comes along.' : 'Park a vehicle outside to bring it along.') + '</div>' : '') + '<div><b>' + ((k + 1) % 10) + '</b>  ' + F.raid.offer(w - 40) + '</div>'; const T = F.travelTime(at < 0 ? 0 : at, w - 10); return '<div><b>' + (k + 1) + '</b>  Go to the ' + L[w - 10].name + ', ' + (F.dist ? F.dist(T.km * 1000) : T.km.toFixed(1) + ' km') + ', ' + hrs(T.h) + '</div>'; }).join('') + '<div><b>Esc</b>  Never mind</div>';
    }
  };
  // the screen goes dark for a moment (a rest), with a line of words
  let fadeT = 0;
  H.fade = function (text) { const el = $('fade'); el.textContent = text || ''; el.style.transition = 'none'; el.style.opacity = 1; clearTimeout(fadeT); fadeT = setTimeout(() => { el.style.transition = ''; el.style.opacity = 0; }, 1900); };
  H.call = function (i) { if (F.CALLS[i]) F.say(F.CALLS[i], 1); H.toggleCalls(false); };

  // ---- the map (drawn in f-map.js). In dev mode the mouse is let go while it is open, so it can be clicked.
  H.toggleMap = function (on) {
    const was = H.mapOpen; H.mapOpen = on === undefined ? !H.mapOpen : on; show('mapwrap', H.mapOpen, 'flex'); F.mapAskOff(); if (H.mapOpen) F.drawMap($('map'));
    if (!H.mapOpen && was && F.relock) F.relock();
  };

  // ---- the title screen and the squad menu
  H.error = function (text) { $('titleerr').textContent = text || ''; $('menuerr').textContent = ''; };
  H.loading = function (k, text) { $('bar').style.width = Math.round(Math.max(0, Math.min(1, k)) * 100) + '%'; if (text) $('loadtext').textContent = text; };
  H.screen = function (name) { for (const s of ['title', 'loading', 'menu']) show(s, s === name, s === 'title' ? 'grid' : 'flex'); show('hud', name === null || name === 'menu'); show('version', name === 'title'); if (name !== 'title') $('updates').classList.remove('open'); };
  // every setting's box shows what is saved
  const SETS = ['sens', 'curs', 'fov', 'vol', 'sfx', 'amb', 'voice', 'gfx', 'sharp', 'invert', 'raw', 'crouchT', 'sprintT', 'aimT', 'txt', 'cb', 'strong', 'fps'];
  H.fillSet = function () { for (const id of SETS) $(id).value = id === 'gfx' ? S.gfx : String(+S[id]); $('fovn').textContent = (+S.fov | 0) + '°'; H.drawBinds(); };
  // the CONTROLS page: every action and its key; click one, then press the new key or button
  H.drawBinds = function (wait) {
    let h = '', head = '';
    for (const a of F.ACTS) {
      if (a[3] && a[3] !== head) { head = a[3]; h += '<h3>' + head + '</h3>'; }
      const moved = F.binds[a[0]] !== a[2];
      h += '<span>' + a[1] + '</span><button data-b="' + a[0] + '" class="' + (wait === a[0] ? 'wait' : moved ? 'moved' : '') + '">' + (wait === a[0] ? 'PRESS A KEY...' : F.keyOf(a[0])) + '</button>';
    }
    const el = $('bindlist'); el.className = 'binds'; el.innerHTML = h;
  };
  const bindMsg = t => { $('bindmsg').textContent = t || ''; };
  H.openMenu = function () { $('menuset').appendChild($('setblock')); H.roster(); H.fillSet(); $('menuerr').textContent = ''; show('menu', true, 'flex'); };
  H.closeMenu = function () { show('menu', false); };
  H.init = function () {
    const Fg = G.Figure, fill = (id, rows, val) => { const el = $(id); el.innerHTML = ''; for (const r of rows) { const o = document.createElement('option'); o.value = r[0]; o.textContent = r[1]; el.appendChild(o); } el.value = val; if (!el.value) el.selectedIndex = 0; };
    fill('uniform', Fg.LOOK.uniform, S.uniform); fill('hat', Fg.LOOK.hat, S.hat);
    H.fillLook = () => { $('name').value = S.name; $('uniform').value = S.uniform; $('hat').value = S.hat; $('whoami').textContent = S.name || 'Player'; };
    H.fillLook();
    $('name').value = S.name; $('version').innerHTML = 'VERSION ' + F.VERSION + '  <b>UPDATES</b>'; $('version').title = 'What is new in each version';
    H.fillSet();
    const take = () => { S.name = ($('name').value.trim() || 'Player').slice(0, 14); S.uniform = $('uniform').value; S.hat = $('hat').value; S.primary = F.chr.carry[0]; H.save(); $('whoami').textContent = S.name; };
    // the title's pages
    // tabs: a row of buttons (data-<key>) that shows one of a set of pages (id prefix + name)
    const tabs = (row, key, pre, on) => { const pick = v => { for (const b of row.querySelectorAll('button')) b.classList.toggle('on', b.dataset[key] === v); for (const b of row.querySelectorAll('button')) { const d = $(pre + b.dataset[key]); if (d) d.style.display = b.dataset[key] === v ? 'block' : 'none'; } if (on) on(v); }; for (const b of row.querySelectorAll('button')) b.onclick = () => pick(b.dataset[key]); return pick; };
    let charTab = 'look';
    const kitWide = () => { const w = $('p-char').style.display === 'block' && charTab === 'load'; $('tcard').classList.toggle('play', $('p-play').style.display === 'block'); if (w && F.kit) F.kit.mount($('kitpage')); };
    const page = p => { take(); for (const b of document.querySelectorAll('#tnav button')) b.className = b.dataset.p === p ? 'on' : ''; for (const d of document.querySelectorAll('#tcard .page')) d.style.display = d.id === 'p-' + p ? 'block' : 'none';
      if (p === 'set') $('p-set').appendChild($('setblock')); kitWide(); };
    for (const b of document.querySelectorAll('#tnav button')) b.onclick = () => page(b.dataset.p);
    $('tcard').classList.add('play');                                 // (the PLAY page is open at first)
    tabs($('ctabs'), 'c', 'c-', v => { charTab = v; kitWide(); });
    tabs($('stabs'), 's', 's-', () => { if (F.bindWaiting()) F.bindWait('', null); bindMsg(''); H.drawBinds(); });
    tabs($('mnav'), 'm', 'm-');
    // the updates slide in from the right; the X, the version again or a click anywhere else shuts them
    const ups = on => $('updates').classList.toggle('open', on);
    $('version').onclick = () => ups(!$('updates').classList.contains('open'));
    $('upclose').onclick = () => ups(false);
    document.addEventListener('mousedown', ev => { if ($('updates').classList.contains('open') && !$('updates').contains(ev.target) && ev.target !== $('version') && !$('version').contains(ev.target)) ups(false); }, true);
    $('bsaves').onclick = () => { const el = $('savesbox'); el.style.display = el.style.display === 'none' ? 'block' : 'none'; };
    $('bindlist').addEventListener('click', ev => {
      const t = ev.target.closest('[data-b]'); if (!t) return;
      const a = t.dataset.b; bindMsg(''); H.drawBinds(a);
      F.bindWait(a, (act, code, other) => {
        H.drawBinds();
        if (!code) { bindMsg('Not changed.'); return; }
        const name = F.ACTS.find(q => q[0] === act)[1];
        bindMsg(other ? F.keyName(code) + ' is ' + name + ' now. ' + F.ACTS.find(q => q[0] === other)[1] + ' moved to ' + F.keyOf(other) + '.' : F.keyName(code) + ' is ' + name + ' now.');
      });
    });
    $('bbindreset').onclick = () => { F.resetBinds(); H.drawBinds(); bindMsg('Every key is back where it started.'); };
    $('whoami').textContent = S.name || 'Player';
    // dev mode: five quick clicks on the big title arm it (and five more switch it off)
    let clicks = 0, clickT = 0;
    $('bigtitle').onclick = () => { const t = performance.now(); clicks = t - clickT < 1500 ? clicks + 1 : 1; clickT = t; if (clicks >= 5) { clicks = 0; F.devArmed = !F.devArmed; show('devnote', F.devArmed); } };
    const power = () => {
      $('bpower').textContent = 'POWER: ' + (+S.devHalf ? 'HALF' : 'FULL');
      $('powertxt').textContent = +S.devHalf ? 'No flying. You take half damage and never go down, and you reload, but spare ammunition and fuel never run out. Falls, crashes and cold water are real, and raids work. You start on Haldrey, and nothing you do is saved.' : 'You cannot be hurt, ammunition never runs out, and double-tap Space flies. You start on the Test Island. No raids.';
    };
    $('bpower').onclick = () => { S.devHalf = +S.devHalf ? 0 : 1; H.save(); power(); }; power();
    // A click on the map catches the mouse if it is not caught yet (the map can be opened before the first click);
    // a click beside the map closes it.
    const catchMouse = () => { if (F.relock && F.state === 'play' && document.pointerLockElement !== $('view')) F.relock(true); };
    $('map').addEventListener('mousedown', ev => { if (!H.mapOpen) return; if (F.mapClick(ev, $('map'))) { H.toggleMap(false); H.toast('There you are.', 1.5); return; } F.mapAsk(ev, $('map')); catchMouse(); });
    $('mapwrap').addEventListener('mousedown', ev => { if (!H.mapOpen || ev.target === $('map') || (ev.target.closest && ev.target.closest('#maplay'))) return; H.toggleMap(false); catchMouse(); });
    const busy = on => { for (const b of ['bjoin', 'binv']) $(b).disabled = on; $('slots').style.pointerEvents = on ? 'none' : ''; };
    const copy = id => { const el = $(id); el.focus(); el.select(); const done = () => H.toast && F.state !== 'title' && H.toast('Copied.', 1.5); if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(el.value).then(done, () => { try { document.execCommand('copy'); } catch (e) { /* select-all is left for Ctrl+C */ } }); else { try { document.execCommand('copy'); done(); } catch (e) { /* select-all is left for Ctrl+C */ } } };
    // grab: ask for the mouse at once, inside the click, as Greyline does on DEPLOY. Asked later, once the island has
    // loaded, Chrome no longer counts it as the player's click and may never capture the mouse.
    const go = (fn, grab) => () => { if (grab && F.lockNow) F.lockNow(); take(); H.error(''); busy(true); Promise.resolve().then(fn).catch(err => { console.error(err); if (document.pointerLockElement) document.exitPointerLock(); F.state = 'title'; H.screen('title'); page('play'); H.error(err && err.message ? err.message : String(err)); }).then(() => busy(false)); };
    // (0.17) a world card: played the way it was made, online (a room for friends) or alone. Called inside the click.
    F.playSlot = (i, M) => { M = M || F.slotMeta(i); S.diff = M.diff; S.ff = M.ff; go(() => (M.on ? F.startHost() : F.startSolo()), true)(); };
    $('bjoin').onclick = go(() => { const code = $('code').value.replace(/[^0-9]/g, ''); if (code.length !== 6) throw new Error('Type the six-digit room code the host gave you.'); return F.startJoin(code); }, true);
    // joining by an invite text, for when the code cannot be used
    $('binvtoggle').onclick = () => { const el = $('invjoin'); el.style.display = el.style.display === 'none' ? 'block' : 'none'; };
    $('binv').onclick = go(() => { show('invstep2', false); return F.startInvite($('invin').value, reply => { $('invout').value = reply; show('invstep2', true); }); });
    $('bcopyreply').onclick = () => copy('invout'); $('bcopyinv').onclick = () => copy('hinv');
    for (const id of ['invout', 'hinv']) $(id).onclick = () => $(id).select();
    // the host's side of it, in the squad menu
    const imsg = t => { $('hinvmsg').textContent = t || ''; };
    $('bmkinv').onclick = () => { $('bmkinv').disabled = true; imsg('Making an invite...'); N.invite().then(t => { $('hinv').value = t; $('hreply').value = ''; show('hinvbox', true); imsg(''); }).catch(err => imsg(err.message || String(err))).then(() => { $('bmkinv').disabled = false; }); };
    $('bletin').onclick = () => { imsg(''); N.letIn($('hreply').value).then(() => { imsg('Reply taken. Your friend should appear in a few seconds. Make a new invite for anyone else.'); show('hinvbox', false); }).catch(err => imsg(err.message || String(err))); };
    $('code').addEventListener('keydown', e => { if (e.key === 'Enter') $('bjoin').click(); });
    $('bresume').onclick = () => F.resume(); $('bleave').onclick = () => F.leave();
    $('bopen').onclick = () => { $('bopen').disabled = true; $('menuerr').textContent = 'Looking for a lobby service...'; F.openRoom().then(code => { H.roster(); $('menuerr').textContent = code ? '' : 'Still no lobby service could be reached. The room is open by invite text only.'; H.line(null, code ? 'Room ' + F.codeText(code) + ' is open. Give the code to your friends.' : 'The room is open, by invite text only.'); }).catch(err => { $('menuerr').textContent = err.message || String(err); }).then(() => { $('bopen').disabled = false; }); };
    $('diff').onchange = () => { F.cfg.diff = +$('diff').value | 0; S.diff = F.cfg.diff; H.save(); F.sendCfg(); const now = F.resize(); H.roster(); const t = 'Difficulty is ' + F.DIFFN[F.cfg.diff] + (now ? '. The camp has been filled again to suit.' : '. It takes effect when the camp next fills up, after a rest.'); H.line(null, t); if (N.peers.size) N.send('chx', [0, t, 2]); };
    $('ff').onchange = () => { F.cfg.ff = +$('ff').value | 0; S.ff = F.cfg.ff; H.save(); F.sendCfg(); H.line(null, 'Friendly fire is ' + ['off', 'reduced', 'full'][F.cfg.ff] + '.'); };
    $('bfull').onclick = () => F.fullscreen();
    for (const id of SETS) $(id).oninput = $(id).onchange = () => { S[id] = id === 'gfx' ? $(id).value : +$(id).value; H.save(); F.applyOpts(); $('fovn').textContent = (+S.fov | 0) + '°'; };
    $('chatin').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') H.closeChat(true); else if (e.key === 'Escape') H.closeChat(false); });
    $('chatin').addEventListener('keyup', e => e.stopPropagation());
    const said = sessionStorage.getItem('gf-said'); if (said) { sessionStorage.removeItem('gf-said'); H.error(said); }
    if (F.local) show('localnote', true);
  };
})(window.G);
