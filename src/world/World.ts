import * as THREE from 'three';
import { state, clamp } from '../state';
import { onFrame } from '../loop';
import { projects, HERO_PROJECT } from '../data/projects';
import type { Quality } from './quality';
import { ParticleText } from './hero/ParticleText';
import { GlassBrowser, type Screen } from './hero/GlassBrowser';
import { Backdrop } from './hero/Backdrop';
import { Tunnel } from './tunnel/Tunnel';
import { RiftPass } from './RiftPass';

const root = document.documentElement;
const HERO_Z = 12;

type IdleWindow = Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
/** Runs fn in a quiet moment between frames (within `wait` ms; a plain timer where unsupported). */
function idle(fn: () => void, wait: number) {
  const ric = (window as IdleWindow).requestIdleCallback;
  if (ric) ric(fn, { timeout: wait });
  else setTimeout(fn, Math.min(wait, 300));
}

/** One renderer, one canvas, one camera journey: hero → rift → tunnel. */
export class World {
  private renderer: THREE.WebGLRenderer;
  private heroScene = new THREE.Scene();
  private heroCam = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
  private text: ParticleText;
  private browser: GlassBrowser;
  private backdrop: Backdrop;
  private tunnel: Tunnel;
  private rift = new RiftPass();
  private w = 1;
  private h = 1;
  private wpp = 0.01; // world units per CSS px on the hero plane
  private pr = 1;
  private ready = false;
  private pointerWorld = new THREE.Vector3();
  private sway = { x: 0, y: 0 };
  private boxBrowser = { x: 0, y: 0, w: 1, h: 1 }; // px, document coords
  private perf = { ema: 1 / 60, slow: 0, warm: 0, drops: 0 };

