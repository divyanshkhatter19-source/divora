import * as THREE from 'three';
import { ADDITIVE } from '../blend';

const starVert = /* glsl */ `
uniform float uTime;
uniform float uPR;
attribute float aSeed;
varying float vTw;
varying float vSeed;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  vTw = 0.55 + 0.45 * sin(uTime * (0.6 + aSeed * 1.8) + aSeed * 40.0);
  vSeed = aSeed;
  gl_PointSize = (0.8 + aSeed * aSeed * 2.4) * uPR;
}
`;
const starFrag = /* glsl */ `
varying float vTw;
varying float vSeed;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.0, 0.5, d)) * vTw * (0.35 + vSeed * 0.65);
  vec3 col = mix(vec3(0.78, 0.83, 0.94), vec3(0.95, 0.88, 0.72), step(0.8, vSeed));
  gl_FragColor = vec4(col * a, a);
  #include <colorspace_fragment>
}
`;

/** A deep, quiet backdrop: a few thousand stars and a faint corona-tinted nebula. */
export class Backdrop {
  readonly group = new THREE.Group();
  private starMat: THREE.ShaderMaterial;

  constructor(stars: number) {
    const pos = new Float32Array(stars * 3);
    const seed = new Float32Array(stars);
    for (let i = 0; i < stars; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 70;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 44;
      pos[i * 3 + 2] = -8 - Math.random() * 30;
      seed[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.starMat = new THREE.ShaderMaterial({
      vertexShader: starVert,
      fragmentShader: starFrag,
      transparent: true,
      depthWrite: false,
      ...ADDITIVE,
      uniforms: { uTime: { value: 0 }, uPR: { value: 1 } },
    });
    const points = new THREE.Points(g, this.starMat);
    points.frustumCulled = false;

    const neb = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 56),
      new THREE.MeshBasicMaterial({ map: nebulaTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    );
    neb.position.z = -40;
    this.group.add(neb, points);
  }

  update(time: number, pr: number) {
    this.starMat.uniforms.uTime.value = time;
    this.starMat.uniforms.uPR.value = pr;
  }
}

function nebulaTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  const blob = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);
  };
  blob(380, 70, 230, 'rgba(38, 48, 76, 0.42)');
  blob(110, 250, 200, 'rgba(164, 128, 72, 0.13)');
  blob(300, 180, 160, 'rgba(230, 210, 168, 0.06)');
  blob(60, 40, 160, 'rgba(34, 50, 92, 0.24)');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
