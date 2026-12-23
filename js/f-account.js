'use strict';
// Greyline, Forgotten - (0.24) online saves: log in with a name on the first screen and the character, the three worlds,
// the settings and the keys are the same on every device. Only in the versions that keep themselves up to date (the
// browser page and the desktop app), and only with a connection; without one the game plays from this computer as ever.
// The saves on this computer are always the ones played. This file sends them up and fetches newer ones:
//   only this computer changed -> send     only the online copy changed -> fetch (first screen only, never in a game)
//   both changed -> ask which to keep; the other goes under OLDER COPIES before anything is replaced
// The other end is cloud/worker.js. The name is all that guards an account, so it stays out of settings, codes and rooms.
(function (G) {
  const F = G.F, $ = id => document.getElementById(id), LS = localStorage, here = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const LIVE = 'https://greyline-saves.greyline-saves.workers.dev';                     // cloud/README.md
  // (another address can be given for testing, but only on this computer: a link must never be able to send saves elsewhere)
  const URL_ = here ? new URLSearchParams(location.search).get('saves') || '' : /example/.test(LIVE) ? '' : location.hostname === 'kingbear6725.github.io' || (location.protocol === 'file:' && /Electron/.test(navigator.userAgent)) ? LIVE : '';
  const A = F.acct = { on: !!URL_, busy: null, ask: null, older: null, text: '', net: null };          // (net: the last call got an answer 1, got none 0, none made yet null)
  const playing = () => F.state !== 'title';
  if (!URL_) return;
  const AK = 'greyline-forgotten-account', K = F.saveKeys, KEYS = [['ch', K.chr], ['i1', K.isl(0)], ['i2', K.isl(1)], ['i3', K.isl(2)], ['nm', K.names], ['mt', K.meta]], OWN = { slot: 1, gfx: 1, sharp: 1, fps: 1, mouse2: 1 };          // (OWN: settings that belong to one computer)
  const acc = () => { try { const a = JSON.parse(LS.getItem(AK)); return a && typeof a.name === 'string' ? a : null; } catch (e) { return null; } }, setAcc = a => LS.setItem(AK, JSON.stringify(a));
  const newer = (a, b) => { const p = String(a).split('.'), q = String(b).split('.'); for (let i = 0; i < 3; i++) if ((p[i] | 0) !== (q[i] | 0)) return (p[i] | 0) > (q[i] | 0); return false; };
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const at = t => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  // ---- the bundle: the saves exactly as they are written on this computer, so the same saves always give the same fingerprint
  function hash(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length.toString(36); }
  const mineOf = S => { const o = {}; for (const k of Object.keys(S).sort()) if (!OWN[k]) o[k] = S[k]; return o; };
  function pack() { const p = { fmt: 1, ver: F.VERSION }; for (const [k, key] of KEYS) p[k] = LS.getItem(key); p.set = mineOf(F.opts); return p; }
  const sum = p => hash(JSON.stringify(KEYS.map(q => p[q[0]]))) + '.' + hash(JSON.stringify(p.set)), main = s => String(s || '').split('.')[0];
  const J = t => { try { return JSON.parse(t); } catch (e) { return null; } };
  // Nothing played here yet: no world, and no character beyond the one everybody starts with.
  const fresh = p => { const c = J(p.ch); return !p.i1 && !p.i2 && !p.i3 && (!c || (!(c.xp > 0) && Object.keys(c.guns || {}).length <= F.STARTERS.length && !Object.keys(c.own || {}).length)); };
  function info(p) {
    const nm = J(p.nm) || [], c = J(p.ch) || {}, L = [];
    for (let i = 0; i < 3; i++) { const s = J(p['i' + (i + 1)]); if (s) L.push(String(nm[i] || 'Island ' + (i + 1)).slice(0, 24) + ': day ' + (Math.floor(+s.absH / 24) + 1) + (s.pt ? ', ' + (s.pt / 3600).toFixed(1) + ' h played' : '')); }
    if (!L.length) L.push('No worlds'); L.push('Character: ' + Object.keys(c.guns || {}).length + ' guns, ' + Object.keys(c.own || {}).length + ' vehicles, ' + (c.xp | 0) + ' XP', 'Version ' + p.ver); return L.join('\n');
  }
  // (an older game would drop what a newer one had added, so it neither fetches nor replaces such saves)
  const old = v => { if (newer(v, F.VERSION)) throw new Error('The online saves were made by version ' + v.slice(0, 12) + ' and this is ' + F.VERSION + '. Close the game and open it again to update it. Nothing was changed.'); };
  // What comes from outside is read as carefully as a save file (anybody with the name could have written it).
  function check(t) {
    const p = J(t), bad = () => { throw new Error('The online saves could not be read, so nothing here was changed.'); }, str = v => v === null || typeof v === 'string';
    if (!p || p.fmt !== 1 || typeof p.ver !== 'string' || !KEYS.every(q => str(p[q[0]])) || !p.set || typeof p.set !== 'object') bad();
    old(p.ver);
    if (p.ch !== null) { const c = J(p.ch); if (!c || typeof c !== 'object' || Array.isArray(c)) bad(); }
    for (const k of ['i1', 'i2', 'i3']) if (p[k] !== null && !F.islandOK(J(p[k]))) bad();
    for (const k of ['nm', 'mt']) if (p[k] !== null && !Array.isArray(J(p[k]))) bad();
    return p;
  }

  // ---- talking to it
  async function call(o, body, ms) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 12000); let r, x; called = performance.now();
    try { r = await fetch(URL_, { method: 'POST', body: JSON.stringify(o) + (body === undefined ? '' : '\n' + body), signal: c.signal, cache: 'no-store', credentials: 'omit' }); x = await r.text(); }
    catch (e) { net(0); const q = new Error('No connection to the online saves. The game goes on from this computer and sends its saves when you are back.'); q.off = 1; throw q; } finally { clearTimeout(t); }
    const n = x.indexOf('\n'), h = J(n < 0 ? x : x.slice(0, n)) || { err: 'broken' }; if (n >= 0) h.body = x.slice(n + 1); net(h.err === 'broken' ? 0 : 1);
    if (!h.err || h.err === 'newer') return h;
    const q = new Error({ none: 'There is no account with that name. Check the spelling and the number at the end.', slow: 'Too many tries. Wait a minute, then try again.', big: 'Your saves are too big to keep online. Use a save file instead.', name: 'A name is 2 to 14 letters or numbers and starts with a letter.' }[h.err] || 'The online saves are not answering properly. Your saves on this computer are fine.'); q.err = h.err; throw q;
  }
  // The Online / Offline sign. It has its own small element: drawing the whole box again would take the typing out of the name field.
  let called = -1e9;
  function net(v) { A.net = v; sign(); }
  function sign() { const el = $('acnet'), s = navigator.onLine === false ? 0 : A.net; if (el) { el.textContent = s === null ? 'Checking...' : s ? 'Online' : 'Offline'; el.style.color = s === null ? '' : s ? 'var(--green)' : 'var(--red)'; } }
  // Asked again every half minute, but only while somebody can see it. (without a name the answer is "none", which is an answer)
  async function look() {
    if (playing() || document.hidden || A.busy || A.gone || navigator.onLine === false || performance.now() - called < 30000 || !$('acct').offsetParent) return;
    const was = A.net, a = acc(); try { await call({ do: 'look', name: a ? a.name : '' }); } catch (e) { } if (was === 0 && A.net && acc()) sync(true);
  }
  async function send(a, base, keep) {
    const p = pack(), s = sum(p); a.sent = s; setAcc(a);                          // (written down first: if the answer is lost, the next look knows its own work)
    const r = await call({ do: 'put', name: a.name, base, sum: s, info: info(p), keep: keep ? 1 : 0 }, JSON.stringify(p), 30000);
    if (r.err) return false; a.v = r.v; a.sum = s; a.ver = F.VERSION; setAcc(a); return true;
  }
  // Put a bundle in the place of the saves on this computer: all of it or none of it, then start again from the top.
  async function apply(p, a) {
    const hold = (i, fn) => (i > 2 || !navigator.locks ? fn() : navigator.locks.request('greyline-forgotten-world-' + (i + 1), { ifAvailable: true }, l => { if (!l) throw new Error('A world is open in another window or tab. Close that one, then try again.'); return hold(i + 1, fn); }));
    await hold(0, () => {
      if (playing()) throw new Error('Newer saves are online. They are fetched the next time you are on the first screen.');
      const was = KEYS.concat([['', K.set], ['', AK]]).map(q => [q[1], LS.getItem(q[1])]), S = Object.assign({}, F.opts);
      for (const k in p.set) if (!OWN[k] && (k === 'binds' ? p.set[k] && typeof p.set[k] === 'object' : k in S && /^(string|number|boolean)$/.test(typeof p.set[k]) && String(p.set[k]).length < 41)) S[k] = p.set[k];
      const put = L => { for (const [k, v] of L) if (v === null) LS.removeItem(k); else LS.setItem(k, v); };
      try { put(KEYS.map(q => [q[1], p[q[0]]])); LS.setItem(K.set, JSON.stringify(S)); a.sum = sum(Object.assign({}, p, { set: mineOf(S) })); setAcc(a); } catch (e) { for (const [k] of was) LS.removeItem(k); put(was); throw new Error('There is no room on this computer for the online saves. Nothing was changed.'); }
      F.saveChr = F.hud.save = F.saveIsland = () => false; A.gone = true; sessionStorage.setItem('gf-acct', 'Your saves from online are in.'); location.reload();
    });
  }
  async function fetchIn(a) { const r = await call({ do: 'get', name: a.name }, undefined, 30000), p = check(r.body); await apply(p, { name: r.name || a.name, v: r.v, ver: F.VERSION }); }

  // ---- once round. title = on the first screen, where newer saves may be fetched and a question asked.
  async function round(title) {
    let a = acc(); if (!a) return; if (A.ask) return; if (a.ver && newer(a.ver, F.VERSION)) throw new Error('This computer last played version ' + a.ver + '. Update the game before it saves online again.');
    for (let i = 0; i < 2; i++) {
      const p = pack(), s = sum(p), h = await call({ do: 'look', name: a.name }); a = acc(); if (!a) return;
      if (h.v && h.sum === s) { if (a.v !== h.v || a.sum !== s) { a.v = h.v; a.sum = s; a.ver = F.VERSION; setAcc(a); } A.text = 'All saved online.'; return; }
      if (h.v && h.sum === a.sent && h.v !== a.v) { a.v = h.v; a.sum = a.sent; setAcc(a); }
      if (h.v && h.v === a.v && s === a.sum) { A.text = 'All saved online.'; return; }
      if (h.v === a.v || !h.v) { if (await send(a, h.v)) { A.text = 'Saved online, ' + at(Date.now()) + '.'; return; } continue; }
      old((/Version ([\d.]+)$/.exec(h.info || '') || ['', '0'])[1]);
      if (!title || playing()) { if (!A.told) { A.told = 1; if (F.hud) F.hud.toast('These saves were also changed on another device. You choose which to keep on the first screen.', 7); } return; }
      if (main(s) === main(a.sum) || fresh(p)) { await fetchIn(a); return; }
      A.ask = { v: h.v, mine: info(p), theirs: h.info, at: h.at }; A.text = ''; return;
    }
  }
  function sync(title) {
    if (A.busy) return A.busy; if (!acc() || A.gone) return Promise.resolve(); A.last = performance.now();
    return doing(() => round(title), title ? 'Looking at your online saves...' : '');
  }
  // One thing at a time, with its message; every failure ends here and never in the game.
  function doing(fn, text) { if (A.busy) return A.busy; if (text) { A.text = text; A.bad = 0; } A.busy = Promise.resolve().then(fn).then(() => { A.bad = 0; }, e => { A.text = e.message; A.bad = e.off ? 0 : 1; }).then(() => { A.busy = null; if (!A.gone) draw(); }); draw(); return A.busy; }

  // ---- the box on the first screen
  let show = false, typed = '';
  function draw() {
    const el = $('acct'); if (!el) return; const a = acc(), w = A.busy ? ' disabled' : '', on = navigator.onLine !== false; if ($('acname')) typed = $('acname').value;
    let h = '<div class="slh">ONLINE SAVES <span id="acnet" style="float:right; letter-spacing:1px"></span></div>';
    if (!a) {
      h += '<div class="row"><input id="acname" type="text" maxlength="19" autocomplete="off" spellcheck="false" aria-label="Account name" placeholder="Bear-4821" value="' + esc(typed) + '"><button data-a="in" style="flex:1"' + (on ? w : ' disabled') + '>LOG IN</button><button data-a="new" style="flex:1"' + (on ? w : ' disabled') + '>MAKE AN ACCOUNT</button></div>';
      h += '<div class="note">' + (on ? 'Only if you want the same saves on every device. There is no password: anyone who types your name gets your saves, so keep it to yourself.' : 'You need a connection to log in. Without one, use the save files and save codes below.') + '</div>';
    } else if (A.ask) {
      const side = (t, i, b, k) => '<div class="acside"><b>' + t + '</b><p>' + esc(i || 'Nothing').replace(/\n/g, '<br>') + '</p><button data-a="' + k + '"' + w + '>' + b + '</button></div>';
      h += '<div class="note" style="color:var(--amber)">The saves here and the ones online have both changed since they were last the same. Which do you want to go on with? The other goes under OLDER COPIES, so nothing is lost.</div><div class="acpick">' + side('THIS COMPUTER', A.ask.mine, 'KEEP THESE', 'mine') + side('ONLINE, ' + at(A.ask.at), A.ask.theirs, 'KEEP THESE', 'theirs') + '</div>';
    } else h += '<div class="row"><span class="note" style="flex:1; margin:0">Logged in as <span style="color:var(--ink)">' + esc(show ? a.name : a.name.replace(/\d{4}$/, '****')) + '</span> <button class="link" data-a="show">' + (show ? 'HIDE' : 'SHOW') + '</button></span><button data-a="now"' + w + '>SAVE NOW</button></div>';
    h += '<div class="' + (A.bad ? 'err' : 'note') + '" role="status">' + esc(A.text) + '</div>';
    if (a) h += '<div class="row"><button class="link" data-a="older"' + w + '>' + (A.older ? 'Hide older copies' : 'Older copies') + '</button><button class="link" data-a="out"' + w + '>Log out</button></div>';
    if (a && A.older) h += A.older.length ? A.older.map(q => '<div class="acold"><p><b>' + at(q.at) + '</b> ' + (q.kind === 'day' ? 'nightly copy' : 'put aside') + '<br>' + esc(q.info).replace(/\n/g, '<br>') + '</p><button data-a="back" data-v="' + (q.id | 0) + '"' + w + '>' + (A.sure === q.id ? 'YES, BRING IT BACK' : 'BRING BACK') + '</button></div>').join('') : '<div class="note">None yet. A copy is made every night you have played.</div>';
    el.innerHTML = h; sign(); if (A.ask && !A.shown) { A.shown = 1; el.scrollIntoView({ block: 'nearest' }); }
  }
  const DO = {
    in: () => { const name = $('acname').value.trim(); if (!name) { A.text = 'Type your account name first.'; draw(); return; } doing(async () => { const h = await call({ do: 'look', name }); setAcc({ name: h.name, v: -1, sum: '' }); await round(true); }, 'Logging in...'); },
    new: () => { const name = $('acname').value.trim().replace(/-\d*$/, ''); if (!name) { A.text = 'Type the name you want first. A number is added to it.'; draw(); return; } doing(async () => { const h = await call({ do: 'new', name }); setAcc({ name: h.name, v: 0, sum: '' }); show = true; await round(true); A.text = 'Your account name is ' + h.name + '. Write it down: it is the only way in on another device.'; }, 'Making your account...'); },
    out: () => { LS.removeItem(AK); A.ask = A.older = null; A.text = 'Logged out. Your saves stay on this computer.'; A.bad = 0; draw(); },
    show: () => { show = !show; draw(); }, now: () => sync(true),
    mine: () => doing(async () => { const a = acc(), v = A.ask.v; A.ask = null; if (!(await send(a, v, true))) return round(true); A.text = 'This computer\'s saves are now the online ones. The others are under OLDER COPIES.'; }, 'Saving...'),
    theirs: () => doing(async () => { const a = acc(), p = pack(); await call({ do: 'keep', name: a.name, sum: sum(p), info: info(p) }, JSON.stringify(p), 30000); await fetchIn(a); }, 'Fetching...'),
    older: () => { if (A.older) { A.older = null; draw(); return; } doing(async () => { A.older = (await call({ do: 'list', name: acc().name })).list; A.text = ''; }, 'Looking...'); },
    back: v => {
      if (A.sure !== v) { A.sure = v; A.text = 'This replaces the saves you have now, which are put aside first. Press again to go ahead.'; draw(); return; } A.sure = 0;
      doing(async () => {
        await round(true); if (A.ask || A.gone) return; const a = acc(), r = await call({ do: 'old', name: a.name, id: v }, undefined, 30000), p = check(r.body), s = sum(p);
        const w = await call({ do: 'put', name: a.name, base: a.v, sum: s, info: r.info, keep: 1 }, r.body, 30000); if (w.err) throw new Error('Something else was saved just now. Try again.'); await apply(p, { name: a.name, v: w.v, ver: F.VERSION });
      }, 'Bringing it back...');
    }
  };
  addEventListener('DOMContentLoaded', () => {
    if (!$('acct')) return; const say = sessionStorage.getItem('gf-acct'); if (say) { sessionStorage.removeItem('gf-acct'); A.text = say; }
    $('acct').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b && DO[b.dataset.a]) DO[b.dataset.a](+b.dataset.v || 0); });
    $('acct').addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter' && ev.target.id === 'acname') DO.in(); });
    addEventListener('online', () => { A.net = null; called = -1e9; draw(); if (F.state) sync(!playing()); }); addEventListener('offline', draw);
    // a game waits a moment for what is going on here, and not at all while there is a choice to make
    const wrap = () => { for (const k of ['playSlot', 'startJoin', 'startInvite']) {
      const go = F[k];
      F[k] = async function () {
        if (A.busy) await Promise.race([A.busy, new Promise(r => setTimeout(r, 5000))]); if (A.gone) return;
        if (A.ask) { const e = 'Choose first which saves to keep, under ONLINE SAVES.'; if (k === 'playSlot') { $('titleerr').textContent = e; $('acct').scrollIntoView({ block: 'nearest' }); return; } throw new Error(e); }
        return go.apply(this, arguments);
      };
    } };
    const begin = () => { if (!F.ready || !F.playSlot) { setTimeout(begin, 50); return; } wrap(); F.ready.then(() => sync(true)); };
    draw(); begin();
    setInterval(look, 1000);
    // on the first screen soon after a change, in a game every three minutes; leaving a game comes back through here
    setInterval(() => { const a = acc(); if (!a || !F.state || A.busy || A.ask || A.gone || navigator.onLine === false) return; const t = performance.now() - (A.last || 0); if (t < (playing() ? 180000 : 15000)) return; if (sum(pack()) !== a.sum) sync(!playing()); else A.last = performance.now(); }, 5000);
  });
  // closing the window: a small bundle can still be sent on the way out; a bigger one goes the next time the game is opened here
  addEventListener('pagehide', () => { const a = acc(); if (!a || F.state !== 'play' || A.ask || A.gone || A.told) return; const p = pack(), s = sum(p), b = JSON.stringify(p); if (s === a.sum || b.length > 55000) return; a.sent = s; try { setAcc(a); fetch(URL_, { method: 'POST', keepalive: true, credentials: 'omit', body: JSON.stringify({ do: 'put', name: a.name, base: a.v, sum: s, info: info(p) }) + '\n' + b }).catch(() => { }); } catch (e) { /* next time */ } });
  A.test = { pack, sum, fresh, check, info, sync, acc };
})(window.G);
