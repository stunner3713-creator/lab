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

/** One legend entry in the "What you are seeing" block. */
export interface BriefLegendItem {
  label: string;
  text: string;
}

/** One collapsible explanation detail in the brief card. */
export interface BriefDetail {
  summary: string;
  paragraphs: readonly string[];
}

/**
 * The standard explanation card shared by every paradox page:
 * takeaway, What to try, What you are seeing, then collapsible details.
 */
export interface SimulationBrief {
  takeaway: string;
  prompts: readonly string[];
  legend: readonly BriefLegendItem[];
  details: readonly BriefDetail[];
}

/** One credited reference figure stored locally in public/. */
export interface ReferenceFigure {
  /** Path relative to the site root, e.g. "reference/diagram.svg". */
  src: string;
  alt: string;
  caption: string;
  author: string;
  license: string;
  licenseUrl?: string;
  sourceUrl: string;
}

/** One source listed in the scientific reference card. */
export interface ReferenceSource {
  label: string;
  url?: string;
}

/** Persistent reference card rendered below the explanation. */
export interface SimulationReference {
  kicker: string;
  heading: string;
  formulas: Formula[];
  paragraphs: ReferenceParagraph[];
  approximations: string;
  figure?: ReferenceFigure;
  sources: readonly ReferenceSource[];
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
