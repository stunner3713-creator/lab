export type TopicStatus = 'available' | 'coming-soon';
export type TopicDifficulty = 'introductory' | 'intermediate' | 'advanced';

export interface CatalogTopic {
  id: string;
  data: {
    title: string;
    field: string;
    category: string;
    tags: string[];
    summary: string;
    related: string[];
    status: TopicStatus;
    difficulty: TopicDifficulty;
    order: number;
  };
}

export const STATUS_LABELS: Record<TopicStatus, string> = {
  available: 'Available',
  'coming-soon': 'Coming Soon',
};

export const DIFFICULTY_LABELS: Record<TopicDifficulty, string> = {
  introductory: 'Introductory',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

export interface FieldMeta {
  /** Display order of the field. Unlisted fields follow alphabetically. */
  order: number;
  tagline: string;
}

/** Optional presentation metadata. New fields still work without an entry. */
export const FIELD_META: Record<string, FieldMeta> = {
  Physics: {
    order: 1,
    tagline: 'Matter, energy, space, and time, tested against models you can change.',
  },
  Mathematics: {
    order: 2,
    tagline: 'Exact structures where careful definitions overturn everyday intuition.',
  },
  'Computer Science': {
    order: 3,
    tagline: 'Algorithms, machines, and the limits of what computation can decide.',
  },
  Biology: {
    order: 4,
    tagline: 'Living systems shaped by evolution, scale, and chance.',
  },
};

/** Preferred category order inside each field. Unknown categories follow alphabetically. */
export const CATEGORY_ORDER: Record<string, readonly string[]> = {
  Physics: [
    'Quantum Mechanics',
    'Quantum Foundations',
    'Relativity',
    'Astrophysics',
    'Astrobiology',
    'Thermodynamics',
  ],
  Mathematics: ['Infinity', 'Geometry', 'Probability'],
  'Computer Science': ['Computability', 'Complexity', 'Networks'],
  Biology: ['Molecular Biology', 'Cancer Biology'],
};

export interface TopicCategory<T extends CatalogTopic = CatalogTopic> {
  category: string;
  topics: T[];
}

export interface TopicField<T extends CatalogTopic = CatalogTopic> {
  field: string;
  categories: TopicCategory<T>[];
  /** Every topic in the field, ordered by category order, then topic order. */
  topics: T[];
}

function compareNames(a: string, b: string): number {
  return a.localeCompare(b);
}

function compareRanked(a: string, b: string, rank: (name: string) => number): number {
  const rankA = rank(a);
  const rankB = rank(b);
  const finiteA = Number.isFinite(rankA);
  const finiteB = Number.isFinite(rankB);
  if (finiteA && finiteB && rankA !== rankB) return rankA - rankB;
  if (finiteA !== finiteB) return finiteA ? -1 : 1;
  return compareNames(a, b);
}

function fieldRank(field: string): number {
  return FIELD_META[field]?.order ?? Number.POSITIVE_INFINITY;
}

function categoryRank(field: string, category: string): number {
  const order = CATEGORY_ORDER[field];
  if (!order) return Number.POSITIVE_INFINITY;
  const index = order.indexOf(category);
  return index === -1 ? Number.POSITIVE_INFINITY : index;
}

function sortTopics<T extends CatalogTopic>(topics: readonly T[]): T[] {
  return [...topics].sort(
    (a, b) =>
      a.data.order - b.data.order || compareNames(a.data.title, b.data.title),
  );
}

/**
 * Group topics into the universal three-tier hierarchy:
 * Field -> Category -> Paradox/Phenomenon.
 */
export function groupTopicsByHierarchy<T extends CatalogTopic>(
  topics: readonly T[],
): TopicField<T>[] {
  const byField = new Map<string, Map<string, T[]>>();

  for (const topic of topics) {
    const { field, category } = topic.data;
    let categories = byField.get(field);
    if (!categories) {
      categories = new Map<string, T[]>();
      byField.set(field, categories);
    }
    const list = categories.get(category) ?? [];
    list.push(topic);
    categories.set(category, list);
  }

  const fieldNames = [...byField.keys()].sort((a, b) =>
    compareRanked(a, b, fieldRank),
  );

  return fieldNames.map((field) => {
    const categoryMap = byField.get(field)!;
    const categoryNames = [...categoryMap.keys()].sort((a, b) =>
      compareRanked(a, b, (name) => categoryRank(field, name)),
    );
    const categories = categoryNames.map((category) => ({
      category,
      topics: sortTopics(categoryMap.get(category)!),
    }));
    return {
      field,
      categories,
      topics: categories.flatMap((category) => category.topics),
    };
  });
}

export function fieldSlug(field: string): string {
  return field
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Short uppercase monogram used by the collapsed sidebar rail. */
export function fieldMonogram(field: string): string {
  if (field.trim().toLowerCase() === 'philosophy') return 'PI';
  const words = field.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length >= 2) {
    return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase();
  }
  return words[0]!.slice(0, 2).toUpperCase();
}

export function fieldTagline(field: string): string {
  return (
    FIELD_META[field]?.tagline ?? `Open questions and models in ${field}.`
  );
}
