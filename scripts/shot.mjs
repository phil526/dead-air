// Screenshot helper: node scripts/shot.mjs <url> <out.png> [waitMs] [width] [height]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out, wait = '3000', w = '1280', h = '720'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
await page.goto(url);
await page.waitForTimeout(Number(wait));
await page.screenshot({ path: out });
const info = await page.evaluate(() => {
  const d = window.__deadair; if (!d) return null;
  const w = d.world;
  return { state: d.state, phase: w.phase, wave: w.wave, enemies: w.enemies.length, time: w.time.toFixed(1), ratings: w.ratings.toFixed(0), draw: d.view.renderer.info.render.calls, tris: d.view.renderer.info.render.triangles };
});
console.log(JSON.stringify(info), errors.length ? 'ERRORS: ' + errors.join(' | ') : 'no errors');
await browser.close();
