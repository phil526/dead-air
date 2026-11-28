"""The Host's 2D welcome clip for the intro screen.

Takes the motion video made from the approved WELCOME picture (assets/video/raw/host_take1.mp4,
Higgsfield, see docs/VIDEO.md) and packs it into one picture of 96 frames (12 across, 8 down,
320x240 each, 12 a second) that the game plays on the menu's screen. One picture of frames is used
because the published page may not play <video> files, and a picture always loads.

    python3 tools/video/host_clip.py            # needs ffmpeg and Pillow
"""
import json, os, subprocess, sys, tempfile
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'assets/video/raw/host_take1.mp4')
OUT = os.path.join(ROOT, 'src/assets/video/host_welcome_clip.webp')
INFO = os.path.join(ROOT, 'src/assets/video/host_welcome_clip.json')
W, H, FPS, COLS, ROWS = 320, 240, 12, 12, 8
FRAMES = COLS * ROWS            # 8 seconds; the video's 193rd frame (a repeat of the first) is left out

with tempfile.TemporaryDirectory() as tmp:
    sheet = os.path.join(tmp, 'sheet.png')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', SRC, '-frames:v', '192',
                    '-vf', f'fps={FPS},scale={W}:{H}:flags=lanczos,tile={COLS}x{ROWS}', '-frames:v', '1', sheet], check=True)
    im = Image.open(sheet).convert('RGB')
    assert im.size == (W * COLS, H * ROWS), im.size
    im.save(OUT, 'WEBP', quality=int(sys.argv[1]) if len(sys.argv) > 1 else 70, method=6)
json.dump({'w': W, 'h': H, 'fps': FPS, 'cols': COLS, 'frames': FRAMES, 'bytes': os.path.getsize(OUT)}, open(INFO, 'w'))
print(OUT, os.path.getsize(OUT), 'bytes')
