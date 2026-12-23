'use strict';
// Greyline, Forgotten - saving. The island (the hour, what the squad has found, the stash, the cars, everyone's pack)
// belongs to whoever hosts it, in one of three slots on their computer; it saves by itself. Your character (guns,
// attachments, look) is saved on your own computer and goes with you into anyone's game. Either can be taken out as a
// file or a code, and brought in again.
(function (G) {
  const N = G.Net, F = G.F, $ = id => document.getElementById(id), SK = i => 'greyline-forgotten-island-' + (i + 1);
  const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
  F.slot = Math.max(0, Math.min(2, F.opts.slot | 0));
  F.slotRead = function (i) { try { const s = JSON.parse(localStorage.getItem(SK(i))); return s && s.fmt === 1 && s.isl ? s : null; } catch (e) { return null; } };
  // (0.13.2) each slot's own name, kept apart from the island so an empty slot can be named before it is begun
  const NK = 'greyline-forgotten-slot-names';
  F.slotName = function (i) { try { const a = JSON.parse(localStorage.getItem(NK)) || []; const n = String(a[i] || '').trim(); return n || 'Island ' + (i + 1); } catch (e) { return 'Island ' + (i + 1); } };
  F.slotRename = function (i, n) { let a = []; try { a = JSON.parse(localStorage.getItem(NK)) || []; } catch (e) { a = []; } a[i] = String(n || '').trim().slice(0, 24); try { localStorage.setItem(NK, JSON.stringify(a)); } catch (e) { /* private window */ } };
  // (0.17) how each world is played: online (a room for friends) or alone, how hard, and friendly fire. Kept apart from
  // the island so an empty slot can carry them before its first save; a world's own save has the last word on the
  // difficulty and friendly fire (the host can change both in the game).
  const MK = 'greyline-forgotten-slot-meta';
  const metaAll = () => { try { const a = JSON.parse(localStorage.getItem(MK)); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  F.slotMeta = function (i) {
    const m = metaAll()[i] || {}, s = F.slotRead(i), c = v => Math.max(0, Math.min(2, v | 0));
    return { on: m.on ? 1 : 0, diff: c(s && s.diff !== undefined ? s.diff : m.diff !== undefined ? m.diff : 1), ff: c(s && s.ff !== undefined ? s.ff : m.ff !== undefined ? m.ff : F.opts.ff) };
  };
  F.slotMetaSet = function (i, o) { const a = metaAll(); a[i] = o ? { on: o.on ? 1 : 0, diff: o.diff | 0, ff: o.ff | 0 } : null; try { localStorage.setItem(MK, JSON.stringify(a)); } catch (e) { /* private window */ } };
  F.slotInfo = function (i) {
    const s = F.slotRead(i); if (!s) return 'new island';
    let n = 0; for (let k = 0; k < 6; k++) if (s.safe & (1 << k)) n++;
    return 'day ' + (Math.floor(s.absH / 24) + 1) + ', ' + n + ' of 6 safehouses, ' + ((s.isl.clues || []).length) + ((s.isl.clues || []).length === 1 ? ' paper' : ' papers');
  };

  // ---- the island as it stands, written down
  F.islandSave = function () {
    const me = F.me, I = F.isl;
    return {
      fmt: 1, v: F.VERSION, when: Date.now(), absH: Math.round(F.absH * 1000) / 1000, diff: F.cfg.diff, ff: F.cfg.ff | 0, safe: F.safeMask, at: F.nearSafe(me.x, me.z), seen: F.packSeen(), known: F.known.map(k => (k ? 1 : 0)),
      cars: F.veh.list.map(V => [r1(V.x), r1(V.z), r2(V.yaw), Math.round(V.hp), r2(V.eng === undefined ? 1 : V.eng), Math.round(V.fuel === undefined ? 100 : V.fuel), (V.flats || []).map(f => (f ? 1 : 0)), V.burnt ? 1 : 0, V.took ? 1 : 0, V.up | 0, V.lostW >= 0 ? V.lostW : -1, (V.glassOff ? 1 : 0) | (V.dented ? 2 : 0) | ((V.lampOut | 0) << 2) | (V.doorOut ? 64 : 0), r2(V.leak || 0), r2(V.grime || 0), r2(V.rust || 0), V.sp | 0]),
      pt: Math.round(F.playSecs || 0),                             // (0.13.2) seconds played on this island
      isl: { stash: I.stash, bags: I.bags, clues: I.clues, shut: I.shut, fac: I.fac, jb: I.jb, rd: I.rd, st: I.st, players: I.players, bagN: I.bagN, rm: I.rm, rz: I.rz, hk: F.chr.key }          // (st, the story, was left out before 0.13.2)
    };
  };
  // (0.22.2) one window at a time plays a world: two would save over each other. The browser lets the hold go by itself
  // when the window closes or reloads. Where it has no such locks the world opens as before.
  let held = -1, letGo = null;
  F.slotHold = i => new Promise((res, rej) => {
    if (held === i || !navigator.locks) { res(); return; }
    if (letGo) { letGo(); letGo = null; held = -1; }
    navigator.locks.request('greyline-forgotten-world-' + (i + 1), { ifAvailable: true }, lock => {
      if (!lock) { rej(new Error(F.slotName(i) + ' is already open in another window or tab. Close that one first, then click the world again.')); return; }
      held = i; res(); return new Promise(r => { letGo = r; });
    }).catch(() => res());
  });
  let saveT = 0, tick = 0;
  F.saveIsland = function () {
    // Only the game that began from this slot (hosting or alone) writes to it: never a guest, not even one whose host
    // has just gone, and never a game that began in dev mode.
    if (!F.mine || N.mode === 'guest' || !F.live() || !F.rec || !F.veh || F.dev) return false;
    // (0.16.1) a save that fails (the browser's storage full, or anything else) is said once, not swallowed
    try { localStorage.setItem(SK(F.slot), JSON.stringify(F.islandSave())); saveT = 0; F.saveErr = ''; return true; }
    catch (e) { const t = String((e && e.message) || e).slice(0, 120); if (F.saveErr !== t && F.hud && F.hud.toast) F.hud.toast('Could not save the island: ' + t, 6); F.saveErr = t; saveT = 30; return false; }
  };
  F.saveSoon = function () { if (!saveT) saveT = 4; };
  F.saveTick = function (dt) { if (F.mine && F.state === 'play') F.playSecs = (F.playSecs || 0) + dt; tick += dt; if ((saveT > 0 && (saveT -= dt) <= 0) || tick > 45) { tick = 0; saveT = 0; F.saveIsland(); } };
  addEventListener('pagehide', () => { F.saveIsland(); });
  // Put a saved island back: the hour, what has been found, where the cars were left, the stash and the packs.
  // Gives the safehouse to wake up in. (The smugglers have filled their places again by then.)
  F.islandApply = function (s) {
    const w = F.world; F.absH = +s.absH || F.absH; F.safeMask = (s.safe | 0) | 1; F.loadSeen(s.seen, s.known);
    (s.cars || []).forEach((c, i) => {
      const V = F.veh.list[i]; if (!V || !c) return;
      V.x = +c[0]; V.z = +c[1]; V.yaw = +c[2]; V.y = V.def.boat ? Math.max(w.heightAt(V.x, V.z), w.waterAt(V.x, V.z) - 0.15) : w.floorAt(V.x, V.z, w.heightAt(V.x, V.z) + 0.4); V.v = 0; V.hp = +c[3]; V.eng = +c[4]; V.fuel = +c[5];
      V.flats = (c[6] || []).slice(); V.nflat = V.flats.filter(Boolean).length; V.pull = 0; (V.def.model.wheels || []).forEach((q, k) => { if (V.flats[k]) V.pull += Math.sign(q[0]) * 0.9; });
      F.own.set(V, c[15]); V.took = !!c[8]; V.up = c[9] & 15; V.lostW = c[10] >= 0 && V.flats[c[10]] ? c[10] : -1; if (V.lostW >= 0) V.pull += Math.sign((V.def.model.wheels[V.lostW] || [0])[0]) * 0.5; V.glassOff = !!(c[11] & 1); V.dented = !!(c[11] & 2); V.lampOut = (c[11] >> 2) & 15; V.doorOut = !!(c[11] & 64); V.leak = +c[12] || 0; V.grime = c[13] !== undefined ? +c[13] : undefined; V.rust = c[14] !== undefined ? +c[14] : undefined; V.burnt = !!c[7]; if (V.burnt) { if (V.def.boat) V.sink = 1; V.hp = Math.min(V.hp, 0); V.saidBlown = true; }
    });
    F.veh.sync(); F.islFromSave(s.isl); if (F.mapDirty) F.mapDirty();
    return Math.max(0, Math.min(5, s.at | 0));
  };

  // ---- out as a code or a file, and in again
  const enc = (tag, o) => tag + '.' + btoa(unescape(encodeURIComponent(JSON.stringify(o))));
  const dec = t => { const m = /^\s*(GFI1|GFC1)\.([A-Za-z0-9+/=\s]+)$/.exec(t || ''); if (!m) throw new Error('That is not a Greyline, Forgotten save. Paste the whole code, or open the file.'); return [m[1], JSON.parse(decodeURIComponent(escape(atob(m[2].replace(/\s/g, '')))))]; };
  F.islandCode = function (i) { const s = F.slotRead(i); if (!s) throw new Error(F.slotName(i) + ' has not been started yet, so there is nothing to save.'); return enc('GFI1', s); };
  F.characterCode = () => enc('GFC1', { chr: F.chr, look: { name: F.opts.name, uniform: F.opts.uniform, hat: F.opts.hat } });
  // Bring a save in. An island goes into the chosen slot. Says what it did.
  // (0.16.1) the lists an island is read back from must be lists (and the rest the right kind), or loading it would fail
  F.saveKeys = { chr: 'greyline-forgotten-character', isl: SK, names: NK, meta: MK, set: 'greyline-forgotten-settings' };          // (0.24, for f-account.js)
  const list = v => v === undefined || Array.isArray(v), obj = v => v == null || (typeof v === 'object' && !Array.isArray(v));
  const islOK = o => obj(o.isl) && !!o.isl && isFinite(+o.absH) && list(o.seen) && list(o.known) && list(o.cars) && list(o.isl.stash) && list(o.isl.bags) && list(o.isl.clues) && list(o.isl.shut) && obj(o.isl.players) && obj(o.isl.fac) && obj(o.isl.st) && obj(o.isl.jb) && obj(o.isl.rd);
  F.islandOK = o => !!o && o.fmt === 1 && islOK(o);
  F.importCode = function (text, slot, sure) {
    // (0.22.3) the catch-up code: everything a character can own. It only adds; perks picked and worlds stay as they are.
    if (/^\s*unlock[\s-]*everything\s*$/i.test(text || '')) {
      const C = F.chr; for (const d of G.WEAPONS) C.guns[d.id] = 1; for (const a of G.ATTACH) C.atts[a.id] = 9; C.hints = {}; C.xp = F.perks.FULL;
      C.gear = { ar: 3, bp: 3, bl: 3 }; C.arc = F.ARMOR[3]; C.un = 1; C.uk = 999; C.pnt = 0xFFF; for (const id of F.GARIDS) C.own[id] = F.specFix(id, C.own[id] | F.specPack({ e: 3, t: 3, a: 3, g: 2, m: 1 }));          // (0.23) best gear, and gun upgrades cost nothing at a workbench: which of the two is still the player's pick
      F.saveChr();
      return { done: 'Unlocked: every gun (' + G.WEAPONS.length + '), nine of every attachment and all ' + F.perks.MAX + ' perk points, the best armor, backpack and belt, free gun upgrades at any workbench, and all five vehicles of your own with every upgrade and paint. Choose your perks in a game: Tab, then PERKS.', chr: true };
    }
    const [tag, o] = dec(text);
    if (tag === 'GFI1') {
      if (!o || o.fmt !== 1 || !islOK(o)) throw new Error('That island save cannot be read.');
      if (F.slotRead(slot) && !sure) return { ask: F.slotName(slot) + ' is in use (' + F.slotInfo(slot) + '). Press BRING IT IN again to replace it.' };
      localStorage.setItem(SK(slot), JSON.stringify(o)); return { done: 'The island is in ' + F.slotName(slot) + ': ' + F.slotInfo(slot) + '.' };
    }
    if (!o || !o.chr) throw new Error('That character save cannot be read.');
    if (!sure) return { ask: 'This replaces your character (your guns, attachments and look). Press BRING IT IN again to go ahead.' };
    F.chr = F.chrFix(o.chr); F.saveChr();
    if (o.look) { if (o.look.name) F.opts.name = String(o.look.name).slice(0, 14); if (o.look.uniform) F.opts.uniform = String(o.look.uniform); if (o.look.hat) F.opts.hat = String(o.look.hat); }
    F.opts.primary = F.chr.carry[0]; F.hud.save();
    return { done: 'Your character is in: ' + Object.keys(F.chr.guns).length + ' guns.', chr: true };
  };

  // ---- the title: which island, starting over, and the SAVES page
  addEventListener('DOMContentLoaded', () => {
    if (!$('slots')) return;
    // (0.17) three cards: click a world to play it as it was made (ONLINE opens a room, ALONE is just you); click an
    // empty slot for a NEW WORLD box. The card under the saves box picks which world a file or a code is for.
    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const hm = h => { const hh = Math.floor(h % 24), mm = Math.floor((h % 1) * 60); return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm; };
    const played = t => { const m = Math.round((t || 0) / 60); return m < 1 ? 'under a minute played' : m < 60 ? m + ' min played' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min played'; };
    const when = t => { if (!t) return ''; const d = new Date(t); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined }) + ', ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); };
    const DIFF = ['Easy', 'Normal', 'Hard'], FF = ['Off', 'Reduced', 'Full'];
    const opt = (L, v) => L.map((n, k) => '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + n + '</option>').join('');
    let ask = -1, naming = -1, sure = '', nw = null;
    const pick = i => { if (i !== F.slot) sure = ''; F.slot = i; F.opts.slot = i; F.hud.save(); };
    const fillSlots = () => {
      const el = $('slots'); let h = '';
      for (let i = 0; i < 3; i++) {
        const s = F.slotRead(i), nm = F.slotName(i), M = F.slotMeta(i);
        h += '<div class="scard' + (s ? '' : ' empty') + '" data-i="' + i + '">';
        if (!s && nw && nw.i === i) {
          h += '<div class="sn"><b>NEW WORLD</b></div><div class="nw">';
          h += '<label>NAME</label><input class="nwname" maxlength="24" value="' + esc(nw.name) + '">';
          h += '<div class="mode"><button class="nwmode' + (nw.on ? '' : ' on') + '" data-on="0">ALONE</button><button class="nwmode' + (nw.on ? ' on' : '') + '" data-on="1">ONLINE</button></div>';
          h += '<label>DIFFICULTY</label><select class="nwdiff">' + opt(DIFF, nw.diff) + '</select>';
          if (nw.on) h += '<label>FRIENDLY FIRE</label><select class="nwff">' + opt(FF, nw.ff) + '</select>';
          h += '<button class="nwgo">START</button><button class="link nwx">CANCEL</button></div></div>';
          continue;
        }
        h += naming === i && s ? '<div class="sn"><input class="sname" data-i="' + i + '" maxlength="24" value="' + esc(nm) + '" title="Name this world"></div>'
          : '<div class="sn"><b>' + esc(s ? nm : 'Empty slot') + '</b>' + (s ? '<span class="smtag' + (M.on ? ' online' : '') + '">' + (M.on ? 'ONLINE' : 'ALONE') + '</span>' : '') + '</div>';
        if (s) {
          let n = 0; for (let k = 0; k < 6; k++) if (s.safe & (1 << k)) n++; const papers = (s.isl.clues || []).length, st = s.isl.st ? s.isl.st.s | 0 : 0;
          h += '<div class="sd">DAY ' + (Math.floor(s.absH / 24) + 1) + '  ·  ' + hm(s.absH) + '  ·  ' + DIFF[M.diff] + '</div>';
          h += '<div class="sp">' + n + ' of 6 safehouses  ·  ' + papers + (papers === 1 ? ' paper' : ' papers') + (st > 0 && F.STORY_STEPS ? '  ·  Story: ' + esc(F.STORY_STEPS[st] || '') : '') + '</div>';
          h += '<div class="sw">' + (s.when ? 'Last played ' + when(s.when) + '  ·  ' : '') + (s.pt === undefined ? 'time played is kept from 0.13.2 on' : played(s.pt)) + '</div>';
          h += '<div class="mode"><button class="smode' + (M.on ? '' : ' on') + '" data-on="0">ALONE</button><button class="smode' + (M.on ? ' on' : '') + '" data-on="1">ONLINE</button></div>';
          h += ask === i ? '<div class="sa"><span class="sq">Delete ' + esc(nm) + ' for good? This cannot be undone.</span><button class="sdel2" data-i="' + i + '">YES, DELETE IT</button><button class="skeep">KEEP IT</button></div>'
            : '<div class="sa"><span class="go">▶ PLAY</span><button class="link sren" data-i="' + i + '">RENAME</button><button class="link sdel" data-i="' + i + '">DELETE</button></div>';
        } else h += '<div class="sp">Nothing here yet.</div><div class="sa"><span class="go">▶ NEW WORLD</span></div>';
        h += '</div>';
      }
      el.innerHTML = h;
      $('slotnote').textContent = 'Click a world to play it. ONLINE opens a room with a code for friends; ALONE is just you. Worlds save by themselves.';
      const ss = $('saveslot'); if (ss) { ss.innerHTML = [0, 1, 2].map(i => '<option value="' + i + '"' + (i === F.slot ? ' selected' : '') + '>' + esc(F.slotName(i)) + (F.slotRead(i) ? '' : ' (empty)') + '</option>').join(''); }
    };
    const focusName = (i, all) => { const q = $('slots').querySelector('.sname[data-i="' + i + '"]'); if (q) { q.focus(); if (all) q.select(); } };
    const nwRead = () => { const c = $('slots'); if (!nw) return; const q = c.querySelector('.nwname'), d = c.querySelector('.nwdiff'), f = c.querySelector('.nwff'); if (q) nw.name = q.value; if (d) nw.diff = +d.value | 0; if (f) nw.ff = +f.value | 0; };
    $('slots').addEventListener('click', ev => {
      const t = ev.target, b = t.closest('button'), card = t.closest('.scard'); if (!card) return; const i = +card.dataset.i;
      if (t.closest('input, select')) return;                    // (typing a name or choosing from a list starts nothing)
      if (b && b.classList.contains('nwmode')) { nwRead(); nw.on = +b.dataset.on; fillSlots(); return; }
      if (b && b.classList.contains('nwx')) { nw = null; fillSlots(); return; }
      if (b && b.classList.contains('nwgo')) {
        nwRead(); const o = nw; nw = null; F.slotRename(i, (o.name || '').trim() || 'Island ' + (i + 1)); F.slotMetaSet(i, { on: o.on, diff: o.diff, ff: o.ff });
        pick(i); fillSlots(); if (F.playSlot) F.playSlot(i, { on: o.on, diff: o.diff, ff: o.ff }); return;
      }
      if (t.closest('.nw')) return;
      if (b && b.classList.contains('smode')) { const M = F.slotMeta(i); M.on = +b.dataset.on; F.slotMetaSet(i, M); fillSlots(); return; }
      if (b && b.classList.contains('sren')) { naming = i; fillSlots(); focusName(i, true); return; }
      if (b && b.classList.contains('sdel')) { ask = i; fillSlots(); return; }
      if (b && b.classList.contains('skeep')) { ask = -1; fillSlots(); return; }
      if (b && b.classList.contains('sdel2')) { const nm = F.slotName(i); localStorage.removeItem(SK(i)); F.slotRename(i, ''); F.slotMetaSet(i, null); ask = -1; fillSlots(); $('slotnote').textContent = nm + ' is deleted. The slot is empty again.'; return; }
      if (b || ask === i || naming === i) return;
      ask = -1;
      if (!F.slotRead(i)) { nw = { i, name: 'Island ' + (i + 1), on: 0, diff: 1, ff: F.opts.ff | 0 }; fillSlots(); const q = $('slots').querySelector('.nwname'); if (q) { q.focus(); q.select(); } return; }
      pick(i); if (F.playSlot) F.playSlot(i);
    });
    $('slots').addEventListener('change', ev => { if (ev.target.classList.contains('sname')) { named(ev.target); fillSlots(); } else if (nw) nwRead(); });
    const named = q => { F.slotRename(+q.dataset.i, q.value); naming = -1; };
    $('slots').addEventListener('keydown', ev => {
      if (ev.target.classList.contains('nwname') && ev.key === 'Enter') { ev.stopPropagation(); const g = $('slots').querySelector('.nwgo'); if (g) g.click(); return; }
      if (ev.target.classList.contains('sname') && (ev.key === 'Enter' || ev.key === 'Escape')) { ev.stopPropagation(); if (ev.key === 'Enter') named(ev.target); else naming = -1; fillSlots(); }
    });
    if ($('saveslot')) $('saveslot').onchange = () => { pick(+$('saveslot').value | 0); };
    const msg = t => { $('savemsg').textContent = t || ''; $('titleerr').textContent = ''; };
    const copy = text => { const done = () => msg('Copied. Paste it somewhere safe.'); if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => { $('impin').value = text; msg('Could not copy by itself: the code is in the box below. Select it and copy it.'); }); else { $('impin').value = text; msg('The code is in the box below. Select it and copy it.'); } };
    const file = (name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); msg('Saved as ' + name + ' in your downloads.'); };
    const tryIt = fn => () => { try { fn(); } catch (err) { msg(err.message || String(err)); } };
    $('bexi').onclick = tryIt(() => file('haldrey-island-' + (F.slot + 1) + '.gfsave', F.islandCode(F.slot)));
    $('bcpi').onclick = tryIt(() => copy(F.islandCode(F.slot)));
    $('bexc').onclick = tryIt(() => file('greyline-forgotten-character.gfsave', F.characterCode()));
    $('bcpc').onclick = tryIt(() => copy(F.characterCode()));
    const bring = text => { const r = F.importCode(text, F.slot, sure === text); if (r.ask) { sure = text; msg(r.ask); return; } sure = ''; $('impin').value = ''; msg(r.done); fillSlots(); if (r.chr && F.hud.fillLook) F.hud.fillLook(); };
    $('bimp').onclick = tryIt(() => bring($('impin').value.trim()));
    $('bfile').onclick = () => $('impfile').click();
    $('impfile').onchange = () => { const f = $('impfile').files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { $('impin').value = String(rd.result).trim(); msg('The file is in the box. Press BRING IT IN.'); }; rd.readAsText(f); $('impfile').value = ''; };
    F.fillSlots = fillSlots; fillSlots();
  });
})(window.G);
