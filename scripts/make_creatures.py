"""Make the creature, magic, tavern, pen and card sounds from CC0 recordings. Maintainer tool: users never run it.

    uv run --with numpy --with scipy python scripts/make_creatures.py <folder of recordings> [name ...]

The recordings are the ones in CLIPS, each released under CC0 on Freesound. Save each as <id>.wav in one folder, from
https://freesound.org/s/<id>/ or from the FSD50K collection (https://zenodo.org/records/4060432). Needs ffmpeg.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import uniform_filter1d
from scipy.signal import resample

import make_audio as a
from make_audio import SR, env, filt, level, pan, put, reverb, t_

CLIPS = {  # id: (title, who recorded it)
    320345: ("Dino Hiss Dragon Roar", "syrvive"),
    410343: ("Roar", "waxsocks"),
    326743: ("Beast Roar from raw to finish", "cylon8472"),
    185069: ("dragonroar", "juryduty"),
    20208: ("growl1", "ubecareful"),
    330967: ("Bird Flap B 05", "Adam_N"),
    193808: ("Four_Voices_Whispering_5", "geoneo0"),
    193812: ("Four_Voices_Whispering_6", "geoneo0"),
    144904: ("CrowdWhisper", "sketchygio"),
    263619: ("metal on concrete", "zaneclampett"),
    386213: ("Steel - Chain drop", "ldezem"),
    267887: ("Short-Fireball-Woosh", "wjl"),
    338254: ("theater_audience_mincing", "leo153"),
    360702: ("Large_crowd_far_away_stereo", "eguobyte"),
    349691: ("clink glasses", "DrMaysta"),
    211397: ("pen-and-paper.aif", "arseniiv"),
    278193: ("pen stroke.mp3", "sirrealist2"),
    319154: ("Index Card Flips (handle business paper mvmt) 02.wav", "cmorris035"),
}


def clip(no, start=0.0, end=None, speed=1.0, low=None, high=None):
    """Part of a recording, evened out in loudness. A speed under 1 makes it slower and deeper, so a small thing sounds large."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(FOLDER / f"{no}.wav"), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, "<f4").astype(float)[int(start * SR) : None if end is None else int(end * SR)]
    if speed != 1:
        x = resample(x, int(len(x) / speed))
    if low:
        x = filt(x, "low", low)
    if high:
        x = filt(x, "high", high)
    return x / np.percentile(np.abs(x), 99.5) * env(len(x), 0.02, 0.06)


def edge(x):
    """Roughen a deep sound, so that it still carries on small speakers."""
    return np.tanh(x * 1.3) + 0.5 * filt(np.tanh(x * 7), "band", [350, 2600])


def blank(sec):
    return np.zeros((int(sec * SR), 2))


def roar():
    out = blank(4.4)
    put(out, pan(clip(320345, 2.98, 5.6, 0.64), -0.15), 0.1, 0.8)
    put(out, pan(clip(410343, 1.0, 4.4, 0.8), 0.2), 0, 0.7)
    put(out, pan(clip(326743, 5.95, 8.6, 0.7), 0), 0.25, 0.6)
    return reverb(edge(out) * env(len(out), 0.05, 1.2)[:, None], 2.6, 0.3, 2600)


def growl():
    out = blank(5.0)
    put(out, pan(clip(20208, 1.0, 7.5, 1.3) * env(int(5.0 * SR), 0.7, 1.6), -0.2), 0, 0.8)
    put(out, pan(clip(185069, 0.05, 2.25, 0.62), 0.15), 0.8, 0.75)
    return reverb(edge(out), 1.4, 0.2, 2600)


def wingbeats():
    out = blank(5.6)
    for i in range(6):
        near = np.sin(np.pi * (i + 0.8) / 6.6)
        flap = clip(330967, 0.3, 0.95, 0.42 + 0.01 * (i % 3), low=1100 + 1800 * near)
        gust = filt(a.noise(0.75, 1), "band", [90, 420])[:, 0]
        at, where = 0.1 + i * 0.82, -0.8 + i * 0.32
        put(out, pan(flap, where), at, 0.25 + 0.75 * near)
        put(out, pan(gust / np.abs(gust).max() * np.sin(np.pi * np.linspace(0, 1, len(gust))) ** 2, where), at + 0.05, 0.2 + 0.6 * near)
    return reverb(np.tanh(out * 1.8), 1.6, 0.18, 1800)


