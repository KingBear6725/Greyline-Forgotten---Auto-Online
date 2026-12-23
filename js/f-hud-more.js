'use strict';
// Greyline, Forgotten - the newer parts of the HUD (0.13.1), in the style of Greyline: the compass strip along the top
// with marks on it, the minimap that turns as you turn, the story and job tracker, the squad panel, the VISIBLE and
// NOISE bars, stamina, and the status marks (stance, bleeding, limping, breath). Every tick and letter has a dark
// outline, so it reads over bright sky, sand and sea. f-hud.js calls F.hudMore.frame (every frame) and .slow (5 a second).
(function (G) {
  const F = G.F, N = G.Net, $ = id => document.getElementById(id), clamp = G.clamp;
  const STORY = '#e8a0e0', JOB = '#f0d060', DONE = '#a8c890', SAFE = '#cfe0a0', MATE = '#a8c890', PING = '#e0a050', RED = '#e05040', AMB = '#e0a050';
  const far = m => (m >= 1000 ? G.dist(m, 1) : G.dist(m));
  const M = F.hudMore = { marks: [], playT: 0 };
  let noiseK = 0, mmR = 150, breathWas = 1;

  // ---- what is marked: the story's next place, each job going (or where to hand it in), safehouses, pings and the squad
  function where(j) {
    if (j.k === 'fetch' || j.to < 0) { const L = F.world.spots.safehouses, me = F.me, i = F.nearSafe ? F.nearSafe(me.x, me.z) : 0, s = L[i]; return s ? { x: s.x, z: s.z, n: 'any safehouse job board' } : null; }
    const v = F.world.spots.villages[j.to], t = F.TRADERS[j.to]; return v ? { x: v.x, z: v.z, n: (t ? t.name + ' in ' : '') + (v.n || 'the village') } : null;
  }
  function gather() {
    const me = F.me, L = M.marks, rows = []; L.length = 0; if (F.raid.on) { M.next = null; return F.raid.rows(L); }
    try {
      // (0.22) the next step, always: a search area far off, the exact spot once you are inside it
      const o = F.story && F.story.next ? F.story.next() : null;
      if (o) {
        if (o.r >= 0) L.push(o.pin ? { x: o.pin[0], z: o.pin[1], k: 'pin', c: STORY, n: 'NEXT' } : { x: o.x, z: o.z, k: 'ring', c: STORY, n: 'NEXT: SEARCH AREA' });
        rows.push({ c: 'k-nx', tag: 'NEXT', t: o.t, h: o.h, d: o.d, u: o.r < 0 ? '' : o.pin ? (o.d < 6 ? 'here' : far(o.d)) : o.inA ? 'search here' : far(o.d) });
        M.next = o;
      } else M.next = null;
    } catch (e) { /* the story is not ready yet */ }
    try {
      const J = F.jobs, s = J && J.s ? J.s() : null;
      const jl = !F.lay || F.lay('jobs');                          // (0.22) job marks only with the map's Jobs layer on
      if (s) s.on.forEach((j, i) => {
        if (/^s[1-5]$/.test(j.nk || '')) return;                    // the story's leads are in NEXT
        const hand = J.inHand ? J.inHand(j) : j.st === 2;
        if (hand) { const w = where(j); if (w && jl) L.push({ x: w.x, z: w.z, k: 'ring', c: DONE, n: 'HAND IN' }); rows.push({ c: 'k-dn', tag: String(i + 1), t: j.t, h: 'Done. Hand it in at ' + (w ? w.n : 'a job board') + '.', d: w ? Math.hypot(w.x - me.x, w.z - me.z) : -1 }); }
        else if (j.st === 1) { const ok = j.x !== undefined; if (ok && jl) L.push({ x: j.x, z: j.z, k: 'ring', c: JOB, n: String(i + 1) + '  ' + j.t.toUpperCase() }); rows.push({ c: 'k-jb', tag: String(i + 1), t: j.t, h: j.h, d: ok ? Math.hypot(j.x - me.x, j.z - me.z) : -1 }); }
      });
    } catch (e) { /* no jobs yet */ }
    // safehouses the squad has found: the nearest always, any others inside 1.5 km
    const S = F.world.spots.safehouses; let bi = -1, bd = 1e18;
    for (let i = 0; i < S.length; i++) { if (!(F.safeMask & (1 << i))) continue; const d = Math.hypot(S[i].x - me.x, S[i].z - me.z); if (d < bd) { bd = d; bi = i; } }
    for (let i = 0; i < S.length; i++) { if (!(F.safeMask & (1 << i))) continue; const d = Math.hypot(S[i].x - me.x, S[i].z - me.z); if ((i === bi || d < 1500) && d > 25) L.push({ x: S[i].x, z: S[i].z, k: 'safe', c: SAFE, n: S[i].name.toUpperCase() }); }
    for (const p of F.pings) L.push({ x: p.x, z: p.z, k: 'ping', c: PING, n: 'PING  ' + F.nameOf(p.pid).toUpperCase() });
    for (const e of F.squad) if (e.here && !e.local && !e.out && (e.buf.length || N.mode === 'off')) L.push({ x: e.x, z: e.z, k: 'mate', c: e.downed ? RED : MATE, n: e.name.toUpperCase() + (e.downed ? '  DOWN' : ''), e });
    for (let i = L.length - 1; i >= 0; i--) if (!L[i]) L.splice(i, 1);
    return rows;
  }

  // ---- shapes, each with a dark rim
  function shape(g, k, x, y, c, sc) {
    g.lineJoin = 'round'; const s = sc || 1;
    if (k === 'ring') { g.strokeStyle = '#000'; g.lineWidth = 4.5 * s; g.beginPath(); g.arc(x, y, 5.5 * s, 0, 6.2832); g.stroke(); g.strokeStyle = c; g.lineWidth = 2.2 * s; g.stroke(); }
    else if (k === 'safe') { g.fillStyle = c; g.strokeStyle = '#000'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - 5 * s, y + 5 * s); g.lineTo(x - 5 * s, y - 1 * s); g.lineTo(x, y - 6 * s); g.lineTo(x + 5 * s, y - 1 * s); g.lineTo(x + 5 * s, y + 5 * s); g.closePath(); g.stroke(); g.fill(); }
    else if (k === 'pin') { g.fillStyle = c; g.strokeStyle = '#000'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x, y - 7 * s); g.lineTo(x + 6 * s, y); g.lineTo(x, y + 7 * s); g.lineTo(x - 6 * s, y); g.closePath(); g.stroke(); g.fill(); }
    else if (k === 'ping') { g.fillStyle = c; g.strokeStyle = '#000'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y + 5 * s); g.lineTo(x - 5 * s, y - 5 * s); g.lineTo(x + 5 * s, y - 5 * s); g.closePath(); g.stroke(); g.fill(); }
    else { g.fillStyle = c; g.strokeStyle = '#000'; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, 4.2 * s, 0, 6.2832); g.fill(); g.stroke(); }
  }
  const outText = (g, t, x, y, c) => { g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = '#000'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };

  // ---- the compass strip: 5-degree ticks across 140 degrees, the eight points, the bearing every 15 degrees, and the
  // marks along its foot (those behind you wait at the ends, dimmer). The mark nearest the middle says what it is.
  function compass(me) {
    const c = $('compass'); if (!c) return; const g = c.getContext('2d'), W = c.width, H = c.height, yaw = F.ctl.yaw;
    const head = ((yaw * 180 / Math.PI) % 360 + 360) % 360, px = 3.2;
    g.clearRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'top';
    const tick = (x0, w, h) => { g.fillStyle = '#000'; g.fillRect(x0 - 1, 0, w + 2, h + 1); g.fillStyle = '#d8d2bd'; g.fillRect(x0, 0, w, h); };
    for (let d = Math.floor((head - 70) / 5) * 5; d <= head + 70; d += 5) {
      const x = W / 2 + (d - head) * px, a = 1 - Math.abs(d - head) / 72; if (a <= 0) continue;
      const dd = ((d % 360) + 360) % 360; g.globalAlpha = a;
      if (dd % 45 === 0) { tick(x - 1, 2, 10); g.font = (dd % 90 === 0 ? 'bold 15px' : 'bold 12px') + ' Consolas, monospace'; outText(g, ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][dd / 45], x, 12, dd === 0 ? AMB : '#ece6d0'); }
      else if (dd % 15 === 0) { tick(x - 0.5, 1, 7); g.font = '10px Consolas, monospace'; outText(g, String(dd), x, 13, '#d8d2bd'); }
      else tick(x - 0.5, 1, 4);
    }
    g.globalAlpha = 1;
    // what the middle points at, in whole degrees, under the strip
    g.fillStyle = AMB; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(W / 2 - 5, 0); g.lineTo(W / 2 + 5, 0); g.lineTo(W / 2, 7); g.closePath(); g.stroke(); g.fill();
    let best = null, ba = 6;
    for (const m of M.marks) {
      let a = Math.atan2(m.x - me.x, -(m.z - me.z)) * 180 / Math.PI - head; a = ((a + 540) % 360) - 180;
      const off = Math.abs(a) > 68, x = W / 2 + clamp(a, -68, 68) * px; g.globalAlpha = off ? 0.5 : 1; shape(g, m.k, x, 36, m.c);
      if (!off && Math.abs(a) < ba) { ba = Math.abs(a); best = m; }
    }
    g.globalAlpha = 1;
    if (best) { g.font = 'bold 11px Consolas, monospace'; outText(g, best.n + '   ' + far(Math.hypot(best.x - me.x, best.z - me.z)), W / 2, 46, best.c); }
  }

  // ---- the minimap: the map as the squad has filled it in, turning with you, closer on foot and further out at speed;
  // the same marks, pinned to the rim when they are beyond it, and the squad as arrows.
  function minimap(dt, me, hide) {
    const c = $('minimap'); if (!c) return; const wrap = $('topright');
    const pic = hide ? null : F.mapPic && F.mapPic(1500); if (wrap) { const on = !!pic; if (c._on !== on) { c._on = on; c.style.visibility = on ? 'visible' : 'hidden'; } } if (!pic) return;
    const g = c.getContext('2d'), S = c.width, h = S / 2, mpp = G.WORLD / pic.width, yaw = F.ctl.yaw;
    const V = me.veh >= 0 && F.veh ? F.veh.list[me.veh] : null, sp = V ? Math.abs(V.v) : Math.hypot(F.ctl.vx || 0, F.ctl.vz || 0);
    const want = clamp(150 + (V ? sp * 14 : 0), 150, 480); mmR += (want - mmR) * Math.min(1, dt * 1.5); const k = h / mmR;
    g.save(); g.clearRect(0, 0, S, S); g.beginPath(); g.arc(h, h, h - 1, 0, 6.2832); g.clip();
    g.fillStyle = '#14160f'; g.fillRect(0, 0, S, S); g.imageSmoothingEnabled = true;
    g.translate(h, h); g.rotate(-yaw); g.scale(k * mpp, k * mpp); g.drawImage(pic, -me.x / mpp, -me.z / mpp);
    g.setTransform(1, 0, 0, 1, 0, 0);
    // a faint ring at 100 m, so you can judge how far things are
    g.strokeStyle = 'rgba(216,210,189,0.16)'; g.lineWidth = 1; g.beginPath(); g.arc(h, h, 100 * k, 0, 6.2832); g.stroke();
    const co = Math.cos(-yaw), sn = Math.sin(-yaw), at = (x, z) => { const dx = (x - me.x) * k, dz = (z - me.z) * k; return [h + dx * co - dz * sn, h + dx * sn + dz * co]; };
    for (const m of M.marks) {
      let q = at(m.x, m.z); const dx = q[0] - h, dy = q[1] - h, l = Math.hypot(dx, dy), rim = l > h - 9; if (rim) q = [h + dx / l * (h - 9), h + dy / l * (h - 9)];
      if (m.k === 'mate' && !rim) { const e = m.e; g.save(); g.translate(q[0], q[1]); g.rotate((e.yaw || 0) - yaw); g.fillStyle = m.c; g.strokeStyle = '#000'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, -6); g.lineTo(4.5, 5); g.lineTo(0, 2.5); g.lineTo(-4.5, 5); g.closePath(); g.stroke(); g.fill(); g.restore(); }
      else { g.globalAlpha = rim ? 0.75 : 1; shape(g, m.k, q[0], q[1], m.c, 0.85); g.globalAlpha = 1; }
    }
    // you, in the middle, pointing up
    g.fillStyle = '#ffffff'; g.strokeStyle = '#000'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(h, h - 8); g.lineTo(h + 5.5, h + 6); g.lineTo(h, h + 3); g.lineTo(h - 5.5, h + 6); g.closePath(); g.stroke(); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineWidth = 3.5; g.beginPath(); g.arc(h, h, h - 2, 0, 6.2832); g.stroke(); g.strokeStyle = 'rgba(216,210,189,0.6)'; g.lineWidth = 1.5; g.stroke();
    g.font = 'bold 12px Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; outText(g, 'N', h + sn * (h - 10), h - co * (h - 10), AMB);
  }

  // ---- the stance figure beside the status marks: standing, crouched or lying
  function stance(st, veh) {
    const c = $('stance'); if (!c) return; const key = veh ? 'v' : st; if (c._k === key) return; c._k = key;
    const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); if (veh) return;
    g.lineCap = 'round'; g.lineJoin = 'round';
    const draw = (lw, col) => {
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = lw;
      g.beginPath();
      if (st === 0) { g.moveTo(13, 9); g.lineTo(13, 19); g.moveTo(13, 19); g.lineTo(10, 28); g.moveTo(13, 19); g.lineTo(16, 28); g.moveTo(13, 12); g.lineTo(9, 18); g.moveTo(13, 12); g.lineTo(18, 16); }
      else if (st === 1) { g.moveTo(12, 14); g.lineTo(14, 21); g.lineTo(19, 22); g.lineTo(18, 28); g.moveTo(14, 21); g.lineTo(9, 26); g.lineTo(9, 28); g.moveTo(12, 16); g.lineTo(18, 18); }
      else { g.moveTo(5, 24); g.lineTo(18, 25); g.lineTo(24, 26); g.moveTo(8, 24); g.lineTo(4, 27); }
      g.stroke();
      const hx = st === 2 ? 3 : st === 1 ? 11 : 13, hy = st === 2 ? 22 : st === 1 ? 10 : 5; g.beginPath(); g.arc(hx, hy, lw === 2 ? 3 : 3 + (lw - 2) / 2, 0, 6.2832); g.fill();
    };
    draw(5, '#000'); draw(2, '#ece6d0');
  }

  // ================================================================ every frame
  M.frame = function (dt, hide) {
    const me = F.me; if (!me) return;
    if (F.state === 'play' && !F.uiOpen) M.playT += dt;
    // how loud you are: on foot by your pace, in a car by its engine, and a shot fills it
    let nz = 0; const V = me.veh >= 0 && F.veh ? F.veh.list[me.veh] : null;
    if (V) nz = (V.fuel !== undefined && V.fuel <= 0) || V.burnt ? 0.03 : clamp((V.def.noise || 120) / 220 * (0.4 + 0.6 * Math.min(1, Math.abs(V.v) / (V.def.vmax || 20))), 0.03, 1);
    else if (!me.downed && !me.out) { const sp = Math.hypot(F.ctl.vx || 0, F.ctl.vz || 0), st = F.ctl.stance | 0; nz = sp > 5.2 ? 0.55 : sp > 2 && st === 0 ? 0.22 : sp > 0.5 ? (st === 2 ? 0.03 : 0.08) : 0; if (me.swimming && sp > 1) nz = Math.max(nz, 0.3); }
    if (F.hudLoud) { nz = Math.max(nz, F.hudLoud); F.hudLoud = 0; }
    noiseK = Math.max(noiseK - dt * 0.45, nz);
    compass(me);
    minimap(dt, me, hide);
  };

  // ================================================================ five times a second
  const esc = t => String(t).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const setHtml = (el, h) => { if (el && el._h !== h) { el._h = h; el.innerHTML = h; } };
  M.slow = function () {
    const me = F.me; if (!me || !F.world) return;
    // the tracker, top left: the story's step and each job going, with how far
    const rows = gather();
    setHtml($('tracker'), rows.map(r => '<div class="tk ' + r.c + '"><div class="tt"><i>' + esc(r.tag) + '</i>' + esc(r.t) + (r.u !== undefined ? (r.u ? '<u>' + r.u + '</u>' : '') : r.d >= 0 ? '<u>' + (r.d < 15 ? 'here' : far(r.d)) + '</u>' : '') + '</div><div class="th">' + esc(r.h) + '</div></div>').join(''));
    // (0.22) a new step or a new place to go: say so once
    const nx = M.next, key = nx ? nx.t + '|' + (nx.r === 0 ? 'go' : Math.round((nx.x || 0) / 10) + ',' + Math.round((nx.z || 0) / 10)) : '';
    if (key !== M.nextKey) { if (M.nextKey !== undefined && nx && F.hud && M.playT > 3) { F.hud.toast('NEXT: ' + nx.h, 6); if (G.Audio.ok && G.Audio.ui) G.Audio.ui(); } M.nextKey = key; }
    // the key hints show for the first few minutes, then fade (they are always on the CONTROLS page)
    const kk = $('keys'); if (kk) { const o = M.playT < 180 ? 1 : M.playT < 184 ? (184 - M.playT) / 4 : 0, os = o.toFixed(2); if (kk._o !== os) { kk._o = os; kk.style.opacity = os; kk.style.display = o > 0 ? '' : 'none'; } }
    // the squad panel, left side, middle
    const mates = F.squad.filter(e => e.here && !e.local);
    setHtml($('squad'), mates.length ? '<div class="sh">SQUAD</div>' + mates.map(e => {
      const hp = clamp(e.hp || 0, 0, 100), d = Math.hypot(e.x - me.x, e.z - me.z), st = e.out ? 'OUT' : e.downed ? 'DOWN ' + Math.max(0, Math.ceil(e.bleed || 0)) + 's' : e.veh >= 0 ? (d > 30 ? far(d) + '  ' : '') + 'DRIVING' : d > 30 ? far(d) : '';
      return '<div class="p' + (e.out || e.downed ? ' down' : '') + '"><div class="nm"><span>' + esc(e.name) + '</span><em>' + st + '</em></div><i><b style="width:' + (e.out ? 0 : Math.round(hp)) + '%"></b></i></div>';
    }).join('') : '');
    // VISIBLE: what the men would make of you just now (light on you, how low, how fast, what hides you)
    let vis = 0;
    if (me._mc) vis = me._mc.exposure;
    else if (F.foes && F.foes.ctxOf) { if (F.foes._lit === undefined) F.foes._lit = 0.8; try { vis = F.foes.ctxOf(me, null).exposure; } catch (e) { vis = 0; } }
    vis = clamp(vis || 0, 0, 1);
    const vb = $('visbar'); if (vb) { vb.style.width = Math.round(vis * 100) + '%'; vb.style.background = vis > 0.6 ? '#e8902c' : vis > 0.3 ? '#d8c890' : '#d8d2bd'; }
    const vw = $('visword'); if (vw) { const t = vis < 0.12 ? 'HIDDEN' : vis < 0.45 ? 'LOW' : 'EXPOSED'; if (vw.textContent !== t) vw.textContent = t; vw.style.color = vis < 0.12 ? '#9fc58a' : vis < 0.45 ? '#d8c890' : '#e8902c'; }
    const nb = $('noisebar'); if (nb) { nb.style.width = Math.round(noiseK * 100) + '%'; nb.style.background = noiseK > 0.6 ? '#e8902c' : '#d8d2bd'; }
    const nw = $('noiseword'); if (nw) { const t = noiseK < 0.04 ? 'SILENT' : noiseK < 0.3 ? 'QUIET' : noiseK < 0.6 ? 'HEARD' : 'LOUD'; if (nw.textContent !== t) nw.textContent = t; nw.style.color = noiseK < 0.3 ? '#9fc58a' : noiseK < 0.6 ? '#d8c890' : '#e8902c'; }
    // stamina, under health
    const sf = $('stamfill'); if (sf) { const s = clamp(F.ctl.stamina === undefined ? 100 : F.ctl.stamina, 0, 100); sf.style.width = Math.round(s) + '%'; sf.className = s < 15 ? 'low' : ''; }
    // the status marks: stance, and anything wrong with you
    stance(F.ctl.stance | 0, me.veh >= 0 || me.out);
    const P = F.phys || {}, chips = [];
    if (me.downed) chips.push([RED, 'BLEEDING OUT ' + Math.max(0, Math.ceil(me.bleed || 0)) + 's']);
    else if (!me.out && me.hp < 35) chips.push([RED, 'BADLY HURT']);
    if (P.limp && P.limp() > 0) chips.push([AMB, 'LIMPING']);
    const br = P.breath === undefined ? 1 : P.breath;
    if (br < 0.995 && me.veh < 0) chips.push(br < 0.3 ? [RED, 'OUT OF AIR'] : br < breathWas ? ['#8fc3d6', 'HOLDING BREATH'] : ['#8fc3d6', 'CATCHING BREATH']);
    breathWas = br;
    if (me.swimming && br >= 0.995) chips.push(['#8fc3d6', 'SWIMMING']);
    if (!me.downed && me.veh < 0 && (F.ctl.stamina || 0) < 15) chips.push([AMB, 'WINDED']);
    setHtml($('chips'), chips.map(c => '<span style="color:' + c[0] + '">' + c[1] + '</span>').join(''));
  };
})(window.G);
