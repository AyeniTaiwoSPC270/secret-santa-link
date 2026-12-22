import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';

const pub = (f: string) => resolve(process.cwd(), 'public', f);
function pngSize(f: string) {
  const b = readFileSync(pub(f));
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

describe('icons and link preview', () => {
  it.each([
    ['apple-touch-icon.png', [180, 180]],
    ['icon-192.png', [192, 192]],
    ['icon-512.png', [512, 512]],
    ['og-image.png', [1200, 630]],
  ])('%s has the exact size', (f, size) => {
    expect(pngSize(f as string)).toEqual(size);
  });

  it('favicon.svg is an svg with the 64 box', () => {
    const s = readFileSync(pub('favicon.svg'), 'utf8');
    expect(s).toContain('<svg');
    expect(s).toContain('viewBox="0 0 64 64"');
  });

  it('manifest is valid and points to real icons', () => {
    const m = JSON.parse(readFileSync(pub('site.webmanifest'), 'utf8'));
    expect(m.name).toBe('Secret Santa Link');
    expect(m.theme_color).toBeTruthy();
    expect(m.icons.length).toBeGreaterThan(1);
    for (const i of m.icons) expect(existsSync(pub(i.src.replace(/^\.?\//, '')))).toBe(true);
  });

  it('index.html carries icon, manifest and absolute preview tags', () => {
    const h = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    expect(h).toMatch(/rel="icon"[^>]*type="image\/svg\+xml"/);
    expect(h).toContain('rel="apple-touch-icon"');
    expect(h).toContain('rel="manifest"');
    expect(h).toContain('property="og:title"');
    expect(h).toContain('property="og:description"');
    expect(h).toContain('property="og:image" content="https://secret-santa-link.vercel.app/og-image.png"');
    expect(h).toContain('name="twitter:card"');
  });
});

describe('security headers', () => {
  const headers = JSON.parse(readFileSync('vercel.json', 'utf8')).headers[0].headers as { key: string; value: string }[];
  const csp = headers.find((h) => h.key === 'Content-Security-Policy')!.value;
  it('the policy allows this app, its database and nothing else', () => {
    const url = readFileSync('.env.production', 'utf8').match(/^VITE_SUPABASE_URL=(\S+)$/m)![1];
    expect(csp).toContain(`connect-src ${url};`);
    expect(csp).toContain("default-src 'none'");
    expect(csp).not.toMatch(/unsafe|\*|http:/);
  });
  it('addresses never leave in a referrer', () => {
    expect(headers).toContainEqual({ key: 'Referrer-Policy', value: 'no-referrer' });
  });
});
