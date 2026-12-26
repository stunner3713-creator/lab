const TAU = Math.PI * 2;
const MOBILE_BREAKPOINT = 768;
const MAX_PIXEL_RATIO = 1.5;

interface TextRect { left: number; right: number; top: number; bottom: number }

export function routeWaveAroundText(x: number, y: number, rect: TextRect, padding = 14): number {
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

/**
 * Lightweight decorative wave lattice for the gallery hero.
 * It has no physical meaning: it only reacts to pointer motion.
 */
export function mountHeroField(canvas: HTMLCanvasElement): () => void {
  const maybeContext = canvas.getContext('2d', { alpha: true });
  if (!maybeContext) return () => {};
  const ctx: CanvasRenderingContext2D = maybeContext;

  const styles = getComputedStyle(canvas);
  const accent = styles.getPropertyValue('--color-accent').trim();
  const neutral = styles.getPropertyValue('--color-muted').trim();
  if (!accent) return () => {};

  const baseDotColor = neutral || accent;

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = motionQuery.matches;

  let width = 1;
  let height = 1;
  let time = 0;
  let rafId = 0;
  let last = 0;
  let nextFrameAt = 0;
  let running = false;
  let visible = true;

  // Reused scratch buffer for the few accent dots near the pointer.
  const accentDots: number[] = [];

  const pointer = {
    x: 0.5,
    y: 0.5,
    targetX: 0.5,
    targetY: 0.5,
    active: 0,
    targetActive: 0,
  };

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

    const narrow = window.innerWidth < MOBILE_BREAKPOINT;
    // Phones get a much sparser lattice so the decorative layer stays cheap.
    const spacing = narrow
      ? Math.max(36, Math.min(48, width / 9))
      : Math.max(22, Math.min(30, width / 22));
    const dotRadius = narrow ? 1.15 : 1.05;

    const px = pointer.x * width;
    const py = pointer.y * height;
    const canvasRect = canvas.getBoundingClientRect();
    const hero = canvas.closest('.hero');
    const protectedRects = Array.from(
      hero?.querySelectorAll<HTMLElement>('[data-hero-copy], .field-tabs, .field-panel:not([hidden])') ?? [],
    ).map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        left: rect.left - canvasRect.left,
        right: rect.right - canvasRect.left,
        top: rect.top - canvasRect.top,
        bottom: rect.bottom - canvasRect.top,
      };
    });
    // Keep the accent halo tight around the pointer so it stays a local cue.
    const haloSigma = Math.max(48, Math.min(width, height) * 0.09);

    // Batch the neutral lattice into one path: one fill call per frame.
    accentDots.length = 0;
    let neutralDots = 0;
    ctx.beginPath();

    for (let gy = spacing * 0.5; gy < height; gy += spacing) {
      for (let gx = spacing * 0.5; gx < width; gx += spacing) {
        const wave =
          Math.sin(gx * 0.021 + time * 0.75 + gy * 0.006) * 3 +
          Math.sin(gx * 0.011 - gy * 0.014 - time * 0.5) * 2.1;
        const baseY = gy + wave;

        const dx = gx - px;
        const dy = baseY - py;
        const dist = Math.hypot(dx, dy);
        const halo =
          pointer.active *
          Math.exp(-(dist * dist) / (2 * haloSigma * haloSigma));

        // Neutral lattice by default; the accent only marks the pointer field.
        if (halo > 0.08) {
          const ripple = Math.sin(dist * 0.055 - time * 3.6) * halo * 11;
          const nx = dist > 0.001 ? dx / dist : 0;
          const ny = dist > 0.001 ? dy / dist : 0;
          accentDots.push(
            gx + nx * ripple * 0.55,
            baseY + ny * ripple * 0.55,
            dotRadius + halo * 1.25,
            0.3 + halo * 0.6,
          );
          continue;
        }

        neutralDots += 1;
        ctx.moveTo(gx + dotRadius, baseY);
        ctx.arc(gx, baseY, dotRadius, 0, TAU);
      }
    }

    if (neutralDots > 0) {
      ctx.fillStyle = baseDotColor;
      ctx.globalAlpha = 0.42;
      ctx.fill();
    }

    ctx.fillStyle = accent;
    for (let i = 0; i < accentDots.length; i += 4) {
      ctx.globalAlpha = accentDots[i + 3]!;
      ctx.beginPath();
      ctx.arc(accentDots[i]!, accentDots[i + 1]!, accentDots[i + 2]!, 0, TAU);
      ctx.fill();
    }

    // One reference curve through the lattice.
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.38;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();

    const baseLine = height * 0.5;
    for (let x = -4; x <= width + 4; x += 4) {
      let y =
        baseLine +
        Math.sin(x * 0.017 + time * 0.95) * height * 0.05 +
        Math.sin(x * 0.0085 - time * 0.6) * height * 0.032;

      const dx = x - px;
      const dy = y - py;
      const dist = Math.hypot(dx, dy);
      const halo =
        pointer.active *
        Math.exp(-(dist * dist) / (2 * haloSigma * haloSigma));
      const ripple = Math.sin(dist * 0.055 - time * 3.6) * halo * 11;
      if (dist > 0.001) y += (dy / dist) * ripple * 0.55;
      for (const rect of protectedRects) y = routeWaveAroundText(x, y, rect, 56);

      if (x === -4) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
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
    draw();
  }

  const FRAME_INTERVAL = 1000 / 60;

  function frame(now: number): void {
    rafId = 0;
    if (!running) return;
    rafId = requestAnimationFrame(frame);

    // Lock drawing to 60 FPS even on 90/120 Hz displays.
    if (now + 1 < nextFrameAt) return;
    nextFrameAt += FRAME_INTERVAL;
    if (nextFrameAt <= now) nextFrameAt = now + FRAME_INTERVAL;

    const delta = Math.min(Math.max((now - last) / 1000, 0), 0.033);
    last = now;
    time += delta;

    const ease = 1 - Math.exp(-delta * 7);
    pointer.x += (pointer.targetX - pointer.x) * ease;
    pointer.y += (pointer.targetY - pointer.y) * ease;
    pointer.active += (pointer.targetActive - pointer.active) * ease;

    draw();
  }

  function start(): void {
    if (running || reduced || !visible || document.hidden) return;
    running = true;
    last = performance.now();
    nextFrameAt = last + FRAME_INTERVAL;
    // Paint the first frame synchronously, then continue on animation frames.
    draw();
    rafId = requestAnimationFrame(frame);
  }

  function stop(): void {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  // The canvas sits behind the hero content, so track the pointer on the window
  // and map it into canvas coordinates.
  function setPointerFromEvent(event: PointerEvent): void {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) {
      onPointerLeave();
      return;
    }

    pointer.targetX = x;
    pointer.targetY = y;
    pointer.targetActive = 1;

    if (reduced) {
      pointer.x = x;
      pointer.y = y;
      pointer.active = 1;
      draw();
    }
  }

  function onPointerLeave(): void {
    pointer.targetActive = 0;
    if (reduced) {
      pointer.active = 0;
      draw();
    }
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

  function onVisibilityChange(): void {
    if (document.hidden) stop();
    else start();
  }

  window.addEventListener('pointermove', setPointerFromEvent, { passive: true });
  window.addEventListener('pointercancel', onPointerLeave);
  window.addEventListener('blur', onPointerLeave);
  motionQuery.addEventListener('change', onMotionChange);
  document.addEventListener('visibilitychange', onVisibilityChange);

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

  resize();
  start();

  return () => {
    stop();
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    window.removeEventListener('pointermove', setPointerFromEvent);
    window.removeEventListener('pointercancel', onPointerLeave);
    window.removeEventListener('blur', onPointerLeave);
    motionQuery.removeEventListener('change', onMotionChange);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
