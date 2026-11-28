# Asset manifest: Channel 01, Studio 13

What each approved sheet is used for, what stands in for it on screen today, and
what is still missing. Updated for prototype 0.10 (28 Nov 2026), after the V2 production pack.

Rules this file follows (from the master instructions and `docs/brief/START_HERE_CLAUDE.md`):
the sheets in `art/approved/studio13/` are the source of truth, they are concept
references and not 3D assets, nothing approved is redesigned in code, and every 3D
model on screen is a temporary code-built stand-in until its Blender script exists.
Since the V2 pack: the original sheets stay authoritative and sheets 14 to 19 are supplementary.

Status words: **Crop** = a straight cut-out of the approved sheet, used as a 2D picture.
**Stand-in** = temporary code-built shape coloured from the sheet. **Blender** = built
by a script in `tools/blender/`, with an editable `.blend` and a GLB that the game loads.

## Approved sheets

| Sheet | Shows | Used in the game for |
| --- | --- | --- |
| `02_blue_original.png` | Contestant 1, blue, helmet, turnaround and icon | The Blender Contestant 1 (`char_contestant.py`) |
| `03_green_original.png` | Contestant 2, green, helmet, turnaround and icon | The Blender Contestant 2 (`char_contestant.py`) |
| `04_enemy_lineup.png` | Stagehand, Runner, Cameraman, Bouncer, Hot Potato in one line-up | The five Blender staff: shapes, sizes, colours, props (`char_staff.py`) |
| `06_host_tv.png` | The Host on television, eight reactions | Studio monitors, menu, break, results (crops) |
| `07_commercial_break.png` | Commercial break layout, four fake adverts, three small TV cards | Break screen layout, advert pictures (crops) |
| `08_weapons_pickups.png` | Four weapons, nine pick-ups, turnarounds of the Showgun, Rating Token and Mystery Crate | HUD weapon and reward icons (crops), the Blender pick-ups |
| `09_studio_13.png` | The arena: eight sides, four doors, Host stage, audience | Arena layout and proportions |
| `10_hazards.png` | Zap Panel, Saw Rail, Flame Jet, each inactive / warning / active | Hazard states and colours |
| `11_logo_option_1_approved.png` | Logo option 1, "Classic TV" | Menu logo and the floor logo (crop) |
| `12_hud_menus.png` | HUD, main menu, pause, results, round and boss cards | All menus and the HUD, rebuilt in HTML and CSS to match |
| `13_gameplay_visual_target.png` | The final gameplay mock-up | Camera angle, lighting, composition and HUD placement target |

Not for Studio 13: `art/reference/future_channels/` (later channels) and
`art/reference/archive_variants/` (earlier candidates). Nothing in the game reads them.

## The V2 production pack (28 Nov 2026)

`DEAD_AIR_Studio_13_Claude_Production_v2.zip`. Its instructions are in `docs/brief/READ_FIRST_V2.md`.
The eleven original Studio 13 sheets in it are identical, file for file, to the ones already here.
What is new is kept in `art/approved/studio13_v2/`:

| Folder | Holds | Used for |
| --- | --- | --- |
| `modelling_references/14_staff_turnaround_a.png` | Stagehand, Runner, Cameraman: front, side, back, three-quarter, and their props | Side and back detail of the Blender staff |
| `modelling_references/15_staff_turnaround_b.png` | Bouncer and Hot Potato turnarounds, the "about to blow" state | Side and back detail of the Blender staff |
| `modelling_references/16_weapon_turnarounds.png` | Rating Rifle, Spotlight Launcher, Buzzsaw Cannon: side, top, front, back, and their shots | The three Blender weapons |
| `modelling_references/17_pickup_turnarounds.png` | Seven pick-ups from four sides | Depth and backs of the Blender pick-ups |
| `modelling_references/18_studio13_props.png` | Door, curtain walls, stage riser, marquee, light boxes, monitors, camera, flight case, seating, floor tile | The Blender studio set |
| `modelling_references/19_host_desk_reference.png` | The hovering desk from four sides, a seated presenter | The Blender desk and the Host's suit |
| `clean_exports/` | Host reactions, stay-tuned picture, adverts, HUD icon atlas, logo | Screens, break, HUD (`tools/art/clean_exports.py`) |
| `additional_branding/` | Two more logos | Not used: the pack says they do not replace logo option 1 |

### Discrepancies between the V2 pack and the original approved art

