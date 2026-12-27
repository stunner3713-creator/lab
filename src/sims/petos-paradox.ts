import {
  formatCellCount,
  formatProbability,
  superscript,
} from '../data/petos-paradox';
import { createLayoutRetry } from '../lib/canvas-stage';
import type {
  PetosControlState,
  PetosParadoxController,
} from '../lib/petos-paradox-client';
import type { PetosParadoxRunState } from '../lib/petos-paradox-state';
import {
  ARMITAGE_DOLL_STAGES,
  BASELINE_K,
  PETOS_SPECIES,
  apoptosisProbability,
  armitageDollProbability,
  naiveRisk,
  observedRisk,
  presetObservedRisk,
  speciesPreset,
  type SpeciesPreset,
} from '../physics/petos-paradox';
import { TissueField } from '../physics/petos-tissue';

const TAU = Math.PI * 2;
/** Fixed visual pace of one schematic tissue cycle, in seconds. */
const CYCLE_INTERVAL = 0.55;
const FLASH_DECAY = 3.4;
const GRID_SIDE = { cols: 14, rows: 14 } as const;
const GRID_STACK = { cols: 24, rows: 4 } as const;
const X_MIN = 10;
const X_MAX = 18;
const Y_MIN = -12;
const Y_MAX = 0;

