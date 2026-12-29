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
const DIAL_MINOR_TICKS = 60;
const NO_DASH: number[] = [];
const DASH_EARTH_NOW: number[] = [4, 7];
const DASH_TRAV_NOW: number[] = [6, 4];
const DASH_HANDLE: number[] = [2, 3];
const DUST_COUNT = 34;
const WAKE_COUNT_DESKTOP = 16;
const WAKE_COUNT_COMPACT = 9;
const TURN_SEGMENTS = [
  { start: 0.14, len: 0.17, speed: 0.55, alpha: 0.5 },
  { start: 0.46, len: 0.13, speed: -0.4, alpha: 0.36 },
  { start: 0.7, len: 0.2, speed: 0.32, alpha: 0.28 },
] as const;

type Rgb = [number, number, number];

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
  viewportRgb: Rgb;
  surfaceRgb: Rgb;
  surfaceRaisedRgb: Rgb;
  borderRgb: Rgb;
  borderStrongRgb: Rgb;
  textRgb: Rgb;
  textSecondaryRgb: Rgb;
  mutedRgb: Rgb;
  accentRgb: Rgb;
  warmRgb: Rgb;
  coolRgb: Rgb;
  warmCore: string;
  coolCore: string;
  coneBeam: string;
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
  const candidates = [
    1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300,
    400, 500, 750, 1000, 1500, 2000, 3000, 5000,
  ];
  // Fit the whole round trip inside one dial revolution. Both chronometers
  // then share one angular scale, so their hand separation is the age gap.
  for (const candidate of candidates) {
    if (totalYears <= candidate + 1e-9) {
      return { years: candidate, label: `${candidate} yr/rev` };
    }
  }
  return { years: 5000, label: '5000 yr/rev' };
}

