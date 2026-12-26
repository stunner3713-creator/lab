import type { SimulationReference } from '../lib/lesson-content';
export const SHIP_BRIEF = {
 takeaway: 'Ship A keeps a continuous working history. Ship B keeps the original components. The bench displays two criteria; it cannot settle which criterion defines numerical identity.',
 prompts: ['Move overhaul to 100%: Ship A has no original components; Ship B can be fully reassembled.', 'Click a component on Ship A or press Replace next component.', 'Compare uninterrupted service with the fraction of original matter in each ship.'],
 details: [
  { summary: 'Four causes and persistence', paragraphs: ['Aristotle’s four causes distinguish matter (what a thing is made from) from form (the organization that makes it the kind of thing it is), alongside efficient and final causes. Ship A retains an organized ship form and uninterrupted operation as its matter changes. Ship B regains the original matter but is assembled later.', 'Spatio-temporal continuity and perdurantism treat an object as extending through time. Ship A has an unbroken functional history; a four-dimensional account represents its temporal parts as one spacetime worm. Mereological essentialism instead makes constituent parts essential, favoring Ship B under the original-parts criterion. These are competing accounts, not instrument readings.'] },
  { summary: 'The reassembly case', paragraphs: ['The slider replaces twenty schematic parts in order: twelve horizontal hull strakes, followed by mast, yardarm, four sail panels, rowing oars, and the steering oar. At full overhaul, the discarded original parts are shown reassembled as Ship B. Whether reassembly creates a numerically identical ship remains contested; the display reports what each chosen criterion favors.'] },
  { summary: 'Scope of the model', paragraphs: ['The galley blueprint is schematic, not a historically exact reconstruction. Twelve strakes and eight rigging or steerage parts stand in for many real components; replacement order is chosen for interaction. The continuity score uses a declared convention that preserves a high score while function continues. The material score is the fraction of original components remaining in Ship A. Neither is a probability or empirical measurement.'] },
 ],
} as const;
export const SHIP_REFERENCE: SimulationReference = {
 kicker: 'Philosophical reference', heading: 'Identity criteria and the Theseus problem',
 formulas: [
  { latex: String.raw`T_A = 100\%, \quad T_B = 0\%, \quad M_A = 100(1-r), \quad M_B = 100r, \quad r = \frac{n_{\rm replaced}}{20}`, caption: 'The bench holds uninterrupted service for Ship A at 100% and treats Ship B as discontinuous; material-origin fractions move from A to B as original parts migrate.' },
  { latex: String.raw`n_{\rm replaced}=20 \;\Longrightarrow\; M_A=0,\quad M_B=100\%`, caption: 'At full overhaul Ship A contains no original components and Ship B contains all twenty original blueprint parts.' },
 ],
 paragraphs: [
  { label: 'Interpretations', text: 'Spatio-temporal continuity (often associated with Locke’s account of persistence and contemporary worm theories) favors Ship A. A strict original-constituent criterion favors Ship B. Aristotelian form and matter distinguish the preserved organization from the replaced material. Four-dimensionalism treats persistence as temporal extension through spacetime; it does not by itself select a unique answer to every reassembly case.' },
  { label: 'Historical accounts', text: 'Plutarch reports that Athenians preserved Theseus’ ship by replacing decayed timbers, prompting later debate over whether the vessel remained the same. Thomas Hobbes sharpened the case by asking what happens when the removed planks are later reassembled into another ship.' },
 ],
 approximations: 'This is a conceptual model, not a physical experiment. The galley blueprint is schematic and groups the vessel into twelve horizontal hull strakes plus eight rigging or steerage parts; actual ships have many more components and replacements need not occur in this order. The service and material-origin readouts are explicit criteria, not objective identity probabilities. Reassembly is represented as complete only at 100% overhaul.',
 sources: [
  { label: 'Plutarch, Life of Theseus, 23.1 (Perseus Digital Library).', url: 'https://www.perseus.tufts.edu/hopper/text?doc=Plut.+Thes.+23.1' },
  { label: 'Hobbes, Thomas. De Corpore (1655), Part II, chapter XI, section 7.', url: 'https://archive.org/details/englishworkstho05hobbgoog/page/n174/mode/2up' },
  { label: 'Locke, John. An Essay Concerning Human Understanding (1689), Book II, chapter XXVII.', url: 'https://www.gutenberg.org/files/10615/10615-h/10615-h.htm#link2HCH0027' },
 ],
};
