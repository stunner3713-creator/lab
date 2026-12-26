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
    { label: 'Hydrogen density', text: 'The right panel plots normalized hydrogen 1s, 2p₀, or 3d₀ density in an x–z cross-section, in Bohr-radius units.' },
    { label: 'Detector', text: 'Each ring is one sampled spin outcome, accumulated until Reset. Orbital density and spin outcomes are separate quantities.' },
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
    { latex: String.raw`S_{\mathrm{vN}}(\rho)=0;\quad C_Z(|\psi\rangle)=H_2(|\alpha|^2)`, caption: 'The selectively prepared qubit remains pure; C_Z is relative entropy of coherence in the Z basis.' },
    { latex: String.raw`\psi_{100}(r)=\frac{e^{-r/a_0}}{\sqrt{\pi a_0^3}};\quad |\psi_{100}|^2=\frac{e^{-2r/a_0}}{\pi a_0^3}`, caption: 'Hydrogen 1s orbital.' },
    { latex: String.raw`\psi_{210}(r,\vartheta)=\frac{1}{4\sqrt{2\pi a_0^3}}\frac{r}{a_0}e^{-r/(2a_0)}\cos\vartheta`, caption: 'Hydrogen 2p₀ orbital; p₀ denotes m = 0 and its symmetry axis is z.' },
    { latex: String.raw`\psi_{320}(r,\vartheta)=\frac{1}{81\sqrt{6\pi a_0^3}}\left(\frac{r}{a_0}\right)^2e^{-r/(3a_0)}(3\cos^2\vartheta-1)`, caption: 'Hydrogen 3d₀ orbital; the plotted 3dᶻ² density has two angular nodal cones.' },
  ],
  paragraphs: [
    { label: 'Experimental result', text: 'Stern and Gerlach observed spatially separated atomic-beam components in an inhomogeneous magnetic field. Sequential ideal spin analyzers follow the projection probabilities shown here.' },
    { label: 'Spin and orbital', text: 'The Bloch sphere represents spin. The right panel independently plots exact nonrelativistic hydrogenic spatial orbitals. Its symmetry axis follows the Bloch vector projection as a display mapping only; spin does not determine or physically rotate an electron orbital.' },
  ],
  approximations: 'Spin analyzer: ideal spin-1/2 system with instantaneous projective measurements; no analyzer inefficiency, decoherence, or finite field-gradient dynamics. Precession uses the electron Larmor frequency in uniform Bz = 1 mT over 0–36 ns. Density: exact nonrelativistic Coulomb eigenstate |ψₙₗₘ|² for hydrogen in atomic units, plotted as an x–z cross-section (not a line-of-sight projection). A nonlinear, mode-specific false-color map multiplies density intensity by a 40 px exponential display falloff so the atom stays isolated against obsidian; brightness is not an absolute cross-orbital density comparison. Orbital symmetry-axis alignment to the Bloch vector is a visual mapping only, not a spin–orbit interaction.',
  sources: [
    { label: 'W. Gerlach and O. Stern, “Der experimentelle Nachweis der Richtungsquantelung im Magnetfeld,” Zeitschrift für Physik 9 (1922)', url: 'https://doi.org/10.1007/BF01326983' },
    { label: 'P. A. M. Dirac, The Principles of Quantum Mechanics (1930)' },
    { label: 'M. A. Nielsen and I. L. Chuang, Quantum Computation and Quantum Information' },
    { label: 'D. J. Griffiths and D. F. Schroeter, Introduction to Quantum Mechanics, 3rd edition' },
  ],
};
