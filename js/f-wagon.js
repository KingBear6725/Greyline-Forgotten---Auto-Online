'use strict';
// Greyline, Forgotten - (0.18) the old 4x4 and its garage at Sandvoe.
// The garage is a place of its own (type 'garage4'), put down after every older place (it wraps G.places15), so their
// doors and lamps keep their numbers; the 4x4 is the last vehicle of all (it wraps F.facVehicles after f-roads.js), so
// old saves still fit. There is only one: wrecked, it is back in the garage at the next quiet dawn or dusk (f-roads.js
// brings every lost vehicle home to where it was first left).
// At the wheel: the rev counter and the heat gauge move, and a row of lamps shows lights, high beam, low fuel, a sick
// engine and a flat tire. L goes lights, high beam, off (f-main.js).
(function (G) {
  const F = G.F, BUILD = G.SITE_BUILD, NS = { solid: false }, { clamp } = G;
  const STONE = [172, 166, 152], ROOF = [92, 96, 98], DOOR = [176, 184, 180], CONC = [140, 138, 130], WOOD = [118, 92, 64], TIRE = [32, 32, 32];

  // ---------------------------------------------------------------- where it goes
  // Dry, level ground a little way out of Sandvoe, off the road, its door facing the nearest road.
  const p15 = G.places15;
  G.places15 = function (w, api) {
    if (p15) p15(w, api);
    const sv = w.sites.find(s => s.name === 'sandvoe'); if (!sv) return;
    const V = G.V, CELL = G.CELL, hA = (x, z) => w.heightAt(x, z), wet = (x, z) => w.waterAt(x, z) > hA(x, z) - 0.3;
    const road = (x, z) => w.roadMask[Math.round(z / CELL) * V + Math.round(x / CELL)] > 60;
    const clear = (x, z) => w.sites.every(s => Math.hypot(s.x - x, s.z - z) > (s.type === 'bridge' || s.type === 'falls' ? 30 : (s.r || 12)) + 12);
    const ring = (x, z, R, fn) => { for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832; if (fn(x + Math.cos(a) * R, z + Math.sin(a) * R)) return true; } return false; };
    let best = null, bs = 1e9;
    for (let rr = 30; rr <= 130; rr += 6) for (let k = 0; k < 40; k++) {
      const a = k / 40 * 6.2832, x = sv.x + Math.cos(a) * rr, z = sv.z + Math.sin(a) * rr;
      if (hA(x, z) < 1.5 || wet(x, z) || ring(x, z, 14, wet) || road(x, z) || ring(x, z, 6, road) || !clear(x, z)) continue;
      const sv7 = w.survey(x, z, 7); if (sv7 > 1.4) continue;
      // the nearest road, the way the door will face
      let dr = 0, dx = 0, dz = 0;
      for (let d = 8; d <= 36 && !dr; d += 2) for (let j = 0; j < 24; j++) { const b = j / 24 * 6.2832, px = x + Math.cos(b) * d, pz = z + Math.sin(b) * d; if (road(px, pz)) { dr = d; dx = Math.cos(b); dz = Math.sin(b); break; } }
      if (!dr) continue;
      const sc = dr + sv7 * 6 + rr * 0.04; if (sc < bs) { bs = sc; best = { x, z, rot: Math.atan2(-dx, dz) }; }
    }
    if (best) w.sites.push({ type: 'garage4', name: 'garage4', title: 'Sandvoe Garage', x: best.x, z: best.z, r: 8, rot: best.rot, y: 0, biome: api.biomeAt(best.x, best.z) });
  };

  // ---------------------------------------------------------------- the garage
  // Stone walls, a flat roof, a concrete floor and apron, and a roll-up door on the side toward the road (local +z).
  // Inside: a bench, shelves, old tires, a drum of oil and a lamp.
  BUILD.garage4 = function (B, s) {
    B.box(0, -0.4, 0, 2.3, 0.42, 3.5, CONC); B.box(0, -0.4, 4.7, 1.9, 0.41, 1.2, CONC);
    B.box(0, 0, -3.35, 2.3, 3.0, 0.15, STONE);
    for (const sx of [-1, 1]) { B.box(sx * 2.15, 0, 0, 0.15, 3.0, 3.5, STONE); B.box(sx * 1.9, 0, 3.35, 0.4, 3.0, 0.15, STONE); }
    B.box(0, 2.6, 3.35, 1.5, 0.4, 0.15, STONE); B.box(0, 3.0, 0, 2.55, 0.18, 3.8, ROOF); B.box(0, 2.66, 3.52, 1.0, 0.24, 0.02, [150, 62, 46], NS);
    B.door(0, 0, 3.35, 3.0, 2.6, DOOR, true, 1, false, true);
    // along the back wall a bench with a vice; shelves on the left; tires and a drum on the right
    B.box(-0.9, 0, -2.95, 1.0, 0.9, 0.3, WOOD); B.box(-1.5, 0.9, -2.9, 0.08, 0.1, 0.12, [80, 84, 88], NS); B.box(0.4, 0.9, -2.95, 0.2, 0.12, 0.15, [150, 50, 40], NS);
    for (const y of [1.0, 1.6, 2.2]) B.box(-1.88, y, -0.6, 0.12, 0.04, 1.2, WOOD, NS);
    B.box(-1.86, 1.04, -1.0, 0.08, 0.12, 0.1, [170, 140, 60], NS); B.box(-1.86, 1.64, -0.2, 0.08, 0.1, 0.08, [60, 90, 120], NS); B.box(-1.86, 2.24, -1.2, 0.08, 0.14, 0.16, [140, 128, 100], NS);
    for (let i = 0; i < 3; i++) B.cyl(1.6, i * 0.26, -2.6, 0.36, 0.25, 10, TIRE);
    B.cyl(1.68, 0, 1.6, 0.3, 0.9, 10, [96, 60, 44]);
    B.light(0, 2.35, 0, 'lamp', { rad: 9, quiet: 1, always: 1, room: B.room(0, 0, 2.0, 3.2, -0.4, 3.1, 0, 0, 0) });
    B.box(0, 2.7, 0, 0.1, 0.1, 0.3, [214, 196, 120], { solid: false, e: 255 });
  };

  // ---------------------------------------------------------------- the 4x4, parked inside facing the door
  const fv0 = F.facVehicles;
  F.facVehicles = function (veh) {
    fv0(veh); const w = F.world, s = w.sites.find(s => s.type === 'garage4'); if (!s) return;
    const c = Math.cos(s.rot), n = Math.sin(s.rot), lz = -0.5, x = s.x - lz * n, z = s.z + lz * c;
    const V = veh.add('wagon', x, z, s.rot + Math.PI); V.id = veh.list.length - 1; F.rides.own(V, 70);
    V.y = w.floorAt(x, z, w.heightAt(x, z) + 0.4);
    const P = w.spots && w.spots.places; if (P && !P.some(p => p.name === s.title)) P.push({ name: s.title, kind: 'n', x: s.x, z: s.z, r: 40 });
  };

  // Wrecked, it waits most of a day before f-roads.js brings it home (others come back at the next quiet dawn or dusk):
  // hiding its home spot for that turn is how it is skipped.
  const turn0 = F.fac.turn;
  F.fac.turn = function () {
    const V = F.veh && F.veh.list.find(V => V.def.id === 'wagon'); if (V && V.burnt && V.burntAt === undefined) V.burntAt = F.absH;
    const hold = V && V.burnt && F.absH - V.burntAt < 20, x0 = V && V.x0;
    if (hold) V.x0 = undefined;
    try { turn0.apply(this, arguments); } finally { if (hold) V.x0 = x0; }
    if (V && !V.burnt) V.burntAt = undefined;
  };

  // ---------------------------------------------------------------- the dials and lamps
  const needle = rad => { const P = new G.Parts(); P.box(0, rad * 0.4, -0.009, rad * 0.07, rad * 0.42, 0.001, [236, 80, 44], 200); P.box(0, 0, -0.0095, rad * 0.15, rad * 0.15, 0.0015, [98, 102, 106]); return P; };
  const lamp = (c, e) => { const P = new G.Parts(); P.box(0, 0, 0, 0.007, 0.005, 0.002, c, e); return P; };
  const revN = needle(0.045), tmpN = needle(0.028);
  // lights, high beam, low fuel, engine, flat tire: lit and dark
  const LAMPS = [[80, 220, 90], [70, 130, 255], [240, 170, 40], [230, 60, 40], [240, 170, 40]].map(c => [lamp(c, 150), lamp([40, 40, 38], 0)]);
  const P0 = G.Vehicles.prototype, write0 = P0.write, lights0 = P0.lights;
  P0.write = function (cam, range) {
    const mb = write0.call(this, cam, range);
    for (const V of this.list) {
      if (V.def.id === 'wagon' && V.burnt && V.burntAt === undefined) V.burntAt = F.absH;
      if (V.def.id !== 'wagon' || V.hp <= 0 || V.burnt || Math.hypot(V.x - cam.x, V.z - cam.z) > 25) continue;
      const d = V.def, m = d.model; this.basis(V); const r = V.r, u = V.u, f = V.f, sp = V.sy || 0, bx = V.x + u[0] * sp, by = V.y + u[1] * sp, bz = V.z + u[2] * sp;
      const at = (q, e, t) => { const c = Math.cos(t || 0), s = Math.sin(t || 0); e.emit(mb, bx + r[0] * q[0] + u[0] * q[1] + f[0] * q[2], by + r[1] * q[0] + u[1] * q[1] + f[1] * q[2], bz + r[2] * q[0] + u[2] * q[1] + f[2] * q[2], [r[0] * c - u[0] * s, r[1] * c - u[1] * s, r[2] * c - u[2] * s], [u[0] * c + r[0] * s, u[1] * c + r[1] * s, u[2] * c + r[2] * s], f); };
      const run = V.occ && V.occ[0] >= 0 && (V.fuel || 0) > 0;
      at(m.rnp, revN, -2.1 + 4.2 * clamp(run ? Math.max(0.13, (V.rpm || 0) / 1.1) : 0, 0, 1));
      at(m.tnp, tmpN, -1.4 + 2.8 * clamp((V.heat || 0) / 1.15, 0, 1));
      const on = [!!V.lightsOn, !!(V.lightsOn && V.high), (V.fuel || 0) < 15, (V.eng === undefined ? 1 : V.eng) < 0.45 || V.hp < d.hp * 0.3 || (V.heat || 0) > 1.05, (V.flats || []).some(Boolean)];
      for (let i = 0; i < LAMPS.length; i++) at([m.lamps[0] + i * 0.03, m.lamps[1], m.lamps[2]], LAMPS[i][on[i] && run ? 0 : 1]);
    }
    return mb;
  };
  // high beam: a longer beam and a far pool of light down the road, at night, for whoever is driving it
  P0.lights = function (L, driven, add) {
    lights0.call(this, L, driven, add);
    const V = driven; if (!V || V.def.id !== 'wagon' || !V.lightsOn || !V.high || V.hp <= 0 || L.night < 0.3 || !add) return;
    this.basis(V); const r = V.r, u = V.u, f = V.f, out = V.lampOut | 0;
    V.def.model.lf.forEach((q, i) => { if (out & (1 << i)) return; G.cone(L.beams, V.x + r[0] * q[0] + u[0] * q[1] + f[0] * q[2], V.y + r[1] * q[0] + u[1] * q[1] + f[1] * q[2], V.z + r[2] * q[0] + u[2] * q[1] + f[2] * q[2], f[0], f[1] - 0.02, f[2], 42, 7, 255, 238, 196, 40); });
    if ((out & 3) === 3) return;
    for (const dd of [30, 44]) { const x = V.x + f[0] * dd, z = V.z + f[2] * dd; add(x, this.w.floorAt(x, z, V.y + 3) + 1.4, z, 26, 1.0, 0.95, 0.8); }
  };
})(window.G);
