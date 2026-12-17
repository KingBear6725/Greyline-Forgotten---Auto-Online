'use strict';
// Greyline, Forgotten - (0.13) Morrow Isle on every machine: the garrison's two trucks on the island road (their cars come
// after every other car, so the numbers of the older ones stay the same in a save), and the cold room door under the
// hospital, which stays shut until the squad has Dr Lennox's notebook (paper 19).
(function (G) {
  const F = G.F, X = F.fac;
  const veh0 = F.facVehicles;
  F.facVehicles = function (veh) {
    veh0(veh);
    const U = X.U; if (!U) return;
    U.trucks.forEach((T, i) => {
      if (!T.late) return;
      const q = T.route[T.i0], q2 = T.route[T.i0 + 1], a = Math.atan2(q2[0] - q[0], -(q2[1] - q[1])), V = veh.add(T.type, q[0], q[1], a);
      V.id = veh.list.length - 1; V.occ = [-1, -1, -1, -1]; V.buf = []; V.lightsOn = false; V.fuel = 70; V.truck = i; V.x0 = V.x; V.z0 = V.z; V.yaw0 = V.yaw; X.tv[i] = V;
    });
    X.crews();
  };
  // the cold room door: sealed until the notebook is found
  F.morrowTick = function () {
    const w = F.world; if (!w || !F.isl) return;
    const d = w._morrowDoor || (w._morrowDoor = w.doors.find(p => p.lock === 'morrow') || -1); if (d === -1) return;
    const shut = F.isl.clues.indexOf(19) < 0; d.sealed = d.locked = shut;
    d.lockText = shut ? 'A steel door with a keypad. The code is somewhere on Morrow Isle.' : null;
  };
})(window.G);
