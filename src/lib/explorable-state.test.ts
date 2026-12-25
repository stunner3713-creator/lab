import { describe, expect, it } from 'vitest';
import {
  COLLAPSE_MESSAGE,
  DEFAULT_RUN_STATE,
  OBSERVER_TOGGLES,
  SOURCE_MODES,
  collapseMessageFor,
  detectorIsActive,
  isObserverToggle,
  isSourceMode,
  nextObserverToggle,
  parseObserverToggle,
  parseSourceMode,
  patternFor,
  runStateEquals,
  selectSource,
  toggleObserver,
  visualModeFor,
  type DoubleSlitRunState,
} from './explorable-state';

const state = (
  source: DoubleSlitRunState['source'],
  observer: DoubleSlitRunState['observer'],
): DoubleSlitRunState => ({ source, observer });

describe('SourceMode and ObserverToggle defaults', () => {
  it('starts with quantum electrons and the observer off', () => {
    expect(DEFAULT_RUN_STATE).toEqual({ source: 'quantum', observer: 'off' });
    expect(SOURCE_MODES).toEqual(['classical', 'wave', 'quantum']);
    expect(OBSERVER_TOGGLES).toEqual(['off', 'on']);
  });

  it('recognizes only valid modes and toggles', () => {
    expect(isSourceMode('classical')).toBe(true);
    expect(isSourceMode('wave')).toBe(true);
    expect(isSourceMode('quantum')).toBe(true);
    expect(isSourceMode('which-way')).toBe(false);
    expect(isSourceMode('')).toBe(false);
    expect(isSourceMode(null)).toBe(false);

    expect(isObserverToggle('off')).toBe(true);
    expect(isObserverToggle('on')).toBe(true);
    expect(isObserverToggle('true')).toBe(false);
    expect(isObserverToggle(undefined)).toBe(false);
  });

  it('parses URL params tolerantly and falls back to defaults', () => {
    expect(parseSourceMode('classical')).toBe('classical');
    expect(parseSourceMode('wave')).toBe('wave');
    expect(parseSourceMode('quantum')).toBe('quantum');
    expect(parseSourceMode('bogus')).toBe('quantum');
    expect(parseSourceMode(null)).toBe('quantum');

    expect(parseObserverToggle('on')).toBe('on');
    expect(parseObserverToggle('off')).toBe('off');
    expect(parseObserverToggle('1')).toBe('off');
    expect(parseObserverToggle(null)).toBe('off');
  });
});

describe('visualModeFor', () => {
  it('leaves classical particles as classical for either observer state', () => {
    expect(visualModeFor(state('classical', 'off'))).toBe('classical');
    expect(visualModeFor(state('classical', 'on'))).toBe('classical');
  });

  it('leaves a continuous wave as a wave for either observer state', () => {
    expect(visualModeFor(state('wave', 'off'))).toBe('wave');
    expect(visualModeFor(state('wave', 'on'))).toBe('wave');
  });

  it('keeps quantum unobserved and collapses it when watched', () => {
    expect(visualModeFor(state('quantum', 'off'))).toBe('quantum');
    expect(visualModeFor(state('quantum', 'on'))).toBe('collapsed');
  });
});

describe('patternFor', () => {
  it('maps collapsed and classical states to two bands', () => {
    expect(patternFor(state('classical', 'off'))).toBe('bands');
    expect(patternFor(state('classical', 'on'))).toBe('bands');
    expect(patternFor(state('quantum', 'on'))).toBe('bands');
  });

  it('maps wave and unobserved quantum states to interference', () => {
    expect(patternFor(state('wave', 'off'))).toBe('interference');
    expect(patternFor(state('wave', 'on'))).toBe('interference');
    expect(patternFor(state('quantum', 'off'))).toBe('interference');
  });
});

describe('detectorIsActive', () => {
  it('follows the observer toggle in every source mode', () => {
    expect(detectorIsActive(state('quantum', 'off'))).toBe(false);
    expect(detectorIsActive(state('quantum', 'on'))).toBe(true);
    expect(detectorIsActive(state('classical', 'on'))).toBe(true);
    expect(detectorIsActive(state('wave', 'on'))).toBe(true);
  });
});

describe('transition helpers', () => {
  it('toggles the observer switch and returns new state objects', () => {
    const before = state('quantum', 'off');
    const after = toggleObserver(before);
    expect(after).toEqual({ source: 'quantum', observer: 'on' });
    expect(before).toEqual({ source: 'quantum', observer: 'off' });
    expect(nextObserverToggle('on')).toBe('off');
    expect(nextObserverToggle('off')).toBe('on');
  });

  it('switches only the source and keeps the observer setting', () => {
    const before = state('quantum', 'on');
    const after = selectSource(before, 'wave');
    expect(after).toEqual({ source: 'wave', observer: 'on' });
    expect(selectSource(before, 'quantum')).toBe(before);
  });

  it('compares states by value', () => {
    expect(runStateEquals(state('quantum', 'off'), state('quantum', 'off'))).toBe(
      true,
    );
    expect(runStateEquals(state('quantum', 'off'), state('quantum', 'on'))).toBe(
      false,
    );
  });

  it('fires the collapse callout only for quantum off -> on', () => {
    expect(
      collapseMessageFor(state('quantum', 'off'), state('quantum', 'on')),
    ).toBe(COLLAPSE_MESSAGE);
    expect(COLLAPSE_MESSAGE).toContain('Wavefunction collapsed');
    expect(COLLAPSE_MESSAGE).toContain('Interference destroyed');

    expect(
      collapseMessageFor(state('quantum', 'on'), state('quantum', 'off')),
    ).toBeNull();
    expect(
      collapseMessageFor(state('quantum', 'on'), state('quantum', 'on')),
    ).toBeNull();
    expect(
      collapseMessageFor(state('quantum', 'off'), state('quantum', 'off')),
    ).toBeNull();

    // Watching the slits while classical or waving is not a quantum collapse.
    expect(
      collapseMessageFor(state('classical', 'off'), state('classical', 'on')),
    ).toBeNull();
    expect(
      collapseMessageFor(state('wave', 'off'), state('wave', 'on')),
    ).toBeNull();

    // Switching into or out of quantum with the observer already on is silent.
    expect(
      collapseMessageFor(state('classical', 'on'), state('quantum', 'on')),
    ).toBeNull();
    expect(
      collapseMessageFor(state('quantum', 'on'), state('classical', 'on')),
    ).toBeNull();
    expect(
      collapseMessageFor(state('quantum', 'on'), state('wave', 'on')),
    ).toBeNull();
  });
});
