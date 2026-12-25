# Project: interactive science explorer (English-language)

## Goal
A polished site where people explore science paradoxes through simulations
they can play with. First category: quantum physics. Built for sharing:
one idea = one page = one stable URL. Not monetized.

## Stack
- Astro (static), TypeScript strict, MDX for topic content
- KaTeX for math, Vitest for tests
- WebGL/Canvas for simulations (Three.js only when 3D is needed)
- Deploy: Cloudflare Pages. Site URL lives in ONE config variable (SITE_URL).

## Architecture rules
- Physics core (src/physics/) is pure TypeScript, no DOM, no UI imports.
- Rendering (src/sims/) imports physics, never the reverse.
- All physical constants live in src/physics/constants.ts (CODATA).
  Simulate in dimensionless/atomic units, convert for display only.
- Every simulation has tests comparing against known analytic results.
  Do not mark a task done if tests fail.
- Topics are MDX files with frontmatter: title, category, tags, summary, related.
  Adding a topic must not require changing code.
- Simulation state is encoded in URL query params (shareable).
- Internal links relative. Page URLs are permanent.
- Mobile first. Fast load. Sim loads lazily, text and preview render first.

## Design rules (anti-slop)
- Dark theme by default. 3-4 colors max, defined as tokens in one file.
- NO gradients on UI surfaces, NO glassmorphism, NO stock icons,
  NO three-card feature grids, NO emoji in UI.
- Every element on screen must explain or control something. Remove the rest.
- Copy: short, concrete sentences. Banned words: fascinating, revolutionary,
  unlock, journey, delve, dive into.
- Separate "what experiments show" from "interpretations". Never imply
  consciousness causes collapse.

## Workflow
- Small commits, one task at a time. Run tests and build before finishing.
- If a physics choice is ambiguous, stop and ask. Do not invent physics.
- State every approximation (1D model, ideal slits, etc.) on the page.
