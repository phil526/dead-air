# Asset pipeline

How approved artwork becomes something in the game. Which sheet feeds which asset,
and what is still a stand-in, is in `docs/ASSET_MANIFEST.md`.

## 1. Concept art (ChatGPT)

Approved sheets live in `art/approved/studio13/`, numbered as they arrived in the
production pack. A sheet is never overwritten or replaced without Philip's approval.
`art/approved/studio13_v2/` holds the Production V2 supplement: modelling sheets 14 to 19
(extra views only; where they differ from an original sheet the original wins), clean exports
and extra logo variants (not used: logo option 1 stays).

2D pictures for menus, HUD and monitors are made in two steps, and nothing is redrawn in either:

1. `tools/art/crop_sheets.py` cuts pictures out of the original sheets.
2. `tools/art/clean_exports.py` replaces those that have a sound clean export: seven Host
   reactions, the Merch advert, and the fifteen HUD icons, which it keys again so that only
   the background is transparent (the atlas arrived with see-through visors and barrels).

## 2. Blender (scripts in `tools/blender/`)

Each asset is built by a Python script so it can be rebuilt and adjusted:

```
python tools/blender/<script>.py                        # standalone module: pip install bpy
blender --background --python tools/blender/<script>.py # or inside Blender
```

| Script | Builds | Files |
| --- | --- | --- |
| `char_contestant.py` | Both contestants, one rig, six clips | `char_contestant.blend`, `.glb` |
| `char_staff.py` | Stagehand, Runner, Cameraman, Bouncer, Hot Potato: rigged, with a walk each, and two baked walking poses per type for the game | `char_staff.blend`, `enemies.glb` |
| `boss_host.py` | The Host and his hovering desk: one mesh on a fourteen-bone skeleton, and the `welcome` routine | `boss_host.blend`, `.glb` |
| `wpn_showgun.py` | Showgun | `wpn_showgun.blend`, `.glb` |
| `wpn_studio13.py` | Rating Rifle, Spotlight Launcher, Buzzsaw Cannon | `wpn_studio13.blend`, `weapons.glb` |
| `pickups.py` | Eight pick-ups | `pickups.blend`, `.glb` |
| `hazards.py` | Flame jet, saw blade | `hazards.blend`, `hazard_*.glb` |
| `env_studio13.py` | Nine set pieces: door frame and leaf, CRT, big screen, sign box, flight case, camera, seat, stage riser | `env_studio13.blend`, `.glb` |
| `env_shell.py` | The studio's shell: wall panel, lintel, wall corner, kerb, kerb corner, back panel, two audience stands, curtain, marquee, truss section, stage lamp, and two audience silhouettes | `env_shell.blend`, `.glb` |

Add `--render` to any of them for check renders made with Cycles (`assets/blender/renders/`).
`DA_COUNT=1` makes `char_staff.py` print the triangles of every part.
`da_common.py` holds the shared helpers: materials, rounded boxes, limbs, prisms, booleans,
raised text, rigid skinning, mirroring, check renders.

`pipeline_test_crate.py` is the first pipeline test: it builds the grey-box sponsor
crate, saves `assets/blender/prop_sponsor_crate_blockout.blend` and exports
`assets/models/prop_sponsor_crate_blockout.glb` (432 triangles). Verified in the
cloud workspace with Blender 5.3's Python module on 27 Nov 2026.

Conventions (in `da_common.py`):

