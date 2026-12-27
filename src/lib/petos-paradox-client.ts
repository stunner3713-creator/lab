import {
  INITIAL_TELEMETRY,
  PETOS_PARADOX_CONFIG,
  PETOS_PARADOX_PARAMETERS,
  formatParameterValue,
  petosBanner,
  petosModelReadouts,
  petosTelemetryCopy,
  speciesCopyContext,
  type PetosTelemetry,
} from '../data/petos-paradox';
import { isSpeciesId, speciesPreset } from '../physics/petos-paradox';
import { handleSegmentedKeydown } from './segmented-control';
import {
  LEGACY_QUERY_PARAMS,
  formulaStateFor,
  normalizeRunState,
  parseRunStateQuery,
  runStateEquals,
  runStateToQuery,
  selectCopies,
  selectRate,
  selectSpecies,
  type PetosParadoxRunState,
} from './petos-paradox-state';

export interface PetosControlState {
  playing: boolean;
  /** Incremented by Reset to clear the tissue lattice and its counters. */
  resetToken: number;
}

export interface PetosParadoxController {
  readonly root: HTMLElement;
  getRunState(): PetosParadoxRunState;
  subscribeRunState(listener: (state: PetosParadoxRunState) => void): () => void;
  getControls(): PetosControlState;
  subscribeControls(
    listener: (controls: PetosControlState) => void,
  ): () => void;
  setPlaying(playing: boolean): void;
  getTelemetry(): PetosTelemetry;
  /** Called by the canvas stage whenever the tissue lattice advances. */
  publishTelemetry(telemetry: PetosTelemetry): void;
  destroy(): void;
}

const controllers = new WeakMap<HTMLElement, PetosParadoxController>();

function requireElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Peto's paradox controls are missing "${selector}".`);
  }
  return element;
}

function setText(root: ParentNode, selector: string, text: string): void {
  const element = root.querySelector<HTMLElement>(selector);
  if (element) element.textContent = text;
}

function parameterMeta(key: string) {
  const parameter = PETOS_PARADOX_PARAMETERS.find((entry) => entry.key === key);
  if (!parameter) {
    throw new Error(`Unknown Peto parameter "${key}".`);
  }
  return parameter;
}

/**
 * Guard a horizontal slider against vertical page scroll hijacking on touch
 * devices. Native range inputs still handle the drag; we only cancel touchmoves
 * where horizontal motion dominates so a diagonal drag cannot scroll the page.
 */
function guardSliderTouch(input: HTMLInputElement): () => void {
  let startX = 0;
  let startY = 0;
  const onTouchStart = (event: TouchEvent): void => {
    const touch = event.touches[0];
    if (!touch) return;
    startX = touch.clientX;
    startY = touch.clientY;
  };
  const onTouchMove = (event: TouchEvent): void => {
    const touch = event.touches[0];
    if (!touch) return;
    const dx = Math.abs(touch.clientX - startX);
    const dy = Math.abs(touch.clientY - startY);
    if (dx >= dy) event.preventDefault();
  };
  input.addEventListener('touchstart', onTouchStart, { passive: true });
  input.addEventListener('touchmove', onTouchMove, { passive: false });
  return () => {
    input.removeEventListener('touchstart', onTouchStart);
    input.removeEventListener('touchmove', onTouchMove);
  };
}

/**
 * Wire the Peto's paradox instrument: species presets, TP53 copy slider,
 * mutation-rate slider, transport (Play/Pause, Reset Tissue), live telemetry
 * readouts, state-dependent formulas, URL query state, and hardware-bar
 * readouts.
 */
