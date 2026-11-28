// Sound and music.
// Recorded sounds (assets/audio/*.mp3, see ./samples) are played where they exist. Every sound and
// every piece of music also has a synthesised version made here with the Web Audio API, which is
// what plays while a recording is still being decoded, if there is none, or when the player picks
// the old sounds in the options (useRecorded).
import type { GameEvent } from '../sim/types';
import { LEVEL, LOOP, SAMPLES, TAKES, decodeSample, leadIn } from './samples';
import { CHIME_LEVEL, CHIME_RATE, menuChime, menuTick } from './chimes';

export type MusicMode = 'none' | 'menu' | 'show' | 'boss' | 'break';

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

/** A quarter of a second of silence as a WAV file, for the looping <audio> that keeps older iPads' sound on. */
function silentWav(): string {
  const n = 2000, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
  const put = (at: number, text: string) => { for (let i = 0; i < text.length; i++) b[at + i] = text.charCodeAt(i); };
  put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); put(36, 'data'); v.setUint32(40, n, true);
  b.fill(128, 44);
  let text = '';
  for (let i = 0; i < b.length; i++) text += String.fromCharCode(b[i]);
  return 'data:audio/wav;base64,' + btoa(text);
}

/** The shortest time, in milliseconds, between two plays of the same sound. */
const GAP: Record<string, number> = { energy: 45, rifle: 45, showgun: 60, launcher: 80, buzzsaw: 70, reload: 150, reloaded: 150, warn: 220, thud: 90, hit: 35, pop: 30, explosion: 60, enemyShoot: 70, cash: 50, dash: 80, zap: 120, flame: 200, saw: 150, move: 40, babble: 60 };
/** Sounds heard many times a second: each play is pitched a little differently. */
const VARIED = new Set(['energy', 'rifle', 'showgun', 'launcher', 'buzzsaw', 'hit', 'pop', 'enemyShoot', 'cash', 'dash', 'babble', 'thud']);
/** Seconds a piece of recorded music takes to fade out when the music changes. */
const FADE = 0.5;
/** Decoded music is big (a minute of stereo is about 20 MB): only this many pieces are kept. */
const MUSIC_KEPT = 2;

/**
 * The Host's voice (assets/audio/vo_*.mp3, script in tools/audio/voice.json). What he says is a
 * group of takes ("vo_win" has vo_win_1..4); how much a line matters decides what happens when he
 * is already talking: chatter is dropped, a line that matters waits its turn, an urgent one cuts in.
 */
export type HostLine = 'intro' | 'round' | 'combo' | 'up' | 'down' | 'hit' | 'die' | 'prize' | 'toy' | 'power' | 'energy' | 'hazard' | 'win' | 'break' | 'boss' | 'stage' | 'defeat' | 'victory' | 'over';
const CHATTER = 0, MATTERS = 1, URGENT = 2;
/** Seconds of quiet after a line before he makes small talk again. */
const VOICE_REST = 3.5;
/** How far the music drops while he talks (it comes back when he stops). */
const DUCK = 0.5;

/** A piece of recorded music that is playing: every copy of it runs through `gain`. */
interface Track { mode: MusicMode; gain: GainNode; copies: AudioBufferSourceNode[]; loopAt: number; period: number; buffer: AudioBuffer; starts: number[] }

export class GameAudio {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private last: Record<string, number> = {};
  private mode: MusicMode = 'none';
  private wantMode: MusicMode = 'none';
  private step = 0;
  private nextT = 0;
  private timer = 0;
  sfxVol = 0.8;
  musicVol = 0.5;
  /** 0..100: the lead part joins in when the audience is excited. */
  ratings = 0;
  /** Decoded recordings by name ("rifle", "crowd_cheer", "music_show"); a sound can have several takes. */
  private recorded: Record<string, AudioBuffer[]> = {};
  /** Seconds of decoder silence to skip at the front of each take. */
  private lead: Record<string, number[]> = {};
  private decoding = new Set<string>();
  private track: Track | null = null;
  /** Music names in the order they were last wanted, newest last. */
  private musicUsed: string[] = [];
  /** Off: every sound and all the music is the synthesised kind, as if there were no recordings. */
  useRecorded = true;
  /** Off: the Host keeps quiet (his lines still show as text). */
  voiceOn = true;
  private voiceBus!: GainNode;
  /** The microphone effect's two levels, kept so they can be tuned: the slap-back echo and the reverb. */
  mic: { echo: GainNode; wet: GainNode } | null = null;
  private duck!: GainNode;
  private voice: { src: AudioBufferSourceNode; gain: GainNode; line: HostLine; rank: number; end: number } | null = null;
  private voiceNext: { line: HostLine; rank: number; by: number } | null = null;
  private voiceRest = 0;
  private voiceLast: Record<string, number> = {};
  private voiceSaid: Record<string, number> = {};
  /** For tests: the lines he has spoken, oldest first ("vo_win_2"). */
  spoken: string[] = [];

