# Status

## Prototype 0.16 (29 Nov 2026): the Edge browser on an Xbox

See CHANGELOG. Not seen on a console; checked in Chromium with `?xbox` (`scripts/xbox-check.mjs`).

## Prototype 0.15 (28 Nov 2026): the Rating Rifle never reloads

0.14 (same day): sound start-up reworked for the iPad (Philip confirmed it works), and PALAX's tick and chime in the menus.

0.13 (same day): the Host's welcome is a 2D motion clip, guns fire bullets with energy as an upgrade, and the Host has a voice.

Milestones are the five in `docs/brief/START_HERE_CLAUDE.md`. `docs/brief/READ_FIRST_V2.md` came
with the V2 pack and sets the rule followed here: the original sheets decide every design, and
sheets 14 to 19 only supply views the originals lack.

### Milestone 1: inspect, document, scaffold, greybox. Done

- [x] Every image in both packs reviewed; approved sheets in `art/approved/studio13/`, the V2 supplement in `art/approved/studio13_v2/`
- [x] Asset manifest, controls and architecture documented (`docs/`)
- [x] Runnable Vite + TypeScript + Three.js project
- [x] Arena laid out from sheets 09 and 13: eight sides, four doors all in view, Host stage, camera angle of the mock-up

### Milestone 2: gameplay before polish. Done

- [x] Independent movement and aiming, dodge, health and lives
- [x] One contestant and two on one screen; keyboard and mouse, controllers, touch
- [x] Five staff types through four doors, three escalating rounds
- [x] Four weapons; the three pick-ups have magazines and reloads, the Rating Rifle fires without end (0.15)
- [x] Pick-ups: health, shield, speed, extra life, power-up, mystery crate, prizes
- [x] Zap Panel, Saw Rail, Flame Jet with inactive, warning and active states
- [x] Audience rating and multiplier, sponsor rewards, commercial breaks
- [x] Three-stage Host boss on a hovering desk
- [x] Main menu, pause, HUD, commercial break, results and game over, laid out from sheet 12

### Milestone 3: Blender scripts and real assets. Every model built; animation still to deepen

