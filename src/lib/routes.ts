/**
 * Returns a relative prefix from the current page URL back to the site root.
 * `/` -> `./`, `/sandbox/` -> `../`, `/topics/double-slit/` -> `../../`.
 */
export function relativeBase(pathname: string): string {
  const clean = pathname.replace(/^\/+|\/+$/g, '');
  if (clean === '') return './';
  const depth = clean.split('/').filter(Boolean).length;
  return depth === 0 ? './' : '../'.repeat(depth);
}

export function topicHref(base: string, id: string): string {
  return `${base}topics/${id}/`;
}
