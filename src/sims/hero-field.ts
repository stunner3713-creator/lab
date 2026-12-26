const MAX_PIXEL_RATIO = 1.5;
const CONTROL_POINT_COUNT = 44;
const TRANSITION_MS = 400;

export type WaveCategory =
  | 'physics'
  | 'mathematics'
  | 'computer-science'
  | 'biology'
  | 'philosophy';

export interface WaveParams {
  amplitude1: number;
  amplitude2: number;
  frequency1: number;
  frequency2: number;
  speed1: number;
  speed2: number;
  damping: number;
  standing: number;
  packet: number;
  pulse: number;
  phaseShift: number;
  barrier: number;
}

interface TextRect { left: number; right: number; top: number; bottom: number }
interface Point { x: number; y: number }

export const WAVE_CATEGORY_PARAMS: Record<WaveCategory, WaveParams> = {
  physics: {
    amplitude1: 0.072, amplitude2: 0.032, frequency1: 0.0105, frequency2: 0.017,
    speed1: 0.78, speed2: 0.49, damping: 0.14, standing: 0, packet: 0,
    pulse: 0, phaseShift: 0, barrier: 1,
  },
  mathematics: {
    amplitude1: 0.076, amplitude2: 0.028, frequency1: 0.013, frequency2: 0.026,
    speed1: 0.72, speed2: 1.12, damping: 0.04, standing: 1, packet: 0,
    pulse: 0, phaseShift: 0, barrier: 0,
  },
  'computer-science': {
    amplitude1: 0.082, amplitude2: 0.034, frequency1: 0.016, frequency2: 0.027,
    speed1: 1.05, speed2: 0.72, damping: 0.11, standing: 0, packet: 1,
    pulse: 0, phaseShift: 0, barrier: 0,
  },
  biology: {
    amplitude1: 0.055, amplitude2: 0.022, frequency1: 0.0075, frequency2: 0.012,
    speed1: 0.48, speed2: 0.34, damping: 0.07, standing: 0, packet: 0,
    pulse: 1, phaseShift: 0, barrier: 0,
  },
  philosophy: {
    amplitude1: 0.07, amplitude2: 0.033, frequency1: 0.010, frequency2: 0.019,
    speed1: 0.64, speed2: 0.62, damping: 0.09, standing: 0.35, packet: 0,
    pulse: 0, phaseShift: 0.6, barrier: 0,
  },
};

export function routeWaveAroundText(x: number, y: number, rect: TextRect, padding = 48): number {
  const top = rect.top - padding;
  const bottom = rect.bottom + padding;
  if (x < rect.left - padding || x > rect.right + padding || y < top || y > bottom) return y;

  const leftProgress = Math.max(0, Math.min(1, (x - (rect.left - padding)) / padding));
  const rightProgress = Math.max(0, Math.min(1, ((rect.right + padding) - x) / padding));
  const smooth = (value: number) => value * value * (3 - 2 * value);
  const strength = Math.min(smooth(leftProgress), smooth(rightProgress));
  const boundary = y - top <= bottom - y ? top : bottom;
  return y + (boundary - y) * strength;
}

export function interpolateWaveParams(from: WaveParams, to: WaveParams, progress: number): WaveParams {
  const t = Math.max(0, Math.min(1, progress));
  if (t === 0) return from;
  if (t === 1) return to;
  const eased = t * t * (3 - 2 * t);
  const result = {} as WaveParams;
  for (const key of Object.keys(to) as Array<keyof WaveParams>) {
    result[key] = from[key] + (to[key] - from[key]) * eased;
  }
  return result;
}

function categoryFromValue(value: string | undefined): WaveCategory {
  return value && value in WAVE_CATEGORY_PARAMS ? value as WaveCategory : 'physics';
}

