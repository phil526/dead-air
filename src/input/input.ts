// Keyboard + mouse, gamepads and touch sticks, merged into per-contestant inputs.
import type { PlayerInput } from '../sim/types';
import type { World } from '../sim/world';
import { XBOX } from '../platform';

export interface MenuInput { dx: number; dy: number; confirm: boolean; back: boolean; pause: boolean }

const DEAD = 0.24;
const stick = (x: number, y: number): [number, number] => {
  const l = Math.hypot(x, y);
  if (l < DEAD) return [0, 0];
  const k = Math.min(1, (l - DEAD) / (0.92 - DEAD)) / l;
  return [x * k, y * k];
};
const blank = (): PlayerInput => ({ mx: 0, mz: 0, ax: 0, az: 0, fire: false, dash: false });

interface TouchStick { id: number; ox: number; oy: number; x: number; y: number; el: HTMLElement; knob: HTMLElement }

export class Input {
  private keys = new Set<string>();
  private mouseX = 0; private mouseY = 0; private mouseDown = false; private mouseActive = false;
  private menu: MenuInput = { dx: 0, dy: 0, confirm: false, back: false, pause: false };
  private padPrev: Record<number, { x: number; y: number; a: boolean; b: boolean; start: boolean; t: number }> = {};
  private moveStick: TouchStick | null = null;
  private aimStick: TouchStick | null = null;
  private touchDash = false;
  /** True once the player has touched the screen: shows the on-screen controls. */
  touchUsed = false;
  /** True on phones and tablets. */
  touchDevice = false;
  private axisSeen: Record<number, boolean[]> = {};
  /** True when the last input came from a gamepad (used for on-screen hints). A console only has a gamepad. */
  padUsed = XBOX;
  /** When the mouse pointer last moved (on an Xbox the controller moves it until "game controls" are chosen). */
  private mouseMovedAt = -1e9;
  screenToGround: (x: number, y: number) => { x: number; z: number } | null = () => null;

