import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RUN_STATE,
  LEGACY_QUERY_PARAMS,
  TWIN_PARADOX_LIMITS,
  formulaStateFor,
  normalizeDistance,
  normalizeRunState,
  normalizeSpeed,
  parseDistance,
  parseRunStateQuery,
  parseSignals,
  parseSpeed,
  runStateEquals,
  runStateToQuery,
  selectDistance,
  selectSignals,
  selectSpeed,
  toggleSignals,
} from './twin-paradox-state';

describe('twin paradox run state defaults and limits', () => {
  it('starts at beta = 0.80, L = 6 ly with signal pulses on', () => {
    expect(DEFAULT_RUN_STATE).toEqual({ v: 0.8, L: 6, signals: true });
    expect(TWIN_PARADOX_LIMITS.v).toMatchObject({
      min: 0,
      max: 0.99,
      step: 0.01,
      default: 0.8,
    });
    expect(TWIN_PARADOX_LIMITS.L).toMatchObject({
      min: 1,
      max: 10,
      step: 1,
      default: 6,
    });
  });

  it('clamps and quantizes speed onto the 0.00-0.99 grid', () => {
    expect(normalizeSpeed(0)).toBe(0);
    expect(normalizeSpeed(0.456)).toBe(0.46);
    expect(normalizeSpeed(0.99)).toBe(0.99);
    expect(normalizeSpeed(1)).toBe(0.99);
    expect(normalizeSpeed(5)).toBe(0.99);
    expect(normalizeSpeed(-1)).toBe(0);
    expect(normalizeSpeed(0.999)).toBe(0.99);
    expect(normalizeSpeed(Number.NaN)).toBe(0.8);
    expect(normalizeSpeed(Number.POSITIVE_INFINITY)).toBe(0.8);
    expect(normalizeSpeed(undefined, 0.5)).toBe(0.5);
    expect(normalizeSpeed('0.5', 0.5)).toBe(0.5);
  });

  it('clamps and quantizes distance onto the 1-10 ly integer grid', () => {
    expect(normalizeDistance(1)).toBe(1);
    expect(normalizeDistance(5.6)).toBe(6);
    expect(normalizeDistance(0)).toBe(1);
    expect(normalizeDistance(-4)).toBe(1);
    expect(normalizeDistance(11)).toBe(10);
    expect(normalizeDistance(10.4)).toBe(10);
    expect(normalizeDistance(Number.NaN)).toBe(6);
    expect(normalizeDistance(null, 3)).toBe(3);
  });
});