  constructor(private canvas: HTMLCanvasElement, q: Quality) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias, alpha: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor('#07080c', 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.pr = q.dpr;
    this.renderer.setPixelRatio(this.pr);
    this.heroScene.background = new THREE.Color('#07080c');

    this.backdrop = new Backdrop(q.tier === 'low' ? 500 : 1100);
    this.heroScene.add(this.backdrop.group);

    this.text = new ParticleText(q.particles);
    this.heroScene.add(this.text.points);

    const screens: Screen[] = [];
    const host = (u: string) => new URL(u).host;
    // The hero window opens on HERO_PROJECT; the tunnel keeps the order of the data file.
    const lead = projects.findIndex((p) => p.id === HERO_PROJECT);
    const hero = lead > 0 ? [...projects.slice(lead), ...projects.slice(0, lead)] : projects;
    hero.forEach((p) => screens.push({ image: p.image, url: host(p.url) }));
    hero.forEach((p) => p.screens?.forEach((s) => screens.push({ image: s, url: host(p.url) })));
    // Each finished screen goes to the graphics card in a quiet moment, not in the middle of a turn.
    this.browser = new GlassBrowser(screens, q.textureWidth === 1920 ? 1600 : 1024, (t) => idle(() => this.renderer.initTexture(t), 1000));
    this.heroScene.add(this.browser.group);

    this.tunnel = new Tunnel(projects, q);

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      root.classList.remove('webgl-ready', 'has-particles');
      root.classList.add('no-webgl');
    });

    this.resize();
    let rt = 0;
    window.addEventListener('resize', () => {
      cancelAnimationFrame(rt);
      rt = requestAnimationFrame(() => this.resize());
    });

    this.bindHero();
    if (import.meta.env.DEV) (window as unknown as { __world: World }).__world = this;
    onFrame((t, dt) => this.frame(t / 1000, dt));

    document.fonts.load('600 100px "Clash Display"').finally(() => {
      this.layout(true);
      this.text.morphIn(state.reduced);
      this.ready = true;
      root.classList.add('webgl-ready', 'has-particles');
      // Then the other pages of the glass window load in the background, so every flick is instant.
      idle(() => this.browser.preloadAll(), 3000);
    });
  }

  // ── Sizing & layout ────────────────────────────────────────
  private maxH = 0;

  private resize() {
    const w = this.canvas.clientWidth;
    const widthChanged = Math.abs(w - this.w) > 1;
    // Phones: the browser bars hide on scroll and the screen gets taller. Size the canvas to the
    // tallest the screen has been (never shrinking), so the scene always reaches the bottom edge
    // and does not jump when the bars come back.
    if (widthChanged) this.maxH = 0;
    this.maxH = Math.max(this.maxH, window.innerHeight, document.documentElement.clientHeight, largeViewportHeight());
    this.canvas.style.height = `${this.maxH}px`;
    const h = this.maxH;
    if (!widthChanged && h === this.h && this.ready) return;
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);
    const bw = Math.floor(w * this.pr);
    const bh = Math.floor(h * this.pr);
    this.rift.setSize(bw, bh);
    this.heroCam.aspect = w / h;
    this.heroCam.position.z = HERO_Z;
    this.heroCam.updateProjectionMatrix();
    this.wpp = (2 * HERO_Z * Math.tan(THREE.MathUtils.degToRad(this.heroCam.fov / 2))) / h;
    this.tunnel.resize(w, h);
    // The pixel-to-world scale depends on the height, so the hero word is re-fitted on any change.
    if (this.ready) this.layout(true);
  }

  /** Places the 3D hero exactly where the CSS layout puts the title and the window. */
  private layout(rebuildText: boolean) {
    const sy = state.scrollY;
    const toWorld = (px: number, py: number) => new THREE.Vector2((px - this.w / 2) * this.wpp, -(py - this.h / 2) * this.wpp);

    const span = document.querySelector<HTMLElement>('.hero__title span')!;
    const r = span.getBoundingClientRect();
    if (rebuildText) {
      const c = toWorld(r.left + r.width / 2, r.top + sy + r.height / 2);
      // Caps sit in the middle ~70% of the line box.
      this.text.build({ x: c.x, y: c.y + r.height * 0.02 * this.wpp, w: r.width * this.wpp, h: r.height * 0.72 * this.wpp }, '"Clash Display", sans-serif', r.width, this.pr);
    }

    const b = document.querySelector<HTMLElement>('.hit--browser')!.getBoundingClientRect();
    this.boxBrowser = { x: b.left, y: b.top + sy, w: b.width, h: b.height };
    const bc = toWorld(b.left + b.width / 2, b.top + sy + b.height / 2);
    this.browser.fit(bc.x, bc.y, b.width * this.wpp);
  }

  // ── Hero interaction ───────────────────────────────────────
  private bindHero() {
    const word = document.querySelector<HTMLButtonElement>('.hit--word')!;
    word.addEventListener('click', (e) => {
      const origin = e.detail === 0 ? new THREE.Vector3(this.text.box.x, this.text.box.y, 0) : this.screenToWorld(e.clientX, e.clientY);
      this.text.explode(origin);
    });

    const hit = document.querySelector<HTMLButtonElement>('.hit--browser')!;
    // Someone reaching for the window: make sure every page is on its way.
    const warm = () => this.browser.preloadAll();
    hit.addEventListener('pointerenter', warm, { once: true });
    hit.addEventListener('focus', warm, { once: true });
    let down = false;
    let grabbed = false;
    let startX = 0;
    let lastX = 0;
    let lastT = 0;
    let startT = 0;
    let moved = 0;
    let suppressClick = false;
    hit.addEventListener('pointerdown', (e) => {
      down = true;
      startX = lastX = e.clientX;
      startT = lastT = performance.now();
      moved = 0;
      // Pressing holds the window (and catches one that is still coasting), except during a
      // click-turn: that press may be the next click, so the turn carries on unless it drags.
      grabbed = !this.browser.turning;
      if (grabbed) this.browser.grab();
      hit.setPointerCapture(e.pointerId);
    });
    hit.addEventListener('pointermove', (e) => {
      if (!down) return;
      moved = Math.max(moved, Math.abs(e.clientX - startX));
      if (!grabbed) {
        if (moved < 6) return;
        grabbed = true;
        this.browser.grab();
      }
      const now = performance.now();
      const dx = e.clientX - lastX;
      const dt = Math.max(0.008, (now - lastT) / 1000);
      const dRot = (dx / Math.max(120, this.boxBrowser.w)) * Math.PI * 1.3;
      this.browser.rot += dRot;
      this.browser.vel = this.browser.vel * 0.4 + (dRot / dt) * 0.6;
      lastX = e.clientX;
      lastT = now;
    });
    const end = (e: PointerEvent) => {
      if (!down) return;
      down = false;
      if (grabbed) {
        // A drag that stopped before release should not keep spinning.
        if (performance.now() - lastT > 90) this.browser.vel *= 0.2;
        this.browser.release();
      }
      if (moved < 6 && performance.now() - startT < 350 && e.type === 'pointerup') {
        const r = hit.getBoundingClientRect();
        this.browser.flick(e.clientX < r.left + r.width / 2 ? -1 : 1);
        suppressClick = true;
      }
    };
    hit.addEventListener('pointerup', end);
    hit.addEventListener('pointercancel', end);
    hit.addEventListener('click', (e) => {
      // Keyboard (Enter / Space) gives it a spin; pointer clicks were handled above.
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      if (e.detail === 0) this.browser.flick(1);
    });
  }

  private screenToWorld(x: number, y: number) {
    return new THREE.Vector3((x - this.w / 2) * this.wpp + this.heroCam.position.x, -(y - this.h / 2) * this.wpp + this.heroCam.position.y, 0);
  }

  // ── Frame ───────────────────────────────────────────────────
  private frame(time: number, dt: number) {
    if (!this.ready) return;
    this.monitor(dt);

    const p = state.rift;
    const fade = state.afterWork;
    this.canvas.style.opacity = fade > 0 ? String(1 - fade) : ''; // later sections sit on the plain void
    if (fade >= 1) return; // the scene is behind later sections, no need to draw

    const listMode = state.workMode === 'list';
    const drawHero = p < 0.999;
    const drawTunnel = p > 0.001;

    if (drawHero) {
      // Hero follows the page for the first part of the scroll, then holds while the rift opens.
      const cam = this.heroCam;
      const pt = state.pointer;
      const recent = pt.active && (pt.type === 'mouse' || performance.now() - pt.moved < 1200);
      const nx = recent ? pt.x / this.w - 0.5 : 0;
      const ny = recent ? pt.y / this.h - 0.5 : 0;
      const k = Math.min(1, dt * 2.5);
      this.sway.x += (nx * 0.35 - this.sway.x) * k;
      this.sway.y += (-ny * 0.2 - this.sway.y) * k;
      cam.position.set(this.sway.x, -state.heroScroll * this.wpp + this.sway.y, HERO_Z - p * 3.5);

      let pw: THREE.Vector3 | null = null;
      if (recent && p < 0.2) {
        pw = this.pointerWorld.copy(this.screenToWorld(pt.x, pt.y));
        // Tilt the window toward the pointer when it is close.
        const bx = this.boxBrowser.x + this.boxBrowser.w / 2;
        const by = this.boxBrowser.y - state.scrollY + this.boxBrowser.h / 2;
        const tx = clamp((pt.x - bx) / this.boxBrowser.w, -1, 1);
        const ty = clamp((pt.y - by) / this.boxBrowser.h, -1, 1);
        this.browser.tilt(tx, ty);
      } else {
        this.browser.tilt(0, 0);
      }
      this.text.update(time, dt, pw, this.pr, this.w, this.h);
      this.browser.update(time, dt);
      this.backdrop.update(time, this.pr);
    }
    if (drawTunnel) this.tunnel.update(time, dt, listMode);

    const r = this.renderer;
    if (!drawTunnel) {
      r.setRenderTarget(null);
      r.render(this.heroScene, this.heroCam);
    } else if (!drawHero) {
      r.setRenderTarget(null);
      r.render(this.tunnel.scene, this.tunnel.camera);
    } else {
      r.setRenderTarget(this.rift.heroRT);
      r.render(this.heroScene, this.heroCam);
      r.setRenderTarget(this.rift.tunnelRT);
      r.render(this.tunnel.scene, this.tunnel.camera);
      this.rift.render(r, p, time);
    }
  }

  /** Lowers quality automatically if frames run slow. */
  private monitor(dt: number) {
    const pf = this.perf;
    pf.warm += dt;
    if (pf.warm < 3 || document.hidden) return;
    pf.ema += (dt - pf.ema) * 0.05;
    if (pf.ema > 1 / 42) pf.slow += dt;
    else pf.slow = Math.max(0, pf.slow - dt * 0.5);
    if (pf.slow > 2 && pf.drops < 3) {
      pf.slow = 0;
      pf.drops++;
      if (this.pr > 1) {
        this.pr = Math.max(1, this.pr * 0.75);
      } else {
        this.pr = Math.max(0.75, this.pr * 0.85);
        this.text.setDensity(pf.drops >= 2 ? 0.55 : 0.75);
      }
      this.renderer.setPixelRatio(this.pr);
      this.renderer.setSize(this.w, this.h, false);
      this.rift.setSize(Math.floor(this.w * this.pr), Math.floor(this.h * this.pr));
    }
  }
}

/** Height of the screen with the mobile browser bars hidden (100lvh), where supported. */
function largeViewportHeight() {
  if (!CSS.supports('height', '100lvh')) return 0;
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100lvh;visibility:hidden;pointer-events:none';
  document.body.appendChild(probe);
  const h = probe.offsetHeight;
  probe.remove();
  return h;
}
