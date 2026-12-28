# Scientific UI/UX — Hardware Instrument Standard

Use this skill together with `.opencode/skills/design-system/SKILL.md` before
building or polishing any simulation stage, control deck, canvas renderer, or
scientific readout. The instrument must feel like a laboratory bench, not a web
dashboard.

## Dark Obsidian Laboratory Palette

- Surfaces are matte obsidian and deep obsidian: `--color-bg` (`#0c0d0e`),
  `--color-surface` (`#121417`), `--color-viewport` (`#050607`), separated by
  crisp 1px charcoal borders (`--color-border`, `--color-border-strong`).
- Signal colors are **phosphor accents** used only where they encode a physical
  channel or state:
  - Amber (`--color-accent` / `--color-phosphor-amber` `#e5a93c`): primary
    accent, focus, coherent/unobserved hits, fitted or observed curves.
  - Cyan (`--color-phosphor-cyan` `#38bdf8`): secondary scientific channel
    (e.g. positive spin outcome, replacement parts).
  - Emerald (`--color-phosphor-emerald` `#5fd38d`): hardware health/LED status
    only; never a decorative UI color.
- Keep interface surfaces to obsidian, charcoal borders, cool light text, and at
  most one dominant amber accent. Do not paint UI chrome cyan or emerald.
- Read all colors from `src/styles/tokens.css` via `var(--token)` or
  `getComputedStyle(canvas)`. Never hardcode hex values in components, canvas
  renderers, or inline styles.
- No gradients on UI surfaces, no glassmorphism/blur panels, no stock icons, no
  emoji, no decorative glow. A 1px bezel and a small LED pip are enough.

## Mobile Touch Mandate

- **Sliders use native `<input type="range">` controls.** The browser owns
  touch drag behavior on iOS and Android; native range inputs drag smoothly out
  of the box.
- Never attach JavaScript touch-event hijacking to native sliders (no
  `touchstart`/`touchmove`/`pointermove` guards, no `preventDefault()` on
  slider events, no synthetic drag handlers). The shared `.param-range` rule
  sets `touch-action: none` so a horizontal drag on the thumb never scrolls the
  page on touch devices.
- Every paradox slider MUST render through `src/components/DeckSlider.astro` and
  inherit the single `.param` / `.param-range` rule set in
  `src/styles/control-deck.css` (source of truth). Never copy slider markup or
  CSS into a page controls component, and never fall back to bare native
  styling or `accent-color`; every slider must look and behave identically
  across paradoxes.
- Never call `scrollIntoView()`, `.focus()`, or programmatic scrolling from a
  slider input/drag handler; those cause page jump-scrolling on tap.
- Keep the native range input hit area **at least 44px tall** on mobile/tablet
  (desktop rows may be compact at 32–36px). Visual thumbs may stay compact
  inside the 44px input box.
- Interactive canvases (drag-to-rotate, drag-to-scrub) may use pointer events
  and `touch-action: none`; they must clean up listeners on destroy. A
  non-interactive canvas must not trap page scrolling.
- Verify at 360px, 768px, 1280px and 1440x800.

## Standard Slider (Canonical Pattern — Mandatory)

Markup (emitted only by `src/components/DeckSlider.astro`): `<label class="param">`
with, in order: `.param-head` (`.param-symbol` + `.param-name`),
`<output class="param-output">`, native `<input class="param-range" type="range">`,
optional badge slot, `.param-range-scale` (min/max endpoints), optional
`.param-hint`. Keep `data-*` hooks used by the client.

```html
<label class="param" data-param-row="key" title="Label — hint — Range min–max unit">
  <span class="param-head">
    <span class="param-symbol">x</span>
    <span class="param-name">Label</span>
  </span>
  <output class="param-output" data-param-output="key" for="param-key">0.0 unit</output>
  <input
    id="param-key"
    class="param-range"
    type="range"
    data-param="key"
    data-unit="unit"
    data-decimals="1"
    min="0"
    max="10"
    step="0.1"
    value="1"
    aria-label="Label (unit)"
  />
  <span class="param-range-scale" aria-hidden="true">
    <span>0.0</span>
    <span>10.0 unit</span>
  </span>
  <span class="param-hint">Plain-language hint shown on mobile.</span>
</label>
```

The single shared rule lives in `src/styles/control-deck.css` (excerpt below;
never duplicate it in components):

