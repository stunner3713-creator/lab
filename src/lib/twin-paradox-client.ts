import {
  TWIN_PARADOX_CONFIG,
  twinParadoxBanner,
  twinParadoxReadouts,
} from '../data/twin-paradox';
import {
  LEGACY_QUERY_PARAMS,
  formulaStateFor,
  normalizeRunState,
  parseRunStateQuery,
  runStateEquals,
  runStateToQuery,
  selectDistance,
  selectSpeed,
  toggleSignals,
  type TwinParadoxRunState,
} from './twin-paradox-state';

export interface TwinParadoxControlState {
  playing: boolean;
  /** Incremented by Reset to return the trip playhead to departure. */
  resetToken: number;
}

export interface TwinParadoxController {
  readonly root: HTMLElement;
  getRunState(): TwinParadoxRunState;
  subscribeRunState(listener: (state: TwinParadoxRunState) => void): () => void;
  getControls(): TwinParadoxControlState;
  subscribeControls(
    listener: (controls: TwinParadoxControlState) => void,
  ): () => void;
  setPlaying(playing: boolean): void;
  setSpeed(v: number): void;
  setDistance(L: number): void;
  flushUrl(): void;
  destroy(): void;
}

const controllers = new WeakMap<HTMLElement, TwinParadoxController>();

function requireElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Twin-paradox controls are missing "${selector}".`);
  }
  return element;
}

function setText(root: ParentNode, selector: string, text: string): void {
  const element = root.querySelector<HTMLElement>(selector);
  if (element) element.textContent = text;
}

function formatSpeedOutput(v: number): string {
  return `${v.toFixed(2)} c`;
}

function formatDistanceOutput(L: number): string {
  return `${L.toFixed(0)} ly`;
}

/**
 * Wire the twin-paradox instrument: speed and distance sliders, signal-pulse
 * toggle, transport (Play/Pause, Reset), live clock/Doppler readouts,
 * state-dependent formulas, URL query state, and hardware-bar readouts.
 */
export function mountTwinParadox(root: HTMLElement): TwinParadoxController {
  const existing = controllers.get(root);
  if (existing) return existing;

  const url = new URL(window.location.href);
  let runState: TwinParadoxRunState = normalizeRunState(
    parseRunStateQuery(url.searchParams),
  );

  const deck = requireElement<HTMLElement>(root, '[data-control-deck]');
  const banner = requireElement<HTMLElement>(root, '[data-banner]');
  const bannerTag = requireElement<HTMLElement>(root, '[data-callout-tag]');
  const bannerText = requireElement<HTMLElement>(root, '[data-callout-text]');
  const signalsButton = requireElement<HTMLButtonElement>(
    root,
    '[data-control="signals"]',
  );
  const signalsText = root.querySelector<HTMLElement>('[data-signals-text]');
  const playButton = requireElement<HTMLButtonElement>(
    root,
    '[data-control="play"]',
  );
  const resetButton = requireElement<HTMLButtonElement>(
    root,
    '[data-control="reset"]',
  );
  const vInput = requireElement<HTMLInputElement>(
    root,
    'input[type="range"][data-param="v"]',
  );
  const lInput = requireElement<HTMLInputElement>(
    root,
    'input[type="range"][data-param="L"]',
  );
  const vOutput = root.querySelector<HTMLElement>('[data-param-output="v"]');
  const lOutput = root.querySelector<HTMLElement>('[data-param-output="L"]');
  const hwBeta = root.querySelector<HTMLElement>('[data-hw-beta]');
  const hwDistance = root.querySelector<HTMLElement>('[data-hw-distance]');
  const hwLed = root.querySelector<HTMLElement>('[data-hw-led]');

  const reducedMotion = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  let controls: TwinParadoxControlState = {
    playing: !reducedMotion && runState.v > 0,
    resetToken: 0,
  };

  const runListeners = new Set<(state: TwinParadoxRunState) => void>();
  const controlListeners = new Set<(state: TwinParadoxControlState) => void>();

  function syncUrl(): void {
    const query = runStateToQuery(runState);
    const next = new URL(window.location.href);
    next.searchParams.set('v', query.v);
    next.searchParams.set('L', query.L);
    next.searchParams.set('signals', query.signals);
    for (const legacy of LEGACY_QUERY_PARAMS) next.searchParams.delete(legacy);
    window.history.replaceState(
      window.history.state,
      '',
      `${next.pathname}${next.search}${next.hash}`,
    );
  }

  function syncTransport(): void {
    const travelling = runState.v > 0;
    playButton.textContent = controls.playing ? 'Pause' : 'Play';
    playButton.setAttribute('aria-pressed', String(controls.playing));
    playButton.disabled = !travelling;
    resetButton.disabled = !travelling;
    if (hwLed) hwLed.dataset.playing = String(controls.playing);
  }

  function syncSliders(): void {
    vInput.value = String(runState.v);
    lInput.value = String(runState.L);
    if (vOutput) vOutput.textContent = formatSpeedOutput(runState.v);
    if (lOutput) lOutput.textContent = formatDistanceOutput(runState.L);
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
    signalsButton.setAttribute('aria-checked', String(runState.signals));
    deck.dataset.signals = runState.signals ? 'on' : 'off';
    deck.dataset.travelling = runState.v > 0 ? 'true' : 'false';
    if (signalsText) {
      signalsText.textContent = runState.signals
        ? 'On · 1 pulse per proper year'
        : 'Off · signal rays hidden';
    }
    if (hwBeta) hwBeta.textContent = `β ${runState.v.toFixed(2)} c`;
    if (hwDistance) {
      hwDistance.textContent = `L ${runState.L.toFixed(0)} ly`;
    }
    if (hwLed) {
      hwLed.dataset.state =
        runState.v === 0 ? 'no-trip' : runState.signals ? 'signals' : 'trip';
    }
    setText(
      root,
      '[data-clock-label="difference"]',
      runState.v > 0 ? 'Traveller younger by' : 'Equal aging',
    );

    const bannerState = twinParadoxBanner(runState);
    banner.dataset.regime = bannerState.regime;
    bannerTag.textContent = bannerState.tag;
    bannerText.textContent = bannerState.text;

    const readouts = twinParadoxReadouts(runState);
    setText(root, '[data-clock="earth"]', readouts.earth);
    setText(root, '[data-clock-si="earth"]', readouts.earthSi);
    setText(root, '[data-clock="traveller"]', readouts.traveller);
    setText(root, '[data-clock-si="traveller"]', readouts.travellerSi);
    setText(root, '[data-clock="difference"]', readouts.difference);
    setText(root, '[data-clock-si="difference"]', readouts.differenceSi);
    setText(root, '[data-clock="doppler"]', readouts.doppler);
    setText(root, '[data-doppler-note]', readouts.dopplerNote);
    setText(root, '[data-trip-readout]', readouts.trip);
    syncFormulaVisibility();
    syncTransport();
  }

  function updateControls(patch: Partial<TwinParadoxControlState>): void {
    const next = { ...controls, ...patch };
    if (next.playing === controls.playing && next.resetToken === controls.resetToken) {
      return;
    }
    controls = next;
    syncTransport();
    for (const listener of [...controlListeners]) {
      if (controlListeners.has(listener)) listener(controls);
    }
  }

  function commitRunState(next: TwinParadoxRunState): void {
    if (runStateEquals(runState, next)) return;
    runState = next;
    syncRunStateUI();
    syncUrl();
    for (const listener of [...runListeners]) {
      if (runListeners.has(listener)) listener(runState);
    }
    if (runState.v === 0 && controls.playing) {
      updateControls({ playing: false });
    }
  }

  function onVInput(): void {
    const value = Number(vInput.value);
    commitRunState(selectSpeed(runState, value));
    vInput.value = String(runState.v);
  }

  function onLInput(): void {
    const value = Number(lInput.value);
    commitRunState(selectDistance(runState, value));
    lInput.value = String(runState.L);
  }

  function onSignalsClick(): void {
    commitRunState(toggleSignals(runState));
  }

  function onPlayClick(): void {
    if (runState.v === 0) return;
    updateControls({ playing: !controls.playing });
  }

  function onResetClick(): void {
    if (runState.v === 0) return;
    updateControls({ playing: false, resetToken: controls.resetToken + 1 });
  }

  vInput.min = String(TWIN_PARADOX_CONFIG.speed.minC);
  vInput.max = String(TWIN_PARADOX_CONFIG.speed.maxC);
  vInput.step = String(TWIN_PARADOX_CONFIG.speed.stepC);
  lInput.min = String(TWIN_PARADOX_CONFIG.distance.minLy);
  lInput.max = String(TWIN_PARADOX_CONFIG.distance.maxLy);
  lInput.step = String(TWIN_PARADOX_CONFIG.distance.stepLy);

  vInput.addEventListener('input', onVInput);
  lInput.addEventListener('input', onLInput);
  signalsButton.addEventListener('click', onSignalsClick);
  playButton.addEventListener('click', onPlayClick);
  resetButton.addEventListener('click', onResetClick);

  syncRunStateUI();
  syncUrl();

  const controller: TwinParadoxController = {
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
      if (playing && runState.v === 0) return;
      if (controls.playing !== playing) updateControls({ playing });
    },
    setSpeed(v) {
      const next = selectSpeed(runState, v);
      commitRunState(next);
      vInput.value = String(runState.v);
    },
    setDistance(L) {
      const next = selectDistance(runState, L);
      commitRunState(next);
      lInput.value = String(runState.L);
    },
    flushUrl() {
      syncUrl();
    },
    destroy() {
      vInput.removeEventListener('input', onVInput);
      lInput.removeEventListener('input', onLInput);
      signalsButton.removeEventListener('click', onSignalsClick);
      playButton.removeEventListener('click', onPlayClick);
      resetButton.removeEventListener('click', onResetClick);
      runListeners.clear();
      controlListeners.clear();
      controllers.delete(root);
    },
  };

  controllers.set(root, controller);
  return controller;
}
