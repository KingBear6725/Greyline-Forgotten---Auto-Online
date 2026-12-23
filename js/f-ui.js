'use strict';
// Greyline, Forgotten - the screens for your supplies: the pack (Tab), the stash and the armory (at a safehouse stash
// box; the armory's gun picker is in f-kits.js) and trading (at a village stall). The game goes on behind them; you stand still while one is open.
(function (G) {
  const F = G.F, IT = F.ITEMS, W = G.WEAPON_BY_ID, $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const U = F.ui = { name: '', arg: 0, sel: -1, psel: '', tab: 'stash', ask: {}, offer: {}, msg: '', rearm: false };
  F.uiOpen = false;
  // tab: which page of it to open at ('stash', 'arm', 'jobs', 'up', 'wb', 'gr', 'jt', 'ev'; at a stall 'trade' or 'work')
  U.open = function (name, arg, tab) {
    if (F.state !== 'play' || !F.rec || F.me.downed || F.me.out) return;
    U.name = name; U.arg = arg | 0; U.sel = -1; U.psel = ''; U.ask = {}; U.offer = {}; U.msg = ''; U.tab = tab || (name === 'trade' ? 'trade' : name === 'pack' ? 'pack' : 'stash'); F.uiOpen = true;
    F.hud.toggleMap(false); F.hud.toggleCalls(false); F.hud.toggleRest(false); if (name === 'stash') F.pouchIn();
    $('ui').style.display = 'flex'; render();     // the mouse stays captured: f-cursor.js draws the arrow
  };
  U.close = function () {
    if (!F.uiOpen) return; F.uiOpen = false; $('ui').style.display = 'none';
    if (U.rearm) { U.rearm = false; F.rearm(); }
    if (F.relock) F.relock();
  };
  U.toggle = name => (F.uiOpen ? U.close() : U.open(name));
  U.refresh = () => { if (F.uiOpen) render(); };
  // closed for you when you can no longer be using it
  U.tick = function () {
    if (!F.uiOpen) return; const me = F.me;
    if (me.downed || me.out || F.state !== 'play') { U.close(); return; }
    if (U.name === 'cargo') { const V = F.veh.list[U.arg]; if (!V || V.burnt || Math.hypot(V.x - me.x, V.z - me.z) > 7.5) { U.close(); return; } }
    if (U.name === 'jetty') { const d = F.base.docks().find(d => d.i === U.arg); if (!d || Math.hypot(d.x - me.x, d.z - me.z) > 6) { U.close(); return; } }
    if (U.name === 'trade' && F.traderState(U.arg) && !(U.tab === 'work' && F.jobs.forTrader(U.arg).length)) { U.close(); F.hud.toast(F.TRADERS[U.arg].name + ' has stopped dealing.', 3); }
  };

  // ---- the pieces
  const slot = (s, act, i, on) => '<div class="slot' + (s ? '' : ' empty') + (on ? ' on' : '') + '" data-a="' + act + '" data-v="' + i + '">' + (s ? '<b>' + esc(IT[s[0]].n) + '</b><i>' + (s[1] > 1 || IT[s[0]].st > 5 ? 'x' + s[1] : '') + '</i>' : '') + '</div>';
  const grid = (A, n, act, sel) => { let h = '<div class="slots">'; for (let i = 0; i < n; i++) h += slot(A[i], act, i, i === sel); return h + '</div>'; };
  // (0.23) the pouch of materials: as many as there are kinds, and no slots to run out of
  const pouch = (act, note) => { const L = F.pouchList(); return '<h2>MATERIALS POUCH</h2>' + (L.length ? '<div class="slots">' + L.map(s => slot(s, act, s[0], s[0] === U.psel)).join('') + '</div>' : '') + '<div class="note">' + (L.length ? note : 'Empty. Scrap, parts and other materials go in here, and take no room in your pack.') + '</div>'; };
  const inHand = () => { const R = F.rec; return U.psel ? (R.pouch[U.psel] > 0 ? [U.psel, R.pouch[U.psel]] : null) : U.sel >= 0 ? R.pack[U.sel] : null; };
  const nearFriends = () => F.squad.filter(e => e.here && !e.local && !e.out && Math.hypot(e.x - F.me.x, e.z - F.me.z) < 8);
  function head(title, sub) { return '<div class="uihead"><span>' + title + '</span><small>' + (sub || '') + '</small><button data-a="close">CLOSE</button></div>'; }

  function pack() {
    const R = F.rec, s = inHand(), ars = F.ars, C = F.chr;
    const np = F.perks.points(); let h = head(U.tab === 'perks' ? 'PERKS' : 'YOUR PACK', 'Tab or Esc closes. The game goes on around you.') + '<div class="tabs"><button data-a="tab" data-v="pack" class="' + (U.tab === 'perks' ? '' : 'on') + '">PACK</button><button data-a="tab" data-v="perks" class="' + (U.tab === 'perks' ? 'on' : '') + '">PERKS' + (np > 0 ? '  (' + np + ')' : '') + '</button></div>';
    if (U.tab === 'perks') return h + F.perks.html();
    h += '<div class="cols"><div>' + grid(R.pack, F.PACK, 'sel', U.sel);
    if (s) {
      const it = IT[s[0]];
      h += '<div class="note"><span style="color:var(--ink)">' + esc(F.itemText(s[0], s[1])) + '</span><br>' + esc(it.d) + '</div><div class="row">';
      if (it.use) h += '<button data-a="use">USE</button>'; if (it.tool) h += '<button data-a="use">SET IT OUT</button>';
      h += '<button data-a="drop" data-v="1">DROP</button>' + (s[1] > 1 ? '<button data-a="drop" data-v="2">DROP HALF</button>' : '');
      for (const e of nearFriends()) h += '<button data-a="give" data-v="' + e.id + '">GIVE TO ' + esc(e.name.toUpperCase()) + '</button>';
      h += '</div>';
    } else h += '<div class="note">Click a slot to use, drop or give what is in it. A friend has to be within a few steps to be given something.</div>';
    h += pouch('psel', 'It empties into the stash when you open a safehouse box. If you bleed out it falls with your pack.');
    const c = F.jobs.mine(); if (c) h += '<h2>IN YOUR HANDS</h2><div class="row"><span style="flex:1">' + esc(c.n) + (c.hv ? '  (heavy)' : '') + '</span><button data-a="j-put">PUT IT DOWN</button></div>';
    h += '<h2>JOBS GOING  (' + F.isl.jb.on.length + ' of ' + F.jobs.MAX + ')</h2>' + (F.jobs.list() || '<div class="note">None. There is a job board in every safehouse the squad has found, and the villages have work of their own.</div>');
    h += '</div><div><h2>ON YOU</h2><div class="note">';
    for (const q of ars.slots) h += esc(q.def.name) + '   <span style="color:var(--ink)">' + q.mag + ' / ' + q.reserve + '</span>   ' + IT[F.ammoKind(q.def)].n.toLowerCase() + '<br>';
    h += 'Bandages on your belt   <span style="color:var(--ink)">' + F.bandages + ' / ' + F.beltMax() + '</span>' + (F.nadeMax() ? '<br>Grenades on your belt   <span style="color:var(--ink)">' + F.nades + ' / ' + F.nadeMax() + '</span>' : '') + (F.armorLeft() > 0 ? '<br>' + (C.arc > 0 ? ['', 'Light', 'Medium', 'Heavy'][C.gear.ar] + ' armor' : 'Body armor') + '   <span style="color:var(--ink)">' + Math.ceil(F.armorLeft()) + '%</span>' : '') + (C.rp ? '<br>Rare parts   <span style="color:var(--ink)">' + C.rp + '</span>' : '') + '</div>';
    h += '<div class="note">Resting refills your guns and your belt. What is in the pack is extra: it is used when the belt runs out.</div>';
    h += '<h2>PAPERS  (' + F.isl.clues.length + ' of ' + F.CLUES.length + ')</h2>';
    h += F.isl.clues.length ? F.isl.clues.map(c => '<div class="note"><span style="color:var(--amber)">' + esc(F.CLUES[c].n) + '</span><br>' + esc(F.CLUES[c].t) + '</div>').join('') : '<div class="note">The squad has found none yet. There is one of each, somewhere on Haldrey.</div>';
    const hints = Object.keys(C.hints).filter(g => !C.guns[g]);
    if (hints.length) h += '<h2>RUMORS</h2>' + hints.map(g => '<div class="note">' + esc(F.hintText(g)) + '</div>').join('');
    return h + '</div></div>';
  }

  function stash() {
    const R = F.rec, n = F.stashSize(), A = F.isl.stash;
    const up = F.isl.jb.up, T = [['stash', 'STASH'], ['arm', 'ARMORY'], ['jobs', 'JOBS'], ['ev', 'EVIDENCE'], ['up', 'UPGRADES']]; if (up.wb) T.push(['wb', 'WORKBENCH']); T.push(['mv', 'MY VEHICLES']); if (up.gr) T.push(['gr', 'GARAGE']); if (up.jt && F.base.docks().some(d => d.i === F.base.at(F.me.x, F.me.z, 45))) T.push(['jt', 'JETTY']);
    let h = head('SAFEHOUSE', 'Esc closes.') + '<div class="tabs">' + T.map(q => '<button data-a="tab" data-v="' + q[0] + '" class="' + (U.tab === q[0] ? 'on' : '') + '">' + q[1] + '</button>').join('') + '</div>';
    if (U.tab === 'arm') return h + armory(); if (U.tab === 'jobs') return h + F.jobs.html(-1); if (U.tab !== 'stash') return h + F.base.html(U.tab);
    h += '<div class="cols"><div><h2>YOUR PACK</h2>' + grid(R.pack, F.PACK, 'put', -1) + '<div class="note">Click to put a stack in the stash. Shift-click puts in half.</div>' + pouch('pput', 'What you took out to carry. Click to put it back.') + '</div>';
    h += '<div><h2>THE SQUAD\'S STASH  (' + A.filter(Boolean).length + ' of ' + n + ' slots)</h2>' + grid(A, n, 'get', -1) + '<div class="note">Click to take a stack. Shift-click takes half. The stash is the same one in every safehouse, and grows by ten slots with each safehouse the squad finds.</div></div></div>';
    return h;
  }
  // The armory is the same gun picker as the LOADOUTS page on the first screen (f-kits.js).
  const armory = () => F.kit.html();

  // ---- trading: barter by worth. The deal goes through when your side is worth at least theirs.
  const stepOf = id => (IT[id].st > 5 ? 10 : 1);
  function totals() { let a = 0, o = 0; for (const id in U.ask) a += U.ask[id] * F.sellWorth(id, U.arg); for (const id in U.offer) o += U.offer[id] * F.buyWorth(U.arg, id); return [Math.round(a), Math.round(o)]; }
  function trade() {
    const k = U.arg, T = F.TRADERS[k], stock = F.traderStock(k), mine = {}; for (const s of F.rec.pack.concat(F.pouchList())) if (s) mine[s[0]] = (mine[s[0]] | 0) + s[1];
    const row = (side, id, have, each) => { const q = (side === 'ask' ? U.ask[id] : U.offer[id]) | 0; return '<div class="trow"><span>' + esc(IT[id].n) + (side === 'offer' && T.likes === id ? ' <em>wanted</em>' : '') + '</span><small>' + have + ' · ' + (each >= 1 ? Math.round(each) : each.toFixed(1)) + ' each</small><button data-a="q" data-v="' + side + ':' + id + ':-1">-</button><b>' + q + '</b><button data-a="q" data-v="' + side + ':' + id + ':1">+</button></div>'; };
    const [a, o] = totals();
    let h = head(T.name.toUpperCase() + ' OF ' + F.loot.traders[k].village.toUpperCase(), '"' + esc(T.says) + '"') + '<div class="cols"><div><h2>' + T.name.toUpperCase() + ' HAS, TODAY</h2>';
    const no = F.fac.tstate(k), nj = F.jobs.offers(k).length, tabs = '<div class="tabs"><button data-a="tab" data-v="trade" class="' + (U.tab === 'work' ? '' : 'on') + '">TRADE</button><button data-a="tab" data-v="work" class="' + (U.tab === 'work' ? 'on' : '') + '">WORK' + (nj ? '  (' + nj + ')' : '') + '</button></div>';
    h = h.replace('<div class="cols">', F.fac.barHtml(k) + tabs + '<div class="cols">'); if (U.tab === 'work') return h.slice(0, h.indexOf('<div class="cols">')) + F.jobs.html(k);
    h += no ? '<div class="note">' + (no === 3 ? T.name + ' will not deal with you. The village has not forgiven the squad. Time mends it a little; gifts mend it faster.' : 'Keld does not trade with strangers. Give something the village needs, and they will come to know you.') + '</div>' : stock.length ? stock.map(s => row('ask', s[0], s[1], F.sellWorth(s[0], k))).join('') : '<div class="note">Nothing left today. Stock changes each morning.</div>';
    h += '</div><div><h2>YOUR PACK</h2>' + (Object.keys(mine).length ? Object.keys(mine).map(id => row('offer', id, mine[id], F.buyWorth(k, id))).join('') : '<div class="note">Your pack is empty.</div>') + '</div></div>';
    h += '<div class="deal"><span>You ask for goods worth <b>' + a + '</b></span><span>You offer goods worth <b style="color:' + (o >= a && a > 0 ? 'var(--green)' : 'var(--red)') + '">' + o + '</b></span><button data-a="deal"' + (a > 0 && o >= a ? '' : ' disabled') + '>MAKE THE DEAL</button><button data-a="gift"' + (o > 0 ? '' : ' disabled') + '>GIVE IT AS A GIFT</button><button data-a="news">ASK FOR NEWS</button></div>';
    h += '<div class="note">No money changes hands on Haldrey: your side has to be worth at least theirs. ' + T.name + ' gives more for ' + IT[T.likes].n.toLowerCase() + '.</div><div class="err">' + esc(U.msg) + '</div>';
    return h;
  }

  function render() { const el = $('uicard'), y = el.scrollTop; el.innerHTML = F.kt(U.name === 'pack' ? pack() : U.name === 'stash' ? stash() : U.name === 'jetty' ? head('THE JETTY', 'Esc closes.') + F.base.html('jt') : U.name === 'cargo' ? head('THE BACK OF THE TRUCK', 'Esc closes.') + F.rides.html(U.arg, (A, n, act) => grid(A, n, act, -1), pouch) : trade()); el.scrollTop = y; if (U.name === 'stash' && U.tab === 'arm') F.kit.paint(el); }

  // ---- clicks
  function act(a, v, ev) {
    const R = F.rec, me = F.me;
    if (a === 'close') { U.close(); return; }
    if (a === 'tab') { U.tab = v; if (v === 'arm') { F.kit.away(); F.kit.open(); } render(); return; }
    if (F.jobs.act(a, v) || F.base.act(a, v) || F.perks.act(a, v)) { render(); return; }
    if (F.kit.act(a, v)) { if (F.kit.dirty) { F.kit.dirty = false; U.rearm = true; F.hud.save(); } render(); return; }
    if (F.rides.act(a, v, ev, U.arg)) { render(); return; }
    if (a === 'psel') { U.sel = -1; U.psel = U.psel === v ? '' : v; render(); return; }
    if (a === 'pput') { const n = F.packCount(v); F.keep[v] = 0; if (n && F.packTake(v, n)) F.op(['sin', v, n]); return; }
    if (a === 'sel') { U.psel = ''; U.sel = U.sel === +v || !R.pack[+v] ? -1 : +v; render(); return; }
    if (a === 'use' || a === 'drop' || a === 'give') {
      const s = inHand(); if (!s) return;
      if (a === 'use') { const id = s[0]; U.close(); if (IT[id].tool) F.setTool(id); else F.useItem(id); return; }
      const n = a === 'drop' && v === '2' ? Math.ceil(s[1] / 2) : a === 'give' ? (IT[s[0]].st > 5 ? Math.min(s[1], Math.ceil(IT[s[0]].st / 4)) : 1) : s[1], id = s[0];
      if (U.psel) { F.packTake(id, n); if (n >= s[1]) U.psel = ''; } else { s[1] -= n; if (!s[1]) { R.pack[U.sel] = null; U.sel = -1; } F.recChanged(); }
      if (a === 'drop') F.dropBag([[id, n]]); else { F.op(['give', +v, id, n]); F.hud.toast('You gave ' + F.nameOf(+v) + ' ' + F.itemText(id, n) + '.', 2.5); }
      return;
    }
    if (a === 'put') { const s = R.pack[+v]; if (!s) return; const n = ev.shiftKey ? Math.ceil(s[1] / 2) : s[1], id = s[0]; s[1] -= n; if (!s[1]) R.pack[+v] = null; F.recChanged(); F.op(['sin', id, n]); return; }
    if (a === 'get') { const s = F.isl.stash[+v]; if (!s) return; const n = ev.shiftKey ? Math.ceil(s[1] / 2) : s[1]; if (IT[s[0]].mat) F.keep[s[0]] = (F.keep[s[0]] | 0) + n; F.op(['sout', +v, s[0], n]); return; }
    if (a === 'q') {
      const [side, id, d] = v.split(':'), M = side === 'ask' ? U.ask : U.offer, st = stepOf(id);
      const max = side === 'ask' ? (F.traderStock(U.arg).find(s => s[0] === id) || [0, 0])[1] : F.packCount(id);
      const n = Math.max(0, Math.min(max, (M[id] | 0) + (+d) * (ev.shiftKey ? st * 5 : st))); if (n) M[id] = n; else delete M[id]; U.msg = ''; render(); return;
    }
    if (a === 'deal') {
      const [ta, to] = totals(), k = U.arg; if (!(ta > 0 && to >= ta)) return;
      for (const id in U.offer) if (F.packCount(id) < U.offer[id]) { U.msg = 'You no longer have that much.'; U.offer = {}; render(); return; }
      const day = F.tradeDay(); let D = R.deals[k]; if (!D || D.day !== day) D = R.deals[k] = { day, got: {}, news: 0 };
      const items = []; for (const id in U.offer) F.packTake(id, U.offer[id]); for (const id in U.ask) { items.push([id, U.ask[id]]); D.got[id] = (D.got[id] | 0) + U.ask[id]; }
      // (0.16) XP for a real deal only, and only the first three with each trader in a day
      F.op(['deal', k]); if (ta >= 25 && (D.xp = (D.xp | 0) + 1) <= 3) F.op(['xpq', 'deal']); U.ask = {}; U.offer = {}; U.msg = 'Done. ' + F.TRADERS[k].name + ' nods.'; F.recChanged(); F.got(items, 'Traded for ' + F.itemsText(items) + '.'); render(); return;
    }
    if (a === 'gift') {
      const k = U.arg, it = []; for (const id in U.offer) if (F.packCount(id) < U.offer[id]) { U.msg = 'You no longer have that much.'; U.offer = {}; render(); return; }
      for (const id in U.offer) { F.packTake(id, U.offer[id]); it.push([id, U.offer[id]]); } if (!it.length) return;
      F.op(['gift', k, it]); U.ask = {}; U.offer = {}; U.msg = F.TRADERS[k].name + ' takes it, and will not forget it.'; F.recChanged(); render(); return;
    }
    if (a === 'news') {
      if (F.fac.tstate(U.arg) === 3) { U.msg = '"I have nothing to say to you."'; render(); return; }
      const k = U.arg, day = F.tradeDay(); let D = R.deals[k]; if (!D || D.day !== day) D = R.deals[k] = { day, got: {}, news: 0 };
      if (!D.news && F.fac.rank(k) >= 1) F.op(['tip', k]);
      if (D.news) U.msg = '"I have told you what I know today."';
      else { D.news = 1; F.recChanged(); const h = F.newHint(G.rng(G.hashStr('news:' + k + ':' + day) ^ F.world.seed)); U.msg = h ? '"' + h + '"  (kept under RUMORS in your pack)' : '"Nothing you have not heard already."'; if (h) F.hud.line(null, F.TRADERS[k].name + ': "' + h + '"'); }
      render(); return;
    }
    void me;
  }
  addEventListener('DOMContentLoaded', () => {
    const el = $('ui'); if (!el) return;
    el.addEventListener('click', ev => { if (ev.target === el) { U.close(); return; } const t = ev.target.closest('[data-a]'); if (t && !t.disabled) act(t.dataset.a, t.dataset.v, ev); });
    el.addEventListener('input', ev => { const t = ev.target.closest('[data-c="k-name"]'); if (t) F.kit.rename(t.value); });
  });
})(window.G);
