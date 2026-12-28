import { createLayoutRetry } from '../lib/canvas-stage';
import type { ShipController } from '../lib/ship-of-theseus-client';
import { COMPONENT_COUNT, replacePart } from '../lib/ship-of-theseus-state';

interface ShipRow {
  x: number;
  y: number;
  scale: number;
}

const STRAKE_COUNT = 12;
const TAU = Math.PI * 2;
const STRAKE_SAMPLES = 28;
const GRAIN_SAMPLES = 24;
const SWAP_DURATION = 0.78;
const REASSEMBLY_START_DELAY = 0.15;
const REASSEMBLY_STAGGER = 0.052;
const REASSEMBLY_FLIGHT = 0.74;
const REASSEMBLY_TOTAL =
  REASSEMBLY_START_DELAY + (COMPONENT_COUNT - 1) * REASSEMBLY_STAGGER + REASSEMBLY_FLIGHT;
const OAR_COUNT = 6;
const PART_DRAW_ORDER = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 19, 14, 15, 16, 17, 12, 13,
];

type Rgb = [number, number, number];

interface WoodLook {
  strakeFills: string[];
  base: string;
  baseDark: string;
  grain: string;
  grainSoft: string;
  grainStrong: string;
  grainHighlight: string;
  seam: string;
  nail: string;
  edge: string;
  highlight: string;
  highlightSoft: string;
  cloth: string;
  clothShade: string;
  clothLight: string;
  clothLine: string;
  clothEdge: string;
}

interface StrakeGeometry {
  path: Path2D;
  top: Path2D;
  bottom: Path2D;
  grains: Path2D[];
  seamX: number;
  seamTop: number;
  seamBottom: number;
  nails: { x: number; y: number }[];
}

interface OarGeometry {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  ux: number;
  uy: number;
  nx: number;
  ny: number;
}

interface PartTransform {
  dx: number;
  dy: number;
  rot: number;
  scale: number;
  alpha: number;
}

interface SwapAnimation {
  direction: 'replace' | 'restore';
  start: number;
  delay: number;
}

interface ReassemblyAnimation {
  start: number;
}

interface PilePosition {
  x: number;
  y: number;
  maxLength: number;
  inGap: boolean;
}

function hullTop(u: number): number {
  return 73 + 6 * Math.sin(Math.PI * u) - 13 * u ** 4;
}

function hullDepth(u: number): number {
  return 12 + 43 * Math.sin(Math.PI * u) ** 0.78;
}

export function shipLayout(width: number, height: number) {
  const desiredScale = width * (width < 500 ? 0.8 : 0.76) / 600;
  // Reserve room for two 152-unit ship profiles, their labels, and 24px
  // breathing room at both canvas boundaries.
  const scale = Math.min(desiredScale, Math.max(0, (height - 104) / 304));
  const shipWidth = scale * 600;
  const topY = 40;
  const bottomY = height - 24 - 152 * scale;
  return {
    scale,
    shipWidth,
    shipLeft: (width - shipWidth) / 2,
    topY,
    bottomY,
  };
}

export function shipPartAtPoint(
  px: number,
  py: number,
  shipLeft: number,
  shipTop: number,
  scale: number,
): number | undefined {
  if (scale <= 0) return undefined;
  const localX = (px - shipLeft) / scale;
  const localY = (py - shipTop) / scale;

  if (localY >= 27 && localY <= 67 && localX >= 250 && localX <= 350) {
    const column = localX >= 300 ? 1 : 0;
    const row = localY >= 47 ? 1 : 0;
    return 14 + row * 2 + column;
  }
  if (localY >= 15 && localY <= 24 && localX >= 224 && localX <= 376) return 13;
  if (localY >= 9 && localY <= 78 && Math.abs(localX - 300) <= 4) return 12;

  const u = (localX - 54) / 484;
  if (u >= 0 && u <= 1) {
    const depth = hullDepth(u);
    const offset = localY - hullTop(u);
    if (offset >= 0 && offset <= depth) {
      return Math.min(STRAKE_COUNT - 1, Math.floor(offset / depth * STRAKE_COUNT));
    }
  }

  const distanceToSegment = (x1: number, y1: number, x2: number, y2: number) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((localX - x1) * dx + (localY - y1) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(localX - (x1 + t * dx), localY - (y1 + t * dy));
  };
  if (distanceToSegment(73, 78, 50, 137) <= 8 || distanceToSegment(50, 137, 37, 145) <= 8) return 19;
  for (let oar = 0; oar < 6; oar += 1) {
    const oarU = 0.16 + oar * 0.135;
    const startX = 54 + 484 * oarU;
    const startY = hullTop(oarU) + 7;
    if (distanceToSegment(startX, startY, startX + 14, 139) <= 7) return 18;
  }
  return undefined;
}

function parseColor(value: string): Rgb | null {
  const input = value.trim().toLowerCase();
  if (input.startsWith('#')) {
    const hex = input.slice(1);
    if (hex.length === 3) {
      const r = Number.parseInt(hex[0]! + hex[0]!, 16);
      const g = Number.parseInt(hex[1]! + hex[1]!, 16);
      const b = Number.parseInt(hex[2]! + hex[2]!, 16);
      if ([r, g, b].every(Number.isFinite)) return [r, g, b];
    }
    if (hex.length >= 6) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      if ([r, g, b].every(Number.isFinite)) return [r, g, b];
    }
    return null;
  }
  const match = input.match(/^rgba?\(([^)]+)\)$/);
  if (match) {
    const parts = match[1]!.split(',').map((part) => Number.parseFloat(part));
    if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
      return [parts[0]!, parts[1]!, parts[2]!];
    }
  }
  return null;
}

function mixColor(a: Rgb, b: Rgb, t: number): Rgb {
  const amount = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * amount),
    Math.round(a[1] + (b[1] - a[1]) * amount),
    Math.round(a[2] + (b[2] - a[2]) * amount),
  ];
}

function css(rgb: Rgb, alpha = 1): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function easeOutCubic(value: number): number {
  const t = clamp01(value);
  return 1 - (1 - t) ** 3;
}

