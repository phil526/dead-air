// The whole game simulation. No rendering, audio or browser APIs in here:
// it takes player inputs, advances time and reports what happened as events.
// Everything specific to one studio comes from the ChannelDef it is given.
import { confine, doorOf, inDoorway, inside, randomPoint, rayToWall } from './arena';
import { enemyOf, weaponOf } from './channel';
import type { ArenaDef, BossAttack, ChannelDef, RewardId, WeaponDef } from './channel';
import {
  BONUS_VALUE, CLEAR_TIME, DIFFICULTY, ENEMY_TUNE, HAZARD_TUNE, PICKUP_LIFE, PLAYER, RATINGS, STAR_VALUE, TOKEN_VALUE,
} from './config';
import type { Difficulty } from './config';
import type {
  Boss, BossState, Bullet, Checkpoint, Drop, Enemy, FlameJet, GameEvent, Hazard, Offer, Phase,
  Pickup, PickupKind, Player, PlayerInput, SawRail, ZapPanel,
} from './types';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const NO_INPUT: PlayerInput = { mx: 0, mz: 0, ax: 0, az: 0, fire: false, dash: false };

export interface WorldOptions {
  channel: ChannelDef;
  players: number;
  seed?: number;
  difficulty?: Difficulty;
  /** Start from the beginning of a later round (the pause menu's RESTART ROUND). */
  checkpoint?: Checkpoint | null;
}

export interface Results {
  victory: boolean;
  players: { winnings: number; kills: number; accuracy: number; deaths: number }[];
  total: number;
  peakRatings: number;
  avgRatings: number;
  bestCombo: number;
  time: number;
  grade: string;
  wave: number;
}

export class World {
  readonly channel: ChannelDef;
  readonly arena: ArenaDef;
  readonly numPlayers: number;
  rng: () => number;
  time = 0;
  phase: Phase = 'intro';
  phaseT = 0;
  wave = 0;                 // index into the channel's waves; waves.length means the boss round
  waveT = 0;
  finished = false;
  players: Player[] = [];
  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  pickups: Pickup[] = [];
  hazards: Hazard[] = [];
  drops: Drop[] = [];
  boss: Boss | null = null;
  events: GameEvent[] = [];
  ratings = RATINGS.start;
  ratingsPeak = RATINGS.start;
  combo = 0;
  bestCombo = 0;
  /** The adverts on offer in the commercial break, or null outside one. */
  offers: Offer[] | null = null;
  /** Sponsor rewards that take effect when the next round starts. */
  next = { speed: false, shield: false };
  /** True while this round's sponsored speed boost is running. */
  roundSpeed = false;
  /** State at the start of the current round, for RESTART ROUND. */
  checkpoint: Checkpoint | null = null;
  /** Crowd size scale: grows with two contestants and with difficulty. */
  readonly scale: number;
  readonly difficulty: Difficulty;
  private diff: (typeof DIFFICULTY)[Difficulty];
  hitsTaken = 0;

  private queue: { t: number; type: string; door: string }[] = [];
  private uid = 1;
  private comboT = 0;
  private sinceGain = 0;
  private ratingsSum = 0;
  private ratingsTime = 0;
  private ratingsLevel = 1;
  private powerT = 6;
  private zapT = 4;
  private zapCount = 0;
  private flameT = 3;
  private flameFlip = 0;
  private doorRR = 0;
  private introT = 2.4;

  constructor(opts: WorldOptions) {
    const ch = this.channel = opts.channel;
    this.arena = ch.arena;
    const numPlayers = this.numPlayers = opts.players;
    this.difficulty = opts.difficulty || 'normal';
    this.diff = DIFFICULTY[this.difficulty];
    this.scale = (numPlayers > 1 ? 1.5 : 1) * this.diff.count;
    this.rng = mulberry32(opts.seed ?? 1);
    const w = weaponOf(ch, ch.startWeapon);
    for (let i = 0; i < numPlayers; i++) {
      const x = numPlayers > 1 ? (i === 0 ? -2 : 2) : 0;
      this.players.push({
        id: i, x, z: 2.2, vx: 0, vz: 0, aimX: 0, aimZ: -1,
        hp: this.diff.hp, maxHp: this.diff.hp, lives: PLAYER.lives, alive: true, out: false,
        respawnT: 0, invuln: 1.5,
        weapon: w.id, clip: w.clip, reserve: w.reserve, reloadT: 0, fireCd: 0,
        dashCd: 0, dashT: 0, dashX: 0, dashZ: 0, dashHeld: false,
        speedT: 0, shieldT: 0, rapidT: 0, damageT: 0, firing: 0, moving: 0,
        winnings: 0, kills: 0, shots: 0, hits: 0, deaths: 0,
        radius: PLAYER.radius,
      });
    }
    this.buildHazards();
    const cp = opts.checkpoint;
    if (cp) {
      this.wave = cp.wave;
      this.ratings = this.ratingsPeak = cp.ratings;
      this.ratingsLevel = this.multiplier;
      this.next = { ...cp.next };
      cp.players.forEach((s, i) => {
        const p = this.players[i];
        if (!p) return;
        p.winnings = s.winnings; p.kills = s.kills; p.shots = s.shots; p.hits = s.hits; p.deaths = s.deaths;
        p.lives = Math.max(1, s.lives);
      });
      this.introT = 1.2;
    } else {
      this.emit({ type: 'announce', text: ch.intro.text, sub: ch.intro.sub });
    }
  }

  // ---------------------------------------------------------------- helpers
  private emit(e: GameEvent) { this.events.push(e); }

  get multiplier(): number { return 1 + Math.min(4, Math.floor(this.ratings / 20)); }

  get waveCount(): number { return this.channel.waves.length; }

  money(v: number): string { return this.channel.currency + Math.round(v).toLocaleString('en-GB'); }

  /** Doors that have company arriving within the next moment (for warning lights). */
  doorBusy(door: string): boolean {
    for (const e of this.enemies) if (!e.entered && e.door === door) return true;
    if (this.phase === 'wave') for (const q of this.queue) { if (q.t > this.waveT + 1.2) break; if (q.door === door) return true; }
    return false;
  }

