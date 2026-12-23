import * as THREE from 'three';
import { C, rng, makeCanvas, toTexture, asphaltCanvas, concreteCanvas, glowCanvas, noCull } from './utils.js';
import { ROADS, LOT, PLAZA, TERMINAL, GATE_BOOTH, DEST, SPAWN } from './layout.js';
import { facadeTextures, signTexture, mat } from './buildings.js';

// Everything outside the airfield fence: roads, drop-off, car park, plaza, city, trees, street lights.
// Returns the group and the collider list (boxes: x0 z0 x1 z1 h).

const rect = (x0, z0, x1, z1, y, material) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), material);
  m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  m.receiveShadow = true;
  return m;
};

const POLY = (f) => ({ polygonOffset: true, polygonOffsetFactor: -f, polygonOffsetUnits: -f });

function windowTextures() {
  const c = makeCanvas(256, 256);
  const g = c.getContext('2d');
  const e = makeCanvas(256, 256);
  const ge = e.getContext('2d');
  g.fillStyle = '#1c2a3d';
  g.fillRect(0, 0, 256, 256);
  ge.fillStyle = '#000';
  ge.fillRect(0, 0, 256, 256);
  const r = rng(5);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const lit = r() < 0.36;
      g.fillStyle = lit ? '#e9d5ac' : r() < 0.5 ? '#3a577a' : '#2f4a69';
      g.fillRect(x * 32 + 4, y * 32 + 6, 24, 20);
      if (lit) {
        ge.fillStyle = `rgb(255,${180 + ((r() * 50) | 0)},${110 + ((r() * 60) | 0)})`;
        ge.fillRect(x * 32 + 4, y * 32 + 6, 24, 20);
      }
    }
  }
  return { map: toTexture(c, { aniso: 4 }), emissive: toTexture(e, { aniso: 4 }) };
}

function stripeTexture() {
  const c = makeCanvas(256, 32);
  const g = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#f4f4f0' : '#d8281f';
    g.fillRect(i * 32, 0, 32, 32);
  }
  return toTexture(c, { aniso: 4 });
}

