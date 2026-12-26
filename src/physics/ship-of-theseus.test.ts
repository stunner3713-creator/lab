import { describe, expect, it } from 'vitest';
import { DEFAULT_SHIP_STATE, normalizeShipState, replacePart, setOverhaul, triggerReassembly } from '../lib/ship-of-theseus-state';
import { identityMetrics } from './ship-of-theseus';
describe('Ship of Theseus model', () => {
 it('bounds normalized component state', () => { expect(normalizeShipState({ replaced: 99 }).replaced).toBe(20); expect(normalizeShipState({ replaced: -2 }).replaced).toBe(0); });
 it('tracks component replacement and gradual overhaul', () => { expect(replacePart(DEFAULT_SHIP_STATE, 3).replaced).toBe(4); expect(setOverhaul(DEFAULT_SHIP_STATE, 50).replaced).toBe(10); });
 it('reports explicit framework scores, not probabilities', () => { expect(identityMetrics(DEFAULT_SHIP_STATE)).toEqual({ continuity: 100, materialOrigin: 100, originalParts: 20 }); expect(identityMetrics(setOverhaul(DEFAULT_SHIP_STATE,100))).toEqual({ continuity: 100, materialOrigin: 0, originalParts: 0 }); });
 it('allows the reassembly trigger only at complete replacement', () => { expect(triggerReassembly(DEFAULT_SHIP_STATE).reassembly).toBe(false); expect(triggerReassembly(setOverhaul(DEFAULT_SHIP_STATE,100)).reassembly).toBe(true); });
});
