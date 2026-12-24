'use strict';
// Greyline, Forgotten - where supplies are: crates and lockers inside buildings, caches at the lonelier places, the
// smugglers' stockpiles, the stash box in each safehouse, bags on the ground, the three village traders and the two
// fuel pumps. Where each one stands is worked out from the island itself, so it is the same on every machine and in
// every game. What a crate holds is worked out from the crate, the player and how often they have emptied it, so
// everyone finds their own share.
(function (G) {
  const F = G.F, { clamp } = G, IT = F.ITEMS;
  const L = F.loot = { list: [], stash: [], traders: [], pumps: [], homes: {}, ready: false };
  const toast = (t, s) => { if (F.hud) F.hud.toast(t, s || 3); }, line = t => { if (F.hud) F.hud.line(null, t); };

  // ================================================================ finding room for things
  function blocked(x, z, y0, y1, rad) {
    const w = F.world, S = w.solids, bl = w.solidGrid.get(((z / 16) | 0) * G.GW + ((x / 16) | 0)); if (!bl) return false;
    for (const o of bl) { if (S[o + 7] < y0 || S[o + 6] > y1) continue; const ax = x - S[o], az = z - S[o + 1]; if (Math.abs(ax * S[o + 4] + az * S[o + 5]) < S[o + 2] + rad && Math.abs(-ax * S[o + 5] + az * S[o + 4]) < S[o + 3] + rad) return true; }
    return false;
  }
  function roofed(x, z, y) {
    const w = F.world, S = w.solids, bl = w.solidGrid.get(((z / 16) | 0) * G.GW + ((x / 16) | 0)); if (!bl) return false;
    for (const o of bl) { if (S[o + 6] < y + 1.6 || S[o + 6] > y + 7) continue; const ax = x - S[o], az = z - S[o + 1]; if (Math.abs(ax * S[o + 4] + az * S[o + 5]) < S[o + 2] && Math.abs(-ax * S[o + 5] + az * S[o + 4]) < S[o + 3]) return true; }
    return false;
  }
  const apart = (x, z, d) => !L.list.some(c => Math.hypot(c.x - x, c.z - z) < d) && !L.stash.some(c => Math.hypot(c.x - x, c.z - z) < d) && !L.pumps.some(c => Math.hypot(c.x - x, c.z - z) < d) && !L.traders.some(c => Math.hypot(c.x - x, c.z - z) < d);
  // Open ground near a place: dry, fairly level, nothing standing on it.
  function freeSpot(cx, cz, r0, r1, seed, rad) {
    const w = F.world, rnd = G.rng(seed);
    for (let i = 0; i < 90; i++) {
      const r = r0 + (r1 - r0) * (i / 90), a = rnd() * 6.2832, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, g = w.heightAt(x, z);
      if (g < Math.max(w.waterAt(x, z), 0) + 0.5) continue;
      const y = w.floorAt(x, z, g + 1); if (y - g > 0.3 && !roofed(x, z, y)) continue;                  // (not on top of a wall or a wreck)
      if (Math.abs(w.heightAt(x + 0.7, z) - g) > 0.3 || Math.abs(w.heightAt(x, z + 0.7) - g) > 0.3 || Math.abs(w.heightAt(x - 0.7, z) - g) > 0.3) continue;
      if (blocked(x, z, y + 0.2, y + 1.3, rad || 0.75) || !apart(x, z, 2.2) || F.safeAt(x, z) >= 0) continue;
      return { x, y, z };
    }
    return null;
  }
  F.freeSpot = freeSpot; F.blocked = blocked;
  // A place on the floor inside the building a door leads into, as far from the door as the room allows.
  function inside(p) {
    const w = F.world;
    for (const rad of [2.6, 2.0, 3.3]) for (let k = 0; k < 12; k++) {
      const a = k * 0.5236 + 0.2, ux = Math.cos(a), uz = Math.sin(a); let x = p.x + ux * rad, z = p.z + uz * rad, y = w.floorAt(x, z, p.y + 1.2);
      // (on the room's own floor, not on a bed or a bunk, and clear of furniture from the floor up)
      const ok = (qx, qz) => { const qy = w.floorAt(qx, qz, p.y + 1.2); return Math.abs(qy - p.y) < 0.15 && roofed(qx, qz, qy) && !blocked(qx, qz, qy + 0.06, qy + 1.1, 0.6); };
      if (!ok(x, z) || F.safeAt(x, z) >= 0) continue;
      for (let s = 0; s < 12; s++) { const nx = x + ux * 0.25, nz = z + uz * 0.25; if (!ok(nx, nz)) break; x = nx; z = nz; }
      y = w.floorAt(x, z, p.y + 1.2); if (!apart(x, z, 1.6)) continue;
      return { x, y, z, yaw: Math.atan2(-ux, uz) };                // facing back toward the door
    }
    return null;
  }

  // ================================================================ where everything stands
  const FLAV = { deepbunker: 'mil', freighter: 'sea', whaling: 'sea', catcher: 'sea', quarry: 'civ', base: 'mil', radar: 'mil', bunker: 'mil', gunpit: 'mil', airfield: 'mil', prison: 'mil', checkpoint: 'mil', depot: 'mil', camp: 'mil', tower: 'mil', mast: 'mil', crashsite: 'mil', wreckship: 'sea', lighthouse: 'sea', harbour: 'sea', dock: 'sea', minehead: 'sea', factory: 'sea' };
  const LIVED = { hesk: 1, sandvoe: 1, keld: 1, farm2: 1, farm3: 1, farm5: 1, farm7: 1 }, FAR = { quarantine: 1, fortrock: 1, stackRuin: 1, stackWreck: 1, range: 1 };
  const CAP = { town: 5, airfield: 4, base: 3, factory: 3, prison: 3, village: 4 }, OUT = { ruins: 1, wreckship: 1, manor: 2, chapel: 1, tower: 1, bunker: 1, gunpit: 1, depot: 2, crashsite: 1, shelter: 1, hide: 1, wreck: 1, cabin: 1, farm: 1, minehead: 1, mast: 1, radar: 1, base: 2, airfield: 2, factory: 2, prison: 3, lighthouse: 1, graveyard: 1 };
  // Each gun that is not issued has one home. [gun, stockpile key or east and south of the island's middle, where that is in words]
  const HOMES = [
    ['uhlan45', 'camp', 'in the smugglers\' stockpile at their camp above Hesk'], ['varro92', 'cpHill', 'in the stockpile at the smugglers\' checkpoint on the hill road, north of the Jetty Hut'],
    ['colter45', 'cpNeck', 'in the stockpile at the smugglers\' checkpoint on the neck of Gannet Head'], ['rattler9', 'cpNorth', 'in the stockpile at the smugglers\' checkpoint on the north road'],
    ['winterhawk', 'gannet', 'in the smugglers\' stockpile on Gannet Head'], ['rook45', 'tolvick', 'in the smugglers\' stockpile at Tolvick'],
    ['medved', 'varnock', 'in the smugglers\' stockpile in Port Varnock'], ['sable12', 'harbour', 'in the smugglers\' stockpile at Port Varnock harbor'],
    ['sawyer249', [-1047, -979], 'at Garrison Base'], ['auger3', [-1313, -1320], 'at The Airstrip'], ['ranger14', [-350, -700], 'at the Radar Station'], ['anvil50', [-634, 508], 'inside the Restricted Area'],
    ['corsair17', [3060, 695], 'at the lighthouse'], ['volkov41', [644, -1515], 'at The Mine'], ['terrier12', [1005, -1719], 'at the mine head, east of The Mine'],
    ['swift36', [-1230, -640], 'at the depot west of the Radar Station'], ['talon57', [63, -569], 'at the depot north of Port Varnock'], ['raptor357', [977, 1318], 'in the burned manor'], ['homestead', [194, 1886], 'at the chapel'],
    ['marshal7', [-1900, -1560], 'in a bunker on the north-west shore'], ['merlin3', [1286, 1974], 'in a bunker on the south-east shore'], ['titan50', [-1055, -1740], 'at the crashed plane north of The Airstrip'],
    ['stag', [-2206, 766], 'at a cabin in the west, by Dunmore Moss'], ['wasp', [2020, 1520], 'at a cabin in the south-east'], ['coachman', [-1358, 1896], 'at the empty farm west of Hesk'],
    ['warden9', 'far', 'in the old quarantine station on Morrow Isle'], ['fulmar303', 'far', 'in the ruin on the Stacks, out beyond the north-east shore'],
    // (0.15) the new guns, at the new places (places015.js)
    ['wren380', 'far', 'in a hunting cabin in the far west'], ['ferret46', 'far', 'in the empty deep bunker near The Airstrip'], ['bastion39', 'far', 'in the smugglers\' stockpile at the hill camp'],
    ['lance10', 'far', 'in the whale catcher sunk off Whaling Isle'], ['drover44', 'far', 'in the manager\'s house at the whaling station'], ['brennan', 'far', 'in the deep bunker the garrison still holds'],
    ['kodiak12', 'far', 'in the hold of the beached freighter'],
    ['skua40', 'far', 'in the locked store on the oil rig, south of Hesk']
  ];
  F.TRADERS = [
    { name: 'Marta', likes: 'instr', says: 'Fuel, shells and what the sea gives up.', stock: [['fuel', 1, 2], ['band', 2, 4], ['shell', 12, 30], ['bolt', 4, 10], ['pistol', 30, 70], ['flare', 2, 4]], more: [['part', 1, 2], ['medkit', 1, 1], ['rifle', 30, 60]] },
    { name: 'Iver', likes: 'radio', atts: 2, says: 'Parts, rounds, and anything with a valve in it.', stock: [['part', 1, 3], ['rifle', 40, 110], ['pistol', 40, 90], ['fuel', 1, 2], ['band', 1, 2], ['lockpick', 1, 3], ['flare', 1, 2]], more: [['scanner', 0, 1], ['shell', 20, 40], ['medkit', 1, 1], ['shot', 0, 1]] },
    { name: 'Elspeth', likes: 'meds', says: 'I patch people up. Bring me what the old sick bay left.', stock: [['band', 3, 5], ['medkit', 1, 2], ['shot', 0, 1], ['shell', 10, 24], ['rifle', 20, 60]], more: [['medkit', 1, 2], ['shot', 1, 1], ['pistol', 40, 80]] }
  ];
  F.initLoot = function () {
    const w = F.world; if (w.loot) { Object.assign(L, w.loot); return; }
    const m = w.spots.mid, hs = s => G.hashStr('loot:' + s) ^ w.seed; L.list = []; L.stash = []; L.traders = []; L.pumps = []; L.homes = {};
    const add = (kind, q, site, extra) => { const c = Object.assign({ id: L.list.length, kind, x: q.x, y: q.y, z: q.z, yaw: q.yaw === undefined ? (G.rng(hs('y' + L.list.length))() * 6.2832) : q.yaw, fl: site ? FLAV[site.type] || 'civ' : 'civ', site: site ? site.name : '', gun: null, clue: -1, k: -1 }, extra || {}); L.list.push(c); return c; };
    // the stash box in each safehouse: against a wall, as far from the door as there is room for it. It stands on the
    // hut's own floor (never on a bed), clear of the furniture along its whole length, facing into the room.
    w.spots.safehouses.forEach((s, i) => {
      const c = Math.cos(s.yaw || 0), si = Math.sin(s.yaw || 0), fy = w.floorAt(s.x, s.z, w.heightAt(s.x, s.z) + 1.5); let best = null, bd = -1;
      const free = (x, z) => F.safeAt(x, z) === i && Math.abs(w.floorAt(x, z, fy + 1.2) - fy) < 0.08 && !blocked(x, z, fy + 0.06, fy + 1.2, 0.4);
      // each wall in turn: (ux, uz) runs along it, (nx, nz) points into the room, half = half the wall's length, off = how far out it stands
      for (const [ux, uz, nx, nz, half, off] of [[1, 0, 0, 1, s.w / 2, s.d / 2], [1, 0, 0, -1, s.w / 2, s.d / 2], [0, 1, 1, 0, s.d / 2, s.w / 2], [0, 1, -1, 0, s.d / 2, s.w / 2]]) {
        for (let t = -half + 1.1; t <= half - 1.1; t += 0.3) for (const inset of [0.62, 0.8, 1.0]) {
          const at = k => { const a = ux * (t + k) - nx * (off - inset), b = uz * (t + k) - nz * (off - inset); return [s.x + a * c - b * si, s.z + a * si + b * c]; };
          const p = at(0); if (![-0.45, 0, 0.45].every(k => { const q = at(k); return free(q[0], q[1]); })) continue;
          const d = s.door ? Math.hypot(p[0] - s.door.x, p[1] - s.door.z) : 1;
          if (d > bd) { bd = d; const wx = nx * c - nz * si, wz = nx * si + nz * c; best = { x: p[0], y: fy, z: p[1], yaw: Math.atan2(wx, -wz) }; }
          break;                                                   // (the nearest clear place to this stretch of wall will do)
        }
      }
      if (!best) best = { x: s.x, z: s.z, y: fy, yaw: 0 };
      L.stash.push(Object.assign({ i }, best));
    });
    // crates and lockers inside whatever has a door that opens (not the islanders' own homes)
    const perSite = new Map(), nAt = s => perSite.get(s) | 0;
    for (const p of w.doors) {
      const s = p.site; if (p.locked || p.sealed || !s || s.v15 || LIVED[s.name] || FAR[s.name] || s.type === 'safehouse' || nAt(s) >= (CAP[s.type] || 2)) continue;
      const q = inside(p); if (!q) continue;
      add(FLAV[s.type] === 'mil' ? 'locker' : 'crate', q, s); perSite.set(s, nAt(s) + 1);
    }
    // caches at the places with no building to go into
    for (const s of w.sites) {
      const want = OUT[s.type] | 0; if (!want || s.v15 || LIVED[s.name] || FAR[s.name]) continue;
      for (let k = nAt(s); k < want; k++) { const q = freeSpot(s.x, s.z, 1.5, Math.max(6, s.r * 0.75), hs(s.name + k)); if (q) { add('cache', q, s); perSite.set(s, nAt(s) + 1); } }
    }
    // the smugglers' stockpiles, one at the middle of each place they hold
    const stock = (f, k) => { const s = w.sites.find(q => q.name === f.key) || null, q = (f.late && f.key === 'quarantine' && freeSpot(f.x - 23 * Math.sin(s.rot), f.z + 23 * Math.cos(s.rot), 0, 6, hs('stock' + k), 1.5)) || freeSpot(f.x, f.z, 0, 9, hs('stock' + k), 1.5) || { x: f.x, z: f.z, y: w.heightAt(f.x, f.z) }; add('stock', q, s, { k, fl: 'mil' }); };
    w.spots.foes.forEach((f, k) => { if (!f.noStock && !f.late) stock(f, k); });
    // the three traders, each at a stall in their village
    // (0.13: behind the counter of the village shop, where there is one)
    w.spots.villages.slice(0, 3).forEach((v, k) => {
      const s = w.sites.find(o => o.name === v.key), sp = s && s.posts && s.posts.find(p => p[4] === 'shop');
      const q = sp ? { x: sp[0], y: sp[2], z: sp[1] } : freeSpot(v.x, v.z, 3, 16, hs('trader' + k), 1.6) || { x: v.x, z: v.z, y: w.heightAt(v.x, v.z) };
      L.traders.push({ k, x: q.x, y: q.y, z: q.z, yaw: sp ? sp[3] : Math.atan2(v.x - q.x, -(v.z - q.z)), kit: G.Figure.civKit(G.rng(7000 + k * 13), 'forest'), P: {}, village: v.name, shop: !!sp });
    });
    // the two fuel pumps that still work: Port Varnock harbor and The Airstrip
    { const f = w.spots.foes.find(q => q.key === 'harbour'), a = w.sites.find(q => q.type === 'airfield');
      const dr = a && w.doors.find(p => p.site === a), spots = [f && [f.x, f.z, 10, 30, 'the harbor'], a && [dr ? dr.x : a.x, dr ? dr.z : a.z, 5, 24, 'The Airstrip']];
      spots.forEach((s, k) => { if (!s) return; const q = freeSpot(s[0], s[1], s[2], s[3], hs('pump' + k), 1.6); if (q) L.pumps.push({ k, x: q.x, y: q.y, z: q.z, yaw: G.rng(hs('py' + k))() * 6.2832, name: s[4] }); }); }
    // the guns' homes and the story papers: each in the crate nearest its place (a gun case is set down if there is none)
    const near = (x, z, far, ok) => { let b = null, bd = far; for (const c of L.list) { if (c.kind === 'stock' || !ok(c)) continue; const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; b = c; } } return b; };
    for (const [gun, at, where] of HOMES) {
      let c = null; if (at === 'far') continue;
      if (typeof at === 'string') c = L.list.find(q => q.kind === 'stock' && w.spots.foes[q.k].key === at);
      else { const x = m.x + at[0], z = m.z + at[1]; c = near(x, z, 110, q => !q.gun); if (!c) { const q = freeSpot(x, z, 1, 40, hs('case' + gun)); if (q) c = add('case', q, null, { fl: 'mil' }); } }
      if (c) { c.gun = gun; L.homes[gun] = { c: c.id, where }; }
    }
    F.CLUES.forEach((cl, i) => { if (!cl.at) return; const x = m.x + cl.at[0], z = m.z + cl.at[1]; let c = near(x, z, 160, q => q.clue < 0); if (!c) { const q = freeSpot(x, z, 1, 40, hs('clue' + i)); if (q) c = add('case', q, null); } if (c) c.clue = i; });
    // (0.8) the outer islands, after everything older, so that a crate's number in an old save still means the same crate:
    // the two stockpiles, and crates with more in them than most. The guns and papers kept for them are in the ones named here.
    w.spots.foes.forEach((f, k) => { if (!f.noStock && f.late) stock(f, k); });
    const named = s => w.sites.find(q => q.name === s), far = (kind, q, s, o) => { if (!q) return; const c = add(kind, q, s, Object.assign({ rich: 1 }, o || {})); if (c.gun) L.homes[c.gun] = { c: c.id, where: (HOMES.find(h => h[0] === c.gun) || [])[2] }; };
    { const s = named('quarantine'); if (s) { const c = Math.cos(s.rot), n = Math.sin(s.rot), at = (lx, lz, yaw) => { const x = s.x + lx * c - lz * n, z = s.z + lx * n + lz * c; return { x, z, y: w.floorAt(x, z, s.y + 1), yaw: s.rot + yaw }; };
      far('locker', at(-16.6, -27.5, 1.57), s, { fl: 'mil', gun: 'warden9' }); far('crate', at(-15.9, -29.2, 0.1), s, { clue: 13 }); } }
    { const s = named('stackWreck'); if (s) { const c = Math.cos(s.rot + 0.05), n = Math.sin(s.rot + 0.05), ox = s.x + 17 * Math.sin(s.rot), oz = s.z - 17 * Math.cos(s.rot);
      const at = (lx, lz, yaw) => { const x = ox + lx * c - lz * n, z = oz + lx * n + lz * c; return { x, z, y: w.floorAt(x, z, s.y + 2), yaw: s.rot + yaw }; };
      far('crate', at(-4.9, 2.5, 1.57), s, { fl: 'sea' }); far('crate', at(1.6, -2.6, 0), s, { fl: 'mil' }); far('locker', at(-1.8, -16.1, Math.PI), s, { fl: 'sea', clue: 14 }); } }
    { const s = named('stackRuin'); if (s) { far('case', freeSpot(s.x, s.z, 1, 14, hs('far-r1')), s, { fl: 'mil', gun: 'fulmar303' }); far('cache', freeSpot(s.x, s.z, 6, 30, hs('far-r2')), s, { fl: 'sea' }); } }
    for (const [n, x, z, o] of [['skerryS', 700, 2760, { fl: 'sea' }], ['skerryNW', -2120, -2060, { fl: 'sea', clue: 15 }]]) { far('cache', freeSpot(m.x + x, m.z + z, 1, 24, hs('far-' + n)), null, Object.assign({ isle: n }, o)); far('cache', freeSpot(m.x + x, m.z + z, 8, 34, hs('far-2' + n)), null, { fl: 'mil', isle: n }); }
    // (0.13) the stashes in the caves and the tunnels, the hermit's box, and a note left at each of the old ruins
    for (const s of w.sites) (s.caches || []).forEach((q, i) => {
      const p = q.free ? freeSpot(s.x, s.z, q.free[0], q.free[1], hs('cave-' + s.name + (i ? i : ''))) : q; if (!p) return;
      far('cache', { x: p.x, y: p.y, z: p.z, yaw: q.yaw === undefined ? p.yaw : q.yaw }, s, Object.assign({ fl: q.fl || 'civ', tale: q.tale || '' }, q.clue !== undefined ? { clue: q.clue } : {}));
    });
    { const done = {}; for (const c of L.list) if (c.kind === 'cache' && TALES[c.site] && !done[c.site] && !c.tale) { done[c.site] = 1; c.tale = TALES[c.site]; } }
    // (0.15) the new places (places015.js), after everything older so every crate keeps its number: crates behind their
    // doors, caches out of doors, the things kept there (the new guns among them), then the stockpiles of the places held
    const GUN15 = { cabin6: 'wren380' }, where15 = g => (HOMES.find(h => h[0] === g) || [])[2];
    for (const s of w.sites) if (s.v15) {
      for (const p of w.doors) { if (p.site !== s || p.locked || p.sealed || nAt(s) >= (CAP[s.type] || 2)) continue; const q = inside(p); if (q) { add(FLAV[s.type] === 'mil' ? 'locker' : 'crate', q, s); perSite.set(s, nAt(s) + 1); } }
      for (let k = nAt(s); k < (OUT[s.type] | 0); k++) { const q = freeSpot(s.x, s.z, 1.5, Math.max(6, s.r * 0.75), hs(s.name + k)); if (q) { add('cache', q, s); perSite.set(s, nAt(s) + 1); } }
      for (const q of s.caches15 || []) far(q.kind || 'cache', { x: q.x, z: q.z, y: w.floorAt(q.x, q.z, q.yh), yaw: q.yaw }, s, Object.assign({ fl: q.fl || 'civ' }, q.tale ? { tale: q.tale } : {}, q.gun ? { gun: q.gun } : {}));
      if (GUN15[s.name]) far('case', freeSpot(s.x, s.z, 1, 14, hs('g15' + s.name)), s, { fl: 'civ', gun: GUN15[s.name] });
    }
    w.spots.foes.forEach((f, k) => { if (f.stock15) stock(f, k); });
    { const c = L.list.find(q => q.kind === 'stock' && w.spots.foes[q.k] && w.spots.foes[q.k].key === 'hillcamp1'); if (c) { c.gun = 'bastion39'; L.homes.bastion39 = { c: c.id, where: where15('bastion39') }; } }
    L.ready = true; w.loot = { list: L.list, stash: L.stash, traders: L.traders, pumps: L.pumps, homes: L.homes, ready: true };
  };
  // (the words come from the table of homes, so a rumor can be read on the first screen too, before the island is laid out)
  const WHERE = {}; for (const h of HOMES) WHERE[h[0]] = h[2];
  F.hintText = gun => { const d = G.WEAPON_BY_ID[gun], h = (L.homes[gun] || {}).where || WHERE[gun]; return d && h ? 'There is ' + F.gunWord(d) + ' ' + h + '.' : ''; };
  // A rumor about a gun this character neither owns nor has heard of. '' = nothing new to tell.
  F.newHint = function (rnd) {
    const C = F.chr, pool = Object.keys(L.homes).filter(g => !C.guns[g] && !C.hints[g]); if (!pool.length) return '';
    const g = pool[(rnd() * pool.length) | 0]; C.hints[g] = 1; F.saveChr(); return F.hintText(g);
  };

  // ================================================================ what is in a crate
  // (0.23) Each kind of place has its own: what a crate gives follows from where it stands, and the map says it (f-map.js).
  const THEME = {}; for (const [k, t] of [['med', 'quarantine town shelter chapel'], ['works', 'factory minehead quarry garage4 fuelstop wreck crashsite depot airfield'], ['ammo', 'base bunker deepbunker gunpit fort checkpoint camp range tower oilrig'], ['radio', 'radar mast'], ['papers', 'prison'], ['sea', 'harbour freighter whaling catcher wreckship lighthouse dock oldrig']]) for (const s of t.split(' ')) THEME[s] = k;
  const GOOD = { med: 'medicine and bandages', works: 'scrap, car parts and fuel', ammo: 'ammunition and explosives', radio: 'radio parts and documents', papers: 'documents and medicine', sea: 'ship\'s instruments and fuel', home: 'silver, shells and bolts' };
  const themeOf = c => { if (c.th === undefined) { const s = c.site && F.world.sites.find(q => q.name === c.site); c.th = s ? THEME[s.type] || 'home' : c.fl === 'mil' ? 'ammo' : c.fl === 'sea' ? 'sea' : 'home'; } return c.th; };
  // What the crates at a place on the map hold, in words. '' = there are none there.
  F.placeGood = function (p) {
    if (p.good === undefined) { const n = {}; for (const c of L.list) if (!c.room && Math.hypot(c.x - p.x, c.z - p.z) < Math.max(p.r, 60)) { const t = themeOf(c); n[t] = (n[t] | 0) + 1; } const k = Object.keys(n).sort((a, b) => n[b] - n[a])[0]; p.good = k ? GOOD[k] : ''; }
    return p.good;
  };
  const TAB = {
    med: [['meds', 26, 1, 3], ['band', 22, 1, 3], ['medkit', 8, 1, 1], ['shot', 3, 1, 1], ['silver', 5, 1, 1], ['scrap', 8, 2, 4], ['pistol', 8, 15, 40], ['shell', 6, 6, 14], ['fuel', 4, 1, 1], ['lockpick', 3, 1, 2]],
    works: [['scrap', 32, 4, 8], ['part', 26, 1, 2], ['fuel', 14, 1, 1], ['lockpick', 4, 1, 2], ['flare', 3, 1, 2], ['shell', 6, 6, 14], ['pistol', 6, 15, 40], ['radio', 3, 1, 1], ['band', 6, 1, 2]],
    ammo: [['rifle', 28, 30, 70], ['pistol', 14, 25, 60], ['shell', 9, 8, 18], ['frag', 13, 1, 2], ['breach', 5, 1, 1], ['band', 8, 1, 2], ['docs', 7, 1, 1], ['scrap', 7, 2, 4], ['part', 3, 1, 1], ['medkit', 3, 1, 1], ['fuel', 3, 1, 1], ['flare', 3, 1, 2], ['bolt', 2, 3, 6], ['shot', 1.2, 1, 1]],
    radio: [['radio', 34, 1, 3], ['docs', 16, 1, 2], ['scrap', 12, 2, 5], ['rifle', 10, 20, 50], ['band', 8, 1, 2], ['part', 6, 1, 1], ['instr', 5, 1, 1], ['flare', 5, 1, 2], ['fuel', 4, 1, 1], ['medkit', 2, 1, 1]],
    papers: [['docs', 28, 1, 2], ['rifle', 18, 30, 70], ['meds', 12, 1, 2], ['band', 10, 1, 2], ['radio', 8, 1, 1], ['silver', 6, 1, 1], ['scrap', 8, 2, 4], ['frag', 5, 1, 2], ['medkit', 4, 1, 1], ['shot', 1.5, 1, 1]],
    sea: [['instr', 18, 1, 1], ['fuel', 18, 1, 1], ['scrap', 14, 3, 6], ['part', 9, 1, 2], ['flare', 9, 1, 3], ['radio', 6, 1, 1], ['band', 7, 1, 2], ['pistol', 8, 15, 40], ['rifle', 6, 15, 40], ['shell', 6, 6, 14], ['silver', 4, 1, 1], ['meds', 3, 1, 1], ['medkit', 2, 1, 1]],
    home: [['silver', 14, 1, 2], ['shell', 17, 6, 16], ['bolt', 10, 3, 8], ['band', 12, 1, 3], ['pistol', 10, 15, 40], ['scrap', 12, 2, 5], ['fuel', 8, 1, 1], ['meds', 6, 1, 1], ['lockpick', 4, 1, 2], ['line', 4, 1, 1], ['rifle', 6, 15, 40], ['part', 4, 1, 1], ['medkit', 2, 1, 1], ['shot', 0.8, 1, 1]]
  };
  const pick = (T, r) => { let t = 0; for (const e of T) t += e[1]; let v = r() * t; for (const e of T) { if ((v -= e[1]) <= 0) return e; } return T[0]; };
  F.lootOf = function (c, key, n) {
    const r = G.rng(G.hashStr('in:' + c.id + ':' + key + ':' + n) ^ F.world.seed), T = TAB[themeOf(c)], stock = c.kind === 'stock', sum = {}, out = { items: [], att: null, note: false };
    // (0.16) a truck's load or a landing (c.ev) is a good haul, not a whole stockpile
    const rolls = c.room ? 9 : stock ? (c.ev ? 4 : 7) : (c.rich ? 4 : 2) + (r() < 0.4 ? 1 : 0);
    for (let i = 0; i < rolls; i++) { const e = pick((stock || c.room) && i % 2 ? TAB.ammo : T, r), k = Math.round((e[2] + r() * (e[3] - e[2])) * ((stock || c.room) && IT[e[0]].st > 5 ? (c.ev ? 1.25 : 1.6) : 1)); sum[e[0]] = (sum[e[0]] | 0) + k; }
    for (const id in sum) out.items.push([id, Math.min(sum[id], IT[id].st * 2)]);
    if (r() < (c.room ? 1 : stock ? (c.ev ? 0.3 : 0.85) : c.rich ? 0.4 : c.fl === 'mil' ? 0.09 : 0.04)) { const A = G.ATTACH.map(a => [a.id, /^th/.test(a.id) ? 0.3 : a.id === 'x12' || a.id === 'drum' ? 0.5 : 1]); out.att = pick(A, r)[0]; }
    out.note = r() < (stock ? 0.5 : 0.08); out.r = r;
    return out;
  };
  const REFILL = { stock: 96, store: 120 };                                   // hours before a container has something again (a crate: three days)
  F.lootReady = function (c) { const st = F.rec && F.rec.crates[c.id]; return !st || F.absH - st[0] >= (REFILL[c.kind] || 72); };
  // (0.13) what was left at the old places: a few lines each, about the island before
  const TALES = {
    ruins1: 'The Callan farm. The roof went in the storm of the hard winter and nobody had the money to put it back.',
    ruins2: 'Mairi, I have buried the good plates under the hearth stone. When this is over we will come back for them.',
    ruins3: 'Shot at from the ridge this morning. Two of the soldiers say they were told the island was empty. It was not.',
    ruins4: 'School closes Friday. The ferry will not come again until the army says so. Take your books home.',
    ruins5: 'Lamp oil, salt, nails, twine. Ask Tam at the harbor about the boat. Do not tell anyone at Tolvick.',
    manor1: 'The house was burning before the shooting started. They wanted the papers in the study. They got them.',
    chapel1: 'For those taken from Haldrey in the autumn. Names will be cut here when the families are allowed to come back.'
  };
  const CNAME = { crate: 'the crate', locker: 'the locker', cache: 'the cache', stock: 'the smugglers\' stockpile', case: 'the gun case', store: 'the supply crates' };
  function searched(c) {
    const C = F.chr, st = F.rec.crates[c.id], n = st ? st[1] : 0, loot = F.lootReady(c) ? F.lootOf(c, C.key, n) : { items: [] }, said = [];
    if (F.lootReady(c)) { F.rec.crates[c.id] = [Math.round(F.absH * 100) / 100, n + 1]; F.recChanged(); }
    if (c.kind === 'stock' && c.k >= 0) F.op(['stk', c.k]);
    if (loot.items.length) { F.op(['xpq', c.kind === 'stock' && !c.ev ? 'stock' : 'crate']); if (F.perks.me('scrounge')) for (const q of loot.items) if (IT[q[0]].st > 5) q[1] = Math.floor(q[1] * 1.15 + Math.random()); }
    if (c.gun && !C.guns[c.gun]) { const d = G.WEAPON_BY_ID[c.gun]; C.guns[c.gun] = 1; delete C.hints[c.gun]; F.op(['xpq', 'gun']); said.push('A gun: the ' + d.name + '. It is yours now, in every game. Swap guns at a safehouse stash box.'); line('You found the ' + d.name + ' (' + d.group.toLowerCase() + ').'); }
    if (c.room && !n) { C.rp += 2; said.push('Two rare parts. A workbench needs them for the best upgrades, and they are yours in every game.'); line('You found two rare parts. You have ' + C.rp + '.'); }
    if (loot.att) { const a = G.ATTACH_BY_ID[loot.att]; C.atts[a.id] = Math.min(9, (C.atts[a.id] | 0) + 1); said.push('An attachment: ' + a.name + '. Fit it at a stash box.'); line('You found an attachment: ' + a.name + '.'); }
    if (c.tale) { said.push('A note: "' + c.tale + '"'); line('A note in ' + CNAME[c.kind] + ': "' + c.tale + '"'); }
    if (loot.note) { const h = F.newHint(loot.r); if (h) { said.push('A note: "' + h + '"'); line('A note in ' + CNAME[c.kind] + ': "' + h + '"'); } }
    if (said.length) F.saveChr();
    if (c.clue >= 0 && F.isl.clues.indexOf(c.clue) < 0) F.op(['clue', c.clue]);
    F.got(loot.items, (loot.items.length ? 'Found: ' + F.itemsText(loot.items) + '.' : 'Nothing but dust.') + (said.length ? '  ' + said.join('  ') : ''), said.length ? 9 : 5);
  }

  F.searched = searched;
  // ---- the traders
  F.traderState = function (k) { const h = F.absH % 24; return h < F.DAWN + 0.5 || h >= F.DUSK ? 1 : F.fac.tstate(k) === 4 ? 4 : (F.isl.shut[k] || 0) > F.absH ? 2 : 0; };      // 0 dealing, 1 gone in for the night, 2 will not deal after shooting
  F.tradeDay = () => Math.floor((F.absH - F.DAWN) / 24);
  // What a trader has today, less what this player has already had from them.
  F.traderStock = function (k) {
    const T = F.TRADERS[k], day = F.tradeDay(), r = G.rng(G.hashStr('trade:' + k + ':' + day) ^ F.world.seed), d = F.rec.deals[k], got = d && d.day === day ? d.got : {};
    // (an item in both the everyday stock and the "more" list is one row with both counts added)
    const sum = new Map(); for (const s of (F.fac.rank(k) >= 2 ? T.stock.concat(T.more) : T.stock)) { const n = Math.round(s[1] + r() * (s[2] - s[1])); sum.set(s[0], (sum.get(s[0]) || 0) + n); }
    const L = [...sum].map(([id, n]) => [id, Math.max(0, n - (got[id] | 0))]);
    // (0.15) Iver has a couple of attachments each day, a different pair each morning (more once the village trusts you)
    if (T.atts) { const A = (G.ATTACH || []).filter(a => !/^th/.test(a.id)); for (let i = 0; i < T.atts + (F.fac.rank(k) >= 2 ? 1 : 0) && A.length; i++) { const a = A.splice((r() * A.length) | 0, 1)[0]; L.push(['att_' + a.id, Math.max(0, 1 - (got['att_' + a.id] | 0))]); } }
    return L.filter(s => s[1] > 0);
  };
  F.sellWorth = (id, k) => IT[id].w * 1.3 * (F.perks.me('haggle') ? 0.9 : 1) * (k === undefined ? 1 : F.fac.mark(k));                                                   // what a trader asks for one of theirs
  // (0.16) a trader knows what the bench costs: anything it makes is worth no more to him than the scrap that went in,
  // and an attachment goes back for what it used to fetch (half of what one now costs to buy)
  let made = null;
  const madeCap = id => {
    if (!made) { made = {}; for (const m of (F.base && F.base.MAKE) || []) { if (m[3] || m[2].length !== 1) continue; const o = m[2][0], c = m[1].reduce((a, q) => a + (IT[q[0]] ? IT[q[0]].w * q[1] : 0), 0) / o[1]; made[o[0]] = Math.min(made[o[0]] === undefined ? 1e9 : made[o[0]], c * 0.9); } }
    return made[id];
  };
  F.buyWorth = (k, id) => { const c = madeCap(id), w = IT[id].att ? IT[id].w * 0.5 : IT[id].w; return (c === undefined ? w : Math.min(w, c)) * (F.TRADERS[k].likes === id ? 1.6 : 1); };      // what a trader allows for one of yours

  // ================================================================ F: what you can do with what is in reach
  let holdKey = '', holdT = 0;
  function hold(key, need, dt, held) {
    if (holdKey !== key) { holdKey = key; holdT = 0; }
    if (!held) { holdT = 0; return false; }
    if (holdT < 0) return false;
    holdT += dt; F.progress = Math.min(1, holdT / need); F.handsBusy = true;
    if (holdT >= need) { holdT = -1; return true; }
    return false;
  }
  const have = id => F.packCount(id);
  // (0.17) Fuel goes in while F is held: a can in about four seconds, a pump or a fuel store faster. A can let go of
  // part-poured stays open in your pack (F.rec.can) and is poured first next time. The host is told in sips.
  let pourV = -1, pourT = 0, pourN = 0, pourSrc = 0, pourSend = 0;
  function pourFlush() { if (pourN > 0.01 && pourV >= 0) F.op(pourSrc === 2 ? ['bfp', pourV, +pourN.toFixed(2)] : ['car', pourV, 'pour', +pourN.toFixed(2)]); pourN = 0; pourSend = 0.25; }
  function pour(V, src, dt, held) {
    if (!held || pourV !== V.id || pourSrc !== src) { pourFlush(); pourV = held ? V.id : -1; pourSrc = src; pourT = 0; if (!held) return; }
    pourT += dt; if (pourT < 0.35) return;                          // (a tap of F on a bike or a boat gets on: it does not open a can)
    F.handsBusy = true;
    // shortcut: a guest's gauge lags the host by a moment, so it can pour a sip past full; only fuel is lost, a percent or two
    let k = Math.min((src ? 20 : 11.25) * dt, 100 - (V.fuel === undefined ? 100 : V.fuel) - pourN);
    if (k > 0 && !src) { const r = F.rec; if (!(r.can > 0)) { if (!F.packTake('fuel', 1)) k = 0; else r.can = 45; } k = Math.min(k, r.can || 0); if (k > 0) { r.can -= k; F.recChanged(); } }
    if (k > 0) pourN += k;
    F.progress = Math.max(0.01, Math.min(1, ((V.fuel === undefined ? 100 : V.fuel) + pourN) / 100));
    if ((pourSend -= dt) <= 0) pourFlush();
  }
  const pouring = (V, held) => held && pourV === V.id && pourT >= 0.35;
  // Beside a boat or a bike, the same key does both: let go of it quickly and you are on.
  let tapV = null, tapT = 0;
  // (0.13.1: the tap only counts if F went down while you stood here. Before, letting go of the F that got you off
  // counted as a tap, and put you straight back on.)
  function ride(V, dt, held, f) {
    const k = F.freeSeat(V); if (k >= 0 && F.prompt.indexOf('take it as it is') < 0) F.prompt += '   tap <b>F</b> to get on';
    if (held) { if (f) { tapV = V; tapT = 0; } if (tapV === V) tapT += dt; } else { if (tapV === V && tapT < 0.35 && k >= 0) F.seatAsk(V.id, k); tapV = null; }
    return true;
  }
  // Called once a frame while you are on your feet. True = there was something here, and the prompt says what.
  F.lootInteract = function (dt, f, held) {
    const me = F.me, R = F.rec; F.handsBusy = false; F.carNote = ''; if (!L.ready || !R) return false;
    if (pourV >= 0 && !held) { pourFlush(); pourV = -1; }
    // ---- a tow rope: stand between the back of a truck (or a tractor) and the car to be pulled
    const tw = F.phys && F.phys.towSpot(me);
    if (tw) {
      const tn = F.carName(tw.T), vn = F.carName(tw.V);
      F.prompt = tw.tied ? 'Hold <b>F</b> to untie the tow rope' : 'Hold <b>F</b> to tie a tow rope from the ' + tn + ' to the ' + vn;
      if (hold('tow' + tw.V.id, tw.tied ? 1 : 2.5, dt, held)) { F.op(['tow', tw.V.id, tw.tied ? -1 : tw.T.id, tw.end || 1]); toast(tw.tied ? 'Tow rope untied.' : 'Tow rope tied. Drive off gently: the ' + vn + ' follows behind.', 3); }
      return true;
    }
    // ---- a car: parts at the hood, fuel at the back
    const V = F.nearCar(me.x, me.y, me.z);
    if (V) {
      const dx = me.x - V.x, dz = me.z - V.z, lz = dx * Math.sin(V.yaw) - dz * Math.cos(V.yaw), d = V.def, fuel = Math.round(V.fuel === undefined ? 100 : V.fuel);
      F.carNote = '   fuel ' + fuel + '%' + (V.nflat > 0 ? '   ' + V.nflat + ' flat' : '');
      const broke = F.carBroken(V).filter(t => t.indexOf('tire') < 0 && t !== 'a wheel'), flat = V.nflat > 0, hurt = V.hp < d.hp * 0.9 || (V.eng !== undefined && V.eng < 0.95) || V.fire > 0 || broke.length > 0, list = broke.length ? ' (' + broke.join(', ') + ')' : '', small = d.boat || d.two, nm = F.carName(V);
      if (F.rides.behind(V)) { const n = F.rides.load(V).filter(Boolean).length; F.prompt = '<b>F</b> load or unload the truck   (' + n + ' of ' + F.rides.CARGO + ' slots full)'; if (f) F.ui.open('cargo', V.id, 'cargo'); return true; }
      // (a boat or a bike is seen to from wherever you stand: a tap of F gets on, holding it mends or fills)
      const atHood = small ? hurt || flat ? have('part') > 0 || lz > d.len * 0.2 : false : lz > d.len * 0.3;
      if (atHood) {
        if (flat || hurt) {
          if (!have('part')) { F.prompt = (flat ? 'A wheel is flat.' : 'The ' + nm + ' is damaged' + list + '.') + ' It needs car parts.' + (small ? '   <b>F</b> take it as it is' : ''); if (!small) return true; }
          else F.prompt = 'Hold <b>F</b> to ' + (flat ? 'change the flat wheel' : 'mend the ' + nm + list) + '   (1 of your ' + have('part') + ' car parts)';
          if (have('part') && hold('car' + V.id + (flat ? 'w' : 'x'), (flat ? 5 : 6) * (F.perks.me('grease') ? 0.75 : 1), dt, held) && F.packTake('part', 1)) { F.op(['car', V.id, flat ? 'wheel' : 'fix']); toast(flat ? 'Wheel changed.' : 'The ' + nm + ' is mended.', 2.5); }
          return small ? ride(V, dt, held, f) : true;
        }
      } else if ((small || lz < -d.len * 0.3) && (fuel < (small ? 70 : 96) || pouring(V, held)) && !(d.id === 'pickup' && Math.abs(dx * Math.cos(V.yaw) + dz * Math.sin(V.yaw)) < 1)) {          // (straight behind a gun truck is the way up to its gun)
        const pump = L.pumps.find(p => Math.hypot(p.x - V.x, p.z - V.z) < 8), st = F.base.storeCans ? F.base.storeCans(V) : -1, full = fuel >= 100 ? '   The tank is full.' : '';
        if (pump) { F.prompt = 'Hold <b>F</b> to fill up from the pump   (fuel ' + fuel + '%)' + full; pour(V, 1, dt, held); return small ? ride(V, dt, held, f) : true; }
        if (st > 0) { F.prompt = 'Hold <b>F</b> to fill up from the fuel store   (fuel ' + fuel + '%, ' + st + (st === 1 ? ' can' : ' cans') + ' in the store)' + full; pour(V, 2, dt, held); return small ? ride(V, dt, held, f) : true; }
        if (have('fuel') || R.can > 0) { F.prompt = 'Hold <b>F</b> to pour in fuel   (fuel ' + fuel + '%' + (R.can > 0 ? ', the open can is ' + Math.ceil(R.can / 45 * 100) + '% full' : '') + ')' + full; pour(V, 0, dt, held); return small ? ride(V, dt, held, f) : true; }
      }
      return false;                                                 // (the usual: get in)
    }
    // ---- a burnt-out wreck: scrap and, with luck, a car part or two still good
    { let W = null, wd = 1e9; for (const o of F.veh.list) { if (!o.burnt || o.def.boat || o.sink) continue; const dd = Math.hypot(o.x - me.x, o.z - me.z) - o.def.len * 0.35; if (dd < 2.2 && dd < wd && Math.abs(o.y - me.y) < 2.5) { wd = dd; W = o; } }
      if (W) {
        const c = { id: 'w' + W.id, kind: 'wreck' };
        if (!F.lootReady(c)) { F.prompt = 'You have stripped this wreck of anything worth having.'; return true; }
        F.prompt = 'Hold <b>F</b> to strip the burnt-out ' + F.carName(W);
        if (hold('w' + W.id, 5 * (F.perks.me('grease') ? 0.75 : 1), dt, held)) {
          const st = R.crates[c.id], n = st ? st[1] : 0, r = G.rng(G.hashStr('wreck:' + W.id + ':' + F.chr.key + ':' + n) ^ F.world.seed), big = W.def.len > 4.5;
          const items = [['scrap', (big ? 4 : 2) + Math.floor(r() * (big ? 5 : 3))]]; if (r() < (big ? 0.6 : 0.4)) items.push(['part', 1]); if (r() < 0.15) items.push(['fuel', 1]);
          R.crates[c.id] = [Math.round(F.absH * 100) / 100, n + 1]; F.recChanged(); F.op(['xpq', 'body']);
          F.got(items, 'From the wreck: ' + F.itemsText(items) + '.', 5);
        }
        return true;
      }
    }
    // ---- the nearest thing you are facing
    const fx = Math.sin(me.yaw), fz = -Math.cos(me.yaw); let best = null, bd = 1e9, what = '';
    const see = (o, kind, reach) => { const dx = o.x - me.x, dz = o.z - me.z, d = Math.hypot(dx, dz); if (d > reach || Math.abs(o.y - me.y) > 1.7 || d >= bd) return; if (d > 0.9 && (dx * fx + dz * fz) / d < 0.25) return; bd = d; best = o; what = kind; };
    for (const c of L.list) if (Math.abs(c.x - me.x) < 4 && Math.abs(c.z - me.z) < 4 && !(c.room && !F.rooms.open(c.room))) see(c, 'c', c.kind === 'stock' ? 2.9 : 2);
    for (const s of L.stash) see(s, 's', 2);
    for (const b of F.isl.bags) if (b.stock < 0) see(b, 'b', 1.9);
    for (const t of L.traders) see(t, 't', 3);
    for (const p of L.pumps) see(p, 'p', 2.2);
    if (!best) { holdKey = ''; return false; }
    if (what === 'c') {
      const c = best, lost = c.kind === 'stock' && F.isl.bags.some(b => b.stock === c.k);
      if (F.lootReady(c) || lost) { F.prompt = 'Hold <b>F</b> to search ' + CNAME[c.kind]; if (hold('c' + c.id, (c.kind === 'stock' ? 8 : c.room ? 5 : 3) * (F.perks.me('light') ? 0.75 : 1), dt, held)) searched(c); }
      else F.prompt = 'You have been through ' + CNAME[c.kind] + '. Give it a few days.';
    } else if (what === 's') {
      if (!(F.safeMask & (1 << best.i))) return false;
      F.prompt = '<b>F</b> open the stash and the armory'; if (f) F.ui.open('stash');
    } else if (what === 'b') {
      const b = best; F.prompt = '<b>F</b> pick up ' + (b.pk ? (b.own === me.name ? 'your pack' : b.own + '\'s pack') : 'the bag') + '   (' + F.itemsText(b.it.slice(0, 3)) + (b.it.length > 3 ? ', ...' : '') + ')';
      if (f) { if (!F.packFree() && !b.it.some(q => IT[q[0]].mat || R.pack.some(s => s && s[0] === q[0] && s[1] < IT[q[0]].st))) toast('Your pack is full.', 2); else F.op(['take', b.id]); }
    } else if (what === 't') {
      const T = F.TRADERS[best.k], st = F.traderState(best.k), work = F.jobs.forTrader(best.k).length;
      if (work && st) { F.prompt = '<b>F</b> knock for ' + T.name + '   (work to hand in)'; if (f) F.ui.open('trade', best.k, 'work'); }
      else if (st === 1) F.prompt = T.name + ' has gone in for the night. The traders deal by day.';
      else if (st === 4) F.prompt = T.name + ' shakes their head: not while the smugglers are here.';
      else if (st === 2) F.prompt = T.name + ' will not deal after the shooting. Come back ' + (F.isl.shut[best.k] - F.absH > 3 ? 'tomorrow.' : 'in a while.');
      else { F.prompt = '<b>F</b> ' + (work ? 'hand in your work to ' : 'talk to ') + T.name; if (f) F.ui.open('trade', best.k, work ? 'work' : ''); }
    } else F.prompt = 'A fuel pump that still works. Bring a car alongside, then hold F at the back of the car.';
    return true;
  };

  // ================================================================ drawing
  const WOOD = [122, 96, 62], WDK = [84, 64, 42], OLV = [78, 88, 62], ODK = [52, 60, 44], DARK = [40, 42, 38], TARP = [70, 82, 78], CANV = [150, 138, 104], PALE = [220, 214, 190];
  const mk = fn => { const m = new G.Parts(); fn(m); return m; };
  const M = {
    crate: [mk(m => { m.box(0, 0.27, 0, 0.45, 0.27, 0.3, WOOD); m.box(0, 0.12, 0, 0.46, 0.03, 0.31, WDK); m.box(0, 0.42, 0, 0.46, 0.03, 0.31, WDK); m.box(0, 0.555, 0, 0.47, 0.02, 0.32, WDK); }),
      mk(m => { m.box(0, 0.27, 0, 0.45, 0.27, 0.3, WOOD); m.box(0, 0.12, 0, 0.46, 0.03, 0.31, WDK); m.box(0, 0.42, 0, 0.46, 0.03, 0.31, WDK); m.box(0, 0.545, 0, 0.4, 0.004, 0.25, [26, 22, 18]); m.box(0, 0.76, -0.34, 0.47, 0.22, 0.02, WDK); })],
    locker: [mk(m => { m.box(0, 0.25, 0, 0.5, 0.25, 0.26, OLV); m.box(0, 0.4, 0, 0.51, 0.015, 0.27, ODK); m.box(0, 0.26, 0.262, 0.16, 0.05, 0.004, PALE); for (const s of [-1, 1]) m.box(s * 0.51, 0.3, 0, 0.012, 0.03, 0.09, DARK); }),
      mk(m => { m.box(0, 0.2, 0, 0.5, 0.2, 0.26, OLV); m.box(0, 0.395, 0, 0.44, 0.004, 0.2, [24, 26, 22]); m.box(0, 0.6, -0.29, 0.5, 0.2, 0.02, OLV); m.box(0, 0.26, 0.262, 0.16, 0.05, 0.004, PALE); })],
    cache: [mk(m => { m.box(0, 0.2, 0, 0.36, 0.2, 0.26, [112, 108, 96]); m.box(0.05, 0.42, 0, 0.42, 0.025, 0.32, TARP); m.box(-0.3, 0.3, 0.2, 0.12, 0.012, 0.14, TARP); }),
      mk(m => { m.box(0, 0.2, 0, 0.36, 0.2, 0.26, [112, 108, 96]); m.box(0, 0.395, 0, 0.3, 0.004, 0.2, [26, 24, 20]); m.box(0.5, 0.04, 0.1, 0.3, 0.02, 0.3, TARP); })],
    stock: [mk(m => { m.box(-0.6, 0.3, 0, 0.5, 0.3, 0.4, WOOD); m.box(0.5, 0.3, 0.1, 0.5, 0.3, 0.4, [110, 90, 60]); m.box(-0.1, 0.85, 0, 0.5, 0.25, 0.38, OLV); m.box(-0.1, 1.12, 0, 0.58, 0.025, 0.46, TARP); m.box(-0.66, 0.9, 0.2, 0.02, 0.2, 0.3, TARP); m.box(1.35, 0.45, -0.2, 0.27, 0.45, 0.27, [60, 70, 90]); m.box(-0.6, 0.3, 0.405, 0.16, 0.05, 0.004, PALE); })],
    case: [mk(m => { m.box(0, 0.12, 0, 0.62, 0.12, 0.2, [44, 46, 42]); m.box(0, 0.17, 0, 0.625, 0.01, 0.205, [70, 72, 66]); for (const s of [-0.3, 0.3]) m.box(s, 0.16, 0.205, 0.03, 0.025, 0.006, [160, 160, 150]); }),
      mk(m => { m.box(0, 0.08, 0, 0.62, 0.08, 0.2, [44, 46, 42]); m.box(0, 0.165, 0, 0.56, 0.004, 0.16, [86, 40, 36]); m.box(0, 0.36, -0.22, 0.62, 0.2, 0.02, [44, 46, 42]); })],
    store: [mk(m => { m.box(-0.5, 0.28, 0, 0.45, 0.28, 0.32, WOOD); m.box(-0.5, 0.57, 0, 0.47, 0.02, 0.34, WDK); m.box(0.5, 0.25, 0, 0.46, 0.25, 0.3, OLV); m.box(0.5, 0.51, 0, 0.47, 0.015, 0.31, ODK); m.box(-0.08, 0.79, 0, 0.42, 0.2, 0.26, OLV); m.box(-0.08, 0.85, 0, 0.43, 0.012, 0.27, ODK); m.box(0.5, 0.27, 0.303, 0.16, 0.05, 0.004, PALE); m.box(-0.5, 0.3, 0.323, 0.14, 0.05, 0.004, PALE); }),
      mk(m => { m.box(-0.5, 0.28, 0, 0.45, 0.28, 0.32, WOOD); m.box(-0.5, 0.565, 0, 0.4, 0.004, 0.27, [26, 22, 18]); m.box(-0.5, 0.78, -0.35, 0.47, 0.22, 0.02, WDK); m.box(0.5, 0.25, 0, 0.46, 0.25, 0.3, OLV); m.box(0.5, 0.505, 0, 0.41, 0.004, 0.25, [24, 26, 22]); m.box(0.5, 0.72, -0.33, 0.46, 0.2, 0.02, OLV); })],
    stash: mk(m => { m.box(0, 0.3, 0, 0.55, 0.3, 0.32, [58, 84, 60]); m.box(0, 0.47, 0, 0.56, 0.015, 0.33, [38, 56, 40]); m.box(0, 0.3, 0.323, 0.2, 0.06, 0.004, PALE); for (const s of [-1, 1]) m.box(s * 0.56, 0.36, 0, 0.012, 0.03, 0.1, DARK); m.box(0, 0.42, 0.325, 0.04, 0.035, 0.008, [170, 150, 80]); }),
    bag: mk(m => { m.box(0, 0.15, 0, 0.2, 0.15, 0.16, CANV); m.box(0, 0.34, 0, 0.08, 0.05, 0.08, [116, 106, 80]); }),
    pack: mk(m => { m.box(0, 0.26, 0, 0.2, 0.26, 0.13, [86, 96, 66]); m.box(0, 0.16, 0.14, 0.14, 0.1, 0.03, [64, 72, 50]); m.seg(-0.2, 0.57, 0, 0.2, 0.57, 0, 0.07, 0.07, [120, 110, 84]); m.box(0, 0.3, -0.14, 0.03, 0.2, 0.012, DARK); }),
    pump: mk(m => { m.box(0, 0.05, 0, 0.42, 0.05, 0.32, [90, 90, 86]); m.box(0, 0.75, 0, 0.3, 0.65, 0.2, [150, 54, 44]); m.box(0, 1.08, 0.203, 0.22, 0.16, 0.004, PALE); m.box(0, 1.45, 0, 0.32, 0.05, 0.22, PALE); m.seg(0.31, 1.05, 0, 0.38, 0.35, 0.12, 0.025, 0.025, DARK); m.box(0.4, 0.4, 0.14, 0.03, 0.09, 0.03, [150, 150, 140]); }),
    stall: mk(m => { m.box(0, 0.8, 0, 0.95, 0.03, 0.42, WOOD); for (const sx of [-0.88, 0.88]) for (const sz of [-0.36, 0.36]) m.box(sx, 0.4, sz, 0.035, 0.4, 0.035, WDK); for (const sx of [-0.92, 0.92]) m.box(sx, 1.05, -0.4, 0.04, 1.05, 0.04, WDK); m.seg(0, 2.12, -0.5, 0, 1.92, 0.6, 1.05, 0.02, [140, 62, 50]); m.box(-0.5, 0.92, 0, 0.18, 0.09, 0.14, OLV); m.box(0.1, 0.89, 0.05, 0.13, 0.06, 0.1, CANV); m.box(0.55, 0.95, -0.05, 0.1, 0.12, 0.1, [60, 70, 90]); }),
    bolt: mk(m => { m.seg(0, 0, 0, 0, 0.42, 0, 0.011, 0.011, [70, 58, 44]); m.box(0, 0.4, 0, 0.03, 0.03, 0.004, [200, 60, 50]); })
  };
  const Rv = [1, 0, 0], Uv = [0, 1, 0], Fv = [0, 0, -1];
  const put = (mb, m, o, up) => { const s = Math.sin(o.yaw || 0), c = Math.cos(o.yaw || 0); Rv[0] = c; Rv[1] = 0; Rv[2] = s; Uv[0] = 0; Uv[1] = 1; Uv[2] = 0; Fv[0] = s; Fv[1] = 0; Fv[2] = -c; m.emit(mb, o.x, o.y + (up || 0), o.z, Rv, Uv, Fv); };
  F.writeLoot = function (mb, cam) {
    if (!L.ready || !F.rec) return;
    const nearer = (o, d) => Math.abs(o.x - cam.x) < d && Math.abs(o.z - cam.z) < d;
    for (const c of L.list) { if (!nearer(c, 90)) continue; const mm = M[c.kind]; put(mb, mm[mm.length > 1 && !F.lootReady(c) ? 1 : 0], c); }
    for (const s of L.stash) if (nearer(s, 60)) put(mb, M.stash, s);
    for (const b of F.isl.bags) if (b.stock < 0 && nearer(b, 80)) put(mb, b.pk ? M.pack : M.bag, b);
    for (const p of L.pumps) if (nearer(p, 260)) put(mb, M.pump, p);
    for (const t of L.traders) {
      if (!nearer(t, 300)) continue; if (!t.shop) put(mb, M.stall, t);
      if (F.traderState(t.k)) continue;
      const P = t.P, d = Math.hypot(t.x - cam.x, t.z - cam.z); P.sit = 0; P.fp = false; P.noHead = false; P.dead = 0; P.lie = 0; P.aim = 0; P.aimPitch = 0; P.alert = 0; P.carry = 0; P.hands = P.feet = null; P.headYaw = Math.sin(F.clock * 0.4 + t.k) * 0.5; P.flinch = 0; P.gun = null; P.extra = null; P.handTurn = 0; P.wheelTurn = 0;
      P.t = F.clock; P.seed = 90 + t.k; P.ph = 0; P.walk = 0; P.run = 0; P.crouch = 0;
      const o = t.shop ? 0 : 0.85; G.Figure.write(mb, t.kit, t.x - Math.sin(t.yaw) * o, t.y, t.z + Math.cos(t.yaw) * o, t.yaw, P, d > 60);
    }
    for (const b of F.bolts) {
      if (!nearer(b, 50)) continue; const u = [-b.dir[0], -b.dir[1], -b.dir[2]]; let r = [u[2], 0, -u[0]]; const rl = Math.hypot(r[0], r[2]); r = rl < 0.05 ? [1, 0, 0] : [r[0] / rl, 0, r[2] / rl];
      M.bolt.emit(mb, b.x - u[0] * 0.1, b.y - u[1] * 0.1, b.z - u[2] * 0.1, r, u, [r[1] * u[2] - r[2] * u[1], r[2] * u[0] - r[0] * u[2], r[0] * u[1] - r[1] * u[0]]);
    }
  };
  // Nothing walks through a crate: anyone standing in one is moved to its edge.
  F.lootPush = function (c) {
    if (!L.ready) return;
    const push = (o, rad) => { const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz); if (d < rad && d > 0.01 && Math.abs(c.y - o.y) < 1.2) { c.x = o.x + dx / d * rad; c.z = o.z + dz / d * rad; } };
    for (const o of L.list) if (Math.abs(o.x - c.x) < 3 && Math.abs(o.z - c.z) < 3) push(o, o.kind === 'stock' ? 1.25 : o.room ? 0.95 : 0.72);
    for (const o of L.stash) push(o, 0.78); for (const o of L.pumps) push(o, 0.62); for (const o of L.traders) if (!o.shop) push(o, 0.95);
  };
  // On the map: lost packs, and the traders and pumps the squad has come across.
  F.mapExtra = function (g, X, Z) {
    if (!L.ready) return; g.font = '11px Consolas, monospace'; g.textAlign = 'center';
    const label = (x, z, t, col) => { const wd = g.measureText(t).width + 8; g.fillStyle = 'rgba(12,13,10,0.72)'; g.fillRect(x - wd / 2, z + 7, wd, 14); g.fillStyle = col; g.fillText(t, x, z + 18); g.fillRect(x - 3, z - 3, 6, 6); };
    if (F.lay('trade')) L.traders.forEach(t => { const i = F.world.spots.places.findIndex(p => p.name === t.village); if (F.dev || F.known[i]) { g.fillStyle = '#d8d2bd'; g.beginPath(); g.arc(X(t.x), Z(t.z), 3, 0, 6.3); g.fill(); } });
    if (F.lay('trade')) for (const p of L.pumps) if (F.dev || F.seenAt(p.x, p.z)) label(X(p.x), Z(p.z), 'FUEL', '#d8d2bd');
    if (F.facMap && F.lay('fac')) F.facMap(g, X, Z, label); if (F.jobMap) F.jobMap(g, X, Z, label);
    for (const b of F.isl.bags) { if (!b.pk) continue; const f = b.stock >= 0 ? F.world.spots.foes[b.stock] : null; label(X(f ? f.x : b.x), Z(f ? f.z : b.z), (b.own + '\'s pack').toUpperCase() + (f ? ' (TAKEN)' : ''), '#e05040'); }
  };
  void clamp;
})(window.G);
