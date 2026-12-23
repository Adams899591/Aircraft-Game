import * as THREE from 'three';
import { RUNWAY, XC, XC2, STAND, DEST, waterMask } from './layout.js';
import { C, rng, makeCanvas, toTexture, asphaltCanvas, grassCanvas, concreteCanvas, glowCanvas, cloudCanvas, smooth, clamp, lerp, fbm, vnoise } from './utils.js';

export { RUNWAY };

// ---- ground ---------------------------------------------------------------------------------
// One static 44 km sheet. The 20 m grass tile gives close-up detail; vertex colours paint fields,
// woods and dry patches that read from altitude; the north edge dips into the sea.
const GROUND = { cx: 8000, cz: -600, size: 44000 };

export function buildGround(quality) {
  const seg = quality === 'low' ? 150 : 220;
  const geo = new THREE.PlaneGeometry(GROUND.size, GROUND.size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  geo.translate(GROUND.cx, 0, GROUND.cz);
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  const green = C('#7b9a52');
  const deep = C('#4f7a43');
  const dry = C('#a39b66');
  const field = C('#8fae5b');
  const sand = C('#cdbf93');
  const sea = C('#1d5f8f');
  const shallow = C('#3d95a6');
  const tmp = new THREE.Color();
  const airports = [[0, 0], [DEST.x, DEST.z]];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const biome = fbm(x / 2600 + 7, z / 2600 + 3, 3);
    const patch = vnoise(x / 420 + 40, z / 420 + 9);
    const wood = smooth((fbm(x / 900 + 90, z / 900 + 20, 3) - 0.56) / 0.12);
    tmp.copy(green).lerp(field, smooth((patch - 0.35) / 0.3)).lerp(dry, smooth((biome - 0.5) / 0.25) * 0.7).lerp(deep, wood * 0.8);
    // keep the land around both airports plain
    let near = 1;
    airports.forEach(([ax, az]) => {
      near = Math.min(near, smooth((Math.hypot((x - ax) / 1.6, z - az) - 700) / 900));
    });
    tmp.lerp(green, 1 - near);
    const w = waterMask(x, z);
    if (w > 0) {
      tmp.lerp(sand, smooth(1 - Math.abs(w - 0.25) * 6) * 0.9);
      tmp.lerp(w > 0.62 ? sea : shallow, smooth((w - 0.2) / 0.3));
    }
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
    p.setY(i, w > 0.55 ? -1.5 : 0);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const tex = toTexture(grassCanvas(), { repeat: [GROUND.size / 20, GROUND.size / 20] });
  const g = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.96, metalness: 0 }));
  g.receiveShadow = true;
  g.position.y = -0.05;
  g.frustumCulled = false;
  return g;
}

// A far ring of hills that follows the camera, so there is always a skyline.
export function buildHorizon() {
  const N = 180;
  const R = 6600;
  const pos = [];
  const colr = [];
  const idx = [];
  const base = C('#8e7a86');
  const ridge = C('#5a5f8a');
  const warm = C('#c98a72');
  const tmp = new THREE.Color();
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const h = 120 + 520 * Math.pow(fbm(Math.cos(a) * 2.2 + 5, Math.sin(a) * 2.2 + 5, 4), 1.6);
    const glow = Math.max(0, Math.cos(a - Math.atan2(-0.52, 0.85))); // toward the sunset
    pos.push(Math.cos(a) * R, -60, Math.sin(a) * R, Math.cos(a) * R, h, Math.sin(a) * R);
    tmp.copy(base).lerp(warm, Math.pow(glow, 3) * 0.8);
    colr.push(tmp.r, tmp.g, tmp.b);
    tmp.copy(ridge).lerp(warm, Math.pow(glow, 3) * 0.7);
    colr.push(tmp.r, tmp.g, tmp.b);
    if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, depthWrite: false }));
  m.renderOrder = -9;
  m.frustumCulled = false;
  return m;
}

function strip(w, d, y, mat, x, z) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  return m;
}

