// Génère les icônes PNG de la PWA à partir de apps/web/public/icons/icon.svg.
// Usage : node scripts/icons.mjs (nécessite Playwright + Chromium).
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const dir = new URL('../apps/web/public/icons/', import.meta.url);
const svg = readFileSync(new URL('icon.svg', dir), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
const targets = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['apple-touch-icon.png', 180, true],
  ['icon-maskable-512.png', 512, true],
];
for (const [name, size, fullBleed] of targets) {
  await page.setViewportSize({ width: size, height: size });
  const inner = fullBleed ? svg.replace('rx="112"', 'rx="0"') : svg;
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${inner.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`,
  );
  await page.screenshot({ path: new URL(name, dir).pathname, omitBackground: !fullBleed, clip: { x: 0, y: 0, width: size, height: size } });
}
await browser.close();
console.log('Icônes générées');
