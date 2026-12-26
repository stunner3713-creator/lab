import { COMPONENT_COUNT, shipIdentityScores, type ShipState } from '../lib/ship-of-theseus-state';
export const SHIP_COMPONENT_COUNT = COMPONENT_COUNT;
/** Framework scores are declared conventions, not physical probabilities. */
export function identityMetrics(state: ShipState) { return shipIdentityScores(state); }
