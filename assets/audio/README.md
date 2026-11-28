# Recorded sound and music

The `.mp3` files here are what the game plays. They are made by `python3 tools/audio/process.py`
from the Higgsfield downloads in `raw/`: do not edit them by hand. `docs/AUDIO.md` has the full list
and how to change a cut or a level.

The file name says what a recording is for:

- `rifle.mp3` replaces the synthesised sound called `rifle` (the names are the cases of `play()` in `src/audio/audio.ts`).
- `babble_2.mp3` is a second take of `babble`; one is picked at random each time.
- `crowd_cheer.mp3`, `crowd_ooh.mp3`, `crowd_applause.mp3`, `crowd_roar.mp3`, `crowd_win.mp3` are the audience.
- `vo_win_1.mp3` to `vo_win_4.mp3` are the Host's voice: four lines of the group `win`, one picked each time. The script is `tools/audio/voice.json`.
- `music_menu.mp3`, `music_show.mp3`, `music_boss.mp3`, `music_break.mp3` are the music.

Any sound without a file here keeps its synthesised version (`select` and `back` have none). Every
file needs its entry in `src/audio/recordings.json`, which the script writes and `npm test` checks.
Check a build with `node scripts/audio-check.mjs http://localhost:4173/`.
