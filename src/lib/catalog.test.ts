import { describe, expect, it } from 'vitest';
import {
  fieldAnchorId,
  groupTopicsByField,
  type CatalogTopic,
  type TopicDifficulty,
} from './catalog';

function topic(
  id: string,
  category: string,
  order: number,
  title = id,
  difficulty: TopicDifficulty = 'introductory',
): CatalogTopic {
  return {
    id,
    data: {
      title,
      category,
      tags: [],
      summary: `Summary for ${title}`,
      related: [],
      status: 'coming-soon',
      difficulty,
      order,
    },
  };
}

describe('groupTopicsByField', () => {
  it('groups by category in the preferred field order', () => {
    const groups = groupTopicsByField([
      topic('entropy', 'Thermodynamics', 1),
      topic('double-slit', 'Quantum Physics', 2),
      topic('twin', 'Relativity & Astrophysics', 1),
      topic('bells', 'Quantum Physics', 1),
    ]);

    expect(groups.map((group) => group.field)).toEqual([
      'Quantum Physics',
      'Relativity & Astrophysics',
      'Thermodynamics',
    ]);
    expect(groups[0]!.topics.map((item) => item.id)).toEqual(['bells', 'double-slit']);
  });

  it('appends unknown categories alphabetically and sorts by order then title', () => {
    const groups = groupTopicsByField([
      topic('optics', 'Optics', 1),
      topic('zeta', 'Acoustics', 1, 'Zeta'),
      topic('alpha', 'Acoustics', 1, 'Alpha'),
      topic('first', 'Acoustics', 0, 'Later alphabetically'),
    ]);

    expect(groups.map((group) => group.field)).toEqual(['Acoustics', 'Optics']);
    expect(groups[0]!.topics.map((item) => item.id)).toEqual(['first', 'alpha', 'zeta']);
  });
});

describe('fieldAnchorId', () => {
  it('creates a stable lowercase anchor', () => {
    expect(fieldAnchorId('Relativity & Astrophysics')).toBe(
      'field-relativity-astrophysics',
    );
  });
});
