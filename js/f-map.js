'use strict';
// Greyline, Forgotten - the map of Haldrey. The squad starts with a bare chart: the coast and nothing else. The land
// is filled in for about 190 m round each player as they go, and a place gets its name when someone comes near it.
// Every machine works this out for itself from where the squad is (everyone knows that), so nothing has to be sent
// except to somebody who joins late.
(function (G) {
  const N = G.Net, F = G.F, { clamp } = G, GN = 256, SEE = 190;
  F.seen = new Uint8Array(GN * GN); F.known = []; F.mapZoom = 1; F.mapView = null;
  let CM = 32, dirty = true, chart = null, shown = null, tmp = null, mask = null, tickT = 0, madeT = 0;
  const mk = n => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
  F.mapDirty = () => { dirty = true; };
  // (0.22) The map's layers, each switched on its own by the buttons over the map, and remembered on this computer.
  const LAY = [['story', 'Story', 1], ['places', 'Places', 1], ['jobs', 'Jobs', 0], ['trade', 'Traders and fuel', 0], ['fac', 'Factions', 0], ['veh', 'Vehicles', 0]];
  F.mapLay = {}; try { Object.assign(F.mapLay, JSON.parse(localStorage.getItem('gf-maplay') || '{}')); } catch (e) { /* none kept yet */ }
  F.lay = k => (k in F.mapLay ? !!F.mapLay[k] : !!(LAY.find(q => q[0] === k) || [0, 0, 1])[2]);
  function layBar() {
    const b = document.getElementById('maplay'); if (!b) return;
    if (!b._on) { b._on = 1; b.addEventListener('click', ev => { const t = ev.target.closest ? ev.target.closest('button') : null; if (!t) return; const k = t.dataset.k; F.mapLay[k] = !F.lay(k); try { localStorage.setItem('gf-maplay', JSON.stringify(F.mapLay)); } catch (e) { /* not kept */ } layBar(); const c = document.getElementById('map'); if (c) F.drawMap(c); }); }
    const h = LAY.map(q => '<button data-k="' + q[0] + '"' + (F.lay(q[0]) ? ' class="on"' : '') + '>' + q[1] + '</button>').join(''); if (b._h !== h) { b._h = h; b.innerHTML = h; }
  }

  // The chart: sea, land, and the line of the coast. One square of the faint grid is a kilometre.
  F.initMap = function () {
    const w = F.world, n = w.mapCanvas.width, V = G.V, st = (V - 1) / n, H = w.H; CM = G.WORLD / GN;
    F.seen.fill(0); F.known = w.spots.places.map(() => false); dirty = true;
    chart = mk(n); shown = mk(n); tmp = mk(n); mask = mk(GN);
    const g = chart.getContext('2d'), im = g.createImageData(n, n), d = im.data, land = new Uint8Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) land[y * n + x] = H[Math.min(V - 1, Math.round(y * st)) * V + Math.min(V - 1, Math.round(x * st))] >= 0.6 ? 1 : 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, o = i * 4, L = land[i], edge = L && ((x > 0 && !land[i - 1]) || (x < n - 1 && !land[i + 1]) || (y > 0 && !land[i - n]) || (y < n - 1 && !land[i + n]));
      d[o] = edge ? 156 : L ? 50 : 20; d[o + 1] = edge ? 150 : L ? 52 : 26; d[o + 2] = edge ? 124 : L ? 42 : 31; d[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    g.strokeStyle = 'rgba(216,210,189,0.07)'; g.lineWidth = 1; const k = n / G.WORLD;
    for (let m = 1000; m < G.WORLD; m += 1000) { g.beginPath(); g.moveTo(m * k, 0); g.lineTo(m * k, n); g.moveTo(0, m * k); g.lineTo(n, m * k); g.stroke(); }
  };
  const cell = (x, z) => clamp(Math.floor(z / CM), 0, GN - 1) * GN + clamp(Math.floor(x / CM), 0, GN - 1);
  function reveal(x, z, R) {
    const c0 = Math.max(0, Math.floor((x - R) / CM)), c1 = Math.min(GN - 1, Math.floor((x + R) / CM)), r0 = Math.max(0, Math.floor((z - R) / CM)), r1 = Math.min(GN - 1, Math.floor((z + R) / CM));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const dx = (c + 0.5) * CM - x, dz = (r + 0.5) * CM - z; if (dx * dx + dz * dz > R * R) continue; const i = r * GN + c; if (!F.seen[i]) { F.seen[i] = 1; dirty = true; } }
  }
  const aName = p => (p.name === 'Checkpoint' ? 'a checkpoint' : p.name === 'Smuggler Camp' ? 'a smuggler camp' : p.name === 'Lighthouse' ? 'the lighthouse' : /^(Radar|Garrison|Restricted|Quarantine)/.test(p.name) ? 'the ' + p.name : p.name);
  // Twice a second or so: fill in the land round everyone, and name what they have come to.
  F.mapTick = function (dt) {
    if ((tickT -= dt) > 0 || !F.world || !F.known.length) return; tickT = 0.4; const P = F.world.spots.places;
    for (const e of F.squad) {
      if (!e.here || e.out || (!e.local && !e.buf.length)) continue; reveal(e.x, e.z, SEE);
      for (let i = 0; i < P.length; i++) {
        const p = P[i]; if (F.known[i] || p.kind === 's' || p.kind === 'n' || Math.hypot(e.x - p.x, e.z - p.z) > p.r) continue;
        F.known[i] = true; dirty = true; F.perks.found(p, e.id);
        if (F.hud && F.state === 'play') { F.hud.line(null, 'On the map: ' + p.name + '.' + F.placeHeld(p)); if (e.local) F.hud.toast('You have found ' + aName(p) + '.', 4); }
      }
    }
    for (let i = 0; i < P.length; i++) if (!F.known[i] && P[i].kind === 'n' && F.seen[cell(P[i].x, P[i].z)]) { F.known[i] = true; dirty = true; }
  };
  // For someone who joins late: what is filled in, as runs of not-seen and seen squares turn about.
  F.seenAt = (x, z) => !!F.seen[cell(x, z)];
  F.packSeen = function () { const a = []; let v = 0, n = 0; for (let i = 0; i < F.seen.length; i++) { if (F.seen[i] === v) n++; else { a.push(n); v ^= 1; n = 1; } } a.push(n); return a; };
  F.loadSeen = function (a, known) {
    let i = 0, v = 0; for (const n of a || []) { if (v) F.seen.fill(1, i, Math.min(F.seen.length, i + n)); i += n; v ^= 1; }
    (known || []).forEach((k, j) => { if (k && j < F.world.spots.places.length) F.known[j] = true; }); dirty = true;
  };

  // The picture shown: the chart, with the real map laid over it wherever the squad has been (soft at the edges).
  function compose() {
    const src = F.world.mapCanvas, n = src.width, mg = mask.getContext('2d'), id = mg.createImageData(GN, GN), d = id.data, all = F.dev;
    for (let i = 0; i < GN * GN; i++) d[i * 4 + 3] = all || F.seen[i] ? 255 : 0;
    mg.putImageData(id, 0, 0);
    const tg = tmp.getContext('2d'); tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, n, n); tg.imageSmoothingEnabled = true; tg.drawImage(mask, 0, 0, n, n);
    tg.globalCompositeOperation = 'source-in'; tg.drawImage(src, 0, 0);
    const sg = shown.getContext('2d'); sg.drawImage(chart, 0, 0); sg.drawImage(tmp, 0, 0);
  }
  // The same picture for the minimap (f-hud-more.js): made again at most every `age` ms while the squad fills in more.
  F.mapPic = function (age) { if (!shown || !F.world) return null; const now = performance.now(); if (dirty && now - madeT > (age || 350)) { compose(); dirty = false; madeT = now; } return shown; };
  F.mapZoomBy = function (d) { F.mapZoom = clamp(F.mapZoom * (d < 0 ? 2 : 0.5), 1, 8); };
  F.drawMap = function (c) {
    const w = F.world, src = w.mapCanvas, me = F.me; if (!src || !shown || !me) return;
    const now = performance.now(); if (dirty && now - madeT > 350) { compose(); dirty = false; madeT = now; }
    const n = src.width, k = n / G.WORLD, zoom = F.mapZoom, span = G.WORLD / zoom, size = 720;
    const x0 = zoom > 1 ? clamp(me.x - span / 2, 0, G.WORLD - span) : 0, z0 = zoom > 1 ? clamp(me.z - span / 2, 0, G.WORLD - span) : 0, s = size / span;
    if (c.width !== size || c.height !== size) { c.width = size; c.height = size; }
    const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.drawImage(shown, x0 * k, z0 * k, span * k, span * k, 0, 0, size, size);
    const X = x => (x - x0) * s, Z = z => (z - z0) * s; F.mapView = { x0, z0, s, size };
    // the names of what has been found
    // (a name that would lie over one already written goes under its place, or to one side, instead of over it)
    layBar(); const P = w.spots.places, used = [], pl = F.lay('places'); g.textAlign = 'center';
    const free = (x, y, wd, h) => { for (const u of used) if (x < u[0] + u[2] && x + wd > u[0] && y < u[1] + u[3] && y + h > u[1]) return false; return true; };
    for (const pass of ['s', 'h', 'v', 'm', 't', 'g', 'n']) for (let i = 0; i < P.length; i++) {
      const p = P[i]; if (p.kind !== pass || (!pl && p.kind !== 's')) continue;
      const on = F.dev || (p.kind === 's' ? !!(F.safeMask & (1 << p.safe)) : F.known[i]); if (!on) continue;
      const px = X(p.x), pz = Z(p.z); if (px < -60 || pz < -20 || px > size + 60 || pz > size + 20) continue;
      const nat = p.kind === 'n'; g.font = nat ? 'italic 13px Georgia, serif' : '11px Consolas, monospace';
      const t = nat ? p.name : F.placeText(p).toUpperCase(), wd = g.measureText(t).width + 8; let bx = px - wd / 2, by = pz - 22;
      for (const o of [[-wd / 2, -22], [-wd / 2, 8], [8, -7], [-wd - 8, -7], [-wd / 2, -38], [-wd / 2, 24]]) { bx = px + o[0]; by = pz + o[1]; if (free(bx, by, wd, 14)) break; bx = px - wd / 2; by = pz - 22; }
      used.push([bx, by, wd, 14]);
      if (nat) { g.fillStyle = 'rgba(8,9,7,0.7)'; g.fillText(t, bx + wd / 2 + 1, by + 12); g.fillStyle = 'rgba(226,220,198,0.8)'; g.fillText(t, bx + wd / 2, by + 11); continue; }
      const col = p.kind === 's' ? '#a8c890' : F.placeCol(p) || '#d8d2bd';
      g.fillStyle = 'rgba(12,13,10,0.72)'; g.fillRect(bx, by, wd, 14); g.fillStyle = col; g.fillText(t, bx + wd / 2, by + 11); g.fillRect(px - 2, pz - 2, 4, 4);
    }
    // (0.22) with the Vehicles layer off, only the ones the squad has taken or sits in
    if (F.veh) for (const V of F.veh.list) { if (!F.lay('veh') && !V.took && !V.occ.some(o => o >= 0)) continue; if (!F.dev && !F.seen[cell(V.x, V.z)]) continue; if (V.truck !== undefined && !F.dev && !V.took) continue; g.fillStyle = V.burnt ? '#555' : '#d8d2bd'; g.save(); g.translate(X(V.x), Z(V.z)); g.rotate(V.yaw); g.fillRect(-3, -5, 6, 10); g.restore(); }
    if (F.rideMap) F.rideMap(g, X, Z); if (F.mapExtra) F.mapExtra(g, X, Z);
    for (const p of F.pings) { g.fillStyle = '#e0a050'; g.beginPath(); g.moveTo(X(p.x), Z(p.z)); g.lineTo(X(p.x) - 5, Z(p.z) - 9); g.lineTo(X(p.x) + 5, Z(p.z) - 9); g.fill(); }
    g.font = '12px Consolas, monospace';
    for (const e of F.squad) {
      if (!e.here || e.out) continue;
      g.save(); g.translate(X(e.x), Z(e.z)); g.rotate(e.local ? F.ctl.yaw : e.yaw); g.fillStyle = e.downed ? '#e05040' : e.local ? '#ffffff' : '#a8c890'; g.strokeStyle = '#0c0d0a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -8); g.lineTo(5, 6); g.lineTo(0, 3); g.lineTo(-5, 6); g.closePath(); g.stroke(); g.fill(); g.restore();
      if (!e.local) { g.fillStyle = '#a8c890'; g.fillText(e.name, X(e.x), Z(e.z) + 18); }
    }
    // how to use it, and how big a kilometre is
    g.textAlign = 'left'; g.font = '11px Consolas, monospace'; const tip = 'x' + zoom + (F.dev ? '    Click: go there' : ''), tw = g.measureText(tip).width + 12;
    g.fillStyle = 'rgba(12,13,10,0.72)'; g.fillRect(8, size - 26, tw, 18); g.fillStyle = '#8f8a76'; g.fillText(tip, 14, size - 13);
    g.fillStyle = '#d8d2bd'; g.fillRect(size - 20 - 1000 * s, size - 16, 1000 * s, 2); g.textAlign = 'right'; g.fillText('1 km', size - 20, size - 21);
  };
  // (0.23) A click on a place the squad has been to says what it is good for, under the map. True = it was one.
  const HINT0 = {};
  function mapAsk(ev, c) {
    const v = F.mapView, el = document.getElementById('maphint'); if (!v || !el || !F.world) return false; if (!('t' in HINT0)) HINT0.t = el.innerHTML;
    const r = c.getBoundingClientRect(), x = v.x0 + (ev.clientX - r.left) / r.width * v.size / v.s, z = v.z0 + (ev.clientY - r.top) / r.height * v.size / v.s; let b = null, bd = 26 / v.s;
    F.world.spots.places.forEach((p, i) => { if (p.kind === 's' || p.kind === 'n' || !F.known[i]) return; const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; b = p; } });
    const rd = F.rooms.at(x, z, bd); if (rd) { el.textContent = F.rooms.name(rd) + '. ' + F.rooms.say(rd); return true; }
    if (!b) { el.innerHTML = HINT0.t; return false; }
    const g = F.placeGood(b), room = F.rooms.by(b); el.textContent = b.name + ': ' + (g ? 'good for ' + g + '.' : 'nothing much to find here.') + (room ? ' ' + room : ''); return true;
  }
  F.mapAskOff = () => { const el = document.getElementById('maphint'); if (el && 't' in HINT0) el.innerHTML = HINT0.t; };
  // Dev mode: a click on the map puts you there.
  F.mapAsk = mapAsk;
  F.mapClick = function (ev, c) {
    const v = F.mapView; if (!F.dev || !v || !F.ctl) return false;
    const r = c.getBoundingClientRect(), x = v.x0 + (ev.clientX - r.left) / r.width * v.size / v.s, z = v.z0 + (ev.clientY - r.top) / r.height * v.size / v.s, w = F.world, t = F.ctl;
    if (F.leaveSeat) F.leaveSeat(true);
    t.x = clamp(x, 30, G.WORLD - 30); t.z = clamp(z, 30, G.WORLD - 30); t.y = Math.max(w.floorAt(t.x, t.z, w.heightAt(t.x, t.z) + 40), w.waterAt(t.x, t.z)) + 0.2; t.vx = t.vy = t.vz = 0; t.mantle = null; t.onLadder = -1;
    return true;
  };
  void N;
})(window.G);
