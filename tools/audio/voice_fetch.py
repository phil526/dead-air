"""Download recorded voice lines into assets/audio/raw/voice/.

    python3 tools/audio/voice_fetch.py <<< "0 https://.../take.mp3"     (one "index url" per line)

The index is the line's place in tools/audio/voice.json (0 = the first line). Every download is
noted in tools/audio/voice-jobs.tsv.
"""
import json, subprocess, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
names = list(json.loads((ROOT / 'tools/audio/voice.json').read_text())['lines'])
out = ROOT / 'assets/audio/raw/voice'
with open(ROOT / 'tools/audio/voice-jobs.tsv', 'a') as log:
    for row in sys.stdin.read().split('\n'):
        if not row.strip(): continue
        i, url = row.split()
        name = names[int(i)]
        subprocess.run(['curl', '-sS', '-o', str(out / f'{name}.mp3'), url], check=True)
        log.write(f'{name}\t{url.rsplit("/", 1)[1]}\n')
        print(name, (out / f'{name}.mp3').stat().st_size)
