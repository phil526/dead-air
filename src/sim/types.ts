// Shared simulation types. The simulation has no rendering or browser
// dependencies so it can be tested headlessly or ported to another engine.
import type { BossAttack, RewardId } from './channel';

export type PickupKind = 'token' | 'star' | 'life' | 'shield' | 'speed' | 'power' | 'medkit' | 'crate' | 'weapon';
export type Phase =
  | 'intro' | 'wave' | 'clear' | 'break' | 'bossIntro' | 'boss' | 'victory' | 'gameover';

export interface PlayerInput {
  mx: number; mz: number;   // move vector, length 0..1
  ax: number; az: number;   // aim vector, length 0..1 (0 = keep facing)
  fire: boolean;
  dash: boolean;
}

export interface Player {
  id: number;
  x: number; z: number; vx: number; vz: number;
  aimX: number; aimZ: number;
  hp: number; maxHp: number; lives: number;
  alive: boolean; out: boolean;
  respawnT: number; invuln: number;
  weapon: string;           // weapon id
  clip: number; reserve: number; reloadT: number; fireCd: number;
  dashCd: number; dashT: number; dashX: number; dashZ: number; dashHeld: boolean;
  speedT: number; shieldT: number; rapidT: number; damageT: number;
  firing: number;           // > 0 just after a shot (for the renderer)
  moving: number;           // 0..1 movement amount (for animation)
  winnings: number; kills: number; shots: number; hits: number; deaths: number;
  radius: number;
}

export interface Enemy {
  uid: number;
  type: string;             // enemy id in the channel
  x: number; z: number; vx: number; vz: number;
  hp: number; maxHp: number; radius: number;
  facing: number;           // radians, 0 = +Z
  state: 'enter' | 'move' | 'aim' | 'windup' | 'charge' | 'stun' | 'fuse';
  t: number; cd: number;
  dirX: number; dirZ: number;
  bias: number; phase: number; side: number;
  hitFlash: number; age: number; dazed: number;
  entered: boolean;
  door: string; doorX: number; doorZ: number;
  lastHitBy: number;        // player id, or -1
  dead: boolean;
}

export interface Bullet {
  kind: 'rifle' | 'pellet' | 'charge' | 'saw' | 'enemy' | 'orb';
  /** A contestant's rifle or Showgun shot fired with the ENERGY ROUNDS power-up: a glowing bolt, not a bullet. */
  energy?: boolean;
  x: number; z: number; vx: number; vz: number;
  life: number; dmg: number; radius: number;
  owner: number;            // player id, or -1 for hostile shots
  pierce: number;           // enemies this shot can still pass through
  hit: number[];            // uids already cut (saw discs)
  dead: boolean;
}

export interface Pickup {
  uid: number;
  kind: PickupKind;
  weapon: string;           // for kind 'weapon'
  x: number; z: number;
  life: number; age: number;
  value: number;
  label: string;
  dead: boolean;
}

export type HazardState = 'idle' | 'warn' | 'on';
export type Hazard = ZapPanel | SawRail | FlameJet;

export interface ZapPanel {
  kind: 'zap';
  x: number; z: number; hw: number; hh: number;
  state: HazardState;
  t: number;
  enabled: boolean;
}

export interface SawRail {
  kind: 'saw';
  ax: number; az: number; bx: number; bz: number; // rail end points
  x: number; z: number;     // blade position
  u: number; dir: number; speed: number; radius: number;
  state: HazardState;
  t: number; passes: number;
  enabled: boolean;
}

export interface FlameJet {
  kind: 'flame';
  x: number; z: number;     // nozzle position
  base: number; sweep: number; angle: number; // radians
  len: number;
  state: HazardState;
  t: number;
  enabled: boolean;
}

/** Something heavy about to land (the boss's Studio Drop). */
export interface Drop { x: number; z: number; t: number; r: number; dead: boolean }

export type BossState =
  | 'enter' | 'idle' | 'fan' | 'ring' | 'spiral' | 'beamWarn' | 'beam' | 'chargeWind' | 'charge' | 'stun' | 'summon' | 'drop' | 'dying';

export interface Boss {
  x: number; z: number; vx: number; vz: number;
  hp: number; maxHp: number; radius: number;
  stage: 1 | 2 | 3;
  state: BossState;
  t: number; shotT: number; count: number;
  aimX: number; aimZ: number;
  goalX: number; goalZ: number;
  pattern: number; angle: number;
  beamAngle: number; beamHalf: number; beamLen: number;
  hitFlash: number; facing: number;
  dead: boolean;
}

/** One television in the commercial break: a sponsor and what it is giving away. */
export interface Offer { advert: string; reward: RewardId }

export interface Checkpoint {
  wave: number;
  ratings: number;
  players: { winnings: number; kills: number; shots: number; hits: number; deaths: number; lives: number; out: boolean }[];
  next: { speed: boolean; shield: boolean };
}

export type GameEvent =
  | { type: 'shoot'; weapon: string; x: number; z: number; p: number; ax: number; az: number; energy: boolean }
  | { type: 'reload'; p: number; done: boolean }
  | { type: 'hit'; x: number; z: number; big: boolean }
  | { type: 'enemyDie'; enemy: string; x: number; z: number; hazard: boolean; value: number; p: number; big: boolean }
  | { type: 'explosion'; x: number; z: number; r: number; hostile: boolean; spotlight?: boolean }
  | { type: 'enemyShoot'; x: number; z: number }
  | { type: 'playerHit'; p: number; x: number; z: number; shield: boolean }
  | { type: 'playerDie'; p: number; x: number; z: number }
  | { type: 'respawn'; p: number; x: number; z: number }
  | { type: 'dash'; p: number; x: number; z: number }
  | { type: 'pickup'; p: number; kind: PickupKind; x: number; z: number; text: string }
  | { type: 'pickupSpawn'; kind: PickupKind; x: number; z: number }
  | { type: 'waveStart'; wave: number; name: string }
  | { type: 'waveClear'; wave: number }
  | { type: 'break' }
  | { type: 'reward'; reward: RewardId; sponsor: string }
  | { type: 'bossIntro' }
  | { type: 'bossStage'; stage: number }
  | { type: 'bossAttack'; attack: BossAttack; name: string; x: number; z: number }
  | { type: 'bossSlam'; x: number; z: number }
  | { type: 'bossBeam'; x: number; z: number }
  | { type: 'dropLand'; x: number; z: number; r: number }
  | { type: 'bossDie'; x: number; z: number }
  | { type: 'hazard'; hazard: 'zap' | 'saw' | 'flame'; x: number; z: number; warn: boolean }
  | { type: 'combo'; count: number }
  | { type: 'ratings'; level: number; up: boolean }
  | { type: 'sponsorDrop'; sponsor: string; x: number; z: number }
  | { type: 'announce'; text: string; sub?: string; style?: 'round' | 'boss' | 'break' | 'small' }
  | { type: 'victory' }
  | { type: 'gameover' };
