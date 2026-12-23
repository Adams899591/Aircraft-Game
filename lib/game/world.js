import * as THREE from 'three';
import { REV, LIGHT_K, C, skyMaterial, noCull, lerp, smooth, clamp, makeCanvas, toTexture } from './utils.js';
import { buildAirplane } from './airplane.js';
import { buildGround, buildHorizon, buildAirfield, buildClouds } from './environment.js';
import { buildTerminal, buildTower, buildHangars, buildApronLife, buildStandProps, buildAirStairs, facadeTextures, signTexture, mat } from './buildings.js';
import { buildLandside } from './landside.js';
import { STAND, DEST, TERMINAL, STAIRS, THRESHOLD } from './layout.js';

const GLOW_DIR = new THREE.Vector3(0.85, 0.07, -0.52).normalize();
const LIGHT_DIR = new THREE.Vector3(0.7, 0.16, 0.5).normalize();
const FOG = '#b58a78';

function reflectionMap(renderer) {
  try {
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMaterial(GLOW_DIR)));
    const pm = new THREE.PMREMGenerator(renderer);
    const rt = pm.fromScene(s, 0, 0.1, 100);
    pm.dispose();
    return rt.texture;
  } catch (e) {
    return null;
  }
}

function smallTerminal() {
  const g = new THREE.Group();
  const w = 170;
  const core = new THREE.Mesh(new THREE.BoxGeometry(w, 12, 34), mat('#c9ced4', { roughness: 0.85 }));
  core.position.set(0, 6, 0);
  const ft = facadeTextures();
  ft.map.repeat.set(w / 30, 1);
  ft.emissive.repeat.set(w / 30, 1);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(w, 12),
    new THREE.MeshStandardMaterial({ map: ft.map, emissiveMap: ft.emissive, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 1.6, roughness: 0.1, metalness: 0.5, envMapIntensity: 1.4 })
  );
  glass.position.set(0, 6, 17.2);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 8, 1.2, 42), mat('#dfe8f4', { roughness: 0.2, metalness: 0.8, envMapIntensity: 2 }));
  roof.position.set(0, 12.6, 4);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(60, 4.6), new THREE.MeshBasicMaterial({ map: signTexture('HARBOR ISLE AIRPORT'), toneMapped: false }));
  sign.position.set(0, 15.4, 25.2);
  g.add(core, glass, roof, sign);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return g;
}

function beamMesh(radius, height, hex) {
  const geo = new THREE.CylinderGeometry(radius, radius, height, 24, 1, true);
  geo.translate(0, height / 2, 0);
  const pos = geo.attributes.position;
  const c = C(hex);
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = 1 - clamp(pos.getY(i) / height, 0, 1);
    col[i * 3] = c.r * k;
    col[i * 3 + 1] = c.g * k;
    col[i * 3 + 2] = c.b * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false })
  );
  m.frustumCulled = false;
  return m;
}

