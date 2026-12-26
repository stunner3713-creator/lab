import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RUN_STATE,
  LEGACY_QUERY_PARAMS,
  PETOS_PARADOX_LIMITS,
  SPECIES_ORDER,
  formulaStateFor,
  normalizeCopies,
  normalizeRate,
  normalizeRunState,
  normalizeSpecies,
  parseCopies,
  parseRate,
  parseRunStateQuery,
  parseSpecies,
  runStateEquals,
  runStateToQuery,
  selectCopies,
  selectRate,
  selectSpecies,
} from './petos-paradox-state';

describe("Peto's paradox run state defaults and limits", () => {
  it('starts on the elephant preset with 20 TP53 copies and rate 1.00', () => {
    expect(DEFAULT_RUN_STATE).toEqual({
      species: 'elephant',
      copies: 20,
      rate: 1,
    });
    expect(PETOS_PARADOX_LIMITS.copies).toEqual({ min: 1, max: 20, step: 1 });
    expect(PETOS_PARADOX_LIMITS.rate).toEqual({
      min: 0.25,
      max: 4,
      step: 0.05,
      default: 1,
    });
    expect(SPECIES_ORDER).toEqual(['mouse', 'human', 'elephant', 'whale']);
  });

  it('clamps and rounds TP53 copies onto the integer 1-20 grid', () => {
    expect(normalizeCopies(1)).toBe(1);
    expect(normalizeCopies(7.6)).toBe(8);
    expect(normalizeCopies(0)).toBe(1);
    expect(normalizeCopies(-5)).toBe(1);
    expect(normalizeCopies(21)).toBe(20);
    expect(normalizeCopies(999)).toBe(20);
    expect(normalizeCopies(Number.NaN)).toBe(DEFAULT_RUN_STATE.copies);
    expect(normalizeCopies(Number.POSITIVE_INFINITY)).toBe(
      DEFAULT_RUN_STATE.copies,
    );
    expect(normalizeCopies(undefined, 3)).toBe(3);
    expect(normalizeCopies('7', 4)).toBe(4);
  });

  it('clamps and quantizes the mutation multiplier onto 0.25-4.00 step 0.05', () => {
    expect(normalizeRate(0.25)).toBe(0.25);
    expect(normalizeRate(0.333)).toBe(0.35);
    expect(normalizeRate(1)).toBe(1);
    expect(normalizeRate(0)).toBe(0.25);
    expect(normalizeRate(-2)).toBe(0.25);
    expect(normalizeRate(9)).toBe(4);
    expect(normalizeRate(3.98)).toBe(4);
    expect(normalizeRate(Number.NaN)).toBe(1);
    expect(normalizeRate(undefined, 0.5)).toBe(0.5);
    expect(normalizeRate('2', 0.5)).toBe(0.5);
  });

  it('normalizes a partial state using the species preset copy fallback', () => {
    expect(normalizeRunState({})).toEqual(DEFAULT_RUN_STATE);
    expect(normalizeRunState({ species: 'mouse' })).toEqual({
      species: 'mouse',
      copies: 1,
      rate: 1,
    });
    expect(
      normalizeRunState({ species: 'human', copies: 4, rate: 2.5 }),
    ).toEqual({ species: 'human', copies: 4, rate: 2.5 });
    expect(
      normalizeRunState({ species: 'dragon' as never, copies: 99, rate: 99 }),
    ).toEqual({ species: 'elephant', copies: 20, rate: 4 });
    expect(normalizeSpecies('WHALE')).toBe('elephant');
    expect(normalizeSpecies('human')).toBe('human');
  });
});

