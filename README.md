# DEAD AIR

An original 3D twin-stick arcade survival shooter for the browser, set in a dystopian
televised game show. One or two contestants fight the show's staff through three rounds
in STUDIO 13, pick a sponsor in each commercial break, and then face the Host.

**Play it:** https://phil526.github.io/dead-air/ (published from `main` by `.github/workflows/pages.yml`).

**Status: prototype 0.16 (29 Nov 2026).** Channel 01, Studio 13 is playable from the main
menu to the results screen, laid out from the approved art pack and its Production V2
supplement. The menus, HUD and 2D pictures come from the approved sheets and clean exports.
Every model is built in Blender: the two contestants, the five staff, the Host and his desk,
all four weapons, the pick-ups, the hazards, the set pieces and the studio's shell (walls,
audience stands, curtain, marquee, lighting truss). The game itself draws only what moves or
changes: the floor picture, bulbs, neon and the screens. On the main menu the Host opens the show
in a 2D motion clip made from the approved WELCOME picture ([docs/VIDEO.md](docs/VIDEO.md)). The
music, the sound effects and the Host's voice were generated with Higgsfield and cut and levelled
by script ([docs/AUDIO.md](docs/AUDIO.md)); the old synthesised sound is one option away, and so is
a silent Host. **Nobody has yet listened to the sound or the voice, watched the clip move, measured
the frame rate on a real device, or (Philip) reviewed the models.** See [docs/STATUS.md](docs/STATUS.md).

## Who does what

| Role | Tool | Notes |
| --- | --- | --- |
| Creative direction, concept art, visual assets | ChatGPT | Approved sheets in `art/approved/studio13/` are the source of truth. `art/approved/studio13_v2/` holds the supplementary modelling sheets 14 to 19 and the clean exports, which add views but replace nothing |
| Production 3D: modelling, materials, rigging, animation | Blender | Python scripts in `tools/blender/`, `.blend` in `assets/blender/`, GLB in `assets/models/` |
| Programming, architecture, Blender automation, integration, testing, deployment | Claude | Everything in `src/`, `scripts/`, `tools/` |

Nothing approved is redesigned in code or in Blender. Where the original and the
supplementary sheets disagree, the original wins and the difference is written up in
`docs/ASSET_MANIFEST.md`. Where art is missing, `docs/CHATGPT_PROMPTS.md` holds the prompt
that asks ChatGPT for it.

## Documents

| File | What it is |
| --- | --- |
| `docs/brief/START_HERE_CLAUDE.md`, `docs/brief/READ_FIRST_V2.md` | The production brief that came with the art pack, and the note that came with the V2 supplement |
| `docs/ASSET_MANIFEST.md` | Every approved sheet and export, what it is used for, what is Blender-built, the discrepancies found and the choice made for each |
| `docs/ARCHITECTURE.md` | Code layers, what a channel defines, how a later channel is added |
| `docs/CONTROLS.md` | Controller, keyboard, mouse and touch controls |
| `docs/ASSETS.md` | The Blender pipeline: conventions, budgets, how a GLB reaches the game |
| `docs/CHATGPT_PROMPTS.md` | An optional prompt for re-exporting seven flawed clean exports. Nothing else is needed for Studio 13 |
| `docs/STATUS.md` | What is done, what was checked and how, known limitations, what is next |

## Run it

```
npm install
npm run dev        # http://localhost:5173
npm run build      # type check, then one self-contained dist/index.html
npm test           # 25 rule tests, no browser needed
npm run preview    # serve the build on http://localhost:4173
npm run e2e        # 81 browser checks against the preview: keyboard, mouse, controller, touch
```

`E2E_ONLY=keys|pad|touch npm run e2e` runs one section. The checks take about five minutes
in the cloud workspace because the browser there renders in software.

Other tools:

- `node scripts/tour.mjs http://localhost:4173/ <folder> [players] [width] [height] [touch]`
  plays the whole show with the scripted contestant and saves a screenshot of every stage.
- `node scripts/intro.mjs http://localhost:4173/ <folder> [seconds,seconds,...] [width] [height]`
  saves pictures of the intro screen, and of the Host's screen alone, at moments of his 2D clip.
