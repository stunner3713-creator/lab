import { describe, expect, it } from 'vitest';
import { DEFAULT_QUANTUM_SPIN_STATE, normalizeQuantumSpinState, parseQuantumSpinState, serializeQuantumSpinState } from './quantum-spin-state';

describe('quantum spin URL state', () => {
  it('uses the equal superposition default and round-trips the canonical parameters', () => {
    expect(DEFAULT_QUANTUM_SPIN_STATE.spin.theta).toBeCloseTo(Math.PI / 2);
    const params = serializeQuantumSpinState(new URLSearchParams(), { spin: { theta: 1.2, phi: -0.8 }, axis: 'y', elapsedSeconds: 0.123 });
    const restored = parseQuantumSpinState(params);
    expect(restored.axis).toBe('y');
    expect(restored.elapsedSeconds).toBeCloseTo(0.123);
    expect(restored.spin.theta).toBeCloseTo(1.2, 2);
    expect(restored.spin.phi).toBeCloseTo(-0.8, 2);
  });

  it('normalizes missing, invalid, and out-of-range values', () => {
    const parsed = parseQuantumSpinState(new URLSearchParams('theta=nope&phi=720&axis=q&t=90'));
    expect(parsed.axis).toBe('z'); expect(parsed.elapsedSeconds).toBeCloseTo(90e-9);
    expect(parsed.spin.theta).toBeCloseTo(Math.PI / 2); expect(parsed.spin.phi).toBeCloseTo(0);
    const normalized = normalizeQuantumSpinState({ spin: { theta: -1, phi: 5 * Math.PI }, axis: 'x', elapsedSeconds: -2 });
    expect(normalized.axis).toBe('x'); expect(normalized.elapsedSeconds).toBe(0);
    expect(normalized.spin.theta).toBe(0); expect(Math.abs(normalized.spin.phi)).toBeCloseTo(Math.PI);
    const legacy = new URLSearchParams('orbital=invalid');
    parseQuantumSpinState(legacy);
    serializeQuantumSpinState(legacy, DEFAULT_QUANTUM_SPIN_STATE);
    expect(legacy.has('orbital')).toBe(false);
  });
});