  /**
   * Must be called from a user gesture (browsers block audio until then). Safe to call on every
   * tap, click and key: after the first time it only wakes the sound up if something put it to sleep.
   */
  unlock() {
    this.playbackSession();
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      const ctx: AudioContext = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.2;
      // the analyser passes the sound through untouched: it is there so tests can measure the output
      this.tap = ctx.createAnalyser(); this.tap.fftSize = 2048;
      this.master.connect(comp); comp.connect(this.tap); this.tap.connect(ctx.destination);
      this.sfxBus = ctx.createGain(); this.sfxBus.connect(this.master);
      // the music runs through `duck`, which dips while the Host is talking
      this.duck = ctx.createGain(); this.duck.connect(this.master);
      this.musicBus = ctx.createGain(); this.musicBus.connect(this.duck);
      try { this.voiceBus = this.micChain(ctx); }
      catch (err) { console.warn('The microphone effect could not be built; the Host speaks without it.', err); this.voiceBus = ctx.createGain(); this.voiceBus.connect(this.master); }
      this.applyVolumes();
      const len = ctx.sampleRate * 2;
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.timer = window.setInterval(() => this.schedule(), 40);
      // the menu tick and chime are worked out here, at once, so the first menu press already has them
      try { this.chimes = { tick: this.toBuffer(ctx, menuTick()), chime: this.toBuffer(ctx, menuChime()) }; }
      catch (err) { console.warn('The menu chime could not be built; the old blips stay.', err); }
      // effects are short: decode them all now. Music is decoded when it is first wanted.
      // The Host's lines are decoded a little later, a few at a time, so the first seconds stay smooth.
      const lines = Object.keys(SAMPLES).filter(n => n.startsWith('vo_'));
      for (const name in SAMPLES) if (!name.startsWith('music_') && !name.startsWith('vo_')) this.decode(name);
      this.decode('vo_intro'); this.decode('vo_round');
      lines.forEach((name, i) => window.setTimeout(() => this.decode(name), 600 + i * 120));
    }
    const ctx = this.ctx;
    // iPad and iPhone: the sound can be asleep ("suspended") or cut off by the system ("interrupted",
    // after a call, a lock or a switch to another app). Either way a tap may wake it.
    if (ctx.state !== 'running') {
      ctx.resume().catch(() => {});
      // older iPads only let sound through once something has been started inside the tap itself
      try { const b = ctx.createBufferSource(); b.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); b.connect(ctx.destination); b.start(0); } catch { /* nothing to do */ }
    }
  }

  /** What the sound engine is doing: 'none' before the first tap, then 'running', 'suspended' or 'interrupted'. */
  get state(): string { return this.ctx ? this.ctx.state : 'none'; }

  /** True when the player should hear the game but cannot yet: the browser is still waiting for a tap, click or key. */
  get blocked(): boolean { return !this.ctx || this.ctx.state !== 'running'; }

  private sessionSet = false;
  private keepAwake: HTMLAudioElement | null = null;
  /**
   * iPad and iPhone play a web page's game sound as "ambient": the silent switch (Silent Mode in
   * Control Centre) mutes it. Asking for a "playback" session makes it behave like a video's sound.
   * Where the browser cannot be asked (before iOS 16.4), a silent looping <audio> does the same.
   */
  private playbackSession() {
    const session = (navigator as any).audioSession;
    if (session) {
      if (!this.sessionSet) { try { session.type = 'playback'; this.sessionSet = true; } catch { /* leave it as it is */ } }
      return;
    }
    const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!apple) return;
    try {
      if (!this.keepAwake) {
        const a = document.createElement('audio');
        a.setAttribute('playsinline', ''); a.loop = true; a.preload = 'auto';
        a.src = silentWav();
        this.keepAwake = a;
        document.addEventListener('visibilitychange', () => { if (document.hidden) a.pause(); });
      }
      if (this.keepAwake.paused && !document.hidden) this.keepAwake.play().catch(() => {});
    } catch { /* a published page may not allow it: the sound then follows the silent switch */ }
  }

  private chimes: { tick: AudioBuffer; chime: AudioBuffer } | null = null;
  private toBuffer(ctx: AudioContext, data: Float32Array): AudioBuffer {
    const b = ctx.createBuffer(1, data.length, CHIME_RATE);
    b.getChannelData(0).set(data);
    return b;
  }
  /** The menu sounds shared with PALAX: 'tick' as the highlight moves, 'chime' on a choice. */
  private chimePlay(which: 'tick' | 'chime'): boolean {
    const ctx = this.ctx;
    if (!ctx || !this.chimes) return false;
    const src = ctx.createBufferSource(); src.buffer = this.chimes[which];
    const g = ctx.createGain(); g.gain.value = CHIME_LEVEL[which];
    src.connect(g); g.connect(this.sfxBus); src.start();
    this.plays['menu_' + which] = (this.plays['menu_' + which] || 0) + 1;
    return true;
  }

  applyVolumes() {
    if (!this.ctx) return;
    this.sfxBus.gain.value = this.sfxVol;
    this.voiceBus.gain.value = this.sfxVol;
    this.musicBus.gain.value = this.musicVol * 0.7;
  }

  suspend(on: boolean) {
    if (!this.ctx) return;
    if (on) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {});
  }

  // ---------------------------------------------------------------- building blocks
  private tone(freq: number, dur: number, type: OscillatorType, vol: number, to = 0, delay = 0, bus?: GainNode, attack = 0.004) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to > 0) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || this.sfxBus);
    o.start(t); o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, type: BiquadFilterType, freq: number, to = 0, q = 0.8, delay = 0, bus?: GainNode, attack = 0.004) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (to > 0) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(bus || this.sfxBus);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.02);
  }

  private ok(name: string, gap: number): boolean {
    const now = performance.now();
    if (now - (this.last[name] || 0) < gap) return false;
    this.last[name] = now;
    return true;
  }

  // ---------------------------------------------------------------- recordings
  /** Decode every take of a recorded sound from the text the build inlined. Safe to call again. */
  private decode(name: string) {
    const ctx = this.ctx, takes = SAMPLES[name];
    if (!ctx || !takes || this.decoding.has(name)) return;
    this.decoding.add(name);
    Promise.all(takes.map(t => decodeSample(ctx, t)))
      .then(buffers => { this.recorded[name] = buffers; this.lead[name] = buffers.map(b => (name.startsWith('music_') ? 0 : leadIn(b))); })
      .catch(err => console.warn(`Recorded sound "${name}" could not be decoded; the synthesised one stays.`, err));
  }

  /** Play a recording if there is one ready. Returns false when the synthesised sound should play instead. */
  private sample(name: string, rate = 1): boolean {
    const ctx = this.ctx, takes = this.recorded[name];
    if (!ctx || !takes || !this.useRecorded) return false;
    const i = (Math.random() * takes.length) | 0;
    const src = ctx.createBufferSource();
    src.buffer = takes[i];
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = LEVEL[TAKES[name][i]] ?? LEVEL[name] ?? 1;
    src.connect(g); g.connect(this.sfxBus);
    src.start(0, this.lead[name][i]);
    this.plays[name] = (this.plays[name] || 0) + 1;
    return true;
  }

  /** Names of the recordings in this build. */
  sampleNames(): string[] { return Object.keys(SAMPLES); }

  /** For tests: which recordings are decoded (seconds each), how often each has played, and the music playing. */
  report() {
    const decoded: Record<string, number> = {};
    for (const name in this.recorded) decoded[name] = Math.round(this.recorded[name][0].duration * 100) / 100;
    return { decoded, played: this.plays, recorded: this.useRecorded, loop: this.track ? this.track.period : 0, copies: this.track ? this.track.copies.length : 0, starts: this.track ? this.track.starts : [],
      music: this.track ? 'music_' + this.track.mode : this.mode === 'none' ? 'none' : 'synthesised ' + this.mode };
  }
  private plays: Record<string, number> = {};
  private tap: AnalyserNode | null = null;
  private tapData: Float32Array | null = null;

  /** For tests and tools/audio: how loud the game's output is right now (the last 46 ms), 0..1. */
  meter(): { rms: number; peak: number } {
    if (!this.tap) return { rms: 0, peak: 0 };
    const d = (this.tapData ||= new Float32Array(this.tap.fftSize));
    this.tap.getFloatTimeDomainData(d as Float32Array<ArrayBuffer>);
    let sum = 0, peak = 0;
    for (let i = 0; i < d.length; i++) { sum += d[i] * d[i]; if (Math.abs(d[i]) > peak) peak = Math.abs(d[i]); }
    return { rms: Math.sqrt(sum / d.length), peak };
  }

  // ---------------------------------------------------------------- the Host's voice
  /**
   * The Host's microphone: his voice through the studio's speakers. A little brightness, a short
   * slap-back echo and a small room's reverb, all made here so they can be tuned without re-recording.
   * Returns the node his lines are played into.
   */
  private micChain(ctx: AudioContext): GainNode {
    const input = ctx.createGain();
    const low = ctx.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 110;
    const air = ctx.createBiquadFilter(); air.type = 'peaking'; air.frequency.value = 3200; air.Q.value = 0.9; air.gain.value = 3;
    input.connect(low); low.connect(air); air.connect(this.master);
    // slap-back echo: one clear repeat and a fainter second, dulled like a speaker across the room
    const delay = ctx.createDelay(0.5); delay.delayTime.value = 0.135;
    const again = ctx.createGain(); again.gain.value = 0.24;
    const dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 3000;
    const echo = ctx.createGain(); echo.gain.value = 0.26;
    air.connect(delay); delay.connect(dull); dull.connect(again); again.connect(delay); dull.connect(echo); echo.connect(this.master);
    // reverb: fading noise stands in for the studio (it falls by 60 dB in about 1.3 seconds)
    const len = Math.floor(ctx.sampleRate * 1.5), room = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = room.getChannelData(c);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const t = i / ctx.sampleRate;
        last += ((Math.random() * 2 - 1) - last) * Math.max(0.2, 0.75 - t * 0.45);   // the tail gets duller as it fades
        d[i] = last * Math.exp(-5.3 * t) * (i < 400 ? i / 400 : 1) * (1 - i / len);
      }
    }
    const verb = ctx.createConvolver(); verb.buffer = room;
    const wet = ctx.createGain(); wet.gain.value = 0.9;
    air.connect(verb); verb.connect(wet); wet.connect(this.master);
    this.mic = { echo, wet };
    return input;
  }

  /**
   * The Host says one of his lines. rank 0 is small talk (dropped if he is talking or has just
   * spoken), 1 a line that matters (waits for him to finish, up to 4 seconds), 2 cuts in at once.
   * Returns true if he says it now.
   */
  say(line: HostLine, rank = CHATTER): boolean {
    const ctx = this.ctx, name = 'vo_' + line, takes = this.recorded[name];
    if (!ctx || ctx.state !== 'running' || !this.voiceOn || this.sfxVol <= 0) return false;
    if (!takes) { this.decode(name); return false; }
    const now = ctx.currentTime;
    if (this.voice && now >= this.voice.end) this.voice = null;
    if (this.voice) {
      if (rank < URGENT || rank < this.voice.rank) {
        if (rank >= MATTERS && (!this.voiceNext || rank >= this.voiceNext.rank)) this.voiceNext = { line, rank, by: this.voice.end + 4 };
        return false;
      }
      // cut in: the line he was saying fades out quickly
      const old = this.voice;
      old.gain.gain.setValueAtTime(old.gain.gain.value, now);
      old.gain.gain.linearRampToValueAtTime(0, now + 0.07);
      old.src.stop(now + 0.09);
      this.voice = null;
    } else if (rank === CHATTER && now < this.voiceRest) return false;
    // small talk does not harp on one subject: 20 seconds before the same kind of remark, 45 if he has only one
    if (rank === CHATTER && now < (this.voiceSaid[name] ?? -1e9) + (takes.length > 1 ? 20 : 45)) return false;
    this.voiceSaid[name] = now;
    // a different take from last time
    let i = (Math.random() * takes.length) | 0;
    if (takes.length > 1 && i === this.voiceLast[name]) i = (i + 1) % takes.length;
    this.voiceLast[name] = i;
    const src = ctx.createBufferSource();
    src.buffer = takes[i];
    const gain = ctx.createGain();
    gain.gain.value = LEVEL[TAKES[name][i]] ?? LEVEL[name] ?? 1;
    src.connect(gain); gain.connect(this.voiceBus);
    const lead = this.lead[name][i], end = now + takes[i].duration - lead;
    src.start(0, lead);
    this.voice = { src, gain, line, rank, end };
    this.voiceRest = end + VOICE_REST;
    this.voiceNext = null;
    // the music steps back while he talks
    const d = this.duck.gain;
    d.cancelScheduledValues(now);
    d.setTargetAtTime(DUCK, now, 0.05);
    d.setTargetAtTime(1, end, 0.25);
    this.plays[TAKES[name][i]] = (this.plays[TAKES[name][i]] || 0) + 1;
    this.spoken.push(TAKES[name][i]);
    if (this.spoken.length > 40) this.spoken.shift();
    return true;
  }

  /** True while the Host is saying a line. */
  get talking(): boolean { return !!this.voice && !!this.ctx && this.ctx.currentTime < this.voice.end; }

  /** Stop the Host mid-line (the show was left). */
  hush() {
    this.voiceNext = null;
    if (!this.voice || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.voice.gain.gain.setValueAtTime(this.voice.gain.gain.value, now);
    this.voice.gain.gain.linearRampToValueAtTime(0, now + 0.1);
    this.voice.src.stop(now + 0.12);
    this.duck.gain.cancelScheduledValues(now); this.duck.gain.setTargetAtTime(1, now, 0.2);
    this.voice = null;
  }

  /** The line that was waiting for him to finish, if there is one and it is not stale. */
  private voiceQueue(now: number) {
    const next = this.voiceNext;
    if (!next || (this.voice && now < this.voice.end + 0.12)) return;
    this.voiceNext = null;
    if (now <= next.by) { this.voice = null; this.say(next.line, next.rank); }
  }

  // ---------------------------------------------------------------- effects
  play(name: string) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const gap = GAP[name];
    if (gap && !this.ok(name, gap)) return;
    // the menus use PALAX's sounds in both sound sets: a tick as the highlight moves or steps back, a three-bell chime on a choice
    if ((name === 'move' || name === 'back') && this.chimePlay('tick')) return;
    if (name === 'select' && this.chimePlay('chime')) return;
    const r = 0.92 + Math.random() * 0.16;
    if (this.sample(name, VARIED.has(name) ? r : 1)) {
      if (name === 'hurt') this.crowd('ooh');
      return;
    }
    switch (name) {
      case 'rifle': this.noise(0.09, 0.3, 'lowpass', 3800, 500); this.noise(0.025, 0.12, 'highpass', 3500); this.tone(170 * r, 0.07, 'triangle', 0.16, 60); break;   // a gunshot
      case 'energy': this.tone(980 * r, 0.075, 'square', 0.09, 240); this.noise(0.03, 0.06, 'highpass', 4000); break;                                            // an energy bolt
      case 'showgun': this.noise(0.16, 0.3, 'lowpass', 2400, 400); this.tone(190 * r, 0.14, 'sawtooth', 0.14, 60); break;
      case 'launcher': this.noise(0.3, 0.24, 'bandpass', 900, 220, 1.2); this.tone(150, 0.25, 'sine', 0.2, 55); break;
      case 'buzzsaw': this.noise(0.12, 0.1, 'bandpass', 4200, 2600, 7); this.tone(620 * r, 0.1, 'sawtooth', 0.06, 380); break;
      case 'reload': this.tone(520, 0.04, 'square', 0.05); this.noise(0.05, 0.08, 'highpass', 3500); break;
      case 'reloaded': this.tone(700, 0.04, 'square', 0.05); this.tone(1050, 0.06, 'square', 0.05, 0, 0.05); break;
      case 'warn': this.tone(880, 0.09, 'square', 0.06); this.tone(880, 0.09, 'square', 0.06, 0, 0.18); break;
      case 'ratingBeam': this.tone(220, 0.75, 'sawtooth', 0.16, 880); this.noise(0.75, 0.18, 'bandpass', 2400, 5200, 3); break;
      case 'thud': this.noise(0.3, 0.4, 'lowpass', 500, 60); this.tone(80, 0.3, 'sine', 0.4, 30); break;
      case 'hit': this.tone(360 * r, 0.035, 'triangle', 0.08, 220); break;
      case 'pop': this.tone(420 * r, 0.07, 'sine', 0.2, 950 * r); this.noise(0.04, 0.1, 'highpass', 2500); break;
      case 'bigpop': this.tone(180, 0.2, 'sine', 0.3, 520); this.noise(0.2, 0.25, 'lowpass', 1800, 300); break;
      case 'explosion': this.noise(0.55, 0.5, 'lowpass', 1100, 70); this.tone(95, 0.45, 'sine', 0.45, 32); break;
      case 'enemyShoot': this.tone(300, 0.14, 'sawtooth', 0.09, 140); break;
      case 'cash': this.tone(1320, 0.07, 'square', 0.06); this.tone(1760, 0.12, 'square', 0.06, 0, 0.06); break;
      case 'prize': this.tone(1047, 0.1, 'square', 0.07); this.tone(1319, 0.1, 'square', 0.07, 0, 0.08); this.tone(1568, 0.1, 'square', 0.07, 0, 0.16); this.tone(2093, 0.25, 'square', 0.07, 0, 0.24); break;
      case 'power': this.tone(660, 0.09, 'triangle', 0.16); this.tone(880, 0.09, 'triangle', 0.16, 0, 0.07); this.tone(1320, 0.2, 'triangle', 0.16, 0, 0.14); break;
      case 'hurt': this.tone(240, 0.28, 'sawtooth', 0.22, 70); this.noise(0.18, 0.2, 'lowpass', 1500, 200); this.crowd('ooh'); break;
      case 'shieldHit': this.tone(700, 0.2, 'sine', 0.18, 300); break;
      case 'die': this.tone(440, 0.14, 'square', 0.14, 330); this.tone(330, 0.14, 'square', 0.14, 247, 0.13); this.tone(247, 0.4, 'square', 0.14, 110, 0.26); break;
      case 'respawn': this.tone(330, 0.3, 'triangle', 0.16, 990); break;
      case 'dash': this.noise(0.16, 0.16, 'bandpass', 500, 3200, 1.5); break;
      case 'zap': this.tone(90, 0.5, 'sawtooth', 0.1, 70); this.noise(0.5, 0.12, 'bandpass', 3400, 2400, 5); break;
      case 'flame': this.noise(1.6, 0.14, 'lowpass', 900, 500, 0.5, 0, undefined, 0.2); break;
      case 'saw': this.noise(0.18, 0.12, 'bandpass', 5000, 3000, 6); break;
      case 'fanfare': [72, 76, 79, 84].forEach((n, i) => { this.tone(midi(n), i === 3 ? 0.45 : 0.14, 'sawtooth', 0.09, 0, i * 0.12); this.tone(midi(n - 12), i === 3 ? 0.45 : 0.14, 'square', 0.05, 0, i * 0.12); }); break;
      case 'jingle': [79, 84, 88, 91, 96].forEach((n, i) => this.tone(midi(n), 0.16, 'triangle', 0.13, 0, i * 0.08)); break;
      case 'boss': [40, 39, 38, 37].forEach((n, i) => { this.tone(midi(n), 0.5, 'sawtooth', 0.16, 0, i * 0.45); this.tone(midi(n - 12), 0.5, 'square', 0.12, 0, i * 0.45); }); break;
      case 'slam': this.noise(0.7, 0.6, 'lowpass', 700, 50); this.tone(70, 0.6, 'sine', 0.6, 26); break;
      case 'up': this.tone(660, 0.1, 'square', 0.06, 990); break;
      case 'down': this.tone(440, 0.16, 'square', 0.05, 260); break;
      // only reached if the tick and chime could not be built
      case 'move': this.tone(700, 0.04, 'square', 0.05); break;
      case 'select': this.tone(880, 0.06, 'square', 0.07); this.tone(1320, 0.1, 'square', 0.07, 0, 0.05); break;
      case 'back': this.tone(520, 0.08, 'square', 0.06, 360); break;
      case 'countdown': this.tone(880, 0.12, 'square', 0.08); break;
      case 'tvOn': this.noise(0.4, 0.22, 'highpass', 3000, 6000, 0.7); this.tone(15000, 0.5, 'sine', 0.012, 9000); this.tone(90, 0.12, 'sine', 0.3, 40); break;
      case 'babble': { const f = 150 + Math.random() * 110; this.tone(f, 0.07, 'sawtooth', 0.07, f * (0.85 + Math.random() * 0.4)); this.tone(f * 2.5, 0.05, 'square', 0.025); } break;
      case 'gameover': [57, 53, 50, 45].forEach((n, i) => this.tone(midi(n), 0.4, 'sawtooth', 0.12, 0, i * 0.3)); break;
    }
  }

  /** Studio audience reactions, made from filtered noise. */
  crowd(kind: 'cheer' | 'ooh' | 'applause' | 'roar' | 'win') {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (!this.ok('crowd' + kind, kind === 'ooh' ? 700 : 900)) return;
    if (this.sample('crowd_' + kind)) return;
    if (kind === 'win') { this.crowd('roar'); return; }      // no recording: the roar stands in
    if (kind === 'cheer') { this.noise(1.3, 0.16, 'bandpass', 900, 1900, 0.7, 0, undefined, 0.25); this.noise(1.1, 0.08, 'bandpass', 2600, 3200, 1, 0.1, undefined, 0.3); }
    else if (kind === 'roar') { this.noise(2.6, 0.22, 'bandpass', 800, 1700, 0.6, 0, undefined, 0.4); this.noise(2.4, 0.12, 'bandpass', 2400, 3000, 1, 0.1, undefined, 0.5); for (let i = 0; i < 14; i++) this.noise(0.05, 0.06, 'highpass', 1800, 0, 1, 0.3 + i * 0.13 + Math.random() * 0.05); }
    else if (kind === 'ooh') this.noise(0.7, 0.13, 'bandpass', 620, 380, 1.4, 0, undefined, 0.15);
    else for (let i = 0; i < 26; i++) this.noise(0.045, 0.07 * (1 - i / 30), 'highpass', 1500, 0, 1, i * 0.07 + Math.random() * 0.04);
  }

  handleEvents(events: GameEvent[]) {
    for (const ev of events) {
      switch (ev.type) {
        case 'shoot':
          // guns bang; with ENERGY ROUNDS the rifle zaps and the Showgun does both
          if (ev.energy && ev.weapon === 'rifle') this.play('energy');
          else { this.play(ev.weapon); if (ev.energy) this.play('energy'); }
          break;
        case 'hit': this.play(ev.big ? 'bigpop' : 'hit'); break;
        case 'enemyDie': this.play(ev.big ? 'bigpop' : 'pop'); if (ev.hazard) this.crowd('cheer'); break;
        case 'explosion': this.play('explosion'); break;
        case 'enemyShoot': this.play('enemyShoot'); break;
        case 'playerHit':
          this.play(ev.shield ? 'shieldHit' : 'hurt');
          if (!ev.shield && Math.random() < 0.3) this.say('hit');
          break;
        case 'playerDie': this.play('die'); this.say('die', URGENT); break;
        case 'respawn': this.play('respawn'); break;
        case 'dash': this.play('dash'); break;
        case 'pickup':
          if (ev.kind === 'token' || ev.kind === 'star') this.play('cash');
          else if (ev.kind === 'crate') { this.play('prize'); this.crowd('cheer'); this.say('prize'); }
          else {
            this.play('power');
            if (ev.kind === 'weapon') this.say('toy');
            else if (ev.kind === 'power') this.say(ev.text === 'ENERGY ROUNDS!' ? 'energy' : 'power', MATTERS);
          }
          break;
        case 'waveStart': this.play('fanfare'); this.say(ev.wave === 0 ? 'intro' : 'round', MATTERS); break;
        case 'waveClear':
          // a round won: the Host calls it and the whole audience cheers and claps
          this.crowd('win'); this.crowd('applause'); this.play('jingle');
          this.say('win', URGENT);
          break;
        case 'break': this.play('jingle'); this.say('break', MATTERS); break;
        case 'reward': this.play('prize'); break;
        case 'reload': this.play(ev.done ? 'reloaded' : 'reload'); break;
        case 'bossBeam': this.play('ratingBeam'); break;
        case 'dropLand': this.play('thud'); break;
        case 'bossIntro': this.play('boss'); this.say('boss', URGENT); break;
        case 'bossStage': this.crowd('roar'); this.play('slam'); this.say('stage', MATTERS); break;
        case 'bossSlam': this.play('slam'); break;
        case 'bossDie': this.play('slam'); this.crowd('win'); this.crowd('applause'); this.say('defeat', URGENT); break;
        case 'hazard':
          this.play(ev.warn ? 'warn' : ev.hazard);
          if (!ev.warn && Math.random() < 0.05) this.say('hazard');
          break;
        case 'combo': this.crowd('cheer'); this.play('up'); if (ev.count >= 10) this.say('combo'); break;
        case 'ratings':
          this.play(ev.up ? 'up' : 'down');
          if (ev.up && ev.level >= 4) this.crowd('cheer');
          if (ev.up ? ev.level >= 3 : ev.level <= 2) this.say(ev.up ? 'up' : 'down');
          break;
        case 'sponsorDrop': this.play('jingle'); this.crowd('cheer'); this.say('prize'); break;
        case 'victory': this.play('fanfare'); this.say('victory', MATTERS); break;
        case 'gameover': this.play('gameover'); this.crowd('ooh'); this.say('over', URGENT); break;
      }
    }
  }

  // ---------------------------------------------------------------- music
  setMusic(mode: MusicMode) { this.wantMode = mode; }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    this.voiceQueue(ctx.currentTime);
    if (this.wantMode !== this.mode) {
      this.mode = this.wantMode;
      this.step = 0;
      this.nextT = ctx.currentTime + 0.08;
    }
    if (this.recordedMusic(ctx)) return;
    if (this.mode === 'none' || this.musicVol <= 0) return;
    const bpm = this.mode === 'menu' ? 104 : this.mode === 'break' ? 112 : this.mode === 'show' ? 132 : 150;
    const stepDur = 60 / bpm / 4;
    if (this.nextT < ctx.currentTime) this.nextT = ctx.currentTime + 0.02;
    while (this.nextT < ctx.currentTime + 0.16) {
      this.playStep(this.step, this.nextT - ctx.currentTime, stepDur);
      this.step++;
      this.nextT += stepDur;
    }
  }

  /**
   * Recorded music for the current mode, where there is a recording. Each piece is cut to a whole
   * number of bars (LOOP): the next copy starts exactly that long after the last, on the beat, while
   * the old copy plays out its last echo. It fades out when the mode changes. Returns true when it
   * has the music in hand, false when the synthesised music should play.
   */
  private recordedMusic(ctx: AudioContext): boolean {
    const now = ctx.currentTime, name = 'music_' + this.mode;
    if (this.track && (this.track.mode !== this.mode || !this.useRecorded)) {
      const t = this.track; this.track = null;
      t.gain.gain.cancelScheduledValues(now);
      t.gain.gain.setValueAtTime(t.gain.gain.value, now);
      t.gain.gain.linearRampToValueAtTime(0, now + FADE);
      for (const c of t.copies) { try { c.stop(now + FADE + 0.05); } catch { /* it had already ended */ } }
    }
    if (this.mode === 'none' || !SAMPLES[name] || !this.useRecorded) return false;
    if (this.musicUsed[this.musicUsed.length - 1] !== name) {
      this.musicUsed = this.musicUsed.filter(n => n !== name).concat(name);
      // forget the pieces not wanted for longest: they are decoded again if the show comes back to them
      for (const old of this.musicUsed.slice(0, -MUSIC_KEPT)) { delete this.recorded[old]; this.decoding.delete(old); }
      this.musicUsed = this.musicUsed.slice(-MUSIC_KEPT);
    }
    const takes = this.recorded[name];
    if (!takes) { this.decode(name); return true; }            // a moment of quiet while it decodes
    let t = this.track;
    if (!t) {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(LEVEL[name] ?? 1, now + 0.3);
      gain.connect(this.musicBus);
      const period = Math.max(1, LOOP[name] ?? takes[0].duration - 1);
      t = this.track = { mode: this.mode, gain, copies: [], loopAt: now + 0.02, period, buffer: takes[0], starts: [] };
    }
    // book the next copy well ahead of time, for the exact moment, so the loop stays on the beat even when a slow frame holds this timer up
    while (t.loopAt < now + 1.5) {
      const src = ctx.createBufferSource();
      src.buffer = t.buffer;
      src.connect(t.gain);
      src.start(Math.max(now, t.loopAt));
      t.starts.push(Math.max(now, t.loopAt));
      const copies = t.copies;
      src.onended = () => { const i = copies.indexOf(src); if (i >= 0) copies.splice(i, 1); src.disconnect(); };
      copies.push(src);
      t.loopAt = Math.max(now, t.loopAt) + t.period;
    }
    return true;
  }

  /** A cheesy major-key advert jingle for the commercial break. */
  private jingleStep(s: number, bar: number, delay: number, sd: number) {
    const bus = this.musicBus;
    if (s % 8 === 0) this.tone(120, 0.14, 'sine', 0.3, 50, delay, bus, 0.002);
    if (s % 4 === 2) this.noise(0.03, 0.05, 'highpass', 7000, 0, 1, delay, bus, 0.001);
    if (s === 4 || s === 12) this.noise(0.08, 0.1, 'bandpass', 2200, 0, 0.7, delay, bus, 0.002);
    const roots = [48, 45, 41, 43];                    // C, A minor, F, G
    const minor = bar === 1;
    if (s % 4 === 0) this.tone(midi(roots[bar] - 12), sd * 3, 'triangle', 0.2, 0, delay, bus, 0.006);
    if (s === 2 || s === 6 || s === 10 || s === 14) for (const iv of [0, minor ? 3 : 4, 7]) this.tone(midi(roots[bar] + 12 + iv), sd * 1.2, 'square', 0.028, 0, delay, bus, 0.004);
    const tune = [[12, -1, 16, -1, 19, -1, 16, 19, 24, -1, -1, 19, 16, -1, -1, -1], [12, -1, 15, -1, 19, -1, 15, 19, 24, -1, -1, 19, 15, -1, -1, -1],
      [12, -1, 16, -1, 19, -1, 21, -1, 19, -1, 16, -1, 12, -1, -1, -1], [12, -1, 16, 19, -1, 16, 19, -1, 23, -1, 19, -1, 23, 24, -1, -1]][bar];
    const n = tune[s];
    if (n >= 0) { this.tone(midi(roots[bar] + 12 + n), sd * 1.5, 'triangle', 0.09, 0, delay, bus, 0.004); this.tone(midi(roots[bar] + 24 + n), sd, 'sine', 0.03, 0, delay, bus, 0.004); }
  }

  private playStep(step: number, delay: number, sd: number) {
    const bus = this.musicBus;
    const s = step % 16, bar = Math.floor(step / 16) % 4;
    const mode = this.mode;
    if (mode === 'break') { this.jingleStep(s, bar, delay, sd); return; }
    // drums
    const kick = mode === 'menu' ? s === 0 || s === 10 : s % 4 === 0 || (mode === 'boss' && s === 14);
    const snare = s === 4 || s === 12;
    const hat = mode === 'menu' ? s % 4 === 2 : s % 2 === 0 || (mode === 'boss' && s % 2 === 1);
    if (kick) { this.tone(150, 0.16, 'sine', 0.5, 42, delay, bus, 0.002); }
    if (snare) { this.noise(0.12, 0.2, 'bandpass', 1800, 0, 0.7, delay, bus, 0.002); this.tone(190, 0.08, 'triangle', 0.14, 120, delay, bus); }
    if (hat) this.noise(0.035, s % 4 === 2 ? 0.09 : 0.05, 'highpass', 7000, 0, 1, delay, bus, 0.001);
    // bass line
    const roots = mode === 'boss' ? [40, 40, 41, 43] : mode === 'show' ? [45, 45, 41, 43] : [45, 41, 48, 43];
    const riff = mode === 'boss'
      ? [0, 0, 12, 0, 0, 12, 0, 1, 0, 0, 12, 0, 3, 0, 1, 12]
      : mode === 'show'
        ? [0, -1, 0, -1, 12, -1, 0, -1, 3, -1, 3, 5, -1, 7, -1, 10]
        : [0, -1, -1, -1, 7, -1, -1, 12, -1, -1, 7, -1, -1, -1, 5, -1];
    const n = riff[s];
    if (n >= 0) this.tone(midi(roots[bar] - 12 + n), sd * 1.6, 'sawtooth', 0.16, 0, delay, bus, 0.006);
    if (n >= 0) this.tone(midi(roots[bar] - 12 + n), sd * 1.6, 'square', 0.07, 0, delay, bus, 0.006);
    // chord stabs
    const stab = mode === 'menu' ? s === 4 || s === 11 : s === 3 || s === 6 || s === 11 || (mode === 'boss' && s === 14);
    if (stab) {
      const minor = roots[bar] === 45 || roots[bar] === 40;
      for (const iv of [0, minor ? 3 : 4, 7]) this.tone(midi(roots[bar] + 12 + iv), sd * 1.3, 'square', 0.035, 0, delay, bus, 0.004);
    }
    // a simple lead joins when the crowd is excited (or always for the boss)
    if ((mode === 'show' && this.ratings >= 60) || mode === 'boss') {
      const lead = mode === 'boss' ? [12, -1, 15, -1, 13, -1, 12, -1, 19, -1, 18, -1, 15, -1, 13, 12] : [12, -1, -1, 15, -1, 17, -1, -1, 19, -1, 17, -1, 15, -1, 12, -1];
      const l = lead[s];
      if (l >= 0) this.tone(midi(roots[bar] + 12 + l), sd * 1.1, 'triangle', 0.07, 0, delay, bus, 0.004);
    }
  }
}
