import * as THREE from 'three';
import { state, clamp } from '../state';
import { onFrame } from '../loop';
import type { Quality } from './quality';

/**
 * The founder as a 3D particle portrait. Each particle takes its colour from the photo and its
 * depth from a depth map built from the photo, so the portrait has real relief when it turns.
 * Scrolling in, gold dust gathers into the portrait from the bottom up; scrolling out, it
 * disintegrates left to right into drifting embers. Scrolling back reverses both.
 */

const DATA = '/founder/founder-particles.png'; // 256×640: colour+alpha on top, depth (R) and rim (G) below
const GW = 256;
const GH = 320;
const WORLD_H = 4; // portrait height in world units
const WORLD_W = (WORLD_H * GW) / GH;
const DEPTH = 0.95;
const FOV = 26;
/** Canvas overhang around the figure, so dust can drift past the portrait's edges. */
const PAD_X = 0.3;
const PAD_Y = 0.1;

const VERT = /* glsl */ `
attribute vec3 aColor;
attribute vec4 aSeed;   // xyz: random direction, w: random 0..1
attribute vec3 aInfo;   // x, y: position in the photo (0..1, y up), z: rim light
uniform float uIn;
uniform float uOut;
uniform float uTime;
uniform float uSize;
uniform float uScale;
uniform vec2 uMouse;
uniform float uMouseOn;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec3 p = position;

  // Gather: bottom of the portrait first, with a little randomness in the order.
  float dIn = aInfo.y * 0.5 + aSeed.w * 0.3;
  float kIn = clamp(uIn * 1.8 - dIn, 0.0, 1.0);
  kIn = kIn * kIn * (3.0 - 2.0 * kIn);
  vec3 cloud = p + aSeed.xyz * (1.6 + aSeed.w * 3.2) + vec3(0.0, -1.2, 0.6);
  float spin = (1.0 - kIn) * (1.5 + aSeed.w * 2.0);
  cloud.xz = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * cloud.xz;
  vec3 q = mix(cloud, p, kIn);

  // Disintegrate: a ragged front sweeps left to right; the ash lifts and drifts up and away.
  float dOut = aInfo.x * 0.55 + aSeed.w * 0.28 + (1.0 - aInfo.y) * 0.08;
  float kOut = clamp(uOut * 1.9 - dOut, 0.0, 1.0);
  vec3 wind = normalize(vec3(1.0, 0.7, 0.45) + aSeed.xyz * 0.75);
  q += wind * (kOut * kOut * (2.4 + aSeed.w * 4.5));
  q += vec3(sin(uTime * 1.4 + aSeed.x * 11.0), cos(uTime * 1.2 + aSeed.y * 11.0), sin(uTime + aSeed.z * 7.0)) * 0.12 * kOut;

  // The cursor pushes the particles aside a little while the portrait is whole.
  vec2 dm = q.xy - uMouse;
  float r2 = dot(dm, dm);
  q.xy += normalize(dm + 1e-4) * uMouseOn * 0.28 * exp(-r2 * 7.0) * kIn * (1.0 - kOut);

  vec4 mv = modelViewMatrix * vec4(q, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (0.6 + 0.4 * kIn) * (1.0 - 0.45 * kOut) * uScale / -mv.z;

  vec3 gold = vec3(1.0, 0.82, 0.48);
  vec3 ember = vec3(1.0, 0.33, 0.12);
  // Lift the darkest tones so a black sweater still reads on the black page, and add a warm rim.
  vec3 c = aColor * 0.9 + vec3(0.075, 0.068, 0.072);
  c += aInfo.z * vec3(0.7, 0.42, 0.2) * 0.55;
  c = mix(c, gold, (1.0 - kIn) * 0.9);
  c = mix(c, mix(gold, ember, kOut), smoothstep(0.0, 0.2, kOut));
  vColor = c;
  vAlpha = smoothstep(0.0, 0.12, kIn) * (0.45 + 0.55 * kIn) * (1.0 - smoothstep(0.3, 1.0, kOut));
}`;

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.36, 0.5, d)) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
}`;

const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export class Portrait {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  private group = new THREE.Group();
  private material: THREE.ShaderMaterial;
  private canvas: HTMLCanvasElement;
  private visible = false;
  private drawn = false;
  private vIn = 0;
  private vOut = 0;
  private tilt = { x: 0, y: 0 };

  constructor(
    private figure: HTMLElement,
    private q: Quality,
  ) {
    this.canvas = figure.querySelector<HTMLCanvasElement>('.portrait__canvas')!;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(q.dpr);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uIn: { value: 0 },
        uOut: { value: 0 },
        uTime: { value: 0 },
        uSize: { value: 0.02 },
        uScale: { value: 500 },
        uMouse: { value: new THREE.Vector2(99, 99) },
        uMouseOn: { value: 0 },
      },
    });
    this.scene.add(this.group);
  }

  async load() {
    const img = new Image();
    img.src = DATA;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = GW;
    c.height = GH * 2;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, GW, GH * 2).data;

    // Fewer, slightly larger particles on weaker devices.
    const step = { high: this.q.mobile ? 1.25 : 1, mid: this.q.mobile ? 1.55 : 1.3, low: 2 }[this.q.tier];
    const pos: number[] = [];
    const col: number[] = [];
    const seed: number[] = [];
    const info: number[] = [];
    for (let gy = 0; gy < GH; gy += step) {
      for (let gx = 0; gx < GW; gx += step) {
        const jx = gx + (Math.random() - 0.5) * step * 0.35;
        const jy = gy + (Math.random() - 0.5) * step * 0.35;
        const x = Math.min(GW - 1, Math.max(0, Math.round(jx)));
        const y = Math.min(GH - 1, Math.max(0, Math.round(jy)));
        const i = (y * GW + x) * 4;
        if (px[i + 3] < 140) continue;
        const j = ((y + GH) * GW + x) * 4;
        const u = jx / GW;
        const v = 1 - jy / GH;
        pos.push((u - 0.5) * WORLD_W, (v - 0.5) * WORLD_H, (px[j] / 255 - 0.5) * DEPTH);
        col.push(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255);
        const a = Math.random() * Math.PI * 2;
        const b = Math.acos(Math.random() * 2 - 1);
        seed.push(Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b), Math.random());
        info.push(u, v, px[j + 1] / 255);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
    geo.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 3));
    const points = new THREE.Points(geo, this.material);
    points.frustumCulled = false;
    this.group.add(points);
    this.material.uniforms.uSize.value = (WORLD_W / GW) * step * 1.9;

    this.resize();
    new ResizeObserver(() => this.resize()).observe(this.figure);
    new IntersectionObserver(([e]) => (this.visible = e.isIntersecting), { rootMargin: '25% 0px' }).observe(this.figure);
    onFrame((t, dt) => this.frame(t / 1000, dt));
    this.figure.classList.add('is-particles');
  }

  private resize() {
    const w = this.figure.clientWidth;
    const h = this.figure.clientHeight;
    if (!w || !h) return;
    const cw = w * (1 + PAD_X * 2);
    const ch = h * (1 + PAD_Y * 2);
    this.renderer.setSize(cw, ch, false);
    this.camera.aspect = cw / ch;
    // Frame the portrait so it exactly fills the figure box inside the larger canvas.
    const visH = WORLD_H * (1 + PAD_Y * 2);
    this.camera.position.set(0, 0, visH / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    this.camera.updateProjectionMatrix();
    this.material.uniforms.uScale.value = (ch * this.renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    this.drawn = false;
  }

  private frame(time: number, dt: number) {
    if (!this.visible) return;
    const r = this.figure.getBoundingClientRect();
    const vh = state.vh;
    const mid = r.top + r.height / 2;
    // Gathers as it rises into view; disintegrates as it leaves through the top.
    const tIn = 1 - smooth(vh * 0.62, vh * 1.12, mid);
    const tOut = 1 - smooth(-r.height * 0.15, vh * 0.3, mid);
    const k = Math.min(1, dt * 7);
    this.vIn += (tIn - this.vIn) * k;
    this.vOut += (tOut - this.vOut) * k;
    const life = this.vIn * (1 - this.vOut);
    this.figure.style.setProperty('--life', life.toFixed(3));

    // Mouse: tilt to show the depth, and a gentle push on the particles under the cursor.
    const pt = state.pointer;
    const mouse = pt.active && pt.type === 'mouse';
    const nx = mouse ? clamp((pt.x - (r.left + r.width / 2)) / (state.vw * 0.5), -1, 1) : 0;
    const ny = mouse ? clamp((pt.y - mid) / (vh * 0.5), -1, 1) : 0;
    this.tilt.x += (nx - this.tilt.x) * k * 0.5;
    this.tilt.y += (ny - this.tilt.y) * k * 0.5;
    this.group.rotation.y = Math.sin(time * 0.45) * 0.16 + this.tilt.x * 0.42;
    this.group.rotation.x = Math.sin(time * 0.31) * 0.04 + this.tilt.y * 0.14;
    const u = this.material.uniforms;
    const inside = mouse && pt.x > r.left && pt.x < r.right && pt.y > r.top && pt.y < r.bottom;
    if (inside) u.uMouse.value.set(((pt.x - r.left) / r.width - 0.5) * WORLD_W, (0.5 - (pt.y - r.top) / r.height) * WORLD_H);
    u.uMouseOn.value += ((inside ? 1 : 0) - u.uMouseOn.value) * k;

    const blank = this.vIn < 0.002 || this.vOut > 0.998;
    if (blank && this.drawn === false) return;
    u.uIn.value = this.vIn;
    u.uOut.value = this.vOut;
    u.uTime.value = time;
    this.renderer.render(this.scene, this.camera);
    this.drawn = !blank;
  }
}
