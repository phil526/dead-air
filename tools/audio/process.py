"""Turn the raw Higgsfield downloads (assets/audio/raw/) into the sounds the game plays (assets/audio/).

    python3 tools/audio/process.py            make every sound and src/audio/recordings.json
    python3 tools/audio/process.py rifle pop  only these (recordings.json is still rewritten in full)
    python3 tools/audio/process.py voice      only the Host's lines

What it does, sound by sound, is written in the two tables below, so a change of mind is one edited
line and one run:

  effects   cut out the part that is the sound (the generator pads it with silence, and often gives
            three of something that was asked for once), fade the cut edges, bring the peak to
            -1 dB, encode as a small mono mp3. `target` is how loud the sound should play: the game
            multiplies each recording by target / (its measured loudness), from recordings.json.
  music     cut to a loop that is a whole number of bars long, so the end runs into the start on
            the beat (the game starts the next copy `loop` seconds after the last one and lets the
            old one ring out), bring every track to the same loudness, encode as stereo mp3.

Needs ffmpeg and numpy. Nothing here listens: tools/audio/analyse.py prints the measurements.
"""
import json, subprocess, sys, tempfile, wave
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / 'assets/audio/raw'
OUT = ROOT / 'assets/audio'
SR = 44100

# name: source file in raw/ (default: the name), cuts in seconds (joined end to end), fades, playback
# rate (below 1 = lower and longer), and how loud it should play (0..1, loudest 50 ms).
E = dict
EFFECTS = {
    # weapons
    'rifle':      E(src='explosion', cuts=[(0.186, 0.50)], into=0.001, out=0.26, rate=2.2, target=0.043),   # a gunshot: see NOTES below
    'energy':     E(src='rifle', cuts=[(0.115, 0.34)], out=0.12, target=0.043),                 # the energy bolt (the 0.12 rifle sound)
    'showgun':    E(src='explosion', cuts=[(0.015, 0.56)], out=0.3, rate=1.6, target=0.074),   # see NOTES below
    'launcher':   E(cuts=[(0.0, 1.0)], out=0.5, target=0.122),
    'buzzsaw':    E(cuts=[(0.15, 0.47)], into=0.01, out=0.15, target=0.057),
    'reload':     E(cuts=[(0.02, 0.38)], out=0.05, target=0.029),
    'reloaded':   E(cuts=[(0.015, 0.12)], out=0.05, target=0.030),
    'enemyShoot': E(src='rifle', cuts=[(0.115, 0.31)], out=0.1, rate=0.6, target=0.033),      # see NOTES below
    # hits and bursts
    'hit':        E(cuts=[(0.015, 0.09)], out=0.04, target=0.023),
    'pop':        E(cuts=[(0.02, 0.22)], out=0.08, target=0.077),
    'bigpop':     E(cuts=[(0.0, 0.38)], out=0.12, target=0.171),
    'explosion':  E(cuts=[(0.015, 1.15)], out=0.5, target=0.320),
    'thud':       E(src='thud-b', cuts=[(0.855, 1.36)], out=0.25, target=0.270),
    'slam':       E(cuts=[(0.01, 1.6)], out=0.8, target=0.348),
    # the contestant
    'hurt':       E(src='hurt-b', cuts=[(0.02, 0.5)], out=0.28, target=0.093),
    'shieldHit':  E(cuts=[(0.0, 0.55)], out=0.3, target=0.100),
    'die':        E(cuts=[(0.02, 0.3), (0.98, 1.68)], out=0.1, target=0.114),
    'respawn':    E(cuts=[(0.0, 1.0)], out=0.12, target=0.083),
    'dash':       E(cuts=[(0.0, 0.24)], into=0.015, out=0.18, target=0.028),
    # pick-ups and scores
    'cash':       E(cuts=[(0.015, 0.6)], out=0.35, target=0.035),
    'prize':      E(cuts=[(0.0, 2.0)], out=0.25, target=0.052),
    'power':      E(cuts=[(0.02, 0.98)], out=0.2, target=0.070),
    'up':         E(cuts=[(0.02, 0.26)], out=0.05, target=0.031),
    'down':       E(cuts=[(0.02, 0.22)], out=0.08, target=0.031),
    # the set
    'warn':       E(cuts=[(0.02, 0.62)], out=0.04, target=0.047),
    'zap':        E(cuts=[(0.02, 0.66)], out=0.2, target=0.055),
    'flame':      E(cuts=[(0.0, 1.7)], into=0.08, out=0.5, target=0.037),
    'saw':        E(cuts=[(0.0, 1.6)], into=0.05, out=0.5, target=0.029),
    'ratingBeam': E(cuts=[(0.02, 1.3)], out=0.4, target=0.092),
    # the show
    'fanfare':    E(src='fanfare-b', cuts=[(0.0, 3.0)], out=0.15, target=0.062),
    'jingle':     E(cuts=[(0.0, 1.8)], out=0.25, target=0.053),
    'boss':       E(cuts=[(0.0, 3.0)], out=0.35, target=0.130),
    'gameover':   E(src='gameover-b', cuts=[(0.0, 3.0)], out=0.3, target=0.061),
    'countdown':  E(cuts=[(0.0, 0.32)], out=0.2, target=0.043),
    'tvOn':       E(cuts=[(0.0, 0.28), (0.77, 1.0)], out=0.06, target=0.191),
    'babble':     E(cuts=[(0.3, 0.46)], into=0.01, out=0.04, target=0.029),
    'babble_2':   E(src='babble', cuts=[(0.78, 0.93)], into=0.01, out=0.04, target=0.029),
    'move':       E(cuts=[(0.015, 0.06)], out=0.02, target=0.023),
    # the audience
    'crowd_cheer':    E(src='crowd_cheer-b', cuts=[(0.5, 3.0)], into=0.15, out=0.5, target=0.053),
    'crowd_ooh':      E(cuts=[(0.0, 2.0)], into=0.03, out=0.7, target=0.037),
    'crowd_applause': E(cuts=[(0.0, 4.0)], into=0.05, out=1.0, target=0.041),
    'crowd_roar':     E(cuts=[(2.6, 4.0)], into=0.25, out=0.5, target=0.075),
    # a round won: the whole house cheers and claps. The take builds for four seconds; its loud last
    # two are used twice over, overlapped, so the cheer is there at once and lasts.
    'crowd_win':      E(cuts=[(3.8, 6.0), (3.9, 6.0)], xfade=0.5, into=0.06, out=1.8, target=0.14),
}
# NOTES
# - select and back have no recording: the generator returned near-silence for both, twice. The game
#   keeps its synthesised blips for them (a sound with no file always falls back).
# - showgun: three takes of a shotgun came back near-silent. It is made from the recorded explosion
#   instead, played faster and cut short. enemyShoot (two bad takes) is the recorded rifle played lower.
# - rifle (0.13): the default gun fires bullets, so it needs a gunshot, and the generator cannot make
#   one (see showgun). It is the recorded explosion played 2.3 times faster and cut to its crack. The
#   recording asked for as a "retro arcade laser rifle shot" (raw/rifle.mp3) is now `energy`, the
#   sound of ENERGY ROUNDS.
# - not used: the first takes hit-b, showgun, showgun-b, showgun-c, enemyShoot, enemyShoot-b, thud,
#   hurt, fanfare, gameover, crowd_cheer, select, select-b, back, back-b. They stay in raw/.