  constructor(private canvas: HTMLElement, private touchLayer: HTMLElement) {
    window.addEventListener('keydown', e => {
      // Some Xbox browsers send the controller as keys named GamepadA, GamepadDPadUp and so on. They are
      // kept from the browser (B would go "back"), and drive the menus when the page sees no controller.
      if (e.key && e.key.startsWith('Gamepad')) {
        e.preventDefault();
        if (e.repeat || this.pads().length) return;
        switch (e.key) {
          case 'GamepadDPadUp': case 'GamepadLeftThumbstickUp': this.menu.dy = -1; break;
          case 'GamepadDPadDown': case 'GamepadLeftThumbstickDown': this.menu.dy = 1; break;
          case 'GamepadDPadLeft': case 'GamepadLeftThumbstickLeft': this.menu.dx = -1; break;
          case 'GamepadDPadRight': case 'GamepadLeftThumbstickRight': this.menu.dx = 1; break;
          case 'GamepadA': this.menu.confirm = true; break;
          case 'GamepadB': this.menu.back = true; break;
          case 'GamepadMenu': case 'GamepadView': this.menu.pause = true; break;
        }
        return;
      }
      if (e.repeat) { if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); return; }
      this.keys.add(e.code);
      switch (e.code) {
        case 'ArrowUp': case 'KeyW': this.menu.dy = -1; break;
        case 'ArrowDown': case 'KeyS': this.menu.dy = 1; break;
        case 'ArrowLeft': case 'KeyA': this.menu.dx = -1; break;
        case 'ArrowRight': case 'KeyD': this.menu.dx = 1; break;
        case 'Enter': case 'Space': this.menu.confirm = true; break;
        case 'Escape': this.menu.back = true; this.menu.pause = true; break;
        case 'KeyP': this.menu.pause = true; break;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouseDown = false; });
    window.addEventListener('mousemove', e => { this.mouseX = e.clientX; this.mouseY = e.clientY; this.mouseActive = true; this.mouseMovedAt = performance.now(); });
    canvas.addEventListener('mousedown', e => { if (e.button === 0) { this.mouseDown = true; this.mouseActive = true; this.mouseX = e.clientX; this.mouseY = e.clientY; } });
    window.addEventListener('mouseup', e => { if (e.button === 0) this.mouseDown = false; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    this.initTouch();
  }

  // ---------------------------------------------------------------- touch
  private makeStick(cls: string, label: string): { el: HTMLElement; knob: HTMLElement } {
    const el = document.createElement('div');
    el.className = 'tstick ' + cls;
    const knob = document.createElement('div');
    knob.className = 'tknob';
    el.appendChild(knob);
    const tag = document.createElement('span');
    tag.className = 'tlabel';
    tag.textContent = label;
    el.appendChild(tag);
    this.touchLayer.appendChild(el);
    return { el, knob };
  }

  /** Touch movement: false = the floating MOVE stick, true = a fixed see-through D-pad (OPTIONS > TOUCH CONTROLS). */
  dpad = false;
  private dpadEl: HTMLElement | null = null;
  setDpad(on: boolean) { this.dpad = on; this.touchLayer.classList.toggle('dp', on); }
  /** The D-pad's 8 directions from where the thumb is, relative to its centre. */
  private dpadDir(s: TouchStick): [number, number] {
    const dx = s.x - s.ox, dy = s.y - s.oy;
    if (Math.hypot(dx, dy) < (this.dpadEl?.offsetWidth || 160) * 0.12) return [0, 0];
    const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
    return [Math.round(Math.cos(a)), Math.round(Math.sin(a))];
  }

  private initTouch() {
    const layer = this.touchLayer;
    const mv = this.makeStick('move', 'MOVE'), am = this.makeStick('aim', 'FIRE');
    const dp = document.createElement('div');
    dp.className = 'tdpad';
    dp.innerHTML = '<b></b><i class="u"></i><i class="r"></i><i class="d"></i><i class="l"></i>';
    layer.appendChild(dp); this.dpadEl = dp;
    const arms = Array.from(dp.querySelectorAll('i')) as HTMLElement[];
    const showArms = (x: number, y: number) => { for (const a of arms) a.classList.toggle('on', (a.className.startsWith('u') && y < 0) || (a.className.startsWith('d') && y > 0) || (a.className.startsWith('l') && x < 0) || (a.className.startsWith('r') && x > 0)); };
    // On a phone or tablet the sticks are on screen before the first touch.
    this.touchDevice = !XBOX && (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
    if (this.touchDevice) layer.classList.add('used');
    const dashBtn = document.createElement('div');
    dashBtn.className = 'tdash';
    dashBtn.textContent = 'DASH';
    layer.appendChild(dashBtn);
    const R = 56;
    const place = (s: TouchStick) => {
      if (s.el === dp) { const [x, y] = this.dpadDir(s); showArms(x, y); return; }
      let dx = s.x - s.ox, dy = s.y - s.oy;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx = (dx / l) * R; dy = (dy / l) * R; }
      s.el.style.left = s.ox + 'px'; s.el.style.top = s.oy + 'px';
      s.el.classList.add('on');
      s.knob.style.transform = `translate(${dx}px,${dy}px)`;
    };
    const release = (s: TouchStick) => {
      if (s.el === dp) { showArms(0, 0); return; }
     s.el.classList.remove('on'); s.el.style.left = ''; s.el.style.top = ''; s.knob.style.transform = ''; };
    layer.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return;
      this.touchUsed = true; this.mouseActive = false; this.padUsed = false;
      layer.classList.add('used');
      if (e.target === dashBtn) { this.touchDash = true; e.preventDefault(); return; }
      const left = e.clientX < window.innerWidth / 2;
      if (left && !this.moveStick && this.dpad) { const r = dp.getBoundingClientRect(); this.moveStick = { id: e.pointerId, ox: r.left + r.width / 2, oy: r.top + r.height / 2, x: e.clientX, y: e.clientY, el: dp, knob: dp }; place(this.moveStick); }
      else if (left && !this.moveStick) { this.moveStick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, ...mv }; place(this.moveStick); }
      else if (!left && !this.aimStick) { this.aimStick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, ...am }; place(this.aimStick); }
      e.preventDefault();
    });
    layer.addEventListener('pointermove', e => {
      for (const s of [this.moveStick, this.aimStick]) {
        if (s && s.id === e.pointerId) { s.x = e.clientX; s.y = e.clientY; place(s); }
      }
    });
    const up = (e: PointerEvent) => {
      if (e.target === dashBtn) this.touchDash = false;
      if (this.moveStick && this.moveStick.id === e.pointerId) { release(this.moveStick); this.moveStick = null; }
      if (this.aimStick && this.aimStick.id === e.pointerId) { release(this.aimStick); this.aimStick = null; }
    };
    layer.addEventListener('pointerup', up);
    layer.addEventListener('pointercancel', up);
    layer.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  }

  private touchVec(s: TouchStick | null): [number, number] {
    if (!s) return [0, 0];
    if (s.el === this.dpadEl) { const [x, y] = this.dpadDir(s); const n = Math.hypot(x, y) || 1; return [x / n, y / n]; }
    const R = 56;
    const dx = (s.x - s.ox) / R, dy = (s.y - s.oy) / R;
    const l = Math.hypot(dx, dy);
    if (l < 0.18) return [0, 0];
    return l > 1 ? [dx / l, dy / l] : [dx, dy];
  }

  // ---------------------------------------------------------------- pads
  /** True while the pointer has moved in the last few seconds. */
  get pointerMoving(): boolean { return performance.now() - this.mouseMovedAt < 4000; }

  pads(): Gamepad[] {
    const list = navigator.getGamepads ? ((globalThis as typeof globalThis & { TrocaderoPad?: { read(): ReturnType<Navigator['getGamepads']> } }).TrocaderoPad?.read() ?? navigator.getGamepads()) : [];
    const out: Gamepad[] = [];
    for (const p of list) if (p && p.connected && p.axes.length >= 2 && p.buttons.length >= 4) out.push(p);
    return out;
  }

  /** Unit vector from a contestant to the nearest target, or [0, 0] when the floor is empty. */
  private autoAim(world: World, id: number): [number, number] {
    const p = world.players[id];
    if (!p) return [0, 0];
    let best = Infinity, bx = 0, bz = 0;
    const see = (x: number, z: number, r: number) => {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) - r;
      if (d < best && Math.hypot(dx, dz) > 0.05) { best = d; bx = dx; bz = dz; }
    };
    for (const e of world.enemies) if (!e.dead) see(e.x, e.z, e.radius);
    const b = world.boss;
    if (b && !b.dead) see(b.x, b.z, b.radius);
    const l = Math.hypot(bx, bz);
    return l > 0 ? [bx / l, bz / l] : [0, 0];
  }

  /** A fire button with no aim direction shoots at the nearest target. */
  private assist(world: World, id: number, inp: PlayerInput) {
    if (!inp.fire || Math.hypot(inp.ax, inp.az) > 0.3) return;
    const [ax, az] = this.autoAim(world, id);
    inp.ax = ax; inp.az = az;
  }

  private padInput(p: Gamepad, world: World, id: number): PlayerInput {
    const inp = blank();
    const [lx, ly] = stick(p.axes[0] || 0, p.axes[1] || 0);
    // Some PC pads report a trigger on a stick axis, resting at -1: an axis
    // only counts once it has been seen near the middle.
    const seen = this.axisSeen[p.index] || (this.axisSeen[p.index] = []);
    const axis = (i: number) => {
      const val = p.axes[i] || 0;
      if (Math.abs(val) < 0.2) seen[i] = true;
      return p.mapping === 'standard' || seen[i] ? val : 0;
    };
    const [rx, ry] = stick(axis(2), axis(3));
    const btn = (i: number) => !!p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.35);
    inp.mx = lx; inp.mz = ly;
    // D-pad also moves
    if (p.mapping === 'standard') {
      if (btn(14)) inp.mx = -1; if (btn(15)) inp.mx = 1; if (btn(12)) inp.mz = -1; if (btn(13)) inp.mz = 1;
    }
    inp.ax = rx; inp.az = ry;
    const aiming = Math.hypot(rx, ry) > 0.3;
    inp.fire = aiming || btn(7) || btn(5) || btn(2) || btn(3);
    inp.dash = btn(6) || btn(4) || btn(0) || btn(1);
    this.assist(world, id, inp);
    if (aiming || inp.fire || inp.dash || Math.hypot(lx, ly) > 0.3) { this.padUsed = true; this.mouseActive = false; }
    return inp;
  }

  private pollPadMenu() {
    const now = performance.now();
    for (const p of this.pads()) {
      const prev = this.padPrev[p.index] || (this.padPrev[p.index] = { x: 0, y: 0, a: false, b: false, start: false, t: 0 });
      const btn = (i: number) => !!p.buttons[i] && p.buttons[i].pressed;
      let x = Math.abs(p.axes[0]) > 0.55 ? Math.sign(p.axes[0]) : 0;
      let y = Math.abs(p.axes[1]) > 0.55 ? Math.sign(p.axes[1]) : 0;
      if (p.mapping === 'standard') {
        if (btn(14)) x = -1; if (btn(15)) x = 1; if (btn(12)) y = -1; if (btn(13)) y = 1;
      }
      if ((x !== prev.x || y !== prev.y) || ((x || y) && now - prev.t > 260)) {
        if (x !== prev.x || now - prev.t > 260) this.menu.dx = x || this.menu.dx;
        if (y !== prev.y || now - prev.t > 260) this.menu.dy = y || this.menu.dy;
        prev.t = now;
      }
      prev.x = x; prev.y = y;
      // Pause: Menu, View, or both sticks clicked together (the Xbox browser keeps a held Menu or View
      // press for itself, so the sticks are the one that always reaches the game there).
      const a = btn(0), b = btn(1), start = btn(9) || btn(8) || (btn(10) && btn(11));
      if (a && !prev.a) { this.menu.confirm = true; this.padUsed = true; }
      if (b && !prev.b) this.menu.back = true;
      if (start && !prev.start) this.menu.pause = true;
      prev.a = a; prev.b = b; prev.start = start;
    }
  }

  /** Menu actions since the last call (edge-triggered). */
  takeMenu(): MenuInput {
    this.pollPadMenu();
    const m = this.menu;
    this.menu = { dx: 0, dy: 0, confirm: false, back: false, pause: false };
    return m;
  }

  // ---------------------------------------------------------------- game
  private keyboard(world: World, id: number, scheme: 'solo' | 'left' | 'right'): PlayerInput {
    const k = this.keys, inp = blank();
    const has = (c: string) => k.has(c);
    if (scheme === 'right') {
      inp.mx = (has('ArrowRight') ? 1 : 0) - (has('ArrowLeft') ? 1 : 0);
      inp.mz = (has('ArrowDown') ? 1 : 0) - (has('ArrowUp') ? 1 : 0);
      inp.ax = (has('KeyL') ? 1 : 0) - (has('KeyJ') ? 1 : 0);
      inp.az = (has('KeyK') ? 1 : 0) - (has('KeyI') ? 1 : 0);
      inp.fire = inp.ax !== 0 || inp.az !== 0;
      inp.dash = has('ShiftRight') || has('Enter') || has('Slash');
      return inp;
    }
    inp.mx = (has('KeyD') ? 1 : 0) - (has('KeyA') ? 1 : 0);
    inp.mz = (has('KeyS') ? 1 : 0) - (has('KeyW') ? 1 : 0);
    inp.dash = has('Space') || has('ShiftLeft');
    let key = has('KeyF') || has('KeyE') || has('ControlLeft');
    if (scheme === 'solo') {
      const ax = (has('ArrowRight') ? 1 : 0) - (has('ArrowLeft') ? 1 : 0);
      const az = (has('ArrowDown') ? 1 : 0) - (has('ArrowUp') ? 1 : 0);
      if (ax || az) { inp.ax = ax; inp.az = az; inp.fire = true; this.mouseActive = false; return inp; }
      inp.dash = inp.dash || has('ShiftRight');
      key = key || has('KeyJ') || has('Enter') || has('ControlRight');
    }
    const p = world.players[id];
    if (this.mouseActive && p) {
      const g = this.screenToGround(this.mouseX, this.mouseY);
      if (g) {
        const dx = g.x - p.x, dz = g.z - p.z, l = Math.hypot(dx, dz);
        if (l > 0.2) { inp.ax = dx / l; inp.az = dz / l; }
      }
      inp.fire = this.mouseDown;
    }
    if (key) {
      // the fire key shoots at the pointer when the mouse is in use, else at the nearest target
      if (!this.mouseActive) { inp.ax = 0; inp.az = 0; }
      inp.fire = true;
      this.assist(world, id, inp);
    }
    return inp;
  }

  private merge(a: PlayerInput, b: PlayerInput): PlayerInput {
    const out = blank();
    const am = Math.hypot(a.mx, a.mz), bm = Math.hypot(b.mx, b.mz);
    if (am >= bm) { out.mx = a.mx; out.mz = a.mz; } else { out.mx = b.mx; out.mz = b.mz; }
    // an input that is actually firing wins the aim
    const pick = b.fire && !a.fire ? b : a.fire && !b.fire ? a : Math.hypot(b.ax, b.az) > Math.hypot(a.ax, a.az) ? b : a;
    out.ax = pick.ax; out.az = pick.az;
    out.fire = a.fire || b.fire;
    out.dash = a.dash || b.dash;
    return out;
  }

  private touch(world: World, id: number): PlayerInput {
    const inp = blank();
    const [mx, mz] = this.touchVec(this.moveStick);
    const [ax, az] = this.touchVec(this.aimStick);
    inp.mx = mx; inp.mz = mz; inp.ax = ax; inp.az = az;
    // Holding the right thumb down fires; dragging it aims.
    inp.fire = !!this.aimStick;
    inp.dash = this.touchDash;
    this.assist(world, id, inp);
    return inp;
  }

  /** Which device drives each contestant, for the on-screen labels. */
  describe(numPlayers: number): string[] {
    const n = this.pads().length;
    if (numPlayers === 1) return [XBOX ? 'Controller' : n ? 'Controller or keyboard' : this.touchUsed ? 'Touch' : 'Keyboard + mouse'];
    if (n >= 2 || XBOX) return ['Controller 1', 'Controller 2'];
    if (n === 1) return ['Keyboard + mouse', 'Controller'];
    return ['WASD + mouse', 'Arrows + IJKL'];
  }

  poll(world: World): PlayerInput[] {
    const pads = this.pads();
    const n = world.numPlayers;
    if (n === 1) {
      let inp = this.merge(this.keyboard(world, 0, 'solo'), this.touch(world, 0));
      for (const p of pads) inp = this.merge(inp, this.padInput(p, world, 0));
      return [inp];
    }
    if (pads.length >= 2) {
      return [this.merge(this.merge(this.keyboard(world, 0, 'left'), this.touch(world, 0)), this.padInput(pads[0], world, 0)), this.padInput(pads[1], world, 1)];
    }
    if (pads.length === 1) return [this.merge(this.keyboard(world, 0, 'left'), this.touch(world, 0)), this.padInput(pads[0], world, 1)];
    return [this.merge(this.keyboard(world, 0, 'left'), this.touch(world, 0)), this.keyboard(world, 1, 'right')];
  }
}
