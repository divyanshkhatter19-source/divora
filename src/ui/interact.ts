/**
 * Small reactions that make the page feel alive under the hand:
 * - main buttons lean toward the cursor (magnetic),
 * - outline buttons and chips carry a soft light that follows the cursor,
 * - a champagne tag beside the cursor names what the 3D things do,
 * - the closing line in the footer catches the light,
 * - the top bar marks the section in view.
 * The mouse-only parts stay off on touch screens and with reduced motion.
 */
import { state } from '../state';

const root = document.documentElement;
const mouseOnly = matchMedia('(hover: hover) and (pointer: fine)');
const isMouse = (e: PointerEvent) => e.pointerType === 'mouse' && mouseOnly.matches;

/** Buttons that lean toward the cursor while it is over them. */
function magnetic() {
  const pull = (el: HTMLElement, e: PointerEvent) => {
    if (!isMouse(e)) return;
    // getBoundingClientRect includes the lean as drawn right now (mid-transition too): take it back
    // out to find the resting centre. The browser writes "4px" for "4px 0px", so read each part alone.
    const r = el.getBoundingClientRect();
    const t = getComputedStyle(el).translate.split(' ');
    const lx = parseFloat(t[0]) || 0;
    const ly = parseFloat(t[1]) || 0;
    const cx = r.left - lx + r.width / 2;
    const cy = r.top - ly + r.height / 2;
    const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / (r.width / 2)));
    const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / (r.height / 2)));
    el.style.translate = `${(dx * 6).toFixed(2)}px ${(dy * 4).toFixed(2)}px`;
  };
  document.querySelectorAll<HTMLElement>('.topbar__order, .project__visit, .done__open').forEach((el) => {
    el.addEventListener('pointermove', (e) => pull(el, e), { passive: true });
    el.addEventListener('pointerleave', () => (el.style.translate = ''), { passive: true });
  });
}

/** Light that follows the cursor inside outline buttons and chips, and across the footer line. */
function spotlight() {
  document.addEventListener(
    'pointermove',
    (e) => {
      if (!isMouse(e)) return;
      const hit = (e.target as Element | null)?.closest?.<HTMLElement>('.work__toggle, .done__copy, .done__edit, .chip');
      if (!hit) return;
      const el = hit.classList.contains('chip') ? hit.querySelector<HTMLElement>('span') : hit;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--sx', `${(e.clientX - r.left).toFixed(1)}px`);
      el.style.setProperty('--sy', `${(e.clientY - r.top).toFixed(1)}px`);
    },
    { passive: true },
  );

  const sign = document.querySelector<HTMLElement>('.footer__sign');
  if (!sign || state.reduced) return;
  let x = 0;
  let y = 0;
  let tx = 0;
  let ty = 0;
  let a = 0;
  let ta = 0;
  let raf = 0;
  const step = () => {
    raf = 0;
    x += (tx - x) * 0.18;
    y += (ty - y) * 0.18;
    a += (ta - a) * 0.12;
    sign.style.setProperty('--sx', `${x.toFixed(1)}px`);
    sign.style.setProperty('--sy', `${y.toFixed(1)}px`);
    sign.style.setProperty('--sa', a.toFixed(3));
    if (Math.abs(tx - x) + Math.abs(ty - y) > 0.3 || Math.abs(ta - a) > 0.004) raf = requestAnimationFrame(step);
  };
  const kick = () => raf || (raf = requestAnimationFrame(step));
  sign.addEventListener(
    'pointermove',
    (e) => {
      if (!isMouse(e)) return;
      const r = sign.getBoundingClientRect();
      tx = e.clientX - r.left;
      ty = e.clientY - r.top;
      if (ta === 0) {
        // Arrive at the cursor, not from the last place it left.
        x = tx;
        y = ty;
      }
      ta = 1;
      kick();
    },
    { passive: true },
  );
  sign.addEventListener('pointerleave', () => ((ta = 0), kick()), { passive: true });
}

