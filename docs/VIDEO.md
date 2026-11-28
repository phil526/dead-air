# The Host's welcome clip

Prototype 0.13 (28 Nov 2026). Philip, on the 3D close-up of the Host that 0.11 put on the intro
screen: "the animation should be in the same artstyle as the 2d picture, make a motion video
instead". He approved up to 60 Higgsfield credits for it.

## What was made

- **One take, 4 credits.** Model `seedance_2_0_mini`, 8 seconds, 480p, 4:3, no sound. The approved
  WELCOME picture (`src/assets/art/host_welcome.jpg`, cut from approved sheet 06) was given as both
  the first and the last frame, so the clip ends where it starts and can loop.
- The picture is 320x240, so it was enlarged to 960x720 first:
  `assets/video/raw/host_welcome_start.png`. Nothing was redrawn.
- Prompt: "Animate this 2D cartoon illustration as traditional 2D animation. Keep exactly the same
  flat cel-shaded cartoon art style, bold outlines, colours and character design in every frame;
  never 3D, never realistic. The game show host in dark sunglasses and a purple tuxedo talks
  excitedly into his gold glitter microphone, mouth opening and closing as he speaks, then laughs,
  nods and beckons towards the viewer with his open hand, welcoming a guest onto the show. Purple
  stage lights pulse softly behind him. Fixed camera, no cuts, no zoom, no text. He returns to the
  starting pose at the end."
- The download: `assets/video/raw/host_take1.mp4` (752x560, 24 frames a second, 193 frames).

## How it was checked

Claude looked at sixteen frames, two a second, beside the approved picture: the same drawing style,
outlines and colours throughout; the same face, hair, sunglasses, tuxedo, bow tie and microphone;
he talks towards the viewer, opens his hand, laughs with a fist, waves with an open hand and comes
back to the first pose. No second take was needed. **No person has watched it move.** A still can
show style and likeness; it cannot show whether the movement is smooth or his mouth looks right.

## In the game

- `python3 tools/video/host_clip.py` (ffmpeg, Pillow) packs the clip into one picture of 96 frames,
  12 across and 8 down, 320x240 each, 12 a second: `src/assets/video/host_welcome_clip.webp`
  (1.2 MB). The game draws the frame for the moment on the canvas over the still picture
  (`UI.hostClip()` in `src/ui/ui.ts`). A sheet of frames is used, and not a video file, because the
  published page is known to load pictures and is not known to play video.
- The still approved picture shows until the sheet has loaded, and stays underneath.
- His lines under the screen follow the clip (`presenter.intro` in `src/channels/studio13.ts`):
  WELCOME TO DEAD AIR! at 0 s, LIVE FROM STUDIO 13! at 1.9 s, PLEASE WELCOME OUR NEXT CONTESTANT!
  at 3.5 s, COME ON DOWN! at 5.1 s (with the wave). The last three are placeholder script.
- The live 3D close-up of 0.11 is gone, with the second drawing of the studio it needed. The 3D
  Host on the stage behind the menu still plays his Blender `welcome` routine.
- Twelve frames a second and 320x240 keep the page small. The download is sharper and smoother
  (752x560, 24 a second): change `W, H, FPS, COLS, ROWS` in the script to trade size for quality.

## Changing it

- Another take: generate it (credits: ask Philip), save it over `host_take1.mp4`, run the script.
- Different lines or timing: `presenter.intro`.
- Licence: generated on Philip's Higgsfield account. Check Higgsfield's terms before selling the game.
