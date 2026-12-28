import { twinParadoxResult } from '../data/twin-paradox';
import { createLayoutRetry } from '../lib/canvas-stage';
import type {
  TwinParadoxControlState,
  TwinParadoxController,
} from '../lib/twin-paradox-client';
import {
  TWIN_PARADOX_LIMITS,
  type TwinParadoxRunState,
} from '../lib/twin-paradox-state';
import {
  earthSignalArrivalYears,
  travellerEmissionEvent,
  travellerPositionAtEarthTimeYears,
  travellerSignalArrivalYears,
} from '../physics/twin-paradox';

const TAU = Math.PI * 2;
/** Fixed visual pace for the trip animation, in seconds. */
const TRIP_VISUAL_SECONDS = 12;
const MAX_DPR = 1.5;
const HUD_HEIGHT = 46;
const SMOOTH_RATE = 14;
const DIAL_TICKS = 12;
const NO_DASH: number[] = [];
const DASH_EARTH_NOW: number[] = [3, 5];
const DASH_TRAV_NOW: number[] = [6, 4];
const DASH_HANDLE: number[] = [2, 3];
const DASH_CONE: number[] = [2, 6];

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
  warm: string;
  coolShift: string;
  fontMono: string;
}

interface SideLayout {
  dense: boolean;
  pad: number;
  titleSize: number;
  labelSize: number;
  valueSize: number;
  finalSize: number;
  gapLabelSize: number;
  gapValueSize: number;
  rowSize: number;
  tinySize: number;
  panelH: number;
  titleY: number;
  divider1Y: number;
  contentTop: number;
  leftX: number;
  leftWidth: number;
  earthCx: number;
  travCx: number;
  dialR: number;
  dialLabelY: number;
  dialCenterY: number;
  valueY: number;
  finalY: number;
  rightX: number;
  rightWidth: number;
  gapLabelY: number;
  gapValueY: number;
  gapFinalY: number;
  gapDividerY: number;
  dopplerLabelY: number;
  dopplerRow1Y: number;
  dopplerRow2Y: number;
  dopplerRow3Y: number;
  footerDividerY: number;
  footerRow1Y: number;
  footerRow2Y: number;
  hintY: number;
}

interface Scene {
  width: number;
  height: number;
  compact: boolean;
  hud: boolean;
  panelX: number;
  panelY: number;
  panelW: number;
  panelH: number;
  x0: number;
  x1: number;
  yTop: number;
  yBottom: number;
  originX: number;
  originY: number;
  scale: number;
  plotW: number;
  plotH: number;
  side: SideLayout | null;
  dialYearsPerRev: number;
  dialLabel: string;
  hudR: number;
  hudDialY: number;
  hudEarthCx: number;
  hudTravCx: number;
  hudTextX: number;
  hudTextRightX: number;
}

interface PulseSet {
  count: number;
  emissionT: Float64Array;
  emissionX: Float64Array;
  arrivalT: Float64Array;
  arrivalX: Float64Array;
  redshift: Uint8Array;
}

interface PulseSets {
  earth: PulseSet;
  traveller: PulseSet;
}

export interface TwinParadoxStageHandle {
  destroy(): void;
  refresh(): void;
}

