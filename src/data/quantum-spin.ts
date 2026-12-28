import type { SimulationReference } from '../lib/lesson-content';

export const QUANTUM_SPIN_BRIEF = {
  takeaway: 'A projective measurement prepares an eigenstate of the measured spin component. Measuring a different component changes the probabilities of later outcomes.',
  prompts: [
    'Select a basis state and compare the exact Born probabilities in the paired gauges.',
    'Trigger a measurement to collapse the state vector and append the outcome to the event histogram.',
    'Run the Z→X→Z train to compare sequential projective measurements.',
  ],
  legend: [
    { label: 'State vector', text: 'The gold arrow encodes the pure spin-1/2 state on a camera-rotatable Bloch sphere. The phase trail follows the constant-θ latitude swept by Larmor precession.' },
    { label: 'Born gauges', text: 'Cyan and amber bars show exact probabilities for the selected X, Y, or Z measurement basis.' },
    { label: 'Collapse histogram', text: 'Grouped event bins show accumulated projective outcomes for the selected analyzer axis.' },
  ],
  details: [
    { summary: 'Projective measurement sequence', paragraphs: [
      'For spin-1/2, Sx and Sz do not commute. Stage 1 of the Z→X→Z train selects |+z⟩. The X analyzer prepares |+x⟩ or |−x⟩, and each state has equal probabilities at the final Z analyzer.',
      'This is a sequence of ideal projective measurements. It is not, on its own, a quantum eraser protocol or contextuality test. Interpretations of state change are separate from the measured outcome statistics.',
    ] },
  ],
} as const;

export const QUANTUM_SPIN_REFERENCE: SimulationReference = {
  kicker: 'Scientific card',
  heading: 'Spin-1/2 projective measurement: state, probability, and sequential filters',
  formulas: [
    { latex: String.raw`|\psi\rangle=\cos\frac{\theta}{2}|+z\rangle+e^{i\phi}\sin\frac{\theta}{2}|-z\rangle`, caption: 'Pure qubit state in the Sz basis.' },
    { latex: String.raw`P(\pm|\mathbf n)=\frac{1\pm\mathbf r\cdot\mathbf n}{2};\quad P(+z)=\cos^2\frac{\theta}{2}`, caption: 'Born rule; r is the Bloch vector and n is the analyzer axis.' },
    { latex: String.raw`[S_x,S_z]=-i\hbar S_y;\quad P(+z\text{ after }Z\to X\to Z)=\frac12`, caption: 'Each ideal analyzer projects onto the selected axis eigenstate.' },
    { latex: String.raw`S_{\mathrm{vN}}(\rho)=0;\quad C_Z(|\psi\rangle)=H_2(|\alpha|^2)`, caption: 'The selectively prepared qubit remains pure; C_Z is relative entropy of coherence in the Z basis.' },
  ],
  paragraphs: [
    {
      label: 'Observed',
      text: 'Each spin measurement returns one of two outcomes, ±½ along the selected X, Y, or Z analyzer axis, never a fractional value. The paired Born gauges show the exact probabilities P(±|n) = (1 ± r·n)/2 for the current pure state, while the collapse histogram accumulates finite sampled outcomes for the selected axis. In the Z→X→Z train, an X outcome of |+x⟩ or |−x⟩ is followed by roughly 50:50 ±Z counts because the two X eigenstates have equal Z-basis weights.',
    },
    {
      label: 'Measurement',
      text: 'An ideal analyzer projects a pure spin-1/2 state onto one of the two eigenstates along its selected axis, preparing that eigenstate for subsequent measurements. Because Sx and Sz do not commute, measuring X destroys the previous Z preparation. The gauge values are Born probabilities; the histogram contains finite sampled outcomes from independent state preparations. Stage 1 of the Z→X→Z train blocks the −Z channel, and stages 2 and 3 act on the transmitted +Z ensemble.',
    },
    {
      label: 'Interpretation',
      text: 'Quantum mechanics predicts outcome probabilities from the Born rule and updates the pure state to the measured eigenstate under ideal projective measurement. Interpretations differ on whether that state change is physical collapse, an information update, or branching; the simulation reports the outcome statistics and does not choose an interpretation. No conscious observer is required.',
    },
    {
      label: 'Scope',
      text: 'The model is a pure spin-1/2 qubit with ideal projective measurements of unit efficiency and no decoherence. State preparation sets θ and φ directly, or selects a basis preset; the precession control applies φ(t) = φ₀ + ωt in a uniform Bz = 100 pT field (Larmor period ≈0.357 s) without relaxation. The camera rotation is a view change only, and the phase trail follows a constant-θ latitude that becomes the equator at θ = 90°. Counts in the collapse histogram are a finite random sample that persists until Reset.',
    },
  ],
  approximations: 'Ideal spin-1/2 projective measurements have unit efficiency and no decoherence. The Born gauges are exact for the current pure state; the collapse histogram is a finite random sample whose counts persist until Reset. The precession control applies φ(t)=φ₀+ωt in a uniform Bz = 100 pT field (Larmor period ≈0.357 s); the camera rotation is a view change only. The phase trail follows a constant-θ latitude and becomes the equator at θ=90°. In the Z→X→Z train, stage 1 blocks the −Z channel; stages 2 and 3 operate on the transmitted +Z ensemble.',
  sources: [
    { label: 'W. Gerlach and O. Stern, “Der experimentelle Nachweis der Richtungsquantelung im Magnetfeld,” Zeitschrift für Physik 9 (1922)', url: 'https://doi.org/10.1007/BF01326983' },
    { label: 'P. A. M. Dirac, The Principles of Quantum Mechanics (1930)' },
    { label: 'M. A. Nielsen and I. L. Chuang, Quantum Computation and Quantum Information' },
    { label: 'D. J. Griffiths and D. F. Schroeter, Introduction to Quantum Mechanics, 3rd edition' },
  ],
};
