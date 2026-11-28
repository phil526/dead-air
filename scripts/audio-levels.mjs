// Measures, in the built game, how loud every sound and every piece of music comes out: once as the
// recording and once as the old synthesised version. tools/audio/process.py takes its targets from this.
// node scripts/audio-levels.mjs <url> [out.json] [music|effects]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out, only] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
const errors = [];
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
await page.goto(`${url}?test`);
await page.waitForFunction(() => window.__deadair, null, { timeout: 60000 });
await page.mouse.click(5, 5);
await page.waitForFunction(() => { const a = window.__deadair.audio; return a.ctx?.state === 'running' && Object.keys(a.report().decoded).length >= a.sampleNames().filter(n => !n.startsWith('music_')).length; }, null, { timeout: 30000 });
// stop the game drawing: in a software-rendered browser a frame takes so long that the meter would miss short sounds
await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
await page.waitForTimeout(600);
const db = v => (v > 0 ? Math.round(200 * Math.log10(v)) / 10 : -99);
const result = { effects: {}, music: {} };

if (only !== 'music') {
  await page.evaluate(() => { const a = window.__deadair.audio; a.setMusic('none'); a.sfxVol = 1; a.applyVolumes(); });
  await page.waitForTimeout(900);
  const names = await page.evaluate(() => window.__deadair.audio.sampleNames().filter(n => !n.startsWith('music_')));
  for (const name of [...names, 'select', 'back']) {
    const row = {};
    for (const recorded of [true, false]) {
      // the loudest 46 ms of three plays, taking the middle one (some sounds vary from play to play)
      const got = await page.evaluate(async ({ name, recorded }) => {
        const a = window.__deadair.audio; a.useRecorded = recorded;
        const once = () => new Promise(done => {
          let top = 0, quiet = 0; const t0 = performance.now();
          if (name.startsWith('crowd_')) { a.last = {}; a.crowd(name.slice(6)); } else { a.last = {}; a.play(name); }
          const tick = setInterval(() => {
            const m = a.meter().rms; if (m > top) top = m;
            quiet = m < 0.0015 ? quiet + 1 : 0;
            if ((quiet > 25 && performance.now() - t0 > 250) || performance.now() - t0 > 5000) { clearInterval(tick); done(top); }
          }, 8);
        });
        const v = []; for (let i = 0; i < 3; i++) v.push(await once());
        return v.sort((x, y) => x - y)[1];
      }, { name, recorded });
      row[recorded ? 'recorded' : 'synth'] = Math.round(got * 10000) / 10000;
    }
    result.effects[name] = row;
    console.log(name.padEnd(16), 'recorded', String(db(row.recorded)).padStart(6), 'dB   synth', String(db(row.synth)).padStart(6), 'dB   difference', (db(row.recorded) - db(row.synth)).toFixed(1));
  }
}

if (only !== 'effects') {
  await page.evaluate(() => { const a = window.__deadair.audio; a.sfxVol = 0; a.musicVol = 0.5; a.applyVolumes(); });
  for (const mode of ['menu', 'show', 'boss', 'break']) {
    const row = {};
    for (const recorded of [true, false]) {
      await page.evaluate(({ mode, recorded }) => { const a = window.__deadair.audio; a.setMusic('none'); a.useRecorded = recorded; a.ratings = 100; setTimeout(() => a.setMusic(mode), 700); }, { mode, recorded });
      await page.waitForFunction(({ mode, recorded }) => { const r = window.__deadair.audio.report(); return recorded ? r.music === 'music_' + mode && r.copies > 0 : r.music === 'synthesised ' + mode; }, { mode, recorded }, { timeout: 30000 });
      await page.waitForTimeout(1500);
      row[recorded ? 'recorded' : 'synth'] = await page.evaluate(() => new Promise(done => {
        const a = window.__deadair.audio; let sum = 0, n = 0, peak = 0; const t0 = performance.now();
        const tick = setInterval(() => { const m = a.meter(); sum += m.rms * m.rms; n++; if (m.peak > peak) peak = m.peak; if (performance.now() - t0 > 8000) { clearInterval(tick); done({ rms: Math.sqrt(sum / n), peak }); } }, 20);
      }));
    }
    result.music[mode] = row;
    console.log(('music ' + mode).padEnd(16), 'recorded', db(row.recorded.rms), 'dB (peak', db(row.recorded.peak) + ')   synth', db(row.synth.rms), 'dB (peak', db(row.synth.peak) + ')');
  }
}
if (out) writeFileSync(out, JSON.stringify(result, null, 1));
console.log('errors:', errors.length ? errors.slice(0, 6) : 'none');
await browser.close();
