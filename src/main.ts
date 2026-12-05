// DEAD AIR: wires the simulation, renderer, input, audio and menus together.
import './style.css';
import { GameAudio } from './audio/audio';
import { Input } from './input/input';
import { View } from './render/view';
import { botInput } from './sim/bot';
import type { PlayerInput } from './sim/types';
import { World } from './sim/world';
import { UI, type Settings } from './ui/ui';
import { pickTaunt } from './ui/taunts';
import { DEFAULT_CHANNEL } from './channels';
import type { Reaction } from './sim/channel';
import { PLAYER } from './sim/config';
import type { Checkpoint } from './sim/types';
import { XBOX, claimController } from './platform';

type State = 'menu' | 'playing' | 'paused' | 'break' | 'results';

const params = new URLSearchParams(location.search);
const TEST = params.has('test');

function loadSettings(): Settings {
  const touch = matchMedia('(pointer: coarse)').matches;
  // an Xbox starts on MEDIUM: the HIGH picture has been reported to crash the older consoles' browser
  const s: Settings = { sfx: 0.8, music: 0.5, quality: touch || XBOX ? 'medium' : 'high', shake: true, difficulty: 'normal', crt: true, glow: true, recorded: true, voice: true };
  try {
    const raw = localStorage.getItem('deadair.settings');
    if (raw) Object.assign(s, JSON.parse(raw));
  } catch { /* storage may be unavailable */ }
  return s;
}
function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}
function loadBest(key: string): number {
  try { return Number(JSON.parse(localStorage.getItem(key) || '0')) || 0; } catch { return 0; }
}

const app = document.getElementById('app')!;
app.innerHTML = `<canvas></canvas><div id="texts"></div><div id="touch"></div><div id="hud"></div><div id="screens"></div>
  <div class="rotate">TURN YOUR DEVICE SIDEWAYS<br>TO GO ON AIR</div><div id="fade"></div>`;
const canvas = app.querySelector('canvas')!;
const touchLayer = app.querySelector('#touch') as HTMLElement;
// A small notice at the top of the screen for the things only the player can put right:
// the browser still holding the sound back (it needs a tap, a click or a key; a controller button does
// not count), the Xbox browser still using the controller as a mouse pointer, or the picture lost.
const soundNote = document.createElement('div');
soundNote.className = 'soundnote';
app.appendChild(soundNote);
app.classList.toggle('tv', XBOX);
claimController();
let soundHeld = 0, pictureLost = false;
function soundNotice() {
  const wanted = settings.sfx > 0 || settings.music > 0;
  if (!wanted || !audio.blocked) soundHeld = 0; else if (!soundHeld) soundHeld = performance.now();
  const silent = soundHeld > 0 && performance.now() - soundHeld > 1200;
  // On an Xbox the page sees no controller, or the pointer keeps moving, until "game controls" are chosen.
  const pointer = XBOX && !useBot && (input.pads().length === 0 || input.pointerMoving);
  let text = '';
  if (pictureLost) text = 'THE PICTURE DROPPED OUT: RELOAD THE PAGE. GRAPHICS ARE NOW SET TO LOW.';
  else if (pointer) text = (silent ? 'PRESS A ONCE FOR SOUND. THEN ' : 'TO PLAY: ') + 'HOLD THE MENU BUTTON \u2630, CHOOSE "USE GAME CONTROLS", THEN PRESS A';
  // with game controls on, only the menus say so: nothing can be done about it in the middle of a round
  else if (silent && XBOX) text = state === 'playing' ? '' : 'FOR SOUND: HOLD \u2630, CHOOSE BROWSING CONTROLS, PRESS A ON THE GAME, THEN SWITCH BACK';
  else if (silent) text = audio.state === 'interrupted' ? 'SOUND PAUSED: TAP TO BRING IT BACK' : matchMedia('(pointer: coarse)').matches ? 'TAP THE SCREEN FOR SOUND' : 'CLICK OR PRESS A KEY FOR SOUND';
  if (text && soundNote.textContent !== text) soundNote.textContent = text;
  soundNote.classList.toggle('on', !!text);
}

