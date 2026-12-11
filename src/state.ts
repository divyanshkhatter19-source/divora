/** Shared, mutable frame state. DOM code writes it; the 3D world reads it. */
export const state = {
  reduced: document.documentElement.classList.contains('reduced'),
  /** Current scroll position in px (smoothed by Lenis when active). */
  scrollY: 0,
  /** Scroll velocity in px per frame, signed. */
  velocity: 0,
  vw: window.innerWidth,
  vh: window.innerHeight,
  /** 0 → 1 while the rift opens between the hero and the tunnel. */
  rift: 0,
  /** Hero parallax scroll before the rift starts, in px. */
  heroScroll: 0,
  /** Position along the tunnel in panel units (0 = first panel, n-1 = the last "next" panel). */
  tunnel: 0,
  /** Same, eased so the camera rests at each panel. */
  tunnelEased: 0,
  /** Number of tunnel panels, including the final "your website could be next" panel. */
  panelCount: 1,
  /** 0 → 1 as the visitor scrolls past the end of the work section. */
  afterWork: 0,
  workMode: 'tunnel' as 'tunnel' | 'list',
  pointer: { x: -9999, y: -9999, active: false, type: 'mouse' as string, moved: 0 },
};

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Dwell easing: the camera slows to a stop at every whole number. */
export const dwell = (u: number) => u - Math.sin(u * Math.PI * 2) / (Math.PI * 2);
