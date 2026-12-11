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
