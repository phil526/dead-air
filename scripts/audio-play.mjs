// Lets the scripted contestant play in real time with the sound on, and reports which recordings
// were heard, how loud the output got, and any errors.
// node scripts/audio-play.mjs <url> [seconds]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, secs = '45'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errors = [];
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
await page.goto(`${url}?test`);
await page.waitForFunction(() => window.__deadair, null, { timeout: 60000 });
await page.evaluate(() => { try { window.__deadair.view.setQuality('low'); } catch { /* not there */ } });
await page.mouse.click(5, 5);
await page.waitForFunction(() => { const a = window.__deadair.audio; return a.ctx?.state === 'running' && Object.keys(a.report().decoded).length >= a.sampleNames().length - 3; }, null, { timeout: 30000 });
await page.evaluate(() => {
  const d = window.__deadair; d.setBot(true); d.start(1);
  window.__loud = { peak: 0, sum: 0, n: 0, over: 0 };
  setInterval(() => { const m = d.audio.meter(), L = window.__loud; L.sum += m.rms * m.rms; L.n++; if (m.peak > L.peak) L.peak = m.peak; if (m.peak > 0.98) L.over++; }, 25);
});
const db = v => (v > 0 ? Math.round(200 * Math.log10(v)) / 10 : -99);
for (let t = 0; t < Number(secs); t += 15) {
  await page.waitForTimeout(15000);
  const r = await page.evaluate(() => { const d = window.__deadair, L = window.__loud; return { phase: d.world.phase, wave: d.world.wave, time: Math.round(d.world.time || 0), report: d.audio.report(), rms: Math.sqrt(L.sum / Math.max(1, L.n)), peak: L.peak, over: L.over, n: L.n }; });
  console.log(`after ${t + 15} s: ${r.phase} wave ${r.wave}, music ${r.report.music}, output ${db(r.rms)} dB average, peak ${db(r.peak)} dB, samples at full scale ${r.over} of ${r.n}`);
  console.log('  heard:', Object.entries(r.report.played).map(([k, v]) => `${k} ${v}`).join(', '));
}
console.log('errors:', errors.length ? errors.slice(0, 8) : 'none');
await browser.close();
process.exit(errors.length ? 1 : 0);
