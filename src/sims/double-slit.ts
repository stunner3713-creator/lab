import {
  DOUBLE_SLIT_CONFIG,
  type DoubleSlitMode,
  type DoubleSlitState,
} from '../data/double-slit';
import type { SimulationController } from '../lib/simulation-client';
import {
  fringeSpacing,
  sampleInterferencePosition,
  sampleWhichWayPosition,
  screenInterferenceIntensity,
  whichWayIntensity,
  type DoubleSlitParams,
  type Slit,
} from '../physics/double-slit';

const TAU = Math.PI * 2;
const MICROMETRE = 1e-6;
const PICOMETRE = 1e-12;
const HALF_SCREEN_M =
  DOUBLE_SLIT_CONFIG.screenHalfHeightUm * MICROMETRE;
const MAX_HITS = 4000;
const FRAME_INTERVAL = 1000 / 60;
const CLASSICAL_SPAWN_RATE = 32;
const CLASSICAL_TRAVEL_SECONDS = 1.1;
const QUANTUM_SPAWN_RATE = 24;
const QUANTUM_TRAVEL_SECONDS = 0.62;
const WHICH_WAY_SPAWN_RATE = 8;
const CLASSICAL_SPLIT = 0.42;
const DETECTOR_FLASH_SECONDS = 0.16;

const MODE_ARIA: Record<DoubleSlitMode, string> = {
  classical:
    'Classical particles pass through one slit at a time and collect in two separate bands on the detector screen.',
  wave: 'A continuous wave passes through both slits, creating overlapping circular wavefronts and an interference intensity curve.',
  quantum:
    'Single quantum particles arrive one at a time as discrete dots that build up an interference pattern on the detector screen.',
  'which-way':
    'Active which-path detectors at the slits flash as each particle passes, recording its path; interference disappears and two classical bands form.',
};

export interface DoubleSlitStageParams {
  slitDistanceUm: number;
  wavelengthPm: number;
}

export interface DoubleSlitStats {
  mode: DoubleSlitMode;
  hits: number;
}

export interface DoubleSlitStageOptions extends Partial<DoubleSlitStageParams> {
  onStats?: (stats: DoubleSlitStats) => void;
}

export interface DoubleSlitStageHandle {
  setSlitDistanceUm(value: number): void;
  setWavelengthPm(value: number): void;
  getSlitDistanceUm(): number;
  getWavelengthPm(): number;
  destroy(): void;
}

interface Palette {
  bg: string;
  surface: string;
  border: string;
  borderStrong: string;
  textSecondary: string;
  muted: string;
  accent: string;
  surfaceRaised: string;
  fontSans: string;
}

interface Hit {
  yM: number;
  jitter: number;
}

interface ClassicalParticle {
  targetYM: number;
  t: number;
  travel: number;
  slit: Slit;
  jitter: number;
  recorded: boolean;
}

interface QuantumParticle {
  targetYM: number;
  t: number;
  travel: number;
  jitter: number;
}

type AnyParticle = ClassicalParticle | QuantumParticle;

interface Scene {
  sourceX: number;
  barrierX: number;
  detectorLeft: number;
  detectorWidth: number;
  curveBaseX: number;
  curveReach: number;
  top: number;
  bottom: number;
  centerY: number;
  halfHeightPx: number;
  labelY: number;
  slitGapPx: number;
}

