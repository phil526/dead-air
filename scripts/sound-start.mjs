// Checks how the sound starts, with the browser's normal rule that sound needs a tap, click or key first:
// the notice while it is held back, the wake-up, and the two ways an iPad is asked to ignore its silent switch.
// (No iPad here: Chromium stands in, with the iPad's audio session faked.)
// node scripts/sound-start.mjs <url> [screenshot.png]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, shot] = process.argv.slice(2);
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let bad = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; };
const errors = [];
const open = async (browser, opts = {}, init) => {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, ...opts });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  if (init) await page.addInitScript(init);
  await page.goto(`${url}?test`);
  await page.waitForFunction(() => window.__deadair, null, { timeout: 60000 });
  return page;
};
const note = page => page.evaluate(() => { const n = document.querySelector('.soundnote'); return { on: n.classList.contains('on'), text: n.textContent }; });
const browser = await chromium.launch({ args });

// 1. a desktop: held back until a click, then running
let page = await open(browser);
await page.waitForTimeout(2500);
let n = await note(page);
check(await page.evaluate(() => window.__deadair.audio.blocked) && n.on, 'before any click the sound is held back and the notice shows: "' + n.text + '"');
if (shot) await page.screenshot({ path: shot });
await page.mouse.click(5, 5);
await page.waitForFunction(() => window.__deadair.audio.state === 'running', null, { timeout: 10000 }).catch(() => {});
await page.waitForTimeout(600);
n = await note(page);
check(await page.evaluate(() => window.__deadair.audio.state) === 'running' && !n.on, 'one click starts the sound and the notice goes');
// 2. the sound put to sleep (as an iPad does after a call or a lock): the notice returns, a key wakes it
await page.evaluate(() => window.__deadair.audio.ctx.suspend());
await page.waitForTimeout(2000);
n = await note(page);
check(n.on, 'sound put to sleep: the notice comes back');
await page.keyboard.press('ArrowDown');
await page.waitForFunction(() => window.__deadair.audio.state === 'running', null, { timeout: 10000 }).catch(() => {});
check(await page.evaluate(() => window.__deadair.audio.state) === 'running', 'a key press wakes it');
await page.context().close();

// 3. an iPad with the audio session setting (iOS 16.4 and later): asked for "playback", which ignores the silent switch
page = await open(browser, { hasTouch: true, userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' },
  () => { Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' }, configurable: true }); });
check(await page.evaluate(() => navigator.audioSession.type) === 'auto', 'iPad, new: the session starts as "auto"');
await page.touchscreen.tap(20, 20);
await page.waitForFunction(() => window.__deadair.audio.state === 'running', null, { timeout: 10000 }).catch(() => {});
check(await page.evaluate(() => navigator.audioSession.type) === 'playback' && await page.evaluate(() => !document.querySelector('audio') && !window.__deadair.audio.keepAwake), 'iPad, new: one tap asks for "playback" (and no silent clip is needed)');
check(await page.evaluate(() => window.__deadair.audio.state) === 'running', 'iPad, new: the tap starts the sound');
await page.context().close();

// 4. an older iPad without that setting: a silent looping clip does the same job
page = await open(browser, { hasTouch: true, userAgent: 'Mozilla/5.0 (iPad; CPU OS 15_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1' });
await page.touchscreen.tap(20, 20);
await page.waitForTimeout(800);
const keep = await page.evaluate(() => { const a = window.__deadair.audio.keepAwake; return a ? { loop: a.loop, paused: a.paused, wav: a.src.startsWith('data:audio/wav'), err: a.error ? a.error.code : 0, dur: a.duration } : null; });
check(!!keep && keep.loop && !keep.paused && keep.wav && !keep.err, 'iPad, old: a silent looping clip is playing (' + JSON.stringify(keep) + ')');
await page.context().close();

// 5. a desktop gets neither
page = await open(browser);
await page.mouse.click(5, 5);
await page.waitForTimeout(400);
check(await page.evaluate(() => !window.__deadair.audio.keepAwake && !window.__deadair.audio.sessionSet), 'a desktop is left alone: no session change, no silent clip');
console.log('errors:', errors.length ? errors.slice(0, 8) : 'none');
await browser.close();
process.exit(bad || errors.length ? 1 : 0);
