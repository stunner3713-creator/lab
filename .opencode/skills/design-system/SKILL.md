# ParaDocs Design System

Use this skill before any UI, control deck, reference card, or simulation renderer
work. Pair it with `.opencode/skills/scientific-ui-ux/SKILL.md` for sliders,
canvas interaction, touch behavior, and anti-slop render rules.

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
| `--color-border-instrument` | `#1a2026` | Low contrast viewport construction hairlines |
| `--color-text`          | `#ededed` | Primary cool light text and measured hits    |
| `--color-text-secondary`| `#9da3ae` | Supporting copy and labels                   |
| `--color-muted`         | `#636a75` | Overlines, units, caption metadata           |
| `--color-accent`        | `#e5a93c` | The single amber accent: highlights, focus, unobserved/coherent hits |
| `--color-spin-plus`     | `#38bdf8` | Positive Stern–Gerlach spin outcome channel |
| `--color-spin-minus`    | `#f59e0b` | Negative Stern–Gerlach spin outcome channel |

Rules:

- 3–4 interface colors max in use on any screen: obsidian surfaces, neutral
  charcoal borders, cool light text, and one amber accent (`#e5a93c`).
  Phosphor channel tokens: amber `--color-phosphor-amber` (`#e5a93c`), cyan
  `--color-phosphor-cyan` (`#38bdf8`), and emerald
  `--color-phosphor-emerald` (`#5fd38d`, hardware health/LED only).
  Scientific result channels may use dedicated token colors when color
  distinguishes measured outcomes; keep those colors off UI surfaces and
  controls.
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
- **Precision sliders:** render only through `src/components/DeckSlider.astro`
  with the single `.param` / `.param-range` rule set in
  `src/styles/control-deck.css` (visible symbol, label, numeric output with
  unit and fixed decimals, same track height and thumb size,
  `touch-action: none`, monospace typography), immediate cause-and-effect
  output. Never copy slider CSS into a page. Native range inputs handle touch
  drag themselves: do not attach JS touch-event guards and never call
  `scrollIntoView()` or `.focus()` from slider handlers. Keep a >=44px touch
  hit area on mobile/tablet.
- **Standard deck order:** the control deck sits directly under the simulation
  viewport, never beside it. All paradox decks are assembled from the shared
  `ControlDeck`, `EffectBanner`, `DeckSlider`, `TransportGroup`,
  `TransportButton`, `ColorKey`, and `SegmentedControl` components with
  `src/styles/control-deck.css`, in the same top-to-bottom contract:
  `.effect-banner` status callout, `.deck-setup` selectors, `.deck-params`
  canonical sliders, `.deck-secondary` transport + stage notes/key, then
  `.telemetry-bank` readouts. Controls components contain data and hooks only,
  never custom deck markup or `<style>`. The first banner is pinned above the
  controls so the page does not shift when a slider changes the regime; the
  complete contract lives in `.opencode/skills/scientific-ui-ux/SKILL.md`.
- **Anti-slop render rule:** no random noisy particle clouds. Draw pure math
  vector curves, wireframe isosurfaces, labeled axes, or clean orthographic
  projections whose marks encode explicit state.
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
- Spatial orbital density and spin state are distinct degrees of freedom unless
  a stated interaction couples them. A spin-axis overlay must be labeled as an
  overlay; rotating a view changes camera orientation, not the physical state.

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

## Instrument Layout Standard v2 (MANDATORY)

1. **Viewport is the hero:** on desktop the simulation viewport spans the full
   width of the content column and is never shrunk to make room for controls.
   Never place the viewport and controls side by side at any breakpoint.
2. **Control deck below:** controls sit directly BELOW the viewport in a compact
   control deck assembled only from the shared components and
   `src/styles/control-deck.css`: one unified 3-column desktop grid with
   full-width rows in canonical DOM order (`.effect-banner` -> `.deck-setup` ->
   `.deck-params` -> `.deck-secondary` -> `.telemetry-bank`), single column on
   mobile.
