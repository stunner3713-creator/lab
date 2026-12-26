import { describe, expect, it } from 'vitest';
import {
  ARMITAGE_DOLL_STAGES,
  BASELINE_K,
  HUMAN_REFERENCE,
  PETOS_SPECIES,
  SPECIES_ORDER,
  TP53_MITIGATION_ALPHA,
  apoptosisProbability,
  armitageDollProbability,
  cancerRisk,
  effectiveHazardK,
  hazardRatioVsNaive,
  isSpeciesId,
  naiveRisk,
  observedRisk,
  presetObservedRisk,
  speciesPreset,
  tp53MitigationFactor,
  visualHitProbability,
} from './petos-paradox';

describe('Armitage-Doll multistage law', () => {
  it('fixes five rate-limiting stages and calibrates the human reference to 20%', () => {
    expect(ARMITAGE_DOLL_STAGES).toBe(5);
    expect(HUMAN_REFERENCE).toEqual({
      cells: 3.7e13,
      lifespanYears: 70,
      risk: 0.2,
    });
    expect(BASELINE_K).toBeCloseTo(
      -Math.log(1 - HUMAN_REFERENCE.risk) /
        (HUMAN_REFERENCE.cells * HUMAN_REFERENCE.lifespanYears ** 5),
      15,
    );
    expect(
      cancerRisk(
        HUMAN_REFERENCE.cells,
        HUMAN_REFERENCE.lifespanYears,
        1,
        1,
      ),
    ).toBeCloseTo(0.2, 12);
    expect(
      armitageDollProbability(
        BASELINE_K,
        HUMAN_REFERENCE.cells,
        HUMAN_REFERENCE.lifespanYears,
      ),
    ).toBeCloseTo(0.2, 12);
  });

  it('matches 1 - exp(-k N t^d) exactly', () => {
    const k = 2.5e-25;
    const cells = 8e11;
    const lifespan = 42;
    const hazard = k * cells * lifespan ** ARMITAGE_DOLL_STAGES;
    expect(armitageDollProbability(k, cells, lifespan)).toBeCloseTo(
      1 - Math.exp(-hazard),
      15,
    );
  });

  it('scales like N t^d in the small-hazard limit', () => {
    const k = 1e-35;
    const cells = 1e10;
    const lifespan = 20;
    const base = armitageDollProbability(k, cells, lifespan);

    expect(base).toBeGreaterThan(0);
    expect(base).toBeLessThan(1e-12);
    expect(
      armitageDollProbability(k, cells, lifespan * 2) / base,
    ).toBeCloseTo(2 ** ARMITAGE_DOLL_STAGES, 8);
    expect(
      armitageDollProbability(k, cells * 10, lifespan) / base,
    ).toBeCloseTo(10, 8);
    expect(
      armitageDollProbability(k * 3, cells, lifespan) / base,
    ).toBeCloseTo(3, 8);

    // The stage count is explicit: d = 1 gives linear lifespan scaling.
    const linear = armitageDollProbability(k, cells, lifespan, 1);
    expect(
      armitageDollProbability(k, cells, lifespan * 2, 1) / linear,
    ).toBeCloseTo(2, 8);
  });

  it('approaches 0 for zero hazard and 1 for saturating hazard', () => {
    expect(armitageDollProbability(0, 1e13, 70)).toBe(0);
    expect(armitageDollProbability(0, 1, 1)).toBe(0);
    expect(armitageDollProbability(1e-2, 1e15, 100)).toBe(1);
    expect(armitageDollProbability(1, 1e6, 50)).toBeCloseTo(1, 15);
  });

  it('increases with cells, lifespan, and mutation multiplier', () => {
    const low = cancerRisk(1e12, 40, 1, 1);
    const moreCells = cancerRisk(2e12, 40, 1, 1);
    const longerLife = cancerRisk(1e12, 80, 1, 1);
    const fasterRate = cancerRisk(1e12, 40, 1, 1.5);
    expect(moreCells).toBeGreaterThan(low);
    expect(longerLife).toBeGreaterThan(low);
    expect(fasterRate).toBeGreaterThan(low);
    expect(cancerRisk(1e12, 40, 1, 0)).toBe(0);
  });

  it('rejects invalid physical inputs', () => {
    expect(() => armitageDollProbability(-1, 1, 1)).toThrow(RangeError);
    expect(() => armitageDollProbability(Number.NaN, 1, 1)).toThrow(RangeError);
    expect(() => armitageDollProbability(1, 0, 1)).toThrow(RangeError);
    expect(() => armitageDollProbability(1, 1, 0)).toThrow(RangeError);
    expect(() => armitageDollProbability(1, 1, 1, 0)).toThrow(RangeError);
    expect(() => armitageDollProbability(1, 1, 1, 2.5)).toThrow(RangeError);
    expect(() => armitageDollProbability(1, -2, 1)).toThrow(RangeError);
    expect(() => armitageDollProbability(1, 1, Number.POSITIVE_INFINITY)).toThrow(
      RangeError,
    );
  });
});

