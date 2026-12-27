export const SITE_NAME = 'ParaDocs';
export const SITE_TAGLINE = 'Interactive Science Paradoxes';
export const SITE_TITLE = `${SITE_NAME} — ${SITE_TAGLINE}`;
export const SITE_DESCRIPTION =
  'Interactive science paradoxes explained through simulations you can play with.';
export const SITE_TITLE_TEMPLATE = `%s — ${SITE_NAME}`;

export function pageTitle(title: string): string {
  return SITE_TITLE_TEMPLATE.replace('%s', title);
}
