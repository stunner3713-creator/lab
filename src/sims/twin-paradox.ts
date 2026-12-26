import { twinParadoxResult } from '../data/twin-paradox';
import type {
  TwinParadoxControlState,
  TwinParadoxController,
} from '../lib/twin-paradox-client';
import type { TwinParadoxRunState } from '../lib/twin-paradox-state';
import {
  earthSignalArrivalYears,
  gamma,
  travellerEmissionEvent,
  travellerPositionAtEarthTimeYears,
  travellerSignalArrivalYears,
} from '../physics/twin-paradox';

const TAU = Math.PI * 2;
/** Fixed visual pace for the trip animation, in seconds. */
const TRIP_VISUAL_SECONDS = 12;
const FRAME_INTERVAL = 1000 / 60;

interface Palette {
  viewport: string;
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

interface PanelLayout {
  titleSize: number;
  labelSize: number;
  valueSize: number;
  subSize: number;
  rateSize: number;
  gapValueSize: number;
  signalSize: number;
  desktop: boolean;
  dense: boolean;
  yTitle: number;
  yEarthLabel: number;
  yEarthValue: number;
  yEarthFinal: number;
  yTravLabel: number;
  yTravValue: number;
  yTravFinal: number;
  yDivider: number;
  yGapLabel: number;
  yGapValue: number;
  yDopplerLabel: number;
  yDopplerValue: number;
  yRate: number;
  yGamma: number;
  ySignalDivider: number;
  ySignalLabel: number;
  ySignalOne: number;
  ySignalTwo: number;
}

interface Scene {
  compact: boolean;
  desktop: boolean;
  densePanel: boolean;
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
  layout: PanelLayout;
}

export interface TwinParadoxStageHandle {
  destroy(): void;
}

function noopHandle(): TwinParadoxStageHandle {
  return { destroy() {} };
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

function computeMobilePanelLayout(
  panelY: number,
  compact: boolean,
): PanelLayout {
  const pad = compact ? 7 : 11;
  const titleSize = compact ? 7.5 : 9;
  const labelSize = compact ? 6.4 : 7.8;
  const valueSize = compact ? 11 : 16;
  const subSize = compact ? 6 : 7.4;
  const rateSize = compact ? 5.8 : 7.2;
  const gap = compact ? 7 : 14;
  const yTitle = panelY + pad + titleSize / 2;
  const yEarthLabel =
    yTitle + titleSize / 2 + (compact ? 9 : 15) + labelSize / 2;
  const yEarthValue = yEarthLabel + labelSize / 2 + valueSize * 0.62 + 2;
  const yEarthFinal = yEarthValue + valueSize / 2 + subSize * 0.65 + 1;
  const yTravLabel = yEarthFinal + subSize / 2 + gap + labelSize / 2;
  const yTravValue = yTravLabel + labelSize / 2 + valueSize * 0.62 + 2;
  const yTravFinal = yTravValue + valueSize / 2 + subSize * 0.65 + 1;
  const yDivider = yTravFinal + subSize / 2 + gap * 0.75;
  const yGapLabel = yDivider + gap * 0.45 + labelSize / 2;
  const yGapValue = yGapLabel + labelSize / 2 + valueSize * 0.58 + 1;
  const yDopplerLabel = yGapValue + valueSize / 2 + gap * 0.8 + labelSize / 2;
  const yDopplerValue = yDopplerLabel + labelSize / 2 + rateSize * 0.9 + 2;
  const yRate = yDopplerValue + rateSize + (compact ? 2 : 4);
  const yGamma = yRate + rateSize + (compact ? 5 : 9);
  // Compact panels omit the gamma footer so the light-signal key fits.
  const ySignalDivider = (compact ? yRate : yGamma) + (compact ? 6 : 12);
  const ySignalLabel = ySignalDivider + (compact ? 7 : 12);
  const ySignalOne = ySignalLabel + (compact ? 8 : 13);
  const ySignalTwo = ySignalOne + (compact ? 8 : 13);
  return {
    titleSize,
    labelSize,
    valueSize,
    subSize,
    rateSize,
    gapValueSize: valueSize * 0.8,
    signalSize: rateSize,
    desktop: false,
    dense: false,
    yTitle,
    yEarthLabel,
    yEarthValue,
    yEarthFinal,
    yTravLabel,
    yTravValue,
    yTravFinal,
    yDivider,
    yGapLabel,
    yGapValue,
    yDopplerLabel,
    yDopplerValue,
    yRate,
    yGamma,
    ySignalDivider,
    ySignalLabel,
    ySignalOne,
    ySignalTwo,
  };
}

/**
 * Desktop panel layout: all text is at least 12 px and the final readouts sit
 * beside the clock labels so the panel fits shorter viewports.
 */
function computeDesktopPanelLayout(panelY: number, dense: boolean): PanelLayout {
  const pad = dense ? 7 : 11;
  const titleSize = 12;
  const labelSize = 12;
  const valueSize = dense ? 18 : 21;
  const subSize = 12;
  const rateSize = 12;
  const gapValueSize = dense ? 15 : 19;
  const signalSize = 12;
  let cursor = panelY + pad;
  const placeRow = (size: number, leading: number, gapAfter = 0): number => {
    const h = size * leading;
    const y = cursor + h / 2;
    cursor += h + gapAfter;
    return y;
  };

  const yTitle = placeRow(titleSize, 1.15, dense ? 3 : 10);
  const yEarthLabel = placeRow(labelSize, 1.25, dense ? 0 : 2);
  const yEarthValue = placeRow(valueSize, 1.1, dense ? 2 : 7);
  const yTravLabel = placeRow(labelSize, 1.25, dense ? 0 : 2);
  const yTravValue = placeRow(valueSize, 1.1, dense ? 2 : 8);

  let yDivider: number;
  let yGapLabel: number;
  let yGapValue: number;
  if (dense) {
    cursor += 3;
    yDivider = cursor;
    cursor += 1 + 3;
    const gapRowHeight = 16;
    yGapLabel = cursor + gapRowHeight / 2;
    yGapValue = yGapLabel;
    cursor += gapRowHeight + 3;
  } else {
    cursor += 8;
    yDivider = cursor;
    cursor += 1 + 8;
    yGapLabel = placeRow(labelSize, 1.2, 2);
    yGapValue = placeRow(gapValueSize, 1.1, 8);
  }

  const yDopplerLabel = placeRow(labelSize, 1.2, dense ? 0 : 1);
  const yDopplerValue = placeRow(rateSize, 1.2, dense ? 0 : 2);
  const yRate = placeRow(rateSize, 1.2, 0);

  let ySignalDivider: number;
  if (dense) {
    cursor += 3;
    ySignalDivider = cursor;
    cursor += 1 + 3;
  } else {
    cursor += 8;
    ySignalDivider = cursor;
    cursor += 1 + 8;
  }
  const ySignalLabel = placeRow(signalSize, 1.15, dense ? 0 : 3);
  const ySignalOne = placeRow(signalSize, 1.15, dense ? 0 : 2);
  const ySignalTwo = placeRow(signalSize, 1.15, 0);

  return {
    titleSize,
    labelSize,
    valueSize,
    subSize,
    rateSize,
    gapValueSize,
    signalSize,
    desktop: true,
    dense,
    yTitle,
    yEarthLabel,
    yEarthValue,
    yEarthFinal: yEarthLabel,
    yTravLabel,
    yTravValue,
    yTravFinal: yTravLabel,
    yDivider,
    yGapLabel,
    yGapValue,
    yDopplerLabel,
    yDopplerValue,
    yRate,
    yGamma: 0,
    ySignalDivider,
    ySignalLabel,
    ySignalOne,
    ySignalTwo,
  };
}

function computeScene(
  width: number,
  height: number,
  desktop: boolean,
): Scene {
  const compact = width < 560 || height < 290;
  if (desktop) {
    const densePanel = height < 320;
    const panelW = Math.round(Math.max(264, Math.min(width * 0.31, 316)));
    const panelX = width - panelW - 12;
    const panelY = densePanel ? 8 : 12;
    const panelH = height - panelY * 2;
    const x0 = 60;
    const x1 = Math.max(x0 + 40, panelX - 18);
    const yTop = 26;
    const yBottom = height - 32;
    return {
      compact,
      desktop,
      densePanel,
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
      layout: computeDesktopPanelLayout(panelY, densePanel),
    };
  }
  const panelW =
    width < 540
      ? Math.max(120, Math.min(width * 0.38, 156))
      : Math.max(176, Math.min(width * 0.34, 300));
  const panelX = width - panelW - (compact ? 8 : 12);
  const panelY = compact ? 8 : 12;
  const panelH = height - panelY * 2;
  const x0 = compact ? 16 : 24;
  const x1 = Math.max(x0 + 30, panelX - (compact ? 8 : 16));
  const yTop = compact ? 26 : 36;
  const yBottom = height - 42;
  return {
    compact,
    desktop,
    densePanel: false,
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
    layout: computeMobilePanelLayout(panelY, compact),
  };
}

function readPalette(canvas: HTMLCanvasElement): Palette | null {
  const styles = getComputedStyle(canvas);
  const accent = styles.getPropertyValue('--color-accent').trim();
  const bg = styles.getPropertyValue('--color-bg').trim();
  if (!accent || !bg) return null;
  return {
    viewport: styles.getPropertyValue('--color-viewport').trim() || bg,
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

/**
 * Canvas renderer for the twin paradox. Physics lives in
 * src/physics/twin-paradox.ts; this file draws the equal-scale Minkowski
 * diagram (c = 1 so every light ray is 45 degrees), the one-pulse-per-proper-
 * year signal rays, and the monospace reunion clock panel.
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

  const palette = readPalette(canvas);
  if (!palette) return noopHandle();

  let runState: TwinParadoxRunState = controller.getRunState();
  let controls: TwinParadoxControlState = controller.getControls();
  let progress = 0;
  let width = 1;
  let height = 1;
  let dpr = 1;
  let scene: Scene = computeScene(1, 1, false);
  let running = false;
  let rafId = 0;
  let lastFrame = 0;
  let nextFrameAt = 0;
  let visible = true;

  function mono(weight: number, size: number): string {
    return `${weight} ${size}px ${palette!.fontMono}`;
  }

  function px(xLy: number): number {
    return scene.originX + xLy * scene.scale;
  }

  function py(tYears: number): number {
    return scene.originY - tYears * scene.scale;
  }

  function updateAria(): void {
    const result = twinParadoxResult(runState.v, runState.L);
    const signalText = runState.signals
      ? 'One-year light-signal pulses are shown for both twins.'
      : 'Light-signal pulses are hidden.';
    if (!result.travelling) {
      canvas.setAttribute(
        'aria-label',
        `Minkowski spacetime diagram at v = 0 with no round trip: both twins stay at x = 0 and age equally. ${signalText}`,
      );
      return;
    }
    canvas.setAttribute(
      'aria-label',
      `Minkowski spacetime diagram of the twin paradox at v = ${runState.v.toFixed(2)} c and one-way distance L = ${runState.L.toFixed(0)} light-years. Earth twin ages ${result.earthYears.toFixed(2)} years at reunion; traveller ages ${result.travellerYears.toFixed(2)} years and returns ${result.differenceYears.toFixed(2)} years younger. Receding Doppler period factor ${result.dopplerOutbound.toFixed(2)}, approaching factor ${result.dopplerInbound.toFixed(2)}. ${signalText}`,
    );
  }

  function drawDesktopPanelOn(target: CanvasRenderingContext2D): void {
    const { panelX, panelY, panelW, panelH, densePanel, layout } = scene;
    const result = twinParadoxResult(runState.v, runState.L);
    const pad = densePanel ? 7 : 11;
    const tx = panelX + pad;
    const rightX = panelX + panelW - pad;
    const travelling = result.travelling;

    target.save();
    roundedRectPath(target, panelX, panelY, panelW, panelH, 8);
    target.fillStyle = palette!.surface;
    target.fill();
    target.strokeStyle = palette!.borderStrong;
    target.lineWidth = 1;
    target.stroke();
    target.textBaseline = 'middle';

    target.textAlign = 'left';
    target.font = mono(700, layout.titleSize);
    target.fillStyle = palette!.accent;
    target.fillText('REUNION CLOCKS', tx, layout.yTitle);

    target.textAlign = 'right';
    target.font = mono(500, layout.subSize);
    target.fillStyle = palette!.muted;
    target.fillText(`γ = ${result.gamma.toFixed(3)}`, rightX, layout.yTitle);

    target.textAlign = 'left';
    target.font = mono(600, layout.labelSize);
    target.fillStyle = palette!.textSecondary;
    target.fillText('EARTH · T⊕', tx, layout.yEarthLabel);
    target.textAlign = 'right';
    target.font = mono(500, layout.subSize);
    target.fillStyle = palette!.muted;
    target.fillText(
      travelling
        ? `final T⊕ = ${result.earthYears.toFixed(2)} yr`
        : 'no round trip',
      rightX,
      layout.yEarthFinal,
    );

    target.textAlign = 'left';
    target.font = mono(600, layout.labelSize);
    target.fillStyle = palette!.textSecondary;
    target.fillText('TRAVELLER · τ', tx, layout.yTravLabel);
    target.textAlign = 'right';
    target.font = mono(500, layout.subSize);
    target.fillStyle = palette!.muted;
    target.fillText(
      travelling
        ? `final τ = ${result.travellerYears.toFixed(2)} yr`
        : 'no round trip',
      rightX,
      layout.yTravFinal,
    );
    target.textAlign = 'left';

    target.strokeStyle = palette!.border;
    target.lineWidth = 1;
    target.beginPath();
    target.moveTo(tx, layout.yDivider);
    target.lineTo(rightX, layout.yDivider);
    target.stroke();

    if (densePanel) {
      target.font = mono(600, layout.labelSize);
      target.fillStyle = palette!.textSecondary;
      target.fillText(
        travelling ? 'AGE GAP Δ' : 'EQUAL AGING',
        tx,
        layout.yGapLabel,
      );
      target.textAlign = 'right';
      target.font = mono(700, layout.gapValueSize);
      target.fillStyle = palette!.accent;
      target.fillText(
        `Δ = ${result.differenceYears.toFixed(2)} yr`,
        rightX,
        layout.yGapValue,
      );
      target.textAlign = 'left';
    } else {
      target.font = mono(600, layout.labelSize);
      target.fillStyle = palette!.textSecondary;
      target.fillText(
        travelling ? 'TRAVELLER YOUNGER BY' : 'EQUAL AGING',
        tx,
        layout.yGapLabel,
      );
      target.font = mono(700, layout.gapValueSize);
      target.fillStyle = palette!.accent;
      target.fillText(
        `Δ = ${result.differenceYears.toFixed(2)} yr`,
        tx,
        layout.yGapValue,
      );
    }

    target.font = mono(600, layout.labelSize);
    target.fillStyle = palette!.textSecondary;
    target.fillText(
      'DOPPLER · RECEIVED ÷ EMITTED',
      tx,
      layout.yDopplerLabel,
    );

    target.font = mono(500, layout.rateSize);
    target.fillStyle = palette!.text;
    target.fillText(
      `out ×${result.dopplerOutbound.toFixed(2)} · in ×${result.dopplerInbound.toFixed(2)}`,
      tx,
      layout.yDopplerValue,
    );

    target.fillStyle = palette!.textSecondary;
    target.fillText(
      `rate out ${result.clockRateOutbound.toFixed(2)}× · in ${result.clockRateInbound.toFixed(2)}×`,
      tx,
      layout.yRate,
    );

    target.strokeStyle = palette!.border;
    target.beginPath();
    target.moveTo(tx, layout.ySignalDivider);
    target.lineTo(rightX, layout.ySignalDivider);
    target.stroke();

    target.font = mono(600, layout.labelSize);
    target.fillStyle = palette!.textSecondary;
    target.fillText('LIGHT SIGNALS', tx, layout.ySignalLabel);

    if (!travelling) {
      target.fillStyle = palette!.muted;
      target.font = mono(500, layout.signalSize);
      target.fillText('none · v = 0, no round trip', tx, layout.ySignalOne);
    } else if (runState.signals) {
      const swatch = 14;
      target.strokeStyle = palette!.textSecondary;
      target.lineWidth = 1.2;
      target.beginPath();
      target.moveTo(tx, layout.ySignalOne);
      target.lineTo(tx + swatch, layout.ySignalOne);
      target.stroke();
      target.fillStyle = palette!.muted;
      target.font = mono(500, layout.signalSize);
      target.fillText(
        'Earth → traveller · 1/yr',
        tx + swatch + 5,
        layout.ySignalOne,
      );

      target.strokeStyle = palette!.accent;
      target.beginPath();
      target.moveTo(tx, layout.ySignalTwo);
      target.lineTo(tx + swatch, layout.ySignalTwo);
      target.stroke();
      target.fillStyle = palette!.muted;
      target.fillText(
        'Traveller → Earth · 1/τ yr',
        tx + swatch + 5,
        layout.ySignalTwo,
      );
    } else {
      target.fillStyle = palette!.muted;
      target.font = mono(500, layout.signalSize);
      target.fillText(
        'hidden · toggle Signal pulses on',
        tx,
        layout.ySignalOne,
      );
    }
    target.restore();
  }

  function drawPanelOn(target: CanvasRenderingContext2D): void {
    if (scene.desktop) {
      drawDesktopPanelOn(target);
      return;
    }
    const { panelX, panelY, panelW, panelH, compact, layout } = scene;
    const result = twinParadoxResult(runState.v, runState.L);
    const pad = compact ? 7 : 11;
    const tx = panelX + pad;
    const travelling = result.travelling;

    target.save();
    roundedRectPath(target, panelX, panelY, panelW, panelH, 8);
    target.fillStyle = palette!.surface;
    target.fill();
    target.strokeStyle = palette!.borderStrong;
    target.lineWidth = 1;
    target.stroke();

    target.textAlign = 'left';
    target.textBaseline = 'middle';

    target.font = mono(700, layout.titleSize);
    target.fillStyle = palette!.accent;
    target.fillText('REUNION CLOCKS', tx, layout.yTitle);

    target.font = mono(600, layout.labelSize);
    target.fillStyle = palette!.textSecondary;
    target.fillText(
      compact ? 'EARTH · T⊕' : 'EARTH TWIN · T⊕',
      tx,
      layout.yEarthLabel,
    );

    target.font = mono(500, layout.subSize);
    target.fillStyle = palette!.muted;
    target.fillText(
      travelling
        ? `final T⊕ = ${result.earthYears.toFixed(2)} yr`
        : 'no round trip',
      tx,
      layout.yEarthFinal,
    );

    target.font = mono(600, layout.labelSize);
    target.fillStyle = palette!.textSecondary;
    target.fillText('TRAVELLER · τ', tx, layout.yTravLabel);

    target.font = mono(500, layout.subSize);
    target.fillStyle = palette!.muted;
    target.fillText(
      travelling
        ? `final τ = ${result.travellerYears.toFixed(2)} yr`
        : 'no round trip',
      tx,
      layout.yTravFinal,
    );

    target.strokeStyle = palette!.border;
    target.lineWidth = 1;
    target.beginPath();
    target.moveTo(tx, layout.yDivider);
    target.lineTo(panelX + panelW - pad, layout.yDivider);
    target.stroke();

    target.font = mono(600, layout.labelSize);
    target.fillStyle = palette!.textSecondary;
    target.fillText(
      travelling
        ? compact
          ? 'AGE GAP Δ'
          : 'TRAVELLER YOUNGER BY'
        : 'EQUAL AGING',
      tx,
      layout.yGapLabel,
    );

    target.font = mono(700, layout.valueSize * 0.8);
    target.fillStyle = palette!.accent;
    target.fillText(
      `Δ = ${result.differenceYears.toFixed(2)} yr`,
      tx,
      layout.yGapValue,
    );

    target.font = mono(600, layout.labelSize);
    target.fillStyle = palette!.textSecondary;
    target.fillText(
      compact ? 'DOPPLER PERIOD' : 'DOPPLER PERIOD · RECEIVED ÷ EMITTED',
      tx,
      layout.yDopplerLabel,
    );

    target.font = mono(500, layout.rateSize);
    target.fillStyle = palette!.text;
    target.fillText(
      `out ×${result.dopplerOutbound.toFixed(2)} · in ×${result.dopplerInbound.toFixed(2)}`,
      tx,
      layout.yDopplerValue,
    );

    target.fillStyle = palette!.textSecondary;
    target.fillText(
      compact
        ? `rate ${result.clockRateOutbound.toFixed(2)}× / ${result.clockRateInbound.toFixed(2)}×`
        : `received clock rate out ${result.clockRateOutbound.toFixed(2)}× · in ${result.clockRateInbound.toFixed(2)}×`,
      tx,
      layout.yRate,
    );

    if (!compact) {
      target.fillStyle = palette!.muted;
      target.fillText(
        `γ = ${result.gamma.toFixed(3)} · c = 1`,
        tx,
        layout.yGamma,
      );
    }

    // Light-signal ray key, tied to the pulse hardware state.
    target.strokeStyle = palette!.border;
    target.lineWidth = 1;
    target.beginPath();
    target.moveTo(tx, layout.ySignalDivider);
    target.lineTo(panelX + panelW - pad, layout.ySignalDivider);
    target.stroke();

    target.font = mono(600, layout.labelSize);
    target.fillStyle = palette!.textSecondary;
    target.fillText('LIGHT SIGNALS', tx, layout.ySignalLabel);

    if (!travelling) {
      target.fillStyle = palette!.muted;
      target.font = mono(500, layout.rateSize);
      target.fillText(
        compact
          ? 'none · v = 0, no trip'
          : 'none · v = 0 leaves no round trip',
        tx,
        layout.ySignalOne,
      );
    } else if (runState.signals) {
      const swatch = compact ? 9 : 14;
      target.strokeStyle = palette!.textSecondary;
      target.lineWidth = 1.2;
      target.beginPath();
      target.moveTo(tx, layout.ySignalOne);
      target.lineTo(tx + swatch, layout.ySignalOne);
      target.stroke();
      target.fillStyle = palette!.muted;
      target.font = mono(500, layout.rateSize);
      target.fillText(
        compact
          ? 'Earth → traveller · 1/yr'
          : 'Earth → traveller · 1 pulse per Earth year',
        tx + swatch + 5,
        layout.ySignalOne,
      );

      target.strokeStyle = palette!.accent;
      target.beginPath();
      target.moveTo(tx, layout.ySignalTwo);
      target.lineTo(tx + swatch, layout.ySignalTwo);
      target.stroke();
      target.fillStyle = palette!.muted;
      target.fillText(
        compact
          ? 'traveller → Earth · 1/τ yr'
          : 'traveller → Earth · 1 pulse per proper year',
        tx + swatch + 5,
        layout.ySignalTwo,
      );
    } else {
      target.fillStyle = palette!.muted;
      target.font = mono(500, layout.rateSize);
      target.fillText(
        compact
          ? 'hidden · toggle to show'
          : 'rays hidden · toggle Signal pulses on',
        tx,
        layout.ySignalOne,
      );
    }
    target.restore();
  }

  function drawAxesOn(
    target: CanvasRenderingContext2D,
    travelling: boolean,
  ): void {
    const {
      originX,
      originY,
      plotW,
      plotH,
      x0,
      yTop,
      compact,
      desktop,
    } = scene;
    target.save();
    target.lineWidth = 1;
    target.strokeStyle = palette!.borderStrong;
    target.fillStyle = palette!.muted;
    target.textBaseline = 'middle';

    if (!travelling) {
      const cx = (x0 + scene.x1) / 2;
      const topY = scene.yTop + (desktop ? 16 : 10);
      const labelSize = desktop ? 12 : compact ? 7.5 : 9;
      target.beginPath();
      target.moveTo(cx, scene.yBottom);
      target.lineTo(cx, topY);
      target.moveTo(cx - 36, scene.yBottom);
      target.lineTo(cx + 36, scene.yBottom);
      target.stroke();
      target.font = mono(600, labelSize);
      target.fillStyle = palette!.textSecondary;
      target.textAlign = 'center';
      target.fillText(
        'TIME t (yr)',
        cx,
        desktop ? scene.yTop - 4 : topY - 12,
      );
      target.fillText(
        'SPACE x (ly)',
        cx,
        scene.yBottom + (desktop ? 12 : compact ? 13 : 16),
      );
      target.restore();
      return;
    }

    const result = twinParadoxResult(runState.v, runState.L);
    const total = result.earthYears;
    const tHalf = total / 2;
    const L = runState.L;

    target.beginPath();
    target.moveTo(originX, originY - plotH - (desktop ? 4 : 8));
    target.lineTo(originX, originY + 4);
    target.moveTo(originX - 4, originY);
    target.lineTo(originX + plotW + 8, originY);
    target.stroke();

    // Ticks and numeric labels on both axes. When the equal-scale plot is
    // narrow (low speed or compact canvas), stack the x-axis title below the
    // tick labels so nothing collides.
    const twoRowXAxis = !desktop && (compact || scene.plotW < 170);
    const tickSize = desktop ? 12 : compact ? 6.5 : 7.5;
    const titleSize = desktop ? 12 : compact ? 7 : 8.5;
    const xTickY = originY + (desktop || twoRowXAxis ? (desktop ? 12 : 11) : 15);
    const xTitleY = originY + (desktop ? 12 : twoRowXAxis ? 25 : 17);
    target.font = mono(500, tickSize);
    target.fillStyle = palette!.textSecondary;
    target.textAlign = 'right';
    for (const t of [tHalf, total]) {
      const y = py(t);
      target.beginPath();
      target.moveTo(originX - 4, y);
      target.lineTo(originX, y);
      target.stroke();
      target.fillText(t.toFixed(1), originX - (desktop ? 8 : 6), y);
    }
    const distanceLabel = `${L} ly`;
    if (scene.plotW < 46) {
      target.textAlign = 'right';
      target.fillText('0', originX - 6, xTickY);
      target.textAlign = 'left';
      target.fillText(distanceLabel, originX + scene.plotW + 6, xTickY);
    } else {
      target.textAlign = 'left';
      target.fillText('0', originX - 3, xTickY);
      target.textAlign = 'right';
      target.fillText(distanceLabel, originX + scene.plotW + 7, xTickY);
    }

    target.font = mono(600, titleSize);
    target.fillStyle = palette!.textSecondary;
    target.textAlign = 'left';
    const timeTitle = 'TIME t (yr)';
    if (desktop) {
      // Sit clear of the top border tick rail, at the left edge of the
      // diagram area, so it never collides with the REUNION event label.
      target.fillText(timeTitle, scene.x0, 19);
    } else {
      target.fillText(
        timeTitle,
        Math.max(scene.x0, originX + 8),
        Math.max(20, yTop - 16),
      );
    }
    const xTitle = 'SPACE x (ly)';
    if (desktop) {
      // Keep the horizontal axis title on the tick row so the equal-scale plot
      // can use the full viewport height above the bottom border ticks.
      target.font = mono(500, tickSize);
      const distanceWidth = target.measureText(distanceLabel).width;
      target.font = mono(600, titleSize);
      const titleWidth = target.measureText(xTitle).width;
      const titleX =
        scene.plotW < 46
          ? originX + scene.plotW + 6 + distanceWidth + 12
          : originX + scene.plotW + 7 + 12;
      target.textAlign = 'left';
      target.fillText(xTitle, Math.min(titleX, scene.x1 - titleWidth), xTickY);
    } else {
      target.textAlign = 'center';
      target.fillText(xTitle, originX + scene.plotW / 2, xTitleY);
    }
    target.restore();
  }

  function drawLightConeReferenceOn(target: CanvasRenderingContext2D): void {
    const L = runState.L;
    const total = twinParadoxResult(runState.v, L).earthYears;
    const tEnd = Math.min(L, total);
    // Skip the reference ray when the equal-scale plot is too narrow to
    // separate it from the worldlines (very low speed at fixed L).
    if (tEnd <= 0 || scene.plotW < 24) return;
    target.save();
    target.strokeStyle = palette!.borderStrong;
    target.globalAlpha = 0.55;
    target.lineWidth = 1;
    target.setLineDash([3, 5]);
    target.beginPath();
    target.moveTo(px(0), py(0));
    target.lineTo(px(tEnd), py(tEnd));
    target.stroke();
    target.setLineDash([]);
    target.fillStyle = palette!.muted;
    target.font = mono(500, scene.desktop ? 12 : scene.compact ? 6.5 : 7.5);
    target.textAlign = 'left';
    target.textBaseline = 'middle';
    target.fillText(
      'c',
      Math.min(scene.x1 - 10, px(tEnd) + 4),
      py(tEnd) - (scene.desktop ? 10 : 6),
    );
    target.restore();
  }

  function drawSignalsOn(target: CanvasRenderingContext2D): void {
    if (!runState.signals) return;
    const beta = runState.v;
    const L = runState.L;
    if (beta <= 0) return;
    const result = twinParadoxResult(beta, L);
    const total = result.earthYears;
    const tau = result.travellerYears;
    const earthCount = Math.floor(total + 1e-9);
    const travellerCount = Math.floor(tau + 1e-9);
    const allCount = earthCount + travellerCount;
    const alpha =
      allCount > 1200
        ? 0.04
        : allCount > 500
          ? 0.075
          : allCount > 160
            ? 0.14
            : 0.26;
    const lineWidth = allCount > 600 ? 0.55 : 0.9;

    target.save();
    target.lineCap = 'butt';

    // Earth -> traveller pulses, one per Earth year.
    target.strokeStyle = palette!.textSecondary;
    target.globalAlpha = alpha;
    target.lineWidth = lineWidth;
    target.beginPath();
    for (let n = 1; n <= earthCount; n += 1) {
      const arrival = earthSignalArrivalYears(n, L, beta);
      if (!Number.isFinite(arrival) || arrival > total + 1e-9) continue;
      const receptionX = travellerPositionAtEarthTimeYears(
        Math.min(arrival, total),
        L,
        beta,
      );
      target.moveTo(px(0), py(n));
      target.lineTo(px(receptionX), py(arrival));
    }
    target.stroke();

    // Traveller -> Earth pulses, one per traveller proper year.
    target.strokeStyle = palette!.accent;
    target.globalAlpha = Math.min(1, alpha * 1.15);
    target.beginPath();
    for (let m = 1; m <= travellerCount; m += 1) {
      const event = travellerEmissionEvent(m, L, beta);
      const arrival = travellerSignalArrivalYears(m, L, beta);
      if (!Number.isFinite(arrival) || arrival > total + 1e-9) continue;
      target.moveTo(px(event.x), py(event.t));
      target.lineTo(px(0), py(arrival));
    }
    target.stroke();
    target.restore();
  }

  function drawWorldlinesOn(target: CanvasRenderingContext2D): void {
    const beta = runState.v;
    const L = runState.L;
    if (beta <= 0) return;
    const result = twinParadoxResult(beta, L);
    const total = result.earthYears;
    const tHalf = total / 2;

    target.save();
    target.lineCap = 'round';
    target.lineJoin = 'round';

    // Earth twin: inertial vertical worldline at x = 0.
    target.strokeStyle = palette!.text;
    target.lineWidth = 2;
    target.beginPath();
    target.moveTo(px(0), py(0));
    target.lineTo(px(0), py(total));
    target.stroke();

    // Traveller: outbound to (L, T/2) and inbound back to (0, T).
    target.strokeStyle = palette!.accent;
    target.lineWidth = 2.2;
    target.beginPath();
    target.moveTo(px(0), py(0));
    target.lineTo(px(L), py(tHalf));
    target.lineTo(px(0), py(total));
    target.stroke();

    // Departure event marker.
    target.fillStyle = palette!.viewport;
    target.strokeStyle = palette!.text;
    target.lineWidth = 1.4;
    target.beginPath();
    target.arc(px(0), py(0), 3.2, 0, TAU);
    target.fill();
    target.stroke();

    // Reunion event marker.
    target.strokeStyle = palette!.accent;
    target.fillStyle = palette!.viewport;
    target.beginPath();
    target.arc(px(0), py(total), 3.6, 0, TAU);
    target.fill();
    target.stroke();

    // Turnaround event marker at (L, T/2).
    target.fillStyle = palette!.surfaceRaised;
    target.strokeStyle = palette!.accent;
    target.lineWidth = 1.6;
    target.beginPath();
    target.arc(px(L), py(tHalf), 4.4, 0, TAU);
    target.fill();
    target.stroke();
    target.fillStyle = palette!.accent;
    target.beginPath();
    target.arc(px(L), py(tHalf), 1.5, 0, TAU);
    target.fill();

    // Physical annotations tied to the events.
    if (scene.desktop) {
      const labelSize = 12;
      const knockoutLabel = (
        text: string,
        x: number,
        y: number,
        align: CanvasTextAlign,
        color: string,
      ): void => {
        target.font = mono(600, labelSize);
        const w = target.measureText(text).width;
        const padX = 3;
        const boxX =
          align === 'right' ? x - w - padX : align === 'center' ? x - w / 2 - padX : x - padX;
        target.fillStyle = palette!.viewport;
        target.globalAlpha = 0.88;
        target.fillRect(boxX, y - labelSize * 0.65, w + padX * 2, labelSize * 1.3);
        target.globalAlpha = 1;
        target.textAlign = align;
        target.fillStyle = color;
        target.fillText(text, x, y);
      };

      knockoutLabel(
        'TURNAROUND',
        px(L) + 10,
        py(tHalf),
        'left',
        palette!.accent,
      );
      knockoutLabel(
        'REUNION',
        px(0) + 8,
        py(total),
        'left',
        palette!.text,
      );
      target.font = mono(500, 12);
      target.fillStyle = palette!.muted;
      target.textAlign = 'right';
      target.fillText(
        'LAUNCH',
        px(0) - 8,
        Math.max(scene.yTop + 10, py(0) - 14),
      );
      target.restore();
      return;
    }

    const fontSize = scene.compact ? 6.8 : 8.2;
    target.font = mono(600, fontSize);
    target.fillStyle = palette!.accent;
    target.textAlign = 'right';
    target.textBaseline = 'middle';
    target.fillText(
      'TURNAROUND',
      px(L) - 7,
      Math.max(scene.yTop + 4, py(tHalf) - (scene.compact ? 14 : 15)),
    );

    target.fillStyle = palette!.text;
    target.textAlign = 'left';
    target.fillText(
      'REUNION',
      px(0) + 7,
      Math.min(scene.yBottom - 6, py(total) - 7),
    );
    target.font = mono(500, fontSize * 0.9);
    target.fillStyle = palette!.muted;
    target.textAlign = 'right';
    target.fillText(
      'LAUNCH',
      px(0) - (scene.compact ? 6 : 8),
      py(0) - 9,
    );
    target.restore();
  }

  function drawNoTripOn(target: CanvasRenderingContext2D): void {
    const cx = (scene.x0 + scene.x1) / 2;
    const topY = scene.yTop + 10;
    const bottomY = scene.yBottom;
    const midY = (topY + bottomY) / 2;

    target.save();
    target.strokeStyle = palette!.text;
    target.lineWidth = 2.2;
    target.beginPath();
    target.moveTo(cx, bottomY);
    target.lineTo(cx, topY);
    target.stroke();

    target.strokeStyle = palette!.accent;
    target.lineWidth = 2.2;
    target.setLineDash([4, 4]);
    target.beginPath();
    target.moveTo(cx, bottomY);
    target.lineTo(cx, topY);
    target.stroke();
    target.setLineDash([]);

    target.font = mono(600, scene.desktop ? 14 : scene.compact ? 7.5 : 9.5);
    target.fillStyle = palette!.text;
    target.textAlign = 'center';
    target.textBaseline = 'middle';
    const headlineY = midY - (scene.desktop ? 22 : 12);
    const lineTwoY = midY + (scene.desktop ? 2 : 4);
    const lineThreeY = midY + (scene.desktop ? 22 : scene.compact ? 15 : 20);
    const labels = [
      {
        text: 'v = 0 · NO ROUND TRIP',
        weight: 600,
        size: scene.desktop ? 14 : scene.compact ? 7.5 : 9.5,
        y: headlineY,
        color: palette!.text,
      },
      {
        text: 'both twins stay at x = 0',
        weight: 500,
        size: scene.desktop ? 12 : scene.compact ? 6.5 : 8,
        y: lineTwoY,
        color: palette!.textSecondary,
      },
      {
        text: 'equal ages · Δ = 0.00 yr',
        weight: 500,
        size: scene.desktop ? 12 : scene.compact ? 6.5 : 8,
        y: lineThreeY,
        color: palette!.textSecondary,
      },
    ];
    let widest = 0;
    let top = Number.POSITIVE_INFINITY;
    let bottom = Number.NEGATIVE_INFINITY;
    for (const label of labels) {
      target.font = mono(label.weight, label.size);
      widest = Math.max(widest, target.measureText(label.text).width);
      top = Math.min(top, label.y - label.size * 0.7);
      bottom = Math.max(bottom, label.y + label.size * 0.7);
    }
    // Clear the two coincident worldlines behind the labels so the text is
    // never struck through by the line it describes.
    target.fillStyle = palette!.viewport;
    target.fillRect(
      cx - widest / 2 - 5,
      top - 3,
      widest + 10,
      bottom - top + 6,
    );
    for (const label of labels) {
      target.font = mono(label.weight, label.size);
      target.fillStyle = label.color;
      target.fillText(label.text, cx, label.y);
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

    scene = computeScene(
      width,
      height,
      window.matchMedia('(min-width: 1024px)').matches,
    );
    const travelling = runState.v > 0 && Number.isFinite(runState.v);

    if (travelling) {
      const L = runState.L;
      const total = twinParadoxResult(runState.v, L).earthYears;
      const availW = scene.x1 - scene.x0;
      const availH = scene.yBottom - scene.yTop;
      if (scene.desktop) {
        // Equal scale on both axes (c = 1): light rays stay at exactly 45°.
        // Desktop uses the full height above the bottom border ticks.
        const scale = Math.min(availW / L, availH / total);
        scene.scale = scale;
        scene.plotW = L * scale;
        scene.plotH = total * scale;
        // Centre the plot in the area left of the clocks panel.
        scene.originX = scene.x0 + Math.max(0, (availW - scene.plotW) / 2);
        scene.originY =
          scene.yBottom - Math.max(0, (availH - scene.plotH) / 2);
      } else {
        // Keep breathing room around the compact axes so labels do not
        // collide with the event annotations on small canvases.
        const scale = Math.min(
          availW / (L * 1.12),
          availH / (total * 1.08),
        );
        scene.scale = scale;
        scene.plotW = L * scale;
        scene.plotH = total * scale;
        scene.originX = scene.x0 + Math.max(0, (availW - scene.plotW) / 2);
        scene.originY = scene.yBottom;
      }
    }

    drawAxesOn(target, travelling);
    if (travelling) {
      drawLightConeReferenceOn(target);
      drawSignalsOn(target);
      drawWorldlinesOn(target);
    } else {
      drawNoTripOn(target);
    }
    drawPanelOn(target);
  }

  function drawOverlay(): void {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(baseLayer, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const result = twinParadoxResult(runState.v, runState.L);
    const { compact, layout, panelX } = scene;
    const pad = compact ? 7 : 11;
    const tx = panelX + pad;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    // Dynamic clock readouts at the current playhead.
    ctx.font = mono(700, layout.valueSize);
    ctx.fillStyle = result.travelling ? palette!.text : palette!.textSecondary;
    ctx.fillText(
      result.travelling
        ? `${(progress * result.earthYears).toFixed(2)} yr`
        : '∞ · no trip',
      tx,
      layout.yEarthValue,
    );

    ctx.fillStyle = palette!.accent;
    ctx.fillText(
      result.travelling
        ? `${(progress * result.travellerYears).toFixed(2)} yr`
        : '∞ · no trip',
      tx,
      layout.yTravValue,
    );

    if (result.travelling) {
      const beta = runState.v;
      const L = runState.L;
      const total = result.earthYears;
      const nowT = progress * total;
      const nowX = travellerPositionAtEarthTimeYears(
        Math.min(Math.max(nowT, 0), total),
        L,
        beta,
      );
      const nowY = py(nowT);
      const g = gamma(beta);

      // Earth-frame "now" slice at constant coordinate time t.
      ctx.strokeStyle = palette!.borderStrong;
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.moveTo(scene.originX, nowY);
      ctx.lineTo(scene.x1, nowY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Earth twin dot and traveller dot at the same Earth-frame time.
      ctx.fillStyle = palette!.text;
      ctx.strokeStyle = palette!.viewport;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(scene.originX, nowY, compact ? 3.4 : 4.2, 0, TAU);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = palette!.accent;
      ctx.beginPath();
      ctx.arc(px(nowX), nowY, compact ? 3.6 : 4.4, 0, TAU);
      ctx.fill();
      ctx.stroke();

      // Earth-frame time and traveller proper time at the slice, drawn next
      // to the moving traveller marker rather than at the panel edge.
      const label = `t ${nowT.toFixed(2)} yr · τ ${(nowT / g).toFixed(2)} yr`;
      const fontSize = scene.desktop ? 12 : compact ? 6.4 : 7.4;
      const offset = scene.desktop ? 16 : 9;
      const belowOffset = scene.desktop ? 20 : 11;
      const gap = 10;
      const platePadX = 4;
      ctx.globalAlpha = 1;
      ctx.font = mono(500, fontSize);
      const textW = ctx.measureText(label).width;
      const markerX = px(nowX);
      const margin = scene.desktop ? 8 : 4;
      const plateH = fontSize + 5;
      const halfPlate = plateH / 2;

      // Build rectangles for fixed labels and the marker so the moving tag
      // never clips an annotation or covers the playhead it describes.
      type Box = { x0: number; y0: number; x1: number; y1: number };
      const forbidden: Box[] = [];
      const addLabel = (
        text: string,
        x: number,
        baseline: number,
        align: 'left' | 'right' | 'center',
        weight: number,
        size: number,
      ): void => {
        ctx.font = mono(weight, size);
        const w = ctx.measureText(text).width;
        const left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
        const halfH = size * 0.7 + 1.5;
        forbidden.push({
          x0: left - 3,
          y0: baseline - halfH,
          x1: left + w + 3,
          y1: baseline + halfH,
        });
      };
      const { originX, originY, plotW, x0, yTop, yBottom } = scene;
      const tEnd = Math.min(runState.L, total);
      if (scene.desktop) {
        addLabel('TURNAROUND', px(runState.L) + 10, py(total / 2), 'left', 600, 12);
        addLabel('REUNION', originX + 8, py(total), 'left', 600, 12);
        addLabel(
          'LAUNCH',
          originX - 8,
          Math.max(yTop + 10, py(0) - 14),
          'right',
          500,
          12,
        );
        addLabel('TIME t (yr)', x0, 19, 'left', 600, 12);
        for (const t of [total / 2, total]) {
          addLabel(t.toFixed(1), originX - 8, py(t), 'right', 500, 12);
        }
        ctx.font = mono(500, 12);
        const distanceWidth = ctx.measureText(`${runState.L} ly`).width;
        ctx.font = mono(600, 12);
        const xTitleWidth = ctx.measureText('SPACE x (ly)').width;
        const xTitleX =
          plotW < 46 ? originX + plotW + 6 + distanceWidth + 12 : originX + plotW + 19;
        addLabel(
          'SPACE x (ly)',
          Math.min(xTitleX, scene.x1 - xTitleWidth),
          originY + 12,
          'left',
          600,
          12,
        );
      } else {
        const annoSize = compact ? 6.8 : 8.2;
        addLabel(
          'TURNAROUND',
          px(runState.L) - 7,
          Math.max(yTop + 4, py(total / 2) - (compact ? 14 : 15)),
          'right',
          600,
          annoSize,
        );
        addLabel(
          'REUNION',
          originX + 7,
          Math.min(yBottom - 6, py(total) - 7),
          'left',
          600,
          annoSize,
        );
        addLabel(
          'LAUNCH',
          originX - (compact ? 6 : 8),
          py(0) - 9,
          'right',
          500,
          annoSize * 0.9,
        );
        addLabel(
          'TIME t (yr)',
          Math.max(x0, originX + 8),
          Math.max(20, yTop - 16),
          'left',
          600,
          compact ? 7 : 8.5,
        );
      }
      const xAxisLabelBand = scene.desktop ? 4 : 3;
      forbidden.push({
        x0: scene.x0,
        y0: originY + xAxisLabelBand,
        x1: scene.panelX - margin,
        y1: height,
      });
      if (tEnd > 0 && plotW >= 24) {
        forbidden.push({
          x0: Math.min(scene.x1 - 10, px(tEnd) + 4) - 2,
          y0: py(tEnd) - (scene.desktop ? 10 : 6) - 6,
          x1: Math.min(scene.x1 - 10, px(tEnd) + 4) + 10,
          y1: py(tEnd) - (scene.desktop ? 10 : 6) + 6,
        });
      }
      const markerRadius = compact ? 5 : 6;
      forbidden.push({
        x0: markerX - markerRadius,
        y0: nowY - markerRadius,
        x1: markerX + markerRadius,
        y1: nowY + markerRadius,
      });

      const minTagX = x0 + platePadX + 2;
      const maxTagX = Math.max(
        minTagX,
        panelX - margin - platePadX - textW,
      );
      const minCenterY = halfPlate + (scene.desktop ? 13 : 8);
      const maxCenterY = height - (scene.desktop ? 12 : 8) - halfPlate;
      const clamp = (value: number, min: number, max: number): number =>
        Math.max(min, Math.min(max, value));
      const rawCandidates: Array<{ x: number; y: number }> = [
        { x: markerX + gap, y: nowY - offset },
        { x: markerX - gap - textW, y: nowY - offset },
        { x: markerX + gap, y: nowY + belowOffset },
        { x: markerX - gap - textW, y: nowY + belowOffset },
        { x: markerX - textW / 2, y: nowY - offset },
        { x: markerX - textW / 2, y: nowY + belowOffset },
        { x: markerX + gap, y: nowY },
        { x: markerX - gap - textW, y: nowY },
      ];
      const overlapArea = (a: Box, b: Box): number => {
        const overlapX = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
        const overlapY = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        return overlapX > 0 && overlapY > 0 ? overlapX * overlapY : 0;
      };
      const scoreCandidate = (box: Box): number => {
        let score = 0;
        for (const rect of forbidden) score += overlapArea(box, rect);
        const outOfBounds =
          box.x0 < scene.x0 ||
          box.x1 > panelX - margin + 1 ||
          box.y0 < 2 ||
          box.y1 > height - 2;
        return score + (outOfBounds ? 1e6 : 0);
      };
      const evaluated = rawCandidates.map((candidate) => {
        const x = clamp(candidate.x, minTagX, maxTagX);
        const y = clamp(candidate.y, minCenterY, maxCenterY);
        const box: Box = {
          x0: x - platePadX,
          y0: y - halfPlate,
          x1: x + textW + platePadX,
          y1: y + halfPlate,
        };
        return { x, y, score: scoreCandidate(box) };
      });
      const chosen =
        evaluated.find((candidate) => candidate.score === 0) ??
        evaluated.reduce((best, candidate) =>
          candidate.score < best.score ? candidate : best,
        );
      const { x: tagX, y: tagY } = chosen;
      ctx.fillStyle = palette!.viewport;
      ctx.globalAlpha = 0.9;
      ctx.fillRect(tagX - platePadX, tagY - halfPlate, textW + platePadX * 2, plateH);
      ctx.globalAlpha = 1;
      ctx.fillStyle = palette!.textSecondary;
      ctx.textAlign = 'left';
      ctx.fillText(label, tagX, tagY);
    }
    ctx.restore();
  }

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    const maxDpr = width < 768 ? 1.5 : 2;
    dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const pixelWidth = Math.max(1, Math.round(width * dpr));
    const pixelHeight = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    buildBase();
    drawOverlay();
  }

  function frame(now: number): void {
    rafId = 0;
    if (!running) return;
    if (now + 1 < nextFrameAt) {
      rafId = requestAnimationFrame(frame);
      return;
    }
    nextFrameAt += FRAME_INTERVAL;
    if (nextFrameAt <= now) nextFrameAt = now + FRAME_INTERVAL;

    const dt = Math.min(Math.max((now - lastFrame) / 1000, 0), 0.05);
    lastFrame = now;
    if (runState.v <= 0) {
      stop();
      return;
    }
    progress = Math.min(1, progress + dt / TRIP_VISUAL_SECONDS);
    drawOverlay();
    if (progress >= 1) {
      running = false;
      controller.setPlaying(false);
      return;
    }
    rafId = requestAnimationFrame(frame);
  }

  function start(): void {
    if (
      running ||
      !controls.playing ||
      !visible ||
      document.hidden ||
      runState.v <= 0
    ) {
      return;
    }
    running = true;
    lastFrame = performance.now();
    nextFrameAt = lastFrame + FRAME_INTERVAL;
    rafId = requestAnimationFrame(frame);
  }

  function stop(): void {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function onVisibilityChange(): void {
    if (document.hidden) stop();
    else if (controls.playing) start();
  }

  updateAria();
  resize();

  const unsubscribeRunState = controller.subscribeRunState((next) => {
    const previous = runState;
    const geometryChanged = next.v !== previous.v || next.L !== previous.L;
    const signalsChanged = next.signals !== previous.signals;
    runState = next;
    if (geometryChanged) progress = 0;
    if (runState.v === 0) {
      progress = 0;
      stop();
    }
    updateAria();
    if (geometryChanged || signalsChanged) buildBase();
    drawOverlay();
    if (controls.playing && runState.v > 0) start();
  });

  const unsubscribeControls = controller.subscribeControls((next) => {
    const previous = controls;
    controls = next;
    const resetRequested = controls.resetToken !== previous.resetToken;
    if (resetRequested) progress = 0;
    if (controls.playing) {
      if (progress >= 1) progress = 0;
      if (runState.v > 0 && resetRequested) buildBase();
      start();
    } else {
      stop();
    }
    drawOverlay();
  });

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (visible) start();
      else stop();
    },
    { threshold: 0.05 },
  );
  intersectionObserver.observe(canvas);

  document.addEventListener('visibilitychange', onVisibilityChange);

  return {
    destroy() {
      stop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unsubscribeRunState();
      unsubscribeControls();
    },
  };
}
