# Changelog

## 0.16 (29 Nov 2026)

Philip: "optimise all my games to work on the edge browser on my xbox as well".

No Xbox is to hand, so none of this has been seen on a console. It is built from what other web
games' makers report about the console's Edge browser, and checked in Chromium with the console
layout switched on (`?xbox`) and a fake controller: `scripts/xbox-check.mjs`, 38 checks.

- **No more white page while the game arrives.** The game is one 14 MB file, and the build put all
  of it in the page's `<head>`, so a browser showed a blank white page until the last byte was in:
  on a slow connection that looks broken. The script now sits at the end of the page and a small
  dark "DEAD AIR, PLEASE STAND BY" page shows first. This helps every device, not only the Xbox.
- **The controller.** The Xbox browser uses the controller as a mouse pointer (and B as "back")
  until the player holds the Menu button and chooses "Use game controls"; only then does a page see
  the sticks and buttons. The game cannot make that switch itself, so on an Xbox a gold notice says
  how: "HOLD THE MENU BUTTON, CHOOSE USE GAME CONTROLS, THEN PRESS A". It shows while the page can see no
  controller, or while the pointer is still moving, and goes once the controller is the game's.
  The game also asks the browser to hand the controller over by itself (`gamepadInputEmulation`,
  which older Xbox browsers honour), keeps the B button's "back" from leaving the page, and, where
  the browser sends the controller as keys (GamepadA, GamepadDPadUp...), lets those work the menus.
- **If the game cannot start**, the loading page now says why ("COULD NOT START: ..."), so it can
  be read out or photographed on a console or tablet, and after 20 seconds it says it is still loading.
- **Sound on the console.** A browser only starts sound inside a click, and a controller button is
  not one. Pressing A while the controller is still a pointer is a click, so the notice asks for
  that first: "PRESS A ONCE FOR SOUND. THEN HOLD THE MENU BUTTON...".
- **Pause without the Menu button.** The console's browser keeps a held Menu or View press for
  itself, so pause is now also **both sticks clicked together** (and the View button), on every
  controller. One stick clicked alone does nothing.
- **Television layout** (Xbox only): the HUD and menus keep 3.5% clear of every edge of the screen,
  which some sets crop, and the lettering is larger for reading from a sofa. No touch sticks, the
  hints and HOW TO PLAY talk about the controller, and OPTIONS has no FULL SCREEN item (a controller
  button may not ask for it: hold the View button instead).
- **A lighter picture on the console.** GRAPHICS starts on MEDIUM there (HIGH is reported to crash
  the browser on the older Xbox One consoles). On every device the game now never draws more
  pixels than the setting allows (LOW 1920 x 1080, MEDIUM 2560 x 1440, HIGH 3840 x 2160), so a 4K
  television or monitor no longer means a 4K picture on LOW or MEDIUM.
- **If the picture drops out** (the browser ran out of graphics memory), the game pauses, says so,
  and sets GRAPHICS to LOW for when the page is reloaded, on any device.

## 0.15 (28 Nov 2026)

Philip, after confirming the iPad sound works: "The primary weapon, I don't want to reload. It
should always just fire."

- **The Rating Rifle never reloads.** It has no magazine now: hold fire and it fires for as long as
  you like. Its ammo display shows only the infinity sign. In ten seconds of held fire it gets off
  75 shots where the 30-shot magazine and its 0.7 second reload allowed about 64, so it is about a
  sixth stronger over a long fight; nothing else was rebalanced.
- The three pick-up weapons (Showgun, Spotlight Launcher, Buzzsaw Cannon) keep their magazines,
  their reloads and their limited ammo, and hand back the rifle when they run out. That is Claude's
  reading of "the primary weapon".

## 0.14 (28 Nov 2026)

Philip, on the iPad version: "The sound is not working", and "I want to replace the menu with the
chime that I use in the other games".