/** A champagne tag beside the cursor over the 3D things you can play with. */
function cursorTag() {
  if (state.reduced) return;
  const tag = document.createElement('div');
  tag.className = 'cursor-tag';
  tag.setAttribute('aria-hidden', 'true');
  document.body.append(tag);

  let px = -999;
  let py = -999;
  let x = px;
  let y = py;
  let shown = false;
  let held = false;
  let raf = 0;

  const target = (el: Element | null) => {
    const t = el?.closest?.<HTMLElement>('[data-cursor]');
    if (!t) return null;
    // The hero's hit areas only do something once the 3D world is running.
    if (t.classList.contains('hit') && !root.classList.contains('webgl-ready')) return null;
    return t;
  };
  const show = (label: string | null) => {
    const on = !!label && !held;
    if (label && tag.textContent !== label) tag.textContent = label;
    if (on === shown) return;
    if (on && !shown) {
      // Appear at the cursor rather than gliding in from the last spot.
      x = px;
      y = py;
      place();
    }
    shown = on;
    tag.classList.toggle('is-on', on);
  };
  const place = () => (tag.style.translate = `${(x + 18).toFixed(1)}px ${(y + 20).toFixed(1)}px`);
  const step = () => {
    raf = 0;
    x += (px - x) * 0.3;
    y += (py - y) * 0.3;
    place();
    if (Math.abs(px - x) + Math.abs(py - y) > 0.2) raf = requestAnimationFrame(step);
  };

  document.addEventListener(
    'pointermove',
    (e) => {
      if (!isMouse(e)) return show(null);
      px = e.clientX;
      py = e.clientY;
      const t = target(e.target as Element);
      show(t ? t.dataset.cursor! : null);
      if (shown && !raf) raf = requestAnimationFrame(step);
    },
    { passive: true },
  );
  document.addEventListener('pointerdown', () => ((held = true), show(null)), { passive: true });
  window.addEventListener(
    'pointerup',
    (e) => {
      held = false;
      const t = isMouse(e) ? target(document.elementFromPoint(e.clientX, e.clientY)) : null;
      show(t ? t.dataset.cursor! : null);
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => show(null));
  window.addEventListener('blur', () => show(null));
  // Scrolling moves the page under a still cursor: check what is under it now.
  let check = 0;
  window.addEventListener(
    'scroll',
    () => {
      if (!shown || check) return;
      check = requestAnimationFrame(() => {
        check = 0;
        const t = target(document.elementFromPoint(px, py));
        show(t ? t.dataset.cursor! : null);
      });
    },
    { passive: true },
  );
}

/** The top bar marks the section in view. */
function scrollspy() {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.topbar__nav a[href^="#"]')];
  const pairs = links
    .map((a) => [document.getElementById(a.hash.slice(1)), a] as const)
    .filter((p): p is readonly [HTMLElement, HTMLAnchorElement] => !!p[0]);
  if (!pairs.length) return;
  const inView = new Set<Element>();
  const update = () => {
    // The last section crossing the line wins (sections follow each other in the page).
    let current: HTMLAnchorElement | null = null;
    for (const [s, a] of pairs) if (inView.has(s)) current = a;
    for (const [, a] of pairs) {
      if (a === current) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  };
  // A thin line 40% down the screen: the section crossing it is the one being read.
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) e.isIntersecting ? inView.add(e.target) : inView.delete(e.target);
      update();
    },
    { rootMargin: '-40% 0px -59% 0px' },
  );
  pairs.forEach(([s]) => io.observe(s));
}

export function initInteract() {
  // iOS Safari only shows :active (the press state) when a touch listener exists.
  document.addEventListener('touchstart', () => {}, { passive: true });
  scrollspy();
  if (state.reduced) {
    spotlight();
    return;
  }
  magnetic();
  spotlight();
  cursorTag();
}
