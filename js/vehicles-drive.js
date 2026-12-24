'use strict';
// Greyline - vehicles: how they drive (steering, grip, water, knocks), where they are struck and how they break, burn and blow up.
// Part of G.Vehicles (vehicles.js holds the models and the rest), kept in its own file so a slip here cannot stop the whole game loading.
(function (G) {
  const { clamp, angDiff, OPEN } = G._veh;
  // Where the fuel tank sits, as [x, y, z, half width, half height, half length] (the rest: low down at the back).
  const TANK = { truck: [-1.0, 0.7, 0.4, 0.2, 0.2, 0.62], bike: [0, 0.82, 0.28, 0.14, 0.12, 0.22], ebike: [0, 0.65, 0.05, 0.13, 0.16, 0.27], quad: [0, 0.75, 0.15, 0.3, 0.14, 0.25], tractor: [0, 1.4, 0.55, 0.3, 0.2, 0.35], jetski: [0, 0.35, 0.2, 0.3, 0.15, 0.4] };
  // How each kind handles (0.12): g grip, s how quick it turns, r how far the body rolls, k how stiff the springs are,
  // tip how easily it rolls over (higher is harder). A quad is nimble and light, a truck heavy and slow to answer.
  const FEEL = {
    quad: { g: 1.05, s: 1.2, r: 1.5, k: 0.9, tip: 0.72 }, buggy: { g: 1.12, s: 1.25, r: 1.1, k: 0.8, tip: 0.85 }, scout: { g: 1.08, s: 1.05, r: 1, k: 1, tip: 0.8 },
    car: { g: 0.92, s: 1, r: 1.3, k: 0.75, tip: 0.78 }, pickup: { g: 0.96, s: 0.92, r: 1.35, k: 0.85, tip: 0.74 }, truck: { g: 0.8, s: 0.72, r: 1.5, k: 1.2, tip: 0.64 },
    tractor: { g: 1.1, s: 0.7, r: 1.2, k: 1.3, tip: 0.6 }, wagon: { g: 1.04, s: 0.95, r: 1.15, k: 1.05, tip: 0.8 },
    muscle: { g: 1.06, s: 1, r: 1.1, k: 0.85, tip: 0.95 }, mudder: { g: 0.98, s: 0.95, r: 1.5, k: 0.7, tip: 1.4 }, camper: { g: 0.85, s: 0.75, r: 1.45, k: 1.15, tip: 0.72 }, duck: { g: 0.9, s: 0.78, r: 1.2, k: 1.2, tip: 0.85 }, armour: { g: 0.95, s: 0.8, r: 0.6, k: 1.4, tip: 2 }, apc: { g: 1, s: 0.75, r: 0.4, k: 1.5, tip: 2 },
  };
  const DEF_FEEL = { g: 1, s: 1, r: 1, k: 1, tip: 0.8 };
  G.addMethods(G.Vehicles, class {
    // (0.25.2) The shape of a vehicle, read off its own model once: up to four boxes from tail to nose, each as tall as
    // that part is (bonnet, cab, load bed), as [middle, half length, height]. Thin things (a windscreen, an aerial) do not count.
    shapeOf(d) {
      if (d.shape) return d.shape;
      if (d.two) return d.shape = [[0, 0.92, 0.82]];
      const N = Math.max(4, Math.round(d.len / 0.1)), W = Math.max(4, Math.ceil(d.wid / 0.1)), top = new Float32Array(N * W), H = [];
      for (const m of [d.model.body, d.model.glass]) if (m && m.p) for (let i = 0; i < m.p.length; i += 9) {
        const p = m.p, e = k => Math.hypot(p[i + 3 + k * 3] - p[i], p[i + 4 + k * 3] - p[i + 1], p[i + 5 + k * 3] - p[i + 2]), n = Math.min(60, Math.ceil(Math.max(e(0), e(1)) / 0.05) + 1);
        for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) {
          const u = a / n, v = b / n, at = k => p[i + k] + (p[i + 3 + k] - p[i + k]) * u + (p[i + 6 + k] - p[i + k]) * v, q = Math.floor((at(2) / d.len + 0.5) * N), j = Math.floor((at(0) / d.wid + 0.5) * W);
          if (q >= 0 && q < N && j >= 0 && j < W) top[q * W + j] = Math.max(top[q * W + j], at(1));
        }
      }
      for (let q = 0; q < N; q++) H.push(Array.from(top.subarray(q * W, q * W + W)).sort((a, b) => b - a)[Math.floor(W * 0.3)] || 0.3);
      // neighbours of about the same height go together; whatever is shorter than 0.4 m joins the side it is nearest to in height
      let R = H.map((h, q) => [q, q + 1, h]);
      const mean = (a, b) => [a[0], b[1], (a[2] * (a[1] - a[0]) + b[2] * (b[1] - b[0])) / (b[1] - a[0])];
      while (R.length > 1) { let k = -1, bd = 1e9; for (let i = 0; i + 1 < R.length; i++) { const g = Math.abs(R[i][2] - R[i + 1][2]), thin = Math.min(R[i][1] - R[i][0], R[i + 1][1] - R[i + 1][0]) < 4; const s = thin ? g * 0.2 : g; if (s < bd) { bd = s; k = i; } } if (R.length <= 4 && bd > 0.12) break; R.splice(k, 2, mean(R[k], R[k + 1])); }
      return d.shape = R.map(q => [((q[0] + q[1]) / 2 / N - 0.5) * d.len, (q[1] - q[0]) / 2 / N * d.len, q[2]]);
    }
    // Push a circle out of walls, trees, rocks and (while driving) other vehicles. Returns the new position and whether it touched anything.
    _push(x, z, r, y, h) {
      const w = this.w, out = this._out || (this._out = { x: 0, z: 0, hit: false }); out.hit = false;
      const bl = w.solidGrid.get(((z / 16) | 0) * G.GW + ((x / 16) | 0));
      if (bl) {
        const S = w.solids;
        for (let q = 0; q < bl.length; q++) {
          const o = bl[q], y0 = S[o + 6], y1 = S[o + 7];
          if (y >= y1 - 0.45 || y + h <= y0 || (S[o + 2] < 0.075 && S[o + 3] < 0.075 && w.sflag[o >> 3] & 64)) continue;      // (a slim fence post gives way to a vehicle)
          if (this._ram && w.sflag && (w.sflag[o >> 3] & 2)) { const pr = w.propOf.get(o); if (pr && !pr.gone) { G.breakProp(w, pr); out.hit = true; } continue; }      // driven through: it gives way
          const c = S[o + 4], s = S[o + 5], ax = x - S[o], az = z - S[o + 1], lx = ax * c + az * s, lz = -ax * s + az * c, hx = S[o + 2], hz = S[o + 3];
          const qx = lx < -hx ? -hx : lx > hx ? hx : lx, qz = lz < -hz ? -hz : lz > hz ? hz : lz, ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez;
          if (d2 >= r * r) continue;
          let px, pz;
          if (d2 > 1e-9) { const dd = Math.sqrt(d2), k = (r - dd) / dd; px = ex * k; pz = ez * k; }
          else { const bx = hx - Math.abs(lx), bz = hz - Math.abs(lz); if (bx < bz) { px = (lx < 0 ? -1 : 1) * (bx + r); pz = 0; } else { px = 0; pz = (lz < 0 ? -1 : 1) * (bz + r); } }
          x += px * c - pz * s; z += px * s + pz * c; out.hit = true;
        }
      }
      const D = w.dyn, me = this._self;
      if (me) for (let o = 0; o < D.length; o += 8) {
        if (Math.abs(D[o] - x) > 6 || Math.abs(D[o + 1] - z) > 6) continue; const O = w.dynRef[o >> 3]; if (O === me || y >= D[o + 7] - 0.2 || y + h <= D[o + 6] || O === this.list[me.towBy] || this.list[O.towBy] === me) continue;
        const c = D[o + 4], s = D[o + 5], ax = x - D[o], az = z - D[o + 1], lx = ax * c + az * s, lz = -ax * s + az * c, hx = D[o + 2], hz = D[o + 3], qx = clamp(lx, -hx, hx), qz = clamp(lz, -hz, hz), ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez;
        if (d2 >= r * r) continue; let px = 0, pz = 0;
        if (d2 > 1e-9) { const k = r / Math.sqrt(d2) - 1; px = ex * k; pz = ez * k; } else if (hx - Math.abs(lx) < hz - Math.abs(lz)) px = (lx < 0 ? -1 : 1) * (hx - Math.abs(lx) + r); else pz = (lz < 0 ? -1 : 1) * (hz - Math.abs(lz) + r);
        x += px * c - pz * s; z += px * s + pz * c; out.hit = true;
      }
      if (!this._air && this.chunks) { const p = this.chunks.rockPush(x, z, r, y + (this._hop || 0.2), y + h); if (p.hit) { x = p.x; z = p.z; out.hit = true; } }
      const col = !this._air && this.chunks && this.chunks.trunksAt(x, z);          // (a helicopter flies over the trees)
      if (col) for (let i = 0; i < col.length; i += 4) {
        const cx = x - col[i], cz = z - col[i + 1], rr = col[i + 2] + r, d2 = cx * cx + cz * cz;
        if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2); x = col[i] + cx / d * rr; z = col[i + 1] + cz / d * rr; out.hit = true; }
      }
      out.x = x; out.z = z; return out;
    }

    // How many circles stand for a vehicle, nose to tail, so that no gap between them lets a post in.
    probesOf(d) { if (!d.probes) { const n = Math.max(3, Math.ceil(0.66 * d.len / (0.9 * d.wid)) + 1); d.probes = Array.from({ length: n }, (_, i) => 0.33 - 0.66 * i / (n - 1)); } return d.probes; }
    // How squarely it ran into what pushed it back by (ux, uz): 1 = head on, 0 = only brushing past.
    squarely(ux, uz, mx, mz) { const a = Math.hypot(ux, uz) * Math.hypot(mx, mz); return a > 1e-9 ? clamp(-(ux * mx + uz * mz) / a, 0, 1) : 0; }
    // (0.25.2) Whatever stands parked partly inside something solid (an older save, a tight yard) is moved just clear of it.
    clearOut() {
      for (const V of this.list) {
        const d = V.def; if (V.driver || d.boat || V.towBy >= 0) continue; const sy = Math.sin(V.yaw), cy = Math.cos(V.yaw); let x = V.x, z = V.z, hit = true;
        for (let n = 0; n < 12 && hit; n++) { hit = false; for (const k of this.probesOf(d)) { const px = x + sy * d.len * k, pz = z - cy * d.len * k, p = this._push(px, pz, d.wid * 0.5, V.y, d.hgt); if (Math.hypot(p.x - px, p.z - pz) > 0.001) { hit = true; x += p.x - px; z += p.z - pz; } } }
        if (!hit && (x !== V.x || z !== V.z) && Math.hypot(x - V.x, z - V.z) < 2.5) { V.x = x; V.z = z; }
      }
      this.sync();
    }
    // A driver sees what the nose is about to clip and steers to the free side of it: -1..1, 0 with the way clear.
    shy(V) {
      const d = V.def; if (d.boat || V.cpPass) return 0; const sy = Math.sin(V.yaw), cy = Math.cos(V.yaw); let s = 0; this._self = V; this._hop = 0.2;
      for (const L of [1.2, 3.5]) { const x = V.x + sy * (d.len * 0.33 + L), z = V.z - cy * (d.len * 0.33 + L), p = this._push(x, z, d.wid * 0.5 + 0.25, V.y + 0.25, d.hgt); if (p.hit) s += (p.x - x) * cy + (p.z - z) * sy; }
      this._self = null; this._hop = 0; return clamp(s * 1.6, -1.2, 1.2);
    }
    // One step of driving. thr and st are -1..1.
    drive(V, thr, st, brake, dt) {
      // A shot-up engine gives less and less, and coughs; flat tyres drag and pull to their side.
      const eng = V.eng === undefined ? 1 : V.eng, cough = eng < 0.35 && Math.sin(this.time * 7.3 + V.x) > 0.55 ? 0.2 : 1;
      const d = V.def, w = this.w, power = V.hp <= 0 || eng <= 0 ? 0 : (V.hp < d.hp * 0.35 ? 0.45 : 1) * (0.35 + 0.65 * eng) * cough * (V.lostW >= 0 ? 0.45 : 1), nf = V.nflat | 0;
      if (nf && Math.abs(V.v) > 3) st = clamp(st + (V.pull || 0) * 0.22 + (d.two ? Math.sin(this.time * 9 + V.z) * 0.12 : 0), -1, 1);
      V.steer += (st - V.steer) * Math.min(1, dt * 5);
      const sy = Math.sin(V.yaw), cy = Math.cos(V.yaw);
      if (d.boat) {
        // Quick and lively: it carries its speed, swings round fast and slides wide in a hard turn. A fishing boat
        // runs aground in shallows an inflatable skims over; either can always reverse off.
        const wl = w.waterAt(V.x, V.z), depth = wl - w.heightAt(V.x, V.z), afloat = depth > d.draft, vmax = d.vmax * power * (afloat ? 1 : thr < 0 ? 0.35 : 0.06);
        // (0.13.2) Water drags harder the faster you go, so it gets going briskly, works up onto the plane (a heavier
        // hull hangs at a third of its top speed for a moment, nose high), and creeps up on its top speed rather than
        // hitting a wall. Let go of the throttle and it sheds speed quickly from the plane, then drifts on a long way.
        const vm = Math.max(0.5, d.vmax * power), pk = Math.abs(V.v) / d.vmax, heavy = d.len > 4.5 ? 1 : 0.45;
        const hump = 1 - 0.42 * heavy * Math.exp(-Math.pow((pk - 0.3) / 0.13, 2)), push = d.acc * power;
        const kl = 0.06, kq = Math.max(0.0005, (push - kl * vm) / (vm * vm));
        V.v += thr * push * (thr < 0 ? 0.5 : hump) * dt;
        const drag = (afloat ? kq * V.v * Math.abs(V.v) + kl * V.v + Math.sign(V.v) * 0.03 : V.v * 3) * dt;
        V.v = Math.abs(drag) >= Math.abs(V.v) && !thr ? 0 : V.v - drag;
        V.v = clamp(V.v, -vmax * 0.35, afloat ? vm * 1.02 : vmax);
        V.yv = (V.yv || 0) + (V.steer * clamp(V.v / 4, -1, 1) * 1.35 - (V.yv || 0)) * Math.min(1, dt * 2.2); V.yaw += V.yv * dt;
        V.slip = (V.slip || 0) + (-V.yv * Math.abs(V.v) * 0.12 - (V.slip || 0)) * Math.min(1, dt * 1.5);
        const nx = V.x + (sy * V.v + cy * V.slip) * dt, nz = V.z + (-cy * V.v + sy * V.slip) * dt, wn = w.waterAt(nx, nz), nd = wn - w.heightAt(nx, nz);
        // Over a small waterfall it drops with a bump; it will not go over a big one, nor up one.
        const fall = wl - wn, blocked = fall > 6.5 || fall < -0.5;
        if (!blocked && (nd > d.draft * 0.7 || nd >= depth || thr < 0)) {
          let bx = nx, bz = nz; this._self = V; this._hop = -0.1;
          for (const k of this.probesOf(d)) { const px = bx + sy * d.len * k, pz = bz - cy * d.len * k, p = this._push(px, pz, d.wid * 0.5, Math.min(wl, wn) - 0.2, 1); if (p.hit) { bx += p.x - px; bz += p.z - pz; } }
          this._self = null; this._hop = 0; if (bx !== nx || bz !== nz) { const k = this.squarely(bx - nx, bz - nz, nx - V.x, nz - V.z); V.v *= 1 - 0.7 * k * k; V.slip *= 1 - 0.7 * k; }
          V.x = bx; V.z = bz; if (fall > 1) { this.ev.push({ t: 'land', x: V.x, y: wn, z: V.z }); V.v *= 0.8; } } else { V.v *= 0.5; V.slip *= 0.5; }
        const wl2 = w.waterAt(V.x, V.z); V.y += ((wl2 > -1000 ? wl2 : w.heightAt(V.x, V.z)) - (d.sit || 0.15) + Math.sin(this.time * 1.7 + V.x) * 0.04 - V.y) * Math.min(1, dt * (wl2 < V.y - 1 ? 2.5 : 5));
        // the bow: up as it climbs onto the plane, then settling a little lower once it is skimming
        const bow = (0.055 * clamp((pk - 0.12) / 0.38, 0, 1) + 0.085 * heavy * Math.exp(-Math.pow((pk - 0.3) / 0.14, 2)) + 0.03 * Math.exp(-Math.pow((pk - 0.3) / 0.14, 2))) * (V.v > 0 ? 1 : 0.3);
        V.pitch += (bow - V.pitch) * Math.min(1, dt * 2.2); V.roll += (-V.steer * clamp(V.v / d.vmax, -1, 1) * 0.16 - V.roll) * Math.min(1, dt * 4);
        return;
      }
      const hl = d.wb / 2, tr = d.wid * 0.42;
      // (the wheels ride over a stone no higher than a wheel's middle; anything higher stops them)
      const step = clamp(d.model.wheels[0][1], 0.3, 0.6), fl = (x, z) => Math.max(w.floorAt(x, z, V.y + 0.6), w.veg.rockFloor(x, z, V.y + step));
      const hF = fl(V.x + sy * hl, V.z - cy * hl), hR = fl(V.x - sy * hl, V.z + cy * hl), hLt = fl(V.x - cy * tr, V.z - sy * tr), hRt = fl(V.x + cy * tr, V.z + sy * tr);
      const ground = (hF + hR + hLt + hRt) / 4, grade = (hF - hR) / d.wb, depth = w.waterAt(V.x, V.z) - (hF + hR) / 2;
      const road = w.roadMask[Math.min(G.V - 1, (V.z / 4 + 0.5) | 0) * G.V + Math.min(G.V - 1, (V.x / 4 + 0.5) | 0)] > 100;
      // Grip: how hard the tyres can push sideways before they let go (m/s2). Roads hold best, grass less, sand and
      // snow least, and all of it is worse in the wet.
      const wet = this.mil.weather ? this.mil.weather.wet || 0 : 0, snowed = this.mil.weather ? this.mil.weather.snowCov || 0 : 0, air = V.air > 0, v0 = V.v;
      const fe = FEEL[d.id] || DEF_FEEL, muck = w.mudAt ? w.mudAt(V.x, V.z) : 0, mud = road ? 0 : Math.max(wet, muck);          // off the road, rain makes mud (muck: the Test Island's mud)
      let grip = (road ? 14 : this.looseAt(V.x, V.z) ? 8.5 : 11) * fe.g * (d.gk || 1) * (1 - 0.22 * wet - 0.12 * mud) * (1 - 0.3 * snowed) * (1 - 0.13 * nf);
      if (V.down) { thr = 0; st = 0; V.steer *= 1 - Math.min(1, dt * 6); }          // lying on its side
      V.thr = thr; V.braking = !!brake || thr * V.v < -0.5; V.onRoad = road;
      let vmax = d.vmax * power * (road ? (d.tracks ? 1 : 1.2) : d.off) * (1 - (road ? 0.05 : 0.2) * wet - 0.2 * snowed) * (1 - 0.6 * muck * (1.25 - d.off));      // about a fifth faster on a road      // mud and lying snow drag at the wheels
      if (nf) vmax *= Math.max(0.45, 1 - 0.2 * nf);                                       // running on the rims
      if (depth > d.wade) vmax = 0.5; else if (depth > 0.15) vmax *= 0.5;                 // too deep: it stalls
      const steep = (d.climb || 0.45) - 0.14 * mud;                                                    // a wet, muddy hill is harder to climb
      if (grade > steep && V.v > 0) vmax *= clamp(1 + (steep - grade) * 1.6 * (1 + mud), 0.05, 1);
      if (V.winch) vmax = Math.max(vmax, 2.4);                                            // (0.24) hauled along on its own winch
      if (!air) {
        if (brake) V.v -= Math.sign(V.v) * Math.min(Math.abs(V.v), 16 * dt);
        V.v += thr * d.acc * power * (thr * V.v < 0 ? 1.8 : 1) * dt;
        V.v -= 9.81 * grade / Math.sqrt(1 + grade * grade) * dt * 0.8;
        V.v -= (0.22 * V.v + Math.sign(V.v) * 0.5) * dt * (V.down ? 8 : 1);
        if (!thr && Math.abs(V.v) < 0.35 && Math.abs(grade) < 0.2) V.v = 0;
        if (V.winch && V.v < 2.4) V.v = 2.4;
        if (V.v > vmax) V.v = Math.max(vmax, V.v - 14 * dt); if (V.v < -vmax * 0.35) V.v = -vmax * 0.35;
      } else V.v -= 0.04 * V.v * dt;                                                       // wheels off the ground: nothing to push against
      // Steering asks for a turn; the tyres give as much of it as they can hold. Past that the vehicle runs wide,
      // slides and scrubs off speed. Braking hard while turning (a handbrake turn) breaks the back end loose.
      const av = Math.abs(V.v), hand = brake && Math.abs(V.steer) > 0.3 && av > 6;
      if (hand) grip *= 0.6;
      let yawRate = air ? 0 : V.steer * fe.s * Math.min(0.75 * av / d.wb, 17.5 / Math.max(av, 1)) * Math.sign(V.v) * (hand ? 1.35 : 1);
      const over = Math.abs(yawRate) * av / grip;                                          // more than 1 = asking for more than there is
      if (over > 1) { yawRate /= Math.pow(over, 0.7); V.v -= V.v * Math.min(0.9, (over - 1) * 0.55) * dt; }
      V.yaw += yawRate * dt; V.over = air ? 0 : over;
      const alat = yawRate * V.v, slipWant = air ? V.slip : -Math.sign(alat) * clamp(over - 1, 0, 2) * av * 0.14;
      V.slip += (slipWant - V.slip) * Math.min(1, dt * 4);
      // The bike leans into the turn; the rest roll a little outward. Everything dips its nose under braking.
      const lw = d.two ? clamp(Math.atan(alat / 9.81), -0.62, 0.62) : -clamp(alat * 0.006 * fe.r, -0.07 * fe.r, 0.07 * fe.r);
      V.lean += (lw - V.lean) * Math.min(1, dt * 6); V.dive += (clamp((V.v - v0) / dt * 0.004, -0.05, 0.05) - V.dive) * Math.min(1, dt * 5);
      // Cornering a bike too hard for the ground it is on puts it down.
      if (d.two && !V.down && !air) { V.tip = av > 7 && over > 1.9 ? V.tip + dt : Math.max(0, V.tip - dt * 2); if (V.tip > 0.4) this.spill(V, Math.sign(alat) || 1); }
      // Four wheels roll over only when it is really asked for: across a very steep slope at speed, or a hard turn
      // in something tall and top-heavy. (Forgiving on purpose: a flipped car can be pushed back over with F.)
      if (!d.two && !V.down && !air && fe.tip < 2 && !V.ai) {
        const side = Math.abs(V.roll + V.lean), push = side + Math.abs(alat) * 0.012 / fe.k * (d.hgt > 1.7 ? 1.4 : 1);
        V.tip = push > fe.tip && av > 4 ? V.tip + dt : Math.max(0, V.tip - dt * 2);
        if (V.tip > 0.35) this.spill(V, Math.sign(V.roll + V.lean - alat * 0.01) || 1);
      }
      // Move, then push the nose, middle and tail out of anything solid.
      // Moved in short steps, so that even flat out it cannot slip through a wall between one frame and the next.
      const mx = (sy * V.v + cy * V.slip) * dt, mz = (-cy * V.v + sy * V.slip) * dt, ns = Math.max(1, Math.ceil(Math.hypot(mx, mz) / 0.3));
      let nx = V.x, nz = V.z, hit = false;
      this._ram = Math.abs(V.v) > 5;                               // fast enough to smash through a wooden fence or a stack of crates
      // (0.17: a villager's car at a checkpoint is let through the barrier: see f-roads.js)
      const probes = V.cpPass && V.driver === 'ai' ? [] : this.probesOf(d); this._self = V; this._hop = step - 0.25; let ux = 0, uz = 0;
      for (let st = 0; st < ns; st++) {
        nx += mx / ns; nz += mz / ns;
        for (const k of probes) {
          const px = nx + sy * d.len * k, pz = nz - cy * d.len * k, p = this._push(px, pz, d.wid * 0.5, V.y + 0.25, d.hgt + 0.3);
          if (p.hit) { nx += p.x - px; nz += p.z - pz; ux += p.x - px; uz += p.z - pz; hit = true; }
        }
      }
      this._ram = false; this._self = null; this._hop = 0;
      if (hit) {
        // a scrape along a wall costs a little speed; only what is hit squarely does harm
        const sq = ux || uz ? this.squarely(ux, uz, mx, mz) : 1, sp = Math.abs(V.v) * sq;
        if (sp > 8 && V.hitT <= 0 && !(V.vil && V.driver === 'ai')) { V.hp -= sp * 2.5; V.hitT = 0.6; V.crashed = true; this.ev.push({ t: 'crash', x: V.x, y: V.y + 0.6, z: V.z }); this.bash(V, sp); if (d.two && sp > 12 && !V.down) this.spill(V, 1); }
        V.v *= 1 - (Math.abs(V.v) > 3 ? 0.65 : 0.2) * sq * sq; V.slip *= 1 - 0.7 * sq;
      }
      V.hitT -= dt;
      V.x = clamp(nx, 12, G.WORLD - 12); V.z = clamp(nz, 12, G.WORLD - 12);
      // Up and down: the wheels follow the ground unless it falls away faster than the vehicle can drop, and then it flies.
      const by = V.y + V.vy * dt - 4.9 * dt * dt, vy0 = V.vy;
      if (by > ground + 0.03 && (air || V.vy > 1.5 || by > ground + 0.6)) { V.y = by; V.vy -= 9.81 * dt; V.air += dt; V.pitch -= 0.22 * dt; V.roll += (V.rollV || 0) * dt; V.pitch += (V.pitchV || 0) * dt; V.pitchV = (V.pitchV || 0) * (1 - Math.min(1, dt * 0.8)); }
      else {
        if (V.air > 0.12) {
          const imp = -V.vy; V.svy -= Math.min(2.4, imp * 0.26);
          if (imp > 6.5) { V.hp -= (imp - 6.5) * 7; V.crashed = true; this.ev.push({ t: 'crash', x: V.x, y: V.y + 0.4, z: V.z }); this.bash(V, imp + 2); if (d.two && imp > 8.5 && !V.down) this.spill(V, 1); }
          else if (imp > 2.5) this.ev.push({ t: 'land', x: V.x, y: V.y + 0.3, z: V.z });
          if (!d.two && !d.boat && !V.down && !V.ai && (FEEL[d.id] || DEF_FEEL).tip < 2 && (Math.abs(V.roll) > 0.85 || V.pitch < -0.95)) this.spill(V, Math.sign(V.roll) || 1);
          V.landK = Math.min(1, imp / 9);                                                 // for the landing thump and the suspension
        }
        const ny = V.y + (ground - V.y) * Math.min(1, dt * 14); V.vy = clamp((ny - V.y) / dt, -30, 30); V.y = ny; V.air = 0;
        V.pitch += (Math.atan2(hF - hR, d.wb) - V.pitch) * Math.min(1, dt * 9);
        const r0 = V.roll, p0 = V.pitch;
        V.roll += (Math.atan2(hLt - hRt, tr * 2) - V.roll) * Math.min(1, dt * 9);
        V.rollV = (V.roll - r0) / Math.max(dt, 1e-3) * 0.6; V.pitchV = (V.pitch - p0) / Math.max(dt, 1e-3) * 0.5;      // the spin it would leave the ground with
        V.svy -= clamp((V.vy - vy0) * 0.1, -0.5, 0.5);                                      // bumps jolt the body on its springs
      }
      V.svy += (-V.sy * 120 * fe.k - V.svy * 11 * Math.sqrt(fe.k)) * dt; V.sy = clamp(V.sy + V.svy * dt, -0.1, 0.07);
      V.spin += V.v / d.model.wheels[0][1] * dt;
    }
    // A hard knock: dents, the glass goes, a wheel torn off in a big one, and anyone riding in the open is thrown clear.
    bash(V, sp) {
      const d = V.def; if (d.boat || d.armour || V.burnt) return;
      if (sp > 9) V.dented = true;
      if (sp > 11 && !d.two && !V.glassOff && d.model.glass) { V.glassOff = true; this.ev.push({ t: 'glass', x: V.x, y: V.y + d.hgt * 0.8, z: V.z }); }
      if (sp > 17 && !d.two && !(V.lostW >= 0) && d.model.wheels && d.model.wheels.length >= 4 && Math.random() < 0.6) {
        const W = d.model.wheels, side = Math.random() < 0.5 ? -1 : 1; let i = W.findIndex(q => q[3] && Math.sign(q[0]) === side); if (i < 0) i = 0;
        const fl = V.flats || (V.flats = []); if (!fl[i]) { fl[i] = 1; V.nflat = (V.nflat | 0) + 1; }
        V.lostW = i; V.pull = (V.pull || 0) + Math.sign(W[i][0]) * 1.4;
        for (let k = 0; k < 6; k++) this.fx.puff(V.x + (Math.random() - 0.5) * d.wid, V.y + 0.4, V.z + (Math.random() - 0.5) * d.len * 0.5, 2, 1);
        if (V.driver === 'player') this.ev.push({ t: 'vdmg', what: 'wheel' });
      }
      // riding in the open (a bike, a quad, the back of a truck): a big enough smash throws you out
      if (V.driver === 'player' && this.onThrown && !V.down && (OPEN[d.id] ? sp > 15 : sp > 27)) this.onThrown(V, sp);
      // 0.13.2: a hard knock hurts whoever is aboard (more on a bike or a quad), a lamp may go, a door is sprung, and it rusts
      else if (sp > 8 && this.onCrashHurt) this.onCrashHurt(V, sp);
      if (sp > 13 && !d.two && Math.random() < 0.5) V.lampOut = (V.lampOut | 0) | (1 << ((Math.random() * 4) | 0));
      if (sp > 15 && !d.two && Math.random() < 0.4) V.doorOut = true;
      V.rust = Math.min(1, (V.rust || 0) + 0.02 * Math.min(3, sp / 9));
    }
    // Sand and snow: loose ground that gives way under a hard turn.
    looseAt(x, z) { const w = this.w, w3 = this._w3 || (this._w3 = [0, 0, 0]); w.weightsAt(x, z, w3); let s = 0; for (let k = 0; k < w.nb; k++) if (w.chain[k] === 'desert' || w.chain[k] === 'snow') s += w3[k]; return s > 0.55; }
    // The bike goes over. If you were on it, you are thrown off.
    spill(V, side) {
      V.down = 0.001; V.downSide = side; V.tip = 0; V.crashed = true; V.rollV = 0; this.ev.push({ t: 'crash', x: V.x, y: V.y + 0.4, z: V.z });
      if (!V.def.two) V.hp -= V.def.hp * 0.08;
      if (V.driver === 'player' && this.onThrown) this.onThrown(V, Math.abs(V.v));
      V.v *= 0.6;
    }

    basis(V) {
      const pt = V.pitch + V.dive, rl = V.roll + V.lean + (V.down ? V.downSide * V.down * 1.4 : 0);
      const sy = Math.sin(V.yaw), cy = Math.cos(V.yaw), cp = Math.cos(pt), sp = Math.sin(pt), cr = Math.cos(rl), sr = Math.sin(rl);
      const f = V.f, u = V.u, r = V.r, u1 = [-sy * sp, cp, cy * sp];
      f[0] = sy * cp; f[1] = sp; f[2] = -cy * cp;
      r[0] = cy * cr - u1[0] * sr; r[1] = -u1[1] * sr; r[2] = sy * cr - u1[2] * sr;
      u[0] = u1[0] * cr + cy * sr; u[1] = u1[1] * cr; u[2] = u1[2] * cr + sy * sr;
    }
    // Where the driver's eyes are.
    eye(V, o) { this.basis(V); const d = V.def, s = d.seat; o[0] = V.x + V.r[0] * s[0] + V.u[0] * d.eye + V.f[0] * s[1]; o[1] = V.y + V.r[1] * s[0] + V.u[1] * d.eye + V.f[1] * s[1]; o[2] = V.z + V.r[2] * s[0] + V.u[2] * d.eye + V.f[2] * s[1]; return o; }
    nearest(x, z, y) { let best = null, bd = 1e9; for (const V of this.list) { if (V.driver && !(V.civTraffic && V.driver === 'ai' && Math.abs(V.v) < 4)) continue; const d = Math.hypot(V.x - x, V.z - z) - V.def.len * 0.35; if (d < 2.4 && d < bd && Math.abs(V.y - y) < 3) { bd = d; best = V; } } return best; }
    // Vehicles as solid boxes for people and bullets.
    sync() {
      const w = this.w, B = [], ref = [];
      // A bike is as thin as a bike (only the bars are wide), and lies flat once it is down.
      for (const V of this.list) {
        const d = V.def, bk = d.two, sy = Math.sin(V.yaw), cy = Math.cos(V.yaw), tilt = bk ? 0 : Math.sin(V.pitch);
        for (const q of this.shapeOf(d)) { const y = V.y + q[0] * tilt; B.push(V.x + sy * q[0], V.z - cy * q[0], bk ? (V.down ? 0.42 : 0.16) : d.wid / 2, q[1], -cy, -sy, y, y + (bk && V.down ? 0.42 : q[2])); ref.push(V); }
      }
      if (w.dyn.length === B.length) w.dyn.set(B); else w.dyn = new Float32Array(B);
      w.dynRef = ref;
    }
    // A bullet has hit this vehicle, at (hx, hy, hz) when known. p = who fired it (you, or one of theirs).
    damage(V, dmg, p, age, hx, hy, hz, av) {
      // Armour shrugs off rifle fire; only the heaviest rifles at short range do real harm (av: the .50, which is made for it).
      if (V.def.armour) { V.hp -= dmg * (av ? (V.def.tracks ? 0.45 : 0.8) : dmg >= 90 ? ((age || 1) < 0.25 ? 0.5 : 0.15) : V.def.tracks ? 0.04 : 0.02); V.hitT = 0.1; if (V.hp <= 0) this.wreck(V); return; }
      if (V.burnt) return;
      const d = V.def, mine = V.driver === 'player'; V.hp -= dmg * 0.6; V.hitT = 0.1;
      // Where it struck: a tyre low down by a wheel, or the engine (under the bonnet; behind the seat on a bike; the outboard on a boat).
      if (hx !== undefined) {
        const dx = hx - V.x, dz = hz - V.z, lz = dx * Math.sin(V.yaw) - dz * Math.cos(V.yaw), lx = dx * Math.cos(V.yaw) + dz * Math.sin(V.yaw), ly = hy - V.y;
        if (!d.boat && d.model.wheels) d.model.wheels.forEach((q, i) => {
          const fl = V.flats || (V.flats = []); if (fl[i] || Math.abs(lz - q[2]) > q[1] * 1.4 || ly > q[1] * 2.3 || (q[0] && Math.sign(lx) !== Math.sign(q[0])) || (q[0] && Math.abs(lx) < d.wid * 0.22)) return;
          fl[i] = 1; V.nflat = (V.nflat | 0) + 1; V.pull = (V.pull || 0) + Math.sign(q[0]) * 0.9; if (mine) this.ev.push({ t: 'vdmg', what: q[3] ? 'front tire' : 'back tire' });
        });
        const engHit = d.boat ? lz < -d.len * 0.3 : d.two ? Math.abs(lz) < 0.45 && ly < 0.75 : lz > d.len * 0.2 && ly < d.hgt * 0.8;
        if (engHit) { const was = V.eng === undefined ? 1 : V.eng; V.eng = Math.max(0, was - dmg / (d.hp * 0.45)); if (mine && was >= 0.6 && V.eng < 0.6) this.ev.push({ t: 'vdmg', what: 'engine' }); }
        // 0.13.2: the other parts break on their own: the fuel tank leaks, the glass goes, a lamp stays dark, a door hangs loose.
        const z = this.zoneOf(V, hx, hy, hz);
        if (z === 'tank') { const was = V.leak || 0; V.leak = Math.min(1, was + 0.4); if (mine && !was) this.ev.push({ t: 'vdmg', what: 'fuel tank' }); }
        else if (z === 'glass' && !V.glassOff && d.model.glass) { V.glassOff = true; this.ev.push({ t: 'glass', x: hx, y: hy, z: hz }); }
        else if (z && z.lamp !== undefined) { V.lampOut = (V.lampOut | 0) | (1 << z.lamp); this.ev.push({ t: 'glass', x: hx, y: hy, z: hz }); }
        else if (z === 'door' && (V.doorHits = (V.doorHits | 0) + 1) >= 3 && !V.doorOut) { V.doorOut = true; if (mine) this.ev.push({ t: 'vdmg', what: 'door' }); }
      }
      if (this.hurtCheck(V)) return;
      // Chasers keep after you until the thing is half shot to pieces; a gun pickup's crew stay on the gun until it is badly shot up; anyone else bails out.
      if (V.ai && V.ai.mode === 'chase') { if (V.hp < d.hp * 0.3 && V.crew.length) { if (V.crew[0]) V.crew[0].inside = false; this.dismount(V, p ? { x: p.x, z: p.z } : null); } return; }
      if (V.crew.length && !V.def.boat && (!V.def.gun || V.hp < V.def.hp * 0.4)) { if (V.def.gun && V.crew[0]) V.crew[0].inside = false; this.dismount(V, p ? { x: p.x, z: p.z } : null); }
    }
    // Which part of V a round striking at (hx, hy, hz) hits: 'engine', 'tank', 'glass', 'door', 'body', { lamp: bit } or null
    // (low down by a wheel, or a vehicle with no parts to speak of). Lamp bits: 0 1 the headlamps, 2 3 the tail lamps.
    zoneOf(V, hx, hy, hz) {
      const d = V.def, m = d.model; if (d.armour) return null;
      const dx = hx - V.x, dz = hz - V.z, lz = dx * Math.sin(V.yaw) - dz * Math.cos(V.yaw), lx = dx * Math.cos(V.yaw) + dz * Math.sin(V.yaw), ly = hy - V.y;
      const L = [].concat(m.lf || [], m.lr || []);
      for (let i = 0; i < L.length && i < 4; i++) { const q = L[i]; if (Math.abs(lx - q[0]) < 0.2 && Math.abs(ly - q[1]) < 0.16 && Math.abs(lz - q[2]) < 0.22) return { lamp: i < (m.lf || []).length ? i : 2 + i - (m.lf || []).length }; }
      if (d.boat ? lz < -d.len * 0.3 : d.two ? Math.abs(lz) < 0.45 && ly < 0.75 : lz > d.len * 0.2 && ly < d.hgt * 0.8) return 'engine';
      const T = TANK[d.id] || [0, Math.min(0.5, d.hgt * 0.3), -d.len * 0.36, d.wid * 0.5, 0.2, d.len * 0.07];
      if (Math.abs(lx - T[0]) < T[3] + 0.12 && Math.abs(ly - T[1]) < T[4] + 0.12 && Math.abs(lz - T[2]) < T[5] + 0.12) return 'tank';
      if (d.two || d.boat || OPEN[d.id]) return 'body';
      if (ly > d.hgt * (d.hgt > 2 ? 0.62 : 0.58)) return 'glass';
      const sz = (m.seats || [d.seat]).map(q => q[1]); if (Math.abs(lx) > d.wid * 0.3 && sz.some(q => Math.abs(lz - q) < 0.7)) return 'door';
      return 'body';
    }
    // Mended with car parts: every broken part is put right (the rust is only cleaned back).
    mendParts(V) { V.leak = 0; V.lampOut = 0; V.doorOut = false; V.doorHits = 0; V.glassOff = false; V.dented = false; V.holes = []; V.rust = (V.rust || 0) * 0.35; }
    // Low enough to catch fire, or done for: it goes up. Returns true once it has blown.
    hurtCheck(V) {
      if (V.burnt || V.def.armour) return V.burnt;
      if (V.hp <= 0) { this.blowUp(V); return true; }
      if (V.hp < V.def.hp * 0.15 && !V.fire && !V.def.boat) { V.fire = 0.001; if (V.driver === 'player') this.ev.push({ t: 'vdmg', what: 'fire' }); }
      return false;
    }
    // The fuel goes up: a fireball, the shell left burnt out, and anyone close by caught in the blast.
    blowUp(V) {
      if (V.burnt) return; const d = V.def; this.wreck(V); V.fire = 0;
      for (let i = 0; i < 8; i++) this.fx.puff(V.x + (Math.random() - 0.5) * d.wid, V.y + 0.8 + Math.random() * d.hgt, V.z + (Math.random() - 0.5) * d.len * 0.6, 7, 2.2);
      this.ev.push({ t: 'blow', x: V.x, y: V.y + 1, z: V.z });
      if (this.ord) this.ord.explode(V.x, V.y + 0.8, V.z, d.len > 4.5 ? 9 : 7, d.len > 4.5 ? 200 : 140, 'vehicle', false);
    }
    // An armoured car knocked out: whoever is inside does not get out (their bodies are put on the ground beside the wreck, to be found and searched).
    wreck(V) { V.hp = Math.min(V.hp, 0); V.burnt = true; V.lightsOn = false; if (V.driver === 'player' && this.onWreck) this.onWreck(V); for (const e of V.crew.slice()) if (e.alive && !e.civ) { const sd = (Math.random() < 0.5 ? -1 : 1) * (V.def.wid * 0.5 + 0.6); e.riding = null; e.gunner = false; e.elev = false; e.inside = false; e.shut = false; e.ht = 1.8; e.x = V.x + Math.cos(V.yaw) * sd; e.z = V.z + Math.sin(V.yaw) * sd; e.y = this.w.floorAt(e.x, e.z, V.y + 0.5); this.mil.hit(e, 999, false, { x: V.x + 1, z: V.z }); } V.crew.length = 0; V.driver = null; V.ai = null; for (let i = 0; i < 6; i++) this.fx.puff(V.x, V.y + 1.5, V.z, 3, 3); }

  });
})(window.G);