- **Sound on iPad.** Nothing here can run an iPad, so the cause was not seen; the three likely ones
  are all covered. (1) An iPad plays a web game's sound as "ambient" and mutes it in Silent Mode,
  while videos still play: the game now asks for a "playback" audio session (iOS 16.4 and later),
  and on older iPads keeps a silent looping clip going, which has the same effect. (2) Sound may
  only start inside a tap, and an iPad counts the end of a touch, not its start: the game now
  listens for every kind of tap, click and key, and starts a silent sound inside it, which older
  iPads need. A controller button does not count, on any device. (3) After a call, a lock or a
  switch to another app an iPad leaves the sound "interrupted": the next tap, or coming back to the
  page, now wakes it (before, only "suspended" was handled).
- **A notice while the sound is held back**: "TAP THE SCREEN FOR SOUND" (or "CLICK OR PRESS A KEY
  FOR SOUND") at the top of the screen, gone as soon as the sound runs. If there is no notice and
  no sound, the sound is running and being muted outside the game.
- **The menus use PALAX's sounds**: its soft tick as the highlight moves or steps back and its
  three-bell chime (1319, 1976 and 2637 Hz) on a choice, from the same recipes
  (`src/audio/chimes.ts`, `src/audio/palaxdsp.ts`), in both sound sets. They play quieter than in
  PALAX to sit with this game's effects (`CHIME_LEVEL`). Not listened to.
- If the microphone effect cannot be built on a device, the Host now speaks without it instead of
  the whole sound engine failing.
- New check `scripts/sound-start.mjs` (9): the notice, the wake-up, and both iPad measures with the
  iPad's audio session faked in Chromium. `scripts/audio-check.mjs` has 3 more (20).
- GitHub: the project is at github.com/phil526/dead-air and plays at phil526.github.io/dead-air.

## 0.13 (28 Nov 2026)

Four requests from Philip in a quarter of an hour: the intro animation in the style of the 2D
picture ("make a motion video instead"), bullets for the default gun with energy weapons as an
upgrade, a voice for the Host with crowd cheers and clapping when a round is won, and a little
reverb and delay on that voice. He approved up to 60 credits for the video and up to 50 for the
voice; about 4 and 24 were spent.

- **The Host's welcome on the main menu is a 2D motion clip** made from the approved WELCOME picture
  (Higgsfield, Seedance, one take, 4 credits): he talks, presents, laughs and waves the contestant
  on, in the picture's own drawing style, and loops. It replaces the live close-up of the 3D Host.
  His lines under the screen follow the clip. `docs/VIDEO.md` has the prompt and the method. The
  clip is one sheet of 96 frames (1.2 MB) drawn by the game, because the published page is known to
  load pictures and not known to play video.
- **Guns fire bullets.** The Rating Rifle shoots brass slugs with a dark outline, a thin streak in
  the contestant's colour, a warm muzzle flash and a spent case that flips out; the Showgun shoots
  grey shot and red cases. The rifle's sound is a gunshot (made from the recorded explosion; the
  generator cannot make one).