function parseHexColor(value: string, fallback: Rgb): Rgb {
  const input = value.trim().toLowerCase();
  if (input.startsWith('#')) {
    const hex = input.slice(1);
    if (hex.length === 3) {
      const r = Number.parseInt(hex[0]! + hex[0]!, 16);
      const g = Number.parseInt(hex[1]! + hex[1]!, 16);
      const b = Number.parseInt(hex[2]! + hex[2]!, 16);
      if ([r, g, b].every(Number.isFinite)) return [r, g, b];
    } else if (hex.length >= 6) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      if ([r, g, b].every(Number.isFinite)) return [r, g, b];
    }
  }
  return fallback;
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function rgbaCss(rgb: Rgb, alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

interface DustMote {
  u: number;
  v: number;
  depth: number;
  radius: number;
  phase: number;
  speed: number;
  cool: number;
}

const DUST_MOTES: DustMote[] = (() => {
  const motes: DustMote[] = [];
  for (let i = 0; i < DUST_COUNT; i += 1) {
    motes.push({
      u: hash01(i * 13 + 3, 5, 41),
      v: hash01(i * 7 + 11, 19, 43),
      depth: 0.35 + hash01(i * 5 + 2, 23, 47) * 0.65,
      radius: 0.35 + hash01(i * 9 + 1, 29, 53) * 0.85,
      phase: hash01(i * 3 + 7, 31, 59) * TAU,
      speed: 0.35 + hash01(i * 11 + 4, 37, 61) * 0.8,
      cool: hash01(i * 17 + 6, 43, 67) > 0.72 ? 1 : 0,
    });
  }
  return motes;
})();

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

  const innerW = panelW - pad * 2;
  const columnGap = dense ? 10 : 14;
  const leftWidth = Math.floor((innerW - columnGap) * 0.56);
  const rightWidth = innerW - columnGap - leftWidth;
  const leftX = panelX + pad;
  const rightX = leftX + leftWidth + columnGap;
  const dialBand = leftWidth / 2;

  const titleY = panelY + pad + titleSize * 0.5;
  const divider1Y = titleY + titleSize * 0.5 + (dense ? 5 : 6);
  const contentTop = divider1Y + (dense ? 6 : 8);

  const dialLabelY = contentTop + labelSize * 0.55;
  // Two bezel-separated dials must fit side by side within the left column.
  const dialR = Math.max(
    16,
    Math.min(dense ? 26 : 36, Math.floor((dialBand - (dense ? 7 : 10)) / 2)),
  );
  const dialCenterY =
    dialLabelY + labelSize * 0.5 + (dense ? 4 : 6) + dialR;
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
  const surface = styles.getPropertyValue('--color-surface').trim() || bg;
  const surfaceRaised =
    styles.getPropertyValue('--color-surface-raised').trim() || bg;
  const border = styles.getPropertyValue('--color-border').trim() || accent;
  const borderStrong =
    styles.getPropertyValue('--color-border-strong').trim() || accent;
  const text = styles.getPropertyValue('--color-text').trim() || accent;
  const textSecondary =
    styles.getPropertyValue('--color-text-secondary').trim() || accent;
  const muted = styles.getPropertyValue('--color-muted').trim() || accent;
  const warm = styles.getPropertyValue('--color-spin-minus').trim() || accent;
  const coolShift =
    styles.getPropertyValue('--color-phosphor-cyan').trim() || accent;

  const accentRgb = parseHexColor(accent, [229, 169, 60]);
  const textRgb = parseHexColor(text, [237, 237, 237]);
  const warmRgb = parseHexColor(warm, [245, 158, 11]);
  const coolRgb = parseHexColor(coolShift, [56, 189, 248]);
  // Hot cores are derived from existing tokens rather than new colors.
  const warmCoreRgb = mixRgb(warmRgb, textRgb, 0.42);
  const coolCoreRgb = mixRgb(coolRgb, textRgb, 0.46);
  const coneRgb = mixRgb(coolRgb, textSecondary ? parseHexColor(textSecondary, [157, 163, 174]) : coolRgb, 0.35);

  return {
    viewport,
    bg,
    surface,
    surfaceRaised,
    border,
    borderStrong,
    text,
    textSecondary,
    muted,
    accent,
    warm,
    coolShift,
    fontMono:
      styles.getPropertyValue('--font-mono').trim() ||
      'ui-monospace, SFMono-Regular, Menlo, monospace',
    viewportRgb: parseHexColor(viewport, [5, 6, 7]),
    surfaceRgb: parseHexColor(surface, [18, 20, 23]),
    surfaceRaisedRgb: parseHexColor(surfaceRaised, [24, 27, 32]),
    borderRgb: parseHexColor(border, [34, 38, 44]),
    borderStrongRgb: parseHexColor(borderStrong, [47, 52, 60]),
    textRgb,
    textSecondaryRgb: parseHexColor(textSecondary, [157, 163, 174]),
    mutedRgb: parseHexColor(muted, [99, 106, 117]),
    accentRgb,
    warmRgb,
    coolRgb,
    warmCore: rgbaCss(warmCoreRgb, 1),
    coolCore: rgbaCss(coolCoreRgb, 1),
    coneBeam: rgbaCss(coneRgb, 1),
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
  let visualTime = 0;
  let width = 1;
  let height = 1;
  let dpr = 1;
  let scene: Scene = computeScene(1, 1, runState);
  let rafId = 0;
  let lastFrame = 0;
  let visible = true;
  let destroyed = false;
  const coneSegments = new Float64Array(16);
  let coneSegmentCount = 0;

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

    // Three deterministic depth layers of deep-space dust. Cells are
    // quantised so resizing is stable and the field never turns into a noisy
    // random cloud.
    const layers = [
      { cell: 42, presence: 0.5, minR: 0.28, maxR: 0.62, minA: 0.035, maxA: 0.11, salt: 7 },
      { cell: 78, presence: 0.58, minR: 0.45, maxR: 0.95, minA: 0.06, maxA: 0.2, salt: 17 },
      { cell: 136, presence: 0.72, minR: 0.8, maxR: 1.35, minA: 0.14, maxA: 0.32, salt: 29 },
    ];
    for (let layer = 0; layer < layers.length; layer += 1) {
      const spec = layers[layer]!;
      const cell = spec.cell;
      const cols = Math.ceil(width / cell) + 1;
      const rows = Math.ceil(height / cell) + 1;
      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          const salt = spec.salt;
          const presence = hash01(col, row, salt);
          if (presence < spec.presence) continue;
          const x = (col + hash01(col, row, salt + 1) * 0.88) * cell;
          const y = (row + hash01(col, row, salt + 2) * 0.88) * cell;
          if (x < 0 || x > width || y < 0 || y > height) continue;
          const t = hash01(col, row, salt + 3);
          const radius = spec.minR + t * (spec.maxR - spec.minR);
          const alpha =
            spec.minA +
            (presence - spec.presence) * (spec.maxA - spec.minA) * 2.4;
          const cool = hash01(col, row, salt + 4) > 0.78;
          target.fillStyle = cool ? palette.coolShift : palette.textSecondary;
          target.globalAlpha = clamp(alpha, spec.minA, spec.maxA);
          if (layer === 2 && t > 0.72) {
            target.beginPath();
            target.arc(x, y, radius * 3.1, 0, TAU);
            target.globalAlpha = clamp(alpha * 0.22, 0.01, 0.08);
            target.fill();
          }
          target.globalAlpha = clamp(alpha, spec.minA, spec.maxA);
          target.beginPath();
          target.arc(x, y, radius, 0, TAU);
          target.fill();
        }
      }
    }

    // A barely-there vignette anchors the diagram inside the bezel.
    const vignette = target.createRadialGradient(
      width * 0.46,
      height * 0.48,
      Math.min(width, height) * 0.18,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72,
    );
    vignette.addColorStop(0, rgbaCss(palette.viewportRgb, 0));
    vignette.addColorStop(1, rgbaCss(palette.viewportRgb, 0.72));
    target.globalAlpha = 1;
    target.fillStyle = vignette;
    target.fillRect(0, 0, width, height);
    target.globalAlpha = 1;
  }

  function drawDustOverlay(
    target: CanvasRenderingContext2D,
    time: number,
  ): void {
    // Near-layer dust motes drift with tiny parallax and twinkle, giving the
    // backdrop gentle depth without a busy particle cloud.
    target.save();
    for (let i = 0; i < DUST_MOTES.length; i += 1) {
      const mote = DUST_MOTES[i]!;
      const driftX =
        Math.sin(time * 0.09 * mote.speed + mote.phase) * 7 * mote.depth;
      const driftY =
        Math.cos(time * 0.07 * mote.speed + mote.phase * 1.3) * 4 * mote.depth;
      const x = mote.u * width + driftX;
      const y = mote.v * height + driftY;
      if (x < -4 || x > width + 4 || y < -4 || y > height + 4) continue;
      const twinkle =
        0.58 + 0.42 * Math.sin(time * (0.55 + mote.speed * 0.7) + mote.phase);
      const alpha = (0.1 + 0.26 * mote.depth) * twinkle;
      target.fillStyle = mote.cool ? palette.coolShift : palette.textSecondary;
      target.globalAlpha = alpha * 0.24;
      target.beginPath();
      target.arc(x, y, mote.radius * 3.4, 0, TAU);
      target.fill();
      target.globalAlpha = alpha;
      target.beginPath();
      target.arc(x, y, mote.radius * (0.65 + mote.depth * 0.5), 0, TAU);
      target.fill();
    }
    target.restore();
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
    target.lineCap = 'round';
    target.setLineDash(NO_DASH);
    coneSegmentCount = 0;

    const addBeam = (
      x0: number,
      t0: number,
      dx: number,
      dt: number,
      strength: number,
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
      const sx = px(xs);
      const sy = py(ts);
      const ex = px(xe);
      const ey = py(te);

      if (coneSegmentCount < 4) {
        const offset = coneSegmentCount * 4;
        coneSegments[offset] = sx;
        coneSegments[offset + 1] = sy;
        coneSegments[offset + 2] = ex;
        coneSegments[offset + 3] = ey;
        coneSegmentCount += 1;
      }

      const beam = target.createLinearGradient(sx, sy, ex, ey);
      beam.addColorStop(0, rgbaCss(palette.coolRgb, 0.2 * strength));
      beam.addColorStop(0.45, rgbaCss(palette.coolRgb, 0.075 * strength));
      beam.addColorStop(1, rgbaCss(palette.coolRgb, 0));

      const core = target.createLinearGradient(sx, sy, ex, ey);
      core.addColorStop(0, rgbaCss(palette.coolRgb, 0.62 * strength));
      core.addColorStop(0.42, rgbaCss(palette.coolRgb, 0.3 * strength));
      core.addColorStop(1, rgbaCss(palette.coolRgb, 0.03 * strength));

      const outerW = (scene.compact ? 10 : 14) * strength;
      target.strokeStyle = beam;
      target.lineWidth = outerW;
      target.beginPath();
      target.moveTo(sx, sy);
      target.lineTo(ex, ey);
      target.stroke();

      target.lineWidth = outerW * 0.36;
      target.beginPath();
      target.moveTo(sx, sy);
      target.lineTo(ex, ey);
      target.stroke();

      target.strokeStyle = core;
      target.lineWidth = 1.15;
      target.beginPath();
      target.moveTo(sx, sy);
      target.lineTo(ex, ey);
      target.stroke();

      // Faint hot filament inside the beam.
      const filament = target.createLinearGradient(sx, sy, ex, ey);
      filament.addColorStop(0, rgbaCss(palette.textRgb, 0.34 * strength));
      filament.addColorStop(0.5, rgbaCss(palette.textRgb, 0.09 * strength));
      filament.addColorStop(1, rgbaCss(palette.textRgb, 0));
      target.strokeStyle = filament;
      target.lineWidth = 0.65;
      target.beginPath();
      target.moveTo(sx, sy);
      target.lineTo(ex, ey);
      target.stroke();
    };

    addBeam(0, 0, 1, 1, 1);
    addBeam(0, total, 1, -1, 0.9);
    addBeam(L, tHalf, -1, 1, 0.85);
    addBeam(L, tHalf, -1, -1, 0.85);
    target.restore();
  }

  function drawConePackets(
    target: CanvasRenderingContext2D,
    time: number,
  ): void {
    if (!currentResult.travelling || coneSegmentCount === 0) return;
    target.save();
    for (let i = 0; i < coneSegmentCount; i += 1) {
      const offset = i * 4;
      const sx = coneSegments[offset]!;
      const sy = coneSegments[offset + 1]!;
      const ex = coneSegments[offset + 2]!;
      const ey = coneSegments[offset + 3]!;
      const f = (time * 0.13 + i * 0.23 + 0.12) % 1;
      const envelope = Math.sin(f * Math.PI);
      if (envelope < 0.04) continue;
      const x = sx + (ex - sx) * f;
      const y = sy + (ey - sy) * f;
      target.fillStyle = palette.coolShift;
      target.globalAlpha = 0.16 * envelope;
      target.beginPath();
      target.arc(x, y, 4.6, 0, TAU);
      target.fill();
      target.globalAlpha = 0.86 * envelope;
      target.fillStyle = palette.coolCore;
      target.beginPath();
      target.arc(x, y, 1.25, 0, TAU);
      target.fill();
    }
    target.restore();
  }

  function drawPulseRays(target: CanvasRenderingContext2D): void {
    if (!runState.signals || !currentResult.travelling) return;
    const totalPulses = pulseSets.earth.count + pulseSets.traveller.count;
    if (totalPulses === 0) return;

    const detailed = totalPulses <= 280;
    const alpha =
      totalPulses > 1600
        ? 0.03
        : totalPulses > 700
          ? 0.05
          : totalPulses > 280
            ? 0.085
            : totalPulses > 110
              ? 0.14
              : 0.23;
    const glowAlpha = alpha * 0.42;
    const amp = scene.compact ? 1.35 : 2.05;

    // Wavelength is stretched for receding (redshift) rays and compressed for
    // approaching (blueshift) rays, proportional to the Doppler factors.
    const redCycles = clamp(5 / currentResult.dopplerOutbound, 1.15, 4.2);
    const blueCycles = clamp(5 / currentResult.dopplerInbound, 5.5, 15);

    const strokeSet = (
      set: PulseSet,
      group: number,
      isTraveller: boolean,
    ): void => {
      if (set.count === 0) return;
      const glowColor = group === 1 ? palette.warm : palette.coolShift;
      const coreColor = group === 1 ? palette.warmCore : palette.coolCore;
      const cycles = group === 1 ? redCycles : blueCycles;
      const samples = detailed
        ? clamp(Math.ceil(cycles * (group === 1 ? 7 : 5.5)), 12, 86)
        : 2;

      const path = new Path2D();
      let added = false;
      for (let i = 0; i < set.count; i += 1) {
        if ((set.redshift[i] ?? 0) !== group) continue;
        const ex = px(set.emissionX[i] ?? 0);
        const ey = py(set.emissionT[i] ?? 0);
        const ax = px(set.arrivalX[i] ?? 0);
        const ay = py(set.arrivalT[i] ?? 0);
        const dx = ax - ex;
        const dy = ay - ey;
        const length = Math.hypot(dx, dy);
        if (length < 0.5) continue;
        added = true;
        if (!detailed) {
          path.moveTo(ex, ey);
          path.lineTo(ax, ay);
          continue;
        }
        const ux = dx / length;
        const uy = dy / length;
        const nx = -uy;
        const ny = ux;
        const phase = ((i * 1.73) % 1) * TAU * 0.35;
        for (let s = 0; s <= samples; s += 1) {
          const u = s / samples;
          const envelope = 0.22 + 0.78 * Math.sin(Math.PI * u);
          const wave =
            Math.sin(u * cycles * TAU + phase) * amp * envelope;
          const x = ex + dx * u + nx * wave;
          const y = ey + dy * u + ny * wave;
          if (s === 0) path.moveTo(x, y);
          else path.lineTo(x, y);
        }
      }
      if (!added) return;

      const weight = isTraveller ? 1.1 : 0.9;
      target.strokeStyle = glowColor;
      target.lineCap = detailed ? 'round' : 'butt';
      target.lineJoin = 'round';
      if (detailed) {
        target.globalAlpha = glowAlpha * weight;
        target.lineWidth = (group === 1 ? 4.2 : 3.4) * (isTraveller ? 1.08 : 0.95);
        target.stroke(path);
        target.globalAlpha = alpha * 0.32 * weight;
        target.lineWidth = 2.1;
        target.stroke(path);
        target.globalAlpha = Math.min(0.92, alpha * 2.5 * weight);
        target.strokeStyle = coreColor;
        target.lineWidth = group === 1 ? 1.15 : 1.0;
        target.stroke(path);
      } else {
        target.globalAlpha = alpha * weight * 1.1;
        target.lineWidth = 0.65 * (isTraveller ? 1.08 : 0.88);
        target.stroke(path);
      }
    };

    target.save();
    target.setLineDash(NO_DASH);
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

    // Full future worldlines sit faintly under the animated trail, with a
    // soft phosphor bed so the causal paths read as physical tracks.
    target.strokeStyle = palette.text;
    target.globalAlpha = 0.045;
    target.lineWidth = 8;
    target.beginPath();
    target.moveTo(px(0), py(0));
    target.lineTo(px(0), py(total));
    target.stroke();
    target.globalAlpha = 0.32;
    target.lineWidth = 1.25;
    target.beginPath();
    target.moveTo(px(0), py(0));
    target.lineTo(px(0), py(total));
    target.stroke();

    target.strokeStyle = palette.accent;
    target.globalAlpha = 0.055;
    target.lineWidth = 10;
    target.beginPath();
    target.moveTo(px(0), py(0));
    target.lineTo(px(L), py(tHalf));
    target.lineTo(px(0), py(total));
    target.stroke();
    target.globalAlpha = 0.24;
    target.lineWidth = 1.25;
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
    target.fillStyle = palette.accent;
    target.globalAlpha = 0.05;
    target.beginPath();
    target.arc(glowX, glowY, handleR + 22, 0, TAU);
    target.fill();
    target.globalAlpha = 0.1;
    target.beginPath();
    target.arc(glowX, glowY, handleR + 11, 0, TAU);
    target.fill();
    target.globalAlpha = 1;

    // Departure marker: launch beacon.
    target.fillStyle = palette.viewport;
    target.strokeStyle = palette.text;
    target.lineWidth = 1.4;
    target.beginPath();
    target.arc(px(0), py(0), scene.compact ? 3 : 3.6, 0, TAU);
    target.fill();
    target.stroke();
    target.globalAlpha = 0.65;
    target.lineWidth = 1;
    target.beginPath();
    target.arc(px(0), py(0), scene.compact ? 5.4 : 6.4, 0, TAU);
    target.stroke();
    target.globalAlpha = 1;

    // Reunion marker.
    target.fillStyle = palette.viewport;
    target.strokeStyle = palette.accent;
    target.lineWidth = 1.5;
    target.beginPath();
    target.arc(px(0), py(total), scene.compact ? 3.3 : 3.9, 0, TAU);
    target.fill();
    target.stroke();
    target.globalAlpha = 0.55;
    target.lineWidth = 1;
    target.beginPath();
    target.arc(px(0), py(total), scene.compact ? 5.8 : 7, 0, TAU);
    target.stroke();
    target.globalAlpha = 1;

    // Turnaround handle: ringed marker with instrument crosshairs that also
    // signals direct manipulation.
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
    target.globalAlpha = 0.3;
    target.beginPath();
    const tickSpan = handleR + (scene.compact ? 10 : 13);
    target.moveTo(tx - tickSpan, ty);
    target.lineTo(tx - handleR - 2, ty);
    target.moveTo(tx + handleR + 2, ty);
    target.lineTo(tx + tickSpan, ty);
    target.moveTo(tx, ty - tickSpan);
    target.lineTo(tx, ty - handleR - 2);
    target.moveTo(tx, ty + handleR + 2);
    target.lineTo(tx, ty + tickSpan);
    target.stroke();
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

    const launchSize = compact ? 6.8 : secondarySize;
    const launchGap = compact ? 7 : 10;
    target.font = mono(500, launchSize);
    const launchW = target.measureText('LAUNCH').width;
    const launchOnLeft = rx - launchGap - launchW >= 4;
    knockoutLabel(
      target,
      'LAUNCH',
      launchOnLeft ? rx - launchGap : rx + launchGap,
      py(0) - (compact ? 6 : 8),
      launchOnLeft ? 'right' : 'left',
      palette.muted,
      launchSize,
      500,
      0.9,
    );

    if (!compact) {
      target.font = mono(600, secondarySize);
      const earthW = target.measureText('EARTH · x = 0').width;
      const earthOnLeft = rx - 10 - earthW >= 4;
      knockoutLabel(
        target,
        'EARTH · x = 0',
        earthOnLeft ? rx - 10 : rx + 10,
        py(total * 0.32),
        earthOnLeft ? 'right' : 'left',
        palette.textSecondary,
        secondarySize,
        600,
        0.88,
      );
    }
    target.restore();
  }

  function formatDialScaleTick(years: number): string {
    if (Math.abs(years - Math.round(years)) < 0.05) {
      return String(Math.round(years));
    }
    return years.toFixed(1);
  }

  function drawDialFace(
    target: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    color: string,
  ): void {
    const bezelR = r + Math.max(3, r * 0.1);
    target.save();

    // Mounting halo.
    target.fillStyle = palette.accent;
    target.globalAlpha = 0.04;
    target.beginPath();
    target.arc(cx, cy, bezelR + Math.max(4, r * 0.16), 0, TAU);
    target.fill();
    target.globalAlpha = 1;

    // Machined bezel.
    const bezel = target.createLinearGradient(
      cx - bezelR,
      cy - bezelR,
      cx + bezelR,
      cy + bezelR,
    );
    bezel.addColorStop(0, rgbaCss(palette.surfaceRaisedRgb, 1));
    bezel.addColorStop(0.48, rgbaCss(palette.surfaceRgb, 1));
    bezel.addColorStop(1, rgbaCss(palette.viewportRgb, 1));
    target.fillStyle = bezel;
    target.beginPath();
    target.arc(cx, cy, bezelR, 0, TAU);
    target.fill();
    target.strokeStyle = palette.borderStrong;
    target.lineWidth = 1.1;
    target.stroke();

    target.strokeStyle = color;
    target.globalAlpha = 0.35;
    target.lineWidth = 0.8;
    target.beginPath();
    target.arc(cx, cy, bezelR - 1.2, 0, TAU);
    target.stroke();
    target.globalAlpha = 1;

    // Recessed dial face.
    const face = target.createRadialGradient(
      cx - r * 0.28,
      cy - r * 0.32,
      r * 0.08,
      cx,
      cy,
      r,
    );
    face.addColorStop(0, rgbaCss(palette.surfaceRaisedRgb, 1));
    face.addColorStop(0.62, rgbaCss(palette.surfaceRgb, 1));
    face.addColorStop(1, rgbaCss(palette.viewportRgb, 1));
    target.fillStyle = face;
    target.beginPath();
    target.arc(cx, cy, r, 0, TAU);
    target.fill();
    target.strokeStyle = palette.border;
    target.lineWidth = 1;
    target.stroke();

    // Minute track plus 12 bold hour markers.
    const minorIn = r * 0.84;
    const minorOut = r * 0.93;
    target.strokeStyle = palette.muted;
    target.globalAlpha = 0.48;
    target.lineWidth = 0.65;
    target.beginPath();
    for (let i = 0; i < DIAL_MINOR_TICKS; i += 1) {
      if (i % 5 === 0) continue;
      const angle = -Math.PI / 2 + (i / DIAL_MINOR_TICKS) * TAU;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      target.moveTo(cx + cos * minorIn, cy + sin * minorIn);
      target.lineTo(cx + cos * minorOut, cy + sin * minorOut);
    }
    target.stroke();

    for (let i = 0; i < DIAL_TICKS; i += 1) {
      const angle = -Math.PI / 2 + (i / DIAL_TICKS) * TAU;
      const major = i % 3 === 0;
      const inner = major ? r * 0.76 : r * 0.8;
      const outer = r * 0.94;
      target.strokeStyle = major ? palette.textSecondary : palette.muted;
      target.globalAlpha = major ? 0.92 : 0.6;
      target.lineWidth = major ? 1.5 : 0.85;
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

    // Inner chapter ring and cardinal scale numerals.
    target.strokeStyle = palette.border;
    target.globalAlpha = 0.65;
    target.lineWidth = 0.8;
    target.beginPath();
    target.arc(cx, cy, r * 0.64, 0, TAU);
    target.stroke();

    if (r >= 30) {
      const scale = scene.dialYearsPerRev;
      const labels = [
        { value: 0, angle: -Math.PI / 2 },
        { value: scale / 4, angle: 0 },
        { value: scale / 2, angle: Math.PI / 2 },
        { value: (scale * 3) / 4, angle: Math.PI },
      ];
      target.font = mono(500, Math.max(5.8, r * 0.17));
      target.fillStyle = palette.muted;
      target.textAlign = 'center';
      target.textBaseline = 'middle';
      target.globalAlpha = 0.78;
      for (let i = 0; i < labels.length; i += 1) {
        const label = labels[i]!;
        const radius = r * 0.5;
        const x = cx + Math.cos(label.angle) * radius;
        const y = cy + Math.sin(label.angle) * radius;
        target.fillText(formatDialScaleTick(label.value), x, y);
      }
      target.globalAlpha = 1;
    }

    // Glass glint across the upper-left quadrant.
    target.strokeStyle = palette.text;
    target.globalAlpha = 0.09;
    target.lineWidth = Math.max(1, r * 0.05);
    target.lineCap = 'round';
    target.beginPath();
    target.arc(cx, cy, r * 0.82, Math.PI * 1.08, Math.PI * 1.42);
    target.stroke();

    // Top index pip.
    target.globalAlpha = 1;
    target.fillStyle = color;
    target.beginPath();
    target.arc(cx, cy - bezelR + 1.1, Math.max(1.1, r * 0.055), 0, TAU);
    target.fill();
    target.restore();
  }

  function drawWaveSwatch(
    target: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    cycles: number,
    amplitude: number,
    color: string,
    alpha: number,
  ): void {
    target.save();
    target.strokeStyle = color;
    target.globalAlpha = alpha;
    target.lineWidth = 1.1;
    target.lineCap = 'round';
    target.beginPath();
    const samples = Math.max(10, Math.ceil(cycles * 8));
    for (let i = 0; i <= samples; i += 1) {
      const u = i / samples;
      const pyWave = y + Math.sin(u * cycles * TAU) * amplitude;
      const pxWave = x + u * w;
      if (i === 0) target.moveTo(pxWave, pyWave);
      else target.lineTo(pxWave, pyWave);
    }
    target.stroke();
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
    target.textBaseline = 'middle';

    target.textAlign = 'left';
    target.font = mono(700, layout.titleSize);
    target.fillStyle = palette.accent;
    target.fillText('TWIN CHRONOMETERS', layout.leftX, layout.titleY);
    target.textAlign = 'right';
    target.font = mono(500, layout.labelSize * 0.92);
    target.fillStyle = palette.muted;
    target.fillText(
      `γ = ${result.gamma.toFixed(3)}`,
      rightEdge,
      layout.titleY,
    );

    target.strokeStyle = palette.borderStrong;
    target.globalAlpha = 0.75;
    target.lineWidth = 1;
    target.beginPath();
    target.moveTo(layout.leftX, layout.divider1Y);
    target.lineTo(rightEdge, layout.divider1Y);
    target.stroke();
    target.globalAlpha = 1;

    target.textAlign = 'center';
    target.font = mono(600, layout.labelSize);
    target.fillStyle = palette.textSecondary;
    target.fillText('EARTH BASE', layout.earthCx, layout.dialLabelY);
    target.fillStyle = palette.accent;
    target.fillText('STARSHIP', layout.travCx, layout.dialLabelY);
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
    target.lineWidth = 1;
    target.beginPath();
    target.moveTo(layout.rightX, layout.gapDividerY);
    target.lineTo(innerRight, layout.gapDividerY);
    target.stroke();

    target.font = mono(600, layout.labelSize);
    target.fillStyle = palette.textSecondary;
    target.fillText('DOPPLER PERIOD', layout.rightX, layout.dopplerLabelY);

    if (travelling) {
      drawWaveSwatch(
        target,
        layout.rightX,
        layout.dopplerRow1Y,
        15,
        1,
        2.2,
        palette.warm,
        0.9,
      );
      drawWaveSwatch(
        target,
        layout.rightX,
        layout.dopplerRow2Y,
        15,
        3,
        1.6,
        palette.coolShift,
        0.9,
      );
      target.font = mono(500, layout.rowSize);
      target.textAlign = 'left';
      target.fillStyle = palette.warm;
      target.fillText(
        `out ×${result.dopplerOutbound.toFixed(2)}`,
        layout.rightX + 20,
        layout.dopplerRow1Y,
      );
      target.fillStyle = palette.coolShift;
      target.fillText(
        `in ×${result.dopplerInbound.toFixed(2)}`,
        layout.rightX + 20,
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
    target.globalAlpha = 0.85;
    target.beginPath();
    target.moveTo(layout.leftX, layout.footerDividerY);
    target.lineTo(rightEdge, layout.footerDividerY);
    target.stroke();
    target.globalAlpha = 1;

    // Doppler colour key: stretched receding waves vs compressed approaching.
    drawWaveSwatch(
      target,
      layout.leftX,
      layout.footerRow1Y,
      16,
      1,
      2.1,
      palette.warm,
      0.95,
    );
    target.font = mono(500, layout.tinySize);
    target.fillStyle = palette.textSecondary;
    target.textAlign = 'left';
    target.fillText(
      'receding',
      layout.leftX + 21,
      layout.footerRow1Y,
    );

    const secondX = layout.leftX + (layout.dense ? 82 : 98);
    drawWaveSwatch(
      target,
      secondX,
      layout.footerRow1Y,
      16,
      3.5,
      1.5,
      palette.coolShift,
      0.95,
    );
    target.fillText(
      'approaching',
      secondX + 21,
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
    target.fillText('EARTH BASE', scene.hudTextX, labelY);
    target.fillStyle = palette.accent;
    target.textAlign = 'right';
    target.fillText('STARSHIP', scene.hudTextRightX, labelY);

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
    time: number,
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
    const earthX = px(0);
    const travX = px(xNow);
    const nowY = py(tNow);

    target.save();
    target.lineCap = 'round';

    // Earth-frame "now" laser guide: a crisp beam with travelling dashes
    // bridging the Earth worldline and the ship.
    if (xNow > 1e-4 * L) {
      target.strokeStyle = palette.textSecondary;
      target.globalAlpha = 0.075;
      target.lineWidth = scene.compact ? 4 : 5.5;
      target.beginPath();
      target.moveTo(earthX, nowY);
      target.lineTo(travX, nowY);
      target.stroke();

      target.globalAlpha = 0.2;
      target.lineWidth = 1;
      target.beginPath();
      target.moveTo(earthX, nowY);
      target.lineTo(travX, nowY);
      target.stroke();

      target.strokeStyle = palette.text;
      target.globalAlpha = 0.82;
      target.lineWidth = 1.05;
      target.setLineDash(DASH_EARTH_NOW);
      target.lineDashOffset = -(time * 26);
      target.beginPath();
      target.moveTo(earthX, nowY);
      target.lineTo(travX, nowY);
      target.stroke();

      target.setLineDash(NO_DASH);
      target.globalAlpha = 0.7;
      target.lineWidth = 1.1;
      target.beginPath();
      target.moveTo(earthX, nowY - 4);
      target.lineTo(earthX, nowY + 4);
      target.moveTo(travX - 3, nowY - 3);
      target.lineTo(travX + 3, nowY + 3);
      target.moveTo(travX - 3, nowY + 3);
      target.lineTo(travX + 3, nowY - 3);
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
      const x0 = px(xMin);
      const y0 = py(tA);
      const x1 = px(xMax);
      const y1 = py(tB);

      target.strokeStyle = palette.accent;
      target.lineCap = 'round';
      target.globalAlpha = 0.06;
      target.lineWidth = scene.compact ? 4.5 : 6;
      target.beginPath();
      target.moveTo(x0, y0);
      target.lineTo(x1, y1);
      target.stroke();

      target.globalAlpha = 0.16;
      target.lineWidth = 2.1;
      target.beginPath();
      target.moveTo(x0, y0);
      target.lineTo(x1, y1);
      target.stroke();

      target.globalAlpha = 0.78;
      target.lineWidth = 1.05;
      target.setLineDash(DASH_TRAV_NOW);
      target.lineDashOffset = -(time * 30);
      target.beginPath();
      target.moveTo(x0, y0);
      target.lineTo(x1, y1);
      target.stroke();

      target.setLineDash(NO_DASH);
      target.lineDashOffset = 0;

      const tIntercept = tNow - slope * xNow;
      if (
        xNow > 0.02 * L &&
        tIntercept > 0.02 * total &&
        tIntercept < total - 0.02 * total
      ) {
        const ix = px(0);
        const iy = py(tIntercept);
        target.fillStyle = palette.accent;
        target.globalAlpha = 0.12;
        target.beginPath();
        target.arc(ix, iy, scene.compact ? 5.4 : 6.8, 0, TAU);
        target.fill();
        target.strokeStyle = palette.accent;
        target.globalAlpha = 0.82;
        target.lineWidth = 1.15;
        target.beginPath();
        target.arc(ix, iy, scene.compact ? 2.3 : 2.9, 0, TAU);
        target.stroke();
        target.fillStyle = palette.text;
        target.globalAlpha = 0.92;
        target.beginPath();
        target.arc(ix, iy, scene.compact ? 0.9 : 1.1, 0, TAU);
        target.fill();
      }
    }
    target.setLineDash(NO_DASH);
    target.lineDashOffset = 0;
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
      const etY = set.emissionT[i] ?? 0;
      const ax = set.arrivalX[i] ?? 0;
      const atY = set.arrivalT[i] ?? 0;
      const x = ex + (ax - ex) * frac;
      const cx = px(x);
      const cy = py(tNow);
      const isRed = (set.redshift[i] ?? 0) === 1;
      const color = isRed ? palette.warm : palette.coolShift;
      const core = isRed ? palette.warmCore : palette.coolCore;

      const dx = px(ax) - px(ex);
      const dy = py(atY) - py(etY);
      const len = Math.hypot(dx, dy) || 1;
      const trail = (isRed ? 7.5 : 4.2) * (scene.compact ? 0.82 : 1);
      const tx = cx - (dx / len) * trail;
      const ty = cy - (dy / len) * trail;

      target.strokeStyle = color;
      target.globalAlpha = 0.36;
      target.lineWidth = scene.compact ? 1 : 1.25;
      target.lineCap = 'round';
      target.beginPath();
      target.moveTo(tx, ty);
      target.lineTo(cx, cy);
      target.stroke();

      target.fillStyle = color;
      target.globalAlpha = isRed ? 0.17 : 0.24;
      target.beginPath();
      target.arc(
        cx,
        cy,
        (scene.compact ? 4.2 : 5.4) * (isRed ? 1.05 : 0.88),
        0,
        TAU,
      );
      target.fill();
      target.globalAlpha = 0.98;
      target.fillStyle = core;
      target.beginPath();
      target.arc(cx, cy, scene.compact ? 1.35 : 1.65, 0, TAU);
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

  function drawHeads(
    target: CanvasRenderingContext2D,
    p: number,
    time: number,
  ): void {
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
    const outbound = p <= 0.5;
    const sign = outbound ? 1 : -1;

    target.save();

    // Ion wake trails behind the ship along its worldline. Deterministic
    // seeds keep positions stable across frames and resizes.
    const wakeCount = scene.compact ? WAKE_COUNT_COMPACT : WAKE_COUNT_DESKTOP;
    const norm = Math.sqrt(1 + beta * beta) || 1;
    const tanX = (sign * beta) / norm;
    const tanY = -1 / norm;
    const normX = 1 / norm;
    const normY = (sign * beta) / norm;
    for (let i = 0; i < wakeCount; i += 1) {
      const f = (i + 0.5) / wakeCount;
      const pPast = p - f * 0.2;
      if (pPast <= 0) continue;
      const tPast = Math.min(pPast * total, total);
      const xPast = travellerPositionAtEarthTimeYears(tPast, L, beta);
      const sx = px(xPast);
      const sy = py(tPast);
      const seedA = hash01(i, 7, 71);
      const seedB = hash01(i, 19, 79);
      const spread =
        (seedA - 0.5) * (scene.compact ? 8 : 11) * (0.45 + f) +
        Math.sin(time * 1.6 + i * 1.37) * 0.75 * f;
      const x = sx + normX * spread;
      const y = sy + normY * spread;
      const fade = Math.pow(1 - f, 1.55);
      const alpha = fade * (0.35 + 0.65 * seedB);
      const size =
        (scene.compact ? 0.72 : 0.98) *
        (0.65 + seedA * 0.75) *
        (1 - f * 0.35);
      const streak = (1.6 + f * (scene.compact ? 5 : 7)) * (0.65 + seedB * 0.6);
      target.strokeStyle = palette.coolShift;
      target.globalAlpha = alpha * 0.42;
      target.lineWidth = Math.max(0.7, size * 0.75);
      target.lineCap = 'round';
      target.beginPath();
      target.moveTo(x, y);
      target.lineTo(
        x - tanX * streak + normX * (seedB - 0.5) * 1.2,
        y - tanY * streak + normY * (seedB - 0.5) * 1.2,
      );
      target.stroke();
      target.fillStyle = palette.coolShift;
      target.globalAlpha = alpha * 0.22;
      target.beginPath();
      target.arc(x, y, size * 2.8, 0, TAU);
      target.fill();
      target.globalAlpha = alpha * 0.92;
      target.fillStyle = i % 5 === 0 ? palette.coolCore : palette.coolShift;
      target.beginPath();
      target.arc(x, y, size, 0, TAU);
      target.fill();
    }

    // Earth base-station beacon.
    target.lineCap = 'round';
    target.fillStyle = palette.text;
    target.globalAlpha = 0.07;
    target.beginPath();
    target.arc(earthX, nowY, scene.compact ? 8 : 10.5, 0, TAU);
    target.fill();
    target.globalAlpha = 0.17;
    target.beginPath();
    target.arc(earthX, nowY, scene.compact ? 4.4 : 5.6, 0, TAU);
    target.fill();
    target.globalAlpha = 0.62;
    target.strokeStyle = palette.text;
    target.lineWidth = 1;
    target.beginPath();
    target.arc(earthX, nowY, scene.compact ? 5.2 : 6.6, 0, TAU);
    target.stroke();
    target.globalAlpha = 0.78;
    target.beginPath();
    target.moveTo(earthX - (scene.compact ? 7.6 : 9.2), nowY);
    target.lineTo(earthX - (scene.compact ? 5 : 6), nowY);
    target.moveTo(earthX + (scene.compact ? 5 : 6), nowY);
    target.lineTo(earthX + (scene.compact ? 7.6 : 9.2), nowY);
    target.moveTo(earthX, nowY - (scene.compact ? 7.6 : 9.2));
    target.lineTo(earthX, nowY - (scene.compact ? 5 : 6));
    target.moveTo(earthX, nowY + (scene.compact ? 5 : 6));
    target.lineTo(earthX, nowY + (scene.compact ? 7.6 : 9.2));
    target.stroke();
    target.globalAlpha = 1;
    target.fillStyle = palette.viewport;
    target.strokeStyle = palette.text;
    target.lineWidth = 1.35;
    target.beginPath();
    target.arc(earthX, nowY, scene.compact ? 2.8 : 3.4, 0, TAU);
    target.fill();
    target.stroke();
    target.fillStyle = palette.text;
    target.beginPath();
    target.arc(earthX, nowY, scene.compact ? 1 : 1.25, 0, TAU);
    target.fill();

    // Stylised micro-vessel aligned with its worldline tangent.
    const shipScale = scene.compact ? 0.78 : 1;
    const angle = Math.atan2(tanY, tanX);
    target.fillStyle = palette.accent;
    target.globalAlpha = 0.09;
    target.beginPath();
    target.arc(travX, nowY, (scene.compact ? 9 : 12) * shipScale, 0, TAU);
    target.fill();
    target.globalAlpha = 0.18;
    target.beginPath();
    target.arc(travX, nowY, (scene.compact ? 5 : 6.5) * shipScale, 0, TAU);
    target.fill();

    target.save();
    target.translate(travX, nowY);
    target.rotate(angle);
    target.scale(shipScale, shipScale);

    // Ion thruster plume.
    const flicker = 0.68 + 0.32 * Math.sin(time * 21 + p * 53);
    target.lineCap = 'round';
    target.strokeStyle = palette.coolShift;
    target.globalAlpha = 0.18;
    target.lineWidth = 3.4;
    target.beginPath();
    target.moveTo(-6, 0);
    target.lineTo(-13 - flicker * 4, 0);
    target.stroke();
    target.globalAlpha = 0.72;
    target.lineWidth = 1.15;
    target.beginPath();
    target.moveTo(-6, 0);
    target.lineTo(-11.5 - flicker * 4.5, 0);
    target.stroke();
    target.strokeStyle = palette.coolCore;
    target.globalAlpha = 0.9;
    target.lineWidth = 0.7;
    target.beginPath();
    target.moveTo(-6, 0);
    target.lineTo(-9.5 - flicker * 3.2, 0);
    target.stroke();

    // Hull silhouette: nose, swept wings, engine block.
    target.globalAlpha = 1;
    target.fillStyle = palette.accent;
    target.strokeStyle = palette.viewport;
    target.lineWidth = 1;
    target.beginPath();
    target.moveTo(9.2, 0);
    target.lineTo(3.4, -2.7);
    target.lineTo(-2.8, -3.9);
    target.lineTo(-6.2, -2.2);
    target.lineTo(-6.2, 2.2);
    target.lineTo(-2.8, 3.9);
    target.lineTo(3.4, 2.7);
    target.closePath();
    target.fill();
    target.stroke();

    // Hot spine and canopy glint.
    target.strokeStyle = palette.warmCore;
    target.globalAlpha = 0.9;
    target.lineWidth = 0.95;
    target.beginPath();
    target.moveTo(7.6, 0);
    target.lineTo(-3.4, 0);
    target.stroke();
    target.strokeStyle = palette.text;
    target.globalAlpha = 0.65;
    target.lineWidth = 0.8;
    target.beginPath();
    target.moveTo(4.2, -1.4);
    target.lineTo(0.4, -1.8);
    target.stroke();
    target.fillStyle = palette.coolCore;
    target.globalAlpha = 0.95;
    target.beginPath();
    target.arc(-5.6, 0, 0.95, 0, TAU);
    target.fill();
    target.restore();

    // Dynamic "now" tags stay near the moving heads and out of the reunion
    // annotations; the panel clocks carry the exact times.
    if (tNow > 0.01 * total && tNow < 0.88 * total) {
      const labelSize = scene.compact ? 6.2 : 9;
      target.font = mono(500, labelSize);
      const earthW = target.measureText('EARTH NOW').width;
      const travW = target.measureText('TRAVELLER NOW').width;
      const earthGap = scene.compact ? 8 : 9;
      const travGap = scene.compact ? 10 : 14;
      const earthY = nowY - (scene.compact ? 11 : 13);
      const travY = nowY + (scene.compact ? 1 : 2);
      const earthOnLeft = earthX - earthGap - earthW >= 4;
      knockoutLabel(
        target,
        'EARTH NOW',
        earthOnLeft ? earthX - earthGap : earthX + earthGap,
        earthY,
        earthOnLeft ? 'right' : 'left',
        palette.textSecondary,
        labelSize,
        500,
        0.78,
      );
      const rightLimit = scene.hud ? width - 4 : scene.panelX - 8;
      const travOnRight = travX + travGap + travW <= rightLimit;
      knockoutLabel(
        target,
        'TRAVELLER NOW',
        travOnRight ? travX + travGap : travX - travGap,
        travY,
        travOnRight ? 'left' : 'right',
        palette.accent,
        labelSize,
        500,
        0.78,
      );
    }
    target.restore();
  }

  function drawTurnaroundFx(
    target: CanvasRenderingContext2D,
    p: number,
    time: number,
  ): void {
    if (!currentResult.travelling) return;
    const tx = px(runState.L);
    const ty = py(currentResult.earthYears / 2);
    const compact = scene.compact;
    const baseR = compact ? 4.4 : 5.1;
    const ringR = baseR + (compact ? 6 : 8);

    target.save();
    target.lineCap = 'round';

    // Soft rotating frame-change segments around the handle.
    for (let i = 0; i < TURN_SEGMENTS.length; i += 1) {
      const seg = TURN_SEGMENTS[i]!;
      const startAngle = seg.start * TAU + time * seg.speed;
      target.strokeStyle = palette.accent;
      target.globalAlpha = seg.alpha;
      target.lineWidth = 1;
      target.beginPath();
      target.arc(tx, ty, ringR + 2.5, startAngle, startAngle + seg.len * TAU);
      target.stroke();
    }

    // Anticipation contraction and post-turnaround expanding shock rings.
    const after = p - 0.5;
    if (p > 0.02 && after > -0.075 && after < 0.14) {
      if (after >= 0) {
        const k = clamp(after / 0.14, 0, 1);
        const radius = ringR + 6 + k * (compact ? 34 : 52);
        const fade = (1 - k) * (1 - k);
        target.strokeStyle = palette.warmCore;
        target.globalAlpha = fade * 0.85;
        target.lineWidth = 1.75;
        target.beginPath();
        target.arc(tx, ty, radius, 0, TAU);
        target.stroke();

        target.strokeStyle = palette.coolShift;
        target.globalAlpha = fade * 0.4;
        target.lineWidth = 1;
        target.beginPath();
        target.arc(tx, ty, radius * 0.72, 0, TAU);
        target.stroke();

        target.fillStyle = palette.accent;
        target.globalAlpha = fade * 0.13;
        target.beginPath();
        target.arc(tx, ty, radius * 0.58, 0, TAU);
        target.fill();

        // Eight radial acceleration ticks.
        target.strokeStyle = palette.warmCore;
        target.lineWidth = 1.15;
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * TAU + 0.39;
          const r0 = baseR + 8 + k * 10;
          const r1 = r0 + (5 + k * 8);
          target.globalAlpha = fade * 0.72;
          target.beginPath();
          target.moveTo(tx + Math.cos(a) * r0, ty + Math.sin(a) * r0);
          target.lineTo(tx + Math.cos(a) * r1, ty + Math.sin(a) * r1);
          target.stroke();
        }
      } else {
        const k = clamp((after + 0.075) / 0.075, 0, 1);
        const radius =
          ringR + 3 + (1 - k) * (compact ? 24 : 34);
        target.strokeStyle = palette.accent;
        target.globalAlpha = 0.12 + k * 0.3;
        target.lineWidth = 1;
        target.beginPath();
        target.arc(tx, ty, radius, 0, TAU);
        target.stroke();
        target.fillStyle = palette.accent;
        target.globalAlpha = k * 0.1;
        target.beginPath();
        target.arc(tx, ty, radius * 0.55, 0, TAU);
        target.fill();
      }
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
    ghostYears: number,
    ghostColor: string,
  ): void {
    const scale = scene.dialYearsPerRev;
    const start = -Math.PI / 2;
    const frac = clamp(valueYears / scale, 0, 1);
    const angle = start + frac * TAU;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const tail = r * 0.2;
    const tip = r * 0.72;

    target.save();
    target.lineCap = 'round';

    // Swept progress arc on the inner track.
    if (frac > 0.001) {
      target.strokeStyle = color;
      target.globalAlpha = 0.24;
      target.lineWidth = Math.max(1.6, r * 0.055);
      target.beginPath();
      target.arc(cx, cy, r * 0.7, start, angle, false);
      target.stroke();
    }

    // Ghost hand of the twin clock plus an explicit gap arc between the two
    // angular positions, so the age difference is readable at a glance.
    if (ghostYears >= 0) {
      const ghostFrac = clamp(ghostYears / scale, 0, 1);
      const ghostAngle = start + ghostFrac * TAU;
      const ghostCos = Math.cos(ghostAngle);
      const ghostSin = Math.sin(ghostAngle);
      target.strokeStyle = ghostColor;
      target.globalAlpha = 0.62;
      target.lineWidth = 1.15;
      target.beginPath();
      target.moveTo(cx + ghostCos * r * 0.76, cy + ghostSin * r * 0.76);
      target.lineTo(cx + ghostCos * r * 0.95, cy + ghostSin * r * 0.95);
      target.stroke();

      if (Math.abs(angle - ghostAngle) > 0.012) {
        const from = Math.min(angle, ghostAngle);
        const to = Math.max(angle, ghostAngle);
        target.strokeStyle = palette.accent;
        target.globalAlpha = 0.68;
        target.lineWidth = Math.max(1.8, r * 0.06);
        target.beginPath();
        target.arc(cx, cy, r * 0.84, from, to, false);
        target.stroke();

        target.fillStyle = palette.accent;
        target.globalAlpha = 0.16;
        target.beginPath();
        target.arc(cx, cy, r * 0.84, from, to, false);
        target.arc(cx, cy, r * 0.7, to, from, true);
        target.closePath();
        target.fill();
      }
    }

    // Tapered needle with glow bed.
    target.strokeStyle = color;
    target.globalAlpha = 0.16;
    target.lineWidth = Math.max(4.2, r * 0.17);
    target.beginPath();
    target.moveTo(cx - cos * tail, cy - sin * tail);
    target.lineTo(cx + cos * tip, cy + sin * tip);
    target.stroke();

    target.save();
    target.translate(cx, cy);
    target.rotate(angle);
    const halfW = Math.max(1.15, r * 0.052);
    target.globalAlpha = 0.96;
    target.fillStyle = color;
    target.beginPath();
    target.moveTo(tip, 0);
    target.lineTo(0, -halfW);
    target.lineTo(-tail, -halfW * 0.52);
    target.lineTo(-tail, halfW * 0.52);
    target.lineTo(0, halfW);
    target.closePath();
    target.fill();

    target.globalAlpha = 0.85;
    target.strokeStyle = palette.viewport;
    target.lineWidth = 0.8;
    target.beginPath();
    target.moveTo(tip - r * 0.1, 0);
    target.lineTo(-tail + r * 0.04, 0);
    target.stroke();

    target.globalAlpha = 1;
    target.fillStyle = color;
    target.beginPath();
    target.arc(tip, 0, Math.max(0.9, r * 0.037), 0, TAU);
    target.fill();
    target.restore();

    // Hub cap and jewel.
    target.globalAlpha = 1;
    target.fillStyle = palette.viewport;
    target.strokeStyle = color;
    target.lineWidth = 1.25;
    target.beginPath();
    target.arc(cx, cy, Math.max(1.9, r * 0.115), 0, TAU);
    target.fill();
    target.stroke();
    target.fillStyle = color;
    target.beginPath();
    target.arc(cx, cy, Math.max(0.85, r * 0.038), 0, TAU);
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
        travelling ? elapsedTrav : -1,
        palette.accent,
      );
      drawDialHand(
        target,
        scene.hudTravCx,
        scene.hudDialY,
        scene.hudR,
        elapsedTrav,
        palette.accent,
        travelling ? elapsedEarth : -1,
        palette.text,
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
      travelling ? elapsedTrav : -1,
      palette.accent,
    );
    drawDialHand(
      target,
      layout.travCx,
      layout.dialCenterY,
      layout.dialR,
      elapsedTrav,
      palette.accent,
      travelling ? elapsedEarth : -1,
      palette.text,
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
      travelling ? `T⊕ → ${formatClock(result.earthYears)}` : 'no trip',
      layout.earthCx,
      layout.finalY,
    );
    target.fillText(
      travelling ? `τ → ${formatClock(result.travellerYears)}` : 'no trip',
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
    ctx.lineDashOffset = 0;
    ctx.drawImage(baseLayer, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const p = displayProgress;
    const time = reducedMotion ? 0 : visualTime;
    drawDustOverlay(ctx, time);
    if (currentResult.travelling) {
      drawConePackets(ctx, time);
      drawTrails(ctx, p);
      drawSimultaneity(ctx, p, time);
      drawInFlightPulses(ctx, p);
      drawTurnaroundFx(ctx, p, time);
      drawHeads(ctx, p, time);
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
      visualTime += dt;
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
