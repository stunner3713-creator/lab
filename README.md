# ParaDocs

Interactive Science Paradoxes. First category: quantum physics.

## Stack

- Astro (static output), TypeScript strict
- MDX for topic content, KaTeX for math
- Vitest for tests
- WebGL/Canvas simulations (Three.js only when 3D is needed)
- Cloudflare Pages

## Commands

| Command           | Action                                      |
| ----------------- | ------------------------------------------- |
| `npm install`     | Install dependencies                        |
| `npm run dev`     | Start dev server at `http://localhost:4321` |
| `npm run build`   | Build static site to `dist/`                |
| `npm run preview` | Preview the production build locally        |
| `npm run check`   | Type-check Astro and TypeScript files       |
| `npm run test`    | Run Vitest tests                            |

## Structure

- `src/content/topics/*.mdx` — paradox/phenomenon pages. Frontmatter: `title`,
  `field`, `category`, `tags`, `summary`, `related` (required), plus optional
  `status`, `difficulty`, and `order`. Content follows the
  `field -> category -> paradox` hierarchy; dropping a new MDX file here adds
  it to the sidebar tree and landing field tabs.
- `src/pages/index.astro` — gallery landing page with a full-bleed hero field
  animation and field selector tabs.
- `src/pages/physics/quantum-mechanics/[slug].astro` — nested lesson route for
  available topics, built from frontmatter metadata.
- `src/layouts/AppShell.astro` — sticky console header with the sidebar trigger
  and brand, persistent desktop rail, and backdrop for the mobile drawer.
- `src/components/Sidebar.astro` — single continuous sidebar tree (field →
  category → topic) that clips to a fixed icon rail when collapsed.
- `src/layouts/SimulationLayout.astro` — explorable header, stage frame, bespoke
  controls slot, "The Core Paradox" breakdown, and build-time KaTeX reference.
- `src/lib/catalog.ts` — pure grouping, ordering, slug, and monogram helpers for
  the three-tier catalog.
- `src/lib/routes.ts` — relative base and nested topic URL helpers.
- `src/lib/explorable-state.ts` — pure SourceMode / ObserverToggle state model
  and transition rules for the double-slit explorable.
- `src/lib/double-slit-client.ts` — DOM wiring for source mode, observer switch,
  precision sliders, transport, collapse callout, and URL query state.
- `src/lib/site.ts` — ParaDocs brand name, tagline, and title helpers.
- `src/data/double-slit.ts` — double-slit controls, paradox copy, and reference.
- `src/physics/` — pure physics core with CODATA constants and analytic tests.
- `src/sims/` — canvas renderers that import the physics core.
- `src/styles/tokens.css` — the only place where colors are defined.

## Configuration

`SITE_URL` is the single source of truth for the public site URL. Set it in the
Cloudflare Pages build environment; it defaults to `http://localhost:4321` for
local development.

## Deploy

Cloudflare Pages: build command `npm run build`, output directory `dist/`.