```css
.param {
  display: grid;
  grid-template-columns: 5.1rem auto minmax(0, 1fr);
  align-items: center;
  column-gap: 0.4rem;
  row-gap: 0.16rem;
  min-width: 0;
}

.param:has(input:disabled) {
  opacity: 0.45;
}

.param-head {
  display: inline-flex;
  align-items: baseline;
  gap: 0.26rem;
  min-width: 0;
  overflow: hidden;
}

.param-symbol {
  flex: 0 0 auto;
  font-family: var(--font-mono);
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--color-accent);
}

.param-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.66rem;
  color: var(--color-text-secondary);
}

.param-output {
  padding: 0.06rem 0.32rem;
  font-family: var(--font-mono);
  font-size: 0.62rem;
  color: var(--color-text);
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-radius: 4px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.param-range {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 44px;
  margin: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
  touch-action: none;
}

.param-range::-webkit-slider-runnable-track {
  height: 4px;
  background: var(--color-border);
  border: 1px solid var(--color-border-strong);
  border-radius: 999px;
}

.param-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 1.1rem;
  height: 1.1rem;
  margin-top: -0.45rem;
  border: 1px solid var(--color-bg);
  border-radius: 3px;
  background: var(--color-text-secondary);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--color-text) 70%, transparent),
    inset 0 -1px 0 color-mix(in srgb, var(--color-bg) 70%, transparent),
    0 1px 2px rgba(0, 0, 0, 0.65);
  cursor: grab;
}

.param-range:active::-webkit-slider-thumb {
  background: var(--color-text);
  cursor: grabbing;
}

.param-range::-moz-range-track {
  height: 4px;
  background: var(--color-border);
  border: 1px solid var(--color-border-strong);
  border-radius: 999px;
}

.param-range::-moz-range-thumb {
  width: 1.1rem;
  height: 1.1rem;
  border: 1px solid var(--color-bg);
  border-radius: 3px;
  background: var(--color-text-secondary);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--color-text) 70%, transparent),
    inset 0 -1px 0 color-mix(in srgb, var(--color-bg) 70%, transparent),
    0 1px 2px rgba(0, 0, 0, 0.65);
  cursor: grab;
}

.param-range:active::-moz-range-thumb {
  background: var(--color-text);
  cursor: grabbing;
}

.param-range:disabled {
  cursor: not-allowed;
}

.param-range-scale {
  grid-column: 1 / -1;
  display: flex;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: 0.56rem;
  letter-spacing: 0.02em;
  color: var(--color-text-secondary);
  font-variant-numeric: tabular-nums;
}

.param-hint {
  grid-column: 1 / -1;
  font-size: 0.64rem;
  line-height: 1.35;
  color: var(--color-text-secondary);
}
```

Desktop (`min-width: 1024px`): `.param` becomes
`grid-template-columns: 4.6rem auto minmax(0, 1fr); min-height: 2.15rem;
column-gap: 0.35rem; row-gap: 0;`; `.param-range` height becomes `2rem`;
`.param-range-scale` and `.param-hint` are hidden (details live in the `title`
tooltip). Narrow containers (`@container (max-width: 340px)` / `280px`) follow
the DoubleSlit breakpoints so the slider row never overflows.

## Standardized Paradox Page Layout (Mandatory)

Every available paradox page renders through `src/layouts/SimulationLayout.astro`
in the same vertical order. Do not add page-specific layout overrides
(`ship-of-theseus-frame`, `ship-of-theseus-body`, etc.) in the layout; keep
experiment-specific variation inside the stage or controls components.

1. **Experiment header:** relative `Gallery` backlink, discipline/category
   breadcrumb, H1, and one-line summary. At 1440x800 this stays within ~120px
   above the viewport.
2. **Stage viewport:** the shared `.stage-frame` — full content width, 1px
   bezel, 12px radius, centered, with shared responsive aspect ratios:
   desktop (`>=1024px`) 2.4:1 capped by
   `clamp(300px, calc(100dvh - 375px), 60vh)`, tablet (`640–1023px`) 16:9
   capped at `60vh`, phone (`<640px`) 1:1 capped at `60svh`. At 1440x800 and
   1280x720 the complete control deck below the viewport must fit on the first
   screen without scrolling. Every stage uses the same instrument chassis:
   - `.hardware-bar` with LED status, `INSTRUMENT // … v1.0` id, and live
     hardware readouts (active settings/units);
   - `.viewport` in deep obsidian containing the canvas/instrument plus
     dedicated 12px top and bottom ruler tick rails. The canvas or instrument
     is inset `12px 0` with `height: calc(100% - 24px)` so no renderer label,
     panel, or axis can overlap the ticks. Do not remove the rails; adapt the
     renderer inside the safe area instead.
   Stage-specific aspect overrides are not allowed; canvas rendering logic
   stays independent of the deck and adapts inside the shared viewport.