The pack itself says the original designs stay authoritative and sheets 14 to 19 are supplementary.
Where they disagree, the original sheet wins, and this is what was done:

| # | Discrepancy | What the game does |
| --- | --- | --- |
| 1 | Sheets 14 and 15 draw the staff as realistic adults (long legs, small heads, detailed faces). Sheet 04 shows chunky toy figures with big heads. | Models keep sheet 04's toy proportions, faces and colours. Sheets 14 and 15 supply only what sheet 04 cannot show: backs, sides, belts, harnesses, the number 13, props. |
| 2 | Sheet 19's presenter (dark hair, moustache, no sunglasses) is not the original Host, although the sheet labels him "approved original". Sheet 18's "large Host screen" shows the same man. | The Host model is the original silver-haired Host in sunglasses (sheet 06 and the original Host sheet). Sheet 19 is used for the desk and the cut of the suit only. Screens show the approved reactions. |
| 3 | Sheet 17's pick-ups differ in detail from sheet 08's icons (gold rims on heart and shield, a gold star on the shield, black-and-white clapper stripes, grey corners on the med kit). | Sheet 08 stays the colour and design reference. Sheet 17 is used for thickness and backs only. |
| 4 | `clean_exports/logo_option1.png`: the transparency mask cuts into the right side of "DEAD" and "AIR" and has holes. | Not used. The logo stays a crop of sheet 11, drawn with screen blending. |
| 5 | `host_tv_01.png` carries part of the sheet's yellow "THE HOST" label. `host_stay_tuned.png` carries part of the "COMMERCIAL BREAK" label and cuts off "TUNED!". | Not used. Those two pictures stay crops of sheets 06 and 07, which hold the whole picture. |
| 6 | `ad_turboboost.png`, `ad_cleancam.png` and `ad_audienceplus.png` cut lettering off at an edge. | Not used. Those three stay crops of sheet 07. `ad_merch.png` is used. |
| 7 | `hud_icons.png` was keyed by darkness: helmet visors and the dark parts of the weapons are see-through, a faint dark rectangle and a frame line surround each icon. | Used, after keying again so that only the darkness outside each icon is cleared. |
| 8 | The Access Pass now has a turnaround (sheet 17) and an icon, but the brief gives it no job in the game. | Icon is ready (`pk_pass.png`). No model and no rule yet. |
| 9 | The pack holds no export of the three small television cards of sheet 07 (break, right back, logo). | They stay crops of sheet 07. |
| 10 | Sheet 19's desk is angular and grey, with a "13" plate, chevrons and red dome buttons. The approved studio sheets 09 and 13 and the original Host sheet all show a curved purple counter with gold bulb rims, a DEAD AIR screen, two desk microphones and a purple chair in a gold frame. | The desk model follows sheets 09 and 13 and the original Host sheet. Sheet 19 supplies only the chair back and the hover unit from below. The 13 plate, chevrons and red buttons are left out. |
| 11 | Sheet 16 redraws the three weapons with other details: a "13" plate on the rifle and launcher, carry handles, a different scope, a different stock. Sheet 08's side views differ. | Models follow sheet 08's side views part for part. Sheet 16 supplies widths only (top, front and back views). |
| 12 | Sheet 18 differs from sheet 09: purple doors with a "13" (sheet 09: grey doors with chevrons only), magenta seats (purple), a shield-shaped marquee (a rounded bar), flight cases with a hazard stripe and "13" (plain dark cases). | Set pieces and the shell follow sheet 09. Sheet 18 supplies construction only: sides, tops, thickness, the camera pedestal, the seat's shape, how a wall section is capped. |
| 13 | The gameplay mock-up (sheet 13) shows a different presenter and different staff. | As the pack says, sheet 13 is used for lighting, camera and HUD placement only. |

## 2D pictures (in `src/assets/art/`, made by `tools/art/crop_sheets.py` then `tools/art/clean_exports.py`)

