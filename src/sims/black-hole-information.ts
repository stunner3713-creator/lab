import type {
  BlackHoleInformationControlState,
  BlackHoleInformationController,
} from '../lib/black-hole-information-client';
import {
  DEFAULT_RUN_STATE,
  type BlackHoleInformationRunState,
  type InformationModel,
} from '../lib/black-hole-information-state';
import {
  PAGE_TIME,
  hawkingRadiationEntropyRelative,
  massFraction,
  pageCurveRelative,
  radiationEntropyRelative,
  temperatureRelative,
} from '../physics/black-hole-information';
import {
  BLACK_HOLE_SCENE_FRAGMENT_SHADER,
  BLUR_FRAGMENT_SHADER,
  BRIGHT_EXTRACT_FRAGMENT_SHADER,
  COMPOSITE_FRAGMENT_SHADER,
  FULLSCREEN_VERTEX_SHADER,
} from './black-hole-information-shaders';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const MAX_PARTICLES_DESKTOP = 72;
const MAX_PARTICLES_COMPACT = 40;
const MAX_STEPS_DESKTOP = 80;
const MAX_STEPS_COMPACT = 52;
const COMPACT_WIDTH = 800;
const COMPACT_ASPECT = 2.06;
const TAN_HALF_FOV = 0.55;
const CAM_BASE_DIST = 10;
const CAM_DIST_EXP = 0.42;
const INITIAL_AZIMUTH = 0.62;
const ZOOM_MIN = 0.65;
const ZOOM_MAX = 1.6;
const ORBIT_SENSITIVITY = 0.006;
const TILT_SENSITIVITY = 0.26;
const NOISE_TEXTURE_SIZE = 128;
const BLOOM_THRESHOLD = 0.58;
const BLOOM_STRENGTH = 0.78;

interface Palette {
  viewport: string;
  surface: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  muted: string;
  accent: string;
  cyan: string;
  fontMono: string;
  viewportRgb: [number, number, number];
  accentRgb: [number, number, number];
  cyanRgb: [number, number, number];
  textRgb: [number, number, number];
}

interface Particle {
  angle: number;
  radius: number;
  speed: number;
  age: number;
  life: number;
  size: number;
  drift: number;
}

interface ChartPanel {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ChartGeometry {
  panel: ChartPanel;
  plot: ChartPanel;
  headerY: number;
  legendY: number;
  dividerY: number;
  stackedLegend: boolean;
  compact: boolean;
}

interface RenderTarget {
  fbo: WebGLFramebuffer;
  texture: WebGLTexture;
  width: number;
  height: number;
}

interface SceneUniforms {
  res: WebGLUniformLocation | null;
  time: WebGLUniformLocation | null;
  mass: WebGLUniformLocation | null;
  tilt: WebGLUniformLocation | null;
  azimuth: WebGLUniformLocation | null;
  camDist: WebGLUniformLocation | null;
  centerX: WebGLUniformLocation | null;
  centerY: WebGLUniformLocation | null;
  steps: WebGLUniformLocation | null;
  noise: WebGLUniformLocation | null;
  viewport: WebGLUniformLocation | null;
  accent: WebGLUniformLocation | null;
  cyan: WebGLUniformLocation | null;
  text: WebGLUniformLocation | null;
}

interface BrightUniforms {
  scene: WebGLUniformLocation | null;
  texel: WebGLUniformLocation | null;
  threshold: WebGLUniformLocation | null;
}

interface BlurUniforms {
  source: WebGLUniformLocation | null;
  dir: WebGLUniformLocation | null;
}

interface CompositeUniforms {
  scene: WebGLUniformLocation | null;
  bloom: WebGLUniformLocation | null;
  bloomStrength: WebGLUniformLocation | null;
}

export interface BlackHoleInformationStageHandle {
  destroy(): void;
  refresh(): void;
}

interface StepsPointerState {
  x: number;
  y: number;
}

type DragMode = 'none' | 'orbit' | 'scrub' | 'pinch';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function cameraDistance(mass: number, zoom = 1): number {
  return (CAM_BASE_DIST * Math.pow(Math.max(mass, 0.08), CAM_DIST_EXP)) / zoom;
}

function shadowRadiusPx(mass: number, height: number, zoom = 1): number {
  if (mass <= 0) return 0;
  const distance = cameraDistance(mass, zoom);
  return ((1.5 * Math.sqrt(3) * mass) / (distance * TAN_HALF_FOV)) * (height / 2);
}

function noopHandle(): BlackHoleInformationStageHandle {
  return { destroy() {}, refresh() {} };
}

function parseColor(value: string): [number, number, number] | null {
  const input = value.trim().toLowerCase();
  if (input.startsWith('#')) {
    const hex = input.slice(1);
    if (hex.length === 3) {
      const r = Number.parseInt(hex[0]! + hex[0]!, 16);
      const g = Number.parseInt(hex[1]! + hex[1]!, 16);
      const b = Number.parseInt(hex[2]! + hex[2]!, 16);
      if ([r, g, b].every(Number.isFinite)) return [r / 255, g / 255, b / 255];
    }
    if (hex.length >= 6) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      if ([r, g, b].every(Number.isFinite)) return [r / 255, g / 255, b / 255];
    }
    return null;
  }
  const match = input.match(/rgba?\(([^)]+)\)/);
  if (match) {
    const parts = match[1]!.split(',').map((part) => Number.parseFloat(part));
    if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
      return [parts[0]! / 255, parts[1]! / 255, parts[2]! / 255];
    }
  }
  return null;
}

function readPalette(canvas: HTMLCanvasElement): Palette | null {
  const styles = getComputedStyle(canvas);
  const token = (name: string) => styles.getPropertyValue(name).trim();
  const viewport = token('--color-viewport');
  const surface = token('--color-surface');
  const border = token('--color-border');
  const borderStrong = token('--color-border-strong');
  const text = token('--color-text');
  const textSecondary = token('--color-text-secondary');
  const muted = token('--color-muted');
  const accent = token('--color-accent');
  const cyan = token('--color-phosphor-cyan');
  if (!viewport || !surface || !text || !accent || !cyan) return null;
  const viewportRgb = parseColor(viewport);
  const accentRgb = parseColor(accent);
  const cyanRgb = parseColor(cyan);
  const textRgb = parseColor(text);
  if (!viewportRgb || !accentRgb || !cyanRgb || !textRgb) return null;
  return {
    viewport,
    surface,
    border: border || borderStrong,
    borderStrong: borderStrong || border,
    text,
    textSecondary: textSecondary || text,
    muted: muted || textSecondary,
    accent,
    cyan,
    fontMono:
      token('--font-mono') || 'ui-monospace, SFMono-Regular, Menlo, monospace',
    viewportRgb,
    accentRgb,
    cyanRgb,
    textRgb,
  };
}

