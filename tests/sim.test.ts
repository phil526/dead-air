import { describe, expect, it } from 'vitest';
import { STUDIO_13 } from '../src/channels';
import { confine, corners, inDoorway, inside, rayToWall } from '../src/sim/arena';
import { weaponOf } from '../src/sim/channel';
import { botInput, runShow } from '../src/sim/bot';
import { NO_INPUT, World } from '../src/sim/world';
import type { PlayerInput } from '../src/sim/types';

const CH = STUDIO_13;
const A = CH.arena;
const make = (players = 1, seed = 1) => new World({ channel: CH, players, seed });
const step = (w: World, secs: number, inputs: PlayerInput[] = [NO_INPUT, NO_INPUT]) => {
  for (let i = 0; i < Math.round(secs * 60); i++) w.step(1 / 60, inputs);
};
const input = (o: Partial<PlayerInput>): PlayerInput => ({ ...NO_INPUT, ...o });
/** Holds the show before round 1 so nothing interferes with a test. */
const hold = (w: World) => { w.phase = 'intro'; w.phaseT = -1000; };

describe('Studio 13 floor', () => {
  it('is eight-sided with four doors, two beside the stage and one each side', () => {
    expect(corners(A).length).toBe(8);
    expect(A.doors.map(d => d.id).sort()).toEqual(['E', 'NE', 'NW', 'W']);
    for (const d of A.doors) {
      expect(Math.hypot(d.nx, d.nz)).toBeCloseTo(1, 5);
      expect(inside(A, d.x + d.nx * 2, d.z + d.nz * 2)).toBe(true);     // the normal points on to the floor
      expect(inside(A, d.x - d.nx * 2, d.z - d.nz * 2)).toBe(false);
      expect(inDoorway(A, d.x - d.nx * 2, d.z - d.nz * 2)).toBe(true);  // staff queue behind it
    }
    expect(A.stage.z).toBeLessThan(-A.hh);                              // the Host's stage is behind the north wall
  });

  it('cuts the corners off', () => {
    expect(inside(A, A.hw - 0.5, A.hh - 0.5)).toBe(false);
    expect(inside(A, A.hw - 0.5, 0)).toBe(true);
    const o = { x: A.hw, z: A.hh };
    expect(confine(A, o, 0.6)).toBe(true);
    expect(inside(A, o.x, o.z, 0.59)).toBe(true);
    expect(rayToWall(A, 0, 0, 1, 0)).toBeCloseTo(A.hw, 5);
    expect(rayToWall(A, 5, 0, Math.SQRT1_2, Math.SQRT1_2)).toBeCloseTo((A.hw + A.hh - A.chamfer - 5) / Math.SQRT2, 5);   // the cut corner
  });

  it('keeps every hazard on the floor', () => {
    for (const h of CH.hazards) {
      if (h.kind === 'zap') for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) expect(inside(A, h.x + sx * h.hw, h.z + sz * h.hh)).toBe(true);
      else if (h.kind === 'saw') { expect(inside(A, h.ax, h.az, h.radius)).toBe(true); expect(inside(A, h.bx, h.bz, h.radius)).toBe(true); }
      else expect(inside(A, h.x, h.z, 0.5)).toBe(true);
    }
  });
});

