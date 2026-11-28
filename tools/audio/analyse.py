"""Measure every sound in a folder: length, loudness, where the sound starts and ends, brightness, bursts.

    python3 tools/audio/analyse.py [folder]      (default assets/audio/raw)

Nobody can listen to the files from a script, so this is the next best thing: it shows a silent file,
a late start, a long tail, or a "single shot" that came back as three.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SR = 44100

def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)

def db(x): return 20 * np.log10(max(x, 1e-9))

def envelope(x, ms=5):
    n = int(SR * ms / 1000)
    k = len(x) // n
    return np.sqrt((x[:k * n].reshape(k, n) ** 2).mean(axis=1)), ms / 1000

def measure(path):
    x = load(path)
    env, step = envelope(x)
    peak = float(np.abs(x).max()) if len(x) else 0
    top = env.max() if len(env) else 0
    loud = np.nonzero(env > top * 10 ** (-20 / 20))[0]
    heard = np.nonzero(env > top * 10 ** (-40 / 20))[0]
    # bursts: stretches above -12 dB of the top, separated by at least 60 ms below it
    on = env > top * 10 ** (-12 / 20)
    bursts, gap, inside = 0, 99, False
    for v in on:
        if v:
            if not inside and gap >= 12: bursts += 1
            inside, gap = True, 0
        else:
            inside, gap = False, gap + 1
    spec = np.abs(np.fft.rfft(x * np.hanning(len(x)))) if len(x) else np.zeros(1)
    freqs = np.fft.rfftfreq(len(x), 1 / SR) if len(x) else np.zeros(1)
    centroid = float((spec * freqs).sum() / max(spec.sum(), 1e-9))
    return dict(name=path.stem, seconds=round(len(x) / SR, 2), peak=round(db(peak), 1),
                rms=round(db(float(np.sqrt((x ** 2).mean()))), 1) if len(x) else -99,
                start=round(float(loud[0] * step), 3) if len(loud) else None,
                first=round(float(heard[0] * step), 3) if len(heard) else None,
                end=round(float((heard[-1] + 1) * step), 3) if len(heard) else None,
                bursts=bursts, centroid=round(centroid))

if __name__ == '__main__':
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'assets/audio/raw'
    rows = [measure(p) for p in sorted(folder.glob('*.mp3'))]
    print(f"{'name':16}{'secs':>6}{'peak':>7}{'rms':>7}{'first':>7}{'start':>7}{'end':>7}{'bursts':>7}{'bright':>8}")
    for r in rows:
        print(f"{r['name']:16}{r['seconds']:>6}{r['peak']:>7}{r['rms']:>7}{r['first']!s:>7}{r['start']!s:>7}{r['end']!s:>7}{r['bursts']:>7}{r['centroid']:>8}")
    if '--json' in sys.argv: print(json.dumps(rows))