3. **Height budget:** cap the viewport with `max-height: 60vh` while keeping the
   shared aspect ratio (desktop 2.4:1 capped by
   `clamp(300px, calc(100dvh - 375px), 60vh)`, tablet 16:9, phone 1:1). At
   1440x800 and 1280x720 the viewport and complete control deck must fit on the
   first screen without scrolling. The viewport has priority over the deck.
   Top/bottom ruler ticks occupy dedicated 12px rails; canvas and instrument
   content is inset 12px so renderings never overlap the ticks.
4. **Title budget:** the page title and the one-line description must not take
   more than about 120px of height above the viewport.
5. **Compact controls:** desktop controls are 32-36px tall with short single-line
   labels and detail text in tooltips; slider rows keep label, value and slider
   in one line. Mobile touch targets are at least 44px.
6. **Shared SegmentedControl and accessibility:** every discrete selector uses the
   shared SegmentedControl; ARIA (`role="radiogroup"` / `role="radio"`,
   `aria-checked`), roving tabindex, arrow-key/Home/End keyboard navigation,
   visible focus, and WCAG AA contrast stay unchanged.
7. **Scientific card below deck:** the explanation card (takeaway, What to try,
   What you are seeing legend, collapsible details) and scientific reference
   card (kicker `Scientific card`, formulas, optional figure, collapsible model
   notes/approximations with `Observed` / `Measurement` or `Mechanisms` /
   `Interpretation` / `Source regime` or `Scope` labels, Sources) go below the
   control deck. Legend, sources, and approximations are mandatory in
   `src/lib/lesson-content.ts`.
8. **Visual QA:** check 360px, 768px, 1280x720 and 1440x800 before every commit,
   and report the viewport width and height in px and the deck's top and bottom
   positions at 1440x800. Every desktop deck must fit within the viewport height
   at 1440x800 and 1280x720. Layout work must not change the site shell, the
   physics formulas, or the canvas rendering logic.

### SegmentedControl contract

- Render every discrete selector (source regime, slit count, which-way detector,
  and future selectors) through `src/components/SegmentedControl.astro`; never
  hand-roll another segmented selector or add per-instance CSS overrides.
- Equal tiles: `grid-template-columns: repeat(var(--segment-count), minmax(0, 1fr))`
  where `--segment-count` equals the option count, so the row always fills its
  container with no dead space.
- Visible inactive tiles, a lit active tile (amber LED/pip and raised surface),
  labels that wrap instead of truncating at narrow widths, and optional short
  secondary hint or tooltip detail.
- `role="radiogroup"` with `role="radio"` buttons, roving tabindex,
  `aria-checked`, arrow-key/Home/End navigation, and visible focus. Disabled
  options use `disabled` and `aria-disabled`.
- Desktop controls are 32-36px tall; mobile/tablet controls remain at least 44px.
- Layout: follow Instrument Layout Standard v2 — full-width viewport, compact
  control deck directly beneath it (multi-column on desktop, single column on
  mobile), scientific card below the deck. Never place viewport and controls
  side by side.

## Content and reference layout

- Lesson header: relative "Gallery" backlink, discipline breadcrumb, H1,
  summary.
- Stage layout: full-width canvas viewport bezel, then the compact control deck
  directly beneath it (never side by side), then the scientific explanation and
  reference cards below the deck.
- Explanation section: core paradox brief with numbered points.
- Reference card: state-aware KaTeX formulas rendered at build time with
  captions, reference paragraphs, and an explicit approximations note. Optional
  `figure` (stored locally under `public/reference/`, with alt, caption,
  author, license, and source links) and `sources` render beneath the formulas.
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
- In-app browsers (Telegram, Instagram): no `100vh` alone (use `100dvh`/`svh`
  with fallback), mobile (<1024px) header stays in normal flow (`position:
  static`) with a fixed bottom-right "Back to top / Menu" dock hidden at the
  top of the page; desktop keeps the sticky header with heading
  `scroll-padding-top`/`scroll-margin-top` equal to the header-height variable,
  prevent horizontal overflow, and make KaTeX blocks scroll inside their
  container.
