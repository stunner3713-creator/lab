import {
  BLACK_HOLE_INFORMATION_CONFIG,
  blackHoleInformationBanner,
  blackHoleInformationReadouts,
} from '../data/black-hole-information';
import { handleSegmentedKeydown } from './segmented-control';
import {
  LEGACY_QUERY_PARAMS,
  formulaStateFor,
  normalizeRunState,
  parseRunStateQuery,
  resetRunState,
  runStateEquals,
  runStateToQuery,
  selectModel,
  selectProgress,
  selectTilt,
  type BlackHoleInformationRunState,
  type InformationModel,
} from './black-hole-information-state';

export interface BlackHoleInformationControlState {
  playing: boolean;
  /** Incremented by Reset to clear Hawking quanta and return the playhead to τ = 0. */
  resetToken: number;
}

export interface BlackHoleInformationController {
  readonly root: HTMLElement;
  getRunState(): BlackHoleInformationRunState;
  subscribeRunState(
    listener: (state: BlackHoleInformationRunState) => void,
  ): () => void;
  getControls(): BlackHoleInformationControlState;
  subscribeControls(
    listener: (controls: BlackHoleInformationControlState) => void,
  ): () => void;
  setPlaying(playing: boolean): void;
  /** Manual scrub/kb override: pauses playback and sets evaporation progress. */
  setProgress(progress: number): void;
  /** Camera inclination from direct orbit dragging; quantized to the state grid. */
  setTilt(tilt: number): void;
  /** Write the latest state to the URL immediately (end of a drag). */
  flushUrl(): void;
  destroy(): void;
}

const controllers = new WeakMap<HTMLElement, BlackHoleInformationController>();

function requireElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Black-hole instrument is missing "${selector}".`);
  }
  return element;
}

function setText(root: ParentNode, selector: string, text: string): void {
  const element = root.querySelector<HTMLElement>(selector);
  if (element) element.textContent = text;
}

function isModel(value: string | undefined): value is InformationModel {
  return value === 'hawking' || value === 'unitary';
}

function formatProgress(value: number): string {
  return `${value.toFixed(1)} %`;
}

function formatTilt(value: number): string {
  return `${value.toFixed(0)} °`;
}

/**
 * Wire the black-hole information instrument: evaporation-progress and tilt
 * sliders, Hawking/Unitary model selector, transport play/pause/reset, live
 * readouts, state-dependent formulas, URL query state, and hardware-bar
 * readouts. Playback advances τ on a fixed schematic visual clock. The stage
 * calls setProgress/setTilt for direct manipulation on the canvas; URL writes
 * are throttled during drags and flushed when the gesture ends.
 */
export function mountBlackHoleInformation(
  root: HTMLElement,
): BlackHoleInformationController {
  const existing = controllers.get(root);
  if (existing) return existing;

  const url = new URL(window.location.href);
  let runState: BlackHoleInformationRunState = normalizeRunState(
    parseRunStateQuery(url.searchParams),
  );
  let playhead = runState.progress;

  const deck = requireElement<HTMLElement>(root, '[data-control-deck]');
  const banner = requireElement<HTMLElement>(root, '[data-banner]');
  const bannerTag = requireElement<HTMLElement>(root, '[data-callout-tag]');
  const bannerText = requireElement<HTMLElement>(root, '[data-callout-text]');
  const modelGroup = requireElement<HTMLElement>(root, '[data-model-group]');
  const modelButtons = Array.from(
    modelGroup.querySelectorAll<HTMLButtonElement>('[role="radio"]'),
  );
  const progressInput = requireElement<HTMLInputElement>(
    root,
    'input[type="range"][data-param="progress"]',
  );
  const tiltInput = requireElement<HTMLInputElement>(
    root,
    'input[type="range"][data-param="tilt"]',
  );
  const progressOutput = root.querySelector<HTMLElement>(
    '[data-param-output="progress"]',
  );
  const tiltOutput = root.querySelector<HTMLElement>('[data-param-output="tilt"]');
  const playButton = requireElement<HTMLButtonElement>(
    root,
    '[data-control="play"]',
  );
  const resetButton = requireElement<HTMLButtonElement>(
    root,
    '[data-control="reset"]',
  );
  const hwR = root.querySelector<HTMLElement>('[data-hw-r]');
  const hwT = root.querySelector<HTMLElement>('[data-hw-t]');
  const hwModel = root.querySelector<HTMLElement>('[data-hw-model]');
  const hwLed = root.querySelector<HTMLElement>('[data-hw-led]');
  const canvas = root.querySelector<HTMLCanvasElement>('[data-black-hole-canvas]');

  const reducedMotion = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  let controls: BlackHoleInformationControlState = {
    playing: !reducedMotion && runState.progress < 100,
    resetToken: 0,
  };

  let frame = 0;
  let lastTick = 0;
  let lastUrlSync = 0;
  let urlTimer: number | null = null;
  let lastWrittenUrl = '';
  let pageVisible = !document.hidden;
  let stageVisible = true;
  const runListeners = new Set<(state: BlackHoleInformationRunState) => void>();
  const controlListeners = new Set<
    (controls: BlackHoleInformationControlState) => void
  >();

  function clearUrlTimer(): void {
    if (urlTimer !== null) {
      window.clearTimeout(urlTimer);
      urlTimer = null;
    }
  }

  function writeUrlNow(): void {
    const query = runStateToQuery(runState);
    const next = new URL(window.location.href);
    next.searchParams.set('progress', query.progress);
    next.searchParams.set('model', query.model);
    next.searchParams.set('tilt', query.tilt);
    for (const legacy of LEGACY_QUERY_PARAMS) next.searchParams.delete(legacy);
    const url = `${next.pathname}${next.search}${next.hash}`;
    if (url === lastWrittenUrl) return;
    lastWrittenUrl = url;
    window.history.replaceState(window.history.state, '', url);
  }

  /** Leading-edge + trailing URL sync: at most one write per 200 ms while dragging. */
  function syncUrl(force = false): void {
    const now = performance.now();
    if (force) {
      clearUrlTimer();
      writeUrlNow();
      lastUrlSync = now;
      return;
    }
    if (now - lastUrlSync >= 200) {
      clearUrlTimer();
      writeUrlNow();
      lastUrlSync = now;
      return;
    }
    if (urlTimer === null) {
      urlTimer = window.setTimeout(() => {
        urlTimer = null;
        writeUrlNow();
        lastUrlSync = performance.now();
      }, Math.max(0, 200 - (now - lastUrlSync)));
    }
  }

  function syncTransport(): void {
    playButton.textContent = controls.playing ? 'Pause' : 'Play';
    playButton.setAttribute('aria-pressed', String(controls.playing));
    if (hwLed) hwLed.dataset.playing = String(controls.playing);
  }

  function syncSliders(): void {
    progressInput.value = String(runState.progress);
    tiltInput.value = String(runState.tilt);
    if (progressOutput) progressOutput.textContent = formatProgress(runState.progress);
    if (tiltOutput) tiltOutput.textContent = formatTilt(runState.tilt);
  }

  function syncModelButtons(): void {
    for (const button of modelButtons) {
      const active = button.dataset.value === runState.model;
      button.setAttribute('aria-checked', String(active));
      button.tabIndex = active ? 0 : -1;
    }
  }

  function syncFormulaVisibility(): void {
    const values = formulaStateFor(runState);
    for (const formula of root.querySelectorAll<HTMLElement>(
      '[data-formula-when]',
    )) {
      let when: Record<string, string | string[]> = {};
      try {
        when = JSON.parse(formula.dataset.formulaWhen ?? '{}') as Record<
          string,
          string | string[]
        >;
      } catch {
        when = {};
      }
      formula.hidden = !Object.entries(when).every(([key, expected]) => {
        const actual = values[key] ?? '';
        return Array.isArray(expected)
          ? expected.includes(actual)
          : expected === actual;
      });
    }
  }

  function syncRunStateUI(): void {
    syncSliders();
    syncModelButtons();
    deck.dataset.model = runState.model;

    if (hwModel) hwModel.textContent = runState.model === 'unitary' ? 'UNITARY' : 'HAWKING';
    if (hwLed) hwLed.dataset.state = runState.model;

    const bannerState = blackHoleInformationBanner(runState);
    banner.dataset.regime = bannerState.regime;
    bannerTag.textContent = bannerState.tag;
    bannerText.textContent = bannerState.text;

    const readouts = blackHoleInformationReadouts(runState);
    setText(root, '[data-readout="horizon"]', readouts.horizon);
    setText(root, '[data-readout="temperature"]', readouts.temperature);
    setText(root, '[data-readout="bh-entropy"]', readouts.bhEntropy);
    setText(root, '[data-readout="radiation"]', readouts.radiation);
    setText(root, '[data-radiation-label]', readouts.radiationLabel);
    setText(root, '[data-radiation-sub]', readouts.radiationSub);
    if (hwR) hwR.textContent = readouts.horizon.replace(' = ', ' ');
    if (hwT) hwT.textContent = readouts.temperature.replace(' = ', ' ');
    if (canvas) {
      const modelLabel =
        runState.model === 'unitary'
          ? 'unitary Page curve'
          : 'Hawking information-loss model';
      canvas.setAttribute(
        'aria-label',
        `Interactive Schwarzschild black hole at ${runState.progress.toFixed(1)} percent evaporation progress in the ${modelLabel}, with a lensed accretion disk, Hawking quanta, and a radiation-entropy Page curve chart. Drag the viewport to orbit, pinch or ctrl-scroll to zoom, drag the chart to scrub progress, or use the controls below.`,
      );
    }
    syncFormulaVisibility();
    syncTransport();
  }

  function stopFrame(): void {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastTick = 0;
  }

  function tick(now: number): void {
    frame = 0;
    if (!controls.playing || !canPlay()) {
      lastTick = 0;
      return;
    }
    if (lastTick === 0) lastTick = now;
    const dt = Math.min(0.1, Math.max(0, (now - lastTick) / 1000));
    lastTick = now;
    const speed = 100 / BLACK_HOLE_INFORMATION_CONFIG.visualSeconds;
    playhead = Math.min(100, playhead + dt * speed);
    const next = selectProgress(runState, playhead);
    if (!runStateEquals(runState, next)) {
      commitRunState(next, true);
    }
    if (runState.progress >= 100) {
      playhead = 100;
      if (controls.playing) updateControls({ playing: false });
      syncUrl(true);
      return;
    }
    frame = requestAnimationFrame(tick);
  }

  function canPlay(): boolean {
    return pageVisible && stageVisible;
  }

  function startFrame(): void {
    if (!frame && controls.playing && canPlay()) {
      lastTick = 0;
      frame = requestAnimationFrame(tick);
    }
  }

  function updateControls(patch: Partial<BlackHoleInformationControlState>): void {
    const next = { ...controls, ...patch };
    if (
      next.playing === controls.playing &&
      next.resetToken === controls.resetToken
    ) {
      return;
    }
    const wasPlaying = controls.playing;
    controls = next;
    if (!controls.playing) {
      stopFrame();
    } else if (!wasPlaying) {
      startFrame();
    }
    syncTransport();
    for (const listener of [...controlListeners]) {
      if (controlListeners.has(listener)) listener(controls);
    }
  }

  function commitRunState(
    next: BlackHoleInformationRunState,
    fromPlayback = false,
  ): void {
    if (runStateEquals(runState, next)) return;
    runState = next;
    if (!fromPlayback) playhead = runState.progress;
    syncRunStateUI();
    syncUrl(false);
    for (const listener of [...runListeners]) {
      if (runListeners.has(listener)) listener(runState);
    }
    if (runState.progress >= 100 && controls.playing) {
      updateControls({ playing: false });
    }
  }

  function onModelClick(button: HTMLButtonElement): void {
    const value = button.dataset.value;
    if (!isModel(value)) return;
    commitRunState(selectModel(runState, value));
    syncUrl(true);
  }

  function onModelKeydown(event: KeyboardEvent): void {
    handleSegmentedKeydown(event, modelButtons, onModelClick);
  }

  function onModelGroupClick(event: MouseEvent): void {
    const target = event.target as Element | null;
    const button = target?.closest<HTMLButtonElement>('[role="radio"]');
    if (button && modelGroup.contains(button)) onModelClick(button);
  }

  function onProgressInput(): void {
    playhead = Number(progressInput.value);
    commitRunState(selectProgress(runState, playhead));
    progressInput.value = String(runState.progress);
  }

  function onTiltInput(): void {
    commitRunState(selectTilt(runState, Number(tiltInput.value)));
    tiltInput.value = String(runState.tilt);
  }

  function startPlaybackFromCurrent(): void {
    if (runState.progress >= 100) {
      playhead = 0;
      commitRunState(selectProgress(runState, 0));
    }
    playhead = runState.progress;
    updateControls({ playing: true });
    syncUrl(true);
  }

  function onPlayClick(): void {
    if (controls.playing) {
      updateControls({ playing: false });
      syncUrl(true);
      return;
    }
    startPlaybackFromCurrent();
  }

  function onResetClick(): void {
    playhead = 0;
    const next = resetRunState(runState);
    if (!runStateEquals(runState, next)) commitRunState(next);
    updateControls({ playing: false, resetToken: controls.resetToken + 1 });
    syncUrl(true);
  }

  const onProgressCommit = (): void => {
    syncUrl(true);
  };

  const onTiltCommit = (): void => {
    syncUrl(true);
  };

  const onVisibilityChange = (): void => {
    pageVisible = !document.hidden;
    if (!pageVisible) {
      stopFrame();
      syncUrl(true);
    } else {
      startFrame();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const intersectionObserver =
    typeof IntersectionObserver === 'undefined' || !canvas
      ? null
      : new IntersectionObserver(
          (entries) => {
            stageVisible = entries.some((entry) => entry.isIntersecting);
            if (!stageVisible) {
              stopFrame();
              syncUrl(true);
            } else {
              startFrame();
            }
          },
          { threshold: 0.01 },
        );
  if (canvas) intersectionObserver?.observe(canvas);

  progressInput.min = String(BLACK_HOLE_INFORMATION_CONFIG.progress.min);
  progressInput.max = String(BLACK_HOLE_INFORMATION_CONFIG.progress.max);
  progressInput.step = String(BLACK_HOLE_INFORMATION_CONFIG.progress.step);
  tiltInput.min = String(BLACK_HOLE_INFORMATION_CONFIG.tilt.min);
  tiltInput.max = String(BLACK_HOLE_INFORMATION_CONFIG.tilt.max);
  tiltInput.step = String(BLACK_HOLE_INFORMATION_CONFIG.tilt.step);

  progressInput.addEventListener('input', onProgressInput);
  progressInput.addEventListener('change', onProgressCommit);
  tiltInput.addEventListener('input', onTiltInput);
  tiltInput.addEventListener('change', onTiltCommit);
  modelGroup.addEventListener('keydown', onModelKeydown);
  modelGroup.addEventListener('click', onModelGroupClick);
  playButton.addEventListener('click', onPlayClick);
  resetButton.addEventListener('click', onResetClick);

  syncRunStateUI();
  syncUrl(true);
  startFrame();

  const controller: BlackHoleInformationController = {
    root,
    getRunState: () => runState,
    subscribeRunState(listener) {
      runListeners.add(listener);
      listener(runState);
      return () => {
        runListeners.delete(listener);
      };
    },
    getControls: () => controls,
    subscribeControls(listener) {
      controlListeners.add(listener);
      listener(controls);
      return () => {
        controlListeners.delete(listener);
      };
    },
    setPlaying(playing) {
      if (playing) {
        if (!controls.playing) startPlaybackFromCurrent();
      } else if (controls.playing) {
        updateControls({ playing: false });
        syncUrl(true);
      }
    },
    setProgress(progress) {
      if (controls.playing) updateControls({ playing: false });
      const next = selectProgress(runState, progress);
      playhead = next.progress;
      commitRunState(next);
    },
    setTilt(tilt) {
      commitRunState(selectTilt(runState, tilt));
    },
    flushUrl() {
      syncUrl(true);
    },
    destroy() {
      stopFrame();
      clearUrlTimer();
      progressInput.removeEventListener('input', onProgressInput);
      progressInput.removeEventListener('change', onProgressCommit);
      tiltInput.removeEventListener('input', onTiltInput);
      tiltInput.removeEventListener('change', onTiltCommit);
      modelGroup.removeEventListener('keydown', onModelKeydown);
      modelGroup.removeEventListener('click', onModelGroupClick);
      playButton.removeEventListener('click', onPlayClick);
      resetButton.removeEventListener('click', onResetClick);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      intersectionObserver?.disconnect();
      runListeners.clear();
      controlListeners.clear();
      controllers.delete(root);
    },
  };

  controllers.set(root, controller);
  return controller;
}