interface Palette {
  viewport: string;
  bg: string;
  surface: string;
  surfaceRaised: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  muted: string;
  accent: string;
  fontMono: string;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface BenchLayout {
  x: number;
  y: number;
  w: number;
  h: number;
  plot: Rect;
  headerY: number;
  titleSize: number;
  labelSize: number;
  tickSize: number;
  legendSize: number;
  yLabelW: number;
}

interface TissueLayout {
  x: number;
  y: number;
  w: number;
  h: number;
  grid: Rect;
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  gap: number;
  headerY: number;
  titleSize: number;
  legendSize: number;
  showStatus: boolean;
  statusSize: number;
  statusY: number;
}

interface Scene {
  width: number;
  height: number;
  sideBySide: boolean;
  stackedCompact: boolean;
  bench: BenchLayout;
  tissue: TissueLayout;
}

export interface PetosParadoxStageHandle {
  destroy(): void;
  refresh(): void;
}

function noopHandle(): PetosParadoxStageHandle {
  return { destroy() {}, refresh() {} };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rectWidth: number,
  rectHeight: number,
  radius: number,
): void {
  const r = Math.min(radius, rectWidth / 2, rectHeight / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + rectWidth - r, y);
  ctx.quadraticCurveTo(x + rectWidth, y, x + rectWidth, y + r);
  ctx.lineTo(x + rectWidth, y + rectHeight - r);
  ctx.quadraticCurveTo(
    x + rectWidth,
    y + rectHeight,
    x + rectWidth - r,
    y + rectHeight,
  );
  ctx.lineTo(x + r, y + rectHeight);
  ctx.quadraticCurveTo(x, y + rectHeight, x, y + rectHeight - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function computeScene(width: number, height: number): Scene {
  if (width >= 680) {
    const large = width >= 900;
    const pad = large ? 12 : 8;
    const gap = large ? 12 : 8;
    const benchX = pad;
    const benchY = pad;
    const benchW = Math.round((width - pad * 2 - gap) * 0.585);
    const benchH = height - pad * 2;
    const tissueX = benchX + benchW + gap;
    const tissueY = pad;
    const tissueW = width - pad - tissueX;
    const tissueH = benchH;

    const titleSize = large ? 12 : 10;
    const labelSize = large ? 11 : 9.5;
    const tickSize = large ? 10 : 8.5;
    const legendSize = large ? 10 : 8.5;
    const headerH = large ? 20 : 16;
    const axisTitleH = titleSize + 3;
    const yLabelW = large ? 42 : 34;
    const bottom = tickSize + titleSize + 9;
    const plot: Rect = {
      x: benchX + yLabelW,
      y: benchY + headerH + axisTitleH,
      w: benchW - yLabelW - 8,
      h: benchH - headerH - axisTitleH - bottom,
    };
    const bench: BenchLayout = {
      x: benchX,
      y: benchY,
      w: benchW,
      h: benchH,
      plot,
      headerY: benchY + headerH * 0.5,
      titleSize,
      labelSize,
      tickSize,
      legendSize,
      yLabelW,
    };

    const tissueTitleSize = large ? 12 : 10;
    const tissueLegendSize = large ? 10 : 8.5;
    const tissueHeaderH = large ? 38 : 32;
    const gridPad = large ? 10 : 7;
    const statusH = large ? 22 : 16;
    const grid: Rect = {
      x: tissueX + gridPad,
      y: tissueY + tissueHeaderH,
      w: tissueW - gridPad * 2,
      h: tissueH - tissueHeaderH - statusH - gridPad * 0.5,
    };
    const cellW = grid.w / GRID_SIDE.cols;
    const cellH = grid.h / GRID_SIDE.rows;
    const tissue: TissueLayout = {
      x: tissueX,
      y: tissueY,
      w: tissueW,
      h: tissueH,
      grid,
      cols: GRID_SIDE.cols,
      rows: GRID_SIDE.rows,
      cellW,
      cellH,
      gap: Math.min(cellW, cellH) * 0.14,
      headerY: tissueY + tissueHeaderH * 0.5,
      titleSize: tissueTitleSize,
      legendSize: tissueLegendSize,
      showStatus: true,
      statusSize: large ? 11 : 9,
      statusY: tissueY + tissueH - (large ? 10 : 8),
    };
    return {
      width,
      height,
      sideBySide: true,
      stackedCompact: !large,
      bench,
      tissue,
    };
  }

  const pad = 7;
  const headerH = 16;
  const gapY = 4;
  const benchH = Math.round((height - pad * 2 - gapY) * 0.6);
  const benchX = pad;
  const benchY = pad;
  const benchW = width - pad * 2;
  const tissueY = benchY + benchH + gapY;
  const tissueX = pad;
  const tissueW = width - pad * 2;
  const tissueH = height - tissueY - pad;

  const titleSize = 8.5;
  const labelSize = 7.4;
  const tickSize = 7;
  const legendSize = 7;
  const axisTitleH = 10;
  const yLabelW = 28;
  const bottom = tickSize + titleSize + 6;
  // Keep a clear row between the panel header and the y-axis title on compact
  // canvases; otherwise the two 8.5px labels overlap at phone widths.
  const plotY = benchY + headerH + 4 + axisTitleH;
  const plot: Rect = {
    x: benchX + yLabelW,
    y: plotY,
    w: benchW - yLabelW - 5,
    h: benchH - (plotY - benchY) - bottom,
  };
  const bench: BenchLayout = {
    x: benchX,
    y: benchY,
    w: benchW,
    h: benchH,
    plot,
    headerY: benchY + headerH * 0.55,
    titleSize,
    labelSize,
    tickSize,
    legendSize,
    yLabelW,
  };

  const tissueHeaderH = 14;
  const gridPad = 5;
  const grid: Rect = {
    x: tissueX + gridPad,
    y: tissueY + tissueHeaderH,
    w: tissueW - gridPad * 2,
    h: tissueH - tissueHeaderH - 4,
  };
  const cellW = grid.w / GRID_STACK.cols;
  const cellH = grid.h / GRID_STACK.rows;
  const tissue: TissueLayout = {
    x: tissueX,
    y: tissueY,
    w: tissueW,
    h: tissueH,
    grid,
    cols: GRID_STACK.cols,
    rows: GRID_STACK.rows,
    cellW,
    cellH,
    gap: Math.min(cellW, cellH) * 0.16,
    headerY: tissueY + tissueHeaderH * 0.58,
    titleSize: 7.6,
    legendSize: 7,
    showStatus: false,
    statusSize: 7,
    statusY: tissueY + tissueH - 2,
  };
  return {
    width,
    height,
    sideBySide: false,
    stackedCompact: true,
    bench,
    tissue,
  };
}

function readPalette(canvas: HTMLCanvasElement): Palette | null {
  const styles = getComputedStyle(canvas);
  const accent = styles.getPropertyValue('--color-accent').trim();
  const bg = styles.getPropertyValue('--color-bg').trim();
  if (!accent || !bg) return null;
  return {
    viewport: styles.getPropertyValue('--color-viewport').trim() || bg,
    bg,
    surface: styles.getPropertyValue('--color-surface').trim() || bg,
    surfaceRaised:
      styles.getPropertyValue('--color-surface-raised').trim() || bg,
    border: styles.getPropertyValue('--color-border').trim() || accent,
    borderStrong:
      styles.getPropertyValue('--color-border-strong').trim() || accent,
    text: styles.getPropertyValue('--color-text').trim() || accent,
    textSecondary:
      styles.getPropertyValue('--color-text-secondary').trim() || accent,
    muted: styles.getPropertyValue('--color-muted').trim() || accent,
    accent,
    fontMono:
      styles.getPropertyValue('--font-mono').trim() ||
      'ui-monospace, SFMono-Regular, Menlo, monospace',
  };
}

function tickPow10(exp: number): string {
  return exp === 0 ? '1' : `10${superscript(exp)}`;
}

/**
 * Canvas renderer for Peto's paradox. The left/top bench is a log-log plot of
 * lifetime cancer probability against total cell count for mouse, human,
 * elephant and blue whale (naive vs observed risk). The right/bottom view is
 * a tissue lattice of the five-hit Armitage-Doll process with p53-dependent
 * apoptotic clearance.
 */
export function mountPetosParadoxStage(
  canvas: HTMLCanvasElement,
  controller: PetosParadoxController,
): PetosParadoxStageHandle {
  const maybeContext = canvas.getContext('2d', { alpha: false });
  if (!maybeContext) return noopHandle();
  const ctx: CanvasRenderingContext2D = maybeContext;

  const baseLayer = document.createElement('canvas');
  const maybeBaseCtx = baseLayer.getContext('2d', { alpha: false });
  if (!maybeBaseCtx) return noopHandle();

  const palette = readPalette(canvas);
  if (!palette) return noopHandle();

  let runState: PetosParadoxRunState = controller.getRunState();
  let controls: PetosControlState = controller.getControls();
  let width = 1;
  let height = 1;
  let dpr = 1;
  let scene: Scene = computeScene(1, 1);
  let tissue = new TissueField(GRID_STACK.cols, GRID_STACK.rows);
  let flashDivision = new Float32Array(tissue.size);
  let flashDamage = new Float32Array(tissue.size);
  let flashApoptosis = new Float32Array(tissue.size);
  let accumulator = 0;
  let rafId = 0;
  let lastFrame = 0;
  let running = false;
  let baseReady = false;
  let visible = true;

  function mono(weight: number, size: number): string {
    return `${weight} ${size}px ${palette!.fontMono}`;
  }

  function observedFor(species: SpeciesPreset): number {
    return species.id === runState.species
      ? observedRisk(species, runState.copies, runState.rate)
      : presetObservedRisk(species);
  }

  function xForLogCells(logCells: number): number {
    const { plot } = scene.bench;
    return plot.x + ((logCells - X_MIN) / (X_MAX - X_MIN)) * plot.w;
  }

  function yForLogRisk(logRisk: number): number {
    const { plot } = scene.bench;
    // Keep saturated points just inside the plot frame instead of on the edge.
    const fraction = clamp(-logRisk / (Y_MAX - Y_MIN), 0.014, 0.986);
    return plot.y + fraction * plot.h;
  }

  function buildTelemetry() {
    const counts = tissue.counts();
    return {
      latticeCells: tissue.size,
      liveCells: tissue.size,
      mutatedCells: counts.damaged,
      transformedCells: counts.transformed,
      hits: tissue.damageEvents,
      cleared: tissue.clearedEvents,
      exposures: tissue.surveillanceExposures,
      cycles: tissue.cycles,
    };
  }

  function publishTelemetry(): void {
    controller.publishTelemetry(buildTelemetry());
    updateAria();
  }

  function updateAria(): void {
    const species = speciesPreset(runState.species);
    const naive = naiveRisk(species);
    const observed = observedRisk(species, runState.copies, runState.rate);
    const counts = tissue.counts();
    canvas.setAttribute(
      'aria-label',
      `Peto's paradox instrument for ${species.label}: ${formatCellCount(species.cells)} cells, ${species.lifespanYears} years, ${runState.copies} TP53 ${runState.copies === 1 ? 'copy' : 'copies'}, mutation multiplier ${runState.rate.toFixed(2)}. Log-log benchmark: naive lifetime cancer risk ${formatProbability(naive)} versus modeled observed risk ${formatProbability(observed)}. Tissue lattice: ${counts.damaged} damaged cells, ${counts.transformed} transformed cells, ${tissue.clearedEvents} apoptotic clearances over ${tissue.cycles} cycles; per-cycle clearance probability ${(apoptosisProbability(runState.copies) * 100).toFixed(1)}%.`,
    );
  }

  function allocateFlashes(): void {
    flashDivision = new Float32Array(tissue.size);
    flashDamage = new Float32Array(tissue.size);
    flashApoptosis = new Float32Array(tissue.size);
  }

  function resetTissue(): void {
    tissue.reset();
    flashDivision.fill(0);
    flashDamage.fill(0);
    flashApoptosis.fill(0);
    accumulator = 0;
    publishTelemetry();
  }

  function rebuildTissue(cols: number, rows: number): void {
    tissue = new TissueField(cols, rows);
    allocateFlashes();
    accumulator = 0;
    publishTelemetry();
  }

  // -------------------------------------------------------------------------
  // Static base layer: benchmark chart + panel headers
  // -------------------------------------------------------------------------

  function knockoutText(
    target: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    align: CanvasTextAlign,
    color: string,
    font: string,
    background: string,
  ): void {
    target.font = font;
    const metrics = target.measureText(text);
    const ascent = metrics.actualBoundingBoxAscent || 0.8 * parseFloat(font.match(/([\d.]+)px/)?.[1] ?? '10');
    const descent = metrics.actualBoundingBoxDescent || 0.25 * parseFloat(font.match(/([\d.]+)px/)?.[1] ?? '10');
    const padX = 2.5;
    const left =
      align === 'right'
        ? x - metrics.width - padX
        : align === 'center'
          ? x - metrics.width / 2 - padX
          : x - padX;
    target.fillStyle = background;
    target.globalAlpha = 0.86;
    target.fillRect(left, y - ascent - 1, metrics.width + padX * 2, ascent + descent + 2);
    target.globalAlpha = 1;
    target.textAlign = align;
    target.fillStyle = color;
    target.fillText(text, x, y);
  }

  function drawBenchBase(target: CanvasRenderingContext2D): void {
    const b = scene.bench;
    const { plot } = b;
    const compact = scene.stackedCompact;
    target.save();
    target.textBaseline = 'middle';
    target.lineJoin = 'round';

    // Panel header + legend key.
    target.textAlign = 'left';
    target.font = mono(700, b.titleSize);
    target.fillStyle = palette!.accent;
    target.fillText(
      compact ? 'A · LOG-LOG BENCHMARK' : 'A · LOG-LOG BENCHMARK · LIFETIME RISK vs CELLS',
      b.x,
      b.headerY,
    );
    target.textAlign = 'right';
    target.font = mono(500, b.legendSize);
    target.fillStyle = palette!.muted;
    target.fillText(
      compact ? '○ naive · ● observed' : '○ naive · ● observed',
      b.x + b.w,
      b.headerY,
    );

    // Axis titles.
    target.textAlign = 'left';
    target.font = mono(600, b.titleSize);
    target.fillStyle = palette!.textSecondary;
    target.fillText(
      compact ? 'RISK P (log₁₀)' : 'LIFETIME RISK P (log₁₀)',
      b.x,
      plot.y - b.titleSize * 0.85,
    );

    // Grid lines and tick labels.
    target.lineWidth = 1;
    const yTicks = [0, -3, -6, -9, -12];
    target.font = mono(500, b.tickSize);
    for (const logRisk of yTicks) {
      const y = yForLogRisk(logRisk);
      target.strokeStyle =
        logRisk === 0 || logRisk === -12 ? palette!.borderStrong : palette!.border;
      target.beginPath();
      target.moveTo(plot.x, y);
      target.lineTo(plot.x + plot.w, y);
      target.stroke();
      target.textAlign = 'right';
      target.fillStyle = palette!.textSecondary;
      target.fillText(tickPow10(logRisk), plot.x - (compact ? 3 : 5), y);
    }
    const xTicks = [10, 12, 14, 16, 18];
    for (const logCells of xTicks) {
      const x = xForLogCells(logCells);
      target.strokeStyle = palette!.border;
      target.beginPath();
      target.moveTo(x, plot.y);
      target.lineTo(x, plot.y + plot.h);
      target.stroke();
      target.textAlign = 'center';
      target.fillStyle = palette!.textSecondary;
      target.fillText(tickPow10(logCells), x, plot.y + plot.h + b.tickSize * 0.95);
    }
    target.textAlign = 'center';
    target.font = mono(600, b.titleSize);
    target.fillStyle = palette!.textSecondary;
    target.fillText(
      compact ? 'TOTAL CELLS N (log₁₀)' : 'TOTAL CELLS N (log₁₀)',
      plot.x + plot.w / 2,
      plot.y + plot.h + b.tickSize * 0.95 + b.titleSize * 1.25,
    );

    // Naive scaling curve at the selected species' lifespan.
    const lifespan = speciesPreset(runState.species).lifespanYears;
    target.save();
    target.beginPath();
    target.rect(plot.x, plot.y - 1, plot.w, plot.h + 2);
    target.clip();
    target.strokeStyle = palette!.textSecondary;
    target.globalAlpha = 0.72;
    target.lineWidth = 1.25;
    target.setLineDash([4, 4]);
    target.beginPath();
    let started = false;
    let curveLabel: { x: number; y: number } | null = null;
    const samples = 96;
    for (let i = 0; i <= samples; i += 1) {
      const logCells = X_MIN + (i / samples) * (X_MAX - X_MIN);
      const cells = 10 ** logCells;
      const p = armitageDollProbability(BASELINE_K, cells, lifespan);
      const logRisk = Math.log10(Math.max(p, 1e-300));
      if (!Number.isFinite(logRisk) || logRisk < Y_MIN - 0.4) {
        started = false;
        continue;
      }
      const x = xForLogCells(logCells);
      const y = yForLogRisk(Math.max(logRisk, Y_MIN));
      if (!started) {
        target.moveTo(x, y);
        started = true;
      } else {
        target.lineTo(x, y);
      }
      if (curveLabel === null && logCells >= 11.2) {
        curveLabel = { x, y };
      }
    }
    target.stroke();
    target.setLineDash([]);
    target.restore();

    if (curveLabel) {
      const labelY = clamp(
        curveLabel.y + b.tickSize * 1.15,
        plot.y + b.tickSize,
        plot.y + plot.h - b.tickSize,
      );
      const labelX = clamp(
        curveLabel.x + 4,
        plot.x + 4,
        plot.x + plot.w - 110,
      );
      knockoutText(
        target,
        compact
          ? `naive · t = ${lifespan} yr`
          : `naive scaling · 1 copy · t = ${lifespan} yr`,
        labelX,
        labelY,
        'left',
        palette!.textSecondary,
        mono(500, b.legendSize),
        palette!.viewport,
      );
    }

    // Connectors from naive to observed risk for each species.
    const points = PETOS_SPECIES.map((species) => {
      const naive = naiveRisk(species);
      const observed = observedFor(species);
      const x = xForLogCells(Math.log10(species.cells));
      return {
        species,
        x,
        naiveY: yForLogRisk(Math.log10(Math.max(naive, 10 ** Y_MIN))),
        observedY: yForLogRisk(Math.log10(Math.max(observed, 10 ** Y_MIN))),
        selected: species.id === runState.species,
      };
    });

    target.save();
    target.strokeStyle = palette!.accent;
    target.globalAlpha = 0.55;
    target.lineWidth = 1;
    target.setLineDash([2, 3]);
    for (const point of points) {
      if (Math.abs(point.naiveY - point.observedY) < 1.5) continue;
      target.beginPath();
      target.moveTo(point.x, point.naiveY);
      target.lineTo(point.x, point.observedY);
      target.stroke();
    }
    target.restore();

    // Naive hollow markers.
    for (const point of points) {
      const radius = b.labelSize >= 10 ? 3.6 : 2.9;
      target.beginPath();
      target.arc(point.x, point.naiveY, radius, 0, TAU);
      target.fillStyle = palette!.viewport;
      target.fill();
      target.strokeStyle = palette!.textSecondary;
      target.lineWidth = 1.25;
      target.stroke();
    }

    // Observed amber markers.
    for (const point of points) {
      const radius = point.selected
        ? b.labelSize >= 10
          ? 5.4
          : 4.2
        : b.labelSize >= 10
          ? 4.1
          : 3.2;
      if (point.selected) {
        target.beginPath();
        target.arc(point.x, point.observedY, radius + (compact ? 3.2 : 4.2), 0, TAU);
        target.strokeStyle = palette!.accent;
        target.globalAlpha = 0.5;
        target.lineWidth = 1;
        target.stroke();
        target.globalAlpha = 1;
      }
      target.beginPath();
      target.arc(point.x, point.observedY, radius, 0, TAU);
      target.fillStyle = palette!.accent;
      target.fill();
      target.strokeStyle = palette!.viewport;
      target.lineWidth = 1.2;
      target.stroke();
    }

    // Species labels beside the observed markers.
    for (const point of points) {
      const mouse = point.species.id === 'mouse';
      const align: CanvasTextAlign = mouse ? 'left' : 'right';
      const dx = mouse ? (compact ? 6 : 8) : compact ? -6 : -8;
      const dy = mouse ? (compact ? 10 : 12) : 1;
      const labelX = point.x + dx;
      const labelY = clamp(
        point.observedY + dy,
        plot.y + b.labelSize * 0.75,
        plot.y + plot.h - b.labelSize * 0.55,
      );
      knockoutText(
        target,
        point.species.plotLabel,
        labelX,
        labelY,
        align,
        point.selected ? palette!.accent : palette!.textSecondary,
        mono(point.selected ? 700 : 600, b.labelSize),
        palette!.viewport,
      );
    }

    target.restore();
  }

  function drawTissueBase(target: CanvasRenderingContext2D): void {
    const s = scene.tissue;
    const compact = !scene.sideBySide;
    target.save();
    target.textBaseline = 'middle';
    target.textAlign = 'left';
    target.font = mono(700, s.titleSize);
    target.fillStyle = palette!.accent;
    target.fillText(
      'B · TISSUE MICRO-ENVIRONMENT',
      s.x,
      s.headerY,
    );
    target.textAlign = 'left';
    target.font = mono(500, s.legendSize);
    target.fillStyle = palette!.muted;
    if (!compact) {
      target.fillText('5-HIT PROGRESSION · p53 APOPTOSIS', s.x, s.headerY + s.titleSize + 2);
    }
    target.restore();
  }

  function buildBase(): void {
    baseLayer.width = canvas.width;
    baseLayer.height = canvas.height;
    const target: CanvasRenderingContext2D = maybeBaseCtx!;
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.globalAlpha = 1;
    target.fillStyle = palette!.viewport;
    target.fillRect(0, 0, baseLayer.width, baseLayer.height);
    target.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Divider between the two linked views.
    const compact = !scene.sideBySide;
    target.strokeStyle = palette!.border;
    target.lineWidth = 1;
    target.beginPath();
    if (compact) {
      const y = scene.tissue.y - 2;
      target.moveTo(scene.tissue.x, y);
      target.lineTo(scene.tissue.x + scene.tissue.w, y);
    } else {
      const x = scene.tissue.x - 6;
      target.moveTo(x, scene.tissue.y);
      target.lineTo(x, scene.tissue.y + scene.tissue.h);
    }
    target.stroke();

    drawBenchBase(target);
    drawTissueBase(target);
    baseReady = true;
  }

  // -------------------------------------------------------------------------
  // Overlay: live tissue lattice, flashes, and status line
  // -------------------------------------------------------------------------

  function drawTissueOverlay(target: CanvasRenderingContext2D): void {
    const s = scene.tissue;
    const { grid, cols, cellW, cellH, gap } = s;
    const stages = ARMITAGE_DOLL_STAGES;
    const radius = Math.min(3.2, cellW * 0.22);

    target.save();
    for (let index = 0; index < tissue.size; index += 1) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = grid.x + col * cellW + gap / 2;
      const y = grid.y + row * cellH + gap / 2;
      const w = cellW - gap;
      const h = cellH - gap;
      const hits = tissue.hits[index]!;

      if (hits === 0) {
        roundedRectPath(target, x, y, w, h, radius);
        target.fillStyle = palette!.surface;
        target.fill();
        target.strokeStyle = palette!.border;
        target.lineWidth = 1;
        target.stroke();
      } else if (hits < stages) {
        roundedRectPath(target, x, y, w, h, radius);
        target.fillStyle = palette!.accent;
        target.globalAlpha = 0.1 + 0.15 * hits;
        target.fill();
        target.globalAlpha = 1;
        target.strokeStyle = palette!.accent;
        target.lineWidth = 1;
        target.stroke();

        // One pip per accumulated hit (1..4) along the bottom of the cell.
        const pipRadius = Math.max(0.7, Math.min(1.25, w * 0.06));
        const spacing = pipRadius * 2.7;
        const startX = x + w / 2 - ((hits - 1) * spacing) / 2;
        const pipY = y + h - Math.max(2.4, h * 0.2);
        target.fillStyle = palette!.accent;
        for (let hit = 0; hit < hits; hit += 1) {
          target.beginPath();
          target.arc(startX + hit * spacing, pipY, pipRadius, 0, TAU);
          target.fill();
        }
      } else {
        roundedRectPath(target, x, y, w, h, radius);
        target.fillStyle = palette!.accent;
        target.fill();
        target.strokeStyle = palette!.accent;
        target.lineWidth = 1;
        target.stroke();
        // Dark core marks a transformed cell that persists on the lattice.
        const core = Math.min(w, h) * 0.36;
        roundedRectPath(
          target,
          x + (w - core) / 2,
          y + (h - core) / 2,
          core,
          core,
          Math.min(1.5, core * 0.25),
        );
        target.fillStyle = palette!.viewport;
        target.fill();
      }
    }

    // Event flashes.
    const cxBase = grid.x;
    const cyBase = grid.y;
    for (let index = 0; index < tissue.size; index += 1) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const cx = cxBase + (col + 0.5) * cellW;
      const cy = cyBase + (row + 0.5) * cellH;
      const half = Math.min(cellW, cellH) / 2;

      const damage = flashDamage[index]!;
      if (damage > 0) {
        const x = grid.x + col * cellW + gap / 2;
        const y = grid.y + row * cellH + gap / 2;
        const w = cellW - gap;
        const h = cellH - gap;
        const grow = (1 - damage) * 2.2;
        roundedRectPath(target, x - grow, y - grow, w + grow * 2, h + grow * 2, radius + 1);
        target.strokeStyle = palette!.accent;
        target.globalAlpha = damage * 0.95;
        target.lineWidth = 1.4;
        target.stroke();
        target.globalAlpha = 1;
      }

      const apoptosis = flashApoptosis[index]!;
      if (apoptosis > 0) {
        const r = half * (0.35 + (1 - apoptosis) * 0.95) + 0.5;
        target.strokeStyle = palette!.text;
        target.globalAlpha = apoptosis * 0.95;
        target.lineWidth = 1.4;
        target.beginPath();
        target.arc(cx, cy, r, 0, TAU);
        target.stroke();
        target.globalAlpha = 1;
      }

      const division = flashDivision[index]!;
      if (division > 0) {
        const r = half * (0.35 + division * 0.55);
        target.strokeStyle = palette!.text;
        target.globalAlpha = division * 0.85;
        target.lineWidth = 1;
        target.beginPath();
        target.arc(cx, cy, r, 0, TAU);
        target.stroke();
        target.globalAlpha = 1;
      }
    }

    if (s.showStatus) {
      const counts = tissue.counts();
      target.textAlign = 'left';
      target.textBaseline = 'middle';
      target.font = mono(500, s.statusSize);
      target.fillStyle = palette!.textSecondary;
      target.fillText(
        `live ${tissue.size} · damaged ${counts.damaged} · transformed ${counts.transformed} · cleared ${tissue.clearedEvents}`,
        s.x,
        s.statusY,
      );
    }
    target.restore();
  }

  function drawOverlay(): void {
    if (!baseReady) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(baseLayer, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawTissueOverlay(ctx);
  }

  // -------------------------------------------------------------------------
  // Tissue clock and animation loop
  // -------------------------------------------------------------------------

  function stepTissue(): void {
    const species = speciesPreset(runState.species);
    const multiplier = species.mutationRate * runState.rate;
    const events = tissue.step(multiplier, runState.copies);
    for (const index of events.hits) flashDamage[index] = 1;
    for (const index of events.cleared) flashApoptosis[index] = 1;
    for (const index of events.divisions) flashDivision[index] = 1;
    publishTelemetry();
  }

  function decayFlashes(dt: number): boolean {
    let active = false;
    const decay = (array: Float32Array): void => {
      for (let i = 0; i < array.length; i += 1) {
        const value = array[i]!;
        if (value > 0) {
          const next = Math.max(0, value - dt * FLASH_DECAY);
          array[i] = next;
          if (next > 0) active = true;
        }
      }
    };
    decay(flashDivision);
    decay(flashDamage);
    decay(flashApoptosis);
    return active;
  }

  function frame(now: number): void {
    rafId = 0;
    if (!visible || document.hidden) {
      running = false;
      return;
    }
    const dt = Math.min(Math.max((now - lastFrame) / 1000, 0), 0.06);
    lastFrame = now;
    if (controls.playing) {
      accumulator += dt;
      let guard = 0;
      while (accumulator >= CYCLE_INTERVAL && guard < 3) {
        accumulator -= CYCLE_INTERVAL;
        stepTissue();
        guard += 1;
      }
    }
    const decaying = decayFlashes(dt);
    drawOverlay();
    if (visible && (controls.playing || decaying)) {
      rafId = requestAnimationFrame(frame);
    } else {
      running = false;
    }
  }

  function ensureLoop(): void {
    if (running || !visible || document.hidden) return;
    if (!controls.playing) return;
    running = true;
    lastFrame = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stopLoop(): void {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  const layoutRetry = createLayoutRetry(resize);

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) {
      layoutRetry.schedule();
      return;
    }
    width = rect.width;
    height = rect.height;
    const maxDpr = width < 768 ? 1.5 : 2;
    dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const pixelWidth = Math.max(1, Math.round(width * dpr));
    const pixelHeight = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

    scene = computeScene(width, height);
    const needed = scene.tissue.cols * scene.tissue.rows;
    if (needed !== tissue.size) {
      rebuildTissue(scene.tissue.cols, scene.tissue.rows);
    }
    buildBase();
    drawOverlay();
    if (controls.playing) ensureLoop();
  }

  function onVisibilityChange(): void {
    if (document.hidden) {
      stopLoop();
    } else if (controls.playing && visible) {
      ensureLoop();
      drawOverlay();
    }
  }

  updateAria();
  resize();

  const unsubscribeRunState = controller.subscribeRunState((next) => {
    const previous = runState;
    const speciesChanged = next.species !== previous.species;
    runState = next;
    if (speciesChanged) {
      resetTissue();
    } else {
      updateAria();
    }
    if (baseReady) {
      buildBase();
      drawOverlay();
    }
  });

  const unsubscribeControls = controller.subscribeControls((next) => {
    const previous = controls;
    controls = next;
    const resetRequested = controls.resetToken !== previous.resetToken;
    if (resetRequested) {
      resetTissue();
      drawOverlay();
    }
    if (controls.playing) {
      ensureLoop();
    } else {
      if (rafId) {
        // Let the current frame stop naturally after its final draw.
        stopLoop();
      }
      decayFlashes(10);
      drawOverlay();
    }
    if (resetRequested) {
      updateAria();
    }
  });

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (visible) {
        if (controls.playing) ensureLoop();
        else drawOverlay();
      } else {
        stopLoop();
      }
    },
    { threshold: 0.05 },
  );
  intersectionObserver.observe(canvas);

  document.addEventListener('visibilitychange', onVisibilityChange);

  return {
    destroy() {
      layoutRetry.cancel();
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unsubscribeRunState();
      unsubscribeControls();
    },
    refresh() {
      resize();
      if (controls.playing) ensureLoop();
    },
  };
}
