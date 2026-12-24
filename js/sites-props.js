'use strict';
// Greyline - places on the map: doors that swing, things that break and are mended, power cuts, the hideout marks, and the lights and glows each frame.
// Split out of sites.js (which holds the colours, the styles and the geometry builder), so a slip here cannot stop the whole game loading.
(function (G) {
  const { sm, lerp, clamp, V, CELL, CN, CM, CS, NOOPT, SIDE, C, STYLE, MIL, MAT, matE, RUIN, Builder } = G._site;
  // ------------------------------------------------------------------ doors and breakage, while the game runs
  const dirty = (s, a, b) => { if (s.dirty) { s.dirty[0] = Math.min(s.dirty[0], a); s.dirty[1] = Math.max(s.dirty[1], b); } else s.dirty = [a, b]; };
  // Draw a door's leaf again where it is now in its swing, and move its solid with it.
  const redrawDoor = (w, p) => {
    const B = w._B, mb = p.site.mb, f = p.f, keep = [B.site, B.mb, B.ox, B.oz, B.oy, B.rot, B.c, B.s, B.solids, B.r, B.under], n0 = mb.n;
    B.site = p.site; B.mb = mb; B.ox = f[0]; B.oz = f[1]; B.oy = f[2]; B.rot = f[3]; B.c = Math.cos(f[3]); B.s = Math.sin(f[3]); B.solids = []; B.r = () => 0.5; B.under = false; B._sm = B.smat; B.smat = null;
    mb.n = p.v0; B._door(p); mb.n = n0;
    for (let i = 0; i < 8; i++) w.solids[p.s0 + i] = B.solids[i];
    B.site = keep[0]; B.mb = keep[1]; B.ox = keep[2]; B.oz = keep[3]; B.oy = keep[4]; B.rot = keep[5]; B.c = keep[6]; B.s = keep[7]; B.solids = keep[8]; B.r = keep[9]; B.under = keep[10]; B.smat = B._sm;
    dirty(p.site, p.v0, p.v1);
  };
  // Open or shut a door. It swings over about half a second (o.time to change that: a kick is quick, easing it open
  // crouched is slow and quiet), always away from whoever opens it (o.by = { x, z }). o.now = no swing at all.
  G.setDoor = function (w, p, open, o) {
    o = o || {};
    if (p.open === !!open && !(p.swing && p.swing.to !== (open ? 1 : 0))) return;
    if (p.ang === undefined) p.ang = p.open ? 1 : 0;
    if (open && o.by && p.ang < 0.05 && !p.roll) {
      // which side of the wall is the one opening it on? the leaf goes to the other side
      const f = p.f, c = Math.cos(f[3]), s = Math.sin(f[3]), dx = o.by.x - f[0], dz = o.by.z - f[1], lx = dx * c + dz * s, lz = -dx * s + dz * c;
      const across = p.alongX ? lz - p.cz : lx - p.cx; if (Math.abs(across) > 0.05) p.out = across > 0 ? -1 : 1;
    }
    p.open = !!open;
    if (o.now) { p.ang = open ? 1 : 0; p.swing = null; redrawDoor(w, p); }
    else { p.swing = { to: open ? 1 : 0, rate: 1 / Math.max(0.08, o.time || 0.55) }; (w.swinging || (w.swinging = [])).indexOf(p) < 0 && w.swinging.push(p); }
    if (!o.quiet) w.events.push({ t: 'door', x: p.x, y: p.y + 1, z: p.z, kick: !!o.kick });
  };
  // Move every swinging door on a step. Called once a frame.
  G.updateDoors = function (w, dt) {
    const L = w.swinging; if (!L || !L.length) return;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i], sw = p.swing; if (!sw) { L.splice(i, 1); continue; }
      const d = sw.to - p.ang, st = sw.rate * dt;
      p.ang = Math.abs(d) <= st ? sw.to : p.ang + Math.sign(d) * st;
      redrawDoor(w, p);
      if (p.ang === sw.to) { p.swing = null; L.splice(i, 1); }
    }
  };
  G.nearDoor = function (w, x, y, z) { let best = null, bd = 1.9 * 1.9; for (const p of w.doors) { const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z); if (d < bd && Math.abs(p.y - y) < 1.6) { bd = d; best = p; } } return best; };
  G.hitProp = function (w, p, dmg) { if (p.gone || p.kind === 'door') return; p.hp -= dmg; if (p.hp <= 0) G.breakProp(w, p); };
  // Take a broken thing away: its triangles are folded to a point, its solids are switched off, and a lamp's light goes out.
  G.breakProp = function (w, p) {
    if (p.gone) return; p.gone = true; const f = p.site.mb.f;
    if (p.kind === 'lamp' || p.kind === 'target' || p.kind === 'mockgen' || p.kind === 'boom') { p.saved = f.slice(p.v0 * 4, p.v1 * 4); p.savedS = w.solids.slice(p.s0, p.s1); }      // a lamp (or a training board) can be mended
    for (let i = p.v0 + 1; i < p.v1; i++) { f[i * 4] = f[p.v0 * 4]; f[i * 4 + 1] = f[p.v0 * 4 + 1]; f[i * 4 + 2] = f[p.v0 * 4 + 2]; }
    if (p.v1 > p.v0) dirty(p.site, p.v0, p.v1);
    for (let o = p.s0; o < p.s1; o += 8) { w.solids[o + 6] = -1e9; w.solids[o + 7] = -1e9; }
    if (p.light) { p.light.dead = true; p.light.broken = true; }
    w.events.push({ t: 'break', kind: p.kind, x: p.x, y: p.y, z: p.z, site: p.site });
  };
  // A broken lamp put right by a guard: it is drawn again and lights up, unless the place has lost its power.
  G.fixProp = function (w, p) {
    if (!p.gone || !p.saved || (p.site && p.site.dark)) return;
    p.site.mb.f.set(p.saved, p.v0 * 4); w.solids.set(p.savedS, p.s0); p.gone = false; p.hp = Math.max(p.hp, 1);
    if (p.light) { p.light.dead = false; p.light.broken = false; }
    if (p.v1 > p.v0) dirty(p.site, p.v0, p.v1);
  };

  // A place the target's party slept on their way to the hideout: a fire ring, bedrolls and what they left behind.
  // Nothing here is solid. A warm camp still gives off a thin thread of smoke.
  G.buildTrailCamp = function (w, x, z, warm) {
    const s = { type: 'trailcamp', x, z, r: 5, rot: G.hashI(x | 0, z | 0, 5) / 4294967296 * 6.283, y: w.heightAt(x, z), biome: '', warm };
    const B = new Builder(w), o = { solid: false }; B.begin(s);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; B.box(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55, 0.14, 0.15, 0.12, C.stone, { solid: false, yaw: a }); }
    B.box(0, 0, 0, 0.42, 0.06, 0.42, C.ash, { solid: false, yaw: 0.6 }); B.box(0.1, 0.05, 0, 0.3, 0.07, 0.06, [36, 32, 30], { solid: false, yaw: 0.9 }); B.box(-0.05, 0.05, 0.1, 0.28, 0.07, 0.06, [36, 32, 30], { solid: false, yaw: 2.4 });
    if (warm) B.box(0, 0.06, 0, 0.12, 0.05, 0.12, [190, 80, 40], { solid: false, e: 128 });
    const n = w.trail ? 0 : 0, beds = 3 + ((B.r() * 3) | 0);
    for (let i = 0; i < beds; i++) { const a = 0.6 + i / beds * 5 + B.r() * 0.3, d = 2.1 + B.r() * 0.9; B.box(Math.sin(a) * d, 0, -Math.cos(a) * d, 0.32, 0.07, 0.9, i % 2 ? [96, 100, 78] : [128, 112, 84], { solid: false, yaw: a + 1.57 }); }
    B.box(1.7, 0, 1.9, 0.2, 0.3, 0.2, C.crate, { solid: false, yaw: 0.4 }); B.box(-2.2, 0, 1.2, 0.07, 0.1, 0.07, C.metal, o); B.box(-2.0, 0, 1.5, 0.07, 0.1, 0.07, C.metal, { solid: false, yaw: 1 });
    B.box(-0.9, 0, -3.4, 0.04, 1.1, 0.04, C.dark, o);
    if (warm) w.lights.push({ kind: 'smoke', x, y: s.y + 0.2, z, ph: 1.3 });
    let rr = 0, top = s.y; const f = s.mb.f;
    for (let i = 0; i < s.mb.n; i++) { const d = Math.hypot(f[i * 4] - x, f[i * 4 + 2] - z); if (d > rr) rr = d; if (f[i * 4 + 1] > top) top = f[i * 4 + 1]; }
    s.br = rr + 2; s.top = top;
    // The grass is trodden flat where they slept.
    for (let vz = Math.floor((z - 5) / CELL); vz <= Math.ceil((z + 5) / CELL); vz++) for (let vx = Math.floor((x - 5) / CELL); vx <= Math.ceil((x + 5) / CELL); vx++) if (vx >= 0 && vz >= 0 && vx < V && vz < V && Math.hypot(vx * CELL - x, vz * CELL - z) < 5) w.clear[vz * V + vx] = Math.max(w.clear[vz * V + vx], 120);
    w.sites.push(s); return s;
  };

  // ------------------------------------------------------------------ lights, glows and smoke (per frame)
  G.makeLightBuf = function () { return { glow: new G.MeshBuf(512), smoke: new G.MeshBuf(512), lp: new Float32Array(32), lc: new Float32Array(24), lb: new Float32Array(32), ld: new Float32Array(32), le: new Float32Array(32), n: 0, night: 0 }; };
  // The room a lamp hangs in, so that its light stays there: b = centre x and z, half sizes, cos and sin of its turn, floor
  // and ceiling height. Light gets out only through the doorway in its front (local +z) wall: e = its two sides and its top;
  // door = the door in it (none: always open).
  G.setRoom = function (L, i, R) {
    const j = i * 4; if (!R) { L.lb[j + 2] = 0; return; } const b = R.b, e = R.e;
    for (let k = 0; k < 4; k++) { L.lb[j + k] = b[k]; L.ld[j + k] = b[4 + k]; }
    if (!e) { L.le[j] = L.le[j + 1] = 0; return; }
    const D = R.door, a = !D ? 1 : D.ang === undefined ? (D.open ? 1 : 0) : D.ang; L.le[j] = e[1] - (e[1] - e[0]) * a; L.le[j + 1] = e[1]; L.le[j + 2] = e[2];
  };
  // Does light i reach this point, as far as its room goes? (The same sum as in the shader.)
  G.inRoom = function (L, i, x, y, z) {
    const j = i * 4, B = L.lb, D = L.ld, E = L.le; if (!(B[j + 2] > 0)) return true;
    const c = D[j], s = D[j + 1], ax = x - B[j], az = z - B[j + 1], lx = ax * c + az * s, lz = -ax * s + az * c;
    if (Math.abs(lx) < B[j + 2] && Math.abs(lz) < B[j + 3] && y > D[j + 2] && y < D[j + 3]) return true;
    if (E[j + 1] <= E[j] || lz <= B[j + 3]) return false;
    const bx = L.lp[j] - B[j], bz = L.lp[j + 2] - B[j + 1], ox = bx * c + bz * s, oz = -bx * s + bz * c, t = (B[j + 3] - oz) / (lz - oz), qx = ox + (lx - ox) * t, qy = L.lp[j + 1] + (y - L.lp[j + 1]) * t;
    return qx > E[j] && qx < E[j + 1] && qy < E[j + 2] && qy > D[j + 2] - 0.1;
  };
  const near = [];
  G.updateLights = function (w, cam, env, time, L) {
    const night = L.night = 1 - sm(-0.05, 0.14, env.sunH), glow = L.glow, smoke = L.smoke;
    glow.n = 0; smoke.n = 0; near.length = 0;
    const add = (x, y, z, rad, cr, cg, cb, d, room) => { if (d < 170) near.push({ x, y, z, rad, r: cr, g: cg, b: cb, d, k: sm(170, 125, d), room }); };
    for (const l of w.lights) {
      if (l.dead || l.off) continue;
      const dx = l.x - cam.x, dy = l.y - cam.y, dz = l.z - cam.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (l.kind === 'fire') {
        const fl = 0.78 + 0.22 * Math.sin(time * 9.1 + l.ph) * Math.sin(time * 5.3 + l.ph * 2.1), k = 0.3 + 0.7 * night;
        add(l.x, l.y, l.z, l.rad * (0.9 + 0.1 * fl), 1.25 * fl * k, 0.62 * fl * k, 0.2 * fl * k, d);
        if (d < 1900) glow.v(l.x, l.y - 0.2, l.z, 255 * k, 150 * k, 50 * k, 150 * fl);
        // Smoke: a slow column of puffs that drifts downwind and thins out as it rises.
        const np = G.settings.fx === 0 ? 5 : 9;
        if (d < 1700) for (let i = 0; i < np; i++) {
          const u = (time * 0.035 + i / np + l.ph) % 1, sway = Math.sin(time * 0.6 + i * 2.4 + l.ph) * (0.4 + u * 2.2);
          smoke.v(l.x + u * u * (2 + G.wind.s * 4.5) * G.wind.x + sway, l.y + 0.6 + u * 44 / (1 + G.wind.s * 0.06), l.z + u * u * (2 + G.wind.s * 4.5) * G.wind.z + sway * 0.6, 255 * Math.pow(1 - u, 1.3) * 0.8, 150 + 60 * u, 0, Math.min(255, (1.3 + u * 7.5) / 12 * 255));
        }
      } else if (l.kind === 'smoke') {
        // the last of a fire that was left to burn out: a thin thread you can pick out from a hilltop
        if (d < 1500) for (let i = 0; i < 6; i++) { const u = (time * 0.03 + i / 6 + l.ph) % 1; smoke.v(l.x + u * u * (1.5 + G.wind.s * 3) * G.wind.x + Math.sin(time * 0.5 + i * 2.1) * (0.2 + u), l.y + 0.3 + u * 30 / (1 + G.wind.s * 0.06), l.z + u * u * (1.5 + G.wind.s * 3) * G.wind.z, 255 * Math.pow(1 - u, 1.2) * 0.55, 190, 0, Math.min(255, (0.5 + u * 3.5) / 12 * 255)); }
      } else if (l.kind === 'cook') {
        // Mealtimes at the hideout: a fat column of dark smoke, far bigger than any ordinary campfire's.
        if (!w.meal || d > 2800) continue;
        for (let i = 0; i < 16; i++) {
          const u = (time * 0.028 + i / 16 + l.ph) % 1, sway = Math.sin(time * 0.5 + i * 2.4) * (0.6 + u * 3);
          smoke.v(l.x + u * u * (3 + G.wind.s * 6) * G.wind.x + sway, l.y + 0.8 + u * 75 / (1 + G.wind.s * 0.05), l.z + u * u * (3 + G.wind.s * 6) * G.wind.z + sway * 0.6, 255 * Math.pow(1 - u, 1.1), 60 + 70 * u, 0, Math.min(255, (2.6 + u * 13) / 12 * 255));
        }
      } else if (l.kind === 'lamp') {
        if (l.always) { add(l.x, l.y, l.z, l.rad, 0.62, 0.5, 0.34, d, l.room); continue; }      // a bulb underground: low and dim, so it does not light the yard above
        if (l.day) { const k = 0.75 + 0.35 * night; add(l.x, l.y, l.z, l.rad, 1.0 * k, 0.88 * k, 0.66 * k, d, l.room); if (!l.quiet && d < 1900 && night > 0.05) glow.v(l.x, l.y, l.z, 255 * night, 215 * night, 150 * night, 90); continue; }   // a hangar's lamps burn day and night (off the generator)
        if (night < 0.05) continue;
        { const k = night * (l.boost || 1); add(l.x, l.y, l.z, l.rad, 1.0 * k, 0.82 * k, 0.55 * k, d, l.room); }
        if (!l.quiet && d < 1900) glow.v(l.x, l.y, l.z, 255 * night, 215 * night, 150 * night, 90);
      } else if (l.kind === 'flare') {
        // (0.15) a flare: hard red light that flickers, seen from far off (f-tools.js)
        const fl = 0.82 + 0.18 * Math.sin(time * 23 + l.ph) * Math.sin(time * 13.7 + l.ph), k = (0.55 + 0.45 * night) * (l.k === undefined ? 1 : Math.max(0, l.k));
        add(l.x, l.y + 0.6, l.z, l.rad * (0.93 + 0.07 * fl), 3.0 * fl * k, 0.6 * fl * k, 0.42 * fl * k, Math.min(d, 160));
        if (d < 4000) glow.v(l.x, l.y + 0.1, l.z, 255 * k, 80 * k, 60 * k, 260 * fl);
      } else if (l.kind === 'beacon') {
        const on = Math.sin(time * 2.1 + l.ph) > 0.15 ? 1 : 0.12, k = on * (0.45 + 0.55 * night);
        if (d < 6000) glow.v(l.x, l.y, l.z, 255 * k, 50 * k, 35 * k, 130);
      } else if (l.kind === 'search') {
        if (l.off) continue;
        const tm = l.sea && G.F ? G.F.absH * 100 : time, yaw = l.yaw0 + Math.sin(tm * l.speed + l.ph) * l.sweep, ct = Math.cos(l.tilt), bx = Math.sin(yaw) * ct, by = -Math.sin(l.tilt), bz = -Math.cos(yaw) * ct;
        l.curYaw = yaw;                                                     // the lamp head turns with its beam
        if (night < 0.05) continue;
        if (d < 1900) glow.v(l.x, l.y, l.z, 235 * night, 240 * night, 255 * night, 170);
        if (d > (l.sea || l.boat ? 1500 : 700)) continue;
        let hit = l.range;
        for (let t = 6; t < l.range; t += 3) if (l.y + by * t < w.heightAt(l.x + bx * t, l.z + bz * t) + 0.3 || ((l.sea || l.boat) && l.y + by * t < (G.tide || 0) + 0.3)) { hit = t; break; }
        for (let t = 3; t < hit; t += 3) glow.v(l.x + bx * t, l.y + by * t, l.z + bz * t, 40 * night, 42 * night, 48 * night, 40 + t * 1.2);
        const sx = l.x + bx * hit, sy = l.y + by * hit + 1.5, sz = l.z + bz * hit;
        add(sx, sy, sz, l.sea ? 24 : l.boat ? 16 : 12, 1.5 * night, 1.5 * night, 1.7 * night, Math.hypot(sx - cam.x, sz - cam.z));
      }
    }
    near.sort((a, b) => a.d - b.d); L.lb.fill(0);
    const n = L.n = Math.min(G.settings.fx === 0 ? 4 : 8, near.length);            // (light effects: only the nearest four)
    for (let i = 0; i < n; i++) { const q = near[i]; L.lp[i * 4] = q.x; L.lp[i * 4 + 1] = q.y; L.lp[i * 4 + 2] = q.z; L.lp[i * 4 + 3] = q.rad; L.lc[i * 3] = q.r * q.k; L.lc[i * 3 + 1] = q.g * q.k; L.lc[i * 3 + 2] = q.b * q.k; if (q.room) G.setRoom(L, i, q.room); }
  };
})(window.G);
