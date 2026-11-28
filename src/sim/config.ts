// Engine-wide gameplay tuning that every channel shares. Anything that
// belongs to one studio (arena, enemies, weapons, hazards, rounds, boss,
// adverts) lives in that channel's data file under src/channels.

export type Difficulty = 'easy' | 'normal' | 'hard';
export const DIFFICULTY: Record<Difficulty, { label: string; count: number; speed: number; hp: number; boss: number }> = {
  easy: { label: 'EASY', count: 0.75, speed: 0.9, hp: 6, boss: 0.8 },
  normal: { label: 'NORMAL', count: 1, speed: 1, hp: 5, boss: 1 },
  hard: { label: 'HARD', count: 1.3, speed: 1.1, hp: 4, boss: 1.3 },
};

export const PLAYER = {
  radius: 0.6,
  speed: 9.2,
  accel: 20,        // higher = snappier
  lives: 3,
  invuln: 1.2,
  respawn: 2.2,
  respawnInvuln: 2.6,
  dashSpeed: 24,
  dashTime: 0.17,
  dashCd: 1.3,
  speedBoost: 1.35,
  speedTime: 9,
  shieldTime: 9,
  rapidTime: 8, rapidRate: 1.6,
  damageTime: 10, damageMul: 2,       // ENERGY ROUNDS: rifle and Showgun shots become energy bolts
};

export const ENEMY_TUNE = {
  maxAlive: 64,
  shooterRange: 9, shooterCd: 2.5, shooterAim: 0.55, shotSpeed: 10.5,
  chargerTrigger: 9, chargerWind: 0.75, chargerCharge: 0.85, chargerSpeed: 15.5, chargerStun: 1.1, chargerCd: 2.6,
  bomberTrigger: 2.3, bomberFuse: 0.6, bomberBlast: 3.2, bomberChain: 2.7, bomberChainDmg: 60,
};

export const HAZARD_TUNE = {
  zapWarn: 1.25, zapOn: 1.5, zapEvery: 5.2, zapEveryBoss: 4.2,
  sawWarn: 1.3, sawPasses: 2, sawRest: 3.2,
  flameWarn: 1.0, flameOn: 2.4, flameEvery: 5.5,
};

export const RATINGS = {
  start: 20,
  decay: 3.3,          // points per second once the crowd gets bored
  decayDelay: 1.4,
  hitLoss: 9,
  deathLoss: 22,
  comboWindow: 2.0,
  hazardBonus: 3.5,
  prizeGain: 1.2,
  dropAt: 100,         // a full meter triggers a sponsor drop
  afterDrop: 55,
};

export const PICKUP_LIFE = 11;
export const TOKEN_VALUE = 100;
export const STAR_VALUE = 500;
export const BONUS_VALUE = 5000;
/** How long the commercial break's grab-what-you-can moment lasts before the adverts. */
export const CLEAR_TIME = 5.2;
