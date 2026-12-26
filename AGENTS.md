# ParaDocs — Interactive Science Paradoxes

## Project Brand

- **ParaDocs** — Interactive Science Paradoxes.
- One idea = one page = one stable URL. The site is a collection of standalone
  explorables, not a course, feed, or content funnel. Not monetized.

## Goal

A polished site where people explore science paradoxes through simulations they
can play with. First category: quantum physics. Built for sharing: each paradox
has a short explanation, a hardware-style instrument, and a mathematical
reference on the same stable page.

## Stack

- Astro (static), TypeScript strict, MDX for topic content
- KaTeX for math, Vitest for tests
- WebGL/Canvas for simulations (Three.js only when 3D is needed)
- Deploy: Cloudflare Pages. Site URL lives in ONE config variable (SITE_URL).

## Core UX Principles

- **Zero time tracking.** Reading-time estimates are strictly banned. Never show
  "X min read", duration badges, remaining-time hints, or any time-to-complete
  chrome.
- **Zero progress bars / course steppers.** Never show "Step 1 of 4",
  "End of lesson", completion percentages, lesson checklists, streaks, next-step
  rails, or course-style progress UI. Each paradox is a self-contained page.
- **Universal hierarchy:** `Field -> Category -> Paradox`. Every catalog, hero
  panel, sidebar branch, and route follows this same three-tier structure.
- **Sidebar tree:** fields start **collapsed by default** in a **single unified
  continuous DOM tree** (`src/components/Sidebar.astro`). Collapsing the desktop
  sidebar clips that same tree to the icon rail; it does not mount a second
  duplicate tree. Opening one field collapses its siblings. The field containing
  the active lesson topic is the only field allowed to start open so the current
  page remains visible in context.
- Every element on screen must explain something or control something. Remove
  decoration that does neither.
- Simulation state is encoded in URL query parameters so a shared link restores
  the experiment. Page URLs are permanent; internal links are relative.
- Mobile first. Fast load. Controls and text render first; canvas simulation
  mounts progressively and stops when hidden or off-screen.

## Simulation Design Philosophy

- **Simulations must never look like generic website cards.** No boxed SaaS
  widgets, marketing card stacks, dashboard tiles, or decorative chart chrome.
- Simulations must look and feel like a **Hardware Instrument / Optical Bench**,
  inspired by Teenage Engineering hardware and Bartosz Ciechanowski's
  explorables:
  - deep obsidian viewport (`#050607`) recessed behind a crisp 1px bezel;
  - matte obsidian surfaces (`#0c0d0e`) and neutral charcoal borders;
  - monospace readouts, units, and tabular numerals for every measurement;
  - tactile hardware toggles, segmented switches, sliders, and transport buttons
    with LED-style state indicators;
  - physical annotations tied to the actual apparatus (source, barrier/slits,
    phosphor/detector, probability curve, axis/reference ticks);
  - cause-and-effect readouts that change immediately when a control changes.
- **Physics must be mathematically and academically rigorous.** No oversimplified
  "billiard ball" or "marble" metaphors. Use explicit state, exact or stated
  approximate models, analytic checks in Vitest, and real units. State every
  approximation on the page and keep experimental results separate from
  interpretations. Never imply consciousness causes collapse.
- A measurement or detector toggle may change the probability law, visuals, and
  copy, but must never fake physics by changing propagation speed, emission
  cadence, frame delta-time, or the clock. Accumulated experimental data remains
  until an explicit Reset action or a geometry change.
- The scientific reference is part of the instrument: KaTeX is rendered at build
  time, formulas update to match the current state/slit count/detector regime,
  and approximations are listed in plain language.

Read `.opencode/skills/design-system/SKILL.md` before UI or simulation work, and
`.opencode/skills/new-paradox/SKILL.md` before adding a paradox or explorable.

## Instrument Layout Standard (MANDATORY for every simulation)

1. **One-screen rule:** the simulation viewport and ALL its controls must be
   visible together, without vertical scrolling, at 1440x800 on desktop
   (>=1024px). Never place controls far below the viewport.
