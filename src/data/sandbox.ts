import type { SimulationStep } from '../lib/simulation-engine';

export type SandboxState = {
  shape: 'line' | 'circle' | 'figure-eight';
  /** Fraction of the shorter canvas side. */
  amplitude: number;
  /** Cycles per second at 1x speed. */
  frequency: number;
  markerRadius: number;
};

export const SANDBOX_STEPS: SimulationStep<SandboxState>[] = [
  {
    id: 'line',
    title: 'Move along a line',
    description:
      'Step one sets a straight path. The marker follows the stateConfig of this step.',
    takeaways: [
      'Each step owns a stateConfig, and every transition sends it to the stage.',
      'The stage resets its clock on each step change.',
    ],
    formulas: [
      {
        latex: 'y(t) = A \\sin(2\\pi f t)',
        caption: 'Placeholder motion for the demo marker.',
      },
    ],
    stateConfig: {
      shape: 'line',
      amplitude: 0.24,
      frequency: 0.5,
      markerRadius: 11,
    },
  },
  {
    id: 'circle',
    title: 'Switch to a circle',
    description:
      'Next replaces the state with a circular path. The same canvas renders it without step-specific code.',
    takeaways: [
      'The step engine does not depend on rendering.',
      'The canvas reads only the current stateConfig.',
    ],
    formulas: [
      {
        latex:
          '\\begin{aligned} x(t) &= R\\cos(2\\pi f t) \\\\ y(t) &= R\\sin(2\\pi f t) \\end{aligned}',
        caption: 'Placeholder circular path.',
      },
    ],
    stateConfig: {
      shape: 'circle',
      amplitude: 0.26,
      frequency: 0.45,
      markerRadius: 12,
    },
  },
  {
    id: 'figure-eight',
    title: 'Trace a figure eight',
    description:
      'The last state changes the path again. Use Back, the step dots, or Reset to replay any transition.',
    takeaways: [
      'Step transitions are deterministic and covered by unit tests.',
      'A production simulation replaces the demo state with physics state.',
    ],
    formulas: [
      {
        latex:
          '\\begin{aligned} x(t) &= A\\sin(2\\pi f t) \\\\ y(t) &= A\\sin(4\\pi f t) \\end{aligned}',
        caption: 'Placeholder figure-eight path.',
      },
    ],
    stateConfig: {
      shape: 'figure-eight',
      amplitude: 0.3,
      frequency: 0.4,
      markerRadius: 10,
    },
  },
];
