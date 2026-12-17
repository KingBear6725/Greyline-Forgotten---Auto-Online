'use strict';
// Greyline - your hands in first person when they are off the gun: bandaging, picking a lock, working a laptop, the
// knife, grenades, flares, charges, binoculars, night vision, the drone tablet, ladders, climbing, swimming, doors,
// getting into vehicles and reaching for things.
// One action at a time (start() refuses a second); a few small touches (tapping the flashlight, a hand on a door,
// wiping the rain away) ride on top with the left hand while the right keeps the gun.
(function (G) {
  const { clamp, lerp } = G;
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const bump = (a, b, c, d, x) => sm(a, b, x) * (1 - sm(c, d, x));
  const PI = Math.PI;

  // ---- things held in the hand (each in its own space, origin where the hand holds it)
  const mk = f => { const P = new G.Parts(); f(P); return P; };
  const WHITE = [214, 210, 198], MET = [150, 154, 158], DRK = [30, 30, 32];
  const ROLL = mk(P => { P.box(0, -0.035, 0, 0.032, 0.028, 0.028, WHITE); P.box(0.033, -0.035, 0, 0.002, 0.012, 0.012, [186, 182, 172]); P.box(-0.02, -0.07, 0.018, 0.012, 0.03, 0.002, WHITE); });
  const PICK = mk(P => { P.box(0, -0.02, -0.01, 0.008, 0.006, 0.03, DRK); P.seg(0, -0.02, 0.02, 0, -0.02, 0.1, 0.0025, 0.0015, MET); P.seg(0, -0.02, 0.1, 0, -0.012, 0.108, 0.002, 0.0015, MET); });
  const WRENCH = mk(P => { P.seg(0, -0.02, -0.02, 0, -0.02, 0.07, 0.004, 0.0015, MET); P.seg(0, -0.02, 0.07, 0, -0.04, 0.075, 0.003, 0.0015, MET); });
  const NADE = mk(P => { P.box(0, -0.045, 0.01, 0.034, 0.042, 0.034, [58, 70, 50]); P.box(0, 0.004, 0.01, 0.013, 0.012, 0.013, [150, 156, 160]); P.seg(0.014, 0.004, 0.01, 0.02, -0.07, 0.03, 0.006, 0.003, [150, 156, 160]); });
  const PINNED = mk(P => { P.box(-0.018, 0.008, 0.01, 0.002, 0.011, 0.011, [176, 176, 166]); });
  const RING = mk(P => { P.box(0, -0.02, 0.02, 0.012, 0.012, 0.002, [176, 176, 166]); P.box(0, -0.02, 0.02, 0.007, 0.007, 0.003, [40, 40, 38]); });
  const CAN = mk(P => { P.box(0, -0.05, 0.01, 0.03, 0.055, 0.03, [80, 86, 78]); P.box(0, 0.01, 0.01, 0.012, 0.008, 0.012, [150, 156, 160]); P.box(0, -0.05, 0.041, 0.026, 0.02, 0.001, [196, 196, 186]); P.seg(0.014, 0.008, 0.01, 0.02, -0.07, 0.03, 0.006, 0.003, [150, 156, 160]); });
  const FLARE = mk(P => { P.box(0, 0.06, 0, 0.018, 0.13, 0.018, [176, 52, 40]); P.box(0, 0.195, 0, 0.02, 0.012, 0.02, [220, 200, 120]); P.box(0, -0.075, 0, 0.019, 0.012, 0.019, DRK); });
  const SPENT = mk(P => { P.box(0, 0.06, 0, 0.018, 0.13, 0.018, [120, 48, 40]); P.box(0, 0.19, 0, 0.016, 0.004, 0.016, [36, 30, 28]); });
  const CHARGE = mk(P => { P.box(0, 0, 0, 0.07, 0.035, 0.05, [96, 100, 84]); P.box(0, 0.04, -0.01, 0.025, 0.01, 0.02, DRK); P.seg(-0.03, 0.035, -0.05, -0.05, 0.02, -0.11, 0.003, 0.003, DRK); });

  const DET = mk(P => { P.box(0, -0.05, 0.01, 0.02, 0.045, 0.016, [54, 58, 50]); P.box(0, 0.0, 0.01, 0.011, 0.006, 0.009, [180, 40, 30]); P.seg(0.01, -0.01, 0.0, 0.012, 0.09, -0.02, 0.002, 0.002, DRK); });
  const BINO = mk(P => { for (const s of [-1, 1]) { P.box(s * 0.034, 0, 0, 0.025, 0.025, 0.06, [52, 58, 48]); P.box(s * 0.034, 0, 0.063, 0.021, 0.021, 0.004, [28, 38, 46]); P.box(s * 0.034, 0, -0.065, 0.016, 0.016, 0.008, [26, 26, 26]); } P.box(0, 0.012, -0.01, 0.012, 0.01, 0.03, [40, 44, 38]); });
  const THERM = mk(P => { P.box(0, 0, 0, 0.05, 0.04, 0.075, [56, 58, 54]); P.box(0, 0, 0.078, 0.03, 0.03, 0.006, [24, 30, 36]); P.box(0, 0, -0.079, 0.022, 0.018, 0.004, [170, 70, 40], 140); P.box(0, -0.035, -0.02, 0.014, 0.025, 0.02, [40, 40, 40]); });
  const TABLET = mk(P => { P.box(0, 0, 0, 0.11, 0.008, 0.072, [38, 40, 40]); P.box(0, 0.0085, 0, 0.094, 0.001, 0.058, [70, 120, 104], 150); for (const s of [-1, 1]) P.box(s * 0.12, -0.004, 0.0, 0.014, 0.014, 0.04, [48, 50, 48]); P.seg(0.08, 0.01, -0.07, 0.09, 0.09, -0.09, 0.002, 0.002, DRK); });
  const BAND = mk(P => P.box(0, -0.03, 0, 0.046, 0.012, 0.048, [222, 218, 206]));
  const SPARK = mk(P => P.box(0, 0, 0, 0.005, 0.005, 0.005, [255, 226, 150], 255));
  G.HELD = { ROLL, PICK, NADE, CAN, FLARE, CHARGE, DET, BINO, THERM, TABLET };

  // A hand pose: which hand (fistR, fistL, palmR, palmL, cupL), where in view space (x right, y up, z ahead), turned by
  // yaw, pitch and roll from looking straight ahead, and what it holds (items in the hand's own space).
  const H = (m, x, y, z, ya, pi, ro, items) => ({ m, p: [x, y, z], a: [ya || 0, pi || 0, ro || 0], items: items || null });
  const it = (mesh, x, y, z, ya, pi, ro) => [mesh, x || 0, y || 0, z || 0, ya || 0, pi || 0, ro || 0];
  const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  // Move a hand along a list of keys: [[u, x, y, z, yaw, pitch, roll], ...], eased between them.
  function path(keys, u) {
    let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], k = sm(a[0], b[0], u), o = [];
    for (let j = 1; j < 7; j++) o.push(lerp(a[j] || 0, b[j] || 0, k));
    return o;
  }
  const P = (m, q, items) => H(m, q[0], q[1], q[2], q[3], q[4], q[5], items);
  // Hands come up from below at the start and go down again at the end.
  const lift = (h, k) => { if (h) { h.p[1] -= (1 - k) * 0.42; h.p[2] -= (1 - k) * 0.08; } return h; };

  // ---- each action: dur (seconds), tip (how far the view tips down, radians), dip (how far you sink, metres),
  // pose(u 0..1, time, data) -> { R, L, items (in view space), sparks }
  const A = {
    bandage: { tip: -0.3, pose(u, t) {
      // the left forearm held across in front of you, the right hand taking the roll round and round it
      const k = sm(0, 0.08, u) * (1 - sm(0.92, 1, u)), w = t * 6.5;
      const L = H('palmL', 0.02, -0.25, 0.5, 0.9, -0.05, 0.15);
      const C = [-0.08, -0.33, 0.4], side = [0.8, 0, -0.6];
      let R = null, wrap = null;
      // while wrapping, the right hand goes round the forearm itself (placed in draw, once the arm is known)
      if (u < 0.82) wrap = { ang: w, k, at: 0.06 + 0.1 * sm(0.1, 0.82, u) };
      else { const q = mix3([C[0] + 0.1, C[1] + 0.03, C[2]], [C[0] + 0.2, C[1] + 0.06, C[2] + 0.02], bump(0.82, 0.87, 0.9, 0.94, u)); R = H('fistR', q[0], q[1], q[2], -1.0, 0, -0.4); L.a[2] -= bump(0.82, 0.87, 0.9, 0.94, u) * 0.4; }
      return { R: lift(R, k), L: lift(L, k), wrap, band: { side: "L", n: Math.floor(sm(0.06, 0.84, u) * 7.99) } };
    } },
    pick: { tip: -0.16, pose(u, t) {
      const k = sm(0, 0.1, u) * (1 - sm(0.92, 1, u)), j = Math.sin(t * 23) * 0.004, j2 = Math.sin(t * 17) * 0.003;
      return { R: lift(H('fistR', 0.05 + j, -0.13 + j2, 0.46, -0.35, 0.12, Math.sin(t * 13) * 0.18, [it(PICK)]), k), L: lift(H('fistL', -0.04, -0.15, 0.47, 0.35, 0.05, 0.1, [it(WRENCH)]), k) };
    } },
    type: { tip: -0.36, pose(u, t) {
      const k = sm(0, 0.12, u) * (1 - sm(0.9, 1, u)), b = s => Math.max(0, Math.sin(t * 15 + s * 1.9)) * 0.012;
      return { R: lift(H('palmR', 0.1, -0.22 + b(1), 0.5, -0.12, -0.12, 0.08), k), L: lift(H('palmL', -0.1, -0.22 + b(-1), 0.5, 0.12, -0.12, -0.08), k) };
    } },
    use: { tip: -0.12, pose(u) {
      const k = sm(0, 0.15, u) * (1 - sm(0.85, 1, u)), r = bump(0.15, 0.4, 0.6, 0.8, u);
      return { R: lift(H('palmR', lerp(0.14, 0.06, r), lerp(-0.2, -0.1, r), lerp(0.36, 0.58, r), -0.1, lerp(0.2, 1.2, r), -0.2), k) };
    } },
    take: { tip: -0.28, dip: 0.12, pose(u) {
      const k = sm(0, 0.15, u) * (1 - sm(0.85, 1, u)), r = bump(0.12, 0.42, 0.55, 0.8, u), closed = u > 0.46;
      return { R: lift(H(closed ? 'fistR' : 'palmR', lerp(0.15, 0.07, r), lerp(-0.25, -0.3, r), lerp(0.34, 0.6, r), -0.1, closed ? 0.2 : -0.4, 0), k) };
    } },
    pickup: { tip: -0.5, dip: 0.3, pose(u) {
      const k = sm(0, 0.12, u) * (1 - sm(0.88, 1, u)), r = bump(0.08, 0.42, 0.52, 0.82, u), closed = u > 0.47;
      return { R: lift(H(closed ? 'fistR' : 'palmR', lerp(0.16, 0.08, r), lerp(-0.2, -0.42, r), lerp(0.36, 0.5, r), -0.1, closed ? 0.1 : -0.7, 0), k) };
    } },
    search: { tip: -0.55, dip: 0.38, pose(u, t) {
      const k = sm(0, 0.12, u) * (1 - sm(0.88, 1, u)), pat = s => Math.max(0, Math.sin(t * 9 + s * 1.6)) * 0.035;
      return { R: lift(H('palmR', 0.12, -0.4 + pat(1), 0.52, -0.2, -0.45, 0.1), k), L: lift(H('palmL', -0.12, -0.4 + pat(-1), 0.54, 0.2, -0.45, -0.1), k) };
    } },
    lift: { tip: -0.5, dip: 0.32, pose(u) {
      const k = sm(0, 0.15, u), r = sm(0.1, 0.55, u), up = sm(0.6, 1, u) * 0.12;
      return { R: lift(H(u > 0.5 ? 'fistR' : 'palmR', 0.15, lerp(-0.25, -0.44, r) + up, lerp(0.36, 0.52, r), -0.3, -0.6, -0.6), k), L: lift(H(u > 0.5 ? 'fistL' : 'palmL', -0.15, lerp(-0.25, -0.44, r) + up, lerp(0.36, 0.52, r), 0.3, -0.6, 0.6), k) };
    } },
    grab: { tip: -0.05, pose(u) {
      const k = sm(0, 0.15, u) * (1 - sm(0.85, 1, u)), r = sm(0.1, 0.45, u);
      return { R: lift(H('palmR', 0.13, lerp(-0.2, -0.06, r), lerp(0.35, 0.6, r), -0.2, PI / 2 * r, 0), k), L: lift(H('palmL', -0.13, lerp(-0.2, -0.06, r), lerp(0.35, 0.6, r), 0.2, PI / 2 * r, 0), k) };
    } },
    cut: { tip: -0.2, pose(u, t) {
      const k = sm(0, 0.12, u) * (1 - sm(0.88, 1, u)), saw = Math.sin(t * 13) * 0.035 * bump(0.2, 0.3, 0.75, 0.85, u);
      return { R: lift(H('fistR', 0.08 + saw, -0.2, 0.48, -0.6, 0.15, 0.3, [it(G.KNIFE, 0, -0.01, 0.03)]), k), L: lift(H('palmL', -0.08, -0.17, 0.52, 0.3, 0.6, -0.4), k) };
    } },
    free: { tip: -0.45, dip: 0.25, pose(u, t) {
      const k = sm(0, 0.12, u) * (1 - sm(0.88, 1, u)), saw = Math.sin(t * 12) * 0.03 * bump(0.15, 0.25, 0.8, 0.88, u);
      return { R: lift(H('fistR', 0.05 + saw, -0.38, 0.5, -0.7, -0.2, 0.3, [it(G.KNIFE, 0, -0.01, 0.03)]), k), L: lift(H('palmL', -0.07, -0.36, 0.53, 0.3, -0.3, -0.5), k) };
    } },
    throwKnife: { tip: 0, pose(u) {
      const q = path([[0, 0.2, -0.45, 0.3, -0.2, 0.2, 0], [0.32, 0.14, 0.14, 0.32, -0.2, 1.1, 0.2], [0.47, 0.08, -0.04, 0.6, 0, -0.05, 0], [0.75, 0.04, -0.28, 0.46, 0, -0.5, 0], [1, 0.05, -0.6, 0.3, 0, -0.5, 0]], u);
      return { R: P('fistR', q, u < 0.46 ? [it(G.KNIFE, 0, -0.01, 0.03)] : null), nod: bump(0.4, 0.47, 0.5, 0.65, u) * 0.04 };
    } },
    takedown: { tip: -0.1, pose(u) {
      const l = path([[0, -0.2, -0.45, 0.3, 0.2, 0, 0], [0.28, -0.05, -0.03, 0.6, 0.1, PI / 2, 0], [0.75, -0.05, -0.1, 0.5, 0.1, PI / 2 - 0.3, 0], [1, -0.08, -0.55, 0.45, 0.1, 0.6, 0]], u);
      const r = path([[0, 0.25, -0.45, 0.25, -0.3, 0.3, 0], [0.28, 0.25, -0.2, 0.25, -0.4, 0.35, 0.2], [0.42, 0.06, -0.11, 0.53, -0.2, 0.1, 0], [0.75, 0.07, -0.14, 0.5, -0.2, 0.05, 0], [1, 0.08, -0.55, 0.4, -0.2, -0.4, 0]], u);
      return { R: P('fistR', r, u > 0.24 ? [it(G.KNIFE, 0, -0.01, 0.03)] : null), L: P('palmL', l), tipX: -0.35 * sm(0.7, 1, u) };
    } },
    // grenade or smoke: the pin comes out with the left hand, then it is held until the key is let go
    pin: { tip: 0, pose(u, t, d) {
      const k = sm(0, 0.25, u), under = d && d.under, hy = under ? -0.2 : -0.08;
      const R = lift(H('fistR', 0.12, hy + Math.sin(t * 2) * 0.004, 0.4, -0.25, 0.2, 0, [it(d && d.smoke ? CAN : NADE), u < 0.55 ? it(PINNED) : null].filter(Boolean)), k);
      const l = path([[0, -0.1, -0.5, 0.35], [0.3, 0.08, hy + 0.1, 0.41], [0.55, 0.09, hy + 0.1, 0.41], [0.8, -0.08, hy + 0.02, 0.42], [1, -0.15, -0.6, 0.3]], u);
      return { R, L: u < 0.98 ? H('fistL', l[0], l[1], l[2], 0.4, 0.3, 0, u > 0.5 ? [it(RING)] : null) : null };
    } },
    toss: { tip: 0, pose(u, t, d) {
      const keys = d && d.under ? [[0, 0.16, -0.3, 0.34, -0.25, 0.2, 0], [0.3, 0.22, -0.45, 0.04, -0.2, -0.7, 0], [0.45, 0.08, -0.2, 0.56, 0, 0.3, 0], [0.75, 0.06, -0.3, 0.5, 0, 0.1, 0], [1, 0.06, -0.62, 0.35, 0, 0, 0]]
        : [[0, 0.12, -0.08, 0.4, -0.25, 0.2, 0], [0.3, 0.16, 0.16, 0.3, -0.2, 0.9, 0.3], [0.42, 0.1, 0.03, 0.56, 0, 0.1, 0], [0.75, 0.04, -0.3, 0.46, 0, -0.4, 0], [1, 0.04, -0.62, 0.35, 0, -0.4, 0]];
      return { R: P('fistR', path(keys, u), u < 0.4 ? [it(d && d.smoke ? CAN : NADE)] : null) };
    } },
    flare: { tip: 0.04, pose(u, t) {
      const k = sm(0, 0.12, u), jolt = bump(0.7, 0.72, 0.74, 0.8, u) * 0.03, low = sm(0.8, 1, u);
      const L = H('fistL', -0.04, -0.15 + jolt - low * 0.45, 0.42, 0.15, 0.15, 0, [it(u < 0.72 ? FLARE : SPENT, 0, -0.06, 0)]);
      const r = path([[0, 0.18, -0.45, 0.4, 0, 0, 0], [0.15, 0.16, 0.04, 0.5, -0.3, 0, -0.3], [0.33, -0.01, 0.07, 0.5, -0.3, 0, -0.2], [0.42, 0.12, 0.02, 0.52, -0.3, 0, -0.3], [0.8, 0.15, -0.12, 0.46, -0.2, 0, -0.3], [1, 0.16, -0.6, 0.4, 0, 0, 0]], u);
      const sp = u > 0.33 && u < 0.72 ? { at: [-0.04 + Math.sin(t * 40) * 0.005, -0.15 + 0.16, 0.42 + 0.03] } : null;
      return { R: P('palmR', r), L: lift(L, k), sparks: sp };
    } },
    plant: { tip: -0.55, dip: 0.55, pose(u) {
      const k = sm(0, 0.12, u) * (1 - sm(0.88, 1, u)), down = sm(0.12, 0.5, u), y = lerp(-0.12, -0.3, down), z = lerp(0.42, 0.55, down);
      const tap = bump(0.58, 0.64, 0.66, 0.72, u), on = u < 0.55;
      const R = lift(H('palmR', 0.085 - tap * 0.07, y + 0.02 + tap * 0.03, z, -0.3, 0, -0.7 + tap * 0.7), k);
      const L = u < 0.62 ? lift(H('palmL', -0.085, y + 0.02, z, 0.3, 0, 0.7), k) : lift(H('palmL', -0.12, y, z - 0.05, 0.3, 0, 0.7), k * (1 - sm(0.62, 0.8, u)));
      return { R, L, items: on ? [it(CHARGE, 0, y - (1 - k) * 0.42, z - (1 - k) * 0.08)] : [] };
    } },
    det: { tip: 0, pose(u) {
      const q = path([[0, 0.14, -0.5, 0.3, -0.2, 0.2, 0], [0.35, 0.11, -0.1, 0.42, -0.25, 0.35, 0], [0.45, 0.11, -0.115, 0.42, -0.25, 0.3, 0], [0.7, 0.11, -0.1, 0.42, -0.25, 0.35, 0], [1, 0.14, -0.6, 0.3, -0.2, 0.2, 0]], u);
      return { R: P('fistR', q, [it(DET)]) };
    } },
    // binoculars, thermal imager and drone tablet come up to the eyes (dir 1) or go down (dir -1)
    raise: { tip: 0, pose(u, t, d) {
      const v = d && d.dir < 0 ? 1 - u : u, mesh = d && d.what === 'thermal' ? THERM : d && d.what === 'drone' ? TABLET : BINO;
      if (mesh === TABLET) {
        const c = mix3([0, -0.45, 0.3], [0, -0.17, 0.33], sm(0, 1, v));
        return { L: H('cupL', c[0] - 0.12, c[1] - 0.02, c[2] - 0.02, 0, 1.1, 0), R: H('palmR', c[0] + 0.13, c[1] - 0.02, c[2] - 0.02, -0.2, 0.7, 0.4), items: [it(TABLET, c[0], c[1], c[2], 0, 1.1, 0)] };
      }
      const c = mix3([0, -0.42, 0.3], [0, -0.012, 0.12], sm(0, 1, v));
      return { R: H('fistR', c[0] + 0.065, c[1] - 0.025, c[2] - 0.035, -0.3, 0.15, 0.2), L: H('fistL', c[0] - 0.065, c[1] - 0.025, c[2] - 0.035, 0.3, 0.15, -0.2), items: [it(mesh, c[0], c[1], c[2])] };
    } },
    // into or out of a vehicle: a hand on the door frame
    mount: { tip: 0, pose(u) {
      const k = bump(0, 0.25, 0.6, 1, u);
      return { L: lift(H('palmL', -0.27, 0.03, 0.38, 0.4, PI / 2, 0.3), k) };
    } },
    // the helicopter: grab the door frame with both hands and haul yourself up
    board: { tip: 0.08, pose(u) {
      const k = sm(0, 0.2, u), pull = sm(0.3, 0.85, u);
      return { R: lift(H('palmR', 0.25, lerp(0.05, -0.28, pull), 0.45, -0.3, PI / 2, -0.3), k), L: lift(H('palmL', -0.25, lerp(0.05, -0.28, pull), 0.45, 0.3, PI / 2, 0.3), k), rise: pull * 0.9 };
    } }
  };

  // Small touches with the left hand while the right keeps the gun up.
  const FLICK = {
    nv: u => { const q = path([[0, -0.16, -0.32, 0.3, 0.2, 0.4, 0], [0.4, -0.02, 0.13, 0.15, 0.1, PI / 2 + 0.3, 0], [0.58, -0.02, 0.05, 0.15, 0.1, PI / 2 + 0.1, 0], [1, -0.16, -0.36, 0.3, 0.2, 0.4, 0]], u); return P('palmL', q); },
    light: u => { const q = path([[0, -0.12, -0.32, 0.36, 0.3, 0, -0.5], [0.5, 0.02, -0.13, 0.43, 0.2, 0, -1.3], [1, -0.12, -0.32, 0.36, 0.3, 0, -0.5]], u); return P('palmL', q); },
    wipe: u => { const q = path([[0, 0.1, -0.3, 0.2, PI, PI / 2, 0], [0.25, 0.14, 0.08, 0.14, PI, PI / 2, -0.3], [0.7, -0.14, 0.1, 0.14, PI, PI / 2, 0.3], [1, -0.16, -0.35, 0.22, PI, PI / 2, 0.3]], u); return P('palmL', q); },
    door: u => { const q = path([[0, -0.15, -0.3, 0.3, 0.2, PI / 2, 0], [0.5, -0.1, -0.03, 0.54, 0.15, PI / 2, 0.1], [1, -0.15, -0.34, 0.3, 0.2, PI / 2, 0]], u); return P('palmL', q); }
  };

  // ---- the frame of a hand or item in the world, from view space
  const v3 = () => [0, 0, 0];
  const turn = (o, r0, u0, f0, ya, pi, ro) => {
    const cy = Math.cos(ya), sy = Math.sin(ya), cp = Math.cos(pi), sp = Math.sin(pi), cr = Math.cos(ro), sr = Math.sin(ro);
    for (let i = 0; i < 3; i++) {
      const f1 = f0[i] * cy + r0[i] * sy, r1 = r0[i] * cy - f0[i] * sy, f2 = f1 * cp + u0[i] * sp, u2 = u0[i] * cp - f1 * sp;
      o.r[i] = r1 * cr + u2 * sr; o.u[i] = u2 * cr - r1 * sr; o.f[i] = f2;
    }
    return o;
  };
  const fr = () => ({ O: v3(), r: v3(), u: v3(), f: v3() });
  const HF = fr(), IF = fr(), S = v3(), W = v3(), E = v3(), pole = v3(), WA = { W: v3(), ax: v3(), p1: v3(), p2: v3(), ok: false };
  const WRIST = { fistR: () => G.HAND_R_WRIST, fistL: () => G.FIST_L_WRIST, palmR: () => G.PALM_WRIST, palmL: () => G.PALM_WRIST, cupL: () => G.HAND_L_WRIST };
  const MESH = { fistR: () => G.HAND_R, fistL: () => G.FIST_L, palmR: () => G.PALM_R, palmL: () => G.PALM_L, cupL: () => G.CUP_L };

  G.Hands = class {
    constructor() { this.a = null; this.fl = null; this.mb = new G.MeshBuf(4096); this.awayK = 0; this.swim = 0; this.tipK = 0; this.dipK = 0; this.riseK = 0; this.t = 0; }
    // Start an action. o: { at: { '0.5': fn, ... } called once as the action passes those points, done, cancel, data, hold }.
    // Returns false (and does nothing) while another action is running.
    start(k, dur, o) { if (this.a) return false; this.a = Object.assign({ k, dur: Math.max(0.05, dur), t: 0, u: 0, fired: {} }, o || {}); return true; }
    busy(k) { return !!this.a && (!k || this.a.k === k); }
    get kind() { return this.a ? this.a.k : null; }
    cancel(why) { const a = this.a; if (!a) return false; this.a = null; if (a.cancel) a.cancel(why); return true; }
    // A small touch with the left hand. go = called at the halfway point.
    // (a new one replacing one still under way does the old one's job first, so a key press is never lost)
    flick(k, dur, go) { if (this.fl && this.fl.k === k) return; if (this.fl && !this.fl.gone && this.fl.go) this.fl.go(); this.fl = { k, dur, t: 0, go, gone: false }; }
    get freeL() { return !!this.fl; }
    update(dt, ctx) {
      this.t += dt;
      const a = this.a;
      if (a) {
        a.t += dt; a.u = clamp(a.t / a.dur, 0, 1);
        if (a.at) for (const key in a.at) if (!a.fired[key] && a.u >= +key) { a.fired[key] = 1; a.at[key](); if (this.a !== a) return; }
        if (a.t >= a.dur && !(a.hold && !a.rel)) { this.a = null; if (a.done) a.done(); }
      }
      const f = this.fl;
      if (f) { f.t += dt; if (!f.gone && f.t >= f.dur * 0.5) { f.gone = true; if (f.go) f.go(); } if (f.t >= f.dur) this.fl = null; }
      // the gun goes out of sight for an action, a ladder, a climb or swimming
      const p = ctx && ctx.p, state = p && (p.onLadder >= 0 || p.mantle || p.swimming);
      const def = this.a && A[this.a.k], want = this.a ? (this.a.k === 'raise' && this.a.data && this.a.data.dir < 0 ? 1 - sm(0.6, 1, this.a.u) : 1) : state ? 1 : 0;
      this.awayK += (want - this.awayK) * Math.min(1, dt * (want > this.awayK ? 9 : 6));
      const pk = def ? def.tip || 0 : 0, dk = def ? def.dip || 0 : 0, u = this.a ? this.a.u : 0, env = this.a ? sm(0, 0.25, u) * (this.a.hold ? 1 : 1 - sm(0.8, 1, u)) : 0;
      this.tipK += (pk * env - this.tipK) * Math.min(1, dt * 6); this.dipK += (dk * env - this.dipK) * Math.min(1, dt * 6);
      if (p && p.swimming) { const sp = Math.hypot(p.vx, p.vz); this.swim += dt * (0.35 + sp * 0.45); }
    }
    // How the view moves for the current action: pitch added, height lost, height gained (the helicopter), a small nod.
    view() {
      const a = this.a; let extra = 0, rise = 0, nod = 0;
      if (a && A[a.k]) { const q = A[a.k].pose(a.u, this.t, a.data); extra = q.tipX || 0; rise = q.rise || 0; nod = q.nod || 0; }
      return { pitch: this.tipK + extra - nod, drop: this.dipK, rise };
    }
    // What the hands are doing this frame.
    pose(p) {
      const a = this.a; let q = null;
      if (a && A[a.k]) q = A[a.k].pose(a.u, this.t, a.data);
      else if (p && p.onLadder >= 0) {
        const ph = p.bob * 0.5, s = Math.sin(ph);
        q = { R: H('fistR', 0.14, -0.05 + 0.14 * s, 0.46, -0.2, 0.1, -PI / 2), L: H('fistL', -0.14, -0.05 - 0.14 * s, 0.46, 0.2, 0.1, PI / 2) };
      } else if (p && p.mantle) {
        const m = p.mantle, k = sm(0, 0.12, m.t) * (1 - sm(0.82, 1, m.t)), y = lerp(-0.02, -0.4, sm(0.12, 0.85, m.t));
        q = { R: lift(H('palmR', 0.17, y, 0.42, -0.2, 0, -0.25), k), L: lift(H('palmL', -0.17, y, 0.42, 0.2, 0, 0.25), k) };
      } else if (p && p.swimming) {
        const c = this.swim % 1, side = sd => {
          const k = c < 0.4 ? sm(0, 0.4, c) : c < 0.65 ? 1 + sm(0.4, 0.65, c) : 2 + sm(0.65, 1, c), seg = Math.floor(k), f = k - seg;
          const pts = [[0.06, -0.14, 0.56, 0], [0.25, -0.18, 0.46, -0.8], [0.12, -0.26, 0.32, -0.3], [0.06, -0.14, 0.56, 0]];
          const A0 = pts[Math.min(3, seg)], B0 = pts[Math.min(3, seg + 1)];
          return H(sd > 0 ? 'palmR' : 'palmL', sd * lerp(A0[0], B0[0], f), lerp(A0[1], B0[1], f), lerp(A0[2], B0[2], f), -sd * 0.2, -0.1, sd * lerp(A0[3], B0[3], f));
        };
        q = { R: side(1), L: side(-1) };
      }
      if (this.fl && FLICK[this.fl.k]) { q = q || {}; if (!q.L) q.L = FLICK[this.fl.k](clamp(this.fl.t / this.fl.dur, 0, 1)); }
      return q;
    }

    // Draw the hands, arms and whatever they hold, over the world with their own depth, like the gun.
    draw(R, p) {
      const q = this.pose(p); if (!q || (!q.R && !q.L && !q.items)) return;
      const cam = R.cam, r0 = cam.right, u0 = cam.up, f0 = cam.fwd, mb = this.mb; mb.n = 0; WA.ok = false;
      const place = (o, x, y, z, ya, pi, ro, base) => {
        const B = base || null;
        if (B) { for (let i = 0; i < 3; i++) o.O[i] = B.O[i] + B.r[i] * x + B.u[i] * y + B.f[i] * z; turn(o, B.r, B.u, B.f, ya, pi, ro); }
        else { y *= 0.5;                                                       // poses are laid out roomy; the view is not that tall
          o.O[0] = cam.x + r0[0] * x + u0[0] * y + f0[0] * z; o.O[1] = cam.y + r0[1] * x + u0[1] * y + f0[1] * z; o.O[2] = cam.z + r0[2] * x + u0[2] * y + f0[2] * z; turn(o, r0, u0, f0, ya, pi, ro); }
        return o;
      };
      for (const sd of q.wrap ? [-1, 1] : [1, -1]) {
        let h = sd > 0 ? q.R : q.L;
        if (sd > 0 && q.wrap && WA.ok) {
          // the hand with the roll, going round and round the left forearm a little up from the wrist
          const g = q.wrap, c = Math.cos(g.ang), s = Math.sin(g.ang), rad = 0.085;
          for (let i = 0; i < 3; i++) { const C = WA.W[i] + WA.ax[i] * g.at; const dir = WA.p1[i] * c + WA.p2[i] * s; HF.O[i] = C + dir * rad - u0[i] * (1 - g.k) * 0.3; HF.f[i] = -dir; HF.u[i] = WA.ax[i]; }
          HF.r[0] = HF.u[1] * HF.f[2] - HF.u[2] * HF.f[1]; HF.r[1] = HF.u[2] * HF.f[0] - HF.u[0] * HF.f[2]; HF.r[2] = HF.u[0] * HF.f[1] - HF.u[1] * HF.f[0];
          h = { m: 'fistR', items: [it(ROLL, 0, 0.04, 0.0)], placed: true };
        }
        if (!h || !MESH[h.m]) continue;
        if (!h.placed && h.p[1] < -0.75) continue;                             // out of sight below the view
        if (!h.placed) place(HF, h.p[0], h.p[1], h.p[2], h.a[0], h.a[1], h.a[2]);
        MESH[h.m]().emit(mb, HF.O[0], HF.O[1], HF.O[2], HF.r, HF.u, HF.f);
        if (h.items) for (const x of h.items) { if (!x || !x[0]) continue; place(IF, x[1], x[2], x[3], x[4], x[5], x[6], HF); x[0].emit(mb, IF.O[0], IF.O[1], IF.O[2], IF.r, IF.u, IF.f); }
        // the arm back to the shoulder
        const wr = WRIST[h.m]();
        for (let i = 0; i < 3; i++) {
          W[i] = HF.O[i] + HF.r[i] * wr[0] + HF.u[i] * wr[1] + HF.f[i] * wr[2];
          S[i] = (i === 0 ? cam.x : i === 1 ? cam.y : cam.z) + r0[i] * sd * 0.2 - u0[i] * 0.27 - f0[i] * (sd > 0 ? 0.04 : 0);
          pole[i] = r0[i] * sd * 0.65 - u0[i] - f0[i] * 0.2;
        }
        G.Figure.ik(S, W, pole, 0.3, 0.27, true, E);
        G.Figure.bone(mb, G.ARM_U, S, E, f0, u0, 0.3, 1); G.Figure.bone(mb, sd > 0 ? G.ARM_FR : G.ARM_FL, E, W, HF.u, f0, 0.27, 1);
        if (sd < 0 && q.wrap) {
          // remember the left forearm for the hand that wraps it: its axis from the wrist toward the elbow, and two sideways
          const ax = WA.ax, l = Math.hypot(E[0] - W[0], E[1] - W[1], E[2] - W[2]) || 1;
          for (let i = 0; i < 3; i++) { WA.W[i] = W[i]; ax[i] = (E[i] - W[i]) / l; }
          let p1 = [ax[1] * u0[2] - ax[2] * u0[1], ax[2] * u0[0] - ax[0] * u0[2], ax[0] * u0[1] - ax[1] * u0[0]]; const pl = Math.hypot(p1[0], p1[1], p1[2]) || 1; p1 = p1.map(v => v / pl);
          WA.p1 = p1; WA.p2 = [ax[1] * p1[2] - ax[2] * p1[1], ax[2] * p1[0] - ax[0] * p1[2], ax[0] * p1[1] - ax[1] * p1[0]]; WA.ok = true;
        }
        // a bandage going on round the forearm, turn by turn
        if (q.band && (q.band.side === 'L') === (sd < 0) && q.band.n > 0) {
          const ax = [E[0] - W[0], E[1] - W[1], E[2] - W[2]], l = Math.hypot(ax[0], ax[1], ax[2]) || 1; ax[0] /= l; ax[1] /= l; ax[2] /= l;
          const rr = [ax[1] * f0[2] - ax[2] * f0[1], ax[2] * f0[0] - ax[0] * f0[2], ax[0] * f0[1] - ax[1] * f0[0]], rl = Math.hypot(rr[0], rr[1], rr[2]) || 1; rr[0] /= rl; rr[1] /= rl; rr[2] /= rl;
          const ff = [rr[1] * ax[2] - rr[2] * ax[1], rr[2] * ax[0] - rr[0] * ax[2], rr[0] * ax[1] - rr[1] * ax[0]];
          for (let n = 0; n < q.band.n; n++) { const d = 0.045 + n * 0.024; BAND.emit(mb, W[0] + ax[0] * d, W[1] + ax[1] * d, W[2] + ax[2] * d, rr, ax, ff); }
        }
      }
      if (q.items) for (const x of q.items) { if (!x || !x[0]) continue; place(IF, x[1], x[2], x[3], x[4], x[5], x[6]); x[0].emit(mb, IF.O[0], IF.O[1], IF.O[2], IF.r, IF.u, IF.f); }
      if (q.sparks) for (let i = 0; i < 7; i++) { const s = q.sparks.at; place(IF, s[0] + (Math.random() - 0.5) * 0.05, s[1] + Math.random() * 0.06, s[2] + (Math.random() - 0.5) * 0.05, 0, 0, 0); SPARK.emit(mb, IF.O[0], IF.O[1], IF.O[2], IF.r, IF.u, IF.f); }
      if (!mb.n) return;
      R.viewBegin(54, 0.03); R.dyn(mb); R.viewEnd();
    }
  };
  G.Hands.ACT = A;
})(window.G);
