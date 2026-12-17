'use strict';
// Greyline - biome definitions: terrain shape, ground colours, vegetation and haze.
(function (G) {
  const { sm, lerp } = G;

  function terrace(v, step) {
    const k = v / step, f = Math.floor(k);
    return (f + sm(0.55, 0.95, k - f)) * step;
  }
  function mix(o, c, t) { o[0] += (c[0] - o[0]) * t; o[1] += (c[1] - o[1]) * t; o[2] += (c[2] - o[2]) * t; }

  const SNOW = [0.86, 0.88, 0.91], SAND = [0.76, 0.70, 0.54];
  const STRATA = [[0.70, 0.49, 0.34], [0.52, 0.31, 0.24], [0.62, 0.42, 0.29], [0.74, 0.58, 0.42]];

  // height(x, z, base, s, N): base is a shared large-scale noise (-1..1), s is how far into the coast band (0..1).
  // veg density is plants per 1000 m2; tree:1 entries thin out inside the biome's clearings (open).
  // grass density is tufts per m2.
  G.BIOMES = {
    plains: {
      id: 'plains', name: 'Plains', rain: 0.8, haze: [0.97, 0.99, 1.0], fogK: 1.0,
      pal: { g1: [0.40, 0.45, 0.26], g2: [0.52, 0.50, 0.30], lush: [0.33, 0.44, 0.24], lushK: 0.7, dirt: [0.50, 0.44, 0.30], dirtK: 0.55, rock: [0.42, 0.40, 0.37], r0: 0.6, r1: 1.0 },
      height(x, z, b, s, N) {
        const k = Math.max(0, N.b.n2(x / 520 + 3.9, z / 520 + 27.1) - 0.4);
        return 42 + b * 14 + N.a.fbm(x / 300 + 11.3, z / 300 + 4.1, 4) * 9 + k * k * 110 + N.b.n2(x / 70, z / 70) * 1.2;
      },
      veg: [
        { t: 'oak', d: 0.9, sc: [0.8, 1.6], cl: [1 / 120, 0.2, 0.6] },
        { t: 'birch', d: 0.5, sc: [0.8, 1.4], cl: [1 / 150, 0.3, 0.6] },
        { t: 'bush', d: 1.4, sc: [0.6, 1.4] },
        { t: 'rock', d: 0.3, sc: [0.6, 1.6], sMax: 1.4 },
        { t: 'boulder', d: 0.05, sc: [0.6, 1.3], sMax: 1.2 }
      ],
      grass: { d: 0.46, h: 0.55, c: [0.47, 0.51, 0.29] }
    },
    forest: {
      id: 'forest', name: 'Forest', rain: 1.0, haze: [0.93, 1.0, 0.95], fogK: 1.15,
      pal: { g1: [0.24, 0.33, 0.20], g2: [0.33, 0.38, 0.22], lush: [0.22, 0.35, 0.20], lushK: 0.6, dirt: [0.34, 0.29, 0.20], dirtK: 0.6, rock: [0.36, 0.36, 0.34], r0: 0.65, r1: 1.05 },
      open: [1 / 330, -0.6, -0.3],
      height(x, z, b, s, N) {
        const crag = N.b.ridged(x / 300 + 5.1, z / 300 + 7.7, 3);
        return 52 + b * 16 + N.a.fbm(x / 380 + 31.7, z / 380 + 2.9, 5) * 20
          + crag * crag * crag * 8 * sm(0.0, 0.5, N.a.n2(x / 900 + 1.2, z / 900 + 66.6)) + N.b.n2(x / 45, z / 45) * 1.5;
      },
      veg: [
        { t: 'oak', d: 8, sc: [0.8, 1.7], cl: [1 / 260, -0.3, 0.05], tree: 1 },
        { t: 'pine', d: 5, sc: [0.8, 1.6], cl: [1 / 200, -0.05, 0.35], tree: 1 },
        { t: 'birch', d: 3, sc: [0.8, 1.4], cl: [1 / 170, 0.1, 0.5], tree: 1 },
        { t: 'bush', d: 5, sc: [0.6, 1.3], tint: [0.85, 0.95, 0.85] },
        { t: 'fern', d: 5, sc: [0.7, 1.3] },
        { t: 'log', d: 0.5, sc: [0.7, 1.3] },
        { t: 'rock', d: 0.5, sc: [0.6, 1.6], sMax: 1.4 },
        { t: 'boulder', d: 0.14, sc: [0.6, 1.4], sMax: 1.2 }
      ],
      grass: { d: 0.17, h: 0.45, c: [0.31, 0.41, 0.23] }
    },
    savannah: {
      id: 'savannah', name: 'Savannah', rain: 0.45, haze: [1.04, 0.99, 0.88], fogK: 0.95,
      pal: { g1: [0.66, 0.57, 0.33], g2: [0.56, 0.51, 0.29], lush: [0.42, 0.47, 0.26], lushK: 0.85, dirt: [0.60, 0.45, 0.30], dirtK: 0.6, rock: [0.50, 0.42, 0.34], r0: 0.55, r1: 0.95 },
      height(x, z, b, s, N) {
        const k = Math.max(0, N.b.n2(x / 260 + 77.7, z / 260 + 12.1) - 0.62);
        return 46 + b * 10 + N.a.fbm(x / 450 + 57.3, z / 450 + 8.4, 4) * 9 + k * k * 140 + N.b.n2(x / 60, z / 60) * 0.8;
      },
      veg: [
        { t: 'acacia', d: 0.8, sc: [0.8, 1.5] },
        { t: 'baobab', d: 0.03, sc: [0.9, 1.3] },
        { t: 'dryBush', d: 1.6, sc: [0.7, 1.4] },
        { t: 'bush', d: 0.35, sc: [0.6, 1.1], tint: [1.25, 1.1, 0.8] },
        { t: 'mound', d: 0.22, sc: [0.6, 1.5] },
        { t: 'rock', d: 0.4, sc: [0.6, 1.6], tint: [1.1, 1.0, 0.88], sMax: 1.4 },
        { t: 'boulder', d: 0.1, sc: [0.6, 1.4], tint: [1.1, 1.0, 0.88], sMax: 1.2 }
      ],
      grass: { d: 0.38, h: 0.95, c: [0.70, 0.61, 0.35] }
    },
    desert: {
      id: 'desert', name: 'Desert', rain: 0.08, haze: [1.06, 0.98, 0.86], fogK: 0.9,
      pal: { g1: [0.80, 0.68, 0.47], g2: [0.72, 0.59, 0.40], lush: [0.50, 0.50, 0.30], lushK: 0.9, dirt: [0.64, 0.54, 0.40], dirtK: 0.5, rock: [0.58, 0.46, 0.36], r0: 0.75, r1: 1.1 },
      height(x, z, b, s, N) {
        const wx = x + N.b.n2(x / 600 + 5.5, z / 600 + 1.1) * 180;
        const d = 1 - Math.abs(N.a.n2(wx / 190 + 91.3, z / 420 + 6.6));
        const field = sm(-0.2, 0.3, N.b.n2(x / 900 + 13.7, z / 900 + 44.2));
        const k = Math.max(0, N.b.n2(x / 300 + 19.9, z / 300 + 70.3) - 0.66);
        return 40 + b * 14 + d * d * 16 * field + N.a.fbm(x / 350 + 3.1, z / 350 + 9.9, 3) * 6 + k * k * 150;
      },
      veg: [
        { t: 'cactus', d: 0.5, sc: [0.7, 1.4] },
        { t: 'dryBush', d: 0.8, sc: [0.6, 1.2] },
        { t: 'rock', d: 0.5, sc: [0.6, 1.8], tint: [1.2, 1.05, 0.85], sMax: 1.4 },
        { t: 'boulder', d: 0.12, sc: [0.6, 1.4], tint: [1.2, 1.05, 0.85], sMax: 1.2 },
        { t: 'deadTree', d: 0.05, sc: [0.8, 1.3] },
        { t: 'palm', d: 5, sc: [0.8, 1.3], wet: 1 },
        { t: 'bush', d: 4, sc: [0.6, 1.2], wet: 1 }
      ],
      grass: { d: 0.02, h: 0.4, c: [0.62, 0.56, 0.36] }
    },
    snow: {
      id: 'snow', name: 'Snowy Mountains', rain: 1.0, haze: [0.95, 0.98, 1.05], fogK: 1.1,
      pal: { g1: [0.46, 0.47, 0.40], g2: [0.38, 0.42, 0.33], lush: [0.36, 0.42, 0.32], lushK: 0.4, dirt: [0.40, 0.39, 0.36], dirtK: 0.6, rock: [0.34, 0.35, 0.37], r0: 0.7, r1: 1.1 },
      // Separate massifs with broad valleys between them, rather than one even maze of ridges.
      height(x, z, b, s, N) {
        const wx = x + N.b.n2(x / 700 + 3.1, z / 700 + 8.8) * 160, wz = z + N.b.n2(x / 700 + 40.2, z / 700 + 1.5) * 160;
        const massif = sm(-0.35, 0.35, N.b.fbm(x / 1500 + 21.3, z / 1500 + 6.7, 2));
        const r = N.a.ridged(wx / 1000 + 7.7, wz / 1000 + 3.2, 5);
        return 92 + b * 30 + massif * Math.pow(r, 1.5) * 290 + (1 - massif) * (N.a.fbm(x / 340 + 9.1, z / 340 + 2.2, 4) * 26 + 14)
          + N.b.fbm(x / 120 + 4.4, z / 120, 3) * 7;
      },
      post(o, h, sl, n) {
        const amt = sm(125, 165, h + n * 18) * (1 - sm(0.75, 1.15, sl));
        mix(o, SNOW, amt);
      },
      veg: [
        { t: 'pineSnow', d: 6, sc: [0.8, 1.6], cl: [1 / 200, -0.2, 0.3], hMax: 190 },
        { t: 'rock', d: 1.0, sc: [0.6, 1.8], sMax: 1.5 },
        { t: 'boulder', d: 0.4, sc: [0.6, 1.5], sMax: 1.3 },
        { t: 'deadTree', d: 0.1, sc: [0.8, 1.2], hMax: 200 }
      ],
      grass: { d: 0.07, h: 0.3, c: [0.50, 0.50, 0.38], hMax: 135 }
    },
    jungle: {
      id: 'jungle', name: 'Jungle', rain: 1.0, haze: [0.88, 0.98, 0.90], fogK: 1.5,
      pal: { g1: [0.19, 0.31, 0.17], g2: [0.27, 0.33, 0.18], lush: [0.25, 0.29, 0.17], lushK: 0.8, dirt: [0.26, 0.23, 0.15], dirtK: 0.6, rock: [0.30, 0.32, 0.28], r0: 0.7, r1: 1.1 },
      open: [1 / 280, -0.7, -0.45],
      height(x, z, b, s, N) {
        const hill = sm(-0.15, 0.25, N.b.n2(x / 700 + 41.4, z / 700 + 23.8));
        return 30 + b * 8 * hill + N.a.fbm(x / 300 + 23.2, z / 300 + 61.1, 5) * 16 * hill
          + N.b.n2(x / 40, z / 40) * (0.4 + hill) + (1 - hill) * N.b.n2(x / 90 + 7.1, z / 90) * 1.4;
      },
      veg: [
        { t: 'jungleTree', d: 10, sc: [0.7, 1.5], cl: [1 / 250, -0.5, 0.0], water: 0.7, tree: 1 },
        { t: 'palm', d: 3, sc: [0.8, 1.4], tree: 1 },
        { t: 'fern', d: 13, sc: [0.8, 2.0] },
        { t: 'bush', d: 4, sc: [0.7, 1.5], tint: [0.7, 0.95, 0.75] },
        { t: 'log', d: 0.4, sc: [0.8, 1.5], tint: [0.8, 0.9, 0.75] },
        { t: 'reed', d: 10, sc: [0.8, 1.4], wet: 1, water: 0.5 },
        { t: 'rock', d: 0.3, sc: [0.6, 1.6], tint: [0.85, 0.95, 0.85], sMax: 1.4 }
      ],
      grass: { d: 0.22, h: 0.6, c: [0.25, 0.41, 0.21] }
    },
    badlands: {
      id: 'badlands', name: 'Badlands', rain: 0.2, haze: [1.05, 0.95, 0.86], fogK: 0.9,
      pal: { g1: [0.66, 0.46, 0.32], g2: [0.58, 0.39, 0.28], lush: [0.50, 0.44, 0.28], lushK: 0.8, dirt: [0.72, 0.56, 0.40], dirtK: 0.45, rock: [0.52, 0.31, 0.24], r0: 0.35, r1: 0.7 },
      noRock: true,
      height(x, z, b, s, N) {
        const m = N.a.fbm(x / 520 + 67.3, z / 520 + 15.5, 4) * 0.5 + 0.5;
        const wx = x + N.b.n2(x / 330 + 2.2, z / 330 + 9.4) * 140, wz = z + N.b.n2(x / 330 + 55.5, z / 330) * 140;
        const cv = Math.abs(N.a.n2(wx / 800 + 17.1, wz / 800 + 38.6));
        return 52 + b * 14 + terrace(m * 70, 12) - (1 - sm(0.0, 0.07, cv)) * 30 + N.b.n2(x / 55, z / 55) * 1.5;
      },
      post(o, h, sl, n) {
        const band = STRATA[(Math.floor((h + n * 3) / 6) % 4 + 4) % 4];
        mix(o, band, sm(0.35, 0.7, sl));
      },
      veg: [
        { t: 'rock', d: 1.4, sc: [0.6, 1.8], tint: [1.3, 0.9, 0.7], sMax: 1.5 },
        { t: 'boulder', d: 0.4, sc: [0.6, 1.5], tint: [1.3, 0.9, 0.7], sMax: 1.2 },
        { t: 'spire', d: 0.07, sc: [0.7, 1.4], sMax: 0.5 },
        { t: 'deadTree', d: 0.15, sc: [0.8, 1.3] },
        { t: 'dryBush', d: 1.0, sc: [0.6, 1.2] },
        { t: 'cactus', d: 0.15, sc: [0.7, 1.2] }
      ],
      grass: { d: 0.045, h: 0.4, c: [0.60, 0.50, 0.32] }
    },
    // Flooded lowland: a maze of knee-deep pools and channels between hummocks of reed and drowned trees.
    // The pools themselves are laid in world.js (_swampWater) once roads and sites are in place.
    swamp: {
      id: 'swamp', name: 'Swamp', rain: 1.3, haze: [0.90, 0.98, 0.90], fogK: 1.7, wetLevel: 6.2,
      pal: { g1: [0.27, 0.31, 0.19], g2: [0.33, 0.33, 0.20], lush: [0.24, 0.32, 0.18], lushK: 0.8, dirt: [0.30, 0.27, 0.18], dirtK: 0.7, rock: [0.32, 0.33, 0.29], r0: 0.7, r1: 1.1 },
      height(x, z, b, s, N) {
        const hum = Math.max(0, N.b.n2(x / 70 + 13.3, z / 70 + 41.1));
        return 5.6 + b * 2 + N.a.fbm(x / 260 + 71.1, z / 260 + 13.9, 4) * 1.6 + hum * hum * 2.6 + N.b.n2(x / 23, z / 23) * 0.35;
      },
      veg: [
        { t: 'jungleTree', d: 2.6, sc: [0.6, 1.1], cl: [1 / 160, -0.3, 0.2], water: 0.6, tree: 1, tint: [0.8, 0.85, 0.8] },
        { t: 'deadTree', d: 1.1, sc: [0.8, 1.4], water: 0.7 },
        { t: 'reed', d: 16, sc: [0.9, 1.6], water: 0.7 },
        { t: 'bush', d: 2.5, sc: [0.6, 1.2], tint: [0.75, 0.85, 0.7] },
        { t: 'log', d: 0.6, sc: [0.8, 1.4], tint: [0.7, 0.75, 0.65], water: 0.4 },
        { t: 'fern', d: 3, sc: [0.7, 1.3] }
      ],
      grass: { d: 0.34, h: 0.85, c: [0.36, 0.42, 0.24] }
    },
    // Frozen open ground: snow in drifts and patches, low scrub, a long way to see.
    tundra: {
      id: 'tundra', name: 'Tundra', rain: 0.6, snowy: 1, haze: [0.96, 1.0, 1.06], fogK: 1.05,
      pal: { g1: [0.55, 0.56, 0.50], g2: [0.47, 0.50, 0.44], lush: [0.42, 0.47, 0.38], lushK: 0.3, dirt: [0.47, 0.44, 0.40], dirtK: 0.5, rock: [0.40, 0.41, 0.42], r0: 0.5, r1: 0.9 },
      height(x, z, b, s, N) {
        return 56 + b * 10 + N.a.fbm(x / 650 + 17.7, z / 650 + 91.1, 4) * 9 + N.b.n2(x / 140 + 3.3, z / 140) * 1.6 + N.b.n2(x / 30, z / 30) * 0.3;
      },
      post(o, h, sl, n) { mix(o, SNOW, Math.min(0.92, 0.35 + sm(-0.35, 0.35, n) * 0.6) * (1 - sm(0.6, 1.0, sl))); },
      veg: [
        { t: 'dryBush', d: 0.9, sc: [0.5, 0.9], tint: [0.8, 0.85, 0.85] },
        { t: 'rock', d: 0.6, sc: [0.6, 1.6], sMax: 1.4 },
        { t: 'boulder', d: 0.18, sc: [0.6, 1.4], sMax: 1.2 },
        { t: 'pineSnow', d: 0.07, sc: [0.6, 1.1] }
      ],
      grass: { d: 0.1, h: 0.25, c: [0.60, 0.60, 0.50] }
    },
    // Hillsides cut into flat stepped fields, each a man's height above the last.
    terraces: {
      id: 'terraces', name: 'Terraced Farmland', rain: 1.1, haze: [0.95, 1.0, 0.96], fogK: 1.2,
      pal: { g1: [0.36, 0.50, 0.24], g2: [0.44, 0.54, 0.26], lush: [0.30, 0.48, 0.22], lushK: 0.6, dirt: [0.46, 0.38, 0.26], dirtK: 0.5, rock: [0.46, 0.40, 0.32], r0: 0.45, r1: 0.8 },
      height(x, z, b, s, N) {
        // Broad flat fields with a short steep bank between each and the next: steep enough to see and to climb.
        const hill = 30 + b * 16 + N.a.fbm(x / 480 + 61.3, z / 480 + 7.7, 4) * 55 + Math.max(0, N.b.n2(x / 900 + 1.9, z / 900 + 5.5)) * 40;
        const k = hill / 1.8, f = Math.floor(k);          // lower steps with a gentler bank, easy to walk and drive up
        return (f + sm(0.55, 1.0, k - f)) * 1.8 + N.b.n2(x / 50, z / 50) * 0.1;
      },
      // The fields are bright green, the stepped risers bare earth and stone.
      post(o, h, sl, n) { mix(o, [0.44, 0.36, 0.25], sm(0.35, 0.8, sl)); },
      veg: [
        { t: 'bush', d: 0.5, sc: [0.6, 1.2] },
        { t: 'oak', d: 0.3, sc: [0.8, 1.4], cl: [1 / 120, 0.2, 0.6], sMax: 0.3 },
        { t: 'palm', d: 0.15, sc: [0.8, 1.2], sMax: 0.3 },
        { t: 'rock', d: 0.2, sc: [0.5, 1.2], sMax: 1.4 }
      ],
      grass: { d: 0.55, h: 0.55, c: [0.46, 0.60, 0.28] }
    },
    coast: {
      id: 'coast', name: 'Coast & Wetlands', rain: 0.9, haze: [0.95, 1.0, 1.04], fogK: 1.1,
      pal: { g1: [0.44, 0.49, 0.31], g2: [0.52, 0.52, 0.34], lush: [0.36, 0.42, 0.27], lushK: 0.8, dirt: [0.56, 0.51, 0.37], dirtK: 0.5, rock: [0.44, 0.43, 0.41], r0: 0.6, r1: 1.0 },
      height(x, z, b, s, N) {
        const e0 = 14 + b * 7 + N.a.fbm(x / 260 + 87.1, z / 260 + 3.3, 4) * 9;
        const flat = sm(0.15, 0.5, N.b.n2(x / 620 + 71.2, z / 620 + 8.8));
        const land = lerp(e0, 1.3 + N.b.n2(x / 85 + 9.0, z / 85) * 0.9, flat * sm(0.12, 0.3, s));
        const sp = s + N.a.n2(x / 520 + 29.4, z / 520 + 61.7) * 0.07 + N.b.n2(x / 140, z / 140 + 33.0) * 0.012;
        const cliff = sm(0.3, 0.7, N.b.n2(x / 700 + 53.9, z / 700 + 17.2)) * (1 - flat);          // mostly sandy beaches, with rocky stretches
        const t = lerp(sm(0.26, 0.52, sp), sm(0.398, 0.41, sp), cliff);
        return lerp(land, -4 - sm(0.4, 0.75, sp) * 30, t);
      },
      post(o, h, sl, n) { mix(o, SAND, 1 - sm(1.8, 4.2, h + n * 0.6)); },
      // A cold northern shore: wind-bent pine and birch back from the water, scrub, rock and reeds. No palms.
      veg: [
        { t: 'pine', d: 0.6, sc: [0.7, 1.3], cl: [1 / 160, 0.0, 0.5], hMin: 4 },
        { t: 'birch', d: 0.5, sc: [0.7, 1.2], cl: [1 / 140, 0.1, 0.5], hMin: 5 },
        { t: 'bush', d: 1.6, sc: [0.6, 1.3], tint: [0.85, 0.92, 0.82] },
        { t: 'dryBush', d: 0.7, sc: [0.6, 1.1], tint: [0.82, 0.74, 0.8], hMin: 2.5 },
        { t: 'reed', d: 10, sc: [0.8, 1.4], wet: 1, water: 0.5 },
        { t: 'rock', d: 0.9, sc: [0.6, 1.8], sMax: 1.5 },
        { t: 'boulder', d: 0.14, sc: [0.6, 1.4], sMax: 1.2 }
      ],
      grass: { d: 0.30, h: 0.6, c: [0.50, 0.54, 0.33], hMin: 2.2 }
    },
    // Open moor: heather and rough grass over peat, grey rock breaking through on the tops, hardly a tree. Tundra's
    // shape without its snow. (Not in the list of neighbours below, so no seed picks it: a map asks for it by name.)
    moor: {
      id: 'moor', name: 'Moor', rain: 0.9, haze: [0.95, 0.99, 1.04], fogK: 1.2,
      pal: { g1: [0.37, 0.35, 0.24], g2: [0.41, 0.31, 0.33], lush: [0.30, 0.38, 0.22], lushK: 0.55, dirt: [0.27, 0.22, 0.17], dirtK: 0.6, rock: [0.40, 0.40, 0.42], r0: 0.5, r1: 0.9 },
      height(x, z, b, s, N) {
        const tor = Math.max(0, N.b.n2(x / 340 + 61.3, z / 340 + 27.9) - 0.55);
        return 56 + b * 10 + N.a.fbm(x / 650 + 17.7, z / 650 + 91.1, 4) * 11 + tor * tor * 90 + N.b.n2(x / 140 + 3.3, z / 140) * 1.8 + N.b.n2(x / 30, z / 30) * 0.3;
      },
      veg: [
        { t: 'dryBush', d: 2.6, sc: [0.5, 1.0], tint: [0.78, 0.62, 0.78] },          // heather
        { t: 'bush', d: 0.5, sc: [0.5, 1.0], tint: [0.85, 0.85, 0.7] },
        { t: 'rock', d: 0.9, sc: [0.6, 1.7], sMax: 1.4 },
        { t: 'boulder', d: 0.2, sc: [0.6, 1.4], sMax: 1.2 },
        { t: 'pine', d: 0.06, sc: [0.6, 1.0] },
        { t: 'deadTree', d: 0.04, sc: [0.7, 1.1] },
        { t: 'reed', d: 6, sc: [0.7, 1.2], wet: 1, water: 0.4 }
      ],
      grass: { d: 0.22, h: 0.35, c: [0.46, 0.43, 0.30] }
    }
  };

  // Ground colour for one biome. o is rgb 0..1.
  // sl = slope (rise/run), n = noise -1..1, m = moisture 0..1, d = second noise -1..1 used for bare-earth patches.
  G.biomeColor = function (B, o, h, sl, n, m, d) {
    const p = B.pal, t = n * 0.5 + 0.5;
    o[0] = p.g1[0] + (p.g2[0] - p.g1[0]) * t; o[1] = p.g1[1] + (p.g2[1] - p.g1[1]) * t; o[2] = p.g1[2] + (p.g2[2] - p.g1[2]) * t;
    mix(o, p.dirt, sm(0.2, 0.6, d) * p.dirtK * (1 - sm(0.2, 0.6, m)));
    mix(o, p.lush, sm(0.2, 0.7, m) * p.lushK);
    if (!B.noRock) mix(o, p.rock, sm(p.r0, p.r1, sl));
    if (B.post) B.post(o, h, sl, n);
  };

  // Which biomes can sit next to each other on a map.
  const ADJ = {
    // (the Snowy Mountains are no longer generated: high country with nothing up there, and awkward places to put things)
    forest: ['plains', 'jungle', 'coast', 'tundra', 'terraces'],
    plains: ['forest', 'savannah', 'coast', 'tundra', 'terraces'],
    savannah: ['plains', 'desert', 'badlands', 'jungle'],
    desert: ['savannah', 'badlands', 'coast'],
    jungle: ['forest', 'savannah', 'coast', 'terraces'],
    badlands: ['desert', 'savannah'],
    coast: ['forest', 'plains', 'jungle', 'desert'],
    // (swamp is no longer generated: it trapped boats and cars)
    tundra: ['plains', 'forest'],
    terraces: ['forest', 'jungle', 'plains']
  };

  // Pick 2-3 neighbouring biomes for a seed. Coast, if present, always ends up last (it borders the sea).
  G.pickChain = function (seed) {
    const r = G.rng(seed ^ 0x9E3779B9), ids = Object.keys(ADJ);
    let chain = [ids[(r() * ids.length) | 0]];
    const n = r() < 0.65 ? 3 : 2;
    while (chain.length < n) {
      const opts = ADJ[chain[chain.length - 1]].filter(b => chain.indexOf(b) < 0);
      if (!opts.length) break;
      chain.push(opts[(r() * opts.length) | 0]);
    }
    if (chain.length === 3 && chain[1] === 'coast') {
      chain = ADJ[chain[0]].indexOf(chain[2]) >= 0 ? [chain[2], chain[0], 'coast'] : [chain[0], 'coast'];
    }
    if (chain[0] === 'coast') chain.reverse();
    return chain;
  };
})(window.G);
