import type { SimulationReference } from '../lib/lesson-content';

export const QUANTUM_SPIN_BRIEF = {
  takeaway: 'A projective measurement prepares an eigenstate of the measured spin component. Measuring a different component changes the probabilities of later outcomes.',
  prompts: [
    'Prepare |↑z⟩, then measure X and Z. The final Z outcomes split equally.',
    'Drag the Bloch vector or adjust θ and φ; the exact Born probabilities update immediately.',
    'Compare the three-axis measurement train with a single Z measurement.',
  ],
  legend: [
    { label: 'Bloch vector', text: 'The arrow encodes the pure spin-1/2 state; its x, y, z projections determine measurement probabilities.' },
    { label: 'Cloud view', text: 'A schematic radial density display is independent of spin. It is not an atomic orbital calculation.' },
    { label: 'Detector', text: 'Each event is sampled from the Born rule. Counts persist until Reset.' },
  ],
  details: [
    { summary: 'What the sequence shows', paragraphs: [
      'For spin-1/2, Sx and Sz do not commute. An ideal X measurement prepares |+x⟩ or |−x⟩; either state has equal probabilities for the next Z measurement.',
      'This is a sequence of projective measurements. It is not, on its own, a quantum eraser protocol or a contextuality test. Interpretations of state change are separate from the measured outcome statistics.',
    ] },
  ],
} as const;

export const QUANTUM_SPIN_REFERENCE: SimulationReference = {
  kicker: 'SPIN-1/2 · PROJECTIVE MEASUREMENT',
  heading: 'State, probability, and sequential filters',
  formulas: [
    { latex: String.raw`|\psi\rangle=\cos\frac{\theta}{2}|+z\rangle+e^{i\phi}\sin\frac{\theta}{2}|-z\rangle`, caption: 'Pure qubit state in the Sz basis.' },
    { latex: String.raw`P(\pm|\mathbf n)=\frac{1\pm\mathbf r\cdot\mathbf n}{2};\quad P(+z)=\cos^2\frac{\theta}{2}`, caption: 'Born rule; r is the Bloch vector and n is the analyzer axis.' },
    { latex: String.raw`[S_x,S_z]=-i\hbar S_y;\quad P(+z\text{ after }Z\to X\to Z)=\frac12`, caption: 'Each ideal analyzer projects onto the selected axis eigenstate.' },
  ],
  paragraphs: [
    { label: 'Experimental result', text: 'Stern and Gerlach observed spatially separated atomic-beam components in an inhomogeneous magnetic field. Sequential ideal spin analyzers follow the projection probabilities shown here.' },
    { label: 'Model boundary', text: 'This instrument models an abstract spin-1/2 degree of freedom. Its right-hand radial cloud is a schematic visual density, not |ψ(r)|² for a specified atomic orbital.' },
  ],
  approximations: 'Ideal spin-1/2 system; instantaneous projective measurements; no analyzer inefficiency, decoherence, or finite field-gradient dynamics. Precession uses the electron Larmor frequency in a uniform Bz = 1 mT field; the time control spans 0–36 ns. The displayed cloud is schematic and independent of spin. The apparatus does not model an atomic spatial orbital.',
  sources: [
    { label: 'W. Gerlach and O. Stern, “Der experimentelle Nachweis der Richtungsquantelung im Magnetfeld,” Zeitschrift für Physik 9 (1922)', url: 'https://doi.org/10.1007/BF01326983' },
    { label: 'P. A. M. Dirac, The Principles of Quantum Mechanics (1930)' },
    { label: 'M. A. Nielsen and I. L. Chuang, Quantum Computation and Quantum Information' },
  ],
};
