import * as THREE from 'three';
import { state, clamp } from '../../state';
import { workImageUrl, type Quality } from '../quality';
import type { Project } from '../../data/projects';
import { ADDITIVE } from '../blend';

export const SPACING = 16; // distance between panels
const ARRIVE = 6; // camera distance from a panel when it has "arrived"
const LEN = 120; // length of the streak field around the camera
const RADIUS = 7.5;

/* ── Shaders ─────────────────────────────────────────────── */
const panelVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const panelFrag = /* glsl */ `
uniform sampler2D map;
uniform float uHasMap;
uniform float uEmpty;
uniform vec2 uSize;
uniform vec2 uInner;
uniform float uOpacity;
uniform float uTime;
uniform float uHover;
uniform float uVel;
uniform vec3 uGlow;
uniform vec3 uGold;
uniform vec3 uEmber;
varying vec2 vUv;

float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }

void main() {
  vec2 p = (vUv - 0.5) * uSize;
  float r = uInner.y * 0.035;
  float sd = sdRound(p, uInner * 0.5, r);
  float inside = 1.0 - smoothstep(-0.003, 0.003, sd);
  vec2 iuv = p / uInner + 0.5;

  vec3 img;
  if (uEmpty > 0.5) {
    // The empty, glowing "next" panel: dark glass with an eclipse ring.
    vec2 e = p / uInner.y;
    float d = length(e - vec2(0.0, 0.02));
    float ring = exp(-abs(d - 0.24) * 38.0);
    float halo = exp(-d * 4.5);
    float ang = atan(e.y, e.x);
    float flick = 0.75 + 0.25 * sin(ang * 3.0 + uTime * 1.4);
    vec3 base = mix(vec3(0.018, 0.02, 0.03), vec3(0.055, 0.048, 0.036), (1.0 - smoothstep(-0.6, 0.6, e.y)));
    img = base + mix(uGold, uEmber, smoothstep(-0.25, 0.25, e.x + 0.1 * sin(uTime))) * ring * flick * 1.2 + uEmber * halo * 0.12;
    // A faint wireframe of a site waiting to be built.
    vec2 g = abs(fract(iuv * vec2(12.0, 8.0)) - 0.5);
    img += vec3(1.0, 0.8, 0.6) * smoothstep(0.485, 0.5, max(g.x, g.y)) * 0.035;
  } else if (uHasMap > 0.5) {
    // Slight RGB split with scroll speed.
    float s = uVel * 0.0022;
    img = vec3(texture2D(map, iuv + vec2(s, 0.0)).r, texture2D(map, iuv).g, texture2D(map, iuv - vec2(s, 0.0)).b);
    // Glass sheen that moves with hover.
    float sheen = smoothstep(0.0, 0.6, 1.0 - abs(iuv.x + iuv.y - 0.6 - uHover * 0.4 - fract(uTime * 0.05) * 0.2)) * 0.06;
    img += sheen;
  } else {
    img = vec3(0.035, 0.04, 0.052) + 0.03 * sin(uTime * 2.0 + iuv.x * 6.0);
  }

  float out_ = max(sd, 0.0);
  vec2 edgeUv = min(vUv, 1.0 - vUv);
  float edgeFade = smoothstep(0.0, 0.12, min(edgeUv.x * uSize.x, edgeUv.y * uSize.y) / uInner.y);
  float glow = exp(-out_ * (16.0 / uInner.y)) * (1.0 - inside) * edgeFade;
  float rim = exp(-abs(sd) * (420.0 / uInner.y));
  vec3 col = img * inside + uGlow * glow * (0.55 + uHover * 0.4) + mix(uGlow, vec3(1.0), 0.6) * rim * 0.5;
  float a = (inside + glow * 0.75) * uOpacity;
  gl_FragColor = vec4(col * uOpacity, a);
  #include <colorspace_fragment>
}
`;