- **Energy is an upgrade: ENERGY ROUNDS.** The Power-Up that was DOUBLE DAMAGE now turns the rifle's
  and the Showgun's shots into the glowing energy bolts of 0.12 for 10 seconds (was 8), with twice
  the damage and the laser sound. The Spotlight Launcher, a pick-up, still fires its charges of
  light. (Claude's reading of "energy weapons should be an upgrade".)
- **The Host speaks**: 48 shouted lines in the voice "Sterling" (Eleven v4), chosen by Philip from
  four auditions. He opens each round, calls a round won, calls the break, crows over a lost life,
  remarks on streaks, ratings, prizes, power-ups and hazards, and has lines for his own entrance,
  each stage of his fight, his defeat, the win and game over. One line at a time: small talk gives
  way, a line that matters waits, an urgent one cuts in. The script is placeholder
  (`tools/audio/voice.json`). `docs/AUDIO.md` lists when each is said.
- **His microphone**: a slap-back echo and a small room's reverb, both about 12 dB under his voice,
  made by the game so they can be turned up or down without new recordings. The music drops by
  6 dB while he talks.
- **A round won** gets a new, bigger audience cheer (`crowd_win`) with the applause, under his call.
- **OPTIONS, HOST VOICE**: ON or OFF.
- Checks: 32 unit tests (3 new: bullets and energy rounds, a recording for every line of the script,
  the new sounds). `scripts/audio-check.mjs` has 11 new checks for the voice; new
  `scripts/voice-levels.mjs` (his level against music and effects), `scripts/bullets.mjs` (pictures
  of the shots), `tools/video/host_clip.py`, `tools/audio/voice_fetch.py`.
- The page is 14.1 MB (was 11.1), 8.4 MB compressed; the limit for the published page is 16 MB.
- **Nobody has heard the voice or watched the clip move.** Claude looked at stills of the clip and
  measured the sound; Philip's eyes and ears decide.

## 0.12 (28 Nov 2026)

Philip approved the Higgsfield spend ("Music and all effects, about 60", stop at 100 credits). The
music and almost every sound effect are now recordings. **Nobody has listened to them yet**: they
were chosen, cut and levelled from measurements and spectrogram pictures. `docs/AUDIO.md` has the
whole account.

- **Four pieces of music** (ElevenLabs Music v2.5, instrumental): a slinky game-show theme for the menu, driving synth action for the show, a darker piece for the Host, a silly jingle for the commercial break. Each is cut to a whole number of bars (24, 64, 52, 12) and the game starts the next copy at exactly that moment, so the loop stays on the beat while the last echo of the old copy rings out. The boss piece came with two silent bars in the middle, which are closed up.
- **Forty of the 42 effects now play from recordings** (Mirelo; two of the forty are made from another recording, see below): the weapons, hits and bursts, explosion, pick-ups, hazards, the contestant's hurt, shield, death and return, fanfare, jingle, the Host's entrance, his slam and his typing voice, game over, countdown, the television switching on, and the audience (cheer, ooh, applause, roar).
- **Not a plain recording:** the two menu blips (`select`, `back`) stay synthesised, because both takes of each came back silent. The Showgun's shot is the recorded explosion played faster and cut short, after three failed takes of a shotgun. The staff's shot is the recorded rifle played lower, after two failed takes.
- **OPTIONS, SOUND SET**: RECORDED or OLD SYNTH switches the whole game between the new sound and the old synthesised one, music included, at any time.
- **Levels were measured in the running game**, not guessed: `scripts/audio-levels.mjs` plays every sound as the recording and as the old synthesised one and measures the game's output. Effects sit about 3 dB above the old ones (more where the old one was almost inaudible); the music plays about as loud as the old show music.
- Effects are cut to the sound itself (the rifle shot is 0.23 s, the menu tick 0.05 s), and the silence an mp3 decoder leaves at the front is measured and skipped, so shots are not late.
- Decoded music is big, so only the two pieces used most recently are kept in memory; another is decoded again when the show comes back to it (a moment of quiet).
- Cost: about 66 credits (music 43.6, effects 16.5, eleven second takes 6.3). The page grew from 5.1 MB to 11.1 MB (6.2 MB compressed).
- Tools: `tools/audio/process.py` (the cut, level and loop of every sound, one line each), `tools/audio/analyse.py`, `tools/audio/sounds.json` (every prompt), the downloads in `assets/audio/raw/`.
- Checks: `npm test` has four new tests (every recording is in the book that sets its level and loop). `scripts/audio-check.mjs` now also checks the option and the loop timing.

## 0.11 (28 Nov 2026)

Philip asked for the presenter on the intro screen to be animated "like he's hosting the show,
welcoming the next guest", and for the music and sound effects to be replaced with Higgsfield audio.

- **The Host has a skeleton** (`tools/blender/boss_host.py`): fourteen bones, with elbows and wrists, a chin that slides to open his mouth, eyebrows, and three shapes for his right hand (fist, open hand, pointing hand with the thumb up as in the approved WELCOME picture). His left hand keeps the gold microphone. Every part is bound rigidly to one bone, like a toy with ball joints, so nothing stretches. One mesh, 8,212 triangles (was 6,820 in five parts). His design is unchanged.
- **A 16 second `welcome` routine, made in Blender** and stored in the model file: he greets the audience into his microphone and waves, throws his arms wide and laughs, leans in, turns to present the next contestant with an open hand, points down the camera, punches the air and settles. The script places his hands (the microphone's gold ball, his wrist, the way the palm faces) and works out shoulders and elbows from that; `--render` writes twelve pictures of the routine to `assets/blender/renders/boss_host_welcome_*.png`.
- **The intro screen shows him live.** The screen on the left of the main menu, which held the still WELCOME picture, now shows a studio camera's close-up of the 3D Host at his desk playing the routine, with the curtain and the STUDIO 13 sign behind him. The camera moves in while he talks and out for the big gestures. His lines appear under the screen in time with him: "WELCOME TO DEAD AIR!" (the approved call-out), "LIVE FROM STUDIO 13!", "AND NOW...", "PLEASE WELCOME OUR NEXT CONTESTANT!", "COME ON DOWN!". The four new lines are placeholder script. The still picture stays underneath and shows until the model has loaded. The Host on the stage behind the menu plays the same routine.
- In the show he is posed by the game as before (aim, recoil, taunt), now through the skeleton.
- **The game can play recorded sound.** Any `.mp3` put in `assets/audio/` replaces the synthesised sound of the same name (`rifle.mp3`, `crowd_cheer.mp3`, `music_show.mp3`; `pop_2.mp3` is a second take). Recorded music loops by fading its end into its start and fades between menu, show, boss and break. Every sound keeps its synthesised version as the fallback. Checked with test tones, which were then removed: **there are no recordings in this build yet.** The Higgsfield audio waits for Philip's approval of the credits.
- Checks: `scripts/e2e.mjs` has three new checks for the intro (the close-up is live and not blank, the routine plays, his lines follow it). `scripts/intro.mjs` takes pictures of the intro at chosen moments; `scripts/audio-check.mjs` checks that recordings decode and play.
- Cost: the intro screen draws the studio twice (about 330,000 to 370,000 triangles per frame on High, against 210,000 to 310,000 in play). On Low graphics the close-up is drawn every other frame. Not measured on a real device.

## 0.10 (28 Nov 2026)

The studio's shell is Blender-built, which finishes the modelling of Studio 13.

- `tools/blender/env_shell.py` builds fourteen pieces, twelve from approved sheet 09: the grey panelled wall module with studs, dark foot and pale coping; the lintel over each door with the housing for its warning lamp; the wedge that closes two walls at a corner; kerbs; the dark back panel behind the monitors; two audience stands (ten seats by six rows with a gold-lit stair at each end, eight by four) with gold railings; the purple and gold glitter-strand curtain with sequins; the body of the STUDIO 13 marquee with its gold rim; a box truss section and a stage lamp. The other two are the audience silhouettes along the front of the gameplay mock-up (sheet 13), one of them cheering; they replace the code-built figures and halve the crowd's triangles. Editable `assets/blender/env_shell.blend`, exported `assets/models/env_shell.glb`, 4,508 triangles, three check renders.
- The game places them from the channel's layout data: wall panels tiled along each wall, a flight case under every monitor, the truss with eight lamps across the top of the set above the marquee. The sign's lettering, the bulbs and the lamps' glow are still the game's.
- Where sheet 18 differs from sheet 09 (purple curtain walls, a shield-shaped marquee), sheet 09 is followed.
- What the game still draws itself is what moves or changes: the floor picture with the approved logo, bulbs, neon, lamp glow, sign lettering and the screens.
- Checked: all 78 browser checks and a two-contestant playthrough at iPad proportions pass on the build with the shell. The audience silhouettes went in after those runs and were checked with a scripted two-contestant round at Low, Medium and High graphics and under the published page's content policy, all without errors.
- Triangles per frame with two contestants, High graphics: about 210,000 to 310,000 (0.9: 200,000 to 284,000; 0.8: 140,000 to 205,000). Low graphics: about 123,000. Frame rate on a real device is still unmeasured.
- The menu footer no longer says the staff, Host and set are stand-ins (it still did in the first 0.9 page; corrected the same hour).

## 0.9 (28 Nov 2026)

Philip supplied the Production V2 pack: six supplementary modelling sheets (14 to 19) and clean
exports. The original sheets still decide every design; the new sheets only supplied the sides,
backs and construction that the originals do not show. With them, the rest of milestone 3 is built.

- **The five staff are Blender-built** (`tools/blender/char_staff.py`): Stagehand with headset and boom pole, Runner with headband, clipboard and walkie-talkie, Cameraman with the shoulder camera marked 13, Bouncer in suit, bow tie and sunglasses, Hot Potato with gloves, boots, hazard band and fuse. One small rig and a walk cycle each in `assets/blender/char_staff.blend`; the game draws each type instanced in two baked walk poses and swaps between them as they move. 1,108 to 1,608 triangles each.
- **The Host and his hovering desk are Blender-built** (`tools/blender/boss_host.py`): the original silver-haired Host in sunglasses from the original Host sheet, at the curved desk with gold bulb rims, DEAD AIR screen, two microphones, purple chair and hover unit. Desk sides, back and top from sheet 19. Head and both arms are separate parts that the game moves. 6,820 triangles.
- **Rating Rifle, Spotlight Launcher and Buzzsaw Cannon are Blender-built** (`tools/blender/wpn_studio13.py`) from their side views on sheet 08 with widths from sheet 16. All four weapons are now models, in the contestants' hands and on the floor.
- **Studio set pieces are Blender-built** (`tools/blender/env_studio13.py`): door frame and sliding leaves, wall CRT monitor, big corner screen, sign box (APPLAUSE, ON AIR), flight case, studio camera on its pedestal, audience seat, the Host's stage riser. The game places them from the channel's layout data. The walls, seating tiers, curtain and floor are still code-built.
- **Clean exports in use**: seven of the Host's eight television reactions, the Merch advert, and all fifteen HUD icons. The icon atlas had see-through visors and barrels and a dark box round each icon; `tools/art/clean_exports.py` keys every icon again so only the background is transparent. Seven exports arrived flawed (logo, Welcome reaction, STAY TUNED, three adverts) and those pictures stay as crops of the original sheets.
- Thirteen discrepancies between the original and the supplementary sheets are written up in `docs/ASSET_MANIFEST.md`, each with the choice made. In every case the original sheet won.
- Browser checks: all 78 pass. The two-controller check now waits on the game instead of a fixed half second.
- `docs/CHATGPT_PROMPTS.md` now holds only an optional prompt for re-exporting the seven flawed pictures. No further artwork is needed for Studio 13's models.

## 0.8 (28 Nov 2026)

- The Showgun is Blender-built (`tools/blender/wpn_showgun.py`) from the side, top, front and back views on approved sheet 08: purple housing with DEAD AIR on both sides, yellow muzzle band, top rail and sight, dark collar with its yellow band, the drum with blue and slotted yellow bands, ribbed pump, receiver with badge and wedge, yellow-backed grip. 4,044 triangles. Editable `assets/blender/wpn_showgun.blend`, exported `assets/models/wpn_showgun.glb`, six check renders.
- A contestant carrying the Showgun now holds that model, and it is the model that lies on the floor as a pick-up. The Rating Rifle, Spotlight Launcher and Buzzsaw Cannon are still the stand-in block: the sheet shows each of them from one side only.

## 0.7 (28 Nov 2026)

More of milestone 3: the pick-ups are Blender-built.

- Rating Token, Star Point, Extra Life, Temp Shield, Speed Boost, Power-Up, Med Kit and Mystery Crate are built by `tools/blender/pickups.py` from approved sheet 08, with colours sampled from the sheet. Editable `assets/blender/pickups.blend`, exported `assets/models/pickups.glb` (4,164 triangles for all eight), check renders in `assets/blender/renders/pickups_*.png`.
- The token and the crate follow their four-view turnarounds. The other six have one picture each on the sheet and are that picture given thickness.
- Flat pick-ups (star, heart, shield, bolt, clapperboard) now keep their face to the camera and sway, so they read as the icons on the sheet; the token, med kit and crate still turn all the way round.
- New Blender helpers in `da_common.py`: `prism`, `gem`, `star_outline`, `check_renders`.

## 0.6 (28 Nov 2026)

Start of milestone 4: lighting and effects towards the gameplay mock-up (sheet 13).

- Neon glow. Neon tubes, bulbs, signs, screens, shots, flames and the floor logo now spill light, as in the mock-up. The picture is drawn exactly as before and the glow is added on top (`src/render/glow.ts`), so lit models stay crisp. On at Medium and High graphics (cheaper at Medium), never at Low, and OPTIONS has a NEON GLOW switch.
- Each contestant is now one skinned mesh instead of eight or nine, with the Blender materials' colours kept per vertex: about 50 fewer draw calls per frame with two contestants.
- Browser checks: 78 (two new ones for the NEON GLOW switch).

## 0.5 (28 Nov 2026)

First Blender-built models (milestone 3 of the production brief).

- Contestants 1 and 2 are built by `tools/blender/char_contestant.py` from the approved turnarounds: helmet with recessed visor and centre stripe, shoulder armour, belt and buckle, cuffs, fists, boots, chest and back numbers; contestant 2 adds the belt pouches, knee pads and dark palms of its sheet. One 13-bone rig with clips idle, run, dodge, knockout, fire and hit. Editable `assets/blender/char_contestant.blend`, exported `assets/models/char_contestant.glb`.
- In the game the legs follow the direction of travel while the upper body keeps the aim, the dodge is the tucked roll from the sheet, a hit makes the contestant flinch, and a knocked-out contestant falls and lies where they fell for a moment.
- Flame Jet (fixed hazard-striped base, turning nozzle) and the Saw Rail's blade are built by `tools/blender/hazards.py`.
- Models are embedded in the single page and parsed from memory (`src/render/glb.ts`); the stand-ins remain as a fallback.
- The Host's stand-in no longer turns white under sustained fire. GAME OVER lettering fits its television on phones.
- Browser checks can run one section at a time (`E2E_ONLY=keys|pad|touch`).

## 0.4 (28 Nov 2026)

Philip supplied the approved art and production pack for Channel 01, STUDIO 13. The game was rebuilt around it.

- Channels are data: `src/sim/channel.ts` defines what a channel is, `src/channels/studio13.ts` is Studio 13. Rules, renderer, interface and audio read the channel and know nothing about any one studio.
- Arena laid out from the approved sheets: eight sides, four entrance doors, the Host's stage behind the back wall, STUDIO 13 marquee, audience, monitors showing the Host's approved reactions live. Camera angle taken from the gameplay mock-up.
- Approved line-up: the two helmeted contestants, Stagehand, Runner, Cameraman, Bouncer, Hot Potato, and the Host on his hovering desk (all still stand-in models).
- Approved weapons: Rating Rifle, Showgun, Spotlight Launcher, Buzzsaw Cannon, with magazines and automatic reloads. Approved pick-ups.
- Hazards from the sheet: Zap Panel, Saw Rail, Flame Jet, each inactive, warning, active.
- The Host's named attacks: RATING BEAM, AD BREAK, STUDIO DROP, AUDIENCE SURGE, plus fan shots, a spiral and a desk charge.
- Commercial break from the sheet: the Host on the big set, three of the four approved adverts, each with its reward.
- Menus and HUD rebuilt from the approved HUD sheet: main menu (PLAY, CONTESTANTS, ARENAS, OPTIONS, CREDITS), pause (RESUME, RESTART ROUND, OPTIONS, QUIT TO MENU), round and BOSS ALERT cards, A WINNER! and GAME OVER screens, player panels, rating meter, multiplier, boss bar. Approved logo option 1.
- 2D pictures are cut straight from the approved sheets by `tools/art/crop_sheets.py`. The invented Host face from 0.3 is deleted.
- Round checkpoints: RESTART ROUND in pause, TRY AGAIN on game over.
- Tests: 25 rule tests, 76 browser checks.
- New documents: asset manifest, architecture, controls, ChatGPT prompt for missing references.

## 0.3 (27 Nov 2026)

Philip's direction after playing 0.2: "the design needs to look more like a 80s late night game show with tv screens appearing during a commercial break with the host on the screen taunting you".

- Commercial break: the sponsor break is now a wall of CRT TV sets. The Host appears on the big one (static, then his face) and taunts the contestants with a line chosen from how the round went (hits taken, lives lost, ratings, winnings, who is ahead in two-player, which round). The three sponsor rewards are adverts on three smaller sets. New advert jingle, TV switch-on and babble sounds.
- Stand-in studio restyled as a 1980s late-night set: dark glossy floor with neon markings and a pool of light, glitter curtain walls, neon tubes, APPLAUSE and ON AIR light boxes, spotlight beams, a darker audience, and four CRT monitors on the far wall where the Host reacts live (laughs when a contestant is hit, shocked by streaks, furious late in the boss fight).
- Interface restyled as 1980s broadcast graphics: chrome and neon title, glowing panels and buttons, optional TV scan lines (Settings > TV SCAN LINES).
- Hot Potato is now red so it shows on the dark floor.
- The Host's face (src/render/hostface.ts) and his lines (src/ui/taunts.ts) are stand-ins: the face is to be replaced by the approved ChatGPT expression sheet, and the lines are placeholder script.
- Art brief rewritten for this direction, with a new Prompt 10 (the Host on TV).
- 3 new browser checks (50 in all).

## 0.2 (27 Nov 2026)

Philip could not fire. Firing worked only by dragging the right thumb, pushing the right stick or clicking the mouse, and on touch nothing on screen said so.

- Touch: the MOVE and FIRE sticks show from the start; holding the right thumb down fires at the nearest enemy, dragging aims.
- Controller: X, Y, B, RT and RB fire at the nearest enemy when the right stick is centred. PC pads that report a trigger on a stick axis no longer fire by themselves.
- Keyboard: F, E, J, Enter or Ctrl fire (at the mouse pointer if the mouse is in use, else at the nearest enemy).
- The control hint stays on screen until the first shot, and covers touch. Touch sticks hide while a controller is in use.
- 6 new browser checks (47 in all).

## 0.1.0 (27 Nov 2026)

First playable vertical slice.

- Simulation: contestants, dash, four weapons, five enemy types, three rounds, boss with three stages, hazards, prizes, power-ups, ratings, sponsor drops and rewards, difficulty levels, two-player scaling.
- Rendering: stand-in arena, characters, boss and pick-ups; instanced enemies, shots and particles; fitted top-down camera; quality levels.
- Input: gamepads (one or two), keyboard and mouse, shared keyboard for two, touch sticks.
- Audio: synthesised placeholder effects, crowd reactions and music.
- Interface: title with a bot-played backdrop, how to play, settings, HUD, pause, sponsor break, results with a studio record.
- Tools: rule tests, browser checks, balance runs, screenshot tour, artifact page builder, Blender pipeline test.
