import { describe, expect, it } from 'vitest';
import { relativeBase, topicHref, topicPath } from './routes';

const doubleSlit = {
  id: 'double-slit',
  data: { field: 'Physics', category: 'Quantum Mechanics' },
};

describe('relativeBase', () => {
  it('returns relative prefixes for root and nested pages', () => {
    expect(relativeBase('/')).toBe('./');
    expect(relativeBase('/physics')).toBe('../');
    expect(relativeBase('/physics/')).toBe('../');
    expect(relativeBase('/physics/quantum-mechanics/double-slit/')).toBe(
      '../../../',
    );
  });
});

describe('topicPath', () => {
  it('builds a nested route from field, category, and topic id', () => {
    expect(topicPath(doubleSlit)).toBe(
      'physics/quantum-mechanics/double-slit/',
    );
  });
});

describe('topicHref', () => {
  it('builds a relative topic URL', () => {
    expect(topicHref('../', doubleSlit)).toBe(
      '../physics/quantum-mechanics/double-slit/',
    );
    expect(
      topicHref('../../../', {
        id: 'twin-paradox',
        data: { field: 'Physics', category: 'Relativity' },
      }),
    ).toBe('../../../physics/relativity/twin-paradox/');
  });
});
