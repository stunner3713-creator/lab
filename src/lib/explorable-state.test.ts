import { describe, expect, it } from 'vitest';
import {
  BARRIER_CONFIGS,
  DECOHERENCE_MESSAGE,
  DEFAULT_RUN_STATE,
  DETECTOR_STATES,
  decoherenceMessageFor,
  densityModelFor,
  detectorIsActive,
  detectorValue,
  isBarrierConfig,
  isDetectorState,
  normalizeRunState,
  parseBarrierConfig,
  parseDetectorState,
  patternFor,
  runStateEquals,
  selectBarrier,
  selectDetector,
  toggleDetector,
  type DoubleSlitRunState,
} from './explorable-state';

const state = (
  barrier: DoubleSlitRunState['barrier'],
  detector: DoubleSlitRunState['detector'],
): DoubleSlitRunState => ({ barrier, detector });

describe('BarrierConfig and DetectorState defaults', () => {
  it('starts with a coherent double slit', () => {
    expect(DEFAULT_RUN_STATE).toEqual({
      barrier: 'double',
      detector: 'coherent',
    });
    expect(BARRIER_CONFIGS).toEqual(['single', 'double']);
    expect(DETECTOR_STATES).toEqual(['coherent', 'decoupled']);
  });

  it('recognizes only valid barrier and detector values', () => {
    expect(isBarrierConfig('single')).toBe(true);
    expect(isBarrierConfig('double')).toBe(true);
    expect(isBarrierConfig('triple')).toBe(false);
    expect(isBarrierConfig(null)).toBe(false);
    expect(isDetectorState('coherent')).toBe(true);
    expect(isDetectorState('decoupled')).toBe(true);
    expect(isDetectorState('on')).toBe(false);
    expect(isDetectorState(undefined)).toBe(false);
  });

  it('parses URL params tolerantly and falls back to defaults', () => {
    expect(parseBarrierConfig('single')).toBe('single');
    expect(parseBarrierConfig('double')).toBe('double');
    expect(parseBarrierConfig('1')).toBe('single');
    expect(parseBarrierConfig('bogus')).toBe('double');
    expect(parseBarrierConfig(null)).toBe('double');

    expect(parseDetectorState('1')).toBe('decoupled');
    expect(parseDetectorState('decoupled')).toBe('decoupled');
    expect(parseDetectorState('on')).toBe('decoupled');
    expect(parseDetectorState('0')).toBe('coherent');
    expect(parseDetectorState('coherent')).toBe('coherent');
    expect(parseDetectorState('bogus')).toBe('coherent');
    expect(parseDetectorState(null)).toBe('coherent');
  });

  it('canonicalizes a single slit to the coherent state', () => {
    expect(normalizeRunState(state('single', 'decoupled'))).toEqual(
      state('single', 'coherent'),
    );
    expect(normalizeRunState(state('double', 'decoupled'))).toEqual(
      state('double', 'decoupled'),
    );
  });
});

describe('transition helpers', () => {
  it('returns new state objects and keeps equality by value', () => {
    const before = state('double', 'coherent');
    const after = selectDetector(before, 'decoupled');
    expect(after).toEqual(state('double', 'decoupled'));
    expect(before).toEqual(state('double', 'coherent'));
    expect(runStateEquals(after, state('double', 'decoupled'))).toBe(true);
    expect(runStateEquals(after, before)).toBe(false);
    expect(selectDetector(before, 'coherent')).toBe(before);
  });

  it('forces coherent when switching to a single slit', () => {
    expect(selectBarrier(state('double', 'decoupled'), 'single')).toEqual(
      state('single', 'coherent'),
    );
    expect(selectBarrier(state('double', 'coherent'), 'double')).toEqual(
      state('double', 'coherent'),
    );
    expect(selectDetector(state('single', 'coherent'), 'decoupled')).toEqual(
      state('single', 'coherent'),
    );
    expect(toggleDetector(state('single', 'coherent'))).toEqual(
      state('single', 'coherent'),
    );
  });

  it('toggles the detector only on a double slit', () => {
    expect(toggleDetector(state('double', 'coherent'))).toEqual(
      state('double', 'decoupled'),
    );
    expect(toggleDetector(state('double', 'decoupled'))).toEqual(
      state('double', 'coherent'),
    );
  });
});

describe('derived regimes', () => {
  it('maps D = 1 only to a decoupled double slit', () => {
    expect(detectorValue(state('double', 'coherent'))).toBe(0);
    expect(detectorValue(state('double', 'decoupled'))).toBe(1);
    expect(detectorValue(state('single', 'coherent'))).toBe(0);
    expect(detectorValue(state('single', 'decoupled'))).toBe(0);
    expect(detectorIsActive(state('double', 'decoupled'))).toBe(true);
    expect(detectorIsActive(state('double', 'coherent'))).toBe(false);
    expect(detectorIsActive(state('single', 'coherent'))).toBe(false);
  });

  it('selects single, coherent or decoupled densities and patterns', () => {
    expect(densityModelFor(state('single', 'coherent'))).toBe('single');
    expect(densityModelFor(state('double', 'coherent'))).toBe('coherent');
    expect(densityModelFor(state('double', 'decoupled'))).toBe('decoupled');

    expect(patternFor(state('single', 'coherent'))).toBe('diffraction');
    expect(patternFor(state('double', 'coherent'))).toBe('interference');
    expect(patternFor(state('double', 'decoupled'))).toBe('incoherent');
  });

  it('fires the decoherence callout only for double coherent -> decoupled', () => {
    expect(
      decoherenceMessageFor(
        state('double', 'coherent'),
        state('double', 'decoupled'),
      ),
    ).toBe(DECOHERENCE_MESSAGE);
    expect(DECOHERENCE_MESSAGE).toContain('⟨D₁|D₂⟩ = 0');
    expect(
      decoherenceMessageFor(
        state('double', 'decoupled'),
        state('double', 'coherent'),
      ),
    ).toBeNull();
    expect(
      decoherenceMessageFor(
        state('single', 'coherent'),
        state('double', 'decoupled'),
      ),
    ).toBeNull();
    expect(
      decoherenceMessageFor(
        state('double', 'decoupled'),
        state('double', 'decoupled'),
      ),
    ).toBeNull();
  });
});
