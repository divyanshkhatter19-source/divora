import * as THREE from 'three';
import { gsap } from 'gsap';

const vert = /* glsl */ `
uniform float uTime;
uniform float uMorph;
uniform float uExplode;
uniform float uSize;
uniform float uPR;
uniform float uStrength;
uniform float uRadius;
uniform vec3 uMouse;
uniform vec3 uOrigin;
uniform vec2 uRes;
uniform vec2 uBox;
attribute vec3 aCloud;
attribute vec4 aSeed;
varying float vHeat;
varying float vAlpha;
varying float vSeed;
varying float vEx;
varying float vShade;

void main() {
  // Morph in from the cloud, each particle with its own delay.
  float m = clamp((uMorph - aSeed.x * 0.5) / 0.5, 0.0, 1.0);
  m = 1.0 - pow(1.0 - m, 3.0);
  vec3 p = mix(aCloud, position, m);
  float sw = 1.0 - m;
  p.x += sin(uTime * 0.6 + aSeed.y * 12.0) * sw * 0.8;
  p.y += cos(uTime * 0.5 + aSeed.z * 12.0) * sw * 0.8;

  // Living shimmer.
  p += vec3(sin(uTime * 1.3 + aSeed.y * 30.0), cos(uTime * 1.1 + aSeed.z * 30.0), sin(uTime * 0.9 + aSeed.w * 30.0)) * 0.01;

  // Magnetic field around the cursor / finger: push out and swirl.
  vec2 d = p.xy - uMouse.xy;
  float dist = length(d);
  float infl = smoothstep(uRadius, 0.0, dist) * uStrength * m;
  vec2 dir = d / max(dist, 1e-3);
  p.xy += dir * infl * 0.5 + vec2(-dir.y, dir.x) * infl * 0.22;
  p.z += infl * 1.4;

  // Dither explosion.
  float e = uExplode;
  vec3 ed = normalize(p - uOrigin + (aSeed.yzw - 0.5) * 1.6);
  p += ed * e * (0.9 + aSeed.x * 3.6);
  p.y -= e * e * aSeed.w * 0.9;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float px = smoothstep(0.02, 0.3, e);
  float grid = mix(1.0, 6.0, px) * uPR;
  if (e > 0.01) {
    vec2 ndc = gl_Position.xy / gl_Position.w;
    vec2 s = (ndc * 0.5 + 0.5) * uRes;
    s = floor(s / grid) * grid + grid * 0.5;
    gl_Position.xy = ((s / uRes) * 2.0 - 1.0) * gl_Position.w;
  }

  float size = uSize * uPR * (0.8 + aSeed.w * 0.4) * (1.0 + infl * 0.8) * (12.0 / -mv.z);
  gl_PointSize = mix(size, grid, px);

  vHeat = infl;
  vSeed = aSeed.y;
  vEx = e;
  vAlpha = mix(0.25, 1.0, m);
  vShade = clamp((position.y - uBox.x) / uBox.y + 0.5, 0.0, 1.0);
}
`;

const frag = /* glsl */ `
uniform vec3 uInk;
uniform vec3 uGold;
uniform vec3 uEmber;
varying float vHeat;
varying float vAlpha;
varying float vSeed;
varying float vEx;
varying float vShade;

float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float px = smoothstep(0.02, 0.3, vEx);
  float r2 = dot(c, c) * 4.0;
  float r = sqrt(r2) * 0.5;
  float shape = mix(1.0 - smoothstep(0.28, 0.5, r), 1.0, px);
  if (shape < 0.01) discard;

  // Ordered-dither dissolve while exploding.
  if (vEx > 0.01 && bayer4(gl_FragCoord.xy * 0.5) < vEx * (0.25 + 0.75 * vSeed)) discard;

  vec3 ink = mix(mix(uInk, uGold, 0.55) * 0.9, uInk * 1.05, smoothstep(0.0, 0.85, vShade));
  vec3 col = mix(ink, uGold, smoothstep(0.05, 0.8, vHeat));
  col = mix(col, uEmber, smoothstep(0.55, 1.0, vHeat) * 0.7);
  col = mix(col, mix(uGold, uEmber, vSeed), px);
  // A few embers live in the letters all the time.
  col = mix(col, uGold, step(0.965, vSeed) * 0.85);

  float a = shape * vAlpha * mix(0.55 + 0.45 * fract(vSeed * 7.31), 0.9, px);
  gl_FragColor = vec4(col * a, 0.0); // additive: overlaps build into glow
  #include <colorspace_fragment>
}
`;

