import * as THREE from 'three';
import { C, makeCanvas, toTexture, clamp, rng } from './utils.js';
import { KT, FT, headingDeg, bearingDeg } from './math.js';

// Flight deck seen from the left seat. The group is attached to the camera, so it is always in view.
// Two screens are drawn live: a primary flight display (horizon, speed, altitude) and a navigation display.

export function buildCockpit() {
  const group = new THREE.Group();
  const dark = new THREE.MeshBasicMaterial({ color: C('#0c0e12') });
  const mid = new THREE.MeshBasicMaterial({ color: C('#171a20') });
  const trim = new THREE.MeshBasicMaterial({ color: C('#242831') });
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    group.add(mesh);
    return mesh;
  };

  // instrument panel with a painted switch field
  const pc = makeCanvas(512, 256);
  const pg = pc.getContext('2d');
  pg.fillStyle = '#14171c';
  pg.fillRect(0, 0, 512, 256);
  const r = rng(9);
  for (let i = 0; i < 260; i++) {
    const x = r() * 512;
    const y = r() * 256;
    const lit = r() < 0.18;
    pg.fillStyle = lit ? (r() < 0.5 ? '#3cff8a' : '#ffb13c') : '#262b33';
    pg.fillRect(x, y, 5 + r() * 8, 4 + r() * 4);
  }
  const panelMat = new THREE.MeshBasicMaterial({ map: toTexture(pc, { aniso: 4 }) });
  add(new THREE.PlaneGeometry(2.4, 0.78), panelMat, 0, -0.38, -0.98, -0.62, 0, 0);
  add(new THREE.BoxGeometry(2.8, 0.08, 0.34), dark, 0, -0.1, -1.02); // glareshield
  add(new THREE.BoxGeometry(0.5, 0.6, 0.9), mid, 0, -0.62, -0.72); // centre pedestal
  // window frame: pillars and top
  add(new THREE.BoxGeometry(0.1, 1.5, 0.12), dark, -0.78, 0.2, -1.0, 0, 0, -0.12);
  add(new THREE.BoxGeometry(0.1, 1.5, 0.12), dark, 0.78, 0.2, -1.0, 0, 0, 0.12);
  add(new THREE.BoxGeometry(0.1, 1.2, 0.12), dark, 0, 0.3, -1.1);
  add(new THREE.BoxGeometry(2.4, 0.22, 0.3), mid, 0, 0.62, -0.9);
  add(new THREE.BoxGeometry(0.5, 1.6, 1.2), mid, -1.34, 0.0, -0.4); // left side
  add(new THREE.BoxGeometry(0.5, 1.6, 1.2), mid, 1.34, 0.0, -0.4);
  add(new THREE.BoxGeometry(2.4, 0.4, 0.3), dark, 0, -0.78, -0.35);
  // control column and yoke
  add(new THREE.CylinderGeometry(0.025, 0.03, 0.5, 8), trim, -0.4, -0.5, -0.55, 0.3, 0, 0);
  const yoke = new THREE.Group();
  yoke.position.set(-0.4, -0.3, -0.5);
  group.add(yoke);
  const rimGeo = new THREE.TorusGeometry(0.13, 0.016, 8, 20);
  const rim = new THREE.Mesh(rimGeo, trim);
  rim.rotation.x = Math.PI / 2 - 0.35;
  yoke.add(rim);

  // live screens
  const mk = () => {
    const c = makeCanvas(256, 256);
    return { c, g: c.getContext('2d'), tex: toTexture(c, { aniso: 2, srgb: true }) };
  };
  const pfd = mk();
  const nd = mk();
  const screenMat = (s) => new THREE.MeshBasicMaterial({ map: s.tex, toneMapped: false });
  add(new THREE.PlaneGeometry(0.4, 0.4), screenMat(pfd), -0.4, -0.3, -0.84, -0.62, 0, 0);
  add(new THREE.PlaneGeometry(0.4, 0.4), screenMat(nd), 0.05, -0.3, -0.84, -0.62, 0, 0);
  add(new THREE.PlaneGeometry(0.28, 0.28), screenMat(nd), 0.48, -0.3, -0.84, -0.62, 0, 0);

  let tick = 0;
  return {
    group,
    // state: plane state, nav: { tx, tz } target
    update(p, nav) {
      tick++;
      yoke.rotation.z = -p.roll * 0.0 + 0;
      rim.rotation.z = p.roll * 0.8;
      if (tick % 3) return;
      drawPFD(pfd.g, p);
      pfd.tex.needsUpdate = true;
      drawND(nd.g, p, nav);
      nd.tex.needsUpdate = true;
    },
  };
}

