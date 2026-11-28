# Sound and music

Prototype 0.13 (28 Nov 2026). Philip asked for the music and sound effects to be replaced with
Higgsfield audio and approved the spend ("Music and all effects, about 60", stop at 100 credits):
that was 0.12. For 0.13 he asked for the Host to have a voice, with crowd cheers and clapping when
a round is won, and approved up to 50 credits; see "The Host's voice" below.

**Nobody has listened to any of this yet.** The sounds were generated, cut and levelled by script,
and judged from measurements and spectrogram pictures, not by ear. Philip's ear decides. Anything he
dislikes can go back to the old sound one at a time (delete its file and its line in
`tools/audio/process.py`, run the script) or all at once in the game: OPTIONS, SOUND SET, OLD SYNTH.
The Host's voice has its own switch: OPTIONS, HOST VOICE.

## What was generated

- 4 pieces of music with ElevenLabs Music v2.5 (instrumental), 300 seconds.
- 42 effects with Mirelo text-to-audio, 66 seconds, then 11 more takes (25 seconds) of the ten that
  came back near-silent.
- About 66 credits in all, from the models' prices. Prompts and the list of retakes:
  `tools/audio/sounds.json`. The downloads as they came: `assets/audio/raw/` (57 files).

## What the game uses

Music, cut to a whole number of bars so it comes round on the beat (the tempo found in each
recording matched the tempo asked for):

| piece | generated | loop | file |
|---|---|---|---|
| `music_menu` | 60 s | 24 bars at 104 = 55.386 s | 0.80 MB |
| `music_show` | 120 s | 64 bars at 132 = 116.368 s | 1.64 MB |
| `music_boss` | 90 s | 52 bars at 150 = 83.202 s | 1.19 MB |
| `music_break` | 30 s | 12 bars at 112 = 25.713 s | 0.37 MB |

The boss piece came with two silent bars in the middle (51.2 to 54.4 s). They are closed up: the
second part starts where the first stops, over its last echo. The menu and boss pieces end on a
final hit that lands exactly on the loop point; the show and break pieces have no ending and are
faded under their own restart.

Effects (cut = the part of the download that is used; level = how loud the game plays it):