interface DetectorModule {
  slitY: number;
  x: number;
  y: number;
  width: number;
  height: number;
  lensX: number;
  lensY: number;
  lensR: number;
  flashKey: 'upper' | 'lower';
  letter: 'A' | 'B';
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

function noopHandle(options: DoubleSlitStageOptions): DoubleSlitStageHandle {
  const fallbackD = quantize(
    options.slitDistanceUm ?? DOUBLE_SLIT_CONFIG.slitDistance.defaultUm,
    DOUBLE_SLIT_CONFIG.slitDistance.minUm,
    DOUBLE_SLIT_CONFIG.slitDistance.maxUm,
    DOUBLE_SLIT_CONFIG.slitDistance.stepUm,
    DOUBLE_SLIT_CONFIG.slitDistance.defaultUm,
  );
  const fallbackLambda = quantize(
    options.wavelengthPm ?? DOUBLE_SLIT_CONFIG.wavelength.defaultPm,
    DOUBLE_SLIT_CONFIG.wavelength.minPm,
    DOUBLE_SLIT_CONFIG.wavelength.maxPm,
    DOUBLE_SLIT_CONFIG.wavelength.stepPm,
    DOUBLE_SLIT_CONFIG.wavelength.defaultPm,
  );
  return {
    setSlitDistanceUm() {},
    setWavelengthPm() {},
    getSlitDistanceUm: () => fallbackD,
    getWavelengthPm: () => fallbackLambda,
    destroy() {},
  };
}

/**
 * Canvas renderer for the double-slit lesson. Physics comes from
 * src/physics/double-slit.ts; this file only maps model positions to pixels
 * and runs the animation loop.
 */
export function mountDoubleSlitStage(
  canvas: HTMLCanvasElement,
  controller: SimulationController,
  options: DoubleSlitStageOptions = {},
): DoubleSlitStageHandle {
  const maybeContext = canvas.getContext('2d', { alpha: false });
  if (!maybeContext) return noopHandle(options);
  const ctx: CanvasRenderingContext2D = maybeContext;

  const hitLayer = document.createElement('canvas');
  const maybeHitCtx = hitLayer.getContext('2d');
  if (!maybeHitCtx) return noopHandle(options);
  const hitCtx: CanvasRenderingContext2D = maybeHitCtx;

  const styles = getComputedStyle(canvas);
  const accent = styles.getPropertyValue('--color-accent').trim();
  const bg = styles.getPropertyValue('--color-bg').trim();
  if (!accent || !bg) return noopHandle(options);

  const palette: Palette = {
    bg,
    surface: styles.getPropertyValue('--color-surface').trim() || bg,
    border: styles.getPropertyValue('--color-border').trim() || accent,
    borderStrong:
      styles.getPropertyValue('--color-border-strong').trim() || accent,
    textSecondary:
      styles.getPropertyValue('--color-text-secondary').trim() || accent,
    muted: styles.getPropertyValue('--color-muted').trim() || accent,
    accent,
    surfaceRaised:
      styles.getPropertyValue('--color-surface-raised').trim() || accent,
    fontSans: styles.fontFamily || 'system-ui, sans-serif',
  };

  let state = controller.engine.state as DoubleSlitState;
  let controls = controller.getControls();
  let lastResetToken = controls.resetToken;

  let slitDistanceUm = quantize(
    controls.params.d ?? options.slitDistanceUm ?? DOUBLE_SLIT_CONFIG.slitDistance.defaultUm,
    DOUBLE_SLIT_CONFIG.slitDistance.minUm,
    DOUBLE_SLIT_CONFIG.slitDistance.maxUm,
    DOUBLE_SLIT_CONFIG.slitDistance.stepUm,
    DOUBLE_SLIT_CONFIG.slitDistance.defaultUm,
  );
  let wavelengthPm = quantize(
    controls.params.lambda ?? options.wavelengthPm ?? DOUBLE_SLIT_CONFIG.wavelength.defaultPm,
    DOUBLE_SLIT_CONFIG.wavelength.minPm,
    DOUBLE_SLIT_CONFIG.wavelength.maxPm,
    DOUBLE_SLIT_CONFIG.wavelength.stepPm,
    DOUBLE_SLIT_CONFIG.wavelength.defaultPm,
  );
  const readout = canvas
    .closest<HTMLElement>('[data-simulation]')
    ?.querySelector<HTMLElement>('[data-slit-readout]');

  let width = 1;
  let height = 1;
  let dpr = 1;
  let scene: Scene = computeScene();
  let waveTime = 0;
  let detectorFlash = { upper: -Infinity, lower: -Infinity };
  let lastRecord: { key: 'upper' | 'lower'; at: number } | null = null;
  let spawnAccumulator = 0;
  let hits: Hit[] = [];
  let particles: AnyParticle[] = [];
  let rafId = 0;
  let running = false;
  let lastFrame = 0;
  let nextFrameAt = 0;
  let visible = true;

  const rng = Math.random;

  function computeScene(): Scene {
    const top = height * 0.085;
    const bottom = height * 0.845;
    const centerY = (top + bottom) / 2;
    const halfHeightPx = (bottom - top) / 2;
    const sourceX = width * 0.09;
    const barrierX = width * 0.34;
    const detectorLeft = width * 0.74;
    const detectorWidth = Math.max(16, Math.min(52, width * 0.055));
    const curveBaseX = detectorLeft + detectorWidth + 4;
    const available = Math.max(18, width - curveBaseX - width * 0.025);
    const curveReach = Math.min(available, Math.max(30, width * 0.14));
    return {
      sourceX,
      barrierX,
      detectorLeft,
      detectorWidth,
      curveBaseX,
      curveReach,
      top,
      bottom,
      centerY,
      halfHeightPx,
      labelY: Math.min(
        height - 12,
        bottom + Math.max(13, height * 0.045),
      ),
      slitGapPx: Math.max(4, Math.min(7, height * 0.014)),
    };
  }

  function currentParams(): DoubleSlitParams {
    return {
      slitDistance: slitDistanceUm * MICROMETRE,
      wavelength: wavelengthPm * PICOMETRE,
      screenDistance: DOUBLE_SLIT_CONFIG.screenDistanceM,
    };
  }

  function mapY(yM: number): number {
    return scene.centerY + (yM / HALF_SCREEN_M) * scene.halfHeightPx;
  }

  function emitStats(): void {
    options.onStats?.({ mode: state.mode, hits: hits.length });
  }

  function syncAria(): void {
    canvas.setAttribute('aria-label', MODE_ARIA[state.mode]);
  }

  function updateReadout(): void {
    if (!readout) return;
    const spacing = fringeSpacing(
      DOUBLE_SLIT_CONFIG.screenDistanceM,
      wavelengthPm * PICOMETRE,
      slitDistanceUm * MICROMETRE,
    );
    readout.textContent = `Fringe spacing Δy = ${(spacing * 1e6).toFixed(2)} µm`;
  }

  function clearHitLayer(): void {
    hitCtx.setTransform(1, 0, 0, 1, 0, 0);
    hitCtx.clearRect(0, 0, hitLayer.width, hitLayer.height);
    hitCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hitCtx.globalAlpha = 1;
  }

  function hitRadius(): number {
    return width < 500 ? 1.45 : 1.7;
  }

  function hitX(hit: Hit): number {
    const inset = Math.min(5, scene.detectorWidth * 0.2);
    return (
      scene.detectorLeft +
      inset +
      hit.jitter * Math.max(1, scene.detectorWidth - inset * 2)
    );
  }

  function redrawHitLayer(): void {
    clearHitLayer();
    if (hits.length === 0) return;
    const radius = hitRadius();
    hitCtx.fillStyle = palette.accent;
    hitCtx.globalAlpha = 0.78;
    hitCtx.beginPath();
    for (const hit of hits) {
      const x = hitX(hit);
      const y = mapY(hit.yM);
      hitCtx.moveTo(x + radius, y);
      hitCtx.arc(x, y, radius, 0, TAU);
    }
    hitCtx.fill();
    hitCtx.globalAlpha = 1;
  }

  function addHit(yM: number): void {
    if (hits.length >= MAX_HITS) return;
    const hit: Hit = { yM, jitter: rng() };
    hits.push(hit);
    const x = hitX(hit);
    const y = mapY(hit.yM);
    const radius = hitRadius();
    hitCtx.fillStyle = palette.accent;
    hitCtx.globalAlpha = 0.78;
    hitCtx.beginPath();
    hitCtx.arc(x, y, radius, 0, TAU);
    hitCtx.fill();
    hitCtx.globalAlpha = 1;
    emitStats();
  }

  function clearRun(): void {
    hits = [];
    particles = [];
    spawnAccumulator = 0;
    waveTime = 0;
    detectorFlash = { upper: -Infinity, lower: -Infinity };
    lastRecord = null;
    clearHitLayer();
    emitStats();
  }

  function spawnClassicalParticle(params: DoubleSlitParams): void {
    const slit: Slit = rng() < 0.5 ? -1 : 1;
    const targetYM = sampleWhichWayPosition(
      rng,
      HALF_SCREEN_M,
      params.slitDistance,
      slit,
    );
    particles.push({
      targetYM,
      t: 0,
      travel: CLASSICAL_TRAVEL_SECONDS,
      slit,
      jitter: rng(),
      recorded: false,
    });
  }

  function spawnQuantumParticle(params: DoubleSlitParams): void {
    const targetYM = sampleInterferencePosition(rng, HALF_SCREEN_M, params);
    particles.push({
      targetYM,
      t: 0,
      travel: QUANTUM_TRAVEL_SECONDS,
      jitter: rng(),
    });
  }

  function updateParticles(dt: number, params: DoubleSlitParams): void {
    const isQuantum = state.mode === 'quantum';
    const rate = isQuantum
      ? QUANTUM_SPAWN_RATE
      : state.mode === 'which-way'
        ? WHICH_WAY_SPAWN_RATE
        : CLASSICAL_SPAWN_RATE;
    const maxParticles = isQuantum ? 120 : 180;
    spawnAccumulator += dt * rate;
    while (spawnAccumulator >= 1 && particles.length < maxParticles) {
      spawnAccumulator -= 1;
      if (isQuantum) spawnQuantumParticle(params);
      else spawnClassicalParticle(params);
    }
    if (particles.length >= maxParticles) {
      spawnAccumulator = Math.min(spawnAccumulator, 1);
    }

    for (let index = particles.length - 1; index >= 0; index -= 1) {
      const particle = particles[index]!;
      particle.t += dt / particle.travel;
      if (
        state.mode === 'which-way' &&
        'slit' in particle &&
        !particle.recorded &&
        particle.t >= CLASSICAL_SPLIT
      ) {
        particle.recorded = true;
        if (particle.slit < 0) {
          detectorFlash.upper = waveTime;
          lastRecord = { key: 'upper', at: waveTime };
        } else {
          detectorFlash.lower = waveTime;
          lastRecord = { key: 'lower', at: waveTime };
        }
      }
      if (particle.t >= 1) {
        addHit(particle.targetYM);
        particles[index] = particles[particles.length - 1]!;
        particles.pop();
      }
    }
  }

  function update(dt: number): void {
    waveTime += dt;
    if (state.mode === 'wave') return;
    updateParticles(dt, currentParams());
  }

  function detectorModules(params: DoubleSlitParams): DetectorModule[] {
    const compact = width < 430;
    const moduleWidth = compact ? 15 : 19;
    const moduleHeight = compact ? 18 : 22;
    const lensR = compact ? 3.1 : 3.9;
    const x = scene.barrierX + (compact ? 6 : 8);
    const upperY = mapY(-params.slitDistance / 2);
    const lowerY = mapY(params.slitDistance / 2);
    const make = (
      slitY: number,
      flashKey: DetectorModule['flashKey'],
      letter: DetectorModule['letter'],
    ): DetectorModule => ({
      slitY,
      x,
      y: slitY - moduleHeight / 2,
      width: moduleWidth,
      height: moduleHeight,
      lensX: x + moduleWidth / 2,
      lensY: slitY,
      lensR,
      flashKey,
      letter,
    });
    return [make(upperY, 'upper', 'A'), make(lowerY, 'lower', 'B')];
  }

  function roundedRectPath(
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

  function drawDetectorHardware(params: DoubleSlitParams): void {
    const compact = width < 430;
    for (const module of detectorModules(params)) {
      ctx.save();
      // Mount bracket from the barrier to the sensor housing.
      ctx.strokeStyle = palette.borderStrong;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(scene.barrierX, module.lensY);
      ctx.lineTo(module.x, module.lensY);
      ctx.stroke();

      // Sensor housing.
      roundedRectPath(
        module.x,
        module.y,
        module.width,
        module.height,
        3.5,
      );
      ctx.fillStyle = palette.surfaceRaised;
      ctx.fill();
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Stylized sensor eye / lens.
      ctx.beginPath();
      ctx.ellipse(
        module.lensX,
        module.lensY,
        module.lensR,
        module.lensR * 0.72,
        0,
        0,
        TAU,
      );
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(
        module.lensX,
        module.lensY,
        Math.max(1.2, module.lensR * 0.36),
        0,
        TAU,
      );
      ctx.fillStyle = palette.accent;
      ctx.fill();

      // Path label beside the unit.
      ctx.font = `600 ${compact ? 8 : 9}px ${palette.fontSans}`;
      ctx.fillStyle = palette.textSecondary;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(module.letter, module.x + module.width + 4, module.lensY);
      ctx.restore();
    }
  }

  function drawDetectorEffects(params: DoubleSlitParams): void {
    const modules = detectorModules(params);
    const gap = scene.slitGapPx;
    const beamPulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(waveTime * 5.5));

    for (const module of modules) {
      ctx.save();
      ctx.strokeStyle = palette.accent;
      ctx.lineCap = 'round';

      // Active detection beam across the open slit aperture.
      const beamTop = module.slitY - gap - 1;
      const beamBottom = module.slitY + gap + 1;
      ctx.globalAlpha = 0.14 + 0.12 * beamPulse;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(scene.barrierX, beamTop);
      ctx.lineTo(scene.barrierX, beamBottom);
      ctx.stroke();

      ctx.globalAlpha = 0.55 + 0.35 * beamPulse;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(scene.barrierX, beamTop);
      ctx.lineTo(scene.barrierX, beamBottom);
      ctx.stroke();

      // Pulsing optical sensor ring.
      const ringPhase =
        (waveTime * 0.85 + (module.letter === 'B' ? 0.5 : 0)) % 1;
      ctx.globalAlpha = (1 - ringPhase) * 0.32;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(
        module.lensX,
        module.lensY,
        module.lensR + 3 + ringPhase * 7,
        0,
        TAU,
      );
      ctx.stroke();

      // Brief optical flash when a particle is recorded at this slit.
      const flashStart =
        module.flashKey === 'upper'
          ? detectorFlash.upper
          : detectorFlash.lower;
      const age = waveTime - flashStart;
      if (age >= 0 && age < DETECTOR_FLASH_SECONDS) {
        const progress = age / DETECTOR_FLASH_SECONDS;
        const fade = 1 - progress;

        ctx.globalAlpha = fade * 0.9;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.arc(
          module.lensX,
          module.lensY,
          module.lensR + 3 + progress * 13,
          0,
          TAU,
        );
        ctx.stroke();

        ctx.fillStyle = palette.accent;
        ctx.globalAlpha = fade * 0.32;
        ctx.beginPath();
        ctx.arc(module.lensX, module.lensY, module.lensR + 4.5, 0, TAU);
        ctx.fill();

        ctx.globalAlpha = fade;
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.moveTo(scene.barrierX, beamTop - 1);
        ctx.lineTo(scene.barrierX, beamBottom + 1);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(
          module.lensX,
          module.lensY,
          Math.max(1.6, module.lensR * 0.45),
          0,
          TAU,
        );
        ctx.fill();

      }
      ctx.restore();
    }
  }

  function drawApparatusLabels(): void {
    const compact = width < 680;
    const fontSize = width < 430 ? 8 : 9;
    const lineGap = fontSize + 2.5;
    const firstLineY = scene.labelY;
    const headerSize = width < 430 ? 8 : 9;

    ctx.save();
    ctx.fillStyle = palette.muted;
    ctx.font = `500 ${fontSize}px ${palette.fontSans}`;
    ctx.textBaseline = 'middle';

    if (!compact) {
      ctx.textAlign = 'center';
      ctx.fillText('Electron / Photon Emitter', scene.sourceX, firstLineY);
      ctx.fillText('Double-slit Barrier', scene.barrierX, firstLineY);
      ctx.fillText(
        'Detection Screen',
        scene.detectorLeft + scene.detectorWidth / 2,
        firstLineY,
      );
    } else {
      const sourceX = Math.max(5, scene.sourceX - (width < 430 ? 13 : 20));
      ctx.textAlign = 'left';
      ctx.fillText('Electron /', sourceX, firstLineY);
      ctx.fillText('Photon Emitter', sourceX, firstLineY + lineGap);

      ctx.textAlign = 'center';
      ctx.fillText('Double-slit', scene.barrierX, firstLineY);
      ctx.fillText('Barrier', scene.barrierX, firstLineY + lineGap);
      ctx.fillText(
        'Detection',
        scene.detectorLeft + scene.detectorWidth / 2,
        firstLineY,
      );
      ctx.fillText(
        'Screen',
        scene.detectorLeft + scene.detectorWidth / 2,
        firstLineY + lineGap,
      );
    }

    // Hit distribution graph header.
    ctx.font = `600 ${headerSize}px ${palette.fontSans}`;
    ctx.fillStyle = palette.textSecondary;
    ctx.textAlign = 'right';
    const headerY = Math.max(headerSize / 2 + 1, scene.top - 7);
    ctx.fillText('Hit Distribution P(y)', width - 8, headerY);

    // Detector active state and the most recent path registration.
    if (state.detectorOn) {
      const pulse = 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(waveTime * 6));
      ctx.fillStyle = palette.accent;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(12, headerY, 2.6, 0, TAU);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillText('DETECTOR ACTIVE', 19, headerY);
      const statusWidth = ctx.measureText('DETECTOR ACTIVE').width;

      const recordAge = lastRecord ? waveTime - lastRecord.at : Infinity;
      if (lastRecord && recordAge >= 0 && recordAge < DETECTOR_FLASH_SECONDS) {
        const fade = 1 - recordAge / DETECTOR_FLASH_SECONDS;
        const letter = lastRecord.key === 'upper' ? 'A' : 'B';
        ctx.globalAlpha = Math.min(1, fade * 1.4);
        ctx.fillText(`${letter} RECORDED`, 19 + statusWidth + 8, headerY);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawStructure(): void {
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, width, height);

    const params = currentParams();
    const slitUpperY = mapY(-params.slitDistance / 2);
    const slitLowerY = mapY(params.slitDistance / 2);
    const gap = scene.slitGapPx;

    // Detector strip and its outline.
    ctx.fillStyle = palette.surface;
    ctx.fillRect(
      scene.detectorLeft,
      scene.top,
      scene.detectorWidth,
      scene.bottom - scene.top,
    );
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(
      scene.detectorLeft + 0.5,
      scene.top + 0.5,
      scene.detectorWidth - 1,
      scene.bottom - scene.top - 1,
    );

    // Intensity curve baseline.
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(scene.curveBaseX + 0.5, scene.top);
    ctx.lineTo(scene.curveBaseX + 0.5, scene.bottom);
    ctx.stroke();
    ctx.restore();

    // Barrier with two open slits.
    ctx.strokeStyle = palette.borderStrong;
    ctx.lineWidth = 3;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(scene.barrierX, scene.top);
    ctx.lineTo(scene.barrierX, Math.max(scene.top, slitUpperY - gap));
    ctx.moveTo(scene.barrierX, Math.min(scene.bottom, slitUpperY + gap));
    ctx.lineTo(scene.barrierX, Math.max(scene.top, slitLowerY - gap));
    ctx.moveTo(scene.barrierX, Math.min(scene.bottom, slitLowerY + gap));
    ctx.lineTo(scene.barrierX, scene.bottom);
    ctx.stroke();

    // Source marker.
    ctx.save();
    ctx.strokeStyle = palette.textSecondary;
    ctx.fillStyle = palette.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(scene.sourceX, scene.centerY, 6, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(scene.sourceX, scene.centerY, 2.2, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Physical which-way detector units mounted at the two slits.
    if (state.detectorOn) drawDetectorHardware(params);
  }

  function drawWave(): void {
    const params = currentParams();
    const visualSpacing = Math.max(
      12,
      Math.min(36, wavelengthPm * 0.36),
    );
    const sourcePhase = (waveTime * 46) % visualSpacing;
    const secondaryPhase = (waveTime * 40) % visualSpacing;

    // Source wavefronts, clipped to the region left of the barrier.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, scene.top, scene.barrierX, scene.bottom - scene.top);
    ctx.clip();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    const maxSourceRadius =
      Math.hypot(scene.barrierX - scene.sourceX, height / 2) + 8;
    for (let r = sourcePhase + 5; r <= maxSourceRadius; r += visualSpacing) {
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

    // Secondary circular waves from the two slits, clipped to the chamber.
    ctx.save();
    ctx.beginPath();
    ctx.rect(
      scene.barrierX,
      scene.top,
      scene.detectorLeft - scene.barrierX,
      scene.bottom - scene.top,
    );
    ctx.clip();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 1.3;
    ctx.globalAlpha = 0.26;

    const slitUpperY = mapY(-params.slitDistance / 2);
    const slitLowerY = mapY(params.slitDistance / 2);
    const chamberWidth = scene.detectorLeft - scene.barrierX;
    const maxRadius =
      Math.hypot(
        chamberWidth,
        Math.max(scene.centerY, height - scene.centerY),
      ) + 10;

    for (const slitY of [slitUpperY, slitLowerY]) {
      ctx.beginPath();
      for (let r = secondaryPhase + 5; r <= maxRadius; r += visualSpacing) {
        ctx.moveTo(scene.barrierX, slitY - r);
        ctx.arc(scene.barrierX, slitY, r, -Math.PI / 2, Math.PI / 2);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawClassicalParticle(particle: ClassicalParticle, params: DoubleSlitParams): void {
    const slitYM = (particle.slit * params.slitDistance) / 2;
    const endX = scene.detectorLeft + scene.detectorWidth * 0.5;
    let x: number;
    let yM: number;
    if (particle.t < CLASSICAL_SPLIT) {
      const u = particle.t / CLASSICAL_SPLIT;
      x = lerp(scene.sourceX, scene.barrierX, u);
      yM = lerp(0, slitYM, u);
    } else {
      const u = (particle.t - CLASSICAL_SPLIT) / (1 - CLASSICAL_SPLIT);
      x = lerp(scene.barrierX, endX, u);
      yM = lerp(slitYM, particle.targetYM, u);
    }
    const y = mapY(yM);

    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.arc(x, y, 2.1, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawQuantumParticle(particle: QuantumParticle, params: DoubleSlitParams): void {
    const endX = scene.detectorLeft + scene.detectorWidth * 0.5;
    const split = 0.36;
    const slitYPositions = [
      -params.slitDistance / 2,
      params.slitDistance / 2,
    ];

    ctx.fillStyle = palette.accent;
    for (const slitYM of slitYPositions) {
      let x: number;
      let yM: number;
      if (particle.t < split) {
        const u = particle.t / split;
        x = lerp(scene.sourceX, scene.barrierX, u);
        yM = lerp(0, slitYM, u);
      } else {
        const u = (particle.t - split) / (1 - split);
        x = lerp(scene.barrierX, endX, u);
        yM = lerp(slitYM, particle.targetYM, u);
      }
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      ctx.arc(x, mapY(yM), 1.7, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawParticles(): void {
    const params = currentParams();
    ctx.fillStyle = palette.accent;
    if (state.mode === 'quantum') {
      for (const particle of particles as QuantumParticle[]) {
        drawQuantumParticle(particle, params);
      }
      return;
    }
    for (const particle of particles as ClassicalParticle[]) {
      drawClassicalParticle(particle, params);
    }
  }

  function drawCurve(): void {
    const params = currentParams();
    const isWave = state.mode === 'wave';
    const isQuantum = state.mode === 'quantum';
    const baseX = scene.curveBaseX;
    const radius = scene.curveReach;

    const intensityAt = (yM: number): number => {
      if (state.mode === 'classical' || state.mode === 'which-way') {
        return Math.min(1, whichWayIntensity(yM, params.slitDistance) * 2);
      }
      return screenInterferenceIntensity(yM, params);
    };

    const fillAlpha = isQuantum ? 0 : isWave ? 0.13 : 0.1;
    const strokeAlpha = isQuantum ? 0.32 : 0.9;
    const lineWidth = isQuantum ? 1.3 : 1.9;

    ctx.beginPath();
    ctx.moveTo(baseX, scene.top);
    const step = 1;
    for (let py = scene.top; py <= scene.bottom; py += step) {
      const yM = ((py - scene.centerY) / scene.halfHeightPx) * HALF_SCREEN_M;
      const intensity = Math.min(1, Math.max(0, intensityAt(yM)));
      ctx.lineTo(baseX + intensity * radius, py);
    }
    ctx.save();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = lineWidth;
    ctx.globalAlpha = strokeAlpha;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    if (fillAlpha > 0) {
      ctx.lineTo(baseX, scene.bottom);
      ctx.closePath();
      ctx.save();
      ctx.fillStyle = palette.accent;
      ctx.globalAlpha = fillAlpha;
      ctx.fill();
      ctx.restore();
    }
  }

  function draw(): void {
    scene = computeScene();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    drawStructure();

    // Detector hits sit on their own bitmap layer for cheap accumulation.
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(hitLayer, 0, 0);
    ctx.restore();

    if (state.mode === 'wave') drawWave();
    else drawParticles();
    if (state.detectorOn) drawDetectorEffects(currentParams());
    drawCurve();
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
    update(dt * controls.speed);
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

  function setParams(nextD: number, nextLambda: number): void {
    if (nextD === slitDistanceUm && nextLambda === wavelengthPm) return;
    slitDistanceUm = nextD;
    wavelengthPm = nextLambda;
    clearRun();
    updateReadout();
    draw();
  }

  updateReadout();
  resize();
  syncAria();

  const unsubscribeEngine = controller.engine.subscribe((change) => {
    state = change.state as DoubleSlitState;
    syncAria();
    clearRun();
    draw();
  });

  const unsubscribeControls = controller.subscribeControls((next) => {
    const reset = next.resetToken !== lastResetToken;
    lastResetToken = next.resetToken;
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
    if (nextD !== slitDistanceUm || nextLambda !== wavelengthPm) {
      slitDistanceUm = nextD;
      wavelengthPm = nextLambda;
      clearRun();
      updateReadout();
      draw();
    }

    if (reset) {
      clearRun();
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
    setSlitDistanceUm(value: number) {
      const next = quantize(
        value,
        DOUBLE_SLIT_CONFIG.slitDistance.minUm,
        DOUBLE_SLIT_CONFIG.slitDistance.maxUm,
        DOUBLE_SLIT_CONFIG.slitDistance.stepUm,
        slitDistanceUm,
      );
      setParams(next, wavelengthPm);
    },
    setWavelengthPm(value: number) {
      const next = quantize(
        value,
        DOUBLE_SLIT_CONFIG.wavelength.minPm,
        DOUBLE_SLIT_CONFIG.wavelength.maxPm,
        DOUBLE_SLIT_CONFIG.wavelength.stepPm,
        wavelengthPm,
      );
      setParams(slitDistanceUm, next);
    },
    getSlitDistanceUm: () => slitDistanceUm,
    getWavelengthPm: () => wavelengthPm,
    destroy() {
      stop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unsubscribeEngine();
      unsubscribeControls();
    },
  };
}
