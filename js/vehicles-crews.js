'use strict';
// Greyline - vehicles: where they are parked and who crews them: patrols, traffic, supply runs, boarding and getting out, road blocks, convoys and search parties.
// Part of G.Vehicles (vehicles.js holds the models and the rest), kept in its own file so a slip here cannot stop the whole game loading.
(function (G) {
  const { clamp, angDiff, OPEN } = G._veh;
  G.addMethods(G.Vehicles, class {
    add(id, x, z, yaw, o) {
      const d = G.VEHICLE_BY_ID[id], w = this.w;
      const V = Object.assign({ def: d, x, z, y: 0, yaw, v: 0, steer: 0, pitch: 0, roll: 0, hp: d.hp, driver: null, crew: [], ai: null, smokeT: 0, hitT: 0, r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1],
        wear: (this.list.length * 7 + 1) % 3, spin: 0, slip: 0, vy: 0, air: 0, sy: 0, svy: 0, lean: 0, dive: 0, down: 0, downSide: 1, over: 0, tip: 0, thr: 0, braking: false, onRoad: false, dustT: 0, exT: 0, skT: 0 }, o || {});
      V.y = d.boat ? w.waterAt(x, z) - 0.15 : w.floorAt(x, z, w.heightAt(x, z) + 0.4);
      this.list.push(V); return V;
    }
    spawn() {
      const w = this.w, r = this.r;
      const local = (s, lx, lz) => { const c = Math.cos(s.rot || 0), sn = Math.sin(s.rot || 0); return [s.x + lx * c - lz * sn, s.z + lx * sn + lz * c]; };
      const MIL = { compound: 1, camp: 1, checkpoint: 1, roadblock: 1, airfield: 1, factory: 1, harbour: 1, dam: 1, depot: 1 };
      // Parked where there is room for it: never through a wall, a tent, a house or another vehicle.
      const park = (id, s, lx, lz, yaw) => { const p = local(s, lx, lz); if (w.waterAt(p[0], p[1]) > w.heightAt(p[0], p[1]) + 0.2) return null; const q = this.spot(G.VEHICLE_BY_ID[id], p[0], p[1], (s.rot || 0) + yaw, s.type === 'compound' ? s.y : undefined); if (!q) return null; const V = this.add(id, q[0], q[1], q[2]); V.site = s; V.mil = !!MIL[s.type] && !V.def.civ; if (s.type === 'compound') V.y = w.floorAt(q[0], q[1], s.y + 0.6); return V; };
      let docks = 0;
      for (const s of w.sites) {
        if (s.type === 'compound') { park('scout', s, 9, 11, 1.57); park('buggy', s, -8, 9, -1.2); park('truck', s, (s.W2 || 22) + 6, -(s.D2 || 17) + 4, 0); park('pickup', s, -(s.W2 || 22) - 6, (s.D2 || 17) - 4, 3.1); }
        else if (s.type === 'camp') { if (r() < 0.65) park(r() < 0.5 ? 'quad' : 'bike', s, 7.5, 5, r() * 6); if (r() < 0.5) park('pickup', s, -8, 7, r() * 6); }
        else if (s.type === 'checkpoint') { if (r() < 0.7) park(r() < 0.6 ? 'scout' : 'buggy', s, -8.5, 6, 0.2); }
        else if (s.type === 'roadblock') park('scout', s, -7.5, -5, 0.25);
        else if (s.type === 'town') { for (const q of [[6.5, -30, 0.1], [-6.5, 40, Math.PI], [6, 24, 0.05], [-6.5, -44, 3.1], [6.4, 52, 0], [-6.4, -16, 3.14], [6.5, -56, 0.05], [-6.6, 12, 3.1]]) if (r() < 0.8) park(r() < 0.82 ? 'car' : r() < 0.5 ? 'bike' : 'ebike', s, q[0], q[1], q[2]); park('truck', s, 9, Math.min(62, s.r - 18) + 4, 0); }
        else if (s.type === 'airfield') { park('truck', s, 52, -60, 0.3); park('scout', s, 52, 60, 0); park('pickup', s, 46, 0, 1.57); }
        else if (s.type === 'factory') { if (s.big) { park('truck', s, 10, 40, 1.4); park('buggy', s, 22, 14, 0.8); park('pickup', s, 14, -40, 0.2); park('truck', s, -54, -30, 0); } else { park('truck', s, -12, 40, 1.4); park('buggy', s, 30, 30, 0.8); park('pickup', s, 14, -40, 0.2); } }
        else if (s.type === 'harbour') { park('truck', s, 0, -36, 1.57); park('car', s, 22, -36, 0.1); park('pickup', s, -26, -36, 0); (s.boats || []).forEach((q, i) => { const p = local(s, q[0], q[1]); if (w.waterAt(p[0], p[1]) - w.heightAt(p[0], p[1]) > 0.6) { const V = this.add(i === 0 ? 'speedboat' : i === 1 ? 'jetski' : r() < 0.5 ? 'rib' : 'skiff', p[0], p[1], (s.rot || 0) + Math.PI); V.site = s; } }); }
        else if (s.type === 'dam') park('scout', s, s.len / 2 + 8, 4, 1.57);
        else if (s.type === 'village') { if (r() < 0.8) park(r() < 0.5 ? 'buggy' : 'bike', s, 5, -6, r() * 6); if (r() < 0.9) park('car', s, -6, 7, r() * 6); if (r() < 0.5) park('car', s, 9, 9, r() * 6); }
        else if (s.type === 'cabin') { if (r() < 0.6) park(r() < 0.6 ? 'quad' : 'car', s, -5, 5, r() * 6); }
        else if (s.type === 'farm') { park(r() < 0.5 ? 'quad' : 'bike', s, 4.5, 7.5, r() * 6); if (r() < 0.6) park('car', s, -7, -6, r() * 6); }
        else if (s.type === 'depot') { park(r() < 0.5 ? 'scout' : 'buggy', s, 0.5, 2, 0.3); park('truck', s, -7, 8, 1.4); }
        else if (s.type === 'dock') {
          // Boats float beside the jetty.
          const id = docks % 3 === 2 ? 'jetski' : docks % 2 ? 'skiff' : 'rib', p = local(s, 5.2, 11); docks++;      // clear of the T at the end of the jetty
          if (w.waterAt(p[0], p[1]) - w.heightAt(p[0], p[1]) > 0.5) { const V = this.add(id, p[0], p[1], (s.rot || 0) + Math.PI); V.site = s; }   // bow pointing out to open water
        }
      }
      // The odd vehicle left by the roadside, already the worse for wear.
      const roads = w.roads.filter(rd => rd.pts.length > 40);
      for (let k = 0; k < 9 && roads.length; k++) {
        const rd = roads[(r() * roads.length) | 0], i = 10 + ((r() * (rd.pts.length - 20)) | 0), a = rd.pts[i], b = rd.pts[i + 1];
        const yaw = Math.atan2(b[0] - a[0], -(b[1] - a[1])), x = a[0] + Math.cos(yaw) * 5.5, z = a[1] + Math.sin(yaw) * 5.5;
        const id = ['quad', 'bike', 'buggy', 'car', 'car', 'ebike'][(r() * 6) | 0], q = w.waterAt(x, z) > w.heightAt(x, z) || w.slopeAt(x, z) > 0.35 ? null : this.spot(G.VEHICLE_BY_ID[id], x, z, yaw + (r() - 0.5));
        if (!q) continue;
        const V = this.add(id, q[0], q[1], q[2]); V.hp = V.def.hp * (0.45 + r() * 0.3);
      }
      // Road patrols: the militia pairs that would walk the main roads drive a scout car instead.
      for (const e of this.mil.list) {
        if (!(e.alive && e.kind === 0 && e.base === 'patrol' && e.route)) continue;
        const mate = this.mil.list.find(o => o.lead === e), p = e.route[e.ri];
        // On Normal and Hard, and in the bigger later compounds, the first road patrol (two in the biggest) is an armoured car.
        const nArm = (this.w.tier || 1) >= 3 ? 2 : (this.mil.D.mortar > 0 || (this.w.tier || 1) >= 2) ? 1 : 0, arm = (this.armN || 0) < nArm;
        if (arm) this.armN = (this.armN || 0) + 1;
        // Some of the rest are gun pickups: a driver in the cab and a gunner standing at the machine gun in the back.
        const tech = !arm && mate && r() < 0.45;
        const V = this.add(arm ? 'armour' : tech ? 'pickup' : 'scout', p[0], p[1], Math.atan2(e.route[Math.min(e.route.length - 1, e.ri + 1)][0] - p[0], -(e.route[Math.min(e.route.length - 1, e.ri + 1)][1] - p[1])));
        V.ai = { mode: 'patrol', route: e.route, ri: e.ri, rd: 1, speed: 8.5, stuck: 0, turn: false };
        this.board(V, [e].concat(mate ? [mate] : []));
        if (tech) { e.elev = true; e.inside = true; V.tur = V.yaw; mate.elev = true; mate.gunner = true; mate.gun = G.Figure.GUNS.mg; mate.gunName = 'mg'; mate.ht = 1.8; }
        if (arm) {
          // the driver is shut inside; his mate stands in the hatch behind the machine gun
          e.elev = true; e.inside = true; V.tur = V.yaw; V.ammo = 9999;
          if (mate) { mate.elev = true; mate.gunner = true; mate.gun = G.Figure.GUNS.mg; mate.gunName = 'mg'; mate.ht = 1.8; }
        }
      }
      // Not enough men were left over for road patrols on foot: man the armoured car from the camps instead.
      { const nArm = (this.w.tier || 1) >= 3 ? 2 : (this.mil.D.mortar > 0 || (this.w.tier || 1) >= 2) ? 1 : 0, mains = this.w.roads.filter(rd => rd.kind === 0 && rd.pts.length > 60);
        for (let k = 0; (this.armN || 0) < nArm && k < mains.length; k++) {
          const route = mains[k].pts.filter((q, i) => i % 6 === 0); if (route.length < 6) continue;
          const men = this.mil.list.filter(e => e.alive && e.kind === 0 && !e.elev && !e.riding && !e.rb && !e.lead && !e.officer && e.state === 'post' && e.site && (e.site.type === 'camp' || e.site.type === 'checkpoint')).slice(0, 2);
          if (men.length < 2) break;
          const i0 = 2 + ((r() * Math.max(1, route.length - 4)) | 0), p0 = route[i0], p1 = route[Math.min(route.length - 1, i0 + 1)];
          const V = this.add('armour', p0[0], p0[1], Math.atan2(p1[0] - p0[0], -(p1[1] - p0[1])));
          V.ai = { mode: 'patrol', route, ri: i0, rd: 1, speed: 7.5, stuck: 0, turn: false };
          this.board(V, men); this.armN = (this.armN || 0) + 1;
          const [e, mate] = men; e.elev = true; e.inside = true; V.tur = V.yaw; e.dpi = undefined; mate.dpi = undefined;
          mate.elev = true; mate.gunner = true; mate.gun = G.Figure.GUNS.mg; mate.gunName = 'mg';
        }
      }
      // A tracked APC circles each of the biggest militia places: the compound, the airfield and the factory.
      for (const s of w.sites) {
        if (!(s.type === 'compound' || s.type === 'airfield' || s.type === 'factory')) continue;
        const pts = []; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + (s.rot || 0), R = s.r + 16, x = s.x + Math.cos(a) * R, z = s.z + Math.sin(a) * R; if (w.isLand(x, z, 0.3) && !this.blocked(x, z, 2.2)) pts.push([x, z]); }
        if (pts.length < 6) continue;
        const men = this.mil.list.filter(e => e.alive && e.kind === 0 && !e.elev && !e.riding && !e.lead && !e.officer && e.state === 'post' && e.site === s).slice(0, 2);
        if (men.length < 2) continue;
        const V = this.add('apc', pts[0][0], pts[0][1], Math.atan2(pts[1][0] - pts[0][0], -(pts[1][1] - pts[0][1]))); V.site = s;
        V.ai = { mode: 'patrol', route: pts, ri: 1, rd: 1, speed: 4.5, stuck: 0, turn: false };
        this.board(V, men);
        const [e, mate] = men; e.elev = true; e.inside = true; e.shut = true; V.tur = V.yaw; e.dpi = undefined; mate.dpi = undefined;
        mate.elev = true; mate.gunner = true; mate.shut = true; mate.gun = G.Figure.GUNS.mg; mate.gunName = 'mg';
      }
      this.supply = this.supplyRun();
      this.swampBoats();
      this.traffic();
    }
    // Ordinary people driving the main roads: they stop to be checked at checkpoints, speed away from shooting,
    // and you can pull a driver out of his car and take it.
    traffic() {
      const w = this.w, r = this.r, roads = w.roads.filter(rd => rd.kind === 0 && rd.pts.length > 50); if (!roads.length) return;
      for (let k = 0, n = 0; k < 20 && n < 6; k++) {
        const rd = roads[(r() * roads.length) | 0], route = rd.pts.filter((q, i) => i % 4 === 0); if (route.length < 10) continue;
        const i0 = 2 + ((r() * (route.length - 4)) | 0), p0 = route[i0], p1 = route[i0 + 1];
        if (w.waterAt(p0[0], p0[1]) > w.heightAt(p0[0], p0[1]) - 0.2 || this.list.some(V => Math.hypot(V.x - p0[0], V.z - p0[1]) < 30)) continue;
        const V = this.add('car', p0[0], p0[1], Math.atan2(p1[0] - p0[0], -(p1[1] - p0[1])));
        V.ai = { mode: 'traffic', route, ri: i0 + 1, rd: 1, speed: 10 + r() * 5, stuck: 0, turn: false }; V.driver = 'ai'; V.mil = false; V.civTraffic = true;
        V.crew.push({ civ: true, kit: G.Figure.civKit(r, 'plains'), alive: true, state: 'ride', x: V.x, z: V.z, y: V.y, yaw: V.yaw }); n++;
      }
    }
    // Where a militia place stands by a big lake, a wide river or the sea, they patrol the open water in a boat:
    // a loop of deep water round the place, all at one level.
    swampBoats() {
      const w = this.w, r = this.r;
      const deep = (x, z) => w.waterAt(x, z) - w.heightAt(x, z) > 1.2;
      const bases = w.sites.filter(s => s.type === 'camp' || s.type === 'checkpoint' || s.type === 'village' || s.type === 'harbour' || s.type === 'dock' || s.type === 'depot');
      let made = 0;
      for (const s of bases) {
        if (made >= 2) break;
        // a ring of open water points round the site, in order of angle
        const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; for (const d of [70, 100, 130, 160]) { const x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (deep(x, z)) { pts.push([x, z]); break; } } }
        { const L0 = pts.length ? w.waterAt(pts[0][0], pts[0][1]) : 0; for (let i = pts.length - 1; i >= 0; i--) if (Math.abs(w.waterAt(pts[i][0], pts[i][1]) - L0) > 0.3) pts.splice(i, 1); }      // one stretch of water, one level
        if (pts.length < 8) continue;
        const men = this.mil.list.filter(e => e.alive && e.kind === 0 && !e.elev && !e.riding && !e.rb && !e.lead && e.state === 'post' && !e.dpi && e.dpi !== 0 && !e.officer && Math.hypot(e.x - s.x, e.z - s.z) < 2500).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z)).slice(0, 2);
        if (!men.length) continue;
        const V = this.add(r() < 0.5 ? 'rib' : 'skiff', pts[0][0], pts[0][1], Math.atan2(pts[1][0] - pts[0][0], -(pts[1][1] - pts[0][1])));
        V.ai = { mode: 'patrol', route: pts, ri: 1, rd: 1, speed: 7, stuck: 0, turn: false };
        this.board(V, men); made++;
      }
    }
    // A loaded car that runs supplies out to the target's hideout and back, again and again, from a depot, checkpoint,
    // village or the compound. It keeps to the roads as far as they help, then drives straight across country to the front
    // of the hideout. Its tyre tracks lead there, and anyone who sees it can follow it.
    supplyRun() {
      const w = this.w, hide = w.target && w.target.site, r = this.r; if (!hide || w.sites.indexOf(hide) < 0) return null;
      const local = (s, lx, lz) => { const c = Math.cos(s.rot || 0), sn = Math.sin(s.rot || 0); return [s.x + lx * c - lz * sn, s.z + lx * sn + lz * c]; };
      const stop = local(hide, 2.5, hide.type === 'compound' ? 34 : 21), ORDER = { depot: 0, checkpoint: 1, village: 2, compound: 3, camp: 4 };
      const srcs = w.sites.filter(s => s !== hide && ORDER[s.type] !== undefined && Math.hypot(s.x - hide.x, s.z - hide.z) > 400 && Math.hypot(s.x - hide.x, s.z - hide.z) < 2600)
        .sort((a, b) => ORDER[a.type] - ORDER[b.type] || Math.hypot(a.x - hide.x, a.z - hide.z) - Math.hypot(b.x - hide.x, b.z - hide.z));
      const wet = (x, z) => w.waterAt(x, z) > w.heightAt(x, z) - 0.1;
      // straight across country from a to b in short steps, or null if it would mean driving into water
      const across = (a, b) => { const out = [], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / 12)); for (let i = 1; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; if (wet(x, z)) return null; out.push([x, z]); } return out; };
      for (const s of srcs) {
        const front = local(s, 0, (s.r || 12) + 8); if (wet(front[0], front[1])) continue;
        let road = this.routeToward(s, stop[0], stop[1]);
        // Leave the road before it reaches the hideout itself (roads often run right into it), and go round the place, not through it.
        const R0 = (hide.r || 14) + 14;
        if (road) { const k = road.findIndex(q => Math.hypot(q[0] - hide.x, q[1] - hide.z) < R0 + 12); if (k === 0) road = null; else if (k > 0) road = road.slice(0, k); }
        const from = road ? road[road.length - 1] : front, mid = [];
        { const dx = stop[0] - from[0], dz = stop[1] - from[1], l2 = dx * dx + dz * dz || 1, u = clamp(((hide.x - from[0]) * dx + (hide.z - from[1]) * dz) / l2, 0, 1), cx = from[0] + dx * u - hide.x, cz = from[1] + dz * u - hide.z, cd = Math.hypot(cx, cz);
          if (cd < R0) { const ox = cd > 0.5 ? cx / cd : -dz / Math.sqrt(l2), oz = cd > 0.5 ? cz / cd : dx / Math.sqrt(l2); mid.push([hide.x + ox * (R0 + 12), hide.z + oz * (R0 + 12)]); } }
        let tail = [], at = from, ok = true; for (const q of mid.concat([stop])) { const seg = across(at, q); if (!seg) { ok = false; break; } tail = tail.concat(seg); at = q; }
        if (!ok) continue;
        // Start out on the road clear of the site itself (roads can begin in the middle of one), not on top of what is parked there.
        let route = (road || [front]).concat(tail); const k0 = route.findIndex(q => Math.hypot(q[0] - s.x, q[1] - s.z) > (s.r || 12) + 6); if (k0 > 0) route = route.slice(k0);
        if (route.length < 3) continue;
        let men = this.mil.list.filter(e => e.alive && e.kind === 0 && !e.elev && !e.riding && !e.rb && !e.lead && e.site === s && e.state === 'post');
        if (!men.length) men = this.mil.list.filter(e => e.alive && e.kind === 0 && !e.elev && !e.riding && !e.rb && !e.lead && e.state === 'post' && e.site !== hide).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z));
        if (!men.length) return null;
        const start = route[0], V = this.add('scout', start[0], start[1], Math.atan2(route[1][0] - start[0], -(route[1][1] - start[1])));
        V.ai = { mode: 'supply', route, ri: 1, rd: 1, speed: 7.6, stuck: 0, turn: false, wait: 40 + r() * 140 };
        this.board(V, [men[0]]);
        return { V, from: s };
      }
      return null;
    }
    blocked(x, z, r) { const p = this._push(x, z, r, this.w.heightAt(x, z), 1.5); return p.hit; }
    // A clear patch for a vehicle of kind d near (x, z) facing yaw: right there if nothing is in the way, otherwise the
    // nearest free spot within 15 m (along or across). y = the floor it stands on, if not the ground. Null if none.
    spot(d, x, z, yaw, y) {
      const w = this.w, ok = (px, pz, yw) => {
        if (px < 12 || pz < 12 || px > G.WORLD - 12 || pz > G.WORLD - 12 || w.waterAt(px, pz) > w.heightAt(px, pz) + 0.2) return false;
        const gy = y === undefined ? w.heightAt(px, pz) : y, sy = Math.sin(yw), cy = Math.cos(yw);
        for (const k of [-0.4, 0, 0.4]) { const qx = px + sy * d.len * k, qz = pz - cy * d.len * k; if (this._push(qx, qz, d.wid * 0.5 + 0.15, gy + 0.3, d.hgt).hit) return false; if (y === undefined && Math.abs(w.heightAt(qx, qz) - gy) > 1.2) return false; }
        for (const o of this.list) if (Math.abs(o.x - px) < 9 && Math.abs(o.z - pz) < 9 && Math.hypot(o.x - px, o.z - pz) < (d.len + o.def.len) * 0.45) return false;
        return true;
      };
      if (ok(x, z, yaw)) return [x, z, yaw];
      for (const rr of [2.5, 5, 8, 11, 15]) for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + rr, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr; for (const yw of [yaw, yaw + 1.571]) if (ok(px, pz, yw)) return [px, pz, yw]; }
      return null;
    }
    board(V, soldiers) { for (const e of soldiers) { e.riding = V; e.state = 'ride'; e.lead = null; e.hide = false; e.boardV = null; e.boardDone = false; e.climbT = 0; V.crew.push(e); } V.driver = 'ai'; V.mil = !V.def.civ; }
    // Men sent off in a vehicle while the game is on: those a little way off walk to it and climb in (the gunner of a
    // gun truck goes over the tailgate), and it waits until they are all aboard. Men already beside it just get in.
    walkIn(V, men) {
      const far = men.filter(e => { const d = Math.hypot(e.x - V.x, e.z - V.z); return d > 3.5 && d < 160 && !e.elev; });
      if (!far.length) { this.board(V, men); return; }
      V.driver = 'ai'; V.mil = !V.def.civ; V.boardList = men.slice(); V.boarders = men.length;
      men.forEach((e, i) => { e.state = 'board'; e.boardV = V; e.boardI = i; e.boardT = 0; e.climbT = 0; e.boardDone = false; e.lead = null; });
    }
    // One of them has climbed in. Once the last is aboard, they take their seats and it sets off.
    boarded(V, e) {
      e.boardDone = true; e.hide = true; e.speed = 0;
      if (V.boardList && V.boardList.every(o => o.boardDone || !o.alive)) { const L = V.boardList.filter(o => o.alive); V.boardList = null; V.boarders = 0; this.board(V, L); if (V.def.gun && !V.def.armour && L[1]) { L[0].elev = true; L[0].inside = true; L[1].elev = true; L[1].gunner = true; L[1].gun = G.Figure.GUNS.mg; L[1].gunName = 'mg'; L[1].ht = 1.8; } }
    }
    // A crewman killed aboard: his body goes over the side, where it can be seen, found and searched.
    dropDead(V, e) {
      const c = Math.cos(V.yaw), s = Math.sin(V.yaw), side = V.def.wid / 2 + 0.7;
      e.riding = null; e.elev = false; e.gunner = false; e.shut = false; e.inside = false; e.x = V.x - c * side; e.z = V.z - s * side; e.y = this.w.floorAt(e.x, e.z, V.y + 0.5);
      if (e.deadT === undefined || e.deadT >= 1) e.deadT = 0.5;
    }
    // The crew gets out and goes looking (or fighting). lk = where they think the trouble is.
    dismount(V, lk) {
      const c = Math.cos(V.yaw), s = Math.sin(V.yaw);
      // a civilian driver gets out and runs; the car is left where it stopped
      if (V.civTraffic) { for (const e of V.crew) if (this.life) this.life.bail(V, e.kit, lk); V.crew.length = 0; V.driver = null; V.ai = null; return; }
      V.crew.forEach((e, i) => {
        const side = (i % 2 ? 1 : -1) * (V.def.wid / 2 + 0.8), back = -0.3 - (i >> 1) * 1.2;
        // out on foot: no longer up at a gun, shut in or behind armour, so he can move, see and be hit like anyone
        e.riding = null; e.elev = false; e.inside = false; e.gunner = false; e.shut = false; e.ht = 1.8;
        e.x = V.x + c * side + s * back; e.z = V.z + s * side - c * back; e.y = this.w.floorAt(e.x, e.z, V.y + 0.5);
        if (this.mil && this.mil.unstick) this.mil.unstick(e, V.y + 0.5);
        e.home = { x: e.x, z: e.z }; e.base = 'post'; e.yaw = V.yaw; e.mountT = 0.8;             // stepping down out of the cab
        if (e.state === 'ride') { if (lk) { e.state = 'search'; e.searchT = 0; e.wait = 0; e.lk = { x: lk.x, z: lk.z }; e.aw = Math.max(e.aw, 0.7); } else e.state = 'post'; }
      });
      V.crew.length = 0; V.driver = null; V.ai = null;
    }
    // Send a search party by car from a site toward a position. They drive as far as their road takes them, then go on foot.
    // The stretch of road from a site that brings a car closest to (x, z), or null if no road helps.
    routeToward(s, x, z) {
      let best = null, gain = 120;
      for (const rd of this.w.roads) {
        const P = rd.pts; let i0 = -1, d0 = (s.r || 12) + 35, i1 = 0, d1 = 1e9;
        for (let i = 0; i < P.length; i++) { const a = Math.hypot(P[i][0] - s.x, P[i][1] - s.z), b = Math.hypot(P[i][0] - x, P[i][1] - z); if (a < d0) { d0 = a; i0 = i; } if (b < d1) { d1 = b; i1 = i; } }
        if (i0 < 0 || Math.abs(i1 - i0) < 12) continue;
        const g = Math.hypot(s.x - x, s.z - z) - d1;
        if (g > gain) { gain = g; best = []; const st = i1 > i0 ? 3 : -3; for (let i = i0; st > 0 ? i <= i1 : i >= i1; i += st) best.push(P[i]); }
      }
      return best && best.length > 3 ? best : null;
    }
    // The siren has gone: cars from nearby posts drive out and close the roads at the spots picked when the map was made.
    // Each parks across the road and its crew stand guard there. Returns the grid squares now blocked, for the radio.
    blockRoads() {
      const w = this.w, out = []; let fromComp = false;
      for (const q of w.rbSpots || []) {
        if (q.used) continue;
        const cars = this.list.filter(V => !V.driver && !V.def.boat && !V.def.armour && V.hp > V.def.hp * 0.5 && V.site && V.def.model.seats && !V.yours)
          .map(V => [Math.hypot(V.x - q.x, V.z - q.z), V]).filter(a => a[0] > 60 && a[0] < 2400).sort((a, b) => a[0] - b[0]);
        for (const c of cars) {
          // Whoever is close to the car and not in a fight. The compound spares one car and two of its defenders, no more.
          const V = c[1], comp = V.site.type === 'compound'; if (comp && fromComp) continue;
          const men = this.mil.list.filter(e => e.alive && e.kind === 0 && !e.fac && !e.elev && !e.riding && !e.rb && !e.lead && !e.officer && !e.ward && (comp || e.dpi === undefined) && Math.hypot(e.x - V.x, e.z - V.z) < 120 && (e.state === 'post' || e.state === 'return' || e.state === 'routine' || e.state === 'search' || e.state === 'suspect' || e.state === 'defend')).slice(0, 2);
          if (!men.length) continue;
          if (comp) { fromComp = true; for (const e of men) e.dpi = undefined; }
          const route = this.routeToward(V.site, q.x, q.z); if (!route || Math.hypot(route[route.length - 1][0] - q.x, route[route.length - 1][1] - q.z) > 40) continue;
          V.ai = { mode: 'block', route, ri: 1, rd: 1, end: route.length - 1, speed: 13, stuck: 0, spot: q };
          this.walkIn(V, men); q.used = true; out.push(q); break;
        }
      }
      return out;
    }
    // At the spot: the car is pulled across the road and the crew get out and hold it.
    setBlock(V) {
      const q = V.ai.spot, crew = V.crew.slice(); this.dismount(V, null);
      if (q) V.yaw = q.rot + Math.PI / 2;
      crew.forEach((e, i) => { if (!e.alive) return; e.rb = true; e.site = null; e.dp = null; e.dpi = undefined; e.walker = false; e.look = e.yaw = q ? q.rot + (i % 2 ? Math.PI : 0) : e.yaw; });
      V.block = true;
    }
    // A convoy crossing the region: three vehicles nose to tail down a main road from where it enters the map, a pause
    // at the far end, and back out the way they came. Their crews are new men; they leave with the convoy.
    convoy(route, armour) {
      const ids = [armour ? 'armour' : 'scout', 'scout', 'scout'], made = [];
      for (let i = 0; i < 3; i++) {
        const k = Math.max(0, 6 - i * 3), p = route[k], n = route[k + 1];
        const V = this.add(ids[i], p[0], p[1], Math.atan2(n[0] - p[0], -(n[1] - p[1])));
        V.ai = { mode: 'convoy', route, ri: k + 1, rd: 1, speed: 8.5, stuck: 0, turn: false, lead: made[i - 1] || null };
        const men = []; for (let j = 0; j < 2; j++) men.push(this.mil.addMan(p[0] + j, p[1], { role: 'patrol', state: 'ride', base: 'post', convoy: true }));
        this.board(V, men); V.convoy = true; V.group = made;
        if (ids[i] === 'armour') { const [e, mate] = men; e.elev = true; e.inside = true; V.tur = V.yaw; mate.elev = true; mate.gunner = true; mate.gun = G.Figure.GUNS.mg; mate.gunName = 'mg'; }
        made.push(V);
      }
      this.sync(); return made;
    }
    // The head of the convoy has reached the end of the road: after a pause they all turn and go back the way they came, the tail now in front.
    turnConvoy(group) {
      const live = group.filter(V => V.ai && V.ai.mode === 'convoy'), wait = 40 + Math.random() * 20;
      live.forEach((V, i) => { const A = V.ai; A.rd = -1; A.turn = true; A.wait = wait + (live.length - 1 - i) * 0.5; A.lead = live[i + 1] || null; });
    }
    // Take a vehicle (and whoever is still riding in it) off the map.
    remove(V) {
      for (const e of V.crew) { const i = this.mil.list.indexOf(e); if (i >= 0) this.mil.list.splice(i, 1); }
      V.crew.length = 0; V.ai = null; V.driver = null; const i = this.list.indexOf(V); if (i >= 0) this.list.splice(i, 1); this.sync();
    }
    dispatch(x, z, exceptSite, want) {
      // Nearest first: a two-seat car in working order, at a site that still has men standing by and a road that helps.
      const cars = this.list.filter(V => !V.driver && !V.def.boat && V.hp > V.def.hp * 0.35 && V.site && V.site !== exceptSite && V.def.model.seats && !V.yours)
        .map(V => [Math.hypot(V.x - x, V.z - z), V]).filter(a => a[0] > 150 && a[0] < 3600).sort((a, b) => a[0] - b[0]);
      let best = null, men = null, route = null;
      for (const c of cars) {
        const V = c[1];
        men = this.mil.list.filter(e => e.alive && e.kind === 0 && !e.elev && !e.riding && e.site === V.site && (e.state === 'post' || e.state === 'return')).slice(0, Math.min(2, want));
        route = men.length ? this.routeToward(V.site, x, z) : null;
        if (route) { best = V; break; }
      }
      if (!best) return 0;
      best.ai = { mode: 'goto', route, ri: 1, rd: 1, end: route.length - 1, speed: 13, stuck: 0, lk: { x, z } };
      for (const e of men) { e.aw = Math.max(e.aw, 0.7); e.lk = { x, z }; }
      this.walkIn(best, men);
      return men.length;
    }

  });
})(window.G);
