"""Turns the V2 pack's clean exports into the game's 2D pictures.

Source: art/approved/studio13_v2/clean_exports (direct crops of approved art, made by ChatGPT).
Nothing is redrawn here either: pictures are trimmed, resized and re-keyed only.
Run AFTER crop_sheets.py:  python3 tools/art/clean_exports.py   (needs Pillow and numpy)

Used from the exports
  host_tv_02..08  the Host's on-air reactions (edges trimmed)
  ad_merch        the one advert whose export holds the whole picture
  hud_icons       all fifteen HUD icons, re-keyed to clean transparent PNGs

Kept as crops of the original sheets (crop_sheets.py), because the export is flawed
  host_tv_01      carries a piece of the sheet's yellow "THE HOST" label
  host_stay_tuned carries a piece of the "COMMERCIAL BREAK" label and cuts "TUNED!"
  ad_turboboost, ad_cleancam, ad_audienceplus   lettering cut off at an edge
  logo_option1    the alpha mask cuts into "DEAD" and "AIR"
"""
import os
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'art', 'approved', 'studio13_v2', 'clean_exports')
OUT = os.path.join(ROOT, 'src', 'assets', 'art')


def save_jpg(im, name, quality=86):
    im.convert('RGB').save(os.path.join(OUT, name + '.jpg'), quality=quality, optimize=True)


# ---- the Host's reactions -------------------------------------------------------------
REACTIONS = ['welcome', 'laugh', 'interesting', 'down', 'twist', 'hmm', 'winner', 'gameover']
# trims (left, top, right, bottom) in pixels; every result stays 4:3
TRIM = {'laugh': (16, 3, 16, 21)}      # the sheet's desk edge runs along the bottom of this one
for i, name in enumerate(REACTIONS):
    if name == 'welcome':
        continue                        # flawed export, see above
    im = Image.open(os.path.join(SRC, 'host_tv_%02d.png' % (i + 1))).convert('RGB')
    l, t, r, b = TRIM.get(name, (4, 3, 4, 3))
    im = im.crop((l, t, im.width - r, im.height - b)).resize((320, 240), Image.LANCZOS)
    save_jpg(im, 'host_' + name)

# ---- adverts --------------------------------------------------------------------------
im = Image.open(os.path.join(SRC, 'ad_merch.png')).convert('RGB')
save_jpg(im.crop((2, 2, im.width - 2, im.height - 2)).resize((344, 158), Image.LANCZOS), 'ad_merch')

# ---- HUD icons ------------------------------------------------------------------------
# The atlas was keyed by darkness, which also made the helmets' visors and the dark parts of
# the weapons see-through, and left a faint dark rectangle round every icon. Here each icon is
# keyed again: only darkness that is connected to the outside of the icon becomes transparent.
ICONS = ['pk_token', 'pk_star', 'pk_life', 'pk_shield', 'pk_speed', 'pk_power', 'pk_medkit', 'pk_crate',
         'pk_pass', 'wpn_showgun', 'wpn_rifle', 'wpn_launcher', 'wpn_buzzsaw', 'icon_p1', 'icon_p2']
CELL = 300
LO, HI = 62, 112          # brightness (strongest channel) where the ground ends and the icon begins


def outside(dark):
    """Flood fill: the part of `dark` that is connected to the border of the picture."""
    reach = np.zeros_like(dark)
    reach[0, :], reach[-1, :], reach[:, 0], reach[:, -1] = dark[0, :], dark[-1, :], dark[:, 0], dark[:, -1]
    while True:
        grown = reach.copy()
        grown[1:, :] |= reach[:-1, :]
        grown[:-1, :] |= reach[1:, :]
        grown[:, 1:] |= reach[:, :-1]
        grown[:, :-1] |= reach[:, 1:]
        grown &= dark
        if (grown == reach).all():
            return reach
        reach = grown


atlas = np.array(Image.open(os.path.join(SRC, 'hud_icons.png')).convert('RGBA'))
for n, name in enumerate(ICONS):
    r, c = divmod(n, 5)
    cell = atlas[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL]
    ys, xs = np.where(cell[..., 3] > 0)
    cell = cell[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    rgb = cell[..., :3].astype(np.float32)
    # the export leaves a hard frame line round the icons (wider on the weapons and helmets)
    l, t, r, b = (2, 2, 6, 9) if name.startswith('icon_') else (5, 5, 5, 5) if name.startswith('wpn_') else (2, 2, 2, 2)
    rgb = rgb[t:-b, l:-r]
    mx = rgb.max(axis=2)
    pad = np.pad(mx, 1, constant_values=0)
    out = outside(pad < HI)[1:-1, 1:-1]
    ramp = np.clip((mx - LO) / (HI - LO), 0, 1)
    ramp = ramp * ramp * (3 - 2 * ramp)
    alpha = np.where(out, ramp, 1.0)
    # a soft one-pixel edge where the icon meets the cleared ground
    a_img = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
    alpha = np.minimum(alpha, np.array(a_img) / 255.0)
    # edge pixels were mixed with the dark ground: lift them back to the icon's own colour
    lift = np.where(out, np.maximum(ramp, 0.35), 1.0)[..., None]
    rgb = np.clip(rgb / lift, 0, 255)
    im = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), 'RGBA')
    box = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    im = im.crop((max(box[0] - 2, 0), max(box[1] - 2, 0), min(box[2] + 2, im.width), min(box[3] + 2, im.height)))
    im.save(os.path.join(OUT, name + '.png'), optimize=True)
    old = os.path.join(OUT, name + '.jpg')
    if os.path.exists(old):
        os.remove(old)

files = sorted(os.listdir(OUT))
print(len(files), 'pictures,', sum(os.path.getsize(os.path.join(OUT, f)) for f in files) // 1024, 'KB')
