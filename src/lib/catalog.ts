export type TopicStatus = 'available' | 'coming-soon';
export type TopicDifficulty = 'introductory' | 'intermediate' | 'advanced';

export interface CatalogTopic {
  id: string;
  data: {
    title: string;
    category: string;
    tags: string[];
    summary: string;
    related: string[];
    status: TopicStatus;
    difficulty: TopicDifficulty;
    order: number;
    estimatedMinutes: number;
  };
}

export const STATUS_LABELS: Record<TopicStatus, string> = {
  available: 'Ready',
  'coming-soon': 'Coming Soon',
};

export const DIFFICULTY_LABELS: Record<TopicDifficulty, string> = {
  introductory: 'Introductory',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

/** Preferred display order. Unknown categories are appended alphabetically. */
export const FIELD_ORDER = [
  'Quantum Physics',
  'Relativity & Astrophysics',
  'Thermodynamics',
  'Electromagnetism',
  'Classical Mechanics',
] as const;

export interface TopicField<T extends CatalogTopic = CatalogTopic> {
  field: string;
  topics: T[];
}

export function groupTopicsByField<T extends CatalogTopic>(
  topics: readonly T[],
): TopicField<T>[] {
  const groups = new Map<string, T[]>();
  for (const topic of topics) {
    const list = groups.get(topic.data.category) ?? [];
    list.push(topic);
    groups.set(topic.data.category, list);
  }

  const orderedFields = [...groups.keys()].sort((a, b) => {
    const aIndex = (FIELD_ORDER as readonly string[]).indexOf(a);
    const bIndex = (FIELD_ORDER as readonly string[]).indexOf(b);
    if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex;
    if (aIndex !== -1) return -1;
    if (bIndex !== -1) return 1;
    return a.localeCompare(b);
  });

  return orderedFields.map((field) => ({
    field,
    topics: [...groups.get(field)!].sort(
      (a, b) =>
        a.data.order - b.data.order || a.data.title.localeCompare(b.data.title),
    ),
  }));
}

export function fieldAnchorId(field: string): string {
  return `field-${field
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`;
}

export interface FieldProgress {
  ready: number;
  total: number;
  percent: number;
}

export function fieldProgress(topics: readonly CatalogTopic[]): FieldProgress {
  const total = topics.length;
  const ready = topics.filter((topic) => topic.data.status === 'available').length;
  const percent = total === 0 ? 0 : Math.round((ready / total) * 100);
  return { ready, total, percent };
}

export function totalReady(topics: readonly CatalogTopic[]): number {
  return topics.filter((topic) => topic.data.status === 'available').length;
}