export function buildAirfield(quality, { terminal = true } = {}) {
  const group = new THREE.Group();
  const asphalt = toTexture(asphaltCanvas(), { repeat: [1, 1] });
  const mk = (rx, rz) => {
    const t = asphalt.clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, rz);
    return new THREE.MeshStandardMaterial({
      map: t,
      color: C('#5d636c'),
      roughness: 0.16, // wet surface: reflects the sunset sky
      metalness: 0.0,
      envMapIntensity: 2.3,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
  };
  const runLen = RUNWAY.x1 - RUNWAY.x0;
  group.add(strip(runLen, RUNWAY.width, 0.04, mk(runLen / 22, RUNWAY.width / 22), 0, 0));
  // shoulders
  const shoulder = new THREE.MeshStandardMaterial({ color: C('#53565a'), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -0.5 });
  group.add(strip(runLen, 7, 0.03, shoulder, 0, RUNWAY.width / 2 + 3.5));
  group.add(strip(runLen, 7, 0.03, shoulder, 0, -RUNWAY.width / 2 - 3.5));

  // taxiway, connectors and apron
  group.add(strip(1100, 24, 0.04, mk(50, 1), -150, -62));
  group.add(strip(24, 62, 0.04, mk(1, 2.8), XC, -31));
  group.add(strip(24, 62, 0.04, mk(1, 2.8), XC2, -31));
  const concrete = toTexture(concreteCanvas(), { repeat: [1080 / 24, 100 / 24] });
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(1080, 104).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: concrete, color: C('#7d838c'), roughness: 0.22, envMapIntensity: 2.0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  );
  apron.position.set(220, 0.05, -128);
  apron.receiveShadow = true;
  group.add(apron);

  // paint
  const paint = new THREE.MeshStandardMaterial({
    color: C('#f2f2ee'), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  const yellow = new THREE.MeshStandardMaterial({
    color: C('#f0c419'), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const inst = (mat, items) => {
    const m = new THREE.InstancedMesh(quad, mat, items.length);
    const d = new THREE.Object3D();
    items.forEach(([x, z, sx, sz], i) => {
      d.position.set(x, 0.065, z);
      d.scale.set(sx, 1, sz);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
    });
    m.receiveShadow = true;
    return m;
  };
  const marks = [];
  for (let x = RUNWAY.x0 + 110; x < RUNWAY.x1 - 100; x += 50) marks.push([x, 0, 30, 0.9]);
  marks.push([0, RUNWAY.width / 2 - 1.2, runLen - 20, 0.5], [0, -RUNWAY.width / 2 + 1.2, runLen - 20, 0.5]);
  [RUNWAY.x0 + 12, RUNWAY.x1 - 12].forEach((x) => {
    for (let i = -6; i <= 6; i++) if (i !== 0) marks.push([x + (x < 0 ? 15 : -15), i * 3.2 - Math.sign(i) * 0.2, 30, 1.6]);
  });
  [150, 300, 450].forEach((o) => {
    [RUNWAY.x0 + o + 120, RUNWAY.x1 - o - 120].forEach((x) => {
      [-1, 1].forEach((s) => marks.push([x, s * 9.5, 22, 1.8], [x + (x < 0 ? 28 : -28), s * 7, 22, 1.8]));
    });
  });
  group.add(inst(paint, marks));
  const yel = [];
  for (let x = -640; x < 380; x += 4) yel.push([x, -62, 2.4, 0.22]);
  yel.push([XC, -31, 0.22, 60], [XC2, -31, 0.22, 60]);
  if (terminal) yel.push([STAND.x, (STAND.z - 62) / 2, 0.3, 58]);
  group.add(inst(yellow, yel));
  // gate lead-in lines
  const lead = [];
  [70, 155, 240, 325, 400].forEach((x) => lead.push([x, -108, 0.3, 66]));
  group.add(inst(yellow, lead));

  // runway numbers
  const numTex = (txt) => {
    const c = makeCanvas(256, 256);
    const g = c.getContext('2d');
    g.fillStyle = '#f2f2ee';
    g.font = '800 190px "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(txt, 128, 136);
    return toTexture(c, { aniso: 8 });
  };
  [['09', RUNWAY.x0 + 60, -Math.PI / 2], ['27', RUNWAY.x1 - 60, Math.PI / 2]].forEach(([t, x, rot]) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: numTex(t), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false, opacity: 0.88 })
    );
    m.rotation.y = rot;
    m.position.set(x, 0.07, 0);
    group.add(m);
  });

  // rubber marks near the touchdown zone
  const rub = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const r = rng(12);
  [-640, 640].forEach((cx) => {
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(60 + r() * 80, 0.9 + r() * 0.6).rotateX(-Math.PI / 2), rub);
      m.position.set(cx + (r() - 0.5) * 120, 0.066, (r() < 0.5 ? -1 : 1) * (2.5 + r() * 3));
      group.add(m);
    }
  });

  // lights: instanced glow points (cheap, no bloom pass needed)
  const lights = [];
  for (let x = RUNWAY.x0; x <= RUNWAY.x1; x += 60) {
    lights.push([x, 0.5, RUNWAY.width / 2 + 1.2, 1.0, 0.95, 0.85], [x, 0.5, -RUNWAY.width / 2 - 1.2, 1.0, 0.95, 0.85]);
  }
  for (let x = RUNWAY.x0 + 30; x <= RUNWAY.x1 - 30; x += 30) lights.push([x, 0.3, 0, 1, 0.97, 0.9]);
  for (let x = -640; x < 380; x += 30) lights.push([x, 0.4, -62 + 11.5, 0.2, 0.5, 1], [x, 0.4, -62 - 11.5, 0.2, 0.5, 1]);
  for (let i = -8; i <= 8; i++) {
    lights.push([RUNWAY.x0 - 1, 0.5, i * 3, 0.2, 1, 0.4], [RUNWAY.x1 + 1, 0.5, i * 3, 1, 0.2, 0.2]);
  }
  for (let i = 0; i < 14; i++) lights.push([RUNWAY.x1 + 60 + i * 30, 0.5 + i * 0.1, 0, 1, 0.95, 0.9], [RUNWAY.x0 - 60 - i * 30, 0.5 + i * 0.1, 0, 1, 0.95, 0.9]);
  const pos = new Float32Array(lights.length * 3);
  const col = new Float32Array(lights.length * 3);
  lights.forEach((l, i) => {
    pos.set(l.slice(0, 3), i * 3);
    col.set(l.slice(3, 6), i * 3);
  });
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  lg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(
    lg,
    new THREE.PointsMaterial({
      size: 4.5, sizeAttenuation: true, vertexColors: true, map: toTexture(glowCanvas(), { aniso: 1 }),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9, fog: false,
    })
  );
  pts.frustumCulled = false;
  group.add(pts);

  // wet-ground reflections: soft streaks that run toward the camera under every light
  const sc = makeCanvas(32, 256);
  const sg = sc.getContext('2d');
  const gr = sg.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.12, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  sg.fillStyle = gr;
  sg.fillRect(0, 0, 32, 256);
  const hg = sg.createLinearGradient(0, 0, 32, 0);
  sg.globalCompositeOperation = 'destination-in';
  hg.addColorStop(0, 'rgba(0,0,0,0)');
  hg.addColorStop(0.5, 'rgba(0,0,0,1)');
  hg.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = hg;
  sg.fillRect(0, 0, 32, 256);
  const streakTex = toTexture(sc, { aniso: 1 });
  const streakGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  const streaks = (hex, items, opacity) => {
    const m = new THREE.InstancedMesh(
      streakGeo,
      new THREE.MeshBasicMaterial({
        map: streakTex, color: C(hex), transparent: true, opacity, blending: THREE.AdditiveBlending,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
      }),
      items.length
    );
    const d = new THREE.Object3D();
    items.forEach(([x, z, w, l], i) => {
      d.position.set(x, 0.08, z);
      d.scale.set(w, 1, l);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
    });
    m.frustumCulled = false;
    return m;
  };
  const blue = [];
  const warm = [];
  for (let x = -640; x < 380; x += 30) blue.push([x, -62 + 11.5, 2.2, 22], [x, -62 - 11.5, 2.2, 22]);
  for (let x = RUNWAY.x0; x <= RUNWAY.x1; x += 60) warm.push([x, RUNWAY.width / 2 + 1.2, 1.8, 26], [x, -RUNWAY.width / 2 - 1.2, 1.8, 26]);
  for (let x = RUNWAY.x0 + 30; x <= RUNWAY.x1 - 30; x += 30) warm.push([x, 0, 1.2, 16]);
  group.add(streaks('#2f6bff', blue, 0.95), streaks('#ffe2b0', warm, 0.65));

  // the glass terminal mirrored in the wet apron
  const fc = makeCanvas(512, 256);
  const fg = fc.getContext('2d');
  for (let x = 0; x < 512; x += 8) {
    fg.fillStyle = x % 16 ? 'rgba(120,190,255,0.9)' : 'rgba(255,205,140,0.9)';
    fg.fillRect(x, 0, 6, 256);
  }
  fg.globalCompositeOperation = 'destination-in';
  const fgr = fg.createLinearGradient(0, 0, 0, 256);
  fgr.addColorStop(0, 'rgba(0,0,0,0.9)');
  fgr.addColorStop(1, 'rgba(0,0,0,0)');
  fg.fillStyle = fgr;
  fg.fillRect(0, 0, 512, 256);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(420, 60).rotateX(-Math.PI / 2).translate(0, 0, 30),
    new THREE.MeshBasicMaterial({
      map: toTexture(fc, { aniso: 1 }), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
    })
  );
  face.position.set(220, 0.09, -183);
  if (terminal) group.add(face);
  return group;
}