describe('contestants', () => {
  it('move with the stick and stay inside the arena', () => {
    const w = make();
    step(w, 5, [input({ mx: 1 })]);
    expect(w.players[0].x).toBeCloseTo(A.hw - w.players[0].radius, 3);
    step(w, 5, [input({ mz: -1 })]);
    expect(inside(A, w.players[0].x, w.players[0].z, w.players[0].radius - 0.01)).toBe(true);
    expect(w.players[0].z).toBeLessThan(-3);
  });

  it('start with the Rating Rifle, which never reloads and never runs dry', () => {
    const w = make();
    hold(w);
    const p = w.players[0];
    expect(p.weapon).toBe('rifle');
    step(w, 0.5, [input({ ax: 1, fire: true })]);
    expect(w.bullets.length).toBeGreaterThan(2);
    expect(w.bullets.every(b => b.vx > 0 && Math.abs(b.vz) < b.vx * 0.2)).toBe(true);
    const def = weaponOf(CH, 'rifle');
    w.events.length = 0;
    const before = p.shots;
    let paused = 0;
    for (let t = 0; t < 10; t += 1 / 60) { w.step(1 / 60, [input({ ax: 1, fire: true })]); if (p.reloadT > 0) paused++; }
    // ten seconds with the trigger held: every shot its rate of fire allows (7.5 a second at 60 steps
    // a second), with no gap for a reload. The old 30-shot magazine managed about 64.
    expect(p.shots - before).toBeGreaterThanOrEqual(Math.floor(10 * def.rate * 0.9));
    expect(paused).toBe(0);
    expect(w.events.some(e => e.type === 'reload')).toBe(false);
    expect(p.clip).toBe(Infinity);
    expect(p.reserve).toBe(Infinity);
    expect(p.weapon).toBe('rifle');
  });

  it('dash with a cooldown and cannot be hurt while dashing', () => {
    const w = make();
    const p = w.players[0];
    step(w, 2);
    const x0 = p.x;
    w.step(1 / 60, [input({ mx: 1, dash: true })]);
    expect(p.dashT).toBeGreaterThan(0);
    w.hurtPlayer(p, 1, 0, 0);
    expect(p.hp).toBe(p.maxHp);
    step(w, 0.3, [input({ mx: 1, dash: true })]);
    expect(p.x - x0).toBeGreaterThan(4);
    expect(p.dashCd).toBeGreaterThan(0);
  });

  it('lose a life at zero health, respawn, and go out when lives run out', () => {
    const w = make();
    const p = w.players[0];
    step(w, 2);
    p.invuln = 0;
    w.hurtPlayer(p, 99, 0, 0);
    expect(p.alive).toBe(false);
    expect(p.lives).toBe(2);
    step(w, 3);
    expect(p.alive).toBe(true);
    expect(p.hp).toBe(p.maxHp);
    p.lives = 1; p.invuln = 0;
    w.hurtPlayer(p, 99, 0, 0);
    step(w, 0.1);
    expect(p.out).toBe(true);
    expect(w.phase).toBe('gameover');
    step(w, 4);
    expect(w.finished).toBe(true);
    expect(w.results().victory).toBe(false);
  });
});

