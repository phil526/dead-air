// CHANNEL 01: STUDIO 13. Everything that makes this level this level.
// Names, captions and adverts come from the approved Studio 13 art pack
// (art/approved/studio13); numbers are gameplay tuning.
import type { ChannelDef, SpawnGroup } from '../sim/channel';

const g = (t: number, type: string, count: number, door: string, gap = 0.45): SpawnGroup => ({ t, type, count, door, gap });
const D = Math.SQRT1_2;

export const STUDIO_13: ChannelDef = {
  id: 'studio13',
  number: 1,
  name: 'STUDIO 13',
  intro: { text: 'LIVE FROM STUDIO 13', sub: "IT'S DEAD AIR!" },
  currency: '£',

  // Sheet 09: an eight-sided floor, the Host's stage at the top, two doors
  // flanking the stage and one on each side. Every door is in view.
  arena: {
    hw: 15, hh: 9.5, chamfer: 5, doorHalf: 2.2, tile: 1.5,
    doors: [
      { id: 'NW', x: -12.5, z: -7, nx: D, nz: D },
      { id: 'NE', x: 12.5, z: -7, nx: -D, nz: D },
      { id: 'W', x: -15, z: 0.4, nx: 1, nz: 0 },
      { id: 'E', x: 15, z: 0.4, nx: -1, nz: 0 },
    ],
    stage: { x: 0, z: -14.1, r: 4.4 },
  },

  // Sheet 08. The Rating Rifle is the weapon every contestant starts with. It has no magazine:
  // it never reloads and never runs dry (Philip, 0.15). The three pick-ups keep theirs.
  startWeapon: 'rifle',
  weapons: [
    { id: 'rifle', name: 'RATING RIFLE', blurb: 'Balanced automatic rifle. Reliable and versatile.', kind: 'bullet',
      rate: 8, dmg: 10, speed: 38, life: 1.0, clip: Infinity, reserve: Infinity, reload: 0, spread: 0.035, pellets: 1, arc: 0, radius: 0.3 },
    { id: 'showgun', name: 'SHOWGUN', blurb: 'High-damage shotgun. Great for crowd control.', kind: 'spread',
      rate: 2.3, dmg: 13, speed: 34, life: 0.44, clip: 6, reserve: 24, reload: 0.95, spread: 0.03, pellets: 7, arc: 0.62, radius: 0.28 },
    { id: 'launcher', name: 'SPOTLIGHT LAUNCHER', blurb: 'Fires explosive spotlight charges that stun and blast enemies.', kind: 'launcher',
      rate: 1.5, dmg: 70, speed: 22, life: 2.2, clip: 3, reserve: 12, reload: 1.2, spread: 0, pellets: 1, arc: 0, radius: 0.42, blast: 3.4, stun: 1.6 },
    { id: 'buzzsaw', name: 'BUZZSAW CANNON', blurb: 'Short-range shredder. Mows down groups up close.', kind: 'saw',
      rate: 6, dmg: 16, speed: 21, life: 0.5, clip: 20, reserve: 60, reload: 0.85, spread: 0.05, pellets: 1, arc: 0, radius: 0.55, pierce: 4 },
  ],

  // Sheet 04: the five members of staff.
  enemies: [
    { id: 'stagehand', name: 'STAGEHAND', behaviour: 'chaser', model: 'enemy_stagehand', hp: 20, speed: 4.3, radius: 0.62, value: 50, ratings: 1.5, touch: 1 },
    { id: 'runner', name: 'RUNNER', behaviour: 'zigzag', model: 'enemy_runner', hp: 10, speed: 7.6, radius: 0.52, value: 75, ratings: 1.8, touch: 1 },
    { id: 'cameraman', name: 'CAMERAMAN', behaviour: 'shooter', model: 'enemy_cameraman', hp: 34, speed: 3.2, radius: 0.66, value: 150, ratings: 2.6, touch: 1 },
    { id: 'bouncer', name: 'BOUNCER', behaviour: 'charger', model: 'enemy_bouncer', hp: 190, speed: 2.5, radius: 1.2, value: 400, ratings: 6, touch: 2 },
    { id: 'hotpotato', name: 'HOT POTATO', behaviour: 'bomber', model: 'enemy_hotpotato', hp: 24, speed: 5.4, radius: 0.62, value: 125, ratings: 2.4, touch: 0 },
  ],

  // Sheet 10: Zap Panels (2 x 3 tiles), Saw Rails and Flame Jets.
  hazards: [
    { kind: 'zap', x: -7, z: -3.6, hw: 2.25, hh: 1.5 },
    { kind: 'zap', x: 7, z: -3.6, hw: 2.25, hh: 1.5 },
    { kind: 'zap', x: 0, z: -5.4, hw: 2.25, hh: 1.5 },
    { kind: 'zap', x: -8.5, z: 5.3, hw: 2.25, hh: 1.5 },
    { kind: 'zap', x: 8.5, z: 5.3, hw: 2.25, hh: 1.5 },
    { kind: 'zap', x: 0, z: 6.2, hw: 2.25, hh: 1.5 },
    { kind: 'saw', ax: -11, az: 2.9, bx: 11, bz: 2.9, speed: 8, radius: 1.0 },
    { kind: 'saw', ax: 7.5, az: -7.5, bx: -7.5, bz: -7.5, speed: 8, radius: 1.0 },
    { kind: 'flame', x: 12.4, z: 5.4, base: Math.atan2(-12.4, -5.4), sweep: 0.5, len: 8.5 },
    { kind: 'flame', x: -12.4, z: 5.4, base: Math.atan2(12.4, -5.4), sweep: 0.5, len: 8.5 },
    { kind: 'flame', x: -6.6, z: -8.4, base: Math.atan2(6.6, 8.4), sweep: 0.5, len: 8.5 },
    { kind: 'flame', x: 6.6, z: -8.4, base: Math.atan2(-6.6, 8.4), sweep: 0.5, len: 8.5 },
  ],

  // Three escalating rounds. "SURVIVAL WAVE" is the round type on the approved HUD sheet.
  waves: [
    {
      name: 'ROUND 1', sub: 'SURVIVAL WAVE', zap: 2, saws: 0, flames: 0,
      groups: [
        g(1.0, 'stagehand', 6, 'NW'), g(5.0, 'stagehand', 6, 'NE'), g(9.5, 'runner', 4, 'E'),
        g(13.5, 'stagehand', 7, 'W'), g(14.5, 'stagehand', 4, 'E'),
        g(20, 'runner', 5, 'NW'), g(21, 'stagehand', 6, 'NE'),
        g(27, 'stagehand', 12, 'all', 0.3), g(33, 'runner', 8, 'all', 0.35),
        g(39, 'stagehand', 14, 'all', 0.28), g(42, 'runner', 4, 'W'),
      ],
    },
    {
      name: 'ROUND 2', sub: 'SURVIVAL WAVE', zap: 3, saws: 1, flames: 0,
      groups: [
        g(1.0, 'stagehand', 8, 'all', 0.3), g(4.5, 'cameraman', 2, 'NW', 0.8), g(8, 'runner', 6, 'W'),
        g(11, 'hotpotato', 3, 'E', 0.7), g(14, 'stagehand', 10, 'all', 0.3), g(18, 'cameraman', 3, 'NE', 0.8),
        g(22, 'hotpotato', 4, 'all', 0.6), g(25, 'runner', 8, 'all', 0.3),
        g(30, 'stagehand', 14, 'all', 0.26), g(33, 'cameraman', 3, 'all', 0.7),
        g(38, 'hotpotato', 5, 'all', 0.5), g(41, 'stagehand', 12, 'all', 0.26), g(45, 'runner', 8, 'all', 0.3),
        g(49, 'cameraman', 4, 'all', 0.6),
      ],
    },
    {
      name: 'ROUND 3', sub: 'SURVIVAL WAVE', zap: 4, saws: 2, flames: 4,
      groups: [
        g(1.0, 'stagehand', 10, 'all', 0.28), g(3.5, 'bouncer', 1, 'NW'), g(7, 'runner', 8, 'all', 0.3),
        g(10, 'cameraman', 3, 'all', 0.7), g(13, 'hotpotato', 4, 'all', 0.5), g(17, 'stagehand', 14, 'all', 0.25),
        g(20, 'bouncer', 1, 'E'), g(21, 'bouncer', 1, 'W'), g(25, 'runner', 10, 'all', 0.28),
        g(29, 'cameraman', 4, 'all', 0.6), g(32, 'hotpotato', 6, 'all', 0.45), g(36, 'stagehand', 16, 'all', 0.22),
        g(40, 'bouncer', 2, 'NE', 1.5), g(44, 'runner', 10, 'all', 0.26), g(47, 'cameraman', 4, 'all', 0.6),
        g(51, 'stagehand', 16, 'all', 0.22), g(54, 'hotpotato', 6, 'all', 0.4), g(57, 'bouncer', 1, 'NW'),
      ],
    },
  ],

  // Host sheet: the Showmaster on his hover desk, three damage stages and four
  // signature attacks. The brief adds fan / ring projectiles, a charge and staff summons.
  boss: {
    id: 'host', name: 'THE HOST', title: 'BOSS ALERT!', model: 'boss_host',
    hp: 3000, radius: 2.5, speed: 2.4, value: 25000, touch: 2, orbSpeed: 8.5,
    phases: [
      ['fan', 'ring'],
      ['fan', 'beam', 'ring', 'summon', 'charge'],
      ['spiral', 'drop', 'beam', 'summon', 'charge', 'ring'],
    ],
    attackNames: { beam: 'RATING BEAM', summon: 'AD BREAK', drop: 'STUDIO DROP', ring: 'AUDIENCE SURGE' },
    summon: ['stagehand', 'stagehand', 'stagehand', 'runner', 'hotpotato'],
  },

  // Sheet 07: the four fake commercials and the five possible break rewards.
  adverts: [
    { id: 'turboboost', sponsor: 'TURBOBOOST ENERGY DRINK', slogan: 'MORE SPEED, MORE AIRTIME!', art: 'ad_turboboost', rewards: ['speed'] },
    { id: 'cleancam', sponsor: 'CLEANCAM LENS WIPES', slogan: 'KEEP IT BROADCAST CLEAN!', art: 'ad_cleancam', rewards: ['shield'] },
    { id: 'merch', sponsor: 'DEAD AIR MERCH', slogan: 'OFFICIAL SHOW GEAR!', art: 'ad_merch', rewards: ['power', 'life'] },
    { id: 'audienceplus', sponsor: 'AUDIENCE PLUS+', slogan: 'BIGGER CROWDS, HIGHER RATINGS!', art: 'ad_audienceplus', rewards: ['bonus', 'life'] },
  ],
  rewards: [
    { id: 'speed', title: 'SPEED BOOST', desc: 'Run faster for the whole of the next round' },
    { id: 'shield', title: 'TEMP SHIELD', desc: 'Start the next round behind a shield' },
    { id: 'life', title: '+1 EXTRA LIFE', desc: 'One more life for every contestant' },
    { id: 'bonus', title: 'BONUS POINTS', desc: 'A cash bonus and a ratings boost' },
    { id: 'power', title: 'RANDOM POWER-UP', desc: 'A mystery weapon, fully loaded' },
  ],
  sponsors: ['TURBOBOOST', 'CLEANCAM', 'DEAD AIR MERCH', 'AUDIENCE PLUS+'],

  // Sheet 06: the Host's eight on-air reactions and their call-outs.
  presenter: {
    name: 'THE HOST',
    reactions: {
      welcome: { art: 'host_welcome', caption: 'WELCOME TO DEAD AIR!' },
      laugh: { art: 'host_laugh', caption: 'BIG LAUGHS!' },
      interesting: { art: 'host_interesting', caption: 'OH, INTERESTING...' },
      down: { art: 'host_down', caption: 'CONTESTANT DOWN!' },
      twist: { art: 'host_twist', caption: 'WHAT A TWIST!' },
      hmm: { art: 'host_hmm', caption: 'HMM...' },
      winner: { art: 'host_winner', caption: 'A WINNER!' },
      gameover: { art: 'host_gameover', caption: 'GAME OVER!' },
    },
    breakArt: 'host_staytuned',
    breakCaption: 'STAY TUNED!',
    // The intro screen: what he says, and when, during the 8 second 2D welcome clip
    // (tools/video/host_clip.py): he talks, presents, laughs, then waves the contestant on.
    // The first line is the approved WELCOME call-out.
    intro: [
      [0, 'WELCOME TO DEAD AIR!'],
      [1.9, 'LIVE FROM STUDIO 13!'],
      [3.5, 'PLEASE WELCOME OUR NEXT CONTESTANT!'],
      [5.1, 'COME ON DOWN!'],
    ],
  },

  deliveries: [
    ['weapon:showgun', 20], ['weapon:launcher', 15], ['weapon:buzzsaw', 15],
    ['medkit', 14], ['speed', 10], ['shield', 10], ['power', 9], ['life', 2],
  ],
};