export interface Box {
  /** Centre and size in world units, on the z = 0 plane. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export class ParticleText {
  readonly points: THREE.Points;
  readonly material: THREE.ShaderMaterial;
  private geometry = new THREE.BufferGeometry();
  private count: number;
  private mouse = new THREE.Vector3(99, 99, 0);
  private strength = 0;
  private exploding = false;
  box: Box = { x: 0, y: 0, w: 1, h: 1 };

  constructor(count: number) {
    this.count = count;
    this.material = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uExplode: { value: 0 },
        uSize: { value: 2.2 },
        uPR: { value: 1 },
        uStrength: { value: 0 },
        uRadius: { value: 1.1 },
        uBox: { value: new THREE.Vector2(0, 1) },
        uMouse: { value: this.mouse },
        uOrigin: { value: new THREE.Vector3() },
        uRes: { value: new THREE.Vector2(1, 1) },
        uInk: { value: new THREE.Color('#f3eee4') },
        uGold: { value: new THREE.Color('#eadbb8') },
        uEmber: { value: new THREE.Color('#a8854c') },
      },
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  /** Samples "DIVORA" from the real font and fits it into `box`. */
  build(box: Box, fontFamily: string, cssWidth: number, pr: number) {
    this.box = box;
    const word = 'DIVORA';
    const cw = Math.round(Math.min(1600, Math.max(700, cssWidth * pr)));
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    // Measure at a reference size, then scale so the word fills the canvas width.
    const ref = 200;
    const spacing = 0.04;
    ctx.font = `600 ${ref}px ${fontFamily}`;
    const widths = [...word].map((ch) => ctx.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0) + ref * spacing * (word.length - 1);
    const fs = (ref * cw) / total;
    ctx.font = `600 ${fs}px ${fontFamily}`;
    const m = ctx.measureText('D');
    const capH = m.actualBoundingBoxAscent || fs * 0.7;
    const ch = Math.ceil(capH + 8);
    ctx.canvas.width = cw;
    ctx.canvas.height = ch;
    ctx.font = `600 ${fs}px ${fontFamily}`;
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'alphabetic';
    let x = 0;
    [...word].forEach((c, i) => {
      ctx.fillText(c, x, capH + 4);
      x += (widths[i] * fs) / ref + fs * spacing;
    });

    const data = ctx.getImageData(0, 0, cw, ch).data;
    const alpha = (x: number, y: number) => (x < 0 || y < 0 || x >= cw || y >= ch ? 0 : data[(y * cw + x) * 4 + 3]);
    const filled: number[] = [];
    const edges: number[] = [];
    for (let y = 0; y < ch; y++) {
      for (let xx = 0; xx < cw; xx++) {
        if (alpha(xx, y) <= 128) continue;
        filled.push(xx, y);
        // Edge pixels keep the letter shapes crisp.
        if (alpha(xx - 2, y) < 128 || alpha(xx + 2, y) < 128 || alpha(xx, y - 2) < 128 || alpha(xx, y + 2) < 128) edges.push(xx, y);
      }
    }

    const n = this.count;
    const pos = new Float32Array(n * 3);
    const cloud = new Float32Array(n * 3);
    const seed = new Float32Array(n * 4);
    const scale = box.w / cw;
    const depth = Math.min(0.12, box.w * 0.01);
    const pts = filled.length / 2;
    const eps = edges.length / 2;

    // Stratified sampling: an even field of points (no clumps or holes), with a share
    // reserved for the letter edges so the shapes stay crisp.
    const edgeShare = 0.22;
    const step = Math.max(1, Math.sqrt(pts / (n * (1 - edgeShare))));
    const grid: number[] = [];
    for (let gy = step / 2; gy < ch; gy += step) {
      for (let gx = step / 2; gx < cw; gx += step) {
        const jx = gx + (Math.random() - 0.5) * step * 0.35;
        const jy = gy + (Math.random() - 0.5) * step * 0.35;
        if (alpha(Math.floor(jx), Math.floor(jy)) > 128) grid.push(jx, jy);
      }
    }
    const gridCount = Math.min(grid.length / 2, n);
    for (let i = 0; i < n; i++) {
      let px: number;
      let py: number;
      if (i < gridCount) {
        px = grid[i * 2];
        py = grid[i * 2 + 1];
      } else {
        const src = eps > 0 ? edges : filled;
        const k = Math.floor(Math.random() * (eps > 0 ? eps : pts)) * 2;
        px = src[k] + Math.random();
        py = src[k + 1] + Math.random();
      }
      pos[i * 3] = box.x + (px - cw / 2) * scale;
      pos[i * 3 + 1] = box.y - (py - ch / 2) * scale;
      pos[i * 3 + 2] = (Math.random() - 0.5) * depth;

      // A wide, swirling cloud to morph in from.
      const r = 3 + Math.random() * 6;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      cloud[i * 3] = box.x + r * Math.sin(ph) * Math.cos(th) * 1.4;
      cloud[i * 3 + 1] = box.y + r * Math.cos(ph) * 0.8;
      cloud[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th) - 2;

      seed[i * 4] = Math.random();
      seed[i * 4 + 1] = Math.random();
      seed[i * 4 + 2] = Math.random();
      seed[i * 4 + 3] = Math.random();
    }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geometry.setAttribute('aCloud', new THREE.BufferAttribute(cloud, 3));
    this.geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    this.geometry.computeBoundingSphere();
    // Point size from the real density on screen, so letters read as solid light on every device.
    const cssPerSample = cssWidth / cw;
    const gap = step * cssPerSample;
    this.material.uniforms.uSize.value = THREE.MathUtils.clamp(gap * 0.95, 1.6, 4.5);
    this.material.uniforms.uRadius.value = THREE.MathUtils.clamp(box.h * 0.9, 0.55, 1.3);
    this.material.uniforms.uBox.value.set(box.y, (ch * scale));
  }

