export interface Formula {
  latex: string;
  caption?: string;
  /**
   * Optional simulation state conditions. When present the formula is shown
   * only while every key matches the simulation's current state value; an array
   * value matches any listed state value.
   */
  when?: Record<string, string | readonly string[]>;
}

export interface ReferenceParagraph {
  label: string;
  text: string;
}

/** Persistent reference card rendered below the explanation. */
export interface SimulationReference {
  kicker: string;
  heading: string;
  formulas: Formula[];
  paragraphs: ReferenceParagraph[];
  approximations?: string;
}

/** One precision slider exposed by a simulation control deck. */
export interface SimulationParameter {
  key: string;
  label: string;
  /** Short single-line label for compact desktop control panels. */
  shortLabel?: string;
  symbol: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  value: number;
  decimals?: number;
  hint?: string;
}
