import * as THREE from 'three';
import { C, makeCanvas, toTexture, glowCanvas } from './utils.js';

// Airliner built from primitives. Forward = +X, up = +Y, starboard (green light) = +Z.
// Units are metres. The returned `root` origin sits on the ground under the main gear,
// so pitching the root rotates the plane around its main wheels like a real rotation.

const L = 37.6;
const R = 1.95;

export function fuselageRadius(x) {
  const s = (x + L / 2) / L;
  if (s < 0.22) {
    const t = s / 0.22;
    return R * (0.1 + 0.9 * Math.pow(Math.sin((Math.PI / 2) * t), 0.8));
  }
  if (s > 0.78) {
    const t = (s - 0.78) / 0.22;
    return Math.max(0.05, R * Math.sqrt(Math.max(0, 1 - t * t)));
  }
  return R;
}

function fuselageGeometry(brandHex) {
  const pts = [];
  const N = 64;
  for (let i = 0; i <= N; i++) {
    const x = -L / 2 + (i / N) * L;
    pts.push(new THREE.Vector2(Math.max(fuselageRadius(x), 0.02), x));
  }
  const g = new THREE.LatheGeometry(pts, 128);
  g.rotateZ(-Math.PI / 2); // lathe axis Y -> +X
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const white = C('#f6f8fb');
  const brand = C(brandHex);
  const deep = C(brandHex).multiplyScalar(0.72);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.max(Math.hypot(y, z), 1e-4);
    const ny = y / r;
    // white on top, a soft blue sweep along the lower fuselage like the SkyTravel livery
    const sweep = THREE.MathUtils.smoothstep(-ny, -0.05, 0.5) * (0.55 + 0.45 * THREE.MathUtils.smoothstep(x, -14, 12));
    tmp.copy(white).lerp(brand, Math.min(1, sweep));
    if (-ny > 0.8) tmp.lerp(deep, 0.6);
    // tail cone takes the brand colour
    if (x < -13.8) tmp.lerp(brand, THREE.MathUtils.smoothstep(-x, 13.8, 15.5));
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function sweptSurface(poly, depth) {
  const sh = new THREE.Shape();
  poly.forEach(([x, z], i) => (i ? sh.lineTo(x, z) : sh.moveTo(x, z)));
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
  g.rotateX(Math.PI / 2); // shape y -> world z, thickness downward
  return g;
}

function logoTexture(brand, name) {
  const c = makeCanvas(1024, 128);
  const g = c.getContext('2d');
  g.font = 'italic 800 92px "Helvetica Neue", Arial, sans-serif';
  g.textBaseline = 'middle';
  g.fillStyle = brand;
  g.fillText(name, 8, 66);
  return toTexture(c, { aniso: 4 });
}

function wheel(radius, width, simple) {
  const w = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 20).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: C('#16181b'), roughness: 0.9 })
  );
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, width + 0.02, 14).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: C('#a4adb7'), roughness: 0.35, metalness: 0.8 })
  );
  if (simple) {
    w.add(tire);
    return w;
  }
  w.add(tire, hub);
  // a visible spoke so the spin reads on screen
  const spoke = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 1.0, radius * 0.16, width + 0.04),
    new THREE.MeshStandardMaterial({ color: C('#3a4048'), roughness: 0.5, metalness: 0.6 })
  );
  w.add(spoke);
  return w;
}

function gearLeg(x, z, wheelsZ, strutTop, simple) {
  const g = new THREE.Group();
  g.position.set(x, -strutTop, z); // top of the strut, inside wing or belly
  const mat = new THREE.MeshStandardMaterial({ color: C('#c9d0d8'), roughness: 0.35, metalness: 0.85 });
  const strutLen = 3.2 - strutTop; // wheel centre sits 3.2 m under the fuselage axis
  const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, strutLen, 10), mat);
  strut.position.y = -strutLen / 2;
  g.add(strut);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, wheelsZ.length > 1 ? 1.0 : 0.4, 8).rotateX(Math.PI / 2), mat);
  axle.position.y = -strutLen;
  g.add(axle);
  const wheels = wheelsZ.map((wz) => {
    const w = wheel(0.55, 0.36, simple);
    w.position.set(0, -strutLen, wz);
    g.add(w);
    return w;
  });
  return { group: g, wheels };
}

function lightSprite(hex, size) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: toTexture(glowCanvas(), { aniso: 1 }),
      color: C(hex),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      fog: false,
    })
  );
  s.scale.setScalar(size);
  return s;
}

