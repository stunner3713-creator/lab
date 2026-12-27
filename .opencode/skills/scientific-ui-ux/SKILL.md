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
- Copy the shared `.param-range` pattern from Double-Slit / Twin Paradox for
  markup, track height, thumb size, active styling, touch-action and monospace
  typography so every paradox slider looks and behaves identically.
- Never call `scrollIntoView()`, `.focus()`, or programmatic scrolling from a
  slider input/drag handler; those cause page jump-scrolling on tap.
- Keep the native range input hit area **at least 44px tall** on mobile/tablet
  (desktop rows may be compact at 32–36px). Visual thumbs may stay compact
  inside the 44px input box.
- Interactive canvases (drag-to-rotate, drag-to-scrub) may use pointer events
  and `touch-action: none`; they must clean up listeners on destroy. A
  non-interactive canvas must not trap page scrolling.
- Verify at 360px, 768px, 1280px and 1440x800.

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
- [ ] Sliders: native `<input type="range">` with the shared `.param-range`
      pattern directly under the viewport, >=44px mobile hit area,
      `touch-action: none`, no JS touch guards, no scroll jumping.
- [ ] No noisy particle clouds; math curves, wireframes, orthographic grids only.
- [ ] 360px / 768px / 1280px / 1440x800 checked, no horizontal overflow.
- [ ] `npm run check`, `npm run test`, `npm run build` pass.
