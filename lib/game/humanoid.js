import * as THREE from 'three';
import { C } from './utils.js';

// A simple articulated person, built from primitives. Forward = +X, feet at y = 0.
// Used for the player (jacket and backpack, as in the concept art) and for the ground crew.

export function buildHuman({ jacket = '#262b33', pants = '#181c24', skin = '#8c5a3b', hair = '#14100e', backpack = true, vest = false, cap = null } = {}) {
  const root = new THREE.Group();
  const M = (hex, o = {}) => new THREE.MeshStandardMaterial({ color: C(hex), roughness: 0.78, metalness: 0.04, ...o });
  const jacketM = M(jacket);
  const pantsM = M(pants);
  const skinM = M(skin, { roughness: 0.6 });
  const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);

  const body = new THREE.Group();
  root.add(body);

  const torso = box(0.28, 0.6, 0.46, jacketM);
  torso.position.set(0, 1.26, 0);
  body.add(torso);
  const hips = box(0.26, 0.2, 0.4, pantsM);
  hips.position.set(0, 0.97, 0);
  body.add(hips);
  if (vest) {
    const v = box(0.3, 0.5, 0.48, M('#d8ff2a', { emissive: C('#6b8a00'), emissiveIntensity: 0.5 }));
    v.position.set(0, 1.3, 0);
    body.add(v);
    [1.2, 1.38].forEach((y) => {
      const s = box(0.31, 0.05, 0.49, M('#e9ecef', { emissive: C('#aaaaaa'), emissiveIntensity: 0.3 }));
      s.position.set(0, y, 0);
      body.add(s);
    });
  }
  const neck = box(0.08, 0.08, 0.08, skinM);
  neck.position.set(0, 1.6, 0);
  body.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), skinM);
  head.scale.set(1, 1.12, 0.95);
  head.position.set(0.01, 1.72, 0);
  body.add(head);
  const hairM = new THREE.Mesh(new THREE.SphereGeometry(0.122, 16, 12), M(hair, { roughness: 0.9 }));
  hairM.scale.set(1, 0.95, 1);
  hairM.position.set(-0.02, 1.75, 0);
  body.add(hairM);
  if (cap) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(cap));
    c.position.set(0, 1.76, 0);
    const peak = box(0.12, 0.02, 0.18, M(cap));
    peak.position.set(0.14, 1.77, 0);
    body.add(c, peak);
  }
  if (backpack) {
    const bp = box(0.2, 0.44, 0.34, M('#1a1d22', { roughness: 0.9 }));
    bp.position.set(-0.23, 1.3, 0);
    body.add(bp);
    const pocket = box(0.06, 0.2, 0.26, M('#101216', { roughness: 0.9 }));
    pocket.position.set(-0.35, 1.2, 0);
    body.add(pocket);
    [-0.15, 0.15].forEach((z) => {
      const strap = box(0.32, 0.05, 0.04, M('#0d0f12'));
      strap.position.set(-0.07, 1.4, z);
      body.add(strap);
    });
  }

  const limb = (px, py, pz, upper, lower, upMat, loMat, endMat, endBuilder) => {
    const hip = new THREE.Group();
    hip.position.set(px, py, pz);
    const a = box(upper.w, upper.l, upper.w, upMat);
    a.position.y = -upper.l / 2;
    hip.add(a);
    const knee = new THREE.Group();
    knee.position.y = -upper.l;
    const b = box(lower.w, lower.l, lower.w, loMat);
    b.position.y = -lower.l / 2;
    knee.add(b);
    if (endBuilder) knee.add(endBuilder(lower.l));
    hip.add(knee);
    body.add(hip);
    return { hip, knee };
  };
  const shoeM = M('#0f1114', { roughness: 0.6 });
  const foot = (l) => {
    const f = box(0.27, 0.09, 0.13, shoeM);
    f.position.set(0.06, -l - 0.02, 0);
    return f;
  };
  const hand = (l) => {
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), skinM);
    h.position.y = -l - 0.02;
    return h;
  };
  const legL = limb(0, 0.9, -0.11, { w: 0.17, l: 0.44 }, { w: 0.14, l: 0.43 }, pantsM, pantsM, shoeM, foot);
  const legR = limb(0, 0.9, 0.11, { w: 0.17, l: 0.44 }, { w: 0.14, l: 0.43 }, pantsM, pantsM, shoeM, foot);
  const armL = limb(0, 1.5, -0.28, { w: 0.12, l: 0.29 }, { w: 0.1, l: 0.27 }, jacketM, jacketM, skinM, hand);
  const armR = limb(0, 1.5, 0.28, { w: 0.12, l: 0.29 }, { w: 0.1, l: 0.27 }, jacketM, jacketM, skinM, hand);

  root.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });

  let phase = 0;
  let seated = false;
  return {
    root,
    hipHeight: 0.9,
    setSeated(on) {
      seated = on;
      if (on) {
        legL.hip.rotation.z = legR.hip.rotation.z = 1.25;
        legL.knee.rotation.z = legR.knee.rotation.z = -1.35;
        armL.hip.rotation.z = armR.hip.rotation.z = 1.0;
        armL.knee.rotation.z = armR.knee.rotation.z = 0.35;
        body.rotation.z = 0.18;
        body.position.y = 0;
      } else {
        [legL, legR, armL, armR].forEach((l) => {
          l.hip.rotation.z = 0;
          l.knee.rotation.z = 0;
        });
        body.rotation.z = 0;
      }
    },
    // speed in m/s, walking or running cycle
    update(speed, dt) {
      if (seated) return;
      const moving = Math.min(1, speed / 2.5);
      phase += dt * (3.2 + speed * 1.15) * (moving > 0.05 ? 1 : 0);
      const amp = Math.min(0.95, 0.35 + speed * 0.09) * moving;
      const s = Math.sin(phase);
      legL.hip.rotation.z = s * amp;
      legR.hip.rotation.z = -s * amp;
      legL.knee.rotation.z = -Math.max(0, Math.sin(phase - 1.1)) * amp * 1.3;
      legR.knee.rotation.z = -Math.max(0, -Math.sin(phase - 1.1)) * amp * 1.3;
      armL.hip.rotation.z = -s * amp * 0.8;
      armR.hip.rotation.z = s * amp * 0.8;
      armL.knee.rotation.z = Math.max(0, s) * amp * 0.5 + 0.1 * moving;
      armR.knee.rotation.z = Math.max(0, -s) * amp * 0.5 + 0.1 * moving;
      body.position.y = Math.abs(Math.cos(phase)) * 0.035 * moving;
      body.rotation.z = Math.min(0.16, speed * 0.02);
    },
  };
}
