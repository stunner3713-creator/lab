import type {
  BlackHoleInformationControlState,
  BlackHoleInformationController,
} from '../lib/black-hole-information-client';
import type {
  BlackHoleInformationRunState,
  InformationModel,
} from '../lib/black-hole-information-state';
import {
  PAGE_TIME,
  hawkingRadiationEntropyRelative,
  massFraction,
  pageCurveRelative,
  radiationEntropyRelative,
  temperatureRelative,
} from '../physics/black-hole-information';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const MAX_PARTICLES_DESKTOP = 72;
const MAX_PARTICLES_COMPACT = 40;
const MAX_STEPS_DESKTOP = 64;
const MAX_STEPS_COMPACT = 40;
const COMPACT_WIDTH = 800;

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

interface ChartLayout {
  x: number;
  y: number;
  w: number;
  h: number;
  compact: boolean;
}

interface Uniforms {
  res: WebGLUniformLocation | null;
  time: WebGLUniformLocation | null;
  mass: WebGLUniformLocation | null;
  tilt: WebGLUniformLocation | null;
  centerY: WebGLUniformLocation | null;
  steps: WebGLUniformLocation | null;
  viewport: WebGLUniformLocation | null;
  accent: WebGLUniformLocation | null;
  cyan: WebGLUniformLocation | null;
  text: WebGLUniformLocation | null;
}

export interface BlackHoleInformationStageHandle {
  destroy(): void;
  refresh(): void;
}

const VERTEX_SHADER = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform float uMass;
uniform float uTilt;
uniform float uCenterY;
uniform int uSteps;
uniform vec3 uViewport;
uniform vec3 uAccent;
uniform vec3 uCyan;
uniform vec3 uText;

const float PI = 3.141592653589793;
const float CAM_DIST = 10.0;
const float TAN_HALF_FOV = 0.55;

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 starfield(vec3 dir) {
  float az = atan(dir.z, dir.x);
  float el = asin(clamp(dir.y, -1.0, 1.0));
  vec2 uv = vec2(az / (2.0 * PI) + 0.5, el / PI + 0.5);
  vec2 grid = uv * vec2(280.0, 140.0);
  vec2 cell = floor(grid);
  vec2 f = fract(grid) - 0.5;
  float seed = hash21(cell);
  float star = smoothstep(0.84, 0.995, seed) * smoothstep(0.22, 0.0, length(f));
  vec2 f2 = fract(grid + vec2(0.37, 0.61)) - 0.5;
  float seed2 = hash21(cell + vec2(19.1, 7.7));
  float star2 = smoothstep(0.93, 1.0, seed2) * smoothstep(0.16, 0.0, length(f2 + vec2(0.08, -0.05)));
  vec3 tint = mix(uText, uCyan, step(0.9, hash21(cell + vec2(53.2, 11.4))));
  float dim = 0.55 + 0.45 * hash21(cell + vec2(5.3, 2.9));
  return tint * (star * dim * 0.62 + star2 * 0.9);
}

float diskPattern(float angle, float radial, float time) {
  float a = sin(angle * 5.0 + radial * 2.2 - time * 0.7);
  float b = sin(angle * 3.0 - radial * 1.4 + time * 0.35);
  float c = sin(angle * 11.0 + radial * 0.8 + time * 0.5);
  return 0.68 + 0.2 * a + 0.08 * b + 0.04 * c;
}

