export type Tier = 'high' | 'mid' | 'low';

export interface Quality {
  tier: Tier;
  dpr: number;
  particles: number;
  streaks: number;
  antialias: boolean;
  textureWidth: 1024 | 1920;
  mobile: boolean;
}

/** Returns null when WebGL is not available. */
export function detectQuality(): Quality | null {
  let gpu = '';
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    return null;
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const mem = nav.deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency ?? 4;
  const weakGpu = /Mali-?(T|G[357]\d\b|G5[12])|Adreno \(TM\) ?[2-5]\d\d|Adreno [2-5]\d\d|PowerVR|SGX|SwiftShader|llvmpipe/i.test(gpu);
  const appleGpu = /Apple/i.test(gpu);

  let tier: Tier = 'mid';
  if (mobile) {
    if (weakGpu || mem <= 3 || cores <= 4) tier = 'low';
    else if (appleGpu && mem >= 6) tier = 'high';
  } else {
    if (/SwiftShader|llvmpipe/i.test(gpu)) tier = 'low';
    else if (appleGpu || /RTX|GTX|Radeon (RX|Pro)|Arc/i.test(gpu) || mem >= 8) tier = 'high';
  }

  const dprRaw = window.devicePixelRatio || 1;
  const table = {
    high: { dpr: Math.min(dprRaw, 2), particles: mobile ? 12000 : 22000, streaks: mobile ? 900 : 1400, antialias: !mobile, textureWidth: 1920 as const },
    mid: { dpr: Math.min(dprRaw, 1.5), particles: mobile ? 9000 : 16000, streaks: 800, antialias: false, textureWidth: mobile ? (1024 as const) : (1920 as const) },
    low: { dpr: Math.min(dprRaw, 1), particles: 5000, streaks: 420, antialias: false, textureWidth: 1024 as const },
  }[tier];

  return { tier, mobile, ...table };
}

/** Prefer AVIF when the browser decodes it. */
let avif: Promise<boolean> | null = null;
export function supportsAvif(): Promise<boolean> {
  avif ??= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.width > 0);
    img.onerror = () => resolve(false);
    img.src =
      'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIAAYAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8D///8WfhwB8+ErK42A=';
  });
  return avif;
}

export async function workImageUrl(name: string, width: 1024 | 1920): Promise<string> {
  return `/work/${name}-${width}.${(await supportsAvif()) ? 'avif' : 'jpg'}`;
}
