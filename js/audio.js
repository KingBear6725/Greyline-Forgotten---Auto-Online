'use strict';
// Greyline - sound. Made in the browser as the game runs; since 0.14 recorded sounds (audio-rec.js) take over where
// they are loaded, and these made-in-code ones are the backup if a recording fails to load.
(function (G) {
  const A = G.Audio = { ok: false, ctx: null };
  let ctx = null, master, sfx, amb, mus, vox = null, revIn, white, brown, meter, meterBuf, frame = 0, duckG = null, gunBus = null, hrtf = [], cabA = null, cabG = null, surf = 'grass';
  const Ls = { x: 0, y: 0, z: 0, yaw: 0 }, loops = new Map(), vol = { master: 0.8, sfx: 1, music: 0.7, amb: 1, voice: 1 }, demo = {};
  const AMB = 0.6;                                  // how loud the background is next to effects
  const amp = v => { const g = ctx.createGain(); g.gain.value = isFinite(v) ? v : 0; return g; };          // (a sound from nowhere is simply silent, never an error)
  const filt = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; return b; };
  const panner = p => { if (!ctx.createStereoPanner) return amp(1); const n = ctx.createStereoPanner(); n.pan.value = p; return n; };
  const rnd = (a, b) => a + Math.random() * (b - a), clamp1 = v => (v < 0.15 ? 0.15 : v > 1 ? 1 : v);
  // How busy the sound is: the end time of every voice still playing. A firefight can ask for hundreds of voices a
  // second, more than the browser's sound thread can mix in time (it crackles and drops out), so as it fills up the
  // least needed parts are left out: echoes first, then far-off detail and footsteps, then far-off shots altogether.
  // A.budget is set by the graphics quality (fewer voices on Low).
  const vEnd = []; let vAt = 0, echoMe = 0, echoThem = 0;
  A.budget = 150;
  function load() { const now = ctx.currentTime; if (now - vAt > 0.04) { vAt = now; let j = 0; for (let i = 0; i < vEnd.length; i++) if (vEnd[i] > now) vEnd[j++] = vEnd[i]; vEnd.length = j; } return vEnd.length; }
  A.load = () => (A.ok ? load() : 0);

  function mkNoise(sec, brownian) {
    const n = (ctx.sampleRate * sec) | 0, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (brownian) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
    return b;
  }
  function mkImpulse(sec) {
    const n = (ctx.sampleRate * sec) | 0, b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); }
    return b;
  }

  A.init = function () {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    try { ctx = new AC(); } catch (e) { return false; }
    A.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
    master = amp(vol.master); master.connect(comp); comp.connect(ctx.destination);
    meter = ctx.createAnalyser(); meter.fftSize = 2048; meterBuf = new Float32Array(2048); master.connect(meter);
    // The background and the music pass through one gain that dips for an instant under each of your own shots.
    duckG = amp(1); duckG.connect(master);
    // Inside a closed car the wind, the rain and the sea come through muffled (cabA, cabG).
    cabA = filt('lowpass', 20000, 0.5); cabG = amp(1); cabA.connect(cabG);
    sfx = amp(vol.sfx); amb = amp(vol.amb * AMB); mus = amp(vol.music); vox = amp(vol.voice); vox.connect(sfx); sfx.connect(master); amb.connect(cabA); cabG.connect(duckG); mus.connect(duckG);
    // Your own gun goes through gentle overdrive: denser and louder to the ear without higher peaks.
    const ws = ctx.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; cv[i] = Math.tanh(x * 2.4) / Math.tanh(2.4); } ws.curve = cv; ws.oversample = '2x';
    // (evened out: your own gun a little lower against everything else)
    gunBus = amp(0.68); gunBus.connect(ws); const go = amp(1.15); ws.connect(go); go.connect(sfx);
    white = mkNoise(2, false); brown = mkNoise(3, true);
    // A short burst of decaying noise makes a rough "open air" echo for shots and voices.
    const rev = ctx.createConvolver(); rev.buffer = mkImpulse(1.6); revIn = amp(1); revIn.connect(rev); const rg = amp(0.5); rev.connect(rg); rg.connect(sfx);
    // The 3D placement data loads the first time it is asked for, and is silent until then: ask now, at the first click.
    try { const wp = ctx.createPanner(); wp.panningModel = 'HRTF'; const wg = amp(0); wg.connect(wp); wp.connect(master); } catch (e) { /* plain panning will do */ }
    buildAmbience(); buildMusic();
    // what the recorded sounds (audio-rec.js) need to plug in
    A._k = { ctx, sfx, amb, gunBus, revIn, vox, at, ENV, load, vEnd, amp, filt, surf: () => surf };
    A.ok = true; if (A.recInit) A.recInit(); return true;
  };
  // Browsers only allow sound after a click or key press, so this is called from those.
  A.resume = function () { if (!ctx && !A.init()) return; if (ctx.state === 'suspended') ctx.resume(); };
  // m overall, s guns and effects, mu music, am the world around (wind, sea, birds), vo voices and radio
  A.volumes = function (m, s, mu, am, vo) { vol.master = m; vol.sfx = s; vol.music = mu; vol.amb = am === undefined ? 1 : am; vol.voice = vo === undefined ? 1 : vo; A.voiceVol = vol.voice; if (!ctx) return; master.gain.value = m; sfx.gain.value = s; amb.gain.value = vol.amb * AMB; mus.gain.value = mu; vox.gain.value = vol.voice; };
  A.listener = function (x, y, z, yaw) { Ls.x = x; Ls.y = y; Ls.z = z; Ls.yaw = yaw; };
  // Loudness right now at the output, for checking balance: peak and average level of the last few hundredths of a second.
  A.level = function () { if (!A.ok) return { peak: 0, rms: 0 }; meter.getFloatTimeDomainData(meterBuf); let p = 0, s = 0; for (let i = 0; i < meterBuf.length; i++) { const v = Math.abs(meterBuf[i]); if (v > p) p = v; s += v * v; } return { peak: p, rms: Math.sqrt(s / meterBuf.length) }; };
  // A point d metres ahead and a little to the right of the listener, for auditioning sounds at a distance.
  A.ahead = function (d) { return [Ls.x + Math.sin(Ls.yaw + 0.5) * d, Ls.y, Ls.z - Math.cos(Ls.yaw + 0.5) * d]; };
  // Keep a background layer, a piece of music or a machine going for a few seconds (used by the sound test).
  A.hold = function (key, secs) { if (A.ok) demo[key] = ctx.currentTime + (secs || 6); };
  const held = key => (demo[key] || 0) > ctx.currentTime;

  // ---- building blocks: a burst of filtered noise, and a tone that can slide in pitch
  function nz(t, dur, dest, o) {
    const s = ctx.createBufferSource(); s.buffer = o.brown ? brown : white; s.loop = true;
    const f = filt(o.type || 'lowpass', o.f, o.q || 0.7); f.frequency.setValueAtTime(o.f, t); if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + dur);
    const g = ctx.createGain(), a = o.a || 0.002; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Math.max(0.0002, o.peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + a + dur + 0.05); vEnd.push(t + a + dur + 0.05);
  }
  function tn(t, dur, dest, o) {
    const os = ctx.createOscillator(); os.type = o.type || 'sine'; os.frequency.setValueAtTime(o.f, t); if (o.f1) os.frequency.exponentialRampToValueAtTime(Math.max(10, o.f1), t + dur);
    const g = ctx.createGain(), a = o.a || 0.002; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Math.max(0.0002, o.peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    os.connect(g); g.connect(dest); os.start(t); os.stop(t + a + dur + 0.05); vEnd.push(t + a + dur + 0.05);
  }
  // Where to plug in a sound heard from a point in the world: quieter, duller, panned and late with distance.
  function at(x, y, z, ref, level) {
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) { x = Ls.x; y = Ls.y; z = Ls.z + 5000; }          // no proper place: as good as silent
    const dx = x - Ls.x, dy = y - Ls.y, dz = z - Ls.z, d = Math.hypot(dx, dy, dz), now = ctx.currentTime;
    // Bearing from where you are facing: sa = how far to the right, ca = how far ahead (negative = behind you).
    const az = Math.atan2(dx, -dz) - Ls.yaw, sa = Math.sin(az), ca = Math.cos(az), near = Math.min(1, d / 3), behind = Math.max(0, -ca) * near;
    // Sounds behind you are a little quieter and duller, which is how ears tell front from back.
    const g = amp((level === undefined ? 1 : level) * ref / (ref + Math.max(0, d - ref * 0.5)) * (1 - 0.2 * behind));
    const lp = filt('lowpass', Math.max(600, 16000 / (1 + d / 90) * (1 - 0.5 * behind)));
    g.connect(lp);
    let out;
    hrtf = hrtf.filter(t => t > now);
    // (the full 3D placement is costly for the sound thread: kept for the nearest few, plain panning past that)
    if (ctx.createPanner && hrtf.length < 8 && d < 150) {
      // Full 3D placement (best on headphones), with ordinary left-right panning on top so speakers get it too.
      const pn = ctx.createPanner(); pn.panningModel = 'HRTF'; pn.distanceModel = 'linear'; pn.rolloffFactor = 0;
      const el = d > 0.5 ? dy / d : 0, ce = Math.sqrt(Math.max(0, 1 - el * el));
      let px = sa * ce * near, py = el * near, pz = -ca * ce * near - (1 - near); const pl = Math.hypot(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl;
      if (pn.positionX) { pn.positionX.value = px; pn.positionY.value = py; pn.positionZ.value = pz; } else pn.setPosition(px, py, pz);
      lp.connect(pn); out = panner(sa * near * 0.5); pn.connect(out); hrtf.push(now + 1.6);
    } else { out = panner(sa * near * 0.9); lp.connect(out); }
    out.connect(sfx);
    const r = amp(Math.min(0.6, 0.15 + d / 400)); out.connect(r); r.connect(revIn);
    return { dest: g, t: now + Math.min(3.5, d / 343), d };          // sound takes its time: a shot a kilometre off is heard three seconds later
  }

  // ---- gunfire: what kind of gun each weapon group is
  const CLS = { 'Pistols': 'pistol', 'Submachine guns': 'smg', 'Assault rifles': 'rifle', 'Shotguns': 'shotgun', 'Marksman rifles': 'sniper', 'Sniper rifles': 'sniper', 'Machine guns': 'lmg' };
  // Each weapon's own voice, worked out from what it fires: how fast (a bullet faster than sound makes its own sharp crack),
  // how much energy (a bigger round booms lower and longer), and what kind of gun it is.
  function prof(def) {
    if (def._snd) return def._snd;
    const g = CLS[def.group] || 'rifle', mv = def.v || 800, dmg = def.dmg || 30, en = dmg * mv / 1000;
    return (def._snd = { cls: g, crack: mv > 380 ? Math.min(1, (mv - 380) / 450) : 0, body: Math.max(52, Math.min(190, 190 - en * 2.1)), len: 0.08 + Math.min(0.26, en / 240),
      en, mv, loud: 0.55 + Math.min(0.5, en / 110), tail: 0.6 + Math.min(1.4, en / 50), shotgun: g === 'shotgun', small: g === 'pistol' || g === 'smg', bolt: def.mode === 'bolt' || def.mode === 'pump' });
  }
  // The militia's guns, which have no weapon definition of their own.
  const EP = { pistol: prof({ group: 'Pistols', v: 360, dmg: 22 }), ak: prof({ group: 'Assault rifles', v: 715, dmg: 32 }), carbine: prof({ group: 'Assault rifles', v: 900, dmg: 26 }), dmr: prof({ group: 'Marksman rifles', v: 830, dmg: 60 }), mg: prof({ group: 'Machine guns', v: 850, dmg: 40 }),
    shotgun: prof({ group: 'Shotguns', v: 400, dmg: 90 }), smg: prof({ group: 'Submachine guns', v: 470, dmg: 28 }), battle: prof({ group: 'Assault rifles', v: 840, dmg: 58 }), m1: prof({ group: 'Assault rifles', v: 600, dmg: 38 }), rpk: prof({ group: 'Machine guns', v: 940, dmg: 36 }) };
  // The ground around the listener, for echoes: delays and strengths of the reflections off hills and walls, how much
  // is forest (a soft diffuse tail) and whether you are indoors (a short boxy ring). Set from main.js about once a second.
  const ENV = { slaps: [[0.22, 0.4], [0.6, 0.25]], open: 0.6, forest: 0, indoor: 0 };
  A.prof = d => prof(d);
  A.setEnv = function (e) { Object.assign(ENV, e); };
  // k = how shut in you are: 0 in the open, 1 in a closed car. Only the weather and the sea, never your engine, guns or voices.
  A.setCab = function (k) { if (!A.ok) return; const t = ctx.currentTime; cabA.frequency.setTargetAtTime(20000 * Math.pow(0.045, k), t, 0.15); cabG.gain.setTargetAtTime(1 - 0.5 * k, t, 0.15); };
  // What is underfoot, for where spent cases land.
  A.setSurface = function (s) { surf = s || 'grass'; };
  // The supersonic crack: an instant, hard, bright click.
  function crack(t, dest, k) { nz(t, 0.004, dest, { type: 'highpass', f: 2600, peak: k, a: 0.0002 }); tn(t, 0.006, dest, { type: 'square', f: 1900, f1: 800, peak: k * 0.3, a: 0.0002 }); }
  function echoes(t, dest, P, k, mine) {
    // In rapid fire the echoes of one shot run into the next anyway: one set every tenth of a second is enough, and none
    // at all once the sound is very busy.
    const now = ctx.currentTime, L = load(), B = A.budget;
    if (L > B * 1.5) return;
    if (mine) { if (now - echoMe < 0.09) return; echoMe = now; } else { if (now - echoThem < 0.08) return; echoThem = now; }
    if (L > B) { nz(t + 0.04, P.tail * (0.6 + ENV.open), revIn, { type: 'lowpass', f: 900, f1: 180, peak: P.loud * 0.32 * k, a: 0.04 }); return; }      // busy: just the reverb tail
    for (const s of ENV.slaps) nz(t + s[0], 0.2 + P.len, dest, { type: 'lowpass', f: Math.max(500, 1700 - s[0] * 900), f1: 280, peak: P.loud * s[1] * 0.38 * k, a: 0.012 });
    // close walls in a town or a yard: quick hard slaps right after the shot
    for (const s of ENV.walls || []) nz(t + s[0], 0.08 + P.len * 0.5, dest, { type: 'bandpass', f: 1400, f1: 600, q: 0.8, peak: P.loud * s[1] * 0.42 * k, a: 0.003 });
    // a valley: the report rolls round the hillsides and away, for seconds
    if (ENV.valley > 0.1) for (let i = 0, n = L < B * 0.5 ? 5 : 3; i < n; i++) nz(t + 0.5 + i * 0.42 + Math.random() * 0.2, 0.7, dest, { type: 'lowpass', f: 700 - i * 90, f1: 160, peak: P.loud * 0.16 * ENV.valley * (1 - i * 0.15) * k, a: 0.12 });
    nz(t + 0.04, P.tail * (0.6 + ENV.open), revIn, { type: 'lowpass', f: 900, f1: 180, peak: P.loud * 0.32 * k, a: 0.04 });
    if (ENV.forest > 0.1) nz(t + 0.03, 0.9, dest, { type: 'bandpass', f: 1500, f1: 700, q: 0.7, peak: P.loud * 0.12 * ENV.forest * k, a: 0.05 });
    if (ENV.indoor > 0.1) { nz(t + 0.012, 0.18, dest, { type: 'bandpass', f: 600, q: 1.4, peak: P.loud * 0.45 * ENV.indoor * k, a: 0.004 }); tn(t + 0.01, 0.2, dest, { f: 160, f1: 110, peak: P.loud * 0.25 * ENV.indoor * k }); }
  }
  // One shot. P = the weapon's voice; tail = where its echoes go (null: none); far = 0 close by, toward 1 a long way off.
  function shot2(dest, t, P, sup, tail, far) {
    // a recording of a real gun of this kind, if it is loaded (the place's echoes still added, a little softer)
    if (A.rec && A.rec.shot(dest, t, P, sup, far || 0, tail === sfx)) { if (tail && !sup) echoes(t, tail, P, (1 + (far || 0)) * 0.6, tail === sfx); return; }
    const v = rnd(0.95, 1.05), L = P.loud * 0.8;
    if (sup) {
      // A suppressor takes away the boom, not everything: a hard thwack, a puff of gas, the crack of a fast bullet, and
      // the action slamming back and forward, which is often the loudest part.
      nz(t, 0.012, dest, { type: 'bandpass', f: 2700 * v, q: 1.3, peak: 0.55 * L, a: 0.0005 });
      nz(t, 0.075, dest, { type: 'bandpass', f: 880 * v, f1: 480, q: 1.1, peak: 0.6 * L, a: 0.001 });
      tn(t, 0.07, dest, { f: 175 * v, f1: 85, peak: 0.32 * L });
      nz(t + 0.008, 0.14, dest, { type: 'highpass', f: 3200, peak: 0.08 * L, a: 0.006 });
      if (P.crack > 0) crack(t, dest, P.crack * 0.55 * L);
      if (!P.bolt) { mech(t + 0.022, dest, 2700, 0.46); mech(t + 0.06, dest, 1750, 0.3); }
      return;
    }
    if (P.crack > 0 && !far) crack(t, dest, P.crack * 0.9 * L);
    const lite = tail !== sfx && load() > A.budget;           // someone else's shot while the sound is busy: the blast and body only
    // what kind of gun it is, on top of the blast: a pistol's snap, the long gun's spring, the shotgun's shove, the big
    // rifle's punch, the machine gun's chug
    if (!far && !lite) {
      if (P.cls === 'pistol') nz(t, 0.03, dest, { type: 'bandpass', f: 2900 * v, q: 1.4, peak: 0.35 * L, a: 0.0004 });
      else if (P.cls === 'smg') nz(t, 0.025, dest, { type: 'bandpass', f: 2300 * v, q: 1.2, peak: 0.3 * L, a: 0.0004 });
      else if (P.cls === 'rifle') tn(t + 0.03, 0.09, dest, { type: 'triangle', f: 2300 * v, f1: 1900, peak: 0.035 * L });
      else if (P.cls === 'sniper') { tn(t, 0.32, dest, { f: 48, f1: 28, peak: 0.55 * L, a: 0.002 }); nz(t, 0.05, dest, { type: 'highpass', f: 2400, peak: 0.4 * L }); }
      else if (P.cls === 'shotgun') tn(t, 0.3, dest, { f: 58, f1: 30, peak: 0.7 * L, a: 0.003 });
      else if (P.cls === 'lmg') nz(t, 0.06, dest, { type: 'bandpass', f: 520 * v, q: 1.1, peak: 0.35 * L });
    }
    // the muzzle blast: a wide burst that dies fast, a body whose pitch falls, and a low push
    if (!lite) nz(t, 0.018, dest, { type: 'highpass', f: 1800, peak: 0.55 * L * (1 - far * 0.8), a: 0.0006 });
    nz(t, P.len, dest, { type: 'lowpass', f: 5200 * v * (1 - far * 0.7), f1: 360, peak: 0.85 * L, a: 0.0008 });
    if (!lite) nz(t, P.len * 1.4, dest, { type: 'bandpass', f: P.body * 4 * v, f1: P.body * 1.6, q: 0.9, peak: 0.5 * L, a: 0.001 });
    tn(t, P.len * 1.6, dest, { f: P.body * 1.4 * v, f1: P.body * 0.45, peak: 0.6 * L, a: 0.002 });
    tn(t, 0.14 + P.len, dest, { f: 62 * v, f1: 32, peak: 0.5 * L * (P.small ? 0.5 : 1), a: 0.003 });
    if (P.shotgun) nz(t, 0.32, dest, { type: 'lowpass', f: 1600, f1: 200, peak: 0.55 * L, a: 0.002 });
    if (tail) echoes(t, tail, P, 1 + far, tail === sfx);
  }
  A.gun = function (def, sup) {
    if (!A.ok) return; const t = ctx.currentTime;
    // a crossbow: the slap of the string and the thrum of the limbs, and nothing that carries
    if (def.xbow) {
      const hv = def.xbow > 1 ? 1 : 0.7;
      nz(t, 0.025, sfx, { type: 'bandpass', f: 1500, q: 1.2, peak: 0.5 * hv, a: 0.0005 });
      tn(t, 0.16, sfx, { type: 'triangle', f: 120 + (1 - hv) * 90, f1: 70, peak: 0.35 * hv, a: 0.002 });
      tn(t + 0.004, 0.22, sfx, { type: 'sine', f: 240, f1: 180, peak: 0.12 * hv, a: 0.004 });
      nz(t + 0.01, 0.08, sfx, { type: 'highpass', f: 2600, peak: 0.08, a: 0.004 });
      return;
    }
    // a grenade launcher: a deep hollow cough
    if (def.gl) { tn(t, 0.2, gunBus, { f: 150, f1: 52, peak: 0.8, a: 0.002 }); nz(t, 0.09, gunBus, { type: 'lowpass', f: 900, f1: 260, peak: 0.55, a: 0.001 }); nz(t + 0.03, 0.22, sfx, { type: 'bandpass', f: 420, q: 1.5, peak: 0.12, a: 0.01 }); return; }
    const P = prof(def);
    shot2(sup ? sfx : gunBus, t, P, sup, sfx, 0);
    // the spent case lands a moment later: brass rings on concrete and stone, clinks on wood, is lost in grass and mud
    if (!P.bolt && !def.shells && load() < A.budget) brass(t + 0.38 + Math.random() * 0.15, P.cls === 'shotgun');
    if (!sup) { mech(t + 0.04, sfx, 1900, 0.14); duckG.gain.cancelScheduledValues(t); duckG.gain.setTargetAtTime(0.6, t, 0.006); duckG.gain.setTargetAtTime(1, t + 0.1, 0.22); }
  };
  // The militia's fire carries a long way: sharp close by; from far off a dull thump, and the hills answering it.
  A.enemyShot = function (x, y, z, pistol, gun) {
    if (!A.ok) return;
    if (load() > A.budget * 1.8 && Math.hypot(x - Ls.x, z - Ls.z) > 200) return;          // swamped: a far shot among many is lost in the din
    const o = at(x, y, z, 55, 0.8), far = Math.min(1, o.d / 600);
    shot2(o.dest, o.t, EP[gun] || (pistol ? EP.pistol : EP.ak), false, o.dest, far);
  };
  // The mounted gun on an armoured car: a heavy, slow hammer.
  A.heavyGun = function (x, y, z, mine) { if (!A.ok) return; if (mine) { shot2(gunBus, ctx.currentTime, EP.mg, false, sfx, 0); return; } const o = at(x, y, z, 70, 0.9); shot2(o.dest, o.t, EP.mg, false, o.dest, Math.min(1, o.d / 600)); };

  // A case hitting the ground (and bouncing once): how it sounds depends on what you stand on.
  function brass(t, shell) {
    if (A.rec && A.rec.brass(t, shell, surf)) return;
    const s = surf, hard = s === 'road' || s === 'rock' || s === 'concrete' || s === 'metal', wood = s === 'wood', soft = s === 'grass' || s === 'mud' || s === 'snow' || s === 'sand';
    const k = soft ? 0.25 : 1, f = shell ? 900 : wood ? 1800 : 4200;
    for (let i = 0; i < (soft ? 1 : 3); i++) {
      const tt = t + i * (0.09 - i * 0.02), pk = (shell ? 0.09 : 0.06) * k / (1 + i);
      tn(tt, hard && !shell ? 0.12 : 0.04, sfx, { type: 'triangle', f: f * (1 + Math.random() * 0.15), f1: f * 0.92, peak: pk });
      nz(tt, 0.02, sfx, { type: shell ? 'lowpass' : 'highpass', f: shell ? 700 : 3000, peak: pk * 0.8 });
    }
  }
  // ---- weapon handling: metal on metal. A sharp tick, a ring that dies away, and a low knock.
  function mech(t, dest, f, peak) {
    nz(t, 0.045, dest, { type: 'bandpass', f, q: 0.9, peak: peak * 0.9 });
    tn(t, 0.07, dest, { type: 'triangle', f: f * 0.62, f1: f * 0.55, peak: peak * 0.28 });
    tn(t, 0.05, dest, { f: 210, f1: 120, peak: peak * 0.38 });
  }
  A.weapon = function (ev) {
    if (!A.ok) return; const t = ctx.currentTime;
    switch (ev.t) {
      case 'dry': mech(t, sfx, 2600, 0.4); break;
      case 'switch': nz(t, 0.2, sfx, { type: 'bandpass', f: 800, q: 0.5, peak: 0.3, a: 0.05 }); mech(t + 0.24, sfx, 1800, 0.45); break;
      case 'shell': mech(t, sfx, 1500, 0.5); mech(t + 0.08, sfx, 950, 0.4); break;
      case 'pump': mech(t + 0.18, sfx, 1100, 0.7); nz(t + 0.2, 0.12, sfx, { type: 'bandpass', f: 1600, q: 0.6, peak: 0.25, a: 0.03 }); mech(t + 0.36, sfx, 1500, 0.75); break;
      case 'bolt': mech(t + 0.25, sfx, 1900, 0.6); nz(t + 0.3, 0.18, sfx, { type: 'bandpass', f: 1400, q: 0.6, peak: 0.22, a: 0.04 }); mech(t + 0.5, sfx, 1300, 0.55); nz(t + 0.82, 0.16, sfx, { type: 'bandpass', f: 1700, q: 0.6, peak: 0.22, a: 0.04 }); mech(t + 1.0, sfx, 1250, 0.6); break;
      case 'cock': {
        // drawing a crossbow: the ratchet clicking as the string comes back, the latch catching, the bolt laid in
        const d = ev.dur, n = ev.heavy ? 7 : 4;
        for (let i = 0; i < n; i++) mech(t + d * (0.06 + i * 0.3 / n), sfx, 2200 - i * 60, 0.22);
        tn(t + d * 0.05, d * 0.3, sfx, { type: 'triangle', f: 90, f1: 150, peak: 0.08, a: 0.05 });
        mech(t + d * 0.38, sfx, 1500, 0.6);
        nz(t + d * 0.55, 0.12, sfx, { type: 'bandpass', f: 2000, q: 0.8, peak: 0.12, a: 0.02 });
        mech(t + d * 0.9, sfx, 2600, 0.3);
        break;
      }
      case 'reload': {
        const d = ev.dur;
        mech(t + d * 0.12, sfx, 1000, 0.55); nz(t + d * 0.14, 0.2, sfx, { type: 'bandpass', f: 1200, q: 0.5, peak: 0.25, a: 0.04 });      // magazine out
        nz(t + d * 0.4, 0.22, sfx, { type: 'bandpass', f: 900, q: 0.5, peak: 0.18, a: 0.06 });                                              // reaching for the next one
        mech(t + d * 0.6, sfx, 1250, 0.7); tn(t + d * 0.6, 0.08, sfx, { f: 150, f1: 80, peak: 0.25 });                                       // magazine in
        mech(t + d * 0.86, sfx, 1750, 0.65); mech(t + d * 0.86 + 0.1, sfx, 1350, 0.7);                                                       // charging handle
        break;
      }
    }
  };
  // kind 0 = earth, 1 = water, 2 = something hard, 3 = a body
  A.impact = function (kind, x, y, z) {
    if (!A.ok || load() > A.budget * 1.3 || Math.hypot(x - Ls.x, y - Ls.y, z - Ls.z) > 260) return; const o = at(x, y, z, 14, 2.2), t = o.t, d = o.dest;
    if (kind === 1) nz(t, 0.25, d, { type: 'bandpass', f: 1800, f1: 500, q: 1.2, peak: 0.5 });
    else if (kind === 2) { tn(t, 0.25, d, { type: 'triangle', f: 2400 + Math.random() * 1800, f1: 1500, peak: 0.12 }); nz(t, 0.05, d, { type: 'highpass', f: 3000, peak: 0.2 }); nz(t, 0.08, d, { type: 'lowpass', f: 1200, peak: 0.25 }); }
    else if (kind === 3) { nz(t, 0.08, d, { type: 'lowpass', f: 500, peak: 0.6 }); tn(t, 0.08, d, { f: 140, f1: 70, peak: 0.4 }); }
    else nz(t, 0.12, d, { type: 'lowpass', f: 900, f1: 200, peak: 0.6 });
  };
  // A round passing you. A fast rifle round cracks like a whip, harder the bigger it is; a slow pistol round hums past.
  A.passBy = function (v, dmg, side) {
    if (!A.ok) return; const t = ctx.currentTime, d = panner(side || 0); d.connect(sfx);
    if (v > 360) { const k = Math.min(1.2, 0.55 + (dmg || 30) / 80); crack(t, d, 0.55 * k); nz(t, 0.05, d, { type: 'highpass', f: 2800, peak: 0.3 * k, a: 0.001 }); tn(t + 0.004, 0.03, d, { type: 'square', f: 1300 + (dmg || 30) * 6, f1: 700, peak: 0.08 * k }); }
    else { nz(t, 0.22, d, { type: 'bandpass', f: 1400, f1: 600, q: 2, peak: 0.25, a: 0.08 }); tn(t, 0.2, d, { f: 900, f1: 500, peak: 0.05, a: 0.06 }); }
  };
  // A tripwire caught: the tins hung on it clatter.
  A.tins = function (x, y, z) {
    if (!A.ok) return; const o = at(x, y, z, 10, 1.4);
    for (let i = 0; i < 6; i++) { const tt = o.t + i * 0.06 + Math.random() * 0.05, f = 1800 + Math.random() * 1600; tn(tt, 0.12, o.dest, { type: 'triangle', f, f1: f * 0.9, peak: 0.16 }); nz(tt, 0.04, o.dest, { type: 'bandpass', f: 3200, q: 1.5, peak: 0.18 }); }
  };
  // A mortar round leaving the tube, heard from wherever you are: a hollow, dull thump, more felt than heard far off.
  A.mortar = function (x, y, z) {
    if (!A.ok) return; const o = at(x, y, z, 90, 1.1), t = o.t;
    tn(t, 0.35, o.dest, { f: 70, f1: 38, peak: 0.7, a: 0.004 }); nz(t, 0.25, o.dest, { type: 'lowpass', f: 700, f1: 160, peak: 0.55, a: 0.003 });
    nz(t + 0.03, 0.6, revIn, { type: 'lowpass', f: 500, f1: 120, peak: 0.25, a: 0.05 });
  };
  // A round falling toward you: a falling whistle for its last second or two, louder as it comes down.
  A.whistle = function (x, y, z, dur) {
    if (!A.ok) return; const o = at(x, y + 30, z, 60, 1.2), t = ctx.currentTime, d = Math.max(0.3, dur || 1.4);
    const os = ctx.createOscillator(), g = ctx.createGain(); os.type = 'sine'; os.frequency.setValueAtTime(1400, t); os.frequency.exponentialRampToValueAtTime(520, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + d * 0.85); g.gain.linearRampToValueAtTime(0.0001, t + d);
    os.connect(g); g.connect(o.dest); os.start(t); os.stop(t + d + 0.05); vEnd.push(t + d + 0.05);
    nz(t + d * 0.3, d * 0.7, o.dest, { type: 'bandpass', f: 2200, f1: 900, q: 3, peak: 0.05, a: d * 0.5 });
  };
  // A round glancing off rock or metal: the whine as it goes off somewhere else.
  A.ricochet = function (x, y, z) { if (!A.ok || load() > A.budget * 1.3 || Math.hypot(x - Ls.x, y - Ls.y, z - Ls.z) > 120) return; const o = at(x, y, z, 16, 0.8); const f = 2600 + Math.random() * 2200; tn(o.t + 0.01, 0.35 + Math.random() * 0.25, o.dest, { type: 'sine', f, f1: f * (0.45 + Math.random() * 0.2), peak: 0.14, a: 0.01 }); nz(o.t, 0.03, o.dest, { type: 'highpass', f: 3500, peak: 0.25 }); };
  A.whiz = function () { if (!A.ok) return; const t = ctx.currentTime; nz(t, 0.05, sfx, { type: 'highpass', f: 4000, peak: 0.5 }); nz(t + 0.01, 0.18, sfx, { type: 'bandpass', f: 2600, f1: 700, q: 4, peak: 0.3 }); };

  // ---- movement. pos = [x, y, z] for someone else's footstep, or null for your own.
  A.step = function (surf, level, pos) {
    if (!A.ok) return;
    let d = sfx, t = ctx.currentTime, v = level;
    // Other people's steps are boosted so you can place them by ear before you see them.
    if (pos) { if (load() > A.budget * 0.8 || Math.hypot(pos[0] - Ls.x, pos[1] - Ls.y, pos[2] - Ls.z) > 50) return; const o = at(pos[0], pos[1], pos[2], 6, level * 2.6); d = o.dest; t = o.t; v = 1; tn(t, 0.06, d, { f: 95, f1: 60, peak: 0.3 }); }
    switch (surf) {
      case 'sand': nz(t, 0.16, d, { type: 'bandpass', f: 1500, q: 0.5, peak: 0.18 * v, a: 0.03 }); break;
      case 'gravel': nz(t, 0.09, d, { type: 'bandpass', f: 2200 + Math.random() * 800, q: 0.9, peak: 0.3 * v }); nz(t + 0.04, 0.06, d, { type: 'bandpass', f: 3200, q: 1.5, peak: 0.15 * v }); break;
      case 'snow': nz(t, 0.14, d, { type: 'bandpass', f: 2600, f1: 1400, q: 2.2, peak: 0.26 * v, a: 0.02 }); nz(t, 0.1, d, { type: 'lowpass', f: 300, peak: 0.25 * v }); break;
      case 'wood': tn(t, 0.07, d, { f: 130 + Math.random() * 30, f1: 80, peak: 0.45 * v }); nz(t, 0.04, d, { type: 'lowpass', f: 1200, peak: 0.18 * v }); break;
      case 'water': nz(t, 0.22, d, { type: 'bandpass', f: 1300, f1: 500, q: 0.9, peak: 0.35 * v, a: 0.02 }); break;
      default: nz(t, 0.11, d, { type: 'bandpass', f: 700 + Math.random() * 300, q: 0.8, peak: 0.42 * v, a: 0.01 }); tn(t, 0.05, d, { f: 85, f1: 55, peak: 0.12 * v });
    }
  };
  A.land = function (v) { if (!A.ok) return; const t = ctx.currentTime; nz(t, 0.12, sfx, { type: 'lowpass', f: 400, peak: Math.min(0.7, 0.15 + v * 0.05) }); tn(t, 0.1, sfx, { f: 90, f1: 50, peak: Math.min(0.6, 0.1 + v * 0.04) }); };
  A.rustle = function (level) { if (A.ok) nz(ctx.currentTime, 0.25, sfx, { type: 'bandpass', f: 1800, f1: 900, q: 0.7, peak: 0.2 * (level || 1), a: 0.06 }); };
  A.rip = function () { if (A.ok) nz(ctx.currentTime, 0.22, sfx, { type: 'bandpass', f: 2500, f1: 1200, q: 1.5, peak: 0.3, a: 0.05 }); };
  // One of your shots landing: a dry tick for a hit, a higher one for the head, and a low knock when it kills.
  A.hitmark = function (head, kill) {
    if (!A.ok) return; const t = ctx.currentTime;
    tn(t, 0.045, sfx, { type: 'triangle', f: head ? 1900 : 1250, f1: head ? 1500 : 900, peak: 0.24 }); nz(t, 0.03, sfx, { type: 'bandpass', f: 2600, q: 2, peak: 0.16 });
    if (kill) { tn(t + 0.05, 0.16, sfx, { f: 210, f1: 110, peak: 0.42 }); tn(t + 0.06, 0.07, sfx, { type: 'triangle', f: 880, f1: 660, peak: 0.14 }); }
  };
  A.hurt = function () { if (!A.ok) return; const t = ctx.currentTime; tn(t, 0.18, sfx, { f: 95, f1: 45, peak: 0.9 }); nz(t, 0.1, sfx, { type: 'lowpass', f: 700, peak: 0.5 }); tn(t, 0.9, sfx, { f: 2900, peak: 0.03, a: 0.05 }); };
  // A pane going, and a door on its hinges.
  A.glass = function (x, y, z) { if (!A.ok) return; const o = at(x, y, z, 14, 1.2); nz(o.t, 0.05, o.dest, { type: 'highpass', f: 3800, peak: 0.7 }); for (let i = 0; i < 5; i++) tn(o.t + 0.02 + i * 0.035 + Math.random() * 0.02, 0.12, o.dest, { type: 'triangle', f: 2600 + Math.random() * 3200, f1: 1800 + Math.random() * 1500, peak: 0.12 }); nz(o.t + 0.08, 0.3, o.dest, { type: 'bandpass', f: 5200, q: 2, peak: 0.16, a: 0.03 }); };
  A.door = function (x, y, z) { if (!A.ok) return; const o = at(x, y, z, 8, 1); tn(o.t, 0.22, o.dest, { type: 'sawtooth', f: 210, f1: 150, peak: 0.07, a: 0.04 }); nz(o.t + 0.2, 0.06, o.dest, { type: 'lowpass', f: 900, peak: 0.4 }); tn(o.t + 0.2, 0.08, o.dest, { f: 120, f1: 70, peak: 0.3 }); };
  A.thud = function (x, y, z, level) { if (!A.ok) return; const o = at(x, y, z, 10, level || 1); nz(o.t, 0.2, o.dest, { type: 'lowpass', f: 600, f1: 150, peak: 0.8 }); tn(o.t, 0.15, o.dest, { f: 110, f1: 45, peak: 0.7 }); nz(o.t, 0.08, o.dest, { type: 'highpass', f: 2500, peak: 0.25 }); };

  // ---- voices: wordless shouts, grunts and cries. A buzz like vocal cords, shaped by three mouth resonances
  // that slide from an open "ah" toward "eh", with breath noise on top. Loud enough to carry across a camp.
  A.shout = function (kind, x, y, z) {
    if (!A.ok) return; const o = at(x, y, z, 42, 1.1 * (A.voiceVol === undefined ? 1 : A.voiceVol)); if (o.d > 650) return;
    const t = o.t, f0 = 135 + Math.random() * 75, dur = kind === 'die' ? 0.6 : kind === 'grunt' ? 0.17 : 0.36;
    const os = ctx.createOscillator(); os.type = 'sawtooth';
    if (kind === 'shout') { os.frequency.setValueAtTime(f0, t); os.frequency.linearRampToValueAtTime(f0 * 1.55, t + 0.09); os.frequency.linearRampToValueAtTime(f0 * 1.2, t + dur); }
    else { os.frequency.setValueAtTime(f0 * 1.25, t); os.frequency.exponentialRampToValueAtTime(f0 * (kind === 'die' ? 0.5 : 0.8), t + dur); }
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + 0.03); g.gain.setValueAtTime(1, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const out = amp(3.2); g.connect(out); out.connect(o.dest);
    for (const [fa, fb, q, lv] of [[780, 560, 6, 1], [1250, 1750, 8, 0.7], [2600, 2500, 9, 0.35]]) { const f = filt('bandpass', fa, q), a = amp(lv); f.frequency.setValueAtTime(fa, t); f.frequency.linearRampToValueAtTime(fb, t + dur); os.connect(f); f.connect(a); a.connect(g); }
    os.start(t); os.stop(t + dur + 0.05);
    nz(t, dur * 0.8, o.dest, { type: 'bandpass', f: 1900, q: 0.8, peak: 0.25, a: 0.02 });
  };
  // A guard talking: a few muffled syllables, like speech heard through a wall (the words are shown as text).
  A.mutter = function (x, y, z, n) {
    if (!A.ok) return; const o = at(x, y, z, 18, 0.8 * (A.voiceVol === undefined ? 1 : A.voiceVol)); if (o.d > 90) return;
    let t = o.t; const f0 = 110 + Math.random() * 60, syl = n || 3 + ((Math.random() * 3) | 0);
    for (let i = 0; i < syl; i++) {
      const dur = 0.09 + Math.random() * 0.1, os = ctx.createOscillator(); os.type = 'sawtooth'; const f = f0 * (0.9 + Math.random() * 0.3);
      os.frequency.setValueAtTime(f, t); os.frequency.linearRampToValueAtTime(f * (i === syl - 1 ? 0.8 : 1.05), t + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      const lp = filt('lowpass', 900 + Math.random() * 500, 1.2), a = amp(1.6); os.connect(lp); lp.connect(g); g.connect(a); a.connect(o.dest);
      os.start(t); os.stop(t + dur + 0.03); t += dur + 0.03 + Math.random() * 0.06;
    }
  };
  // Places: a gull over the harbour, a creak of old iron in the factory (and now and then a drip).
  A.gull = function (x, y, z) { if (!A.ok) return; const o = at(x, y, z, 40, 0.5); if (o.d > 220) return; for (let i = 0; i < 2 + ((Math.random() * 3) | 0); i++) tn(o.t + i * 0.22, 0.18, o.dest, { type: 'triangle', f: 1700 + Math.random() * 400, f1: 1100, peak: 0.12 }); };
  A.creak = function (x, y, z) { if (!A.ok) return; const o = at(x, y, z, 20, 0.5); if (o.d > 160) return; if (Math.random() < 0.35) tn(o.t, 0.06, o.dest, { f: 2400 + Math.random() * 900, f1: 1600, peak: 0.08 }); else tn(o.t, 0.7, o.dest, { type: 'sawtooth', f: 90 + Math.random() * 40, f1: 60, peak: 0.06, a: 0.15 }); };
  A.groan = function (x, y, z) { if (!A.ok) return; const o = at(x, y, z, 26, 0.6); if (o.d > 160) return; const f = 46 + Math.random() * 22; tn(o.t, 1.9, o.dest, { type: 'sawtooth', f, f1: f * 0.72, peak: 0.07, a: 0.6 }); tn(o.t + 0.2, 1.4, o.dest, { f: f * 2.98, f1: f * 2.2, peak: 0.045, a: 0.5 }); };
  // Your own heart, when you are badly hurt: a soft double beat.
  A.heartbeat = function (k) { if (!A.ok) return; const t = ctx.currentTime, v = 0.35 + 0.4 * (k || 1); tn(t, 0.12, sfx, { f: 62, f1: 42, peak: v }); tn(t + 0.2, 0.1, sfx, { f: 56, f1: 40, peak: v * 0.7 }); };
  // Thunder from a strike d metres away: it arrives late, and from far off it is all rumble and no crack.
  A.thunder = function (d) {
    if (!A.ok) return; const t = ctx.currentTime + Math.min(9, d / 343), k = clamp1(1.3 - d / 2600);
    if (d < 900) nz(t, 0.25, sfx, { type: 'highpass', f: 1200, peak: 0.5 * k });
    nz(t, 3.5 + d / 900, sfx, { brown: true, type: 'lowpass', f: 220, f1: 50, peak: 1.5 * k, a: 0.06 }); nz(t + 0.4, 4 + d / 700, revIn, { brown: true, type: 'lowpass', f: 150, f1: 45, peak: 1.0 * k, a: 0.3 });
  };
  // Gear: night vision or thermal switching on (a rising whine), and a flare going up (a pop and a long hiss).
  A.gear = function (kind) {
    if (!A.ok) return; const t = ctx.currentTime;
    if (kind === 'nv') { tn(t, 0.5, sfx, { f: 700, f1: 3400, peak: 0.07, a: 0.05 }); mech(t, sfx, 2200, 0.25); }
    else if (kind === 'flare') { nz(t, 0.12, sfx, { type: 'lowpass', f: 1400, f1: 300, peak: 0.8 }); tn(t, 0.1, sfx, { f: 240, f1: 90, peak: 0.6 }); nz(t + 0.05, 1.6, sfx, { type: 'highpass', f: 2600, peak: 0.25, a: 0.05 }); nz(t + 1.4, 0.3, revIn, { type: 'lowpass', f: 900, peak: 0.5 }); }
  };
  // A flock breaking cover somewhere out there: a burst of sharp alarm calls from that direction.
  A.flock = function (x, y, z) { if (!A.ok) return; const o = at(x, y, z, 30, 1); if (o.d > 600) return; for (let i = 0; i < 9; i++) { const f = 2600 + Math.random() * 1800; tn(o.t + i * 0.09 + Math.random() * 0.05, 0.07, o.dest, { f, f1: f * 0.75, peak: 0.16, a: 0.006 }); } nz(o.t, 0.6, o.dest, { type: 'bandpass', f: 1500, q: 0.6, peak: 0.12, a: 0.05 }); };
  A.ui = function () { if (A.ok) tn(ctx.currentTime, 0.05, sfx, { type: 'triangle', f: 660, f1: 520, peak: 0.12 }); };
  // ---- the life of an engine: started, shifted, popping on the overrun, switched off and ticking as it cools.
  // pos = [x, y, z] out in the world, or null for the one you are in. heavy = a truck or an armoured car.
  const place = (pos, ref, lvl) => pos ? at(pos[0], pos[1], pos[2], ref, lvl) : { dest: sfx, t: ctx.currentTime, d: 0 };
  A.starter = function (id, pos) {
    if (!A.ok) return; const o = place(pos, 14, 0.9); if (o.d > 300) return;
    if (id === 'ebike') { tn(o.t, 0.08, o.dest, { type: 'square', f: 1200, peak: 0.05 }); tn(o.t + 0.12, 0.12, o.dest, { type: 'square', f: 1600, peak: 0.05 }); tn(o.t + 0.1, 0.5, o.dest, { f: 200, f1: 900, peak: 0.05, a: 0.1 }); return; }
    const heavy = id === 'truck' || id === 'armour' || id === 'apc' || id === 'tractor', kick = id === 'bike' || id === 'rib';
    if (kick) { nz(o.t, 0.08, o.dest, { type: 'lowpass', f: 600, peak: 0.4 }); tn(o.t + 0.25, 0.3, o.dest, { type: 'sawtooth', f: 60, f1: 160, peak: 0.25, a: 0.02 }); return; }
    // the starter motor grinds the engine over a few times, then it catches with a roar
    const n = heavy ? 7 : 5, gap = heavy ? 0.16 : 0.11;
    for (let i = 0; i < n; i++) { nz(o.t + i * gap, gap * 0.8, o.dest, { type: 'bandpass', f: heavy ? 380 : 650, q: 1.2, peak: 0.28, a: 0.01 }); tn(o.t + i * gap, gap * 0.8, o.dest, { type: 'sawtooth', f: heavy ? 60 : 95, f1: heavy ? 45 : 70, peak: 0.12 }); }
    tn(o.t + n * gap, 0.6, o.dest, { type: 'sawtooth', f: heavy ? 30 : 50, f1: heavy ? 55 : 110, peak: 0.3, a: 0.05 }); nz(o.t + n * gap, 0.5, o.dest, { type: 'lowpass', f: 500, f1: 220, peak: 0.35, a: 0.05 });
  };
  A.engineOff = function (id, pos) {
    if (!A.ok) return; const o = place(pos, 12, 0.8); if (o.d > 200) return;
    if (id === 'ebike') { tn(o.t, 0.5, o.dest, { f: 700, f1: 150, peak: 0.04, a: 0.02 }); return; }
    const heavy = id === 'truck' || id === 'armour' || id === 'apc' || id === 'tractor';
    tn(o.t, 0.5, o.dest, { type: 'sawtooth', f: heavy ? 40 : 70, f1: heavy ? 14 : 22, peak: 0.25, a: 0.02 }); nz(o.t, 0.35, o.dest, { type: 'lowpass', f: 400, f1: 80, peak: 0.25 });
    if (heavy) nz(o.t + 0.3, 0.5, o.dest, { type: 'highpass', f: 2500, f1: 1500, peak: 0.08, a: 0.05 });      // air brakes letting go
    // the hot metal ticking as it cools
    for (let i = 0; i < 7; i++) tn(o.t + 0.8 + i * (0.35 + Math.random() * 0.4), 0.02, o.dest, { type: 'triangle', f: 3400 + Math.random() * 1500, peak: 0.025 });
  };
  A.shift = function (pos, heavy) { if (!A.ok) return; const o = place(pos, 10, 0.7); if (o.d > 120) return; nz(o.t, 0.05, o.dest, { type: 'lowpass', f: heavy ? 500 : 900, peak: heavy ? 0.3 : 0.18 }); tn(o.t, 0.06, o.dest, { f: heavy ? 110 : 160, f1: heavy ? 70 : 100, peak: heavy ? 0.22 : 0.12 }); if (heavy) nz(o.t + 0.04, 0.2, o.dest, { type: 'highpass', f: 3000, peak: 0.05, a: 0.02 }); };
  // Pops and burbles from the exhaust as you lift off at high revs; big = a backfire from a tired old engine.
  A.pop = function (pos, big) { if (!A.ok) return; const o = place(pos, big ? 40 : 14, big ? 1.1 : 0.7); if (o.d > (big ? 500 : 160)) return; nz(o.t, big ? 0.1 : 0.03, o.dest, { type: 'lowpass', f: big ? 1800 : 900, f1: 200, peak: big ? 0.9 : 0.3, a: 0.001 }); tn(o.t, big ? 0.14 : 0.05, o.dest, { f: big ? 90 : 140, f1: 50, peak: big ? 0.6 : 0.2 }); };
  A.slam = function (pos) { if (!A.ok) return; const o = place(pos, 10, 0.8); if (o.d > 100) return; nz(o.t, 0.08, o.dest, { type: 'lowpass', f: 700, f1: 200, peak: 0.55 }); tn(o.t, 0.1, o.dest, { f: 120, f1: 60, peak: 0.4 }); nz(o.t + 0.01, 0.12, o.dest, { type: 'bandpass', f: 2400, q: 2, peak: 0.08 }); };
  // A flock going up close by: a clatter of wings.
  A.flap = function (x, y, z) { if (!A.ok) return; const o = at(x, y, z, 14, 1); if (o.d > 260) return; for (let i = 0; i < 10; i++) nz(o.t + i * 0.05 + Math.random() * 0.03, 0.06, o.dest, { type: 'bandpass', f: 600 + Math.random() * 500, q: 0.8, peak: 0.28, a: 0.01 }); };
  // A hand flare struck: the scrape, then the fizz as it catches.
  A.fizz = function () { if (!A.ok) return; const t = ctx.currentTime; nz(t, 0.08, sfx, { type: 'bandpass', f: 2400, q: 0.7, peak: 0.35, a: 0.01 }); nz(t + 0.06, 0.9, sfx, { type: 'highpass', f: 3200, peak: 0.18, a: 0.08 }); };
  // A village dog barking at you: two sharp barks.
  A.bark = function (x, y, z) { if (!A.ok) return; const o = at(x, y, z, 18, 0.9); if (o.d > 260) return; for (let i = 0; i < 2; i++) { tn(o.t + i * 0.24, 0.09, o.dest, { type: 'sawtooth', f: 540 - i * 60, f1: 300, peak: 0.22 }); nz(o.t + i * 0.24, 0.08, o.dest, { type: 'bandpass', f: 950, q: 1.2, peak: 0.32 }); } };
  // An axe going into wood, some way off.
  A.chop = function (x, y, z) { if (!A.ok) return; const o = at(x, y, z, 20, 0.8); if (o.d > 220) return; nz(o.t, 0.05, o.dest, { type: 'bandpass', f: 1400, q: 1, peak: 0.6 }); tn(o.t, 0.08, o.dest, { f: 190, f1: 110, peak: 0.4 }); };
  // Their radio, picked up on yours: a burst of static either side of the words.
  A.crackle = function () { if (!A.ok) return; const t = ctx.currentTime; nz(t, 0.32, vox, { type: 'bandpass', f: 1700, q: 0.6, peak: 0.13, a: 0.01 }); nz(t + 0.36, 0.12, vox, { type: 'highpass', f: 3200, peak: 0.08 }); tn(t + 0.05, 0.05, vox, { type: 'square', f: 900, peak: 0.03 }); };
  A.radio = function () { if (!A.ok) return; const t = ctx.currentTime; nz(t, 0.12, vox, { type: 'highpass', f: 2500, peak: 0.16 }); tn(t + 0.14, 0.07, vox, { type: 'square', f: 1250, peak: 0.06 }); tn(t + 0.26, 0.07, vox, { type: 'square', f: 1650, peak: 0.06 }); };

  // ---- sounds that keep going: the helicopter and engines. Call A.loop every frame while one should be heard.
  function mkLoop(type) {
    const out = amp(0), lp = filt('lowpass', 12000), pan = panner(0);
    out.connect(lp); lp.connect(pan); pan.connect(sfx);
    const v = { out, lp, pan, src: [], rate: null, seen: frame, dop: 1 };
    const nsrc = buf => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * 1.5); v.src.push(s); return s; };
    const osc = (tp, f) => { const o = ctx.createOscillator(); o.type = tp; o.frequency.value = f; o.start(); v.src.push(o); return o; };
    if (type === 'heli') {
      // blade chop: low rumble switched on and off about eleven times a second, plus a turbine whine and hiss
      const f = filt('lowpass', 380), chop = amp(0.5), lg = amp(0.5), cg = amp(2.4);
      osc('sawtooth', 11.5).connect(lg); lg.connect(chop.gain); nsrc(brown).connect(f); f.connect(chop); chop.connect(cg); cg.connect(out);
      const wf = filt('bandpass', 1300, 2), wg = amp(0.05); osc('sawtooth', 660).connect(wf); wf.connect(wg); wg.connect(out);
      const hf = filt('highpass', 3000), hg = amp(0.06); nsrc(white).connect(hf); hf.connect(hg); hg.connect(out);
    } else if (type === 'drone') {
      // four small rotors: a high, slightly uneven buzz
      const f = filt('bandpass', 900, 1.2), g = amp(0.5); for (const hz of [176, 183, 352, 366]) { const o = osc('sawtooth', hz), og = amp(0.2); o.connect(og); og.connect(f); } f.connect(g); g.connect(out);
    } else if (type === 'siren') {
      // the compound siren: a wailing two-tone rise and fall
      const o = osc('sawtooth', 600), lfo = osc('triangle', 0.18), lg = amp(260), f = filt('bandpass', 900, 0.8), g = amp(0.5);
      lfo.connect(lg); lg.connect(o.frequency); o.connect(f); f.connect(g); g.connect(out);
      const o2 = osc('square', 905), l2g = amp(390); lfo.connect(l2g); l2g.connect(o2.frequency); const g2 = amp(0.12); o2.connect(g2); g2.connect(f);
    } else if (type === 'radio') {
      // a cheap transistor radio at a camp: a tinny tune that hops between notes, crackle under it
      const o = osc('square', 330), step = osc('square', 1.7), sg = amp(110), step2 = osc('square', 0.45), sg2 = amp(70), f = filt('bandpass', 1400, 1.6), g = amp(0.16);
      step.connect(sg); sg.connect(o.frequency); step2.connect(sg2); sg2.connect(o.frequency); o.connect(f); f.connect(g); g.connect(out);
      const b = osc('triangle', 110), bs = osc('square', 0.85), bsg = amp(28), bg = amp(0.1); bs.connect(bsg); bsg.connect(b.frequency); b.connect(bg); bg.connect(f);
      const cf = filt('highpass', 2500), cg = amp(0.035); nsrc(white).connect(cf); cf.connect(cg); cg.connect(out);
    } else if (type === 'falls') {
      // falling water: a broad low roar with a hiss on top
      const f = filt('lowpass', 700, 0.5), g = amp(0.9); nsrc(brown).connect(f); f.connect(g); g.connect(out);
      const f2 = filt('bandpass', 2600, 0.6), g2 = amp(0.25); nsrc(white).connect(f2); f2.connect(g2); g2.connect(out);
    } else if (type === 'eng_ebike') {
      // An electric motor: a thin whine that climbs with speed, and the tyres. Almost nothing at a standstill.
      const o = osc('sine', 300), o2 = osc('triangle', 600), g = amp(0), g2 = amp(0), f = filt('bandpass', 900, 2);
      o.connect(g); o2.connect(g2); g.connect(f); g2.connect(f); f.connect(out);
      const tf = filt('bandpass', 900, 0.6), tg = amp(0); nsrc(white).connect(tf); tf.connect(tg); tg.connect(out);
      v.rate = k => {
        const t = ctx.currentTime, q = typeof k === 'number' ? { rpm: k, load: 0.5, tyre: k, surf: 'road' } : k, s = Math.max(0, Math.min(1.1, q.rpm));
        o.frequency.setTargetAtTime(180 + s * 1400, t, 0.05); o2.frequency.setTargetAtTime(360 + s * 2800, t, 0.05); f.frequency.setTargetAtTime(400 + s * 2600, t, 0.05);
        g.gain.setTargetAtTime(0.04 + 0.1 * s * (0.4 + 0.6 * Math.min(1, q.load)), t, 0.05); g2.gain.setTargetAtTime(0.03 * s, t, 0.05);
        const sf = q.surf === 'gravel' ? [2600, 0.8, 0.32] : q.surf === 'mud' ? [380, 1.1, 0.3] : [950, 0.5, 0.12]; tf.frequency.setTargetAtTime(sf[0], t, 0.1); tg.gain.setTargetAtTime(Math.max(0, Math.min(1, q.tyre || 0)) * sf[2], t, 0.08);
      };
    } else if (type === 'slide') {
      // tires letting go: the recordings (audio-rec.js), or until they are in, a tight, wavering screech
      const rec = A.rec && A.rec.slide && A.rec.slide(out, v.src); if (rec) { v.rate = rec; return v; }
      const f = filt('bandpass', 1900, 7), g = amp(0); nsrc(white).connect(f); f.connect(g); g.connect(out);
      const o = osc('sine', 1650), og = amp(0), lfo = osc('sine', 6.5), lg = amp(60); lfo.connect(lg); lg.connect(o.frequency); o.connect(og); og.connect(out);
      v.rate = k => { const t = ctx.currentTime, q = Math.max(0, Math.min(1, k.k || 0)) * (1 - 0.6 * k.loose); g.gain.setTargetAtTime(q * 0.5, t, 0.05); og.gain.setTargetAtTime(q * 0.06, t, 0.05); f.frequency.setTargetAtTime(1700 + q * 500, t, 0.1); };
    } else if (type === 'wind') {
      // the wind in your ears on a bike or a quad at speed
      const f = filt('highpass', 700, 0.5), g = amp(0), f2 = filt('lowpass', 260), g2 = amp(0); nsrc(white).connect(f); f.connect(g); g.connect(out); nsrc(brown).connect(f2); f2.connect(g2); g2.connect(out);
      v.rate = k => { const t = ctx.currentTime, q = Math.max(0, Math.min(1, +k || 0)); g.gain.setTargetAtTime(q * q * 0.22, t, 0.1); g2.gain.setTargetAtTime(q * 0.5, t, 0.1); f.frequency.setTargetAtTime(500 + q * 900, t, 0.2); };
    } else {
      // An engine: the firing rate of its cylinders at the current revs, with harmonics that brighten as you open the
      // throttle, the breath of intake and exhaust, and the tyres on whatever is underneath. Each machine has its own:
      // fire = firing pulses per revolution; idle and red = revs; bright = how harsh it gets under load; rasp = a
      // two-stroke's buzz; rough = an old engine's unevenness; burble = a big petrol engine's lumpy beat; clatter = a
      // diesel's knock; track = the clank and squeal of tracks; whine = a jet pump; boat = water rushing; ref = how far it carries.
      const ENG = {
        eng_bike: { fire: 1, idle: 1600, red: 9500, bright: 1.6, rasp: 0.55, ref: 22 }, eng_quad: { fire: 0.5, idle: 1300, red: 8200, bright: 1.1, rough: 0.2, ref: 18 },
        eng_buggy: { fire: 2, idle: 900, red: 6800, bright: 1.1, rasp: 0.2, ref: 18 }, eng_car: { fire: 2, idle: 720, red: 5400, bright: 0.85, rough: 0.6, ref: 16 },
        eng_scout: { fire: 3, idle: 750, red: 5200, bright: 0.85, ref: 18 }, eng_wagon: { fire: 4, idle: 620, red: 4600, bright: 0.8, burble: 0.5, ref: 20 }, eng_pickup: { fire: 4, idle: 640, red: 4800, bright: 0.9, burble: 0.6, ref: 20 },
        eng_truck: { fire: 3, idle: 600, red: 2900, bright: 0.65, clatter: 0.6, ref: 30 }, eng_armour: { fire: 4, idle: 620, red: 3000, bright: 0.6, clatter: 0.5, ref: 30 },
        eng_apc: { fire: 4, idle: 600, red: 2700, bright: 0.55, clatter: 0.55, track: 1, ref: 34 }, eng_tractor: { fire: 1.5, idle: 480, red: 2100, bright: 0.5, clatter: 0.7, rough: 0.3, ref: 24 },
        eng_rib: { fire: 1, idle: 1000, red: 6000, bright: 1.2, rasp: 0.35, boat: 1, ref: 20 }, eng_skiff: { fire: 1.5, idle: 700, red: 3200, bright: 0.6, clatter: 0.4, boat: 1, ref: 20 },
        eng_speedboat: { fire: 4, idle: 800, red: 5600, bright: 1.0, burble: 0.45, boat: 1, ref: 26 }, eng_jetski: { fire: 1.5, idle: 1400, red: 7500, bright: 1.3, whine: 0.5, boat: 1, ref: 20 },
        eng_muscle: { fire: 4, idle: 700, red: 5800, bright: 1.05, burble: 0.9, rasp: 0.25, ref: 26 }, eng_mudder: { fire: 4, idle: 620, red: 4600, bright: 0.95, burble: 0.8, ref: 26 },
        eng_camper: { fire: 3, idle: 620, red: 3100, bright: 0.6, clatter: 0.5, ref: 26 }, eng_duck: { fire: 3, idle: 640, red: 3200, bright: 0.7, clatter: 0.45, ref: 28 },
        eng_gen: { fire: 1, idle: 1800, red: 1800, bright: 0.5, ref: 12 }
      };
      ENG.eng_boat = ENG.eng_skiff;
      const S = ENG[type] || ENG.eng_scout, boat = !!S.boat; v.ref = S.ref;
      const o1 = osc('sawtooth', 40), o2 = osc('square', 20), o3 = osc('sawtooth', 80), o4 = osc('triangle', 121), f = filt('lowpass', 600, 1.2), g1 = amp(0.3), g2 = amp(0.2), g3 = amp(0.12), g4 = amp(0.06);
      o1.connect(g1); o2.connect(g2); o3.connect(g3); o4.connect(g4); g1.connect(f); g2.connect(f); g3.connect(f); g4.connect(f);
      // the whole engine note goes through one gain, so a burble or a misfire can make it lumpy
      const body = amp(1), syn = amp(1); f.connect(body); body.connect(syn); syn.connect(out);
      // a recorded engine (audio-rec.js) plugs in once it has loaded; the made-in-code one then sits quietly under it
      let rec = null, rk = 1;
      const nf = filt('bandpass', boat ? 900 : 300, 0.7), ng = amp(0.12); nsrc(brown).connect(nf); nf.connect(ng); ng.connect(out);
      const tf = filt('bandpass', 900, 0.6), tg = amp(0); nsrc(white).connect(tf); tf.connect(tg); tg.connect(out);
      let rasp = null, rough = null, burble = null, clat = null, trk = null, whine = null;
      if (S.rasp) { const o = osc('square', 80), rf = filt('bandpass', 2400, 1.5), rg = amp(0); o.connect(rf); rf.connect(rg); rg.connect(out); rasp = { o, rf, rg }; }
      if (S.rough) { const l = osc('sine', 2.3), lg = amp(0); l.connect(lg); lg.connect(o1.frequency); const l2 = osc('sine', 3.7), l2g = amp(0); l2.connect(l2g); l2g.connect(body.gain); rough = { lg, l2g }; }
      if (S.burble) { const l = osc('square', 10), lg = amp(0); l.connect(lg); lg.connect(body.gain); burble = { l, lg }; }
      if (S.clatter) { const cf = filt('bandpass', 2300, 1.2), cg = amp(0), l = osc('square', 30), lg = amp(0); nsrc(white).connect(cf); cf.connect(cg); cg.connect(out); l.connect(lg); lg.connect(cg.gain); clat = { cg, l, lg }; }
      if (S.track) { const cf = filt('lowpass', 900), cg = amp(0), l = osc('square', 4), lg = amp(0); nsrc(white).connect(cf); cf.connect(cg); cg.connect(out); l.connect(lg); lg.connect(cg.gain); const sq = osc('sine', 1150), sg = amp(0), sl = osc('sine', 0.7), slg = amp(90); sl.connect(slg); slg.connect(sq.frequency); sq.connect(sg); sg.connect(out); trk = { cg, l, lg, sg }; }
      if (S.whine) { const o = osc('sine', 600), wg = amp(0); o.connect(wg); wg.connect(out); whine = { o, wg }; }
      // k: a number (old style, 0..1 speed) or { rpm 0..1, load 0..1, tyre 0..1, surf: road | gravel | mud | water, dop: doppler }
      v.rate = k => {
        const t = ctx.currentTime, o = typeof k === 'number' ? { rpm: k, load: 0.5, tyre: k, surf: 'road' } : k, dop = o.dop || 1;
        if (!rec && A.rec && A.rec.ready) { rec = A.rec.engine(type, out, v.src); if (rec) { syn.gain.value = 0.05; rk = 0.25; } }
        const r01 = Math.max(0, Math.min(1.1, o.rpm)), rpm = S.idle + (S.red - S.idle) * r01, fq = rpm / 60 * S.fire * dop, ld = Math.max(0, Math.min(1, o.load));
        o1.frequency.setTargetAtTime(fq, t, 0.04); o2.frequency.setTargetAtTime(fq * 0.5, t, 0.04); o3.frequency.setTargetAtTime(fq * 2, t, 0.04); o4.frequency.setTargetAtTime(fq * 3.02, t, 0.04);
        f.frequency.setTargetAtTime(220 + fq * 3 + ld * 2400 * S.bright, t, 0.05);
        g1.gain.setTargetAtTime(0.22 + 0.14 * ld, t, 0.05); g4.gain.setTargetAtTime(0.03 + 0.08 * ld * S.bright, t, 0.05);
        nf.frequency.setTargetAtTime(Math.min(2400, 120 + fq * 3), t, 0.06); ng.gain.setTargetAtTime(((boat ? 0.3 : 0.07) + 0.22 * ld) * (boat ? Math.sqrt(rk) : rk), t, 0.08); if (rec) rec(r01, ld, dop, o);
        if (rasp) { rasp.o.frequency.setTargetAtTime(fq * 2, t, 0.04); rasp.rf.frequency.setTargetAtTime(1600 + r01 * 2600, t, 0.05); rasp.rg.gain.setTargetAtTime(S.rasp * (0.05 + 0.12 * ld) * (0.4 + r01) * rk, t, 0.05); }
        if (rough) { rough.lg.gain.setTargetAtTime(fq * 0.05 * S.rough * (1 - r01 * 0.6), t, 0.1); rough.l2g.gain.setTargetAtTime(0.25 * S.rough * (1 - r01 * 0.7), t, 0.1); }
        if (burble) { burble.l.frequency.setTargetAtTime(Math.max(4, fq * 0.25), t, 0.05); burble.lg.gain.setTargetAtTime(S.burble * 0.45 * (1 - Math.min(1, r01 * 1.5)), t, 0.08); }
        if (clat) { clat.l.frequency.setTargetAtTime(fq, t, 0.04); const c = S.clatter * (0.05 + 0.06 * ld) * (1 - r01 * 0.5) * rk; clat.cg.gain.setTargetAtTime(c, t, 0.06); clat.lg.gain.setTargetAtTime(c, t, 0.06); }
        if (trk) { const sp = Math.max(0, Math.min(1, o.tyre || 0)); trk.l.frequency.setTargetAtTime(2 + sp * 18, t, 0.1); trk.cg.gain.setTargetAtTime(0.18 * sp, t, 0.1); trk.lg.gain.setTargetAtTime(0.18 * sp, t, 0.1); trk.sg.gain.setTargetAtTime(0.035 * sp * (0.5 + 0.5 * Math.sin(t * 0.9)), t, 0.2); }
        if (whine) { whine.o.frequency.setTargetAtTime(fq * 6, t, 0.05); whine.wg.gain.setTargetAtTime(S.whine * 0.05 * (0.2 + r01) * rk, t, 0.05); }
        const tyre = Math.max(0, Math.min(1, o.tyre || 0)), sf = o.surf === 'gravel' ? [2600, 0.8, 0.32] : o.surf === 'mud' ? [380, 1.1, 0.3] : o.surf === 'water' ? [1300, 0.5, 0.4] : [950, 0.5, 0.12];
        tf.frequency.setTargetAtTime(sf[0], t, 0.1); tf.Q.setTargetAtTime(sf[1], t, 0.1); tg.gain.setTargetAtTime(boat ? 0 : Math.min(0.6, tyre * sf[2] * (1 + (o.spin || 0) * 1.5)), t, 0.08);
      };
    }
    return v;
  }
  // inside = you are in it, so it is not positioned in the world.
  A.loop = function (key, type, x, y, z, level, rate, inside) {
    if (!A.ok) return; let v = loops.get(key);
    // the same key asked for with a different sound (a vehicle's place in the list changed, or you changed vehicles): rebuild it
    if (v && v.type !== type) { for (const s of v.src) { try { s.stop(); } catch (e) { /* already stopped */ } } v.out.disconnect(); loops.delete(key); v = null; }
    if (!v) { v = mkLoop(type); v.type = type; loops.set(key, v); }
    v.seen = frame; const t = ctx.currentTime; let g = level, pan = 0, cut = 14000;
    if (!inside) {
      const dx = x - Ls.x, dy = y - Ls.y, dz = z - Ls.z, d = Math.hypot(dx, dy, dz), ref = v.ref || (type === 'heli' ? 40 : type === 'siren' ? 260 : type === 'falls' ? 30 : 12);
      g = level * ref / (ref + Math.max(0, d - ref * 0.5)); pan = Math.sin(Math.atan2(dx, -dz) - Ls.yaw) * Math.min(1, d / 4) * 0.8;
      // big engines carry a long way, their low rumble most of all
      cut = Math.max(type.indexOf('eng_') === 0 ? 700 : 400, 14000 / (1 + d / (ref > 20 ? 110 : 60)));
      // coming toward you the note is higher, going away lower (worked out from how fast the distance changes)
      if (v.lastD !== undefined && t > v.lastT + 0.005) { const vr = Math.max(-70, Math.min(70, (d - v.lastD) / (t - v.lastT))); v.dop += (343 / (343 + vr) - v.dop) * 0.35; }
      v.lastD = d; v.lastT = t;
    } else v.dop = 1;
    g *= type.indexOf('eng_') === 0 || type === 'heli' ? 0.8 : 1;          // engines and rotors sit a little under the rest
    if (rate && typeof rate === 'object') rate.dop = v.dop || 1;
    v.out.gain.setTargetAtTime(g, t, 0.08); v.lp.frequency.setTargetAtTime(cut, t, 0.1); if (v.pan.pan) v.pan.pan.setTargetAtTime(pan, t, 0.08); if (v.rate) v.rate(rate || 0);
  };
  // End of a frame: anything not asked for this frame fades out and is then removed.
  A.endFrame = function () {
    if (!A.ok) return;
    // machines being auditioned from the sound test
    for (const k in demo) if (k.indexOf('loop:') === 0 && held(k)) { const ty = k.slice(5), p = A.ahead(ty === 'heli' ? 45 : 14); A.loop('demo_' + ty, ty, p[0], p[1], p[2], 1.2, 0.5 + 0.5 * Math.sin(ctx.currentTime * 1.3), false); }
    frame++;
    for (const [k, v] of loops) {
      if (v.seen >= frame - 1) continue;
      v.out.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      if (v.seen < frame - 60) { for (const s of v.src) { try { s.stop(); } catch (e) { /* already stopped */ } } v.out.disconnect(); loops.delete(k); }
    }
  };

  // ---- ambience ----
  // Steady layers (wind, water, surf, fire, cicadas) plus wildlife that behaves like individual animals:
  // each bird, cricket and frog has its own voice, its own place in the stereo field and its own timing.
  const beds = {}, birds = [], crickets = [], frogs = []; let birdT = 1, gullT = 1.5, popT = 0, cicP = [9, 13];
  function bed(buf, type, f, q) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const fl = filt(type, f, q), g = amp(0); s.connect(fl); fl.connect(g); g.connect(amb); s.start(0, Math.random()); return { f: fl, g }; }
  function cicadaBed(f, rate) {
    const s = ctx.createBufferSource(); s.buffer = white; s.loop = true; const fl = filt('bandpass', f, 11), m = amp(0.55), l = ctx.createOscillator(), d = amp(0.45), g = amp(0);
    l.type = 'triangle'; l.frequency.value = rate; l.connect(d); d.connect(m.gain); s.connect(fl); fl.connect(m); m.connect(g); g.connect(amb); s.start(0, Math.random()); l.start(); return { g };
  }
  function buildAmbience() {
    beds.wind = bed(brown, 'bandpass', 500, 0.6); beds.water = bed(white, 'bandpass', 1400, 0.9); beds.fire = bed(brown, 'bandpass', 350, 0.8);
    // rain: a broad hiss of drops plus a low drumming; sand and snow in the wind: a thin, high hiss
    beds.rain = bed(white, 'bandpass', 2600, 0.35); beds.rainLow = bed(brown, 'lowpass', 500); beds.grit = bed(white, 'highpass', 3800);
    beds.cic1 = cicadaBed(5600, 46); beds.cic2 = cicadaBed(4300, 38);
    // surf: low rumble that swells and falls every nine seconds or so
    const ss = ctx.createBufferSource(); ss.buffer = brown; ss.loop = true; const sf = filt('lowpass', 600), sw = amp(0.6), sg = amp(0), sl = ctx.createOscillator(), sd = amp(0.4);
    sl.frequency.value = 0.11; sl.connect(sd); sd.connect(sw.gain); ss.connect(sf); sf.connect(sw); sw.connect(sg); sg.connect(amb); ss.start(); sl.start(); beds.surf = { g: sg };
  }
  // Somewhere for one animal to call from: a place left-to-right, and how far away (far = quieter and duller).
  function perch(level) {
    const far = Math.random(), p = panner(rnd(-0.9, 0.9)), lp = filt('lowpass', 9500 - far * 6000), g = amp(level * (1 - far * 0.65)), r = amp(0.25 + far * 0.4);
    lp.connect(g); g.connect(p); p.connect(amb); p.connect(r); r.connect(revIn);
    return lp;
  }
  // Birds: five kinds of song. A bird repeats its own phrase a few times from one place, then falls silent.
  function newBird() {
    const kind = (Math.random() * 5) | 0, base = [2700, 3300, 2100, 540, 4300][kind] * rnd(0.85, 1.15), ph = [];
    if (kind === 0) { let t = 0; const n = 5 + ((Math.random() * 4) | 0); for (let i = 0; i < n; i++) { const f = base * rnd(0.8, 1.4); ph.push([t, f, f * rnd(0.85, 1.25), rnd(0.05, 0.11)]); t += rnd(0.09, 0.16); } }   // warbler: a tumbling run
    else if (kind === 1) ph.push([0, base, base * 0.98, 0.24], [0.32, base * 0.78, base * 0.76, 0.32]);                                                                                         // two clear whistles
    else if (kind === 2) { const n = 8 + ((Math.random() * 9) | 0), r = rnd(0.05, 0.08); for (let i = 0; i < n; i++) ph.push([i * r, base, base * 1.08, r * 0.6]); }                              // trill
    else if (kind === 3) ph.push([0, base, base * 1.06, 0.3], [0.44, base * 1.12, base, 0.52], [1.08, base, base * 0.95, 0.32]);                                                                   // dove: soft coos
    else { const n = 3 + ((Math.random() * 3) | 0); for (let i = 0; i < n; i++) ph.push([i * 0.21, base * 1.1, base * 0.8, 0.13]); }                                                             // thin falling "tsee"
    return { kind, ph, dest: perch(kind === 3 ? 1.5 : 1), gap: rnd(2.5, 7), left: 2 + ((Math.random() * 4) | 0), next: ctx.currentTime + rnd(0, 2) };
  }
  function sing(b) {
    const t = ctx.currentTime + 0.03; let end = 0;
    for (const n of b.ph) { tn(t + n[0], n[3], b.dest, { f: n[1], f1: n[2], peak: 0.15, a: b.kind === 3 ? 0.05 : 0.008 }); end = Math.max(end, n[0] + n[3]); }
    return end;
  }
  // Crickets chirp in short bursts of two to four quick pulses, each insect at its own pitch and pace.
  function newCricket() { return { f: rnd(3900, 5100), rate: rnd(1.7, 3.1), n: 2 + ((Math.random() * 3) | 0), gap: rnd(0.022, 0.032), dest: perch(1), next: ctx.currentTime + Math.random() }; }
  // Frogs: high peepers, rattling ribbits and the odd deep bullfrog.
  function newFrog() { const kind = Math.random() < 0.45 ? 0 : Math.random() < 0.7 ? 1 : 2; return { kind, f: kind === 0 ? rnd(2500, 3100) : kind === 1 ? rnd(420, 640) : rnd(105, 150), every: kind === 0 ? rnd(0.8, 1.5) : kind === 1 ? rnd(2, 5) : rnd(4, 9), dest: perch(kind === 2 ? 1.6 : 1), next: ctx.currentTime + Math.random() * 3 }; }
  function croak(c, t) {
    if (c.kind === 0) tn(t, 0.13, c.dest, { f: c.f * 0.9, f1: c.f * 1.12, peak: 0.08, a: 0.02 });
    else if (c.kind === 1) { for (let g = 0; g < 2; g++) for (let i = 0; i < (g ? 5 : 9); i++) tn(t + g * 0.34 + i * 0.03, 0.02, c.dest, { type: 'triangle', f: c.f * (1 + g * 0.25 + i * 0.015), peak: 0.07, a: 0.004 }); }
    else { for (let i = 0; i < 14; i++) tn(t + i * 0.036, 0.03, c.dest, { type: 'sawtooth', f: c.f * (1 - i * 0.012), peak: 0.07, a: 0.006 }); }
  }
  function gull() { const d = perch(1.3), t = ctx.currentTime, n = 3 + ((Math.random() * 4) | 0); let at2 = 0; for (let i = 0; i < n; i++) { tn(t + at2, 0.26, d, { type: 'triangle', f: rnd(1650, 1850), f1: 1100, peak: 0.28, a: 0.03 }); at2 += Math.max(0.2, 0.46 - i * 0.05); } }
  function crowd(list, want, make) { while (list.length < want) list.push(make()); if (list.length > want) list.length = want; }

  // s: wind, water, crickets, cicadas, surf, fire (levels 0..1) and birds, frogs, gulls (how busy, 0..1+)
  A.ambient = function (s, dt) {
    if (!A.ok) return; const t = ctx.currentTime, lv = k => Math.max(s[k] || 0, held(k) ? 1 : 0);
    // recorded wind, rain, sea, birds and crickets (audio-rec.js): the made-in-code layers drop to a little under them
    const R = A.rec && A.rec.amb ? A.rec.amb(s, lv, dt) : null, RK = { wind: 1, rain: 1, surf: 1, birds: 1, crickets: 1, gulls: 1 };
    if (R) Object.assign(RK, R);
    const set = (n, v) => n.g.gain.setTargetAtTime(v, t, 0.6);
    // Wind comes in gusts rather than as a steady hiss.
    const gust = 0.6 + 0.25 * Math.sin(t * 0.31) + 0.15 * Math.sin(t * 0.13 + 2) + 0.12 * Math.sin(t * 0.83 + 1), wind = lv('wind');
    set(beds.wind, (0.03 + wind * 0.2) * gust * RK.wind); beds.wind.f.frequency.setTargetAtTime(330 + wind * 500 + gust * 220, t, 0.8);
    // Under a roof the rain is duller and quieter.
    const rain = lv('rain'), roof = s.shelter || 0;
    set(beds.rain, rain * 0.13 * (1 - roof * 0.6) * RK.rain); beds.rain.f.frequency.setTargetAtTime(2600 - roof * 1700, t, 0.3); set(beds.rainLow, rain * 0.1 * RK.rain); set(beds.grit, lv('grit') * 0.07 * gust);
    set(beds.water, lv('water') * 0.14); set(beds.fire, lv('fire') * 0.12); beds.surf.g.gain.setTargetAtTime(lv('surf') * 0.26 * RK.surf, t, 1.5);
    // Cicadas rise to a rattle and die away again, the two groups out of step with each other.
    const cic = lv('cicadas'); for (let k = 0; k < 2; k++) { const w = 0.5 - 0.5 * Math.cos(6.283 * ((t + k * 4) % cicP[k]) / cicP[k]); set(k ? beds.cic2 : beds.cic1, cic * 0.16 * w * w); }
    crowd(birds, Math.min(4, Math.round(lv('birds') * 3 * RK.birds)), newBird);
    for (let i = birds.length - 1; i >= 0; i--) { const b = birds[i]; if (t < b.next) continue; const len = sing(b); b.next = t + len + b.gap * rnd(0.7, 1.3); if (--b.left <= 0) birds[i] = Object.assign(newBird(), { next: t + rnd(3, 9) }); }
    crowd(crickets, Math.min(6, Math.round(lv('crickets') * 6 * RK.crickets)), newCricket);
    for (const c of crickets) while (c.next < t + 0.25) { for (let k = 0; k < c.n; k++) tn(c.next + k * c.gap, 0.012, c.dest, { f: c.f, peak: 0.06, a: 0.004 }); c.next += rnd(0.92, 1.08) / c.rate + (Math.random() < 0.04 ? rnd(1.5, 4) : 0); }
    crowd(frogs, Math.min(5, Math.round(lv('frogs') * 5)), newFrog);
    for (const c of frogs) if (t >= c.next) { croak(c, t + 0.02); c.next = t + c.every * rnd(0.8, 1.3); }
    const gl = lv('gulls'); if (gl > 0.02 && (gullT -= dt) <= 0) { gullT = rnd(4, 11) / gl; if (!(A.rec && A.rec.gull(gl))) gull(); }
    const fire = lv('fire'); if (fire > 0.05 && (popT -= dt) <= 0) { popT = rnd(0.05, 0.45); nz(t, 0.02, amb, { type: 'highpass', f: rnd(1800, 4300), peak: 0.2 * fire }); }
  };

  // ---- music: a tension drone that follows how much danger you are in, and a sparse theme for the menus
  let droneG, droneF, menuIn, tens = 0, pulseT = 0, beatN = 0, stealthT = 0, heartT = 0, chordT = 0.5, pluckT = 3, chordI = 0;
  const CHORDS = [[110, 164.8, 220, 261.6], [87.3, 130.8, 174.6, 220], [73.4, 110, 146.8, 174.6], [82.4, 123.5, 164.8, 196]], PLUCK = [440, 523.3, 587.3, 659.3, 784, 880];
  function buildMusic() {
    droneF = filt('lowpass', 160, 1); droneG = amp(0); droneF.connect(droneG); droneG.connect(mus);
    for (const [tp, f, lv] of [['sawtooth', 55, 0.5], ['sawtooth', 55.6, 0.5], ['sine', 82.5, 0.6], ['sine', 27.5, 0.7]]) { const o = ctx.createOscillator(), g = amp(lv); o.type = tp; o.frequency.value = f; o.connect(g); g.connect(droneF); o.start(); }
    menuIn = amp(1); const dl = ctx.createDelay(1.5), fb = amp(0.4), wet = amp(0.5); dl.delayTime.value = 0.46;
    menuIn.connect(mus); menuIn.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(mus);
  }
  function pad(notes) {
    const t = ctx.currentTime;
    for (const f of notes) for (const det of [-4, 5]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = det;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.04, t + 3); g.gain.setValueAtTime(0.04, t + 7); g.gain.linearRampToValueAtTime(0.0001, t + 12);
      o.connect(g); g.connect(menuIn); o.start(t); o.stop(t + 12.2);
    }
  }
  // s: tension 0..1, combat, lowHp, menu
  A.music = function (s, dt) {
    if (!A.ok) return; const t = ctx.currentTime, combat = s.combat || held('combat'), tension = Math.max(s.tension || 0, held('tension') ? 0.8 : 0), menu = s.menu || held('menu');
    tens += ((combat ? 1 : tension) - tens) * Math.min(1, dt * (combat ? 2 : 0.35));
    droneG.gain.setTargetAtTime(Math.max(0, tens - 0.15) * 0.2, t, 0.5); droneF.frequency.setTargetAtTime(130 + tens * 330, t, 0.5);
    // Combat: drums in a driving four-beat, low toms on one and three, a dry snare on two and four, ticks between.
    if (combat && (pulseT -= dt) <= 0) {
      pulseT = 0.24; const st = (beatN = (beatN + 1) % 8);
      if (st === 0 || st === 4) tn(t, 0.18, mus, { f: 66, f1: 38, peak: 0.55 }); else if (st === 2 || st === 6) { nz(t, 0.12, mus, { type: 'bandpass', f: 1800, q: 0.7, peak: 0.22 }); tn(t, 0.08, mus, { f: 190, f1: 150, peak: 0.12 }); }
      else nz(t, 0.025, mus, { type: 'highpass', f: 6000, peak: 0.05 });
      if (st === 7 && Math.random() < 0.4) tn(t, 0.12, mus, { f: 110, f1: 70, peak: 0.3 });
    }
    // Rising suspicion: a slow low pulse under the drone, quickening as someone grows surer of you.
    if (!combat && tens > 0.35 && (stealthT -= dt) <= 0) { stealthT = 1.6 - tens * 0.9; tn(t, 0.3, mus, { f: 55, f1: 50, peak: 0.12 + tens * 0.12, a: 0.03 }); }
    if ((s.lowHp || held('heart')) && (heartT -= dt) <= 0) { heartT = 0.85; tn(t, 0.1, sfx, { f: 58, f1: 40, peak: 0.6 }); tn(t + 0.22, 0.1, sfx, { f: 52, f1: 38, peak: 0.45 }); }
    if (menu) {
      if ((chordT -= dt) <= 0) { chordT = 9; pad(CHORDS[chordI++ % CHORDS.length]); }
      if ((pluckT -= dt) <= 0) { pluckT = rnd(2, 6.5); tn(t, 1.6, menuIn, { f: PLUCK[(Math.random() * PLUCK.length) | 0], peak: 0.06, a: 0.01 }); }
    } else { chordT = 0.5; }
  };
  // ---- explosives, the knife, and animals
  A.explosion = function (x, y, z, big) {
    if (!A.ok) return; const o = at(x, y, z, big ? 95 : 65, big ? 2.6 : 2.1), t = o.t;
    nz(t, 0.1, o.dest, { type: 'highpass', f: 900, peak: 1.1 }); nz(t, 0.9, o.dest, { type: 'lowpass', f: 1000, f1: 80, peak: 1.6, a: 0.004 }); tn(t, 0.7, o.dest, { f: 95, f1: 28, peak: 1.5 });
    nz(t + 0.12, big ? 2.8 : 1.9, o.dest, { brown: true, type: 'lowpass', f: 260, f1: 50, peak: 0.9, a: 0.1 }); nz(t + 0.3, 1.6, revIn, { brown: true, type: 'lowpass', f: 300, f1: 60, peak: 0.5, a: 0.2 });
  };
  A.mortar = function (x, y, z) { if (!A.ok) return; const o = at(x, y, z, 90, 1.5); tn(o.t, 0.25, o.dest, { f: 150, f1: 48, peak: 0.9 }); nz(o.t, 0.3, o.dest, { type: 'lowpass', f: 520, f1: 120, peak: 0.7 }); };
  A.whistle = function (x, y, z) { if (!A.ok) return; const o = at(x, y, z, 60, 1.2); tn(o.t, 1.4, o.dest, { f: 2300, f1: 650, peak: 0.22, a: 0.25 }); nz(o.t, 1.4, o.dest, { type: 'bandpass', f: 2500, f1: 700, q: 7, peak: 0.5, a: 0.25 }); };
  A.swish = function () { if (!A.ok) return; const t = ctx.currentTime; nz(t, 0.13, sfx, { type: 'bandpass', f: 3400, f1: 900, q: 1.2, peak: 0.4, a: 0.02 }); };
  A.stab = function () { if (!A.ok) return; const t = ctx.currentTime; nz(t, 0.09, sfx, { type: 'lowpass', f: 700, f1: 200, peak: 0.6 }); tn(t, 0.1, sfx, { f: 130, f1: 60, peak: 0.4 }); nz(t + 0.12, 0.35, sfx, { type: 'bandpass', f: 900, f1: 400, q: 0.8, peak: 0.12, a: 0.08 }); };
  A.toss = function () { if (!A.ok) return; const t = ctx.currentTime; tn(t, 0.03, sfx, { type: 'square', f: 2300, peak: 0.08 }); nz(t + 0.06, 0.16, sfx, { type: 'bandpass', f: 1500, f1: 600, q: 0.8, peak: 0.25, a: 0.04 }); };
  A.clink = function (x, y, z) { if (!A.ok) return; const o = at(x, y, z, 9, 0.8); tn(o.t, 0.05, o.dest, { type: 'triangle', f: 3100, f1: 2400, peak: 0.3 }); nz(o.t, 0.04, o.dest, { type: 'highpass', f: 3000, peak: 0.25 }); };
  A.hiss = function (x, y, z) { if (!A.ok) return; const o = at(x, y, z, 16, 1); nz(o.t, 0.06, o.dest, { type: 'highpass', f: 1500, peak: 0.6 }); nz(o.t + 0.05, 4, o.dest, { type: 'highpass', f: 3600, peak: 0.3, a: 0.2 }); };
  A.snort = function (x, y, z) { if (!A.ok) return; const o = at(x, y, z, 22, 1); nz(o.t, 0.22, o.dest, { type: 'bandpass', f: 520, f1: 300, q: 2.5, peak: 0.8, a: 0.03 }); tn(o.t, 0.2, o.dest, { type: 'sawtooth', f: 160, f1: 95, peak: 0.12, a: 0.03 }); };
  // ---- a car horn: two flat notes held together, the old kind. mine = your own (no distance); big = a truck's lower one
  A.horn = function (x, y, z, mine, big) {
    if (!A.ok) return; const o = mine ? { dest: sfx, t: ctx.currentTime, d: 0 } : at(x, y, z, 70, 1.5); if (o.d > 800) return;
    const t = o.t, L = mine ? 0.11 : 0.3, g = ctx.createGain(), bp = filt('bandpass', big ? 700 : 1000, 1.1);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(L, t + 0.02); g.gain.setValueAtTime(L, t + 0.36); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.44);
    bp.connect(g); g.connect(o.dest);
    for (const f of big ? [233, 294] : [392, 494]) { const os = ctx.createOscillator(); os.type = 'sawtooth'; os.frequency.value = f; os.connect(bp); os.start(t); os.stop(t + 0.46); vEnd.push(t + 0.46); }
  };
  // (0.24) two horns to buy: 2 = two notes one after the other, 3 = a short tune
  const HTUNE = { 2: [[0, 0.17, 466], [0.18, 0.2, 370]], 3: [[0, 0.13, 392], [0.15, 0.13, 392], [0.3, 0.13, 523], [0.45, 0.2, 659], [0.68, 0.13, 523], [0.83, 0.4, 659]] };
  A.hornTune = function (x, y, z, mine, k) {
    if (!A.ok) return; const o = mine ? { dest: sfx, t: ctx.currentTime, d: 0 } : at(x, y, z, 70, 1.5); if (o.d > 800) return; const bp = filt('bandpass', 1100, 1.1); bp.connect(o.dest);
    for (const [a, len, f] of HTUNE[k] || HTUNE[2]) { const t = o.t + a, L = mine ? 0.12 : 0.32, g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(L, t + 0.015); g.gain.setValueAtTime(L, t + len); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.05); g.connect(bp);
      for (const q of [f, f * 1.26]) { const os = ctx.createOscillator(); os.type = 'sawtooth'; os.frequency.value = q; os.connect(g); os.start(t); os.stop(t + len + 0.07); vEnd.push(t + len + 0.07); } }
  };
  // ---- the car radio: four made-up tunes, played as they go (bass, chords, a tune over the top, a little beat),
  // through a small tinny speaker with a hiss behind it. Only you hear your own radio.
  const TUNES = [
    { n: 'Slow Tide', bpm: 84, key: 196, prog: [0, 9, 5, 7], seed: 11, swing: 0.1 },
    { n: 'Northern Road', bpm: 112, key: 220, prog: [0, 7, 9, 5], seed: 23, swing: 0 },
    { n: 'Harbour Dance', bpm: 132, key: 247, prog: [0, 5, 7, 5], seed: 37, swing: 0.18 },
    { n: 'Rain on Tin', bpm: 96, key: 175, prog: [0, 3, 10, 5], seed: 51, swing: 0.06, minor: true }
  ];
  A.TUNES = TUNES.map(t => t.n);
  let rad = null, radIn = null;
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16], PMIN = [0, 3, 5, 7, 10, 12, 15, 17];
  function radioBus() {
    if (radIn) return radIn;
    radIn = amp(0.55); const hp = filt('highpass', 320, 0.7), lp = filt('lowpass', 3400, 0.9); radIn.connect(hp); hp.connect(lp); lp.connect(vox);
    return radIn;
  }
  A.carRadio = function (k) { if (!A.ok) return; if (k < 0 || k >= TUNES.length) { rad = null; return; } const T = TUNES[k], r = G.rng(T.seed); rad = { k, next: ctx.currentTime + 0.15, step: 0, mel: [0, 1].map(() => Array.from({ length: 16 }, (_, i) => (r() < (i % 2 ? 0.45 : 0.8) ? Math.floor(r() * 6) : -1))) }; radioBus(); };
  A.radioOn = () => (rad ? rad.k : -1);
  A.radioTick = function () {
    if (!rad || !A.ok) return; const T = TUNES[rad.k], spb = 60 / T.bpm / 2, bus = radioBus(), sc = T.minor ? PMIN : PENTA;
    while (rad.next < ctx.currentTime + 0.3) {
      const s = rad.step, bar = Math.floor(s / 8), root = T.key * Math.pow(2, T.prog[bar % 4] / 12), t = rad.next + (s % 2 ? T.swing * spb : 0), b = s % 8;
      if (b === 0 || b === 4) tn(t, spb * 1.6, bus, { type: 'triangle', f: root / 2, peak: 0.42, a: 0.01 });                         // bass
      if (b === 2 || b === 6) for (const q of T.minor ? [0, 3, 7] : [0, 4, 7]) tn(t, spb * 0.9, bus, { type: 'square', f: root * Math.pow(2, q / 12), peak: 0.035, a: 0.01 });   // chord
      const m = rad.mel[Math.floor(bar / 2) % 2][s % 16]; if (m >= 0 && bar % 8 !== 7) tn(t, spb * (m % 2 ? 0.8 : 1.4), bus, { type: 'triangle', f: T.key * 2 * Math.pow(2, sc[m] / 12), peak: 0.16, a: 0.008 });   // the tune
      if (b === 0 || b === 4) nz(t, 0.09, bus, { type: 'lowpass', f: 160, f1: 50, peak: 0.5 });                                     // drum
      if (s % 2) nz(t, 0.03, bus, { type: 'highpass', f: 6000, peak: 0.06 });                                                        // hat
      if (s % 16 === 0) nz(t, spb * 16, bus, { type: 'bandpass', f: 2500, q: 0.4, peak: 0.012, a: 0.2 });                               // the hiss
      rad.next += spb; rad.step++;
    }
  };
  // Silence the background and music (used while one sound is being measured or auditioned on its own).
  A.solo = function (on) { if (!A.ok) return; amb.gain.value = on ? 0 : vol.amb * AMB; mus.gain.value = on ? 0 : vol.music; };
})(window.G);