export function createWorld({ quality = 'high' } = {}) {
  const group = new THREE.Group();
  const colliders = [];

  const sky = new THREE.Mesh(new THREE.SphereGeometry(6900, 32, 16), skyMaterial(GLOW_DIR));
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  group.add(sky);
  const horizon = buildHorizon();
  group.add(horizon);

  const hemi = new THREE.HemisphereLight(C('#6f9be0'), C('#3b3550'), 0.55 * LIGHT_K);
  const sun = new THREE.DirectionalLight(C('#ffb878'), 2.3 * LIGHT_K);
  sun.castShadow = true;
  const ms = quality === 'low' ? 1024 : 2048;
  sun.shadow.mapSize.set(ms, ms);
  const sc = sun.shadow.camera;
  sc.near = 10;
  sc.far = 900;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  const fill = new THREE.DirectionalLight(C('#7fb0ff'), 0.9 * LIGHT_K);
  fill.position.set(60, 140, 260);
  group.add(hemi, sun, sun.target, fill);

  group.add(buildGround(quality));
  group.add(buildAirfield(quality, { terminal: true }));
  const destField = buildAirfield(quality, { terminal: false });
  destField.position.set(DEST.x, 0, DEST.z);
  group.add(destField);

  const clouds = buildClouds(quality);
  group.add(clouds);

  const terminal = buildTerminal(quality);
  group.add(terminal.group, buildTower(), buildHangars());
  const dTower = buildTower();
  dTower.position.set(DEST.x, 0, DEST.z);
  const dHangars = buildHangars();
  dHangars.position.set(DEST.x, 0, DEST.z);
  const dTerm = smallTerminal();
  dTerm.position.set(DEST.x + 220, 0, DEST.z - 150);
  group.add(dTower, dHangars, dTerm);
  group.add(buildApronLife().group);
  group.add(buildStandProps(STAND.x, STAND.z));

  const land = buildLandside(quality);
  group.add(land.group);

  // the player's aircraft, parked nose to the runway on Stand 7
  const plane = buildAirplane({ brand: '#1747c9', accent: '#6fb4ff', door: true, name: 'SkyWorld' });
  plane.root.position.set(STAND.x, 0, STAND.z);
  plane.update({ yaw: STAND.yaw, speed: 0, throttle: 0.2, time: 0, dt: 0.016 });
  group.add(plane.root);
  const stairs = buildAirStairs();
  stairs.position.set(STAIRS.x, 0, STAIRS.z);
  group.add(stairs);

  // objective beam and landing rings
  const beam = beamMesh(1.4, 160, '#4cc2ff');
  beam.visible = false;
  group.add(beam);
  const rings = [];
  const ringGeo = new THREE.TorusGeometry(46, 0.9, 8, 48);
  const T = { x: THRESHOLD.x + 320, z: THRESHOLD.z };
  for (let k = 1; k <= 12; k++) {
    const d = 450 + k * 420;
    const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: C('#4cffb0'), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    r.position.set(T.x - d, d * Math.tan((3 * Math.PI) / 180) + 8, T.z);
    r.rotation.y = Math.PI / 2;
    r.visible = false;
    r.frustumCulled = false;
    group.add(r);
    rings.push(r);
  }

  // ---- colliders -------------------------------------------------------------------------------
  colliders.push(...land.colliders);
  colliders.push({ x0: TERMINAL.x0, x1: TERMINAL.x1, z0: TERMINAL.z0, z1: TERMINAL.z1, h: 40 });
  [[197.5, -172, 0], [DEST.x + 197.5, DEST.z - 172, 0]].forEach(([x, z]) => colliders.push({ x, z, r: 4, h: 80 }));
  [[900, -150], [990, -150], [DEST.x + 900, DEST.z - 150], [DEST.x + 990, DEST.z - 150]].forEach(([x, z]) => colliders.push({ x0: x - 35, x1: x + 35, z0: z - 27, z1: z + 27, h: 16 }));
  colliders.push({ x0: DEST.x + 135, x1: DEST.x + 305, z0: DEST.z - 167, z1: DEST.z - 133, h: 16 });
  const parkedBox = (gx, rootZ) => {
    colliders.push({ x0: gx - 2.4, x1: gx + 2.4, z0: rootZ - 20.3, z1: rootZ + 17.3, h: 12 });
    colliders.push({ x0: gx - 17.5, x1: gx + 17.5, z0: rootZ - 6, z1: rootZ + 3.5, h: 6 });
  };
  [70, 155, 240, 400].forEach((gx) => parkedBox(gx, -108.5));
  (quality === 'low' ? [-60, 490] : [-60, -240, 490, 580, 670]).forEach((gx) => parkedBox(gx, -98.5));
  const standColliders = [
    { x0: STAND.x - 2.4, x1: STAND.x + 2.4, z0: STAND.z - 17.3, z1: STAND.z + 20.3, h: 12 },
    { x0: STAND.x - 17.5, x1: STAND.x + 17.5, z0: STAND.z - 3.5, z1: STAND.z + 6, h: 6 },
  ];
  colliders.push(...standColliders);
  noCull(group);

  let wall = 0;
  const state = { fog: null, env: null };
  const world = {
    group,
    plane,
    stairs,
    beam,
    rings,
    colliders,
    standColliders,
    sun,
    install({ renderer, scene }) {
      scene.fog = new THREE.FogExp2(C(FOG), 0.00045);
      state.fog = scene.fog;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.95;
      if (REV < 152 && THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
      if (renderer.shadowMap) {
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      }
      state.env = reflectionMap(renderer);
      if (state.env) scene.environment = state.env;
    },
    setShadowExtent(e) {
      sc.left = -e;
      sc.right = e;
      sc.top = e;
      sc.bottom = -e;
      sc.updateProjectionMatrix();
    },
    setBeam(x, z) {
      if (x === null) beam.visible = false;
      else {
        beam.visible = true;
        beam.position.set(x, 0, z);
      }
    },
    setRings(on) {
      rings.forEach((r) => (r.visible = on));
    },
    // focus: what the shadow and the fog follow; camera: for sky and horizon
    update({ dt, camera, focus, time }) {
      wall += dt;
      sky.position.copy(camera.position);
      horizon.position.set(camera.position.x, 0, camera.position.z);
      clouds.userData.update(camera.position.x, camera.position.z, time);
      if (state.fog) state.fog.density = lerp(0.00048, 0.00026, smooth(camera.position.y / 600));
      sun.target.position.set(focus.x, Math.min(focus.y, 30), focus.z);
      sun.position.copy(sun.target.position).addScaledVector(LIGHT_DIR, 380);
      // airside barrier lifts when something is near
      const gate = land.gate;
      const d = Math.hypot(focus.x - gate.x, focus.z - gate.z);
      const target = d < 16 ? -1.35 : 0;
      gate.arm.rotation.z += (target - gate.arm.rotation.z) * Math.min(1, dt * 3);
      if (beam.visible) {
        const s = 1 + Math.sin(wall * 3) * 0.12;
        beam.scale.set(s, 1, s);
      }
      if (rings[0].visible) rings.forEach((r, i) => (r.material.opacity = 0.45 + 0.35 * Math.sin(wall * 3 - i * 0.6)));
    },
  };
  return world;
}