describe('weapons and pick-ups', () => {
  it('has the four approved weapons', () => {
    expect(CH.weapons.map(w => w.name)).toEqual(['RATING RIFLE', 'SHOWGUN', 'SPOTLIGHT LAUNCHER', 'BUZZSAW CANNON']);
  });

  it('each special weapon has a magazine and spare ammo, then hands back the rifle', () => {
    for (const id of ['showgun', 'launcher', 'buzzsaw']) {
      const w = make(1, 2);
      hold(w);
      const p = w.players[0];
      const def = weaponOf(CH, id);
      w.spawnPickup('weapon', p.x, p.z, id);
      step(w, 0.5);
      expect(p.weapon).toBe(id);
      expect(p.clip).toBe(def.clip);
      expect(p.reserve).toBe(def.reserve);
      step(w, 40, [input({ ax: 1, fire: true })]);
      expect(p.weapon).toBe('rifle');
      expect(p.shots).toBeGreaterThanOrEqual((def.clip + def.reserve) * def.pellets);
    }
  });

  it('the Showgun fires a fan of pellets', () => {
    const w = make(1, 3);
    hold(w);
    const p = w.players[0];
    w.spawnPickup('weapon', p.x, p.z, 'showgun');
    step(w, 0.4);
    w.step(1 / 60, [input({ ax: 1, fire: true })]);
    expect(w.bullets.filter(b => b.kind === 'pellet').length).toBe(weaponOf(CH, 'showgun').pellets);
  });

  it('the Spotlight Launcher blasts and stuns', () => {
    const w = make(1, 4);
    step(w, 4);
    hold(w);
    const p = w.players[0];
    w.spawnPickup('weapon', p.x, p.z, 'launcher');
    step(w, 0.4);
    expect(w.enemies.length).toBeGreaterThan(0);
    const big = w.enemies[0];
    big.entered = true; big.state = 'move'; big.hp = big.maxHp = 500; big.x = p.x + 5; big.z = p.z; big.vx = big.vz = 0;
    w.events.length = 0;
    step(w, 0.6, [input({ ax: 1, fire: true })]);
    expect(w.events.some(e => e.type === 'explosion' && e.spotlight)).toBe(true);
    expect(big.hp).toBeLessThan(500);
    expect(big.dazed).toBeGreaterThan(0);
  });

  it('a Buzzsaw disc cuts through a line of enemies', () => {
    const w = make(1, 5);
    w.players[0].invuln = 1e9;
    step(w, 6);
    hold(w);
    const p = w.players[0];
    p.x = -6; p.z = 2;
    w.spawnPickup('weapon', p.x, p.z, 'buzzsaw');
    step(w, 0.4);
    const es = w.enemies.slice(0, 3);
    expect(es.length).toBe(3);
    es.forEach((e, i) => { e.entered = true; e.state = 'move'; e.hp = e.maxHp = 500; e.dazed = 9; e.x = p.x + 3 + i * 1.6; e.z = p.z; e.vx = e.vz = 0; });
    w.step(1 / 60, [input({ ax: 1, fire: true })]);
    step(w, 0.5);
    expect(es.every(e => e.hp < 500)).toBe(true);
  });

  it('rating tokens and star points pay out with the score multiplier, in pounds', () => {
    const w = make(1, 3);
    const p = w.players[0];
    w.ratings = 45;                                // x3
    expect(w.multiplier).toBe(3);
    w.spawnPickup('star', p.x, p.z);
    step(w, 0.4);
    expect(p.winnings).toBe(1500);
    expect(w.money(p.winnings)).toBe('£1,500');
  });

  it('med kit, shield, speed and extra life do what they say', () => {
    const w = make(1, 4);
    const p = w.players[0];
    p.hp = 1;
    for (const k of ['medkit', 'shield', 'speed', 'life'] as const) { w.spawnPickup(k, p.x, p.z); step(w, 0.4); }
    expect(p.hp).toBe(4);
    expect(p.shieldT).toBeGreaterThan(0);
    expect(p.speedT).toBeGreaterThan(0);
    expect(p.lives).toBe(4);
    p.invuln = 0;
    w.hurtPlayer(p, 1, 0, 0);
    expect(p.hp).toBe(4);                          // the shield took it
  });

  it('guns fire bullets, and the ENERGY ROUNDS power-up turns them into energy bolts that hit twice as hard', () => {
    const w = make(1, 3);
    hold(w);
    const p = w.players[0];
    expect(p.weapon).toBe('rifle');
    w.step(1 / 60, [input({ ax: 1, fire: true })]);
    const bullet = w.bullets[w.bullets.length - 1];
    expect(bullet.kind).toBe('rifle');
    expect(bullet.energy).toBe(false);                       // the default gun shoots bullets
    expect(bullet.dmg).toBe(weaponOf(CH, 'rifle').dmg);
    const shot = w.events.find(e => e.type === 'shoot');
    expect(shot && shot.type === 'shoot' && !shot.energy && shot.ax === 1).toBe(true);
    // the clapperboard power-up: one of its effects is ENERGY ROUNDS
    let seen = false;
    for (let seed = 1; seed <= 40 && !seen; seed++) {
      const v = make(1, seed);
      hold(v);
      const q = v.players[0];
      v.spawnPickup('power', q.x, q.z);
      step(v, 0.4);
      const ev = v.events.find(e => e.type === 'pickup' && e.kind === 'power');
      if (!(ev && ev.type === 'pickup' && ev.text === 'ENERGY ROUNDS!')) continue;
      seen = true;
      expect(q.damageT).toBeGreaterThan(8);
      v.step(1 / 60, [input({ ax: 1, fire: true })]);
      const bolt = v.bullets[v.bullets.length - 1];
      expect(bolt.energy).toBe(true);
      expect(bolt.dmg).toBe(weaponOf(CH, 'rifle').dmg * 2);
      step(v, 11);                                             // it wears off
      v.step(1 / 60, [input({ ax: 1, fire: true })]);
      expect(v.bullets[v.bullets.length - 1].energy).toBe(false);
    }
    expect(seen).toBe(true);
    // the Spotlight Launcher's charge is its own kind of shot, never an "energy round"
    p.damageT = 5;
    w.spawnPickup('weapon', p.x, p.z, 'launcher');
    step(w, 0.4);
    w.step(1 / 60, [input({ ax: 1, fire: true })]);
    const charge = w.bullets.find(b => b.kind === 'charge');
    expect(charge && charge.energy).toBe(false);
  });

  it('the power-up clapperboard and the mystery crate always do something', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const w = make(1, seed);
      hold(w);
      const p = w.players[0];
      w.spawnPickup('power', p.x, p.z);
      step(w, 0.4);
      const ev = w.events.find(e => e.type === 'pickup' && e.kind === 'power');
      expect(ev && ev.type === 'pickup' && ev.text.length > 0).toBe(true);
      w.spawnPickup('crate', p.x, p.z);
      step(w, 0.4);
      expect(p.weapon).not.toBe('rifle');
    }
  });
});

