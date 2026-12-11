import { state, clamp } from '../state';
import { onFrame } from '../loop';

/**
 * How it works: a curved path runs through the four steps and a light travels
 * along it with the scroll, holding at a reading line about 60% down the screen.
 * Each step lights up as the light reaches it.
 */
export function initProcess() {
  const wrap = document.querySelector<HTMLElement>('.path');
  if (!wrap) return;
  const svg = wrap.querySelector<SVGSVGElement>('.path__svg')!;
  const base = svg.querySelector<SVGPathElement>('.path__base')!;
  const lit = svg.querySelector<SVGPathElement>('.path__lit')!;
  const comet = svg.querySelector<SVGCircleElement>('.path__comet')!;
  const steps = Array.from(wrap.querySelectorAll<HTMLElement>('.step'));
  const nodes = steps.map((s) => s.querySelector<HTMLElement>('.step__node')!);

  let len = 0;
  let table: { l: number; y: number }[] = [];
  let nodeY: number[] = [];
  let cur = -1;
  let visible = false;

  const build = () => {
    const wr = wrap.getBoundingClientRect();
    if (!wr.width) return;
    const pts = nodes.map((n) => {
      const r = n.getBoundingClientRect();
      return { x: r.left + r.width / 2 - wr.left, y: r.top + r.height / 2 - wr.top };
    });
    let d = `M ${pts[0].x} ${pts[0].y - 30} L ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1];
      const q = pts[i];
      const dy = q.y - p.y;
      d += ` C ${p.x} ${p.y + dy * 0.55}, ${q.x} ${q.y - dy * 0.55}, ${q.x} ${q.y}`;
    }
    svg.setAttribute('viewBox', `0 0 ${wr.width} ${wr.height}`);
    base.setAttribute('d', d);
    lit.setAttribute('d', d);
    len = lit.getTotalLength();
    lit.style.strokeDasharray = `${len} ${len}`;
    table = [];
    for (let i = 0; i <= 160; i++) {
      const l = (len * i) / 160;
      table.push({ l, y: lit.getPointAtLength(l).y });
    }
    nodeY = pts.map((p) => p.y);
    cur = -1;
    if (state.reduced) draw(len);
  };

  // Path length at which the path reaches height y (the path only ever goes down).
  const lengthAt = (y: number) => {
    if (y <= table[0].y) return 0;
    for (let i = 1; i < table.length; i++) {
      if (table[i].y >= y) {
        const a = table[i - 1];
        const b = table[i];
        return a.l + ((y - a.y) / Math.max(0.001, b.y - a.y)) * (b.l - a.l);
      }
    }
    return len;
  };

  const draw = (l: number) => {
    cur = l;
    lit.style.strokeDashoffset = String(len - l);
    const p = lit.getPointAtLength(l);
    comet.setAttribute('cx', p.x.toFixed(1));
    comet.setAttribute('cy', p.y.toFixed(1));
    comet.classList.toggle('is-on', l > 2 && !state.reduced);
    steps.forEach((s, i) => s.classList.toggle('is-lit', nodeY[i] <= p.y + 2));
  };

  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(wrap);
  new ResizeObserver(build).observe(wrap);
  document.fonts?.ready.then(build);
  build();

  if (state.reduced) return;
  onFrame((_, dt) => {
    if (!visible || !len) return;
    const y = state.vh * 0.6 - wrap.getBoundingClientRect().top;
    const goal = clamp(lengthAt(y), 0, len);
    const next = cur < 0 ? goal : cur + (goal - cur) * Math.min(1, dt * 8);
    if (Math.abs(next - cur) > 0.05) draw(next);
  });
}
