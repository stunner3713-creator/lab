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
- Ruler ticks sit in dedicated 12px top and bottom rails. Canvases and stage
  instruments are inset by 12px (`inset: 12px 0; height: calc(100% - 24px)`)
  so renderer labels, panels, and axes can never overlap the tick rails.
- All pages must work in in-app browsers (Telegram, Instagram): no 100vh,
  safe-area insets, no horizontal overflow, KaTeX blocks scroll inside their
  container.
- Mobile (<1024px): the header is never sticky or fixed at the top. In-app
  browsers (Telegram, Instagram) misplace it.
- Desktop (>=1024px): sticky header uses `position: sticky; top: 0`; headings
  use the shared header-height variable for scroll offsets.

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
- Optional open-licensed reference figures are stored locally under
  `public/reference/` and declared in `SimulationReference.figure` with alt
  text, caption, author, license, and source link; `SimulationReference.sources`
  lists further reading. `SimulationLayout` renders both below the formulas.

Read `.opencode/skills/design-system/SKILL.md` before UI or simulation work,
`.opencode/skills/scientific-ui-ux/SKILL.md` before building or polishing
instrument sliders, canvases, or scientific readouts, and
`.opencode/skills/new-paradox/SKILL.md` before adding a paradox or explorable.

## Instrument Layout Standard v2 (MANDATORY)

1. **Viewport is the hero:** on desktop the simulation viewport spans the full
   width of the content column and is never shrunk to make room for controls.
   Never place the viewport and controls side by side at any breakpoint.
2. **Control deck below:** controls sit directly BELOW the viewport in a compact
   control deck rendered only through the shared components (`ControlDeck`,
   `EffectBanner`, `DeckSlider`, `TransportGroup`, `TransportButton`,
   `ColorKey`, `SegmentedControl`) and `src/styles/control-deck.css`: one unified
   3-column desktop grid with full-width rows in canonical DOM order, single
   column on mobile. No controls component carries its own deck `<style>`.
3. **Height budget:** cap the viewport with `max-height: 60vh` while keeping the
   shared aspect ratio (desktop 2.4:1, tablet 16:9, phone 1:1). On desktop the
   viewport is capped by `clamp(300px, calc(100dvh - 375px), 60vh)` so that at
   1440x800 and 1280x720 the viewport and the complete control deck fit on the
   first screen without scrolling. The viewport has priority over the deck.
4. **Title budget:** the page title and the one-line description must not take
   more than about 120px of height above the viewport.
5. **Compact controls:** desktop controls are 32-36px tall with short single-line
   labels and detail text in tooltips; slider rows keep label, value and slider
   in one line. Mobile touch targets are at least 44px.
6. **Shared SegmentedControl and accessibility:** every discrete selector uses the
   shared SegmentedControl; ARIA (`role="radiogroup"` / `role="radio"`,
   `aria-checked`), roving tabindex, arrow-key/Home/End keyboard navigation,
   visible focus, and WCAG AA contrast stay unchanged.
7. **Scientific card below deck:** the scientific explanation card (takeaway,
   what to try, what you are seeing, details) goes below the control deck, then
   the scientific reference card (formulas, figure, notes, sources).
8. **Standard control deck order:** every paradox uses the same deck structure
   and DOM order — `.effect-banner` status, `.deck-setup` selectors,
   `.deck-params` canonical sliders, `.deck-secondary` transport + stage
   notes/key, then `.telemetry-bank` (a section is omitted only when the
   experiment has no such data). Per-paradox controls contain data and hooks
   only, never custom deck markup or CSS. No page-specific layout overrides in
   `SimulationLayout`; experiment-specific variation stays in the stage
   components. Full contract: `.opencode/skills/scientific-ui-ux/SKILL.md`.
9. **Visual QA:** check 360px, 768px, 1280x720 and 1440x800 before every commit,
   and report the viewport width and height in px and the deck's top and bottom
   positions at 1440x800. Every desktop deck must fit within the viewport height
   at 1440x800 and 1280x720. Layout work must not change the site shell, the
   physics formulas, or the canvas rendering logic.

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

- All parameter sliders use the canonical Standard Slider pattern rendered only
  by `src/components/DeckSlider.astro` with styles in
  `src/styles/control-deck.css` (contract:
  `.opencode/skills/scientific-ui-ux/SKILL.md`). No bare native sliders and no
  per-page slider CSS.
- Every paradox brief supplies `takeaway`, `prompts`, `legend`, and `details`,
  and every reference supplies `kicker: 'Scientific card'`, labelled paragraphs
  (`Observed`, `Measurement` or `Mechanisms`, `Interpretation`, then
  `Source regime` or `Scope`), `approximations`, and `sources` with URLs where
  verifiable. Type-level requirements live in `src/lib/lesson-content.ts`;
  `src/data/paradox-contract.test.ts` fails if any paradox drifts.
- Dark theme by default. Palette: matte obsidian `#0c0d0e`, deep obsidian
  instrument viewport `#050607`, neutral charcoal borders, cool light text, one
  amber accent `#e5a93c`, crisp 1px borders. Keep interface colors to 3–4
  tokens. Scientific result channels may use dedicated token colors when color
  distinguishes the measured outcomes; keep those colors off UI surfaces.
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
