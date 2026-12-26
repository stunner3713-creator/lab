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
    { label: 'Magnet', text: 'A field gradient couples to the magnetic moment component along the selected analyzer axis and separates the two spin outcomes.' },
    { label: 'Detector', text: 'Cyan records +ℏ/2; amber records −ℏ/2. Hits accumulate until Reset.' },
  ],
  details: [
    { summary: 'What the sequence shows', paragraphs: [
      'For spin-1/2, Sx and Sz do not commute. Stage 1 transmits only |+z⟩. The X analyzer at stage 2 prepares |+x⟩ or |−x⟩, and each state has equal probabilities for the final Z analyzer.',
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
    { latex: String.raw`S_{\mathrm{vN}}(\rho)=0;\quad C_Z(|\psi\rangle)=H_2(|\alpha|^2)`, caption: 'The selectively prepared qubit remains pure; C_Z is relative entropy of coherence in the Z basis.' },
  ],
  paragraphs: [
    { label: 'Experimental result', text: 'Stern and Gerlach observed spatially separated atomic-beam components in an inhomogeneous magnetic field. Sequential ideal spin analyzers follow the projection probabilities shown here.' },
    { label: 'Apparatus model', text: 'Each magnet is shown as a schematic pole-piece pair with a field gradient along the selected axis. Trajectory separation is a diagram of the measured eigenvalue channels; the instrument does not integrate a finite magnetic field profile or atomic center-of-mass motion.' },
  ],
  approximations: 'Ideal spin-1/2 projective analyzers with unit efficiency and no decoherence. The pole-piece geometry and beam paths are schematic; the renderer does not solve the magnetic field or propagate atomic wave packets. The optional precession control uses the electron Larmor frequency in uniform Bz = 1 mT over 0–36 ns. In the Z→X→Z train, stage 1 blocks the −Z channel; stages 2 and 3 operate on the transmitted +Z ensemble.',
  sources: [
    { label: 'W. Gerlach and O. Stern, “Der experimentelle Nachweis der Richtungsquantelung im Magnetfeld,” Zeitschrift für Physik 9 (1922)', url: 'https://doi.org/10.1007/BF01326983' },
    { label: 'P. A. M. Dirac, The Principles of Quantum Mechanics (1930)' },
    { label: 'M. A. Nielsen and I. L. Chuang, Quantum Computation and Quantum Information' },
    { label: 'D. J. Griffiths and D. F. Schroeter, Introduction to Quantum Mechanics, 3rd edition' },
  ],
};
