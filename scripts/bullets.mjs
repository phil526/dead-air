// Pictures of the contestant's shots: bullets from the Rating Rifle and the Showgun, then the same
// guns with ENERGY ROUNDS. node scripts/bullets.mjs <url> <outDir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGE ' + e.message));
await page.goto(url + '?test');
await page.waitForFunction(() => window.__deadair, null, { timeout: 60000 });
await page.evaluate(() => { window.__deadair.start(1); window.__deadair.setBot(true); });
await page.waitForFunction(() => window.__deadair.world.phase === 'wave' && window.__deadair.world.bullets.some(b => b.owner >= 0), null, { timeout: 60000 });
const shot = async name => {
  await page.waitForFunction(() => window.__deadair.world.bullets.filter(b => b.owner >= 0).length >= 3, null, { timeout: 30000 }).catch(() => {});
  const info = await page.evaluate(() => { const w = window.__deadair.world, p = w.players[0]; return { weapon: p.weapon, energy: w.bullets.filter(b => b.energy).length, mine: w.bullets.filter(b => b.owner >= 0).length, damageT: p.damageT }; });
  console.log(name, JSON.stringify(info));
  await page.screenshot({ path: `${out}/${name}.png` });
};
await shot('rifle-bullets');
await page.evaluate(() => { window.__deadair.world.players[0].damageT = 30; });
await page.waitForTimeout(600);
await shot('rifle-energy');
await page.evaluate(() => { const w = window.__deadair.world, p = w.players[0]; p.damageT = 0; p.weapon = 'showgun'; p.clip = 6; p.reserve = 24; });
await page.waitForTimeout(900);
await shot('showgun-bullets');
console.log('errors:', errors.length ? errors.slice(0, 8) : 'none');
await browser.close();
