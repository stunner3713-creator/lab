# ParaDocs Design System

Use this skill before any UI, control deck, reference card, or simulation renderer
work.

## Brand and hierarchy

- **ParaDocs** — Interactive Science Paradoxes.
- One paradox = one standalone page = one permanent URL.
- Hierarchy is always `Field -> Category -> Paradox` in the catalog, hero panels,
  the sidebar tree, and routes.
- No course framing: no lessons sequence, no next-step rail, no completion state.
- No time tracking anywhere: no "X min read", duration badges, or remaining-time
  hints.
- No progress chrome: no progress bars, steppers ("Step 1 of 4"), checklists,
  streaks, or "End of lesson" banners.

## Palette and tokens

All colors, fonts, radii, and layout tokens live only in
`src/styles/tokens.css`. Never hardcode colors or font families in components,
canvas renderers, or inline styles; read tokens with `var(--token)` in CSS and
`getComputedStyle(canvas)` in canvas code.

Core tokens:

| Token                   | Value     | Role                                         |
| ----------------------- | --------- | -------------------------------------------- |
| `--color-viewport`      | `#050607` | Deep obsidian instrument viewport            |
| `--color-bg`            | `#0c0d0e` | Matte obsidian page background               |
| `--color-surface`       | `#121417` | Control deck / panel surface                 |
| `--color-surface-raised`| `#181b20` | Raised hardware control wells                |
| `--color-border`        | `#22262c` | Default crisp 1px borders                    |
| `--color-border-strong` | `#2f343c` | Active / hover borders, slider rails         |
| `--color-text`          | `#ededed` | Primary cool light text and measured hits    |
| `--color-text-secondary`| `#9da3ae` | Supporting copy and labels                   |
| `--color-muted`         | `#636a75` | Overlines, units, caption metadata           |
| `--color-accent`        | `#e5a93c` | The single amber accent: highlights, focus, unobserved/coherent hits |

Rules:

- 3–4 colors max in use on any screen: obsidian surfaces, neutral charcoal
  borders, cool light text, and one amber accent (`#e5a93c`).
- NO gradients on UI surfaces. NO glassmorphism/blur/translucency panels.
- NO stock icons, NO emoji in UI, NO three-card feature grids, NO marketing
  cards, NO dashboard/chart chrome.
- Focus ring is `2px solid var(--color-accent)` with `2px` offset.
- Hit regimes must be visually distinct: amber for coherent/unobserved
  (including measured hits recorded while coherent), cool light gray (`--color-text`)
  for observed/decoupled hits.

## Hardware Instrument / Optical Bench

Simulations must never look like generic website cards. They are an instrument on
a bench, inspired by Teenage Engineering hardware and Bartosz Ciechanowski's
explorables.

- **Viewport:** recessed deep obsidian panel (`--color-viewport`) framed by a
  crisp `1px solid var(--color-border)` bezel and a small radius (12px in the
  current layout). The canvas fills the bezel; the simulation scene background
  uses `--color-viewport`.
- **Control deck:** matte obsidian surface (`--color-surface`) with 1px border,
  grouped into primary configuration and secondary transport/parameters.
- **Tactile controls:**
  - Segmented switches for discrete modes (radio groups with roving tabindex,
    arrow-key navigation, `aria-checked`; disabled options use `disabled` and
    `aria-disabled`).
  - Hardware toggles with LED-style state indicators; active state uses the
    amber accent and crisp border, inactive state stays charcoal.
  - Transport buttons for Play/Pause and `Reset Plate`.
- **Precision sliders:** visible symbol, label, numeric output with unit and
  fixed decimals, custom range input, hairline rail, square/tactile thumb,
  immediate cause-and-effect output.
- **Readouts and physical annotations:**
  - Monospace dials, units, and tabular numerals; monospace stack is
    `'Geist Mono', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace`
    via `--font-mono`. Measurements/readouts use monospace and tabular numerals.
  - Canvas annotations must be tied to the actual apparatus: source, barrier and
    open slits, which-way detector hardware at each active slit, phosphor
    screen, probability curve, axis ticks, and unit-bearing labels.
  - Legends/keys must map colors to the physical regime they represent.
- **Cause-and-effect:** every control must visibly change something physical in
  the viewport and in the readout/callout immediately. No decorative controls,
  no decoration that neither explains nor controls.

## Typography and copy

- Body copy is short, concrete, and peer-level. No fluff.
- Banned words: fascinating, revolutionary, unlock, journey, delve, dive into.
- Labels state the physical model precisely: coherent/unobserved (D = 0) vs.
  measured/decoupled (D = 1), slit count and separable probability law.
- Separate "what experiments show" from "interpretations". Never imply
  consciousness causes collapse.
- Describe wavefunctions and Born-rule probabilities, never marbles or
  billiard-ball metaphors.
- Use monospace/tabular readouts for measurements, units, formulas references,
  and metadata.
- State every approximation in plain language on the page (1D model, ideal
  slits, far-field/Fraunhofer limits, schematic envelopes, fixed-propagation
  assumptions, etc.).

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

### SegmentedControl contract

- Render every discrete selector (source regime, slit count, which-way detector,
  and future selectors) through `src/components/SegmentedControl.astro`; never
  hand-roll another segmented selector or add per-instance CSS overrides.
- Equal tiles: `grid-template-columns: repeat(var(--segment-count), minmax(0, 1fr))`
  where `--segment-count` equals the option count, so the row always fills its
  container with no dead space.
- Visible inactive tiles, a lit active tile (amber LED/pip and raised surface),
  single-line labels, and optional short secondary hint or tooltip detail.
- `role="radiogroup"` with `role="radio"` buttons, roving tabindex,
  `aria-checked`, arrow-key/Home/End navigation, and visible focus. Disabled
  options use `disabled` and `aria-disabled`.
- Desktop controls are 32-36px tall; mobile/tablet controls remain at least 44px.
- Layout: on desktop (>=1024px) the stage is a two-column grid with a flexible
  viewport on the left and a 320-360px sticky control panel on the right. On
  mobile/tablet (<1024px) it collapses to one column, viewport first, controls
  below.

## Content and reference layout

- Lesson header: relative "Gallery" backlink, discipline breadcrumb, H1,
  summary.
- Stage layout: on desktop (>=1024px), two columns with the canvas viewport
  bezel on the left and the compact sticky control deck on the right; on
  mobile/tablet (<1024px), single column with the viewport first and the control
  deck below.
- Explanation section: core paradox brief with numbered points.
- Reference card: state-aware KaTeX formulas rendered at build time with
  captions, reference paragraphs, and an explicit approximations note.
- Every page keeps the same hierarchy and stable URL.

## Accessibility and responsiveness

- Mobile first. Controls and text render before any canvas simulation; canvas
  mounting is progressive and pauses when hidden or off-screen.
- Canvas has `role="img"` and a descriptive `aria-label` naming the apparatus.
- Segmented controls use proper `role="radiogroup"` / `role="radio"` semantics,
  arrow-key navigation, and focus management.
- Status/callout text uses `role="status"` and `aria-live="polite"`.
- Decorative elements are `aria-hidden="true"`.
- Respect `prefers-reduced-motion` for UI transitions; never fake physics timing
  changes for visual effect.
- Avoid horizontal overflow at narrow widths; labels may wrap but controls must
  remain usable at 360px-wide content columns.
