import { describe, expect, it } from 'vitest';
import { relativeBase, topicHref } from './routes';

describe('relativeBase', () => {
  it('returns relative prefixes for root and nested pages', () => {
    expect(relativeBase('/')).toBe('./');
    expect(relativeBase('/sandbox')).toBe('../');
    expect(relativeBase('/sandbox/')).toBe('../');
    expect(relativeBase('/topics/double-slit/')).toBe('../../');
  });
});

describe('topicHref', () => {
  it('builds a relative topic URL', () => {
    expect(topicHref('../', 'double-slit')).toBe('../topics/double-slit/');
    expect(topicHref('../../', 'twin-paradox')).toBe('../../topics/twin-paradox/');
  });
});
