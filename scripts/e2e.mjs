// End-to-end checks in a real browser: node scripts/e2e.mjs [url]
// Drives the built game with keyboard, mouse, a fake gamepad and touch events.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://localhost:4173/';
const shots = process.argv[3] || '';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let pass = 0, fail = 0;
const check = (name, ok, extra = '') => { if (ok) pass++; else { fail++; } console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' (' + extra + ')' : ''}`); };
const errors = [];
// E2E_ONLY=keys|pad|touch runs one section (for re-running just what failed)
const only = process.env.E2E_ONLY || '';

async function open(viewport = { width: 1280, height: 720 }, opts = {}) {
  const ctx = await browser.newContext({ viewport, ...opts });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  // a controllable fake gamepad
  await page.addInitScript(() => {
    window.__pads = [];
    navigator.getGamepads = () => window.__pads;
    window.__pad = (i, axes, pressed = []) => {
      window.__pads[i] = { index: i, connected: true, mapping: 'standard', id: 'fake', axes, buttons: Array.from({ length: 17 }, (_, b) => ({ pressed: pressed.includes(b), value: pressed.includes(b) ? 1 : 0 })) };
    };
  });
  await page.goto(url + '?test');
  await page.waitForFunction(() => window.__deadair);
  return { ctx, page };
}
const G = (page, fn) => page.evaluate(fn);
const waitState = (page, fn, ms = 20000) => page.waitForFunction(fn, null, { timeout: ms }).then(() => true).catch(() => false);

// Does the contestant face the nearest enemy, and how many shots so far?
const facing = page => G(page, () => {
  const w = window.__deadair.world, p = w.players[0];
  let best = 1e9, dot = -2;
  for (const e of w.enemies) { const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz); if (!e.dead && d - e.radius < best) { best = d - e.radius; dot = (dx * p.aimX + dz * p.aimZ) / d; } }
  return { dot, shots: p.shots, enemies: w.enemies.length };
});
const waitEnemies = page => page.waitForFunction(() => window.__deadair.world.enemies.some(e => !e.dead && e.entered), null, { timeout: 20000 }).catch(() => {});

// ------------------------------------------------------------ keyboard + mouse, one player
if (!only || only === 'keys') {
  const { ctx, page } = await open();
  check('main menu shows', await G(page, () => window.__deadair.ui.screen === 'title' && window.__deadair.state === 'menu'));
  check('main menu has the approved logo, the Host and the five buttons', await G(page, () =>
    !!document.querySelector('.screen.on img.logo') && !!document.querySelector('.screen.on .menuhost img')
    && [...document.querySelectorAll('.screen.on .item')].map(e => e.dataset.a).join() === 'play,contestants,arenas,options,credits'));
  check('the logo and Host pictures loaded', await waitState(page, () => [...document.querySelectorAll('.screen.on img')].every(i => i.complete && i.naturalWidth > 0), 8000));
  check('attract show runs behind the menu', await waitState(page, () => window.__deadair.world.time > 1));
  // the Host opens the show on the menu's screen: the 2D motion clip made from the approved WELCOME picture
  check('the Host is live on the intro screen', await waitState(page, () => {
    const c = document.querySelector('.screen.on .hostfeed');
    if (!c || !c.classList.contains('live') || c.width < 64) return false;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let lit = 0;
    for (let i = 0; i < d.length; i += 4 * 97) if (d[i] + d[i + 1] + d[i + 2] > 60) lit++;
    return lit > 50;
  }, 30000));
  check('his welcome clip is playing', await waitState(page, () => window.__deadair.ui.hostTime > 0.2, 8000));
  await page.evaluate(() => window.__deadair.ui.hostSeek(3.8));
  check('his lines follow the clip', await waitState(page, () => document.querySelector('.screen.on .tagline').textContent === 'PLEASE WELCOME OUR NEXT CONTESTANT!', 8000));
  if (shots) await page.screenshot({ path: `${shots}/e2e-menu.png` });
  await page.click('.screen.on [data-a=arenas]');
  check('ARENAS lists Channel 01 Studio 13', await G(page, () => window.__deadair.ui.screen === 'arenas' && /CHANNEL 01/.test(document.querySelector('.screen.on').textContent) && /STUDIO 13/.test(document.querySelector('.screen.on').textContent)));
  await page.keyboard.press('Escape');
  await page.click('.screen.on [data-a=credits]');
  check('CREDITS opens', await G(page, () => window.__deadair.ui.screen === 'credits'));
  await page.keyboard.press('Escape');
  check('Esc returns to the main menu', await G(page, () => window.__deadair.ui.screen === 'title'));
  // the highlight stays where it was left (CREDITS); the arrow keys walk it round to PLAY
  for (let i = 0; i < 6 && await G(page, () => document.querySelector('.screen.on .item.focus')?.dataset.a) !== 'play'; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(120); }
  check('arrow keys move the highlight to PLAY', await G(page, () => document.querySelector('.screen.on .item.focus')?.dataset.a === 'play'));
  await page.keyboard.press('Enter');
  check('Enter on PLAY starts a one-contestant show', await waitState(page, () => window.__deadair.state === 'playing' && window.__deadair.world.numPlayers === 1));
  check('the show is Channel 01, Studio 13', await G(page, () => window.__deadair.world.channel.id === 'studio13' && window.__deadair.world.channel.number === 1));
  check('audio is running after a key press', await G(page, () => window.__deadair.audio.ctx && window.__deadair.audio.ctx.state === 'running'));
  check('round 1 starts', await waitState(page, () => window.__deadair.world.phase === 'wave'));
  check('HUD shows health, three lives, the Rating Rifle and pounds', await G(page, () => {
    const p = document.querySelector('.panel.p1');
    return p.querySelectorAll('.pips i').length === 10 && p.querySelectorAll('.hearts svg').length === 3 && /wpn_rifle|data:image/.test(p.querySelector('.wicon').src)
      && p.querySelector('.ammo').textContent === '∞' && p.querySelector('.cash').textContent === '£0' && document.querySelector('.round').textContent === 'ROUND 1 OF 3';
  }), await G(page, () => document.querySelector('.panel.p1 .ammo').textContent + ' ' + document.querySelector('.panel.p1 .cash').textContent));
  check('P2 panel is hidden for one contestant', await G(page, () => document.querySelector('.panel.p2').style.display === 'none'));
  if (shots) await page.screenshot({ path: `${shots}/e2e-start.png` });
  const x0 = await G(page, () => window.__deadair.world.players[0].x);
  await page.keyboard.down('KeyD');
  await page.waitForFunction(x => window.__deadair.world.players[0].x > x + 1.5, x0, { timeout: 6000 }).catch(() => {});
  await page.keyboard.up('KeyD');
  const x1 = await G(page, () => window.__deadair.world.players[0].x);
  check('D moves right', x1 > x0 + 1.5, `${x0.toFixed(1)} -> ${x1.toFixed(1)}`);
  const z0 = await G(page, () => window.__deadair.world.players[0].z);
  await page.keyboard.down('KeyW');
  const up = await page.waitForFunction(z => window.__deadair.world.players[0].z < z - 1, z0, { timeout: 6000 }).then(() => true).catch(() => false);
  await page.keyboard.up('KeyW');
  check('W moves up the screen', up);
  // mouse aim: aim at the left side of the arena and hold the button
  await page.mouse.move(200, 400);
  await page.mouse.down();
  await waitState(page, () => window.__deadair.world.players[0].shots >= 3, 8000);
  const aim = await G(page, () => ({ ax: window.__deadair.world.players[0].aimX, shots: window.__deadair.world.players[0].shots }));
  await page.mouse.up();
  check('mouse aims left', aim.ax < -0.8, 'aimX ' + aim.ax.toFixed(2));
  check('holding the mouse button fires', aim.shots >= 3, aim.shots + ' shots');
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(400);
  const aim2 = await G(page, () => ({ ax: window.__deadair.world.players[0].aimX, shots: window.__deadair.world.players[0].shots }));
  await page.keyboard.up('ArrowRight');
  check('arrow keys fire that way', aim2.ax > 0.9 && aim2.shots > aim.shots);
  // the Rating Rifle has no magazine: it fires for as long as fire is held and never reloads.
  // Six seconds of the show are stepped here directly, so a slow machine cannot change the count.
  const held = await G(page, () => {
    const w = window.__deadair.world, p = w.players[0], safe = p.invuln;
    p.invuln = 1e9;
    const before = p.shots; let reloading = 0;
    for (let i = 0; i < 360; i++) { w.step(1 / 60, [{ mx: 0, mz: 0, ax: 1, az: 0, fire: true, dash: false }]); if (p.reloadT > 0) reloading++; }
    w.events.length = 0;
    p.invuln = safe;
    return { fired: p.shots - before, reloading, weapon: p.weapon };
  });
  check('the rifle fires far past its old 30-shot magazine', held.weapon === 'rifle' && held.fired >= 40, held.fired + ' shots in 6 seconds of held fire');
  check('and never stops to reload', held.reloading === 0 && await waitState(page, () => document.querySelector('.panel.p1 .ammo').textContent === '∞', 8000));
  // the fire key, with no mouse in use, shoots at the nearest enemy
  await waitEnemies(page);
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(60); await page.keyboard.up('ArrowUp'); // leaves mouse aim
  const f0 = await facing(page);
  await page.keyboard.down('KeyF'); await page.waitForTimeout(500);
  const f1 = await facing(page);
  await page.keyboard.up('KeyF');
  check('F fires at the nearest enemy', f1.shots > f0.shots && f1.dot > 0.85, JSON.stringify(f1));
  await page.keyboard.down('KeyA'); await page.waitForTimeout(80); await page.keyboard.down('Space'); await page.waitForTimeout(120);
  const dash = await G(page, () => window.__deadair.world.players[0].dashCd);
  await page.keyboard.up('Space'); await page.keyboard.up('KeyA');
  check('Space dodges', dash > 0.5);
  // weapons from the approved sheet
  for (const [id, clip] of [['showgun', '6 / 24'], ['launcher', '3 / 12'], ['buzzsaw', '20 / 60']]) {
    await G(page, () => { const w = window.__deadair.world, p = w.players[0]; p.invuln = 1e9; });
    await page.evaluate(id => { const w = window.__deadair.world, p = w.players[0]; w.spawnPickup('weapon', p.x, p.z, id); }, id);
    check(`picking up the ${id} shows it on the HUD`, await waitState(page, () => document.querySelector('.panel.p1 .ammo').textContent.includes('/') && window.__deadair.world.players[0].weapon !== 'rifle', 8000)
      && await page.evaluate(([id, clip]) => window.__deadair.world.players[0].weapon === id && document.querySelector('.panel.p1 .ammo').textContent === clip, [id, clip]));
    await G(page, () => { const w = window.__deadair.world, p = w.players[0]; p.reserve = 0; p.clip = 0; });
    await page.keyboard.down('ArrowLeft');
    await waitState(page, () => window.__deadair.world.players[0].weapon === 'rifle', 8000);
    await page.keyboard.up('ArrowLeft');
  }
  check('running out of ammo goes back to the Rating Rifle', await G(page, () => window.__deadair.world.players[0].weapon === 'rifle'));
  await page.keyboard.press('Escape');
  check('Esc pauses', await G(page, () => window.__deadair.state === 'paused' && window.__deadair.ui.screen === 'pause'));
  check('pause menu reads PAUSED with the four approved buttons', await G(page, () => /PAUSED/.test(document.querySelector('.screen.on h3').textContent)
    && [...document.querySelectorAll('.screen.on .item')].map(e => e.dataset.a).join() === 'resume,restartRound,options,quit'));
  const t0 = await G(page, () => window.__deadair.world.time);
  await page.waitForTimeout(400);
  check('time stops while paused', (await G(page, () => window.__deadair.world.time)) === t0);
  if (shots) await page.screenshot({ path: `${shots}/e2e-pause.png` });
  // one press per frame is read, so walk the highlight rather than double-tapping
  for (let i = 0; i < 6 && await G(page, () => document.querySelector('.screen.on .item.focus')?.dataset.a) !== 'options'; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(150); }
  await page.keyboard.press('Enter');
  check('pause menu opens the options', await G(page, () => window.__deadair.ui.screen === 'settings'));
  if (shots) await page.screenshot({ path: `${shots}/e2e-settings.png` });
  await page.click('.screen.on [data-a=glow]');
  check('NEON GLOW switches off', await waitState(page, () => window.__deadair.view.glowOn === false));
  await page.click('.screen.on [data-a=glow]');
  check('NEON GLOW switches back on', await waitState(page, () => window.__deadair.view.glowOn === true));
  await page.keyboard.press('Escape');
  check('Esc goes back to the pause menu', await G(page, () => window.__deadair.ui.screen === 'pause'));
  await page.keyboard.press('Escape');
  check('Esc resumes', await G(page, () => window.__deadair.state === 'playing'));
  // enemies arrive and can be shot
  check('staff come through the doors', await waitState(page, () => window.__deadair.world.enemies.length > 0));
  await G(page, () => { window.__deadair.setBot(true); window.__deadair.fast(12); });
  check('the bot scores knockouts and winnings', await waitState(page, () => window.__deadair.world.players[0].kills >= 3 && window.__deadair.world.players[0].winnings > 0, 40000));
  check('the audience rating moves', await G(page, () => window.__deadair.world.ratings !== 20));
  check('the cash box counts the winnings in pounds', await waitState(page, () => /^£[\d,]+$/.test(document.querySelector('.panel.p1 .cash').textContent) && document.querySelector('.panel.p1 .cash').textContent !== '£0', 5000));
  await G(page, () => { window.__deadair.setBot(false); window.__deadair.skip(); window.__deadair.fast(8); });
  check('a cleared round leads to the commercial break', await waitState(page, () => window.__deadair.state === 'break' && window.__deadair.ui.screen === 'break'));
  check('the monitors switch to STAY TUNED', await G(page, () => window.__deadair.view.onBreak === true));
  check('the break shows the Host and three sponsor adverts with rewards', await G(page, () => document.querySelectorAll('.screen.on .card.ad').length === 3
    && document.querySelectorAll('.screen.on .card.ad .tube img').length === 3 && document.querySelectorAll('.screen.on .reward b').length === 3 && !!document.querySelector('.screen.on .tv.big img')));
  check('the advert and reward pictures loaded', await waitState(page, () => [...document.querySelectorAll('.screen.on img')].every(i => i.complete && i.naturalWidth > 0), 8000));
  check('reward icons are icon sized', await G(page, () => { const r = document.querySelector('.ricon').getBoundingClientRect(); return r.width > 15 && r.width < 60; }));
  check('the Host taunts the contestant', await waitState(page, () => document.querySelector('.caption span').textContent.replace('▌', '').length > 25, 12000), await G(page, () => document.querySelector('.caption span').textContent));
  if (shots) await page.screenshot({ path: `${shots}/e2e-break.png` });
  const lives0 = await G(page, () => window.__deadair.world.players[0].lives);
  const pick = await G(page, () => window.__deadair.world.offers.map(o => o.reward));
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  check('choosing a sponsor starts round 2', await waitState(page, () => window.__deadair.state === 'playing' && window.__deadair.world.wave === 1), 'offers ' + pick.join());
  check('the reward is applied', await G(page, () => { const w = window.__deadair.world, p = w.players[0]; return w.roundSpeed || p.shieldT > 0 || p.weapon !== 'rifle' || p.winnings > 0; }) || (await G(page, () => window.__deadair.world.players[0].lives)) > lives0);
  // RESTART ROUND
  await waitState(page, () => window.__deadair.world.phase === 'wave');
  const cash0 = await G(page, () => window.__deadair.world.checkpoint.players[0].winnings);
  await G(page, () => { window.__deadair.world.players[0].winnings += 99999; });
  await page.keyboard.press('Escape');
  await page.click('.screen.on [data-a=restartRound]');
  check('RESTART ROUND goes back to the start of round 2 with the winnings held then', await waitState(page, () => window.__deadair.state === 'playing' && window.__deadair.world.wave === 1 && window.__deadair.world.time < 3)
    && (await G(page, () => window.__deadair.world.players[0].winnings)) === cash0, 'winnings ' + cash0);
  // run to the end with the bot
  await G(page, () => { const d = window.__deadair; d.setBot(true); d.fast(6); d.skip(); d.fast(8); });
  await waitState(page, () => window.__deadair.world.wave === 2 && window.__deadair.world.phase === 'wave', 40000);
  await G(page, () => { const d = window.__deadair; d.fast(3); d.skip(); d.fast(8); });
  check('BOSS ALERT is announced after round 3', await waitState(page, () => window.__deadair.world.phase === 'bossIntro' && document.querySelector('.banner').classList.contains('boss') && /BOSS ALERT/.test(document.querySelector('.banner h2').textContent), 40000));
  await G(page, () => window.__deadair.fast(6));
  check('the Host comes out on his desk', await waitState(page, () => window.__deadair.world.phase === 'boss' && window.__deadair.world.boss, 40000));
  check('the boss bar shows THE HOST', await waitState(page, () => document.querySelector('.bossbar').classList.contains('on') && document.querySelector('[data-k=bossname]').textContent === 'THE HOST', 5000));
  await G(page, () => window.__deadair.fast(6));
  check('the Host attacks', await waitState(page, () => window.__deadair.world.bullets.some(b => b.kind === 'orb'), 40000));
  if (shots) await page.screenshot({ path: `${shots}/e2e-boss.png` });
  await G(page, () => { const d = window.__deadair; d.skip(); d.fast(8); });
  check('beating the Host shows the results', await waitState(page, () => window.__deadair.state === 'results' && window.__deadair.ui.screen === 'results', 40000));
  check('results show A WINNER! and a grade', await G(page, () => window.__deadair.world.results().victory && document.querySelector('.grade').textContent.length === 1 && /A WINNER!/.test(document.querySelector('.screen.on h3').textContent)));
  await G(page, () => window.__deadair.setBot(false));
  await page.click('.screen.on [data-a=quit]');
  check('QUIT TO MENU returns to the main menu', await waitState(page, () => window.__deadair.state === 'menu' && window.__deadair.ui.screen === 'title'));
  // mouse clicks on menus
  await page.click('.screen.on [data-a=options]');
  await page.click('.screen.on [data-a=how]');
  check('OPTIONS leads to How to play', await G(page, () => window.__deadair.ui.screen === 'how'));
  if (shots) await page.screenshot({ path: `${shots}/e2e-how.png` });
  await page.click('.screen.on .item:has-text("BACK")'); await page.click('.screen.on .item:has-text("BACK")');
  await page.click('.screen.on [data-a=contestants]');
  await page.click('.screen.on [data-a=play]');
  check('CONTESTANTS 2 then PLAY starts a two-contestant show', await waitState(page, () => window.__deadair.state === 'playing' && window.__deadair.world.numPlayers === 2));
  await waitState(page, () => window.__deadair.world.phase === 'wave');
  check('both HUD panels show', await G(page, () => document.querySelector('.panel.p2').style.display !== 'none'));
  const p2 = await G(page, () => window.__deadair.world.players[1].x);
  await page.keyboard.down('ArrowLeft'); await page.keyboard.down('KeyI');
  await page.waitForFunction(x => window.__deadair.world.players[1].x < x - 1.5 && window.__deadair.world.players[1].shots >= 1, p2, { timeout: 6000 }).catch(() => {});
  const p2b = await G(page, () => ({ x: window.__deadair.world.players[1].x, az: window.__deadair.world.players[1].aimZ, shots: window.__deadair.world.players[1].shots, p1shots: window.__deadair.world.players[0].shots }));
  await page.keyboard.up('ArrowLeft'); await page.keyboard.up('KeyI');
  check('P2 moves with the arrows and fires with IJKL', p2b.x < p2 - 1.5 && p2b.az < -0.9 && p2b.shots >= 1 && p2b.p1shots === 0, JSON.stringify(p2b) + ' from ' + p2);
  // game over path
  await G(page, () => { for (const p of window.__deadair.world.players) { p.lives = 1; p.invuln = 0; window.__deadair.world.hurtPlayer(p, 99, 0, 0); } });
  check('losing every life ends the show', await waitState(page, () => window.__deadair.state === 'results' && !window.__deadair.world.results().victory, 30000));
  check('the GAME OVER television offers TRY AGAIN and QUIT TO MENU', await G(page, () => !!document.querySelector('.screen.on .glitch') && !!document.querySelector('.screen.on [data-a=retry]') && !!document.querySelector('.screen.on [data-a=quit]')));
  if (shots) await page.screenshot({ path: `${shots}/e2e-gameover.png` });
  await page.click('.screen.on [data-a=retry]');
  check('TRY AGAIN restarts the round with three lives each', await waitState(page, () => window.__deadair.state === 'playing' && window.__deadair.world.wave === 0)
    && await G(page, () => window.__deadair.world.players.every(p => p.lives === 3 && !p.out)));
  await ctx.close();
}

// ------------------------------------------------------------ gamepads
if (!only || only === 'pad') {
  const { ctx, page } = await open();
  await G(page, () => { window.__pad(0, [0, 0, 0, 0]); });
  await page.waitForTimeout(100);
  await G(page, () => window.__pad(0, [0, 0, 0, 0], [0]));       // A on PLAY
  check('controller A starts the show', await waitState(page, () => window.__deadair.state === 'playing'));
  await G(page, () => window.__pad(0, [0, 0, 0, 0]));
  await waitState(page, () => window.__deadair.world.phase === 'wave');
  const x0 = await G(page, () => window.__deadair.world.players[0].x);
  await G(page, () => window.__pad(0, [1, 0, 0, -1]));
  await page.waitForFunction(x => window.__deadair.world.players[0].x > x + 1.5 && window.__deadair.world.players[0].shots >= 1, x0, { timeout: 6000 }).catch(() => {});
  const s = await G(page, () => ({ x: window.__deadair.world.players[0].x, az: window.__deadair.world.players[0].aimZ, shots: window.__deadair.world.players[0].shots }));
  check('left stick moves, right stick aims and fires', s.x > x0 + 1.5 && s.az < -0.9 && s.shots >= 1, JSON.stringify(s));
  await G(page, () => window.__pad(0, [0, 0, 0, 0]));
  await waitEnemies(page);
  const g0 = await facing(page);
  await G(page, () => window.__pad(0, [0, 0, 0, 0], [2]));
  await page.waitForTimeout(500);
  const g1 = await facing(page);
  check('controller X fires at the nearest enemy', g1.shots > g0.shots && g1.dot > 0.85, JSON.stringify(g1));
  check('touch sticks hide while a controller is in use', await G(page, () => document.getElementById('touch').classList.contains('pad')));
  await G(page, () => window.__pad(0, [0, 1, 0, 0], [6]));
  await page.waitForTimeout(150);
  check('left trigger dodges', await G(page, () => window.__deadair.world.players[0].dashCd > 0.5));
  await G(page, () => window.__pad(0, [0, 0, 0, 0], [9]));
  check('Start pauses', await waitState(page, () => window.__deadair.state === 'paused'));
  await G(page, () => window.__pad(0, [0, 0, 0, 0]));
  await page.waitForTimeout(80);
  await G(page, () => window.__pad(0, [0, 0, 0, 0], [13]));       // d-pad down
  await page.waitForTimeout(80);
  await G(page, () => window.__pad(0, [0, 0, 0, 0]));
  await page.waitForTimeout(80);
  check('d-pad moves the menu highlight', await G(page, () => document.querySelectorAll('.screen.on .item')[1].classList.contains('focus')));
  await G(page, () => window.__pad(0, [0, 0, 0, 0], [1]));        // B resumes
  check('B resumes', await waitState(page, () => window.__deadair.state === 'playing'));
  await G(page, () => window.__pad(0, [0, 0, 0, 0]));
  // two pads, two players
  await G(page, () => { window.__deadair.start(2); window.__pad(1, [0, 0, 0, 0]); });
  await waitState(page, () => window.__deadair.world.phase === 'wave');
  const b0 = await G(page, () => window.__deadair.world.players.map(p => p.x));
  await G(page, () => { window.__pad(0, [-1, 0, 0, 0]); window.__pad(1, [1, 0, 1, 0]); });
  // wait on the game, not the clock: a software renderer draws this scene at a few frames a second
  await page.waitForFunction(x => { const p = window.__deadair.world.players; return p[0].x < x[0] - 1.5 && p[1].x > x[1] + 1.5 && p[1].shots >= 1; }, b0, { timeout: 8000 }).catch(() => {});
  const b1 = await G(page, () => window.__deadair.world.players.map(p => ({ x: p.x, shots: p.shots })));
  check('two controllers drive two contestants', b1[0].x < b0[0] - 1.5 && b1[1].x > b0[1] + 1.5 && b1[1].shots >= 1 && b1[0].shots === 0);
  if (shots) await page.screenshot({ path: `${shots}/e2e-2p.png` });
  await ctx.close();
}

// ------------------------------------------------------------ touch on a phone-sized screen
if (!only || only === 'touch') {
  const { ctx, page } = await open({ width: 844, height: 390 }, { hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  if (shots) await page.screenshot({ path: `${shots}/e2e-phone-menu.png` });
  await page.tap('.screen.on [data-a=play]');
  check('tapping starts the show on a phone', await waitState(page, () => window.__deadair.state === 'playing'));
  await waitState(page, () => window.__deadair.world.phase === 'wave');
  const x0 = await G(page, () => window.__deadair.world.players[0].x);
  const fire = (type, id, x, y) => page.evaluate(([type, id, x, y]) => {
    const el = document.getElementById('touch');
    el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }));
  }, [type, id, x, y]);
  check('touch sticks and FIRE label show before the first touch', await G(page, () => getComputedStyle(document.querySelector('.tstick.aim')).display === 'block' && document.querySelector('.tstick.aim .tlabel').textContent === 'FIRE'));
  check('the hint explains how to fire', await G(page, () => /RIGHT THUMB/.test(document.querySelector('[data-k=hint]').textContent)));
  await waitEnemies(page);
  const t0 = await facing(page);
  await fire('pointerdown', 5, 700, 300);                       // right thumb down, no drag
  await page.waitForTimeout(500);
  const t1 = await facing(page);
  await fire('pointerup', 5, 700, 300);
  check('holding the right thumb fires at the nearest enemy', t1.shots > t0.shots && t1.dot > 0.85, JSON.stringify(t1));
  await fire('pointerdown', 1, 120, 300); await fire('pointermove', 1, 180, 300);
  await fire('pointerdown', 2, 700, 300); await fire('pointermove', 2, 700, 240);
  await page.waitForTimeout(500);
  const s = await G(page, () => ({ x: window.__deadair.world.players[0].x, az: window.__deadair.world.players[0].aimZ, shots: window.__deadair.world.players[0].shots }));
  check('left thumb moves, right thumb aims and fires', s.x > x0 + 1.5 && s.az < -0.9 && s.shots >= 1, JSON.stringify(s));
  if (shots) await page.screenshot({ path: `${shots}/e2e-phone-play.png` });
  await fire('pointerup', 1, 180, 300); await fire('pointerup', 2, 700, 240);
  await page.waitForTimeout(200);
  const still = await G(page, () => Math.hypot(window.__deadair.world.players[0].vx, window.__deadair.world.players[0].vz));
  check('letting go stops', still < 0.5);
  await page.tap('.pausebtn');
  check('pause button works on touch', await waitState(page, () => window.__deadair.state === 'paused'));
  if (shots) await page.screenshot({ path: `${shots}/e2e-phone-pause.png` });
  await ctx.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
console.log(errors.length ? 'CONSOLE ERRORS: ' + [...new Set(errors)].join(' | ') : 'no console errors');
await browser.close();
process.exit(fail ? 1 : 0);
