export const SITE_NAME = 'ParaDocs';
export const SITE_TAGLINE = 'Interactive Science Paradoxes';
export const SITE_TITLE = `${SITE_NAME} — ${SITE_TAGLINE}`;
export const SITE_DESCRIPTION =
  'Interactive science paradoxes explained through simulations you can play with.';

export function pageTitle(title: string): string {
  return `${title} — ${SITE_NAME}`;
}