function drawPFD(g, p) {
  const W = 256;
  g.save();
  g.clearRect(0, 0, W, W);
  g.beginPath();
  g.rect(0, 0, W, W);
  g.clip();
  // horizon
  g.translate(128, 128);
  g.rotate(-p.roll);
  const pitchPx = p.pitch * 330;
  g.fillStyle = '#2f7bd6';
  g.fillRect(-300, -300 + pitchPx, 600, 300);
  g.fillStyle = '#7a5530';
  g.fillRect(-300, pitchPx, 600, 300);
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-300, pitchPx);
  g.lineTo(300, pitchPx);
  g.stroke();
  g.font = '12px monospace';
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  for (let d = -20; d <= 20; d += 5) {
    if (!d) continue;
    const y = pitchPx - d * (Math.PI / 180) * 330;
    const w = d % 10 ? 18 : 36;
    g.beginPath();
    g.moveTo(-w, y);
    g.lineTo(w, y);
    g.stroke();
    if (!(d % 10)) g.fillText(String(Math.abs(d)), -w - 12, y + 4);
  }
  g.restore();
  g.save();
  // aircraft symbol
  g.strokeStyle = '#ffd400';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(88, 128);
  g.lineTo(118, 128);
  g.lineTo(128, 136);
  g.lineTo(138, 128);
  g.lineTo(168, 128);
  g.stroke();
  // speed tape (left) and altitude tape (right)
  g.fillStyle = 'rgba(8,12,18,0.72)';
  g.fillRect(0, 20, 54, 216);
  g.fillRect(W - 62, 20, 62, 216);
  g.font = 'bold 13px monospace';
  g.fillStyle = '#fff';
  g.textAlign = 'right';
  const kt = p.speed * KT;
  for (let v = Math.floor(kt / 20) * 20 - 60; v <= kt + 60; v += 20) {
    const y = 128 - (v - kt) * 1.5;
    if (y < 26 || y > 230 || v < 0) continue;
    g.fillText(String(v), 46, y + 4);
  }
  g.fillStyle = '#000';
  g.fillRect(0, 116, 52, 24);
  g.strokeStyle = '#fff';
  g.strokeRect(0, 116, 52, 24);
  g.fillStyle = '#4dff9a';
  g.font = 'bold 16px monospace';
  g.fillText(String(Math.round(kt)), 48, 134);
  const ft = p.y * FT;
  g.textAlign = 'left';
  g.font = 'bold 13px monospace';
  g.fillStyle = '#fff';
  for (let a = Math.floor(ft / 200) * 200 - 600; a <= ft + 600; a += 200) {
    const y = 128 - (a - ft) * 0.12;
    if (y < 26 || y > 230 || a < 0) continue;
    g.fillText(String(a), W - 58, y + 4);
  }
  g.fillStyle = '#000';
  g.fillRect(W - 62, 116, 62, 24);
  g.strokeStyle = '#fff';
  g.strokeRect(W - 62, 116, 62, 24);
  g.fillStyle = '#4dff9a';
  g.font = 'bold 16px monospace';
  g.fillText(String(Math.round(ft)), W - 58, 134);
  // vertical speed and heading
  g.fillStyle = '#fff';
  g.font = '12px monospace';
  g.textAlign = 'center';
  g.fillText(`VS ${Math.round(p.vs * FT * 60)}`, 196, 248);
  g.fillText(`HDG ${String(Math.round(headingDeg(p.yaw))).padStart(3, '0')}`, 128, 14);
  g.restore();
}

function drawND(g, p, nav) {
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = '#04080e';
  g.fillRect(0, 0, 256, 256);
  const hdg = headingDeg(p.yaw) * (Math.PI / 180);
  g.save();
  g.translate(128, 150);
  g.strokeStyle = '#2d6a8f';
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(0, 0, 100, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(0, 0, 50, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#9fd4ff';
  g.font = '12px monospace';
  g.textAlign = 'center';
  for (let a = 0; a < 360; a += 30) {
    const th = (a * Math.PI) / 180 - hdg;
    g.save();
    g.rotate(th);
    g.beginPath();
    g.moveTo(0, -100);
    g.lineTo(0, -92);
    g.stroke();
    g.fillText(a % 90 ? String(a / 10) : 'NESW'[a / 90], 0, -78);
    g.restore();
  }
  if (nav) {
    const br = (bearingDeg(p.x, p.z, nav.tx, nav.tz) * Math.PI) / 180 - hdg;
    const dist = Math.hypot(nav.tx - p.x, nav.tz - p.z);
    const rr = clamp(dist / 250, 6, 96);
    g.strokeStyle = '#ff4dd2';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.sin(br) * rr, -Math.cos(br) * rr);
    g.stroke();
    g.fillStyle = '#ff4dd2';
    g.beginPath();
    g.arc(Math.sin(br) * rr, -Math.cos(br) * rr, 5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ff9be8';
    g.textAlign = 'left';
    g.font = '13px monospace';
    g.fillText(`${(dist / 1000).toFixed(1)} KM`, -120, -112);
  }
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(0, -10);
  g.lineTo(7, 9);
  g.lineTo(0, 5);
  g.lineTo(-7, 9);
  g.closePath();
  g.fill();
  g.restore();
}