  private nearestPlayer(x: number, z: number): Player | null {
    let best: Player | null = null, bd = Infinity;
    for (const p of this.players) {
      if (!p.alive || p.out) continue;
      const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  private buildHazards() {
    for (const h of this.channel.hazards) {
      if (h.kind === 'zap') {
        this.hazards.push({ kind: 'zap', x: h.x, z: h.z, hw: h.hw, hh: h.hh, state: 'idle', t: 0, enabled: true } as ZapPanel);
      } else if (h.kind === 'saw') {
        this.hazards.push({
          kind: 'saw', ax: h.ax, az: h.az, bx: h.bx, bz: h.bz, x: h.ax, z: h.az,
          u: 0, dir: 1, speed: h.speed, radius: h.radius, state: 'idle', t: 2.5, passes: 0, enabled: false,
        } as SawRail);
      } else {
        this.hazards.push({ kind: 'flame', x: h.x, z: h.z, base: h.base, sweep: h.sweep, angle: h.base, len: h.len, state: 'idle', t: 0, enabled: false } as FlameJet);
      }
    }
  }

  private addRatings(v: number) {
    if (v > 0) this.sinceGain = 0;
    this.ratings = clamp(this.ratings + v, 0, 100);
    if (this.ratings > this.ratingsPeak) this.ratingsPeak = this.ratings;
    const lvl = this.multiplier;
    if (lvl !== this.ratingsLevel) {
      this.emit({ type: 'ratings', level: lvl, up: lvl > this.ratingsLevel });
      this.ratingsLevel = lvl;
    }
    if (this.ratings >= RATINGS.dropAt && (this.phase === 'wave' || this.phase === 'boss')) {
      this.ratings = RATINGS.afterDrop;
      this.ratingsLevel = this.multiplier;
      const sponsor = this.channel.sponsors[Math.floor(this.rng() * this.channel.sponsors.length)];
      const pt = randomPoint(this.arena, this.rng, 3);
      const pk = this.spawnPickup('crate', pt.x, pt.z);
      pk.label = sponsor;
      pk.life = 16;
      this.emit({ type: 'sponsorDrop', sponsor, x: pk.x, z: pk.z });
    }
  }

  spawnPickup(kind: PickupKind, x: number, z: number, weapon = ''): Pickup {
    const pos = { x, z };
    confine(this.arena, pos, 1.2);
    const pk: Pickup = {
      uid: this.uid++, kind, weapon, x: pos.x, z: pos.z,
      life: PICKUP_LIFE, age: 0, value: kind === 'token' ? TOKEN_VALUE : kind === 'star' ? STAR_VALUE : 0, label: '', dead: false,
    };
    if (kind === 'weapon') pk.label = weaponOf(this.channel, weapon).name;
    this.pickups.push(pk);
    this.emit({ type: 'pickupSpawn', kind, x: pk.x, z: pk.z });
    return pk;
  }

  private spawnEnemy(type: string, doorId: string) {
    const d = doorOf(this.arena, doorId);
    const def = enemyOf(this.channel, type);
    const lat = (this.rng() - 0.5) * 2 * Math.max(0, this.arena.doorHalf - def.radius - 0.1);
    const out = 2.2 + this.rng() * 1.2;
    // lateral axis runs along the wall, at right angles to the door's normal
    const lx = -d.nz, lz = d.nx;
    this.enemies.push({
      uid: this.uid++, type: def.id, x: d.x - d.nx * out + lx * lat, z: d.z - d.nz * out + lz * lat, vx: 0, vz: 0,
      hp: def.hp, maxHp: def.hp, radius: def.radius,
      facing: Math.atan2(d.nx, d.nz),
      state: 'enter', t: 0, cd: 1 + this.rng() * 1.5,
      dirX: d.nx, dirZ: d.nz,
      bias: (this.rng() - 0.5) * 1.1, phase: this.rng() * 6.28, side: this.rng() < 0.5 ? -1 : 1,
      hitFlash: 0, age: 0, dazed: 0, entered: false, door: d.id,
      doorX: d.x + d.nx * (1.5 + def.radius) + lx * lat, doorZ: d.z + d.nz * (1.5 + def.radius) + lz * lat,
      lastHitBy: -1, dead: false,
    });
  }

  // ---------------------------------------------------------------- phases
  private saveCheckpoint() {
    this.checkpoint = {
      wave: this.wave, ratings: this.ratings, next: { ...this.next },
      players: this.players.map(p => ({ winnings: p.winnings, kills: p.kills, shots: p.shots, hits: p.hits, deaths: p.deaths, lives: p.lives, out: p.out })),
    };
  }

  /** Sponsor rewards chosen in the last commercial break start working now. */
  private applyNext() {
    this.roundSpeed = this.next.speed;
    if (this.next.shield) for (const p of this.players) if (!p.out) p.shieldT = 25;
    this.next = { speed: false, shield: false };
  }

  private startRound(i: number) {
    this.wave = i;
    this.saveCheckpoint();
    this.applyNext();
    if (i >= this.channel.waves.length) { this.startBossIntro(); return; }
    this.waveT = 0;
    this.phase = 'wave';
    this.phaseT = 0;
    const def = this.channel.waves[i];
    const doors = this.arena.doors;
    this.queue = [];
    for (const grp of def.groups) {
      const n = Math.max(1, Math.round(grp.count * this.scale));
      for (let k = 0; k < n; k++) {
        const door = grp.door === 'all' ? doors[(this.doorRR++) % doors.length].id : grp.door;
        this.queue.push({ t: grp.t + k * grp.gap, type: grp.type, door });
      }
    }
    this.queue.sort((a, b) => a.t - b.t);
    this.zapCount = def.zap;
    this.zapT = 3.5;
    let saws = def.saws, flames = def.flames;
    for (const h of this.hazards) {
      if (h.kind === 'saw') { h.enabled = saws-- > 0; h.state = 'idle'; h.t = 2.5 + this.rng() * 2; }
      if (h.kind === 'flame') h.enabled = flames-- > 0;
    }
    this.powerT = 5;
    this.emit({ type: 'waveStart', wave: i, name: def.name });
    this.emit({ type: 'announce', text: def.name, sub: def.sub, style: 'round' });
  }

  /** Stars and a mystery crate to grab while the adverts are cued up. */
  private startClear() {
    this.phase = 'clear';
    this.phaseT = 0;
    this.bullets.length = 0;
    this.drops.length = 0;
    this.roundSpeed = false;
    this.emit({ type: 'waveClear', wave: this.wave });
    this.emit({ type: 'announce', text: 'COMMERCIAL BREAK', sub: "WE'LL BE RIGHT BACK...", style: 'break' });
    this.prizeShower(8 + this.wave * 3);
    const pt = randomPoint(this.arena, this.rng, 4);
    const pk = this.spawnPickup('crate', pt.x, pt.z);
    pk.label = this.channel.sponsors[Math.floor(this.rng() * this.channel.sponsors.length)];
    pk.life = CLEAR_TIME + 1;
  }

  private startBreak() {
    const ch = this.channel;
    const ads = ch.adverts.slice();
    const offers: Offer[] = [];
    const used = new Set<RewardId>();
    while (offers.length < 3 && ads.length) {
      const ad = ads.splice(Math.floor(this.rng() * ads.length), 1)[0];
      const fresh = ad.rewards.filter(r => !used.has(r));
      const pool = fresh.length ? fresh : ad.rewards;
      const reward = pool[Math.floor(this.rng() * pool.length)];
      used.add(reward);
      offers.push({ advert: ad.id, reward });
    }
    this.offers = offers;
    this.phase = 'break';
    this.phaseT = 0;
    this.emit({ type: 'break' });
  }

  /** Called by the interface during a commercial break. */
  chooseOffer(i: number) {
    if (this.phase !== 'break' || !this.offers) return;
    const offer = this.offers[clamp(i, 0, this.offers.length - 1)];
    this.offers = null;
    const ad = this.channel.adverts.find(a => a.id === offer.advert);
    switch (offer.reward) {
      case 'speed': this.next.speed = true; break;
      case 'shield': this.next.shield = true; break;
      case 'life': for (const p of this.players) p.lives += 1; break;
      case 'bonus':
        for (const p of this.players) p.winnings += BONUS_VALUE * this.multiplier;
        this.ratings = clamp(this.ratings + 25, 0, 99);
        this.ratingsLevel = this.multiplier;
        if (this.ratings > this.ratingsPeak) this.ratingsPeak = this.ratings;
        break;
      case 'power': {
        const specials = this.channel.weapons.filter(w => w.id !== this.channel.startWeapon);
        for (const p of this.players) this.setWeapon(p, specials[Math.floor(this.rng() * specials.length)].id);
        break;
      }
    }
    this.emit({ type: 'reward', reward: offer.reward, sponsor: ad ? ad.sponsor : '' });
    // Anyone knocked out of the show gets their contract renewed for the next round.
    for (const p of this.players) {
      if (p.out) { p.out = false; p.lives = 1; this.respawn(p); }
    }
    this.startRound(this.wave + 1);
  }

  private startBossIntro() {
    const boss = this.channel.boss;
    this.wave = this.channel.waves.length;
    this.phase = 'bossIntro';
    this.phaseT = 0;
    for (const h of this.hazards) {
      if (h.kind === 'saw') h.enabled = false;
      if (h.kind === 'flame') h.enabled = true;
    }
    this.zapCount = 3;
    this.zapT = 6;
    this.emit({ type: 'bossIntro' });
    this.emit({ type: 'announce', text: boss.title, sub: boss.name, style: 'boss' });
  }

  private spawnBoss() {
    const def = this.channel.boss;
    const hp = Math.round(def.hp * (this.numPlayers > 1 ? 1.6 : 1) * this.diff.boss);
    const st = this.arena.stage;
    this.boss = {
      x: st.x, z: st.z, vx: 0, vz: 0, hp, maxHp: hp, radius: def.radius, stage: 1,
      state: 'enter', t: 0, shotT: 0, count: 0, aimX: 0, aimZ: 1, goalX: 0, goalZ: -3,
      pattern: 0, angle: 0, beamAngle: 0, beamHalf: 0.34, beamLen: 30, hitFlash: 0, facing: 0, dead: false,
    };
    this.phase = 'boss';
    this.phaseT = 0;
    this.powerT = 4;
  }

  // ---------------------------------------------------------------- step
  step(dt: number, inputs: PlayerInput[]) {
    if (this.phase === 'break' || this.finished) return;
    this.time += dt;
    this.phaseT += dt;

    switch (this.phase) {
      case 'intro':
        if (this.phaseT > this.introT) this.startRound(this.wave);
        break;
      case 'wave': {
        this.waveT += dt;
        while (this.queue.length && this.queue[0].t <= this.waveT && this.enemies.length < ENEMY_TUNE.maxAlive) {
          const q = this.queue.shift()!;
          this.spawnEnemy(q.type, q.door);
        }
        if (!this.queue.length && !this.enemies.length) this.startClear();
        break;
      }
      case 'clear':
        if (this.phaseT > CLEAR_TIME) this.startBreak();
        break;
      case 'bossIntro':
        if (this.phaseT > 2.8) this.spawnBoss();
        break;
      case 'boss':
        if (this.boss && this.boss.dead) {
          this.phase = 'victory';
          this.phaseT = 0;
          this.drops.length = 0;
          this.emit({ type: 'victory' });
          this.emit({ type: 'announce', text: 'A WINNER!', sub: 'YOU SURVIVED DEAD AIR' });
          this.prizeShower(18);
        }
        break;
      case 'victory':
        if (this.phaseT > 6) this.finished = true;
        break;
      case 'gameover':
        if (this.phaseT > 2.6) this.finished = true;
        break;
    }
    if ((this.phase as Phase) === 'break') return;

    for (let i = 0; i < this.players.length; i++) this.updatePlayer(this.players[i], inputs[i] || NO_INPUT, dt);
    this.updateHazards(dt);
    for (const e of this.enemies) this.updateEnemy(e, dt);
    this.separateEnemies();
    if (this.boss) this.updateBoss(this.boss, dt);
    this.updateDrops(dt);
    this.updateBullets(dt);
    this.updatePickups(dt);
    this.updateRatings(dt);

    // sweep dead things
    if (this.enemies.some(e => e.dead)) this.enemies = this.enemies.filter(e => !e.dead);
    if (this.bullets.some(b => b.dead)) this.bullets = this.bullets.filter(b => !b.dead);
    if (this.pickups.some(p => p.dead)) this.pickups = this.pickups.filter(p => !p.dead);
    if (this.drops.some(d => d.dead)) this.drops = this.drops.filter(d => !d.dead);

    if (this.phase !== 'gameover' && this.phase !== 'victory' && this.players.every(p => p.out)) {
      this.phase = 'gameover';
      this.phaseT = 0;
      this.emit({ type: 'gameover' });
      this.emit({ type: 'announce', text: 'GAME OVER!', sub: 'THE SHOW MUST GO ON... WITHOUT YOU' });
    }
  }

  private prizeShower(n: number) {
    for (let i = 0; i < n; i++) {
      const pt = randomPoint(this.arena, this.rng, 2.2);
      const pk = this.spawnPickup(this.rng() < 0.6 ? 'token' : 'star', pt.x, pt.z);
      pk.life = 9;
    }
  }

  private updateRatings(dt: number) {
    this.sinceGain += dt;
    const active = this.phase === 'wave' || this.phase === 'boss';
    if (active) {
      if (this.sinceGain > RATINGS.decayDelay) this.addRatings(-RATINGS.decay * dt);
      this.ratingsSum += this.ratings * dt;
      this.ratingsTime += dt;
    }
    if (this.combo > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }
  }

  // ---------------------------------------------------------------- players
  private respawn(p: Player) {
    p.alive = true;
    p.hp = p.maxHp;
    p.x = this.numPlayers > 1 ? (p.id === 0 ? -1.5 : 1.5) : 0;
    p.z = 1.5;
    p.vx = p.vz = 0;
    p.invuln = PLAYER.respawnInvuln;
    this.setWeapon(p, this.channel.startWeapon, true);
    p.speedT = 0; p.shieldT = 0; p.rapidT = 0; p.damageT = 0; p.dashT = 0; p.dashCd = 0;
    // a blast of studio pyrotechnics clears some room
    for (const e of this.enemies) {
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
      if (d < 4.5) {
        this.damageEnemy(e, 40, -1, false);
        if (!e.dead && d > 0.01) { e.x += (dx / d) * 2; e.z += (dz / d) * 2; }
      }
    }
    for (const b of this.bullets) if (b.owner < 0 && Math.hypot(b.x - p.x, b.z - p.z) < 5) b.dead = true;
    this.emit({ type: 'respawn', p: p.id, x: p.x, z: p.z });
    this.emit({ type: 'explosion', x: p.x, z: p.z, r: 4.5, hostile: false });
  }

  hurtPlayer(p: Player, dmg: number, fromX: number, fromZ: number) {
    if (!p.alive || p.out || p.invuln > 0 || p.dashT > 0) return;
    if (this.phase === 'victory') return;
    const dx = p.x - fromX, dz = p.z - fromZ, d = Math.hypot(dx, dz) || 1;
    if (p.shieldT > 0) {
      p.shieldT = Math.max(0, p.shieldT - 3);
      p.invuln = 0.5;
      p.vx += (dx / d) * 8; p.vz += (dz / d) * 8;
      this.emit({ type: 'playerHit', p: p.id, x: p.x, z: p.z, shield: true });
      return;
    }
    p.hp -= dmg;
    this.hitsTaken++;
    p.invuln = PLAYER.invuln;
    p.vx += (dx / d) * 13; p.vz += (dz / d) * 13;
    this.addRatings(-RATINGS.hitLoss);
    this.emit({ type: 'playerHit', p: p.id, x: p.x, z: p.z, shield: false });
    if (p.hp <= 0) {
      p.hp = 0;
      p.alive = false;
      p.deaths++;
      p.lives--;
      this.addRatings(-RATINGS.deathLoss);
      this.combo = 0;
      this.emit({ type: 'playerDie', p: p.id, x: p.x, z: p.z });
      if (p.lives <= 0) { p.out = true; p.lives = 0; }
      else p.respawnT = PLAYER.respawn;
    }
  }

  private updatePlayer(p: Player, inp: PlayerInput, dt: number) {
    p.firing = Math.max(0, p.firing - dt);
    if (p.out) return;
    if (!p.alive) {
      p.respawnT -= dt;
      if (p.respawnT <= 0) this.respawn(p);
      return;
    }
    p.invuln = Math.max(0, p.invuln - dt);
    p.speedT = Math.max(0, p.speedT - dt);
    p.shieldT = Math.max(0, p.shieldT - dt);
    p.rapidT = Math.max(0, p.rapidT - dt);
    p.damageT = Math.max(0, p.damageT - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.fireCd -= dt;
    if (p.reloadT > 0) {
      p.reloadT -= dt;
      if (p.reloadT <= 0) {
        const w = weaponOf(this.channel, p.weapon);
        const n = Math.min(w.clip, p.reserve);
        p.clip = n;
        if (p.reserve !== Infinity) p.reserve -= n;
        p.reloadT = 0;
        this.emit({ type: 'reload', p: p.id, done: true });
      }
    }

    let mx = inp.mx, mz = inp.mz;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    const al = Math.hypot(inp.ax, inp.az);

    if (inp.dash && !p.dashHeld && p.dashCd <= 0 && p.dashT <= 0) {
      if (ml > 0.2) { p.dashX = mx; p.dashZ = mz; }
      else { p.dashX = p.aimX; p.dashZ = p.aimZ; }
      const dl = Math.hypot(p.dashX, p.dashZ) || 1;
      p.dashX /= dl; p.dashZ /= dl;
      p.dashT = PLAYER.dashTime;
      p.dashCd = PLAYER.dashCd;
      this.emit({ type: 'dash', p: p.id, x: p.x, z: p.z });
    }
    p.dashHeld = inp.dash;

    if (p.dashT > 0) {
      p.dashT -= dt;
      p.vx = p.dashX * PLAYER.dashSpeed;
      p.vz = p.dashZ * PLAYER.dashSpeed;
    } else {
      const sp = PLAYER.speed * (this.roundSpeed ? 1.18 : 1) * (p.speedT > 0 ? PLAYER.speedBoost : 1);
      const k = 1 - Math.exp(-PLAYER.accel * dt);
      p.vx += (mx * sp - p.vx) * k;
      p.vz += (mz * sp - p.vz) * k;
    }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    confine(this.arena, p, p.radius);
    p.moving = Math.min(1, Math.hypot(p.vx, p.vz) / PLAYER.speed);

    if (al > 0.25) { p.aimX = inp.ax / al; p.aimZ = inp.az / al; }
    else if (ml > 0.3 && !inp.fire) { p.aimX = mx / ml; p.aimZ = mz / ml; }

    if (inp.fire) this.fire(p);
  }

  private startReload(p: Player, w: WeaponDef) {
    if (p.reloadT > 0) return;
    if (p.reserve <= 0) { this.setWeapon(p, this.channel.startWeapon, true); return; }
    p.reloadT = w.reload / (p.rapidT > 0 ? PLAYER.rapidRate : 1);
    this.emit({ type: 'reload', p: p.id, done: false });
  }

  private fire(p: Player) {
    const w = weaponOf(this.channel, p.weapon);
    if (p.reloadT > 0 || p.fireCd > 0) return;
    if (p.clip <= 0) { this.startReload(p, w); return; }
    p.fireCd = 1 / (w.rate * (p.rapidT > 0 ? PLAYER.rapidRate : 1));
    p.firing = 0.12;
    const ox = p.x + p.aimX * 0.9, oz = p.z + p.aimZ * 0.9;
    const base = Math.atan2(p.aimX, p.aimZ);
    const dmg = w.dmg * (p.damageT > 0 ? PLAYER.damageMul : 1);
    const kind: Bullet['kind'] = w.kind === 'spread' ? 'pellet' : w.kind === 'launcher' ? 'charge' : w.kind === 'saw' ? 'saw' : 'rifle';
    // guns fire bullets; the ENERGY ROUNDS power-up turns them into energy bolts that hit twice as hard
    const energy = p.damageT > 0 && (kind === 'rifle' || kind === 'pellet');
    for (let i = 0; i < w.pellets; i++) {
      let a = base + (this.rng() - 0.5) * 2 * w.spread;
      if (w.pellets > 1) a += (i / (w.pellets - 1) - 0.5) * w.arc;
      const sp = w.speed * (w.pellets > 1 ? 0.88 + this.rng() * 0.24 : 1);
      this.bullets.push({
        kind, x: ox, z: oz, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp,
        life: w.life, dmg, radius: w.radius, owner: p.id, pierce: w.pierce || 0, hit: [], dead: false, energy,
      });
      p.shots++;
    }
    this.emit({ type: 'shoot', weapon: p.weapon, x: ox, z: oz, p: p.id, ax: p.aimX, az: p.aimZ, energy });
    p.clip -= 1;
    if (p.clip <= 0) this.startReload(p, w);
  }

  private setWeapon(p: Player, id: string, quiet = false) {
    const w = weaponOf(this.channel, id);
    if (p.weapon === id && id !== this.channel.startWeapon && !quiet) {
      p.reserve = Math.min(p.reserve + w.reserve + (w.clip - p.clip), w.reserve * 2);
    } else {
      p.reserve = w.reserve;
    }
    p.weapon = id;
    p.clip = w.clip;
    p.reloadT = 0;
    p.fireCd = Math.min(p.fireCd, 0.12);
  }

  // ---------------------------------------------------------------- damage
  damageEnemy(e: Enemy, dmg: number, by: number, hazard: boolean) {
    if (e.dead) return;
    e.hp -= dmg;
    e.hitFlash = 0.12;
    if (by >= 0) e.lastHitBy = by;
    if (e.hp <= 0) this.killEnemy(e, hazard, false);
  }

  private killEnemy(e: Enemy, hazard: boolean, selfDestruct: boolean) {
    if (e.dead) return;
    e.dead = true;
    const def = enemyOf(this.channel, e.type);
    const value = def.value * this.multiplier;
    const killer = e.lastHitBy >= 0 ? this.players[e.lastHitBy] : null;
    if (killer && !selfDestruct) { killer.kills++; killer.winnings += value; }
    if (!selfDestruct) {
      this.combo++;
      this.comboT = RATINGS.comboWindow;
      if (this.combo > this.bestCombo) this.bestCombo = this.combo;
      if (this.combo === 10 || this.combo === 25 || this.combo === 50 || this.combo === 100) {
        this.emit({ type: 'combo', count: this.combo });
      }
      this.addRatings(def.ratings * (1 + Math.min(this.combo, 30) * 0.035) + (hazard ? RATINGS.hazardBonus : 0));
      const r = this.rng();
      if (def.behaviour === 'charger') this.spawnPickup('star', e.x, e.z);
      else if (r < 0.2) this.spawnPickup('token', e.x, e.z);
      else if (r < 0.255) this.spawnPickup('star', e.x, e.z);
    }
    this.emit({ type: 'enemyDie', enemy: e.type, x: e.x, z: e.z, hazard, value: killer && !selfDestruct ? value : 0, p: e.lastHitBy, big: def.behaviour === 'charger' });
    if (def.behaviour === 'bomber' && !selfDestruct) {
      // a shot bomber goes off in the crowd: bad news for its friends only
      this.emit({ type: 'explosion', x: e.x, z: e.z, r: ENEMY_TUNE.bomberChain, hostile: false });
      for (const o of this.enemies) {
        if (o.dead) continue;
        const d = Math.hypot(o.x - e.x, o.z - e.z);
        if (d < ENEMY_TUNE.bomberChain + o.radius) {
          if (e.lastHitBy >= 0) o.lastHitBy = e.lastHitBy;
          this.damageEnemy(o, ENEMY_TUNE.bomberChainDmg, e.lastHitBy, true);
        }
      }
    }
  }

  private damageBoss(b: Boss, dmg: number, by: number) {
    if (b.dead || b.state === 'enter' || b.state === 'dying') return;
    b.hp -= dmg * (b.state === 'stun' ? 1.5 : 1);
    b.hitFlash = 0.1;
    const frac = b.hp / b.maxHp;
    const stage = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    if (stage > b.stage) {
      b.stage = stage as 1 | 2 | 3;
      this.emit({ type: 'bossStage', stage });
      this.addRatings(15);
      this.prizeShower(5);
    }
    if (b.hp <= 0) {
      b.hp = 0;
      b.state = 'dying';
      b.t = 0;
      const def = this.channel.boss;
      const p = by >= 0 ? this.players[by] : null;
      const value = def.value * this.multiplier;
      if (p) { p.kills++; p.winnings += value; }
      else for (const q of this.players) q.winnings += Math.round(value / this.players.length);
      this.addRatings(40);
      this.bullets.length = 0;
      this.drops.length = 0;
      for (const e of this.enemies) this.killEnemy(e, false, true);
    }
  }

  private explode(x: number, z: number, r: number, dmg: number, by: number, stun = 0) {
    this.emit({ type: 'explosion', x, z, r, hostile: false, spotlight: stun > 0 });
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < r + e.radius) {
        this.damageEnemy(e, dmg * (1 - 0.5 * Math.min(1, d / r)), by, false);
        if (!e.dead && stun > 0) e.dazed = Math.max(e.dazed, stun * (e.radius > 1 ? 0.5 : 1));
      }
    }
    const b = this.boss;
    if (b && !b.dead && Math.hypot(b.x - x, b.z - z) < r + b.radius) this.damageBoss(b, dmg, by);
  }

  // ---------------------------------------------------------------- bullets
  private updateBullets(dt: number) {
    const a = this.arena;
    const launcher = this.channel.weapons.find(w => w.kind === 'launcher');
    const blast = launcher?.blast ?? 3.2, stun = launcher?.stun ?? 0;
    for (const b of this.bullets) {
      if (b.dead) continue;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.life -= dt;
      let gone = b.life <= 0;
      if (!gone && !inside(a, b.x, b.z) && !inDoorway(a, b.x, b.z, 0.3)) gone = true;
      if (gone) {
        b.dead = true;
        if (b.kind === 'charge') {
          const pos = { x: b.x, z: b.z };
          confine(a, pos, 0.2);
          this.explode(pos.x, pos.z, blast, b.dmg, b.owner, stun);
        }
        continue;
      }
      if (b.owner >= 0) {
        const owner = this.players[b.owner];
        let hit = false;
        for (const e of this.enemies) {
          if (e.dead) continue;
          const dx = e.x - b.x, dz = e.z - b.z, rr = e.radius + b.radius;
          if (dx * dx + dz * dz >= rr * rr) continue;
          if (b.kind === 'saw') {
            if (b.hit.includes(e.uid)) continue;
            b.hit.push(e.uid);
            this.damageEnemy(e, b.dmg, b.owner, false);
            owner.hits++;
            this.emit({ type: 'hit', x: b.x, z: b.z, big: false });
            if (--b.pierce < 0) { b.dead = true; break; }
            continue;
          }
          hit = true;
          if (b.kind !== 'charge') {
            this.damageEnemy(e, b.dmg, b.owner, false);
            // a little shove sells the impact
            const sp = Math.hypot(b.vx, b.vz) || 1;
            const push = e.radius > 1 ? 0.05 : 0.22;
            e.x += (b.vx / sp) * push; e.z += (b.vz / sp) * push;
          }
          break;
        }
        const boss = this.boss;
        if (!hit && !b.dead && boss && !boss.dead && boss.state !== 'enter' && boss.state !== 'dying') {
          const dx = boss.x - b.x, dz = boss.z - b.z, rr = boss.radius + b.radius;
          if (dx * dx + dz * dz < rr * rr) {
            hit = true;
            if (b.kind !== 'charge') this.damageBoss(boss, b.dmg, b.owner);
          }
        }
        if (hit) {
          b.dead = true;
          owner.hits++;
          if (b.kind === 'charge') this.explode(b.x, b.z, blast, b.dmg, b.owner, stun);
          else this.emit({ type: 'hit', x: b.x, z: b.z, big: false });
        }
      } else {
        for (const p of this.players) {
          if (!p.alive || p.out) continue;
          const dx = p.x - b.x, dz = p.z - b.z, rr = p.radius * 0.8 + b.radius;
          if (dx * dx + dz * dz < rr * rr) {
            if (p.dashT <= 0) {
              b.dead = true;
              this.hurtPlayer(p, 1, b.x - b.vx * 0.1, b.z - b.vz * 0.1);
            }
            break;
          }
        }
      }
    }
  }

  private hostileShot(x: number, z: number, dx: number, dz: number, speed: number, kind: 'enemy' | 'orb' = 'enemy') {
    this.bullets.push({
      kind, x, z, vx: dx * speed, vz: dz * speed, life: 7, dmg: 1,
      radius: kind === 'orb' ? 0.42 : 0.34, owner: -1, pierce: 0, hit: [], dead: false,
    });
  }

  // ---------------------------------------------------------------- pickups
  private updatePickups(dt: number) {
    for (const pk of this.pickups) {
      pk.age += dt;
      pk.life -= dt;
      if (pk.life <= 0) { pk.dead = true; continue; }
      const isPrize = pk.kind === 'token' || pk.kind === 'star';
      for (const p of this.players) {
        if (!p.alive || p.out) continue;
        const dx = p.x - pk.x, dz = p.z - pk.z, d = Math.hypot(dx, dz);
        if (isPrize && d < 3.2 && d > 0.01 && pk.age > 0.25) {
          const pull = (3.2 - d) * 6 * dt;
          pk.x += (dx / d) * pull; pk.z += (dz / d) * pull;
        }
        if (d < 1.15 && pk.age > 0.15) { this.collect(p, pk); break; }
      }
    }
    // regular deliveries while the cameras are rolling
    if (this.phase === 'wave' || this.phase === 'boss') {
      this.powerT -= dt;
      if (this.powerT <= 0) {
        this.powerT = (this.phase === 'boss' ? 6.5 : 8.5) + this.rng() * 3;
        const what = this.rollDelivery();
        let pt = { x: 0, z: 0 };
        for (let tries = 0; tries < 8; tries++) {
          pt = randomPoint(this.arena, this.rng, 3);
          if (!this.boss || Math.hypot(pt.x - this.boss.x, pt.z - this.boss.z) > 4.5) break;
        }
        if (what.startsWith('weapon:')) this.spawnPickup('weapon', pt.x, pt.z, what.slice(7));
        else this.spawnPickup(what as PickupKind, pt.x, pt.z);
      }
    }
  }

  private rollDelivery(): string {
    const list = this.channel.deliveries;
    const hurt = this.players.some(p => !p.out && p.hp < p.maxHp);
    const lowLives = this.players.some(p => p.lives < PLAYER.lives);
    let total = 0;
    for (const [, w] of list) total += w;
    for (let tries = 0; tries < 6; tries++) {
      let r = this.rng() * total;
      let pick = list[0][0];
      for (const [k, w] of list) { r -= w; if (r <= 0) { pick = k; break; } }
      if (pick === 'medkit' && !hurt) continue;
      if (pick === 'life' && !lowLives) continue;
      return pick;
    }
    return list[0][0];
  }

  private collect(p: Player, pk: Pickup) {
    pk.dead = true;
    let text = '';
    switch (pk.kind) {
      case 'token': case 'star': {
        const v = pk.value * this.multiplier;
        p.winnings += v;
        this.addRatings(RATINGS.prizeGain * (pk.kind === 'star' ? 2 : 1));
        text = this.money(v);
        break;
      }
      case 'weapon':
        this.setWeapon(p, pk.weapon);
        text = weaponOf(this.channel, pk.weapon).name;
        break;
      case 'medkit': p.hp = Math.min(p.maxHp, p.hp + 3); text = 'MED KIT'; break;
      case 'speed': p.speedT = PLAYER.speedTime; text = 'SPEED BOOST'; break;
      case 'shield': p.shieldT = PLAYER.shieldTime; text = 'TEMP SHIELD'; break;
      case 'life': p.lives++; text = 'EXTRA LIFE'; break;
      case 'power': {
        // the clapperboard: a random effect
        const r = this.rng();
        if (r < 0.4) { p.rapidT = PLAYER.rapidTime; text = 'RAPID FIRE!'; }
        else if (r < 0.8) { p.damageT = PLAYER.damageTime; text = 'ENERGY ROUNDS!'; }
        else {
          text = 'CUT!';
          this.emit({ type: 'explosion', x: p.x, z: p.z, r: 30, hostile: false });
          for (const e of this.enemies) { e.lastHitBy = p.id; this.damageEnemy(e, 90, p.id, false); if (!e.dead) e.dazed = 1.5; }
          for (const b of this.bullets) if (b.owner < 0) b.dead = true;
          if (this.boss) this.damageBoss(this.boss, 160, p.id);
        }
        break;
      }
      case 'crate': {
        const specials = this.channel.weapons.filter(w => w.id !== this.channel.startWeapon);
        this.setWeapon(p, specials[Math.floor(this.rng() * specials.length)].id);
        for (const q of this.players) if (q.alive) q.hp = q.maxHp;
        p.winnings += 1000 * this.multiplier;
        text = pk.label ? `BROUGHT TO YOU BY ${pk.label}!` : 'MYSTERY CRATE!';
        break;
      }
    }
    this.emit({ type: 'pickup', p: p.id, kind: pk.kind, x: pk.x, z: pk.z, text });
  }

  // ---------------------------------------------------------------- hazards
  private updateHazards(dt: number) {
    const active = this.phase === 'wave' || this.phase === 'boss';
    const T = HAZARD_TUNE;
    // zap panels: every few seconds a handful charge up
    this.zapT -= dt;
    if (active && this.zapT <= 0 && this.zapCount > 0) {
      this.zapT = this.phase === 'boss' ? T.zapEveryBoss : T.zapEvery;
      const idle = this.hazards.filter(h => h.kind === 'zap' && h.state === 'idle') as ZapPanel[];
      for (let i = 0; i < this.zapCount && idle.length; i++) {
        const panel = idle.splice(Math.floor(this.rng() * idle.length), 1)[0];
        panel.state = 'warn';
        panel.t = T.zapWarn;
        this.emit({ type: 'hazard', hazard: 'zap', x: panel.x, z: panel.z, warn: true });
      }
    }
    this.flameT -= dt;
    if (active && this.flameT <= 0) {
      this.flameT = T.flameEvery;
      const jets = this.hazards.filter(h => h.kind === 'flame' && h.enabled) as FlameJet[];
      // pairs take turns
      jets.forEach((j, i) => {
        if (Math.floor(i / 2) === this.flameFlip % 2 || jets.length <= 2) {
          if (j.state === 'idle') { j.state = 'warn'; j.t = T.flameWarn; this.emit({ type: 'hazard', hazard: 'flame', x: j.x, z: j.z, warn: true }); }
        }
      });
      this.flameFlip++;
    }

    for (const h of this.hazards) {
      if (h.kind === 'zap') {
        if (h.state === 'idle') continue;
        h.t -= dt;
        if (h.state === 'warn' && h.t <= 0) {
          h.state = 'on'; h.t = T.zapOn;
          this.emit({ type: 'hazard', hazard: 'zap', x: h.x, z: h.z, warn: false });
        } else if (h.state === 'on') {
          if (h.t <= 0) { h.state = 'idle'; continue; }
          for (const p of this.players) {
            if (p.alive && Math.abs(p.x - h.x) < h.hw && Math.abs(p.z - h.z) < h.hh) this.hurtPlayer(p, 1, h.x, h.z);
          }
          for (const e of this.enemies) {
            if (!e.dead && Math.abs(e.x - h.x) < h.hw && Math.abs(e.z - h.z) < h.hh) this.damageEnemy(e, 70 * dt, -1, true);
          }
        }
      } else if (h.kind === 'saw') {
        if (!h.enabled || !active) { h.state = 'idle'; continue; }
        if (h.state === 'idle') {
          h.t -= dt;
          if (h.t <= 0) {
            h.state = 'warn'; h.t = T.sawWarn;
            h.u = h.dir > 0 ? 0 : 1;
            h.x = h.ax + (h.bx - h.ax) * h.u; h.z = h.az + (h.bz - h.az) * h.u;
            this.emit({ type: 'hazard', hazard: 'saw', x: h.x, z: h.z, warn: true });
          }
          continue;
        }
        if (h.state === 'warn') {
          h.t -= dt;
          if (h.t <= 0) { h.state = 'on'; h.passes = 0; this.emit({ type: 'hazard', hazard: 'saw', x: h.x, z: h.z, warn: false }); }
          continue;
        }
        const len = Math.hypot(h.bx - h.ax, h.bz - h.az);
        h.u += (h.dir * h.speed * dt) / len;
        if (h.u > 1 || h.u < 0) {
          h.u = clamp(h.u, 0, 1);
          h.dir = -h.dir;
          if (++h.passes >= T.sawPasses) { h.state = 'idle'; h.t = T.sawRest + this.rng() * 1.5; }
        }
        h.x = h.ax + (h.bx - h.ax) * h.u;
        h.z = h.az + (h.bz - h.az) * h.u;
        for (const p of this.players) {
          if (p.alive && Math.hypot(p.x - h.x, p.z - h.z) < h.radius + p.radius * 0.7) this.hurtPlayer(p, 1, h.x, h.z);
        }
        for (const e of this.enemies) {
          if (!e.dead && Math.hypot(e.x - h.x, e.z - h.z) < h.radius + e.radius) this.damageEnemy(e, 260 * dt, -1, true);
        }
      } else {
        if (!h.enabled || h.state === 'idle') { h.angle = h.base; if (!h.enabled) h.state = 'idle'; continue; }
        h.t -= dt;
        if (h.state === 'warn') {
          if (h.t <= 0) { h.state = 'on'; h.t = T.flameOn; this.emit({ type: 'hazard', hazard: 'flame', x: h.x, z: h.z, warn: false }); }
          continue;
        }
        if (h.t <= 0) { h.state = 'idle'; continue; }
        h.angle = h.base + Math.sin((T.flameOn - h.t) * 2.2) * h.sweep;
        const dx = Math.sin(h.angle), dz = Math.cos(h.angle);
        const test = (x: number, z: number, r: number) => {
          const t = clamp((x - h.x) * dx + (z - h.z) * dz, 0.8, h.len);
          const ex = x - (h.x + dx * t), ez = z - (h.z + dz * t);
          return ex * ex + ez * ez < (r + 0.55) * (r + 0.55);
        };
        for (const p of this.players) if (p.alive && test(p.x, p.z, p.radius * 0.7)) this.hurtPlayer(p, 1, h.x, h.z);
        for (const e of this.enemies) if (!e.dead && test(e.x, e.z, e.radius)) this.damageEnemy(e, 90 * dt, -1, true);
      }
    }
  }

  private updateDrops(dt: number) {
    for (const d of this.drops) {
      d.t -= dt;
      if (d.t > 0) continue;
      d.dead = true;
      this.emit({ type: 'dropLand', x: d.x, z: d.z, r: d.r });
      for (const p of this.players) {
        if (p.alive && Math.hypot(p.x - d.x, p.z - d.z) < d.r + p.radius * 0.5) this.hurtPlayer(p, 2, d.x, d.z);
      }
      for (const e of this.enemies) {
        if (!e.dead && Math.hypot(e.x - d.x, e.z - d.z) < d.r + e.radius) this.damageEnemy(e, 90, -1, true);
      }
    }
  }

  // ---------------------------------------------------------------- enemies
  private updateEnemy(e: Enemy, dt: number) {
    if (e.dead) return;
    const base = enemyOf(this.channel, e.type);
    const def = { speed: base.speed * this.diff.speed, touch: base.touch };
    const T = ENEMY_TUNE;
    e.age += dt;
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.cd -= dt;
    let tvx = 0, tvz = 0; // target velocity

    if (e.dazed > 0 && e.entered) {
      // seeing stars after a spotlight charge
      e.dazed -= dt;
      if (e.state === 'charge' || e.state === 'windup' || e.state === 'aim') e.state = 'move';
    } else if (!e.entered) {
      const dx = e.doorX - e.x, dz = e.doorZ - e.z, d = Math.hypot(dx, dz);
      if (d < 0.4) { e.entered = true; e.state = 'move'; }
      else { tvx = (dx / d) * def.speed * 1.15; tvz = (dz / d) * def.speed * 1.15; }
    } else {
      const target = this.nearestPlayer(e.x, e.z);
      let tx = 0, tz = 0;
      if (target) { tx = target.x; tz = target.z; }
      const dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz) || 0.001;
      const nx = dx / d, nz = dz / d;
      switch (base.behaviour) {
        case 'chaser': {
          // approach with a slight personal curve so the crowd fans out
          const a = e.bias * Math.min(1, d / 8);
          const c = Math.cos(a), s = Math.sin(a);
          tvx = (nx * c - nz * s) * def.speed; tvz = (nz * c + nx * s) * def.speed;
          break;
        }
        case 'zigzag': {
          const wob = Math.sin(e.age * 5.5 + e.phase) * 0.9 * Math.min(1, d / 5);
          tvx = (nx - nz * wob) * def.speed; tvz = (nz + nx * wob) * def.speed;
          break;
        }
        case 'shooter': {
          if (e.state === 'aim') {
            e.t -= dt;
            e.dirX = nx; e.dirZ = nz;
            if (e.t <= 0) {
              e.state = 'move';
              e.cd = T.shooterCd + this.rng() * 0.8;
              if (target) {
                this.hostileShot(e.x + nx * 0.8, e.z + nz * 0.8, nx, nz, T.shotSpeed);
                this.emit({ type: 'enemyShoot', x: e.x, z: e.z });
              }
            }
          } else {
            const want = T.shooterRange;
            const radial = d > want + 2 ? 1 : d < want - 2.5 ? -1 : 0;
            tvx = (nx * radial - nz * e.side * 0.7) * def.speed;
            tvz = (nz * radial + nx * e.side * 0.7) * def.speed;
            if (e.cd <= 0 && target && d < want + 6) { e.state = 'aim'; e.t = T.shooterAim; }
          }
          break;
        }
        case 'charger': {
          if (e.state === 'windup') {
            e.t -= dt;
            if (e.t > 0.25) { e.dirX = nx; e.dirZ = nz; }
            if (e.t <= 0) { e.state = 'charge'; e.t = T.chargerCharge; }
          } else if (e.state === 'charge') {
            e.t -= dt;
            tvx = e.dirX * T.chargerSpeed; tvz = e.dirZ * T.chargerSpeed;
          } else if (e.state === 'stun') {
            e.t -= dt;
            if (e.t <= 0) e.state = 'move';
          } else {
            tvx = nx * def.speed; tvz = nz * def.speed;
            if (target && d < T.chargerTrigger && e.cd <= 0) {
              e.state = 'windup'; e.t = T.chargerWind; e.dirX = nx; e.dirZ = nz;
            }
          }
          break;
        }
        case 'bomber': {
          if (e.state === 'fuse') {
            e.t -= dt;
            tvx = nx * def.speed * 0.35; tvz = nz * def.speed * 0.35;
            if (e.t <= 0) {
              this.emit({ type: 'explosion', x: e.x, z: e.z, r: T.bomberBlast, hostile: true });
              for (const p of this.players) {
                if (p.alive && Math.hypot(p.x - e.x, p.z - e.z) < T.bomberBlast + p.radius * 0.5) this.hurtPlayer(p, 2, e.x, e.z);
              }
              this.killEnemy(e, false, true);
              for (const o of this.enemies) {
                if (!o.dead && Math.hypot(o.x - e.x, o.z - e.z) < T.bomberBlast) this.damageEnemy(o, 40, -1, true);
              }
              return;
            }
          } else {
            const wob = Math.sin(e.age * 3 + e.phase) * 0.35;
            tvx = (nx - nz * wob) * def.speed; tvz = (nz + nx * wob) * def.speed;
            if (target && d < T.bomberTrigger) { e.state = 'fuse'; e.t = T.bomberFuse; }
          }
          break;
        }
      }
    }

    const k = 1 - Math.exp(-(e.state === 'charge' ? 30 : 9) * dt);
    e.vx += (tvx - e.vx) * k;
    e.vz += (tvz - e.vz) * k;
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    if (e.entered) {
      const hitWall = confine(this.arena, e, e.radius);
      if (e.state === 'charge' && (e.t <= 0 || hitWall)) {
        e.state = 'stun'; e.t = hitWall ? T.chargerStun : 0.4; e.cd = T.chargerCd;
        if (hitWall) this.emit({ type: 'hit', x: e.x, z: e.z, big: true });
      }
    }
    // face the way it is going (or aiming)
    let fx = e.vx, fz = e.vz;
    if (e.state === 'aim' || e.state === 'windup' || e.state === 'stun') { fx = e.dirX; fz = e.dirZ; }
    if (fx * fx + fz * fz > 0.05) {
      const want = Math.atan2(fx, fz);
      let diff = want - e.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      e.facing += diff * Math.min(1, dt * 12);
    }

    // contact damage
    if (def.touch > 0 && e.state !== 'stun' && e.dazed <= 0) {
      for (const p of this.players) {
        if (!p.alive || p.out) continue;
        const rr = e.radius + p.radius - 0.12;
        const dx = p.x - e.x, dz = p.z - e.z;
        if (dx * dx + dz * dz < rr * rr) this.hurtPlayer(p, e.state === 'charge' ? 2 : def.touch, e.x, e.z);
      }
    }
  }

