import * as THREE from 'three';
import { C, rng, makeCanvas, toTexture, glowCanvas, noCull } from './utils.js';
import { buildAirplane } from './airplane.js';

export const mat = (hex, o = {}) => new THREE.MeshStandardMaterial({ color: C(hex), roughness: 0.6, metalness: 0.1, ...o });

export function facadeTextures() {
  const w = 1024;
  const h = 256;
  const a = makeCanvas(w, h);
  const e = makeCanvas(w, h);
  const g = a.getContext('2d');
  const ge = e.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#7fb2ec');
  grad.addColorStop(0.6, '#3d6aa6');
  grad.addColorStop(1, '#1f3a63');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  ge.fillStyle = '#000';
  ge.fillRect(0, 0, w, h);
  const r = rng(31);
  // warm interior light behind glass
  for (let x = 0; x < w; x += 32) {
    if (r() < 0.85) {
      ge.fillStyle = `rgba(255,${190 + r() * 40},${120 + r() * 60},${0.25 + r() * 0.3})`;
      ge.fillRect(x + 2, 150, 28, 96);
      ge.fillStyle = `rgba(255,214,160,${0.1 + r() * 0.1})`;
      ge.fillRect(x + 2, 20, 28, 120);
    }
  }
  // mullions and transoms
  g.fillStyle = '#e7ebef';
  for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 3, h);
  [0, 84, 168, 253].forEach((y) => g.fillRect(0, y, w, 3));
  // soft sky streaks
  g.fillStyle = 'rgba(255,230,200,0.18)';
  for (let i = 0; i < 9; i++) g.fillRect(r() * w, 0, 40 + r() * 120, h);
  return {
    map: toTexture(a, { repeat: [14, 1], aniso: 8 }),
    emissive: toTexture(e, { repeat: [14, 1], aniso: 4 }),
  };
}

export function signTexture(text) {
  const c = makeCanvas(2048, 160);
  const g = c.getContext('2d');
  g.fillStyle = '#0d2a52';
  g.fillRect(0, 0, 2048, 160);
  g.fillStyle = '#ffffff';
  g.font = '700 92px "Helvetica Neue", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 1024, 86);
  g.fillStyle = '#5aa9ff';
  g.fillRect(0, 148, 2048, 12);
  return toTexture(c, { aniso: 8 });
}

