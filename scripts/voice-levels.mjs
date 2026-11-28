// Measures, in the built game, how loud the Host's voice comes out through his microphone chain
// (echo and reverb), against the show music and a few effects. node scripts/voice-levels.mjs <url>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
await page.goto(`${url}?test`);
await page.waitForFunction(() => window.__deadair, null, { timeout: 60000 });
await page.mouse.click(5, 5);
await page.waitForFunction(() => { const a = window.__deadair.audio; return a.ctx?.state === 'running' && Object.keys(a.report().decoded).filter(n => n.startsWith('vo_')).length >= 19; }, null, { timeout: 40000 });
await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
await page.waitForTimeout(600);
const db = v => (v > 0 ? (20 * Math.log10(v)).toFixed(1) : '-99');
// listen for `ms`, return the loudest and the average 46 ms, and how long the sound rang on after `tail` ms
const listen = (start, ms) => page.evaluate(async ({ start, ms }) => {
  const a = window.__deadair.audio;
  const t0 = performance.now(); let top = 0, sum = 0, n = 0, last = 0;
  const dur = new Function('a', start)(a) || 0;
  await new Promise(done => { const tick = setInterval(() => {
    const m = a.meter().rms, t = performance.now() - t0;
    if (m > top) top = m; if (m > 0.004) { sum += m; n++; last = t; }
    if (t > ms) { clearInterval(tick); done(); }
  }, 8); });
  return { top, mean: n ? sum / n : 0, rang: last / 1000, dur };
}, { start, ms });
await page.evaluate(() => { const a = window.__deadair.audio; a.setMusic('none'); a.sfxVol = 0.8; a.musicVol = 0.5; a.applyVolumes(); });
await page.waitForTimeout(1200);
for (const line of ['intro', 'win', 'combo', 'die', 'boss', 'over']) {
  const r = await listen(`a.hush(); a.voiceRest = 0; a.say('${line}', 2); return a.voice ? a.voice.end - a.ctx.currentTime : 0;`, 6500);
  console.log(`voice ${line.padEnd(8)} loudest ${db(r.top)} dB  average ${db(r.mean)} dB  line ${r.dur.toFixed(2)} s, heard for ${r.rang.toFixed(2)} s (echo and reverb tail ${(r.rang - r.dur).toFixed(2)} s)`);
}
for (const name of ['rifle', 'energy', 'showgun', 'explosion', 'fanfare']) {
  const r = await listen(`a.last = {}; a.play('${name}');`, 1800);
  console.log(`effect ${name.padEnd(10)} loudest ${db(r.top)} dB`);
}
for (const kind of ['win', 'applause', 'roar', 'cheer']) {
  const r = await listen(`a.last = {}; a.crowd('${kind}');`, 4500);
  console.log(`crowd ${kind.padEnd(10)} loudest ${db(r.top)} dB  average ${db(r.mean)} dB  heard for ${r.rang.toFixed(2)} s`);
}
await page.evaluate(() => { const a = window.__deadair.audio; a.sfxVol = 0; a.applyVolumes(); a.setMusic('show'); });
await page.waitForFunction(() => window.__deadair.audio.report().copies > 0, null, { timeout: 30000 });
await page.waitForTimeout(2500);
const m = await listen('', 5000);
console.log(`music show: loudest ${db(m.top)} dB  average ${db(m.mean)} dB (at the default music volume; it drops by 6 dB while he talks)`);
await browser.close();
