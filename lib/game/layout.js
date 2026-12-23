import { smooth, fbm } from './math.js';

// World layout. Metres. +X = east (heading 090), -Z = north (heading 000), +Y = up.
// An entity's yaw is its heading as seen from above: forward = (cos yaw, -sin yaw).
// The main airport is the one from the hero scene: runway on the Z=0 line, taxiway at Z=-62,
// apron behind it, terminal north of the apron. The landside (roads, car park, city) is further north.

export const BRAND = 'SkyWorld';
export const RUNWAY = { x0: -900, x1: 900, width: 46 };
export const TAXI_Z = -62;
export const XC = -430; // west connector: gives a 1.3 km take-off run for eastbound departures
export const XC2 = 460;
export const R_TAXI = 18;

// the player's aircraft: Stand 7, nose pointing at the runway
export const STAND = { x: -180, z: -120, yaw: -Math.PI / 2, name: 'Stand 7' };
// door and air stairs on the aircraft's port side (world +X)
export const DOOR = { x: STAND.x + 1.95, y: 2.9, z: STAND.z + 12.4 };
export const STAIRS = { x: STAND.x + 9.2, z: STAND.z + 12.4 }; // foot of the stairs
export const LINEUP = { x: XC + 40, z: 0, yaw: 0 };

// destination airport (same layout as the main airfield, without the big terminal)
export const DEST = { name: 'Harbor Isle', code: 'HIA', x: 22000, z: -2600 };
export const THRESHOLD = { x: DEST.x + RUNWAY.x0, z: DEST.z };

// player, car and bike start in the plaza north of the airport
export const SPAWN = {
  player: { x: -76, z: -308, yaw: -Math.PI / 2 },
  car: { x: -88, z: -294, yaw: -Math.PI / 2 },
  bike: { x: -64, z: -296, yaw: -Math.PI / 2 },
};

export const ROADS = [
  { x0: -1400, z0: -389, x1: 1800, z1: -371, kind: 'main' },
  { x0: -126, z0: -380, x1: -114, z1: -180, kind: 'svc' },
  { x0: -126, z0: -274, x1: 526, z1: -262, kind: 'fore' },
  { x0: 514, z0: -380, x1: 526, z1: -268, kind: 'conn' },
];
export const LOT = { x0: 10, z0: -352, x1: 430, z1: -286 };
export const PLAZA = { x0: -108, z0: -322, x1: -40, z1: -282 };
export const TERMINAL = { x0: 10, z0: -246, x1: 430, z1: -184 };
export const GATE_BOOTH = { x: -120, z: -232 };

export const SITES = [
  { ox: 0, oz: 0, terminal: true },
  { ox: DEST.x, oz: DEST.z, terminal: false },
];

const inRect = (x, z, x0, z0, x1, z1) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

export function paved(x, z, site = SITES[0]) {
  const lx = x - site.ox;
  const lz = z - site.oz;
  return (
    inRect(lx, lz, RUNWAY.x0, -33, RUNWAY.x1, 33) ||
    inRect(lx, lz, -700, -74, 400, -50) ||
    inRect(lx, lz, XC - 12, -62, XC + 12, 0) ||
    inRect(lx, lz, XC2 - 12, -62, XC2 + 12, 0) ||
    inRect(lx, lz, -320, -180, 760, -76)
  );
}
export const isPaved = (x, z) => paved(x, z, SITES[0]) || paved(x, z, SITES[1]);

// the runway of a site (local rectangle) for "am I on the runway" checks
export function onRunway(x, z, site) {
  return inRect(x - site.ox, z - site.oz, RUNWAY.x0, -RUNWAY.width / 2, RUNWAY.x1, RUNWAY.width / 2);
}

// sea along the north edge of the map; the destination sits 1.5 km from the coast
export function waterMask(x, z) {
  const coast = -4500 + 900 * fbm(x / 3500 + 11, 3.3, 3);
  return smooth((coast - z) / 260);
}
export const isWater = (x, z) => waterMask(x, z) > 0.55;

// bounds of the playable map, used by the mini map
export const MAP_BOUNDS = { x0: -1500, x1: DEST.x + 1500, z0: -4200, z1: 800 };
