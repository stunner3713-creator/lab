const TAU = Math.PI * 2;

/**
 * Lightweight decorative wave lattice for the dashboard hero.
 * It has no physical meaning: it only reacts to pointer motion.
 */
export function mountHeroField(canvas: HTMLCanvasElement): () => void {
  const maybeContext = canvas.getContext('2d');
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
  let running = false;
  let visible = true;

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

    const px = pointer.x * width;
    const py = pointer.y * height;
    // Keep the accent halo tight around the pointer so it stays a local cue.
    const haloSigma = Math.max(48, Math.min(width, height) * 0.09);
    const spacing = Math.max(22, Math.min(30, width / 22));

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
        const ripple = Math.sin(dist * 0.055 - time * 3.6) * halo * 11;
        const nx = dist > 0.001 ? dx / dist : 0;
        const ny = dist > 0.001 ? dy / dist : 0;

        // Neutral lattice by default; the accent only marks the pointer field.
        const highlighted = halo > 0.08;
        ctx.fillStyle = highlighted ? accent : baseDotColor;
        ctx.globalAlpha = highlighted ? 0.3 + halo * 0.6 : 0.42;
        ctx.beginPath();
        ctx.arc(
          gx + nx * ripple * 0.55,
          baseY + ny * ripple * 0.55,
          1.05 + halo * 1.25,
          0,
          TAU,
        );
        ctx.fill();
      }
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
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    draw();
  }

  function frame(now: number): void {
    rafId = 0;
    if (!running) return;

    const delta = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += delta;

    const ease = 1 - Math.exp(-delta * 7);
    pointer.x += (pointer.targetX - pointer.x) * ease;
    pointer.y += (pointer.targetY - pointer.y) * ease;
    pointer.active += (pointer.targetActive - pointer.active) * ease;

    draw();
    rafId = requestAnimationFrame(frame);
  }

  function start(): void {
    if (running || reduced || !visible || document.hidden) return;
    running = true;
    last = performance.now();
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
