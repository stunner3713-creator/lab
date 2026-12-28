# Adding a New Paradox / Explorable

Use this checklist before adding a topic page or making it interactive. Read
`AGENTS.md` and `.opencode/skills/design-system/SKILL.md` first.

## 1. Create the MDX topic

Create `src/content/topics/<id>.mdx` with frontmatter:

```mdx
---
title: Name of paradox
field: Physics
category: Quantum Mechanics
tags: [tag-a, tag-b]
summary: One or two concrete sentences describing the surprising result.
related: [other-topic-id]
status: available
difficulty: introductory
order: 1
---
```

- `title`, `field`, `category`, `tags`, `summary`, and `related` are required.
- Optional fields: `status` (`available` | `coming-soon`), `difficulty`
  (`introductory` | `intermediate` | `advanced`), `order`.
- Catalog registration is data-driven: adding the MDX file automatically adds
  the topic under its `field -> category` branch in the sidebar and catalog.
  Do not edit navigation arrays or sidebar markup to register a topic.
- The URL is field/category/id, lowercased and slugified
  (`/physics/quantum-mechanics/<id>/`). URLs are permanent.

## 2. Register an interactive lesson route

- Interactive lessons live under their field/category route. For Physics ->
  Quantum Mechanics this is `src/pages/physics/quantum-mechanics/[slug].astro`.
- `getStaticPaths` selects `status === 'available'` topics for that
  field/category. A lesson must be explicitly mapped to its stage, controls,
  simulation modules, brief, and reference; unknown slugs throw at build time.
- Pass the initial simulation state to `SimulationLayout` so state-dependent
  formulas render correctly at build time before hydration:
  `initialState={{ key: String(DEFAULT_RUN_STATE.key) }}`.
- Pass the topic summary as description, the core explanation as `brief`, and
  the scientific reference as `reference`.
- If adding a new field/category route or interactive page, add a thin route
  module that follows the same pattern; do not duplicate layout logic.

## 3. Keep content/reference data separate

- Put display labels, parameter ranges, hints, brief points, detector notes,
  formulas, and approximations in `src/data/<topic>.ts`.
- Use `SimulationParameter` for precision sliders, `SimulationReference` for the
  reference card, and `Formula` for KaTeX lines with optional `caption` and
  optional state visibility `when`.
- `when` maps state keys to expected string values or arrays of allowed values
  (e.g. `{ slits: ['2', '3'] }`), so wording never contradicts the active
  configuration.
- Formulas are rendered to KaTeX HTML at build time in `SimulationLayout`; do
  not add a client-side KaTeX bundle. State-controlled visibility is wired in
  the client controller through `[data-formula-when]`.
- Export the brief and reference as `*_BRIEF` / `*_REFERENCE` from
  `src/data/<topic>.ts`; the contract test auto-discovers data modules by shape.
- `SimulationBrief` requires `takeaway`, `prompts`, `legend`, and `details`.
  `SimulationReference` requires `kicker` (always `Scientific card`; put
  context in `heading`), `formulas`, `paragraphs` labelled in order `Observed`,
  `Measurement` (or `Mechanisms` for non-physics), `Interpretation`, and
  `Source regime` or `Scope`, an explicit `approximations` note, and a
  non-empty `sources` list (with URLs where verifiable).
- Optional `figure` (asset stored under `public/reference/`, with alt text,
  caption, author, license, and source URL) renders below the formulas in the
  reference card.
- Render controls in `src/components/<Topic>Controls.astro` using only the
  shared deck components and `src/styles/control-deck.css`; the contract test
  auto-discovers `*Controls.astro` components and rejects local `<style>` or
  out-of-order deck sections.

## 4. Implement the pure physics core

- Place all physics in `src/physics/<topic>.ts` (plus tests).
- Pure TypeScript only: no DOM, no UI, no imports from `src/sims/` or
  `src/lib/*-client*`.
- All physical constants belong in `src/physics/constants.ts` (CODATA). Compute
  in consistent units and convert for display only.
- Use explicit state and rigorous models: wavefunctions/amplitudes, exact or
  clearly stated approximate probability laws, real units. Avoid oversimplified
  "billiard ball"/"marble" metaphors.
- Never invent physics. If a modeling choice is ambiguous, stop and ask.
- Separate what experiments show from interpretations; never imply consciousness
  causes collapse.
- Never fake physics for UI: measurement/detector toggles may change the
  probability law, visuals, and copy, but must not alter propagation speed,
  emission cadence, frame delta-time, or the clock.
- Keep accumulated experimental data stable on detector toggles; clear only on
  explicit Reset or a geometry change.

## 5. Add the pure state model

- Put canonical run state, defaults, normalization, URL parsing/serialization,
  transitions, derived physics model selection, and callout/hint text in
  `src/lib/<topic>-state.ts` (pure TypeScript, no DOM).
