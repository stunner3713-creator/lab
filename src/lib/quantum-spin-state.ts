import type { SpinAxis, SpinState } from '../physics/quantum-spin';

export interface QuantumSpinRunState {
  spin: SpinState;
  axis: SpinAxis;
  elapsedSeconds: number;
}

export const DEFAULT_QUANTUM_SPIN_STATE: QuantumSpinRunState = {
  spin: { theta: Math.PI / 2, phi: Math.PI / 2 },
  axis: 'z',
  elapsedSeconds: 0,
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
    elapsedSeconds: Math.min(86_400, Math.max(0, Number.isFinite(state.elapsedSeconds) ? state.elapsedSeconds : 0)),
  };
}

export function parseQuantumSpinState(params: URLSearchParams): QuantumSpinRunState {
  const axis = params.get('axis');
  return normalizeQuantumSpinState({
    spin: {
      theta: finite(params.get('theta'), DEFAULT_QUANTUM_SPIN_STATE.spin.theta * 180 / Math.PI) * Math.PI / 180,
      phi: finite(params.get('phi'), DEFAULT_QUANTUM_SPIN_STATE.spin.phi * 180 / Math.PI) * Math.PI / 180,
    },
    axis: axis === 'x' || axis === 'y' || axis === 'z' ? axis : 'z',
    elapsedSeconds: finite(params.get('tau'), finite(params.get('t'), 0) * 1e-9),
  });
}

export function serializeQuantumSpinState(params: URLSearchParams, state: QuantumSpinRunState): URLSearchParams {
  const normalized = normalizeQuantumSpinState(state);
  params.set('theta', (normalized.spin.theta * 180 / Math.PI).toFixed(1));
  params.set('phi', (normalized.spin.phi * 180 / Math.PI).toFixed(1));
  params.set('tau', normalized.elapsedSeconds.toFixed(6));
  params.delete('t');
  params.set('axis', normalized.axis);
  params.delete('orbital');
  return params;
}
