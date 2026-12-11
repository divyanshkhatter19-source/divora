/** Copy text synchronously (works inside a click, before anything else takes focus). */
export function copySync(text: string): boolean {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;';
  const prev = document.activeElement as HTMLElement | null;
  document.body.append(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  prev?.focus({ preventScroll: true });
  return ok;
}

/** Copy with the Clipboard API, falling back to the synchronous method. */
export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copySync(text);
  }
}

/** Email addresses shown as click-to-copy buttons. */
export function initCopyEmail() {
  const status = document.getElementById('copy-status');
  document.querySelectorAll<HTMLButtonElement>('.copy-email').forEach((btn) => {
    const tip = btn.querySelector<HTMLElement>('.copy-email__tip');
    let t = 0;
    btn.addEventListener('click', async () => {
      const ok = await copy(btn.dataset.copy || '');
      if (tip) tip.textContent = ok ? 'Copied' : 'Copy failed';
      btn.classList.toggle('is-copied', ok);
      if (status) status.textContent = ok ? 'Email address copied.' : 'Could not copy the email address.';
      clearTimeout(t);
      t = window.setTimeout(() => {
        if (tip) tip.textContent = 'Copy';
        btn.classList.remove('is-copied');
        if (status) status.textContent = '';
      }, 2200);
    });
  });
}
