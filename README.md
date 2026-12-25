# Lab

Interactive science explorer. First category: quantum physics.

## Stack

- Astro (static output), TypeScript strict
- MDX for topic content, KaTeX for math
- Vitest for tests
- WebGL/Canvas simulations (Three.js only when 3D is needed)
- Cloudflare Pages

## Commands

| Command           | Action                                       |
| ----------------- | -------------------------------------------- |
| `npm install`     | Install dependencies                         |
| `npm run dev`     | Start dev server at `http://localhost:4321`  |
| `npm run build`   | Build static site to `dist/`                 |
| `npm run preview` | Preview the production build locally         |
| `npm run check`   | Type-check Astro and TypeScript files        |
| `npm run test`    | Run Vitest tests                             |

## Configuration

`SITE_URL` is the single source of truth for the public site URL. Set it in the
Cloudflare Pages build environment; it defaults to `http://localhost:4321` for
local development.

## Deploy

Cloudflare Pages: build command `npm run build`, output directory `dist/`.
