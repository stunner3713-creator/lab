/**
 * Pure, deterministic tissue lattice for the Peto's paradox cellular view.
 *
 * Each site holds one cell with a hit count in [0, d]. A cell is:
 * - healthy at 0 hits,
 * - damaged at 1..d-1 hits,
 * - transformed at d hits (it has evaded apoptosis and persists).
 *
 * One step is one schematic surveillance cycle:
 * 1. Every non-transformed cell independently acquires a spontaneous DNA hit
 *    with probability visualHitProbability(mu).
 * 2. Every damaged cell (1..d-1 hits) is exposed to p53-dependent apoptosis
 *    with probability p_clear = copies / (copies + 4). Cleared sites are
 *    re-seeded by a healthy daughter cell (compensatory division).
 * 3. A few healthy cells flash as background divisions (no state change).
 *
 * Transformed cells are never cleared in this schematic: they represent cells
 * that have lost p53-dependent apoptosis. This is a teaching model of the
 * rules, not a quantitative simulation of a real tissue.
 */

import { ARMITAGE_DOLL_STAGES, apoptosisProbability, visualHitProbability } from './petos-paradox';

export interface TissueEvents {
  /** Cell indices that gained a DNA hit this cycle. */
  hits: number[];
  /** Cell indices cleared by apoptosis this cycle. */
  cleared: number[];
  /** Cell indices that reached d hits and became transformed this cycle. */
  transformed: number[];
  /** Healthy cell indices that flashed as background divisions. */
  divisions: number[];
}

export interface TissueCounts {
  total: number;
  healthy: number;
  damaged: number;
  transformed: number;
}

/** Small deterministic PRNG for tests and reproducible runs. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class TissueField {
  readonly cols: number;
  readonly rows: number;
  readonly size: number;
  /** Hit count per cell, 0..ARMITAGE_DOLL_STAGES. */
  readonly hits: Uint8Array;

  damageEvents = 0;
  clearedEvents = 0;
  transformedEvents = 0;
  /** Damaged-cell cycles that were at risk of apoptotic clearance. */
  surveillanceExposures = 0;
  cycles = 0;

  private readonly rng: () => number;

  constructor(cols: number, rows: number, rng: () => number = Math.random) {
    if (!Number.isInteger(cols) || cols < 1 || !Number.isInteger(rows) || rows < 1) {
      throw new RangeError('Tissue dimensions must be positive integers.');
    }
    this.cols = cols;
    this.rows = rows;
    this.size = cols * rows;
    this.hits = new Uint8Array(this.size);
    this.rng = rng;
  }

  reset(): void {
    this.hits.fill(0);
    this.damageEvents = 0;
    this.clearedEvents = 0;
    this.transformedEvents = 0;
    this.surveillanceExposures = 0;
    this.cycles = 0;
  }

  counts(): TissueCounts {
    let healthy = 0;
    let damaged = 0;
    let transformed = 0;
    for (let i = 0; i < this.size; i += 1) {
      const h = this.hits[i]!;
      if (h === 0) healthy += 1;
      else if (h >= ARMITAGE_DOLL_STAGES) transformed += 1;
      else damaged += 1;
    }
    return { total: this.size, healthy, damaged, transformed };
  }

  /** Measured clearances divided by damaged-cell cycles (0 when no exposure). */
  observedApoptosisRate(): number {
    return this.surveillanceExposures > 0
      ? this.clearedEvents / this.surveillanceExposures
      : 0;
  }

  step(
    mutationMultiplier: number,
    tp53Copies: number,
    backgroundDivisions = 2,
  ): TissueEvents {
    const stages = ARMITAGE_DOLL_STAGES;
    const pDamage = visualHitProbability(mutationMultiplier);
    const pClear = apoptosisProbability(tp53Copies);
    const events: TissueEvents = {
      hits: [],
      cleared: [],
      transformed: [],
      divisions: [],
    };

    // 1. Spontaneous DNA hits.
    if (pDamage > 0) {
      for (let i = 0; i < this.size; i += 1) {
        const h = this.hits[i]!;
        if (h >= stages) continue;
        if (this.rng() < pDamage) {
          const next = h + 1;
          this.hits[i] = next;
          this.damageEvents += 1;
          events.hits.push(i);
          if (next >= stages) {
            this.transformedEvents += 1;
            events.transformed.push(i);
          }
        }
      }
    }

    // 2. p53-dependent apoptotic clearance of damaged cells.
    for (let i = 0; i < this.size; i += 1) {
      const h = this.hits[i]!;
      if (h === 0 || h >= stages) continue;
      this.surveillanceExposures += 1;
      if (this.rng() < pClear) {
        this.hits[i] = 0;
        this.clearedEvents += 1;
        events.cleared.push(i);
      }
    }

    // 3. Background healthy-cell divisions (visual turnover only).
    if (backgroundDivisions > 0 && pDamage < 1) {
      const attempts = backgroundDivisions * 8;
      for (
        let attempt = 0;
        attempt < attempts && events.divisions.length < backgroundDivisions;
        attempt += 1
      ) {
        const index = Math.floor(this.rng() * this.size);
        if (this.hits[index] === 0 && !events.divisions.includes(index)) {
          events.divisions.push(index);
        }
      }
    }

    this.cycles += 1;
    return events;
  }
}