function hash01(n: number): number {
  const value = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function hash2d(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 144665);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

/** Deterministic tileable multi-channel value-noise FBM texture for the disk and sky. */
function buildNoiseTextureData(size: number): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const frequencies: readonly (readonly [number, number, number])[] = [
    [8, 16, 32],
    [6, 12, 24],
    [10, 20, 40],
    [4, 8, 16],
  ];
  const amplitudes = [0.55, 0.28, 0.17] as const;

  const sample = (x: number, y: number, channel: number): number => {
    const freqSet = frequencies[channel]!;
    let value = 0;
    for (let octave = 0; octave < 3; octave += 1) {
      const f = freqSet[octave]!;
      const gx = (x / size) * f;
      const gy = (y / size) * f;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const tx = gx - x0;
      const ty = gy - y0;
      const sx = tx * tx * (3 - 2 * tx);
      const sy = ty * ty * (3 - 2 * ty);
      const xa = ((x0 % f) + f) % f;
      const ya = ((y0 % f) + f) % f;
      const xb = (x0 + 1) % f;
      const yb = (y0 + 1) % f;
      const seed = channel * 17 + octave * 31 + 3;
      const a = hash2d(xa, ya, seed);
      const b = hash2d(xb, ya, seed);
      const c = hash2d(xa, yb, seed);
      const d = hash2d(xb, yb, seed);
      const top = a * (1 - sx) + b * sx;
      const bottom = c * (1 - sx) + d * sx;
      value += amplitudes[octave]! * (top * (1 - sy) + bottom * sy);
    }
    return clamp((value - 0.5) * 1.45 + 0.5, 0, 1);
  };

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const offset = (y * size + x) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        data[offset + channel] = Math.round(sample(x, y, channel) * 255);
      }
    }
  }
  return data;
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Black-hole shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function linkProgram(
  gl: WebGL2RenderingContext,
  fragmentSource: string,
): WebGLProgram | null {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, FULLSCREEN_VERTEX_SHADER);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertex || !fragment) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('Black-hole program link error:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function createRenderTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  useFloat: boolean,
): RenderTarget | null {
  const texture = gl.createTexture();
  const fbo = gl.createFramebuffer();
  if (!texture || !fbo) {
    if (texture) gl.deleteTexture(texture);
    if (fbo) gl.deleteFramebuffer(fbo);
    return null;
  }
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    useFloat ? gl.RGBA16F : gl.RGBA8,
    width,
    height,
    0,
    gl.RGBA,
    useFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
    null,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    texture,
    0,
  );
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(texture);
    return null;
  }
  return { fbo, texture, width, height };
}

function deleteRenderTarget(gl: WebGL2RenderingContext, target: RenderTarget | null): void {
  if (!target) return;
  gl.deleteFramebuffer(target.fbo);
  gl.deleteTexture(target.texture);
}

/**
 * Canvas renderer for the black-hole information instrument.
 *
 * WebGL2 ray-marches approximate Schwarzschild null geodesics with a
 * procedural turbulent accretion disk, photon-sphere ring, and lensed
 * starfield, then adds a half-resolution bloom pass. A transparent 2D overlay
 * canvas draws the Hawking quanta, instrument labels, and the entropy chart.
 * Direct manipulation lives on the canvas: drag to orbit, pinch or
 * ctrl/command-scroll to zoom, drag the chart to scrub evaporation, and use
 * the arrow keys / Home when focused. With reduced motion or unavailable
 * WebGL2 the overlay draws a single static 2D schematic frame instead.
 * Physics lives in src/physics/black-hole-information.ts.
 */
