'use strict';
// Greyline, Forgotten - stage 3: who holds the island.
// Two armed sides (the smugglers, and the garrison: holdouts still on duty), the three villages and what they think of
// the squad, patrols and trucks on the roads, the alarm and the relief truck, traps in the woods.
// The host decides all of it. What has to last is kept with the island's shared things (F.isl.fac), so it is saved
// with the island and every guest is told. Who stands where comes from F.fill, the same on every machine.
(function (G) {
  const N = G.Net, F = G.F, { clamp } = G, auth = () => N.mode !== 'guest';
  const X = F.fac = { men: [], crew: [], tv: [], traps: null, places: [], relief: null, alarmT: {}, pk: {} };
  const line = t => { if (F.hud) F.hud.line(null, t); }, toast = (t, s) => { if (F.hud) F.hud.toast(t, s || 4); };
  const CLEAR_H = 72;                                               // a place the squad clears stands empty this many hours
  const VIL = ['Hesk', 'Sandvoe', 'Keld'], START = [15, 5, 0];
  const NEED = [id => id === 'fuel', id => id === 'rifle' || id === 'pistol' || id === 'shell' || id === 'bolt' || id === 'g40', id => id === 'meds' || id === 'medkit' || id === 'band' || id === 'shot'];
  const NEEDS = ['fuel', 'ammunition', 'medicine'];
  const COL = ['#e0a050', '#7fb0d8'], SIDE = ['The smugglers', 'The garrison'], SIDEL = ['the smugglers', 'the garrison'];
  const H = () => F.world.spots.foes;
  const day = () => Math.floor((F.absH - F.DAWN) / 24 + 1e-6);
  const night = () => { const h = F.absH % 24; return h < F.DAWN - 1e-4 || h >= F.DUSK - 1e-4; };

  // ---------------------------------------------------------------- what is kept
  // st = what each village thinks of the squad (-100..100); cl = place: the hour it was cleared; own = the border
  // places that have changed hands (one bit a place); hot = place: the hour until which the garrison there shoots on
  // sight ('all' = everywhere); lean = the smugglers leaning on a village today; tips = marks a trader has put on the map.
  F.facFresh = () => ({ st: START.slice(), cl: {}, own: 0, hot: {}, lean: null, tg: [[-1, 0], [-1, 0], [-1, 0]], gg: [[-1, 0], [-1, 0], [-1, 0]], tips: [], day: -1, wrong: [-9, -9, -9], dead: [] });
  F.facFix = function (i) {
    const o = F.facFresh(); if (!i || typeof i !== 'object') return o;
    if (Array.isArray(i.st)) o.st = [0, 1, 2].map(k => clamp(+i.st[k] || 0, -100, 100));
    for (const k in i.cl || {}) if (isFinite(+i.cl[k]) && i.cl[k] !== null && i.cl[k] !== '') o.cl[k | 0] = +i.cl[k];
    o.own = i.own | 0; for (const k in i.hot || {}) o.hot[k] = +i.hot[k] || 0;
    if (i.lean && typeof i.lean === 'object') o.lean = { v: clamp(i.lean.v | 0, 0, 2), day: i.lean.day | 0, done: i.lean.done | 0 };
    if (Array.isArray(i.tg)) o.tg = [0, 1, 2].map(k => [(i.tg[k] || [])[0] | 0, (i.tg[k] || [])[1] | 0]);
    if (Array.isArray(i.gg)) o.gg = [0, 1, 2].map(k => [(i.gg[k] || [])[0] | 0, +(i.gg[k] || [])[1] || 0]);
    if (Array.isArray(i.tips)) o.tips = i.tips.filter(t => t && isFinite(t.x) && isFinite(t.z)).slice(-6).map(t => ({ x: +t.x, z: +t.z, t: String(t.t || 'TIP').slice(0, 24) }));
    o.day = i.day === undefined ? -1 : i.day | 0; if (Array.isArray(i.wrong)) o.wrong = [0, 1, 2].map(k => i.wrong[k] | 0);
    if (Array.isArray(i.dead)) o.dead = i.dead.map(k => k | 0).slice(0, 60);
    return o;
  };
  const S = X.s = () => F.isl.fac || (F.isl.fac = F.facFresh());
  const changed = () => { if (F.islChanged) F.islChanged(); };
  const tellAll = (t, big) => { if (F.tellAll) F.tellAll(t, big); else line(t); };

  // ---------------------------------------------------------------- the villages
  X.rank = v => { const s = S().st[v]; return s < 0 ? -1 : s < 20 ? 0 : s < 50 ? 1 : s < 85 ? 2 : 3; };
  X.word = v => ['Unwelcome', 'Stranger', 'Known', 'Trusted', 'Kin'][X.rank(v) + 1];
  X.bar = v => { const s = S().st[v], r = X.rank(v), lo = [-100, 0, 20, 50, 85][r + 1], hi = [0, 20, 50, 85, 100][r + 1]; return clamp((s - lo) / (hi - lo), 0, 1); };
  X.barHtml = v => '<div class="stand"><span>' + VIL[v].toUpperCase() + ' THINKS OF YOU AS</span><b class="r' + X.rank(v) + '">' + X.word(v).toUpperCase() + '</b><i><u style="width:' + Math.round(X.bar(v) * 100) + '%"></u></i><small>short of ' + NEEDS[v] + '</small></div>';
  // What a trader asks, by how well the village knows the squad. Hesk is easy with strangers; Sandvoe is wary.
  X.mark = v => { const r = X.rank(v); return r <= 0 ? (v === 0 ? 1 : v === 1 ? 1.3 : 1.2) : r === 1 ? 1 : r === 2 ? 0.9 : 0.8; };
  // 0 dealing, 3 will not deal with you, 4 smugglers leaning on the village, 5 Keld keeps to itself until it knows you
  X.tstate = v => { const s = S(); if (s.lean && s.lean.v === v && !s.lean.done && s.lean.day === day() && !night()) return 4; const r = X.rank(v); return r < 0 ? 3 : v === 2 && r < 1 ? 5 : 0; };
  function add(v, d, why) {
    const s = S(), r0 = X.rank(v); s.st[v] = clamp(s.st[v] + d, -100, 100); const r1 = X.rank(v);
    if (r1 !== r0) tellAll(VIL[v] + (r1 > r0 ? ' thinks better of the squad now: ' : ' has turned against the squad: ') + X.word(v) + '.' + (why ? '  (' + why + ')' : ''), true);
    changed();
  }
  X.add = add;
  // The village a place on the ground belongs to (a farm counts toward the nearest of the three), or -1.
  const vilAt = (x, z, far) => { let b = -1, bd = far || 1e9; F.world.spots.villages.slice(0, 3).forEach((q, v) => { const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; b = v; } }); return b; };

  // What a guest (or the host) asks to be done to the shared things: see islOp in f-items.js.
  F.opMore = function (m, from, who) {
    const s = S(), IT = F.ITEMS;
    switch (m[0]) {
      case 'gift': {                                                // things handed to a village for nothing
        const v = clamp(m[1] | 0, 0, 2); let worth = 0; const it = (m[2] || []).filter(q => q && IT[q[0]] && q[1] > 0);
        for (const q of it) worth += IT[q[0]].w * q[1] * (NEED[v](q[0]) ? 2 : 1);
        if (!worth) return false;
                // (0.16) gifts win a village round, but the same day's tenth gift does not buy what the first did: at most 30 a day
        const gg = s.gg || (s.gg = [[-1, 0], [-1, 0], [-1, 0]]), g = gg[v]; if (g[0] !== day()) { g[0] = day(); g[1] = 0; }
        const gain = Math.max(0, Math.min(40, worth / 6, 30 - g[1])); g[1] += gain;
        tellAll(who + ' gave ' + F.itemsText(it) + ' to ' + VIL[v] + '.' + (gain < 1 ? ' They thank the squad, but they have been given plenty today.' : '')); if (gain >= 1) add(v, gain, 'a gift'); return true;
      }
      case 'deal': {                                                // a fair trade: a little, three times a day at most
        const v = clamp(m[1] | 0, 0, 2), g = s.tg[v]; if (g[0] !== day()) { g[0] = day(); g[1] = 0; }
        if (g[1] >= 3 || X.rank(v) < 0) return false; g[1]++; add(v, 2, 'fair dealing'); return true;
      }
      case 'fhit': {                                                // an islander shot by one of the squad
        const c = F.folk && F.folk[m[1] | 0]; if (!c || c.dead) return false;
        c.hp = (c.hp === undefined ? 60 : c.hp) - clamp(+m[2] || 0, 0, 500); if (c.hp <= 0) { c.dead = 1; c.walk = 0; c.path = null; s.dead.push(c.i); }
        const v = vilAt(c.x, c.z); if (v < 0) return false;
        s.wrong[v] = day(); F.isl.shut[v] = Math.max(F.isl.shut[v] || 0, F.nextDawn());
        if (X.places[v]) X.places[v].angry = 150; if (F.folkScare) F.folkScare(c.x, c.z, 140);
        tellAll(who + (c.dead ? ' killed' : ' shot') + ' an islander at ' + VIL[v] + '. The village shuts its doors, and its hunters have their rifles out.', true);
        add(v, c.dead ? -70 : -40, 'an islander shot'); return true;
      }
      case 'tip': {                                                 // a trader who knows you marks something worth the walk
        const v = clamp(m[1] | 0, 0, 2), q = F.world.spots.villages[v], L = F.loot && F.loot.list; if (!L || X.rank(v) < 1) return false;
        const C = L.filter(c => c.kind === 'cache' || c.kind === 'case').map(c => [Math.hypot(c.x - q.x, c.z - q.z), c]).sort((a, b) => a[0] - b[0]).slice(0, 8);
        if (!C.length) return false; const c = C[(day() * 3 + v) % C.length][1];
        if (!s.tips.some(t => Math.hypot(t.x - c.x, t.z - c.z) < 5)) { s.tips.push({ x: Math.round(c.x), z: Math.round(c.z), t: VIL[v] + '\'s tip' }); if (s.tips.length > 6) s.tips.shift(); }
        tellAll(F.TRADERS[v].name + ' has marked something on the squad\'s map.'); return true;
      }
      default: return false;
    }
  };

  // ---------------------------------------------------------------- who stands where
  // side of a place right now: its own, turned over if it is a border place that has changed hands
  X.side = k => { const f = H()[k]; return f ? (f.side ^ ((F.fill.o >> k) & 1)) : 0; };
  X.empty = k => !!((F.fill.e >> k) & 1) || (S().cl[k] !== undefined && F.absH - S().cl[k] < CLEAR_H);
  const mkFill0 = F.mkFill;
  // e = the places standing empty, o = the border places in the other side's hands, ln = the village leaned on + 1.
  // The host works them out from what is kept; a guest takes the host's word (src).
  F.mkFill = function (players, diff, gen, src) {
    const f = mkFill0(players, diff, gen), s = S();
    if (src && src.e !== undefined) { f.e = src.e | 0; f.o = src.o | 0; f.ln = src.ln | 0; }
    else if (auth()) {
      let e = 0; for (const k in s.cl) if (F.absH - s.cl[k] < CLEAR_H) e |= 1 << k;
      f.e = e; f.o = s.own | 0; f.ln = s.lean && !s.lean.done && s.lean.day === day() && !night() ? s.lean.v + 1 : 0;
    } else { f.e = F.fill && F.fill.e | 0; f.o = F.fill && F.fill.o | 0; f.ln = F.fill && F.fill.ln | 0; }
    return f;
  };
  // A stretch of road for someone to work from a place they hold: both ways along each road that passes it, as far as
  // the other side's ground, a village, or a safehouse, whichever comes first. The longest of them.
  // len = no further than this each way; to = the road that goes to that place, all the way.
  function beat(f, side, len, to, used) {
    const w = F.world, Hs = H(); let best = null;
    const open = q => Hs.every(g => g.side === side || g.border || Math.hypot(g.x - q[0], g.z - q[1]) > g.r + 130) && w.spots.villages.every(v => Math.hypot(v.x - q[0], v.z - q[1]) > v.r + 90) && w.spots.safehouses.every(h => Math.hypot(h.x - q[0], h.z - q[1]) > 130);
    for (const rd of w.roads) {
      if (used && used.has(rd)) continue; const P = []; for (const q of rd.pts) if (!P.length || Math.hypot(q[0] - P[P.length - 1][0], q[1] - P[P.length - 1][1]) >= 18) P.push(q);
      let i0 = -1, d0 = f.r + 110; P.forEach((q, i) => { const d = Math.hypot(q[0] - f.x, q[1] - f.z); if (d < d0) { d0 = d; i0 = i; } }); if (i0 < 0) continue;
      if (to) { let j = -1, dj = to.r + 110; P.forEach((q, i) => { const d = Math.hypot(q[0] - to.x, q[1] - to.z); if (d < dj) { dj = d; j = i; } }); if (j < 0 || Math.abs(j - i0) < 6) continue; let R = P.slice(Math.min(i0, j), Math.max(i0, j) + 1); if (j < i0) R.reverse(); R = R.filter(q => Math.hypot(q[0] - to.x, q[1] - to.z) > to.r + 30 && Math.hypot(q[0] - f.x, q[1] - f.z) > f.r * 0.5); if (!best || R.length > best.R.length) best = { R, i0: 0 }; continue; }
      let a = i0, b = i0, la = 0, lb = 0; const seg = i => Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      while (a > 0 && la < len && open(P[a - 1])) { la += seg(a); a--; } while (b < P.length - 1 && lb < len && open(P[b + 1])) { b++; lb += seg(b); }
      if (!best || la + lb > best.L) best = { rd, R: P.slice(a, b + 1), i0: i0 - a, L: la + lb };
    }
    return best && best.R.length > 5 ? best : null;
  }
  // Who moves about: the garrison's sections on foot, the smugglers' gun trucks, the garrison's truck on its round
  // and the relief truck waiting at the base. Worked out once from the roads; the same on every machine.
  function units() {
    if (X.U && X.U.w === F.world) return X.U;
    const Hs = H(), at = k => Hs.find(f => f.key === k), U = X.U = { w: F.world, walk: [], trucks: [] };
    for (const k of ['garrison', 'airstrip', 'restricted']) { const f = at(k), b = f && beat(f, 1, 380); if (b) U.walk.push({ home: Hs.indexOf(f), route: b.R, i0: b.i0 }); }
    const used = new Set(), tr = (key, type, side, mode, n, to) => { const f = at(key), b = f && beat(f, side, 1e9, to ? at(to) : null, used) || (f && beat(f, side, 1e9)); if (b && !to) used.add(b.rd); if (b) U.trucks.push({ home: Hs.indexOf(f), type, side, mode, n, route: b.R, i0: Math.min(b.i0, b.R.length - 2) }); };
    tr('camp', 'pickup', 0, 'patrol', 2); tr('varnock', 'pickup', 0, 'patrol', 2); tr('tolvick', 'pickup', 0, 'patrol', 2);
    tr('airstrip', 'truck', 1, 'supply', 3, 'garrison');
    // the relief truck waits outside the base's wire, where the most roads come together
    const g = at('garrison'); let best = null, bn = -1;
    if (g) for (const rd of F.world.roads) rd.pts.forEach((q, i) => { const d = Math.hypot(q[0] - g.x, q[1] - g.z); if (d < g.r + 10 || d > g.r + 24 || !rd.pts[i + 1]) return; const n = F.world.roads.filter(o => o.pts.some(p => Math.hypot(p[0] - q[0], p[1] - q[1]) < 30)).length; if (n > bn) { bn = n; best = [q, rd.pts[i + 1]]; } });
    if (best) U.trucks.push({ home: Hs.indexOf(g), type: 'truck', side: 1, mode: 'relief', n: 4, route: best, i0: 0 });
    // (0.13) two trucks of three on the road round Morrow Isle. late: their cars come after every other car (f-morrow.js)
    const mq = at('quarantine'), ML = F.world.hal0 && F.world.hal0.morrowLoop;
    if (mq && ML) {
      const R = [], near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 24;
      for (let i = 0; i < ML.length; i++) {
        const a = ML[i], b = ML[(i + 1) % ML.length], rd = F.world.roads.find(r => r.pts.length > 1 && ((near(r.pts[0], a) && near(r.pts[r.pts.length - 1], b)) || (near(r.pts[0], b) && near(r.pts[r.pts.length - 1], a)))); if (!rd) continue;
        const P = near(rd.pts[0], a) ? rd.pts : rd.pts.slice().reverse();
        for (const q of P) if (!R.length || Math.hypot(q[0] - R[R.length - 1][0], q[1] - R[R.length - 1][1]) >= 14) R.push(q);
      }
      if (R.length > 12) for (const i0 of [2, Math.floor(R.length / 2)]) U.trucks.push({ home: Hs.indexOf(mq), type: 'truck', side: 1, mode: 'patrol', n: 3, route: R, i0, late: 1 });
    }
    return U;
  }
  // How each side is turned out. The garrison: one uniform, helmets, better rifles, and harder to put down.
  function dress(e, side) {
    if (!e) return e; e.fac = side; e.keep = e.base === 'post' ? 1 : 0;
    const r = G.rng(G.hashI(e.idx, 0x6A21, F.world.seed ^ 0x51DE));
    if (side) {
      const SK = [[168, 128, 98], [150, 112, 84], [184, 146, 116], [128, 92, 66]], heavy = e.role === 'heavy', up = e.role === 'sentry';
      e.kit = G.Figure.kit({ skin: SK[(r() * SK.length) | 0], hair: [44, 34, 26], shirt: [88, 96, 74], trousers: [78, 86, 66], boots: [36, 34, 30], vest: heavy || r() < 0.6 ? 'carrier' : 'rig', vestCol: [64, 72, 54], pouchCol: [56, 62, 46],
        hat: up && r() < 0.5 ? 'cap' : 'helmet', hatCol: [72, 80, 60], sleeves: 'long', band: null, beard: r() < 0.5, bald: false, pack: heavy ? [60, 66, 50] : null, scale: (heavy ? 1.06 : 0.98) + r() * 0.06 });
      e.hp = heavy ? 210 : 165; if (!e.vest && r() < 0.6) e.vest = 1; e.skill = 1.1 + r() * 0.3;
      if (e.gunName === 'ak' || e.gunName === 'smg' || e.gunName === 'm1' || e.gunName === 'rpk') { e.gunName = r() < 0.55 ? 'battle' : 'carbine'; e.gun = G.Figure.GUNS[e.gunName]; }
    } else e.rush = true;                                           // the smugglers come straight at you
    return e;
  }
  F.placeFoes = function () {
    const foes = F.foes, w = F.world, fill = F.fill, p = fill.p | 0 || 1, diff = fill.diff, Hs = H(), U = units();
    X.men = Hs.map(() => []); X.crew = U.trucks.map(() => []); X.pk = {}; X.relief = null; X.alarmT = {}; X.said = {};
    const gone = k => !!((fill.e >> k) & 1), sideOf = k => Hs[k].side ^ ((fill.o >> k) & 1);
    Hs.forEach((f, k) => {
      if (gone(k)) return;
      const side = sideOf(k), site = w.sites.find(s => s.name === f.key) || null, P = f.posts, order = [];
      for (let i = 0; i < P.length; i += 2) order.push(i); for (let i = 1; i < P.length; i += 2) order.push(i);
      const n = F.siteMen(f.base, p, diff) + (((fill.gd | 0) >> k) & 1 ? 2 : 0);          // (two more where the squad was beaten off a job: f-jobs.js)
      for (let g = 0; g < n; g++) {
        const q = P[order[g % P.length]], kk = Math.floor(g / P.length); if (q.up && kk) continue;
        const x = q.x + Math.cos(q.yaw || 0) * 1.6 * kk, z = q.z + Math.sin(q.yaw || 0) * 1.6 * kk, o = { site, role: 'guard', state: 'post', base: 'post', yaw: q.yaw, hold: k };
        if (q.up) { o.elev = true; o.yHint = (w.surfAt ? w.surfAt(q.x, q.z) : w.heightAt(q.x, q.z)) + q.up; o.role = 'sentry'; }
        else if (f.mg && g === 0) { o.role = 'heavy'; o.elev = true; o.yHint = w.heightAt(q.x, q.z) + 0.1; }          // he stays at his gun
        const e = dress(foes.addMan(x, z, o), side); if (e) { e.yaw = q.yaw; e.home = { x, z, yaw: q.yaw }; X.men[k].push(e); if (f.tough && side) { e.hp = Math.round(e.hp * 1.3); e.skill += 0.25; e.vest = 1; } }
      }
    });
    // the garrison's sections on foot: a leader on a stretch of road and two men behind him
    for (const W of U.walk) {
      if (gone(W.home) || !sideOf(W.home)) continue;
      const q = W.route[W.i0], lead = dress(foes.addMan(q[0], q[1], { site: null, role: 'patrol', state: 'patrol', base: 'patrol', route: W.route, ri: W.i0, rd: 1, hold: -1 }), 1);
      for (let i = 0; i < 2; i++) dress(foes.addMan(q[0] + (i ? 1.6 : -1.6), q[1] + 1.8, { site: null, role: 'patrol', lead, off: [i ? 1.7 : -1.7, 1.8], state: 'follow', base: 'follow', hold: -1 }), 1);
    }
    // the crews of the trucks: they stand by their truck until the host puts them aboard (see X.crews)
    U.trucks.forEach((T, i) => {
      if (gone(T.home) || sideOf(T.home) !== T.side) return;
      const q = T.route[T.i0];
      for (let j = 0; j < T.n; j++) {
        const e = dress(foes.addMan(q[0] + (T.mode === 'relief' ? 9 : 2.2) + (j % 2) * 1.4, q[1] + (j >> 1) * 1.4, { site: null, role: 'patrol', state: 'post', base: 'post', hold: -1 }), T.side); e.keep = 0;
        if (T.type === 'pickup' && j === 1) { e.gunName = 'mg'; e.gun = G.Figure.GUNS.mg; }
        X.crew[i].push(e);
      }
    });
    // smugglers leaning on a village for the day
    if (fill.ln) {
      const v = fill.ln - 1, V = w.spots.villages[v], n = Math.min(V.stand.length, F.siteMen(3, p, diff)); X.leanMen = [];
      for (let g = 0; g < n; g++) { const q = V.stand[g], e = dress(foes.addMan(q.x, q.z, { site: null, role: 'guard', state: 'post', base: 'post', hold: -2 }), 0); if (e) X.leanMen.push(e); }
    } else X.leanMen = null;
    // each village's hunters: they keep out of everything unless one of their own is shot
    X.places = [];
    w.spots.villages.slice(0, 3).forEach((V, v) => {
      const pl = X.places[v] = { angry: 0, v };
      for (let j = 0; j < 2; j++) {
        const q = V.stand[V.stand.length - 1 - j]; if (!q) continue;
        const e = foes.addMan(q.x, q.z, { site: null, role: 'guard', state: 'post', base: 'post', cop: true, place: pl, hold: -3 });
        e.kit = G.Figure.civKit(G.rng(9100 + v * 7 + j), 'forest'); e.gunName = 'm1'; e.gun = G.Figure.GUNS.m1; e.vest = 0; e.hp = 110; e.keep = 1;
      }
    });
    fill.n = foes.list.filter(e => e.kind === 0 && !e.cop).length;
    if (auth()) hookFoes(foes);
    if (F.veh) X.crews();
  };
  // The trucks themselves stand in the list of cars after the twelve scout cars (see F.initVehicles).
  F.facVehicles = function (veh) {
    const U = units(); X.tv = [];
    { const p = G.VEHICLE_BY_ID.pickup, t = G.VEHICLE_BY_ID.truck; p.model.seats = [[-0.42, 0.38], [0.42, 0.38], [0, -1.35]]; t.model.seats = [[-0.45, 1.95], [0.45, 1.95], [-0.6, -0.8], [0.6, -0.8]]; if (p.lo) p.lo.seats = p.model.seats; if (t.lo) t.lo.seats = t.model.seats; }
    U.trucks.forEach((T, i) => {
      if (T.late) return;                                           // (the Morrow Isle trucks come last of all: f-morrow.js)
      const q = T.route[T.i0], q2 = T.route[T.i0 + 1], a = Math.atan2(q2[0] - q[0], -(q2[1] - q[1])), o = T.mode === 'relief' ? 5 : 0, V = veh.add(T.type, q[0] + Math.cos(a) * o, q[1] + Math.sin(a) * o, a);      // (the relief truck stands off the road)
      V.id = veh.list.length - 1; V.occ = T.type === 'pickup' ? [-1, -1, -1] : [-1, -1, -1, -1]; V.buf = []; V.lightsOn = false; V.fuel = 70; V.truck = i; V.x0 = V.x; V.z0 = V.z; V.yaw0 = V.yaw; X.tv[i] = V;
    });
    X.crews();
  };
  // Host: put each crew aboard and send the truck on its way (after the island is filled).
  X.crews = function () {
    if (!auth() || !F.veh || !X.tv.length) return; const U = units(), w = F.world;
    U.trucks.forEach((T, i) => {
      const V = X.tv[i], men = (X.crew[i] || []).filter(e => e.alive); if (!V) return;
      V.crew.length = 0; V.ai = null; if (V.occ[0] === -2) V.occ[0] = -1; if (V.driver === 'ai') V.driver = null;
      // a burnt-out truck is replaced, when nobody is there to see it
      if (V.burnt && !F.squad.some(e => e.here && (Math.hypot(e.x - V.x, e.z - V.z) < 300 || Math.hypot(e.x - V.x0, e.z - V.z0) < 300))) { V.burnt = false; V.saidBlown = false; V.fire = 0; V.hp = V.def.hp; V.eng = 1; F.veh.mendParts(V); V.flats = []; V.nflat = 0; V.pull = 0; V.down = 0; V.took = false; V.x = V.x0 + 30; }
      if (V.burnt || !men.length || V.occ.some(o => o >= 0)) return;
      // a truck the squad has taken, or one with a player close by, is left where it is: its crew are on foot
      const moved = Math.hypot(V.x - V.x0, V.z - V.z0) > 12;
      if (moved && (V.took || F.squad.some(e => e.here && Math.hypot(e.x - V.x, e.z - V.z) < 300))) return;
      if (moved) { V.x = V.x0; V.z = V.z0; V.yaw = V.yaw0; V.v = 0; V.y = w.floorAt(V.x, V.z, w.heightAt(V.x, V.z) + 0.4); V.took = false; }
      if (T.mode === 'relief') { X.relief = { V, men, out: false }; return; }
      // a gun truck works a different piece of its road each time, so nobody can be sure of it
      let R = T.route, ri = T.i0;
      if (T.mode === 'patrol' && R.length > 40) { const n = Math.round(R.length * (0.35 + Math.random() * 0.4)), a = clamp(Math.round(ri - Math.random() * n), 0, R.length - n); R = R.slice(a, a + n); ri = clamp(ri - a, 0, n - 2); }
      if (V.hp > 0 && !F.squad.some(e => e.here && Math.hypot(e.x - V.x, e.z - V.z) < 300)) { V.hp = V.def.hp; V.eng = 1; F.veh.mendParts(V); V.flats = []; V.nflat = 0; V.pull = 0; V.fire = 0; }
      V.ai = { mode: T.mode, route: R, ri, rd: 1, speed: T.type === 'pickup' ? 9 : 7.5, stuck: 0, turn: false, wait: 0 };
      F.veh.board(V, men); V.occ[0] = -2;
      if (T.type === 'pickup') { const e = men[0], mate = men[1]; e.elev = true; e.inside = true; V.tur = V.yaw; if (mate) { mate.elev = true; mate.gunner = true; mate.ht = 1.8; } }
    });
    F.veh.sync();
  };

  // ---------------------------------------------------------------- the host's hooks into the men
  function hookFoes(foes) {
    // The garrison warns before it shoots, outside its own fences. Inside them, close to, or once the squad has
    // drawn blood, it fires at once.
    foes.holdFire = (e, p) => {
      if (!e.fac || e.cop) return false;
      const s = S(), now = F.absH, t = foes.time, d = Math.hypot(p.x - e.x, p.z - e.z);
      if ((s.hot.all || 0) > now || (e.hold >= 0 && (s.hot[e.hold] || 0) > now) || d < (e.warnT !== undefined && t - e.warnT < 8 ? 12 : 22)) return false;
      const Hs = H(); for (let k = 0; k < Hs.length; k++) { const g = Hs[k]; if (X.side(k) === 1 && !X.empty(k) && Math.hypot(p.x - g.x, p.z - g.z) < g.r + (g.fence ? 14 : 6)) return false; }
      if (e.warnT === undefined || t - e.warnT > 70) {
        e.warnT = t; e.warnD = d; e.lk = { x: p.x, z: p.z };
        if (t - (p._warnT || -99) > 12) { p._warnT = t; warn(p.id); foes.emit({ t: 'shout', x: e.x, y: e.y + 1.6, z: e.z }); }
        return true;
      }
      if (t - e.warnT < 8) return true;
      if (d > e.warnD + 8) { e.warnT = t - 4; e.warnD = d; return true; }          // going away: let him go
      return false;
    };
    // What the squad does to them: blood drawn makes the garrison hostile for half a day; a hunter shot costs the village.
    const hit0 = foes.hit.bind(foes);
    foes.hit = function (e, dmg, head, p, hy, silent, by) {
      const was = e.alive, s = S();
      if (p && p.id !== undefined && !by) {
        if (e.fac && !e.cop) { if (e.hold >= 0) s.hot[e.hold] = F.absH + 12; else s.hot.all = F.absH + 3; }
        if (e.cop && e.place) { const v = e.place.v; if (s.wrong[v] !== day() || !(e.place.angry > 0)) { s.wrong[v] = day(); F.isl.shut[v] = Math.max(F.isl.shut[v] || 0, F.nextDawn()); add(v, -40, 'a hunter shot'); } }
      }
      const r = hit0(e, dmg, head, p, hy, silent, by);
      if (was && !e.alive && p && p.id !== undefined && !by && e.hold !== undefined) X.pk[e.hold] = (X.pk[e.hold] | 0) + 1;
      if (was && !e.alive && p && p.id !== undefined && !by && !e.cop) F.perks.killed(e, p, silent);
      return r;
    };
  }
  function warn(id) { if (id === N.me) warned(); else N.sendTo(id, 'fwn', 1); }
  function warned() { toast('"HALT! Garrison ground. Turn back, or we fire!"', 5); line('A garrison soldier warns you off. Go back the way you came, or they will shoot.'); }
  N.on('fwn', () => { if (N.mode === 'guest' && F.live()) warned(); });

  // The alarm: a siren where the place has one, and the relief truck from the base.
  function alarm(k) {
    const f = H()[k]; X.alarmT[k] = F.absH + 3;
    if (f.alarm) { N.send('fal', k); siren(k); }
    if (!f.isle) X.reliefAt = { t: F.clock + 20, k };
  }
  function siren(k) { const f = H()[k]; X.sirenOn = { k, until: F.clock + 45 }; if (f && F.me && Math.hypot(F.me.x - f.x, F.me.z - f.z) < 700) line('An alarm is sounding at ' + placeName(f) + '.' + (f.isle ? '' : ' The garrison will send a truck.')); }
  N.on('fal', k => { if (N.mode === 'guest' && F.live() && H()[k | 0]) siren(k | 0); });
  const placeName = f => (f.name === 'Checkpoint' ? 'the checkpoint' : f.name === 'Smuggler camp' ? 'the smuggler camp' : f.name === 'Bunker' ? 'the bunker' : f.name === 'Gun Pit' ? 'the gun pit' : f.name === 'Watchtower' ? 'the watchtower' : f.name);
  X.placeName = placeName; X.dress = dress;
  function sendRelief(k) {
    const R = X.relief, f = H()[k]; if (!R || R.out || R.V.burnt || R.V.occ[0] >= 0) return;
    const men = R.men.filter(e => e.alive && !e.riding && (e.state === 'post' || e.state === 'return' || e.state === 'suspect') && Math.hypot(e.x - R.V.x, e.z - R.V.z) < 60);
    if (men.length < 2) return; R.out = true;
    const route = Math.hypot(f.x - R.V.x, f.z - R.V.z) > 220 ? F.veh.routeToward({ x: R.V.x, z: R.V.z, r: 12 }, f.x, f.z) : null;
    if (!route) { for (const e of men) { e.state = 'search'; e.searchT = 0; e.wait = 0; e.keep = 0; e.lk = { x: f.x, z: f.z }; e.aw = Math.max(e.aw, 0.7); } return; }
    R.V.ai = { mode: 'goto', route, ri: 0, rd: 1, end: route.length - 1, speed: 11, stuck: 0, turn: false, lk: { x: f.x, z: f.z } };
    for (const e of men) { e.keep = 0; e.aw = 0; e.vis = 0; e.tgt = null; } F.veh.board(R.V, men); R.V.occ[0] = -2;
  }

  // A new day, or the squad has slept: places long cleared are manned again, a border place may change hands, the
  // smugglers may pick a village to lean on, and a village that was wronged forgets a little.
  X.turn = function () {
    if (!auth() || !F.world) return; const s = S(), d = day(), Hs = H();
    for (const k in s.cl) if (F.absH - s.cl[k] >= CLEAR_H) { delete s.cl[k]; }
    for (const k in s.hot) if (s.hot[k] <= F.absH) delete s.hot[k];
    if (d !== s.day) {
      if (F.folk) for (const c of F.folk) if (c.dead) c.dead = 2;                     // (the dead are buried)
      for (const g of X.guns || []) g.ammo = 300;
      const first = s.day < 0, days = first ? 0 : clamp(d - s.day, 1, 5); s.day = d;
      for (let v = 0; v < 3; v++) if (s.st[v] < 0) s.st[v] = Math.min(0, s.st[v] + 5 * days);
      if (!first) Hs.forEach((f, k) => { if (f.border && s.cl[k] === undefined && Math.random() < 0.28) { s.own ^= 1 << k; tellAll('Word on the island: ' + SIDEL[f.side ^ ((s.own >> k) & 1)] + ' took ' + placeName(f) + ' in the night.'); } });
      s.lean = null;
      if (!first && Math.random() < 0.3 && s.cl[0] === undefined) { const v = Math.random() < 0.12 ? 0 : Math.random() < 0.5 ? 1 : 2; if (X.rank(v) >= 0) { s.lean = { v, day: d, done: 0 }; } }
    }
    if (s.lean && (s.lean.day !== d || night()) && !s.lean.done) s.lean.done = 2;
    changed();
  };
  // Host: fill the island again by itself at dawn and at dusk, when nobody is near enough to see it happen.
  let fillH = -1, turnT = 0, scanT = 0, seeT = 0;
  const mark = h => { const d = Math.floor((h - F.DAWN) / 24 + 1e-6), a = d * 24 + F.DAWN, b = d * 24 + F.DUSK; return h >= b ? b : a; };      // the last dawn or dusk before hour h
  function quiet() { return F.foes.list.every(e => !e.alive || e.kind === 1 || (e.cop && !(e.place.angry > 0)) || e.nd > 900 || (e.nd > 330 && e.state !== 'combat' && e.state !== 'search' && e.state !== 'brawl')); }
  function refillNow() {
    X.turn(); fillH = F.absH;
    F.refill(F.mkFill(F.squad.filter(e => e.here).length, F.cfg.diff, F.fill.gen + 1)); N.send('refill', F.fill);
    const L = S().lean; if (L && !L.done && F.fill.ln) tellAll('Smugglers have come down to ' + VIL[L.v] + ' and are leaning on the village. ' + F.TRADERS[L.v].name + ' will not deal while they are there. They will go at dusk, unless someone makes them.', true);
  }
  X.rested = () => { fillH = F.absH; const L = S().lean; if (L && !L.done && F.fill.ln) tellAll('Smugglers have come down to ' + VIL[L.v] + ' and are leaning on the village. They will go at dusk, unless someone makes them.', true); };
  // After a saved island is put back: man it by what the save says.
  X.begun = function () { S().day = day(); fillH = F.absH; };
  X.loaded = function () { if (!auth() || !F.foes) return; for (const i of S().dead) if (F.folk[i]) F.folk[i].dead = 2; fillH = F.absH; if (S().day < 0) S().day = day(); F.refill(F.mkFill(F.fill.p, F.fill.diff, F.fill.gen + 1)); };

  function hostTick(dt) {
    const foes = F.foes, s = S(), Hs = H(); if (!foes || !F.me) return;
    if (fillH < 0) { fillH = F.absH; if (s.day < 0) s.day = day(); }
    for (const pl of X.places) if (pl && pl.angry > 0) pl.angry -= dt;
    if ((seeT -= dt) <= 0) {
      seeT = 2; const nt = night();
      for (const e of foes.list) if (!e.fac && !e.cop && e.kind === 0) e.seeK = nt ? 0.6 : 1;          // the smugglers keep a poor watch at night
      for (const V of X.tv) if (V) { if (V.occ[0] >= 0) V.took = true; }
    }
    if (X.reliefAt && F.clock >= X.reliefAt.t) { const k = X.reliefAt.k; X.reliefAt = null; sendRelief(k); }
    if ((scanT -= dt) <= 0) {
      scanT = 0.5;
      Hs.forEach((f, k) => {
        const M = X.men[k]; if (!M || !M.length || s.cl[k] !== undefined) return;
        let alive = 0, fight = false, tn = 0; for (const e of M) if (e.alive) { if (e.tied || e.freed) { tn++; continue; } alive++; if (e.state === 'combat' && e.tgt) fight = true; }
        // the garrison calls for help
        if (fight && X.side(k) === 1 && !(X.alarmT[k] > F.absH)) alarm(k);
        if (alive) return;
        // nobody left. The squad's doing: it stands empty for some days. The other side's: a border place changes hands.
        if (((X.pk[k] | 0) + tn) * 2 >= M.length || !f.border) { s.cl[k] = F.absH; F.perks.cleared(f, M); tellAll((f.name === 'Checkpoint' ? 'The checkpoint' : f.name === 'Smuggler camp' ? 'The smuggler camp' : f.name === 'Bunker' ? 'The bunker' : f.name === 'Gun Pit' ? 'The gun pit' : f.name === 'Watchtower' ? 'The watchtower' : f.name) + ' is clear. ' + (f.who || SIDE[X.side(k)]) + ' will not be back there for about three days.', true); }
        else { s.cl[k] = F.absH - CLEAR_H + 8; s.own ^= 1 << k; tellAll(SIDE[1 - X.side(k)] + ' have taken ' + placeName(f) + '.'); }
        changed();
      });
      // the smugglers leaning on a village: driven off, or gone at dusk
      const L = s.lean;
      if (L && !L.done && X.leanMen) {
        if (X.leanMen.every(e => !e.alive)) {
          L.done = 1; const ok = s.wrong[L.v] !== day();
          tellAll('The smugglers at ' + VIL[L.v] + ' are dealt with.' + (ok ? ' ' + F.TRADERS[L.v].name + ' sends something for everyone in the squad, with thanks.' : ' But an islander was hurt, and nobody thanks you.'), true);
          if (ok && F.give) for (const e of F.squad) if (e.here) F.give(e.id, [['band', 2], [L.v === 2 ? 'medkit' : L.v === 1 ? 'rifle' : 'fuel', L.v === 1 ? 60 : 1]], 'From ' + F.TRADERS[L.v].name + ', with thanks.');
          changed();
        } else if (night()) {
          L.done = 2; const c = Hs[0]; for (const e of X.leanMen) if (e.alive && (e.state === 'post' || e.state === 'return')) { e.home = { x: c.x + (Math.random() - 0.5) * 20, z: c.z + (Math.random() - 0.5) * 20 }; e.state = 'return'; }
          tellAll('The smugglers have left ' + VIL[L.v] + ' for the night.'); changed();
        }
      }
      trapMen();
    }
    if ((turnT -= dt) <= 0) { turnT = 6; if (mark(F.absH) > fillH + 0.01 && quiet()) refillNow(); }
  }

  // ---------------------------------------------------------------- traps: snares and pits the islanders set
  const TR = { snare: null, pit: null, flag: null };
  function traps() {
    if (X.traps && X.trapW === F.world) return X.traps;
    const w = F.world, out = X.traps = []; X.trapW = w;
    w.spots.villages.slice(0, 3).forEach((V, v) => {
      const r = G.rng(G.hashStr('traps:' + v) ^ w.seed); let tries = 0;
      while (out.filter(t => t.v === v).length < 7 && tries++ < 400) {
        const a = r() * 6.2832, R = 110 + r() * 330, x = V.x + Math.cos(a) * R, z = V.z + Math.sin(a) * R, h = w.heightAt(x, z);
        if (w.waterAt(x, z) > h - 0.3 || w.slopeAt(x, z) > 0.3 || Math.abs(w.floorAt(x, z, h + 1) - h) > 0.05) continue;
        if (w.sites.some(s => Math.hypot(s.x - x, s.z - z) < (s.r || 10) + 25) || out.some(t => Math.hypot(t.x - x, t.z - z) < 40)) continue;
        if (w.roads.some(rd => rd.pts.some(q => Math.abs(q[0] - x) < 9 && Math.abs(q[1] - z) < 9))) continue;
        out.push({ i: out.length, v, x, z, y: h, yaw: r() * 6.2832, kind: r() < 0.6 ? 'snare' : 'pit', until: 0 });
      }
    });
    return out;
  }
  X.trapsNear = (x, z, r) => traps().filter(t => Math.hypot(t.x - x, t.z - z) < r && !sprung(t));
  const sprung = t => t.until > F.absH;
  function spring(t, x, z) { t.until = F.absH + 0.4; if (auth()) { if (F.foes) F.foes.noise(x, z, 70); N.send('ftx', [t.i, t.until]); } else N.send('ftr', t.i); }
  N.on('ftr', i => { if (!N.isHost() || !X.traps) return; const t = X.traps[i | 0]; if (t && !sprung(t)) spring(t, t.x, t.z); });
  N.on('ftx', m => { if (N.mode === 'guest' && X.traps && m && X.traps[m[0] | 0]) X.traps[m[0] | 0].until = +m[1]; });
  function trapMen() {                                              // host: a trap catches anyone
    const foes = F.foes;
    for (const t of traps()) {
      if (sprung(t) || !F.squad.some(e => e.here && Math.abs(e.x - t.x) < 160 && Math.abs(e.z - t.z) < 160)) continue;
      for (const e of foes.list) if (e.alive && !e.riding && !e.elev && Math.abs(e.x - t.x) < 0.9 && Math.abs(e.z - t.z) < 0.9) { e.grabT = 4; e.hp = Math.max(8, e.hp - 15); foes.emit({ t: 'shout', x: e.x, y: e.y + 1.6, z: e.z }); spring(t, t.x, t.z); break; }
    }
  }
  let snare = null, trapSaid = {};
  function trapMe(dt) {
    const me = F.me, c = F.ctl; if (!me || me.downed || me.out || F.godly) { snare = null; return; }
    if (snare) {
      const friend = F.squad.some(e => e.here && !e.local && !e.downed && Math.hypot(e.x - me.x, e.z - me.z) < 2.5);
      snare.t -= dt * (friend ? 3 : 1);
      F.snared = snare.t > 0 ? 'Caught in ' + (snare.kind === 'pit' ? 'a pit' : 'a snare') + '. Working free...' + (friend ? ' (a friend is helping)' : '') : '';
      if (snare.t <= 0) { snare = null; F.snared = ''; }
      return;
    }
    if (me.veh >= 0) return;
    for (const t of traps()) {
      const d = Math.hypot(t.x - me.x, t.z - me.z);
      if (d < 9 && X.rank(t.v) >= 1 && !sprung(t) && !(trapSaid[t.i] > F.clock)) { trapSaid[t.i] = F.clock + 120; toast('A ' + t.kind + ' of ' + VIL[t.v] + '\'s, marked for those they know. Step round it.', 3.5); }
      if (d < 0.8 && !sprung(t) && Math.abs(me.y - t.y) < 1.2) {
        snare = { t: 5, x: t.x, z: t.z, kind: t.kind }; spring(t, t.x, t.z); F.hurt(t.kind === 'pit' ? 14 : 8, t.x, t.z, 'trap', null);
        toast('You are caught in ' + (t.kind === 'pit' ? 'a pit' : 'a snare') + '!', 3); line('You walked into one of the islanders\' traps. It holds you a few seconds and makes a noise. ' + (X.rank(t.v) >= 1 ? '' : 'A village that knows you marks them for you.')); break;
      }
    }
  }
  const Rv = [1, 0, 0], Uv = [0, 1, 0], Fv = [0, 0, -1];
  F.writeFac = function (mb, cam) {
    if (!F.world || !G.Parts) return; X.writeGuns(mb, cam);
    if (!TR.snare) {
      const mk = fn => { const m = new G.Parts(); fn(m); return m; }, WD = [96, 78, 52], RP = [150, 138, 104];
      TR.snare = mk(m => { m.box(0.32, 0.5, 0, 0.02, 0.5, 0.02, WD); m.box(0.16, 0.98, 0, 0.17, 0.012, 0.012, WD); m.box(0, 0.5, 0, 0.006, 0.48, 0.006, RP); for (const q of [[0, 0.16], [0, -0.16], [0.16, 0], [-0.16, 0]]) m.box(q[0], 0.025, q[1], q[0] ? 0.012 : 0.17, 0.012, q[0] ? 0.17 : 0.012, RP); });
      TR.pit = mk(m => { m.box(0, 0.012, 0, 0.6, 0.012, 0.6, [34, 30, 24]); for (let i = -2; i <= 2; i++) m.box(i * 0.22, 0.04, 0, 0.02, 0.015, 0.62, [86, 92, 60]); m.box(0, 0.06, 0.2, 0.62, 0.012, 0.03, [92, 80, 56]); m.box(0, 0.06, -0.25, 0.62, 0.012, 0.03, [92, 80, 56]); });
      TR.flag = mk(m => { m.box(0.9, 0.55, 0.9, 0.018, 0.55, 0.018, [200, 194, 170]); m.box(0.98, 1.0, 0.9, 0.08, 0.06, 0.006, [190, 60, 46]); });
    }
    for (const t of traps()) {
      if (Math.abs(t.x - cam.x) > 70 || Math.abs(t.z - cam.z) > 70) continue;
      const s = Math.sin(t.yaw), c = Math.cos(t.yaw); Rv[0] = c; Rv[2] = s; Fv[0] = s; Fv[2] = -c;
      if (!(sprung(t) && t.kind === 'snare')) TR[t.kind].emit(mb, t.x, t.y, t.z, Rv, Uv, Fv);
      if (X.rank(t.v) >= 1 || F.dev) TR.flag.emit(mb, t.x, t.y, t.z, Rv, Uv, Fv);
    }
  };

  // ---------------------------------------------------------------- islanders: a round stops in them, and they speak
  const WAIT = 26; let sayT = 0, sayAt = {}, inVil = -1;
  F.lifeAll = {
    ray(ax, ay, az, bx, by, bz, t) {
      let best = F.wild && F.wild.ray ? F.wild.ray(ax, ay, az, bx, by, bz, t) : null; if (best) t = best.t;
      if (F.folk) for (const o of F.folk) {
        if (o.dead || Math.abs(o.x - bx) > 6 || Math.abs(o.z - bz) > 6) continue;
        const dx = bx - ax, dz = bz - az, ox = ax - o.x, oz = az - o.z, A = dx * dx + dz * dz, B = 2 * (ox * dx + oz * dz), C = ox * ox + oz * oz - 0.1, disc = B * B - 4 * A * C; if (disc < 0 || A < 1e-9) continue;
        const tc = (-B - Math.sqrt(disc)) / (2 * A); if (tc < 0 || tc > 1 || tc >= t) continue;
        const yy = ay + (by - ay) * tc; if (yy < o.y || yy > o.y + 1.75) continue; t = tc; best = { t, o };
      }
      return best;
    },
    hit(o, dmg, p) { if (o.kit && o.v !== undefined && o.P) { if (p) F.op(['fhit', o.i, Math.round(dmg)]); } else if (F.wild) F.wild.hit(o, dmg, p); }
  };
  const SAY = {
    bad: ['Get away from here.', 'You have done enough.', 'We know what you did.'],
    cold: ['We have nothing for strangers.', 'Keld keeps to itself.', 'Move along.'],
    str: ['Morning.', 'You are not from the boats, are you?', 'Mind how you go.', 'Soldiers on the roads again.'],
    known: ['Mind the snares in the wood. The red rags mark them.', 'Good to see you again.', 'The stall has fresh stock today.', 'They say the garrison still salutes an empty flagpole.'],
    kin: ['You are one of ours now.', 'Come in out of the wind when you are done.', 'Anything you need, ask at the stall.'],
    lean: ['They are at the stall again. Keep your head down.', 'Somebody ought to see them off.', 'They will go at dusk. They always do.'],
    dark: ['Late to be out.', 'Not a night for walking.']
  };
  function folkTalk(dt) {
    const me = F.me, w = F.world; if (!me || !F.folk) return;
    if ((sayT -= dt) > 0) return; sayT = 0.5;
    // coming into a village: what they think of the squad there
    const v = vilAt(me.x, me.z, 95);
    if (v !== inVil) { inVil = v; if (v >= 0) { const st = X.tstate(v); line(VIL[v] + '. Here they think of the squad as: ' + X.word(v) + '.' + (st === 4 ? ' Smugglers are leaning on the village.' : st === 5 ? ' Keld will not trade with strangers. A gift at the stall would be a start.' : st === 3 ? ' You are not welcome. Time and gifts at the stall may mend it.' : '')); } }
    if (F.clock < (sayAt.all || 0)) return;
    for (const c of F.folk) {
      if (c.dead || c.cower > 0 || Math.abs(c.x - me.x) > 4 || Math.abs(c.z - me.z) > 4 || F.clock < (sayAt[c.i] || 0)) continue;
      const cv = vilAt(c.x, c.z), r = cv < 0 ? 0 : X.rank(cv), st = cv < 0 ? 0 : X.tstate(cv);
      const L = r < 0 ? SAY.bad : st === 4 ? SAY.lean : night() ? SAY.dark : cv === 2 && r < 1 ? SAY.cold : r === 0 ? SAY.str : r >= 3 ? SAY.kin : SAY.known;
      sayAt[c.i] = F.clock + 150; sayAt.all = F.clock + WAIT; line('Islander: "' + L[(Math.random() * L.length) | 0] + '"'); void w; break;
    }
  }

  // ---------------------------------------------------------------- F at a man: search the fallen, pull a body out of sight, a quiet takedown
  const AMMO = { ak: ['rifle', 8, 18], battle: ['rifle', 8, 16], carbine: ['rifle', 8, 18], dmr: ['rifle', 5, 12], m1: ['rifle', 4, 10], rpk: ['rifle', 15, 30], mg: ['rifle', 25, 45], smg: ['pistol', 12, 28], pistol: ['pistol', 6, 14], shotgun: ['shell', 3, 8] };
  // live: only a living man to take down; otherwise a gun to man, or someone lying dead.
  let dragT = 0, dragS = 0, dragE = null, hk = '', ht = 0;
  function hold(key, need, dt, held) { if (hk !== key) { hk = key; ht = 0; } if (!held) { ht = 0; return false; } if (ht < 0) return false; ht += dt; F.progress = Math.min(1, ht / need); F.handsBusy = true; if (ht >= need) { ht = -1; return true; } return false; }
  F.facInteract = function (dt, f, held, live) {
    const me = F.me, foes = F.foes; if (!foes || !me || me.veh >= 0) return false; if (live) F.handsBusy = false;
    // a body in your hands comes with you for as long as F is held
    if (live && dragE) {
      const e = dragE; if (held && !e.alive && Math.hypot(e.x - me.x, e.z - me.z) < 3.5) {
        const d = Math.hypot(e.x - me.x, e.z - me.z), k = d > 1 ? 1 / d : 1; e.x = me.x + (e.x - me.x) * k; e.z = me.z + (e.z - me.z) * k; e.y = F.world.floorAt(e.x, e.z, me.y + 0.5); if (e.drop) e.drop.gone = true;
        F.handsBusy = true; dragT = 0.3; if (!F.perks.me('hands')) F.ctl.load = 55; F.prompt = 'Dragging the body.   ' + (foes.hiddenAt(e.x, e.z) ? 'It would lie hidden here: let go of <b>F</b>' : 'Long grass or a bush will hide it');
        if ((dragS -= dt) <= 0) { dragS = 0.2; bodyMoved(e); } return true;
      }
      bodyMoved(e); dragE = null; F.handsBusy = false;
    }
    if (!live && F.gunInteract(f)) return true;
    let best = null, bd = !live && F.nearCar(me.x, me.y, me.z) ? 1.1 : 1.9;          // (beside a car, only a body at your feet)
    for (const e of foes.list) { if (e.hide || e.riding || e.kind === 1 || e.alive !== !!live || Math.abs(e.x - me.x) > 2 || Math.abs(e.z - me.z) > 2 || Math.abs(e.y - me.y) > 1.5) continue; const d = Math.hypot(e.x - me.x, e.z - me.z); if (d < bd && (e.alive || (e.deadT >= 1 && !e.sunk))) { bd = d; best = e; } }
    if (!best) return false; const e = best, key = 'man' + e.idx + ':' + F.fill.gen;
    if (!e.alive) {
      if (!e._got && !e.cop) {
        F.prompt = 'Hold <b>F</b> to search the body';
        if (hold(key + 's', F.perks.me('light') ? 1.65 : 2.2, dt, held)) { e._got = 1; F.op(['xpq', 'body']); const a = AMMO[e.gunName] || AMMO.ak, it = [[a[0], a[1] + ((Math.random() * (a[2] - a[1])) | 0)]]; if (Math.random() < 0.14) it.push(['band', 1]); if (F.bodyMore) F.bodyMore(e, it); F.got(it, 'From the body: ' + F.itemsText(it) + '.', 3); }
        return true;
      }
      F.prompt = 'Hold <b>F</b> to drag the body'; if (hold(key + 'd', 0.5, dt, held)) { dragE = e; dragS = 0; } return true;
    }
    if (e.cop || e.elev || e.state === 'combat' || e.state === 'brawl') return false;
    // behind him, and he has not turned
    const bx = Math.sin(e.yaw), bz = -Math.cos(e.yaw), tx = (me.x - e.x) / (bd || 1), tz = (me.z - e.z) / (bd || 1); if (bx * tx + bz * tz > (F.perks.me('hands') ? 0.35 : -0.35)) return false;
    F.handsBusy = false; F.prompt = 'Hold <b>F</b> to take him down quietly';
    if (hold(key + 't', F.perks.me('hands') ? 0.35 : 0.7, dt, held)) foes.hit(e, 2000, false, me, e.y + 1.4, true);
    return true;
  };
  function bodyMoved(e) { if (auth()) { e.hid = F.foes.hiddenAt(e.x, e.z) ? 1 : 0; e.settled = true; if (F.foes.netNote) F.foes.netNote('s', e); } else N.send('fdg', [e.idx, Math.round(e.x * 100), Math.round(e.z * 100), F.fill.gen]); }
  N.on('fdg', (m, from) => {
    if (!N.isHost() || !F.foes || !m || m[3] !== F.fill.gen) return; const e = F.foes.list[m[0] | 0], p = F.byId(from); if (!e || e.alive || !p || Math.hypot(p.x - m[1] / 100, p.z - m[2] / 100) > 6) return;
    e.x = m[1] / 100; e.z = m[2] / 100; e.y = F.world.floorAt(e.x, e.z, p.y + 0.5); if (e.drop) e.drop.gone = true; bodyMoved(e);
  });

  // ---------------------------------------------------------------- the map
  // Who holds a named place: amber the smugglers, blue the garrison, grey a place standing empty.
  F.holdOf = function (p) { if (p._h === undefined) { p._h = -1; H().forEach((f, k) => { if (p._h < 0 && Math.hypot(f.x - p.x, f.z - p.z) < 45) p._h = k; }); } return p._h; };
  F.placeCol = function (p) { const k = F.holdOf(p); return k < 0 ? null : X.empty(k) ? '#8f8a76' : COL[X.side(k)]; };
  F.placeHeld = p => { const k = F.holdOf(p); return k < 0 ? '' : X.empty(k) ? ' It stands empty.' : X.side(k) ? ' The garrison holds it.' : ' Smugglers hold it.'; };
  F.placeText = function (p) { if (p.kind === 'v') { const v = VIL.indexOf(p.name); return v < 0 ? p.name : p.name + ' · ' + X.word(v); } const k = F.holdOf(p); return k >= 0 && X.empty(k) ? p.name + ' (empty)' : p.name; };
  F.facMap = function (g, MX, MZ, label) {
    for (const t of S().tips) label(MX(t.x), MZ(t.z), F.mapZoom > 1 ? t.t.toUpperCase() : 'TIP', '#a8c890');
    g.strokeStyle = '#d8d2bd'; g.lineWidth = 1.5;
    for (const t of traps()) if (X.rank(t.v) >= 1 || F.dev) { const x = MX(t.x), z = MZ(t.z); g.beginPath(); g.moveTo(x - 3, z - 3); g.lineTo(x + 3, z + 3); g.moveTo(x + 3, z - 3); g.lineTo(x - 3, z + 3); g.stroke(); }
    const L = [['#e0a050', 'smugglers'], ['#7fb0d8', 'garrison'], ['#8f8a76', 'empty'], ['#d8d2bd', 'x  a trap you know of']]; g.font = '11px Consolas, monospace'; g.textAlign = 'left';
    let x = 8; const y = g.canvas.height - 52; g.fillStyle = 'rgba(12,13,10,0.72)'; g.fillRect(8, y, 356, 18); for (const q of L) { g.fillStyle = q[0]; if (q[1][0] !== 'x') { g.fillRect(x + 6, y + 5, 8, 8); x += 14; } g.fillText(q[1], x + 6, y + 13); x += g.measureText(q[1]).width + 12; }
    g.textAlign = 'center';
  };

  // ---------------------------------------------------------------- every frame
  let sirenWas = false;
  F.facTick = function (dt) {
    if (!F.world || !F.foes || !F.live()) return;
    if (auth()) hostTick(dt);
    trapMe(dt); folkTalk(dt); X.gunTick();
    if (dragT > 0 && (dragT -= dt) <= 0) { F.ctl.load = F.carryKg(); }
    const so = X.sirenOn, A = G.Audio;
    if (so && F.clock < so.until && A && A.ok && A.loop) { const f = H()[so.k]; A.loop('fsiren', 'siren', f.x, F.world.heightAt(f.x, f.z) + 8, f.z, 0.9, 1, false); sirenWas = true; } else if (sirenWas) { sirenWas = false; X.sirenOn = null; }
  };
  X.reset = function () { snare = null; F.snared = ''; trapSaid = {}; sayAt = {}; inVil = -1; fillH = -1; X.sirenOn = null; X.reliefAt = null; };

  // ---------------------------------------------------------------- mounted guns: the truck's, and the ones at the bunkers
  // While you are on one, it is an extra weapon in your hands that you cannot put away; get down and it stays behind.
  let mnt = null; const GM = {};
  function nests() {
    if (X.guns && X.gunW === F.world) return X.guns; const w = F.world; X.gunW = w; X.guns = [];
    H().forEach((f, k) => { if (!f.mg) return; const s = w.sites.find(q => q.name === f.key); if (!s) return; const c = Math.cos(s.rot), n = Math.sin(s.rot), G0 = f.gun || [0, 4.5, 0, 1], x = s.x + G0[0] * c - G0[1] * n, z = s.z + G0[0] * n + G0[1] * c, dx = G0[2] * c - G0[3] * n, dz = G0[2] * n + G0[3] * c; X.guns.push({ k, x, z, y: w.heightAt(x, z), px: x - dx * 0.65, pz: z - dz * 0.65, yaw: Math.atan2(dx, -dz), ammo: 300 }); });
    return X.guns;
  }
  function mountOn(o) {
    const a = F.ars, q = G.loadEntry('medved'); if (!a || !q) return; const left = o.ammo === undefined ? 300 : o.ammo, mag = Math.min(q.def.mag, left);
    const s = { def: q.def, sup: false, kg: 0, mag, reserve: left - mag, semi: false, mnt: 1 }; mnt = { o, s, back: a.cur }; a.slots.push(s); a.cur = a.slots.length - 1; a.swT = 0; a.swTo = -1; a.reload = 0; a.ads = 0; a.select = () => { };
    if (o.def) o.hideTur = true;
  }
  function mountOff() {
    if (!mnt) return; const a = F.ars, i = a.slots.indexOf(mnt.s); mnt.o.ammo = mnt.s.mag + mnt.s.reserve; if (mnt.o.def) mnt.o.hideTur = false;
    if (i >= 0) a.slots.splice(i, 1); delete a.select; a.cur = Math.min(mnt.back, a.slots.length - 1); a.swT = 0; a.swTo = -1; a.reload = 0; a.ads = 0; mnt = null;
  }
  const wr = a => { a %= 6.283185307; return a > Math.PI ? a - 6.283185307 : a < -Math.PI ? a + 6.283185307 : a; };
  // Is the player held where they are? (At a bunker's gun, or in a trap.)
  F.pinned = function (c, dt) {
    const g = mnt && !mnt.o.def ? mnt.o : null; if (!g && !snare) return false;
    if (g) { c.x = g.px; c.z = g.pz; c.y = F.world.floorAt(g.px, g.pz, g.y + 0.4); c.eye = 1.5; c.stance = 0; c.yaw = g.yaw + clamp(wr(c.yaw - g.yaw), -1.05, 1.05); c.pitch = clamp(c.pitch, -0.3, 0.3); }
    else { c.x = snare.x; c.z = snare.z; }
    c.vx = c.vy = c.vz = 0; c.sprinting = false; c.kick *= 1 - Math.min(1, dt * 5); c.stamina = Math.min(100, c.stamina + 12 * dt); return true;
  };
  F.pinPrompt = function (f) {
    if (snare || mnt) F.handsBusy = false;
    if (snare) { F.prompt = F.snared; F.progress = 1 - snare.t / 5; return true; }
    if (mnt && !mnt.o.def) { F.prompt = '<b>F</b> leave the gun'; if (f) mountOff(); return true; }
    return false;
  };
  function gunTick() {
    const me = F.me, V = me.veh >= 0 ? F.veh.list[me.veh] : null, on = V && F.gunSeat(V, me.seat);
    if (on && !mnt) mountOn(V); else if (mnt && (me.downed || me.out || (mnt.o.def && (!on || V !== mnt.o)))) mountOff();
    for (const T of X.tv) {
      if (!T || T.def.id !== 'pickup') continue;
      if (T.occ[2] >= 0) { const e = F.byId(T.occ[2]); if (e) T.tur = e.local ? F.ctl.yaw : e.yaw; } else if (T.occ[0] >= 0) T.tur = T.yaw;
      // on a guest's machine the crew are known by who was put there
      if (!auth()) { const C = X.crew[T.truck] || []; T.crew.length = 0; if (T.occ[0] === -2 && C[0] && C[0].alive) T.crew.push(C[0]); if (T.occ[0] === -2 && C[1]) T.tur = C[1].alive ? C[1].yaw : T.yaw; }
    }
  }
  F.gunInteract = function (f) {
    const me = F.me;
    for (const g of nests()) {
      if (Math.abs(g.px - me.x) > 1.5 || Math.abs(g.pz - me.z) > 1.5 || Math.abs(g.y - me.y) > 1.3 || F.squad.some(e => e.here && !e.local && Math.hypot(e.x - g.px, e.z - g.pz) < 0.7)) continue;
      const M = X.men[g.k]; if (M && M[0] && M[0].alive) continue;
      if (!(g.ammo > 0)) { F.prompt = 'The gun is out of ammunition.'; return true; }
      F.prompt = '<b>F</b> man the machine gun   (' + g.ammo + ' rounds)'; if (f) mountOn(g); return true;
    }
    return false;
  };
  function writeGuns(mb, cam) {
    if (!GM.leg) {
      const mk = fn => { const m = new G.Parts(); fn(m); return m; }, DK = [44, 46, 42], MT = [66, 70, 60];
      GM.leg = mk(m => { m.box(0, 0.52, 0, 0.03, 0.52, 0.03, DK); m.box(0, 0.03, 0.3, 0.03, 0.03, 0.32, DK); m.box(0.2, 0.03, -0.18, 0.22, 0.03, 0.03, DK); m.box(-0.2, 0.03, -0.18, 0.22, 0.03, 0.03, DK); m.box(0.28, 0.16, 0.22, 0.12, 0.13, 0.2, MT); });
      GM.gun = mk(m => { m.box(0, 1.12, 0, 0.05, 0.07, 0.28, DK); m.box(0, 1.13, 0.55, 0.018, 0.018, 0.34, DK); m.box(0, 1.14, 0.86, 0.028, 0.028, 0.05, DK); m.box(0.1, 1.08, 0.02, 0.07, 0.09, 0.11, MT); m.box(0, 1.1, -0.36, 0.028, 0.05, 0.1, [74, 60, 44]); m.box(0, 1.24, 0.1, 0.01, 0.04, 0.01, DK); });
    }
    for (const g of nests()) {
      if (Math.abs(g.x - cam.x) > 160 || Math.abs(g.z - cam.z) > 160) continue;
      const s = Math.sin(g.yaw), c = Math.cos(g.yaw), M = X.men[g.k]; Rv[0] = c; Rv[2] = s; Fv[0] = s; Fv[2] = -c; GM.leg.emit(mb, g.x, g.y, g.z, Rv, Uv, Fv);
      if (!(M && M[0] && M[0].alive) && !(mnt && mnt.o === g)) GM.gun.emit(mb, g.x, g.y, g.z, Rv, Uv, Fv);
    }
  }
  X.writeGuns = writeGuns; X.gunTick = gunTick; X.nests = nests;

})(window.G);
