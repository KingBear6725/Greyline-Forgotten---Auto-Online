'use strict';
// Greyline, Forgotten - choosing your guns, the way Greyline does it: tabs by kind of gun, a row with a picture for
// each one, a MODS page for what is fitted to it, and six saved loadouts with names. You carry up to four weapons
// within the weight limit (the issued Hush is extra). The same picker is the LOADOUTS page on the first screen and
// the ARMORY at a safehouse stash box. A gun you have not found is a grey outline, with its rumor if you have heard one.
(function (G) {
  const F = G.F, W = G.WEAPON_BY_ID, AT = G.ATTACH_BY_ID;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SHORT = { 'Submachine guns': 'SMGs', 'Assault rifles': 'Rifles', 'Marksman rifles': 'Marksman', 'Sniper rifles': 'Snipers', 'Grenade launchers': 'Launchers' };
  const MODE = { auto: 'automatic', semi: 'semi-automatic', burst: 'burst', bolt: 'bolt action', pump: 'pump action', single: 'single shot' };
  const K = F.kit = { tab: 'on', mod: '', sel: -1, base: '', sure: false, note: '', scroll: 0, dirty: false, host: null };
  const listed = d => d.id !== 'hush' && !d.issued;
  const entryOf = id => { const p = F.entry(id).split('+'); return [p[0]].concat(p.slice(1).sort()).join('+'); };
  const now = () => F.chr.carry.map(entryOf), sig = w => JSON.stringify(w.map(s => { const p = s.split('+'); return [p[0]].concat(p.slice(1).sort()).join('+'); }));
  const heavy = kg => 'Too heavy: that would be ' + G.kg(kg) + ' of ' + G.kg(G.CARRY_LIMIT, 0) + '.';
  const detail = d => d.cal + ' · ' + d.mag + ' rd · ' + (d.gl ? 'single shot' : MODE[d.mode] || d.mode) + ' · damage ' + Math.round(d.dmg) + (d.rpm && !d.gl ? ' · ' + d.rpm + ' a minute' : '') + (d.scope ? ' · ' + d.scope + 'x scope' : '');

  // Every time the picker is opened: the Carrying tab, and whichever saved loadout matches what you carry.
  K.open = function () {
    const s = sig(now()); K.tab = 'on'; K.mod = ''; K.sure = false; K.note = ''; K.scroll = 0;
    K.sel = F.chr.kits.findIndex(k => k && sig(k.w) === s); K.base = s;
  };
  // After any change: kept with your character, and in the loadout that is picked.
  function edited() {
    const C = F.chr, s = sig(now()); K.dirty = true; K.sure = false;
    if (K.sel >= 0 && C.kits[K.sel] && s !== K.base) { K.base = s; C.kits[K.sel] = { n: C.kits[K.sel].n, w: now() }; }
    F.opts.primary = C.carry[0]; F.saveChr();
  }
  function toggle(id) {
    const C = F.chr, i = C.carry.indexOf(id);
    if (!C.guns[id]) { K.note = (C.hints[id] && F.hintText(id) ? 'A rumor: ' + F.hintText(id) + ' ' : '') + 'It is yours once you find it.'; return; }
    if (i >= 0) { if (C.carry.length < 2) { K.note = 'You have to carry at least one weapon.'; return; } C.carry.splice(i, 1); }
    else if (C.carry.length >= G.CARRY_SLOTS) { K.note = 'You can carry ' + G.CARRY_SLOTS + ' weapons at most. Click one you carry to leave it behind first.'; return; }
    else { const kg = F.loadWeight() + F.fitted(id).kg; if (kg > G.CARRY_LIMIT + 1e-6) { K.note = heavy(kg); return; } C.carry.push(id); }
    K.note = ''; edited();
  }
  // Fit an attachment to the gun on the MODS page ('' = back to how it came). One you own only once comes off the gun it was on.
  function fit(sl, a) {
    const C = F.chr, id = K.mod, d = W[id], L = (C.fit[id] || []).filter(x => AT[x].slot !== sl); K.note = '';
    if (a) {
      const A = AT[a]; if (!A || !d || !G.attFits(A, d)) return;
      if (!(C.atts[a] > 0)) { K.note = 'You have not found a ' + A.name.toLowerCase() + ' yet. They turn up in lockers and in stockpiles.'; return; }
      L.push(a);
      if (C.carry.indexOf(id) >= 0) { const kg = F.loadWeight() - F.fitted(id).kg + G.fitWeapon(d, L).kg; if (kg > G.CARRY_LIMIT + 1e-6) { K.note = heavy(kg); return; } }
      if (F.attFree(a, id) <= 0) { const o = Object.keys(C.fit).find(g => g !== id && C.fit[g].indexOf(a) >= 0); if (!o) return; C.fit[o] = C.fit[o].filter(x => x !== a); if (!C.fit[o].length) delete C.fit[o]; K.note = 'You have one: it came off the ' + W[o].name + '.'; }
    }
    if (L.length) C.fit[id] = L; else delete C.fit[id];
    edited();
  }
  // Take a saved loadout: it becomes what you carry. Anything you do not own is left out, and said.
  function wear(i) {
    const C = F.chr, k = C.kits[i]; if (!k) return;
    const lost = [], carry = [], ids = k.w.map(s => s.split('+')[0]).filter(id => C.guns[id]);
    for (const id of ids) delete C.fit[id];
    for (const s of k.w) {
      const p = s.split('+'), id = p[0], d = W[id]; if (!d) continue; if (!C.guns[id]) { lost.push(d.name); continue; }
      const L = [];
      for (const a of p.slice(1)) {
        const A = AT[a]; if (!A || !G.attFits(A, d) || L.some(x => AT[x].slot === A.slot)) continue;
        if (!(C.atts[a] > 0)) { lost.push(A.name + ' for the ' + d.name); continue; }
        if (F.attFree(a, id) <= 0) { const o = Object.keys(C.fit).find(g => ids.indexOf(g) < 0 && C.fit[g].indexOf(a) >= 0); if (!o) { lost.push('a second ' + A.name.toLowerCase() + ' for the ' + d.name); continue; } C.fit[o] = C.fit[o].filter(x => x !== a); if (!C.fit[o].length) delete C.fit[o]; }
        L.push(a);
      }
      if (L.length) C.fit[id] = L; if (carry.length < G.CARRY_SLOTS) carry.push(id);
    }
    if (!carry.length) { K.note = 'You own none of the guns in that loadout yet.'; return; }
    C.carry = carry; while (C.carry.length > 1 && F.loadWeight() > G.CARRY_LIMIT + 1e-6) C.carry.pop();
    K.sel = i; K.base = sig(now()); K.dirty = true; K.sure = false; F.opts.primary = C.carry[0]; F.saveChr();
    K.note = lost.length ? 'Not yours yet, so left out: ' + lost.join(', ') + '.' : '';
  }
  const keep = (i, name) => { const C = F.chr, was = C.kits[i]; C.kits[i] = { n: (name || (was ? was.n : 'Loadout ' + (i + 1))).slice(0, 20), w: now() }; F.saveChr(); };
  K.rename = function (val) { const k = F.chr.kits[K.sel]; if (!k) return; k.n = String(val).trim().slice(0, 20) || 'Loadout ' + (K.sel + 1); F.saveChr(); const t = K.root && K.root.querySelector('.krow.on .kn'); if (t) t.textContent = k.n; };

  // ---- what is drawn
  const icon = (w, cls, dark) => '<canvas width="150" height="42" data-w="' + esc(w) + '"' + (dark ? ' data-dark="1"' : '') + (cls ? ' class="' + cls + '"' : '') + '></canvas>';
  function kitsHtml() {
    const C = F.chr; let h = '<h2>LOADOUTS</h2>';
    C.kits.forEach((k, i) => {
      if (!k) { h += '<button class="krow none" data-a="k-kit" data-v="' + i + '"><span class="kn">+  New loadout</span><span class="kd">starts as what you carry now</span></button>'; return; }
      let kg = 0; const lost = [];
      for (const s of k.w) { const e = G.loadEntry(s); if (e) kg += e.kg; const id = s.split('+')[0]; if (!C.guns[id]) lost.push(W[id].name); }
      h += '<button class="krow' + (i === K.sel ? ' on' : '') + '" data-a="k-kit" data-v="' + i + '"><div class="kh"><span class="kn">' + esc(k.n) + '</span><span class="kw">' + G.kg(kg) + '</span></div><div class="ki">' + k.w.map(s => icon(s, C.guns[s.split('+')[0]] ? '' : 'no')).join('') + '</div>' + (lost.length ? '<span class="kd bad">Not yours yet: ' + esc(lost.join(', ')) + '</span>' : '') + '</button>';
    });
    const k = C.kits[K.sel];
    if (k) h += '<div class="row"><input type="text" class="kitname" data-c="k-name" maxlength="20" value="' + esc(k.n) + '"></div><div class="row"><button data-a="k-copy"' + (C.kits.some(q => !q) ? '' : ' disabled') + '>COPY</button><button data-a="k-del">' + (K.sure ? 'CLICK AGAIN TO DELETE' : 'DELETE') + '</button></div><div class="note">Every change you make on the right is kept in this loadout.</div>';
    else h += '<div class="note">Click a loadout to carry it, or a free place to save what you carry now.</div>';
    return h;
  }
  function row(d, slot) {
    const C = F.chr, own = !!C.guns[d.id], f = own ? F.fitted(d.id) : d, nf = f.atts ? f.atts.length : 0;
    if (!own) { const r = C.hints[d.id] ? F.hintText(d.id) : ''; return '<button class="wrow locked" data-a="k-gun" data-v="' + d.id + '"><span class="wslot"></span>' + icon(d.id, '', 1) + '<div class="wtxt"><span class="wn">???</span><span class="wd' + (r ? ' rumor' : '') + '">' + esc(r || (d.raid !== undefined ? 'Won on raids: ' + F.raid.KINDS[d.raid].what + '.' : 'Not found yet.')) + '</span></div><span class="wkg"></span></button>'; }
    return '<button class="wrow' + (slot >= 0 ? ' on' : '') + '" data-a="k-gun" data-v="' + d.id + '"><span class="wslot">' + (slot >= 0 ? slot + 1 : '') + '</span>' + icon(entryOf(d.id)) + '<div class="wtxt"><span class="wn">' + esc(d.name) + '</span><span class="wd">' + esc(G.tx(detail(f))) + '</span></div><span class="wsup' + (nf ? ' on' : '') + '" data-a="k-mods" data-v="' + d.id + '" title="Fit sights, muzzle devices, grips and magazines">' + (nf ? 'MODS ' + nf : 'MODS') + '</span><span class="wkg">' + G.kg(f.kg) + '</span></button>';
  }
  function listHtml() {
    const C = F.chr, kg = F.loadWeight(), has = {}; for (const id of C.carry) has[W[id].group] = 1;
    let h = '<div class="wtabs">';
    for (const t of [['on', 'Carrying']].concat(G.WEAPON_GROUPS.map(g => [g, SHORT[g] || g]))) h += '<button class="wtab' + (t[0] === K.tab ? ' on' : '') + (has[t[0]] ? ' has' : '') + '" data-a="k-tab" data-v="' + esc(t[0]) + '">' + esc(t[1]) + '</button>';
    h += '</div><div class="wlist">';
    if (K.tab === 'on') h += C.carry.map((id, i) => row(W[id], i)).join('') + '<div class="dnote">Click a weapon to leave it behind; pick others from the tabs above. Always carried: the silenced Hush pistol (Y) and a flashlight (L).</div>';
    else { const L = G.WEAPONS.filter(d => d.group === K.tab && listed(d)), n = L.filter(d => C.guns[d.id]).length; h += L.map(d => row(d, C.carry.indexOf(d.id))).join('') + '<div class="dnote">' + n + ' of ' + L.length + ' found. Each gun has one home on Haldrey, the same in every game (three are only won on raids). Traders and notes in crates tell you where.</div>'; }
    const slow = Math.round(1.1 * Math.max(0, kg - 5));
    h += '</div><div class="wbarw"><b style="width:' + Math.min(100, kg / G.CARRY_LIMIT * 100).toFixed(1) + '%"></b></div><div class="wsum">' + G.kg(kg, 1, 1) + ' / ' + G.kg(G.CARRY_LIMIT, 0) + '  ·  ' + C.carry.length + ' / ' + G.CARRY_SLOTS + ' weapons</div>';
    h += '<div class="wnote">' + esc(K.note || (slow ? 'This load slows you by about ' + slow + '% and tires you faster when sprinting.' : 'A light load: full speed.') + (F.uiOpen ? ' Your guns are swapped when you close this.' : '')) + '</div>';
    return h;
  }
  function modsHtml() {
    const C = F.chr, base = W[K.mod], cur = C.fit[K.mod] || [], d = F.fitted(K.mod);
    const aim = x => ((0.12 + x.kg * 0.018) * (x.adsK || 1)).toFixed(2) + ' s', carry = x => G.dist(Math.round(x.xbow ? x.quiet || 8 : x.sup ? x.quiet || 60 : (x.model.pistol ? 240 : 300) * (x.noiseK || 1)));
    const rows = [['Magazine', x => x.mag + ' rd'], ['Recoil', x => x.rec.toFixed(2)], ['Spread from the hip', x => x.hip.toFixed(1)], ['Spread when aimed', x => x.ads.toFixed(2)], ['Time to aim', aim],
      ['Reload', x => (x.reload * (x.shells ? 1.3 : 1)).toFixed(1) + ' s' + (x.shells ? ' a round' : '')], ['Magnification', x => (x.scope || x.zoom || 1) + 'x'], ['A shot is heard to', carry], ['Weight', x => G.kg(x.kg)]];
    let h = '<div class="uihead"><span>' + esc(base.name.toUpperCase()) + '</span><small>' + esc(base.group.toUpperCase()) + '</small><button data-a="k-back">BACK TO THE LIST</button></div>' + icon(entryOf(K.mod), 'modicon');
    h += '<div class="modstats">' + rows.map(r => { const a = r[1](base), b = r[1](d); return '<div><span>' + r[0] + '</span><b' + (a !== b ? ' class="chg"' : '') + '>' + (a !== b ? a + '  >  ' : '') + b + '</b></div>'; }).join('') + '</div>';
    let any = false;
    for (const sl of G.ATT_SLOTS) {
      const opts = G.ATTACH.filter(a => a.slot === sl[0] && G.attFits(a, base)); if (!opts.length) continue; any = true;
      const on = cur.find(a => AT[a].slot === sl[0]) || '';
      h += '<div class="wgroup">' + sl[1] + '</div><button class="mrow' + (on ? '' : ' on') + '" data-a="k-fit" data-v="' + sl[0] + ':"><div class="wtxt"><span class="wn">Factory</span><span class="wd">' + (sl[0] === 'sight' ? (base.scope ? 'the ' + base.scope + 'x scope it comes with' : 'iron sights') : 'nothing fitted') + '</span></div><span class="wkg"></span></button>';
      for (const a of opts) {
        const n = C.atts[a.id] | 0, other = n && F.attFree(a.id, K.mod) <= 0 && on !== a.id ? Object.keys(C.fit).find(g => g !== K.mod && C.fit[g].indexOf(a.id) >= 0) : '';
        h += '<button class="mrow' + (on === a.id ? ' on' : '') + (n ? '' : ' locked') + '" data-a="k-fit" data-v="' + sl[0] + ':' + a.id + '"><div class="wtxt"><span class="wn">' + esc(a.name) + '</span><span class="wd">' + esc(G.tx(a.note)) + '</span></div><span class="wkg">' + (n ? '+' + G.kg(G.attKg(a, base)) + (other ? '<br>on the ' + esc(W[other].name) : n > 1 ? '<br>you have ' + n : '') : 'not found') + '</span></button>';
      }
    }
    if (!any) h += '<div class="note">Nothing is made to fit this one.</div>';
    return h + '<div class="wnote">' + esc(K.note || 'Attachments turn up in lockers and in stockpiles. One you have found goes on one gun at a time.') + '</div>';
  }
  K.html = () => '<div class="kit"><div class="kitl">' + kitsHtml() + '</div><div class="kitr">' + (K.mod && W[K.mod] && F.chr.guns[K.mod] ? modsHtml() : listHtml()) + '</div></div>';
  // The pictures are drawn once the rows are on the page; a gun not yet found is filled in as a plain grey shape.
  K.paint = function (root) {
    K.root = root;
    for (const cv of root.querySelectorAll('canvas[data-w]')) {
      const e = G.loadEntry(cv.dataset.w); if (!e) continue; G.drawWeaponIcon(cv, e.def, !!e.def.sup);
      if (cv.dataset.dark) { const c = cv.getContext('2d'); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#4a4d42'; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'source-over'; }
    }
    const l = root.querySelector('.wlist'); if (l) l.scrollTop = K.scroll;
  };
  // A click on anything of the picker's. True if it was one of ours (the page is then drawn again).
  K.act = function (a, v) {
    if (a.slice(0, 2) !== 'k-') return false;
    const C = F.chr, l = K.root && K.root.querySelector('.wlist'); if (l) K.scroll = l.scrollTop;
    if (a === 'k-tab') { K.tab = v; K.note = ''; K.scroll = 0; }
    else if (a === 'k-gun') toggle(v);
    else if (a === 'k-mods') { if (C.guns[v]) { K.mod = v; K.note = ''; } }
    else if (a === 'k-back') { K.mod = ''; K.note = ''; }
    else if (a === 'k-fit') { const p = v.split(':'); fit(p[0], p[1]); }
    else if (a === 'k-kit') { const i = +v; K.sure = false; if (C.kits[i]) wear(i); else { keep(i); K.sel = i; K.base = sig(now()); K.note = ''; } }
    else if (a === 'k-copy') { const i = C.kits.findIndex(q => !q), k = C.kits[K.sel]; if (i >= 0 && k) { keep(i, (k.n + ' copy').slice(0, 20)); K.sel = i; K.base = sig(now()); K.sure = false; } }
    else if (a === 'k-del') { if (!K.sure) K.sure = true; else { K.sure = false; if (K.sel >= 0) { C.kits[K.sel] = null; F.saveChr(); } K.sel = -1; } }
    return true;
  };
  // The LOADOUTS page on the first screen.
  K.mount = function (root) {
    if (!root) return; K.host = root; K.open();
    const draw = () => { root.innerHTML = K.html(); K.paint(root); };
    if (!root._kit) {
      root._kit = true;
      root.addEventListener('click', ev => { const t = ev.target.closest('[data-a]'); if (t && !t.disabled && K.act(t.dataset.a, t.dataset.v)) { K.dirty = false; root.innerHTML = K.html(); K.paint(root); } });
      root.addEventListener('input', ev => { const t = ev.target.closest('[data-c="k-name"]'); if (t) K.rename(t.value); });
    }
    draw();
  };
  // The armory at a stash box uses the same picker in the game's own screen: the first screen's copy is put away.
  K.away = function () { if (K.host) K.host.innerHTML = ''; };
})(window.G);
