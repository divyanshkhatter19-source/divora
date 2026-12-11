import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { workImageUrl } from '../quality';
import { ADDITIVE } from '../blend';

/** Body proportions (world units before scaling). */
const W = 1.6;
const H = 1.1;
const D = 0.09;
const BEZEL = 0.055;
const SCREEN_W = W - BEZEL * 2;
const SCREEN_H = H - BEZEL * 2;
const TWO_PI = Math.PI * 2;

const glassVert = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = -mv.xyz;
  vUv = uv;
  gl_Position = projectionMatrix * mv;
}
`;

const glassFrag = /* glsl */ `
uniform float uTime;
uniform float uSpin;
uniform vec3 uGold;
uniform vec3 uEmber;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  float ndv = abs(dot(N, V));
  float f = pow(1.0 - ndv, 2.4);
  vec3 R = reflect(-V, N);
  // Procedural studio: soft light bars sweeping across the glass.
  float bars = smoothstep(0.82, 1.0, sin(R.y * 5.0 + R.x * 2.2 + uTime * 0.25 + uSpin) * 0.5 + 0.5);
  float key = smoothstep(0.5, 1.0, R.x * 0.7 + R.y * 0.5);
  vec3 env = vec3(0.028, 0.032, 0.044)
    + vec3(1.0, 0.95, 0.86) * bars * 0.55
    + uGold * key * 0.35
    + vec3(0.6, 0.67, 0.82) * smoothstep(0.4, 1.0, -R.x) * 0.18;
  vec3 col = env * (0.35 + f * 1.4) + mix(uGold, uEmber, 0.4) * f * 0.35;
  float a = clamp(0.07 + f * 0.8 + bars * 0.14, 0.0, 0.92);
  gl_FragColor = vec4(col * a, a);
  #include <colorspace_fragment>
}
`;

const auraFrag = /* glsl */ `
uniform vec3 uGold;
uniform vec3 uEmber;
uniform float uPulse;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * vec2(1.6, 1.0);
  float d = length(p);
  float edge = 1.0 - smoothstep(0.3, 0.5, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)));
  float g = exp(-d * d * 14.0) * (0.35 + uPulse * 0.65) * edge;
  vec3 col = mix(uGold, uEmber, smoothstep(0.0, 0.4, d)) * g;
  gl_FragColor = vec4(col * 0.22, 0.0);
  #include <colorspace_fragment>
}
`;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draws browser chrome (dots + address bar) above a screenshot. */
function composeScreen(img: HTMLImageElement | null, url: string, width: number): THREE.CanvasTexture {
  const cw = width;
  const bar = Math.round(cw * 0.045);
  const ch = Math.round(cw / (SCREEN_W / SCREEN_H));
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0c0e14';
  ctx.fillRect(0, 0, cw, ch);
  if (img) {
    // Cover-fit the screenshot under the bar.
    const ih = ch - bar;
    const s = Math.max(cw / img.naturalWidth, ih / img.naturalHeight);
    const dw = img.naturalWidth * s;
    ctx.drawImage(img, (cw - dw) / 2, bar, dw, img.naturalHeight * s);
  } else {
    const g = ctx.createLinearGradient(0, 0, cw, ch);
    g.addColorStop(0, '#10131a');
    g.addColorStop(1, '#151822');
    ctx.fillStyle = g;
    ctx.fillRect(0, bar, cw, ch - bar);
  }
  // Chrome
  ctx.fillStyle = '#12151c';
  ctx.fillRect(0, 0, cw, bar);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, bar - 1, cw, 1);
  const r = bar * 0.14;
  ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(bar * 0.6 + i * r * 3.2, bar / 2, r, 0, TWO_PI);
    ctx.fill();
  });
  const pw = cw * 0.42;
  roundRect(ctx, (cw - pw) / 2, bar * 0.2, pw, bar * 0.6, bar * 0.3);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fill();
  ctx.fillStyle = 'rgba(241,236,226,0.75)';
  ctx.font = `500 ${Math.round(bar * 0.32)}px Satoshi, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(url, cw / 2, bar / 2 + 1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function backTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round(512 / (SCREEN_W / SCREEN_H));
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(c.width / 2, c.height / 2, 10, c.width / 2, c.height / 2, c.width * 0.7);
  g.addColorStop(0, '#131620');
  g.addColorStop(1, '#080a0e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  // The Divora mark: a stem and an eclipse crescent bowl.
  const s = c.height * 0.34;
  ctx.save();
  ctx.translate(c.width / 2 - s * 0.38, c.height / 2 - s / 2);
  ctx.scale(s / 100, s / 100);
  ctx.fillStyle = '#f1ece2';
  ctx.fillRect(0, 0, 20, 100);
  const grad = ctx.createLinearGradient(25, 0, 75, 100);
  grad.addColorStop(0, '#E6D2A8');
  grad.addColorStop(0.45, '#c9a86c');
  grad.addColorStop(1, '#A07C45');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(25.5, 50, 50, -Math.PI / 2, Math.PI / 2);
  ctx.closePath();
  const dy = Math.sqrt(33.5 * 33.5 - 8.5 * 8.5);
  ctx.moveTo(25.5, 50 - dy);
  ctx.arc(17, 50, 33.5, -Math.asin(dy / 33.5), Math.asin(dy / 33.5));
  ctx.closePath();
  ctx.fill('evenodd');
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface Screen {
  image: string;
  url: string;
}

/** Resolves with the image once it has fully arrived (and, where the browser can, been decoded
 *  off the main thread), or null if it cannot be loaded. Never hands back a half-loaded image. */
function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      img
        .decode()
        .catch(() => undefined)
        .then(() => resolve(img.naturalWidth > 0 ? img : null));
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export class GlassBrowser {
  readonly group = new THREE.Group();
  private spinner = new THREE.Group();
  private glass: THREE.Mesh;
  private screen: THREE.Mesh;
  private screenMat: THREE.MeshBasicMaterial;
  private aura: THREE.Mesh;
  private glassMat: THREE.ShaderMaterial;
  private textures: (THREE.Texture | null)[];
  /** Failed attempts per screen: a screen is retried a few times, then left out. */
  private tries: number[];
  private loading = new Map<number, Promise<boolean>>();
  private preloading = false;
  private current = 0;
  /** Still showing the empty placeholder (the first screenshot has not arrived yet). */
  private blank = true;
  private facingFront = true;

  // Physics
  rot = 0;
  vel = 0;
  private dragging = false;
  /** Where a click or tap is turning the window to: exactly one turn per flick. */
  private goal: number | null = null;
  private tiltX = 0;
  private tiltY = 0;

  /** `prepare` sends a finished screen to the graphics card ahead of time, so showing it later
   *  never stalls a frame mid-spin. */
  constructor(
    private screens: Screen[],
    private texWidth: number,
    private prepare?: (t: THREE.Texture) => void,
  ) {
    this.textures = screens.map(() => null);
    this.tries = screens.map(() => 0);
    this.glassMat = new THREE.ShaderMaterial({
      vertexShader: glassVert,
      fragmentShader: glassFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        uTime: { value: 0 },
        uSpin: { value: 0 },
        uGold: { value: new THREE.Color('#eadbb8') },
        uEmber: { value: new THREE.Color('#a8854c') },
      },
    });
    this.glass = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 5, 0.07), this.glassMat);
    this.glass.renderOrder = 3;

    this.screenMat = new THREE.MeshBasicMaterial({ map: composeScreen(null, '', 256), toneMapped: false });
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN_W, SCREEN_H), this.screenMat);
    this.screen.position.z = D * 0.18;
    this.screen.renderOrder = 1;

    const back = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN_W, SCREEN_H), new THREE.MeshBasicMaterial({ map: backTexture(), toneMapped: false }));
    back.rotation.y = Math.PI;
    back.position.z = -D * 0.18;
    back.renderOrder = 1;

    this.aura = new THREE.Mesh(
      new THREE.PlaneGeometry(W * 2.6, H * 2.6),
      new THREE.ShaderMaterial({
        vertexShader: glassVert,
        fragmentShader: auraFrag,
        transparent: true,
        depthWrite: false,
        ...ADDITIVE,
        uniforms: { uGold: { value: new THREE.Color('#d2b47e') }, uEmber: { value: new THREE.Color('#a8854c') }, uPulse: { value: 0 } },
      }),
    );
    this.aura.position.z = -0.6;
    this.aura.renderOrder = 0;

    this.spinner.add(this.screen, back, this.glass);
    this.group.add(this.aura, this.spinner);
    this.load(0);
  }

  /** Builds screen i. A screen only exists once its screenshot has fully loaded: a failed or slow
   *  image never becomes a blank page, and a failure can be retried later. */
  private load(i: number): Promise<boolean> {
    if (this.textures[i]) return Promise.resolve(true);
    const pending = this.loading.get(i);
    if (pending) return pending;
    const s = this.screens[i];
    const job = (async () => {
      const sources = [await workImageUrl(s.image, this.texWidth >= 1600 ? 1920 : 1024), `/work/${s.image}-1024.jpg`];
      for (const src of sources) {
        const img = await loadImage(src);
        if (!img) continue;
        try {
          const tex = composeScreen(img, s.url, this.texWidth);
          this.prepare?.(tex);
          this.textures[i] = tex;
          // The window was still on the empty placeholder: show this page straight away.
          if (this.blank && i === this.current) this.show(i);
          return true;
        } catch {
          // Could not draw this one (out of memory, say): try the smaller fallback.
        }
      }
      this.tries[i]++;
      return false;
    })();
    this.loading.set(i, job);
    job.then(() => this.loading.delete(i));
    return job;
  }

  /** Loads every screen in the background, one at a time, nearest first (the next one each way,
   *  then the rest), so a flick always has a page ready to show. */
  preloadAll() {
    if (this.preloading) return;
    const n = this.screens.length;
    const order: number[] = [];
    for (let k = 0; k < n; k++) {
      for (const j of [(this.current + k) % n, (this.current - k + n) % n]) {
        if (!order.includes(j) && !this.textures[j] && this.tries[j] < 3) order.push(j);
      }
    }
    if (!order.length) return;
    // One pass at a time; a later flick starts another pass for anything that failed.
    this.preloading = true;
    (async () => {
      for (const i of order) await this.load(i);
      this.preloading = false;
    })();
  }

  /** The next screen that is ready, walking from the current one in the spin direction. */
  private nextReady(dir: number) {
    const n = this.screens.length;
    for (let k = 1; k < n; k++) {
      const j = (((this.current + dir * k) % n) + n) % n;
      if (this.textures[j]) return j;
    }
    return -1;
  }

  private show(i: number) {
    const t = this.textures[i];
    if (!t) return;
    this.current = i;
    this.blank = false;
    this.screenMat.map = t;
    this.screenMat.needsUpdate = true;
  }

  /** Fit the window into a box (centre + width in world units). */
  fit(x: number, y: number, width: number) {
    this.group.position.set(x, y, 0);
    const s = width / W;
    this.group.scale.setScalar(s * 0.92);
  }

  // ── Interaction ─────────────────────────────────────────
  /** A click-turn is under way (a press now may be another click, so it should not stop it). */
  get turning() {
    return this.goal !== null;
  }
  grab() {
    this.dragging = true;
    this.goal = null;
    this.preloadAll();
  }
  drag(dxWorldPerSec: number, dxWorld: number) {
    this.rot += dxWorld * 1.6;
    this.vel = dxWorldPerSec * 1.6;
  }
  release() {
    this.dragging = false;
  }
  /** A click or tap turns it exactly once, to the next page. A click mid-turn queues one more
   *  (at most two turns ahead); a click the other way turns it back. */
  flick(dir: number) {
    const d = Math.sign(dir) || 1;
    const rest = Math.round(this.rot / TWO_PI) * TWO_PI;
    let goal = (this.goal ?? rest) + d * TWO_PI;
    const limit = rest + d * 2 * TWO_PI;
    if ((goal - limit) * d > 0) goal = limit;
    this.goal = goal;
    this.preloadAll();
  }
  tilt(nx: number, ny: number) {
    this.tiltX = ny * 0.18;
    this.tiltY = nx * 0.22;
  }

  update(time: number, dt: number) {
    if (!this.dragging && this.goal !== null) {
      // A flick: one quick, sure turn to the goal (a spring, damped just short of critical),
      // in small steps so a slow frame cannot throw it off.
      const k = 45;
      const c = 2 * Math.sqrt(k) * 0.85;
      const steps = Math.max(1, Math.ceil(dt * 120));
      const h = dt / steps;
      for (let n = 0; n < steps; n++) {
        this.vel += (-k * (this.rot - this.goal) - c * this.vel) * h;
        this.rot += this.vel * h;
      }
      if (Math.abs(this.rot - this.goal) < 0.002 && Math.abs(this.vel) < 0.02) {
        this.rot = this.goal;
        this.vel = 0;
        this.goal = null;
      }
    } else if (!this.dragging) {
      // After a drag: inertia with friction, then a spring settles it facing front.
      this.vel *= Math.exp(-1.25 * dt);
      if (Math.abs(this.vel) < 2.2) {
        const target = Math.round(this.rot / TWO_PI) * TWO_PI;
        const k = 18;
        const c = 6.5;
        this.vel += (-k * (this.rot - target) - c * this.vel) * dt;
      }
      this.rot += this.vel * dt;
    }

    // New project on every turn: swap the screen while it faces away, to the next page that is
    // ready (all of them load in the background, so normally simply the next one).
    const facing = Math.cos(this.rot) > -0.1;
    if (!facing && this.facingFront) {
      const next = this.nextReady(this.vel >= 0 ? 1 : -1);
      if (next >= 0) this.show(next);
      this.preloadAll();
    }
    this.facingFront = facing;

    const float = Math.sin(time * 0.9) * 0.04;
    this.spinner.rotation.set(this.tiltX + Math.sin(time * 0.6) * 0.04, this.rot + this.tiltY - 0.18, Math.sin(time * 0.5) * 0.015);
    this.spinner.position.y = float;
    this.glassMat.uniforms.uTime.value = time;
    this.glassMat.uniforms.uSpin.value = this.rot;
    (this.aura.material as THREE.ShaderMaterial).uniforms.uPulse.value = Math.min(1, Math.abs(this.vel) / 10);
  }
}
