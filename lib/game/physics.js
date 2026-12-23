import { clamp, lerp, smooth, wrapPI } from './math.js';
import { isPaved, isWater } from './layout.js';

// Arcade physics for the four ways of moving around. Pure functions of state, no rendering.
// Forward vector for every entity is (cos yaw, -sin yaw) in (x, z).

// ---- collisions -------------------------------------------------------------------------
// colliders: { x0, z0, x1, z1, h } boxes or { x, z, r, h } circles. `off: true` disables one.
const push = { nx: 0, nz: 0 };

export function pushOut(p, r, colliders, y = 0) {
  let hit = false;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.off || y > c.h) continue;
    let nx = 0;
    let nz = 0;
    let depth = 0;
    if (c.r !== undefined) {
      const dx = p.x - c.x;
      const dz = p.z - c.z;
      const d = Math.hypot(dx, dz);
      const min = r + c.r;
      if (d < min) {
        if (d > 1e-6) {
          nx = dx / d;
          nz = dz / d;
        } else nx = 1;
        depth = min - d;
      }
    } else {
      const cx = clamp(p.x, c.x0, c.x1);
      const cz = clamp(p.z, c.z0, c.z1);
      const dx = p.x - cx;
      const dz = p.z - cz;
      const d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-6) {
          nx = dx / d;
          nz = dz / d;
          depth = r - d;
        } else {
          const l = p.x - c.x0;
          const rr = c.x1 - p.x;
          const t = p.z - c.z0;
          const b = c.z1 - p.z;
          const m = Math.min(l, rr, t, b);
          if (m === l) nx = -1;
          else if (m === rr) nx = 1;
          else if (m === t) nz = -1;
          else nz = 1;
          depth = m + r;
        }
      }
    }
    if (depth > 0) {
      p.x += nx * depth;
      p.z += nz * depth;
      push.nx = nx;
      push.nz = nz;
      hit = true;
    }
  }
  return hit;
}

// ---- on foot ---------------------------------------------------------------------------
export const WALK = { walk: 3.1, run: 6.6, radius: 0.45 };

export const makeWalker = (x, z, yaw) => ({ x, z, yaw, vx: 0, vz: 0, speed: 0 });

// inp: { x: right -1..1, y: forward -1..1, run }, camYaw: yaw of the camera
export function stepWalker(s, inp, camYaw, dt, colliders) {
  const dx = Math.cos(camYaw) * inp.y + Math.sin(camYaw) * inp.x;
  const dz = -Math.sin(camYaw) * inp.y + Math.cos(camYaw) * inp.x;
  const mag = Math.hypot(dx, dz);
  let tvx = 0;
  let tvz = 0;
  if (mag > 0.05) {
    const sp = (inp.run ? WALK.run : WALK.walk) * Math.min(1, mag);
    tvx = (dx / mag) * sp;
    tvz = (dz / mag) * sp;
    const target = Math.atan2(-dz, dx);
    s.yaw += wrapPI(target - s.yaw) * (1 - Math.exp(-13 * dt));
  }
  const k = 1 - Math.exp(-10 * dt);
  s.vx += (tvx - s.vx) * k;
  s.vz += (tvz - s.vz) * k;
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  pushOut(s, WALK.radius, colliders);
  s.speed = Math.hypot(s.vx, s.vz);
}

// ---- car and bike -----------------------------------------------------------------------
export const CAR = { L: 2.75, vmax: 44, accel: 11.5, brake: 24, reverse: 9, radius: 1.0, offsets: [1.3, -1.3], grip: 9, steerMax: 0.62, drag: 0.0007, latG: 14 };
export const BIKE = { L: 1.5, vmax: 50, accel: 15, brake: 20, reverse: 3, radius: 0.55, offsets: [0.5, -0.5], grip: 11, steerMax: 0.5, drag: 0.0006, latG: 10 };

export const makeWheeled = (x, z, yaw) => ({ x, z, yaw, vx: 0, vz: 0, v: 0, steer: 0, lean: 0, speed: 0, brake: false, impact: 0, yawRate: 0 });