describe('URL parsing and serialization', () => {
  it('parses speed as a fraction of c or as a trailing percent', () => {
    expect(parseSpeed('0.5')).toBe(0.5);
    expect(parseSpeed('0')).toBe(0);
    expect(parseSpeed('0.99')).toBe(0.99);
    expect(parseSpeed('80%')).toBe(0.8);
    expect(parseSpeed('50 %')).toBe(0.5);
    expect(parseSpeed('2')).toBe(0.99);
    expect(parseSpeed('-0.2')).toBe(0);
    expect(parseSpeed('bogus')).toBe(0.8);
    expect(parseSpeed('')).toBe(0.8);
    expect(parseSpeed(null)).toBe(0.8);
  });

  it('parses distance and signals tolerantly', () => {
    expect(parseDistance('3')).toBe(3);
    expect(parseDistance('6.6')).toBe(7);
    expect(parseDistance('999')).toBe(10);
    expect(parseDistance('-2')).toBe(1);
    expect(parseDistance('wide')).toBe(6);
    expect(parseDistance(undefined)).toBe(6);

    expect(parseSignals('1')).toBe(true);
    expect(parseSignals('true')).toBe(true);
    expect(parseSignals('on')).toBe(true);
    expect(parseSignals('0')).toBe(false);
    expect(parseSignals('false')).toBe(false);
    expect(parseSignals('off')).toBe(false);
    expect(parseSignals('maybe')).toBe(true);
    expect(parseSignals(null)).toBe(true);
  });

  it('reads canonical query parameters', () => {
    const params = new URLSearchParams('v=0.6&L=9&signals=0');
    expect(parseRunStateQuery(params)).toEqual({ v: 0.6, L: 9, signals: false });
  });

  it('accepts legacy parameter aliases and normalizes them to canonical form', () => {
    expect(parseRunStateQuery(new URLSearchParams('speed=0.5&distance=4'))).toEqual({
      v: 0.5,
      L: 4,
      signals: true,
    });
    expect(parseRunStateQuery(new URLSearchParams('beta=0.25&d=8&pulses=off'))).toEqual({
      v: 0.25,
      L: 8,
      signals: false,
    });
    expect(
      parseRunStateQuery(new URLSearchParams('v=0.7&speed=0.2&show-signals=0')),
    ).toEqual({ v: 0.7, L: 6, signals: false });
    expect(LEGACY_QUERY_PARAMS).toEqual([
      'speed',
      'beta',
      'distance',
      'd',
      'pulses',
      'show-signals',
    ]);
  });

  it('falls back to defaults for invalid or missing values', () => {
    expect(parseRunStateQuery(new URLSearchParams(''))).toEqual(DEFAULT_RUN_STATE);
    expect(parseRunStateQuery(new URLSearchParams('v=nan&L=zero&signals=x'))).toEqual(
      DEFAULT_RUN_STATE,
    );
    expect(normalizeRunState({})).toEqual(DEFAULT_RUN_STATE);
    expect(normalizeRunState({ v: 1, L: 99, signals: false })).toEqual({
      v: 0.99,
      L: 10,
      signals: false,
    });
  });

  it('serializes canonical values with stable keys', () => {
    expect(runStateToQuery({ v: 0.8, L: 6, signals: true })).toEqual({
      v: '0.8',
      L: '6',
      signals: '1',
    });
    expect(runStateToQuery({ v: 0, L: 1.4, signals: false })).toEqual({
      v: '0',
      L: '1',
      signals: '0',
    });
    expect(runStateToQuery({ v: 0.99, L: 10, signals: true })).toEqual({
      v: '0.99',
      L: '10',
      signals: '1',
    });
    const roundTripped = parseRunStateQuery(
      new URLSearchParams(runStateToQuery({ v: 0.33, L: 7, signals: false })),
    );
    expect(roundTripped).toEqual({ v: 0.33, L: 7, signals: false });
  });
});

describe('state transitions', () => {
  const state = { v: 0.8, L: 6, signals: true };

  it('returns the same object for no-op transitions and a new object otherwise', () => {
    expect(selectSpeed(state, 0.8)).toBe(state);
    expect(selectSpeed(state, 0.8 + 1e-9)).toBe(state);
    expect(selectSpeed(state, 0.5)).not.toBe(state);
    expect(selectSpeed(state, 0.5).v).toBe(0.5);
    expect(selectSpeed(state, 2).v).toBe(0.99);
    expect(selectSpeed(state, -1).v).toBe(0);

    expect(selectDistance(state, 6)).toBe(state);
    expect(selectDistance(state, 9.2)).toEqual({ ...state, L: 9 });
    expect(selectDistance(state, 0)).toEqual({ ...state, L: 1 });

    expect(selectSignals(state, true)).toBe(state);
    expect(selectSignals(state, false)).toEqual({ ...state, signals: false });
    expect(toggleSignals(state)).toEqual({ ...state, signals: false });
    expect(toggleSignals(toggleSignals(state))).toEqual(state);
  });

  it('compares states structurally and derives formula visibility keys', () => {
    expect(runStateEquals(state, { ...state })).toBe(true);
    expect(runStateEquals(state, { ...state, signals: false })).toBe(false);
    expect(runStateEquals(state, { ...state, v: 0.5 })).toBe(false);
    expect(formulaStateFor({ v: 0.8, L: 6, signals: true })).toEqual({
      signals: 'on',
      trip: 'yes',
    });
    expect(formulaStateFor({ v: 0, L: 6, signals: false })).toEqual({
      signals: 'off',
      trip: 'no',
    });
  });
});
