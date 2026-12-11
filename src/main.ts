import './styles/main.css';
import { state } from './state';
import { initScroll } from './ui/scroll';
import { initWork } from './ui/work';
import { initVenom } from './ui/venom';
import { initServices } from './ui/services';
import { initProcess } from './ui/process';
import { initOrder } from './ui/order';
import { initCopyEmail } from './ui/copy';
import { initInteract } from './ui/interact';
import { detectQuality } from './world/quality';

const root = document.documentElement;

// ── 0 · Opening reveal: CSS runs it from first paint; JS only lets people skip it.
function initIntro() {
  if (!root.classList.contains('intro')) return;
  const stage = document.querySelector<HTMLElement>('.stage')!;
  const end = () => {
    root.classList.remove('intro');
    try {
      sessionStorage.setItem('dv-intro', '1');
    } catch {}
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((t) => window.removeEventListener(t, end));
  };
  stage.addEventListener('animationend', end, { once: true });
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((t) => window.addEventListener(t, end, { passive: true }));
  setTimeout(end, 2200); // safety net
}

// ── Pointer, shared with the 3D world (mouse, pen and touch).
function initPointer() {
  const set = (x: number, y: number, type: string) => {
    state.pointer.x = x;
    state.pointer.y = y;
    state.pointer.type = type;
    state.pointer.active = true;
    state.pointer.moved = performance.now();
  };
  window.addEventListener('pointermove', (e) => set(e.clientX, e.clientY, e.pointerType), { passive: true });
  window.addEventListener('pointerdown', (e) => set(e.clientX, e.clientY, e.pointerType), { passive: true });
  window.addEventListener('touchmove', (e) => e.touches[0] && set(e.touches[0].clientX, e.touches[0].clientY, 'touch'), { passive: true });
  document.addEventListener('pointerleave', () => (state.pointer.active = false));
  window.addEventListener('touchend', () => setTimeout(() => (state.pointer.active = false), 400), { passive: true });
}

initIntro();
initPointer();
initScroll();
initVenom();
initServices();
initProcess();
initOrder();
initCopyEmail();
initInteract();

const quality = detectQuality();
initWork(!!quality);

// The founder's particle portrait: loaded only as the visitor nears it.
const figure = document.querySelector<HTMLElement>('.portrait');
if (figure && quality && !state.reduced) {
  const io = new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      import('./world/Portrait').then(({ Portrait }) => new Portrait(figure, quality).load()).catch(() => {});
    },
    { rootMargin: '150% 0px' },
  );
  io.observe(figure);
}

if (!quality) {
  root.classList.add('no-webgl');
} else {
  // Load the 3D world after the page has painted, so text and buttons come first.
  const start = () =>
    import('./world/World').then(({ World }) => {
      const canvas = document.getElementById('world') as HTMLCanvasElement;
      new World(canvas, quality);
    });
  if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 600 });
  else setTimeout(start, 120);
}

// Privacy-friendly page analytics (Vercel Web Analytics, no cookies).
if (import.meta.env.PROD) import('@vercel/analytics').then(({ inject }) => inject());
