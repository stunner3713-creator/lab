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

- **Every interactive slider and custom drag knob must set `touch-action: none`**
  so horizontal dragging does not turn into vertical page scroll.
- Every range input, slider thumb track, and custom drag handle must expose a
  touch hit area of **at least 44px** (height for horizontal sliders, width and
  height for knobs). Visual thumbs may stay compact inside a 44px input box.
- Any JS drag/touch handler on a slider, knob, or interactive canvas must:
  - treat horizontal drags as control input and call `preventDefault()` on
    `touchmove` when horizontal motion dominates (use a non-passive listener
    only for that move handler);
  - never call `preventDefault()` on `touchstart`, so native range semantics and
    keyboard focus still work;
  - clean up listeners on destroy.
- Interactive canvases (drag-to-rotate, drag-to-scrub) also use
  `touch-action: none` and capture/ignore pointer movement appropriately. A
  non-interactive canvas must not trap page scrolling.
- Keep controls compact on desktop (32–36px rows) while preserving >=44px touch
  targets on mobile/tablet. Verify at 360px, 768px, 1280px and 1440x800.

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
- [ ] Sliders/knobs: `touch-action: none`, >=44px hit area, horizontal drag
      guard against vertical scroll.
- [ ] No noisy particle clouds; math curves, wireframes, orthographic grids only.
- [ ] 360px / 768px / 1280px / 1440x800 checked, no horizontal overflow.
- [ ] `npm run check`, `npm run test`, `npm run build` pass.
