// Pure helpers (no three.js) so physics and layout can be unit-tested in Node.

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const KT = 1.943844; // m/s -> knots
export const FT = 3.28084; // m -> feet

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, u) => a + (b - a) * u;
export const smooth = (u) => {
  u = clamp(u, 0, 1);
  return u * u * (3 - 2 * u);
};
export const wrapPI = (a) => {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
};
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const dampAngle = (a, b, k, dt) => a + wrapPI(b - a) * (1 - Math.exp(-k * dt));

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// smooth value noise in [0, 1]
export function vnoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

export function fbm(x, z, oct = 4) {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += vnoise(x * f, z * f) * amp;
    f *= 2;
    amp *= 0.5;
  }
  return s;
}

// compass heading in degrees (0 = north = -Z, 90 = east = +X) from a yaw (forward = (cos yaw, -sin yaw))
export const headingDeg = (yaw) => (((90 - yaw / DEG) % 360) + 360) % 360;
// compass bearing in degrees from (x, z) to (tx, tz)
export const bearingDeg = (x, z, tx, tz) => (((Math.atan2(tx - x, -(tz - z)) / DEG) % 360) + 360) % 360;
