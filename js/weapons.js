'use strict';
// Greyline - weapons: every gun and crossbow, first-person gun models, firing, recoil, reloading,
// bullets that travel and drop, and impact effects.
(function (G) {
  const { clamp, lerp, sm } = G;
  const BLK = [40, 42, 44], DGR = [50, 52, 54], GRY = [62, 64, 66], STL = [92, 96, 100], WOOD = [112, 76, 48], TAN = [150, 130, 96], OLV = [72, 80, 58], GLV = [44, 44, 40];

  // Fictional weapons modelled on real designs. kg includes a standard ammunition load.
  // v = muzzle velocity m/s, rec = recoil in degrees per shot, hip/ads = spread in milliradians,
  // drag = fraction of speed lost per second, zero = distance in metres the sights are set for.
  const D = (id, name, group, cal, o) => Object.assign({ id, name, group, cal, pellets: 1, scope: 0, zoom: 1.25, zero: 100, auto: false }, o);
  G.WEAPONS = [
    D('kestrel17', 'Kestrel 17', 'Pistols', '9x19 mm', { mag: 17, mags: 3, kg: 1.1, mode: 'semi', rpm: 420, v: 375, dmg: 28, rec: 1.5, hip: 13, ads: 3.2, reload: 1.6, drag: 0.42, zero: 25, m: { t: 'pistol', L: 0.19, c: BLK, f: BLK } }),
    D('varro92', 'Varro 92', 'Pistols', '9x19 mm', { mag: 15, mags: 3, kg: 1.3, mode: 'semi', rpm: 400, v: 381, dmg: 29, rec: 1.4, hip: 13, ads: 3.0, reload: 1.7, drag: 0.42, zero: 25, m: { t: 'pistol', L: 0.22, c: GRY, f: BLK } }),
    D('colter45', 'Colter .45', 'Pistols', '.45 ACP', { mag: 8, mags: 4, kg: 1.4, mode: 'semi', rpm: 340, v: 255, dmg: 38, rec: 2.3, hip: 14, ads: 3.0, reload: 1.8, drag: 0.5, zero: 25, m: { t: 'pistol', L: 0.22, c: STL, f: WOOD } }),
    // Issued to you on every job, over and above your loadout: a .22 with a built-in suppressor. Heard only within about
    // 10 m, and at close range one or two hits put a man down.
    D('hush', 'Hush SD', 'Pistols', '.22 subsonic', { mag: 10, mags: 4, kg: 0.9, mode: 'semi', rpm: 300, v: 320, dmg: 62, rec: 0.8, hip: 12, ads: 2.8, reload: 1.6, drag: 0.45, zero: 25, quiet: 10, issued: true, sup: true, m: { t: 'pistol', L: 0.21, c: BLK, f: BLK } }),
    D('raptor357', 'Raptor .357', 'Pistols', '.357 Magnum', { mag: 6, mags: 4, kg: 1.5, mode: 'semi', rpm: 170, v: 440, dmg: 52, rec: 4.0, hip: 15, ads: 2.4, reload: 0.55, shells: true, drag: 0.45, zero: 25, m: { t: 'revolver', L: 0.26, c: STL, f: WOOD } }),

    // A little fully automatic pistol: empties its magazine in a second and climbs hard while it does.
    D('rattler9', 'Rattler 9', 'Pistols', '9x19 mm', { mag: 20, mags: 4, kg: 1.6, mode: 'auto', auto: true, rpm: 1050, v: 370, dmg: 26, rec: 1.35, hip: 17, ads: 3.8, reload: 1.8, drag: 0.42, zero: 25, m: { t: 'pistol', L: 0.22, c: BLK, f: BLK, long: 1 } }),
    D('titan50', 'Titan .50', 'Pistols', '.50 Action Express', { mag: 7, mags: 4, kg: 2.1, mode: 'semi', rpm: 210, v: 470, dmg: 70, rec: 5.4, hip: 18, ads: 2.6, reload: 2.1, drag: 0.5, zero: 25, m: { t: 'pistol', L: 0.275, c: STL, f: STL, big: 1 } }),

    D('hornet5', 'Hornet MK5', 'Submachine guns', '9x19 mm', { mag: 30, mags: 4, kg: 3.6, mode: 'auto', auto: true, rpm: 800, v: 400, dmg: 27, rec: 0.75, hip: 18, ads: 2.0, reload: 2.3, drag: 0.42, zero: 50, m: { t: 'long', L: 0.2, hg: 0.16, c: BLK, f: BLK, mag: 'curve', stock: 0.22 } }),
    D('uhlan45', 'Uhlan 45', 'Submachine guns', '.45 ACP', { mag: 25, mags: 4, kg: 3.4, mode: 'auto', auto: true, rpm: 600, v: 285, dmg: 36, rec: 1.0, hip: 19, ads: 2.2, reload: 2.4, drag: 0.5, zero: 50, m: { t: 'long', L: 0.18, hg: 0.14, c: GRY, f: GRY, mag: 'straight', stock: 0.2 } }),
    D('talon57', 'Talon 57', 'Submachine guns', '5.7x28 mm', { mag: 50, mags: 3, kg: 3.5, mode: 'auto', auto: true, rpm: 900, v: 715, dmg: 24, rec: 0.6, hip: 17, ads: 1.6, reload: 2.8, drag: 0.7, zero: 75, m: { t: 'bullpup', L: 0.16, c: BLK, f: OLV, mag: 'top' } }),
    // An old wooden gun from a wartime crate: heavy for what it fires, slow, and so easy to hold on target.
    D('volkov41', 'Volkov M41', 'Submachine guns', '7.62x25 mm', { mag: 35, mags: 4, kg: 4.6, mode: 'auto', auto: true, rpm: 560, v: 470, dmg: 28, rec: 0.6, hip: 19, ads: 2.1, reload: 2.6, drag: 0.5, zero: 50, noiseK: 1.15, m: { t: 'long', L: 0.22, hg: 0.18, c: DGR, f: WOOD, mag: 'straight', stock: 0.3 } }),

    D('kr74', 'KR-74', 'Assault rifles', '5.45x39 mm', { mag: 30, mags: 5, kg: 4.9, mode: 'auto', auto: true, rpm: 650, v: 900, dmg: 36, rec: 1.0, hip: 24, ads: 0.9, reload: 2.6, drag: 0.75, m: { t: 'long', L: 0.34, hg: 0.2, c: BLK, f: WOOD, mag: 'curve', stock: 0.28 } }),
    D('mr4', 'MR-4 Carbine', 'Assault rifles', '5.56x45 mm', { mag: 30, mags: 5, kg: 4.6, mode: 'auto', auto: true, rpm: 800, v: 880, dmg: 34, rec: 0.9, hip: 23, ads: 0.7, reload: 2.4, drag: 0.76, m: { t: 'long', L: 0.3, hg: 0.22, c: BLK, f: BLK, mag: 'straight', stock: 0.24, handle: 1 } }),
    D('auger3', 'Auger A3', 'Assault rifles', '5.56x45 mm', { mag: 30, mags: 5, kg: 5.2, mode: 'auto', auto: true, rpm: 700, v: 970, dmg: 35, rec: 0.85, hip: 22, ads: 0.7, reload: 2.9, zoom: 1.5, drag: 0.72, m: { t: 'bullpup', L: 0.3, c: OLV, f: OLV, mag: 'rear', optic: 1 } }),
    D('corsair17', 'Corsair 17', 'Assault rifles', '7.62x51 mm', { mag: 20, mags: 5, kg: 5.9, mode: 'auto', auto: true, rpm: 600, v: 715, dmg: 52, rec: 1.7, hip: 26, ads: 0.6, reload: 2.7, drag: 0.5, m: { t: 'long', L: 0.36, hg: 0.24, c: TAN, f: TAN, mag: 'straight', stock: 0.26 } }),
    // Three quick rounds for each pull of the trigger, away before the kick arrives. B changes it to single shots.
    D('merlin3', 'Merlin B3', 'Assault rifles', '5.56x45 mm', { mag: 30, mags: 5, kg: 4.8, mode: 'burst', auto: true, rpm: 1100, v: 920, dmg: 35, rec: 0.55, hip: 23, ads: 0.6, reload: 2.5, drag: 0.75, m: { t: 'long', L: 0.33, hg: 0.22, c: GRY, f: OLV, mag: 'straight', stock: 0.26 } }),
    D('swift36', 'Swift 36C', 'Assault rifles', '5.56x45 mm', { mag: 30, mags: 5, kg: 3.8, mode: 'auto', auto: true, rpm: 750, v: 790, dmg: 32, rec: 1.0, hip: 19, ads: 1.0, reload: 2.2, drag: 0.8, zero: 75, m: { t: 'long', L: 0.17, hg: 0.15, c: BLK, f: BLK, mag: 'straight', stock: 0.22 } }),
    D('homestead', 'Homestead 30', 'Assault rifles', '.30 Carbine', { mag: 15, mags: 5, kg: 3.0, mode: 'semi', rpm: 360, v: 600, dmg: 38, rec: 1.0, hip: 19, ads: 1.0, reload: 2.2, drag: 0.85, zero: 75, m: { t: 'long', L: 0.3, hg: 0.22, c: GRY, f: WOOD, mag: 'straight', stock: 0.28 } }),
    D('marshal7', 'Marshal FL', 'Assault rifles', '7.62x51 mm', { mag: 20, mags: 5, kg: 6.4, mode: 'auto', auto: true, rpm: 650, v: 840, dmg: 58, rec: 2.2, hip: 28, ads: 0.5, reload: 2.8, drag: 0.5, m: { t: 'long', L: 0.46, hg: 0.26, c: BLK, f: WOOD, mag: 'straight', stock: 0.3 } }),

    D('marsh870', 'Marsh 870', 'Shotguns', '12 gauge', { mag: 6, mags: 4, kg: 4.4, mode: 'pump', rpm: 62, v: 400, dmg: 16, pellets: 8, rec: 5.0, hip: 30, ads: 22, reload: 0.5, shells: true, drag: 3.0, zero: 25, m: { t: 'pump', L: 0.5, c: BLK, f: WOOD } }),
    D('sable12', 'Sable 12', 'Shotguns', '12 gauge', { mag: 8, mags: 3, kg: 4.9, mode: 'semi', rpm: 240, v: 400, dmg: 15, pellets: 8, rec: 4.2, hip: 30, ads: 24, reload: 2.9, drag: 3.0, zero: 25, m: { t: 'long', L: 0.34, hg: 0.2, c: BLK, f: BLK, mag: 'box', stock: 0.28 } }),
    D('terrier12', 'Terrier 12', 'Shotguns', '12 gauge', { mag: 8, mags: 3, kg: 3.8, mode: 'semi', rpm: 260, v: 380, dmg: 14, pellets: 8, rec: 4.7, hip: 33, ads: 28, reload: 2.1, drag: 3.2, zero: 25, m: { t: 'long', L: 0.18, hg: 0.15, c: BLK, f: BLK, mag: 'box', stock: 0.22 } }),
    D('coachman', 'Coachman DB', 'Shotguns', '12 gauge', { mag: 2, mags: 10, kg: 3.9, mode: 'semi', rpm: 300, v: 400, dmg: 17, pellets: 9, rec: 5.5, hip: 30, ads: 20, reload: 2.2, drag: 3.0, zero: 25, m: { t: 'double', L: 0.55, c: STL, f: WOOD } }),

    D('drakon', 'Drakon SVK', 'Marksman rifles', '7.62x54 mmR', { mag: 10, mags: 5, kg: 5.6, mode: 'semi', rpm: 240, v: 830, dmg: 62, rec: 2.2, hip: 30, ads: 0.35, reload: 3.0, scope: 4, drag: 0.45, m: { t: 'long', L: 0.52, hg: 0.26, c: BLK, f: WOOD, mag: 'curve', stock: 0.32, scope: 1 } }),
    D('ranger14', 'Ranger 14', 'Marksman rifles', '7.62x51 mm', { mag: 20, mags: 4, kg: 6.3, mode: 'semi', rpm: 300, v: 850, dmg: 56, rec: 2.0, hip: 29, ads: 0.4, reload: 2.9, scope: 3, drag: 0.5, m: { t: 'long', L: 0.48, hg: 0.3, c: STL, f: WOOD, mag: 'straight', stock: 0.32, scope: 1 } }),

    D('longbow700', 'Longbow 700', 'Sniper rifles', '.308 Winchester', { mag: 5, mags: 6, kg: 5.4, mode: 'bolt', rpm: 42, v: 790, dmg: 80, rec: 3.2, hip: 34, ads: 0.15, reload: 3.4, scope: 8, drag: 0.5, m: { t: 'long', L: 0.56, hg: 0.3, c: BLK, f: OLV, mag: 'none', stock: 0.34, scope: 2, bipod: 1 } }),
    D('winterhawk', 'Winterhawk .338', 'Sniper rifles', '.338 Lapua', { mag: 5, mags: 5, kg: 8.1, mode: 'bolt', rpm: 36, v: 915, dmg: 110, rec: 4.2, hip: 38, ads: 0.12, reload: 3.6, scope: 10, drag: 0.38, m: { t: 'long', L: 0.64, hg: 0.3, c: OLV, f: OLV, mag: 'straight', stock: 0.36, scope: 2, bipod: 1 } }),
    // The anti-vehicle rifle: two or three rounds in the engine stop a truck, armor is only a delay, and a thin wall is no cover.
    // Fire it lying down: the bipod takes the kick, and standing it throws you right off the target.
    D('anvil50', 'Anvil .50', 'Sniper rifles', '.50 BMG', { mag: 5, mags: 4, kg: 11.0, mode: 'bolt', rpm: 30, v: 880, dmg: 190, rec: 8.5, hip: 48, ads: 0.14, reload: 4.4, scope: 10, drag: 0.3, av: true, bipod: true, noiseK: 1.5, m: { t: 'long', L: 0.78, hg: 0.3, c: DGR, f: TAN, mag: 'straight', stock: 0.36, scope: 2, bipod: 1 } }),

    // A rifle grown into a light machine gun: a long magazine in place of a belt, quick to change and half the weight.
    D('rook45', 'Rook RL', 'Machine guns', '5.45x39 mm', { mag: 45, mags: 4, kg: 6.1, mode: 'auto', auto: true, rpm: 650, v: 940, dmg: 36, rec: 0.85, hip: 27, ads: 0.9, reload: 3.1, drag: 0.74, bipod: true, m: { t: 'long', L: 0.5, hg: 0.2, c: BLK, f: WOOD, mag: 'curve', stock: 0.3, bipod: 1 } }),
    D('medved', 'Medved PK', 'Machine guns', '7.62x54 mmR', { mag: 100, mags: 2, kg: 11.5, mode: 'auto', auto: true, rpm: 650, v: 825, dmg: 58, rec: 1.3, hip: 34, ads: 1.4, reload: 6.0, drag: 0.45, m: { t: 'long', L: 0.56, hg: 0.2, c: BLK, f: WOOD, mag: 'box', stock: 0.3, bipod: 1, heavy: 1 } }),
    D('sawyer249', 'Sawyer 249', 'Machine guns', '5.56x45 mm', { mag: 100, mags: 2, kg: 10.0, mode: 'auto', auto: true, rpm: 820, v: 915, dmg: 34, rec: 0.95, hip: 32, ads: 1.3, reload: 5.5, drag: 0.76, m: { t: 'long', L: 0.46, hg: 0.24, c: BLK, f: BLK, mag: 'box', stock: 0.28, bipod: 1, heavy: 1, handle: 1 } }),

    // Crossbows: silent but for the slap of the string, one bolt at a time, slow to cock and load. A bolt is slow, so it
    // drops a long way at range and the wind carries it. It sticks where it lands and can be taken back. A man it drops
    // makes no sound: the others only notice if they see the body.
    D('wasp', 'Wasp Pistol Crossbow', 'Crossbows', 'light bolt', { mag: 1, mags: 14, kg: 1.8, mode: 'semi', rpm: 120, v: 72, dmg: 75, rec: 0.5, hip: 11, ads: 2.6, reload: 1.5, drag: 0.03, zero: 20, shells: true, xbow: 1, quiet: 6, noFlash: true, m: { t: 'xbow', L: 0.3, c: BLK, f: OLV, light: 1 } }),
    D('stag', 'Stag Hunting Crossbow', 'Crossbows', 'heavy bolt', { mag: 1, mags: 12, kg: 4.6, mode: 'semi', rpm: 60, v: 108, dmg: 140, rec: 1.0, hip: 22, ads: 0.5, reload: 2.6, drag: 0.025, zero: 40, scope: 4, shells: true, xbow: 2, quiet: 9, noFlash: true, m: { t: 'xbow', L: 0.42, c: OLV, f: [92, 74, 52] } }),

    // (Forgotten 0.8: the two from the outer islands. New guns go at the very end: a gun is sent to the others as its place in this list.)
    // A prison and hospital guard's gun with the barrel buried in its suppressor: slow rounds, very little kick, hardly heard.
    D('warden9', 'Warden 9S', 'Submachine guns', '9 mm subsonic', { mag: 32, mags: 4, kg: 3.9, mode: 'auto', auto: true, rpm: 540, v: 300, dmg: 33, rec: 0.5, hip: 18, ads: 1.9, reload: 2.4, drag: 0.4, zero: 50, quiet: 26, sup: true, noFlash: true, m: { t: 'long', L: 0.2, hg: 0.2, c: DGR, f: BLK, mag: 'straight', stock: 0.24 } }),
    // A seal hunter's rifle: ten rounds, a bolt that runs fast, plain iron sights.
    D('fulmar303', 'Fulmar .303', 'Sniper rifles', '.303 British', { mag: 10, mags: 5, kg: 4.2, mode: 'bolt', rpm: 66, v: 745, dmg: 92, rec: 2.9, hip: 27, ads: 0.35, reload: 3.0, zoom: 1.5, drag: 0.48, m: { t: 'long', L: 0.5, hg: 0.34, c: STL, f: WOOD, mag: 'straight', stock: 0.32 } }),
    // (Forgotten 0.15: seven more, each kept somewhere new: a bunker, the wreck, the whaling station, a cabin, the quarry.)
    // A pocket pistol: seven light rounds, quiet for a pistol, hardly any weight.
    D('wren380', 'Wren 380', 'Pistols', '.380 ACP', { mag: 7, mags: 4, kg: 0.7, mode: 'semi', rpm: 420, v: 290, dmg: 24, rec: 1.1, hip: 12, ads: 3.4, reload: 1.4, drag: 0.45, zero: 25, noiseK: 0.8, m: { t: 'pistol', L: 0.16, c: STL, f: BLK } }),
    // A short gun for vehicle crews: small fast rounds that go through a vest, forty to a magazine.
    D('ferret46', 'Ferret PDW', 'Submachine guns', '4.6x30 mm', { mag: 40, mags: 3, kg: 3.0, mode: 'auto', auto: true, rpm: 950, v: 720, dmg: 23, rec: 0.55, hip: 17, ads: 1.7, reload: 2.4, drag: 0.72, zero: 75, m: { t: 'long', L: 0.15, hg: 0.12, c: BLK, f: BLK, mag: 'straight', stock: 0.2 } }),
    // An old ten-shot carbine with a wooden stock, the kind left in garrison stores by the crate.
    D('bastion39', 'Bastion 39', 'Assault rifles', '7.62x39 mm', { mag: 10, mags: 6, kg: 4.1, mode: 'semi', rpm: 300, v: 735, dmg: 44, rec: 1.3, hip: 24, ads: 0.6, reload: 2.6, drag: 0.6, m: { t: 'long', L: 0.42, hg: 0.3, c: STL, f: WOOD, mag: 'box', stock: 0.3 } }),
    // A light marksman rifle: rifle rounds, a 3x scope and twenty to a magazine.
    D('lance10', 'Lance 10', 'Marksman rifles', '5.56x45 mm', { mag: 20, mags: 5, kg: 4.9, mode: 'semi', rpm: 360, v: 960, dmg: 44, rec: 1.2, hip: 26, ads: 0.4, reload: 2.5, scope: 3, drag: 0.72, m: { t: 'long', L: 0.44, hg: 0.28, c: BLK, f: BLK, mag: 'straight', stock: 0.3, scope: 1 } }),
    // A lever-action rifle in a pistol round: quick to work, loaded a round at a time through the side.
    D('drover44', 'Drover 44', 'Marksman rifles', '.44 Magnum', { mag: 9, mags: 5, kg: 3.4, mode: 'bolt', rpm: 90, v: 520, dmg: 58, rec: 2.4, hip: 22, ads: 0.6, reload: 0.6, shells: true, zoom: 1.4, drag: 0.5, zero: 75, m: { t: 'long', L: 0.4, hg: 0.3, c: STL, f: WOOD, mag: 'none', stock: 0.3 } }),
    // A light machine gun fed from a drum of a hundred rifle rounds, lighter than the belt-fed ones.
    D('brennan', 'Brennan RP', 'Machine guns', '7.62x39 mm', { mag: 100, mags: 2, kg: 7.4, mode: 'auto', auto: true, rpm: 700, v: 735, dmg: 42, rec: 1.0, hip: 30, ads: 1.1, reload: 5.0, drag: 0.6, bipod: true, m: { t: 'long', L: 0.5, hg: 0.22, c: BLK, f: WOOD, mag: 'box', stock: 0.3, bipod: 1 } }),
    // A fully automatic shotgun with a twenty-round box: heavy, and very hard to stand in front of.
    D('kodiak12', 'Kodiak 12', 'Shotguns', '12 gauge', { mag: 20, mags: 2, kg: 6.8, mode: 'auto', auto: true, rpm: 300, v: 380, dmg: 13, pellets: 8, rec: 3.2, hip: 30, ads: 24, reload: 3.4, drag: 3.0, zero: 25, m: { t: 'long', L: 0.3, hg: 0.2, c: OLV, f: BLK, mag: 'box', stock: 0.26 } }),
    // (Forgotten 0.24) Three more that are on no island map: they are won on raids. raid = the base that has it (f-raid.js KINDS).
    // A silenced marksman rifle: slow heavy rounds, a 4x scope, heard only close by.
    D('nightjar68', 'Nightjar 68', 'Marksman rifles', '6.8 mm subsonic', { mag: 20, mags: 4, kg: 4.6, mode: 'semi', rpm: 300, v: 430, dmg: 72, rec: 1.4, hip: 26, ads: 0.4, reload: 2.6, scope: 4, drag: 0.4, quiet: 45, sup: true, raid: 0, m: { t: 'long', L: 0.46, hg: 0.28, c: BLK, f: OLV, mag: 'straight', stock: 0.28, scope: 1 } }),
    // A heavy .45 submachine gun with fifty rounds in the drum.
    D('cutlass45', 'Cutlass 45', 'Submachine guns', '.45 ACP', { mag: 50, mags: 3, kg: 3.9, mode: 'auto', auto: true, rpm: 720, v: 285, dmg: 38, rec: 0.8, hip: 16, ads: 1.6, reload: 2.9, drag: 0.5, zero: 50, raid: 1, m: { t: 'long', L: 0.18, hg: 0.14, c: STL, f: WOOD, mag: 'box', stock: 0.24 } }),
    // A machine gun in a sniper's round: slow, heavy, and it goes through nearly anything.
    D('boulder338', 'Boulder 338', 'Machine guns', '.338', { mag: 75, mags: 2, kg: 10.8, mode: 'auto', auto: true, rpm: 500, v: 880, dmg: 82, rec: 2.1, hip: 36, ads: 0.8, reload: 5.6, drag: 0.33, bipod: true, raid: 2, m: { t: 'long', L: 0.6, hg: 0.26, c: GRY, f: BLK, mag: 'box', stock: 0.3, bipod: 1 } }),
    // (Forgotten 0.26, in the locked store on the oil rig) A single-shot grenade launcher that breaks open like a shotgun. gl = how far its
    // blast reaches; rare = resting, waking up at a safehouse and coming home from a raid bring no rounds for it.
    D('skua40', 'Skua 40', 'Grenade launchers', '40 mm grenade', { mag: 1, mags: 0, kg: 2.9, mode: 'semi', rpm: 60, v: 76, dmg: 190, rec: 3.4, hip: 16, ads: 3.0, reload: 2.6, drag: 0.02, zero: 35, gl: 8, rare: 1, noiseK: 0.55, m: { t: 'double', L: 0.2, c: STL, f: WOOD, gl: 1 } })
  ];
  G.WEAPON_BY_ID = {}; for (const d of G.WEAPONS) G.WEAPON_BY_ID[d.id] = d;
  G.WEAPON_GROUPS = []; for (const d of G.WEAPONS) if (G.WEAPON_GROUPS.indexOf(d.group) < 0) G.WEAPON_GROUPS.push(d.group);
  G.CARRY_LIMIT = 16; G.CARRY_SLOTS = 4;

  // The models themselves are built in gunmodels.js.
  for (const d of G.WEAPONS) d.model = G.buildGunModel(d);
  // Suppressors: an optional extra on most weapons. A suppressed shot carries about 60 m instead of 300 m.
  const NOSUP = { 'Shotguns': 1, 'Machine guns': 1, 'Grenade launchers': 1 };
  G.canSuppress = d => !NOSUP[d.group] && !d.av && d.m.t !== 'revolver' && !!d.model.sup;
  G.supKg = d => (d.model.pistol || d.group === 'Submachine guns' ? 0.3 : 0.5);
  // ---- attachments: one per slot (sight, muzzle, under the barrel, magazine). Each adds weight, helps in one way
  // and costs in another. on = the classes of weapon it can go on.
  const GK = G.GROUP_KEY = { 'Pistols': 'pistol', 'Submachine guns': 'smg', 'Assault rifles': 'ar', 'Shotguns': 'shotgun', 'Marksman rifles': 'dmr', 'Sniper rifles': 'sniper', 'Machine guns': 'mg', 'Crossbows': 'xbow', 'Grenade launchers': 'gl' };
  const power = n => (d, b) => { d.scope = n; d.adsK *= b.scope ? 1 + (n - b.scope) * 0.035 : 1 + n * 0.075; if (!b.scope) d.hip *= 1.15; };
  G.ATTACH = [
    { id: 'reddot', slot: 'sight', name: 'Red dot sight', kg: 0.2, price: 250, on: ['pistol', 'smg', 'ar', 'shotgun', 'mg', 'xbow'], note: 'a bright dot to aim by · 15% quicker to aim · no magnification', fit: d => { d.scope = 0; d.therm = false; d.zoom = 1.1; d.adsK *= 0.85; d.ads *= 0.9; } },
    { id: 'holo', slot: 'sight', name: 'Holographic sight', kg: 0.3, price: 350, on: ['smg', 'ar', 'shotgun', 'mg', 'xbow'], note: 'wide window at 1.3x · slightly slower to aim', fit: d => { d.scope = 0; d.therm = false; d.zoom = 1.3; d.adsK *= 1.05; d.ads *= 0.9; } },
    { id: 'x2', slot: 'sight', name: '2x optic', kg: 0.4, price: 450, on: ['smg', 'ar', 'mg', 'xbow'], note: '2x magnification · 15% slower to aim', fit: d => { d.scope = 0; d.therm = false; d.zoom = 2; d.adsK *= 1.15; d.ads *= 0.85; } },
    { id: 'x4', slot: 'sight', name: '4x scope', kg: 0.5, price: 600, on: ['ar', 'mg', 'dmr', 'sniper', 'xbow'], note: '4x scope · slow to aim on a rifle, quick on a sniper rifle', fit: power(4) },
    { id: 'x6', slot: 'sight', name: '6x scope', kg: 0.6, price: 650, on: ['dmr', 'sniper', 'xbow'], note: '6x scope · a middle power', fit: power(6) },
    { id: 'x8', slot: 'sight', name: '8x scope', kg: 0.7, price: 750, on: ['dmr', 'sniper'], note: '8x scope · slower to aim than a lower power', fit: power(8) },
    { id: 'x12', slot: 'sight', name: '12x scope', kg: 0.9, price: 950, on: ['sniper'], note: '12x scope · very narrow view, slowest to aim', fit: power(12) },
    { id: 'th4', slot: 'sight', name: 'Thermal scope 4x', kg: 1.2, price: 750, on: ['dmr', 'sniper', 'xbow'], note: 'shows heat in white, day or night · T turns it on and off · heavy, slow to aim · glass, rain and fog hide heat', fit: (d, b) => { power(4)(d, b); d.adsK *= 1.25; d.therm = true; } },
    { id: 'th8', slot: 'sight', name: 'Thermal scope 8x', kg: 1.6, price: 950, on: ['dmr', 'sniper'], note: 'the same at 8x, for long shots · T turns it on and off · heavier and slower still', fit: (d, b) => { power(8)(d, b); d.adsK *= 1.25; d.therm = true; } },
    { id: 'supp', slot: 'muzzle', name: 'Suppressor', kg: 0.5, price: 500, on: ['pistol', 'smg', 'ar', 'dmr', 'sniper'], note: 'a shot carries 60 m instead of 300 m · a little slower to aim, slightly slower bullet', fit: d => { d.sup = true; d.adsK *= 1.04; } },
    { id: 'comp', slot: 'muzzle', name: 'Compensator', kg: 0.15, price: 300, on: ['pistol', 'smg', 'ar', 'dmr', 'sniper', 'mg'], note: '25% less recoil · louder: a shot carries 30% further', fit: d => { d.rec *= 0.75; d.noiseK *= 1.3; } },
    { id: 'flash', slot: 'muzzle', name: 'Flash hider', kg: 0.1, price: 200, on: ['smg', 'ar', 'dmr', 'sniper', 'mg'], note: 'no muzzle flash to give you away at night · no help with recoil or noise', fit: d => { d.noFlash = true; } },
    { id: 'grip', slot: 'under', name: 'Foregrip', kg: 0.2, price: 250, on: ['smg', 'ar', 'shotgun', 'mg'], note: '15% less recoil, tighter from the hip · a little slower to aim', fit: d => { d.rec *= 0.85; d.hip *= 0.85; d.adsK *= 1.06; } },
    { id: 'bipod', slot: 'under', name: 'Bipod', kg: 0.5, price: 350, on: ['ar', 'dmr', 'sniper', 'mg'], note: 'lying prone: far steadier and much less recoil · heavy, slower to aim', fit: d => { d.bipod = true; d.adsK *= 1.1; } },
    { id: 'laser', slot: 'under', name: 'Laser sight', kg: 0.1, price: 300, on: ['pistol', 'smg', 'ar', 'shotgun'], note: '40% tighter from the hip · the beam makes you easier to see in the dark', fit: d => { d.hip *= 0.6; d.laser = true; } },
    { id: 'ext', slot: 'mag', name: 'Extended magazine', kg: 0.3, price: 300, on: ['pistol', 'smg', 'ar', 'shotgun', 'dmr', 'sniper'], note: 'half as many rounds again · 12% slower reload', fit: (d, b) => { d.mag = Math.round(b.mag * 1.5); d.reload *= 1.12; } },
    { id: 'drum', slot: 'mag', name: 'Drum magazine', kg: 0.9, price: 600, on: ['smg', 'ar', 'shotgun'], note: 'two and a half times the rounds · heavy, 35% slower reload, slower to aim', fit: (d, b) => { d.mag = Math.round(b.mag * 2.5); d.reload *= 1.35; d.adsK *= 1.08; } },
    // (0.15)
    { id: 'x3', slot: 'sight', name: '3x prism sight', kg: 0.45, price: 500, on: ['smg', 'ar', 'mg', 'dmr'], note: '3x magnification in a short housing · 20% slower to aim', fit: d => { d.scope = 0; d.therm = false; d.zoom = 3; d.adsK *= 1.2; d.ads *= 0.82; } },
    { id: 'brake', slot: 'muzzle', name: 'Muzzle brake', kg: 0.2, price: 350, on: ['ar', 'dmr', 'sniper', 'mg'], note: '40% less recoil · much louder: a shot carries 60% further, a bigger flash', fit: d => { d.rec *= 0.6; d.noiseK *= 1.6; } },
    { id: 'angle', slot: 'under', name: 'Angled grip', kg: 0.15, price: 250, on: ['smg', 'ar', 'shotgun', 'mg'], note: '10% quicker to aim · 8% less recoil', fit: d => { d.adsK *= 0.9; d.rec *= 0.92; } },
    { id: 'quick', slot: 'mag', name: 'Quick-pull magazine', kg: 0.1, price: 250, on: ['pistol', 'smg', 'ar', 'dmr', 'mg'], note: 'a pull tab and a flared well · 25% quicker reload, same rounds', fit: d => { d.reload *= 0.75; } }
  ];
  G.ATTACH_BY_ID = {}; for (const a of G.ATTACH) G.ATTACH_BY_ID[a.id] = a;
  G.ATT_SLOTS = [['sight', 'SIGHT'], ['muzzle', 'MUZZLE'], ['under', 'UNDER BARREL'], ['mag', 'MAGAZINE']];
  // Can this attachment go on this weapon?
  G.attFits = (a, d) => {
    if (a.on.indexOf(GK[d.group]) < 0) return false;
    if (a.id === 'supp') return G.canSuppress(d);
    if (a.slot === 'muzzle' && d.m.t === 'revolver' && a.id !== 'comp') return false;
    if (d.av && a.slot !== 'sight') return false;                                             // nothing else is made for a rifle that size
    if (a.slot === 'sight' && d.scope === +a.id.slice(1)) return false;                      // already its factory scope
    if (a.id === 'ext') return d.m.t !== 'revolver' && d.m.t !== 'double' && d.m.mag !== 'none' && d.m.mag !== 'top';
    if (a.id === 'drum') return d.group !== 'Shotguns' ? d.m.mag !== 'top' && d.m.mag !== 'rear' : d.m.mag === 'box';
    if (a.id === 'bipod' && d.bipod) return false;                                             // it comes with one
    if (a.id === 'grip' || a.id === 'laser') return d.m.t !== 'double';
    if (d.xbow === 1 && a.slot === 'sight' && a.id !== 'reddot' && a.id !== 'holo') return false;      // the little crossbow takes a dot sight, no scope
    return true;
  };
  G.attKg = (a, d) => (a.id === 'supp' ? G.supKg(d) : a.id === 'ext' && d.model.pistol ? 0.15 : a.kg);
  // (0.23, Forgotten) What a workbench does to a gun for good: three levels, one of two at each. They are written into a
  // loadout entry like attachments ("u1a" = level 1, the first of the two) but take no attachment's place.
  // A gun whose magazine cannot be made bigger (a revolver, a double barrel, a crossbow) gets more ammunition carried instead.
  const fixedMag = d => d.m.t === 'revolver' || d.m.t === 'double' || !!d.xbow || d.mag < 3;
  G.GUNUP = [
    [['Recoil spring', () => '20% less recoil', d => { d.rec *= 0.8; }], ['Balanced stock', () => '18% quicker to aim', d => { d.adsK *= 0.82; }]],
    [['Polished feed', () => '20% faster reload', d => { d.reload *= 0.8; }], ['More rounds', b => (b.gl ? 'the blast reaches a quarter further' : fixedMag(b) ? 'two more reloads carried' : 'a third more in the magazine'), (d, b) => { if (b.gl) d.gl = b.gl * 1.25; else if (fixedMag(b)) d.mags = (b.mags || 1) + 2; else d.mag = Math.ceil(d.mag * 1.33); }]],
    [['Match barrel', () => '15% more damage', d => { d.dmg = Math.round(d.dmg * 1.15); }], ['Sealed action', () => 'shots carry 35% less far', (d, b) => { d.noiseK *= 0.65; d.quiet = (b.quiet || (b.xbow ? 8 : 60)) * 0.65; }]]
  ];
  const upOf = id => { const m = /^u([123])([ab])$/.exec(id); return m ? G.GUNUP[m[1] - 1][m[2] === 'a' ? 0 : 1] : null; };
  // A weapon with attachments fitted: a copy of its definition with the numbers and the model changed.
  const fitted = new Map();
  G.fitWeapon = (base, ids) => {
    const used = {}, list = [];
    for (const id of ids) { const a = G.ATTACH_BY_ID[id]; if (!a || used[a.slot] || !G.attFits(a, base)) continue; used[a.slot] = 1; list.push(a); }
    const ups = ids.filter(upOf); if (!list.length && !ups.length) return base;
    const key = base.id + '+' + list.map(a => a.id).concat(ups).sort().join('+'); let d = fitted.get(key); if (d) return d;
    d = Object.assign(Object.create(base), { base, atts: list.map(a => a.id), adsK: 1, noiseK: base.noiseK || 1, kg: base.kg, rec: base.rec, hip: base.hip, ads: base.ads, reload: base.reload });
    for (const a of list) { d.kg += G.attKg(a, base); a.fit(d, base); }
    for (const u of ups) upOf(u)[2](d, base);                        // (after the attachments: they set the magazine from the plain gun)
    if (list.length) d.model = G.fitModel(base, base.model, d.atts); fitted.set(key, d); return d;
  };
  // A loadout entry is a weapon id followed by "+attachment" for each thing fitted to it ("+s" is the old way of writing a suppressor).
  G.loadEntry = s => { const p = s.split('+'), base = G.WEAPON_BY_ID[p[0]]; if (!base) return null; const d = G.fitWeapon(base, p.slice(1).map(a => (a === 's' ? 'supp' : a))); return { def: d, sup: !!d.sup, kg: d.kg }; };


  // Side-on outline of a weapon for menus.
  G.drawWeaponIcon = function (canvas, def, sup) {
    const M = def.model, pist = M.pistol, ctx = canvas.getContext('2d');
    const s = canvas.width / (pist ? 0.62 : 1.62), ox = canvas.width * (pist ? 0.42 : 0.32), oy = canvas.height * (pist ? 0.45 : 0.66);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const one = (P, dy, dz) => {
      for (let k = 0; k < P.n / 36; k++) {
        const o = k * 36 * 3, c = k * 36 * 4;
        ctx.fillStyle = 'rgb(' + Math.round(P.c[c] * 1.5 + 40) + ',' + Math.round(P.c[c + 1] * 1.5 + 40) + ',' + Math.round(P.c[c + 2] * 1.5 + 36) + ')';
        ctx.beginPath();
        // The third face of each part is one of its sides, which gives its outline when seen from the side.
        for (const q of [12, 13, 14, 17]) { const z = P.p[o + q * 3 + 2] + dz, y = P.p[o + q * 3 + 1] + dy; if (q === 12) ctx.moveTo(ox + z * s, oy - y * s); else ctx.lineTo(ox + z * s, oy - y * s); }
        ctx.closePath(); ctx.fill();
      }
    };
    for (const P of M.parts) one(P, 0, 0);
    if (sup && M.sup) one(M.sup, M.by, M.muzzle);
  };

  // ---- impact puffs, sparks and tracers
  // Where along a -> b (0..1) a round strikes a man lying on the ground, wounded or dead: spheres down his body from
  // the feet, and one for the head. Null if it misses him.
  function lyingHit(ax, ay, az, bx, by, bz, e) {
    const k = e.alive ? 1 : -(e.fall || 1), fx = Math.sin(e.yaw) * k, fz = -Math.cos(e.yaw) * k, dx = bx - ax, dy = by - ay, dz = bz - az, A = dx * dx + dy * dy + dz * dz;
    if (A < 1e-9) return null; let best = null;
    for (const q of [[0.3, 0.27, 0], [0.8, 0.3, 0], [1.25, 0.28, 0], [1.62, 0.2, 1]]) {
      const ox = ax - (e.x + fx * q[0]), oy = ay - (e.y + 0.22), oz = az - (e.z + fz * q[0]), B = 2 * (ox * dx + oy * dy + oz * dz), C = ox * ox + oy * oy + oz * oz - q[1] * q[1], disc = B * B - 4 * A * C;
      if (disc < 0) continue; const tc = (-B - Math.sqrt(disc)) / (2 * A); if (tc < 0 || tc > 1) continue; if (!best || tc < best.t) best = { t: tc, head: !!q[2] };
    }
    return best;
  }
  G.FX = class {
    constructor() { this.puffs = []; this.flash = null; this.cols = []; }
    // A column of smoke from something burning (a house in a raided village, a wreck): rises high and drifts, seen from far off.
    column(x, y, z, size) { if (this.cols.length < 240) this.cols.push({ x, y, z, size: size || 1, age: 0, life: 10 + Math.random() * 3 }); }
    // kind 0 = dust, 1 = water spray, 2 = spark, 3 = dark engine smoke
    // One bird of a flock breaking cover: a dark speck that climbs and scatters.
    bird(x, y, z, vx, vz) { if (this.puffs.length < 200) this.puffs.push({ x, y, z, kind: 4, size: 1, age: 0, life: 6 + Math.random() * 3, vx, vz, fl: Math.random() * 6 }); }
    // kind 6 = a smoke screen: big pale billows that hang; kind 7 = the fireball of an explosion
    puff(x, y, z, kind, size) { if (this.puffs.length < (kind === 6 ? 330 : kind === 8 ? 90 : 160)) this.puffs.push({ x, y, z, kind, size: size || 1, age: 0, life: kind === 8 ? 2.6 + Math.random() : kind === 2 ? 0.12 : kind === 1 ? 0.7 : kind === 3 ? 2.2 : kind === 5 ? 0.5 : kind === 6 ? 5.5 : kind === 7 ? 0.32 : 1.5 }); }
    update(dt) { const p = this.puffs; for (let i = p.length - 1; i >= 0; i--) { p[i].age += dt; if (p[i].age > p[i].life) p.splice(i, 1); } const c = this.cols; for (let i = c.length - 1; i >= 0; i--) { c[i].age += dt; if (c[i].age > c[i].life) c.splice(i, 1); } if (this.flash && (this.flash.t -= dt) <= 0) this.flash = null; }
    write(L, bullets) {
      for (const p of this.cols) { const u = p.age / p.life, dr = p.age * (0.6 + G.wind.s * 0.35); L.smoke.v(p.x + G.wind.x * dr, p.y + u * 34 * p.size, p.z + G.wind.z * dr, 255 * Math.min(1, u * 4) * (1 - u * 0.8), 30, 0, Math.min(255, (0.45 + u * 1.1) * p.size * 255)); }
      for (const p of this.puffs) {
        const u = p.age / p.life;
        if (p.kind === 4) { L.smoke.v(p.x + p.vx * p.age, p.y + p.age * 3.2 + Math.sin(p.age * 9 + p.fl) * 0.4, p.z + p.vz * p.age, 255 * Math.min(1, (1 - u) * 3), 0, 0, 14); continue; }
        // kind 5 = blood: a dark red burst that drops away
        if (p.kind === 5) { L.smoke.v(p.x, p.y - u * u * 0.5, p.z, 255 * (1 - u * u), 0, 128, Math.min(255, (0.5 + u * 1.1) * p.size / 12 * 255)); continue; }
        if (p.kind === 6) { L.smoke.v(p.x + G.wind.x * G.wind.s * p.age * 0.08, p.y + u * 1.2, p.z + G.wind.z * G.wind.s * p.age * 0.08, 250 * Math.min(1, u * 7) * (1 - u * u), 205, 0, Math.min(255, (0.55 + u * 0.5) * p.size / 12 * 255)); continue; }
        if (p.kind === 8) { L.smoke.v(p.x + G.wind.x * G.wind.s * p.age * 0.25, p.y + u * 3.5 * p.size, p.z + G.wind.z * G.wind.s * p.age * 0.25, 150 * Math.min(1, u * 4) * (1 - u), 225, 0, Math.min(255, (0.6 + u * 1.4) * p.size / 12 * 255)); continue; }   // (0.19) mist off a waterfall
        if (p.kind === 7) { const q = 1 - u; L.glow.v(p.x, p.y + u * 0.8, p.z, 255 * q, (200 - u * 90) * q, (110 - u * 80) * q, Math.min(255, 150 * p.size)); continue; }
        if (p.kind === 2) L.glow.v(p.x, p.y, p.z, 255, 190, 90, 60);
        else L.smoke.v(p.x + G.wind.x * G.wind.s * p.age * (p.kind === 1 ? 0.1 : 0.45), p.y + u * (p.kind === 3 ? 2.6 : p.kind ? 0.5 : 0.9) * p.size, p.z + G.wind.z * G.wind.s * p.age * (p.kind === 1 ? 0.1 : 0.45), 235 * (1 - u), p.kind === 3 ? 30 : p.kind ? 230 : 200, p.kind ? 0 : 255, Math.min(255, (0.25 + u * 1.3) * p.size / 12 * 255));
      }
      // (0.13: a tracer glows for its first fraction of a second and then fades, so shots into the sky leave no bright dots hanging there)
      if (bullets) for (const b of bullets) { if (b.age < 0.012 || b.knife || b.xb || b.age > 0.55) continue; const q = b.age < 0.3 ? 1 : 1 - (b.age - 0.3) / 0.25; for (let k = 0; k < 3; k++) L.glow.v(b.x - b.vx * k * 0.004, b.y - b.vy * k * 0.004, b.z - b.vz * k * 0.004, 255 * q, 200 * q, 110 * q, (38 - k * 8) * q); }
      const f = this.flash;
      if (f) {
        L.glow.v(f.x, f.y, f.z, 255, 210, 130, 230);
        const i = L.n < 8 ? L.n++ : 7; G.setRoom(L, i, null);
        L.lp[i * 4] = f.x; L.lp[i * 4 + 1] = f.y; L.lp[i * 4 + 2] = f.z; L.lp[i * 4 + 3] = 13; L.lc[i * 3] = 1.9; L.lc[i * 3 + 1] = 1.4; L.lc[i * 3 + 2] = 0.8;
      }
    }
  };

  // ---- the weapons the soldier is carrying
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 0.8165;
  // Where along the move a -> b (0..1) a point enters box o of the 8-number box list S. 2 if it misses.
  function segBox(S, o, ax, ay, az, bx, by, bz) {
    const c = S[o + 4], s = S[o + 5], px = ax - S[o], pz = az - S[o + 1], qx = bx - S[o], qz = bz - S[o + 1];
    const p = [px * c + pz * s, ay, -px * s + pz * c], q = [qx * c + qz * s, by, -qx * s + qz * c], lo = [-S[o + 2], S[o + 6], -S[o + 3]], hi = [S[o + 2], S[o + 7], S[o + 3]];
    let t0 = 0, t1 = 1;
    for (let a = 0; a < 3; a++) {
      const d = q[a] - p[a];
      if (Math.abs(d) < 1e-9) { if (p[a] < lo[a] || p[a] > hi[a]) return 2; }
      else { let u0 = (lo[a] - p[a]) / d, u1 = (hi[a] - p[a]) / d; if (u0 > u1) { const k = u0; u0 = u1; u1 = k; } if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1; if (t0 > t1) return 2; }
    }
    return t0;
  }
  // How far a round has to go through box o of the box list S to come out the other side, along the way it is flying.
  function through(S, o, b) {
    const v = Math.hypot(b.vx, b.vy, b.vz) || 1, c = S[o + 4], s = S[o + 5], dx = Math.abs(b.vx * c + b.vz * s) / v, dy = Math.abs(b.vy) / v, dz = Math.abs(-b.vx * s + b.vz * c) / v;
    return Math.min(S[o + 2] * 2 / Math.max(dx, 1e-4), S[o + 3] * 2 / Math.max(dz, 1e-4), (S[o + 7] - S[o + 6]) / Math.max(dy, 1e-4));
  }
  // Where along the move a -> b (0..1) a point first comes within r of c, seen from above. -1 if never.
  function cyl(ax, az, bx, bz, cx, cz, r) {
    const ox = ax - cx, oz = az - cz, dx = bx - ax, dz = bz - az, A = dx * dx + dz * dz, B = 2 * (ox * dx + oz * dz), C = ox * ox + oz * oz - r * r;
    if (C <= 0) return 0;
    const disc = B * B - 4 * A * C; if (disc < 0 || A < 1e-9) return -1;
    const t = (-B - Math.sqrt(disc)) / (2 * A); return t >= 0 && t <= 1 ? t : -1;
  }
  G.Arsenal = class {
    constructor(ids, world, fx) {
      this.world = world; this.fx = fx; this.bullets = [];
      this.slots = ids.map(G.loadEntry).filter(Boolean).map(q => ({ def: q.def, sup: q.sup, kg: q.kg, mag: q.def.mag, reserve: q.def.mag * q.def.mags, semi: !q.def.auto }));
      this.weight = this.slots.reduce((s, x) => s + x.kg, 0); this.ev = []; this.noiseR = 300;
      this.cur = 0; this.cool = 0; this.reload = 0; this.swT = 0; this.swTo = -1; this.ads = 0; this.kick = 0; this.recover = 0; this.bloom = 0;
      this.prevFire = false; this.low = 0; this.swayX = 0; this.swayY = 0; this.mb = new G.MeshBuf(1024); this.shots = 0; this.hits = 0;
      this.hitsOnEnemy = 0; this.knife = 0; this.headshots = 0; this.mark = null; this.fired = false; this.militia = null; this.playerRef = null; this.onPlayerHit = null; this.busy = false; this.life = null;
      // for the moving parts of the gun in your hands
      this.rk = 0; this.shotT = 9; this.cases = []; this.ejectQ = []; this.reloadDur = 1; this.wasEmpty = false; this.ejected = true; this.chain = false;
      // away: the gun put out of sight for something your hands are doing; freeL: the left hand is off it for a moment;
      // insp: turned over in your hands for a look (hold R); clk: a clock for breathing
      this.away = 0; this.freeL = false; this.burstN = 0; this.thermOn = G.settings.thermScope !== false; this.insp = 0; this.inspWant = false; this.clk = 0; this.breath = 0;
    }
    get slot() { return this.slots[this.cur]; }
    select(i) { if (i === this.cur || i < 0 || i >= this.slots.length || this.swT > 0) return; this.swTo = i; this.swT = 0.5; this.reload = 0; this.ev.push({ t: 'switch' }); }
    cycle(d) { const n = this.slots.length; if (n > 1) this.select((this.cur + d + n) % n); }
    startReload() { const s = this.slot; if (!s || this.reload > 0 || s.mag >= s.def.mag || s.reserve <= 0 || this.swT > 0) return; this.reload = this.reloadDur = s.def.reload * (s.def.shells ? 1.3 : 1) * (this.relK || 1); this.wasEmpty = s.mag === 0; this.broke = false; this.chain = false; if (s.def.xbow) this.ev.push({ t: 'cock', dur: this.reload, heavy: s.def.xbow > 1 }); else if (!s.def.shells) this.ev.push({ t: 'reload', dur: this.reload, def: s.def }); else if (s.def.model.auxKind === 'cyl') this.ejectQ.push([s.def.model.shell, s.def.mag - s.mag]); }
    toggleMode() { const s = this.slot; if (s && s.def.auto) { s.semi = !s.semi; this.burstN = 0; return s.semi ? 'Semi-automatic' : s.def.mode === 'burst' ? 'Three-round burst' : 'Automatic'; } return null; }
    // Field of view while aiming: magnified scopes narrow it a lot, iron sights only a little.
    fov(base) { const d = this.slot && this.slot.def; if (!d) return base; const z = d.scope || d.zoom, f = 2 * Math.atan(Math.tan(base * Math.PI / 360) / z) * 180 / Math.PI; return lerp(base, f, sm(0, 1, this.ads)); }
    scoped() { const d = this.slot && this.slot.def; return !!(d && d.scope && this.ads > 0.86); }
    // Looking through a thermal scope that is switched on (thermOn: the T key; the setting says how a mission starts).
    thermal() { return this.thermOn && this.scoped() && !!this.slot.def.therm; }

    update(dt, inp, p) {
      const s = this.slot; if (!s) return;
      const d = s.def, usable = !p.fly && p.onLadder < 0 && !p.mantle && !p.swimming && !this.busy;
      // switching: lower the current weapon, swap at the halfway point, raise the new one
      if (this.swT > 0) { const before = this.swT; this.swT -= dt * (this.swK || 1); if (before > 0.25 && this.swT <= 0.25 && this.swTo >= 0) { this.cur = this.swTo; this.swTo = -1; this.ads = 0; } }
      const ready = usable && this.swT <= 0;
      this.clk += dt; this.insp += ((this.inspWant && ready && this.reload <= 0 ? 1 : 0) - this.insp) * Math.min(1, dt * 5);
      // out of breath after a sprint: the gun heaves and sways until you get it back
      this.breath += (clamp((70 - p.stamina) / 60, 0, 1) - this.breath) * Math.min(1, dt * 2);
      const wantAds = inp.ads && ready && !p.sprinting && this.reload <= 0 && !this.inspWant;
      this.ads = clamp(this.ads + (wantAds ? 1 : -1) * dt / ((0.12 + d.kg * 0.018) * (d.adsK || 1)), 0, 1);
      this.low += ((p.sprinting || !usable ? 1 : 0) - this.low) * Math.min(1, dt * 9);
      this.cool -= dt; this.kick *= 1 - Math.min(1, dt * 11); this.bloom *= 1 - Math.min(1, dt * 3.5);
      this.shotT += dt; this.rk += ((this.reload > 0 ? 1 : 0) - this.rk) * Math.min(1, dt * 9);
      // spent cases: thrown clear as the action cycles, then they fall
      const bk = d.model.boltKind, cyc = this.cool > 0 ? 1 - this.cool / (60 / d.rpm) : 1;
      if (!this.ejected && ((bk === 'pump' && cyc > 0.3) || (bk === 'boltact' && cyc > 0.42))) { this.ejected = true; this.ejectQ.push([d.model.shell, 1]); }
      if (bk === 'break' && this.reload > 0 && !this.broke && 1 - this.reload / this.reloadDur > 0.17) { this.broke = true; this.ejectQ.push([2, d.mag - s.mag]); }
      for (let i = this.cases.length - 1; i >= 0; i--) { const c = this.cases[i]; c.age += dt; c.vy -= 9.8 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; if (c.age > 0.8) this.cases.splice(i, 1); }
      if (this.recover > 0) { const r = Math.min(this.recover, dt * 0.35 + this.recover * dt * 6); p.pitch -= r; this.recover -= r; }
      // reloading: magazines swap in one go, loose shells go in one at a time and can be interrupted by firing
      if (this.reload > 0) {
        if (!usable) this.reload = 0;
        else if ((this.reload -= dt) <= 0) {
          const cur = this.slot;
          if (d.shells) { cur.mag++; cur.reserve--; this.ev.push({ t: 'shell' }); if (cur.mag < d.mag && cur.reserve > 0 && !inp.fire) { this.reload = this.reloadDur = d.reload * (this.relK || 1); this.chain = true; } }
          else { const take = Math.min(d.mag - cur.mag, cur.reserve); cur.mag += take; cur.reserve -= take; }
        }
      }
      const press = inp.fire && !this.prevFire; this.prevFire = inp.fire;
      // a burst rifle: one pull fires three, and then it wants a moment before the next pull
      if (d.mode !== 'burst' || s.semi || !ready || this.reload > 0 || s.mag <= 0) this.burstN = 0;
      else if (press && this.cool <= 0 && !this.burstN) this.burstN = 3;
      const trigger = d.mode === 'auto' && !s.semi ? inp.fire : this.burstN > 0 || press;
      if (trigger && ready && !p.sprinting && this.cool <= 0) {
        if (s.mag <= 0) { if (press) { this.ev.push({ t: 'dry' }); this.startReload(); } }
        else if (this.reload <= 0 || d.shells) { this.reload = 0; this.fire(s, p); if (this.burstN > 0 && --this.burstN === 0) this.cool = 0.17; }
      }
      // a crossbow is cocked and loaded again as soon as the bolt is away (let go of the trigger first)
      if ((d.xbow || d.gl) && s.mag <= 0 && s.reserve > 0 && this.reload <= 0 && this.cool <= 0 && ready && !inp.fire && !p.sprinting) this.startReload();
      this.updateBullets(dt);
    }

    fire(s, p) {
      const d = s.def, w = this.world, sup = s.sup, mv = d.v * (sup ? 0.97 : 1); s.mag--; this.cool = 60 / d.rpm; this.shots++; this.fired = true;
      this.shotT = 0; this.ejected = false; if (d.model.boltKind === 'slide' || d.model.boltKind === 'handle') { this.ejectQ.push([d.model.shell, 1]); this.ejected = true; }
      this.noiseR = d.xbow ? d.quiet : sup ? d.quiet || 60 : (d.model.pistol ? 240 : 300) * (d.noiseK || 1);
      const bp = d.bipod && p.stance === 2 ? 0.45 : 1;               // bipod down, lying behind the gun
      this.ev.push({ t: 'shot', sup }); if (d.mode === 'pump' || d.mode === 'bolt') this.ev.push({ t: d.mode });
      const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
      const fx = sy * cp, fy = sp, fz = -cy * cp, rx = cy, rz = sy, ux = -sy * sp, uy = cp, uz = cy * sp;
      const ex = p.x, ey = p.eyeY(), ez = p.z;
      const speed = Math.hypot(p.vx, p.vz);
      let spread = lerp(d.hip, d.ads * (this.aimK || 1), this.ads) * (1 + speed / 4 * 1.1) * (p.stance === 2 ? 0.5 : p.stance === 1 ? 0.75 : 1) * (p.onGround ? 1 : 2.5) * (bp < 1 ? 0.6 : 1) + this.bloom;
      spread /= 1000;
      // Sights are set so the bullet crosses the line of sight at the zero distance.
      const zero = 9.81 * d.zero / (2 * d.v * d.v) * 1.08;
      for (let k = 0; k < d.pellets; k++) {
        const a = gauss() * spread, b = gauss() * spread + zero;
        let dx = fx + rx * a + ux * b, dy = fy + uy * b, dz = fz + rz * a + uz * b; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
        const rd = this.spawn(ex + dx * 0.6, ey + dy * 0.6, ez + dz * 0.6, dx, dy, dz, mv, d.drag, d.dmg, 0);
        if (d.av) rd.av = 0;                                                          // counts the walls and men it has gone through
        if (d.xbow) { rd.xb = d.base ? d.base.id : d.id; rd.age = -2; }             // a bolt: it flies for longer than a bullet
        if (d.gl) { rd.gl = d.gl; rd.pen = 1; }                                       // a grenade: it goes off where it strikes, never through
      }
      const st = (p.stance === 2 ? 0.45 : p.stance === 1 ? 0.75 : 1) * bp, kickUp = d.rec * (this.recK || 1) * (0.75 + Math.random() * 0.5) * st * (0.6 + 0.4 * (1 - this.ads)) * Math.PI / 180;
      const pp = p.pitch; p.pitch = Math.min(1.5, p.pitch + kickUp); p.yaw += (Math.random() - 0.5) * kickUp * 0.4;
      // (only what the kick actually moved is taken back: looking straight up, nothing is)
      this.recover += (p.pitch - pp) * 0.78; this.kick = 1; this.bloom += d.mode === 'auto' ? d.hip * 0.06 : 0;
      const mz = d.model.muzzle + 0.25, side = 0.14 * (1 - this.ads), drop = 0.13 * (1 - this.ads) + 0.02;
      if (!sup && !d.noFlash) this.fx.flash = { x: ex + fx * mz + rx * side - ux * drop, y: ey + fy * mz - uy * drop, z: ez + fz * mz + rz * side - uz * drop, t: 0.05 };
    }

    // owner: 0 = the player, 1 = the militia
    // owner: 0 = you, 1 = fired at you, 2 = one armed man at another (fac = the shooter's side, by = the shooter).
    spawn(x, y, z, dx, dy, dz, v, drag, dmg, owner, fac, by) { const b = { x, y, z, vx: dx * v, vy: dy * v, vz: dz * v, drag, dmg, age: 0, owner, fac: fac | 0, by }; this.bullets.push(b); return b; }
    // Throw a knife where you are looking: silent, and a man who has not seen you dies without a sound.
    throwKnife(p) {
      const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), cp = Math.cos(p.pitch), sp = Math.sin(p.pitch), fx = sy * cp, fy = sp + 0.03, fz = -cy * cp;
      const b = this.spawn(p.x + fx * 0.5, p.eyeY() - 0.1, p.z + fz * 0.5, fx, fy, fz, 32, 0.15, 55, 0); b.knife = true; this.knifeT = 0.4;
    }

    updateBullets(dt) {
      const w = this.world, B = this.bullets, S = w.solids;
      for (let i = B.length - 1; i >= 0; i--) {
        const b = B[i]; b.age += dt;
        let left = dt, dead = b.age > 6;
        while (left > 1e-5 && !dead) {
          const v = Math.hypot(b.vx, b.vy, b.vz), h = Math.min(left, 2.5 / Math.max(v, 1)); left -= h;
          const nx = b.x + b.vx * h, ny = b.y + b.vy * h, nz = b.z + b.vz * h;
          let t = 2, kind = 0, tSolid = -1, oSolid = -1, mat = 0;
          // ground and water
          const gh = w.heightAt(nx, nz), wl = w.waterAt(nx, nz);
          if (ny < gh) { t = clamp((b.y - w.heightAt(b.x, b.z)) / Math.max(1e-4, (b.y - w.heightAt(b.x, b.z)) + (gh - ny)), 0, 1); kind = 0; }
          if (wl > gh && ny < wl && b.y >= wl) { const tw = (b.y - wl) / Math.max(1e-4, b.y - ny); if (tw < t) { t = tw; kind = 1; } }
          // buildings and other solid boxes
          const bl = w.solidGrid.get(((nz / 16) | 0) * G.GW + ((nx / 16) | 0));
          if (bl) for (let q = 0; q < bl.length; q++) {
            const o = bl[q], c = S[o + 4], s = S[o + 5], ax = b.x - S[o], az = b.z - S[o + 1], bx = nx - S[o], bz = nz - S[o + 1];
            const p0 = [ax * c + az * s, b.y, -ax * s + az * c], p1 = [bx * c + bz * s, ny, -bx * s + bz * c], lo = [-S[o + 2], S[o + 6], -S[o + 3]], hi = [S[o + 2], S[o + 7], S[o + 3]];
            let t0 = 0, t1 = 1, ok = true;
            for (let a = 0; a < 3 && ok; a++) {
              const dd = p1[a] - p0[a];
              if (Math.abs(dd) < 1e-9) { if (p0[a] < lo[a] || p0[a] > hi[a]) ok = false; }
              else { let u0 = (lo[a] - p0[a]) / dd, u1 = (hi[a] - p0[a]) / dd; if (u0 > u1) { const tt = u0; u0 = u1; u1 = tt; } if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1; if (t0 > t1) ok = false; }
            }
            if (ok && t0 < t) { t = t0; kind = 2; tSolid = t0; oSolid = o; mat = -1; }
          }
          // vehicles stop bullets, and take damage from them
          const DY = w.dyn; let veh = null, tVeh = 9;
          if (DY) for (let o = 0; o < DY.length; o += 8) {
            if (Math.abs(DY[o] - nx) > 7 || Math.abs(DY[o + 1] - nz) > 7 || (b.owner === 0 && w.dynRef[o >> 3] === this.driving) || (b.noV && w.dynRef[o >> 3] === b.noV)) continue;
            const tb = segBox(DY, o, b.x, b.y, b.z, nx, ny, nz);
            if (tb < t) { t = tb; kind = 2; veh = w.dynRef[o >> 3]; tVeh = tb; mat = 9; }
          }
          // rocks, just as they are drawn, and tree trunks
          if (this.chunks) { const tr = this.chunks.rockRay(b.x, b.y, b.z, nx, ny, nz); if (tr < t) { t = tr; kind = 2; mat = 6; } }
          const col = this.chunks && this.chunks.trunksAt(nx, nz);
          if (col) for (let q = 0; q < col.length; q += 4) {
            const r = col[q + 2], ox = b.x - col[q], oz = b.z - col[q + 1], dx = nx - b.x, dz = nz - b.z, A = dx * dx + dz * dz, Bq = 2 * (ox * dx + oz * dz), Cq = ox * ox + oz * oz - r * r, disc = Bq * Bq - 4 * A * Cq;
            if (disc < 0 || A < 1e-9) continue;
            const tc = (-Bq - Math.sqrt(disc)) / (2 * A); if (tc < 0 || tc > 1 || tc >= t) continue;
            const yy = b.y + (ny - b.y) * tc, top = w.heightAt(col[q], col[q + 1]) + r * 23;
            if (yy < top) { t = tc; kind = 2; mat = 2; }
          }
          // people: the militia for your bullets, you for theirs
          let who = null, head = false;
          const M = this.militia, P = this.playerRef;
          if (b.owner === 0 && M) {
            for (const e of M.list) {
              if (e.shut || e.hide || (e.riding && !e.gunner && !e.exposed) || Math.abs(e.x - nx) > 4 || Math.abs(e.z - nz) > 4) continue;
              // A man on the ground (wounded and crawling, or dead) is hit where he lies, not as a standing shape.
              if (!e.alive || (e.lieK || 0) > 0.5) { if (e.alive || (e.deadT >= 1 && !e.sunk && e !== M.carried)) { const lh = lyingHit(b.x, b.y, b.z, nx, ny, nz, e); if (lh && lh.t < t) { t = lh.t; who = e; head = lh.head; } } continue; }
              if (Math.abs(ny - e.y - 1.2) < 3) e.supT = Math.max(e.supT || 0, b.pid === undefined ? this.supD || 1.6 : 1.6);            // a round cracking past keeps their head down
              const tc = cyl(b.x, b.z, nx, nz, e.x, e.z, 0.34); if (tc < 0 || tc >= t) continue;
              const yy = b.y + (ny - b.y) * tc; const top = e.y + (e.ht || 1.8); if (yy < e.y || yy > top) continue;
              t = tc; who = e; head = yy > top - 0.3;
            }
            // animals and villagers stop a round too
            if (this.life) { const lh = this.life.ray(b.x, b.y, b.z, nx, ny, nz, t); if (lh) { b.end = [lh.o.x, lh.o.y + 0.2, lh.o.z]; t = lh.t; who = null; this.life.hit(lh.o, b.dmg, P); this.ev.push({ t: 'hit', kind: 3, x: lh.o.x, y: lh.o.y + 0.8, z: lh.o.z }); dead = true; break; } }
          } else if (b.owner >= 1 && P && !P.dead) {
            const Hh = this.heliRef;
            if (Hh && !Hh.dead) {
              // you are in a helicopter: rounds fired at you hit the airframe
              const R2 = 2.4 * Hh.K.scale, cx = Hh.x, cy2 = Hh.y + 1, cz = Hh.z, mx = (b.x + nx) / 2 - cx, my = (b.y + ny) / 2 - cy2, mz = (b.z + nz) / 2 - cz;
              if (mx * mx + my * my + mz * mz < R2 * R2) { if (this.onHeliHit) this.onHeliHit(b.dmg, b.by); dead = true; break; }
            } else {
              const tc = cyl(b.x, b.z, nx, nz, P.x, P.z, 0.33);
              if (tc >= 0 && tc < t) { const yy = b.y + (ny - b.y) * tc; if (yy >= P.y && yy <= P.y + P.eye + 0.15) { t = tc; who = P; } }
            }
          }
          // a round from one side of a firefight can hit anyone on the other side
          if (b.owner === 2 && M) for (const e of M.list) {
            if (!e.alive || e.shut || e === b.by || (e.fac | 0) === b.fac || (e.riding && !e.gunner && !e.exposed) || Math.abs(e.x - nx) > 4 || Math.abs(e.z - nz) > 4) continue;
            if ((e.lieK || 0) > 0.5) { const lh = lyingHit(b.x, b.y, b.z, nx, ny, nz, e); if (lh && lh.t < t) { t = lh.t; who = e; head = lh.head; } continue; }
            const tc = cyl(b.x, b.z, nx, nz, e.x, e.z, 0.34); if (tc < 0 || tc >= t) continue;
            const yy = b.y + (ny - b.y) * tc, top = e.y + (e.ht || 1.8); if (yy < e.y || yy > top) continue;
            t = tc; who = e; head = yy > top - 0.3;
          }
          if (who) {
            b.end = [who.x, who.y + 0.25, who.z, who];
            // a body takes the round: it stops there
            if (who !== P && !who.alive) { this.fx.puff(b.x + (nx - b.x) * t, b.y + (ny - b.y) * t, b.z + (nz - b.z) * t, 5, 0.6); this.ev.push({ t: 'hit', kind: 0, x: who.x, y: who.y + 0.3, z: who.z }); dead = true; break; }
            if (b.owner === 2 && who !== P) { M.hit(who, b.dmg, head, b.by || b, b.y + (ny - b.y) * t, false, b.by || b); dead = true; break; }
            if (b.owner === 0) {
              const unaware = (b.knife || b.xb) && who !== P && (who.state === 'post' || who.state === 'patrol' || who.state === 'routine' || who.state === 'follow' || who.state === 'return' || (who.state !== 'combat' && !(who.vis > 0)));
              if (unaware) { M.hit(who, 999, false, P, b.y + (ny - b.y) * t, true); M.silentKills++; }
              else if (b.xb) {
                // a bolt that is enough to kill drops him without a sound; one that is not, he feels (a vest takes some of it)
                const dm = b.dmg * (who.vest ? (who.vest === 2 ? 0.45 : 0.65) : 1), kill = head || dm >= who.hp;
                M.hit(who, kill ? 999 : dm, head, P, b.y + (ny - b.y) * t, kill); if (kill) M.silentKills++;
              } else M.hit(who, b.dmg, head, P, b.y + (ny - b.y) * t); this.hitsOnEnemy++; if (head) this.headshots++;
              // Tell the HUD: a hit, a head hit, a kill, or the target going down.
              const mk = this.mark || (this.mark = { head: false, kill: false, target: false }); mk.head = mk.head || head; if (!who.alive) { mk.kill = true; mk.target = mk.target || who.kind === 1; }
              this.ev.push({ t: 'hit', kind: 3, x: who.x, y: who.y + 1.2, z: who.z });
              // the .50 goes on through him
              if (b.av !== undefined && b.av < 3) { b.av++; b.dmg *= 0.7; b.end = null; b.x += b.vx * h * t + b.vx / v * 0.8; b.y += b.vy * h * t + b.vy / v * 0.8; b.z += b.vz * h * t + b.vz / v * 0.8; continue; }
            }
            else if (this.onPlayerHit) { const s = b.by; this.onPlayerHit(b.dmg, b.x - b.vx, b.z - b.vz, s ? { kind: s.sniper ? 'sniper' : s.fac ? 'rival' : s.gunner ? 'mg' : s.officer ? 'officer' : s.kind ? 'target' : 'militia', x: s.x, z: s.z } : null, b); }
            dead = true; break;
          }
          if (t <= 1) {
            const hx = b.x + (nx - b.x) * t, hy = b.y + (ny - b.y) * t, hz = b.z + (nz - b.z) * t; b.end = [hx - b.vx * 0.004, hy, hz - b.vz * 0.004];
            b.endKind = veh ? 9 : kind;                                    // (a bolt in water or a moving vehicle is lost)
            if (b.xb) { b.end = [hx - b.vx * 0.0012, hy - b.vy * 0.0012, hz - b.vz * 0.0012]; if (kind !== 1) this.fx.puff(hx, hy, hz, 0, 0.5); else this.fx.puff(hx, hy + 0.05, hz, 1, 1); }
            else { this.fx.puff(hx, hy + 0.05, hz, kind === 1 ? 1 : 0, kind === 1 ? 1.6 : 1.1); if (kind === 2) this.fx.puff(hx, hy, hz, 2, 1); }
            if (veh && t === tVeh && this.vehicles) this.vehicles.damage(veh, b.dmg, b.owner === 0 ? this.playerRef : b.by || null, b.age, hx, hy, hz, b.av !== undefined);
            // Glass, lamps, bottles, crates and fence panels take the hit and may break.
            if (t === tSolid && w.propOf) { const pr = w.propOf.get(oSolid); if (pr && !pr.gone) G.hitProp(w, pr, b.dmg, hx, hy, hz); }
            this.lastHit = { x: hx, y: hy, z: hz, kind }; this.hits++; this.ev.push({ t: 'hit', kind, x: hx, y: hy, z: hz, m: kind !== 2 ? 0 : mat === -1 ? (w.smat ? w.smat[oSolid >> 3] : 4) : mat });
            // and on through a thin wall, slower, out of the far side of it
            // Any round goes through thin wood, a fence panel, a wooden door or a pane of glass, with less behind it.
            if (!b.xb && !b.knife && !(b.pen > 0) && t === tSolid && !veh && w.sflag && (w.sflag[oSolid >> 3] & 7)) { const k = through(S, oSolid, b), gl = w.sflag[oSolid >> 3] & 1; if (k < (gl ? 0.3 : 0.22)) { b.pen = 1; b.dmg *= gl ? 0.85 : 0.6; b.end = null; b.x = hx + b.vx / v * (k + 0.03); b.y = hy + b.vy / v * (k + 0.03); b.z = hz + b.vz / v * (k + 0.03); continue; } }
            // A car door or a truck's side stops some rounds; others come through to whoever is sitting behind it.
            // 0.13.2: where it went in decides it: through the glass always, a door now and then, the engine block never;
            // and only whoever sits in the line of it is hit.
            const zn = veh && t === tVeh && this.vehicles && this.vehicles.zoneOf ? this.vehicles.zoneOf(veh, hx, hy, hz) : null;
            const passK = zn === 'glass' ? 1 : zn === 'door' ? (veh.doorOut ? 0.7 : 0.35) : zn === 'body' ? 0.12 : 0;
            if (veh && t === tVeh && !veh.def.armour && !veh.burnt && !(b.pen > 0) && !b.xb && !b.knife && Math.random() < passK) {
              b.pen = 1; const seats = veh.def.model.seats || [veh.def.seat], vv = Math.hypot(b.vx, b.vz) || 1, ux = b.vx / vv, uz = b.vz / vv; let best = null, bd = 0.75;
              this.vehicles.basis(veh);
              if (b.owner === 0 && M) (veh.crew || []).forEach((e, i) => {
                if (!e.alive || e.exposed || i >= seats.length) return; const q = seats[i], sx = veh.x + veh.r[0] * q[0] + veh.f[0] * q[1], sz = veh.z + veh.r[2] * q[0] + veh.f[2] * q[1];
                const ax = sx - hx, az = sz - hz, along = ax * ux + az * uz, off = Math.abs(ax * uz - az * ux); if (along > -0.2 && along < 3 && off < bd) { bd = off; best = e; }
              });
              if (best) { const e = best; M.hit(e, b.dmg * (zn === 'glass' ? 0.85 : 0.55), zn === 'glass' && Math.random() < 0.3, P, e.y + 1); this.ev.push({ t: 'hit', kind: 3, x: e.x, y: e.y + 1, z: e.z }); this.hitsOnEnemy++; }
            }
            if (b.av !== undefined && b.av < 3 && t === tSolid && !veh) { const k = through(S, oSolid, b); if (k < 0.7) { b.av++; b.dmg *= 0.75; b.end = null; b.x = hx + b.vx / v * (k + 0.03); b.y = hy + b.vy / v * (k + 0.03); b.z = hz + b.vz / v * (k + 0.03); this.fx.puff(b.x, b.y, b.z, 0, 1); continue; } }
            dead = true; break;
          }
          b.x = nx; b.y = ny; b.z = nz;
          // An enemy round passing close by cracks in your ear.
          if (b.owner >= 1 && !b.wz && P && Math.abs(nx - P.x) < 3.5 && Math.abs(nz - P.z) < 3.5 && Math.abs(ny - P.y - 1.2) < 3) { b.wz = true; this.ev.push({ t: 'whiz', a: Math.atan2(-b.vx, b.vz), v: Math.hypot(b.vx, b.vy, b.vz), dmg: b.dmg, side: Math.max(-1, Math.min(1, ((nx - P.x) * Math.cos(P.yaw) + (nz - P.z) * Math.sin(P.yaw)) / 2)) }); }
          b.vy -= 9.81 * h; const k = 1 - b.drag * h; b.vx *= k; b.vy *= k; b.vz *= k;
          b.vx += G.wind.x * G.wind.s * 0.45 * h; b.vz += G.wind.z * G.wind.s * 0.45 * h;                // the wind carries it: about half a metre at 300 m in a stiff breeze
          if (nx < 2 || nz < 2 || nx > G.WORLD - 2 || nz > G.WORLD - 2) dead = true;
        }
        if (dead) {
          if (b.knife && b.end) this.ev.push({ t: 'knife', x: b.end[0], y: b.end[1], z: b.end[2], who: b.end[3] || null });
          // a bolt stays where it struck, pointing the way it flew, until you take it back
          if (b.xb && b.end && b.endKind !== 1 && b.endKind !== 9) { const v = Math.hypot(b.vx, b.vy, b.vz) || 1; this.ev.push({ t: 'xbolt', id: b.xb, x: b.end[0], y: b.end[1], z: b.end[2], who: b.end[3] || null, dir: [b.vx / v, b.vy / v, b.vz / v] }); }
          if (b.gl && b.end) this.ev.push({ t: 'gl', x: b.end[0], y: b.end[1], z: b.end[2], R: b.gl, dmg: b.dmg });
          B.splice(i, 1);
        }
      }
    }

    // The lit mark in a dot sight, a holographic sight or a low-power optic. As in a real one it stays on the spot the
    // rounds will go to, however the gun heaves or kicks round it, and is there only while that spot is inside the glass.
    // Sized in whole picture lines, so it is never too small to see.
    reticle(R, m, gp, mb) {
      const c = R.cam, q = [0, 0, 0], rt = m.reticle, r = c.right, u = c.up, f = c.fwd, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      gp(0, m.sightY, rt.z, q); const w = [q[0] - c.x, q[1] - c.y, q[2] - c.z], t = dot(w, f) - 0.002, lx = Math.abs(dot(w, r)), ly = Math.abs(dot(w, u));
      if (t < 0.1 || lx > rt.rx || ly > rt.ry) return;
      const H = R.canvas ? R.canvas.height : 360, px = t * 2 * Math.tan(27 * Math.PI / 180) / H, k = Math.max(1, Math.round(H / 360)), o = [0, 0, 0];
      // a flat patch facing you: centre (x, y) and half size, all in picture lines
      const P = (x, y, hx, hy, g) => {
        const V = (sx, sy) => { const a = (x + sx * hx) * px, b = (y + sy * hy) * px; if (Math.abs(a) > rt.rx + lx || Math.abs(b) > rt.ry + ly) return null; for (let i = 0; i < 3; i++) o[i] = (i === 0 ? c.x : i === 1 ? c.y : c.z) + f[i] * t + r[i] * a + u[i] * b; return [o[0], o[1], o[2]]; };
        const A = V(-1, -1), B = V(1, -1), C = V(1, 1), D = V(-1, 1); if (!A || !B || !C || !D) return;
        for (const v of [A, B, C, A, C, D]) mb.v(v[0], v[1], v[2], 255, g, g * 0.6, 255);
      };
      if (rt.k === 'dot') { P(0, 0, 2.05 * k, 1.05 * k, 30); P(0, 0, 1.05 * k, 2.05 * k, 30); return; }
      P(0, 0, 1.05 * k, 1.05 * k, 30);
      if (rt.k === 'holo') {
        const rad = 11 * k; for (let i = 0; i < 40; i++) { const a = (i + 0.5) / 40 * Math.PI * 2; P(Math.cos(a) * rad, Math.sin(a) * rad, 0.8 * k, 0.8 * k, 40); }
        for (const s of [-1, 1]) { P(s * (rad + 3 * k), 0, 2.5 * k, 1.05 * k, 40); P(0, s * (rad + 3 * k), 1.05 * k, 2.5 * k, 40); }
      } else {
        // a cross with an open middle, and two short marks below for a long shot
        for (const s of [-1, 1]) P(s * 13 * k, 0, 7 * k, 1.05 * k, 40);
        P(0, -14 * k, 1.05 * k, 8 * k, 40); P(0, -11 * k, 3 * k, 0.6 * k, 40); P(0, -18 * k, 3 * k, 0.6 * k, 40);
      }
    }
    // First-person view: the gun with its moving parts, both hands and sleeves, spent cases and the flash,
    // drawn over the world with its own depth.
    draw(R, p) {
      const s = this.slot; if (!s || p.fly || this.scoped() || this.away > 0.97) { this.ejectQ.length = 0; return; }
      const d = s.def, m = d.model, cam = R.cam, a = sm(0, 1, this.ads), sw = this.swT > 0 ? Math.sin(Math.min(1, this.swT / 0.5) * Math.PI) : 0, rk = sm(0, 1, this.rk);
      let ox = lerp(m.pistol ? 0.11 : 0.15, 0, a), oy = lerp(m.pistol ? -0.125 : -0.165, -m.sightY, a), oz = lerp(m.pistol ? 0.44 : 0.4, m.eyeZ || (m.pistol ? 0.4 : 0.3), a);
      const kv = this.knife > 0 ? Math.sin(Math.PI * Math.min(1, 1 - this.knife / 0.75)) : 0;          // the gun dips out of the way of a knife stroke
      oy -= this.low * 0.13 + sw * 0.32 - rk * 0.035 + kv * 0.14; ox += this.low * -0.03 + p.roll * 0.3 * (1 - a) - rk * 0.04; oz -= this.kick * 0.045;
      oy += p.bobY * 0.35 * (1 - a * 0.8) * (G.settings.bob === undefined ? 1 : G.settings.bob);
      // a pistol comes up from the holster on your right hip; anything put away drops right out of view
      if (m.pistol) { ox += sw * 0.16; oy -= sw * 0.06; }
      const aw = sm(0, 1, this.away); oy -= aw * 0.5; oz -= aw * 0.08; ox += aw * 0.05;
      // breathing hard: the muzzle rises and falls with each breath
      const br = this.breath, bw = Math.sin(this.clk * (1.6 + br * 2.2)); oy += bw * 0.011 * br * (1 - a * 0.5); ox += Math.cos(this.clk * 1.1) * 0.005 * br;
      // inspecting: turned toward you and rolled over to look at the side
      const iv = sm(0, 1, this.insp), wob = Math.sin(this.clk * 1.3) * 0.12 * iv; ox -= iv * 0.07; oy += iv * 0.03; oz -= iv * 0.05;
      const tilt = this.low * 0.55 - rk * (m.pistol ? 0.3 : 0.2) + sw * 0.6 - this.kick * 0.07 + aw * 0.9 + iv * (0.25 + wob) + bw * 0.012 * br, roll = rk * (m.pistol ? 0.5 : 0.38) + iv * 0.95 + (m.pistol ? sw * 0.5 : 0);
      const r0 = cam.right, u0 = cam.up, f0 = cam.fwd, ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll);
      const f = [f0[0] * ct - u0[0] * st, f0[1] * ct - u0[1] * st, f0[2] * ct - u0[2] * st], u1 = [u0[0] * ct + f0[0] * st, u0[1] * ct + f0[1] * st, u0[2] * ct + f0[2] * st];
      const r = [r0[0] * cr - u1[0] * sr, r0[1] * cr - u1[1] * sr, r0[2] * cr - u1[2] * sr], u = [u1[0] * cr + r0[0] * sr, u1[1] * cr + r0[1] * sr, u1[2] * cr + r0[2] * sr];
      const O = [cam.x + r0[0] * ox + u0[0] * oy + f0[0] * oz, cam.y + r0[1] * ox + u0[1] * oy + f0[1] * oz, cam.z + r0[2] * ox + u0[2] * oy + f0[2] * oz];
      const mb = this.mb; mb.n = 0;
      const gp = (x, y, z, o) => { o[0] = O[0] + r[0] * x + u[0] * y + f[0] * z; o[1] = O[1] + r[1] * x + u[1] * y + f[1] * z; o[2] = O[2] + r[2] * x + u[2] * y + f[2] * z; return o; };
      const q = [0, 0, 0], put = (P, x, y, z) => { gp(x, y, z, q); P.emit(mb, q[0], q[1], q[2], r, u, f); };
      const ramp = (x, a0, a1) => clamp((x - a0) / (a1 - a0), 0, 1), mix = (o, b, t) => { o[0] += (b[0] - o[0]) * t; o[1] += (b[1] - o[1]) * t; o[2] += (b[2] - o[2]) * t; };

      // ---- where the moving parts and the hands are in their cycle
      const bk = m.boltKind, T = m.boltT || 0, cyc = this.cool > 0 ? 1 - this.cool / (60 / d.rpm) : 1, rel = this.reload > 0, ru = rel ? clamp(1 - this.reload / this.reloadDur, 0, 1) : 0;
      let bolt = 0, lift = 0, magK = 0, magHide = false, open = 0, shell = false, hrK = 0;
      const hl = [m.support[0], m.support[1], m.support[2]], POUCH = [-0.04, -0.36, 0.04];
      if ((bk === 'slide' || bk === 'handle') && m.recip) bolt = this.shotT < 0.03 ? this.shotT / 0.03 : Math.max(0, 1 - (this.shotT - 0.03) / 0.07);
      if (bk === 'slide' && s.mag === 0 && !rel) bolt = 1;                       // empty: the slide stays back
      if (bk === 'pump' && !rel) bolt = ramp(cyc, 0.1, 0.3) - ramp(cyc, 0.32, 0.52);
      if (bk === 'boltact' && !rel) { lift = ramp(cyc, 0.1, 0.22) - ramp(cyc, 0.7, 0.82); bolt = ramp(cyc, 0.22, 0.4) - ramp(cyc, 0.5, 0.7); hrK = ramp(cyc, 0.02, 0.1) - ramp(cyc, 0.84, 0.94); }
      if (rel) {
        if (d.shells) {
          // one round at a time: the hand comes up from the pouch with it, pushes it home, goes back for the next
          mix(hl, POUCH, 1); mix(hl, m.magPos, ramp(ru, 0.1, 0.5) - ramp(ru, 0.76, 1)); shell = ru < 0.6; if (m.auxKind === 'cyl') open = 1;
        } else if (bk === 'break') {
          open = ramp(ru, 0.04, 0.16) - ramp(ru, 0.84, 0.96);
          mix(hl, POUCH, ramp(ru, 0.14, 0.22) - ramp(ru, 0.8, 0.9)); mix(hl, m.magPos, (ramp(ru, 0.26, 0.36) - ramp(ru, 0.44, 0.5)) + (ramp(ru, 0.54, 0.64) - ramp(ru, 0.72, 0.78)));
          shell = (ru > 0.22 && ru < 0.4) || (ru > 0.5 && ru < 0.68);
        } else {
          magK = ramp(ru, 0.14, 0.27) - ramp(ru, 0.5, 0.7); magHide = ru > 0.27 && ru < 0.5;
          const md = m.magDir, mp = m.magPos, k = magK * 0.3;
          mix(hl, [mp[0] + md[0] * k, mp[1] + md[1] * k, mp[2] + md[2] * k], ramp(ru, 0.03, 0.13) - ramp(ru, 0.74, 0.8));
          if (bk === 'slide') bolt = this.wasEmpty && ru < 0.9 ? 1 : 0;           // released once the fresh magazine is in
          else if (bk === 'boltact') { lift = ramp(ru, 0.8, 0.84) - ramp(ru, 0.94, 0.98); bolt = ramp(ru, 0.84, 0.88) - ramp(ru, 0.9, 0.94); hrK = ramp(ru, 0.76, 0.8) - ramp(ru, 0.97, 1); }
          else if (m.boltPos) { bolt = ramp(ru, 0.85, 0.895) - ramp(ru, 0.895, 0.94); mix(hl, [m.boltPos[0], m.boltPos[1] - 0.012, m.boltPos[2] - bolt * T], ramp(ru, 0.78, 0.85) - ramp(ru, 0.95, 1)); }
        }
      } else if (bk === 'pump') hl[2] -= bolt * T;

      // ---- the gun
      put(m.body, 0, 0, 0); if (m.optic) put(m.optic, 0, 0, 0); if (m.att) put(m.att, 0, 0, 0);
      if (m.bolt) {
        if (bk === 'break') {
          const an = open * 0.5, c2 = Math.cos(an), s2 = Math.sin(an), hy = m.hinge[0], hz = m.hinge[1];
          const f2 = [f[0] * c2 - u[0] * s2, f[1] * c2 - u[1] * s2, f[2] * c2 - u[2] * s2], u2 = [u[0] * c2 + f[0] * s2, u[1] * c2 + f[1] * s2, u[2] * c2 + f[2] * s2];
          gp(0, hy, hz, q); m.bolt.emit(mb, q[0] - u2[0] * hy - f2[0] * hz, q[1] - u2[1] * hy - f2[1] * hz, q[2] - u2[2] * hy - f2[2] * hz, r, u2, f2);
        } else if (bk === 'boltact') {
          const an = lift * 1.05, c2 = Math.cos(an), s2 = Math.sin(an), r2 = [r[0] * c2 + u[0] * s2, r[1] * c2 + u[1] * s2, r[2] * c2 + u[2] * s2], u2 = [u[0] * c2 - r[0] * s2, u[1] * c2 - r[1] * s2, u[2] * c2 - r[2] * s2];
          gp(0, 0.055, -bolt * T, q); m.bolt.emit(mb, q[0] - u2[0] * 0.055, q[1] - u2[1] * 0.055, q[2] - u2[2] * 0.055, r2, u2, f);
        } else put(m.bolt, 0, 0, -bolt * T);
      }
      if (m.mag && !magHide) { const md = m.magDir, k = magK * 0.3; put(m.mag, md[0] * k, md[1] * k, md[2] * k); if (m.magX) put(m.magX, md[0] * k, md[1] * k, md[2] * k); }
      if (m.aux) put(m.aux, -0.046 * open, -0.014 * open, 0);
      // a crossbow: the string drawn back once it is cocked (early in the reload), the bolt in its groove once laid there
      if (bk === 'xbow') { const loaded = s.mag > 0 || (rel && ru > 0.55); put(loaded || (rel && ru > 0.3) ? m.cock : m.rest, 0, 0, 0); if (loaded) put(m.arrow, 0, 0, 0); }
      if (s.sup && m.sup) put(m.sup, 0, m.by, m.muzzle);
      if (!s.sup && !d.noFlash && this.shotT < 0.04 && !rel) {
        const an = (this.shots * 2.4) % 6.283, c2 = Math.cos(an), s2 = Math.sin(an), k = m.pistol ? 0.7 : d.group === 'Shotguns' ? 1.35 : 1;
        gp(0, m.by, m.muzzle, q);
        G.MUZZLE_FLASH.emit(mb, q[0], q[1], q[2], [(r[0] * c2 + u[0] * s2) * k, (r[1] * c2 + u[1] * s2) * k, (r[2] * c2 + u[2] * s2) * k], [(u[0] * c2 - r[0] * s2) * k, (u[1] * c2 - r[1] * s2) * k, (u[2] * c2 - r[2] * s2) * k], [f[0] * k, f[1] * k, f[2] * k]);
      }

      // ---- hands, and the arms that follow them back to the shoulders
      const hr = hrK ? [hrK * 0.046, hrK * (0.084 + lift * 0.035), hrK * (-0.085 - bolt * T)] : [0, 0, 0];
      const knifing = this.knife > 0;
      if (!knifing) put(G.HAND_R, hr[0], hr[1], hr[2]); if (!this.freeL) put(m.handL, hl[0], hl[1], hl[2]);
      if (shell) put(G.CASES[m.shell], hl[0], hl[1] + 0.012, hl[2] + 0.01);
      const S = [0, 0, 0], W = [0, 0, 0], E = [0, 0, 0], pole = [0, 0, 0], Fg = G.Figure;
      if (knifing) {
        // The knife: the right hand comes off the gun, drives the blade forward and low, and comes back.
        const u = 1 - this.knife / 0.75, k = Math.sin(Math.PI * Math.min(1, u / 0.7)), C = (a, b) => a + (b - a) * k;
        const hx = C(0.2, 0.03), hy = C(-0.27, -0.12), hz = C(0.24, 0.52), pitch = C(0.9, 0.05), yawk = C(-0.5, 0.05);
        const cp = Math.cos(pitch), sp = Math.sin(pitch), cy2 = Math.cos(yawk), sy2 = Math.sin(yawk);
        const bf = [f0[0] * cp * cy2 + u0[0] * sp + r0[0] * sy2 * cp, f0[1] * cp * cy2 + u0[1] * sp + r0[1] * sy2 * cp, f0[2] * cp * cy2 + u0[2] * sp + r0[2] * sy2 * cp];
        const bl = Math.hypot(bf[0], bf[1], bf[2]); bf[0] /= bl; bf[1] /= bl; bf[2] /= bl;
        const bu = [u0[0] - bf[0] * (u0[0] * bf[0] + u0[1] * bf[1] + u0[2] * bf[2]), u0[1] - bf[1] * (u0[0] * bf[0] + u0[1] * bf[1] + u0[2] * bf[2]), u0[2] - bf[2] * (u0[0] * bf[0] + u0[1] * bf[1] + u0[2] * bf[2])], ul = Math.hypot(bu[0], bu[1], bu[2]) || 1; bu[0] /= ul; bu[1] /= ul; bu[2] /= ul;
        const br = [bu[1] * bf[2] - bu[2] * bf[1], bu[2] * bf[0] - bu[0] * bf[2], bu[0] * bf[1] - bu[1] * bf[0]];
        const H = [cam.x + r0[0] * hx + u0[0] * hy + f0[0] * hz, cam.y + r0[1] * hx + u0[1] * hy + f0[1] * hz, cam.z + r0[2] * hx + u0[2] * hy + f0[2] * hz];
        G.KNIFE.emit(mb, H[0], H[1], H[2], br, bu, bf); G.HAND_R.emit(mb, H[0] - bf[0] * 0.02, H[1] - bf[1] * 0.02, H[2] - bf[2] * 0.02, br, bu, bf);
        const Sx = [cam.x + r0[0] * 0.2 - u0[0] * 0.27 - f0[0] * 0.04, cam.y + r0[1] * 0.2 - u0[1] * 0.27 - f0[1] * 0.04, cam.z + r0[2] * 0.2 - u0[2] * 0.27 - f0[2] * 0.04], Wx = [H[0] - bf[0] * 0.08, H[1] - bf[1] * 0.08, H[2] - bf[2] * 0.08];
        const pl = [r0[0] * 0.65 - u0[0] - f0[0] * 0.2, r0[1] * 0.65 - u0[1] - f0[1] * 0.2, r0[2] * 0.65 - u0[2] - f0[2] * 0.2], Ex = [0, 0, 0];
        G.Figure.ik(Sx, Wx, pl, 0.3, 0.27, true, Ex); G.Figure.bone(mb, G.ARM_U, Sx, Ex, f0, u0, 0.3, 1); G.Figure.bone(mb, G.ARM_FR, Ex, Wx, bu, f0, 0.27, 1);
      }
      for (const sd of (knifing ? [-1] : [1, -1]).filter(q => q > 0 || !this.freeL)) {
        const wr = sd > 0 ? G.HAND_R_WRIST : G.HAND_L_WRIST, h = sd > 0 ? hr : hl;
        gp(h[0] + wr[0], h[1] + wr[1], h[2] + wr[2], W);
        for (let i = 0; i < 3; i++) { S[i] = (i === 0 ? cam.x : i === 1 ? cam.y : cam.z) + r0[i] * sd * 0.2 - u0[i] * 0.27 - f0[i] * (sd > 0 ? 0.04 : 0); pole[i] = r0[i] * sd * 0.65 - u0[i] - f0[i] * 0.2; }
        Fg.ik(S, W, pole, 0.3, 0.27, true, E);
        Fg.bone(mb, G.ARM_U, S, E, f0, u0, 0.3, 1); Fg.bone(mb, sd > 0 ? G.ARM_FR : G.ARM_FL, E, W, u, f0, 0.27, 1);
      }

      // ---- spent cases: thrown from the port, then tumbling in front of you
      for (const e of this.ejectQ) for (let i = 0; i < e[1]; i++) {
        gp(m.port[0], m.port[1], m.port[2], q); const x = q[0] - cam.x, y = q[1] - cam.y, z = q[2] - cam.z, pd = m.portDir, j = () => 0.75 + Math.random() * 0.5;
        if (this.cases.length < 24) this.cases.push({ t: e[0], x: x * r0[0] + y * r0[1] + z * r0[2], y: x * u0[0] + y * u0[1] + z * u0[2], z: x * f0[0] + y * f0[1] + z * f0[2], vx: pd[0] * j(), vy: pd[1] * j() + i * 0.3, vz: pd[2] * j(), age: -i * 0.03, sp: 14 + Math.random() * 16 });
      }
      this.ejectQ.length = 0;
      for (const c of this.cases) {
        if (c.age < 0) continue;
        const an = c.age * c.sp, c2 = Math.cos(an), s2 = Math.sin(an);
        G.CASES[c.t].emit(mb, cam.x + r0[0] * c.x + u0[0] * c.y + f0[0] * c.z, cam.y + r0[1] * c.x + u0[1] * c.y + f0[1] * c.z, cam.z + r0[2] * c.x + u0[2] * c.y + f0[2] * c.z,
          r0, [u0[0] * c2 + f0[0] * s2, u0[1] * c2 + f0[1] * s2, u0[2] * c2 + f0[2] * s2], [f0[0] * c2 - u0[0] * s2, f0[1] * c2 - u0[1] * s2, f0[2] * c2 - u0[2] * s2]);
      }
      if (m.reticle && a > 0.5) this.reticle(R, m, gp, mb);
      // Shouldered, the stock runs back under your cheek: leave out what lies nearest the eye so it does not fill the view.
      R.viewBegin(54, m.pistol ? 0.03 : lerp(0.03, 0.2, a * a)); R.dyn(mb); R.viewEnd();
    }
  };
})(window.G);
