'use strict';
// Greyline - vehicles: four light land vehicles and two boats, how they drive, where they are parked,
// and the militia crews who patrol and respond in them.
(function (G) {
  const { clamp } = G;
  const OD = [78, 86, 62], TAN = [150, 132, 98], DK = [40, 42, 42], MET = [150, 156, 160], RUB = [84, 88, 92], SEAT = [56, 52, 46], RED = [150, 50, 40], ORG = [176, 110, 52], SKIN = [150, 116, 90], UNI = [70, 74, 54];
  const angDiff = (a, b) => { let d = (a - b) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; return d; };
  // Open to the air: a round fired at the rider hits the rider as often as the machine.
  const F_phys = () => G.F && G.F.phys;
  const OPEN = { quad: 1, bike: 1, ebike: 1, buggy: 1, rib: 1, jetski: 1, skiff: 1 }; G.VEH_OPEN = OPEN;
  G._veh = { clamp, angDiff, OPEN };                                   // shared with vehicles-crews.js and vehicles-drive.js
  G.OPEN_VEHICLE = OPEN;

  function wheel(r, w) { const P = new G.Parts(); P.box(0, 0, 0, w, r, r * 0.72, DK); P.box(0, 0, 0, w * 0.98, r * 0.72, r, DK); P.box(0, 0, 0, w * 1.06, r * 0.3, r * 0.3, MET); return P; }
  function outboard(P, z) { P.box(0, 0.68, z, 0.12, 0.2, 0.16, DK); P.seg(0, 0.5, z, 0, -0.3, z - 0.1, 0.04, 0.06, MET); }

  // Local space: +z forward, +y up, origin on the ground (or the waterline) under the middle of the vehicle.
  // These plain models are what is drawn at a distance.
  const LO = {
    quad() {
      const P = new G.Parts();
      P.box(0, 0.55, 0, 0.22, 0.14, 0.6, OD); P.box(0, 0.74, -0.25, 0.2, 0.06, 0.33, SEAT);
      P.box(0, 0.62, 0.6, 0.55, 0.03, 0.22, OD); P.box(0, 0.62, -0.62, 0.55, 0.03, 0.24, OD);
      P.seg(-0.35, 1.0, 0.3, 0.35, 1.0, 0.3, 0.02, 0.02, DK); P.seg(0, 0.65, 0.42, 0, 1.0, 0.3, 0.03, 0.03, DK); P.box(0, 0.78, 0.8, 0.1, 0.07, 0.04, MET);
      return { body: P, wheel: wheel(0.26, 0.11), wheels: [[-0.48, 0.26, 0.6, 1], [0.48, 0.26, 0.6, 1], [-0.48, 0.26, -0.6, 0], [0.48, 0.26, -0.6, 0]] };
    },
    bike() {
      const P = new G.Parts();
      P.seg(0, 0.5, -0.5, 0, 0.64, 0.4, 0.07, 0.1, RED); P.box(0, 0.82, -0.25, 0.09, 0.04, 0.32, SEAT); P.box(0, 0.42, 0, 0.1, 0.12, 0.2, DK);
      P.seg(0, 0.35, 0.7, 0, 1.04, 0.42, 0.03, 0.03, MET); P.seg(-0.32, 1.06, 0.4, 0.32, 1.06, 0.4, 0.02, 0.02, DK); P.seg(0, 0.72, -0.5, 0, 0.8, -0.95, 0.06, 0.02, RED);
      return { body: P, wheel: wheel(0.32, 0.055), wheels: [[0, 0.32, 0.68, 1], [0, 0.32, -0.68, 0]] };
    },
    buggy() {
      const P = new G.Parts();
      P.box(0, 0.38, 0, 0.6, 0.04, 1.25, DK); P.seg(0, 0.5, 0.9, 0, 0.42, 1.45, 0.35, 0.1, TAN); P.box(0, 0.62, -1.0, 0.4, 0.2, 0.28, MET);
      for (const sx of [-1, 1]) {
        P.box(sx * 0.33, 0.55, -0.2, 0.2, 0.1, 0.25, SEAT); P.box(sx * 0.33, 0.86, -0.45, 0.2, 0.24, 0.05, SEAT);
        P.seg(sx * 0.62, 0.4, -0.6, sx * 0.62, 1.45, -0.6, 0.03, 0.03, DK); P.seg(sx * 0.62, 0.4, 0.55, sx * 0.62, 1.45, 0.4, 0.03, 0.03, DK); P.seg(sx * 0.62, 1.45, -0.6, sx * 0.62, 1.45, 0.4, 0.03, 0.03, DK);
      }
      P.seg(-0.62, 1.45, 0.4, 0.62, 1.45, 0.4, 0.03, 0.03, DK); P.seg(-0.62, 1.45, -0.6, 0.62, 1.45, -0.6, 0.03, 0.03, DK); P.seg(-0.33, 0.8, 0.28, -0.33, 0.95, 0.34, 0.14, 0.02, DK);
      return { body: P, wheel: wheel(0.34, 0.13), wheels: [[-0.78, 0.34, 1.0, 1], [0.78, 0.34, 1.0, 1], [-0.8, 0.34, -1.0, 0], [0.8, 0.34, -1.0, 0]], seats: [[-0.33, -0.2], [0.33, -0.2]] };
    },
    scout() {
      const P = new G.Parts();
      P.box(0, 0.52, -0.3, 0.84, 0.05, 1.5, DK); P.box(0, 0.92, 1.25, 0.82, 0.2, 0.65, OD); P.box(0, 0.85, 1.92, 0.7, 0.2, 0.03, DK); P.box(0, 0.85, -1.78, 0.86, 0.3, 0.04, OD);
      for (const sx of [-1, 1]) {
        P.box(sx * 0.84, 0.85, -0.45, 0.04, 0.3, 1.3, OD); P.seg(sx * 0.8, 1.12, 0.62, sx * 0.8, 1.72, 0.5, 0.03, 0.03, OD);
        P.box(sx * 0.4, 0.72, -0.1, 0.24, 0.1, 0.26, SEAT); P.box(sx * 0.4, 1.02, -0.38, 0.24, 0.24, 0.05, SEAT);
      }
      P.seg(-0.8, 1.72, 0.5, 0.8, 1.72, 0.5, 0.03, 0.03, OD); P.box(0, 0.72, -1.2, 0.7, 0.1, 0.25, SEAT); P.box(0, 0.95, -1.9, 0.3, 0.3, 0.1, DK);
      P.seg(-0.4, 1.12, 0.25, -0.4, 1.28, 0.32, 0.16, 0.02, DK); P.box(0, 0.6, 2.0, 0.8, 0.07, 0.05, DK);
      return { body: P, wheel: wheel(0.37, 0.14), wheels: [[-0.8, 0.37, 1.25, 1], [0.8, 0.37, 1.25, 1], [-0.8, 0.37, -1.2, 0], [0.8, 0.37, -1.2, 0]], seats: [[-0.4, -0.1], [0.4, -0.1]] };
    },
    rib() {
      const P = new G.Parts();
      for (const sx of [-1, 1]) { P.seg(sx * 0.68, 0.3, -1.7, sx * 0.68, 0.3, 1.0, 0.2, 0.2, RUB); P.seg(sx * 0.68, 0.3, 1.0, 0, 0.36, 1.9, 0.2, 0.2, RUB); }
      P.box(0, 0.12, -0.3, 0.5, 0.05, 1.5, DK); P.box(0, 0.35, -1.75, 0.5, 0.25, 0.05, DK); P.box(0, 0.38, -0.9, 0.5, 0.05, 0.16, ORG); outboard(P, -1.95);
      return { body: P, wheels: [] };
    },
    skiff() {
      const P = new G.Parts();
      P.box(0, 0.08, -0.4, 0.8, 0.06, 1.9, MET); P.box(0, 0.4, -2.3, 0.82, 0.3, 0.04, MET); P.seg(0, 0.1, 1.5, 0, 0.25, 2.5, 0.5, 0.05, MET);
      for (const sx of [-1, 1]) { P.box(sx * 0.82, 0.4, -0.4, 0.04, 0.3, 1.9, MET); P.seg(sx * 0.8, 0.4, 1.5, 0, 0.5, 2.6, 0.04, 0.3, MET); }
      P.box(0, 0.42, -1.4, 0.78, 0.04, 0.18, SEAT); P.box(0, 0.42, 0.2, 0.78, 0.04, 0.18, SEAT); P.box(0.45, 0.6, -0.7, 0.2, 0.2, 0.2, MET); outboard(P, -2.5);
      return { body: P, wheels: [] };
    }
  };

  // ---- detailed models, used up close --------------------------------------------------------------------------
  // Each returns: body (fixed parts), steer (parts that turn with the bars or the tiller, about a vertical axis at
  // z = pivot), sw + swp (a steering wheel and where it sits), needle + np (speedometer needle and its pivot),
  // wheel + wheels, lf / lr (head and tail lights), ex (end of the exhaust), dmg (holes and soot shown when shot up).
  const BK = [26, 28, 28], GR = [98, 102, 106], LG = [150, 156, 160], YEL = [204, 170, 58], LENS = [236, 226, 190], TAIL = [176, 40, 34], WHT = [214, 212, 204], OD2 = [66, 74, 52], WD = [120, 88, 56];
  // A wheel on its axle (x). The spokes and tread blocks are what show it turning.
  function tyre(r, w, knob, rim) {
    const P = new G.Parts(), n = 10, t = r * 0.2, rm = r - t;
    for (let i = 0; i < n; i++) { const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832; P.seg(0, Math.cos(a0) * rm, Math.sin(a0) * rm, 0, Math.cos(a1) * rm, Math.sin(a1) * rm, w, t, BK); }
    for (let i = 0; i < 3; i++) { const a = i / 3 * 3.1416 + 0.3; P.seg(0, Math.cos(a) * rm * 0.9, Math.sin(a) * rm * 0.9, 0, -Math.cos(a) * rm * 0.9, -Math.sin(a) * rm * 0.9, w * 0.55, r * 0.07, rim || GR); }
    P.box(0, 0, 0, w * 1.08, r * 0.2, r * 0.2, LG);
    if (knob) for (let i = 0; i < n; i += 2) { const a = (i + 0.5) / n * 6.2832; P.seg(0, Math.cos(a) * (r - 0.03), Math.sin(a) * (r - 0.03), 0, Math.cos(a) * (r + 0.018), Math.sin(a) * (r + 0.018), w * 1.03, r * 0.1, BK); }
    return P;
  }
  // A round dial facing back toward the driver, and the needle that goes on it (built pointing straight up).
  function dial(P, x, y, z, rad) {
    P.box(x, y, z, rad, rad * 0.72, 0.006, BK); P.box(x, y, z, rad * 0.72, rad, 0.006, BK);
    for (let i = 0; i < 7; i++) { const a = -2.1 + i * 0.7; P.box(x + Math.sin(a) * rad * 0.78, y + Math.cos(a) * rad * 0.78, z - 0.007, rad * 0.08, rad * 0.08, 0.001, i > 4 ? TAIL : WHT, 60); }
  }
  function needle(rad) { const P = new G.Parts(); P.box(0, rad * 0.4, -0.009, rad * 0.07, rad * 0.42, 0.001, [236, 80, 44], 200); P.box(0, 0, -0.0095, rad * 0.15, rad * 0.15, 0.0015, GR); return P; }
  // A steering wheel in the plane across the car, centred on its own origin.
  function steeringWheel(R) {
    const P = new G.Parts(), n = 10;
    for (let i = 0; i < n; i++) { const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832; P.seg(Math.cos(a0) * R, Math.sin(a0) * R, 0, Math.cos(a1) * R, Math.sin(a1) * R, 0, 0.013, 0.013, BK); }
    P.seg(-R, 0, 0, R, 0, 0, 0.012, 0.016, GR); P.seg(0, 0, 0, 0, -R, 0, 0.016, 0.012, GR); P.box(0, 0, -0.004, 0.035, 0.035, 0.012, BK);
    return P;
  }
  function motor(S, z) {
    S.box(0, 0.7, z, 0.13, 0.17, 0.17, DK); S.box(0, 0.78, z, 0.132, 0.02, 0.172, RED); S.box(0, 0.9, z - 0.02, 0.06, 0.03, 0.08, BK);
    S.seg(0, 0.52, z, 0, -0.28, z - 0.1, 0.045, 0.06, LG); S.box(0, -0.1, z - 0.12, 0.13, 0.012, 0.11, LG);
    S.box(0, -0.3, z - 0.2, 0.012, 0.11, 0.03, GR); S.box(0, -0.3, z - 0.2, 0.11, 0.012, 0.03, GR);
    S.seg(0, 0.74, z + 0.15, 0.08, 0.72, z + 0.75, 0.014, 0.014, BK); S.seg(0.08, 0.72, z + 0.6, 0.08, 0.72, z + 0.76, 0.022, 0.022, RUB);
  }
  const HI = {
    bike() {
      const P = new G.Parts(), S = new G.Parts();
      // frame, engine with its fins, tank, seat
      P.seg(0, 0.56, -0.42, 0, 0.74, 0.36, 0.035, 0.04, BK); P.seg(0, 0.74, 0.36, 0, 0.36, 0.2, 0.03, 0.03, BK); P.seg(0, 0.36, 0.2, 0, 0.34, -0.2, 0.03, 0.03, BK); P.seg(0, 0.34, -0.2, 0, 0.56, -0.42, 0.03, 0.03, BK);
      P.box(0, 0.44, 0.0, 0.1, 0.1, 0.16, GR); P.box(0, 0.58, 0.04, 0.085, 0.06, 0.09, LG); for (let i = 0; i < 3; i++) P.box(0, 0.545 + i * 0.03, 0.04, 0.095, 0.005, 0.1, GR);
      P.box(0.11, 0.42, -0.02, 0.012, 0.07, 0.07, LG);
      P.seg(0, 0.72, 0.3, 0, 0.82, -0.02, 0.1, 0.07, RED); P.box(0, 0.88, 0.16, 0.03, 0.012, 0.03, BK);
      P.seg(0, 0.82, -0.02, 0, 0.84, -0.6, 0.085, 0.035, SEAT);
      for (const sx of [-1, 1]) P.seg(sx * 0.1, 0.7, 0.28, sx * 0.12, 0.6, 0.02, 0.012, 0.08, RED);
      P.seg(0, 0.78, -0.5, 0, 0.86, -0.98, 0.07, 0.015, RED); P.box(0, 0.83, -0.99, 0.04, 0.02, 0.008, TAIL, 90); for (const sx of [-1, 1]) P.box(sx * 0.08, 0.66, -0.62, 0.006, 0.07, 0.1, WHT);
      // exhaust down the right side and up to a silencer by the seat
      P.seg(0.06, 0.56, 0.12, 0.1, 0.4, 0.16, 0.018, 0.018, LG); P.seg(0.1, 0.4, 0.16, 0.12, 0.5, -0.3, 0.02, 0.02, LG); P.seg(0.12, 0.5, -0.3, 0.13, 0.7, -0.78, 0.035, 0.035, GR); P.box(0.13, 0.71, -0.8, 0.02, 0.02, 0.005, BK);
      // swingarm, shock, chain and sprocket, foot pegs, side stand, skid plate
      for (const sx of [-1, 1]) { P.seg(sx * 0.07, 0.4, -0.18, sx * 0.07, 0.32, -0.68, 0.012, 0.02, LG); P.box(sx * 0.16, 0.36, -0.14, 0.05, 0.01, 0.02, BK); }
      P.seg(0, 0.4, -0.3, 0, 0.72, -0.36, 0.02, 0.02, YEL); P.seg(-0.085, 0.37, -0.1, -0.085, 0.32, -0.68, 0.004, 0.012, BK); P.box(-0.085, 0.32, -0.68, 0.004, 0.09, 0.09, GR);
      P.seg(-0.1, 0.36, -0.2, -0.2, 0.06, -0.3, 0.008, 0.008, BK); P.box(0, 0.3, 0.02, 0.09, 0.012, 0.16, BK);
      // what turns with the bars: forks, high mudguard, number plate and headlight, bars with grips and levers, speedometer
      for (const sx of [-1, 1]) { S.seg(sx * 0.085, 0.32, 0.68, sx * 0.085, 1.0, 0.43, 0.018, 0.018, LG); S.seg(sx * 0.085, 0.32, 0.68, sx * 0.085, 0.62, 0.57, 0.024, 0.024, YEL); }
      S.box(0, 0.98, 0.44, 0.1, 0.015, 0.03, BK); S.box(0, 0.84, 0.5, 0.1, 0.012, 0.03, BK);
      S.seg(0, 0.7, 0.42, 0, 0.72, 0.98, 0.065, 0.012, RED);
      S.box(0, 0.93, 0.5, 0.085, 0.07, 0.01, WHT); S.box(0, 0.9, 0.512, 0.045, 0.035, 0.004, LENS, 70);
      S.seg(-0.33, 1.06, 0.4, 0.33, 1.06, 0.4, 0.014, 0.014, LG); for (const sx of [-1, 1]) S.seg(sx * 0.1, 1.0, 0.43, sx * 0.1, 1.06, 0.4, 0.012, 0.012, BK);
      S.seg(-0.14, 1.1, 0.4, 0.14, 1.1, 0.4, 0.01, 0.01, LG);
      for (const sx of [-1, 1]) { S.seg(sx * 0.24, 1.06, 0.4, sx * 0.34, 1.06, 0.4, 0.019, 0.019, BK); S.seg(sx * 0.2, 1.07, 0.43, sx * 0.31, 1.065, 0.46, 0.006, 0.006, LG); S.box(sx * 0.2, 1.075, 0.42, 0.012, 0.012, 0.015, BK); }
      S.box(0, 1.13, 0.43, 0.045, 0.045, 0.02, BK); dial(S, 0, 1.135, 0.404, 0.032);
      return { body: P, steer: S, pivot: 0.5, bars: true, wheel: tyre(0.32, 0.05, true, LG), wheels: [[0, 0.32, 0.68, 1], [0, 0.32, -0.68, 0]], needle: needle(0.032), np: [0, 1.135, 0.404], nsteer: true, lf: [[0, 0.9, 0.53]], lr: [[0, 0.83, -1.0]], ex: [0.13, 0.71, -0.84] };
    },
    quad() {
      const P = new G.Parts(), S = new G.Parts(), D = new G.Parts();
      P.box(0, 0.42, 0, 0.16, 0.05, 0.62, BK); P.box(0, 0.52, -0.05, 0.17, 0.09, 0.26, GR); for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) P.box(sx * 0.18, 0.48 + i * 0.035, -0.05, 0.006, 0.006, 0.2, LG);
      P.box(0, 0.68, 0.18, 0.2, 0.09, 0.3, OD); P.box(0, 0.78, 0.2, 0.035, 0.012, 0.035, BK);
      P.seg(0, 0.76, 0.0, 0, 0.78, -0.55, 0.2, 0.05, SEAT);
      for (const sx of [-1, 1]) {
        // a mudguard over each wheel, footboards, and an arm and a spring to each wheel
        P.box(sx * 0.42, 0.6, 0.62, 0.17, 0.025, 0.26, OD); P.seg(sx * 0.42, 0.6, 0.86, sx * 0.42, 0.48, 0.96, 0.17, 0.02, OD); P.box(sx * 0.42, 0.6, -0.62, 0.17, 0.025, 0.28, OD); P.seg(sx * 0.42, 0.6, -0.88, sx * 0.42, 0.5, -0.98, 0.17, 0.02, OD);
        P.box(sx * 0.27, 0.36, -0.02, 0.1, 0.012, 0.3, BK);
        for (const z of [0.6, -0.6]) { P.seg(sx * 0.16, 0.36, z, sx * 0.42, 0.26, z, 0.03, 0.012, BK); P.seg(sx * 0.2, 0.56, z * 0.93, sx * 0.36, 0.3, z, 0.016, 0.016, YEL); }
        P.box(sx * 0.3, 0.63, 0.9, 0.06, 0.035, 0.01, LENS, 70); P.box(sx * 0.3, 0.6, -0.985, 0.04, 0.02, 0.006, TAIL, 90);
      }
      P.box(0, 0.62, 0.62, 0.26, 0.03, 0.26, OD); P.box(0, 0.62, -0.64, 0.26, 0.03, 0.26, OD);
      // racks front and rear
      for (const z0 of [0.62, -0.66]) { for (const sx of [-1, 1]) { P.seg(sx * 0.32, 0.7, z0 - 0.22, sx * 0.32, 0.7, z0 + 0.22, 0.012, 0.012, BK); P.seg(sx * 0.3, 0.63, z0, sx * 0.3, 0.7, z0, 0.01, 0.01, BK); } for (const dz of [-0.2, 0, 0.2]) P.seg(-0.32, 0.7, z0 + dz, 0.32, 0.7, z0 + dz, 0.01, 0.01, BK); }
      // bull bar and grille, exhaust
      P.seg(-0.3, 0.5, 1.02, 0.3, 0.5, 1.02, 0.02, 0.02, BK); for (const sx of [-1, 1]) P.seg(sx * 0.2, 0.42, 0.7, sx * 0.2, 0.5, 1.02, 0.015, 0.015, BK); P.box(0, 0.58, 0.98, 0.16, 0.05, 0.01, GR);
      P.seg(0.14, 0.44, -0.2, 0.2, 0.46, -0.92, 0.035, 0.035, LG); P.box(0.2, 0.46, -0.94, 0.02, 0.02, 0.005, BK);
      // bars, grips, levers, speedometer
      S.seg(0, 0.66, 0.4, 0, 1.0, 0.3, 0.025, 0.025, BK); S.seg(-0.36, 1.0, 0.3, 0.36, 1.0, 0.3, 0.015, 0.015, LG);
      for (const sx of [-1, 1]) { S.seg(sx * 0.26, 1.0, 0.3, sx * 0.37, 1.0, 0.3, 0.02, 0.02, BK); S.seg(sx * 0.22, 1.01, 0.33, sx * 0.33, 1.005, 0.36, 0.006, 0.006, LG); }
      S.box(0, 1.04, 0.32, 0.07, 0.045, 0.03, BK); dial(S, 0, 1.045, 0.284, 0.034);
      D.box(0.21, 0.7, 0.3, 0.004, 0.03, 0.03, BK); D.box(-0.21, 0.66, 0.1, 0.004, 0.025, 0.025, BK); D.box(0.3, 0.63, 0.5, 0.05, 0.004, 0.06, BK); D.box(-0.4, 0.63, -0.6, 0.06, 0.004, 0.05, BK); D.box(0, 0.63, 0.7, 0.12, 0.004, 0.1, [36, 34, 30]);
      return { body: P, steer: S, pivot: 0.35, bars: true, dmg: D, wheel: tyre(0.26, 0.1, true), wheels: [[-0.48, 0.26, 0.6, 1], [0.48, 0.26, 0.6, 1], [-0.48, 0.26, -0.6, 0], [0.48, 0.26, -0.6, 0]], needle: needle(0.034), np: [0, 1.045, 0.284], nsteer: true, lf: [[-0.3, 0.63, 0.92], [0.3, 0.63, 0.92]], lr: [[-0.3, 0.6, -1.0], [0.3, 0.6, -1.0]], ex: [0.2, 0.46, -0.97] };
    },
    buggy() {
      const P = new G.Parts(), D = new G.Parts(), tube = (a, b, t) => P.seg(a[0], a[1], a[2], b[0], b[1], b[2], t || 0.028, t || 0.028, BK);
      P.box(0, 0.36, 0, 0.6, 0.025, 1.25, GR);
      P.seg(0, 0.5, 0.75, 0, 0.44, 1.5, 0.36, 0.09, TAN); P.box(0, 0.56, 0.72, 0.44, 0.06, 0.05, TAN);
      for (const sx of [-1, 1]) {
        // the cage: sill, two pillars, roof rail, rear brace and a side bar
        tube([sx * 0.62, 0.4, -0.75], [sx * 0.62, 0.4, 0.7]); tube([sx * 0.62, 0.4, 0.55], [sx * 0.58, 1.45, 0.3]); tube([sx * 0.62, 0.4, -0.6], [sx * 0.58, 1.45, -0.6]); tube([sx * 0.58, 1.45, -0.6], [sx * 0.58, 1.45, 0.3]);
        tube([sx * 0.58, 1.45, -0.6], [sx * 0.5, 0.75, -1.3]); tube([sx * 0.62, 0.72, -0.6], [sx * 0.62, 0.62, 0.5], 0.02);
        // bucket seats with head rests
        P.box(sx * 0.33, 0.5, -0.18, 0.2, 0.06, 0.24, SEAT); P.seg(sx * 0.33, 0.52, -0.42, sx * 0.33, 1.05, -0.52, 0.2, 0.05, SEAT); P.box(sx * 0.33, 1.14, -0.53, 0.1, 0.07, 0.04, SEAT);
        // wishbones and coil springs at each corner
        for (const z of [1.0, -1.0]) { P.seg(sx * 0.4, 0.42, z + 0.12, sx * 0.76, 0.34, z, 0.02, 0.014, BK); P.seg(sx * 0.4, 0.42, z - 0.12, sx * 0.76, 0.34, z, 0.02, 0.014, BK); P.seg(sx * 0.45, 0.78, z, sx * 0.7, 0.4, z, 0.022, 0.022, YEL); }
        P.box(sx * 0.3, 0.52, 1.47, 0.07, 0.045, 0.012, LENS, 70); P.box(sx * 0.42, 0.7, -1.32, 0.05, 0.03, 0.008, TAIL, 90);
        P.seg(sx * 0.2, 0.52, -1.2, sx * 0.24, 0.6, -1.5, 0.03, 0.03, LG); tube([sx * 0.3, 0.4, 1.3], [sx * 0.3, 0.4, 1.56], 0.02);
      }
      tube([-0.58, 1.45, 0.3], [0.58, 1.45, 0.3]); tube([-0.58, 1.45, -0.6], [0.58, 1.45, -0.6]); tube([-0.58, 1.45, -0.15], [0.58, 1.45, -0.15], 0.02); tube([-0.5, 0.75, -1.3], [0.5, 0.75, -1.3]); tube([-0.5, 0.4, 1.56], [0.5, 0.4, 1.56], 0.03);
      for (const x of [-0.4, -0.13, 0.13, 0.4]) P.box(x, 1.52, 0.3, 0.06, 0.045, 0.03, LENS, 40);
      // engine at the back with its air filter, and a fuel can
      P.box(0, 0.58, -1.0, 0.3, 0.16, 0.24, GR); P.box(0, 0.78, -0.95, 0.2, 0.05, 0.16, LG); P.box(0.2, 0.9, -1.0, 0.09, 0.07, 0.09, RED); P.box(-0.3, 0.86, -0.95, 0.1, 0.13, 0.07, RED);
      // dashboard with its dials, steering column
      P.box(0, 0.86, 0.42, 0.56, 0.09, 0.03, BK); P.box(-0.02, 0.99, 0.42, 0.07, 0.065, 0.03, BK); dial(P, -0.02, 0.995, 0.384, 0.05); dial(P, 0.16, 0.89, 0.384, 0.026); P.seg(-0.33, 0.8, 0.4, -0.33, 0.88, 0.27, 0.012, 0.012, BK);
      D.box(0.3, 0.535, 1.1, 0.05, 0.004, 0.06, BK); D.box(-0.2, 0.54, 0.95, 0.04, 0.004, 0.04, BK); D.box(0.1, 0.75, -1.0, 0.05, 0.004, 0.05, BK); D.box(0, 0.6, -0.75, 0.2, 0.1, 0.004, [36, 34, 30]);
      return { body: P, dmg: D, sw: steeringWheel(0.15), swp: [-0.33, 0.88, 0.26], wheel: tyre(0.34, 0.13, true), wheels: [[-0.78, 0.34, 1.0, 1], [0.78, 0.34, 1.0, 1], [-0.8, 0.34, -1.0, 0], [0.8, 0.34, -1.0, 0]], seats: [[-0.33, -0.2], [0.33, -0.2]],
        needle: needle(0.05), np: [-0.02, 0.995, 0.384], lf: [[-0.3, 0.52, 1.49], [0.3, 0.52, 1.49]], lr: [[-0.42, 0.7, -1.33], [0.42, 0.7, -1.33]], ex: [0.24, 0.6, -1.52] };
    },
    scout() {
      const P = new G.Parts(), D = new G.Parts();
      P.box(0, 0.5, -0.3, 0.84, 0.04, 1.55, BK);
      P.box(0, 0.86, 1.28, 0.8, 0.22, 0.62, OD); P.box(0, 1.09, 1.25, 0.6, 0.012, 0.5, OD2);
      P.box(0, 0.86, 1.9, 0.42, 0.17, 0.004, GR); for (let i = 0; i < 5; i++) P.box(-0.28 + i * 0.14, 0.86, 1.905, 0.04, 0.14, 0.006, BK);
      for (const sx of [-1, 1]) {
        P.box(sx * 0.6, 0.9, 1.905, 0.09, 0.09, 0.012, LENS, 70); P.box(sx * 0.6, 0.72, 1.905, 0.05, 0.03, 0.01, [220, 150, 60], 40);
        // wings over the front wheels, step, low door with a handle, rear body and wing
        P.box(sx * 0.82, 0.82, 1.25, 0.1, 0.03, 0.5, OD); P.seg(sx * 0.82, 0.82, 0.75, sx * 0.82, 0.58, 0.6, 0.1, 0.02, OD); P.seg(sx * 0.82, 0.82, 1.75, sx * 0.82, 0.62, 1.9, 0.1, 0.02, OD);
        P.box(sx * 0.86, 0.6, -0.3, 0.03, 0.03, 0.75, BK);
        P.box(sx * 0.84, 0.86, -0.02, 0.035, 0.26, 0.5, OD); P.box(sx * 0.878, 0.95, -0.02, 0.004, 0.02, 0.06, BK);
        P.box(sx * 0.84, 0.9, -1.15, 0.035, 0.3, 0.63, OD); P.box(sx * 0.82, 0.84, -1.2, 0.1, 0.03, 0.42, OD2);
        // windscreen pillar, mirror, seat, tail light, roll bar leg
        P.seg(sx * 0.8, 1.1, 0.6, sx * 0.78, 1.74, 0.46, 0.028, 0.028, OD);
        P.seg(sx * 0.86, 1.2, 0.56, sx * 1.0, 1.26, 0.5, 0.01, 0.01, BK); P.box(sx * 1.02, 1.3, 0.49, 0.05, 0.07, 0.01, BK);
        P.box(sx * 0.4, 0.7, -0.08, 0.24, 0.07, 0.26, SEAT); P.seg(sx * 0.4, 0.72, -0.34, sx * 0.4, 1.3, -0.44, 0.24, 0.05, SEAT);
        P.box(sx * 0.66, 0.92, -1.79, 0.07, 0.07, 0.008, TAIL, 90); P.seg(sx * 0.8, 1.2, -0.62, sx * 0.8, 1.72, -0.62, 0.028, 0.028, BK);
        P.box(sx * 0.5, 0.5, 2.03, 0.03, 0.04, 0.03, LG);
      }
      P.seg(-0.78, 1.74, 0.46, 0.78, 1.74, 0.46, 0.028, 0.028, OD); P.seg(-0.8, 1.12, 0.6, 0.8, 1.12, 0.6, 0.028, 0.035, OD); P.seg(-0.8, 1.72, -0.62, 0.8, 1.72, -0.62, 0.028, 0.028, BK);
      P.box(0, 0.86, -1.78, 0.84, 0.3, 0.035, OD);
      P.box(0, 0.7, -1.15, 0.72, 0.07, 0.3, SEAT); P.box(0, 0.98, -1.5, 0.72, 0.2, 0.05, SEAT);
      // spare wheel and fuel can on the back, bumpers, exhaust, aerial
      P.box(0, 1.0, -1.9, 0.3, 0.22, 0.09, BK); P.box(0, 1.0, -1.9, 0.22, 0.3, 0.09, BK); P.box(0, 1.0, -1.995, 0.1, 0.1, 0.005, LG); P.box(0.62, 1.0, -1.88, 0.1, 0.16, 0.06, OD2);
      P.box(0, 0.58, 2.0, 0.82, 0.07, 0.05, BK); P.box(0, 0.56, -1.86, 0.8, 0.06, 0.04, BK); P.seg(-0.5, 0.45, -1.2, -0.5, 0.45, -1.86, 0.03, 0.03, LG);
      P.seg(-0.8, 1.15, -1.6, -0.86, 2.6, -1.75, 0.006, 0.006, BK);
      // dashboard, dials, steering column, gear lever
      P.box(0, 1.04, 0.5, 0.78, 0.08, 0.04, BK); P.box(-0.06, 1.165, 0.49, 0.07, 0.065, 0.03, BK); dial(P, -0.06, 1.17, 0.454, 0.05); dial(P, 0.14, 1.06, 0.454, 0.028); dial(P, 0.26, 1.06, 0.454, 0.028);
      P.seg(-0.4, 0.98, 0.48, -0.4, 1.17, 0.3, 0.012, 0.012, BK); P.seg(0, 0.56, 0.1, 0, 0.82, 0.14, 0.01, 0.01, BK); P.box(0, 0.84, 0.14, 0.02, 0.02, 0.02, BK);
      for (const q of [[0.88, 0.9, 0.1], [0.88, 0.75, -0.9], [-0.88, 0.95, -1.3], [-0.88, 0.8, 0.2], [0.88, 1.0, -1.4]]) D.box(q[0], q[1], q[2], 0.004, 0.03, 0.03, BK);
      D.box(0.3, 1.085, 1.3, 0.06, 0.004, 0.07, BK); D.box(-0.2, 1.085, 1.1, 0.04, 0.004, 0.04, BK); D.box(0, 1.09, 1.5, 0.3, 0.004, 0.2, [36, 34, 30]);
      const Gl = new G.Parts(); Gl.seg(0, 1.16, 0.59, 0, 1.7, 0.47, 0.76, 0.006, [52, 66, 76]);
      return { body: P, glass: Gl, dmg: D, sw: steeringWheel(0.16), swp: [-0.4, 1.17, 0.3], wheel: tyre(0.37, 0.14, true), wheels: [[-0.8, 0.37, 1.25, 1], [0.8, 0.37, 1.25, 1], [-0.8, 0.37, -1.2, 0], [0.8, 0.37, -1.2, 0]], seats: [[-0.4, -0.1], [0.4, -0.1]],
        needle: needle(0.05), np: [-0.06, 1.17, 0.454], lf: [[-0.6, 0.9, 1.93], [0.6, 0.9, 1.93]], lr: [[-0.66, 0.92, -1.81], [0.66, 0.92, -1.81]], ex: [-0.5, 0.45, -1.9] };
    },
    rib() {
      const P = new G.Parts(), S = new G.Parts(), D = new G.Parts();
      for (const sx of [-1, 1]) {
        P.seg(sx * 0.68, 0.3, -1.7, sx * 0.68, 0.3, 1.0, 0.2, 0.2, RUB); P.seg(sx * 0.68, 0.3, 1.0, 0, 0.36, 1.9, 0.2, 0.2, RUB); P.box(sx * 0.68, 0.3, -1.72, 0.17, 0.17, 0.03, DK);
        // grab line and handles along each tube, a rubbing strake
        P.seg(sx * 0.82, 0.46, -1.5, sx * 0.82, 0.46, 0.9, 0.008, 0.008, TAN); for (const z of [-1.1, -0.2, 0.7]) P.box(sx * 0.7, 0.51, z, 0.03, 0.012, 0.08, BK);
        P.seg(sx * 0.89, 0.3, -1.7, sx * 0.89, 0.3, 1.0, 0.008, 0.03, DK);
      }
      // slatted floor, transom, bench, fuel tank and hose, a paddle, bow line
      P.box(0, 0.12, -0.3, 0.5, 0.05, 1.5, GR); for (let i = 0; i < 6; i++) P.box(0, 0.175, -1.5 + i * 0.5, 0.48, 0.004, 0.02, DK);
      P.box(0, 0.35, -1.75, 0.5, 0.25, 0.05, DK); P.box(0, 0.38, -0.9, 0.5, 0.05, 0.16, ORG);
      P.box(-0.25, 0.27, -1.4, 0.14, 0.09, 0.2, RED); P.seg(-0.2, 0.36, -1.5, -0.05, 0.5, -1.78, 0.012, 0.012, BK);
      P.seg(-0.42, 0.2, -1.0, -0.42, 0.2, 0.5, 0.015, 0.015, WD); P.box(-0.42, 0.2, 0.62, 0.06, 0.01, 0.13, WD);
      P.box(0, 0.5, 1.72, 0.03, 0.03, 0.03, LG); P.box(0, 0.2, 1.1, 0.14, 0.03, 0.14, TAN);
      motor(S, -1.95);
      D.box(0.7, 0.505, -0.6, 0.05, 0.004, 0.07, [60, 62, 64]); D.box(-0.7, 0.505, 0.3, 0.06, 0.004, 0.05, [60, 62, 64]); D.box(0.2, 0.18, 0.3, 0.05, 0.004, 0.05, BK);
      return { body: P, steer: S, pivot: -1.85, boat: true, dmg: D, wheels: [], ex: [0, 0.2, -2.2] };
    },
    skiff() {
      const P = new G.Parts(), S = new G.Parts(), D = new G.Parts();
      P.box(0, 0.08, -0.4, 0.8, 0.06, 1.9, MET); P.box(0, 0.4, -2.3, 0.82, 0.3, 0.04, MET); P.seg(0, 0.1, 1.5, 0, 0.25, 2.5, 0.5, 0.05, MET);
      for (const sx of [-1, 1]) {
        P.box(sx * 0.82, 0.4, -0.4, 0.04, 0.3, 1.9, MET); P.seg(sx * 0.8, 0.4, 1.5, 0, 0.5, 2.6, 0.04, 0.3, MET);
        // gunwale rail, pressed ribs down the sides, a rowlock
        P.seg(sx * 0.85, 0.72, -2.3, sx * 0.85, 0.72, 1.5, 0.03, 0.02, GR); for (let i = 0; i < 6; i++) P.box(sx * 0.775, 0.4, -2.0 + i * 0.6, 0.012, 0.28, 0.03, GR);
        P.box(sx * 0.85, 0.77, -0.5, 0.02, 0.04, 0.02, DK);
      }
      for (let i = 0; i < 5; i++) P.box(0, 0.15, -1.9 + i * 0.75, 0.76, 0.012, 0.03, GR);
      // benches, bow deck, a crate, a net, an anchor, fuel can, lamp on a pole
      P.box(0, 0.42, -1.4, 0.78, 0.04, 0.18, SEAT); P.box(0, 0.42, 0.2, 0.78, 0.04, 0.18, SEAT); P.seg(0, 0.62, 1.5, 0, 0.66, 2.3, 0.42, 0.02, GR);
      P.box(0.45, 0.32, -0.7, 0.2, 0.18, 0.2, WD); for (const y of [0.22, 0.4]) P.box(0.45, y, -0.495, 0.2, 0.02, 0.006, [90, 66, 42]);
      P.box(-0.4, 0.22, 0.9, 0.26, 0.08, 0.3, [96, 104, 80]); P.box(-0.45, 0.32, 0.85, 0.16, 0.04, 0.2, [84, 92, 70]);
      P.seg(0.3, 0.16, 1.2, 0.3, 0.16, 1.55, 0.015, 0.015, DK); P.seg(0.16, 0.16, 1.55, 0.44, 0.16, 1.55, 0.015, 0.015, DK);
      P.box(-0.5, 0.28, -1.9, 0.11, 0.14, 0.08, RED); P.seg(0, 0.66, 2.2, 0, 1.1, 2.2, 0.012, 0.012, DK); P.box(0, 1.14, 2.2, 0.03, 0.04, 0.03, LENS, 80);
      motor(S, -2.5);
      for (const q of [[0.865, 0.45, 0.2], [0.865, 0.3, -1.1], [-0.865, 0.5, -0.4], [-0.865, 0.35, 0.9]]) D.box(q[0], q[1], q[2], 0.004, 0.03, 0.03, BK);
      return { body: P, steer: S, pivot: -2.4, boat: true, dmg: D, wheels: [], ex: [0, 0.2, -2.75] };
    }
  };

  // vmax and acc in m/s; off = top-speed factor off the road; wade = water depth that stalls it;
  // seat = [sideways, forward] of the driver; eye = eye height above the ground; noise = how far the engine carries.
  // The militia's armoured car: a slab-sided four-wheeler with a ring mount on the roof, a shielded machine gun on it,
  // and a gunner standing in the hatch behind the shield. The turret is drawn separately so it can swing.
  const AR = [88, 94, 70], AR2 = [70, 76, 56];
  LO.armour = function () {
    const P = new G.Parts(); P.box(0, 0.95, 0, 1.2, 0.45, 2.5, AR); P.box(0, 1.6, -0.2, 1.1, 0.27, 1.9, AR); P.seg(0, 1.35, 2.45, 0, 1.85, 1.55, 1.1, 0.06, AR);
    return { body: P, wheel: wheel(0.55, 0.22), wheels: [[-1.12, 0.55, 1.6, 1], [1.12, 0.55, 1.6, 1], [-1.12, 0.55, -1.5, 0], [1.12, 0.55, -1.5, 0]], turret: LO.armTurret };
  };
  HI.armour = function () {
    const P = new G.Parts(), D = new G.Parts();
    P.box(0, 0.62, 0, 1.0, 0.08, 2.3, BK);
    P.box(0, 0.95, 0, 1.2, 0.45, 2.5, AR); P.box(0, 1.62, -0.25, 1.12, 0.27, 1.95, AR);
    P.seg(0, 1.38, 2.48, 0, 1.88, 1.62, 1.12, 0.06, AR); P.seg(0, 1.38, -2.48, 0, 1.86, -2.15, 1.12, 0.05, AR2);
    for (const sx of [-1, 1]) {
      P.box(sx * 0.42, 1.74, 1.86, 0.26, 0.035, 0.02, BK); P.box(sx * 0.42, 1.78, 1.84, 0.3, 0.012, 0.03, AR2);          // vision slits with hoods
      P.box(sx * 1.21, 1.05, 0.2, 0.02, 0.36, 0.5, AR2); P.box(sx * 1.225, 1.05, 0.45, 0.012, 0.03, 0.06, BK);             // side doors and handles
      for (const z of [1.6, -1.5]) { P.box(sx * 1.12, 1.25, z, 0.2, 0.05, 0.75, AR); P.seg(sx * 1.12, 1.25, z + 0.75, sx * 1.12, 0.85, z + 0.95, 0.2, 0.03, AR); P.seg(sx * 1.12, 1.25, z - 0.75, sx * 1.12, 0.85, z - 0.95, 0.2, 0.03, AR); }
      P.box(sx * 0.82, 1.2, 2.52, 0.13, 0.08, 0.02, LENS, 70); P.box(sx * 0.9, 1.0, -2.52, 0.07, 0.05, 0.01, TAIL, 90);
      P.box(sx * 1.24, 1.5, -0.9, 0.04, 0.15, 0.45, [60, 52, 40]);                                                       // jerrycans and kit on the flanks
      P.box(sx * 0.6, 0.55, 2.55, 0.18, 0.06, 0.06, BK);
    }
    P.box(0, 1.92, -0.35, 0.62, 0.06, 0.62, AR2); P.box(0, 1.98, -0.35, 0.5, 0.03, 0.5, BK);                              // the ring mount
    P.box(0, 1.1, -2.52, 0.45, 0.32, 0.02, AR2); P.box(0, 1.5, -1.6, 0.35, 0.1, 0.35, AR2);                                 // rear door, engine deck
    P.seg(0.8, 1.85, -1.9, 0.88, 3.6, -2.05, 0.008, 0.008, BK);                                                            // whip aerial
    for (const q of [[0.9, 1.2, 1.0], [-0.95, 1.4, -0.4], [1.0, 0.9, -1.7], [-0.5, 1.89, 1.2]]) D.box(q[0], q[1], q[2], 0.05, 0.05, 0.05, BK);
    return { body: P, dmg: D, wheel: tyre(0.55, 0.22, true), wheels: [[-1.12, 0.55, 1.6, 1], [1.12, 0.55, 1.6, 1], [-1.12, 0.55, -1.5, 0], [1.12, 0.55, -1.5, 0]], seats: [[-0.45, 0.6], [0, -0.35]],
      lf: [[-0.82, 1.2, 2.55], [0.82, 1.2, 2.55]], lr: [[-0.9, 1.0, -2.54], [0.9, 1.0, -2.54]], ex: [0.95, 0.7, -2.55], turret: HI.armTurret, tp: [0, 1.98, -0.35] };
  };
  // The gun on its pivot with the shield in front, in its own frame (+z where it points).
  HI.armTurret = (() => { const T = new G.Parts(); T.box(0, 0, 0, 0.08, 0.35, 0.08, BK); T.box(0, 0.35, 0.05, 0.1, 0.09, 0.32, BK); T.seg(0, 0.39, 0.35, 0, 0.39, 1.3, 0.028, 0.028, BK); T.box(0, 0.39, 1.25, 0.04, 0.04, 0.07, BK); T.box(0.16, 0.3, 0.05, 0.07, 0.08, 0.12, [70, 76, 56]); T.box(0, 0.42, 0.55, 0.55, 0.38, 0.025, AR); T.box(0, 0.47, 0.565, 0.07, 0.05, 0.03, BK); return T; })();
  LO.armTurret = (() => { const T = new G.Parts(); T.box(0, 0.42, 0.55, 0.55, 0.38, 0.03, AR); T.seg(0, 0.39, 0.3, 0, 0.39, 1.3, 0.03, 0.03, BK); return T; })();
  // ---- The militia truck: a cab up front, a canvas-covered load bed behind, six wheels.
  const CAB = [74, 82, 58], CANV = [96, 98, 72];
  HI.truck = function () {
    const P = new G.Parts(), D = new G.Parts();
    P.box(0, 0.75, -0.2, 1.05, 0.12, 3.1, BK);                                                   // chassis
    // The cab is a shell you can see out of: floor, door panels and firewall below the window line, open windows above
    // with pillars at the corners, and the roof.
    P.box(0, 0.9, 2.25, 1.08, 0.04, 0.73, BK); P.box(0, 1.3, 2.97, 1.1, 0.43, 0.03, CAB); P.box(0, 2.31, 2.2, 1.12, 0.04, 0.8, CAB);
    for (const sx of [-1, 1]) { P.box(sx * 1.08, 1.28, 2.25, 0.03, 0.45, 0.75, CAB); P.box(sx * 1.07, 2.02, 2.96, 0.04, 0.28, 0.04, CAB); P.box(sx * 1.07, 2.02, 1.52, 0.04, 0.28, 0.04, CAB); }
    P.box(0, 2.26, 2.96, 1.06, 0.04, 0.04, CAB); P.box(0, 1.75, 2.96, 1.06, 0.03, 0.04, CAB); P.box(0, 2.02, 2.97, 0.02, 0.24, 0.02, CAB);     // windscreen frame
    P.box(0, 1.15, 3.05, 1.0, 0.3, 0.12, CAB); P.box(0, 1.1, 3.18, 0.6, 0.22, 0.01, BK);          // bonnet front and grille
    for (const sx of [-1, 1]) {
      P.box(sx * 0.75, 1.05, 3.19, 0.12, 0.1, 0.01, LENS, 80); P.box(sx * 0.95, 1.0, -3.29, 0.07, 0.06, 0.01, TAIL, 90);
      P.box(sx * 1.08, 1.15, 2.4, 0.04, 0.35, 0.55, CAB); P.seg(sx * 1.2, 1.9, 2.95, sx * 1.4, 1.95, 2.85, 0.012, 0.012, BK); P.box(sx * 1.42, 1.95, 2.84, 0.04, 0.1, 0.01, BK);
      P.box(sx * 1.08, 1.2, -1.2, 0.04, 0.25, 2.1, CAB);                                         // bed sides
      for (let i = 0; i < 4; i++) P.box(sx * 1.08, 1.5, 0.75 - i * 1.3, 0.045, 0.1, 0.05, BK);          // (the canvas is off: whoever rides in the back can see and shoot all round)
      P.seg(sx * 1.08, 1.6, 0.8, sx * 1.08, 1.6, -3.2, 0.03, 0.02, BK);
      P.box(sx * 0.4, 1.25, 1.95, 0.25, 0.08, 0.25, SEAT); P.box(sx * 0.4, 1.6, 1.68, 0.25, 0.3, 0.05, SEAT);
      P.box(sx * 0.7, 1.3, -1.2, 0.2, 0.05, 1.9, WD);                                             // benches in the back
    }
    P.seg(-1.0, 1.62, 1.22, 1.0, 1.62, 1.22, 0.14, 0.14, CANV); P.box(0, 1.2, -3.3, 1.05, 0.25, 0.03, CAB); P.box(0, 0.98, 1.45, 1.05, 0.08, 0.06, CAB);
    P.box(0, 1.7, 1.48, 1.08, 0.75, 0.03, CAB);                                                   // cab back wall
    P.box(0, 0.85, 3.3, 1.1, 0.08, 0.06, BK); P.seg(-1.0, 0.7, 1.0, -1.0, 0.7, -0.2, 0.15, 0.15, [90, 94, 90]);       // bumper, fuel tank
    P.box(0, 1.55, 2.6, 0.75, 0.06, 0.04, BK); dial(P, -0.45, 1.62, 2.56, 0.05);
    for (const q of [[0.9, 1.4, 2.2], [-1.1, 1.3, -0.8], [1.1, 1.6, -2.1]]) D.box(q[0], q[1], q[2], 0.004, 0.04, 0.04, BK);
    return { body: P, dmg: D, sw: steeringWheel(0.2), swp: [-0.45, 1.68, 2.48], wheel: tyre(0.5, 0.18, true), wheels: [[-1.0, 0.5, 2.3, 1], [1.0, 0.5, 2.3, 1], [-1.0, 0.5, -1.4, 0], [1.0, 0.5, -1.4, 0], [-1.0, 0.5, -2.5, 0], [1.0, 0.5, -2.5, 0]],
      seats: [[-0.45, 1.95], [0.45, 1.95], [-0.7, -0.4], [0.7, -0.4], [-0.7, -1.6], [0.7, -1.6]], needle: needle(0.05), np: [-0.45, 1.62, 2.555], lf: [[-0.75, 1.05, 3.2], [0.75, 1.05, 3.2]], lr: [[-0.95, 1.0, -3.31], [0.95, 1.0, -3.31]], ex: [1.05, 0.6, 1.2] };
  };
  LO.truck = function () { const P = new G.Parts(); P.box(0, 0.75, -0.2, 1.05, 0.12, 3.1, DK); P.box(0, 1.55, 2.25, 1.1, 0.75, 0.75, OD); P.box(0, 1.15, 3.05, 1.0, 0.3, 0.12, OD); for (const sx of [-1, 1]) P.box(sx * 1.08, 1.3, -1.2, 0.05, 0.32, 2.1, OD); P.box(0, 1.25, -3.28, 1.08, 0.28, 0.04, OD); return { body: P, wheel: wheel(0.5, 0.18), wheels: [[-1.0, 0.5, 2.3, 1], [1.0, 0.5, 2.3, 1], [-1.0, 0.5, -1.4, 0], [1.0, 0.5, -1.4, 0], [-1.0, 0.5, -2.5, 0], [1.0, 0.5, -2.5, 0]], seats: [[-0.45, 1.95], [0.45, 1.95]] }; };
  // ---- An old family saloon, the kind that is everywhere in the towns. The militia hardly look at one from a distance.
  const CAR = [86, 104, 128], GLS = [44, 56, 66];
  HI.car = function () {
    const P = new G.Parts(), D = new G.Parts();
    P.box(0, 0.62, 0, 0.86, 0.26, 2.1, CAR); P.box(0, 0.92, 1.45, 0.84, 0.05, 0.65, CAR); P.box(0, 0.92, -1.6, 0.84, 0.05, 0.5, CAR);       // body, bonnet, boot
    P.box(0, 1.17, -0.15, 0.8, 0.22, 0.95, CAR); P.box(0, 1.4, -0.15, 0.78, 0.02, 0.88, CAR);                                              // cabin and roof
    P.box(0, 1.15, 0.82, 0.76, 0.2, 0.01, GLS); P.box(0, 1.15, -1.12, 0.74, 0.18, 0.01, GLS);                                              // windscreens
    for (const sx of [-1, 1]) {
      P.box(sx * 0.81, 1.17, -0.15, 0.005, 0.18, 0.86, GLS); P.box(sx * 0.6, 0.74, 2.11, 0.14, 0.07, 0.01, LENS, 80); P.box(sx * 0.62, 0.76, -2.11, 0.12, 0.06, 0.01, TAIL, 90);
      P.box(sx * 0.87, 0.78, 0.35, 0.004, 0.02, 0.06, BK); P.box(sx * 0.87, 0.78, -0.6, 0.004, 0.02, 0.06, BK);
      P.box(sx * 0.38, 0.62, -0.1, 0.3, 0.08, 0.28, SEAT); P.box(sx * 0.38, 0.95, -0.38, 0.3, 0.28, 0.05, SEAT);
    }
    P.box(0, 0.62, -1.0, 0.75, 0.08, 0.26, SEAT); P.box(0, 0.48, 2.15, 0.88, 0.06, 0.05, LG); P.box(0, 0.48, -2.15, 0.88, 0.06, 0.05, LG); P.box(0, 0.62, 2.12, 0.42, 0.1, 0.01, BK);
    P.box(0, 0.98, 0.62, 0.72, 0.06, 0.12, BK); dial(P, -0.38, 1.02, 0.55, 0.04);
    for (const q of [[0.88, 0.7, 0.9], [-0.88, 0.65, -1.4], [0.4, 0.98, 1.6]]) D.box(q[0], q[1], q[2], 0.004, 0.04, 0.05, BK);
    return { body: P, dmg: D, sw: steeringWheel(0.17), swp: [-0.38, 1.02, 0.42], wheel: tyre(0.32, 0.11, false), wheels: [[-0.78, 0.32, 1.3, 1], [0.78, 0.32, 1.3, 1], [-0.78, 0.32, -1.3, 0], [0.78, 0.32, -1.3, 0]],
      seats: [[-0.38, -0.1], [0.38, -0.1]], needle: needle(0.04), np: [-0.38, 1.02, 0.545], lf: [[-0.6, 0.74, 2.12], [0.6, 0.74, 2.12]], lr: [[-0.62, 0.76, -2.12], [0.62, 0.76, -2.12]], ex: [0.5, 0.35, -2.1] };
  };
  LO.car = function () { const P = new G.Parts(); P.box(0, 0.62, 0, 0.86, 0.26, 2.1, CAR); P.box(0, 1.17, -0.15, 0.8, 0.22, 0.95, CAR); return { body: P, wheel: wheel(0.32, 0.11), wheels: [[-0.78, 0.32, 1.3, 1], [0.78, 0.32, 1.3, 1], [-0.78, 0.32, -1.3, 0], [0.78, 0.32, -1.3, 0]], seats: [[-0.38, -0.1], [0.38, -0.1]] }; };
  // ---- The electric dirt bike: the same frame, a battery where the engine was, and almost no sound.
  HI.ebike = function () { const m = HI.bike(); m.body.box(0, 0.62, 0.05, 0.13, 0.16, 0.27, [34, 36, 38]); for (const sx of [-1, 1]) m.body.box(sx * 0.133, 0.64, 0.05, 0.004, 0.035, 0.2, [90, 200, 130], 120); return m; };
  LO.ebike = function () { const m = LO.bike(); return m; };
  // ---- v0.28 vehicles ------------------------------------------------------------------------------------------
  // Glass is kept apart (m.glass) so it is not drawn from the driver's seat: you see out through clear windows.
  const RUST = [118, 80, 50], MUD = [96, 86, 66], GLS2 = [52, 66, 76];
  // The old saloon again, rebuilt: a rounded bonnet and boot, wheel arches, thin pillars, chrome bumpers, mirrors,
  // door lines, a little rust and road dirt along the sills.
  HI.car = function () {
    const P = new G.Parts(), D = new G.Parts(), Gl = new G.Parts();
    P.box(0, 0.6, 0, 0.86, 0.2, 2.02, CAR);
    P.seg(0, 0.86, 0.78, 0, 0.79, 2.1, 0.84, 0.05, CAR); P.seg(0, 0.84, -1.12, 0, 0.8, -2.1, 0.84, 0.05, CAR);
    P.box(0, 0.62, 2.08, 0.82, 0.16, 0.04, CAR); P.box(0, 0.62, -2.08, 0.82, 0.16, 0.04, CAR);
    for (const sx of [-1, 1]) {
      for (const z of [1.3, -1.3]) { P.seg(sx * 0.87, 0.78, z - 0.46, sx * 0.87, 0.82, z, 0.035, 0.03, CAR); P.seg(sx * 0.87, 0.82, z, sx * 0.87, 0.78, z + 0.46, 0.035, 0.03, CAR); }
      P.seg(sx * 0.8, 0.86, 0.76, sx * 0.77, 1.38, 0.3, 0.035, 0.03, CAR); P.seg(sx * 0.81, 0.86, -0.22, sx * 0.79, 1.39, -0.22, 0.035, 0.03, CAR);
      P.seg(sx * 0.79, 1.39, -0.72, sx * 0.81, 0.86, -1.1, 0.06, 0.04, CAR); P.seg(sx * 0.78, 1.39, 0.3, sx * 0.78, 1.39, -0.72, 0.03, 0.025, CAR);
      P.box(sx * 0.6, 0.74, 2.12, 0.14, 0.07, 0.01, LENS, 80); P.box(sx * 0.6, 0.74, 2.115, 0.17, 0.09, 0.006, LG); P.box(sx * 0.62, 0.78, -2.12, 0.12, 0.06, 0.01, TAIL, 90);
      P.box(sx * 0.865, 0.64, 0.28, 0.004, 0.19, 0.006, BK); P.box(sx * 0.865, 0.64, -0.72, 0.004, 0.19, 0.006, BK); P.box(sx * 0.87, 0.76, 0.1, 0.006, 0.015, 0.06, LG); P.box(sx * 0.87, 0.76, -0.55, 0.006, 0.015, 0.06, LG);
      P.seg(sx * 0.8, 0.95, 0.68, sx * 0.94, 1.0, 0.62, 0.012, 0.012, BK); P.box(sx * 0.97, 1.0, 0.6, 0.05, 0.04, 0.015, BK);
      P.box(sx * 0.87, 0.44, 0, 0.004, 0.05, 1.85, MUD); P.box(sx * 0.868, 0.6, 1.62, 0.003, 0.05, 0.1, RUST); P.box(sx * 0.868, 0.52, -1.75, 0.003, 0.04, 0.14, RUST);
      P.box(sx * 0.38, 0.6, -0.08, 0.3, 0.08, 0.28, SEAT); P.box(sx * 0.38, 0.92, -0.36, 0.3, 0.28, 0.05, SEAT); P.box(sx * 0.38, 1.24, -0.38, 0.14, 0.06, 0.04, SEAT);
    }
    P.box(0, 1.4, -0.21, 0.78, 0.022, 0.52, CAR);
    P.box(0, 0.6, -0.95, 0.75, 0.08, 0.26, SEAT); P.box(0, 0.88, -1.12, 0.75, 0.24, 0.05, SEAT);
    P.box(0, 0.46, 2.15, 0.9, 0.05, 0.05, LG); P.box(0, 0.46, -2.15, 0.9, 0.05, 0.05, LG); P.box(0, 0.64, 2.11, 0.36, 0.09, 0.01, BK); for (let i = 0; i < 4; i++) P.box(0, 0.58 + i * 0.04, 2.115, 0.34, 0.006, 0.006, LG);
    P.box(0, 0.96, 0.6, 0.74, 0.05, 0.14, BK); P.box(0, 0.88, 0.52, 0.74, 0.06, 0.05, [70, 60, 50]); dial(P, -0.38, 1.02, 0.55, 0.04); P.seg(-0.38, 0.9, 0.58, -0.38, 1.0, 0.44, 0.012, 0.012, BK);
    P.box(0.55, 0.38, -2.14, 0.12, 0.04, 0.005, [210, 200, 160]);
    Gl.seg(0, 0.88, 0.76, 0, 1.37, 0.32, 0.76, 0.006, GLS2); Gl.seg(0, 1.37, -0.72, 0, 0.88, -1.08, 0.76, 0.006, GLS2);
    for (const sx of [-1, 1]) { Gl.box(sx * 0.795, 1.12, 0.03, 0.004, 0.22, 0.24, GLS2); Gl.box(sx * 0.8, 1.12, -0.47, 0.004, 0.22, 0.24, GLS2); }
    for (const q of [[0.88, 0.7, 0.9], [-0.88, 0.65, -1.4], [0.4, 0.9, 1.6]]) D.box(q[0], q[1], q[2], 0.004, 0.04, 0.05, BK);
    return { body: P, glass: Gl, dmg: D, sw: steeringWheel(0.17), swp: [-0.38, 1.02, 0.42], wheel: tyre(0.32, 0.11, false, LG), wheels: [[-0.78, 0.32, 1.3, 1], [0.78, 0.32, 1.3, 1], [-0.78, 0.32, -1.3, 0], [0.78, 0.32, -1.3, 0]],
      seats: [[-0.38, -0.1], [0.38, -0.1]], needle: needle(0.04), np: [-0.38, 1.02, 0.545], lf: [[-0.6, 0.74, 2.13], [0.6, 0.74, 2.13]], lr: [[-0.62, 0.78, -2.13], [0.62, 0.78, -2.13]], ex: [0.5, 0.35, -2.1] };
  };
  // ---- The technical: a battered pickup with a heavy machine gun on a post in the back.
  const PK = [168, 156, 128], PK2 = [128, 118, 96];
  HI.pickup = function () {
    const P = new G.Parts(), D = new G.Parts(), Gl = new G.Parts();
    P.box(0, 0.55, 0, 0.82, 0.07, 2.3, BK);
    P.box(0, 0.8, 1.65, 0.9, 0.24, 0.82, PK); P.seg(0, 1.04, 0.92, 0, 0.99, 2.45, 0.88, 0.04, PK);
    P.box(0, 0.8, 2.46, 0.6, 0.15, 0.01, BK); for (let i = 0; i < 5; i++) P.box(-0.48 + i * 0.24, 0.8, 2.465, 0.02, 0.13, 0.006, LG);
    P.box(0, 0.52, 2.52, 0.95, 0.07, 0.06, BK); P.seg(-0.7, 0.62, 2.58, 0.7, 0.62, 2.58, 0.03, 0.03, BK); for (const sx of [-1, 1]) P.seg(sx * 0.55, 0.5, 2.55, sx * 0.55, 1.0, 2.6, 0.025, 0.025, BK);
    P.box(0, 0.82, 0.42, 0.9, 0.28, 0.52, PK);
    for (const sx of [-1, 1]) {
      P.seg(sx * 0.87, 1.1, 0.92, sx * 0.84, 1.72, 0.55, 0.035, 0.035, PK); P.seg(sx * 0.87, 1.1, -0.08, sx * 0.86, 1.72, -0.08, 0.04, 0.035, PK); P.seg(sx * 0.85, 1.73, 0.55, sx * 0.86, 1.73, -0.08, 0.03, 0.025, PK);
      P.box(sx * 0.905, 0.82, 0.42, 0.004, 0.24, 0.006, BK); P.box(sx * 0.91, 0.98, 0.2, 0.006, 0.015, 0.06, LG);
      P.seg(sx * 0.88, 1.15, 0.85, sx * 1.04, 1.22, 0.8, 0.012, 0.012, BK); P.box(sx * 1.07, 1.24, 0.78, 0.06, 0.06, 0.015, BK);
      for (const z of [1.62, -1.55]) { P.box(sx * 0.9, 1.0, z, 0.06, 0.04, 0.44, PK2); }
      P.box(sx * 0.88, 1.17, -1.35, 0.03, 0.2, 1.15, PK); P.box(sx * 0.89, 1.38, -1.35, 0.04, 0.02, 1.15, PK2);
      P.box(sx * 0.66, 0.86, 2.47, 0.13, 0.08, 0.01, LENS, 80); P.box(sx * 0.85, 1.08, -2.53, 0.05, 0.1, 0.01, TAIL, 90);
      P.box(sx * 0.91, 0.5, 0.3, 0.004, 0.06, 1.9, MUD); P.box(sx * 0.905, 0.95, -0.9, 0.003, 0.06, 0.18, RUST); P.box(sx * 0.905, 0.75, 1.9, 0.003, 0.04, 0.12, RUST);
      P.box(sx * 0.42, 0.88, 0.38, 0.32, 0.07, 0.26, SEAT); P.box(sx * 0.42, 1.18, 0.12, 0.32, 0.26, 0.05, SEAT);
    }
    P.box(0, 1.75, 0.24, 0.86, 0.025, 0.34, PK); P.box(0, 1.2, -0.08, 0.86, 0.12, 0.02, PK);
    P.box(0, 0.95, -1.35, 0.86, 0.04, 1.15, PK2); P.box(0, 1.17, -2.5, 0.88, 0.2, 0.03, PK); P.box(0, 1.17, -0.22, 0.88, 0.2, 0.03, PK);
    P.box(0, 1.15, 0.9, 0.8, 0.05, 0.1, BK); dial(P, -0.42, 1.22, 0.84, 0.045); P.seg(-0.42, 1.1, 0.88, -0.42, 1.2, 0.72, 0.012, 0.012, BK);
    // the gun post, ammunition boxes and a spare wheel in the bed
    P.seg(0, 0.97, -1.0, 0, 1.45, -1.0, 0.05, 0.05, BK); P.box(0, 0.98, -1.0, 0.18, 0.02, 0.18, BK);
    P.box(0.55, 1.08, -1.9, 0.14, 0.1, 0.2, [84, 92, 62]); P.box(0.55, 1.08, -1.45, 0.14, 0.1, 0.2, [84, 92, 62]); P.box(-0.5, 1.1, -2.0, 0.3, 0.12, 0.3, BK);
    Gl.seg(0, 1.12, 0.9, 0, 1.69, 0.57, 0.82, 0.006, GLS2); Gl.box(0, 1.46, -0.08, 0.8, 0.22, 0.004, GLS2);
    for (const sx of [-1, 1]) Gl.box(sx * 0.87, 1.4, 0.42, 0.004, 0.27, 0.42, GLS2);
    for (const q of [[0.9, 0.9, 1.0], [-0.9, 1.0, -0.4], [0.9, 1.2, -1.8], [0.3, 1.04, 1.8]]) D.box(q[0], q[1], q[2], 0.006, 0.05, 0.05, BK);
    return { body: P, glass: Gl, dmg: D, sw: steeringWheel(0.18), swp: [-0.42, 1.22, 0.7], wheel: tyre(0.4, 0.15, true), wheels: [[-0.84, 0.4, 1.6, 1], [0.84, 0.4, 1.6, 1], [-0.84, 0.4, -1.55, 0], [0.84, 0.4, -1.55, 0]],
      seats: [[-0.42, 0.38], [0.42, 0.38]], needle: needle(0.045), np: [-0.42, 1.22, 0.835], lf: [[-0.66, 0.86, 2.48], [0.66, 0.86, 2.48]], lr: [[-0.85, 1.08, -2.54], [0.85, 1.08, -2.54]], ex: [0.6, 0.45, -2.4], turret: HI.mgTurret, tp: [0, 1.48, -1.0] };
  };
  // A heavy machine gun on its swivel, with a small shield, built pointing along +z.
  HI.mgTurret = (() => { const T = new G.Parts(); T.box(0, 0.04, 0, 0.06, 0.06, 0.06, BK); T.box(0, 0.12, 0.08, 0.08, 0.07, 0.3, BK); T.seg(0, 0.14, 0.38, 0, 0.14, 1.3, 0.025, 0.025, BK); T.box(0, 0.14, 1.28, 0.035, 0.035, 0.06, BK); T.box(0.14, 0.08, 0.08, 0.06, 0.07, 0.1, [84, 92, 62]); T.box(0, 0.26, 0.42, 0.34, 0.2, 0.015, [92, 98, 76]); T.seg(-0.05, 0.1, -0.22, 0.05, 0.1, -0.22, 0.02, 0.05, BK); return T; })();
  LO.pickup = function () { const P = new G.Parts(); P.box(0, 0.8, 1.2, 0.9, 0.3, 1.3, PK); P.box(0, 1.45, 0.24, 0.86, 0.3, 0.34, PK); P.box(0, 1.1, -1.35, 0.88, 0.25, 1.15, PK2); return { body: P, wheel: wheel(0.4, 0.15), wheels: [[-0.84, 0.4, 1.6, 1], [0.84, 0.4, 1.6, 1], [-0.84, 0.4, -1.55, 0], [0.84, 0.4, -1.55, 0]], seats: [[-0.42, 0.38], [0.42, 0.38]], turret: HI.mgTurret }; };
  // ---- The tracked APC: a long armoured hull on tracks, sloped front plate, a small turret with a cannon.
  const AP = [92, 98, 74], AP2 = [72, 78, 58];
  HI.apc = function () {
    const P = new G.Parts(), D = new G.Parts();
    P.box(0, 1.15, -0.1, 1.15, 0.55, 2.85, AP); P.seg(0, 0.85, 3.05, 0, 1.68, 2.25, 1.15, 0.06, AP); P.seg(0, 0.7, 2.8, 0, 0.85, 3.05, 1.15, 0.06, AP2); P.seg(0, 1.68, -2.95, 0, 0.9, -3.1, 1.15, 0.06, AP2);
    for (const sx of [-1, 1]) {
      P.box(sx * 1.32, 0.42, -0.05, 0.22, 0.34, 3.0, BK); P.box(sx * 1.32, 0.8, -0.05, 0.24, 0.03, 3.0, [58, 58, 54]);
      for (let i = 0; i < 20; i++) P.box(sx * 1.32, 0.835, -2.9 + i * 0.3, 0.24, 0.012, 0.03, [44, 44, 42]);
      P.box(sx * 1.56, 0.92, -0.05, 0.02, 0.18, 2.95, AP2); P.box(sx * 1.32, 0.42, 3.0, 0.2, 0.2, 0.12, GR); P.box(sx * 1.32, 0.48, -3.06, 0.2, 0.22, 0.12, GR);
      P.box(sx * 0.95, 1.45, 2.4, 0.14, 0.07, 0.02, LENS, 70); P.box(sx * 0.95, 1.2, -3.06, 0.07, 0.05, 0.01, TAIL, 90);
      P.box(sx * 1.17, 1.45, -1.2, 0.03, 0.18, 0.5, [60, 52, 40]); P.box(sx * 1.17, 1.3, 1.2, 0.02, 0.06, 0.8, BK);
      P.box(sx * 1.16, 1.0, 0.3, 0.004, 0.05, 2.0, MUD);
    }
    P.box(-0.5, 1.72, 1.6, 0.3, 0.03, 0.3, AP2); P.box(-0.5, 1.74, 1.85, 0.2, 0.03, 0.03, BK);
    P.box(0, 1.35, -3.0, 0.6, 0.4, 0.03, AP2); P.box(0.6, 1.72, -2.2, 0.3, 0.05, 0.3, BK); P.seg(0.9, 1.7, -2.6, 0.95, 4.0, -2.75, 0.008, 0.008, BK);
    for (const q of [[1.16, 1.2, 1.0], [-1.16, 1.4, -0.4], [1.16, 1.0, -1.7], [-0.5, 1.71, 1.2]]) D.box(q[0], q[1], q[2], 0.05, 0.05, 0.05, BK);
    const wheels = []; for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) wheels.push([sx * 1.32, 0.38, 2.2 - i * 1.1, 0]);
    return { body: P, dmg: D, wheel: tyre(0.36, 0.2, false, GR), wheels, seats: [[-0.5, 1.6], [0, -0.4]], lf: [[-0.95, 1.45, 2.43], [0.95, 1.45, 2.43]], lr: [[-0.95, 1.2, -3.08], [0.95, 1.2, -3.08]], ex: [1.1, 1.5, -2.9], turret: HI.apcTurret, tp: [0, 1.72, -0.3] };
  };
  HI.apcTurret = (() => { const T = new G.Parts(); T.box(0, 0.24, 0, 0.75, 0.24, 0.85, AP); T.seg(0, 0.48, 0.85, 0, 0.3, 1.05, 0.7, 0.04, AP2); T.box(0, 0.3, 1.0, 0.16, 0.12, 0.12, AP2); T.seg(0, 0.3, 1.05, 0, 0.3, 2.9, 0.055, 0.055, BK); T.box(0, 0.3, 2.85, 0.08, 0.08, 0.12, BK); T.seg(0.28, 0.32, 1.0, 0.28, 0.32, 1.6, 0.02, 0.02, BK); T.box(-0.35, 0.52, -0.3, 0.22, 0.04, 0.22, AP2); for (const sx of [-1, 1]) T.box(sx * 0.6, 0.4, 0.6, 0.1, 0.06, 0.08, BK); return T; })();
  LO.apc = function () { const P = new G.Parts(); P.box(0, 1.15, -0.1, 1.15, 0.55, 2.85, AP); for (const sx of [-1, 1]) P.box(sx * 1.32, 0.42, -0.05, 0.22, 0.38, 3.0, BK); return { body: P, wheel: wheel(0.36, 0.2), wheels: [[-1.32, 0.38, 1.6, 0], [1.32, 0.38, 1.6, 0], [-1.32, 0.38, -1.6, 0], [1.32, 0.38, -1.6, 0]], turret: HI.apcTurret }; };
  // ---- A fast speedboat: a long white deep-V hull, a console with a windscreen, a big outboard.
  const WH2 = [226, 222, 210], STR = [168, 58, 42];
  HI.speedboat = function () {
    const P = new G.Parts(), S = new G.Parts(), D = new G.Parts(), Gl = new G.Parts();
    P.box(0, 0.3, -0.4, 0.98, 0.3, 2.3, WHT); P.seg(0, 0.04, 1.8, 0, 0.12, -2.6, 0.4, 0.06, WHT);
    for (const sx of [-1, 1]) { P.seg(sx * 0.98, 0.3, 1.85, 0, 0.42, 3.1, 0.05, 0.28, WHT); P.box(sx * 0.985, 0.38, -0.4, 0.005, 0.045, 2.3, STR); P.seg(sx * 0.985, 0.38, 1.88, sx * 0.04, 0.48, 3.1, 0.006, 0.045, STR); P.seg(sx * 0.95, 0.66, -2.6, sx * 0.95, 0.66, 1.9, 0.03, 0.025, LG); }
    P.seg(-0.92, 0.6, 1.9, 0, 0.66, 3.05, 0.03, 0.03, WH2); P.seg(0.92, 0.6, 1.9, 0, 0.66, 3.05, 0.03, 0.03, WH2);
    P.box(0, 0.6, 2.2, 0.62, 0.02, 0.7, WH2); P.box(0, 0.2, -0.4, 0.9, 0.02, 2.2, [178, 170, 150]);
    P.box(0.35, 0.72, 0.45, 0.32, 0.36, 0.28, WH2); P.box(0.35, 1.07, 0.5, 0.3, 0.02, 0.2, BK); dial(P, 0.28, 1.0, 0.25, 0.035);
    P.box(-0.35, 0.72, 0.45, 0.28, 0.34, 0.26, WH2);
    P.box(0.35, 0.55, -0.35, 0.3, 0.1, 0.28, SEAT); P.box(0.35, 0.85, -0.6, 0.3, 0.25, 0.05, SEAT); P.box(-0.35, 0.55, -0.35, 0.3, 0.1, 0.28, SEAT); P.box(-0.35, 0.85, -0.6, 0.3, 0.25, 0.05, SEAT);
    P.box(0, 0.5, -1.9, 0.9, 0.1, 0.4, SEAT); P.box(0, 0.75, -2.3, 0.9, 0.2, 0.05, SEAT); P.box(0, 0.62, -2.68, 0.95, 0.04, 0.05, LG);
    Gl.seg(0, 1.08, 0.75, 0, 1.38, 0.55, 0.72, 0.006, GLS2);
    motor(S, -2.85); S.box(0, 0.72, -2.85, 0.2, 0.22, 0.22, BK);
    D.box(0.99, 0.4, 0.5, 0.004, 0.05, 0.05, BK); D.box(-0.99, 0.3, -1.0, 0.004, 0.05, 0.05, BK);
    return { body: P, glass: Gl, steer: S, pivot: -2.75, boat: true, dmg: D, wheels: [], ex: [0, 0.2, -3.1], lf: [[0, 0.7, 3.02]], lr: [[-0.9, 0.7, -2.65], [0.9, 0.7, -2.65]] };
  };
  LO.speedboat = function () { const P = new G.Parts(); P.box(0, 0.3, -0.4, 0.98, 0.3, 2.3, WHT); P.seg(0, 0.3, 1.8, 0, 0.42, 3.1, 0.8, 0.28, WHT); P.box(0.35, 0.72, 0.45, 0.32, 0.36, 0.28, WH2); return { body: P, wheels: [] }; };
  // ---- A jet ski: a short hull, a saddle and handlebars.
  const JS = [210, 80, 46];
  HI.jetski = function () {
    const P = new G.Parts(), S = new G.Parts();
    P.box(0, 0.22, -0.2, 0.5, 0.2, 1.2, WHT); P.seg(0, 0.22, 0.95, 0, 0.36, 1.55, 0.38, 0.16, WHT); P.box(0, 0.44, 0.55, 0.42, 0.06, 0.5, JS);
    for (const sx of [-1, 1]) { P.box(sx * 0.505, 0.3, -0.2, 0.005, 0.04, 1.1, JS); P.box(sx * 0.42, 0.42, -0.3, 0.1, 0.02, 0.7, BK); }
    P.seg(0, 0.56, 0.2, 0, 0.62, -0.95, 0.2, 0.08, SEAT); P.box(0, 0.3, -1.4, 0.4, 0.06, 0.08, GR); P.box(0, 0.12, -1.42, 0.1, 0.08, 0.06, BK);
    S.seg(0, 0.5, 0.62, 0, 0.88, 0.42, 0.05, 0.05, JS); S.seg(-0.34, 0.9, 0.4, 0.34, 0.9, 0.4, 0.015, 0.015, LG); for (const sx of [-1, 1]) S.seg(sx * 0.24, 0.9, 0.4, sx * 0.35, 0.9, 0.4, 0.02, 0.02, BK);
    return { body: P, steer: S, pivot: 0.5, wheels: [], ex: [0, 0.12, -1.5] };
  };
  LO.jetski = function () { const P = new G.Parts(); P.box(0, 0.22, -0.2, 0.5, 0.2, 1.2, WHT); P.seg(0, 0.22, 0.95, 0, 0.36, 1.55, 0.38, 0.16, WHT); P.seg(0, 0.56, 0.2, 0, 0.62, -0.95, 0.2, 0.08, JS); return { body: P, wheels: [] }; };
  // A farm tractor: a red bonnet, an open seat under a roll bar, big rear wheels and small front ones.
  const TRR = [176, 54, 40], TRD = [128, 38, 30];
  HI.tractor = function () {
    const P = new G.Parts();
    P.box(0, 1.05, 0.7, 0.42, 0.36, 1.0, TRR); P.box(0, 1.43, 0.7, 0.4, 0.03, 0.95, TRD); P.box(0, 1.0, 1.71, 0.36, 0.28, 0.02, [52, 52, 50]);
    for (let i = 0; i < 4; i++) P.box(0, 0.8 + i * 0.12, 1.73, 0.34, 0.015, 0.01, [120, 120, 114]);
    P.seg(0.28, 1.42, 1.15, 0.28, 2.3, 1.15, 0.035, 0.035, BK); P.box(0.28, 2.32, 1.15, 0.05, 0.04, 0.05, BK);
    P.box(0, 0.88, -0.6, 0.52, 0.3, 0.5, TRR); P.box(0, 0.6, 0.6, 0.12, 0.1, 1.0, BK);
    P.box(0, 1.33, -0.55, 0.26, 0.06, 0.22, SEAT); P.box(0, 1.58, -0.76, 0.26, 0.24, 0.04, SEAT);
    P.seg(0, 1.3, -0.05, 0, 1.72, -0.28, 0.025, 0.025, BK);
    for (const sx of [-1, 1]) {
      P.box(sx * 0.88, 1.52, -0.7, 0.2, 0.035, 0.62, TRR);                                                          // rear mudguards
      P.box(sx * 0.9, 0.76, -0.7, 0.17, 0.76, 0.54, [34, 34, 32]); P.box(sx * 0.9, 0.76, -0.7, 0.165, 0.54, 0.76, [34, 34, 32]);   // big rear wheels
      P.box(sx * 0.92, 0.76, -0.7, 0.18, 0.24, 0.24, [196, 168, 60]);
      P.seg(sx * 0.5, 1.3, -0.98, sx * 0.5, 2.45, -0.98, 0.035, 0.035, BK);                                         // roll bar
      P.box(sx * 0.3, 1.18, 1.72, 0.07, 0.06, 0.01, LENS, 80);
    }
    P.box(0, 2.45, -0.98, 0.53, 0.035, 0.035, BK);
    return { body: P, wheel: tyre(0.42, 0.13, true), wheels: [[-0.72, 0.42, 1.25, 1], [0.72, 0.42, 1.25, 1]], sw: steeringWheel(0.17), swp: [0, 1.74, -0.3], lf: [[-0.3, 1.18, 1.73], [0.3, 1.18, 1.73]], lr: [[-0.5, 1.1, -1.18], [0.5, 1.1, -1.18]], ex: [0.28, 2.3, 1.15] };
  };
  LO.tractor = function () { const P = new G.Parts(); P.box(0, 1.05, 0.7, 0.42, 0.36, 1.0, TRR); P.box(0, 0.88, -0.6, 0.52, 0.3, 0.5, TRR); for (const sx of [-1, 1]) P.box(sx * 0.9, 0.76, -0.7, 0.17, 0.76, 0.62, DK); return { body: P, wheel: wheel(0.42, 0.13), wheels: [[-0.72, 0.42, 1.25, 1], [0.72, 0.42, 1.25, 1]] }; };
  // The truck's glass, kept apart so the driver can see out.
  { const T0 = HI.truck; HI.truck = function () { const m = T0(); const Gl = new G.Parts(); Gl.box(0, 1.9, 2.99, 0.95, 0.3, 0.01, GLS2); for (const sx of [-1, 1]) Gl.box(sx * 1.11, 1.85, 2.2, 0.005, 0.25, 0.4, GLS2); m.glass = Gl; return m; }; }
  // ---- (0.18) The old 4x4 in the Sandvoe garage: a square-cut four-door wagon in the early-90s Limited style (0.18.2):
  // deep pearl blue all over, bumpers and arches the body colour, gold mesh wheels, a chrome slotted grille between square
  // lamps with amber corners, a gold pinstripe, black pillars, a roof rack. A full cabin: dash, a cluster of four dials
  // (revs, speed, fuel, heat: f-wagon.js moves the needles and lights the lamps), seats for five.
  const NV = [32, 50, 110], NV2 = [24, 36, 80], FL = [28, 43, 96], GOLD = [196, 160, 84], CHR = [188, 192, 196], PLA = [38, 38, 38], DSH = [44, 44, 46], DSH2 = [58, 56, 54], HEAD = [150, 144, 132], CLOTH = [70, 70, 74], AMB = [232, 132, 40];
  // gold mesh wheels on road tyres: six spokes and a ring, the look of a lattice at a glance
  const lace = () => {
    const r = 0.37, W = tyre(r, 0.14, false, GOLD), rm = r * 0.8;
    for (let i = 0; i < 3; i++) { const a = i / 3 * 3.1416 + 0.82; W.seg(0, Math.cos(a) * rm * 0.9, Math.sin(a) * rm * 0.9, 0, -Math.cos(a) * rm * 0.9, -Math.sin(a) * rm * 0.9, 0.07, 0.022, GOLD); }
    for (let i = 0; i < 10; i++) { const a0 = i / 10 * 6.2832, a1 = (i + 1) / 10 * 6.2832, q = rm * 0.55; W.seg(0, Math.cos(a0) * q, Math.sin(a0) * q, 0, Math.cos(a1) * q, Math.sin(a1) * q, 0.07, 0.018, GOLD); }
    return W;
  };
  HI.wagon = function () {
    const P = new G.Parts(), D = new G.Parts(), Gl = new G.Parts();
    // the body: a box from the sills to the belt line, the bonnet stepping up to the screen, the roof on thin pillars
    P.box(0, 0.64, 0.02, 0.88, 0.22, 2.02, NV);
    P.seg(0, 0.93, 2.1, 0, 1.0, 0.98, 0.86, 0.07, NV); P.box(0, 1.08, 0.95, 0.86, 0.05, 0.05, NV);
    P.box(0, 1.1, -1.99, 0.86, 0.03, 0.03, NV); P.box(0, 0.97, -2.0, 0.86, 0.13, 0.03, NV); P.box(0, 1.61, -1.99, 0.86, 0.03, 0.03, NV);
    P.box(0, 1.66, -0.62, 0.86, 0.03, 1.38, NV); P.box(0, 1.622, -0.62, 0.82, 0.008, 1.32, HEAD);
    for (const sx of [-1, 1]) {
      P.box(sx * 0.875, 0.98, -0.5, 0.012, 0.14, 1.48, NV);
      P.seg(sx * 0.85, 1.1, 0.98, sx * 0.84, 1.66, 0.72, 0.03, 0.04, NV); P.seg(sx * 0.86, 1.12, -0.08, sx * 0.85, 1.66, -0.08, 0.04, 0.035, PLA);
      P.seg(sx * 0.86, 1.12, -1.0, sx * 0.85, 1.66, -1.0, 0.035, 0.03, PLA); P.seg(sx * 0.86, 1.12, -1.95, sx * 0.85, 1.66, -1.95, 0.06, 0.045, NV);
      P.box(sx * 0.862, 1.645, -0.6, 0.01, 0.015, 1.3, PLA);
      // door lines, handles and the plain trim strip
      for (const z of [0.9, -0.08, -1.02]) P.box(sx * 0.889, 0.8, z, 0.004, 0.32, 0.006, NV2);
      P.box(sx * 0.889, 1.04, 0.02, 0.006, 0.014, 0.06, PLA); P.box(sx * 0.889, 1.04, -0.92, 0.006, 0.014, 0.06, PLA);
      P.box(sx * 0.89, 0.8, -0.5, 0.004, 0.02, 1.4, NV2); P.box(sx * 0.892, 0.96, -0.5, 0.004, 0.012, 1.52, GOLD);
      // squared arches over the wheels and the cladding between them, all the body colour
      for (const z of [1.3, -1.3]) { P.seg(sx * 0.9, 0.5, z - 0.52, sx * 0.9, 0.84, z - 0.3, 0.035, 0.05, FL); P.box(sx * 0.9, 0.85, z, 0.035, 0.05, 0.32, FL); P.seg(sx * 0.9, 0.84, z + 0.3, sx * 0.9, 0.5, z + 0.52, 0.035, 0.05, FL); }
      P.box(sx * 0.895, 0.5, -0.0, 0.02, 0.08, 0.78, FL);
      // square headlights in black surrounds, the orange corners and the turn lamps in the bumper; tall tail lamps
      P.box(sx * 0.57, 0.85, 2.118, 0.15, 0.09, 0.006, BK); P.box(sx * 0.57, 0.85, 2.124, 0.12, 0.07, 0.006, LENS, 80);
      P.box(sx * 0.8, 0.85, 2.11, 0.07, 0.08, 0.01, AMB, 60); P.box(sx * 0.885, 0.85, 2.02, 0.006, 0.075, 0.08, AMB, 60);
      P.box(sx * 0.8, 0.88, -2.035, 0.05, 0.2, 0.008, TAIL, 90); P.box(sx * 0.8, 0.74, -2.037, 0.045, 0.035, 0.006, WHT, 40); P.box(sx * 0.8, 0.86, -2.03, 0.065, 0.24, 0.005, PLA);
      // roof rails, door mirrors, mud and a little rust
      P.seg(sx * 0.68, 1.75, 0.45, sx * 0.68, 1.75, -1.75, 0.02, 0.015, BK); for (const z of [0.4, -0.6, -1.7]) P.box(sx * 0.68, 1.71, z, 0.03, 0.03, 0.05, BK);
      P.seg(sx * 0.86, 1.16, 0.86, sx * 0.99, 1.19, 0.8, 0.015, 0.015, PLA); P.box(sx * 1.02, 1.2, 0.78, 0.04, 0.08, 0.1, PLA); P.box(sx * 1.02, 1.2, 0.67, 0.035, 0.07, 0.006, [140, 156, 164], 40);
      P.box(sx * 0.9, 0.45, 0, 0.003, 0.03, 1.9, MUD);
      // in the cabin: the front seats, the inside of the rear doors
      P.box(sx * 0.42, 0.93, -0.06, 0.24, 0.06, 0.26, CLOTH); P.box(sx * 0.42, 1.24, -0.34, 0.24, 0.28, 0.05, CLOTH); P.box(sx * 0.42, 1.56, -0.36, 0.12, 0.07, 0.05, CLOTH);
      P.box(sx * 0.85, 1.12, -0.55, 0.012, 0.07, 0.42, [70, 66, 62]); P.box(sx * 0.82, 1.15, -0.6, 0.03, 0.018, 0.2, [58, 54, 50]);
    }
    // the face: a chrome surround from lamp to lamp, a slotted grille between, body-colour bumpers with a black rub strip
    P.box(0, 0.85, 2.113, 0.74, 0.105, 0.008, CHR); P.box(0, 0.85, 2.12, 0.4, 0.085, 0.008, BK); for (let i = 0; i <= 10; i++) P.box(-0.4 + i * 0.08, 0.85, 2.126, 0.012, 0.082, 0.006, CHR);
    P.box(0, 0.56, 2.15, 0.92, 0.1, 0.07, NV); P.box(0, 0.57, 2.222, 0.9, 0.02, 0.004, PLA); P.box(0, 0.52, -2.07, 0.92, 0.1, 0.07, NV); P.box(0, 0.53, -2.142, 0.9, 0.02, 0.004, PLA);
    for (const z of [0.15, -1.25]) P.seg(-0.68, 1.765, z, 0.68, 1.765, z, 0.025, 0.02, BK); P.box(0, 0.75, -2.035, 0.13, 0.05, 0.005, [210, 200, 160]);
        // the rear bench, the floor of the load space, the centre console and the gear lever
    P.box(0, 0.93, -1.08, 0.8, 0.06, 0.26, CLOTH); P.box(0, 1.22, -1.36, 0.8, 0.26, 0.05, CLOTH); P.box(0, 0.88, -1.7, 0.84, 0.02, 0.28, [52, 50, 48]);
    P.box(0, 0.96, 0.3, 0.11, 0.1, 0.34, DSH2); P.seg(0, 1.04, 0.42, 0, 1.18, 0.38, 0.01, 0.01, BK); P.box(0, 1.19, 0.38, 0.022, 0.022, 0.022, BK);
    // the dash: a long top, the face below it, a hood over the driver's dials; the dials themselves
    P.box(0, 1.19, 0.76, 0.84, 0.05, 0.14, DSH); P.box(0, 1.02, 0.7, 0.84, 0.13, 0.06, DSH2); P.box(-0.4, 1.275, 0.66, 0.22, 0.02, 0.08, DSH);
    P.box(-0.4, 1.16, 0.626, 0.2, 0.08, 0.006, BK);
    dial(P, -0.4, 1.16, 0.618, 0.05); dial(P, -0.535, 1.16, 0.618, 0.045); dial(P, -0.19, 1.148, 0.618, 0.028);
    P.box(0.3, 1.06, 0.64, 0.14, 0.05, 0.01, BK); P.box(0.3, 1.06, 0.635, 0.1, 0.02, 0.004, [120, 170, 110], 120);
    for (const x of [-0.12, 0.12, 0.62]) P.box(x, 1.12, 0.63, 0.05, 0.025, 0.006, BK);
    Gl.seg(0, 1.12, 0.99, 0, 1.64, 0.74, 0.82, 0.006, GLS2); Gl.box(0, 1.355, -1.99, 0.8, 0.235, 0.004, GLS2);
    for (const sx of [-1, 1]) { Gl.box(sx * 0.87, 1.385, 0.42, 0.004, 0.255, 0.47, GLS2); Gl.box(sx * 0.87, 1.385, -0.54, 0.004, 0.255, 0.42, GLS2); Gl.box(sx * 0.87, 1.385, -1.48, 0.004, 0.255, 0.44, GLS2); }
    for (const q of [[0.9, 0.9, 1.0], [-0.9, 1.0, -0.4], [0.9, 1.1, -1.6], [0.3, 1.13, 1.7], [-0.9, 0.7, 0.4]]) D.box(q[0], q[1], q[2], 0.006, 0.05, 0.05, BK);
    return { body: P, glass: Gl, dmg: D, sw: steeringWheel(0.19), swp: [-0.4, 1.16, 0.42], wheel: lace(), wheels: [[-0.8, 0.37, 1.3, 1], [0.8, 0.37, 1.3, 1], [-0.8, 0.37, -1.3, 0], [0.8, 0.37, -1.3, 0]],
      seats: [[-0.42, -0.1], [0.42, -0.1], [-0.45, -1.05], [0, -1.05], [0.45, -1.05]], needle: needle(0.05), np: [-0.4, 1.16, 0.612], lf: [[-0.57, 0.85, 2.13], [0.57, 0.85, 2.13]], lr: [[-0.8, 0.9, -2.04], [0.8, 0.9, -2.04]], ex: [0.5, 0.38, -2.05],
      rnp: [-0.535, 1.16, 0.612], tnp: [-0.19, 1.148, 0.612], lamps: [-0.33, 1.106, 0.617] };
  };
  LO.wagon = function () { const P = new G.Parts(); P.box(0, 0.64, 0.02, 0.88, 0.22, 2.02, NV); P.box(0, 0.98, 1.5, 0.86, 0.06, 0.62, NV); P.box(0, 1.33, -0.62, 0.86, 0.33, 1.38, NV); P.box(0, 0.55, 2.15, 0.92, 0.1, 0.07, NV); return { body: P, wheel: wheel(0.37, 0.14), wheels: [[-0.8, 0.37, 1.3, 1], [0.8, 0.37, 1.3, 1], [-0.8, 0.37, -1.3, 0], [0.8, 0.37, -1.3, 0]], seats: [[-0.42, -0.1], [0.42, -0.1], [-0.45, -1.05], [0, -1.05], [0.45, -1.05]] }; };
  G.VEHICLES = [
    { id: 'quad', name: 'Quad', vmax: 17, acc: 7, off: 0.9, wade: 0.5, len: 1.9, wid: 1.15, hgt: 0.9, wb: 1.2, seat: [0, -0.2], seatY: 0.89, hands: [0.3, 0.12, 0.5], feet: [0.28, -0.45, 0.15], eye: 1.5, noise: 150, hp: 140 },
    { id: 'ebike', name: 'Electric bike', two: true, vmax: 21, acc: 8, off: 0.85, wade: 0.35, len: 2.0, wid: 0.6, hgt: 0.9, wb: 1.36, seat: [0, -0.25], seatY: 0.95, hands: [0.28, 0.1, 0.62], feet: [0.2, -0.5, 0.1], eye: 1.55, noise: 30, hp: 80 },
    { id: 'truck', name: 'Militia truck', vmax: 22, acc: 4, off: 0.75, wade: 0.9, len: 6.6, wid: 2.3, hgt: 2.6, wb: 3.9, seat: [-0.45, 1.95], seatY: 1.3, hands: [0.18, 0.3, 0.42], eye: 2.0, noise: 220, hp: 520 },
    { id: 'car', name: 'Old car', civ: true, vmax: 30, acc: 6.5, off: 0.55, wade: 0.45, len: 4.3, wid: 1.75, hgt: 1.45, wb: 2.6, seat: [-0.38, -0.1], seatY: 0.62, hands: [0.18, 0.22, 0.36], eye: 1.22, noise: 110, hp: 220 },
    { id: 'bike', name: 'Dirt bike', two: true, vmax: 25, acc: 9, off: 0.85, wade: 0.4, len: 2.0, wid: 0.6, hgt: 0.9, wb: 1.36, seat: [0, -0.25], seatY: 0.95, hands: [0.28, 0.1, 0.62], feet: [0.2, -0.5, 0.1], eye: 1.55, noise: 170, hp: 90 },
    { id: 'buggy', name: 'Buggy', vmax: 24, acc: 8, off: 0.92, wade: 0.5, len: 2.9, wid: 1.75, hgt: 0.75, wb: 2.0, seat: [-0.33, -0.2], seatY: 0.74, hands: [0.15, 0.14, 0.44], eye: 1.28, noise: 160, hp: 180 },
    { id: 'scout', name: 'Scout car', vmax: 27, acc: 6, off: 0.72, wade: 0.7, len: 3.9, wid: 1.8, hgt: 1.15, wb: 2.45, seat: [-0.4, -0.1], seatY: 0.91, hands: [0.15, 0.26, 0.38], eye: 1.52, noise: 130, hp: 260 },
    { id: 'armour', name: 'Armored car', vmax: 19, acc: 4.5, off: 0.8, wade: 1.1, len: 5.2, wid: 2.4, hgt: 1.9, wb: 3.1, seat: [0, -0.35], seatY: 1.2, hands: [0.2, 0.3, 0.4], eye: 2.55, noise: 240, hp: 900, armour: true },
    { id: 'rib', name: 'Inflatable boat', boat: true, vmax: 17, acc: 5.2, draft: 0.16, len: 3.8, wid: 1.7, hgt: 0.5, wb: 2, seat: [0.3, -1.2], seatY: 0.52, hands: [0.16, 0.06, 0.3], eye: 1.25, noise: 120, hp: 120 },
    { id: 'skiff', name: 'Fishing boat', boat: true, vmax: 17, acc: 4.6, draft: 0.5, len: 5.0, wid: 1.8, hgt: 0.7, wb: 2.6, seat: [0.45, -1.6], seatY: 0.55, hands: [0.16, 0.06, 0.3], eye: 1.35, noise: 140, hp: 220 },
    { id: 'pickup', name: 'Gun pickup', gun: true, vmax: 28, acc: 6, off: 0.7, wade: 0.7, len: 5.1, wid: 1.85, hgt: 1.78, wb: 3.15, seat: [-0.42, 0.38], seatY: 0.86, hands: [0.18, 0.3, 0.42], eye: 1.55, noise: 140, hp: 300 },
    { id: 'apc', name: 'Tracked APC', gun: true, armour: true, closed: true, tracks: true, vmax: 15, acc: 3.5, off: 0.95, wade: 1.3, len: 6.4, wid: 2.9, hgt: 2.3, wb: 4.4, seat: [-0.5, 1.6], seatY: 1.2, hands: [0.2, 0.3, 0.4], eye: 2.6, noise: 260, hp: 1400 },
    { id: 'speedboat', name: 'Speedboat', boat: true, vmax: 31, acc: 8, draft: 0.32, len: 6.2, wid: 2.0, hgt: 1.1, wb: 3.2, seat: [0.35, -0.35], seatY: 0.6, hands: [0.16, 0.12, 0.42], eye: 1.55, noise: 200, hp: 260 },
    { id: 'tractor', name: 'Tractor', civ: true, vmax: 9, acc: 3, off: 0.95, wade: 0.7, len: 3.4, wid: 1.9, hgt: 2.3, wb: 2.0, seat: [0, -0.55], seatY: 1.32, hands: [0.2, 0.25, 0.4], eye: 2.05, noise: 170, hp: 260 },
    { id: 'jetski', name: 'Jet ski', boat: true, vmax: 27, acc: 9, draft: 0.12, len: 3.1, wid: 1.0, hgt: 0.7, wb: 1.6, seat: [0, -0.4], seatY: 0.62, hands: [0.28, 0.1, 0.5], feet: [0.25, -0.35, 0.1], eye: 1.55, noise: 150, hp: 90 },
    { id: 'wagon', name: 'Old 4x4', civ: true, hiBeam: true, sideMir: true, vmax: 26, acc: 6, off: 0.86, wade: 0.85, len: 4.3, wid: 1.8, hgt: 1.68, wb: 2.6, seat: [-0.42, -0.1], seatY: 0.95, hands: [0.18, 0.22, 0.36], eye: 1.5, noise: 115, hp: 380 }
  ];
  G.VEHICLES.find(d => d.id === 'armour').gun = true;
  Object.assign(G._veh, { HI, LO, tyre, wheel, dial, needle, steeringWheel, lace, NV, NV2, FL });          // shared with vehicles-own.js (0.24)
  G.VEHICLE_BY_ID = {}; for (const d of G.VEHICLES) { d.model = HI[d.id](); d.lo = LO[d.id](); G.VEHICLE_BY_ID[d.id] = d; }
  // Every vehicle comes in three states of wear (fresh, dusty, faded and sun-bleached), and a burnt-out shell once destroyed.
  for (const d of G.VEHICLES) { const b = d.model.body; d.model.worn = [b, b.tint([0.9, 0.87, 0.82], [18, 15, 10]), b.tint([0.8, 0.8, 0.8], [30, 29, 26])]; d.model.burnt = b.tint([0.22, 0.2, 0.19], [18, 13, 9], false); d.lo.burnt = d.lo.body.tint([0.22, 0.2, 0.19], [18, 13, 9], false); }

  G.Vehicles = class {
    constructor(world, chunks, militia, fx) {
      this.w = world; this.chunks = chunks; this.mil = militia; this.fx = fx; this.list = []; this.mb = new G.MeshBuf(4096);
      this.r = G.rng(world.seed ^ 0x0CA75EED); this.time = 0; this.onRunOver = null; this.ev = [];
      world.dyn = new Float32Array(0); world.dynRef = this.list;
      this.spawn(); this.sync();
      militia.vehicles = this;
    }
    update(dt, p, time, driven) {
      this.time = time;
      for (const V of this.list) {
        const d = V.def, A = V.ai;
        // How hot the engine is: it warms up in under a minute while someone is at the wheel, and takes several to cool.
        { const run = V.driver && V.hp > 0, top = d.id === 'ebike' ? 0.35 : 1; if (V.heat === undefined) V.heat = V.driver === 'ai' ? top : 0; V.heat = V.fire || (V.burnt && !V.cool0) ? 1.3 : run ? Math.min(top, V.heat + dt / 45) : Math.max(0, V.heat - dt / 300); if (V.burnt) V.cool0 = true; }
        // On fire: flames over the engine, black smoke, and a few seconds before the fuel goes up.
        if (!V.burnt && !V.fire && !d.armour && V.hp < d.hp * 0.15) this.hurtCheck(V);
        if (V.fire && !V.burnt) {
          V.fire += dt; V.hp -= d.hp * 0.021 * dt;
          if ((V.flameT = (V.flameT || 0) - dt) <= 0) { V.flameT = 0.07; const fz = d.boat ? -d.len * 0.35 : d.two ? 0 : d.len * 0.3; this.fx.puff(V.x + Math.sin(V.yaw) * fz + (Math.random() - 0.5) * d.wid * 0.6, V.y + d.hgt * 0.8, V.z - Math.cos(V.yaw) * fz + (Math.random() - 0.5) * d.wid * 0.6, 7, 0.9 + Math.random() * 0.6); if (Math.random() < 0.35) this.fx.puff(V.x + Math.sin(V.yaw) * fz, V.y + d.hgt + 0.4, V.z - Math.cos(V.yaw) * fz, 3, 2); }
          if (V.hp <= 0) this.blowUp(V);
        }
        if (A && V.driver === 'ai' && A.step) A.step(V, dt);          // (a boat with a crew of its own: f-rides.js)
        else if (A && V.driver === 'ai' && A.mode === 'chase' && this.road) this.road.steer(V, A, dt, p, driven);
        else if (A && V.driver === 'ai') {
          // waiting for its crew to walk over and climb in
          if (V.boarders > 0) { this.drive(V, 0, 0, true, dt); if (V.boardList && V.boardList.every(o => !o.alive || o.boardDone || o.state !== 'board')) { const L = V.boardList.filter(o => o.alive && o.state === 'board'); for (const o of V.boardList) if (o.boardDone && !L.includes(o)) { o.boardDone = false; o.hide = false; } V.boardList = null; V.boarders = 0; if (L.length) this.board(V, L); else { V.ai = null; V.driver = null; } } continue; }
          // The supply car waiting: unloading at the hideout, or loading up again at home. Its driver still keeps his eyes open.
          if (A.wait > 0) {
            A.wait -= dt; this.drive(V, 0, 0, true, dt);
            // (a gun vehicle's crew stays aboard and fights from it: see below)
            let alarm = null; if (!d.gun) V.crew.forEach(e => { if (e.state !== 'ride' || !e.alive) alarm = e; }); if (alarm) this.dismount(V, alarm.lk);
            continue;
          }
          const R = A.route; let t = R[A.ri];
          while (Math.hypot(t[0] - V.x, t[1] - V.z) < 9) {
            const n = A.ri + A.rd;
            if (A.mode === 'goto' && A.ri >= A.end) { this.dismount(V, A.lk); break; }
            if (A.mode === 'block' && A.ri >= A.end) { this.setBlock(V); break; }
            if (A.mode === 'convoy' && n < 0) { A.done = true; break; }
            // a job convoy at the end of its road: it pulls up at the depot and the crews get out to guard it
            if (A.stopEnd && n >= R.length) { this.dismount(V, null); V.atDepot = true; break; }
            if (n < 0 || n >= R.length) { A.rd = -A.rd; A.turn = true; if (A.mode === 'supply') A.wait = n >= R.length ? 35 + Math.random() * 30 : 200 + Math.random() * 160; if (A.mode === 'convoy' && V.group) this.turnConvoy(V.group); break; }
            A.ri = n; t = R[n];
          }
          if (!V.ai) continue;
          const err = angDiff(Math.atan2(t[0] - V.x, -(t[1] - V.z)), V.yaw);
          if (A.turn) { V.v *= 1 - Math.min(1, dt * 4); if (Math.abs(V.v) < 0.5) V.yaw += Math.sign(err) * 1.1 * dt; if (Math.abs(err) < 0.35) A.turn = false; this.drive(V, 0, 0, true, dt); }
          else {
            // traffic: pull up to be checked at a checkpoint or roadblock; drive off fast from shooting
            if (A.mode === 'traffic') { if (A.fleeT > 0) A.fleeT -= dt; else for (const s of this.w.sites) if ((s.type === 'checkpoint' || s.type === 'roadblock') && A.checked !== s && Math.abs(s.x - V.x) < 18 && Math.abs(s.z - V.z) < 18) { A.checked = s; A.wait = 4 + Math.random() * 4; break; } }
            let want = A.hold ? 0 : A.speed * (1 - Math.min(0.65, Math.abs(err) * 0.9)) * (A.fleeT > 0 ? 1.7 : 1);
            // (0.16) ease off before a bend rather than taking it flat out and finding a wall
            const nx = R[A.ri + A.rd]; if (nx && want > 4) { const dT = Math.hypot(t[0] - V.x, t[1] - V.z), bend = Math.abs(angDiff(Math.atan2(nx[0] - t[0], -(nx[1] - t[1])), Math.atan2(t[0] - V.x, -(t[1] - V.z)))); if (dT < 28 && bend > 0.35) want = Math.min(want, Math.max(4, A.speed * (1 - Math.min(0.55, (bend - 0.35) * 0.6) * (1 - dT / 28)))); }
            // (0.16) and brake for whatever is stopped in the road ahead: another car, or someone on foot (unless it is a run at you)
            if (want > 0 && ((A.lookT = (A.lookT || 0) - dt) <= 0 || A.block)) {
              A.lookT = 0.3; A.block = 0; A.byCar = false; const fx = Math.sin(V.yaw), fz = -Math.cos(V.yaw), L = 9 + d.len * 0.5 + Math.abs(V.v) * 1.4, ahead = (x, z, r) => { const dx = x - V.x, dz = z - V.z, f = dx * fx + dz * fz; return f > 0 && f < L && Math.abs(dx * fz - dz * fx) < d.wid * 0.5 + r ? f : 0; };
              // (0.16.1) a car still stopped ahead stays in the way once this one has stopped too (it used to creep on into it)
              if (!(A.bIgn > 0)) for (const o of this.list) if (o !== V && o !== A.lead && Math.abs(o.x - V.x) < L + 4 && Math.abs(o.z - V.z) < L + 4 && Math.abs(o.v) < Math.max(1.5, Math.abs(V.v) * 0.6)) { const f = ahead(o.x, o.z, o.def.wid * 0.5); if (f) { A.block = Math.max(A.block, L - f + o.def.len * 0.5); A.byCar = true; } }
              // anyone in the squad on foot, not only whoever is hosting
              if (A.mode !== 'goto' && A.mode !== 'block' && !(A.fleeT > 0)) for (const q of (G.F && G.F.squad && G.F.squad.length ? G.F.squad : [p])) if (q && q.here !== false && !q.out && !q.dead && !(q.veh >= 0)) { const f = ahead(q.x, q.z, 0.5); if (f) A.block = Math.max(A.block, L - f + 0.5); }
            }
            // (A.block = how far into the stretch it needs clear the thing reaches: it pulls up a couple of metres short)
            // held up by a car that does not move off: after six seconds it stops waiting and gets round it (or turns back)
            if (A.bIgn > 0) A.bIgn -= dt; else if (A.block > 0 && A.byCar) { if ((A.bw = (A.bw || 0) + dt) > 6) { A.bw = 0; A.bIgn = 8; A.block = 0; } } else A.bw = 0;
            if (A.block > 0) { const room = Math.max(0, (9 + d.len * 0.5 + Math.abs(V.v) * 1.4) - A.block - d.len * 0.5 - 2.5); want = Math.min(want, room * 0.9); }
            // in a convoy, keep a steady gap behind the vehicle in front
            if (A.lead) { const L = A.lead, gap = Math.hypot(L.x - V.x, L.z - V.z); if (!L.ai || L.hp <= 0) A.lead = null; else if (gap < 22) want = Math.min(want, Math.max(0, (gap - 12) * 0.8)); }
            // A job convoy out of your sight keeps steadily to its road (it does not get caught on the trees at the bends);
            // near you it is driven properly, and if it does get stuck it backs off and tries again rather than turning back.
            if (V.convoyJob && this.road && Math.hypot(V.x - p.x, V.z - p.z) > 160) this.road.rail(V, t[0], t[1], Math.max(2, want), dt);
            else if (A.rev > 0) { A.rev -= dt; this.drive(V, -1, A.side, false, dt); }
            else this.drive(V, V.v < want ? 0.8 : 0, clamp(err * 1.8 + this.shy(V), -1, 1), V.v > want + (A.block > 0 ? 0.4 : 2.5), dt);
            // stuck = barely moving, whatever the wheels are doing (pressed against a wall or another car, they still spin)
            const sp = A.px === undefined ? 9 : Math.hypot(V.x - A.px, V.z - A.pz) / Math.max(dt, 1e-3); A.px = V.x; A.pz = V.z;
            A.stuck = Math.min(Math.abs(V.v), sp) < 0.6 && !(A.block > 0 && A.byCar) ? A.stuck + dt : 0;          // (waiting behind a car is not being stuck)
            if (A.mode === 'patrol' && A.ri !== A.ri1) { A.ri1 = A.ri; A.tries = 0; }
            if ((V.convoyJob || ((A.mode === 'goto' || A.mode === 'patrol' || V.vil) && (A.tries | 0) < 4)) && A.stuck > 2) { A.tries = (A.tries | 0) + 1; A.stuck = 0; A.rev = 1.2; A.side = -(A.side || 1); }
            else if (A.stuck > 3.5 && !(A.lead && Math.hypot(A.lead.x - V.x, A.lead.z - V.z) < 24)) { if (A.mode === 'goto') { this.dismount(V, A.lk); continue; } if (A.mode === 'block') { this.setBlock(V); continue; } A.turn = true; A.rd = -A.rd; A.ri = Math.max(0, Math.min(A.route.length - 1, A.ri + A.rd)); A.stuck = 0; }
          }
          // The crew rides along; if any of them has noticed something, everyone gets out.
          let alarm = null;
          if (d.gun) {
            // The armoured car does not stop for anything short of the gunner seeing you: then it halts and he fires.
            // Kill the gunner and the driver bails out and fights on foot.
            this.basis(V); const tp = d.model.tp, gx = V.x + V.r[0] * tp[0] + V.f[0] * tp[2], gz = V.z + V.r[2] * tp[0] + V.f[2] * tp[2];
            const dr = V.crew[0], gn = V.crew[1];
            if (dr) { dr.x = V.x; dr.z = V.z; dr.y = V.y + 0.3; dr.yaw = V.yaw; }
            if (gn) { gn.x = gx; gn.z = gz; gn.y = V.y + 1.0; if (gn.alive) V.tur = gn.yaw; }
            if (gn && !gn.alive) { V.crew.splice(1, 1); this.dropDead(V, gn); if (dr) { dr.elev = false; dr.inside = false; } this.dismount(V, { x: p.x, z: p.z }); continue; }
            A.hold = !!(gn && ((gn.state === 'combat' && gn.vis > 0) || gn.state === 'brawl'));
          } else {
            V.crew.forEach((e, i) => { e.x = V.x + (i ? 0.4 : -0.4) * Math.cos(V.yaw); e.z = V.z + (i ? 0.4 : -0.4) * Math.sin(V.yaw); e.y = V.y + 0.2; e.yaw = V.yaw; if (e.state !== 'ride' || !e.alive) alarm = e; });
            if (alarm) this.dismount(V, alarm.lk);
          }
          // Anyone on foot in front of a moving car gets hit.
          if (Math.abs(V.v) > 5 && !p.dead && !driven && this.over(V, p.x, p.z) && this.onRunOver) this.onRunOver(30);
        } else if (V !== driven) {
          if (Math.abs(V.v) > 0.05 || d.boat || V.towBy >= 0) this.drive(V, 0, 0, !d.boat && !(V.towBy >= 0), dt);       // parked: roll to a stop, boats keep bobbing
        }
        if (V.down && V.down < 1) V.down = Math.min(1, V.down + dt * 3.2);
        // What a moving vehicle throws up, for anything near enough to see.
        const av = Math.abs(V.v);
        if (Math.abs(V.x - p.x) < 280 && Math.abs(V.z - p.z) < 280) {
          const sy = Math.sin(V.yaw), cy = Math.cos(V.yaw), wet = this.mil.weather ? this.mil.weather.wet || 0 : 0;
          if (d.boat) { if (av > 2.5 && (V.dustT -= dt) <= 0) { V.dustT = 0.09; this.fx.puff(V.x - sy * d.len * 0.5 + (Math.random() - 0.5) * 0.8, V.y + 0.2, V.z + cy * d.len * 0.5 + (Math.random() - 0.5) * 0.8, 1, 0.9 + av / 9); } }
          else if (!(V.air > 0)) {
            const sliding = V.over > 1.15 && av > 5;
            // dust off bare ground behind the back wheels, and a lot more of it in a slide
            if (av > 6 && wet < 0.5 && (sliding || !V.onRoad) && (V.dustT -= dt) <= 0) { V.dustT = sliding ? 0.05 : 0.12; this.fx.puff(V.x - sy * d.wb * 0.5 + (Math.random() - 0.5) * d.wid * 0.7, V.y + 0.15, V.z + cy * d.wb * 0.5 + (Math.random() - 0.5) * d.wid * 0.7, 0, (sliding ? 1.5 : 0.8) + av / 22); }
            // spray thrown up from the wheels through standing water after rain
            const pud = this.mil.weather ? this.mil.weather.puddle || 0 : 0;
            if (pud > 0.25 && av > 5 && (V.sprT = (V.sprT || 0) - dt) <= 0) { V.sprT = 0.07 / pud; for (const s of d.two ? [0] : [-1, 1]) this.fx.puff(V.x - sy * d.wb * 0.45 + cy * s * d.wid * 0.45, V.y + 0.2, V.z + cy * d.wb * 0.45 + sy * s * d.wid * 0.45, 1, 0.6 + av / 14); }
            // a puff from the exhaust pulling away
            const e = d.model.ex;
            if (e && V.thr > 0.2 && av < 7 && V.hp > 0 && (V.driver || V === driven) && (V.exT -= dt) <= 0) { V.exT = 0.2; this.basis(V); this.fx.puff(V.x + V.r[0] * e[0] + V.u[0] * e[1] + V.f[0] * e[2], V.y + V.r[1] * e[0] + V.u[1] * e[1] + V.f[1] * e[2], V.z + V.r[2] * e[0] + V.u[2] * e[1] + V.f[2] * e[2], 3, 0.3); }
          }
        }
        // A damaged engine smokes: thin and grey at first, thick and black when it is badly hurt.
        if (V.hp < d.hp * 0.55 && !d.armour && Math.abs(V.x - p.x) < 400 && Math.abs(V.z - p.z) < 400 && (V.smokeT -= dt) <= 0) { const bad = V.hp < d.hp * 0.35, ez = d.boat ? -d.len * 0.4 : d.two ? 0 : d.len * 0.3; V.smokeT = V.hp <= 0 ? 0.5 : bad ? 0.25 : 0.45; this.fx.puff(V.x + Math.sin(V.yaw) * ez, V.y + d.hgt, V.z - Math.cos(V.yaw) * ez, bad ? 3 : 0, bad ? 1.3 : 0.9); }
        // A wheel changed: the lost one is back on. (Dents, glass and the rest go only when it is mended: mendParts.)
        if (!(V.nflat > 0)) V.lostW = -1;
        // a wheel torn off: sparks off the hub as it drags along
        if (V.lostW >= 0 && Math.abs(V.v) > 3 && !V.air && (V.sparkT = (V.sparkT || 0) - dt) <= 0) { V.sparkT = 0.06; const q = (d.model.wheels || [])[V.lostW]; if (q) { this.basis(V); this.fx.puff(V.x + V.r[0] * q[0] + V.f[0] * q[2], V.y + 0.1, V.z + V.r[2] * q[0] + V.f[2] * q[2], 2, 1); } }
      }
      this.sync();
    }
    // Is someone standing at (x, z) touched by the vehicle's own outline?
    over(V, x, z) { const dx = x - V.x, dz = z - V.z, s = Math.sin(V.yaw), c = Math.cos(V.yaw); return Math.abs(dx * s - dz * c) < V.def.len / 2 + 0.35 && Math.abs(dx * c + dz * s) < V.def.wid / 2 + 0.25; }
    // The player is driving V: run down any militia in the way.
    runOver(V, p) {
      if (Math.abs(V.v) < 5) return;
      for (const e of this.mil.list) if (e.alive && !e.riding && this.over(V, e.x, e.z) && Math.abs(e.y - V.y) < 1.5) this.mil.hit(e, 60 + Math.abs(V.v) * 8, false, p);
    }

    // Someone sitting in V at seat st = [sideways, forward]. The driver has their hands on the wheel or the bars.
    // own = it is you, seen through your own eyes: no head, chest cut low, and set so your eyes are where the head would be.
    sit(mb, V, st, kit, driver, gun, lo, own) {
      const d = V.def, r = V.r, u = V.u, f = V.f, y = own ? d.eye - 0.92 : d.seatY, z = st[1] - (own ? 0.1 : 0), P = this.pose || (this.pose = {});
      // (the pose is shared with the gun-truck gunner, who leaves it aiming: an aim twists the chest and swings the arms off the bars)
      P.aim = 0; P.alert = 0; P.aimPitch = 0;
      P.fp = own ? 2 : 0; P.sit = driver ? 1 : 2; P.hands = driver ? d.hands : null; P.feet = d.feet || null;
      // Sitting low keeps your shoulders out of your own eyes; hands and feet stay where the bars and footrests are.
      P.handTurn = driver && d.model.bars ? V.steer * 0.5 : 0; P.wheelTurn = driver && !d.model.bars && !d.boat ? V.steer * 1.1 : 0;      // round the wheel as it turns
      if (own) { const dy = d.seatY - y, h = d.hands || [0.15, 0.2, 0.4], ft = d.feet || [0.14, -0.4, 0.46]; P.hands = [h[0], h[1] + dy, h[2] + 0.1]; P.feet = [ft[0], ft[1] + dy, ft[2] + 0.1]; } P.gun = gun; P.noHead = false; P.t = this.time; const j0 = mb.n;
      // the body sways against the turn and jolts over bumps (more in the back than at the wheel; your own stays put)
      let B = [r, u, f];
      if (!own && !d.two && !d.boat) { const a = clamp(-(V.steer || 0) * V.v / d.vmax * (driver ? 0.18 : 0.36) + (V.svy || 0) * (driver ? 0.3 : 0.7) * Math.sin(this.time * 9 + st[0] * 5), -0.32, 0.32), c = Math.cos(a), s = Math.sin(a); B = [[r[0] * c + u[0] * s, r[1] * c + u[1] * s, r[2] * c + u[2] * s], [u[0] * c - r[0] * s, u[1] * c - r[1] * s, u[2] * c - r[2] * s], f]; }
      G.Figure.write(mb, kit, V.x + r[0] * st[0] + u[0] * y + f[0] * z, V.y + r[1] * st[0] + u[1] * y + f[1] * z, V.z + r[2] * st[0] + u[2] * y + f[2] * z, 0, P, lo, B);
      if (this.therm && !own) G.warm(mb, j0, 1);
    }
    // Which wheels are flat. The host knows; a guest is only told how many and which way the car pulls, so it guesses.
    flatsOf(V, W) {
      const n = V.nflat | 0; if (!n) return null; const fl = V.flats;
      if (fl && fl.filter(Boolean).length === n) return fl;
      const s = Math.sign(V.pull || 0), out = []; let left = n;
      if (V.lostW >= 0) { out[V.lostW] = 1; left--; }
      for (let i = 0; i < W.length && left > 0; i++) if (!out[i] && (!s || Math.sign(W[i][0]) === s)) { out[i] = 1; left--; }
      for (let i = 0; i < W.length && left > 0; i++) if (!out[i]) { out[i] = 1; left--; }
      return out;
    }
    rope(mb, H, hy, E, ey, Lr) {
      const P = this._rope || (this._rope = (() => { const q = new G.Parts(); q.seg(0, 0, 0, 0, 0, 1, 0.028, 0.028, [74, 62, 40]); return q; })());
      const dx = H[0] - E[0], dz = H[1] - E[1], d = Math.hypot(dx, dz) || 1, sag = Math.max(0.05, Math.sqrt(Math.max(0, Lr * Lr - d * d)) * 0.45), n = 6;
      const r = [-dz / d, 0, dx / d], u = [0, 1, 0];
      let px = E[0], py = ey, pz = E[1];
      for (let i = 1; i <= n; i++) {
        const t = i / n, x = E[0] + dx * t, z = E[1] + dz * t, y = ey + (hy - ey) * t - sag * 4 * t * (1 - t);
        P.emit(mb, px, py, pz, r, u, [x - px, y - py, z - pz]); px = x; py = y; pz = z;
      }
    }
    write(cam, range) {
      const mb = this.mb; mb.n = 0;
      for (const V of this.list) {
        const dist = Math.hypot(V.x - cam.x, V.z - cam.z); if (dist > range) continue;
        this.basis(V); const i0 = mb.n;
        const d = V.def, far = dist > 120, m = far ? d.lo : d.model, r = V.r, u = V.u, f = V.f, sp = far ? 0 : V.sy; if (!far && this.muddy) this.muddy(V);
        // the body rides up and down on its springs; the wheels stay on the ground
        const bx = V.x + u[0] * sp, by = V.y + u[1] * sp, bz = V.z + u[2] * sp;
        const dead = V.hp <= 0;
        (dead ? m.burnt : m.worn ? m.worn[V.wear || 0] : m.body).emit(mb, bx, by, bz, r, u, f);
        if (m.glass && !dead && V.driver !== 'player' && !V.glassOff) m.glass.emit(mb, bx, by, bz, r, u, f);
        // (far off it is drawn plainer, but its gun and whoever is aboard are always drawn: you can see who is shooting at you)
        if (d.model.turret && !V.hideTur) {
          // the gun swings on its ring; the gunner stands behind it
          const tp = d.model.tp, c = Math.cos(V.tur || V.yaw), s = Math.sin(V.tur || V.yaw), ox = bx + r[0] * tp[0] + u[0] * tp[1] + f[0] * tp[2], oy = by + r[1] * tp[0] + u[1] * tp[1] + f[1] * tp[2], oz = bz + r[2] * tp[0] + u[2] * tp[1] + f[2] * tp[2];
          (m.turret || d.model.turret).emit(mb, ox, oy, oz, [c, 0, s], [0, 1, 0], [s, 0, -c]);
          if (!d.closed && V.crew[0] && V.crew[0].alive && V.crew[0].kit && d.model.seats && !d.armour) this.sit(mb, V, d.model.seats[0], V.crew[0].kit, true, null, dist > 45);
          const gn = V.crew[1]; if (gn && gn.alive && gn.kit && !d.closed) { const P = this.pose || (this.pose = {}); P.sit = 0; P.fp = 0; P.hands = null; P.feet = null; P.handTurn = 0; P.gun = null; P.aim = 0.8; P.aimPitch = 0; P.alert = 1; P.walk = 0; P.run = 0; P.crouch = 0; P.dead = 0; P.lie = 0; P.t = this.time; const j0 = mb.n; G.Figure.write(mb, gn.kit, ox - s * 0.35, V.y + 1.0, oz + c * 0.35, V.tur || V.yaw, P, dist > 45); if (this.therm) G.warm(mb, j0, 1); }
        }
        else if (V.crew.length) { const lo = dist > 45, seats = d.model.seats || [d.seat]; V.crew.forEach((e, i) => { if (i < seats.length && e.kit && !e.sea) this.sit(mb, V, seats[i], e.kit, i === 0, e.gun, lo); }); }
        const a = V.steer * 0.5, ca = Math.cos(a), sa = Math.sin(a);
        const fr = [r[0] * ca - f[0] * sa, r[1] * ca - f[1] * sa, r[2] * ca - f[2] * sa], ff = [f[0] * ca + r[0] * sa, f[1] * ca + r[1] * sa, f[2] * ca + r[2] * sa];
        if (!far) {
          if (m.dmg && (V.hp < d.hp * 0.6 || V.dented)) m.dmg.emit(mb, bx, by, bz, r, u, f);
          const pz = m.pivot || 0;
          // bars, forks or the outboard motor swing about a vertical axis at the pivot (the motor swings the other way)
          let sr = fr, sf = ff;
          if (m.steer) {
            if (m.boat) { sr = [r[0] * ca + f[0] * sa, r[1] * ca + f[1] * sa, r[2] * ca + f[2] * sa]; sf = [f[0] * ca - r[0] * sa, f[1] * ca - r[1] * sa, f[2] * ca - r[2] * sa]; }
            m.steer.emit(mb, bx + (f[0] - sf[0]) * pz, by + (f[1] - sf[1]) * pz, bz + (f[2] - sf[2]) * pz, sr, u, sf);
          }
          // the steering wheel turns in its own plane
          if (m.sw) { const q = m.swp, t = V.steer * 1.7, c2 = Math.cos(t), s2 = Math.sin(t); m.sw.emit(mb, bx + r[0] * q[0] + u[0] * q[1] + f[0] * q[2], by + r[1] * q[0] + u[1] * q[1] + f[1] * q[2], bz + r[2] * q[0] + u[2] * q[1] + f[2] * q[2], [r[0] * c2 - u[0] * s2, r[1] * c2 - u[1] * s2, r[2] * c2 - u[2] * s2], [u[0] * c2 + r[0] * s2, u[1] * c2 + r[1] * s2, u[2] * c2 + r[2] * s2], f); }
          // the speedometer needle sweeps from lower left to lower right
          if (m.needle) {
            const q = m.np, R0 = m.nsteer ? sr : r, F0 = m.nsteer ? sf : f, t = -2.1 + 4.2 * Math.min(1, Math.abs(V.v) / d.vmax), c2 = Math.cos(t), s2 = Math.sin(t);
            const ox = bx + (m.nsteer ? (f[0] - F0[0]) * pz : 0), oy = by + (m.nsteer ? (f[1] - F0[1]) * pz : 0), oz = bz + (m.nsteer ? (f[2] - F0[2]) * pz : 0);
            m.needle.emit(mb, ox + R0[0] * q[0] + u[0] * q[1] + F0[0] * q[2], oy + R0[1] * q[0] + u[1] * q[1] + F0[1] * q[2], oz + R0[2] * q[0] + u[2] * q[1] + F0[2] * q[2], [R0[0] * c2 - u[0] * s2, R0[1] * c2 - u[1] * s2, R0[2] * c2 - u[2] * s2], [u[0] * c2 + R0[0] * s2, u[1] * c2 + R0[1] * s2, u[2] * c2 + R0[2] * s2], F0);
          }
        }
        // wheels: the steered ones turn with the steering (swinging round the pivot on a bike), and all of them roll
        const cs = far ? 1 : Math.cos(V.spin), ss = far ? 0 : Math.sin(V.spin), pz = (!far && m.pivot && m.bars && m.wheels.length === 2) ? m.pivot : null;
        const fl = this.flatsOf(V, m.wheels);
        for (let wi = 0; wi < m.wheels.length; wi++) {
          const q = m.wheels[wi]; if (wi === V.lostW) continue;                 // torn off in a crash
          const X = q[3] ? fr : r, Fw = q[3] ? ff : f; let wx, wy, wz;
          if (q[3] && pz !== null) { wx = V.x + fr[0] * q[0] + u[0] * q[1] + f[0] * pz + ff[0] * (q[2] - pz); wy = V.y + fr[1] * q[0] + u[1] * q[1] + f[1] * pz + ff[1] * (q[2] - pz); wz = V.z + fr[2] * q[0] + u[2] * q[1] + f[2] * pz + ff[2] * (q[2] - pz); }
          else { wx = V.x + r[0] * q[0] + u[0] * q[1] + f[0] * q[2]; wy = V.y + r[1] * q[0] + u[1] * q[1] + f[1] * q[2]; wz = V.z + r[2] * q[0] + u[2] * q[1] + f[2] * q[2]; }
          let U = [u[0] * cs + Fw[0] * ss, u[1] * cs + Fw[1] * ss, u[2] * cs + Fw[2] * ss], W2 = [Fw[0] * cs - u[0] * ss, Fw[1] * cs - u[1] * ss, Fw[2] * cs - u[2] * ss];
          // a flat tire: squashed down where it meets the ground
          if (fl && fl[wi] && !far) { const k = 0.28, a1 = U[0] * u[0] + U[1] * u[1] + U[2] * u[2], a2 = W2[0] * u[0] + W2[1] * u[1] + W2[2] * u[2]; U = [U[0] - u[0] * a1 * k, U[1] - u[1] * a1 * k, U[2] - u[2] * a1 * k]; W2 = [W2[0] - u[0] * a2 * k, W2[1] - u[1] * a2 * k, W2[2] - u[2] * a2 * k]; wx -= u[0] * q[1] * k; wy -= u[1] * q[1] * k; wz -= u[2] * q[1] * k; }
          m.wheel.emit(mb, wx, wy, wz, X, U, W2);
        }
        // a tow rope from the back of the truck to this one: hanging slack, or pulled straight
        if (V.towBy >= 0 && F_phys() && !far) { const T = this.list[V.towBy]; if (T) this.rope(mb, F_phys().hitch(T), T.y + 0.55, F_phys().towEnd(V, V.towEnd || 1), V.y + 0.45, V.towL || 5); }
        // seen through a thermal sight: the engine, and a little warmth in the rest of it (all of it once it has burned)
        if (this.therm) {
          const h = V.heat || 0, ez = d.boat ? -d.len * 0.42 : d.two ? 0 : d.len * (d.id === 'quad' || d.id === 'buggy' ? -0.15 : 0.34), ey = d.two ? 0.5 : Math.min(1.1, d.hgt * 0.55);
          if (V.burnt) G.warm(mb, i0, Math.min(1, h), V.x, V.y + 1, V.z, d.len * 3, 0); else G.warm(mb, i0, h, V.x + f[0] * ez + u[0] * ey, V.y + f[1] * ez + u[1] * ey, V.z + f[2] * ez + u[2] * ey, d.two ? 0.6 : Math.max(1.2, d.len * 0.38), h * 0.08);
        }
      }
      return mb;
    }
    // Vehicle lights. The militia drive with headlights on after dark; your own vehicle's lights are switched with L.
    // Headlights: a bright lens, a faint beam in the air, and pools of light on the road ahead. Tail lights glow red,
    // brighter under braking; a white light at the back when reversing.
    lights(L, driven, add) {
      const night = L.night >= 0.3;
      for (const V of this.list) {
        const m = V.def.model; if (!m.lf || V.hp <= 0) continue;
        const live = V.driver === 'ai' || V === driven, head = V === driven ? !!V.lightsOn : V.driver === 'ai' && night && !V.block;
        const braking = live && V.braking && Math.abs(V.v) > 0.3, rev = live && V.v < -0.4;
        if (!head && !braking && !rev) continue;
        this.basis(V); const r = V.r, u = V.u, f = V.f, at = (q, o) => { o[0] = V.x + r[0] * q[0] + u[0] * q[1] + f[0] * q[2]; o[1] = V.y + r[1] * q[0] + u[1] * q[1] + f[1] * q[2]; o[2] = V.z + r[2] * q[0] + u[2] * q[1] + f[2] * q[2]; return o; }, o = this._lt || (this._lt = [0, 0, 0]);
        const out = V.lampOut | 0, nf = m.lf.length;
        for (let li = 0; li < m.lr.length; li++) { const q = m.lr[li]; if (out & (1 << (2 + li))) continue; at(q, o); L.glow.v(o[0], o[1], o[2], 255, 40, 30, braking ? 110 : head ? 38 : 0); if (rev) L.glow.v(o[0] + r[0] * (q[0] > 0 ? -0.15 : 0.15), o[1], o[2] + r[2] * (q[0] > 0 ? -0.15 : 0.15), 255, 250, 240, 60); }
        if (!head) continue;
        const day = night ? 1 : 0.35;
        for (let li = 0; li < nf; li++) {
          const q = m.lf[li]; if (out & (1 << li)) continue; at(q, o); L.glow.v(o[0], o[1], o[2], 255, 244, 210, 40 * day);                                                  // the lamp itself: small, but seen from afar
          if (night) G.cone(L.beams, o[0], o[1], o[2], f[0], f[1] - 0.06, f[2], 24, 5, 255, 238, 196, 55);                 // the beam in the air
        }
        if (!night || (nf && (out & 3) === (nf > 1 ? 3 : 1))) continue;
        // pools of light on the ground: near and far for your own vehicle, one for anyone else's
        const fx = f[0], fz = f[2], put = (d, rad, k) => { const x = V.x + fx * d, z = V.z + fz * d, y = this.w.floorAt(x, z, V.y + 2) + 1.2; if (add) add(x, y, z, rad, 1.25 * k, 1.17 * k, 0.95 * k); else if (L.n < 8) { const i = L.n++; L.lp[i * 4] = x; L.lp[i * 4 + 1] = y; L.lp[i * 4 + 2] = z; L.lp[i * 4 + 3] = rad; L.lc[i * 3] = 1.25 * k; L.lc[i * 3 + 1] = 1.17 * k; L.lc[i * 3 + 2] = 0.95 * k; } };
        // fog swallows the far beam (0.12): only the near pool is left in thick fog
        const fogK = this.mil && this.mil.weather ? Math.min(1, this.mil.weather.fog || 0) : 0;
        if (V === driven) { put(7, 11, 1.1 - 0.3 * fogK); if (fogK < 0.6) put(19 - 8 * fogK, 20 - 8 * fogK, 1.0 - fogK); } else if (L.n < 8) put(12 - 4 * fogK, 17 - 6 * fogK, 1 - 0.5 * fogK);
      }
    }
  };
})(window.G);
