import { state } from '../state';
import { onFrame } from '../loop';
import { measure, scrollToEl } from './scroll';

const section = document.querySelector<HTMLElement>('.work')!;
const items = Array.from(section.querySelectorAll<HTMLElement>('.project'));
const toggle = section.querySelector<HTMLButtonElement>('.work__toggle')!;
const bar = section.querySelector<HTMLElement>('.work__progress')!;

const listeners = new Set<(mode: 'tunnel' | 'list') => void>();
export const onWorkMode = (fn: (mode: 'tunnel' | 'list') => void) => listeners.add(fn);

function setMode(mode: 'tunnel' | 'list', keepPlace = true) {
  state.workMode = mode;
  section.classList.toggle('is-list', mode === 'list');
  toggle.setAttribute('aria-pressed', String(mode === 'list'));
  items.forEach((el) => {
    el.classList.remove('is-active');
    el.removeAttribute('inert');
  });
  measure();
  if (keepPlace) scrollToEl(section, true);
  listeners.forEach((fn) => fn(mode));
}

export function initWork(webgl: boolean) {
  state.panelCount = items.length;
  section.style.setProperty('--n', String(items.length));

  if (!webgl) {
    setMode('list', false);
    return;
  }
  setMode(state.reduced ? 'list' : 'tunnel', false);
  toggle.addEventListener('click', () => setMode(state.workMode === 'tunnel' ? 'list' : 'tunnel'));

  let active = -2;
  let pinned = false;
  onFrame(() => {
    if (state.workMode !== 'tunnel') return;
    const pin = state.rift >= 0.99 && state.afterWork < 0.6;
    if (pin !== pinned) section.classList.toggle('is-pinned', (pinned = pin));
    const u = state.tunnel;
    const idx = Math.round(u);
    // Show the copy while the camera rests at a panel.
    const show = Math.abs(u - idx) < 0.34 && state.rift >= 0.98 ? idx : -1;
    if (show !== active) {
      active = show;
      items.forEach((el, i) => {
        const on = i === show;
        el.classList.toggle('is-active', on);
        if (on) el.removeAttribute('inert');
        else el.setAttribute('inert', '');
      });
    }
    bar.style.setProperty('--p', (u / Math.max(1, items.length - 1)).toFixed(4));
  });
}
