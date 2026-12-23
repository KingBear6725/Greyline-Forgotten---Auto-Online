'use strict';
// Greyline, Forgotten - stage 5: XP and perks. Everything the squad does fills a bar that belongs to your character
// (so it goes with you into anyone's game); a full bar is a perk point. Three branches of eight, with forks: about
// fourteen points are all a character ever gets, so friends end up different. Perks are small on purpose.
// The host says what is worth what; everyone in the squad gets it, whoever did it a little more.
(function (G) {
  const N = G.Net, F = G.F, { clamp, sm } = G, $ = id => document.getElementById(id), auth = () => F.auth();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const toast = (t, s) => { if (F.hud) F.hud.toast(t, s); }, line = t => { if (F.hud) F.hud.line(null, t); };
  const K = F.perks = {};
  const MAX = K.MAX = 14, OTHERS = 0.75;

  // The tree. Each branch: 0 first, then 1 or 2, then 3, then 4 or 5, then 6, then the last, 7.
  const ROWS = [[0], [1, 2], [3], [4, 5], [6], [7]];
  K.B = [
    { n: 'FIGHTER', w: 'Fighter', p: [['grip', 'Firm grip', '10% less recoil.'], ['quick', 'Quick hands', 'Reload 15% faster.'], ['runner', 'Runner', 'Sprint 20% longer before you tire.'], ['swap', 'Fast swap', 'Change guns 25% faster.'], ['pin', 'Pin down', 'Men your shots just miss keep their heads down longer.'], ['hold', 'Hold fast', '25% longer before you bleed out.'], ['skin', 'Thick skin', 'Bullets hurt 10% less.'], ['wind', 'Second wind', 'Once per outing, a hit that would put you down leaves you standing with 25 health, and nothing hurts you for two seconds. Rest at a safehouse to have it again.']] },
    { n: 'GHOST', w: 'Ghost', p: [['soft', 'Soft step', 'Your feet are heard from 15% less far away.'], ['light', 'Light fingers', 'Search crates and bodies 25% faster.'], ['low', 'Low profile', 'Spotted 10% slower when you crouch or lie down.'], ['trap', 'Trap sense', 'Snares and pits are marked for you within 25 meters.'], ['steady', 'Steady breath', 'Aimed shots land 25% closer together.'], ['keen', 'Keen eye', 'Hold your sights on a man for a moment and the whole squad sees him marked for ten seconds.'], ['fade', 'Fade', 'Men who lost you stop searching 20% sooner.'], ['hands', 'Silent hands', 'Take men down from the side as well as from behind, in half the time, and drag bodies at your normal speed.']] },
    { n: 'SUPPORT', w: 'Support', p: [['dress', 'Field dressing', 'Your bandages heal 15% more.'], ['lift', 'Quick lift', 'Help friends up 20% faster.'], ['mule', 'Pack mule', 'Two more slots in your pack.'], ['grease', 'Grease monkey', 'Mend 25% faster, and burn 10% less fuel when you drive.'], ['scrounge', 'Scrounger', '15% more ammunition and scrap when you search.'], ['haggle', 'Haggler', 'Village traders ask 10% less of you.'], ['tinker', 'Tinkerer', 'One time in six, what you make at the workbench uses nothing up.'], ['surgeon', 'Field surgeon', 'Look at a downed friend up to nine meters away and hold F: two bandages get them up at once, with 50 health.']] }
  ];
  const IDS = [], BIT = {}; K.B.forEach(b => b.p.forEach(p => { BIT[p[0]] = IDS.length; IDS.push(p[0]); }));
  const NAME = {}; K.B.forEach(b => b.p.forEach(p => { NAME[p[0]] = p[1]; }));

  // ---- XP. What each point takes: the first few come in an evening, the later ones an hour or more each.
  const COST = [130, 180, 250, 340, 440, 560, 690, 830, 980, 1130, 1280, 1430, 1580, 1730], SUM = [0]; for (const c of COST) SUM.push(SUM[SUM.length - 1] + c);
  K.FULL = SUM[MAX];
  K.level = xp => { let n = 0; while (n < MAX && xp >= SUM[n + 1]) n++; return n; };
  K.spent = () => Object.keys(F.chr.pk).length;
  K.points = () => K.level(F.chr.xp) - K.spent();
  K.toNext = () => { const n = K.level(F.chr.xp); return n >= MAX ? null : [Math.floor(F.chr.xp - SUM[n]), COST[n]]; };

  // ---- what a character has (called from chrFix: anything that does not add up is put right)
  K.fix = function (c, o) {
    o.xp = clamp(Math.floor(+c.xp || 0), 0, SUM[MAX]); o.rs = clamp(c.rs | 0, 0, 99); o.pk = {};
    const left = K.level(o.xp), src = c.pk && typeof c.pk === 'object' ? c.pk : {}; let n = 0;
    for (const r of ROWS) for (const b of K.B) for (const i of r) { const id = b.p[i][0]; if (src[id] && n < left && open(o.pk, b, i)) { o.pk[id] = 1; n++; } }
  };
  function open(pk, b, i) { const r = ROWS.findIndex(q => q.indexOf(i) >= 0); return r === 0 || ROWS[r - 1].some(q => pk[b.p[q][0]]); }
  F.chr = F.chrFix(F.chr);                                          // (read before this file was: now its perks are in)
  const maskOf = pk => { let m = 0; for (const id in pk) if (BIT[id] !== undefined) m |= 1 << BIT[id]; return m; };
  BIT.heavy = IDS.length;                                            // (0.23) not a perk: heavy armor, told to the host along with them, since it is heard from further off
  // Does this player have a perk? (me: your own. Anyone else: as their machine last said.)
  K.me = id => !!(F.chr.pk && F.chr.pk[id]);
  K.has = (e, id) => !!e && (e.local && id !== 'heavy' ? K.me(id) : !!((e.pk | 0) & (1 << BIT[id])));

  // The pack is as big as the person's back: two more slots with Pack mule, and two for each level of backpack (0.23).
  Object.defineProperty(F, 'PACK', { get: () => (K.me('mule') ? 14 : 12) + 2 * F.chr.gear.bp }); F.PACKMAX = 20;
  function packFit() { const R = F.rec; if (!R) return; const n = F.PACK, over = R.pack.slice(n).filter(Boolean); R.pack.length = Math.min(R.pack.length, n); while (R.pack.length < n) R.pack.push(null); if (over.length) F.got(over, ''); F.recChanged(); }
  K.packFit = packFit;

  // ---- taking perks, and giving them all back
  // What your perks do to your own hands and legs. Called when the guns are made and when perks change.
  K.apply = function () {
    const a = F.ars, c = F.ctl, me = F.me;
    if (a) { a.recK = K.me('grip') ? 0.9 : 1; a.relK = K.me('quick') ? 0.85 : 1; a.swK = K.me('swap') ? 1 / 0.75 : 1; a.supD = K.me('pin') ? 2.8 : 1.6; a.aimK = K.me('steady') ? 0.75 : 1; }
    if (c) c.staK = K.me('runner') ? 1 / 1.2 : 1;
    if (me) me.pk = maskOf(F.chr.pk) | (F.chr.gear.ar === 3 ? 1 << BIT.heavy : 0);
  };
  function changed() { F.saveChr(); K.apply(); packFit(); sayT = 0; if (F.ui) F.ui.refresh(); }
  K.take = function (id) {
    for (const b of K.B) b.p.forEach((p, i) => { if (p[0] === id && !F.chr.pk[id] && K.points() > 0 && open(F.chr.pk, b, i)) { F.chr.pk[id] = 1; changed(); toast(p[1] + '. ' + p[2], 4); if (G.Audio.ok) G.Audio.ui(); } });
  };
  // The price of starting over: valuables out of the squad's stash, a little more each time.
  const VAL = () => Object.keys(F.ITEMS).filter(k => F.ITEMS[k].val).sort((a, b) => F.ITEMS[a].w - F.ITEMS[b].w);
  K.price = () => Math.round(120 * (1 + 0.25 * F.chr.rs));
  // Which valuables that comes to: as near the price as they go. null = the stash does not hold enough.
  K.payWith = function (price) {
    const A = F.isl.stash, L = [], out = {}; for (const id of VAL()) for (let i = F.slotsCount(A, id); i > 0; i--) L.push(id);
    let sum = 0; while (sum < price && L.length) { let k = L.findIndex(id => F.ITEMS[id].w >= price - sum); if (k < 0) k = L.length - 1; const id = L.splice(k, 1)[0]; out[id] = (out[id] | 0) + 1; sum += F.ITEMS[id].w; }
    return sum >= price ? Object.keys(out).map(id => [id, out[id]]) : null;
  };
  const opMore0 = F.opMore;
  F.opMore = function (m, from, who) {
    if (m[0] === 'prs') {                                           // a player's perks given back
      const P = K.payWith(clamp(m[1] | 0, 120, 4000)); if (!P) { F.give(from, [], 'The stash does not hold enough valuables for that.'); return false; }
      for (const q of P) F.slotsTake(F.isl.stash, q[0], q[1]); if (from === N.me) back(F.itemsText(P)); else N.sendTo(from, 'prk', F.itemsText(P)); return true;
    }
    if (m[0] === 'xpq') { const q = ASK[m[1]]; if (q) K.give(q[0], q[1], from); return false; }          // something only a player's own machine knows of
    return opMore0 ? opMore0(m, from, who) : false;
  };
  function back(paid) { const n = K.spent(); F.chr.pk = {}; F.chr.rs++; changed(); toast('You have your ' + n + (n === 1 ? ' point' : ' points') + ' back. It cost the stash ' + paid + '.', 6); }
  N.on('prk', t => { if (N.mode === 'guest' && F.live()) back(String(t)); });

  // ================================================================ who gets what
  const ASK = { crate: [5, 'Searched'], stock: [25, 'Stockpile searched'], gun: [45, 'A new gun'], deal: [6, 'A fair deal'], body: [2, 'Searched'] };
  // Host: something worth XP has been done, by the player with this id (-1 = all of them). x, z = where: the dangerous
  // middle of the island is worth up to a quarter more than the coast.
  K.give = function (n, text, who, x, z) {
    if (!auth() || !F.world || !F.live()) return; const m = F.world.spots.mid;
    let k = [0.85, 1, 1.15][F.cfg.diff] || 1; if (x !== undefined && m) k *= 1 + 0.25 * sm(1500, 500, Math.hypot(x - m.x, z - m.z));
    const row = [Math.round(n * k * 100) / 100, text, who === undefined ? -1 : who]; got(row); if (N.peers.size) N.send('xpa', row);
  };
  N.on('xpa', m => { if (N.mode === 'guest' && F.synced() && Array.isArray(m)) got(m); });
  let frac = 0, saveT = 0, shown = [], shT = 0, sayT = 0;
  function got(m) {
    if (F.dev || !F.me) return; const C = F.chr; let n = clamp(+m[0] || 0, 0, 900) * (m[2] === -1 || m[2] === N.me ? 1 : OTHERS) + frac; frac = n - Math.floor(n); n = Math.floor(n);
    if (C.xp >= SUM[MAX] || n < 1) return; const l0 = K.level(C.xp); C.xp = Math.min(SUM[MAX], C.xp + n); saveT = saveT || 3;
    const t = String(m[1]).slice(0, 40), o = shown.find(q => q.t === t); if (o) { o.n += n; o.k++; } else { shown.push({ t, n, k: 1 }); if (shown.length > 3) shown.shift(); } shT = 4;
    const l1 = K.level(C.xp); if (l1 > l0) { F.saveChr(); toast(l1 >= MAX ? 'Your last perk point. Tab, then PERKS, to choose.' : 'A perk point. Tab, then PERKS, to choose.', 6); line('You have ' + (K.points() === 1 ? 'a perk point' : K.points() + ' perk points') + ' to use: Tab, then PERKS.'); if (G.Audio.ok) G.Audio.ui(); }
    paint(); if (F.ui && F.ui.refresh && F.uiOpen && F.ui.tab === 'perks') F.ui.refresh();
  }
  function paint() {
    const el = $('xp'); if (!el) return; const q = K.toNext();
    el.innerHTML = shown.map(o => '<div><b>+' + o.n + '</b> ' + esc(o.t) + (o.k > 1 ? ' x' + o.k : '') + '</div>').join('') + '<div class="xpb"><i style="width:' + (q ? Math.round(q[0] / q[1] * 100) : 100) + '%"></i></div>';
  }

  // ---- men put down. (p = the player who did it; the host's own list of men only)
  K.killed = function (e, p, silent) { if (p && p.id !== undefined && F.byId(p.id)) K.give(silent ? 16 : 9, silent ? 'Quiet takedown' : 'Man down', p.id, e.x, e.z); };
  // A place cleared: more if nobody there ever knew who it was.
  K.cleared = function (f, men) { const q = !men.some(e => e.alerted); K.give((q ? 70 : 40) + Math.min(50, men.length * 4), q ? 'Cleared without a sound' : 'Place cleared', -1, f.x, f.z); };
  K.found = (p, id) => K.give(22, p.name, id, p.x, p.z);

  // ================================================================ Second wind, and being hurt
  K.used = false; let windT = 0;
  const hurt0 = F.hurt;
  F.hurt = function (dmg, x, z, cause, b) {
    const me = F.me; if (!me || windT > 0) return;
    if (K.me('skin') && cause !== 'trap' && cause !== 'fall' && cause !== 'cold') dmg *= 0.9;
    if (K.me('wind') && !K.used && !me.downed && !me.out && F.state === 'play' && !F.dev) { const d = dmg * (b && b.ff !== undefined ? b.ff : 1); if (d > 0 && me.hp - d <= 0) { K.used = true; windT = 2; me.hp = 25; if (F.hud) F.hud.hit(x, z); toast('Second wind! Get to cover.', 3); line('Second wind kept you on your feet. Rest at a safehouse to have it again.'); if (G.Audio.ok) G.Audio.hurt(); return; } }
    hurt0(dmg, x, z, cause, b);
  };
  const down0 = F.goDown; F.goDown = function (by) { down0(by); if (K.me('hold')) F.me.bleed = F.BLEED * 1.25; };
  const rest0 = F.rested; F.rested = function (w) { K.used = false; rest0(w); };

  // ================================================================ Field surgeon: two bandages, thrown
  const THROW = 9, flying = []; let thT = 0, thE = null;
  const bands = () => F.bandages + F.packCount('band');
  // Called while nothing nearer wants F. True = there is a downed friend to throw to.
  K.surgeon = function (dt, held) {
    const me = F.me; if (!K.me('surgeon') || me.veh >= 0) { thT = 0; return false; }
    let best = null, bc = 0.93; const cp = Math.cos(me.pitch), fx = Math.sin(me.yaw) * cp, fy = Math.sin(me.pitch), fz = -Math.cos(me.yaw) * cp;
    for (const e of F.squad) { if (!e.here || e.local || !e.downed) continue; const dx = e.x - me.x, dy = e.y + 0.3 - me.y - me.eye, dz = e.z - me.z, d = Math.hypot(dx, dy, dz); if (d > THROW + 1 || d < 0.1) continue; const c = (dx * fx + dy * fy + dz * fz) / d; if (c > bc && F.world.los(me.x, me.y + me.eye, me.z, e.x, e.y + 0.5, e.z)) { bc = c; best = e; } }
    if (!best) { thT = 0; return false; } if (thE !== best) { thE = best; thT = 0; }
    if (bands() < 2) { F.prompt = 'Two bandages would get ' + esc(best.name) + ' up from here. You have ' + (bands() ? 'one.' : 'none.'); return true; }
    F.prompt = 'Hold <b>F</b> to throw ' + esc(best.name) + ' two bandages'; if (!held) { thT = 0; return true; } if (thT < 0) return true;
    thT += dt; F.progress = Math.min(1, thT / 0.8); F.handsBusy = true;
    if (thT >= 0.8) {
      thT = -1; let n = 2; while (n > 0 && F.bandages > 0) { F.bandages--; n--; } if (n) F.packTake('band', n);
      const r = [me.x, me.y + me.eye - 0.2, me.z, best.x, best.y + 0.2, best.z].map(v => Math.round(v * 100)); fly(r); if (N.peers.size) N.send('pth', r); F.revive(best, 2); F.handsBusy = false; toast('You got ' + best.name + ' back up.', 3);
    }
    return true;
  };
  function fly(r) { flying.push({ a: r.map(v => v / 100), t: 0 }); if (flying.length > 8) flying.shift(); }
  N.on('pth', (r, from) => { if (!Array.isArray(r) || r.length !== 6 || !F.live()) return; if (N.isHost()) N.sendBut(from, 'pth', r); fly(r); });
  let roll = null;
  K.write = function (mb) {
    if (!flying.length) return; if (!roll) { roll = new G.Parts(); roll.box(0, 0, 0, 0.09, 0.05, 0.06, [226, 222, 208]); roll.box(0, 0.001, 0, 0.02, 0.052, 0.062, [180, 50, 40]); }
    for (const f of flying) { const k = clamp(f.t / 0.55, 0, 1), a = f.a, s = Math.sin(f.t * 12), c = Math.cos(f.t * 12); roll.emit(mb, a[0] + (a[3] - a[0]) * k, a[1] + (a[4] - a[1]) * k + Math.sin(k * 3.1416) * 1.1, a[2] + (a[5] - a[2]) * k, [c, 0, s], [0, 1, 0], [s, 0, -c]); }
  };

  // ================================================================ Keen eye: men marked for the squad
  const marks = {}; let gaze = 0, gazeE = null, lookT = 0;
  // (secs: how long it stays; marked through binoculars it lasts longer and shows through cover)
  function mark(i, by, secs) { const e = F.foes && F.foes.list[i]; if (!e || !e.alive) return; if (!marks[i]) marks[i] = { t: 0, see: false }; marks[i].t = Math.max(marks[i].t, F.clock + (secs || 10)); if (secs > 10) marks[i].all = true; void by; }
  N.on('pmk', (m, from) => { if (!F.live() || !m || m[1] !== F.fill.gen) return; if (N.isHost()) N.sendBut(from, 'pmk', m); mark(m[0] | 0, from, m[2] | 0); });
  K.markFoe = function (e, secs) { mark(e.idx, N.me, secs); if (N.peers.size) N.send('pmk', [e.idx, F.fill.gen, secs]); };
  K.marked = e => !!marks[e.idx];
  function keen(dt) {
    const me = F.me, a = F.ars, foes = F.foes; if (!foes) return;
    if ((lookT -= dt) <= 0) {
      lookT = 0.15; let best = null;
      if (K.me('keen') && a && a.ads > 0.8 && !me.downed && !me.out) {
        const cp = Math.cos(me.pitch), fx = Math.sin(me.yaw) * cp, fy = Math.sin(me.pitch), fz = -Math.cos(me.yaw) * cp, ex = me.x, ey = me.y + me.eye, ez = me.z; let bo = 1e9;
        for (const e of foes.list) { if (!e.alive || e.hide || e.kind === 1) continue; const dx = e.x - ex, dy = e.y + 1.1 - ey, dz = e.z - ez, al = dx * fx + dy * fy + dz * fz; if (al < 3 || al > 450) continue; const off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - al * al)); if (off < 0.8 + al * 0.012 && off / al < bo) { bo = off / al; best = e; } }
        if (best && !F.world.los(ex, ey, ez, best.x, best.y + 1.4, best.z)) best = null;
      }
      if (best !== gazeE) { gazeE = best; gaze = 0; } else if (best && (gaze += 0.15) >= 0.6) { gaze = -2; mark(best.idx, N.me); if (N.peers.size) N.send('pmk', [best.idx, F.fill.gen]); if (G.Audio.ok) G.Audio.ui(); }
      for (const i in marks) { const q = marks[i], e = foes.list[i]; if (!e || !e.alive || q.t < F.clock) { delete marks[i]; continue; } q.see = F.world.los(me.x, me.y + me.eye, me.z, e.x, e.y + 1.5, e.z); }
    }
  }
  // Over the picture: the marks, and the traps you have an eye for. (tag = the screen's own way of writing in the world)
  K.tags = function (tag) {
    for (const i in marks) { const e = F.foes && F.foes.list[i]; if (e && e.alive && (marks[i].see || marks[i].all)) tag('mark', '▼', e.x, e.y + (e.lieK > 0.5 ? 0.9 : 2.1), e.z); }
    if (K.me('trap') && F.me.veh < 0) for (const t of F.fac.trapsNear(F.me.x, F.me.z, 25)) tag('trap', '× ' + t.kind, t.x, t.y + 0.5, t.z);
  };

  // ================================================================ every frame
  K.tick = function (dt) {
    if (!F.me || !F.live()) return;
    if (windT > 0) windT -= dt; if (saveT > 0 && (saveT -= dt) <= 0) { saveT = 0; F.saveChr(); }
    if (shT > 0) { shT -= dt; const el = $('xp'); if (el) el.style.opacity = shT <= 0 ? 0 : Math.min(1, shT * 1.5).toFixed(2); if (shT <= 0) shown = []; }
    for (let i = flying.length - 1; i >= 0; i--) if ((flying[i].t += dt) > 0.6) flying.splice(i, 1);
    keen(dt);
    // who has which perks: the host needs to know for what its men see and hear, and everyone likes to
    if ((sayT -= dt) <= 0 && N.peers.size) { sayT = 4; if (N.mode === 'guest') N.send('pkm', F.me.pk | 0); else N.send('pks', F.squad.map(e => [e.id, e.pk | 0])); }
  };
  N.on('pkm', (m, from) => { const e = F.byId(from); if (N.isHost() && e) e.pk = m | 0; });
  N.on('pks', L => { if (N.mode === 'guest' && Array.isArray(L)) for (const r of L) { const e = F.byId(r[0]); if (e && !e.local) e.pk = r[1] | 0; } });
  K.reset = function () { K.used = false; windT = 0; shown = []; for (const i in marks) delete marks[i]; flying.length = 0; frac = 0; };

  // ================================================================ the PERKS tab
  let sel = '', sure = 0;
  K.html = function () {
    const C = F.chr, n = K.points(), q = K.toNext(), at = F.inSafehouse(F.me.x, F.me.z); let h = '<div class="pkh"><span>' + (n ? '<b>' + n + (n === 1 ? ' POINT' : ' POINTS') + ' TO USE</b>' : 'NO POINTS TO USE') + '</span><div class="xpb"><i style="width:' + (q ? Math.round(q[0] / q[1] * 100) : 100) + '%"></i></div><span>' + (q ? q[0] + ' / ' + q[1] + ' XP' : 'ALL ' + MAX + ' POINTS EARNED') + '</span></div><div class="pkt">';
    for (const b of K.B) {
      h += '<div class="pkb"><h2>' + b.n + '</h2>';
      for (const r of ROWS) h += '<div class="pkr">' + r.map(i => { const p = b.p[i], own = !!C.pk[p[0]], can = !own && open(C.pk, b, i); return '<button data-a="p-sel" data-v="' + p[0] + '" class="' + (own ? 'own' : can && n ? 'can' : can ? '' : 'no') + (sel === p[0] ? ' on' : '') + (i === 7 ? ' last' : '') + '">' + esc(p[1]) + '</button>'; }).join('') + '</div>';
      h += '</div>';
    }
    h += '</div>';
    let p = null, br = null, ix = 0; for (const b of K.B) b.p.forEach((x, i) => { if (x[0] === sel) { p = x; br = b; ix = i; } });
    if (p) { const own = C.pk[p[0]], can = open(C.pk, br, ix); h += '<div class="job pkd"><div class="jt"><b>' + esc(p[1]) + '</b><i>' + br.w + '</i></div><p>' + esc(p[2]) + '</p>' + (own ? '<small>You have this one.</small>' : !can ? '<small>First take ' + ROWS[ROWS.findIndex(r => r.indexOf(ix) >= 0) - 1].map(i => br.p[i][1]).join(' or ') + '.</small>' : n ? '<div class="jb"><button class="go" data-a="p-take" data-v="' + p[0] + '">TAKE IT</button></div>' : '<small>You need a point for it.</small>') + '</div>'; }
    else h += '<div class="note pkd">Click a perk to read it. At a fork, either side lets you go on. A character earns ' + MAX + ' points in all, so you cannot have everything. Jobs and papers give the most XP; fighting, sneaking, helping, finding places, searching, trading and making things all add to it.</div>';
    const spent = K.spent(), pr = K.price(), pay = spent && at ? K.payWith(pr) : null;
    h += '<div class="row pkx"><span>' + (!spent ? 'No perks taken yet.' : !at ? 'At a safehouse you can have all ' + spent + ' points back, for valuables worth ' + pr + '.' : pay ? 'All ' + spent + ' points back, for ' + esc(F.itemsText(pay)) + ' from the stash.' : 'All ' + spent + ' points back would take valuables worth ' + pr + ' from the stash. It does not hold enough.') + '</span>' + (pay ? '<button data-a="p-back">' + (sure ? 'SURE? CLICK AGAIN' : 'TAKE THEM BACK') + '</button>' : '') + '</div>';
    const fr = F.others(); if (fr.length) h += '<h2>THE SQUAD</h2>' + fr.map(e => { const m = e.pk | 0, c = K.B.map(b => b.p.reduce((a, x) => a + ((m >> BIT[x[0]]) & 1), 0)), t = c[0] + c[1] + c[2], k = c.indexOf(Math.max(...c)), last = K.B.map(b => b.p[7]).filter(x => (m >> BIT[x[0]]) & 1).map(x => x[1]); return '<div class="trow"><span>' + esc(e.name) + '</span><small>' + (t ? t + (t === 1 ? ' perk' : ' perks') + ', mostly ' + K.B[k].w + (last.length ? ', ' + last.join(' and ') : '') : 'no perks yet') + '</small></div>'; }).join('');
    return h;
  };
  K.act = function (a, v) {
    if (!/^p-/.test(a)) return false; if (a !== 'p-back') sure = 0;
    if (a === 'p-sel') sel = sel === v ? '' : v; else if (a === 'p-take') K.take(v);
    else if (a === 'p-back') { if (!sure) sure = 1; else { sure = 0; if (F.inSafehouse(F.me.x, F.me.z) && K.spent()) F.op(['prs', K.price()]); } }
    return true;
  };
  K.name = id => NAME[id];
})(window.G);
