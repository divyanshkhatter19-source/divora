import * as THREE from 'three';
import { state, clamp } from '../state';
import { onFrame } from '../loop';
import type { Quality } from './quality';

/**
 * The founder portrait. Once formed it is the full-resolution photo, perfectly still.
 * Particles only play in the transitions: scrolling in, gold dust gathers into the photo's
 * exact layout and hands over to the photo; scrolling out, the photo hands back to the
 * particles, which disintegrate left to right into drifting embers. Scrolling back reverses both.
 * During those transitions each particle has depth (from a depth map built from the photo),
 * so the dust moves through real 3D space; at rest every particle lies flat where its pixel is.
 */

const DATA = '/founder/founder-particles.png'; // 256×640: colour+alpha on top, depth (R) below
const GW = 256;
const GH = 320;
const WORLD_H = 4; // portrait height in world units
const WORLD_W = (WORLD_H * GW) / GH;
const DEPTH = 1.1;
const FOV = 26;
/** Canvas overhang around the figure, so dust can travel past the portrait's edges. */
const PAD_X = 0.3;
const PAD_Y = 0.1;

const VERT = /* glsl */ `
attribute vec3 aColor;
attribute vec4 aSeed;   // xyz: random direction, w: random 0..1
attribute vec3 aInfo;   // x, y: position in the photo (0..1, y up), z: depth 0..1
uniform float uIn;
uniform float uOut;
uniform float uTime;
uniform float uSize;
uniform float uScale;
uniform float uDepth;
uniform float uFade;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec3 p = position;            // flat, exactly where the pixel sits in the photo
  float z = (aInfo.z - 0.5) * uDepth;

  // Gather: bottom of the portrait first, a little random in order. Done by uIn = 0.9.
  float dIn = aInfo.y * 0.5 + aSeed.w * 0.3;
  float kIn = clamp(uIn * 2.0 - dIn, 0.0, 1.0);
  kIn = kIn * kIn * (3.0 - 2.0 * kIn);
  vec3 cloud = p + vec3(0.0, 0.0, z) + aSeed.xyz * (1.6 + aSeed.w * 3.2) + vec3(0.0, -1.2, 0.6);
  float spin = (1.0 - kIn) * (1.5 + aSeed.w * 2.0);
  cloud.xz = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * cloud.xz;
  vec3 q = mix(cloud, p, kIn);

  // Disintegrate: a ragged front sweeps left to right; the ash lifts out in 3D and drifts away.
  float dOut = aInfo.x * 0.55 + aSeed.w * 0.28 + (1.0 - aInfo.y) * 0.08;
  float kOut = clamp(uOut * 1.9 - dOut, 0.0, 1.0);
  vec3 wind = normalize(vec3(1.0, 0.7, 0.45) + aSeed.xyz * 0.75);
  q.z += z * smoothstep(0.0, 0.3, kOut);
  q += wind * (kOut * kOut * (2.4 + aSeed.w * 4.5));
  q += vec3(sin(uTime * 1.4 + aSeed.x * 11.0), cos(uTime * 1.2 + aSeed.y * 11.0), sin(uTime + aSeed.z * 7.0)) * 0.12 * kOut;

  vec4 mv = modelViewMatrix * vec4(q, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (0.6 + 0.4 * kIn) * (1.0 - 0.45 * kOut) * uScale / -mv.z;

  // True photo colours at rest; gold while gathering, glowing ember while burning away.
  vec3 gold = vec3(0.93, 0.79, 0.56);
  vec3 ember = vec3(0.78, 0.4, 0.2);
  vec3 c = mix(aColor, gold, (1.0 - kIn) * 0.9);
  c = mix(c, mix(gold, ember, kOut), smoothstep(0.0, 0.25, kOut));
  vColor = c;
  vAlpha = uFade * smoothstep(0.0, 0.12, kIn) * (0.45 + 0.55 * kIn) * (1.0 - smoothstep(0.3, 1.0, kOut));
}`;

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.4, 0.5, d)) * vAlpha;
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
  private material: THREE.ShaderMaterial;
  private canvas: HTMLCanvasElement;
  private photo: HTMLImageElement;
  private visible = false;
  private drawn = false;
  private vIn = 0;
  private vOut = 0;

  constructor(
    private figure: HTMLElement,
    private q: Quality,
  ) {
    this.canvas = figure.querySelector<HTMLCanvasElement>('.portrait__canvas')!;
    this.photo = figure.querySelector<HTMLImageElement>('.portrait__img')!;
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
        uDepth: { value: DEPTH },
        uFade: { value: 1 },
      },
    });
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
        const x = Math.min(GW - 1, Math.round(gx));
        const y = Math.min(GH - 1, Math.round(gy));
        const i = (y * GW + x) * 4;
        if (px[i + 3] < 128) continue;
        const j = ((y + GH) * GW + x) * 4;
        const u = (gx + 0.5) / GW;
        const v = 1 - (gy + 0.5) / GH;
        pos.push((u - 0.5) * WORLD_W, (v - 0.5) * WORLD_H, 0);
        col.push(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255);
        const a = Math.random() * Math.PI * 2;
        const b = Math.acos(Math.random() * 2 - 1);
        seed.push(Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b), Math.random());
        info.push(u, v, px[j] / 255);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
    geo.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 3));
    const points = new THREE.Points(geo, this.material);
    points.frustumCulled = false;
    this.scene.add(points);
    this.material.uniforms.uSize.value = (WORLD_W / GW) * step * 1.7;

    this.resize();
    new ResizeObserver(() => this.resize()).observe(this.figure);
    new IntersectionObserver(([e]) => (this.visible = e.isIntersecting), { rootMargin: '25% 0px' }).observe(this.figure);
    this.figure.classList.add('is-particles');
    this.photo.style.opacity = '0';
    onFrame((t, dt) => this.frame(t / 1000, dt));
  }

  private resize() {
    const w = this.figure.clientWidth;
    const h = this.figure.clientHeight;
    if (!w || !h) return;
    const cw = w * (1 + PAD_X * 2);
    const ch = h * (1 + PAD_Y * 2);
    this.renderer.setSize(cw, ch, false);
    this.camera.aspect = cw / ch;
    // Frame the flat portrait so it lands exactly on the photo inside the larger canvas.
    const visH = WORLD_H * (1 + PAD_Y * 2);
    this.camera.position.set(0, 0, visH / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    this.camera.updateProjectionMatrix();
    this.material.uniforms.uScale.value = (ch * this.renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    this.drawn = true; // force one redraw (or clear) after the canvas was resized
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
    const ease = (v: number, t: number) => (Math.abs(t - v) < 0.002 ? t : v + (t - v) * k);
    this.vIn = ease(this.vIn, tIn);
    this.vOut = ease(this.vOut, tOut);
    this.figure.style.setProperty('--life', (this.vIn * (1 - this.vOut)).toFixed(3));

    // Hand-over between the landed dust and the still HD photo. The two never fade at the same
    // time (two half-transparent layers would let the ring behind show through): arriving, the
    // photo comes in fully under the dust, then the dust fades off it; leaving, the dust comes
    // back fully over the photo, then the photo goes from under it.
    const photo = smooth(0.9, 0.95, this.vIn) * (1 - smooth(0.015, 0.035, this.vOut));
    this.photo.style.opacity = photo.toFixed(3);
    const dustIn = 1 - smooth(0.95, 1, this.vIn);
    const dustOut = smooth(0, 0.015, this.vOut);
    const fade = 1 - (1 - dustIn) * (1 - dustOut);

    const idle = fade < 0.002 || this.vIn < 0.002 || this.vOut > 0.998;
    if (idle) {
      if (this.drawn) {
        this.renderer.clear();
        this.drawn = false;
      }
      return;
    }
    const u = this.material.uniforms;
    u.uIn.value = this.vIn;
    u.uOut.value = this.vOut;
    u.uTime.value = time;
    u.uFade.value = fade;
    this.renderer.render(this.scene, this.camera);
    this.drawn = true;
  }
}
