'use strict';
// Greyline, Forgotten - 0.17: one of their own vehicles as a disguise.
// In a smuggler gun truck or patrol boat the smugglers take you for one of theirs; in a garrison truck, the garrison
// does. The other side shoots as ever. Everyone aboard is covered, and anything odd from anyone aboard gives the whole
// vehicle away: a shot fired with their men in earshot, hitting one of them, getting out where they can see, or
// letting them have a long look (stopping right by them, or driving into one of their places). Once out of their
// sight for a minute and a half, they take it for one of theirs again. The host decides; V.covS is what the HUD shows:
// 0 = nothing, 1 = disguised, 2 = being watched, 3 = cover blown.
(function (G) {
  const N = G.Net, F = G.F, X = F.fac, auth = () => N.mode !== 'guest';
  const C = F.cover = {};
  const LOOK = 4, BLOWN = 90;
  // Which side a vehicle passes for: 0 = smugglers, 1 = garrison, -1 = nobody's.
  C.sideOf = V => (!V || V.truck === undefined ? -1 : V.truck >= 80 ? 0 : X.U && X.U.trucks[V.truck] ? X.U.trucks[V.truck].side : -1);
  const sideOfMan = e => (e.kind === 0 && !e.cop && e.fac !== undefined ? e.fac | 0 : -1);
  const st = V => V.cov || (V.cov = { look: 0, blown: 0, occ: [] });
  const live = (V, s) => s >= 0 && !V.burnt && V.hp > 0;
  // Is this player hidden from this man just now by the vehicle they are in? (asked from the men's sight, host only)
  C.hides = function (e, p) {
    if (!(p.veh >= 0) || !F.veh) return false; const V = F.veh.list[p.veh], s = C.sideOf(V);
    return !!V && live(V, s) && sideOfMan(e) === s && !(V.cov && V.cov.blown > 0);
  };
  const near = (V, s, r) => F.foes.list.some(e => e.alive && sideOfMan(e) === s && Math.abs(e.x - V.x) < r && Math.abs(e.z - V.z) < r && Math.hypot(e.x - V.x, e.z - V.z) < r);
  function blow(V, why) { const c = st(V); if (!(c.blown > 0)) { c.why = why; } c.blown = BLOWN; c.look = 0; }
  // a gun fired by someone aboard, with their men near enough to hear it
  C.shot = function (p) { if (!auth() || !p || !(p.veh >= 0) || !F.veh) return; const V = F.veh.list[p.veh], s = C.sideOf(V); if (V && live(V, s) && near(V, s, 200)) blow(V, 'shot'); };
  // Fitted to the men when the island is filled (f-world.js): their sight asks C.hides, and a man of theirs hurt by
  // someone aboard (a round, or run down) gives it away.
  C.hook = function (foes) {
    foes.cover = C.hides;
    const hit0 = foes.hit;
    foes.hit = function (e, dmg, head, p) { if (auth() && p && p.veh >= 0 && F.veh) { const V = F.veh.list[p.veh], s = C.sideOf(V); if (V && live(V, s) && sideOfMan(e) === s) blow(V, 'hit'); } return hit0.apply(this, arguments); };
  };

  let slowT = 0;
  C.tick = function (dt) {
    if (!F.veh || !F.foes || !X.U) return;
    if (!auth() || (slowT -= dt) > 0) return; const k = 0.25; slowT = 0.25;
    const places = F.world.spots.foes;
    for (const V of F.veh.list) {
      const s = C.sideOf(V); if (s < 0) continue;
      const aboard = V.occ.filter(o => o >= 0);
      // got out where they can see: given away
      if (V.cov && live(V, s)) for (const id of V.cov.occ) if (aboard.indexOf(id) < 0) { const p = F.byId(id); if (p && !p.dead && F.foes.list.some(e => e.alive && !e.sleep && sideOfMan(e) === s && Math.hypot(e.x - p.x, e.z - p.z) < 60)) blow(V, 'out'); }
      if (!aboard.length || !live(V, s)) { if (V.cov) { V.cov.occ = aboard; if (V.cov.blown > 0 && !near(V, s, 250)) V.cov.blown -= k; } V.covS = 0; continue; }
      const c = st(V);
      // got in while one of theirs had them in his sights: given away
      for (const id of aboard) if (c.occ.indexOf(id) < 0) { const p = F.byId(id); if (p && F.foes.list.some(e => e.alive && sideOfMan(e) === s && e.state === 'combat' && e.tgt === p && e.vis > 0)) blow(V, 'in'); }
      c.occ = aboard;
      // a close look: stopped right by one of them, or inside one of their places
      const slow = Math.abs(V.v) < 2.5, inPlace = places.some((f, i) => X.side(i) === s && Math.hypot(f.x - V.x, f.z - V.z) < (f.r || 40));
      const looked = !(c.blown > 0) && ((slow && near(V, s, 12)) || (inPlace && near(V, s, 90)));
      if (looked) { c.look += k; if (c.look > LOOK) blow(V, 'look'); } else c.look = Math.max(0, c.look - k * 0.5);
      // out of their sight a while: one of theirs again
      if (c.blown > 0 && !near(V, s, 250)) c.blown -= k;
      V.covS = c.blown > 0 ? 3 : c.look > 0.3 ? 2 : 1;
    }
  };
})(window.G);
