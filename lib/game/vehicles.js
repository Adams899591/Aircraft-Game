import * as THREE from 'three';
import { C, toTexture, glowCanvas, clamp } from './utils.js';

// Car and motorbike. Forward = +X, up = +Y, right = +Z, origin on the ground in the middle.

let glowTex = null;
function glow(hex, size) {
  glowTex = glowTex || toTexture(glowCanvas(), { aniso: 1 });
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, color: C(hex), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })
  );
  s.scale.setScalar(size);
  return s;
}

function carWheel(r, w, rimHex = '#b9c1ca') {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 24).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: C('#111316'), roughness: 0.92 }));
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.66, r * 0.66, w + 0.02, 18).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: C(rimHex), roughness: 0.25, metalness: 0.9 }));
  g.add(tire, rim);
  for (let i = 0; i < 5; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(r * 1.25, r * 0.09, w + 0.03), new THREE.MeshStandardMaterial({ color: C('#6b727b'), roughness: 0.4, metalness: 0.8 }));
    sp.rotation.z = (i / 5) * Math.PI;
    g.add(sp);
  }
  return g;
}

export function buildCar({ color = '#1d4ed8' } = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color: C(color), roughness: 0.3, metalness: 0.65, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.5 });
  const glass = new THREE.MeshStandardMaterial({ color: C('#0b1322'), roughness: 0.04, metalness: 0.95, envMapIntensity: 1.8 });
  const trim = new THREE.MeshStandardMaterial({ color: C('#13161b'), roughness: 0.55, metalness: 0.35 });

  const prof = new THREE.Shape();
  prof.moveTo(-2.2, 0.4);
  prof.lineTo(-2.24, 0.74);
  prof.quadraticCurveTo(-2.2, 1.0, -1.85, 1.02);
  prof.lineTo(0.9, 1.02);
  prof.quadraticCurveTo(1.7, 1.0, 2.1, 0.8);
  prof.quadraticCurveTo(2.26, 0.7, 2.24, 0.52);
  prof.lineTo(2.18, 0.4);
  prof.closePath();
  const lower = new THREE.Mesh(
    new THREE.ExtrudeGeometry(prof, { depth: 1.62, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.09, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -0.81),
    paint
  );
  body.add(lower);

  const cab = new THREE.Shape();
  cab.moveTo(-1.45, 1.0);
  cab.lineTo(-0.95, 1.5);
  cab.lineTo(0.4, 1.5);
  cab.lineTo(1.1, 1.0);
  cab.closePath();
  const cabin = new THREE.Mesh(
    new THREE.ExtrudeGeometry(cab, { depth: 1.46, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }).translate(0, 0, -0.73),
    glass
  );
  body.add(cabin);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 1.5), paint);
  roof.position.set(-0.28, 1.54, 0);
  body.add(roof);
  [-1, 1].forEach((s) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 0.06), paint);
    pillar.position.set(-1.12, 1.27, s * 0.76);
    pillar.rotation.z = -0.8;
    body.add(pillar);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.16), paint);
    mirror.position.set(0.82, 1.12, s * 0.98);
    body.add(mirror);
  });
  // bumpers, skirts, grille
  const fb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 1.82), trim);
  fb.position.set(2.22, 0.48, 0);
  const rb = fb.clone();
  rb.position.x = -2.22;
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 1.78), trim);
  skirt.position.set(0, 0.36, 0);
  body.add(fb, rb, skirt);

  // lights
  const headMat = new THREE.MeshBasicMaterial({ color: C('#fff5dc'), toneMapped: false });
  const tailMat = new THREE.MeshBasicMaterial({ color: C('#7a0d10'), toneMapped: false });
  const lights = [];
  [-1, 1].forEach((s) => {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.36), headMat);
    h.position.set(2.3, 0.72, s * 0.58);
    const hg = glow('#ffe9b8', 2.4);
    hg.position.set(2.5, 0.72, s * 0.58);
    body.add(h, hg);
    lights.push(hg);
  });
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 1.5), tailMat);
  tail.position.set(-2.32, 0.8, 0);
  const tailGlow = glow('#ff2a2a', 2.6);
  tailGlow.position.set(-2.5, 0.8, 0);
  tailGlow.material.opacity = 0.35;
  body.add(tail, tailGlow);

  // wheels
  const wheels = [];
  const fronts = [];
  [[1.38, -1], [1.38, 1], [-1.35, -1], [-1.35, 1]].forEach(([x, s], i) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.37, s * 0.86);
    const w = carWheel(0.37, 0.26);
    pivot.add(w);
    root.add(pivot);
    wheels.push(w);
    if (i < 2) fronts.push(pivot);
  });
  const arch = new THREE.MeshStandardMaterial({ color: C('#07080a'), roughness: 1 });
  [[1.38, -1], [1.38, 1], [-1.35, -1], [-1.35, 1]].forEach(([x, s]) => {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 20).rotateX(Math.PI / 2), arch);
    a.position.set(x, 0.42, s * 0.8);
    body.add(a);
  });

  root.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });

  return {
    root,
    // v: forward speed m/s, steer: wheel angle (+ right), brake bool, roll/pitch: body lean in rad
    update({ v = 0, steer = 0, brake = false, roll = 0, pitch = 0, dt = 0.016, night = true }) {
      wheels.forEach((w) => (w.rotation.z -= (v / 0.37) * dt));
      fronts.forEach((p) => (p.rotation.y = -steer));
      body.rotation.x += (roll - body.rotation.x) * 0.2;
      body.rotation.z += (pitch - body.rotation.z) * 0.2;
      tailGlow.material.opacity = brake ? 1 : 0.35;
      tail.material.color.set(brake ? C('#ff2630') : C('#7a0d10'));
      lights.forEach((l) => (l.visible = night));
    },
  };
}

