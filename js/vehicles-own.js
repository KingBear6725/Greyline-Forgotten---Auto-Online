'use strict';
// Greyline, Forgotten - (0.24) the vehicles you can own: the models of the four new ones, and any of the five as its
// owner has it (paint, stripes, wheels, roof lights, a mounted gun). Loaded right after vehicles.js, before anything that
// goes over the list of vehicles. What the upgrades do, and the garage, is in f-garage.js.
(function (G) {
  const { HI, LO, tyre, wheel, dial, needle, steeringWheel, NV, NV2, FL, OPEN } = G._veh;
  const BK = [26, 28, 28], GR = [98, 102, 106], LG = [150, 156, 160], CHR = [188, 192, 196], LENS = [236, 226, 190], TAIL = [176, 40, 34], WHT = [214, 212, 204], AMB = [232, 132, 40];
  const GLS = [52, 66, 76], DSH = [44, 44, 46], DSH2 = [58, 56, 54], PLATE = [210, 200, 160], MUD = [96, 86, 66], WD = [120, 88, 56], CANV = [122, 116, 90];

  // The paints: name and color. The first is whatever the vehicle was found in; the others are won on raids (f-raid.js).
  G.PAINTS = [['As found', null], ['Primer Grey', [122, 124, 122]], ['Signal Red', [158, 36, 32]], ['Forest Green', [46, 78, 50]], ['Dry Sand', [176, 152, 108]], ['Night Black', [36, 37, 40]],
    ['Bone White', [212, 206, 190]], ['Harbor Blue', [50, 92, 136]], ['Rust Orange', [186, 92, 36]], ['Mustard', [190, 152, 48]], ['Dark Plum', [82, 44, 74]], ['Sea Teal', [40, 116, 112]]];
  // The body colors each model is built in: the builders read these arrays, so painting is filling them and building again.
  const stock = { wagon: [NV, NV2, FL], muscle: [[134, 40, 34], [96, 28, 24]], mudder: [[186, 146, 52], [136, 106, 38]], camper: [[168, 162, 144], [96, 106, 84]], duck: [[86, 98, 70], [62, 72, 50]] };
  const M1 = stock.muscle[0], M2 = stock.muscle[1], T1 = stock.mudder[0], T2 = stock.mudder[1], C1 = stock.camper[0], C2 = stock.camper[1], D1 = stock.duck[0], D2 = stock.duck[1];
  const was = {}; for (const id in stock) was[id] = stock[id].map(c => c.slice());
  const DARKER = { wagon: [1, 0.75, 0.88], muscle: [1, 0.72], mudder: [1, 0.72], camper: [1, 0.58], duck: [1, 0.72] };
  function paint(id, p) { const c = G.PAINTS[p] && G.PAINTS[p][1]; stock[id].forEach((a, i) => { for (let k = 0; k < 3; k++) a[k] = c ? c[k] * DARKER[id][i] : was[id][i][k]; }); }

  // The inside of a cab: seats, a dash with a speedometer, a gear lever. y = where you sit, z = how far forward the driver is.
  function cab(P, w, y, z, x, seats, cloth) {
    for (const [sx, sz] of seats) { P.box(sx, y - 0.02, sz + 0.04, 0.23, 0.06, 0.25, cloth); P.box(sx, y + 0.27, sz - 0.24, 0.23, 0.27, 0.05, cloth); P.box(sx, y + 0.58, sz - 0.26, 0.11, 0.06, 0.04, cloth); }
    P.box(0, y + 0.24, z + 0.86, w, 0.05, 0.14, DSH); P.box(0, y + 0.07, z + 0.8, w, 0.13, 0.06, DSH2); P.box(x, y + 0.325, z + 0.76, 0.22, 0.02, 0.08, DSH);
    P.box(x, y + 0.21, z + 0.726, 0.2, 0.08, 0.006, BK); dial(P, x, y + 0.21, z + 0.718, 0.05);
    P.box(-x * 0.75, y + 0.11, z + 0.74, 0.14, 0.05, 0.01, BK); P.box(-x * 0.75, y + 0.11, z + 0.735, 0.1, 0.02, 0.004, [120, 170, 110], 120);
    P.seg(0, y - 0.05, z + 0.5, 0, y + 0.16, z + 0.44, 0.01, 0.01, BK); P.box(0, y + 0.17, z + 0.44, 0.022, 0.022, 0.022, BK);
    return { sw: steeringWheel(0.18), swp: [x, y + 0.21, z + 0.52], needle: needle(0.05), np: [x, y + 0.21, z + 0.712] };
  }
  const four = (x, y, zf, zr) => [[-x, y, zf, 1], [x, y, zf, 1], [-x, y, zr, 0], [x, y, zr, 0]];

  // ---- the old muscle car: a long bonnet with a scoop, a low roof running straight down to a short tail, round lamps in
  // a black grille, chrome bumpers and a pair of fat exhausts.
  const MS = [[-0.4, -0.2], [0.4, -0.2], [-0.34, -1.0], [0.34, -1.0]];
  HI.muscle = function () {
    const P = new G.Parts(), D = new G.Parts(), Gl = new G.Parts(), SEAT = [40, 38, 38];
    P.box(0, 0.42, 0, 0.88, 0.14, 2.36, M1); P.box(0, 0.28, 0, 0.7, 0.05, 2.1, BK);
    P.seg(0, 0.74, 2.34, 0, 0.8, 0.72, 0.62, 0.05, M1); P.seg(0, 0.83, 1.75, 0, 0.88, 0.95, 0.26, 0.045, M1); P.box(0, 0.83, 1.77, 0.23, 0.028, 0.01, BK);
    P.box(0, 0.8, -2.1, 0.86, 0.045, 0.3, M1); P.box(0, 0.86, -2.36, 0.84, 0.035, 0.07, M1);
    P.box(0, 1.245, -0.5, 0.66, 0.022, 0.52, M1); P.box(0, 1.218, -0.5, 0.63, 0.006, 0.5, [120, 114, 104]);
    P.seg(0, 1.235, -1.0, 0, 1.13, -1.28, 0.665, 0.02, M1);
    for (const s of [-1, 1]) {
      // the flanks: a sill, a waist line pinched in the middle and swelling over the back wheels
      P.seg(s * 0.9, 0.66, 2.34, s * 0.92, 0.68, 0.6, 0.035, 0.15, M1); P.seg(s * 0.92, 0.66, 0.6, s * 0.9, 0.66, -0.7, 0.03, 0.17, M1); P.seg(s * 0.92, 0.7, -0.7, s * 0.93, 0.68, -2.38, 0.045, 0.19, M1);
      P.box(s * 0.75, 0.79, 1.5, 0.17, 0.035, 0.85, M1); P.seg(s * 0.84, 0.9, -0.95, s * 0.84, 0.84, -2.2, 0.09, 0.05, M1);
      for (const z of [1.42, -1.42]) { P.seg(s * 0.93, 0.5, z - 0.46, s * 0.93, 0.76, z - 0.24, 0.025, 0.03, M2); P.box(s * 0.93, 0.77, z, 0.025, 0.03, 0.25, M2); P.seg(s * 0.93, 0.76, z + 0.24, s * 0.93, 0.5, z + 0.46, 0.025, 0.03, M2); }
      P.box(s * 0.925, 0.34, 0, 0.015, 0.045, 0.86, CHR); P.box(s * 0.955, 0.78, -0.42, 0.006, 0.014, 0.07, CHR);
      for (const z of [0.66, -0.66]) P.box(s * 0.953, 0.62, z, 0.003, 0.17, 0.005, M2);
      // pillars, the sweep of the back, mirrors
      P.seg(s * 0.76, 0.84, 0.68, s * 0.655, 1.235, 0.03, 0.025, 0.03, M1); P.seg(s * 0.66, 1.23, -0.95, s * 0.76, 0.86, -2.0, 0.05, 0.035, M1); P.seg(s * 0.72, 1.04, -1.05, s * 0.79, 0.88, -1.7, 0.03, 0.14, M1);
      P.seg(s * 0.8, 0.86, 0.5, s * 0.96, 0.92, 0.46, 0.012, 0.012, CHR); P.box(s * 0.98, 0.94, 0.45, 0.05, 0.035, 0.03, CHR); P.box(s * 0.98, 0.94, 0.418, 0.04, 0.027, 0.003, [140, 156, 164], 40);
      // round lamps in the grille; three upright bars each side at the back
      for (const q of [0.56, 0.78]) { P.box(s * q, 0.62, 2.392, 0.088, 0.06, 0.008, CHR); P.box(s * q, 0.62, 2.392, 0.06, 0.088, 0.008, CHR); P.box(s * q, 0.62, 2.402, 0.07, 0.045, 0.004, LENS, 80); P.box(s * q, 0.62, 2.402, 0.045, 0.07, 0.004, LENS, 80); }
      for (let i = 0; i < 3; i++) P.box(s * (0.42 + i * 0.15), 0.66, -2.408, 0.05, 0.075, 0.006, TAIL, 90);
      P.seg(s * 0.5, 0.3, -1.9, s * 0.5, 0.29, -2.5, 0.045, 0.04, LG); P.box(s * 0.5, 0.29, -2.502, 0.032, 0.028, 0.003, BK);
      P.box(s * 0.78, 0.8, -0.35, 0.012, 0.05, 0.6, SEAT);
    }
    P.box(0, 0.62, 2.38, 0.88, 0.11, 0.008, BK); for (let i = 0; i < 9; i++) P.box(-0.36 + i * 0.09, 0.62, 2.39, 0.006, 0.09, 0.005, GR);
    P.box(0, 0.43, 2.42, 0.9, 0.05, 0.05, CHR); P.box(0, 0.66, -2.4, 0.88, 0.1, 0.006, BK); P.box(0, 0.44, -2.44, 0.9, 0.05, 0.05, CHR); P.box(0, 0.56, -2.412, 0.13, 0.045, 0.005, PLATE);
    const c = cab(P, 0.76, 0.56, -0.2, -0.4, MS, SEAT);
    Gl.seg(0, 0.86, 0.68, 0, 1.225, 0.05, 0.68, 0.005, GLS); Gl.seg(0, 1.12, -1.3, 0, 0.88, -1.95, 0.68, 0.005, GLS);
    for (const s of [-1, 1]) Gl.seg(s * 0.75, 1.03, 0.2, s * 0.75, 1.03, -0.95, 0.004, 0.16, GLS);
    for (const q of [[0.955, 0.7, 1.0], [-0.955, 0.6, -0.3], [0.96, 0.7, -1.8], [0.3, 0.86, 1.8]]) D.box(q[0], q[1], q[2], 0.006, 0.05, 0.05, BK);
    return Object.assign(c, { body: P, glass: Gl, dmg: D, wheel: tyre(0.35, 0.15, false, [70, 72, 74]), wheels: four(0.8, 0.35, 1.42, -1.42), seats: MS, lf: [[-0.67, 0.62, 2.41], [0.67, 0.62, 2.41]], lr: [[-0.57, 0.66, -2.42], [0.57, 0.66, -2.42]], ex: [0.5, 0.29, -2.55] });
  };
  LO.muscle = function () { const P = new G.Parts(); P.box(0, 0.56, 0, 0.92, 0.25, 2.38, M1); P.seg(0, 0.86, 0.6, 0, 1.2, 0, 0.7, 0.05, GLS); P.box(0, 1.1, -0.5, 0.7, 0.15, 0.52, M1); P.seg(0, 1.18, -1.0, 0, 0.84, -2.0, 0.7, 0.08, M1); return { body: P, wheel: wheel(0.35, 0.15), wheels: four(0.8, 0.35, 1.42, -1.42), seats: MS }; };

  // ---- the mud truck: a short cab and bed set high over big knobbly tires, springs showing, a tube bumper with a winch, a
  // snorkel up the screen pillar and two stacks behind the cab.
  const TS = [[-0.42, 0.05], [0.42, 0.05], [-0.42, -1.45], [0.42, -1.45]];
  HI.mudder = function () {
    const P = new G.Parts(), D = new G.Parts(), Gl = new G.Parts(), SEAT = [62, 56, 48], SP = [196, 60, 40];
    for (const s of [-1, 1]) P.box(s * 0.42, 0.92, -0.05, 0.05, 0.08, 2.3, BK);
    for (const z of [1.6, -1.6]) { P.seg(-0.85, 0.58, z, 0.85, 0.58, z, 0.06, 0.06, BK); P.box(0.12, 0.58, z, 0.14, 0.15, 0.13, GR); for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) P.box(s * 0.6, 0.68 + i * 0.075, z, 0.075, 0.016, 0.075, SP); P.seg(s * 0.62, 0.6, z - 0.14, s * 0.5, 1.1, z - 0.2, 0.025, 0.025, WHT); } }
    P.box(0, 1.17, 0.35, 0.9, 0.15, 2.0, T1); P.box(0, 1.2, -1.6, 0.9, 0.12, 0.92, T1);
    P.box(0, 1.5, 1.72, 0.72, 0.2, 0.66, T1); P.seg(0, 1.68, 2.36, 0, 1.73, 1.04, 0.86, 0.035, T1); P.box(0, 1.77, 1.7, 0.22, 0.03, 0.34, T2);
    P.box(0, 2.3, 0.02, 0.84, 0.03, 0.62, T1); P.box(0, 2.262, 0.02, 0.8, 0.008, 0.58, [150, 144, 132]); P.box(0, 1.6, -0.62, 0.86, 0.22, 0.03, T1);
    // the bed: a wooden floor, ribbed sides, the tailgate
    P.box(0, 1.35, -1.58, 0.86, 0.03, 0.92, WD); for (const x of [-0.5, 0, 0.5]) P.box(x, 1.384, -1.58, 0.012, 0.004, 0.92, [90, 66, 42]);
    P.box(0, 1.56, -2.5, 0.86, 0.2, 0.03, T1); P.box(0, 1.56, -2.534, 0.5, 0.09, 0.004, T2);
    for (const s of [-1, 1]) {
      P.box(s * 0.89, 1.56, -1.58, 0.03, 0.2, 0.94, T1); P.box(s * 0.9, 1.77, -1.58, 0.045, 0.02, 0.96, BK);
      P.box(s * 0.89, 1.52, 0.2, 0.014, 0.2, 0.84, T1); P.box(s * 0.86, 1.5, 1.7, 0.05, 0.16, 0.66, T1);
      P.seg(s * 0.86, 1.72, 1.0, s * 0.83, 2.28, 0.6, 0.03, 0.035, T1); P.seg(s * 0.87, 1.7, -0.58, s * 0.84, 2.28, -0.56, 0.05, 0.04, T1);
      for (const z of [0.95, -0.42]) P.box(s * 0.905, 1.5, z, 0.004, 0.2, 0.006, T2); P.box(s * 0.91, 1.62, -0.25, 0.008, 0.016, 0.07, BK);
      // wide black arches over each tire, a step under the door
      for (const z of [1.6, -1.6]) { P.seg(s * 1.02, 1.0, z - 0.78, s * 1.02, 1.32, z - 0.42, 0.15, 0.03, BK); P.box(s * 1.02, 1.335, z, 0.15, 0.03, 0.42, BK); P.seg(s * 1.02, 1.32, z + 0.42, s * 1.02, 1.0, z + 0.78, 0.15, 0.03, BK); }
      P.seg(s * 0.98, 0.84, 0.62, s * 0.98, 0.84, -0.62, 0.05, 0.03, BK); for (const z of [0.5, -0.5]) P.seg(s * 0.6, 0.98, z, s * 0.98, 0.84, z, 0.025, 0.025, BK);
      P.box(s * 0.56, 1.5, 2.392, 0.12, 0.1, 0.01, BK); P.box(s * 0.56, 1.5, 2.404, 0.095, 0.075, 0.006, LENS, 80); P.box(s * 0.78, 1.5, 2.38, 0.06, 0.07, 0.01, AMB, 60);
      P.box(s * 0.77, 1.52, -2.54, 0.06, 0.13, 0.008, TAIL, 90);
      P.seg(s * 0.87, 1.78, 0.86, s * 1.08, 1.86, 0.8, 0.014, 0.014, BK); P.box(s * 1.12, 1.92, 0.78, 0.07, 0.12, 0.035, BK); P.box(s * 1.12, 1.92, 0.742, 0.06, 0.105, 0.004, [140, 156, 164], 40);
      P.seg(s * 0.74, 1.35, -0.75, s * 0.74, 2.55, -0.75, 0.045, 0.045, LG); P.seg(s * 0.74, 2.53, -0.75, s * 0.74, 2.64, -0.84, 0.045, 0.04, LG);
      P.seg(s * 0.3, 1.0, 2.5, s * 0.5, 1.5, 2.62, 0.03, 0.03, BK); P.box(s * 0.35, 1.06, 2.56, 0.05, 0.04, 0.05, SP);
      P.box(s * 1.17, 1.33, 1.6, 0.004, 0.03, 0.3, MUD);
    }
    P.seg(0.94, 1.62, 1.3, 0.94, 1.8, 1.0, 0.04, 0.04, BK); P.seg(0.94, 1.8, 1.0, 0.92, 2.42, 0.6, 0.04, 0.04, BK); P.box(0.92, 2.46, 0.66, 0.06, 0.06, 0.09, BK);
    P.box(0, 1.5, 2.385, 0.42, 0.11, 0.01, BK); for (let i = 0; i < 4; i++) P.box(0, 1.42 + i * 0.052, 2.398, 0.4, 0.008, 0.006, GR);
    // the bumper, its hoop, and the winch between its horns
    P.seg(-0.95, 1.06, 2.5, 0.95, 1.06, 2.5, 0.05, 0.05, BK); P.seg(-0.5, 1.5, 2.62, 0.5, 1.5, 2.62, 0.03, 0.03, BK); P.seg(-0.2, 1.18, 2.52, 0.2, 1.18, 2.52, 0.075, 0.075, GR); for (const s of [-1, 1]) P.box(s * 0.23, 1.18, 2.52, 0.03, 0.1, 0.1, [170, 60, 40]); P.box(0, 1.08, 2.58, 0.03, 0.05, 0.03, YELLOW);
    P.seg(-0.9, 1.05, -2.56, 0.9, 1.05, -2.56, 0.05, 0.05, BK); P.box(0.5, 1.2, -2.54, 0.13, 0.05, 0.005, PLATE);
    const c = cab(P, 0.82, 1.42, 0.05, -0.42, TS.slice(0, 2), SEAT);
    Gl.seg(0, 1.76, 1.0, 0, 2.26, 0.63, 0.8, 0.006, GLS); Gl.box(0, 2.03, -0.6, 0.78, 0.21, 0.005, GLS); for (const s of [-1, 1]) Gl.box(s * 0.86, 1.98, 0.1, 0.004, 0.25, 0.6, GLS);
    for (const q of [[0.91, 1.5, 0.5], [-0.91, 1.6, -0.1], [0.92, 1.55, -1.6], [0.3, 1.74, 1.9]]) D.box(q[0], q[1], q[2], 0.008, 0.05, 0.05, BK);
    return Object.assign(c, { body: P, glass: Gl, dmg: D, wheel: tyre(0.58, 0.22, true, [120, 122, 124]), wheels: four(1.0, 0.58, 1.6, -1.6), seats: TS, lf: [[-0.56, 1.5, 2.42], [0.56, 1.5, 2.42]], lr: [[-0.77, 1.52, -2.55], [0.77, 1.52, -2.55]], ex: [0.74, 2.66, -0.84] });
  };
  const YELLOW = [204, 170, 58];
  LO.mudder = function () { const P = new G.Parts(); P.box(0, 1.3, 0.35, 0.92, 0.28, 2.05, T1); P.box(0, 1.55, 1.7, 0.86, 0.2, 0.7, T1); P.box(0, 1.98, 0.05, 0.85, 0.32, 0.64, T1); P.box(0, 1.98, 0.36, 0.8, 0.22, 0.36, GLS); P.box(0, 1.45, -1.58, 0.9, 0.3, 0.94, T1); P.box(0, 0.92, 0, 0.45, 0.08, 2.4, BK); return { body: P, wheel: wheel(0.58, 0.22), wheels: four(1.0, 0.58, 1.6, -1.6), seats: TS }; };

  // ---- the expedition camper: a flat-fronted truck cab with two rows, and a cabin on the back with windows, a door and a step
  // on the right side, an awning rolled up over it, a ladder, a roof rack and a sun panel.
  const CS = [[-0.48, 2.2], [0.48, 2.2], [-0.48, 1.3], [0.48, 1.3]];
  HI.camper = function () {
    const P = new G.Parts(), D = new G.Parts(), Gl = new G.Parts(), SEAT = [92, 78, 58];
    for (const s of [-1, 1]) P.box(s * 0.42, 0.72, -0.1, 0.06, 0.1, 3.0, BK);
    P.box(0, 1.02, 2.0, 1.04, 0.24, 1.14, C1); P.box(0, 0.76, 2.0, 0.96, 0.06, 1.1, BK);
    P.box(0, 2.42, 1.98, 1.02, 0.03, 1.12, C1); P.box(0, 2.384, 1.98, 0.98, 0.008, 1.08, [150, 144, 132]); P.box(0, 1.5, 3.12, 1.04, 0.24, 0.03, C1); P.box(0, 1.85, 0.86, 1.02, 0.6, 0.03, C1);
    // the cabin
    P.box(0, 1.98, -1.22, 1.12, 0.96, 2.02, C1); P.box(0, 0.98, -1.22, 1.1, 0.06, 2.0, BK); P.seg(0, 2.72, 0.75, 0, 2.6, 1.8, 0.95, 0.18, C1);
    P.box(0, 2.96, -1.22, 1.14, 0.025, 2.04, C2);
    for (const s of [-1, 1]) {
      P.box(s * 1.035, 1.5, 2.0, 0.014, 0.26, 1.12, C1); P.seg(s * 1.02, 1.74, 3.1, s * 1.0, 2.4, 3.0, 0.035, 0.035, C1); P.seg(s * 1.03, 1.74, 1.72, s * 1.01, 2.4, 1.72, 0.035, 0.05, C1); P.seg(s * 1.03, 1.74, 0.92, s * 1.01, 2.4, 0.92, 0.05, 0.05, C1);
      for (const z of [2.98, 1.72, 0.95]) P.box(s * 1.05, 1.4, z, 0.004, 0.32, 0.006, C2); for (const z of [1.9, 1.1]) P.box(s * 1.056, 1.6, z, 0.008, 0.016, 0.06, BK);
      // a band of the second color along both, and the wheel arches
      P.box(s * 1.052, 1.18, 2.0, 0.004, 0.08, 1.12, C2); P.box(s * 1.124, 1.18, -1.22, 0.006, 0.12, 2.02, C2); P.box(s * 1.124, 2.72, -1.22, 0.006, 0.05, 2.02, C2);
      for (const z of [2.05, -1.65]) { P.box(s * 0.98, 1.06, z, 0.16, 0.04, 0.42, BK); P.seg(s * 0.98, 1.04, z - 0.4, s * 0.98, 0.72, z - 0.62, 0.16, 0.03, BK); P.seg(s * 0.98, 1.04, z + 0.4, s * 0.98, 0.72, z + 0.62, 0.16, 0.03, BK); }
      P.box(s * 0.74, 1.14, 3.15, 0.15, 0.1, 0.012, BK); P.box(s * 0.74, 1.14, 3.165, 0.12, 0.075, 0.006, LENS, 80); P.box(s * 0.95, 1.14, 3.15, 0.045, 0.08, 0.014, AMB, 60);
      P.box(s * 0.92, 1.12, -3.25, 0.07, 0.13, 0.01, TAIL, 90);
      P.seg(s * 1.03, 1.8, 3.05, s * 1.2, 1.95, 3.1, 0.014, 0.014, BK); P.box(s * 1.24, 1.98, 3.08, 0.07, 0.17, 0.035, BK); P.box(s * 1.24, 1.98, 3.042, 0.06, 0.15, 0.004, [140, 156, 164], 40);
      P.box(s * 0.9, 3.08, -1.3, 0.02, 0.015, 1.7, BK); for (const z of [0.3, -0.9, -2.1, -2.9]) P.box(s * 0.9, 3.03, z, 0.02, 0.05, 0.02, BK);
    }
    // left side: two windows; right side: one window, the door with a small pane, its step and the awning
    for (const [s, z, w] of [[-1, -0.2, 0.42], [-1, -1.9, 0.5], [1, -2.2, 0.5]]) { P.box(s * 1.126, 2.12, z, 0.008, 0.29, w + 0.05, BK); P.box(s * 1.134, 2.12, z, 0.006, 0.24, w, [112, 122, 108], 30); }
    P.box(1.126, 1.82, -0.55, 0.008, 0.76, 0.36, C2); P.box(1.134, 1.82, -0.55, 0.006, 0.73, 0.33, C1); P.box(1.142, 2.24, -0.55, 0.005, 0.2, 0.2, [196, 170, 110], 60); P.box(1.15, 1.75, -0.28, 0.015, 0.05, 0.015, BK);
    P.box(1.24, 0.74, -0.55, 0.14, 0.02, 0.3, GR); for (const z of [-0.8, -0.3]) P.seg(1.08, 1.0, z, 1.3, 0.74, z, 0.014, 0.014, BK);
    P.seg(1.21, 2.86, 0.3, 1.21, 2.86, -2.9, 0.07, 0.07, [150, 74, 52]); P.box(1.17, 2.62, -0.55, 0.05, 0.03, 0.06, LENS, 70);
    // the back: a ladder, the spare wheel, two cans; the roof: a sun panel, boxes under a sheet
    for (const x of [-0.75, -0.4]) P.seg(x, 1.1, -3.3, x, 3.1, -3.3, 0.016, 0.016, LG); for (let i = 0; i < 6; i++) P.box(-0.575, 1.3 + i * 0.3, -3.3, 0.17, 0.014, 0.014, LG);
    P.box(0.35, 1.75, -3.34, 0.42, 0.3, 0.1, BK); P.box(0.35, 1.75, -3.34, 0.3, 0.42, 0.1, BK); P.box(0.35, 1.75, -3.45, 0.13, 0.13, 0.012, GR); for (const x of [0.12, 0.42]) { P.box(x, 1.2, -3.34, 0.12, 0.2, 0.08, [120, 46, 36]); P.box(x, 1.42, -3.34, 0.03, 0.02, 0.03, BK); }
    P.box(0, 3.06, -0.35, 0.62, 0.02, 0.5, [36, 44, 72]); for (const x of [-0.3, 0, 0.3]) P.box(x, 3.083, -0.35, 0.006, 0.003, 0.5, LG);
    P.box(-0.2, 3.2, -1.7, 0.5, 0.16, 0.42, CANV); P.box(0.5, 3.12, -2.35, 0.25, 0.1, 0.3, WD); P.seg(-0.8, 3.12, -2.7, 0.6, 3.12, -2.7, 0.05, 0.05, [86, 96, 66]);
    P.box(0, 1.42, 3.155, 0.55, 0.05, 0.008, BK); P.box(0, 1.14, 3.15, 0.56, 0.11, 0.008, BK); for (let i = 0; i < 5; i++) P.box(0, 1.06 + i * 0.04, 3.162, 0.54, 0.006, 0.005, GR);
    P.box(0, 0.86, 3.22, 1.06, 0.1, 0.08, C2); P.box(0, 0.9, -3.26, 1.08, 0.06, 0.05, BK); P.box(0, 0.86, 3.305, 0.14, 0.05, 0.004, PLATE);
    const c = cab(P, 1.0, 1.42, 2.2, -0.48, CS, SEAT);
    Gl.seg(0, 1.76, 3.1, 0, 2.38, 3.0, 0.96, 0.006, GLS); for (const s of [-1, 1]) for (const [z, w] of [[2.4, 0.62], [1.33, 0.36]]) Gl.box(s * 1.02, 2.07, z, 0.004, 0.31, w, GLS);
    for (const q of [[1.055, 1.4, 2.4], [-1.055, 1.5, 1.4], [1.13, 1.9, -1.5], [-1.13, 1.6, -1.1]]) D.box(q[0], q[1], q[2], 0.008, 0.05, 0.05, BK);
    return Object.assign(c, { body: P, glass: Gl, dmg: D, wheel: tyre(0.5, 0.17, true, [150, 146, 134]), wheels: four(0.95, 0.5, 2.05, -1.65), seats: CS, lf: [[-0.74, 1.14, 3.18], [0.74, 1.14, 3.18]], lr: [[-0.92, 1.12, -3.27], [0.92, 1.12, -3.27]], ex: [-0.8, 0.6, -3.2] });
  };
  LO.camper = function () { const P = new G.Parts(); P.box(0, 1.25, 2.0, 1.05, 0.5, 1.14, C1); P.box(0, 2.08, 1.98, 1.02, 0.34, 1.1, GLS); P.box(0, 2.42, 1.98, 1.02, 0.04, 1.12, C1); P.box(0, 1.98, -1.22, 1.12, 0.98, 2.03, C1); P.box(0, 1.18, -1.22, 1.13, 0.12, 2.04, C2); P.box(-0.2, 3.15, -1.6, 0.6, 0.12, 0.8, CANV); return { body: P, wheel: wheel(0.5, 0.17), wheels: four(0.95, 0.5, 2.05, -1.65), seats: CS }; };

  // ---- the amphibious truck: a boat's hull on six wheels, open on top behind a folding screen, benches along the well, tires
  // hung over the side, an anchor on the bow, a rudder and a propeller under the stern.
  const DS = [[-0.48, 1.0], [0.48, 1.0], [-0.55, -0.35], [0.55, -0.35], [-0.55, -1.45], [0.55, -1.45]];
  HI.duck = function () {
    const P = new G.Parts(), D = new G.Parts(), Gl = new G.Parts(), SEAT = [70, 72, 60];
    P.box(0, 0.78, -0.55, 0.72, 0.14, 2.75, D1); P.box(0, 0.93, -0.55, 1.08, 0.03, 2.75, D2);
    P.seg(0, 0.86, 2.1, 0, 1.2, 3.35, 0.7, 0.14, D1); P.seg(0, 1.42, 1.95, 0, 1.36, 3.35, 1.0, 0.03, D1); P.box(0, 1.24, 3.36, 0.96, 0.15, 0.05, D1); P.box(0, 1.25, 3.43, 0.98, 0.05, 0.03, BK);
    P.box(0, 1.2, -3.28, 1.08, 0.28, 0.05, D1); P.seg(0, 0.7, -2.6, 0, 1.0, -3.28, 0.72, 0.08, D1); P.box(0, 1.5, -3.0, 1.06, 0.025, 0.28, D1);
    for (const s of [-1, 1]) {
      P.box(s * 1.09, 1.22, -0.6, 0.035, 0.29, 2.72, D1); P.box(s * 1.05, 1.18, 2.7, 0.05, 0.22, 0.7, D1); P.box(s * 1.1, 1.52, -0.6, 0.06, 0.025, 2.74, D2);
      P.box(s * 1.09, 0.98, 1.1, 0.03, 0.08, 0.42, D1);
      // dark wells for the wheels, a rubbing strake, a row of rivets, tires hung for fenders
      for (const z of [2.0, -0.95, -2.05]) { P.box(s * 0.8, 0.86, z, 0.09, 0.3, 0.56, BK); P.seg(s * 1.1, 1.06, z - 0.34, s * 1.1, 1.06, z + 0.34, 0.05, 0.02, BK); }
      P.box(s * 1.135, 1.3, 0.05, 0.015, 0.03, 3.3, BK); for (let i = 0; i < 9; i++) P.box(s * 1.13, 1.42, -2.9 + i * 0.6, 0.006, 0.012, 0.012, D2);
      for (const z of [0.55, -1.5]) { P.box(s * 1.2, 1.2, z, 0.05, 0.12, 0.22, BK); P.box(s * 1.2, 1.2, z, 0.05, 0.22, 0.12, BK); P.seg(s * 1.17, 1.4, z, s * 1.12, 1.54, z, 0.01, 0.01, WD); }
      P.box(s * 0.78, 1.52, 2.95, 0.1, 0.09, 0.1, D2); P.box(s * 0.78, 1.52, 3.052, 0.075, 0.07, 0.006, LENS, 80); P.box(s * 0.98, 1.24, -3.335, 0.06, 0.08, 0.008, TAIL, 90);
      P.box(s * 0.92, 1.14, -1.1, 0.13, 0.03, 1.5, WD); P.box(s * 1.02, 1.36, -1.1, 0.03, 0.12, 1.5, SEAT);
      P.seg(s * 0.98, 1.44, 1.93, s * 0.96, 2.06, 1.72, 0.022, 0.022, D2); P.seg(s * 1.06, 1.55, 1.8, s * 1.24, 1.74, 1.76, 0.012, 0.012, BK); P.box(s * 1.27, 1.8, 1.75, 0.055, 0.09, 0.03, BK);
      for (const z of [-0.2, -1.2, -2.2]) P.seg(s * 1.08, 1.54, z, s * 1.08, 1.75, z, 0.016, 0.016, GR); P.seg(s * 1.08, 1.75, -0.2, s * 1.08, 1.75, -2.2, 0.014, 0.014, GR);
    }
    P.seg(-0.96, 2.06, 1.72, 0.96, 2.06, 1.72, 0.022, 0.022, D2);
    // on the bow: the anchor, a coil of rope, a wave board folded flat; at the stern: the ring, the rudder, the propeller
    P.seg(-0.2, 1.42, 2.6, -0.2, 1.42, 3.2, 0.025, 0.025, GR); P.seg(-0.38, 1.43, 3.05, -0.02, 1.43, 3.05, 0.022, 0.022, GR); P.box(0.35, 1.44, 2.8, 0.16, 0.04, 0.09, WD); P.box(0.35, 1.44, 2.8, 0.09, 0.04, 0.16, WD); P.box(0, 1.465, 2.3, 0.8, 0.02, 0.16, D2);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832, b = (i + 1) / 8 * 6.2832; P.seg(0.5 + Math.cos(a) * 0.22, 1.74 + Math.sin(a) * 0.22, -3.26, 0.5 + Math.cos(b) * 0.22, 1.74 + Math.sin(b) * 0.22, -3.26, 0.05, 0.05, i & 1 ? WHT : [206, 92, 44]); }
    P.box(0, 0.66, -3.05, 0.02, 0.2, 0.12, GR); P.box(0, 0.6, -2.82, 0.16, 0.03, 0.015, YELLOW); P.box(0, 0.6, -2.82, 0.03, 0.16, 0.015, YELLOW); P.seg(-0.9, 1.52, -2.95, -0.9, 3.0, -3.1, 0.008, 0.008, BK); P.box(-0.5, 1.22, -3.337, 0.14, 0.05, 0.004, PLATE);
    const c = cab(P, 1.0, 1.18, 1.0, -0.48, DS.slice(0, 2), SEAT);
    Gl.seg(0, 1.48, 1.92, 0, 2.03, 1.73, 0.92, 0.006, GLS);
    for (const q of [[1.13, 1.2, 1.4], [-1.13, 1.1, 0.2], [1.13, 1.3, -1.0], [-0.4, 1.46, 2.5]]) D.box(q[0], q[1], q[2], 0.008, 0.05, 0.05, BK);
    const W = []; for (const z of [2.0, -0.95, -2.05]) for (const s of [-1, 1]) W.push([s * 0.96, 0.46, z, z > 0 ? 1 : 0]);
    return Object.assign(c, { body: P, glass: Gl, dmg: D, wheel: tyre(0.46, 0.15, true, [96, 104, 78]), wheels: W, seats: DS, lf: [[-0.78, 1.52, 3.06], [0.78, 1.52, 3.06]], lr: [[-0.98, 1.24, -3.35], [0.98, 1.24, -3.35]], ex: [0.9, 1.5, -3.1] });
  };
  LO.duck = function () { const P = new G.Parts(); P.box(0, 1.0, -0.4, 1.08, 0.32, 2.9, D1); P.seg(0, 0.95, 2.3, 0, 1.26, 3.35, 1.0, 0.2, D1); P.box(0, 1.42, -0.6, 1.1, 0.12, 2.72, D1); P.seg(0, 1.48, 1.92, 0, 2.05, 1.73, 0.95, 0.02, GLS); const W = []; for (const z of [2.0, -0.95, -2.05]) for (const s of [-1, 1]) W.push([s * 0.96, 0.46, z, z > 0 ? 1 : 0]); return { body: P, wheel: wheel(0.46, 0.15), wheels: W, seats: DS }; };

  // ---------------------------------------------------------------- what goes on them
  // top: the lines along the middle of the bonnet and the roof (from, to, on the skin); side: the band down the flank [how far
  // out, height, back end, front end]; bar: where the roof lights sit [height, z, half width]; gun: [seat, its place, the floor
  // the gunner stands on, the gun's pivot].
  const FIT = {
    wagon: { top: [[1.005, 2.1, 1.076, 0.98], [1.694, 0.74, 1.694, -1.98]], side: [0.896, 0.86, -1.95, 2.05], bar: [1.8, 0.42, 0.6] },
    muscle: { top: [[0.795, 2.34, 0.855, 0.73], [0.88, 1.76, 0.93, 0.95], [1.27, 0.02, 1.27, -1.02], [0.85, -1.8, 0.85, -2.36]], side: [0.968, 0.56, -2.3, 2.3], bar: [1.32, -0.15, 0.55] },
    mudder: { top: [[1.72, 2.36, 1.77, 1.04], [2.334, 0.62, 2.334, -0.58]], side: [0.925, 1.42, -2.45, 2.3], bar: [2.4, 0.5, 0.72], gun: [2, [0, -1.3], 1.38, [0, 2.2, -0.92]] },
    camper: { top: [[2.455, 3.08, 2.455, 1.85]], side: [1.135, 1.5, -3.2, 0.78], bar: [2.52, 2.95, 0.85] },
    duck: { top: [[1.455, 1.98, 1.395, 3.33]], side: [1.13, 1.12, -3.2, 3.2], bar: [2.13, 1.72, 0.75], gun: [2, [0, -0.75], 0.96, [0, 1.85, -0.35]] }
  };
  G.OWNFIT = FIT;
  const RIM = [null, [38, 38, 40], [204, 208, 212], [206, 170, 84]];
  function dress(id, o, m, lo) {
    const f = FIT[id], P = m.body, c = o.p ? G.PAINTS[o.p][1] : was[id][0], light = (c[0] + c[1] + c[2]) / 3 > 120, col = light ? [34, 34, 36] : [222, 216, 200];
    if (o.s === 1) for (const x of [-0.17, 0.17]) for (const t of f.top) P.seg(x, t[0], t[1], x, t[2], t[3], 0.1, 0.004, col);
    if (o.s === 2) for (const s of [-1, 1]) { P.box(s * f.side[0], f.side[1], (f.side[2] + f.side[3]) / 2, 0.006, 0.045, (f.side[3] - f.side[2]) / 2, col); P.box(s * f.side[0], f.side[1] - 0.075, (f.side[2] + f.side[3]) / 2, 0.006, 0.012, (f.side[3] - f.side[2]) / 2, col); }
    if (o.s === 3) for (const t of f.top) P.seg(0, t[0], t[1], 0, t[2], t[3], 0.5, 0.004, [32, 32, 34]);
    if (o.w) { const q = m.wheels[0][1], w = { wagon: 0.14, muscle: 0.15, mudder: 0.22, camper: 0.17, duck: 0.15 }[id]; m.wheel = tyre(q, w, id !== 'muscle', RIM[o.w]); }
    if (o.l) { const [y, z, w] = f.bar; for (const q of [m.body, lo.body]) q.box(0, y, z, w, 0.02, 0.03, BK); for (const x of [-0.75, -0.25, 0.25, 0.75]) { P.box(x * w, y + 0.07, z, 0.08, 0.06, 0.05, BK); P.box(x * w, y + 0.07, z + 0.054, 0.065, 0.047, 0.005, LENS, 80); } for (const s of [-1, 1]) P.box(s * w * 0.9, y - 0.05, z, 0.02, 0.05, 0.02, BK); }
    if (o.m && f.gun) {
      const [k, at, , tp] = f.gun; m.turret = HI.mgTurret; m.tp = tp; m.seats = m.seats.map((s, i) => (i === k ? at : s)); lo.seats = m.seats;
      P.seg(0, f.gun[2], tp[2], 0, tp[1], tp[2], 0.05, 0.05, BK); P.box(0, f.gun[2] + 0.02, tp[2], 0.2, 0.02, 0.2, GR); P.box(0.34, f.gun[2] + 0.12, tp[2], 0.12, 0.12, 0.18, [66, 70, 50]);
    }
  }
  const burnt = q => q.body.tint([0.22, 0.2, 0.19], [18, 13, 9], false);
  // The model of one of the five with these looks (the last few asked for are kept). finish = what f-vlook.js does to every model.
  const kept = new Map();
  G.ownModel = function (id, o, finish) {
    const key = [id, o.p, o.s, o.w, o.l, o.m].join(':'); let q = kept.get(key); if (q) return q;
    paint(id, o.p); try { q = { model: HI[id](), lo: LO[id]() }; dress(id, o, q.model, q.lo); } finally { paint(id, 0); }
    q.lo.burnt = burnt(q.lo); finish(Object.assign({}, G.VEHICLE_BY_ID[id], q));
    kept.set(key, q); if (kept.size > 16) kept.delete(kept.keys().next().value); return q;
  };

  // ---------------------------------------------------------------- on the list with the rest
  const NEW = [
    { id: 'muscle', name: 'Old muscle car', civ: true, vmax: 34, acc: 9, off: 0.42, wade: 0.4, len: 4.9, wid: 1.9, hgt: 1.28, wb: 2.84, seat: MS[0], seatY: 0.56, hands: [0.18, 0.22, 0.36], eye: 1.1, noise: 210, hp: 300 },
    { id: 'mudder', name: 'Mud truck', civ: true, vmax: 23, acc: 7.5, off: 1, climb: 0.85, wade: 1.35, len: 5.1, wid: 2.2, hgt: 2.35, wb: 3.2, seat: TS[0], seatY: 1.42, hands: [0.18, 0.22, 0.36], eye: 1.98, noise: 200, hp: 440 },
    { id: 'camper', name: 'Expedition camper', civ: true, vmax: 20, acc: 4, off: 0.8, wade: 0.9, len: 6.5, wid: 2.25, hgt: 3.0, wb: 3.7, seat: CS[0], seatY: 1.42, hands: [0.18, 0.22, 0.36], eye: 2.0, noise: 160, hp: 520 },
    { id: 'duck', name: 'Amphibious truck', civ: true, amph: true, vmax: 19, acc: 4.6, off: 0.86, wade: 1.5, sit: 0.75, draft: 0.55, len: 6.7, wid: 2.25, hgt: 1.6, wb: 3.6, seat: DS[0], seatY: 1.18, hands: [0.18, 0.22, 0.36], eye: 1.74, noise: 170, hp: 480 }
  ];
  OPEN.duck = 1;
  for (const d of NEW) { d.model = HI[d.id](); d.lo = LO[d.id](); const b = d.model.body; d.model.worn = [b, b, b]; d.model.burnt = burnt(d.model); d.lo.burnt = burnt(d.lo); G.VEHICLES.push(d); G.VEHICLE_BY_ID[d.id] = d; }
})(window.G);
