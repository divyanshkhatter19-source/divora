/**
 * Selected work. Add a project by adding an entry here and dropping its
 * screenshots into /public/work as `<image>-1920.(jpg|avif)` and
 * `<image>-1024.(jpg|avif)` (16:10, captured at 1920 wide or more).
 *
 * `screens` are extra views shown on the hero's glass browser.
 */
export interface Project {
  id: string;
  name: string;
  type: string;
  description: string;
  url: string;
  /** Base name of the main screenshot in /public/work. */
  image: string;
  /** Extra screenshots for the glass browser in the hero (optional). */
  screens?: string[];
  /** Glow colour for the tunnel panel, taken from the project's own look. */
  glow: string;
}

/** Tunnel order: Bake Hugs, CreatorOps, then AmBEr. */
export const projects: Project[] = [
  {
    id: 'bake-hugs',
    name: 'Bake Hugs',
    type: 'Website for a home bakery in Jaipur',
    description:
      'An eggless, refined-sugar-free bakery. A 3D cookie hero, a menu with sizes and prices, a box to order from, delivery dates by PIN code, WhatsApp ordering and order tracking.',
    url: 'https://bake-hugs.vercel.app/',
    image: 'bake-hugs',
    screens: ['bake-hugs-menu'],
    glow: '#E2B48A',
  },
  {
    id: 'creatorops',
    name: 'CreatorOps',
    type: 'Web app for talent agencies',
    description:
      'The back office for agencies that manage social media creators: brand deal pipeline, posting calendar, commission and creator payouts in one shared ledger. Frontend and backend, built end to end.',
    url: 'https://creatorops-tawny.vercel.app/',
    image: 'creatorops',
    screens: ['creatorops-calendar', 'creatorops-revenue'],
    glow: '#3E8A6A',
  },
  {
    id: 'amber',
    name: 'AmBEr',
    type: 'EdTech platform',
    description:
      'Chemistry you can see, for Class 11 and 12 students preparing for CBSE, JEE and NEET. A 3D intro, rotating molecules, a Molecule Lab that builds molecules from a formula, chapter-wise interactive modules and quick quizzes.',
    url: 'https://amber-seven-sigma.vercel.app/',
    image: 'amber',
    glow: '#3D5BFF',
  },
];

/** The project the hero's glass window shows first. */
export const HERO_PROJECT = 'creatorops';
