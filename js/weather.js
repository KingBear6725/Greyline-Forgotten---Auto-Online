'use strict';
// Greyline - weather: fronts that build, peak and pass. What a front brings depends on where you stand:
// rain in green country, blowing sand in the desert and badlands, snow in the mountains. Fog comes mostly at dawn.
(function (G) {
  const { clamp, sm, lerp } = G;
  const WET = { forest: 1, jungle: 1, plains: 1, savannah: 0.7, coast: 1, swamp: 1, terraces: 1 }, DRY = { desert: 1, badlands: 1, savannah: 0.3 };
  const DAMP = { jungle: 1, swamp: 1.3, terraces: 0.8, tundra: 0.5, coast: 1, forest: 0.7, plains: 0.6, snow: 0.5, savannah: 0.3, desert: 0.2, badlands: 0.2 };
  const WORDS = { rain: ['Drizzle', 'Rain', 'Heavy rain'], sand: ['Blowing dust', 'Sandstorm', 'Severe sandstorm'], snow: ['Light snow', 'Snow', 'Blizzard'], fog: ['Mist', 'Fog', 'Thick fog'] };
  const FRONT_SPEED = 2250;        // metres a front travels in one game hour (about 25 m/s as you watch it)
  // The wind everything else reads: a direction (x, z) and a speed in m/s.
  G.wind = { x: 1, z: 0, s: 2 };
  const pulse = (t, f) => { const u = t - f.t0; if (u <= 0 || u >= f.build + f.peak + f.fade) return 0; return (u < f.build ? sm(0, f.build, u) : u < f.build + f.peak ? 1 : 1 - sm(0, f.fade, u - f.build - f.peak)) * f.I; };

  G.Weather = class {
    constructor(world) {
      this.w = world; const r = G.rng(world.seed ^ 0x57EA7E12);
      // The schedule for four days, in game hours counted from midnight of the first day.
      // Fronts last an hour or two with two to five clear hours between them, so most of the time is clear.
      this.fronts = []; this.fogs = [];
      for (let t = r() * 3; t < 96;) { const f = { t0: t, build: 0.4 + r() * 0.4, peak: 0.5 + r() * 1.1, fade: 0.4 + r() * 0.5, I: 0.45 + r() * 0.55 }; this.fronts.push(f); t += f.build + f.peak + f.fade + 2 + r() * 3.5; }
      for (let d = 0; d < 4; d++) if (r() < 0.55) this.fogs.push({ t0: d * 24 + 4.2 + r() * 1.8, build: 0.5, peak: 1 + r(), fade: 0.7, I: 0.5 + r() * 0.5 });
      this.rain = 0; this.snow = 0; this.sand = 0; this.fog = 0; this.fogHere = 0; this.visDraw = 1e5; this.wind = 0.2; this.cloud = 0; this.vis = 1e5; this.mask = 0; this.wet = 0; this.label = 'Clear';
      this.flash = 0; this.strikeT = 8; this.events = []; this.front = 0; this.shelter = 0;
      this._w3 = [0, 0, 0];
      // Each front crosses the map in its own direction, so it reaches one side before the other and can be seen coming.
      const r2 = G.rng(world.seed ^ 0x0D1EC7ED); for (const f of this.fronts) { const a = r2() * 6.2832; f.dx = Math.cos(a); f.dz = Math.sin(a); }
      this.windA = r2() * 6.2832; this.snowCov = 0; this.puddle = 0; this.fogBase = 0; this.wall = new Float32Array(12); this.wallCol = new Float32Array([0.5, 0.53, 0.56]); this.wallT = 0;
      this.cov = { data: new Float32Array(4096), ox: 1e9, oz: 1e9, n: 64, cell: 0.5, fresh: false }; this.splashes = []; this.bolt = null; this.baseT = 0;
    }
    // How strong the weather is at a time and place: a front arrives later the further along its path you are.
    frontAt(t, x, z) {
      let m = 0, best = null; const c = G.WORLD / 2;
      for (const f of this.fronts) { const v = pulse(t - ((x - c) * f.dx + (z - c) * f.dz) / FRONT_SPEED, f); if (v > m) { m = v; best = f; } }
      this._lead = best; return m;
    }

    // A storm nobody forecast: a strong front that builds fast and reaches (x, z) about `lead` game hours from now,
    // travelling the way (dx, dz). Returns false if bad weather is already on its way here.
    surprise(t, x, z, lead, force) {
      if (!force) for (let u = 0; u < 1.5; u += 0.1) if (this.frontAt(t + u, x, z) > 0.4) return false;
      const a = Math.random() * 6.2832, dx = Math.cos(a), dz = Math.sin(a), c = G.WORLD / 2;
      const f = { t0: t + lead - ((x - c) * dx + (z - c) * dz) / FRONT_SPEED, build: 0.22, peak: 1.4 + Math.random() * 0.8, fade: 0.5, I: 0.85 + Math.random() * 0.15, dx, dz, surprise: true };
      this.fronts.push(f); this.wallT = 0; return f;
    }
    fogAt(t) { let m = 0; for (const f of this.fogs) m = Math.max(m, pulse(t, f)); return m; }
    // How much of each kind of ground is underfoot at a point: [wet, dry, snowy, damp].
    mix(x, z) {
      const w = this.w, w3 = this._w3; w.weightsAt(x, z, w3);
      let wet = 0, dry = 0, snow = 0, damp = 0;
      for (let k = 0; k < w.nb; k++) { const id = w.chain[k]; wet += w3[k] * (WET[id] || 0); dry += w3[k] * (DRY[id] || 0); snow += w3[k] * (id === 'snow' || id === 'tundra' ? 1 : 0); damp += w3[k] * (DAMP[id] || 0.3); }
      return [wet, dry, snow, damp];
    }
    // The conditions at a place and time, without changing anything.
    sample(t, x, z) {
      const I = this.frontAt(t, x, z), F = this.fogAt(t), m = this.mix(x, z);
      const rain = I * m[0], sand = I * m[1], snow = I * m[2], fog = clamp(F * (0.35 + 0.65 * m[3]) + rain * 0.15, 0, 1);
      return { I, rain, sand, snow, fog };
    }
    describe(s) {
      const kinds = [['rain', s.rain], ['sand', s.sand], ['snow', s.snow], ['fog', s.fog]].sort((a, b) => b[1] - a[1]), k = kinds[0];
      if (k[1] < 0.08) return s.I > 0.3 ? 'Overcast' : 'Clear';
      if (k[0] === 'rain' && s.I > 0.78 && s.rain > 0.6) return 'Thunderstorm';
      return WORDS[k[0]][k[1] < 0.3 ? 0 : k[1] < 0.65 ? 1 : 2];
    }

    update(dt, t, x, z, exposed, y) {
      const s = this.sample(t, x, z), k = Math.min(1, dt * 0.8), lead = this._lead;
      this.front = s.I;
      // The wind blows the way the front is travelling, and swings round slowly between fronts.
      if (lead && s.I > 0.05) { const want = Math.atan2(lead.dz, lead.dx); let da = (want - this.windA) % 6.2832; if (da > 3.1416) da -= 6.2832; if (da < -3.1416) da += 6.2832; this.windA += da * Math.min(1, dt * 0.25); }
      // Snow builds up on the ground while it falls and melts slowly afterwards; puddles come once the ground is soaked.
      this.snowCov = clamp(this.snowCov + (this.snow > 0.08 ? this.snow * dt * 0.014 : -dt * 0.0035), 0, 1);
      // Fog lies at the level of the lowest ground around you. Checked now and then, and eased toward.
      if ((this.baseT -= dt) <= 0) { this.baseT = 2; let lo = 1e9; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832, d = i % 2 ? 260 : 120, h = Math.max(this.w.heightAt(x + Math.cos(a) * d, z + Math.sin(a) * d), this.w.waterAt(x + Math.cos(a) * d, z + Math.sin(a) * d)); if (h < lo) lo = h; } this.baseWant = lo; if (!this.fogBase) this.fogBase = lo; }
      this.fogBase += ((this.baseWant || 0) - this.fogBase) * Math.min(1, dt * 0.3);
      // Weather standing off in each direction: what is falling 500 to 1400 m away, over and above what is falling here.
      if ((this.wallT -= dt) <= 0) {
        this.wallT = 0.6; const here = Math.max(s.rain, s.sand, s.snow), col = [0, 0, 0]; let tot = 0;
        for (let i = 0; i < 12; i++) {
          const a = i / 12 * 6.2832, dx = Math.sin(a), dz = -Math.cos(a); let m = 0;
          for (const d of [500, 900, 1400]) { const q = this.sample(t, clamp(x + dx * d, 0, G.WORLD), clamp(z + dz * d, 0, G.WORLD)), v = Math.max(q.rain, q.sand, q.snow); if (v > m) { m = v; if (v > here + 0.1) { const c = q.sand >= q.rain && q.sand >= q.snow ? [0.74, 0.55, 0.36] : q.snow > q.rain ? [0.8, 0.82, 0.85] : [0.4, 0.43, 0.47]; col[0] += c[0] * v; col[1] += c[1] * v; col[2] += c[2] * v; tot += v; } } }
          this.wallWant = this.wallWant || new Float32Array(12); this.wallWant[i] = clamp((m - here) * 1.5, 0, 1);
        }
        if (tot > 0) for (let i = 0; i < 3; i++) this.wallCol[i] = col[i] / tot;
        this.frontAt(t, x, z);                                   // leave _lead pointing at the front over you
      }
      if (this.wallWant) for (let i = 0; i < 12; i++) this.wall[i] += (this.wallWant[i] - this.wall[i]) * Math.min(1, dt * 1.5);

      this.rain += (s.rain - this.rain) * k; this.sand += (s.sand - this.sand) * k; this.snow += (s.snow - this.snow) * k; this.fog += (s.fog - this.fog) * k;
      this.cloud += (clamp(Math.max(s.I * 1.15, s.fog * 0.5), 0, 1) - this.cloud) * k;
      this.wind += (clamp(0.2 + s.I * 0.5 + s.sand * 0.5 + s.snow * 0.4, 0, 1.3) - this.wind) * k;
      // Fog pools in low ground: full strength down in it, thinning fast as you climb out (gone about 30 m up).
      this.fogHere = this.fog * clamp(Math.exp(-((y === undefined ? this.fogBase : y) - this.fogBase - 5) / 9), 0, 1);
      // How far you can see: the worst of the four. Thick fog and the heart of a sandstorm or blizzard come down to 40-50 m.
      // visDraw leaves the fog out, because the picture draws fog by height instead of evenly.
      this.visDraw = Math.min(1e5, this.rain > 0.02 ? 220 / Math.pow(this.rain, 1.2) : 1e5, this.sand > 0.02 ? 50 / Math.pow(this.sand, 1.4) : 1e5, this.snow > 0.02 ? 45 / Math.pow(this.snow, 1.4) : 1e5);
      this.vis = Math.min(this.visDraw, this.fogHere > 0.02 ? 40 / Math.pow(this.fogHere, 1.3) : 1e5);
      // How much the weather drowns out other sounds.
      this.mask = clamp(Math.max(this.rain * 0.65, this.sand * 0.65, this.snow * 0.4, (this.wind - 0.4) * 0.5), 0, 0.75);
      // (soaked through after a couple of minutes of hard rain; dried out again over about a day, 40 minutes)
      this.wet = clamp(this.wet + (this.rain > 0.1 ? this.rain * dt * 0.012 : -dt * 0.0004), 0, 1);
      this.puddle = clamp((this.wet - 0.3) * 1.5, 0, 1);
      G.wind.x = Math.cos(this.windA); G.wind.z = Math.sin(this.windA); G.wind.s = this.wind * 12;
      this.label = this.describe({ I: this.front, rain: this.rain, sand: this.sand, snow: this.snow, fog: this.fog });
      // Lightning in the heaviest rain: a double flash, then thunder that arrives late if the strike was far away.
      this.flash *= 1 - Math.min(1, dt * 9);
      if (this.front > 0.78 && this.rain > 0.55) {
        if ((this.strikeT -= dt) <= 0) {
          this.strikeT = 5 + Math.random() * 16; this.flash = 1; this.reflash = 0.11;
          // Where it comes down. Out in the open on high ground, now and then it is close.
          let d = 250 + Math.random() * 1500; const a = Math.random() * 6.2832;
          if (exposed && Math.random() < (exposed > 1 ? 0.16 : 0.04)) d = 3 + Math.random() * 20;
          this.strike(x + Math.cos(a) * d, z + Math.sin(a) * d, d);
          this.events.push({ t: 'thunder', d, x: x + Math.cos(a) * d, z: z + Math.sin(a) * d });
        }

        if (this.reflash > 0 && (this.reflash -= dt) <= 0) this.flash = 0.8;
      }
      if (this.bolt && (this.bolt.t -= dt) <= 0) this.bolt = null;
      for (let i = this.splashes.length - 1; i >= 0; i--) if ((this.splashes[i][3] += dt) > 0.2) this.splashes.splice(i, 1);
    }
    // A bolt from the cloud base to the ground at (bx, bz): a jagged main stroke with a couple of forks, drawn for a moment.
    strike(bx, bz, dist) {
      const w = this.w, gy = Math.max(w.heightAt(bx, bz), w.waterAt(bx, bz)), P = new G.Parts(), wd = Math.max(0.4, dist * 0.007), col = [255, 248, 232], pts = [];
      const run = (x, y, z, ex, ey, ez, segs, jit, wd2) => { let px = x, py = y, pz = z; for (let i = 1; i <= segs; i++) { const u = i / segs, j = i === segs ? 0 : jit; const nx = x + (ex - x) * u + (Math.random() - 0.5) * j, ny = y + (ey - y) * u, nz = z + (ez - z) * u + (Math.random() - 0.5) * j; P.seg(px, py, pz, nx, ny, nz, wd2, wd2, col, 255); if (wd2 === wd) pts.push(nx, ny, nz); if (wd2 === wd && i > 2 && i < segs - 2 && Math.random() < 0.28) run(nx, ny, nz, nx + (Math.random() - 0.5) * 220, ny - 110 - Math.random() * 120, nz + (Math.random() - 0.5) * 220, 4, 40, wd * 0.55); px = nx; py = ny; pz = nz; } };
      run(bx + (Math.random() - 0.5) * 240, gy + 620, bz + (Math.random() - 0.5) * 240, bx, gy, bz, 13, 70, wd);
      this.bolt = { parts: P, pts, t: 0.3, x: bx, z: bz, d: dist };
    }
    // The height that stops rain at each half-metre round a point: the ground, or a roof or a tree's crown above it.
    cover(chunks, x, z) {
      const C = this.cov, N = C.n, cell = C.cell, half = N * cell / 2;
      if (C.fresh && Math.abs(x - (C.ox + half)) < 2.5 && Math.abs(z - (C.oz + half)) < 2.5) return null;
      const w = this.w, D = C.data; C.ox = Math.floor((x - half) / cell) * cell; C.oz = Math.floor((z - half) / cell) * cell; C.fresh = true;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) D[j * N + i] = w.heightAt(C.ox + (i + 0.5) * cell, C.oz + (j + 0.5) * cell);
      const put = (cx, cz, rad, top, test) => {
        const i0 = Math.max(0, Math.floor((cx - rad - C.ox) / cell)), i1 = Math.min(N - 1, Math.floor((cx + rad - C.ox) / cell)), j0 = Math.max(0, Math.floor((cz - rad - C.oz) / cell)), j1 = Math.min(N - 1, Math.floor((cz + rad - C.oz) / cell));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const px = C.ox + (i + 0.5) * cell - cx, pz = C.oz + (j + 0.5) * cell - cz; if (test(px, pz) && top > D[j * N + i]) D[j * N + i] = top; }
      };
      // buildings and anything else solid
      const S = w.solids, seen = new Set();
      for (let bz = Math.floor(C.oz / 16); bz <= Math.floor((C.oz + half * 2) / 16); bz++) for (let bx = Math.floor(C.ox / 16); bx <= Math.floor((C.ox + half * 2) / 16); bx++) {
        const bl = w.solidGrid.get(bz * G.GW + bx); if (!bl) continue;
        for (const o of bl) { if (seen.has(o)) continue; seen.add(o); const hx = S[o + 2] + 0.15, hz = S[o + 3] + 0.15, c = S[o + 4], s = S[o + 5]; put(S[o], S[o + 1], Math.hypot(hx, hz), S[o + 7], (px, pz) => Math.abs(px * c + pz * s) <= hx && Math.abs(-px * s + pz * c) <= hz); }
      }
      // tree crowns keep the ground under them dry
      if (chunks) { const done = new Set(); for (const q of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const col = chunks.colliders(C.ox + q[0] * half * 2, C.oz + q[1] * half * 2); if (!col || done.has(col)) continue; done.add(col); for (let i = 0; i < col.length; i += 4) if (col[i + 3] > 1e8 && col[i + 2] > 0.12) { const r = col[i + 2] * 8 + 0.4; put(col[i], col[i + 1], r, w.heightAt(col[i], col[i + 1]) + col[i + 2] * 20, (px, pz) => px * px + pz * pz <= r * r); } } }
      return C;
    }
    // Is this spot under something? Returns how far above the ground the cover is (0 = open sky).
    coverAt(x, z) { const C = this.cov, i = Math.floor((x - C.ox) / C.cell), j = Math.floor((z - C.oz) / C.cell); if (!C.fresh || i < 0 || j < 0 || i >= C.n || j >= C.n) return 0; return Math.max(0, C.data[j * C.n + i] - this.w.heightAt(x, z)); }
    // Drops hitting the ground near the camera: short-lived specks wherever the sky is open above.
    splash(dt, cx, cz, open) {
      const n = this.rain * open * dt * 420, w = this.w;
      const count = Math.floor(n) + (Math.random() < n - Math.floor(n) ? 1 : 0);
      for (let i = 0; i < count; i++) { if (this.splashes.length > 150) break; const a = Math.random() * 6.2832, d = 1 + Math.random() * Math.random() * 15, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (this.coverAt(x, z) > 0.4) continue; this.splashes.push([x, Math.max(w.heightAt(x, z), w.waterAt(x, z)), z, 0]); }
    }


    // Change the look of the sky and the light for the current weather. Returns the fog strength to draw with.
    apply(env, baseFogK) {
      const c = this.cloud, day = clamp(env.sunH * 3 + 0.3, 0.1, 1), b = day * (1 - 0.3 * c);
      const grey = (v, amt) => { const l = (v[0] + v[1] + v[2]) / 3; v[0] += (l - v[0]) * amt; v[1] += (l - v[1]) * amt; v[2] += (l * 1.03 - v[2]) * amt; };
      grey(env.zenith, c * 0.85); grey(env.fog, c * 0.8); grey(env.light, c * 0.6);
      const dim = 1 - 0.62 * c; env.light[0] *= dim; env.light[1] *= dim; env.light[2] *= dim;
      for (const a of [env.ambSky, env.ambGround]) { a[0] *= 1 - 0.22 * c; a[1] *= 1 - 0.22 * c; a[2] *= 1 - 0.2 * c; }
      for (let i = 0; i < 3; i++) { env.zenith[i] *= 1 - 0.35 * c; env.glow[i] *= 1 - c; env.cloud[i] *= 1 - 0.5 * c; }
      env.cover = lerp(env.cover, 0.1, c); env.stars *= 1 - c; env.sunVis *= 1 - c; env.shadow *= 1 - 0.85 * c; env.cloudSh *= 1 - c;
      // What is in the air colours the distance: grey for rain, pale for fog and snow, orange-brown for sand.
      const tint = (col, amt) => { for (let i = 0; i < 3; i++) env.fog[i] += (col[i] * b - env.fog[i]) * amt; };
      tint([0.50, 0.53, 0.56], this.rain * 0.6); tint([0.82, 0.84, 0.86], Math.max(this.fogHere || 0, this.fog * 0.35, this.snow * 0.9)); tint([0.80, 0.58, 0.36], this.sand);
      if (this.sand > 0.05) { const s = this.sand * 0.5; env.light[1] *= 1 - 0.2 * s; env.light[2] *= 1 - 0.45 * s; env.ambSky[2] *= 1 - 0.35 * s; }
      if (this.flash > 0.02) { const f = this.flash; for (let i = 0; i < 3; i++) { env.light[i] += f * 1.4; env.ambSky[i] += f * 0.5; env.zenith[i] += f * 0.5; env.fog[i] += f * 0.45; } }
      return Math.max(baseFogK, this.visDraw < 9e4 ? 2.08 / this.visDraw : 0);
    }

    // A rough forecast for the next six hours at a place, as short lines of text: what it is doing now,
    // then when each spell of weather moves in (named for its worst) and when it clears.
    forecast(t0, x, z) {
      const r = G.rng((this.w.seed ^ 0x0F0CA57) + Math.floor(t0 * 7)), out = [];
      const clock = t => { const h = ((t % 24) + 24) % 24, hh = Math.floor(h), mm = Math.floor((h - hh) * 6) * 10; return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); };
      const worst = s => Math.max(s.rain, s.sand, s.snow, s.fog), rough = t => clock(t + (r() - 0.5) * 0.5);      // timing is off by up to a quarter of an hour
      const now = this.sample(t0, x, z); let bad = worst(now) >= 0.08;
      out.push(clock(t0) + '  ' + this.describe(now));
      for (let t = t0 + 1 / 6; t < t0 + 6 && out.length < 5; t += 1 / 6) {
        const s = this.sample(t, x, z), b = worst(s) >= 0.08;
        if (b && !bad) { let peak = s; for (let u = t; u < t + 4; u += 1 / 6) { const q = this.sample(u, x, z); if (worst(q) < 0.08) break; if (worst(q) > worst(peak)) peak = q; } out.push(rough(t) + '  ' + this.describe(peak) + ' moving in'); }
        else if (!b && bad) out.push(rough(t) + '  Clearing');
        bad = b;
      }
      if (out.length === 1) out.push(bad ? 'No sign of it clearing in the next six hours' : 'Staying clear for the next six hours');
      return out;
    }
  };
})(window.G);