def whispers():
    out = blank(14)
    # Some run backwards and all overlap, so no words can be made out.
    for x, at, where, gain in ((clip(193808, 1, 14, 0.86, high=350)[::-1], 0, -0.7, 0.8), (clip(193812, 1.4, 8.6, 0.8, high=350), 2.2, 0.75, 0.75), (clip(144904, 0.6, 8.2, 0.78, high=350)[::-1], 4.6, 0.1, 0.7), (clip(193812, 1.4, 8.6, 0.72, high=300)[::-1], 0.0, 0.4, 0.5), (clip(193808, 3, 10, 0.95, high=400), 7.2, -0.3, 0.5)):
        put(out, pan(x, where), at, gain)
    out = reverb(out, 2.8, 0.5, 5200)[: 14 * SR]
    loud = np.sqrt(uniform_filter1d((out**2).mean(1), 2 * SR, mode="nearest"))  # as loud at the start as later on
    return level(out / loud[:, None] * a.wobble(14, 0.5, 0.6, 1.0)[:, None])


def chains():
    out = blank(4.2)
    for start, end, at, where, gain in ((1.6, 2.15, 0.35, -0.5, 0.7), (2.4, 2.95, 1.2, -0.1, 0.9), (3.2, 3.75, 2.05, 0.3, 0.8), (7.35, 7.8, 2.95, 0.5, 0.55)):
        put(out, pan(clip(263619, start, end, 0.66, high=260), where), at, gain)
    for at, where, gain in ((0, -0.4, 0.8), (0.95, 0, 0.4), (1.8, 0.2, 0.5), (2.75, 0.45, 0.4)):
        put(out, pan(clip(386213, 0, None, 0.5), where), at, gain)
    return reverb(out, 2.0, 0.28, 4200)


def spell():
    out, cast = blank(3.0), 0.95
    fire = clip(267887, 0, None, 0.8)
    put(out, pan(clip(267887, 0, 1.0, 1.05)[::-1] * np.linspace(0, 1, int(1.0 / 1.05 * SR)) ** 1.6, -0.2), 0, 0.6)
    put(out, a.air(1.0, 400, 5200, lambda u: u**2 * np.minimum(1, (1 - u) * 25)), 0, 0.35)
    put(out, pan(fire, 0.1), cast, 1.0)
    t = t_(1.4)
    put(out, pan(np.sin(2 * np.pi * (38 * t + 9 * (1 - np.exp(-t * 9)))) * np.exp(-t * 3.4), 0), cast, 0.8)
    for i in range(16):
        put(out, pan(a.ring((a.hz(81 + int(a.rng.choice([0, 3, 7, 10])) + 12 * (i % 2)),), 1.2, 4), a.rng.uniform(-0.8, 0.8)), cast + 0.02 + 0.06 * i, 0.12)
    return reverb(out, 2.4, 0.35, 5500)


def tavern():
    out = blank(14)
    room = lambda no, start, speed: np.pad(level(clip(no, start, start + 14 * speed, speed, low=4200, high=130)), (0, SR))[: 14 * SR]
    put(out, pan(room(338254, 0.8, 0.93), -0.4), 0, 0.9)
    put(out, pan(room(360702, 0.3, 0.78), 0.5), 0, 0.55)
    for at, start, where in ((2.1, 1.0, 0.6), (6.4, 3.4, -0.6), (10.9, 5.85, 0.2)):
        put(out, pan(clip(349691, start, start + 1.0, 0.72, low=5000), where), at, 0.22)
    put(out, a.fire(14), 0, 0.12)
    return reverb(out, 0.9, 0.25, 3000)[: 14 * SR]


def pen():
    out = blank(3.0)
    put(out, pan(clip(211397, 0, 2.5, 1.05, high=300), -0.25), 0, 0.8)
    put(out, pan(clip(278193, 3.9, 5.9, 0.9, high=300), 0.3), 0.5, 0.7)
    return reverb(out * env(len(out), 0.02, 1.0)[:, None], 0.5, 0.12, 6000)


def card():
    out = blank(0.9)
    put(out, pan(clip(319154, 12.86, 13.4, 0.82, high=120), -0.15), 0, 0.9)
    put(out, pan(clip(319154, 7.54, 8.1, 0.7, low=5000, high=90), 0.2), 0.02, 0.5)
    return reverb(out * env(len(out), 0.005, 0.3)[:, None], 0.5, 0.14, 5000)


SOUNDS = {"roar": roar, "growl": growl, "wingbeats": wingbeats, "whispers": whispers, "chains": chains, "spell": spell, "tavern": tavern, "pen": pen, "card": card}

if __name__ == "__main__":
    FOLDER = Path(sys.argv[1])
    for name in sys.argv[2:] or SOUNDS:
        a.rng = np.random.default_rng([1974, *name.encode()])
        x = SOUNDS[name]()
        a.encode(x / np.abs(x).max() * 0.85, a.ASSETS / f"sfx/{name}.ogg", ["-c:a", "libvorbis", "-q:a", "5"])