const streakVert = /* glsl */ `
uniform float uCamZ;
uniform float uLen;
uniform float uVel;
uniform float uDrift;
attribute vec4 aP;
varying vec2 vUv;
varying float vSeed;
varying float vFade;
void main() {
  float ang = aP.x;
  float rad = aP.y;
  float seed = aP.w;
  float z0 = aP.z + uDrift * (0.6 + seed * 0.8);
  float wz = uCamZ - mod(uCamZ - z0, uLen) + uLen * 0.06;
  float len = 0.5 + seed * 1.1 + uVel * (3.5 + seed * 8.0);
  float width = (0.014 + seed * 0.026) * (1.0 + uVel * 0.4);
  vec3 radial = vec3(cos(ang), sin(ang), 0.0);
  vec3 tang = vec3(-sin(ang), cos(ang), 0.0);
  vec3 pos = radial * rad + tang * position.x * width + vec3(0.0, 0.0, wz + position.y * len);
  float dz = uCamZ - wz;
  vFade = (1.0 - smoothstep(uLen * 0.45, uLen * 0.94, dz)) * smoothstep(-0.5, 3.0, dz);
  vUv = uv;
  vSeed = seed;
  gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
}
`;
const streakFrag = /* glsl */ `
uniform vec3 uGold;
uniform vec3 uEmber;
uniform float uVel;
varying vec2 vUv;
varying float vSeed;
varying float vFade;
void main() {
  float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
  float along = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
  float a = across * across * along * vFade * (0.6 + uVel * 0.7);
  vec3 cool = vec3(0.72, 0.78, 0.9);
  vec3 col = vSeed > 0.86 ? uGold : (vSeed > 0.78 ? uEmber : cool);
  gl_FragColor = vec4(col * a, 0.0);
  #include <colorspace_fragment>
}
`;

