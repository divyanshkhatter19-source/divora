# Divora

Website Design Studio. *You imagine it. We build it.*

Vite + TypeScript + Three.js (custom GLSL), GSAP and Lenis. Deployed on Vercel.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
```

## Adding a project to the work tunnel

1. Capture the site at 1920×1200 (16:10) and save it as `public/work/<name>-1920.jpg`, plus
   `-1024.jpg`, `-1920.avif` and `-1024.avif` versions.
2. Add an entry to `src/data/projects.ts`.

The tunnel, the list view and the hero's glass window all read from that one file.

## "Crafted by Divora" footer line for client websites

Paste this into the footer of any website Divora builds. It inherits the client site's font and
colour, so it fits any design.

```html
<a href="https://divorawebstudio.in/" target="_blank" rel="noopener"
   style="display:inline-flex;align-items:center;gap:6px;font-size:13px;color:inherit;opacity:.75;text-decoration:none">
  <svg width="12" height="12" viewBox="0 0 100 100" aria-hidden="true"><g fill="currentColor" transform="translate(12.25 0)"><path d="M0 0H20V100H0Z"/><path fill-rule="evenodd" d="M25.5 0A50 50 0 0 1 25.5 100ZM25.5 17.6A33.5 33.5 0 0 1 25.5 82.4Z"/></g></svg>
  Crafted by Divora
</a>
```

## Order form

The order form never sends anything itself. On submit it validates the fields, copies the message,
and opens `https://wa.me/919982544221?text=…` from inside the click. The visitor presses send in
WhatsApp. Timeline choices live in `index.html` (search for `name="timeline"`).

## License

The source code is licensed under the [Apache License 2.0](LICENSE).

The license does not cover these files, which stay with their owners:

- The Divora name and logo (`public/brand/`, `public/favicon.ico`, `public/og.jpg`)
- The founder's portrait (`public/founder/`)
- Project screenshots (`public/work/`)
- Fonts (`public/fonts/`), which keep their own licenses
