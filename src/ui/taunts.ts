// The Host's lines for the commercial break. PLACEHOLDER SCRIPT: every line
// here is working copy until Philip writes or approves the show's script.
import type { Reaction } from '../sim/channel';

export interface Taunt { mood: Reaction; text: string }

/** What happened in the round that just ended. */
export interface RoundReport {
  round: number;        // 1-based round that has just been cleared
  rounds: number;       // rounds before the boss
  players: number;
  hitsTaken: number;    // this round
  livesLost: number;    // this round
  ratings: number;      // 0..100 at the end of the round
  cash: number;         // total winnings so far
  leader: number;       // contestant index with the most winnings (two players), else -1
  money: (v: number) => string;
}

export function tauntsFor(r: RoundReport): Taunt[] {
  const out: Taunt[] = [];
  const add = (mood: Reaction, text: string, weight = 1) => { for (let i = 0; i < weight; i++) out.push({ mood, text }); };
  const you = r.players > 1 ? 'you two' : 'you';

  if (r.livesLost >= 2) {
    add('laugh', `${r.livesLost} lives gone in one round! Our funeral sponsor is absolutely thrilled.`, 4);
    add('down', "Oh, you poor thing. I'd send flowers, but they come out of your winnings.", 3);
  } else if (r.livesLost === 1) {
    add('laugh', "You died on live television! Don't worry, we'll show it again in slow motion.", 4);
    add('twist', "One life down. The audience voted, and they'd like to see that again.", 3);
  }
  if (r.hitsTaken >= 4) {
    add('laugh', `You took ${r.hitsTaken} hits out there. My grandmother dodges better, and she's a sponsor.`, 3);
    add('down', 'Does it hurt? Wonderful. Pain tests very well with our viewers.', 2);
  }
  if (r.hitsTaken === 0 && r.livesLost === 0) {
    add('interesting', "Not a scratch? Somebody check that contestant for a rule book.", 4);
    add('hmm', 'Flawless. How dull. The folks at home tune in for the screaming.', 4);
    add('twist', "Don't get comfortable. My writers are sharpening the next round as we speak.", 2);
  }
  if (r.ratings >= 75) {
    add('interesting', 'The ratings are through the roof! Quick, somebody make it harder.', 3);
    add('welcome', 'They love you out there. They loved the last contestant too. Briefly.', 3);
  } else if (r.ratings < 30) {
    add('hmm', 'The ratings are dying faster than you are. Do something interesting. Explode, maybe.', 3);
    add('twist', "Viewers are switching off! Entertain them, or the audience picks the next hazard.", 3);
  }
  if (r.players > 1) {
    if (r.leader >= 0) add('laugh', `Contestant ${r.leader + 1} is carrying this team. Contestant ${2 - r.leader}, you're here for the insurance money.`, 3);
    add('twist', 'Two contestants, one grand prize. Something to think about when the saws come out.', 2);
  }
  if (r.cash > 4000) add('welcome', `${r.money(r.cash)} in winnings! You can't spend it in there, of course. But isn't it a lovely number?`, 2);

  if (r.round >= r.rounds) {
    add('twist', "You've met my staff. After the break, you meet the star of the show. That's me.", 5);
    add('twist', `You broke my Bouncers. Those were union! After these messages, I deal with ${you} personally.`, 4);
  } else if (r.round === 1) {
    add('welcome', 'That was the warm-up round. The staff call it the appetiser.', 2);
  } else {
    add('welcome', 'Halfway there! This is usually where our contestants become statistics.', 2);
  }
  add('welcome', 'Stay tuned, folks. They might not.');
  add('hmm', "We'll be right back after these messages from the people who own you. I mean, our sponsors.");
  add('down', "Pick a sponsor, any sponsor. They've all paid good money to watch you suffer.");
  return out;
}

/** Picks a line for this break, avoiding ones already used in this show. */
export function pickTaunt(r: RoundReport, used: Set<string>): Taunt {
  const all = tauntsFor(r);
  const fresh = all.filter(t => !used.has(t.text));
  const pool = fresh.length ? fresh : all;
  const t = pool[Math.floor(Math.random() * pool.length)];
  used.add(t.text);
  return t;
}