  private separateEnemies() {
    const es = this.enemies;
    for (let i = 0; i < es.length; i++) {
      const a = es[i];
      if (a.dead) continue;
      for (let j = i + 1; j < es.length; j++) {
        const b = es[j];
        if (b.dead) continue;
        const dx = b.x - a.x, dz = b.z - a.z, rr = a.radius + b.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), push = (rr - d) * 0.5;
        const wa = b.radius * b.radius, wb = a.radius * a.radius, ws = wa + wb;
        const ux = dx / d, uz = dz / d;
        a.x -= ux * push * 2 * (wa / ws); a.z -= uz * push * 2 * (wa / ws);
        b.x += ux * push * 2 * (wb / ws); b.z += uz * push * 2 * (wb / ws);
      }
    }
    const boss = this.boss;
    if (boss && !boss.dead) {
      for (const e of es) {
        const dx = e.x - boss.x, dz = e.z - boss.z, d = Math.hypot(dx, dz), rr = e.radius + boss.radius;
        if (d < rr && d > 0.001) { e.x = boss.x + (dx / d) * rr; e.z = boss.z + (dz / d) * rr; }
      }
    }
  }

  // ---------------------------------------------------------------- boss
  private updateBoss(b: Boss, dt: number) {
    if (b.dead) return;
    const def = this.channel.boss;
    b.hitFlash = Math.max(0, b.hitFlash - dt);
    b.t += dt;
    const target = this.nearestPlayer(b.x, b.z);
    const fast = b.stage === 3 ? 1.35 : b.stage === 2 ? 1.15 : 1;
    const rim = () => ({ x: b.x + b.aimX * (b.radius + 0.3), z: b.z + b.aimZ * (b.radius + 0.3) });
    const aimAt = (p: Player | null) => {
      if (!p) return;
      const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 1;
      b.aimX = dx / d; b.aimZ = dz / d;
    };
    const idle = () => { b.state = 'idle'; b.t = 0; };
    let drift = true;

    switch (b.state) {
      case 'enter': {
        // the desk lifts off its stage and glides out over the floor
        drift = false;
        const st = this.arena.stage;
        const k = Math.min(1, b.t / 2.2), ease = k * k * (3 - 2 * k);
        b.x = st.x + (0 - st.x) * ease;
        b.z = st.z + (-3.5 - st.z) * ease;
        if (b.t > 2.2) {
          idle();
          this.emit({ type: 'bossSlam', x: b.x, z: b.z });
          for (const p of this.players) {
            if (p.alive && Math.hypot(p.x - b.x, p.z - b.z) < b.radius + 2) this.hurtPlayer(p, 1, b.x, b.z);
          }
        }
        return;
      }
      case 'idle': {
        aimAt(target);
        if (b.t > 1.3 / fast) {
          const list = def.phases[b.stage - 1];
          const attack: BossAttack = list[b.pattern % list.length];
          b.pattern++;
          b.state = (attack === 'beam' ? 'beamWarn' : attack === 'charge' ? 'chargeWind' : attack) as BossState;
          b.t = 0; b.shotT = 0; b.count = 0;
          this.emit({ type: 'bossAttack', attack, name: def.attackNames[attack] || '', x: b.x, z: b.z });
        }
        break;
      }
      case 'fan': {
        aimAt(target);
        b.shotT -= dt;
        if (b.shotT <= 0 && b.t > 0.4) {
          b.shotT = 0.5 / fast;
          const base = Math.atan2(b.aimX, b.aimZ);
          const n = b.stage === 1 ? 5 : 7;
          const o = rim();
          for (let i = 0; i < n; i++) {
            const a = base + (i / (n - 1) - 0.5) * 0.75;
            this.hostileShot(o.x, o.z, Math.sin(a), Math.cos(a), def.orbSpeed * 1.15, 'orb');
          }
          this.emit({ type: 'enemyShoot', x: o.x, z: o.z });
        }
        if (b.t > 3.2) idle();
        break;
      }
      case 'ring': {
        drift = false;
        b.shotT -= dt;
        if (b.shotT <= 0 && b.t > 0.5 && b.count < 3 + (b.stage - 1)) {
          b.shotT = 0.62 / fast;
          const n = 16 + b.stage * 2;
          const off = b.count * (Math.PI / n);
          for (let i = 0; i < n; i++) {
            const a = off + (i / n) * Math.PI * 2;
            this.hostileShot(b.x + Math.sin(a) * b.radius, b.z + Math.cos(a) * b.radius, Math.sin(a), Math.cos(a), def.orbSpeed * 0.82, 'orb');
          }
          b.count++;
          this.emit({ type: 'enemyShoot', x: b.x, z: b.z });
        }
        if (b.t > 3.4) idle();
        break;
      }
      case 'spiral': {
        drift = false;
        b.shotT -= dt;
        b.angle += dt * 2.3;
        if (b.shotT <= 0 && b.t > 0.4) {
          b.shotT = 0.1;
          for (let arm = 0; arm < 3; arm++) {
            const a = b.angle + (arm * Math.PI * 2) / 3;
            this.hostileShot(b.x + Math.sin(a) * b.radius, b.z + Math.cos(a) * b.radius, Math.sin(a), Math.cos(a), def.orbSpeed, 'orb');
          }
          if (b.count++ % 4 === 0) this.emit({ type: 'enemyShoot', x: b.x, z: b.z });
        }
        if (b.t > 4) idle();
        break;
      }
      case 'beamWarn': {
        // Rating Beam: a wide cone of light, shown on the floor before it burns
        drift = false;
        b.beamHalf = b.stage === 3 ? 0.42 : 0.34;
        if (b.t < 0.75) { aimAt(target); b.beamAngle = Math.atan2(b.aimX, b.aimZ); }
        if (b.t > 1.15) { b.state = 'beam'; b.t = 0; this.emit({ type: 'bossBeam', x: b.x, z: b.z }); }
        break;
      }
      case 'beam': {
        drift = false;
        for (const p of this.players) {
          if (!p.alive || p.out) continue;
          const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz);
          if (d > b.beamLen || d < b.radius * 0.6) continue;
          let da = Math.atan2(dx, dz) - b.beamAngle;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          if (Math.abs(da) < b.beamHalf) this.hurtPlayer(p, 2, b.x, b.z);
        }
        if (b.t > 0.75) idle();
        break;
      }
      case 'chargeWind': {
        drift = false;
        if (b.t < 0.65) aimAt(target);
        b.vx *= Math.exp(-8 * dt); b.vz *= Math.exp(-8 * dt);
        if (b.t > 0.95) { b.state = 'charge'; b.t = 0; }
        break;
      }
      case 'charge': {
        drift = false;
        const sp = 21;
        b.vx = b.aimX * sp; b.vz = b.aimZ * sp;
        const probe = { x: b.x + b.vx * dt, z: b.z + b.vz * dt };
        if (confine(this.arena, probe, b.radius) || b.t > 1.3) {
          b.state = 'stun'; b.t = 0; b.vx = 0; b.vz = 0;
          this.emit({ type: 'bossSlam', x: b.x, z: b.z });
          const n = 14;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            this.hostileShot(b.x + Math.sin(a) * b.radius, b.z + Math.cos(a) * b.radius, Math.sin(a), Math.cos(a), def.orbSpeed * 0.8, 'orb');
          }
        }
        break;
      }
      case 'stun':
        drift = false;
        b.vx = 0; b.vz = 0;
        if (b.t > 1.5) idle();
        break;
      case 'summon': {
        // Ad Break: the staff are sent on while the Host takes a breather
        drift = false;
        if (b.count === 0 && b.t > 0.5) {
          b.count = 1;
          const n = Math.round((b.stage === 3 ? 7 : 5) * this.scale);
          const doors = this.arena.doors;
          for (let i = 0; i < n; i++) {
            if (this.enemies.length < 40) this.spawnEnemy(def.summon[i % def.summon.length], doors[(this.doorRR++) % doors.length].id);
          }
        }
        if (b.t > 1.6) idle();
        break;
      }
      case 'drop': {
        // Studio Drop: flight cases fall from the lighting rig on to marked spots
        drift = false;
        const total = (b.stage === 3 ? 7 : 5) + (this.numPlayers > 1 ? 2 : 0);
        b.shotT -= dt;
        if (b.shotT <= 0 && b.count < total) {
          b.shotT = 0.28;
          const live = this.players.filter(p => p.alive && !p.out);
          let pt: { x: number; z: number };
          if (live.length && b.count % 2 === 0) {
            const p = live[(b.count / 2) % live.length | 0];
            pt = { x: p.x + p.vx * 0.5, z: p.z + p.vz * 0.5 };
            confine(this.arena, pt, 1.5);
          } else pt = randomPoint(this.arena, this.rng, 2);
          this.drops.push({ x: pt.x, z: pt.z, t: 1.25, r: 2.3, dead: false });
          b.count++;
        }
        if (b.t > total * 0.28 + 1.5) idle();
        break;
      }
      case 'dying':
        drift = false;
        b.vx = 0; b.vz = 0;
        if (b.count < 9 && b.t > b.count * 0.26) {
          b.count++;
          this.emit({ type: 'explosion', x: b.x + (this.rng() - 0.5) * 4, z: b.z + (this.rng() - 0.5) * 4, r: 2.5, hostile: false });
        }
        if (b.t > 2.6) {
          b.dead = true;
          this.emit({ type: 'bossDie', x: b.x, z: b.z });
          this.emit({ type: 'explosion', x: b.x, z: b.z, r: 8, hostile: false });
        }
        return;
    }

    if (drift) {
      // wander between points on the floor, leaning towards the contestants
      if (Math.hypot(b.goalX - b.x, b.goalZ - b.z) < 0.8 || this.rng() < dt * 0.25) {
        const pt = randomPoint(this.arena, this.rng, b.radius + 2.5);
        b.goalX = pt.x * 0.8 + (target ? target.x * 0.2 : 0);
        b.goalZ = pt.z * 0.7 + (target ? target.z * 0.2 : 0);
      }
      const dx = b.goalX - b.x, dz = b.goalZ - b.z, d = Math.hypot(dx, dz) || 1;
      const sp = def.speed * fast;
      const k = 1 - Math.exp(-3 * dt);
      b.vx += ((dx / d) * sp - b.vx) * k;
      b.vz += ((dz / d) * sp - b.vz) * k;
    } else if (b.state !== 'charge') {
      b.vx *= Math.exp(-6 * dt); b.vz *= Math.exp(-6 * dt);
    }
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    confine(this.arena, b, b.radius);
    const want = b.state === 'beamWarn' || b.state === 'beam' ? b.beamAngle : Math.atan2(b.aimX, b.aimZ);
    let diff = want - b.facing;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    b.facing += diff * Math.min(1, dt * 7);

    for (const p of this.players) {
      if (!p.alive || p.out) continue;
      if (Math.hypot(p.x - b.x, p.z - b.z) < b.radius + p.radius - 0.1) this.hurtPlayer(p, def.touch, b.x, b.z);
    }
  }

  /** Test helper: end the current round (or the boss) straight away. */
  debugSkip() {
    this.queue = [];
    for (const e of this.enemies) e.dead = true;
    this.enemies = [];
    if (this.boss && !this.boss.dead) this.damageBoss(this.boss, this.boss.hp + 1, 0);
  }

  /** How far a shot from here would travel before the wall (used for aiming lines). */
  reach(x: number, z: number, dx: number, dz: number): number { return rayToWall(this.arena, x, z, dx, dz); }

  // ---------------------------------------------------------------- results
  results(): Results {
    const avg = this.ratingsTime > 0 ? this.ratingsSum / this.ratingsTime : this.ratings;
    const total = this.players.reduce((s, p) => s + p.winnings, 0);
    const deaths = this.players.reduce((s, p) => s + p.deaths, 0);
    const victory = this.phase === 'victory';
    let score = avg * 0.6 + this.ratingsPeak * 0.2 + (victory ? 25 : this.wave * 5) - deaths * 4;
    score = clamp(score, 0, 100);
    const grade = !victory ? (score > 45 ? 'C' : 'D') : score > 86 ? 'S' : score > 76 ? 'A' : score > 64 ? 'B' : 'C';
    return {
      victory,
      players: this.players.map(p => ({
        winnings: p.winnings, kills: p.kills, deaths: p.deaths,
        accuracy: p.shots > 0 ? Math.min(1, p.hits / p.shots) : 0,
      })),
      total, peakRatings: this.ratingsPeak, avgRatings: avg, bestCombo: this.bestCombo,
      time: this.time, grade, wave: this.wave,
    };
  }
}
