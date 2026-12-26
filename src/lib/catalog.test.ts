import { describe, expect, it } from 'vitest';
import {
  fieldMonogram,
  fieldSlug,
  fieldTagline,
  groupTopicsByHierarchy,
  type CatalogTopic,
  type TopicDifficulty,
  type TopicStatus,
} from './catalog';

function topic(
  id: string,
  field: string,
  category: string,
  order: number,
  title = id,
  difficulty: TopicDifficulty = 'introductory',
  status: TopicStatus = 'coming-soon',
): CatalogTopic {
  return {
    id,
    data: {
      title,
      field,
      category,
      tags: [],
      summary: `Summary for ${title}`,
      related: [],
      status,
      difficulty,
      order,
    },
  };
}

describe('groupTopicsByHierarchy', () => {
  it('groups topics into field, category, and topic tiers', () => {
    const hierarchy = groupTopicsByHierarchy([
      topic('double-slit', 'Physics', 'Quantum Mechanics', 1, 'Double-slit experiment'),
      topic('zeno', 'Physics', 'Quantum Mechanics', 2, 'Quantum Zeno effect'),
      topic('bell', 'Physics', 'Quantum Foundations', 1, "Bell's theorem"),
      topic('halting', 'Computer Science', 'Computability', 1, 'Halting problem'),
    ]);

    expect(hierarchy.map((field) => field.field)).toEqual([
      'Physics',
      'Computer Science',
    ]);
    expect(hierarchy[0]!.categories.map((category) => category.category)).toEqual([
      'Quantum Mechanics',
      'Quantum Foundations',
    ]);
    expect(hierarchy[0]!.categories[0]!.topics.map((item) => item.id)).toEqual([
      'double-slit',
      'zeno',
    ]);
    expect(hierarchy[0]!.topics.map((item) => item.id)).toEqual([
      'double-slit',
      'zeno',
      'bell',
    ]);
    expect(hierarchy[1]!.categories).toHaveLength(1);
  });

  it('orders fields and categories with metadata and appends unknowns alphabetically', () => {
    const hierarchy = groupTopicsByHierarchy([
      topic('optics', 'Optics', 'Lenses', 1),
      topic('bio', 'Biology', 'Ecology', 1),
      topic('chem', 'Chemistry', 'Acids', 1),
      topic('acoustics', 'Physics', 'Acoustics', 1),
      topic('quantum', 'Physics', 'Quantum Mechanics', 1),
      topic('math', 'Mathematics', 'Probability', 1),
      topic('unknown-category', 'Mathematics', 'Algebra', 1),
    ]);

    expect(hierarchy.map((field) => field.field)).toEqual([
      'Physics',
      'Mathematics',
      'Biology',
      'Chemistry',
      'Optics',
    ]);
    expect(hierarchy[0]!.categories.map((category) => category.category)).toEqual([
      'Quantum Mechanics',
      'Acoustics',
    ]);
    expect(hierarchy[1]!.categories.map((category) => category.category)).toEqual([
      'Probability',
      'Algebra',
    ]);
  });

  it('sorts topics by order then title inside a category', () => {
    const hierarchy = groupTopicsByHierarchy([
      topic('zeta', 'Mathematics', 'Probability', 1, 'Zeta'),
      topic('alpha', 'Mathematics', 'Probability', 1, 'Alpha'),
      topic('first', 'Mathematics', 'Probability', 0, 'Later alphabetically'),
    ]);

    expect(hierarchy[0]!.categories[0]!.topics.map((item) => item.id)).toEqual([
      'first',
      'alpha',
      'zeta',
    ]);
  });

  it('returns an empty list when there are no topics', () => {
    expect(groupTopicsByHierarchy([])).toEqual([]);
  });
});

describe('fieldSlug', () => {
  it('creates a stable lowercase identifier', () => {
    expect(fieldSlug('Computer Science')).toBe('computer-science');
    expect(fieldSlug('Physics & Astronomy')).toBe('physics-astronomy');
  });
});

describe('fieldMonogram', () => {
  it('uses initials for multi-word fields and two letters for single words', () => {
    expect(fieldMonogram('Computer Science')).toBe('CS');
    expect(fieldMonogram('Physics')).toBe('PH');
    expect(fieldMonogram('Philosophy')).toBe('PI');
    expect(fieldMonogram('Mathematics')).toBe('MA');
    expect(new Set(['Physics', 'Mathematics', 'Computer Science', 'Biology', 'Philosophy'].map(fieldMonogram)).size).toBe(5);
    expect(fieldMonogram('  ')).toBe('?');
  });
});

describe('fieldTagline', () => {
  it('returns curated copy and falls back for unknown fields', () => {
    expect(fieldTagline('Physics')).toMatch(/Matter/);
    expect(fieldTagline('Chemistry')).toBe('Open questions and models in Chemistry.');
  });
});
