import { DOUBLE_SLIT_CONFIG } from '../data/double-slit';
import type { DoubleSlitController } from '../lib/double-slit-client';
import {
  densityModelFor,
  detectorIsActive,
  type DensityModel,
  type DoubleSlitRunState,
} from '../lib/explorable-state';
import {
  densityAt,
  fringeSpacing,
  sampleIncoherentPosition,
  sampleScreenPosition,
  screenDensityIntegral,
  slitCenters,
  visibleFringeCount,
  type DensityModel as PhysicsDensityModel,
  type DoubleSlitParams,
} from '../physics/double-slit';

const TAU = Math.PI * 2;
const MICROMETRE = 1e-6;
const PICOMETRE = 1e-12;
const HALF_SCREEN_M = DOUBLE_SLIT_CONFIG.screenHalfHeightUm * MICROMETRE;
const SLIT_WIDTH_M = DOUBLE_SLIT_CONFIG.slitWidthUm * MICROMETRE;
const FRAME_INTERVAL = 1000 / 60;

/**
 * All visual propagation uses these fixed values in every regime. Neither the
 * slit count, which-way detector setting, nor emission flux changes them:
 * flux only scales how often a wavepacket is emitted, never how fast it moves.
 */
const FIXED_TRAVEL_SECONDS = 1.08;
const PHASE_SPEED_PX_PER_S = 34;
const MAX_ACTIVE_PACKETS = 256;
const MAX_HITS = 6000;
const HISTOGRAM_BINS = 72;
const MAX_FLASHES = 64;
const FLASH_SECONDS = 0.22;
const DETECTOR_FLASH_SECONDS = 0.16;
const SLIT_GAP_PX = 5;
const MAX_SLITS = 3;
const DETECTOR_LABELS = ['D₁', 'D₂', 'D₃'] as const;