function noopHandle(): TwinParadoxStageHandle {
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

function formatClock(years: number): string {
  if (!Number.isFinite(years)) return '∞';
  if (years >= 1000) return `${years.toFixed(0)} yr`;
  if (years >= 100) return `${years.toFixed(1)} yr`;
  return `${years.toFixed(2)} yr`;
}

function formatGap(years: number): string {
  if (!Number.isFinite(years)) return '0.00 yr';
  if (years >= 100) return `${years.toFixed(1)} yr`;
  return `${years.toFixed(2)} yr`;
}

function chooseDialScale(totalYears: number): { years: number; label: string } {
  if (!Number.isFinite(totalYears) || totalYears <= 0) {
    return { years: 10, label: '10 yr/rev' };
  }
  const candidates = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
  for (const candidate of candidates) {
    if (totalYears / candidate <= 5) {
      return { years: candidate, label: `${candidate} yr/rev` };
    }
  }
  return { years: 5000, label: '5000 yr/rev' };
}

function computeSideLayout(
  panelX: number,
  panelY: number,
  panelW: number,
  dense: boolean,
): SideLayout {
  const pad = dense ? 10 : 12;
  const titleSize = dense ? 11.5 : 12;
  const labelSize = dense ? 10.5 : 11;
  const valueSize = dense ? 12.5 : panelW >= 310 ? 16 : 13.5;
  const finalSize = dense ? 9.5 : 10;
  const gapLabelSize = dense ? 10.5 : 11;
  const gapValueSize = dense ? 18 : 21;
  const rowSize = dense ? 10.5 : 11;
  const tinySize = dense ? 9.5 : 10;

  const titleY = panelY + pad + titleSize * 0.5;
  const divider1Y = titleY + titleSize * 0.5 + (dense ? 5 : 6);
  const contentTop = divider1Y + (dense ? 6 : 8);

  const dialLabelY = contentTop + labelSize * 0.55;
  const dialR = dense ? 26 : 32;
  const dialCenterY =
    dialLabelY + labelSize * 0.5 + (dense ? 4 : 5) + dialR;
  const valueY =
    dialCenterY + dialR + (dense ? 8 : 10) + valueSize * 0.5;
  const finalY = valueY + valueSize * 0.5 + (dense ? 3 : 3) + finalSize * 0.5;
  const leftBottom = finalY + finalSize * 0.5;

  const gapLabelY = contentTop + gapLabelSize * 0.55;
  const gapValueY =
    gapLabelY + gapLabelSize * 0.5 + (dense ? 4 : 5) + gapValueSize * 0.5;
  const gapFinalY = gapValueY + gapValueSize * 0.5 + 2 + tinySize * 0.5;
  const gapDividerY = gapFinalY + tinySize * 0.5 + (dense ? 6 : 8);
  const dopplerLabelY = gapDividerY + (dense ? 5 : 6) + labelSize * 0.55;
  const dopplerRow1Y =
    dopplerLabelY + labelSize * 0.5 + (dense ? 4 : 5) + rowSize * 0.5;
  const dopplerRow2Y = dopplerRow1Y + rowSize + (dense ? 2 : 3);
  const dopplerRow3Y = dopplerRow2Y + rowSize + (dense ? 2 : 3);
  const rightBottom = dopplerRow3Y + rowSize * 0.5;

  const contentBottom = Math.max(leftBottom, rightBottom);
  const footerDividerY = contentBottom + (dense ? 8 : 10);
  const footerRow1Y =
    footerDividerY + (dense ? 5 : 6) + tinySize * 0.6;
  const footerRow2Y = footerRow1Y + tinySize + (dense ? 4 : 5);
  const hintY = footerRow2Y + tinySize + (dense ? 5 : 7);
  const panelH = hintY + tinySize * 0.5 + pad - panelY;

  const innerW = panelW - pad * 2;
  const columnGap = dense ? 10 : 14;
  const leftWidth = Math.floor((innerW - columnGap) * 0.56);
  const rightWidth = innerW - columnGap - leftWidth;
  const leftX = panelX + pad;
  const rightX = leftX + leftWidth + columnGap;
  const dialBand = leftWidth / 2;

  return {
    dense,
    pad,
    titleSize,
    labelSize,
    valueSize,
    finalSize,
    gapLabelSize,
    gapValueSize,
    rowSize,
    tinySize,
    panelH,
    titleY,
    divider1Y,
    contentTop,
    leftX,
    leftWidth,
    earthCx: leftX + dialBand * 0.5,
    travCx: leftX + dialBand * 1.5,
    dialR,
    dialLabelY,
    dialCenterY,
    valueY,
    finalY,
    rightX,
    rightWidth,
    gapLabelY,
    gapValueY,
    gapFinalY,
    gapDividerY,
    dopplerLabelY,
    dopplerRow1Y,
    dopplerRow2Y,
    dopplerRow3Y,
    footerDividerY,
    footerRow1Y,
    footerRow2Y,
    hintY,
  };
}

function computeScene(
  width: number,
  height: number,
  runState: TwinParadoxRunState,
): Scene {
  const hud = !(width >= 620 && height >= 220);
  const compact = hud || width < 760;
  const result = twinParadoxResult(runState.v, runState.L);
  const dial = chooseDialScale(
    result.travelling ? result.earthYears : Number.POSITIVE_INFINITY,
  );

  if (hud) {
    const x0 = width < 360 ? 16 : 20;
    const x1 = Math.max(x0 + 40, width - x0);
    const yTop = HUD_HEIGHT + (height < 250 ? 8 : 12);
    const yBottom = Math.max(yTop + 60, height - (height < 250 ? 24 : 30));
    const edge = width < 360 ? 12 : 16;
    const hudR = width < 360 ? 12 : 13.5;
    const hudEarthCx = edge + hudR;
    const hudTravCx = width - edge - hudR;
    const scene: Scene = {
      width,
      height,
      compact: true,
      hud: true,
      panelX: 0,
      panelY: 0,
      panelW: 0,
      panelH: HUD_HEIGHT,
      x0,
      x1,
      yTop,
      yBottom,
      originX: width / 2,
      originY: yBottom,
      scale: 1,
      plotW: 0,
      plotH: 0,
      side: null,
      dialYearsPerRev: dial.years,
      dialLabel: dial.label,
      hudR,
      hudDialY: HUD_HEIGHT / 2,
      hudEarthCx,
      hudTravCx,
      hudTextX: hudEarthCx + hudR + 6,
      hudTextRightX: hudTravCx - hudR - 6,
    };
    positionPlot(scene, runState);
    return scene;
  }

  const dense = height < 320 || width < 780;
  const panelW = Math.round(
    clamp(width * 0.34, dense ? 256 : 280, 340),
  );
  const panelX = width - panelW - (dense ? 8 : 12);
  const panelY = dense ? 8 : 12;
  const side = computeSideLayout(panelX, panelY, panelW, dense);
  const panelH = Math.min(side.panelH, height - panelY * 2);
  const x0 = width >= 900 ? 54 : 42;
  const x1 = Math.max(x0 + 90, panelX - (dense ? 14 : 18));
  const yTop = dense ? 24 : 30;
  const yBottom = Math.max(yTop + 70, height - (dense ? 26 : 32));
  const scene: Scene = {
    width,
    height,
    compact,
    hud: false,
    panelX,
    panelY,
    panelW,
    panelH,
    x0,
    x1,
    yTop,
    yBottom,
    originX: x0,
    originY: yBottom,
    scale: 1,
    plotW: 0,
    plotH: 0,
    side,
    dialYearsPerRev: dial.years,
    dialLabel: dial.label,
    hudR: 0,
    hudDialY: 0,
    hudEarthCx: 0,
    hudTravCx: 0,
    hudTextX: 0,
    hudTextRightX: 0,
  };
  positionPlot(scene, runState);
  return scene;
}

function positionPlot(scene: Scene, runState: TwinParadoxRunState): void {
  if (!(runState.v > 0) || !Number.isFinite(runState.v)) {
    scene.originX = (scene.x0 + scene.x1) / 2;
    scene.originY = scene.yBottom;
    scene.scale = 1;
    scene.plotW = 0;
    scene.plotH = 0;
    return;
  }
  const result = twinParadoxResult(runState.v, runState.L);
  const total = result.earthYears;
  const availW = scene.x1 - scene.x0;
  const availH = scene.yBottom - scene.yTop;
  if (!(total > 0) || !Number.isFinite(total)) return;
  const factorX = scene.hud ? 1.18 : 1.14;
  const factorY = scene.hud ? 1.09 : 1.06;
  const scale = Math.min(
    availW / (runState.L * factorX),
    availH / (total * factorY),
  );
  scene.scale = Math.max(scale, 0.01);
  scene.plotW = runState.L * scene.scale;
  scene.plotH = total * scene.scale;
  scene.originX = scene.x0 + Math.max(0, (availW - scene.plotW) / 2);
  scene.originY = scene.yBottom - Math.max(0, (availH - scene.plotH) / 2);
}

function readPalette(canvas: HTMLCanvasElement): Palette | null {
  const styles = getComputedStyle(canvas);
  const accent = styles.getPropertyValue('--color-accent').trim();
  const bg = styles.getPropertyValue('--color-bg').trim();
  if (!accent || !bg) return null;
  const viewport =
    styles.getPropertyValue('--color-viewport').trim() || bg;
  return {
    viewport,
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
    warm: styles.getPropertyValue('--color-spin-minus').trim() || accent,
    coolShift:
      styles.getPropertyValue('--color-phosphor-cyan').trim() || accent,
    fontMono:
      styles.getPropertyValue('--font-mono').trim() ||
      'ui-monospace, SFMono-Regular, Menlo, monospace',
  };
}

function buildPulseSets(
  beta: number,
  L: number,
  total: number,
  tau: number,
): PulseSets {
  if (!(beta > 0) || !Number.isFinite(total) || !Number.isFinite(tau)) {
    const empty = (): PulseSet => ({
      count: 0,
      emissionT: new Float64Array(0),
      emissionX: new Float64Array(0),
      arrivalT: new Float64Array(0),
      arrivalX: new Float64Array(0),
      redshift: new Uint8Array(0),
    });
    return { earth: empty(), traveller: empty() };
  }
  const tHalf = total / 2;
  const earthMax = Math.floor(total + 1e-9);
  const earthSet: PulseSet = {
    count: 0,
    emissionT: new Float64Array(earthMax),
    emissionX: new Float64Array(earthMax),
    arrivalT: new Float64Array(earthMax),
    arrivalX: new Float64Array(earthMax),
    redshift: new Uint8Array(earthMax),
  };
  const earthSwitch = tHalf * (1 - beta);
  let earthWrite = 0;
  for (let n = 1; n <= earthMax; n += 1) {
    const arrival = earthSignalArrivalYears(n, L, beta);
    if (!Number.isFinite(arrival) || arrival > total + 1e-9) continue;
    const clampedArrival = Math.min(arrival, total);
    const receptionX = travellerPositionAtEarthTimeYears(
      clampedArrival,
      L,
      beta,
    );
    earthSet.emissionT[earthWrite] = n;
    earthSet.emissionX[earthWrite] = 0;
    earthSet.arrivalT[earthWrite] = clampedArrival;
    earthSet.arrivalX[earthWrite] = receptionX;
    earthSet.redshift[earthWrite] = n <= earthSwitch + 1e-9 ? 1 : 0;
    earthWrite += 1;
  }
  earthSet.count = earthWrite;

  const travMax = Math.floor(tau + 1e-9);
  const travSet: PulseSet = {
    count: 0,
    emissionT: new Float64Array(travMax),
    emissionX: new Float64Array(travMax),
    arrivalT: new Float64Array(travMax),
    arrivalX: new Float64Array(travMax),
    redshift: new Uint8Array(travMax),
  };
  const tauHalf = tau / 2;
  let travWrite = 0;
  for (let m = 1; m <= travMax; m += 1) {
    const event = travellerEmissionEvent(m, L, beta);
    const arrival = travellerSignalArrivalYears(m, L, beta);
    if (!Number.isFinite(arrival) || arrival > total + 1e-9) continue;
    travSet.emissionT[travWrite] = event.t;
    travSet.emissionX[travWrite] = event.x;
    travSet.arrivalT[travWrite] = Math.min(arrival, total);
    travSet.arrivalX[travWrite] = 0;
    travSet.redshift[travWrite] = m <= tauHalf + 1e-9 ? 1 : 0;
    travWrite += 1;
  }
  travSet.count = travWrite;

  return { earth: earthSet, traveller: travSet };
}

function hash01(x: number, y: number, salt: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function niceStep(raw: number): number {
  const candidates = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
  for (const candidate of candidates) {
    if (candidate >= raw) return candidate;
  }
  return 20000;
}

/**
 * Canvas renderer for the twin paradox. Physics lives in
 * src/physics/twin-paradox.ts; this file draws the equal-scale Minkowski
 * diagram (c = 1 so every light ray is 45 degrees), glowing light cones,
 * Doppler-coloured signal pulses, moving frame simultaneity slices, fading
 * worldline trails, and two animated clock dials with the live age gap.
 * Dragging horizontally changes speed; dragging the turnaround marker changes
 * distance through the shared controller.
 */
export function mountTwinParadoxStage(
  canvas: HTMLCanvasElement,
  controller: TwinParadoxController,
): TwinParadoxStageHandle {
  const maybeContext = canvas.getContext('2d', { alpha: false });
  if (!maybeContext) return noopHandle();
  const ctx: CanvasRenderingContext2D = maybeContext;

  const baseLayer = document.createElement('canvas');
  const maybeBaseCtx = baseLayer.getContext('2d', { alpha: false });
  if (!maybeBaseCtx) return noopHandle();

  const resolvedPalette = readPalette(canvas);
  if (!resolvedPalette) return noopHandle();
  const palette: Palette = resolvedPalette;

  const reducedMotionQuery = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  );
  let reducedMotion = reducedMotionQuery?.matches ?? false;
  let runState: TwinParadoxRunState = controller.getRunState();
  let controls: TwinParadoxControlState = controller.getControls();
  let lastResetToken = controls.resetToken;
  let currentResult = twinParadoxResult(runState.v, runState.L);
  let pulseSets: PulseSets = buildPulseSets(
    0,
    runState.L,
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
  );
  let progress = 0;
  let displayProgress = 0;
  let width = 1;
  let height = 1;
  let dpr = 1;
  let scene: Scene = computeScene(1, 1, runState);
  let rafId = 0;
  let lastFrame = 0;
  let visible = true;
  let destroyed = false;

  type DragMode = 'none' | 'speed' | 'distance';
  let dragMode: DragMode = 'none';
  let dragPointerId: number | null = null;
  let dragStartX = 0;
  let dragStartV = 0;
  let dragStartL = 0;
  let hoverHandle = false;

  function mono(weight: number, size: number): string {
    return `${weight} ${size}px ${palette.fontMono}`;
  }

  function px(xLy: number): number {
    return scene.originX + xLy * scene.scale;
  }

  function py(tYears: number): number {
    return scene.originY - tYears * scene.scale;
  }

  function formatTick(value: number, total: number): string {
    const decimals = total >= 100 ? 0 : 1;
    return value.toFixed(decimals);
  }

  function knockoutLabel(
    target: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    align: CanvasTextAlign,
    color: string,
    size: number,
    weight = 600,
    alpha = 0.86,
  ): void {
    target.font = mono(weight, size);
    const w = target.measureText(text).width;
    const padX = 3;
    const h = size * 1.28;
    const boxX =
      align === 'right'
        ? x - w - padX
        : align === 'center'
          ? x - w / 2 - padX
          : x - padX;
    target.fillStyle = palette.viewport;
    target.globalAlpha = alpha;
    target.fillRect(boxX, y - h / 2, w + padX * 2, h);
    target.globalAlpha = 1;
    target.textAlign = align;
    target.fillStyle = color;
    target.fillText(text, x, y);
  }

  function drawBackground(target: CanvasRenderingContext2D): void {
    target.fillStyle = palette.viewport;
    target.fillRect(0, 0, width, height);

    // Deterministic faint starfield gives the obsidian viewport depth without
    // noisy particles. Cells are quantised so resizing is stable.
    const cell = width < 600 ? 64 : 58;
    const cols = Math.ceil(width / cell) + 1;
    const rows = Math.ceil(height / cell) + 1;
    target.fillStyle = palette.textSecondary;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const presence = hash01(col, row, 1);
        if (presence < 0.42) continue;
        const x = (col + hash01(col, row, 2) * 0.86) * cell;
        const y = (row + hash01(col, row, 3) * 0.86) * cell;
        if (x < 0 || x > width || y < 0 || y > height) continue;
        const radius = 0.35 + hash01(col, row, 4) * 0.55;
        target.globalAlpha = 0.045 + (presence - 0.42) * 0.16;
        target.beginPath();
        target.arc(x, y, radius, 0, TAU);
        target.fill();
      }
    }
    target.globalAlpha = 1;
  }

  function drawGrid(target: CanvasRenderingContext2D): void {
    if (!currentResult.travelling) return;
    const step = niceStep(34 / Math.max(scene.scale, 0.01));
    const maxX = (scene.x1 - scene.originX) / scene.scale;
    const maxT = (scene.originY - scene.yTop) / scene.scale;
    if (maxX <= 0 || maxT <= 0) return;
    target.save();
    target.strokeStyle = palette.border;
    target.lineWidth = 1;
    target.globalAlpha = 0.55;
    target.beginPath();
    for (let k = 1; k * step <= maxX + 1e-9; k += 1) {
      const x = px(k * step);
      if (x > scene.x1) break;
      target.moveTo(x, scene.originY);
      target.lineTo(x, scene.yTop);
    }
    for (let k = 0; k * step <= maxT + 1e-9; k += 1) {
      const y = py(k * step);
      if (y < scene.yTop) break;
      target.moveTo(scene.originX, y);
      target.lineTo(scene.x1, y);
    }
    target.stroke();
    target.restore();
  }

  function drawLightCones(target: CanvasRenderingContext2D): void {
    if (!currentResult.travelling) return;
    const L = runState.L;
    const total = currentResult.earthYears;
    const tHalf = total / 2;
    const xMin = 0;
    const xMax = L;
    const tMin = 0;
    const tMax = total;

    target.save();
    target.beginPath();
    const addRay = (
      x0: number,
      t0: number,
      dx: number,
      dt: number,
    ): void => {
      let sMin = -1e9;
      let sMax = 1e9;
      const ax = (xMin - x0) / dx;
      const bx = (xMax - x0) / dx;
      sMin = Math.max(sMin, Math.min(ax, bx));
      sMax = Math.min(sMax, Math.max(ax, bx));
      const at = (tMin - t0) / dt;
      const bt = (tMax - t0) / dt;
      sMin = Math.max(sMin, Math.min(at, bt));
      sMax = Math.min(sMax, Math.max(at, bt));
      if (sMax <= sMin + 1e-6) return;
      const xs = x0 + dx * sMin;
      const ts = t0 + dt * sMin;
      const xe = x0 + dx * sMax;
      const te = t0 + dt * sMax;
      target.moveTo(px(xs), py(ts));
      target.lineTo(px(xe), py(te));
    };

    addRay(0, 0, 1, 1);
    addRay(0, total, 1, -1);
    addRay(L, tHalf, -1, 1);
    addRay(L, tHalf, -1, -1);

    target.lineCap = 'round';
    target.strokeStyle = palette.textSecondary;
    target.setLineDash(NO_DASH);
    target.globalAlpha = 0.03;
    target.lineWidth = 11;
    target.stroke();
    target.globalAlpha = 0.065;
    target.lineWidth = 4.5;
    target.stroke();
    target.globalAlpha = 0.36;
    target.lineWidth = 1;
    target.setLineDash(DASH_CONE);
    target.stroke();
    target.restore();
  }

  function drawPulseRays(target: CanvasRenderingContext2D): void {
    if (!runState.signals || !currentResult.travelling) return;
    const totalPulses = pulseSets.earth.count + pulseSets.traveller.count;
    if (totalPulses === 0) return;
    const alpha =
      totalPulses > 1600
        ? 0.032
        : totalPulses > 600
          ? 0.052
          : totalPulses > 200
            ? 0.095
            : totalPulses > 80
              ? 0.15
              : 0.22;
    const baseWidth = totalPulses > 800 ? 0.55 : 0.85;

    const strokeSet = (
      set: PulseSet,
      group: number,
      isTraveller: boolean,
    ): void => {
      if (set.count === 0) return;
      target.beginPath();
      let added = false;
      for (let i = 0; i < set.count; i += 1) {
        if ((set.redshift[i] ?? 0) !== group) continue;
        const ex = set.emissionX[i] ?? 0;
        const et = set.emissionT[i] ?? 0;
        const ax = set.arrivalX[i] ?? 0;
        const at = set.arrivalT[i] ?? 0;
        target.moveTo(px(ex), py(et));
        target.lineTo(px(ax), py(at));
        added = true;
      }
      if (!added) return;
      target.strokeStyle = group === 1 ? palette.warm : palette.coolShift;
      target.globalAlpha = alpha * (isTraveller ? 1.1 : 0.9);
      target.lineWidth = baseWidth * (isTraveller ? 1.08 : 0.88);
      target.stroke();
    };

    target.save();
    target.lineCap = 'butt';
    strokeSet(pulseSets.earth, 1, false);
    strokeSet(pulseSets.earth, 0, false);
    strokeSet(pulseSets.traveller, 1, true);
    strokeSet(pulseSets.traveller, 0, true);
    target.restore();
  }

  function drawWorldlinesBase(target: CanvasRenderingContext2D): void {
    if (!currentResult.travelling) return;
    const L = runState.L;
    const total = currentResult.earthYears;
    const tHalf = total / 2;

    target.save();
    target.lineCap = 'round';
    target.lineJoin = 'round';

    // Full future worldlines sit faintly under the animated trail.
    target.strokeStyle = palette.text;
    target.globalAlpha = 0.35;
    target.lineWidth = 1.3;
    target.beginPath();
    target.moveTo(px(0), py(0));
    target.lineTo(px(0), py(total));
    target.stroke();

    target.strokeStyle = palette.accent;
    target.globalAlpha = 0.32;
    target.beginPath();
    target.moveTo(px(0), py(0));
    target.lineTo(px(L), py(tHalf));
    target.lineTo(px(0), py(total));
    target.stroke();

    target.globalAlpha = 1;
    target.setLineDash(NO_DASH);

    // Subtle event glow sits behind the turnaround handle.
    const glowX = px(L);
    const glowY = py(tHalf);
    const handleR = scene.compact ? 4.4 : 5.1;
    target.globalAlpha = 0.08;
    target.fillStyle = palette.accent;
    target.beginPath();
    target.arc(glowX, glowY, handleR + 12, 0, TAU);
    target.fill();
    target.globalAlpha = 1;

    // Departure marker.
    target.fillStyle = palette.viewport;
    target.strokeStyle = palette.text;
    target.lineWidth = 1.4;
    target.beginPath();
    target.arc(px(0), py(0), scene.compact ? 3 : 3.5, 0, TAU);
    target.fill();
    target.stroke();

    // Reunion marker.
    target.strokeStyle = palette.accent;
    target.lineWidth = 1.5;
    target.beginPath();
    target.arc(px(0), py(total), scene.compact ? 3.3 : 3.9, 0, TAU);
    target.fill();
    target.stroke();

    // Turnaround handle: ringed marker that also signals direct manipulation.
    const tx = glowX;
    const ty = glowY;
    target.strokeStyle = palette.accent;
    target.globalAlpha = 0.42;
    target.lineWidth = 1;
    target.setLineDash(DASH_HANDLE);
    target.beginPath();
    target.arc(tx, ty, handleR + (scene.compact ? 6 : 8), 0, TAU);
    target.stroke();
    target.setLineDash(NO_DASH);
    target.globalAlpha = 1;
    target.fillStyle = palette.surfaceRaised;
    target.lineWidth = 1.6;
    target.beginPath();
    target.arc(tx, ty, handleR, 0, TAU);
    target.fill();
    target.stroke();
    target.fillStyle = palette.accent;
    target.beginPath();
    target.arc(tx, ty, 1.5, 0, TAU);
    target.fill();
    target.restore();
  }

  function drawNoTripBase(target: CanvasRenderingContext2D): void {
    const cx = scene.originX;
    const topY = scene.yTop + (scene.compact ? 12 : 18);
    const bottomY = scene.yBottom;
    const midY = (topY + bottomY) / 2;

    target.save();
    target.lineCap = 'round';
    target.strokeStyle = palette.text;
    target.globalAlpha = 0.08;
    target.lineWidth = 8;
    target.beginPath();
    target.moveTo(cx, bottomY);
    target.lineTo(cx, topY);
    target.stroke();
    target.globalAlpha = 0.9;
    target.lineWidth = 2;
    target.beginPath();
    target.moveTo(cx, bottomY);
    target.lineTo(cx, topY);
    target.stroke();

    target.strokeStyle = palette.accent;
    target.globalAlpha = 0.85;
    target.lineWidth = 1.8;
    target.setLineDash([5, 5]);
    target.beginPath();
    target.moveTo(cx, bottomY);
    target.lineTo(cx, topY);
    target.stroke();
    target.setLineDash(NO_DASH);
    target.globalAlpha = 1;

    target.fillStyle = palette.viewport;
    target.strokeStyle = palette.text;
    target.lineWidth = 1.4;
    target.beginPath();
    target.arc(cx, bottomY, 3.4, 0, TAU);
    target.fill();
    target.stroke();

    const headlineSize = scene.compact ? 8.5 : 12;
    const bodySize = scene.compact ? 7 : 9.5;
    const headlineY = midY - (scene.compact ? 10 : 15);
    const lineTwoY = midY + (scene.compact ? 3 : 5);
    const lineThreeY = midY + (scene.compact ? 13 : 19);
    knockoutLabel(
      target,
      'v = 0 · NO ROUND TRIP',
      cx,
      headlineY,
      'center',
      palette.text,
      headlineSize,
      600,
      0.92,
    );
    knockoutLabel(
      target,
      'both twins stay at x = 0',
      cx,
      lineTwoY,
      'center',
      palette.textSecondary,
      bodySize,
      500,
      0.92,
    );
    knockoutLabel(
      target,
      'equal ages · Δ = 0.00 yr',
      cx,
      lineThreeY,
      'center',
      palette.textSecondary,
      bodySize,
      500,
      0.92,
    );
    target.restore();
  }

  function drawAxes(target: CanvasRenderingContext2D): void {
    if (!currentResult.travelling) return;
    const total = currentResult.earthYears;
    const tHalf = total / 2;
    const L = runState.L;
    const dense = scene.side?.dense ?? false;
    const tickSize = scene.hud ? (width < 360 ? 7.2 : 7.8) : dense ? 10.5 : 11.5;
    const titleSize = scene.hud ? (width < 360 ? 7.2 : 7.8) : dense ? 10.5 : 11.5;
    const tickOffset = scene.hud ? 11 : dense ? 12 : 14;

    target.save();
    target.lineWidth = 1;
    target.strokeStyle = palette.borderStrong;
    target.fillStyle = palette.textSecondary;
    target.textBaseline = 'middle';

    target.beginPath();
    target.moveTo(scene.originX, scene.originY + 4);
    target.lineTo(scene.originX, py(total) - (scene.hud ? 7 : 10));
    target.moveTo(scene.originX - 5, scene.originY);
    target.lineTo(
      scene.originX + scene.plotW + (scene.hud ? 8 : 12),
      scene.originY,
    );
    target.stroke();

    const drawYTick = (t: number): void => {
      const y = py(t);
      target.strokeStyle = palette.borderStrong;
      target.beginPath();
      target.moveTo(scene.originX - 4, y);
      target.lineTo(scene.originX, y);
      target.stroke();
      target.font = mono(500, tickSize);
      target.fillStyle = palette.textSecondary;
      target.textAlign = 'right';
      target.fillText(
        formatTick(t, total),
        scene.originX - (scene.hud ? 6 : 9),
        y,
      );
    };
    drawYTick(tHalf);
    drawYTick(total);

    const xTickY = scene.originY + tickOffset;
    target.strokeStyle = palette.borderStrong;
    target.beginPath();
    target.moveTo(scene.originX, scene.originY);
    target.lineTo(scene.originX, scene.originY + 4);
    target.moveTo(px(L), scene.originY);
    target.lineTo(px(L), scene.originY + 4);
    target.stroke();

    const distanceLabel = `${L} ly`;
    target.font = mono(500, tickSize);
    target.fillStyle = palette.textSecondary;
    const widePlot = scene.plotW >= (scene.hud ? 42 : 52);
    if (widePlot) {
      target.textAlign = 'center';
      target.fillText('0', scene.originX, xTickY);
      target.fillText(distanceLabel, px(L), xTickY);
    } else {
      target.textAlign = 'right';
      target.fillText('0', scene.originX - 2, xTickY);
      target.textAlign = 'left';
      target.fillText(distanceLabel, px(L) + 4, xTickY);
    }

    const timeTitle = scene.hud ? 't (yr)' : 'TIME t (yr)';
    const spaceTitle = scene.hud ? 'SPACE x (ly)' : 'SPACE x (ly)';
    target.font = mono(600, titleSize);
    target.fillStyle = palette.textSecondary;
    target.textAlign = 'left';
    target.fillText(
      timeTitle,
      scene.x0,
      scene.hud
        ? scene.yTop - (height < 250 ? 5 : 6)
        : Math.max(titleSize * 0.6 + (dense ? 4 : 6), scene.yTop - 9),
    );

    if (scene.hud) {
      target.textAlign = 'center';
      target.font = mono(500, titleSize * 0.96);
      target.fillStyle = palette.muted;
      target.fillText(
        spaceTitle,
        scene.originX + scene.plotW / 2,
        Math.min(height - 8, xTickY + 10),
      );
      target.textAlign = 'right';
      target.fillStyle = palette.muted;
      target.fillText('c = 1', scene.x1, scene.yTop - (height < 250 ? 5 : 6));
    } else {
      target.font = mono(500, titleSize * 0.92);
      target.fillStyle = palette.muted;
      const distanceWidth = target.measureText(distanceLabel).width;
      target.font = mono(600, titleSize * 0.94);
      const titleWidth = target.measureText(spaceTitle).width;
      const distanceEdge = widePlot
        ? px(L) + distanceWidth / 2
        : px(L) + 4 + distanceWidth;
      const titleX = Math.min(
        distanceEdge + 12,
        scene.x1 - titleWidth - 2,
      );
      target.textAlign = 'left';
      target.fillStyle = palette.textSecondary;
      target.fillText(spaceTitle, titleX, xTickY);
      target.textAlign = 'right';
      target.font = mono(500, titleSize * 0.9);
      target.fillStyle = palette.muted;
      target.fillText(
        'LIGHT CONE · c = 1 · 45°',
        scene.x1,
        Math.max(titleSize * 0.6 + (dense ? 4 : 6), scene.yTop - 9),
      );
    }
    target.restore();
  }

  function drawAnnotations(target: CanvasRenderingContext2D): void {
    if (!currentResult.travelling) return;
    const L = runState.L;
    const total = currentResult.earthYears;
    const tHalf = total / 2;
    const tau = currentResult.travellerYears;
    const compact = scene.compact;
    const dense = scene.side?.dense ?? false;
    const primarySize = compact ? (width < 360 ? 7.2 : 7.8) : dense ? 10.5 : 11;
    const secondarySize = compact
      ? width < 360
        ? 6.5
        : 7
      : dense
        ? 9.5
        : 10;

    target.save();
    target.textBaseline = 'middle';

    const tx = px(L);
    const ty = py(tHalf);
    const turnX = tx - (compact ? 10 : 12);
    if (compact) {
      knockoutLabel(
        target,
        'TURNAROUND',
        turnX,
        ty - 4,
        'right',
        palette.accent,
        primarySize,
        600,
        0.9,
      );
    } else {
      knockoutLabel(
        target,
        'TURNAROUND',
        turnX,
        ty - 7,
        'right',
        palette.accent,
        primarySize,
        600,
        0.9,
      );
      knockoutLabel(
        target,
        `x = ${L} ly · t = ${formatTick(tHalf, total)} yr`,
        turnX,
        ty + secondarySize * 0.9 + 3,
        'right',
        palette.muted,
        secondarySize,
        500,
        0.9,
      );
    }

    const rx = px(0);
    const ry = py(total);
    const reunionX = rx + (compact ? 8 : 12);
    knockoutLabel(
      target,
      'REUNION',
      reunionX,
      ry - (compact ? 2 : 4),
      'left',
      palette.text,
      primarySize,
      600,
      0.9,
    );
    if (!compact) {
      knockoutLabel(
        target,
        `T⊕ = ${formatClock(total)} · τ = ${formatClock(tau)}`,
        reunionX,
        ry - 4 + secondarySize + 4,
        'left',
        palette.muted,
        secondarySize,
        500,
        0.9,
      );
    }

    knockoutLabel(
      target,
      'LAUNCH',
      rx - (compact ? 7 : 10),
      py(0) - (compact ? 6 : 8),
      'right',
      palette.muted,
      compact ? 6.8 : secondarySize,
      500,
      0.9,
    );

    if (!compact) {
      knockoutLabel(
        target,
        'EARTH · x = 0',
        rx - 10,
        py(total * 0.32),
        'right',
        palette.textSecondary,
        secondarySize,
        600,
        0.88,
      );
    }
    target.restore();
  }

  function drawDialFace(
    target: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    color: string,
  ): void {
    target.save();
    target.fillStyle = palette.viewport;
    target.beginPath();
    target.arc(cx, cy, r, 0, TAU);
    target.fill();
    target.strokeStyle = palette.borderStrong;
    target.lineWidth = 1;
    target.stroke();

    target.strokeStyle = palette.border;
    target.globalAlpha = 0.75;
    target.beginPath();
    target.arc(cx, cy, r * 0.82, 0, TAU);
    target.stroke();

    for (let i = 0; i < DIAL_TICKS; i += 1) {
      const angle = -Math.PI / 2 + (i / DIAL_TICKS) * TAU;
      const major = i % 3 === 0;
      const inner = major ? r * 0.7 : r * 0.79;
      const outer = r * 0.92;
      target.strokeStyle = major ? palette.textSecondary : palette.muted;
      target.globalAlpha = major ? 0.9 : 0.55;
      target.lineWidth = major ? 1.2 : 0.8;
      target.beginPath();
      target.moveTo(
        cx + Math.cos(angle) * inner,
        cy + Math.sin(angle) * inner,
      );
      target.lineTo(
        cx + Math.cos(angle) * outer,
        cy + Math.sin(angle) * outer,
      );
      target.stroke();
    }

    target.globalAlpha = 1;
    target.fillStyle = color;
    target.beginPath();
    target.arc(cx, cy - r * 0.9, Math.max(1, r * 0.045), 0, TAU);
    target.fill();
    target.restore();
  }

  function drawSidePanelBase(target: CanvasRenderingContext2D): void {
    const layout = scene.side;
    if (!layout) return;
    const result = currentResult;
    const travelling = result.travelling;
    const rightEdge = scene.panelX + scene.panelW - layout.pad;
    const innerRight = layout.rightX + layout.rightWidth;

    target.save();
    roundedRectPath(
      target,
      scene.panelX,
      scene.panelY,
      scene.panelW,
      scene.panelH,
      8,
    );
    target.fillStyle = palette.surface;
    target.fill();
    target.strokeStyle = palette.borderStrong;
    target.lineWidth = 1;
    target.stroke();
    target.textBaseline = 'middle';

    target.textAlign = 'left';
    target.font = mono(700, layout.titleSize);
    target.fillStyle = palette.accent;
    target.fillText('REUNION CLOCKS', layout.leftX, layout.titleY);
    target.textAlign = 'right';
    target.font = mono(500, layout.labelSize * 0.92);
    target.fillStyle = palette.muted;
    target.fillText(
      `γ = ${result.gamma.toFixed(3)}`,
      rightEdge,
      layout.titleY,
    );

    target.strokeStyle = palette.border;
    target.lineWidth = 1;
    target.beginPath();
    target.moveTo(layout.leftX, layout.divider1Y);
    target.lineTo(rightEdge, layout.divider1Y);
    target.stroke();

    target.textAlign = 'center';
    target.font = mono(600, layout.labelSize);
    target.fillStyle = palette.textSecondary;
    target.fillText('EARTH T⊕', layout.earthCx, layout.dialLabelY);
    target.fillText('TRAV τ', layout.travCx, layout.dialLabelY);
    drawDialFace(
      target,
      layout.earthCx,
      layout.dialCenterY,
      layout.dialR,
      palette.text,
    );
    drawDialFace(
      target,
      layout.travCx,
      layout.dialCenterY,
      layout.dialR,
      palette.accent,
    );

    target.textAlign = 'left';
    target.font = mono(600, layout.gapLabelSize);
    target.fillStyle = palette.textSecondary;
    target.fillText(
      travelling ? 'AGE GAP Δ' : 'EQUAL AGING',
      layout.rightX,
      layout.gapLabelY,
    );

    target.strokeStyle = palette.border;
    target.beginPath();
    target.moveTo(layout.rightX, layout.gapDividerY);
    target.lineTo(innerRight, layout.gapDividerY);
    target.stroke();

    target.font = mono(600, layout.labelSize);
    target.fillStyle = palette.textSecondary;
    target.fillText('DOPPLER PERIOD', layout.rightX, layout.dopplerLabelY);

    if (travelling) {
      target.font = mono(500, layout.rowSize);
      target.fillStyle = palette.warm;
      target.fillText(
        `out ×${result.dopplerOutbound.toFixed(2)}`,
        layout.rightX,
        layout.dopplerRow1Y,
      );
      target.fillStyle = palette.coolShift;
      target.fillText(
        `in ×${result.dopplerInbound.toFixed(2)}`,
        layout.rightX,
        layout.dopplerRow2Y,
      );
      target.font = mono(500, layout.tinySize);
      target.fillStyle = palette.muted;
      target.fillText(
        `rate ${result.clockRateOutbound.toFixed(2)}×/${result.clockRateInbound.toFixed(2)}×`,
        layout.rightX,
        layout.dopplerRow3Y,
      );
    } else {
      target.font = mono(500, layout.rowSize);
      target.fillStyle = palette.muted;
      target.fillText('out —', layout.rightX, layout.dopplerRow1Y);
      target.fillText('in —', layout.rightX, layout.dopplerRow2Y);
      target.font = mono(500, layout.tinySize);
      target.fillText('no signals', layout.rightX, layout.dopplerRow3Y);
    }

    target.strokeStyle = palette.border;
    target.beginPath();
    target.moveTo(layout.leftX, layout.footerDividerY);
    target.lineTo(rightEdge, layout.footerDividerY);
    target.stroke();

    // Doppler colour key for the signal pulses.
    const swatchW = 10;
    target.lineWidth = 1.5;
    target.strokeStyle = palette.warm;
    target.beginPath();
    target.moveTo(layout.leftX, layout.footerRow1Y);
    target.lineTo(layout.leftX + swatchW, layout.footerRow1Y);
    target.stroke();
    target.font = mono(500, layout.tinySize);
    target.fillStyle = palette.textSecondary;
    target.textAlign = 'left';
    target.fillText(
      'receding',
      layout.leftX + swatchW + 5,
      layout.footerRow1Y,
    );

    const secondX = layout.leftX + (layout.dense ? 84 : 98);
    target.strokeStyle = palette.coolShift;
    target.beginPath();
    target.moveTo(secondX, layout.footerRow1Y);
    target.lineTo(secondX + swatchW, layout.footerRow1Y);
    target.stroke();
    target.fillText(
      'approaching',
      secondX + swatchW + 5,
      layout.footerRow1Y,
    );

    let status = 'signals hidden · toggle pulses on';
    if (!travelling) status = 'v = 0 · no round trip';
    else if (runState.signals) {
      status = 'signals: 1 pulse / proper yr each way';
    }
    target.fillStyle = palette.muted;
    target.fillText(status, layout.leftX, layout.footerRow2Y);

    target.globalAlpha = 0.86;
    target.fillText(
      `dial ${scene.dialLabel} · drag ↔ β · handle L`,
      layout.leftX,
      layout.hintY,
    );
    target.restore();
  }

  function drawHudBase(target: CanvasRenderingContext2D): void {
    const labelSize = width < 360 ? 7.2 : 7.8;
    const subSize = width < 360 ? 6.8 : 7.4;
    const labelY = HUD_HEIGHT * 0.22;
    const subY = HUD_HEIGHT - 9;

    target.save();
    target.strokeStyle = palette.border;
    target.lineWidth = 1;
    target.beginPath();
    target.moveTo(6, HUD_HEIGHT - 0.5);
    target.lineTo(width - 6, HUD_HEIGHT - 0.5);
    target.stroke();

    drawDialFace(
      target,
      scene.hudEarthCx,
      scene.hudDialY,
      scene.hudR,
      palette.text,
    );
    drawDialFace(
      target,
      scene.hudTravCx,
      scene.hudDialY,
      scene.hudR,
      palette.accent,
    );

    target.textBaseline = 'middle';
    target.font = mono(600, labelSize);
    target.fillStyle = palette.textSecondary;
    target.textAlign = 'left';
    target.fillText('EARTH T⊕', scene.hudTextX, labelY);
    target.textAlign = 'right';
    target.fillText('TRAV τ', scene.hudTextRightX, labelY);

    const travelling = currentResult.travelling;
    target.textAlign = 'center';
    target.fillStyle = palette.muted;
    target.fillText(travelling ? 'AGE GAP Δ' : 'EQUAL AGING', width / 2, labelY);
    target.font = mono(500, subSize);
    target.fillText(
      travelling ? `drag ↔ β · ${scene.dialLabel}` : 'v = 0 · no round trip',
      width / 2,
      subY,
    );
    target.restore();
  }

  function rebuildModel(): void {
    currentResult = twinParadoxResult(runState.v, runState.L);
    pulseSets = buildPulseSets(
      runState.v,
      runState.L,
      currentResult.travelling ? currentResult.earthYears : Number.POSITIVE_INFINITY,
      currentResult.travelling
        ? currentResult.travellerYears
        : Number.POSITIVE_INFINITY,
    );
  }

  function buildBase(): void {
    baseLayer.width = canvas.width;
    baseLayer.height = canvas.height;
    const target: CanvasRenderingContext2D = maybeBaseCtx!;
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.globalAlpha = 1;
    target.setLineDash(NO_DASH);
    target.fillStyle = palette.viewport;
    target.fillRect(0, 0, baseLayer.width, baseLayer.height);
    target.setTransform(dpr, 0, 0, dpr, 0, 0);

    scene = computeScene(width, height, runState);
    rebuildModel();

    drawBackground(target);
    drawGrid(target);
    if (currentResult.travelling) {
      drawLightCones(target);
      drawPulseRays(target);
      drawWorldlinesBase(target);
      drawAxes(target);
      drawAnnotations(target);
    } else {
      drawNoTripBase(target);
    }
    if (scene.hud) drawHudBase(target);
    else drawSidePanelBase(target);

    target.setLineDash(NO_DASH);
    target.globalAlpha = 1;
  }

  function drawTrails(target: CanvasRenderingContext2D, p: number): void {
    if (!currentResult.travelling) return;
    const beta = runState.v;
    const L = runState.L;
    const total = currentResult.earthYears;
    const tHalf = total / 2;
    const tNow = p * total;
    if (tNow <= 1e-6) return;
    const xNow = travellerPositionAtEarthTimeYears(
      Math.min(Math.max(tNow, 0), total),
      L,
      beta,
    );
    const earthX = px(0);
    const earthBaseY = py(0);
    const earthNowY = py(tNow);
    const segmentCount = scene.compact ? 12 : 18;

    target.save();
    target.lineCap = 'round';
    target.lineJoin = 'round';

    // Earth trail glow and fading segmented core.
    target.strokeStyle = palette.text;
    target.globalAlpha = 0.05;
    target.lineWidth = 9;
    target.beginPath();
    target.moveTo(earthX, earthBaseY);
    target.lineTo(earthX, earthNowY);
    target.stroke();
    target.globalAlpha = 0.13;
    target.lineWidth = 4.5;
    target.beginPath();
    target.moveTo(earthX, earthBaseY);
    target.lineTo(earthX, earthNowY);
    target.stroke();
    for (let i = 0; i < segmentCount; i += 1) {
      const t0 = tNow * (i / segmentCount);
      const t1 = tNow * ((i + 1) / segmentCount);
      const q = (i + 0.5) / segmentCount;
      target.globalAlpha = 0.14 + 0.82 * q;
      target.lineWidth = 1.4 + 0.9 * q;
      target.beginPath();
      target.moveTo(earthX, py(t0));
      target.lineTo(earthX, py(t1));
      target.stroke();
    }

    // Traveller trail glow and fading segmented core.
    const travX = px(xNow);
    target.strokeStyle = palette.accent;
    target.globalAlpha = 0.07;
    target.lineWidth = 10;
    target.beginPath();
    target.moveTo(earthX, earthBaseY);
    if (tNow > tHalf) target.lineTo(px(L), py(tHalf));
    target.lineTo(travX, earthNowY);
    target.stroke();
    target.globalAlpha = 0.15;
    target.lineWidth = 5;
    target.beginPath();
    target.moveTo(earthX, earthBaseY);
    if (tNow > tHalf) target.lineTo(px(L), py(tHalf));
    target.lineTo(travX, earthNowY);
    target.stroke();

    let prevT = 0;
    let prevX = 0;
    for (let i = 0; i < segmentCount; i += 1) {
      const t1 = tNow * ((i + 1) / segmentCount);
      const x1 = travellerPositionAtEarthTimeYears(
        Math.min(t1, total),
        L,
        beta,
      );
      const q = (i + 0.5) / segmentCount;
      target.globalAlpha = 0.14 + 0.82 * q;
      target.lineWidth = 1.5 + 1.0 * q;
      target.beginPath();
      target.moveTo(px(prevX), py(prevT));
      target.lineTo(px(x1), py(t1));
      target.stroke();
      prevT = t1;
      prevX = x1;
    }
    target.restore();
  }

  function drawSimultaneity(
    target: CanvasRenderingContext2D,
    p: number,
  ): void {
    if (!currentResult.travelling) return;
    const beta = runState.v;
    const L = runState.L;
    const total = currentResult.earthYears;
    const tHalf = total / 2;
    const tNow = clamp(p * total, 0, total);
    if (tNow <= 0) return;
    const xNow = travellerPositionAtEarthTimeYears(
      Math.min(tNow, total),
      L,
      beta,
    );

    target.save();
    target.lineWidth = 1;

    if (xNow > 1e-4 * L) {
      target.strokeStyle = palette.textSecondary;
      target.globalAlpha = 0.62;
      target.setLineDash(DASH_EARTH_NOW);
      target.beginPath();
      target.moveTo(px(0), py(tNow));
      target.lineTo(px(xNow), py(tNow));
      target.stroke();
    }

    const slope = tNow <= tHalf ? beta : -beta;
    let xMin = 0;
    let xMax = L;
    if (slope > 0) {
      xMin = Math.max(xMin, xNow - tNow / slope);
      xMax = Math.min(xMax, xNow + (total - tNow) / slope);
    } else if (slope < 0) {
      const q = -slope;
      xMin = Math.max(xMin, xNow - (total - tNow) / q);
      xMax = Math.min(xMax, xNow + tNow / q);
    }
    if (xMax > xMin + 1e-6) {
      const tA = tNow + slope * (xMin - xNow);
      const tB = tNow + slope * (xMax - xNow);
      target.strokeStyle = palette.accent;
      target.globalAlpha = 0.56;
      target.setLineDash(DASH_TRAV_NOW);
      target.beginPath();
      target.moveTo(px(xMin), py(tA));
      target.lineTo(px(xMax), py(tB));
      target.stroke();

      target.setLineDash(NO_DASH);
      target.globalAlpha = 0.055;
      target.lineWidth = 5;
      target.beginPath();
      target.moveTo(px(xMin), py(tA));
      target.lineTo(px(xMax), py(tB));
      target.stroke();

      const tIntercept = tNow - slope * xNow;
      if (
        xNow > 0.02 * L &&
        tIntercept > 0.02 * total &&
        tIntercept < total - 0.02 * total
      ) {
        target.strokeStyle = palette.accent;
        target.globalAlpha = 0.72;
        target.lineWidth = 1.1;
        target.beginPath();
        target.arc(
          px(0),
          py(tIntercept),
          scene.compact ? 2.2 : 2.8,
          0,
          TAU,
        );
        target.stroke();
      }
    }
    target.setLineDash(NO_DASH);
    target.restore();
  }

  function drawPulseDotsForSet(
    target: CanvasRenderingContext2D,
    set: PulseSet,
    tNow: number,
  ): void {
    for (let i = 0; i < set.count; i += 1) {
      const et = set.emissionT[i] ?? 0;
      const at = set.arrivalT[i] ?? 0;
      if (at <= et || tNow <= et || tNow >= at) continue;
      const frac = (tNow - et) / (at - et);
      const ex = set.emissionX[i] ?? 0;
      const ax = set.arrivalX[i] ?? 0;
      const x = ex + (ax - ex) * frac;
      const color =
        (set.redshift[i] ?? 0) === 1 ? palette.warm : palette.coolShift;
      const cx = px(x);
      const cy = py(tNow);
      target.fillStyle = color;
      target.globalAlpha = 0.16;
      target.beginPath();
      target.arc(cx, cy, scene.compact ? 4.2 : 5.2, 0, TAU);
      target.fill();
      target.globalAlpha = 0.95;
      target.beginPath();
      target.arc(cx, cy, scene.compact ? 1.4 : 1.7, 0, TAU);
      target.fill();
    }
  }

  function drawInFlightPulses(
    target: CanvasRenderingContext2D,
    p: number,
  ): void {
    if (!runState.signals || !currentResult.travelling) return;
    const tNow = p * currentResult.earthYears;
    if (tNow <= 0) return;
    target.save();
    drawPulseDotsForSet(target, pulseSets.earth, tNow);
    drawPulseDotsForSet(target, pulseSets.traveller, tNow);
    target.restore();
  }

  function drawHeads(target: CanvasRenderingContext2D, p: number): void {
    if (!currentResult.travelling) return;
    const beta = runState.v;
    const L = runState.L;
    const total = currentResult.earthYears;
    const tNow = clamp(p * total, 0, total);
    const xNow = travellerPositionAtEarthTimeYears(
      Math.min(tNow, total),
      L,
      beta,
    );
    const earthX = px(0);
    const nowY = py(tNow);
    const travX = px(xNow);

    target.save();

    // Earth head.
    target.fillStyle = palette.text;
    target.globalAlpha = 0.09;
    target.beginPath();
    target.arc(earthX, nowY, scene.compact ? 7 : 9, 0, TAU);
    target.fill();
    target.globalAlpha = 0.18;
    target.beginPath();
    target.arc(earthX, nowY, scene.compact ? 4 : 5, 0, TAU);
    target.fill();
    target.globalAlpha = 1;
    target.strokeStyle = palette.viewport;
    target.lineWidth = 1.2;
    target.beginPath();
    target.arc(earthX, nowY, scene.compact ? 2.6 : 3, 0, TAU);
    target.fill();
    target.stroke();

    // Traveller head.
    target.fillStyle = palette.accent;
    target.globalAlpha = 0.1;
    target.beginPath();
    target.arc(travX, nowY, scene.compact ? 8 : 10, 0, TAU);
    target.fill();
    target.globalAlpha = 0.2;
    target.beginPath();
    target.arc(travX, nowY, scene.compact ? 4.4 : 5.5, 0, TAU);
    target.fill();
    target.globalAlpha = 1;
    target.strokeStyle = palette.viewport;
    target.lineWidth = 1.2;
    target.beginPath();
    target.arc(travX, nowY, scene.compact ? 2.9 : 3.3, 0, TAU);
    target.fill();
    target.stroke();

    // Dynamic "now" tags stay near the moving heads and out of the reunion
    // annotations; the panel clocks carry the exact times.
    if (tNow > 0.01 * total && tNow < 0.88 * total) {
      const labelSize = scene.compact ? 6.2 : 9;
      knockoutLabel(
        target,
        'EARTH NOW',
        earthX - (scene.compact ? 8 : 9),
        nowY - (scene.compact ? 11 : 13),
        'right',
        palette.textSecondary,
        labelSize,
        500,
        0.78,
      );
      knockoutLabel(
        target,
        'TRAVELLER NOW',
        travX + (scene.compact ? 8 : 10),
        nowY,
        'left',
        palette.accent,
        labelSize,
        500,
        0.78,
      );
    }
    target.restore();
  }

  function drawHandleHighlight(target: CanvasRenderingContext2D): void {
    if (!currentResult.travelling) return;
    if (dragMode !== 'distance' && !hoverHandle) return;
    const tx = px(runState.L);
    const ty = py(currentResult.earthYears / 2);
    const radius =
      (scene.compact ? 4.4 : 5.1) + (scene.compact ? 6 : 8);
    target.save();
    target.strokeStyle = palette.accent;
    target.globalAlpha = dragMode === 'distance' ? 0.95 : 0.65;
    target.lineWidth = dragMode === 'distance' ? 1.6 : 1.2;
    target.beginPath();
    target.arc(tx, ty, radius, 0, TAU);
    target.stroke();
    target.restore();
  }

  function drawDialHand(
    target: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    valueYears: number,
    color: string,
  ): void {
    const revs = valueYears / scene.dialYearsPerRev;
    const frac = ((revs % 1) + 1) % 1;
    const start = -Math.PI / 2;
    const angle = start + frac * TAU;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const tail = r * 0.16;
    const tip = r * 0.68;
    const x0 = cx - cos * tail;
    const y0 = cy - sin * tail;
    const x1 = cx + cos * tip;
    const y1 = cy + sin * tip;

    target.save();
    target.lineCap = 'round';
    if (frac > 0.001) {
      target.strokeStyle = color;
      target.globalAlpha = 0.2;
      target.lineWidth = Math.max(1.4, r * 0.06);
      target.beginPath();
      target.arc(cx, cy, r * 0.6, start, angle, false);
      target.stroke();
    }
    target.strokeStyle = color;
    target.globalAlpha = 0.16;
    target.lineWidth = Math.max(4, r * 0.18);
    target.beginPath();
    target.moveTo(x0, y0);
    target.lineTo(x1, y1);
    target.stroke();
    target.globalAlpha = 0.95;
    target.lineWidth = Math.max(1.3, r * 0.06);
    target.beginPath();
    target.moveTo(x0, y0);
    target.lineTo(x1, y1);
    target.stroke();

    target.globalAlpha = 1;
    target.fillStyle = palette.viewport;
    target.strokeStyle = color;
    target.lineWidth = 1.2;
    target.beginPath();
    target.arc(cx, cy, Math.max(1.8, r * 0.11), 0, TAU);
    target.fill();
    target.stroke();
    target.fillStyle = color;
    target.beginPath();
    target.arc(cx, cy, Math.max(0.8, r * 0.035), 0, TAU);
    target.fill();
    target.restore();
  }

  function drawPanelLive(target: CanvasRenderingContext2D, p: number): void {
    const result = currentResult;
    const travelling = result.travelling;
    const elapsedEarth = travelling ? p * result.earthYears : 0;
    const elapsedTrav = travelling ? p * result.travellerYears : 0;
    const gap = travelling ? p * result.differenceYears : 0;

    target.save();
    target.textBaseline = 'middle';
    target.globalAlpha = 1;

    if (scene.hud) {
      const valueSize = width < 360 ? 11.5 : 12.5;
      const gapSize = width < 360 ? 12.5 : 13.5;
      const subSize = width < 360 ? 6.8 : 7.4;
      const valueY = HUD_HEIGHT * 0.55;
      const subY = HUD_HEIGHT - 9;

      drawDialHand(
        target,
        scene.hudEarthCx,
        scene.hudDialY,
        scene.hudR,
        elapsedEarth,
        palette.text,
      );
      drawDialHand(
        target,
        scene.hudTravCx,
        scene.hudDialY,
        scene.hudR,
        elapsedTrav,
        palette.accent,
      );

      target.textAlign = 'left';
      target.font = mono(700, valueSize);
      target.fillStyle = travelling ? palette.text : palette.textSecondary;
      target.fillText(
        travelling ? formatClock(elapsedEarth) : '∞',
        scene.hudTextX,
        valueY,
      );
      target.font = mono(500, subSize);
      target.fillStyle = palette.muted;
      target.fillText(
        travelling ? `→ ${formatClock(result.earthYears)}` : 'no trip',
        scene.hudTextX,
        subY,
      );

      target.textAlign = 'right';
      target.font = mono(700, valueSize);
      target.fillStyle = travelling ? palette.accent : palette.textSecondary;
      target.fillText(
        travelling ? formatClock(elapsedTrav) : '∞',
        scene.hudTextRightX,
        valueY,
      );
      target.font = mono(500, subSize);
      target.fillStyle = palette.muted;
      target.fillText(
        travelling ? `→ ${formatClock(result.travellerYears)}` : 'no trip',
        scene.hudTextRightX,
        subY,
      );

      target.textAlign = 'center';
      target.font = mono(700, gapSize);
      target.fillStyle = travelling ? palette.accent : palette.textSecondary;
      target.fillText(formatGap(gap), width / 2, valueY);
      target.restore();
      return;
    }

    const layout = scene.side;
    if (!layout) {
      target.restore();
      return;
    }

    drawDialHand(
      target,
      layout.earthCx,
      layout.dialCenterY,
      layout.dialR,
      elapsedEarth,
      palette.text,
    );
    drawDialHand(
      target,
      layout.travCx,
      layout.dialCenterY,
      layout.dialR,
      elapsedTrav,
      palette.accent,
    );

    target.textAlign = 'center';
    target.font = mono(700, layout.valueSize);
    target.fillStyle = travelling ? palette.text : palette.textSecondary;
    target.fillText(
      travelling ? formatClock(elapsedEarth) : '∞',
      layout.earthCx,
      layout.valueY,
    );
    target.fillStyle = travelling ? palette.accent : palette.textSecondary;
    target.fillText(
      travelling ? formatClock(elapsedTrav) : '∞',
      layout.travCx,
      layout.valueY,
    );

    target.font = mono(500, layout.finalSize);
    target.fillStyle = palette.muted;
    target.fillText(
      travelling ? `→ ${formatClock(result.earthYears)}` : 'no trip',
      layout.earthCx,
      layout.finalY,
    );
    target.fillText(
      travelling ? `→ ${formatClock(result.travellerYears)}` : 'no trip',
      layout.travCx,
      layout.finalY,
    );

    target.textAlign = 'left';
    target.font = mono(700, layout.gapValueSize);
    target.fillStyle = travelling ? palette.accent : palette.textSecondary;
    target.fillText(formatGap(gap), layout.rightX, layout.gapValueY);

    target.font = mono(500, layout.tinySize);
    target.fillStyle = palette.muted;
    target.fillText(
      travelling
        ? `reunion ${formatGap(result.differenceYears)}`
        : 'equal ages',
      layout.rightX,
      layout.gapFinalY,
    );
    target.restore();
  }

  function drawOverlay(): void {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.setLineDash(NO_DASH);
    ctx.drawImage(baseLayer, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const p = displayProgress;
    if (currentResult.travelling) {
      drawTrails(ctx, p);
      drawSimultaneity(ctx, p);
      drawInFlightPulses(ctx, p);
      drawHeads(ctx, p);
      drawHandleHighlight(ctx);
    }
    drawPanelLive(ctx, p);
  }

  function resetPlayhead(): void {
    progress = 0;
    displayProgress = 0;
  }

  function continuous(): boolean {
    return (
      !reducedMotion &&
      controls.playing &&
      visible &&
      currentResult.travelling &&
      runState.v > 0
    );
  }

  function scheduleFrame(): void {
    if (destroyed || rafId || !sized) return;
    rafId = requestAnimationFrame(tick);
  }

  function tick(now: number): void {
    rafId = 0;
    if (destroyed || !sized) return;
    if (continuous()) {
      if (!lastFrame) lastFrame = now;
      const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
      lastFrame = now;
      progress = Math.min(1, progress + dt / TRIP_VISUAL_SECONDS);
      displayProgress +=
        (progress - displayProgress) * (1 - Math.exp(-dt * SMOOTH_RATE));
      if (progress >= 1) {
        progress = 1;
        displayProgress = 1;
        lastFrame = 0;
        drawOverlay();
        controller.setPlaying(false);
        return;
      }
      drawOverlay();
      scheduleFrame();
      return;
    }
    lastFrame = 0;
    drawOverlay();
  }

  let sized = false;

  function resize(): boolean {
    const rect = canvas.getBoundingClientRect();
    const nextW = Math.max(1, Math.round(rect.width));
    const nextH = Math.max(1, Math.round(rect.height));
    if (nextW < 2 || nextH < 2) {
      layoutRetry.schedule();
      return false;
    }
    const nextDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    if (sized && nextW === width && nextH === height && nextDpr === dpr) {
      return true;
    }
    width = nextW;
    height = nextH;
    dpr = nextDpr;
    const pixelW = Math.max(1, Math.round(width * dpr));
    const pixelH = Math.max(1, Math.round(height * dpr));
    canvas.width = pixelW;
    canvas.height = pixelH;
    sized = true;
    buildBase();
    if (!continuous()) {
      lastFrame = 0;
    }
    return true;
  }

  const layoutRetry = createLayoutRetry(() => {
    if (destroyed) return;
    if (resize()) scheduleFrame();
  });

  function setCursor(next: string): void {
    if (canvas.style.cursor !== next) canvas.style.cursor = next;
  }

  function panelRegionHit(x: number, y: number): boolean {
    if (scene.hud) return false;
    return (
      x >= scene.panelX &&
      x <= scene.panelX + scene.panelW &&
      y >= scene.panelY &&
      y <= scene.panelY + scene.panelH + 10
    );
  }

  function turnaroundHit(x: number, y: number): boolean {
    if (!currentResult.travelling) return false;
    const tx = px(runState.L);
    const ty = py(currentResult.earthYears / 2);
    const reach = scene.compact ? 20 : 16;
    return Math.hypot(x - tx, y - ty) <= reach;
  }

  function updateCursor(clientX?: number, clientY?: number): void {
    if (dragMode === 'distance') {
      setCursor('grabbing');
      return;
    }
    if (dragMode === 'speed') {
      setCursor('ew-resize');
      return;
    }
    if (clientX !== undefined && clientY !== undefined) {
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      if (panelRegionHit(x, y) || (scene.hud && y < HUD_HEIGHT)) {
        if (hoverHandle) {
          hoverHandle = false;
          scheduleFrame();
        }
        setCursor('default');
        return;
      }
      const overHandle = turnaroundHit(x, y);
      if (overHandle !== hoverHandle) {
        hoverHandle = overHandle;
        scheduleFrame();
      }
      setCursor(overHandle ? 'grab' : 'ew-resize');
      return;
    }
    if (hoverHandle) {
      setCursor('grab');
      return;
    }
    setCursor('ew-resize');
  }

  let dragScale = 30;
  let dragSpeedSpan = 220;

  function onPointerDown(event: PointerEvent): void {
    if (destroyed) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.pointerType === 'mouse' && document.activeElement !== canvas) {
      canvas.focus({ preventScroll: true });
    }
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (panelRegionHit(x, y)) return;
    if (scene.hud && y < HUD_HEIGHT) return;

    const handle = turnaroundHit(x, y);
    dragMode = handle ? 'distance' : 'speed';
    dragPointerId = event.pointerId;
    dragStartX = event.clientX;
    dragStartV = runState.v;
    dragStartL = runState.L;
    dragScale = Math.max(10, scene.scale > 0 ? scene.scale : 28);
    dragSpeedSpan = scene.hud
      ? clamp(width * 0.62, 120, 240)
      : clamp((scene.x1 - scene.x0) * 0.78, 150, 320);
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture can fail if the pointer is already gone.
    }
    updateCursor();
    scheduleFrame();
    if (event.pointerType !== 'mouse') event.preventDefault();
  }

  function onPointerMove(event: PointerEvent): void {
    if (destroyed) return;
    if (dragMode === 'none' || dragPointerId !== event.pointerId) {
      if (event.pointerType !== 'touch') updateCursor(event.clientX, event.clientY);
      return;
    }
    const dx = event.clientX - dragStartX;
    if (dragMode === 'distance') {
      if (Math.abs(dx) < 1) return;
      controller.setDistance(dragStartL + dx / dragScale);
    } else {
      const range = TWIN_PARADOX_LIMITS.v.max - TWIN_PARADOX_LIMITS.v.min;
      controller.setSpeed(dragStartV + (dx / dragSpeedSpan) * range);
    }
  }

  function onPointerUp(event: PointerEvent): void {
    if (dragPointerId !== event.pointerId) return;
    dragMode = 'none';
    dragPointerId = null;
    try {
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore capture release errors on cancelled pointers.
    }
    controller.flushUrl();
    updateCursor(event.clientX, event.clientY);
    scheduleFrame();
  }

  function onPointerCancel(event: PointerEvent): void {
    if (dragPointerId !== event.pointerId) return;
    dragMode = 'none';
    dragPointerId = null;
    controller.flushUrl();
    scheduleFrame();
  }

  function onPointerLeave(): void {
    if (dragMode !== 'none') return;
    if (hoverHandle) {
      hoverHandle = false;
      scheduleFrame();
    }
    setCursor('ew-resize');
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const speedStep = event.shiftKey
      ? TWIN_PARADOX_LIMITS.v.step * 5
      : TWIN_PARADOX_LIMITS.v.step;
    const distanceStep = event.shiftKey
      ? TWIN_PARADOX_LIMITS.L.step * 2
      : TWIN_PARADOX_LIMITS.L.step;
    let handled = true;
    switch (event.key) {
      case 'ArrowRight':
        controller.setSpeed(runState.v + speedStep);
        break;
      case 'ArrowLeft':
        controller.setSpeed(runState.v - speedStep);
        break;
      case 'ArrowUp':
        controller.setDistance(runState.L + distanceStep);
        break;
      case 'ArrowDown':
        controller.setDistance(runState.L - distanceStep);
        break;
      default:
        handled = false;
    }
    if (handled) {
      event.preventDefault();
      controller.flushUrl();
      scheduleFrame();
    }
  }

  function onRunState(next: TwinParadoxRunState): void {
    const changed =
      next.v !== runState.v ||
      next.L !== runState.L ||
      next.signals !== runState.signals;
    runState = next;
    if (!changed) return;
    resetPlayhead();
    lastFrame = 0;
    if (sized) buildBase();
    scheduleFrame();
  }

  function onControls(next: TwinParadoxControlState): void {
    if (next.resetToken !== lastResetToken) {
      lastResetToken = next.resetToken;
      resetPlayhead();
    }
    const wasPlaying = controls.playing;
    controls = next;
    if (next.playing && !wasPlaying) lastFrame = 0;
    scheduleFrame();
  }

  const unsubscribeRun = controller.subscribeRunState(onRunState);
  const unsubscribeControls = controller.subscribeControls(onControls);

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('keydown', onKeyDown);

  const resizeObserver =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          if (destroyed) return;
          if (resize()) scheduleFrame();
          else layoutRetry.schedule();
        });
  resizeObserver?.observe(canvas);
  if (canvas.parentElement) resizeObserver?.observe(canvas.parentElement);

  let intersecting = true;
  const intersectionObserver =
    typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(
          (entries) => {
            intersecting = entries.some((entry) => entry.isIntersecting);
            visible = intersecting && !document.hidden;
            if (visible) {
              lastFrame = 0;
              scheduleFrame();
            } else if (rafId) {
              cancelAnimationFrame(rafId);
              rafId = 0;
              lastFrame = 0;
            }
          },
          { threshold: 0.01 },
        );
  intersectionObserver?.observe(canvas);

  function onVisibilityChange(): void {
    visible = !document.hidden && intersecting;
    if (!visible) {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      lastFrame = 0;
      return;
    }
    lastFrame = 0;
    scheduleFrame();
  }
  document.addEventListener('visibilitychange', onVisibilityChange);

  function onReducedMotionChange(): void {
    reducedMotion = reducedMotionQuery?.matches ?? false;
    if (reducedMotion) {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      lastFrame = 0;
      displayProgress = progress;
      scheduleFrame();
      return;
    }
    lastFrame = 0;
    scheduleFrame();
  }
  reducedMotionQuery?.addEventListener?.('change', onReducedMotionChange);

  function onWindowResize(): void {
    if (destroyed) return;
    if (resize()) scheduleFrame();
    else layoutRetry.schedule();
  }
  window.addEventListener('resize', onWindowResize, { passive: true });

  resize();
  updateCursor();
  scheduleFrame();

  return {
    refresh() {
      if (destroyed) return;
      if (resize()) scheduleFrame();
      else layoutRetry.schedule();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      layoutRetry.cancel();
      unsubscribeRun();
      unsubscribeControls();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('keydown', onKeyDown);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', onWindowResize);
      reducedMotionQuery?.removeEventListener?.('change', onReducedMotionChange);
    },
  };
}
