"""Compose the bundled music that needs no credit: one piece for each mood. Maintainer tool: users never run it.

    uv run --with numpy --with scipy python scripts/make_music.py [name ...]

Written for this project and played entirely by the instruments below and in
make_audio.py. No samples and no other recordings, so it can be CC0. Needs ffmpeg.
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.signal import lfilter

import make_audio as A
from make_audio import SR, env, filt, hz, pan, put, reverb, stereo, t_

OUT = Path(__file__).parent.parent / "engine/music"
SEC = 150


@lru_cache(maxsize=None)
def harp(midi, sec=3.5, soft=0.5):
    """A plucked string: a burst of noise going round a loop that dulls it a little each time."""
    n, period = int(sec * SR), SR / hz(midi)
    size = int(period)
    burst = filt(A.rng.uniform(-1, 1, size + 400), "low", 1500 + 5000 * (1 - soft))[400:]
    x = np.zeros(n)
    x[:size] = burst - burst.mean()
    frac = period - size
    a = np.zeros(size + 2)
    keep = 0.5 ** (1 / (hz(midi) * (0.55 + 60 / midi)))
    a[0], a[size], a[size + 1] = 1, -keep * (1 - frac), -keep * frac
    x = lfilter([1], a, x)
    return x / (np.abs(x).max() + 1e-9) * env(n, 0.002, 0.4)


@lru_cache(maxsize=None)
def chime(midi, sec=3.0):
    """A music box or small bell."""
    t = t_(sec)
    f = hz(midi)
    return (np.sin(2 * np.pi * f * t) * np.exp(-t * 2.4) + 0.35 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t * 7) + 0.12 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t * 16)) * env(len(t), 0.002, 0.3)


def flute(midi, sec, breath=0.05):
    t = t_(sec)
    vib = 1 + 0.004 * np.sin(2 * np.pi * 4.8 * t) * np.minimum(1, t / 0.8)
    p = 2 * np.pi * np.cumsum(hz(midi) * vib) / SR
    x = np.sin(p) + 0.28 * np.sin(2 * p) + 0.09 * np.sin(3 * p)
    air = filt(A.rng.normal(0, 1, len(t)), "band", [hz(midi) * 0.9, min(9000, hz(midi) * 3)]) * breath
    return (x + air) * env(len(t), min(0.18, sec / 4), min(0.35, sec / 3))


def cello(midi, sec):
    t = t_(sec)
    vib = 1 + 0.005 * np.sin(2 * np.pi * 5.1 * t + 1) * np.minimum(1, t / 0.7)
    p = 2 * np.pi * np.cumsum(hz(midi) * vib) / SR
    x = sum(np.sin(k * p + k * k) / k for k in range(1, 15) if k * hz(midi) < 9000)
    return (filt(x, "low", 1300) + 0.4 * filt(x, "band", [250, 520])) * env(len(t), min(0.3, sec / 3), min(0.5, sec / 3))


def pad(notes, sec, bright=900):
    return A.strings(notes, sec, bright, min(2.0, sec / 3), min(2.4, sec / 3))


class Piece:
    """Three layers, each with its own room, so near things sound near."""

    def __init__(self, bpm):
        self.beat = 60 / bpm
        self.near, self.mid, self.far = (np.zeros((SEC * SR + 12 * SR, 2)) for _ in range(3))

    def add(self, layer, x, beat, gain, pos=0.0):
        sec = beat * self.beat + A.rng.uniform(0, 0.012)  # nobody plays exactly on the beat
        if sec < SEC + 8:
            put(getattr(self, layer), pan(x, pos) if x.ndim == 1 else x, sec, gain)

    def done(self):
        out = np.zeros_like(self.near)
        for layer, sec, wet, dark in ((self.near, 2.0, 0.2, 5000), (self.mid, 3.4, 0.36, 3600), (self.far, 5.0, 0.6, 2400)):
            out += reverb(layer, sec, wet, dark)[: len(out)]
        out = filt(out[: SEC * SR], "high", 32)
        # Ride the level slowly, so it sits evenly under a voice from start to finish.
        k = 4 * SR
        power = np.convolve((out**2).mean(1)[::480], np.ones(k // 480) / (k // 480), "same")
        gain = np.interp(np.arange(len(out)), np.arange(len(power)) * 480, (power + np.median(power) * 0.15) ** -0.28)
        out *= gain[:, None]
        return np.tanh(out / np.percentile(np.abs(out), 99.8) * 0.9) * 0.9


def tune(p, layer, play, notes, start, gain, pos=0.0, long=1.0):
    """notes: (beats, midi or None)."""
    at = start
    for beats, midi in notes:
        if midi is not None:
            p.add(layer, play(midi, beats * p.beat * long), at, gain * A.rng.uniform(0.88, 1), pos)
        at += beats
    return at


def mysterious():
    """Under Still Water: D minor, bells and a harp over a held low D."""
    p = Piece(58)
    chords = [(38, 50, 53, 57), (34, 50, 53, 58), (43, 50, 55, 58), (33, 49, 52, 57)]
    motif = [(3, 74), (1, 72), (4, 69), (3, 70), (1, 69), (4, 65)], [(3, 69), (1, 70), (4, 74), (2, 72), (2, 70), (4, 69)]
    for b in range(0, 146, 8):
        c = chords[b // 8 % 4]
        p.add("mid", pad(c, 8 * p.beat + 2.5, 700), b, 0.5)
        p.add("mid", A.saw(hz(26), 8 * p.beat + 1, 10)[:, None] * np.ones(2) * env(int((8 * p.beat + 1) * SR), 1.5, 1.5)[:, None], b, 0.12)
        if b >= 16:
            for i, k in enumerate((1, 2, 3, 2, 1, 3, 2, 3)):
                p.add("near", harp(c[k] + (12 if i % 4 == 2 else 0), 3.2, 0.7), b + i, 0.2, 0.35 * (-1) ** i)
        if b % 16 == 0:
            p.add("far", A.bell(50, 7)[:, 0], b, 0.55, -0.2)
        if b >= 32 and b % 32 in (0, 16):
            tune(p, "far", lambda m, s: chime(m, 4), motif[b % 32 // 16], b, 0.24, 0.25)
        if b >= 80 and b % 32 in (0, 16):
            tune(p, "far", lambda m, s: flute(m - 12, s), motif[b % 32 // 16], b, 0.13, -0.3)
    return p.done()


def dread():
    """The Door Below: low notes rubbing together, a slow pulse, voices that never settle."""
    p = Piece(52)
    beds = [(26, 38, 39), (25, 37, 44), (26, 33, 39), (24, 36, 43)]
    for b in range(0, 132, 8):
        c, grow = beds[b // 8 % 4], b / 132
        p.add("mid", pad(c, 8 * p.beat + 3, 330 + 330 * grow), b, 0.75)
        for i in range(0, 8, 2):
            if b >= 8:
                p.add("near", A.drum(1.2, 36, 0.1), b + i, 0.22 + 0.16 * grow)
                p.add("near", A.drum(1.0, 34, 0.05), b + i + 0.42, 0.14 + 0.1 * grow)
        if b >= 16 and b % 16 == 0:
            p.add("far", A.choir((c[1] + 24, c[1] + 25, c[2] + 24), 17 * p.beat, 6.0, 6.0), b, 0.24 + 0.2 * grow)
        if b >= 24 and b % 16 == 8:
            tune(p, "far", cello, [(3, 50), (1, 51), (4, 49)] if b % 32 == 8 else [(2, 51), (2, 50), (4, 45)], b, 0.3, 0.3)
        if b % 32 == 24:
            p.add("far", A.air(6, 300, 1400, lambda u: np.sin(np.pi * u) ** 3), b, 0.16)
            p.add("far", A.boom(5), b + 8, 0.4)
    return p.done()


def epic():
    """Banners at Dawn: a march in D minor that keeps climbing."""
    p = Piece(92)
    chords = [(26, 50, 53, 57), (34, 50, 53, 58), (29, 48, 53, 57), (36, 48, 52, 55)] * 2 + [(31, 50, 55, 58), (26, 50, 53, 57), (34, 50, 53, 58), (33, 49, 52, 57)]
    lead = [(3, 62), (1, 64), (4, 65), (3, 65), (1, 64), (4, 62), (3, 65), (1, 67), (4, 69), (3, 67), (1, 64), (4, 67)], [(3, 70), (1, 69), (4, 67), (3, 69), (1, 67), (4, 65), (3, 65), (1, 64), (4, 62), (4, 64), (4, 61)]
    for bar in range(58):
        b, c, stage = bar * 4, chords[bar % 12], bar // 12
        root = c[0] + 12
        for i in range(8):
            p.add("near", A.pluck((root, root, root + 12, root, root + 7, root, root + 12, root + 7)[i], 0.34, 1 if i % 4 == 0 else 0.6), b + i / 2, 0.42 if stage else 0.3)
        p.add("mid", pad(c[1:], 4 * p.beat + 0.9, 900 + 350 * min(3, stage)), b, 0.42)
        if stage >= 1:
            for at, low, g in ((0, 44, 0.6), (1.5, 56, 0.26), (2, 50, 0.4), (3, 56, 0.28), (3.5, 60, 0.3)):
                p.add("mid", A.drum(1.3, low, 0.7), b + at, g)
        if stage >= 2:
            p.add("mid", A.choir([x + 12 for x in c[1:]], 4 * p.beat + 0.6, 0.4, 0.6), b, 0.28)
        if bar % 12 == 0 and bar:
            p.add("far", A.boom(5), b, 0.5)
    for start in (48, 96, 144, 192):
        horn = lambda m, s: filt(sum(cello(m + o, s) * g for o, g in ((0, 1), (-12, 0.7))), "low", 1700)
        at = tune(p, "mid", horn, lead[0], start, 0.42, -0.1)
        tune(p, "mid", horn, lead[1], at, 0.42, -0.1)
    return p.done()


def whimsical():
    """Lantern Fair: a lilting dance in G for harp, music box and flute."""
    p = Piece(138)  # three beats to the bar
    chords = [(43, 59, 62, 67), (40, 59, 64, 67), (36, 60, 64, 67), (38, 57, 62, 66), (43, 59, 62, 67), (45, 57, 61, 64), (38, 57, 62, 66), (43, 59, 62, 67)]
    a = [(2, 79), (1, 81), (2, 83), (1, 79), (2, 76), (1, 79), (3, 74), (2, 79), (1, 83), (2, 81), (1, 76), (1, 78), (1, 81), (1, 78), (3, 79)]
    b2 = [(1, 83), (1, 86), (1, 83), (2, 88), (1, 86), (2, 84), (1, 83), (3, 81), (1, 83), (1, 79), (1, 83), (1, 81), (1, 85), (1, 81), (2, 78), (1, 81), (3, 79)]
    for bar in range(118):
        b, c = bar * 3, chords[bar % 8]
        p.add("near", harp(c[0], 2.0, 0.8), b, 0.5, -0.15)
        for i in (1, 2):
            for k in (1, 2, 3):
                p.add("near", harp(c[k], 1.2, 0.6), b + i + 0.02 * k, 0.15, 0.2)
        if bar >= 32:
            p.add("mid", pad(c[1:], 3 * p.beat + 0.6, 1300), b, 0.13)
        if bar >= 16 and bar % 2 == 0:
            p.add("mid", A.ring((2100, 3400, 5300), 0.25, 26) * 0.5, b + 2, 0.1, 0.5)
    for n, bar in enumerate(range(8, 112, 8)):
        play, gain = ((lambda m, s: chime(m, 2.2)), 0.36) if n % 4 < 2 else ((lambda m, s: flute(m - 12, s * 0.92, 0.07)), 0.24)
        tune(p, "mid", play, b2 if n % 4 in (1, 3) else a, bar * 3, gain, 0.3 if n % 4 < 2 else -0.25)
        if n >= 8:
            tune(p, "mid", lambda m, s: chime(m, 2.2), b2 if n % 4 in (1, 3) else a, bar * 3, 0.2, 0.4)
    return p.done()


def sombre():
    """What the Snow Kept: a slow cello line in A minor over strings and harp."""
    p = Piece(54)
    chords = [(45, 52, 57, 60), (41, 53, 57, 60), (36, 52, 55, 60), (43, 50, 55, 59), (38, 50, 53, 57), (45, 52, 57, 60), (40, 52, 56, 59), (45, 52, 57, 60)]
    line = [(3, 57), (1, 59), (3, 60), (1, 57), (2, 64), (2, 62), (3, 59), (1, 55), (3, 57), (1, 53), (4, 52), (2, 56), (2, 59), (4, 57)]
    high = [(2, 64), (2, 67), (3, 69), (1, 65), (2, 67), (2, 64), (4, 62), (2, 65), (2, 62), (3, 64), (1, 60), (2, 59), (2, 56), (4, 57)]
    for bar in range(34):
        b, c = bar * 4, chords[bar % 8]
        p.add("mid", pad(c, 4 * p.beat + 1.8, 850), b, 0.4)
        for i, k in enumerate((0, 1, 2, 3, 2, 3, 2, 1)):
            if bar >= 2:
                p.add("near", harp(c[k] + (12 if k else 0), 3.4, 0.85), b + i / 2, 0.17, 0.3)
    for n, bar in enumerate(range(4, 32, 8)):
        tune(p, "mid", cello, line, bar * 4, 0.34, -0.2, 1.04)
        if n:
            tune(p, "far", lambda m, s: flute(m, s, 0.04) if n % 2 else cello(m, s), high, bar * 4 + 0, 0.15, 0.25)
    return p.done()


PIECES = {"under-still-water": mysterious, "the-door-below": dread, "banners-at-dawn": epic, "lantern-fair": whimsical, "what-the-snow-kept": sombre}


def build(name):
    A.rng = np.random.default_rng([1974, *name.encode()])
    A.encode(PIECES[name](), OUT / f"{name}.mp3", ["-af", "loudnorm=I=-20.5:TP=-1.5:LRA=11", "-ar", str(SR), "-b:a", "128k"])


if __name__ == "__main__":
    with ProcessPoolExecutor(4) as pool:
        list(pool.map(build, sys.argv[1:] or PIECES))
