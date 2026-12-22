import { test, expect } from 'vitest';
import { whatsappUrl, xUrl, telegramUrl, JOIN_TEXT, DRAWN_TEXT } from './share';

test('share links carry the text and the link, encoded', () => {
  const u = 'https://x.test/#/g/abc';
  expect(whatsappUrl('Join us', u)).toBe('https://wa.me/?text=Join%20us%20https%3A%2F%2Fx.test%2F%23%2Fg%2Fabc');
  expect(telegramUrl('Join us', u)).toBe('https://t.me/share/url?url=https%3A%2F%2Fx.test%2F%23%2Fg%2Fabc&text=Join%20us');
  expect(xUrl('Join us', u)).toBe('https://twitter.com/intent/tweet?text=Join%20us&url=https%3A%2F%2Fx.test%2F%23%2Fg%2Fabc');
});
test('the ready-made texts are fixed, so no name ends up in an address', () => {
  expect(typeof JOIN_TEXT).toBe('string'); expect(typeof DRAWN_TEXT).toBe('string');
});
