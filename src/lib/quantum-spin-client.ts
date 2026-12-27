import { larmorAngularFrequency, measureSpin, precessSpin, sampleSternGerlachCascade, spinProbabilities, type SpinAxis, type SpinState } from '../physics/quantum-spin';
import { drawQuantumStateAnalyzer } from '../sims/quantum-state-analyzer';
import { handleSegmentedKeydown } from './segmented-control';
import { parseQuantumSpinState, serializeQuantumSpinState } from './quantum-spin-state';

const degrees = Math.PI / 180;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function mountQuantumSpin(root: HTMLElement, canvas: HTMLCanvasElement) {
  const query = <T extends HTMLElement>(selector: string) => {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Quantum spin control is missing ${selector}.`);
    return element;
  };
  const thetaInput = query<HTMLInputElement>('[data-angle="theta"]');
  const phiInput = query<HTMLInputElement>('[data-angle="phi"]');
  const timeReadout = query<HTMLOutputElement>('[data-time-readout]');
  const precessionButton = query<HTMLButtonElement>('[data-action="precession"]');
  const sequenceExplanation = query<HTMLParagraphElement>('[data-sequence-explanation]');
  const axisGroup = query<HTMLElement>('[data-axis-group]');
  const presetGroup = query<HTMLElement>('[data-preset-group]');
  const axisButtons = Array.from(axisGroup.querySelectorAll<HTMLButtonElement>('[data-axis]'));
  const presetButtons = Array.from(presetGroup.querySelectorAll<HTMLButtonElement>('[data-preset]'));

  let baseState: SpinState = { theta: Math.PI / 2, phi: Math.PI / 2 };
  let state: SpinState = { ...baseState };
  let elapsedSeconds = 0;
  // 100 pT gives a visible Larmor period (~0.357 s) without changing wall-clock time.
  const fieldTesla = 1e-10;
  const omega = larmorAngularFrequency(fieldTesla);
  let axis: SpinAxis = 'z';
  let sequenceMode = false;
  let playing = false;
  let lastFrameTime = 0;
  let lastUrlSync = 0;
  let cameraYaw = 0.58;
  let cameraElevation = 0.34;
  let dragMode: 'none' | 'camera' = 'none';
  let pointerX = 0;
  let pointerY = 0;
  let measurementFlashUntil = 0;
  let flashTimer = 0;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let hits = 0;
  const outcomeCounts: Record<SpinAxis, { total: number; plus: number }> = {
    x: { total: 0, plus: 0 }, y: { total: 0, plus: 0 }, z: { total: 0, plus: 0 },
  };
  const outcomeEvents: Record<SpinAxis, (1 | -1)[]> = { x: [], y: [], z: [] };
  let sequence = 'Single analyzer · current axis Z';
  let visible = true;
  let frame = 0;
  let destroyed = false;

  function writeUrl() {
    const url = new URL(window.location.href);
    serializeQuantumSpinState(url.searchParams, { spin: baseState, axis, elapsedSeconds });
    history.replaceState(null, '', url);
  }

  function scheduleDraw() {
    if (visible && !frame) {
      frame = requestAnimationFrame((now) => {
        frame = 0;
        if (destroyed) return;
        if (playing) {
          if (lastFrameTime) elapsedSeconds += Math.max(0, now - lastFrameTime) / 1000;
          lastFrameTime = now;
          state = precessSpin(baseState, elapsedSeconds, fieldTesla);
          sync(false, false);
          if (now - lastUrlSync > 250) { writeUrl(); lastUrlSync = now; }
        } else lastFrameTime = 0;
        const flash = reducedMotion.matches ? (measurementFlashUntil > now ? 1 : 0) : Math.max(0, Math.min(1, (measurementFlashUntil - now) / 420));
        drawQuantumStateAnalyzer(canvas, state, axis, {
          counts: outcomeCounts[axis],
          events: outcomeEvents[axis],
          measurementFlash: flash,
          phaseTravel: omega * elapsedSeconds,
        }, { yaw: cameraYaw, elevation: cameraElevation }, reducedMotion.matches ? 0 : now);
        if (visible && (playing || !reducedMotion.matches)) scheduleDraw();
      });
    }
  }

  function setSelected(buttons: HTMLButtonElement[], selected: HTMLButtonElement) {
    for (const button of buttons) {
      const active = button === selected;
      button.setAttribute('aria-checked', String(active));
      button.tabIndex = active ? 0 : -1;
    }
  }

  function selectCustomPreset() {
    const custom = presetButtons.find((button) => button.dataset.preset === 'custom');
    if (custom) setSelected(presetButtons, custom);
  }

  function sync(updateUrl = true, draw = true) {
    const selectedAxis = spinProbabilities(state, axis);
    const z = spinProbabilities(state, 'z');
    const coherence = [z.up, z.down].reduce((sum, probability) => sum - (probability ? probability * Math.log2(probability) : 0), 0);
    const thetaDegrees = (baseState.theta / degrees).toFixed(1);
    const displayedPhaseDegrees = (state.phi % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) / degrees;
    const phiDegrees = displayedPhaseDegrees.toFixed(1);
    query<HTMLOutputElement>('[data-theta-readout]').value = `${thetaDegrees}°`;
    phiInput.value = displayedPhaseDegrees.toFixed(1);
    query<HTMLOutputElement>('[data-phi-readout]').value = `${phiDegrees}°`;
    timeReadout.value = `${elapsedSeconds.toFixed(3)} s`;
    const eigenstate = Math.abs(selectedAxis.up - 1) < 1e-9 || Math.abs(selectedAxis.up) < 1e-9;
    const banner = root.querySelector<HTMLElement>('[data-banner]');
    if (banner) banner.dataset.regime = eigenstate ? 'eigenstate' : 'superposition';
    const bannerTag = root.querySelector<HTMLElement>('[data-spin-banner-tag]');
    if (bannerTag) {
      bannerTag.textContent = eigenstate
        ? `[${axis.toUpperCase()} EIGENSTATE]`
        : `[SUPERPOSITION · ${axis.toUpperCase()}]`;
    }
    const bannerFlow = root.querySelector<HTMLElement>('[data-spin-banner-text]');
    if (bannerFlow) {
      bannerFlow.textContent = `Axis ${axis.toUpperCase()} · P+ ${selectedAxis.up.toFixed(3)} / P− ${selectedAxis.down.toFixed(3)}`;
    }
    const hwTheta = root.querySelector<HTMLElement>('[data-spin-hw-theta]');
    if (hwTheta) hwTheta.textContent = `θ ${thetaDegrees}°`;
    const hwPhi = root.querySelector<HTMLElement>('[data-spin-hw-phi]');
    if (hwPhi) hwPhi.textContent = `φ ${phiDegrees}°`;
    const hwAxis = root.querySelector<HTMLElement>('[data-spin-hw-axis]');
    if (hwAxis) hwAxis.textContent = `AXIS ${axis.toUpperCase()}`;
    const hwLed = root.querySelector<HTMLElement>('[data-hw-led]');
    if (hwLed) hwLed.dataset.state = eigenstate ? 'eigenstate' : 'superposition';
    query<HTMLOutputElement>('[data-prob-up]').value = selectedAxis.up.toFixed(3);
    query<HTMLOutputElement>('[data-prob-down]').value = selectedAxis.down.toFixed(3);
    const basisLabels: Record<SpinAxis, [string, string]> = {
      z: ['P(|↑z⟩)', 'P(|↓z⟩)'], x: ['P(|+x⟩)', 'P(|−x⟩)'], y: ['P(|+y⟩)', 'P(|−y⟩)'],
    };
    query<HTMLElement>('[data-prob-up-label]').firstChild!.textContent = `${basisLabels[axis][0]} `;
    query<HTMLElement>('[data-prob-down-label]').firstChild!.textContent = `${basisLabels[axis][1]} `;
    query<HTMLOutputElement>('[data-vn-entropy]').value = '0.000 bit';
    query<HTMLOutputElement>('[data-coherence]').value = `${coherence.toFixed(3)} bit`;
    const axisCounts = outcomeCounts[axis];
    query<HTMLOutputElement>('[data-clicks]').value = `${hits} total · ${axisCounts.plus}/${axisCounts.total} +${axis}`;
    query<HTMLElement>('[data-eigenstate]').textContent = Math.abs(selectedAxis.up - 1) < 1e-9
      ? `+${axis.toUpperCase()} EIGENSTATE`
      : Math.abs(selectedAxis.up) < 1e-9 ? `−${axis.toUpperCase()} EIGENSTATE` : 'SUPERPOSITION';
    query<HTMLElement>('[data-sequence-status]').textContent = sequenceMode ? sequence : `Single analyzer · current axis ${axis.toUpperCase()}`;
    sequenceExplanation.hidden = !sequenceMode;
    query<HTMLElement>('[data-axis-summary]').textContent = `${axis.toUpperCase()}-BASIS · EXACT PROBABILITY / ACCUMULATED EVENTS`;
    precessionButton.textContent = playing ? 'Pause' : 'Play';
    precessionButton.setAttribute('aria-pressed', String(playing));
    query<HTMLCanvasElement>('[data-spin-canvas]').setAttribute('aria-label', `Interactive Bloch sphere with the ${axis.toUpperCase()} measurement axis highlighted, exact ${axis.toUpperCase()}-basis Born probabilities, and accumulated projective measurement events.`);
    if (updateUrl) writeUrl();
    if (draw) scheduleDraw();
  }

  const onAngles = () => {
    sequenceMode = false;
    selectCustomPreset();
    baseState = { theta: Number(thetaInput.value) * degrees, phi: Number(phiInput.value) * degrees };
    elapsedSeconds = 0;
    state = { ...baseState };
    sync();
  };
  thetaInput.addEventListener('input', onAngles);
  phiInput.addEventListener('input', onAngles);

  const onAxisKey = (event: KeyboardEvent) => handleSegmentedKeydown(event, axisButtons, (button) => {
    sequenceMode = false;
    axis = button.dataset.axis as SpinAxis;
    setSelected(axisButtons, button);
    sync();
  });
  const onAxisClick = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-axis]');
    if (!button) return;
    sequenceMode = false;
    axis = button.dataset.axis as SpinAxis;
    setSelected(axisButtons, button);
    sync();
  };
  axisGroup.addEventListener('keydown', onAxisKey);
  axisGroup.addEventListener('click', onAxisClick);

  const presetValues: Record<string, [number, number]> = {
    up: [0, 0], down: [180, 0], plus: [90, 0], minus: [90, 180], equal: [90, 90],
  };
  const onPresetSelect = (button: HTMLButtonElement) => {
    setSelected(presetButtons, button);
    const angles = presetValues[button.dataset.preset ?? ''];
    if (!angles) return;
    thetaInput.value = String(angles[0]);
    phiInput.value = String(angles[1]);
    onAngles();
    setSelected(presetButtons, button);
  };
  const onPresetKey = (event: KeyboardEvent) => handleSegmentedKeydown(event, presetButtons, onPresetSelect);
  const onPresetClick = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-preset]');
    if (button) onPresetSelect(button);
  };
  presetGroup.addEventListener('keydown', onPresetKey);
  presetGroup.addEventListener('click', onPresetClick);

  const onPrecession = () => {
    playing = !playing;
    lastFrameTime = 0;
    sync();
  };
  precessionButton.addEventListener('click', onPrecession);

  const onMeasurement = () => {
    sequenceMode = false;
    playing = false;
    const result = measureSpin(state, axis);
    state = result.state;
    baseState = { ...state };
    elapsedSeconds = 0;
    thetaInput.value = String(state.theta / degrees);
    phiInput.value = String(((state.phi % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)) / degrees);
    selectCustomPreset();
    hits += 1;
    outcomeCounts[axis].total += 1;
    if (result.outcome === 1) outcomeCounts[axis].plus += 1;
    outcomeEvents[axis].push(result.outcome);
    measurementFlashUntil = performance.now() + 420;
    if (reducedMotion.matches) {
      if (flashTimer) window.clearTimeout(flashTimer);
      flashTimer = window.setTimeout(() => { measurementFlashUntil = 0; flashTimer = 0; scheduleDraw(); }, 420);
    }
    sync();
  };
  const onStream = () => {
    sequenceMode = false;
    let plus = 0;
    for (let index = 0; index < 1000; index += 1) {
      const outcome = measureSpin(state, axis).outcome;
      if (outcome === 1) plus += 1;
      outcomeEvents[axis].push(outcome);
    }
    hits += 1000;
    outcomeCounts[axis].total += 1000;
    outcomeCounts[axis].plus += plus;
    sync();
  };
  const onSequence = () => {
    const cascade = sampleSternGerlachCascade(state, 1000);
    outcomeCounts.z.total += cascade.emitted + cascade.finalPlus + cascade.finalMinus;
    outcomeCounts.z.plus += cascade.stage1Plus + cascade.finalPlus;
    outcomeCounts.x.total += cascade.stage2Plus + cascade.stage2Minus;
    outcomeCounts.x.plus += cascade.stage2Plus;
    outcomeEvents.z.push(...cascade.stage1Events, ...cascade.finalEvents);
    outcomeEvents.x.push(...cascade.stage2Events);
    const transmitted = cascade.stage1Plus;
    hits += cascade.emitted + transmitted * 2;
    sequenceMode = true;
    sequence = transmitted > 0
      ? `Z → X → Z · final +Z ${cascade.finalPlus}/${transmitted} (${(100 * cascade.finalPlus / transmitted).toFixed(1)}%)`
      : 'Z → X → Z · no +Z atoms transmitted by stage 1';
    sync();
  };
  const onReset = () => {
    sequenceMode = false;
    hits = 0;
    for (const counts of Object.values(outcomeCounts)) { counts.total = 0; counts.plus = 0; }
    for (const events of Object.values(outcomeEvents)) events.length = 0;
    measurementFlashUntil = 0;
    if (flashTimer) { window.clearTimeout(flashTimer); flashTimer = 0; }
    sequence = 'Single analyzer · current axis Z';
    sync();
  };
  const measureButton = query<HTMLButtonElement>('[data-action="measure"]');
  const streamButton = query<HTMLButtonElement>('[data-action="stream"]');
  const sequenceButton = query<HTMLButtonElement>('[data-action="sequence"]');
  const resetButton = query<HTMLButtonElement>('[data-action="reset"]');
  measureButton.addEventListener('click', onMeasurement);
  streamButton.addEventListener('click', onStream);
  sequenceButton.addEventListener('click', onSequence);
  resetButton.addEventListener('click', onReset);

  const onPointerDown = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    const localX = event.clientX - rect.left;
    const localY = event.clientY - rect.top;
    const stacked = rect.width < 640;
    const panelWidth = stacked ? rect.width : rect.width / 2;
    const panelHeight = stacked ? rect.height / 2 : rect.height;
    const cx = stacked ? rect.width / 2 : rect.width / 4;
    const cy = stacked ? panelHeight / 2 : rect.height / 2;
    const radius = Math.max(30, Math.min(panelWidth * 0.34, panelHeight * 0.36));
    const onBlochPanel = stacked ? localY < panelHeight : localX < panelWidth;
    if (!onBlochPanel || Math.hypot(localX - cx, localY - cy) > radius * 1.25) return;
    dragMode = 'camera';
    pointerX = event.clientX;
    pointerY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (dragMode !== 'camera') return;
    const dx = event.clientX - pointerX;
    const dy = event.clientY - pointerY;
    pointerX = event.clientX;
    pointerY = event.clientY;
    cameraYaw += dx * 0.01;
    cameraElevation = clamp(cameraElevation + dy * 0.01, -1.25, 1.25);
    scheduleDraw();
  };
  const onPointerEnd = () => { dragMode = 'none'; };
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerEnd);
  canvas.addEventListener('pointercancel', onPointerEnd);

  const url = new URL(window.location.href);
  const restored = parseQuantumSpinState(url.searchParams);
  baseState = restored.spin;
  elapsedSeconds = restored.elapsedSeconds;
  axis = restored.axis;
  thetaInput.value = String(baseState.theta / degrees);
  phiInput.value = String(((baseState.phi % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)) / degrees);
  state = precessSpin(baseState, elapsedSeconds, fieldTesla);
  const activeAxis = axisButtons.find((button) => button.dataset.axis === axis);
  if (activeAxis) setSelected(axisButtons, activeAxis);
  const equalPreset = presetButtons.find((button) => button.dataset.preset === 'equal');
  if (equalPreset) setSelected(presetButtons, equalPreset);
  sync();

  const observer = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    if (visible) lastFrameTime = 0;
    scheduleDraw();
  }, { threshold: 0.01 });
  observer.observe(canvas);
  const resizeObserver = new ResizeObserver(scheduleDraw);
  resizeObserver.observe(canvas);
  const onVisibilityChange = () => {
    visible = !document.hidden && canvas.getBoundingClientRect().bottom > 0 && canvas.getBoundingClientRect().top < window.innerHeight;
    if (visible) lastFrameTime = 0;
    scheduleDraw();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  return {
    destroy() {
      destroyed = true;
      if (frame) cancelAnimationFrame(frame);
      if (flashTimer) window.clearTimeout(flashTimer);
      observer.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      thetaInput.removeEventListener('input', onAngles);
      phiInput.removeEventListener('input', onAngles);
      axisGroup.removeEventListener('keydown', onAxisKey);
      axisGroup.removeEventListener('click', onAxisClick);
      presetGroup.removeEventListener('keydown', onPresetKey);
      presetGroup.removeEventListener('click', onPresetClick);
      precessionButton.removeEventListener('click', onPrecession);
      measureButton.removeEventListener('click', onMeasurement);
      streamButton.removeEventListener('click', onStream);
      sequenceButton.removeEventListener('click', onSequence);
      resetButton.removeEventListener('click', onReset);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerEnd);
      canvas.removeEventListener('pointercancel', onPointerEnd);
    },
    refresh() {
      if (destroyed) return;
      visible = true;
      lastFrameTime = 0;
      scheduleDraw();
    },
  };
}
