// Checks that recorded sounds (assets/audio/*.mp3) decode and play in the built game.
// node scripts/audio-check.mjs <url>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
await page.goto(`${url}?test`);
await page.waitForFunction(() => window.__deadair, null, { timeout: 60000 });
await page.mouse.click(5, 5);                       // audio starts on the first touch
const wanted = await page.evaluate(() => window.__deadair.audio.sampleNames());
await page.waitForFunction(n => window.__deadair.audio.ctx?.state === 'running' && Object.keys(window.__deadair.audio.report().decoded).length >= n, wanted.filter(n => !n.startsWith('music_')).length + 1, { timeout: 30000 }).catch(() => {});
const menu = await page.evaluate(() => window.__deadair.audio.report());
console.log('recordings in the build:', wanted.length, '| decoded on the menu:', Object.keys(menu.decoded).length, '| music playing:', menu.music);
await page.evaluate(() => window.__deadair.start(1));
await page.waitForTimeout(4000);
const show = await page.evaluate(() => window.__deadair.audio.report());
console.log('in the show: decoded', Object.keys(show.decoded).length, '| music playing:', show.music, '| plays so far:', JSON.stringify(show.played));
const missing = wanted.filter(n => !(n in show.decoded) && (!n.startsWith('music_') || n === 'music_menu' || n === 'music_show'));
console.log(missing.length ? 'NOT DECODED: ' + missing.join(', ') : 'every recording wanted so far decoded');
console.log('seconds:', JSON.stringify(show.decoded));
// the option that brings back the old synthesised sound, and the way back
let bad = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; };
await page.evaluate(() => { window.__deadair.audio.useRecorded = false; });
await page.waitForTimeout(900);
const synth = await page.evaluate(() => { const a = window.__deadair.audio; a.plays = {}; a.last = {}; a.play('pop'); return a.report(); });
check(synth.music === 'synthesised show' && !synth.played.pop, 'old sounds: synthesised music, and no recording played (' + synth.music + ')');
await page.evaluate(() => { window.__deadair.audio.useRecorded = true; });
await page.waitForFunction(() => window.__deadair.audio.report().music === 'music_show', null, { timeout: 15000 }).catch(() => {});
const back = await page.evaluate(() => { const a = window.__deadair.audio; a.last = {}; a.play('pop'); return a.report(); });
check(back.music === 'music_show' && back.played.pop === 1, 'recorded sounds again: ' + back.music + ', pop played from its recording');
// the commercial break music is the shortest: wait for it to come round and start again on the beat
await page.evaluate(() => { const a = window.__deadair.audio; a.setMusic('break'); });
await page.waitForFunction(() => { const r = window.__deadair.audio.report(); return r.music === 'music_break' && r.copies === 1; }, null, { timeout: 15000 }).catch(() => {});
const t0 = await page.evaluate(() => ({ now: window.__deadair.audio.ctx.currentTime, r: window.__deadair.audio.report() }));
check(t0.r.loop > 20 && t0.r.loop < 30, 'break music loops every ' + t0.r.loop + ' s');
check(Object.keys(t0.r.decoded).filter(n => n.startsWith('music_')).length <= 2, 'no more than two pieces of music kept decoded: ' + Object.keys(t0.r.decoded).filter(n => n.startsWith('music_')).join(', '));
await page.waitForFunction(() => window.__deadair.audio.report().copies === 2, null, { timeout: 40000 }).catch(() => {});
const t1 = await page.evaluate(() => ({ now: window.__deadair.audio.ctx.currentTime, r: window.__deadair.audio.report(), rms: window.__deadair.audio.meter().rms }));
const gap = t1.r.starts[1] - t1.r.starts[0];
check(t1.r.copies === 2 && Math.abs(gap - t0.r.loop) < 0.0005, 'the next copy was started exactly ' + gap.toFixed(4) + ' s after the first, while the first rings out');
await page.waitForFunction(() => window.__deadair.audio.report().copies === 1, null, { timeout: 8000 }).catch(() => {});
check((await page.evaluate(() => window.__deadair.audio.report().copies)) === 1, 'the old copy ended and was let go');
// the Host's voice: lines by importance, the music stepping back, and the option that silences him
const A = fn => page.evaluate(fn);
await page.waitForFunction(() => Object.keys(window.__deadair.audio.report().decoded).filter(n => n.startsWith('vo_')).length >= 19, null, { timeout: 30000 }).catch(() => {});
const groups = await A(() => Object.keys(window.__deadair.audio.report().decoded).filter(n => n.startsWith('vo_')));
check(groups.length === 19, 'all 19 groups of the Host\'s lines decoded (' + groups.length + ')');
check((await A(() => window.__deadair.audio.spoken[0] || '')).startsWith('vo_intro'), 'he opened the show with an intro line: ' + (await A(() => window.__deadair.audio.spoken[0])));
await A(() => window.__deadair.audio.hush());
await page.waitForTimeout(300);
check(await A(() => window.__deadair.audio.say('win', 2)) === true, 'an urgent line is spoken at once');
await page.waitForTimeout(250);
// one look at all three, at once: his shortest line lasts 1.4 seconds and a slow machine takes a while over each question
const mid = await A(() => { const a = window.__deadair.audio; return { ducked: a.talking && a.duck.gain.value < 0.75, combo: a.say('combo'), brk: a.say('break', 1), queued: !!a.voiceNext }; });
check(mid.ducked, 'the music steps back while he talks');
check(mid.combo === false, 'small talk is dropped while he is talking');
check(mid.brk === false && mid.queued, 'a line that matters waits its turn');
await page.waitForFunction(() => /^vo_break/.test(window.__deadair.audio.spoken.at(-1)), null, { timeout: 9000 }).catch(() => {});
check(/^vo_break/.test(await A(() => window.__deadair.audio.spoken.at(-1))), 'and is spoken when he has finished: ' + (await A(() => window.__deadair.audio.spoken.slice(-2).join(', '))));
check(await A(() => window.__deadair.audio.say('die', 2)) === true && /^vo_die/.test(await A(() => window.__deadair.audio.spoken.at(-1))), 'an urgent line cuts in over another');
await page.waitForFunction(() => !window.__deadair.audio.talking, null, { timeout: 9000 }).catch(() => {});
await page.waitForTimeout(1200);
check(await A(() => window.__deadair.audio.duck.gain.value > 0.9), 'the music comes back when he stops');
check(await A(() => { const a = window.__deadair.audio; a.voiceOn = false; const r = a.say('win', 2); a.voiceOn = true; return r; }) === false, 'HOST VOICE off keeps him quiet');
const guns = await A(() => { const a = window.__deadair.audio; a.plays = {}; a.last = {}; a.play('rifle'); a.play('energy'); a.crowd('win'); return a.report().played; });
check(guns.rifle === 1 && guns.energy === 1 && guns.crowd_win === 1, 'the gunshot, the energy bolt and the round-win crowd play from recordings');
// the menu sounds shared with PALAX: a tick as the highlight moves, a three-bell chime on a choice
const menuSounds = await A(() => { const a = window.__deadair.audio; a.plays = {}; a.last = {}; a.play('move'); a.play('select'); a.play('back'); return { played: a.report().played, tick: a.chimes.tick.duration, chime: a.chimes.chime.duration }; });
check(menuSounds.played.menu_tick === 2 && menuSounds.played.menu_chime === 1, 'menus: moving and going back tick, choosing chimes (the recorded menu click is no longer used)');
check(menuSounds.tick < 0.08 && menuSounds.chime > 0.9 && menuSounds.chime < 1.4, 'the tick is ' + menuSounds.tick.toFixed(3) + ' s and the chime rings for ' + menuSounds.chime.toFixed(2) + ' s');
const oldSet = await A(() => { const a = window.__deadair.audio; a.useRecorded = false; a.plays = {}; a.play('select'); const n = a.report().played.menu_chime; a.useRecorded = true; return n; });
check(oldSet === 1, 'the chime is the menu sound in both sound sets');
console.log('errors:', errors.length ? errors.slice(0, 8) : 'none');
await browser.close();
process.exit(missing.length || errors.length || bad ? 1 : 0);
