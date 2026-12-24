'use strict';
// Greyline - the militia: noticing things: where their posts are, what they can see, raising the alarm and answering a noise.
// Part of G.Militia (enemies.js holds the rest), kept in its own file so a slip here cannot stop the whole game loading.
(function (G) {
  const { clamp, sm, DIFFS, DARK, SKIN, SIGHT, GUN_FOR, CALM, SNIPE_AIM, SNIPE_DMG, SAY, gauss, angDiff, lerp3 } = G._mil;
  G.addMethods(G.Militia, class {
    // A point given in a site's own frame, in the world.
    loc(s, lx, lz) { const c = Math.cos(s.rot || 0), sn = Math.sin(s.rot || 0); return [s.x + lx * c - lz * sn, s.z + lx * sn + lz * c]; }
    defPos(e) { const P = e.site.defPts, q = P[e.dpi % P.length]; return this.loc(e.site, q[0], q[1]); }
    defend(e) { if (!e.site || !e.site.defPts) { e.state = 'search'; e.searchT = 0; e.wait = 0; e.lk = e.lk || { x: e.x, z: e.z }; return; } e.state = 'defend'; e.dp = this.defPos(e); e.path = null; e.wait = 0; e.act = null; e.defT = 0; }
    // Near the compound, close enough that its men would know.
    nearBase(x, z) { const s = this.alarm && this.alarm.site; return !!s && Math.hypot(s.x - x, s.z - z) < 450; }
    // The siren has gone: every man in the region turns out. The compound's own men take their fighting positions.
    raiseAll(x, z) {
      const lead = this.list.some(o => o.officer && o.alive);
      for (const o of this.list) {
        if (!o.alive || o.state === 'combat' || o.state === 'held' || o.fac) continue;
        if (o.riding && o.riding.ai && o.riding.ai.mode !== 'patrol') continue;
        if (o.kind === 1) { this.flee(o, { x, z }); continue; }
        if (o.ward) { o.aw = Math.max(o.aw, 0.8); continue; }
        if (o.dpi !== undefined) { o.aw = Math.max(o.aw, 0.8); this.defend(o); continue; }
        const err = lead ? 20 : 40; o.aw = Math.max(o.aw, 0.75); o.lk = { x: x + gauss() * err, z: z + gauss() * err };
        if (!o.elev) { o.state = 'search'; o.searchT = 0; o.wait = 0; } else { o.state = 'suspect'; o.susT = 0; }
      }
      this.lastReinf = -999; this.reinf.push({ t: this.time + 6, x, z, site: this.alarm && this.alarm.site });
    }
    // The road or footpath that starts at a site, as a list of points leading away from it.
    roadFor(s) {
      let best = null, bd = (s.r || 15) + 30, rev = false;
      for (const rd of this.w.roads) { const a = rd.pts[0], b = rd.pts[rd.pts.length - 1], da = Math.hypot(a[0] - s.x, a[1] - s.z), db = Math.hypot(b[0] - s.x, b[1] - s.z); if (da < bd) { bd = da; best = rd; rev = false; } if (db < bd) { bd = db; best = rd; rev = true; } }
      if (!best) return null;
      const pts = best.pts.filter((p, i) => i % 5 === 0); if (rev) pts.reverse();
      return pts.length > 4 ? pts : null;
    }

    // How clearly a soldier can see the player right now: 0 = not at all, around 1 = plainly.
    see(e, p, light) {
      const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz), alert = e.state === 'combat' || e.state === 'search';
      // C = what hides this player just now (the plants round them: see ctxOf in enemies.js).
      const C = p._mc || this.ctxOf(p, null);
      // (Forgotten 0.17) in one of their own vehicles, and nothing has given it away: they take you for one of theirs
      if (this.cover && this.cover(e, p)) return 0;
      // Hard limit on how far anyone can pick you out: 100 m in daylight, about a third of that in the dark,
      // and double once they are alarmed and actively looking.
      // At night, away from any light, they can barely see at all; a guard's own flashlight shows whatever it is pointed at.
      let lt = light; if (e.torch && d < 28 && Math.abs(angDiff(Math.atan2(dx, -dz), e.yaw)) < 0.3) lt = Math.max(lt, 0.65);
      let maxR = SIGHT * (0.15 + 0.85 * Math.pow(clamp((lt - 0.12) / 0.88, 0, 1), 0.8)) * (alert ? 1.45 : 1) * (e.sniper ? 2.6 : 1);      // a sniper looks through a scope (0.14: alarmed, 1.45 times as far, was twice)
      // Nobody sees through fog, a downpour, a sandstorm or a blizzard any better than you do.
      // Heavy rain cuts how far they can make you out to a quarter.
      if (this.weather) maxR = Math.min(maxR * Math.max(0.2, 1 - 0.75 * this.weather.rain - 0.5 * this.weather.snow - 0.5 * this.weather.sand), this.weather.vis * 0.7);
      if (d > maxR || e.sleep || e.inside) return 0;
      if (this.ord && this.ord.blocked(e.x, e.z, p.x, p.z)) return 0;      // nobody sees through a smoke screen
      const off = Math.abs(angDiff(Math.atan2(dx, -dz), e.yaw));
      let fov = e.sniper ? (off < 0.55 ? 1 : off < 1.2 ? 0.3 : 0) : off < 0.95 ? 1 : off < 1.75 ? 0.35 : 0; if (d < 5) fov = Math.max(fov, 0.6);
      if (!fov) return 0;
      // The same simple rules as the VISIBLE meter: light, stance, movement and cover each count for a set amount.
      const sp = C.pv, stance = (p.stance === 2 ? 0.35 : p.stance === 1 ? 0.65 : 1) * (p.stance && this.perk && this.perk(p, 'low') ? 0.9 : 1), move = sp > 5 ? 1.25 : sp > 1.5 ? 1 : 0.8;
      // Lying still in long grass or a bush: invisible to anyone more than a few metres away.
      if (p.stance === 2 && sp < 0.6 && d > 5 && (C.grassCover > 0.35 || C.inBush)) return 0;
      // Tuned so that standing still in the open at half the limit takes about four seconds to be sure of.
      // Up close it is much quicker: nobody misses a man ten metres in front of them for long.
      // A man busy eating, smoking, playing cards or dozing is looking at that, not at the dark.
      // From far off they take longer to be sure it is a man at all, and longer still if they are not already looking.
      const score = (e.state === 'routine' ? 0.55 : 1) * fov * stance * move * (1 - C.cover) * clamp(1.6 - d / maxR * 1.5, 0.1, 1.5) * 0.31 * (1 + 3 * sm(30, 5, d) * (0.35 + 0.65 * light)) * (1 - (alert ? 0.45 : 0.7) * sm(15, maxR, d));
      if (score < 0.01) return 0;
      const ty = p.y + (p.eye || 1.6) * 0.75;
      // (his own eyes: lower when he is ducked behind cover, down on a knee or lying flat, so low cover hides both ways)
      const ey = e.y + (e.prone ? 0.45 : e.duck > 0.5 ? 1.05 : (e.kn || 0) > 0.5 ? 1.2 : 1.6);
      if (d > 3 && this.bushBlocks(e.x, ey, e.z, p.x, ty, p.z)) return 0;
      // a fence in the way makes you harder to make out; so (0.14) do trees, trunks and bushes anywhere along the line
      return score * this.w.losK(e.x, ey, e.z, p.x, ty, p.z) * this.leafK(e.x, ey, e.z, p.x, ty, p.z);
    }
    // How much of a man the woods between two points leave showing (0.14): 1 = clear, less for every metre of wood the
    // line crosses (thirty metres of forest hides nearly all), for each tree trunk right on it and each bush it passes
    // through; a big rock across it hides you altogether.
    leafK(ax, ay, az, bx, by, bz) {
      const w = this.w, dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 6) return 1;
      const ux = dx / L, uz = dz / L, w3 = this._lw || (this._lw = [0, 0, 0]); let dens = 0;
      for (let s = 4; s < L - 2; s += 4) {
        w.weightsAt(ax + ux * s, az + uz * s, w3); let t = 0;
        for (let i = 0; i < w.nb; i++) { const id = w.biomes[i].id; t += w3[i] * (id === 'forest' || id === 'jungle' ? 1 : id === 'swamp' ? 0.6 : 0.04); }
        dens += t * 4;
      }
      let k = Math.exp(-dens / 24);
      const C = this.chunks; if (!C || !C.colliders || k < 0.05) return k;
      const seen = this._lseen || (this._lseen = []), step = G.CHM * 0.5; seen.length = 0;
      for (let s = 0; s <= L + step; s += step) {
        const cx = ax + ux * Math.min(s, L), cz = az + uz * Math.min(s, L);
        for (const kind of [0, 1]) {
          const A = kind ? C.bushes(cx, cz) : C.colliders(cx, cz); if (!A || seen.indexOf(A) >= 0) continue; seen.push(A);
          for (let i = 0; i < A.length; i += 4) {
            const px = A[i] - ax, pz = A[i + 1] - az, along = px * ux + pz * uz; if (along < 1.5 || along > L - (kind ? 7 : 1)) continue;
            const side = Math.abs(px * uz - pz * ux), hy = ay + (by - ay) * (along / L);
            if (kind) { if (side < A[i + 2] * 0.85 && hy < A[i + 3]) k *= 0.35; }
            else if (A[i + 3] > 1e8 && side < A[i + 2] + 0.25) k *= 0.6;
          }
        }
        if (k < 0.05) return k;
      }
      return C.rockRay(ax, ay, az, bx, by, bz) <= 1 ? 0 : k;
    }
    // A thick bush between the watcher and the last few metres before the target hides them.
    bushBlocks(ax, ay, az, bx, by, bz) {
      const C = this.chunks; if (!C || !C.bushes) return false;
      const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, seen = this._bseen || (this._bseen = []);
      seen.length = 0;
      for (const q of [[0, 0], [-3, -3], [3, -3], [-3, 3], [3, 3]]) {
        const B = C.bushes(bx + q[0], bz + q[1]); if (!B || seen.indexOf(B) >= 0) continue; seen.push(B);
        for (let i = 0; i < B.length; i += 4) {
          const px = B[i] - ax, pz = B[i + 1] - az, along = px * ux + pz * uz; if (along < L - 7 || along > L - 0.3) continue;
          const side = Math.abs(px * uz - pz * ux); if (side > B[i + 2] * 0.85) continue;
          if (ay + (by - ay) * (along / L) < B[i + 3]) return true;
        }
      }
      return false;
    }

    // A guard says something out loud: shown as a line by him if you are near enough to hear it.
    say(e, kind) {
      const L = SAY[kind]; if (!L || e.kind || !e.alive) return;
      if (e.nd > 75 || (e.sayT || 0) > this.time) return;          // (nd: how far the nearest live player is)
      e.sayT = this.time + 6; this.emit({ t: 'say', x: e.x, y: e.y + 1.9, z: e.z, text: L[(Math.random() * L.length) | 0], fac: !!e.fac }, e);
    }
    engage(e, p) {
      if (e.kind === 1) { this.flee(e, p); return; }
      // Only a live player can be fought. Set off by anything else (a blast, a round from someone already down) he
      // goes looking where it came from.
      const q = this.live(p);
      if (!q) {
        e.aw = Math.max(e.aw, 0.9); e.lk = p ? { x: p.x, z: p.z } : e.lk || { x: e.x, z: e.z }; e.sleep = false;
        if (e.state !== 'search' && e.state !== 'down') { e.state = e.elev ? 'suspect' : 'search'; e.searchT = 0; e.susT = 0; e.wait = 0; e.stay = false; }
        return;
      }
      p = q; e.tgt = q; e.tgtT = this.time; e.fadeK = this.perk && this.perk(q, 'fade') ? 0.8 : 1;
      e.state = 'combat'; e.react = this.D.react * (0.7 + Math.random() * 0.6) * (e.conf > 0 ? 1.8 : 1); e.lk = { x: p.x, z: p.z }; e.seenT = 0; e.aw = 1.2; e.cT = 0; e.tac = ''; e.path = null; e.sleep = false;
      this.say(e, 'contact');
      if (e.dpi !== undefined) e.dp = this.defPos(e);
      if (!e.fac && this.alarm && (e.site === this.alarm.site || this.nearBase(e.x, e.z))) this.alarm.alert(p.x, p.z);
      if (!e.alerted) { e.alerted = true; if (!e.cop) this.spotted++; this.raise(e, p.x, p.z); this.emit({ t: 'shout', x: e.x, y: e.y + 1.6, z: e.z }, e); }
    }
    // The target does not stand and fight, and does not run for the hills: they go to ground in the safe room at their
    // hideout, and their escort takes post at the way in.
    flee(e, p) {
      if (e.state === 'flee' || e.state === 'held') return;
      e.state = 'flee'; e.aw = 1.2; e.si = 0; e.path = null; let k = 0;
      // ward = a bodyguard holding the way in: he runs to his post and stays there, and fights from it; he does not go off searching.
      for (const o of this.list) if (o.lead === e) { const g = e.guard && e.guard[k++ % e.guard.length]; o.lead = null; o.base = 'post'; o.walker = false; o.ward = true; o.home = g ? { x: g[0], z: g[1] } : { x: o.x, z: o.z }; if (o.state !== 'combat') o.state = 'return'; }
    }
    // One soldier shouts or radios: everyone at the same site comes looking, and other sites may send a party.
    raise(e, x, z) {
      // Word spreads as far as a shout carries: the man's own site and anyone close by. An officer nearby sends them more surely.
      const lead = this.list.some(o => o.officer && o.alive && Math.hypot(o.x - x, o.z - z) < 400), err = lead ? 4 : 10;
      if (!e.fac && this.alarm && (e.site === this.alarm.site || this.nearBase(x, z))) this.alarm.alert(x, z);
      for (const o of this.list) {
        if (!o.alive || o === e || o.state === 'combat' || o.state === 'runner' || o.state === 'brawl' || (o.fac | 0) !== (e.fac | 0)) continue;
        if (o.site !== e.site && Math.hypot(o.x - e.x, o.z - e.z) > 120) continue;
        if (o.riding && o.riding.ai && (o.riding.ai.mode === 'goto' || o.riding.ai.mode === 'supply' || o.riding.ai.mode === 'block')) continue;
        if (o.kind === 1) { this.flee(o, { x, z }); continue; }
        if (o.ward) { o.aw = Math.max(o.aw, 0.75); continue; }
        if (o.dpi !== undefined) { o.aw = Math.max(o.aw, 0.75); o.lk = { x, z }; this.defend(o); continue; }
        o.aw = Math.max(o.aw, 0.75); o.lk = { x: x + gauss() * err, z: z + gauss() * err };
        // Trouble a long way from their own place: they radio it in and stay at their posts, watching, rather than walk out after it.
        if (o.home && Math.hypot(o.home.x - x, o.home.z - z) > 220) { o.state = 'suspect'; o.susT = 0; o.stay = true; continue; }
        if (!o.elev) { o.state = 'search'; o.searchT = 0; o.wait = 0; } else { o.state = 'suspect'; o.susT = 0; }
      }
      // Search parties from other sites only come once the siren has told them.
      if (!e.fac && this.time - this.lastReinf > 45 && (!this.alarm || this.alarm.sounded)) { this.lastReinf = this.time; this.reinf.push({ t: this.time + 8 + Math.random() * 6, x, z, site: e.site }); }
    }
    // Only the men at the same place as e (within 60 m) come and look; nobody runs for the siren, no parties from elsewhere.
    raiseLocal(e, x, z) {
      for (const o of this.list) {
        if (!o.alive || o === e || o.kind || o.riding || (o.fac | 0) !== (e.fac | 0) || o.state === 'combat' || o.state === 'brawl' || o.state === 'runner') continue;
        if (Math.hypot(o.x - e.x, o.z - e.z) > 60) continue;
        o.aw = Math.max(o.aw, 0.6); o.lk = { x: x + gauss() * 6, z: z + gauss() * 6 };
        if (o.elev || o.ward) { o.state = 'suspect'; o.susT = 0; } else { o.state = 'search'; o.searchT = 25; o.wait = 0; }
      }
    }
    // A sound loud enough to bring people looking (a gunshot).
    // A guard has come to see to the broken lamps near (x, z): any within 6 m are lit again.
    fixLamps(x, z) { const w = this.w; for (const pr of w.props) if (pr.gone && pr.kind === 'lamp' && Math.hypot(pr.x - x, pr.z - z) < 6) G.fixProp(w, pr); }
    // A small noise (a door, a bottle, a footstep) makes those in earshot turn and look, and only the nearest one walks
    // over to check before giving up. Gunfire and blasts (R 60 m and up) bring everyone looking.
    noise(x, z, R, quiet) {
      if (this.ghost) { if (this.onGhostNoise) this.onGhostNoise(x, z, R, quiet || null); return; }          // only the host's men hear anything
      if (this.alarm && R >= 60 && this.nearBase(x, z)) this.alarm.alert(x, z);
      const small = R < 60; let pick = null, pd = 1e9;
      for (const e of this.list) {
        if (!e.alive || e.state === 'combat' || e.state === 'runner' || e.state === 'brawl') continue;
        const d = Math.hypot(e.x - x, e.z - z); if (d > R * (e.sleep ? 0.5 : 1)) continue;
        // already on their way to a call, or driving with the engine roaring
        if (e.riding && e.riding.ai && (e.riding.ai.mode === 'goto' || e.riding.ai.mode === 'block' || (e.riding.ai.mode === 'supply' && (d > 25 || R < 60)))) continue;
        if (e.fac && e.state === 'raid') continue;          // another group on its way in: they push on regardless
        if (e.state === 'down') continue;                    // wounded on the ground: he has his own troubles
        if (e.cop && !(e.place && e.place.angry > 0)) continue;          // the police keep out of it
        if (e.kind === 1) { if (!small) this.flee(e, { x, z }); continue; }
        if (e.ward) { e.aw = Math.max(e.aw, small ? 0.5 : 0.8); continue; }
        if (small) {
          if (!(CALM[e.state] || e.state === 'suspect') || e.riding || e.sleep) continue;
          e.aw = Math.max(e.aw, 0.5); e.lk = { x, z }; if (e.state !== 'suspect') { e.state = 'suspect'; e.susT = 0; } e.stay = true;
          if (!e.elev && d < pd) { pd = d; pick = e; }
          continue;
        }
        if (e.dpi !== undefined) { e.aw = Math.max(e.aw, 0.8); e.lk = { x, z }; this.defend(e); continue; }
        e.aw = Math.max(e.aw, 0.8); const err = 6 + d * 0.12;
        e.lk = { x: x + gauss() * err, z: z + gauss() * err };
        if (e.elev || d > R * 0.6) { if (e.state !== 'search') { e.state = 'suspect'; e.susT = 0; e.stay = false; } } else { e.state = 'search'; e.searchT = 20; e.wait = 0; }
      }
      if (pick) { pick.stay = false; this.say(pick, quiet === 'lamp' ? 'lamp' : 'look'); pick.fixLamp = quiet === 'lamp' ? { x, z } : null; }
    }
  });
})(window.G);
