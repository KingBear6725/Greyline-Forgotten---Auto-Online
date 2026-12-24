'use strict';
// Greyline - the first-person weapon models: each gun built from shaped parts, with the pieces that move
// (slide, bolt, pump, magazine, cylinder, break-open barrels) kept separate so they can be animated, plus the
// soldier's gloved hands and sleeves, spent cases and the muzzle flash.
// Gun space: +z toward the muzzle, +y up, +x right, origin at the top of the grip where the hand sits.
(function (G) {
  const BLK = [40, 42, 44], DGR = [50, 52, 54], GRY = [62, 64, 66], STL = [92, 96, 100], LST = [132, 136, 140], WOOD = [112, 76, 48], TAN = [150, 130, 96], OLV = [72, 80, 58];
  const BRS = [178, 142, 62], RED = [150, 44, 36], GLS = [66, 92, 116], RUB = [30, 30, 30], PLUM = [96, 54, 42], DRK = [22, 22, 24], GLV = [118, 104, 78], GL2 = [70, 64, 52], FNG = [118, 104, 78], SLV = [84, 90, 66], SL2 = [58, 64, 46];
  const dk = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  // A bar with its corners knocked off, so barrels, scopes and suppressors read as round.
  const rnd = (P, x, y, z0, z1, r, c) => { const zc = (z0 + z1) / 2, hz = Math.abs(z1 - z0) / 2; P.box(x, y, zc, r, r * 0.42, hz, c); P.box(x, y, zc, r * 0.42, r, hz, c); P.box(x, y, zc, r * 0.76, r * 0.76, hz, c); };
  // Accessory rail: a strip with cross slots.
  const rail = (P, y, z0, z1, w, c) => { P.box(0, y, (z0 + z1) / 2, w, 0.004, (z1 - z0) / 2, c); for (let z = z0 + 0.01; z < z1 - 0.004; z += 0.022) P.box(0, y + 0.0065, z, w * 0.9, 0.003, 0.006, c); };
  // Trigger and trigger guard hanging under the receiver.
  const tg = (P, y, z0, z1, c) => { P.box(0, y, (z0 + z1) / 2, 0.005, 0.0025, (z1 - z0) / 2, c); P.box(0, y + 0.018, z1, 0.005, 0.02, 0.0025, c); P.seg(0, y + 0.034, z0 + 0.026, 0, y + 0.01, z0 + 0.034, 0.003, 0.004, STL); };
  // Rear sight: two ears with a gap, so the front post shows between them when you aim.
  const notch = (P, y, z, c) => { for (const sx of [-1, 1]) P.box(sx * 0.0065, y - 0.004, z, 0.0028, 0.006, 0.004, c); P.box(0, y - 0.012, z, 0.0095, 0.003, 0.004, c); };
  function scope(P, y, zc, len, tube, obj, ocu, base) {
    rnd(P, 0, y, zc - len, zc + len, tube, BLK); rnd(P, 0, y, zc + len, zc + len + 0.055, obj, BLK); rnd(P, 0, y, zc - len - 0.045, zc - len, ocu, BLK);
    P.box(0, y, zc + len + 0.056, obj * 0.78, obj * 0.78, 0.001, GLS); P.box(0, y, zc - len - 0.046, ocu * 0.7, ocu * 0.7, 0.001, DRK); rnd(P, 0, y, zc - len - 0.058, zc - len - 0.045, ocu * 1.08, RUB);
    P.box(0, y + tube + 0.008, zc, 0.009, 0.009, 0.009, BLK); P.box(tube + 0.008, y, zc, 0.009, 0.009, 0.009, BLK); P.box(0, y + tube + 0.018, zc, 0.0095, 0.002, 0.0095, GRY);
    for (const dz of [-len * 0.55, len * 0.55]) { P.box(0, (y + base) / 2 - tube * 0.2, zc + dz, 0.007, (y - base) / 2 + tube * 0.2, 0.009, DGR); P.box(0, y, zc + dz, tube + 0.004, tube + 0.004, 0.007, DGR); }
  }
  // An eight-sided frame to look through: rx, ry half the size of the hole, t how thick the rim is.
  const loop = (P, y, z0, z1, rx, ry, t, c) => {
    const zc = (z0 + z1) / 2, hz = Math.abs(z1 - z0) / 2, kx = rx * 0.55, ky = ry * 0.55, X = rx + t, Y = ry + t;
    for (const s of [-1, 1]) {
      P.box(0, y + s * Y, zc, kx + t, t, hz, c); P.box(s * X, y, zc, t, ky + t, hz, c);
      for (const q of [-1, 1]) P.seg(s * kx, y + q * Y, zc, s * X, y + q * ky, zc, hz, t, c);
    }
  };
  // A sight you look through with a lit mark in it. The mark is not part of the model: it is drawn where the rounds go,
  // and shows only while that lies inside the glass (weapons.js, draw). Returns what that needs to know.
  const TUBE = (P, y, z0, z1, r0, r1, t, c, kind) => { for (let i = 0; i < 4; i++) { const r = r0 + (r1 - r0) * (i + 0.5) / 4; loop(P, y, z0 + (z1 - z0) * i / 4, z0 + (z1 - z0) * (i + 1) / 4, r, r, i === 0 || i === 3 ? t * 1.5 : t, i === 0 ? RUB : c); } return { k: kind, z: z0, rx: r0, ry: r0 }; };
  function suppressor(len, r) { const P = new G.Parts(); rnd(P, 0, 0, 0, len, r, BLK); rnd(P, 0, 0, 0, 0.012, r * 1.06, DGR); rnd(P, 0, 0, len - 0.01, len, r * 1.04, DGR); P.box(0, 0, len + 0.0005, r * 0.3, r * 0.3, 0.0005, DRK); return P; }

  // What each weapon is built from. rcv receiver, st stock, hgt handguard, mg magazine, mz muzzle device, si sights.
  const SPEC = {
    hornet5: { rcv: 'tube', st: 'fixed', hgt: 'slim', mg: 'curve', mz: 'none', si: 'drum' },
    uhlan45: { rcv: 'box', st: 'fold', hgt: 'slim', mg: 'smg45', mz: 'none', si: 'flip', chg: 'left', lower: DGR },
    volkov41: { rcv: 'box', st: 'wood', hgt: 'wood', mg: 'smg45', mz: 'cone', si: 'drum', lower: DGR, grip: WOOD },
    merlin3: { rcv: 'box', st: 'fixed', hgt: 'vent', mg: 'stanag', mz: 'cage', si: 'flip', lower: DGR },
    swift36: { rcv: 'box', st: 'fold', hgt: 'rail', mg: 'stanag', mz: 'cage', si: 'flip', lower: BLK },
    warden9: { rcv: 'tube', st: 'fold', hgt: 'round', mg: 'straight', mz: 'none', si: 'drum' },
    fulmar303: { rcv: 'bolt', st: 'sport', hgt: 'stock', mg: 'straight5', mz: 'none', si: 'ak' },
    homestead: { rcv: 'm14', st: 'm14', hgt: 'stock', mg: 'straight5', mz: 'none', si: 'ak' },
    marshal7: { rcv: 'box', st: 'wood', hgt: 'wood', mg: 'straight', mz: 'long', si: 'drum', lower: BLK, grip: WOOD, chg: 'left' },
    terrier12: { rcv: 'ak', st: 'fold', hgt: 'slim', mg: 'box12', mz: 'cage', si: 'ak', magCol: BLK },
    rook45: { rcv: 'ak', st: 'wood', hgt: 'wood', mg: 'ak45', mz: 'cone', si: 'ak', magCol: PLUM },
    anvil50: { rcv: 'bolt', st: 'thumb', hgt: 'stock', mg: 'straight5', mz: 'huge', si: 'big', big: 1 },
    nightjar68: { rcv: 'ar', st: 'skel', hgt: 'round', mg: 'straight', mz: 'long', si: 'med', magCol: BLK },
    cutlass45: { rcv: 'tube', st: 'wood', hgt: 'vent', mg: 'box12', mz: 'cone', si: 'drum', grip: WOOD },
    boulder338: { rcv: 'pk', st: 'skel', hgt: 'heat', mg: 'belt', mz: 'huge', si: 'pk' },
    kr74: { rcv: 'ak', st: 'wood', hgt: 'wood', mg: 'ak', mz: 'brake', si: 'ak', magCol: PLUM },
    mr4: { rcv: 'ar', st: 'tele', hgt: 'round', mg: 'stanag', mz: 'cage', si: 'handle' },
    corsair17: { rcv: 'box', st: 'fold', hgt: 'rail', mg: 'straight', mz: 'cage', si: 'flip', recip: true, lower: [128, 110, 80], magCol: [122, 106, 78] },
    sable12: { rcv: 'ak', st: 'fixed', hgt: 'slim', mg: 'box12', mz: 'none', si: 'ak', magCol: BLK },
    drakon: { rcv: 'ak', st: 'skel', hgt: 'vent', mg: 'curve10', mz: 'long', si: 'pso', cheek: true },
    ranger14: { rcv: 'm14', st: 'm14', hgt: 'stock', mg: 'straight', mz: 'long', si: 'med' },
    longbow700: { rcv: 'bolt', st: 'sport', hgt: 'stock', mg: 'none', mz: 'none', si: 'big' },
    winterhawk: { rcv: 'bolt', st: 'thumb', hgt: 'stock', mg: 'straight5', mz: 'big', si: 'big' },
    medved: { rcv: 'pk', st: 'skel', hgt: 'pk', mg: 'belt', mz: 'cone', si: 'pk' },
    sawyer249: { rcv: 'saw', st: 'tube', hgt: 'heat', mg: 'beltL', mz: 'cage', si: 'pk' }
  };

  function long(d, m, M) {
    const P = M.body, c = m.c, f = m.f, hv = m.heavy ? 1.25 : 1, BY = 0.05, h1 = 0.2 + m.hg, hm = 0.2 + m.hg / 2, st = m.stock || 0.25, zb = -0.12, ze = zb - st;
    const B = M.bolt = new G.Parts(), muzzle = h1 + m.L - m.hg * 0.4, one = m.st === 'sport' || m.st === 'thumb' || m.st === 'm14';
    let top = 0.081, recip = false;
    M.by = BY; M.muzzle = muzzle; M.butt = -ze; M.boltKind = 'handle'; M.boltT = 0.07; M.portDir = [1.6, 1.1, -0.4];
    // ---- receiver
    if (m.rcv === 'ak') {
      P.box(0, 0.038, 0.04, 0.02, 0.027, 0.16, c); P.box(0, 0.072, 0.02, 0.018, 0.009, 0.12, GRY);
      for (let i = 0; i < 4; i++) P.box(0, 0.0815, -0.07 + i * 0.05, 0.015, 0.0015, 0.004, dk(GRY, 0.75));
      P.box(0, 0.084, 0.155, 0.01, 0.004, 0.02, c); P.seg(0, 0.086, 0.14, 0, 0.088, 0.2, 0.005, 0.002, BLK); notch(P, 0.097, 0.2, BLK);
      P.box(0.0205, 0.058, 0.07, 0.001, 0.008, 0.032, DRK); P.box(0.0212, 0.034, 0.0, 0.001, 0.004, 0.04, GRY);
      B.box(0.0195, 0.058, 0.065, 0.002, 0.007, 0.03, LST); B.box(0.03, 0.06, 0.09, 0.012, 0.004, 0.006, STL);
      M.port = [0.03, 0.065, 0.07]; M.boltPos = [0.036, 0.06, 0.09]; recip = true;
    } else if (m.rcv === 'ar') {
      P.box(0, 0.058, 0.04, 0.02, 0.021, 0.16, c); P.box(0, 0.022, 0.015, 0.019, 0.016, 0.125, c); P.box(0, 0.012, 0.105, 0.02, 0.026, 0.036, c);
      P.box(0.0205, 0.058, 0.07, 0.001, 0.009, 0.032, GRY); P.box(0.026, 0.062, -0.02, 0.006, 0.005, 0.008, c); P.box(0.024, 0.064, 0.02, 0.005, 0.007, 0.008, c);
      P.box(-0.0195, 0.03, 0.04, 0.001, 0.004, 0.01, GRY); for (const z of [-0.085, 0.13]) P.box(0.0195, 0.036, z, 0.001, 0.004, 0.004, LST);
      B.box(0, 0.082, -0.115, 0.022, 0.004, 0.008, GRY); B.box(0, 0.0805, -0.07, 0.006, 0.003, 0.045, GRY);
      M.port = [0.028, 0.062, 0.07]; M.boltPos = [0, 0.085, -0.115]; M.boltT = 0.06; top = 0.079;
    } else if (m.rcv === 'tube') {
      rnd(P, 0, 0.062, -0.12, 0.2, 0.019, c); P.box(0, 0.022, 0.01, 0.017, 0.02, 0.1, DGR); P.box(0, 0.016, 0.1, 0.016, 0.028, 0.03, c);
      rnd(P, 0, 0.085, 0.19, h1 + 0.03, 0.0105, c); P.box(0, 0.062, -0.125, 0.02, 0.02, 0.006, GRY);
      P.box(0.0195, 0.062, 0.08, 0.001, 0.008, 0.03, DRK); P.box(-0.0175, 0.026, 0.0, 0.001, 0.005, 0.012, LST);
      B.box(-0.022, 0.085, h1 - 0.03, 0.012, 0.005, 0.006, BLK); B.box(-0.012, 0.085, h1 - 0.03, 0.004, 0.004, 0.004, GRY);
      M.port = [0.028, 0.065, 0.08]; M.boltPos = [-0.03, 0.085, h1 - 0.03]; M.boltT = 0.08;
    } else if (m.rcv === 'box') {
      const lw = m.lower || DGR, sd = m.chg === 'left' ? -1 : 1;
      P.box(0, 0.055, 0.05, 0.021, 0.026, 0.17, c); P.box(0, 0.018, 0.02, 0.019, 0.014, 0.12, lw); P.box(0, 0.014, 0.105, 0.019, 0.024, 0.034, lw);
      P.box(0.0215, 0.058, 0.08, 0.001, 0.009, 0.034, DRK); P.box(-0.0195, 0.024, 0.0, 0.001, 0.004, 0.012, LST);
      B.box(sd * 0.028, 0.062, 0.15, 0.01, 0.004, 0.008, GRY); B.box(sd * 0.0205, 0.062, 0.15, 0.002, 0.006, 0.012, LST);
      M.port = [0.03, 0.062, 0.08]; M.boltPos = [sd * 0.034, 0.062, 0.15]; recip = !!m.recip;
    } else if (m.rcv === 'bolt') {
      rnd(P, 0, 0.055, -0.1, 0.2, 0.016, c); P.box(0.0165, 0.058, 0.04, 0.001, 0.007, 0.04, DRK);
      rnd(B, 0, 0.055, -0.125, -0.095, 0.011, GRY); rnd(B, 0, 0.055, -0.095, 0.0, 0.0085, LST); B.seg(0.014, 0.055, -0.07, 0.04, 0.038, -0.07, 0.005, 0.005, c); B.box(0.046, 0.034, -0.07, 0.01, 0.01, 0.01, BLK);
      M.port = [0.03, 0.062, 0.04]; M.boltPos = [0.046, 0.034, -0.07]; M.boltT = 0.09; M.boltKind = 'boltact'; top = 0.071;
    } else if (m.rcv === 'm14') {
      P.box(0, 0.057, 0.0, 0.02, 0.016, 0.11, c); P.box(0, 0.078, -0.09, 0.012, 0.008, 0.012, c); for (const sx of [-1, 1]) P.box(sx * 0.01, 0.09, -0.09, 0.002, 0.007, 0.008, c);
      P.box(0, 0.076, -0.02, 0.008, 0.004, 0.02, GRY); P.box(0.0205, 0.062, 0.03, 0.001, 0.006, 0.035, DRK);
      B.box(0.026, 0.05, 0.07, 0.004, 0.004, 0.07, GRY); B.box(0.034, 0.054, 0.01, 0.008, 0.006, 0.008, GRY); B.box(0.012, 0.066, 0.03, 0.008, 0.003, 0.03, LST);
      M.port = [0.03, 0.07, 0.03]; M.boltPos = [0.04, 0.054, 0.01]; recip = true; top = 0.073;
    } else if (m.rcv === 'pk') {
      P.box(0, 0.05, 0.05, 0.026, 0.04, 0.2, c); P.box(0, 0.097, 0.06, 0.024, 0.008, 0.14, GRY); P.box(0, 0.108, -0.06, 0.01, 0.006, 0.02, c);
      P.box(0.04, 0.078, 0.1, 0.016, 0.004, 0.022, BRS); for (let i = 0; i < 3; i++) P.box(0.03 + i * 0.009, 0.084, 0.1, 0.003, 0.004, 0.02, dk(BRS, 0.8));
      P.box(-0.0265, 0.07, 0.1, 0.001, 0.01, 0.03, DRK);
      P.seg(0, 0.1, 0.22, 0.022, 0.128, 0.26, 0.004, 0.004, c); P.box(0.022, 0.128, 0.31, 0.007, 0.007, 0.05, WOOD);
      B.box(0.034, 0.045, 0.1, 0.01, 0.004, 0.008, GRY);
      M.port = [-0.035, 0.07, 0.1]; M.portDir = [-1.4, 0.6, -0.2]; M.boltPos = [0.04, 0.045, 0.1]; M.boltT = 0.09; top = 0.105;
    } else {
      P.box(0, 0.05, 0.05, 0.026, 0.036, 0.19, c); P.box(0, 0.093, 0.07, 0.025, 0.01, 0.12, c); rail(P, 0.105, 0.0, 0.16, 0.01, DGR);
      P.box(-0.04, 0.074, 0.1, 0.016, 0.004, 0.022, BRS); for (let i = 0; i < 3; i++) P.box(-0.03 - i * 0.009, 0.08, 0.1, 0.003, 0.004, 0.02, dk(BRS, 0.8));
      P.box(0.0265, 0.06, 0.1, 0.001, 0.009, 0.03, DRK); P.seg(0, 0.1, 0.2, 0.0, 0.13, 0.24, 0.004, 0.004, c); P.box(0, 0.13, 0.28, 0.007, 0.007, 0.04, DGR);
      B.box(0.034, 0.05, 0.12, 0.01, 0.004, 0.008, GRY);
      M.port = [0.035, 0.055, 0.1]; M.boltPos = [0.04, 0.05, 0.12]; M.boltT = 0.09; top = 0.105;
    }
    M.recip = recip;
    // ---- grip and trigger
    if (!one) { const gc = m.grip || (f === WOOD ? WOOD : m.lower || BLK); P.seg(0, 0.012, -0.02, 0, -0.085, -0.05, 0.014, 0.021, gc); P.seg(0, -0.085, -0.05, 0, -0.092, -0.052, 0.015, 0.022, dk(gc, 0.8)); }
    tg(P, -0.022, 0.0, 0.062, m.rcv === 'ar' || m.rcv === 'box' ? m.lower || c : GRY);
    // ---- stock
    if (m.st === 'wood') { P.seg(0, 0.04, zb, 0, 0.012, ze, 0.016, 0.034, f); P.box(0, 0.012, ze - 0.004, 0.017, 0.038, 0.005, GRY); P.box(0, 0.058, zb - 0.03, 0.012, 0.012, 0.03, c); }
    else if (m.st === 'fixed') { P.seg(0, 0.052, zb, 0, 0.03, ze, 0.017, 0.036, BLK); P.box(0, 0.03, ze - 0.004, 0.018, 0.042, 0.006, RUB); P.box(0, 0.05, zb - 0.01, 0.02, 0.03, 0.012, c); }
    else if (m.st === 'skel') {
      P.seg(0, 0.058, zb, 0, 0.05, ze, 0.014, 0.012, f); P.seg(0, -0.07, -0.07, 0, -0.005, ze, 0.014, 0.012, f); P.box(0, 0.022, ze, 0.016, 0.045, 0.008, f); P.box(0, 0.022, ze - 0.01, 0.016, 0.046, 0.004, GRY);
      P.seg(0, 0.05, zb - 0.03, 0, -0.03, zb - 0.06, 0.013, 0.012, f);
      if (m.cheek) P.box(0, 0.082, zb - st * 0.5, 0.016, 0.012, st * 0.25, dk(f, 0.82));
    } else if (m.st === 'tele') {
      rnd(P, 0, 0.052, ze + 0.03, zb, 0.012, GRY); P.seg(0, 0.06, zb - 0.05, 0, 0.06, ze, 0.015, 0.014, BLK); P.seg(0, 0.03, zb - 0.09, 0, 0.004, ze, 0.013, 0.012, BLK);
      P.box(0, 0.032, ze - 0.003, 0.016, 0.044, 0.006, RUB); P.box(0, 0.03, zb - 0.07, 0.006, 0.006, 0.012, GRY); P.box(0, 0.045, zb - 0.005, 0.02, 0.02, 0.008, c);
    } else if (m.st === 'fold') {
      const sc = m.lower || BLK;
      P.box(0, 0.045, zb - 0.012, 0.02, 0.03, 0.012, sc); P.seg(0, 0.064, zb - 0.02, 0, 0.064, ze, 0.012, 0.01, sc); P.seg(0, 0.02, zb - 0.02, 0, 0.0, ze, 0.011, 0.01, sc);
      P.box(0, 0.03, ze, 0.016, 0.046, 0.008, sc); P.box(0, 0.03, ze - 0.01, 0.017, 0.048, 0.004, RUB); P.box(0, 0.084, zb - st * 0.5, 0.014, 0.01, st * 0.28, dk(sc, 0.85));
    } else if (m.st === 'tube') {
      P.seg(0, 0.07, zb, 0, 0.065, ze, 0.006, 0.006, STL); P.seg(0, 0.02, zb, 0, 0.0, ze, 0.006, 0.006, STL); P.box(0, 0.032, ze, 0.016, 0.05, 0.006, BLK); P.seg(0, 0.065, ze + 0.02, 0, 0.1, ze - 0.02, 0.014, 0.004, BLK);
    } else {
      // one-piece stocks: fore-end, body under the action, a sweeping grip and the butt
      const wood = m.st === 'm14';
      P.box(0, 0.03, hm - 0.03, 0.022, 0.018, m.hg / 2 + 0.06, f); P.box(0, 0.03, 0.02, 0.023, 0.022, 0.15, f);
      P.seg(0, 0.02, -0.03, 0, -0.07, -0.075, 0.015, 0.022, f); P.seg(0, -0.07, -0.075, 0, -0.076, -0.077, 0.016, 0.023, dk(f, 0.8));
      if (m.st === 'thumb') { P.seg(0, 0.05, zb, 0, 0.045, ze, 0.017, 0.016, f); P.seg(0, -0.07, -0.085, 0, -0.01, ze, 0.016, 0.014, f); P.box(0, 0.02, ze, 0.018, 0.046, 0.01, f); for (const z of [zb - st * 0.4, zb - st * 0.75]) P.box(0, 0.076, z, 0.004, 0.012, 0.004, STL); P.box(0, 0.09, zb - st * 0.57, 0.016, 0.008, st * 0.26, BLK); }
      else { P.seg(0, 0.032, zb + 0.02, 0, 0.008, ze, 0.018, 0.044, f); if (!wood) P.box(0, 0.074, zb - st * 0.55, 0.016, 0.012, st * 0.3, f); }
      P.box(0, m.st === 'thumb' ? 0.02 : 0.008, ze - 0.008, 0.019, 0.048, 0.006, wood ? GRY : RUB);
      if (wood) { P.box(0, 0.068, hm, 0.015, 0.008, m.hg / 2, [118, 96, 62]); P.box(0, 0.04, h1 + 0.06, 0.012, 0.012, 0.012, c); }
      P.box(0, 0.006, 0.03, 0.012, 0.003, 0.06, GRY);
    }
    // ---- handguard
    if (m.hgt === 'wood') { P.box(0, 0.034, hm, 0.022, 0.02, m.hg / 2, f); P.box(0, 0.072, hm + 0.01, 0.014, 0.012, m.hg / 2, f); P.box(0, 0.045, h1, 0.024, 0.03, 0.005, c); P.box(0, 0.065, h1 + 0.03, 0.01, 0.02, 0.012, c); P.box(0, 0.05, 0.2, 0.023, 0.027, 0.005, c); }
    else if (m.hgt === 'round') { P.box(0, 0.048, hm, 0.024, 0.024, m.hg / 2, f); for (let z = 0.225; z < h1 - 0.01; z += 0.03) P.box(0, 0.048, z, 0.0255, 0.02, 0.005, DGR); P.box(0, 0.048, 0.2, 0.027, 0.027, 0.008, GRY); P.box(0, 0.048, h1, 0.022, 0.022, 0.005, GRY); }
    else if (m.hgt === 'slim') { P.box(0, 0.04, hm, 0.02, 0.022, m.hg / 2, f); P.box(0, 0.02, h1 - 0.01, 0.02, 0.01, 0.008, f); for (let z = 0.22; z < h1 - 0.02; z += 0.025) P.box(0, 0.04, z, 0.0208, 0.012, 0.004, dk(f, 0.7)); }
    else if (m.hgt === 'rail') { P.box(0, 0.05, hm, 0.022, 0.028, m.hg / 2, c); for (const sx of [-1, 1]) P.box(sx * 0.024, 0.05, hm, 0.003, 0.008, m.hg / 2 - 0.02, dk(c, 0.75)); P.box(0, 0.019, hm, 0.01, 0.004, m.hg / 2 - 0.02, dk(c, 0.75)); }
    else if (m.hgt === 'vent') { P.box(0, 0.047, hm, 0.02, 0.024, m.hg / 2, f); for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) P.box(sx * 0.0205, 0.052, 0.24 + i * m.hg * 0.28, 0.001, 0.006, m.hg * 0.09, DRK); P.box(0, 0.047, h1, 0.022, 0.026, 0.005, c); }
    else if (m.hgt === 'heat') { P.box(0, 0.032, hm, 0.024, 0.018, m.hg / 2, f); P.box(0, 0.078, hm + 0.03, 0.016, 0.006, m.hg / 2, c); for (let z = 0.24; z < h1; z += 0.04) P.box(0, 0.0845, z + 0.03, 0.01, 0.001, 0.012, DRK); }
    else if (m.hgt === 'pk') { rnd(P, 0, 0.03, 0.2, h1 + 0.1, 0.008, GRY); P.box(0, 0.04, h1 + 0.1, 0.01, 0.02, 0.01, c); }
    // ---- barrel and muzzle
    const br = (m.rcv === 'bolt' ? 0.0115 : 0.008) * (m.big ? 1.45 : m.heavy ? 1.2 : 1), ml = m.mz === 'brake' ? 0.055 : m.mz === 'cage' ? 0.04 : m.mz === 'long' ? 0.075 : m.mz === 'big' ? 0.06 : m.mz === 'cone' ? 0.05 : m.mz === 'huge' ? 0.12 : 0;
    rnd(P, 0, BY, m.hgt === 'stock' || m.hgt === 'pk' ? 0.2 : h1 - 0.01, muzzle - ml, br, STL);
    if (m.rcv === 'bolt') for (let i = 0; i < 3; i++) P.box(0, BY + br * 0.98, h1 + 0.06 + i * 0.1, br * 0.3, 0.001, 0.035, dk(STL, 0.6));
    if (m.mz === 'brake') { rnd(P, 0, BY, muzzle - ml, muzzle, 0.013, c); for (const sx of [-1, 1]) { P.box(sx * 0.0135, BY, muzzle - 0.018, 0.001, 0.006, 0.01, DRK); P.box(sx * 0.0135, BY, muzzle - 0.042, 0.001, 0.004, 0.005, DRK); } }
    else if (m.mz === 'cage') { rnd(P, 0, BY, muzzle - ml, muzzle, 0.011, BLK); for (const sx of [-1, 1]) P.box(sx * 0.0115, BY, muzzle - 0.018, 0.001, 0.003, 0.012, DRK); P.box(0, BY + 0.0115, muzzle - 0.018, 0.003, 0.001, 0.012, DRK); }
    else if (m.mz === 'long') { rnd(P, 0, BY, muzzle - ml, muzzle, 0.0105, BLK); for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) P.box(sx * 0.011, BY, muzzle - 0.016 - i * 0.02, 0.001, 0.003, 0.006, DRK); }
    else if (m.mz === 'big') { P.box(0, BY, muzzle - ml / 2, 0.022, 0.012, ml / 2, c); for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) P.box(sx * 0.0225, BY, muzzle - 0.017 - i * 0.026, 0.001, 0.008, 0.008, DRK); }
    // a brake the size of a fist: two chambers to throw the blast out to the sides
    else if (m.mz === 'huge') { P.box(0, BY, muzzle - 0.1, 0.02, 0.018, 0.02, c); for (const z of [0.065, 0.02]) { P.box(0, BY, muzzle - z, 0.036, 0.017, 0.016, c); P.box(0, BY, muzzle - z - 0.02, 0.018, 0.015, 0.006, DRK); for (const sx of [-1, 1]) P.box(sx * 0.0365, BY, muzzle - z - 0.004, 0.001, 0.011, 0.009, DRK); } P.box(0, BY, muzzle + 0.0005, 0.008, 0.008, 0.0005, DRK); }
    else if (m.mz === 'cone') { rnd(P, 0, BY, muzzle - ml, muzzle - 0.012, 0.012, BLK); rnd(P, 0, BY, muzzle - 0.012, muzzle, 0.016, BLK); }
    else P.box(0, BY, muzzle + 0.0005, br * 0.45, br * 0.45, 0.0005, DRK);
    // ---- magazine
    const mc = m.magCol || GRY, MG = m.mg === 'none' ? null : (M.mag = new G.Parts());
    if (m.mg === 'ak') { MG.seg(0, 0.015, 0.1, 0, -0.045, 0.108, 0.012, 0.026, mc); MG.seg(0, -0.045, 0.108, 0, -0.095, 0.128, 0.012, 0.026, mc); MG.seg(0, -0.095, 0.128, 0, -0.135, 0.158, 0.012, 0.025, mc); MG.seg(0, -0.135, 0.158, 0, -0.14, 0.162, 0.013, 0.027, dk(mc, 0.75)); }
    else if (m.mg === 'ak45') { MG.seg(0, 0.015, 0.1, 0, -0.05, 0.108, 0.012, 0.026, mc); MG.seg(0, -0.05, 0.108, 0, -0.11, 0.13, 0.012, 0.026, mc); MG.seg(0, -0.11, 0.13, 0, -0.165, 0.165, 0.012, 0.026, mc); MG.seg(0, -0.165, 0.165, 0, -0.205, 0.202, 0.012, 0.025, mc); MG.seg(0, -0.205, 0.202, 0, -0.21, 0.207, 0.013, 0.027, dk(mc, 0.75)); }
    else if (m.mg === 'curve') { MG.seg(0, 0.01, 0.1, 0, -0.07, 0.108, 0.009, 0.016, mc); MG.seg(0, -0.07, 0.108, 0, -0.14, 0.13, 0.009, 0.016, mc); MG.seg(0, -0.14, 0.13, 0, -0.145, 0.132, 0.01, 0.018, DGR); }
    else if (m.mg === 'curve10') { MG.seg(0, 0.012, 0.1, 0, -0.05, 0.11, 0.012, 0.03, mc); MG.seg(0, -0.05, 0.11, 0, -0.085, 0.125, 0.012, 0.03, mc); for (let i = 0; i < 3; i++) MG.box(0.0125, -0.02 - i * 0.02, 0.108 + i * 0.004, 0.0005, 0.003, 0.02, dk(mc, 0.7)); }
    else if (m.mg === 'stanag') { MG.seg(0, 0.012, 0.105, 0, -0.06, 0.108, 0.0115, 0.027, mc); MG.seg(0, -0.06, 0.108, 0, -0.118, 0.122, 0.0115, 0.027, mc); MG.seg(0, -0.118, 0.122, 0, -0.123, 0.123, 0.0125, 0.029, DGR); }
    else if (m.mg === 'straight' || m.mg === 'straight5') { const y1 = m.mg === 'straight' ? -0.1 : -0.05; MG.seg(0, 0.014, 0.105, 0, y1, 0.114, 0.012, 0.03, mc); MG.seg(0, y1, 0.114, 0, y1 - 0.005, 0.1145, 0.013, 0.032, DGR); }
    else if (m.mg === 'box12') { MG.seg(0, 0.014, 0.105, 0, -0.11, 0.12, 0.017, 0.036, mc); MG.seg(0, -0.11, 0.12, 0, -0.116, 0.121, 0.018, 0.038, DGR); }
    else if (m.mg === 'smg45') { MG.seg(0, 0.014, 0.105, 0, -0.15, 0.112, 0.0105, 0.018, mc); MG.seg(0, -0.15, 0.112, 0, -0.155, 0.1125, 0.0115, 0.02, DGR); }
    else if (m.mg === 'belt') { MG.box(0, -0.045, 0.1, 0.045, 0.055, 0.065, OLV); MG.box(0, 0.012, 0.1, 0.046, 0.004, 0.066, dk(OLV, 0.75)); MG.box(0.046, -0.02, 0.1, 0.002, 0.012, 0.012, GRY); MG.box(-0.046, -0.045, 0.1, 0.001, 0.03, 0.04, dk(OLV, 0.8)); }
    else if (m.mg === 'beltL') { MG.box(-0.014, -0.045, 0.1, 0.042, 0.05, 0.06, [60, 66, 50]); MG.box(-0.014, 0.006, 0.1, 0.043, 0.004, 0.061, [46, 50, 40]); MG.box(-0.014, -0.02, 0.161, 0.02, 0.012, 0.002, [46, 50, 40]); }
    M.magPos = [0, m.mg === 'belt' || m.mg === 'beltL' ? -0.05 : -0.065, 0.11]; M.magDir = [0, -0.99, 0.12];
    // ---- sights
    const post = zf => { P.box(0, 0.062, zf, 0.006, 0.012, 0.008, c); P.box(0, 0.085, zf, 0.002, 0.012, 0.002, BLK); for (const sx of [-1, 1]) P.box(sx * 0.008, 0.086, zf, 0.002, 0.012, 0.005, c); };
    if (m.si === 'ak') { post(muzzle - ml - 0.05); M.sightY = 0.097; }
    else if (m.si === 'handle') {
      P.box(0, 0.108, 0.02, 0.007, 0.005, 0.085, c); for (const z of [-0.055, 0.095]) P.box(0, 0.092, z, 0.008, 0.012, 0.008, c); notch(P, 0.118, -0.06, c);
      const zf = h1 + 0.035; P.seg(0, 0.05, zf - 0.026, 0, 0.108, zf, 0.004, 0.004, c); P.seg(0, 0.05, zf + 0.026, 0, 0.108, zf, 0.004, 0.004, c); P.box(0, 0.113, zf, 0.0018, 0.006, 0.0018, BLK); for (const sx of [-1, 1]) P.box(sx * 0.007, 0.111, zf, 0.002, 0.008, 0.004, c);
      M.sightY = 0.118;
    } else if (m.si === 'drum') {
      P.box(0, 0.084, -0.07, 0.009, 0.004, 0.009, c); notch(P, 0.098, -0.07, c); const zf = h1 + 0.02; P.box(0, 0.08, zf, 0.004, 0.012, 0.006, c); for (const sx of [-1, 1]) P.box(sx * 0.009, 0.095, zf, 0.002, 0.01, 0.006, c); P.box(0, 0.106, zf, 0.011, 0.002, 0.006, c); P.box(0, 0.093, zf, 0.0018, 0.006, 0.0018, BLK);
      M.sightY = 0.098;
    } else if (m.si === 'flip') {
      rail(P, top + 0.004, -0.1, h1 - 0.01, 0.01, dk(c, 0.8)); notch(P, top + 0.03, -0.08, BLK); P.box(0, top + 0.02, h1 - 0.03, 0.004, 0.012, 0.004, BLK); for (const sx of [-1, 1]) P.box(sx * 0.007, top + 0.022, h1 - 0.03, 0.0015, 0.01, 0.004, BLK);
      M.sightY = top + 0.03;
    } else if (m.si === 'pk') {
      const zf = muzzle - ml - 0.04; P.box(0, 0.085, zf, 0.004, 0.035, 0.006, c); for (const sx of [-1, 1]) P.box(sx * 0.008, 0.118, zf, 0.002, 0.01, 0.005, c); notch(P, 0.126, -0.06, BLK);
      M.sightY = 0.126;
    } else {
      // telescopic sights
      M.sightY = 0.135;
      if (m.si === 'pso') { scope(P, 0.135, 0.04, 0.11, 0.014, 0.02, 0.018, 0.1); P.box(-0.022, 0.095, 0.04, 0.003, 0.03, 0.06, DGR); rnd(P, 0, 0.135, -0.15, -0.115, 0.02, RUB); post(muzzle - ml - 0.05); }
      else { rail(P, top + 0.004, -0.08, 0.17, 0.009, DGR); if (m.si === 'med') scope(P, 0.135, 0.04, 0.13, 0.0135, 0.022, 0.019, top + 0.008); else { scope(P, 0.135, 0.04, 0.16, 0.017, 0.03, 0.022, top + 0.008); rnd(P, 0, 0.135, 0.255, 0.32, 0.031, BLK); } }
    }
    if (m.bipod) { const z0 = (m.hgt === 'stock' ? h1 + 0.02 : h1 - 0.02); P.box(0, 0.022, z0, 0.014, 0.008, 0.012, BLK); for (const sx of [-1, 1]) { P.seg(sx * 0.014, 0.02, z0, sx * 0.03, 0.008, z0 - 0.21, 0.004, 0.004, BLK); P.box(sx * 0.03, 0.008, z0 - 0.215, 0.006, 0.005, 0.008, RUB); } }
    const hb = m.hgt === 'wood' ? 0.014 : m.hgt === 'round' ? 0.024 : m.hgt === 'rail' ? 0.015 : m.hgt === 'heat' ? 0.014 : m.hgt === 'pk' ? 0.02 : m.hgt === 'stock' ? 0.012 : 0.018;
    M.support = [0, hb, m.hgt === 'pk' ? 0.3 : hm]; M.gw = m.hgt === 'pk' ? 0.012 : 0.023;
    M.sup = suppressor(m.rcv === 'bolt' ? 0.24 : d.group === 'Submachine guns' ? 0.15 : 0.19, m.rcv === 'bolt' ? 0.024 : d.group === 'Submachine guns' ? 0.018 : 0.02);
  }

  function pistol(d, m, M) {
    const P = M.body, c = m.c, fr = m.f, v = d.id === 'varro92' ? 1 : d.id === 'colter45' ? 2 : 0, big = !!m.big, rear = -0.075, front = m.L - 0.075, zc = (rear + front) / 2, hz = (front - rear) / 2;
    const S = M.bolt = new G.Parts(), g = v === 2 ? WOOD : BLK, frc = v === 0 ? DGR : fr === WOOD ? c : fr;
    M.pistol = true; M.by = 0.03; M.muzzle = front; M.sightY = 0.052; M.boltKind = 'slide'; M.boltT = 0.042; M.recip = true; M.butt = 0;
    // slide
    if (v === 1) { for (const sx of [-1, 1]) S.box(sx * 0.011, 0.0275, zc, 0.0028, 0.0155, hz, c); S.box(0, 0.0275, rear + 0.03, 0.0135, 0.0155, 0.03, c); S.box(0, 0.03, front - 0.012, 0.0135, 0.013, 0.012, c); for (const sx of [-1, 1]) S.box(sx * 0.015, 0.036, rear + 0.022, 0.002, 0.004, 0.008, GRY); rnd(P, 0, 0.031, -0.01, front + 0.004, 0.0075, LST); }
    else { S.box(0, 0.0275, zc, 0.0135, v === 2 ? 0.014 : 0.0155, hz, c); S.box(0.006, 0.037, 0.02, 0.0085, 0.007, 0.018, LST); rnd(P, 0, 0.03, front - 0.012, front + 0.002, 0.007, STL); }
    for (let i = 0; i < 5; i++) S.box(0, 0.027, rear + 0.01 + i * 0.007, 0.0142, 0.011, 0.0018, dk(c, 0.62));
    for (const sx of [-1, 1]) S.box(sx * 0.0065, 0.047, rear + 0.012, 0.003, 0.005, 0.004, BLK);
    S.box(0, 0.0465, front - 0.012, 0.002, 0.0055, 0.004, BLK); S.box(0, 0.05, front - 0.0165, 0.0016, 0.0016, 0.0006, [220, 220, 200]);
    if (v === 2) { S.box(0, 0.027, front + 0.002, 0.011, 0.011, 0.003, LST); P.seg(0, 0.03, rear - 0.002, 0, 0.048, rear - 0.018, 0.004, 0.004, GRY); P.seg(0, 0.012, -0.03, 0, 0.004, -0.055, 0.009, 0.006, frc); P.box(-0.0145, 0.012, -0.04, 0.002, 0.003, 0.012, GRY); }
    if (v === 1) { P.seg(0, 0.022, rear, 0, 0.04, rear - 0.012, 0.004, 0.004, GRY); P.box(0, -0.105, -0.045, 0.004, 0.006, 0.004, GRY); }
    if (big) {
      // a slide like a brick: deep sides, a rib along the top, a fat barrel
      for (const sx of [-1, 1]) { S.box(sx * 0.0145, 0.0265, zc, 0.0025, 0.0175, hz, dk(c, 0.9)); P.box(sx * 0.013, 0.0, (front - 0.04) / 2, 0.003, 0.0125, front / 2, dk(frc, 0.8)); }
      S.box(0, 0.0445, zc, 0.0085, 0.0025, hz - 0.012, dk(c, 0.8)); rnd(P, 0, 0.031, front - 0.01, front + 0.004, 0.0105, LST); P.box(0, 0.031, front + 0.0045, 0.0068, 0.0068, 0.0006, DRK);
      P.seg(0, 0.012, -0.005, 0, -0.1, -0.037, 0.0155, 0.0235, BLK);
    }
    // the machine pistol: a vented muzzle and a little grip under the front for the other hand
    if (m.long) { rnd(P, 0, 0.03, front, front + 0.028, 0.0105, DGR); for (const z of [0.008, 0.018]) P.box(0, 0.0405, front + z, 0.006, 0.0006, 0.003, DRK); M.muzzle = front + 0.028; }
    // frame, grip, trigger
    P.box(0, 0.003, (front - 0.04) / 2, 0.0125, 0.0105, front / 2, frc); P.box(0, 0.014, front - 0.006, 0.004, 0.004, 0.004, STL);
    if (v === 0) for (let i = 0; i < 2; i++) P.box(0, -0.009, 0.068 + i * 0.012, 0.0125, 0.002, 0.003, dk(frc, 0.7));
    P.seg(0, 0.012, -0.005, 0, -0.095, -0.035, 0.0135, 0.021, frc); P.seg(0, -0.01, -0.011, 0, -0.085, -0.032, 0.0148, 0.016, g); P.box(0, 0.008, -0.03, 0.01, 0.006, 0.012, frc);
    if (v === 2) for (const sx of [-1, 1]) P.box(sx * 0.0152, -0.045, -0.02, 0.0005, 0.005, 0.005, BRS);
    P.box(0, -0.03, 0.035, 0.005, 0.0025, 0.027, frc); P.seg(0, -0.03, 0.062, 0, -0.005, 0.068, 0.005, 0.0025, frc); P.seg(0, -0.004, 0.03, 0, -0.022, 0.036, 0.003, 0.004, v ? STL : BLK);
    P.box(-0.0135, 0.006, 0.012, 0.001, 0.003, 0.012, DRK); P.box(-0.014, -0.012, 0.012, 0.0015, 0.004, 0.004, DRK);
    const MG = M.mag = new G.Parts(); MG.seg(0, 0.0, -0.008, 0, -0.098, -0.036, 0.0105, 0.016, GRY); MG.seg(0, -0.098, -0.036, 0, -0.106, -0.038, 0.0135, 0.023, BLK); if (m.long) { MG.seg(0, -0.1, -0.0365, 0, -0.145, -0.05, 0.0105, 0.016, GRY); MG.seg(0, -0.145, -0.05, 0, -0.151, -0.052, 0.0135, 0.02, BLK); }
    M.magPos = [0, -0.1, -0.036]; M.magDir = [0, -0.955, -0.295]; M.port = [0.016, 0.04, 0.02]; M.portDir = [1.4, 1.3, -0.3]; M.boltPos = [0, 0.03, rear + 0.02];
    M.support = [-0.004, -0.035, 0.016]; M.gw = 0.027; M.sup = suppressor(0.13, 0.016);
  }

  function revolver(d, m, M) {
    const P = M.body, c = m.c, muzzle = 0.06 + m.L * 0.5, bm = (0.06 + muzzle) / 2, bh = (muzzle - 0.06) / 2;
    M.pistol = true; M.by = 0.034; M.muzzle = muzzle; M.sightY = 0.062; M.boltKind = 'none'; M.butt = 0;
    P.box(0, 0.048, 0.015, 0.008, 0.004, 0.045, c); P.box(0, 0.028, -0.035, 0.011, 0.024, 0.014, c); P.box(0, 0.0, 0.03, 0.009, 0.006, 0.04, c);
    rnd(P, 0, 0.034, 0.06, muzzle, 0.0095, c); P.box(0, 0.047, bm, 0.004, 0.003, bh, c); P.box(0, 0.018, bm - 0.01, 0.007, 0.007, bh - 0.01, c); P.box(0, 0.034, muzzle + 0.0005, 0.004, 0.004, 0.0005, DRK);
    P.seg(0, 0.05, muzzle - 0.035, 0, 0.06, muzzle - 0.01, 0.0025, 0.003, c); P.box(0, 0.0585, muzzle - 0.014, 0.0022, 0.003, 0.004, [190, 60, 40]); P.box(0, 0.056, -0.035, 0.008, 0.005, 0.006, BLK); P.box(0, 0.06, -0.035, 0.003, 0.003, 0.0065, DRK);
    P.seg(0, 0.035, -0.05, 0, 0.058, -0.066, 0.004, 0.005, GRY);
    P.seg(0, 0.01, -0.04, 0, -0.095, -0.07, 0.014, 0.02, m.f); P.box(0, -0.098, -0.07, 0.015, 0.008, 0.024, m.f); for (const sx of [-1, 1]) P.box(sx * 0.0145, -0.03, -0.05, 0.0005, 0.005, 0.005, BRS);
    P.box(0, -0.032, 0.02, 0.005, 0.0025, 0.027, c); P.seg(0, -0.032, 0.047, 0, -0.006, 0.052, 0.005, 0.0025, c); P.seg(0, -0.004, 0.012, 0, -0.022, 0.02, 0.003, 0.004, STL);
    const A = M.aux = new G.Parts(); rnd(A, 0, 0.022, -0.018, 0.052, 0.021, c);
    for (const sx of [-1, 1]) { A.box(sx * 0.0205, 0.022, 0.022, 0.001, 0.006, 0.022, dk(c, 0.55)); A.box(0, 0.022 + sx * 0.0205, 0.022, 0.006, 0.001, 0.022, dk(c, 0.55)); }
    A.box(0, 0.022, -0.019, 0.012, 0.012, 0.001, BRS);
    M.auxKind = 'cyl'; M.magPos = [-0.045, 0.012, 0.0]; M.magDir = [0, -1, 0]; M.port = [-0.045, 0.01, -0.03]; M.portDir = [-0.2, -0.6, -0.8]; M.boltPos = [0, 0.03, -0.05];
    M.support = [-0.004, -0.035, -0.02]; M.gw = 0.027;
  }

  function pump(d, m, M) {
    const P = M.body, c = m.c, f = m.f, muzzle = 0.2 + m.L, B = M.bolt = new G.Parts();
    M.by = 0.055; M.muzzle = muzzle; M.sightY = 0.072; M.boltKind = 'pump'; M.boltT = 0.09; M.butt = 0.42;
    P.box(0, 0.04, 0.05, 0.02, 0.03, 0.15, c); P.box(0.0205, 0.05, 0.07, 0.001, 0.009, 0.035, LST); P.box(0, 0.009, 0.08, 0.012, 0.001, 0.04, DRK); P.box(0.0, 0.066, -0.08, 0.004, 0.005, 0.006, GRY);
    tg(P, -0.022, 0.0, 0.06, GRY);
    rnd(P, 0, 0.055, 0.2, muzzle, 0.0095, c); rnd(P, 0, 0.03, 0.2, 0.2 + m.L * 0.84, 0.0095, c); P.box(0, 0.03, 0.2 + m.L * 0.84 + 0.008, 0.0105, 0.0105, 0.008, GRY); P.box(0, 0.043, 0.2 + m.L * 0.8, 0.012, 0.022, 0.006, c);
    P.box(0, 0.068, muzzle - 0.01, 0.003, 0.004, 0.004, BRS); P.box(0, 0.055, muzzle + 0.0005, 0.006, 0.006, 0.0005, DRK);
    P.seg(0, 0.014, -0.025, 0, -0.065, -0.075, 0.015, 0.022, f); P.seg(0, 0.03, -0.09, 0, 0.004, -0.17, 0.016, 0.026, f); P.seg(0, 0.012, -0.15, 0, -0.015, -0.42, 0.017, 0.045, f); P.box(0, -0.015, -0.426, 0.018, 0.05, 0.008, RUB);
    B.box(0, 0.03, 0.33, 0.022, 0.02, 0.075, f); for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) B.box(sx * 0.0225, 0.03, 0.28 + i * 0.025, 0.001, 0.014, 0.006, dk(f, 0.65));
    for (const sx of [-1, 1]) B.box(sx * 0.012, 0.036, 0.24, 0.002, 0.003, 0.05, STL);
    M.port = [0.03, 0.055, 0.07]; M.portDir = [1.5, 0.9, -0.3]; M.magPos = [0, -0.005, 0.09]; M.magDir = [0, -1, 0]; M.boltPos = [0, 0.01, 0.33]; M.support = [0, 0.01, 0.33]; M.gw = 0.023;
  }

  function double(d, m, M) {
    const P = M.body, c = m.c, f = m.f, muzzle = 0.2 + m.L, B = M.bolt = new G.Parts(), bm = (0.14 + muzzle) / 2, bh = (muzzle - 0.14) / 2;
    M.by = 0.05; M.muzzle = muzzle; M.sightY = 0.072; M.boltKind = 'break'; M.hinge = [0.028, 0.15]; M.butt = 0.42;
    P.box(0, 0.04, 0.05, 0.022, 0.028, 0.09, GRY); P.box(0, 0.07, -0.02, 0.004, 0.003, 0.022, STL); for (const sx of [-1, 1]) P.seg(sx * 0.014, 0.06, -0.03, sx * 0.014, 0.078, -0.045, 0.004, 0.005, STL);
    P.box(0, -0.02, 0.03, 0.005, 0.0025, 0.036, GRY); P.box(0, -0.004, 0.066, 0.005, 0.018, 0.0025, GRY); for (const z of [0.018, 0.04]) P.seg(0, 0.01, z, 0, -0.012, z + 0.006, 0.003, 0.004, STL);
    P.seg(0, 0.03, -0.03, 0, 0.0, -0.16, 0.016, 0.026, f); P.seg(0, 0.008, -0.14, 0, -0.02, -0.42, 0.017, 0.044, f); P.box(0, -0.02, -0.425, 0.018, 0.048, 0.006, GRY);
    if (m.gl) {          // one short fat barrel, a leaf sight standing on it
      rnd(B, 0, 0.052, 0.14, muzzle, 0.026, c); rnd(B, 0, 0.052, muzzle - 0.022, muzzle, 0.0285, c); B.box(0, 0.052, muzzle + 0.0005, 0.018, 0.018, 0.0005, DRK); B.box(0, 0.052, 0.139, 0.019, 0.019, 0.0005, BRS); B.box(0, 0.082, 0.21, 0.011, 0.007, 0.003, GRY); B.box(0, 0.083, muzzle - 0.012, 0.0025, 0.005, 0.003, BRS); B.box(0, 0.02, 0.27, 0.024, 0.014, 0.085, f);
      M.sightY = 0.092; M.port = [0, 0.07, 0.12]; M.portDir = [0.3, 1.2, -1.5]; M.magPos = [0, 0.085, 0.13]; M.magDir = [0, 1, -0.6]; M.boltPos = [0, 0.02, 0.27]; M.support = [0, 0.006, 0.27]; M.gw = 0.026; return;
    }
    for (const sx of [-1, 1]) { rnd(B, sx * 0.011, 0.05, 0.14, muzzle, 0.0105, c); B.box(sx * 0.011, 0.05, muzzle + 0.0005, 0.007, 0.007, 0.0005, DRK); B.box(sx * 0.011, 0.05, 0.139, 0.0085, 0.0085, 0.0005, BRS); }
    B.box(0, 0.062, bm, 0.004, 0.002, bh, c); B.box(0, 0.03, 0.3, 0.022, 0.014, 0.1, f); B.box(0, 0.067, muzzle - 0.01, 0.003, 0.004, 0.004, BRS);
    M.port = [0, 0.07, 0.12]; M.portDir = [0.3, 1.2, -1.5]; M.magPos = [0, 0.085, 0.13]; M.magDir = [0, 1, -0.6]; M.boltPos = [0, 0.03, 0.3]; M.support = [0, 0.016, 0.3]; M.gw = 0.023;
  }

  function bullpup(d, m, M) {
    const P = M.body, c = m.c, f = m.f, muzzle = 0.2 + m.L, B = M.bolt = new G.Parts(), MG = M.mag = new G.Parts();
    M.by = 0.052; M.muzzle = muzzle; M.boltKind = 'handle'; M.boltT = 0.06; M.recip = false;
    if (d.id === 'talon57') {
      P.box(0, 0.035, -0.08, 0.026, 0.05, 0.2, f); P.box(0, 0.03, -0.29, 0.027, 0.06, 0.012, RUB); P.box(0, 0.05, 0.14, 0.022, 0.03, 0.03, c);
      P.seg(0, 0.01, 0.0, 0, -0.085, -0.025, 0.015, 0.022, f); P.seg(0, -0.085, -0.025, 0, -0.07, 0.06, 0.012, 0.008, f); P.seg(0, 0.0, 0.105, 0, -0.07, 0.085, 0.014, 0.018, f); P.seg(0, -0.07, 0.06, 0, -0.07, 0.085, 0.012, 0.008, f);
      P.seg(0, 0.0, 0.03, 0, -0.02, 0.036, 0.003, 0.004, STL);
      rnd(P, 0, 0.052, 0.14, muzzle - 0.03, 0.008, STL); rnd(P, 0, 0.052, muzzle - 0.03, muzzle, 0.011, BLK);
      rail(P, 0.109, 0.02, 0.12, 0.009, c); { const O = M.optic = new G.Parts(); O.box(0, 0.115, 0.065, 0.012, 0.004, 0.022, c); loop(O, 0.143, 0.06, 0.072, 0.022, 0.02, 0.002, c); M.reticle = { k: 'dot', z: 0.06, rx: 0.022, ry: 0.02 }; M.eyeZ = 0.27; M.railY = 0.112; }
      MG.box(0, 0.096, -0.07, 0.019, 0.011, 0.13, [92, 98, 82]); for (let i = 0; i < 6; i++) MG.box(0, 0.108, -0.17 + i * 0.04, 0.012, 0.001, 0.006, BRS); MG.box(0, 0.096, 0.062, 0.02, 0.012, 0.004, DGR);
      for (const sx of [-1, 1]) B.box(sx * 0.03, 0.07, 0.07, 0.008, 0.004, 0.008, DGR);
      M.sightY = 0.143; M.port = [0, -0.02, -0.12]; M.portDir = [0.1, -1.6, 0]; M.magPos = [0, 0.1, -0.07]; M.magDir = [0, 0.9, -0.44]; M.boltPos = [-0.036, 0.07, 0.07];
      M.support = [0, -0.035, 0.094]; M.gw = 0.016; M.butt = 0.3; M.sup = suppressor(0.15, 0.018);
    } else {
      P.box(0, 0.04, -0.17, 0.025, 0.045, 0.15, f); P.box(0, 0.035, -0.325, 0.026, 0.05, 0.008, RUB); P.box(0, 0.062, 0.05, 0.019, 0.02, 0.13, c);
      P.seg(0, 0.01, 0.0, 0, -0.085, -0.025, 0.015, 0.022, f); P.seg(0, -0.085, -0.025, 0, -0.07, 0.07, 0.011, 0.007, f); P.seg(0, -0.07, 0.07, 0, 0.0, 0.08, 0.011, 0.007, f); P.seg(0, 0.0, 0.03, 0, -0.02, 0.036, 0.003, 0.004, STL);
      P.seg(0, 0.035, 0.21, 0, -0.075, 0.2, 0.013, 0.015, BLK); P.box(0, 0.045, 0.2, 0.016, 0.014, 0.02, c);
      rnd(P, 0, 0.055, 0.18, muzzle - 0.04, 0.008, c); P.box(0.014, 0.06, 0.26, 0.006, 0.006, 0.02, c); rnd(P, 0, 0.055, muzzle - 0.04, muzzle, 0.011, BLK); for (const sx of [-1, 1]) P.box(sx * 0.0115, 0.055, muzzle - 0.018, 0.001, 0.003, 0.012, DRK);
      // A low-power optic you look straight through: a hollow housing, thicker at each end, with a red aiming dot inside.
      { const O = M.optic = new G.Parts(); M.reticle = TUBE(O, 0.128, 0.0, 0.07, 0.023, 0.031, 0.002, c, 'cross'); for (const z of [0.015, 0.06]) O.box(0, 0.088, z, 0.008, 0.01, 0.008, c); M.eyeZ = 0.27; M.railY = 0.084; }
      MG.seg(0, 0.0, -0.19, 0, -0.115, -0.165, 0.013, 0.027, [98, 94, 72]); MG.seg(0, -0.115, -0.165, 0, -0.12, -0.164, 0.014, 0.029, DGR); for (let i = 0; i < 4; i++) MG.box(0.0135, -0.02 - i * 0.022, -0.186 + i * 0.005, 0.0005, 0.006, 0.02, BRS);
      B.box(-0.028, 0.07, 0.14, 0.01, 0.004, 0.008, DGR);
      M.sightY = 0.128; M.port = [0.03, 0.055, -0.18]; M.portDir = [1.5, 0.8, 0.3]; M.magPos = [0, -0.07, -0.175]; M.magDir = [0, -0.98, 0.2]; M.boltPos = [-0.034, 0.07, 0.14];
      M.support = [0, -0.03, 0.203]; M.gw = 0.015; M.butt = 0.33; M.sup = suppressor(0.19, 0.02);
    }
  }

  // A crossbow: a stock or a pistol grip, a flight rail with a groove for the bolt, the prod (two short limbs) across
  // the front, and the string. The string is drawn back to the latch once cocked, and lies straight between the limb
  // tips once loosed; the bolt shows in its groove only while one is loaded. m.light: the small pistol-grip kind.
  const STRING = [196, 190, 172];
  function xbow(d, m, M) {
    const P = M.body, c = m.c, f = m.f, lt = !!m.light, front = m.L + (lt ? 0 : 0.04), tipX = lt ? 0.19 : 0.29, tipZ = front - (lt ? 0.035 : 0.06), BY = lt ? 0.05 : 0.064, latch = lt ? -0.01 : 0.03;
    M.by = BY; M.muzzle = front + 0.02; M.boltKind = 'xbow'; M.pistol = lt; M.butt = lt ? 0 : 0.4;
    // the flight rail and its groove, the latch box over the trigger
    P.box(0, BY - 0.016, (front - 0.08) / 2, lt ? 0.014 : 0.018, 0.015, (front + 0.08) / 2, c); P.box(0, BY - 0.0005, (front - 0.06) / 2, 0.0035, 0.0012, (front + 0.04) / 2, DRK);
    P.box(0, BY - 0.004, latch - 0.02, lt ? 0.017 : 0.021, 0.014, 0.035, DGR); P.box(0, BY + 0.012, latch - 0.03, 0.006, 0.004, 0.012, GRY);
    // grip and trigger
    P.seg(0, 0.012, -0.02, 0, -0.085, -0.05, 0.014, 0.021, lt ? BLK : f); P.seg(0, -0.085, -0.05, 0, -0.092, -0.052, 0.015, 0.022, dk(lt ? BLK : f, 0.8)); tg(P, -0.02, 0.0, 0.06, GRY);
    P.box(0, 0.012, 0.03, lt ? 0.013 : 0.017, 0.022, 0.06, c);
    if (!lt) {
      // a hunting stock with a cheek rest, and a stirrup at the front to put a foot in while cocking
      P.seg(0, 0.04, -0.1, 0, 0.012, -0.4, 0.017, 0.042, f); P.box(0, 0.012, -0.405, 0.018, 0.046, 0.006, RUB); P.box(0, 0.07, -0.22, 0.014, 0.01, 0.08, dk(f, 0.85));
      for (const sx of [-1, 1]) P.seg(sx * 0.028, BY - 0.02, front + 0.01, sx * 0.045, BY - 0.02, front + 0.09, 0.005, 0.005, BLK);
      P.box(0, BY - 0.02, front + 0.092, 0.05, 0.005, 0.006, BLK);
      // a foregrip under the rail for the left hand
      P.box(0, BY - 0.04, front * 0.62, 0.02, 0.012, 0.07, f);
    } else { P.seg(0, BY - 0.01, -0.05, 0, BY - 0.022, -0.1, 0.012, 0.014, BLK); }
    // the riser and the prod
    P.box(0, BY - 0.005, front, lt ? 0.024 : 0.034, lt ? 0.022 : 0.03, 0.02, DGR);
    for (const sx of [-1, 1]) {
      P.seg(sx * 0.02, BY, front, sx * tipX * 0.55, BY + 0.002, front - (front - tipZ) * 0.25, 0.007, lt ? 0.014 : 0.019, c);
      P.seg(sx * tipX * 0.55, BY + 0.002, front - (front - tipZ) * 0.25, sx * tipX, BY, tipZ, 0.006, lt ? 0.011 : 0.015, c);
      P.box(sx * tipX, BY, tipZ, 0.008, lt ? 0.01 : 0.016, 0.01, BLK);
    }
    // sights: a notch and a post on the light one; the hunting one wears a 4x scope
    if (lt) { notch(P, BY + 0.03, latch - 0.04, BLK); P.box(0, BY + 0.016, front - 0.01, 0.003, 0.014, 0.004, BLK); P.box(0, BY + 0.03, front - 0.01, 0.0018, 0.004, 0.0018, [220, 200, 80]); M.sightY = BY + 0.03; }
    else { rail(P, BY + 0.008, -0.08, 0.1, 0.009, DGR); scope(P, BY + 0.062, 0.02, 0.11, 0.0135, 0.021, 0.018, BY + 0.01); M.sightY = BY + 0.062; }
    // the string at rest, the string drawn back, and the loaded bolt
    const R = M.rest = new G.Parts(), K = M.cock = new G.Parts(), A = M.arrow = new G.Parts();
    R.seg(-tipX, BY, tipZ, tipX, BY, tipZ, 0.0016, 0.0016, STRING);
    for (const sx of [-1, 1]) K.seg(sx * tipX, BY, tipZ, 0, BY + 0.003, latch, 0.0016, 0.0016, STRING);
    const bl = Math.min(0.36, front - latch + 0.02), k = bl / 0.36;
    A.seg(0, BY + 0.005, latch, 0, BY + 0.005, latch + bl - 0.03 * k, 0.0032, 0.0032, [70, 74, 66]); A.seg(0, BY + 0.005, latch + bl - 0.03 * k, 0, BY + 0.005, latch + bl, 0.006, 0.003, [150, 154, 158]);
    for (const q of [[0.87, 0.5], [-0.87, 0.5], [0, -1]]) A.box(q[0] * 0.007, BY + 0.005 + q[1] * 0.007, latch + 0.03, q[0] ? 0.005 : 0.001, q[0] ? 0.001 : 0.005, 0.022, [150, 40, 34]);
    // where the hand lays a fresh bolt in the groove, and where the left hand holds
    M.magPos = [0, BY + 0.02, latch + 0.12]; M.magDir = [0, 1, 0];
    M.support = lt ? [-0.004, -0.035, 0.016] : [0, BY - 0.052, front * 0.62]; M.gw = lt ? 0.027 : 0.02;
    M.port = [0, BY, latch]; M.boltPos = [0, BY + 0.01, latch];
  }

  G.buildGunModel = function (def) {
    const m = Object.assign({}, def.m, SPEC[def.id] || {});
    const M = { body: new G.Parts(), bolt: null, mag: null, aux: null, sup: null, pistol: false, recip: false, boltT: 0, boltKind: 'none', port: [0.03, 0.06, 0.05], portDir: [1.6, 1.1, -0.4] };
    if (m.t === 'pistol') pistol(def, m, M); else if (m.t === 'revolver') revolver(def, m, M); else if (m.t === 'pump') pump(def, m, M); else if (m.t === 'double') double(def, m, M); else if (m.t === 'bullpup') bullpup(def, m, M); else if (m.t === 'xbow') xbow(def, m, M); else long(def, m, M);
    M.handL = handL(M.gw || 0.023);
    M.parts = [M.body, M.optic, M.bolt, M.mag, M.aux, M.cock, M.arrow].filter(Boolean);
    M.shell = m.t === 'xbow' ? 3 : def.group === 'Shotguns' || m.gl ? 2 : M.pistol || def.group === 'Submachine guns' ? 1 : 0;
    return M;
  };

  // The same gun seen from outside, in your own hands or lying on the ground: tp is the body, tpx the pieces on it.
  G.tpGun = gm => { if (!gm.hasOwnProperty('tp') || !gm.tp) { gm.tp = { hi: gm.body, lo: G.Figure.GUNS[gm.pistol ? 'pistol' : 'carbine'].lo, support: gm.support[2], pistol: gm.pistol, butt: gm.butt }; gm.tpx = [gm.bolt, gm.mag, gm.aux].filter(Boolean); } return gm.tp; };

  // ---- attachments: extra pieces fitted to a finished model. Returns a model that shares everything with the plain
  // one except what the attachments change (the height of the sight line, and the added parts).
  const DOT = [230, 60, 40];
  G.fitModel = function (def, base, ids) {
    const M = Object.create(base), A = new G.Parts(), X = new G.Parts(), has = id => ids.indexOf(id) >= 0;
    const pist = base.pistol, zs = pist ? -0.03 : def.m.t === 'bullpup' ? 0.06 : 0.03, sp = base.support || [0, 0.01, 0.2], r = pist ? 0.0085 : 0.0105;
    // sights sit on the receiver with the bottom of their window just above the iron sights; one built into the gun comes off
    const sight = ['reddot', 'holo', 'x2', 'x3', 'x4', 'x6', 'x8', 'x12', 'th4', 'th8'].some(has), yb = sight && base.railY ? base.railY : base.sightY;
    if (sight) { M.optic = null; M.reticle = null; M.eyeZ = pist ? 0.36 : has('reddot') || has('holo') || has('x2') || has('x3') ? 0.27 : undefined; }
    if (has('reddot')) {
      const y = yb + 0.027; A.box(0, yb + 0.002, zs, 0.011, 0.003, 0.02, BLK); A.box(0, yb + 0.006, zs - 0.012, 0.009, 0.003, 0.006, DGR); loop(A, y, zs + 0.004, zs + 0.014, 0.0235, 0.02, 0.0017, BLK);
      M.reticle = { k: 'dot', z: zs + 0.004, rx: 0.0235, ry: 0.02 }; M.sightY = y;
    } else if (has('holo')) {
      const y = yb + 0.032; A.box(0, yb + 0.002, zs, 0.015, 0.004, 0.03, BLK); A.box(0.021, yb + 0.01, zs - 0.004, 0.003, 0.005, 0.014, GRY);
      for (const s of [-1, 1]) { A.box(0, y + s * 0.0262, zs + 0.004, 0.032, 0.0022, 0.016, DGR); A.box(s * 0.0302, y, zs + 0.004, 0.0022, 0.026, 0.016, DGR); }
      M.reticle = { k: 'holo', z: zs - 0.012, rx: 0.028, ry: 0.024 }; M.sightY = y;
    } else if (has('x2')) {
      const y = yb + 0.036; for (const z of [zs - 0.008, zs + 0.03]) A.box(0, yb + 0.003, z, 0.009, 0.004, 0.007, DGR);
      M.reticle = TUBE(A, y, zs - 0.02, zs + 0.045, 0.024, 0.0305, 0.002, BLK, 'cross'); A.box(0, y + 0.034, zs + 0.01, 0.006, 0.003, 0.008, GRY); M.sightY = y;
    } else if (has('x3')) {                                         // (0.15) a squat prism housing on a low mount
      const y = yb + 0.034; A.box(0, yb + 0.003, zs + 0.01, 0.012, 0.004, 0.026, DGR);
      A.box(0, y, zs + 0.012, 0.024, 0.024, 0.032, BLK); rnd(A, 0, y, zs + 0.044, zs + 0.06, 0.022, BLK); rnd(A, 0, y, zs - 0.035, zs - 0.02, 0.019, RUB);
      A.box(0.026, y + 0.004, zs + 0.012, 0.004, 0.008, 0.008, GRY); M.reticle = { k: 'dot', z: zs + 0.06, rx: 0.02, ry: 0.02 }; M.sightY = y;
    } else if (!def.scope && (has('x4') || has('x6') || has('x8') || has('x12'))) {
      const y = yb + 0.03; scope(A, y, zs + 0.01, 0.1, 0.014, 0.021, 0.018, yb - 0.004); M.sightY = y;
    }
    // a thermal scope: a square housing in place of the tube, a fat dark lens at the front, a battery box on its side
    if (has('th4') || has('th8')) {
      const y = def.scope ? base.sightY : yb + 0.03, L = has('th8') ? 0.15 : 0.115, zc = zs + 0.01, q = has('th8') ? 0.031 : 0.027; M.sightY = y;
      A.box(0, y, zc, q, q, L, [56, 58, 50]); A.box(0, y + q, zc - 0.02, q * 0.7, 0.003, L * 0.6, DGR); rnd(A, 0, y, zc + L, zc + L + 0.05, q * 1.16, BLK); A.box(0, y, zc + L + 0.051, q * 0.85, q * 0.85, 0.001, [54, 40, 62]);
      rnd(A, 0, y, zc - L - 0.04, zc - L, 0.021, RUB); A.box(0, y, zc - L - 0.041, 0.014, 0.014, 0.001, DRK); A.box(-q - 0.012, y - 0.004, zc + 0.02, 0.012, 0.018, 0.036, [46, 48, 42]); for (let i = 0; i < 3; i++) A.box(0.012 - i * 0.012, y + q + 0.004, zc + 0.055, 0.004, 0.003, 0.005, i ? GRY : [150, 60, 40]);
      for (const dz of [-L * 0.5, L * 0.5]) A.box(0, y - q - 0.006, zc + dz, 0.009, 0.012, 0.011, DGR);
    }
    // muzzle devices go on the end of the barrel (the suppressor is its own moving part, as before)
    if (has('comp')) { const z = base.muzzle; rnd(A, 0, base.by, z, z + 0.05, r * 1.3, DGR); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) A.box(s * r * 1.32, base.by + 0.002, z + 0.012 + i * 0.013, 0.0006, r * 0.6, 0.004, DRK); A.box(0, base.by + r * 1.32, z + 0.025, r * 0.5, 0.0006, 0.016, DRK); }
    if (has('brake')) { const z = base.muzzle; rnd(A, 0, base.by, z, z + 0.065, r * 1.55, DGR); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) A.box(s * r * 1.56, base.by, z + 0.014 + i * 0.017, 0.0008, r * 0.95, 0.006, DRK); }
    if (has('flash')) { const z = base.muzzle; rnd(A, 0, base.by, z, z + 0.012, r * 1.15, BLK); for (const q of [[1, 0], [-1, 0], [0, 1], [0, -1]]) A.box(q[0] * r * 0.85, base.by + q[1] * r * 0.85, z + 0.032, 0.0022, 0.0022, 0.022, BLK); }
    // under the barrel
    if (has('grip')) { A.box(0, sp[1] - 0.004, sp[2] + 0.075, 0.011, 0.005, 0.016, DGR); A.seg(0, sp[1] - 0.006, sp[2] + 0.078, 0, sp[1] - 0.085, sp[2] + 0.07, 0.011, 0.013, BLK); A.box(0, sp[1] - 0.088, sp[2] + 0.07, 0.012, 0.004, 0.014, DGR); }
    if (has('angle')) { A.box(0, sp[1] - 0.004, sp[2] + 0.08, 0.011, 0.005, 0.03, DGR); A.seg(0, sp[1] - 0.008, sp[2] + 0.06, 0, sp[1] - 0.05, sp[2] + 0.11, 0.01, 0.012, BLK); }
    if (has('bipod') && !def.m.bipod) { const z0 = sp[2] + 0.1; A.box(0, sp[1] - 0.004, z0, 0.013, 0.007, 0.012, BLK); for (const s of [-1, 1]) { A.seg(s * 0.012, sp[1] - 0.008, z0, s * 0.015, sp[1] - 0.012, z0 + 0.2, 0.004, 0.004, BLK); A.box(s * 0.015, sp[1] - 0.012, z0 + 0.205, 0.006, 0.005, 0.008, RUB); } }
    if (has('laser')) {
      if (pist) { A.box(0, base.by - 0.024, base.muzzle - 0.045, 0.009, 0.008, 0.022, BLK); A.box(0, base.by - 0.024, base.muzzle - 0.0225, 0.004, 0.004, 0.0006, DOT, 255); }
      else { const x = (base.gw || 0.02) + 0.009; A.box(x, sp[1] + 0.022, sp[2] + 0.1, 0.008, 0.008, 0.026, BLK); A.box(x, sp[1] + 0.022, sp[2] + 0.1265, 0.004, 0.004, 0.0006, DOT, 255); }
    }
    // magazines: more of the same hanging below the usual one, or a drum
    const mp = base.magPos, md = base.magDir;
    if (mp && md && md[1] < 0) {
      if (has('ext')) { const k = pist ? 0.016 : 0.078; X.box(mp[0] + md[0] * k, mp[1] + md[1] * k, mp[2] + md[2] * k, pist ? 0.0105 : 0.0135, pist ? 0.013 : 0.03, pist ? 0.017 : 0.03, pist ? BLK : DGR); }
      if (has('quick')) { const k = pist ? 0.03 : 0.12; X.box(mp[0] + md[0] * k, mp[1] + md[1] * k, mp[2] + md[2] * k, 0.006, 0.012, 0.004, [150, 40, 34]); }
      if (has('drum')) { const k = 0.07, x = mp[0] + md[0] * k, y = mp[1] + md[1] * k, z = mp[2] + md[2] * k, R = 0.05; X.box(x, y, z, 0.03, R * 0.42, R, DGR); X.box(x, y, z, 0.03, R, R * 0.42, DGR); X.box(x, y, z, 0.03, R * 0.76, R * 0.76, DGR); X.box(x, y, z, 0.031, 0.01, 0.01, GRY); }
    }
    M.att = A.n ? A : null; M.magX = X.n ? X : null;
    M.parts = base.parts.filter(p => M.optic || p !== base.optic).concat([M.att, M.magX].filter(Boolean));
    return M;
  };

  // ---- hands and sleeves
  // Right hand, in gun space, wrapped round the grip: thumb along the left side, fingers across the front.
  // mx = -1 builds the same hand mirrored, as a left hand gripping something.
  function handR(mx) {
  const HR = new G.Parts(), m = mx || 1;
  HR.box(0.004 * m, -0.03, -0.047, 0.026, 0.034, 0.016, GLV); HR.box(0.025 * m, -0.05, -0.02, 0.01, 0.04, 0.03, GLV); HR.box(0.031 * m, -0.04, -0.03, 0.004, 0.02, 0.018, GL2);
  for (let i = 0; i < 3; i++) { const y = -0.036 - i * 0.021, z = 0.03 + y * 0.3; HR.box(-0.002 * m, y, z, 0.027, 0.0095, 0.012, FNG); HR.box(-0.023 * m, y, z - 0.02, 0.006, 0.009, 0.016, FNG); }
  HR.seg(-0.02 * m, -0.012, -0.035, -0.022 * m, -0.004, 0.02, 0.008, 0.009, FNG); HR.seg(0.018 * m, -0.014, -0.01, 0.016 * m, -0.01, 0.055, 0.007, 0.008, FNG);
  HR.seg(0.008 * m, -0.07, -0.05, 0.028 * m, -0.105, -0.09, 0.025, 0.021, GLV); HR.seg(0.022 * m, -0.094, -0.078, 0.028 * m, -0.105, -0.09, 0.028, 0.024, GL2);
  return HR;
  }
  // An open hand, flat: palm down (-y), fingers along +z, origin at the middle of the palm; sd = 1 right, -1 left.
  function palm(sd) {
    const P = new G.Parts();
    P.box(0, 0, 0, 0.043, 0.014, 0.044, GLV); P.box(0, 0.002, -0.058, 0.038, 0.021, 0.018, GL2);
    for (let i = 0; i < 4; i++) { const x = (-0.03 + i * 0.02) * sd, l = i === 0 || i === 3 ? 0.03 : 0.036; P.box(x, -0.003, 0.044 + l, 0.0085, 0.009, l, FNG); }
    P.seg(sd * -0.04, -0.006, -0.012, sd * -0.066, -0.012, 0.038, 0.009, 0.01, FNG);
    return P;
  }
  G.PALM_WRIST = [0, 0.004, -0.076];
  // A fighting knife held blade forward: handle behind the hand's centre, guard, then the blade (+z).
  G.KNIFE = (() => { const K = new G.Parts(); K.seg(0, 0, -0.1, 0, 0, 0.0, 0.014, 0.017, [36, 34, 30]); K.box(0, 0, 0.004, 0.03, 0.008, 0.006, [80, 82, 84]); K.seg(0, 0.003, 0.01, 0, 0.0, 0.18, 0.004, 0.014, [176, 180, 184]); K.seg(0, -0.004, 0.17, 0, -0.008, 0.2, 0.003, 0.006, [196, 200, 204]); return K; })();
  G.HAND_R = handR();
  G.HAND_R_WRIST = [0.028, -0.105, -0.09];
  // Left hand, cupped under whatever it supports (origin at the underside of that thing). gw = half the width it holds.
  function handL(gw) {
    const P = new G.Parts(), x = gw + 0.007;
    P.box(0, -0.011, 0, gw + 0.004, 0.01, 0.04, GLV); P.box(-x, 0.004, 0, 0.008, 0.024, 0.036, GLV); P.box(-x - 0.007, 0.004, -0.004, 0.003, 0.016, 0.02, GL2);
    P.seg(-x, 0.02, -0.02, -x + 0.002, 0.03, 0.04, 0.008, 0.009, FNG);
    for (let i = 0; i < 4; i++) P.box(x, 0.008, -0.03 + i * 0.02, 0.007, 0.022, 0.0085, FNG);
    P.seg(-0.012, -0.022, -0.03, -0.05, -0.062, -0.1, 0.025, 0.021, GLV); P.seg(-0.044, -0.056, -0.09, -0.05, -0.062, -0.1, 0.028, 0.024, GL2);
    return P;
  }
  G.HAND_L_WRIST = [-0.05, -0.062, -0.1];
  // Sleeves: forearm (0.27 long, hanging from the elbow) and upper arm (0.3 long).
  let BARE = null;                                    // skin colour when the sleeves are short or rolled, else null
  // What the locker adds: a watch on the left wrist, tape round both wrists, a tattoo on the right forearm (seen when bare).
  const EXTRA = { watch: true, tape: false, tattoo: false };
  const mkFore = left => {
    const P = new G.Parts();
    if (BARE) { P.box(0, -0.12, 0, 0.037, 0.125, 0.039, BARE); if (EXTRA.tattoo && !left) { P.box(0, -0.1, 0.0395, 0.022, 0.045, 0.0012, [52, 66, 78]); P.box(0, -0.1, 0.0405, 0.01, 0.02, 0.0012, dk(BARE, 0.75)); P.box(0.0395, -0.13, 0, 0.0012, 0.03, 0.018, [52, 66, 78]); } }
    else {
      P.box(0, -0.11, 0, 0.04, 0.12, 0.042, SLV); P.box(0.02, -0.07, 0.043, 0.02, 0.035, 0.002, SL2); P.box(-0.041, -0.15, 0.0, 0.002, 0.04, 0.025, SL2); P.box(0, -0.04, -0.043, 0.025, 0.03, 0.002, SL2);
      P.box(0, -0.243, 0, 0.043, 0.027, 0.045, SL2); P.box(0, -0.218, 0, 0.044, 0.003, 0.046, dk(SL2, 0.7));
    }
    if (EXTRA.tape) P.box(0, -0.258, 0, BARE ? 0.039 : 0.045, 0.012, BARE ? 0.041 : 0.047, [196, 192, 178]);
    if (left && EXTRA.watch) { P.box(0, -0.2, 0, 0.0425, 0.011, 0.0445, DRK); P.box(0, -0.2, 0.045, 0.015, 0.015, 0.004, [36, 40, 38]); P.box(0, -0.2, 0.0495, 0.011, 0.011, 0.0008, [64, 84, 74]); }
    return P;
  };
  const mkUpper = () => { const P = new G.Parts(); P.box(0, -0.15, 0, 0.05, 0.16, 0.052, SLV); P.box(0.03, -0.1, 0.053, 0.02, 0.05, 0.002, SL2); return P; };
  const mkHands = () => {
    G.HAND_R = handR(); G.ARM_FR = mkFore(false); G.ARM_FL = mkFore(true); G.ARM_U = mkUpper();
    G.FIST_L = handR(-1); G.PALM_R = palm(1); G.PALM_L = palm(-1); G.CUP_L = handL(0.03);
  };
  mkHands();
  G.FIST_L_WRIST = [-0.028, -0.105, -0.09];

  // ---- spent cases and the flash at the muzzle
  const cs = (r, l, col, base) => { const P = new G.Parts(); P.box(0, 0, 0, r, r, l, col); if (base) P.box(0, 0, -l * 0.7, r * 1.04, r * 1.04, l * 0.3, base); return P; };
  G.CASES = [cs(0.0034, 0.012, BRS), cs(0.0038, 0.008, BRS), cs(0.009, 0.03, RED, BRS)];
  // a crossbow bolt carried in the hand to the groove, held at its middle
  G.CASES[3] = (() => { const P = new G.Parts(); P.seg(0, 0, -0.14, 0, 0, 0.13, 0.0032, 0.0032, [70, 74, 66]); P.seg(0, 0, 0.13, 0, 0, 0.16, 0.006, 0.003, [150, 154, 158]); for (const q of [[0.87, 0.5], [-0.87, 0.5], [0, -1]]) P.box(q[0] * 0.007, q[1] * 0.007, -0.12, q[0] ? 0.005 : 0.001, q[0] ? 0.001 : 0.005, 0.022, [150, 40, 34]); return P; })();
  const FL = G.MUZZLE_FLASH = new G.Parts();
  FL.box(0, 0, 0.045, 0.04, 0.006, 0.045, [255, 200, 110], 255); FL.box(0, 0, 0.045, 0.006, 0.04, 0.045, [255, 200, 110], 255); FL.box(0, 0, 0.03, 0.016, 0.016, 0.03, [255, 238, 190], 255);
})(window.G);
