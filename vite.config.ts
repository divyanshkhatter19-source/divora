import { defineConfig, type Plugin } from 'vite';
import { projects } from './src/data/projects';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Renders the work list from src/data/projects.ts into the static HTML, so it is
 *  readable before any JavaScript runs and by search engines. */
function workList(): Plugin {
  return {
    name: 'divora-work-list',
    transformIndexHtml(html) {
      const items = projects
        .map(
          (p, i) => `
        <li class="project" data-index="${i}" id="work-${p.id}" style="--glow:${p.glow}">
          <figure class="project__shot">
            <picture>
              <source type="image/avif" srcset="/work/${p.image}-1024.avif 1024w, /work/${p.image}-1920.avif 1920w" sizes="(min-width: 900px) 60vw, 100vw">
              <img src="/work/${p.image}-1024.jpg" srcset="/work/${p.image}-1024.jpg 1024w, /work/${p.image}-1920.jpg 1920w" sizes="(min-width: 900px) 60vw, 100vw" width="1920" height="1200" loading="lazy" decoding="async" alt="${esc(p.name)} website, home screen">
            </picture>
          </figure>
          <div class="project__copy">
            <p class="project__num" aria-hidden="true">${String(i + 1).padStart(2, '0')} / ${String(projects.length).padStart(2, '0')}</p>
            <h3 class="project__name">${esc(p.name)}</h3>
            <p class="project__type">${esc(p.type)}</p>
            <p class="project__desc">${esc(p.description)}</p>
            <a class="project__visit" href="${p.url}" target="_blank" rel="noopener">Visit live site<span class="sr-only"> of ${esc(p.name)} (opens in a new tab)</span><span class="arr" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg><svg viewBox="0 0 16 16"><path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span></a>
          </div>
        </li>`,
        )
        .join('');
      return html.replace('<!--work-items-->', items);
    },
  };
}

/** Puts the stylesheet straight into the page, so first paint does not wait for another request. */
function inlineCss(): Plugin {
  return {
    name: 'divora-inline-css',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        return html.replace(/<link rel="stylesheet" crossorigin href="\/(assets\/[^"]+\.css)">/g, (tag, file: string) => {
          const asset = ctx.bundle![file];
          if (!asset || asset.type !== 'asset') return tag;
          delete ctx.bundle![file];
          return `<style>${String(asset.source)}</style>`;
        });
      },
    },
  };
}

export default defineConfig({
  plugins: [workList(), inlineCss()],
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 700, // the 3D world is a lazy chunk loaded after first paint
  },
});
