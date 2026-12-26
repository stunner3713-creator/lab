import { describe, expect, it } from 'vitest';
import {
  DECOHERENCE_MESSAGE,
  DEFAULT_RUN_STATE,
  DEFAULT_SOURCE_REGIME,
  DETECTOR_STATES,
  SLIT_COUNTS,
  SOURCE_REGIMES,
  THREE_SLIT_DECOHERENCE_MESSAGE,
  decoherenceMessageFor,
  densityModelFor,
  detectorIsActive,
  detectorValue,
  isDetectorState,
  isSlitCount,
  isSourceRegime,
  normalizeRunState,
  parseDetectorState,
  parseSlitCount,
  parseSourceRegime,
  patternFor,
  runStateEquals,
  selectDetector,
  selectSlits,
  selectSource,
  sourceRegimeOf,
  toggleDetector,
  type DoubleSlitRunState,
  type SourceRegime,
} from './explorable-state';

const state = (
  slits: DoubleSlitRunState['slits'],
  detector: DoubleSlitRunState['detector'],
  source?: SourceRegime,
): DoubleSlitRunState =>
  source === undefined ? { slits, detector } : { slits, detector, source };

describe('SlitCount and DetectorState defaults', () => {
  it('starts with a coherent two-slit quantized configuration', () => {
    expect(DEFAULT_RUN_STATE).toEqual({
      slits: 2,
      detector: 'coherent',
      source: 'particle',
    });
    expect(SLIT_COUNTS).toEqual([1, 2, 3]);
    expect(DETECTOR_STATES).toEqual(['coherent', 'decoupled']);
    expect(SOURCE_REGIMES).toEqual(['wave', 'particle']);
    expect(DEFAULT_SOURCE_REGIME).toBe('particle');
  });

  it('recognizes source regimes and parses URL aliases tolerantly', () => {
    expect(isSourceRegime('wave')).toBe(true);
    expect(isSourceRegime('particle')).toBe(true);
    expect(isSourceRegime('laser')).toBe(false);
    expect(isSourceRegime(undefined)).toBe(false);

    expect(parseSourceRegime('wave')).toBe('wave');
    expect(parseSourceRegime('laser')).toBe('wave');
    expect(parseSourceRegime('cw')).toBe('wave');
    expect(parseSourceRegime('classical')).toBe('wave');
    expect(parseSourceRegime('particle')).toBe('particle');
    expect(parseSourceRegime('quantized')).toBe('particle');
    expect(parseSourceRegime('quantum')).toBe('particle');
    expect(parseSourceRegime('bogus')).toBe('particle');
    expect(parseSourceRegime(null)).toBe('particle');

    expect(sourceRegimeOf(state(2, 'coherent'))).toBe('particle');
    expect(sourceRegimeOf(state(2, 'coherent', 'wave'))).toBe('wave');
  });

  it('recognizes only valid slit counts and detector values', () => {
    expect(isSlitCount(1)).toBe(true);
    expect(isSlitCount(2)).toBe(true);
    expect(isSlitCount(3)).toBe(true);
    expect(isSlitCount(0)).toBe(false);
    expect(isSlitCount(4)).toBe(false);
    expect(isSlitCount('2')).toBe(false);
    expect(isDetectorState('coherent')).toBe(true);
    expect(isDetectorState('decoupled')).toBe(true);
    expect(isDetectorState('on')).toBe(false);
    expect(isDetectorState(undefined)).toBe(false);
  });

  it('parses URL params tolerantly and accepts legacy single/double values', () => {
    expect(parseSlitCount('1')).toBe(1);
    expect(parseSlitCount('2')).toBe(2);
    expect(parseSlitCount('3')).toBe(3);
    expect(parseSlitCount('single')).toBe(1);
    expect(parseSlitCount('double')).toBe(2);
    expect(parseSlitCount('triple')).toBe(3);
    expect(parseSlitCount('bogus')).toBe(2);
    expect(parseSlitCount(null)).toBe(2);

    expect(parseDetectorState('1')).toBe('decoupled');
    expect(parseDetectorState('decoupled')).toBe('decoupled');
    expect(parseDetectorState('on')).toBe('decoupled');
    expect(parseDetectorState('0')).toBe('coherent');
    expect(parseDetectorState('coherent')).toBe('coherent');
    expect(parseDetectorState('bogus')).toBe('coherent');
    expect(parseDetectorState(null)).toBe('coherent');
  });

  it('canonicalizes a single slit or classical wave to the coherent state', () => {
    expect(normalizeRunState(state(1, 'decoupled'))).toEqual(
      state(1, 'coherent'),
    );
    expect(normalizeRunState(state(3, 'decoupled'))).toEqual(
      state(3, 'decoupled'),
    );
    expect(normalizeRunState(state(2, 'decoupled', 'wave'))).toEqual(
      state(2, 'coherent', 'wave'),
    );
  });
});

