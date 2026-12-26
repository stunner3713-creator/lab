import { describe, expect, it } from 'vitest';
import { blochVector, measureSpin, precessSpin, projectSpin, sampleSternGerlachCascade, sequentialProbabilities, spinProbabilities } from './quantum-spin';

describe('spin-1/2 projective measurement', () => {
  it('returns Born probabilities for the parameterized state', () => {
    const theta = 1.1;
    const p = spinProbabilities({ theta, phi: 0 });
    expect(p.up).toBeCloseTo(Math.cos(theta / 2) ** 2, 12);
    expect(p.down).toBeCloseTo(Math.sin(theta / 2) ** 2, 12);
  });

  it('maps spherical angles to Bloch projection coordinates', () => {
    expect(blochVector({ theta: Math.PI / 2, phi: Math.PI / 2 })).toEqual({ x: expect.closeTo(0), y: expect.closeTo(1), z: expect.closeTo(0) });
  });

  it('computes the Born rule in each selected analyzer basis', () => {
    const state = { theta: Math.PI / 2, phi: Math.PI / 3 };
    expect(spinProbabilities(state, 'z').up).toBeCloseTo(0.5, 12);
    expect(spinProbabilities(state, 'x').up).toBeCloseTo((1 + Math.cos(Math.PI / 3)) / 2, 12);
    expect(spinProbabilities(state, 'y').up).toBeCloseTo((1 + Math.sin(Math.PI / 3)) / 2, 12);
  });

  it('collapses measurements onto the selected X, Y, or Z eigenstate', () => {
    const state = { theta: 1.2, phi: 0.7 };
    expect(measureSpin(state, 'x', () => 0).state).toEqual({ theta: Math.PI / 2, phi: 0 });
    expect(measureSpin(state, 'y', () => 0).state).toEqual({ theta: Math.PI / 2, phi: Math.PI / 2 });
    expect(measureSpin(state, 'z', () => 0).state).toEqual({ theta: 0, phi: 0 });
  });

  it('projects to the selected eigenstate and gives 50/50 final Z after Z-X-Z', () => {
    expect(projectSpin({ theta: 0.2, phi: 0.4 }, 'x', 1)).toEqual({ theta: Math.PI / 2, phi: 0 });
    const branches = sequentialProbabilities({ theta: 0, phi: 0 }, ['z', 'x', 'z']);
    const finalUp = branches.reduce((sum, branch, index) => sum + (index % 2 === 1 ? branch.probability : 0), 0);
    expect(finalUp).toBeCloseTo(0.5, 12);
    expect(branches.reduce((sum, branch) => sum + branch.probability, 0)).toBeCloseTo(1, 12);
  });

  it('precesses phase at the electron Larmor angular frequency in a uniform z field', () => {
    const field = 1e-3;
    const omega = 1.76085963023e11 * field;
    const elapsed = Math.PI / omega;
    const state = precessSpin({ theta: Math.PI / 2, phi: 0 }, elapsed, field);
    expect(state.phi).toBeCloseTo(Math.PI, 7);
    expect(state.theta).toBeCloseTo(Math.PI / 2, 12);
  });

  it('filters to +Z and restores a 50/50 final Z split after X', () => {
    let seed = 41;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
    const cascade = sampleSternGerlachCascade({ theta: 0, phi: 0 }, 4000, random);
    expect(cascade.stage1Plus).toBe(4000);
    expect(cascade.stage1Minus).toBe(0);
    expect(cascade.stage2Plus + cascade.stage2Minus).toBe(4000);
    expect(cascade.finalPlus / 4000).toBeCloseTo(0.5, 1);
    expect(cascade.finalMinus / 4000).toBeCloseTo(0.5, 1);
    expect(cascade.stage1Events).toHaveLength(4000);
    expect(cascade.stage2Events).toHaveLength(4000);
    expect(cascade.finalEvents).toHaveLength(4000);
  });
});
