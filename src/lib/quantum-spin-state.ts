import type { SpinAxis, SpinState } from '../physics/quantum-spin';
import type { HydrogenOrbital } from '../physics/hydrogen-orbitals';

export interface QuantumSpinRunState {
  spin: SpinState;
  axis: SpinAxis;
  elapsedNs: number;
  orbital: HydrogenOrbital;
}

export const DEFAULT_QUANTUM_SPIN_STATE: QuantumSpinRunState = {
  spin: { theta: Math.PI / 2, phi: Math.PI / 2 },
  axis: 'z',
  elapsedNs: 0,
  orbital: '1s',
};

const finite = (value: string | null, fallback: number) => {
  if (value === null || value.trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export function normalizeQuantumSpinState(state: QuantumSpinRunState): QuantumSpinRunState {
  const wrapPhi = ((state.spin.phi + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return {
    spin: {
      theta: Math.min(Math.PI, Math.max(0, Number.isFinite(state.spin.theta) ? state.spin.theta : DEFAULT_QUANTUM_SPIN_STATE.spin.theta)),
      phi: Number.isFinite(state.spin.phi) ? wrapPhi : DEFAULT_QUANTUM_SPIN_STATE.spin.phi,
    },
    axis: state.axis === 'x' || state.axis === 'y' ? state.axis : 'z',
    elapsedNs: Math.min(36, Math.max(0, Number.isFinite(state.elapsedNs) ? state.elapsedNs : 0)),
    orbital: state.orbital === '2pz' || state.orbital === '3dz2' ? state.orbital : '1s',
  };
}

export function parseQuantumSpinState(params: URLSearchParams): QuantumSpinRunState {
  const axis = params.get('axis');
  const requestedOrbital = params.get('orbital');
  return normalizeQuantumSpinState({
    spin: {
      theta: finite(params.get('theta'), DEFAULT_QUANTUM_SPIN_STATE.spin.theta * 180 / Math.PI) * Math.PI / 180,
      phi: finite(params.get('phi'), DEFAULT_QUANTUM_SPIN_STATE.spin.phi * 180 / Math.PI) * Math.PI / 180,
    },
    axis: axis === 'x' || axis === 'y' || axis === 'z' ? axis : 'z',
    elapsedNs: finite(params.get('t'), 0),
    orbital: requestedOrbital === '2pz' || requestedOrbital === '3dz2' ? requestedOrbital : '1s',
  });
}

export function serializeQuantumSpinState(params: URLSearchParams, state: QuantumSpinRunState): URLSearchParams {
  const normalized = normalizeQuantumSpinState(state);
  params.set('theta', (normalized.spin.theta * 180 / Math.PI).toFixed(1));
  params.set('phi', (normalized.spin.phi * 180 / Math.PI).toFixed(1));
  params.set('t', normalized.elapsedNs.toFixed(1));
  params.set('axis', normalized.axis);
  params.set('orbital', normalized.orbital);
  return params;
}
