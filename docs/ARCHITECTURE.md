# Architecture

DEAD AIR is built so that a new channel (a new presenter, studio, staff, hazards and
boss) is new data and new art, not new game code. Only Channel 01, Studio 13, exists.

## Layers

```
src/sim/        the rules. No Three.js, no DOM, no audio. Deterministic from a seed.
  channel.ts    the ChannelDef types: what a channel is made of
  world.ts      World: step(dt, inputs) -> events; waves, staff, weapons, hazards, boss, ratings, break
  arena.ts      eight-sided floor maths (inside, confine, rayToWall, doorways)
  config.ts     tuning shared by every channel (contestant speed, lives, ratings, difficulty)
  bot.ts        scripted contestant for tests, balance runs and the menu backdrop
src/channels/   one data file per channel
  studio13.ts   Channel 01: arena, doors, weapons, staff, hazards, waves, the Host, adverts, rewards
  index.ts      the list of channels and DEFAULT_CHANNEL
src/render/     Three.js picture of a World. Reads it, never changes it.
  view.ts       camera, instanced drawing of staff / shots / pick-ups / hazards, lights; loads the Blender models
  arena.ts      the set, laid out from the channel's ArenaDef: Blender set pieces and shell placed by data; draws the floor, bulbs, neon and screens
  models.ts     code-built fallbacks shown until the Blender models are read
  pictures.ts   2D pictures from the approved sheets and clean exports
  fx.ts         particles, rings, screen shake
  glow.ts       neon glow added over the finished picture (Medium and High graphics)
  glb.ts        reads the embedded Blender GLB files from memory (bakedGeometry, pivotGeometry)
  contestant.ts the Blender-built contestant: rig, animation blending, one merged mesh
  host.ts       the Blender-built Host: skeleton, the welcome routine he plays on the stage behind the menu, direct posing for the show
src/ui/         menus and HUD in HTML and CSS, laid out from sheet 12
src/input/      keyboard, mouse, gamepads, touch -> one PlayerInput per contestant
src/audio/      sound and music (Web Audio): recordings from assets/audio where they exist (samples.ts, levels and loops in recordings.json), synthesised otherwise; see docs/AUDIO.md
src/main.ts     game loop and screen flow (menu, show, break, results)
```

The rule that keeps this portable: `sim/` imports nothing from the other folders, and
the other folders only read `world` and its events. The rules can be tested without a
browser (`npm test`) and moved to another engine later.

## What a channel defines

`ChannelDef` in `src/sim/channel.ts`:

| Field | Meaning |
| --- | --- |
| `id`, `number`, `name`, `intro`, `currency` | "CHANNEL 01", "STUDIO 13", the opening card, the money sign |
| `arena` | Floor size, corner cut, door positions, the presenter's stage, tile size |
| `weapons`, `startWeapon` | Each weapon's kind (`bullet`, `spread`, `launcher`, `saw`), damage, rate, magazine, reserve |
| `enemies` | Each member of staff: behaviour (`chaser`, `zigzag`, `shooter`, `charger`, `bomber`), model name, health, speed, value |
| `hazards` | Where each Zap Panel, Saw Rail and Flame Jet sits |
| `waves` | For each round: who comes through which door and when, and how many hazards are live |
| `boss` | Health, the attack rotation for each of three stages, attack names, who a summon sends in |
| `adverts`, `rewards`, `sponsors` | The fake adverts in the break and what each can hand out |
| `presenter` | The presenter's on-air reactions (picture and caption) |
| `deliveries` | What the stage crew drops into the arena during a round, with weights |

Behaviours and attack kinds are a fixed vocabulary implemented once in `world.ts`.
A channel picks from them and sets the numbers.

## Adding a channel later (not being done now)

1. Approved art for the channel goes in `art/approved/<channel>/`; crops are added to `tools/art/crop_sheets.py`.
2. A new `src/channels/<channel>.ts` exports a `ChannelDef`; it is added to the list in `src/channels/index.ts`.
3. Models: each `model` name in the data needs a GLB (see `docs/ASSETS.md`). Today `view.ts`
   maps Studio 13's model names to its GLB files directly (`ENEMY_MODELS`, the boss, weapon and
   set kit loads); a second channel would move that table into the channel's own data.
4. The ARENAS screen shows the one channel today, next to a "MORE CHANNELS, PLEASE STAND BY"
   card. Listing several and choosing between them is a small change in `src/ui/ui.ts` and
   `src/main.ts` (which starts every show with `DEFAULT_CHANNEL`).

New code is only needed when a channel wants something the vocabulary does not have:
a new enemy behaviour or boss attack (one function in `world.ts`, plus how it is drawn
in `view.ts`), or a floor that is not eight-sided (`arena.ts`).

## Screen flow

`menu` (attract show behind the main menu) -> `playing` (round intro, wave, clear) ->
`break` (commercial break: three adverts, choose one reward) -> next round ... ->
boss intro, boss -> `results`. `paused` sits over `playing`.

A checkpoint is saved at the start of each round. RESTART ROUND (pause) and TRY AGAIN
(game over) start that round again with the winnings held at that point.

## Rendering budget

Staff (two meshes per type, one per walking pose), shots, pick-ups, bulbs, seats and the audience are instanced. One shadowed key
light, two unshadowed rim lights and a hemisphere light; neon is emissive material, not
lights. The glossy floor is a planar mirror (off on Low). `view.stats` reports draw
calls and triangles per frame including the mirror pass.

## Build and publish

`npm run build` makes one self-contained `dist/index.html` (pictures inlined).
`node scripts/artifact.mjs <out.html>` strips it to the page that is published as the
Claude artifact. That page's content rules block `fetch()` of `data:` URLs, so the GLB models
are embedded as base64 and read with `GLTFLoader.parse()`.