describe('URL parsing and serialization', () => {
  it('parses species names, legacy aliases, and casing tolerantly', () => {
    expect(parseSpecies('mouse')).toBe('mouse');
    expect(parseSpecies('Human')).toBe('human');
    expect(parseSpecies('ELEPHANT')).toBe('elephant');
    expect(parseSpecies('whale')).toBe('whale');
    expect(parseSpecies('Blue Whale')).toBe('whale');
    expect(parseSpecies('blue-whale')).toBe('whale');
    expect(parseSpecies('bluewhale')).toBe('whale');
    expect(parseSpecies('african-elephant')).toBe('elephant');
    expect(parseSpecies('homo_sapiens')).toBe('human');
    expect(parseSpecies('dragon')).toBe('elephant');
    expect(parseSpecies(null, 'human')).toBe('human');
    expect(parseSpecies(undefined, 'mouse')).toBe('mouse');
  });

  it('parses TP53 copies with optional x or copies suffixes', () => {
    expect(parseCopies('1')).toBe(1);
    expect(parseCopies('20')).toBe(20);
    expect(parseCopies('7x')).toBe(7);
    expect(parseCopies('12 copies')).toBe(12);
    expect(parseCopies('12 copy')).toBe(12);
    expect(parseCopies('99')).toBe(20);
    expect(parseCopies('-3')).toBe(1);
    expect(parseCopies('copies')).toBe(DEFAULT_RUN_STATE.copies);
    expect(parseCopies('bogus', 4)).toBe(4);
    expect(parseCopies('', 5)).toBe(5);
    expect(parseCopies(null, 2)).toBe(2);
    expect(parseCopies(undefined)).toBe(20);
  });

  it('parses the mutation multiplier with x, ×, and percent forms', () => {
    expect(parseRate('1')).toBe(1);
    expect(parseRate('2.5')).toBe(2.5);
    expect(parseRate('0.333')).toBe(0.35);
    expect(parseRate('50%')).toBe(0.5);
    expect(parseRate('50 %')).toBe(0.5);
    expect(parseRate('2x')).toBe(2);
    expect(parseRate('2×')).toBe(2);
    expect(parseRate('9')).toBe(4);
    expect(parseRate('0')).toBe(0.25);
    expect(parseRate('nan')).toBe(1);
    expect(parseRate('')).toBe(1);
    expect(parseRate(null, 2)).toBe(2);
  });

  it('reads canonical query parameters', () => {
    expect(
      parseRunStateQuery(
        new URLSearchParams('species=whale&tp53=7&rate=0.5'),
      ),
    ).toEqual({ species: 'whale', copies: 7, rate: 0.5 });
    expect(
      parseRunStateQuery(
        new URLSearchParams('species=human&tp53=20&rate=4.00'),
      ),
    ).toEqual({ species: 'human', copies: 20, rate: 4 });
  });

  it('accepts legacy parameter aliases and normalizes them to canonical form', () => {
    expect(
      parseRunStateQuery(
        new URLSearchParams('animal=blue-whale&copies=5x&mutation=50%'),
      ),
    ).toEqual({ species: 'whale', copies: 5, rate: 0.5 });
    expect(
      parseRunStateQuery(
        new URLSearchParams('animal=elephant&p53=12&mu=2'),
      ),
    ).toEqual({ species: 'elephant', copies: 12, rate: 2 });
    expect(
      parseRunStateQuery(new URLSearchParams('species=mouse&m=2')),
    ).toEqual({ species: 'mouse', copies: 1, rate: 2 });
    expect(
      parseRunStateQuery(
        new URLSearchParams(
          'species=human&animal=elephant&tp53=3&copies=9&rate=2&mu=4',
        ),
      ),
    ).toEqual({ species: 'human', copies: 3, rate: 2 });
    expect(LEGACY_QUERY_PARAMS).toEqual([
      'animal',
      'copies',
      'p53',
      'mutation',
      'mu',
      'm',
    ]);
  });

  it('falls back to defaults for invalid or missing values', () => {
    expect(parseRunStateQuery(new URLSearchParams(''))).toEqual(
      DEFAULT_RUN_STATE,
    );
    expect(
      parseRunStateQuery(
        new URLSearchParams('species=dragon&tp53=abc&rate=nan'),
      ),
    ).toEqual(DEFAULT_RUN_STATE);
    expect(
      parseRunStateQuery(
        new URLSearchParams('species=human&tp53=999&rate=999'),
      ),
    ).toEqual({ species: 'human', copies: 20, rate: 4 });
  });

  it('serializes canonical values with stable keys and round-trips', () => {
    expect(
      runStateToQuery({ species: 'elephant', copies: 20, rate: 1 }),
    ).toEqual({ species: 'elephant', tp53: '20', rate: '1.00' });
    expect(
      runStateToQuery({ species: 'whale', copies: 1, rate: 0.5 }),
    ).toEqual({ species: 'whale', tp53: '1', rate: '0.50' });
    expect(
      runStateToQuery({ species: 'mouse', copies: 99, rate: 9 }),
    ).toEqual({ species: 'mouse', tp53: '20', rate: '4.00' });

    const state = { species: 'human' as const, copies: 13, rate: 2.35 };
    const roundTripped = parseRunStateQuery(
      new URLSearchParams(runStateToQuery(state)),
    );
    expect(roundTripped).toEqual(state);
  });
});