function easeInOutCubic(value: number): number {
  const t = clamp01(value);
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

function partCenter(index: number): [number, number] {
  if (index < STRAKE_COUNT) {
    const u = 0.5;
    return [54 + 484 * u, hullTop(u) + hullDepth(u) * (index + 0.5) / STRAKE_COUNT];
  }
  if (index === 12) return [300, 43.5];
  if (index === 13) return [300, 20];
  if (index >= 14 && index <= 17) {
    const panel = index - 14;
    const col = panel % 2;
    const row = Math.floor(panel / 2);
    return [250 + col * 50 + 25, 27 + row * 20 + 10];
  }
  if (index === 18) return [296, 112];
  return [55, 108];
}

function buildBandPath(startFraction: number, endFraction: number): Path2D {
  const path = new Path2D();
  for (let sample = 0; sample <= STRAKE_SAMPLES; sample += 1) {
    const u = sample / STRAKE_SAMPLES;
    const px = 54 + 484 * u;
    const py = hullTop(u) + hullDepth(u) * startFraction;
    if (sample === 0) path.moveTo(px, py);
    else path.lineTo(px, py);
  }
  for (let sample = STRAKE_SAMPLES; sample >= 0; sample -= 1) {
    const u = sample / STRAKE_SAMPLES;
    const px = 54 + 484 * u;
    const py = hullTop(u) + hullDepth(u) * endFraction;
    path.lineTo(px, py);
  }
  path.closePath();
  return path;
}

function buildEdgePath(fraction: number): Path2D {
  const path = new Path2D();
  for (let sample = 0; sample <= STRAKE_SAMPLES; sample += 1) {
    const u = sample / STRAKE_SAMPLES;
    const px = 54 + 484 * u;
    const py = hullTop(u) + hullDepth(u) * fraction;
    if (sample === 0) path.moveTo(px, py);
    else path.lineTo(px, py);
  }
  return path;
}

function buildStrakeGeometry(strake: number): StrakeGeometry {
  const f0 = strake / STRAKE_COUNT;
  const f1 = (strake + 1) / STRAKE_COUNT;
  const path = buildBandPath(f0, f1);
  const top = buildEdgePath(f0);
  const bottom = buildEdgePath(f1);
  const grains: Path2D[] = [];
  for (let line = 0; line < 3; line += 1) {
    const grain = new Path2D();
    const baseFraction = 0.2 + line * 0.3;
    const phase = strake * 1.7 + line * 2.3;
    for (let sample = 0; sample <= GRAIN_SAMPLES; sample += 1) {
      const u = sample / GRAIN_SAMPLES;
      const wobble =
        0.06 * Math.sin(u * Math.PI * (2.4 + line * 1.1) + phase) +
        0.02 * Math.sin(u * Math.PI * 6.1 + strake * 0.9);
      const fraction = Math.max(0.07, Math.min(0.93, baseFraction + wobble));
      const gx = 54 + 484 * u;
      const gy = hullTop(u) + hullDepth(u) * (strake + fraction) / STRAKE_COUNT;
      if (sample === 0) grain.moveTo(gx, gy);
      else grain.lineTo(gx, gy);
    }
    grains.push(grain);
  }
  const seamU = 0.18 + ((strake * 0.37 + 0.11) % 0.62);
  const seamX = 54 + 484 * seamU;
  const seamTop = hullTop(seamU) + hullDepth(seamU) * f0;
  const seamBottom = hullTop(seamU) + hullDepth(seamU) * f1;
  const nails: { x: number; y: number }[] = [];
  for (const u of [0.04, 0.96]) {
    nails.push({
      x: 54 + 484 * u,
      y: hullTop(u) + hullDepth(u) * (strake + 0.5) / STRAKE_COUNT,
    });
  }
  return { path, top, bottom, grains, seamX, seamTop, seamBottom, nails };
}

function oarGeometries(): OarGeometry[] {
  const oars: OarGeometry[] = [];
  for (let oar = 0; oar < OAR_COUNT; oar += 1) {
    const u = 0.16 + oar * 0.135;
    const x1 = 54 + 484 * u;
    const y1 = hullTop(u) + 7;
    const x2 = x1 + 14;
    const y2 = 139;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    oars.push({ x1, y1, x2, y2, ux, uy, nx: -uy, ny: ux });
  }
  return oars;
}

function addQuad(
  path: Path2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  halfStart: number,
  halfEnd: number,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  path.moveTo(x1 + nx * halfStart, y1 + ny * halfStart);
  path.lineTo(x2 + nx * halfEnd, y2 + ny * halfEnd);
  path.lineTo(x2 - nx * halfEnd, y2 - ny * halfEnd);
  path.lineTo(x1 - nx * halfStart, y1 - ny * halfStart);
  path.closePath();
}

function addBlade(
  path: Path2D,
  x2: number,
  y2: number,
  ux: number,
  uy: number,
  nx: number,
  ny: number,
  back: number,
  depth: number,
  halfWidth: number,
): void {
  const ax = x2 - ux * back;
  const ay = y2 - uy * back;
  const bx = x2 - ux * back * 0.35;
  const by = y2 - uy * back * 0.35;
  const cx = x2 + ux * depth;
  const cy = y2 + uy * depth;
  const neck = halfWidth * 0.35;
  const tip = halfWidth * 0.3;
  path.moveTo(ax + nx * neck, ay + ny * neck);
  path.lineTo(bx + nx * halfWidth, by + ny * halfWidth);
  path.lineTo(cx + nx * tip, cy + ny * tip);
  path.lineTo(cx - nx * tip, cy - ny * tip);
  path.lineTo(bx - nx * halfWidth, by - ny * halfWidth);
  path.lineTo(ax - nx * neck, ay - ny * neck);
  path.closePath();
}

export function mountShipStage(canvas: HTMLCanvasElement, controller: ShipController) {
  const contextResult = canvas.getContext('2d');
  if (!contextResult) throw new Error('Canvas 2D context unavailable');
  const context: CanvasRenderingContext2D = contextResult;
  const style = getComputedStyle(canvas);
  const token = (name: string) => style.getPropertyValue(name).trim();
  const neutral: Rgb = [120, 120, 120];
  const readRgb = (name: string): Rgb => parseColor(token(name)) ?? neutral;
  const palette = {
    bg: readRgb('--color-viewport'),
    surface: readRgb('--color-surface'),
    border: readRgb('--color-border'),
    line: readRgb('--color-border-strong'),
    text: readRgb('--color-text'),
    secondary: readRgb('--color-text-secondary'),
    muted: readRgb('--color-muted'),
    accent: readRgb('--color-accent'),
    original: readRgb('--color-ship-original'),
    replacement: readRgb('--color-ship-replacement'),
    ghost: readRgb('--color-ship-ghost'),
  };
  const fontMono = token('--font-mono') || 'ui-monospace, monospace';

  const originalLook: WoodLook = (() => {
    const base = mixColor(palette.original, palette.bg, 0.28);
    const grain = mixColor(palette.original, palette.bg, 0.72);
    const highlight = mixColor(palette.original, palette.text, 0.28);
    const edge = mixColor(palette.original, palette.bg, 0.58);
    const cloth = mixColor(palette.original, palette.bg, 0.42);
    const clothShade = mixColor(palette.original, palette.bg, 0.7);
    const clothLight = mixColor(palette.original, palette.text, 0.16);
    return buildLook(base, grain, highlight, edge, cloth, clothShade, clothLight, palette.bg);
  })();

  const replacementLook: WoodLook = (() => {
    const base = mixColor(palette.replacement, palette.text, 0.18);
    const grain = mixColor(palette.replacement, palette.bg, 0.5);
    const highlight = mixColor(palette.replacement, palette.text, 0.6);
    const edge = mixColor(palette.replacement, palette.bg, 0.32);
    const cloth = mixColor(palette.replacement, palette.text, 0.26);
    const clothShade = mixColor(palette.replacement, palette.bg, 0.22);
    const clothLight = mixColor(palette.replacement, palette.text, 0.62);
    return buildLook(base, grain, highlight, edge, cloth, clothShade, clothLight, palette.bg);
  })();

  function buildLook(
    baseRgb: Rgb,
    grainRgb: Rgb,
    highlightRgb: Rgb,
    edgeRgb: Rgb,
    clothRgb: Rgb,
    clothShadeRgb: Rgb,
    clothLightRgb: Rgb,
    bg: Rgb,
  ): WoodLook {
    const strakeFills = Array.from({ length: STRAKE_COUNT }, (_, strake) => {
      const shade =
        0.04 +
        (strake / (STRAKE_COUNT - 1)) * 0.12 +
        ((strake * 7) % 5) * 0.012;
      return css(mixColor(baseRgb, bg, shade));
    });
    return {
      strakeFills,
      base: css(baseRgb),
      baseDark: css(mixColor(baseRgb, bg, 0.4)),
      grain: css(grainRgb, 0.42),
      grainSoft: css(grainRgb, 0.26),
      grainStrong: css(grainRgb, 0.58),
      grainHighlight: css(highlightRgb, 0.2),
      seam: css(grainRgb, 0.55),
      nail: css(grainRgb, 0.75),
      edge: css(edgeRgb, 0.92),
      highlight: css(highlightRgb, 0.42),
      highlightSoft: css(highlightRgb, 0.2),
      cloth: css(clothRgb, 0.9),
      clothShade: css(clothShadeRgb, 0.58),
      clothLight: css(clothLightRgb, 0.42),
      clothLine: css(clothShadeRgb, 0.38),
      clothEdge: css(edgeRgb, 0.95),
    };
  }

  const ghostFill = css(mixColor(palette.ghost, palette.bg, 0.15), 0.2);
  const ghostStroke = css(mixColor(palette.ghost, palette.secondary, 0.38), 0.58);
  const trimStroke = css(mixColor(palette.muted, palette.secondary, 0.34), 0.52);
  const trimFill = css(mixColor(palette.muted, palette.bg, 0.48), 0.5);
  const trimDark = css(mixColor(palette.border, palette.bg, 0.2), 0.85);
  const waterFar = mixColor(palette.replacement, palette.bg, 0.74);
  const waterMid = mixColor(palette.replacement, palette.bg, 0.58);
  const waterNear = mixColor(palette.replacement, palette.secondary, 0.22);
  const waterLayers = [
    { y: 0.16, amp: 1.5, waves: 1.05, speed: 4, color: waterFar, alpha: 0.06, phase: 0.4, step: 7 },
    { y: 0.42, amp: 2.1, waves: 0.82, speed: 8, color: waterMid, alpha: 0.075, phase: 1.9, step: 9 },
    { y: 0.66, amp: 2.6, waves: 0.62, speed: 13, color: waterNear, alpha: 0.085, phase: 2.8, step: 11 },
    { y: 0.88, amp: 3.2, waves: 0.48, speed: 19, color: waterNear, alpha: 0.095, phase: 0.9, step: 13 },
  ].map((layer) => ({
    ...layer,
    lineColorA: css(layer.color, layer.alpha),
    lineColorB: css(layer.color, layer.alpha + 0.018),
  }));
  const hudText = css(palette.text, 0.94);
  const hudSecondary = css(palette.secondary, 0.86);
  const hudMuted = css(palette.muted, 0.92);
  const hudAccent = css(palette.accent, 0.96);
  const hudOriginal = css(palette.original, 0.96);
  const hudReplacement = css(palette.replacement, 0.96);
  const hudEmpty = css(palette.ghost, 0.55);
  const hudBorder = css(palette.border, 0.95);
  const hudBarBg = css(palette.bg, 0.9);
  const hudPileText = css(palette.secondary, 0.82);

  const strakes: StrakeGeometry[] = [];
  for (let strake = 0; strake < STRAKE_COUNT; strake += 1) {
    strakes.push(buildStrakeGeometry(strake));
  }
  const oars = oarGeometries();

  const gunwalePath = buildEdgePath(0);
  const keelPath = buildEdgePath(1);
  const sternPath = new Path2D();
  sternPath.moveTo(72, hullTop(0));
  sternPath.quadraticCurveTo(48, 59, 45, 28);
  sternPath.lineTo(37, 20);
  const ramPath = new Path2D();
  ramPath.moveTo(536, hullTop(1) + 2);
  ramPath.lineTo(574, 70);
  ramPath.lineTo(598, 73);
  ramPath.lineTo(572, 84);
  ramPath.lineTo(536, hullTop(1) + hullDepth(1) - 1);
  ramPath.closePath();

  const ghostPaths: Path2D[] = [];
  for (let index = 0; index < COMPONENT_COUNT; index += 1) {
    ghostPaths.push(buildGhostPath(index));
  }

  function buildGhostPath(index: number): Path2D {
    if (index < STRAKE_COUNT) return strakes[index]!.path;
    const path = new Path2D();
    if (index === 12) {
      path.moveTo(300 - 2.8, 78);
      path.lineTo(300 - 1.8, 9);
      path.lineTo(300 + 1.8, 9);
      path.lineTo(300 + 2.8, 78);
      path.closePath();
      return path;
    }
    if (index === 13) {
      path.rect(224, 20 - 2.2, 152, 4.4);
      return path;
    }
    if (index >= 14 && index <= 17) {
      const panel = index - 14;
      const col = panel % 2;
      const row = Math.floor(panel / 2);
      path.rect(250 + col * 50, 27 + row * 20, 50, 20);
      return path;
    }
    if (index === 18) {
      for (const oar of oars) {
        addQuad(path, oar.x1, oar.y1, oar.x2, oar.y2, 0.9, 1.3);
        addBlade(path, oar.x2, oar.y2, oar.ux, oar.uy, oar.nx, oar.ny, 8, 2.5, 2.6);
      }
      return path;
    }
    const dx = 37 - 50;
    const dy = 145 - 137;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    addQuad(path, 73, 78, 50, 137, 1.2, 1.4);
    addQuad(path, 50, 137, 37, 145, 1.4, 1.2);
    addBlade(path, 37, 145, ux, uy, -uy, ux, 12, 2.5, 3.3);
    return path;
  }

  const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let reducedMotion = reducedMotionQuery?.matches ?? false;
  let currentState = controller.getState();
  let replacedSet = new Set(currentState.replacedParts);
  let previousReplaced = new Set(currentState.replacedParts);
  const swapAnims = new Map<number, SwapAnimation>();
  let reassembly: ReassemblyAnimation | null = null;
  let width = 0;
  let height = 0;
  let visible = true;
  let pageVisible = !document.hidden;
  let destroyed = false;
  let frame = 0;
  let lastPaintMs = 0;
  let startTime = performance.now() / 1000;
  let compact = false;
  const layoutRetry = createLayoutRetry(() => {
    drawFrame(performance.now() / 1000);
  });

  function applyPartTransform(index: number, transform: PartTransform | undefined, draw: () => void): void {
    context.save();
    if (transform) {
      if (transform.alpha <= 0.005) {
        context.restore();
        return;
      }
      context.globalAlpha *= transform.alpha;
      const [cx, cy] = partCenter(index);
      context.translate(cx + transform.dx, cy + transform.dy);
      context.rotate(transform.rot);
      context.scale(transform.scale, transform.scale);
      context.translate(-cx, -cy);
    }
    draw();
    context.restore();
  }

  function drawStrakeWood(index: number, look: WoodLook, px: number): void {
    const geometry = strakes[index]!;
    context.save();
    context.clip(geometry.path);
    context.fillStyle = look.strakeFills[index]!;
    context.fill(geometry.path);
    const grainLines = compact ? 2 : 3;
    for (let line = 0; line < grainLines; line += 1) {
      context.strokeStyle = line === grainLines - 1 ? look.grainSoft : look.grain;
      context.lineWidth = 0.8 * px;
      context.stroke(geometry.grains[line]!);
    }
    context.strokeStyle = look.grainHighlight;
    context.lineWidth = 0.7 * px;
    context.stroke(geometry.grains[0]!);
    context.strokeStyle = look.seam;
    context.lineWidth = 0.9 * px;
    context.beginPath();
    context.moveTo(geometry.seamX, geometry.seamTop);
    context.lineTo(geometry.seamX, geometry.seamBottom);
    context.stroke();
    context.fillStyle = look.nail;
    const nailRadius = 1.0 * px;
    for (const nail of geometry.nails) {
      context.beginPath();
      context.arc(nail.x, nail.y, nailRadius, 0, TAU);
      context.fill();
    }
    context.restore();
    context.strokeStyle = look.edge;
    context.lineWidth = 0.95 * px;
    context.stroke(geometry.path);
    context.strokeStyle = look.highlight;
    context.lineWidth = 0.65 * px;
    context.stroke(geometry.top);
    context.strokeStyle = look.grainSoft;
    context.lineWidth = 0.9 * px;
    context.stroke(geometry.bottom);
  }

  function drawMastWood(look: WoodLook, px: number): void {
    const halfBottom = Math.max(2.8, 2.1 * px);
    const halfTop = halfBottom * 0.64;
    const path = new Path2D();
    path.moveTo(300 - halfBottom, 78);
    path.lineTo(300 - halfTop, 9);
    path.lineTo(300 + halfTop, 9);
    path.lineTo(300 + halfBottom, 78);
    path.closePath();
    context.fillStyle = look.base;
    context.fill(path);
    context.strokeStyle = look.edge;
    context.lineWidth = 1.0 * px;
    context.stroke(path);
    context.save();
    context.clip(path);
    const grainCount = compact ? 2 : 3;
    for (let line = 0; line < grainCount; line += 1) {
      const frac = (line + 1) / (grainCount + 1);
      const pathLine = new Path2D();
      for (let sample = 0; sample <= 10; sample += 1) {
        const t = sample / 10;
        const y = 78 - (78 - 9) * t;
        const halfWidth = halfBottom + (halfTop - halfBottom) * t;
        const offset = (frac - 0.5) * 2 * halfWidth * 0.72 + Math.sin(t * 9 + line * 1.7) * 0.35;
        const x = 300 + offset;
        if (sample === 0) pathLine.moveTo(x, y);
        else pathLine.lineTo(x, y);
      }
      context.strokeStyle = line === 0 ? look.grainSoft : look.grain;
      context.lineWidth = 0.75 * px;
      context.stroke(pathLine);
    }
    context.strokeStyle = look.highlight;
    context.lineWidth = 0.75 * px;
    context.beginPath();
    context.moveTo(300 - halfBottom * 0.52, 76);
    context.lineTo(300 - halfTop * 0.5, 11);
    context.stroke();
    context.fillStyle = look.baseDark;
    for (const bandY of [34, 57, 72]) {
      const t = (78 - bandY) / (78 - 9);
      const halfWidth = halfBottom + (halfTop - halfBottom) * t + 0.6;
      context.fillRect(300 - halfWidth, bandY - 1.1, halfWidth * 2, 2.2);
    }
    context.restore();
    context.fillStyle = look.base;
    context.beginPath();
    context.arc(300, 9, halfTop * 0.9, 0, TAU);
    context.fill();
    context.strokeStyle = look.edge;
    context.lineWidth = 0.9 * px;
    context.stroke();
  }

  function drawYardarmWood(look: WoodLook, px: number): void {
    const half = Math.max(2.2, 1.55 * px);
    const path = new Path2D();
    path.moveTo(224, 20 - half * 0.55);
    path.quadraticCurveTo(226, 20 - half, 230, 20 - half);
    path.lineTo(370, 20 - half);
    path.quadraticCurveTo(374, 20 - half, 376, 20 - half * 0.55);
    path.lineTo(376, 20 + half * 0.55);
    path.quadraticCurveTo(374, 20 + half, 370, 20 + half);
    path.lineTo(230, 20 + half);
    path.quadraticCurveTo(226, 20 + half, 224, 20 + half * 0.55);
    path.closePath();
    context.fillStyle = look.base;
    context.fill(path);
    context.strokeStyle = look.edge;
    context.lineWidth = 0.95 * px;
    context.stroke(path);
    context.save();
    context.clip(path);
    for (let line = 0; line < 2; line += 1) {
      context.strokeStyle = line === 0 ? look.grainSoft : look.grain;
      context.lineWidth = 0.7 * px;
      context.beginPath();
      for (let sample = 0; sample <= 14; sample += 1) {
        const t = sample / 14;
        const x = 226 + (374 - 226) * t;
        const y = 20 + (line === 0 ? -0.35 : 0.35) * half + Math.sin(t * 13 + line * 2) * 0.35;
        if (sample === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
    }
    context.strokeStyle = look.highlight;
    context.lineWidth = 0.7 * px;
    context.beginPath();
    context.moveTo(232, 20 - half * 0.58);
    context.lineTo(368, 20 - half * 0.58);
    context.stroke();
    context.fillStyle = look.baseDark;
    context.fillRect(293.5, 17, 2.4, 6);
    context.fillRect(304.5, 17, 2.4, 6);
    context.restore();
    context.fillStyle = look.base;
    for (const endX of [225, 375]) {
      context.beginPath();
      context.arc(endX, 20, half * 0.62, 0, TAU);
      context.fill();
      context.strokeStyle = look.edge;
      context.lineWidth = 0.85 * px;
      context.stroke();
    }
  }

  function drawSailWood(index: number, look: WoodLook, px: number): void {
    const panel = index - 14;
    const col = panel % 2;
    const row = Math.floor(panel / 2);
    const x = 250 + col * 50;
    const y = 27 + row * 20;
    const w = 50;
    const h = 20;
    context.fillStyle = look.cloth;
    context.fillRect(x + 0.5, y + 0.5, w - 1, h - 1);
    context.fillStyle = look.clothShade;
    context.fillRect(x + 0.5, y + 0.5, w - 1, 2.4);
    context.fillRect(x + 0.5, y + h - 3.1, w - 1, 2.6);
    context.fillRect(x + w - 3.4, y + 0.5, 2.9, h - 1);
    if (!compact) {
      context.save();
      context.globalAlpha *= 0.55;
      context.fillStyle = look.clothLight;
      context.fillRect(x + 3, y + 3, 1.2, h - 7);
      context.fillRect(x + 3 + w / 2, y + 3, 0.9, h - 7);
      context.restore();
    }
    context.strokeStyle = look.clothLine;
    context.lineWidth = 0.8 * px;
    const seamEvery = compact ? 25 : 12.5;
    const sway = col === 0 ? 1.6 : -1.6;
    for (let seam = x + seamEvery; seam < x + w - 2; seam += seamEvery) {
      context.beginPath();
      context.moveTo(seam, y + 2.5);
      context.quadraticCurveTo(seam + sway, y + h / 2, seam, y + h - 2.5);
      context.stroke();
    }
    if (!compact) {
      context.strokeStyle = look.clothLight;
      context.lineWidth = 0.7 * px;
      context.beginPath();
      context.moveTo(x + 5, y + h * 0.35);
      context.quadraticCurveTo(x + w * 0.5, y + h * 0.25, x + w - 6, y + h * 0.48);
      context.stroke();
      context.fillStyle = look.clothLight;
      for (const [cx, cy] of [
        [x + 4, y + 4],
        [x + w - 4, y + 4],
        [x + 4, y + h - 4],
        [x + w - 4, y + h - 4],
      ] as const) {
        context.beginPath();
        context.arc(cx, cy, 0.85, 0, TAU);
        context.fill();
      }
    }
    context.strokeStyle = look.clothEdge;
    context.lineWidth = 1.0 * px;
    context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    context.strokeStyle = look.highlightSoft;
    context.lineWidth = 0.65 * px;
    context.beginPath();
    context.moveTo(x + 2, y + 1.5);
    context.lineTo(x + w - 2, y + 1.5);
    context.stroke();
  }

  function addBladeToContext(
    x2: number,
    y2: number,
    ux: number,
    uy: number,
    nx: number,
    ny: number,
    back: number,
    depth: number,
    halfWidth: number,
  ): void {
    const ax = x2 - ux * back;
    const ay = y2 - uy * back;
    const bx = x2 - ux * back * 0.35;
    const by = y2 - uy * back * 0.35;
    const cx = x2 + ux * depth;
    const cy = y2 + uy * depth;
    const neck = halfWidth * 0.35;
    const tip = halfWidth * 0.3;
    context.moveTo(ax + nx * neck, ay + ny * neck);
    context.lineTo(bx + nx * halfWidth, by + ny * halfWidth);
    context.lineTo(cx + nx * tip, cy + ny * tip);
    context.lineTo(cx - nx * tip, cy - ny * tip);
    context.lineTo(bx - nx * halfWidth, by - ny * halfWidth);
    context.lineTo(ax - nx * neck, ay - ny * neck);
    context.closePath();
  }

  function drawOarsWood(look: WoodLook, px: number): void {
    for (const oar of oars) {
      context.save();
      context.lineCap = 'round';
      context.strokeStyle = look.base;
      context.lineWidth = 1.8 * px;
      context.beginPath();
      context.moveTo(oar.x1, oar.y1);
      context.lineTo(oar.x2, oar.y2);
      context.stroke();
      const halfWidth = 2.05 * px;
      context.beginPath();
      addBladeToContext(
        oar.x2,
        oar.y2,
        oar.ux,
        oar.uy,
        oar.nx,
        oar.ny,
        8,
        2.5,
        halfWidth,
      );
      context.fillStyle = look.base;
      context.fill();
      context.strokeStyle = look.edge;
      context.lineWidth = 0.85 * px;
      context.stroke();
      context.fillStyle = look.highlightSoft;
      context.beginPath();
      context.arc(oar.x1, oar.y1, 1.25 * px, 0, TAU);
      context.fill();
      context.restore();
    }
  }

  function drawSteeringOarWood(look: WoodLook, px: number): void {
    const dx = 37 - 50;
    const dy = 145 - 137;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    const nx = -uy;
    const ny = ux;
    context.save();
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = look.base;
    context.lineWidth = 2.1 * px;
    context.beginPath();
    context.moveTo(73, 78);
    context.lineTo(50, 137);
    context.lineTo(37, 145);
    context.stroke();
    context.strokeStyle = look.grainSoft;
    context.lineWidth = 0.7 * px;
    context.beginPath();
    context.moveTo(73 + nx * 0.6 * px, 78 + ny * 0.6 * px);
    context.lineTo(50 + nx * 0.6 * px, 137 + ny * 0.6 * px);
    context.stroke();
    context.beginPath();
    addBladeToContext(37, 145, ux, uy, nx, ny, 12, 2.2, 3.0 * px);
    context.fillStyle = look.base;
    context.fill();
    context.strokeStyle = look.edge;
    context.lineWidth = 0.85 * px;
    context.stroke();
    context.strokeStyle = look.highlightSoft;
    context.lineWidth = 0.65 * px;
    context.beginPath();
    context.moveTo(72, 79);
    context.lineTo(86, 74);
    context.stroke();
    context.restore();
  }

  function drawWoodPart(
    index: number,
    look: WoodLook,
    px: number,
    transform?: PartTransform,
  ): void {
    applyPartTransform(index, transform, () => {
      if (index < STRAKE_COUNT) drawStrakeWood(index, look, px);
      else if (index === 12) drawMastWood(look, px);
      else if (index === 13) drawYardarmWood(look, px);
      else if (index >= 14 && index <= 17) drawSailWood(index, look, px);
      else if (index === 18) drawOarsWood(look, px);
      else drawSteeringOarWood(look, px);
    });
  }

  function drawGhostPart(index: number, px: number, alpha = 1): void {
    context.save();
    context.globalAlpha *= alpha;
    const path = ghostPaths[index]!;
    context.fillStyle = ghostFill;
    context.fill(path);
    context.strokeStyle = ghostStroke;
    context.lineWidth = 0.9 * px;
    context.setLineDash([3 * px, 3 * px]);
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.stroke(path);
    context.restore();
  }

  function drawHullTrim(px: number, dashed: boolean): void {
    context.save();
    context.lineJoin = 'round';
    context.lineCap = 'round';
    if (dashed) {
      context.setLineDash([3 * px, 3 * px]);
      context.strokeStyle = ghostStroke;
      context.lineWidth = 0.9 * px;
      context.stroke(gunwalePath);
      context.stroke(keelPath);
      context.stroke(sternPath);
      context.stroke(ramPath);
    } else {
      context.strokeStyle = trimStroke;
      context.lineWidth = 1.05 * px;
      context.stroke(gunwalePath);
      context.stroke(sternPath);
      context.fillStyle = trimFill;
      context.fill(ramPath);
      context.stroke(ramPath);
      context.strokeStyle = trimDark;
      context.lineWidth = 1.0 * px;
      context.stroke(keelPath);
    }
    context.restore();
  }

  function drawContinuityRail(px: number, time: number): void {
    context.save();
    context.lineCap = 'round';
    context.lineJoin = 'round';
    const railPoint = (u: number): [number, number] => [54 + 484 * u, hullTop(u) - 5.2];
    context.beginPath();
    for (let sample = 0; sample <= 32; sample += 1) {
      const [x, y] = railPoint(sample / 32);
      if (sample === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.strokeStyle = css(palette.bg, 0.8);
    context.lineWidth = 2.8 * px;
    context.stroke();
    context.strokeStyle = hudAccent;
    context.lineWidth = 1.5 * px;
    context.stroke();
    for (let node = 0; node < COMPONENT_COUNT; node += 1) {
      const u = 0.04 + (node / (COMPONENT_COUNT - 1)) * 0.92;
      const [x, y] = railPoint(u);
      context.fillStyle = css(palette.bg, 0.9);
      context.beginPath();
      context.arc(x, y, 2.5 * px, 0, TAU);
      context.fill();
      context.fillStyle = hudAccent;
      context.beginPath();
      context.arc(x, y, 1.45 * px, 0, TAU);
      context.fill();
    }
    if (!reducedMotion) {
      const beadU = 0.04 + 0.92 * ((time * 0.085) % 1);
      const [bx, by] = railPoint(beadU);
      context.fillStyle = css(mixColor(palette.accent, palette.text, 0.55), 0.95);
      context.beginPath();
      context.arc(bx, by, 2.1 * px, 0, TAU);
      context.fill();
    }
    context.restore();
  }

  function drawShip(ship: 'A' | 'B', row: ShipRow, now: number, time: number, pile: PilePosition): void {
    const { x, y, scale } = row;
    if (scale <= 0) return;
    const px = 1 / scale;
    const bob = reducedMotion ? 0 : Math.sin(time * 0.9 + (ship === 'B' ? 1.9 : 0)) * 0.85;
    const reassemblyElapsed = reassembly ? now - reassembly.start : null;
    const reassemblyActive =
      reassemblyElapsed !== null && reassemblyElapsed < REASSEMBLY_TOTAL;
    const dyBetweenRows = (layoutTopY - layoutBottomY) / scale;
    const pileLocal = {
      x: (pile.x - x) / scale,
      y: (pile.y - y) / scale,
    };
    context.save();
    context.translate(x, y + bob * scale);
    context.scale(scale, scale);

    if (ship === 'B') {
      for (const index of PART_DRAW_ORDER) {
        const hasAnim = swapAnims.has(index);
        if (reassemblyActive || !replacedSet.has(index) || hasAnim) {
          drawGhostPart(index, px);
        }
      }
      for (const index of PART_DRAW_ORDER) {
        if (reassemblyActive && reassemblyElapsed !== null) {
          const delay =
            REASSEMBLY_START_DELAY + index * REASSEMBLY_STAGGER;
          const progress = clamp01((reassemblyElapsed - delay) / REASSEMBLY_FLIGHT);
          if (progress <= 0) continue;
          const eased = easeOutCubic(progress);
          const [cx, cy] = partCenter(index);
          const dx0 = pileLocal.x - cx;
          const dy0 = pileLocal.y - cy;
          const arc = Math.sin(Math.PI * eased);
          const direction = index % 2 === 0 ? 1 : -1;
          drawWoodPart(index, originalLook, px, {
            dx: dx0 * (1 - eased) + direction * 7 * arc,
            dy: dy0 * (1 - eased) - 8 * arc,
            rot: ((index % 5) - 2) * 0.05 * (1 - eased),
            scale: 0.52 + 0.48 * eased,
            alpha: smoothstep(clamp01(progress / 0.18)),
          });
          continue;
        }
        const isReplaced = replacedSet.has(index);
        const anim = swapAnims.get(index);
        if (!anim) {
          if (isReplaced) drawWoodPart(index, originalLook, px);
          continue;
        }
        const raw = (now - anim.start - anim.delay) / SWAP_DURATION;
        if (anim.direction === 'replace') {
          if (raw <= 0) continue;
          if (raw >= 1) {
            drawWoodPart(index, originalLook, px);
            continue;
          }
          const eased = easeInOutCubic(clamp01((raw - 0.05) / 0.95));
          const direction = index % 2 === 0 ? 1 : -1;
          drawWoodPart(index, originalLook, px, {
            dx: direction * 9 * Math.sin(Math.PI * eased),
            dy: dyBetweenRows * (1 - eased),
            rot: 0.05 * (1 - eased),
            scale: 1,
            alpha: smoothstep(clamp01(raw / 0.22)),
          });
        } else {
          if (raw <= 0) {
            drawWoodPart(index, originalLook, px);
            continue;
          }
          if (raw >= 1) continue;
          const eased = easeInOutCubic(clamp01(raw / 0.95));
          const direction = index % 2 === 0 ? 1 : -1;
          drawWoodPart(index, originalLook, px, {
            dx: direction * 9 * Math.sin(Math.PI * eased),
            dy: dyBetweenRows * eased,
            rot: -0.05 * eased,
            scale: 1,
            alpha: 1 - smoothstep(clamp01(raw / 0.86)),
          });
        }
      }
      drawHullTrim(px, reassemblyActive || replacedSet.size === 0);
    } else {
      for (const index of PART_DRAW_ORDER) {
        const isReplaced = replacedSet.has(index);
        const anim = swapAnims.get(index);
        if (!anim) {
          drawWoodPart(index, isReplaced ? replacementLook : originalLook, px);
          continue;
        }
        const raw = (now - anim.start - anim.delay) / SWAP_DURATION;
        const oldLook = anim.direction === 'replace' ? originalLook : replacementLook;
        const newLook = anim.direction === 'replace' ? replacementLook : originalLook;
        if (raw <= 0) {
          drawWoodPart(index, oldLook, px);
          continue;
        }
        if (raw >= 1) {
          drawWoodPart(index, isReplaced ? replacementLook : originalLook, px);
          continue;
        }
        const lift = easeInOutCubic(clamp01(raw / 0.45));
        if (lift < 0.995) {
          const [cx] = partCenter(index);
          const direction = cx < 296 ? -1 : 1;
          drawWoodPart(index, oldLook, px, {
            dx: direction * 4 * lift,
            dy: -15 * lift,
            rot: direction * 0.05 * lift,
            scale: 1,
            alpha: 1 - smoothstep(clamp01(raw / 0.45)),
          });
        }
        const settle = easeOutCubic(clamp01((raw - 0.18) / 0.82));
        const alpha = smoothstep(clamp01((raw - 0.14) / 0.3));
        if (alpha > 0.005) {
          drawWoodPart(index, newLook, px, {
            dx: 0,
            dy: -14 * (1 - settle),
            rot: 0.04 * (1 - settle),
            scale: 1,
            alpha,
          });
        }
      }
      drawHullTrim(px, false);
      drawContinuityRail(px, time);
    }
    context.restore();
  }

  // Row origins for the current frame; the B-row arrival animation starts from
  // the matching slot on ship A.
  let layoutTopY = 0;
  let layoutBottomY = 0;

  function drawWater(time: number, layout: ReturnType<typeof shipLayout>): void {
    const segments = compact ? 14 : 28;
    context.save();
    context.lineWidth = 1;
    for (const layer of waterLayers) {
      for (let line = 0; line < 2; line += 1) {
        const baseY = height * layer.y + line * layer.step;
        context.beginPath();
        for (let sample = 0; sample <= segments; sample += 1) {
          const x = (width * sample) / segments;
          const angle =
            ((x + time * layer.speed) / Math.max(width, 1)) * TAU * layer.waves +
            layer.phase +
            line * 1.7;
          const y =
            baseY +
            Math.sin(angle) * layer.amp +
            Math.sin(angle * 2.17 + line * 1.3) * layer.amp * 0.28;
          if (sample === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.strokeStyle = line === 0 ? layer.lineColorA : layer.lineColorB;
        context.stroke();
      }
    }
    context.restore();

    const fraction = replacedSet.size / COMPONENT_COUNT;
    const rows: { ship: 'A' | 'B'; y: number }[] = [
      { ship: 'A', y: layout.topY },
      { ship: 'B', y: layout.bottomY },
    ];
    for (const row of rows) {
      const amberShare = row.ship === 'A' ? 1 - fraction : fraction;
      const freshShare = row.ship === 'A' ? fraction : 1 - fraction;
      const x0 = layout.shipLeft + 68 * layout.scale;
      const x1 = layout.shipLeft + 532 * layout.scale;
      const yBase = row.y + 148 * layout.scale;
      const waveSegments = compact ? 12 : 22;
      const strokes = [
        { color: palette.original, alpha: 0.05 + 0.18 * amberShare, phase: 0.3 },
        { color: palette.replacement, alpha: 0.04 + 0.14 * freshShare, phase: 2.1 },
      ];
      for (const stroke of strokes) {
        context.beginPath();
        for (let sample = 0; sample <= waveSegments; sample += 1) {
          const t = sample / waveSegments;
          const x = x0 + (x1 - x0) * t;
          const wave =
            Math.sin(t * TAU * 2.4 + time * 1.25 + stroke.phase) * 1.5 * layout.scale +
            Math.sin(t * TAU * 5.2 - time * 0.8 + stroke.phase) * 0.55 * layout.scale;
          const y = yBase + wave;
          if (sample === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.strokeStyle = css(stroke.color, stroke.alpha);
        context.lineWidth = 1.15;
        context.stroke();
      }
    }
  }

  function computePile(layout: ReturnType<typeof shipLayout>): PilePosition {
    const rowHeight = 152 * layout.scale;
    const rowAEnd = layout.topY + rowHeight;
    const gap = layout.bottomY - rowAEnd;
    if (gap >= 76) {
      return {
        x: width / 2,
        y: rowAEnd + Math.max(18, (gap - 36) / 2),
        maxLength: Math.min(150, Math.max(72, width - 24)),
        inGap: true,
      };
    }
    if (layout.shipLeft >= 60) {
      return {
        x: layout.shipLeft * 0.5,
        y: layout.bottomY + 80 * layout.scale,
        maxLength: Math.max(40, layout.shipLeft - 16),
        inGap: false,
      };
    }
    return {
      x: width / 2,
      y: rowAEnd + Math.max(18, (gap - 36) / 2),
      maxLength: Math.min(150, Math.max(72, width - 24)),
      inGap: true,
    };
  }

  function drawPile(
    layout: ReturnType<typeof shipLayout>,
    pile: PilePosition,
    elapsed: number,
    fontSize: number,
  ): void {
    let started = 0;
    for (let index = 0; index < COMPONENT_COUNT; index += 1) {
      const delay = REASSEMBLY_START_DELAY + index * REASSEMBLY_STAGGER;
      if (elapsed > delay + 0.01) started += 1;
    }
    const remaining = COMPONENT_COUNT - started;
    if (remaining <= 0) return;
    const layers = Math.min(5, Math.ceil(remaining / 4));
    const plankLength = Math.max(
      36,
      Math.min(150, pile.maxLength, Math.max(72, 170 * layout.scale)),
    );
    const stackHeight = layers * 4.4;
    context.save();
    context.translate(pile.x, pile.y);
    context.rotate(-0.05);
    for (let layer = 0; layer < layers; layer += 1) {
      const length = plankLength * (0.84 + (layer % 2) * 0.12);
      const y = -stackHeight / 2 + layer * 4.4;
      const offset = (layer % 2 === 0 ? -1 : 1) * 3;
      context.fillStyle = originalLook.base;
      context.fillRect(-length / 2 + offset, y, length, 3.4);
      context.strokeStyle = originalLook.edge;
      context.lineWidth = 0.9;
      context.strokeRect(-length / 2 + offset, y, length, 3.4);
      context.strokeStyle = originalLook.grainSoft;
      context.lineWidth = 0.7;
      context.beginPath();
      context.moveTo(-length / 2 + offset + 4, y + 1.6);
      context.lineTo(length / 2 + offset - 4, y + 1.6);
      context.stroke();
    }
    context.fillStyle = originalLook.baseDark;
    context.fillRect(-4, -stackHeight / 2 - 1, 8, stackHeight + 2);
    context.restore();

    const label = 'ORIGINALS -> SHIP B';
    const labelFontSize = Math.max(8, fontSize - 1);
    context.save();
    context.font = `600 ${labelFontSize}px ${fontMono}`;
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    context.fillStyle = hudPileText;
    const labelWidth = context.measureText(label).width;
    const labelX = Math.max(
      labelWidth / 2 + 4,
      Math.min(width - labelWidth / 2 - 4, pile.x),
    );
    context.fillText(label, labelX, pile.y + stackHeight / 2 + 14);
    context.restore();
  }

  function drawMaterialBar(
    x: number,
    centerY: number,
    w: number,
    ship: 'A' | 'B',
  ): void {
    const barHeight = fontSizeForWidth() >= 10 ? 6 : 5;
    const outerHeight = barHeight + 2;
    const top = centerY - outerHeight / 2;
    context.fillStyle = hudBarBg;
    context.fillRect(x, top, w, outerHeight);
    context.strokeStyle = hudBorder;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, top + 0.5, Math.max(0, w - 1), outerHeight - 1);
    const innerX = x + 1;
    const innerY = top + 1;
    const innerWidth = Math.max(1, w - 2);
    const gap = width < 520 ? 1 : 1.5;
    const cellWidth = Math.max(1, (innerWidth - gap * (COMPONENT_COUNT - 1)) / COMPONENT_COUNT);
    for (let index = 0; index < COMPONENT_COUNT; index += 1) {
      const cx = innerX + index * (cellWidth + gap);
      const replaced = replacedSet.has(index);
      if (ship === 'A') {
        context.fillStyle = replaced ? hudReplacement : hudOriginal;
      } else {
        context.fillStyle = replaced ? hudOriginal : hudEmpty;
      }
      context.fillRect(cx, innerY, cellWidth, barHeight);
      context.fillStyle = css(palette.text, 0.22);
      context.fillRect(cx, innerY, cellWidth, 1);
    }
  }

  function fontSizeForWidth(): number {
    return width < 520 ? 9 : 10;
  }

  function drawHud(layout: ReturnType<typeof shipLayout>): void {
    const fontSize = fontSizeForWidth();
    const hullX = layout.shipLeft + 54 * layout.scale;
    const hullEnd = hullX + 484 * layout.scale;
    const hullSpan = hullEnd - hullX;
    const materialA = 100 - Math.round((currentState.replaced / COMPONENT_COUNT) * 100);
    const materialB = Math.round((currentState.replaced / COMPONENT_COUNT) * 100);
    context.save();
    context.textBaseline = 'alphabetic';

    // Ship A: label, continuity status, material-origin bar.
    context.font = `600 ${fontSize}px ${fontMono}`;
    context.textAlign = 'left';
    context.fillStyle = hudText;
    context.fillText('SHIP A', hullX, layout.topY - 25);
    context.textAlign = 'right';
    context.fillStyle = hudAccent;
    context.fillText('CONTINUITY 100%', hullEnd, layout.topY - 25);
    const labelFont = `500 ${fontSize}px ${fontMono}`;
    context.font = labelFont;
    const labelA = `MATTER A ${materialA}%`;
    const labelAW = context.measureText(labelA).width;
    const barGap = 8;
    const barWA = Math.min(
      hullSpan * 0.56,
      Math.max(40, hullSpan - labelAW - barGap),
    );
    const barXA = hullEnd - barWA;
    context.textAlign = 'left';
    context.fillStyle = hudSecondary;
    context.fillText(labelA, hullX, layout.topY - 9);
    drawMaterialBar(barXA, layout.topY - 11, barWA, 'A');

    // Ship B: label, continuity status, material-origin bar, sitting in the
    // gap directly above the lower profile.
    const rowBTop = layout.bottomY;
    context.font = `600 ${fontSize}px ${fontMono}`;
    context.textAlign = 'left';
    context.fillStyle = hudText;
    context.fillText('SHIP B', hullX, rowBTop - 25);
    context.textAlign = 'right';
    context.fillStyle = hudMuted;
    context.fillText('CONTINUITY 0%', hullEnd, rowBTop - 25);
    context.font = labelFont;
    const labelB = `MATTER B ${materialB}%`;
    const labelBW = context.measureText(labelB).width;
    const barWB = Math.min(
      hullSpan * 0.56,
      Math.max(40, hullSpan - labelBW - barGap),
    );
    const barXB = hullEnd - barWB;
    context.textAlign = 'left';
    context.fillStyle = hudSecondary;
    context.fillText(labelB, hullX, rowBTop - 9);
    drawMaterialBar(barXB, rowBTop - 11, barWB, 'B');
    context.restore();
  }

  function syncCanvasSize(): boolean {
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width < 1 || bounds.height < 1) {
      layoutRetry.schedule();
      return false;
    }
    const ratio = Math.min(window.devicePixelRatio || 1, bounds.width < 640 ? 1.5 : 2);
    if (
      width !== bounds.width ||
      height !== bounds.height ||
      canvas.width !== Math.round(bounds.width * ratio) ||
      canvas.height !== Math.round(bounds.height * ratio)
    ) {
      width = bounds.width;
      height = bounds.height;
      compact = width < 640;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    return true;
  }

  function pruneAnimations(now: number): void {
    for (const [index, anim] of swapAnims) {
      if (now - anim.start - anim.delay > SWAP_DURATION + 0.05) {
        swapAnims.delete(index);
      }
    }
  }

  function drawFrame(now: number): void {
    if (destroyed || !visible || !pageVisible) return;
    if (!syncCanvasSize()) return;
    const ratio = canvas.width / Math.max(1, width);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const time = reducedMotion ? 0 : now - startTime;
    if (!reducedMotion) {
      pruneAnimations(now);
      if (reassembly && now - reassembly.start >= REASSEMBLY_TOTAL) {
        reassembly = null;
      }
    }
    context.fillStyle = css(palette.bg);
    context.fillRect(0, 0, width, height);
    const layout = shipLayout(width, height);
    if (layout.scale <= 0) return;
    layoutTopY = layout.topY;
    layoutBottomY = layout.bottomY;
    const pile = computePile(layout);
    const elapsed = reassembly ? now - reassembly.start : 0;
    drawWater(time, layout);
    drawShip('A', { x: layout.shipLeft, y: layout.topY, scale: layout.scale }, now, time, pile);
    if (reassembly) {
      drawPile(layout, pile, elapsed, fontSizeForWidth());
    }
    drawShip('B', { x: layout.shipLeft, y: layout.bottomY, scale: layout.scale }, now, time, pile);
    drawHud(layout);
  }

  function canAnimate(): boolean {
    return !destroyed && visible && pageVisible && !reducedMotion;
  }

  function scheduleFrame(): void {
    if (destroyed || frame || !canAnimate()) return;
    frame = requestAnimationFrame(onFrame);
  }

  function onFrame(timestamp: number): void {
    frame = 0;
    if (!canAnimate()) {
      lastPaintMs = 0;
      return;
    }
    if (compact) {
      if (lastPaintMs && timestamp - lastPaintMs < 1000 / 30 - 1) {
        scheduleFrame();
        return;
      }
    }
    lastPaintMs = timestamp;
    drawFrame(timestamp / 1000);
    scheduleFrame();
  }

  function requestDraw(): void {
    if (destroyed) return;
    if (reducedMotion) {
      drawFrame(performance.now() / 1000);
      return;
    }
    scheduleFrame();
  }

  function handleStateChange(): void {
    const next = controller.getState();
    const nextSet = new Set(next.replacedParts);
    const now = performance.now() / 1000;
    const changed: { index: number; direction: 'replace' | 'restore' }[] = [];
    for (let index = 0; index < COMPONENT_COUNT; index += 1) {
      const was = previousReplaced.has(index);
      const is = nextSet.has(index);
      if (was !== is) {
        changed.push({ index, direction: is ? 'replace' : 'restore' });
      }
    }
    currentState = next;
    replacedSet = nextSet;
    if (!reducedMotion) {
      changed.forEach((change, order) => {
        swapAnims.set(change.index, {
          direction: change.direction,
          start: now,
          delay: Math.min(order * 0.035, 0.35),
        });
      });
      const wasFull = previousReplaced.size === COMPONENT_COUNT;
      const isFull = nextSet.size === COMPONENT_COUNT;
      if (!isFull) {
        reassembly = null;
      } else if (!wasFull) {
        reassembly = { start: now + 0.25 };
      } else if (next.reassembly && !reassembly) {
        reassembly = { start: now + 0.05 };
      }
    } else {
      swapAnims.clear();
      reassembly = null;
    }
    previousReplaced = nextSet;
    requestDraw();
  }

  function drawNow(): void {
    if (reducedMotion) drawFrame(performance.now() / 1000);
    else scheduleFrame();
  }

  const layoutRetryInitial = layoutRetry;

  const resizeObserver = new ResizeObserver(() => {
    width = 0;
    height = 0;
    lastPaintMs = 0;
    requestDraw();
  });
  resizeObserver.observe(canvas);
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    visible = Boolean(entry?.isIntersecting);
    if (visible) {
      lastPaintMs = 0;
      requestDraw();
    } else {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      lastPaintMs = 0;
    }
  });
  intersectionObserver.observe(canvas);
  const onVisibilityChange = () => {
    pageVisible = !document.hidden;
    if (!pageVisible) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      lastPaintMs = 0;
      return;
    }
    lastPaintMs = 0;
    requestDraw();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  const onReducedMotionChange = () => {
    reducedMotion = reducedMotionQuery?.matches ?? false;
    swapAnims.clear();
    if (reducedMotion) {
      reassembly = null;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      lastPaintMs = 0;
      drawFrame(performance.now() / 1000);
    } else {
      startTime = performance.now() / 1000;
      requestDraw();
    }
  };
  reducedMotionQuery?.addEventListener?.('change', onReducedMotionChange);

  const unsubscribe = controller.subscribe(handleStateChange);
  const click = (event: MouseEvent) => {
    const rect = canvas.getBoundingClientRect();
    const layout = shipLayout(rect.width, rect.height);
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    if (py < layout.topY || py > layout.topY + 150 * layout.scale) return;
    const index = shipPartAtPoint(px, py, layout.shipLeft, layout.topY, layout.scale);
    if (index !== undefined && index < COMPONENT_COUNT) {
      controller.set(replacePart({ ...controller.getState(), mode: 'step' }, index));
    }
  };
  canvas.addEventListener('click', click);

  if (!reducedMotion && replacedSet.size === COMPONENT_COUNT) {
    reassembly = { start: performance.now() / 1000 + 0.25 };
  }
  startTime = performance.now() / 1000;
  drawNow();
  scheduleFrame();

  return {
    destroy() {
      destroyed = true;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      layoutRetryInitial.cancel();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reducedMotionQuery?.removeEventListener?.('change', onReducedMotionChange);
      unsubscribe();
      canvas.removeEventListener('click', click);
    },
    refresh() {
      if (destroyed) return;
      visible = true;
      pageVisible = !document.hidden;
      width = 0;
      height = 0;
      lastPaintMs = 0;
      drawNow();
      scheduleFrame();
    },
  };
}
