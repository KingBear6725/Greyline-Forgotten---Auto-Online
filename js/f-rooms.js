'use strict';
// Greyline, Forgotten - (0.23) nine locked supply rooms (the ninth, on the oil rig, since 0.26): small concrete stores near the places that matter, each with a
// steel door. The key is in a tin hidden close by, or on one of the guards of the place; a breach charge does it loudly.
// They are put down after every older place (this wraps G.places15 last of all), their crates after every older crate,
// so an old save still fits. Which keys are found and which doors are open is F.isl.rm (one bit a room): the host decides,
// it is saved with the island, and every machine locks and unlocks its own doors by it.
(function (G) {
  const F = G.F, NS = { solid: false };
  const toast = (t, s) => { if (F.hud) F.hud.toast(t, s || 4); };
  // [the place it stands by, what it is called, what is in it, the men who carry its key ('' = the key is hidden)]
  const AT = [['garrison', 'Garrison Base', 'ammo', 'garrison'], ['airstrip', 'The Airstrip', 'works', 'airstrip'], ['restricted', 'the Restricted Area', 'papers', 'restricted'], ['varnock', 'Port Varnock', 'med', 'varnock'],
    ['radar', 'the Radar Station', 'radio', ''], ['mine', 'The Mine', 'works', ''], ['lighthouse', 'the lighthouse', 'sea', ''], ['chapel1', 'the chapel', 'med', ''],
    ['oilrig', 'the oil rig', 'ammo', 'oilrig']];          // (0.26: the ninth stands on the rig itself: rigs.js)
  const R = F.rooms = { AT, doors: [], keys: [] };

  // ---------------------------------------------------------------- where they stand: the nearest dry, level, open ground, door toward the place
  const p15 = G.places15;
  G.places15 = function (w, api) {
    if (p15) p15(w, api);
    const V = G.V, CELL = G.CELL, hA = (x, z) => w.heightAt(x, z), wet = (x, z) => w.waterAt(x, z) > hA(x, z) - 0.3;
    const road = (x, z) => w.roadMask[Math.round(z / CELL) * V + Math.round(x / CELL)] > 60;
    const clear = (x, z) => w.sites.every(s => Math.hypot(s.x - x, s.z - z) > (s.type === 'bridge' || s.type === 'falls' ? 30 : (s.r || 12)) + 9);
    const ring = (x, z, r, fn) => { for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832; if (fn(x + Math.cos(a) * r, z + Math.sin(a) * r)) return true; } return false; };
    AT.forEach((q, i) => {
      const at = w.sites.find(s => s.name === q[0]); if (!at) return; let best = null, bs = 1e9;
      for (let rr = 24; rr <= 260 && !(best && rr > bs * 12 + 60); rr += 6) for (let k = 0; k < 48; k++) {
        const a = k / 48 * 6.2832, x = at.x + Math.cos(a) * rr, z = at.z + Math.sin(a) * rr;
        if (hA(x, z) < 1.5 || wet(x, z) || ring(x, z, 11, wet) || road(x, z) || ring(x, z, 6, road) || !clear(x, z)) continue;
        const sv = w.survey(x, z, 6); if (sv > 3) continue; const sc = rr / 12 + sv * 5; if (sc < bs) { bs = sc; best = { x, z, rot: Math.atan2(Math.cos(a), -Math.sin(a)) }; }
      }
      if (best) w.sites.push({ type: 'store23', name: 'store23_' + i, room: i + 1, x: best.x, z: best.z, r: 6, rot: best.rot, y: 0, biome: api.biomeAt(best.x, best.z) });
    });
  };
  const CONC = [132, 132, 124], DARK = [92, 92, 86], STEEL = [96, 104, 98], WOOD = [118, 92, 64], YEL = [176, 138, 52], OLV = [78, 88, 62];
  G.SITE_BUILD.store23 = function (B, s) {
    B.box(0, -0.6, 0, 2.6, 0.62, 2.3, DARK); B.box(0, -0.6, 2.9, 1.1, 0.6, 0.6, DARK);
    B.box(0, 0, -2.15, 2.5, 2.6, 0.15, CONC); for (const x of [-1, 1]) { B.box(x * 2.35, 0, 0, 0.15, 2.6, 2.0, CONC); B.box(x * 1.55, 0, 2.15, 0.95, 2.6, 0.15, CONC); }
    B.box(0, 2.12, 2.15, 0.6, 0.48, 0.15, CONC); B.box(0, 2.6, 0, 2.75, 0.2, 2.5, DARK); B.box(0, 2.22, 2.32, 0.55, 0.22, 0.02, YEL, NS);
    const d = B.door(0, 0.02, 2.15, 1.16, 2.08, STEEL, true, 1, false); d.lock = 'store'; d.locked = d.sealed = true; d.room = s.room;
    // shelves down both sides, a lamp
    for (const x of [-1, 1]) { for (const y of [0.5, 1.1, 1.7]) B.box(x * 2.0, y, -0.3, 0.18, 0.04, 1.4, WOOD, NS); B.box(x * 2.0, 0.54, -1.0, 0.13, 0.22, 0.2, OLV, NS); B.box(x * 1.98, 1.14, 0.3, 0.12, 0.18, 0.26, x > 0 ? [96, 70, 48] : [60, 84, 100], NS); B.box(x * 2.0, 1.74, -0.5, 0.12, 0.16, 0.18, [150, 140, 110], NS); }
    B.light(0, 2.3, 0, 'lamp', { rad: 7, quiet: 1, always: 1, room: B.room(0, 0, 2.35, 2.15, -0.4, 2.7, 0, 0, 0) }); B.box(0, 2.46, 0, 0.1, 0.1, 0.26, [214, 196, 120], { solid: false, e: 255 });
  };

  // ---------------------------------------------------------------- the crates in them and the hidden keys, after all the older loot
  const loot0 = F.initLoot;
  F.initLoot = function () {
    loot0(); const w = F.world, L = F.loot;
    if (!w._rooms) {
      w._rooms = { doors: [], keys: [] };
      for (const s of w.sites) if (s.room) {
        const q = AT[s.room - 1], sn = Math.sin(s.rot), c = Math.cos(s.rot), z0 = -1.45, x = s.x - z0 * sn, z = s.z + z0 * c;
        L.list.push({ id: L.list.length, kind: 'store', room: s.room, th: q[2], x, y: w.floorAt(x, z, s.y + 1), z, yaw: s.rot + Math.PI, fl: 'mil', site: s.name, gun: null, clue: -1, k: -1 });
        w._rooms.doors.push(w.doors.find(d => d.site === s));
        const h = q[3] ? null : F.freeSpot(s.x, s.z, 22, 60, G.hashStr('key23:' + s.name) ^ w.seed, 0.4); if (h) w._rooms.keys.push({ room: s.room, x: h.x, y: h.y, z: h.z });
      }
    }
    R.doors = w._rooms.doors; R.keys = w._rooms.keys;
  };

  // ---------------------------------------------------------------- locked or not, as the island says
  const rm = () => F.isl.rm || (F.isl.rm = { o: 0, k: 0 }), bit = k => 1 << (k - 1);
  R.open = k => !!(rm().o & bit(k)); R.key = k => !!(rm().k & bit(k));
  const name = k => 'the supply room ' + (k === 9 ? 'on ' : 'by ') + AT[k - 1][1];
  R.tick = function () { for (const d of R.doors) { const shut = !R.open(d.room); if (d.sealed !== shut || d.locked !== shut) { d.sealed = d.locked = shut; if (shut && d.open) G.setDoor(F.world, d, false, { now: true, quiet: true }); } } };
  const op0 = F.opMore;
  F.opMore = function (m, from, who) {
    const k = m[1] | 0, ok = k >= 1 && k <= AT.length, I = rm();
    if (m[0] === 'rmk') { if (!ok || R.key(k)) return false; I.k |= bit(k); F.tellAll(who + ' found the key to ' + name(k) + '.', true); return true; }
    if (m[0] === 'rmo') {
      if (!ok || R.open(k) || (m[2] !== 2 && !R.key(k))) return false; I.o |= bit(k); R.tick(); const d = R.doors.find(q => q.room === k);
      if (d) G.setDoor(F.world, d, true, { by: F.byId(from) || F.me, kick: m[2] === 2, time: m[2] === 2 ? 0.15 : undefined });
      F.perks.give(30, 'Supply room opened', from); F.tellAll(who + ' opened ' + name(k) + '.'); return true;
    }
    return op0 ? op0(m, from, who) : false;
  };

  // ---------------------------------------------------------------- the key: in its tin, or on a body
  const dirWord = (x, z) => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(Math.atan2(x, -z) / 0.7854 + 8) % 8];
  R.hint = function (k) {
    const q = AT[k - 1], h = R.keys.find(e => e.room === k), d = R.doors.find(e => e.room === k);
    return q[3] ? 'One of the men at ' + q[1] + ' carries the key.' : h && d ? 'The key is in a tin, about ' + Math.max(10, Math.round(Math.hypot(h.x - d.x, h.z - d.z) / 5) * 5) + ' m to the ' + dirWord(h.x - d.x, h.z - d.z) + '.' : '';
  };
  const body0 = F.bodyMore;
  F.bodyMore = function (e, it) {
    if (body0) body0(e, it);
    // (whoever it is, one body in two has it until it is found, so a lost body never loses the key)
    AT.forEach((q, i) => { if (!q[3] || R.key(i + 1) || R.open(i + 1)) return; const f = F.world.spots.foes.find(o => o.key === q[3]), h = e.home || e; if (f && Math.hypot(h.x - f.x, h.z - f.z) < f.r + 60 && Math.random() < 0.5) F.op(['rmk', i + 1]); });
  };
  const tinAt = () => { const me = F.me; return R.keys.find(h => !R.key(h.room) && !R.open(h.room) && Math.hypot(h.x - me.x, h.z - me.z) < 1.7 && Math.abs(h.y - me.y) < 1.7); };
  const int0 = F.lootInteract;
  F.lootInteract = function (dt, f, held) {
    const h = F.loot.ready && F.rec ? tinAt() : null; if (!h) return int0(dt, f, held);
    F.handsBusy = false; F.prompt = '<b>F</b> take the key out of the tin'; if (f) { F.op(['rmk', h.room]); if (G.Audio.ok) G.Audio.ui(); } return true;
  };
  // At the door itself (f-main.js). True: this has said what there is to do.
  let keyT = 0, saidT = 0;
  R.door = function (d, dt, held) {
    if (!d || !d.room || !d.sealed) return false; const k = d.room;
    if (R.key(k)) { F.prompt = 'Hold <b>F</b> to unlock the supply room'; if (!held) keyT = 0; else if (keyT >= 0) { keyT += dt; F.progress = Math.min(1, keyT / 1.5); F.handsBusy = true; if (keyT >= 1.5) { keyT = -1; F.op(['rmo', k, 1]); } } return true; }
    // (one line: the prompt does not wrap)
    if (F.phys.breach(d, dt, held)) F.prompt = 'Hold <b>F</b> to set a breach charge. ' + R.hint(k);
    else { F.prompt = 'Supply room, locked. ' + R.hint(k); if (held && F.clock > saidT) { saidT = F.clock + 4; toast('This lock cannot be picked or kicked. It needs its key, or a breach charge.'); } }
    return true;
  };

  // ---------------------------------------------------------------- what is drawn: the tins, and the doors on the map until you have been in
  const TIN = (() => { const m = new G.Parts(); m.box(0, 0.07, 0, 0.16, 0.07, 0.11, [150, 58, 44]); m.box(0, 0.145, 0, 0.165, 0.012, 0.115, [196, 176, 120]); m.box(0, 0.09, 0.112, 0.07, 0.03, 0.003, [226, 218, 190]); return m; })();
  const write0 = F.writeLoot;
  F.writeLoot = function (mb, cam) { write0(mb, cam); for (const h of R.keys) if (!R.key(h.room) && !R.open(h.room) && Math.abs(h.x - cam.x) < 70 && Math.abs(h.z - cam.z) < 70) TIN.emit(mb, h.x, h.y, h.z, [1, 0, 0], [0, 1, 0], [0, 0, -1]); };
  // Supply rooms by a place on the map, in words ('' = none).
  R.at = (x, z, r) => { let b = null; for (const d of R.doors) { const q = Math.hypot(d.x - x, d.z - z); if (q < r && F.seenAt(d.x, d.z)) { r = q; b = d; } } return b; };        // the room at a spot on the map
  R.name = d => 'Supply room by ' + AT[d.room - 1][1];
  R.by = function (p) { const k = R.doors.findIndex(d => Math.hypot(d.x - p.x, d.z - p.z) < 300 && w0(d) === p); return k < 0 ? '' : R.say(R.doors[k]); };
  R.say = function (d) { return R.open(d.room) ? 'The supply room here is open.' : R.key(d.room) ? 'A locked supply room stands here, and the squad has its key.' : 'A locked supply room stands here. ' + R.hint(d.room); };
  // the named place it belongs to: the nearest to the place it was put by
  function w0(d) { if (d._pl === undefined) { const s = F.world.sites.find(q => q.name === AT[d.room - 1][0]); let b = null, bd = 1e9; for (const p of F.world.spots.places) { if (p.kind === 's' || p.kind === 'n') continue; const q = Math.hypot(p.x - s.x, p.z - s.z); if (q < bd) { bd = q; b = p; } } d._pl = bd < 250 ? b : null; } return d._pl; }
  const map0 = F.mapExtra;
  F.mapExtra = function (g, X, Z) {
    map0(g, X, Z); if (!F.lay('places') || !F.rec) return; g.font = '11px Consolas, monospace'; g.textAlign = 'center';
    for (const d of R.doors) { const c = F.loot.list.find(q => q.room === d.room); if (!(F.dev || F.seenAt(d.x, d.z)) || !c || F.rec.crates[c.id]) continue; const t = R.open(d.room) ? 'SUPPLY ROOM' : 'LOCKED SUPPLY ROOM', x = X(d.x), z = Z(d.z), wd = g.measureText(t).width + 8; g.fillStyle = 'rgba(12,13,10,0.72)'; g.fillRect(x - wd / 2, z + 7, wd, 14); g.fillStyle = '#e0b060'; g.fillText(t, x, z + 18); g.fillRect(x - 3, z - 3, 6, 6); }
  };
})(window.G);
