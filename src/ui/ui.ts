// Menus and HUD, built from plain DOM and laid out from the approved HUD and
// menu sheet (12): contestant panels along the top, audience rating, round and
// score along the bottom, boss bar top centre. The Host, logo, advert, weapon
// and pick-up pictures are cut straight from the approved sheets.
import type { ChannelDef, RewardId } from '../sim/channel';
import { weaponOf } from '../sim/channel';
import { DIFFICULTY, type Difficulty } from '../sim/config';
import type { Offer } from '../sim/types';
import type { Results, World } from '../sim/world';
import type { MenuInput } from '../input/input';
import type { Quality } from '../render/view';
import { ART } from '../render/pictures';
import type { Taunt } from './taunts';
import { XBOX, ARCADE, goToArcade } from '../platform';
import clipSheet from '../assets/video/host_welcome_clip.webp';
import CLIP from '../assets/video/host_welcome_clip.json';

export interface Settings {
  sfx: number; music: number; quality: Quality; shake: boolean; difficulty: Difficulty; crt: boolean; glow: boolean;
  /** Recorded music and effects (true) or the old synthesised ones. */
  recorded: boolean;
  /** The Host's spoken lines. */
  voice: boolean;
  /** Touch movement: a fixed D-pad instead of the floating MOVE stick. */
  dpad?: boolean;
}
export type ScreenId = 'none' | 'title' | 'arenas' | 'credits' | 'how' | 'settings' | 'pause' | 'break' | 'results';
export type BannerStyle = 'title' | 'round' | 'boss' | 'break' | 'small';

export interface UIHandlers {
  start(players: number): void;
  resume(): void;
  restartRound(): void;
  restart(): void;
  quit(): void;
  offer(i: number): void;
  settingsChanged(): void;
  pause(): void;
  sound(name: string): void;
  fullscreen(): void;
  devices(players: number): string[];
}

interface Item { el: HTMLElement; act: () => void; left?: () => void; right?: () => void }

