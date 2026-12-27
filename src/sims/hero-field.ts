const TAU = Math.PI * 2;
const MAX_PIXEL_RATIO = 2;
const WAVE_MARGIN = 10;
const WAVE_SPREAD_MAX = 28;

export interface HeroWaveStage {
  centerY: number;
  amplitude: number;
  spread: number;
  freeTop: number;
}

interface HeroWaveLine {
  offset: number;
  amplitude: number;
  phase: number;
  speed: number;
  color: 'accent' | 'neutral';
  alpha: number;
  width: number;
}

const WAVE_LINES: readonly HeroWaveLine[] = [
  { offset: 0.48, amplitude: 0.7, phase: 2.1, speed: 0.62, color: 'neutral', alpha: 0.3, width: 1 },
  { offset: -0.44, amplitude: 0.82, phase: -1.25, speed: 0.74, color: 'neutral', alpha: 0.38, width: 1 },
  { offset: 0.2, amplitude: 0.92, phase: 0.62, speed: 0.92, color: 'accent', alpha: 0.28, width: 1.1 },
  { offset: -0.04, amplitude: 1, phase: 0, speed: 0.82, color: 'accent', alpha: 0.68, width: 1.6 },
];

/**
 * Number of wave crests across the hero. Wider viewports get more crests so
 * the wave keeps the same visual rhythm on phones, tablets and desktops.
 */
export function heroWaveCycles(width: number): number {
  return Math.min(4.4, Math.max(1.4, width / 360));
}

/**
 * Normalized wave displacement in [-1, 1] for xNorm in [0, 1].
 * Two travelling sine components keep the curve organic but deterministic.
 */
export function sampleHeroWave(
  xNorm: number,
  time: number,
  cycles: number,
  phase = 0,
  speed = 1,
): number {
  const theta = xNorm * cycles * TAU;
  const primary = Math.sin(theta - time * 0.82 * speed + phase);
  const harmonic = Math.sin(theta * 1.7 + time * 0.46 * speed + phase * 0.6 + 0.7);
  return primary * 0.72 + harmonic * 0.28;
}

/**
 * Places the wave in the empty band below the hero content. The amplitude
 * shrinks on short or narrow viewports so the whole band always fits.
 */
export function heroWaveStage(
  width: number,
  height: number,
  contentBottom: number,
): HeroWaveStage {
  const safeHeight = Math.max(1, height);
  const freeTop = Math.min(Math.max(0, contentBottom), safeHeight);
  const freeHeight = Math.max(1, safeHeight - freeTop);
  const spread = Math.min(WAVE_SPREAD_MAX, freeHeight * 0.11);
  const verticalBudget = freeHeight - 2 * spread - 2 * WAVE_MARGIN;
  const amplitude = Math.max(
    4,
    Math.min(
      width * 0.085,
      safeHeight * 0.075,
      64,
      Math.max(4, verticalBudget / 2),
    ),
  );

  return {
    centerY: freeTop + freeHeight / 2,
    amplitude,
    spread,
    freeTop,
  };
}

/**
 * Ambient wave band for the gallery hero. It sits behind the content, in the
 * clear strip below the catalog panel, and animates slowly with no pointer or
 * scroll handlers. With prefers-reduced-motion it draws one static frame.
 */
export function mountHeroField(canvas: HTMLCanvasElement): () => void {
  const maybeContext = canvas.getContext('2d', { alpha: true });
  if (!maybeContext) return () => {};
  const ctx: CanvasRenderingContext2D = maybeContext;

  const styles = getComputedStyle(canvas);
  const accent = styles.getPropertyValue('--color-accent').trim();
  const neutral = styles.getPropertyValue('--color-muted').trim();
  if (!accent) return () => {};
  const colors = { accent, neutral: neutral || accent };

  const hero = canvas.closest<HTMLElement>('.hero');
  const heroInner = hero?.querySelector<HTMLElement>('.hero-inner') ?? null;
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = motionQuery.matches;

  let width = 1;
  let height = 1;
  let contentBottom = 0;
  let time = 0;
  let rafId = 0;
  let last = 0;
  let nextFrameAt = 0;
  let running = false;
  let visible = true;

  function measureContent(): void {
    if (!heroInner) {
      contentBottom = height * 0.72;
      return;
    }
    const canvasRect = canvas.getBoundingClientRect();
    const innerRect = heroInner.getBoundingClientRect();
    contentBottom = innerRect.bottom - canvasRect.top;
  }

  function draw(): void {
    ctx.setTransform(
      canvas.width / width,
      0,
      0,
      canvas.height / height,
      0,
      0,
    );
    ctx.clearRect(0, 0, width, height);

    const stage = heroWaveStage(width, height, contentBottom);
    const cycles = heroWaveCycles(width);
    const step = Math.max(2, width / 480);

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (const line of WAVE_LINES) {
      const baseY =
        stage.centerY +
        line.offset * stage.spread;
      ctx.beginPath();
      for (let x = -step; x <= width + step; x += step) {
        const xNorm = x / width;
        const y =
          baseY +
          stage.amplitude *
            line.amplitude *
            sampleHeroWave(xNorm, time, cycles, line.phase, line.speed);
        if (x <= -step) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = colors[line.color];
      ctx.globalAlpha = line.alpha;
      ctx.lineWidth = line.width;
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
  }

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    // If the stylesheet has not applied, the canvas still uses its intrinsic
    // 300x150 layout size. Writing a bitmap larger than the hero in that state
    // would feed back into layout and grow the canvas until the browser rejects
    // it, so leave the default canvas alone until the hero styles are active.
    const style = getComputedStyle(canvas);
    const hostRect = hero?.getBoundingClientRect();
    if (style.position !== 'absolute') return;
    if (
      hostRect &&
      (rect.width > hostRect.width + 1 || rect.height > hostRect.height + 1)
    ) {
      return;
    }

    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    measureContent();
    draw();
  }

  const FRAME_INTERVAL = 1000 / 60;

  function frame(now: number): void {
    rafId = 0;
    if (!running) return;
    rafId = requestAnimationFrame(frame);

    // Keep the motion calm and the paint cost low on 90/120 Hz displays.
    if (now + 1 < nextFrameAt) return;
    nextFrameAt += FRAME_INTERVAL;
    if (nextFrameAt <= now) nextFrameAt = now + FRAME_INTERVAL;

    const delta = Math.min(Math.max((now - last) / 1000, 0), 0.033);
    last = now;
    time += delta;
    draw();
  }

  function start(): void {
    if (running || reduced || !visible || document.hidden) return;
    running = true;
    last = performance.now();
    nextFrameAt = last + FRAME_INTERVAL;
    rafId = requestAnimationFrame(frame);
  }

  function stop(): void {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function onMotionChange(): void {
    reduced = motionQuery.matches;
    if (reduced) {
      stop();
      time = 0;
      draw();
    } else {
      start();
    }
  }

  function onVisibilityChange(): void {
    if (document.hidden) stop();
    else start();
  }

  motionQuery.addEventListener('change', onMotionChange);
  document.addEventListener('visibilitychange', onVisibilityChange);

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  if (heroInner) resizeObserver.observe(heroInner);

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (visible) start();
      else stop();
    },
    { threshold: 0.05 },
  );
  intersectionObserver.observe(canvas);

  resize();
  start();

  return () => {
    stop();
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    motionQuery.removeEventListener('change', onMotionChange);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
