export type OverhaulMode = 'gradual' | 'step';
export interface ShipState { replaced: number; mode: OverhaulMode; reassembly: boolean; replacedParts: number[] }
export const COMPONENT_COUNT = 40;
export const DEFAULT_SHIP_STATE: ShipState = { replaced: 0, mode: 'gradual', reassembly: false, replacedParts: [] };
export function normalizeShipState(value: Partial<ShipState>): ShipState {
  const replacedParts = Array.isArray(value.replacedParts) ? [...new Set(value.replacedParts.filter((i) => Number.isInteger(i) && i >= 0 && i < COMPONENT_COUNT))].sort((a,b)=>a-b) : [];
  const replaced = Number.isFinite(value.replaced) ? Math.max(0, Math.min(COMPONENT_COUNT, Math.round(value.replaced!))) : replacedParts.length;
  const mode = value.mode === 'step' ? 'step' : 'gradual';
  const parts = mode === 'step' ? replacedParts : Array.from({length: replaced}, (_,i)=>i);
  const count = mode === 'step' ? parts.length : replaced;
  return { replaced: count, mode, reassembly: value.reassembly === true && count === COMPONENT_COUNT, replacedParts: parts };
}
export function shipStateFromQuery(query: URLSearchParams): ShipState {
  const mode = query.get('mode') === 'step' ? 'step' : 'gradual'; const raw = query.get('parts') ?? '0';
  return mode === 'step' ? normalizeShipState({ mode, replacedParts: raw.split(',').filter(Boolean).map(Number), reassembly: query.get('reassemble') === '1' }) : normalizeShipState({ replaced: Number(raw), mode, reassembly: query.get('reassemble') === '1' });
}
export function shipStateToQuery(state: ShipState): URLSearchParams {
  const s = normalizeShipState(state); const q = new URLSearchParams();
  if (s.mode === 'step') { q.set('mode', 'step'); if (s.replacedParts.length) q.set('parts', s.replacedParts.join(',')); } else if (s.replaced) q.set('parts', String(s.replaced));
  if (s.reassembly) q.set('reassemble', '1');
  return q;
}
export function replacePart(state: ShipState, index: number): ShipState {
  if (!Number.isInteger(index) || index < 0 || index >= COMPONENT_COUNT) return state;
  if (state.mode !== 'step') return normalizeShipState({ ...state, replaced: Math.max(state.replaced, index + 1) });
  const parts = state.replacedParts.includes(index) ? state.replacedParts.filter((part) => part !== index) : [...state.replacedParts, index];
  return normalizeShipState({ ...state, replacedParts: parts });
}
export function setOverhaul(state: ShipState, percent: number): ShipState {
  return normalizeShipState({ ...state, mode: 'gradual', replaced: Math.round(Math.max(0, Math.min(100, percent)) * COMPONENT_COUNT / 100) });
}
export function shipIdentityScores(state: ShipState) {
  const fraction = normalizeShipState(state).replaced / COMPONENT_COUNT;
  return { continuity: Math.round((1 - fraction * 0.18) * 100), materialOrigin: Math.round((1 - fraction) * 100), originalParts: COMPONENT_COUNT - normalizeShipState(state).replaced };
}
export function triggerReassembly(state: ShipState): ShipState { return normalizeShipState({ ...state, reassembly: state.replaced === COMPONENT_COUNT }); }