const settings = loadSettings();
const audio = new GameAudio();
const view = new View(canvas, app.querySelector('#texts') as HTMLElement, settings.quality);
const input = new Input(touchLayer, touchLayer);
input.screenToGround = (x, y) => view.screenToGround(x, y);
// Out of graphics memory: drop to the LOW picture (kept for next time) and tell the player.
view.onPictureLost = () => { pictureLost = true; settings.quality = 'low'; save('deadair.settings', settings); if (state === 'playing') pause(); };
view.onPictureBack = () => { pictureLost = false; view.setQuality('low'); };

let state: State = 'menu';
/** The channel being broadcast. Only Channel 01 exists so far; nothing below is specific to it. */
const channel = DEFAULT_CHANNEL;
let world = new World({ channel, players: 1, seed: 7 });
let attract = true;
let players = 1;
let breakT = 0;
let hintT = 0;
let useBot = params.has('bot');
// what the Host has seen this round, for his taunts in the commercial break
let roundHits = 0, roundLives = 0;
const usedTaunts = new Set<string>();
// what the Host is doing on the studio monitors (the approved reaction frames)
let reaction: Reaction = 'welcome', reactionT = 0;
const react = (r: Reaction, secs: number) => { reaction = r; reactionT = secs; };

function applySettings() {
  audio.sfxVol = settings.sfx;
  audio.musicVol = settings.music;
  audio.useRecorded = settings.recorded;
  audio.voiceOn = settings.voice;
  if (!settings.voice) audio.hush();
  audio.applyVolumes();
  if (view.quality !== settings.quality) view.setQuality(settings.quality);
  view.glowOn = settings.glow;
  app.classList.toggle('crt', settings.crt);
  input.setDpad(!!settings.dpad);
  save('deadair.settings', settings);
}

const ui = new UI(app, settings, {
  start: n => startShow(n),
  resume: () => resume(),
  restart: () => startShow(players),
  restartRound: () => restartRound(),
  quit: () => toMenu(),
  offer: i => chooseOffer(i),
  settingsChanged: applySettings,
  pause: () => { if (state === 'playing') pause(); },
  sound: name => audio.play(name),
  fullscreen: () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  },
  devices: n => input.describe(n),
}, channel);

function startAttract() {
  world = new World({ channel, players: 1, seed: (Math.random() * 1e9) | 0, difficulty: 'easy' });
  attract = true;
  view.setWorld(world);
}

function toMenu() {
  state = 'menu';
  startAttract();
  ui.setHudVisible(false);
  ui.show('title');
  touchLayer.classList.add('off');
  audio.hush();
  audio.setMusic('menu');
}

function startShow(n: number, checkpoint: Checkpoint | null = null) {
  audio.unlock();
  players = n;
  world = new World({ channel, players: n, seed: (Math.random() * 1e9) | 0, difficulty: settings.difficulty, checkpoint });
  attract = false;
  view.setWorld(world);
  ui.resetHud();
  ui.setHudVisible(true);
  ui.show('none');
  touchLayer.classList.remove('off');
  state = 'playing';
  hintT = 14;
  roundHits = roundLives = 0;
  usedTaunts.clear();
  react('welcome', 0);
  audio.setMusic('show');
}

/** RESTART ROUND / TRY AGAIN: back to the start of the current round, with the winnings held then. */
function restartRound() {
  const cp = world.checkpoint;
  if (!cp) { startShow(players); return; }
  const fresh = world.finished;
  startShow(players, { ...cp, next: { ...cp.next }, players: cp.players.map(p => (fresh ? { ...p, lives: PLAYER.lives, out: false } : { ...p })) });
}

