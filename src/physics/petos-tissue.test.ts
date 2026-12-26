import { describe, expect, it } from 'vitest';
import { ARMITAGE_DOLL_STAGES } from './petos-paradox';
import { TissueField, mulberry32 } from './petos-tissue';

describe('mulberry32 seeded PRNG', () => {
  it('is deterministic and stays in [0, 1)', () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    const values: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      const value = a();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      expect(value).toBe(b());
      values.push(value);
    }
    expect(new Set(values).size).toBeGreaterThan(15);
    expect(mulberry32(54321)()).not.toBe(values[0]);
  });
});

describe('TissueField lattice state', () => {
  it('starts healthy and validates dimensions', () => {
    const field = new TissueField(4, 3, mulberry32(1));
    expect(field.size).toBe(12);
    expect(field.counts()).toEqual({
      total: 12,
      healthy: 12,
      damaged: 0,
      transformed: 0,
    });
    expect(field.observedApoptosisRate()).toBe(0);
    expect(field.cycles).toBe(0);
    expect(() => new TissueField(0, 3)).toThrow(RangeError);
    expect(() => new TissueField(3, -1)).toThrow(RangeError);
    expect(() => new TissueField(2.5, 3)).toThrow(RangeError);
  });

  it('applies hits first and then clears damaged cells with p_clear', () => {
    // rng = 0 is below every positive probability, so every cell takes a hit
    // and every damaged cell is then cleared in the same cycle.
    const field = new TissueField(4, 3, () => 0);
    const events = field.step(1, 1, 0);

    expect(events.hits).toHaveLength(12);
    expect(events.cleared).toHaveLength(12);
    expect(events.transformed).toHaveLength(0);
    expect(events.divisions).toHaveLength(0);
    expect(field.damageEvents).toBe(12);
    expect(field.clearedEvents).toBe(12);
    expect(field.surveillanceExposures).toBe(12);
    expect(field.cycles).toBe(1);
    expect(field.observedApoptosisRate()).toBe(1);
    expect(field.counts()).toEqual({
      total: 12,
      healthy: 12,
      damaged: 0,
      transformed: 0,
    });
  });

  it('leaves cells healthy when hits and clearance miss, with division flashes', () => {
    // rng = 0.99 is above p_damage, p_clear and most selection indices.
    const field = new TissueField(4, 3, () => 0.99);
    const events = field.step(1, 1);

    expect(events.hits).toHaveLength(0);
    expect(events.cleared).toHaveLength(0);
    expect(events.transformed).toHaveLength(0);
    expect(events.divisions.length).toBeLessThanOrEqual(2);
    for (const index of events.divisions) {
      expect(index).toBe(11);
      expect(field.hits[index]).toBe(0);
    }
    expect(field.damageEvents).toBe(0);
    expect(field.observedApoptosisRate()).toBe(0);
    expect(field.counts().healthy).toBe(12);
  });

  it('matches the analytic p_clear = c/(c+4) clearance rate statistically', () => {
    const cycles = 12;
    const measure = (copies: number, seed: number) => {
      const field = new TissueField(50, 50, mulberry32(seed));
      for (let cycle = 0; cycle < cycles; cycle += 1) {
        field.step(1, copies);
      }
      return field.observedApoptosisRate();
    };

    const oneCopy = measure(1, 2024);
    const twentyCopies = measure(20, 2025);

    expect(oneCopy).toBeGreaterThan(0.2 - 0.06);
    expect(oneCopy).toBeLessThan(0.2 + 0.06);
    expect(twentyCopies).toBeGreaterThan(20 / 24 - 0.06);
    expect(twentyCopies).toBeLessThan(20 / 24 + 0.06);
    expect(twentyCopies).toBeGreaterThan(oneCopy + 0.4);
  });

  it('accumulates transformed cells that are never cleared', () => {
    const field = new TissueField(20, 10, mulberry32(42));
    const transformedIndices = new Set<number>();
    let previousCleared = 0;

    for (let cycle = 0; cycle < 30; cycle += 1) {
      const events = field.step(1000, 1);
      for (const index of events.transformed) {
        expect(field.hits[index]).toBe(ARMITAGE_DOLL_STAGES);
        transformedIndices.add(index);
      }
      for (const index of transformedIndices) {
        expect(field.hits[index]).toBe(ARMITAGE_DOLL_STAGES);
      }
      expect(field.counts().transformed).toBe(transformedIndices.size);
      expect(field.clearedEvents).toBeGreaterThanOrEqual(previousCleared);
      previousCleared = field.clearedEvents;
    }

    const counts = field.counts();
    expect(transformedIndices.size).toBeGreaterThan(0);
    expect(counts.transformed).toBe(transformedIndices.size);
    expect(field.transformedEvents).toBe(counts.transformed);
    expect(counts.healthy + counts.damaged + counts.transformed).toBe(field.size);
    expect(field.cycles).toBe(30);
    expect(field.damageEvents).toBeGreaterThanOrEqual(
      counts.transformed * ARMITAGE_DOLL_STAGES,
    );
  });

  it('reset clears every cell, counter, and accumulated damage', () => {
    const field = new TissueField(8, 8, mulberry32(7));
    for (let cycle = 0; cycle < 10; cycle += 1) field.step(1000, 1);
    expect(field.damageEvents).toBeGreaterThan(0);

    field.reset();

    expect(field.cycles).toBe(0);
    expect(field.damageEvents).toBe(0);
    expect(field.clearedEvents).toBe(0);
    expect(field.transformedEvents).toBe(0);
    expect(field.surveillanceExposures).toBe(0);
    expect(field.observedApoptosisRate()).toBe(0);
    expect(field.hits.every((hits) => hits === 0)).toBe(true);
    expect(field.counts()).toEqual({
      total: 64,
      healthy: 64,
      damaged: 0,
      transformed: 0,
    });
  });
});
