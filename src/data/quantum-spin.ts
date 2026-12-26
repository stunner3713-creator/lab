import type { SimulationReference } from '../lib/lesson-content';

export const QUANTUM_SPIN_BRIEF = {
  takeaway: 'A projective measurement prepares an eigenstate of the measured spin component. Measuring a different component changes the probabilities of later outcomes.',
  prompts: [
    'Prepare |↑z⟩, then measure X and Z. The final Z outcomes split equally.',
    'Adjust θ and φ; the Bloch vector and separate spin-axis overlay update together.',
    'Rotate the atom view and compare the spherical 1s cloud with the two-lobed 2p_z cloud.',
  ],
  legend: [
    { label: 'Bloch vector', text: 'The arrow encodes the pure spin-1/2 state; its x, y, z projections determine measurement probabilities.' },
    { label: 'Electron cloud', text: 'Cyan points are Monte Carlo samples from the selected normalized hydrogen orbital density, in Bohr-radius units.' },
    { label: 'Spin axis', text: 'The gold arrow shows the qubit Bloch vector as an overlay. Spin orientation does not set or rotate the spatial orbital.' },
  ],
  details: [
    { summary: 'Spin and spatial state', paragraphs: [
      'The left panel represents a pure spin-1/2 state. The right panel represents a separate hydrogenic spatial eigenstate. Changing θ and φ moves the spin vector overlay; selecting 1s or 2p_z changes the orbital samples.',
      'For spin-1/2, Sx and Sz do not commute. The Z→X→Z controls remain a projective measurement demonstration: stage 1 transmits only |+z⟩, and the final Z result is 50/50 among transmitted atoms.',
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
    { latex: String.raw`|\psi_{100}|^2=\frac{1}{\pi a_0^3}e^{-2r/a_0};\quad |\psi_{210}|^2=\frac{z^2}{32\pi a_0^5}e^{-r/a_0}`, caption: 'Hydrogen 1s and 2p_z spatial densities; point samples are generated in dimensionless Bohr-radius coordinates.' },
  ],
  paragraphs: [
    { label: 'Experimental result', text: 'Stern and Gerlach observed spatially separated atomic-beam components in an inhomogeneous magnetic field. Sequential ideal spin analyzers follow the projection probabilities shown here.' },
    { label: 'Spatial model', text: 'The atom view samples the exact nonrelativistic Coulomb eigenstate densities for hydrogen 1s and 2p_z. The perspective view rotates the camera. The gold arrow is the independent spin state, not an orbital axis.' },
  ],
  approximations: 'The cloud is a finite 1,800-point Monte Carlo rendering of normalized hydrogenic densities in atomic units (a₀ = 1), with perspective projection and depth-dependent point opacity; plotted brightness is not an absolute cross-orbital density comparison. The camera rotation changes only the view. Spin and orbital degrees of freedom are independent here, with no spin-orbit coupling. Ideal spin-1/2 projective measurements have unit efficiency and no decoherence. The optional precession control uses the electron Larmor frequency in uniform Bz = 1 mT over 0–36 ns. In the Z→X→Z train, stage 1 blocks the −Z channel; stages 2 and 3 operate on the transmitted +Z ensemble.',
  sources: [
    { label: 'W. Gerlach and O. Stern, “Der experimentelle Nachweis der Richtungsquantelung im Magnetfeld,” Zeitschrift für Physik 9 (1922)', url: 'https://doi.org/10.1007/BF01326983' },
    { label: 'P. A. M. Dirac, The Principles of Quantum Mechanics (1930)' },
    { label: 'M. A. Nielsen and I. L. Chuang, Quantum Computation and Quantum Information' },
    { label: 'D. J. Griffiths and D. F. Schroeter, Introduction to Quantum Mechanics, 3rd edition' },
  ],
};
