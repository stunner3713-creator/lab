import { describe, expect, it } from 'vitest';
import {
  DOUBLE_SLIT_CONFIG,
  DOUBLE_SLIT_OBSERVER_LABELS,
  DOUBLE_SLIT_PARADOX,
  DOUBLE_SLIT_PARAMETERS,
  DOUBLE_SLIT_SOURCES,
  doubleSlitHint,
} from './double-slit';
import { DEFAULT_RUN_STATE } from '../lib/explorable-state';

describe('double-slit explorable data', () => {
  it('exposes the three source modes and observer labels', () => {
    expect(DOUBLE_SLIT_SOURCES.map((source) => source.id)).toEqual([
      'classical',
      'wave',
      'quantum',
    ]);
    expect(DOUBLE_SLIT_SOURCES.map((source) => source.label)).toEqual([
      'Classical Particles',
      'Continuous Wave',
      'Quantum Electrons',
    ]);
    expect(DOUBLE_SLIT_OBSERVER_LABELS).toEqual({
      off: 'OFF — Unobserved',
      on: 'ON — Watching Slits',
    });
  });

  it('offers precision sliders for slit distance and fire rate / speed', () => {
    expect(DOUBLE_SLIT_PARAMETERS.map((parameter) => parameter.key)).toEqual([
      'd',
      'rate',
    ]);
    expect(DOUBLE_SLIT_PARAMETERS[0]!.value).toBe(
      DOUBLE_SLIT_CONFIG.slitDistance.defaultUm,
    );
    expect(DOUBLE_SLIT_PARAMETERS[1]!.value).toBe(
      DOUBLE_SLIT_CONFIG.rate.default,
    );
    expect(DOUBLE_SLIT_CONFIG.wavelengthPm).toBe(60);
  });

  it('states the core paradox as exactly three sentences', () => {
    expect(DOUBLE_SLIT_PARADOX.title).toBe('The Core Paradox');
    expect(DOUBLE_SLIT_PARADOX.points).toHaveLength(3);
    expect(DOUBLE_SLIT_PARADOX.points[0]).toMatch(/^How does an electron know/);
    expect(DOUBLE_SLIT_PARADOX.points[1]).toMatch(/probability wave passes through both/);
    expect(DOUBLE_SLIT_PARADOX.points[2]).toMatch(/wave collapses/);
  });

  it('explains each source/observer combination', () => {
    expect(doubleSlitHint({ source: 'quantum', observer: 'off' })).toMatch(
      /probability wave passes both slits/,
    );
    expect(doubleSlitHint({ source: 'quantum', observer: 'on' })).toMatch(
      /collapses/,
    );
    expect(doubleSlitHint({ source: 'classical', observer: 'on' })).toMatch(
      /changes nothing/,
    );
    expect(doubleSlitHint({ source: 'wave', observer: 'on' })).toMatch(
      /classical wave/,
    );
  });

  it('starts in the default quantum run state', () => {
    expect(DEFAULT_RUN_STATE).toEqual({ source: 'quantum', observer: 'off' });
  });
});