export function buildTerminal(quality = 'high') {
  const group = new THREE.Group();
  const X0 = 10;
  const X1 = 430;
  const len = X1 - X0;
  const cx = (X0 + X1) / 2;

  // solid core behind the glass
  const core = new THREE.Mesh(new THREE.BoxGeometry(len, 15, 62), mat('#c9ced4', { roughness: 0.85 }));
  core.position.set(cx, 7.5, -215);
  group.add(core);

  // glass curtain wall facing the apron
  const ft = facadeTextures();
  ft.map.repeat.set(len / 30, 1);
  ft.emissive.repeat.set(len / 30, 1);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(len, 15),
    new THREE.MeshStandardMaterial({
      map: ft.map, emissiveMap: ft.emissive, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 1.7,
      roughness: 0.08, metalness: 0.55, envMapIntensity: 1.5,
    })
  );
  glass.position.set(cx, 7.5, -183.8);
  group.add(glass);

  // two long overlapping chrome vaults. The ridge rises in the middle and tapers to the ends,
  // so the roofline reads as a sweeping arc like the reference.
  const vault = (xa, xb, crest, rear, lift) => {
    const sh = new THREE.Shape();
    sh.moveTo(-166, 17.4 + lift);
    sh.quadraticCurveTo(-198, crest, -252, rear);
    sh.lineTo(-252, rear - 1.7);
    sh.quadraticCurveTo(-198, crest - 2.4, -166, 15.6 + lift);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: xb - xa, bevelEnabled: false, curveSegments: 20, steps: 48 });
    g.rotateY(-Math.PI / 2); // shape x -> world z, extrusion -> -x
    g.translate(xb, 0, 0);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const u = Math.min(1, Math.max(0, (p.getX(k) - xa) / (xb - xa)));
      const f = Math.pow(Math.sin(Math.PI * u), 0.55);
      const y = p.getY(k);
      p.setY(k, 10 + (y - 10) * (0.22 + 0.78 * f));
    }
    g.computeVertexNormals();
    return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: C('#dfe8f4'), roughness: 0.18, metalness: 0.85, envMapIntensity: 2.2 }));
  };
  group.add(vault(X0 - 20, X0 + len * 0.62, 36, 14.5, 0), vault(X0 + len * 0.36, X1 + 20, 33, 13, -1.2));

  // columns
  const colGeo = new THREE.CylinderGeometry(0.5, 0.5, 16.6, 10);
  const cols = new THREE.InstancedMesh(colGeo, mat('#dfe3e7', { roughness: 0.4, metalness: 0.4 }), Math.floor(len / 14) + 1);
  const d = new THREE.Object3D();
  for (let i = 0; i < cols.count; i++) {
    d.position.set(X0 + i * 14, 8.3, -172.5);
    d.updateMatrix();
    cols.setMatrixAt(i, d.matrix);
  }
  group.add(cols);

  // warm glow along the foot of the glass
  const gl = [];
  for (let x = X0; x <= X1; x += 5) gl.push(x, 1.4, -179.5);
  const gg = new THREE.BufferGeometry();
  gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(gl), 3));
  const gp = new THREE.Points(
    gg,
    new THREE.PointsMaterial({ size: 5, color: C('#ffd9a0'), map: toTexture(glowCanvas(), { aniso: 1 }), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 })
  );
  gp.frustumCulled = false;
  group.add(gp);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(92, 7.2),
    new THREE.MeshBasicMaterial({ map: signTexture('INTERNATIONAL AIRPORT'), toneMapped: false })
  );
  sign.position.set(cx, 20.2, -165.4);
  group.add(sign);

  // jet bridges and parked aircraft
  const gates = [70, 155, 240, 325, 400];
  const bridgeMat = mat('#d9dde2', { roughness: 0.5, metalness: 0.3 });
  const parked = [];
  gates.forEach((gx, i) => {
    const br = new THREE.Group();
    const tunnel = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3, 34), bridgeMat);
    tunnel.position.set(gx - 2.6, 5.2, -160);
    br.add(tunnel);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 3.2, 16), bridgeMat);
    cab.position.set(gx - 2.6, 5.2, -142.5);
    br.add(cab);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 4, 8), mat('#555b63'));
    leg.position.set(gx - 2.6, 2, -145);
    br.add(leg);
    group.add(br);
    if (i !== 3) {
      const p = buildAirplane({ brand: '#1747c9', accent: '#6fb4ff', simple: true });
      p.root.position.set(gx, 0, -128 + 19.5);
      p.root.rotation.y = Math.PI / 2;
      p.body.traverse((o) => { if (o.castShadow) o.castShadow = false; });
      p.update({});
      group.add(p.root);
      parked.push(p);
    }
  });
  // remote stands on both sides of the terminal, as in the reference
  const remote = quality === 'low' ? [-60, 490] : [-60, -240, 490, 580, 670];
  remote.forEach((gx, i) => {
    const p = buildAirplane({ brand: '#1747c9', accent: '#6fb4ff', simple: true });
    p.root.position.set(gx, 0, -118 + 19.5);
    p.root.rotation.y = Math.PI / 2 + (gx < 0 ? 0.12 : -0.12);
    p.body.traverse((o) => { if (o.castShadow) o.castShadow = false; });
    p.update({});
    group.add(p.root);
    parked.push(p);
  });
  noCull(group);
  return { group, parked };
}

