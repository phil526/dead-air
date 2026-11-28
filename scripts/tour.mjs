// Plays through the whole show with the bot, skipping ahead, and saves screenshots.
// node scripts/tour.mjs <url> <outDir> [players] [width] [height] [touch]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out, players = '1', w = '1280', h = '720', touch = ''] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: Number(w), height: Number(h) }, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
await page.goto(`${url}?test`);
await page.waitForFunction(() => window.__deadair);
await page.waitForTimeout(1500);
const G = fn => page.evaluate(fn);
const fast = secs => page.evaluate(s => window.__deadair.fast(s), secs);
const waitFor = async (fn, label) => { for (let i = 0; i < 300; i++) { if (await page.evaluate(fn)) return true; await page.waitForTimeout(200); } console.log('TIMEOUT waiting for', label); return false; };
const shot = async (name, wait = 700) => {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log(name, await G(() => { const d = window.__deadair, w = d.world; return `${d.state}/${w.phase} wave ${w.wave} enemies ${w.enemies.length} shots ${w.bullets.length} rating ${w.ratings.toFixed(0)} calls ${d.view.stats.calls} tris ${d.view.stats.triangles}`; }));
};
// run ahead until something is true (checked 10 times a game second)
const until = async (fn, max = 60) => { for (let t = 0; t < max; t += 0.1) { if (await page.evaluate(fn)) return true; await fast(0.1); } console.log('never happened:', String(fn)); return false; };

await shot('menu');
await G(() => { window.__deadair.setBot(true); });
await page.evaluate(n => window.__deadair.start(n), Number(players));
await page.waitForTimeout(1200);
await shot('round-intro');
for (let wave = 0; wave < 3; wave++) {
  await until(() => window.__deadair.world.phase === 'wave');
  await fast(wave === 0 ? 15 : wave === 1 ? 20 : 12);
  if (wave === 2) await until(() => window.__deadair.world.hazards.some(h => h.kind === 'flame' && h.state === 'on') , 20);
  await shot(`round${wave + 1}`);
  if (wave === 1) { await until(() => window.__deadair.world.hazards.some(h => h.kind === 'zap' && h.state === 'on'), 20); await shot('round2-zap'); }
  await G(() => { window.__deadair.setBot(false); window.__deadair.skip(); });
  await page.waitForTimeout(1500);
  if (wave === 0) await shot('break-card');
  await waitFor(() => window.__deadair.state === 'break', 'break');
  await page.waitForTimeout(2500);
  if (wave === 0) await shot('break');
  await G(() => { window.__deadair.setBot(true); });
  await waitFor(() => window.__deadair.state === 'playing', 'next round');
}
await shot('boss-alert', 300);
await until(() => window.__deadair.world.phase === 'boss' && window.__deadair.world.boss.state !== 'enter');
await until(() => window.__deadair.world.boss.state === 'fan' && window.__deadair.world.bullets.filter(b => b.kind === 'orb').length > 8, 20);
await shot('boss-stage1');
await G(() => { const b = window.__deadair.world.boss; b.hp = b.maxHp * 0.6; });
await until(() => window.__deadair.world.boss.state === 'beam', 40);
await shot('boss-rating-beam', 120);
await G(() => { const b = window.__deadair.world.boss; b.hp = b.maxHp * 0.3; });
await until(() => { const w = window.__deadair.world, b = w.boss; if (b) b.hp = Math.max(b.hp, b.maxHp * 0.2); for (const p of w.players) p.invuln = 5; return w.drops.length > 3; }, 60);
await shot('boss-studio-drop');
await G(() => window.__deadair.skip());
await waitFor(() => window.__deadair.state === 'results', 'results');
await shot('results-win');
// pause and game over
await G(() => { window.__deadair.setBot(false); window.__deadair.start(1); });
await page.waitForTimeout(800);
await page.keyboard.press('Escape');
await shot('pause');
await page.keyboard.press('Escape');
await G(() => { for (const p of window.__deadair.world.players) { p.lives = 1; p.invuln = 0; window.__deadair.world.hurtPlayer(p, 99, 0, 0); } });
await waitFor(() => window.__deadair.state === 'results', 'game over');
await shot('game-over');
console.log(errors.length ? 'ERRORS: ' + [...new Set(errors)].join(' | ') : 'no console errors');
await browser.close();
