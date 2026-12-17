'use strict';
// Greyline - people: one jointed body shared by the militia, the target, vehicle crews, the pilots and your own soldier.
// A kit is the set of box-part pieces for one person (clothes, headgear, vest, pack). write() poses it:
// hips, spine and head are placed directly, arms and legs are solved from where the hands and feet should be.
(function (G) {
  const { clamp } = G;
  const lerp = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
  const HIP = 0.93, THIGH = 0.45, SHIN = 0.48, UARM = 0.29, FARM = 0.26, HIPW = 0.095, SHW = 0.205, SHY = 0.5, NECK = 0.585;
  const DARK = [38, 38, 36], BELT = [52, 44, 34], SOLE = [28, 26, 24];
  const dk = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const BONES = ['pelvis', 'chest', 'head', 'uaL', 'uaR', 'faL', 'faR', 'thL', 'thR', 'shL', 'shR'];
  const F = G.Figure = {};

  // ---- building a kit
  // o: skin, hair, shirt, sleeves ('long' | 'rolled' | 'short'), trousers, boots, gloves, vest ('rig' | 'carrier' | 'bandolier'),
  // vestCol, pouchCol, pack, roll, scarf, hat ('cap' | 'beanie' | 'boonie' | 'wrap' | 'bandana' | 'helmet' | 'beret'), hatCol,
  // beard, bald, band (armband), pads (knee pads), coat, shades, radio, ears (headset), holster, camo, nvg, watch, scale
  F.kit = function (o) {
    const hi = {}, lo = {};
    for (const k of BONES) { hi[k] = new G.Parts(); lo[k] = new G.Parts(); }
    const fp = hi.fpChest = new G.Parts();
    const skin = o.skin, hair = o.hair || DARK, sh = o.shirt, tr = o.trousers, bt = o.boots || DARK, gl = o.gloves || skin, long = o.sleeves !== 'short' && o.sleeves !== 'rolled';
    const vc = o.vestCol || DARK, pc = o.pouchCol || dk(vc, 0.85), hc = o.hatCol || DARK, cam = o.camo;

    // hips
    let P = hi.pelvis;
    P.box(0, -0.02, 0, 0.168, 0.09, 0.105, tr); P.box(0, 0.072, 0, 0.174, 0.022, 0.11, BELT); P.box(0, 0.072, 0.108, 0.025, 0.018, 0.006, [120, 110, 80]);
    if (o.holster) { P.box(0.185, -0.08, 0.01, 0.03, 0.07, 0.045, DARK); P.box(0.185, 0.0, -0.01, 0.016, 0.025, 0.02, [58, 58, 58]); }
    if (o.vest) P.box(-0.12, 0.03, -0.122, 0.05, 0.06, 0.035, pc);
    if (o.coat) { P.box(0, -0.24, -0.1, 0.185, 0.23, 0.03, o.coat); for (const sx of [-1, 1]) { P.box(sx * 0.18, -0.24, 0, 0.03, 0.23, 0.11, o.coat); P.box(sx * 0.11, -0.24, 0.1, 0.075, 0.23, 0.025, dk(o.coat, 0.95)); } }
    lo.pelvis.box(0, 0, 0, 0.17, 0.105, 0.105, tr); if (o.coat) lo.pelvis.box(0, -0.2, 0, 0.19, 0.27, 0.125, o.coat);

    // torso. Anything that sits below the chest also goes into the first-person torso, which is cut off at the ribs.
    P = hi.chest;
    const cb = (x, y, z, hx, hy, hz, c) => { P.box(x, y, z, hx, hy, hz, c); if (y + hy <= 0.43) fp.box(x, y, z, hx, hy, hz, c); };
    const top = o.coat || sh;
    cb(0, 0.19, 0, 0.162, 0.1, 0.098, top); fp.box(0, 0.33, 0, 0.186, 0.07, 0.11, top);
    P.box(0, 0.385, 0, 0.188, 0.11, 0.112, top); P.box(0, 0.5, -0.005, 0.212, 0.045, 0.098, top);
    P.box(0, 0.565, 0.005, 0.048, 0.035, 0.05, skin); P.box(0, 0.545, 0, 0.07, 0.018, 0.072, dk(top, 0.82));
    if (o.coat) { P.box(0, 0.36, 0.114, 0.012, 0.2, 0.004, dk(o.coat, 0.7)); for (let i = 0; i < 3; i++) cb(0.03, 0.2 + i * 0.1, 0.116, 0.008, 0.008, 0.003, [150, 130, 70]); }
    if (cam) { cb(-0.08, 0.38, 0.113, 0.05, 0.04, 0.003, cam); cb(0.07, 0.24, 0.1, 0.05, 0.035, 0.003, cam); P.box(0.06, 0.4, -0.113, 0.06, 0.05, 0.003, cam); P.box(-0.07, 0.22, -0.1, 0.05, 0.04, 0.003, cam); }
    if (o.vest === 'rig') {
      for (const sx of [-1, 1]) P.box(sx * 0.1, 0.44, 0, 0.024, 0.1, 0.118, vc);
      cb(0, 0.3, 0.105, 0.15, 0.075, 0.02, vc); P.box(0, 0.3, -0.105, 0.15, 0.03, 0.012, vc);
      for (const x of [-0.1, 0, 0.1]) { cb(x, 0.29, 0.135, 0.04, 0.065, 0.02, pc); cb(x, 0.345, 0.137, 0.042, 0.012, 0.022, dk(pc, 0.78)); }
    } else if (o.vest === 'carrier') {
      P.box(0, 0.36, 0.118, 0.155, 0.14, 0.03, vc); fp.box(0, 0.33, 0.118, 0.155, 0.1, 0.03, vc); P.box(0, 0.37, -0.118, 0.155, 0.15, 0.03, vc);
      for (const sx of [-1, 1]) P.box(sx * 0.11, 0.515, 0, 0.035, 0.012, 0.112, vc);
      cb(0, 0.27, 0, 0.196, 0.06, 0.116, dk(vc, 0.9));
      for (const x of [-0.095, 0, 0.095]) { cb(x, 0.27, 0.165, 0.042, 0.06, 0.02, pc); cb(x, 0.325, 0.167, 0.044, 0.01, 0.022, dk(pc, 0.78)); }
      P.box(0.05, 0.43, 0.152, 0.06, 0.035, 0.008, pc);
    } else if (o.vest === 'bandolier') {
      P.seg(0.16, 0.51, 0.112, -0.15, 0.14, 0.104, 0.03, 0.012, vc); P.seg(0.16, 0.51, -0.112, -0.15, 0.14, -0.104, 0.03, 0.012, vc);
      for (let i = 0; i < 4; i++) { const t = 0.2 + i * 0.2; cb(lerp(0.16, -0.15, t), lerp(0.51, 0.14, t), 0.128, 0.026, 0.035, 0.014, pc); }
    }
    if (o.radio) { P.box(-0.13, 0.44, 0.145, 0.022, 0.045, 0.018, DARK); P.seg(-0.13, 0.48, 0.145, -0.14, 0.66, 0.13, 0.004, 0.004, DARK); }
    if (o.pack) { P.box(0, 0.34, -0.178, 0.135, 0.15, 0.065, o.pack); P.box(0, 0.47, -0.172, 0.14, 0.03, 0.07, dk(o.pack, 0.8)); P.box(0, 0.26, -0.25, 0.09, 0.06, 0.02, dk(o.pack, 0.88)); }
    if (o.roll) P.box(0, 0.535, -0.172, 0.17, 0.045, 0.045, o.roll);
    if (o.scarf) { P.box(0, 0.552, 0.005, 0.085, 0.035, 0.086, o.scarf); P.box(0.02, 0.47, 0.114, 0.06, 0.055, 0.012, o.scarf); }
    P = lo.chest; P.box(0, 0.3, 0, 0.186, 0.225, 0.11, top);
    if (o.vest) P.box(0, 0.32, 0.02, 0.17, 0.14, 0.11, vc);
    if (o.pack) P.box(0, 0.37, -0.17, 0.14, 0.18, 0.07, o.pack);
    if (o.scarf) P.box(0, 0.55, 0.005, 0.09, 0.04, 0.09, o.scarf);

    // head and headgear
    P = hi.head;
    P.box(0, 0.13, 0, 0.084, 0.1, 0.094, skin); P.box(0, 0.045, 0.018, 0.066, 0.035, 0.07, skin); P.box(0, 0.105, 0.1, 0.014, 0.022, 0.012, dk(skin, 0.88));
    P.box(0, 0.142, 0.092, 0.062, 0.011, 0.005, [38, 30, 26]);
    for (const sx of [-1, 1]) P.box(sx * 0.088, 0.12, -0.005, 0.01, 0.028, 0.02, dk(skin, 0.9));
    const covered = o.hat === 'helmet' || o.hat === 'wrap' || o.hat === 'beanie';
    if (!o.bald) { P.box(0, 0.14, -0.07, 0.084, 0.085, 0.03, hair); if (!covered) { P.box(0, 0.222, -0.008, 0.086, 0.02, 0.096, hair); for (const sx of [-1, 1]) P.box(sx * 0.086, 0.165, -0.03, 0.006, 0.04, 0.055, hair); } }
    if (o.beard) { P.box(0, 0.05, 0.045, 0.07, 0.04, 0.05, hair); P.box(0, 0.085, 0.094, 0.035, 0.008, 0.006, hair); }
    if (o.paint) { P.box(0, 0.112, 0.0955, 0.068, 0.013, 0.003, o.paint); P.box(0, 0.176, 0.0955, 0.062, 0.012, 0.003, dk(o.paint, 0.7)); for (const sx of [-1, 1]) P.box(sx * 0.05, 0.075, 0.0855, 0.02, 0.022, 0.003, dk(o.paint, 0.85)); }
    if (o.shades) P.box(0, 0.142, 0.094, 0.07, 0.016, 0.008, [20, 20, 22]);
    if (o.ears) for (const sx of [-1, 1]) P.box(sx * 0.094, 0.125, 0, 0.012, 0.03, 0.03, DARK);
    if (o.hat === 'cap') { P.box(0, 0.225, -0.005, 0.09, 0.03, 0.1, hc); P.box(0, 0.205, 0.125, 0.07, 0.007, 0.045, dk(hc, 0.82)); }
    else if (o.hat === 'beanie') { P.box(0, 0.215, -0.005, 0.092, 0.045, 0.102, hc); P.box(0, 0.18, -0.005, 0.095, 0.014, 0.105, dk(hc, 0.82)); }
    else if (o.hat === 'boonie') { P.box(0, 0.225, -0.005, 0.09, 0.032, 0.1, hc); P.box(0, 0.195, -0.005, 0.15, 0.006, 0.158, dk(hc, 0.9)); }
    else if (o.hat === 'wrap') { P.box(0, 0.2, -0.012, 0.096, 0.06, 0.106, hc); for (const sx of [-1, 1]) P.box(sx * 0.09, 0.1, -0.02, 0.012, 0.07, 0.06, hc); P.box(0, 0.03, -0.09, 0.07, 0.07, 0.02, hc); P.box(0, 0.185, 0, 0.098, 0.01, 0.108, dk(hc, 0.6)); }
    else if (o.hat === 'bandana') { P.box(0, 0.2, -0.005, 0.088, 0.02, 0.098, hc); P.box(0, 0.19, -0.105, 0.025, 0.02, 0.015, hc); }
    else if (o.hat === 'helmet') {
      P.box(0, 0.215, -0.005, 0.1, 0.05, 0.112, hc); P.box(0, 0.165, -0.03, 0.104, 0.03, 0.09, hc); P.box(0, 0.175, 0.1, 0.07, 0.012, 0.012, dk(hc, 0.8));
      for (const sx of [-1, 1]) P.box(sx * 0.085, 0.08, 0.02, 0.006, 0.06, 0.008, DARK);
      P.box(0, 0.21, 0.112, 0.022, 0.018, 0.008, DARK); if (o.nvg) P.box(0, 0.27, 0.1, 0.04, 0.025, 0.03, DARK);
      if (cam) { P.box(-0.04, 0.268, -0.02, 0.04, 0.003, 0.05, cam); P.box(0.06, 0.24, 0.108, 0.03, 0.02, 0.003, cam); }
    } else if (o.hat === 'peaked') { P.box(0, 0.215, -0.005, 0.094, 0.035, 0.104, hc); P.box(0, 0.262, -0.012, 0.11, 0.022, 0.118, hc); P.box(0, 0.22, 0.125, 0.085, 0.008, 0.05, [30, 30, 30]); P.box(0, 0.24, 0.106, 0.096, 0.012, 0.004, [196, 160, 70]); P.box(0, 0.262, 0.112, 0.02, 0.018, 0.004, [214, 190, 110]); }
    else if (o.hat === 'beret') { P.box(0.005, 0.228, -0.005, 0.1, 0.02, 0.105, hc); P.box(0.075, 0.205, -0.01, 0.045, 0.03, 0.08, hc); P.box(0, 0.205, 0, 0.09, 0.008, 0.1, dk(hc, 0.6)); P.box(-0.04, 0.225, 0.1, 0.014, 0.014, 0.004, [200, 170, 80]); }
    P = lo.head; P.box(0, 0.12, 0, 0.086, 0.115, 0.095, skin);
    if (o.beard) P.box(0, 0.045, 0.05, 0.07, 0.04, 0.05, hair);
    if (o.hat === 'wrap') P.box(0, 0.17, -0.03, 0.097, 0.085, 0.085, hc);
    else if (o.hat === 'beret') P.box(0.02, 0.225, 0, 0.105, 0.022, 0.105, hc);
    else if (o.hat === 'peaked') { P.box(0, 0.23, -0.005, 0.105, 0.045, 0.115, hc); P.box(0, 0.215, 0.12, 0.08, 0.008, 0.05, [30, 30, 30]); }
    else if (o.hat) { P.box(0, 0.212, -0.005, 0.096, 0.045, 0.106, hc); if (o.hat === 'boonie') P.box(0, 0.195, 0, 0.15, 0.006, 0.155, hc); if (o.hat === 'cap') P.box(0, 0.2, 0.12, 0.07, 0.008, 0.045, hc); }
    else if (!o.bald) P.box(0, 0.2, -0.02, 0.088, 0.04, 0.09, hair);

    // arms and legs, mirrored
    const up = o.arms || o.coat || sh;
    for (const sd of [-1, 1]) {
      const S = sd < 0 ? 'L' : 'R';
      P = hi['ua' + S]; P.box(0, -0.035, 0, 0.062, 0.055, 0.066, up);
      if (o.sleeves === 'short') { P.box(0, -0.1, 0, 0.052, 0.06, 0.056, up); P.box(0, -0.22, 0, 0.046, 0.07, 0.05, skin); } else P.box(0, -0.17, 0, 0.05, 0.12, 0.054, up);
      if (o.band) P.box(0, -0.13, 0, 0.055, 0.028, 0.059, o.band);
      if (cam) P.box(sd * 0.052, -0.2, 0, 0.003, 0.04, 0.035, cam);
      lo['ua' + S].box(0, -0.14, 0, 0.056, 0.15, 0.06, up); if (o.band) lo['ua' + S].box(0, -0.13, 0, 0.059, 0.03, 0.063, o.band);
      P = hi['fa' + S];
      if (long) { P.box(0, -0.1, 0, 0.045, 0.11, 0.047, up); if (cam) P.box(sd * 0.046, -0.08, 0, 0.003, 0.04, 0.03, cam); }
      else { P.box(0, -0.11, 0, 0.04, 0.1, 0.042, skin); if (o.sleeves === 'rolled') P.box(0, -0.02, 0, 0.05, 0.03, 0.052, up); }
      P.box(0, -0.225, 0, 0.035, 0.03, 0.037, gl); P.box(0, -0.3, 0.006, 0.038, 0.045, 0.028, gl); P.box(-sd * 0.03, -0.275, 0.02, 0.012, 0.025, 0.012, gl);
      if (o.watch && sd < 0) { P.box(0, -0.19, 0, 0.047, 0.011, 0.049, DARK); P.box(0, -0.19, 0.048, 0.014, 0.014, 0.004, [70, 90, 80]); }
      lo['fa' + S].box(0, -0.11, 0, 0.046, 0.12, 0.048, long ? up : skin); lo['fa' + S].box(0, -0.29, 0, 0.038, 0.055, 0.03, gl);
      P = hi['th' + S]; P.box(0, -0.13, 0, 0.082, 0.14, 0.09, tr); P.box(0, -0.33, 0, 0.07, 0.12, 0.076, tr); P.box(sd * 0.082, -0.24, 0, 0.018, 0.065, 0.055, dk(tr, 0.88));
      if (cam) { P.box(-sd * 0.02, -0.16, 0.091, 0.04, 0.05, 0.003, cam); P.box(sd * 0.03, -0.34, -0.077, 0.035, 0.05, 0.003, cam); }
      lo['th' + S].box(0, -0.22, 0, 0.078, 0.23, 0.085, tr);
      P = hi['sh' + S]; P.box(0, -0.02, 0.004, 0.066, 0.05, 0.07, o.pads || tr); P.box(0, -0.19, -0.004, 0.057, 0.13, 0.063, tr);
      P.box(0, -0.36, 0, 0.06, 0.065, 0.066, bt); P.box(0, -0.44, 0.045, 0.057, 0.03, 0.122, bt); P.box(0, -0.473, 0.045, 0.059, 0.007, 0.125, SOLE);
      lo['sh' + S].box(0, -0.17, 0, 0.06, 0.17, 0.066, tr); lo['sh' + S].box(0, -0.41, 0.035, 0.06, 0.07, 0.115, bt);
    }
    return { hi, lo, s: o.scale || 1, o };
  };

  // ---- the weapons people carry, seen from outside. Same space as the first-person guns: +z muzzle, origin at the top of the grip.
  const BLK = [40, 42, 44], GRY = [62, 64, 66], STL = [92, 96, 100], WOOD = [112, 76, 48], PLUM = [92, 52, 40], OLV = [72, 80, 58];
  F.GUNS = {};
  (function () {
    const mk = (pistol, support, butt, f) => { const hi = new G.Parts(), lo = new G.Parts(); f(hi, lo); return { hi, lo, pistol, support, butt }; };
    F.GUNS.ak = mk(false, 0.3, 0.38, (P, L) => {
      P.box(0, 0.04, 0.04, 0.02, 0.03, 0.15, BLK); P.box(0, 0.075, 0.02, 0.018, 0.008, 0.11, GRY); P.seg(0, 0.012, -0.02, 0, -0.085, -0.05, 0.014, 0.02, WOOD);
      P.seg(0, 0.04, -0.11, 0, 0.012, -0.38, 0.016, 0.034, WOOD); P.box(0, 0.012, -0.385, 0.017, 0.04, 0.006, GRY);
      P.box(0, 0.035, 0.29, 0.022, 0.02, 0.1, WOOD); P.box(0, 0.07, 0.3, 0.014, 0.012, 0.11, WOOD); P.box(0, 0.05, 0.5, 0.008, 0.008, 0.14, STL);
      P.box(0, 0.07, 0.56, 0.006, 0.03, 0.008, BLK); P.box(0, 0.05, 0.65, 0.012, 0.012, 0.025, BLK); P.box(0, 0.085, 0.1, 0.008, 0.006, 0.02, BLK);
      P.seg(0, 0.015, 0.1, 0, -0.06, 0.115, 0.012, 0.026, PLUM); P.seg(0, -0.06, 0.115, 0, -0.125, 0.155, 0.012, 0.025, PLUM);
      L.box(0, 0.045, 0.13, 0.02, 0.03, 0.26, [56, 52, 46]); L.seg(0, 0.04, -0.11, 0, 0.012, -0.38, 0.016, 0.034, WOOD); L.box(0, 0.05, 0.52, 0.009, 0.009, 0.15, STL); L.seg(0, 0.015, 0.1, 0, -0.12, 0.15, 0.012, 0.026, PLUM);
    });
    F.GUNS.carbine = mk(false, 0.3, 0.33, (P, L) => {
      P.box(0, 0.045, 0.04, 0.021, 0.033, 0.15, BLK); P.box(0, 0.086, 0.03, 0.01, 0.006, 0.11, BLK); P.box(0, 0.108, 0.03, 0.014, 0.016, 0.04, GRY); P.box(0, 0.108, 0.072, 0.012, 0.012, 0.003, [70, 96, 120]);
      P.seg(0, 0.012, -0.02, 0, -0.085, -0.05, 0.014, 0.02, BLK); P.box(0, 0.05, -0.2, 0.012, 0.012, 0.09, GRY); P.seg(0, 0.055, -0.2, 0, 0.02, -0.33, 0.015, 0.04, BLK);
      P.box(0, 0.045, 0.3, 0.024, 0.024, 0.1, BLK); for (let i = 0; i < 4; i++) P.box(0, 0.045, 0.23 + i * 0.045, 0.026, 0.02, 0.006, GRY);
      P.box(0, 0.05, 0.47, 0.008, 0.008, 0.08, STL); P.seg(0, 0.05, 0.46, 0, 0.095, 0.47, 0.005, 0.012, BLK); P.box(0, 0.05, 0.57, 0.011, 0.011, 0.02, BLK);
      P.seg(0, 0.015, 0.1, 0, -0.115, 0.118, 0.012, 0.026, GRY);
      L.box(0, 0.048, 0.13, 0.022, 0.034, 0.27, BLK); L.seg(0, 0.055, -0.12, 0, 0.02, -0.33, 0.015, 0.04, BLK); L.box(0, 0.05, 0.48, 0.009, 0.009, 0.1, STL); L.seg(0, 0.015, 0.1, 0, -0.115, 0.118, 0.012, 0.026, GRY); L.box(0, 0.105, 0.03, 0.014, 0.016, 0.05, GRY);
    });
    F.GUNS.dmr = mk(false, 0.34, 0.42, (P, L) => {
      P.box(0, 0.04, 0.04, 0.02, 0.03, 0.15, BLK); P.box(0, 0.075, 0.02, 0.018, 0.008, 0.11, GRY); P.seg(0, 0.012, -0.03, 0, -0.07, -0.07, 0.014, 0.02, WOOD);
      P.seg(0, 0.055, -0.11, 0, 0.05, -0.42, 0.014, 0.012, WOOD); P.seg(0, -0.06, -0.08, 0, 0.0, -0.42, 0.014, 0.012, WOOD); P.box(0, 0.025, -0.42, 0.016, 0.045, 0.008, WOOD); P.box(0, 0.08, -0.25, 0.016, 0.012, 0.07, dk(WOOD, 0.85));
      P.box(0, 0.045, 0.32, 0.021, 0.024, 0.13, WOOD); P.box(0, 0.05, 0.64, 0.008, 0.008, 0.2, STL); P.box(0, 0.05, 0.86, 0.011, 0.011, 0.035, BLK); P.box(0, 0.075, 0.78, 0.005, 0.025, 0.008, BLK);
      P.box(0, 0.125, 0.05, 0.015, 0.015, 0.14, BLK); P.box(0, 0.125, 0.2, 0.02, 0.02, 0.02, BLK); P.box(0, 0.125, -0.1, 0.018, 0.018, 0.016, BLK); P.box(0, 0.095, 0.05, 0.006, 0.018, 0.05, BLK);
      P.seg(0, 0.015, 0.1, 0, -0.07, 0.12, 0.012, 0.026, GRY);
      L.box(0, 0.045, 0.15, 0.02, 0.03, 0.3, [60, 50, 40]); L.seg(0, 0.05, -0.11, 0, 0.025, -0.42, 0.015, 0.04, WOOD); L.box(0, 0.05, 0.66, 0.009, 0.009, 0.22, STL); L.box(0, 0.125, 0.05, 0.017, 0.017, 0.15, BLK);
    });
    F.GUNS.mg = mk(false, 0.32, 0.4, (P, L) => {
      P.box(0, 0.05, 0.05, 0.026, 0.042, 0.2, BLK); P.box(0, 0.1, 0.05, 0.022, 0.008, 0.16, GRY); P.seg(0, 0.012, -0.03, 0, -0.085, -0.06, 0.015, 0.021, WOOD);
      P.seg(0, 0.06, -0.15, 0, 0.055, -0.4, 0.014, 0.012, WOOD); P.seg(0, -0.02, -0.15, 0, 0.0, -0.4, 0.014, 0.012, WOOD); P.box(0, 0.028, -0.4, 0.017, 0.05, 0.008, WOOD);
      P.box(-0.012, -0.05, 0.1, 0.045, 0.055, 0.065, OLV); P.box(0.02, 0.07, 0.1, 0.05, 0.006, 0.02, [150, 120, 60]);
      P.box(0, 0.055, 0.52, 0.01, 0.01, 0.27, STL); P.box(0, 0.03, 0.4, 0.008, 0.008, 0.15, GRY); P.box(0, 0.055, 0.82, 0.015, 0.015, 0.035, BLK); P.box(0, 0.13, 0.2, 0.006, 0.006, 0.06, BLK);
      P.seg(-0.012, 0.03, 0.55, -0.03, 0.02, 0.33, 0.004, 0.004, BLK); P.seg(0.012, 0.03, 0.55, 0.03, 0.02, 0.33, 0.004, 0.004, BLK);
      L.box(0, 0.05, 0.12, 0.026, 0.042, 0.28, BLK); L.seg(0, 0.05, -0.15, 0, 0.03, -0.4, 0.015, 0.045, WOOD); L.box(0, 0.055, 0.6, 0.011, 0.011, 0.25, STL); L.box(-0.012, -0.05, 0.1, 0.045, 0.055, 0.065, OLV);
    });
    // An old pump shotgun: wooden stock and slide, a long plain barrel with the magazine tube under it.
    F.GUNS.shotgun = mk(false, 0.3, 0.36, (P, L) => {
      P.box(0, 0.04, 0.04, 0.019, 0.028, 0.12, BLK); P.box(0, 0.052, 0.46, 0.012, 0.012, 0.32, STL); P.box(0, 0.026, 0.4, 0.01, 0.01, 0.25, STL); P.box(0, 0.024, 0.3, 0.022, 0.022, 0.08, WOOD);
      P.seg(0, 0.03, -0.08, 0, -0.005, -0.42, 0.016, 0.036, WOOD); P.seg(0, 0.012, -0.02, 0, -0.07, -0.05, 0.012, 0.018, WOOD); P.box(0, 0.068, 0.77, 0.004, 0.006, 0.004, STL);
      L.box(0, 0.04, 0.2, 0.02, 0.028, 0.3, BLK); L.box(0, 0.05, 0.6, 0.012, 0.012, 0.2, STL); L.seg(0, 0.03, -0.08, 0, -0.005, -0.42, 0.016, 0.04, WOOD);
    });
    // An old wartime submachine gun: a wooden stock, a fat slotted jacket round a short barrel, a straight magazine.
    F.GUNS.smg = mk(false, 0.24, 0.36, (P, L) => {
      P.box(0, 0.045, 0.06, 0.021, 0.026, 0.16, BLK); P.box(0, 0.05, 0.32, 0.018, 0.018, 0.1, GRY); for (let i = 0; i < 3; i++) P.box(0, 0.05, 0.26 + i * 0.055, 0.0185, 0.007, 0.012, [24, 24, 24]);
      P.seg(0, 0.03, -0.06, 0, -0.002, -0.4, 0.018, 0.038, WOOD); P.seg(0, 0.012, -0.02, 0, -0.075, -0.05, 0.013, 0.019, WOOD); P.box(0, 0.022, 0.17, 0.02, 0.014, 0.07, WOOD);
      P.seg(0, 0.02, 0.12, 0, -0.14, 0.125, 0.011, 0.018, GRY); P.box(0, 0.08, 0.38, 0.003, 0.012, 0.004, BLK); P.box(0, 0.08, -0.02, 0.008, 0.008, 0.008, BLK);
      L.box(0, 0.045, 0.14, 0.021, 0.026, 0.28, BLK); L.seg(0, 0.03, -0.06, 0, -0.002, -0.4, 0.018, 0.038, WOOD); L.seg(0, 0.02, 0.12, 0, -0.14, 0.125, 0.011, 0.018, GRY);
    });
    // A long battle rifle: wood, a straight magazine, a long muzzle.
    F.GUNS.battle = mk(false, 0.34, 0.42, (P, L) => {
      P.box(0, 0.045, 0.05, 0.021, 0.034, 0.17, BLK); P.seg(0, 0.012, -0.02, 0, -0.085, -0.05, 0.014, 0.02, WOOD); P.seg(0, 0.045, -0.12, 0, 0.012, -0.42, 0.017, 0.036, WOOD);
      P.box(0, 0.045, 0.34, 0.022, 0.026, 0.13, WOOD); P.box(0, 0.05, 0.6, 0.009, 0.009, 0.16, STL); P.box(0, 0.05, 0.79, 0.011, 0.011, 0.035, BLK); P.box(0, 0.08, 0.62, 0.005, 0.024, 0.006, BLK); P.box(0, 0.09, -0.04, 0.008, 0.01, 0.008, BLK);
      P.seg(0, 0.015, 0.1, 0, -0.1, 0.112, 0.012, 0.03, GRY);
      L.box(0, 0.045, 0.15, 0.021, 0.03, 0.31, [58, 50, 42]); L.seg(0, 0.045, -0.12, 0, 0.012, -0.42, 0.017, 0.036, WOOD); L.box(0, 0.05, 0.64, 0.01, 0.01, 0.18, STL); L.seg(0, 0.015, 0.1, 0, -0.1, 0.112, 0.012, 0.03, GRY);
    });
    // A light old carbine: one long piece of wood, a thin barrel, a stub of a magazine.
    F.GUNS.m1 = mk(false, 0.3, 0.4, (P, L) => {
      P.box(0, 0.03, 0.14, 0.02, 0.02, 0.28, WOOD); P.box(0, 0.055, 0.02, 0.018, 0.014, 0.12, GRY); P.seg(0, 0.022, -0.08, 0, 0.0, -0.4, 0.017, 0.038, WOOD); P.seg(0, 0.012, -0.03, 0, -0.06, -0.075, 0.014, 0.02, WOOD);
      P.box(0, 0.052, 0.5, 0.008, 0.008, 0.12, STL); P.box(0, 0.075, 0.6, 0.004, 0.014, 0.005, BLK); P.box(0, 0.08, -0.08, 0.008, 0.01, 0.008, BLK); P.seg(0, 0.015, 0.1, 0, -0.05, 0.108, 0.011, 0.02, GRY);
      L.box(0, 0.035, 0.14, 0.02, 0.026, 0.28, WOOD); L.seg(0, 0.022, -0.08, 0, 0.0, -0.4, 0.017, 0.038, WOOD); L.box(0, 0.052, 0.5, 0.009, 0.009, 0.12, STL);
    });
    // A rifle with a long barrel, a long curved magazine and folded legs: the light machine gun.
    F.GUNS.rpk = mk(false, 0.3, 0.4, (P, L) => {
      P.box(0, 0.04, 0.04, 0.02, 0.03, 0.15, BLK); P.box(0, 0.075, 0.02, 0.018, 0.008, 0.11, GRY); P.seg(0, 0.012, -0.02, 0, -0.085, -0.05, 0.014, 0.02, WOOD); P.seg(0, 0.04, -0.11, 0, 0.008, -0.39, 0.016, 0.042, WOOD);
      P.box(0, 0.042, 0.29, 0.022, 0.026, 0.1, WOOD); P.box(0, 0.05, 0.6, 0.01, 0.01, 0.23, STL); P.box(0, 0.08, 0.76, 0.005, 0.024, 0.007, BLK); P.box(0, 0.05, 0.84, 0.014, 0.014, 0.02, BLK);
      for (const s of [-1, 1]) P.seg(s * 0.012, 0.03, 0.7, s * 0.022, 0.018, 0.46, 0.004, 0.004, BLK);
      P.seg(0, 0.015, 0.1, 0, -0.08, 0.118, 0.012, 0.026, PLUM); P.seg(0, -0.08, 0.118, 0, -0.19, 0.185, 0.012, 0.025, PLUM);
      L.box(0, 0.045, 0.13, 0.02, 0.03, 0.26, [56, 52, 46]); L.seg(0, 0.04, -0.11, 0, 0.008, -0.39, 0.016, 0.04, WOOD); L.box(0, 0.05, 0.61, 0.011, 0.011, 0.24, STL); L.seg(0, 0.015, 0.1, 0, -0.19, 0.17, 0.012, 0.026, PLUM);
    });
    F.GUNS.pistol = mk(true, 0, 0, (P, L) => {
      P.box(0, 0.027, 0.03, 0.013, 0.016, 0.09, BLK); P.seg(0, 0.012, 0, 0, -0.095, -0.03, 0.013, 0.021, [54, 54, 52]); P.box(0, -0.004, 0.035, 0.012, 0.012, 0.045, [54, 54, 52]);
      L.box(0, 0.025, 0.03, 0.014, 0.018, 0.09, BLK); L.seg(0, 0.012, 0, 0, -0.095, -0.03, 0.013, 0.021, BLK);
    });
  })();

  // How the militia shoot each gun: rounds in a burst (least, and how many more), rounds in a magazine, what a round does
  // to you; and which of your weapons it is, if you take it from the ground.
  const GI = { ak: [2, 3, 22, 30, 'kr74'], carbine: [2, 3, 22, 30, 'mr4'], dmr: [2, 3, 22, 30, 'drakon'], mg: [4, 5, 60, 30, 'medved'], shotgun: [2, 3, 22, 30, 'marsh870'], pistol: [2, 3, 22, 30, 'kestrel17'],
    smg: [4, 4, 34, 24, 'volkov41'], battle: [1, 3, 20, 38, 'marshal7'], m1: [1, 2, 15, 27, 'homestead'], rpk: [4, 4, 45, 30, 'rook45'] };
  for (const k in GI) { const q = GI[k], g = F.GUNS[k]; g.id = k; g.b0 = q[0]; g.b1 = q[1]; g.rd = q[2]; g.dmg = q[3]; g.wpn = q[4]; }

  // ---- posing
  const v3 = () => [0, 0, 0];
  const R0 = v3(), U0 = v3(), F0 = v3(), Ub = v3(), Fb = v3(), Rc = v3(), Uc = v3(), Fc = v3(), Ft = v3(), Rh = v3(), Uh = v3(), Fh = v3(), Fh0 = v3();
  const Hc = v3(), Sh = v3(), El = v3(), W = v3(), Wg = v3(), Hj = v3(), Kn = v3(), Ft2 = v3(), pole = v3(), G0 = v3(), gf = v3(), gu = v3(), gr = v3(), tmp = v3();
  const bR = v3(), bU = v3(), bF = v3(), fwT = v3();
  const set = (o, a, ka, b, kb, c, kc) => { o[0] = a[0] * ka + b[0] * kb + c[0] * kc; o[1] = a[1] * ka + b[1] * kb + c[1] * kc; o[2] = a[2] * ka + b[2] * kb + c[2] * kc; return o; };
  const norm = o => { const l = Math.hypot(o[0], o[1], o[2]) || 1; o[0] /= l; o[1] /= l; o[2] /= l; return o; };
  const cross = (o, a, b) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; return o; };

  // Two-bone solve: where the middle joint E sits between S and T, bending toward pole. Returns how much the limb
  // had to stretch (1 = none). Without stretch, T is pulled in to what the limb can reach.
  function ik(S, T, pl, l1, l2, stretch, E) {
    let dx = T[0] - S[0], dy = T[1] - S[1], dz = T[2] - S[2], d = Math.hypot(dx, dy, dz) || 1e-6;
    const nx = dx / d, ny = dy / d, nz = dz / d, max = (l1 + l2) * 0.998; let k = 1;
    if (d > max) { if (stretch) k = d / max; else { d = max; T[0] = S[0] + nx * d; T[1] = S[1] + ny * d; T[2] = S[2] + nz * d; } }
    const L1 = l1 * k, L2 = l2 * k, a = clamp((L1 * L1 - L2 * L2 + d * d) / (2 * d), -L1, L1), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const pd = pl[0] * nx + pl[1] * ny + pl[2] * nz; let px = pl[0] - nx * pd, py = pl[1] - ny * pd, pz = pl[2] - nz * pd; const q = Math.hypot(px, py, pz) || 1;
    E[0] = S[0] + nx * a + px / q * h; E[1] = S[1] + ny * a + py / q * h; E[2] = S[2] + nz * a + pz / q * h;
    return k;
  }
  F.ik = ik;
  // Draw a limb piece from joint A to joint B. The piece is authored hanging down from its origin by len;
  // fw says which way its front should face, alt is used instead if the bone points straight along fw.
  function bone(mb, part, A, B, fw, alt, len, s) {
    let ux = A[0] - B[0], uy = A[1] - B[1], uz = A[2] - B[2]; const l = Math.hypot(ux, uy, uz) || 1e-6; ux /= l; uy /= l; uz /= l;
    let h = fw; if (Math.abs(fw[0] * ux + fw[1] * uy + fw[2] * uz) > 0.94) h = alt;
    let rx = h[1] * uz - h[2] * uy, ry = h[2] * ux - h[0] * uz, rz = h[0] * uy - h[1] * ux; const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    const k = l / len;
    bR[0] = rx * s; bR[1] = ry * s; bR[2] = rz * s; bU[0] = ux * k; bU[1] = uy * k; bU[2] = uz * k;
    bF[0] = (uy * rz - uz * ry) * s; bF[1] = (uz * rx - ux * rz) * s; bF[2] = (ux * ry - uy * rx) * s;
    part.emit(mb, A[0], A[1], A[2], bR, bU, bF);
  }
  F.bone = bone;

  // p (all optional): ph walk phase, walk 0..1 how fully in stride, run 0..1, crouch 0..1, aim 0..1, aimPitch,
  // alert 0..1 (weapon brought to the ready), carry (0 both hands, 1 right hand at the side, 2 slung), headYaw,
  // flinch 0..1, dead 0..1, fall (+1 onto the back, -1 onto the face), tilt (slope under a body), lie 0..1 (prone),
  // sit (1 driver with hands on the wheel, 2 passenger), fp (first person: no head or arms), noHead, gun (from F.GUNS
  // or {hi, lo, support, pistol}), extra (more Parts drawn in the gun's space), t (time, for breathing), seed.
  // B = [right, up, forward] to use instead of yaw. lo = draw the simple version.
  F.write = function (mb, kit, ox, oy, oz, yaw, p, lo, B) {
    const K = lo ? kit.lo : kit.hi, s = kit.s, sit = p.sit || 0;
    if (B) { set(R0, B[0], 1, B[0], 0, B[0], 0); set(U0, B[1], 1, B[1], 0, B[1], 0); set(F0, B[2], 1, B[2], 0, B[2], 0); }
    else { const sy = Math.sin(yaw), cy = Math.cos(yaw); R0[0] = cy; R0[1] = 0; R0[2] = sy; U0[0] = 0; U0[1] = 1; U0[2] = 0; F0[0] = sy; F0[1] = 0; F0[2] = -cy; }
    const dead = ease(clamp(p.dead || 0, 0, 1)), lie = p.lie || 0, fall = (p.fall || 1) >= 0 ? 1 : -1, sd0 = ((p.seed || 0) % 7) / 7 - 0.5;
    const th = dead * fall * (Math.PI / 2 + (p.tilt || 0)) - lie * Math.PI / 2, ct = Math.cos(th), st = Math.sin(th);
    set(Ub, U0, ct, F0, -st, F0, 0); set(Fb, F0, ct, U0, st, U0, 0);
    oy += 0.11 * s * Math.abs(st);
    const ph = p.ph || 0, k = (p.walk || 0) * (1 - dead), run = (p.run || 0) * k, aim = (p.aim || 0) * (1 - dead), fl = p.flinch || 0;
    const cr = clamp((p.crouch || 0) + Math.sin(Math.PI * clamp(p.dead || 0, 0, 1)) * (p.crumple === undefined ? 0.45 : p.crumple), 0, 1), A = k * (0.26 + 0.2 * run);
    const breath = Math.sin((p.t || 0) * 1.7 + (p.seed || 0)) * 0.004;
    const hipY = sit ? 0 : HIP - 0.012 - cr * 0.42 - A * A * 0.55 - k * 0.02 * Math.abs(Math.cos(ph)) + breath * 0.5, hipZ = sit ? 0 : -cr * 0.1, hipX = sit ? 0 : Math.sin(ph) * 0.012 * k;
    const pt = (o, x, y, z) => { o[0] = ox + (R0[0] * x + Ub[0] * y + Fb[0] * z) * s; o[1] = oy + (R0[1] * x + Ub[1] * y + Fb[1] * z) * s; o[2] = oz + (R0[2] * x + Ub[2] * y + Fb[2] * z) * s; return o; };
    pt(Hc, hipX, hipY, hipZ);
    // spine: twist then lean
    const tw = aim * 0.4 + Math.sin(ph) * 0.07 * k + fl * 0.25 + dead * sd0 * 0.3, lean = (p.lean || 0) + cr * 0.42 * (1 - dead) + run * 0.2 + aim * 0.1 - fl * 0.35 - (sit ? 0.08 : 0) + lie * -0.25;
    let c = Math.cos(tw), q = Math.sin(tw); set(Rc, R0, c, Fb, -q, Fb, 0); set(Ft, Fb, c, R0, q, R0, 0);
    c = Math.cos(lean); q = Math.sin(lean); set(Uc, Ub, c, Ft, q, Ft, 0); set(Fc, Ft, c, Ub, -q, Ub, 0);
    const em = (part, O, r, u, f) => { set(bR, r, s, r, 0, r, 0); set(bU, u, s, u, 0, u, 0); set(bF, f, s, f, 0, f, 0); part.emit(mb, O[0], O[1], O[2], bR, bU, bF); };
    const cp = (o, x, y, z) => { o[0] = Hc[0] + (Rc[0] * x + Uc[0] * y + Fc[0] * z) * s; o[1] = Hc[1] + (Rc[1] * x + Uc[1] * y + Fc[1] * z) * s; o[2] = Hc[2] + (Rc[2] * x + Uc[2] * y + Fc[2] * z) * s; return o; };
    em(K.pelvis, Hc, R0, Ub, Fb);
    // First person: the chest sits a little further back than it really is, so you see your boots past it.
    if (p.fp && !lo) { tmp[0] = Hc[0] - Fb[0] * 0.1 * s; tmp[1] = Hc[1] - Fb[1] * 0.1 * s; tmp[2] = Hc[2] - Fb[2] * 0.1 * s; em(K.fpChest, tmp, Rc, Uc, Fc); } else em(K.chest, Hc, Rc, Uc, Fc);
    if (!p.fp && !p.noHead) {
      const hy = clamp(p.headYaw || 0, -1.1, 1.1) - tw * 0.85 + dead * sd0, hp = -lean * 0.7 + aim * 0.12 + (p.headPitch || 0) - lie * 0.9;
      c = Math.cos(hy); q = Math.sin(hy); set(Rh, Rc, c, Fc, -q, Fc, 0); set(Fh0, Fc, c, Rc, q, Rc, 0);
      c = Math.cos(hp); q = Math.sin(hp); set(Uh, Uc, c, Fh0, q, Fh0, 0); set(Fh, Fh0, c, Uc, -q, Uc, 0);
      em(K.head, cp(tmp, 0, NECK, 0.01), Rh, Uh, Fh);
    }
    // legs: feet go where the stride puts them, knees bend forward
    for (const sd of [-1, 1]) {
      const S = sd < 0 ? 'L' : 'R', f = ph + (sd > 0 ? Math.PI : 0);
      Hj[0] = Hc[0] + R0[0] * sd * HIPW * s; Hj[1] = Hc[1] + R0[1] * sd * HIPW * s; Hj[2] = Hc[2] + R0[2] * sd * HIPW * s;
      let fx, fy, fz;
      if (sit) { const ft = p.feet; fx = sd * (ft ? ft[0] : 0.14); fy = ft ? ft[1] : -0.4; fz = ft ? ft[2] : 0.46; }
      else {
        fx = sd * (0.1 + aim * 0.03 + cr * 0.05); fy = Math.max(0, -Math.sin(f)) * k * (0.07 + 0.16 * run); fz = aim * (sd < 0 ? 0.17 : -0.19) + cr * (sd < 0 ? 0.1 : -0.14) * (1 - aim) + A * Math.cos(f) + (p.fp ? 0.06 : 0);
        if (dead > 0) { const bent = (sd > 0) === (sd0 > 0); fx = lerp(fx, sd * (0.17 + (bent ? 0.1 : 0)), dead); fy = lerp(fy, bent ? 0.34 : 0.02, dead); fz = lerp(fz, bent ? 0.14 * fall : 0.02, dead); }
      }
      pt(Ft2, fx, fy, fz);
      set(pole, Fb, sit ? 0.6 : 1, R0, sd * 0.18, Ub, sit ? 1 : dead * 0.2 + 0.05);
      ik(Hj, Ft2, pole, THIGH * s, SHIN * s, false, Kn);
      bone(mb, K['th' + S], Hj, Kn, Fb, Ub, THIGH, s); bone(mb, K['sh' + S], Kn, Ft2, Fb, Ub, SHIN, s);
    }
    if (p.fp && p.fp !== 2) return;                       // fp 2 keeps the arms (at the wheel), still without head or weapon
    // the weapon: a few set positions, blended
    const gun = p.gun, pist = !!(gun && gun.pistol), carry = p.carry || 0, alert = Math.max(p.alert || 0, aim, run * 0.6), bobG = Math.sin(ph * 2) * 0.02 * k;
    let onR = 0, onL = 0;
    if (gun) {
      let px, py, pz, dx, dy, dz;
      if (sit) { px = 0.04; py = 0.2; pz = 0.3; dx = -0.1; dy = 0.95; dz = 0.25; onR = sit === 2 ? 1 : 0; onL = 0; }
      else if (pist) { px = 0.25; py = -0.02; pz = 0.05 + Math.cos(ph) * 0.1 * k; dx = 0; dy = -0.85; dz = 0.5; onR = 1; onL = aim; }
      else {
        const a = carry === 0 ? 1 : alert;
        if (carry === 2) { px = 0.03; py = 0.3; pz = -0.185; dx = -0.55; dy = 0.82; dz = 0.05; } else { px = 0.25; py = 0.0; pz = 0.08 + Math.cos(ph) * 0.09 * k; dx = 0; dy = -0.16; dz = 1; }
        px = lerp(px, 0.12, a); py = lerp(py, 0.3 + bobG, a); pz = lerp(pz, 0.2, a); dx = lerp(dx, -0.5, a); dy = lerp(dy, -0.42, a); dz = lerp(dz, 0.75, a);
        onR = carry === 2 ? a : 1; onL = a;
        // a wall close in front: the weapon held upright against the chest (or, slung, straight down the back)
        if (p.tuck > 0) { const q = p.tuck, b = carry === 2 ? a : 1; px = lerp(px, lerp(0.0, 0.07, b), q); py = lerp(py, lerp(0.22, 0.12, b), q); pz = lerp(pz, lerp(-0.185, 0.2, b), q); dx = lerp(dx, -0.08, q); dy = lerp(dy, 0.98, q); dz = lerp(dz, lerp(0, 0.04, b), q); if (b > 0) onL = Math.max(onL, q * b); }
      }
      cp(G0, px, py, pz); set(gf, Rc, dx, Uc, dy, Fc, dz);
      if (aim > 0 && !sit) {
        // shouldered (or a pistol pushed out at eye level), pointing where the body faces
        const ap = p.aimPitch || 0, ca = Math.cos(ap), sa = Math.sin(ap);
        set(tmp, Fb, ca, Ub, sa, Ub, 0);
        if (pist) cp(W, 0.03, 0.5, 0.5); else { cp(W, SHW - 0.045, SHY - 0.055, 0.03); const b = (gun.butt || 0.33) - 0.02; W[0] += tmp[0] * b * s; W[1] += tmp[1] * b * s - 0.03 * s; W[2] += tmp[2] * b * s; }
        const e = ease(aim) * (1 - (p.tuck || 0)); G0[0] = lerp(G0[0], W[0], e); G0[1] = lerp(G0[1], W[1], e); G0[2] = lerp(G0[2], W[2], e); gf[0] = lerp(gf[0], tmp[0], e); gf[1] = lerp(gf[1], tmp[1], e); gf[2] = lerp(gf[2], tmp[2], e);
      }
      if (dead > 0) { pt(W, 0.5 * (sd0 > 0 ? 1 : -1), 0.85, 0.02); G0[0] = lerp(G0[0], W[0], dead); G0[1] = lerp(G0[1], W[1], dead); G0[2] = lerp(G0[2], W[2], dead); gf[0] = lerp(gf[0], Ub[0], dead); gf[1] = lerp(gf[1], Ub[1], dead); gf[2] = lerp(gf[2], Ub[2], dead); onR *= 1 - dead; onL *= 1 - dead; }
      norm(gf);
      // the gun's own right and up: upright while held, flat on its side once dropped
      const ref = dead > 0.5 ? R0 : Math.abs(gf[0] * Uc[0] + gf[1] * Uc[1] + gf[2] * Uc[2]) > 0.9 ? Fc : Uc;
      norm(cross(gr, gf, ref)); if (ref === Fc && gf[0] * Uc[0] + gf[1] * Uc[1] + gf[2] * Uc[2] < 0) { gr[0] = -gr[0]; gr[1] = -gr[1]; gr[2] = -gr[2]; }
      cross(gu, gr, gf);
      em(lo ? gun.lo : gun.hi, G0, gr, gu, gf);
      if (p.extra && !lo) for (const x of p.extra) em(x, G0, gr, gu, gf);
    }
    // arms: hands on the weapon, on the wheel, or swinging free
    for (const sd of [-1, 1]) {
      const S = sd < 0 ? 'L' : 'R', on = sd > 0 ? onR : onL;
      cp(Sh, sd * SHW, SHY, 0);
      // on the wheel or the bars; handTurn swings both hands round with handlebars that have been turned
      if (sit === 1) { const hd = p.hands, hx = sd * (hd ? hd[0] : 0.15), ht = p.handTurn || 0, wt = p.wheelTurn || 0; cp(W, hx * Math.cos(ht) * Math.cos(wt), (hd ? hd[1] : 0.2) - hx * Math.sin(wt), (hd ? hd[2] : 0.4) - hx * Math.sin(ht)); }
      else if (sit) cp(W, sd * 0.15, 0.1, 0.3);
      else cp(W, sd * (0.245 - alert * 0.02), -0.02 - 0.03 * k, 0.05 - sd * Math.cos(ph) * 0.17 * k * (1 + run * 0.6) + run * 0.1);
      if (fl) { W[1] += fl * 0.1 * s; }
      if (on > 0) {
        const sp = sd > 0 ? -0.06 : (gun.support || 0) - 0.05, upo = sd > 0 ? -0.07 : -0.05, ro = sd > 0 ? 0.02 : -0.03;
        Wg[0] = G0[0] + (gf[0] * sp + gu[0] * upo + gr[0] * ro) * s; Wg[1] = G0[1] + (gf[1] * sp + gu[1] * upo + gr[1] * ro) * s; Wg[2] = G0[2] + (gf[2] * sp + gu[2] * upo + gr[2] * ro) * s;
        W[0] = lerp(W[0], Wg[0], on); W[1] = lerp(W[1], Wg[1], on); W[2] = lerp(W[2], Wg[2], on);
      }
      // a hand doing something of its own: armR / armL = where (chest space), armKR / armKL = how far toward it
      const ov = sd > 0 ? p.armR : p.armL, ok = sd > 0 ? (p.armKR || 0) : (p.armKL || 0);
      if (ov && ok > 0) { cp(Wg, ov[0], ov[1], ov[2]); W[0] = lerp(W[0], Wg[0], ok); W[1] = lerp(W[1], Wg[1], ok); W[2] = lerp(W[2], Wg[2], ok); }
      if (dead > 0) { pt(Wg, sd * (0.5 + sd * sd0 * 0.2), HIP + 0.33 + sd * sd0 * 0.5, 0.03); W[0] = lerp(W[0], Wg[0], dead); W[1] = lerp(W[1], Wg[1], dead); W[2] = lerp(W[2], Wg[2], dead); }
      const out = aim * (sd > 0 ? 0.6 : -0.3);
      set(pole, Rc, sd * (0.7 + out), Uc, -1 + aim * (sd > 0 ? 0.4 : 0), Fc, -0.35 + dead * 0.6);
      ik(Sh, W, pole, UARM * s, FARM * s, false, El);
      bone(mb, K['ua' + S], Sh, El, Fc, Uc, UARM, s); bone(mb, K['fa' + S], El, W, Fc, Uc, FARM, s);
    }
    if (!lo) {
      // a tool in the right hand (a hoe, an axe): drawn from the hand out to tool.to (chest space), authored hanging down by len
      if (p.tool) { cp(Wg, p.tool.to[0], p.tool.to[1], p.tool.to[2]); bone(mb, p.tool.m, W, Wg, Fc, Uc, p.tool.len, s); }
      // something carried on the head (a water pot), or held in front (a net)
      if (p.onHead) em(p.onHead, cp(tmp, 0, 0.84, -0.01), Rc, Uc, Fc);
      if (p.held) em(p.held, cp(tmp, 0, 0.17, 0.33), Rc, Uc, Fc);                // something carried in both arms (0.13)
    }
  };
  // Far people (villagers, other players; f-main sets F.far = {mb, x, z, pxK} while it draws them): anyone past 60 m goes
  // into F.far.mb, drawn without the dither, and is never thinner than 2 pixels (a man is about 0.5 m wide), as enemies are.
  const write0 = F.write;
  F.write = function (mb, kit, ox, oy, oz, yaw, p, lo, B) {
    const fr = F.far, d = fr && !p.sit ? Math.hypot(ox - fr.x, oz - fr.z) : 0;
    if (d <= 60) return write0(mb, kit, ox, oy, oz, yaw, p, lo, B);
    const m = fr.mb, i0 = m.n, wk = Math.min(4, 4 * d / fr.pxK); write0(m, kit, ox, oy, oz, yaw, p, lo, B);
    if (wk > 1 && !((p.lie || 0) > 0.5) && !((p.dead || 0) > 0.5)) { const f = m.f; for (let i = i0; i < m.n; i++) { f[i * 4] = ox + (f[i * 4] - ox) * wk; f[i * 4 + 2] = oz + (f[i * 4 + 2] - oz) * wk; } }
  };

  // Flatten part of a mesh onto the ground along the light, for a body-shaped shadow.
  // ground(x, z) gives the height to drop it onto. ly is clamped so low sun does not throw it to the horizon.
  F.shadow = function (out, src, i0, i1, lx, ly, lz, ground) {
    ly = Math.max(ly, 0.22); out.grow(i1 - i0);
    for (let i = i0; i < i1; i++) {
      const fo = i * 4, x = src.f[fo], y = src.f[fo + 1], z = src.f[fo + 2], g = ground(x, z), t = Math.max(0, y - g) / ly, nx = x - lx * t, nz = z - lz * t;
      out.v(nx, ground(nx, nz) + 0.04, nz, 0, 0, 0, 255);
    }
  };

  // ---- who wears what
  const SKINS = [[168, 128, 98], [150, 112, 84], [128, 92, 66], [104, 74, 54], [184, 146, 116]], HAIRS = [[30, 26, 24], [44, 34, 26], [70, 54, 38], [90, 88, 84]];
  // Civilian and surplus clothing by the kind of country the militia lives in.
  const PAL = {
    green: { shirts: [[84, 90, 62], [70, 78, 56], [96, 84, 60], [66, 74, 84], [110, 70, 52], [74, 74, 70]], trousers: [[70, 74, 54], [58, 62, 48], [62, 66, 80], [88, 78, 58]], gear: [[58, 62, 46], [48, 50, 44], [84, 74, 54]] },
    dry: { shirts: [[150, 130, 96], [128, 112, 82], [168, 150, 118], [104, 96, 76], [120, 84, 60], [96, 104, 110]], trousers: [[128, 112, 82], [104, 92, 70], [84, 80, 70], [70, 74, 88]], gear: [[96, 84, 60], [70, 66, 52], [120, 104, 76]] },
    cold: { shirts: [[150, 150, 146], [96, 100, 104], [74, 80, 86], [120, 116, 104], [84, 70, 60], [176, 176, 170]], trousers: [[84, 86, 88], [66, 68, 72], [110, 108, 100], [58, 60, 66]], gear: [[60, 62, 62], [84, 84, 80], [48, 50, 52]] }
  };
  const BIOME_PAL = { forest: 'green', jungle: 'green', plains: 'green', coast: 'green', swamp: 'green', terraces: 'green', savannah: 'dry', desert: 'dry', badlands: 'dry', snow: 'cold', tundra: 'cold' };
  const HATS = ['cap', 'beanie', 'boonie', 'wrap', 'bandana', '', ''];
  // role: 'guard' | 'sentry' | 'patrol' | 'escort' | 'target'. r = a random source; biome = the country they stand in.
  function militiaLook(role, r, biome) {
    const pal = PAL[BIOME_PAL[biome] || 'green'], pick = a => a[(r() * a.length) | 0];
    const o = { skin: pick(SKINS), hair: pick(HAIRS), shirt: pick(pal.shirts), trousers: pick(pal.trousers), boots: r() < 0.5 ? [44, 40, 36] : [96, 78, 56], scale: 0.95 + r() * 0.1, beard: r() < 0.45, bald: r() < 0.12, sleeves: pick(['long', 'long', 'rolled', 'short']) };
    const gear = pick(pal.gear);
    if (role === 'target') return Object.assign(o, { coat: [196, 186, 160], trousers: [70, 66, 58], boots: [40, 36, 32], hat: 'beret', hatCol: [176, 40, 34], holster: true, sleeves: 'long', beard: true, bald: false, shades: r() < 0.5, scale: 1.0, scarf: [150, 40, 36] });
    // An officer: a clean pressed uniform, a peaked cap with a badge, a pistol at the belt and no rifle.
    // A heavy gunner: full armour, a helmet, pads and gloves, a big pack of belts. Bigger than the rest.
    if (role === 'heavy') return Object.assign(o, { shirt: dk(gear, 0.9), trousers: dk(gear, 0.85), vest: 'carrier', vestCol: [42, 44, 40], pouchCol: [56, 58, 52], hat: 'helmet', hatCol: [50, 54, 46], pads: [40, 40, 38], gloves: [34, 34, 32], pack: [52, 54, 48], scale: 1.09, band: [196, 150, 50], sleeves: 'long', shades: false });
    // A guard in a vest and helmet: the vest stops a body shot, so aim for the head.
    if (role === 'armoured') return Object.assign(o, { vest: 'carrier', vestCol: [48, 50, 46], pouchCol: dk(gear, 0.8), hat: 'helmet', hatCol: dk(gear, 0.85), sleeves: 'long', band: [196, 150, 50] });
    if (role === 'officer') return Object.assign(o, { shirt: [74, 82, 62], trousers: [70, 78, 58], boots: [30, 28, 26], sleeves: 'long', hat: 'beret', hatCol: [44, 48, 40], holster: true, band: [176, 40, 34], shades: r() < 0.3, beard: r() < 0.25, bald: false, vest: '', scale: 1.0 + r() * 0.04 });
    if (role === 'escort') return Object.assign(o, { shirt: [52, 56, 50], trousers: [50, 52, 48], boots: [36, 34, 32], vest: 'carrier', vestCol: [40, 42, 40], pouchCol: [52, 54, 50], hat: r() < 0.6 ? 'helmet' : 'cap', hatCol: [44, 46, 44], shades: r() < 0.6, ears: true, radio: true, pads: [36, 36, 36], gloves: [34, 34, 32], band: [176, 40, 34], sleeves: 'long', beard: r() < 0.3, scale: 1.0 + r() * 0.05 });
    if (role === 'sentry') return Object.assign(o, { vest: 'bandolier', vestCol: gear, hat: r() < 0.6 ? 'boonie' : 'wrap', hatCol: pick(pal.shirts), scarf: pick(pal.gear), band: [196, 150, 50] });
    // A sniper: drab, a scarf over the face, a floppy hat, nothing that shines.
    if (role === 'sniper') return Object.assign(o, { shirt: dk(gear, 1.05), trousers: dk(gear, 0.9), vest: 'rig', vestCol: dk(gear, 0.8), pouchCol: dk(gear, 0.7), hat: 'boonie', hatCol: dk(gear, 0.95), scarf: dk(gear, 0.85), sleeves: 'long', band: null, shades: false });
    // Another armed group, at war with the militia as much as with you: black, with blue headbands and armbands.
    if (role === 'rival') return Object.assign(o, { shirt: [38, 38, 40], trousers: [46, 46, 48], boots: [30, 28, 26], vest: pick(['rig', 'carrier', 'bandolier']), vestCol: [56, 58, 52], pouchCol: [44, 46, 42], hat: 'bandana', hatCol: [44, 86, 150], band: [44, 86, 150], sleeves: pick(['long', 'rolled']), scarf: r() < 0.4 ? [44, 86, 150] : null });
    if (role === 'patrol') return Object.assign(o, { vest: 'rig', vestCol: gear, pouchCol: dk(gear, 0.8), pack: pick(pal.gear), roll: r() < 0.6 ? pick(pal.shirts) : null, hat: pick(['boonie', 'cap', 'wrap', 'beanie']), hatCol: pick(pal.gear), sleeves: 'long', band: [196, 150, 50] });
    return Object.assign(o, { vest: pick(['rig', 'rig', 'bandolier', '']), vestCol: gear, hat: pick(HATS), hatCol: pick(pal.shirts), scarf: r() < 0.3 ? pick(pal.shirts) : null, band: [196, 150, 50] });
  };
  F.militiaKit = (role, r, biome) => F.kit(militiaLook(role, r, biome));
  // A rival militia band, the Red Scarves: the same sort of men, marked out by red headscarves and armbands.
  F.bandKit = (r, biome) => F.kit(Object.assign(militiaLook('patrol', r, biome), { hat: 'bandana', hatCol: [168, 44, 36], band: [168, 44, 36], scarf: r() < 0.5 ? [150, 40, 32] : null }));
  // People who live here and carry no weapon: brighter clothes, no webbing, no armband.
  const BRIGHT = [[176, 84, 60], [70, 110, 150], [190, 170, 110], [120, 150, 96], [210, 204, 190], [140, 90, 130], [200, 140, 70]];
  F.civKit = function (r, biome) {
    const pal = PAL[BIOME_PAL[biome] || 'green'], pick = a => a[(r() * a.length) | 0];
    return F.kit({ skin: pick(SKINS), hair: pick(HAIRS), shirt: pick(BRIGHT), trousers: pick(pal.trousers), boots: [96, 78, 56], scale: 0.9 + r() * 0.12, beard: r() < 0.25, bald: r() < 0.1, sleeves: pick(['short', 'rolled', 'long']),
      hat: pick(['', '', 'cap', 'boonie', 'wrap']), hatCol: pick(pal.shirts), scarf: r() < 0.25 ? pick(BRIGHT) : null });
  };
  // A child: small, in bright clothes.
  F.kidKit = (r, biome) => { const pal = PAL[BIOME_PAL[biome] || 'green'], pick = a => a[(r() * a.length) | 0]; return F.kit({ skin: pick(SKINS), hair: pick(HAIRS), shirt: pick(BRIGHT), trousers: pick(pal.trousers), boots: [80, 64, 48], scale: 0.56 + r() * 0.12, sleeves: 'short' }); };
  // ---- your own soldier: what can be chosen, and the kit built from those choices
  // Each uniform: shirt, trousers, the patches of its pattern (none for a plain one), and the colours of helmet and webbing that go with it.
  F.LOOK = {
    uniform: [
      ['woodland', 'Woodland camo', { shirt: [84, 90, 66], camo: [58, 64, 46], trousers: [80, 86, 64], hat: [86, 90, 66], gear: [104, 94, 70] }],
      ['olive', 'Olive drab', { shirt: [84, 90, 66], trousers: [80, 86, 64], hat: [82, 88, 64], gear: [96, 92, 70] }],
      ['jungle', 'Jungle stripe', { shirt: [72, 86, 56], camo: [38, 46, 34], trousers: [66, 80, 52], hat: [70, 84, 56], gear: [62, 70, 48] }],
      ['desert', 'Desert tan', { shirt: [176, 156, 120], trousers: [168, 148, 112], hat: [172, 152, 116], gear: [140, 122, 90] }],
      ['dcamo', 'Desert camo', { shirt: [176, 156, 120], camo: [126, 102, 74], trousers: [168, 148, 112], hat: [170, 150, 114], gear: [140, 122, 90] }],
      ['snow', 'Snow white', { shirt: [206, 208, 204], trousers: [198, 200, 198], hat: [204, 206, 202], gear: [150, 152, 148], boots: [70, 68, 64] }],
      ['scamo', 'Snow camo', { shirt: [206, 208, 204], camo: [128, 134, 138], trousers: [198, 200, 198], hat: [204, 206, 202], gear: [150, 152, 148], boots: [70, 68, 64] }],
      ['urban', 'Urban grey', { shirt: [104, 108, 110], camo: [68, 72, 76], trousers: [96, 100, 102], hat: [98, 102, 104], gear: [70, 72, 74], boots: [44, 42, 40] }],
      ['black', 'Black', { shirt: [44, 46, 48], trousers: [40, 42, 44], hat: [42, 44, 46], gear: [56, 58, 58], boots: [34, 32, 30] }]
    ],
    sleeves: [['long', 'Long'], ['rolled', 'Rolled'], ['short', 'Short']],
    hat: [['helmet', 'Helmet'], ['cap', 'Cap'], ['boonie', 'Boonie hat'], ['beanie', 'Beanie'], ['bandana', 'Bandana'], ['beret', 'Beret'], ['none', 'Bare head']],
    skin: [['s1', 'Fair', [196, 158, 128]], ['s2', 'Light', [168, 128, 98]], ['s3', 'Tan', [146, 108, 80]], ['s4', 'Brown', [116, 82, 58]], ['s5', 'Dark', [84, 58, 42]]],
    hair: [['black', 'Black', [30, 26, 24]], ['brown', 'Brown', [58, 44, 32]], ['fair', 'Fair', [150, 122, 76]], ['red', 'Red', [124, 62, 34]], ['grey', 'Grey', [128, 126, 122]], ['bald', 'Shaved', null]],
    vest: [['carrier', 'Plate carrier'], ['rig', 'Chest rig'], ['bandolier', 'Bandolier'], ['none', 'None']],
    gloves: [['black', 'Black', [44, 44, 40]], ['tan', 'Tan', [150, 128, 92]], ['olive', 'Olive', [74, 82, 58]], ['grey', 'Grey', [98, 100, 100]], ['coyote', 'Coyote', [122, 96, 66]], ['none', 'Bare hands', null]],
    glovecut: [['full', 'Full fingers'], ['fingerless', 'Fingerless']],
    // sleeve colour: the uniform's own, or a plain shirt of another colour under it
    armcol: [['match', 'Match uniform', null], ['olive', 'Olive', [84, 90, 66]], ['tan', 'Tan', [170, 150, 116]], ['black', 'Black', [46, 48, 50]], ['grey', 'Grey', [110, 114, 116]], ['navy', 'Navy', [52, 60, 80]], ['brown', 'Brown', [96, 74, 54]]],
    // things that are simply on or off
    toggles: [['beard', 'Beard'], ['shades', 'Sunglasses'], ['paint', 'Face paint'], ['scarf', 'Neck scarf'], ['headset', 'Headset'], ['pack', 'Backpack'], ['pads', 'Knee pads'], ['watch', 'Watch'], ['tape', 'Wrist tape'], ['tattoo', 'Forearm tattoo']]
  };
  F.LOOK_DEFAULT = { uniform: 'woodland', sleeves: 'long', hat: 'helmet', skin: 's2', hair: 'brown', vest: 'carrier', gloves: 'black', glovecut: 'full', armcol: 'match', beard: false, shades: false, paint: false, scarf: false, headset: true, pack: true, pads: true, watch: true, tape: false, tattoo: false };
  // Turn a set of choices (missing or unknown ones fall back to the default) into colours and flags.
  F.lookOf = function (sel) {
    const L = Object.assign({}, F.LOOK_DEFAULT), s = sel || {};
    for (const k in L) { const opts = F.LOOK[k]; if (opts) { if (opts.some(o => o[0] === s[k])) L[k] = s[k]; } else if (typeof s[k] === 'boolean') L[k] = s[k]; }
    const row = k => F.LOOK[k].find(o => o[0] === L[k]);
    L.u = row('uniform')[2]; L.skinCol = row('skin')[2]; L.hairCol = row('hair')[2]; L.gloveCol = row('gloves')[2]; L.armCol = row('armcol')[2] || L.u.shirt;
    return L;
  };
  // o: { nvg: carrying night vision, look: the choices made on the character screen }.
  F.playerKit = function (o) {
    const L = F.lookOf(o && o.look), u = L.u, paint = u.shirt[0] > 150 ? (u.shirt[2] > 180 ? [150, 156, 160] : [120, 98, 70]) : [50, 58, 42];
    return F.kit({ skin: L.skinCol, hair: L.hairCol || [40, 34, 30], bald: !L.hairCol, beard: L.beard && !!L.hairCol, shirt: u.shirt, camo: u.camo || null, trousers: u.trousers, boots: u.boots || [110, 92, 68],
      gloves: L.gloveCol || L.skinCol, vest: L.vest === 'none' ? '' : L.vest, vestCol: u.gear, pouchCol: dk(u.gear, 0.88), pack: L.pack ? dk(u.gear, 0.85) : null,
      hat: L.hat === 'none' ? '' : L.hat, hatCol: L.hat === 'beret' ? [92, 40, 34] : L.hat === 'beanie' || L.hat === 'bandana' ? dk(u.gear, 0.7) : u.hat, ears: L.headset, radio: L.vest !== 'none', pads: L.pads ? dk(u.gear, 0.6) : null,
      sleeves: L.sleeves, arms: L.armcol !== 'match' ? L.armCol : null, watch: L.watch, shades: L.shades, scarf: L.scarf ? dk(u.shirt, 0.72) : null, paint: L.paint ? paint : null, nvg: !!(o && o.nvg) && L.hat === 'helmet' });
  };
})(window.G);