- `node scripts/xbox-check.mjs http://localhost:4173/` checks the loading page, the Xbox layout, notices and pause
  (in Chromium with `?xbox`; not on a console).
- `node scripts/audio-check.mjs http://localhost:4173/` checks that the recordings in
  `assets/audio/` decode and play in the built game, that the option brings back the old sound,
  and that the music comes round exactly on its loop, and that the Host's voice takes turns
  properly. `node scripts/voice-levels.mjs <url>` measures his voice against music and effects.
- `node scripts/bullets.mjs http://localhost:4173/ <folder>` saves pictures of bullets and of
  ENERGY ROUNDS in a running show.
- `python3 tools/audio/process.py` makes the game's sounds from the Higgsfield downloads in
  `assets/audio/raw/`; `python3 tools/audio/analyse.py` measures them;
  `node scripts/audio-levels.mjs http://localhost:4173/` measures how loud each one plays in the
  game against the old synthesised one.
- `npx tsx scripts/balance.ts [players] [skill 0-1] [shows] [easy|normal|hard]` plays whole
  shows without a browser and prints the results.
- `python3 tools/art/crop_sheets.py` cuts the 2D pictures out of the approved sheets, then
  `python3 tools/art/clean_exports.py` takes the Host reactions, one advert and the HUD icons
  from the V2 clean exports (both need Pillow; the second also needs numpy).
- The Blender models are rebuilt by the scripts in `tools/blender/` (`pip install bpy`, or run
  them with `blender --background --python`). Add `--render` for check renders:
  `char_contestant.py` (both contestants), `char_staff.py` (the five staff), `boss_host.py`
  (the Host and desk), `wpn_showgun.py`, `wpn_studio13.py` (rifle, launcher, buzzsaw),
  `pickups.py`, `hazards.py`, `env_studio13.py` (the set pieces), `env_shell.py` (walls, stands,
  curtain, marquee, truss).
- `node scripts/artifact.mjs <out.html>` makes the page that is published as a Claude artifact.

Browser scripts use the Chromium and Playwright that ship with the cloud workspace.

## The show (Channel 01)

- One arena, STUDIO 13: eight-sided floor, four entrance doors, the Host's stage at the back.
- One contestant, or two on the same screen (blue and green).
- Three escalating rounds, a commercial break after each, then the Host on his hovering desk in three stages.
- Staff: Stagehand, Runner, Cameraman, Bouncer, Hot Potato.
- Weapons: Rating Rifle (the one you start with, unlimited spare ammunition), Showgun,
  Spotlight Launcher, Buzzsaw Cannon. The Rating Rifle never reloads; each pick-up weapon has a magazine and reloads by itself.
- Pick-ups: rating tokens, star points, med kit, temp shield, speed boost, power-up, extra life, mystery crate.
- Hazards: Zap Panel, Saw Rail, Flame Jet, each with inactive, warning and active states. They hurt staff too.
- Audience rating: rises with knockouts and streaks, falls when you are hit or idle, and multiplies winnings up to x5.
- Commercial break: three of the four approved adverts; choosing one gives its reward.
- The Host: RATING BEAM, AD BREAK (staff summons), STUDIO DROP (falling flight cases), AUDIENCE SURGE (ring waves), plus fan shots, a spiral and a desk charge.
- Easy, Normal and Hard; more staff when there are two contestants. No gore.

## Graphics levels

OPTIONS > GRAPHICS. Touch devices start on Medium, everything else on High.

| Level | What it draws |
| --- | --- |
| High | Shadows, floor reflections, neon glow, full resolution (up to 2x) |
| Medium | The same with smaller shadow and reflection buffers, a cheaper glow, resolution up to 1.5x |
| Low | No shadows, reflections, glow or smoothing; 1x resolution; fewer particles |

NEON GLOW can also be switched off by itself. Frame rate has not been measured on a real
device yet (see `docs/STATUS.md`).

## Code layout

See `docs/ARCHITECTURE.md`. In one line: `src/sim/` is the rules, `src/channels/studio13.ts`
is the data for this channel, `src/render/` draws it, `src/ui/` is menus and HUD.

Dependencies: three, vite, typescript, vite-plugin-singlefile, vitest, tsx. Nothing else.
