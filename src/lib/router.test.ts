import { test, expect } from 'vitest';
import { parseRoute, joinUrl, organizerUrl } from './router';

const T = 'a'.repeat(64);
test('parses the three pages', () => {
  expect(parseRoute('')).toEqual({ page: 'home' });
  expect(parseRoute('#/')).toEqual({ page: 'home' });
  expect(parseRoute('#/g/abc234')).toEqual({ page: 'group', slug: 'abc234' });
  expect(parseRoute(`#/o/abc234/${T}`)).toEqual({ page: 'organizer', slug: 'abc234', token: T });
});
test.each(['#/g/', '#/g/a/b', '#/o/abc', '#/o/a/b/c', '#/x/abc', '#/g/<script>', '#/g/a%20b'])('%s is not found', (h) => {
  expect(parseRoute(h)).toEqual({ page: 'notfound' });
});
test('chat apps sometimes glue punctuation or tracking to a link', () => {
  expect(parseRoute('#/g/abc234?fbclid=1')).toEqual({ page: 'group', slug: 'abc234' });
  expect(parseRoute('#/g/abc234/')).toEqual({ page: 'group', slug: 'abc234' });
  expect(parseRoute('#/g/abc234.')).toEqual({ page: 'group', slug: 'abc234' });
});
test('links round-trip, and the join link never carries the token', () => {
  expect(parseRoute(new URL(joinUrl('abc234')).hash)).toEqual({ page: 'group', slug: 'abc234' });
  expect(parseRoute(new URL(organizerUrl('abc234', T)).hash)).toEqual({ page: 'organizer', slug: 'abc234', token: T });
  expect(joinUrl('abc234')).not.toContain(T);
});