export function buildTower() {
  const g = new THREE.Group();
  const TX = 197.5;
  const TZ = -172;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.6, 62, 20), mat('#e4e8ec', { roughness: 0.35, metalness: 0.3, envMapIntensity: 1.4 }));
  shaft.position.set(TX, 31, TZ);
  g.add(shaft);
  const cabProfile = [[3.2, 0], [6.8, 3], [8.4, 5.5], [8.4, 9], [6.2, 11]].map(([r, y]) => new THREE.Vector2(r, y));
  const cab = new THREE.Mesh(new THREE.LatheGeometry(cabProfile, 28), mat('#eef1f4', { roughness: 0.3, metalness: 0.4, envMapIntensity: 1.4 }));
  cab.position.set(TX, 60, TZ);
  g.add(cab);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(8.5, 8.5, 3.8, 32, 1, true),
    new THREE.MeshStandardMaterial({ color: C('#15304f'), roughness: 0.05, metalness: 0.8, emissive: C('#4aa8ff'), emissiveIntensity: 1.6, envMapIntensity: 1.6 })
  );
  band.position.set(TX, 66.5, TZ);
  g.add(band);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 7.4, 2.2, 28), mat('#eef1f4', { metalness: 0.4 }));
  top.position.set(TX, 69.4, TZ);
  g.add(top);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 12, 6), mat('#9aa0a8'));
  mast.position.set(TX, 76, TZ);
  g.add(mast);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(8.6, 0.22, 8, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: C('#6cc0ff'), toneMapped: false }));
  ring.position.set(TX, 60.2, TZ);
  g.add(ring);
  return g;
}

export function buildHangars() {
  const g = new THREE.Group();
  [[900, -150], [990, -150]].forEach(([x, z]) => {
    const w = 70;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, 12, 54), mat('#b8bec6', { roughness: 0.7 }));
    body.position.set(x, 6, z);
    g.add(body);
    const roof = new THREE.Mesh(
      new THREE.CylinderGeometry(27, 27, w, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2),
      mat('#9aa2ab', { roughness: 0.5, metalness: 0.4 })
    );
    roof.scale.set(1, 0.4, 1);
    roof.position.set(x, 12, z);
    g.add(roof);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(52, 10), mat('#7b8794', { roughness: 0.6 }));
    door.position.set(x, 5.2, z + 27.1);
    g.add(door);
  });
  return g;
}

export function vehicle(color, len = 5, h = 2.2) {
  const v = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(len, h, 2.3), mat(color, { roughness: 0.5, metalness: 0.2 }));
  body.position.y = 0.9 + h / 2;
  v.add(body);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(len * 0.3, h * 0.8, 2.2), mat('#1a2535', { roughness: 0.1, metalness: 0.6 }));
  cab.position.set(len * 0.32, 0.9 + h * 0.9, 0);
  v.add(cab);
  const wg = new THREE.CylinderGeometry(0.55, 0.55, 0.4, 12).rotateX(Math.PI / 2);
  const wm = mat('#15171a', { roughness: 0.9 });
  [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
    const w = new THREE.Mesh(wg, wm);
    w.position.set(sx * len * 0.34, 0.55, sz * 1.1);
    v.add(w);
  }));
  return v;
}

export function buildApronLife() {
  const g = new THREE.Group();
  const still = [
    ['#ffcc00', 5, 102, -106, 0.2], ['#e3e6ea', 6, 182, -112, 1.4], ['#ff7a1a', 4, 270, -104, 3.0],
    ['#ffcc00', 5, 356, -110, -0.4], ['#e3e6ea', 7, 430, -100, 0.1], ['#d93a2b', 6, 312, -96, 2.2],
  ];
  still.forEach(([c, l, x, z, ry]) => {
    const v = vehicle(c, l);
    v.position.set(x, 0.05, z);
    v.rotation.y = ry;
    g.add(v);
  });
  // floodlight masts along the apron
  const N = 18;
  const mastGeo = new THREE.CylinderGeometry(0.28, 0.4, 26, 8);
  const headGeo = new THREE.BoxGeometry(5, 1, 0.6);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff1d0, toneMapped: false });
  const masts = new THREE.InstancedMesh(mastGeo, mat('#8f969e', { metalness: 0.5 }), N);
  const heads = new THREE.InstancedMesh(headGeo, headMat, N);
  const d = new THREE.Object3D();
  for (let i = 0; i < N; i++) {
    d.position.set(-280 + i * 52, 13, -90);
    d.updateMatrix();
    masts.setMatrixAt(i, d.matrix);
    d.position.set(-280 + i * 52, 26.4, -90.6);
    d.updateMatrix();
    heads.setMatrixAt(i, d.matrix);
  }
  g.add(masts, heads);
  noCull(g);
  return { group: g };
}