describe('TP53 mitigation and effective hazard', () => {
  it('leaves a single copy unprotected and attenuates each extra copy by exp(-0.25)', () => {
    expect(TP53_MITIGATION_ALPHA).toBe(0.25);
    expect(tp53MitigationFactor(1)).toBe(1);
    for (let copies = 1; copies < 20; copies += 1) {
      expect(tp53MitigationFactor(copies + 1) / tp53MitigationFactor(copies)).toBeCloseTo(
        Math.exp(-TP53_MITIGATION_ALPHA),
        14,
      );
    }
    expect(tp53MitigationFactor(20)).toBeCloseTo(Math.exp(-4.75), 14);
    expect(tp53MitigationFactor(20)).toBeLessThan(0.01);
  });

  it('scales the effective hazard by s(c) and mu^5', () => {
    const baseline = effectiveHazardK(1, 1);
    expect(baseline).toBe(BASELINE_K);
    expect(effectiveHazardK(1, 2) / baseline).toBeCloseTo(32, 12);
    expect(effectiveHazardK(1, 0.5) / baseline).toBeCloseTo(1 / 32, 12);
    expect(effectiveHazardK(20, 1) / baseline).toBeCloseTo(Math.exp(-4.75), 12);
    expect(effectiveHazardK(5, 3) / baseline).toBeCloseTo(
      Math.exp(-0.25 * 4) * 3 ** 5,
      12,
    );
    expect(effectiveHazardK(1, 0)).toBe(0);
  });

  it('is monotone decreasing in copy number and rejects invalid copies', () => {
    let previous = tp53MitigationFactor(1);
    for (let copies = 2; copies <= 20; copies += 1) {
      const next = tp53MitigationFactor(copies);
      expect(next).toBeLessThan(previous);
      previous = next;
    }
    expect(() => tp53MitigationFactor(0)).toThrow(RangeError);
    expect(() => tp53MitigationFactor(-2)).toThrow(RangeError);
    expect(() => tp53MitigationFactor(Number.NaN)).toThrow(RangeError);
    expect(() => effectiveHazardK(1, -1)).toThrow(RangeError);
    expect(() => effectiveHazardK(1, Number.NaN)).toThrow(RangeError);
  });
});