  setDensity(fraction: number) {
    this.geometry.setDrawRange(0, Math.floor(this.count * fraction));
  }

  morphIn(instant: boolean) {
    const u = this.material.uniforms.uMorph;
    if (instant) u.value = 1;
    else gsap.fromTo(u, { value: 0 }, { value: 1, duration: 2.6, ease: 'power2.out', delay: 0.15 });
  }

  explode(origin: THREE.Vector3) {
    if (this.exploding) return;
    this.exploding = true;
    this.material.uniforms.uOrigin.value.copy(origin);
    const u = this.material.uniforms.uExplode;
    gsap
      .timeline({ onComplete: () => void (this.exploding = false) })
      .to(u, { value: 1, duration: 0.55, ease: 'expo.out' })
      .to(u, { value: 0, duration: 1.7, ease: 'expo.inOut' }, '+=0.2');
  }

  update(time: number, dt: number, pointer: THREE.Vector3 | null, pr: number, w: number, h: number) {
    const u = this.material.uniforms;
    u.uTime.value = time;
    u.uPR.value = pr;
    u.uRes.value.set(w * pr, h * pr);
    const target = pointer ? 1 : 0;
    this.strength += (target - this.strength) * Math.min(1, dt * 4);
    if (pointer) this.mouse.lerp(pointer, Math.min(1, dt * 10));
    u.uStrength.value = this.strength;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
