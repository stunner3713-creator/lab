function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Returns a relative prefix from the current page URL back to the site root.
 * `/` -> `./`, `/physics/` -> `../`,
 * `/physics/quantum-mechanics/double-slit/` -> `../../../`.
 */
export function relativeBase(pathname: string): string {
  const clean = pathname.replace(/^\/+|\/+$/g, '');
  if (clean === '') return './';
  const depth = clean.split('/').filter(Boolean).length;
  return depth === 0 ? './' : '../'.repeat(depth);
}

export interface TopicRouteInfo {
  id: string;
  data: {
    field: string;
    category: string;
  };
}

/** Site-root-relative path for a topic: field/category/id. */
export function topicPath(topic: TopicRouteInfo): string {
  const field = slugify(topic.data.field);
  const category = slugify(topic.data.category);
  return `${field}/${category}/${topic.id}/`;
}

export function topicHref(base: string, topic: TopicRouteInfo): string {
  return `${base}${topicPath(topic)}`;
}