export function mountBlackHoleInformationStage(
  canvas: HTMLCanvasElement,
  controller: BlackHoleInformationController,
): BlackHoleInformationStageHandle {
  const resolvedPalette = readPalette(canvas);
  if (!resolvedPalette) return noopHandle();
  const palette: Palette = resolvedPalette;

  const overlay =
    canvas.parentElement?.querySelector<HTMLCanvasElement>(
      '[data-black-hole-overlay]',
    ) ?? null;
  const surfaceCanvas = overlay ?? canvas;
  const overlayCtx = surfaceCanvas.getContext('2d');
  if (!overlayCtx) return noopHandle();

  const reducedMotionQuery = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  );
  let reducedMotion = reducedMotionQuery?.matches ?? false;
  const lightQuery = window.matchMedia?.('(prefers-color-scheme: light)');

  let runState: BlackHoleInformationRunState = controller.getRunState();
  let controls: BlackHoleInformationControlState = controller.getControls();
  let lastProgress = runState.progress;
  let lastResetToken = controls.resetToken;

  let gl: WebGL2RenderingContext | null = null;
  let sceneProgram: WebGLProgram | null = null;
  let brightProgram: WebGLProgram | null = null;
  let blurProgram: WebGLProgram | null = null;
  let compositeProgram: WebGLProgram | null = null;
  let quadVao: WebGLVertexArrayObject | null = null;
  let quadBuffer: WebGLBuffer | null = null;
  let noiseTexture: WebGLTexture | null = null;
  let sceneUniforms: SceneUniforms | null = null;
  let brightUniforms: BrightUniforms | null = null;
  let blurUniforms: BlurUniforms | null = null;
  let compositeUniforms: CompositeUniforms | null = null;
  let sceneTarget: RenderTarget | null = null;
  let brightTargetA: RenderTarget | null = null;
  let brightTargetB: RenderTarget | null = null;
  let useFloatTargets = false;
  let bloomProgramsReady = false;
  let bloomReady = false;
  let mode: 'webgl' | 'fallback' = 'fallback';

  const particles: Particle[] = [];
  let emitAccumulator = 0;

  let width = 1;
  let height = 1;
  let dpr = 1;
  let compact = false;
  let lowPower = false;
  let elapsed = 0;
  let frame = 0;
  let lastFrameTime = 0;
  let destroyed = false;
  let intersecting = true;
  let pageVisible = !document.hidden;

  let azimuth = INITIAL_AZIMUTH;
  let zoom = 1;
  let autoOrbit = true;
  let orbitVelocity = 0;

  let dragMode: DragMode = 'none';
  let orbitPointerId: number | null = null;
  let scrubPointerId: number | null = null;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let tiltDragValue = runState.tilt;
  let pinchStartDist = 1;
  let pinchStartZoom = 1;
  let pointerDownX = 0;
  let pointerDownY = 0;
  let pointerMoved = false;
  let lastTapTime = 0;
  let lastTapX = 0;
  let lastTapY = 0;
  const activePointers = new Map<number, StepsPointerState>();

  function initNoiseTexture(context: WebGL2RenderingContext): WebGLTexture | null {
    const texture = context.createTexture();
    if (!texture) return null;
    const data = buildNoiseTextureData(NOISE_TEXTURE_SIZE);
    context.bindTexture(context.TEXTURE_2D, texture);
    context.texImage2D(
      context.TEXTURE_2D,
      0,
      context.RGBA8,
      NOISE_TEXTURE_SIZE,
      NOISE_TEXTURE_SIZE,
      0,
      context.RGBA,
      context.UNSIGNED_BYTE,
      data,
    );
    context.generateMipmap(context.TEXTURE_2D);
    context.texParameteri(
      context.TEXTURE_2D,
      context.TEXTURE_MIN_FILTER,
      context.LINEAR_MIPMAP_LINEAR,
    );
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.LINEAR);
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.REPEAT);
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.REPEAT);
    context.bindTexture(context.TEXTURE_2D, null);
    return texture;
  }

  function initWebgl(): boolean {
    if (reducedMotion) return false;
    const context = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    if (!context) return false;

    const scene = linkProgram(context, BLACK_HOLE_SCENE_FRAGMENT_SHADER);
    if (!scene) {
      context.getExtension('WEBGL_lose_context')?.loseContext();
      return false;
    }
    const bright = linkProgram(context, BRIGHT_EXTRACT_FRAGMENT_SHADER);
    const blur = linkProgram(context, BLUR_FRAGMENT_SHADER);
    const composite = linkProgram(context, COMPOSITE_FRAGMENT_SHADER);

    const vao = context.createVertexArray();
    const buffer = context.createBuffer();
    const noise = initNoiseTexture(context);
    if (!vao || !buffer || !noise) {
      context.deleteProgram(scene);
      if (bright) context.deleteProgram(bright);
      if (blur) context.deleteProgram(blur);
      if (composite) context.deleteProgram(composite);
      if (vao) context.deleteVertexArray(vao);
      if (buffer) context.deleteBuffer(buffer);
      if (noise) context.deleteTexture(noise);
      context.getExtension('WEBGL_lose_context')?.loseContext();
      return false;
    }

    context.bindVertexArray(vao);
    context.bindBuffer(context.ARRAY_BUFFER, buffer);
    context.bufferData(
      context.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      context.STATIC_DRAW,
    );
    context.enableVertexAttribArray(0);
    context.vertexAttribPointer(0, 2, context.FLOAT, false, 0, 0);
    context.bindVertexArray(null);

    gl = context;
    sceneProgram = scene;
    brightProgram = bright;
    blurProgram = blur;
    compositeProgram = composite;
    bloomProgramsReady = Boolean(bright && blur && composite);
    quadVao = vao;
    quadBuffer = buffer;
    noiseTexture = noise;
    sceneUniforms = {
      res: context.getUniformLocation(scene, 'uRes'),
      time: context.getUniformLocation(scene, 'uTime'),
      mass: context.getUniformLocation(scene, 'uMass'),
      tilt: context.getUniformLocation(scene, 'uTilt'),
      azimuth: context.getUniformLocation(scene, 'uAzimuth'),
      camDist: context.getUniformLocation(scene, 'uCamDist'),
      centerX: context.getUniformLocation(scene, 'uCenterX'),
      centerY: context.getUniformLocation(scene, 'uCenterY'),
      steps: context.getUniformLocation(scene, 'uSteps'),
      noise: context.getUniformLocation(scene, 'uNoise'),
      viewport: context.getUniformLocation(scene, 'uViewport'),
      accent: context.getUniformLocation(scene, 'uAccent'),
      cyan: context.getUniformLocation(scene, 'uCyan'),
      text: context.getUniformLocation(scene, 'uText'),
    };
    brightUniforms = bright
      ? {
          scene: context.getUniformLocation(bright, 'uScene'),
          texel: context.getUniformLocation(bright, 'uTexel'),
          threshold: context.getUniformLocation(bright, 'uThreshold'),
        }
      : null;
    blurUniforms = blur
      ? {
          source: context.getUniformLocation(blur, 'uSource'),
          dir: context.getUniformLocation(blur, 'uDir'),
        }
      : null;
    compositeUniforms = composite
      ? {
          scene: context.getUniformLocation(composite, 'uScene'),
          bloom: context.getUniformLocation(composite, 'uBloom'),
          bloomStrength: context.getUniformLocation(composite, 'uBloomStrength'),
        }
      : null;
    useFloatTargets = Boolean(
      context.getExtension('EXT_color_buffer_float') ||
        context.getExtension('EXT_color_buffer_half_float'),
    );
    mode = 'webgl';
    ensureRenderTargets();
    return true;
  }

  function disposeRenderTargets(): void {
    if (!gl) return;
    deleteRenderTarget(gl, sceneTarget);
    deleteRenderTarget(gl, brightTargetA);
    deleteRenderTarget(gl, brightTargetB);
    sceneTarget = null;
    brightTargetA = null;
    brightTargetB = null;
    bloomReady = false;
  }

  function ensureRenderTargets(): void {
    if (!gl) return;
    if (!bloomProgramsReady) {
      bloomReady = false;
      return;
    }
    const wantW = Math.max(1, canvas.width);
    const wantH = Math.max(1, canvas.height);
    if (
      sceneTarget &&
      brightTargetA &&
      brightTargetB &&
      sceneTarget.width === wantW &&
      sceneTarget.height === wantH
    ) {
      bloomReady = true;
      return;
    }
    disposeRenderTargets();
    const halfW = Math.max(1, Math.floor(wantW * 0.5));
    const halfH = Math.max(1, Math.floor(wantH * 0.5));
    let useFloat = useFloatTargets;
    sceneTarget = createRenderTarget(gl, wantW, wantH, useFloat);
    brightTargetA = sceneTarget
      ? createRenderTarget(gl, halfW, halfH, useFloat)
      : null;
    brightTargetB = sceneTarget
      ? createRenderTarget(gl, halfW, halfH, useFloat)
      : null;
    if (!sceneTarget || !brightTargetA || !brightTargetB) {
      disposeRenderTargets();
      if (useFloat) {
        useFloatTargets = false;
        sceneTarget = createRenderTarget(gl, wantW, wantH, false);
        brightTargetA = sceneTarget
          ? createRenderTarget(gl, halfW, halfH, false)
          : null;
        brightTargetB = sceneTarget
          ? createRenderTarget(gl, halfW, halfH, false)
          : null;
      }
    }
    bloomReady = Boolean(sceneTarget && brightTargetA && brightTargetB);
    if (!bloomReady) disposeRenderTargets();
  }

  function disposeWebgl(): void {
    if (!gl) return;
    disposeRenderTargets();
    if (noiseTexture) gl.deleteTexture(noiseTexture);
    if (quadBuffer) gl.deleteBuffer(quadBuffer);
    if (quadVao) gl.deleteVertexArray(quadVao);
    if (sceneProgram) gl.deleteProgram(sceneProgram);
    if (brightProgram) gl.deleteProgram(brightProgram);
    if (blurProgram) gl.deleteProgram(blurProgram);
    if (compositeProgram) gl.deleteProgram(compositeProgram);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    gl = null;
    sceneProgram = null;
    brightProgram = null;
    blurProgram = null;
    compositeProgram = null;
    quadVao = null;
    quadBuffer = null;
    noiseTexture = null;
    sceneUniforms = null;
    brightUniforms = null;
    blurUniforms = null;
    compositeUniforms = null;
    bloomProgramsReady = false;
    bloomReady = false;
  }

  if (!initWebgl()) {
    mode = 'fallback';
  }

  function mono(weight: number, size: number): string {
    return `${weight} ${size}px ${palette.fontMono}`;
  }

  function isCompactFrame(w: number, h: number): boolean {
    return w < COMPACT_WIDTH || w / Math.max(1, h) < COMPACT_ASPECT;
  }

  function sceneCenterX(): number {
    if (!compact) return 0.5;
    const { panel } = chartGeometry(width, height);
    return clamp((panel.x * 0.5) / Math.max(1, width), 0.24, 0.42);
  }

  function sceneCenterY(): number {
    return height * 0.5;
  }

  function sceneCenterV(): number {
    return 0.5;
  }

  function continuous(): boolean {
    return mode === 'webgl' && !reducedMotion;
  }

  function applyCanvasInteractionStyle(): void {
    canvas.style.touchAction = continuous() ? 'none' : 'pan-y';
  }

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    compact = isCompactFrame(width, height);
    lowPower = width < 768 || (lightQuery?.matches ?? false);
    const backingW = Math.max(1, Math.round(width * dpr));
    const backingH = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW;
      canvas.height = backingH;
    }
    if (overlay) {
      if (overlay.width !== backingW || overlay.height !== backingH) {
        overlay.width = backingW;
        overlay.height = backingH;
      }
    }
    applyCanvasInteractionStyle();
  }

  function resetParticles(): void {
    particles.length = 0;
    emitAccumulator = 0;
  }

  function emitParticle(progress: number, ageSeed = 0): void {
    const tau = clamp(progress / 100, 0, 1);
    const mass = massFraction(tau);
    if (mass <= 0.015) return;
    const maxParticles = compact ? MAX_PARTICLES_COMPACT : MAX_PARTICLES_DESKTOP;
    if (particles.length >= maxParticles) {
      particles.splice(0, particles.length - maxParticles + 1);
    }
    const temp = Math.min(3, temperatureRelative(tau));
    const radius = shadowRadiusPx(mass, height, zoom) * (1.05 + Math.random() * 0.1);
    const life = 0.95 + Math.random() * 1.35;
    particles.push({
      angle: Math.random() * TAU,
      radius,
      speed: 24 + Math.random() * 38 + temp * 6,
      age: ageSeed * life,
      life,
      size: 0.85 + Math.random() * 1.2,
      drift: (Math.random() - 0.5) * 0.65,
    });
  }

  function updateParticles(dt: number): void {
    const tau = clamp(runState.progress / 100, 0, 1);
    const mass = massFraction(tau);
    if (controls.playing && mass > 0.015) {
      const temp = Math.min(3, temperatureRelative(tau));
      const rate = 7 + Math.min(16, temp * 6);
      emitAccumulator += dt * rate;
      while (emitAccumulator >= 1) {
        emitParticle(runState.progress);
        emitAccumulator -= 1;
      }
    } else {
      emitAccumulator = 0;
    }
    for (let index = particles.length - 1; index >= 0; index -= 1) {
      const particle = particles[index]!;
      particle.age += dt;
      if (particle.age >= particle.life) {
        particles.splice(index, 1);
        continue;
      }
      particle.radius += particle.speed * dt;
      particle.angle += particle.drift * dt * 0.55;
    }
  }

  function drawParticles(ctx: CanvasRenderingContext2D): void {
    if (!particles.length) return;
    const cx = width * sceneCenterX();
    const cy = sceneCenterY();
    ctx.save();
    ctx.lineCap = 'round';
    for (const particle of particles) {
      const lifeT = clamp(particle.age / particle.life, 0, 1);
      const fade = Math.sin(lifeT * Math.PI);
      if (fade <= 0.01) continue;
      const cos = Math.cos(particle.angle);
      const sin = Math.sin(particle.angle);
      const x = cx + cos * particle.radius;
      const y = cy + sin * particle.radius;
      const trail = Math.min(12, particle.speed * 0.18);
      const tx = cx + cos * (particle.radius - trail);
      const ty = cy + sin * (particle.radius - trail);

      // Soft halo, trail, and crisp cyan core.
      ctx.globalAlpha = fade * 0.13;
      ctx.fillStyle = palette.cyan;
      ctx.beginPath();
      ctx.arc(x, y, particle.size * 2.8, 0, TAU);
      ctx.fill();

      ctx.globalAlpha = fade * 0.5;
      ctx.strokeStyle = palette.cyan;
      ctx.lineWidth = Math.max(0.8, particle.size * 0.85);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(x, y);
      ctx.stroke();

      ctx.globalAlpha = fade * 0.95;
      ctx.fillStyle = palette.cyan;
      ctx.beginPath();
      ctx.arc(x, y, particle.size, 0, TAU);
      ctx.fill();

      ctx.globalAlpha = fade * 0.7;
      ctx.fillStyle = palette.text;
      ctx.beginPath();
      ctx.arc(x, y, particle.size * 0.42, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFallbackScene(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
  ): void {
    const tau = clamp(runState.progress / 100, 0, 1);
    const mass = massFraction(tau);
    const cx = w * sceneCenterX();
    const cy = sceneCenterY();

    ctx.fillStyle = palette.viewport;
    ctx.fillRect(0, 0, w, h);

    // Deterministic static starfield.
    for (let index = 0; index < 110; index += 1) {
      const seed = hash01(index * 12.9898 + 4.2);
      const sx = hash01(index * 78.233 + 1.7) * w;
      const sy = hash01(index * 39.425 + 9.1) * h;
      if (seed < 0.32) continue;
      ctx.globalAlpha = 0.1 + seed * 0.42;
      ctx.fillStyle = index % 9 === 0 ? palette.cyan : palette.textSecondary;
      const size = seed > 0.88 ? 1.7 : 1;
      ctx.fillRect(sx, sy, size, size);
    }
    ctx.globalAlpha = 1;

    if (mass <= 0.002) return;

    const shadowR = shadowRadiusPx(mass, h, zoom);
    const tiltRad = clamp(runState.tilt * DEG, 1.5 * DEG, 89 * DEG);
    const diskOuter =
      ((5.2 * mass) / (cameraDistance(mass, zoom) * TAN_HALF_FOV)) * (h / 2);
    const diskInner = diskOuter * (3.0 / 5.2);
    const diskRy = Math.max(1.2, diskOuter * Math.sin(tiltRad));
    const innerRy = Math.max(1, diskInner * Math.sin(tiltRad));

    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineCap = 'butt';

    // Lensed far-side arcs above and below the shadow.
    const arcs: [number, number, number, number, number][] = [
      [diskOuter, diskRy, Math.PI, TAU, 0.5],
      [diskOuter, diskRy, 0, Math.PI, 0.22],
      [diskInner, innerRy, Math.PI, TAU, 0.7],
      [diskInner, innerRy, 0, Math.PI, 0.3],
    ];
    for (const [rx, ry, start, end, alpha] of arcs) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, start, end);
      ctx.stroke();
    }

    // Shadow interior and photon ring.
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.viewport;
    ctx.beginPath();
    ctx.arc(0, 0, shadowR, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = palette.text;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, shadowR, 0, TAU);
    ctx.stroke();

    // Front band of the disk crossing in front of the shadow.
    ctx.strokeStyle = palette.accent;
    ctx.globalAlpha = 0.92;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.ellipse(0, 0, diskOuter * 0.96, diskRy * 0.96, 0, 0.04 * Math.PI, 0.96 * Math.PI);
    ctx.stroke();

    // Static schematic Hawking quanta markers near the horizon.
    if (mass > 0.03) {
      const count = Math.round(4 + (1 - mass) * 11);
      ctx.fillStyle = palette.cyan;
      for (let index = 0; index < count; index += 1) {
        const angle = hash01(index * 7.31 + 2.2) * TAU;
        const radius = shadowR * (1.12 + hash01(index * 3.17 + 5.4) * 0.72);
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius;
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.arc(px, py, 1.25, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(
          px + Math.cos(angle) * (3 + hash01(index * 9.7) * 5),
          py + Math.sin(angle) * (3 + hash01(index * 9.7) * 5),
        );
        ctx.strokeStyle = palette.cyan;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function chartGeometry(w: number, h: number): ChartGeometry {
    if (isCompactFrame(w, h)) {
      const margin = 10;
      // Keep the info card on the right side at every width; only its size and
      // legend wrapping adapt to narrow phone and tablet frames.
      const panelW = Math.min(Math.max(132, w * 0.44), 240, w - margin * 2);
      const panelH = Math.min(Math.max(132, h * 0.64), 214, h - margin * 2);
      const x = w - margin - panelW;
      const y = margin;
      const stackedLegend = panelW < 210;
      const headerY = y + 12;
      const legendY = y + 24;
      const dividerY = y + (stackedLegend ? 46 : 32);
      const top = y + (stackedLegend ? 51 : 39);
      const bottom = y + panelH - 14;
      const left = x + 28;
      const right = x + panelW - 10;
      return {
        panel: { x, y, w: panelW, h: panelH },
        plot: { x: left, y: top, w: Math.max(10, right - left), h: Math.max(10, bottom - top) },
        headerY,
        legendY,
        dividerY,
        stackedLegend,
        compact: true,
      };
    }
    const margin = 12;
    const panelW = Math.min(336, Math.max(250, w * 0.31));
    const panelH = Math.min(204, Math.max(156, h * 0.46));
    const x = w - margin - panelW;
    const y = margin;
    const headerY = y + 14;
    const legendY = y + 27;
    const dividerY = y + 36;
    const top = y + 43;
    const bottom = y + panelH - 14;
    const left = x + 32;
    const right = x + panelW - 12;
    return {
      panel: { x, y, w: panelW, h: panelH },
      plot: { x: left, y: top, w: Math.max(10, right - left), h: Math.max(10, bottom - top) },
      headerY,
      legendY,
      dividerY,
      stackedLegend: false,
      compact: false,
    };
  }

  function drawChart(ctx: CanvasRenderingContext2D): void {
    const {
      panel,
      plot,
      compact: tight,
      headerY,
      legendY,
      dividerY,
      stackedLegend,
    } = chartGeometry(width, height);
    const model: InformationModel = runState.model;
    const tau = clamp(runState.progress / 100, 0, 1);
    const activeColor = model === 'unitary' ? palette.accent : palette.cyan;

    ctx.save();

    // Instrument panel.
    ctx.fillStyle = palette.surface;
    ctx.fillRect(panel.x, panel.y, panel.w, panel.h);
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(panel.x + 0.5, panel.y + 0.5, panel.w - 1, panel.h - 1);
    ctx.beginPath();
    ctx.moveTo(panel.x, dividerY + 0.5);
    ctx.lineTo(panel.x + panel.w, dividerY + 0.5);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.font = mono(600, tight ? 8.5 : 9.5);
    ctx.fillStyle = palette.text;
    ctx.textAlign = 'left';
    ctx.fillText(tight ? 'S_rad / S₀' : 'RADIATION ENTROPY  S_rad / S₀', panel.x + 10, headerY);
    ctx.textAlign = 'right';
    ctx.font = mono(500, tight ? 8.5 : 9.5);
    ctx.fillStyle = palette.textSecondary;
    ctx.fillText(`τ ${runState.progress.toFixed(1)}%`, panel.x + panel.w - 10, headerY);

    // Legend row.
    const legendFont = mono(500, tight ? 7.8 : 8.2);
    ctx.font = legendFont;
    let legendX = panel.x + 11;
    const swatch = 9;
    const legendItems: { color: string; label: string; active: boolean }[] = [
      { color: palette.cyan, label: 'Hawking (lost)', active: model === 'hawking' },
      { color: palette.accent, label: 'Unitary (Page)', active: model === 'unitary' },
    ];
    for (let index = 0; index < legendItems.length; index += 1) {
      const item = legendItems[index]!;
      const rowY = stackedLegend ? legendY + index * 10 : legendY;
      ctx.globalAlpha = item.active ? 1 : 0.48;
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.active ? 2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(legendX, rowY);
      ctx.lineTo(legendX + swatch, rowY);
      ctx.stroke();
      ctx.fillStyle = item.active ? palette.text : palette.textSecondary;
      ctx.textAlign = 'left';
      ctx.fillText(item.label, legendX + swatch + 4, rowY + 0.5);
      if (!stackedLegend) {
        legendX += swatch + 4 + ctx.measureText(item.label).width + 13;
      }
    }
    ctx.globalAlpha = 1;

    // Axes and gridlines.
    ctx.font = mono(500, tight ? 7.2 : 7.8);
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    for (const value of [0, 0.5, 1]) {
      const gy = plot.y + (1 - value) * plot.h + 0.5;
      ctx.beginPath();
      ctx.moveTo(plot.x, gy);
      ctx.lineTo(plot.x + plot.w, gy);
      ctx.stroke();
      ctx.fillStyle = palette.muted;
      ctx.textAlign = 'right';
      ctx.fillText(value.toFixed(1), plot.x - 5, gy);
    }
    ctx.fillStyle = palette.muted;
    ctx.textAlign = 'left';
    ctx.fillText('0', plot.x, plot.y + plot.h + 9);
    ctx.textAlign = 'center';
    ctx.fillText('50', plot.x + plot.w * 0.5, plot.y + plot.h + 9);
    ctx.textAlign = 'right';
    ctx.fillText('100%', plot.x + plot.w, plot.y + plot.h + 9);
    ctx.strokeStyle = palette.borderStrong;
    for (const fraction of [0.25, 0.5, 0.75]) {
      const tx = plot.x + plot.w * fraction;
      ctx.beginPath();
      ctx.moveTo(tx, plot.y + plot.h);
      ctx.lineTo(tx, plot.y + plot.h + 3);
      ctx.stroke();
    }

    // Page-time dashed marker and label.
    const pageX = plot.x + PAGE_TIME * plot.w;
    ctx.strokeStyle = palette.textSecondary;
    ctx.globalAlpha = 0.5;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(pageX, plot.y);
    ctx.lineTo(pageX, plot.y + plot.h);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.accent;
    ctx.textAlign = 'left';
    ctx.font = mono(600, tight ? 7.4 : 8);
    ctx.fillText('τ_P', pageX + 3, plot.y + 6);

    const traceCurve = (valueAt: (t: number) => number): void => {
      const samples = tight ? 56 : 72;
      for (let index = 0; index <= samples; index += 1) {
        const t = index / samples;
        const value = clamp(valueAt(t), 0, 1);
        const px = plot.x + t * plot.w;
        const py = plot.y + (1 - value) * plot.h;
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    };

    // Soft area under the active branch.
    ctx.beginPath();
    traceCurve(model === 'unitary' ? pageCurveRelative : hawkingRadiationEntropyRelative);
    ctx.lineTo(plot.x + plot.w, plot.y + plot.h);
    ctx.lineTo(plot.x, plot.y + plot.h);
    ctx.closePath();
    ctx.globalAlpha = 0.09;
    ctx.fillStyle = activeColor;
    ctx.fill();
    ctx.globalAlpha = 1;

    // Hawking and Page curves.
    const drawCurve = (
      valueAt: (t: number) => number,
      color: string,
      active: boolean,
    ): void => {
      ctx.beginPath();
      traceCurve(valueAt);
      ctx.strokeStyle = color;
      ctx.globalAlpha = active ? 1 : 0.4;
      ctx.lineWidth = active ? 1.9 : 1.1;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
    drawCurve(hawkingRadiationEntropyRelative, palette.cyan, model === 'hawking');
    drawCurve(pageCurveRelative, palette.accent, model === 'unitary');

    // Current progress marker, guide, and scrub handle.
    const currentX = plot.x + tau * plot.w;
    ctx.strokeStyle = palette.text;
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(currentX, plot.y);
    ctx.lineTo(currentX, plot.y + plot.h);
    ctx.stroke();
    ctx.globalAlpha = 1;
    const currentValue = clamp(radiationEntropyRelative(tau, model), 0, 1);
    const currentY = plot.y + (1 - currentValue) * plot.h;
    ctx.beginPath();
    ctx.arc(currentX, currentY, tight ? 2.5 : 2.9, 0, TAU);
    ctx.fillStyle = activeColor;
    ctx.fill();
    ctx.strokeStyle = palette.viewport;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = activeColor;
    const handle = tight ? 2.4 : 2.8;
    ctx.beginPath();
    ctx.moveTo(currentX, plot.y + plot.h - handle);
    ctx.lineTo(currentX + handle, plot.y + plot.h);
    ctx.lineTo(currentX, plot.y + plot.h + handle);
    ctx.lineTo(currentX - handle, plot.y + plot.h);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawLabels(ctx: CanvasRenderingContext2D): void {
    const mass = massFraction(clamp(runState.progress / 100, 0, 1));
    const small = width < 420;
    const narrow = width < 340;
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = mono(600, narrow ? 8.2 : small ? 9 : 10);
    ctx.fillStyle = palette.text;
    ctx.fillText(`SCHWARZSCHILD · M/M₀ ${mass.toFixed(3)}`, 12, 10);

    let subtitle: string;
    if (mode === 'fallback') {
      subtitle = reducedMotion
        ? 'STATIC 2D SCHEMATIC · REDUCED MOTION'
        : 'STATIC 2D SCHEMATIC · WEBGL2 UNAVAILABLE';
      if (small) subtitle = reducedMotion ? '2D SCHEMATIC · REDUCED MOTION' : '2D SCHEMATIC FALLBACK';
    } else if (small) {
      subtitle = `b_c 2.6 r_s · i ${runState.tilt}° · ${zoom.toFixed(2)}×`;
    } else {
      subtitle = `SHADOW b_c 2.6 r_s · TILT ${runState.tilt}° · ZOOM ${zoom.toFixed(2)}×`;
    }
    ctx.font = mono(500, narrow ? 7.2 : small ? 7.6 : 8.4);
    ctx.fillStyle = palette.muted;
    ctx.fillText(subtitle, 12, small ? 23 : 25);
    ctx.restore();
  }

  function drawHint(ctx: CanvasRenderingContext2D): void {
    const interactive = continuous();
    const narrow = width < 340;
    let text: string;
    if (interactive) {
      text = compact
        ? narrow
          ? 'DRAG · PINCH · SCRUB τ'
          : 'DRAG ORBIT · PINCH ZOOM · DRAG CURVE τ'
        : 'DRAG TO ORBIT · PINCH / CTRL+SCROLL ZOOM · DRAG CURVE TO SCRUB τ · DOUBLE-CLICK RESETS VIEW';
    } else {
      text = compact
        ? narrow
          ? 'SCRUB CURVE τ · STATIC 2D'
          : 'DRAG CURVE TO SCRUB τ · STATIC 2D'
        : 'DRAG CURVE TO SCRUB τ · STATIC 2D RING';
    }
    ctx.save();
    ctx.font = mono(500, narrow ? 6.6 : compact ? 7.2 : 8);
    ctx.fillStyle = palette.muted;
    ctx.globalAlpha = 0.85;
    ctx.textAlign = 'left';
    if (compact) {
      ctx.textBaseline = 'top';
      ctx.fillText(text, 12, 39);
    } else {
      ctx.textBaseline = 'bottom';
      ctx.fillText(text, 12, height - 10);
    }
    ctx.restore();
  }

  function drawOverlay(): void {
    const ctx = overlayCtx!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, surfaceCanvas.width, surfaceCanvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (mode === 'fallback') {
      drawFallbackScene(ctx, width, height);
    } else {
      drawParticles(ctx);
    }
    drawLabels(ctx);
    drawChart(ctx);
    drawHint(ctx);
  }

  function bindSceneTextures(): void {
    if (!gl || !noiseTexture) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, noiseTexture);
    gl.uniform1i(sceneUniforms?.noise ?? null, 0);
  }

  function drawScene(mass: number, camDist: number): void {
    if (!gl || !sceneProgram || !sceneUniforms) return;
    const colors = palette;
    gl.useProgram(sceneProgram);
    gl.bindVertexArray(quadVao);
    gl.uniform2f(sceneUniforms.res, canvas.width, canvas.height);
    gl.uniform1f(sceneUniforms.time, elapsed);
    gl.uniform1f(sceneUniforms.mass, mass);
    gl.uniform1f(sceneUniforms.tilt, runState.tilt * DEG);
    gl.uniform1f(sceneUniforms.azimuth, azimuth);
    gl.uniform1f(sceneUniforms.camDist, camDist);
    gl.uniform1f(sceneUniforms.centerX, sceneCenterX());
    gl.uniform1f(sceneUniforms.centerY, sceneCenterV());
    gl.uniform1i(
      sceneUniforms.steps,
      lowPower ? MAX_STEPS_COMPACT : MAX_STEPS_DESKTOP,
    );
    gl.uniform3f(
      sceneUniforms.viewport,
      colors.viewportRgb[0],
      colors.viewportRgb[1],
      colors.viewportRgb[2],
    );
    gl.uniform3f(
      sceneUniforms.accent,
      colors.accentRgb[0],
      colors.accentRgb[1],
      colors.accentRgb[2],
    );
    gl.uniform3f(
      sceneUniforms.cyan,
      colors.cyanRgb[0],
      colors.cyanRgb[1],
      colors.cyanRgb[2],
    );
    gl.uniform3f(
      sceneUniforms.text,
      colors.textRgb[0],
      colors.textRgb[1],
      colors.textRgb[2],
    );
    bindSceneTextures();
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function blurPass(
    sourceTexture: WebGLTexture,
    target: RenderTarget,
    dirX: number,
    dirY: number,
  ): void {
    if (!gl || !blurProgram || !blurUniforms) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    gl.viewport(0, 0, target.width, target.height);
    gl.useProgram(blurProgram);
    gl.bindVertexArray(quadVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
    gl.uniform1i(blurUniforms.source, 0);
    gl.uniform2f(
      blurUniforms.dir,
      dirX / Math.max(1, target.width),
      dirY / Math.max(1, target.height),
    );
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function renderWebgl(): void {
    if (mode !== 'webgl' || !gl || !sceneProgram || !sceneUniforms) return;
    const tau = clamp(runState.progress / 100, 0, 1);
    const mass = massFraction(tau);
    const camDist = cameraDistance(mass, zoom);
    ensureRenderTargets();

    if (bloomReady && sceneTarget && brightTargetA && brightTargetB && brightProgram && blurProgram && compositeProgram && brightUniforms && compositeUniforms) {
      // Scene into HDR (or LDR fallback) target.
      gl.bindFramebuffer(gl.FRAMEBUFFER, sceneTarget.fbo);
      gl.viewport(0, 0, sceneTarget.width, sceneTarget.height);
      drawScene(mass, camDist);

      // Bright-pass downsample.
      gl.bindFramebuffer(gl.FRAMEBUFFER, brightTargetA.fbo);
      gl.viewport(0, 0, brightTargetA.width, brightTargetA.height);
      gl.useProgram(brightProgram);
      gl.bindVertexArray(quadVao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sceneTarget.texture);
      gl.uniform1i(brightUniforms.scene, 0);
      gl.uniform2f(
        brightUniforms.texel,
        1 / Math.max(1, sceneTarget.width),
        1 / Math.max(1, sceneTarget.height),
      );
      gl.uniform1f(brightUniforms.threshold, BLOOM_THRESHOLD);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Two separable blur iterations with widening radius.
      blurPass(brightTargetA.texture, brightTargetB, 1.1, 0);
      blurPass(brightTargetB.texture, brightTargetA, 0, 1.1);
      blurPass(brightTargetA.texture, brightTargetB, 2.2, 0);
      blurPass(brightTargetB.texture, brightTargetA, 0, 2.2);

      // Composite to the canvas.
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(compositeProgram);
      gl.bindVertexArray(quadVao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sceneTarget.texture);
      gl.uniform1i(compositeUniforms.scene, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, brightTargetA.texture);
      gl.uniform1i(compositeUniforms.bloom, 1);
      gl.uniform1f(compositeUniforms.bloomStrength, BLOOM_STRENGTH);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      drawScene(mass, camDist);
      gl.bindVertexArray(null);
    }
  }

  function canAnimate(): boolean {
    return !destroyed && intersecting && pageVisible;
  }

  function scheduleFrame(): void {
    if (destroyed || frame) return;
    if (!canAnimate()) return;
    frame = requestAnimationFrame(onFrame);
  }

  function onFrame(now: number): void {
    frame = 0;
    if (destroyed) return;
    if (!canAnimate()) {
      lastFrameTime = 0;
      return;
    }
    const dt = lastFrameTime
      ? Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000))
      : 1 / 60;
    lastFrameTime = now;
    if (continuous()) {
      elapsed += dt;
      if (dragMode !== 'orbit' && dragMode !== 'pinch') {
        if (autoOrbit) azimuth += dt * 0.032;
        if (Math.abs(orbitVelocity) > 0.0005) {
          azimuth += orbitVelocity * dt;
          orbitVelocity *= Math.exp(-dt * 3.4);
        } else {
          orbitVelocity = 0;
        }
      }
      updateParticles(dt);
      renderWebgl();
      drawOverlay();
      scheduleFrame();
      return;
    }
    lastFrameTime = 0;
    drawOverlay();
  }

  function onRunState(next: BlackHoleInformationRunState): void {
    const delta = next.progress - lastProgress;
    if (delta < -0.5) {
      resetParticles();
    } else if (!controls.playing && delta > 0.05) {
      const burst = Math.min(10, Math.max(1, Math.round(delta * 0.6)));
      for (let index = 0; index < burst; index += 1) {
        emitParticle(next.progress, Math.random() * 0.25);
      }
    }
    lastProgress = next.progress;
    runState = next;
    if (next.tilt !== tiltDragValue && dragMode !== 'orbit') {
      tiltDragValue = next.tilt;
    }
    if (!continuous()) scheduleFrame();
  }

  function resetCamera(): void {
    azimuth = INITIAL_AZIMUTH;
    zoom = 1;
    autoOrbit = true;
    orbitVelocity = 0;
    tiltDragValue = DEFAULT_RUN_STATE.tilt;
    if (runState.tilt !== DEFAULT_RUN_STATE.tilt) {
      controller.setTilt(DEFAULT_RUN_STATE.tilt);
    }
    controller.flushUrl();
    scheduleFrame();
  }

  function onControls(next: BlackHoleInformationControlState): void {
    if (next.resetToken !== lastResetToken) {
      lastResetToken = next.resetToken;
      resetParticles();
      resetCamera();
    }
    controls = next;
    if (!continuous()) scheduleFrame();
  }

  function panelHit(clientX: number, clientY: number): boolean {
    const rect = canvas.getBoundingClientRect();
    const { panel } = chartGeometry(rect.width, rect.height);
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    return x >= panel.x && x <= panel.x + panel.w && y >= panel.y && y <= panel.y + panel.h;
  }

  function progressFromClientX(clientX: number): number {
    const rect = canvas.getBoundingClientRect();
    const { plot } = chartGeometry(rect.width, rect.height);
    const x = clientX - rect.left;
    const t = clamp((x - plot.x) / Math.max(1, plot.w), 0, 1);
    return Math.round(t * 1000) / 10;
  }

  function syncCursor(clientX?: number, clientY?: number): void {
    if (dragMode === 'orbit') {
      canvas.style.cursor = 'grabbing';
      return;
    }
    if (dragMode === 'scrub') {
      canvas.style.cursor = 'ew-resize';
      return;
    }
    if (dragMode === 'pinch') {
      canvas.style.cursor = 'zoom-in';
      return;
    }
    if (clientX !== undefined && clientY !== undefined && panelHit(clientX, clientY)) {
      canvas.style.cursor = 'ew-resize';
      return;
    }
    canvas.style.cursor = continuous() ? 'grab' : 'default';
  }

  function onPointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (
      event.pointerType === 'mouse' &&
      document.activeElement !== canvas
    ) {
      canvas.focus({ preventScroll: true });
    }
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture?.(event.pointerId);

    if (activePointers.size >= 2) {
      const points = [...activePointers.values()];
      const first = points[0]!;
      const second = points[1]!;
      dragMode = 'pinch';
      orbitPointerId = null;
      scrubPointerId = null;
      orbitVelocity = 0;
      autoOrbit = false;
      pinchStartDist = Math.hypot(first.x - second.x, first.y - second.y) || 1;
      pinchStartZoom = zoom;
      syncCursor();
      event.preventDefault();
      return;
    }

    const overPanel = panelHit(event.clientX, event.clientY);
    if (overPanel) {
      dragMode = 'scrub';
      scrubPointerId = event.pointerId;
      if (controls.playing) controller.setPlaying(false);
      controller.setProgress(progressFromClientX(event.clientX));
      syncCursor();
      event.preventDefault();
      return;
    }

    if (continuous()) {
      dragMode = 'orbit';
      orbitPointerId = event.pointerId;
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      pointerDownX = event.clientX;
      pointerDownY = event.clientY;
      pointerMoved = false;
      tiltDragValue = runState.tilt;
      orbitVelocity = 0;
      syncCursor();
      event.preventDefault();
    }
  }

  function onPointerMove(event: PointerEvent): void {
    const tracked = activePointers.get(event.pointerId);
    if (!tracked) {
      syncCursor(event.clientX, event.clientY);
      return;
    }
    tracked.x = event.clientX;
    tracked.y = event.clientY;

    if (dragMode === 'pinch' && activePointers.size >= 2) {
      const points = [...activePointers.values()];
      const first = points[0]!;
      const second = points[1]!;
      const dist = Math.hypot(first.x - second.x, first.y - second.y) || 1;
      zoom = clamp(pinchStartZoom * (dist / pinchStartDist), ZOOM_MIN, ZOOM_MAX);
      scheduleFrame();
      event.preventDefault();
      return;
    }

    if (dragMode === 'scrub' && event.pointerId === scrubPointerId) {
      controller.setProgress(progressFromClientX(event.clientX));
      event.preventDefault();
      return;
    }

    if (dragMode === 'orbit' && event.pointerId === orbitPointerId) {
      const dx = event.clientX - lastPointerX;
      const dy = event.clientY - lastPointerY;
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      if (dx !== 0 || dy !== 0) autoOrbit = false;
      if (
        Math.abs(event.clientX - pointerDownX) > 6 ||
        Math.abs(event.clientY - pointerDownY) > 6
      ) {
        pointerMoved = true;
      }
      azimuth -= dx * ORBIT_SENSITIVITY;
      orbitVelocity = clamp(-dx * 0.16, -2.4, 2.4);
      tiltDragValue = clamp(tiltDragValue + dy * TILT_SENSITIVITY, 0, 90);
      const nextTilt = Math.round(tiltDragValue);
      if (nextTilt !== runState.tilt) controller.setTilt(nextTilt);
      event.preventDefault();
    }
  }

  function onPointerUp(event: PointerEvent): void {
    activePointers.delete(event.pointerId);

    if (dragMode === 'scrub' && event.pointerId === scrubPointerId) {
      scrubPointerId = null;
      dragMode = 'none';
      controller.flushUrl();
      syncCursor(event.clientX, event.clientY);
      return;
    }

    if (dragMode === 'pinch') {
      if (activePointers.size >= 2) return;
      if (activePointers.size === 1) {
        const [id, point] = [...activePointers.entries()][0]!;
        dragMode = 'orbit';
        orbitPointerId = id;
        lastPointerX = point.x;
        lastPointerY = point.y;
        tiltDragValue = runState.tilt;
        return;
      }
      dragMode = 'none';
      syncCursor();
      return;
    }

    if (dragMode === 'orbit' && event.pointerId === orbitPointerId) {
      orbitPointerId = null;
      dragMode = 'none';
      controller.flushUrl();
      if (event.pointerType !== 'mouse' && !pointerMoved) {
        // Double-tap on touch/pen resets the camera, matching double-click.
        const now = performance.now();
        const isDoubleTap =
          now - lastTapTime < 320 &&
          Math.hypot(event.clientX - lastTapX, event.clientY - lastTapY) < 28;
        if (isDoubleTap) {
          lastTapTime = 0;
          resetCamera();
        } else {
          lastTapTime = now;
          lastTapX = event.clientX;
          lastTapY = event.clientY;
        }
      }
      syncCursor(event.clientX, event.clientY);
      return;
    }

    if (activePointers.size === 0) {
      dragMode = 'none';
      syncCursor();
    }
  }

  function onWheel(event: WheelEvent): void {
    if (!continuous()) return;
    if (!(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    zoom = clamp(zoom * Math.exp(-event.deltaY * 0.0015), ZOOM_MIN, ZOOM_MAX);
    scheduleFrame();
  }

  function onDoubleClick(event: MouseEvent): void {
    if (!continuous()) return;
    if (panelHit(event.clientX, event.clientY)) return;
    event.preventDefault();
    resetCamera();
  }

  function onKeyDown(event: KeyboardEvent): void {
    let handled = true;
    switch (event.key) {
      case 'ArrowLeft':
        if (event.shiftKey) {
          controller.setProgress(Math.max(0, runState.progress - 1));
        } else {
          autoOrbit = false;
          orbitVelocity = 0;
          azimuth -= 0.08;
        }
        break;
      case 'ArrowRight':
        if (event.shiftKey) {
          controller.setProgress(Math.min(100, runState.progress + 1));
        } else {
          autoOrbit = false;
          orbitVelocity = 0;
          azimuth += 0.08;
        }
        break;
      case 'ArrowUp':
        if (event.shiftKey) {
          controller.setProgress(Math.min(100, runState.progress + 1));
        } else {
          controller.setTilt(runState.tilt + 2);
        }
        break;
      case 'ArrowDown':
        if (event.shiftKey) {
          controller.setProgress(Math.max(0, runState.progress - 1));
        } else {
          controller.setTilt(runState.tilt - 2);
        }
        break;
      case 'PageUp':
        controller.setProgress(Math.min(100, runState.progress + 5));
        break;
      case 'PageDown':
        controller.setProgress(Math.max(0, runState.progress - 5));
        break;
      case '+':
      case '=':
        if (continuous()) zoom = clamp(zoom * 1.1, ZOOM_MIN, ZOOM_MAX);
        break;
      case '-':
      case '_':
        if (continuous()) zoom = clamp(zoom / 1.1, ZOOM_MIN, ZOOM_MAX);
        break;
      case 'Home':
      case '0':
        resetCamera();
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

  const unsubscribeRun = controller.subscribeRunState(onRunState);
  const unsubscribeControls = controller.subscribeControls(onControls);

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('dblclick', onDoubleClick);
  canvas.addEventListener('keydown', onKeyDown);

  const resizeObserver =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          resize();
          ensureRenderTargets();
          scheduleFrame();
        });
  resizeObserver?.observe(canvas);

  const intersectionObserver =
    typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(
          (entries) => {
            intersecting = entries.some((entry) => entry.isIntersecting);
            if (intersecting) {
              lastFrameTime = 0;
              scheduleFrame();
            } else {
              if (frame) cancelAnimationFrame(frame);
              frame = 0;
              lastFrameTime = 0;
            }
          },
          { threshold: 0.01 },
        );
  intersectionObserver?.observe(canvas);

  const onWindowResize = (): void => {
    resize();
    ensureRenderTargets();
    scheduleFrame();
  };
  window.addEventListener('resize', onWindowResize, { passive: true });

  const onVisibilityChange = (): void => {
    pageVisible = !document.hidden;
    if (!pageVisible) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      lastFrameTime = 0;
      return;
    }
    scheduleFrame();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const onReducedMotionChange = (): void => {
    reducedMotion = reducedMotionQuery?.matches ?? false;
    if (reducedMotion) {
      disposeWebgl();
      mode = 'fallback';
      resetParticles();
      applyCanvasInteractionStyle();
      if (dragMode === 'orbit' || dragMode === 'pinch') {
        dragMode = 'none';
        orbitPointerId = null;
        scrubPointerId = null;
        activePointers.clear();
      }
      syncCursor();
      scheduleFrame();
      return;
    }
    if (initWebgl()) {
      resize();
      ensureRenderTargets();
    }
    applyCanvasInteractionStyle();
    syncCursor();
    scheduleFrame();
  };
  reducedMotionQuery?.addEventListener?.('change', onReducedMotionChange);

  const onLightChange = (): void => {
    resize();
    scheduleFrame();
  };
  lightQuery?.addEventListener?.('change', onLightChange);

  resize();
  syncCursor();
  scheduleFrame();

  return {
    refresh() {
      if (destroyed) return;
      resize();
      ensureRenderTargets();
      lastFrameTime = 0;
      scheduleFrame();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      unsubscribeRun();
      unsubscribeControls();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('dblclick', onDoubleClick);
      canvas.removeEventListener('keydown', onKeyDown);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener('resize', onWindowResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reducedMotionQuery?.removeEventListener?.('change', onReducedMotionChange);
      lightQuery?.removeEventListener?.('change', onLightChange);
      disposeWebgl();
    },
  };
}
