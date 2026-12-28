import { describe, expect, it } from 'vitest';
import {
  BLACK_HOLE_INFORMATION_LIMITS,
  DEFAULT_RUN_STATE,
  LEGACY_QUERY_PARAMS,
  formulaStateFor,
  normalizeModel,
  normalizeProgress,
  normalizeRunState,
  normalizeTilt,
  parseModel,
  parseProgress,
  parseProgressFraction,
  parseRunStateQuery,
  parseTilt,
  resetRunState,
  runStateEquals,
  runStateToQuery,
  selectModel,
  selectProgress,
  selectTilt,
  toggleModel,
} from './black-hole-information-state';

describe('black hole information run state defaults and limits', () => {
  it('starts at 0% progress, Hawking model, and 18° tilt', () => {
    expect(DEFAULT_RUN_STATE).toEqual({
      progress: 0,
      model: 'hawking',
      tilt: 18,
    });
    expect(BLACK_HOLE_INFORMATION_LIMITS.progress).toMatchObject({
      min: 0,
      max: 100,
      step: 0.1,
      default: 0,
    });
    expect(BLACK_HOLE_INFORMATION_LIMITS.tilt).toMatchObject({
      min: 0,
      max: 90,
      step: 1,
      default: 18,
    });
  });

  it('clamps and quantizes progress and tilt', () => {
    expect(normalizeProgress(0)).toBe(0);
    expect(normalizeProgress(35.4)).toBe(35.4);
    expect(normalizeProgress(35.46)).toBe(35.5);
    expect(normalizeProgress(99.96)).toBe(100);
    expect(normalizeProgress(150)).toBe(100);
    expect(normalizeProgress(-5)).toBe(0);
    expect(normalizeProgress(Number.NaN)).toBe(0);
    expect(normalizeProgress('40' as unknown, 10)).toBe(10);

    expect(normalizeTilt(0)).toBe(0);
    expect(normalizeTilt(18.4)).toBe(18);
    expect(normalizeTilt(120)).toBe(90);
    expect(normalizeTilt(-1)).toBe(0);
    expect(normalizeTilt(undefined, 45)).toBe(45);

    expect(normalizeModel('unitary')).toBe('unitary');
    expect(normalizeModel('hawking')).toBe('hawking');
    expect(normalizeModel('bogus')).toBe('hawking');
    expect(normalizeModel('bogus', 'unitary')).toBe('unitary');
  });
});

