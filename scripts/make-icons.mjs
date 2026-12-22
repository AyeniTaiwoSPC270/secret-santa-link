// Renders public/ icons and the link-preview image from the one mark definition.
// Usage: npm run icons   (Node 22.18+, which reads the .ts file directly)
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { MARK, MARK_COLORS, MARK_STROKE } from '../src/lib/mark.ts';

const out = (f) => new URL(`../public/${f}`, import.meta.url);
const paths = (part) => MARK[part].map((s) =>
  `<path d="${s.d}" fill="${MARK_COLORS[s.fill]}"${s.outline ? ` stroke="${MARK_COLORS.ink}" stroke-width="${MARK_STROKE}" stroke-linejoin="round"` : ''}/>`).join('');
const svg = (inner, attrs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" ${attrs}>${inner}</svg>`;
const gift = paths('body') + paths('lid');
writeFileSync(out('favicon.svg'), svg(paths('tile') + gift).replace(' >', '>') + '\n');

const font = readFileSync(new URL('../src/assets/fonts/anybody.woff2', import.meta.url)).toString('base64');
const ui = readFileSync(new URL('../src/assets/fonts/figtree.woff2', import.meta.url)).toString('base64');
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
const page = await browser.newPage();
async function shot(html, w, h, file) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>
    @font-face{font-family:Anybody;font-weight:100 900;font-stretch:50% 150%;src:url(data:font/woff2;base64,${font})}
    @font-face{font-family:Figtree;font-weight:300 900;src:url(data:font/woff2;base64,${ui})}
    *{margin:0;box-sizing:border-box}body{width:${w}px;height:${h}px;overflow:hidden}</style>${html}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out(file).pathname, type: 'png' });
}
// Full bleed, so the system can round the corners. The gift stays inside the maskable safe zone.
const icon = (s) => `<div style="width:${s}px;height:${s}px;background:${MARK_COLORS.pine};display:grid;place-items:center">${svg(gift, `width="${s * 0.86}" height="${s * 0.86}"`)}</div>`;
await shot(icon(180), 180, 180, 'apple-touch-icon.png');
await shot(icon(192), 192, 192, 'icon-192.png');
await shot(icon(512), 512, 512, 'icon-512.png');

await shot(`
<div style="width:1200px;height:630px;background:${MARK_COLORS.pine};position:relative;color:${MARK_COLORS.ink};font-family:Figtree">
  <div style="position:absolute;inset:56px;background:#f7f2e8;border:6px solid ${MARK_COLORS.ink};border-radius:32px;box-shadow:12px 12px 0 ${MARK_COLORS.ink}"></div>
  <div style="position:absolute;left:104px;top:128px">${svg(gift, 'width="370" height="370"')}</div>
  <div style="position:absolute;left:510px;top:138px;right:100px">
    <div style="font:610 124px/.98 Anybody;font-stretch:78%">Secret Santa <span style="background:linear-gradient(transparent 58%,${MARK_COLORS.sun} 58% 92%,transparent 92%);padding:0 10px;margin:0 -10px">Link</span></div>
    <div style="font:500 38px/1.3 Figtree;margin-top:30px;color:#4a4238">Open the link, add your name, see who you're buying for.</div>
  </div>
</div>`, 1200, 630, 'og-image.png');
await browser.close();
console.log('icons written');
