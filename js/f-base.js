'use strict';
// Greyline, Forgotten - stage 4: what the squad builds. A workbench, a radio room, a garage and an evidence wall, each
// with three levels. Built once, they are there at every safehouse the squad has found. Also what comes with them:
// making things out of scrap, traps and tools the squad sets out, news over the radio, and the cars that are looked after.
// The levels, the fuel store and what has been set out are kept with the jobs (F.isl.jb), and the host decides about them.
(function (G) {
  const N = G.Net, F = G.F, X = F.fac, J = F.jobs, IT = F.ITEMS, { clamp } = G, auth = () => N.mode !== 'guest';
  const B = F.base = { near: 0 }, S = J.s, H = () => F.world.spots.foes;
  const toast = (t, s) => { if (F.hud) F.hud.toast(t, s || 4); }, line = t => { if (F.hud) F.hud.line(null, t); };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const VIL = ['Hesk', 'Sandvoe', 'Keld'], pick = L => L[(Math.random() * L.length) | 0];

  // ---------------------------------------------------------------- what can be built
  const UP = B.UP = {
    wb: { n: 'Workbench', f: 0, need: 'the miners\' tool chest', at: 'somewhere about The Mine', L: [
      ['Make ammunition and car parts out of scrap. Better guns and gear, level 1.', [['part', 3]]],
      ['Make bandages, medkits and revive shots out of medicine. Better guns and gear, level 2.', [['part', 5], ['meds', 4]]],
      ['Make tripwire alarms, snares and noise-makers to set out. The best guns and gear, level 3.', [['part', 6], ['radio', 3], ['silver', 2]]]] },
    rd: { n: 'Radio room', f: 1, need: 'a field radio set', at: 'somewhere on Gannet Head', L: [
      ['Hear of landings, stuck trucks and bad weather as they happen, with the place marked on the map.', [['radio', 3], ['part', 1]]],
      ['The map shows who holds every place, and patrols on the move within a kilometer and a half of a safehouse you have found.', [['radio', 5], ['instr', 1]]],
      ['Pick up voices: what the smugglers and the garrison say to each other, and now and then something else.', [['radio', 6], ['docs', 3], ['instr', 1]]]] },
    gr: { n: 'Garage', f: 2, need: 'an engine hoist', at: 'somewhere on The Airstrip', L: [
      ['Every car left by a safehouse is mended for nothing while the squad rests there.', [['part', 4], ['fuel', 1]]],
      ['A fuel store for twenty cans, to fill cars from.', [['part', 5], ['fuel', 3]]],
      ['Make a car better: tougher tires, armor plate, a bigger tank.', [['part', 8], ['silver', 2], ['instr', 1]]]] },
    jt: { n: 'Jetty', f: 3, need: 'a boat winch', at: 'somewhere in Port Varnock', L: [
      ['Boats left at the jetty are mended for nothing while the squad rests there, and a lost boat can be brought back for fuel.', [['part', 4], ['scrap', 8]]],
      ['A fuel store by the water for twenty cans, to fill boats from.', [['part', 4], ['fuel', 3]]],
      ['Proper moorings: boats left there come to no harm in a storm. A boat can be given a bigger tank and a quieter engine.', [['part', 6], ['scrap', 14], ['instr', 2]]]] }
  };
  const EVERY = k => (k === 'jt' ? 'It is at the Jetty Hut and the North Shore Bothy, the two with a jetty.' : 'It is at every safehouse the squad has found.');
  const TANK = 20, CARUP = [[1, 'TOUGHER TIRES', 'two shots in three do not puncture them', [['part', 3], ['scrap', 4]]], [2, 'ARMOR PLATE', 'rounds do half the harm, and few come through', [['part', 4], ['scrap', 12]]], [4, 'A BIGGER TANK', 'goes nearly twice as far on the same fuel', [['part', 2], ['scrap', 6]]], [8, 'A QUIETER ENGINE', 'heard from half as far off', [['part', 3], ['scrap', 8]]]];
  // which of them a thing can be given: armor and tires are for what has room for them
  const small = V => V.def.boat || V.def.two || V.def.id === 'quad', carUps = V => CARUP.filter(q => q[0] >= 4 || !(small(V) || F.GARIDS.indexOf(V.def.id) >= 0));      // (0.24: the ones you can own have better tires and armor of their own)
  // The jetties that are the squad's: the one at the Jetty Hut and the one below the North Shore Bothy, once found.
  const DOCKS = [[0, 'landing'], [2, 'safe2Dock']];
  B.docks = () => { if (B.dkW !== F.world) { B.dkW = F.world; const w = F.world; B.dk = DOCKS.map(([i, n]) => { const s = w.sites.find(q => q.name === n); if (!s) return null; const c = Math.cos(s.rot), k = Math.sin(s.rot), L = s.len || 17, at = (x, z) => ({ x: s.x + x * c - z * k, z: s.z + x * k + z * c }), q = at(i ? 2.6 : 3.4, -3.2), h = at(0, L), p = F.freeSpot(q.x, q.z, 0, 5, 9100 + i, 1.1) || { x: q.x, z: q.z, y: w.heightAt(q.x, q.z) }; return { i, s, x: p.x, y: p.y, z: p.z, yaw: s.rot + Math.PI, hx: h.x, hz: h.z }; }).filter(Boolean); } return B.dk.filter(d => F.safeMask & (1 << d.i)); };
  B.dockOf = (x, z, r) => B.docks().find(d => Math.hypot(d.hx - x, d.hz - z) < (r || 42)) || null;
  // Is this boat or car somewhere it can be worked on?
  const atShop = V => (V.def.boat ? !!B.dockOf(V.x, V.z) : B.at(V.x, V.z) >= 0), shop = V => (V.def.boat ? S().up.jt : S().up.gr);
  B.storeCans = V => (shop(V) >= 2 && atShop(V) ? (V.def.boat ? F.rides.s().tk : S().tank) : -1);          // (cans in the fuel store this car stands by; -1 = none here)
  // What the squad has driven and left somewhere else (or wrecked): it can be brought back, paid for in fuel.
  B.lost = function (boat, x, z) {
    return F.veh.list.filter(V => V.took && F.GARIDS.indexOf(V.def.id) < 0 && !!V.def.boat === !!boat && V.occ.every(o => o === -1) && !V.ai && !(V.sea !== undefined && V.burnt) && (V.burnt || Math.hypot(V.x - x, V.z - z) > 120) && !(!V.burnt && F.squad.some(e => e.here && Math.hypot(e.x - V.x, e.z - V.z) < 12)))
      .map(V => ({ V, km: Math.hypot(V.x - x, V.z - z) / 1000, n: clamp(Math.ceil(Math.hypot(V.x - x, V.z - z) / 1000), 1, 4) + (V.burnt ? 2 : 0) })).sort((a, b) => a.n - b.n);
  };
  const cans = boat => (boat ? F.rides.s().tk : S().tank) + F.slotsCount(F.isl.stash, 'fuel');
  function bring(V, boat, pl) {
    const w = F.world, free = (x, z, r) => F.veh.list.every(o => o === V || Math.hypot(o.x - x, o.z - z) > r); let q = null;
    if (boat) { for (let k = 0; k < 4 && !q; k++) for (const sd of [1, -1]) { const p = F.rides.moor(pl.s, V.def.id, sd, k); if (!q && free(p[0], p[1], 3.6)) q = p; } }
    else for (let i = 0; i < 200 && !q; i++) { const r = 8 + i * 0.12, a = i * 2.4, x = pl.x + Math.cos(a) * r, z = pl.z + Math.sin(a) * r, g = w.heightAt(x, z); if (g < w.waterAt(x, z) + 0.4 || w.slopeAt(x, z) > 0.24 || !free(x, z, 6) || Math.abs(w.floorAt(x, z, g + 2.5) - g) > 0.25) continue; const p = F.veh.spot(V.def, x, z, a); if (p && Math.hypot(p[0] - x, p[1] - z) < 2.5 && Math.hypot(p[0] - pl.door.x, p[1] - pl.door.z) > V.def.len / 2 + 2) q = p; }
    if (!q) return false; const was = V.burnt; V.x = q[0]; V.z = q[1]; V.yaw = q[2]; V.v = 0; V.burnt = false; V.saidBlown = false; V.sink = undefined; V.fire = 0; V.down = 0; V.eng = Math.max(0.8, V.eng === undefined ? 1 : V.eng); V.flats = []; V.nflat = 0; V.pull = 0; V.occ.fill(-1); V.driver = null;
    if (was) { V.hp = V.def.hp * 0.6; V.fuel = 30; F.veh.mendParts(V); } else { V.hp = Math.max(V.hp, V.def.hp * 0.3); V.fuel = Math.max(V.fuel, 10); }
    V.y = boat ? w.waterAt(V.x, V.z) : w.floorAt(V.x, V.z, w.heightAt(V.x, V.z) + 0.4); F.veh.sync(); return true;
  }
  B.bring = bring;
  // What the bench makes: [needs workbench level, what goes in, what comes out]. It all comes out of the stash.
  const MAKE = B.MAKE = [
    [1, [['scrap', 2]], [['rifle', 30]]], [1, [['scrap', 2]], [['pistol', 40]]], [1, [['scrap', 2]], [['shell', 12]]], [1, [['scrap', 2]], [['bolt', 8]]], [1, [['scrap', 5]], [['part', 1]]],
    [2, [['meds', 1]], [['band', 3]]], [2, [['meds', 2]], [['medkit', 1]]], [2, [['meds', 3], ['scrap', 1]], [['shot', 1]]],
    [1, [['fishr', 1]], [['fish', 1]]], [1, [['scrap', 1]], [['line', 1]]],
    [3, [['scrap', 4], ['part', 1]], [['breach', 1]]], [2, [['scrap', 3]], [['frag', 1]]], [3, [['scrap', 2]], [['wire', 1]]], [3, [['scrap', 3]], [['snare', 1]]], [3, [['radio', 1], ['scrap', 1]], [['noise', 1]]],
    [1, [['scrap', 2]], [['lockpick', 2]]], [1, [['scrap', 2]], [['flare', 2]]], [2, [['scrap', 4], ['part', 1]], [['grapple', 1]]], [3, [['radio', 2], ['scrap', 2]], [['scanner', 1]]], [3, [['frag', 1], ['part', 1], ['scrap', 4]], [['g40', 1]]],
    [1, [['radio', 1]], [['scrap', 4]], 1], [1, [['part', 1]], [['scrap', 3]], 1], [1, [['instr', 1]], [['scrap', 8]], 1], [1, [['silver', 1]], [['scrap', 3]], 1]
  ];
  // (0.23) What the bench does for one player: their guns and their gear, kept with the character and so good in every game.
  // Paid out of the stash; the last level of each also takes rare parts, which are the player's own (the supply rooms have them).
  // What costs what: [materials, rare parts], for levels 1 to 3. The level is also the workbench level it needs.
  const GUNCOST = [[[['scrap', 8], ['part', 2]], 0], [[['scrap', 14], ['part', 2], ['docs', 1]], 0], [[['scrap', 20], ['part', 3], ['instr', 1]], 1]];
  const GEAR = B.GEAR = {
    ar: { n: 'Body armor', L: [['Light', 'takes 40% of what hits you'], ['Medium', 'takes half of what hits you, and lasts longer; a little heavy'], ['Heavy', 'takes 60% and lasts longest; it slows you, and you are heard from further off']],
      cost: [[[['scrap', 12], ['silver', 1]], 0], [[['scrap', 22], ['part', 3], ['silver', 2]], 0], [[['scrap', 35], ['part', 5], ['instr', 1]], 2]] },
    bp: { n: 'Backpack', L: [['Bigger', 'two more slots'], ['Large', 'four more slots'], ['Expedition', 'six more slots']],
      cost: [[[['scrap', 6], ['silver', 1]], 0], [[['scrap', 12], ['silver', 2], ['radio', 1]], 0], [[['scrap', 16], ['silver', 4], ['instr', 1]], 2]] },
    bl: { n: 'Belt pouches', L: [['Two pouches', '4 bandages and a grenade on your belt'], ['Three pouches', '5 bandages and 2 grenades'], ['Full belt', '6 bandages and 3 grenades']],
      cost: [[[['scrap', 5], ['meds', 1]], 0], [[['scrap', 10], ['meds', 3], ['silver', 1]], 0], [[['scrap', 14], ['meds', 5], ['silver', 2]], 1]] }
  };
  const mendCost = () => [['scrap', Math.max(1, Math.ceil((F.ARMOR[F.chr.gear.ar] - F.chr.arc) / 20))]];
  // The price of a thing asked for: 'gun', 'ar', 'bp' or 'bl' with its level, or 'mend' with how much scrap.
  const priceOf = (what, l) => { if (what === 'mend') return [[['scrap', clamp(l, 1, 15)]], 0]; const T = what === 'gun' ? GUNCOST : GEAR[what] && GEAR[what].cost; return (T && T[l - 1]) || null; };
  // Your side: ask once and wait for the answer; the host takes the materials, then your own machine makes the change.
  let asked = null;
  B.ask = function (what, l, id, pick) {
    if (asked && F.clock - asked.t < 6) return; const p = priceOf(what, l), free = what === 'gun' && F.chr.un; if (!p || (!free && F.chr.rp < p[1])) return;
    asked = { what, l, id, pick, t: F.clock, free }; if (free) answered([what, l, 1]); else F.op(['upg', what, l]);
  };
  function answered(m) {
    const q = asked, C = F.chr; asked = null; if (!q || !m || m[0] !== q.what || m[1] !== q.l) return; if (!m[2]) { toast('The stash does not hold enough for that.', 3); if (F.ui) F.ui.refresh(); return; }
    if (!q.free) C.rp = Math.max(0, C.rp - priceOf(q.what, q.l)[1]);
    if (q.what === 'gun') { const L = C.gl[q.id] || (C.gl[q.id] = []); L[q.l - 1] = q.pick; toast(G.WEAPON_BY_ID[q.id].name + ': ' + G.GUNUP[q.l - 1][q.pick][0].toLowerCase() + ' fitted. It is ready when you close this.', 4); if (F.ui && F.uiOpen) F.ui.rearm = true; else F.rearm(); }
    else if (q.what === 'mend') { C.arc = F.ARMOR[C.gear.ar]; toast('Your armor is as good as new.', 3); }
    else { C.gear[q.what] = q.l; if (q.what === 'ar') C.arc = F.ARMOR[q.l]; if (q.what === 'bl') { F.bandages++; F.nades++; } F.perks.packFit(); F.perks.apply(); F.ctl.load = F.carryKg(); toast(GEAR[q.what].n + ': ' + GEAR[q.what].L[q.l - 1][0].toLowerCase() + '. Yours in every game.', 4); }
    F.saveChr(); if (G.Audio.ok) G.Audio.clink(F.me.x, F.me.y + 1, F.me.z); if (F.ui) F.ui.refresh();
  }
  N.on('upk', m => { if (N.mode === 'guest' && F.live()) answered(m); });
  const have = L => L.every(q => F.slotsCount(F.isl.stash, q[0]) >= q[1]), spend = L => { if (!have(L)) return false; for (const q of L) F.slotsTake(F.isl.stash, q[0], q[1]); return true; };
  B.papers = () => F.isl.clues.length; B.wall = () => { const n = B.papers(); return n >= 8 ? 3 : n >= 4 ? 2 : n >= 1 ? 1 : 0; };
  const car = i => { const V = F.veh && F.veh.list[i | 0]; return V && !V.burnt ? V : null; };
  // The found safehouse this spot is at (the yard round it counts), or -1.
  B.at = (x, z, r) => F.world.spots.safehouses.findIndex((h, i) => (F.safeMask & (1 << i)) && Math.hypot(h.x - x, h.z - z) < (r || 40));

  // What is asked of the host.
  F.baseOp = function (m, from, who, e) {
    const s = S();
    switch (m[0]) {
      case 'bup': {                                                 // build the next level
        const U = UP[m[1]], n = U ? s.up[m[1]] : 3; if (!U || n >= 3 || s.f[U.f].s !== 2) return false;
        if (!spend(U.L[n][1])) { F.give(from, [], 'The stash does not hold enough for that.'); return false; }
        s.up[m[1]]++; tellAll(who + (n ? ' improved the ' + U.n.toLowerCase() + ': level ' + (n + 1) + '. ' : ' built the ' + U.n.toLowerCase() + '. ' + EVERY(m[1]) + ' ') + U.L[n][0], true); return true;
      }
      case 'bmk': {                                                 // make something, or break it down
        const R = MAKE[m[1] | 0]; if (!R || s.up.wb < R[0]) return false; let n = clamp(m[2] | 0, 1, 10), k = 0, free = 0; const tk = !R[3] && F.perks.has(F.byId(from), 'tinker'); while (k < n && (tk && have(R[1]) && Math.random() < 1 / 6 ? ++free : spend(R[1]))) k++;
        if (!k) { F.give(from, [], 'The stash does not hold enough for that.'); return false; }
        const out = R[2].map(q => [q[0], q[1] * k]); if (R[3]) { for (const q of out) { const left = F.slotsAdd(F.isl.stash, F.stashSize(), q[0], q[1]); if (left) F.give(from, [[q[0], left]], 'The stash is full.'); } } else { F.give(from, out, 'Made: ' + F.itemsText(out) + '.' + (free ? ' ' + (free > 1 ? free + ' of them' : 'One') + ' used nothing up.' : '')); F.perks.give(4 * k, 'Made something', from); }
        return true;
      }
      case 'upg': {                                                 // (0.23) someone's own gun or gear made better: the stash pays, their machine does the rest
        const l = m[2] | 0, p = priceOf(m[1], l), ok = !!p && s.up.wb >= (m[1] === 'mend' ? 1 : l) && spend(p[0]), r = [m[1], l, ok ? 1 : 0];
        if (ok && m[1] !== 'mend') F.perks.give(10 * l, 'Workbench', from); if (from === N.me) answered(r); else N.sendTo(from, 'upk', r); return ok;
      }
      case 'btk': {                                                 // fuel cans into the store (already out of the pack), or out
        const n = m[1] | 0; if (s.up.gr < 2 || !n) { if (n > 0) F.give(from, [['fuel', n]]); return false; }
        if (n > 0) { const k = Math.min(n, TANK - s.tank); s.tank += k; if (k < n) F.give(from, [['fuel', n - k]], 'The fuel store is full.'); } else { const k = Math.min(-n, s.tank); if (!k) return false; s.tank -= k; F.give(from, [['fuel', k]]); }
        return true;
      }
      case 'bjk': {                                                 // the same for the store at the jetty
        const n = m[1] | 0, r = F.rides.s(); if (s.up.jt < 2 || !n) { if (n > 0) F.give(from, [['fuel', n]]); return false; }
        if (n > 0) { const k = Math.min(n, TANK - r.tk); r.tk += k; if (k < n) F.give(from, [['fuel', n - k]], 'The fuel store is full.'); } else { const k = Math.min(-n, r.tk); if (!k) return false; r.tk -= k; F.give(from, [['fuel', k]]); }
        return true;
      }
      case 'bbk': {                                                 // bring a lost one back: [which, safehouse]
        const V = F.veh && F.veh.list[m[1] | 0]; if (!V || shop(V) < 1) return false; const boat = !!V.def.boat, pl = boat ? B.docks().find(d => d.i === (m[2] | 0)) : (F.safeMask & (1 << (m[2] | 0))) ? F.world.spots.safehouses[m[2] | 0] : null; if (!pl) return false;
        const q = B.lost(boat, pl.x, pl.z).find(q => q.V === V); if (!q) { F.give(from, [], 'It cannot be fetched just now.'); return false; } if (cans(boat) < q.n) { F.give(from, [], 'There is not enough fuel in the store and the stash for that.'); return false; }
        if (!bring(V, boat, pl)) { F.give(from, [], 'There is no room for it here. Move something first.'); return false; }
        let n = q.n; if (boat) { const k = Math.min(n, F.rides.s().tk); F.rides.s().tk -= k; n -= k; } else { const k = Math.min(n, s.tank); s.tank -= k; n -= k; } if (n) F.slotsTake(F.isl.stash, 'fuel', n);
        tellAll(who + ' had a lost ' + F.carName(V) + ' brought back to the ' + F.world.spots.safehouses[m[2] | 0].name + '. It took ' + q.n + (q.n > 1 ? ' cans' : ' can') + ' of fuel.'); return true;
      }
      case 'bfp': {                                                 // (0.17) poured from the fuel store while F is held: one store can at a time
        const V = car(m[1]), bt = V && V.def.boat, r = F.rides.s(); if (!V || V.burnt || shop(V) < 2 || !atShop(V)) return false;
        let n = Math.max(0, Math.min(8, +m[2] || 0)), took = false;
        while (n > 0.001 && V.fuel < 100) { if (!(V.stPart > 0)) { if ((bt ? r.tk : s.tank) <= 0) break; if (bt) r.tk--; else s.tank--; V.stPart = 45; took = true; } const k = Math.min(n, V.stPart, 100 - V.fuel); V.fuel += k; V.stPart -= k; n -= k; }
        return took;
      }
      case 'bfl': { const V = car(m[1]), bt = V && V.def.boat, r = F.rides.s(); if (!V || shop(V) < 2 || !atShop(V)) return false; let k = 0; while ((bt ? r.tk : s.tank) > 0 && V.fuel < 96) { if (bt) r.tk--; else s.tank--; V.fuel = Math.min(100, V.fuel + 45); k++; } if (k) F.give(from, [], 'Filled up from the store: ' + k + (k > 1 ? ' cans.' : ' can.')); return !!k; }
      case 'bcr': {                                                 // make a car better
        const V = car(m[1]), U = V && carUps(V).find(q => q[0] === (m[2] | 0)); if (!V || !U || shop(V) < 3 || (V.up & U[0]) || !atShop(V)) return false;
        if (!spend(U[3])) { F.give(from, [], 'The stash does not hold enough for that.'); return false; }
        V.up |= U[0]; tellAll(who + ' fitted ' + U[1].toLowerCase() + ' to a ' + F.carName(V) + '.'); return true;
      }
      case 'bst': {                                                 // set a tool out (already out of the pack)
        if (!/^(wire|snare|noise)$/.test(m[1])) return false;
        if (s.tools.length >= 12) { F.give(from, [[m[1], 1]], 'The squad has twelve of these set out already. Pick one up first.'); return false; }
        s.tools.push({ id: s.n++, k: m[1], x: +m[2], y: +m[3], z: +m[4], yaw: +m[5] || 0, s: 0, own: who }); return true;
      }
      case 'btu': { const i = s.tools.findIndex(t => t.id === (m[1] | 0)); if (i < 0) return false; const t = s.tools[i]; s.tools.splice(i, 1); F.give(from, [[t.k, 1]], 'Picked up: ' + IT[t.k].n.toLowerCase() + '.'); return true; }
      case 'bng': { const t = s.tools.find(t => t.id === (m[1] | 0)); if (!t || t.k !== 'noise' || t.s) return false; t.s = 1; t.at = F.clock + 10; return true; }
      default: return false;
    }
  };
  const tellAll = (t, b) => F.tellAll(t, b);

  // ---------------------------------------------------------------- tools the squad sets out
  const NAME = { wire: 'the tripwire alarm', snare: 'the snare', noise: 'the noise-maker' };
  F.setTool = function (id) {
    const me = F.me, w = F.world; if (!IT[id] || !IT[id].tool || F.packCount(id) < 1) return;
    const x = me.x + Math.sin(me.yaw) * 1.3, z = me.z - Math.cos(me.yaw) * 1.3, y = w.floorAt(x, z, me.y + 0.6);
    if (Math.abs(y - me.y) > 0.9 || w.waterAt(x, z) > y - 0.05 || F.safeAt(x, z) >= 0 || F.blocked(x, z, y + 0.2, y + 0.9, 0.2)) { toast('There is no room for it there.', 2.5); return; }
    if (S().tools.length >= 12) { toast('The squad has twelve of these set out already. Pick one up first.', 3.5); return; }
    if (F.packTake(id, 1)) { F.op(['bst', id, Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100, Math.round(me.yaw * 100) / 100]); toast(IT[id].set, 5); if (G.Audio.ok) G.Audio.clink(x, y, z); }
  };
  const way = (x, z) => { const me = F.me, d = Math.hypot(x - me.x, z - me.z), a = Math.atan2(x - me.x, -(z - me.z)), k = Math.round(a / 0.7854 + 8) % 8; return (d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1) + ' km') + ' ' + ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][k] + ' of you'; };
  function wireRang(x, z) { B.ping = { x, z, until: F.clock + 40 }; toast('A tripwire alarm has gone off, ' + way(x, z) + '.', 6); line('A tripwire alarm has gone off, ' + way(x, z) + '. Someone has walked into it.'); if (G.Audio.ok) G.Audio.ui(); if (F.mapDirty) F.mapDirty(); }
  N.on('bwr', m => { if (N.mode === 'guest' && F.live() && m) wireRang(+m[0], +m[1]); });
  let toolT = 0, ringT = 0;
  function tools(dt) {
    const s = S(), foes = F.foes; let ch = false;
    if ((ringT -= dt) <= 0) { ringT = 0.45; for (const t of s.tools) if (t.k === 'noise' && t.s === 2 && Math.hypot(t.x - F.me.x, t.z - F.me.z) < 220 && G.Audio.ok) G.Audio.clink(t.x, t.y + 0.3, t.z); }
    if (!auth() || (toolT -= dt) > 0) return; toolT = 0.1;
    for (const t of s.tools) {
      if (t.k === 'noise') {
        if (t.s === 1 && F.clock >= t.at) { t.s = 2; t.at = F.clock + 25; t.nx = 0; ch = true; } else if (t.s === 2) { if (F.clock >= t.nx) { t.nx = F.clock + 2; foes.noise(t.x, t.z, 240); } if (F.clock >= t.at) { t.s = 0; ch = true; } }
        continue;
      }
      if (t.s) continue; const c = Math.cos(t.yaw), n = Math.sin(t.yaw);
      for (const e of foes.list) {
        if (!e.alive || e.kind || e.cop || e.riding || e.elev || Math.abs(e.x - t.x) > 2.4 || Math.abs(e.z - t.z) > 2.4 || Math.abs(e.y - t.y) > 1.5) continue; const dx = e.x - t.x, dz = e.z - t.z, a = dx * c + dz * n, b = -dx * n + dz * c;
        if (t.k === 'snare' ? Math.hypot(dx, dz) > 0.95 : Math.abs(a) > 1.9 || Math.abs(b) > 0.6) continue;
        t.s = 1; ch = true; if (t.k === 'snare') { e.grabT = 9; e.hp = Math.max(8, e.hp - 12); foes.emit({ t: 'shout', x: e.x, y: e.y + 1.6, z: e.z }); tellAll('Someone is caught in ' + t.own + '\'s snare.'); } else { wireRang(t.x, t.z); N.send('bwr', [t.x, t.z]); } break;
      }
    }
    if (ch) F.islChanged();
  }

  // ---------------------------------------------------------------- the cars that are looked after
  const V0 = F.facVehicles;
  F.facVehicles = function (veh) {
    V0(veh);
    for (const V of veh.list) V.up = 0;
    // tougher tires and armor plate
    const dm = veh.damage.bind(veh);
    veh.damage = function (V, dmg, p, age, hx, hy, hz, av) {
      const up = V.up | 0; if (!up) return dm(V, dmg, p, age, hx, hy, hz, av);
      const fl = up & 1 ? (V.flats || []).slice() : null, n = V.nflat, pl = V.pull, r = dm(V, up & 2 ? dmg * 0.5 : dmg, p, age, hx, hy, hz, av);
      if (fl && (V.nflat | 0) > (n | 0) && Math.random() < 0.66) { V.flats = fl; V.nflat = n; V.pull = pl; } return r;
    };
  };
  const rested0 = X.rested;
  X.rested = function () {
    rested0(); const s = S(); if (!auth() || !F.me) return; const i = B.at(F.me.x, F.me.z, 45); if (i < 0) return; const h = F.world.spots.safehouses[i], dk = s.up.jt >= 1 && B.docks().find(d => d.i === i); let n = 0, nb = 0;
    if (dk) { for (const V of F.veh.list) if (V.def.boat && !V.burnt && V.occ[0] !== -2 && Math.hypot(V.x - dk.hx, V.z - dk.hz) < 42) { if (V.hp < V.def.hp || V.eng < 1 || V.leak > 0) nb++; V.hp = V.def.hp; V.eng = 1; V.fire = 0; F.veh.mendParts(V); } if (nb) tellAll('The jetty: ' + (nb > 1 ? nb + ' boats were' : 'a boat was') + ' mended while the squad rested.'); }
    if (s.up.gr < 1) return;
    for (const V of F.veh.list) { if (V.burnt || V.def.boat || Math.hypot(V.x - h.x, V.z - h.z) > 45 || V.occ[0] === -2) continue; if (V.hp < V.def.hp || V.nflat || (V.eng !== undefined && V.eng < 1) || F.carBroken(V).length) n++; V.hp = V.def.hp; V.eng = 1; V.fire = 0; V.flats = []; V.nflat = 0; V.pull = 0; F.veh.mendParts(V); }
    if (n) tellAll('The garage: ' + (n > 1 ? n + ' cars were' : 'a car was') + ' mended while the squad rested.');
  };

  // ---------------------------------------------------------------- the radio room
  const TALK = {
    s: ['"...two boats Thursday if the swell drops."', '"Tell the harbor we are short of fuel again. He does not want to hear it."', '"Who left the lamp on? Halloran will have your hide."', '"The old woman in Keld still will not sell."', '"Leave the crates with the red mark alone. They are not ours."', '"Nobody goes near the wire. Not for any money."', '"If you see soldiers, the new ones, you run. Then you call it in."', '"He pays in dollars. I have not seen a dollar shop on this rock."'],
    g: ['"Base, post four. Nothing to report." "Say again?" "Nothing. As ever."', '"The flag goes up at six, whoever is watching."', '"We were told the spring. I have stopped asking which."', '"The lights in the Area stay on. That is the order. That is the whole order."', '"Ration count is short by two. Again."', '"Do not answer it if it calls you by name. Log it and change the frequency."', '"Relief? There is no relief. There is us."'],
    e: ['Under the static, very faint, a voice reads out six numbers, stops, and starts again.', 'A voice, hardly there: "...anyone on this net... this is Echo... do not come to the..." Then nothing.', 'For a moment the set goes quite silent. Then, close and clear: "I can hear you." Then the static again.', 'Very faint: "Harrow, Harrow, this is Echo. Day... I have lost the day."', 'A man\'s voice, worn out: "Echo. Still here. Still the same room."']
  };
  let talkT = 240, talkN = -1;
  function voices(dt) {
    if (S().up.rd < 3 || (talkT -= dt) > 0) return; talkT = 260 + Math.random() * 240; const r = Math.random(); let t = '';
    if (r < 0.14) t = 'The radio room: ' + pick(TALK.e);
    else if (r < 0.5) {                                              // something true, and of use
      const L = H().map((f, k) => k).filter(k => !H()[k].noStock), k = pick(L), f = H()[k], M = (X.men[k] || []).filter(e => e.alive).length, g = X.side(k), nm = X.placeName(f);
      t = 'The radio room, ' + (g ? 'the garrison' : 'the smugglers') + ': ' + (X.empty(k) ? '"Nobody is answering at ' + nm + '."' : M <= 3 ? '"Only ' + (M > 1 ? M + ' of us' : 'me') + ' left at ' + nm + '. Send someone."' : '"' + M + ' at ' + nm + ', all awake. More or less."');
    } else { const g = Math.random() < 0.5, L = g ? TALK.g : TALK.s; let i = (Math.random() * L.length) | 0; if (i === talkN) i = (i + 1) % L.length; talkN = i; t = 'The radio room, ' + (g ? 'the garrison' : 'the smugglers') + ': ' + L[i]; }
    B.said = t; tellAll(t);
  }
  B.voice = () => { talkT = 0; voices(0); };                         // (for the test scripts)

  F.baseTick = function (dt) { tools(dt); if (auth()) voices(dt); if (B.ping && F.clock > B.ping.until) { B.ping = null; if (F.mapDirty) F.mapDirty(); } };

  // ---------------------------------------------------------------- on the map
  F.baseMap = function (g, MX, MZ, label, ring) {
    const s = S(), COL = ['#e0a050', '#7fb0d8'];
    if (s.up.rd >= 2) {
      H().forEach((f, k) => { const x = MX(f.x), z = MZ(f.z), e = X.empty(k); g.fillStyle = e ? '#8f8a76' : COL[X.side(k)]; g.strokeStyle = '#0c0d0a'; g.lineWidth = 1; g.beginPath(); g.arc(x, z, 4.5, 0, 6.3); g.fill(); g.stroke(); });
      const near = (x, z) => B.at(x, z, 1500) >= 0, mark = (x, z, side, n) => { const a = MX(x), b = MZ(z); g.fillStyle = COL[side]; g.beginPath(); g.moveTo(a, b - 6); g.lineTo(a + 6, b); g.lineTo(a, b + 6); g.lineTo(a - 6, b); g.fill(); if (F.mapZoom > 1) label(a, b, n, COL[side]); };
      for (const e of F.foes.list) if (e.alive && e.role === 'patrol' && !e.lead && !e.riding && e.fac === 1 && e.route && near(e.x, e.z)) mark(e.x, e.z, 1, 'PATROL');
      X.tv.forEach(V => { if (V && V.occ[0] === -2 && !V.burnt && near(V.x, V.z)) mark(V.x, V.z, V.def.id === 'pickup' ? 0 : 1, 'TRUCK'); });
    }
    g.strokeStyle = '#a8c890'; g.lineWidth = 1.5; for (const t of s.tools) { const x = MX(t.x), z = MZ(t.z); g.strokeStyle = t.s ? '#e07a50' : '#a8c890'; g.strokeRect(x - 3, z - 3, 6, 6); }
    if (B.ping) { ring(B.ping.x, B.ping.z, 60, '#e05040', 1); label(MX(B.ping.x), MZ(B.ping.z), 'TRIPWIRE', '#e05040'); }
  };

  // ---------------------------------------------------------------- where it all is at each safehouse
  // Two boards hang on the inside walls of each hut; the bench, the mast and the hoist stand in the yard.
  const PL = () => {
    if (B.pl && B.plW === F.world) return B.pl; if (!F.loot.ready) return null; B.plW = F.world; const w = F.world;
    return (B.pl = w.spots.safehouses.map((s, i) => {
      const c = Math.cos(s.yaw || 0), si = Math.sin(s.yaw || 0), fy = w.floorAt(s.x, s.z, w.heightAt(s.x, s.z) + 1.5), st = F.loot.stash[i], C = [];
      for (const [ux, uz, nx, nz, half, off] of [[1, 0, 0, 1, s.w / 2, s.d / 2], [1, 0, 0, -1, s.w / 2, s.d / 2], [0, 1, 1, 0, s.d / 2, s.w / 2], [0, 1, -1, 0, s.d / 2, s.w / 2]]) for (let t = -half + 0.95; t <= half - 0.95; t += 0.25) {
        const at = (k, ins) => { const a = ux * (t + k) - nx * (off - ins), b = uz * (t + k) - nz * (off - ins); return [s.x + a * c - b * si, s.z + a * si + b * c]; };
        let face = -1; for (let ins = 1.1; ins > -0.1 && face < 0; ins -= 0.02) { const q = at(0, ins); if (F.blocked(q[0], q[1], fy + 1.25, fy + 1.9, 0.005)) face = ins + 0.02; }
        if (face < 0 || face > 0.5) continue;                        // (a cupboard, or no wall at all)
        if (![-0.6, -0.3, 0, 0.3, 0.6].every(k => [1.2, 1.5, 1.85].every(h => { const q = at(k, face - 0.05), r = at(k, face + 0.04); return F.blocked(q[0], q[1], fy + h, fy + h + 0.02, 0.005) && !F.blocked(r[0], r[1], fy + h, fy + h + 0.02, 0.005); }))) continue;
        const p = at(0, face), f = at(0, face + 0.65), wx = nx * c - nz * si, wz = nx * si + nz * c, room = Math.abs(w.floorAt(f[0], f[1], fy + 1.2) - fy) < 0.1 && !F.blocked(f[0], f[1], fy + 0.06, fy + 1.1, 0.3);
        C.push({ x: p[0], y: fy, z: p[1], yaw: Math.atan2(wx, -wz), room, ds: Math.hypot(p[0] - st.x, p[1] - st.z), dd: Math.hypot(p[0] - s.door.x, p[1] - s.door.z) });
      }
      const best = (L, sc) => L.slice().sort((a, b) => sc(b) - sc(a))[0] || null, ok = C.filter(q => q.ds > 1.35), job = best(ok, q => (q.room ? 10 : 0) - q.dd), ev = job && best(ok.filter(q => Math.hypot(q.x - job.x, q.z - job.z) > 1.7), q => (q.room ? 10 : 0) + Math.min(3, q.ds));
      const yard = []; for (const r0 of [4.6, 5.6, 6.4]) { let q = null; for (let k = 0; k < 12 && !q; k++) { const p = F.freeSpot(s.x, s.z, r0, r0 + 7, G.hashStr('yard' + i + ':' + r0 + ':' + k) ^ w.seed, 1.15); if (p && yard.every(o => Math.hypot(o.x - p.x, o.z - p.z) > 3.4) && (w.spots.cars || []).every(o => Math.hypot(o.x - p.x, o.z - p.z) > 5) && Math.hypot(p.x - s.door.x, p.z - s.door.z) > 2.6 && s.spawns.every(o => Math.hypot(o.x - p.x, o.z - p.z) > 1.7)) q = p; } if (q) { q.yaw = Math.atan2(s.x - q.x, -(s.z - q.z)) + Math.PI; yard.push(q); } else yard.push({ x: 0, y: -99, z: 0, yaw: 0 }); }
      return { job, ev, wb: yard[0], rd: yard[1], gr: yard[2] };
    }));
  };
  B.places = PL;
  F.baseInteract = function (dt, f, held, near, hold) {
    const me = F.me, s = S(), L = PL(); if (!L) return false;
    const i = B.at(me.x, me.z, 20);
    if (i >= 0) {
      const p = L[i], fx = Math.sin(me.yaw), fz = -Math.cos(me.yaw), see = (o, r) => { if (!o || !near(o, r)) return 0; const dx = o.x - me.x, dz = o.z - me.z, d = Math.hypot(dx, dz); return d < 0.5 || (dx * fx + dz * fz) / d > 0.5 ? r - d + 0.01 : 0; };
      const O = [[see(p.job, 1.9), 'jobs', '<b>F</b> read the job board' + (s.on.some(j => j.to < 0 && J.inHand(j)) ? '   (work to hand in)' : '')], [see(p.ev, 1.9), 'ev', '<b>F</b> look at the evidence wall'], [s.up.wb ? see(p.wb, 2.3) : 0, 'wb', '<b>F</b> use the workbench'], [s.up.rd ? see(p.rd, 2.2) : 0, 'up', '<b>F</b> listen in at the radio'], [s.up.gr ? see(p.gr, 2.3) : 0, 'gr', '<b>F</b> see to the cars']].filter(q => q[0] > 0).sort((a, b) => b[0] - a[0])[0];
      if (O) { const st = F.loot.stash[i], ds = Math.hypot(st.x - me.x, st.z - me.z), dx = st.x - me.x, dz = st.z - me.z; if (ds < 2 && (dx * fx + dz * fz) / (ds || 1) > 0.93) return false; F.prompt = O[2]; if (f) F.ui.open('stash', 0, O[1]); return true; }
    }
    if (s.up.jt) for (const d of B.docks()) if (near(d, 2.4)) { F.prompt = '<b>F</b> see to the boats'; if (f) F.ui.open('jetty', d.i, 'jt'); return true; }
    for (const t of s.tools) {
      if (!near(t, 1.7)) continue;
      if (t.k === 'noise' && !t.s) { F.prompt = '<b>F</b> set the noise-maker going (it rings after ten seconds)   Hold <b>F</b> to pick it up'; if (held) { if (hold('tl' + t.id, 0.9, dt, held)) F.op(['btu', t.id]); else B.tap = t.id; } else { if (B.tap === t.id) F.op(['bng', t.id]); B.tap = 0; hold('tl' + t.id, 0.9, dt, false); } return true; }
      if (t.k === 'noise') { F.prompt = t.s === 1 ? 'It is about to ring. Get away from it!' : 'Hold <b>F</b> to stop it and pick it up'; if (t.s === 2 && hold('tl' + t.id, 0.9, dt, held)) F.op(['btu', t.id]); return true; }
      F.prompt = 'Hold <b>F</b> to pick up ' + NAME[t.k] + (t.s ? '   (it has gone off)' : ''); if (hold('tl' + t.id, 0.9, dt, held)) F.op(['btu', t.id]); return true;
    }
    B.tap = 0; return false;
  };
  F.baseSpots = PL;
  F.basePush = function (push) { const s = S(), L = PL(); if (s.up.jt) for (const d of B.docks()) push(d, 0.9); const i = L && F.me ? B.at(F.me.x, F.me.z, 20) : -1; if (i < 0) return; const p = L[i]; if (s.up.wb) push(p.wb, 0.95); if (s.up.rd) push(p.rd, 0.6); if (s.up.gr) push(p.gr, 0.95); };

  // ---------------------------------------------------------------- drawing
  const WOOD = [122, 96, 62], WDK = [84, 64, 42], OLV = [78, 88, 62], DK = [40, 42, 38], PALE = [224, 220, 204], RED = [176, 48, 38], STL = [98, 102, 104], CORK = [166, 128, 84], mk = fn => { const m = new G.Parts(); fn(m); return m; }; let M = null;
  const notes = (m, L) => { for (const q of L) { m.box(q[0], q[1], 0.032, q[2], q[3], 0.003, q[4] || PALE); m.box(q[0], q[1] + q[3] - 0.015, 0.038, 0.009, 0.009, 0.005, RED); } };
  const models = () => M || (M = {
    job: mk(m => { m.box(0, 1.55, 0.014, 0.6, 0.36, 0.014, CORK); for (const s of [-1, 1]) { m.box(s * 0.6, 1.55, 0.016, 0.022, 0.38, 0.018, WDK); m.box(0, 1.55 + s * 0.37, 0.016, 0.62, 0.022, 0.018, WDK); } notes(m, [[-0.4, 1.66, 0.1, 0.13], [-0.14, 1.7, 0.09, 0.11, [214, 206, 170]], [0.14, 1.64, 0.11, 0.15], [0.42, 1.7, 0.09, 0.1, [200, 210, 190]], [-0.36, 1.35, 0.12, 0.09, [214, 206, 170]], [0.02, 1.34, 0.09, 0.09], [0.36, 1.38, 0.12, 0.13, [226, 214, 180]]]); }),
    ev0: mk(m => { m.box(0, 1.55, 0.014, 0.6, 0.38, 0.014, [104, 112, 96]); for (const s of [-1, 1]) { m.box(s * 0.6, 1.55, 0.016, 0.022, 0.4, 0.018, WDK); m.box(0, 1.55 + s * 0.39, 0.016, 0.62, 0.022, 0.018, WDK); } m.box(0, 1.57, 0.03, 0.26, 0.2, 0.002, [150, 170, 168]); m.box(0.03, 1.58, 0.0325, 0.12, 0.09, 0.0015, [150, 150, 104]); }),
    bench: mk(m => { m.box(0, 0.86, 0, 0.95, 0.04, 0.36, WOOD); for (const a of [-0.85, 0.85]) for (const b of [-0.28, 0.28]) m.box(a, 0.41, b, 0.05, 0.41, 0.05, WDK); m.box(0, 0.3, 0, 0.85, 0.025, 0.3, WDK); m.box(-0.2, 1.3, -0.33, 0.7, 0.4, 0.02, WDK); for (let i = 0; i < 5; i++) { m.box(-0.7 + i * 0.22, 1.4, -0.3, 0.02, 0.14, 0.012, STL); m.box(-0.7 + i * 0.22, 1.22, -0.3, 0.025, 0.06, 0.018, i % 2 ? RED : [58, 84, 110]); } m.box(0.66, 0.97, 0.12, 0.1, 0.07, 0.13, STL); m.box(0.66, 1.03, 0.28, 0.12, 0.05, 0.025, STL); m.seg(0.52, 0.97, 0.33, 0.8, 0.97, 0.33, 0.012, 0.012, DK); m.box(-0.5, 0.94, 0.08, 0.2, 0.05, 0.11, [58, 84, 110]); m.box(0.1, 0.92, 0.12, 0.13, 0.02, 0.02, WOOD); m.box(0.24, 0.93, 0.12, 0.03, 0.03, 0.07, STL); m.box(-0.3, 0.46, 0, 0.3, 0.14, 0.2, OLV); }),
    mast: mk(m => { m.box(0, 0.42, 0, 0.42, 0.03, 0.28, WOOD); for (const a of [-0.36, 0.36]) for (const b of [-0.22, 0.22]) m.box(a, 0.2, b, 0.035, 0.2, 0.035, WDK); m.box(-0.06, 0.63, 0, 0.26, 0.18, 0.17, OLV); m.box(-0.12, 0.66, 0.174, 0.14, 0.1, 0.005, [52, 60, 44]); for (const a of [-0.2, -0.11, -0.02]) m.box(a, 0.68, 0.184, 0.022, 0.022, 0.01, PALE); m.box(0.1, 0.63, 0.175, 0.05, 0.05, 0.005, DK); m.seg(0.28, 0.47, 0.1, 0.34, 0.47, -0.08, 0.03, 0.03, DK); m.seg(0.36, 0, -0.34, 0.36, 5.4, -0.34, 0.03, 0.02, STL); for (const y of [3.4, 4.2, 5.0]) m.seg(-0.2 + (y - 3.4) * 0.2, y, -0.34, 0.92 - (y - 3.4) * 0.2, y, -0.34, 0.012, 0.012, STL); for (const q of [[1.4, -1.1], [-0.9, -1.0], [0.4, 1.0]]) m.seg(0.36, 4.0, -0.34, q[0], 0.02, q[1] - 0.2, 0.006, 0.006, DK); m.seg(0.2, 0.7, -0.15, 0.36, 1.2, -0.34, 0.01, 0.01, DK); }),
    hoist: mk(m => { for (const s of [-1, 1]) { m.seg(s * 0.75, 0.04, 0.65, 0, 2.2, 0, 0.045, 0.045, [190, 150, 40]); m.seg(s * 0.75, 0.04, -0.65, 0, 2.2, 0, 0.045, 0.045, [190, 150, 40]); } m.box(0, 2.0, 0, 0.1, 0.14, 0.1, DK); m.seg(0, 1.9, 0, 0, 1.15, 0, 0.014, 0.014, STL); m.box(0, 0.95, 0, 0.26, 0.2, 0.2, STL); m.box(0, 1.17, 0, 0.14, 0.05, 0.12, DK); m.seg(-0.26, 0.98, 0, -0.34, 0.98, 0, 0.1, 0.1, DK); }),
    drum: mk(m => { for (const q of [[1.15, 0.3], [1.15, -0.35]]) { m.box(q[0], 0.45, q[1], 0.27, 0.45, 0.27, [66, 82, 96]); m.box(q[0], 0.6, q[1], 0.28, 0.015, 0.28, DK); m.box(q[0], 0.3, q[1], 0.28, 0.015, 0.28, DK); } }),
    winch: mk(m => { for (const s of [-1, 1]) { m.box(s * 0.5, 0.45, 0, 0.06, 0.45, 0.3, [66, 82, 96]); m.seg(s * 0.5, 0.1, 0.3, s * 0.5, 0.75, -0.1, 0.04, 0.04, DK); } for (let a = 0; a < 6; a++) m.box(0, 0.62 + Math.sin(a * 1.047) * 0.13, Math.cos(a * 1.047) * 0.13, 0.44, 0.07, 0.07, a % 2 ? [150, 140, 110] : [134, 124, 96]); m.box(0.6, 0.62, 0, 0.05, 0.05, 0.05, DK); m.seg(0.64, 0.62, 0, 0.64, 0.92, 0, 0.02, 0.02, STL); m.seg(0.64, 0.92, 0, 0.8, 0.92, 0, 0.02, 0.02, STL); m.box(0, 0.04, 0, 0.62, 0.04, 0.45, WDK); }),
    wire: mk(m => { for (const s of [-1, 1]) m.box(s * 1.8, 0.2, 0, 0.018, 0.2, 0.018, WDK); m.seg(-1.8, 0.24, 0, 1.8, 0.24, 0, 0.004, 0.004, [150, 150, 140]); m.box(1.8, 0.34, 0, 0.05, 0.06, 0.04, OLV); }),
    wireD: mk(m => { for (const s of [-1, 1]) m.box(s * 1.8, 0.2, 0, 0.018, 0.2, 0.018, WDK); m.seg(-1.8, 0.24, 0, 0, 0.01, 0.3, 0.004, 0.004, [150, 150, 140]); m.box(1.8, 0.34, 0, 0.05, 0.06, 0.04, RED); }),
    snare: mk(m => { m.box(0.32, 0.5, 0, 0.02, 0.5, 0.02, WDK); m.box(0.16, 0.98, 0, 0.17, 0.012, 0.012, WDK); m.box(0, 0.5, 0, 0.005, 0.48, 0.005, STL); for (const q of [[0, 0.16], [0, -0.16], [0.16, 0], [-0.16, 0]]) m.box(q[0], 0.025, q[1], q[0] ? 0.01 : 0.17, 0.01, q[0] ? 0.17 : 0.01, STL); }),
    snareD: mk(m => { m.box(0.32, 0.5, 0, 0.02, 0.5, 0.02, WDK); m.seg(0.32, 0.98, 0, 0.5, 0.2, 0.1, 0.005, 0.005, STL); }),
    noise: mk(m => { m.box(0, 0.1, 0, 0.12, 0.1, 0.08, OLV); m.box(0, 0.12, 0.083, 0.06, 0.06, 0.005, PALE); for (const s of [-1, 1]) m.box(s * 0.06, 0.23, 0, 0.045, 0.035, 0.045, [190, 160, 70]); m.box(0, 0.25, 0, 0.012, 0.03, 0.012, DK); }),
    plates: {}
  });
  const plate = d => M.plates[d.id] || (M.plates[d.id] = mk(m => { const x = d.wid / 2 + 0.02, y = d.id === 'truck' ? 1.15 : 0.82; for (const s of [-1, 1]) { m.box(s * x, y, -0.15, 0.025, 0.24, d.len * 0.18, STL); for (const a of [-0.6, 0, 0.5]) m.box(s * (x + 0.03), y + 0.18, a, 0.008, 0.02, 0.02, DK); } }));
  // The evidence wall in the hut fills up with the papers found.
  const evM = {}; const PIN = [[-0.44, 1.8], [-0.22, 1.83], [0.02, 1.84], [0.26, 1.82], [0.47, 1.78], [-0.46, 1.55], [0.46, 1.55], [-0.44, 1.31], [-0.24, 1.27], [0, 1.26], [0.22, 1.27], [0.44, 1.31], [-0.32, 1.42], [-0.44, 1.68], [0.3, 1.42], [0.46, 1.43], [-0.12, 1.5], [0.12, 1.5], [0, 1.64], [-0.3, 1.66], [0.3, 1.66]];
  while (PIN.length < F.CLUES.length) PIN.push([((PIN.length * 0.37) % 0.9) - 0.45, 1.3 + ((PIN.length * 0.23) % 0.5)]);       // (any paper added later still gets a place on the wall)
  const evModel = L => { const k = L.join(','); if (evM.k !== k) { evM.k = k; evM.m = mk(m => { notes(m, L.map(c => [PIN[c][0], PIN[c][1], 0.06, 0.075, c % 3 ? PALE : [214, 206, 170]])); for (let i = 1; i < L.length; i++) { const a = PIN[L[i - 1]], b = PIN[L[i]]; m.seg(a[0], a[1] + 0.06, 0.042, b[0], b[1] + 0.06, 0.042, 0.003, 0.003, RED); } }); } return evM.m; };
  F.writeBase = function (mb, cam, put, nr) {
    const Q = models(), s = S(), L = PL(); if (!L) return;
    L.forEach((p, i) => {
      if (!(F.safeMask & (1 << i)) || !nr(F.world.spots.safehouses[i], 260)) return; const at = (m, o, dy) => { if (o && o.y > -50) put(mb, m, o.x, o.y + (dy || 0), o.z, o.yaw); };
      if (p.job && nr(p.job, 40)) at(Q.job, p.job); if (p.ev && nr(p.ev, 40)) { at(Q.ev0, p.ev); if (F.isl.clues.length) at(evModel(F.isl.clues), p.ev); }
      if (s.up.wb) at(Q.bench, p.wb); if (s.up.rd) at(Q.mast, p.rd); if (s.up.gr) { at(Q.hoist, p.gr); if (s.up.gr >= 2) at(Q.drum, p.gr); }
    });
    if (s.up.jt) for (const d of B.docks()) if (nr(d, 260)) { put(mb, Q.winch, d.x, d.y, d.z, d.yaw); if (s.up.jt >= 2) put(mb, Q.drum, d.x, d.y, d.z, d.yaw); }
    for (const t of s.tools) if (nr(t, 70)) put(mb, Q[t.k + (t.s && t.k !== 'noise' ? 'D' : '')], t.x, t.y, t.z, t.yaw);
    for (const V of F.veh.list) if ((V.up & 2) && !V.burnt && nr(V, 140)) { F.veh.basis(V); plate(V.def).emit(mb, V.x, V.y, V.z, V.r, V.u, V.f); }
  };

  // ---------------------------------------------------------------- the screens
  const cost = L => L.map(q => { const n = F.slotsCount(F.isl.stash, q[0]); return '<span style="color:var(--' + (n >= q[1] ? 'green' : 'red') + ')">' + esc(IT[q[0]].n.toLowerCase() + ' x' + q[1]) + ' (' + n + ')</span>'; }).join(', ');
  // (0.23) the bench's two other pages. lv = the level being looked at, what it costs, and what stands in the way of it
  let sub = 'guns';
  const price = p => cost(p[0]) + (p[1] ? ', <span style="color:var(--' + (F.chr.rp >= p[1] ? 'green' : 'red') + ')">rare parts x' + p[1] + ' (' + F.chr.rp + ')</span>' : '');
  const can = (p, l) => S().up.wb >= l && have(p[0]) && F.chr.rp >= p[1];
  const rare = () => '<div class="note">Rare parts: <span style="color:var(--ink)">' + F.chr.rp + '</span>. They are yours, not the stash\'s. Each of the nine locked supply rooms holds two for every player, once in each world.</div>';
  function gunsHtml() {
    const C = F.chr;
    return '<div class="note">Three levels to a gun, one of two at each. What you pick stays on that gun for good, in every game, along with whatever is fitted at the ARMORY. These are the guns you carry; swap them at the ARMORY to work on another.</div><div class="upg">' + C.carry.map(id => {
      const b = G.WEAPON_BY_ID[id], L = C.gl[id] || [], n = L.length;
      let h = '<div class="job"><div class="jt"><b>' + esc(b.name) + '</b><i>' + (n ? 'level ' + n + ' of 3' : 'as it came') + '</i></div>';
      G.GUNUP.forEach((q, i) => {
        if (i < n) { const u = q[L[i]]; h += '<p style="color:var(--green)">' + (i + 1) + '.  ' + u[0] + ': ' + u[1](b) + '</p>'; return; }
        h += '<p' + (i > n ? ' style="opacity:.55"' : '') + '>' + (i + 1) + '.  ' + q.map(u => u[0] + ' (' + u[1](b) + ')').join('  or  ') + '</p>';
        if (i === n) { const p = GUNCOST[i], ok = C.un || can(p, i + 1); h += '<small>' + (C.un ? 'Free: you used the catch-up code.' : (S().up.wb < i + 1 ? 'Needs a level ' + (i + 1) + ' workbench. ' : '') + 'Takes: ' + price(p)) + '</small><div class="jb">' + q.map((u, k) => '<button data-a="b-gun" data-v="' + id + ':' + (i + 1) + ':' + k + '"' + (ok ? '' : ' disabled') + '>' + u[0].toUpperCase() + '</button>').join('') + '</div>'; }
      });
      return h + '</div>';
    }).join('') + '</div>' + rare();
  }
  function gearHtml() {
    const C = F.chr; let h = '<div class="note">What you wear is yours in every game. The materials come out of the squad\'s stash.</div><div class="upg">';
    for (const k in GEAR) {
      const T = GEAR[k], n = C.gear[k]; h += '<div class="job"><div class="jt"><b>' + T.n + '</b><i>' + (n ? T.L[n - 1][0].toLowerCase() : 'none') + '</i></div>' + T.L.map((q, i) => '<p style="' + (i === n - 1 ? 'color:var(--green)' : i > n ? 'opacity:.55' : '') + '">' + (i + 1) + '.  ' + q[0] + ': ' + q[1] + '</p>').join('');
      if (n < 3) { const p = T.cost[n]; h += '<small>' + (S().up.wb < n + 1 ? 'Needs a level ' + (n + 1) + ' workbench. ' : '') + 'Level ' + (n + 1) + ' takes: ' + price(p) + '</small><div class="jb"><button data-a="b-gear" data-v="' + k + ':' + (n + 1) + '"' + (can(p, n + 1) ? '' : ' disabled') + '>' + (n ? 'IMPROVE IT' : 'MAKE IT') + '</button></div>'; }
      if (k === 'ar' && n) { const full = F.ARMOR[n], worn = C.arc < full - 0.5, m = mendCost(); h += '<small>' + Math.ceil(C.arc / full * 100) + '% left in it.' + (worn ? ' To mend it takes: ' + cost(m) : '') + '</small>' + (worn ? '<div class="jb"><button data-a="b-mend" data-v="' + m[0][1] + '"' + (have(m) ? '' : ' disabled') + '>MEND IT</button></div>' : ''); }
      h += '</div>';
    }
    return h + '</div>' + rare();
  }
  B.html = function (tab) {
    const s = S();
    if (tab === 'up') {
      let h = '<div class="note">Built once, each of these is at every safehouse the squad has found (the jetty at the two by the water). The first level needs one thing found on the island; every level is paid for out of the stash (what is there now is in brackets).</div><div class="upg">';
      for (const k in UP) {
        const U = UP[k], n = s.up[k], got = s.f[U.f].s === 2;
        h += '<div class="job"><div class="jt"><b>' + U.n + '</b><i>' + (n ? 'level ' + n + ' of 3' : 'not built') + '</i></div>' + U.L.map((q, i) => '<p style="' + (i < n ? 'color:var(--green)' : i > n ? 'opacity:.55' : '') + '">' + (i + 1) + '.  ' + esc(q[0]) + '</p>').join('');
        h += n >= 3 ? '<small>Nothing more to add.</small>' : !got ? '<small><em>First find ' + U.need + ', ' + U.at + ', and bring it here.</em></small>' : '<small>Level ' + (n + 1) + ' takes: ' + cost(U.L[n][1]) + '</small><div class="jb"><button data-a="b-up" data-v="' + k + '"' + (have(U.L[n][1]) ? '' : ' disabled') + '>' + (n ? 'IMPROVE IT' : 'BUILD IT') + '</button></div>';
        h += '</div>';
      }
      const n = B.wall(); h += '<div class="job"><div class="jt"><b>Evidence wall</b><i>' + (n ? 'level ' + n + ' of 3' : 'nothing on it') + '</i></div>' + ['The first paper: what has been found is pinned up, and it points to what to look at next.', 'Four papers: it shows where the gaps might be filled.', 'Eight papers: the squad can say what happened here.'].map((t, i) => '<p style="' + (i < n ? 'color:var(--green)' : i > n ? 'opacity:.55' : '') + '">' + (i + 1) + '.  ' + t + '</p>').join('') + '<small>It grows with the papers the squad finds.</small></div></div>';
      if (s.up.rd) { const ev = s.ev && F.absH < s.ev.h1 ? (s.ev.k === 1 ? 'A boat is landing on the shore tonight. It is marked on the map.' : 'A ' + (s.ev.sd ? 'garrison' : 'smuggler') + ' truck is stuck on the road. It is marked on the map.') : 'Nothing out of the way on the shore or the roads.', wx = s.wx && F.absH < s.wx.h1 ? (F.absH < s.wx.h0 ? (s.wx.k === 'fog' ? 'Thick fog' : 'A storm') + ' is on its way.' : (s.wx.k === 'fog' ? 'Thick fog' : 'A storm') + ' lies over the island.') : 'No bad weather coming.'; h += '<h2>OVER THE RADIO</h2><div class="note">' + ev + '<br>' + wx + (B.said ? '<br>' + esc(B.said) : '') + '</div>'; }
      return h;
    }
    if (tab === 'wb') {
      const row = (R, i) => { const ok = have(R[1]), no = s.up.wb < R[0]; return '<div class="trow"' + (no ? ' style="opacity:.5"' : '') + '><span>' + esc(F.itemsText(R[2])) + '</span><small>' + (no ? 'needs a level ' + R[0] + ' workbench' : cost(R[1])) + '</small><button data-a="b-mk" data-v="' + i + ':1"' + (ok && !no ? '' : ' disabled') + '>' + (R[3] ? 'BREAK' : 'MAKE') + '</button><button data-a="b-mk" data-v="' + i + ':5"' + (ok && !no ? '' : ' disabled') + '>x5</button></div>'; };
      const T = '<div class="tabs">' + [['guns', 'YOUR GUNS'], ['gear', 'YOUR GEAR'], ['make', 'MAKE THINGS']].map(q => '<button data-a="b-sub" data-v="' + q[0] + '" class="' + (sub === q[0] ? 'on' : '') + '">' + q[1] + '</button>').join('') + '</div>';
      if (sub === 'guns') return T + gunsHtml(); if (sub === 'gear') return T + gearHtml();
      return T + '<div class="cols"><div><h2>MAKE</h2>' + MAKE.map((R, i) => (R[3] ? '' : row(R, i))).join('') + '</div><div><h2>BREAK DOWN INTO SCRAP</h2>' + MAKE.map((R, i) => (R[3] ? row(R, i) : '')).join('') + '<div class="note">Everything comes out of the squad\'s stash. What you make goes into your pack; scrap goes back into the stash. x5 makes up to five.</div><div class="note">Traps and tools are set out from your pack (Tab): click one and press SET IT OUT. Attachments are fitted at the ARMORY as before.</div></div></div>';
    }
    const ups = V => (shop(V) >= 3 ? carUps(V).map(U => '<p>' + (V.up & U[0] ? '<span style="color:var(--green)">' + U[1].toLowerCase() + ': fitted</span>' : '<button data-a="b-cr" data-v="' + V.id + ':' + U[0] + '"' + (have(U[3]) ? '' : ' disabled') + '>' + U[1] + '</button> <small>' + U[2] + '. Takes ' + cost(U[3]) + '</small>') + '</p>').join('') : '');
    const here = V => '<div class="job"><div class="jt"><b>' + F.carName(V, true) + '</b><i>fuel ' + Math.round(V.fuel) + '%' + (V.nflat ? ', ' + V.nflat + ' flat' : '') + ', ' + Math.round(clamp(V.hp / V.def.hp, 0, 1) * 100) + '% sound</i></div>' + (shop(V) >= 2 ? '<p>Fill up from the store: hold <b>F</b> at the ' + (V.def.boat ? 'side of the boat' : 'back of the ' + F.carName(V)) + '.</p>' : '') + ups(V) + '</div>';
    const lost = (boat, pl, i) => { const L = B.lost(boat, pl.x, pl.z), n = cans(boat); return '<h2>BRING ONE BACK</h2>' + (L.length ? L.slice(0, 8).map(q => '<div class="trow"><span>' + F.carName(q.V, true) + '</span><small>' + (q.V.burnt ? 'wrecked, ' : '') + q.km.toFixed(1) + ' km off</small><button data-a="b-bk" data-v="' + q.V.id + ':' + i + '"' + (n >= q.n ? '' : ' disabled') + '>' + q.n + (q.n > 1 ? ' CANS' : ' CAN') + '</button></div>').join('') + '<div class="note">Paid in fuel, from the store first and then the stash (' + n + ' cans in all). A wreck comes back rough, with a little in the tank.</div>' : '<div class="note">Nothing the squad has driven is lost. What is left far away or wrecked can be fetched from here, paid for in fuel.</div>'); };
    const store = (n, act) => '<h2>FUEL STORE  (' + n + ' of ' + TANK + ' cans)</h2><div class="row"><button data-a="' + act + '" data-v="1"' + (F.packCount('fuel') && n < TANK ? '' : ' disabled') + '>PUT IN A CAN</button><button data-a="' + act + '" data-v="-1"' + (n ? '' : ' disabled') + '>TAKE A CAN</button></div><div class="note">You have ' + F.packCount('fuel') + ' in your pack.</div>';
    if (tab === 'jt') {
      const d = B.docks().find(d => d.i === (F.ui.name === 'jetty' ? F.ui.arg : B.at(F.me.x, F.me.z, 45))); if (!d) return '<div class="note">There is no jetty here. The Jetty Hut has one, and the North Shore Bothy.</div>';
      const L = F.veh.list.filter(V => V.def.boat && !V.burnt && V.occ[0] !== -2 && Math.hypot(V.x - d.hx, V.z - d.hz) < 42);
      return '<div class="cols"><div><h2>BOATS HERE</h2>' + (L.length ? L.map(here).join('') : '<div class="note">No boat at the jetty.</div>') + '</div><div><h2>THE JETTY</h2><div class="note">Boats left here are mended for nothing when the squad rests at this safehouse.' + (s.up.jt >= 3 ? ' They are moored fast, and a storm does them no harm.' : ' A storm knocks about any boat the squad has used and left out.') + '</div>' + (s.up.jt >= 2 ? store(F.rides.s().tk, 'b-jk') : '<div class="note">A level 2 jetty has a fuel store. At level 3 boats are safe in storms and can be made better.</div>') + lost(1, d, d.i) + '</div></div>';
    }
    if (tab === 'gr') {
      const me = F.me, i = B.at(me.x, me.z, 45), hs = i >= 0 ? F.world.spots.safehouses[i] : null, L = hs ? F.veh.list.filter(V => !V.burnt && !V.def.boat && V.occ[0] !== -2 && Math.hypot(V.x - hs.x, V.z - hs.z) < 40) : [];
      let h = '<div class="cols"><div><h2>CARS HERE</h2>';
      h += L.length ? L.map(here).join('') : '<div class="note">No car within forty meters. Park one by the hut.</div>';
      h += '</div><div><h2>THE GARAGE</h2><div class="note">Cars stay wherever the squad leaves them. Those left by a safehouse are mended for nothing when the squad rests there: hull, engine and tires.</div>';
      h += s.up.gr >= 2 ? store(s.tank, 'b-tk') : '<div class="note">A level 2 garage has a fuel store. At level 3 a car can be made better.</div>'; if (hs) h += lost(0, hs, i);
      return h + '</div></div>';
    }
    return wallHtml();
  };
  // ---- the evidence wall: the papers pinned up, string between what belongs together, and the gaps
  const POS = [[14, 12], [38, 8], [64, 14], [12, 50], [40, 38], [88, 40], [64, 37], [88, 12], [12, 84], [62, 81], [38, 70], [88, 78], [40, 92], [14, 31], [64, 58], [88, 59], [26, 61], [50, 52], [76, 68]], LINK = [[0, 5], [0, 1], [1, 7], [2, 6], [3, 8], [4, 10], [6, 9], [7, 10], [9, 11], [8, 12], [10, 12], [3, 2], [4, 1], [0, 13], [13, 10], [2, 14], [14, 9], [3, 15], [15, 12], [12, 16], [4, 16], [16, 17], [13, 17], [17, 18], [10, 18]];
  const WHERE = ['Garrison Base', 'the Radar Station', 'Port Varnock', 'the ground north of the Jetty Hut', 'The Mine', 'the chapel', 'The Airstrip', 'the Restricted Area']; WHERE[13] = 'Morrow Isle'; WHERE[14] = 'the wreck on the Stacks'; WHERE[15] = 'a small island off the north-west shore'; WHERE[16] = WHERE[17] = WHERE[18] = 'the labs under the Restricted Area'; WHERE[19] = 'Morrow Isle'; WHERE[20] = 'the cold room under the hospital on Morrow Isle';
  const SHORT = ['Evacuation notice', 'Duty log', 'Harbor ledger', 'HARROW 3 notebook', 'Mine survey', 'Letter never sent', 'Freight docket', 'Voided pass', 'Harrow\'s route card', 'Corvane freight book', 'Tape from Gallery 4', 'Orders, signed D.H.', 'Tag on the wire', 'Ward book', 'Log of the Marit Sund', 'HARROW 4 message', 'Test records', 'Film from the labs', 'Sample, cold store'];
  function wallHtml() {
    const C = F.isl.clues, n = B.wall(), on = c => C.indexOf(c) >= 0, sel = C.indexOf(B.sel) >= 0 ? B.sel : C[C.length - 1];
    if (!n) return '<div class="note">An empty board, a sheet of the island\'s map and a box of pins. Papers the squad finds go up here. There are ' + F.CLUES.length + ' on Haldrey: some in crates and lockers, some that only turn up when the wall says where to look.</div>';
    let g = ''; for (const [a, b] of LINK) if (on(a) || on(b)) g += '<line x1="' + POS[a][0] + '%" y1="' + POS[a][1] + '%" x2="' + POS[b][0] + '%" y2="' + POS[b][1] + '%" stroke="' + (on(a) && on(b) ? '#b0302a' : '#5a4a3a') + '" stroke-width="' + (on(a) && on(b) ? 2 : 1) + '"' + (on(a) && on(b) ? '' : ' stroke-dasharray="4 5"') + '/>';
    const show = c => on(c) || LINK.some(q => (q[0] === c && on(q[1])) || (q[1] === c && on(q[0])));
    let h = '<div class="evw"><svg width="100%" height="100%">' + g + '</svg>' + POS.map((p, c) => (show(c) ? '<div class="pin' + (on(c) ? (c === sel ? ' on' : '') : ' gap') + '" style="left:' + p[0] + '%;top:' + p[1] + '%"' + (on(c) ? ' data-a="b-pin" data-v="' + c + '"' : '') + '>' + (on(c) ? esc(SHORT[c]) : '?') + '</div>' : '')).join('') + '</div>';
    h += '<div class="cols"><div><h2>' + esc(F.CLUES[sel].n.toUpperCase()) + '</h2><div class="note" style="color:var(--ink)">' + esc(F.CLUES[sel].t) + '</div>';
    if (n >= 2) { const g = Object.keys(WHERE).map(Number).filter(c => !on(c)); h += '<h2>THE GAPS</h2><div class="note">' + (g.length ? 'Something is still missing from ' + WHERE[g[0]] + (g.length > 1 ? ', and after that ' + (g.length - 1) + ' more.' : '.') : 'Every loose paper has been found.') + '</div>'; }
    if (n >= 3) h += '<h2>WHAT HAPPENED HERE, AS FAR AS WE CAN SAY</h2><div class="note" style="color:var(--ink)">The army emptied Haldrey in March 1994 and told its people it was for a season. It kept the Restricted Area lit, and sealed a gallery of The Mine. A company called Corvane still lands freight on an island that is meant to be empty. A patrol called Harrow came to find out why. ' + (on(11) ? 'One of them, Dag Halloran, now gives the smugglers their orders. ' : 'Not all of them came to the same end. ') + (on(12) ? 'Somebody inside Block C may still be alive, and somebody called Echo is still on the air.' + (on(13) ? ' The men from the mine were never ill: Morrow Isle was only the first place they were kept.' : '') : 'The rest of it is behind the wire.') + '</div>';
    const L = J.s().open.filter(j => j.lead), go = J.s().on.filter(j => j.lead); h += '</div><div><h2>WHERE TO LOOK NEXT</h2>';
    h += go.map(j => J.card(j, j.st === 2 ? '<button data-a="j-in" data-v="' + (j.id | 0) + '" class="go">HAND IT IN</button>' : '', 'going')).join('') + L.map(j => J.card(j, '<button data-a="j-take" data-v="' + (j.id | 0) + '"' + (J.s().on.length >= J.MAX ? ' disabled' : '') + '>TAKE IT</button>', 'story')).join('');
    if (!L.length && !go.length) h += '<div class="note">' + (J.s().done.indexOf('s5') >= 0 ? 'The trail stops at the Restricted Area\'s fence. There is no way through it yet.' : 'More papers are needed before the next step is clear.') + '</div>';
    return h + '</div></div>';
  }
  B.act = function (a, v) {
    if (a === 'b-up') { F.op(['bup', v]); return true; }
    if (a === 'b-sub') { sub = v; return true; }
    if (a === 'b-gun') { const q = v.split(':'), L = F.chr.gl[q[0]] || []; if (L.length === q[1] - 1) B.ask('gun', +q[1], q[0], +q[2]); return true; }
    if (a === 'b-gear') { const q = v.split(':'); if (F.chr.gear[q[0]] === q[1] - 1) B.ask(q[0], +q[1]); return true; }
    if (a === 'b-mend') { B.ask('mend', +v); return true; }
    if (a === 'b-mk') { const q = v.split(':'); F.op(['bmk', +q[0], +q[1]]); return true; }
    if (a === 'b-tk') { if (+v > 0) { if (F.packTake('fuel', 1)) F.op(['btk', 1]); } else F.op(['btk', -1]); return true; }
    if (a === 'b-jk') { if (+v > 0) { if (F.packTake('fuel', 1)) F.op(['bjk', 1]); } else F.op(['bjk', -1]); return true; } if (a === 'b-bk') { const q = v.split(':'); F.op(['bbk', +q[0], +q[1]]); return true; }
    if (a === 'b-fl') { F.op(['bfl', +v]); return true; } if (a === 'b-cr') { const q = v.split(':'); F.op(['bcr', +q[0], +q[1]]); return true; }
    if (a === 'b-pin') { B.sel = +v; return true; }
    return false;
  };
  void VIL;
})(window.G);
