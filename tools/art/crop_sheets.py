"""Cuts in-game 2D pictures out of the approved ChatGPT concept sheets.

Nothing is redrawn: every picture is a straight crop of approved artwork.
Run:  python3 tools/art/crop_sheets.py      (needs Pillow)
Output: src/assets/art/*.jpg, bundled into the game by Vite.
"""
import os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'art', 'approved', 'studio13')
OUT = os.path.join(ROOT, 'src', 'assets', 'art')
os.makedirs(OUT, exist_ok=True)


def crop(sheet, name, box, size=None, quality=84):
    im = Image.open(os.path.join(SRC, sheet)).convert('RGB').crop(box)
    if size:
        im = im.resize(size, Image.LANCZOS)
    im.save(os.path.join(OUT, name + '.jpg'), quality=quality, optimize=True)
    return im


# The Host's eight on-air reactions (sheet 06). 4:3 pictures.
W, H = 172, 129
COLS = [228, 635, 1037, 1445]
ROWS = [293, 680]
NAMES = [['welcome', 'laugh', 'interesting', 'down'], ['twist', 'hmm', 'winner', 'gameover']]
for r, cy in enumerate(ROWS):
    for c, cx in enumerate(COLS):
        box = (cx - W, cy - H, cx + W, cy + H)
        if NAMES[r][c] == 'welcome':
            box = (82, 196, 402, 436)   # keeps clear of the sheet's "THE HOST" label
        crop('06_host_tv.png', 'host_' + NAMES[r][c], box, (320, 240))

# Commercial break (sheet 07)
crop('07_commercial_break.png', 'host_staytuned', (238, 150, 806, 470), (512, 288))
crop('07_commercial_break.png', 'ad_turboboost', (897, 141, 1241, 299), (344, 158))
crop('07_commercial_break.png', 'ad_cleancam', (1284, 141, 1630, 299), (344, 158))
crop('07_commercial_break.png', 'ad_merch', (897, 338, 1241, 498), (344, 158))
crop('07_commercial_break.png', 'ad_audienceplus', (1284, 338, 1630, 498), (344, 158))
crop('07_commercial_break.png', 'tv_break', (932, 786, 1138, 896), (206, 110))
crop('07_commercial_break.png', 'tv_rightback', (1184, 786, 1386, 896), (206, 110))
crop('07_commercial_break.png', 'tv_logo', (1436, 786, 1638, 896), (206, 110))

# Approved logo, option 1 "Classic TV" (sheet 11). Kept on its black ground:
# the game draws it with screen / additive blending so the black disappears.
logo = Image.open(os.path.join(SRC, '11_logo_option_1_approved.png')).convert('RGB').crop((40, 152, 552, 508))
for x in range(0, 245):          # paint out the corner of the sheet's "OPTION 1" label
    for y in range(0, 8):
        logo.putpixel((x, y), (2, 2, 8))
# lift the black point so the sheet's dark blue ground becomes true black, and fade the
# edges, so no rectangle shows when the logo is screened over the menu or the floor
logo = logo.point(lambda v: 0 if v < 30 else int((v - 30) * 255 / 225))
from PIL import ImageDraw, ImageFilter, ImageChops
mask = Image.new('L', logo.size, 0)
ImageDraw.Draw(mask).rectangle((22, 22, logo.size[0] - 23, logo.size[1] - 23), fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(11))
logo = ImageChops.multiply(logo, Image.merge('RGB', (mask, mask, mask)))
logo.save(os.path.join(OUT, 'logo.jpg'), quality=90, optimize=True)

# The HUD icons (heads, weapons, pick-ups) now come from the V2 pack's clean exports:
# see clean_exports.py, which runs after this script.

print('cropped', len(os.listdir(OUT)), 'pictures,', sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) // 1024, 'KB')