describe('the show', () => {
  it('runs three rounds with commercial breaks, then the boss', () => {
    const w = make(1, 5);
    step(w, 3);
    expect(w.phase).toBe('wave');
    const rewards: string[] = [];
    for (let i = 0; i < CH.waves.length; i++) {
      expect(w.wave).toBe(i);
      w.debugSkip();
      step(w, 0.1);
      expect(w.phase).toBe('clear');
      expect(w.pickups.some(p => p.kind === 'crate')).toBe(true);   // the break's mystery crate
      step(w, 6);
      expect(w.phase).toBe('break');
      expect(w.offers!.length).toBe(3);
      expect(new Set(w.offers!.map(o => o.advert)).size).toBe(3);
      rewards.push(w.offers![0].reward);
      w.chooseOffer(0);
      step(w, 0.1);
    }
    expect(rewards.length).toBe(3);
    expect(w.phase).toBe('bossIntro');
    step(w, 6);
    expect(w.boss).not.toBeNull();
    w.debugSkip();
    step(w, 12);
    expect(w.finished).toBe(true);
    expect(w.results().victory).toBe(true);
  });

  it('every sponsor reward works', () => {
    const run = (reward: string) => {
      const w = make(2, 8);
      step(w, 3);
      w.debugSkip();
      step(w, 6);
      w.offers = [{ advert: 'merch', reward: reward as any }];
      const before = w.players.map(p => ({ lives: p.lives, winnings: p.winnings }));
      w.chooseOffer(0);
      step(w, 0.1);
      return { w, before };
    };
    let r = run('life');
    expect(r.w.players.every((p, i) => p.lives === r.before[i].lives + 1)).toBe(true);
    r = run('bonus');
    expect(r.w.players.every((p, i) => p.winnings > r.before[i].winnings)).toBe(true);
    r = run('shield');
    expect(r.w.players.every(p => p.shieldT > 10)).toBe(true);
    r = run('speed');
    expect(r.w.roundSpeed).toBe(true);
    r = run('power');
    expect(r.w.players.every(p => p.weapon !== 'rifle')).toBe(true);
  });

  it('all five members of staff appear across the rounds', () => {
    const types = new Set(CH.waves.flatMap(wv => wv.groups.map(g => g.type)));
    expect([...types].sort()).toEqual(['bouncer', 'cameraman', 'hotpotato', 'runner', 'stagehand']);
    expect(CH.enemies.map(e => e.name)).toEqual(['STAGEHAND', 'RUNNER', 'CAMERAMAN', 'BOUNCER', 'HOT POTATO']);
  });

  it('staff come on through every door and end up on the floor', () => {
    const w = make(1, 11);
    w.players[0].invuln = 1e9;
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 40; i++) {
      w.step(1 / 60, [NO_INPUT]);
      for (const e of w.enemies) { seen.add(e.door); if (e.entered) expect(inside(A, e.x, e.z, e.radius - 0.02)).toBe(true); }
    }
    expect([...seen].sort()).toEqual(['E', 'NE', 'NW', 'W']);
    expect(w.enemies.some(e => e.entered)).toBe(true);
  });

  it('ratings rise with knockouts, fall when hurt, and a full meter triggers a sponsor drop', () => {
    const w = make(1, 6);
    step(w, 4);
    const r0 = w.ratings;
    for (let i = 0; i < 30 && w.enemies.length; i++) w.damageEnemy(w.enemies[0], 999, 0, false), step(w, 0.05);
    expect(w.ratings).toBeGreaterThan(r0);
    const r1 = w.ratings;
    w.players[0].invuln = 0;
    w.hurtPlayer(w.players[0], 1, 0, 0);
    expect(w.ratings).toBeLessThan(r1);
    w.ratings = 99.5;
    w.events.length = 0;
    while (!w.enemies.length) step(w, 0.2);
    w.damageEnemy(w.enemies[0], 999, 0, false);
    expect(w.events.some(e => e.type === 'sponsorDrop')).toBe(true);
    expect(w.pickups.some(p => p.kind === 'crate')).toBe(true);
  });

  it('every hazard warns before it switches on, and hurts contestants and staff alike', () => {
    const w = make(1, 7);
    step(w, 3);
    const p = w.players[0];
    const zap = w.hazards.find(h => h.kind === 'zap')!;
    if (zap.kind !== 'zap') throw new Error('no panel');
    p.x = zap.x; p.z = zap.z; p.invuln = 0;
    zap.state = 'warn'; zap.t = 0.5;
    step(w, 0.3);
    expect(p.hp).toBe(p.maxHp);                    // a warning does no harm
    step(w, 0.4);
    expect(zap.state).toBe('on');
    expect(p.hp).toBe(p.maxHp - 1);

    const saw = w.hazards.find(h => h.kind === 'saw')!;
    if (saw.kind !== 'saw') throw new Error('no rail');
    saw.enabled = true; saw.state = 'idle'; saw.t = 0.01;
    w.events.length = 0;
    step(w, 0.1);
    expect(saw.state).toBe('warn');
    expect(w.events.some(e => e.type === 'hazard' && e.hazard === 'saw' && e.warn)).toBe(true);
    step(w, 1.5);
    expect(saw.state).toBe('on');
    const u0 = saw.u;
    step(w, 0.3);
    expect(saw.u).not.toBe(u0);

    const jet = w.hazards.find(h => h.kind === 'flame')!;
    if (jet.kind !== 'flame') throw new Error('no jet');
    jet.enabled = true; jet.state = 'warn'; jet.t = 0.2;
    step(w, 0.3);
    expect(jet.state).toBe('on');
  });

  it('the Host fights from his hover desk in three stages with all his attacks', () => {
    const w = make(1, 21);
    w.players[0].invuln = 1e9;
    step(w, 3);
    for (let i = 0; i < CH.waves.length; i++) { w.debugSkip(); step(w, 6); w.chooseOffer(0); step(w, 0.1); }
    step(w, 6);
    const b = w.boss!;
    expect(b.state).not.toBe('enter');
    expect(inside(A, b.x, b.z)).toBe(true);
    const seen = new Set<string>();
    const stages = new Set<number>();
    for (let i = 0; i < 60 * 170 && !b.dead; i++) {
      w.step(1 / 60, [NO_INPUT]);
      for (const e of w.events) if (e.type === 'bossAttack') seen.add(e.attack);
      w.events.length = 0;
      stages.add(b.stage);
      if (i % 600 === 599 && b.hp > b.maxHp * 0.1) (w as any).damageBoss(b, b.maxHp * 0.08, -1);   // wear him down over time
      expect(inside(A, b.x, b.z, b.radius - 0.05)).toBe(true);
    }
    expect([...stages].sort()).toEqual([1, 2, 3]);
    expect([...seen].sort()).toEqual(['beam', 'charge', 'drop', 'fan', 'ring', 'spiral', 'summon']);
  });

  it('restart round puts the show back to the start of the current round', () => {
    const w = make(1, 9);
    step(w, 3);
    w.debugSkip(); step(w, 6); w.chooseOffer(0); step(w, 0.5);
    expect(w.wave).toBe(1);
    const cp = w.checkpoint!;
    expect(cp.wave).toBe(1);
    w.players[0].winnings += 99999;
    const again = new World({ channel: CH, players: 1, seed: 10, checkpoint: cp });
    expect(again.players[0].winnings).toBe(cp.players[0].winnings);
    step(again, 2);
    expect(again.phase).toBe('wave');
    expect(again.wave).toBe(1);
  });

  it('a scripted contestant can win a whole show, alone or as a pair', () => {
    const solo = runShow(CH, 1, 1234, 0.8);
    expect(solo.results().victory).toBe(true);
    const duo = runShow(CH, 2, 4321, 0.8);
    expect(duo.results().victory).toBe(true);
    expect(duo.players.every(p => p.kills > 0)).toBe(true);
  });

  it('is deterministic for a given seed', () => {
    const a = runShow(CH, 1, 99, 0.6), b = runShow(CH, 1, 99, 0.6);
    expect(a.results()).toEqual(b.results());
    expect(botInput(a, 0)).toEqual(botInput(b, 0));
  });
});
