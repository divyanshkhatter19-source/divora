import Lenis from 'lenis';
import { state, clamp, dwell } from '../state';
import { onFrame } from '../loop';

let lenis: Lenis | null = null;
const els = {
  hero: document.querySelector<HTMLElement>('.hero')!,
  rift: document.querySelector<HTMLElement>('.rift-space')!,
  work: document.querySelector<HTMLElement>('.work')!,
  topbar: document.querySelector<HTMLElement>('.topbar'),
};
let solid = false;
const geo = { workTop: 0, workHeight: 0, heroH: 0 };

export function measure() {
  state.vw = window.innerWidth;
  state.vh = window.innerHeight;
  geo.heroH = els.hero.offsetHeight;
  geo.workTop = els.work.offsetTop;
  geo.workHeight = els.work.offsetHeight;
}

function update() {
  const y = lenis ? lenis.scroll : window.scrollY;
  state.velocity = lenis ? lenis.velocity : y - state.scrollY;
  state.scrollY = y;
  const vh = state.vh;

  // Rift: begins once the hero copy has mostly scrolled away, finishes as the tunnel pins.
  const riftStart = geo.heroH * 0.22;
  state.heroScroll = Math.min(y, riftStart);
  state.rift = clamp((y - riftStart) / Math.max(1, geo.workTop - riftStart));

  const span = Math.max(1, geo.workHeight - vh);
  const t = clamp((y - geo.workTop) / span);
  state.tunnel = t * (state.panelCount - 1);
  state.tunnelEased = dwell(state.tunnel);
  state.afterWork = clamp((y - (geo.workTop + geo.workHeight - vh)) / (vh * 0.7));
  const s = state.afterWork > 0.3;
  if (s !== solid) {
    solid = s;
    els.topbar?.classList.toggle('is-solid', s);
  }
}

export function initScroll() {
  if (!state.reduced) {
    lenis = new Lenis({ lerp: 0.11, smoothWheel: true, syncTouch: false, wheelMultiplier: 0.95 });
  }
  measure();
  update();
  onFrame((time) => {
    lenis?.raf(time);
    update();
  });

  let rt = 0;
  const onResize = () => {
    cancelAnimationFrame(rt);
    rt = requestAnimationFrame(() => {
      measure();
      lenis?.resize();
    });
  };
  window.addEventListener('resize', onResize);
  new ResizeObserver(onResize).observe(document.body);
  if (!lenis) window.addEventListener('scroll', update, { passive: true });

  // In-page links: smooth (or instant with reduced motion), then move focus to the target.
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    const id = a.getAttribute('href')!.slice(1);
    const target = id === 'top' ? document.body : document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    scrollToEl(target);
    history.replaceState(null, '', id === 'top' ? location.pathname : `#${id}`);
  });
}

export function scrollToEl(target: HTMLElement, immediate = false) {
  const focus = () => {
    if (target === document.body) return;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  };
  if (lenis && !immediate) {
    const dist = Math.abs(target.getBoundingClientRect().top);
    const duration = Math.min(2.2, 0.8 + dist / 4000);
    // Respect scroll-margin-top, so a section with little top padding lands below the fixed bar.
    const offset = target === document.body ? 0 : -(parseFloat(getComputedStyle(target).scrollMarginTop) || 0);
    lenis.scrollTo(target === document.body ? 0 : target, { duration, offset, onComplete: focus });
  } else {
    target === document.body ? window.scrollTo(0, 0) : target.scrollIntoView();
    focus();
  }
}

/** Scroll to a page position (smooth unless reduced motion). */
export function scrollToY(y: number) {
  if (lenis) {
    const dist = Math.abs(y - lenis.scroll);
    lenis.scrollTo(y, { duration: Math.min(1.6, 0.6 + dist / 3000) });
  } else {
    window.scrollTo({ top: y, behavior: 'auto' });
  }
}

export function stopScroll(stop: boolean) {
  if (!lenis) return;
  stop ? lenis.stop() : lenis.start();
}