- [x] Contestants 1 and 2: `char_contestant.py`, one rig, six animation clips (0.5)
- [x] Flame Jet and saw blade: `hazards.py` (0.5)
- [x] Eight pick-ups: `pickups.py` (0.7)
- [x] Showgun: `wpn_showgun.py` (0.8)
- [x] Stagehand, Runner, Cameraman, Bouncer, Hot Potato: `char_staff.py`, rigged with a walk each, drawn in two baked walking poses (0.9)
- [x] The Host and his hovering desk: `boss_host.py` (0.9)
- [x] Rating Rifle, Spotlight Launcher, Buzzsaw Cannon: `wpn_studio13.py` (0.9)
- [x] Nine studio set pieces: `env_studio13.py`, placed from the channel's layout data (0.9)
- [x] The studio shell: panelled walls, kerbs, audience stands with stairs and railings, glitter curtain, marquee, lighting truss, audience silhouettes: `env_shell.py`, fourteen pieces placed from the channel's layout data (0.10)
- [x] A skeleton for the Host (fourteen bones: elbows, wrists, chin, eyebrows, three hand shapes) and his first clip, the 16 second `welcome` routine (0.11; since 0.13 he plays it on the stage behind the menu, and the menu's screen shows the 2D clip)
- [ ] More clips for the Host: the boss fight and his taunts are still posed by the game (head and whole arms)
- [ ] Full walk animation for the staff in the game (the rig and walk exist in the `.blend`; the game shows two poses of it)

Every script saves an editable `.blend` in `assets/blender/` and a GLB in `assets/models/`, and
makes check renders in `assets/blender/renders/` with `--render`. The code-built stand-ins stay as
a fallback and show for a moment while the models are read.

### Milestone 4: integrate assets, lighting, effects, audio, performance. Partly done

- [x] HUD, CRT overlay, boss and commercial break
- [x] Neon glow over the picture (0.6), with a switch in OPTIONS and three graphics levels
- [x] Each contestant drawn as one mesh
- [x] Clean exports for the Host's television reactions, one advert and the HUD icons, with the icons' transparency repaired (0.9)
- [x] The game plays recorded sound and music from `assets/audio/` where a file exists, with the synthesised sound as fallback (0.11)
- [x] Higgsfield recordings (0.12): four pieces of music cut to loops on the beat, forty of the 42 effects, levelled by measurement; OPTIONS, SOUND SET switches back to the old synthesised sound. See `docs/AUDIO.md`. **Not yet listened to by anyone**
- [x] The Host's welcome on the main menu as a 2D motion clip made from the approved WELCOME picture (0.13, `docs/VIDEO.md`). **Not yet watched by anyone**
- [x] Guns fire bullets; energy bolts are the ENERGY ROUNDS power-up (0.13)
- [x] The Host's voice: 48 lines in the voice Philip chose, with a microphone echo and reverb, the music stepping back, and a bigger crowd when a round is won; OPTIONS, HOST VOICE (0.13, `docs/AUDIO.md`). **Not yet listened to by anyone**
- [ ] Frame rate measured on real devices, the set's lighting now that the shell is modelled

### Milestone 5: README and hand-over notes. Kept up to date as work lands

## What was checked on 0.10, and how

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | Clean |
| `npm test` | 32 of 32 pass (26 rule tests, 6 on the recordings) |
| `npm run e2e`: all 81 browser checks (menus, the Host live on the intro screen, keyboard and mouse, fake controllers, two contestants, touch, break, boss, results, game over) | 81 of 81 pass on 0.13 (keyboard 65, controllers 9, touch 7), no console errors |
| `scripts/tour.mjs`, one contestant, 1280x720: the whole show from menu to results with a screenshot of every stage | 0.11: every stage reached, no console errors; the boss fight with the Host on his skeleton looked over by Claude |
| The same playthrough with two contestants at iPad proportions (1024x768) | Run on 0.10, not repeated on 0.11 |
| Scripted pictures of the studio from six sides with the shell in place | No errors or warnings; looked over by Claude against sheet 09 |
| The audience silhouettes, added after the two runs above | Not covered by those runs. Checked with the scripted studio pictures, the graphics levels check and the published-page check below, all on the final build |
| Scripted close-ups (0.9): all five staff, the Host on his stage and in the boss fight, each new weapon in the hand and on the floor, title, HUD and break with the new pictures | No errors or warnings; pictures looked over by Claude against the original sheets |
| Blender check renders: four views of each member of staff, five of the Host and desk and twelve of his welcome routine, views of each weapon, the set kit, the shell kit, the stands, the curtain | Looked over by Claude against sheets 04, 06, 08, 09 and 14 to 19. **Not yet seen by Philip** |
| Published page under a strict content policy (no network, no `data:` fetches) | 0.13: boots, the Host's 2D clip plays on the menu and his lines change, pictures and the HUD icons load, a show starts, 62 of the 65 sounds decode on the first click (the other three are music not yet wanted), the show music plays, no errors |
| `scripts/intro.mjs`: the intro screen at moments of the Host's 2D clip, at 1280x720 | 0.13: no errors; the clip plays on the menu's screen and his lines change with it; four pictures looked over by Claude |
| `scripts/bullets.mjs`: pictures of the rifle's bullets, ENERGY ROUNDS and the Showgun's shot in a running show | 0.13: no errors; bullets are small brass slugs with a streak, energy rounds are the glowing bolts; looked over by Claude |
| `scripts/voice-levels.mjs`: the Host's voice through his microphone chain against music and effects | 0.13: his loudest moments are 3 dB under an explosion and 14 dB over a rifle shot; his average is about 10 dB over the show music before it steps back 6 dB; the round-win crowd's loudest moment is 5 dB over the old roar and it lasts 3.4 seconds |
| `scripts/audio-check.mjs` on 0.13 | All 95 recordings are in the build (65 names); effects decode on the first click, the Host's lines just after, music when wanted; OLD SYNTH plays no recording and RECORDED brings them back; the break music restarts exactly on its loop; the Host's voice: 11 checks (he opens the show, urgent lines cut in, lines that matter wait, small talk gives way, the music steps back and returns, HOST VOICE off silences him) |
| 0.14 on its final build | `npm test` 32 of 32; browser checks 81 of 81 (keys 65, controllers 9, touch 7), no console errors; `scripts/audio-check.mjs` 20 of 20 (3 new: the menus tick and chime, in both sound sets); `scripts/sound-start.mjs` 9 of 9: the notice while sound is held back, one click or tap starts it, a key wakes it after it is put to sleep, an iPad is asked for a "playback" session, an older iPad gets the silent looping clip, a desktop gets neither. **Chromium with the iPad's audio session faked, not an iPad.** |
| 0.15 on its final build | `npm test` 32 of 32 (the rifle test now holds fire for ten seconds: 75 shots, no reload); browser checks 81 of 81 (keys 65, controllers 9, touch 7), no console errors; `scripts/audio-check.mjs` 20 of 20. `scripts/sound-start.mjs` was not rerun: the sound start-up code is unchanged since 0.14. |
| 0.16 | `npm test` 32 of 32; browser checks 81 of 81 (keys 65, controllers 9, touch 7), no console errors; `scripts/audio-check.mjs` 20 of 20; `scripts/sound-start.mjs` 9 of 9; `scripts/xbox-check.mjs` 31 of 31 (new: the loading page comes before the script, the console layout and notices, a click with the pointer starts the sound, pause on both sticks or View, the picture dropping out and coming back, a 4K screen drawing no more than 2560 x 1440 on MEDIUM, and a PC left as it was). The notice's wording gained "THEN PRESS A" after the full run; only `xbox-check` was rerun on the final build. **Chromium with `?xbox` and a fake controller, not a console.** |
| `scripts/audio-levels.mjs` on 0.12: every sound played as the recording and as the old synthesised one, the game's output measured | Effects land 3 dB above the old ones, or at a set floor where the old one was nearly inaudible. Music at the default volume: recorded -31 to -34 dB against synthesised -30 to -37 dB. Numbers in `tools/audio/levels-measured.json` |
| `scripts/audio-play.mjs`: the scripted contestant plays a minute in real time with the sound on | Eighteen different recordings heard, the show music playing, the output never reached full scale (highest peak -3 dB), no errors |
| The music loops | Tempo found in each piece matches the tempo asked for (104, 132, 150, 112); the beat before each loop point and at the start agree to about 15 ms |
| Graphics on Low | A two-contestant round switched to Low, Medium and High in turn: no errors or warnings; the Low picture looked over by Claude |
| Draw calls and triangles per frame, High quality, two contestants, mirror, shadow and glow passes included (software renderer) | 110 to 174 calls. The playthrough measured 230,000 to 327,000 triangles with the shell; the lighter audience figures then took about 19,000 off (one round measured again: 276,000 against 294,000), so about 210,000 to 310,000 now. 0.9 was 200,000 to 284,000 and 0.8 was 140,000 to 205,000. Low graphics: 80 calls, about 123,000 triangles |
| One check was changed in 0.9 | "Two controllers drive two contestants" allowed half a second of real time; the software renderer here draws a two-contestant round at about 2 frames a second, so the contestants had not gone far enough, though both were moving and firing correctly. It now waits on the game instead of the clock |

## Not verified

- **Frame rate.** Only draw calls and triangles were counted, in a software renderer. Nothing has been
  measured on a real GPU, iPad, phone or PC, and 0.10 draws about half as many triangles again as 0.8 did. The
  software renderer in the cloud workspace (no graphics card, so no guide to a real device) slowed enough
  for one timed check to need a longer wait. If it is slow:
  OPTIONS > GRAPHICS Low drops shadows, reflections and glow; the staff models can be simplified.
- **Likeness to the art.** Every Blender model was compared with the sheets by Claude only.
- **Sound on iPad.** Philip reported no sound on his iPad with 0.13. 0.14 covered the three likely causes (Silent Mode, the kind of tap that may start sound, sound left "interrupted") and shows a notice while sound is held back. He confirmed it works; which of the three it was is not known.
- **Feel.** No person has reported on 0.4 to 0.14. Balance comes from scripted contestants.
- **Sound.** Nobody has heard the recordings, Claude included: a script cannot listen. They were picked and cut from measurements and spectrogram pictures, which show that a sound is there, when it starts and how loud it is, not whether it is any good. The Showgun's and the staff's shots are made from other recordings, and the two menu blips are still synthesised (`docs/AUDIO.md`). How the loops sound at the join, and whether the levels suit a real pair of speakers, are for Philip's ears.
- **The Host's welcome clip.** Claude compared sixteen stills of it with the approved picture (same drawing style, same character) and looked at four pictures of the menu. No person has watched it move.
- **The Host's voice.** Nobody has heard it in the game. Philip chose Sterling from four audition clips; the 48 lines, the acting, the echo and reverb and how often he talks were set from measurements and counts. The script is Claude's placeholder.
- **Real devices.** iPad with controller, Android phone, Windows PC: layouts checked at those sizes in a desktop browser only, and on 0.11 only the 1280x720 playthrough and the intro pictures were repeated; on 0.12 the options screen was pictured at 1280x720, 1024x768 and 740x360. The recordings make the page 11.1 MB (6.2 MB compressed) and decoded music takes about 20 MB a minute: not tried on a phone.

## Known limitations

- The seats are empty: the audience is the row of silhouettes along the front, as on sheet 13.
- The stands begin 3.5 m up, behind the walls, so their stairs start at the first row and not at the floor as sheet 09 draws them.
- The Host's skeleton is used for the intro routine only. In the boss fight the game still turns his head and swings each arm from the shoulder. His three damage stages show as smoke and sparks, not as the torn suit of the original sheet.
- The 3D Host's mouth opens by a sliding chin and his fingers do not bend (his right hand swaps between three shapes). His mouth does not move with his voice in the show.
- The welcome clip is 320x240 at 12 frames a second to keep the page under its limit (14.1 of 16 MB); the download is sharper and smoother. Three of his four intro lines are placeholder script, and he does not speak on the menu.
- The rifle's gunshot and the Showgun's blast are made from the recorded explosion: the generator returns silence for gunshots.
- ENERGY ROUNDS is a timed power-up (10 seconds). There is no permanent energy weapon to earn or keep yet.
- Staff walk in two poses, not a smooth cycle. The Stagehand's pole arm and the Cameraman's camera arm stay still.
- Seven 2D pictures are still cut from the concept sheets because their clean exports arrived flawed (logo, Welcome reaction, STAY TUNED, three adverts), so they are low resolution.
- The Host's lines in the break, his 48 spoken lines and the credits wording are placeholder script.
- ARENAS shows Channel 01 only, by design.
- The Access Pass pick-up from sheet 08 has no use yet.
- No saved progress beyond the studio record and settings.

## Discrepancies

Thirteen, each with the choice made, in `docs/ASSET_MANIFEST.md`. The ones that matter most:

- **Sheet 19's presenter is not the original Host** (READ_FIRST_V2 says so). The Host is modelled from the original Host sheet and the television reactions; only the desk's sides, back and top come from sheet 19.
- **Sheets 14 and 15 redraw the staff taller and slimmer** than the line-up on sheet 04. The models keep sheet 04's squat toy proportions and take only backs, sides and props from the new sheets.
- **Sheets 16 and 17 redraw some weapons and pick-ups** with different details from sheet 08. Sheet 08 was followed.
- **Sheet 18 offers curtain walls and a shield-shaped marquee**; sheet 09's studio has grey panelled walls and a rounded bar. The shell follows sheet 09.
- **Seven clean exports are flawed** (label fragments, cut lettering, a logo mask that cuts into the letters). The sheet crops stay in use for those.

## Decisions made that Philip should confirm

1. Camera: "55-degree" read as 55 degrees from straight down, because that matches the mock-up.
2. Rating Rifle is the starting weapon with unlimited spare ammunition; the other three are pick-ups with limited ammunition.
3. Game over offers TRY AGAIN (restart the round you fell in, three lives, winnings as they stood at its start) and NEW SHOW.
4. Each advert gives a fixed kind of reward (TurboBoost speed, CleanCam shield, Merch power-up or life, Audience Plus+ bonus or life).
5. Winnings are in pounds.
6. The Host follows `05_host_original_candidate.png`; the pack says it cannot verify which of the two early Host sheets was approved (they differ in lapel edge colour and trouser shade only).
7. Studio walls and marquee: built to sheet 09 (grey panels, rounded bar), not sheet 18 (curtain walls, shield shape).
8. Staff are 1,100 to 1,600 triangles each, over the 800 guide, to keep the details that make them sheet 04's characters.
9. "Energy weapons should be an upgrade" (0.13) was read as: the rifle and Showgun fire bullets, and the Power-Up that was DOUBLE DAMAGE becomes ENERGY ROUNDS (10 seconds of energy bolts at double damage). The Spotlight Launcher stays as it was. A permanent upgrade, or an energy rifle as a pick-up or break reward, is a small change if that is what was meant.
10. The Host's 48 spoken lines and when he says them (0.13) are Claude's; the list is in `tools/audio/voice.json`.
11. Generated video is used only to make the approved WELCOME picture move (0.13), at Philip's request; it adds no new design.

## Next

1. Philip's review of the Blender models: check renders in `assets/blender/renders/`, and in the game.
2. Frame rate measured on Philip's devices, and the graphics levels and staff detail tuned from it.
3. The set's lighting towards the gameplay mock-up, now that the shell is modelled.
4. Philip's verdict on the Host's welcome clip, his voice (the lines, the acting, the echo and reverb, how often he talks), the bullets and ENERGY ROUNDS.
5. Philip's verdict on the new sound, then new takes or level changes where he wants them (each costs credits and needs his say-so); a recording for the Showgun, the staff's shot and the two menu blips if the stand-ins do not please.
6. More clips for the Host (boss fight, taunts, round intros); smooth walking for the staff if the frame rate allows.

## History

- 0.1 to 0.3 (27 Nov): first playable loop with invented stand-in art; firing made forgiving; 1980s late-night look and Host taunts in the break. Philip: "I like the gameplay and the loop".
- 0.4 (28 Nov): rebuilt around the approved Studio 13 pack; channels as data.
- 0.5 to 0.8 (28 Nov): Blender contestants, hazards, pick-ups and Showgun; neon glow.
- 0.9 (28 Nov): the V2 pack; staff, Host and desk, three weapons and nine set pieces Blender-built; clean exports.
- 0.10 (28 Nov): the studio's shell Blender-built.
- 0.11 (28 Nov): Philip asked for an animated presenter on the intro screen and for Higgsfield sound. Host skeleton and welcome routine; recorded-sound playback ready.
- 0.12 (28 Nov): Philip approved about 60 credits (stop at 100). Four pieces of music and forty effects generated, cut, levelled and built in; about 66 credits spent.
- 0.13 (28 Nov): Philip asked for the intro animation as a 2D motion video in the picture's style, bullets for the default gun with energy as an upgrade, a voice for the Host with a crowd when a round is won, and a little reverb and delay on it. Approved 60 and 50 credits; about 4 and 24 spent. Voice chosen by Philip: Sterling.
- 0.14 (28 Nov): Philip reported no sound on the iPad version and asked for the menu chime of his other games. Sound start-up reworked for iPad (untested on one), a notice while sound is held back, PALAX's tick and chime in the menus. The project went onto GitHub (phil526/dead-air) with a Pages play link.
- 0.15 (28 Nov): Philip confirmed the iPad sound and asked for a primary weapon that never reloads. The Rating Rifle lost its magazine; the pick-up weapons kept theirs.
- 0.16 (29 Nov): Philip asked for all his games to work in the Edge browser on his Xbox. Loading page, controller and sound notices, pause on both sticks, television layout, lighter picture. Untested on a console.
