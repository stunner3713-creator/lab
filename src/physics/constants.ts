/**
 * CODATA / SI defined physical constants.
 * Values are exact SI definitions unless a standard uncertainty is noted.
 */
export const PLANCK_CONSTANT = 6.62607015e-34; // J s (exact)
export const REDUCED_PLANCK_CONSTANT = PLANCK_CONSTANT / (2 * Math.PI); // J s
export const SPEED_OF_LIGHT = 299_792_458; // m/s (exact)
/** Julian year of exactly 365.25 days. */
export const JULIAN_YEAR_SECONDS = 365.25 * 86_400; // s (exact)
/** Distance light travels in one Julian year, c * yr. */
export const LIGHT_YEAR_METRES = SPEED_OF_LIGHT * JULIAN_YEAR_SECONDS; // m
export const ELEMENTARY_CHARGE = 1.602176634e-19; // C (exact)
/** CODATA 2022 recommended value. */
export const ELECTRON_MASS = 9.1093837139e-31; // kg
/** CODATA 2022 electron g-factor magnitude. */
export const ELECTRON_G_FACTOR = 2.00231930436092;
/** Bohr magneton, derived from the exact SI charge and Planck constant. */
export const BOHR_MAGNETON = ELEMENTARY_CHARGE * REDUCED_PLANCK_CONSTANT / (2 * ELECTRON_MASS); // J/T
