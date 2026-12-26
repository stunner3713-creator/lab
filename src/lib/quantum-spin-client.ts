import { measureSpin, precessSpin, spinProbabilities, type SpinAxis, type SpinState } from '../physics/quantum-spin';
import type { HydrogenOrbital } from '../physics/hydrogen-orbitals';
import { drawQuantumSpin } from '../sims/quantum-spin';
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
  const timeInput = query<HTMLInputElement>('[data-precession-time]');
  const axisGroup = query<HTMLElement>('[data-axis-group]');
  const presetGroup = query<HTMLElement>('[data-preset-group]');
  const orbitalGroup = query<HTMLElement>('[data-orbital-group]');
  const axisButtons = Array.from(axisGroup.querySelectorAll<HTMLButtonElement>('[data-axis]'));
  const presetButtons = Array.from(presetGroup.querySelectorAll<HTMLButtonElement>('[data-preset]'));
  const orbitalButtons = Array.from(orbitalGroup.querySelectorAll<HTMLButtonElement>('[data-orbital]'));

  let baseState: SpinState = { theta: Math.PI / 2, phi: Math.PI / 2 };
  let state: SpinState = { ...baseState };
  let elapsedNs = 0;
  const fieldTesla = 1e-3;
  let axis: SpinAxis = 'z';
  let orbital: HydrogenOrbital = '1s';
  let hits = 0;
  const outcomeCounts: Record<SpinAxis, { total: number; plus: number }> = {
    x: { total: 0, plus: 0 }, y: { total: 0, plus: 0 }, z: { total: 0, plus: 0 },
  };
  let sequence = 'Single analyzer · current axis Z';
  let visible = false;
  let frame = 0;
  let destroyed = false;

  function scheduleDraw() {
    if (visible && !frame) {
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!destroyed) drawQuantumSpin(canvas, state, orbital, axis, outcomeCounts[axis]);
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

  function sync() {
    const z = spinProbabilities(state, 'z');
    const selectedAxis = spinProbabilities(state, axis);
    const coherence = [z.up, z.down].reduce((sum, probability) => sum - (probability ? probability * Math.log2(probability) : 0), 0);
    query<HTMLOutputElement>('[data-theta-readout]').value = `${(state.theta / degrees).toFixed(1)}°`;
    query<HTMLOutputElement>('[data-phi-readout]').value = `${((state.phi % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) / degrees).toFixed(1)}°`;
    query<HTMLOutputElement>('[data-time-readout]').value = `${elapsedNs.toFixed(1)} ns`;
    query<HTMLOutputElement>('[data-prob-up]').value = z.up.toFixed(3);
    query<HTMLOutputElement>('[data-prob-down]').value = z.down.toFixed(3);
    query<HTMLOutputElement>('[data-vn-entropy]').value = '0.000 bit';
    query<HTMLOutputElement>('[data-coherence]').value = `${coherence.toFixed(3)} bit`;
    const axisCounts = outcomeCounts[axis];
    query<HTMLOutputElement>('[data-clicks]').value = `${hits} total · ${axisCounts.plus}/${axisCounts.total} +${axis}`;
    query<HTMLOutputElement>('[data-eigenstate]').value = Math.abs(selectedAxis.up - 1) < 1e-9
      ? `+${axis.toUpperCase()} EIGENSTATE`
      : Math.abs(selectedAxis.up) < 1e-9 ? `−${axis.toUpperCase()} EIGENSTATE` : 'SUPERPOSITION';
    query<HTMLElement>('[data-sequence-status]').textContent = sequence;
    const url = new URL(window.location.href);
    serializeQuantumSpinState(url.searchParams, { spin: baseState, axis, elapsedNs, orbital });
    history.replaceState(null, '', url);
    scheduleDraw();
  }

  const onAngles = () => {
    baseState = { theta: Number(thetaInput.value) * degrees, phi: Number(phiInput.value) * degrees };
    state = precessSpin(baseState, elapsedNs * 1e-9, fieldTesla);
    sync();
  };
  const onTime = () => {
    elapsedNs = Number(timeInput.value);
    state = precessSpin(baseState, elapsedNs * 1e-9, fieldTesla);
    sync();
  };
  thetaInput.addEventListener('input', onAngles);
  phiInput.addEventListener('input', onAngles);
  timeInput.addEventListener('input', onTime);

  const onAxisKey = (event: KeyboardEvent) => handleSegmentedKeydown(event, axisButtons, (button) => {
    axis = button.dataset.axis as SpinAxis;
    setSelected(axisButtons, button);
    sync();
  });
  const onAxisClick = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-axis]');
    if (!button) return;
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
    const angles = presetValues[button.dataset.preset ?? 'equal'];
    thetaInput.value = String(angles[0]);
    phiInput.value = String(angles[1]);
    setSelected(presetButtons, button);
    onAngles();
  };
  const onPresetKey = (event: KeyboardEvent) => handleSegmentedKeydown(event, presetButtons, onPresetSelect);
  const onPresetClick = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-preset]');
    if (button) onPresetSelect(button);
  };
  presetGroup.addEventListener('keydown', onPresetKey);
  presetGroup.addEventListener('click', onPresetClick);

  const onOrbitalSelect = (button: HTMLButtonElement) => {
    orbital = button.dataset.orbital as HydrogenOrbital;
    setSelected(orbitalButtons, button);
    sync();
  };
  const onOrbitalKey = (event: KeyboardEvent) => handleSegmentedKeydown(event, orbitalButtons, onOrbitalSelect);
  const onOrbitalClick = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-orbital]');
    if (button) onOrbitalSelect(button);
  };
  orbitalGroup.addEventListener('keydown', onOrbitalKey);
  orbitalGroup.addEventListener('click', onOrbitalClick);

  const onMeasurement = () => {
    const result = measureSpin(state, axis);
    state = result.state;
    baseState = { ...state };
    elapsedNs = 0;
    timeInput.value = '0';
    thetaInput.value = String(state.theta / degrees);
    phiInput.value = String(((state.phi % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)) / degrees);
    hits += 1;
    outcomeCounts[axis].total += 1;
    if (result.outcome === 1) outcomeCounts[axis].plus += 1;
    sync();
  };
  const onStream = () => {
    let plus = 0;
    for (let index = 0; index < 1000; index += 1) {
      if (measureSpin(state, axis).outcome === 1) plus += 1;
    }
    hits += 1000;
    outcomeCounts[axis].total += 1000;
    outcomeCounts[axis].plus += plus;
    sync();
  };
  const onSequence = () => {
    let finalPlus = 0;
    for (let index = 0; index < 1000; index += 1) {
      let prepared = state;
      for (const measurementAxis of ['z', 'x', 'z'] as const) {
        const result = measureSpin(prepared, measurementAxis);
        outcomeCounts[measurementAxis].total += 1;
        if (result.outcome === 1) outcomeCounts[measurementAxis].plus += 1;
        prepared = result.state;
      }
      if (Math.cos(prepared.theta) > 0) finalPlus += 1;
    }
    hits += 3000;
    sequence = `Z → X → Z · final +Z ${finalPlus}/1000 (${(finalPlus / 10).toFixed(1)}%)`;
    sync();
  };
  const onReset = () => {
    hits = 0;
    for (const counts of Object.values(outcomeCounts)) { counts.total = 0; counts.plus = 0; }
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
    if (event.clientX - rect.left < rect.width / 2) canvas.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent) => {
    if ((event.buttons & 1) === 0) return;
    const rect = canvas.getBoundingClientRect();
    const localX = event.clientX - rect.left;
    const localY = event.clientY - rect.top;
    const cx = rect.width / 4;
    const cy = rect.height / 2;
    const radius = Math.max(22, Math.min(rect.width / 2 * 0.38, rect.height * 0.39));
    if (localX >= rect.width / 2 || Math.hypot(localX - cx, localY - cy) > radius * 1.1) return;
    const nx = clamp((localX - cx) / radius, -1, 1);
    const nz = clamp(-(localY - cy) / radius, -1, 1);
    baseState = { theta: Math.acos(nz), phi: nx < 0 ? Math.PI : 0 };
    thetaInput.value = String(Math.round(baseState.theta / degrees));
    phiInput.value = String(Math.round(baseState.phi / degrees));
    state = precessSpin(baseState, elapsedNs * 1e-9, fieldTesla);
    sync();
  };
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);

  const url = new URL(window.location.href);
  const restored = parseQuantumSpinState(url.searchParams);
  baseState = restored.spin;
  elapsedNs = restored.elapsedNs;
  axis = restored.axis;
  orbital = restored.orbital;
  thetaInput.value = String(baseState.theta / degrees);
  phiInput.value = String(((baseState.phi % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)) / degrees);
  timeInput.value = String(elapsedNs);
  state = precessSpin(baseState, elapsedNs * 1e-9, fieldTesla);
  const activeAxis = axisButtons.find((button) => button.dataset.axis === axis);
  const activeOrbital = orbitalButtons.find((button) => button.dataset.orbital === orbital);
  if (activeAxis) setSelected(axisButtons, activeAxis);
  if (activeOrbital) setSelected(orbitalButtons, activeOrbital);
  sync();

  const observer = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    scheduleDraw();
  }, { threshold: 0.01 });
  observer.observe(canvas);
  const resizeObserver = new ResizeObserver(scheduleDraw);
  resizeObserver.observe(canvas);
  const onVisibilityChange = () => {
    visible = !document.hidden && canvas.getBoundingClientRect().bottom > 0 && canvas.getBoundingClientRect().top < window.innerHeight;
    scheduleDraw();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  return {
    destroy() {
      destroyed = true;
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      thetaInput.removeEventListener('input', onAngles);
      phiInput.removeEventListener('input', onAngles);
      timeInput.removeEventListener('input', onTime);
      axisGroup.removeEventListener('keydown', onAxisKey);
      axisGroup.removeEventListener('click', onAxisClick);
      presetGroup.removeEventListener('keydown', onPresetKey);
      presetGroup.removeEventListener('click', onPresetClick);
      orbitalGroup.removeEventListener('keydown', onOrbitalKey);
      orbitalGroup.removeEventListener('click', onOrbitalClick);
      measureButton.removeEventListener('click', onMeasurement);
      streamButton.removeEventListener('click', onStream);
      sequenceButton.removeEventListener('click', onSequence);
      resetButton.removeEventListener('click', onReset);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
    },
  };
}
