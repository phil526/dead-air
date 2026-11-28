// Screenshots of the intro screen at moments of the Host's 2D welcome clip.
// node scripts/intro.mjs <url> <outDir> [times, comma separated] [width] [height] [quality]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out, times = '0.3,1.2,2.4,3.8,4.6,5.6,6.4,7.4', w = '1280', h = '720', q = ''] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGE ' + e.message));
await page.goto(url + '?test');
await page.waitForFunction(() => window.__deadair, null, { timeout: 60000 });
if (q) await page.evaluate(q => window.__deadair.view.setQuality(q), q);
await page.waitForSelector('.hostfeed.live', { timeout: 120000 });
for (const t of times.split(',').map(Number)) {
  await page.evaluate(t => window.__deadair.ui.hostSeek(t), t);
  await page.waitForTimeout(250);
  await page.evaluate(t => window.__deadair.ui.hostSeek(t), t);      // slow frames: set the moment again just before the picture
  await page.waitForTimeout(120);
  const at = await page.evaluate(() => ({ t: window.__deadair.ui.hostTime, line: document.querySelector('.tagline').textContent, stats: window.__deadair.view.stats }));
  console.log(t, JSON.stringify(at));
  await page.screenshot({ path: `${out}/intro-${String(t).replace('.', '_')}.png` });
  await page.locator('.menuhost .screenbox').screenshot({ path: `${out}/feed-${String(t).replace('.', '_')}.png` });
}
console.log('errors:', errors.length ? errors.slice(0, 8) : 'none');
await browser.close();