function pause() {
  state = 'paused';
  ui.show('pause');
  audio.play('back');
}
function resume() {
  ui.show('none');
  state = world.phase === 'break' ? 'break' : 'playing';
  if (state === 'break') ui.show('break');
}
function chooseOffer(i: number) {
  if (state !== 'break' || breakT > 0) return;
  world.chooseOffer(i);
  ui.show('none');
  state = 'playing';
  roundHits = roundLives = 0;
  if (world.phase !== 'bossIntro') audio.setMusic('show');
}

function finish() {
  const r = world.results();
  const key = `deadair.best.${players}`;
  const best = loadBest(key);
  const isBest = r.total > best;
  if (isBest) save(key, r.total);
  ui.setResults(r, Math.max(best, r.total), isBest, !!world.checkpoint);
  ui.show('results');
  state = 'results';
  audio.setMusic('menu');
}

function hintText(): string {
  // The controls stay on screen until the contestant has fired a shot.
  const fired = world.players.some(p => p.shots > 0);
  if (hintT <= 0 && fired) return '';
  if (input.padUsed) return 'LEFT STICK move  ·  RIGHT STICK or X fire  ·  A dodge' + (XBOX ? '  ·  CLICK BOTH STICKS pause' : '');
  if (input.touchUsed || input.touchDevice) return 'LEFT THUMB move  ·  HOLD RIGHT THUMB to fire, drag to aim';
  return 'WASD move  ·  CLICK or F to fire, mouse aims  ·  SPACE dodge';
}

function handleEvents() {
  const evs = world.events;
  if (!evs.length) return;
  view.handleEvents(evs, world);
  if (!attract) {
    audio.handleEvents(evs);
    for (const ev of evs) {
      switch (ev.type) {
        case 'announce': ui.announce(ev.text, ev.sub, ev.style || 'title'); break;
        case 'playerHit': if (!ev.shield) { ui.flashHurt(); roundHits++; react('laugh', 1.8); } break;
        case 'playerDie': roundLives++; react('down', 3.5); break;
        case 'ratings': if (ev.up) { ui.bumpMultiplier(); react('interesting', 2.5); } break;
        case 'combo': ui.announce(`${ev.count} STREAK!`, 'THE CROWD GOES WILD', 'small'); react('interesting', 2.5); break;
        case 'sponsorDrop': ui.announce('SPONSOR DROP!', `COURTESY OF ${ev.sponsor}`, 'small'); react('twist', 2.5); break;
        case 'enemyDie': if (ev.hazard && reactionT <= 0) react('twist', 1.6); break;
        case 'bossStage': ui.announce(ev.stage === 2 ? "HE'S LOSING HIS COOL!" : 'THE GLOVES ARE OFF!', '', 'small'); react('twist', 4); break;
        case 'bossIntro': audio.setMusic('boss'); react('twist', 6); break;
        case 'victory': audio.setMusic('menu'); react('winner', 1e9); break;
        case 'gameover': audio.setMusic('none'); react('gameover', 1e9); break;
      }
    }
  }
  evs.length = 0;
}

