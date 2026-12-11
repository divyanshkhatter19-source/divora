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
<a href="https://divora-tau.vercel.app/" target="_blank" rel="noopener"
   style="display:inline-flex;align-items:center;gap:6px;font-size:13px;color:inherit;opacity:.75;text-decoration:none">
  <svg width="12" height="12" viewBox="0 0 64 64" aria-hidden="true"><path fill="currentColor" d="M10 6h10v52H10zM26 6c18 0 30 11 30 26S44 58 26 58v-9c12 0 20-7.5 20-17S38 15 26 15z"/></svg>
  Crafted by Divora
</a>
```

## Order form

The order form never sends anything itself. On submit it validates the fields, copies the message,
and opens `https://wa.me/919982544221?text=…` from inside the click. The visitor presses send in
WhatsApp. Budget and timeline choices live in `index.html` (search for `name="budget"`).
