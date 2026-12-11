import { copy, copySync } from './copy';
import { scrollToY } from './scroll';
import { state } from '../state';

const WHATSAPP = '919982544221';

interface Order {
  name: string;
  business: string;
  type: string;
  details: string;
  budget: string;
  timeline: string;
  phone: string;
}

/** Builds the WhatsApp message, leaving out optional lines that are empty. */
export function compose(o: Order) {
  const lines = ["Hi Divora! I'd like to order a website.", '', `Name: ${o.name}`];
  if (o.business) lines.push(`Business: ${o.business}`);
  lines.push(`Website type: ${o.type}`, `What I need: ${o.details}`);
  if (o.budget) lines.push(`Budget: ${o.budget}`);
  if (o.timeline) lines.push(`Timeline: ${o.timeline}`);
  lines.push(`Phone: ${o.phone}`);
  return lines.join('\n');
}

/** Validates and formats a phone number. +91 by default; any country code works. */
export function parsePhone(codeRaw: string, numRaw: string): { ok: true; value: string } | { ok: false; error: string } {
  const num = numRaw.trim();
  if (!num) return { ok: false, error: 'Please enter your phone number.' };
  if (/[^\d\s+().-]/.test(num)) return { ok: false, error: 'Use digits only, like 98765 43210.' };

  // A full international number typed into the number field wins over the code field.
  if (num.startsWith('+')) {
    const digits = num.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) return { ok: false, error: 'Enter a valid phone number with its country code.' };
    return { ok: true, value: `+${digits}` };
  }

  const code = codeRaw.replace(/[^\d]/g, '');
  if (!code || code.length > 4) return { ok: false, error: 'Enter a country code, like +91.' };
  let digits = num.replace(/\D/g, '');

  if (code === '91') {
    if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
    if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
    if (!/^[6-9]\d{9}$/.test(digits)) return { ok: false, error: 'Enter a 10-digit mobile number.' };
    return { ok: true, value: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` };
  }
  if (digits.length < 6 || digits.length > 14) return { ok: false, error: 'Enter a valid phone number.' };
  return { ok: true, value: `+${code} ${digits}` };
}

export function initOrder() {
  const form = document.querySelector<HTMLFormElement>('.order .form');
  const done = document.querySelector<HTMLElement>('.order .done');
  if (!form || !done) return;
  const title = done.querySelector<HTMLElement>('.done__title')!;
  const sub = done.querySelector<HTMLElement>('.done__sub')!;
  const again = done.querySelector<HTMLButtonElement>('.done__copy')!;
  const open = done.querySelector<HTMLAnchorElement>('.done__open')!;
  const edit = done.querySelector<HTMLButtonElement>('.done__edit')!;
  const pre = done.querySelector<HTMLElement>('.done__preview pre')!;
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | RadioNodeList;
  const value = (name: string) => ((field(name) as HTMLInputElement | RadioNodeList)?.value ?? '').trim();
  let message = '';

  // Optional choices can be cleared by tapping the chosen one again.
  form.querySelectorAll<HTMLInputElement>('input[name="budget"], input[name="timeline"]').forEach((r) => {
    let was = false;
    r.addEventListener('pointerdown', () => (was = r.checked));
    r.addEventListener('click', () => {
      if (was) r.checked = false;
      was = false;
    });
  });

  const errorEl = (name: string) => form.querySelector<HTMLElement>(`#e-${name}`);
  const setError = (name: string, msg: string) => {
    const el = errorEl(name);
    if (el) el.textContent = msg;
    if (name === 'type') {
      form.querySelector('.chips')!.closest('.field')!.classList.toggle('is-invalid', !!msg);
    } else if (name === 'phone') {
      form.querySelector('#f-phone')!.setAttribute('aria-invalid', String(!!msg));
    } else {
      form.querySelector(`[name="${name}"]`)?.setAttribute('aria-invalid', String(!!msg));
    }
  };

  // Clear an error as soon as the person fixes the field.
  form.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    const name = t.name === 'code' ? 'phone' : t.name;
    if (errorEl(name)?.textContent) setError(name, '');
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();

    // 1 · Validate
    const errors: [string, string][] = [];
    const name = value('name');
    const type = value('type');
    const details = value('details');
    const phone = parsePhone(value('code'), value('phone'));
    if (!name) errors.push(['name', 'Please enter your name.']);
    if (!type) errors.push(['type', 'Choose the kind of website you want.']);
    if (details.length < 5) errors.push(['details', 'Tell us a little about what you need.']);
    if (!phone.ok) errors.push(['phone', phone.error]);
    ['name', 'type', 'details', 'phone'].forEach((n) => setError(n, errors.find(([k]) => k === n)?.[1] ?? ''));
    if (errors.length) {
      const first = errors[0][0];
      const target = first === 'type' ? form.querySelector<HTMLInputElement>('input[name="type"]') : form.querySelector<HTMLElement>(first === 'phone' ? '#f-phone' : `[name="${first}"]`);
      target?.focus();
      return;
    }

    // 2 · Compose
    message = compose({
      name,
      business: value('business'),
      type,
      details,
      budget: value('budget'),
      timeline: value('timeline'),
      phone: phone.ok ? phone.value : '',
    });
    const url = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(message)}`;

    // 3 · Copy while this page still has focus, then 4 · open WhatsApp inside the same click.
    let copied = copySync(message);
    const pending = copied ? null : copy(message);
    const win = window.open(url, '_blank');
    if (win) {
      try {
        win.opener = null;
      } catch {}
    }

    // 5 · Tell the person exactly where things stand. The order is not sent until they press send.
    open.href = url;
    pre.textContent = message;
    const render = () => {
      title.textContent = copied
        ? 'Message copied. Press send in WhatsApp to place your order.'
        : 'Your message is ready. Press send in WhatsApp to place your order.';
      sub.textContent = win
        ? 'WhatsApp opened with your message filled in. If it did not, use Open WhatsApp below.'
        : 'Use Open WhatsApp below to continue. Your message will be filled in.';
    };
    render();
    pending?.then((ok) => {
      copied = ok;
      render();
    });
    form.hidden = true;
    done.hidden = false;
    title.focus({ preventScroll: true });
    // Bring the confirmation into view just below the top bar.
    // Wait two frames: hiding the form shortens the page and the smooth scroller must catch up first.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const panel = done.closest<HTMLElement>('.order__panel')!.getBoundingClientRect();
        if (panel.top < 90 || panel.top > state.vh * 0.45) scrollToY(window.scrollY + panel.top - 100);
      }),
    );
  });

  again.addEventListener('click', async () => {
    const ok = await copy(message);
    again.textContent = ok ? 'Copied' : 'Copy failed';
    setTimeout(() => (again.textContent = 'Copy again'), 2000);
  });

  edit.addEventListener('click', () => {
    done.hidden = true;
    form.hidden = false;
    form.querySelector<HTMLInputElement>('#f-name')?.focus();
  });
}