// Ground support around the player's aircraft: fuel truck, baggage carts, cones, chocks.
// (px, pz) is the aircraft root; the nose points to +Z.
export function buildStandProps(px, pz) {
  const g = new THREE.Group();
  const fuel = vehicle('#e8ebef', 8, 2.6);
  fuel.position.set(px + 19, 0.05, pz + 4);
  fuel.rotation.y = Math.PI / 2 + 0.1;
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 5.6, 20).rotateZ(Math.PI / 2), mat('#d6dae0', { roughness: 0.25, metalness: 0.6 }));
  tank.position.set(-0.8, 2.6, 0);
  fuel.add(tank);
  g.add(fuel);
  const cartMat = mat('#2a3038', { roughness: 0.7 });
  const bag = mat('#c8452d', { roughness: 0.8 });
  for (let i = 0; i < 3; i++) {
    const cart = new THREE.Group();
    const bed = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.25, 1.8), cartMat);
    bed.position.y = 0.55;
    cart.add(bed);
    const load = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 1.5), bag);
    load.position.y = 1.2;
    cart.add(load);
    cart.position.set(px + 16, 0.05, pz - 14 + i * -4.2);
    cart.rotation.y = Math.PI / 2;
    g.add(cart);
  }
  const tug = vehicle('#ffcc00', 4.4, 2.0);
  tug.position.set(px + 15.5, 0.05, pz - 4);
  tug.rotation.y = Math.PI / 2;
  g.add(tug);
  // cones around the wing tips and the nose
  const coneGeo = new THREE.ConeGeometry(0.28, 0.7, 10);
  const coneMat = mat('#ff6a1a', { roughness: 0.6 });
  [[-17.5, 1], [17.5, 1], [0, 21.5], [-3, 21.5], [3, 21.5], [-17.5, 12], [17.5, 12]].forEach(([dx, dz]) => {
    const c = new THREE.Mesh(coneGeo, coneMat);
    c.position.set(px + dx, 0.38, pz + dz);
    g.add(c);
  });
  noCull(g);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return g;
}

// Air stairs. Origin on the ground, the stairs climb toward -X in local space, the platform
// touches the aircraft at +X. Rotation is applied by the caller.
export function buildAirStairs() {
  const g = new THREE.Group();
  const steel = mat('#cfd5dc', { roughness: 0.4, metalness: 0.5 });
  const tread = mat('#3b4149', { roughness: 0.8 });
  const rail = mat('#f2b61e', { roughness: 0.5, metalness: 0.3 });
  const top = 2.9;
  const run = 5.4;
  const n = 15;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const step = new THREE.Mesh(new THREE.BoxGeometry(run / n + 0.05, 0.1, 1.25), tread);
    step.position.set(-t * run, t * top, 0);
    g.add(step);
  }
  const platform = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 1.9), steel);
  platform.position.set(-run - 0.85 + 0.0, top, 0);
  platform.position.x = -run - 0.85;
  g.add(platform);
  const ang = Math.atan2(top, run);
  [-1, 1].forEach((s) => {
    const r = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(run, top), 0.06, 0.06), rail);
    r.position.set(-run / 2, top / 2 + 1.0, s * 0.68);
    r.rotation.z = ang;
    g.add(r);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 0.06), rail);
    post.position.set(-run - 1.5, top + 0.5, s * 0.9);
    g.add(post);
    const side = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 0.06), rail);
    side.position.set(-run - 0.85, top + 1.0, s * 0.9);
    g.add(side);
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 2.0), mat('#2c3138'));
  base.position.set(-run - 1.1, 0.5 + top - 1.7, 0);
  const col = new THREE.Mesh(new THREE.BoxGeometry(0.5, top - 0.1, 0.5), steel);
  col.position.set(-run - 1.1, (top - 0.1) / 2, 0);
  g.add(col);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return g;
}