# name: bars to loop (period in seconds found by tools/audio: the track matched against itself),
# seconds kept after the loop point for the old copy to ring out, and whether that tail has to be
# faded by hand (tracks that do not end by themselves).
MUSIC = {
    'music_menu':  E(loop=55.386, tail=1.6, fade=False),    # 24 bars at 104; its last hit lands on the loop point
    'music_show':  E(loop=116.368, tail=0.9, fade=True),    # 64 bars at 132
    'music_boss':  E(loop=83.2016, tail=1.5, fade=False, splice=(51.201, 54.401)),   # 52 bars at 150: the two silent bars in the middle are closed up
    'music_break': E(loop=25.713, tail=0.9, fade=True),     # 12 bars at 112
}
# The Host's voice: one recording per line of tools/audio/voice.json (raw/voice/<line>.mp3). Each is
# trimmed to the speech, brought to the same loudness and saved as vo_<what>_<n>.mp3; the game picks
# one take of a group at random. Two lines are filed under another group than their name in the script.
VOICE_GROUP = {'prize_3': 'toy_1', 'laugh_1': 'hit_4'}
VOICE_TARGET = 0.2                  # how loud he plays (loudest 50 ms), well over the music and most effects
VOICE_RMS = 10 ** (-15 / 20)        # every line's loudness in the file

MUSIC_RMS = 10 ** (-16 / 20)        # every track's loudness in the file
MUSIC_LEVEL = 0.5                   # and how loud the game plays it (measured: about 3 dB under the rifle, as loud as the old synthesised show music)


def load(path, channels=1):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', str(channels), '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
    return x.reshape(-1, channels) if channels > 1 else x


def ramp(x, secs, end):
    n = min(len(x), int(SR * secs))
    if n < 2: return
    r = np.linspace(0, 1, n) ** 2 if not end else np.linspace(1, 0, n) ** 2
    if x.ndim > 1: r = r[:, None]
    if end: x[-n:] *= r
    else: x[:n] *= r


def encode(x, path, rate=1.0, bitrate='96k'):
    channels = 1 if x.ndim == 1 else x.shape[1]
    with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
        with wave.open(tmp.name, 'wb') as w:
            w.setnchannels(channels); w.setsampwidth(2); w.setframerate(SR)
            w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
        filters = ['-af', f'asetrate={int(SR * rate)},aresample={SR}'] if rate != 1 else []
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp.name, *filters, '-ar', str(SR), '-ac', str(channels),
                        '-codec:a', 'libmp3lame', '-b:a', bitrate, '-map_metadata', '-1', str(path)], check=True)


def loudest(x, ms=50):
    n = int(SR * ms / 1000)
    if len(x) < n: return float(np.sqrt((x ** 2).mean()))
    c = np.concatenate(([0], np.cumsum(x ** 2)))
    return float(np.sqrt((c[n:] - c[:-n]).max() / n))