/** A single low-cost ambient wave with category modes and local touch ripples. */
export function mountHeroField(canvas: HTMLCanvasElement): () => void {
  const maybeContext = canvas.getContext('2d', { alpha: true });
  if (!maybeContext) return () => {};
  const ctx = maybeContext;
  const styles = getComputedStyle(canvas);
  const amber = styles.getPropertyValue('--color-ship-original').trim();
  if (!amber) return () => {};

  const hero = canvas.closest<HTMLElement>('.hero');
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = motionQuery.matches;
  let width = 1;
  let height = 1;
  let time = 0;
  let last = 0;
  let nextFrameAt = 0;
  let rafId = 0;
  let running = false;
  let visible = true;
  let protectedRects: TextRect[] = [];

  const points: Point[] = Array.from({ length: CONTROL_POINT_COUNT }, () => ({ x: 0, y: 0 }));
  let category = categoryFromValue(
    hero?.querySelector<HTMLButtonElement>('[data-field-tab][aria-selected="true"]')?.dataset.waveCategory,
  );
  let params = { ...WAVE_CATEGORY_PARAMS[category] };
  let transitionFrom = { ...params };
  let transitionTo = { ...params };
  let transitionStart = 0;

  const ripple = { x: 0, y: 0, started: -Infinity, strength: 0 };

  function updateProtectedRects(): void {
    if (!hero) {
      protectedRects = [];
      return;
    }
    const canvasRect = canvas.getBoundingClientRect();
    protectedRects = Array.from(
      hero.querySelectorAll<HTMLElement>('[data-hero-copy], .field-tabs, .field-panel:not([hidden])'),
    ).map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        left: rect.left - canvasRect.left,
        right: rect.right - canvasRect.left,
        top: rect.top - canvasRect.top,
        bottom: rect.bottom - canvasRect.top,
      };
    });
  }

  function beginCategoryTransition(nextCategory: string | undefined): void {
    const next = categoryFromValue(nextCategory);
    if (next === category) return;
    category = next;
    transitionFrom = { ...params };
    transitionTo = { ...WAVE_CATEGORY_PARAMS[next] };
    transitionStart = performance.now();
    updateProtectedRects();
    if (reduced) {
      params = { ...transitionTo };
      draw();
    }
  }

  function waveOffset(x: number): number {
    const xNorm = x / Math.max(width, 1);
    const k1 = params.frequency1;
    const k2 = params.frequency2;
    const phase1 = k1 * x - params.speed1 * time;
    const phase2 = k2 * x - params.speed2 * time + params.phaseShift * Math.sin(time * 0.32);
    const wave1 = Math.sin(phase1);
    const wave2 = Math.sin(phase2);
    const travelling = params.amplitude1 * wave1 + params.amplitude2 * wave2;
    const standing =
      params.amplitude1 * Math.sin(k1 * x) * Math.cos(params.speed1 * time) +
      params.amplitude2 * Math.sin(k2 * x) * Math.cos(params.speed2 * time);

    const packetCenter = ((time * 56 + width * 0.08) % (width * 1.2)) - width * 0.1;
    const packetDistance = (x - packetCenter) / Math.max(44, width * 0.13);
    const packetEnvelope = Math.exp(-(packetDistance ** 2));
    const packet = packetEnvelope * travelling;
    const pulseEnvelope = 0.58 + 0.42 * (0.5 + 0.5 * Math.sin(time * 0.72 - 0.7));
    const biology = travelling * pulseEnvelope;

    let wave = travelling;
    wave += params.standing * (standing - travelling);
    wave += params.packet * (packet - travelling);
    wave += params.pulse * (biology - travelling);

    if (params.barrier > 0) {
      const copyRect = protectedRects.find((rect) => rect.right < width * 0.75 && rect.right > width * 0.2);
      const panelRect = protectedRects.find((rect) => rect.right >= width * 0.75);
      const barrierX = copyRect && panelRect ? (copyRect.right + panelRect.left) / 2 : width * 0.54;
      const distance = x - barrierX;
      const diffraction =
        Math.sin(Math.abs(distance) * 0.028 - time * 0.94) *
        Math.exp(-Math.abs(distance) / Math.max(60, width * 0.16)) *
        0.035;
      wave += params.barrier * diffraction;
    }

    const damping = Math.exp(-params.damping * xNorm * 0.42);
    return wave * damping * height;
  }

  function applyTouchRipple(point: Point): number {
    const age = Math.max(0, time - ripple.started);
    if (age > 2.8 || ripple.strength <= 0.001) return 0;
    const distance = point.x - ripple.x;
    const sigma = Math.max(54, width * 0.12);
    const envelope = Math.exp(-(distance * distance) / (2 * sigma * sigma));
    const decay = Math.exp(-params.damping * age * 2.4);
    const phase = Math.abs(distance) * 0.042 - age * 8.5;
    const verticalBias = (ripple.y - height * 0.5) * 0.08 * envelope;
    return (Math.sin(phase) * height * 0.045 + verticalBias) * envelope * decay * ripple.strength;
  }

  function draw(): void {
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const baseline = height * 0.52;
    for (let index = 0; index < CONTROL_POINT_COUNT; index += 1) {
      const point = points[index]!;
      point.x = (index / (CONTROL_POINT_COUNT - 1)) * width;
      let y = baseline + waveOffset(point.x) + applyTouchRipple(point);
      for (const rect of protectedRects) y = routeWaveAroundText(point.x, y, rect, 56);
      point.y = y;
    }

    ctx.beginPath();
    ctx.moveTo(points[0]!.x, points[0]!.y);
    for (let index = 0; index < points.length - 1; index += 1) {
      const previous = points[Math.max(0, index - 1)]!;
      const start = points[index]!;
      const end = points[index + 1]!;
      const next = points[Math.min(points.length - 1, index + 2)]!;
      const control1X = start.x + (end.x - previous.x) / 6;
      const control1Y = start.y + (end.y - previous.y) / 6;
      const control2X = end.x - (next.x - start.x) / 6;
      const control2Y = end.y - (next.y - start.y) / 6;
      ctx.bezierCurveTo(control1X, control1Y, control2X, control2Y, end.x, end.y);
    }
    ctx.strokeStyle = amber;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    updateProtectedRects();
    draw();
  }

  function frame(now: number): void {
    rafId = 0;
    if (!running || document.visibilityState === 'hidden') return;
    rafId = requestAnimationFrame(frame);
    if (now + 1 < nextFrameAt) return;
    nextFrameAt += 1000 / 60;
    if (nextFrameAt <= now) nextFrameAt = now + 1000 / 60;

    const delta = Math.min(Math.max((now - last) / 1000, 0), 0.033);
    last = now;
    time += delta;
    if (now - transitionStart < TRANSITION_MS) {
      params = interpolateWaveParams(transitionFrom, transitionTo, (now - transitionStart) / TRANSITION_MS);
    } else if (params !== transitionTo) {
      params = transitionTo;
    }
    draw();
  }

  function start(): void {
    if (running || reduced || !visible || document.visibilityState === 'hidden') return;
    running = true;
    last = performance.now();
    nextFrameAt = last + 1000 / 60;
    draw();
    rafId = requestAnimationFrame(frame);
  }

  function stop(): void {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function setDisturbance(clientX: number, clientY: number): void {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < 0 || x > rect.width || y < 0 || y > rect.height) return;
    ripple.x = x;
    ripple.y = y;
    ripple.started = time;
    ripple.strength = 1;
    if (reduced) draw();
  }

  function onMouseMove(event: MouseEvent): void {
    setDisturbance(event.clientX, event.clientY);
  }

  function onTouch(event: TouchEvent): void {
    const touch = event.touches[0];
    if (touch) setDisturbance(touch.clientX, touch.clientY);
  }

  function onFieldChange(event: Event): void {
    const customEvent = event as CustomEvent<{ category?: string }>;
    beginCategoryTransition(customEvent.detail?.category);
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === 'hidden') stop();
    else start();
  }

  function onMotionChange(): void {
    reduced = motionQuery.matches;
    if (reduced) {
      stop();
      draw();
    } else {
      start();
    }
  }

  hero?.addEventListener('fieldchange', onFieldChange);
  window.addEventListener('mousemove', onMouseMove, { passive: true });
  window.addEventListener('touchstart', onTouch, { passive: true });
  window.addEventListener('touchmove', onTouch, { passive: true });
  motionQuery.addEventListener('change', onMotionChange);
  document.addEventListener('visibilitychange', onVisibilityChange);

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  if (hero) resizeObserver.observe(hero);
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    if (visible) start();
    else stop();
  }, { threshold: 0.05 });
  intersectionObserver.observe(canvas);

  resize();
  start();

  return () => {
    stop();
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    hero?.removeEventListener('fieldchange', onFieldChange);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('touchstart', onTouch);
    window.removeEventListener('touchmove', onTouch);
    motionQuery.removeEventListener('change', onMotionChange);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
