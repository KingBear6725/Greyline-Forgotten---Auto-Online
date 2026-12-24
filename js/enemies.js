'use strict';
// Greyline - the militia and the target: where they stand, how they notice you, how they fight and search.
(function (G) {
  const { clamp, sm } = G;
  // What difficulty changes: how many there are, how well they shoot, how fast they react and notice.
  const DIFFS = {
    // (0.15: further apart, Normal a little harder. warm = seconds for their aim to settle, far = how much worse it gets
    // past 70 m, nade = how ready they are with grenades)
    easy: { n: 0.7, spread: 95, react: 1.8, aw: 0.7, dmg: 0.45, reinf: 1, tac: 0.35, mortar: 0, air: 1, airGun: false, warm: 3.6, far: 1.3, nade: 0.5 },
    normal: { n: 1, spread: 56, react: 1.0, aw: 1.05, dmg: 0.85, reinf: 3, tac: 1.15, mortar: 1, air: 1, airGun: true, warm: 2.4, far: 1, nade: 1.15 },
    hard: { n: 1.35, spread: 36, react: 0.6, aw: 1.3, dmg: 1.2, reinf: 4, tac: 1.5, mortar: 2, air: 2, airGun: true, warm: 1.6, far: 0.8, nade: 1.5 }
  };
  const DARK = [44, 44, 40], SKIN = [150, 116, 90];
  const SIGHT = 64;             // metres: beyond this a calm militiaman cannot spot you at all, even at noon
  // What they look like is built per person in figure.js: clothes by role and by the country they live in.
  const GUN_FOR = { target: 'pistol', escort: 'carbine', sentry: 'dmr', patrol: 'ak', guard: 'ak', officer: 'pistol', sniper: 'dmr', rival: 'ak', heavy: 'mg' };
  const CALM = { post: 1, patrol: 1, follow: 1, travel: 1, 'return': 1, ride: 1, routine: 1, raid: 1 };
  // How long a sniper holds his aim on you, glinting, before he fires; and how hard that one round hits (before difficulty).
  const SNIPE_AIM = { easy: 3.6, normal: 2.1, hard: 1.4 }, SNIPE_DMG = 110;
  // What guards say out loud.
  const SAY = {
    nade: ['Fire in the hole!', 'Frag out! Get him out of there!', 'Fire in the hole!'],
    reload: ['Reload!'],
    who: ['Who\'s there?', 'Hey! Who\'s that?', 'Did you hear that?', 'Something moved over there.', 'Show yourself!'],
    nothing: ['Must be the wind.', 'Nothing. Probably an animal.', 'Huh. Nothing there.', 'I\'m seeing things.', 'Forget it.'],
    contact: ['There! Contact!', 'Over there! Fire!', 'Intruder!', 'I see him!'],
    lost: ['Where did he go?', 'Lost him! Spread out!', 'He\'s hiding somewhere. Find him!'],
    body: ['Man down! Over here!', 'Someone\'s killed him!', 'Body! We\'ve got a body!'],
    look: ['I\'ll go and look.', 'Wait here, I\'ll check it.', 'Going to take a look.'],
    lamp: ['Who shot the light out?', 'The lamp\'s gone. I\'ll fix it.'],
    hit: ['I\'m hit! Falling back!', 'I\'m hit! Cover me!', 'Pulling back!'],
    move: ['Moving!', 'Cover me, I\'m moving!', 'Going up!'],
    covering: ['Covering!', 'Go, I\'ve got you!', 'Keep his head down!']
  };
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 0.8165;
  const angDiff = (a, b) => { let d = (a - b) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; return d; };
  const lerp3 = (a, b, k, i) => a[i] + (b[i] - a[i]) * k;

  G.Militia = class {
    constructor(world, chunks, arsenal, fx, diffKey, tier) {
      this.w = world; this.chunks = chunks; this.ars = arsenal; this.fx = fx; this.D = Object.assign({}, DIFFS[diffKey] || DIFFS.normal); this.diff = diffKey || 'normal';
      this.brawlT = 0; this.rivals = 0; this.glintSaid = false; this.fightNoiseT = 0;
      // A campaign region can field more or fewer men than usual, and better or worse shots.
      if (tier) { this.men = tier.men || 0; this.D.spread *= tier.spread || 1; }
      this.D.spread *= 0.85;          // steadier shots than before, at every difficulty
      this.list = []; this.mb = new G.MeshBuf(4096); this.mbFar = new G.MeshBuf(2048); this.r = G.rng(world.seed ^ 0x5EED5EED); this.near = []; this.pose = {};
      this.time = 0; this.reinf = []; this.lastReinf = -999; this.targetDead = false; this.huntT = 0; this.kills = 0; this.spotted = 0;
      this.target = null; this.marked = false; this.onTargetDown = null; this.vis = 0; this.ev = []; this.px = 0; this.pz = 0; this.lightBuf = null; this.fighting = 0; this.weather = null; this.markTick = 0;
      this.nav = new G.Nav(world); this.plans = 3; this.flankers = 0; this.alarm = null; this.hours = 12; this.tired = false; this.routT = 0;
      // seenAt = where and when a fighting man last had eyes on you; hunt = everyone keeps coming (the job is done and they know it);
      // ord = your smoke; carried = the body on your shoulder; pRiding = you are in a vehicle (anyone you lead rides along).
      // (CO-OP OFF: carried, held, hunt and pRiding belonged to the one player and stay null / false here; seenAt is the
      // last sighting of any player, with that player's id.)
      this.seenAt = null; this.searching = 0; this.ord = null; this.carried = null; this.bodyT = 0; this.hunt = false; this.bodiesFound = 0; this.silentKills = 0; this.pRiding = false; this.held = null;
      // players = the live players, as of the last update; ghost = this machine only draws the men (foes-net.js);
      // netEv = things that happen once, for the caller to send to the machines that only draw them.
      this.players = []; this._pd = [0, 0, 0, 0]; this._lit = 1; this.ghost = false; this.netEv = []; this.onGhostHit = null; this.onGhostSup = null; this.onGhostNoise = null; this.localId = -1; this.ghostShots = true;
      this.spawn();
    }

    // Height of the ground or the floor under a point, for someone whose feet are near y.
    floor(x, z, y) {
      const w = this.w; let f = w.heightAt(x, z);
      const bl = w.solidGrid.get(((z / 16) | 0) * G.GW + ((x / 16) | 0));
      if (bl) { const S = w.solids; for (let q = 0; q < bl.length; q++) { const o = bl[q], top = S[o + 7]; if (top <= f || y < top - 0.5) continue; const dx = x - S[o], dz = z - S[o + 1], c = S[o + 4], s = S[o + 5]; if (Math.abs(dx * c + dz * s) <= S[o + 2] && Math.abs(-dx * s + dz * c) <= S[o + 3]) f = top; } }
      return this.chunks ? Math.max(f, this.chunks.rockFloor(x, z, y + 0.5)) : f;
    }
    // Is anything solid (a wall, a crate, a tank) in the way of a body of radius R from y + lo to y + hi at this point?
    // Doors and what lies under the ground do not count.
    blockedAt(x, y, z, R, lo, hi) {
      const w = this.w, bl = w.solidGrid.get(((z / 16) | 0) * G.GW + ((x / 16) | 0)); if (!bl) return false;
      const S = w.solids;
      for (let q = 0; q < bl.length; q++) {
        const o = bl[q]; if (w.sflag && (w.sflag[o >> 3] & 4)) continue;
        if (S[o + 7] <= y + lo || S[o + 6] >= y + hi) continue;
        const c = S[o + 4], s = S[o + 5], ax = x - S[o], az = z - S[o + 1];
        if (Math.abs(ax * c + az * s) <= S[o + 2] + R && Math.abs(-ax * s + az * c) <= S[o + 3] + R) return true;
      }
      return false;
    }
    // Someone standing inside a wall or in deep water is moved to the nearest spot where a man can stand, on the
    // same level (yHint is the height their feet should be near).
    unstick(e, yHint) {
      const w = this.w, bad = (x, y, z) => this.blockedAt(x, y, z, 0.3, 0.45, 1.7) || (!e.wade && w.waterAt(x, z) - y > 0.75);
      if (!bad(e.x, e.y, e.z)) return;
      for (let rr = 0.6; rr < 14; rr += 0.6) {
        const n = Math.max(8, Math.round(rr * 5));
        for (let k = 0; k < n; k++) {
          const a = k / n * 6.283, x = e.x + Math.cos(a) * rr, z = e.z + Math.sin(a) * rr, y = this.floor(x, z, yHint);
          if (Math.abs(y - e.y) > 2.5 || bad(x, y, z)) continue;
          e.x = x; e.z = z; e.y = y; if (e.home && !e.route) e.home = { x, z }; return;
        }
      }
    }
    // A body comes to rest on whatever is under it: never half inside a wall, never hanging off a ledge or a roof
    // edge (it slides down to the ground below), and in deep water it floats.
    settle(e) {
      e.settled = true; if (e.riding || e.hide) return;
      const w = this.w, flat = (x, z, y) => this.floor(x, z, y + 0.5);
      const clearLie = (x, z, yaw, fall, y) => { for (const t of [0.5, 1.1, 1.7]) { const hx = x - Math.sin(yaw) * t * fall, hz = z + Math.cos(yaw) * t * fall; if (this.blockedAt(hx, y, hz, 0.12, 0.15, 0.6)) return false; } return true; };
      // Lie clear of walls: the way they fell, else the other way, else turned to the side.
      if (!clearLie(e.x, e.z, e.yaw, e.fall, e.y)) {
        let ok = false;
        for (const tr of [[0, -1], [1.571, 1], [-1.571, 1], [3.1416, 1], [0.785, 1], [-0.785, 1]]) { const yaw = e.yaw + tr[0], fall = e.fall * tr[1]; if (clearLie(e.x, e.z, yaw, fall, e.y)) { e.yaw = yaw; e.fall = fall; ok = true; break; } }
        if (!ok) { const f = this.nav.nearFree(e.x | 0, e.z | 0, 4); if (f) { e.x = f[0] + 0.5; e.z = f[1] + 0.5; e.y = flat(e.x, e.z, e.y); } }
      }
      // Off a ledge: slide toward the low side until the whole body rests on one level.
      for (let k = 0; k < 6; k++) {
        const y0 = flat(e.x, e.z, e.y), hx = e.x - Math.sin(e.yaw) * 1.7 * e.fall, hz = e.z + Math.cos(e.yaw) * 1.7 * e.fall, yh = flat(hx, hz, e.y);
        e.y = y0; if (Math.abs(yh - y0) < 0.6) break;
        const dir = yh < y0 ? 1 : -1, nx = e.x - Math.sin(e.yaw) * 0.9 * e.fall * dir, nz = e.z + Math.cos(e.yaw) * 0.9 * e.fall * dir;
        if (this.blockedAt(nx, Math.min(y0, yh), nz, 0.15, 0.15, 0.6)) break;
        e.x = nx; e.z = nz; e.y = flat(nx, nz, y0);
      }
      { const hx = e.x - Math.sin(e.yaw) * 1.7 * e.fall, hz = e.z + Math.cos(e.yaw) * 1.7 * e.fall; e.tilt = clamp(-Math.atan2(flat(hx, hz, e.y) - e.y, 1.7), -0.3, 0.3); }
      // Deep water: it floats, face down, and drifts slowly. Nobody will find it.
      const wl = w.waterAt(e.x, e.z);
      if (wl - e.y > 0.5) { e.floatB = true; e.sunk = true; e.y = wl - 0.22; e.tilt = 0; e.driftA = Math.random() * 6.283; } else e.floatB = false;
      if (e.drop && this.blockedAt(e.drop.x, e.drop.y, e.drop.z, 0.1, 0.0, 0.3)) { e.drop.x = e.x; e.drop.z = e.z; e.drop.y = e.y + 0.04; }
      if (e.drop) { const dl = w.waterAt(e.drop.x, e.drop.z); if (dl > e.drop.y + 0.1) e.drop.gone = true; }
    }

    spawn() {
      const w = this.w, r = this.r, T = w.target || {};
      // Three times the men there used to be: a region that is truly occupied. Every post is manned whatever the
      // numbers; the rest walk the roads in pairs and swell the compound and camps.
      let budget = Math.round((this.men || T.militia) * this.D.n * 3 * 0.75);          // a quarter fewer than before
      const local = (s, lx, lz) => { const c = Math.cos(s.rot || 0), sn = Math.sin(s.rot || 0); return [s.x + lx * c - lz * sn, s.z + lx * sn + lz * c]; };
      const add = (x, z, o) => {
        // Each man has his own run of chance, from the world's seed and his place in the list, so that one added later
        // (his looks, clothes, kit and weapon) comes out the same on every machine. His place in the list is his id.
        const idx = this.list.length, r = G.rng(G.hashI(idx, 0x4D31, w.seed ^ 0xC10735)), kr = r;
        const e = { x, z, y: 0, yaw: r() * 6.283, home: { x, z }, state: 'post', base: 'post', aw: 0, hp: 100, alive: true, kind: 0, v: (r() * 3) | 0, ph: r() * 6,
          think: r() * 0.25, fireT: 0, burst: 0, seenT: 99, lk: null, searchT: 0, look: r() * 6.283, lookT: r() * 5, stuck: 0, det: 0, detA: 0, speed: 0, elev: false,
          route: null, ri: 0, rd: 1, site: null, lead: null, off: null, react: 0, skill: 0.8 + r() * 0.4, vis: 0, susT: 0, alerted: false, moveT: 0, mdir: 0, wait: 0, aim: 0 };
        e.hp = 130;           // tougher than before: three or four body hits from a rifle
        Object.assign(e, o);
        // In the compound the yard is a slab over the bunker, so people start on the yard, not on the ground beneath it.
        // People start on whatever floor the site was built at (a quay, a deck, a yard slab), never underneath it.
        const yH = e.elev ? e.yHint : (e.site && e.site.y > -50 && e.site.type !== 'tower' && e.site.type !== 'mast' ? Math.max(w.heightAt(x, z), e.site.y) : w.heightAt(x, z)) + 0.3;
        e.y = this.floor(x, z, yH); e.look = e.yaw;
        if (!e.elev && !e.hide) this.unstick(e, yH);
        // Clothes, kit and weapon by role; colours from the country they are standing in.
        const role = e.role || (e.kind ? 'target' : e.elev ? 'sentry' : e.lead && e.lead.kind ? 'escort' : e.route || e.lead ? 'patrol' : 'guard'), w3 = [0, 0, 0]; w.weightsAt(x, z, w3);
        let bi = 0; for (let q = 1; q < w.nb; q++) if (w3[q] > w3[bi]) bi = q;
        // Some guards and patrols wear a vest and helmet that stop a body shot; more of them in the harder regions.
        if ((role === 'guard' || role === 'patrol' || role === 'escort') && !e.vest && kr() < 0.12 + 0.08 * (w.tier || 1) + (this.diff === 'hard' ? 0.1 : 0)) e.vest = 1;
        if (role === 'heavy') { e.vest = 2; e.hp = 170; e.slow = true; }
        if (role === 'escort') e.vest = 1;
        const kitRole = e.vest === 1 && role !== 'escort' ? 'armoured' : role;
        e.role = role; e.kit = role === 'target' && T.kitLook ? G.Figure.kit(Object.assign({ skin: [160, 122, 94], trousers: [70, 66, 58], boots: [40, 36, 32], holster: true, sleeves: 'long' }, T.kitLook)) : G.Figure.militiaKit(kitRole, kr, w.chain[bi]);
        e.gunName = (role === 'patrol' || role === 'rival') && kr() < 0.15 ? 'mg' : GUN_FOR[role] || 'ak';
        // Not everyone has the same rifle: here and there an old submachine gun, a carbine, a battle rifle or a light machine gun.
        if (e.gunName === 'ak') { const q = kr(), pt = role !== 'guard'; e.gunName = q < 0.09 ? 'smg' : q < 0.16 ? 'm1' : q < 0.23 ? 'battle' : pt && q < 0.3 ? 'rpk' : 'ak'; }
        e.gun = G.Figure.GUNS[e.gunName];
        e.carry = role === 'guard' || role === 'patrol' ? (kr() < 0.4 ? 1 : kr() < 0.35 ? 2 : 0) : 0; e.kneeler = kr() < 0.6; e.seed = (kr() * 1000) | 0; e.walker = role === 'guard' && !e.elev && kr() < 0.55; e.brave = kr();
        e.walkK = 0; e.runK = 0; e.alertK = 0; e.kn = 0; e.aimP = 0; e.hitT = 0; e.aimT = 0; e.ht = 1.8; e.dk = 0; e.duck = 0; e.tac = '';
        e.idx = idx; e.tgt = null; e.nd = 1e9; e.lieK = 0; e.sitK = 0; e.pw = 0; e.wp = 0;
        this.list.push(e); return e;
      };
      // Every post at every site is always manned, whatever the region's numbers; only the extras come out of the budget.
      // About one ordinary guard post in four stands empty (never a tower, an officer, a heavy gunner or a sniper).
      const post = (s, lx, lz, o) => { budget--; if ((!o || (!o.elev && !o.officer && !o.sniper && o.role !== 'heavy')) && r() < 0.25) return null; const p = local(s, lx, lz); return add(p[0], p[1], Object.assign({ site: s }, o)); };
      this.addMan = add;                                           // for people who arrive later: a convoy's crews, another armed group
      // Camp Halyard's own map: no militia at all (a placeholder target is kept out of sight, far off, for the code that expects one).
      // noMilitia: the same, for a game that places its own men with addMan (the placeholder is list[0] on every machine).
      if (w.opts && (w.opts.halyard || w.opts.noMilitia)) { this.target = add(G.WORLD / 2 + 2500, G.WORLD / 2 + 2500, { kind: 1, hide: true, site: null }); this.total = 0; return; }

      // The target and their escort.
      // Where in the hideout the target is found: indoors where there is an office or a gatehouse.
      const TP = { compound: [-4, -2], town: [12, -9], airfield: [66, 62], factory: [22, 22], harbour: [12, -26], dam: [0, 0] }, hs = T.site, tp = local(hs, (TP[hs.type] || [2.5, -2.5])[0], (TP[hs.type] || [2.5, -2.5])[1]);
      if (hs.type === 'factory' && hs.big) { const q = local(hs, 26, 30); tp[0] = q[0]; tp[1] = q[1]; }
      const tgt = this.target = add(tp[0], tp[1], { kind: 1, v: 3, site: hs, skill: 0.6, mode: 1, route: null, travel: 0, wait: 60 + r() * 120 });
      // The target stays at the hideout and never takes to the road. When the alarm goes up they make for the strongest
      // room there (the armoury at the far end of the bunker under the compound, or the command hut at a camp): safe is
      // the way to it, guard is where the escort then stands to hold the way in.
      if (w.sites.indexOf(hs) >= 0 && hs.type === 'compound') {
        tgt.safe = [[-1.3, -3.6], [-1.3, -2.0], [-1.3, 1.9], [0.5, 2.9], [3.35, 2.6], [3.35, 1.1], [4.9, 1.1], [6.6, -1.25], [8.0, -1.25], [8.6, 1.2]].map(q => local(hs, q[0], q[1]));
        tgt.guard = [local(hs, -3.0, -4.2), local(hs, 0.6, -4.2)];
      } else if (w.sites.indexOf(hs) >= 0 && hs.type === 'camp') {
        const c = local(hs, -1.2, -10.5), f = this.nav.nearFree(c[0] | 0, c[1] | 0, 2); tgt.safe = [f ? [f[0] + 0.5, f[1] + 0.5] : c]; tgt.safe.nav = true;
        tgt.guard = [local(hs, -1.6, -6.4), local(hs, 1.6, -6.4)];
      }
      // The escort: two men, or for the last target a full armoured bodyguard who never leave her side.
      const esc = T.guards || 2;
      for (let i = 0; i < esc; i++) { budget--; const g = add(tp[0] + (i % 2 ? 1.6 : -1.6), tp[1] + 1.5 + (i >> 1) * 1.6, { site: hs, lead: tgt, off: [(i % 2 ? 1.7 : -1.7), 1.6 + (i >> 1) * 1.7], state: 'follow', base: 'follow' }); if (esc > 2) { g.vest = 2; g.hp = 170; } }
      // A tell-tale: the hideout has two more guards than a place like it would, at the back by the mast.
      if (hs.type === 'compound') { post(hs, -14, -14.6); post(hs, 12, -2); } else if (hs.type === 'camp') { post(hs, 4.6, -13); post(hs, -4.2, -13.6); }

      // Sentries up the towers, then guards at each kind of site.
      for (const s of w.sites) {
        if (s.type === 'tower') post(s, 0, 0, { elev: true, yHint: s.y + 6.5 });
        else if (s.type === 'compound') {
          const W2 = s.W2 || 22, D2 = s.D2 || 17;
          post(s, -10, -4.6, { role: 'officer', officer: true });
          // Heavy gunners only at the big places: one on the gate road and one in the yard.
          post(s, 0, D2 + 7, { role: 'heavy' }); post(s, 12, -6, { role: 'heavy' });
          if (s.gates) for (const g of s.gates.slice(1)) post(s, g[0], g[1]);          // a man at every side gate
          post(s, -W2 + 3.2, D2 - 3.2, { elev: true, yHint: s.y + 6 }); post(s, W2 - 3.2, -D2 + 3.2, { elev: true, yHint: s.y + 6 }); post(s, -3.6, D2 + 3.5); post(s, 3.6, D2 + 3.5); post(s, 8, 3); post(s, -14, -1);
          // the keep gate, and men about the bigger outer yard
          if (s.keep) { const [KW, KD] = s.keep; post(s, -3.4, KD + 2.2); post(s, 3.4, KD + 2.2); post(s, (KW + W2) / 2, 0); post(s, -(KW + W2) / 2, 4); post(s, 10, (KD + D2) / 2); post(s, -14, -(KD + D2) / 2); }
          if (s.outer) { const [OX, OZ] = s.outer; post(s, -OX + 2, -OZ + 2, { elev: true, yHint: s.y + 7 }); post(s, OX - 2, -OZ + 2, { elev: true, yHint: s.y + 7 }); post(s, -5, OZ + 1.5); post(s, 5, OZ + 1.5); }
        }
        else if (s.type === 'checkpoint') { post(s, -3.2, 3); post(s, 3.2, -3); }
        else if (s.type === 'town') {
          const ZL = Math.min(62, s.r - 18);
          for (const q of [[-4, ZL + 10], [4, ZL + 10], [-4, -ZL - 10], [4, -ZL - 10], [-6, 3], [6, -4]]) post(s, q[0], q[1]);
          const route = [[0, -ZL + 4], [0, 0], [0, ZL - 4]].map(q => local(s, q[0], q[1])); const L = add(route[0][0], route[0][1], { site: s, route, ri: 0, state: 'patrol', base: 'patrol' }); add(route[0][0] + 1.5, route[0][1], { site: s, lead: L, off: [1.4, 1.8], state: 'follow', base: 'follow' });
        }
        else if (s.type === 'airfield') {
          for (const q of [[40, 50], [40, -50], [66, -14], [66, 30], [32, -57], [28, -57], [70, -78], [84, 50], [96, -30], [58, 66]]) post(s, q[0], q[1]);
          post(s, 66, 61.2, { elev: true, yHint: s.y + 5.8 });
          post(s, 66, 10, { role: 'officer', officer: true }); post(s, 44, 0, { role: 'heavy' }); post(s, 84, -54, { role: 'heavy' });
        }
        else if (s.type === 'factory') {
          if (s.big) {
            for (const q of [[-3, 70], [3, 70], [4, 2], [-10, 0], [14, -6], [-20, -4], [20, -8], [22, 20], [-24, 30], [40, -36], [-48, -40], [50, 40], [-60, 6]]) post(s, q[0], q[1]);
            post(s, -8, 48, { elev: true, yHint: s.y + 8.7 }); post(s, 8, 22, { elev: true, yHint: s.y + 17.5 }); post(s, 44, 14, { elev: true, yHint: s.y + 14.2 });
            post(s, 26, 24, { role: 'officer', officer: true }); post(s, -12, 30, { role: 'heavy' }); post(s, 0, -40, { role: 'heavy' });
          } else {
            for (const q of [[-3, 56], [3, 56], [4, 4], [-8, 18], [12, -4], [-20, 0], [20, -9], [24, 18]]) post(s, q[0], q[1]);
            post(s, -4, 32, { elev: true, yHint: s.y + 8.7 });
            post(s, 2, 12, { role: 'officer', officer: true }); post(s, -12, 30, { role: 'heavy' });
          }
        }
        else if (s.type === 'harbour') {
          for (const q of [[-20, 16], [18, 16], [0, 36], [-8, -16], [22, -16], [-14, 6], [10, 4], [-3, -46], [3, -46], [-40, -16], [44, -2], [30, 30], [-44, 30]]) post(s, q[0], q[1]);
          post(s, 12, -20, { role: 'officer', officer: true }); post(s, -20, 26, { role: 'heavy' });
          // men aboard the ship: on deck, by the hatch, and up on the bridge roof with a rifle
          if (s.ship) { const S = s.ship; for (const q of [[S.x + 8, S.z - 4.5], [S.x - 10, S.z + 4], [S.x + 20, S.z]]) post(s, q[0], q[1], { elev: true, yHint: s.y + S.deck + 0.3 }); post(s, S.x - 4, S.z, { elev: true, yHint: s.y + S.hold + 0.3 });
            const p = local(s, S.bx, S.z); const e = add(p[0], p[1], { site: s, role: 'sniper', sniper: true, elev: true, yHint: s.y + S.deck + 7.3, state: 'post', base: 'post' }); e.yaw0 = e.yaw = (s.rot || 0) + Math.PI; }
        }
        else if (s.type === 'dam') {
          for (const q of [[-s.len / 2 - 3, -3], [s.len / 2 + 3, -3], [-3, 4.5], [3, -4.5]]) post(s, q[0], q[1]);
          const p = local(s, s.len / 4, 5); const e = add(p[0], p[1], { site: s, role: 'sniper', sniper: true, elev: true, yHint: s.y + 0.3, state: 'post', base: 'post' }); e.yaw0 = e.yaw = (s.rot || 0);
        }
        else if (s.type === 'roadblock') { for (const q of [[-4.2, 1.5], [4.4, -1.2]]) { const p = local(s, q[0], q[1]); add(p[0], p[1], { site: s, rb: true }); } }      // always manned, over and above the region's numbers
        else if (s.type === 'camp') { post(s, 2.6, 2.2); post(s, -3, -1.5); }
        else if (s.type === 'depot') { post(s, 2.5, 13.5); post(s, -3, 1.5); }
      }
      // Patrols walk the main roads in pairs.
      const mainRoads = w.roads.filter(rd => rd.kind === 0 && rd.pts.length > 60);
      for (let k = 0; k < Math.min(6, mainRoads.length * 2) && budget > 1; k++) {
        const rd = mainRoads[(r() * mainRoads.length) | 0], route = rd.pts.filter((p, i) => i % 6 === 0), i0 = 2 + ((r() * Math.max(1, route.length - 4)) | 0);
        if (route.length < 6) continue;
        budget -= 2;
        const lead = add(route[i0][0], route[i0][1], { route, ri: i0, state: 'patrol', base: 'patrol' });
        add(route[i0][0] + 1.5, route[i0][1] + 1.5, { lead, off: [1.4, 1.8], state: 'follow', base: 'follow' });
      }
      // Anyone left over reinforces the compound and the camps.
      const extra = w.sites.filter(s => s.type === 'compound' || s.type === 'camp');
      for (let k = 0; budget > 0 && extra.length && k < 240; k++) { const s = extra[k % extra.length], a = r() * 6.283, d = 4 + r() * (s.type === 'compound' ? 10 : 6); post(s, Math.sin(a) * d, Math.cos(a) * d); }
      this.placeSnipers();
      this.total = this.list.length - 1;
      // Each man at the compound knows where he goes to fight from when the alarm is up.
      let di = 0; for (const e of this.list) if (e.site && e.site.type === 'compound' && e.site.defPts && !e.elev && !e.kind && !e.lead) e.dpi = di++;
    }
    // Snipers in hides on the high ground round the compound and the hideout, watching the ways in. None at first;
    // one from the second tier of compound, two at the third, three at the top (one fewer on Easy).
    placeSnipers() {
      const w = this.w, r = this.r, T = w.tier || 1; let n = T >= 4 ? 3 : T >= 3 ? 2 : T >= 2 ? 1 : 0; if (this.diff === 'easy') n--;
      if (n <= 0 || !this.addMan) return;
      const comp = w.sites.find(s => s.type === 'compound'), hide = w.target && w.target.site, around = [];
      if (comp) around.push(comp); if (hide && hide !== comp && w.sites.indexOf(hide) >= 0) around.push(hide);
      if (!around.length) return;
      const spots = [];
      for (let k = 0; k < n; k++) {
        const s = around[k % around.length], sy = s.y || w.heightAt(s.x, s.z); let best = null, bs = -1e9;
        for (let t = 0; t < 220; t++) {
          const a = r() * 6.283, d = 110 + r() * 220, x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d, h = w.heightAt(x, z);
          if (x < G.M0 + 40 || z < G.M0 + 40 || x > G.M1 - 40 || z > G.M1 - 40 || w.waterAt(x, z) > h - 0.2 || w.slopeAt(x, z) > 0.55 || !this.nav.free(x, z)) continue;
          if (spots.some(q => Math.hypot(q[0] - x, q[1] - z) < 90) || w.sites.some(q => Math.hypot(q.x - x, q.z - z) < (q.r || 10) + 12)) continue;
          if (!w.los(x, h + 1.1, z, s.x, sy + 2, s.z)) continue;           // he must be able to see the place he guards
          const sc = (h - sy) + r() * 4 - Math.abs(d - 200) * 0.02; if (sc > bs) { bs = sc; best = [x, z, a]; }
        }
        if (!best) continue; spots.push(best);
        // He faces outward, along the way someone would come in.
        const e = this.addMan(best[0], best[1], { site: s, role: 'sniper', sniper: true, elev: true, state: 'post', base: 'post', skill: 1.1 });
        e.yaw = e.look = e.yaw0 = Math.PI - best[2]; e.kneeler = true; e.aimHold = 0; e.glint = 0;
      }
      this.snipers = spots.length;
    }
    // The day's routine for the men at camps, checkpoints, depots and the compound, worked out every second and a half.
    // Night: most sleep, a few stay up (tired). Dawn: roll call in the yard. Mealtimes: half of them round the fire.
    // A few times a day the guard changes and posts are busy for a minute. Nothing of this while the region is alarmed.
    routines() {
      const h = this.hours, night = h >= 22 || h < 5.5, drill = h >= 6 && h < 6.6, meal = !!this.w.meal, shift = [6.6, 14, 22].some(t => h >= t && h < t + 0.25);
      this.tired = night;
      const calm = !this.alarm || this.alarm.level === 0, used = new Map();
      for (const e of this.list) {
        if (!e.alive || e.kind || e.elev || e.ward || e.riding || e.lead || e.base !== 'post' || !e.site || (e.state !== 'post' && e.state !== 'routine')) continue;
        const s = e.site, t = s.type; if (t !== 'compound' && t !== 'camp' && t !== 'checkpoint' && t !== 'depot') continue;
        const k = e.seed % 10, n = used.get(s) || 0; used.set(s, n + 1);
        let kind = 'post';
        if (calm && !(e.edgeK > 1)) {                       // (on edge after a fight: everyone stays at a post, see f-ai.js)
          if (drill && (t === 'compound' || t === 'camp')) kind = 'drill';
          else if (night && k < 7 && s.beds && s.beds.length) kind = 'sleep';
          else if (meal && k < 5 && s.fires && s.fires.length) kind = 'meal';
          else if (shift && k < 6) kind = 'shift';
        }
        if (e.act && e.act.kind === kind && e.state === 'routine') continue;
        if (kind === 'post') { if (e.state === 'routine') { e.act = null; e.state = 'return'; } continue; }
        e.act = this.spot(e, s, kind, n); if (e.act) { e.state = 'routine'; e.path = null; }
      }
    }
    spot(e, s, kind, n) {
      if (kind === 'sleep') {
        const b = s.beds[n % s.beds.length], fx = Math.sin(b.yaw), fz = -Math.cos(b.yaw);
        return { kind, x: b.x + Math.cos(b.yaw) * 0.95, z: b.z + Math.sin(b.yaw) * 0.95, bx: b.x - fx * 0.8, bz: b.z - fz * 0.8, by: b.y, yaw: b.yaw };
      }
      if (kind === 'meal') { const f = s.fires[0], a = n * 0.95 + 0.4, x = f[0] + Math.cos(a) * 2.3, z = f[1] + Math.sin(a) * 2.3; return { kind, x, z, yaw: Math.atan2(f[0] - x, -(f[1] - z)) }; }
      if (kind === 'drill') { const y0 = s.type === 'compound' ? 7 : 4.5, p = this.loc(s, -4.8 + (n % 5) * 2.4, y0 + ((n / 5) | 0) * 1.6); return { kind, x: p[0], z: p[1], yaw: s.rot || 0 }; }
      const p = this.loc(s, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8); return { kind: 'shift', x: p[0], z: p[1], yaw: 0 };
    }
    // The live player an object stands for (that object, or the one with the same id), or null: a player who is down
    // or respawning, or who has left, is nobody to them.
    live(p) {
      if (!p) return null; const P = this.players;
      for (let k = 0; k < P.length; k++) { const q = P[k]; if ((q === p || (p.id !== undefined && q.id === p.id)) && !q.dead) return q; }
      return null;
    }
    // What the men can make of one player right now: the light on them and how much the plants round them hide them.
    // Kept on the player object as p._mc and worked out once a frame for every live player. (A machine that only draws
    // the men can call it for its own player, for the VISIBLE meter: p._mc.exposure.)
    ctxOf(p, env) {
      const w = this.w, C = p._mc || (p._mc = { light: 1, cover: 0, grassCover: 0, inBush: false, exposure: 1, pv: 0 });
      const lit = env ? clamp(env.sunH * 4 + 0.35, 0.07 + 0.08 * (env.moonK || 0), 1) * (env.dim || 1) : this._lit;          // (0.13: a new moon hides you better than a full one)          // (env.dim: indoors, out of the daylight)
      // Standing in lamplight, firelight, a searchlight beam or your own headlights gives you away at night.
      let lamp = 0; const LBf = this.lightBuf;
      if (LBf) for (let i = 0; i < LBf.n; i++) { const ax = LBf.lp[i * 4] - p.x, ay = LBf.lp[i * 4 + 1] - p.y - 1, az = LBf.lp[i * 4 + 2] - p.z, q = 1 - (ax * ax + ay * ay + az * az) / (LBf.lp[i * 4 + 3] * LBf.lp[i * 4 + 3]); if (q > lamp && G.inRoom(LBf, i, p.x, p.y + 1, p.z)) lamp = q; }
      // (p.flash: that player's own muzzle flash, this frame; a laser sight shows in the dark, headlights far more)
      const light = Math.max(lit, p.flash ? 0.85 : 0, clamp(lamp * 1.3, 0, 1) * 0.9, p.laser ? 0.32 : 0, p.headlights ? 0.6 : 0);
      const w3 = this._w3 || (this._w3 = [0, 0, 0]); w.weightsAt(p.x, p.z, w3);
      let grass = 0, trees = 0;
      for (let k = 0; k < w.nb; k++) { const b = w.biomes[k]; grass += w3[k] * b.grass.d * b.grass.h; trees += w3[k] * (b.id === 'forest' || b.id === 'jungle' ? 1 : b.id === 'swamp' ? 0.6 : b.id === 'snow' ? 0.4 : 0.1); }
      const up = p.y > w.heightAt(p.x, p.z) + 1; if (up) grass = trees = 0;          // (0.26: on a deck, a roof or an upper floor the plants down on the ground hide nobody)
      const st = p.stance | 0, gc = clamp(grass * 6, 0, 0.75), sp = Math.hypot(p.vx || 0, p.vz || 0);
      // Inside a thick bush (or right up against one)?
      let inBush = false; if (!up) { const B = this.chunks && this.chunks.bushes && this.chunks.bushes(p.x, p.z); if (B) for (let i = 0; i < B.length; i += 4) if (Math.hypot(B[i] - p.x, B[i + 1] - p.z) < B[i + 2] + 0.3) { inBush = true; break; } }
      C.light = light; C.grassCover = gc; C.inBush = inBush; C.pv = sp;
      C.cover = Math.min(0.9, gc * (st === 2 ? 1 : st === 1 ? 0.5 : 0.1) + trees * 0.3 * (st ? 1 : 0.6));
      // How visible they are right now, for the meter on the HUD: light on them, how low they are, how fast, what hides them.
      C.exposure = st === 2 && sp < 0.6 && (gc > 0.35 || inBush) ? 0.03
        : clamp((light - 0.08) * 1.15, 0.03, 1) * (st === 2 ? 0.35 : st === 1 ? 0.65 : 1) * (sp > 5 ? 1.25 : sp > 1.5 ? 1 : 0.8) * (1 - C.cover * 0.8) * (this.weather ? 1 - 0.5 * this.weather.rain : 1);
      return C;
    }
    // How he carries himself, eased toward what he is doing: in stride or not, weapon up or down, kneeling, lying,
    // sitting. The same on the machine that runs him and on one that only draws him.
    carriage(e, dt, speed, calm, kneel, duck, aimWant, pitch, lie, sit) {
      const kq = Math.min(1, dt * 8);
      e.aim += ((aimWant ? 1 : 0) - e.aim) * kq;
      e.walkK += (Math.min(1, speed / 1.1) - e.walkK) * kq; e.runK += ((speed > 3 ? 1 : 0) - e.runK) * kq; e.alertK += ((calm ? 0 : 1) - e.alertK) * Math.min(1, dt * 5);
      e.kn += ((kneel ? 1 : 0) - e.kn) * Math.min(1, dt * 6); e.dk += ((duck ? 1 : 0) - e.dk) * Math.min(1, dt * 7); e.ht = 1.8 - 0.5 * e.kn - 0.35 * e.dk;
      e.aimP += ((e.aim > 0.3 ? pitch : 0) - e.aimP) * kq;
      e.lieK += ((lie ? 1 : 0) - e.lieK) * Math.min(1, dt * 13); e.sitK += ((sit ? 1 : 0) - e.sitK) * Math.min(1, dt * 10);
    }
    // Something to be heard (or a line to show): on the list the caller plays and clears each frame, and passed on to
    // the machines that only draw the men.
    emit(o, e) { if (e) o.v = e.vp || (e.vp = 0.86 + Math.random() * 0.26); this.ev.push(o); if (!this.ghost && this.netRelay) this.netRelay(o); }
    // players = everyone in the game (up to four): plain objects with id, x, y, z (feet), vx, vz, yaw, stance, eye and
    // dead, and optionally laser, headlights, depth, flash. Written back onto each: aw, hot, seen, alert (see the end).
    update(dt, players, env, time) {
      if (this.ghost) return;                                      // a machine that only draws the men: see ghostUpdate (foes-net.js)
      const D = this.D, w = this.w; this.time = time;
      const all = players ? (Array.isArray(players) ? players : [players]) : [], P = this.players, pd = this._pd; P.length = 0;
      for (const q of all) if (q && !q.dead) P.push(q);
      const NP = P.length;
      // How well lit each player is, and how much the plants around them hide them.
      const lit = clamp(env.sunH * 4 + 0.35, 0.12, 1) * (env.dim || 1); this._lit = lit;
      for (let k = 0; k < NP; k++) this.ctxOf(P[k], env);
      // Reinforcements called in earlier arrive on their timers.
      for (let i = this.reinf.length - 1; i >= 0; i--) {
        const q = this.reinf[i]; if (time < q.t) continue; this.reinf.splice(i, 1); this.emit({ t: 'reinf' });
        // A site with a car sends its party by road; the rest come on foot.
        const byCar = this.vehicles ? this.vehicles.dispatch(q.x, q.z, q.site, D.reinf) : 0;
        const c = this.list.filter(e => e.alive && !e.elev && !e.riding && e.kind === 0 && !e.fac && e.state !== 'combat' && e.state !== 'search' && e.state !== 'brawl' && e.site !== q.site && !e.lead && !e.ward)
          .map(e => [Math.hypot(e.x - q.x, e.z - q.z), e]).filter(a => a[0] < 500).sort((a, b) => a[0] - b[0]).slice(0, Math.max(0, D.reinf - byCar));
        for (const a of c) { const e = a[1]; e.state = 'search'; e.searchT = 0; e.wait = 0; e.aw = Math.max(e.aw, 0.7); e.lk = { x: q.x + gauss() * 20, z: q.z + gauss() * 20 }; }
      }
      // CO-OP OFF (the hunt after the target falls; the body on your shoulder): both followed the one player. To bring
      // them back, see the same place in the original game (enemies.js, update) and give each a player of its own.
      // A man who comes across a body raises the alarm. Long grass hides one until he is almost on top of it; water hides it for good.
      if ((this.bodyT -= dt) <= 0) {
        this.bodyT = 0.4;
        for (const b of this.list) {
          if (b.alive || b.found || b.sunk || b.riding || b === this.carried || !(b.deadT >= 1)) continue;
          for (const e of this.list) {
            if (!e.alive || e.riding || e.kind || !(CALM[e.state] || e.state === 'suspect' || e.state === 'search')) continue;
            const bx = b.x - e.x, bz = b.z - e.z, bdist = Math.hypot(bx, bz);
            // A hidden body is only found by walking onto it; one from a silent kill is seldom noticed further than a few steps.
            if (bdist > (b.hid ? 1.8 : b.silentK ? 4 : 7 + 19 * lit) || Math.abs(angDiff(Math.atan2(bx, -bz), e.yaw)) > 1.1 || !w.los(e.x, e.y + 1.6, e.z, b.x, b.y + 0.4, b.z)) continue;
            // A body found puts that one place on edge for a while; it does not alarm the region.
            b.found = true; this.bodiesFound++; e.aw = Math.max(e.aw, 0.9); e.lk = { x: b.x, z: b.z }; if (!e.elev) { e.state = 'search'; e.searchT = 0; e.wait = 0; }
            this.raiseLocal(e, b.x, b.z); this.say(e, 'body'); this.emit({ t: 'shout', x: e.x, y: e.y + 1.6, z: e.z }, e); this.emit({ t: 'body' }); break;
          }
        }
      }
      if ((this.brawlT -= dt) <= 0) { this.brawlT = 0.5; this.scanBrawl(lit); }
      let best = 0; this.plans = 3;                              // routes and cover searches allowed this frame
      for (const e of this.list) {
        if (!e.alive) {
          if (e.deadT < 1) {
            e.deadT = Math.min(1, e.deadT + dt * (e.deadRate || 1 / 0.75)); if (e.deadT >= 1 && !e.settled && e !== this.carried) this.settle(e);
            // thrown back by a blast or a heavy round, he slides a little as he goes down
            if (e.stagT > 0 && !e.riding) { e.stagT -= dt; const k = dt / 0.3, nx = e.x + e.stagX * k, nz = e.z + e.stagZ * k; if (this.nav.free(nx, nz)) { e.x = nx; e.z = nz; } }
          }
          // a body over an edge (a roof, a wall walk, a bank) goes down to the ground below, not hanging in the air
          if (!e.riding && !e.hide && e !== this.carried && !e.sunk && !e.floatB && !this.ghost) { const g = this.floor(e.x, e.z, e.y + 0.3); if (e.y > g + 0.05) { e.fallV = (e.fallV || 0) + 18 * dt; e.y = Math.max(g, e.y - e.fallV * dt); if (e.y <= g) { if (e.fallV > 6) this.ev.push({ t: 'thump', x: e.x, y: e.y, z: e.z }); e.fallV = 0; } } else e.fallV = 0; }
          if (e.settled && !e._ns && this.netNote) { e._ns = 1; this.netNote('s', e); }          // (where he came to rest, for the machines that only draw him)
          if (e.deadT >= 1 && e.floatB && e !== this.carried) { e.driftA += (Math.random() - 0.5) * dt * 0.3; const nx = e.x + Math.cos(e.driftA) * dt * 0.25, nz = e.z + Math.sin(e.driftA) * dt * 0.25, wl = w.waterAt(nx, nz); if (wl - this.floor(nx, nz, wl) > 0.45) { e.x = nx; e.z = nz; } else e.driftA += 2; e.y = w.waterAt(e.x, e.z) - 0.22 + Math.sin(this.time * 1.3 + e.seed) * 0.03; }
          continue;
        }
        const held = e.state === 'held';
        // The nearest live player (for how often he thinks, and whether anyone is near enough to hear him), and the
        // one he is concerned with. If that one is down or gone, he looks again at once.
        let nd = 1e9, np = null; for (let k = 0; k < NP; k++) { const q = P[k], dq = Math.hypot(q.x - e.x, q.z - e.z); pd[k] = dq; if (dq < nd) { nd = dq; np = q; } }
        e.nd = nd; const lod = NP ? nd : 0;                         // (nobody at all in the game: everyone carries on as if close by)
        let p = e.tgt ? this.live(e.tgt) : null;
        if (e.tgt && !p) { e.vis = 0; if (e.state === 'combat' || e.state === 'flee' || e.state === 'down') e.think = 0; }
        e.tgt = p;
        // Police and watchmen keep order in their own place and keep out of the militia's business. They pay you no
        // attention until you shoot one of their people (or one of them); then they fight you in and around the place.
        if (e.cop) { const angry = e.place && e.place.angry > 0; if (!angry) { e.aw = 0; e.vis = 0; if (e.state !== 'post' && e.state !== 'return') { e.state = 'return'; e.tac = ''; e.prone = false; } } else if (CALM[e.state] || e.state === 'return') { e.aw = Math.max(e.aw, 0.92); if (np) e.lk = { x: np.x, z: np.z }; } }
        if (e.markT > 0) e.markT -= dt;
        if (e.hitT > 0) e.hitT -= dt; if (e.aimT > 0) e.aimT -= dt; if (e.supT > 0) e.supT -= dt; if (e.conf > 0) e.conf -= dt;
        if (e.windT > (e._nw || 0) + 1e-6 && this.netNote) this.netNote('g', e);
        if (e.reloadT > 0) e.reloadT -= dt; if (e.clutchT > 0) e.clutchT -= dt; if (e.legT > 0) e.legT -= dt; if (e.pushT > 0) e.pushT -= dt; if (e.windT > 0) e.windT -= dt; if (e.mountT > 0) e.mountT -= dt; e._nw = e.windT || 0;
        if (e.wounded && e.state !== 'down') e.state = 'down';
        if (e.idle) { e.idle.t += dt; if (e.idle.t >= e.idle.dur || e.state !== 'post' || e.aw > 0.35 || (e.idle.mate && (!e.idle.mate.alive || e.idle.mate.state !== 'post'))) { e.idle = null; e.idleT = 15 + Math.random() * 35; if (this.netNote) this.netNote('i', e); } }
        // in your hands from behind: he cannot turn round or call out before the knife
        if (e.grabT > 0) { e.grabT -= dt; e.speed = 0; e.walkK = 0; continue; }
        // aboard, waiting for the rest to climb in (if that vehicle is wrecked meanwhile, he is out on foot again)
        if (e.boardDone) { const V = e.boardV; if (V && V.hp > 0 && !V.burnt) { e.speed = 0; continue; } e.boardDone = false; e.hide = false; e.boardV = null; e.state = 'search'; e.searchT = 0; e.lk = e.lk || { x: e.x, z: e.z }; }
        if (e.state !== 'routine') e.sleep = false;
        if (e.stagT > 0 && !e.riding) { e.stagT -= dt; const k = dt / 0.3; const nx = e.x + e.stagX * k, nz = e.z + e.stagZ * k; if (this.nav.free(nx, nz)) { e.x = nx; e.z = nz; } }
        if (lod > 700 && (e.state === 'post' || e.state === 'return' || e.state === 'suspect' || e.state === 'travel' || e.state === 'routine') && !e.lead && !e.ward && e.kind === 0) continue;   // far away and idle: nothing to do
        if (!held && (e.think -= dt) <= 0) {
          // Men far from anyone look about less often: nobody can tell, and it keeps a crowded region running smoothly.
          e.think = (0.17 + Math.random() * 0.09) * (lod > 450 ? 4 : lod > 220 ? 2 : 1);
          // He looks at every live player near enough to matter and minds the one he sees best; he stays with the one
          // he already has unless another is plainly easier to see.
          let bv = 0, bp = null, cv = 0;
          for (let k = 0; k < NP; k++) { if (pd[k] > 460) continue; const q = P[k], v = this.see(e, q, q._mc.light) * (e.seeK || 1) * (e.edgeK || 1); if (q === p) cv = v; if (v > bv) { bv = v; bp = q; } }
          if (p && cv > 0 && bv < cv * 1.6 + 0.05) { bp = p; bv = cv; }
          if (bp && bp !== p) { if (p && e.state === 'combat') { e.tac = ''; e.cT = 0; e.aimHold = 0; } p = e.tgt = bp; }
          e.vis = bv; if (bv > 0) e.tgtT = time;
          // A shut door in the way: they open it (locked or not: they have the keys).
          if (!e.elev && (e.speed > 0.3 || e.stuck > 0.05 || e.blk > 0.05) && e.state !== 'down') this.doorway(e);
          if (e.state === 'down') { /* on the ground: see down() */ }
          else if (e.state === 'combat' || e.state === 'flee') { if (e.vis > 0) { e.lk = e.state === 'combat' ? { x: p.x, z: p.z } : e.lk; e.seenT = 0; if (e.state === 'combat') { const sa = this.seenAt || (this.seenAt = { x: 0, z: 0, t: 0, id: -1 }); sa.x = p.x; sa.z = p.z; sa.t = time; sa.id = p.id; } } }
          else if (e.aw >= 1 && e.state !== 'runner') { if (p && !(this.holdFire && this.holdFire(e, p))) this.engage(e, p); else e.aw = 0.95; }
          else if (e.aw > 0.4 && e.state !== 'suspect' && e.state !== 'search' && e.state !== 'runner' && e.state !== 'defend' && e.state !== 'brawl' && !(e.ward && e.state === 'return') && !(e.state === 'ride' && !(e.vis > 0))) { e.state = 'suspect'; e.susT = 0; e.lk = p && time - (e.tgtT === undefined ? -99 : e.tgtT) < 3 ? { x: p.x, z: p.z } : e.lk || { x: e.x, z: e.z }; e.stay = false; this.say(e, 'who'); }
        }
        if (!held && e.state !== 'combat' && e.state !== 'flee') {
          // Once a region has been alarmed it stays sharper; tired night sentries and leaderless men are slower.
          const sharp = (1 + 0.15 * (this.alarm ? this.alarm.watch : 0)) * (this.tired && CALM[e.state] ? 0.6 : 1) * (e.conf > 0 ? 0.6 : 1);
          let gain = e.vis > 0 ? e.vis * 0.68 * D.aw * sharp : -0.1;        // slower to be sure than before, at every difficulty
          const hear = this.weather ? 1 - this.weather.mask : 1;          // rain and wind cover the sound of feet
          // Anyone's feet can be heard. Running is heard; walking upright only right beside them; crouched or crawling,
          // hardly at all; splashing through water carries. Asleep, only someone right beside the bed wakes them.
          let hg = 0, hp = null, wake = false;
          for (let k = 0; k < NP; k++) {
            if (pd[k] > 60 || (this.cover && this.cover(e, P[k]))) continue; const q = P[k], qv = q._mc.pv, dq = pd[k] / ((this.perk && this.perk(q, 'soft') ? 0.85 : 1) * (this.perk && this.perk(q, 'heavy') ? 1.3 : 1));
            if (dq < 4 && qv > 1.5) wake = true;
            const g = dq < 14 * hear && qv > 5.5 ? 0.9 : dq < 4 * hear && qv > 2 && !q.stance ? 0.4 : q.depth > 0.2 && qv > 1.2 && dq < (9 + qv * 3) * hear ? 0.45 : 0;
            if (g > hg) { hg = g; hp = q; }
          }
          if (e.sleep) gain = wake ? 2 : -0.1;
          gain += hg;
          if (hp && !(e.vis > 0)) { p = e.tgt = hp; e.tgtT = time; }      // his mind goes to whoever he hears, unless he has someone in sight
          e.aw = clamp(e.aw + gain * dt, 0, 1.2);
          if (e.vis > 0 && p && e.state === 'suspect') e.lk = { x: p.x, z: p.z };
          if (p && e.aw < 0.05 && !(e.vis > 0) && !hg) p = e.tgt = null;      // long gone from his mind
        }
        if (e.aw > best) best = e.aw;
        // Wounded: he lies where he fell, crawls a little and keeps shooting, and bleeds out in the end.
        if (e.wounded) { e.bleed -= dt; if (e.bleed <= 0) { this.hit(e, 9999, false, { x: e.x + 1, z: e.z }, undefined, true); continue; } }
        // The man he was fighting is down or gone and there is nobody else in sight: he goes looking where he last saw him.
        if (e.state === 'combat' && !p) this.lostHim(e);
        const dx = p ? p.x - e.x : 0, dz = p ? p.z - e.z : 0, d = p ? Math.hypot(dx, dz) : 1e9;
        const wasSpeed = e.speed; e.speed = 0;
        if (e.surr && !e.wounded && e.state !== 'yield') e.state = 'yield';          // given up on his feet (f-phys.js)
        switch (e.state) {
          case 'post':
            // Some guards walk a short beat round their post instead of standing on one spot.
            // Walkers go round the same loop of three or four points again and again, stopping at each for the same
            // few seconds to look about: watch one for a minute and you can time him. The rest stand at their post.
            if (e.walker && !e.loop) {
              e.loop = [e.home]; let a0 = (e.seed % 628) / 100;
              for (let k = 0; k < 8 && e.loop.length < 4; k++) { const a = a0 + k * 1.7, r = 6 + (k * 3.7 % 8), x = e.home.x + Math.sin(a) * r, z = e.home.z + Math.cos(a) * r, q = e.loop[e.loop.length - 1]; if (this.nav.free(x, z) && Math.abs(w.heightAt(x, z) - e.y) < 2.5 && this.nav.clear(q.x, q.z, x, z)) e.loop.push({ x, z }); }
              if (e.loop.length < 2) { e.walker = false; e.loop = null; } else { e.li = 0; e.bw = 0; }
            }
            const hp = e.walker ? e.loop[e.li] : e.home;
            if (!e.elev && Math.hypot(hp.x - e.x, hp.z - e.z) > 1.2 && !this.go(e, hp.x, hp.z, e.walker ? 1.25 : 1.5, dt)) e.bw = 3 + (e.li % 2) * 2.5;
            else if (e.walker && (e.bw -= dt) <= 0) e.li = (e.li + 1) % e.loop.length;
            else {
              // Standing his post with nothing happening: now and then a smoke, a stretch, a look at his watch, a word with
              // the man next to him.
              if (!e.idle && !e.sniper && !e.kind && !e.cop && e.aw < 0.3 && (e.idleT = (e.idleT === undefined ? 6 + Math.random() * 30 : e.idleT) - dt) <= 0) {
                const mate = this.list.find(o => o !== e && o.alive && o.state === 'post' && !o.idle && !o.kind && !o.sniper && Math.abs(o.x - e.x) < 7 && Math.abs(o.z - e.z) < 7 && Math.abs(o.y - e.y) < 1.5);
                const q = Math.random(), k = mate && q < 0.35 ? 'chat' : q < 0.6 ? 'smoke' : q < 0.8 ? 'watch' : 'stretch', dur = k === 'chat' ? 9 + Math.random() * 6 : k === 'smoke' ? 14 + Math.random() * 10 : k === 'watch' ? 2.6 : 3.4;
                e.idle = { k, t: 0, dur, mate: k === 'chat' ? mate : null }; if (k === 'chat') mate.idle = { k, t: 0, dur, mate: e }; if (this.netNote) { this.netNote('i', e); if (k === 'chat') this.netNote('i', mate); }
              }
              if (e.idle && e.idle.mate) this.turn(e, Math.atan2(e.idle.mate.x - e.x, -(e.idle.mate.z - e.z)), 2, dt);
              else { if ((e.lookT -= dt) <= 0) { e.lookT = 3 + Math.random() * 6; e.look = e.sniper ? e.yaw0 + (Math.random() - 0.5) * 1.9 : e.elev ? e.look + (Math.random() - 0.5) * 2.4 : this.lookAbout(e); } this.turn(e, e.look, e.sniper ? 0.35 : 0.9, dt); }
            }
            // A target who moves between hideouts sets off down the road now and then.
            if (e.kind === 1 && e.mode === 0 && e.route && (e.wait -= dt) <= 0) { e.state = 'travel'; e.rd = e.ri < e.route.length / 2 ? 1 : -1; }
            break;
          case 'travel':
            if (this.follow(e, 1.5, dt, true)) { e.state = 'post'; e.home = { x: e.x, z: e.z }; e.wait = 150 + Math.random() * 150; }
            break;
          case 'patrol': this.follow(e, e.kind ? 1.1 : 1.35, dt, false); break;
          case 'follow': {
            const L = e.lead;
            if (!L || !L.alive) { e.state = e.base = 'post'; e.home = { x: e.x, z: e.z }; break; }
            const c = Math.cos(L.yaw), s = Math.sin(L.yaw), gx = L.x + e.off[0] * c + e.off[1] * s * -1, gz = L.z + e.off[0] * s + e.off[1] * c;
            const gd = Math.hypot(gx - e.x, gz - e.z);
            if (gd > 6) this.go(e, gx, gz, 4.2, dt);
            else if (gd > 1.2) { const sp = Math.max(1.3, L.speed + 0.3); if (this.open(e, gx, gz, 1.5)) this.step(e, gx, gz, sp, dt); else if (L.speed > 0.2) this.go(e, L.x, L.z, sp, dt); }      // his place beside the leader is in a wall: he drops in behind instead
            else this.turn(e, L.yaw, 2, dt);
            break;
          }
          case 'suspect':
            e.susT += dt;
            // The one who goes to check walks all the way over; the rest only look that way.
            const far = Math.hypot(e.lk.x - e.x, e.lk.z - e.z);
            if (!e.elev && !e.ward && !e.stay && e.susT > 2.5 && e.susT < 30 && far > 2.5) this.go(e, e.lk.x, e.lk.z, 1.7, dt);
            if (e.speed < 0.1) this.turn(e, Math.atan2(e.lk.x - e.x, -(e.lk.z - e.z)), 3, dt);
            if (e.fixLamp && far < 4 && (e.fixT = (e.fixT || 0) + dt) > 6) { this.fixLamps(e.fixLamp.x, e.fixLamp.z); e.fixLamp = null; e.fixT = 0; }
            if (e.susT > 35 || (e.susT > 7 && e.aw < 0.15 && (e.stay || e.elev || e.ward || far < 4) && !e.fixLamp)) { e.state = 'return'; e.stay = false; this.say(e, 'nothing'); }
            break;
          case 'search':
            e.searchT += dt;
            if (e.wait > 0) { e.wait -= dt; this.turn(e, e.look, 1.6, dt); if ((e.lookT -= dt) <= 0) { e.lookT = 1.5 + Math.random() * 2; e.look = this.lookAbout(e); } if (e.wait <= 0) e.lk = { x: e.lk.x + gauss() * 22, z: e.lk.z + gauss() * 22 }; }
            // (0.13, f-ai.js: e.sp = a hiding place to check: walked to carefully, right up to it, a few seconds' look, then the next)
            else if (e.elev || this.go(e, e.lk.x, e.lk.z, e.sp ? (e.sp.follow ? 2.2 : 1.9) : 4.2, dt) || Math.hypot(e.lk.x - e.x, e.lk.z - e.z) < (e.sp ? 1.1 : 5) || (e.goT = (e.goT || 0) + dt) > 25) { e.wait = e.sp ? 2.5 + Math.random() * 2.5 : 4 + Math.random() * 5; e.goT = 0; e.look = this.lookAbout(e); if (e.sp) e.sp.done = true; }
            // They do not wander off across the region after you: a search that leads far from home is given up.
            if (e.home && !e.lead && !this.targetDead && !this.hunt && Math.hypot(e.lk.x - e.home.x, e.lk.z - e.home.z) > 300) e.state = 'return';
            if (e.ward ? e.searchT > 5 : e.searchT > 55 * (e.fadeK || 1) && !this.targetDead && !this.hunt) e.state = 'return';
            break;
          case 'return':
            e.aw = Math.min(e.aw, 0.3);
            if (e.base === 'post') { if (e.elev || this.go(e, e.home.x, e.home.z, e.ward ? 4.4 : 1.6, dt)) e.state = 'post'; } else e.state = e.base;
            break;
          case 'flee': {
            // Making for the safe room, then staying there, crouched and watching the way in.
            const S = e.safe;
            if (S && e.si < S.length) { const q = S[e.si]; if ((S.nav ? this.go(e, q[0], q[1], 4.6, dt) : this.step(e, q[0], q[1], 4.6, dt)) || Math.hypot(q[0] - e.x, q[1] - e.z) < 0.6) e.si++; }
            else if (e.vis > 0 && p) this.turn(e, Math.atan2(dx, -dz), 6, dt);
            else if (S && S.length > 1) { const q = S[S.length - 2]; this.turn(e, Math.atan2(q[0] - e.x, -(q[1] - e.z)), 2, dt); }
            // Cornered at close range, the target turns and fires a pistol.
            if (e.vis > 0 && p && d < 22 && Math.abs(p.y - e.y) < 3 && (e.fireT -= dt) <= 0) { e.yaw = Math.atan2(dx, -dz); this.shoot(e, p); e.fireT = 0.5 + Math.random() * 0.6; e.aimT = 0.7; }
            break;
          }
          case 'combat': this.fight(e, p, d, dx, dz, dt);
            break;
          case 'down': this.down(e, p, d, dt); break;
          case 'yield': if (this.yieldStep) this.yieldStep(e, p, d, dt); break;
          case 'board': this.boardStep(e, dt); break;
          case 'held': e.state = 'return'; break;          // CO-OP OFF (taking someone alive): was  e.aw = 0; e.vis = 0; this.tail(e, p, dt);
          case 'brawl': {
            // Shooting it out with the other side: kneel, face him, fire in bursts while he is in sight.
            const o = e.foe;
            if (!o || !o.alive) { this.brawlEnd(e, o); break; }
            const fx = o.x - e.x, fz = o.z - e.z, fd = Math.hypot(fx, fz), toO = Math.atan2(fx, -fz);
            this.turn(e, toO, 5, dt); e.aimT = 0.3; e.lk = { x: o.x, z: o.z };
            if ((e.losT -= dt) <= 0) { e.losT = 0.6; e.foeVis = fd < 240 && w.los(e.x, e.y + 1.5, e.z, o.x, o.y + 1.2, o.z); }
            // nobody trades shots for ever: after a while they break off, and leave each other be for a bit
            if ((e.brT = (e.brT || 0) + dt) > 45) { e.brT = 0; e.brawlNo = this.time + 60; this.brawlEnd(e, o); break; }
            if (e.foeVis) {
              e.lostT = 0; if (!e.elev && !e.riding && fd > (e.rush ? 22 : 45) && !(e.keep && fd > 90)) this.go(e, o.x, o.z, e.rush ? 3.2 : 2, dt);
              if ((e.fireT -= dt) <= 0 && Math.abs(angDiff(toO, e.yaw)) < 0.3) { if (!(e.burst > 0)) e.burst = 2 + ((Math.random() * 3) | 0); this.shootAt(e, o); e.burst--; e.fireT = e.burst > 0 ? 0.13 : 1.3 + Math.random() * 2.4; }
            } else {
              // out of sight: the attackers work closer, the defenders wait for him to show again
              if (e.fac && !e.elev && fd > 25) this.go(e, o.x, o.z, 2.6, dt);
              if ((e.lostT += dt) > 6) this.brawlEnd(e, o);
            }
            break;
          }
          case 'raid': {
            // Another armed group moving in on a militia post: steady, spread out, toward the place they mean to take.
            const g = e.goal; if (!g) { e.state = e.base = 'post'; e.home = { x: e.x, z: e.z }; break; }
            const gd = Math.hypot(g.x - e.x, g.z - e.z);
            if (gd > 3 && !(this.go(e, g.x, g.z, gd > 160 ? 2.3 : 1.5, dt) && gd < 25)) { /* on his way */ } else { e.state = e.base = 'post'; e.home = { x: e.x, z: e.z }; }
            break;
          }
          case 'runner': {
            // Running for the siren. He does not stop to fight on the way.
            const s = this.alarm && this.alarm.siren;
            if (!s || !this.alarm.usable()) { if (e.dpi !== undefined) this.defend(e); else { e.state = 'search'; e.searchT = 0; e.lk = e.lk || { x: e.x, z: e.z }; } break; }
            const sd = Math.hypot(s.bx - e.x, s.bz - e.z);
            if (sd > 1.3 && !(this.go(e, s.bx, s.bz, 5, dt) && sd < 2.5)) { if (e.gvT > this.time && e.speed === 0 && (e.runF = (e.runF || 0) + dt) > 6) { e.runF = 0; if (e.dpi !== undefined) this.defend(e); else { e.state = 'search'; e.searchT = 0; e.lk = e.lk || { x: e.x, z: e.z }; } } }
            else { this.turn(e, Math.atan2(s.x - e.x, -(s.z - e.z)), 6, dt); e.aimT = 0.3; if ((e.runT += dt) > 1.6) { this.alarm.sound(); if (e.dpi !== undefined) this.defend(e); else { e.state = 'search'; e.searchT = 0; } } }
            break;
          }
          case 'defend': {
            // At his fighting position, watching the way trouble came from; back to normal once the region is calm again.
            // (a man with no place of his own to defend, sent out to a roadblock say, just goes back to his post)
            if (!e.site || !e.site.defPts) { e.state = 'return'; e.dp = null; break; }
            const q = e.dp || (e.dp = this.defPos(e));
            if (Math.hypot(q[0] - e.x, q[1] - e.z) > 1.2 && !this.go(e, q[0], q[1], 4.4, dt)) { /* on his way */ }
            else { if ((e.lookT -= dt) <= 0) { e.lookT = 2 + Math.random() * 3; const s = e.site; e.look = e.lk && Math.random() < 0.6 ? Math.atan2(e.lk.x - e.x, -(e.lk.z - e.z)) : Math.atan2(e.x - s.x, -(e.z - s.z)) + (Math.random() - 0.5) * 1.6; } this.turn(e, e.look, 1.6, dt); }
            if (this.alarm && this.alarm.level === 0 && (e.defT = (e.defT || 0) + dt) > 40) { e.state = 'return'; e.dp = null; }
            break;
          }
          case 'routine': {
            // The day's routine: sleeping, eating round the fire, roll call, the change of guard.
            const a = e.act;
            if (!a) { e.state = 'return'; break; }
            const far = Math.hypot(a.x - e.x, a.z - e.z);
            if (!e.sleep && far > 0.8 && !(this.go(e, a.x, a.z, a.kind === 'drill' ? 2.6 : 1.4, dt) && far < 1.6)) e.sit = 0;
            else if (a.kind === 'sleep') { e.sleep = true; e.x = a.bx; e.z = a.bz; e.y = a.by; e.yaw = a.yaw; }
            else if (a.kind === 'shift') { e.act = null; e.state = 'return'; }
            else { this.turn(e, a.yaw, 2.5, dt); e.sit = a.kind === 'meal' ? 1 : 0; }
            break;
          }
        }
        if (e.speed === 0 && wasSpeed > 0) e.ph = Math.round(e.ph / Math.PI) * Math.PI;
        // How they carry themselves: in stride or not, weapon up or down, kneeling to shoot when the range allows.
        const fighting = e.state === 'combat', duck = fighting && e.duck, up = fighting && e.tac === 'cover' && e.tp === 'peek';      // up = standing to shoot over cover
        const kneel = duck || e.sniper || (e.state === 'flee' && (!e.safe || e.si >= e.safe.length) && e.vis <= 0) || (fighting && (e.kneeler || e.tac === 'hold') && !e.elev && !up && d > 22 && e.speed < 0.3 && e.react <= 0) || (e.state === 'brawl' && !e.elev && !e.gunner && e.speed < 0.3);
        if (!fighting) e.prone = false;
        const wUp = e.wounded && (e.bandT > 0 || e.surr), aimW = (fighting && !e.duck) || e.aimT > 0;
        // (pw, wp: what he is trying to do, for the machines that only draw him)
        e.pw = (kneel ? 1 : 0) | (duck ? 2 : 0) | (aimW ? 4 : 0); e.wp = p ? Math.atan2(p.y + (p.eye || 1.6) * 0.7 - e.y - 1.4, Math.max(2, d)) : 0;
        this.carriage(e, dt, e.speed, CALM[e.state], kneel, duck, aimW, e.wp, e.sleep || (e.wounded && !wUp) || e.prone, e.sit && e.state === 'routine');
      }
      if ((this.routT -= dt) <= 0) { this.routT = 1.5; this.routines(); }
      this.vis = best; this.fighting = 0; this.flankers = 0; this.searching = 0; this.movers = 0;
      for (const e of this.list) if (e.alive && e.state === 'combat') { this.fighting++; if (e.tac === 'flank') this.flankers++; if (e.tac === 'flank' || e.tac === 'push' || e.tac === 'back' || (e.tac === 'cover' && e.tp === 'move')) this.movers++; } else if (e.alive && e.state === 'search' && e.kind === 0) this.searching++;
      // What each player's HUD needs: aw = the most any living man is aware of that player (0..1.2), hot = how many are
      // fighting that player, seen = someone has eyes on them right now, alert = the most alert man within 150 m of
      // them, whoever he is after.
      for (const q of all) if (q) { q.aw = 0; q.hot = 0; q.seen = false; q.alert = 0; }
      for (const e of this.list) {
        if (!e.alive || e.hide || !(e.aw > 0)) continue;
        const T = e.tgt; if (T) { if (e.aw > T.aw) T.aw = e.aw; if (e.state === 'combat') T.hot++; if (e.vis > 0) T.seen = true; }
        for (let k = 0; k < NP; k++) { const q = P[k]; if (e.aw > q.alert && Math.abs(q.x - e.x) < 150 && Math.abs(q.z - e.z) < 150) q.alert = e.aw; }
      }
    }

    // Looking steadily at someone through binoculars, a scope, the thermal imager or the drone camera
    // marks them for a minute. cam = the viewpoint, fovDeg = how wide the view is.
    mark(cam, fovDeg, dt) {
      const check = (this.markTick -= dt) <= 0; if (check) this.markTick = 0.2;
      const lim = Math.cos(fovDeg * Math.PI / 180 * 0.32);
      for (const e of this.list) {
        if (!e.alive || e.riding) continue;
        const dx = e.x - cam.x, dy = e.y + 1.2 - cam.y, dz = e.z - cam.z, d = Math.hypot(dx, dy, dz);
        if (d > 700 || (dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2]) / d < lim) { e.gaze = Math.max(0, (e.gaze || 0) - dt); continue; }
        if (check) e.inView = this.w.los(cam.x, cam.y, cam.z, e.x, e.y + 1.4, e.z);
        if (e.inView) { e.gaze = (e.gaze || 0) + dt; if (e.gaze > 0.5) { e.markT = 60; if (e.officer && !e.knownOff) { e.knownOff = true; this.emit({ t: 'officer' }); } } }
      }
    }

    // Mark the target once the player has a clear look at them (Easy and Normal only).
    tryMark(cam, fovDeg) {
      const t = this.target; if (this.marked || !t || !t.alive) return;
      const dx = t.x - cam.x, dy = t.y + 1.2 - cam.y, dz = t.z - cam.z, d = Math.hypot(dx, dy, dz);
      if (d > 500) return;
      const c = (dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2]) / d;
      if (c < Math.cos(fovDeg * Math.PI / 360 * 0.7)) return;
      if (d * Math.tan(fovDeg * Math.PI / 360) > 110) return;           // too small on screen to make out
      if (this.w.los(cam.x, cam.y, cam.z, t.x, t.y + 1.5, t.z)) this.marked = true;
    }

    // A dead man cools: half gone in two minutes, nearly as cold as the ground after six (quicker in water).
    bodyHeat(e) { if (e.diedAt === undefined) e.diedAt = this.time; return 0.04 + 0.96 * Math.exp(-(this.time - e.diedAt) / (e.sunk ? 50 : 160)); }
    // Build this frame's geometry for everyone close enough to see: full detail up close (or through a scope),
    // a simpler body further off. near lists the vertex ranges of people close enough to cast a shadow.
    // How far into a draw on his cigarette he is: 0 hand down, 1 at his mouth.
    puff(e) { const c = (e.idle.t + (e.seed % 5)) % 5; return G.sm(0, 0.5, c) * (1 - G.sm(1.5, 2.1, c)); }
    // What his hands are doing when they are not just holding the rifle. Sets P.armR / armL (chest space), armKR / armKL.
    armPose(e, P) {
      const t = this.time;
      if (e.tied) { P.armR = [0.1, -0.12, -0.2]; P.armL = [-0.1, -0.12, -0.2]; P.armKR = P.armKL = 1; P.gun = null; return; }
      if (e.surr && e.state !== 'down') { P.armR = [0.24, 0.98, 0.1]; P.armL = [-0.24, 0.98, 0.1]; P.armKR = P.armKL = 1; P.gun = null; return; }
      if (e.state === 'down') {
        if (e.surr) { P.armR = [0.24, 0.98, 0.1]; P.armL = [-0.24, 0.98, 0.1]; P.armKR = P.armKL = 1; P.gun = null; return; }
        if (e.bandT > 0) { const w = t * 6 + e.seed; P.armR = [0.02 + Math.cos(w) * 0.06, 0.2 + Math.sin(w) * 0.05, 0.24]; P.armL = [-0.14, 0.16, 0.2]; P.armKR = P.armKL = 1; P.gun = null; }
        return;
      }
      if (e.windT > 0) { const u = 1 - e.windT / 0.75; P.armR = u < 0.62 ? [0.3, 0.86, -0.22] : [0.16, 0.66, 0.5]; P.armKR = u < 0.85 ? Math.min(1, u * 5) : (1 - u) / 0.15; }
      if (e.reloadT > 0) {
        const u = 1 - e.reloadT / (e.reloadDur || 2.4), mag = [0.06, 0.2, 0.32], pouch = [-0.1, 0.08, 0.14];
        const k = u < 0.25 ? 0 : u < 0.5 ? (u - 0.25) / 0.25 : u < 0.62 ? 1 : u < 0.85 ? 1 - (u - 0.62) / 0.23 : 0;
        P.armL = [lerp3(mag, pouch, k, 0), lerp3(mag, pouch, k, 1), lerp3(mag, pouch, k, 2)]; P.armKL = u < 0.1 ? u * 10 : u > 0.92 ? (1 - u) / 0.08 : 1;
      }
      if (e.clutchT > 0 && !(e.reloadT > 0)) { P.armL = [-0.02, clamp(e.clutchY - 0.95, -0.2, 0.55), 0.15]; P.armKL = Math.min(1, e.clutchT / 0.3); }
      if (e.pushT > 0) { P.armL = [-0.06, 0.46, 0.58]; P.armKL = Math.sin(Math.PI * (1 - e.pushT / 0.5)); }
      if (e.state === 'board' && e.climbT > 0) {
        // a hand up on the door frame or the tailgate, a knee up, and in
        const u = Math.min(1, e.climbT / 1.05); P.armR = [0.16, 0.75 - u * 0.3, 0.38]; P.armL = [-0.14, 0.7 - u * 0.25, 0.4]; P.armKR = P.armKL = Math.min(1, u * 4); P.crouch = Math.min(1, (P.crouch || 0) + Math.sin(u * Math.PI) * 0.7); P.carry = 2; P.alert = 0;
        return;
      }
      const I = e.idle; if (!I) return;
      const env = Math.min(1, I.t / 0.6, (I.dur - I.t) / 0.6);
      if (I.k === 'stretch') { const up = Math.sin(Math.PI * clamp(I.t / I.dur, 0, 1)); P.carry = 2; P.alert = 0; P.armR = [0.17, 1.06, -0.02]; P.armL = [-0.17, 1.06, -0.02]; P.armKR = P.armKL = up; P.headPitch = -0.25 * up; }
      else if (I.k === 'watch') { P.armL = [-0.02, 0.42, 0.3]; P.armKL = env; P.headPitch = 0.45 * env; }
      else if (I.k === 'smoke') { const pf = this.puff(e); P.armL = [-0.03 - 0.1 * (1 - pf), 0.66 - 0.36 * (1 - pf), 0.12 + 0.1 * (1 - pf)]; P.armKL = env; }
      else if (I.k === 'chat') { const g = Math.sin(t * 2.4 + e.seed) * 0.5 + 0.5; P.armL = [-0.2, 0.32 + 0.12 * g, 0.28 + 0.06 * g]; P.armKL = env * (0.4 + 0.6 * Math.abs(Math.sin(t * 0.7 + e.seed))); P.headYaw = 0; }
    }
    // Is there a wall where the end of his weapon would be? 1 = yes: he holds it up against his chest instead (see figure.js).
    // Worked out from how he carries it: where the grip is, which way it points, and how long it is.
    tuckOf(e, cr) {
      const g = e.gun; if (!g || !e.alive || e.riding || e.lieK > 0.3 || (e.sit && e.state === 'routine')) return 0;
      if (g.len === undefined) { const m = new G.MeshBuf(256); (g.hi || g.lo).emit(m, 0, 0, 0, [1, 0, 0], [0, 1, 0], [0, 0, 1]); let z = 0; for (let i = 0; i < m.n; i++) z = Math.max(z, m.f[i * 4 + 2]); g.len = z; }
      const A = e.aim > 0.3, a = e.carry === 0 ? 1 : Math.max(e.alertK, e.runK * 0.6), h = e.ht / 1.8, L = g.len, mix = (p, q, k) => p + (q - p) * k; let x, y, z;
      if (A) { const q = e.aimP || 0, l = g.pistol ? L : L + 0.3; x = 0.14; y = 1.42 + Math.sin(q) * l; z = (g.pistol ? 0.5 : 0.04) + Math.cos(q) * l; }
      else if (g.pistol) return 0;
      else {
        const sl = e.carry === 2, ln = v => v / Math.hypot(mix(sl ? -0.55 : 0, -0.5, a), mix(sl ? 0.82 : -0.16, -0.42, a), mix(sl ? 0.05 : 1, 0.75, a)) * L;
        x = mix(sl ? 0.03 : 0.25, 0.12, a) + ln(mix(sl ? -0.55 : 0, -0.5, a)); y = 0.93 + mix(sl ? 0.3 : 0, 0.3, a) + ln(mix(sl ? 0.82 : -0.16, -0.42, a)); z = mix(sl ? -0.185 : 0.08, 0.2, a) + ln(mix(sl ? 0.05 : 1, 0.75, a));
      }
      // from the middle of his chest to the muzzle, and a hand's breadth beyond
      const fx = Math.sin(e.yaw), fz = -Math.cos(e.yaw), y0 = (1.25 - 0.42 * cr) * h, dx = -fz * x + fx * z, dz = fx * x + fz * z, dy = (y - 0.42 * cr) * h - y0, l = Math.hypot(dx, dy, dz);
      return this.w.reach(e.x, e.y + y0, e.z, dx / l, dy / l, dz / l, l + 0.08) < l + 0.07 ? 1 : 0;
    }
    write(cam, range) {
      const mb0 = this.mb, mbF = this.mbFar, P = this.pose, Fg = G.Figure, hiR = 42 * 1.08 / (cam.fov || 1.08), pxK = this.pxK || 250; mb0.n = 0; mbF.n = 0; this.near.length = 0;
      for (const e of this.list) {
        const dx = e.x - cam.x, dz = e.z - cam.z, d = Math.hypot(dx, dz);
        if ((e.riding && !e.sea) || e.hide || d > range || (d > 25 && dx * cam.fwd[0] + dz * cam.fwd[2] < -0.2 * d)) continue;   // crews are drawn with their vehicle
        // past 60 m a man goes in his own buffer, drawn without the dither pattern (see f-main), so he doesn't shimmer
        const mb = d > 60 ? mbF : mb0, i0 = mb.n;
        const up = e.wounded && (e.bandT > 0 || e.surr);                // sitting up on the ground to bandage, or hands up
        // (lieK and sitK are eased in carriage(), every frame for every man: the bullet test needs them whether he is drawn or not)
        P.ph = e.ph; P.walk = e.walkK; P.run = e.runK; P.crouch = Math.min(1, e.kn * 0.78 + e.dk * 0.22 + e.sitK * 0.7 + (up || (e.tied && !e.wounded) ? 1 : 0) + (e.legT > 0 ? Math.min(1, e.legT / 0.4) * 0.8 : 0) + (e.mountT > 0 ? e.mountT / 0.8 * 0.75 : 0)); P.aim = e.aim; P.aimPitch = e.aimP; P.alert = e.alertK; P.carry = e.carry; P.lie = e.alive ? e.lieK : 0;
        if (d < 130) { if (!(e.tuckT > this.time) || e.tuckT > this.time + 1) { e.tuckT = this.time + 0.1; e.tuckW = this.tuckOf(e, P.crouch); } e.tuck = (e.tuck || 0) + (e.tuckW - (e.tuck || 0)) * 0.22; P.tuck = e.tuck > 0.01 ? e.tuck : 0; } else P.tuck = 0;
        P.armR = P.armL = null; P.armKR = P.armKL = 0; P.headPitch = 0; P.tool = null; P.onHead = null;
        P.crumple = e.dieHow === 'crumple' ? 0.95 : e.dieHow === 'thrown' ? 0.1 : e.dieHow === 'slump' ? 0.8 : 0.45;
        P.headYaw = e.alive && e.state === 'post' ? angDiff(e.look, e.yaw) : 0; P.flinch = e.hitT > 0 ? Math.sin(Math.PI * (1 - e.hitT / 0.35)) : 0;
        P.dead = e.alive ? 0 : e.deadT === undefined ? 1 : e.deadT; P.fall = e.fall || 1; P.tilt = e.tilt || 0; P.t = this.time; P.seed = e.seed;
        P.gun = (e.kind === 1 && e.state !== 'flee') || !e.alive || (e.lieK > 0.5 && !e.wounded && !e.prone) ? null : e.gun;
        if (e.alive && d < 90) this.armPose(e, P);
        Fg.write(mb, e.kit, e.x, e.y, e.z, e.yaw, P, d > hiR);
        // and never thinner than 2 pixels across (a man is about 0.5 m wide), so he can't drop between them
        const wk = Math.min(4, 4 * d / pxK);
        if (mb === mbF && wk > 1 && e.alive && !(e.lieK > 0.5)) { const f = mb.f; for (let i = i0; i < mb.n; i++) { f[i * 4] = e.x + (f[i * 4] - e.x) * wk; f[i * 4 + 2] = e.z + (f[i * 4 + 2] - e.z) * wk; } }
        if (this.therm) G.warm(mb, i0, e.alive ? 1 : this.bodyHeat(e));
        // the weapon he dropped, lying on its side beside him
        // (or the one you put down when you took his: q.pg)
        if (!e.alive && e.drop && !e.drop.gone && e.gun && d < 120) {
          const q = e.drop, c = Math.cos(q.yaw), s = Math.sin(q.yaw), g0 = q.pg ? G.tpGun(q.pg.def.model) : e.gun, g = d > hiR ? g0.lo : g0.hi || g0.lo, X = q.pg && d <= hiR ? q.pg.def.model.tpx : null, r = [0, 1, 0], u = [c, 0, s], f = [s, 0, -c];
          if (g && g.emit) g.emit(mb, q.x, q.y, q.z, r, u, f); if (X) for (const p of X) p.emit(mb, q.x, q.y, q.z, r, u, f);
        }
        if (mb === mb0 && d < 70 && !e.elev) this.near.push(i0, mb.n);
      }
      return mb0;
    }
  };
  // what the other militia files (enemies-senses, -hurt, -fight) share with this one
  G._mil = { clamp, sm, DIFFS, DARK, SKIN, SIGHT, GUN_FOR, CALM, SNIPE_AIM, SNIPE_DMG, SAY, gauss, angDiff, lerp3 };
})(window.G);