describe('URL parsing and serialization', () => {
  it('parses progress in percent, fractions, and legacy aliases', () => {
    expect(parseProgress('35')).toBe(35);
    expect(parseProgress('35.4')).toBe(35.4);
    expect(parseProgress('35%')).toBe(35);
    expect(parseProgress('120')).toBe(100);
    expect(parseProgress('-4')).toBe(0);
    expect(parseProgress('bogus')).toBe(0);
    expect(parseProgress('', 25)).toBe(25);
    expect(parseProgress(null)).toBe(0);

    expect(parseProgressFraction('0.35')).toBe(35);
    expect(parseProgressFraction('1')).toBe(100);
    expect(parseProgressFraction('50%')).toBe(50);
    expect(parseProgressFraction('bogus')).toBe(0);
    expect(parseProgressFraction(undefined, 20)).toBe(20);
  });

  it('parses tilt and model aliases', () => {
    expect(parseTilt('45')).toBe(45);
    expect(parseTilt('45deg')).toBe(45);
    expect(parseTilt('30°')).toBe(30);
    expect(parseTilt('120')).toBe(90);
    expect(parseTilt('bogus')).toBe(18);

    expect(parseModel('hawking')).toBe('hawking');
    expect(parseModel('semiclassical')).toBe('hawking');
    expect(parseModel('information lost')).toBe('hawking');
    expect(parseModel('unitary')).toBe('unitary');
    expect(parseModel('page')).toBe('unitary');
    expect(parseModel('island')).toBe('unitary');
    expect(parseModel('nonsense')).toBe('hawking');
  });

  it('reads canonical params and normalizes legacy aliases', () => {
    expect(
      parseRunStateQuery(
        new URLSearchParams('progress=42&model=unitary&tilt=55'),
      ),
    ).toEqual({ progress: 42, model: 'unitary', tilt: 55 });

    expect(
      parseRunStateQuery(new URLSearchParams('tau=0.35&mode=page&angle=40')),
    ).toEqual({ progress: 35, model: 'unitary', tilt: 40 });

    expect(
      parseRunStateQuery(new URLSearchParams('evap=75%&mode=thermal&tilt=10')),
    ).toEqual({ progress: 75, model: 'hawking', tilt: 10 });

    expect(
      parseRunStateQuery(
        new URLSearchParams('progress=20&tau=0.9&model=hawking&mode=unitary'),
      ),
    ).toEqual({ progress: 20, model: 'hawking', tilt: 18 });

    expect(LEGACY_QUERY_PARAMS).toEqual([
      'tau',
      'evap',
      'fraction',
      'mode',
      'angle',
    ]);
  });

  it('falls back to defaults for invalid or missing values', () => {
    expect(parseRunStateQuery(new URLSearchParams(''))).toEqual(DEFAULT_RUN_STATE);
    expect(
      parseRunStateQuery(
        new URLSearchParams('progress=nan&model=x&tilt=over'),
      ),
    ).toEqual(DEFAULT_RUN_STATE);
    expect(
      normalizeRunState({ progress: 250, model: 'unitary', tilt: -20 }),
    ).toEqual({ progress: 100, model: 'unitary', tilt: 0 });
    expect(normalizeRunState({})).toEqual(DEFAULT_RUN_STATE);
  });

  it('round-trips canonical state through query params', () => {
    expect(
      runStateToQuery({ progress: 42, model: 'unitary', tilt: 55 }),
    ).toEqual({ progress: '42', model: 'unitary', tilt: '55' });
    const roundTripped = parseRunStateQuery(
      new URLSearchParams(
        runStateToQuery({ progress: 7, model: 'hawking', tilt: 30 }),
      ),
    );
    expect(roundTripped).toEqual({ progress: 7, model: 'hawking', tilt: 30 });
  });
});

describe('state transitions and formula visibility', () => {
  const state = { progress: 30, model: 'hawking' as const, tilt: 18 };

  it('returns the same object for no-op transitions', () => {
    expect(selectProgress(state, 30)).toBe(state);
    expect(selectProgress(state, 30.04)).toBe(state);
    expect(selectProgress(state, 50)).toEqual({ ...state, progress: 50 });
    expect(selectProgress(state, 300)).toEqual({ ...state, progress: 100 });
    expect(selectProgress(state, -1)).toEqual({ ...state, progress: 0 });

    expect(selectModel(state, 'hawking')).toBe(state);
    expect(selectModel(state, 'unitary')).toEqual({ ...state, model: 'unitary' });
    expect(toggleModel(state)).toEqual({ ...state, model: 'unitary' });
    expect(toggleModel(toggleModel(state))).toEqual(state);

    expect(selectTilt(state, 18)).toBe(state);
    expect(selectTilt(state, 80)).toEqual({ ...state, tilt: 80 });
    expect(selectTilt(state, 200)).toEqual({ ...state, tilt: 90 });
  });

  it('resets progress and tilt while keeping the selected model', () => {
    expect(resetRunState({ progress: 72.4, model: 'unitary', tilt: 55 })).toEqual({
      progress: 0,
      model: 'unitary',
      tilt: 18,
    });
    expect(resetRunState({ progress: 0, model: 'hawking', tilt: 18 })).toEqual(
      DEFAULT_RUN_STATE,
    );
  });

  it('compares state and exposes the model to formula visibility', () => {
    expect(runStateEquals(state, { ...state })).toBe(true);
    expect(runStateEquals(state, { ...state, model: 'unitary' })).toBe(false);
    expect(formulaStateFor(state)).toEqual({ model: 'hawking' });
    expect(formulaStateFor({ ...state, model: 'unitary' })).toEqual({
      model: 'unitary',
    });
  });
});