describe('species presets and benchmark risks', () => {
  it('provides mouse, human, elephant, and whale presets in order', () => {
    expect(SPECIES_ORDER).toEqual(['mouse', 'human', 'elephant', 'whale']);
    expect(PETOS_SPECIES.map((species) => species.id)).toEqual([
      'mouse',
      'human',
      'elephant',
      'whale',
    ]);
    for (const species of PETOS_SPECIES) {
      expect(isSpeciesId(species.id)).toBe(true);
      expect(speciesPreset(species.id)).toBe(species);
      expect(species.cells).toBeGreaterThan(0);
      expect(species.lifespanYears).toBeGreaterThan(0);
      expect(species.tp53Copies).toBeGreaterThanOrEqual(1);
      expect(species.mutationRate).toBeGreaterThan(0);
      expect(species.massKg).toBeGreaterThan(0);
      expect(presetObservedRisk(species)).toBe(
        cancerRisk(
          species.cells,
          species.lifespanYears,
          species.tp53Copies,
          species.mutationRate,
        ),
      );
    }
    expect(isSpeciesId('dragon')).toBe(false);
    expect(isSpeciesId(null)).toBe(false);
    expect(isSpeciesId(3)).toBe(false);
  });

  it('reproduces the naive scaling benchmark at one copy and mu = 1', () => {
    const [mouse, human, elephant, whale] = SPECIES_ORDER.map((id) =>
      speciesPreset(id),
    );
    expect(mouse).toMatchObject({
      cells: 1.1e10,
      lifespanYears: 2.5,
      tp53Copies: 1,
    });
    expect(human).toMatchObject({
      cells: 3.7e13,
      lifespanYears: 70,
      tp53Copies: 1,
      mutationRate: 1,
    });
    expect(elephant).toMatchObject({
      cells: 2.1e15,
      lifespanYears: 60,
      tp53Copies: 20,
      mutationRate: 1,
    });
    expect(whale).toMatchObject({
      cells: 7.9e16,
      lifespanYears: 80,
      tp53Copies: 1,
      mutationRate: 0.1,
    });

    expect(naiveRisk(mouse!)).toBeCloseTo(3.8546517259e-12, 20);
    expect(naiveRisk(human!)).toBeCloseTo(0.2, 12);
    expect(naiveRisk(elephant!)).toBeCloseTo(0.9971476153, 9);
    expect(naiveRisk(whale!)).toBeCloseTo(1, 12);
    expect(naiveRisk(whale!)).toBeGreaterThan(0.9999999999);
  });

  it('reproduces the preset observed risks that resolve the paradox', () => {
    const [mouse, human, elephant, whale] = SPECIES_ORDER.map((id) =>
      speciesPreset(id),
    );
    expect(presetObservedRisk(mouse!)).toBeCloseTo(0.5173013124, 8);
    expect(presetObservedRisk(human!)).toBeCloseTo(0.2, 12);
    expect(presetObservedRisk(elephant!)).toBeCloseTo(0.0494318993, 8);
    expect(presetObservedRisk(whale!)).toBeCloseTo(0.0092460007, 8);

    // Elephant extra copies offset its larger N t^d; blue whale relies on the
    // fitted low effective mutation rate with a single TP53 copy.
    expect(presetObservedRisk(elephant!)).toBeLessThan(0.1);
    expect(presetObservedRisk(whale!)).toBeLessThan(0.05);
    expect(hazardRatioVsNaive(elephant!, 20, 1)).toBeCloseTo(
      Math.exp(-4.75),
      12,
    );
    expect(hazardRatioVsNaive(whale!, 1, 1)).toBeCloseTo(0.1 ** 5, 14);
  });

  it('updates live risk and hazard ratio when the sliders move', () => {
    const elephant = speciesPreset('elephant');
    expect(observedRisk(elephant, 20, 1)).toBeCloseTo(0.0494318993, 8);
    expect(observedRisk(elephant, 1, 1)).toBeCloseTo(0.9971476153, 9);
    expect(observedRisk(elephant, 20, 2)).toBeGreaterThan(
      observedRisk(elephant, 20, 1),
    );
    expect(observedRisk(elephant, 10, 1)).toBeGreaterThan(
      observedRisk(elephant, 20, 1),
    );

    const human = speciesPreset('human');
    expect(observedRisk(human, 1, 2)).toBeCloseTo(0.9992077184, 8);
    expect(observedRisk(human, 20, 1)).toBeCloseTo(0.0019287076, 8);
    expect(hazardRatioVsNaive(human, 1, 2)).toBeCloseTo(32, 12);
    expect(hazardRatioVsNaive(human, 20, 1)).toBeCloseTo(Math.exp(-4.75), 12);
    expect(() => observedRisk(human, 1, 0)).toThrow(RangeError);
    expect(() => observedRisk(human, 1, -1)).toThrow(RangeError);
  });
});

describe('schematic tissue-lattice probabilities', () => {
  it('computes p_clear = c/(c+4) with 20% at one copy and 83.3% at twenty', () => {
    expect(apoptosisProbability(1)).toBeCloseTo(0.2, 15);
    expect(apoptosisProbability(20)).toBeCloseTo(20 / 24, 15);
    let previous = apoptosisProbability(1);
    for (let copies = 2; copies <= 20; copies += 1) {
      const next = apoptosisProbability(copies);
      expect(next).toBeGreaterThan(previous);
      expect(next).toBeLessThan(1);
      previous = next;
    }
    expect(() => apoptosisProbability(0)).toThrow(RangeError);
    expect(() => apoptosisProbability(Number.NaN)).toThrow(RangeError);
  });

  it('computes the compressed visual hit probability 1 - exp(-0.012 sqrt(mu))', () => {
    expect(visualHitProbability(0)).toBe(0);
    expect(visualHitProbability(1)).toBeCloseTo(1 - Math.exp(-0.012), 15);
    expect(visualHitProbability(180)).toBeCloseTo(
      1 - Math.exp(-0.012 * Math.sqrt(180)),
      15,
    );
    const slow = visualHitProbability(0.1);
    const mid = visualHitProbability(1);
    const fast = visualHitProbability(180);
    expect(slow).toBeGreaterThan(0);
    expect(mid).toBeGreaterThan(slow);
    expect(fast).toBeGreaterThan(mid);
    expect(fast).toBeLessThan(1);
    expect(fast).toBeCloseTo(0.1487, 3);
    expect(() => visualHitProbability(-0.1)).toThrow(RangeError);
    expect(() => visualHitProbability(Number.NaN)).toThrow(RangeError);
  });
});