let last = performance.now();
let clock = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  if (dt <= 0) return;
  clock += dt;
  soundNotice();
  const menu = input.takeMenu();
  // a controller button is not supposed to be enough to start the sound, but it costs nothing to ask
  if (menu.confirm && audio.blocked) audio.unlock();
  let simDt = dt;

  switch (state) {
    case 'menu': {
      ui.navigate(menu);
      if (state !== 'menu') break;
      if (world.phase === 'break') world.chooseOffer(0);
      if (world.finished) startAttract();
      world.step(dt, [botInput(world, 0, 0.6)]);
      break;
    }
    case 'playing': {
      if (menu.pause) { pause(); simDt = 0; break; }
      const inputs: PlayerInput[] = useBot ? world.players.map((_, i) => botInput(world, i, 0.7)) : input.poll(world);
      // two small steps keep fast shots from tunnelling on slow frames
      const steps = dt > 1 / 45 ? 2 : 1;
      for (let i = 0; i < steps; i++) world.step(dt / steps, inputs);
      hintT -= dt;
      audio.ratings = world.ratings;
      if (world.phase === 'break' && world.offers) {
        state = 'break';
        breakT = 1.1;
        const ps = world.players;
        const leader = ps.length > 1 && ps[0].winnings !== ps[1].winnings ? (ps[0].winnings > ps[1].winnings ? 0 : 1) : -1;
        ui.setBreak(world.offers, pickTaunt({
          round: world.wave + 1, rounds: channel.waves.length, players: ps.length, hitsTaken: roundHits, livesLost: roundLives,
          ratings: world.ratings, cash: ps.reduce((a, p) => a + p.winnings, 0), leader, money: v => world.money(v),
        }, usedTaunts));
        ui.show('break');
        audio.setMusic('break');
      } else if (world.finished) finish();
      break;
    }
    case 'paused':
      simDt = 0;
      if (menu.pause && ui.screen === 'pause') resume(); else ui.navigate(menu);
      break;
    case 'break':
      breakT -= dt;
      if (menu.pause) { pause(); break; }
      if (breakT > 0) menu.confirm = false;
      ui.navigate(menu);
      if (useBot && breakT <= 0) chooseOffer(0);
      break;
    case 'results':
      ui.navigate(menu);
      break;
  }

  handleEvents();
  // the Host drifts back to his resting face: unimpressed when the rating is low
  if (reactionT > 0 && (reactionT -= dt) <= 0) reaction = world.ratings < 22 && world.phase === 'wave' ? 'hmm' : 'welcome';
  else if (reactionT <= 0 && world.phase === 'wave') reaction = world.ratings < 22 ? 'hmm' : 'welcome';
  view.reaction = attract ? 'welcome' : reaction;
  // the intro screen: the Host's 2D welcome clip plays on the menu's screen, with his lines
  view.hosting = attract;
  if (attract) {
    ui.hostClip();
    const lines = channel.presenter.intro, at = ui.hostTime;
    let line = lines[0][1];
    for (const [t, text] of lines) if (at >= t) line = text;
    ui.hostLine(line);
  }
  view.labels = !attract;
  view.onBreak = !attract && (world.phase === 'clear' || world.phase === 'break');
  ui.tick(dt);
  app.classList.toggle('touchui', (input.touchUsed || input.touchDevice) && !input.padUsed);
  if (!settings.shake) view.fx.shake = 0;
  touchLayer.classList.toggle('pad', input.padUsed);
  if (!attract) ui.updateHud(world, hintText());
  view.render(world, simDt, clock);
}

window.addEventListener('resize', () => view.resize());
window.addEventListener('orientationchange', () => setTimeout(() => view.resize(), 200));
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') pause(); });
// coming back to the page: an iPad may have cut the sound off while it was away
document.addEventListener('visibilitychange', () => { if (!document.hidden && audio.ctx) audio.unlock(); });
// Sound may only start inside a tap, click or key press, and each browser counts different events as one
// (an iPad counts the end of a touch, not its start), so listen for all of them. A controller button is not one.
for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'click', 'keydown']) window.addEventListener(ev, () => audio.unlock(), { passive: true, capture: true });
window.addEventListener('gamepadconnected', () => { if (ui.screen === 'title') ui.show('title'); });
window.addEventListener('gamepaddisconnected', () => { if (state === 'playing') pause(); });

applySettings();
toMenu();
if (params.has('autostart')) startShow(Number(params.get('autostart')) || 1);
if (TEST) {
  (window as any).__deadair = {
    get world() { return world; },
    get state() { return state; },
    view, ui, input, audio, channel,
    start: (n: number) => startShow(n),
    setBot: (on: boolean) => { useBot = on; },
    skip: () => world.debugSkip(),
    /** Run the show ahead with the bot playing, without drawing (for tests and screenshots). */
    fast: (secs: number) => {
      for (let t = 0; t < secs && !world.finished && world.phase !== 'break'; t += 1 / 60) {
        world.step(1 / 60, world.players.map((_, i) => botInput(world, i, 0.7)));
        world.events.length = 0;
      }
    },
  };
}
requestAnimationFrame(frame);
