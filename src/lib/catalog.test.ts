import { describe, expect, it } from 'vitest';
import {
  fieldAnchorId,
  fieldProgress,
  groupTopicsByField,
  totalReady,
  type CatalogTopic,
  type TopicDifficulty,
  type TopicStatus,
} from './catalog';

function topic(
  id: string,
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
      category,
      tags: [],
      summary: `Summary for ${title}`,
      related: [],
      status,
      difficulty,
      order,
      estimatedMinutes: 5,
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

describe('fieldProgress', () => {
  it('counts ready topics and rounds the percentage', () => {
    expect(
      fieldProgress([
        topic('a', 'Quantum Physics', 1, 'A', 'introductory', 'available'),
        topic('b', 'Quantum Physics', 2, 'B'),
        topic('c', 'Quantum Physics', 3, 'C'),
      ]),
    ).toEqual({ ready: 1, total: 3, percent: 33 });
  });

  it('handles empty fields and counts total ready topics', () => {
    expect(fieldProgress([])).toEqual({ ready: 0, total: 0, percent: 0 });
    expect(
      totalReady([
        topic('a', 'Quantum Physics', 1, 'A', 'introductory', 'available'),
        topic('b', 'Thermodynamics', 1, 'B'),
      ]),
    ).toBe(1);
  });
});
