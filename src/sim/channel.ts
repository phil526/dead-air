// What a "channel" (a level of the show) is made of. The simulation, renderer,
// audio and interface all read a ChannelDef; none of them know about any one
// studio. A new channel is a new data file in src/channels plus its art.

export interface DoorDef {
  id: string;
  x: number; z: number;     // centre of the opening, on the wall line
  nx: number; nz: number;   // unit normal pointing into the arena
}

/** An eight-sided floor centred on the origin: x across the screen, z towards the camera. */
export interface ArenaDef {
  hw: number;               // half width (x)
  hh: number;               // half depth (z)
  chamfer: number;          // how much each corner is cut off, measured along the walls
  doorHalf: number;         // half width of each door opening
  doors: DoorDef[];
  /** The presenter's stage, outside the north wall. */
  stage: { x: number; z: number; r: number };
  tile: number;             // floor tile size (for scenery and hazard panels)
}

export type WeaponKind = 'bullet' | 'spread' | 'launcher' | 'saw';
export interface WeaponDef {
  id: string;
  name: string;
  blurb: string;
  kind: WeaponKind;
  rate: number;             // shots per second
  dmg: number;              // per projectile
  speed: number;
  life: number;             // seconds a projectile lasts (range = speed * life)
  clip: number;             // shots before a reload; Infinity for a weapon that never reloads
  reserve: number;          // spare shots carried; Infinity for the starting weapon
  reload: number;           // seconds
  spread: number;           // random spread in radians
  pellets: number;
  arc: number;              // total fan angle when there are several pellets
  radius: number;
  blast?: number;           // launcher: blast radius
  stun?: number;            // launcher: seconds enemies are dazed
  pierce?: number;          // saw: how many enemies a disc cuts through
}

export type EnemyBehaviour = 'chaser' | 'zigzag' | 'shooter' | 'charger' | 'bomber';
export interface EnemyDef {
  id: string;
  name: string;
  behaviour: EnemyBehaviour;
  model: string;            // asset name (see docs/ASSET_MANIFEST.md)
  hp: number; speed: number; radius: number;
  value: number;            // winnings per knockout
  ratings: number;          // audience rating gained per knockout
  touch: number;            // contact damage
}

export type HazardDef =
  | { kind: 'zap'; x: number; z: number; hw: number; hh: number }
  | { kind: 'saw'; ax: number; az: number; bx: number; bz: number; speed: number; radius: number }
  | { kind: 'flame'; x: number; z: number; base: number; sweep: number; len: number };

export interface SpawnGroup { t: number; type: string; count: number; door: string | 'all'; gap: number }
export interface WaveDef { name: string; sub: string; groups: SpawnGroup[]; zap: number; saws: number; flames: number }

export type BossAttack = 'fan' | 'ring' | 'spiral' | 'beam' | 'charge' | 'summon' | 'drop';
export interface BossDef {
  id: string;
  name: string;             // as shown on the health bar
  title: string;            // boss intro line
  model: string;
  hp: number; radius: number; speed: number;
  value: number; touch: number; orbSpeed: number;
  /** Attack rotation for each of the three damage stages. */
  phases: [BossAttack[], BossAttack[], BossAttack[]];
  /** Names shown when an attack starts. */
  attackNames: Partial<Record<BossAttack, string>>;
  /** Enemy ids sent in by a summon, in order. */
  summon: string[];
}

export type RewardId = 'speed' | 'shield' | 'life' | 'bonus' | 'power';
export interface AdvertDef {
  id: string;
  sponsor: string;
  slogan: string;
  art: string;              // picture name
  rewards: RewardId[];      // what this sponsor can hand out
}
export interface RewardDef { id: RewardId; title: string; desc: string }

/** On-air reactions of the presenter: picture name and caption. */
export type Reaction = 'welcome' | 'laugh' | 'interesting' | 'down' | 'twist' | 'hmm' | 'winner' | 'gameover';

export interface PresenterDef {
  name: string;
  reactions: Record<Reaction, { art: string; caption: string }>;
  breakArt: string;
  breakCaption: string;
  /** The intro screen: [seconds into the welcome routine, what he says from then on], in order. */
  intro: [number, string][];
}

export interface ChannelDef {
  id: string;
  number: number;
  name: string;
  intro: { text: string; sub: string };
  currency: string;
  arena: ArenaDef;
  startWeapon: string;
  weapons: WeaponDef[];
  enemies: EnemyDef[];
  hazards: HazardDef[];
  waves: WaveDef[];
  boss: BossDef;
  adverts: AdvertDef[];
  rewards: RewardDef[];
  sponsors: string[];
  presenter: PresenterDef;
  /** Scheduled deliveries: [pick-up, weight]. "weapon:<id>" drops that weapon. */
  deliveries: [string, number][];
}

export const weaponOf = (ch: ChannelDef, id: string): WeaponDef => ch.weapons.find(w => w.id === id) || ch.weapons[0];
export const enemyOf = (ch: ChannelDef, id: string): EnemyDef => ch.enemies.find(e => e.id === id) || ch.enemies[0];
