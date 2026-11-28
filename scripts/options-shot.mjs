// Pictures of the OPTIONS screen at a few sizes. node scripts/options-shot.mjs <url> <dir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const [w, h, touch] of [[1280, 720, false], [1024, 768, true], [740, 360, true]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  const page = await ctx.newPage();
  await page.goto(`${url}?test`);
  await page.waitForFunction(() => window.__deadair, null, { timeout: 60000 });
  await page.evaluate(() => window.__deadair.ui.show('settings'));
  await page.waitForTimeout(900);
  const fit = await page.evaluate(() => { const items = [...document.querySelectorAll('.screen.on .item')]; const last = items[items.length - 1].getBoundingClientRect(); const first = items[0].getBoundingClientRect(); const sc = document.querySelector('.screen.on'); return { rows: items.map(i => i.textContent.trim().replace(/\s+/g, ' ')), top: Math.round(first.top), bottom: Math.round(last.bottom), height: innerHeight, scrolls: sc.scrollHeight > sc.clientHeight + 1 }; });
  console.log(`${w}x${h}:`, JSON.stringify(fit));
  await page.screenshot({ path: `${out}/options-${w}x${h}.png` });
  await ctx.close();
}
await browser.close();
