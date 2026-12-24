'use strict';
// Greyline - places on the map: choosing where every place goes, the roads, bridges and checkpoints between them, and building them all.
// Split out of sites.js (which holds the colours, the styles and the geometry builder), so a slip here cannot stop the whole game loading.
(function (G) {
  const { sm, lerp, clamp, V, CELL, CN, CM, CS, NOOPT, SIDE, C, STYLE, MIL, MAT, matE, RUIN, Builder } = G._site;
  const BUILD = G.SITE_BUILD;
  // ------------------------------------------------------------------ world: placement, roads, assembly
  // Two steps. 'plan' (on a first look at the water): choose where every site goes and the level of its plot; the world
  // then levels the plots and makes the real rivers and lakes round them. 'build': the harbour and dam on the real water,
  // roads, bridges, checkpoints and the rest, then every site is built on its plot.
  G.buildSites = function (w, phase) {
    const build = phase === 'build', r = G.rng(w.seed ^ (build ? 0x7A11C0DE : 0x3C0FFEE5)), H = w.H, W = w.W, w3 = [0, 0, 0];
    if (!build) w.sites = [];
    w.roads = []; w.lights = [];
    const roadMask = w.roadMask = new Uint8Array(V * V), clear = w.clear || (w.clear = new Uint8Array(V * V)), lock = build ? new Uint8Array(V * V) : null;
    const hAt = (x, z) => w.heightAt(x, z);
    const biomeAt = (x, z) => { w.weightsAt(x, z, w3); let b = 0; for (let q = 1; q < w.nb; q++) if (w3[q] > w3[b]) b = q; return w.chain[b]; };

    // How uneven the ground is within R (height range), or a huge number if water is close.
    w.survey = function (x, z, R) {
      let mn = hAt(x, z), mx = mn;
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * 6.283, ca = Math.cos(a), sa = Math.sin(a);
        for (const rr of [R, R * 0.5, R + 14]) {
          const px = x + ca * rr, pz = z + sa * rr, h = hAt(px, pz);
          if (w.waterAt(px, pz) > h - 0.3) return 1e9;
          if (rr <= R) { if (h < mn) mn = h; if (h > mx) mx = h; }
        }
      }
      return mx - mn;
    };
    // Level the ground within R (blending out over the next few metres) and clear vegetation. Returns the level.
    // Level the ground within R (blending out over the next few metres) and clear vegetation. Returns the level.
    // A site is never levelled below the water round it: the level is kept above any water within reach, and water
    // inside the levelled area is filled in (unless keepWet, for a harbour or a bridge end that must meet the water).
    w.flatten = function (x, z, R, blend, level, keepVeg, keepWet) {
      if (level === undefined) { level = hAt(x, z); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; level += hAt(x + Math.cos(a) * R * 0.6, z + Math.sin(a) * R * 0.6); } level /= 9; }
      const x0 = Math.max(0, Math.floor((x - R - blend) / CELL)), x1 = Math.min(V - 1, Math.ceil((x + R + blend) / CELL));
      const z0 = Math.max(0, Math.floor((z - R - blend) / CELL)), z1 = Math.min(V - 1, Math.ceil((z + R + blend) / CELL));
      if (!keepWet) { let wmax = -1e9; for (let vz = z0; vz <= z1; vz++) for (let vx = x0; vx <= x1; vx++) { const i = vz * V + vx; if (W[i] > H[i] - 0.05 && Math.hypot(vx * CELL - x, vz * CELL - z) < R + blend) wmax = Math.max(wmax, W[i]); } if (wmax > -1e8) level = Math.max(level, wmax + 0.6); }
      for (let vz = z0; vz <= z1; vz++) for (let vx = x0; vx <= x1; vx++) {
        const i = vz * V + vx, d = Math.hypot(vx * CELL - x, vz * CELL - z);
        if (d > R + blend) continue;
        if (W[i] > H[i]) { if (keepWet) continue; if (d <= R) W[i] = -1e4; }          // filled in and dry
        H[i] = level + (H[i] - level) * sm(R, R + blend, d);
        if (!keepVeg) { const c = 255 * (1 - sm(R - 1, R + 3, d)); if (c > clear[i]) clear[i] = c; }
      }
      return level;
    };

    // ---- harbours and dams sit on the water: found on whatever water there is at the time
    // (the sea is only filled in after the sites are built: on a coast map, anything below 0.6 m will be sea at level 0)
    const wlAt = (x, z) => Math.max(w.waterAt(x, z), w.hasCoast && hAt(x, z) < 0.6 ? 0 : -1e4), wet = (x, z) => wlAt(x, z) - hAt(x, z);
    const harbourFits = (x, z, a, self) => {
      const dx = Math.sin(a), dz = -Math.cos(a);
      if (!(wet(x + dx * 36, z + dz * 36) > 1.2 && wet(x + dx * 55, z + dz * 55) > 1.5 && wet(x + dx * 12, z + dz * 12) < -0.3 && wet(x - dx * 20, z - dz * 20) < -0.5)) return false;
      if (w.sites.some(s => s !== self && Math.hypot(s.x - x, s.z - z) < s.r + 120)) return false;
      // Only on the sea or a big lake: open water must fill a wide fan out to 240 m, all at one level.
      let n = 0, tot = 0; const lv = wlAt(x + dx * 55, z + dz * 55);
      for (let f = -3; f <= 3; f++) { const b = a + f * 0.2, ex = Math.sin(b), ez = -Math.cos(b); for (const d of [90, 140, 190, 240]) { tot++; const px = x + ex * d, pz = z + ez * d; if (wet(px, pz) > 1 && Math.abs(wlAt(px, pz) - lv) < 0.3) n++; } }
      return n >= tot * 0.72;
    };
    const findHarbour = self => {
      let best = null, bs = -1e9;
      for (let k = 0; k < 6000; k++) {
        const x = G.M0 + 300 + r() * (G.M1 - G.M0 - 600), z = G.M0 + 300 + r() * (G.M1 - G.M0 - 600); if (wet(x, z) > -0.6) continue;
        for (let q = 0; q < 8; q++) {
          const a = q / 8 * 6.283; if (!harbourFits(x, z, a, self)) continue;
          const dx = Math.sin(a), dz = -Math.cos(a), sc = -w.survey(x - dx * 8, z - dz * 8, 24) + r() * 2; if (sc > bs) { bs = sc; best = { x, z, dx, dz, a }; }
        }
      }
      return best;
    };
    const findDam = () => {
      let best = null, bs = -1e9;
      for (let k = 0; k < 3000; k++) {
        const x = G.M0 + 400 + r() * (G.M1 - G.M0 - 800), z = G.M0 + 400 + r() * (G.M1 - G.M0 - 800); if (wet(x, z) < 0.6) continue;
        for (let q = 0; q < 4; q++) {
          const a = q / 8 * 6.283, ax = Math.cos(a), az = Math.sin(a), shore = sg => { for (let d = 2; d < 50; d += 2) if (wet(x + ax * d * sg, z + az * d * sg) < -1.2) return d; return 99; };
          const d1 = shore(1), d2 = shore(-1); if (d1 > 45 || d2 > 45 || d1 + d2 < 14) continue;
          if (!(wet(x - az * 26, z + ax * 26) > 0.3 && wet(x + az * 26, z - ax * 26) > 0.3)) continue;          // the river runs on through, both ways
          if (w.sites.some(s => Math.hypot(s.x - x, s.z - z) < s.r + 150)) continue;
          const sc = -(d1 + d2) + r() * 6; if (sc > bs) { bs = sc; best = { x: x + ax * (d1 - d2) / 2, z: z + az * (d1 - d2) / 2, ax, az, L: d1 + d2 }; }
        }
      }
      return best;
    };
    // Fit a dam across a river at (x, z): flow (fx, fz) runs downstream, lv the lake level it holds. Returns the wall's
    // line and length and the cells the lake fills, or null if it will not hold (no high ground at the ends, the lake
    // spills round, drowns a place, or is too small or too big).
    const tryDam = (x, z, fx, fz, lv) => {
      const ax = -fz, az = fx, crest = lv + 1.6, out = sg => { for (let d = 3; d <= 70; d += 2) if (hAt(x + ax * d * sg, z + az * d * sg) >= crest + 0.3) return d; return 99; };
      const d1 = out(1), d2 = out(-1); if (d1 > 70 || d2 > 70 || d1 + d2 < 12) return null;
      const cx = x + ax * (d1 - d2) / 2, cz = z + az * (d1 - d2) / 2, L = d1 + d2;
      // the lake: cells below its level, upstream of the wall's downstream face, within 280 m
      const ci = Math.round((cz - fz * 8) / CELL) * V + Math.round((cx - fx * 8) / CELL); if (ci < 0 || ci >= V * V || H[ci] >= lv) return null;
      const seen = new Set([ci]), q = [ci], cells = [];
      while (q.length) {
        const i = q.pop(), ix = i % V, iz = (i / V) | 0, px = ix * CELL - cx, pz = iz * CELL - cz, t = px * fx + pz * fz, u = px * ax + pz * az;
        if (t > -14 && Math.abs(u) > L / 2 + 4) return null;                    // it would run round the end of the wall
        cells.push(i); if (cells.length > 14000) return null;
        for (const j of [i - 1, i + 1, i - V, i + V]) {
          if (j < 0 || j >= V * V || seen.has(j)) continue; seen.add(j);
          const jx = (j % V) * CELL - cx, jz = ((j / V) | 0) * CELL - cz;
          if (H[j] < lv - 0.05 && jx * fx + jz * fz <= 7 && jx * jx + jz * jz < 280 * 280) q.push(j);
        }
      }
      if (cells.length < 120) return null;
      for (const i of cells) { const px = (i % V) * CELL, pz = ((i / V) | 0) * CELL; if (w.sites.some(s => s.type !== 'dam' && Math.hypot(s.x - px, s.z - pz) < (s.r || 10) + 10)) return null; }
      return { x: cx, z: cz, ax, az, L, lv, crest, cells };
    };
    const fitDam = () => {
      let best = null, bs = -1e9;
      const clear = (x, z) => x > G.M0 + 350 && z > G.M0 + 350 && x < G.M1 - 350 && z < G.M1 - 350 && !w.sites.some(s => Math.hypot(s.x - x, s.z - z) < (s.r || 10) + 150);
      // at the head of a waterfall
      for (const f of w.falls || []) {
        const drop = f.top - f.bottom; if (drop < 2.5 || drop > 14 || !clear(f.x, f.z)) continue;
        const fx = Math.sin(f.dir), fz = -Math.cos(f.dir), D = tryDam(f.x - fx * 6, f.z - fz * 6, fx, fz, f.top + 1.2); if (!D) continue;
        const sc = 10 - Math.abs(drop - 6) - D.L / 20 - Math.abs(D.cells.length - 2500) / 1500 + r() * 2; if (sc > bs) { bs = sc; best = D; }
      }
      if (best) return best;
      // or on a level reach of river, the lake raised a few metres above it
      for (let k = 0; k < 12 && !best; k++) {
        const f = findDam(); if (!f || !clear(f.x, f.z)) continue;
        const nx = -f.az, nz = f.ax, up = hAt(f.x + nx * 60, f.z + nz * 60) + hAt(f.x + nx * 120, f.z + nz * 120) > hAt(f.x - nx * 60, f.z - nz * 60) + hAt(f.x - nx * 120, f.z - nz * 120) ? -1 : 1;
        best = tryDam(f.x, f.z, nx * up, nz * up, w.waterAt(f.x, f.z) + 3);
      }
      return best;
    };
    const nearest = (x, z) => { let d = 1e9; for (const s of w.sites) d = Math.min(d, Math.hypot(s.x - x, s.z - z)); return d; };
    const nearWater = (x, z) => { let n = 0; for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; for (const d of [80, 150]) { const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (w.waterAt(px, pz) > hAt(px, pz)) n++; } } return n; };
    let compound, villages, masts, towers, camps, ruins, cabins, farms, depots, hides;
    // A story job wants some places in set spots: opts.need = [{ type, at: [fx, fz] across the mission area }].
    const needs = {}; for (const q of (w.opts && w.opts.need) || []) needs[q.type] = { x: G.M0 + q.at[0] * (G.M1 - G.M0), z: G.M0 + q.at[1] * (G.M1 - G.M0) };
    // How far each site's level plot reaches: the whole of what is built there (a farm's fields and fences, the big
    // factory's yard, the forward base's outer fence, a radio tower's guy anchors reach past the site's own radius).
    const PAD_EXTRA = { compound: 2, farm: 21, factory: 10, base: 17, radiotower: 12, lighthouse: 8, fuelstop: 6 };
    const padR = s => s.r + (PAD_EXTRA[s.type] || 0);
    // On a smaller story map the places sit closer together.
    const gapK = Math.min(1, Math.max(0.6, w.areaK || 1));
    // (Camp Halyard's own map is the base alone: nothing to plan, so no empty plots are levelled out in the country)
    if (!build && w.opts && w.opts.halyard) return;
    // A set map: opts.only = the places to build, each exactly where it is put, and nothing else (no compound, towns,
    // towers, checkpoints, roadblocks, shelters, roadside things or forward base). A list of { type, x, z } in metres,
    // or a function (world, { hAt, biomeAt, r }) that looks at the land (the sea is not filled in yet: on a coast map
    // it is wherever the ground is below 0.6 m) and returns the list. Each may also give r (the plot's radius), rot
    // (kept as given; otherwise the place turns to face its road), gate: [lx, lz] (where a track meets it, in its own
    // frame, instead of its middle) and anything its builder reads. { type: 'dock', sea: true } is a jetty on the sea:
    // set on the waterline, +z of its own frame pointing out to sea (see the docks in 'build' below).
    // opts.tracks = [[a, b, kind]]: the roads (kind 0) and footpaths (kind 1) to lay, in order, each end a place's
    // number in the list or an [x, z] point. No other road is made.
    const only = (w.opts && w.opts.only) || null;
    const endOf = q => { if (typeof q !== 'number') return { x: q[0], z: q[1] }; const s = w.planned[q]; if (!s || w.sites.indexOf(s) < 0) return null; if (!s.gate) return s; const c = Math.cos(s.rot), sn = Math.sin(s.rot); return { x: s.x + s.gate[0] * c - s.gate[1] * sn, z: s.z + s.gate[0] * sn + s.gate[1] * c }; };
    if (!build) {
    if (only) {
      const R0 = { compound: 44, town: 80, airfield: 140, factory: 86, village: 38, mast: 7, tower: 7, camp: 15, ruins: 20, cabin: 14, farm: 19, depot: 17, hide: 5, dock: 6, lighthouse: 7, radiotower: 7, fort: 22, temple: 14, fuelstop: 13, crashsite: 16, shelter: 5 };
      w.planned = [];
      for (const q of (typeof only === 'function' ? only(w, { hAt, biomeAt, r }) : only) || []) {
        const s = Object.assign({ r: R0[q.type] || 12, rot: 0, y: 0, biome: biomeAt(q.x, q.z) }, q);
        if (q.rot !== undefined) s.fixedRot = true;
        if (s.type === 'dock') { s.fixedY = true; s.fixedRot = true; if (s.sea) { s.water = 0; s.y = 0.5; } }
        w.sites.push(s); w.planned.push(s);
      }
    } else {
    // ---- 1. choose where things go
    const span = G.M1 - G.M0 - 440, cand = [];
    for (let k = 0; k < 4200; k++) cand.push([G.M0 + 220 + r() * span, G.M0 + 220 + r() * span, 0]);
    const prominence = (x, z) => { let s = 0; for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; s += hAt(x + Math.cos(a) * 180, z + Math.sin(a) * 180); } return hAt(x, z) - s / 8; };
    const rugged = (x, z) => { let s = 0; const h = hAt(x, z); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; s += Math.abs(hAt(x + Math.cos(a) * 220, z + Math.sin(a) * 220) - h); } return s / 8; };
    function place(type, R, maxRange, count, minDist, score) {
      const out = []; minDist *= gapK;
      for (let n = 0; n < count; n++) {
        let best = null, bs = -1e9;
        // the first of a kind a story job needs goes as near its spot as the ground allows (the plot is levelled anyway)
        const nd = n === 0 && needs[type] && !w.sites.some(s => s.type === type) ? needs[type] : null, sc0 = score, mr = maxRange;
        if (nd) { score = (x, z) => -Math.hypot(x - nd.x, z - nd.z) / 30 + sc0(x, z) * 0.1; maxRange = mr * 2.2; }
        for (const c of cand) {
          if (c[2]) continue;
          let ok = true;
          for (const s of w.sites) if (Math.hypot(s.x - c[0], s.z - c[1]) < Math.max(minDist, s.r + R + 70)) { ok = false; break; }
          if (!ok) continue;
          // Where there is a coast, the sea is only filled in later: keep sites well above where it will be.
          if (w.hasCoast) { if (hAt(c[0], c[1]) < 2.5) continue; let low = false; for (let a = 0; a < 8 && !low; a++) if (hAt(c[0] + Math.cos(a * 0.785) * R, c[1] + Math.sin(a * 0.785) * R) < 1.8) low = true; if (low) continue; }
          const sc = score(c[0], c[1]);
          if (sc <= bs || w.survey(c[0], c[1], R) > maxRange) continue;
          // only on dry land: no lake, river or sea anywhere on the plot or just round it
          let wetNear = false; for (let a = 0; a < 12 && !wetNear; a++) for (const dd of [0, R * 0.5, R, Math.max(R * 1.25, R + 25)]) { const px = c[0] + Math.cos(a * 0.5236) * dd, pz = c[1] + Math.sin(a * 0.5236) * dd; if (w.waterAt(px, pz) > hAt(px, pz) - 0.3) { wetNear = true; break; } }
          if (wetNear) continue;
          bs = sc; best = c;
        }
        score = sc0; maxRange = mr;
        if (!best) break;
        best[2] = 1;
        const s = { type, x: best[0], z: best[1], r: R, rot: r() * 6.283, y: 0, biome: biomeAt(best[0], best[1]) };
        w.sites.push(s); out.push(s);
      }
      return out;
    }
    const mid = G.WORLD / 2;
    compound = place('compound', (() => { const T = Math.min(4, w.tier || 1), W2 = [30, 36, 44, 52][T - 1], D2 = [24, 28, 34, 40][T - 1], ring = T >= 2 ? 11 : 0; return Math.max(W2 + ring, D2 + ring + 15) + 6; })(), 8, 1, 0, (x, z) => rugged(x, z) * 0.5 + Math.hypot(x - mid, z - mid) / 110 + r() * 2)[0];
    // ---- The big places: a town, an airfield, an old factory, a harbour on the shore, a dam across a river. Each map
    // gets a mix that suits its country (no harbour without open water, no dam without a river), never fewer than two.
    {
      const T = w.tier || 1;
      // (a big place a story job needs goes first, and always counts toward the mix)
      const order = [['town', 1.2], ['airfield', 0.9], ['factory', 0.9], ['harbour', w.hasCoast ? 2.6 : 1.0], ['dam', 0.8]].map(q => [q[0], q[1] * (0.5 + r()) + (needs[q[0]] ? 10 : 0)]).sort((a, b) => b[1] - a[1]).map(q => q[0]);
      let want = 2 + (r() < 0.6 ? 1 : 0) + (T >= 3 && r() < 0.6 ? 1 : 0), made = 0; const mid2 = G.WORLD / 2;
      for (const kind of order) {
        if (made >= want) break;
        let s = null;
        // Where there is no room for the full-size place, a smaller one is built instead.
        if (kind === 'town') s = place('town', 80, 10, 1, 700, (x, z) => -w.slopeAt(x, z) * 6 - Math.hypot(x - mid2, z - mid2) / 900 + r() * 2)[0] || place('town', 56, 12, 1, 600, () => r())[0];
        else if (kind === 'airfield') s = place('airfield', 140, 9, 1, 700, (x, z) => -w.survey(x, z, 90) + r() * 2)[0] || place('airfield', 100, 11, 1, 600, () => r())[0];
        else if (kind === 'factory') s = place('factory', 86, 9, 1, 650, (x, z) => -w.slopeAt(x, z) * 4 + r() * 3)[0] || place('factory', 48, 10, 1, 500, () => r())[0];
        else if (kind === 'harbour') { const f = findHarbour(); if (f) { const cx = f.x - f.dx * 8, cz = f.z - f.dz * 8; s = { type: 'harbour', x: cx, z: cz, r: 74, rot: Math.atan2(-f.dx, f.dz), y: 0, biome: biomeAt(cx, cz), fixedY: true, fixedRot: true, hf: f }; w.sites.push(s); } }
        else if (kind === 'dam') { const f = findDam(); if (f) { s = { type: 'dam', x: f.x, z: f.z, r: f.L / 2 + 10, rot: 0, y: 0, biome: biomeAt(f.x, f.z), fixedY: true, fixedRot: true, noRoad: true, planned: true }; w.sites.push(s); } }
        if (s) made++;
      }
    }
    // Villages like to be within a short walk of water.
    villages = place('village', 38, 9, 3, 600, (x, z) => Math.min(3, nearWater(x, z)) * 2 + r() * 3);
    masts = place('mast', 7, 3.5, 1, 500, (x, z) => prominence(x, z) * 1.5 + hAt(x, z) / 40 + r());
    towers = place('tower', 7, 3, 7, 450, (x, z) => prominence(x, z) + r() * 4);
    camps = place('camp', 15, 3.5, 8, 450, () => r());
    ruins = place('ruins', 20, 6, 5, 400, () => r());
    cabins = place('cabin', 14, 4, 5, 450, (x, z) => nearest(x, z) / 150 + r() * 2);
    // Farms keep to gentle ground, the depot sits not far from the compound, and hunting hides are out on their own.
    farms = place('farm', 19, 4.5, 4, 420, (x, z) => -w.slopeAt(x, z) * 8 + Math.min(2, nearWater(x, z)) + r() * 3);
    depots = place('depot', 17, 4, 2, 380, (x, z) => (compound ? -Math.abs(Math.hypot(x - compound.x, z - compound.z) - 650 * gapK) / 200 : 0) + r() * 2);
    hides = place('hide', 5, 3, 3, 380, (x, z) => nearest(x, z) / 200 + prominence(x, z) * 0.3 + r() * 2);
    }
    // ---- the plots: each site's ground level, kept within a walkable slope of its neighbours' so their banks meet
    // (the world levels them before the real rivers are made: see World._padSites).
    { const done = [];
      for (const s of w.sites) {
        if (s.fixedY) continue;
        const R = padR(s), blend = s.type === 'compound' ? 14 : s.type === 'hide' ? 4 : 8;
        let lv = hAt(s.x, s.z); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; lv += hAt(s.x + Math.cos(a) * R * 0.6, s.z + Math.sin(a) * R * 0.6); } lv /= 9;
        // well above any water near it (the real rivers can shift a little from this first look)
        { const lv0 = lv; for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283; for (const d of [R + blend, R + 30, R + 60]) { const wl = w.waterAt(s.x + Math.cos(a) * d, s.z + Math.sin(a) * d); if (wl + 1.2 > lv && wl + 1.2 < lv0 + 6) lv = wl + 1.2; } } }
        for (const p of done) { const lim = Math.max(0, Math.hypot(p.x - s.x, p.z - s.z) - p.pad.R - p.pad.blend - R - blend) * 0.27; lv = clamp(lv, p.y - lim, p.y + lim); }
        s.y = lv; s.pad = { R, blend, keepVeg: s.type === 'ruins' }; done.push(s);
      }
    }
    return;
    }
    // ---- build: the places come from the plan; the harbour and the dam are fitted to the real water now
    { const of = t => w.sites.filter(s => s.type === t);
      compound = of('compound')[0]; villages = of('village'); masts = of('mast'); towers = of('tower'); camps = of('camp'); ruins = of('ruins'); cabins = of('cabin'); farms = of('farm'); depots = of('depot'); hides = of('hide');
      const drop = s => w.sites.splice(w.sites.indexOf(s), 1);
      for (const s of of('harbour')) {
        let f = s.hf; if (!f || !harbourFits(f.x, f.z, f.a, s)) f = findHarbour(s);
        if (!f) { drop(s); continue; }
        const cx = f.x - f.dx * 8, cz = f.z - f.dz * 8;
        if (w.hasCoast) for (let iz = Math.floor((cz - 140) / CELL); iz <= Math.ceil((cz + 140) / CELL); iz++) for (let ix = Math.floor((cx - 140) / CELL); ix <= Math.ceil((cx + 140) / CELL); ix++) { const i = iz * V + ix; if (H[i] < 0.6 && W[i] < 0) W[i] = 0; }      // the sea here, filled in now so the levelling keeps clear of it
        const lv = Math.max((hAt(cx, cz) + hAt(cx - f.dx * 20, cz - f.dz * 20) + hAt(cx + f.dz * 30, cz - f.dx * 30) + hAt(cx - f.dz * 30, cz + f.dx * 30)) / 4, w.waterAt(f.x + f.dx * 50, f.z + f.dz * 50) + 1.2), y = w.pad(cx, cz, 60, 10, lv, false, true, lock);
        Object.assign(s, { x: cx, z: cz, rot: Math.atan2(-f.dx, f.dz), y: y + 0.15, biome: biomeAt(cx, cz) }); delete s.hf;
      }
      // A dam holds back a lake. Best at the head of a waterfall (the lake is raised a little above the old top of the
      // fall); otherwise on a level reach, with the lake raised a few metres above the river below. The wall must reach
      // high ground at both ends, the lake must not spill round them or drown any place, and water pours from a
      // spillway in the middle of the wall down to the river.
      for (const s of of('dam')) {
        drop(s);
        if (((w.seed >>> 5) ^ (w.seed >>> 13)) & 1) continue;          // only on about half the maps that would have one
        const D = fitDam(); if (!D) continue;
        for (const i of D.cells) if (W[i] < D.lv) W[i] = D.lv;
        w.sites.push({ type: 'dam', x: D.x, z: D.z, r: D.L / 2 + 12, rot: Math.atan2(-D.az, -D.ax), y: D.crest, level: D.lv, len: D.L + 8, spill: Math.min(12, D.L * 0.3), biome: biomeAt(D.x, D.z), fixedY: true, fixedRot: true, noRoad: true });
      }
      // A lookout tower or a hide the real river ended up running right past (it can shift a little from the first
      // look) is left out: there are plenty of others.
      for (const s of towers.concat(hides)) { let wet = false; for (let k = 0; k < 12 && !wet; k++) { const a = k / 12 * 6.283, px = s.x + Math.cos(a) * (s.r + 6), pz = s.z + Math.sin(a) * (s.r + 6); if (w.waterAt(px, pz) > hAt(px, pz) - 0.3) wet = true; } if (wet) drop(s); }
      towers = of('tower'); hides = of('hide');
      // The waterfalls the rivers step down at: boulders in the pool below.
      for (const f of w.falls || []) if (!w.sites.some(q => q.type === 'dam' && Math.hypot(q.x - f.x, q.z - f.z) < q.r + 30)) w.sites.push({ type: "falls", x: f.x, z: f.z, r: 6, rot: f.dir + Math.PI, y: f.top, fixedY: true, fixedRot: true, noRoad: true, drop: f.top - f.bottom, wid: f.w, biome: biomeAt(f.x, f.z) });
    }

    // ---- a set map's docks on the sea (opts.only). The sea is filled in now, all of it (it normally comes after the
    // sites are built), so the roads and plots keep clear of it. Then, at each dock: a level yard on the shore behind
    // the jetty (s.yard = { x, z, R, level }, in the dock's own frame), and the bed dredged along the jetty and out past
    // its end (to s.deep metres, 1.8 unless set), as the harbour's berth is, so there is always water to moor in.
    if (only && w.sites.some(s => s.type === 'dock' && s.sea)) {
      if (w.hasCoast) for (let i = 0; i < V * V; i++) if (H[i] < 0.6 && W[i] < 0) W[i] = 0;
      for (const s of w.sites) {
        if (s.type !== 'dock' || !s.sea) continue;
        const c = Math.cos(s.rot), sn = Math.sin(s.rot), L = s.len || 17, deep = s.deep || 1.8, R = L + 40;
        if (s.yard) { const q = s.yard; w.pad(s.x + q.x * c - q.z * sn, s.z + q.x * sn + q.z * c, q.R, 6, q.level, false, true, lock); }
        for (let iz = Math.max(0, Math.floor((s.z - R) / CELL)); iz <= Math.min(V - 1, Math.ceil((s.z + R) / CELL)); iz++) for (let ix = Math.max(0, Math.floor((s.x - R) / CELL)); ix <= Math.min(V - 1, Math.ceil((s.x + R) / CELL)); ix++) {
          const X = ix * CELL - s.x, Z = iz * CELL - s.z, lx = X * c + Z * sn, lz = -X * sn + Z * c;
          if (lz < 1 || lz > L + 34 || Math.abs(lx) > 12) continue;
          const i = iz * V + ix, k = (1 - sm(7, 12, Math.abs(lx))) * (1 - sm(L + 12, L + 34, lz)), tgt = lerp(H[i], lerp(0.4, -deep, sm(1, 11, lz)), k);
          if (tgt < H[i]) H[i] = tgt;
          if (H[i] < 0.6 && W[i] < 0) W[i] = 0;
        }
      }
    }

    // (Camp Halyard's own map has no roads, bridges or anything else out in the country: all of 2 and 3 is skipped)
    let bridges = [];                                                         // (counted at the end, so kept outside)
    if (!(w.opts && w.opts.halyard)) {
    // ---- 2. roads and footpaths: cheapest routes over a 16 m grid, avoiding steep ground and water
    const n2 = CN * CN, H16 = new Float32Array(n2), wetC = new Uint8Array(n2), roadC = new Uint8Array(n2), avoid = new Float32Array(n2);
    for (let cz = 0; cz < CN; cz++) for (let cx = 0; cx < CN; cx++) {
      const vx = cx * CS, vz = cz * CS, c = cz * CN + cx; let wet = 0;
      H16[c] = (H[(vz + 1) * V + vx + 1] + H[(vz + 1) * V + vx + 3] + H[(vz + 3) * V + vx + 1] + H[(vz + 3) * V + vx + 3] + H[(vz + 2) * V + vx + 2]) / 5;
      for (let dz = 0; dz <= CS; dz++) for (let dx = 0; dx <= CS; dx++) { const i = (vz + dz) * V + vx + dx; if (W[i] > H[i] + 0.03) wet = 1; }
      wetC[c] = wet;
    }
    for (const s of w.sites) {
      const cr = Math.ceil(s.r / CM), cx0 = (s.x / CM) | 0, cz0 = (s.z / CM) | 0;
      for (let dz = -cr; dz <= cr; dz++) for (let dx = -cr; dx <= cr; dx++) { const cx = cx0 + dx, cz = cz0 + dz; if (cx >= 0 && cz >= 0 && cx < CN && cz < CN) avoid[cz * CN + cx] = 12; }
    }
    const gs = new Float32Array(n2), from = new Int32Array(n2), done = new Uint8Array(n2), heap = new Int32Array(n2 * 8), heapK = new Float32Array(n2 * 8);
    let hn = 0;
    const push = (c, k) => { let i = hn++; heap[i] = c; heapK[i] = k; while (i > 0) { const p = (i - 1) >> 1; if (heapK[p] <= heapK[i]) break; const t = heap[p]; heap[p] = heap[i]; heap[i] = t; const u = heapK[p]; heapK[p] = heapK[i]; heapK[i] = u; i = p; } };
    const pop = () => {
      const top = heap[0]; hn--;
      if (hn > 0) {
        heap[0] = heap[hn]; heapK[0] = heapK[hn]; let i = 0;
        for (;;) { const l = 2 * i + 1, rr = l + 1; let m = i; if (l < hn && heapK[l] < heapK[m]) m = l; if (rr < hn && heapK[rr] < heapK[m]) m = rr; if (m === i) break; const t = heap[m]; heap[m] = heap[i]; heap[i] = t; const u = heapK[m]; heapK[m] = heapK[i]; heapK[i] = u; i = m; }
      }
      return top;
    };
    const cellOf = (x, z) => clamp((z / CM) | 0, 2, CN - 3) * CN + clamp((x / CM) | 0, 2, CN - 3);
    function route(a, b, kind) {
      gs.fill(Infinity); done.fill(0); hn = 0; gs[a] = 0; push(a, 0);
      const bx = b % CN, bz = (b / CN) | 0;
      while (hn > 0) {
        const c = pop(); if (done[c]) continue; done[c] = 1; if (c === b) break;
        const cx = c % CN, cz = (c / CN) | 0;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const nx = cx + dx, nz = cz + dz; if (nx < 1 || nz < 1 || nx >= CN - 1 || nz >= CN - 1) continue;
          const n = nz * CN + nx; if (done[n] || (w.hasCoast && H16[n] < 0.2)) continue;
          const dist = dx && dz ? 1.414 : 1, sl = Math.abs(H16[n] - H16[c]) / (dist * CM);
          let k = 1 + (sl / 0.10) * (sl / 0.10); if (sl > 0.5) k *= 8;
          if (roadC[n] === 2) k *= 0.3; else if (roadC[n] === 1) k *= 0.6;
          const ng = gs[c] + dist * k + avoid[n] + (wetC[n] ? 30 : 0);
          if (ng < gs[n]) { gs[n] = ng; from[n] = c; push(n, ng + 0.3 * Math.hypot(nx - bx, nz - bz)); }
        }
      }
      if (!done[b]) return null;
      const cells = []; for (let c = b; c !== a; c = from[c]) cells.push(c); cells.push(a); cells.reverse();
      for (const c of cells) if (roadC[c] < (kind ? 1 : 2)) roadC[c] = kind ? 1 : 2;
      return cells;
    }
    const bridgeSeen = new Set();
    function lay(cells, kind, sa, sb) {
      if (!cells || cells.length < 2) return;
      let pts = cells.map(c => [(c % CN + 0.5) * CM, (((c / CN) | 0) + 0.5) * CM]);
      // Water crossings become bridges between the last dry cell on each bank.
      for (let i = 1; i < cells.length - 1; i++) {
        if (!wetC[cells[i]]) continue;
        let j = i; while (j < cells.length - 1 && wetC[cells[j]]) j++;
        if (!wetC[cells[i - 1]] && !wetC[cells[j]] && !bridgeSeen.has(cells[i])) { bridgeSeen.add(cells[i]); bridges.push({ ax: pts[i - 1][0], az: pts[i - 1][1], bx: pts[j][0], bz: pts[j][1], kind, i }); }
        i = j;
      }
      if (sa) pts[0] = [sa.x, sa.z]; if (sb) pts[pts.length - 1] = [sb.x, sb.z];
      for (let it = 0; it < 2; it++) {
        const q = [pts[0]];
        for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
        q.push(pts[pts.length - 1]); pts = q;
      }
      let hs = pts.map(p => hAt(p[0], p[1]));
      for (let it = 0; it < 3; it++) { const q = hs.slice(); for (let i = 2; i < hs.length - 2; i++) q[i] = (hs[i - 2] + hs[i - 1] + hs[i] + hs[i + 1] + hs[i + 2]) / 5; hs = q; }
      const hw = kind ? 1.2 : 3.0;
      for (let s = 0; s < pts.length - 1; s++) {
        const ax = pts[s][0], az = pts[s][1], ex = pts[s + 1][0] - ax, ez = pts[s + 1][1] - az, len2 = ex * ex + ez * ez || 1, rad = hw + 5.5;
        const x0 = Math.max(0, Math.floor((Math.min(ax, ax + ex) - rad) / CELL)), x1 = Math.min(V - 1, Math.ceil((Math.max(ax, ax + ex) + rad) / CELL));
        const z0 = Math.max(0, Math.floor((Math.min(az, az + ez) - rad) / CELL)), z1 = Math.min(V - 1, Math.ceil((Math.max(az, az + ez) + rad) / CELL));
        for (let vz = z0; vz <= z1; vz++) for (let vx = x0; vx <= x1; vx++) {
          const qx = vx * CELL, qz = vz * CELL, t = clamp(((qx - ax) * ex + (qz - az) * ez) / len2, 0, 1);
          const d = Math.hypot(qx - ax - ex * t, qz - az - ez * t); if (d > rad) continue;
          const i = vz * V + vx, m = 255 * (1 - sm(hw - 0.5, hw + 2.5, d)) * (kind ? 0.75 : 1);
          if (m > roadMask[i]) roadMask[i] = m;
          const cv = kind ? m * 0.35 : m; if (cv > clear[i]) clear[i] = cv;
          if (!kind && W[i] < -1000) H[i] = lerp(lerp(hs[s], hs[s + 1], t), H[i], sm(hw, hw + 5, d));
        }
      }
      w.roads.push({ pts, kind });
    }
    // (a set map: only the tracks it lists are laid, each between the two places or points given)
    if (only) for (const t of (w.opts && w.opts.tracks) || []) { const a = endOf(t[0]), b = endOf(t[1]), kind = t[2] ? 1 : 0; if (a && b) lay(route(cellOf(a.x, a.z), cellOf(b.x, b.z), kind), kind, a, b); }
    else {
    // Main roads join the compound, the villages and two points where the road leaves the region.
    const mains = []; if (compound) mains.push(compound); for (const v of villages) mains.push(v); for (const t of w.sites) if (t.type === 'town') mains.push(t);
    for (let k = 0, made = 0; k < 60 && made < 2; k++) {
      const e0 = Math.max(40, G.M0 - 400), e1 = G.WORLD - e0, side = (r() * 4) | 0, t = 0.2 + r() * 0.6, ac = G.M0 + t * (G.M1 - G.M0);
      const x = side === 0 ? e0 : side === 1 ? e1 : ac, z = side === 2 ? e0 : side === 3 ? e1 : ac;
      if (w.waterAt(x, z) > hAt(x, z) - 0.3 || w.slopeAt(x, z) > 0.4 || mains.some(m => m.exit && m.side === side)) continue;
      mains.push({ x, z, exit: true, side }); made++;
    }
    const linked = [mains[0]], rest = mains.slice(1);
    while (linked.length && rest.length) {
      let bi = 0, bj = 0, bd = 1e9;
      for (let i = 0; i < linked.length; i++) for (let j = 0; j < rest.length; j++) { const d = Math.hypot(linked[i].x - rest[j].x, linked[i].z - rest[j].z); if (d < bd) { bd = d; bi = i; bj = j; } }
      const a = linked[bi], b = rest.splice(bj, 1)[0];
      lay(route(cellOf(a.x, a.z), cellOf(b.x, b.z), 0), 0, a.exit ? null : a, b.exit ? null : b);
      linked.push(b);
    }
    const minor = masts.concat(towers, camps, ruins, cabins, farms, depots, w.sites.filter(s => s.type === 'airfield' || s.type === 'factory' || s.type === 'harbour'));
    if (mains.length) for (const s of minor) {
      let best = mains[0], bd = 1e9; for (const m of mains) { const d = Math.hypot(m.x - s.x, m.z - s.z); if (d < bd) { bd = d; best = m; } }
      lay(route(cellOf(s.x, s.z), cellOf(best.x, best.z), 1), 1, s, null);
    }
    }

    // ---- 3. bridges, checkpoints and docks follow from where the roads went
    for (const b of bridges) {
      const dx = b.bx - b.ax, dz = b.bz - b.az, len = Math.hypot(dx, dz), mx = (b.ax + b.bx) / 2, mz = (b.az + b.bz) / 2;
      const level = Math.max(hAt(b.ax, b.az), hAt(b.bx, b.bz), w.waterAt(mx, mz) + 1.4);
      // each end on a short level pad with a gentle ramp up to it, like the plots (the water itself is left alone)
      w.pad(b.ax, b.az, 4, 7, level - 0.25, true, true, lock); w.pad(b.bx, b.bz, 4, 7, level - 0.25, true, true, lock);
      // Main roads cross wide water on a raised bridge with room for a boat underneath: a stone arch in open country,
      // steel on concrete piers near a town or the compound.
      const wl = w.waterAt(mx, mz), raise = !b.kind && len > 12 ? Math.max(0, wl + 5 - level) : 0;
      const urban = w.sites.some(q => (q.type === 'town' || q.type === 'compound' || q.type === 'village' || q.type === 'airfield') && Math.hypot(q.x - mx, q.z - mz) < 1300);
      w.sites.push({ type: 'bridge', x: mx, z: mz, r: 3, rot: Math.atan2(-dx, dz), y: level - 0.4, len, kind: b.kind, biome: biomeAt(mx, mz), fixedY: true, crest: raise, style: urban ? 'steel' : 'arch' });
    }
    // (a set map has no checkpoints, roadblocks, shelters, roadside things or docks of its own finding)
    if (only) { w.rbSpots = []; if (w.opts.onRoads) w.opts.onRoads(w, { r, hAt, biomeAt, roads: w.roads }); }          // (a set map may still put things on its roads: checkpoints, wrecks)
    else {
    // (checkpoints, roadblocks and shelters keep back from the water: no plot on the lip of a river bank)
    const dryAround = (x, z, R) => { for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; for (const f of [0.5, 1]) { const px = x + Math.cos(a) * R * f, pz = z + Math.sin(a) * R * f; if (w.waterAt(px, pz) > hAt(px, pz) - 0.3) return false; } } return true; };
    const roadDir = (road, i) => { const a = road.pts[Math.max(0, i - 2)], b = road.pts[Math.min(road.pts.length - 1, i + 2)]; return Math.atan2(-(b[0] - a[0]), b[1] - a[1]); };
    const mainRoads = w.roads.filter(rd => rd.kind === 0);
    let cps = 0;
    for (let tries = 0; tries < 120 && cps < 3 && mainRoads.length; tries++) {
      const road = mainRoads[(r() * mainRoads.length) | 0], i = 6 + ((r() * Math.max(1, road.pts.length - 12)) | 0);
      if (road.pts.length < 30) continue;
      const p = road.pts[i]; let ok = w.survey(p[0], p[1], 9) < 4 && dryAround(p[0], p[1], 40);
      for (const s of w.sites) if (Math.hypot(s.x - p[0], s.z - p[1]) < (s.type === 'bridge' ? 40 : s.r + 110)) ok = false;
      // Prefer guarding the approach to the compound, then anywhere along the road.
      if (ok && cps === 0 && compound && tries < 40 && Math.hypot(compound.x - p[0], compound.z - p[1]) > 420) ok = false;
      if (!ok) continue;
      w.sites.push({ type: 'checkpoint', x: p[0], z: p[1], r: 11, rot: roadDir(road, i), y: 0, biome: biomeAt(p[0], p[1]), onRoad: true }); cps++;
    }
    // Roadblocks: a few already up on the main roads (more in the bigger later regions), and the spots where more go up
    // once the siren has sounded (a car drives out, parks across the road, and its crew hold it).
    {
      const T = w.tier || 1, want = T >= 3 ? 2 : 1, spots = 3; let made = 0; w.rbSpots = [];
      const okAt = (p, gap) => { if (w.survey(p[0], p[1], 7) > 3.5 || !dryAround(p[0], p[1], 36) || p[0] < G.M0 + 50 || p[1] < G.M0 + 50 || p[0] > G.M1 - 50 || p[1] > G.M1 - 50) return false; for (const s of w.sites) if (Math.hypot(s.x - p[0], s.z - p[1]) < (s.type === 'bridge' ? 40 : s.r + gap)) return false; for (const q of w.rbSpots) if (Math.hypot(q.x - p[0], q.z - p[1]) < 260) return false; return !compound || Math.hypot(compound.x - p[0], compound.z - p[1]) > 260; };
      for (let tries = 0; tries < 140 && (made < want || w.rbSpots.length < spots) && mainRoads.length; tries++) {
        const road = mainRoads[(r() * mainRoads.length) | 0]; if (road.pts.length < 30) continue;
        const i = 6 + ((r() * Math.max(1, road.pts.length - 12)) | 0), p = road.pts[i];
        if (made < want) { if (!okAt(p, 130)) continue; w.sites.push({ type: 'roadblock', x: p[0], z: p[1], r: 9, rot: roadDir(road, i), y: 0, biome: biomeAt(p[0], p[1]), onRoad: true }); made++; }
        else { if (!okAt(p, 90) || (compound && Math.hypot(compound.x - p[0], compound.z - p[1]) > 1300)) continue; w.rbSpots.push({ x: p[0], z: p[1], rot: roadDir(road, i) }); }
      }
    }
    // Roadside shelters stand a few steps back from a road or footpath, away from everything else.
    let stops = 0;
    for (let tries = 0; tries < 120 && stops < 2 && w.roads.length; tries++) {
      const road = w.roads[(r() * w.roads.length) | 0]; if (road.pts.length < 40) continue;
      const i = 10 + ((r() * (road.pts.length - 20)) | 0), p = road.pts[i], rot = roadDir(road, i), sd = r() < 0.5 ? -1 : 1, off = road.kind ? 5.5 : 8;
      const x = p[0] + Math.cos(rot) * off * sd, z = p[1] + Math.sin(rot) * off * sd;
      let ok = x > G.M0 + 60 && z > G.M0 + 60 && x < G.M1 - 60 && z < G.M1 - 60 && w.survey(x, z, 6) < 2.5 && dryAround(x, z, 30);
      for (const s of w.sites) if (Math.hypot(s.x - x, s.z - z) < s.r + 160) { ok = false; break; }
      if (!ok) continue;
      w.sites.push({ type: 'shelter', x, z, r: 5, rot: rot + (sd > 0 ? Math.PI / 2 : -Math.PI / 2), y: 0, biome: biomeAt(x, z), onRoad: true }); stops++;
    }
    // Fuel stops, wrecks, shrines, a crashed plane, radio towers, a lighthouse, ruins, power lines and meadows (decor.js).
    if (G.placeDecor) G.placeDecor(w, { r, hAt, roads: w.roads, mainRoads, roadDir, biomeAt, compound });
    let docks = 0;
    for (const s of villages.concat(cabins, camps)) {
      if (docks >= 2) break;
      let found = null;
      for (let d = s.r + 10; d < 330 && !found; d += 10) for (let k = 0; k < 16; k++) {
        const a = k / 16 * 6.283, dx = Math.sin(a), dz = -Math.cos(a), px = s.x + dx * d, pz = s.z + dz * d;
        const deep = (q) => w.waterAt(px + dx * q, pz + dz * q) - hAt(px + dx * q, pz + dz * q);
        if (deep(0) < -0.15 && deep(6) > 0.3 && deep(14) > 0.7 && deep(22) > 0.5 && w.slopeAt(px, pz) < 0.45) { found = { px, pz, dx, dz, wl: w.waterAt(px + dx * 14, pz + dz * 14) }; break; }
      }
      if (!found || nearest(found.px, found.pz) < 30) continue;
      const dk = { type: 'dock', x: found.px, z: found.pz, r: 6, rot: Math.atan2(-found.dx, found.dz), y: found.wl + 0.5, water: found.wl, biome: s.biome, fixedY: true };
      w.sites.push(dk); docks++;
      lay(route(cellOf(dk.x - found.dx * 8, dk.z - found.dz * 8), cellOf(s.x, s.z), 1), 1, null, s);
    }
    }

    }
    // ---- 3b. Halyard's forward base, a short flight outside the region: flat, dry, clear of the roads
    {
      let best = null, bs = 1e9; const rp = []; for (const rd of w.roads) for (let i = 0; i < rd.pts.length; i += 4) rp.push(rd.pts[i]);
      for (let k = 0; k < 700; k++) {
        const side = (r() * 4) | 0, t = 0.18 + r() * 0.64, d = 150 + r() * 220;
        const ac = G.M0 + t * (G.M1 - G.M0), x = side === 0 ? G.M0 - d : side === 1 ? G.M1 + d : ac, z = side === 2 ? G.M0 - d : side === 3 ? G.M1 + d : ac;
        if (!w.isLand(x, z, 0.25)) continue;
        let bad = false, rough = 0; const h0 = w.heightAt(x, z);
        if (w.hasCoast && h0 < 2.5) continue;
        for (let a = 0; a < 8 && !bad; a++) { const px = x + Math.cos(a * 0.785) * 55, pz = z + Math.sin(a * 0.785) * 55, h = w.heightAt(px, pz); if (w.waterAt(px, pz) > h - 0.3 || (w.hasCoast && h < 2)) bad = true; rough += Math.abs(h - h0); }
        for (const q of rp) if (Math.abs(q[0] - x) < 70 && Math.abs(q[1] - z) < 70) { bad = true; break; }
        if (!bad && rough < bs) { bs = rough; best = { x, z }; }
      }
      if (best && !only) w.sites.push({ type: 'base', x: best.x, z: best.z, r: 52, rot: Math.atan2(-(G.WORLD / 2 - best.x), G.WORLD / 2 - best.z), biome: biomeAt(best.x, best.z), fixedRot: true });
    }
    // ---- Camp Halyard's own map: the base alone, big, in the middle of open country. Nothing else is built.
    if (w.opts && w.opts.halyard) {
      const b = w.sites.find(s => s.type === 'base') || { type: 'base', biome: biomeAt(G.WORLD / 2, G.WORLD / 2) };
      // the base goes on the driest, gentlest ground near the middle: no water anywhere inside the fence or just outside it
      let hx = G.WORLD / 2, hz = G.WORLD / 2, hb = 1e9;
      for (let k = 0; k < 700; k++) {
        const x = G.WORLD / 2 + (r() - 0.5) * 2600, z = G.WORLD / 2 + (r() - 0.5) * 2600; let dry = true;
        for (let d = 0; d <= 190 && dry; d += 19) for (let a = 0; a < 16; a++) { const px = x + Math.cos(a * 0.3927) * d, pz = z + Math.sin(a * 0.3927) * d; if (w.waterAt(px, pz) > hAt(px, pz) - 0.4) { dry = false; break; } }
        if (!dry) continue; const sc = w.survey(x, z, 150) + Math.hypot(x - G.WORLD / 2, z - G.WORLD / 2) / 400; if (sc < hb) { hb = sc; hx = x; hz = z; }
      }
      Object.assign(b, { x: hx, z: hz, r: 150, rot: 0, big: true, fixedRot: true, onRoad: false });
      w.sites = [b]; w.roads = []; w.roadMask.fill(0);
    }
    // ---- 4. turn each site to face its road, level its ground and build it
    for (const s of w.sites) {
      if (s.onRoad || s.fixedY || s.fixedRot) continue;
      let best = null, bd = 1e9;
      for (const rd of w.roads) for (const p of rd.pts) { const d = Math.hypot(p[0] - s.x, p[1] - s.z); if (d > s.r * 0.9 && d < bd) { bd = d; best = p; } }
      if (best && bd < s.r + 60) s.rot = Math.atan2(-(best[0] - s.x), best[1] - s.z);
    }
    // Every plot is levelled before anything is built, and once levelled its ground is kept, so no site's bank can tilt
    // another's buildings: first the planned plots again at their own levels (the roads and rivers have been at the
    // ground since), then the places added since the plan (checkpoints, fuel stops, wrecks and so on).
    const padOf = s => s.pad || { R: padR(s), blend: s.type === 'compound' ? 14 : s.type === 'shelter' || s.type === 'hide' ? 4 : 8, keepVeg: s.type === 'ruins' };
    for (const pass of [1, 0]) for (const s of w.sites) { if (s.fixedY || !!s.pad !== !!pass) continue; const q = padOf(s); s.y = w.pad(s.x, s.z, q.R, q.blend, pass ? s.y : undefined, q.keepVeg, false, lock); }
    const B = new Builder(w); w.props = []; w.doors = []; w._under = []; w._floor = []; w._soft = []; w._round = []; w.events = []; w._B = B; w.cloth = [];
    for (const s of w.sites) {
      B.begin(s); BUILD[s.type](B, s); if (G.SITE_DECOR && G.SITE_DECOR[s.type]) G.SITE_DECOR[s.type](B, s); B.runLater();
      // Bounding sphere for culling.
      let rr = 0, top = s.y; const f = s.mb.f;
      for (let i = 0; i < s.mb.n; i++) { const d = Math.hypot(f[i * 4] - s.x, f[i * 4 + 2] - s.z); if (d > rr) rr = d; if (f[i * 4 + 1] > top) top = f[i * 4 + 1]; }
      s.br = rr + 2; s.top = top;
    }
    B.foot = null;                                                                   // (the notes of what stands where are only for building)

    // Locked doors (you pick them with F; the militia have keys): every door down into a bunker, about four in ten at
    // militia places, and three in ten village and town houses.
    { const HOST = { camp: 1, depot: 1, checkpoint: 1, compound: 1, roadblock: 1, airfield: 1, factory: 1, harbour: 1, dam: 1, town: 0.3, village: 0.3 };
      for (const p of w.doors) { const s = p.site, k = HOST[s.type] || 0; p.locked = !p.open && (p.y < (s.y || 0) - 1.2 || r() < (k === 1 ? 0.4 : k)); } }
    // ---- 5. collision lookup: every solid box listed under each 16 m cell it touches
    const S = w.solids = new Float32Array(B.solids), grid = w.solidGrid = new Map();
    { const M = w.smat = new Uint8Array(S.length >> 3); if (B.smat) for (let i = 0; i < M.length; i++) M[i] = B.smat[i] | 0; }   // (0.15) what each box is made of
    // No tree or bush grows through anything built: clear the plants from under every solid box and a step round it.
    const late = new Set(w._soft);                                                 // (those wait for G.harden)
    for (let o = 0; o < S.length; o += 8) {
      if (late.has(o)) continue;
      if (S[o + 7] < S[o + 6] + 0.25 && S[o + 2] > 6) continue;                    // (big flat slabs are the ground: already cleared)
      const c = Math.abs(S[o + 4]), sn = Math.abs(S[o + 5]), ex = S[o + 2] * c + S[o + 3] * sn + 1.5, ez = S[o + 2] * sn + S[o + 3] * c + 1.5;
      for (let vz = Math.max(0, Math.floor((S[o + 1] - ez) / CELL)); vz <= Math.min(V - 1, Math.ceil((S[o + 1] + ez) / CELL)); vz++)
        for (let vx = Math.max(0, Math.floor((S[o] - ex) / CELL)); vx <= Math.min(V - 1, Math.ceil((S[o] + ex) / CELL)); vx++) clear[vz * V + vx] = 255;
    }
    w.ladders = new Float32Array(B.ladders);
    for (let o = 0; o < S.length; o += 8) {
      if (late.has(o)) continue;
      const c = Math.abs(S[o + 4]), sn = Math.abs(S[o + 5]), ex = S[o + 2] * c + S[o + 3] * sn + 2.2, ez = S[o + 2] * sn + S[o + 3] * c + 2.2;
      const x0 = Math.max(0, ((S[o] - ex) / CM) | 0), x1 = Math.min(CN - 1, ((S[o] + ex) / CM) | 0), z0 = Math.max(0, ((S[o + 1] - ez) / CM) | 0), z1 = Math.min(CN - 1, ((S[o + 1] + ez) / CM) | 0);
      for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) { const k = cz * CN + cx; let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(o); }
    }
    // Which solids are special: glass (seen through), fences and crates (a vehicle goes through them), doors and anything
    // underground (ignored when the militia work out a route). And which prop each one belongs to.
    const flag = w.sflag = new Uint8Array(S.length / 8), propOf = w.propOf = new Map();
    // 1 glass (seen through), 2 driven through (wooden fences, crates), 4 doors, 32 fences you can see through, though not well.
    for (const p of w.props) { const bit = p.kind === 'glass' ? 1 : p.kind === 'door' ? 4 : p.kind === 'fence' ? 2 | 32 : p.kind === 'wire' ? 32 : p.kind === 'crate' ? 2 : 0; for (let o = p.s0; o < p.s1; o += 8) { propOf.set(o, p); flag[o >> 3] |= bit; } }
    for (const o of w._under) flag[o >> 3] |= 8;
    for (const o of w._floor) flag[o >> 3] |= 16;

                 // a slab that is the ground: you walk on it, not round it
    w.siteStats = { sites: w.sites.length, boxes: S.length / 8, ladders: w.ladders.length / 6, lights: w.lights.length, roads: w.roads.length, bridges: bridges.length };
  };

})(window.G);