// inp: { throttle -1..1, steer -1..1 (+ = right), handbrake, boost }
export function stepWheeled(s, inp, dt, colliders, P) {
  const fx = Math.cos(s.yaw);
  const fz = -Math.sin(s.yaw);
  const rx = Math.sin(s.yaw);
  const rz = Math.cos(s.yaw);
  let vf = s.vx * fx + s.vz * fz;
  let vl = s.vx * rx + s.vz * rz;
  const vmax = P.vmax * (inp.boost ? 1.2 : 1);
  const thr = inp.throttle;
  s.brake = false;
  if (thr > 0.02) {
    if (vf < -0.5) {
      vf += P.brake * dt;
      s.brake = true;
    } else vf += P.accel * (inp.boost ? 1.5 : 1) * thr * (1 - clamp(vf / vmax, 0, 1)) * dt;
  } else if (thr < -0.02) {
    if (vf > 0.5) {
      vf -= P.brake * dt;
      s.brake = true;
    } else vf -= 7 * -thr * (1 - clamp(-vf / P.reverse, 0, 1)) * dt;
  } else {
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), 2.4 * dt);
  }
  vf -= vf * Math.abs(vf) * P.drag * dt;
  if (inp.handbrake) {
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), 15 * dt);
    s.brake = true;
  }
  vl *= Math.exp(-(inp.handbrake ? 1.3 : P.grip) * dt);

  const maxSteer = P.steerMax / (1 + Math.pow(Math.abs(vf) / 12, 1.6));
  s.steer += (inp.steer * maxSteer - s.steer) * (1 - Math.exp(-9 * dt));
  let yawRate = (vf / P.L) * Math.tan(s.steer);
  const yawCap = P.latG / Math.max(Math.abs(vf), 1);
  yawRate = clamp(yawRate, -yawCap, yawCap) * (inp.handbrake ? 1.5 : 1); // + = turning right
  s.yawRate = yawRate;
  s.yaw -= yawRate * dt;

  const nfx = Math.cos(s.yaw);
  const nfz = -Math.sin(s.yaw);
  s.vx = nfx * vf + Math.sin(s.yaw) * vl;
  s.vz = nfz * vf + Math.cos(s.yaw) * vl;
  s.x += s.vx * dt;
  s.z += s.vz * dt;

  s.impact = 0;
  const p = { x: 0, z: 0 };
  for (let i = 0; i < P.offsets.length; i++) {
    const o = P.offsets[i];
    p.x = s.x + nfx * o;
    p.z = s.z + nfz * o;
    if (pushOut(p, P.radius, colliders)) {
      s.x = p.x - nfx * o;
      s.z = p.z - nfz * o;
      const vn = s.vx * push.nx + s.vz * push.nz;
      if (vn < 0) {
        s.vx -= vn * push.nx * 1.25;
        s.vz -= vn * push.nz * 1.25;
        s.impact = Math.max(s.impact, -vn);
      }
    }
  }
  s.v = s.vx * nfx + s.vz * nfz;
  s.speed = Math.hypot(s.vx, s.vz);
  // a bike leans into the turn: tan(lean) = v * yawRate / g
  s.lean += (clamp(Math.atan((s.v * yawRate) / 9.81), -0.8, 0.8) - s.lean) * (1 - Math.exp(-7 * dt));
}

// ---- aircraft ---------------------------------------------------------------------------
export const PLANE = { vr: 63, vstall: 47, vmax: 235, thrust: 3.3, gearTime: 3.2, radius: 8 };

export function makePlane(x, z, yaw) {
  return {
    x, y: 0, z, yaw, pitch: 0, roll: 0, speed: 0, vs: 0, throttle: 0, steer: 0,
    gear: 1, gearTarget: 1, onGround: true, crashed: false, crashReason: '', stallWarn: false,
    overspeed: false, events: [], airborneTime: 0, brake: 0,
  };
}

