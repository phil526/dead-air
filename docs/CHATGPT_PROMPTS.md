# Prompts for ChatGPT

## Where this stands (prototype 0.10, 28 Nov 2026)

The earlier prompt on this page asked for modelling sheets 14 to 19 and for clean exports.
The **Production V2 pack** answered it: the six modelling sheets are in
`art/approved/studio13_v2/modelling_references/` and every asset they cover is now built in
Blender. **Nothing more is needed to finish Studio 13's models.**

What follows is optional. Seven of the clean exports arrived with a flaw, so the game still
uses the crops of the original sheets for those pictures (see discrepancies 4 to 6 in
`docs/ASSET_MANIFEST.md`). They look fine at the size they are shown; re-exports would only
make them sharper.

## Optional: re-export seven pictures

Paste the whole block into the ChatGPT conversation that made the pack. Save what comes back
into `art/approved/studio13_v2/clean_exports/`, replacing the files of the same name, then run
`python3 tools/art/clean_exports.py`.

```
DEAD AIR, Channel 01, STUDIO 13: seven clean exports to redo.

These are NOT new designs. Each one is a picture that already exists in the approved pack.
Reproduce it exactly as approved: same drawing, colours, lettering and layout. Do not restyle,
add detail or change the palette. Separate image files, no sheet layout, no labels, no borders,
no television frame, nothing from a neighbouring panel in the picture.

1. logo_option1.png
   The approved Logo Option 1 "Classic TV". Fully transparent background, at least 2000 px wide.
   The whole of the words DEAD and AIR must be opaque: in the last export the transparency
   cut into the letters.

2. host_tv_01.png
   The Host's WELCOME reaction (the original sunglasses Host), full 4:3 picture.
   The last export had a piece of the yellow "THE HOST" sheet label in it.

3. host_stay_tuned.png
   The approved "STAY TUNED!" commercial break picture, 16:9. The whole of "STAY TUNED!" must be
   inside the picture: the last export cut off "TUNED!" and carried part of the
   "COMMERCIAL BREAK" label.

4. ad_turboboost.png
5. ad_cleancam.png
6. ad_audienceplus.png
   The three approved fake adverts, each as a full 2:1 picture with all of its lettering inside
   the edges. The last exports cut the lettering at one edge. (ad_merch.png was fine.)

7. hud_icons.png (only if convenient)
   The same fifteen icons in the same order, 5 by 3, each in a 300 px cell, on a fully
   transparent background, with the dark parts of each icon (helmet visors, weapon barrels)
   fully opaque. The last atlas was keyed by darkness, so those parts came out see-through;
   the game repairs this itself, so this one matters least.
```

## Not asked for, on purpose

- **Sheet 19's presenter.** READ_FIRST_V2 says the figure on sheet 19 is not the original Host.
  The Host is modelled from the original Host sheet and the approved television reactions, and
  only the desk's sides, back and top come from sheet 19. No new Host sheet is needed.
- **Studio walls, seating and curtain.** Sheets 09, 13 and 18 showed them well enough to model, and
  they were built in 0.10 from sheet 09.
- **Anything for later channels.** Only Channel 01 is being built.