export function buildAirplane({ brand = '#17499a', accent = '#5aa9ff', simple = false, name = 'SkyWorld', door = false } = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(1.5, 3.75, 0); // main gear (local x=-1.5, y=-3.75) lands on root origin
  root.add(body);

  const fuseMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.3,
    metalness: 0.1,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.1,
  });
  const cockpitHide = []; // hidden when the camera sits inside the flight deck
  const fuseMesh = new THREE.Mesh(fuselageGeometry(brand), fuseMat);
  body.add(fuseMesh);
  cockpitHide.push(fuseMesh);

  // windows
  const winMat = new THREE.MeshStandardMaterial({ color: C('#ffe6b8'), emissive: C('#ffcf86'), emissiveIntensity: 0.85, roughness: 0.3 }); // lit cabin
  const winGeo = new THREE.BoxGeometry(0.3, 0.4, 0.05);
  const xs = [];
  for (let x = -13.2; x <= 12.6; x += 0.78) xs.push(x);
  const wins = new THREE.InstancedMesh(winGeo, winMat, xs.length * 2);
  const d = new THREE.Object3D();
  let k = 0;
  [1, -1].forEach((sg) => {
    xs.forEach((x) => {
      const y = 0.55;
      const r = fuselageRadius(x);
      d.position.set(x, y, sg * (Math.sqrt(Math.max(r * r - y * y, 0.01)) + 0.015));
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      wins.setMatrixAt(k++, d.matrix);
    });
  });
  body.add(wins);
  cockpitHide.push(wins);

  // cockpit windshield
  const csMat = new THREE.MeshStandardMaterial({ color: C('#0b1524'), roughness: 0.05, metalness: 0.8 });
  [1, -1].forEach((sg) => {
    [16.0, 16.75].forEach((x, i) => {
      const y = 0.72;
      const r = fuselageRadius(x);
      const slope = (fuselageRadius(x + 0.1) - fuselageRadius(x - 0.1)) / 0.2;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.05), csMat);
      m.position.set(x, y, sg * (Math.sqrt(Math.max(r * r - y * y, 0.01)) + 0.012));
      m.rotation.y = sg * Math.atan(-slope);
      body.add(m);
      cockpitHide.push(m);
    });
  });

  // logo on both sides
  const logoMat = new THREE.MeshBasicMaterial({
    map: logoTexture(brand, name),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    toneMapped: false,
  });
  [1, -1].forEach((sg) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 1.15), logoMat);
    m.position.set(2.4, 0.9, sg * 1.78);
    if (sg < 0) m.rotation.y = Math.PI;
    body.add(m);
    cockpitHide.push(m);
  });

  // forward port door (the one the air stairs reach)
  let doorPivot = null;
  if (door) {
    const DX = 10.9;
    const DY = 0.15;
    const DW = 0.95;
    const DH = 1.9;
    const zS = -(Math.sqrt(Math.max(fuselageRadius(DX) ** 2 - DY * DY, 0.01)) + 0.02);
    const offs = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(DW + 0.18, DH + 0.18), new THREE.MeshStandardMaterial({ color: C('#aeb7c1'), roughness: 0.5, ...offs }));
    frame.position.set(DX, DY, zS);
    frame.rotation.y = Math.PI;
    const opening = new THREE.Mesh(new THREE.PlaneGeometry(DW, DH), new THREE.MeshBasicMaterial({ color: C('#ffd9a0'), toneMapped: false, ...offs, polygonOffsetFactor: -3 }));
    opening.position.set(DX, DY, zS - 0.006);
    opening.rotation.y = Math.PI;
    doorPivot = new THREE.Group();
    doorPivot.position.set(DX + DW / 2, DY, zS - 0.03);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(DW, DH, 0.07), new THREE.MeshStandardMaterial({ color: C('#f4f6f9'), roughness: 0.3, metalness: 0.1 }));
    panel.position.x = -DW / 2;
    doorPivot.add(panel);
    body.add(frame, opening, doorPivot);
    cockpitHide.push(frame, opening, doorPivot);
  }

  // wings
  const metal = new THREE.MeshStandardMaterial({ color: C('#e9edf1'), roughness: 0.38, metalness: 0.25, envMapIntensity: 1 });
  const wingGeo = sweptSurface(
    [[3.0, 0.6], [-4.6, 16.8], [-6.6, 16.8], [-6.2, 5.4], [-5.0, 0.6]],
    0.34
  );
  const winglet = new THREE.ExtrudeGeometry(
    (() => {
      const s = new THREE.Shape();
      s.moveTo(-4.9, 0);
      s.lineTo(-6.6, 0);
      s.lineTo(-7.7, 2.2);
      s.lineTo(-7.0, 2.2);
      s.closePath();
      return s;
    })(),
    { depth: 0.1, bevelEnabled: false }
  );
  const navRed = lightSprite('#ff2a2a', 2.6);
  const navGreen = lightSprite('#2aff6a', 2.6);
  const strobes = [];
  [1, -1].forEach((sg) => {
    const wg = new THREE.Group();
    const wing = new THREE.Mesh(wingGeo, metal);
    wing.position.y = -0.55 + 0.0;
    wg.add(wing);
    const wl = new THREE.Mesh(winglet, metal);
    wl.position.set(0, -0.55, 16.75);
    wg.add(wl);
    const tipLight = sg > 0 ? navGreen : navRed;
    tipLight.position.set(-6.5, 0.9, 16.9);
    wg.add(tipLight);
    const strobe = lightSprite('#ffffff', 3.2);
    strobe.position.set(-7.2, 0.9, 16.9);
    wg.add(strobe);
    strobes.push(strobe);
    const landing = lightSprite('#fff2cc', 2.2);
    landing.position.set(2.4, -0.55, 3.2);
    wg.add(landing);
    wg.rotation.x = -0.09;
    if (sg < 0) wg.scale.z = -1;
    body.add(wg);
  });

  // engines
  const engMat = new THREE.MeshStandardMaterial({ color: C('#d4dae0'), roughness: 0.3, metalness: 0.75, side: THREE.DoubleSide, envMapIntensity: 1 });
  const darkMat = new THREE.MeshStandardMaterial({ color: C('#1b1f25'), roughness: 0.6, metalness: 0.5 });
  const nacProfile = [
    [0.7, -2.1], [0.86, -1.5], [1.08, -0.5], [1.2, 0.7], [1.16, 1.6], [1.08, 2.05], [0.98, 2.12], [0.92, 1.9],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const nacGeo = new THREE.LatheGeometry(nacProfile, 36).rotateZ(-Math.PI / 2);
  const fans = [];
  const bladeMat = new THREE.MeshStandardMaterial({ color: C('#9aa3ad'), roughness: 0.4, metalness: 0.7 });
  [1, -1].forEach((sg) => {
    const eg = new THREE.Group();
    eg.position.set(2.6, -1.55, sg * 5.5);
    eg.add(new THREE.Mesh(nacGeo, engMat));
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.93, 0.93, 0.06, 28).rotateZ(Math.PI / 2), darkMat);
    core.position.x = 1.55;
    eg.add(core);
    const fan = new THREE.Group();
    fan.position.x = 1.62;
    const bladeGeo = new THREE.BoxGeometry(0.04, 0.88, 0.14);
    for (let b = 0; b < (simple ? 0 : 12); b++) {
      const bl = new THREE.Mesh(bladeGeo, bladeMat);
      bl.position.y = 0.52;
      const pivot = new THREE.Group();
      pivot.rotation.x = (b / 12) * Math.PI * 2;
      pivot.add(bl);
      fan.add(pivot);
    }
    eg.add(fan);
    fans.push(fan);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.5, 18).rotateZ(Math.PI / 2), engMat);
    cone.position.x = -2.5;
    eg.add(cone);
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.28), metal);
    pylon.position.set(-0.2, 0.9, 0);
    eg.add(pylon);
    body.add(eg);
  });

  // tailplane + fin
  [1, -1].forEach((sg) => {
    const hs = new THREE.Mesh(
      sweptSurface([[-14.0, 0.4], [-17.6, 6.4], [-18.7, 6.4], [-18.1, 0.4]], 0.16),
      metal
    );
    hs.position.y = 0.75;
    const g = new THREE.Group();
    g.add(hs);
    g.rotation.x = -0.05;
    if (sg < 0) g.scale.z = -1;
    body.add(g);
  });
  const finShape = new THREE.Shape();
  [[-11.4, 1.3], [-16.4, 8.6], [-18.9, 8.6], [-18.7, 1.2]].forEach(([x, y], i) => (i ? finShape.lineTo(x, y) : finShape.moveTo(x, y)));
  finShape.closePath();
  const fin = new THREE.Mesh(
    new THREE.ExtrudeGeometry(finShape, { depth: 0.24, bevelEnabled: false }).translate(0, 0, -0.12),
    new THREE.MeshStandardMaterial({ color: C(brand), roughness: 0.35, metalness: 0.2, envMapIntensity: 1 })
  );
  body.add(fin);
  const stripeShape = new THREE.Shape();
  [[-13.2, 1.6], [-14.2, 1.6], [-17.8, 7.9], [-17.0, 7.9]].forEach(([x, y], i) => (i ? stripeShape.lineTo(x, y) : stripeShape.moveTo(x, y)));
  stripeShape.closePath();
  const stripe = new THREE.Mesh(
    new THREE.ExtrudeGeometry(stripeShape, { depth: 0.27, bevelEnabled: false }).translate(0, 0, -0.135),
    new THREE.MeshStandardMaterial({ color: C(accent), roughness: 0.35, metalness: 0.2 })
  );
  body.add(stripe);
  const glyph = makeCanvas(256, 256);
  const gg = glyph.getContext('2d');
  gg.translate(128, 128);
  gg.rotate(-Math.PI / 4);
  gg.fillStyle = '#ffffff';
  gg.beginPath();
  gg.moveTo(-80, 0); gg.quadraticCurveTo(-80, -14, -60, -14); gg.lineTo(70, -14);
  gg.quadraticCurveTo(100, 0, 70, 14); gg.lineTo(-60, 14); gg.quadraticCurveTo(-80, 14, -80, 0);
  gg.fill();
  [1, -1].forEach((sy) => {
    gg.beginPath();
    gg.moveTo(0, sy * 10); gg.lineTo(-34, sy * 78); gg.lineTo(-12, sy * 78); gg.lineTo(34, sy * 10);
    gg.fill();
    gg.beginPath();
    gg.moveTo(-60, sy * 10); gg.lineTo(-84, sy * 40); gg.lineTo(-68, sy * 40); gg.lineTo(-38, sy * 10);
    gg.fill();
  });
  const glyphMat = new THREE.MeshBasicMaterial({ map: toTexture(glyph, { aniso: 4 }), transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  [1, -1].forEach((sg) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), glyphMat);
    m.position.set(-15.9, 5.6, sg * 0.15);
    if (sg < 0) m.rotation.y = Math.PI;
    body.add(m);
  });
  const beacon = lightSprite('#ff3030', 3);
  beacon.position.set(1, 1.98, 0);
  body.add(beacon);
  const tailStrobe = lightSprite('#ffffff', 3);
  tailStrobe.position.set(-18.9, 8.6, 0);
  body.add(tailStrobe);
  strobes.push(tailStrobe);

  // landing gear (pivot at the top so scale.y retracts it upwards)
  const nose = gearLeg(14.2, 0, [-0.3, 0.3], 1.7, simple);
  const mainL = gearLeg(-1.5, 3.3, [-0.34, 0.34], 0.95, simple);
  const mainR = gearLeg(-1.5, -3.3, [-0.34, 0.34], 0.95, simple);
  const gearGroup = new THREE.Group();
  gearGroup.add(nose.group, mainL.group, mainR.group);
  body.add(gearGroup);
  const wheels = [...nose.wheels, ...mainL.wheels, ...mainR.wheels];

  body.traverse((o) => {
    if (o.isMesh || o.isInstancedMesh) o.castShadow = true;
  });

  return {
    root,
    body,
    // 0 = shut, 1 = open and swung out
    setDoor(f) {
      if (doorPivot) doorPivot.rotation.y = -1.75 * Math.min(1, Math.max(0, f)) * (2 - Math.min(1, Math.max(0, f)));
    },
    setCockpit(on) {
      cockpitHide.forEach((m) => (m.visible = !on));
    },
    // yaw/pitch/roll in rad (pitch: nose up), speed m/s, throttle 0..1, retract 0..1, time s
    update({ yaw = 0, pitch = 0, roll = 0, speed = 0, throttle = 0.3, retract = 0, time = 0, dt = 0.016 }) {
      root.rotation.set(roll, yaw, pitch, 'YZX');
      const spin = (speed / 0.55) * dt;
      wheels.forEach((w) => (w.rotation.z -= spin));
      const fanRate = (3 + throttle * 26) * dt;
      fans.forEach((f) => (f.rotation.x += fanRate));
      gearGroup.scale.y = Math.max(0.001, 1 - retract);
      gearGroup.visible = retract < 0.985;
      const flash = (time % 1.3) < 0.09 || ((time + 0.2) % 1.3) < 0.05;
      strobes.forEach((s) => (s.visible = flash));
      beacon.visible = (time % 1.0) < 0.5;
    },
  };
}
