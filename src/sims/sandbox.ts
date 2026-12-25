import type { SandboxState } from '../data/sandbox';
import type { SimulationController } from '../lib/simulation-client';

interface Point {
  x: number;
  y: number;
}

const TAU = Math.PI * 2;
const GRID_SPACING = 32;

function shapePoint(
  angle: number,
  shape: SandboxState['shape'],
  amplitude: number,
  width: number,
  height: number,
): Point {
  const cx = width / 2;
  const cy = height / 2;

  switch (shape) {
    case 'line':
      return { x: cx + amplitude * Math.sin(angle), y: cy };
    case 'circle':
      return { x: cx + amplitude * Math.cos(angle), y: cy + amplitude * Math.sin(angle) };
    case 'figure-eight':
      return {
        x: cx + amplitude * Math.sin(angle),
        y: cy + amplitude * 0.5 * Math.sin(2 * angle),
      };
  }
}

/**
 * Demo canvas renderer. It reads only the engine state and playback controls;
 * it contains no physics model.
 */
export function mountSandboxStage(
  canvas: HTMLCanvasElement,
  controller: SimulationController,
): () => void {
  const context = canvas.getContext('2d');
  if (!context) return () => {};
  const ctx: CanvasRenderingContext2D = context;

  const styles = getComputedStyle(canvas);
  const surface = styles.getPropertyValue('--color-surface').trim();
  const accent = styles.getPropertyValue('--color-accent').trim();
  if (!surface || !accent) return () => {};

  let state = controller.engine.state as SandboxState;
  let controls = controller.getControls();
  let lastResetToken = controls.resetToken;
  let elapsed = 0;
  let width = 1;
  let height = 1;
  let rafId = 0;
  let lastTime: number | null = null;

  function draw(): void {
    const amplitude = state.amplitude * Math.min(width, height);
    const cx = width / 2;
    const cy = height / 2;

    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = surface;
    ctx.fillRect(0, 0, width, height);

    // Subtle guide grid
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.12;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = GRID_SPACING; x < width; x += GRID_SPACING) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = GRID_SPACING; y < height; y += GRID_SPACING) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Full path as a guide
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const guideSegments = 96;
    for (let i = 0; i <= guideSegments; i += 1) {
      const point = shapePoint((i / guideSegments) * TAU, state.shape, amplitude, width, height);
      if (i === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Moving marker
    const angle = elapsed * state.frequency * TAU;
    const marker = shapePoint(angle, state.shape, amplitude, width, height);

    ctx.beginPath();
    ctx.arc(marker.x, marker.y, state.markerRadius + 8, 0, TAU);
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.beginPath();
    ctx.arc(marker.x, marker.y, state.markerRadius, 0, TAU);
    ctx.fillStyle = accent;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(marker.x, marker.y, Math.max(2, state.markerRadius * 0.35), 0, TAU);
    ctx.fillStyle = surface;
    ctx.fill();

    // Crosshair through the centre, kept faint so it stays behind the path.
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.18;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy);
    ctx.lineTo(cx + 6, cy);
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx, cy + 6);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    draw();
  }

  function frame(now: number): void {
    rafId = 0;
    if (!controls.playing) {
      lastTime = null;
      return;
    }
    if (lastTime !== null) {
      const delta = Math.min((now - lastTime) / 1000, 0.1);
      elapsed += delta * controls.speed;
    }
    lastTime = now;
    draw();
    rafId = requestAnimationFrame(frame);
  }

  function start(): void {
    if (rafId) return;
    lastTime = null;
    rafId = requestAnimationFrame(frame);
  }

  function stop(): void {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    lastTime = null;
  }

  const unsubscribeEngine = controller.engine.subscribe((change) => {
    state = change.state as SandboxState;
    elapsed = 0;
    draw();
  });

  const unsubscribeControls = controller.subscribeControls((next) => {
    const reset = next.resetToken !== lastResetToken;
    lastResetToken = next.resetToken;
    controls = next;
    if (reset) elapsed = 0;
    if (controls.playing) start();
    else stop();
    draw();
  });

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  return () => {
    stop();
    observer.disconnect();
    unsubscribeEngine();
    unsubscribeControls();
  };
}