// Clouds wrap around the camera so the sky is full wherever the aircraft goes.
export function buildClouds(quality) {
  const group = new THREE.Group();
  const r = rng(404);
  const textures = [1, 2, 3, 4].map((s) => toTexture(cloudCanvas(s * 11), { aniso: 1 }));
  const gx = 0.85;
  const gz = -0.52;
  const tint = (px, pz) => {
    const l = Math.hypot(px, pz) || 1;
    const k = Math.pow(Math.max((px * gx + pz * gz) / l, 0), 1.4);
    return new THREE.Color().copy(C('#c9d8f2')).lerp(C('#ff9a55'), k);
  };
  const count = quality === 'low' ? 34 : 60;
  for (let i = 0; i < count; i++) {
    const cl = new THREE.Group();
    const px = (r() - 0.5) * 9000;
    const pz = (r() - 0.5) * 9000;
    const size = 260 + r() * 420;
    const col = tint(px, pz);
    const puffs = 4 + Math.floor(r() * 4);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: textures[Math.floor(r() * 4)], color: col, transparent: true, opacity: 0.55 + r() * 0.25, depthWrite: false, fog: false })
      );
      m.position.set((r() - 0.5) * size * 0.9, (r() - 0.5) * size * 0.14, (r() - 0.5) * size * 0.5);
      m.scale.set(size * (0.7 + r() * 0.6), size * (0.35 + r() * 0.25), 1);
      cl.add(m);
    }
    cl.userData = { bx: px, bz: pz, y: 420 + r() * 1100, drift: 1 + r() * 2 };
    cl.position.set(px, cl.userData.y, pz);
    group.add(cl);
  }
  group.userData.update = (cx, cz, t) => {
    group.children.forEach((c) => {
      const u = c.userData;
      const wx = u.bx + u.drift * t - cx;
      const wz = u.bz - cz;
      c.position.x = cx + ((((wx + 4500) % 9000) + 9000) % 9000) - 4500;
      c.position.z = cz + ((((wz + 4500) % 9000) + 9000) % 9000) - 4500;
    });
  };
  return group;
}