// inp: { pitch -1..1 (+ = nose up), roll -1..1 (+ = right wing down), rudder -1..1,
//        thrAxis -1..1 (rate), thrSet (0..1 or null), brake 0..1, gearToggle, assist }
export function stepPlane(s, inp, dt, colliders) {
  s.events.length = 0;
  if (s.crashed) {
    s.speed *= Math.exp(-1.2 * dt);
    s.throttle *= Math.exp(-2 * dt);
    return s;
  }
  if (inp.thrSet !== null && inp.thrSet !== undefined) s.throttle = clamp(inp.thrSet, 0, 1);
  else s.throttle = clamp(s.throttle + inp.thrAxis * 0.4 * dt, 0, 1);
  if (inp.gearToggle && !s.onGround) {
    s.gearTarget = s.gearTarget ? 0 : 1;
    s.events.push({ type: 'gear', down: !!s.gearTarget });
  }
  s.gear += clamp(s.gearTarget - s.gear, -dt / PLANE.gearTime, dt / PLANE.gearTime);

  const crash = (reason) => {
    s.crashed = true;
    s.crashReason = reason;
    s.events.push({ type: 'crash', reason });
  };

  const sp = s.speed;
  const thrustK = 0.05 + 0.95 * s.throttle;
  const alt = 1 - clamp(s.y / 16000, 0, 0.6);

  if (s.onGround) {
    s.gear = 1;
    s.gearTarget = 1;
    s.brake = clamp(inp.brake, 0, 1);
    const pav = isPaved(s.x, s.z);
    let a = PLANE.thrust * thrustK * (1 - (sp / PLANE.vmax) ** 2) - 0.00003 * sp * sp - (sp > 0.05 ? 0.2 + 0.018 * sp : 0);
    if (!pav) a -= 2.6 + sp * 0.05;
    if (sp > 0.05) a -= s.brake * 8.5;
    s.speed = Math.max(0, sp + a * dt);
    if (s.speed < 0.08 && a < 0) s.speed = 0;

    const steerIn = clamp(inp.roll + inp.rudder, -1, 1);
    s.steer += (steerIn - s.steer) * (1 - Math.exp(-6 * dt));
    const yawRate = (-s.steer * (Math.min(s.speed, 14) / 26)) / (1 + (s.speed / 22) ** 2);
    s.yaw += yawRate * dt;
    s.roll += (0 - s.roll) * (1 - Math.exp(-4 * dt));

    if (s.speed > PLANE.vr * 0.8) s.pitch = clamp(s.pitch + inp.pitch * 0.34 * dt, 0, 0.3);
    else s.pitch = Math.max(0, s.pitch - 0.3 * dt);
    if (inp.pitch <= 0 && s.pitch > 0) s.pitch = Math.max(0, s.pitch - 0.12 * dt);

    s.x += Math.cos(s.yaw) * s.speed * dt;
    s.z += -Math.sin(s.yaw) * s.speed * dt;
    s.y = 0;
    s.vs = 0;

    if (s.speed >= PLANE.vr && s.pitch > 0.055) {
      s.onGround = false;
      s.vs = 2;
      s.airborneTime = 0;
      s.events.push({ type: 'liftoff' });
    }
    // hitting something on the ground
    const p = { x: s.x + Math.cos(s.yaw) * 1.5, z: s.z - Math.sin(s.yaw) * 1.5 };
    if (pushOut(p, PLANE.radius, colliders, 1)) {
      if (s.speed > 6) crash('You hit an obstacle while taxiing.');
      else {
        s.x = p.x - Math.cos(s.yaw) * 1.5;
        s.z = p.z + Math.sin(s.yaw) * 1.5;
        s.speed = 0;
      }
    }
    if (!pav && s.speed > 38) crash('You left the runway at high speed.');
    if (isWater(s.x, s.z)) crash('You drove the aircraft into the sea.');
    return s;
  }

  // ---- airborne ----
  s.airborneTime += dt;
  const liftEff = smooth((sp - PLANE.vstall * 0.85) / (PLANE.vstall * 0.27));
  s.stallWarn = sp < PLANE.vstall * 1.12;
  s.overspeed = sp > PLANE.vmax * 1.05;

  const pitchRate = 0.55 * clamp(sp / 70, 0.3, 1.3);
  s.pitch += inp.pitch * pitchRate * dt;
  if (liftEff < 1) s.pitch -= (1 - liftEff) * 0.55 * dt; // nose drops in a stall
  s.pitch = clamp(s.pitch, -0.5, 0.6);

  const rollRate = 1.1 * clamp(sp / 60, 0.35, 1.2);
  s.roll += inp.roll * rollRate * dt;
  if (inp.assist && Math.abs(inp.roll) < 0.05) s.roll += -s.roll * (1 - Math.exp(-0.9 * dt));
  s.roll = clamp(s.roll, -1.15, 1.15);

  let gamma = lerp(-0.55, s.pitch, liftEff);
  gamma -= Math.max(0, Math.abs(s.roll) - 0.35) * 0.1; // lift lost in a steep bank
  gamma -= 0.3 * (1 - smooth((sp - PLANE.vstall * 0.9) / (PLANE.vstall * 0.2))); // the aircraft mushes down near the stall
  const a = PLANE.thrust * thrustK * alt * (1 - (sp / PLANE.vmax) ** 2) - 0.00003 * sp * sp - 9.81 * Math.sin(gamma);
  s.speed = Math.max(12, sp + a * dt);

  const yawRate = (-1.5 * 9.81 * Math.tan(s.roll)) / Math.max(s.speed, 40) - inp.rudder * 0.07 * clamp(sp / 60, 0, 1);
  s.yaw += yawRate * dt;

  const vsT = s.speed * Math.sin(gamma);
  s.vs += (vsT - s.vs) * (1 - Math.exp(-2.5 * dt));
  const hs = s.speed * Math.cos(gamma);
  s.x += Math.cos(s.yaw) * hs * dt;
  s.z += -Math.sin(s.yaw) * hs * dt;
  s.y += s.vs * dt;

  const p = { x: s.x, z: s.z };
  if (pushOut(p, PLANE.radius, colliders, s.y)) {
    crash('You flew into a building.');
    return s;
  }
  if (s.y <= 0) {
    const vsImpact = -s.vs;
    const gearDown = s.gear > 0.9;
    const level = Math.abs(s.roll) < 0.3 && s.pitch > -0.07 && s.pitch < 0.32;
    if (isWater(s.x, s.z)) crash('You landed in the sea.');
    else if (!gearDown) crash('You landed with the gear up.');
    else if (vsImpact > 9) crash('That touchdown was far too hard.');
    else if (!level) crash('You touched down with a bad attitude.');
    else {
      s.onGround = true;
      s.y = 0;
      s.vs = 0;
      s.events.push({ type: 'touchdown', vs: vsImpact, hard: vsImpact > 4.8, paved: isPaved(s.x, s.z) });
    }
  }
  return s;
}
