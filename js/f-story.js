'use strict';
// Greyline, Forgotten - stage 7: the story. Owen Strand (Echo) on the radio, the code book, the drain under the north
// fence, Block C and the people in it, the labs under the yard, Halloran in Port Varnock, the mast on Ward Fell and the
// broadcast. Control, the squad's handler at Corvane Group, talks from the start and gives the squad up halfway through.
// Corvane's cleaners come in by helicopter, truck and boat, take The Airstrip, and keep it after the story is over.
// The host decides all of it. It is kept with the island's shared things (F.isl.st), so it is saved and every guest is told.
(function (G) {
  const N = G.Net, F = G.F, X = F.fac, J = F.jobs, { clamp } = G, auth = () => N.mode !== 'guest';
  const T = F.story = { teams: [], car: [], hal: null, bg: null };
  const H = () => F.world.spots.foes, PX = k => H().findIndex(f => f.key === k), site = n => F.world.sites.find(s => s.name === n);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const keyOf = e => (e ? (e.local ? F.chr.key : e.key) : ''), changed = () => F.islChanged(), tellAll = (t, big) => F.tellAll(t, big);
  const day = () => Math.floor((F.absH - F.DAWN) / 24 + 1e-6);
  const NAMES = ['Ian Mercer', 'Sam Kerr', 'Lena Fisk'];
  const PROOF = 16;                                                 // papers 16, 17, 18: the records, the film, the sample

  // ================================================================ what is kept
  // s = the step (0 not begun, 1..8, 9 done); fl = what has happened (see FL); pr = the three people in Block C (st 0 held,
  // 1 following, 3 waiting, 2 safe); pw = the labs' power; mk = who has taken a gas mask; bk = the code book; pt = the
  // transmitter part where Halloran fell; part = 0 Halloran has it, 1 lies where he fell, 2 the squad has it; fu, pa = fuel
  // and car parts in the generator; bt = seconds sent of the broadcast; ow = where Owen stands; gn = the generator; hm =
  // the safehouse the three were brought to; dy = the day each player last had something from Sam or Lena.
  const FL = { intro: 1, drone: 2, droneDown: 4, inside: 8, labs: 16, air: 32, hal1: 64, hal2: 128, hal3: 256, send: 512, team2: 1024, done: 2048, mor: 4096 };
  F.storyFresh = () => ({ s: 0, fl: 0, pr: [0, 1, 2].map(() => ({ st: 0, x: 0, y: 0, z: 0, yaw: 0, by: -1 })), pw: 1, mk: [], bk: null, pt: null, part: 0, fu: 0, pa: 0, bt: 0, ow: null, gn: null, hm: -1, dy: {} });
  const v3 = a => (Array.isArray(a) && a.length >= 3 && a.every(isFinite) ? a.slice(0, 4).map(Number) : null);
  F.storyFix = function (i) {
    const o = F.storyFresh(); if (!i || typeof i !== 'object') return o;
    o.s = clamp(i.s | 0, 0, 9); o.fl = i.fl | 0; o.pw = i.pw === 0 ? 0 : 1; o.part = clamp(i.part | 0, 0, 2); o.fu = clamp(i.fu | 0, 0, 9); o.pa = clamp(i.pa | 0, 0, 9); o.bt = clamp(+i.bt || 0, 0, 400); o.hm = i.hm === undefined ? -1 : i.hm | 0;
    if (Array.isArray(i.pr)) o.pr = [0, 1, 2].map(k => { const q = i.pr[k] || {}; return { st: q.st === 2 ? 2 : q.st ? 3 : 0, x: +q.x || 0, y: +q.y || 0, z: +q.z || 0, yaw: +q.yaw || 0, by: -1 }; });
    o.mk = (i.mk || []).map(k => String(k).slice(0, 24)).slice(-32); o.bk = v3(i.bk); o.pt = v3(i.pt); o.ow = v3(i.ow); o.gn = v3(i.gn);
    if (Array.isArray(i.hp) && i.hp.length === 3 && i.hp.every(v3)) o.hp = i.hp.map(v3);
    for (const k in i.dy || {}) if (Array.isArray(i.dy[k])) o.dy[String(k).slice(0, 24)] = [i.dy[k][0] | 0, i.dy[k][1] | 0, i.dy[k][2] | 0];
    if (o.fl & FL.send) { o.fl &= ~FL.send; o.bt = 0; }                       // a broadcast cut off by the save starts again
    return o;
  };
  const S = T.s = () => F.isl.st || (F.isl.st = F.storyFresh());
  const has = b => !!(S().fl & b);
  const lab = () => { const s = site('restricted'); return s && s.lab; };

  // ================================================================ the radio
  // The host says each line, a few seconds apart, and every machine shows it in the chat.
  const Q = []; let qT = 0;
  const say = (who, text, gap) => { if (auth()) Q.push([who || '', text, gap === undefined ? 5 : gap]); };
  function sayNow(who, text) { show([who, text]); if (N.peers.size) N.send('syR', [who, text]); }
  function show(m) { if (!F.hud || !m) return; F.hud.line(m[0] || null, m[1], !!m[0] && m[0] !== 'Owen'); if (G.Audio.ok && m[0] && m[0] !== 'Owen' && G.Audio.ui) G.Audio.ui(); }
  N.on('syR', m => { if (N.mode === 'guest' && F.live() && Array.isArray(m)) show(m); });
  function radioTick(dt) { if (qT > 0) { qT -= dt; return; } const m = Q.shift(); if (!m) return; sayNow(m[0], m[1]); qT = m[2]; }

  // ================================================================ where things are
  let owC = null;
  function owenAt() {
    const st = S(); if (st.ow) return st.ow; if (owC && owC.w === F.world) return owC.p; const s = site('radar'); if (!s) return null; const c = Math.cos(s.rot || 0), n = Math.sin(s.rot || 0), w = F.world;
    const x0 = s.x + 12 * c + 6 * n, z0 = s.z + 12 * n - 6 * c, q = F.freeSpot(x0, z0, 0, 2.6, 5150, 0.4) || { x: x0, z: z0, y: w.floorAt(x0, z0, s.y + 1) };
    if (auth()) { st.ow = [q.x, w.floorAt(q.x, q.z, s.y + 1), q.z, (s.rot || 0) + Math.PI]; changed(); return st.ow; }
    owC = { w, p: [q.x, w.floorAt(q.x, q.z, s.y + 1), q.z, (s.rot || 0) + Math.PI] }; return owC.p;
  }
  function genAt() {
    const st = S(); if (st.gn) return st.gn; const s = site('radar'); if (!s || !auth()) return null; const c = Math.cos(s.rot || 0), n = Math.sin(s.rot || 0);
    const x0 = s.x + 2 * c + 13 * n, z0 = s.z + 2 * n - 13 * c, q = F.freeSpot(x0, z0, 0, 7, 4242, 1.1) || { x: x0, z: z0, y: F.world.heightAt(x0, z0) };
    st.gn = [q.x, q.y, q.z]; changed(); return st.gn;
  }
  // inside the restricted area's underground: 1 Block C, 2 the labs, 3 the drain; and in a room that leaks
  const inBox = (b, x, y, z) => x >= b[0] && z >= b[1] && x <= b[2] && z <= b[3] && y >= b[4] && y <= b[5];
  T.where = function (x, y, z) {
    const L = lab(); if (!L) return 0; if (Math.abs(x - L.block[0]) > 140 || Math.abs(z - L.block[1]) > 170) return 0;
    for (const b of L.levels) if (inBox(b, x, y, z)) return 2;
    if (inBox(L.tunnel, x, y, z)) return 3; if (inBox(L.block, x, y, z)) return 1; return 0;
  };
  T.gas = (x, y, z) => { const L = lab(); return !!L && L.gas.some(b => inBox(b, x, y, z)); };

  // ================================================================ the men: Block C's guards, Corvane's in the labs, Halloran, the cleaners
  const K = G.Figure.kit, SK = [[168, 128, 98], [150, 112, 84], [184, 146, 116], [128, 92, 66]];
  function look(e, kind) {
    const r = G.rng(G.hashI(e.idx, 0x5717, F.world.seed ^ 0xC0A7)), sk = SK[(r() * SK.length) | 0];
    if (kind === 'cleaner') { e.kit = K({ skin: sk, hair: [34, 28, 24], shirt: [46, 48, 52], trousers: [40, 42, 46], boots: [26, 26, 26], gloves: [30, 30, 32], vest: 'carrier', vestCol: [30, 32, 34], pouchCol: [24, 26, 28], hat: 'helmet', hatCol: [36, 38, 40], sleeves: 'long', scarf: [28, 28, 30], beard: false, scale: 1.0 + r() * 0.06 }); return; }
    if (kind === 'corv') { e.kit = K({ skin: sk, hair: [44, 34, 26], shirt: [96, 100, 104], trousers: [70, 74, 80], boots: [30, 30, 32], vest: 'rig', vestCol: [56, 60, 66], hat: 'cap', hatCol: [50, 54, 60], sleeves: 'long', beard: r() < 0.3, scale: 0.98 + r() * 0.06 }); return; }
    if (kind === 'staff') { e.kit = K({ skin: sk, hair: [r() < 0.5 ? 120 : 44, 96, 70], shirt: [170, 184, 196], trousers: [80, 82, 86], boots: [40, 38, 36], coat: [214, 214, 206], sleeves: 'long', beard: r() < 0.3, bald: r() < 0.3, scale: 0.94 + r() * 0.06 }); return; }
    if (kind === 'hal') { e.kit = K({ skin: [176, 134, 104], hair: [96, 90, 84], shirt: [70, 66, 60], trousers: [52, 50, 48], boots: [30, 28, 26], coat: [112, 112, 108], sleeves: 'long', beard: true, holster: true, hat: '', scale: 1.07 }); return; }
    if (kind === 'bg') { e.kit = K({ skin: sk, hair: [30, 26, 22], shirt: [50, 50, 52], trousers: [40, 40, 42], boots: [24, 24, 24], coat: [36, 36, 38], vest: 'carrier', vestCol: [44, 44, 46], sleeves: 'long', bald: true, beard: true, scale: 1.12 }); }
  }
  function cleaner(e) {
    if (!e) return e; e.fac = 1; e.cl = 1; e.vestDrop = 1; e.rush = false; look(e, 'cleaner');
    if (auth()) { e.hp = 190; e.vest = 1; e.skill = 1.35; e.seeK = 1.15; }
    const r = G.rng(G.hashI(e.idx, 0x77C1, 5)); e.gunName = r() < 0.5 ? 'carbine' : r() < 0.6 ? 'smg' : 'battle'; e.gun = G.Figure.GUNS[e.gunName]; return e;
  }
  function corv(e, staff) {
    if (!e) return e; e.fac = 1; e.corv = 1; e.keep = 1; e.rush = false; look(e, staff ? 'staff' : 'corv');
    if (auth()) { e.hp = staff ? 100 : 160; e.vest = staff ? 0 : 1; e.skill = staff ? 0.8 : 1.2; }
    e.gunName = staff ? 'pistol' : 'smg'; e.gun = G.Figure.GUNS[e.gunName]; return e;
  }
  const mk0 = F.mkFill;
  F.mkFill = function (p, d, g, src) {
    const f = mk0(p, d, g, src);
    if (src && src.e !== undefined) f.sty = src.sty | 0;
    else if (auth()) { const st = S(); f.sty = (st.part ? 1 : 0) | (st.fl & FL.air ? 2 : 0); }
    else f.sty = F.fill ? F.fill.sty | 0 : 0;
    return f;
  };
  const place0 = F.placeFoes;
  F.placeFoes = function () {
    place0(); const foes = F.foes, w = F.world, L = lab(), sty = F.fill.sty | 0, np = F.fill.p | 0 || 1;
    T.teams = []; T.hal = T.bg = null; T.air = -1; T.labMen = [];
    if (L) {
      const add = (q, kind, n) => { for (let i = 0; i < n; i++) { const a = i * 2.1, x = q[0] + Math.cos(a) * 1.4 * i, z = q[2] + Math.sin(a) * 1.4 * i; const o = { site: { x, z, y: q[1] - 0.25, type: 'lab' }, role: 'guard', state: 'post', base: 'post', yaw: q[3], hold: -6 }; let e = foes.addMan(x, z, o); if (!e) continue; if (kind === 'gar') e = X.dress(e, 1); else corv(e, kind === 'staff'); e.yaw = q[3]; e.home = { x: e.x, z: e.z, yaw: q[3] }; T.labMen.push(e); } };
      for (const q of L.out) add([q[0], q[1] + 0.05, q[2], Math.PI / 2], 'gar', 1);
      L.posts.forEach((P, k) => P.forEach((q, i) => add(q, k === 0 ? 'gar' : k === 4 ? 'staff' : 'corv', i === 0 && np >= 3 && k > 0 && k < 4 ? 2 : 1)));
    }
    { const k = PX('oilrig'); for (const e of (k >= 0 && X.men[k]) || []) cleaner(e); }          // (0.26: they hold the oil rig)
    // Halloran and his bodyguard, in Port Varnock, until he is dead
    const vk = PX('varnock');
    if (!(sty & 1) && vk >= 0) {
      const f = H()[vk], q = f.posts[0] || f, yaw = q.yaw || 0;
      const h = X.dress(foes.addMan(q.x + Math.cos(yaw) * 2, q.z + Math.sin(yaw) * 2, { site: w.sites.find(s => s.name === 'varnock') || null, role: 'guard', state: 'post', base: 'post', yaw, hold: vk }), 0);
      const b = X.dress(foes.addMan(q.x - Math.cos(yaw) * 1.6, q.z - Math.sin(yaw) * 1.6, { site: w.sites.find(s => s.name === 'varnock') || null, role: 'heavy', state: 'post', base: 'post', yaw, hold: vk }), 0);
      if (h) { h.hal = 1; h.rush = false; h.keep = 1; look(h, 'hal'); h.gunName = 'battle'; h.gun = G.Figure.GUNS.battle; if (auth()) { h.hp = 720; h.skill = 1.5; h.vest = 1; } h.yaw = yaw; h.home = { x: h.x, z: h.z, yaw }; T.hal = h; if (X.men[vk]) X.men[vk].push(h); }
      if (b) { b.bg = 1; b.rush = false; b.keep = 1; look(b, 'bg'); b.gunName = 'mg'; b.gun = G.Figure.GUNS.mg; if (auth()) { b.hp = 380; b.skill = 1.35; b.vest = 2; } b.yaw = yaw; b.home = { x: b.x, z: b.z, yaw }; T.bg = b; if (X.men[vk]) X.men[vk].push(b); }
    }
    T.air = PX('airstrip'); T.dressed = -1; airDress();
    if (auth()) { const hf = foes.holdFire; if (hf && !hf._st) { foes.holdFire = (e, p) => (e.cl || e.corv ? false : hf(e, p)); foes.holdFire._st = 1; } }
    if (!foes._stCtx) { foes._stCtx = 1; const c0 = foes.ctxOf; foes.ctxOf = function (p, env) { const C = c0.call(this, p, env); dark(p, C); return C; }; }
  };
  // Underground the daylight does not reach: the bulbs, while the power is on, and your own lamp.
  function dark(p, C) {
    const k = T.where(p.x, p.y, p.z); if (!k) return;
    let L = k === 2 ? (S().pw ? 0.5 : 0.07) : k === 3 ? 0.3 : 0.45; if (p.light) L = Math.max(L, 0.6); if (p.flash) L = Math.max(L, 0.85);
    const st = p.stance | 0, sp = Math.hypot(p.vx || 0, p.vz || 0); C.light = L; C.cover = 0;
    C.exposure = clamp((L - 0.08) * 1.15, 0.03, 1) * (st === 2 ? 0.35 : st === 1 ? 0.65 : 1) * (sp > 5 ? 1.25 : sp > 1.5 ? 1 : 0.8);
  }
  // Once the cleaners hold The Airstrip, the men there are theirs.
  function airDress() {
    if (!(S().fl & FL.air) || T.air < 0 || !X.men || T.dressed === F.fill.gen) return; T.dressed = F.fill.gen;
    for (const e of X.men[T.air] || []) if (e.alive) cleaner(e);
  }
  // A team brought in: the same men, in the same order, on every machine.
  function team(m) {
    const foes = F.foes; if (!foes || !foes.addMan) return; const n = clamp(m[3] | 0, 1, 8), x = +m[1], z = +m[2], gx = +m[4], gz = +m[5];
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.2832, r = 2.4 + (i % 2) * 1.6; let px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; const w = F.world;
      if (w.waterAt(px, pz) > w.heightAt(px, pz) - 0.2) { px = x; pz = z; }
      const e = cleaner(foes.addMan(px, pz, { site: null, role: 'patrol', state: 'raid', base: 'post', hold: -5 })); if (!e) continue;
      e.goal = { x: gx + Math.cos(a) * 7, z: gz + Math.sin(a) * 7 }; e.home = { x: e.goal.x, z: e.goal.z, yaw: 0 }; e.keep = 0; e.aw = 0.6; T.teams.push(e);
    }
  }
  N.on('syM', m => { if (N.mode === 'guest' && F.live() && Array.isArray(m)) team(m); });

  // ================================================================ what brings them: a helicopter, a truck, a boat
  // k 0 helicopter, 1 truck, 2 boat. P = points [x, y, z, wait]; it goes from one to the next at v m/s and waits at each.
  // At point di the team gets out (the host sends who).
  let carN = 1;
  function carry(c) { c.t = 0; c.i = 0; c.w = c.P[0][3]; c.x = c.P[0][0]; c.y = c.P[0][1]; c.z = c.P[0][2]; c.yaw = 0; c.dropped = false; c.spin = 0; T.car.push(c); }
  N.on('syC', m => { if (N.mode === 'guest' && F.live() && m) carry({ id: m.id, k: m.k, P: m.P, v: m.v, di: m.di, n: 0 }); });
  function carTick(dt) {
    for (let i = T.car.length - 1; i >= 0; i--) {
      const c = T.car[i]; c.t += dt; c.spin += dt * 30;
      if (c.w > 0) { c.w -= dt; if (c.i === c.di && !c.dropped && auth() && c.w < c.P[c.i][3] - 2) drop(c); continue; }
      if (c.i >= c.P.length - 1) { T.car.splice(i, 1); continue; }
      const q = c.P[c.i + 1], dx = q[0] - c.x, dy = q[1] - c.y, dz = q[2] - c.z, d = Math.hypot(dx, dy, dz), st = c.v * dt * (c.k === 0 && c.i === 0 && d < 120 ? clamp(d / 120, 0.25, 1) : 1);
      if (Math.hypot(dx, dz) > 0.5) { const a = Math.atan2(dx, -dz); let da = a - c.yaw; da -= Math.round(da / 6.2832) * 6.2832; c.yaw += da * Math.min(1, dt * (c.k === 0 ? 1.5 : 4)); }
      if (d <= st) { c.x = q[0]; c.y = q[1]; c.z = q[2]; c.i++; c.w = q[3]; if (c.i === c.di && !c.w && auth()) drop(c); }
      else { c.x += dx / d * st; c.y += dy / d * st; c.z += dz / d * st; }
      if (c.k === 1) c.y = F.world.floorAt(c.x, c.z, F.world.heightAt(c.x, c.z) + 0.6);
    }
  }
  function drop(c) {
    if (c.dropped) return; c.dropped = true; const w = F.world; let x = c.dropAt ? c.dropAt[0] : c.x, z = c.dropAt ? c.dropAt[1] : c.z;
    if (c.k === 1) { x += Math.cos(c.yaw) * 3; z += Math.sin(c.yaw) * 3; }
    const m = [c.id, Math.round(x * 10) / 10, Math.round(z * 10) / 10, c.n, Math.round(c.gx), Math.round(c.gz)]; team(m); if (N.peers.size) N.send('syM', m);
    if (c.k === 0 && F.fx) for (let i = 0; i < 8; i++) F.fx.puff(x + (Math.random() - 0.5) * 8, w.heightAt(x, z) + 0.4, z + (Math.random() - 0.5) * 8, 4, 2);
  }
  // Host: send a team of n at (x, z), going for (gx, gz).
  function sendTeam(k, x, z, n, gx, gz) {
    const w = F.world, m = w.spots.mid, h = w.heightAt(x, z); let P = null, di = 1, v = 40;
    if (k === 1) {                                                   // a truck up the nearest road
      let best = null, bd = 1e9; for (const rd of w.roads) for (let i = 0; i < rd.pts.length; i++) { const q = rd.pts[i], d = Math.hypot(q[0] - x, q[1] - z); if (d < bd) { bd = d; best = { rd, i }; } }
      if (best && bd < 260) {
        const pts = best.rd.pts, dir = best.i > pts.length / 2 ? -1 : 1, L = []; let len = 0, j = best.i;
        while (j - dir >= 0 && j - dir < pts.length && len < 380) { const a = pts[j], b = pts[j - dir]; len += Math.hypot(a[0] - b[0], a[1] - b[1]); j -= dir; }
        for (let q = j; q !== best.i + dir && q >= 0 && q < pts.length; q += dir) L.push([pts[q][0], w.heightAt(pts[q][0], pts[q][1]), pts[q][1], 0]);
        if (L.length >= 3) { L[L.length - 1][3] = 240; P = L; di = L.length - 1; v = 11; }
      }
      if (!P) k = 0;
    }
    if (k === 2) {                                                   // a fast boat onto the nearest beach
      let best = null, bd = 1e9; for (const q of J.spots().land) { const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; best = q; } }
      if (best && bd < 600) { P = [[best.bx + best.dx * 320, 0, best.bz + best.dz * 320, 0], [best.bx, 0, best.bz, 240]]; di = 1; v = 16; x = best.x; z = best.z; }
      else k = 0;
    }
    if (k === 0) {
      let dx = x - m.x, dz = z - m.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      P = [[x + dx * 1100, h + 95, z + dz * 1100, 0], [x, h + 16, z, 9], [x - dz * 900, h + 130, z + dx * 900, 0]]; di = 1; v = 42;
    }
    const c = { id: carN++, k, P, v, di, n, gx, gz, dropAt: k === 2 ? [x, z] : null }; carry(c); if (N.peers.size) N.send('syC', { id: c.id, k, P, v, di });
    return c;
  }
  T.sendTeam = sendTeam;                                             // (for the test scripts)
  const crew = () => Math.min(7, 3 + (F.squad.filter(e => e.here).length || 1));

  // ================================================================ the steps
  const OBJ = [
    null,
    st => ({ t: 'Answer Echo', h: 'Echo wants Harrow 2\'s tag. Follow the evidence wall\'s lead to the Restricted Area\'s fence.', at: () => { const s = site('restricted'); return s && [s.x, s.z, 150]; } }),
    st => ({ t: 'The listening post', h: 'Bring the tag to Owen Strand at the listening post on Ward Fell, by the Radar Station.', at: () => { const o = owenAt(); return o && [o[0], o[2], 30]; } }),
    st => ({ t: 'The code', h: 'Steal Owen\'s door code book from the office at Garrison Base. The garrison holds it.', at: () => { const s = site('garrison'); return s && [s.x, s.z, 70]; } }),
    st => { const n = st.pr.filter(p => p.st === 2).length; return { t: 'Block C', h: n || st.pr.some(p => p.st) ? 'Bring Ian, Sam and Lena to any safehouse you have found (' + n + ' of 3 safe).' : 'Go in through the drain under the north fence, and free the people held in Block C.', at: () => { const L = lab(); return L && [L.drain[0], L.drain[2], 30]; } }; },
    st => { const n = [0, 1, 2].filter(i => F.isl.clues.indexOf(PROOF + i) >= 0).length; return { t: 'The labs', h: 'Go down into the labs under Block C and bring out the proof: the test records, the film and the sample (' + n + ' of 3). Some rooms leak: take a gas mask.', at: () => { const s = site('restricted'); return s && [s.x - 10, s.z + 10, 70]; } }; },
    st => ({ t: 'Halloran', h: st.part ? 'Pick up the transmitter part where Halloran fell.' : 'Halloran has the mast\'s transmitter part. Find him in Port Varnock: a long grey coat, and a bodyguard.', at: () => { if (st.part && st.pt) return [st.pt[0], st.pt[2], 15]; const f = H()[PX('varnock')]; return f && [f.x, f.z, f.r + 20]; } }),
    st => ({ t: 'Power for the mast', h: 'Get the Radar Station\'s generator running: 3 cans of fuel (' + st.fu + ' in) and 4 car parts (' + st.pa + ' in).', at: () => { const g = st.gn || genAt(); return g && [g[0], g[2], 20]; } }),
    st => ({ t: 'The broadcast', h: st.fl & FL.send ? 'Hold the Radar Station while Owen sends: ' + Math.floor(st.bt / 3) + '% sent.' : 'When the squad is ready, tell Owen to start sending, then hold the Radar Station until it is out.', at: () => { const o = owenAt(); return o && [o[0], o[2], 120]; } }),
    st => ({ t: 'It is out', h: 'The proof is out. Corvane\'s cleaners still hold The Airstrip.', at: () => null })
  ];
  // (0.13.2) the steps' names alone, for the save slot cards on the title (no world needed)
  F.STORY_STEPS = ['', 'Answer Echo', 'The listening post', 'The code', 'Block C', 'The labs', 'Halloran', 'Power for the mast', 'The broadcast', 'It is out'];
  T.obj = () => { const st = S(); return st.s >= 1 && OBJ[st.s] ? OBJ[st.s](st) : null; };
  // (0.22) What to do next, always, from the first minute: { t, h, x, z, r, ex, pin, d }. x, z, r is the area to search
  // (r 0: go straight there; r -1: nowhere to show); ex is the exact spot, and pin is ex once you are inside the area.
  const LEADS = ['s1', 's2', 's3', 's4', 's5'];
  function wallAt() {                                                // the evidence wall in the nearest safehouse found
    const me = F.me, L = F.world.spots.safehouses; if (!F.safeMask || !me) return null; const i = F.nearSafe(me.x, me.z), h = L[i]; if (!h) return null;
    let e = null; try { const P = F.base && F.base.places ? F.base.places() : null; e = P && P[i] && P[i].ev; } catch (err) { e = null; }
    return { x: h.x, z: h.z, ex: e ? [e.x, e.z] : [h.x, h.z], n: h.name };
  }
  function placeNear(x, z) { let b = null, bd = 450; for (const p of F.world.spots.places) { if (p.kind === 's') continue; const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; b = p; } } return b ? b.name : ''; }
  let paper = null;                                                 // the paper being looked for, kept until it is found
  function leadNext() {                                              // before Echo: papers, then the evidence wall's leads
    const js = J.s(), me = F.me, cl = F.isl.clues, w = wallAt(), at = (h, q) => q && { h, x: q.x, z: q.z, r: 0, ex: q.ex };
    const on = js.on.find(j => LEADS.indexOf(j.nk) >= 0);
    if (on) { if (J.inHand ? J.inHand(on) : on.st === 2) return at('Take what you found back to the evidence wall in ' + (w ? w.n : 'your safehouse') + '.', w); return { h: on.h, x: on.x, z: on.z, r: on.r, ex: on.th ? [on.th.x, on.th.z] : null }; }
    const op = js.open.find(j => LEADS.indexOf(j.nk) >= 0);
    if (op) return at('A new lead is on the evidence wall in ' + (w ? w.n : 'your safehouse') + ': "' + op.t + '". Look at the wall (F) and take it.', w);
    const nx = LEADS.find(k => js.done.indexOf(k) < 0); if (!nx) return null;
    const need = J.NAMED[nx].papers - cl.length;
    if (need <= 0) return at('Look at the evidence wall in ' + (w ? w.n : 'your safehouse') + ' for your next lead.', w);
    if (!paper || paper.w !== F.world || cl.indexOf(paper.c.clue) >= 0) {
      let b = null, bd = 1e18;
      for (const c of F.loot.list) { if (c.clue < 0 || c.clue > 15 || cl.indexOf(c.clue) >= 0) continue; const d = Math.hypot(c.x - me.x, c.z - me.z) + (c.isle || (F.CLUES[c.clue] || {}).far ? 4000 : 0); if (d < bd) { bd = d; b = c; } }
      paper = b ? { c: b, w: F.world } : null;
    }
    const b = paper && paper.c;
    if (!b) return at('Look at the evidence wall in ' + (w ? w.n : 'your safehouse') + '.', w);
    const a = b.id * 2.399, pl = placeNear(b.x, b.z);
    return { h: 'Find ' + need + ' more ' + (need === 1 ? 'paper' : 'papers') + ' (the squad has ' + cl.length + '). One is in a ' + b.kind + (pl ? ' near ' + pl : ' in the marked area') + '. Then look at the evidence wall in your safehouse.', x: b.x + Math.cos(a) * 24, z: b.z + Math.sin(a) * 24, r: 60, ex: [b.x, b.z] };
  }
  function exact(st) {
    const L = lab(), xz = p => p && [p[0], p[2]];
    switch (st.s) {
      case 2: case 8: return xz(owenAt());
      case 3: return xz(st.bk);
      case 4: { const k = st.pr.findIndex(p => p.st === 3); if (k >= 0) return [st.pr[k].x, st.pr[k].z]; if (!L) return null; if (!(st.fl & FL.inside)) return [L.drain[0], L.drain[2]]; const i = st.pr.findIndex(p => p.st === 0); return i >= 0 ? xz(L.cells[i]) : null; }
      case 5: { if (!L) return null; const i = [0, 1, 2].find(k => F.isl.clues.indexOf(PROOF + k) < 0); return i === undefined ? null : xz(L.proof[i]); }
      case 6: return st.part === 1 && st.pt ? xz(st.pt) : T.hal && T.hal.alive ? [T.hal.x, T.hal.z] : null;
      case 7: return xz(st.gn);
    }
    return null;
  }
  T.next = function () {
    const me = F.me; if (!me || !F.world || !F.isl) return null; const st = S();
    let g = st.s <= 1 ? leadNext() : null;
    if (!g && st.s >= 1 && OBJ[st.s]) {
      const o = OBJ[st.s](st), a = o.at();
      if (st.s === 4 && st.pr.some(p => p.st === 1)) { const w = wallAt(); g = w ? { h: o.h, x: w.x, z: w.z, r: 0, ex: [w.x, w.z] } : null; }
      if (!g) g = a ? { h: o.h, x: a[0], z: a[1], r: a[2], ex: exact(st) } : { h: o.h, r: -1 };
    }
    if (!g) { const w = wallAt(); g = w ? { h: 'Look at the evidence wall in ' + w.n + '.', x: w.x, z: w.z, r: 0, ex: w.ex } : { h: 'Find a safehouse, and look at its evidence wall.', r: -1 }; }
    g.t = st.s >= 1 && OBJ[st.s] ? OBJ[st.s](st).t : 'What happened to Harrow';
    if (g.r === 0 && g.ex) { g.x = g.ex[0]; g.z = g.ex[1]; }
    const inA = g.r >= 0 && Math.hypot(me.x - g.x, me.z - g.z) < Math.max(g.r, 1);
    g.pin = inA && g.ex ? g.ex : null;
    g.d = g.pin ? Math.hypot(me.x - g.pin[0], me.z - g.pin[1]) : g.r >= 0 ? Math.max(0, Math.hypot(me.x - g.x, me.z - g.z) - g.r) : -1;
    g.inA = inA;
    return g;
  };
  function step(n) {
    const st = S(); if (st.s >= n) return; st.s = n; changed();
    if (n > 1) F.perks.give(n === 9 ? 600 : 200, 'Story: ' + OBJ[n - 1](st).t, -1);
    const o = OBJ[n] && OBJ[n](st); if (o && n < 9) tellAll('The story: ' + o.t + '. ' + o.h, true);
  }
  T.step = step;

  // what each step says, and when
  function begin1() {
    say('Echo', 'Is this channel clear? This is Echo. I have been listening to you for days.', 6);
    say('Echo', 'You read Halloran\'s orders, so you know Harrow did not just go quiet.', 6);
    say('Echo', 'I will not trust you until you prove you are not Corvane\'s. Harrow 2 left his tag on the Restricted Area\'s fence. Bring it to me.', 7);
    say('Control', 'Ignore that channel. Whoever it is, they are not on our side.', 6);
  }
  function begin2() { say('Echo', 'You have the tag. Good. I am at the listening post on Ward Fell, by the Radar Station. Come quietly.', 6); }
  function begin3Book() { const g = site('garrison'); if (g) { const q = F.freeSpot(g.x, g.z, 4, 26, (Math.random() * 1e9) | 0, 0.8) || { x: g.x, z: g.z, y: F.world.heightAt(g.x, g.z) }; S().bk = [q.x, q.y + 0.02, q.z]; } }
  function begin3() {
    begin3Book();
    say('Owen', 'That is his tag. Ian Mercer, Harrow 2. He threw it over the wire so that somebody would find it.', 6);
    say('Owen', 'My name is Owen Strand. I was Harrow\'s radio man. Corvane hired us to guard this island, and then we saw what was under that prison.', 7);
    say('Owen', 'They test a nerve agent down there. On the miners from Gallery 4, on anyone. Halloran sold us out, and the rest of Harrow went into Block C.', 7);
    say('Owen', 'There is a way in: a drain under the north fence. Its gate has a code lock, and the code book is in the office at Garrison Base.', 7);
    say('Control', 'Control. You have met Strand. He is unwell, and he is lying to you. Walk away from him.', 6);
    say('Owen', 'Hear that? That is Corvane. And that up there is their drone. They know where I am now.', 6);
  }
  function begin4() {
    say('Echo', 'You have the book. The code is on the last page. The drain comes up inside Block C.', 6);
    say('Echo', 'Find Ian, and whoever else is still alive in there, and bring them to one of your safehouses.', 6);
    say('Control', 'Last warning. Put the book back, and go home.', 6);
  }
  function inside() {
    say('Control', 'You were told. I have given Corvane your position. Nothing personal.', 5);
    say('Control', 'A cleaning team is on its way. They do not take prisoners.', 6);
    say('Echo', 'A helicopter is coming in from the sea! It is putting men down by the drain. Get them out, fast.', 6);
    const L = lab(); if (L) sendTeam(0, L.drain[0] + 6, L.drain[2] - 30, crew(), L.drain[0], L.drain[2] - 6);
  }
  function begin5() {
    say('Ian Mercer', 'We are out. Owen, can you hear me? I will take the set here and stay on the radio with you.', 6);
    say('Echo', 'Ian! Good. Now we need proof, or nobody will ever believe any of this.', 6);
    say('Echo', 'Under Block C there are labs, three floors down. Bring out the test records, the film they made and a sample from the cold store.', 7);
    say('Echo', 'Some of those rooms still leak. There are gas masks in the kit room on the first floor.', 6);
    say('Echo', 'And bad news: Corvane has put a team down at The Airstrip. They have taken it from the garrison.', 6);
    S().fl |= FL.air; T.dressed = -1; airDress();
  }
  function begin6() {
    say('Echo', 'That is enough to hang them. Now we need to be heard.', 6);
    say('Echo', 'The mast on Ward Fell can reach the mainland, but its transmitter part is gone. Halloran took it, and he means to sell it to Corvane.', 7);
    say('Echo', 'He is in Port Varnock, with a bodyguard. He wears a long grey coat.', 6);
    if (S().part) say('Ian Mercer', 'Wait. Halloran is already dead. Whoever did it, the part is still lying where he fell.', 6);
  }
  function begin7() { say('Echo', 'That is it. Bring it here. The station\'s generator has been dry for years: it wants three cans of fuel and four car parts.', 7); genAt(); }
  function begin8() {
    say('Echo', 'Power is on, and the part is in. The moment I start sending, every Corvane team on Haldrey will come for this hill.', 7);
    say('Echo', 'Tell me when you are ready.', 5);
  }

  // ================================================================ the host, twice a second
  let tickT = 0, introT = 18, gasT = 0, warnT = 0, awayT = 0, waveI = 0;
  // [time, what is sent, who says it, the line, the line if it has to come by helicopter instead]
  const WAVES = [[15, 0, 'Ian Mercer', 'A helicopter, coming in from the sea!'], [80, 1, 'Ian Mercer', 'A truck on the road up the fell, full of them!', 'Another helicopter, coming in low!'], [150, 2, 'Ian Mercer', 'A fast boat, coming in to the shore! They will come up from the beach.', 'Another helicopter, in from the sea!'], [215, 0, 'Ian Mercer', 'Another helicopter! Hold on!']];
  function hostTick(dt) {
    const st = S(), w = F.world, L = lab(), here = F.squad.filter(e => e.here && !e.out); let ch = false;
    if (!(st.fl & FL.intro) && (introT -= dt) <= 0) {
      st.fl |= FL.intro; ch = true;
      say('Control', 'This is Control. Corvane Group sent you to Haldrey, so you answer to me.', 6);
      say('Control', 'A team called Harrow came here a month ago and went quiet. Find out what happened to them, and keep away from the Restricted Area.', 7);
      say('Control', st.s || F.isl.clues.length > 2 ? 'I see you have been busy. Carry on, and keep me informed.' : 'Use the evidence wall in your safehouse. I will call when I need you.', 6);
    }
    // the steps that move on by themselves
    if (st.s === 0 && (J.s().done.indexOf('s4') >= 0 || F.isl.clues.indexOf(12) >= 0)) { step(1); begin1(); ch = true; }
    if (st.s === 1 && F.isl.clues.indexOf(12) >= 0) { step(2); begin2(); ch = true; }
    if (st.s >= 3 && !(st.fl & FL.drone)) { st.fl |= FL.drone; ch = true; }
    // (0.13) Morrow Isle's files are on the evidence wall: Corvane Group sends its cleaners to the nearest safehouse
    if (!(st.fl & FL.mor) && J.s().done.indexOf('mrec') >= 0 && here.length) {
      st.fl |= FL.mor; ch = true; const e = here[0]; let h = null, bd = 1e9;
      for (const q of w.spots.safehouses) { const d = Math.hypot(q.x - e.x, q.z - e.z); if (d < bd) { bd = d; h = q; } }
      if (h) { say('Control', 'You have put the Morrow Isle files on your wall. That was not wise. Corvane Group wants them back, and the people who have read them gone.', 7); sendTeam(0, h.x + 70, h.z + 40, crew(), h.x, h.z); say('Ian Mercer', 'A helicopter, coming in low toward the safehouse!', 4); }
    }
    if (st.s === 3 && !st.bk) { begin3Book(); ch = true; }
    if (!st.ow && site('radar')) owenAt();
    if (st.hm >= 0 && !st.hp) { helpers(); ch = true; }
    // Block C, and the three held there
    if (L) {
      if (L.gate && st.s < 4 && L.gate.open) G.setDoor(w, L.gate, false, {});
      L.cellDoor.forEach((d, i) => { if (st.pr[i].st === 0 && d.open) G.setDoor(w, d, false, {}); });
      if (st.s === 4 && !(st.fl & FL.inside) && here.some(e => { const k = T.where(e.x, e.y, e.z); return k === 1 || (k === 3 && e.z > L.block[1] - 30); })) { st.fl |= FL.inside; ch = true; inside(); }
      if (st.s === 4 && st.pr.every(p => p.st === 2)) { step(5); begin5(); ch = true; }
      if (st.s >= 5 && !(st.fl & FL.team2) && [0, 1, 2].filter(i => F.isl.clues.indexOf(PROOF + i) >= 0).length >= 2) { st.fl |= FL.team2; ch = true; say('Ian Mercer', 'Another helicopter, over the Restricted Area! They are going for the drain.', 5); sendTeam(0, L.drain[0] - 8, L.drain[2] - 34, crew(), L.drain[0], L.drain[2] - 6); }
      if (st.s === 5 && [0, 1, 2].every(i => F.isl.clues.indexOf(PROOF + i) >= 0)) { step(6); begin6(); ch = true; }
    }
    // Halloran
    const h = T.hal;
    if (h && st.part === 0) {
      if (!h.alive) { st.part = 1; st.pt = [h.x, F.world.floorAt(h.x, h.z, h.y + 0.5), h.z]; ch = true; if (st.s >= 6) say('Echo', 'Halloran is dead? Then take the part off him, and bring it here.', 5); else tellAll('Halloran is dead. Something heavy was in his coat: it lies where he fell.', true); }
      else if (st.s >= 6) {
        let d = 1e9; for (const e of here) d = Math.min(d, Math.hypot(e.x - h.x, e.z - h.z));
        if (d < 400 && !(st.fl & FL.hal1)) { st.fl |= FL.hal1; ch = true; say('Halloran', 'I can see you on the road. Owen sent you, did he not? Go home.', 4); }
        if (d < 200 && !(st.fl & FL.hal2)) { st.fl |= FL.hal2; ch = true; say('Halloran', 'The part is worth more to Corvane than you are worth to anyone. Turn round.', 4); }
        if (d < 80 && !(st.fl & FL.hal3)) { st.fl |= FL.hal3; ch = true; say('Halloran', 'Fine. Come and take it.', 4); }
      }
    }
    // the broadcast
    if (st.s === 8 && st.fl & FL.send) {
      const o = owenAt(), near = here.some(e => !e.downed && Math.hypot(e.x - o[0], e.z - o[2]) < 130);
      if (near) { awayT = 0; const was = st.bt; st.bt += dt; for (const p of [60, 120, 180, 240]) if (was < p && st.bt >= p) say('Echo', p === 60 ? 'A fifth of it is out. Keep them off the hill.' : p === 120 ? 'Two fifths. The film is going now.' : p === 180 ? 'Three fifths. Hold on.' : 'Nearly there. The records last.', 1); }
      else if ((awayT += dt) > 25) { st.fl &= ~FL.send; st.bt = 0; awayT = 0; waveI = 0; ch = true; say('Echo', 'Nobody is holding the hill! I have had to stop. Come back, and we will start again.', 5); }
      while (waveI < WAVES.length && st.bt >= WAVES[waveI][0]) { const v = WAVES[waveI++], a = waveI * 1.9, c = sendTeam(v[1], o[0] + Math.cos(a) * 70, o[2] + Math.sin(a) * 70, crew() + (v[1] === 1 ? 1 : 0), o[0], o[2]); say(v[2], c.k === v[1] ? v[3] : v[4], 2); }
      if (st.bt >= 300) {
        st.fl &= ~FL.send; st.fl |= FL.done; step(9); ch = true;
        say('Echo', 'It is out. All of it. The mainland has it, and they cannot take it back.', 6);
        say('Ian Mercer', 'Harrow would have liked to see this. Thank you.', 5);
        say('Echo', 'Corvane will hold The Airstrip for a while yet. But they cannot hide any more.', 6);
        say('Control', 'Control. You will not hear from me again. I hope it was worth it.', 6);
        tellAll('The story is over: the proof is out. Corvane\'s cleaners still hold The Airstrip, and the island goes on.', true);
        F.perks.give(400, 'The broadcast', -1); const P = [[['silver', 3], ['medkit', 2], ['rifle', 120]], 'the broadcast', 1, 1]; N.send('jpy', P); if (F.paid) F.paid(P); else F.got(P[0], 'For the broadcast: ' + F.itemsText(P[0]) + '.', 8);
      }
    }
    // (the transmitter part picked up where Halloran fell before the story asked for it: carry straight on)
    if (st.s === 6 && st.part === 2) { step(7); begin7(); ch = true; }
    if (ch) changed();
  }

  // ================================================================ the three from Block C: they follow whoever let them out
  const trails = {};                                                 // by player id: where they have walked, oldest first
  const prTr = [];                                                   // (0.16.2) which trail each of the three is on: kept here, never in the saved story
  function trailOf(e) {
    let t = trails[e.id]; if (!t) t = trails[e.id] = [];
    const q = t[t.length - 1]; if (!q || Math.hypot(q[0] - e.x, q[2] - e.z) > 0.6 || Math.abs(q[1] - e.y) > 0.4) { t.push([e.x, e.y, e.z]); if (t.length > 420) t.splice(0, 60); }
    return t;
  }
  function prOut(n) { if (n.vi >= 0 && F.veh) { const V = F.veh.list[n.vi]; if (V && V.occ[n.se] === -3) V.occ[n.se] = -1; } n.vi = n.se = -1; }
  let prSend = 0, prSig = '', prAge = 0;
  function prisoners(dt, here) {
    const st = S(), w = F.world, L = lab(); if (!L) return;
    for (const e of here) trailOf(e);
    st.pr.forEach((n, i) => {
      if (n.vi === undefined) { n.vi = n.se = -1; }
      if (n.st === 0) { const c = L.cells[i]; n.x = c[0]; n.y = c[1]; n.z = c[2]; n.yaw = i === 2 ? -Math.PI / 2 : Math.PI / 2; return; }
      if (n.st === 2) { if (n.vi >= 0) prOut(n); return; }
      if (n.st !== 1) { if (n.vi >= 0) prOut(n); return; }
      const Lp = F.byId(n.by); if (!Lp || !Lp.here || Lp.out) { n.st = 3; prOut(n); tellAll(NAMES[i] + ' is waiting where ' + (Lp ? Lp.name : 'you') + ' left them.'); changed(); return; }
      if (n.vi >= 0) {
        const V = F.veh.list[n.vi]; if (V && !V.burnt && Lp.veh === n.vi && V.occ[n.se] === -3) { n.x = V.x; n.z = V.z; n.y = V.y; n.yaw = V.yaw; n.wk = 0; return; }
        prOut(n); if (V) { n.x = V.x + Math.cos(V.yaw) * 1.9; n.z = V.z + Math.sin(V.yaw) * 1.9; n.y = w.floorAt(n.x, n.z, V.y + 1); }
        n.ti = undefined;
      }
      if (Lp.veh >= 0) { const V = F.veh.list[Lp.veh]; if (V && Math.hypot(V.x - n.x, V.z - n.z) < V.def.len * 0.5 + 2.4 && Math.abs(V.v) < 3) { for (let k = V.occ.length - 1; k > 0; k--) if (V.occ[k] === -1 && !F.gunSeat(V, k)) { V.occ[k] = -3; n.vi = V.id; n.se = k; return; } } }
      // the safehouse
      const hs = w.spots.safehouses.findIndex((h, k) => (F.safeMask & (1 << k)) && Math.hypot(h.x - n.x, h.z - n.z) < 14);
      if (hs >= 0) { n.st = 2; prOut(n); if (st.hm < 0) st.hm = hs; F.perks.give(60, 'Brought out of Block C', -1); tellAll(NAMES[i] + ' is safe at the safehouse.', true); helpers(); changed(); return; }
      const rank = st.pr.filter((q, k) => k < i && q.st === 1 && q.by === n.by).length, d = Math.hypot(Lp.x - n.x, Lp.z - n.z);
      if (d > 70 && !(Lp.veh >= 0 && d < 150)) { n.st = 3; tellAll(NAMES[i] + ' could not keep up, and is waiting. They are marked on the map.', true); changed(); return; }
      n.wk = 0; if (d < 1.9 + rank * 1.3 && Math.abs(Lp.y - n.y) < 1.4) return;
      const tr = trailOf(Lp); if (n.ti === undefined || n.ti >= tr.length || prTr[i] !== tr) { prTr[i] = tr; let b = 0, bd = 1e9; for (let k = 0; k < tr.length; k++) { const dd = Math.hypot(tr[k][0] - n.x, tr[k][2] - n.z) + Math.abs(tr[k][1] - n.y) * 3; if (dd <= bd) { bd = dd; b = k; } } n.ti = b; }
      let q = tr[n.ti]; while (n.ti < tr.length - 1 && Math.hypot(q[0] - n.x, q[2] - n.z) < 0.45) q = tr[++n.ti];
      const dx = q[0] - n.x, dz = q[2] - n.z, l = Math.hypot(dx, dz) || 1, v = d > 9 ? 4.9 : d > 4.5 ? 3.3 : 1.7, s = Math.min(l, v * dt);
      n.x += dx / l * s; n.z += dz / l * s; n.y = w.floorAt(n.x, n.z, Math.max(n.y, q[1]) + 0.45);
      let a = Math.atan2(dx, -dz) - n.yaw; a -= Math.round(a / 6.2832) * 6.2832; n.yaw += a * Math.min(1, dt * 8); n.wk = v > 2.5 ? 2 : 1;
    });
    // two walking the same trail must not stand inside each other
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
      const p = st.pr[a], q = st.pr[b]; if (p.st !== 1 || q.st !== 1 || p.vi >= 0 || q.vi >= 0 || Math.abs(p.y - q.y) > 1.5) continue;
      let dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d >= 0.8) continue; if (d < 0.01) { dx = Math.cos(q.yaw); dz = Math.sin(q.yaw); d = 1; }
      const k = (0.8 - Math.min(d, 0.8)) * Math.min(1, dt * 5) / d; q.x += dx * k; q.z += dz * k; q.y = w.floorAt(q.x, q.z, q.y + 0.45);
    }
    // (0.16.2) sent when one of them has moved, and every two seconds anyway: nothing at all while they stand still
    if (N.peers.size && (prSend -= dt) <= 0) { prSend = 0.12; const P = st.pr.map(n => [Math.round(n.x * 100), Math.round(n.y * 100), Math.round(n.z * 100), Math.round(n.yaw * 100), (n.st & 3) | ((n.wk | 0) << 2), n.vi === undefined ? -1 : n.vi, n.se === undefined ? -1 : n.se]), sg = P.join(); if (sg !== prSig || ++prAge > 16) { prSig = sg; prAge = 0; N.send('syp', P, false); } }
  }
  N.on('syp', L => {
    if (N.mode !== 'guest' || !F.live() || !Array.isArray(L) || !F.isl.st) return;
    F.isl.st.pr.forEach((n, i) => { const r = L[i]; if (!r) return; n.nx = r[0] / 100; n.ny = r[1] / 100; n.nz = r[2] / 100; n.nyaw = r[3] / 100; n.st = r[4] & 3; n.wk = r[4] >> 2; n.vi = r[5]; n.se = r[6]; if (n.x === undefined || Math.hypot(n.x - n.nx, n.z - n.nz) > 10 || Math.abs((n.y || 0) - n.ny) > 3) { n.x = n.nx; n.y = n.ny; n.z = n.nz; n.yaw = n.nyaw; } });
  });
  // Where the three stand once they are safe: by the safehouse they were brought to.
  function helpers() {
    const st = S(); if (st.hm < 0 || st.hp) return; const h = F.world.spots.safehouses[st.hm]; if (!h) return;
    st.hp = [0, 1, 2].map(i => { const q = F.freeSpot(h.x, h.z, 3, 10, 9300 + i * 31, 0.5) || { x: h.x + i * 1.5, z: h.z + 3, y: F.world.heightAt(h.x + i * 1.5, h.z + 3) }; return [q.x, q.y, q.z, i * 2.1]; });
  }

  // ================================================================ what the squad asks of the host
  const opMore0 = F.opMore;
  F.opMore = function (m, from, who) {
    const st = S(), e = F.byId(from), L = lab(), k = keyOf(e), near = (p, r) => e && p && Math.hypot(e.x - p[0], e.z - p[2]) < r && Math.abs(e.y - p[1]) < 2.5;
    switch (m[0]) {
      case 'syO': {                                                  // talking to Owen: the tag, or the broadcast
        const o = owenAt(); if (!near(o, 4)) return false;
        if (st.s === 2) { tellAll(who + ' gave Owen Harrow 2\'s tag.'); step(3); begin3(); st.fl |= FL.drone; return true; }
        if (st.s === 8 && !(st.fl & FL.send)) { st.fl |= FL.send; st.bt = 0; waveI = 0; awayT = 0; say('Echo', 'Sending now. This is Owen Strand, of the Harrow team, on Haldrey...', 4); tellAll('Owen has started sending. Hold the Radar Station for five minutes!', true); return true; }
        return false;
      }
      case 'syB': if (st.s !== 3 || !near(st.bk, 4)) return false; tellAll(who + ' has Owen\'s code book.', true); step(4); begin4(); return true;
      case 'syP': {                                                  // a cell opened, or one of the three told to follow or wait
        const i = m[1] | 0, n = st.pr[i]; if (!n || st.s < 4 || n.st === 2 || !near([n.x, n.y, n.z], 4)) return false;
        if (n.st === 0) {
          const d = L && L.cellDoor[i]; if (d) { d.sealed = d.locked = false; G.setDoor(F.world, d, true, { by: e }); }
          n.st = 1; n.by = from; n.ti = undefined; F.perks.give(40, 'A cell opened', from);
          say(NAMES[i], ['Who are you? Owen sent you? Then I am right behind you.', 'About time. I can walk. Go, I will keep up.', 'I am from Keld. Please, just get me out of here.'][i], 3);
          return true;
        }
        n.st = n.st === 1 ? 3 : 1; n.by = from; n.ti = undefined; if (n.st === 1) tellAll(NAMES[i] + ' follows ' + who + '.'); return true;
      }
      case 'syK': {                                                  // a gas mask from the kit room: one each
        if (!L || !near(L.masks, 3) || st.mk.indexOf(k) >= 0) return false; st.mk.push(k); F.give(from, [['mask', 1]], 'You took a gas mask. Carried in your pack, it keeps the nerve agent out.'); return true;
      }
      case 'syE': {                                                  // the proof
        const i = m[1] | 0, c = PROOF + i; if (!L || i < 0 || i > 2 || !near(L.proof[i], 3) || F.isl.clues.indexOf(c) >= 0) return false;
        F.isl.clues.push(c); F.perks.give(120, 'Proof from the labs', from); tellAll(who + ' found ' + F.CLUES[c].n[0].toLowerCase() + F.CLUES[c].n.slice(1) + '. It is kept with the squad\'s papers (Tab).', true); if (st.s < 5) say('Echo', 'You are in the labs already? Bring out everything you can.', 4); return true;
      }
      case 'syW': if (!L || !near(L.power, 3)) return false; st.pw = st.pw ? 0 : 1; tellAll(st.pw ? who + ' put the power back on in the labs.' : who + ' cut the power to the labs. It is dark down there now.', true); return true;
      case 'syT': if (st.part !== 1 || !near(st.pt, 3)) return false; st.part = 2; tellAll(who + ' has the transmitter part for the mast.', true); if (st.s === 6) { step(7); begin7(); } return true;
      case 'syF': {                                                  // fuel and parts poured into the generator
        const f = st.s === 7 && near(st.gn, 4) ? clamp(m[1] | 0, 0, 3 - st.fu) : 0, p = st.s === 7 && near(st.gn, 4) ? clamp(m[2] | 0, 0, 4 - st.pa) : 0;
        // (whatever the generator had no room for goes back to whoever poured it: two pouring at once, or a step already past)
        { const back = []; if ((m[1] | 0) > f) back.push(['fuel', (m[1] | 0) - f]); if ((m[2] | 0) > p) back.push(['part', (m[2] | 0) - p]);
          if (back.length) { if (from === N.me) F.got(back, 'The generator had no room for that. It is back in your pack.'); else N.sendTo(from, 'igv', [back, 'The generator had no room for that. It is back in your pack.']); } }
        if (!f && !p) return false;
        st.fu += f; st.pa += p; tellAll(who + ' put ' + (f ? f + ' fuel can' + (f > 1 ? 's' : '') : '') + (f && p ? ' and ' : '') + (p ? p + ' car part' + (p > 1 ? 's' : '') : '') + ' into the generator.');
        if (st.fu >= 3 && st.pa >= 4) { tellAll('The Radar Station\'s generator coughs, and runs.', true); step(8); begin8(); } return true;
      }
      case 'syD': if (st.fl & FL.droneDown || !(st.fl & FL.drone)) return false; st.fl |= FL.droneDown; F.perks.give(30, 'Drone shot down', from); tellAll(who + ' shot down Corvane\'s drone.', true); say('Owen', 'Good shot. They will be blind up here for a while.', 3); return true;
      case 'syH': {                                                  // Sam or Lena, once a day each
        const i = m[1] | 0; if (st.s < 5 || (i !== 1 && i !== 2) || !st.hp || !near(st.hp[i], 4)) return false; const dy = st.dy[k] || (st.dy[k] = [-1, -1, -1]);
        if (dy[i] === day()) { F.give(from, [], i === 1 ? 'Sam Kerr: "Nothing more today. Come back tomorrow."' : 'Lena Fisk: "That is all I can spare today."'); return false; }
        dy[i] = day(); F.give(from, i === 1 ? [['part', 2], ['scrap', 6]] : [['band', 2], ['meds', 1], ['fuel', 1]], i === 1 ? 'Sam Kerr has been stripping wrecks for you: 2 car parts and 6 scrap.' : 'Lena Fisk has been out foraging: 2 bandages, a medicine bottle and a fuel can.'); return true;
      }
      default: return opMore0(m, from, who);
    }
  };

  // ================================================================ each machine, every frame
  let gasSaid = 0, airWas = 0;
  F.storyTick = function (dt) {
    if (!F.world || !F.live() || !F.loot.ready || !F.foes) return;
    const st = S(), me = F.me, L = lab();
    radioTick(dt); carTick(dt); airDress();
    if (L) {
      for (const l of L.lights || (L.lights = F.world.lights.filter(l => l.lab))) l.off = !st.pw;
      if (L.gate) L.gate.sealed = L.gate.locked = st.s < 4;
      L.cellDoor.forEach((d, i) => { d.sealed = d.locked = st.pr[i].st === 0; });
      if (auth() && st.s >= 4) prisoners(dt, F.squad.filter(e => e.here && !e.out));
    }
    if ((tickT -= dt) <= 0) { tickT = 0.5; if (auth()) hostTick(0.5); }
    if (!auth()) for (const n of st.pr) if (n.nx !== undefined) { const k = Math.min(1, dt * 7); n.x += (n.nx - n.x) * k; n.z += (n.nz - n.z) * k; n.y += (n.ny - n.y) * k; n.yaw += (n.nyaw - n.yaw) * k; }
    // the leaking rooms
    if (me && !me.out && !me.downed && T.gas(me.x, me.y + 1, me.z)) {
      if (F.packCount('mask')) { if (!gasSaid) { gasSaid = 1; if (F.hud) F.hud.toast('The air here is thick with something. Your gas mask keeps it out.', 4); } }
      else { if ((gasT -= dt) <= 0) { gasT = 1; F.hurt(6, me.x, me.z, 'gas'); } if ((warnT -= dt) <= 0) { warnT = 5; if (F.hud) F.hud.toast('The air burns your throat and eyes. You need a gas mask!', 3); } }
    } else gasT = 0.5;
    // the objective, under the keys
    const o = T.obj(), el = document.getElementById('story'), txt = o ? 'STORY  ' + o.t.toUpperCase() + ':  ' + o.h : '';
    if (el && el.textContent !== txt) el.textContent = txt;
    // the drone, while it is up
    T.drone = st.fl & FL.drone && !(st.fl & FL.droneDown) && st.s >= 3 && st.s < 9 ? droneAt() : null;
    const A = G.Audio; if (A.ok && A.loop) {
      if (T.drone && me && Math.hypot(T.drone[0] - me.x, T.drone[2] - me.z) < 260) A.loop('sydrone', 'drone', T.drone[0], T.drone[1], T.drone[2], 0.7, 1, false);
      for (const c of T.car) if (me && Math.hypot(c.x - me.x, c.z - me.z) < (c.k === 0 ? 1600 : 500)) A.loop('sycar' + c.id, c.k === 0 ? 'heli' : c.k === 1 ? 'eng_truck' : 'eng_speedboat', c.x, c.y + 1, c.z, c.k === 0 ? 1.1 : 0.45, c.k === 0 ? 1 : c.w > 0 ? 0.3 : 0.8, false);
    }
    if (airWas !== (st.fl & FL.air)) { airWas = st.fl & FL.air; if (F.mapDirty) F.mapDirty(); }
  };
  const droneAt = () => { const o = owenAt(); if (!o) return null; const a = F.clock * 0.22, w = F.world; return [o[0] + Math.cos(a) * 46, w.heightAt(o[0], o[2]) + 36 + Math.sin(F.clock * 0.5) * 2, o[2] + Math.sin(a) * 46, a + Math.PI / 2]; };
  const jt0 = F.jobTick; F.jobTick = function (dt) { jt0(dt); try { F.storyTick(dt); } catch (err) { console.error(err); } };
  const begun0 = X.begun; X.begun = function () { begun0(); reset(); };
  const loaded0 = X.loaded; X.loaded = function () { loaded0(); reset(); };
  function reset() { Q.length = 0; qT = 2; introT = 18; T.car.length = 0; for (const k in trails) delete trails[k]; const L = lab(); if (L) L.lights = null; waveI = 0; awayT = 0; if (auth()) { const st = S(); if (st.fl & FL.send) { st.fl &= ~FL.send; st.bt = 0; } } }

  // ================================================================ underground: dark, and green where it leaks
  F.envMore = function (env, p) {
    const k = T.where(p.x, p.y, p.z); T.under = k; if (!k) return caveDark(env, p);
    const g = T.gas(p.x, p.y, p.z), d = k === 2 ? (S().pw ? 0.16 : 0.035) : k === 3 ? 0.12 : 0.2;
    for (const a of [env.light, env.ambSky, env.ambGround, env.glow]) { a[0] *= d; a[1] *= d; a[2] *= d; }
    const fg = g ? [0.17, 0.21, 0.1] : [0.035, 0.035, 0.04]; for (let i = 0; i < 3; i++) { env.fog[i] = fg[i]; env.zenith[i] = fg[i]; env.cloud[i] = fg[i]; }
    env.sunVis = 0; env.stars = 0; env.shadow = 0; env.cloudSh = 0;
    return g ? 6 : 1.4;
  };
  // (0.13) in a cave or a tunnel: darker the further from daylight, the fog going black
  function caveDark(env, p) {
    const c = G.caveK ? G.caveK(F.world, p.x, p.y, p.z) : 0; T.cave = c; if (!c) return 1;
    const d = 1 - c * 0.9; for (const a of [env.light, env.ambSky, env.ambGround, env.glow]) { a[0] *= d; a[1] *= d; a[2] *= d; }
    for (let i = 0; i < 3; i++) { const q = 0.03; env.fog[i] += (q - env.fog[i]) * c; env.zenith[i] += (q - env.zenith[i]) * c; env.cloud[i] += (q - env.cloud[i]) * c; }
    env.sunVis *= 1 - c; env.stars *= 1 - c; env.shadow *= 1 - c; env.cloudSh *= 1 - c;
    return 1 + c * 0.6;
  }
  const ul0 = G.updateLights; G.updateLights = function (w, cam, env, t, Lb) { ul0(w, cam, env, t, Lb); if (T.under || T.cave > 0.4) Lb.night = 1; };

  // ================================================================ armor and gas masks
  const hurt0 = F.hurt;
  F.hurt = function (dmg, x, z, cause, b) {
    const r = F.rec, C = F.chr, own = C.arc > 0; if (r && (own || r.ar > 0) && cause !== 'gas' && cause !== 'fall' && cause !== 'trap' && cause !== 'cold' && dmg > 0 && F.me && !F.me.downed && !F.godly) {
      const k = b && b.ff !== undefined ? b.ff : 1, took = Math.min(own ? C.arc : r.ar, dmg * k * (own ? [0, 0.4, 0.5, 0.6][C.gear.ar] : 0.5)); dmg -= took / k;
      // (0.23) your own armor goes first; it can be mended at a workbench. What was taken from the cleaners is worn under it.
      if (own) { C.arc -= took; F.chrSoon(); if (C.arc <= 0.5) { C.arc = 0; if (F.hud) F.hud.toast('Your body armor is worn through. Mend it at a workbench.', 4); } } else { r.ar -= took; F.recChanged(); }
      if (!own && r.ar <= 0.5) { r.ar = 0; if (F.hud) F.hud.toast('Your body armor is worn through.', 3); }
    }
    hurt0(dmg, x, z, cause, b);
  };
  const use0 = F.useItem;
  F.useItem = function (id) {
    if (id !== 'vest') return (use0 || F.useBase)(id); const r = F.rec; if (!r) return;
    const C = F.chr, full = F.ARMOR[C.gear.ar];                     // (0.23) with armor of your own, its plates mend that instead
    if (full) { if (C.arc >= full - 1) { F.hud.toast('Your body armor is as good as new.', 2); return; } if (F.packTake('vest', 1)) { C.arc = Math.min(full, C.arc + 100); F.saveChr(); F.recChanged(); F.hud.toast('You put its plates into your own armor.', 3); if (G.Audio.ok) G.Audio.ui(); } return; }
    if (r.ar >= 99) { F.hud.toast('Your body armor is as good as new.', 2); return; }
    if (F.packTake('vest', 1)) { r.ar = 100; F.recChanged(); F.hud.toast('You put on the body armor. It takes half of what hits you, until it wears through.', 4); if (G.Audio.ok) G.Audio.ui(); }
  };
  F.bodyMore = function (e, it) { if (e.vestDrop && Math.random() < 0.6) it.push(['vest', 1]); };

  // ================================================================ F at things
  const near3 = (p, r) => { const me = F.me; return p && Math.abs(p[0] - me.x) < r && Math.abs(p[2] - me.z) < r && Math.abs(p[1] - me.y) < 1.8 && Math.hypot(p[0] - me.x, p[2] - me.z) < r; };
  const ji0 = F.jobInteract;
  F.jobInteract = function (dt, f, held) {
    if (F.loot.ready && F.isl.st && storyInteract(dt, f, held)) return true;
    return ji0(dt, f, held);
  };
  function storyInteract(dt, f, held) {
    const st = S(), L = lab(), hold = J.hold, o = st.ow;
    if (o && near3(o, 2.2)) {
      if (st.s === 2) { F.prompt = 'Hold <b>F</b> to give Owen Harrow 2\'s tag'; if (hold('syO', 1.2, dt, held)) F.op(['syO']); return true; }
      if (st.s === 8 && !(st.fl & FL.send)) { F.prompt = 'Hold <b>F</b> to tell Owen to start sending'; if (hold('syO8', 1.5, dt, held)) F.op(['syO']); return true; }
      if (st.s >= 3) { F.prompt = 'Owen Strand: "' + (st.s === 8 ? 'Keep them off the hill.' : st.s >= 9 ? 'We did it. Go carefully out there.' : (OBJ[st.s] ? OBJ[st.s](st).h : '')) + '"'; return true; }
    }
    if (st.s === 3 && st.bk && near3(st.bk, 2)) { F.prompt = 'Hold <b>F</b> to take the code book'; if (hold('syB', 1.6, dt, held)) F.op(['syB']); return true; }
    if (L && st.s >= 4) {
      for (let i = 0; i < 3; i++) {
        const n = st.pr[i]; if (n.st === 2 || n.vi >= 0) continue; const p = [n.x, n.y, n.z];
        if (n.st === 0) { const d = L.cellDoor[i]; if (near3(p, 2.3) || (d && near3([d.x, d.y, d.z], 1.6))) { F.prompt = 'Hold <b>F</b> to open the cell: the code book has it'; if (hold('syP' + i, 2.5, dt, held)) F.op(['syP', i]); return true; } continue; }
        if (n.st === 3 && near3(p, 2)) { F.prompt = '<b>F</b> tell ' + NAMES[i] + ' to follow you'; if (f) F.op(['syP', i]); return true; }
      }
      if (st.s >= 4 && near3(L.masks, 1.8) && st.mk.indexOf(F.chr.key) < 0) { F.prompt = 'Hold <b>F</b> to take a gas mask'; if (hold('syK', 1, dt, held)) F.op(['syK']); return true; }
      for (let i = 0; i < 3; i++) if (F.isl.clues.indexOf(PROOF + i) < 0 && near3(L.proof[i], 1.8)) { F.prompt = 'Hold <b>F</b> to take ' + ['the test records', 'the film', 'the sample'][i]; if (hold('syE' + i, 1.8, dt, held)) F.op(['syE', i]); return true; }
      if (near3(L.power, 1.6)) { F.prompt = 'Hold <b>F</b> to ' + (st.pw ? 'cut the power to the labs' : 'put the power back on'); if (hold('syW', 1.4, dt, held)) F.op(['syW']); return true; }
    }
    if (st.part === 1 && st.pt && near3(st.pt, 2)) { F.prompt = 'Hold <b>F</b> to take the transmitter part'; if (hold('syT', 1.4, dt, held)) F.op(['syT']); return true; }
    if (st.s === 7 && st.gn && near3(st.gn, 2.4)) {
      const f0 = Math.min(F.packCount('fuel'), 3 - st.fu), p0 = Math.min(F.packCount('part'), 4 - st.pa);
      if (!f0 && !p0) { F.prompt = 'The generator wants ' + (3 - st.fu) + ' more fuel can' + (3 - st.fu === 1 ? '' : 's') + ' and ' + (4 - st.pa) + ' more car part' + (4 - st.pa === 1 ? '' : 's') + '. You have none.'; return true; }
      F.prompt = 'Hold <b>F</b> to put ' + (f0 ? f0 + ' fuel' : '') + (f0 && p0 ? ' and ' : '') + (p0 ? p0 + ' car part' + (p0 > 1 ? 's' : '') : '') + ' into the generator';
      if (hold('syF', 3, dt, held)) { const f1 = F.packTake('fuel', f0), p1 = F.packTake('part', p0); F.op(['syF', f1, p1]); } return true;
    }
    if (st.hp && st.s >= 5) for (let i = 0; i < 3; i++) if (near3(st.hp[i], 2)) {
      if (i === 0) { const n = T.air >= 0 && X.men && st.fl & FL.air ? (X.men[T.air] || []).filter(e => e.alive).length : 0; F.prompt = 'Ian Mercer: "' + (st.fl & FL.air ? (n ? 'I hear Corvane on the radio. ' + n + ' of their cleaners hold The Airstrip.' : 'The Airstrip has gone quiet. They will send more.') : 'I will stay on the radio with Owen.') + '"'; return true; }
      F.prompt = 'Hold <b>F</b> to ask ' + NAMES[i] + (i === 1 ? ' what he has found' : ' what she can spare'); if (hold('syH' + i, 1, dt, held)) F.op(['syH', i]); return true;
    }
    return false;
  }
  // F last of all: one of the three following you can be told to wait
  const jl0 = F.jobLate;
  F.jobLate = function (f) {
    const me = F.me, st = F.isl.st; if (st) for (let i = 0; i < 3; i++) { const n = st.pr[i]; if (n.st !== 1 || n.vi >= 0 || n.by !== N.me) continue; const dx = n.x - me.x, dz = n.z - me.z, d = Math.hypot(dx, dz); if (d < 3 && d > 0.1 && (dx * Math.sin(me.yaw) - dz * Math.cos(me.yaw)) / d > 0.8) { F.prompt = '<b>F</b> tell ' + NAMES[i] + ' to wait here'; if (f) F.op(['syP', i]); return true; } }
    return jl0(f);
  };
  // the drone can be shot down
  const ray0 = F.lifeAll.ray, hit0 = F.lifeAll.hit;
  F.lifeAll.ray = function (ax, ay, az, bx, by, bz, t) {
    let best = ray0(ax, ay, az, bx, by, bz, t); const D = T.drone; if (!D) return best; if (best) t = best.t;
    const dx = bx - ax, dy = by - ay, dz = bz - az, ox = ax - D[0], oy = ay - D[1], oz = az - D[2], A = dx * dx + dy * dy + dz * dz, B = 2 * (ox * dx + oy * dy + oz * dz), C = ox * ox + oy * oy + oz * oz - 0.6;
    const q = B * B - 4 * A * C; if (q < 0 || A < 1e-9) return best; const tc = (-B - Math.sqrt(q)) / (2 * A); if (tc < 0 || tc > 1 || tc >= (t === undefined ? 1 : t)) return best;
    return { t: tc, o: { x: D[0], y: D[1], z: D[2], drone: 1 } };
  };
  F.lifeAll.hit = function (o, dmg, p) { if (o.drone) { if (p) F.op(['syD']); return; } return hit0(o, dmg, p); };

  // ================================================================ drawing
  const mk = fn => { const m = new G.Parts(); fn(m); return m; }, DK = [40, 42, 38], OLV = [78, 88, 62], PALE = [224, 220, 204], STL = [92, 96, 98], BLK = [34, 36, 38];
  let M = null;
  const models = () => M || (M = {
    book: mk(m => { m.box(0, 0.03, 0, 0.13, 0.03, 0.18, [96, 40, 34]); m.box(0.005, 0.03, 0, 0.12, 0.025, 0.175, PALE); }),
    files: mk(m => { for (let i = 0; i < 3; i++) m.box(0.02 * i, 0.02 + i * 0.035, 0.01 * i, 0.16, 0.017, 0.22, i % 2 ? [176, 150, 96] : [190, 170, 120]); m.box(0, 0.12, 0, 0.1, 0.004, 0.06, [170, 40, 34]); }),
    film: mk(m => { m.box(-0.1, 0.03, 0, 0.13, 0.03, 0.13, STL); m.box(0.12, 0.03, 0.04, 0.13, 0.03, 0.13, [70, 74, 76]); m.box(-0.1, 0.065, 0, 0.05, 0.006, 0.05, DK); }),
    vial: mk(m => { m.box(0, 0.06, 0, 0.12, 0.06, 0.08, [196, 204, 206]); for (let i = -1; i <= 1; i++) m.box(i * 0.07, 0.15, 0, 0.018, 0.05, 0.018, [150, 190, 120], 120); m.box(0, 0.06, 0.081, 0.05, 0.02, 0.003, [190, 40, 30]); }),
    masks: mk(m => { m.box(0, 0.12, 0, 0.32, 0.12, 0.2, OLV); m.box(0, 0.12, 0.202, 0.16, 0.05, 0.004, PALE); for (const x of [-0.14, 0.12]) { m.box(x, 0.3, 0, 0.09, 0.06, 0.08, DK); m.box(x, 0.3, 0.09, 0.035, 0.035, 0.03, [70, 72, 70]); } }),
    part: mk(m => { m.box(0, 0.12, 0, 0.22, 0.12, 0.14, OLV); m.box(0, 0.25, 0, 0.18, 0.012, 0.1, DK); m.box(0.12, 0.14, 0.143, 0.04, 0.04, 0.004, [200, 170, 80]); m.seg(-0.12, 0.24, 0, -0.12, 0.42, 0, 0.012, 0.012, STL); }),
    gen: mk(m => { m.box(0, 0.12, 0, 0.95, 0.08, 0.5, DK); m.box(-0.2, 0.62, 0, 0.6, 0.42, 0.42, [72, 92, 74]); m.box(0.62, 0.55, 0, 0.24, 0.34, 0.3, STL); m.seg(-0.5, 1.04, 0.2, -0.5, 1.6, 0.2, 0.05, 0.05, DK); for (let i = 0; i < 4; i++) m.box(-0.45 + i * 0.16, 0.62, 0.425, 0.05, 0.28, 0.006, DK); }),
    sw: mk(m => { m.box(0, 1.1, 0, 0.18, 0.2, 0.05, [88, 96, 92]); m.box(0, 1.1, 0.06, 0.04, 0.12, 0.03, [168, 52, 40]); }),
    drone: mk(m => { m.box(0, 0, 0, 0.16, 0.06, 0.16, [60, 62, 66]); for (const a of [0.785, 2.356, 3.927, 5.498]) { const x = Math.cos(a) * 0.38, z = Math.sin(a) * 0.38; m.seg(0, 0, 0, x, 0.02, z, 0.02, 0.02, BLK); m.box(x, 0.05, z, 0.16, 0.006, 0.16, [90, 92, 96]); } m.box(0, -0.08, 0.1, 0.04, 0.04, 0.04, [30, 30, 30]); m.box(0.05, 0.02, -0.17, 0.015, 0.015, 0.015, [255, 40, 30], 255); }),
    heli: mk(m => {
      const C1 = [44, 48, 50], C2 = [32, 34, 36], GL = [60, 80, 92];
      m.box(0, 1.25, 0.6, 0.95, 0.85, 2.3, C1); m.box(0, 1.35, 2.85, 0.75, 0.6, 0.45, GL); m.box(0, 2.15, 0.3, 0.6, 0.12, 1.2, C2);
      m.seg(0, 1.55, -1.6, 0, 1.95, -6.2, 0.28, 0.24, C1); m.box(0, 2.4, -6.1, 0.06, 0.65, 0.5, C1); m.box(0.12, 2.1, -6.2, 0.02, 0.5, 0.5, C2);
      for (const s of [-1, 1]) { m.seg(s * 0.8, 0.06, 1.8, s * 0.8, 0.06, -0.8, 0.05, 0.04, DK); m.seg(s * 0.8, 0.06, 1.2, s * 0.6, 0.45, 1.2, 0.03, 0.03, DK); m.seg(s * 0.8, 0.06, -0.3, s * 0.6, 0.45, -0.3, 0.03, 0.03, DK); m.box(s * 0.97, 1.2, 0.6, 0.02, 0.5, 0.6, [24, 26, 28]); }
      m.seg(0, 2.27, 0.3, 0, 2.55, 0.3, 0.08, 0.08, DK);
    }),
    rotor: mk(m => { m.box(0, 0, 0, 5.6, 0.025, 0.16, [22, 22, 24]); m.box(0, 0, 0, 0.16, 0.025, 5.6, [22, 22, 24]); }),
    trotor: mk(m => { m.box(0, 0, 0, 0.02, 0.6, 0.07, [22, 22, 24]); m.box(0, 0, 0, 0.02, 0.07, 0.6, [22, 22, 24]); })
  });
  const put = J.put;
  const wj0 = F.writeJobs;
  F.writeJobs = function (mb, cam) {
    wj0(mb, cam); if (!F.loot.ready || !F.isl.st) return;
    const st = S(), Mo = models(), L = lab(), nr = (p, d) => p && Math.abs(p[0] - cam.x) < d && Math.abs(p[2] - cam.z) < d;
    if (st.s === 3 && st.bk && nr(st.bk, 90)) put(mb, Mo.book, st.bk[0], st.bk[1], st.bk[2], 0.4);
    if (L && nr(L.masks, 80)) { if (st.mk.indexOf(F.chr.key) < 0) put(mb, Mo.masks, L.masks[0], L.masks[1], L.masks[2], 0.2); for (let i = 0; i < 3; i++) if (F.isl.clues.indexOf(PROOF + i) < 0) put(mb, [Mo.files, Mo.film, Mo.vial][i], L.proof[i][0], L.proof[i][1], L.proof[i][2], 0.3); }
    if (L && nr(L.power, 60)) put(mb, Mo.sw, L.power[0], L.power[1], L.power[2], Math.PI / 2);
    if (st.part === 1 && st.pt && nr(st.pt, 120)) put(mb, Mo.part, st.pt[0], st.pt[1], st.pt[2], 0.7);
    const g = st.gn; if (g && st.s >= 7 && nr(g, 200)) put(mb, Mo.gen, g[0], g[1], g[2], 0.3);
    const D = T.drone; if (D && nr(D, 900)) put(mb, Mo.drone, D[0], D[1], D[2], D[3]);
    for (const c of T.car) {
      if (!nr([c.x, 0, c.z], 2500)) continue;
      if (c.k === 0) { put(mb, Mo.heli, c.x, c.y, c.z, c.yaw); put(mb, Mo.rotor, c.x, c.y + 2.58, c.z, c.spin); const s = Math.sin(c.yaw), co = Math.cos(c.yaw); put(mb, Mo.trotor, c.x - s * 6.2 + co * 0.2, c.y + 2.3, c.z + co * 6.2 + s * 0.2, c.yaw); }
      else { const d = G.VEHICLE_BY_ID[c.k === 1 ? 'truck' : 'speedboat']; if (!d) continue; const y = c.k === 2 ? Math.max(F.world.waterAt(c.x, c.z) - 0.15, F.world.heightAt(c.x, c.z)) : c.y; put(mb, d.model.body, c.x, y, c.z, c.yaw); if (c.k === 1 && d.model.wheel) { const s = Math.sin(c.yaw), co = Math.cos(c.yaw); for (const q of d.model.wheels) put(mb, d.model.wheel, c.x + co * q[0] + s * q[2], y + q[1], c.z + s * q[0] - co * q[2], c.yaw); } }
    }
  };
  // Owen, the three from Block C
  const PV = {}, figP = (v, dt, wk, crouch) => { const P = v.P; P.sit = 0; P.fp = false; P.noHead = false; P.dead = 0; P.lie = 0; P.aim = 0; P.aimPitch = 0; P.alert = 0; P.carry = 0; P.hands = P.feet = null; P.headYaw = wk ? 0 : Math.sin(F.clock * 0.4 + v.ph0) * 0.4; P.flinch = 0; P.gun = null; P.extra = null; P.handTurn = 0; P.wheelTurn = 0; v.ph += dt * (wk === 2 ? 10 : wk ? 6 : 0); P.t = F.clock; P.seed = v.seed; P.ph = v.ph; P.walk = wk ? 1 : 0; P.run = wk === 2 ? 1 : 0; P.crouch = crouch ? 1 : 0; return P; };
  const KITS = {
    owen: () => K({ skin: [176, 136, 106], hair: [70, 54, 40], shirt: [92, 96, 74], trousers: [70, 72, 60], boots: [40, 36, 32], coat: [86, 92, 66], sleeves: 'long', beard: true, hat: '', scale: 1.0 }),
    0: () => K({ skin: [168, 128, 98], hair: [50, 40, 30], shirt: [120, 118, 110], trousers: [100, 98, 92], boots: [60, 56, 50], sleeves: 'long', beard: true, scale: 1.02 }),
    1: () => K({ skin: [128, 92, 66], hair: [30, 26, 22], shirt: [126, 122, 112], trousers: [96, 94, 88], boots: [60, 56, 50], sleeves: 'rolled', beard: true, bald: true, scale: 0.98 }),
    2: () => K({ skin: [190, 152, 124], hair: [150, 104, 60], shirt: [140, 120, 110], trousers: [90, 88, 84], boots: [70, 60, 50], sleeves: 'long', beard: false, scale: 0.9 })
  };
  const fig = k => PV[k] || (PV[k] = { kit: KITS[k](), P: {}, ph: 0, ph0: Math.random() * 6, seed: 70 + (String(k).length * 7) % 20, t: F.clock });
  const wf0 = F.writeFolk;
  F.writeFolk = function (mb, cam) {
    wf0(mb, cam); if (!F.world || !F.isl.st || !F.loot.ready) return;
    const st = S(), near = (x, z, d) => Math.abs(x - cam.x) < d && Math.abs(z - cam.z) < d;
    const o = st.ow || (st.s >= 1 ? owenAt() : null); if (o && near(o[0], o[2], 200)) { const v = fig('owen'), dt = clamp(F.clock - v.t, 0, 0.1); v.t = F.clock; G.Figure.write(mb, v.kit, o[0], o[1], o[2], o[3], figP(v, dt, 0, false), false); }
    st.pr.forEach((n, i) => {
      if (n.st === 2) { if (!st.hp) return; const q = st.hp[i]; if (!near(q[0], q[2], 200)) return; const v = fig(i), dt = clamp(F.clock - v.t, 0, 0.1); v.t = F.clock; G.Figure.write(mb, v.kit, q[0], q[1], q[2], q[3], figP(v, dt, 0, false), false); return; }
      if (st.s < 4 && n.st === 0 && !near(n.x, n.z, 60)) return; if (!near(n.x, n.z, 220)) return;
      const v = fig(i), dt = clamp(F.clock - v.t, 0, 0.1); v.t = F.clock;
      if (n.vi >= 0 && F.veh) { const V = F.veh.list[n.vi], s2 = V && (V.def.model.seats || [V.def.seat])[n.se]; if (s2) { F.veh.basis(V); F.veh.sit(mb, V, s2, v.kit, false, null, false); } return; }
      if (n.st === 0 && st.s < 4) { const L = lab(); if (!L) return; const c = L.cells[i]; G.Figure.write(mb, v.kit, c[0], c[1], c[2], i === 2 ? -Math.PI / 2 : Math.PI / 2, figP(v, dt, 0, true), false); return; }
      G.Figure.write(mb, v.kit, n.x, n.y, n.z, n.yaw, figP(v, dt, n.wk | 0, n.st === 0), false);
    });
  };
  // Solid, near enough: you are moved to the edge of them.
  const push0 = F.lootPush;
  F.lootPush = function (c) {
    push0(c); if (!F.isl.st) return; const st = S(), push = (p, r) => { if (!p) return; const dx = c.x - p[0], dz = c.z - p[2], d = Math.hypot(dx, dz); if (d < r && d > 0.01 && Math.abs(c.y - p[1]) < 1.2) { c.x = p[0] + dx / d * r; c.z = p[2] + dz / d * r; } };
    push(st.ow, 0.45); if (st.s >= 7) push(st.gn, 1.15); if (st.hp) for (const q of st.hp) push(q, 0.45);
  };

  // ================================================================ on the map, and in the pack
  const jm0 = F.jobMap;
  F.jobMap = function (g, MX, MZ, label) {
    jm0(g, MX, MZ, label); if (!F.isl.st || !F.lay('story')) return; const st = S(); let o = null; try { o = T.next(); } catch (e) { o = null; }
    if (o && o.r >= 0) {
      // (0.22) the area to search (dashed), and the exact spot once you are inside it (a diamond)
      const px = MX(o.x), pz = MZ(o.z), pr = o.r > 0 ? Math.max(9, MX(o.x + o.r) - px) : 8; g.strokeStyle = '#e8a0e0'; g.lineWidth = 2;
      if (o.r > 0) { g.setLineDash([6, 4]); g.beginPath(); g.arc(px, pz, pr, 0, 6.3); g.stroke(); g.setLineDash([]); g.globalAlpha = 0.12; g.fillStyle = '#e8a0e0'; g.fill(); g.globalAlpha = 1; }
      if (o.pin) { const a = MX(o.pin[0]), b = MZ(o.pin[1]); g.fillStyle = '#e8a0e0'; g.strokeStyle = '#0c0d0a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(a, b - 7); g.lineTo(a + 7, b); g.lineTo(a, b + 7); g.lineTo(a - 7, b); g.closePath(); g.fill(); g.stroke(); }
      { const t = 'NEXT' + (F.mapZoom > 1 ? '  ' + o.t.toUpperCase() : ''); g.font = '11px Consolas, monospace'; g.textAlign = 'center'; const wd = g.measureText(t).width + 8, y = pz - pr - 18; g.fillStyle = 'rgba(12,13,10,0.8)'; g.fillRect(px - wd / 2, y, wd, 14); g.fillStyle = '#e8a0e0'; g.fillText(t, px, y + 11); }
    }
    if (o) {
      g.font = '12px Consolas, monospace'; g.textAlign = 'left'; let t = 'NEXT  ' + o.t + ':  ' + o.h; while (g.measureText(t).width > 690 && t.length > 20) t = t.slice(0, -6) + '...';
      g.fillStyle = 'rgba(12,13,10,0.82)'; g.fillRect(8, 8, g.measureText(t).width + 12, 18); g.fillStyle = '#e8a0e0'; g.fillText(t, 14, 21); g.textAlign = 'center';
    }
    st.pr.forEach((n, i) => { if (n.st === 1 || n.st === 3) label(MX(n.x), MZ(n.z), NAMES[i].split(' ')[0].toUpperCase() + (n.st === 3 ? ' (WAITING)' : ''), '#a8c890'); });
    if (st.part === 1 && st.pt) label(MX(st.pt[0]), MZ(st.pt[2]), 'TRANSMITTER PART', '#e8a0e0');
    if (st.fl & FL.air) { const f = H()[PX('airstrip')]; if (f) label(MX(f.x), MZ(f.z) + 16, 'CLEANERS', '#d06060'); }
  };
  const list0 = J.list;
  J.list = function () { const o = T.next(); return (o ? '<div class="note"><span style="color:#e8a0e0">NEXT: ' + esc(o.t) + '</span><br>' + esc(o.h) + '</div>' : '') + list0(); };
})(window.G);
