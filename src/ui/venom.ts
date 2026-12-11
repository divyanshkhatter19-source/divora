/**
 * "Let's build it." venom buttons: glossy black liquid with a thin light rim.
 * Near the cursor it grows gooey tendrils toward it; on hover a hot liquid core
 * floods the button and the label flips colour; on leave it all snaps back.
 * Built on an SVG goo filter (#venom-goo in index.html). Plays on tap on touch screens.
 */
const DROPS = 5;
const REACH = 150; // px around the button where tendrils start to reach

interface Venom {
  el: HTMLAnchorElement;
  drops: HTMLElement[];
  body: HTMLElement;
  pos: { x: number; y: number; s: number; vx: number; vy: number }[];
  rect: DOMRect;
  hover: boolean;
  burst: number; // 0..1 burst energy after enter/tap
  visible: boolean;
}

const all: Venom[] = [];
let mx = -9999;
let my = -9999;
let raf = 0;

function build(el: HTMLAnchorElement): Venom {
  const label = el.textContent?.trim() || "Let's build it.";
  el.textContent = '';
  el.classList.add('is-live');
  const goo = document.createElement('span');
  goo.className = 'venom__goo';
  goo.setAttribute('aria-hidden', 'true');
  const body = document.createElement('span');
  body.className = 'venom__body';
  goo.append(body);
  const drops: HTMLElement[] = [];
  for (let i = 0; i < DROPS; i++) {
    const d = document.createElement('span');
    d.className = 'venom__drop';
    goo.append(d);
    drops.push(d);
  }
  const fill = document.createElement('span');
  fill.className = 'venom__fill';
  fill.setAttribute('aria-hidden', 'true');
  const gloss = document.createElement('span');
  gloss.className = 'venom__gloss';
  const rim = document.createElement('span');
  rim.className = 'venom__rim';
  const text = document.createElement('span');
  text.className = 'venom__label';
  text.textContent = label;
  el.append(goo, fill, gloss, rim, text);

  return {
    el,
    drops,
    body,
    pos: drops.map(() => ({ x: 0, y: 0, s: 1, vx: 0, vy: 0 })),
    rect: el.getBoundingClientRect(),
    hover: false,
    burst: 0,
    visible: false,
  };
}

function flood(v: Venom, clientX: number, clientY: number, on: boolean) {
  const r = v.el.getBoundingClientRect();
  v.el.style.setProperty('--fx', `${clientX - r.left}px`);
  v.el.style.setProperty('--fy', `${clientY - r.top}px`);
  // Big enough to cover the pill from any entry point.
  v.el.style.setProperty('--fs', String(Math.ceil((Math.hypot(r.width, r.height) * 2.2) / 30)));
  v.el.classList.toggle('is-flooded', on);
}

function tick() {
  raf = 0;
  let busy = false;
  for (const v of all) {
    if (!v.visible) continue;
    const r = (v.rect = v.el.getBoundingClientRect());
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    // Nearest point on the pill to the cursor, and the cursor's distance from it.
    const nx = Math.max(r.left + r.height / 2, Math.min(mx, r.right - r.height / 2));
    const dx = mx - nx;
    const dy = my - cy;
    const dist = Math.max(0, Math.hypot(dx, dy) - r.height / 2);
    const near = v.hover ? 0 : Math.max(0, 1 - dist / REACH);
    const ang = Math.atan2(dy, dx);
    v.burst *= 0.93;

    v.pos.forEach((p, i) => {
      // Rest: hidden inside the body. Reaching: a chain of drops toward the cursor.
      // A tapering string of drops from the nearest edge toward the cursor.
      const k = (i + 1) / DROPS;
      const wobble = Math.sin(performance.now() / 260 + i * 1.7) * 0.08 * near;
      const reach = near * (r.height * 0.42 + 64 * near) * k;
      let tx = nx - cx + Math.cos(ang + wobble) * reach;
      let ty = Math.sin(ang + wobble) * reach;
      let ts = near > 0.02 ? 1.15 - k * 0.6 : 0.6;
      if (v.burst > 0.02) {
        // Swallow: drops splash out around the button, then get pulled back in.
        const a = (i / DROPS) * Math.PI * 2 + 0.6;
        tx += Math.cos(a) * r.width * 0.36 * v.burst;
        ty += Math.sin(a) * r.height * 0.9 * v.burst;
        ts += v.burst * 0.5;
      }
      // Springy follow.
      p.vx = (p.vx + (tx - p.x) * 0.16) * 0.72;
      p.vy = (p.vy + (ty - p.y) * 0.16) * 0.72;
      p.x += p.vx;
      p.y += p.vy;
      p.s += (ts - p.s) * 0.2;
      v.drops[i].style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) scale(${p.s.toFixed(3)})`;
      if (Math.abs(p.vx) + Math.abs(p.vy) > 0.05 || Math.abs(tx - p.x) > 0.5) busy = true;
    });

    // The body bulges slightly toward the cursor.
    const bulge = near * 6;
    v.body.style.transform = `translate(${(Math.cos(ang) * bulge).toFixed(1)}px, ${(Math.sin(ang) * bulge * 0.5).toFixed(1)}px)`;
    if (near > 0 || v.burst > 0.02) busy = true;
  }
  if (busy) raf = requestAnimationFrame(tick);
}

const kick = () => {
  if (!raf) raf = requestAnimationFrame(tick);
};

export function initVenom() {
  const reduced = document.documentElement.classList.contains('reduced');
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const v = all.find((x) => x.el === e.target);
      if (v) v.visible = e.isIntersecting;
    });
  });

  document.querySelectorAll<HTMLAnchorElement>('a.venom').forEach((el) => {
    const v = build(el);
    all.push(v);
    io.observe(el);

    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return;
      v.hover = true;
      v.burst = reduced ? 0 : 1;
      flood(v, e.clientX, e.clientY, true);
      kick();
    });
    el.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'touch') return;
      v.hover = false;
      flood(v, e.clientX, e.clientY, false);
      kick();
    });
    // Touch: play the whole thing on tap, then snap back.
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      v.burst = reduced ? 0 : 1;
      flood(v, e.clientX, e.clientY, true);
      kick();
      setTimeout(() => flood(v, e.clientX, e.clientY, false), 700);
    });
    el.addEventListener('focus', () => {
      if (!el.matches(':focus-visible')) return;
      const r = el.getBoundingClientRect();
      flood(v, r.left + r.width / 2, r.top + r.height / 2, true);
    });
    el.addEventListener('blur', () => {
      const r = el.getBoundingClientRect();
      flood(v, r.left + r.width / 2, r.top + r.height / 2, false);
    });
  });

  if (!reduced && matchMedia('(hover: hover)').matches) {
    window.addEventListener(
      'pointermove',
      (e) => {
        mx = e.clientX;
        my = e.clientY;
        for (const v of all) {
          if (!v.visible) continue;
          const r = v.rect;
          if (mx > r.left - REACH && mx < r.right + REACH && my > r.top - REACH && my < r.bottom + REACH) {
            kick();
            break;
          }
        }
      },
      { passive: true },
    );
    window.addEventListener('scroll', () => all.forEach((v) => v.visible && (v.rect = v.el.getBoundingClientRect())), { passive: true });
  }
}