3. **Control deck directly below the viewport** (`.stage-controls`, never side
   by side). Every paradox renders the deck through the shared components
   (`ControlDeck`, `EffectBanner`, `DeckSlider`, `TransportGroup`,
   `TransportButton`, `ColorKey`, `SegmentedControl`) and
   `src/styles/control-deck.css`, with the same structure and DOM order (also
   the mobile stack order):
   1. `.effect-banner` (LED + regime tag + plain-language state text, `role="status"`)
   2. `.deck-setup` — setup selectors (segmented controls / species / source /
      configuration, optional hardware toggle or detector status)
   3. `.deck-params` — canonical Standard Sliders (when the experiment has
      numeric parameters)
   4. `.deck-secondary` — transport/action buttons, precession or signal
      toggles, live stage readout, color key, assumptions
   5. `.telemetry-bank` — live telemetry/readout bank (Ship uses the same
      three-cell readout row for its identity comparison)
   Omit a section only when the experiment has no data for it. Desktop uses one
   unified 3-column grid with full-width rows in that order and compact spacing
   (32–36px controls, labels/output/slider on one line, single-line telemetry
   with ellipsis where needed, compact total height so each deck fits under
   `clamp(300px, calc(100dvh - 375px), 60vh)` at 1280x720 and 1440x800); mobile
   stacks single-column with >=44px touch targets. Per-paradox controls supply
   data, labels, and client hooks only; never per-page deck `<style>` blocks.
   Same kinds of information therefore always share a location (status top,
   controls middle, telemetry bottom).
4. **Explanation card** (`.explanation`): takeaway, "What to try", "What you
   are seeing", then collapsible details. Always above the reference card.
5. **Scientific reference card** (`.reference`): kicker, heading, state-aware
   KaTeX formulas, optional figure, model notes/approximations, sources.

All paradox controls share the canonical typography, borders, `.effect-banner`,
`.transport-btn`, `.param` and `.param-range` treatments. Size/formatting
details may differ only where the physics demands it (units, decimals, number
of parameters, extra key or telemetry cell); do not invent a new deck skin.

## Anti-Slop Render Rule

- **No random noisy particle clouds, random dot fields, or decorative
  confetti.** They carry no physical meaning and look like generic web effects.
- Prefer mathematically defined visuals:
  - pure math vector curves and analytic probability envelopes sampled from the
    model;
  - wireframe isosurfaces, contour lines, or explicit lattice/grid states;
  - clean orthographic projections and labeled axes (log axes, unit ticks,
    apparatus annotations);
  - schematic tissue/cell grids whose state maps to explicit counts.
- Every drawn mark must encode state or apparatus geometry. Remove anything that
  neither explains nor controls.
- Animate only the physics (fixed clock/cadence per model) and respect
  `prefers-reduced-motion`.
- Separate measured/observed channels from naive/coherent/reference channels by
  shape and color, and key them next to the viewport.

## Scientific Integrity in UI

- Labels state the physical model precisely (e.g. "TP53 Tumor-Suppressor Gene
  Copies", coherent vs. measured, haploid copies vs. alleles).
- Show units and significant digits in monospace tabular numerals.
- State approximations in plain language on the page and keep interpretations
  separate from measured data.
- Every control must produce an immediate, visible cause-and-effect change in
  the viewport and readout.

## Quick Checklist

- [ ] Obsidian surfaces + crisp 1px borders, amber/cyan/emerald only as phosphor
      channels, all colors from tokens.
- [ ] Sliders: canonical Standard Slider pattern (`label.param` +
      `.param-range`), directly under the viewport, 32px desktop / >=44px
      mobile hit area, `touch-action: none`, no JS touch guards, no scroll
      jumping, no `accent-color` fallback.
- [ ] No noisy particle clouds; math curves, wireframes, orthographic grids only.
- [ ] 360px / 768px / 1280px / 1440x800 checked, no horizontal overflow.
- [ ] `npm run check`, `npm run test`, `npm run build` pass.