| sound | made from | length | level |
|---|---|---|---|
| `rifle` | `raw/explosion.mp3`, 0.186 to 0.50 s, played at 2.2x speed (0.13: a gunshot) | 0.14 s | 0.14 |
| `energy` | `raw/rifle.mp3`, 0.115 to 0.34 s (the rifle's sound in 0.12) | 0.23 s | 0.24 |
| `showgun` | `raw/explosion.mp3`, 0.015 to 0.56 s, played at 1.6x speed | 0.34 s | 0.20 |
| `launcher` | `raw/launcher.mp3`, 0 to 1 s | 1.00 s | 0.36 |
| `buzzsaw` | `raw/buzzsaw.mp3`, 0.15 to 0.47 s | 0.32 s | 0.26 |
| `reload` | `raw/reload.mp3`, 0.02 to 0.38 s | 0.36 s | 0.24 |
| `reloaded` | `raw/reloaded.mp3`, 0.015 to 0.12 s | 0.10 s | 0.42 |
| `enemyShoot` | `raw/rifle.mp3`, 0.115 to 0.31 s, played at 0.6x speed | 0.33 s | 0.17 |
| `hit` | `raw/hit.mp3`, 0.015 to 0.09 s | 0.07 s | 0.26 |
| `pop` | `raw/pop.mp3`, 0.02 to 0.22 s | 0.20 s | 0.38 |
| `bigpop` | `raw/bigpop.mp3`, 0 to 0.38 s | 0.38 s | 0.99 |
| `explosion` | `raw/explosion.mp3`, 0.015 to 1.15 s | 1.14 s | 0.76 |
| `thud` | `raw/thud-b.mp3`, 0.855 to 1.36 s | 0.51 s | 0.83 |
| `slam` | `raw/slam.mp3`, 0.01 to 1.6 s | 1.59 s | 0.75 |
| `hurt` | `raw/hurt-b.mp3`, 0.02 to 0.5 s | 0.48 s | 0.52 |
| `shieldHit` | `raw/shieldHit.mp3`, 0 to 0.55 s | 0.55 s | 0.37 |
| `die` | `raw/die.mp3`, 0.02 to 0.3 s + 0.98 to 1.68 s | 0.98 s | 0.20 |
| `respawn` | `raw/respawn.mp3`, 0 to 1 s | 1.00 s | 0.34 |
| `dash` | `raw/dash.mp3`, 0 to 0.24 s | 0.24 s | 0.09 |
| `cash` | `raw/cash.mp3`, 0.015 to 0.6 s | 0.58 s | 0.29 |
| `prize` | `raw/prize.mp3`, 0 to 2 s | 2.00 s | 0.14 |
| `power` | `raw/power.mp3`, 0.02 to 0.98 s | 0.96 s | 0.21 |
| `up` | `raw/up.mp3`, 0.02 to 0.26 s | 0.24 s | 0.07 |
| `down` | `raw/down.mp3`, 0.02 to 0.22 s | 0.20 s | 0.17 |
| `warn` | `raw/warn.mp3`, 0.02 to 0.62 s | 0.60 s | 0.12 |
| `zap` | `raw/zap.mp3`, 0.02 to 0.66 s | 0.64 s | 0.21 |
| `flame` | `raw/flame.mp3`, 0 to 1.7 s | 1.70 s | 0.09 |
| `saw` | `raw/saw.mp3`, 0 to 1.6 s | 1.60 s | 0.12 |
| `ratingBeam` | `raw/ratingBeam.mp3`, 0.02 to 1.3 s | 1.28 s | 0.30 |
| `fanfare` | `raw/fanfare-b.mp3`, 0 to 3 s | 3.00 s | 0.16 |
| `jingle` | `raw/jingle.mp3`, 0 to 1.8 s | 1.80 s | 0.19 |
| `boss` | `raw/boss.mp3`, 0 to 3 s | 3.00 s | 0.26 |
| `gameover` | `raw/gameover-b.mp3`, 0 to 3 s | 3.00 s | 0.19 |
| `countdown` | `raw/countdown.mp3`, 0 to 0.32 s | 0.32 s | 0.23 |
| `tvOn` | `raw/tvOn.mp3`, 0 to 0.28 s + 0.77 to 1 s | 0.51 s | 1.60 |
| `babble` | `raw/babble.mp3`, 0.3 to 0.46 s | 0.16 s | 0.10 |
| `babble_2` | `raw/babble.mp3`, 0.78 to 0.93 s | 0.15 s | 0.08 |
| `move` | `raw/move.mp3`, 0.015 to 0.06 s | 0.04 s | 0.20 |
| `crowd_cheer` | `raw/crowd_cheer-b.mp3`, 0.5 to 3 s | 2.50 s | 0.21 |
| `crowd_ooh` | `raw/crowd_ooh.mp3`, 0 to 2 s | 2.00 s | 0.14 |
| `crowd_applause` | `raw/crowd_applause.mp3`, 0 to 4 s | 4.00 s | 0.16 |
| `crowd_roar` | `raw/crowd_roar.mp3`, 2.6 to 4 s | 1.40 s | 0.28 |
| `crowd_win` | `raw/crowd_win.mp3`, 3.8 to 6 s twice, overlapped by half a second (0.13) | 3.80 s | 0.53 |

## What is not a plain recording

- **`move`, `select` and `back`** (the menus) have no recording: both takes of `select` and `back`
  were silent or two faint clicks. Since 0.14 the menus use the sounds of PALAX First Flight, at
  Philip's request: its tick for moving and going back, its three-bell chime for a choice. They are
  The recorded `move` click of 0.12 is no longer played (the file stays as a fallback). They are
  worked out in the game from PALAX's own recipes (`src/audio/chimes.ts`; the toolkit
  `src/audio/palaxdsp.ts` is PALAX's `src/audio/dsp.ts` unchanged) and play in both sound sets.
  `CHIME_LEVEL` sets how loud: 0.28 and 0.25, against PALAX's 0.5 and 0.55, because this game's
  effects are mixed quieter (the chime's loudest tenth of a second is about -27 dB, a pick-up
  sound's about -28 to -33 dB).
- **`showgun`**: three takes of a shotgun blast came back near-silent. The Showgun's shot is made
  from the recorded explosion, played 1.6 times faster and cut to a third of a second.
- **`enemyShoot`**: both takes failed (a faint rustle, then two seconds of steady noise). The staff's
  shot is the recorded rifle played at 0.6 speed, so it is lower and longer.
- **`die`** had three notes with a long silence after the first; the silence is cut.
- **`tvOn`** was static, then silence, then the thunk; the silence is cut.
- **`up`** came back as the same beep three times: the first is used.
- **`babble`** (the Host's typing voice) has two takes, two syllables from the one download.
- **`crowd_roar`** was three quiet seconds and a swell that the download cuts off: the swell is used.

- **`rifle`** (0.13): the default gun fires bullets, so it needs a gunshot, which the generator
  cannot make (see `showgun`). It is the crack of the recorded explosion played 2.2 times faster.
  The laser zap recorded for the rifle in 0.12 is now `energy`, the sound of ENERGY ROUNDS.
- **`crowd_win`** (0.13) built for four seconds before it got loud: its loud last two seconds are
  used twice, overlapped, so the cheer is there the moment the round is won.

## The Host's voice (0.13)

Philip: "i also want the host to have a voice and shout out crazy game show slogans through the
level in an american gameshow host voice with crowd cheers and clapping when win a round", then
"add a little reverb and delay on his voice to give him the microphone effect".

- **48 lines** in `tools/audio/voice.json`, the Host's own script (PLACEHOLDER: Claude wrote it;
  five lines are the approved call-outs spoken aloud). Recorded with Eleven v4 on Higgsfield. The
  word in square brackets at the front of a line (`[shouting]`, `[excited]`, `[laughs]`, `[angry]`,
  `[annoyed]`) tells the voice how to act and is not spoken.
- **The voice is "Sterling".** Claude cannot hear, so four preset voices read the same line
  (`assets/audio/raw/voice/audition_*.mp3`: Grady, Brooks, Sterling, Bob) and Philip chose: Grady
  first, then Sterling four minutes later. The 36 Grady takes recorded in between are kept in
  `raw/voice/grady/` and are not used.
- **Cost: about 24 credits** of the 50: auditions 2.3, Grady 8.6, Sterling 11.8, the round-win
  crowd 1.5 (Mirelo, 6 seconds, one take). The voice costs about 0.006 credits a character.
- `python3 tools/audio/process.py voice` trims each take to the speech, brings every line to the
  same loudness and saves it as `assets/audio/vo_<group>_<n>.mp3` (64 kbit/s mono, 0.9 MB in all).
- **When he speaks** (`handleEvents` and `say()` in `src/audio/audio.ts`): one line at a time.
  Small talk is dropped if he is talking or spoke in the last 3.5 seconds; a line that matters
  waits for him to finish (up to 4 seconds, then it is stale); an urgent line cuts in.
  Small talk of one kind (say, the ratings going up) is not repeated within 20 seconds, 45 for a
  group with a single line.

  | group | lines | when | importance |
  |---|---|---|---|
  | `intro` | 3 | round 1 starts | matters |
  | `round` | 5 | rounds 2 and 3 start | matters |
  | `win` | 4 | a round is won, with the crowd | urgent |
  | `break` | 2 | the commercial break opens | matters |
  | `combo` | 5 | a streak of 10, 25, 50 or 100 | small talk |
  | `up`, `down` | 3 + 3 | the score multiplier reaches x3 or more, or falls to x2 or x1 | small talk |
  | `hit` | 4 | a contestant is hurt (3 times in 10) | small talk |
  | `die` | 3 | a contestant loses a life | urgent |
  | `prize` | 2 | a mystery crate or a sponsor drop | small talk |
  | `toy` | 1 | a weapon is picked up | small talk |
  | `power`, `energy` | 1 + 1 | the Power-Up: RAPID FIRE or CUT!, or ENERGY ROUNDS | matters |
  | `hazard` | 2 | a hazard switches on (1 time in 20) | small talk |
  | `boss`, `stage`, `defeat` | 2 + 3 + 1 | the Host comes down, each new stage, his defeat | urgent, matters, urgent |
  | `victory`, `over` | 1 + 2 | the show is won; game over | matters, urgent |

- **The microphone** is made by the game, not recorded, so it can be changed without new takes
  (`micChain()` in `audio.ts`): a little brightness, a slap-back echo (0.135 s, one clear repeat
  about 12 dB under his voice and a fainter second) and a small room's reverb (it falls by 60 dB in
  about 1.3 seconds and sits about 12 dB under his voice). To turn either up or down change
  `echo.gain` (0.26) or `wet.gain` (0.9).
- **The music steps back** by 6 dB while he talks and comes back when he stops.
- **A round won**: he calls it, and the new `crowd_win` cheer plays with the recorded applause and
  the jingle. `crowd_win` is the loudest thing the audience does (measured: its loudest moment is
  5 dB over the old roar and it lasts 3.8 seconds against 1.4).
- Measured in the built game (`node scripts/voice-levels.mjs <url>`): his voice averages about
  10 dB over the show music at the default volumes, before the music steps back, and its loudest
  moments are 3 dB under an explosion.
- OPTIONS, HOST VOICE: OFF keeps him quiet. His volume follows SOUND EFFECTS.
- **Nobody has listened**: whether Sterling sounds like an American game-show host, whether the
  acting tags worked, whether a line is funny, whether the echo is "a little" or too much, only an
  ear can say.

## How it was judged without ears

1. `python3 tools/audio/analyse.py` prints, for every file: length, peak, loudness, when the sound
   starts and ends, how many separate bursts it has, and how bright it is.
2. A waveform and spectrogram picture of each effect. A brass fanfare shows as stacked harmonic
   lines, a crowd as a band of noise, a failed take as a flat grey strip.
3. `node scripts/audio-levels.mjs <url> [out.json]` plays every sound in the built game, once as
   the recording and once as the old synthesised version, and measures the game's own output.
   The effects are set about 3 dB above the old ones (more where the old one was almost inaudible:
   crowd, saw, flame, dash). The music plays about as loud as the old synthesised show music.
   The numbers from the 0.12 build are in `tools/audio/levels-measured.json`.
4. The music's beat was found by matching each piece against itself; before and after every loop
   point the beat lines up to within about 15 ms.

What measurements cannot say: whether a sound is pleasant, funny, or right for the game.

## Changing things

- Louder or quieter: change `target` in `tools/audio/process.py` (it is linear: double it for
  +6 dB) and run `python3 tools/audio/process.py <name>`, then `npm run build`.
- A different cut: change `cuts` (seconds into the download) the same way.
- A new take: put the download in `assets/audio/raw/`, point `src` at it.
- The script writes `src/audio/recordings.json` (length, level and loop of every recording), which
  `npm test` checks against the files.

## In the game

- `src/audio/samples.ts` inlines every `assets/audio/*.mp3` as text and decodes it from memory (a
  published page may not fetch `data:` URLs). `src/audio/audio.ts` plays a recording where one is
  decoded and the synthesised sound otherwise.
- Effects are decoded on the first click or key. The silence an mp3 decoder leaves at the front is
  measured per sound and skipped, so shots are not late.
- Music is decoded when first wanted (a moment of quiet the first time) and only the two pieces
  used most recently are kept: a minute of decoded stereo is about 20 MB.
- The page is 14.1 MB (0.13: the voice adds 1.2 MB, the round-win crowd and gunshot 0.1, the Host's
  welcome clip 1.6), 8.4 MB compressed. The published page's limit is 16 MB.
- Licence: generated on Philip's Higgsfield account. Check Higgsfield's terms before selling the game.

## Starting the sound, and the iPad (0.14)

A browser only lets a page make sound after a tap, a click or a key press. `GameAudio.unlock()`
is called on every one of them (`src/main.ts`), and:

- builds the sound engine on the first, and wakes it on any later one if it is not running
  ("suspended", or on an iPad "interrupted" after a call, a lock or another app);
- starts a one-sample silent sound inside the tap, which older iPads need before anything is heard;
- asks an iPad or iPhone for a "playback" audio session (`navigator.audioSession`, iOS 16.4 and
  later). Without it a web game's sound is "ambient" and Silent Mode mutes it. Where the setting
  does not exist, a silent looping `<audio>` clip (a quarter of a second, made in code) has the
  same effect; a page that forbids it just follows the silent switch.

While the sound is wanted and not running, the game shows a notice at the top of the screen
(`.soundnote`). A controller button is not a tap: a player who starts with a controller alone
sees the notice until they touch the screen or a key. `scripts/sound-start.mjs` checks all of
this in Chromium with the iPad's session faked. **No iPad was available: the fix is untested on
the device it is for.**