export function mountPetosParadox(root: HTMLElement): PetosParadoxController {
  const existing = controllers.get(root);
  if (existing) return existing;

  const url = typeof window !== 'undefined' ? new URL(window.location.href) : new URL('/');
  let runState: PetosParadoxRunState = normalizeRunState(
    parseRunStateQuery(url.searchParams),
  );

  const deck = requireElement<HTMLElement>(root, '[data-control-deck]');
  const banner = requireElement<HTMLElement>(root, '[data-banner]');
  const bannerTag = requireElement<HTMLElement>(root, '[data-callout-tag]');
  const bannerText = requireElement<HTMLElement>(root, '[data-callout-text]');
  const speciesGroup = requireElement<HTMLElement>(root, '[data-species-group]');
  const speciesButtons = Array.from(
    speciesGroup.querySelectorAll<HTMLButtonElement>('[role="radio"]'),
  );
  const tp53Input = requireElement<HTMLInputElement>(
    root,
    'input[type="range"][data-param="tp53"]',
  );
  const rateInput = requireElement<HTMLInputElement>(
    root,
    'input[type="range"][data-param="rate"]',
  );
  const tp53Output = root.querySelector<HTMLElement>('[data-param-output="tp53"]');
  const rateOutput = root.querySelector<HTMLElement>('[data-param-output="rate"]');
  const playButton = requireElement<HTMLButtonElement>(
    root,
    '[data-control="play"]',
  );
  const resetButton = requireElement<HTMLButtonElement>(
    root,
    '[data-control="reset"]',
  );
  const hwSpecies = root.querySelector<HTMLElement>('[data-hw-species]');
  const hwCopies = root.querySelector<HTMLElement>('[data-hw-copies]');
  const hwRate = root.querySelector<HTMLElement>('[data-hw-rate]');
  const hwLed = root.querySelector<HTMLElement>('[data-hw-led]');
  const speciesFacts = root.querySelector<HTMLElement>('[data-species-facts]');
  const speciesBadgeText = root.querySelector<HTMLElement>(
    '[data-species-badge-text]',
  );

  const tp53Meta = parameterMeta('tp53');
  const rateMeta = parameterMeta('rate');

  const reducedMotion = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  let controls: PetosControlState = {
    playing: !reducedMotion,
    resetToken: 0,
  };
  let telemetry: PetosTelemetry = { ...INITIAL_TELEMETRY };

  const runListeners = new Set<(state: PetosParadoxRunState) => void>();
  const controlListeners = new Set<(state: PetosControlState) => void>();

  function syncUrl(): void {
    const query = runStateToQuery(runState);
    const next = new URL(window.location.href);
    next.searchParams.set('species', query.species);
    next.searchParams.set('tp53', query.tp53);
    next.searchParams.set('rate', query.rate);
    for (const legacy of LEGACY_QUERY_PARAMS) next.searchParams.delete(legacy);
    if (typeof window !== 'undefined') {
      window.history.replaceState(
        window.history.state,
        '',
        `${next.pathname}${next.search}${next.hash}`,
      );
    }
  }

  function syncTransport(): void {
    playButton.textContent = controls.playing ? 'Pause' : 'Play';
    playButton.setAttribute('aria-pressed', String(controls.playing));
    if (hwLed) hwLed.dataset.playing = String(controls.playing);
  }

  function syncSpecies(): void {
    for (const button of speciesButtons) {
      const active = button.dataset.value === runState.species;
      button.setAttribute('aria-checked', String(active));
      button.tabIndex = active ? 0 : -1;
    }
    deck.dataset.species = runState.species;
  }

  function syncSliders(): void {
    tp53Input.value = String(runState.copies);
    rateInput.value = String(runState.rate);
    if (tp53Output) {
      tp53Output.textContent = formatParameterValue(
        'tp53',
        runState.copies,
        tp53Meta.decimals ?? 0,
        tp53Meta.unit,
      );
    }
    if (rateOutput) {
      rateOutput.textContent = formatParameterValue(
        'rate',
        runState.rate,
        rateMeta.decimals ?? 2,
        rateMeta.unit,
      );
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

  function renderTelemetry(): void {
    const copy = petosTelemetryCopy(runState, telemetry);
    setText(root, '[data-telemetry="cells"]', copy.cellsValue);
    setText(root, '[data-telemetry="cells-sub"]', copy.cellsSub);
    setText(root, '[data-telemetry="mutations"]', copy.mutationsValue);
    setText(root, '[data-telemetry="mutations-sub"]', copy.mutationsSub);
    setText(root, '[data-telemetry="apoptosis"]', copy.apoptosisValue);
    setText(root, '[data-telemetry="apoptosis-sub"]', copy.apoptosisSub);
    setText(root, '[data-telemetry="risk"]', copy.riskValue);
    setText(root, '[data-telemetry="risk-sub"]', copy.riskSub);
    setText(root, '[data-tissue-readout]', copy.tissueReadout);
  }

  function syncRunStateUI(): void {
    const species = speciesPreset(runState.species);
    const readouts = petosModelReadouts(runState);
    syncSpecies();
    syncSliders();
    deck.dataset.copies = String(runState.copies);
    if (hwSpecies) hwSpecies.textContent = species.label.toUpperCase();
    if (hwCopies) {
      hwCopies.textContent = `TP53 ×${runState.copies}`;
    }
    if (hwRate) hwRate.textContent = `μ ×${runState.rate.toFixed(2)}`;
    if (hwLed) {
      hwLed.dataset.state = runState.copies >= 2 ? 'protected' : 'single';
    }
    if (speciesBadgeText) {
      speciesBadgeText.textContent = speciesCopyContext(species);
    }
    if (speciesFacts) {
      speciesFacts.textContent = `${readouts.speciesFacts} · effective μ ${readouts.effectiveRate}`;
    }

    const bannerState = petosBanner(runState);
    banner.dataset.regime = bannerState.regime;
    bannerTag.textContent = bannerState.tag;
    bannerText.textContent = bannerState.text;

    renderTelemetry();
    syncFormulaVisibility();
    syncTransport();
  }

  function updateControls(patch: Partial<PetosControlState>): void {
    const next = { ...controls, ...patch };
    if (
      next.playing === controls.playing &&
      next.resetToken === controls.resetToken
    ) {
      return;
    }
    controls = next;
    syncTransport();
    for (const listener of [...controlListeners]) {
      if (controlListeners.has(listener)) listener(controls);
    }
  }

  function commitRunState(next: PetosParadoxRunState): void {
    if (runStateEquals(runState, next)) return;
    runState = next;
    syncRunStateUI();
    syncUrl();
    for (const listener of [...runListeners]) {
      if (runListeners.has(listener)) listener(runState);
    }
  }

  function onSpeciesClick(button: HTMLButtonElement): void {
    const value = button.dataset.value;
    if (!isSpeciesId(value)) return;
    commitRunState(selectSpecies(runState, value));
  }

  function onSpeciesKeydown(event: KeyboardEvent): void {
    handleSegmentedKeydown(event, speciesButtons, onSpeciesClick);
  }

  function onSpeciesGroupClick(event: MouseEvent): void {
    const target = event.target as Element | null;
    const button = target?.closest<HTMLButtonElement>('[role="radio"]');
    if (button && speciesGroup.contains(button)) onSpeciesClick(button);
  }

  function onTp53Input(): void {
    commitRunState(selectCopies(runState, Number(tp53Input.value)));
    tp53Input.value = String(runState.copies);
  }

  function onRateInput(): void {
    commitRunState(selectRate(runState, Number(rateInput.value)));
    rateInput.value = String(runState.rate);
  }

  function onPlayClick(): void {
    updateControls({ playing: !controls.playing });
  }

  function onResetClick(): void {
    updateControls({ playing: false, resetToken: controls.resetToken + 1 });
  }

  tp53Input.min = String(PETOS_PARADOX_CONFIG.tp53.min);
  tp53Input.max = String(PETOS_PARADOX_CONFIG.tp53.max);
  tp53Input.step = String(PETOS_PARADOX_CONFIG.tp53.step);
  rateInput.min = String(PETOS_PARADOX_CONFIG.rate.min);
  rateInput.max = String(PETOS_PARADOX_CONFIG.rate.max);
  rateInput.step = String(PETOS_PARADOX_CONFIG.rate.step);

  speciesGroup.addEventListener('click', onSpeciesGroupClick);
  speciesGroup.addEventListener('keydown', onSpeciesKeydown);
  tp53Input.addEventListener('input', onTp53Input);
  rateInput.addEventListener('input', onRateInput);
  const releaseTp53Touch = guardSliderTouch(tp53Input);
  const releaseRateTouch = guardSliderTouch(rateInput);
  playButton.addEventListener('click', onPlayClick);
  resetButton.addEventListener('click', onResetClick);

  syncRunStateUI();
  syncUrl();

  const controller: PetosParadoxController = {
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
      if (controls.playing !== playing) updateControls({ playing });
    },
    getTelemetry: () => telemetry,
    publishTelemetry(next) {
      telemetry = { ...next };
      renderTelemetry();
    },
    destroy() {
      speciesGroup.removeEventListener('click', onSpeciesGroupClick);
      speciesGroup.removeEventListener('keydown', onSpeciesKeydown);
      tp53Input.removeEventListener('input', onTp53Input);
      rateInput.removeEventListener('input', onRateInput);
      releaseTp53Touch();
      releaseRateTouch();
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