export function buildBike({ color = '#e5322d' } = {}) {
  const root = new THREE.Group();
  const lean = new THREE.Group();
  root.add(lean);
  const paint = new THREE.MeshPhysicalMaterial({ color: C(color), roughness: 0.3, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.4 });
  const dark = new THREE.MeshStandardMaterial({ color: C('#14171b'), roughness: 0.5, metalness: 0.6 });
  const chrome = new THREE.MeshStandardMaterial({ color: C('#cfd6dd'), roughness: 0.2, metalness: 0.95, envMapIntensity: 1.6 });
  const add = (mesh, x, y, z, parent = lean) => {
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  const rear = carWheel(0.34, 0.2, '#9aa3ad');
  add(rear, -0.78, 0.34, 0);
  const frontPivot = new THREE.Group();
  frontPivot.position.set(0.62, 0.9, 0);
  lean.add(frontPivot);
  const front = carWheel(0.34, 0.16, '#9aa3ad');
  add(front, 0.2, -0.56, 0, frontPivot);
  [-1, 1].forEach((s) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.62, 8), chrome);
    leg.rotation.z = 0.36;
    add(leg, 0.1, -0.27, s * 0.1, frontPivot);
  });
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.78, 8).rotateX(Math.PI / 2), dark), -0.03, 0.1, 0, frontPivot);
  const head = add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshBasicMaterial({ color: C('#fff3d6'), toneMapped: false })), 0.16, -0.02, 0, frontPivot);
  head.scale.set(0.8, 1, 1);
  const hg = glow('#ffe9b8', 2.0);
  hg.position.set(0.3, -0.02, 0);
  frontPivot.add(hg);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.36), dark), 0.0, 0.18, 0, frontPivot); // dash

  const tank = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), paint);
  tank.scale.set(0.82, 0.42, 0.52);
  add(tank, 0.12, 1.0, 0);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.3), dark), -0.46, 0.93, 0).rotation.z = 0.06;
  const tailCone = add(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.26), paint), -0.92, 0.98, 0);
  tailCone.rotation.z = 0.28;
  add(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.34), dark), 0.02, 0.55, 0);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.3), new THREE.MeshStandardMaterial({ color: C('#2a2f36'), roughness: 0.4, metalness: 0.8 })), -0.28, 0.45, 0);
  [-1, 1].forEach((s) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.05), dark);
    arm.rotation.z = 0.04;
    add(arm, -0.38, 0.36, s * 0.14);
  });
  const exhaust = add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.95, 12).rotateZ(Math.PI / 2), chrome), -0.5, 0.3, 0.24);
  exhaust.rotation.z = 0.08;
  const tail = add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.16), new THREE.MeshBasicMaterial({ color: C('#7a0d10'), toneMapped: false })), -1.2, 0.97, 0);
  const tailGlow = glow('#ff2a2a', 1.6);
  tailGlow.position.set(-1.3, 0.97, 0);
  tailGlow.material.opacity = 0.35;
  lean.add(tailGlow);

  // rider seat, where the player's hips go
  const seat = new THREE.Group();
  seat.position.set(-0.46, 0.99, 0);
  lean.add(seat);

  root.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });

  return {
    root,
    seat,
    update({ v = 0, steer = 0, lean: l = 0, brake = false, dt = 0.016 }) {
      rear.rotation.z -= (v / 0.34) * dt;
      front.rotation.z -= (v / 0.34) * dt;
      frontPivot.rotation.y = -clamp(steer * 1.4, -0.6, 0.6);
      lean.rotation.x += (l - lean.rotation.x) * 0.25;
      tailGlow.material.opacity = brake ? 1 : 0.35;
      tail.material.color.set(brake ? C('#ff2630') : C('#7a0d10'));
    },
  };
}
