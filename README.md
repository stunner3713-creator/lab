# Lab

Interactive science explorer. First category: quantum physics.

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

- `src/content/topics/*.mdx` — catalog topics. Frontmatter: `title`, `category`,
  `tags`, `summary`, `related` (required), plus optional `status`, `difficulty`,
  and `order`. Dropping a new MDX file here adds it to the catalog.
- `src/pages/index.astro` — catalog grouped by scientific field.
- `src/pages/sandbox.astro` — demo lesson for the layout and step engine.
- `src/layouts/SimulationLayout.astro` — lesson header, stage, playback controls,
  step bar, and explanation panel.
- `src/lib/simulation-engine.ts` — pure step engine and reading-time estimate.
- `src/lib/simulation-client.ts` — DOM wiring for the layout and playback controls.
- `src/data/` — lesson step definitions.
- `src/sims/` — stage renderers (import physics; never the reverse).
- `src/physics/` — pure physics core (added with the first simulation).
- `src/styles/tokens.css` — the only place where colors are defined.

## Configuration

`SITE_URL` is the single source of truth for the public site URL. Set it in the
Cloudflare Pages build environment; it defaults to `http://localhost:4321` for
local development.

## Deploy

Cloudflare Pages: build command `npm run build`, output directory `dist/`.
