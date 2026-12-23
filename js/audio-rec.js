'use strict';
// Greyline, Forgotten - recorded sounds (0.14). Real recordings, all CC0 (public domain) from freesound.org - SOUNDS.txt
// lists every one - packed into js/snd-*.js by tools/packsnd.py. They load in the background after the first click
// (as script tags, so a double-clicked index.html can load them too), and each takes over from the made-in-code sound
// in audio.js as soon as it is ready. If a recording fails to load, the made-in-code sound simply keeps playing.
//
// Guns: one recording per kind of gun, a little higher or lower every shot; far off, a recording of a distant shot is
// blended in (the place's echoes from audio.js still go on top). Engines: steady recorded loops raised in pitch with the
// revs, an idle and a revving recording crossfaded where there are both. Footsteps: single steps cut from walks on each
// kind of ground. Wind, rain, sea, birds and crickets: long loops whose loudness follows the place and the weather.
(function (G) {
  const A = G.Audio; if (!A) return;
  const B = {};                                    // key -> AudioBuffer ready to play
  const GR = {};                                   // (0.15) group -> its takes ('i_stone' -> ['i_stone.1', ...])
  const R = A.rec = { ready: false, has: k => !!(B[k] || GR[k]) };
  let K = null, ctx = null;
  const rnd = (a, b) => a + Math.random() * (b - a), c01 = v => (v < 0 ? 0 : v > 1 ? 1 : v), pick = a => a[(Math.random() * a.length) | 0];
  const sstep = (a, b, x) => { const t = c01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  // How each recording is prepared. st = where the sound starts in the file (its first hit), loop = a seamless loop
  // (xf = crossfade seconds), sr = kept at a lower sample rate to save memory, st2 = keep stereo, on = single hits to cut
  // from it (steps, far shots, gull calls), norm: 'hit' = as loud as the others in its first 0.15 s, 'rms' = steady level.
  const M = {
    g_pistol: { st: 0.135, norm: 'hit' }, g_pistol2: { st: 0.155, norm: 'hit' }, g_smg: { st: 0.035, norm: 'hit' }, g_rifle: { st: 0.085, norm: 'hit' },
    g_ak: { st: 0.015, norm: 'hit' }, g_battle: { st: 0.215, norm: 'hit' }, g_sniper: { st: 0.055, norm: 'hit' }, g_shotgun: { st: 0.065, norm: 'hit' },
    g_suppistol: { st: 0.015, norm: 'hit' }, g_suprifle: { st: 0.015, norm: 'hit' },
    f_rifle50: { st: 0.26, norm: 'hit' }, f_dist1: { st: 0.04, norm: 'hit' }, f_dist2: { st: 0.04, norm: 'hit' }, f_pistol: { st: 0.025, norm: 'hit' },
    f_burst: { on: [0.04, 0.2, 0.36, 0.53, 0.69, 0.85, 1.01, 1.18], norm: 'hit' },
    h_pistolload: {}, h_rifleload: {}, h_magout: { st: 0.07 }, h_dry: { st: 0.035 }, h_bolt: { st: 0.2 }, h_pump: { st: 0.06 }, h_casing: { st: 0.22 },
    v_car_start: {}, v_truck_start: { st: 0.35 }, v_bike_start: { st: 0.42 }, v_bike_stop: {}, v_door: { st: 0.14 }, v_crash: { st: 0.03 }, v_clank: {}, v_crashglass: {},
    v_horn: { st: 0.02 }, v_hornbig: { st: 0.1 },
    // engines and tires: evened out by how loud they sound, not by the deep rumble; hp = the rumble below it cut off,
    // drift = how much the note climbs in the recording, taken back out so the loop does not wobble
    v_mini: { loop: 1, xf: 0.4, sr: 24000, norm: 'ear' }, v_escort: { loop: 1, xf: 0.4, sr: 24000, norm: 'ear', hp: 90, drift: 1.073 }, v_jeep: { loop: 1, xf: 0.4, sr: 24000, norm: 'ear' },
    v_cj5i: { loop: 1, xf: 0.3, sr: 24000, norm: 'ear' }, v_cj5: { loop: 1, xf: 0.3, sr: 24000, norm: 'ear' }, v_caprice: { loop: 1, xf: 0.4, sr: 24000, norm: 'ear' }, v_duster: { loop: 1, xf: 0.4, sr: 24000, norm: 'ear' },
    v_dragi: { loop: 1, xf: 0.4, sr: 24000, norm: 'ear' }, v_drag: { loop: 1, xf: 0.3, sr: 24000, norm: 'ear' }, v_van: { loop: 1, xf: 0.4, sr: 24000, norm: 'ear' }, v_tractor: { loop: 1, xf: 0.4, sr: 24000, norm: 'ear', hp: 40 },
    v_truck: { loop: 1, xf: 0.4, sr: 24000, norm: 'ear' }, v_bike_idle: { loop: 1, xf: 0.4, sr: 24000, norm: 'ear' }, v_bike_rev: { loop: 1, xf: 0.4, sr: 24000, norm: 'ear' }, v_quad: { loop: 1, xf: 0.4, sr: 24000, norm: 'ear' },
    v_outidle: { loop: 1, xf: 0.5, sr: 24000, norm: 'ear' }, v_outrun: { loop: 1, xf: 0.6, sr: 24000, norm: 'ear' }, v_diesel: { loop: 1, xf: 0.5, sr: 24000, norm: 'ear' }, v_jetski: { loop: 1, xf: 0.3, sr: 24000, norm: 'ear' },
    v_gravel: { loop: 1, xf: 0.5, sr: 24000, norm: 'ear', hp: 120 }, v_screech: { loop: 1, xf: 0.3, norm: 'ear', hp: 600 }, v_scrape: { loop: 1, xf: 0.25, norm: 'ear', hp: 450 },
    v_bump: { hp: 70 }, v_rattle: { hp: 500 },
    s_grass: { on: [0.13, 0.83, 1.52, 2.3, 3.08, 3.83] }, s_gravel: { on: [0.23, 1.05, 2.16, 3.35, 4.27, 6.37, 7.39, 8.42, 9.43] },
    s_dirt: { on: [0.21, 0.74, 1.26, 2.37, 3.42, 4.11, 4.74, 5.36, 5.98, 6.61, 7.19, 7.8] }, s_wood: { on: [0.04, 0.47, 0.97, 1.5, 2.67, 3.09, 3.6, 4.13, 5.52, 5.98, 6.35, 6.87, 8.46, 8.9] },
    s_stone: { on: [0.12, 0.72, 1.28, 1.83, 2.42, 3.04] }, s_sand: { on: [0.12, 0.45, 0.83, 1.18, 1.51, 1.87, 2.21, 2.54, 3.0, 3.33, 3.72, 4.05, 4.38, 4.7, 5.09] },
    s_water: { on: [1.38, 3.0, 5.97, 6.49] }, s_mud: { on: [0.33, 3.81, 4.73, 5.6, 6.98, 8.2] },
    a_rain: { loop: 1, xf: 1.2, sr: 24000, st2: 1, norm: 'rms' }, a_rainheavy: { loop: 1, xf: 1.2, sr: 24000, st2: 1, norm: 'rms' }, a_wind: { loop: 1, xf: 2, sr: 24000, st2: 1, norm: 'rms' },
    a_windtrees: { loop: 1, xf: 2, sr: 24000, st2: 1, norm: 'rms' }, a_shore: { loop: 1, xf: 1.5, sr: 24000, st2: 1, norm: 'rms' }, a_rocks: { loop: 1, xf: 1.5, sr: 24000, norm: 'rms' },
    a_birds: { loop: 1, xf: 1.5, sr: 24000, st2: 1, norm: 'rms' }, a_crickets: { loop: 1, xf: 1.2, sr: 24000, st2: 1, norm: 'rms' },
    a_gulls: { on: [0.27, 1.89, 3.53, 5.43], st2: 1 }, a_thunder: { st2: 1 }, a_thunder2: { st2: 1 }, a_underwater: { loop: 1, xf: 1, sr: 24000, norm: 'rms' },
    b_dooropen: {}, b_doorslam: { st: 0.05 }, b_swim: { st2: 1 }, b_splash: { st2: 1 }, b_hurt1: { st: 0.1 }, b_hurt2: { st: 0.1 }, b_hurt3: { st: 0.15 }, b_grunt: { st: 0.02 },
    b_breath: { loop: 1, xf: 0.3, norm: 'rms' }, b_fall: { st: 0.18 }
  };

  // ---- loading: the packs one after another, each sound decoded and prepared, then its text dropped to free memory
  A.recInit = function () {
    if (K) return; K = A._k; ctx = K.ctx;
    const packs = ['guns', 'world', 'hits', 'voice', 'tools', 'veh', 'amb'];
    const next = () => {
      const p = packs.shift(); if (!p) return;
      const s = document.createElement('script'); s.src = 'js/snd-' + p + '.js';
      s.onload = () => decodeAll().then(next); s.onerror = next;          // a pack that will not load leaves its sounds made in code
      document.head.appendChild(s);
    };
    setTimeout(next, 300);
  };
  async function decodeAll() {
    const D = G.SND_DATA || {};
    for (const k of Object.keys(D)) {
      const b64 = D[k]; delete D[k];
      try {
        const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        const buf = await ctx.decodeAudioData(u.buffer);
        const dot = k.indexOf('.');
        B[k] = await prep(k, buf, M[k] || (dot > 0 ? M[k.slice(0, dot)] || { trim: 1 } : {}));
        if (dot > 0) (GR[k.slice(0, dot)] = GR[k.slice(0, dot)] || []).push(k);
      } catch (e) { /* this one stays made in code */ }
    }
    if (B.g_rifle) R.ready = true;
  }
  async function prep(k, buf, m) {
    const ch = m.st2 && buf.numberOfChannels > 1 ? 2 : 1, rate = m.sr || buf.sampleRate; let st = m.st || 0;
    if (m.trim) {                                  // (a take: start it just before it gets loud)
      const d = buf.getChannelData(0); let pk = 0, i = 0; for (let j = 0; j < d.length; j++) { const v = Math.abs(d[j]); if (v > pk) pk = v; }
      while (i < d.length && Math.abs(d[i]) < pk * 0.12) i++; st = Math.max(0, i / buf.sampleRate - 0.004);
    }
    // cut off the silence before the first hit, fold to mono, and lower the sample rate where the top end is not needed
    const from = Math.floor(st * buf.sampleRate), n = buf.length - from;
    let out = ctx.createBuffer(ch, n, buf.sampleRate);
    for (let c = 0; c < ch; c++) {
      const o = out.getChannelData(c);
      if (ch === 2) o.set(buf.getChannelData(c).subarray(from));
      else { const nc = buf.numberOfChannels; for (let j = 0; j < nc; j++) { const d = buf.getChannelData(j); for (let i = 0; i < n; i++) o[i] += d[from + i] / nc; } }
    }
    if ((rate !== buf.sampleRate || m.hp) && window.OfflineAudioContext) {
      const oc = new OfflineAudioContext(ch, Math.ceil(n * rate / buf.sampleRate), rate), s = oc.createBufferSource(); s.buffer = out; let to = s;
      if (m.drift) { s.playbackRate.setValueAtTime(1, 0); s.playbackRate.linearRampToValueAtTime(1 / m.drift, n / buf.sampleRate); }
      if (m.hp) { for (let i = 0; i < 2; i++) { const f = oc.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = m.hp; to.connect(f); to = f; } if (!m.loop) { const g = oc.createGain(); g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(1, 0.02); g.gain.setValueAtTime(1, n / buf.sampleRate - 0.12); g.gain.linearRampToValueAtTime(0, n / buf.sampleRate); to.connect(g); to = g; } }
      to.connect(oc.destination); s.start();
      out = await oc.startRendering();
    }
    if (m.loop) out = loopify(out, m.xf || 0.5);
    // loudness: steady sounds to one level; hits so their first instant matches; everything else to full peak
    let pk = 0, ss = 0, cnt = 0; const hitN = Math.floor(0.15 * out.sampleRate);
    for (let c = 0; c < ch; c++) { const d = out.getChannelData(c); for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > pk) pk = v; if (m.norm !== 'hit' || i < hitN) { ss += d[i] * d[i]; cnt++; } } }
    const rms = Math.sqrt(ss / Math.max(1, cnt)) || 1e-4;
    let g = m.norm === 'rms' ? 0.2 / rms : m.norm === 'hit' ? Math.min(1.6 / pk, 0.32 / rms) : 0.95 / (pk || 1);
    if (m.norm === 'ear') {                        // what is left above 150 Hz sets the level, held back if the deep part would swamp it
      const d = out.getChannelData(0), al = 1 / (1 + 2 * Math.PI * 150 / out.sampleRate); let x1 = 0, y1 = 0, y2 = 0, z = 0;
      for (let i = 0; i < d.length; i++) { const y = al * (y1 + d[i] - x1), w = al * (y2 + y - y1); x1 = d[i]; y1 = y; y2 = w; z += w * w; }
      g = Math.min(0.2 / (Math.sqrt(z / d.length) || 1e-4), 0.45 / rms);
    }
    g = Math.min(g, 60);
    for (let c = 0; c < ch; c++) { const d = out.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= g; }
    out.on = m.on;
    return out;
  }
  // a loop with no click where it joins: the last stretch is faded into the first (equal power)
  function loopify(buf, xf) {
    const X = Math.min(Math.floor(xf * buf.sampleRate), Math.floor(buf.length / 3)), Mn = buf.length - X, out = ctx.createBuffer(buf.numberOfChannels, Mn, buf.sampleRate);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const a = buf.getChannelData(c), o = out.getChannelData(c);
      for (let i = 0; i < Mn; i++) o[i] = a[i];
      for (let i = 0; i < X; i++) { const w = i / X; o[i] = a[i] * Math.sqrt(w) + a[Mn + i] * Math.sqrt(1 - w); }
    }
    return out;
  }

  // ---- playing one sound. o: g gain, rate, off (start in the buffer), dur (cut short, faded), pan
  function play(key, dest, t, o) {
    const b = B[key]; if (!b) return false;
    const s = ctx.createBufferSource(), g = ctx.createGain(), rate = o.rate || 1, off = Math.max(0, Math.min(b.duration - 0.05, o.off || 0));
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = o.g === undefined ? 1 : o.g;
    const len = o.dur ? Math.min(o.dur, b.duration - off) : b.duration - off;
    if (o.dur) { const fd = Math.min(0.08, len * 0.3); g.gain.setValueAtTime(g.gain.value, t + len / rate - fd); g.gain.linearRampToValueAtTime(0.0001, t + len / rate); }
    s.connect(g);
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); p.connect(dest); } else g.connect(dest);
    s.start(t, off, len + 0.02); K.vEnd.push(t + len / rate);
    return true;
  }
  // a single hit cut from a recording of several (a footstep, one far shot, a gull's call)
  function slice(key, dest, t, o) { const b = B[key]; if (!b || !b.on) return false; const at = pick(b.on); return play(key, dest, t, Object.assign({}, o, { off: Math.max(0, at - 0.03) })); }
  const here = () => ({ dest: K.sfx, t: ctx.currentTime, d: 0 });
  const place = (pos, ref, lv) => (pos ? K.at(pos[0], pos[1], pos[2], ref, lv) : here());
  // (0.15) any one recording, at a place (or in your ears when pos is null): o = { dur, rate, off, ref (m), max (m) }.
  // A recording with several takes plays one of them. false = not loaded (the caller keeps its made-in-code sound).
  R.play = function (key, pos, g, o) {
    o = o || {}; if (!A.ok) return false; if (!B[key]) { if (!GR[key]) return false; key = pick(GR[key]); }
    const P = place(pos, o.ref || 14, 1); if (P.d > (o.max || 260)) return true;
    const op = Object.assign({ g: g === undefined ? 0.8 : g, rate: o.rate || rnd(0.95, 1.05) }, o.dur ? { dur: o.dur } : {}, o.off ? { off: o.off } : {});
    return B[key].on ? slice(key, P.dest, P.t, op) : play(key, P.dest, P.t, op);
  };

  // ---- guns
  let lastCls = 'rifle';
  function closeKey(P) {
    switch (P.cls) {
      case 'pistol': return P.en < 6 ? ['g_pistol2', 1, 0.95] : ['g_pistol', 1, 1];
      case 'smg': return ['g_smg', 1, 0.95];
      case 'shotgun': return ['g_shotgun', 1, 1.1];
      case 'sniper': return P.bolt ? ['g_sniper', 1, 1.15] : ['g_battle', 1, 1.1];
      case 'lmg': return P.en > 33 ? ['g_rifle', 0.84, 1.1] : ['g_ak', 0.95, 1.05];
      default: return P.mv < 760 ? ['g_ak', 1, 1] : P.en > 42 ? ['g_battle', 1, 1.05] : ['g_rifle', 1, 1];
    }
  }
  // far = 0 close by, 1 at 600 m or more. Close up the gun's own recording; from about 100 m a recording of a distant
  // shot creeps in, and past 500 m it is all you hear.
  R.shot = function (dest, t, P, sup, far, mine) {
    if (!R.ready) return false;
    const d = far * 600, v = rnd(0.95, 1.05), L = (0.62 + Math.min(0.38, P.en / 120)) * (mine ? 0.8 : 1);
    if (mine) lastCls = P.cls;
    if (sup) {
      const small = P.cls === 'pistol' || P.cls === 'smg';
      return play(small ? 'g_suppistol' : 'g_suprifle', dest, t, { g: L * (small ? 0.62 : 0.55), rate: v * (small ? 1 : 0.92), dur: small ? 0.6 : 0.16 });
    }
    const [key, r, g] = closeKey(P), wc = c01(1 - (d - 100) / 420), wf = c01((d - 60) / 260);
    if (wc > 0.02 && !play(key, dest, t, { g: L * g * wc, rate: v * r })) return false;
    if (wf > 0.02) {
      if (P.cls === 'pistol' || P.cls === 'smg') play('f_pistol', dest, t, { g: L * 0.9 * wf, rate: v });
      else if (Math.random() < 0.3) slice('f_burst', dest, t, { g: L * 1.1 * wf, rate: v * r, dur: 0.6 });
      else play(pick(['f_dist1', 'f_dist2', 'f_rifle50']), dest, t, { g: L * 0.85 * wf, rate: v * r });
    }
    return true;
  };
  // a spent case on hard ground (soft ground: the made-in-code soft tap)
  R.brass = function (t, shell, surf) {
    if (!B.h_casing || !(surf === 'road' || surf === 'rock' || surf === 'concrete' || surf === 'metal' || surf === 'wood' || surf === 'gravel')) return false;
    return play('h_casing', K.sfx, t, { g: (shell ? 0.16 : 0.12) * (surf === 'gravel' ? 0.5 : 1), rate: shell ? 0.7 : rnd(0.95, 1.15) });
  };
  const oldWeapon = A.weapon;
  A.weapon = function (ev) {
    if (!A.ok || !R.ready) return oldWeapon.call(A, ev);
    const t = ctx.currentTime, S = K.sfx;
    switch (ev.t) {
      case 'dry': if (play('h_dry', S, t, { g: 0.5 })) return; break;
      case 'bolt': if (play('h_bolt', S, t + 0.15, { g: 0.55 })) return; break;
      case 'pump': if (play('h_pump', S, t + 0.12, { g: 0.6 })) return; break;
      case 'shell': if (GR.r_shell && play(pick(GR.r_shell), S, t, { g: 0.5, rate: rnd(0.95, 1.08) })) return; break;
      case 'reload': {
        const d = ev.dur || 2, P = ev.def && A.prof ? A.prof(ev.def) : { cls: lastCls }, fam = P.cls === 'pistol' ? 'r_pistol' : P.cls === 'lmg' ? 'r_mg' : 'r_rifle';
        if (GR[fam + '_out'] && GR[fam + '_in']) {
          play(pick(GR[fam + '_out']), S, t + d * 0.08, { g: 0.34 }); play(pick(GR[fam + '_in']), S, t + d * 0.46, { g: 0.38 });
          const rk = P.cls === 'sniper' && P.bolt ? GR.r_bolt : GR[fam + '_rack']; if (rk) play(pick(rk), S, t + d * (P.cls === 'lmg' ? 0.84 : 0.78), { g: 0.36 });
          return;
        }
        if (lastCls === 'pistol') { if (play('h_magout', S, t + d * 0.1, { g: 0.45 }) && play('h_pistolload', S, t + d * 0.45, { g: 0.5, off: 0.25 })) return; }
        else if (play('h_magout', S, t + d * 0.12, { g: 0.5, rate: 0.95 }) && play('h_rifleload', S, t + d * 0.55, { g: 0.55, off: 0.72 })) return;
        break;
      }
    }
    oldWeapon.call(A, ev);
  };

  // ---- engines: returns a function the engine loop in audio.js calls with the revs every frame
  // [idle recording, revving recording, pitch, how much higher the revving one's note is than the idle one's, how much a
  // harsh one is turned down at high revs]. The two follow one note, so they stay in tune while one fades into the other:
  // the fourth number is measured from the overtones of the two recordings, and if it is wrong the note drops halfway up the revs. src = what to stop when the loop ends.
  const EN = {
    eng_car: ['v_mini', 'v_escort', 1, 1.53], eng_buggy: ['v_mini', 'v_bike_rev', 1.1, 1.66], eng_scout: ['v_cj5i', 'v_cj5', 1.05, 1.36], eng_wagon: ['v_jeep', 'v_cj5', 0.95, 1.46],
    eng_pickup: ['v_caprice', 'v_duster', 1, 1.85], eng_muscle: ['v_dragi', 'v_drag', 0.95, 1.57, 0.2], eng_mudder: ['v_duster', 'v_drag', 0.78, 1.73, 0.15],
    eng_camper: ['v_van', null, 0.9], eng_duck: ['v_truck', 'v_van', 0.92, 1.42], eng_tractor: ['v_tractor', null, 0.85],
    eng_truck: ['v_truck', null, 1], eng_armour: ['v_truck', null, 0.95], eng_apc: ['v_truck', null, 0.9],
    eng_bike: ['v_bike_idle', 'v_bike_rev', 1, 1.08, 0.25], eng_quad: ['v_quad', null, 1],
    eng_rib: ['v_outidle', 'v_outrun', 1, 2.87], eng_skiff: ['v_diesel', null, 1], eng_boat: ['v_diesel', null, 1], eng_speedboat: ['v_outrun', null, 1.12], eng_jetski: ['v_jetski', null, 1]
  };
  // a gentle overdrive: most of an engine is below what small speakers can play, and this gives it overtones they can
  const WARM = new Float32Array(1024); for (let i = 0; i < 1024; i++) WARM[i] = Math.tanh((i / 511.5 - 1) * 2.6);
  const strand = (key, to, src) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = B[key]; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(to); s.start(0, Math.random() * B[key].duration); src.push(s); return { s, g }; };
  R.engine = function (type, out, src) {
    const e = EN[type]; if (!e || !B[e[0]] || (e[1] && !B[e[1]])) return null;
    const pre = ctx.createGain(), ws = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), post = ctx.createGain(); ws.curve = WARM; lp.type = 'lowpass'; lp.Q.value = 0.4; pre.gain.value = post.gain.value = 0;
    pre.connect(ws); ws.connect(lp); lp.connect(post); post.connect(out);
    const a = strand(e[0], pre, src), b = e[1] ? strand(e[1], pre, src) : null, r = e[2], q = e[3], less = 0.35 + (e[4] || 0);
    // (how far the note climbs: never so far that the revving recording plays at more than 1.7 times its own speed)
    const span = b ? Math.min(1.95, 1.7 * q - 0.92) : 1, base = b ? 0.92 : 0.85, x0 = Math.max(1.1, 0.62 * q), x1 = Math.max(1.5, 0.9 * q);
    return function (r01, ld, dop) {
      const t = ctx.currentTime, up = base + r01 * span, note = r * dop * up, x = b ? sstep(x0, x1, up) : 0;
      a.s.playbackRate.setTargetAtTime(note, t, 0.05); a.g.gain.setTargetAtTime(Math.sqrt(1 - x), t, 0.06);
      if (b) { b.s.playbackRate.setTargetAtTime(note / q, t, 0.05); b.g.gain.setTargetAtTime(Math.sqrt(x), t, 0.06); }
      // foot down: harder and brighter; off the gas it falls back. High revs are turned down a little: they carry by themselves, and shots must still cut through
      pre.gain.setTargetAtTime(0.7 + 0.7 * ld + 0.4 * r01, t, 0.06); lp.frequency.setTargetAtTime(1300 + r01 * 2600 + ld * 3200, t, 0.06); post.gain.setTargetAtTime(0.85 + 0.1 * ld - less * r01, t, 0.06);
    };
  };
  // Tires letting go: one steady sound that swells and fades. k = { k: how much 0..1, loose: 0 a hard road .. 1 dirt }
  R.slide = function (out, src) {
    if (!B.v_screech || !B.v_scrape || !B.v_gravel) return null;
    const road = strand('v_screech', out, src), grit = strand('v_scrape', out, src), dirt = strand('v_gravel', out, src);
    return k => {
      const t = ctx.currentTime, q = c01(k.k), l = c01(k.loose);
      road.g.gain.setTargetAtTime(q * (1 - l) * 0.8, t, 0.07); road.s.playbackRate.setTargetAtTime(0.9 + q * 0.16, t, 0.15);
      grit.g.gain.setTargetAtTime(q * l * 0.45, t, 0.07); grit.s.playbackRate.setTargetAtTime(0.85 + q * 0.2, t, 0.15); dirt.g.gain.setTargetAtTime(q * l * 0.9, t, 0.07); dirt.s.playbackRate.setTargetAtTime(1 + q * 0.3, t, 0.15);
    };
  };
  // A jolt over rough ground, and the loose parts of a battered car. pos null = the one you are in.
  A.bump = (pos, k) => R.play('v_bump', pos, (pos ? 0.8 : 0.5) * k, { ref: 8, max: 70, rate: rnd(0.8, 1.05) });
  A.rattle = (pos, k) => R.play('v_rattle', pos, (pos ? 0.7 : 0.4) * k, { ref: 6, max: 50, rate: rnd(0.85, 1.3) });
  const oldStarter = A.starter, oldOff = A.engineOff;
  const START = { muscle: 'v_car_start', mudder: 'v_car_start', camper: 'v_truck_start', duck: 'v_truck_start', wagon: 'v_car_start', car: 'v_car_start', scout: 'v_car_start', pickup: 'v_car_start', buggy: 'v_car_start', truck: 'v_truck_start', armour: 'v_truck_start', apc: 'v_truck_start', tractor: 'v_truck_start', bike: 'v_bike_start', quad: 'v_bike_start' };
  A.starter = function (id, pos) {
    const k = START[id]; if (!A.ok || !k || !B[k]) return oldStarter.call(A, id, pos);
    const o = place(pos, 14, 1); if (o.d > 300) return; play(k, o.dest, o.t, { g: pos ? 0.9 : 0.5, rate: id === 'quad' ? 1.1 : id === 'tractor' ? 0.85 : 1, dur: 1.2 });
  };
  A.engineOff = function (id, pos) {
    if (!A.ok || !(id === 'bike' || id === 'quad') || !B.v_bike_stop) return oldOff.call(A, id, pos);
    const o = place(pos, 14, 1); if (o.d > 200) return; play('v_bike_stop', o.dest, o.t, { g: pos ? 0.8 : 0.45, rate: id === 'quad' ? 1.1 : 1 });
  };
  const oldHorn = A.horn, oldSlam = A.slam;
  A.horn = function (x, y, z, mine, big) {
    const k = big ? 'v_hornbig' : 'v_horn'; if (!A.ok || !B[k]) return oldHorn.call(A, x, y, z, mine, big);
    const o = mine ? here() : K.at(x, y, z, 70, 1.5); if (o.d > 800) return; play(k, o.dest, o.t, { g: mine ? 0.35 : 0.9 });
  };
  A.slam = function (pos) { if (!A.ok || !B.v_door) return oldSlam.call(A, pos); const o = place(pos, 10, 0.8); if (o.d > 100) return; play('v_door', o.dest, o.t, { g: pos ? 0.8 : 0.5, rate: rnd(0.95, 1.05) }); };
  // a vehicle hitting something hard; big = a proper crash, not a knock
  A.crash = function (x, y, z, big) {
    if (!A.ok) return;
    const k = big ? (Math.random() < 0.35 ? 'v_crashglass' : 'v_crash') : 'v_clank';
    if (!B[k]) return A.thud(x, y, z, big ? 1 : 0.5);
    const o = K.at(x, y, z, big ? 30 : 14, big ? 1.4 : 0.8); if (o.d > 400) return; play(k, o.dest, o.t, { g: big ? 0.9 : 0.6, rate: rnd(0.92, 1.08) });
  };

  // ---- footsteps, swimming, the body
  const STEPK = { grass: 's_grass', gravel: 's_gravel', road: 's_gravel', sand: 's_sand', wood: 's_wood', rock: 's_stone', concrete: 's_stone', metal: 's_stone', stone: 's_stone', water: 's_water', mud: 's_mud', snow: 's_mud', dirt: 's_dirt' };
  const oldStep = A.step;
  A.step = function (surf, level, pos) {
    const k = STEPK[surf] || 's_dirt'; if (!A.ok || !B[k]) return oldStep.call(A, surf, level, pos);
    let o;
    if (pos) { if (K.load() > A.budget * 0.8) return; o = K.at(pos[0], pos[1], pos[2], 6, level * 2.2); if (o.d > 50) return; }
    else o = here();
    slice(k, o.dest, o.t, { g: pos ? 0.9 : 0.25 + 0.4 * level, rate: rnd(0.92, 1.08), dur: k === 's_water' ? 0.55 : 0.4 });
  };
  A.swim = function () { if (!A.ok || !B.b_swim) return A.step('water', 0.8); const b = B.b_swim; play('b_swim', K.sfx, ctx.currentTime, { g: 0.45, off: rnd(0, b.duration - 1.2), dur: 1.0, rate: rnd(0.95, 1.05) }); };
  A.splash = function (pos, big) { if (!A.ok || !B.b_splash) return; const o = place(pos, 12, 1); if (o.d > 150) return; play('b_splash', o.dest, o.t, { g: big ? 0.8 : 0.45, rate: big ? 0.85 : 1.1 }); };
  const oldHurt = A.hurt, oldLand = A.land, oldDoor = A.door, oldThunder = A.thunder;
  A.hurt = function () { oldHurt.call(A); if (A.ok && B.b_hurt1 && Math.random() < 0.8) play(pick(['b_hurt1', 'b_hurt2', 'b_hurt3', 'b_grunt']), K.sfx, ctx.currentTime + 0.02, { g: 0.55, rate: rnd(0.94, 1.04) }); };
  A.land = function (v) { oldLand.call(A, v); if (A.ok && v > 7 && B.b_fall) play('b_fall', K.sfx, ctx.currentTime, { g: Math.min(0.8, 0.2 + v * 0.03) }); };
  A.door = function (x, y, z) {
    if (!A.ok || !B.b_dooropen) return oldDoor.call(A, x, y, z);
    const o = K.at(x, y, z, 8, 1); if (o.d > 120) return;
    if (Math.random() < 0.3 && B.b_doorslam) play('b_doorslam', o.dest, o.t, { g: 0.55, rate: rnd(0.95, 1.05) }); else play('b_dooropen', o.dest, o.t, { g: 0.6, rate: rnd(0.9, 1.1) });
  };
  A.thunder = function (d) {
    const k = d < 900 ? 'a_thunder2' : 'a_thunder'; if (!A.ok || !B[k]) return oldThunder.call(A, d);
    const t = ctx.currentTime + Math.min(9, d / 343), lp = K.filt('lowpass', Math.max(500, 9000 / (1 + d / 500))), g = K.amp(1); lp.connect(g); g.connect(K.sfx);
    play(k, lp, t, { g: c01(1.3 - d / 2600) * 0.9, rate: rnd(0.85, 1) });
  };
  // out of breath after a long run: k 0..1
  let breath = null;
  A.breath = function (k) {
    if (!A.ok || !B.b_breath) return;
    if (!breath) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = B.b_breath; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(K.sfx); s.start(); breath = g; }
    breath.gain.setTargetAtTime(c01(k) * 0.22, ctx.currentTime, 0.4);
  };

  // ---- wind, rain, sea, birds, crickets: long loops into the background bus. Returns how far down the made-in-code
  // layers go under them.
  const lay = {}; let gustT = 0;
  function bedOf(key, lpF) {
    if (lay[key] !== undefined) return lay[key];
    if (!B[key]) return null;
    const s = ctx.createBufferSource(), f = K.filt('lowpass', lpF || 16000, 0.5), g = K.amp(0); s.buffer = B[key]; s.loop = true; s.connect(f); f.connect(g); g.connect(K.amb); s.start(0, Math.random() * B[key].duration);
    return (lay[key] = { g, f });
  }
  R.amb = function (s, lv, dt) {
    if (!B.a_wind && !B.a_rain && !B.a_birds) return null;
    const t = ctx.currentTime, set = (key, v, f) => { const b = bedOf(key); if (!b) return false; b.g.gain.setTargetAtTime(v, t, 0.8); if (f) b.f.frequency.setTargetAtTime(f, t, 0.5); return true; };
    const wind = lv('wind'), rain = lv('rain'), roof = s.shelter || 0, surf = lv('surf'), forest = s.forest || 0;
    gustT += dt;
    const K2 = {};
    if (set('a_wind', Math.min(0.55, 0.04 + wind * 0.22) * (1 - forest * 0.5), 2500 + wind * 3000)) K2.wind = 0.3;
    set('a_windtrees', Math.min(0.5, forest * (0.1 + wind * 0.25)));
    if (set('a_rain', rain * 0.6 * (1 - roof * 0.4), roof > 0.5 ? 1800 : 14000)) K2.rain = 0.15;
    set('a_rainheavy', c01((rain - 0.45) / 0.55) * 0.7 * (1 - roof * 0.4), roof > 0.5 ? 1500 : 14000);
    if (set('a_shore', surf * 0.5)) K2.surf = 0.3;
    set('a_rocks', surf * surf * 0.3);
    if (set('a_birds', Math.min(0.6, lv('birds') * 0.5))) K2.birds = 0.34;
    if (set('a_crickets', Math.min(0.6, lv('crickets') * 0.55))) K2.crickets = 0.2;
    return K2;
  };
  // ---- (0.15) bullets hitting things, going past and glancing off; reloads (above); voices
  const oldImpact = A.impact, oldRic = A.ricochet, oldPass = A.passBy, oldShout = A.shout;
  const IMP = { 2: 'i_wood', 3: 'i_metal', 7: 'i_dirt', 9: 'i_car' };          // what a box is made of (sites.js) -> its hit
  const busy = k => K.load && K.load() > A.budget * k;
  A.impact = function (kind, x, y, z, m) {
    if (!A.ok || !GR.i_stone) return oldImpact.call(A, kind, x, y, z);
    if (busy(1.3)) return;
    const key = kind === 1 ? 'i_water' : kind === 3 ? 'i_body' : kind === 0 ? 'i_dirt' : IMP[m] || 'i_stone';
    if (!R.play(key, [x, y, z], kind === 3 ? 0.7 : kind === 1 ? 0.45 : 0.55, { ref: kind === 3 ? 10 : 14, max: 220, rate: rnd(0.9, 1.1) })) oldImpact.call(A, kind, x, y, z);
  };
  A.ricochet = function (x, y, z) {
    if (!A.ok || !GR.n_ric) return oldRic.call(A, x, y, z);
    if (!busy(1.3)) R.play('n_ric', [x, y, z], 0.45, { ref: 16, max: 140, rate: rnd(0.85, 1.15) });
  };
  // a fast round passing close cracks (a recording, louder for a bigger round); a slow one still hums past (made in code)
  A.passBy = function (v, dmg, side) {
    if (!A.ok || !GR.n_crack || v <= 360) return oldPass.call(A, v, dmg, side);
    play(pick(GR.n_crack), K.sfx, ctx.currentTime, { g: Math.min(0.9, 0.35 + (dmg || 30) / 90), rate: rnd(0.92, 1.1), pan: Math.max(-0.8, Math.min(0.8, (side || 0) * 0.8)) });
  };
  // a man's voice: each one a little higher or lower (v), the same every time he shouts
  const vv = () => (A.voiceVol === undefined ? 1 : A.voiceVol);
  A.shout = function (kind, x, y, z, v) {
    const key = kind === 'die' ? 'v_die' : kind === 'grunt' ? 'v_hurt' : kind === 'shout' ? (GR.v_yell && Math.random() < 0.15 ? 'v_yell' : 'v_shout') : null;
    if (!A.ok || !key || !GR[key]) return oldShout.call(A, kind, x, y, z);
    if (busy(1.4)) return;
    R.play(key, [x, y, z], (kind === 'die' ? 1.3 : 0.8) * vv(), { ref: 42, max: 650, rate: (v || 1) * rnd(0.98, 1.02) });
  };
  // some things they call out have a recording; the rest stay muttered under the words shown
  A.callout = function (text, x, y, z, v) {
    if (!A.ok) return false; text = String(text || '');
    const key = /^Fire in the hole/.test(text) ? 'v_nade' : /^Reload!$/.test(text) ? 'v_reload' : /^Hey!/.test(text) ? 'v_shout.1' : null;
    if (!key || !(B[key] || GR[key])) return false;
    R.play(key, [x, y, z], 1.25 * vv(), { ref: 34, max: 300, rate: v || 1 });
    return true;
  };
  R.gull = function (lvl) {
    if (!B.a_gulls) return false;
    const far = Math.random(), lp = K.filt('lowpass', 9000 - far * 5000), g = K.amp(0.45 * Math.min(1, lvl) * (1 - far * 0.6)); lp.connect(g); g.connect(K.amb);
    return slice('a_gulls', lp, ctx.currentTime, { dur: 1.6, rate: rnd(0.9, 1.1), pan: rnd(-0.8, 0.8) });
  };
})(window.G);