interface Palette {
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

interface Wavepacket {
  targetYM: number;
  /** Fraction of the fixed travel time, 0..1. */
  t: number;
  jitter: number;
  /** Chosen slit index for measured paths; null for coherent superpositions. */
  slitIndex: number | null;
  recorded: boolean;
}

interface Scene {
  sourceX: number;
  barrierX: number;
  plateX: number;
  plateWidth: number;
  plotBaseX: number;
  plotReach: number;
  top: number;
  bottom: number;
  centerY: number;
  halfHeightPx: number;
  labelY: number;
  headerY: number;
  splitT: number;
}

interface DetectorModule {
  slitIndex: number;
  slitY: number;
  x: number;
  y: number;
  width: number;
  height: number;
  lensX: number;
  lensY: number;
  lensR: number;
  label: string;
}

export interface DoubleSlitStats {
  model: DensityModel;
  hits: number;
}

export interface DoubleSlitStageOptions {
  onStats?: (stats: DoubleSlitStats) => void;
}

export interface DoubleSlitStageHandle {
  destroy(): void;
}

function quantize(
  value: number,
  min: number,
  max: number,
  step: number,
  fallback: number,
): number {
  if (!Number.isFinite(value)) return fallback;
  const clamped = Math.min(max, Math.max(min, value));
  const stepped = min + Math.round((clamped - min) / step) * step;
  return Math.min(max, Math.max(min, Number(stepped.toFixed(6))));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function noopHandle(): DoubleSlitStageHandle {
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
  ctx.quadraticCurveTo(x + rectWidth, y + rectHeight, x + rectWidth - r, y + rectHeight);
  ctx.lineTo(x + r, y + rectHeight);
  ctx.quadraticCurveTo(x, y + rectHeight, x, y + rectHeight - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function physicsModelFor(model: DensityModel): PhysicsDensityModel {
  if (model === 'single') return 'single';
  return model === 'coherent' ? 'coherent' : 'decoupled';
}

/**
 * Canvas renderer for the N-slit experiment. Physics lives in
 * src/physics/double-slit.ts; this file maps densities to pixels, animates a
 * fixed-speed electron wavefunction, accumulates localized phosphor impacts in
 * typed arrays (amber for unobserved, cool gray for observed), and draws the
 * exact theoretical P(y) curve over the hit histogram.
 */
export function mountDoubleSlitStage(
  canvas: HTMLCanvasElement,
  controller: DoubleSlitController,
  options: DoubleSlitStageOptions = {},
): DoubleSlitStageHandle {
  const maybeContext = canvas.getContext('2d', { alpha: false });
  if (!maybeContext) return noopHandle();
  const ctx: CanvasRenderingContext2D = maybeContext;

  const hitLayer = document.createElement('canvas');
  const maybeHitCtx = hitLayer.getContext('2d');
  if (!maybeHitCtx) return noopHandle();
  const hitCtx: CanvasRenderingContext2D = maybeHitCtx;

  const styles = getComputedStyle(canvas);
  const accent = styles.getPropertyValue('--color-accent').trim();
  const bg = styles.getPropertyValue('--color-bg').trim();
  if (!accent || !bg) return noopHandle();
  const viewport =
    styles.getPropertyValue('--color-viewport').trim() || bg;

  const palette: Palette = {
    bg: viewport,
    surface: styles.getPropertyValue('--color-surface').trim() || bg,
    surfaceRaised: styles.getPropertyValue('--color-surface-raised').trim() || bg,
    border: styles.getPropertyValue('--color-border').trim() || accent,
    borderStrong: styles.getPropertyValue('--color-border-strong').trim() || accent,
    text: styles.getPropertyValue('--color-text').trim() || accent,
    textSecondary: styles.getPropertyValue('--color-text-secondary').trim() || accent,
    muted: styles.getPropertyValue('--color-muted').trim() || accent,
    accent,
    fontMono:
      styles.getPropertyValue('--font-mono').trim() ||
      'ui-monospace, SFMono-Regular, Menlo, monospace',
  };

  let runState: DoubleSlitRunState = controller.getRunState();
  let controls = controller.getControls();
  let lastClearToken = controls.clearToken;

  let slitDistanceUm = quantize(
    controls.params.d ?? DOUBLE_SLIT_CONFIG.slitDistance.defaultUm,
    DOUBLE_SLIT_CONFIG.slitDistance.minUm,
    DOUBLE_SLIT_CONFIG.slitDistance.maxUm,
    DOUBLE_SLIT_CONFIG.slitDistance.stepUm,
    DOUBLE_SLIT_CONFIG.slitDistance.defaultUm,
  );
  let wavelengthPm = quantize(
    controls.params.lambda ?? DOUBLE_SLIT_CONFIG.wavelength.defaultPm,
    DOUBLE_SLIT_CONFIG.wavelength.minPm,
    DOUBLE_SLIT_CONFIG.wavelength.maxPm,
    DOUBLE_SLIT_CONFIG.wavelength.stepPm,
    DOUBLE_SLIT_CONFIG.wavelength.defaultPm,
  );
  let flux = quantize(
    controls.params.flux ?? DOUBLE_SLIT_CONFIG.flux.default,
    DOUBLE_SLIT_CONFIG.flux.min,
    DOUBLE_SLIT_CONFIG.flux.max,
    DOUBLE_SLIT_CONFIG.flux.step,
    DOUBLE_SLIT_CONFIG.flux.default,
  );

  const readout = canvas
    .closest<HTMLElement>('[data-explorable]')
    ?.querySelector<HTMLElement>('[data-slit-readout]');

  let width = 1;
  let height = 1;
  let dpr = 1;
  let scene: Scene = computeScene();
  let waveTime = 0;
  const detectorFlash = new Float32Array(MAX_SLITS).fill(-Infinity);
  let spawnAccumulator = 0;
  let rafId = 0;
  let running = false;
  let lastFrame = 0;
  let nextFrameAt = 0;
  let visible = true;

  // Fixed-capacity particle pool: no per-emission object allocation.
  const packets: Wavepacket[] = Array.from({ length: MAX_ACTIVE_PACKETS }, () => ({
    targetYM: 0,
    t: 0,
    jitter: 0,
    slitIndex: null,
    recorded: false,
  }));
  let activeCount = 0;

  // Cumulative hits live in typed arrays, never an unbounded JS array.
  const hitY = new Float32Array(MAX_HITS);
  const hitJitter = new Float32Array(MAX_HITS);
  const hitObserved = new Uint8Array(MAX_HITS);
  const histogramCoherent = new Uint32Array(HISTOGRAM_BINS);
  const histogramObserved = new Uint32Array(HISTOGRAM_BINS);
  let hitCount = 0;

  // Short-lived phosphor flashes in a fixed ring buffer.
  const flashY = new Float32Array(MAX_FLASHES);
  const flashJitter = new Float32Array(MAX_FLASHES);
  const flashObserved = new Uint8Array(MAX_FLASHES);
  const flashAt = new Float32Array(MAX_FLASHES);
  let flashCount = 0;
  let flashCursor = 0;

  // Cached theoretical curves for the current geometry/state.
  let curvePoints = new Float32Array(2);
  let coherentIntegral = 1;
  let observedIntegral = 1;
  let curveTop = 0;
  let curveBottom = 1;

  const rng = Math.random;

  function currentParams(): DoubleSlitParams {
    return {
      slitCount: runState.slits,
      slitDistance: slitDistanceUm * MICROMETRE,
      slitWidth: SLIT_WIDTH_M,
      wavelength: wavelengthPm * PICOMETRE,
      screenDistance: DOUBLE_SLIT_CONFIG.screenDistanceM,
    };
  }

  function currentModel(): DensityModel {
    return densityModelFor(runState);
  }

  function physicsModel(): PhysicsDensityModel {
    return physicsModelFor(currentModel());
  }

  function observedMode(): boolean {
    return currentModel() === 'decoupled';
  }

  function computeScene(): Scene {
    const top = height * 0.115;
    const bottom = height * 0.86;
    const centerY = (top + bottom) / 2;
    const halfHeightPx = (bottom - top) / 2;
    const sourceX = width * 0.085;
    const barrierX = width * 0.3;
    const plateX = width * 0.63;
    const plateWidth = Math.max(18, Math.min(54, width * 0.058));
    const plotBaseX = plateX + plateWidth + Math.max(8, width * 0.018);
    const plotReach = Math.max(28, width * 0.965 - plotBaseX);
    const labelY = Math.min(height - 10, bottom + Math.max(14, height * 0.055));
    return {
      sourceX,
      barrierX,
      plateX,
      plateWidth,
      plotBaseX,
      plotReach,
      top,
      bottom,
      centerY,
      halfHeightPx,
      labelY,
      headerY: Math.max(18, top * 0.55),
      splitT: Math.max(
        0.15,
        Math.min(0.9, (barrierX - sourceX) / (plateX - sourceX)),
      ),
    };
  }

  function mapY(yM: number): number {
    return scene.centerY + (yM / HALF_SCREEN_M) * scene.halfHeightPx;
  }

  function plateXForJitter(jitter: number): number {
    const inset = Math.min(4, scene.plateWidth * 0.2);
    return scene.plateX + inset + jitter * Math.max(1, scene.plateWidth - inset * 2);
  }

  function slitYsFor(params: DoubleSlitParams): number[] {
    return slitCenters(params.slitCount, params.slitDistance).map(mapY);
  }

  function emitStats(): void {
    options.onStats?.({ model: currentModel(), hits: hitCount });
  }

  function syncAria(): void {
    const model = currentModel();
    const n = runState.slits;
    let label: string;
    if (model === 'single') {
      label =
        'Electron wavefunction passing through one slit: a coherent spatial wave diffracts into a single-slit sinc-squared envelope on the phosphor plate, with localized detection flashes and amber accumulating hits.';
    } else if (model === 'coherent') {
      label = `Electron wavefunction incident on ${n} slits with no which-way record (D = 0): coherent expanding waves from all slits interfere, producing the N-slit pattern in the accumulated amber phosphor hits and the theoretical P(y) curve.`;
    } else {
      label = `Electron wavefunction incident on ${n} slits with active which-way detectors (D = 1): each passing electron is recorded at one slit, wave interference stops, and cool gray hits accumulate in independent clumps behind the slits.`;
    }
    canvas.setAttribute('aria-label', label);
  }

  function updateReadout(): void {
    if (!readout) return;
    if (runState.slits === 1) {
      readout.textContent = `Single-slit width a = ${DOUBLE_SLIT_CONFIG.slitWidthUm.toFixed(1)} µm`;
      readout.title = '1 slit: diffraction envelope I(y) ∝ sinc²(β)';
      return;
    }
    const spacing = fringeSpacing(
      DOUBLE_SLIT_CONFIG.screenDistanceM,
      wavelengthPm * PICOMETRE,
      slitDistanceUm * MICROMETRE,
    );
    const count = visibleFringeCount(
      HALF_SCREEN_M,
      DOUBLE_SLIT_CONFIG.screenDistanceM,
      wavelengthPm * PICOMETRE,
      slitDistanceUm * MICROMETRE,
    );
    readout.textContent = `Fringe spacing Δy = ${(spacing * 1e6).toFixed(2)} µm`;
    readout.title = `${runState.slits} slits: ${count} principal maxima for L = 1 m, λ = ${wavelengthPm} pm, d = ${slitDistanceUm} µm; Δy = ${(spacing * 1e6).toFixed(2)} µm`;
  }

  function clearHitLayer(): void {
    hitCtx.setTransform(1, 0, 0, 1, 0, 0);
    hitCtx.clearRect(0, 0, hitLayer.width, hitLayer.height);
    hitCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hitCtx.globalAlpha = 1;
  }

  function hitRadius(): number {
    return width < 500 ? 1.25 : 1.45;
  }

  function redrawHitLayer(): void {
    clearHitLayer();
    if (hitCount === 0) return;
    const radius = hitRadius();

    hitCtx.fillStyle = palette.accent;
    hitCtx.globalAlpha = 0.78;
    hitCtx.beginPath();
    for (let i = 0; i < hitCount; i += 1) {
      if (hitObserved[i]) continue;
      const x = plateXForJitter(hitJitter[i]!);
      const y = mapY(hitY[i]!);
      hitCtx.moveTo(x + radius, y);
      hitCtx.arc(x, y, radius, 0, TAU);
    }
    hitCtx.fill();

    hitCtx.fillStyle = palette.text;
    hitCtx.globalAlpha = 0.86;
    hitCtx.beginPath();
    for (let i = 0; i < hitCount; i += 1) {
      if (!hitObserved[i]) continue;
      const x = plateXForJitter(hitJitter[i]!);
      const y = mapY(hitY[i]!);
      hitCtx.moveTo(x + radius, y);
      hitCtx.arc(x, y, radius, 0, TAU);
    }
    hitCtx.fill();
    hitCtx.globalAlpha = 1;
  }

  function histogramBin(yM: number): number {
    const normalized = yM / HALF_SCREEN_M;
    const index = Math.floor(((normalized + 1) / 2) * HISTOGRAM_BINS);
    return Math.max(0, Math.min(HISTOGRAM_BINS - 1, index));
  }

  function addFlash(yM: number, jitter: number, observed: boolean): void {
    const index = flashCursor;
    flashY[index] = yM;
    flashJitter[index] = jitter;
    flashObserved[index] = observed ? 1 : 0;
    flashAt[index] = waveTime;
    flashCursor = (flashCursor + 1) % MAX_FLASHES;
    flashCount = Math.min(MAX_FLASHES, flashCount + 1);
  }

  function addHit(yM: number, jitter: number, observed: boolean): void {
    addFlash(yM, jitter, observed);
    if (hitCount >= MAX_HITS) return;
    hitY[hitCount] = yM;
    hitJitter[hitCount] = jitter;
    hitObserved[hitCount] = observed ? 1 : 0;
    const bin = histogramBin(yM);
    if (observed) histogramObserved[bin]! += 1;
    else histogramCoherent[bin]! += 1;
    hitCount += 1;

    const x = plateXForJitter(jitter);
    const y = mapY(yM);
    const radius = hitRadius();
    hitCtx.fillStyle = observed ? palette.text : palette.accent;
    hitCtx.globalAlpha = observed ? 0.86 : 0.78;
    hitCtx.beginPath();
    hitCtx.arc(x, y, radius, 0, TAU);
    hitCtx.fill();
    hitCtx.globalAlpha = 1;
    emitStats();
  }

  /** Wipe accumulated impacts without changing parameters, packets, or playback. */
  function clearAccumulator(): void {
    hitCount = 0;
    histogramCoherent.fill(0);
    histogramObserved.fill(0);
    flashCount = 0;
    flashCursor = 0;
    detectorFlash.fill(-Infinity);
    clearHitLayer();
    emitStats();
  }

  function rebuildTheory(): void {
    const params = currentParams();
    const model = physicsModel();
    const coherentModel: PhysicsDensityModel =
      params.slitCount === 1 ? 'single' : 'coherent';
    coherentIntegral = screenDensityIntegral(
      coherentModel,
      HALF_SCREEN_M,
      params,
    );
    observedIntegral = screenDensityIntegral(
      'decoupled',
      HALF_SCREEN_M,
      params,
    );
    curveTop = scene.top;
    curveBottom = scene.bottom;
    const pointCount = Math.max(48, Math.ceil(curveBottom - curveTop));
    curvePoints = new Float32Array(pointCount);
    for (let i = 0; i < pointCount; i += 1) {
      const py = lerp(curveTop, curveBottom, i / (pointCount - 1));
      const yM = ((py - scene.centerY) / scene.halfHeightPx) * HALF_SCREEN_M;
      const density = Math.max(0, Math.min(1, densityAt(yM, params, model)));
      curvePoints[i] = density;
    }
  }

  /**
   * Assign a new impact target and (for measured paths) a slit branch according
   * to the current probability law. Used on emission and when the detector is
   * toggled while wavepackets are already in flight.
   */
  function samplePacket(packet: Wavepacket, params: DoubleSlitParams): void {
    const model = currentModel();
    if (model === 'decoupled') {
      const sample = sampleIncoherentPosition(rng, HALF_SCREEN_M, params);
      packet.targetYM = sample.screenY;
      packet.slitIndex = sample.slitIndex;
      packet.recorded = false;
    } else {
      packet.targetYM = sampleScreenPosition(
        rng,
        HALF_SCREEN_M,
        params,
        physicsModelFor(model),
      );
      packet.slitIndex = null;
      packet.recorded = false;
    }
  }

  function spawnPacket(params: DoubleSlitParams): void {
    if (activeCount >= MAX_ACTIVE_PACKETS) return;
    const packet = packets[activeCount]!;
    samplePacket(packet, params);
    packet.t = 0;
    packet.jitter = rng();
    activeCount += 1;
  }

  function retargetPackets(params: DoubleSlitParams): void {
    const measured = observedMode();
    for (let index = 0; index < activeCount; index += 1) {
      const packet = packets[index]!;
      samplePacket(packet, params);
      if (measured && packet.t >= scene.splitT) packet.recorded = true;
    }
  }

  function update(dt: number): void {
    // Wave phase advances at a fixed rate in every state and flux setting.
    waveTime += dt;
    const params = currentParams();

    // Flux controls only the emission rate, never propagation speed.
    spawnAccumulator += dt * flux;
    while (spawnAccumulator >= 1 && activeCount < MAX_ACTIVE_PACKETS) {
      spawnAccumulator -= 1;
      spawnPacket(params);
    }
    if (activeCount >= MAX_ACTIVE_PACKETS) {
      spawnAccumulator = Math.min(spawnAccumulator, 1);
    }

    const detectorsOn = detectorIsActive(runState);
    const observed = observedMode();
    const splitT = scene.splitT;
    for (let index = activeCount - 1; index >= 0; index -= 1) {
      const packet = packets[index]!;
      packet.t += dt / FIXED_TRAVEL_SECONDS;

      if (
        detectorsOn &&
        !packet.recorded &&
        packet.slitIndex !== null &&
        packet.t >= splitT
      ) {
        packet.recorded = true;
        if (packet.slitIndex >= 0 && packet.slitIndex < MAX_SLITS) {
          detectorFlash[packet.slitIndex] = waveTime;
        }
      }

      if (packet.t >= 1) {
        addHit(packet.targetYM, packet.jitter, observed);
        // Swap-remove keeps the pool bounded with no array growth.
        activeCount -= 1;
        if (index !== activeCount) {
          const last = packets[activeCount]!;
          packets[activeCount] = packet;
          packets[index] = last;
        }
      }
    }
  }

  function detectorModules(params: DoubleSlitParams): DetectorModule[] {
    const compact = width < 430;
    const moduleWidth = compact ? 13 : 17;
    const moduleHeight = compact ? 17 : 21;
    const lensR = compact ? 2.9 : 3.6;
    const x = scene.barrierX + (compact ? 4 : 6);
    return slitCenters(params.slitCount, params.slitDistance).map(
      (center, index) => {
        const slitY = mapY(center);
        return {
          slitIndex: index,
          slitY,
          x,
          y: slitY - moduleHeight / 2,
          width: moduleWidth,
          height: moduleHeight,
          lensX: x + moduleWidth / 2,
          lensY: slitY,
          lensR,
          label: DETECTOR_LABELS[index] ?? `D${index + 1}`,
        };
      },
    );
  }

  function drawDetectorHardware(params: DoubleSlitParams): void {
    if (params.slitCount === 1) return;
    const active = detectorIsActive(runState);
    const compact = width < 430;
    ctx.save();
    for (const module of detectorModules(params)) {
      ctx.strokeStyle = active ? palette.accent : palette.borderStrong;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(scene.barrierX, module.lensY);
      ctx.lineTo(module.x, module.lensY);
      ctx.stroke();

      roundedRectPath(
        ctx,
        module.x,
        module.y,
        module.width,
        module.height,
        3,
      );
      ctx.fillStyle = palette.surfaceRaised;
      ctx.fill();
      ctx.strokeStyle = active ? palette.accent : palette.borderStrong;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(module.lensX, module.lensY, module.lensR, 0, TAU);
      ctx.strokeStyle = active ? palette.accent : palette.muted;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      if (active) {
        ctx.beginPath();
        ctx.arc(module.lensX, module.lensY, Math.max(1.1, module.lensR * 0.42), 0, TAU);
        ctx.fillStyle = palette.accent;
        ctx.fill();
      }

      ctx.font = `600 ${compact ? 7.5 : 8.5}px ${palette.fontMono}`;
      ctx.fillStyle = active ? palette.accent : palette.muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(module.label, module.x + module.width + 3, module.lensY);
    }
    ctx.restore();
  }

  function drawDetectorEffects(params: DoubleSlitParams): void {
    if (!detectorIsActive(runState)) return;
    const gap = SLIT_GAP_PX;
    const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(waveTime * 5.5));
    ctx.save();
    for (const module of detectorModules(params)) {
      ctx.strokeStyle = palette.accent;
      ctx.lineCap = 'round';
      const beamTop = module.slitY - gap - 1;
      const beamBottom = module.slitY + gap + 1;

      ctx.globalAlpha = 0.12 + 0.12 * pulse;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(scene.barrierX, beamTop);
      ctx.lineTo(scene.barrierX, beamBottom);
      ctx.stroke();

      ctx.globalAlpha = 0.55 + 0.35 * pulse;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(scene.barrierX, beamTop);
      ctx.lineTo(scene.barrierX, beamBottom);
      ctx.stroke();

      const ringPhase =
        (waveTime * 0.85 + (module.slitIndex % 2) * 0.5) % 1;
      ctx.globalAlpha = (1 - ringPhase) * 0.3;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(
        module.lensX,
        module.lensY,
        module.lensR + 3 + ringPhase * 7,
        0,
        TAU,
      );
      ctx.stroke();

      const flashStart = detectorFlash[module.slitIndex] ?? -Infinity;
      const age = waveTime - flashStart;
      if (age >= 0 && age < DETECTOR_FLASH_SECONDS) {
        const progress = age / DETECTOR_FLASH_SECONDS;
        const fade = 1 - progress;
        ctx.globalAlpha = fade * 0.9;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(
          module.lensX,
          module.lensY,
          module.lensR + 3 + progress * 12,
          0,
          TAU,
        );
        ctx.stroke();

        ctx.fillStyle = palette.accent;
        ctx.globalAlpha = fade;
        ctx.beginPath();
        ctx.arc(module.lensX, module.lensY, Math.max(1.5, module.lensR * 0.5), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawStructure(params: DoubleSlitParams): void {
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, width, height);

    // Phosphor plate surface.
    ctx.fillStyle = palette.surface;
    ctx.fillRect(scene.plateX, scene.top, scene.plateWidth, scene.bottom - scene.top);
    ctx.strokeStyle = palette.borderStrong;
    ctx.lineWidth = 1;
    ctx.strokeRect(
      scene.plateX + 0.5,
      scene.top + 0.5,
      scene.plateWidth - 1,
      scene.bottom - scene.top - 1,
    );

    // Plot baseline.
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(scene.plotBaseX + 0.5, scene.top);
    ctx.lineTo(scene.plotBaseX + 0.5, scene.bottom);
    ctx.stroke();

    // Central-axis reference tick behind the plate and plot.
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = palette.borderStrong;
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(scene.plateX + scene.plateWidth, scene.centerY);
    ctx.lineTo(scene.plotBaseX + scene.plotReach, scene.centerY);
    ctx.stroke();
    ctx.restore();

    // Barrier segments around the open apertures.
    const gap = SLIT_GAP_PX;
    const gapCenters = slitYsFor(params).sort((a, b) => a - b);
    ctx.strokeStyle = palette.borderStrong;
    ctx.lineWidth = 3;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    let cursor = scene.top;
    for (const gapY of gapCenters) {
      const gapTop = Math.max(scene.top, gapY - gap);
      const gapBottom = Math.min(scene.bottom, gapY + gap);
      if (gapTop > cursor + 0.5) {
        ctx.moveTo(scene.barrierX, cursor);
        ctx.lineTo(scene.barrierX, gapTop);
      }
      cursor = Math.max(cursor, gapBottom);
    }
    if (cursor < scene.bottom - 0.5) {
      ctx.moveTo(scene.barrierX, cursor);
      ctx.lineTo(scene.barrierX, scene.bottom);
    }
    ctx.stroke();

    // Electron emitter marker.
    ctx.save();
    ctx.strokeStyle = palette.textSecondary;
    ctx.fillStyle = palette.accent;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(scene.sourceX, scene.centerY, 5.5, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(scene.sourceX, scene.centerY, 2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function waveArcSpacing(): number {
    return Math.max(13, Math.min(28, width * 0.035));
  }

  function drawWaveField(params: DoubleSlitParams): void {
    const model = currentModel();
    const spacing = waveArcSpacing();
    const phaseOffset = (waveTime * PHASE_SPEED_PX_PER_S) % spacing;

    // Incident coherent wavefunction between emitter and barrier.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, scene.top, scene.barrierX, scene.bottom - scene.top);
    ctx.clip();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 1.15;
    ctx.globalAlpha = 0.17;
    ctx.beginPath();
    const maxSourceRadius =
      Math.hypot(scene.barrierX - scene.sourceX, height / 2) + 8;
    for (let r = phaseOffset + 5; r <= maxSourceRadius; r += spacing) {
      ctx.moveTo(scene.sourceX, scene.centerY - r);
      ctx.arc(
        scene.sourceX,
        scene.centerY,
        r,
        -Math.PI / 2,
        Math.PI / 2,
      );
    }
    ctx.stroke();
    ctx.restore();

    // Measured paths have collapsed at the barrier: no coherent arcs propagate
    // between the slits and the screen. Only localized collapsed wavepackets
    // continue to the phosphor plate.
    if (model === 'decoupled') return;

    // Coherent spatial wave from every open slit, clipped to the chamber.
    const slitYs = slitYsFor(params);
    const chamberWidth = scene.plateX - scene.barrierX;
    const maxRadius =
      Math.hypot(
        chamberWidth,
        Math.max(scene.centerY - scene.top, scene.bottom - scene.centerY),
      ) + 10;
    const alpha = model === 'single' ? 0.22 : params.slitCount >= 3 ? 0.19 : 0.22;
    ctx.save();
    ctx.beginPath();
    ctx.rect(scene.barrierX, scene.top, chamberWidth, scene.bottom - scene.top);
    ctx.clip();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = alpha;
    for (const slitY of slitYs) {
      ctx.beginPath();
      for (let r = phaseOffset + 5; r <= maxRadius; r += spacing) {
        ctx.moveTo(scene.barrierX, slitY - r);
        ctx.arc(scene.barrierX, slitY, r, -Math.PI / 2, Math.PI / 2);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWavepacketBlob(x: number, y: number, alpha: number): void {
    if (x < scene.sourceX - 6 || x > scene.plateX + 2) return;
    ctx.save();
    ctx.strokeStyle = palette.accent;
    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.arc(x, y, 3.2, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = alpha * 0.55;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = alpha * 0.9;
    ctx.beginPath();
    ctx.arc(x, y, 1.15, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawWavepackets(params: DoubleSlitParams): void {
    if (activeCount === 0) return;
    const model = currentModel();
    const splitT = scene.splitT;
    const slitYs = slitYsFor(params);

    for (let index = 0; index < activeCount; index += 1) {
      const packet = packets[index]!;
      if (packet.t < splitT) {
        const u = Math.min(1, packet.t / splitT);
        const x = lerp(scene.sourceX, scene.barrierX, u);
        const fade = Math.sin(Math.min(1, u) * Math.PI) * 0.35 + 0.2;
        drawWavepacketBlob(x, scene.centerY, fade);
        continue;
      }

      const u = Math.min(1, (packet.t - splitT) / (1 - splitT));
      const targetY = mapY(packet.targetYM);
      const x = lerp(scene.barrierX, scene.plateX, u);

      if (model === 'decoupled') {
        const slitY = slitYs[packet.slitIndex ?? 0] ?? scene.centerY;
        const y = lerp(slitY, targetY, u);
        drawWavepacketBlob(x, y, 0.52);
      } else if (model === 'single') {
        const y = lerp(slitYs[0] ?? scene.centerY, targetY, u);
        drawWavepacketBlob(x, y, 0.5);
      } else {
        // Coherent superposition: every path amplitude remains present until
        // one localized click occurs at the screen.
        const alpha = params.slitCount >= 3 ? 0.28 : 0.34;
        for (const slitY of slitYs) {
          const y = lerp(slitY, targetY, u);
          drawWavepacketBlob(x, y, alpha);
        }
      }
    }
  }

  function drawHitLayerImage(): void {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(hitLayer, 0, 0);
    ctx.restore();
  }

  function drawFlashes(): void {
    if (flashCount === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let index = 0; index < flashCount; index += 1) {
      const age = waveTime - flashAt[index]!;
      if (age < 0 || age >= FLASH_SECONDS) continue;
      const progress = age / FLASH_SECONDS;
      const fade = 1 - progress;
      const x = plateXForJitter(flashJitter[index]!);
      const y = mapY(flashY[index]!);
      const color = flashObserved[index] ? palette.text : palette.accent;

      ctx.fillStyle = color;
      ctx.globalAlpha = fade * 0.95;
      ctx.beginPath();
      ctx.arc(x, y, 1.4 + 1.8 * fade, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.globalAlpha = fade * 0.65;
      ctx.beginPath();
      ctx.arc(x, y, 3 + progress * 9, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDistribution(): void {
    const left = scene.plotBaseX;
    const reach = scene.plotReach;
    const binWidthM = (2 * HALF_SCREEN_M) / HISTOGRAM_BINS;

    let coherentTotal = 0;
    let observedTotal = 0;
    for (let bin = 0; bin < HISTOGRAM_BINS; bin += 1) {
      coherentTotal += histogramCoherent[bin]!;
      observedTotal += histogramObserved[bin]!;
    }

    if (coherentTotal + observedTotal > 0) {
      // Each regime is normalized against its own probability law so amber
      // stripes and newly arriving gray clumps stay comparable to their curves.
      const coherentToPx =
        coherentTotal > 0 && coherentIntegral > 0
          ? (coherentIntegral / (coherentTotal * binWidthM)) * reach
          : 0;
      const observedToPx =
        observedTotal > 0 && observedIntegral > 0
          ? (observedIntegral / (observedTotal * binWidthM)) * reach
          : 0;
      ctx.save();
      for (let bin = 0; bin < HISTOGRAM_BINS; bin += 1) {
        const coherentCount = histogramCoherent[bin]!;
        const observedCount = histogramObserved[bin]!;
        if (coherentCount === 0 && observedCount === 0) continue;
        let coherentWidth = coherentCount * coherentToPx;
        let observedWidth = observedCount * observedToPx;
        const totalWidth = coherentWidth + observedWidth;
        if (totalWidth > 1.05 * reach) {
          const scale = (1.05 * reach) / totalWidth;
          coherentWidth *= scale;
          observedWidth *= scale;
        }
        const y0 = -HALF_SCREEN_M + bin * binWidthM;
        const y1 = y0 + binWidthM;
        const topPx = Math.max(scene.top, mapY(y0));
        const bottomPx = Math.min(scene.bottom, mapY(y1));
        const barHeight = Math.max(1, bottomPx - topPx - 0.6);

        if (coherentWidth > 0) {
          ctx.fillStyle = palette.accent;
          ctx.globalAlpha = 0.27;
          ctx.fillRect(left, topPx, coherentWidth, barHeight);
        }
        if (observedWidth > 0) {
          ctx.fillStyle = palette.text;
          ctx.globalAlpha = 0.24;
          ctx.fillRect(left + coherentWidth, topPx, observedWidth, barHeight);
        }
      }
      ctx.restore();
    }

    // Exact theoretical density P(y), peak normalized to 1. Amber in the
    // unobserved regime, cool gray/white when the path is measured.
    const theoryColor = observedMode() ? palette.text : palette.accent;
    ctx.save();
    ctx.strokeStyle = theoryColor;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.96;
    ctx.beginPath();
    for (let index = 0; index < curvePoints.length; index += 1) {
      const py = lerp(curveTop, curveBottom, index / (curvePoints.length - 1));
      const px = left + curvePoints[index]! * reach;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawApparatusLabels(): void {
    const compact = width < 640;
    const narrow = width < 460;
    const fontSize = width < 430 ? 8 : 9;
    const n = runState.slits;
    ctx.save();
    ctx.textBaseline = 'middle';

    // Top-left regime readout tied to the active probability law.
    let regimeLabel: string;
    if (n === 1) {
      regimeLabel = narrow ? 'N=1 · LOCKED' : 'N=1 · DETECTOR LOCKED';
    } else if (runState.detector === 'coherent') {
      regimeLabel = narrow ? `N=${n} · D=0` : `N=${n} · D=0 · COHERENT`;
    } else {
      regimeLabel = narrow ? `N=${n} · D=1` : `N=${n} · D=1 · MEASURED`;
    }
    ctx.font = `600 ${width < 430 ? 8 : 9.5}px ${palette.fontMono}`;
    ctx.fillStyle = detectorIsActive(runState)
      ? palette.text
      : palette.textSecondary;
    ctx.textAlign = 'left';
    ctx.fillText(regimeLabel, 8, scene.headerY);

    // Top-right cumulative hit counter.
    ctx.fillStyle = palette.textSecondary;
    ctx.textAlign = 'right';
    ctx.fillText(
      narrow ? `P(y) · ${hitCount} HITS` : `P(y) CURVE · ${hitCount} HITS`,
      width - 8,
      scene.headerY,
    );

    // Bottom apparatus labels.
    ctx.fillStyle = palette.muted;
    ctx.font = `500 ${fontSize}px ${palette.fontMono}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      compact ? 'SOURCE' : 'ELECTRON SOURCE',
      scene.sourceX,
      scene.labelY,
    );
    ctx.fillText('BARRIER', scene.barrierX, scene.labelY);
    ctx.fillText(
      compact ? 'PHOSPHOR' : 'PHOSPHOR PLATE',
      scene.plateX + scene.plateWidth / 2,
      scene.labelY,
    );
    ctx.fillText(
      compact ? 'P(y) & HITS' : 'P(y) & HIT HISTOGRAM',
      scene.plotBaseX + scene.plotReach / 2,
      scene.labelY,
    );
    ctx.restore();
  }

  function draw(): void {
    scene = computeScene();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    const params = currentParams();
    drawStructure(params);
    drawWaveField(params);
    drawWavepackets(params);
    drawHitLayerImage();
    drawDetectorHardware(params);
    drawDetectorEffects(params);
    drawFlashes();
    drawDistribution();
    drawApparatusLabels();
  }

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    const maxDpr = width < 768 ? 1.5 : 2;
    dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const pixelWidth = Math.max(1, Math.round(width * dpr));
    const pixelHeight = Math.max(1, Math.round(height * dpr));
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    hitLayer.width = pixelWidth;
    hitLayer.height = pixelHeight;
    scene = computeScene();
    redrawHitLayer();
    rebuildTheory();
    draw();
  }

  function frame(now: number): void {
    rafId = 0;
    if (!running) return;
    rafId = requestAnimationFrame(frame);

    // Lock painting to 60 FPS even on high-refresh displays.
    if (now + 1 < nextFrameAt) return;
    nextFrameAt += FRAME_INTERVAL;
    if (nextFrameAt <= now) nextFrameAt = now + FRAME_INTERVAL;

    const dt = Math.min(Math.max((now - lastFrame) / 1000, 0), 0.05);
    lastFrame = now;
    update(dt);
    draw();
  }

  function start(): void {
    if (running || !controls.playing || !visible || document.hidden) return;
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

  function applyGeometry(nextD: number, nextLambda: number): boolean {
    if (nextD === slitDistanceUm && nextLambda === wavelengthPm) return false;
    slitDistanceUm = nextD;
    wavelengthPm = nextLambda;
    clearAccumulator();
    activeCount = 0;
    spawnAccumulator = 0;
    waveTime = 0;
    updateReadout();
    rebuildTheory();
    return true;
  }

  updateReadout();
  resize();
  syncAria();

  const unsubscribeRunState = controller.subscribeRunState((next) => {
    const previous = runState;
    const slitsChanged = next.slits !== previous.slits;
    const detectorChanged = next.detector !== previous.detector;
    runState = next;
    syncAria();
    updateReadout();
    rebuildTheory();

    if (slitsChanged) {
      // Geometry changed: clear old impacts and in-flight packets immediately,
      // but keep the clock and transport running so nothing freezes.
      clearAccumulator();
      activeCount = 0;
      spawnAccumulator = 0;
    } else if (detectorChanged) {
      // Keep accumulated hits so amber stripes and new gray clumps coexist;
      // re-target in-flight packets under the new probability law without
      // changing their speed, cadence, or current travel fraction.
      detectorFlash.fill(-Infinity);
      retargetPackets(currentParams());
    }
    draw();
  });

  const unsubscribeControls = controller.subscribeControls((next) => {
    const resetRequested = next.clearToken !== lastClearToken;
    lastClearToken = next.clearToken;
    controls = next;

    const nextD = quantize(
      next.params.d ?? slitDistanceUm,
      DOUBLE_SLIT_CONFIG.slitDistance.minUm,
      DOUBLE_SLIT_CONFIG.slitDistance.maxUm,
      DOUBLE_SLIT_CONFIG.slitDistance.stepUm,
      slitDistanceUm,
    );
    const nextLambda = quantize(
      next.params.lambda ?? wavelengthPm,
      DOUBLE_SLIT_CONFIG.wavelength.minPm,
      DOUBLE_SLIT_CONFIG.wavelength.maxPm,
      DOUBLE_SLIT_CONFIG.wavelength.stepPm,
      wavelengthPm,
    );
    const nextFlux = quantize(
      next.params.flux ?? flux,
      DOUBLE_SLIT_CONFIG.flux.min,
      DOUBLE_SLIT_CONFIG.flux.max,
      DOUBLE_SLIT_CONFIG.flux.step,
      flux,
    );
    flux = nextFlux;

    if (applyGeometry(nextD, nextLambda)) {
      draw();
    } else if (resetRequested) {
      clearAccumulator();
      draw();
    }
    if (controls.playing) start();
    else stop();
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