def effect(name, spec):
    x = load(RAW / f"{spec.get('src', name.split('_')[0] if name.startswith('babble') else name)}.mp3")
    parts = []
    for a, b in spec['cuts']:
        p = x[int(a * SR):int(b * SR)].copy()
        ramp(p, 0.003, False); ramp(p, 0.004, True)
        parts.append(p)
    if spec.get('xfade'):                                  # noise-like sounds (a crowd): overlap the parts instead of butting them
        n = int(spec['xfade'] * SR)
        y = parts[0]
        for p in parts[1:]:
            k = np.linspace(0, 1, n)
            y = np.concatenate([y[:-n], y[-n:] * np.sqrt(1 - k) + p[:n] * np.sqrt(k), p[n:]])
    else:
        y = np.concatenate(parts)
    ramp(y, spec.get('into', 0.002), False); ramp(y, spec['out'], True)
    y *= 0.89 / np.abs(y).max()
    out = OUT / f'{name}.mp3'
    encode(y, out, spec.get('rate', 1.0))
    z = load(out)
    return dict(seconds=round(len(y) / SR / spec.get('rate', 1.0), 3), level=round(min(1.6, spec['target'] / loudest(z)), 3), bytes=out.stat().st_size)


def voice_lines():
    lines = json.loads((ROOT / 'tools/audio/voice.json').read_text())['lines']
    return {'vo_' + VOICE_GROUP.get(k, k): k for k in lines}


def voice(name, line):
    x = load(RAW / 'voice' / f'{line}.mp3')
    loud = np.where(np.abs(x) > 0.02)[0]
    a, b = max(0, loud[0] - int(0.03 * SR)), min(len(x), loud[-1] + int(0.12 * SR))
    y = x[a:b].copy()
    ramp(y, 0.01, False); ramp(y, 0.08, True)
    y *= VOICE_RMS / np.sqrt((y ** 2).mean())
    over = np.abs(y) > 0.8                                 # round off the shouted peaks
    y[over] = np.sign(y[over]) * (0.8 + 0.17 * np.tanh((np.abs(y[over]) - 0.8) / 0.17))
    out = OUT / f'{name}.mp3'
    encode(y, out, bitrate='64k')
    z = load(out)
    return dict(seconds=round(len(y) / SR, 3), level=round(VOICE_TARGET / loudest(z), 3), bytes=out.stat().st_size, line=line)


def music(name, spec):
    x = load(RAW / f'{name}.mp3', 2)
    if 'splice' in spec:                                   # close a silent gap: the second part comes in over the first part's last echo
        a, b = (int(t * SR) for t in spec['splice'])
        y = np.zeros((len(x) - (b - a), 2))
        y[:b] = x[:b]                                      # the first part with its echo (silent by b)
        y[a:] += x[b:]                                     # the second part, moved up to start at a
        x = y
    end = int((spec['loop'] + spec['tail']) * SR)
    assert end <= len(x), f'{name}: the recording is shorter than loop + tail'
    x = x[:end].copy()
    if spec['fade']: x[int(spec['loop'] * SR):] *= (np.linspace(1, 0, end - int(spec['loop'] * SR)) ** 1.5)[:, None]
    else: ramp(x, 0.25, True)
    body = x[:int(spec['loop'] * SR)]
    x *= MUSIC_RMS / np.sqrt((body ** 2).mean())
    peak = np.abs(x).max()
    if peak > 0.94:                                        # round off the few peaks that stick out, leaving the rest alone
        over = np.abs(x) > 0.7
        x[over] = np.sign(x[over]) * (0.7 + 0.24 * np.tanh((np.abs(x[over]) - 0.7) / 0.24))
    out = OUT / f'{name}.mp3'
    encode(x, out, bitrate='112k')
    return dict(seconds=round(end / SR, 3), loop=spec['loop'], level=MUSIC_LEVEL, bytes=out.stat().st_size,
                rms=round(float(20 * np.log10(np.sqrt((x ** 2).mean()))), 1), peak=round(float(20 * np.log10(np.abs(x).max())), 1))


if __name__ == '__main__':
    only = set(sys.argv[1:])
    book = ROOT / 'src/audio/recordings.json'
    done = json.loads(book.read_text()) if book.exists() else {}
    for name, spec in EFFECTS.items():
        if only and name not in only: continue
        done[name] = effect(name, spec); print(f'{name:15}', done[name])
    for name, spec in MUSIC.items():
        if only and name not in only: continue
        done[name] = music(name, spec); print(f'{name:15}', done[name])
    lines = voice_lines()
    for name, line in lines.items():
        if only and name not in only and 'voice' not in only: continue
        done[name] = voice(name, line); print(f'{name:15}', done[name])
    done = {k: done[k] for k in sorted(done) if k in EFFECTS or k in MUSIC or k in lines}
    book.write_text(json.dumps(done, indent=1) + '\n')
    total = sum(v['bytes'] for v in done.values())
    print(f'{len(done)} recordings, {total / 1e6:.2f} MB of mp3 ({total * 4 / 3 / 1e6:.2f} MB inlined)')
