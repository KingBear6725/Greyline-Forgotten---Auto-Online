'use strict';
// Greyline, Forgotten - (0.24) vehicles of your own.
// Five of them stand about Haldrey, one of each: the old 4x4 (f-wagon.js), a muscle car in a barn, a mud truck in a
// scrapyard, a camper at a campsite and an amphibious truck in a boat shed. Take the wheel of one and it is yours for good:
// kept with your character (F.chr.own), so it can be called to any found safehouse in any world. MY VEHICLES at a
// safehouse box is the garage: what a raid's upgrade kits buy is one packed number (F.specOf in f-items.js), carried by the
// vehicle as V.sp, passed round by the host and saved with the island. F.own.set turns it into that vehicle's own copy of
// its definition, so driving, damage and drawing read it like any other. Models: vehicles-own.js.
// shortcut: there is one of each in a world, so two owners of the same kind share it (it wears the looks of whoever took it
// last); add a vehicle for each player if squads ask for two of one kind.
(function (G) {
  const F = G.F, N = G.Net, BUILD = G.SITE_BUILD, VB = G.VEHICLE_BY_ID, { clamp } = G, NS = { solid: false }, IDS = F.GARIDS, WAIT = 20;
  const O = F.own = {}, auth = () => N.mode !== 'guest', is = V => IDS.indexOf(V.def.id) >= 0;
  const toast = (t, s) => { if (F.hud) F.hud.toast(t, s || 4); }, line = t => { if (F.hud) F.hud.line(null, t); };

  // ---------------------------------------------------------------- where they stand
  const p15 = G.places15;
  G.places15 = function (w, api) {
    if (p15) p15(w, api);
    const V = G.V, CELL = G.CELL, hA = (x, z) => w.heightAt(x, z), dep = (x, z) => w.waterAt(x, z) - hA(x, z), wet = (x, z) => dep(x, z) > -0.3;
    const road = (x, z) => w.roadMask[Math.round(z / CELL) * V + Math.round(x / CELL)] > 60;
    const clear = (x, z, r) => w.sites.every(s => Math.hypot(s.x - x, s.z - z) > (s.type === 'bridge' || s.type === 'falls' ? 30 : (s.r || 12)) + r + 6);
    const ring = (x, z, R, fn) => { for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832; if (fn(x + Math.cos(a) * R, z + Math.sin(a) * R)) return true; } return false; };
    // the best level, dry, open ground from r0 to r1 round a place; face(x, z) = [how good, which way the front looks] or null
    const put = (type, title, at, r0, r1, r, face) => {
      const s = w.sites.find(q => q.name === at); if (!s) return; let best = null, bs = 1e9;
      for (let rr = r0; rr <= r1; rr += 8) for (let k = 0; k < 40; k++) {
        const a = k / 40 * 6.2832, x = s.x + Math.cos(a) * rr, z = s.z + Math.sin(a) * rr;
        if (x < 60 || z < 60 || x > G.WORLD - 60 || z > G.WORLD - 60 || hA(x, z) < 1.3 || wet(x, z) || ring(x, z, r + 1, wet) || road(x, z) || ring(x, z, r, road) || !clear(x, z, r)) continue;
        const sv = w.survey(x, z, r); if (sv > 2.6) continue; const f = face(x, z); if (!f) continue; const sc = f[0] + sv * 6 + rr * 0.03; if (sc < bs) { bs = sc; best = { x, z, rot: f[1] }; }
      }
      if (best) w.sites.push({ type, name: type, title, x: best.x, z: best.z, r, rot: best.rot, y: 0, biome: api.biomeAt(best.x, best.z) });
    };
    const toRoad = (d0, d1) => (x, z) => { for (let d = d0; d <= d1; d += 3) for (let j = 0; j < 24; j++) { const b = j / 24 * 6.2832; if (road(x + Math.cos(b) * d, z + Math.sin(b) * d)) return [d * 0.6, Math.atan2(-Math.cos(b), Math.sin(b))]; } return null; };
    // a slipway: water deep enough to float in within forty-five meters, down an even slope, and open sea beyond it (not a pond)
    const toSea = (x, z) => { let q = null; for (let j = 0; j < 24; j++) { const b = j / 24 * 6.2832, c = Math.cos(b), s = Math.sin(b); if (dep(x + c * 160, z + s * 160) < 2 || dep(x + c * 280, z + s * 280) < 2) continue; let h = hA(x, z), ok = true, d = 6; for (; d < 45 && ok; d += 3) { const n = hA(x + c * d, z + s * d); if (Math.abs(n - h) > 1.1 || road(x + c * d, z + s * d)) ok = false; h = n; if (dep(x + c * d, z + s * d) > 1.4) break; } if (ok && d < 45 && (!q || d < q[0])) q = [d, Math.atan2(-c, s)]; } return q; };
    put('barn24', 'Old Barn', 'farm2', 45, 420, 8, toRoad(10, 70)); put('scrap24', 'Scrapyard', 'mine', 90, 700, 11, toRoad(13, 80));
    put('camp24', 'Quiet Camp', 'manor1', 120, 800, 9, toRoad(22, 170)); put('shed24', 'Boat Shed', 'keldDock', 50, 900, 7, toSea);
  };
  const RED = [122, 62, 50], TRIM = [196, 188, 170], ROOF = [84, 80, 78], WOOD = [118, 92, 64], WOOD2 = [92, 72, 52], CONC = [140, 138, 130], TIRE = [32, 32, 32], RUST = [124, 78, 50], TIN = [128, 128, 122];
  // The front of each is local +z, the way its vehicle looks.
  BUILD.barn24 = function (B) {
    B.box(0, -0.5, 0, 4.0, 0.52, 5.0, [104, 92, 74]); B.box(0, 0, -4.9, 4.0, 3.2, 0.12, RED);
    for (const s of [-1, 1]) { B.box(s * 3.95, 0, 0, 0.12, 3.2, 4.9, RED); B.box(s * 2.95, 0, 4.9, 1.05, 3.2, 0.12, RED); for (const z of [-4.9, 0, 4.9]) B.box(s * 4.02, 0, z, 0.1, 3.2, 0.14, TRIM, NS);
      // the doors, folded back against the front
      B.box(s * 3.0, 0.1, 5.14, 0.95, 2.7, 0.06, [104, 52, 42], NS); B.box(s * 3.0, 1.4, 5.22, 0.95, 0.12, 0.03, TRIM, NS); B.box(s * 3.0, 0.1, 5.22, 0.06, 2.7, 0.03, TRIM, NS); }
    B.box(0, 2.8, 4.9, 1.95, 0.4, 0.12, RED); B.roof(0, 3.2, 0, 4.3, 5.3, 2.0, ROOF, RED);
    B.bale(-3.2, 0, -4.2, 0); B.bale(-2.0, 0, -4.3, 0.1); B.bale(-2.7, 0.5, -4.2, 0.05); B.bale(3.2, 0, -3.8, 1.5); B.bale(3.2, 0, -2.4, 1.6);
    B.box(3.4, 0, 1.6, 0.4, 0.9, 1.2, WOOD); B.box(3.4, 0.9, 1.2, 0.12, 0.14, 0.2, [150, 50, 40], NS); for (let i = 0; i < 3; i++) B.cyl(-3.3, i * 0.24, 3.0, 0.35, 0.23, 10, TIRE);
    B.light(0, 2.9, 0, 'lamp', { rad: 10, quiet: 1, always: 1, room: B.room(0, 0, 3.8, 4.8, -0.4, 4.0, 0, 0, 0) }); B.box(0, 3.1, 0, 0.1, 0.1, 0.3, [214, 196, 120], { solid: false, e: 255 });
    B.woodpile(6.2, -1, 0);
  };
  BUILD.scrap24 = function (B) {
    B.fence(-9, -8.5, 9, -8.5, 1.9, RUST, false); B.fence(-9, -8.5, -9, 6, 1.9, RUST, false); B.fence(9, -8.5, 9, 6, 1.9, RUST, false);
    B.hulk(-6.0, -4.5, 0.3); B.hulk(-6.2, 1.2, -0.2); B.hulk(6.0, -5.2, 1.4);
    // squashed cars in a stack, tires, drums, an open shed with the tools
    for (let i = 0; i < 4; i++) B.box(6.2 + (i % 2) * 0.15, i * 0.62, 0.6, 0.95, 0.56, 2.0, [[120, 60, 48], [70, 86, 104], [128, 122, 96], [84, 96, 74]][i]);
    for (const [x, z, n] of [[-3.4, -7.3, 5], [-2.6, -7.4, 3], [3.0, -7.4, 4]]) for (let i = 0; i < n; i++) B.cyl(x, i * 0.24, z, 0.38, 0.23, 10, TIRE);
    for (const [x, z] of [[8.0, 4.4], [7.3, 4.9], [8.1, 5.3]]) B.cyl(x, 0, z, 0.3, 0.9, 10, RUST);
    for (const s of [-1, 1]) B.box(s * 2.0, 0, -7.0, 0.08, 2.5, 0.08, WOOD2); B.box(0, 2.5, -6.4, 2.3, 0.08, 1.7, TIN, { bottom: 1 }); B.box(0, 0, -7.6, 1.8, 0.95, 0.35, WOOD); B.box(-0.8, 0.95, -7.5, 0.16, 0.14, 0.16, [80, 84, 88], NS); B.box(0.7, 0.95, -7.6, 0.25, 0.16, 0.14, [150, 50, 40], NS);
    B.box(-3.2, 0, 6.2, 0.07, 2.6, 0.07, WOOD2); B.box(3.2, 0, 6.2, 0.07, 2.6, 0.07, WOOD2); B.box(0, 2.6, 6.2, 3.3, 0.5, 0.05, [150, 120, 60], NS);
    B.lampPole(4.2, 5.4);
  };
  BUILD.camp24 = function (B) {
    B.campfire(4.6, 1.5); B.tent(5.4, -4.0, 0.5); B.box(3.0, 0, 3.0, 0.9, 0.42, 0.2, WOOD, { yaw: 0.5 }); B.box(6.6, 0, 1.4, 0.2, 0.42, 0.9, WOOD, { yaw: 0.2 });
    B.table(3.6, 0, -1.6, 0.1, 0.8, 0.45); B.woodpile(7.2, -1.2, 1.2); B.washline(-4.6, -5.5, 0.4, -7.2); B.box(2.6, 0, -2.6, 0.3, 0.35, 0.22, [60, 96, 120]);
  };
  BUILD.shed24 = function (B) {
    // open at both ends, a plank slip running out toward the water
    B.box(0, -0.6, 0, 2.2, 0.62, 4.6, CONC); for (let i = 0; i < 6; i++) B.box(0, -0.5, 5.2 + i * 1.0, 1.9, 0.5 - i * 0.02, 0.42, i & 1 ? WOOD : WOOD2);
    for (const s of [-1, 1]) { B.box(s * 2.45, 0, 0, 0.12, 2.9, 4.5, [92, 108, 112]); for (const z of [-4.4, 0, 4.4]) B.box(s * 2.45, 0, z, 0.16, 2.9, 0.16, TRIM, NS); }
    B.box(0, 0, -4.5, 2.5, 2.9, 0.12, [92, 108, 112]); B.box(0, 2.6, 4.5, 2.4, 0.3, 0.12, TRIM); B.roof(0, 2.9, 0, 2.9, 5.0, 1.3, [98, 106, 112], [92, 108, 112]);
    B.box(0, 2.15, -4.34, 0.9, 0.3, 0.03, [150, 62, 46], NS); B.nets(4.6, -1.0, 0.2); B.box(3.6, 0, 2.6, 0.45, 0.4, 0.45, WOOD); B.cyl(-3.4, 0, 2.2, 0.3, 0.9, 10, RUST);
    B.light(0, 2.6, 0, 'lamp', { rad: 9, quiet: 1, always: 1, room: B.room(0, 0, 2.4, 4.4, -0.4, 3.6, 0, 0, 0) }); B.box(0, 2.75, 0, 0.1, 0.1, 0.3, [214, 196, 120], { solid: false, e: 255 });
  };
  // [vehicle, its place, where in it: right, forward, turned by; fuel]
  const HOME = [['muscle', 'barn24', 0, 0.6, 0, 40], ['mudder', 'scrap24', 0, 1.2, 0, 55], ['camper', 'camp24', -1.4, 0, 0, 60], ['duck', 'shed24', 0, 0.4, 0, 65]];
  const HINT = { wagon: 'There is a garage at Sandvoe with something under the dust.', muscle: 'A farmer in the south keeps something fast in an old barn.', mudder: 'Past The Mine there is a scrapyard. Not everything in it is scrap.', camper: 'Somebody went camping near the manor and never drove home.', duck: 'There is a boat shed on the shore by Keld. What is in it is not quite a boat.' };
  const fv0 = F.facVehicles;
  F.facVehicles = function (veh) {
    fv0(veh); const w = F.world, P = w.spots && w.spots.places;
    for (const [id, type, lx, lz, turn, fuel] of HOME) {
      const s = w.sites.find(q => q.type === type); if (!s) continue;
      const c = Math.cos(s.rot), n = Math.sin(s.rot), x = s.x + lx * c - lz * n, z = s.z + lx * n + lz * c;
      const V = veh.add(id, x, z, s.rot + Math.PI + turn); V.id = veh.list.length - 1; F.rides.own(V, fuel); V.y = w.floorAt(x, z, w.heightAt(x, z) + 0.4);
      if (P && !P.some(p => p.name === s.title)) P.push({ name: s.title, kind: 'n', x: s.x, z: s.z, r: 40 });
    }
    // what their armor, tires and glass do to a round (the older garage's plate and tires do not add to the new ones)
    const dm = veh.damage.bind(veh);
    veh.damage = function (V, dmg, p, age, hx, hy, hz, av) {
      const o = O.spec(V); if (!(o.a || o.t || o.g)) return dm(V, dmg, p, age, hx, hy, hz, av);
      const up = V.up, fl = (V.flats || []).slice(), nf = V.nflat, pl = V.pull, gl = V.glassOff; V.up = up & ~((o.a ? 2 : 0) | (o.t ? 1 : 0));
      try { return dm(V, dmg * [1, 0.6, 0.42, 0.3][o.a], p, age, hx, hy, hz, av); }
      finally { V.up = up; if (V.nflat > (nf | 0) && Math.random() < [0, 0.6, 0.8, 0.94][o.t]) { V.flats = fl; V.nflat = nf; V.pull = pl; } if (!gl && V.glassOff && o.g && Math.random() < [0, 0.75, 0.96][o.g]) V.glassOff = false; }
    };
  };

  // ---------------------------------------------------------------- what is fitted, put onto the vehicle
  const NONE = F.specOf(0);
  O.spec = V => V.spO || NONE;
  O.set = function (V, sp) {
    const id = V.def.id; if (IDS.indexOf(id) < 0) return; sp = F.specFix(id, sp | 0); if (sp === (V.sp | 0) && (V.spO || !sp)) return;
    const base = VB[id], o = F.specOf(sp), q = o.p || o.s || o.w || o.l || o.m ? G.ownModel(id, o, F.vehFinish) : base, f = G.OWNFIT[id];
    const boat = V.def.boat; V.sp = sp; V.spO = o;
    V.def = Object.assign({}, base, { model: q.model, lo: q.lo, hn: o.h, vmax: base.vmax * (1 + 0.06 * o.e), acc: base.acc * (1 + 0.13 * o.e), off: Math.min(1, base.off + 0.05 * o.t), gk: 1 + 0.07 * o.t, climb: (base.climb || 0.45) + 0.04 * o.t, gunK: o.m ? 2 : 0, standY: o.m && f.gun ? f.gun[2] : 0 });
    if (boat) O.float(V, true);
    if (F.veh) F.veh.basis(V);
  };
  // The amphibious truck is a truck on land and a boat once it floats: the same definition with other numbers in it.
  O.float = function (V, on) {
    const d = V.def; if (!!d.boat === on) return; if (d === VB[d.id]) V.def = Object.assign({}, d);
    const q = V.def, b = VB[q.id], e = 1 + 0.06 * O.spec(V).e; q.boat = on;
    // (the water is drawn before anything that moves, so wheels under it would show: they are left off while it floats)
    if (on) { q.dry = [q.model, q.lo]; q.model = Object.assign({}, q.model, { wheels: [] }); q.lo = Object.assign({}, q.lo, { wheels: [] }); } else if (q.dry) { [q.model, q.lo] = q.dry; q.dry = null; }
    q.vmax = (on ? 8.5 : b.vmax) * e; q.acc = (on ? 3 : b.acc) * e; V.seaY = undefined; V.vy = 0; V.air = 0; if (!on) { V.dive = 0; V.lean = 0; }
  };
  function floats(V) { const w = F.world, dep = w.waterAt(V.x, V.z) - w.heightAt(V.x, V.z); if (V.def.boat ? dep < 0.9 : dep > 1.06) O.float(V, !V.def.boat); }

  // ---------------------------------------------------------------- yours
  const mineOf = id => F.chr.own[id];
  const here = V => Math.hypot(V.x - F.me.x, V.z - F.me.z);
  const inst = id => F.veh && F.veh.list.find(V => V.def.id === id);
  O.push = V => { V.asked = F.clock; F.op(['ovs', V.id, mineOf(V.def.id)]); };
  function claim(V) {
    const C = F.chr, id = V.def.id;
    if (C.own[id] === undefined) {
      C.own[id] = F.specPack({ t: V.up & 1 ? 1 : 0, a: V.up & 2 ? 1 : 0 }); F.saveChr();
      const t = 'The ' + F.carName(V) + ' is yours now, for good and in every world.'; toast(t + ' Call it to a safehouse and fit it out under MY VEHICLES at the box.', 9); line(t); if (G.Audio.ok) G.Audio.ui();
    }
    O.push(V);
  }
  const op0 = F.opMore;
  F.opMore = function (m, from, who) {
    if (m[0] === 'ovs') {                                            // someone who owns one of these has taken the wheel, or fitted something
      const V = F.veh && F.veh.list[m[1] | 0]; if (!V || !is(V)) return false;
      const o = V.ownr === undefined || V.ownr === from ? null : F.byId(V.ownr); if (o && o.here && V.occ.indexOf(from) < 0) return false;
      V.ownr = from; O.set(V, m[2] | 0); V.took = true; return true;
    }
    if (m[0] === 'ovc') {                                            // called to a safehouse: [vehicle, safehouse, what is fitted]
      const V = F.veh && F.veh.list[m[1] | 0], i = m[2] | 0, pl = F.safeMask & (1 << i) ? F.world.spots.safehouses[i] : null; if (!V || !is(V) || !pl || (F.raid && F.raid.on)) return false;
      const no = t => { F.give(from, [], t); return false; }, nm = F.carName(V);
      if (V.occ.some(k => k !== -1)) return no('Somebody is in the ' + nm + ' just now.');
      if (F.squad.some(e => e.here && e.id !== from && Math.hypot(e.x - V.x, e.z - V.z) < 15 && Math.hypot(pl.x - V.x, pl.z - V.z) > 40)) return no('Somebody is using the ' + nm + ' just now.');
      if (V.burnt && F.absH - (V.burntAt === undefined ? F.absH : V.burntAt) < WAIT) return no('The ' + nm + ' is being put back together. Give it a day.');
      const wreck = V.burnt; O.float(V, false); V.towBy = -1; if (!F.base.bring(V, false, pl)) return no('There is no room for it here. Move something first.');
      if (wreck) { V.hp = V.def.hp; V.fuel = 50; V.burntAt = undefined; } V.ownr = from; V.took = true; O.set(V, m[3] | 0); F.tellAll(who + '\'s ' + nm + ' is outside the ' + pl.name + '.'); return true;
    }
    return op0 ? op0(m, from, who) : false;
  };

  // ---------------------------------------------------------------- the camper: a safehouse on wheels
  const still = V => !V.burnt && V.hp > 0 && !V.down && Math.abs(V.v || 0) < 0.3 && V.occ[0] === -1;
  // The camper parked within a few steps of here, if any. (Never on a raid: nobody sleeps there.)
  O.camp = function (x, z) { if (!F.veh || (F.raid && F.raid.on)) return null; const V = inst('camper'); return V && still(V) && Math.hypot(V.x - x, V.z - z) < 9 ? V : null; };
  O.campBlock = live => (live.every(e => e.veh < 0 && O.camp(e.x, e.z)) ? '' : 'Everyone has to be inside the same safehouse, or beside the same parked camper, before the squad can rest.');
  const door = V => { const me = F.me, dx = me.x - V.x, dz = me.z - V.z, lx = dx * Math.cos(V.yaw) + dz * Math.sin(V.yaw), lz = dx * Math.sin(V.yaw) - dz * Math.cos(V.yaw); return lx > 0.9 && lx < 2.7 && lz > -1.7 && lz < 0.7 && Math.abs(me.y - V.y) < 1.8; };
  const loot0 = F.lootInteract;
  F.lootInteract = function (dt, f, held) {
    const V = F.veh && F.me.veh < 0 && inst('camper');
    if (V && still(V) && door(V) && F.loot.ready && F.rec) { F.handsBusy = false; F.prompt = '<b>F</b> open the camper: stash, armory and workbench' + (O.camp(F.me.x, F.me.z) ? '   <b>T</b> rest' : ''); if (f) F.ui.open('stash'); return true; }
    return loot0(dt, f, held);
  };
  // a rest beside it mends it, as the garage does
  const rested0 = F.fac.rested;
  F.fac.rested = function () { rested0.apply(this, arguments); const V = auth() && F.me && O.camp(F.me.x, F.me.z); if (V) { V.hp = V.def.hp; V.eng = 1; V.fire = 0; V.flats = []; V.nflat = 0; V.pull = 0; F.veh.mendParts(V); } };

  // ---------------------------------------------------------------- the mud truck's winch: hooked to the ground ahead, it hauls itself along
  O.winch = function (V) {
    if (V.winch) { V.winch = null; toast('Winch off.', 1.5); return; } const w = F.world, sy = Math.sin(V.yaw), cy = Math.cos(V.yaw);
    if (V.down || V.hp <= 0 || !(V.fuel > 0)) return; let q = null;
    for (let d = 26; d > 7 && !q; d -= 2) { const x = V.x + sy * d, z = V.z - cy * d, y = w.heightAt(x, z); if (w.waterAt(x, z) < y + 0.6 && Math.abs(y - V.y) < d * 1.5) q = [x, z, y]; }
    if (!q) { toast('There is nothing ahead for the winch to hold on to.', 2.5); return; } V.winch = q; toast('Winch on: it pulls you ahead. ' + F.keyOf('grapple') + ' or the brake lets go.', 3); if (G.Audio.ok) G.Audio.clink(q[0], q[2], q[1]);
  };
  function winching(V) {
    const q = V.winch, sy = Math.sin(V.yaw), cy = Math.cos(V.yaw), nx = V.x + sy * 2.6, nz = V.z - cy * 2.6, d = Math.hypot(q[0] - nx, q[1] - nz);
    if (F.myCar() !== V || V.braking || V.down || !(V.fuel > 0) || d < 1.6 || (q[0] - V.x) * sy - (q[1] - V.z) * cy < 1) { V.winch = null; toast('Winch off.', 1.5); }
  }
  const P0 = G.Vehicles.prototype, write0 = P0.write, lights0 = P0.lights;
  P0.write = function (cam, range) {
    const mb = write0.call(this, cam, range);
    for (const V of this.list) if (V.winch) { const s = Math.sin(V.yaw), c = Math.cos(V.yaw), q = V.winch, E = [V.x + s * 2.6, V.z - c * 2.6]; this.rope(mb, [q[0], q[1]], q[2] + 0.05, E, V.y + 1.18, Math.hypot(q[0] - E[0], q[1] - E[1])); }
    return mb;
  };
  // the roof lights come on with the headlights: a wide bright pool a good way ahead (yours), and four bright spots (anyone's)
  P0.lights = function (L, driven, add) {
    lights0.call(this, L, driven, add);
    for (const V of this.list) {
      if (!O.spec(V).l || !V.lightsOn || V.hp <= 0 || !V.occ || !(V.occ[0] >= 0)) continue; this.basis(V); const [y, z, w] = G.OWNFIT[V.def.id].bar, r = V.r, u = V.u, f = V.f, dark = L.night >= 0.3;
      for (const x of [-0.75, -0.25, 0.25, 0.75]) { const ox = V.x + r[0] * x * w + u[0] * (y + 0.07) + f[0] * (z + 0.1), oy = V.y + r[1] * x * w + u[1] * (y + 0.07) + f[1] * (z + 0.1), oz = V.z + r[2] * x * w + u[2] * (y + 0.07) + f[2] * (z + 0.1); if (V !== driven) L.glow.v(ox, oy, oz, 255, 248, 226, dark ? 46 : 16); if (dark && Math.abs(x) > 0.5) G.cone(L.beams, ox, oy, oz, f[0], f[1] - 0.03, f[2], 36, 9, 255, 244, 214, 34); }
      if (V === driven && dark && add) for (const [d, R, k] of [[14, 20, 1.1], [32, 28, 0.95]]) { const px = V.x + f[0] * d, pz = V.z + f[2] * d; add(px, this.w.floorAt(px, pz, V.y + 3) + 1.8, pz, R, 1.15 * k, 1.1 * k, 0.95 * k); }
    }
  };

  // ---------------------------------------------------------------- every frame (hung on the tick the wear of the cars has)
  let sat = -1; const wear0 = F.wearTick;
  F.wearTick = function (dt) {
    wear0(dt); if (!F.veh || !F.me) return;
    for (const V of F.veh.list) {
      if (!is(V)) continue;
      if (V.def.amph && !V.remote) floats(V); if (V.winch) winching(V);
      if (!V.burnt) V.burntAt = undefined; else if (V.burntAt === undefined) V.burntAt = F.absH;
      if (V.def.gunK) {                                              // the gun follows whoever is on it; it is loaded again at a safehouse
        if (V.occ[2] >= 0) { const e = F.byId(V.occ[2]); if (e) V.tur = e.local ? F.ctl.yaw : e.yaw; } else { V.tur = V.yaw; if (V.ammo < 300 && (F.base.at(V.x, V.z, 45) >= 0 || O.camp(V.x, V.z))) V.ammo = 300; }
      }
    }
    // taking the wheel of one makes it yours, and it takes on your colors
    const V = F.myCar(), k = V && is(V) ? V.id : -1; if (k !== sat) { sat = k; if (k >= 0 && !(F.testIsle && F.testIsle.made)) claim(V); }
  };

  // ---------------------------------------------------------------- MY VEHICLES
  const COST = { e: [3, 5, 8], t: [3, 5, 8], a: [3, 5, 8], g: [4, 7], m: [10] };
  const ROWS = [['e', 'ENGINE', ['a little quicker', 'quicker still', 'as fast as it will ever go']], ['t', 'TIRES', ['hold better and seldom puncture', 'hold well off the road', 'nearly nothing stops them']], ['a', 'ARMOR', ['rounds do 60% of the harm', 'rounds do 42%', 'rounds do 30%']], ['g', 'BULLETPROOF GLASS', ['stops most rounds', 'stops nearly all']], ['m', 'MOUNTED GUN', ['a machine gun in the back']]];
  const LOOK = [['s', 'Stripes', ['none', 'twin stripes', 'side band', 'black center']], ['w', 'Wheels', ['as found', 'black', 'chrome', 'gold']], ['l', 'Roof lights', ['none', 'a bar of four']], ['h', 'Horn', ['its own', 'truck horn', 'two notes', 'a tune']]];
  let sel = '', say = '';
  const where = V => { const d = here(V), at = F.base.at(F.me.x, F.me.z, 45); return V.burnt ? 'wrecked: back in about ' + Math.max(1, Math.ceil(WAIT - (F.absH - (V.burntAt === undefined ? F.absH : V.burntAt)))) + ' hours' : at >= 0 && F.base.at(V.x, V.z, 45) === at ? 'outside' : G.dist(d, 1) + ' away'; };
  function html() {
    const C = F.chr, at = F.base.at(F.me.x, F.me.z, 45), n = IDS.filter(id => C.own[id] !== undefined).length; if (C.own[sel] === undefined) sel = IDS.find(id => C.own[id] !== undefined) || '';
    let h = '<div class="cols"><div><h2>MY VEHICLES  (' + n + ' of ' + IDS.length + ')</h2>';
    for (const id of IDS) {
      const V = inst(id);
      if (C.own[id] === undefined) { h += '<div class="job" style="opacity:.6"><div class="jt"><b>???</b><i>not found yet</i></div><p>' + HINT[id] + '</p></div>'; continue; }
      const out = V && (V.burnt ? F.absH - (V.burntAt === undefined ? F.absH : V.burntAt) < WAIT : at < 0 || F.base.at(V.x, V.z, 45) === at);
      h += '<div class="job"' + (id === sel ? ' style="border-color:var(--amber)"' : '') + '><div class="jt"><b>' + VB[id].name + '</b><i>' + (V ? where(V) : 'not in this world') + '</i></div><div class="jb"><button data-a="b-osel" data-v="' + id + '"' + (id === sel ? ' disabled' : '') + '>WORK ON IT</button>' + (V ? '<button class="go" data-a="b-ocall" data-v="' + id + '"' + (out ? ' disabled' : '') + '>CALL IT HERE</button>' : '') + '</div></div>';
    }
    h += '<div class="note">Take the wheel of one of these once and it is yours in every world. Calling it is free. A wreck comes back after about a day.</div></div><div>';
    if (!sel) return h + '<h2>UPGRADES</h2><div class="note">Find one first. The old 4x4 at Sandvoe is the easiest.</div></div></div>';
    const o = F.specOf(C.own[sel]), V = inst(sel), near = V && !V.burnt && at >= 0 && F.base.at(V.x, V.z, 45) === at;
    h += '<h2>' + VB[sel].name.toUpperCase() + '   <small>' + C.uk + (C.uk === 1 ? ' upgrade kit' : ' upgrade kits') + '</small></h2>';
    if (say) h += '<div class="note" style="color:var(--amber)">' + say + '</div>';
    if (!near) h += '<div class="note">Call it to this safehouse to work on it.</div>';
    for (const [k, nm, T] of ROWS) {
      if (k === 'm' && !F.HASGUN[sel]) continue; const top = T.length, l = o[k];
      h += '<div class="trow"><span>' + nm + (top > 1 ? '  ' + l + ' / ' + top : '') + '</span><small>' + (l < top ? 'Next: ' + T[l] : T[top - 1]) + '</small>' + (l < top ? '<button data-a="b-oup" data-v="' + k + '"' + (near && C.uk >= COST[k][l] ? '' : ' disabled') + '>' + COST[k][l] + ' KITS</button>' : '<button disabled>DONE</button>') + '</div>';
    }
    h += '<h2>PAINT</h2><div class="row" style="flex-wrap:wrap">';
    G.PAINTS.forEach((p, i) => { const c = p[1] || [128, 120, 100], ok = C.pnt & (1 << i); h += '<button title="' + (ok ? p[0] : 'Won on raids') + '" data-a="b-opt" data-v="' + i + '"' + (near && ok && o.p !== i ? '' : ' disabled') + ' style="' + (o.p === i ? 'outline:2px solid var(--amber);opacity:1;' : '') + '">' + (ok ? '<span style="display:inline-block;width:12px;height:12px;margin-right:6px;vertical-align:-1px;background:rgb(' + c.join(',') + ')"></span>' + p[0].toUpperCase() : '???') + '</button>'; });
    h += '</div><h2>LOOKS</h2>';
    for (const [k, nm, T] of LOOK) h += '<div class="trow"><span>' + nm + '</span><small>' + T[o[k]] + '</small><button data-a="b-olk" data-v="' + k + '"' + (near && (o[k] === T.length - 1 || C.uk >= 1) ? '' : ' disabled') + '>' + (o[k] === T.length - 1 ? 'TAKE OFF' : 'CHANGE (1 KIT)') + '</button></div>';
    return h + '<div class="note">Upgrade kits and paints come out of the strongboxes on raids: press T in a safehouse for the raid board. Paint costs nothing once you have won it.</div></div></div>';
  }
  const html0 = F.base.html, act0 = F.base.act;
  F.base.html = tab => (tab === 'mv' ? html() : html0(tab));
  F.base.act = function (a, v) {
    if (!/^b-o/.test(a)) return act0(a, v); const C = F.chr, V = inst(sel); say = '';
    if (a === 'b-osel') { sel = v; return true; }
    if (a === 'b-ocall') { const W = inst(v), at = F.base.at(F.me.x, F.me.z, 45); if (W && at >= 0 && C.own[v] !== undefined) { sel = v; F.op(['ovc', W.id, at, C.own[v]]); } return true; }
    if (C.own[sel] === undefined || !V) return true; const o = F.specOf(C.own[sel]);
    if (a === 'b-oup') { const T = COST[v]; if (!T || !(C.uk >= T[o[v]])) return true; C.uk -= T[o[v]]; o[v]++; say = ROWS.find(r => r[0] === v)[1] + ' fitted: ' + ROWS.find(r => r[0] === v)[2][o[v] - 1] + '.'; }
    else if (a === 'b-opt') { if (!(C.pnt & (1 << v))) return true; o.p = +v; say = 'Painted: ' + G.PAINTS[+v][0] + '.'; }
    else if (a === 'b-olk') { const T = LOOK.find(q => q[0] === v)[2]; if (o[v] === T.length - 1) o[v] = 0; else { if (C.uk < 1) return true; C.uk--; o[v]++; } say = LOOK.find(q => q[0] === v)[1] + ': ' + T[o[v]] + '.'; }
    C.own[sel] = F.specPack(o); F.saveChr(); O.push(V); if (G.Audio.ok) G.Audio.clink(F.me.x, F.me.y + 1, F.me.z); if (a === 'b-olk' && v === 'h' && G.Audio.ok) { const q = Object.assign({}, V, { def: Object.assign({}, V.def, { hn: o.h }) }); F.phys.horn(q); }
    return true;
  };
})(window.G);
