'use strict';
// Greyline, Forgotten - supplies: what there is to find, the pack on your back, the squad's shared stash, your
// character (the guns and attachments that are yours in every game), and the news of all of it between machines.
//
// Who decides what: your pack is your own machine's business (the host keeps a copy of it, so that it is saved with
// the island). The stash, bags lying on the ground, story papers and whether a trader is dealing belong to the host.
(function (G) {
  const N = G.Net, F = G.F, auth = () => N.mode !== 'guest';
  const toast = (t, s) => { if (F.hud) F.hud.toast(t, s || 3); }, line = t => { if (F.hud) F.hud.line(null, t); };

  // ================================================================ what there is
  // st = how many make a full stack (one slot of the pack), w = what one is worth to a trader.
  const IT = F.ITEMS = {
    rifle: { n: 'Rifle rounds', st: 120, w: 0.5, d: 'For assault rifles, marksman and sniper rifles and machine guns.' },
    pistol: { n: 'Pistol rounds', st: 150, w: 0.3, d: 'For pistols and submachine guns.' },
    shell: { n: 'Shotgun shells', st: 40, w: 1, d: 'For shotguns.' },
    bolt: { n: 'Crossbow bolts', st: 20, w: 2, d: 'For crossbows. A bolt that has stuck in something can be picked up again.' },
    g40: { n: '40 mm grenades', st: 6, w: 45, d: 'For the grenade launcher. They come from the oil rig, or one at a time from a good workbench, and resting does not bring new ones.' },
    band: { n: 'Bandages', st: 5, w: 12, d: 'H uses one: 60 health in five seconds. These are extra, besides the ones on your belt.', use: 1 },
    medkit: { n: 'Medkit', st: 2, w: 50, d: 'Mends you fully. Takes eight seconds.', use: 1 },
    shot: { n: 'Revive shot', st: 2, w: 90, d: 'Carried, it gets a downed friend up in one second, and in better shape.' },
    fuel: { n: 'Fuel can', st: 2, w: 30, d: 'Hold F at the back of a car to pour it in.' },
    part: { n: 'Car parts', st: 4, w: 25, d: 'Hold F at the hood of a car: one changes a flat wheel, or mends the engine and body.' },
    radio: { n: 'Old radio parts', st: 5, w: 30, d: 'Worth something to a trader.', val: 1 },
    docs: { n: 'Military documents', st: 5, w: 45, d: 'Worth something to a trader.', val: 1 },
    silver: { n: 'Silver', st: 5, w: 60, d: 'Worth something to any trader.', val: 1 },
    meds: { n: 'Medicine bottles', st: 5, w: 35, d: 'Worth something to a trader.', val: 1 },
    instr: { n: 'Ship\'s instruments', st: 3, w: 80, d: 'Worth something to a trader.', val: 1 },
    scrap: { n: 'Scrap', st: 20, w: 6, d: 'Metal, wire and powder. A workbench at a safehouse turns it into ammunition, car parts and tools.' },
    frag: { n: 'Grenade', st: 4, w: 25, d: 'Press Q to throw it where you are looking (look higher to throw farther). It bounces and rolls, and goes off about three and a half seconds after it leaves your hand.' },
    breach: { n: 'Breach charge', st: 3, w: 30, d: 'A small shaped charge for a locked steel door. Hold F at the door to set it, then stand clear: it goes off a few seconds later, loudly.' },
    wire: { n: 'Tripwire alarm', st: 3, w: 16, d: 'Set it across a path. When one of them walks into it, the whole squad is told where.', tool: 1, set: 'The wire is set. If one of them walks into it, the whole squad will be told.' },
    snare: { n: 'Snare', st: 3, w: 20, d: 'Set it on a path. It holds the first of them to step in it for several seconds, and makes him shout.', tool: 1, set: 'The snare is set. It holds the first of them to step in it.' },
    mask: { n: 'Gas mask', st: 1, w: 40, d: 'Carried in your pack, it keeps the nerve agent in the labs out of your lungs.' },
    vest: { n: 'Body armor', st: 1, w: 70, d: 'Use it (Tab) to put it on: it takes half of what hits you, until it wears through. Taken from Corvane\'s cleaners.', use: 1 },
    line: { n: 'Fishing line', st: 1, w: 10, d: 'A hand line with hooks and weights. With it in your pack, hold F on the shore or a jetty, facing deep water, to fish.' },
    fishr: { n: 'Raw fish', st: 4, w: 3, d: 'Cook it first: hold F beside a fire, or cook it on the stove at a safehouse workbench.' },
    fish: { n: 'Cooked fish', st: 4, w: 7, d: 'Use it (Tab) to eat it: 30 health.', use: 1 },
    noise: { n: 'Noise-maker', st: 3, w: 30, d: 'Set it down and press F on it. Ten seconds later it rings, and everyone within earshot goes to look.', tool: 1, set: 'The noise-maker is down. Press F on it to start it: it rings after ten seconds.' }
  };
  // (0.15) An attachment bought from a trader: it never sits in the pack, it goes straight into your kit (F.packAdd).
  for (const a of G.ATTACH || []) IT['att_' + a.id] = { n: a.name, st: 1, w: Math.round(a.price / 4), d: a.note + '. Goes straight into your kit: fit it on the MODS page at a stash box.', att: a.id };
  // (0.23) materials: carried in a pouch of their own, never in the pack's slots, and stacked five times as high in the stash
  F.MATS = ['scrap', 'part', 'radio', 'docs', 'silver', 'meds', 'instr']; for (const id of F.MATS) IT[id].mat = 1;
  const stackOf = id => IT[id].st * (IT[id].mat ? 5 : 1);
  F.PACK = F.PACKMAX = 12;                                        // (fourteen with a perk: f-perks.js)
  F.itemText = (id, n) => (IT[id] ? IT[id].n : id) + (n > 1 || (IT[id] && IT[id].st > 5) ? ' x' + n : '');
  F.itemsText = L => L.map(s => F.itemText(s[0], s[1])).join(', ');
  // Which supply a gun is fed from.
  F.ammoKind = d => { const g = (d.base || d).group; return g === 'Pistols' || g === 'Submachine guns' ? 'pistol' : g === 'Shotguns' ? 'shell' : g === 'Crossbows' ? 'bolt' : g === 'Grenade launchers' ? 'g40' : 'rifle'; };
  // The papers that tell the island's story. There is one of each; whoever finds one finds it for the squad.
  F.CLUES = [
    { n: 'Evacuation notice, March 1994', t: 'All civilians to the harbor by 0600. One bag each. Livestock to be left. No date is given for coming back.', at: [-1047, -979] },
    { n: 'Garrison duty log, last page', t: 'Night watch stood down by order. No reason given. The lights in the Restricted Area are to stay on.', at: [-350, -700] },
    { n: 'Harbor master\'s ledger', t: 'Three ships sailed full. A fourth came in empty, at night, and left the same way.', at: [-82, -101] },
    { n: 'A page from a field notebook, signed HARROW 3', t: 'Day 2. Strand says the listening post still has power. Halloran wants to see the harbor first.', at: [139, 1295] },
    { n: 'Mine survey, lower gallery', t: 'Gallery 4 was sealed by the army, not by us. We were paid not to ask.', at: [644, -1515] },
    { n: 'A letter never sent', t: 'They say we can come back in the spring. Nobody has said which spring.', at: [194, 1886] },
    { n: 'Corvane Group freight docket', t: 'Consignee: withheld. Contents: withheld. Signed for at The Airstrip, and the date is last month.', at: [-1313, -1320] },
    { n: 'A voided pass for the Restricted Area', t: 'The holder may enter Block C. Stamped across it in red: WITHDRAWN.', at: [-634, 508] },
    // (these five only turn up when the squad follows the evidence wall's leads: f-jobs.js)
    { n: 'Harrow\'s route card', t: 'Four legs, in pencil: the harbor, the mine, the listening post, the north fence. The first three are ticked. On the back: "H. has gone quiet. He keeps asking what it would be worth."' },
    { n: 'Corvane Group freight book', t: 'Generators. Medicine. Forty beds. One chair, with straps. Every line billed to Corvane Group. The last delivery was nine days ago.' },
    { n: 'A tape from Gallery 4', t: 'A man reads names and numbers for eleven minutes. Then: "That is everybody from Gallery 4. Block C has room for sixty. Seal it."' },
    { n: 'Orders to the smugglers, signed D.H.', t: 'Nobody touches the crates with the red mark. Nobody goes near the wire but my own men. When the buyer comes, he talks to me. Halloran.' },
    { n: 'A tag wired to the fence', t: 'HARROW 2, and a date three weeks old. On the back: "They are still in Block C. If you hear Echo, answer him."' },
    // (0.8, the outer islands: each in a crate put there for it, after everything older. See the end of initLoot.)
    { n: 'A ward book from Morrow Isle', t: 'Forty admitted in the first week, all men from Gallery 4. Not one had a fever. The doctor has written "Why are they here?" and somebody has cut out the next page.', far: 1 },
    { n: 'Log of the coaster Marit Sund', t: 'Forty beds loaded at night, no papers. Told to show no lights. The last entry: "Struck on the Stacks. Their lamps are lit on shore and nobody answers us."', far: 1 },
    { n: 'A message in a biscuit tin, signed HARROW 4', t: 'We put out for the mainland and were fired on from Fort Rock by men who knew our call sign. The boat is gone. Two of us swam for Haldrey, toward the lights.', far: 1 },
    // (0.9, the story: the proof, from the labs under the Restricted Area. See f-story.js.)
    { n: 'Test records from the labs', t: 'Batch 7, Gallery 4 subjects. Doses, times, what each man said before he stopped talking. Every page is stamped CORVANE GROUP, and at the foot: "Buyer to inspect in person."' },
    { n: 'A film from the labs', t: 'Twelve minutes, no sound. A tiled room, a man in a chair with straps, a hatch in the ceiling. Somebody holds a clipboard up to the lens: the date, and the word SUCCESSFUL.' },
    { n: 'A sample from the cold store', t: 'Three sealed vials in a steel case marked with the red sign, the same mark as on the crates in Halloran\'s orders. Nobody needs to open it to know what it is.' },
    // (0.13, Morrow Isle: the doctor's notebook opens the cold room under the hospital; the files come from the cold room, on the evidence wall's lead)
    { n: "Dr Lennox's notebook", t: 'Kept in a biscuit tin under her bed. On the last page: "Cold room 7316. I have written it down so that somebody will find it. God forgive me for the rest."', far: 1 },
    { n: 'Patient files from the cold room', t: 'Forty files, one for each man from Gallery 4. A dose, a date, what each man said, and the same last line in Dr Lennox\'s hand: "Sent to Block C." Every form is Corvane Group\'s.', far: 1 }
  ];

  // ---- slots: a row of [item, how many] or nothing. The pack and the stash are both rows of slots.
  function slotsAdd(A, size, id, n) {
    const st = stackOf(id); while (A.length < size) A.push(null);
    for (let i = 0; i < size && n > 0; i++) { const s = A[i]; if (s && s[0] === id && s[1] < st) { const k = Math.min(n, st - s[1]); s[1] += k; n -= k; } }
    for (let i = 0; i < size && n > 0; i++) if (!A[i]) { const k = Math.min(n, st); A[i] = [id, k]; n -= k; }
    return n;                                                       // what did not fit
  }
  function slotsTake(A, id, n) { let got = 0; for (let i = A.length - 1; i >= 0 && got < n; i--) { const s = A[i]; if (s && s[0] === id) { const k = Math.min(n - got, s[1]); s[1] -= k; got += k; if (!s[1]) A[i] = null; } } return got; }
  const slotsCount = (A, id) => A.reduce((a, s) => a + (s && s[0] === id ? s[1] : 0), 0);
  const slotsFix = (A, size) => { const out = []; for (let i = 0; i < size; i++) { const s = A && A[i]; out.push(s && IT[s[0]] && s[1] > 0 ? [s[0], Math.min(s[1] | 0, stackOf(s[0]))] : null); } return out; };
  F.slotsCount = slotsCount; F.slotsAdd = slotsAdd; F.slotsTake = slotsTake; F.slotsFix = slotsFix;

  // ================================================================ your character: yours in every game
  // guns you own, attachments you own (how many of each), what is fitted to which gun, what you carry (up to four
  // weapons of any kind within the weight limit; the silenced Hush is always issued and weighs nothing), your six
  // saved loadouts, and the rumors you have heard about guns.
  const CK = 'greyline-forgotten-character';
  F.ARMOR = [0, 120, 200, 300];                                   // (0.23) how much light, medium and heavy armor soaks up before it is worn through
  F.STARTERS = ['kr74', 'mr4', 'hornet5', 'marsh870', 'longbow700', 'drakon', 'kestrel17', 'hush'];
  F.chrFix = function (c) {
    c = c && typeof c === 'object' ? c : {};
    const o = { key: String(c.key || '').slice(0, 24) || Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4), guns: {}, atts: {}, fit: {}, carry: [], hints: {}, kits: [] };
    for (const id of F.STARTERS) o.guns[id] = 1;
    for (const id in c.guns || {}) if (G.WEAPON_BY_ID[id]) o.guns[id] = 1;
    for (const id in c.atts || {}) if (G.ATTACH_BY_ID[id] && c.atts[id] > 0) o.atts[id] = Math.min(9, c.atts[id] | 0);
    for (const id in c.hints || {}) if (G.WEAPON_BY_ID[id]) o.hints[id] = 1;
    const used = {};
    for (const id in c.fit || {}) {
      const d = G.WEAPON_BY_ID[id], L = []; if (!d || !o.guns[id] || !Array.isArray(c.fit[id])) continue; const slot = {};
      for (const a of c.fit[id]) { const A = G.ATTACH_BY_ID[a]; if (!A || slot[A.slot] || !G.attFits(A, d) || (used[a] | 0) >= (o.atts[a] | 0)) continue; slot[A.slot] = 1; used[a] = (used[a] | 0) + 1; L.push(a); }
      if (L.length) o.fit[id] = L;
    }
    // what you carry: guns you own, each once, four at most, within the weight limit (the heaviest spare is left
    // behind if not). An older character's main gun, second gun and pistol come through as they were.
    const kgOf = id => G.fitWeapon(G.WEAPON_BY_ID[id], o.fit[id] || []).kg;
    for (const id of Array.isArray(c.carry) ? c.carry : []) if (id && id !== 'hush' && o.guns[id] && o.carry.indexOf(id) < 0 && o.carry.length < G.CARRY_SLOTS) o.carry.push(id);
    // A new character walks in with the KR-74 and the issued Hush, nothing else (the other starting guns are in LOADOUTS).
    // A character from before 0.4.2 that still carries only what it was handed then (KR-74 and Kestrel) is brought into line, once.
    if (!o.carry.length) o.carry = ['kr74'];
    else if ((c.v | 0) < 2 && o.carry.length === 2 && o.carry[0] === 'kr74' && o.carry[1] === 'kestrel17') o.carry.pop();
    o.v = 2;
    while (o.carry.length > 1 && o.carry.reduce((s, id) => s + kgOf(id), 0) > G.CARRY_LIMIT + 1e-6) { let h = 1; for (let i = 2; i < o.carry.length; i++) if (kgOf(o.carry[i]) > kgOf(o.carry[h])) h = i; o.carry.splice(h, 1); }   // (the heaviest after the first goes)
    // saved loadouts: six places, each empty or { n: its name, w: the weapons as the arsenal reads them (id+attachment+...) }
    for (let i = 0; i < F.KITS; i++) {
      const k = Array.isArray(c.kits) ? c.kits[i] : null, w = [];
      if (k && Array.isArray(k.w)) for (const s of k.w) { const p = String(s).split('+'); if (G.WEAPON_BY_ID[p[0]] && p[0] !== 'hush' && w.length < G.CARRY_SLOTS && !w.some(q => q.split('+')[0] === p[0])) w.push([p[0]].concat(p.slice(1).filter(a => G.ATTACH_BY_ID[a])).join('+')); }
      o.kits.push(w.length ? { n: String(k.n || 'Loadout ' + (i + 1)).slice(0, 20), w } : null);
    }
    // (0.23) what the workbench has made of your guns and gear: up to three picks a gun (0 or 1), the level of each piece
    // of gear, how much the armor has left in it, and the rare parts you hold
    o.gl = {}; for (const id in c.gl || {}) if (o.guns[id] && Array.isArray(c.gl[id]) && c.gl[id].length) o.gl[id] = c.gl[id].slice(0, 3).map(v => (v ? 1 : 0));
    const g = c.gear || {}, lv = v => Math.max(0, Math.min(3, v | 0)); o.gear = { ar: lv(g.ar), bp: lv(g.bp), bl: lv(g.bl) };
    o.arc = Math.max(0, Math.min(F.ARMOR[o.gear.ar], +c.arc || 0)); o.rp = Math.max(0, Math.min(999, c.rp | 0)); if (c.un) o.un = 1;
    // (0.24) your vehicles (and what each has fitted), upgrade kits, the paints you have won, and raids won at each kind of base
    o.own = {}; for (const id of F.GARIDS) if (c.own && c.own[id] !== undefined) o.own[id] = F.specFix(id, c.own[id]);
    o.uk = Math.max(0, Math.min(999, c.uk | 0)); o.pnt = (c.pnt & 0xFFF) | 1; o.rw = [0, 1, 2].map(i => Math.max(0, Math.min(999, (Array.isArray(c.rw) ? c.rw[i] : 0) | 0)));
    // XP and perks (f-perks.js puts them right once it is there)
    if (F.perks) F.perks.fix(c, o); else { o.xp = c.xp; o.pk = c.pk || {}; o.rs = c.rs; }
    return o;
  };
  // (0.24) Your own vehicles: each one's upgrades and looks packed into one number, the shape it is saved and sent in.
  // e engine, t tires, a armor, g bulletproof glass, m mounted gun, p paint, s stripes, w wheels, l roof lights, h horn.
  F.GARIDS = ['wagon', 'muscle', 'mudder', 'camper', 'duck'];
  const SPEC = [['e', 2, 3], ['t', 2, 3], ['a', 2, 3], ['g', 2, 2], ['m', 1, 1], ['p', 4, 11], ['s', 2, 3], ['w', 2, 3], ['l', 1, 1], ['h', 2, 3]];
  F.specOf = v => { const o = {}; for (const [k, bits, top] of SPEC) { o[k] = Math.min(top, v & ((1 << bits) - 1)); v >>>= bits; } return o; };
  F.specPack = o => { let v = 0, at = 0; for (const [k, bits, top] of SPEC) { v |= Math.max(0, Math.min(top, o[k] | 0)) << at; at += bits; } return v; };
  F.HASGUN = { mudder: 1, duck: 1 };
  F.specFix = (id, v) => { const o = F.specOf(v | 0); if (!F.HASGUN[id]) o.m = 0; return F.specPack(o); };
  F.KITS = 6;
  F.chr = F.chrFix((() => { try { return JSON.parse(localStorage.getItem(CK)); } catch (e) { return null; } })());
  // (a private window keeps nothing; storage that is full or refused is said once, so nobody thinks their guns were kept)
  let chrErr = false;
  F.saveChr = function () { if (F.half) return; try { localStorage.setItem(CK, JSON.stringify(F.chr)); chrErr = false; } catch (e) { if (!chrErr && F.hud && F.hud.toast) F.hud.toast('Could not save your character: ' + String((e && e.message) || e).slice(0, 100), 6); chrErr = true; } };
  // How many of an attachment are not on some other gun.
  F.attFree = function (a, gun) { let used = 0; for (const id in F.chr.fit) if (id !== gun && F.chr.fit[id].indexOf(a) >= 0) used++; return (F.chr.atts[a] | 0) - used; };
  // A gun as the weapons code wants it written: its name, then "+attachment" for each thing fitted.
  F.entry = id => [id].concat(F.chr.fit[id] || []).join('+');
  // (0.23: its upgrades are added here and not in F.entry, which is also how a saved loadout is written)
  F.gunUps = id => (F.chr.gl[id] || []).map((v, i) => 'u' + (i + 1) + 'ab'[v]);
  F.loadout = () => F.chr.carry.concat('hush').filter(id => id && G.WEAPON_BY_ID[id]).map(id => [F.entry(id)].concat(F.gunUps(id)).join('+'));
  // A gun of yours with whatever is fitted to it, and what the guns you carry weigh together.
  F.fitted = id => G.fitWeapon(G.WEAPON_BY_ID[id], (F.chr.fit[id] || []).concat(F.gunUps(id)));
  F.loadWeight = () => F.chr.carry.reduce((s, id) => s + F.fitted(id).kg, 0);
  // (0.23) What slows you down: the guns, and medium or heavy armor on top (the limit on guns does not count the armor).
  F.carryKg = () => F.loadWeight() + [0, 0, 2.5, 6][F.chr.gear.ar];
  // The belt: bandages, and grenades in pouches of their own. Both are filled again by resting.
  F.beltMax = () => 3 + F.chr.gear.bl; F.nadeMax = () => F.chr.gear.bl; F.nades = 0;
  F.armorLeft = () => (F.chr.arc > 0 ? F.chr.arc / F.ARMOR[F.chr.gear.ar] * 100 : F.rec ? F.rec.ar : 0);
  let chrT = 0; F.chrSoon = () => { chrT = chrT || 3; };           // (kept a moment later: armor wears a little with every hit)
  addEventListener('pagehide', () => { if (chrT > 0) F.saveChr(); });
  F.gunWord = d => ({ 'Pistols': 'a pistol', 'Submachine guns': 'a submachine gun', 'Assault rifles': 'a rifle', 'Shotguns': 'a shotgun', 'Marksman rifles': 'a marksman rifle', 'Sniper rifles': 'a sniper rifle', 'Machine guns': 'a machine gun', 'Crossbows': 'a crossbow', 'Grenade launchers': 'a grenade launcher' }[d.group] || 'a gun');

  // ================================================================ your pack, on this island
  const freshRec = () => ({ pack: new Array(F.PACK).fill(null), pouch: {}, crates: {}, deals: {}, ar: 0, can: 0 });          // (0.17: can = fuel left in a part-poured can, 0 to 45)
  F.recFix = function (r) {
    if (!r || typeof r !== 'object') return null;
    const o = freshRec(); o.pack = slotsFix(r.pack, F.PACKMAX); o.ar = Math.max(0, Math.min(100, +r.ar || 0)); o.can = Math.max(0, Math.min(45, +r.can || 0));
    // (0.23) the pouch, and into it any materials an older save still has in the pack's slots
    for (const id of F.MATS) { const n = Math.min(9999, ((r.pouch || {})[id] | 0) + slotsTake(o.pack, id, 1e6)); if (n > 0) o.pouch[id] = n; }
    for (const k in r.crates || {}) { const v = r.crates[k]; if (Array.isArray(v)) o.crates[k] = [+v[0] || 0, v[1] | 0]; }
    for (const k in r.deals || {}) { const v = r.deals[k]; if (v && typeof v === 'object') o.deals[k] = { day: v.day | 0, got: Object.assign({}, v.got), news: v.news | 0, xp: v.xp | 0 }; }
    return o;
  };
  // What you land with: one stack for your main gun and a can of fuel.
  F.startKit = function () {
    const r = freshRec(), k = F.ammoKind(G.WEAPON_BY_ID[F.chr.carry[0]] || G.WEAPON_BY_ID.kr74);
    r.pack[0] = [k, { rifle: 90, pistol: 100, shell: 24, bolt: 10, g40: 2 }[k]]; r.pack[1] = ['fuel', 1]; return r;
  };
  let recDirty = false, recT = 0;
  F.recChanged = function () { recDirty = true; if (F.ui && F.ui.refresh) F.ui.refresh(); };
  F.packCount = id => (!F.rec ? 0 : IT[id] && IT[id].mat ? F.rec.pouch[id] | 0 : slotsCount(F.rec.pack, id));
  F.pouchList = () => (F.rec ? F.MATS.filter(id => F.rec.pouch[id] > 0).map(id => [id, F.rec.pouch[id]]) : []);
  F.packAdd = function (id, n) { if (!F.rec || !IT[id] || n <= 0) return n;
    if (IT[id].att) { const C = F.chr; if (C) { C.atts = C.atts || {}; C.atts[IT[id].att] = Math.min(9, (C.atts[IT[id].att] | 0) + n); if (F.saveChr) F.saveChr(); } return 0; }
    if (IT[id].mat) { F.rec.pouch[id] = (F.rec.pouch[id] | 0) + n; F.recChanged(); return 0; }
    const left = slotsAdd(F.rec.pack, F.PACK, id, n); if (left !== n) F.recChanged(); return left; };
  F.packTake = function (id, n) { if (!F.rec || n <= 0) return 0; const P = F.rec.pouch, mat = IT[id] && IT[id].mat, got = mat ? Math.min(n, P[id] | 0) : slotsTake(F.rec.pack, id, n); if (mat && got && !(P[id] -= got)) delete P[id]; if (got) F.recChanged(); return got; };
  F.packFree = () => (F.rec ? F.rec.pack.filter(s => !s).length : 0);
  // Things handed to you (out of a crate, the stash, a bag, a friend's hands). What will not fit goes in a bag at your feet.
  F.got = function (items, text, secs) {
    const left = []; let any = false;
    for (const s of items || []) { if (!s || !IT[s[0]]) continue; const n = s[1] | 0, l = F.packAdd(s[0], n); if (l < n) any = true; if (l > 0) left.push([s[0], l]); }
    if (left.length) F.dropBag(left);
    if (text || left.length) toast((text || '') + (left.length ? (text ? ' ' : '') + 'Your pack is full: ' + F.itemsText(left) + ' is in a bag at your feet.' : ''), secs || 4);
    if (any && G.Audio.ok) G.Audio.ui();
  };
  F.dropBag = function (items, lost) { const me = F.me; if (!me || !items.length) return; F.op(['drop', Math.round((me.x + Math.sin(me.yaw) * (lost ? 0 : 0.8)) * 10) / 10, Math.round(me.y * 10) / 10, Math.round((me.z - Math.cos(me.yaw) * (lost ? 0 : 0.8)) * 10) / 10, items, lost ? 1 : 0]); };
  // Bleeding out: the pack stays where you fell (the smugglers take it if that is inside one of their places).
  F.losePack = function () {
    if (!F.rec || F.dev) return; const items = F.rec.pack.filter(Boolean).concat(F.pouchList()); if (!items.length) return;
    F.rec.pack = new Array(F.PACK).fill(null); F.rec.pouch = {}; F.recChanged(); F.dropBag(items, true);           // (the host says where it ended up)
  };
  // (0.23) At a safehouse box the pouch empties itself into the stash, all but what you took out by hand to carry (F.keep).
  F.keep = {};
  F.pouchIn = function () {
    if (!F.rec) return; const L = [];
    for (const [id, n] of F.pouchList()) { const k = F.keep[id] = Math.min(F.keep[id] | 0, n); if (n > k) { F.packTake(id, n - k); L.push([id, n - k]); } }
    if (L.length) F.op(['pin', L]);
  };
  // The belt runs dry: fill it from the pack, a magazine's worth at a time.
  F.beltTick = function () {
    const ars = F.ars, s = ars && ars.slot; if (!s || !F.rec || F.dev || s.mnt) return;
    const mag = s.def.mag || 1; if (s.reserve >= mag || (s.def.rare && s.mag > 0)) return;
    const got = F.packTake(F.ammoKind(s.def), mag - s.reserve); if (got) s.reserve += got;
  };
  // Crossbow bolts that have stuck in something: walk over one to take it back.
  F.bolts = [];
  F.boltStuck = function (e) { if (e.who) return; F.bolts.push({ x: e.x, y: e.y, z: e.z, dir: e.dir || [0, -1, 0] }); if (F.bolts.length > 30) F.bolts.shift(); };
  function boltsTick() {
    const me = F.me; if (!F.bolts.length || me.out || me.downed) return;
    for (let i = F.bolts.length - 1; i >= 0; i--) {
      const b = F.bolts[i]; if (Math.hypot(b.x - me.x, b.z - me.z) > 1.3 || Math.abs(b.y - me.y - 0.8) > 1.8) continue;
      const s = F.ars.slots.find(q => q.def.xbow);
      if (s && s.reserve < s.def.mag * s.def.mags) s.reserve++; else if (F.packAdd('bolt', 1)) continue;      // (no room for it)
      F.bolts.splice(i, 1);
      if (G.Audio.ok) G.Audio.ui(); toast('You took the bolt back.', 1.5);
    }
  }

  // ================================================================ the island's shared things
  const freshIsl = () => ({ stash: [], bags: [], clues: [], shut: [0, 0, 0], players: {}, bagN: 1, rm: { o: 0, k: 0 }, jb: F.jobFresh ? F.jobFresh() : null, rd: F.rideFresh ? F.rideFresh() : null, st: F.storyFresh ? F.storyFresh() : null, rz: { b: (Math.random() * 1e9) | 0, n: 0 } });          // (rz, 0.24: which raids are on the board)
  F.isl = freshIsl(); F.rec = null;
  let islDirty = false, islT = 0;
  F.stashSize = () => { let n = 0; for (let i = 0; i < 6; i++) if (F.safeMask & (1 << i)) n++; return n * 10; };
  F.islShared = () => ({ stash: F.isl.stash, bags: F.isl.bags, clues: F.isl.clues, shut: F.isl.shut, rm: F.isl.rm, fac: F.isl.fac, jb: F.isl.jb, rd: F.isl.rd, st: F.isl.st, rz: F.isl.rz });
  F.islChanged = function () { islDirty = true; if (F.mapDirty) F.mapDirty(); if (F.ui && F.ui.refresh) F.ui.refresh(); if (F.saveSoon) F.saveSoon(); };
  // A new island (alone, or as the host): nothing in the stash, and your starting kit on your back.
  F.islNew = function () { F.isl = freshIsl(); F.rec = F.startKit(); F.isl.players[F.chr.key] = F.rec; F.bolts.length = 0; };
  // An island that was saved: the host's own pack is in it under their character.
  F.islFromSave = function (s) {
    const o = freshIsl(), i = s || {};
    o.stash = slotsFix(i.stash, 60); o.clues = (i.clues || []).filter(c => F.CLUES[c]).map(c => c | 0); o.shut = [0, 1, 2].map(k => +(i.shut || [])[k] || 0); o.bagN = (i.bagN | 0) || 1; if (i.rz) o.rz = { b: i.rz.b | 0, n: i.rz.n | 0 }; if (i.rm) o.rm = { o: i.rm.o & 511, k: i.rm.k & 511 }; if (F.facFix) o.fac = F.facFix(i.fac); if (F.jobFix) o.jb = F.jobFix(i.jb); if (F.rideFix) o.rd = F.rideFix(i.rd); if (F.storyFix) o.st = F.storyFix(i.st);
    for (const b of i.bags || []) if (b && Array.isArray(b.it)) o.bags.push({ id: b.id | 0, x: +b.x, y: +b.y, z: +b.z, it: b.it.filter(q => q && IT[q[0]] && q[1] > 0).map(q => [q[0], q[1] | 0]), own: String(b.own || ''), pk: b.pk ? 1 : 0, stock: b.stock === undefined ? -1 : b.stock | 0 });
    for (const k in i.players || {}) { const r = F.recFix(i.players[k]); if (r) o.players[k] = r; }
    // (0.16.1) a character brought in from another computer has another key: the host's pack is still the one saved as theirs
    const hk = typeof i.hk === 'string' && i.hk !== F.chr.key && o.players[i.hk] && !o.players[F.chr.key] ? i.hk : '';
    F.isl = o; F.rec = o.players[F.chr.key] || (hk && F.recFix(JSON.parse(JSON.stringify(o.players[hk])))) || F.startKit(); o.players[F.chr.key] = F.rec; F.bolts.length = 0; F.perks.packFit();
  };
  // A guest: the host's word on the island, and the pack this character left on it (or a starting kit).
  F.islFromHost = function (m) {
    F.isl = Object.assign(freshIsl(), m.isl || {}); const r = F.recFix(m.rec);
    F.rec = r || F.startKit(); F.bolts.length = 0; if (!r) recDirty = true; F.perks.packFit();
  };
  F.recOf = key => F.isl.players[key] || null;
  N.on('ist', m => { if (N.mode !== 'guest' || !m) return; Object.assign(F.isl, m); if (F.mapDirty) F.mapDirty(); if (F.ui && F.ui.refresh) F.ui.refresh(); });
  N.on('irc', (m, from) => { if (!N.isHost()) return; const e = F.byId(from), r = F.recFix(m); if (e && e.key && r) { F.isl.players[e.key] = r; if (F.saveSoon) F.saveSoon(); } });
  N.on('igv', m => { if (N.mode === 'guest' && m) F.got(m[0], m[1]); });
  N.on('inw', m => { if (N.mode === 'guest' && m) news(m[0], m[1]); });
  function give(to, items, text) { if (to === N.me) F.got(items, text); else N.sendTo(to, 'igv', [items, text || '']); }
  function news(text, big) { line(text); if (big) toast(text, 6); }
  function tellAll(text, big) { news(text, big); N.send('inw', [text, big ? 1 : 0]); }

  F.give = give; F.tellAll = tellAll;
  // Everything that changes the shared things goes through here: straight in on the host's machine, sent to the host from a guest's.
  // (0.16.1) a guest's pack goes up with every request, ahead of it on the same ordered line: the host never holds a pack
  // older than a stash move, a bag dropped or a gift, even if the guest quits a moment later
  F.op = function (m) { if (auth()) islOp(m, N.me); else { if (F.rec) { N.send('irc', F.rec); recDirty = false; } N.send('iop', m); } };
  N.on('iop', (m, from) => { if (N.isHost() && Array.isArray(m) && F.byId(from)) { try { islOp(m, from); } catch (err) { console.error(err); } } });
  function islOp(m, from) {
    const I = F.isl, w = F.world, who = F.nameOf(from);
    switch (m[0]) {
      case 'sin': {                                                 // into the stash (already out of the sender's pack)
        if (!IT[m[1]]) return; const left = slotsAdd(I.stash, F.stashSize(), m[1], Math.max(0, m[2] | 0));
        if (left) give(from, [[m[1], left]], 'The stash is full.'); break;
      }
      case 'pin': {                                                 // (0.23) a pouch emptied into the stash: what does not fit goes back
        const back = [], L = Array.isArray(m[1]) ? m[1].filter(q => q && IT[q[0]] && IT[q[0]].mat && q[1] > 0).slice(0, F.MATS.length) : []; if (!L.length) return;
        for (const q of L) { const l = slotsAdd(I.stash, F.stashSize(), q[0], q[1] | 0); if (l) back.push([q[0], l]); }
        give(from, back, back.length ? 'The stash is full. Still in your pouch: ' + F.itemsText(back) + '.' : 'Your pouch went into the stash: ' + F.itemsText(L) + '.'); break;
      }
      case 'sout': {                                                // out of the stash
        const s = I.stash[m[1] | 0]; if (!s || s[0] !== m[2]) return; const n = Math.min(Math.max(1, m[3] | 0), s[1]);
        s[1] -= n; if (!s[1]) I.stash[m[1] | 0] = null; give(from, [[s[0], n]]); break;
      }
      case 'drop': {                                                // a bag put down, or a pack lost by bleeding out
        const it = (m[4] || []).filter(q => q && IT[q[0]] && q[1] > 0).slice(0, F.PACKMAX + F.MATS.length); if (!it.length) return;
        const b = { id: I.bagN++, x: +m[1], y: +m[2], z: +m[3], it, own: who, pk: m[5] ? 1 : 0, stock: -1 };
        b.y = w.floorAt(b.x, b.z, b.y + 1.2);
        if (b.pk) {
          w.spots.foes.forEach((f, k) => { if (!f.noStock && Math.hypot(b.x - f.x, b.z - f.z) < f.r + 14 && F.foes && F.foes.list.some(e => e.alive && e.kind !== 1 && !e.cop && Math.hypot(e.x - f.x, e.z - f.z) < f.r + 70)) b.stock = k; });
          tellAll(b.stock >= 0 ? (F.fac.side(b.stock) ? 'The garrison has taken ' : 'The smugglers have taken ') + who + '\'s pack into their stockpile at ' + F.stockName(b.stock) + '.' : who + '\'s pack lies where they fell. It is marked on the map.');
        }
        I.bags.push(b);
        // too many bags lying about: the oldest plain ones go
        while (I.bags.length > 40) { const i = I.bags.findIndex(q => !q.pk); I.bags.splice(i < 0 ? 0 : i, 1); }
        break;
      }
      case 'take': {                                                // a bag picked up
        const i = I.bags.findIndex(b => b.id === m[1] && b.stock < 0); if (i < 0) return; const b = I.bags[i]; I.bags.splice(i, 1);
        give(from, b.it, b.pk ? (b.own === who ? 'You have your pack back.' : 'You picked up ' + b.own + '\'s pack.') : 'Picked up: ' + F.itemsText(b.it) + '.'); break;
      }
      case 'stk': {                                                 // a stockpile searched: any packs the smugglers took are in it
        const L = I.bags.filter(b => b.stock === (m[1] | 0)); if (!L.length) return; I.bags = I.bags.filter(b => b.stock !== (m[1] | 0));
        for (const b of L) give(from, b.it, 'In the stockpile: ' + (b.own === who ? 'your own pack.' : b.own + '\'s pack.')); break;
      }
      case 'give': {                                                // from one player's hands to another's
        const e = F.byId(m[1] | 0); if (!IT[m[2]]) return; const it = [[m[2], Math.max(1, m[3] | 0)]];
        if (!e || !e.here) { give(from, it, 'They are not here to take it.'); return; }
        give(e.id, it, who + ' gave you ' + F.itemsText(it) + '.'); return;
      }
      case 'clue': {                                                // a story paper found
        const c = m[1] | 0; if (!F.CLUES[c] || I.clues.indexOf(c) >= 0) return; I.clues.push(c); F.perks.give(90, 'A story paper', from);
        tellAll(who + ' found a paper: ' + F.CLUES[c].n + '. It is kept with the squad\'s papers (Tab).', true); break;
      }
      case 'car': {                                                 // fuel poured in, a wheel changed, a repair, a fill at a pump
        const V = F.veh && F.veh.list[m[1] | 0]; if (!V || V.burnt) return; const d = V.def;
        if (m[2] === 'fuel') V.fuel = Math.min(100, (V.fuel || 0) + 45);
        else if (m[2] === 'pour') V.fuel = Math.min(100, (V.fuel || 0) + Math.max(0, Math.min(8, +m[3] || 0)));          // (0.17: poured while F is held, sent in sips)
        else if (m[2] === 'pump') V.fuel = 100;
        else if (m[2] === 'wheel') { const fl = V.flats || [], i = fl.findIndex(Boolean); if (i >= 0) fl[i] = 0; V.nflat = fl.filter(Boolean).length; V.pull = 0; (d.model.wheels || []).forEach((q, k) => { if (fl[k]) V.pull += Math.sign(q[0]) * 0.9; }); F.perks.give(8, 'Mended', from); }
        else if (m[2] === 'fix') { F.perks.give(8, 'Mended', from); V.hp = Math.min(d.hp, Math.max(V.hp, 0) + d.hp * 0.5); V.eng = 1; V.fire = 0; if (F.veh.mendParts) F.veh.mendParts(V); }
        if (F.saveSoon) F.saveSoon(); return;
      }
      default: if (F.opMore && F.opMore(m, from, who)) break; return;
    }
    F.islChanged();
  }
  F.stockName = k => { const f = F.world.spots.foes[k]; return !f ? 'their place' : f.name === 'Checkpoint' ? 'the checkpoint' : f.name === 'Smuggler camp' ? 'the camp above Hesk' : f.name; };

  // ---- traders and gunfire. Shots near a village stop its trader dealing for a while; shots in among the houses, for the day.
  F.nextDawn = () => (Math.floor((F.absH - F.DAWN) / 24 + 1e-6) + 1) * 24 + F.DAWN;
  F.shotNear = function (x, z, loud) {
    if (!auth() || !F.world || loud < 100) return; const Vs = F.world.spots.villages, S = F.isl.shut;
    for (let k = 0; k < 3 && k < Vs.length; k++) {
      const d = Math.hypot(x - Vs[k].x, z - Vs[k].z), until = d < Vs[k].r + 30 ? F.nextDawn() : d < 280 ? F.absH + 2 : 0;
      if (until > (S[k] || 0) + 0.25) { S[k] = Math.round(until * 100) / 100; F.islChanged(); }
    }
  };

  // ================================================================ once a frame
  F.itemsTick = function (dt) {
    if (!F.rec || !F.me) return;
    F.beltTick(); boltsTick(); if (chrT > 0 && (chrT -= dt) <= 0) { chrT = 0; F.saveChr(); }
    if (auth()) { if (islDirty && (islT -= dt) <= 0) { islDirty = false; islT = 0.25; if (N.peers.size) N.send('ist', F.islShared()); } }
    else if (recDirty && (recT -= dt) <= 0) { recDirty = false; recT = 1.2; N.send('irc', F.rec); }
    if (auth() && recDirty) { recDirty = false; if (F.saveSoon) F.saveSoon(); }
  };
})(window.G);
