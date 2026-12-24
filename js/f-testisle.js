'use strict';
// Greyline, Forgotten - (0.18.1) the Test Island, in dev mode only.
// A flat island of its own raised out of the open sea off the north-west corner, far from Haldrey: a concrete pad with
// one of every land vehicle in a row, a cove with a stone pier and the boats, and a dirt loop round the island with
// rolling bumps, a long steep hill, a side slope, a mud stretch, a ford (shallow on the inside, deep on the outside)
// and two jumps. Dev mode starts you there; T takes you back and puts every test vehicle back, mended and full.
// The ground it changes is kept and put back as it was when a game starts out of dev mode, so a normal game (and every
// save) never sees it. Nothing is built on it: buildings are fixed when the island is made, at load.
(function (G) {
  const F = G.F, V = G.V, CELL = G.CELL, { clamp, sm } = G;
  const lerp = (a, b, t) => a + (b - a) * t, NOWATER = -1e4;
  const CX = 1000, CZ = 1000, RX = 420, RZ = 300, PL = 4;                      // the middle, the size, the height of the land
  const IX0 = Math.floor((CX - RX * 1.32) / CELL), IX1 = Math.ceil((CX + RX * 1.32) / CELL), IZ0 = Math.floor((CZ - RZ * 1.32) / CELL), IZ1 = Math.ceil((CZ + RZ * 1.32) / CELL);
  const NX = IX1 - IX0 + 1, NZ = IZ1 - IZ0 + 1;
  // (the trail is painted here, not marked as road: on a road the wheels grip like tarmac, and this is for going off it)
  // the loop: an ellipse whose south point (a = 0) is just north of the pad; a runs east, north, west
  const TR = { cz: -60, rx: 330, rz: 172 }, NP = 900;
  const LAND = ['quad', 'ebike', 'bike', 'buggy', 'car', 'wagon', 'muscle', 'mudder', 'camper', 'duck', 'scout', 'pickup', 'truck', 'tractor', 'armour', 'apc'], BOATS = ['jetski', 'rib', 'skiff', 'speedboat'];
  const T = F.testIsle = { made: false, vehs: [], spawn: { x: CX, z: CZ + 98, yaw: Math.PI } };
  let orig = null, mud = null, pad = null, dirt = null;

  const trailPt = a => { const t = a * 6.2832; return [TR.rx * Math.sin(t), TR.cz + TR.rz * Math.cos(t)]; };
  const ridge = (lx, lz, cx, cz, h, ra, rb, ang) => {          // a smooth mound, ra along ang, rb across
    const dx = lx - cx, dz = lz - cz, c = Math.cos(ang), s = Math.sin(ang), d = Math.hypot((dx * c + dz * s) / ra, (-dx * s + dz * c) / rb);
    return d >= 1 ? 0 : h * Math.cos(d * 1.5708) ** 2;
  };

  // ---------------------------------------------------------------- the ground
  function shape(w) {
    const H = w.H, W = w.W;
    // where every ground point is on the loop: nearest point, how far along it, how far off it (outward is plus)
    const dist = new Float32Array(NX * NZ).fill(1e9), par = new Float32Array(NX * NZ), arc = new Float32Array(NX * NZ), off = new Float32Array(NX * NZ);
    const pts = []; let s = 0;
    for (let k = 0; k <= NP; k++) { const p = trailPt(k / NP); if (k) s += Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]); pts.push([p[0], p[1], s]); }
    const arcAt = a => pts[Math.round(a * NP)][2];
    for (let k = 0; k < NP; k++) {
      const [px, pz, ps] = pts[k], a = k / NP, nx = px / (TR.rx * TR.rx), nz = (pz - TR.cz) / (TR.rz * TR.rz), nl = Math.hypot(nx, nz);
      const gx = Math.round((CX + px) / CELL) - IX0, gz = Math.round((CZ + pz) / CELL) - IZ0;
      for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) {
        const x = gx + dx, z = gz + dz; if (x < 0 || z < 0 || x >= NX || z >= NZ) continue;
        const j = z * NX + x, lx = (IX0 + x) * CELL - CX, lz = (IZ0 + z) * CELL - CZ, d = Math.hypot(lx - px, lz - pz);
        if (d < dist[j]) { dist[j] = d; par[j] = a; arc[j] = ps; off[j] = ((lx - px) * nx + (lz - pz) * nz) / nl; }
      }
    }
    const hill = trailPt(0.3), side = trailPt(0.51), fordP = trailPt(0.74), fordQ = trailPt(0.741), jumps = [arcAt(0.84), arcAt(0.89)];
    const ft = [fordQ[0] - fordP[0], fordQ[1] - fordP[1]], fl = Math.hypot(ft[0], ft[1]); ft[0] /= fl; ft[1] /= fl;
    const fn = [ft[1], -ft[0]]; if (fn[0] * fordP[0] / TR.rx ** 2 + fn[1] * (fordP[1] - TR.cz) / TR.rz ** 2 < 0) { fn[0] = -fn[0]; fn[1] = -fn[1]; }
    const FL = PL - 0.12;                                                       // the ford's water level
    mud = new Uint8Array(NX * NZ); pad = new Uint8Array(NX * NZ); dirt = new Uint8Array(NX * NZ);
    for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) {
      const j = z * NX + x, i = (IZ0 + z) * V + IX0 + x, lx = (IX0 + x) * CELL - CX, lz = (IZ0 + z) * CELL - CZ, e = Math.hypot(lx / RX, lz / RZ);
      if (e > 1.3) continue;
      let h = PL + 1.1 * Math.sin(lx / 41 + 1) * Math.sin(lz / 33) * (1 - sm(0.7, 0.9, e)), wv = NOWATER;
      // the pad, dead flat
      const dp = Math.max(Math.abs(lx) - 72, Math.abs(lz - 140) - 17); h = lerp(PL, h, sm(0, 14, dp)); if (dp < 0) pad[j] = 1; if (dp < 6) w.clear[i] = 255;
      // the long steep hill the loop goes over, and the mound beside it on the north side that tilts the trail
      h += ridge(lx, lz, hill[0], hill[1], 26, 100, 100, 0) + ridge(lx, lz, side[0], side[1] + 16, 8, 75, 24, 0);
      // the loop's own features
      const d = dist[j], a = par[j], band = 1 - sm(4, 9, d), env = (a0, a1) => sm(a0, a0 + 0.015, a) * (1 - sm(a1 - 0.015, a1, a));
      if (d < 14) {
        h += 1.1 * Math.sin(arc[j] / 24 * 6.2832) * band * env(0.07, 0.2);                      // rolling bumps
        const m = env(0.58, 0.69); h -= 0.35 * band * m; if (m > 0) mud[j] = Math.round(255 * m * (1 - sm(5, 8, d)));
        for (const s0 of jumps) { const ds = arc[j] - s0; if (ds > -12 && ds < 0) h += 2.6 * (ds + 12) / 12 * (1 - sm(4.5, 7, d)); }
        dirt[j] = Math.round(255 * (1 - sm(3, 6.5, d))); if (d < 10) w.clear[i] = 255;
      }
      // the ford: an oval of still water across the loop, 0.3 m deep on the inside of the bend and 1.5 m on the outside
      { const dx = lx - fordP[0], dz = lz - fordP[1], al = dx * ft[0] + dz * ft[1], ac = dx * fn[0] + dz * fn[1], q = Math.hypot(al / 14, ac / 24);
        if (q < 1.7) { h = lerp(PL, h, sm(1, 1.7, q)); w.clear[i] = 255; }
        if (q < 1) { h = FL - lerp(0.3, 1.5, clamp((ac + 24) / 48, 0, 1)) * (1 - sm(0.7, 1, q)); wv = FL; } }
      // the coast, then the sea floor as it was
      h = lerp(h, -8, sm(0.88, 1.12, e));
      // the cove on the south side, open to the sea, and the stone pier down the middle of it
      const dc = Math.max(Math.abs(lx) - 36, 168 - lz);
      if (dc < 8) { h = dc < 0 ? Math.min(h, lerp(-3.5, 1.5, sm(-12, 0, dc))) : Math.min(h, lerp(1.5, h, dc / 8)); w.clear[i] = 255; }
      if (Math.abs(lx) < 4.5 && lz > 160 && lz < 198) h = Math.max(h, 2.0);
      h = lerp(h, orig.H[j], sm(1.12, 1.3, e));
      H[i] = h; W[i] = wv !== NOWATER ? wv : h < 0.6 ? 0 : NOWATER; w.wet[i] = W[i] > h + 0.03 ? 1 : 0;
    }
  }

  // The map picture over the island, painted as world.js paints the whole map.
  G.paintMapPatch = function (w, IX0, IX1, IZ0, IZ1) {
    const cv = w.mapCanvas; if (!cv) return;
    const n = cv.width, k = G.SIZE / n, H = w.H, col = [0, 0, 0], px0 = Math.floor(IX0 / k), px1 = Math.ceil(IX1 / k), py0 = Math.floor(IZ0 / k), py1 = Math.ceil(IZ1 / k);
    const ctx = cv.getContext('2d'), img = ctx.getImageData(px0, py0, px1 - px0 + 1, py1 - py0 + 1), d = img.data;
    for (let py = py0; py <= py1; py++) for (let px = px0; px <= px1; px++) {
      const ix = clamp(Math.round(px * k), 1, V - 2), iz = clamp(Math.round(py * k), 1, V - 2), i = iz * V + ix; let r, g, b;
      if (w.wet[i] || w.wet[i + 1] || w.wet[i + V]) { r = 92; g = 116; b = 124; }
      else { w.groundColor(ix, iz, col); const sh = 1 + clamp(((H[i + 1] - H[i - 1]) + (H[i + V] - H[i - V])) / (2 * CELL) * 0.55, -0.4, 0.4); r = col[0] * sh; g = col[1] * sh; b = col[2] * sh; }
      const o = ((py - py0) * (px1 - px0 + 1) + px - px0) * 4; d[o] = r * 0.8 + 196 * 0.2; d[o + 1] = g * 0.8 + 186 * 0.2; d[o + 2] = b * 0.8 + 158 * 0.2; d[o + 3] = 255;
    }
    ctx.putImageData(img, px0, py0);
  };

  const KEEP = ['H', 'W', 'wet', 'clear'];
  function settle(w) { w._shore = null; w._chunkBounds(); if (F.chunks) F.chunks.disposeAll(); G.paintMapPatch(w, IX0, IX1, IZ0, IZ1); if (F.mapDirty) F.mapDirty(); }
  function make(w) {
    if (T.made) return;
    if (!orig) { orig = {}; for (const key of KEEP) { const a = new w[key].constructor(NX * NZ); for (let z = 0; z < NZ; z++) a.set(w[key].subarray((IZ0 + z) * V + IX0, (IZ0 + z) * V + IX0 + NX), z * NX); orig[key] = a; } }
    shape(w); T.made = true;
    // mud: darker ground, and drag at the wheels (vehicles-drive.js asks w.mudAt)
    w.mudAt = (x, z) => { const gx = Math.round(x / CELL) - IX0, gz = Math.round(z / CELL) - IZ0; return gx < 0 || gz < 0 || gx >= NX || gz >= NZ ? 0 : mud[gz * NX + gx] / 255; };
    const gc = G.World.prototype.groundColor;
    w.groundColor = function (ix, iz, out) {
      gc.call(this, ix, iz, out); const gx = ix - IX0, gz = iz - IZ0; if (gx < 0 || gz < 0 || gx >= NX || gz >= NZ) return;
      const t = dirt[gz * NX + gx] / 255 * 0.8; if (t) { const k = 0.9 + (G.hashI(ix, iz, 9) & 15) / 100; out[0] += (100 * k - out[0]) * t; out[1] += (82 * k - out[1]) * t; out[2] += (58 * k - out[2]) * t; }
      const m = mud[gz * NX + gx] / 255; if (m) { out[0] += (64 - out[0]) * m; out[1] += (50 - out[1]) * m; out[2] += (36 - out[2]) * m; }
      if (pad[gz * NX + gx]) { const k = 0.94 + (G.hashI(ix, iz, 5) & 15) / 160; out[0] = 150 * k; out[1] = 148 * k; out[2] = 140 * k; }
    };
    settle(w);
  }
  function unmake(w) {
    if (!T.made) return;
    for (const key of KEEP) for (let z = 0; z < NZ; z++) w[key].set(orig[key].subarray(z * NX, z * NX + NX), (IZ0 + z) * V + IX0);
    delete w.mudAt; delete w.groundColor; T.made = false; settle(w);
  }

  // ---------------------------------------------------------------- starting there
  const load0 = F.load;
  F.load = async function () {
    const w = F.world; if (F.godly) make(w); else unmake(w);                // (half power starts on Haldrey: raids need this stretch of sea)
    if (!F.godly) return load0.apply(this, arguments);
    const sp = w.spots, sh = sp.safehouse, s = T.spawn; sp.safehouse = { x: s.x, z: s.z, face: s.yaw, spawns: [{ x: s.x, z: s.z, yaw: s.yaw }] };
    try { return await load0.apply(this, arguments); } finally { sp.safehouse = sh; }
  };

  // No room from the Test Island: friends joining would get Haldrey without it, and the vehicles would not match.
  const open0 = F.openRoom;
  F.openRoom = async function () { if (F.half) throw new Error('No room from dev mode at half power. Leave, then start a normal game to open one.'); if (T.made) throw new Error('No room from the Test Island. Leave, then start a normal game to open one.'); return open0.apply(this, arguments); };

  // ---------------------------------------------------------------- the vehicles
  const fv0 = F.facVehicles;
  F.facVehicles = function (veh) {
    fv0(veh); T.vehs = []; if (!F.dev || !T.made) return;
    const w = F.world, put = (id, x, z, yaw, boat) => {
      const V = veh.add(id, x, z, yaw); V.id = veh.list.length - 1; F.rides.own(V, 100);
      V.y = boat ? w.waterAt(x, z) : w.floorAt(x, z, w.heightAt(x, z) + 0.4); T.vehs.push(V);
    };
    LAND.forEach((id, k) => put(id, CX - 49.5 + k * 9, CZ + 140, 0));
    BOATS.forEach((id, k) => put(id, CX + [-26, -13, 13, 26][k], CZ + 182, Math.PI, true));
  };
  function mend(V) {
    const w = F.world, boat = V.def.boat;
    V.cpPass = false; V.ai = null; if (V.crew) V.crew.length = 0; V.burnt = false; V.saidBlown = false; V.fire = 0; V.hp = V.def.hp; V.eng = 1; F.veh.mendParts(V);
    V.sink = undefined; V.flats = []; V.nflat = 0; V.pull = 0; V.down = 0; V.lean = 0; V.dive = 0; V.occ.fill(-1); V.driver = null; V.took = false;
    V.x = V.x0; V.z = V.z0; V.yaw = V.yaw0; V.v = 0; V.vy = 0; V.pitch = 0; V.roll = 0; V.fuel = 100; V.heat = 0; V.lightsOn = false; V.high = false; V.burntAt = undefined;
    V.y = boat ? w.waterAt(V.x, V.z) : w.floorAt(V.x, V.z, w.heightAt(V.x, V.z) + 0.4);
  }
  // T in dev mode (f-main.js): back to the pad, and every test vehicle back in its place
  T.reset = function () {
    if (!T.made || !F.me) return;
    if (F.me.veh >= 0) F.seatAsk(F.me.veh, -1);
    for (const V of T.vehs) mend(V); F.veh.sync();
    const s = T.spawn; F.t.tp(s.x, s.z); F.ctl.yaw = s.yaw; F.ctl.pitch = 0;
    if (F.hud) F.hud.toast('Test Island: every vehicle is back in its place.', 2.5);
  };
  T.shape = { CX, CZ, trailPt, LAND, BOATS };
})(window.G);
