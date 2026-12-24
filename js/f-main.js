'use strict';
// Greyline, Forgotten - the game itself: starting up, making the island, hosting and joining, your own player
// (moving, shooting, the car, bandages, helping a friend up), and drawing and sounding each frame.
(function (G) {
  const N = G.Net, F = G.F, H = F.hud, A = G.Audio, Fg = G.Figure, { clamp, sm } = G, $ = id => document.getElementById(id);
  let FOV = 62; const qs = new URLSearchParams(location.search);
  F.setFov = v => { FOV = Math.max(40, Math.min(100, v || 62)); };     // the FIELD OF VIEW setting
  F.local = qs.has('local');                                     // rooms between tabs of one browser only (for testing without the internet)
  F.testMode = qs.has('test');                                   // driven by a script: never waits for the mouse to be captured
  N.tag = F.VERSION + '/' + G.HALDREY.rev;
  // How the picture is made. Detail is fixed: it changes what grows where, and every player must have the same island.
  Object.assign(G.settings, { haze: 1, bob: 1, aa: false, shadows: 2, fx: 1, detail: 1, units: 'metric', crouchToggle: true, thermScope: true });
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pause = () => new Promise(r => setTimeout(r, 0));

  let R = null, world = null, chunks = null, weather = null, fx = null, ctl = null, ars = null, me = null, env = null, LB = null, quality = 'med';
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: FOV }, keys = F.keys = {}, inp = { fwd: 0, side: 0, sprint: false, jump: false, jumpPressed: false, crouchHeld: false, fire: false, ads: false };
  const w3 = [0, 0, 0], haze = [0, 0, 0], amb = {}, eyeTmp = [0, 0, 0], WXV = [0, 0, 0], WXC = [0, 0, 0, 0];
  let trackMb, beamMb, selfMb, selfSh, shMb, squadMb, swimMb, folkMb, wildMb, clothMb, lootMb, extraLights = 0, fogK = 1, fovNow = FOV;
  let fireHeld = false, adsHeld = false, aimOn = false, sprintOn = false, adsForce = false, pressF = false, jumpPressed = false, bandT = 0, bandDur = 5, bandKit = false, revT = 0, stepN = 0, lastDip = 0, swimT = 0, wasSwim = false, shelterT = 0, edgeT = 0, netT = 0, started = false, last = 0, coldT = 0, coldHurt = 0, coldSaid = false, spaceT = 0, dryT = 0;
  const SP = {};

  // ================================================================ starting up
  F.boot = function () {
    if (R || F.booted) return; F.booted = true;
    try { R = F.R = new G.Renderer($('view')); } catch (err) { H.init(); H.error(err.message + ' The game needs a browser with WebGL2 (a recent Chrome, Edge or Firefox).'); return; }
    R.lines = 270; R.levels = 26; R.dither = 1; R.sat = 0.86; R.gamma = 1; R.resize(); addEventListener('resize', () => R.resize());
    env = G.makeEnv(); LB = G.makeLightBuf();
    trackMb = new G.MeshBuf(4096); beamMb = new G.MeshBuf(512); selfMb = new G.MeshBuf(4096); selfSh = new G.MeshBuf(1024); shMb = new G.MeshBuf(4096); squadMb = new G.MeshBuf(8192); swimMb = new G.MeshBuf(4096); folkMb = new G.MeshBuf(8192); wildMb = new G.MeshBuf(8192); clothMb = new G.MeshBuf(1024); lootMb = new G.MeshBuf(8192);
    H.init(); bindInput();
    // A page that is not on show gets no frames from the browser. This keeps the game (and the room, if you host) running.
    try {
      const wk = new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},33)'], { type: 'text/javascript' })));
      wk.onmessage = () => { if (started && performance.now() - lastRaf > 150) step(performance.now(), false); };
    } catch (err) { /* no worker: the game simply stops while hidden */ }
    // The island is made once, as the page opens: it is the view behind the title, and the game starts on it.
    F.ready = prepare(); F.ready.catch(err => { console.error(err); F.state = 'title'; H.screen('title'); H.error('The island could not be made: ' + (err && err.message ? err.message : err)); });
  };
  F.setQuality = function (q) {
    quality = G.QUALITY[q] ? q : 'med'; const k = quality === 'low' ? 0 : quality === 'med' ? 1 : 2;
    G.settings.shadows = [1, 2, 2][k]; G.settings.fx = [0, 1, 2][k]; G.Sea.q = k;
    F.lines0 = Math.max([225, 270, 360][k], [0, 400, 540][+(F.opts && F.opts.sharp) || 0]); if (R) { R.lines = F.lines0; R.resize(); } if (chunks) chunks.setQuality(quality);
  };

  // Lay out the ground round a place before anyone looks at it (the loading bar runs from k0 to nearly full meanwhile).
  F.ground = (x, z, k0, label) => ground(x, z, k0, label);
  async function ground(x, z, k0, label) {
    const t0 = performance.now(); let left = 1;
    while (left > 0 && performance.now() - t0 < 9000) { left = chunks.update(x, z, 40); H.loading(k0 + (0.99 - k0) * Math.min(1, (performance.now() - t0) / 3000), label); await pause(); }
  }
  // Make the island, and show the title in front of it.
  async function prepare() {
    const S = F.opts; F.state = 'loading';
    H.screen('loading'); $('loadroom').textContent = ''; H.loading(0.02, 'Making Haldrey...'); await pause();
    world = F.world = await G.makeHaldrey(async (k, label) => { H.loading(0.02 + k * 0.76, label || 'Making Haldrey...'); await pause(); });
    F.setQuality(S.gfx); F.applyOpts();
    chunks = F.chunks = new G.Chunks(world, R, quality); weather = F.weather = new G.Weather(world); F.haldreyWeather(weather); fx = F.fx = new G.FX();
    F.initMap();
    // A new game starts on a dry morning, if the weather allows one in the first three days. The title shows that hour too.
    { const sp = world.spots.jetty; F.absH = 9; for (let h = 9; h < 80; h += 0.5) { const d = h % 24; if (d < 8 || d > 14) continue; const a = weather.sample(h, sp.x, sp.z), b = weather.sample(h + 1.5, sp.x, sp.z); if (Math.max(a.rain, a.fog) < 0.012 && Math.max(b.rain, b.fog) < 0.08) { F.absH = h; break; } } titleH = F.absH; }
    titleCam(0); await ground(tc.x, tc.z, 0.8, 'Laying out the coast...');
    H.loading(1, 'Ready'); F.state = 'title'; H.screen('title');
    if (!started) { started = true; last = performance.now(); requestAnimationFrame(frame); }
  }
  // Put everything on the island and stand this machine's player at the Jetty Hut. id = which player this machine is
  // (0 = the host, or playing alone).
  F.load = async function (id) {
    await F.ready;
    F.state = 'loading'; H.screen('loading'); $('loadroom').textContent = N.mode === 'guest' ? (N.code ? 'Joining room ' + F.codeText(N.code) : 'Joining by invite') : ''; H.loading(0.2, 'Getting ready...'); await pause();
    G.harden(world, false);                                        // (as it was built: everything loose is put down first)
    const S = F.opts, sh = world.spots.safehouse, sp = sh.spawns[id % Math.max(1, sh.spawns.length)] || sh;
    world.spawn = { x: sp.x, z: sp.z, yaw: sp.yaw !== undefined ? sp.yaw : sh.face };
    F.fill = F.mkFill(F.fill.p, F.fill.diff, F.fill.gen, N.mode === 'guest' ? F.fill : null); F.safeMask = 1;
    ctl = F.ctl = new G.Player(world); ctl.onLand = (fall, c) => F.phys.onLand(fall, c); ctl.onSlide = () => { sprintOn = false; if (A.ok) { A.rustle(1.3); A.land(4); } };
    me = F.me = F.mkPlayer(id, S.name); me.local = true; me.here = true;
    F.chr = F.chrFix(F.chr); const prim = F.chr.carry[0];
    F.setLook(me, { uniform: S.uniform, hat: S.hat }, F.WIDS.indexOf(prim));
    F.squad = F.squad.filter(e => !e.local && e.id !== id); F.squad.push(me); F.squad.sort((a, b) => a.id - b.id); F.bandages = F.beltMax(); F.nades = F.nadeMax();
    mkArsenal(); F.initDoors(); F.initFoes(); F.initVehicles(); F.initFolk(); F.initWild(); ars.life = F.lifeAll; F.initLoot(); if (F.baseSpots) F.baseSpots();
    G.harden(world, true, [].concat(F.loot.list, F.loot.stash, F.loot.traders, F.loot.pumps, F.folk, F.foes.list, ...world.spots.safehouses.map(s => s.spawns || [])).filter(q => q && q.x !== undefined)); F.foes.nav.tiles.clear(); if (F.nav) F.nav.tiles.clear();
    copyMe();
    await ground(ctl.x, ctl.z, 0.3, 'Laying out the ground...');
    H.loading(1, 'Ready');
  };
  // The guns your character carries (up to four, within the weight limit) with whatever is fitted to them, and the
  // issued Hush. A heavier load slows you a little and tires you sooner, as in Greyline.
  function mkArsenal() {
    ars = F.ars = new G.Arsenal(F.loadout(), world, fx); if (ctl) ctl.load = F.carryKg();
    ars.chunks = chunks; ars.playerRef = me; ars.onPlayerHit = F.hurt; ars.heliRef = null; ars.driving = null;
    F.hookArsenal(ars); F.perks.apply();
  }
  // Guns swapped at a stash box.
  F.rearm = function () {
    if (!me || !world) return; F.chr = F.chrFix(F.chr);
    // (the rounds you had stay with you: a new sight or grip is no reason for full magazines)
    const kept = {}; if (ars) for (const s of ars.slots) { const id = (s.def.base || s.def).id; kept[id] = (s.mag || 0) + (s.reserve || 0); }
    if (ars && !F.dev) for (const s of ars.slots) { const id = (s.def.base || s.def).id; if (s.def.rare && kept[id] && !F.chr.carry.includes(id)) F.packAdd(F.ammoKind(s.def), kept[id]); }          // a rare gun put away: its rounds go back in the pack
    mkArsenal();
    for (const s of ars.slots) { const id = (s.def.base || s.def).id; if (s.def.rare && kept[id] === undefined) s.mag = 0; if (kept[id] === undefined || !s.def.mag) continue; const t = kept[id]; s.mag = Math.min(s.def.mag, t); s.reserve = Math.max(0, t - s.mag); }
    ars.militia = F.foes; F.foes.ars = ars; ars.vehicles = F.veh; ars.life = F.lifeAll; ars.driving = F.myCar();
    H.toast('Guns swapped.', 2);
  };
  // Host or alone: carry on with the saved island in the chosen slot, or begin a new one. (Dev mode is never saved.)
  async function begin() {
    const s = F.dev ? null : F.slotRead(F.slot); F.continued = !!s; F.playSecs = s ? +s.pt || 0 : 0;
    F.mine = !F.dev;                                               // this game is the island in the chosen slot: only then is it ever saved there
    if (!s) { F.islNew(); F.fac.begun(); F.veh.clearOut(); return; }
    const at = F.islandApply(s); F.veh.clearOut(); F.fac.loaded(); F.placeAt(at); copyMe(); await ground(ctl.x, ctl.z, 0.9, 'Back to where you left off...');
  }
  function enter() {
    F.state = 'play'; H.screen(null); H.roster(); A.resume(); F.applyOpts();
    H.line(null, N.mode === 'host' ? (N.code ? 'Room ' + F.codeText(N.code) + ' is open. Give the code to your friends.' : 'No lobby service could be reached, so the room has no code. Esc, then MAKE AN INVITE, lets a friend in by text.') : N.mode === 'guest' ? 'You joined ' + F.nameOf(0) + '’s game.' : 'You are playing alone. Esc opens the menu, where you can open a room.');
    H.toast(N.mode === 'guest' ? 'You are with the squad on Haldrey. M opens the map, Tab your pack.' : F.continued ? 'Day ' + (Math.floor(F.absH / 24) + 1) + ' on Haldrey. The island is as you left it; M opens the map.' : 'Haldrey. The Jetty Hut behind you is your safehouse. Hesk is along the shore; smugglers hold a camp up the track, and the old garrison still mans its posts inland. M opens the map, Tab your pack.', 8);
    if (F.dev) H.line(null, F.half ? 'Dev mode at half power: no flying. You take half damage and never go down, spare ammunition and fuel never run out, and raids work. Nothing here is saved.' : 'Dev mode is on: you cannot be hurt and your ammunition never runs out. Double-tap Space to fly.');
    if (!started) { started = true; last = performance.now(); requestAnimationFrame(frame); }
    F.relock();
  }
  // Capturing the mouse. "Steady mouse" asks the browser for the mouse's own movement, untouched by Windows: that also
  // keeps clear of a Chrome fault that now and then reports one huge false movement. Browsers without it capture as before.
  // Some browsers and windows inside other programs never let a page capture the mouse. Then the game turns to a free
  // mouse: moving it over the picture turns your view, and Esc opens the menu.
  let lockFails = 0;
  // Anything that goes wrong in the game is put on screen once, so a player can say what it was.
  const errSeen = {};
  addEventListener('error', e => { const m = String(e.message || e.error || 'unknown'); if (errSeen[m] || !F.hud || !F.hud.line) return; errSeen[m] = 1; try { F.hud.line(null, 'Game error: ' + m + (e.filename ? ' (' + String(e.filename).split('/').pop() + ':' + e.lineno + ')' : '')); } catch (err) { /* nothing more to do */ } });
  F.freeMouse = false;
  const lockFailed = (err, byClick) => {
    const name = (err && err.name) || 'no answer'; lockFails++;
    if (F.freeMouse || F.state !== 'play') return;
    // a click the browser refused for any reason but "too soon after Esc" turns to the free mouse at once
    if (name === 'WrongDocumentError' || name === 'NotSupportedError' || (byClick && name !== 'SecurityError') || lockFails >= 3) {
      F.freeMouse = true;
      H.toast('The browser did not capture the mouse, so moving it over the picture turns your view. Esc opens the menu.', 9);
      H.line(null, 'The mouse could not be captured (the browser said: ' + name + (err && err.message ? ', ' + err.message : '') + '). Move the mouse over the picture to look around.');
    }
  };
  // byClick: the player clicked just now. Some browsers never answer at all, so a click that has not captured the mouse
  // in a second and a half turns to the free mouse.
  let lockTry = 0;
  // Straight from a click on a world card or JOIN, before the island loads (whatever the state).
  F.lockNow = function () {
    const c = $('view'); if (F.testMode || F.freeMouse || document.pointerLockElement === c || !c.requestPointerLock) return;
    const plain = () => { try { const p = c.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (err) { /* the first click in the game will ask again */ } };
    if (!+F.opts.raw) { plain(); return; }
    try { const p = c.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(plain); } catch (err) { plain(); }
  };
  F.relock = function (byClick) {
    if (F.testMode || F.state !== 'play' || F.freeMouse || document.pointerLockElement === $('view')) return;
    const c = $('view'), n = ++lockTry, locked = () => document.pointerLockElement === c; let asked = false, tooSoon = false;
    const soon = err => { if (err && err.name === 'SecurityError') tooSoon = true; };       // just after Esc, Chrome says no for a second
    const plain = () => { if (asked || n !== lockTry || locked()) return; asked = true; try { const p = c.requestPointerLock(); oldLock = !(p && p.then); if (!oldLock) p.then(() => { lockFails = 0; }, err => { soon(err); lockFailed(err, byClick); }); } catch (err) { soon(err); lockFailed(err, byClick); } };
    if (!+F.opts.raw) plain();
    else {
      // "Steady mouse" refused for any reason, or not answered in half a second: ask again the plain way.
      try { const p = c.requestPointerLock({ unadjustedMovement: true }); if (p && p.then) p.then(() => { lockFails = 0; }, err => { soon(err); plain(); }); else asked = true; } catch (err) { plain(); }
      setTimeout(plain, 500);
    }
    if (byClick) setTimeout(() => { if (n === lockTry && !locked() && !tooSoon && F.state === 'play' && !F.uiOpen && !H.typing) lockFailed({ name: 'NotSupportedError', message: 'no answer in time' }); }, 1500);
  };
  let oldLock = false;                                                // a browser that answers with an event, not a promise
  document.addEventListener('pointerlockerror', () => { if (oldLock && !F.freeMouse) lockFailed(null); });
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) lockFails = 0; });
  F.mouseLive = () => (document.pointerLockElement === $('view') && !(F.cur && F.cur.on())) || (F.freeMouse && !F.uiOpen && !H.typing && !H.mapOpen);
  F.resume = function () { if (F.state !== 'menu') return; F.state = 'play'; const a = document.activeElement; if (a && a.blur) a.blur(); H.closeMenu(); F.relock(true); };
  // (a guest's last pack is given a moment to get out before the line is closed)
  F.leave = function () {
    let wait = 0; try { if (F.saveIsland) F.saveIsland(); if (N.mode === 'guest' && F.rec) { N.send('irc', F.rec); wait = 400; } } catch (err) { /* going anyway */ }
    // (0.16.1) the island would not save: say so, and leave only if they still want to
    if (F.saveErr && N.mode !== 'guest' && !confirm('The island could not be saved (' + F.saveErr + '). Everything since the last save will be lost. Leave anyway?')) return;
    setTimeout(() => { try { N.leave(); } catch (err) { /* going anyway */ } location.reload(); }, wait);
  };

  // ---- hosting, joining, playing alone
  const via = () => (F.local ? 'tab' : 'rtc');
  // How hard, and so how many smugglers to start with: the host's choice (or your own, alone).
  function rules() { F.cfg.ff = F.opts.ff | 0; F.cfg.diff = clamp(F.opts.diff | 0, 0, 2); F.fill = F.mkFill(1, F.cfg.diff, 1); }
  // Opens a room, or tries again for a code if the room has none. Gives the code ('' = by invite text only).
  F.openRoom = async function () {
    N.name = F.opts.name; N.open = true;
    if (F.dev) { F.dev = false; if (ctl) ctl.devFly = false; F.devWx = 0; F.mapDirty(); H.line(null, 'Dev mode is off: it only works when you play alone.'); }
    const code = N.mode === 'host' ? await N.lobby() : await N.host(via());
    H.roster(); return code;
  };
  F.startSolo = async function () { await F.ready; N.name = F.opts.name; F.dev = !!F.devArmed; F.half = F.dev && !!F.opts.devHalf; if (!F.dev) await F.slotHold(F.slot); rules(); await F.load(0); await begin(); enter(); };
  F.startHost = async function () {
    await F.ready; N.name = F.opts.name; F.dev = false; await F.slotHold(F.slot); rules(); await F.load(0); await begin();
    H.loading(1, 'Opening a room...'); let why = '';
    try { await F.openRoom(); } catch (err) { why = err && err.message ? err.message : String(err); }
    enter(); if (why) { H.line(null, 'The room could not be opened: ' + why); H.line(null, 'You are playing alone for now. Esc, then OPEN A ROOM, tries again.'); }
  };
  let gotFull = null;
  // In the host's room (by code or by invite): make the island, say who you are, and take the state of the game.
  async function joined(hi) {
    F.dev = false; if (hi && hi.fill) F.fill = F.mkFill(hi.fill.p, hi.fill.diff, hi.fill.gen, hi.fill);
    const full = new Promise((res, rej) => { gotFull = res; const late = () => { if (F.raidWait) { F.raidWait = false; setTimeout(late, 1800000); } else rej(new Error('The host did not answer. Try joining again.')); }; setTimeout(late, 120000); });          // (a squad out on a raid says so: then half an hour)
    try {
      await F.load(N.me);
      N.send('me', { look: me.look, wi: me.wi, sum: world.checksum, key: F.chr.key });
      H.loading(1, 'Waiting for the host...');
      // start where the squad is: at the safehouse it has found that is nearest the host
      const at = F.loadFull(await full);
      if (at > 0) { F.placeAt(at); copyMe(); await ground(ctl.x, ctl.z, 0.9, 'Catching up with the squad...'); }
    } catch (err) { N.leave(); throw err; }
    enter();
  }
  F.startJoin = async function (code) {
    await F.ready; N.name = F.opts.name; F.state = 'loading'; H.screen('loading'); $('loadroom').textContent = ''; H.loading(0.01, 'Looking for room ' + F.codeText(code) + '...');
    let hi; try { hi = await N.join(code, via()); }
    catch (err) { if (!/lobby service/.test(err.message || '')) throw err; await new Promise(r => setTimeout(r, 800)); hi = await N.join(code, via()); }      // one more knock
    await joined(hi);
  };
  // By invite text: make the reply for the host (handed to onReply), then wait to be let in.
  F.startInvite = async function (text, onReply) {
    await F.ready; N.name = F.opts.name;
    const { reply, done } = await N.joinInvite(text); onReply(reply);
    const hi = await done; H.screen('loading'); $('loadroom').textContent = ''; await joined(hi);
  };
  N.on('full', m => { if (N.mode === 'guest' && gotFull) { const f = gotFull; gotFull = null; f(m); } });
  // host: who is coming and going
  N.onHello = () => ({ v: F.VERSION, fill: F.fill });
  F.kick = function (id) { const e = F.byId(id); if (!e || N.mode !== 'host' || e.local) return; const t = e.name + ' was removed from the room by the host.'; N.kick(id); H.line(null, t); N.sendBut(id, 'chx', [0, t, 2]); };
  N.onJoin = p => { const e = F.mkPlayer(p.id, p.name); e.dead = true; F.squad.push(e); F.squad.sort((a, b) => a.id - b.id); if (F.state !== 'title') H.line(null, e.name + ' is on the way in...'); };
  N.onLeave = p => { const i = F.squad.findIndex(e => e.id === p.id); if (i < 0) return; const e = F.squad[i]; F.squad.splice(i, 1); if (e.here && !p.kicked) { H.line(null, e.name + ' left the game.'); N.send('chx', [0, e.name + ' left the game.', 2]); } F.sendRoster(); F.resize(); };
  N.on('me', F.onMe = (m, from) => {
    if (!N.isHost() || !m || F.raid.hold0(m, from)) return; const e = F.byId(from); if (!e || !world) return;
    F.setLook(e, { uniform: String(m.look && m.look.uniform), hat: String(m.look && m.look.hat) }, m.wi | 0); e.key = String(m.key || 'guest-' + e.name).slice(0, 24);
    // (0.16.1) the same character twice (two tabs of one browser): the second gets a pack of its own, never the host's
    if (e.key === F.chr.key || F.squad.some(o => o !== e && o.key === e.key)) e.key = (e.key.slice(0, 20) + '#' + from).slice(0, 24);
    const L = world.spots.safehouses, sh = L[F.nearSafe(F.me.x, F.me.z)] || L[0], sp = sh.spawns[from % Math.max(1, sh.spawns.length)] || sh; e.x = sp.x; e.z = sp.z; e.y = world.heightAt(sp.x, sp.z); e.dead = true; e.here = true;
    F.resize();                                                   // more men for a bigger squad, if nobody has stirred the smugglers up yet
    { const fs = F.fullState(); fs.rec = F.recOf(e.key); N.sendTo(from, 'full', fs); } F.sendRoster();
    H.line(null, e.name + ' joined the game.'); N.sendBut(from, 'chx', [0, e.name + ' joined the game.', 2]);
    if (m.sum !== world.checksum) { const t = 'Warning: ' + e.name + '’s computer made a slightly different island. Things may not line up for them.'; H.line(null, t); N.send('chx', [0, t, 2]); }
  });
  let going = false; addEventListener('pagehide', () => { going = true; });               // refreshing the page is not a lost connection
  N.onClosed = why => { if (going) return; try { sessionStorage.setItem('gf-said', why || 'The connection was lost.'); } catch (err) { /* no storage */ } location.reload(); };

  // ================================================================ keys and mouse
  function bindInput() {
    const cv = $('view');
    // Every key and mouse button goes through down(): it looks up the action (F.actOf, f-binds.js) and does it.
    addEventListener('keydown', e => {
      if (H.typing || F.state === 'title' || F.state === 'loading') return;
      if (F.state === 'menu' && e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) { if (e.code === 'Escape') F.resume(); return; }      // typing or pasting in the menu
      const a = F.actOf(e.code);
      if (e.code === 'Tab' || e.code === 'Space' || e.code === 'KeyF' && e.ctrlKey || a === 'pack' || a === 'chat') e.preventDefault();
      if (e.repeat) return;
      if (F.state === 'menu') { if (e.code === 'Escape' || a === 'pause') F.resume(); return; }
      if (F.uiOpen && e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) { if (e.code === 'Escape' || e.code === 'Enter') e.target.blur(); return; }   // naming a kit
      down(e.code, a);
    });
    function down(k, a) {
      if (F.uiOpen) { if (k === 'Escape' || a === 'pack') F.ui.close(); else if (a === 'pause') { F.ui.close(); openMenu(); } else if (a === 'bandage' && me && !me.out) { F.ui.close(); bandage(); } return; }
      if (a === 'pack') { if (me && F.state === 'play' && !me.out && !me.downed) F.ui.open('pack'); return; }
      if (a === 'pause') { openMenu(); return; }
      if (k === 'Escape') { if (H.mapOpen) { H.toggleMap(false); F.relock(true); } else if (H.calls) H.toggleCalls(false); else if (H.resting) H.toggleRest(false); else openMenu(); return; }
      keys[k] = true; if (!me || F.state !== 'play') return;
      if (a === 'chat') { H.openChat(); return; }
      if (a === 'map') { H.toggleMap(); if (!H.mapOpen) F.relock(true); return; }
      if (a === 'calls') { H.toggleCalls(); return; }
      if (a === 'photo') { F.photo = !F.photo; document.body.classList.toggle('photo', F.photo); return; }
      // the number keys choose in the radio calls, the safehouse list and a vote, whatever they are set to do
      if (/^Digit[0-9]$/.test(k) && (H.calls || H.resting || (F.vote && F.vote.mine === undefined && +k.slice(5) <= 2))) {
        const n = +k.slice(5) || 10;
        if (H.calls) H.call(n - 1);
        else if (H.resting) { const w = H.restList[n - 1]; if (w !== undefined) { H.toggleRest(false); F.restAsk(w); } }
        else F.voteCast(n === 1);
        return;
      }
      if (/^w[1-4]$/.test(a)) { const n = +a[1]; if (!me.downed && n <= ars.slots.length) ars.select(n - 1); return; }
      if (F.dev) {
        // dev mode: the hour and the weather
        if (k === 'BracketRight' || k === 'BracketLeft') { F.absH = Math.max(0, F.absH + (k === 'BracketRight' ? 1 : -1)); const h = Math.floor(F.absH % 24); H.toast('The hour is ' + (h < 10 ? '0' : '') + h + ':00 or so.', 1.5); return; }
        if (k === 'KeyT' && F.testIsle && F.testIsle.made) { F.testIsle.reset(); return; }
        if (k === 'KeyO') { F.devWx = ((F.devWx | 0) + 1) % 5; H.toast('Weather: ' + ['as it comes', 'clear', 'rain', 'storm', 'fog'][F.devWx] + '.', 2); return; }
      }
      if (me.out) return;
      if (a === 'use') pressF = true;
      else if (a === 'ping') doPing();
      else if (a === 'jump') {
        jumpPressed = true;
        if (F.godly && me.veh < 0 && !me.downed) { const t = performance.now(); if (t - spaceT < 320) { spaceT = 0; ctl.devFly = !ctl.devFly; H.toast(ctl.devFly ? 'Flying. ' + F.keyOf('jump') + ' climbs, ' + F.keyOf('crouch') + ' sinks, ' + F.keyOf('sprint') + ' is fast. Double-tap ' + F.keyOf('jump') + ' to walk again.' : 'On foot again.', 3); } else spaceT = t; }
      }
      else if (me.downed) return;
      else if (a === 'aim') { if (+F.opts.aimT) aimOn = !aimOn; }
      else if (a === 'sprint') { if (+F.opts.sprintT) sprintOn = !sprintOn; }
      else if (a === 'reload' && me.veh >= 0 && me.seat === 0) { const V = F.veh.list[me.veh]; if (!V.def.boat) F.phys.radio(V); }
      else if (a === 'reload') ars.startReload();
      else if (a === 'mode') { const t = ars.toggleMode(); if (t) H.toast(t, 1.2); }
      else if (a === 'pistol') { const i = ars.slots.findIndex(s => (s.def.base || s.def).id === 'hush'); if (i >= 0) ars.select(i); }
      else if (a === 'crouch') { if (me.veh < 0 && !ctl.devFly && G.settings.crouchToggle && !ctl.slide()) ctl.toggleStance(1); if (ctl.cramped) { ctl.cramped = 0; H.toast('No room to stand up here.', 1.2); } }
      else if (a === 'prone') { if (me.veh < 0 && !ctl.dive()) ctl.toggleStance(2); if (ctl.cramped) { ctl.cramped = 0; H.toast('No room to get up here.', 1.2); } }
      else if (a === 'light') { const V = F.myCar(); if (V) { if (V.def.hiBeam && V.lightsOn && !V.high) V.high = true; else { V.lightsOn = !V.lightsOn; V.high = false; } } else if (me.veh < 0) me.light = !me.light; if (A.ok) A.ui(); }
      else if (a === 'bandage') bandage();
      else if (a === 'throw') { if (me.veh < 0 || me.seat > 0) F.phys.throwNade(); }
      else if (a === 'bino') F.phys.bino(!F.phys.binoOn);
      else if (a === 'grapple' && F.myCar() && F.myCar().def.id === 'mudder') F.own.winch(F.myCar());
      else if (a === 'grapple') { if (F.tools) F.tools.grapple(); }
      else if (a === 'flare') { if (F.tools) F.tools.flare(); }
      else if (a === 'rest') {
        if (me.veh < 0 && (F.inSafehouse(me.x, me.z) || F.own.camp(me.x, me.z))) H.toggleRest();
        else if (ars.slot && ars.slot.def.therm) { ars.thermOn = !ars.thermOn; if (A.ok) A.ui(); H.toast(ars.thermOn ? 'Thermal view on.' : 'Normal view.', 1.5); }
        else H.toast('You can only rest inside a safehouse the squad has found.', 2.5);
      }
    }
    addEventListener('keyup', e => { keys[e.code] = false; });
    addEventListener('blur', () => { for (const k in keys) keys[k] = false; aimOn = sprintOn = false; });
    cv.addEventListener('mousedown', e => {
      if (F.state !== 'play') return; try { A.resume(); } catch (err) { /* no sound is no reason to lose the click */ }
      if (F.uiOpen) { F.ui.close(); return; }
      if (!F.testMode && !F.freeMouse && document.pointerLockElement !== cv) { F.relock(true); return; }
      if (e.button !== 0) e.preventDefault();
      down('Mouse' + e.button, F.actOf('Mouse' + e.button));
    });
    addEventListener('mouseup', e => { keys['Mouse' + e.button] = false; if (e.button > 2 && F.state !== 'title') e.preventDefault(); });
    addEventListener('auxclick', e => { if (e.button > 2 && F.state !== 'title') e.preventDefault(); });     // the side buttons must not go back a page
    cv.addEventListener('contextmenu', e => e.preventDefault());
    let mLast = 0, mAt = 0;
    addEventListener('mousemove', e => {
      if (F.state !== 'play' || !F.mouseLive() || !ctl || me.out) return;
      // One movement far bigger than the ones round it is the browser's fault, not the hand's: leave it out.
      const dx = e.movementX || 0, dy = e.movementY || 0, mag = Math.hypot(dx, dy);
      if (e.timeStamp - mAt > 120) mLast = 0; mAt = e.timeStamp;
      if (mag > 1200 || (mag > 160 && mag > 5 * (mLast + 14))) { mLast = Math.min(mag * 0.35, 60); return; }
      mLast = mag;
      const k = Math.tan(fovNow * Math.PI / 360) / Math.tan(FOV * Math.PI / 360);
      ctl.look(dx * k, dy * k);
    });
    addEventListener('wheel', e => { if (F.state !== 'play' || !me) return; if (H.mapOpen) { F.mapZoomBy(e.deltaY); F.drawMap($('map')); } else if (!me.downed && !me.out && F.mouseLive()) ars.cycle(e.deltaY > 0 ? 1 : -1); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== cv && F.state === 'play' && !H.typing && !F.testMode && !F.uiOpen && !(F.dev && H.mapOpen)) openMenu(); });
  }
  function openMenu() { if (F.state !== 'play') return; F.state = 'menu'; for (const k in keys) keys[k] = false; aimOn = sprintOn = false; H.toggleMap(false); H.toggleCalls(false); H.toggleRest(false); if (F.uiOpen) F.ui.close(); H.openMenu(); }    // the mouse stays captured: f-cursor.js draws the arrow
  // A mark where you are looking, for the whole squad.
  function doPing() {
    if (!me || me.out) return;
    const cp = Math.cos(pose.pitch), dx = Math.sin(pose.yaw) * cp, dy = Math.sin(pose.pitch), dz = -Math.cos(pose.yaw) * cp; let lo = 1, hi = 0;
    for (let d = 6; d <= 420; d += 6) { if (!world.los(pose.x, pose.y, pose.z, pose.x + dx * d, pose.y + dy * d, pose.z + dz * d)) { hi = d; break; } lo = d; }
    if (!hi) { H.toast('Nothing there to mark.', 1.5); return; }
    for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (world.los(pose.x, pose.y, pose.z, pose.x + dx * m, pose.y + dy * m, pose.z + dz * m)) lo = m; else hi = m; }
    F.ping(pose.x + dx * lo, pose.y + dy * lo, pose.z + dz * lo);
  }
  // A bandage (from your belt, or failing that your pack) or a medkit (from your pack): both take your hands for a while.
  function bandage(kit) {
    if (bandT > 0 || me.downed || me.out || (me.veh >= 0 && me.seat === 0)) return;
    if (me.hp >= 100) { H.toast('You are not hurt.', 1.5); return; }
    if (kit ? !F.packCount('medkit') : F.bandages <= 0 && !F.packCount('band')) { H.toast(kit ? 'You have no medkit.' : 'No bandages left.', 2); return; }
    bandKit = !!kit; bandDur = bandT = kit ? 8 : 5; F.phys.act('band', bandDur);
  }
  F.useBase = id => bandage(id === 'medkit'); if (!F.useItem) F.useItem = F.useBase;          // (f-story and f-phys add to it before this loads)
  F.cancelBusy = function () { if (bandT > 0 && bandT < bandDur - 0.4) { bandT = 0; H.toast(bandKit ? 'You dropped what you were doing. Start again.' : 'The bandage slipped. Start again.', 2); } revT = 0; };

  // ================================================================ one step of the game
  let lastRaf = 0, unseen = false;                                // (a tab behind another gets no frames either, and does not always say it is hidden)
  // (0.22.1) pictures a second, counted over half a second (a wait while the window was hidden is not counted)
  let fpsN = 0, fpsT = 0; F.fps = 0;
  function countFrame(now) { if (now - lastRaf > 1000) { fpsN = 0; fpsT = now; return; } fpsN++; if (now - fpsT >= 500) { F.fps = Math.round(fpsN * 1000 / (now - fpsT)); fpsN = 0; fpsT = now; } }
  function frame(t) { requestAnimationFrame(frame); const now = performance.now(); countFrame(now); lastRaf = now; step(lastRaf, true); }
  function step(t, draw) {
    const dt = Math.min(0.1, (t - last) / 1000); if (dt <= 0.001) return; last = t;
    if (F.state === 'title') { if (chunks && world) { try { titleStep(dt, draw); } catch (err) { oops(err); } } return; }
    if (F.state !== 'play' && F.state !== 'menu') return;
    unseen = !draw;
    try {
      const a = performance.now(); try { sim(dt); } catch (err) { oops(err); } const b = performance.now();
      // (0.16.2) the picture is drawn even when the step failed, so one bad error never freezes the screen
      if (draw) guard('draw', render); const c = performance.now(), P = F.perf;
      P.sim += (b - a - P.sim) * 0.05; if (b - a > P.simMax) P.simMax = b - a; if (draw) P.draw += (c - b - P.draw) * 0.05;
    } catch (err) { oops(err); }
  }
  F.perf = { sim: 0, simMax: 0, draw: 0 };                        // milliseconds a step of the game and a picture take (smoothed)
  const said = {};
  // (the same error again is shown at most once a minute)
  function oops(err) { const k = String(err && err.message), t = performance.now(); if (said[k] > t) return; said[k] = t + 60000; console.error('Greyline, Forgotten:', err); const el = $('oops'); el.textContent = 'Something went wrong: ' + k + '  (a screenshot of this helps)'; el.style.display = 'block'; setTimeout(() => { el.style.display = 'none'; }, 15000); }
  function guard(label, f) { try { f(); } catch (err) { err.message = label + ': ' + err.message; oops(err); } }

  function copyMe() {
    me.x = ctl.x; me.y = ctl.y; me.z = ctl.z; me.vx = ctl.vx; me.vy = ctl.vy; me.vz = ctl.vz; me.yaw = ctl.yaw; me.pitch = ctl.pitch; me.stance = ctl.stance; me.eye = ctl.eye;
    me.onGround = ctl.onGround; me.sprinting = ctl.sprinting; me.swimming = ctl.swimming; me.depth = ctl.depth; me.onLadder = ctl.onLadder; me.mantle = ctl.mantle; me.stamina = ctl.stamina;
    me.ads = ars ? ars.ads : 0; me.dead = me.downed || me.out; me.flash = !!(ars && ars.slot && !ars.slot.sup && ars.shotT < 0.08);
    const s = ars && ars.slot; if (s) { const id = (s.def.base || s.def).id, wi = F.WIDS.indexOf(id); if (wi >= 0 && wi !== me.wi) F.setGun(me, wi); }
  }
  let hornT = 0;
  function sim(dt) {
    F.clock += dt;
    const playing = F.state === 'play' && !H.typing && !F.uiOpen, V = me.veh >= 0 ? F.veh.list[me.veh] : null, driver = !!V && me.seat === 0;
    const hd = F.held; inp.fwd = playing ? (hd('fwd') ? 1 : 0) - (hd('back') ? 1 : 0) : 0; inp.side = playing ? (hd('right') ? 1 : 0) - (hd('left') ? 1 : 0) : 0;
    if (!playing || inp.fwd <= 0 || me.downed || me.veh >= 0 || (ctl && ctl.stamina <= 1)) sprintOn = false;
    if (!playing || me.downed || me.out || me.veh >= 0) aimOn = false;
    inp.sprint = playing && (+F.opts.sprintT ? sprintOn : hd('sprint')) && !me.downed; inp.jump = playing && hd('jump') && !me.downed; inp.jumpPressed = playing && jumpPressed && !me.downed; inp.crouchHeld = playing && hd('crouch');
    inp.fire = playing && (hd('fire') || fireHeld); inp.ads = playing && (adsForce || adsHeld || (+F.opts.aimT ? aimOn : hd('aim')));
    if (F.phys.binoOn) { inp.fire = inp.ads = false; inp.sprint = false; }
    if (me.out || F.phys.stunned()) { inp.fwd = inp.side = 0; inp.fire = inp.ads = inp.jump = inp.jumpPressed = inp.sprint = false; }
    // dev mode: never short of anything; at full power never hurt and never reloading either
    if (F.dev) { if (F.godly) me.hp = 100; F.bandages = F.beltMax(); F.nades = F.nadeMax(); for (const Vx of F.veh.list) if (Vx.occ[0] === me.id) Vx.fuel = 100; for (const s of ars.slots) if (s.def.mag) { s.reserve = s.def.mag * (s.def.mags || 1); } if (F.godly && ars.slot && ars.slot.def.mag) ars.slot.mag = ars.slot.def.mag; }
    if (me.downed) { ctl.stance = 2; if (ars.slot && !ars.slot.def.model.pistol) { const i = ars.slots.findIndex(s => s.def.model.pistol); if (i >= 0) ars.select(i); } }
    // a bandage takes five seconds of your hands
    if (bandT > 0) { const b0 = bandT; bandT -= dt; if (Math.floor(b0 * 1.4) !== Math.floor(bandT * 1.4) && A.ok) A.rip(); if (me.downed || me.out) bandT = 0; else if (bandT <= 0) {
      if (bandKit) { if (F.packTake('medkit', 1)) { me.hp = 100; H.toast('Patched up.', 1.5); } }
      else if (F.bandages > 0 || F.packTake('band', 1)) { if (F.bandages > 0) F.bandages--; me.hp = Math.min(100, me.hp + (F.perks.me('dress') ? 69 : 60)); H.toast('Bandaged.', 1.5); }
    } }
    ars.busy = bandT > 0 || revT > 0 || driver || me.out || !!F.handsBusy; ars.away += ((bandT > 0 || revT > 0 || ctl.swimming ? 1 : 0) - ars.away) * Math.min(1, dt * 8);
    if (V) {
      // In the car. At the wheel: W S drive, A D steer, Space brakes. In any other seat you ride, and can shoot.
      if (driver) {
        const dry = !(V.fuel > 0) && !F.dev; if (dry && inp.fwd && (dryT -= dt) <= 0) { dryT = 6; H.toast('The tank is empty. Get out and hold F ' + (V.def.boat ? 'beside the boat' : 'at the back') + ' to pour in a fuel can.', 4); }
        const yaw0 = V.yaw; F.veh.drive(V, dry ? 0 : inp.fwd, inp.side, playing && F.held('jump'), dt); ctl.yaw += V.yaw - yaw0; F.veh.runOver(V, me);
        // the fire button sounds the horn at the wheel
        if (inp.fire && V.hp > 0) { if ((hornT -= dt) <= 0) { hornT = V.def.hn === 3 ? 1.5 : 0.38; F.phys.horn(V); } } else hornT = 0;
        inp.fire = inp.ads = false;
      }
      const s = F.seatPos(V, me.seat, 0);
      ctl.x = s[0]; ctl.z = s[2]; ctl.y = V.y; ctl.eye = V.def.eye; if (F.standSeat(V, me.seat)) { ctl.y = V.y + (V.def.standY || 1); ctl.eye = F.gunSeat(V, me.seat) ? 1.6 : 1.65; } ctl.vx = Math.sin(V.yaw) * V.v; ctl.vz = -Math.cos(V.yaw) * V.v; ctl.vy = 0;
      ctl.onGround = true; ctl.stance = 0; ctl.swimming = false; ctl.sprinting = false; ctl.slideT = 0; ctl.depth = 0; ctl.surfY = undefined; ctl.bobY = 0; ctl.roll = 0; ctl.viewOff = 0; ctl.dip = 0;
      ctl.kick *= 1 - Math.min(1, dt * 5); ctl.stamina = Math.min(100, ctl.stamina + 12 * dt);
    } else if (F.pinned(ctl, dt)) { ctl.slideT = 0; /* at a mounted gun, or caught in a trap */ } else { guard('player', () => ctl.update(dt, inp, chunks)); F.lootPush(ctl); }
    jumpPressed = false; F.phys.tick(dt); if (F.ai) F.ai.tick(dt); if (F.morrowTick) F.morrowTick(); if (F.roads) F.roads.tick(dt); if (F.cover) F.cover.tick(dt);
    // the edge of the world: open sea all round
    { const B = world.spots.bounds, x = clamp(ctl.x, B.x0, B.x1), z = clamp(ctl.z, B.z0, B.z1); if (x !== ctl.x || z !== ctl.z) { if (!V) { ctl.x = x; ctl.z = z; } else if (driver) { V.x += x - ctl.x; V.z += z - ctl.z; V.v *= 0.8; } if ((edgeT -= dt) <= 0) { edgeT = 4; H.toast('Nothing out there but open sea.', 3); } } else edgeT = Math.max(0, edgeT - dt); }
    // The sea is bitterly cold: a short swim is all anyone can stand, so the islands wait for a boat.
    if (ctl.swimming && !V && !F.godly && !me.downed && !me.out) {
      coldT += dt; if (coldT > 7 && !coldSaid) { coldSaid = true; H.toast('The sea is bitterly cold. Get out before it takes you.', 4); }
      if (coldT > 20 && (coldHurt += dt) > 1) { coldHurt = 0; F.hurt(8, me.x + 0.5, me.z, 'cold', null); if (me.downed) H.line(null, 'The cold took you.'); else H.toast('The cold is killing you. Get to the shore.', 2); }
    } else { coldT = Math.max(0, coldT - dt * 2.5); if (coldT <= 0) coldSaid = false; }
    copyMe();
    guard('guns', () => ars.update(dt, inp, ctl));
    for (const e of ars.ev) if (e.t === 'xbolt') F.boltStuck(e); else if (e.t === 'gl') F.phys.blast(e.x, e.y, e.z, e.R, e.dmg, true);
    if (ars.fired) {
      ars.fired = false; const loud = ars.noiseR * (1 - 0.4 * weather.mask); F.hudLoud = Math.max(F.hudLoud || 0, Math.min(1, loud / 280));
      if (F.auth()) { F.foes.noise(me.x, me.z, loud); if (F.cover) F.cover.shot(me); F.shotNear(me.x, me.z, ars.noiseR); if (ars.noiseR > 100) { F.folkScare(me.x, me.z); F.wildScare(me.x, me.z, 170); } }
    }
    copyMe(); F.flushShots();
    guard('squad', () => F.squadTick(dt));
    for (const e of F.squad) if (!e.local && e.here) F.interp(e, dt);
    interact(dt, playing);
    envNowIfHidden();
    guard('world', () => F.worldTick(dt, env));
    guard('supplies', () => { F.itemsTick(dt); F.rooms.tick(); F.saveTick(dt); }); guard('jobs', () => F.jobTick(dt)); guard('perks', () => F.perks.tick(dt));
    // weather, and whether there is a roof over you
    let exposed = 0; if (!V && weather.shelter < 0.4) exposed = 1;
    weather.update(dt, F.absH % 96, pose.x, pose.z, exposed, pose.y);
    for (const e of weather.events) if (A.ok) A.thunder(e.d); weather.events.length = 0;
    if ((shelterT -= dt) <= 0) {
      shelterT = 0.25; let roof = 0; const bl = world.solidGrid.get(((ctl.z / 16) | 0) * G.GW + ((ctl.x / 16) | 0)), S = world.solids;
      if (bl && !V) for (const o of bl) { if (S[o + 6] < ctl.y + 1.6 || S[o + 6] > ctl.y + 7) continue; const ax = ctl.x - S[o], az = ctl.z - S[o + 1]; if (Math.abs(ax * S[o + 4] + az * S[o + 5]) < S[o + 2] && Math.abs(-ax * S[o + 5] + az * S[o + 4]) < S[o + 3]) roof = 1; }
      if (!roof && !V && weather.coverAt(ctl.x, ctl.z) > 2.2) roof = 0.7;
      weather.shelterWant = roof;
    }
    weather.shelter += ((weather.shelterWant || 0) - weather.shelter) * Math.min(1, dt * 4);
    if (weather.rain > 0.05) weather.splash(dt, pose.x + Math.sin(pose.yaw) * 5, pose.z - Math.cos(pose.yaw) * 5, 1);
    { const onRoad = world.roadMask && world.roadMask[Math.min(G.V - 1, (ctl.z / 4 + 0.5) | 0) * G.V + Math.min(G.V - 1, (ctl.x / 4 + 0.5) | 0)] > 110; ctl.slow = Math.max(onRoad ? 0.04 * weather.wet : 0.14 * weather.wet, F.phys.limp(), F.phys.dragging() ? 0.62 : 0, me.downed ? 0.45 : 0); }
    fx.update(dt);
    playerPose();
    // the news, out
    if (N.peers.size && (netT -= dt) <= 0) { if (N.mode === 'guest') { netT = 0.05; F.sendMine(); } else { netT = 0.066; F.sendAll(); } }
    guard('sound', () => sounds(dt));
    ars.ev.length = 0; F.foes.ev.length = 0; F.veh.ev.length = 0; world.events.length = 0;          // (emptied even when the sounds failed, or they pile up)
    chunks.update(pose.x, pose.z, unseen ? 2 : 5);
    guard('hud', () => H.tick(dt));
    pressF = false;
  }

  // What F does here, and the words on the screen that say so.
  function interact(dt, playing) {
    F.prompt = ''; F.progress = 0; const f = playing && pressF, held = playing && F.held('use'); F.phys.dragStop();
    if (me.out || me.downed) { revT = 0; F.handsBusy = false; return; }
    if (bandT > 0) { F.prompt = bandKit ? 'Using the medkit...' : 'Bandaging...'; F.progress = 1 - bandT / bandDur; F.handsBusy = false; return; }
    if (me.veh >= 0) {
      const V = F.veh.list[me.veh]; F.prompt = '<b>F</b> get out'; F.handsBusy = false;
      // Slow: step out. Fast: throw yourself out and roll (it hurts by the speed). Far too fast: it will not let you.
      if (f) { const sp = Math.abs(V.v); if (sp > 19.5) H.toast('Far too fast to jump out. Slow down first (' + F.keyOf('jump') + ' brakes).', 2); else if (sp > 4.2 && F.phys) F.phys.bail(V); else F.leaveSeat(true); }
      return;
    }
    if (F.pinPrompt(f)) return;
    let down = null; for (const e of F.squad) if (e.here && !e.local && e.downed && Math.hypot(e.x - me.x, e.y - me.y, e.z - me.z) < 2.6) down = e;
    if (down) {
      const shot = F.packCount('shot') > 0, need = shot ? 1 : F.REVIVE * (F.perks.me('lift') ? 0.8 : 1); F.handsBusy = false;
      F.prompt = 'Hold <b>F</b> to help ' + esc(down.name) + ' up' + (shot ? ' with a revive shot' : '') + ', or hold <b>F</b> and walk to drag them to cover';
      // holding F and walking: pull them along instead (it does not count toward getting them up)
      if (held && (inp.fwd || inp.side)) { revT = 0; F.phys.drag(down, dt); F.prompt = 'Dragging ' + esc(down.name) + '   (let go of <b>F</b> to stop)'; return; }
      if (held && revT >= 0) { revT += dt; F.progress = revT / need; if (revT >= need) { if (shot) F.packTake('shot', 1); F.revive(down, shot); revT = -1; H.toast('You got ' + down.name + ' back up.', 3); } } else if (!held) revT = 0;
      return;
    }
    revT = 0; if (F.perks.surgeon(dt, held)) return;
    if (F.facInteract(dt, f, held, 1) || F.jobInteract(dt, f, held) || F.lootInteract(dt, f, held) || F.facInteract(dt, f, held, 0)) return;
    const V = F.nearCar(me.x, me.y, me.z);
    if (V && F.phys.flipped(V, dt, held)) return;          // on its side or its roof: push it back over first
    if (V) { const k = F.freeSeat(V); F.prompt = (F.gunSeat(V, k) ? '<b>F</b> man the truck\'s machine gun' : k === 0 ? '<b>F</b> ' + (V.def.two || V.def.id === 'quad' || V.def.id === 'jetski' ? 'get on' : V.def.boat ? 'take' : 'drive') + ' the ' + F.carName(V) : k > 0 ? (F.standSeat(V, k) ? '<b>F</b> climb into the back of the truck' : '<b>F</b> ride in the ' + F.carName(V)) : V.occ.length > 1 ? 'It is full' : 'Someone is on it') + (F.carNote || ''); if (f && k >= 0) F.seatAsk(V.id, k); return; }
    const d = G.nearDoor(world, me.x, me.y, me.z);
    if (F.rooms.door(d, dt, held)) { /* a supply room still locked (f-rooms.js) */ }
    else if (d && d.locked && !d.sealed && F.phys.breach(d, dt, held)) { /* a charge being set */ }
    else if (d && d.locked && !d.sealed) { F.prompt = F.phys.steel(d) ? 'A locked steel door' + (F.packCount('breach') ? '' : ' (it needs a breach charge)') : '<b>F</b> kick the locked door (loud)'; if (f) F.useDoor(d); }
    else if (d && d.sealed && d.lockText) { if (F.morrowTick) F.morrowTick(); F.prompt = d.lockText; }
    else if (d) { if (d.lock === 'morrow' && F.morrowTick) F.morrowTick(); F.prompt = '<b>F</b> ' + (d.open ? 'close' : 'open') + ' the door' + (d.lock === 'morrow' ? ' (keypad: 7316)' : ''); if (f) F.useDoor(d); }
    else if (F.jobLate(f)) { /* told to wait */ }
    else if (!F.vote && !H.resting && F.inSafehouse(me.x, me.z)) F.prompt = F.safeMask & (F.safeMask - 1) ? '<b>T</b> rest, or go to another safehouse' : '<b>T</b> rest until dawn or dusk';
    if (!F.prompt && F.phys.canOut) F.prompt = '<b>' + F.keyOf('jump') + '</b> climb out of the water';
    if (!F.prompt && F.phys.pushing) F.prompt = 'Pushing the ' + F.carName(F.phys.pushing) + ' by hand';
    if (!F.prompt && !F.vote && !H.resting && F.own.camp(me.x, me.z)) F.prompt = '<b>T</b> rest at the camper';
    if (H.resting && !F.inSafehouse(me.x, me.z) && !F.own.camp(me.x, me.z)) H.toggleRest(false);
    if (!F.prompt && !F.testMode && !F.freeMouse && F.state === 'play' && document.pointerLockElement !== $('view')) F.prompt = 'Click the picture to look around';
  }

  // ================================================================ where the eyes are
  function playerPose() {
    fovNow = ars.fov(FOV + ctl.kick * 5);
    pose.x = ctl.x; pose.y = ctl.eyeY(); pose.z = ctl.z; pose.yaw = ctl.yaw; pose.pitch = ctl.pitch; pose.roll = ctl.roll; pose.fov = fovNow;
    const pk = ars.kick * Math.min(1.6, 0.4 + ars.slot.def.rec * 0.35) * (ars.slot.sup ? 0.7 : 1);
    if (pk > 0.01) { pose.fov += pk * 1.2; pose.roll += (Math.random() - 0.5) * pk * 0.016; }
    if (me.veh >= 0) {
      const V = F.veh.list[me.veh], e = F.seatPos(V, me.seat, V.def.eye), k = Math.cos(ctl.yaw - V.yaw);
      pose.x = e[0]; pose.y = e[1]; pose.z = e[2]; pose.pitch = ctl.pitch + (V.pitch + V.dive) * k; pose.roll = (V.roll + V.lean * 0.4) * k;
      if (me.seat === 0) pose.fov = FOV + Math.min(6, Math.abs(V.v) * 0.25);
    }
    if (bandT > 0) pose.pitch -= 0.35 * sm(0, 0.5, bandDur - bandT) * sm(0, 0.5, bandT);
    F.phys.cam(pose);
  }

  // ================================================================ the light and the weather for this moment
  // Haldrey's sky: grey most of the time, with a clear spell now and then (a low number is a full sky).
  function coverAt(h) { if (F.dev && F.devWx === 1) return 0.8; const v = Math.sin(h * 0.61 + 1.3) + 0.8 * Math.sin(h * 0.27 + 4.1); return 0.3 + 0.42 * sm(0.75, 1.35, v); }
  function envNow(hour) {
    const q = G.QUALITY[quality]; world.weightsAt(pose.x, pose.z, w3);
    let fk = 0; haze[0] = haze[1] = haze[2] = 0;
    for (let k = 0; k < world.nb; k++) { const b = world.biomes[k]; fk += b.fogK * w3[k]; haze[0] += b.haze[0] * w3[k]; haze[1] += b.haze[1] * w3[k]; haze[2] += b.haze[2] * w3[k]; }
    const hr = hour === undefined ? F.absH : hour; G.computeEnv(hr % 24, haze, env);
    env.cover = coverAt(hr);
    fogK = weather.apply(env, fk / (q.view * 0.6)) * G.settings.haze; env.dim = 1;
    // (0.26: a short draw distance thickens the haze; the oil rigs keep at least the clear air of Medium, but real fog and rain still hide them)
    { const b = fk / (q.view * 0.6), wx = weather.visDraw < 9e4 ? 2.08 / weather.visDraw : 0; chunks.farHaze = Math.max(b * Math.min(1, q.view / G.QUALITY.med.view), wx) / Math.max(b, wx); }
    if (F.envMore && hour === undefined) fogK *= F.envMore(env, pose);
    if (F.phys.under && hour === undefined) fogK = F.phys.murk(env, ctl.surfY - pose.y);
  }
  function envNowIfHidden() { if (unseen) envNow(); }
  function addLight(x, y, z, rad, r, g, b) {
    const i = LB.n < 8 ? LB.n++ : 7 - (extraLights++ % 3); G.setRoom(LB, i, null);
    LB.lp[i * 4] = x; LB.lp[i * 4 + 1] = y; LB.lp[i * 4 + 2] = z; LB.lp[i * 4 + 3] = rad; LB.lc[i * 3] = r; LB.lc[i * 3 + 1] = g; LB.lc[i * 3 + 2] = b;
  }
  // A hand lamp: a faint beam in the air and a pool of light where it lands.
  function torch(x, y, z, yaw, pitch) {
    const cp = Math.cos(pitch), dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(yaw) * cp, rx = Math.cos(yaw), rz = Math.sin(yaw);
    G.cone(beamMb, x + rx * 0.22 + dx * 0.4, y - 0.3, z + rz * 0.22 + dz * 0.4, dx, dy, dz, 14, 3.2, 255, 240, 210, 26);
    let lo = 0.6, hi = 13; if (!world.los(x, y, z, x + dx * hi, y + dy * hi, z + dz * hi)) { for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (world.los(x, y, z, x + dx * m, y + dy * m, z + dz * m)) lo = m; else hi = m; } } else lo = hi;
    const d = Math.max(0.6, lo - 0.6); addLight(x + dx * d, y + dy * d + 0.2, z + dz * d, 5 + d * 0.5, 1.15, 1.05, 0.86);
  }

  // Your own soldier: from the chest down when you look at your feet, sitting when you are in the car.
  function writeSelf() {
    selfMb.n = 0; selfSh.n = 0; if (me.out) return;
    const P = SP, s = ars.slot, gm = s && s.def.model;
    P.sit = 0; P.fp = false; P.noHead = false; P.lie = 0; P.dead = 0; P.aim = 0; P.aimPitch = 0; P.alert = 1; P.carry = 0; P.hands = P.feet = null; P.headYaw = 0; P.flinch = 0; P.t = F.clock; P.seed = 3; P.handTurn = 0; P.wheelTurn = 0;
    P.gun = gm ? G.tpGun(gm) : null; P.extra = gm ? gm.tpx : null;
    if (me.veh >= 0 && F.standSeat(F.veh.list[me.veh], me.seat)) return;
    if (me.veh >= 0) { const V = F.veh.list[me.veh], seats = V.def.model.seats || [V.def.seat], st = seats[me.seat] || seats[0]; F.veh.basis(V); F.veh.sit(selfMb, V, st, me.kit, me.seat === 0, null, false, true); F.veh.sit(selfSh, V, st, me.kit, me.seat === 0, null, true, false); return; }
    if (ctl.swimming || ctl.mantle) { F.phys.arms(selfMb, ctl, me.kit); return; }
    const sp = Math.hypot(ctl.vx, ctl.vz), sy = Math.sin(ctl.yaw), cy = Math.cos(ctl.yaw);
    P.ph = ctl.bob; P.walk = ctl.onGround ? Math.min(1, sp / 1.5) : 0; P.run = ctl.sprinting ? 1 : 0;
    P.lie = ctl.stance === 2 ? clamp((1.1 - ctl.eye) / 0.6, 0, 1) : 0; P.crouch = P.lie ? 0 : clamp((1.7 - ctl.eye) / 0.6, 0, 1);
    P.aim = ars.ads; P.aimPitch = ctl.pitch;
    const back = 1.45 * P.lie, bx = ctl.x - sy * back, bz = ctl.z + cy * back;
    Fg.write(selfSh, me.kit, bx, ctl.y, bz, ctl.yaw, P, true);
    if (!P.lie && ctl.onLadder < 0) { P.fp = true; Fg.write(selfMb, me.kit, ctl.x - sy * 0.17, ctl.y, ctl.z + cy * 0.17, ctl.yaw, P, false); }
  }

  // ================================================================ drawing a frame
  function render() {
    const q = G.QUALITY[quality], foes = F.foes, veh = F.veh, night = () => 1 - sm(-0.05, 0.14, env.sunH);
    envNow();
    if (me.veh < 0 && !me.out) { const P = R.push; P[0] = ctl.x; P[1] = ctl.z; P[2] = ctl.y + 0.3; P[3] = ctl.stance === 2 ? 0.6 : 1; } else R.push[3] = 0;
    wxNow();
    // through a scope or binoculars the picture is drawn finer, so a far man is more than a few pixels (4x and up: twice the lines)
    const zm = Math.tan(FOV * Math.PI / 360) / Math.tan(pose.fov * Math.PI / 360), b0 = F.lines0 || 270, ln = zm > 2.05 ? Math.min(1080, Math.round(b0 * Math.min(2, zm / 2) / 30) * 30) : b0;
    if (R.lines !== ln) { R.lines = ln; R.resize(); }
    R.cam.near = ctl.depth > 0.5 && me.veh < 0 ? 0.08 : 0.25;          // your eyes are a hand's width off the water: any further and it is cut away in front of you
    R.setCamera(pose.x, pose.y, pose.z, pose.yaw, pose.pitch, G.farSee(world, pose, q.view * 1.15), pose.roll, pose.fov);
    drawRest(q, foes, veh, night);
    mirror(q, veh);
  }
  // The rear-view mirror at the wheel of a car or a truck: a small second picture of the road behind, flipped the way a
  // mirror shows it. Left out on the Low picture setting, which keeps the old speed.
  const MIRROR_OF = { car: 1, scout: 1, pickup: 1, truck: 1, tractor: 1, apc: 1, armour: 1, buggy: 1, wagon: 1, muscle: 1, mudder: 1, camper: 1, duck: 1 };
  function mirror(q, veh) {
    if (quality === 'low' || me.veh < 0 || me.seat !== 0 || me.out || H.mapOpen || F.uiOpen) return;
    const V = veh.list[me.veh]; if (!V || !MIRROR_OF[V.def.id] || V.hp <= 0) return;
    const gl = R.gl, cw = R.canvas.width, ch = R.canvas.height, w = Math.round(cw * 0.22), h = Math.round(w * 0.27), asp = R.aspect;
    F.veh.basis(V); const f = V.f, u = V.u, r = V.r, k = V.def.len * 0.5 + 0.4, ey = V.def.eye + 0.25;
    const view = (x, y, w, h, px, py, pz, yaw, far, fov) => {
      gl.enable(gl.SCISSOR_TEST); gl.scissor(x - 3, y - 3, w + 6, h + 6); gl.clearColor(0.07, 0.07, 0.06, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.scissor(x, y, w, h);
      R.vp = [x, y, w, h]; R.aspect = -w / h;                           // (a negative width flips it left to right)
      R.setCamera(px, py, pz, yaw, -0.05 - (V.pitch || 0), far, 0, fov);
      R.begin(env, F.clock, fogK); chunks.draw(R.cam.planes);
      R.objBegin(); if (F.foes.mb && F.foes.mb.n) R.dyn(F.foes.mb); if (F.foes.mbFar && F.foes.mbFar.n) R.dyn(F.foes.mbFar); if (G.Figure.farSet && G.Figure.farSet.mb.n) R.dyn(G.Figure.farSet.mb); R.dyn(veh.mb); if (squadMb.n) R.dyn(squadMb); R.objEnd();
    };
    view(Math.round((cw - w) / 2), ch - h - Math.round(ch * 0.025), w, h, V.x - f[0] * k + u[0] * ey, V.y - f[1] * k + u[1] * ey, V.z - f[2] * k + u[2] * ey, V.yaw + Math.PI, Math.min(q.view, 320), 20);
    // (0.18) the door mirrors, low on either side: what is behind and a little out from each flank
    if (V.def.sideMir) {
      const sw = Math.round(cw * 0.12), sh = Math.round(sw * 0.7), sy = Math.round(ch * 0.36), m = Math.round(cw * 0.015);
      for (const sx of [-1, 1]) { const px = V.x + r[0] * sx * 1.05 + u[0] * 1.35 + f[0] * 0.75, py = V.y + r[1] * sx * 1.05 + u[1] * 1.35 + f[1] * 0.75, pz = V.z + r[2] * sx * 1.05 + u[2] * 1.35 + f[2] * 0.75;
        view(sx < 0 ? m : cw - sw - m, sy, sw, sh, px, py, pz, V.yaw + Math.PI - sx * 0.2, Math.min(q.view, 200), 26); }
    }
    R.vp = null; R.aspect = asp; gl.disable(gl.SCISSOR_TEST);
    R.setCamera(pose.x, pose.y, pose.z, pose.yaw, pose.pitch, G.farSee(world, pose, q.view * 1.15), pose.roll, pose.fov);
  }
  // what the weather is doing, for the picture
  function wxNow() {
    R.windAmp = 0.3 * (1 + 1.8 * weather.wind); R.wet = weather.wet;
    {
      const X = R.wx3, day = clamp(env.sunH * 3 + 0.3, 0.12, 1), lean = Math.max(0, weather.wind - 0.15) * 0.42;
      X.puddle = weather.puddle; X.snowCov = weather.snowCov; X.rain = weather.rain; X.storm = clamp((weather.front - 0.45) * 2.2, 0, 1) * clamp(weather.rain * 2 + weather.snow, 0, 1); X.flash = weather.flash * 0.7;
      X.hf[0] = 0.05 * Math.pow(weather.fog, 1.2); X.hf[1] = weather.fogBase + 5; X.hf[2] = 9; X.hf[3] = 0.85;
      { const now = performance.now() / 1000, fdt = Math.min(0.1, now - (X.fbT || now)); X.fbT = now; const fd = X.fbD || (X.fbD = [0, 0]); fd[0] += G.wind.x * G.wind.s * 0.35 * fdt; fd[1] += G.wind.z * G.wind.s * 0.35 * fdt; }
      for (let i = 0; i < 12; i++) X.wall[i] = weather.wall[i]; for (let i = 0; i < 3; i++) X.wallCol[i] = weather.wallCol[i] * day;
      X.windV[0] = G.wind.x * lean; X.windV[1] = G.wind.z * lean;
      // (0.19) a rainbow for a few minutes after rain, when the sun is low enough and shining again
      { const now = performance.now() / 1000; if (weather.rain > 0.12 || X.rainT === undefined) X.rainT = weather.rain > 0.12 ? now : -1e9; const since = now - X.rainT;
        X.bow = G.settings.fx > 0 && since < 300 ? (1 - since / 300) * sm(0.02, 0.12, env.sunH) * (1 - sm(0.5, 0.7, env.sunH)) * clamp(env.shadow * 4, 0, 1) * (1 - clamp(weather.rain * 6, 0, 1)) : 0; }
    }
  }
  // ---- the title: the island from the air, the camera going slowly round the coast
  let tT = 0, titleH = 9; const TA0 = 4.6, tc = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  // how far out the shore is in each direction from the middle (the bay counts, the small islands do not), smoothed
  let shore = null; const SH = 120;
  function shoreAt(a) {
    if (!shore) {
      const m = world.spots.mid; shore = new Float32Array(SH);
      for (let i = 0; i < SH; i++) {
        const c = Math.cos(i / SH * Math.PI * 2), s = Math.sin(i / SH * Math.PI * 2); let r = 600, wet = 0;
        for (; r < 3900 && wet < 7; r += 20) wet = world.heightAt(m.x + c * r, m.z + s * r) < 0.6 ? wet + 1 : 0;
        shore[i] = r - 140;
      }
      for (let k = 0; k < 6; k++) { const o = shore.slice(); for (let i = 0; i < SH; i++) shore[i] = (o[(i + SH - 1) % SH] + 2 * o[i] + o[(i + 1) % SH]) / 4; }
    }
    const f = ((a / (Math.PI * 2)) % 1 + 1) % 1 * SH, i = Math.floor(f), t = f - i; return shore[i % SH] * (1 - t) + shore[(i + 1) % SH] * t;
  }
  function titleCam(dt) {
    tT += dt; const m = world.spots.mid, a = TA0 + tT * 0.0036, r = shoreAt(a) + 230, x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r, a2 = a + 0.42, r2 = shoreAt(a2) - 420, lx = m.x + Math.cos(a2) * r2, lz = m.z + Math.sin(a2) * r2;
    tc.x = x; tc.z = z; tc.y += (Math.max(world.heightAt(x, z), 0) + 58 - tc.y) * (dt > 0 ? Math.min(1, dt * 0.5) : 1); tc.pitch = -0.1;
    const yaw = Math.atan2(lx - x, -(lz - z)); let d = yaw - tc.yaw; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; tc.yaw = dt > 0 ? tc.yaw + d * Math.min(1, dt * 0.8) : yaw;
  }
  function titleStep(dt, draw) {
    F.clock += dt; titleCam(dt);
    pose.x = tc.x; pose.y = tc.y; pose.z = tc.z; pose.yaw = tc.yaw; pose.pitch = tc.pitch; pose.roll = 0; pose.fov = 58;
    weather.update(dt, titleH % 96, pose.x, pose.z, 0, pose.y); weather.events.length = 0; weather.shelter = 0;
    chunks.update(pose.x, pose.z, draw ? 5 : 2);
    if (!draw) return;
    const q = G.QUALITY[quality];
    envNow(titleH); R.push[3] = 0; wxNow();
    R.setCamera(pose.x, pose.y, pose.z, pose.yaw, pose.pitch, G.farSee(world, pose, q.view * 1.15), 0, pose.fov);
    G.updateLights(world, R.cam, env, F.clock, LB); beamMb.n = 0; LB.beams = beamMb; extraLights = 0; LB.glow.n = 0; LB.smoke.n = 0;
    R.det = 45; R.nv = false; R.therm = false; R.thK = 0; R.lights = LB;
    R.begin(env, F.clock, fogK); chunks.draw(R.cam.planes);
  }
  function drawRest(q, foes, veh, night) {
    G.updateLights(world, R.cam, env, F.clock, LB);
    beamMb.n = 0; LB.beams = beamMb; extraLights = 0;
    const driven = veh.list.find(V => V.occ[0] >= 0) || null;
    veh.lights(LB, driven, addLight);
    // hand lamps, yours and the others', after dark
    if (LB.night > 0.3) {
      if (me.light && me.veh < 0 && !me.out) torch(pose.x, pose.y, pose.z, pose.yaw, pose.pitch);
      for (const e of F.squad) if (e.here && !e.local && e.light && e.veh < 0 && !e.out && e.buf.length) torch(e.x, e.y + e.eye, e.z, e.yaw, e.pitch);
    }
    R.det = 45;
    { const nt = night(); foes.torches(LB, addLight, nt, R.cam); foes.glints(LB, nt, R.cam, F.clock); }
    // through a thermal scope that is switched on, warm things show white (rain and fog soak the heat up)
    R.nv = false; R.therm = !me.out && ars.thermal(); R.thK = R.therm ? clamp(weather.rain * 0.75 + weather.snow * 0.6 + weather.fog * 0.8, 0, 1) : 0;
    foes.therm = veh.therm = R.therm;
    fx.write(LB, ars.bullets);
    if (weather.bolt && (weather.bolt.t > 0.2 || weather.bolt.t < 0.13)) { const b = weather.bolt.pts; for (let i = 0; i < b.length; i += 3) LB.glow.v(b[i], b[i + 1], b[i + 2], 255, 244, 220, 255); }
    for (const s of weather.splashes) LB.smoke.v(s[0], s[1] + 0.04 + s[3] * 0.5, s[2], 230 * (1 - s[3] / 0.2), 235, 0, 5 + s[3] * 30);
    R.lights = LB;
    // the sun's shadows: buildings, trees, rocks and vehicles near you, drawn from the light first (Medium and up)
    const vm = veh.write(R.cam, Math.min(q.view, 900));
    R.smR = 0;
    if (G.settings.shadows > 1 && !R.therm && G.settings.sunSh !== false) {
      const sr = quality === 'med' ? 56 : quality === 'high' ? 76 : quality === 'ultra' ? 96 : 0, n = quality === 'med' ? 1024 : 2048;
      const cx = pose.x + Math.sin(pose.yaw) * sr * 0.4, cz = pose.z - Math.cos(pose.yaw) * sr * 0.4;
      if (sr && R.smBegin(env, cx, pose.y, cz, sr, n)) { R.smR = sr * 0.9; chunks.drawShadow(cx, cz, sr * 1.5); if (vm.n) R.dyn(vm); R.smEnd(); }
    }
    R.begin(env, F.clock, fogK);
    // friends in the water go in before its surface is drawn, so it covers what is under it
    chunks.draw(R.cam.planes, F.squad.some(e => !e.local && F.inWater(e)) ? () => { swimMb.n = 0; F.writeOthers(swimMb, R.cam, true); if (swimMb.n) { if (R.therm) { G.warm(swimMb, 0, 1); R.heat(true); } R.dyn(swimMb); } } : null);
    R.objBegin();
    if (!R.therm) { F.phys.trackWrite(trackMb, R.cam); F.phys.looseWrite(trackMb, R.cam); F.phys.nadeWrite(trackMb); if (trackMb.n) R.dyn(trackMb); }
    const th = R.therm; if (th) R.heat(true);
    foes.pxK = R.canvas.height / (2 * Math.tan(R.cam.fov / 2)); const fm = foes.write(R.cam, Math.min(q.view, 750)); R.dyn(fm); if (foes.mbFar.n) { R.ditherOn(false); R.dyn(foes.mbFar); R.ditherOn(true); }
    const Fig = G.Figure, far = Fig.farSet || (Fig.farSet = { mb: new G.MeshBuf(4096) }); far.mb.n = 0; far.x = R.cam.x; far.z = R.cam.z; far.pxK = foes.pxK;
    folkMb.n = 0; Fig.far = far; F.writeFolk(folkMb, R.cam); Fig.far = null; if (folkMb.n) { if (th) G.warm(folkMb, 0, 1); R.dyn(folkMb); }
    wildMb.n = 0; F.writeWild(wildMb, R.cam); if (wildMb.n) { if (th) G.warm(wildMb, 0, 1); R.dyn(wildMb); }
    R.dyn(vm);
    squadMb.n = 0; Fig.far = far; F.writeOthers(squadMb, R.cam); Fig.far = null; if (squadMb.n) { if (th) G.warm(squadMb, 0, 1); R.dyn(squadMb); }
    if (far.mb.n) { if (th) G.warm(far.mb, 0, 1); R.ditherOn(false); R.dyn(far.mb); R.ditherOn(true); }
    if (th) R.heat(false);
    lootMb.n = 0; F.writeLoot(lootMb, R.cam); F.writeFac(lootMb, R.cam); F.writeJobs(lootMb, R.cam); F.perks.write(lootMb); if (lootMb.n) R.dyn(lootMb);
    if (world.cloth && world.cloth.length) { clothMb.n = 0; G.writeCloth(clothMb, world, R.cam, F.clock); if (clothMb.n) R.dyn(clothMb); }
    writeSelf(); if (selfMb.n) R.dyn(selfMb);
    R.objEnd();
    // body-shaped shadows under you and anyone near
    if (G.settings.shadows > 1 && G.settings.fx > 0 && env.shadow > 0.03) {
      shMb.n = 0; const L = env.lightDir, gnd = (x, z) => world.heightAt(x, z), Nr = foes.near || [];
      if (selfSh.n && weather.shelter < 0.5) Fg.shadow(shMb, selfSh, 0, selfSh.n, L[0], L[1], L[2], gnd);
      for (let i = 0; i < Nr.length; i += 2) Fg.shadow(shMb, foes.mb, Nr[i], Nr[i + 1], L[0], L[1], L[2], gnd);
      if (squadMb.n && squadMb.n < 3000) Fg.shadow(shMb, squadMb, 0, squadMb.n, L[0], L[1], L[2], gnd);
      if (shMb.n) { R.shadowBegin(); R.shadowOnce(); R.fade(-1, 0, 60, 75, 0); R.dyn(shMb); R.shadowEnd(); }
    }
    R.points(LB.smoke, true); R.points(LB.glow, false); if (!R.therm) R.beams(beamMb);
    if ((weather.rain > 0.02 || weather.snow > 0.02) && !F.phys.under) {
      const C = weather.cover(chunks, pose.x, pose.z); if (C) R.setCover(C);
      const br = clamp(env.sunH * 3 + 0.35, 0.16, 1) + weather.flash * 0.6, wx = G.wind.x * G.wind.s, wz = G.wind.z * G.wind.s, pk = [0.55, 1, 1.2][G.settings.fx] || 1;
      const col = (r, g, b, a) => { WXC[0] = r * br; WXC[1] = g * br; WXC[2] = b * br; WXC[3] = a; return WXC; }, vel = (x, y, z) => { WXV[0] = x; WXV[1] = y; WXV[2] = z; return WXV; };
      if (weather.rain > 0.02) {
        // near rain slanting on the wind, and (Medium and up) a fainter sheet of it further off for depth
        R.precip({ amount: (0.1 + weather.rain * 0.7) * pk, vel: vel(wx * 0.85, -17, wz * 0.85), box: [26, 16, 26], len: 0.45 + weather.rain * 0.4, col: col(0.74, 0.79, 0.86, 0.26 + weather.rain * 0.14) });
        if (G.settings.fx > 0 && weather.rain > 0.2) R.precip({ amount: weather.rain * 0.6 * pk, vel: vel(wx * 0.85, -17, wz * 0.85), box: [80, 34, 80], len: 1.1 + weather.rain * 0.8, col: col(0.70, 0.74, 0.80, 0.1 + weather.rain * 0.1) });
      }
      if (weather.snow > 0.02) R.precip({ amount: (0.1 + weather.snow * 0.9) * pk, vel: vel(wx * 0.45, -1.5 - weather.snow, wz * 0.45), box: [24, 14, 24], pt: 9, wob: 0.3, col: col(0.94, 0.96, 0.98, 0.9) });
    }
    if (!me.out && !(me.veh >= 0 && me.seat === 0) && !F.phys.binoOn && !F.photo) ars.draw(R, ctl);
  }

  // ================================================================ what you hear
  function surface() {
    if (ctl.depth > 0.12) return 'water';
    if (ctl.y > world.heightAt(ctl.x, ctl.z) + 0.1) return 'wood';
    if (world.roadMask && world.roadMask[Math.min(G.V - 1, (ctl.z / 4 + 0.5) | 0) * G.V + Math.min(G.V - 1, (ctl.x / 4 + 0.5) | 0)] > 110) return 'gravel';
    world.weightsAt(ctl.x, ctl.z, w3); let b = 0; for (let k = 1; k < world.nb; k++) if (w3[k] > w3[b]) b = k;
    return world.chain[b] === 'coast' && ctl.y < 3.5 ? 'sand' : 'grass';
  }
  // The seats with a roof and windows round them, by vehicle (seats from this number on are outside). Not listed: all open.
  const CAB = { car: 9, wagon: 9, muscle: 9, camper: 9, armour: 9, apc: 9, pickup: 2, truck: 2, mudder: 2 };
  function gearbox(V, dt) {
    const d = V.def, n = 4, s = Math.abs(V.v), top = d.vmax * 1.02;
    if (V.gear === undefined) { V.gear = 1; V.rpm = 0; V.shiftT = 0; V.thr0 = 0; V.blip = 0; }
    const span = top / n * 1.3, lo = (V.gear - 1) / n * top * 0.82, want = s < 0.3 ? 0 : clamp((s - lo) / span, 0, 1.05);
    // (a moment in each gear, and well slowed down before the one below: it must not hunt between two)
    V.gearT = (V.gearT || 0) + dt; if (V.gearT > 0.6 && want > 0.92 && V.gear < n) { V.gear++; V.gearT = 0; V.shiftT = 0.24; V.shifted = 1; } else if (V.gearT > 0.6 && want < 0.14 && V.gear > 1) { V.gear--; V.gearT = 0; V.shifted = -1; }
    if (V.shiftT > 0) V.shiftT -= dt;
    const thr = Math.abs(V.thr || 0); if (thr > 0.6 && V.thr0 < 0.25 && !(V.blipCd > 0)) { V.blip = 0.22; V.blipCd = 1.5; }
    if (V.blipCd > 0) V.blipCd -= dt; V.thr0 = thr; if (V.blip > 0) V.blip -= dt;
    let goal = (V.shiftT > 0 ? want * 0.55 : Math.max(want, thr > 0.1 && s < 2 ? 0.2 + 0.3 * thr : 0)) + (V.blip > 0 ? 0.18 : 0);
    if (V.inAir && thr > 0.3) goal = Math.min(1.1, goal + 0.35);            // (0.16) a boat off a crest: the propeller bites on air and the engine races
    V.rpm += (goal - V.rpm) * Math.min(1, dt * (V.shiftT > 0 ? 14 : 7)); return V.rpm;
  }
  function sounds(dt) {
    const foes = F.foes, veh = F.veh;
    for (const e of ars.ev) { if (e.t === 'reload') F.phys.act('reload', ars.reloadDur || 2); else if (e.t === 'switch') F.phys.act('swap', 0.5); }
    for (const e of ars.ev) if (e.t === 'whiz' && H.shotAt) H.shotAt(e.a);
    if (!A.ok) { ars.ev.length = 0; foes.ev.length = 0; veh.ev.length = 0; world.events.length = 0; return; }
    A.listener(pose.x, pose.y, pose.z, pose.yaw);
    const inCar = me.veh >= 0, myV = inCar ? veh.list[me.veh] : null, shut = myV && me.seat < (CAB[myV.def.id] || 0) ? (myV.glassOff ? 0.35 : 1) : 0; A.setCab(shut); if (!inCar) A.setSurface(surface()); F.phys.radioCheck();
    const def = ars.slot.def; let hits = 0;
    for (const e of ars.ev) {
      if (e.t === 'shot') A.gun(def, e.sup); else if (e.t === 'hit') { if (hits++ < 5) { A.impact(e.kind, e.x, e.y, e.z, e.m); if (e.kind === 2 && Math.random() < 0.28) A.ricochet(e.x, e.y, e.z); } } else if (e.t === 'whiz') A.passBy(e.v, e.dmg, e.side); else if (e.t !== 'knife' && e.t !== 'xbolt' && e.t !== 'gl') A.weapon(e);
    }
    ars.ev.length = 0;
    for (const e of foes.ev) {
      if (e.t === 'shot') { A.enemyShot(e.x, e.y, e.z, e.pistol, e.gun); if (F.auth()) { F.folkScare(e.x, e.z); F.shotNear(e.x, e.z, 300); } }
      else if (e.t === 'step') A.step('grass', e.run ? 0.9 : 0.5, [e.x, e.y, e.z]);
      else if (e.t === 'say') { if (!(A.callout && A.callout(e.text, e.x, e.y, e.z, e.v))) A.mutter(e.x, e.y, e.z, Math.min(6, 2 + (String(e.text || '').length / 8) | 0)); F.foeSay(e); }
      else if (e.t === 'thump') A.thud(e.x, e.y, e.z, 0.45);
      else if (e.t !== 'body' && e.t !== 'reinf' && e.t !== 'officer' && e.t !== 'officer-down' && e.t !== 'glint' && e.t !== 'cops' && e.x !== undefined) A.shout(e.t, e.x, e.y, e.z, e.v);
    }
    foes.ev.length = 0;
    for (const e of world.events) {
      if (e.t === 'door') { A.door(e.x, e.y, e.z); if (e.kick) A.thud(e.x, e.y, e.z, 1.3); }
      else if (e.kind === 'glass' || e.kind === 'bottle' || e.kind === 'lamp') A.glass(e.x, e.y, e.z); else if (e.kind === 'can') A.impact(2, e.x, e.y, e.z); else if (e.x !== undefined) A.thud(e.x, e.y, e.z, 0.8);
    }
    world.events.length = 0;
    const VDMG = { 'front tire': 'A front tire is shot out.', 'back tire': 'A back tire is shot out.', engine: 'The engine is hit. It is losing power.', fire: 'The engine is on fire! Get out before the fuel goes up.', wheel: 'A wheel is torn off! It drags and pulls to one side.' };
    for (const e of veh.ev) { if (e.t === 'vdmg') { if (VDMG[e.what]) H.toast(VDMG[e.what], 3); if (e.what === 'front tire' || e.what === 'back tire') A.hiss(F.me.x, F.me.y, F.me.z); continue; } if (e.t === 'glass') { A.glass(e.x, e.y, e.z); continue; } if (e.t === 'horn') { if (A.horn) A.horn(e.x, e.y, e.z, e.v); continue; } if (e.t === 'blow') A.explosion(e.x, e.y, e.z, true); else if ((e.t === 'crash' || e.t === 'land') && A.crash) A.crash(e.x, e.y, e.z, e.t === 'crash'); else if (e.x !== undefined) A.thud(e.x, e.y, e.z, e.t === 'land' ? 0.5 : 1); }
    veh.ev.length = 0;
    // your own feet
    const sp = Math.hypot(ctl.vx, ctl.vz);
    if (!inCar && !me.out) {
      const n = Math.floor(ctl.bob / Math.PI);
      if (n !== stepN) { stepN = n; if (ctl.onGround && sp > 0.8 && ctl.onLadder < 0) A.step(surface(), ctl.sprinting ? 1 : ctl.stance === 2 ? 0.3 : ctl.stance === 1 ? 0.45 : 0.7); }
      if (ctl.dip > lastDip + 0.04) A.land(ctl.dip * 20);
      if (ctl.swimming && sp > 0.5 && (swimT -= dt) <= 0) { swimT = 0.7; if (A.swim) A.swim(); else A.step('water', 0.8); }
      if (ctl.swimming && !wasSwim && A.splash) A.splash(null, (ctl.vy || ctl.velY || 0) < -4);
    }
    lastDip = ctl.dip; wasSwim = !!ctl.swimming;
    // out of breath after a long run
    if (A.breath) A.breath(inCar || me.out ? 0 : (30 - (ctl.stamina === undefined ? 100 : ctl.stamina)) / 30);
    // the others' feet
    for (const e of F.squad) { if (!e.here || e.local || e.out || e.veh >= 0 || !e.buf.length) continue; const n = Math.floor(e.ph / Math.PI); if (n !== e.stepN) { e.stepN = n; const v = Math.hypot(e.vx, e.vz); if (v > 0.8 && e.onGround && Math.hypot(e.x - pose.x, e.z - pose.z) < 40) A.step('grass', e.sprinting ? 0.9 : e.stance ? 0.3 : 0.6, [e.x, e.y, e.z]); } }
    // the car
    veh.list.forEach((V, i) => {
      const d = V.def, id = d.id, type = 'eng_' + id, mine = me.veh === V.id, run = (V.occ[0] >= 0 || V.occ[0] === -2) && V.hp > 0, dist = Math.hypot(V.x - pose.x, V.z - pose.z), pos = mine ? null : [V.x, V.y + 0.8, V.z];
      if (V.engOn === undefined) V.engOn = run;
      else if (run && !V.engOn) { V.engOn = true; V.startT = 0.85; if (dist < 300) A.starter(id, pos); }
      else if (!run && V.engOn) { V.engOn = false; if (dist < 200 && V.hp > 0) A.engineOff(id, pos); }
      if (!run || (!mine && dist > 480)) return;
      const rpm = gearbox(V, dt), RV = V.snd || (V.snd = {}); RV.rpm = rpm; RV.load = Math.abs(V.thr || 0) > 0.1 && !(V.shiftT > 0) ? 1 : 0.1; RV.tyre = Math.abs(V.v) / d.vmax;
      RV.surf = world.waterAt(V.x, V.z) > world.heightAt(V.x, V.z) + 0.15 ? 'water' : V.onRoad ? 'road' : weather.wet > 0.4 ? 'mud' : 'gravel';
      RV.spin = RV.surf !== 'road' && Math.abs(V.thr || 0) > 0.7 && Math.abs(V.v) < d.vmax * 0.35 ? 1 : 0;
      let lvl = mine ? 0.55 : 0.45;
      if (V.startT > 0) { V.startT -= dt; const caught = V.startT < 0.35; lvl *= caught ? 1 : 0.02; RV.rpm = caught ? 0.25 + V.startT : 0; }
      if (mine) A.loop('mine', type, 0, 0, 0, lvl, RV, true); else A.loop('v' + i, type, V.x, V.y + 0.8, V.z, lvl, RV, false);
      if (!d.boat) {
        // tires letting go: one steady sound for as long as it lasts. Only a turn with the brake on that asks for about twice
        // the grip there is, or really going sideways at speed: a plain turn held all the way over stays quiet, wet or dry.
        const av = Math.abs(V.v), side = V.air > 0 ? 0 : clamp(Math.max(V.braking && Math.abs(V.steer) > 0.3 ? ((V.over || 0) - 1.9) / 0.5 : 0, (Math.abs(V.slip || 0) - 3.5) / 2.5), 0, 1) * clamp((av - 5) / 5, 0, 1); V.sld = Math.max(side, (V.sld || 0) - dt * 2.2);
        if (V.sld > 0.02 && (mine || dist < 160)) { const S = V.sldR || (V.sldR = {}); S.k = V.sld; S.loose = RV.surf === 'road' ? 0 : 1; if (mine) A.loop('mslide', 'slide', 0, 0, 0, 0.7, S, true); else A.loop('s' + i, 'slide', V.x, V.y + 0.3, V.z, 0.6, S, false); }
        // jolts over rough ground (0.01 is a dip in a field, 0.05 and up a ditch or a landing), never two at once; a battered car rattles with them
        const jolt = Math.abs(V.svy || 0); V.bmpT = (V.bmpT || 0) - dt;
        if (jolt > (V.onRoad ? 0.05 : 0.011) && av > 4 && V.bmpT <= 0 && (mine || dist < 60) && A.bump) { V.bmpT = 0.5 + Math.random() * 0.9; A.bump(pos, clamp(0.3 + jolt * 14, 0.35, 1)); if (V.hp < d.hp * 0.6) A.rattle(pos, 1 - V.hp / d.hp); }
      }
      if (V.shifted) { if ((mine || dist < 120) && V.shifted > 0) A.shift(pos, false); V.shifted = 0; }
    });
    // wind, sea, birds, rain
    {
      const nt = 1 - sm(-0.05, 0.14, env.sunH), day = 1 - nt, w = { forest: 0, coast: 0, moor: 0 };
      world.weightsAt(pose.x, pose.z, w3); for (let k = 0; k < world.nb; k++) w[world.chain[k]] = w3[k];
      const alt = pose.y - world.heightAt(pose.x, pose.z), dry = 1 - Math.max(weather.rain, weather.snow);
      amb.wind = clamp(0.25 + 0.5 * (w.moor * 0.8 + w.coast * 0.7) - w.forest * 0.15 + alt / 220 + sp / 28 * (1 - 0.6 * shut) + weather.wind * 0.7, 0, 2);
      amb.water = F.waterFx ? F.waterFx(dt, pose.x, pose.z) : 0; amb.forest = w.forest; amb.crickets = nt * dry * (1 - w.coast * 0.6) * (alt < 40 ? 1 : 0.4); amb.cicadas = 0; amb.frogs = 0; amb.fire = 0;
      amb.surf = clamp(w.coast * 1.3, 0, 1); amb.rain = weather.rain; amb.grit = weather.snow * 0.6; amb.shelter = weather.shelter;
      amb.birds = dry * day * (w.forest + w.moor * 0.4 + w.coast * 0.3) * (alt < 40 ? 1 : 0.3); amb.gulls = day * amb.surf * dry;
      for (const l of world.lights) if (l.kind === 'fire') { const d = Math.hypot(l.x - pose.x, l.y - pose.y, l.z - pose.z); if (d < 24) amb.fire = Math.max(amb.fire, 1 - d / 24); }
      A.ambient(amb, dt);
    }
    A.endFrame();
  }

  // for the test scripts: the mouse buttons and the F key, worked by hand
  F.t = { run: (secs, dt) => { dt = dt || 1 / 30; const n = Math.round(secs / dt); for (let i = 0; i < n; i++) { sim(dt); pressF = false; } envNow(); }, cost: n => { const gl = R.gl, t0 = performance.now(); for (let i = 0; i < n; i++) render(); if (gl && gl.finish) gl.finish(); return (performance.now() - t0) / n; }, fire: v => { fireHeld = !!v; }, ads: v => { adsHeld = !!v; }, f: () => { pressF = true; }, pose: () => pose, hurt: d => F.hurt(d, me.x + 1, me.z, null, null), tp: (x, z, y) => { ctl.x = x; ctl.z = z; ctl.y = world.floorAt(x, z, y !== undefined ? y + 0.6 : world.heightAt(x, z) + 30); ctl.vx = ctl.vy = ctl.vz = 0; }, title: () => tc };
  addEventListener('DOMContentLoaded', F.boot);
  if (document.readyState !== 'loading') F.boot();
  // for the picture-taking tool (tools/shot.ps1): ?test&auto [&dev] [&at=x,z (metres from the middle of the island)]
  // [&yaw=radians] [&pitch=radians] [&up=metres above the ground] [&hour=h] [&map]
  const auto = () => !F.ready ? setTimeout(auto, 50) : F.ready.then(async () => {
    if (qs.has('tt')) { tT = +qs.get('tt') || 0; titleCam(0); document.title = 'shot-ready'; return; }
    F.devArmed = qs.has('dev'); await F.startSolo();
    const m = world.spots.mid, at = (qs.get('at') || '').split(',').map(Number);
    if (at.length === 2 && isFinite(at[0] + at[1])) F.t.tp(m.x + at[0], m.z + at[1]);
    if (qs.has('up')) { ctl.devFly = true; ctl.y += +qs.get('up') || 0; }
    if (qs.has('yaw')) ctl.yaw = +qs.get('yaw') || 0; if (qs.has('pitch')) ctl.pitch = +qs.get('pitch') || 0;
    if (qs.has('hour')) F.absH = +qs.get('hour') || 9;
    // [&look=crate:3 | stock:0 | stash:0 | trader:0 | pump:0 (stand in front of it)] [&dist=metres] [&ui=pack | stash | trade]
    if (qs.has('look')) {
      const [k, i] = qs.get('look').split(':'), L = F.loot, o = (k === 'stash' ? L.stash : k === 'trader' ? L.traders : k === 'pump' ? L.pumps : L.list.filter(c => c.kind === k))[+i || 0], d = +qs.get('dist') || 2.6;
      if (o) { ctl.x = o.x + Math.sin(o.yaw || 0) * d; ctl.z = o.z - Math.cos(o.yaw || 0) * d; ctl.y = world.floorAt(ctl.x, ctl.z, o.y + 1.2); ctl.yaw = Math.atan2(o.x - ctl.x, -(o.z - ctl.z)); ctl.pitch = qs.has('pitch') ? +qs.get('pitch') : -0.25; }
    }
    if (qs.has('ui')) F.ui.open(qs.get('ui'), 0);
    // [&gun=longbow700.th4 (a main gun and what is fitted to it, for this picture only)] [&ads (through the sights)]
    if (qs.has('gun')) { const p = qs.get('gun').split('.'); F.chr.guns[p[0]] = 1; for (const a of p.slice(1)) F.chr.atts[a] = 1; F.chr.fit[p[0]] = p.slice(1); F.chr.carry[0] = p[0]; F.rearm(); }
    if (qs.has('ads')) adsForce = true;
    if (qs.has('map')) { if (!F.dev) for (const k of [0, 1, 2, 3]) F.mapTick(1); H.toggleMap(true); }
    document.title = 'shot-ready';
  }).catch(err => { document.title = 'shot-failed: ' + err.message; });
  if (F.testMode && qs.has('auto')) auto();
})(window.G);