export function buildLandside(quality = 'high') {
  const group = new THREE.Group();
  const colliders = [];
  const R = rng(2024);

  // ---- surfaces ---------------------------------------------------------------------------
  const asphalt = toTexture(asphaltCanvas(), { repeat: [1, 1] });
  const roadMat = (rx, rz) => {
    const t = asphalt.clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, rz);
    return new THREE.MeshStandardMaterial({ map: t, color: C('#565c66'), roughness: 0.3, envMapIntensity: 1.6, ...POLY(1) });
  };
  const concrete = (rx, rz) => {
    const t = toTexture(concreteCanvas(), { repeat: [rx, rz] });
    return new THREE.MeshStandardMaterial({ map: t, color: C('#8c929a'), roughness: 0.4, envMapIntensity: 1.3, ...POLY(1) });
  };

  // road surfaces are drawn as non-overlapping pieces so crossings do not flicker
  const DRAW = [
    { x0: -1400, z0: -389, x1: 1800, z1: -371 },
    { x0: -126, z0: -371, x1: -114, z1: -274 },
    { x0: -126, z0: -262, x1: -114, z1: -180 },
    { x0: -126, z0: -274, x1: 526, z1: -262 },
    { x0: 514, z0: -371, x1: 526, z1: -274 },
  ];
  DRAW.forEach((r) => {
    const horizontal = r.x1 - r.x0 > r.z1 - r.z0;
    const len = Math.max(r.x1 - r.x0, r.z1 - r.z0);
    const wid = Math.min(r.x1 - r.x0, r.z1 - r.z0);
    group.add(rect(r.x0, r.z0, r.x1, r.z1, 0.05, roadMat(horizontal ? len / 18 : wid / 18, horizontal ? wid / 18 : len / 18)));
  });
  // pavements along the roads and in front of the terminal
  const walk = concrete(1, 1);
  const pav = (x0, z0, x1, z1) => {
    const m = rect(x0, z0, x1, z1, 0.09, walk.clone());
    m.material.map = toTexture(concreteCanvas(), { repeat: [Math.max(1, (x1 - x0) / 8), Math.max(1, (z1 - z0) / 8)] });
    group.add(m);
  };
  pav(-1400, -394, 1800, -389); // main road, north verge
  pav(-1400, -371, 1800, -366);
  pav(-126, -262, 526, -246); // in front of the terminal
  pav(PLAZA.x0, PLAZA.z0, PLAZA.x1, PLAZA.z1);
  pav(10, -286, 430, -276);

  // car park surface
  group.add(rect(LOT.x0, LOT.z0, LOT.x1, LOT.z1, 0.05, roadMat((LOT.x1 - LOT.x0) / 18, (LOT.z1 - LOT.z0) / 18)));

  // paint: dashed centre lines, edge lines, car park bays
  const white = new THREE.MeshStandardMaterial({ color: C('#eeeeea'), roughness: 0.7, ...POLY(3) });
  const yellow = new THREE.MeshStandardMaterial({ color: C('#f0c419'), roughness: 0.7, ...POLY(3) });
  const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const inst = (material, items) => {
    const m = new THREE.InstancedMesh(quad, material, items.length);
    const d = new THREE.Object3D();
    items.forEach(([x, z, sx, sz], i) => {
      d.position.set(x, 0.075, z);
      d.scale.set(sx, 1, sz);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
    });
    m.receiveShadow = true;
    return m;
  };
  const dashes = [];
  const edges = [];
  ROADS.forEach((r) => {
    const horizontal = r.x1 - r.x0 > r.z1 - r.z0;
    if (horizontal) {
      const zc = (r.z0 + r.z1) / 2;
      for (let x = r.x0 + 10; x < r.x1 - 10; x += 12) dashes.push([x, zc, 5, 0.18]);
      edges.push([(r.x0 + r.x1) / 2, r.z0 + 0.6, r.x1 - r.x0, 0.15], [(r.x0 + r.x1) / 2, r.z1 - 0.6, r.x1 - r.x0, 0.15]);
    } else {
      const xc = (r.x0 + r.x1) / 2;
      for (let z = r.z0 + 6; z < r.z1 - 6; z += 12) dashes.push([xc, z, 0.18, 5]);
      edges.push([r.x0 + 0.6, (r.z0 + r.z1) / 2, 0.15, r.z1 - r.z0], [r.x1 - 0.6, (r.z0 + r.z1) / 2, 0.15, r.z1 - r.z0]);
    }
  });
  group.add(inst(yellow, dashes), inst(white, edges));

  // bays: three double rows
  const bays = [];
  const rowZ = [-349.4, -332, -314.6, -297.2]; // bay centres (z) of the 4 car rows; rows 1-2 and 3-4 face each other
  const bayW = 3;
  const nBays = Math.floor((LOT.x1 - LOT.x0 - 8) / bayW);
  const x00 = LOT.x0 + 4;
  [[-352, -346.8], [-339.2, -329.2], [-322.2, -312], [-304.8, -294.4]].forEach(([za, zb]) => {
    for (let i = 0; i <= nBays; i++) bays.push([x00 + i * bayW, (za + zb) / 2, 0.12, zb - za]);
  });
  group.add(inst(white, bays));

  // parked cars
  const carCount = quality === 'low' ? 110 : 220;
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1.85, 0.75, 4.4), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.5, envMapIntensity: 1.3 }), carCount);
  const cabin = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.55, 2.2), new THREE.MeshStandardMaterial({ color: C('#0e1520'), roughness: 0.06, metalness: 0.9, envMapIntensity: 1.5 }), carCount);
  const palette = ['#d8dde3', '#1b1e24', '#9aa3ad', '#b32024', '#1d4a9c', '#e8e8e4', '#3a4048', '#2f6b4a', '#c7a14a'];
  const dd = new THREE.Object3D();
  const col = new THREE.Color();
  let n = 0;
  const rows = [[-349.4, 1], [-336.6, -1], [-327.8, 1], [-317.2, -1], [-309.4, 1], [-299.6, -1]];
  let guard = 0;
  while (n < carCount && guard++ < 6000) {
    const [rz, dir] = rows[Math.floor(R() * rows.length)];
    const bx = x00 + Math.floor(R() * nBays) * bayW + bayW / 2;
    const key = `${rz}|${bx}`;
    if (!buildTaken.has(key)) {
      buildTaken.add(key);
      dd.position.set(bx, 0.62, rz);
      dd.rotation.set(0, 0, 0);
      dd.updateMatrix();
      body.setMatrixAt(n, dd.matrix);
      dd.position.set(bx, 1.2, rz - dir * 0.2);
      dd.updateMatrix();
      cabin.setMatrixAt(n, dd.matrix);
      col.set(C(palette[Math.floor(R() * palette.length)]));
      body.setColorAt(n, col);
      colliders.push({ x0: bx - 1.0, x1: bx + 1.0, z0: rz - 2.3, z1: rz + 2.3, h: 2 });
      n++;
    }
  }
  buildTaken.clear();
  body.count = n;
  cabin.count = n;
  body.castShadow = true;
  cabin.castShadow = true;
  group.add(body, cabin);

  // ---- terminal, landside face ---------------------------------------------------------------
  const ft = facadeTextures();
  const len = TERMINAL.x1 - TERMINAL.x0;
  ft.map.repeat.set(len / 30, 1);
  ft.emissive.repeat.set(len / 30, 1);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(len, 15),
    new THREE.MeshStandardMaterial({ map: ft.map, emissiveMap: ft.emissive, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 1.5, roughness: 0.1, metalness: 0.5, envMapIntensity: 1.4 })
  );
  face.position.set((TERMINAL.x0 + TERMINAL.x1) / 2, 7.5, TERMINAL.z0 - 0.25);
  face.rotation.y = Math.PI;
  group.add(face);
  const canopyMat = mat('#e9edf2', { roughness: 0.25, metalness: 0.6, envMapIntensity: 1.6 });
  [[150, 290], [330, 410]].forEach(([a, b]) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(b - a, 0.7, 16), canopyMat);
    slab.position.set((a + b) / 2, 8.6, TERMINAL.z0 - 8);
    slab.castShadow = true;
    group.add(slab);
    for (let x = a + 4; x <= b - 3; x += 28) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 8.4, 12), canopyMat);
      c.position.set(x, 4.2, TERMINAL.z0 - 15);
      c.castShadow = true;
      group.add(c);
      colliders.push({ x: x, z: TERMINAL.z0 - 15, r: 0.5, h: 20 });
    }
  });
  [['DEPARTURES', 220], ['ARRIVALS', 370]].forEach(([t, x]) => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(46, 3.6), new THREE.MeshBasicMaterial({ map: signTexture(t), toneMapped: false }));
    s.position.set(x, 11.6, TERMINAL.z0 - 0.45);
    s.rotation.y = Math.PI;
    group.add(s);
  });

  // ---- city beyond the main road ----------------------------------------------------------------
  const wt = windowTextures();
  // one shared material; each building scales its own UVs so windows keep a constant size
  wt.map.wrapS = wt.map.wrapT = THREE.RepeatWrapping;
  wt.emissive.wrapS = wt.emissive.wrapT = THREE.RepeatWrapping;
  const wallMat = new THREE.MeshStandardMaterial({ map: wt.map, emissiveMap: wt.emissive, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 1.3, roughness: 0.2, metalness: 0.5, envMapIntensity: 1.5 });
  const scaleUV = (geo, w, d, h) => {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const face = Math.floor(i / 4); // px, nx, py, ny, pz, nz
      const rx = face < 2 ? d / 24 : face < 4 ? 1 : w / 24;
      uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * (face >= 2 && face < 4 ? 1 : h / 30));
    }
    uv.needsUpdate = true;
    return geo;
  };
  const roofM = mat('#2a2f37', { roughness: 0.8 });
  const nB = quality === 'low' ? 18 : 34;
  const buildings = [];
  for (let i = 0; i < nB; i++) {
    const w = 26 + R() * 40;
    const d = 26 + R() * 34;
    const h = 36 + Math.pow(R(), 1.6) * 150;
    const x = -900 + R() * 2400;
    const z = -440 - R() * 380;
    if (buildings.some((b) => Math.abs(b.x - x) < (b.w + w) / 2 + 14 && Math.abs(b.z - z) < (b.d + d) / 2 + 14)) continue;
    buildings.push({ x, z, w, d, h });
    const m = new THREE.Mesh(scaleUV(new THREE.BoxGeometry(w, h, d), w, d, h), [wallMat, wallMat, roofM, roofM, wallMat, wallMat]);
    m.position.set(x, h / 2, z);
    m.castShadow = true;
    group.add(m);
    if (h > 90) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 14, 6), mat('#9aa0a8'));
      mast.position.set(x, h + 7, z);
      group.add(mast);
    }
    colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h });
  }

  // ---- street lights ------------------------------------------------------------------------------
  const lamps = [];
  for (let x = -700; x <= 1000; x += 45) lamps.push([x, -393], [x + 22, -367]);
  for (let x = -90; x <= 500; x += 30) lamps.push([x, -277], [x, -259]);
  for (let z = -370; z <= -190; z += 36) lamps.push([-130, z], [-110, z]);
  [[-100, -318], [-48, -318], [-100, -286], [-48, -286], [-74, -300]].forEach((p) => lamps.push(p));
  const poleGeo = new THREE.CylinderGeometry(0.1, 0.16, 9, 8);
  poleGeo.translate(0, 4.5, 0);
  const poles = new THREE.InstancedMesh(poleGeo, mat('#7d848c', { metalness: 0.6, roughness: 0.4 }), lamps.length);
  const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.1, 0.12), mat('#7d848c', { metalness: 0.6 }), lamps.length);
  const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.12, 0.4), new THREE.MeshBasicMaterial({ color: C('#fff1d0'), toneMapped: false }), lamps.length);
  const pos = new Float32Array(lamps.length * 3);
  const pools = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: toTexture(glowCanvas(), { aniso: 1 }), color: C('#ffb866'), transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false, ...POLY(4) }),
    lamps.length
  );
  lamps.forEach(([x, z], i) => {
    const toward = z < -330 ? (z < -380 ? 1 : -1) : 0; // arm leans over the road
    dd.rotation.set(0, 0, 0);
    dd.scale.set(1, 1, 1);
    dd.position.set(x, 0, z);
    dd.updateMatrix();
    poles.setMatrixAt(i, dd.matrix);
    dd.position.set(x, 9, z + toward * 0.8);
    dd.updateMatrix();
    arms.setMatrixAt(i, dd.matrix);
    dd.position.set(x, 8.9, z + toward * 1.5);
    dd.updateMatrix();
    heads.setMatrixAt(i, dd.matrix);
    pos.set([x, 8.7, z + toward * 1.5], i * 3);
    dd.position.set(x, 0.1, z + toward * 3);
    dd.scale.set(24, 1, 24);
    dd.updateMatrix();
    pools.setMatrixAt(i, dd.matrix);
  });
  dd.scale.set(1, 1, 1);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const glows = new THREE.Points(
    lg,
    new THREE.PointsMaterial({ size: 16, color: C('#ffd49a'), map: toTexture(glowCanvas(), { aniso: 1 }), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85, fog: false })
  );
  group.add(poles, arms, heads, pools, glows);

  // ---- airside gate: booth, barrier arm, sign ------------------------------------------------------
  const booth = new THREE.Group();
  const bw = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 2.6), mat('#dfe4ea', { roughness: 0.5 }));
  bw.position.y = 1.4;
  const bg = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.1, 2.0), new THREE.MeshStandardMaterial({ color: C('#10243d'), emissive: C('#ffcf86'), emissiveIntensity: 1.0, roughness: 0.1, metalness: 0.5 }));
  bg.position.y = 1.7;
  const br = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, 3.4), mat('#2b3a52'));
  br.position.y = 2.9;
  booth.add(bw, bg, br);
  booth.position.set(GATE_BOOTH.x + 9, 0, GATE_BOOTH.z);
  booth.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  group.add(booth);
  colliders.push({ x0: GATE_BOOTH.x + 7.6, x1: GATE_BOOTH.x + 10.4, z0: GATE_BOOTH.z - 1.4, z1: GATE_BOOTH.z + 1.4, h: 4 });
  const armPivot = new THREE.Group();
  armPivot.position.set(GATE_BOOTH.x + 6, 1.05, GATE_BOOTH.z);
  const stripe = stripeTexture();
  stripe.wrapS = THREE.RepeatWrapping;
  stripe.repeat.set(2, 1);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(12, 0.2, 0.2), new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.5 }));
  arm.position.x = -6;
  armPivot.add(arm);
  group.add(armPivot);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, 0.5), mat('#2b3a52'));
  post.position.set(GATE_BOOTH.x + 6, 0.6, GATE_BOOTH.z);
  group.add(post);
  const gsign = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.1), new THREE.MeshBasicMaterial({ map: signTexture('AIRSIDE  -  AIRCRAFT STANDS'), toneMapped: false }));
  gsign.position.set(GATE_BOOTH.x, 5.6, GATE_BOOTH.z - 14);
  gsign.rotation.y = Math.PI;
  group.add(gsign);
  [-6, 6].forEach((dx) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5.6, 8), mat('#7d848c', { metalness: 0.6 }));
    p.position.set(GATE_BOOTH.x + dx, 2.8, GATE_BOOTH.z - 14);
    group.add(p);
  });

  // ---- plaza props: benches, planters, a welcome board ---------------------------------------------------
  const benchM = mat('#59463a', { roughness: 0.8 });
  const iron = mat('#23272d', { metalness: 0.6 });
  [[-96, -314], [-52, -314], [-96, -290]].forEach(([x, z]) => {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.6), benchM);
    seat.position.set(x, 0.5, z);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 0.06), benchM);
    back.position.set(x, 0.85, z - 0.28);
    const legs = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.46, 0.5), iron);
    legs.position.set(x, 0.23, z);
    [seat, back, legs].forEach((m) => {
      m.castShadow = true;
      group.add(m);
    });
    colliders.push({ x0: x - 1.1, x1: x + 1.1, z0: z - 0.4, z1: z + 0.4, h: 1 });
  });
  const leaf = mat('#3f7a3b', { roughness: 0.9 });
  [[-104, -304], [-44, -304], [-104, -284], [-44, -284]].forEach(([x, z]) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.65, 0.8, 14), mat('#b9bfc6', { roughness: 0.5 }));
    pot.position.set(x, 0.4, z);
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 9), leaf);
    bush.position.set(x, 1.3, z);
    bush.scale.y = 0.8;
    [pot, bush].forEach((m) => {
      m.castShadow = true;
      group.add(m);
    });
    colliders.push({ x, z, r: 0.85, h: 2 });
  });
  const boardC = makeCanvas(1024, 512);
  const bg2 = boardC.getContext('2d');
  const gr = bg2.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#0d2a52');
  gr.addColorStop(1, '#08182f');
  bg2.fillStyle = gr;
  bg2.fillRect(0, 0, 1024, 512);
  bg2.fillStyle = '#5aa9ff';
  bg2.fillRect(0, 488, 1024, 24);
  bg2.fillStyle = '#ffffff';
  bg2.font = '800 84px Arial, sans-serif';
  bg2.fillText('SkyWorld', 54, 130);
  bg2.font = '600 40px Arial, sans-serif';
  bg2.fillStyle = '#bcd6ff';
  bg2.fillText('International Airport', 58, 186);
  bg2.fillStyle = '#ffffff';
  bg2.font = '600 46px Arial, sans-serif';
  bg2.fillText('Aircraft Stand 7  >>  Airside', 58, 300);
  bg2.fillText('Departures  >>  Terminal', 58, 372);
  bg2.fillStyle = '#9fb8dd';
  bg2.font = '500 32px Arial, sans-serif';
  bg2.fillText('Walk, drive the car or ride the bike', 58, 440);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.5), new THREE.MeshBasicMaterial({ map: toTexture(boardC, { aniso: 8 }), toneMapped: false }));
  board.position.set(-72, 3.2, -281.4);
  group.add(board);
  [-3, 3].forEach((dx) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.2, 0.2), iron);
    p.position.set(-72 + dx, 1.6, -281.4);
    group.add(p);
  });
  colliders.push({ x0: -75.4, x1: -68.6, z0: -281.8, z1: -281.0, h: 5 });

  // ---- trees -------------------------------------------------------------------------------------------
  const blocked = (x, z, m = 0) => {
    for (const r of ROADS) if (x > r.x0 - 8 - m && x < r.x1 + 8 + m && z > r.z0 - 8 - m && z < r.z1 + 8 + m) return true;
    if (x > LOT.x0 - 6 && x < LOT.x1 + 6 && z > LOT.z0 - 6 && z < LOT.z1 + 6) return true;
    if (x > PLAZA.x0 - 4 && x < PLAZA.x1 + 4 && z > PLAZA.z0 - 4 && z < PLAZA.z1 + 4) return true;
    if (x > TERMINAL.x0 - 40 && x < TERMINAL.x1 + 40 && z > -300 && z < -170) return true;
    for (const b of buildings) if (Math.abs(b.x - x) < b.w / 2 + 6 && Math.abs(b.z - z) < b.d / 2 + 6) return true;
    return false;
  };
  const nTrees = quality === 'low' ? 260 : 620;
  const trunkG = new THREE.CylinderGeometry(0.4, 0.6, 5, 5);
  trunkG.translate(0, 2.5, 0);
  const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: C('#5b4632'), roughness: 1 }), nTrees);
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), nTrees);
  let tn = 0;
  const place = (x, z) => {
    if (tn >= nTrees) return;
    const s = 0.7 + R() * 0.9;
    dd.position.set(x, 0, z);
    dd.rotation.set(0, R() * 6, 0);
    dd.scale.set(s, s, s);
    dd.updateMatrix();
    trunks.setMatrixAt(tn, dd.matrix);
    dd.position.y = 5.5 * s;
    dd.scale.set(3.4 * s, 4.2 * s, 3.4 * s);
    dd.updateMatrix();
    crowns.setMatrixAt(tn, dd.matrix);
    col.setHSL(0.24 + R() * 0.08, 0.38 + R() * 0.15, 0.28 + R() * 0.12);
    col.convertSRGBToLinear && THREE.REVISION < 152 && col.convertSRGBToLinear();
    crowns.setColorAt(tn, col);
    tn++;
  };
  let tries = 0;
  while (tn < nTrees * 0.62 && tries++ < 8000) {
    const x = -1300 + R() * 2900;
    const z = -330 - R() * 130 - (R() < 0.35 ? R() * 400 : 0);
    if (!blocked(x, z)) place(x, z);
  }
  tries = 0;
  while (tn < nTrees * 0.85 && tries++ < 4000) {
    const x = -1300 + R() * 2900;
    const z = 95 + R() * 420; // belt south of the runway, frames the take-off
    place(x, z);
  }
  tries = 0;
  while (tn < nTrees && tries++ < 4000) {
    const x = DEST.x - 1400 + R() * 2800;
    const z = DEST.z + (R() < 0.5 ? 1 : -1) * (110 + R() * 380);
    place(x, z);
  }
  trunks.count = tn;
  crowns.count = tn;
  group.add(trunks, crowns);

  noCull(group);
  return {
    group,
    colliders,
    gate: { arm: armPivot, x: GATE_BOOTH.x, z: GATE_BOOTH.z },
  };
}

const buildTaken = new Set();
