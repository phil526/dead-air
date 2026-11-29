// Checks for the Xbox console's Edge browser: node scripts/xbox-check.mjs [url] [screenshot folder]
// No console is to hand, so these run in Chromium with the console layout switched on by ?xbox and a
// fake controller. They prove the game's side of it; how the console itself behaves is not tested here.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://localhost:4173/';
const shots = process.argv[3] || '';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let pass = 0, fail = 0;
const errors = [];
const check = (name, ok, extra = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' (' + extra + ')' : ''}`); };

async function open(query, viewport = { width: 1920, height: 1080 }) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  await page.addInitScript(() => {
    window.__pads = [];
    navigator.getGamepads = () => window.__pads;
    window.__pad = (i, axes, pressed = []) => {
      window.__pads[i] = { index: i, connected: true, mapping: 'standard', id: 'fake', axes, buttons: Array.from({ length: 17 }, (_, b) => ({ pressed: pressed.includes(b), value: pressed.includes(b) ? 1 : 0 })) };
    };
  });
  await page.goto(url + query);
  await page.waitForFunction(() => window.__deadair && window.__deadair.ui.screen === 'title');
  return { ctx, page };
}
const note = page => page.evaluate(() => { const n = document.querySelector('.soundnote'); return n.classList.contains('on') ? n.textContent : ''; });
const waitFor = (page, fn, ms = 8000) => page.waitForFunction(fn, null, { timeout: ms }).then(() => true).catch(() => false);

// ---- the page while it loads
{
  const html = await (await fetch(url)).text();
  const boot = html.indexOf('class="boot"'), script = html.indexOf('<script type="module"'), head = html.indexOf('</head>');
  check('the "please stand by" page comes before the game script', boot > 0 && script > boot, `${boot} < ${script}`);
  check('the game script is no longer in <head>', script > head);
  check('start-up errors are written on the loading page', /COULD NOT START/.test(html.slice(boot, script)));
  check('the page is dark before the game arrives', /html, body \{[^}]*background: #0d0816/.test(html.slice(0, head)));
}

// ---- console layout
{
  const { ctx, page } = await open('?test&xbox');
  check('the television layout is on', await page.evaluate(() => document.getElementById('app').classList.contains('tv')));
  check('the picture starts on MEDIUM', await page.evaluate(() => window.__deadair.view.quality) === 'medium');
  check('no touch sticks on a console', await page.evaluate(() => !window.__deadair.input.touchDevice && !document.getElementById('app').classList.contains('touchui')));
  check('the browser is asked to leave the controller to the game', await page.evaluate(() => navigator.gamepadInputEmulation === 'gamepad'));
  check('"back" has a spare history entry to land on', await page.evaluate(() => history.state && history.state.deadair === 1));
  await page.evaluate(() => history.back()); await page.waitForTimeout(300);
  check('after "back" the game is still up, with another spare entry', await page.evaluate(() => !!window.__deadair && history.state && history.state.deadair === 1));
  await page.evaluate(() => { const key = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, cancelable: true })); window.__kd = key('GamepadDPadDown'); });
  await page.waitForTimeout(200);
  check('controller sent as keys: D-pad moves the menu', await page.evaluate(() => document.querySelector('[data-s="title"] .item.focus')?.textContent.includes('CONTESTANTS')));
  check('controller sent as keys: kept from the browser', await page.evaluate(() => { const e = new KeyboardEvent('keydown', { key: 'GamepadB', cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; }));
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'GamepadDPadUp', cancelable: true })));
  check('the loading page has gone', await page.evaluate(() => !document.querySelector('.boot')));
  await page.waitForTimeout(600);
  const n1 = await note(page);
  check('no controller seen: says how to switch to game controls', /USE GAME CONTROLS/.test(n1), n1);
  if (shots) await page.screenshot({ path: `${shots}/xbox-title.png` });
  check('the title names the controller', /Controls: Controller/.test(await page.evaluate(() => document.querySelector('[data-s="title"] .small').textContent)));

  // pressing A while the controller is still a pointer is an ordinary click
  await page.mouse.click(960, 1040);
  check('a click with the pointer starts the sound', await waitFor(page, () => !window.__deadair.audio.blocked, 4000));
  check('then the note only asks for game controls', /^TO PLAY: HOLD THE MENU BUTTON/.test(await note(page)), await note(page));
  await page.evaluate(() => window.__pad(0, [0, 0, 0, 0]));
  check('controller seen: the note goes', await waitFor(page, () => !document.querySelector('.soundnote').classList.contains('on')), await note(page));
  await page.mouse.move(400, 400); await page.mouse.move(500, 420);
  check('pointer moving again: the note comes back', await waitFor(page, () => /USE GAME CONTROLS/.test(document.querySelector('.soundnote.on')?.textContent || '')));
  check('and goes once the pointer has been still', await waitFor(page, () => !document.querySelector('.soundnote').classList.contains('on'), 9000));

  await page.evaluate(() => window.__deadair.ui.show('settings'));
  check('no FULL SCREEN item (a controller button cannot ask for it)', await page.evaluate(() => ![...document.querySelectorAll('[data-s="settings"] .item')].some(e => /FULL SCREEN/.test(e.textContent))));
  await page.evaluate(() => window.__deadair.ui.show('how'));
  const how = await page.evaluate(() => { const s = document.querySelector('[data-s="how"]'); const r = s.getBoundingClientRect(); return { text: s.textContent, top: r.top, bottom: r.bottom, h: innerHeight }; });
  check('HOW TO PLAY has the Xbox steps and no keyboard or touch panels', /ON AN XBOX/.test(how.text) && !/KEYBOARD \+ MOUSE|TOUCH/.test(how.text));
  check('HOW TO PLAY fits the screen', how.top >= 0 && how.bottom <= how.h, `${how.top | 0}..${how.bottom | 0} of ${how.h}`);
  if (shots) { await page.waitForTimeout(600); await page.screenshot({ path: `${shots}/xbox-how.png` }); }

  // pausing without the Menu button
  for (const [name, buttons] of [['both sticks clicked', [10, 11]], ['the View button', [8]], ['the Menu button', [9]]]) {
    await page.evaluate(() => { window.__pad(0, [0, 0, 0, 0]); window.__deadair.start(1); });
    await page.waitForTimeout(300);
    await page.evaluate(b => window.__pad(0, [0, 0, 0, 0], b), buttons);
    check(`${name} pauses`, await waitFor(page, () => window.__deadair.state === 'paused', 3000));
    await page.evaluate(() => window.__pad(0, [0, 0, 0, 0]));
    await page.waitForTimeout(150);
  }
  await page.evaluate(() => { window.__deadair.start(1); });
  await page.waitForTimeout(200);
  await page.evaluate(() => window.__pad(0, [0, 0, 0, 0], [10]));
  await page.waitForTimeout(400);
  check('one stick clicked alone does not pause', await page.evaluate(() => window.__deadair.state) === 'playing');
  await page.evaluate(() => window.__pad(0, [0, 0, 0, 0]));
  check('the hint names the pause', /CLICK BOTH STICKS pause/.test(await page.evaluate(() => document.querySelector('.hint')?.textContent || '')));
  if (shots) { await page.waitForTimeout(1500); await page.screenshot({ path: `${shots}/xbox-play.png` }); }

  // the picture dropping out (out of graphics memory)
  const lost = await page.evaluate(() => { const gl = window.__deadair.view.renderer.getContext(); const ext = gl.getExtension('WEBGL_lose_context'); if (!ext) return false; window.__lose = ext; ext.loseContext(); return true; });
  if (lost) {
    check('picture lost: the game says so and pauses', await waitFor(page, () => /PICTURE DROPPED OUT/.test(document.querySelector('.soundnote.on')?.textContent || '') && window.__deadair.state === 'paused'));
    check('picture lost: LOW is kept for next time', await page.evaluate(() => JSON.parse(localStorage.getItem('deadair.settings')).quality) === 'low');
    await page.evaluate(() => window.__lose.restoreContext());
    check('picture back: the note goes and the game is on LOW', await waitFor(page, () => !/PICTURE/.test(document.querySelector('.soundnote.on')?.textContent || '') && window.__deadair.view.quality === 'low'));
    await page.waitForTimeout(800);
  } else check('picture loss could be tried', false, 'no WEBGL_lose_context');
  await ctx.close();
}

// ---- a 4K television must not mean a 4K picture
{
  const { ctx, page } = await open('?test&xbox', { width: 3840, height: 2160 });
  const px = await page.evaluate(() => { const c = document.querySelector('canvas'); return c.width * c.height; });
  check('4K screen on MEDIUM draws no more than 2560 x 1440', px <= 2560 * 1440 * 1.01 && px > 1920 * 1080, `${px} pixels`);
  await ctx.close();
}

// ---- nothing changes off the console
{
  const { ctx, page } = await open('?test', { width: 1280, height: 720 });
  check('PC: no television layout', await page.evaluate(() => !document.getElementById('app').classList.contains('tv')));
  check('PC: picture still starts on HIGH at full sharpness', await page.evaluate(() => window.__deadair.view.quality === 'high' && window.__deadair.view.renderer.getPixelRatio() === devicePixelRatio));
  await page.waitForTimeout(600);
  check('PC: "back" is left alone', await page.evaluate(() => !history.state && navigator.gamepadInputEmulation !== 'gamepad'));
  check('PC: no Xbox note', !/GAME CONTROLS/.test(await note(page)));
  await page.evaluate(() => window.__deadair.ui.show('how'));
  check('PC: HOW TO PLAY keeps keyboard and touch', await page.evaluate(() => /KEYBOARD \+ MOUSE/.test(document.querySelector('[data-s="how"]').textContent) && !/ON AN XBOX/.test(document.querySelector('[data-s="how"]').textContent)));
  await ctx.close();
}

check('no errors in the browser console', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
