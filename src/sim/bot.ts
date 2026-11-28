// A simple scripted contestant used by the automated tests, the balance runs
// and the match playing behind the menus.
// skill 0..1 controls how well it dodges and how often it fires.
import { enemyOf } from './channel';
import type { ChannelDef } from './channel';
import type { Difficulty } from './config';
import type { PlayerInput } from './types';
import { World } from './world';

export function botInput(world: World, id: number, skill = 0.7): PlayerInput {
  const p = world.players[id];
  const inp: PlayerInput = { mx: 0, mz: 0, ax: 0, az: 0, fire: false, dash: false };
  if (!p || !p.alive) return inp;
  const a = world.arena;

  // aim at the nearest threat
  let tx = 0, tz = 0, best = Infinity;
  for (const e of world.enemies) {
    const d = Math.hypot(e.x - p.x, e.z - p.z);
    if (d < best) { best = d; tx = e.x; tz = e.z; }
  }
  const boss = world.boss;
  if (boss && !boss.dead && boss.state !== 'enter') {
    const d = Math.hypot(boss.x - p.x, boss.z - p.z) - boss.radius;
    if (d < best + 3) { best = d; tx = boss.x; tz = boss.z; }
  }
  if (best < Infinity) {
    inp.ax = tx - p.x; inp.az = tz - p.z;
    // less skilled contestants wobble their aim and take breathers
    const err = (1 - skill) * 0.4 * Math.sin(world.time * 2.3 + id * 1.7);
    const ang = Math.atan2(inp.ax, inp.az) + err;
    inp.ax = Math.sin(ang); inp.az = Math.cos(ang);
    inp.fire = skill > 0.6 || Math.sin(world.time * 1.3 + id) > -0.6 - skill;
  }

  // steer: repelled by enemies, shots, hazards and walls; attracted by pick-ups
  let fx = 0, fz = 0;
  const repel = (x: number, z: number, range: number, w: number) => {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 0.01;
    if (d < range) { const s = (w * (range - d)) / range / d; fx += dx * s; fz += dz * s; }
  };
  for (const e of world.enemies) {
    const b = enemyOf(world.channel, e.type).behaviour;
    repel(e.x, e.z, b === 'charger' ? 8 : b === 'bomber' ? 6 : 5, 2.2 * skill + 0.6);
  }
  for (const b of world.bullets) if (b.owner < 0) repel(b.x + b.vx * 0.15, b.z + b.vz * 0.15, 3.2, 3 * skill);
  if (boss && !boss.dead) {
    repel(boss.x, boss.z, boss.radius + 6, 3);
    if (boss.state === 'beamWarn' || boss.state === 'beam') {
      // step sideways out of the Rating Beam
      const dx = p.x - boss.x, dz = p.z - boss.z;
      let da = Math.atan2(dx, dz) - boss.beamAngle;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) < boss.beamHalf + 0.25) {
        const s = (da >= 0 ? 1 : -1) * 4 * skill;
        fx += Math.cos(boss.beamAngle) * s; fz += -Math.sin(boss.beamAngle) * s;
      }
    }
  }
  for (const d of world.drops) repel(d.x, d.z, d.r + 2, 4 * skill);
  for (const h of world.hazards) {
    if (h.kind === 'zap' && h.state !== 'idle') repel(h.x, h.z, 4, 3 * skill);
    if (h.kind === 'saw' && h.state !== 'idle') repel(h.x, h.z, 4, 3 * skill);
    if (h.kind === 'flame' && h.state !== 'idle') repel(h.x + Math.sin(h.angle) * 4, h.z + Math.cos(h.angle) * 4, 5, 2.5 * skill);
  }
  fx += (-p.x / a.hw) ** 3 * 2.5;
  fz += (-p.z / a.hh) ** 3 * 2.5;
  let pd = 9, px = 0, pz = 0;
  for (const pk of world.pickups) {
    const d = Math.hypot(pk.x - p.x, pk.z - p.z);
    if (d < pd) { pd = d; px = pk.x; pz = pk.z; }
  }
  if (pd < 9) { fx += ((px - p.x) / (pd || 1)) * 0.9; fz += ((pz - p.z) / (pd || 1)) * 0.9; }
  const fl = Math.hypot(fx, fz);
  if (fl > 0.05) { inp.mx = fx / Math.max(fl, 1); inp.mz = fz / Math.max(fl, 1); if (fl > 0.4) { inp.mx = fx / fl; inp.mz = fz / fl; } }
  // dash out of real trouble
  inp.dash = skill > 0.3 && best < 1.6 && Math.floor(world.time * 10) % 2 === 0;
  return inp;
}

/** Plays a whole show headlessly and returns the world at the end. */
export function runShow(channel: ChannelDef, players: number, seed: number, skill: number, difficulty: Difficulty = 'normal', maxTime = 900): World {
  const w = new World({ channel, players, seed, difficulty });
  const dt = 1 / 60;
  while (!w.finished && w.time < maxTime) {
    if (w.phase === 'break') { w.chooseOffer(Math.floor(w.rng() * 3)); continue; }
    const inputs: PlayerInput[] = [];
    for (let i = 0; i < players; i++) inputs.push(botInput(w, i, skill));
    w.step(dt, inputs);
    w.events.length = 0;
  }
  return w;
}
