'use strict';
// Greyline, Forgotten - stage 4: jobs. The board in every found safehouse (hunts, raids, story leads), work for the
// three villages, the people and things a job is about, and what happens on the island by itself: a landing at night,
// a truck broken down on the road, half a day of bad weather.
// The host decides all of it. It is kept with the island's shared things (F.isl.jb), so it is saved with the island and
// every guest is told. What a guest asks for goes through F.op.
(function (G) {
  const N = G.Net, F = G.F, X = F.fac, IT = F.ITEMS, { clamp } = G, auth = () => N.mode !== 'guest';
  const J = F.jobs = { evMen: [], tvs: [], MAX: 3 }, VIL = ['Hesk', 'Sandvoe', 'Keld'];
  const H = () => F.world.spots.foes, toast = (t, s) => { if (F.hud) F.hud.toast(t, s || 4); }, line = t => { if (F.hud) F.hud.line(null, t); };
  const day = () => Math.floor((F.absH - F.DAWN) / 24 + 1e-6), hr = h => { h = ((h % 24) + 24) % 24; const a = Math.floor(h), b = Math.floor((h - a) * 60); return (a < 10 ? '0' : '') + a + ':' + (b < 10 ? '0' : '') + b; };
  const night = () => { const h = F.absH % 24; return h < F.DAWN - 1e-4 || h >= F.DUSK - 1e-4; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const keyOf = e => (e ? (e.local ? F.chr.key : e.key) : ''), rnd = (a, b) => a + Math.random() * (b - a), pick = L => L[(Math.random() * L.length) | 0];
  const changed = () => F.islChanged();

  // ---------------------------------------------------------------- what is kept
  // open = what can be taken, on = what is being done, done = the named jobs finished, back = a named job: the hour it can
  // be tried again, ev = what is going on tonight or today, wx = bad weather, f = the three key finds (s 0 where it lies or
  // was dropped, 1 carried, 2 brought in), up = the safehouse upgrades, tank = fuel cans in the store, tools = traps set out
  F.jobFresh = () => ({ n: 1, day: -1, hd: -9, open: [], on: [], done: [], back: {}, ev: null, wx: null, f: [0, 1, 2, 3].map(() => ({ s: 0, x: 0, y: 0, z: 0, by: null })), up: { wb: 0, rd: 0, gr: 0, jt: 0 }, tank: 0, tools: [] });
  const KINDS = ['hunt', 'take', 'steal', 'blow', 'carry', 'find', 'lost', 'free', 'fetch', 'ev', 'drop', 'cutter'];
  const num = (v, d) => (isFinite(+v) ? +v : d || 0);
  function jobFix(q) {
    if (!q || typeof q !== 'object' || KINDS.indexOf(q.k) < 0 || !isFinite(q.x) || !isFinite(q.z)) return null;
    const o = { id: q.id | 0, nk: String(q.nk || '').slice(0, 12), k: q.k, v: clamp(q.v | 0, -1, 2), to: clamp(q.to | 0, -1, 2), t: String(q.t || 'A job').slice(0, 60), d: String(q.d || '').slice(0, 400), h: String(q.h || '').slice(0, 200), x: +q.x, z: +q.z, r: clamp(num(q.r, 80), 10, 600), p: q.p === undefined ? -1 : q.p | 0, st: clamp(q.st | 0, 0, 2), lim: num(q.lim), end: num(q.end), gd: num(q.gd), pay: { it: [], st: [], att: 0, tip: 0 } };
    const p = q.pay || {}; o.pay.it = (p.it || []).filter(s => s && IT[s[0]] && s[1] > 0).map(s => [s[0], Math.min(s[1] | 0, 400)]); o.pay.st = (p.st || []).filter(s => s && s[0] >= 0 && s[0] < 3).map(s => [s[0] | 0, clamp(+s[1] || 0, -40, 60)]); o.pay.att = p.att ? 1 : 0; o.pay.tip = p.tip ? 1 : 0;
    if (q.th) o.th = { n: String(q.th.n || 'the thing').slice(0, 40), m: String(q.th.m || 'box'), x: num(q.th.x), y: num(q.th.y), z: num(q.th.z), hv: q.th.hv ? 1 : 0, by: null };
    if (q.npc) o.npc = { n: String(q.npc.n || 'the islander').slice(0, 30), x: num(q.npc.x), y: num(q.npc.y), z: num(q.npc.z), yaw: num(q.npc.yaw), st: q.npc.st === 1 ? 3 : q.npc.st | 0, hp: clamp(num(q.npc.hp, 100), 1, 100), by: -1, vi: -1, se: -1 };
    if (q.boss) o.boss = { n: String(q.boss.n || 'the man').slice(0, 30), look: q.boss.look | 0, gen: -1, idx: -1, dead: q.boss.dead ? 1 : 0 };
    if (q.bl) o.bl = { n: String(q.bl.n || 'it').slice(0, 40), m: String(q.bl.m || 'drums'), x: num(q.bl.x), y: num(q.bl.y), z: num(q.bl.z), st: q.bl.st === 2 ? 2 : 0 };
    if (q.clue !== undefined) o.clue = q.clue | 0; if (q.f !== undefined) o.f = clamp(q.f | 0, 0, 3); if (q.ev) o.ev = q.ev | 0; if (q.lead) o.lead = 1;
    return o;
  }
  F.jobFix = function (i) {
    const o = F.jobFresh(); if (!i || typeof i !== 'object') return o;
    o.n = Math.max(1, i.n | 0); o.day = i.day === undefined ? -1 : i.day | 0; o.hd = i.hd === undefined ? -9 : i.hd | 0;
    o.open = (i.open || []).map(jobFix).filter(Boolean).slice(0, 30); o.on = (i.on || []).map(jobFix).filter(Boolean).slice(0, 3); o.done = (i.done || []).map(s => String(s).slice(0, 12)).slice(0, 60);
    for (const k in i.back || {}) o.back[String(k).slice(0, 12)] = +i.back[k] || 0;
    if (i.ev && i.ev.k) o.ev = { k: i.ev.k | 0, s: i.ev.s | 0, sd: i.ev.sd ? 1 : 0, n: i.ev.n | 0, h0: +i.ev.h0 || 0, h1: +i.ev.h1 || 0, cl: i.ev.cl ? 1 : 0, dn: i.ev.dn ? 1 : 0, ti: clamp(i.ev.ti | 0, 0, 2) };
    if (i.wx && i.wx.k) o.wx = { k: i.wx.k === 'fog' ? 'fog' : 'storm', h0: +i.wx.h0 || 0, h1: +i.wx.h1 || 0 };
    if (Array.isArray(i.f)) o.f = [0, 1, 2, 3].map(k => { const q = i.f[k] || {}; return { s: q.s === 2 ? 2 : 0, x: num(q.x), y: num(q.y), z: num(q.z), by: null }; });
    for (const k of ['wb', 'rd', 'gr', 'jt']) o.up[k] = clamp(i.up ? i.up[k] | 0 : 0, 0, 3); o.tank = clamp(i.tank | 0, 0, 30);
    o.tools = (i.tools || []).filter(t => t && /^(wire|snare|noise)$/.test(t.k) && isFinite(t.x) && isFinite(t.z)).slice(-16).map(t => ({ id: t.id | 0, k: t.k, x: +t.x, y: num(t.y), z: +t.z, yaw: num(t.yaw), s: t.k === 'noise' ? 0 : t.s ? 1 : 0, own: String(t.own || '').slice(0, 14) }));
    return o;
  };
  const S = J.s = () => F.isl.jb || (F.isl.jb = F.jobFresh());

  // ---------------------------------------------------------------- places to put things
  const PX = k => H().findIndex(f => f.key === k), site = n => F.world.sites.find(s => s.name === n);
  const spot = (x, z, r0, r1, rad) => F.freeSpot(x, z, r0, r1, (Math.random() * 1e9) | 0, rad || 0.8) || { x, z, y: F.world.heightAt(x, z) };
  const held = k => k >= 0 && !X.empty(k);
  // The marked area: a circle that has the spot somewhere inside it, not at the middle.
  function area(j, q, r) { const a = Math.random() * 6.2832, d = r * (0.25 + Math.random() * 0.4); j.x = Math.round(q.x + Math.cos(a) * d); j.z = Math.round(q.z + Math.sin(a) * d); j.r = r; return j; }
  const thing = (n, m, q, hv) => ({ n, m, x: q.x, y: q.y, z: q.z, hv: hv ? 1 : 0, by: null });
  // Beaches where a boat can come in, and lonely stretches of road where a truck can break down. The same on every machine.
  function spots() {
    if (J.SP && J.SPw === F.world) return J.SP; const w = F.world, m = w.spots.mid, out = { land: [], road: [] }; J.SPw = w;
    const clear = (x, z, d) => H().every(f => Math.hypot(f.x - x, f.z - z) > f.r + d) && w.spots.villages.every(v => Math.hypot(v.x - x, v.z - z) > v.r + d) && w.spots.safehouses.every(h => Math.hypot(h.x - x, h.z - z) > d + 20) && w.sites.every(s => Math.hypot(s.x - x, s.z - z) > (s.r || 10) + 35);
    for (let i = 0; i < 90; i++) {
      const a = i / 90 * 6.2832, c = Math.cos(a), s = Math.sin(a); let r = 600, dry = 0, wet = 0; for (; r < 3900 && wet < 8; r += 10) { if (w.heightAt(m.x + c * r, m.z + s * r) < 0.5) wet++; else { wet = 0; dry = r; } }
      const x = m.x + c * (dry - 7), z = m.z + s * (dry - 7); if (wet < 8 || w.heightAt(x, z) > 3.5 || w.slopeAt(x, z) > 0.28 || !clear(x, z, 170) || out.land.some(q => Math.hypot(q.x - x, q.z - z) < 700)) continue;
      out.land.push({ x, z, dx: c, dz: s, bx: m.x + c * (dry + 5), bz: m.z + s * (dry + 5) });
    }
    for (const rd of w.roads) for (let i = 4; i < rd.pts.length - 4; i++) {
      const q = rd.pts[i], n = rd.pts[i + 1]; if (w.slopeAt(q[0], q[1]) > 0.2 || w.waterAt(q[0], q[1]) > w.heightAt(q[0], q[1]) - 0.3 || !clear(q[0], q[1], 150) || out.road.some(p => Math.hypot(p.x - q[0], p.z - q[1]) < 600)) continue;
      out.road.push({ x: q[0], z: q[1], yaw: Math.atan2(n[0] - q[0], -(n[1] - q[1])) });
    }
    return (J.SP = out);
  }
  J.spots = spots;
  const FINDS = [['The Mine', 'mine', 'tool chest', 'chest'], ['Gannet Head', 'gannet', 'field radio set', 'set'], ['The Airstrip', 'airstrip', 'engine hoist', 'hoist'], ['Port Varnock', 'varnock', 'boat winch', 'winch']];
  // The three key finds lie where they lie from the start, whether or not anyone has taken the job.
  function finds() {
    if (J.FD && J.FDw === F.world) return J.FD; if (!F.loot.ready) return []; J.FDw = F.world;
    return (J.FD = FINDS.map((q, i) => { const s = site(q[1]) || H()[PX(q[1])] || F.world.spots.mid, p = F.freeSpot(s.x, s.z, 6, 34, 7100 + i * 37, 0.9) || { x: s.x, z: s.z, y: F.world.heightAt(s.x, s.z) }; return { n: q[2], m: q[3], x: p.x, y: p.y, z: p.z }; }));
  }
  J.finds = finds;

  // ---------------------------------------------------------------- the named jobs: each is done once
  const LOOKS = [['a long tan coat', { coat: [156, 132, 92] }], ['a red scarf and no hat', { scarf: [176, 48, 38], hat: '' }], ['a white cap', { hat: 'cap', hatCol: [226, 222, 210] }], ['a dark blue coat', { coat: [52, 66, 104] }], ['a yellow oilskin', { coat: [196, 166, 52] }], ['a black coat and a red cap', { coat: [38, 38, 40], hat: 'beanie', hatCol: [170, 44, 36] }]];
  const boss = (n, look) => ({ n, look, gen: -1, idx: -1 }), at = k => { const f = H()[PX(k)]; return { x: f.x, z: f.z, r: f.r + 30, p: PX(k) }; };
  const hunt = (k, n, look, o) => () => (held(PX(k)) ? Object.assign({ k: 'hunt', boss: boss(n, look) }, at(k), o) : null);
  const NAMED = {
    tools: { v: -1, mk: () => S().f[0].s === 2 ? null : area({ k: 'fetch', f: 0, t: 'The miners\' tools', d: 'The miners left a chest of good steel tools behind when they were shipped off. With tools like that the squad could set up a workbench.', h: 'A tool chest lies somewhere about The Mine. It is heavy. Bring it to any safehouse you have found.', pay: { it: [['scrap', 6], ['part', 2]] } }, finds()[0], 70) },
    hill: { v: -1, mk: () => held(PX('cpHill')) ? Object.assign({ k: 'take', t: 'Open the hill road', d: 'The checkpoint on the hill road stops everyone who goes north from Hesk and takes what it likes. Clear it, and the road is open for a few days.', h: 'Clear every man at the checkpoint on the hill road.', pay: { it: [['rifle', 60], ['band', 2], ['silver', 1]], st: [[0, 8]] } }, at('cpHill')) : null },
    rennick: { v: -1, mk: hunt('camp', 'Rennick', 0, { t: 'Rennick', d: 'Rennick runs the camp above Hesk. He counts what comes off the boats, and he decides who in the village goes short. He wears a long tan coat and lets everyone see it.', h: 'Find Rennick at the smuggler camp. He wears a long tan coat.', pay: { it: [['silver', 2], ['shell', 20]], st: [[0, 10]], att: 1 } }) },
    set: { v: -1, mk: () => S().f[1].s === 2 ? null : area({ k: 'fetch', f: 1, t: 'A set that still talks', d: 'The smugglers on Gannet Head have an army field radio that works. With that and an aerial, a safehouse could hear the whole island.', h: 'A field radio set is somewhere in the smugglers\' place on Gannet Head. It is heavy. Bring it to any safehouse you have found.', pay: { it: [['radio', 3], ['rifle', 40]] } }, finds()[1], 60) },
    hoist: { v: -1, mk: () => S().f[2].s === 2 ? null : area({ k: 'fetch', f: 2, t: 'Heavy lifting', d: 'The ground crews at The Airstrip had a hoist that could lift an engine clean out. The garrison has no more use for it than the gulls do, but it will not see it that way.', h: 'An engine hoist stands somewhere on The Airstrip. The garrison holds it. The hoist is heavy; a car helps. Bring it to any safehouse you have found.', pay: { it: [['part', 3], ['fuel', 1]] } }, finds()[2], 90) },
    winch: { v: -1, mk: () => S().f[3].s === 2 ? null : area({ k: 'fetch', f: 3, t: 'A winch for the jetty', d: 'The boatyard in Port Varnock had a hand winch that could pull a trawler up a slip. With that bolted down by the water, the squad could look after boats of its own.', h: 'A boat winch is somewhere in Port Varnock. The smugglers hold the town. It is heavy; a car helps. Bring it to any safehouse you have found.', pay: { it: [['part', 2], ['scrap', 8], ['fuel', 1]] } }, finds()[3], 70) },
    rock: { v: -1, mk: () => held(PX('fortrock')) ? Object.assign({ k: 'take', t: 'The light in the bay', d: 'The smugglers on Fort Rock sweep the bay with a searchlight every night, and their patrol boats lie up behind it. Put them off the rock and the bay is open for a few days: one of the two boats will not sail while nobody is there to send it.', h: 'Clear every man on Fort Rock, in the middle of the bay. You will need a boat.', pay: { it: [['silver', 2], ['rifle', 90], ['medkit', 1]], st: [[1, 8]], att: 1 } }, at('fortrock')) : null },
    fuel: { v: -1, mk: () => { const k = PX('harbour'); if (!held(k)) return null; const f = H()[k], q = spot(f.x, f.z, 4, 30, 1.2); return area({ k: 'blow', p: k, t: 'The fuel dump', d: 'Every gun truck on the roads is filled from one stack of drums at Port Varnock harbor. Nobody would miss it but the smugglers.', h: 'Set a charge on the fuel drums at Port Varnock harbor, and be well clear when it goes.', bl: { n: 'the fuel drums', m: 'drums', x: q.x, y: q.y, z: q.z, st: 0 }, pay: { it: [['silver', 2], ['rifle', 80], ['shot', 1]], tip: 1 } }, q, 50); } },
    dray: { v: -1, mk: hunt('tolvick', 'Dray', 3, { t: 'Dray the ferryman', d: 'Dray brings the smugglers\' boats in without a light, on any night, in any sea. There is nobody else who can. He wears a dark blue coat, and you will find him at Tolvick.', h: 'Find Dray at Tolvick. He wears a dark blue coat.', pay: { it: [['instr', 1], ['rifle', 60], ['medkit', 1]], st: [[1, 10]], att: 1 } }) },
    siren: { v: -1, mk: () => { const k = PX('garrison'); if (!held(k)) return null; const f = H()[k], q = spot(f.x, f.z, 8, 36, 1.2); return area({ k: 'blow', p: k, t: 'Lights out', d: 'The garrison\'s generator has been running for thirty years. It keeps the lamps lit and the siren ready. It has earned a rest.', h: 'Set a charge on the generator at Garrison Base, and be well clear when it goes.', bl: { n: 'the generator', m: 'gen', x: q.x, y: q.y, z: q.z, st: 0 }, pay: { it: [['docs', 3], ['rifle', 100], ['medkit', 1]], att: 1, tip: 1 } }, q, 55); } },
    jon: { v: 0, mk: () => { const q = spot(F.world.spots.mid.x - 1560, F.world.spots.mid.z + 1180, 10, 120); return area({ k: 'lost', t: 'Marta\'s brother', d: 'My brother Jon went out on Dunmore Moss after a sheep and did not come home. He knows the moss. He would be back if he could walk.', h: 'Look for Jon on Dunmore Moss, west of Hesk. Take a bandage with you.', npc: { n: 'Jon', x: q.x, y: q.y, z: q.z, yaw: 0, st: 0, hp: 100, by: -1, vi: -1, se: -1 }, pay: { it: [['fuel', 2], ['shell', 16]], st: [[0, 18]], tip: 1 } }, q, 130); } },
    nils: { v: 1, mk: () => { const k = PX('varnock'); if (!held(k)) return null; const f = H()[k], q = spot(f.x, f.z, 3, 22); return area({ k: 'free', p: k, lim: 60, t: 'The apprentice', d: 'They took Nils, who works for me, because he can mend an engine. He is in Port Varnock mending theirs. He is nineteen. Please do not let him be hurt.', h: 'Nils is held in Port Varnock. Cut him loose and bring him home to Sandvoe, on foot or in a car.', npc: { n: 'Nils', x: q.x, y: q.y, z: q.z, yaw: 0, st: 0, hp: 100, by: -1, vi: -1, se: -1 }, pay: { it: [['part', 4], ['rifle', 100]], st: [[1, 22]], att: 1 } }, q, 60); } },
    bay: { v: 2, mk: () => { const s = site('radar'), q = spot(s.x, s.z, 5, 34); return area({ k: 'find', t: 'The sick bay\'s chest', d: 'When the army left, the Radar Station\'s sick bay was still stocked. I have written down what should be in the chest. Half the village could use it. Bring it to me, and perhaps I will have misjudged you.', h: 'A white medicine chest is somewhere about the Radar Station. Bring it to Elspeth in Keld.', th: thing('the medicine chest', 'med', q), pay: { it: [['medkit', 1], ['band', 4]], st: [[2, 24]] } }, q, 60); } },
    burner: { v: 0, need: () => X.rank(0) >= 1, mk: hunt('cpNeck', 'Coll Vane', 4, { v: 0, to: 0, t: 'The man who burned the farm', d: 'There was a family in the farm west of here until Coll Vane wanted their boat. He stands at the checkpoint on the neck of Gannet Head now, in a yellow oilskin that was not his.', h: 'Find Coll Vane at the checkpoint on the neck of Gannet Head. He wears a yellow oilskin.', pay: { it: [['silver', 2], ['fuel', 1], ['shell', 20]], st: [[0, 20]], att: 1 } }) },
    ansa: { v: 2, need: () => X.rank(2) >= 1, mk: () => { const k = PX('gannet'); if (!held(k)) return null; const f = H()[k], q = spot(f.x, f.z, 3, 16); return area({ k: 'free', p: k, lim: 60, t: 'The midwife', d: 'Ansa delivered half the people you have met here. The smugglers took her to Gannet Head to sew up their wounded, and they have not brought her back.', h: 'Ansa is held on Gannet Head. Cut her loose and bring her home to Keld, on foot or in a car.', npc: { n: 'Ansa', x: q.x, y: q.y, z: q.z, yaw: 0, st: 0, hp: 100, by: -1, vi: -1, se: -1 }, pay: { it: [['medkit', 2], ['shot', 1]], st: [[2, 26]], tip: 1, att: 1 } }, q, 60); } },
    // (0.8) work that needs a boat
    oil: { v: 0, need: () => S().done.indexOf('jon') >= 0, mk: () => { const s = site('heskDock'), m = F.world.spots.mid; if (!s) return null; const c = Math.cos(s.rot), n = Math.sin(s.rot), q = spot(s.x + 2.5 * c + 5 * n, s.z + 2.5 * n - 5 * c, 0, 8), t = F.freeSpot(m.x + 700, m.z + 2760, 6, 34, 4411, 1) || { x: m.x + 700, z: m.z + 2760 }; return { k: 'drop', x: t.x, z: t.z, r: 14, t: 'Oil for the lamp', d: 'There is a small island off the south shore. Old Ebbe keeps a lamp there, so our boats can find the way home, and he will not come in. He has had no oil for a week. He does not like visitors. Just leave it where he will see it.', h: 'Take the barrel of lamp oil from Hesk\'s jetty by boat to the small island off the south shore, and put it down at the mark.', th: thing('the barrel of lamp oil', 'drums1', q, 1), pay: { it: [['fuel', 2], ['silver', 1], ['shell', 20]], st: [[0, 16]] } }; } },
    cutter: { v: 1, need: () => X.rank(1) >= 1, mk: () => { const T = F.rides.T.find((T, i) => F.rides.boats[i] && F.rides.boats[i].ai); if (!T) return null; const x = T.pts.reduce((a, q) => a + q[0], 0) / T.pts.length, z = T.pts.reduce((a, q) => a + q[1], 0) / T.pts.length; return { k: 'cutter', x, z, r: 420, t: 'One boat fewer', d: 'The smugglers\' two grey boats run down anything that puts to sea. My cousin was in a rowing boat. Sink one of them, or leave it with nobody aboard; I do not mind which.', h: 'Sink one of the smugglers\' patrol boats out in the bay, or deal with both men aboard.', pay: { it: [['part', 4], ['rifle', 120], ['medkit', 1]], st: [[1, 20]], att: 1 } }; } },
    ward: { v: 2, need: () => S().done.indexOf('bay') >= 0, mk: () => { const k = PX('quarantine'), s = site('quarantine'); if (!held(k)) return null; const q = spot(s.x, s.z, 12, 44); return area({ k: 'steal', p: k, t: 'What they gave them', d: 'They sent men to Morrow Isle who were not sick, and gave them something. My husband was one of them. If any of it is still there, I want to know what it was. The soldiers out there think they are still keeping a fever in.', h: 'Find the sealed medicine case at the quarantine station on Morrow Isle, off the west shore, and bring it to Elspeth in Keld. You will need a boat.', th: thing('the sealed medicine case', 'med', q), pay: { it: [['medkit', 2], ['shot', 2]], st: [[2, 26]], tip: 1 } }, q, 60); } },
    // the story's leads: offered by the evidence wall, one after another. need = how many papers the squad must have
    s1: { v: -1, lead: 1, papers: 1, mk: () => { const s = site('mast1'), q = spot(s.x, s.z, 8, 60); return area({ k: 'find', clue: 8, t: 'The camp under the mast', d: 'Somebody has inked a small cross on the back of the paper, beside a drawing of a mast on a hill. Soldiers camped there not long ago, and their call sign was Harrow.', h: 'Search the ground round the lone mast in the east, above The Mine\'s road.', th: thing('a map case', 'sat', q), pay: { it: [['rifle', 60], ['band', 2]], tip: 1 } }, q, 80); } },
    s2: { v: -1, lead: 1, papers: 3, after: 's1', mk: () => { const s = H()[PX('airstrip')], q = spot(s.x, s.z, 10, 60); return area({ k: 'steal', p: PX('airstrip'), clue: 9, t: 'Last month\'s freight', d: 'Nobody is meant to land on Haldrey, and yet freight is still signed for at The Airstrip. Whoever signs for it will have kept a book.', h: 'Find the freight book on The Airstrip. The garrison holds it.', th: thing('the freight book', 'sat', q), pay: { it: [['docs', 2], ['rifle', 80]], att: 1 } }, q, 90); } },
    s3: { v: -1, lead: 1, papers: 5, after: 's2', mk: () => { const s = site('minehead') || site('mine'), q = spot(s.x, s.z, 5, 40); return area({ k: 'find', clue: 10, t: 'Gallery 4', d: 'The army sealed a gallery of The Mine and paid the miners not to ask. Somebody at the mine head may have asked anyway.', h: 'Search round the mine head, east of The Mine.', th: thing('a tape reel', 'reel', q), pay: { it: [['medkit', 1], ['radio', 3]], tip: 1 } }, q, 60); } },
    s4: { v: -1, lead: 1, papers: 7, after: 's3', mk: () => { const s = H()[PX('varnock')], q = spot(s.x, s.z, 5, 45); return area({ k: 'steal', p: PX('varnock'), clue: 11, t: 'Who the smugglers answer to', d: 'Smugglers do not hold a harbor, a town and three roads by themselves. Somebody who knows how is telling them what to do, and he writes it down.', h: 'Find the orders the smugglers keep in Port Varnock.', th: thing('a packet of orders', 'sat', q), pay: { it: [['silver', 3], ['rifle', 100]], att: 1, tip: 1 } }, q, 70); } },
    s5: { v: -1, lead: 1, papers: 9, after: 's4', mk: () => { const s = site('restricted'), w = F.world, c = Math.cos(s.rot || 0), n = Math.sin(s.rot || 0); let q = null; for (const [lx, lz] of [[-28, -80.3], [34, -80.3], [-70, -80.3], [102.3, -22], [-102.3, 18], [-60, 80.3], [60, 80.3]]) { const x = s.x + lx * c - lz * n, z = s.z + lx * n + lz * c, h = w.heightAt(x, z); if (w.waterAt(x, z) < h - 0.2 && w.slopeAt(x, z) < 0.4) { q = { x, z, y: w.floorAt(x, z, h + 0.5) }; break; } } q = q || { x: s.x + 102.3, z: s.z, y: w.heightAt(s.x + 102.3, s.z) }; return area({ k: 'find', p: PX('restricted'), clue: 12, t: 'To the wire', d: 'Everything points at the Restricted Area: the sealed gallery, the freight, the voided pass, Harrow\'s route. Go and look at the fence.', h: 'Walk the outside of the Restricted Area\'s fence and look for anything that should not be there. The garrison watches it.', th: thing('something tied to the wire', 'sat', q), pay: { it: [['medkit', 2], ['rifle', 120], ['shot', 1]], att: 1, tip: 1 } }, q, 70); } },
    // (0.13) Morrow Isle: once the squad has Dr Lennox's notebook, the wall sends it down into the cold room under the hospital
    mrec: { v: -1, lead: 1, papers: 0, need: () => F.isl.clues.indexOf(19) >= 0, mk: () => { const s = site('quarantine'); if (!s || !s.lab) return null; const q = s.lab; return area({ k: 'steal', p: PX('quarantine'), clue: 20, t: 'The cold room', d: 'Dr Lennox wrote down the code to the cold room under the hospital on Morrow Isle so that somebody would find it. Whatever the files down there say, Corvane Group will not want them read.', h: 'Open the cold room under the Morrow Isle hospital with the code from Dr Lennox\'s notebook, and take the patient files. The stair down is at the west end of the ground floor. The garrison holds the island: take a boat, or the causeway at low tide.', th: thing('the patient files', 'sat', q), pay: { it: [['docs', 2], ['medkit', 1], ['rifle', 60]], att: 1 } }, q, 50); } },
  };
  J.NAMED = NAMED;
  const open = () => S().open, has = nk => S().open.some(j => j.nk === nk) || S().on.some(j => j.nk === nk);
  // Put on the board (or the stall) the named jobs whose time has come: three at most on the boards, one at each village.
  function named() {
    const s = S(); let ch = false, nb = s.open.concat(s.on).filter(j => j.nk && !j.lead && j.v < 0).length;
    for (const nk in NAMED) {
      const Q = NAMED[nk]; if (s.done.indexOf(nk) >= 0 || has(nk) || (s.back[nk] || 0) > F.absH) continue;
      if (Q.lead) { if (F.isl.clues.length < Q.papers || (Q.after && s.done.indexOf(Q.after) < 0) || (Q.need && !Q.need())) continue; }
      else if (Q.v < 0) { if (nb >= 3) continue; } else { if (X.rank(Q.v) < 0 || (Q.need && !Q.need()) || s.open.concat(s.on).some(j => j.nk && j.v === Q.v)) continue; }
      const q = Q.mk(); if (!q) { if (Q.lead !== 1 && /^(tools|set|hoist|winch)$/.test(nk)) { s.done.push(nk); ch = true; } continue; }
      const j = jobFix(Object.assign({ nk, v: Q.v, to: Q.v, lead: Q.lead }, q, { id: s.n++, st: 0 })); if (!j) continue; s.open.push(j); ch = true; if (Q.v < 0 && !Q.lead) nb++;
    }
    return ch;
  }

  // ---------------------------------------------------------------- the ordinary ones: a few fresh every morning
  const MEN = ['Garrick', 'Holt', 'Sorley', 'Bram', 'Kettil', 'Osk', 'Fenn', 'Torvald', 'Madoc', 'Ruark', 'Stig', 'Ivo'], NAMES = ['Edda', 'Petter', 'Runa', 'Halvard', 'Signe', 'Olaf', 'Maren', 'Tobias', 'Kari', 'Anders'];
  const PAYS = [[['silver', 1], ['rifle', 60]], [['silver', 1], ['band', 3], ['pistol', 60]], [['medkit', 1], ['rifle', 50]], [['radio', 2], ['shell', 20], ['band', 2]], [['fuel', 1], ['part', 2], ['rifle', 40]], [['docs', 2], ['rifle', 40]], [['shot', 1], ['pistol', 80]]];
  const pay = (k, o) => Object.assign({ it: pick(PAYS).map(s => [s[0], IT[s[0]].st > 5 ? Math.max(5, Math.round(s[1] * k / 5) * 5) : Math.max(1, Math.round(s[1] * k))]), st: [], att: Math.random() < 0.22 ? 1 : 0, tip: Math.random() < 0.3 ? 1 : 0 }, o || {});
  const WILD = /^(ruins|cabin|farm|shelter|hide|wreck|wreckship|stones|chapel|manor|graveyard|depot|mast|crashsite)/;
  // Somewhere lonely, not too far from a village.
  function wild(v) { const V = F.world.spots.villages[v], L = F.world.sites.filter(s => WILD.test(s.type) && !s.folk && Math.hypot(s.x - V.x, s.z - V.z) > 350 && Math.hypot(s.x - V.x, s.z - V.z) < 2100 && s.name !== 'stackRuin' && s.name !== 'stackWreck' && H().every(f => Math.hypot(f.x - s.x, f.z - s.z) > f.r + 90)); const s = pick(L.length ? L : F.world.sites); return { s, q: spot(s.x, s.z, 6, 70) }; }
  const WHAT = { ruins: 'the ruins', cabin: 'a lone cabin', farm: 'an empty farm', shelter: 'a shepherd\'s shelter', hide: 'a hunter\'s hide', wreck: 'a wrecked car', wreckship: 'a ship ashore', stones: 'the standing stones', chapel: 'the chapel', manor: 'the burned manor', graveyard: 'the old graveyard', depot: 'an army depot', mast: 'the lone mast', crashsite: 'the crashed plane' };
  // Things were hidden on the outer islands too, where the soldiers did not look.
  const OUTER = [['the small island off the south shore', 700, 2760], ['the small island off the north-west shore', -2120, -2060], ['the Stacks, off the north-east shore, where the ruin is', 2344, -1784]];
  const boat = f => (f.isle ? ' You will need a boat.' : '');
  const taken = k => S().open.concat(S().on).some(j => j.p === k);
  function raid() {
    const L = H().map((f, k) => k).filter(k => held(k) && !taken(k) && H()[k].key !== 'restricted'); if (!L.length) return null;
    const big = L.filter(k => !H()[k].noStock), small = L.filter(k => H()[k].noStock || H()[k].base <= 3), r = Math.random();
    if (r < 0.34 && big.length) {
      const k = pick(big), f = H()[k], n = pick(MEN), look = (Math.random() * LOOKS.length) | 0, g = X.side(k);
      return Object.assign({ k: 'hunt', p: k, boss: boss(n, look), t: (g ? 'Sergeant ' : '') + n, d: g ? 'Sergeant ' + n + ' still keeps a list of everyone who walks past his post, and what he thinks should be done about them. He wears ' + LOOKS[look][0] + '.' : n + ' has been taking a cut of everything the islanders bring in, and breaking the fingers of those who argue. He wears ' + LOOKS[look][0] + '.', h: 'Find ' + n + ' at ' + X.placeName(f) + '. He wears ' + LOOKS[look][0] + '.' + boat(f), pay: pay(f.isle ? 1.6 : 1.3) }, { x: f.x, z: f.z, r: f.r + 30 });
    }
    if (r < 0.6 && small.length) { const k = pick(small), f = H()[k], g = X.side(k); return { k: 'take', p: k, x: f.x, z: f.z, r: f.r + 35, t: 'Clear ' + X.placeName(f), d: g ? 'Someone on the island would sleep better if the garrison were out of ' + X.placeName(f) + ' for a few days.' : 'The smugglers at ' + X.placeName(f) + ' have had it too easy.', h: 'Clear every man at ' + X.placeName(f) + ', marked on the map.' + boat(f), pay: pay(0.5 + f.base * 0.16) }; }
    if (!big.length) return null; const k = pick(big), f = H()[k], g = X.side(k), q = spot(f.x, f.z, 4, 30, 1.2);
    if (Math.random() < 0.5) { const T = pick(g ? [['a box of codebooks', 'box'], ['the duty roster', 'sat'], ['a crate of night glasses', 'box']] : [['a strongbox', 'box'], ['a sack of mail they took', 'sat'], ['a crate of spirits', 'box']]); return area({ k: 'steal', p: k, t: 'Help yourself', d: (g ? 'The garrison has ' : 'The smugglers have ') + T[0] + ' that somebody would pay well for. Nobody needs to know you were there.', h: 'Bring ' + T[0] + ' out of ' + X.placeName(f) + ' and to any safehouse board.' + boat(f), th: thing(T[0], T[1], q), pay: pay(f.isle ? 1.5 : 1.1) }, q, 55); }
    const T = pick([['the fuel drums', 'drums'], ['the ammunition stack', 'ammo'], ['the generator', 'gen']]);
    return area({ k: 'blow', p: k, t: 'A loud noise', d: 'Set a charge on ' + T[0] + ' at ' + X.placeName(f) + '. ' + (g ? 'The garrison cannot replace it.' : 'The smugglers will have to bring another across by boat.'), h: 'Set a charge on ' + T[0] + ' at ' + X.placeName(f) + ', and be well clear when it goes.' + boat(f), bl: { n: T[0], m: T[1], x: q.x, y: q.y, z: q.z, st: 0 }, pay: pay(1.3) }, q, 55);
  }
  function work(v) {
    const T = F.TRADERS[v], V = F.world.spots.villages[v], r = Math.random(), st = n => [[v, n]];
    if (r < 0.32) { const o = pick([0, 1, 2].filter(q => q !== v && X.rank(q) >= 0).concat(v === 0 ? [1] : [0])), W = F.world.spots.villages[o], g = pick([['a crate of dried fish', 'box'], ['a bundle of nets', 'sat'], ['a crate of lamp oil', 'box'], ['a sack of letters', 'sat'], ['a box of seed', 'box']]); return { k: 'carry', to: o, x: W.x, z: W.z, r: W.r + 15, t: 'Goods for ' + VIL[o], d: 'We used to send a cart to ' + VIL[o] + ' every week. Now nobody dares the road. Take ' + g[0] + ' to ' + F.TRADERS[o].name + ' for me, and you will be thanked at both ends.', h: 'Carry ' + g[0] + ' to ' + F.TRADERS[o].name + ' in ' + VIL[o] + '. If you go down, it lies where you fell.', th: thing(g[0], g[1], V), pay: pay(0.7, { st: [[v, 7], [o, 7]], att: 0 }) }; }
    if (r < 0.4) { const I = pick(OUTER), m = F.world.spots.mid, q = spot(m.x + I[1], m.z + I[2], 4, 30), g = pick([['a tin box of letters', 'box'], ['a ship\'s clock', 'box'], ['a fiddle in its case', 'box']]); return area({ k: 'find', t: 'Out of sight', d: 'Some of us rowed out and hid things where the soldiers would not look. ' + g[0][0].toUpperCase() + g[0].slice(1) + ' is still out there, on ' + I[0] + '. Nobody here has a boat the smugglers would not sink.', h: 'Take a boat to ' + I[0] + ', find ' + g[0] + ', and bring it to ' + T.name + '.', th: thing(g[0], g[1], q), pay: pay(1, { st: st(12) }) }, q, 45); }
    if (r < 0.58) { const q = wild(v), g = pick([['a doctor\'s bag', 'med'], ['a ship\'s clock', 'box'], ['a box of photographs', 'box'], ['a fiddle in its case', 'box'], ['a bundle of fishing gear', 'sat']]); return area({ k: 'find', t: 'Left behind', d: 'There was no time to take everything when they cleared us out. ' + g[0][0].toUpperCase() + g[0].slice(1) + ' was left near ' + (WHAT[q.s.type] || 'the old track') + '. It is not worth much to you. It is to us.', h: 'Look near ' + (WHAT[q.s.type] || 'the old track') + ' for ' + g[0] + ', and bring it to ' + T.name + '.', th: thing(g[0], g[1], q.q), pay: pay(0.7, { st: st(9) }) }, q.q, 95); }
    const n = pick(NAMES), C = [PX('camp'), PX('gannet'), PX('tolvick'), PX('varnock')].filter(k => held(k) && !X.side(k) && !taken(k));
    if (r < 0.8 || !C.length) { const q = wild(v); return area({ k: 'lost', lim: 40, t: n + ' is missing', d: n + ' went out toward ' + (WHAT[q.s.type] || 'the old track') + ' and has not come back. There are snares out there, and worse. Will you look?', h: 'Look for ' + n + ' near ' + (WHAT[q.s.type] || 'the old track') + '. Take a bandage with you.', npc: { n, x: q.q.x, y: q.q.y, z: q.q.z, yaw: 0, st: 0, hp: 100, by: -1, vi: -1, se: -1 }, pay: pay(0.8, { st: st(12) }) }, q.q, 110); }
    const k = pick(C), f = H()[k], q = spot(f.x, f.z, 3, 18); return area({ k: 'free', p: k, lim: 40, t: 'They took ' + n, d: 'The smugglers came in the night and took ' + n + ' to ' + X.placeName(f) + '. They will want something for it, and we have nothing left to give. Bring ' + n + ' home.', h: 'Cut ' + n + ' loose at ' + X.placeName(f) + ' and bring them home to ' + VIL[v] + ', on foot or in a car.', npc: { n, x: q.x, y: q.y, z: q.z, yaw: 0, st: 0, hp: 100, by: -1, vi: -1, se: -1 }, pay: pay(1.2, { st: st(18) }) }, q, 55);
  }
  // Morning: yesterday's ordinary jobs come down, four fresh ones go up.
  function morning() {
    const s = S(); s.day = day(); s.open = s.open.filter(j => j.nk || j.ev);
    const add = (q, v) => { if (!q) return; const j = jobFix(Object.assign({ v, to: v }, q, { id: s.n++, st: 0 })); if (j) s.open.push(j); };
    for (let i = 0; i < 2; i++) add(raid(), -1);
    const Vs = [0, 1, 2].filter(v => X.rank(v) >= 0).sort(() => Math.random() - 0.5); for (const v of Vs.slice(0, 2)) add(work(v), v);
    named();
  }
  // Twice a day, as the island is filled again: what is going on tonight, or today.
  function roll() {
    const s = S(), nt = night(), hd = day() * 2 + (nt ? 1 : 0); if (s.hd === hd) return; const first = s.hd < 0; s.hd = hd;
    s.ev = null; for (const L of [s.open, s.on]) for (let i = L.length - 1; i >= 0; i--) if (L[i].ev && (L === s.open || L[i].st < 2)) { if (L === s.on) tellAll('Too late: ' + L[i].t.toLowerCase() + '. They have gone.'); L.splice(i, 1); }
    const sp = spots(), hear = s.up.rd >= 1;
    if (!first && Math.random() < (nt ? 0.5 : 0.45)) {
      for (const V of J.tvs) if (V.took && V.burnt && !F.squad.some(e => e.here && Math.hypot(e.x - V.x, e.z - V.z) < 400)) { V.took = false; V.evn = -1; }
      const L = nt ? sp.land : sp.road; if (L.length && (nt || J.tvs.some(V => !V.took))) {
        const i = (Math.random() * L.length) | 0, q = L[i]; if (!F.squad.some(e => e.here && Math.hypot(e.x - q.x, e.z - q.z) < 320)) start(nt ? 1 : 2, i, hear);
      }
    }
    if (s.wx && F.absH > s.wx.h1) s.wx = null;
    if (!first && !s.wx && !nt && Math.random() < 0.28) weather(Math.random() < 0.6 ? 'storm' : 'fog', hear);
  }
  function weather(k, hear) { const s = S(); s.wx = { k, h0: F.absH + 1.5 + Math.random() * 3, h1: 0 }; s.wx.h1 = s.wx.h0 + 9 + Math.random() * 4; if (hear) tellAll('The radio room: ' + (k === 'fog' ? 'thick fog' : 'a storm') + ' is coming in at about ' + hr(s.wx.h0) + ', and will stay until about ' + hr(s.wx.h1) + '.', true); }
  function start(k, i, hear) {
    const s = S(), q = (k === 1 ? spots().land : spots().road)[i]; s.ev = { k, s: i, sd: k === 1 ? 0 : Math.random() < 0.5 ? 1 : 0, cl: 0, dn: 0, ti: Math.max(0, J.tvs.findIndex(V => !V.took)), n: s.n++, h0: F.absH, h1: k === 1 ? F.nextDawn() : Math.floor(F.absH / 24) * 24 + F.DUSK };
    const g = s.ev.sd, j = jobFix(area({ id: s.n++, k: 'ev', ev: s.ev.n, v: -1, to: -1, st: 0, end: s.ev.h1, t: k === 1 ? 'A landing tonight' : 'A truck stuck on the road', d: k === 1 ? 'A lamp has been seen on the shore. A boat is in, and the smugglers are unloading it before light.' : (g ? 'A garrison' : 'A smuggler') + ' truck has broken down on an empty stretch of road, loaded, with a few men sitting round it waiting for help.', h: k === 1 ? 'Find the boat on the shore before dawn. Deal with the men, or search what they have landed.' : 'Find the truck before dusk. Deal with the men, or search the load. With two car parts the truck would go again.', pay: pay(1) }, q, hear ? 45 : 150));
    s.open.push(j); if (hear) tellAll('The radio room: ' + (k === 1 ? 'a boat is landing on the shore tonight. ' : 'a ' + (g ? 'garrison' : 'smuggler') + ' truck has broken down on the road. ') + 'It is marked on the map, and on the job board.', true);
    return j;
  }
  J.start = start; J.weather = weather;                              // (for the test scripts)
  const turn0 = X.turn; X.turn = function () { turn0(); if (!auth() || !F.world || !F.loot.ready) return; if (S().day !== day()) morning(); else named(); roll(); changed(); };
  const begun0 = X.begun; X.begun = function () { begun0(); J.reset(); if (auth()) { S(); morning(); S().hd = day() * 2 + (night() ? 1 : 0); changed(); } };
  const loaded0 = X.loaded; X.loaded = function () { J.reset(); if (auth() && F.foes) { if (S().day < 0) { morning(); S().hd = day() * 2 + (night() ? 1 : 0); } else named(); } loaded0(); };

  // ---------------------------------------------------------------- the fill carries what is going on, and who is on guard
  const mk0 = F.mkFill;
  F.mkFill = function (p, d, g, src) {
    const f = mk0(p, d, g, src);
    if (src && src.e !== undefined) { f.ev = src.ev || null; f.gd = src.gd | 0; }
    else if (auth()) { const s = S(), e = s.ev; f.ev = e && F.absH < e.h1 ? [e.k, e.s, e.sd, e.n, e.cl | 0, e.ti | 0] : null; let b = 0; for (const j of s.on) if (j.gd > F.absH && j.p >= 0) b |= 1 << j.p; f.gd = b; }
    else { f.ev = F.fill && F.fill.ev || null; f.gd = F.fill ? F.fill.gd | 0 : 0; }
    return f;
  };
  const place0 = F.placeFoes;
  F.placeFoes = function () {
    place0(); J.evMen = []; const ev = F.fill.ev, w = F.world;
    if (ev && !ev[4]) {
      const q = (ev[0] === 1 ? spots().land : spots().road)[ev[1]], n = F.siteMen(ev[0] === 1 ? 5 : 3, F.fill.p, F.fill.diff);
      for (let i = 0; q && i < n; i++) {
        let x = q.x, z = q.z; for (let t = 0; t < 10; t++) { const a = i / n * 6.2832 + t * 0.7, r = (ev[0] === 1 ? 6 : 5) + (i % 3) * 2.5; x = q.x + Math.cos(a) * r; z = q.z + Math.sin(a) * r; if (w.heightAt(x, z) > w.waterAt(x, z) + 0.3 && w.slopeAt(x, z) < 0.45) break; }
        const e = X.dress(F.foes.addMan(x, z, { site: null, role: 'guard', state: 'post', base: 'post', hold: -4 }), ev[2]); if (e) { e.yaw = Math.atan2(x - q.x, -(z - q.z)); e.home = { x, z, yaw: e.yaw }; J.evMen.push(e); }
      }
      F.fill.n = F.foes.list.filter(e => e.kind === 0 && !e.cop).length;
    }
    if (F.veh && J.tvs.length) putTruck();
  };
  // Three trucks for this, the last in the list of cars. One that is not wanted waits far out of sight; one the squad has mended is theirs.
  const veh0 = F.facVehicles;
  F.facVehicles = function (veh) { veh0(veh); J.tvs = [0, 1, 2].map(i => { const V = veh.add('truck', 30 + i * 12, 30, 0); V.id = veh.list.length - 1; V.occ = [-1, -1, -1, -1]; V.buf = []; V.lightsOn = false; V.fuel = 40; V.truck = 90 + i; V.x0 = 30 + i * 12; V.z0 = 30; return V; }); putTruck(); };
  function putTruck() {
    if (!auth()) return; const w = F.world, ev = F.fill.ev;
    J.tvs.forEach((V, i) => {
    if (V.took) return; const q = ev && ev[0] === 2 && (ev[5] | 0) === i ? spots().road[ev[1]] : null;
    if (V.evn === (q ? ev[3] : 0)) return; V.evn = q ? ev[3] : 0; V.burnt = false; V.saidBlown = false; F.veh.mendParts(V); V.fire = 0; V.v = 0; V.down = 0; V.hp = V.def.hp * 0.8; V.fuel = 40; V.occ = [-1, -1, -1, -1];
    if (q) { V.x = q.x; V.z = q.z; V.yaw = q.yaw; V.y = w.floorAt(V.x, V.z, w.heightAt(V.x, V.z) + 0.4); V.eng = 0; V.flats = [1, 0, 0, 0]; V.nflat = 1; V.pull = -0.9; } else { V.x = V.x0; V.z = V.z0; V.y = w.heightAt(V.x, V.z); V.eng = 1; V.flats = []; V.nflat = 0; V.pull = 0; }
    });
    if (F.veh) F.veh.sync();
  }
  const evAt = () => { const ev = F.fill.ev; if (!ev) return null; const q = (ev[0] === 1 ? spots().land : spots().road)[ev[1]]; if (!q) return null; const w = F.world, x = ev[0] === 1 ? q.x - q.dx * 2.5 : q.x - Math.sin(q.yaw) * 5.2, z = ev[0] === 1 ? q.z - q.dz * 2.5 : q.z + Math.cos(q.yaw) * 5.2; return { q, k: ev[0], n: ev[3], x, z, y: w.heightAt(x, z), yaw: ev[0] === 1 ? 0.6 : q.yaw }; };
  J.evAt = evAt;

  // ---------------------------------------------------------------- doing them
  const tellAll = (t, big) => F.tellAll(t, big), find = id => S().on.find(j => j.id === id);
  const where = j => (j.k === 'fetch' ? 'any safehouse job board' : j.to < 0 ? 'any safehouse job board' : F.TRADERS[j.to].name + ' in ' + VIL[j.to]);
  function ready(j, text) { if (j.st === 2) return; j.st = 2; j.end = 0; tellAll((text ? text + ' ' : '') + 'Job done: ' + j.t + '. Hand it in at ' + where(j) + ' to be paid.', true); changed(); }
  function drop(j, why, again) {
    const s = S(), i = s.on.indexOf(j); if (i >= 0) s.on.splice(i, 1); npcOut(j);
    if (j.nk) s.back[j.nk] = F.absH + (again === undefined ? 24 : again); if (why) tellAll(why, true); changed();
  }
  // Letting a village down costs a little, but is never what turns it against the squad.
  const letDown = (v, n, why) => { const st = X.s().st[v]; if (v >= 0 && st > 0) X.add(v, -Math.min(n, st), why); };
  const opMore0 = F.opMore;
  F.opMore = function (m, from, who) {
    const s = S(), e = F.byId(from), me = { k: keyOf(e), i: from, n: who };
    switch (m[0]) {
      case 'jtk': {                                                 // take a job
        const i = s.open.findIndex(j => j.id === (m[1] | 0)), j = s.open[i]; if (!j) return false;
        if (s.on.length >= J.MAX) { F.give(from, [], 'The squad already has three jobs going. Finish one or give one up.'); return false; }
        if (j.k === 'carry' && things().some(q => q.by && q.by.k === me.k)) { F.give(from, [], 'Your hands are full. Put down what you are carrying first (Tab).'); return false; }
        s.open.splice(i, 1); s.on.push(j); j.st = 1; if (j.lim && !j.end) j.end = F.absH + j.lim; if (j.k === 'carry') j.th.by = me;
        if (j.k === 'fetch' && s.f[j.f].s === 2) ready(j); tellAll(who + ' took a job: ' + j.t + '. ' + j.h + ' It is marked on the map.'); return true;
      }
      case 'jgu': {                                                 // give one up
        const j = find(m[1] | 0); if (!j) return false; if (j.st < 2) letDown(j.v, 3, 'a job given up'); drop(j, who + ' gave up a job: ' + j.t + '.', 6); return true;
      }
      case 'jin': {                                                 // hand one in
        const j = find(m[1] | 0); if (!j || !(j.st === 2 || (j.th && j.th.by && j.th.by.k === me.k && j.k !== 'fetch' && j.k !== 'drop'))) return false;
        const i = s.on.indexOf(j); s.on.splice(i, 1); npcOut(j); if (j.nk) { s.done.push(j.nk); named(); }
        for (const q of j.pay.st) X.add(q[0], q[1], 'work done'); tellAll(who + ' handed in a job: ' + j.t + '. Everyone in the squad is paid.'); F.perks.give(j.nk ? (/^s\d$/.test(j.nk) ? 260 : 220) : 130, 'Job: ' + j.t, -1);
        const P = [j.pay.it, j.t, j.pay.att, j.pay.tip]; N.send('jpy', P); paid(P); return true;
      }
      case 'jget': {                                                // pick up what a job is about, or a key find
        const t = things().find(q => q.key === m[1]); if (!t || t.by || !e || Math.hypot(e.x - t.x, e.z - t.z) > 5) return false;
        const j = t.j, o = j ? j.th : s.f[t.f];
        if (j && j.clue !== undefined) { if (F.isl.clues.indexOf(j.clue) < 0) { F.isl.clues.push(j.clue); F.perks.give(90, 'A story paper', from); tellAll(who + ' found a paper: ' + F.CLUES[j.clue].n + '. It is kept with the squad\'s papers (Tab).', true); } delete j.th; ready(j); return true; }
        if (things().some(q => q.by && q.by.k === me.k)) { F.give(from, [], 'Your hands are full. Put down what you are carrying first (Tab).'); return false; }
        o.by = me; if (!j) { o.s = 1; o.x = t.x; o.y = t.y; o.z = t.z; } tellAll(who + ' has ' + t.n + '.' + (t.j ? (t.j.k === 'drop' ? ' It goes to the mark on the map.' : ' It goes to ' + where(t.j) + '.') : ' Bring it to any safehouse you have found.')); return true;
      }
      case 'jput': { const t = things().find(q => q.by && q.by.k === me.k); if (!t) return false; putDown(t); return true; }
      case 'jbl': {                                                 // a charge set
        const j = find(m[1] | 0); if (!j || !j.bl || j.bl.st) return false; j.bl.st = 1; j.bl.at = F.clock + 15; tellAll('A charge is set on ' + j.bl.n + '. Fifteen seconds. Get clear!', true); return true;
      }
      case 'jnp': {                                                 // cut somebody loose, see to their leg, or call them along
        const j = find(m[1] | 0), n = j && j.npc; if (!n || n.st === 2) return false;
        if (j.k === 'lost') { n.st = 2; n.t = 40; ready(j, n.n + ' can walk again, and will go home by the shore path.'); return true; }
        if (n.st === 0) tellAll(n.n + ' is loose, and follows ' + who + '. Bring them home to ' + VIL[j.v] + '.', true);
        n.st = n.st === 1 ? 3 : 1; n.by = from; return true;
      }
      case 'jnh': { const j = find(m[1] | 0); if (j && j.npc) hurtNpc(j, clamp(+m[2] || 0, 0, 500), who); return true; }
      case 'jev': if (s.ev && s.ev.n === (m[1] | 0)) { s.ev.dn = 1; return true; } return false;
      default: return (F.baseOp && F.baseOp(m, from, who, e)) || opMore0(m, from, who);
    }
  };
  // Being paid: the same for everybody who is there, each with a find of their own.
  function paid(P) {
    const C = F.chr, said = []; if (P[2]) { const A = G.ATTACH.filter(a => !C.atts[a.id]), a = pick(A.length ? A : G.ATTACH); C.atts[a.id] = Math.min(9, (C.atts[a.id] | 0) + 1); said.push('An attachment: ' + a.name + '. Fit it at a stash box.'); line('You were given an attachment: ' + a.name + '.'); }
    if (P[3]) { const h = F.newHint(Math.random); if (h) { said.push('"' + h + '"'); line('A sure word: "' + h + '"  (kept under RUMORS in your pack)'); } }
    if (said.length) F.saveChr(); F.got(P[0], 'Paid for ' + P[1] + ': ' + F.itemsText(P[0]) + '.' + (said.length ? '  ' + said.join('  ') : ''), 8);
  }
  F.paid = paid;
  N.on('jpy', P => { if (N.mode === 'guest' && F.synced() && Array.isArray(P)) paid(P); });

  // Everything that can be picked up and carried: key = which, j = its job, f = which key find.
  function things() {
    const s = S(), L = []; const B = finds();
    s.f.forEach((q, i) => { if (q.s === 2 || !B[i]) return; const o = q.s === 1 || q.x ? q : B[i]; L.push({ key: 'f' + i, f: i, n: 'the ' + B[i].n, m: B[i].m, x: o.x, y: o.y, z: o.z, by: q.by, hv: 1 }); });
    for (const j of s.on) if (j.th && j.st === 1) L.push({ key: 'j' + j.id, j, n: j.th.n, m: j.th.m, x: j.th.x, y: j.th.y, z: j.th.z, by: j.th.by, hv: j.th.hv });
    return L;
  }
  J.things = things;
  J.mine = () => { const k = F.chr.key; return things().find(t => t.by && t.by.k === k) || null; };
  function putDown(t) { const o = t.j ? t.j.th : S().f[t.f]; o.by = null; if (!t.j) o.s = 0;
    if (t.j && t.j.k === 'drop' && Math.hypot(o.x - t.j.x, o.z - t.j.z) < t.j.r + 3) { ready(t.j, t.n[0].toUpperCase() + t.n.slice(1) + ' is where it was wanted.'); return; }
    tellAll((t.n[0].toUpperCase() + t.n.slice(1)) + ' has been put down. It is marked on the map.'); changed(); }

  // ---- the people: someone held, or lost. The host walks them; the others are told where they are.
  const NV = {};                                                     // what each machine draws, by job
  function npcOut(j) { const n = j.npc; if (n && n.vi >= 0) { const V = F.veh.list[n.vi]; if (V && V.occ[n.se] === -3) V.occ[n.se] = -1; n.vi = n.se = -1; } }
  function hurtNpc(j, dmg, who) {
    const n = j.npc; if (!auth() || n.st === 2 || j.st !== 1) return; n.hp -= dmg;
    if (who) { X.add(j.v, -25, n.n + ' was shot'); drop(j, who + ' shot ' + n.n + '. The job is lost, and ' + VIL[j.v] + ' will hear of it.', 1e6); if (j.nk) S().done.push(j.nk); return; }
    if (n.hp <= 0) { drop(j, n.n + ' was caught in the shooting and is badly hurt. Friends have carried them off. The job is lost.', 1e6); if (j.nk) S().done.push(j.nk); } else { line(n.n + ' is hit!'); changed(); }
  }
  function walk(j, dt) {
    const n = j.npc, w = F.world; if (n.st !== 1) { if (n.vi >= 0) npcOut(j); return; }
    const L = F.byId(n.by); if (!L || !L.here || L.out) { n.st = 3; npcOut(j); tellAll(n.n + ' is waiting where ' + (L ? L.name : 'their guide') + ' left them.'); changed(); return; }
    if (n.vi >= 0) {
      const V = F.veh.list[n.vi]; if (V && !V.burnt && L.veh === n.vi && V.occ[n.se] === -3) { n.x = V.x; n.z = V.z; n.y = V.y; n.yaw = V.yaw; return; }
      npcOut(j); if (V) { n.x = V.x + Math.cos(V.yaw) * 1.9; n.z = V.z + Math.sin(V.yaw) * 1.9; n.y = w.floorAt(n.x, n.z, V.y + 1); if (V.burnt) { hurtNpc(j, 60); if (!find(j.id)) return; } }
    }
    let tx = L.x, tz = L.z, stop = 2.4;
    if (L.veh >= 0) { const V = F.veh.list[L.veh]; stop = 0.5; if (Math.hypot(V.x - n.x, V.z - n.z) < V.def.len * 0.5 + 2.2 && Math.abs(V.v) < 3) { for (let k = V.occ.length - 1; k > 0; k--) if (V.occ[k] === -1 && !F.gunSeat(V, k)) { V.occ[k] = -3; n.vi = V.id; n.se = k; return; } } }
    const d = Math.hypot(tx - n.x, tz - n.z); n.wk = 0;
    if (d > 95) { if (L.veh < 0 || d > 140) { n.st = 3; tellAll(n.n + ' could not keep up, and is waiting. They are marked on the map.', true); changed(); } return; }
    if (d < stop) { n.pt = null; return; }
    if ((n.pw = (n.pw || 0) - dt) <= 0) { n.pw = 1; n.pt = null; if (d > 22 || !w.los(n.x, n.y + 0.9, n.z, tx, L.y + 0.9, tz)) { try { const p = F.nav.find(n.x, n.z, tx, tz); if (p && p.length) { n.pt = p; n.pi = 0; } } catch (err) { n.pt = null; } } }
    if (n.pt) { while (n.pi < n.pt.length - 1 && Math.hypot(n.pt[n.pi][0] - n.x, n.pt[n.pi][1] - n.z) < 0.6) n.pi++; tx = n.pt[n.pi][0]; tz = n.pt[n.pi][1]; }
    const dx = tx - n.x, dz = tz - n.z, l = Math.hypot(dx, dz) || 1, v = d > 9 ? 4.9 : d > 4.5 ? 3.2 : 1.6, st = Math.min(l, v * dt); n.x += dx / l * st; n.z += dz / l * st; n.y = w.floorAt(n.x, n.z, n.y + 0.7);
    let a = Math.atan2(dx, -dz) - n.yaw; a -= Math.round(a / 6.2832) * 6.2832; n.yaw += a * Math.min(1, dt * 8); n.wk = v > 2.5 ? 2 : 1;
  }
  let npcT = 0, npcSig = '', npcAge = 0;
  N.on('jp', L => { if (N.mode !== 'guest' || !F.synced() || !Array.isArray(L)) return; for (const r of L) { const j = find(r[0]); if (!j || !j.npc) continue; const n = j.npc; n.nx = r[1] / 100; n.nz = r[2] / 100; n.nyaw = r[3] / 100; n.st = r[4] & 3; n.wk = r[4] >> 2; n.vi = r[5]; n.se = r[6]; if (n.x === undefined || Math.hypot(n.x - n.nx, n.z - n.nz) > 12) { n.x = n.nx; n.z = n.nz; n.y = F.world.floorAt(n.x, n.z, F.world.heightAt(n.x, n.z) + 1); } } });
  function npcs(dt) {
    const s = S(), L = [];
    for (const j of s.on.slice()) {
      const n = j.npc; if (!n || n.gone) continue;
      if (auth()) { if (j.k === 'free') walk(j, dt); if (n.st === 2 && n.t > 0) n.t -= dt; L.push([j.id, Math.round(n.x * 100), Math.round(n.z * 100), Math.round(n.yaw * 100), (n.st & 3) | ((n.wk | 0) << 2), n.vi, n.se]); }
      else if (n.nx !== undefined) { const k = Math.min(1, dt * 7); n.x += (n.nx - n.x) * k; n.z += (n.nz - n.z) * k; n.yaw += (n.nyaw - n.yaw) * k; n.y = F.world.floorAt(n.x, n.z, n.y + 0.7); }
    }
    if (auth() && N.peers.size && L.length && (npcT -= dt) <= 0) { npcT = 0.12; const sg = JSON.stringify(L); if (sg !== npcSig || ++npcAge > 16) { npcSig = sg; npcAge = 0; N.send('jp', L, false); } }          // (only when someone moved, or every two seconds)
  }
  // Rounds stop in them, as in the islanders.
  const ray0 = F.lifeAll.ray, hit0 = F.lifeAll.hit;
  F.lifeAll.ray = function (ax, ay, az, bx, by, bz, t) {
    let best = ray0(ax, ay, az, bx, by, bz, t); if (best) t = best.t;
    for (const j of S().on) {
      const o = j.npc; if (!o || o.st === 2 || o.vi >= 0 || Math.abs(o.x - bx) > 6 || Math.abs(o.z - bz) > 6) continue;
      const dx = bx - ax, dz = bz - az, ox = ax - o.x, oz = az - o.z, A = dx * dx + dz * dz, B = 2 * (ox * dx + oz * dz), C = ox * ox + oz * oz - 0.09, q = B * B - 4 * A * C; if (q < 0 || A < 1e-9) continue;
      const tc = (-B - Math.sqrt(q)) / (2 * A); if (tc < 0 || tc > 1 || tc >= t) continue; const yy = ay + (by - ay) * tc; if (yy < o.y || yy > o.y + (o.st === 0 ? 1.15 : 1.7)) continue; t = tc; best = { t, o: { x: o.x, y: o.y, z: o.z, jid: j.id } };
    }
    return best;
  };
  F.lifeAll.hit = function (o, dmg, p) { if (o.jid === undefined) return hit0(o, dmg, p); if (p) F.op(['jnh', o.jid, Math.round(dmg)]); else if (auth()) { const j = find(o.jid); if (j) hurtNpc(j, dmg * 0.5); } };

  // ---- the hunted man: one of the men at a place, dressed to be known, and harder to put down
  function bosses() {
    const foes = F.foes; if (!foes) return;
    for (const j of S().on) {
      const b = j.boss; if (!b || j.st !== 1) continue;
      if (auth() && b.gen !== F.fill.gen) {
        let M = (X.men[j.p] || []).filter(e => e.alive && !e.elev && !e.hal && !e.bg);
        if (!M.length) {                                             // nobody is there any more: he has gone to another of their places
          const g = X.side(j.p), L = H().map((f, k) => k).filter(k => k !== j.p && X.side(k) === g && !H()[k].noStock && (X.men[k] || []).some(e => e.alive && !e.elev && !e.hal && !e.bg)); if (!L.length) { b.gen = F.fill.gen; ready(j, b.n + ' has no men left anywhere on Haldrey. He is finished: go back for the pay.'); continue; }
          j.p = pick(L); const f = H()[j.p]; j.x = f.x; j.z = f.z; j.r = f.r + 30; j.h = 'Find ' + b.n + ' at ' + X.placeName(f) + '. He wears ' + (LOOKS[b.look] || LOOKS[0])[0] + '.'; tellAll('Word is that ' + b.n + ' has moved to ' + X.placeName(f) + '. The mark on the map has moved with him.', true); M = X.men[j.p].filter(e => e.alive && !e.elev && !e.hal && !e.bg);
        }
        b.gen = F.fill.gen; b.idx = M[M.length - 1].idx; changed();
      }
      if (b.gen !== F.fill.gen) continue; const e = foes.list[b.idx]; if (!e) continue;
      if (e._boss !== j.id) { e._boss = j.id; const L = (LOOKS[b.look] || LOOKS[0])[1]; e.kit = G.Figure.kit(Object.assign({ skin: [172, 132, 102], hair: [60, 44, 30], shirt: [92, 84, 70], trousers: [64, 60, 52], boots: [36, 34, 30], sleeves: 'long', beard: true, holster: true, scale: 1.06, hat: '', vest: null }, L)); if (auth()) { e.hp = Math.max(e.hp, 230); e.skill = 1.35; } }
      if (auth() && !e.alive) ready(j, b.n + ' is dead.');
    }
  }
  function boom(x, y, z) {
    const A = G.Audio, me = F.me; if (A.ok) A.explosion(x, y + 1, z, true); for (let i = 0; i < 14; i++) F.fx.puff(x + (Math.random() - 0.5) * 4, y + 0.5 + Math.random() * 2, z + (Math.random() - 0.5) * 4, 7, 2.6); if (F.fx.column) F.fx.column(x, y + 1, z, 1.2);
    const d = me ? Math.hypot(me.x - x, me.z - z) : 99; if (d < 11) F.hurt(110 * (1 - d / 11), x, z, null, null);
  }
  N.on('jbm', m => { if (N.mode === 'guest' && F.live() && m) boom(m[0], m[1], m[2]); });

  // ---------------------------------------------------------------- the host, twice a second
  let tickT = 0;
  function hostTick() {
    const s = S(), now = F.absH; let ch = false;
    if (named()) ch = true;
    // (0.16.2) a patrol boat the squad has taken is one fewer in the bay too (no crew is ever put back on it)
    if (s.on.some(j => j.k === 'cutter' && j.st === 1) && F.rides.boats.some(V => V.took && !V.burnt)) J.boatDone();
    // a job for today only leaves the board when its time is up, not at the next quiet dawn or dusk
    { const n0 = s.open.length; s.open = s.open.filter(j => !j.end || now <= j.end); if (s.open.length !== n0) ch = true; }
    for (const V of J.tvs) if (V.occ[0] >= 0) V.took = true;
    if (s.ev && !s.ev.cl && F.fill.ev && F.fill.ev[3] === s.ev.n && J.evMen.length && J.evMen.every(e => !e.alive)) { s.ev.cl = s.ev.dn = 1; ch = true; }
    // what is carried goes with whoever carries it, and lies where they fall
    for (const t of things()) {
      if (!t.by) continue; const e = F.squad.find(q => q.here && keyOf(q) === t.by.k), o = t.j ? t.j.th : s.f[t.f]; if (!e || e.downed || e.out) { putDown(t); continue; }
      if (F.world.heightAt(e.x, e.z) > F.world.waterAt(e.x, e.z) - 0.4) { o.x = e.x; o.y = F.world.floorAt(e.x, e.z, e.y + 0.6); o.z = e.z; } t.by.i = e.id;
    }
    s.f.forEach((q, i) => {                                          // a key find brought to a safehouse
      if (q.s === 2 || (!q.by && !q.x)) return; const h = F.world.spots.safehouses.find((h, k) => (F.safeMask & (1 << k)) && Math.hypot(h.x - q.x, h.z - q.z) < 12); if (!h) return;
      q.s = 2; q.by = null; tellAll('The ' + finds()[i].n + ' is at the safehouse. The ' + ['workbench', 'radio room', 'garage', 'jetty'][i] + ' can be built now: stash box, UPGRADES.', true); ch = true;
      const j = s.on.find(j => j.k === 'fetch' && j.f === i); if (j) ready(j); s.open = s.open.filter(j => !(j.k === 'fetch' && j.f === i));
    });
    for (const j of s.on.slice()) {
      if (j.st !== 1) continue;
      if (j.end && now > j.end) { drop(j, 'Out of time: ' + j.t + '.', 24); letDown(j.v, 4, 'a job not done'); continue; }
      if (j.k === 'take' && X.s().cl[j.p] !== undefined) ready(j);
      if (j.k === 'ev' && s.ev && s.ev.n === j.ev && s.ev.dn) ready(j);
      if (j.bl && j.bl.st === 1 && F.clock >= j.bl.at) {
        const b = j.bl; b.st = 2; N.send('jbm', [b.x, b.y, b.z]); boom(b.x, b.y, b.z); F.foes.noise(b.x, b.z, 450); F.shotNear(b.x, b.z, 400);
        for (const e of F.foes.list) if (e.alive && Math.hypot(e.x - b.x, e.z - b.z) < 9) F.foes.hit(e, 320 * (1 - Math.hypot(e.x - b.x, e.z - b.z) / 11), false, F.me, e.y + 1, false);
        ready(j);
      }
      if (j.k === 'free' && j.npc.st === 1) { const V = F.world.spots.villages[j.v]; if (Math.hypot(j.npc.x - V.x, j.npc.z - V.z) < V.r * 0.7 + 14 && !(j.npc.vi >= 0 && Math.abs(F.veh.list[j.npc.vi].v) > 2)) { npcOut(j); j.npc.st = 2; j.npc.t = 40; F.perks.give(40, 'Brought home', -1); ready(j, j.npc.n + ' is home in ' + VIL[j.v] + '.'); } }
      if (j.gd > now && j.p >= 0) for (const e of X.men[j.p] || []) e.seeK = 1.35;
    }
    if (ch) changed();
  }
  // The squad wiped out on a job: try again, but for a day they are on their guard there.
  const wiped0 = F.wiped;
  F.wiped = function (many, at) {
    if (auth() && F.world) { const L = F.squad.filter(e => e.here); let x = 0, z = 0; for (const e of L) { x += e.x / L.length; z += e.z / L.length; } for (const j of S().on) if (j.st === 1 && j.p >= 0 && Math.hypot(j.x - x, j.z - z) < j.r + 320) { j.gd = F.absH + 24; tellAll('They know you are after something at ' + X.placeName(H()[j.p]) + ', and will be on their guard for a day.'); changed(); } }
    wiped0(many, at);
  };
  F.jobTick = function (dt) {
    if (!F.world || !F.live() || !F.loot.ready || !F.foes) return;
    if ((tickT -= dt) <= 0) { tickT = 0.5; bosses(); if (auth()) hostTick(); }
    npcs(dt); if (F.baseTick) F.baseTick(dt);
    const m = J.mine(); if (m && m.hv) { F.ctl.load = F.loadWeight() + 22; J.was = 1; } else if (J.was) { J.was = 0; F.ctl.load = F.loadWeight(); }
  };
  J.reset = function () { tickT = 0; J.was = 0; J.SP = J.SPw === F.world ? J.SP : null; };

  // ---------------------------------------------------------------- bad weather laid over the island's own
  const hw0 = F.haldreyWeather;
  F.haldreyWeather = function (wx) {
    hw0(wx); const s0 = wx.sample;
    wx.sample = function (t, x, z) {
      const q = s0.call(wx, t, x, z), W = F.isl && F.isl.jb && F.isl.jb.wx; if (!W || (F.dev && F.devWx)) return q;
      const h = F.absH + (t - (F.absH % 96)), k = clamp((h - W.h0) / 0.7, 0, 1) * clamp((W.h1 - h) / 0.8, 0, 1); if (k <= 0) return q; const mix = wx.mix(x, z);
      if (W.k === 'fog') q.fog = Math.max(q.fog, k * 0.97 * (0.5 + 0.5 * mix[3])); else { q.I = Math.max(q.I, k * 0.95); q.rain = Math.max(q.rain, k * 0.95 * mix[0]); q.fog = Math.max(q.fog, k * 0.14); }
      return q;
    };
  };

  // ---------------------------------------------------------------- F at what a job is about
  let hk = '', ht = 0;
  const hold = J.hold = (key, need, dt, held) => { if (hk !== key) { hk = key; ht = 0; } if (!held) { ht = 0; return false; } if (ht < 0) return false; ht += dt; F.progress = Math.min(1, ht / need); F.handsBusy = true; if (ht >= need) { ht = -1; return true; } return false; };
  F.jobInteract = function (dt, f, held) {
    const me = F.me, near = (o, r) => Math.abs(o.x - me.x) < r && Math.abs(o.z - me.z) < r && Math.abs(o.y - me.y) < 1.8 && Math.hypot(o.x - me.x, o.z - me.z) < r; if (!F.loot.ready) return false;
    F.handsBusy = false; if (!held) ht = 0;
    for (const j of S().on) {
      const n = j.npc; if (n && n.st !== 2 && n.vi < 0 && near(n, 2)) {
        if (j.k === 'lost') { if (F.bandages <= 0 && !F.packCount('band')) { F.prompt = n.n + ' has a hurt leg. You need a bandage.'; return true; } F.prompt = 'Hold <b>F</b> to bandage ' + esc(n.n) + '\'s leg'; if (hold('n' + j.id, 4, dt, held)) { if (F.bandages > 0) F.bandages--; else F.packTake('band', 1); F.op(['jnp', j.id]); } return true; }
        if (n.st === 0) { F.prompt = 'Hold <b>F</b> to cut ' + esc(n.n) + ' loose'; if (hold('n' + j.id, 3, dt, held)) F.op(['jnp', j.id]); return true; }
        if (n.st === 3) { F.prompt = '<b>F</b> tell ' + esc(n.n) + ' to follow you'; if (f) F.op(['jnp', j.id]); return true; }
      }
      const b = j.bl; if (b && j.st === 1 && near(b, 2.7)) { if (b.st === 1) { F.prompt = 'The charge is set. Get clear!'; return true; } if (!b.st) { F.prompt = 'Hold <b>F</b> to set a charge on ' + b.n; if (hold('b' + j.id, 6, dt, held)) F.op(['jbl', j.id]); return true; } }
    }
    const ev = evAt(); if (ev && near(ev, 2.8)) {
      const c = { id: 'ev' + ev.n, kind: 'stock', fl: 'sea', k: -5, gun: null, clue: -1, ev: 1 };
      if (F.lootReady(c)) { F.prompt = 'Hold <b>F</b> to search ' + (ev.k === 1 ? 'what they have landed' : 'the truck\'s load'); if (hold('ev' + ev.n, 6, dt, held)) { F.searched(c); F.op(['jev', ev.n]); } return true; }
      F.prompt = 'You have had your share of this.'; return true;
    }
    for (const t of things()) { if (t.by || !near(t, 2.1)) continue; F.prompt = 'Hold <b>F</b> to pick up ' + t.n + (t.hv ? '   (heavy)' : ''); if (hold(t.key, 1.6, dt, held)) F.op(['jget', t.key]); return true; }
    return F.baseInteract ? F.baseInteract(dt, f, held, near, hold) : false;
  };
  // Last of all, when nothing else is in reach: turn round to whoever is following you, and they can be told to wait.
  F.jobLate = function (f) {
    const me = F.me; for (const j of S().on) { const n = j.npc; if (!n || n.st !== 1 || n.vi >= 0 || n.by !== N.me) continue; const dx = n.x - me.x, dz = n.z - me.z, d = Math.hypot(dx, dz); if (d < 3 && d > 0.1 && (dx * Math.sin(me.yaw) - dz * Math.cos(me.yaw)) / d > 0.8) { F.prompt = '<b>F</b> tell ' + esc(n.n) + ' to wait here'; if (f) F.op(['jnp', j.id]); return true; } }
    return false;
  };
  // A trader who has gone in for the night still comes to the door for work that is done.
  J.forTrader = k => S().on.filter(j => j.to === k && inHand(j));
  // A patrol boat sunk, or left with nobody aboard (f-rides.js).
  J.boatDone = () => { for (const j of S().on.slice()) if (j.k === 'cutter' && j.st === 1) ready(j, 'That is one boat fewer in the bay.'); };

  // ---------------------------------------------------------------- drawing
  const mk = fn => { const m = new G.Parts(); fn(m); return m; }, WOOD = [122, 96, 62], WDK = [84, 64, 42], OLV = [78, 88, 62], DK = [40, 42, 38], CANV = [150, 138, 104], PALE = [224, 220, 204], RED = [176, 48, 38], STL = [92, 96, 98]; let M = null;
  const models = () => M || (M = {
    box: mk(m => { m.box(0, 0.2, 0, 0.3, 0.2, 0.22, WOOD); m.box(0, 0.1, 0, 0.31, 0.02, 0.23, WDK); m.box(0, 0.3, 0, 0.31, 0.02, 0.23, WDK); m.seg(-0.31, 0.24, 0, -0.37, 0.24, 0, 0.02, 0.08, CANV); }),
    sat: mk(m => { m.box(0, 0.15, 0, 0.2, 0.15, 0.09, CANV); m.box(0, 0.23, 0.095, 0.2, 0.08, 0.012, [120, 108, 78]); m.box(0, 0.16, 0.11, 0.02, 0.03, 0.006, [170, 150, 80]); }),
    reel: mk(m => { m.box(0, 0.03, 0, 0.16, 0.03, 0.16, DK); m.box(0, 0.065, 0, 0.11, 0.008, 0.11, [120, 70, 44]); m.box(0, 0.075, 0, 0.04, 0.008, 0.04, STL); }),
    med: mk(m => { m.box(0, 0.2, 0, 0.32, 0.2, 0.2, PALE); m.box(0, 0.22, 0.203, 0.1, 0.028, 0.004, RED); m.box(0, 0.22, 0.204, 0.028, 0.1, 0.004, RED); m.box(0, 0.43, 0, 0.1, 0.02, 0.02, DK); }),
    chest: mk(m => { m.box(0, 0.22, 0, 0.42, 0.22, 0.24, [58, 84, 110]); m.box(0, 0.33, 0, 0.43, 0.014, 0.25, [40, 58, 78]); m.box(0, 0.46, 0, 0.14, 0.02, 0.025, STL); m.box(0, 0.3, 0.245, 0.05, 0.04, 0.008, [180, 170, 120]); }),
    set: mk(m => { m.box(0, 0.22, 0, 0.36, 0.22, 0.2, OLV); m.box(-0.1, 0.26, 0.204, 0.2, 0.13, 0.006, [52, 60, 44]); for (const x of [-0.2, -0.08, 0.04]) m.box(x, 0.3, 0.215, 0.03, 0.03, 0.012, PALE); m.box(0.24, 0.24, 0.206, 0.07, 0.07, 0.006, DK); m.seg(0.3, 0.44, -0.1, 0.34, 1.35, -0.1, 0.008, 0.008, DK); }),
    hoist: mk(m => { for (const s of [-1, 1]) { m.seg(s * 0.5, 0.04, 0.5, 0, 1.7, 0, 0.035, 0.035, [190, 150, 40]); m.seg(s * 0.5, 0.04, -0.5, 0, 1.7, 0, 0.035, 0.035, [190, 150, 40]); } m.box(0, 1.5, 0, 0.09, 0.12, 0.09, DK); m.seg(0, 1.4, 0, 0, 0.7, 0, 0.012, 0.012, STL); m.box(0, 0.66, 0, 0.05, 0.06, 0.02, STL); }),
    winch: mk(m => { for (const s of [-1, 1]) m.box(s * 0.36, 0.3, 0, 0.04, 0.3, 0.22, [66, 82, 96]); for (let a = 0; a < 6; a++) m.box(0, 0.36 + Math.sin(a * 1.047) * 0.11, Math.cos(a * 1.047) * 0.11, 0.32, 0.06, 0.06, a % 2 ? [150, 140, 110] : [134, 124, 96]); m.seg(0.42, 0.36, 0, 0.42, 0.66, 0, 0.018, 0.018, STL); m.box(0, 0.03, 0, 0.42, 0.03, 0.3, WDK); }),
    drums1: mk(m => { m.box(0, 0.4, 0, 0.25, 0.4, 0.25, [150, 110, 50]); m.box(0, 0.56, 0, 0.26, 0.015, 0.26, DK); m.box(0, 0.24, 0, 0.26, 0.015, 0.26, DK); m.box(0.08, 0.82, 0.06, 0.04, 0.02, 0.04, DK); }),
    drums: mk(m => { for (const q of [[-0.62, 0, 0], [0, 0.1, 1], [0.62, -0.05, 0], [-0.3, 0.6, 1], [0.34, 0.62, 0]]) { m.box(q[0], 0.45, q[1], 0.27, 0.45, 0.27, q[2] ? [150, 54, 44] : [66, 82, 96]); m.box(q[0], 0.6, q[1], 0.28, 0.015, 0.28, DK); m.box(q[0], 0.3, q[1], 0.28, 0.015, 0.28, DK); } }),
    ammo: mk(m => { for (const q of [[-0.45, 0.2, 0], [0.45, 0.2, 0], [0, 0.2, 0.55], [-0.2, 0.6, 0.1], [0.5, 0.6, 0.15], [0.1, 1, 0.1]]) { m.box(q[0], q[1], q[2], 0.42, 0.19, 0.24, OLV); m.box(q[0], q[1], q[2] + 0.243, 0.16, 0.05, 0.004, PALE); } }),
    gen: mk(m => { m.box(0, 0.12, 0, 0.95, 0.08, 0.5, DK); m.box(-0.2, 0.62, 0, 0.6, 0.42, 0.42, [72, 92, 74]); m.box(0.62, 0.55, 0, 0.24, 0.34, 0.3, STL); m.seg(-0.5, 1.04, 0.2, -0.5, 1.6, 0.2, 0.05, 0.05, DK); for (let i = 0; i < 4; i++) m.box(-0.45 + i * 0.16, 0.62, 0.425, 0.05, 0.28, 0.006, DK); }),
    wreck: mk(m => { m.box(0, 0.12, 0, 0.9, 0.12, 0.6, [30, 28, 26]); m.box(-0.4, 0.35, 0.1, 0.26, 0.22, 0.24, [44, 36, 30]); m.box(0.4, 0.26, -0.2, 0.3, 0.14, 0.2, [36, 34, 32]); m.seg(0, 0.2, 0, 0.5, 0.9, 0.3, 0.04, 0.02, [50, 44, 40]); }),
    load: mk(m => { m.box(-0.6, 0.3, 0, 0.5, 0.3, 0.4, WOOD); m.box(0.5, 0.3, 0.1, 0.5, 0.3, 0.4, [110, 90, 60]); m.box(-0.1, 0.85, 0, 0.5, 0.25, 0.38, OLV); m.box(0.2, 0.3, 0.95, 0.4, 0.3, 0.32, [104, 84, 56]); m.box(-0.6, 0.3, 0.405, 0.16, 0.05, 0.004, PALE); }),
    lamp: mk(m => { m.box(0, 0.12, 0, 0.09, 0.12, 0.09, [255, 226, 150]); m.box(0, 0.26, 0, 0.11, 0.03, 0.11, DK); m.box(0, 0.01, 0, 0.11, 0.015, 0.11, DK); })
  });
  const Rv = [1, 0, 0], Uv = [0, 1, 0], Fv = [0, 0, -1];
  const put = J.put = (mb, m, x, y, z, yaw) => { const s = Math.sin(yaw || 0), c = Math.cos(yaw || 0); Rv[0] = c; Rv[2] = s; Fv[0] = s; Fv[2] = -c; m.emit(mb, x, y, z, Rv, Uv, Fv); };
  F.writeJobs = function (mb, cam) {
    if (!F.loot.ready) return; const Q = models(), nr = (o, d) => Math.abs(o.x - cam.x) < d && Math.abs(o.z - cam.z) < d;
    for (const t of things()) {
      if (!t.by) { if (nr(t, 120)) put(mb, Q[t.m] || Q.box, t.x, t.y, t.z, 0.5); continue; }
      const e = t.by.k === F.chr.key ? null : F.byId(t.by.i); if (e && e.here && e.veh < 0 && nr(e, 90)) put(mb, Q[t.m] || Q.box, e.x - Math.sin(e.yaw) * 0.34, e.y + (e.eye > 1.4 ? 0.95 : 0.5), e.z + Math.cos(e.yaw) * 0.34, e.yaw);
    }
    for (const j of S().on) if (j.bl && nr(j.bl, 160)) put(mb, j.bl.st === 2 ? Q.wreck : Q[j.bl.m] || Q.drums, j.bl.x, j.bl.y, j.bl.z, 0.4);
    const ev = evAt(); if (ev && nr(ev, 320)) { put(mb, Q.load, ev.x, ev.y, ev.z, ev.yaw); if (ev.k === 1) { const b = ev.q, d = G.VEHICLE_BY_ID.skiff; put(mb, d.model.body, b.bx, Math.max(F.world.waterAt(b.bx, b.bz) - 0.12, F.world.heightAt(b.bx, b.bz)), b.bz, Math.atan2(-b.dx, b.dz)); put(mb, Q.lamp, ev.x + 1.6, F.world.heightAt(ev.x + 1.6, ev.z), ev.z, 0); } }
    if (F.writeBase) F.writeBase(mb, cam, put, nr);
  };
  // Solid, near enough: you are moved to the edge of them.
  const push0 = F.lootPush;
  F.lootPush = function (c) { push0(c); if (!F.loot.ready) return; const push = (o, r) => { const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz); if (d < r && d > 0.01 && Math.abs(c.y - o.y) < 1.2) { c.x = o.x + dx / d * r; c.z = o.z + dz / d * r; } }; for (const j of S().on) if (j.bl) push(j.bl, 1.2); const ev = evAt(); if (ev) push(ev, 1.2); if (F.basePush) F.basePush(push); };
  const folk0 = F.writeFolk;
  F.writeFolk = function (mb, cam) {
    folk0(mb, cam);
    for (const j of S().on) {
      const n = j.npc; if (!n || Math.hypot(n.x - cam.x, n.z - cam.z) > 300) continue;
      const v = NV[j.id] || (NV[j.id] = { kit: G.Figure.civKit(G.rng(G.hashStr('npc' + j.npc.n)), 'forest'), P: {}, ph: 0, t: F.clock }), P = v.P, dt = clamp(F.clock - v.t, 0, 0.1); v.t = F.clock;
      if (n.st === 2) { v.gone = (v.gone || 0) + dt; if (v.gone > 40) continue; }
      if (n.vi >= 0) { const V = F.veh.list[n.vi], st = V && (V.def.model.seats || [V.def.seat])[n.se]; if (st) { F.veh.basis(V); F.veh.sit(mb, V, st, v.kit, false, null, false); } continue; }
      P.sit = 0; P.fp = false; P.noHead = false; P.dead = 0; P.lie = 0; P.aim = 0; P.aimPitch = 0; P.alert = 0; P.carry = 0; P.hands = P.feet = null; P.headYaw = n.st ? 0 : Math.sin(F.clock * 0.5) * 0.4; P.flinch = 0; P.gun = null; P.extra = null; P.handTurn = 0; P.wheelTurn = 0;
      v.ph += dt * (n.wk === 2 ? 10 : n.wk ? 6 : 0); P.t = F.clock; P.seed = 60 + (j.id % 20); P.ph = v.ph; P.walk = n.wk ? 1 : 0; P.run = n.wk === 2 ? 1 : 0; P.crouch = n.st === 0 ? 1 : 0; G.Figure.write(mb, v.kit, n.x, n.y, n.z, n.yaw, P, false);
    }
  };

  // ---------------------------------------------------------------- on the map: a ring for each job going, and what has been left lying
  const left = j => (j.end ? Math.max(0, j.end - F.absH) : 0), leftText = j => { const h = left(j); return !h ? '' : h > 1.5 ? 'until ' + hr(j.end) + (j.end - F.absH > 24 - (F.absH % 24) ? (Math.floor(j.end / 24) - Math.floor(F.absH / 24) > 1 ? ' in ' + (Math.floor(j.end / 24) - Math.floor(F.absH / 24)) + ' days' : ' tomorrow') : ' today') : 'about ' + Math.max(1, Math.round(h * 100)) + ' seconds left'; };
  F.jobMap = function (g, MX, MZ, label) {
    const s = S(); g.lineWidth = 1.5;
    const ring = (x, z, r, col, dash) => { const px = MX(x), pz = MZ(z), pr = Math.max(7, MX(x + r) - px); g.strokeStyle = col; g.setLineDash(dash ? [4, 4] : []); g.beginPath(); g.arc(px, pz, pr, 0, 6.3); g.stroke(); g.setLineDash([]); g.globalAlpha = 0.1; g.fillStyle = col; g.fill(); g.globalAlpha = 1; };
    s.on.forEach((j, i) => { if (j.st === 1) { ring(j.x, j.z, j.r, '#f0d060'); label(MX(j.x), MZ(j.z) - 14, (i + 1) + '  ' + (F.mapZoom > 1 ? j.t.toUpperCase() : ''), '#f0d060'); } if (j.npc && (j.npc.st === 1 || j.npc.st === 3)) label(MX(j.npc.x), MZ(j.npc.z), j.npc.n.toUpperCase() + (j.npc.st === 3 ? ' (WAITING)' : ''), '#a8c890'); });
    for (const t of things()) if (t.by ? t.by.k !== F.chr.key : t.j ? Math.hypot(t.x - t.j.x, t.z - t.j.z) > t.j.r : s.f[t.f].x) label(MX(t.x), MZ(t.z), t.n.replace(/^(the|a) /, '').toUpperCase(), '#f0d060');
    const ev = s.ev && F.absH < s.ev.h1 ? (s.ev.k === 1 ? spots().land : spots().road)[s.ev.s] : null; if (ev && s.up.rd >= 1) { ring(ev.x, ev.z, 30, '#e07a50', 1); label(MX(ev.x), MZ(ev.z), s.ev.k === 1 ? 'LANDING' : 'STUCK TRUCK', '#e07a50'); }
    if (F.baseMap) F.baseMap(g, MX, MZ, label, ring);
    // the short lines
    g.font = '11px Consolas, monospace'; g.textAlign = 'left'; s.on.forEach((j, i) => { let t = (i + 1) + '  ' + j.t + ':  ' + (j.st === 2 ? 'done. Hand it in at ' + where(j) + '.' : j.h + (j.end ? '  (' + leftText(j) + ')' : '')); while (g.measureText(t).width > 690 && t.length > 20) t = t.slice(0, -6) + '...'; g.fillStyle = 'rgba(12,13,10,0.8)'; g.fillRect(8, 30 + i * 18, g.measureText(t).width + 12, 16); g.fillStyle = j.st === 2 ? '#a8c890' : '#f0d060'; g.fillText(t, 14, 42 + i * 18); }); g.textAlign = 'center';
  };

  // ---------------------------------------------------------------- the screens: the job board (v = -1) and a village's work (v = 0..2)
  const payText = j => { const L = j.pay.it.map(q => F.itemText(q[0], q[1])); if (j.pay.att) L.push('an attachment'); if (j.pay.tip) L.push('a sure word of a gun'); for (const q of j.pay.st) if (q[1] > 0) L.push(VIL[q[0]] + '\'s good opinion'); return L.join(', '); };
  const card = (j, b, tag) => '<div class="job' + (j.st === 2 ? ' done' : '') + '"><div class="jt"><b>' + esc(j.t) + '</b>' + (tag ? '<i>' + tag + '</i>' : '') + '</div><p>' + esc(j.st ? (j.st === 2 ? 'Done. Hand it in at ' + where(j) + '.' : j.h) : j.d) + '</p><small>Everyone is paid: ' + esc(payText(j)) + '.' + (j.st === 1 && j.end ? '  <em>' + leftText(j) + '.</em>' : !j.st && (j.lim || j.end) ? '  <em>' + (j.end ? 'Only ' + leftText(j) : 'It cannot wait: about ' + Math.round(j.lim / 24 * 2) / 2 + ' days') + '.</em>' : '') + '</small><div class="jb">' + b + '</div></div>';
  const inHand = j => j.st === 2 || (j.th && j.th.by && j.th.by.k === F.chr.key && j.k !== 'fetch' && j.k !== 'drop');
  J.card = card; J.inHand = inHand;
  J.offers = v => S().open.filter(j => (v < 0 ? j.v < 0 : j.v === v));
  J.html = function (v) {
    const s = S(), here = j => inHand(j) && (v < 0 ? j.to < 0 : j.to === v), L = J.offers(v), going = s.on.map(j => card(j, (here(j) ? '<button data-a="j-in" data-v="' + j.id + '" class="go">HAND IT IN</button>' : '') + (j.st < 2 ? '<button data-a="j-up" data-v="' + j.id + '">' + (J.sure === j.id ? 'SURE? GIVE IT UP' : 'GIVE IT UP') + '</button>' : ''), j.v < 0 ? (j.lead ? 'story' : 'the board') : VIL[j.v])).join('');
    return '<div class="cols"><div><h2>GOING  (' + s.on.length + ' of ' + J.MAX + ')</h2>' + (going || '<div class="note">Nothing yet. Take a job and it is marked on everyone\'s map.</div>') + '</div><div><h2>' + (v < 0 ? 'ON THE BOARD' : F.TRADERS[v].name.toUpperCase() + ' ASKS') + '</h2>'
      + (v >= 0 && X.rank(v) < 0 ? '<div class="note">Nobody here will ask anything of you. The village has not forgiven the squad.</div>' : L.length ? L.map(j => card(j, '<button data-a="j-take" data-v="' + j.id + '"' + (s.on.length >= J.MAX ? ' disabled' : '') + '>TAKE IT</button>', j.ev ? 'today only' : j.lead ? 'story' : j.nk ? '' : 'this morning')).join('') : '<div class="note">Nothing today. ' + (v < 0 ? 'Fresh work goes up each morning, and the villages have work of their own.' : 'Ask again tomorrow.') + '</div>') + '</div></div>';
  };
  J.list = () => S().on.map(j => '<div class="note"><span style="color:' + (j.st === 2 ? 'var(--green)' : '#f0d060') + '">' + esc(j.t) + '</span>' + (j.end ? '  <i>' + leftText(j) + '</i>' : '') + '<br>' + esc(j.st === 2 ? 'Done. Hand it in at ' + where(j) + '.' : j.h) + '</div>').join('');
  J.act = function (a, v) {
    if (a === 'j-take') { F.op(['jtk', +v]); return true; } if (a === 'j-in') { F.op(['jin', +v]); return true; }
    if (a === 'j-up') { if (J.sure === +v) { J.sure = 0; F.op(['jgu', +v]); } else J.sure = +v; return true; }
    if (a === 'j-put') { F.op(['jput']); return true; }
    return false;
  };
})(window.G);
