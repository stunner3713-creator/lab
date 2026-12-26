import { describe, expect, it } from 'vitest';
import { DEFAULT_SHIP_STATE, normalizeShipState, replacePart, setOverhaul, shipStateFromQuery, shipStateToQuery, triggerReassembly } from './ship-of-theseus-state';
describe('ship state',()=>{
 it('normalizes bounds and mode',()=>expect(normalizeShipState({replaced:NaN,mode:'other' as never})).toEqual(DEFAULT_SHIP_STATE));
 it('round trips shareable state',()=>{const state=triggerReassembly(setOverhaul({...DEFAULT_SHIP_STATE,mode:'step'},100));expect(shipStateFromQuery(shipStateToQuery(state))).toEqual(state)});
 it('handles a selected replacement and clamps overhaul',()=>{expect(replacePart({...DEFAULT_SHIP_STATE,mode:'step'},8).replacedParts).toEqual([8]);expect(replacePart(DEFAULT_SHIP_STATE,8).replaced).toBe(9);expect(setOverhaul(DEFAULT_SHIP_STATE,150).replaced).toBe(30)});
 it('clears invalid reassembly at incomplete overhaul',()=>expect(normalizeShipState({replaced:1,reassembly:true}).reassembly).toBe(false));
});
