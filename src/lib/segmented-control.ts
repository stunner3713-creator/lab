/**
 * Shared segmented-control contract and keyboard behavior.
 *
 * Every discrete selector in the site (source regime, slit count, which-way
 * detector, ...) renders through SegmentedControl.astro so tile geometry,
 * ARIA semantics, and radio-group keyboard navigation stay identical.
 */
export interface SegmentOption {
  value: string;
  /** Short, single-line visible label. */
  label: string;
  /** Optional short secondary line. */
  hint?: string;
  /** Full label and explanation exposed as a tooltip/accessible name. */
  title?: string;
  ariaLabel?: string;
  /** Extra data-* attributes passed through to the option button. */
  data?: Record<string, string>;
  disabled?: boolean;
}

/** Normalize a record into data-* attributes for Astro spreads. */
export function toDataAttributes(
  data: Record<string, string> | undefined,
): Record<string, string> {
  if (!data) return {};
  const attributes: Record<string, string> = {};
  for (const [key, value] of Object.entries(data)) {
    attributes[key.startsWith('data-') ? key : `data-${key}`] = value;
  }
  return attributes;
}

/**
 * Wire radio-style arrow keys, Home/End, skipping disabled buttons.
 * Works for every SegmentedControl radiogroup.
 */
export function handleSegmentedKeydown(
  event: KeyboardEvent,
  buttons: readonly HTMLButtonElement[],
  onSelect: (button: HTMLButtonElement) => void,
): void {
  const target = event.target as Element | null;
  const button = target?.closest<HTMLButtonElement>('button');
  if (!button) return;
  const enabled = buttons.filter((candidate) => !candidate.disabled);
  const current = enabled.indexOf(button);
  if (current < 0 || enabled.length === 0) return;

  let nextIndex: number | null = null;
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    nextIndex = (current + 1) % enabled.length;
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    nextIndex = (current - 1 + enabled.length) % enabled.length;
  } else if (event.key === 'Home') {
    nextIndex = 0;
  } else if (event.key === 'End') {
    nextIndex = enabled.length - 1;
  }
  if (nextIndex === null) return;

  event.preventDefault();
  const next = enabled[nextIndex]!;
  onSelect(next);
  next.focus();
}