const QUALITY: Quality[] = ['low', 'medium', 'high'];
const DIFFS: Difficulty[] = ['easy', 'normal', 'hard'];
const REWARD_ICON: Record<RewardId, string> = { speed: 'pk_speed', shield: 'pk_shield', life: 'pk_life', bonus: 'pk_star', power: 'pk_power' };
const SEGMENTS = 12;
const HEART = '<svg viewBox="0 0 16 15"><path d="M8 15S.5 10 .5 4.8C.5 2.2 2.5.5 4.600.5 6 .5 7.300 1.300 8 2.600 8.700 1.300 10 .5 11.400.5c2.100 0 4.100 1.700 4.100 4.300C15.500 10 8 15 8 15z"/></svg>';
const VERSION = '0.16';
const img = (name: string, cls = '') => `<img class="${cls}" src="${ART[name] || ''}" alt="" draggable="false">`;
/** Little line icons for the menu buttons, as on the approved menu sheet. */
const ICON: Record<string, string> = {
  play: '<path d="M7 4l14 8-14 8z"/>',
  people: '<circle cx="8" cy="8" r="3.4"/><circle cx="17" cy="9" r="2.8"/><path d="M1.5 20c0-4 3-6.5 6.500-6.500s6.500 2.500 6.500 6.500zM15.500 20c0-2.200-.6-4-1.700-5.300 3.800-.9 8.200 1 8.200 5.300z"/>',
  pin: '<path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.500a2.500 2.500 0 1 1 0-5 2.500 2.500 0 0 1 0 5z"/>',
  gear: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="3.6 2.68"/><path fill-rule="evenodd" d="M12 5.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zm0 3.8a2.700 2.700 0 1 1 0 5.400 2.700 2.700 0 0 1 0-5.400z"/>',
  info: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1.200 15h-2.400v-7h2.400zm0-8.600h-2.400V6h2.400z"/>',
  redo: '<path d="M12 4a8 8 0 1 0 7.700 10h-2.600A5.500 5.500 0 1 1 12 6.500c1.500 0 2.900.6 3.900 1.600L13 11h8V3l-3.300 3.300A8 8 0 0 0 12 4z"/>',
  exit: '<path d="M10 3H4v18h6v-2.500H6.500v-13H10zm5.500 4.500L13.700 9.300l1.500 1.500H9v2.400h6.200l-1.500 1.500 1.800 1.800L20 12z"/>',
  back: '<path d="M11 5l-8 7 8 7v-4.500h10v-5H11z"/>',
  home: '<path d="M12 3L2 11.500h3V21h5.500v-6h3v6H19v-9.500h3z"/>',
};
const icon = (name: string) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[name] || ''}</svg>`;

export class UI {
  screen: ScreenId = 'none';
  /** How many contestants the PLAY button starts. */
  contestants = 1;
  private screens: HTMLElement;
  private els: Record<string, HTMLElement> = {};
  private items: Item[] = [];
  private focus = 0;
  private back: ScreenId = 'title';
  private cache: Record<string, string> = {};
  private hud: HTMLElement;
  private offers: Offer[] = [];
  private taunt: Taunt = { mood: 'welcome', text: '' };
  private captionEl: HTMLElement | null = null;
  private breakT = 0;
  private typed = -1;
  private results: { r: Results; best: number; isBest: boolean; canRetry: boolean } | null = null;

  constructor(root: HTMLElement, private settings: Settings, private h: UIHandlers, private channel: ChannelDef) {
    this.hud = root.querySelector('#hud') as HTMLElement;
    this.screens = root.querySelector('#screens') as HTMLElement;
    let segs = '';
    for (let i = 0; i < SEGMENTS; i++) segs += `<i style="--k:${i}"></i>`;
    this.hud.innerHTML = `
      <div class="hudtop">
        <div class="panel p1" data-k="p0"></div>
        <div class="panel p2" data-k="p1"></div>
      </div>
      <div class="bossbar" data-k="bossbar"><div class="name">${img('host_twist', 'bossface')}<span data-k="bossname"></span></div><div class="bar"><i data-k="bosshp"></i></div></div>
      <div class="hudbottom">
        <div class="rating"><span class="lbl">AUDIENCE RATING</span><div class="segs" data-k="segs">${segs}</div><b data-k="pct">20%</b></div>
        <div class="round" data-k="round"></div>
        <div class="score"><span class="lbl">SCORE</span><b class="mult" data-k="mult">x1</b><span class="total" data-k="total"></span></div>
      </div>
      <div class="banner" data-k="banner"></div>
      <div class="respawn" data-k="respawn"></div>
      <div class="hint" data-k="hint"></div>
      <div class="hurt" data-k="hurt"></div>
      <button class="pausebtn" data-k="pausebtn" aria-label="Pause"><i></i><i></i></button>`;
    this.hud.querySelectorAll('[data-k]').forEach(el => { this.els[(el as HTMLElement).dataset.k!] = el as HTMLElement; });
    for (const k of ['p0', 'p1']) {
      const n = k === 'p0' ? 1 : 2;
      this.els[k].innerHTML = `
        <span class="tag">P${n}</span>
        ${img('icon_p' + n, 'face')}
        <div class="vit"><div class="hp"><b>+</b><span class="pips"></span></div><div class="hearts"></div><div class="buffs"></div></div>
        <div class="wpn"><img class="wicon" alt="" draggable="false"><span class="ammo"></span></div>
        <div class="cash"></div>`;
    }
    const tap = (e: Event) => { e.preventDefault(); e.stopPropagation(); this.h.pause(); };
    this.els.pausebtn.addEventListener('click', tap);
    this.screens.innerHTML = ['title', 'arenas', 'credits', 'how', 'settings', 'pause', 'break', 'results'].map(s => `<div class="screen" data-s="${s}"></div>`).join('');
    this.show('none');
  }

  money(v: number) { return this.channel.currency + Math.round(v).toLocaleString('en-GB'); }
  setHudVisible(on: boolean) { this.hud.style.display = on ? '' : 'none'; }

  // ---------------------------------------------------------------- screens
  show(screen: ScreenId) {
    const sub = (s: ScreenId) => s === 'settings' || s === 'how' || s === 'arenas' || s === 'credits';
    if (sub(screen) && !sub(this.screen)) this.back = this.screen;
    this.screen = screen;
    this.screens.classList.toggle('on', screen !== 'none');
    this.hud.classList.toggle('dim', screen !== 'none');
    this.screens.classList.toggle('solid', screen === 'results' || sub(screen));
    this.screens.querySelectorAll('.screen').forEach(el => el.classList.toggle('on', (el as HTMLElement).dataset.s === screen));
    this.items = [];
    this.focus = 0;
    this.captionEl = null;
    this.screens.classList.toggle('breakmode', screen === 'break');
    if (screen === 'none') return;
    const el = this.screens.querySelector(`[data-s="${screen}"]`) as HTMLElement;
    el.innerHTML = '';
    switch (screen) {
      case 'title': this.buildTitle(el); break;
      case 'arenas': this.buildArenas(el); break;
      case 'credits': this.buildCredits(el); break;
      case 'how': this.buildHow(el); break;
      case 'settings': this.buildSettings(el); break;
      case 'pause': this.buildPause(el); break;
      case 'break': this.buildBreak(el); break;
      case 'results': this.buildResults(el); break;
    }
    this.paintFocus();
  }

  private add(parent: HTMLElement, label: string, act: () => void, opts: { icon?: string; value?: () => string; left?: () => void; right?: () => void; id?: string } = {}): Item {
    const el = document.createElement('div');
    const { value, left, right } = opts;
    el.className = 'item' + (value ? '' : ' only');
    if (opts.id) el.dataset.a = opts.id;
    const render = () => { el.innerHTML = (opts.icon ? icon(opts.icon) : '') + `<span>${label}</span>` + (value ? `<span class="val">‹ ${value()} ›</span>` : ''); };
    render();
    const item: Item = {
      el,
      act: () => { act(); render(); },
      left: left ? () => { left(); render(); } : undefined,
      right: right ? () => { right(); render(); } : undefined,
    };
    const idx = this.items.length;
    el.addEventListener('pointerenter', () => { if (this.focus !== idx) { this.focus = idx; this.paintFocus(); } });
    el.addEventListener('click', e => { e.preventDefault(); this.focus = idx; this.paintFocus(); this.h.sound('select'); item.act(); });
    parent.appendChild(el);
    this.items.push(item);
    return item;
  }

  private list(el: HTMLElement, cls = ''): HTMLElement {
    const d = document.createElement('div');
    d.className = 'items ' + cls;
    el.appendChild(d);
    return d;
  }

  private cycle<T>(arr: T[], cur: T, dir: number): T {
    return arr[(arr.indexOf(cur) + dir + arr.length) % arr.length];
  }

  // Main menu (sheet 12): the Host on the left, the approved logo and the five buttons on the right.
  private buildTitle(el: HTMLElement) {
    el.innerHTML = `<div class="mainmenu">
        <div class="menuhost"><div class="screenbox">${img('host_welcome')}<canvas class="hostfeed"></canvas></div><p class="tagline">${this.channel.presenter.reactions.welcome.caption}</p></div>
        <div class="menuside">${img('logo', 'logo')}<div class="slot"></div></div>
      </div><p class="small"></p>`;
    const l = this.list(el.querySelector('.slot') as HTMLElement, 'menu');
    this.add(l, 'PLAY', () => this.h.start(this.contestants), { icon: 'play', id: 'play' });
    const flip = () => { this.contestants = this.contestants === 1 ? 2 : 1; this.paintFocus(); };
    this.add(l, 'CONTESTANTS', flip, { icon: 'people', value: () => String(this.contestants), left: flip, right: flip, id: 'contestants' });
    this.add(l, 'ARENAS', () => this.show('arenas'), { icon: 'pin', id: 'arenas' });
    this.add(l, 'OPTIONS', () => this.show('settings'), { icon: 'gear', id: 'options' });
    this.add(l, 'CREDITS', () => this.show('credits'), { icon: 'info', id: 'credits' });
    if (ARCADE) this.add(l, 'BACK TO ARCADE', goToArcade, { icon: 'home', id: 'arcade' });
  }

  // The Host's welcome on the main menu: the 2D motion clip made from the approved WELCOME picture
  // (tools/video/host_clip.py), played frame by frame on the menu's screen.
  private clip: HTMLImageElement | null = null;
  private clipFrom = 0;
  private clipFrame = -1;
  /** Length of the Host's welcome clip, in seconds. */
  readonly hostLength = CLIP.frames / CLIP.fps;

  /** Seconds into the Host's welcome clip (0 until it is showing). */
  get hostTime(): number {
    return this.clipFrame < 0 ? 0 : ((performance.now() - this.clipFrom) / 1000) % this.hostLength;
  }

  /** Jump to a moment of the Host's welcome clip (for screenshots and tests). */
  hostSeek(t: number) { this.clipFrom = performance.now() - t * 1000; }

  /** Draws the Host's welcome clip on the main menu's screen. Call every frame. */
  hostClip() {
    if (this.screen !== 'title') return;
    if (!this.clip) { this.clip = new Image(); this.clip.src = clipSheet; }
    const sheet = this.clip;
    const canvas = this.screens.querySelector<HTMLCanvasElement>('[data-s="title"] .hostfeed');
    if (!canvas || !sheet.complete || !sheet.naturalWidth) return;   // the approved still shows until the clip is ready
    if (!canvas.classList.contains('live')) {
      canvas.width = CLIP.w; canvas.height = CLIP.h;
      canvas.classList.add('live');
      this.clipFrom = performance.now(); this.clipFrame = -1;        // every visit to the menu starts at his first line
    }
    const f = Math.floor((((performance.now() - this.clipFrom) / 1000) % this.hostLength) * CLIP.fps) % CLIP.frames;
    if (f === this.clipFrame) return;
    this.clipFrame = f;
    canvas.getContext('2d')!.drawImage(sheet, (f % CLIP.cols) * CLIP.w, Math.floor(f / CLIP.cols) * CLIP.h, CLIP.w, CLIP.h, 0, 0, CLIP.w, CLIP.h);
  }

  /** What the Host is saying on the main menu (the caption under his screen). */
  hostLine(text: string) {
    if (this.screen !== 'title') return;
    const el = this.screens.querySelector('[data-s="title"] .tagline');
    if (!el || el.textContent === text) return;
    el.textContent = text;
    el.classList.remove('say');
    void (el as HTMLElement).offsetWidth;          // restart the little pop
    el.classList.add('say');
  }
  private buildArenas(el: HTMLElement) {
    const ch = this.channel;
    el.innerHTML = `<h3>ARENAS</h3>
      <div class="arenas">
        <div class="arena on"><div class="screenbox">${img('tv_logo')}</div><b>CHANNEL ${String(ch.number).padStart(2, '0')}</b><span>${ch.name}</span><em>ON AIR</em></div>
        <div class="arena off"><div class="screenbox bars"></div><b>MORE CHANNELS</b><span>PLEASE STAND BY</span><em>OFF AIR</em></div>
      </div>`;
    this.add(this.list(el), 'BACK', () => this.show(this.back), { icon: 'back' });
  }

  private buildCredits(el: HTMLElement) {
    el.innerHTML = `<h3>CREDITS</h3>
      <div class="how one">
        <div><h4>CREATIVE DIRECTION, CONCEPT ART AND VISUAL DESIGN</h4>The show's creator, with ChatGPT</div>
        <div><h4>PROGRAMMING, BLENDER AUTOMATION AND ASSET INTEGRATION</h4>Claude</div>
        <div><h4>BUILT WITH</h4>Three.js, TypeScript, Vite, Blender, Web Audio and the Gamepad API</div>
        <div><h4>VERSION</h4>Prototype ${VERSION}. The contestants, the five staff, the Host and his desk, all four weapons, the pick-ups, the hazards and the studio (walls, audience stands, curtain, marquee, lighting truss and set pieces) are built in Blender from the approved sheets. The Host's welcome on the main menu is a 2D motion clip made from the approved WELCOME picture with Higgsfield (Seedance). The floor, bulbs, neon and screens are drawn by the game. The music (four pieces), the sound effects and the Host's voice (48 lines, voice "Sterling") were generated with Higgsfield (ElevenLabs, Mirelo) and cut and levelled for the game; his microphone echo and reverb are made by the game. OPTIONS has SOUND SET for the old synthesised sound and HOST VOICE to keep him quiet.</div>
      </div>`;
    this.add(this.list(el), 'BACK', () => this.show(this.back), { icon: 'back' });
  }

  private buildHow(el: HTMLElement) {
    const ch = this.channel;
    el.innerHTML = `<h3>HOW TO PLAY</h3>
      <div class="how">
        <div><h4>CONTROLLER</h4><b>Left stick</b> move<br><b>Right stick</b> aim and fire<br><b>X, Y, B, RT or RB</b> fire at the nearest<br><b>LT, LB or A</b> dodge<br><b>Menu, View</b> or <b>both sticks clicked</b> pause</div>
        ${XBOX ? '<div><h4>ON AN XBOX</h4>Press <b>A</b> on the game once for sound. Then hold the <b>Menu</b> button and choose <b>Use game controls</b>. Hold <b>View</b> for full screen. Click <b>both sticks</b> to pause.</div>' : ''}
        ${XBOX ? '' : `<div><h4>KEYBOARD + MOUSE</h4><b>WASD</b> move<br><b>Mouse</b> aim, <b>click</b> or <b>F</b> fire<br><b>Arrow keys</b> fire that way<br><b>Space</b> dodge &nbsp; <b>Esc</b> pause</div>
        <div><h4>TOUCH</h4><b>Left thumb</b> move<br><b>Right thumb</b> hold to fire, drag to aim<br><b>DASH</b> button to dodge</div>`}
        ${XBOX ? '<div><h4>TWO PLAYERS</h4>Switch on a second controller, then set <b>CONTESTANTS</b> to 2 on the main menu.</div>' : `<div><h4>TWO PLAYERS</h4>Two controllers, or one controller plus the keyboard.<br>No controller: <b>WASD + mouse</b> and <b>Arrows + IJKL</b> (Right Shift dodges).</div>`}
        <div><h4>THE SHOW</h4>Survive <b>${ch.waves.length} rounds</b>, then face <b>${ch.boss.name}</b>. Your <b>${weaponOf(ch, ch.startWeapon).name}</b> never runs dry and never needs to reload. Pick up the ${ch.weapons.filter(w => w.id !== ch.startWeapon).map(w => `<b>${w.name}</b>`).join(', ')} while the ammo lasts. Dodging makes you untouchable for a moment.</div>
        <div><h4>RATINGS</h4>Keep the action coming to raise the <b>audience rating</b>: it multiplies your winnings up to <b>x5</b>. Fill it for a <b>sponsor drop</b>, and choose a <b>sponsor</b> in every commercial break. Yellow flashing floor means a hazard is about to fire.</div>
      </div>`;
    this.add(this.list(el), 'BACK', () => this.show('settings'), { icon: 'back' });
  }

  private buildSettings(el: HTMLElement) {
    el.innerHTML = `<h3>OPTIONS</h3>`;
    const l = this.list(el, 'long');
    const s = this.settings;
    const diff = (d: number) => { s.difficulty = this.cycle(DIFFS, s.difficulty, d); this.h.settingsChanged(); };
    if (this.back === 'title') this.add(l, 'DIFFICULTY', () => diff(1), { value: () => DIFFICULTY[s.difficulty].label, left: () => diff(-1), right: () => diff(1), id: 'difficulty' });
    const vol = (key: 'sfx' | 'music', d: number) => { s[key] = Math.round(Math.max(0, Math.min(1, s[key] + d)) * 10) / 10; this.h.settingsChanged(); this.h.sound('move'); };
    const volWrap = (key: 'sfx' | 'music') => { s[key] = s[key] >= 1 ? 0 : Math.round((s[key] + 0.1) * 10) / 10; this.h.settingsChanged(); };
    this.add(l, 'SOUND EFFECTS', () => volWrap('sfx'), { value: () => Math.round(s.sfx * 10) + '', left: () => vol('sfx', -0.1), right: () => vol('sfx', 0.1) });
    this.add(l, 'MUSIC', () => volWrap('music'), { value: () => Math.round(s.music * 10) + '', left: () => vol('music', -0.1), right: () => vol('music', 0.1) });
    const rec = () => { s.recorded = !s.recorded; this.h.settingsChanged(); this.h.sound('select'); };
    this.add(l, 'SOUND SET', rec, { value: () => (s.recorded ? 'RECORDED' : 'OLD SYNTH'), left: rec, right: rec, id: 'soundset' });
    const vo = () => { s.voice = !s.voice; this.h.settingsChanged(); this.h.sound('select'); };
    this.add(l, 'HOST VOICE', vo, { value: () => (s.voice ? 'ON' : 'OFF'), left: vo, right: vo, id: 'hostvoice' });
    const q = (d: number) => { s.quality = this.cycle(QUALITY, s.quality, d); this.h.settingsChanged(); };
    this.add(l, 'GRAPHICS', () => q(1), { value: () => s.quality.toUpperCase(), left: () => q(-1), right: () => q(1), id: 'quality' });
    const gl = () => { s.glow = !s.glow; this.h.settingsChanged(); };
    this.add(l, 'NEON GLOW', gl, { value: () => (s.quality === 'low' ? 'OFF (LOW)' : s.glow ? 'ON' : 'OFF'), left: gl, right: gl, id: 'glow' });
    const sh = () => { s.shake = !s.shake; this.h.settingsChanged(); };
    this.add(l, 'SCREEN SHAKE', sh, { value: () => (s.shake ? 'ON' : 'OFF'), left: sh, right: sh });
    const crt = () => { s.crt = !s.crt; this.h.settingsChanged(); };
    this.add(l, 'TV SCAN LINES', crt, { value: () => (s.crt ? 'ON' : 'OFF'), left: crt, right: crt });
    const dpd = () => { s.dpad = !s.dpad; this.h.settingsChanged(); };
    if (!XBOX) this.add(l, 'TOUCH CONTROLS', dpd, { value: () => (s.dpad ? 'D-PAD' : 'JOYSTICK'), left: dpd, right: dpd, id: 'touchcontrols' });
    // not on an Xbox: a controller button may not ask for full screen there (hold the View button instead)
    if (document.fullscreenEnabled && !XBOX) this.add(l, 'FULL SCREEN', () => this.h.fullscreen());
    this.add(l, 'HOW TO PLAY', () => this.show('how'), { icon: 'info', id: 'how' });
    this.add(l, 'BACK', () => this.show(this.back), { icon: 'back' });
  }

  private buildPause(el: HTMLElement) {
    el.innerHTML = `<h3 class="paused"><i class="pauseico"><b></b><b></b></i>PAUSED</h3>`;
    const l = this.list(el, 'menu');
    this.add(l, 'RESUME', () => this.h.resume(), { icon: 'play', id: 'resume' });
    this.add(l, 'RESTART ROUND', () => this.h.restartRound(), { icon: 'redo', id: 'restartRound' });
    this.add(l, 'OPTIONS', () => this.show('settings'), { icon: 'gear', id: 'options' });
    this.add(l, 'QUIT TO MENU', () => this.h.quit(), { icon: 'exit', id: 'quit' });
    if (ARCADE) this.add(l, 'BACK TO ARCADE', goToArcade, { icon: 'home', id: 'arcade' });
  }

  /** Sets up the next commercial break: the adverts on offer and what the Host has to say. */
  setBreak(offers: Offer[], taunt: Taunt) { this.offers = offers; this.taunt = taunt; }

  // The commercial break (sheet 07): the Host on the big set telling everyone to
  // stay tuned, and three sponsors' adverts, each with the reward it is giving away.
  private buildBreak(el: HTMLElement) {
    const ch = this.channel;
    el.innerHTML = `
      <div class="breakhead"><div class="tv mini"><div class="tube">${img('tv_logo')}</div></div><div><h3>COMMERCIAL BREAK</h3><p class="backsoon">WE'LL BE RIGHT BACK...</p></div><div class="tv mini"><div class="tube">${img('tv_rightback')}</div></div></div>
      <div class="tvwall">
        <div class="hostcol">
          <div class="tv big"><div class="tube">${img(ch.presenter.breakArt)}</div><div class="tvfoot"><span>${ch.presenter.name} · LIVE</span><i></i><i></i></div></div>
          <div class="caption"><b>${ch.presenter.name}</b><span></span></div>
        </div>
        <div class="adcol">
          <p class="pick">CHOOSE YOUR SPONSOR</p>
          <div class="cards"></div>
        </div>
      </div>`;
    this.captionEl = el.querySelector('.caption span');
    this.breakT = 0; this.typed = -1;
    const cards = el.querySelector('.cards') as HTMLElement;
    this.offers.forEach((o, i) => {
      const ad = ch.adverts.find(x => x.id === o.advert) || ch.adverts[0];
      const rw = ch.rewards.find(x => x.id === o.reward) || ch.rewards[0];
      const c = document.createElement('div');
      c.className = `card tv ad c${i}`;
      c.dataset.a = 'offer' + i;
      c.style.animationDelay = `${0.12 + i * 0.09}s`;
      c.innerHTML = `<div class="tube">${img(ad.art)}</div>
        <div class="sponsor">${ad.sponsor}</div><div class="slogan">${ad.slogan}</div>
        <div class="reward">${img(REWARD_ICON[o.reward], 'ricon')}<div><b>${rw.title}</b><span>${rw.desc}</span></div></div>`;
      const item: Item = { el: c, act: () => this.h.offer(i) };
      c.addEventListener('pointerenter', () => { this.focus = i; this.paintFocus(); });
      c.addEventListener('click', e => { e.preventDefault(); this.h.sound('select'); item.act(); });
      cards.appendChild(c);
      this.items.push(item);
    });
    this.focus = Math.min(1, this.offers.length - 1);
    this.h.sound('tvOn');
    this.tick(0);
  }

  /** Types out the Host's line during the commercial break. Call every frame. */
  tick(dt: number) {
    if (this.screen !== 'break' || !this.captionEl) return;
    this.breakT += dt;
    const full = this.taunt.text;
    const n = Math.max(0, Math.min(full.length, Math.floor((this.breakT - 0.75) * 30)));
    if (n !== this.typed) {
      this.typed = n;
      this.captionEl.textContent = n > 0 ? full.slice(0, n) + (n < full.length ? '▌' : '') : '';
      if (n > 0 && n < full.length && n % 3 === 0 && full[n - 1] !== ' ') this.h.sound('babble');
    }
  }

  setResults(r: Results, best: number, isBest: boolean, canRetry: boolean) { this.results = { r, best, isBest, canRetry }; }

  // A WINNER! or the GAME OVER television (sheet 12), with the show's numbers underneath.
  private buildResults(el: HTMLElement) {
    if (!this.results) return;
    const { r, best, isBest, canRetry } = this.results;
    const pr = this.channel.presenter.reactions;
    const stat = (i: number) => {
      const p = r.players[i];
      return `<div class="stat p${i + 1}"><h4>CONTESTANT ${i + 1}</h4>Winnings <b>${this.money(p.winnings)}</b><br>Knockouts <b>${p.kills}</b><br>Accuracy <b>${Math.round(p.accuracy * 100)}%</b><br>Lives lost <b>${p.deaths}</b></div>`;
    };
    const t = Math.round(r.time);
    el.innerHTML = `
      <div class="endtop ${r.victory ? 'win' : 'lose'}">
        <div class="tv big"><div class="tube">${img(r.victory ? pr.winner.art : pr.gameover.art)}${r.victory ? '' : '<div class="glitch" data-t="GAME OVER">GAME<br>OVER</div>'}</div><div class="tvfoot"><span>${this.channel.name}</span><i></i><i></i></div></div>
        <div class="endside">
          <h3>${r.victory ? pr.winner.caption : pr.gameover.caption}</h3>
          <div class="gradeRow"><div class="grade">${r.grade}</div><div><div class="total">${this.money(r.total)}</div><div class="best">${isBest ? 'A NEW STUDIO RECORD!' : 'Studio record: ' + this.money(best)}</div></div></div>
        </div>
      </div>
      <div class="stats">${r.players.map((_, i) => stat(i)).join('')}
        <div class="stat show"><h4>THE SHOW</h4>Peak rating <b>${Math.round(r.peakRatings)}%</b><br>Average rating <b>${Math.round(r.avgRatings)}%</b><br>Best streak <b>${r.bestCombo}</b><br>Air time <b>${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</b></div>
      </div>`;
    const l = this.list(el, 'row');
    if (r.victory) this.add(l, 'PLAY AGAIN', () => this.h.restart(), { icon: 'redo', id: 'again' });
    else {
      if (canRetry) this.add(l, 'TRY AGAIN', () => this.h.restartRound(), { icon: 'redo', id: 'retry' });
      this.add(l, 'NEW SHOW', () => this.h.restart(), { icon: 'play', id: 'again' });
    }
    this.add(l, 'QUIT TO MENU', () => this.h.quit(), { icon: 'exit', id: 'quit' });
  }

  private paintFocus() {
    this.items.forEach((it, i) => it.el.classList.toggle('focus', i === this.focus));
    if (this.screen === 'title') {
      const el = this.screens.querySelector('[data-s="title"] .small');
      if (el) {
        const d = this.h.devices(this.contestants);
        el.textContent = (this.contestants === 2 ? `P1: ${d[0]}  ·  P2: ${d[1]}` : `Controls: ${d[0]}`) + `  ·  Prototype ${VERSION}: characters, weapons and studio built in Blender from the approved sheets`;
      }
    }
    const it = this.items[this.focus];
    if (it && it.el.scrollIntoView) it.el.scrollIntoView({ block: 'nearest' });
  }

  /** Controller / keyboard navigation. */
  navigate(m: MenuInput) {
    if (this.screen === 'none' || !this.items.length) return;
    const horizontal = this.screen === 'break' || this.screen === 'results';
    const step = horizontal ? (m.dx || m.dy) : m.dy;
    if (step) {
      this.focus = (this.focus + step + this.items.length) % this.items.length;
      this.paintFocus();
      this.h.sound('move');
    }
    const it = this.items[this.focus];
    if (!horizontal && m.dx) {
      if (m.dx < 0 && it.left) it.left(); else if (m.dx > 0 && it.right) it.right();
    }
    if (m.confirm) { this.h.sound('select'); it.act(); }
    else if (m.back) {
      if (this.screen === 'how') { this.h.sound('back'); this.show('settings'); }
      else if (this.screen === 'settings' || this.screen === 'arenas' || this.screen === 'credits') { this.h.sound('back'); this.show(this.back); }
      else if (this.screen === 'pause') this.h.resume();
    }
  }

  // ---------------------------------------------------------------- HUD
  private set(key: string, value: string, apply: (v: string) => void) {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    apply(value);
  }

  /**
   * On-screen announcements, in the styles of sheet 12: 'round' is the bulb
   * marquee with chevrons, 'boss' the red BOSS ALERT card, 'break' the
   * commercial-break card; 'small' is a mid-action call-out that must not hide the fight.
   */
  announce(text: string, sub = '', style: BannerStyle = 'title') {
    const b = this.els.banner;
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    b.className = 'banner ' + style;
    if (style === 'round') b.innerHTML = `<div class="marq"><span class="chev">›››</span><h2>${esc(text)}</h2><span class="chev">‹‹‹</span></div><p>${esc(sub)}</p>`;
    else if (style === 'boss') b.innerHTML = `<h2>${esc(text)}</h2><p>${esc(sub)}</p>`;
    else if (style === 'break') b.innerHTML = `<div class="tv"><div class="tube">${img('tv_break')}</div></div><div><h2>${esc(text)}</h2><p>${esc(sub)}</p></div>`;
    else b.innerHTML = `<h2>${esc(text)}</h2><p>${esc(sub)}</p>`;
    void b.offsetWidth;
    b.classList.add('on');
  }

  flashHurt() {
    const el = this.els.hurt;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
  }

  bumpMultiplier() {
    const el = this.els.mult;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }

  resetHud() { this.cache = {}; this.els.banner.classList.remove('on'); }

  updateHud(world: World, hint: string) {
    const ch = world.channel;
    for (let i = 0; i < 2; i++) {
      const el = this.els['p' + i];
      const p = world.players[i];
      this.set('vis' + i, p ? '1' : '0', v => { el.style.display = v === '1' ? '' : 'none'; });
      if (!p) continue;
      this.set('out' + i, p.out ? '1' : '0', v => el.classList.toggle('out', v === '1'));
      this.set('hp' + i, p.hp + '/' + p.maxHp, () => {
        // two segments per point of health, as on the approved panel
        let s = '';
        for (let k = 0; k < p.maxHp * 2; k++) s += `<i class="${k < p.hp * 2 ? '' : 'off'}"></i>`;
        const pips = el.querySelector('.pips')!;
        pips.innerHTML = s;
        el.querySelector('.hp')!.classList.toggle('low', p.hp <= 1 && !p.out);
      });
      this.set('lives' + i, p.out ? 'OUT' : String(p.lives), () => {
        el.querySelector('.hearts')!.innerHTML = p.out ? '<em>OUT</em>' : p.lives > 5 ? `${HEART}<em>x${p.lives}</em>` : HEART.repeat(Math.max(0, p.lives));
      });
      this.set('cash' + i, world.money(p.winnings), v => { el.querySelector('.cash')!.textContent = v; });
      this.set('weapon' + i, p.weapon, v => {
        const im = el.querySelector('.wicon') as HTMLImageElement;
        im.src = ART['wpn_' + v] || '';
        im.title = weaponOf(ch, v).name;
      });
      // a weapon with no magazine (the starting rifle) just shows that it never runs out
      const ammo = p.reloadT > 0 ? 'RELOAD' : p.clip === Infinity ? '∞' : `${p.clip} / ${p.reserve === Infinity ? '∞' : p.reserve}`;
      this.set('ammo' + i, ammo, v => { const a = el.querySelector('.ammo') as HTMLElement; a.textContent = v; a.classList.toggle('re', v === 'RELOAD'); });
      const buffs = (p.shieldT > 0 ? 'SHIELD ' + Math.ceil(p.shieldT) + '  ' : '') + (p.speedT > 0 ? 'SPEED ' + Math.ceil(p.speedT) + '  ' : world.roundSpeed ? 'SPEED  ' : '')
        + (p.rapidT > 0 ? 'RAPID FIRE ' + Math.ceil(p.rapidT) + '  ' : '') + (p.damageT > 0 ? 'ENERGY ROUNDS ' + Math.ceil(p.damageT) : '');
      this.set('buffs' + i, buffs, v => { el.querySelector('.buffs')!.textContent = v; });
    }
    const lit = Math.round((world.ratings / 100) * SEGMENTS);
    this.set('segs', String(lit), () => { const c = this.els.segs.children; for (let i = 0; i < c.length; i++) c[i].classList.toggle('on', i < lit); });
    this.set('pct', Math.round(world.ratings) + '%', v => { this.els.pct.textContent = v; });
    this.set('mult', 'x' + world.multiplier, v => { this.els.mult.textContent = v; });
    this.set('total', world.money(world.players.reduce((s, p) => s + p.winnings, 0)), v => { this.els.total.textContent = v; });
    const n = ch.waves.length;
    const round = world.wave < n ? `ROUND ${world.wave + 1} OF ${n}` : 'FINAL ROUND';
    this.set('round', round, v => { this.els.round.textContent = v; });
    const boss = world.boss;
    this.set('bossOn', boss && !boss.dead ? '1' : '0', v => this.els.bossbar.classList.toggle('on', v === '1'));
    if (boss) {
      this.set('bossname', ch.boss.name, v => { this.els.bossname.textContent = v; });
      this.set('bosshp', (boss.hp / boss.maxHp).toFixed(3), v => { this.els.bosshp.style.width = (Number(v) * 100).toFixed(1) + '%'; });
      this.set('bossStage', String(boss.stage), v => { this.els.bossbar.dataset.stage = v; });
    }
    let resp = '';
    for (const p of world.players) {
      if (!p.alive && !p.out) resp += `P${p.id + 1} BACK IN ${Math.ceil(p.respawnT)}   `;
      else if (p.out && world.numPlayers > 1 && world.phase !== 'gameover') resp += `P${p.id + 1} RETURNS NEXT ROUND   `;
    }
    this.set('respawn', resp, v => { this.els.respawn.textContent = v; });
    this.set('hint', hint, v => { this.els.hint.textContent = v; });
  }
}
