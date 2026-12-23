import * as THREE from 'three';
import { clamp, rng } from './math.js';

export * from './math.js';

// Works with three r128 (CDN preview) and current releases (Next.js project).
export const REV = parseInt(THREE.REVISION, 10);
export const LIGHT_K = REV >= 155 ? Math.PI : 1; // legacy vs physical light units

// sRGB hex -> color the renderer expects
export function C(hex) {
  const c = new THREE.Color(hex);
  if (REV < 152 && c.convertSRGBToLinear) c.convertSRGBToLinear();
  return c;
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function toTexture(canvas, { repeat, aniso = 8, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) {
    if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    else t.encoding = THREE.SRGBColorSpace;
  }
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = aniso;
  return t;
}

function noiseFill(ctx, w, h, base, amp, seed) {
  const r = rng(seed);
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const n = (r() - 0.5) * amp;
    img.data[i * 4] = clamp(base[0] + n, 0, 255);
    img.data[i * 4 + 1] = clamp(base[1] + n, 0, 255);
    img.data[i * 4 + 2] = clamp(base[2] + n, 0, 255);
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

export function asphaltCanvas() {
  const c = makeCanvas(512, 512);
  const g = c.getContext('2d');
  noiseFill(g, 512, 512, [58, 60, 64], 26, 7);
  const r = rng(21);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '20,20,22' : '90,92,96'},${0.04 + r() * 0.07})`;
    g.beginPath();
    g.ellipse(r() * 512, r() * 512, 20 + r() * 80, 8 + r() * 30, r() * 3, 0, 6.3);
    g.fill();
  }
  return c;
}

export function grassCanvas() {
  const c = makeCanvas(512, 512);
  const g = c.getContext('2d');
  noiseFill(g, 512, 512, [96, 118, 64], 34, 3);
  const r = rng(5);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '70,96,48' : '132,140,78'},${0.05 + r() * 0.08})`;
    g.beginPath();
    g.ellipse(r() * 512, r() * 512, 20 + r() * 70, 14 + r() * 40, r() * 3, 0, 6.3);
    g.fill();
  }
  return c;
}

export function concreteCanvas() {
  const c = makeCanvas(512, 512);
  const g = c.getContext('2d');
  noiseFill(g, 512, 512, [168, 170, 170], 18, 9);
  g.strokeStyle = 'rgba(70,72,74,0.55)';
  g.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 512);
    g.moveTo(0, i);
    g.lineTo(512, i);
    g.stroke();
  }
  return c;
}

export function glowCanvas(core = 'rgba(255,255,255,1)') {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, core);
  gr.addColorStop(0.18, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return c;
}

export function cloudCanvas(seed = 1) {
  const c = makeCanvas(256, 256);
  const g = c.getContext('2d');
  const r = rng(seed);
  for (let i = 0; i < 22; i++) {
    const x = 128 + (r() - 0.5) * 120;
    const y = 128 + (r() - 0.5) * 52;
    const rad = 34 + r() * 40;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,0.5)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.18)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
  }
  return c;
}

// Same gradient is used for the visible sky dome and the reflection environment.
// `glowDir` is where the sunset sits (not necessarily where the key light comes from).
export function skyMaterial(glowDir) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { glowDir: { value: glowDir.clone() }, mist: { value: 0 }, mistColor: { value: new THREE.Vector3(1.0, 0.93, 0.84) } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir; uniform vec3 glowDir; uniform float mist; uniform vec3 mistColor;
      void main(){
        vec3 d = normalize(vDir);
        vec3 g = normalize(glowDir);
        float h = clamp(d.y, -0.15, 1.0);
        float az = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-4), normalize(vec3(g.x, 0.0, g.z))), 0.0);
        vec3 zenith = vec3(0.03, 0.17, 0.66);
        vec3 mid = vec3(0.10, 0.40, 0.95);
        vec3 hzCool = vec3(0.36, 0.64, 1.00);
        vec3 hzWarm = vec3(1.00, 0.52, 0.20);
        vec3 hz = mix(hzCool, hzWarm, pow(az, 1.5));
        vec3 col = mix(hz, mid, smoothstep(0.0, 0.30, h));
        col = mix(col, zenith, smoothstep(0.26, 0.95, h));
        float s = max(dot(d, g), 0.0);
        col += vec3(1.0, 0.50, 0.16) * pow(s, 4.0) * 0.55;
        col += vec3(1.0, 0.78, 0.46) * pow(s, 36.0) * 0.9;
        col += vec3(1.0, 0.94, 0.80) * smoothstep(0.9994, 0.9999, s) * 2.2;
        col = mix(vec3(0.42, 0.34, 0.36), col, smoothstep(-0.15, 0.0, d.y));
        gl_FragColor = vec4(mix(col, mistColor, mist), 1.0);
      }`,
  });
}

// InstancedMesh and Points are culled using the bounds of one instance, so switch culling off for them.
export function noCull(root) {
  root.traverse((o) => {
    if (o.isInstancedMesh || o.isPoints) o.frustumCulled = false;
  });
  return root;
}

export function setShadows(root, cast = true, receive = false) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
  return root;
}

export function textSprite(text, { font = '700 64px Inter, Arial, sans-serif', color = '#ffffff', bg = null, pad = 28 } = {}) {
  const probe = makeCanvas(8, 8).getContext('2d');
  probe.font = font;
  const w = Math.ceil(probe.measureText(text).width) + pad * 2;
  const h = 64 + pad * 2;
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  }
  g.font = font;
  g.fillStyle = color;
  g.textBaseline = 'middle';
  g.fillText(text, pad, h / 2 + 3);
  return { canvas: c, aspect: w / h };
}