describe('transition helpers', () => {
  it('returns new state objects and keeps equality by value', () => {
    const before = state(2, 'coherent');
    const after = selectDetector(before, 'decoupled');
    expect(after).toEqual(state(2, 'decoupled'));
    expect(before).toEqual(state(2, 'coherent'));
    expect(runStateEquals(after, state(2, 'decoupled'))).toBe(true);
    expect(runStateEquals(after, before)).toBe(false);
    expect(selectDetector(before, 'coherent')).toBe(before);
  });

  it('forces coherent when switching to one slit', () => {
    expect(selectSlits(state(2, 'decoupled'), 1)).toEqual(state(1, 'coherent'));
    expect(selectSlits(state(1, 'coherent'), 3)).toEqual(state(3, 'coherent'));
    expect(selectSlits(state(2, 'decoupled'), 3)).toEqual(state(3, 'decoupled'));
    expect(selectDetector(state(1, 'coherent'), 'decoupled')).toEqual(
      state(1, 'coherent'),
    );
    expect(toggleDetector(state(1, 'coherent'))).toEqual(state(1, 'coherent'));
  });

  it('toggles the detector for any multi-slit configuration', () => {
    for (const slits of [2, 3] as const) {
      expect(toggleDetector(state(slits, 'coherent'))).toEqual(
        state(slits, 'decoupled'),
      );
      expect(toggleDetector(state(slits, 'decoupled'))).toEqual(
        state(slits, 'coherent'),
      );
    }
  });

  it('switches source regime and locks the detector for classical waves', () => {
    const measured = state(2, 'decoupled', 'particle');
    expect(selectSource(measured, 'wave')).toEqual(
      state(2, 'coherent', 'wave'),
    );
    expect(selectSource(state(2, 'coherent', 'wave'), 'particle')).toEqual(
      state(2, 'coherent', 'particle'),
    );
    expect(selectSource(measured, 'particle')).toBe(measured);
    expect(selectDetector(state(2, 'coherent', 'wave'), 'decoupled')).toEqual(
      state(2, 'coherent', 'wave'),
    );
    expect(toggleDetector(state(2, 'coherent', 'wave'))).toEqual(
      state(2, 'coherent', 'wave'),
    );
    expect(detectorValue(state(2, 'decoupled', 'wave'))).toBe(0);
    expect(detectorIsActive(state(2, 'decoupled', 'wave'))).toBe(false);
    expect(runStateEquals(state(2, 'coherent'), state(2, 'coherent', 'particle'))).toBe(
      true,
    );
  });
});

describe('derived regimes', () => {
  it('maps D = 1 only to a decoupled multi-slit barrier', () => {
    expect(detectorValue(state(2, 'coherent'))).toBe(0);
    expect(detectorValue(state(2, 'coherent', 'wave'))).toBe(0);
    expect(detectorValue(state(2, 'decoupled'))).toBe(1);
    expect(detectorValue(state(3, 'decoupled'))).toBe(1);
    expect(detectorValue(state(1, 'coherent'))).toBe(0);
    expect(detectorValue(state(1, 'decoupled'))).toBe(0);
    expect(detectorIsActive(state(2, 'decoupled'))).toBe(true);
    expect(detectorIsActive(state(3, 'decoupled'))).toBe(true);
    expect(detectorIsActive(state(2, 'coherent'))).toBe(false);
    expect(detectorIsActive(state(1, 'coherent'))).toBe(false);
  });

  it('selects single, coherent or decoupled densities and patterns', () => {
    expect(densityModelFor(state(1, 'coherent'))).toBe('single');
    expect(densityModelFor(state(2, 'coherent'))).toBe('coherent');
    expect(densityModelFor(state(2, 'decoupled'))).toBe('decoupled');
    expect(densityModelFor(state(3, 'coherent'))).toBe('coherent');
    expect(densityModelFor(state(3, 'decoupled'))).toBe('decoupled');
    expect(densityModelFor(state(1, 'coherent', 'wave'))).toBe('single');
    expect(densityModelFor(state(2, 'coherent', 'wave'))).toBe('coherent');
    expect(densityModelFor(state(3, 'decoupled', 'wave'))).toBe('coherent');
    expect(patternFor(state(2, 'coherent', 'wave'))).toBe('interference');

    expect(patternFor(state(1, 'coherent'))).toBe('diffraction');
    expect(patternFor(state(2, 'coherent'))).toBe('interference');
    expect(patternFor(state(3, 'coherent'))).toBe('interference');
    expect(patternFor(state(2, 'decoupled'))).toBe('incoherent');
    expect(patternFor(state(3, 'decoupled'))).toBe('incoherent');
  });

  it('fires a decoherence callout for coherent -> decoupled at fixed slit count', () => {
    expect(
      decoherenceMessageFor(
        state(2, 'coherent'),
        state(2, 'decoupled'),
      ),
    ).toBe(DECOHERENCE_MESSAGE);
    expect(DECOHERENCE_MESSAGE).toContain('⟨D₁|D₂⟩ = 0');
    expect(
      decoherenceMessageFor(
        state(3, 'coherent'),
        state(3, 'decoupled'),
      ),
    ).toBe(THREE_SLIT_DECOHERENCE_MESSAGE);
    expect(THREE_SLIT_DECOHERENCE_MESSAGE).toContain('all cross terms vanish');
    expect(
      decoherenceMessageFor(
        state(2, 'decoupled'),
        state(2, 'coherent'),
      ),
    ).toBeNull();
    expect(
      decoherenceMessageFor(
        state(1, 'coherent'),
        state(2, 'decoupled'),
      ),
    ).toBeNull();
    expect(
      decoherenceMessageFor(
        state(2, 'decoupled'),
        state(2, 'decoupled'),
      ),
    ).toBeNull();
    expect(
      decoherenceMessageFor(
        state(2, 'coherent', 'wave'),
        state(2, 'decoupled', 'wave'),
      ),
    ).toBeNull();
  });
});
