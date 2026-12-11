import * as THREE from 'three';

const vert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const frag = /* glsl */ `
uniform sampler2D tHero;
uniform sampler2D tTunnel;
uniform float uP;
uniform float uTime;
uniform float uAspect;
varying vec2 vUv;

float hash(float n) { return fract(sin(n) * 43758.5453); }
float noise1(float x) { float i = floor(x); float f = fract(x); return mix(hash(i), hash(i + 1.0), smoothstep(0.0, 1.0, f)); }

void main() {
  vec2 asp = vec2(uAspect, 1.0);
  vec2 c = (vUv - 0.5) * asp;
  float ang = -0.24;
  vec2 nrm = vec2(cos(ang), sin(ang));
  vec2 tng = vec2(-nrm.y, nrm.x);
  float t = dot(c, tng);
  float d = dot(c, nrm);
  float p = uP;

  // A jagged crack that tears wider as you scroll.
  float jag = (noise1(t * 13.0) - 0.5) * 0.10 + (noise1(t * 39.0 + 3.0) - 0.5) * 0.04 + (noise1(t * 117.0 + 7.0) - 0.5) * 0.014;
  float w = pow(p, 1.6) * (0.55 * uAspect + 1.0);
  float taper = mix((1.0 - smoothstep(0.0, 0.95, abs(t))), 1.0, smoothstep(0.08, 0.45, p));
  float wd = w * taper;
  float sd = abs(d + jag * (0.5 + p)) - wd;
  float inside = 1.0 - smoothstep(-0.0025, 0.0025, sd);

  // The hero is pulled apart and drawn toward the camera.
  vec2 hc = (c - nrm * sign(d) * wd * 0.55) / (1.0 + p * 0.45);
  vec3 hero = texture2D(tHero, hc / asp + 0.5).rgb * (1.0 - p * 0.55);

  // The tunnel rushes up from deep inside the tear.
  vec2 tc = c / (1.5 - p * 0.5);
  vec3 tun = texture2D(tTunnel, tc / asp + 0.5).rgb;

  float edgeD = max(sd, 0.0);
  float live = step(0.0005, p) * (1.0 - smoothstep(0.75, 1.0, p));
  float edge = exp(-edgeD * 70.0) * (1.0 - inside) * live;
  float core = exp(-edgeD * 400.0) * (1.0 - inside) * live;
  float spark = step(0.985, hash(floor(t * 220.0) + floor(uTime * 12.0))) * exp(-edgeD * 25.0) * live * (1.0 - inside);
  vec3 glow = vec3(0.76, 0.6, 0.36) * edge * 1.1 + vec3(1.0, 0.96, 0.88) * core * 1.6 + vec3(0.95, 0.87, 0.7) * spark;

  gl_FragColor = vec4(mix(hero, tun, inside) + glow, 1.0);
  #include <colorspace_fragment>
}
`;

/** Composites the hero and the tunnel through a tearing rift. */
export class RiftPass {
  readonly heroRT: THREE.WebGLRenderTarget;
  readonly tunnelRT: THREE.WebGLRenderTarget;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: THREE.ShaderMaterial;

  constructor() {
    const opts = { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false };
    this.heroRT = new THREE.WebGLRenderTarget(1, 1, opts);
    this.tunnelRT = new THREE.WebGLRenderTarget(1, 1, opts);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tHero: { value: this.heroRT.texture },
        tTunnel: { value: this.tunnelRT.texture },
        uP: { value: 0 },
        uTime: { value: 0 },
        uAspect: { value: 1 },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  setSize(w: number, h: number) {
    this.heroRT.setSize(w, h);
    this.tunnelRT.setSize(w, h);
    this.mat.uniforms.uAspect.value = w / h;
  }

  render(renderer: THREE.WebGLRenderer, p: number, time: number) {
    this.mat.uniforms.uP.value = p;
    this.mat.uniforms.uTime.value = time;
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }
}