| Rule | Value |
| --- | --- |
| Scale | 1 Blender unit = 1 metre = 1 game unit. A contestant is about 2 m tall on screen |
| Facing | Model faces -Y in Blender, which exports as +Z, the game's forward |
| Origin | On the floor, centre of the footprint. A part that the game turns (the Host's head and arms, a door leaf, a big screen) has its origin at its pivot |
| Object names | `DA_<Category>_<Name>`: `DA_Char_Contestant1`, `DA_Enemy_Stagehand`, `DA_Prop_SponsorCrate`, `DA_Env_Studio13` |
| Material names | `DA_MAT_<Name>`, shared across assets (one toy-plastic material per palette colour) |
| Files | `assets/blender/<name>.blend` and `assets/models/<name>.glb`, lower case with underscores |
| Export | GLB, transforms applied, +Y up |
| Animation clips | `idle`, `run`, `fire`, `dash`, `hit`, `knockout` (characters); enemies add `attack` |

Triangle budgets (guide for stable frame rate on tablets and phones):

| Asset | Triangles | Notes |
| --- | --- | --- |
| Contestant | up to 7,000 | Two on screen. Built: 6,044 and 6,348 |
| Common enemy | up to 800 | Up to 64 on screen, drawn instanced. **Built: 1,108 to 1,608, over the guide.** The caps, headsets, props and the number 13 are what make them read as sheet 04's characters. To be judged against a real device's frame rate; the script's bevel settings can bring them down |
| Bouncer | up to 1,500 | A few at a time. Built: 1,408 |
| Boss | up to 8,000 | Separate head, arms and desk. Built: 6,820 |
| Weapon | up to 2,000 | Built: 1,164 to 1,708; the Showgun, built first, is 4,044 |
| Pick-up or prop | up to 1,200 | Drawn instanced, a handful on screen. Built: 40 (star) to 1,156 (Rating Token) |
| Arena | up to 40,000 | One merged static mesh plus instanced crowd, seats and bulbs. The nine set pieces are 112 to 1,128 each and the shell pieces 24 to 1,480; placed round the studio the shell is about 12,000 and the 90 audience figures about 14,000 |

## 3. Into the game

The game loads the **packed** models in `assets/models/packed/` (about 70% smaller: meshoptimizer geometry compression, unpacked in `src/render/glb.ts` by MeshoptDecoder). After Blender writes a model to `assets/models/`, run

```bash
scripts/pack-models.sh assets/models assets/models/packed -vnf
```

`-vnf` keeps normals as plain numbers: the view merges model parts with code-made shapes, and a merge needs both kinds to match.

Code-built stand-ins live in `src/render/models.ts` and `src/render/arena.ts`. They show for
a moment while the models are read, and stay as the fallback if a model fails to load.

| Stand-in | Replaced by |
| --- | --- |
| `playerModel()` | `char_contestant.glb` |
| `enemyGeometry(type)` | `enemies.glb`: `DA_Enemy_<Name>_A` and `_B`, the two walking poses |
| `bossModel()` | `boss_host.glb`: mesh `DA_Boss_Host` on rig `DA_Rig_Host`, clip `welcome` (`src/render/host.ts`) |
| `pickupGeometry(kind)` | `pickups.glb` for the eight pick-ups; `wpn_showgun.glb` and `weapons.glb` for weapons lying on the floor |
| weapon block in the hand | `wpn_showgun.glb`, `weapons.glb` |
| hazard shapes in `view.ts` | `hazard_flame_jet.glb`, `hazard_saw.glb` |
| blocks in `buildArena()` | `env_studio13.glb` (nine set pieces) and `env_shell.glb` (walls, kerbs, stands, curtain, marquee, truss), placed from the channel's layout. The stands are built for the rows and columns `arena.ts` seats, and the wall, tier and door sizes at the top of `env_shell.py` are the ones in `arena.ts`: change them together |

Notes for integration:

- The single-file build has no separate files to fetch, so each GLB is imported with
  `?inline` (base64 text), decoded and parsed from memory in `src/render/glb.ts`
  (a published Claude artifact blocks `fetch()` of `data:` URLs). GLBs carry no textures.
- Rigged characters (`src/render/contestant.ts`) keep their skeleton and clips and are drawn
  with the game's toy-plastic material in the GLB's material colours.
- Rigid props (`bakedGeometry()` in `glb.ts`) are merged into one geometry with the material
  colours baked into vertex colours, so they share one material and can be instanced.
- Object names must not rely on dots: three.js strips them on load (`arm.L` becomes `armL`).
- Parts that turn (`pivotGeometry()` in `glb.ts`) are baked the same way and moved so the
  Blender object's origin is the geometry's origin; the function also returns where that was.
- Staff are drawn with instancing, which cannot carry a skeleton. Each type therefore has two
  instanced meshes, one per baked walking pose, and a member of staff that is moving is drawn
  in one or the other in step with its stride, on top of the hop and lean it already had.
  The rig and walk action stay in `char_staff.blend` for when full animation is wanted.
- The set kit arrives after the first frame: the arena is built from blocks, then rebuilt
  once with the Blender pieces when `env_studio13.glb` and `env_shell.glb` have been read.
- The curtain is the one Blender piece drawn unlit (it stands for tinsel under stage light):
  `arena.ts` darkens its vertex colours towards the top and the foot.
- Collision sizes are set in `src/sim/config.ts` and do not come from the models.

## 4. Sound (Higgsfield)

Music, sound effects and the Host's voice (script: `tools/audio/voice.json`) are generated with Higgsfield from the prompts in `tools/audio/sounds.json`
(each run costs credits and needs Philip's say-so), downloaded to `assets/audio/raw/`, and turned
into the game's files by `python3 tools/audio/process.py`. `docs/AUDIO.md` lists every sound, how
it is cut, what could not be generated, and how the result was checked without anyone listening.

## 5. Video (Higgsfield)

The Host's welcome on the main menu is a motion clip generated from the approved WELCOME picture
(each run costs credits and needs Philip's say-so), downloaded to `assets/video/raw/` and packed
into a sheet of frames by `python3 tools/video/host_clip.py`. `docs/VIDEO.md` has the prompt, the
check against the approved art and the way the game plays it. Generated video is used only to make
an approved picture move; new designs still come from ChatGPT.
