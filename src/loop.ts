type Fn = (time: number, dt: number) => void;
const subs = new Set<Fn>();
let last = 0;
let running = false;

function frame(t: number) {
  const dt = Math.min(0.1, last ? (t - last) / 1000 : 1 / 60);
  last = t;
  subs.forEach((fn) => fn(t, dt));
  if (running) requestAnimationFrame(frame);
}

export function onFrame(fn: Fn) {
  subs.add(fn);
  if (!running) {
    running = true;
    requestAnimationFrame(frame);
  }
  return () => subs.delete(fn);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    running = false;
  } else if (!running && subs.size) {
    running = true;
    last = 0;
    requestAnimationFrame(frame);
  }
});