void main() {
  vec2 p = vec2(vUv.x, vUv.y - uCenterY);
  float aspect = uRes.x / max(uRes.y, 1.0);
  float camEl = clamp(uTilt, 0.012, 1.54);
  float camAz = uTime * 0.045;
  vec3 camPos = CAM_DIST * vec3(
    cos(camEl) * sin(camAz),
    sin(camEl),
    cos(camEl) * cos(camAz)
  );
  vec3 forward = normalize(-camPos);
  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, forward);
  vec3 rayDir = normalize(
    forward +
    right * (p.x * aspect * TAN_HALF_FOV) +
    up * (p.y * TAN_HALF_FOV)
  );

  vec3 col = uViewport;
  vec3 pos = camPos;
  vec3 dir = rayDir;
  vec3 angular = cross(pos, dir);
  float h2 = dot(angular, angular);
  bool captured = false;
  bool hasMass = uMass > 0.002;
  float minR = 1.0e6;
  vec3 diskCol = vec3(0.0);
  vec3 background = vec3(0.0);

  for (int i = 0; i < 64; i++) {
    if (i >= uSteps) break;
    float r = length(pos);
    minR = min(minR, r);
    if (hasMass && r < uMass * 1.015) {
      captured = true;
      break;
    }
    if (r > 42.0 && dot(pos, dir) > 0.0) break;

    float dt = clamp(r * 0.045, 0.018, 0.42);
    vec3 acc = hasMass
      ? -1.5 * uMass * h2 * pos / pow(max(r, 0.0001), 5.0)
      : vec3(0.0);
    vec3 nextDir = dir + acc * dt;
    vec3 nextPos = pos + nextDir * dt;

    if (
      hasMass &&
      ((pos.y > 0.0 && nextPos.y <= 0.0) ||
        (pos.y < 0.0 && nextPos.y >= 0.0))
    ) {
      float denom = abs(pos.y) + abs(nextPos.y);
      float tHit = denom > 1.0e-6 ? abs(pos.y) / denom : 0.0;
      vec3 hitPos = mix(pos, nextPos, tHit);
      float rHit = length(hitPos.xz);
      float inner = 3.0 * uMass;
      float outer = 5.4 * uMass;
      if (rHit > inner && rHit < outer) {
        float f = (rHit - inner) / (outer - inner);
        float angle = atan(hitPos.z, hitPos.x);
        float radial = rHit / max(uMass, 0.001);
        float pattern = diskPattern(angle, radial, uTime);
        float profile =
          smoothstep(0.0, 0.1, f) * (1.0 - smoothstep(0.55, 1.0, f));
        vec3 tangent = normalize(vec3(-hitPos.z, 0.0, hitPos.x));
        float doppler = 0.86 + 0.14 * dot(normalize(nextDir), tangent);
        float heat = profile * pattern * doppler;
        vec3 emission = mix(
          uAccent,
          mix(uAccent, uText, 0.55),
          profile * (1.0 - f) * 0.65
        );
        diskCol += emission * heat;
      }
    }

    pos = nextPos;
    dir = nextDir;
  }

  if (!captured) {
    vec3 escapedDir = normalize(dir);
    if (hasMass && minR > uMass * 1.2 && minR < uMass * 2.2) {
      float ring = (minR - 1.5 * uMass) / (0.075 * uMass);
      float ringGlow = exp(-ring * ring);
      background += mix(uText, uAccent, 0.4) * ringGlow * 0.7;
    }
    background += starfield(escapedDir) * 0.85;
  }

  float diskMask = clamp(
    max(diskCol.r, max(diskCol.g, diskCol.b)) * 1.1,
    0.0,
    0.9
  );
  col += background * (1.0 - diskMask) + diskCol * 1.65;
  col = clamp(col, 0.0, 1.0);
  fragColor = vec4(col, 1.0);
}`;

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
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function shadowRadiusPx(mass: number, height: number): number {
  // Screen radius of the Schwarzschild shadow for the shader camera:
  // b_c = 3*sqrt(3)*m ≈ 2.598 m, distance 10, tan(half fov) = 0.55.
  return 0.2362 * mass * height;
}

/**
 * Canvas renderer for the black-hole information instrument.
 *
 * WebGL2 ray-marches approximate Schwarzschild null geodesics (shadow,
 * photon ring, thin accretion disk, lensed procedural starfield) on a
 * fullscreen quad. A transparent 2D overlay canvas draws the schematic
 * Hawking/Page entropy curves, readouts, and schematic Hawking quanta.
 * With reduced motion or unavailable WebGL2 the overlay draws a single
 * static 2D ring frame instead. Physics lives in
 * src/physics/black-hole-information.ts.
 */
export function mountBlackHoleInformationStage(
  canvas: HTMLCanvasElement,
  controller: BlackHoleInformationController,
): BlackHoleInformationStageHandle {
  const palette = readPalette(canvas);
  if (!palette) return noopHandle();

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
  let program: WebGLProgram | null = null;
  let vertexArray: WebGLVertexArrayObject | null = null;
  let vertexBuffer: WebGLBuffer | null = null;
  let uniforms: Uniforms | null = null;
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
    const vertex = compileShader(context, context.VERTEX_SHADER, VERTEX_SHADER);
    const fragment = compileShader(
      context,
      context.FRAGMENT_SHADER,
      FRAGMENT_SHADER,
    );
    if (!vertex || !fragment) {
      if (vertex) context.deleteShader(vertex);
      if (fragment) context.deleteShader(fragment);
      context.getExtension('WEBGL_lose_context')?.loseContext();
      return false;
    }
    const linked = context.createProgram();
    if (!linked) {
      context.deleteShader(vertex);
      context.deleteShader(fragment);
      return false;
    }
    context.attachShader(linked, vertex);
    context.attachShader(linked, fragment);
    context.linkProgram(linked);
    context.deleteShader(vertex);
    context.deleteShader(fragment);
    if (!context.getProgramParameter(linked, context.LINK_STATUS)) {
      context.deleteProgram(linked);
      return false;
    }

    const vao = context.createVertexArray();
    const buffer = context.createBuffer();
    if (!vao || !buffer) {
      context.deleteProgram(linked);
      return false;
    }
    context.bindVertexArray(vao);
    context.bindBuffer(context.ARRAY_BUFFER, buffer);
    context.bufferData(
      context.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      context.STATIC_DRAW,
    );
    const position = context.getAttribLocation(linked, 'aPos');
    context.enableVertexAttribArray(position);
    context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0);
    context.bindVertexArray(null);

    gl = context;
    program = linked;
    vertexArray = vao;
    vertexBuffer = buffer;
    uniforms = {
      res: context.getUniformLocation(linked, 'uRes'),
      time: context.getUniformLocation(linked, 'uTime'),
      mass: context.getUniformLocation(linked, 'uMass'),
      tilt: context.getUniformLocation(linked, 'uTilt'),
      centerY: context.getUniformLocation(linked, 'uCenterY'),
      steps: context.getUniformLocation(linked, 'uSteps'),
      viewport: context.getUniformLocation(linked, 'uViewport'),
      accent: context.getUniformLocation(linked, 'uAccent'),
      cyan: context.getUniformLocation(linked, 'uCyan'),
      text: context.getUniformLocation(linked, 'uText'),
    };
    mode = 'webgl';
    return true;
  }

  function disposeWebgl(): void {
    if (!gl) return;
    if (vertexBuffer) gl.deleteBuffer(vertexBuffer);
    if (vertexArray) gl.deleteVertexArray(vertexArray);
    if (program) gl.deleteProgram(program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    gl = null;
    program = null;
    vertexArray = null;
    vertexBuffer = null;
    uniforms = null;
  }

  if (!initWebgl()) {
    mode = 'fallback';
    // If WebGL2 was unavailable the main canvas may still be untouched; the
    // overlay surface draws the static 2D fallback ring and chart.
  }

  function mono(weight: number, size: number): string {
    return `${weight} ${size}px ${palette!.fontMono}`;
  }

  function sceneCenterY(): number {
    return compact ? height * 0.36 : height * 0.5;
  }

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    compact = width < COMPACT_WIDTH;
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
  }

  function resetParticles(): void {
    particles.length = 0;
    emitAccumulator = 0;
  }

  function emitParticle(progress: number, ageSeed = 0): void {
    const tau = Math.min(1, Math.max(0, progress / 100));
    const mass = massFraction(tau);
    if (mass <= 0.015) return;
    const maxParticles = compact ? MAX_PARTICLES_COMPACT : MAX_PARTICLES_DESKTOP;
    if (particles.length >= maxParticles) {
      particles.splice(0, particles.length - maxParticles + 1);
    }
    const temp = Math.min(3, temperatureRelative(tau));
    const radius = shadowRadiusPx(mass, height) * (1.04 + Math.random() * 0.08);
    const life = 0.95 + Math.random() * 1.35;
    particles.push({
      angle: Math.random() * TAU,
      radius,
      speed: 22 + Math.random() * 34 + temp * 6,
      age: ageSeed * life,
      life,
      size: 0.85 + Math.random() * 1.25,
      drift: (Math.random() - 0.5) * 0.65,
    });
  }

  function updateParticles(dt: number): void {
    const tau = Math.min(1, Math.max(0, runState.progress / 100));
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
    const cx = width / 2;
    const cy = sceneCenterY();
    ctx.save();
    ctx.lineCap = 'round';
    for (const particle of particles) {
      const lifeT = Math.min(1, particle.age / particle.life);
      const alpha = Math.sin(lifeT * Math.PI);
      if (alpha <= 0.01) continue;
      const cos = Math.cos(particle.angle);
      const sin = Math.sin(particle.angle);
      const x = cx + cos * particle.radius;
      const y = cy + sin * particle.radius;
      const trail = Math.min(8, particle.speed * 0.14);
      const tx = cx + cos * (particle.radius - trail);
      const ty = cy + sin * (particle.radius - trail);
      ctx.globalAlpha = alpha * 0.55;
      ctx.strokeStyle = palette!.cyan;
      ctx.lineWidth = Math.max(0.7, particle.size * 0.7);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.95;
      ctx.fillStyle = palette!.cyan;
      ctx.beginPath();
      ctx.arc(x, y, particle.size, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFallbackScene(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
  ): void {
    const mass = massFraction(Math.min(1, Math.max(0, runState.progress / 100)));
    const cx = w / 2;
    const cy = compact ? h * 0.36 : h / 2;

    // Opaque obsidian viewport.
    ctx.fillStyle = palette!.viewport;
    ctx.fillRect(0, 0, w, h);

    // Deterministic static starfield.
    ctx.fillStyle = palette!.textSecondary;
    for (let gy = 0; gy < 24; gy += 1) {
      for (let gx = 0; gx < 40; gx += 1) {
        const seed = hash01(gx * 12.9898 + gy * 78.233);
        if (seed < 0.84) continue;
        const sx = ((gx + hash01(gx * 3.1 + gy * 7.7)) / 40) * w;
        const sy = ((gy + hash01(gx * 5.3 + gy * 2.9)) / 24) * h;
        ctx.globalAlpha = 0.2 + (seed - 0.84) * 3.2;
        ctx.fillRect(sx, sy, 1.3, 1.3);
      }
    }
    ctx.globalAlpha = 1;

    if (mass > 0.002) {
      const shadowR = shadowRadiusPx(mass, h);
      const tiltRad = Math.min(88 * DEG, Math.max(1.2 * DEG, runState.tilt * DEG));
      const diskRx = h * 0.4 * mass;
      const diskRy = Math.max(1.4, diskRx * Math.sin(tiltRad));
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = palette!.accent;
      const rings: [number, number, number][] = [
        [1, 0.46, 1.2],
        [0.82, 0.68, 1.5],
        [0.62, 0.95, 2],
      ];
      for (const [scale, alpha, lineWidth] of rings) {
        ctx.globalAlpha = alpha;
        ctx.lineWidth = lineWidth;
        ctx.beginPath();
        ctx.ellipse(0, 0, diskRx * scale, diskRy * scale, 0, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      ctx.beginPath();
      ctx.arc(cx, cy, shadowR, 0, TAU);
      ctx.fillStyle = palette!.viewport;
      ctx.fill();
      ctx.strokeStyle = palette!.text;
      ctx.globalAlpha = 0.92;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function chartLayout(w: number, h: number): ChartLayout {
    if (w < COMPACT_WIDTH) {
      const margin = 10;
      const cw = Math.min(w - margin * 2, 460);
      const ch = Math.max(96, Math.min(126, h * 0.34));
      return { x: (w - cw) / 2, y: h - margin - ch, w: cw, h: ch, compact: true };
    }
    const margin = 12;
    const cw = Math.min(336, Math.max(250, w * 0.31));
    const ch = Math.min(204, Math.max(156, h * 0.46));
    return { x: w - margin - cw, y: margin, w: cw, h: ch, compact: false };
  }

  function drawChart(ctx: CanvasRenderingContext2D): void {
    const layout = chartLayout(width, height);
    const { x, y, w, h, compact: tight } = layout;
    const model: InformationModel = runState.model;
    const tau = Math.min(1, Math.max(0, runState.progress / 100));
    const activeColor = model === 'unitary' ? palette!.accent : palette!.cyan;

    ctx.save();
    ctx.fillStyle = palette!.surface;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = palette!.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    ctx.textBaseline = 'middle';
    ctx.font = mono(600, tight ? 8.5 : 9.5);
    ctx.fillStyle = palette!.text;
    ctx.textAlign = 'left';
    ctx.fillText(
      tight ? 'S_rad / S₀' : 'RADIATION ENTROPY  S_rad / S₀',
      x + 10,
      y + 12,
    );
    ctx.textAlign = 'right';
    ctx.font = mono(500, tight ? 8.5 : 9.5);
    ctx.fillStyle = palette!.textSecondary;
    ctx.fillText(`τ ${runState.progress.toFixed(1)}%`, x + w - 10, y + 12);

    // Legend row.
    const legendY = y + (tight ? 24 : 25);
    const legendFont = mono(500, tight ? 7.8 : 8.2);
    ctx.font = legendFont;
    let legendX = x + 11;
    const swatch = 9;
    const legendItems: { color: string; label: string; active: boolean }[] = [
      {
        color: palette!.cyan,
        label: 'Hawking (lost)',
        active: model === 'hawking',
      },
      {
        color: palette!.accent,
        label: 'Unitary (Page)',
        active: model === 'unitary',
      },
    ];
    for (const item of legendItems) {
      ctx.globalAlpha = item.active ? 1 : 0.55;
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.active ? 2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(legendX, legendY);
      ctx.lineTo(legendX + swatch, legendY);
      ctx.stroke();
      ctx.fillStyle = palette!.textSecondary;
      ctx.textAlign = 'left';
      ctx.fillText(item.label, legendX + swatch + 4, legendY + 0.5);
      legendX += swatch + 4 + ctx.measureText(item.label).width + 13;
    }
    ctx.globalAlpha = 1;

    const plotX = x + (tight ? 26 : 30);
    const plotY = y + (tight ? 34 : 38);
    const plotW = Math.max(10, w - (tight ? 26 : 30) - 12);
    const plotH = Math.max(10, h - (plotY - y) - 16);

    // Grid and axis labels.
    ctx.font = mono(500, tight ? 7.2 : 7.8);
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = palette!.border;
    ctx.lineWidth = 1;
    for (const value of [0, 0.5, 1]) {
      const gy = plotY + (1 - value) * plotH + 0.5;
      ctx.beginPath();
      ctx.moveTo(plotX, gy);
      ctx.lineTo(plotX + plotW, gy);
      ctx.stroke();
      ctx.fillStyle = palette!.muted;
      ctx.textAlign = 'right';
      ctx.fillText(value.toFixed(1), plotX - 4, gy);
    }
    ctx.fillStyle = palette!.muted;
    ctx.textAlign = 'left';
    ctx.fillText('0', plotX, plotY + plotH + 9);
    ctx.textAlign = 'center';
    ctx.fillText('50', plotX + plotW * 0.5, plotY + plotH + 9);
    ctx.textAlign = 'right';
    ctx.fillText('100%', plotX + plotW, plotY + plotH + 9);

    // Page-time dashed marker and label.
    const pageX = plotX + PAGE_TIME * plotW;
    ctx.strokeStyle = palette!.textSecondary;
    ctx.globalAlpha = 0.55;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(pageX, plotY);
    ctx.lineTo(pageX, plotY + plotH);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette!.accent;
    ctx.textAlign = 'left';
    ctx.font = mono(600, tight ? 7.4 : 8);
    ctx.fillText('τ_P', pageX + 3, plotY + 6);

    // Hawking and Page curves.
    const drawCurve = (
      valueAt: (tauValue: number) => number,
      color: string,
      active: boolean,
    ) => {
      ctx.beginPath();
      const samples = tight ? 56 : 72;
      for (let index = 0; index <= samples; index += 1) {
        const t = index / samples;
        const value = valueAt(t);
        const px = plotX + t * plotW;
        const py = plotY + (1 - Math.min(1, Math.max(0, value))) * plotH;
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = color;
      ctx.globalAlpha = active ? 1 : 0.5;
      ctx.lineWidth = active ? 1.9 : 1.1;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
    drawCurve(hawkingRadiationEntropyRelative, palette!.cyan, model === 'hawking');
    drawCurve(pageCurveRelative, palette!.accent, model === 'unitary');

    // Current progress marker and active-model dot.
    const currentX = plotX + tau * plotW;
    ctx.strokeStyle = palette!.text;
    ctx.globalAlpha = 0.26;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(currentX, plotY);
    ctx.lineTo(currentX, plotY + plotH);
    ctx.stroke();
    ctx.globalAlpha = 1;
    const currentValue = radiationEntropyRelative(tau, model);
    const currentY = plotY + (1 - Math.min(1, Math.max(0, currentValue))) * plotH;
    ctx.beginPath();
    ctx.arc(currentX, currentY, tight ? 2.4 : 2.7, 0, TAU);
    ctx.fillStyle = activeColor;
    ctx.fill();
    ctx.strokeStyle = palette!.viewport;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();
  }

  function drawLabels(ctx: CanvasRenderingContext2D): void {
    const mass = massFraction(Math.min(1, Math.max(0, runState.progress / 100)));
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = mono(600, width < 420 ? 9 : 10);
    ctx.fillStyle = palette!.textSecondary;
    ctx.fillText(`SCHWARZSCHILD · M/M₀ ${mass.toFixed(3)}`, 12, 10);
    ctx.font = mono(500, width < 420 ? 7.8 : 8.6);
    ctx.fillStyle = palette!.muted;
    let subtitle = 'SHADOW b_c 2.6 r_s · PHOTON SPHERE 1.5 r_s';
    if (mode === 'fallback') {
      subtitle = reducedMotion
        ? 'STATIC 2D RING · REDUCED MOTION'
        : 'STATIC 2D RING FALLBACK';
    }
    if (width < 480) {
      subtitle =
        mode === 'fallback'
          ? reducedMotion
            ? '2D RING · REDUCED MOTION'
            : '2D RING FALLBACK'
          : 'b_c 2.6 r_s · PHOTON SPHERE 1.5 r_s';
    }
    ctx.fillText(subtitle, 12, width < 420 ? 23 : 25);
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
  }

  function renderWebgl(): void {
    if (mode !== 'webgl' || !gl || !program || !uniforms) return;
    const colors = palette!;
    const tau = Math.min(1, Math.max(0, runState.progress / 100));
    const mass = massFraction(tau);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.bindVertexArray(vertexArray);
    gl.uniform2f(uniforms.res, canvas.width, canvas.height);
    gl.uniform1f(uniforms.time, elapsed);
    gl.uniform1f(uniforms.mass, mass);
    gl.uniform1f(uniforms.tilt, runState.tilt * DEG);
    gl.uniform1f(uniforms.centerY, compact ? 0.28 : 0);
    gl.uniform1i(uniforms.steps, lowPower ? MAX_STEPS_COMPACT : MAX_STEPS_DESKTOP);
    gl.uniform3f(
      uniforms.viewport,
      colors.viewportRgb[0],
      colors.viewportRgb[1],
      colors.viewportRgb[2],
    );
    gl.uniform3f(
      uniforms.accent,
      colors.accentRgb[0],
      colors.accentRgb[1],
      colors.accentRgb[2],
    );
    gl.uniform3f(
      uniforms.cyan,
      colors.cyanRgb[0],
      colors.cyanRgb[1],
      colors.cyanRgb[2],
    );
    gl.uniform3f(
      uniforms.text,
      colors.textRgb[0],
      colors.textRgb[1],
      colors.textRgb[2],
    );
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  function continuous(): boolean {
    return mode === 'webgl' && !reducedMotion;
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
    if (!continuous()) scheduleFrame();
  }

  function onControls(next: BlackHoleInformationControlState): void {
    if (next.resetToken !== lastResetToken) {
      lastResetToken = next.resetToken;
      resetParticles();
    }
    controls = next;
    if (!continuous()) scheduleFrame();
  }

  const unsubscribeRun = controller.subscribeRunState(onRunState);
  const unsubscribeControls = controller.subscribeControls(onControls);

  const resizeObserver =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          resize();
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

  const onWindowResize = () => {
    resize();
    scheduleFrame();
  };
  window.addEventListener('resize', onWindowResize, { passive: true });

  const onVisibilityChange = () => {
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

  resize();
  scheduleFrame();

  return {
    refresh() {
      if (destroyed) return;
      resize();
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
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener('resize', onWindowResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      disposeWebgl();
    },
  };
}
