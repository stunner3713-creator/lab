export interface Formula {
  latex: string;
  caption?: string;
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
  symbol: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  value: number;
  decimals?: number;
  hint?: string;
}
