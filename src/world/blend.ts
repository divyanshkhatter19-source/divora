import * as THREE from 'three';

/** True additive blending for shaders that output premultiplied colour (alpha ignored). */
export const ADDITIVE = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
} as const;
