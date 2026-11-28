// Headless balance run: `npx tsx scripts/balance.ts [players] [skill] [shows] [difficulty]`
import { STUDIO_13 } from '../src/channels';
import { runShow } from '../src/sim/bot';
import type { Difficulty } from '../src/sim/config';

const players = Number(process.argv[2] || 1);
const skill = Number(process.argv[3] || 0.7);
const shows = Number(process.argv[4] || 8);
const diff = (process.argv[5] || 'normal') as Difficulty;
let wins = 0;
for (let s = 1; s <= shows; s++) {
  const w = runShow(STUDIO_13, players, s * 977, skill, diff);
  const r = w.results();
  if (r.victory) wins++;
  console.log(
    `seed ${s}: ${r.victory ? 'WIN ' : 'LOSS'} wave ${r.wave + 1} time ${r.time.toFixed(0)}s ${w.money(r.total)} kills ${r.players.map(p => p.kills).join('/')} ` +
    `deaths ${r.players.map(p => p.deaths).join('/')} acc ${r.players.map(p => (p.accuracy * 100).toFixed(0)).join('/')}% ` +
    `hits ${w.hitsTaken} ratings avg ${r.avgRatings.toFixed(0)} peak ${r.peakRatings.toFixed(0)} combo ${r.bestCombo} grade ${r.grade}`,
  );
}
console.log(`${wins}/${shows} wins`);