const wallVert = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
`;
const wallFrag = /* glsl */ `
uniform float uCamZ;
uniform float uVel;
uniform vec3 uTint;
varying vec3 vW;
void main() {
  float dz = uCamZ - vW.z;
  float ring = smoothstep(0.0, 0.035, abs(fract(vW.z / 4.0) - 0.5) - 0.465);
  float ang = atan(vW.y, vW.x);
  float rib = smoothstep(0.0, 0.03, abs(fract(ang * 24.0 / 6.2831853) - 0.5) - 0.47);
  float fade = (1.0 - smoothstep(10.0, 80.0, dz)) * smoothstep(-2.0, 6.0, dz);
  float a = (ring * 0.55 + rib * 0.12) * fade * (0.07 + uVel * 0.22);
  gl_FragColor = vec4(uTint * a, 0.0);
  #include <colorspace_fragment>
}
`;

const portalFrag = /* glsl */ `
uniform float uTime;
uniform vec3 uGold;
uniform vec3 uEmber;
uniform float uIntensity;
varying vec2 vUv;
void main() {
  vec2 p = vUv - 0.5;
  float d = length(p);
  float ring = exp(-abs(d - 0.16) * 60.0);
  float halo = exp(-d * 7.0);
  float ang = atan(p.y, p.x);
  float rays = pow(0.5 + 0.5 * sin(ang * 13.0 + uTime * 0.3), 6.0) * exp(-d * 5.0) * 0.35;
  float edge = 1.0 - smoothstep(0.3, 0.5, max(abs(p.x), abs(p.y)));
  vec3 col = mix(uGold, uEmber, smoothstep(0.12, 0.3, d)) * (ring * 1.1 + halo * 0.3 + rays * 0.5) * uIntensity * edge;
  col += vec3(1.0, 0.95, 0.88) * exp(-d * 40.0) * 0.6 * uIntensity;
  gl_FragColor = vec4(col, 0.0);
  #include <colorspace_fragment>
}
`;

/* ── Panels ──────────────────────────────────────────────── */
interface Panel {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  project: Project | null;
  base: THREE.Vector3;
  side: number;
  loaded: boolean;
  loading: boolean;
  hover: number;
  tiltX: number;
  tiltY: number;
}

export class Tunnel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
  private panels: Panel[] = [];
  private streakMat: THREE.ShaderMaterial;
  private wallMat: THREE.ShaderMaterial;
  private walls: THREE.Mesh;
  private portal: THREE.Mesh;
  private vel = 0;
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private gold = new THREE.Color('#eadbb8');
  private ember = new THREE.Color('#a8854c');
  private tex = new THREE.TextureLoader();
  private aspect = 1;
  private worldW = 1;
  private wide = true;

  constructor(projects: Project[], private q: Quality) {
    this.scene.background = new THREE.Color('#07080c');

    // Streaks of light: one instanced draw call.
    const n = q.streaks;
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    const p = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      p[i * 4] = Math.random() * Math.PI * 2;
      p[i * 4 + 1] = RADIUS * (0.45 + Math.pow(Math.random(), 0.5) * 0.75);
      p[i * 4 + 2] = Math.random() * LEN;
      p[i * 4 + 3] = Math.random();
    }
    geo.setAttribute('aP', new THREE.InstancedBufferAttribute(p, 4));
    geo.instanceCount = n;
    this.streakMat = new THREE.ShaderMaterial({
      vertexShader: streakVert,
      fragmentShader: streakFrag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide, // the quads face the tunnel wall; we see them from inside
      ...ADDITIVE,
      uniforms: { uCamZ: { value: 0 }, uLen: { value: LEN }, uVel: { value: 0 }, uDrift: { value: 0 }, uGold: { value: this.gold }, uEmber: { value: this.ember } },
    });
    const streaks = new THREE.Mesh(geo, this.streakMat);
    streaks.frustumCulled = false;
    this.scene.add(streaks);

    // Faint tunnel walls: rings and ribs.
    this.wallMat = new THREE.ShaderMaterial({
      vertexShader: wallVert,
      fragmentShader: wallFrag,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      ...ADDITIVE,
      uniforms: { uCamZ: { value: 0 }, uVel: { value: 0 }, uTint: { value: new THREE.Color('#8a99bc').lerp(this.gold, 0.25) } },
    });
    this.walls = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS * 1.25, RADIUS * 1.25, 100, 48, 1, true), this.wallMat);
    this.walls.rotation.x = Math.PI / 2;
    this.walls.frustumCulled = false;
    this.scene.add(this.walls);

    // The light at the end of the tunnel.
    this.portal = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.ShaderMaterial({
        vertexShader: panelVert,
        fragmentShader: portalFrag,
        transparent: true,
        depthWrite: false,
        ...ADDITIVE,
        uniforms: { uTime: { value: 0 }, uGold: { value: this.gold }, uEmber: { value: this.ember }, uIntensity: { value: 0.6 } },
      }),
    );
    this.portal.frustumCulled = false;
    this.scene.add(this.portal);

    // Panels: the projects, then the empty "next" one.
    const list: (Project | null)[] = [...projects, null];
    list.forEach((proj, i) => {
      const mat = new THREE.ShaderMaterial({
        vertexShader: panelVert,
        fragmentShader: panelFrag,
        transparent: true,
        depthWrite: false,
        uniforms: {
          map: { value: null },
          uHasMap: { value: 0 },
          uEmpty: { value: proj ? 0 : 1 },
          uSize: { value: new THREE.Vector2(1, 1) },
          uInner: { value: new THREE.Vector2(1, 1) },
          uOpacity: { value: 0 },
          uTime: { value: 0 },
          uHover: { value: 0 },
          uVel: { value: 0 },
          uGlow: { value: new THREE.Color(proj ? proj.glow : '#c9a86c').lerp(this.gold, 0.15) },
          uGold: { value: this.gold },
          uEmber: { value: this.ember },
        },
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      mesh.renderOrder = 5;
      this.scene.add(mesh);
      this.panels.push({ mesh, mat, project: proj, base: new THREE.Vector3(0, 0, -i * SPACING), side: 1, loaded: !proj, loading: false, hover: 0, tiltX: 0, tiltY: 0 });
    });
  }

  get count() {
    return this.panels.length;
  }

  /** Panel width on narrow screens: 90% of the width, but never taller than 30% of the screen,
   *  so short phones keep room below it for the project's full description. */
  private narrowW(visW: number, visH: number) {
    return Math.min(visW * 0.9, visH * 0.3 * 1.6);
  }

  resize(w: number, h: number) {
    this.aspect = w / h;
    this.camera.aspect = this.aspect;
    const visH = 2 * ARRIVE * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const visW = visH * this.aspect;
    this.worldW = visW;
    const wide = (this.wide = this.aspect >= 0.95 && w >= 900);
    if (wide) {
      this.camera.clearViewOffset();
    } else {
      // Narrow screens: move the vanishing point up behind the panel, leaving the lower half for the text.
      const phPx = (this.narrowW(visW, visH) / 1.6 / visH) * h;
      const centre = Math.max(0.17 * h, 140) + phPx / 2;
      this.camera.setViewOffset(w, h, 0, h / 2 - centre, w, h);
    }
    this.camera.updateProjectionMatrix();
    this.panels.forEach((pn, i) => {
      let pw: number;
      if (wide) {
        pw = Math.min(visW * 0.52, visH * 1.05);
        pn.base.set(visW * 0.5 - pw / 2 - visW * 0.06, visH * 0.02, -i * SPACING);
        pn.side = 1;
      } else {
        pw = this.narrowW(visW, visH);
        pn.base.set(0, 0, -i * SPACING);
        pn.side = i % 2 ? -1 : 1;
      }
      const ph = pw / 1.6;
      const margin = Math.min(pw, ph) * 0.18;
      pn.mesh.scale.set(pw + margin * 2, ph + margin * 2, 1);
      pn.mat.uniforms.uSize.value.set(pw + margin * 2, ph + margin * 2);
      pn.mat.uniforms.uInner.value.set(pw, ph);
    });
    this.portal.position.set(0, 0, -(this.panels.length - 1) * SPACING - 70);
  }

  private async load(pn: Panel) {
    if (pn.loaded || pn.loading || !pn.project) return;
    pn.loading = true;
    const url = await workImageUrl(pn.project.image, this.q.textureWidth);
    this.tex.load(
      url,
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        t.generateMipmaps = true;
        pn.mat.uniforms.map.value = t;
        pn.mat.uniforms.uHasMap.value = 1;
        pn.loaded = true;
      },
      undefined,
      () => (pn.loading = false),
    );
  }

  /** Camera z for a position along the tunnel. */
  private camZ() {
    const r = state.rift;
    const approach = (1 - (1 - Math.pow(1 - r, 3))) * 26; // flies in from behind as the rift opens
    return ARRIVE - state.tunnelEased * SPACING + approach;
  }

  update(time: number, dt: number, listMode: boolean) {
    const v = clamp(Math.abs(state.velocity) / 38, 0, 1.6);
    this.vel += (v - this.vel) * Math.min(1, dt * 6);
    const riftBoost = state.rift < 1 ? Math.sin(state.rift * Math.PI) * 1.2 : 0;
    const vel = Math.min(1.8, this.vel + riftBoost);

    const cz = this.camZ();
    const cam = this.camera;
    const px = state.pointer.active ? (state.pointer.x / state.vw) * 2 - 1 : 0;
    const py = state.pointer.active ? -((state.pointer.y / state.vh) * 2 - 1) : 0;
    cam.position.x += (px * 0.25 - cam.position.x) * Math.min(1, dt * 3);
    cam.position.y += (py * 0.15 - cam.position.y) * Math.min(1, dt * 3);
    cam.position.z = cz;
    cam.rotation.z = Math.sin(time * 0.2) * 0.01 + Math.sign(state.velocity) * this.vel * 0.012;

    this.streakMat.uniforms.uCamZ.value = cz;
    this.streakMat.uniforms.uVel.value = vel;
    this.streakMat.uniforms.uDrift.value = time * 2.2;
    this.wallMat.uniforms.uCamZ.value = cz;
    this.wallMat.uniforms.uVel.value = vel;
    this.walls.position.z = cz - 45;
    (this.portal.material as THREE.ShaderMaterial).uniforms.uTime.value = time;

    // Hover tilt: ray-cast the active panel.
    const u = state.tunnelEased;
    const activeIdx = Math.round(state.tunnel);
    let hit: THREE.Intersection | null = null;
    const mousePointer = state.pointer.active && state.pointer.type === 'mouse';
    if (mousePointer && !listMode) {
      this.ndc.set(px, py);
      this.ray.setFromCamera(this.ndc, cam);
      const active = this.panels[activeIdx];
      if (active) hit = this.ray.intersectObject(active.mesh, false)[0] ?? null;
    }

    this.panels.forEach((pn, i) => {
      const rel = u - i; // < 0 approaching, 0 arrived, > 0 passed
      if (rel > -2.6) this.load(pn);
      const m = pn.mesh;
      const pass = THREE.MathUtils.smoothstep(rel, 0.1, 0.75);
      const ahead = clamp(-rel, 0, 1);
      const far = this.wide ? [1.6, 2.6] : [0.45, 0.85];
      let opacity = (1 - THREE.MathUtils.smoothstep(-rel, far[0], far[1])) * (1 - pass);
      if (listMode) opacity = 0;
      m.visible = opacity > 0.002;
      if (!m.visible) return;

      // Hover tilt toward the cursor.
      let tx = 0;
      let ty = 0;
      const isHit = hit && hit.object === m && hit.uv;
      if (isHit) {
        tx = -(hit!.uv!.y - 0.5) * 0.35;
        ty = (hit!.uv!.x - 0.5) * 0.45;
      }
      pn.tiltX += (tx - pn.tiltX) * Math.min(1, dt * 6);
      pn.tiltY += (ty - pn.tiltY) * Math.min(1, dt * 6);
      pn.hover += ((isHit ? 1 : 0) - pn.hover) * Math.min(1, dt * 5);

      m.position.set(
        pn.base.x + pn.side * pass * this.worldW * 0.9,
        pn.base.y + Math.sin(time * 0.7 + i) * 0.04,
        pn.base.z,
      );
      m.rotation.set(pn.tiltX, -pn.side * (ahead * 0.32 + pass * 1.1) + pn.tiltY, 0);
      pn.mat.uniforms.uOpacity.value = opacity;
      pn.mat.uniforms.uTime.value = time;
      pn.mat.uniforms.uHover.value = pn.hover;
      pn.mat.uniforms.uVel.value = vel;
    });
  }
}