2. **Desktop layout:** two columns. The viewport is on the left and flexible. A
   compact control panel is on the right, about 320-360px wide and sticky. If the
   controls do not fit, the panel scrolls internally. The page does not.
3. **Mobile and tablet (<1024px):** single column, with the viewport first and
   the controls below. Touch targets are at least 44px.
4. **Compact controls on desktop:** control height 32-36px, small paddings,
   single-line short labels, detail text as a small secondary line or tooltip. A
   slider row has the label, value and slider in one line.
5. **Segmented selectors:** ALWAYS use one shared SegmentedControl component or
   class. Use `grid-template-columns: repeat(N, 1fr)`, equal tiles, a visible
   inactive tile and a lit active tile. There must be no dead space at the end of
   the row, and labels must not wrap differently between siblings. Never write
   bespoke selectors.
6. **Accessibility:** `role="radiogroup"` and `role="radio"` with `aria-checked`,
   arrow-key navigation, visible focus, WCAG AA contrast.
7. **Visual QA before every commit:** check 360px, 768px, 1280px and 1440x800.
   There must be no overflow, no clipped controls and no empty gaps.
8. **Do not change the site shell, the physics formulas or the canvas rendering
   logic when doing layout work.**

## Architecture rules

- Physics core (`src/physics/`) is pure TypeScript, no DOM, no UI imports.
- Rendering (`src/sims/`) imports physics and shared state, never the reverse.
- Shared state models (`src/lib/*-state.ts`) are pure TypeScript and testable;
  DOM wiring lives in `src/lib/*-client.ts`, canvas drawing in `src/sims/`.
- All physical constants live in `src/physics/constants.ts` (CODATA).
  Simulate in dimensionless/atomic units, convert for display only.
- Every simulation has tests comparing against known analytic results.
  Do not mark a task done if tests fail.
- Topics are MDX files in `src/content/topics/` with frontmatter: `title`,
  `field`, `category`, `tags`, `summary`, `related`, plus optional `status`,
  `difficulty`, and `order`. Catalog registration is data-driven: adding an MDX
  entry must add it to the field -> category -> paradox tree without editing
  navigation code. Making a lesson interactive adds its lesson route and
  simulation modules, not sidebar markup.
- Design tokens live only in `src/styles/tokens.css`; components and canvas
  renderers consume tokens instead of inventing colors or fonts.
- Simulation state is encoded in URL query params (shareable), and legacy or
  invalid parameter values are normalized to the canonical form.
- Internal links relative. Page URLs are permanent.

## Design rules (anti-slop)

- Dark theme by default. Palette: matte obsidian `#0c0d0e`, deep obsidian
  instrument viewport `#050607`, neutral charcoal borders, cool light text, one
  amber accent `#e5a93c`, crisp 1px borders. 3–4 colors max, defined as tokens
  in one file.
- NO gradients on UI surfaces, NO glassmorphism, NO stock icons, NO three-card
  feature grids, NO emoji in UI, NO reading-time or progress/stepper chrome.
- Every simulation is a hardware instrument, not a generic website card.
- Copy: short, concrete sentences. Banned words: fascinating, revolutionary,
  unlock, journey, delve, dive into.
- Separate "what experiments show" from "interpretations". Never imply
  consciousness causes collapse.
- Labels must state the physical model precisely (e.g. coherent/unobserved vs.
  measured/decoupled), and measured/collapsed hits must be visually distinct from
  coherent/unobserved hits.

## Workflow

- Small commits, one task at a time. Run `npm run check`, `npm run test`, and
  `npm run build` before finishing. Do not claim completion with errors or
  failing tests.
- If a physics choice is ambiguous, stop and ask. Do not invent physics.
- State every approximation (1D model, ideal slits, schematic measured
  envelopes, far-field limits, etc.) on the page.
- Update `AGENTS.md` and the relevant skill in `.opencode/skills/` whenever an
  architectural or design decision changes.