| Picture | From | Used for |
| --- | --- | --- |
| `host_laugh`, `host_interesting`, `host_down`, `host_twist`, `host_hmm`, `host_winner`, `host_gameover` | V2 clean exports `host_tv_02` to `08`, edges trimmed | The Host's live reactions on the studio monitors, the menu TV, the results TV |
| `host_welcome` | Crop of sheet 06 (the export carries a label fragment) | The same |
| `host_staytuned` | Crop of sheet 07 (the export is cut and carries a label fragment) | The big television in the commercial break |
| `ad_merch` | V2 clean export | Sponsor advert in the break |
| `ad_turboboost`, `ad_cleancam`, `ad_audienceplus` | Crops of sheet 07 (the exports cut lettering off) | Sponsor adverts in the break |
| `tv_break`, `tv_rightback`, `tv_logo` | Crops of sheet 07 (not in the pack) | Break card and the small sets either side of the break title |
| `logo` | Crop of sheet 11, logo option 1 (the export's mask is faulty) | Main menu and the centre of the studio floor |
| `icon_p1`, `icon_p2` (PNG) | V2 `hud_icons.png`, keyed again | HUD head icons |
| `wpn_rifle`, `wpn_showgun`, `wpn_launcher`, `wpn_buzzsaw` (PNG) | V2 `hud_icons.png`, keyed again | HUD weapon picture |
| `pk_token`, `pk_star`, `pk_life`, `pk_shield`, `pk_speed`, `pk_power`, `pk_medkit`, `pk_crate`, `pk_pass` (PNG) | V2 `hud_icons.png`, keyed again | Reward icons in the break; `pk_pass` (Access Pass) is not used yet |

Nothing is redrawn. The HUD icons now have clean transparency. The other pictures are small
(about 320 pixels wide), which suits the studio monitors but is soft on a large menu.

## 3D assets

Every model below is **Blender-built**: a script in `tools/blender/`, an editable `.blend` in
`assets/blender/`, a GLB in `assets/models/` that the game loads, and check renders in
`assets/blender/renders/`. All await Philip's review.

| Asset | Design source | Supplementary | Script | Triangles | How the game draws it |
| --- | --- | --- | --- | --- | --- |
| Contestant 1 and 2 | Sheets 02, 03 | | `char_contestant.py` | 6,044 and 6,348 | Skeleton, six clips |
| Stagehand | Sheet 04 | Sheet 14 (back, boom pole) | `char_staff.py` | 1,308 | Instanced, two walking poses |
| Runner | Sheet 04 | Sheet 14 (back, clipboard) | `char_staff.py` | 1,136 | Instanced, two walking poses |
| Cameraman | Sheet 04 | Sheet 14 (back, TV camera) | `char_staff.py` | 1,608 | Instanced, two walking poses |
| Bouncer | Sheet 04 | Sheet 15 (back) | `char_staff.py` | 1,408 | Instanced, two walking poses |
| Hot Potato | Sheet 04 | Sheet 15 (side, back) | `char_staff.py` | 1,108 | Instanced, two walking poses |
| The Host and his desk | Sheet 06, original Host sheet, sheets 09 and 13 for the desk | Sheet 19 (chair back, hover unit) | `boss_host.py` | 8,212, one mesh | Fourteen bones (spine, head, chin, eyebrows, shoulders, elbows, wrists, three right-hand shapes); clip `welcome`, 16 s, for the intro screen |
| Rating Rifle | Sheet 08 | Sheet 16 (widths) | `wpn_studio13.py` | 1,300 | In the hand |
| Showgun | Sheet 08 (four views) | | `wpn_showgun.py` | 4,044 | In the hand and as a pick-up |
| Spotlight Launcher | Sheet 08 | Sheet 16 (widths) | `wpn_studio13.py` | 1,164 | In the hand and as a pick-up |
| Buzzsaw Cannon | Sheet 08 | Sheet 16 (widths) | `wpn_studio13.py` | 1,708 | In the hand and as a pick-up |
| Eight pick-ups | Sheet 08 | Sheet 17 not yet applied (see below) | `pickups.py` | 40 to 1,156 each | Instanced |
| Flame Jet, saw blade | Sheet 10 | | `hazards.py` | 3,356 and 936 | Nozzle turns, blade spins |
| Studio set pieces: door frame, door leaf, CRT monitor, big screen, sign box, flight case, TV camera, seat, stage riser | Sheets 09, 13 | Sheet 18 (construction) | `env_studio13.py` | 112 to 1,128 each, 4,184 in all | Placed from the channel's layout data and merged into the set; seats instanced; door leaves slide |
| Studio shell: wall panel, door lintel, wall corner, kerb, kerb corner, back panel, two audience stands with gold stairs and railings, glitter curtain, marquee body, truss section, stage lamp, two audience silhouettes (one cheering) | Sheet 09 (sheet 13 for how it reads in play, and for the audience silhouettes along the front) | Sheet 18 (marquee thickness, wall capping) | `env_shell.py` | 24 to 1,480 each, 4,508 in all; about 12,000 once placed round the studio, plus the audience (90 figures, about 14,000; the code-built ones they replace were 28,000) | Wall panels and truss sections tiled from the layout data; the curtain is drawn unlit and darkened towards its top and foot; the audience instanced; the sign's lettering, bulbs and lamp glow are the game's |

Still code-built or drawn in the game:

| Thing | Why | Next |
| --- | --- | --- |
| STUDIO 13, APPLAUSE and ON AIR lettering | Drawn pictures on the Blender-built sign bodies, so a later channel only changes the words | Stays |
| The dark passage behind each door | A black block that hides the outside of the set | Stays |
| Floor: tiles, hazard markings, logo, neon edge | One drawn picture with the approved logo, over a mirror | Stays |
| Bulbs, neon strips, screens | They chase, flash and change picture, so the game draws them | Stay |
| Zap Panel tiles, saw rail | Flat on the floor picture | Raised frames could be modelled later |
| Access Pass | No job in the game | Needs a rule before a model |

Staff notes. The five are rigged in `char_staff.blend` (root, hips, chest, head, one bone per arm and
leg, a `walk` action each). The game cannot instance a skinned mesh, and up to 64 staff are on the floor,
so the script also bakes the two ends of each walk into plain meshes (`DA_Enemy_<Name>_A` and `_B`) and
the game swaps between them in step. The Stagehand's pole arm and the Cameraman's camera arm stay still.
The triangle guide for common staff was 800; the built figures are 1,108 to 1,608, because the caps,
headsets, props and the number 13 are what make them read as sheet 04's characters.

Host notes. He is the original Host: silver swept-back hair, black sunglasses, purple suit, gold lapels,
dark waistcoat with gold buttons, cream shirt, purple bow tie, gold pocket square, gold glitter microphone.
There is no skeleton yet: the head and the two arms are separate parts the game turns. A rig with
clips (taunt, laugh, slam, damaged stages) is the next step for him. The three damage stages of the
original Host sheet are shown with smoke and sparks only.

Pick-ups and sheet 17. The eight pick-ups were built in 0.7 from sheet 08. Sheet 17 now shows their
sides and backs; the built models already have thickness and matching backs, and sheet 17's fronts
differ from sheet 08 (discrepancy 3), so nothing was changed. Sheet 17 does confirm the depths chosen.

Colour note: the palette strips on sheets 02 and 03 list lighter colours than the figures are
painted in (strip "suit blue" #5EC8FF, painted suit about #3F86E6; strip green #7CFF9E, painted
about #4FB23C). The models follow the painted figures. Both sets are in `char_contestant.py`.

Pick-up notes. Sheet 08 gives four-view turnarounds for the Rating Token and the Mystery Crate and
one small picture for each of the others, so those six are the picture given thickness, the same
front and back. Where the sheet disagrees with itself the turnaround was followed: the crate is
purple with gold corners (the small icon shows a gold crate), and the token's screen is the full
width of the front (only the 3/4 view shows a control panel beside it).

## Questions that affect modelling (Philip's answer wanted, nothing is blocked)

1. **Host body sheet.** The pack keeps both early Host sheets and says the approval of one over the
   other cannot be verified. They differ only in the lapel edge colour and the trouser shade. The model
   follows `05_host_original_candidate.png`.
2. **Camera pitch.** The brief says "55-degree fixed camera". Read as 55 degrees from straight down
   the picture matches sheet 13, so that is what the game uses (`CAMERA_PITCH` in `src/render/view.ts`).
3. **Studio walls.** Sheet 09 shows grey panelled walls with the doors set in them; sheet 18 offers
   purple curtain wall sections with bulbs. Because the original sheets decide, the shell built in 0.10
   follows sheet 09. Say if the curtain walls of sheet 18 are wanted instead: only `wall_panel()` in
   `tools/blender/env_shell.py` would change.
4. **Staff detail against speed.** The staff are 1,100 to 1,600 triangles each. If a phone or tablet
   struggles in the last round, they can be simplified.

## Missing references

None that block Studio 13. Sheets 14 to 19 supplied what the earlier prompt asked for. See
`docs/CHATGPT_PROMPTS.md` for the short list of optional re-exports.
