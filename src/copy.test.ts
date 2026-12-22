import { test, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const REGIONAL = /suya|owambe|lagos|naira|naija|jollof|quid|bucks|dirty santa|yankee swap|kris kringle/i;
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
const src = files('src').filter((f) => /\.(svelte|ts|css)$/.test(f) && !/\.test\.ts$/.test(f));

test('shipped source and docs use no region-specific words', () => {
  const docs = ['README.md', 'DESIGN.md', 'index.html', 'public/site.webmanifest', 'supabase/README.md'];
  for (const d of docs) expect([d, existsSync(d)]).toEqual([d, true]);
  expect([...src, ...docs].filter((f) => REGIONAL.test(readFileSync(f, 'utf8')))).toEqual([]);
});
test('nothing logs, tracks or loads from another site', () => {
  const bad = src.filter((f) => /console\.|sendBeacon|gtag|analytics|@import|<script[^>]+src=|\{@html/i.test(readFileSync(f, 'utf8')));
  expect(bad).toEqual([]);
  expect(readFileSync('index.html', 'utf8').replace(/<link rel="canonical"[^>]*>/, '')).not.toMatch(/<(script|link)[^>]+(src|href)="(https?:)?\/\//);
});
