import * as THREE from 'three';
import { clamp, lerp, damp, dampAngle, wrapPI, smooth, KT, FT, headingDeg, bearingDeg } from './math.js';
import { noCull } from './utils.js';
import { createWorld } from './world.js';
import { buildHuman } from './humanoid.js';
import { buildCar, buildBike } from './vehicles.js';
import { buildCockpit } from './cockpit.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createHUD, HUD_CSS } from './hud.js';
import { makeWalker, stepWalker, makeWheeled, stepWheeled, CAR, BIKE, makePlane, stepPlane } from './physics.js';
import { STAND, DOOR, STAIRS, SPAWN, DEST, THRESHOLD, LINEUP, XC, RUNWAY, SITES, onRunway } from './layout.js';

const BASE_CSS = `.sw-host{position:relative;width:100%;height:100%;min-height:100%;background:#0a1020;overflow:hidden;touch-action:none}.sw-host canvas.sw-canvas{display:block;width:100%;height:100%;touch-action:none;outline:none}`;
const EYE = new THREE.Vector3(16.9, 4.53, -0.42); // pilot's eye in aircraft root space
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const MISSION = ['reach', 'door', 'board', 'taxi', 'takeoff', 'fly', 'land', 'done'];

export function startGame(container) {
  const style = document.createElement('style');
  style.textContent = BASE_CSS + HUD_CSS;
  document.head.appendChild(style);
  container.classList.add('sw-host');

  const audio = createAudio();
  const canvas = document.createElement('canvas');
  canvas.className = 'sw-canvas';
  canvas.tabIndex = 0;
  container.appendChild(canvas);
  const input = createInput(canvas);
  const hud = createHUD(container, input);
  const S = hud.settings;

  const small = window.matchMedia && window.matchMedia('(max-width: 820px)').matches;
  const weak = (navigator.hardwareConcurrency || 8) <= 4;
  const quality = S.low || small || weak ? 'low' : 'high';
  const maxDpr = quality === 'low' ? 1.25 : 1.75;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance' });
  } catch (e) {
    hud.showError('WebGL is not available in this browser.\n' + e.message);
    return { dispose() {} };
  }
  let dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  renderer.setPixelRatio(dpr);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 16000);
  scene.add(camera);

  const size = { w: 1, h: 1 };
  const resize = () => {
    size.w = container.clientWidth || window.innerWidth;
    size.h = container.clientHeight || window.innerHeight;
    renderer.setSize(size.w, size.h, false);
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  let world;
  let cockpit = null;
  const safe = (label, fn) => {
    try {
      return fn();
    } catch (e) {
      console.error(label, e);
      hud.showError(label + ': ' + (e && e.message ? e.message : e));
      return null;
    }
  };
  world = safe('World', () => {
    const w = createWorld({ quality });
    w.install({ renderer, scene });
    scene.add(w.group);
    return w;
  });
  if (!world) return { dispose() {} };
  cockpit = safe('Cockpit', () => {
    const c = buildCockpit();
    c.group.visible = false;
    camera.add(c.group);
    return c;
  });

  // ---- actors ---------------------------------------------------------------------------------
  const human = buildHuman();
  scene.add(human.root);
  const carModel = buildCar({ color: '#1d4ed8' });
  const bikeModel = buildBike({ color: '#e5322d' });
  scene.add(carModel.root, bikeModel.root);
  noCull(carModel.root);
  noCull(bikeModel.root);

  const P = makeWalker(SPAWN.player.x, SPAWN.player.z, SPAWN.player.yaw);
  const CARS = makeWheeled(SPAWN.car.x, SPAWN.car.z, SPAWN.car.yaw);
  const BIKES = makeWheeled(SPAWN.bike.x, SPAWN.bike.z, SPAWN.bike.yaw);
  let A = makePlane(STAND.x, STAND.z, STAND.yaw);

  // ground crew near the stand
  const crew = [
    { x: STAND.x + 12, z: STAND.z + 22, yaw: Math.PI, cap: '#f5f5f5' },
    { x: STAND.x - 11, z: STAND.z + 26, yaw: 0.4, cap: '#f5f5f5' },
    { x: STAND.x + 14, z: STAND.z - 6, yaw: 2.2, cap: '#ffcc00' },
  ].map((c) => {
    const h = buildHuman({ vest: true, backpack: false, jacket: '#1d2735', pants: '#222a36', skin: '#a56d4a', cap: c.cap });
    h.root.position.set(c.x, 0, c.z);
    h.root.rotation.y = c.yaw;
    scene.add(h.root);
    return h;
  });

  // ---- game state ------------------------------------------------------------------------------
  let mode = 'walk';
  let started = false;
  let transition = false;
  let step = 0;
  let wall = 0;
  let gameTime = 0;
  let doorProg = 0;
  let doorOpen = false;
  let camView = 0; // aircraft: 0 external, 1 cockpit, 2 landing spotter; vehicles: near/far
  let planeMovedFromStand = false;
  const stats = { flightTime: 0, dist: 0, maxKt: 0, touchdown: null };
  const cam = { yaw: SPAWN.player.yaw, pitch: 0.28, dist: 4.4, idle: 0, hy: 0, hp: 0, ey: 0, ep: 0 };
  const spot = { pos: new THREE.Vector3(), set: false };
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const quat2 = new THREE.Quaternion();
  let lastTarget = null;
  let crashTimer = -1;
  let prevView = '';

  world.setShadowExtent(45);

  // ---- helpers ---------------------------------------------------------------------------------
  const dist2 = (x, z, a, b) => Math.hypot(x - a, z - b);
  const entity = () => (mode === 'walk' ? P : mode === 'car' ? CARS : mode === 'bike' ? BIKES : A);

  function setObjective() {
    const e = entity();
    let t = '';
    let d = '';
    let target = null;
    let beam = null;
    const dm = (x, z) => Math.round(dist2(e.x, e.z, x, z));
    switch (MISSION[step]) {
      case 'reach':
        t = 'Get to your aircraft at Stand 7';
        d = `${dm(STAIRS.x, STAIRS.z)} m`;
        target = { x: STAIRS.x, z: STAIRS.z };
        beam = target;
        break;
      case 'door':
        t = 'Open the aircraft door';
        d = 'Stand at the foot of the stairs and press E';
        target = { x: STAIRS.x, z: STAIRS.z };
        beam = target;
        break;
      case 'board':
        t = 'Board the aircraft';
        d = 'Press F at the stairs';
        target = { x: STAIRS.x, z: STAIRS.z };
        beam = target;
        break;
      case 'taxi':
        t = 'Taxi to Runway 09';
        d = `${dm(LINEUP.x, LINEUP.z)} m. Follow the yellow line, then line up facing east`;
        target = { x: LINEUP.x, z: LINEUP.z };
        beam = target;
        break;
      case 'takeoff':
        t = 'Take off';
        d = 'Full throttle (Up arrow or slider), pull back (S) at 120 kt';
        target = { x: DEST.x, z: DEST.z };
        break;
      case 'fly':
        t = `Fly to ${DEST.name}`;
        d = `${(dist2(e.x, e.z, DEST.x, DEST.z) / 1000).toFixed(1)} km. Bearing ${String(Math.round(bearingDeg(e.x, e.z, DEST.x, DEST.z))).padStart(3, '0')}`;
        target = { x: DEST.x, z: DEST.z };
        beam = target;
        break;
      case 'land':
        t = `Land on Runway 09 at ${DEST.name}`;
        d = `${(dist2(e.x, e.z, THRESHOLD.x, THRESHOLD.z) / 1000).toFixed(1)} km to the threshold. Gear down, follow the green rings`;
        target = { x: THRESHOLD.x + 320, z: THRESHOLD.z };
        break;
      default:
        t = 'Mission complete';
        d = 'Explore freely or fly again';
    }
    hud.setObjective(t, d);
    world.setBeam(beam ? beam.x : null, beam ? beam.z : 0);
    lastTarget = target;
  }

  function advance(to) {
    const i = MISSION.indexOf(to);
    if (i <= step) return;
    step = i;
    audio.sfx('ding');
    world.setRings(MISSION[step] === 'land');
  }

  // ---- mode changes -----------------------------------------------------------------------------
  function setMode(m) {
    if (m === 'bike' && mode !== 'bike') {
      bikeModel.seat.add(human.root);
      human.root.position.set(0, -0.9, 0);
      human.root.rotation.set(0, 0, 0);
      human.setSeated(true);
      human.root.visible = true;
    } else if (m !== 'bike' && human.root.parent !== scene) {
      bikeModel.seat.remove(human.root);
      scene.add(human.root);
      human.setSeated(false);
    }
    mode = m;
    human.root.visible = m === 'walk' || m === 'bike';
    camView = 0;
    cam.dist = m === 'walk' ? 4.4 : m === 'car' ? 7.5 : m === 'bike' ? 5.2 : 62;
    cam.pitch = m === 'plane' ? 0.12 : 0.28;
    cam.yaw = entity().yaw;
    cam.ey = cam.ep = cam.hy = cam.hp = 0;
    const planeCam = m === 'plane';
    world.plane.setCockpit(false);
    if (cockpit) cockpit.group.visible = false;
    world.setShadowExtent(m === 'walk' ? 45 : planeCam ? 95 : 60);
    hud.setMode(m);
  }

  function placePlayerBeside(x, z, yaw, side, fwd = 0) {
    const rx = Math.sin(yaw);
    const rz = Math.cos(yaw);
    const fx = Math.cos(yaw);
    const fz = -Math.sin(yaw);
    P.x = x + rx * side + fx * fwd;
    P.z = z + rz * side + fz * fwd;
    P.vx = P.vz = 0;
    P.yaw = yaw + (side < 0 ? Math.PI / 2 : -Math.PI / 2);
    cam.yaw = P.yaw;
  }

  function enterCar() {
    setMode('car');
    audio.sfx('door');
    hud.toast('Drive to the airport apron. The aircraft is at Stand 7');
  }
  function enterBike() {
    setMode('bike');
    hud.toast('Hold W to ride. Shift for boost');
  }
  function exitVehicle() {
    const e = mode === 'car' ? CARS : BIKES;
    placePlayerBeside(e.x, e.z, e.yaw, mode === 'car' ? -2.3 : -1.6);
    setMode('walk');
    audio.sfx('door');
  }

  function boardPlane() {
    if (transition) return;
    transition = true;
    hud.fade(true);
    setTimeout(() => {
      A = A.crashed ? makePlane(STAND.x, STAND.z, STAND.yaw) : A;
      setMode('plane');
      camView = 1;
      applyCamView();
      doorOpen = false;
      if (MISSION[step] === 'door' || MISSION[step] === 'board' || MISSION[step] === 'reach') advance('taxi');
      hud.toast('Throttle up gently with the Up arrow. Taxi along the yellow line', 4200);
      hud.fade(false);
      transition = false;
    }, 520);
  }

  function exitPlane() {
    if (!A.onGround || A.speed > 1.5 || transition) return;
    const atStand = !planeMovedFromStand;
    const e = A;
    if (atStand) {
      P.x = STAIRS.x + 1.5;
      P.z = STAIRS.z;
      P.yaw = Math.PI;
      cam.yaw = Math.PI;
    } else placePlayerBeside(e.x, e.z, e.yaw, -8, 10);
    P.vx = P.vz = 0;
    A.speed = 0;
    setMode('walk');
    audio.sfx('door');
  }

  function applyCamView() {
    const cockpitOn = mode === 'plane' && camView === 1;
    world.plane.setCockpit(cockpitOn);
    if (cockpit) cockpit.group.visible = cockpitOn;
    const names = ['External view', 'Cockpit view', 'Landing view'];
    hud.setMode(mode, mode === 'plane' ? names[camView] : undefined);
  }

  function resetAll() {
    A = makePlane(STAND.x, STAND.z, STAND.yaw);
    Object.assign(P, makeWalker(SPAWN.player.x, SPAWN.player.z, SPAWN.player.yaw));
    Object.assign(CARS, makeWheeled(SPAWN.car.x, SPAWN.car.z, SPAWN.car.yaw));
    Object.assign(BIKES, makeWheeled(SPAWN.bike.x, SPAWN.bike.z, SPAWN.bike.yaw));
    step = 0;
    doorOpen = false;
    planeMovedFromStand = false;
    stats.flightTime = stats.dist = stats.maxKt = 0;
    stats.touchdown = null;
    crashTimer = -1;
    setMode('walk');
    world.setRings(false);
  }

  function retryFromStand() {
    A = makePlane(STAND.x, STAND.z, STAND.yaw);
    planeMovedFromStand = false;
    crashTimer = -1;
    step = Math.min(step, MISSION.indexOf('taxi'));
    step = MISSION.indexOf('taxi');
    world.setRings(false);
    setMode('plane');
    camView = 1;
    applyCamView();
    hud.toast('New aircraft ready on Stand 7', 3000);
  }

  // ---- interactions ----------------------------------------------------------------------------
  function interaction() {
    if (mode === 'walk') {
      if (dist2(P.x, P.z, CARS.x, CARS.z) < 3.6) return { key: 'F', code: 'KeyF', label: 'Drive Car', at: tmp.set(CARS.x, 2.3, CARS.z), run: enterCar };
      if (dist2(P.x, P.z, BIKES.x, BIKES.z) < 2.6) return { key: 'F', code: 'KeyF', label: 'Ride Bike', at: tmp.set(BIKES.x, 1.9, BIKES.z), run: enterBike };
      if (!planeMovedFromStand && dist2(P.x, P.z, STAIRS.x, STAIRS.z) < 3.4) {
        if (!doorOpen) return { key: 'E', code: 'KeyE', label: 'Open Door', at: tmp.set(DOOR.x + 0.4, 3.9, DOOR.z), run: openDoor };
        return { key: 'F', code: 'KeyF', label: 'Board Aircraft', at: tmp.set(STAIRS.x - 3, 4.2, STAIRS.z), run: boardPlane };
      }
      if (planeMovedFromStand && A.onGround && A.speed < 1.5 && !A.crashed && dist2(P.x, P.z, A.x + Math.cos(A.yaw) * 8, A.z - Math.sin(A.yaw) * 8) < 16) {
        return { key: 'F', code: 'KeyF', label: 'Board Aircraft', at: tmp.set(A.x, 5, A.z), run: boardPlane };
      }
    }
    return null;
  }
  function openDoor() {
    doorOpen = true;
    audio.sfx('door');
    if (MISSION[step] === 'door' || MISSION[step] === 'reach') advance('board');
    hud.toast('Door open. Press F to board');
  }

  function handleActions() {
    if (input.pressed('KeyR')) hud.toggleBigMap();
    if (input.pressed('KeyM')) {
      S.muted = !S.muted;
      audio.setMuted(S.muted);
      hud.toast(S.muted ? 'Sound off' : 'Sound on', 1200);
    }
    if (input.pressed('KeyT')) {
      S.assist = !S.assist;
      hud.toast(S.assist ? 'Flight assist on' : 'Flight assist off', 1600);
    }
    if (input.pressed('KeyC')) {
      if (mode === 'plane') {
        camView = (camView + 1) % 3;
        spot.set = false;
        applyCamView();
      } else if (mode === 'car' || mode === 'bike') {
        camView = camView ? 0 : 1;
        cam.dist = (mode === 'car' ? [7.5, 11] : [5.2, 8])[camView];
      }
    }
    if (transition) return;
    if (mode === 'walk') {
      const it = interaction();
      if (it && input.pressed(it.code)) it.run();
    } else if (mode === 'car' || mode === 'bike') {
      const e = mode === 'car' ? CARS : BIKES;
      if (input.pressed('KeyF') && e.speed < 3.5) exitVehicle();
      if (mode === 'car' && input.pressed('KeyH')) audio.sfx('honk');
    } else if (mode === 'plane') {
      if (input.pressed('KeyF')) {
        if (A.onGround && A.speed < 1.5) exitPlane();
        else hud.toast('Stop the aircraft before getting out', 1800);
      }
    }
  }

  // ---- per-mode input and simulation -----------------------------------------------------------
  const held = (c) => input.held(c);
  function walkInput() {
    const st = input.state;
    return {
      x: (held('KeyD') || held('ArrowRight') ? 1 : 0) - (held('KeyA') || held('ArrowLeft') ? 1 : 0) + st.stickX,
      y: (held('KeyW') || held('ArrowUp') ? 1 : 0) - (held('KeyS') || held('ArrowDown') ? 1 : 0) + st.stickY,
      run: held('ShiftLeft') || held('ShiftRight'),
    };
  }
  function carInput() {
    const st = input.state;
    return {
      throttle: clamp((held('KeyW') || held('ArrowUp') ? 1 : 0) - (held('KeyS') || held('ArrowDown') ? 1 : 0) + st.stickY, -1, 1),
      steer: clamp((held('KeyD') || held('ArrowRight') ? 1 : 0) - (held('KeyA') || held('ArrowLeft') ? 1 : 0) + st.stickX, -1, 1),
      handbrake: held('Space'),
      boost: held('ShiftLeft') || held('ShiftRight'),
    };
  }
  function planeInput() {
    const st = input.state;
    const inv = S.invert ? -1 : 1;
    let thrSet = null;
    if (st.throttleSlider !== null) {
      thrSet = st.throttleSlider;
      st.throttleSlider = null;
    }
    return {
      pitch: clamp(((held('KeyS') ? 1 : 0) - (held('KeyW') ? 1 : 0) - st.stickY) * inv, -1, 1),
      roll: clamp((held('KeyD') ? 1 : 0) - (held('KeyA') ? 1 : 0) + st.stickX, -1, 1),
      rudder: (held('KeyE') ? 1 : 0) - (held('KeyQ') ? 1 : 0),
      thrAxis: (held('ArrowUp') ? 1 : 0) - (held('ArrowDown') ? 1 : 0),
      thrSet,
      brake: held('Space') ? 1 : 0,
      gearToggle: input.pressed('KeyG'),
      assist: S.assist,
    };
  }

  function simulate(dt) {
    const steps = Math.max(1, Math.ceil(dt / (1 / 60)));
    const h = dt / steps;
    const cols = world.colliders;
    // the aircraft's own stand boxes only exist while it is parked there
    const standOff = mode === 'plane' || planeMovedFromStand;
    world.standColliders.forEach((c) => (c.off = standOff));
    const gi = planeInputCache;
    for (let i = 0; i < steps; i++) {
      if (mode === 'walk') stepWalker(P, walkInput(), cam.yaw, h, cols);
      if (mode === 'car') stepWheeled(CARS, carInput(), h, cols, CAR);
      else stepWheeled(CARS, { throttle: 0, steer: 0, handbrake: true, boost: false }, h, cols, CAR);
      if (mode === 'bike') stepWheeled(BIKES, carInput(), h, cols, BIKE);
      else stepWheeled(BIKES, { throttle: 0, steer: 0, handbrake: true, boost: false }, h, cols, BIKE);
      if (mode === 'plane') {
        const pi = i === 0 ? planeInput() : { ...gi.last, gearToggle: false, thrSet: null };
        gi.last = pi;
        stepPlane(A, pi, h, cols);
        handlePlaneEvents();
      } else if (!A.crashed && !(A.onGround && A.speed < 0.05)) {
        stepPlane(A, { pitch: 0, roll: 0, rudder: 0, thrAxis: 0, thrSet: A.onGround ? 0 : null, brake: 1, gearToggle: false, assist: true }, h, cols);
      }
    }
    if (mode === 'plane') {
      const k = dt;
      stats.maxKt = Math.max(stats.maxKt, A.speed * KT);
      if (!A.onGround) {
        stats.flightTime += k;
        stats.dist += A.speed * k;
      }
      if (!planeMovedFromStand && dist2(A.x, A.z, STAND.x, STAND.z) > 6) planeMovedFromStand = true;
    }
  }
  const planeInputCache = { last: null };

  function handlePlaneEvents() {
    for (const e of A.events) {
      if (e.type === 'liftoff') hud.toast('Airborne. Gear up with G', 2600);
      else if (e.type === 'touchdown') {
        audio.sfx('thump');
        stats.touchdown = e.vs;
        hud.toast(e.hard ? `Hard landing: ${e.vs.toFixed(1)} m/s` : `Smooth touchdown: ${e.vs.toFixed(1)} m/s`, 2600);
      } else if (e.type === 'crash') {
        audio.sfx('crash');
        crashTimer = 0;
      }
    }
  }

  function mission(dt) {
    const m = MISSION[step];
    const e = entity();
    if (m === 'reach' && (mode === 'walk' || mode === 'car' || mode === 'bike') && dist2(e.x, e.z, STAIRS.x, STAIRS.z) < 14) {
      advance('door');
      hud.toast('Stand at the foot of the stairs and press E');
    }
    if (m === 'taxi' && mode === 'plane') {
      const aligned = Math.abs(wrapPI(A.yaw - 0)) < 0.5;
      if (A.onGround && dist2(A.x, A.z, LINEUP.x, LINEUP.z) < 40 && aligned) {
        advance('takeoff');
        hud.toast('Lined up on Runway 09. Full throttle!', 3600);
      }
      if (!A.onGround) advance('takeoff');
    }
    if (m === 'takeoff' && !A.onGround && A.y > 40) {
      advance('fly');
      hud.toast(`Heading ${String(Math.round(bearingDeg(A.x, A.z, DEST.x, DEST.z))).padStart(3, '0')} to ${DEST.name}`, 3500);
    }
    if ((m === 'fly' || m === 'takeoff') && mode === 'plane' && dist2(A.x, A.z, THRESHOLD.x, THRESHOLD.z) < 7500 && !A.onGround) {
      advance('land');
      hud.toast('Approaching Harbor Isle. Gear down (G), line up with the green rings', 4500);
    }
    if (m === 'land' && mode === 'plane' && A.onGround && !A.crashed && onRunway(A.x, A.z, SITES[1]) && A.speed < 3) {
      advance('done');
      finishMission();
    }
    // warnings
    if (mode === 'plane') {
      let w = '';
      if (!A.onGround && A.stallWarn) w = 'STALL';
      else if (!A.onGround && A.y < 220 && A.gear < 0.9 && A.vs < -0.5 && MISSION[step] === 'land') w = 'GEAR UP';
      else if (!A.onGround && A.y < 120 && A.vs < -9) w = 'PULL UP';
      else if (A.overspeed) w = 'OVERSPEED';
      hud.warn(w || null);
    } else hud.warn(null);
  }

  function finishMission() {
    const min = Math.floor(stats.flightTime / 60);
    const sec = Math.round(stats.flightTime % 60);
    const v = stats.touchdown === null ? 0 : stats.touchdown;
    const grade = v < 2.2 ? 'Butter' : v < 3.8 ? 'Smooth' : v < 4.8 ? 'Firm' : 'Hard';
    hud.showEnd({
      eyebrow: 'MISSION COMPLETE',
      title: `Welcome to ${DEST.name}`,
      text: `You drove to the airport, boarded SkyWorld flight 417, flew ${(stats.dist / 1000).toFixed(1)} km and landed safely.`,
      stats: [['FLIGHT TIME', `${min}:${String(sec).padStart(2, '0')}`], ['TOUCHDOWN', `${v.toFixed(1)} m/s`], ['LANDING', grade]],
      buttons: [['Fly again', resetAll], ['Keep exploring', () => {}, true]],
    });
  }

  function showCrash() {
    hud.showEnd({
      eyebrow: 'FLIGHT ENDED',
      title: 'The aircraft was lost',
      text: A.crashReason || 'You crashed.',
      stats: [['FLIGHT TIME', `${Math.floor(stats.flightTime / 60)}:${String(Math.round(stats.flightTime % 60)).padStart(2, '0')}`], ['TOP SPEED', `${Math.round(stats.maxKt)} kt`], ['DISTANCE', `${(stats.dist / 1000).toFixed(1)} km`]],
      buttons: [['Try again from Stand 7', retryFromStand], ['Start over', resetAll, true]],
    });
  }

  // ---- visuals -----------------------------------------------------------------------------------
  function syncModels(dt) {
    human.root.visible = mode === 'walk' || mode === 'bike';
    if (mode === 'walk') {
      human.root.position.set(P.x, 0, P.z);
      human.root.rotation.y = P.yaw;
      human.update(P.speed, dt);
    }
    carModel.root.position.set(CARS.x, 0, CARS.z);
    carModel.root.rotation.y = CARS.yaw;
    carModel.update({ v: CARS.v, steer: CARS.steer, brake: CARS.brake, roll: clamp(CARS.yawRate * CARS.v * 0.0035, -0.07, 0.07), pitch: 0, dt });
    bikeModel.root.position.set(BIKES.x, 0, BIKES.z);
    bikeModel.root.rotation.y = BIKES.yaw;
    bikeModel.update({ v: BIKES.v, steer: BIKES.steer, lean: BIKES.lean, brake: BIKES.brake, dt });

    // aircraft
    doorProg = damp(doorProg, doorOpen ? 1 : 0, 3.2, dt);
    world.plane.setDoor(doorProg);
    world.plane.root.position.set(A.x, A.y, A.z);
    world.plane.update({ yaw: A.yaw, pitch: A.pitch, roll: A.roll, speed: A.speed, throttle: A.throttle, retract: 1 - A.gear, time: wall, dt });
    world.stairs.visible = !planeMovedFromStand;
    crew.forEach((c) => {
      c.root.visible = !planeMovedFromStand;
      c.update(0, dt);
    });
  }

  const look = { x: 0, y: 0 };
  function updateCamera(dt) {
    const l = input.consumeLook();
    const sens = 0.0026 * S.sens;
    look.x = l.x * sens;
    look.y = l.y * sens;
    const e = entity();
    let fov = 60;
    let near = 0.3;

    if (!started) {
      cam.yaw += dt * 0.07;
      cam.pitch = 0.22;
      cam.dist = 7.5;
      placeOrbit(P.x, 1.5, P.z);
      camera.fov = 52;
      camera.near = 0.3;
      camera.updateProjectionMatrix();
      return;
    }

    if (mode === 'walk') {
      cam.yaw -= look.x;
      cam.pitch = clamp(cam.pitch + look.y, -0.15, 1.25);
      if (input.state.stickX === 0 && input.state.stickY === 0) cam.idle += dt;
      placeOrbit(P.x, 1.55, P.z);
    } else if (mode === 'car' || mode === 'bike') {
      if (Math.abs(look.x) + Math.abs(look.y) > 0) cam.idle = 0;
      else cam.idle += dt;
      cam.ey -= look.x;
      cam.ep = clamp(cam.ep + look.y, -0.3, 0.9);
      if (cam.idle > 2) {
        cam.ey = damp(cam.ey, 0, 2.5, dt);
        cam.ep = damp(cam.ep, 0, 2.5, dt);
      }
      cam.yaw = dampAngle(cam.yaw, e.yaw + cam.ey, 5, dt);
      cam.pitch = 0.2 + cam.ep;
      fov = 62 + Math.min(18, e.speed * 0.35);
      placeOrbit(e.x, mode === 'car' ? 1.3 : 1.5, e.z);
    } else {
      near = 1;
      if (camView === 1) {
        cam.hy = clamp(cam.hy - look.x, -1.6, 1.6);
        cam.hp = clamp(cam.hp - look.y, -0.7, 0.7);
        if (Math.abs(look.x) + Math.abs(look.y) > 0) cam.idle = 0;
        else cam.idle += dt;
        if (cam.idle > 1.5) {
          cam.hy = damp(cam.hy, 0, 2, dt);
          cam.hp = damp(cam.hp, 0, 2, dt);
        }
        world.plane.root.updateMatrixWorld(true);
        tmp.copy(EYE);
        world.plane.root.localToWorld(tmp);
        camera.position.copy(tmp);
        quat.copy(world.plane.root.quaternion);
        quat2.setFromAxisAngle(Y_AXIS, -Math.PI / 2 + cam.hy);
        quat.multiply(quat2);
        quat2.setFromAxisAngle(X_AXIS, cam.hp);
        quat.multiply(quat2);
        camera.quaternion.copy(quat);
        fov = 72;
        near = 0.35;
      } else if (camView === 2) {
        const ax = Math.cos(A.yaw);
        const az = -Math.sin(A.yaw);
        tmp.set(A.x, 0, A.z);
        if (!spot.set || (spot.pos.x - A.x) * ax + (spot.pos.z - A.z) * az < 30) {
          spot.pos.set(A.x + ax * 320 - az * 38, Math.max(4, A.y * 0.25 + 4), A.z + az * 320 + ax * 38);
          spot.set = true;
        }
        camera.position.copy(spot.pos);
        camera.lookAt(A.x, A.y + 3, A.z);
        fov = clamp(26 + (dist2(A.x, A.z, spot.pos.x, spot.pos.z) < 120 ? 28 : 0), 26, 60);
        near = 1;
      } else {
        cam.ey -= look.x;
        cam.ep = clamp(cam.ep + look.y, -0.4, 1.0);
        if (Math.abs(look.x) + Math.abs(look.y) > 0) cam.idle = 0;
        else cam.idle += dt;
        if (cam.idle > 2.5) {
          cam.ey = damp(cam.ey, 0, 2, dt);
          cam.ep = damp(cam.ep, 0, 2, dt);
        }
        cam.yaw = dampAngle(cam.yaw, A.yaw + cam.ey, 4, dt);
        cam.pitch = 0.16 + cam.ep + A.pitch * 0.3;
        cam.dist = 58 + Math.min(14, A.speed * 0.06);
        placeOrbit(A.x + Math.cos(A.yaw) * 6, A.y + 4.5, A.z - Math.sin(A.yaw) * 6);
        fov = 56;
        near = clamp(camera.position.y * 0.03, 1, 20);
      }
    }
    if (camera.position.y < 0.6) camera.position.y = 0.6;
    if (Math.abs(camera.fov - fov) > 0.05 || camera.near !== near) {
      camera.fov = lerp(camera.fov, fov, 0.15);
      camera.near = near;
      camera.updateProjectionMatrix();
    }
  }

  function placeOrbit(tx, ty, tz) {
    const cp = Math.cos(cam.pitch);
    camera.position.set(tx - Math.cos(cam.yaw) * cp * cam.dist, ty + Math.sin(cam.pitch) * cam.dist, tz + Math.sin(cam.yaw) * cp * cam.dist);
    camera.lookAt(tx, ty, tz);
  }

  // ---- HUD feed -------------------------------------------------------------------------------------
  const proj = new THREE.Vector3();
  function updateHUD() {
    const e = entity();
    const inFlight = mode === 'plane' && !A.onGround && A.y > 30;
    let spd;
    let unit;
    if (mode === 'plane') {
      spd = Math.round(A.speed * KT);
      unit = 'kts';
    } else {
      spd = Math.round(e.speed * 3.6);
      unit = 'km/h';
    }
    const mid = { x: (RUNWAY.x1 + DEST.x) / 2, z: DEST.z / 2 };
    let mapView = { cx: e.x, cz: e.z, s: 2.2 };
    let bigView = { cx: e.x, cz: e.z, s: 2.6 };
    if (inFlight) {
      const near = dist2(A.x, A.z, DEST.x, DEST.z) < 5500;
      mapView = near ? { cx: A.x, cz: A.z, s: 11 } : { cx: mid.x, cz: mid.z, s: 70 };
      bigView = { cx: mid.x, cz: mid.z, s: 30 };
    } else if (mode === 'plane') {
      mapView.s = 3;
      bigView = { cx: 250, cz: -150, s: 3.2 };
    }
    const totalMin = 17 * 60 + 45 + Math.floor(gameTime / 6);
    const time = `${String(Math.floor(totalMin / 60) % 24).padStart(2, '0')}:${String(totalMin % 60).padStart(2, '0')}`;
    hud.update({
      mode,
      spd,
      spdUnit: unit,
      alt: mode === 'plane' ? Math.round(A.y * FT) : 0,
      hdg: Math.round(headingDeg(e.yaw)),
      time,
      throttle: A.throttle,
      mapView,
      bigView,
      map: {
        x: e.x,
        z: e.z,
        yaw: e.yaw,
        target: lastTarget,
        route: lastTarget ? { x0: e.x, z0: e.z, x1: lastTarget.x, z1: lastTarget.z } : null,
      },
    });
    // interaction prompt anchored in the world
    let prompt = null;
    let at = null;
    if (started && !transition && mode === 'walk') {
      const it = interaction();
      if (it) {
        proj.copy(it.at).project(camera);
        if (proj.z < 1) {
          prompt = it;
          at = { x: (proj.x * 0.5 + 0.5) * size.w, y: (-proj.y * 0.5 + 0.5) * size.h };
          at.x = clamp(at.x, 80, size.w - 80);
          at.y = clamp(at.y, 90, size.h - 60);
        }
      }
    }
    hud.setPrompt(prompt, at);
  }

  // ---- main loop ---------------------------------------------------------------------------------------
  let last = performance.now();
  let raf = 0;
  const fps = { acc: 0, n: 0 };
  function frame(now) {
    raf = requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.05);
    wall += dt;
    try {
      if (started && !hud.isOverlayOpen()) {
        gameTime += dt;
        handleActions();
        simulate(dt);
        mission(dt);
        setObjective();
        if (crashTimer >= 0) {
          crashTimer += dt;
          if (crashTimer > 1.4) {
            crashTimer = -1;
            showCrash();
          }
        }
      } else if (!started) {
        setObjective();
      }
      syncModels(dt);
      updateCamera(dt);
      camera.updateMatrixWorld(true);
      const e = entity();
      world.update({ dt, camera, focus: { x: e.x, y: mode === 'plane' ? A.y : 0, z: e.z }, time: wall });
      if (cockpit && cockpit.group.visible) cockpit.update(A, lastTarget ? { tx: lastTarget.x, tz: lastTarget.z } : null);
      updateHUD();
      const sp = mode === 'plane' ? A.speed : e.speed;
      audio.update(mode, {
        speed01: clamp(sp / (mode === 'bike' ? 50 : 40), 0, 1),
        throttle: mode === 'plane' ? A.throttle : mode === 'walk' ? 0 : Math.abs(carInput().throttle),
        air: mode === 'plane' && !A.onGround ? clamp(A.speed / 200, 0, 1) : 0,
      });
      renderer.render(scene, camera);
    } catch (err) {
      console.error(err);
      hud.showError('Frame error: ' + (err && err.stack ? err.stack : err));
      cancelAnimationFrame(raf);
      return;
    }
    input.endFrame();
    // adaptive resolution
    fps.acc += dt;
    fps.n++;
    if (fps.n === 45) {
      if (fps.acc / fps.n > 1 / 38 && dpr > 0.75) {
        dpr = Math.max(0.75, dpr - 0.2);
        renderer.setPixelRatio(dpr);
      }
      fps.acc = fps.n = 0;
    }
  }

  hud.setMode('walk');
  setObjective();
  hud.onSettings((s) => audio.setMuted(s.muted));
  hud.ready(
    () => {
      started = true;
      audio.resume();
      audio.setMuted(S.muted);
      cam.yaw = P.yaw;
      cam.pitch = 0.28;
      cam.dist = 4.4;
      hud.toast('Walk to the car or bike, or head straight for the airport', 4500);
      try {
        canvas.focus();
      } catch (e) {
        /* ignore */
      }
    },
    'Tip: click the view to capture the mouse. Esc releases it.'
  );
  raf = requestAnimationFrame(frame);

  // test hook, inert unless a harness defines window.__SW_DEBUG
  if (typeof window !== 'undefined' && window.__SW_DEBUG) {
    window.__SW_DEBUG({
      setMode, boardPlane, openDoor, exitPlane, exitVehicle, advance, resetAll,
      get A() { return A; }, set A(v) { A = v; }, P, CARS, BIKES, world, hud,
      get mode() { return mode; }, get step() { return step; },
      setView(v) { camView = v; applyCamView(); },
    });
  }

  return {
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      input.dispose();
      hud.dispose();
      renderer.dispose();
      canvas.remove();
      style.remove();
    },
  };
}
