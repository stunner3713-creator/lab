export type SpinAxis = 'x' | 'y' | 'z';
export type SpinOutcome = 1 | -1;
import { BOHR_MAGNETON, ELECTRON_G_FACTOR, REDUCED_PLANCK_CONSTANT } from './constants';

export interface SpinState {
  theta: number;
  phi: number;
}

export interface BlochVector {
  x: number;
  y: number;
  z: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Spin phase after elapsed time in a uniform B field along +z. */
export function precessSpin(state: SpinState, elapsedSeconds: number, fieldTesla: number): SpinState {
  const omega = ELECTRON_G_FACTOR * BOHR_MAGNETON * fieldTesla / REDUCED_PLANCK_CONSTANT;
  return { theta: state.theta, phi: state.phi - omega * elapsedSeconds };
}

export function blochVector(state: SpinState): BlochVector {
  return {
    x: Math.sin(state.theta) * Math.cos(state.phi),
    y: Math.sin(state.theta) * Math.sin(state.phi),
    z: Math.cos(state.theta),
  };
}

export function spinProbabilities(state: SpinState, axis: SpinAxis = 'z') {
  const vector = blochVector(state);
  const projection = vector[axis];
  const up = clamp((1 + projection) / 2, 0, 1);
  return { up, down: 1 - up };
}

export function eigenstate(axis: SpinAxis, outcome: SpinOutcome): SpinState {
  if (axis === 'z') return { theta: outcome === 1 ? 0 : Math.PI, phi: 0 };
  if (axis === 'x') return { theta: Math.PI / 2, phi: outcome === 1 ? 0 : Math.PI };
  return { theta: Math.PI / 2, phi: outcome === 1 ? Math.PI / 2 : -Math.PI / 2 };
}

export function projectSpin(_state: SpinState, axis: SpinAxis, outcome: SpinOutcome): SpinState {
  return eigenstate(axis, outcome);
}

export function measureSpin(state: SpinState, axis: SpinAxis, random = Math.random) {
  const probability = spinProbabilities(state, axis).up;
  const outcome: SpinOutcome = random() < probability ? 1 : -1;
  return { outcome, probability: outcome === 1 ? probability : 1 - probability, state: projectSpin(state, axis, outcome) };
}

export function sequentialProbabilities(state: SpinState, axes: readonly SpinAxis[]) {
  let branches = [{ state, probability: 1 }];
  for (const axis of axes) {
    branches = branches.flatMap((branch) => {
      const probabilities = spinProbabilities(branch.state, axis);
      return ([-1, 1] as const).map((outcome) => ({
        state: projectSpin(branch.state, axis, outcome),
        probability: branch.probability * (outcome === 1 ? probabilities.up : probabilities.down),
      }));
    });
  }
  return branches;
}
