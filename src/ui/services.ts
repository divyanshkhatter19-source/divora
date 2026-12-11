import { state, clamp, dwell } from '../state';
import { onFrame } from '../loop';
import { scrollToY } from './scroll';

/**
 * Services as an exploded stack of website layers. Scrolling through the pinned
 * stage peels the top layer away to reveal the next; the list and the stack
 * itself can also be clicked. The mouse tilts the whole stack.
 */
export function initServices() {
  const section = document.querySelector<HTMLElement>('.services');
  if (!section) return;
  const stage = section.querySelector<HTMLElement>('.services__stage')!;
  const stack = section.querySelector<HTMLElement>('.layers')!;
  const rig = section.querySelector<HTMLElement>('.layers__rig')!;
  const layers = Array.from(section.querySelectorAll<HTMLElement>('.layer'));
  const items = Array.from(section.querySelectorAll<HTMLElement>('.service'));
  const buttons = items.map((li) => li.querySelector<HTMLButtonElement>('.service__btn')!);
  const n = layers.length;
  const scrolly = !state.reduced;

  let a = 0; // current position in the stack, in layers (continuous)
  let target = 0;
  let active = -1;
  let visible = false;
  let gap = 60;
  let lift = 120;
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };

  const measure = () => {
    const h = rig.offsetHeight || 180;
    gap = h * 0.3;
    lift = h * 0.9;
  };

  const setActive = (i: number) => {
    if (i === active) return;
    active = i;
    items.forEach((li, k) => li.classList.toggle('is-active', k === i));
    buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    layers.forEach((l, k) => l.classList.toggle('is-active', k === i));
  };

  const place = () => {
    layers.forEach((l, i) => {
      const d = i - a;
      let z: number, y: number, o: number;
      if (d >= 0) {
        // Waiting in the stack, each one a step lower and dimmer.
        z = -d * gap;
        y = d * gap * 0.12;
        o = 1 - Math.min(d, 3) * 0.24;
      } else {
        // Peeled away: lifts toward the viewer and slides off the top.
        const t = Math.min(1, -d);
        z = t * lift;
        y = -t * lift * 0.9;
        o = 1 - t;
      }
      l.style.transform = `translate3d(0, ${y.toFixed(1)}px, ${z.toFixed(1)}px)`;
      l.style.opacity = o.toFixed(3);
      l.style.visibility = o < 0.01 ? 'hidden' : '';
    });
    setActive(Math.min(n - 1, Math.max(0, Math.round(a))));
  };

  const go = (i: number) => {
    if (scrolly) {
      const top = stage.getBoundingClientRect().top + state.scrollY;
      const span = stage.offsetHeight - state.vh;
      scrollToY(top + (span * i) / (n - 1) + 1);
    } else {
      target = a = i;
      place();
    }
  };

  buttons.forEach((b, i) => b.addEventListener('click', () => go(i)));
  stack.addEventListener('click', () => go((active + 1) % n));

  // Mouse tilt (not on touch screens: there, a drag means scroll).
  if (!state.reduced && matchMedia('(hover: hover)').matches) {
    stack.addEventListener('pointermove', (e) => {
      const r = stack.getBoundingClientRect();
      tilt.tx = ((e.clientX - r.left) / r.width - 0.5) * 14;
      tilt.ty = -((e.clientY - r.top) / r.height - 0.5) * 10;
    });
    stack.addEventListener('pointerleave', () => (tilt.tx = tilt.ty = 0));
  }

  // The pinned stage is a full screen tall, but its content is shorter. Pull the next section up
  // over that empty strip, so "How it works" follows right after the list once the stage ends.
  const grid = section.querySelector<HTMLElement>('.services__grid')!;
  const list = section.querySelector<HTMLElement>('.services__list')!;
  const bodies = items.map((li) => li.querySelector<HTMLElement>('.service__body')!);
  const trim = () => {
    if (!scrolly) return;
    const g = grid.getBoundingClientRect();
    const l = list.getBoundingClientRect();
    const open = active >= 0 ? bodies[active].offsetHeight : 0;
    const lastOpen = bodies[n - 1].scrollHeight + (active === n - 1 ? 0 : 18);
    // Where the list ends at the end of the stage, when the last service is open.
    const end = l.bottom - g.top - open + lastOpen;
    const spare = Math.max(0, g.height - end - 16);
    stage.style.marginBottom = spare ? `${-Math.round(spare)}px` : '';
    // Same above: the content sits centred in the pinned screen, so pull the stage up under the
    // heading by the empty strip above it, keeping a normal gap below the heading.
    const top = Math.min(l.top, stack.getBoundingClientRect().top) - g.top;
    const lead = Math.max(0, top - 40);
    stage.style.marginTop = lead ? `${-Math.round(lead)}px` : '';
  };

  new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: '100px' }).observe(section);
  new ResizeObserver(() => {
    measure();
    trim();
  }).observe(rig);
  measure();
  place();
  trim();
  document.fonts.ready.then(trim);

  onFrame((_, dt) => {
    if (!visible) return;
    if (scrolly) {
      const r = stage.getBoundingClientRect();
      const span = Math.max(1, stage.offsetHeight - state.vh);
      target = dwell(clamp(-r.top / span) * (n - 1));
    }
    const k = Math.min(1, dt * 9);
    const moving = Math.abs(target - a) > 0.0005;
    if (moving) {
      a += (target - a) * k;
      place();
    }
    if (Math.abs(tilt.tx - tilt.x) + Math.abs(tilt.ty - tilt.y) > 0.01) {
      tilt.x += (tilt.tx - tilt.x) * k * 0.6;
      tilt.y += (tilt.ty - tilt.y) * k * 0.6;
      rig.style.setProperty('--tx', `${tilt.x.toFixed(2)}deg`);
      rig.style.setProperty('--ty', `${tilt.y.toFixed(2)}deg`);
    }
  });
}