- Simulation state is encoded in URL query params so shared links restore the
  experiment. Normalize legacy, missing, or invalid values to canonical form.
- DOM wiring lives in `src/lib/<topic>-client.ts`. It owns controls, keyboard
  navigation, URL sync, status/callout updates, formula visibility, and reset;
  it must never import the renderer.
- Canvas rendering lives in `src/sims/<topic>.ts`; it imports physics and shared
  state but is never imported by them.
- Keep canvas mounting in a thin component (`src/components/<Topic>Stage.astro`)
  and controls/markup in a separate component; stop animation and listeners when
  hidden, off-screen, or on `pagehide`.
- Read colors from `src/styles/tokens.css` via computed styles; do not invent
  colors in the renderer.

## 6. Build the hardware instrument UI

- Follow `.opencode/skills/design-system/SKILL.md`.
- The stage is a deep obsidian viewport (`#050607`) recessed behind a crisp 1px
  bezel. Build the control deck from the shared `ControlDeck`, `EffectBanner`,
  `DeckSlider`, `TransportGroup`, `TransportButton`, `ColorKey`, and
  `SegmentedControl` components; the single deck stylesheet is
  `src/styles/control-deck.css` (matte obsidian surfaces, 1px borders, tactile
  switches/toggles with LED state, precision sliders with monospace numeric
  readouts and units, transport row including Reset). The controls component
  supplies only data, labels, and client hooks, with no scoped `<style>`.
- Physical annotations are tied to the apparatus (source, slits, detector,
  screen, distribution curve, axes). Hit regimes are visually distinct and
  keyed.
- Cause-and-effect: controls update the physics, canvas, callout, and readout
  immediately. No decorative chrome, no gradients/glassmorphism, no stock icons
  or emoji.
- Use the shared `src/components/SegmentedControl.astro` for every discrete
  segmented selector (source regime, slit count, which-way detector, etc.); never
  write bespoke segmented selector markup or CSS.
- Follow Instrument Layout Standard v2 and the Standardized Paradox Page Layout
  in `.opencode/skills/scientific-ui-ux/SKILL.md`: full-width viewport (never
  side by side with controls), compact control deck directly below it in
  canonical DOM order (`.effect-banner` -> `.deck-setup` -> `.deck-params` ->
  `.deck-secondary` -> `.telemetry-bank`, omitting sections with no data),
  explanation card then scientific reference card, 32-36px desktop controls and
  >=44px touch targets on mobile/tablet. Use the shared components and
  `src/styles/control-deck.css` rather than a new deck skin.
- Content contract: `SimulationBrief` requires `takeaway`, `prompts`, `legend`,
  and `details`; `SimulationReference` requires `kicker: 'Scientific card'`,
  labelled paragraphs (`Observed`, `Measurement` or `Mechanisms`,
  `Interpretation`, `Source regime` or `Scope`), `approximations`, and
  `sources` (with URLs where verifiable). `src/data/paradox-contract.test.ts`
  must pass for every paradox.
- Mobile first and accessible: semantic roles/aria states, roving tabindex and
  arrow keys for radio groups, status live region, canvas `role="img"` and
  aria label, reduced-motion handling, no overflow at 360px.

## 7. Write tests, including analytic physics checks

- `src/physics/<topic>.test.ts`:
  - compare coherent/incoherent probability laws with known analytic results
    (maxima/minima positions, normalization, limits, identities);
  - test sampling helpers statistically (seeded RNG, tolerance-based) and edge
    cases;
  - test every mode/slit count/detector regime.
- `src/lib/<topic>-state.test.ts`:
  - canonical state normalization, URL parsing/serialization, legacy aliases,
    invalid values, transitions, callouts/hints.
- `src/data/<topic>.test.ts`:
  - labels, detector status strings, active formulas for each state, formula
    visibility `when` rules, approximations, and dynamic copy; keep
    `src/data/paradox-contract.test.ts` passing (brief legend/details, sources,
    kicker, reference paragraph labels, and shared deck order/components).
- Do not mark a task done if tests fail.

## 8. Verify in browser and finalize

- Verify against Instrument Layout Standard v2 before finishing, and report the
  viewport width/height in px and the deck top and bottom positions at
  1440x800 (the complete deck must fit at 1440x800 and 1280x720).
- Run the full checks before finishing:
  - `npm run check` (0 errors, warnings, hints)
  - `npm run test` (all pass)
  - `npm run build` (all routes build)
- Browser-verify with a localStorage-free/clean load:
  - each configuration and regime switch, preserved vs. reset accumulated data,
    URL restore/share links, legacy URL normalization;
  - keyboard navigation, mobile/narrow width, no layout overflow;
  - zero console errors.
- Stop any temporary dev server.
- Update `AGENTS.md` and the relevant skill if architecture or design decisions
  changed.
- Commit small and focused, then push to `origin main`.