describe('state transitions', () => {
  it('resets copies and rate to the species preset when selecting a species', () => {
    const elephant = DEFAULT_RUN_STATE;
    const edited = { species: 'human' as const, copies: 6, rate: 2.5 };
    const switched = selectSpecies(edited, 'elephant');
    expect(switched).toEqual({ species: 'elephant', copies: 20, rate: 1 });
    expect(selectSpecies(elephant, 'elephant')).toBe(elephant);
    expect(selectSpecies(edited, 'human')).toBe(edited);
    expect(selectSpecies(elephant, 'whale')).toEqual({
      species: 'whale',
      copies: 1,
      rate: 1,
    });
    expect(selectSpecies(elephant, 'mouse')).toEqual({
      species: 'mouse',
      copies: 1,
      rate: 1,
    });
  });

  it('returns the same object for no-op slider transitions and a new one otherwise', () => {
    const state = { species: 'elephant' as const, copies: 20, rate: 1 };
    expect(selectCopies(state, 20)).toBe(state);
    expect(selectCopies(state, 19.6)).toBe(state);
    expect(selectCopies(state, 3.4)).toEqual({ ...state, copies: 3 });
    expect(selectCopies(state, 99)).toEqual({ ...state, copies: 20 });
    expect(selectCopies(state, 0)).toEqual({ ...state, copies: 1 });

    expect(selectRate(state, 1)).toBe(state);
    expect(selectRate(state, 1 + 1e-9)).toBe(state);
    expect(selectRate(state, 0.333)).toEqual({ ...state, rate: 0.35 });
    expect(selectRate(state, 9)).toEqual({ ...state, rate: 4 });
    expect(selectRate(state, 0)).toEqual({ ...state, rate: 0.25 });
  });

  it('compares states structurally and derives formula visibility keys', () => {
    expect(
      runStateEquals(
        { species: 'mouse', copies: 1, rate: 1 },
        { species: 'mouse', copies: 1, rate: 1 },
      ),
    ).toBe(true);
    expect(
      runStateEquals(
        { species: 'mouse', copies: 1, rate: 1 },
        { species: 'mouse', copies: 2, rate: 1 },
      ),
    ).toBe(false);
    expect(
      runStateEquals(
        { species: 'mouse', copies: 1, rate: 1 },
        { species: 'human', copies: 1, rate: 1 },
      ),
    ).toBe(false);
    expect(
      formulaStateFor({ species: 'elephant', copies: 20, rate: 1 }),
    ).toEqual({ copies: 'multi' });
    expect(
      formulaStateFor({ species: 'elephant', copies: 2, rate: 1 }),
    ).toEqual({ copies: 'multi' });
    expect(
      formulaStateFor({ species: 'mouse', copies: 1, rate: 1 }),
    ).toEqual({ copies: 'single' });
  });
});
