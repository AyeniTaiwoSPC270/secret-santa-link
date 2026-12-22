import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';

const css = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8');
const hex = (name: string) => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`token --${name} missing`);
  return m[1];
};
function lum(h: string) {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(hex(a)), lum(hex(b))].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe('colour contrast', () => {
  it.each([
    ['ink', 'paper', 7],
    ['ink', 'surface', 7],
    ['ink', 'sun', 7],
    ['ink', 'sun-press', 7],
    ['ink-2', 'paper', 4.5],
    ['surface', 'action', 4.5],
    ['action', 'paper', 4.5],
  ])('%s on %s is at least %d:1', (fg, bg, min) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(min);
  });

  it('defines the sticker tokens', () => {
    expect(css).toMatch(/--shadow-hard:\s*4px 4px 0 var\(--ink\)/);
    expect(css).toMatch(/--border-chunk:\s*2\.5px solid var\(--ink\)/);
  });

  it('zeroes motion durations under reduced motion', () => {
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce\)\s*\{[^}]*--t-fast:\s*0ms[^}]*--t-base:\s*0ms/);
  });
});
