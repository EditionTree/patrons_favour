"""Synthesise the bundled music and sound effects. Maintainer tool: users never run it.

    uv run --with numpy --with scipy python scripts/make_audio.py [name ...]

Every sound is generated here from oscillators and noise, with no samples, so
the results can be released under CC0. Needs ffmpeg to encode.
"""
import json
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 48000
BPM = 80
BEAT = 60 / BPM
BAR = 4 * BEAT  # 3.0 s, so every section boundary falls on a whole second
ASSETS = Path(__file__).parent.parent / "skills/trailer/assets"
rng = np.random.default_rng(1974)


def t_(sec):
    return np.arange(int(sec * SR)) / SR


def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def filt(x, kind, freq, order=2):
    return sosfilt(butter(order, freq, kind, fs=SR, output="sos"), x, axis=0)


def env(n, attack, release, curve=1.0):
    e = np.ones(n)
    a, r = min(n, int(attack * SR)), min(n, int(release * SR))
    if a:
        e[:a] = np.linspace(0, 1, a) ** curve
    if r:
        e[-r:] *= np.linspace(1, 0, r) ** 1.5
    return e


def saw(freq, sec, partials=24):
    t, phase, out = t_(sec), rng.uniform(0, 2 * np.pi), 0
    for k in range(1, partials + 1):
        if k * freq < 16000:
            out = out + np.sin(2 * np.pi * k * freq * t + phase * k) / k
    return out * 0.6


def stereo(make, voices=3, cents=7):
    """Detuned voices spread across the field."""
    out = 0
    for i in range(voices):
        pos = 0 if voices == 1 else i / (voices - 1) * 2 - 1
        x = make(2 ** (pos * cents / 1200))
        out = out + np.stack([x * np.sqrt((1 - pos * 0.7) / 2), x * np.sqrt((1 + pos * 0.7) / 2)], 1)
    return out / voices


def reverb(x, sec=3.2, wet=0.35, dark=3500):
    t = t_(sec)
    ir = filt(rng.normal(0, 1, (len(t), 2)) * np.exp(-6.2 * t / sec)[:, None], "low", dark)
    ir /= np.sqrt((ir**2).sum(0))
    tail = fftconvolve(np.pad(x, ((0, len(t)), (0, 0))), ir, axes=0)[: len(x) + len(t)]
    return np.pad(x, ((0, len(t)), (0, 0))) * (1 - wet) + tail * wet


# ---- instruments; each returns stereo ----

def drum(sec=1.4, low=46, punch=1.0):
    t = t_(sec)
    freq = low * (1 + 2.2 * np.exp(-t * 28))
    body = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t * 4.2)
    skin = filt(rng.normal(0, 1, len(t)), "low", 1400) * np.exp(-t * 34) * 0.9 * punch
    return np.repeat(np.tanh(1.7 * (body + skin))[:, None], 2, 1)


def boom(sec=5.0):
    t = t_(sec)
    freq = 30 + 58 * np.exp(-t * 7)
    x = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t * 0.95)
    x = np.tanh(2.6 * x) * 0.8 + filt(rng.normal(0, 1, len(t)), "low", 900) * np.exp(-t * 9) * 1.2
    return reverb(np.repeat(x[:, None], 2, 1), 3.5, 0.3, 1800)


def braam(midi=26, sec=3.5):
    t = t_(sec)

    def voice(d):
        x = sum(saw(hz(midi + i) * d, sec, 40) * g for i, g in ((0, 1), (7, 0.55), (12, 0.6), (19, 0.2)))
        x = np.tanh(1.8 * x)
        bright = np.exp(-t * 1.5)
        return filt(x, "low", 420) * (1 - 0.4 * bright) + filt(x, "low", 2600) * 0.55 * bright

    return stereo(voice, 5, 14) * (env(len(t), 0.03, sec * 0.65))[:, None]


def bell(midi=50, sec=6.0):
    t, x = t_(sec), 0
    for ratio, g, d in ((0.5, 0.7, 0.45), (1, 1, 0.7), (1.19, 0.6, 1.0), (1.5, 0.35, 1.3), (2, 0.55, 1.5), (2.52, 0.3, 2.2), (3.01, 0.2, 3.0), (4.1, 0.15, 4.5)):
        x = x + g * np.sin(2 * np.pi * hz(midi) * ratio * t + ratio) * np.exp(-t * d)
        x = x + 0.4 * g * np.sin(2 * np.pi * hz(midi) * ratio * 1.003 * t) * np.exp(-t * d)
    strike = filt(rng.normal(0, 1, len(t)), "band", [600, 2600]) * np.exp(-t * 45) * 0.8
    x = (x + strike) * env(len(t), 0.002, 1.5)
    return reverb(np.repeat(x[:, None], 2, 1) * 0.3, 3.5, 0.4, 3000)


def strings(notes, sec, cutoff=1100, attack=0.9, release=1.2):
    def voice(d):
        t = t_(sec)
        wobble = 1 + 0.12 * np.sin(2 * np.pi * (4.6 + d) * t + d * 40)
        return sum(saw(hz(n) * d, sec, 20) for n in notes) / len(notes) * wobble

    return filt(stereo(voice, 5, 11), "low", cutoff) * env(int(sec * SR), attack, release)[:, None]


def choir(notes, sec, attack=0.8, release=2.0):
    def voice(d):
        x = sum(saw(hz(n) * d, sec, 30) for n in notes) / len(notes)
        return sum(filt(x, "band", [f * 0.88, f * 1.12]) * g for f, g in ((420, 1.0), (800, 0.8), (2500, 0.18)))

    return stereo(voice, 5, 16) * env(int(sec * SR), attack, release)[:, None] * 2.2


def pluck(midi, sec=0.36, accent=1.0):
    """Short low-string bow stroke for the ostinato."""
    n = int(sec * SR)
    x = stereo(lambda d: np.tanh(1.4 * saw(hz(midi) * d, sec, 24)), 3, 8)
    return filt(x, "low", 700 + 900 * accent) * (env(n, 0.012, sec * 0.8) * accent)[:, None]


def air(sec, start, end, shape):
    """Filtered noise sweeping between two frequencies."""
    n, block = int(sec * SR), 2048
    src, out, win = rng.normal(0, 1, (n + block, 2)), np.zeros((n + block, 2)), np.hanning(block)[:, None]
    freqs = np.fft.rfftfreq(block, 1 / SR)
    for i in range(0, n, block // 2):
        c = start * (end / start) ** (i / n)
        mask = np.exp(-((np.log2(np.maximum(freqs, 1) / c)) ** 2) / 0.9)[:, None]
        out[i : i + block] += np.fft.irfft(np.fft.rfft(src[i : i + block] * win, axis=0) * mask, block, axis=0)
    out = out[:n] * shape(np.linspace(0, 1, n))[:, None]
    return out / np.abs(out).max()


def riser(sec=3.0):
    t = t_(sec)
    x = air(sec, 200, 5000, lambda u: u**2.4) * 0.6
    tone = filt(np.sin(2 * np.pi * np.cumsum(hz(38) * 2 ** (2 * (t / sec) ** 1.5)) / SR), "low", 4000)
    return x + (np.tanh(3 * tone) * (t / sec) ** 2 * 0.3)[:, None]


def drone(sec=12.0, root=26):
    t = t_(sec)
    x = stereo(lambda d: saw(hz(root) * d, sec, 16) + 0.5 * saw(hz(root + 7) * d, sec, 10), 5, 9)
    swell = 1 + 0.3 * np.sin(2 * np.pi * t / 6 - 1.2)
    wind = air(sec, 320, 380, lambda u: 0.6 + 0.4 * np.sin(u * 4 * np.pi)) * 0.16
    return filt(x, "low", 260) * swell[:, None] * 0.8 + wind


def heartbeat():
    x = np.zeros((int(1.5 * SR), 2))
    for at, g in ((0, 1.0), (0.27, 0.7)):
        d = drum(0.6, 38, 0.15) * g
        i = int(at * SR)
        x[i : i + len(d)] += d
    return filt(x, "low", 220)


# ---- score ----

CHORDS = {"Dm": (38, 45, 50, 53), "Bb": (34, 41, 50, 53), "Gm": (31, 43, 50, 55), "A": (33, 45, 49, 52)}
RIFF = (38, 38, 41, 38, 40, 38, 36, 37)


def score(sections):
    """sections: [(beat name, bars)]. Returns audio, plus the cue sheet."""
    starts, at = {}, 0
    for name, bars in sections:
        starts[name] = (at, bars)
        at += bars
    total = at * BAR
    mix = np.zeros((int((total + 8) * SR), 2))

    def add(x, sec, gain):
        i = int(round(sec * SR))
        x = x[: len(mix) - i]
        mix[i : i + len(x)] += x * gain

    strong = []

    def hit(sec, gain, big=False):
        add(boom(), sec, gain)
        strong.append({"time": round(sec, 3), "kind": "title_hit" if big else "hit"})

    def span(name):
        b, n = starts.get(name, (0, 0))
        return range(b, b + n)

    names = [n for n, _ in sections]
    quiet_end = starts["tagline"][0] * BAR
    add(drone(quiet_end + 1.2) * env(int((quiet_end + 1.2) * SR), 0.6, 1.4)[:, None], 0, 0.30)
    for name in ("previously", "hook"):
        for b in span(name):
            add(heartbeat(), b * BAR, 0.42)
            add(heartbeat(), b * BAR + 2 * BEAT, 0.34)
    add(bell(38), starts["hook"][0] * BAR, 0.9)
    hit(starts["hook"][0] * BAR, 0.45)

    for i, b in enumerate(span("world")):
        add(reverb(strings(CHORDS[("Dm", "Bb", "Gm")[i % 3]], BAR + 1.0, 1700), 3, 0.4), b * BAR, 0.62)
        add(drum(1.6, 42, 0.4), b * BAR, 0.38)
    hit(starts["world"][0] * BAR, 0.55)

    for i, b in enumerate(span("cast")):
        add(reverb(strings(CHORDS[("Dm", "Bb", "Gm")[i % 3]], BAR + 0.7, 2200), 3, 0.35), b * BAR, 0.55)
        for k in range(8):
            add(reverb(pluck(RIFF[k], accent=1 if k % 4 == 0 else 0.65), 1.2, 0.2), b * BAR + k * BEAT / 2, 0.62 + 0.08 * i)
        add(drum(), b * BAR, 0.45)
        add(drum(1.0, 58), b * BAR + 2.5 * BEAT, 0.28)
        strong.append({"time": round(b * BAR, 3), "kind": "bar"})

    for i, b in enumerate(span("threat")):
        root = (26, 22, 24)[i % 3]
        add(reverb(braam(root), 3, 0.3, 2500), b * BAR, 0.52)
        hit(b * BAR, 0.6)
        for k in range(8):
            add(reverb(pluck(RIFF[k] + 12, accent=1), 1.2, 0.2), b * BAR + k * BEAT / 2, 0.5)
            if k in (0, 3, 5, 6):
                add(drum(1.0, 52), b * BAR + k * BEAT / 2, 0.42)

    b0, n = starts["stakes"]
    for i, b in enumerate(range(b0, b0 + n)):
        add(reverb(choir([x + 12 for x in CHORDS["A"]], BAR, 0.5, 0.25), 1.5, 0.3), b * BAR, 0.42)
        add(reverb(braam(21, BAR), 1.2, 0.2, 2500), b * BAR, 0.42)
        for k in range(16):
            add(drum(0.5, 60 + k), b * BAR + k * BEAT / 4, 0.14 + 0.018 * k)
        hit(b * BAR, 0.5)
    end = (b0 + n) * BAR
    add(riser(BAR), end - BAR, 0.42)
    # The drop: everything stops dead for the tagline.
    cut, fade = int(end * SR), int(0.06 * SR)
    duck = np.ones(len(mix))
    duck[cut : cut + fade] = np.linspace(1, 0.10, fade)
    duck[cut + fade :] = 0.10
    mix *= duck[:, None]
    strong.append({"time": round(end, 3), "kind": "drop_to_silence"})
    for b in span("tagline"):
        add(heartbeat(), b * BAR + BEAT, 0.55)

    title = starts["title"][0] * BAR
    hit(title, 0.95, big=True)
    add(bell(38, 7), title, 1.0)
    add(reverb(braam(26, 5.5), 4, 0.4, 2500), title, 0.55)
    add(reverb(choir([x + 12 for x in CHORDS["Dm"]], 5.5, 0.05, 4.0), 4, 0.5), title, 0.5)

    mix = mix[: int(total * SR)]
    mix[-int(2.0 * SR) :] *= np.linspace(1, 0, int(2.0 * SR))[:, None] ** 1.5
    cues = {
        "duration": total, "tempo": BPM, "secondsPerBar": BAR,
        "sections": [{"beat": n, "start": starts[n][0] * BAR, "duration": starts[n][1] * BAR} for n in names],
        "strongCues": sorted(strong, key=lambda c: c["time"]),
        "beats": [round(i * BEAT, 3) for i in range(int(total / BEAT))],
    }
    return mix, cues


def master(x, drive=1.5):
    x = filt(x, "high", 28)
    x = x - 0.45 * filt(x, "low", 110, 1)  # leave room for phone speakers
    return np.tanh(x / np.percentile(np.abs(x), 99.7) * drive * 0.7) * 0.84


def encode(x, path, args):
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "s16le", "-ar", str(SR), "-ac", "2", "-i", "-", "-map_metadata", "-1", *args, str(path)], input=pcm, check=True)


# ---- things you might hear in a story; each returns stereo ----

def noise(sec, colour=0.0):
    """Stereo noise. colour 0 is white, 1 pink, 2 brown."""
    n = int(sec * SR)
    f = np.fft.rfftfreq(n, 1 / SR)
    x = np.fft.irfft(np.fft.rfft(rng.normal(0, 1, (n, 2)), axis=0) / np.maximum(f, 20)[:, None] ** (colour / 2), n, axis=0)
    return x / np.abs(x).max()


def wobble(sec, rate, low=0.0, high=1.0):
    """Slow random movement between two values."""
    points = rng.uniform(low, high, int(sec * rate) + 3)
    at = t_(sec) * rate
    i = at.astype(int)
    k = at - i
    k = k * k * (3 - 2 * k)
    return points[i] * (1 - k) + points[i + 1] * k


def pan(x, pos):
    return np.stack([x * np.sqrt((1 - pos) / 2), x * np.sqrt((1 + pos) / 2)], 1)


def put(out, x, sec, gain=1.0):
    i = int(sec * SR)
    x = x[: max(0, len(out) - i)]
    out[i : i + len(x)] += x * gain


def ring(freqs, sec, decay, bright=1.0):
    """Struck metal, glass or wood: a set of partials that die away, the high ones first."""
    t = t_(sec)
    return sum(np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28)) * np.exp(-t * decay * (1 + 0.5 * i)) * bright**i for i, f in enumerate(freqs))


def level(x):
    """Even out something that runs on, so no single peak sets its loudness."""
    return np.tanh(x / np.sqrt((x**2).mean()) * 0.32)


def swords():
    out = np.zeros((int(2.2 * SR), 2))
    for at, base, gain, pos in ((0.02, 1450, 1.0, -0.3), (0.42, 1720, 0.75, 0.35), (0.86, 1290, 1.0, 0.0)):
        n = int(0.05 * SR)
        clang = ring([base * r for r in (1, 1.47, 2.09, 2.56, 3.39, 4.08, 5.21)], 1.3, 5.5, 0.88)
        clang[:n] += rng.normal(0, 1, n) * np.linspace(1, 0, n) ** 2 * 3
        put(out, pan(filt(clang, "high", 700), pos), at, gain)
        slide = filt(noise(0.28)[:, 0], "band", [2800, 7500]) * np.sin(np.linspace(0, np.pi, int(0.28 * SR))) ** 2
        put(out, pan(slide, -pos), at + 0.1, gain * 2.2)
    return reverb(out, 1.4, 0.22, 5000)


def wind(sec=14.0):
    x = 0
    for low, high, rate in ((160, 420, 0.5), (420, 900, 0.7), (900, 1700, 0.9)):
        x = x + filt(noise(sec, 1), "band", [low, high]) * wobble(sec, rate, 0.1, 1.0)[:, None] ** 2 * (400 / low) ** 0.4
    f = 380 + 260 * wobble(sec, 0.8)
    whistle = np.sin(2 * np.pi * np.cumsum(f) / SR) * wobble(sec, 0.8) ** 4 * filt(rng.normal(0, 1, int(sec * SR)), "low", 25)
    return level(x / np.abs(x).max() + pan(whistle / np.abs(whistle).max(), 0.2) * 0.12)


def rain(sec=12.0):
    x = filt(noise(sec, 0.6), "band", [900, 9000]) * 0.5
    x = x / np.sqrt((x**2).mean()) * 0.06
    for _ in range(int(sec * 70)):
        d = int(rng.uniform(0.004, 0.014) * SR)
        drop = np.sin(2 * np.pi * rng.uniform(1400, 5200) * np.arange(d) / SR) * np.exp(-np.linspace(0, 7, d))
        put(x, pan(drop, rng.uniform(-0.9, 0.9)), rng.uniform(0, sec - 0.02), rng.uniform(0.02, 0.22))
    return level(x + filt(noise(sec, 2), "low", 260) * 0.1)


def fire(sec=12.0):
    roar = filt(noise(sec, 2), "band", [50, 420]) * wobble(sec, 5, 0.6, 1.0)[:, None]
    x = roar / np.abs(roar).max() * 0.15
    at = 0.0
    while at < sec - 0.1:
        d = int(rng.uniform(0.002, 0.012) * SR)
        snap = filt(rng.normal(0, 1, d + 400) * np.exp(-np.linspace(0, 9, d + 400)), "high", rng.uniform(700, 2600))
        put(x, pan(snap, rng.uniform(-0.6, 0.6)), at, rng.exponential(0.22))
        at += rng.exponential(0.055)
    return np.tanh(level(x) * 1.2)


def waves(sec=16.0):
    t, x = t_(sec), 0
    for period, phase, pos in ((8.0, 0.0, -0.3), (5.33, 2.1, 0.4)):
        u = ((t + phase) % period) / period
        swell = np.where(u < 0.35, (u / 0.35) ** 2, np.exp(-(u - 0.35) * 4.5))
        surf = filt(noise(sec, 1)[:, 0], "band", [180, 1300]) * swell
        foam = filt(noise(sec, 0)[:, 0], "band", [2000, 8000]) * np.where(u > 0.3, swell, 0) ** 1.5
        x = x + pan(surf / np.abs(surf).max() + 0.22 * foam / np.abs(foam).max(), pos)
    return level(x + filt(noise(sec, 2), "low", 140) * 0.35)


def thunder():
    sec = 6.5
    t = t_(sec)
    crack = filt(noise(sec), "band", [180, 4200]) * (np.exp(-t * 11) * np.minimum(1, t * 200))[:, None]
    rumble = filt(noise(sec, 1), "band", [28, 170]) * (np.minimum(1, t / 0.12) * np.exp(-t * 0.62) * (0.35 + 0.65 * wobble(sec, 4)))[:, None]
    return reverb(crack / np.abs(crack).max() * 0.5 + rumble / np.abs(rumble).max(), 3, 0.3, 900)


def door():
    """Old hinges stick and slip: a run of tiny knocks whose rate rises and falls, heard through wood."""
    sec = 2.9
    t = t_(sec)
    rate = 26 + 70 * np.sin(np.pi * np.minimum(1, t / 2.3)) ** 2 * (0.7 + 0.3 * wobble(sec, 6))
    ticks = np.diff(np.floor(np.cumsum(rate) / SR), prepend=0) * rng.uniform(0.5, 1, len(t))
    x = 0
    for f, g in ((410, 1.0), (735, 0.8), (1180, 0.6), (1950, 0.35), (2900, 0.18)):
        d = t_(0.05)
        x = x + g * fftconvolve(ticks, np.sin(2 * np.pi * f * d) * np.exp(-d * 95))[: len(t)]
    x = x * np.interp(t, [0, 0.25, 1.9, 2.35, sec], [0, 1, 0.8, 0, 0])
    out = pan(x / np.abs(x).max(), 0.1)
    thud = drum(0.5, 62, 0.8) + pan(ring((118, 207, 331), 0.5, 13, 0.7), 0) * 0.5
    put(out, thud, 2.36, 0.55)
    return reverb(out, 2.0, 0.28, 2600)


def footsteps():
    out = np.zeros((int(4.0 * SR), 2))
    for i in range(6):
        for lag, gain, low, high in ((0, 1.0, 90, 900), (0.075 + rng.uniform(0, 0.02), 0.5, 500, 3600)):
            n = int(0.12 * SR)
            step = filt(rng.normal(0, 1, n), "band", [low, high]) * np.exp(-np.linspace(0, 9, n))
            put(out, pan(step / np.abs(step).max(), 0.16 * (-1) ** i), 0.1 + i * 0.6 + lag + rng.uniform(-0.02, 0.02), gain * rng.uniform(0.8, 1))
    return reverb(out, 2.2, 0.35, 2600)


def wolves():
    out = np.zeros((int(6.5 * SR), 2))
    for at, base, sec, gain, pos in ((0.1, 410, 3.6, 1.0, -0.25), (1.5, 335, 3.9, 0.7, 0.45), (2.7, 505, 3.0, 0.45, -0.6)):
        t = t_(sec)
        u = t / sec
        f = base * np.interp(u, [0, 0.12, 0.3, 0.72, 1], [0.62, 0.95, 1.18, 1.12, 0.78]) * (1 + 0.011 * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, u * 3) + 0.01 * wobble(sec, 7, -1, 1))
        phase = 2 * np.pi * np.cumsum(f) / SR
        voice = sum(g * np.sin(k * phase + k) for k, g in ((1, 1), (2, 0.42), (3, 0.2), (4, 0.09), (5, 0.04)))
        breath = filt(rng.normal(0, 1, len(t)), "band", [500, 2200]) * 0.06
        put(out, pan((voice + breath) * np.interp(u, [0, 0.1, 0.35, 0.7, 1], [0, 0.55, 1, 0.8, 0]), pos), at, gain)
    return reverb(out, 4.0, 0.6, 2200)


def dice():
    out, at, gap = np.zeros((int(1.9 * SR), 2)), 0.04, 0.17
    while gap > 0.022 and at < 1.5:
        for _ in range(2):
            f = rng.uniform(1900, 3300)
            knock = ring((f, f * 1.61, f * 2.4), 0.06, 95, 0.7) + 0.7 * ring((rng.uniform(210, 330), 540), 0.06, 70, 0.6)
            put(out, pan(knock, rng.uniform(-0.45, 0.45)), at + rng.uniform(0, gap * 0.6), rng.uniform(0.5, 1) * (0.35 + gap * 4))
        at += gap * rng.uniform(0.7, 1.1)
        gap *= 0.86
    return reverb(out, 0.5, 0.14, 4000)


def coins():
    out = np.zeros((int(1.7 * SR), 2))
    for _ in range(17):
        f = rng.uniform(3300, 6100)
        put(out, pan(ring((f, f * 1.38, f * 1.93, f * 2.31), 0.5, 13, 0.8), rng.uniform(-0.5, 0.5)), rng.beta(1.3, 2.4) * 1.1, rng.uniform(0.25, 1))
    return reverb(out, 0.7, 0.15, 7000)


def page_turn():
    sec = 0.9
    u = np.linspace(0, 1, int(sec * SR))
    x = filt(noise(sec), "band", [1100, 8500]) * (np.sin(np.pi * u**0.7) ** 3 * (0.25 + 0.75 * wobble(sec, 45) ** 2))[:, None]
    tap = filt(noise(0.09), "band", [250, 2400]) * np.exp(-np.linspace(0, 9, int(0.09 * SR)))[:, None]
    put(x, tap / np.abs(tap).max() * np.abs(x).max(), 0.74, 0.5)
    return x


def magic():
    out, t = np.zeros((int(3.2 * SR), 2)), t_(3.0)
    for i in range(30):
        put(out, pan(ring((hz(74 + int(rng.choice([0, 2, 4, 7, 9])) + 12 * int(rng.integers(0, 3))),), 1.0, 4.5), rng.uniform(-0.8, 0.8)), 0.1 + 1.9 * (i / 30) ** 0.9, 0.35)
    put(out, stereo(lambda d: sum(np.sin(2 * np.pi * hz(m) * d * t) for m in (62, 69, 74)), 5, 12) * env(len(t), 1.1, 1.5)[:, None], 0, 0.3)
    return reverb(out, 3.0, 0.5, 6000)


def puff():
    """A flame going out."""
    t = t_(0.7)
    return filt(noise(0.7), "band", [140, 900]) * (np.minimum(1, t / 0.03) * np.exp(-np.maximum(0, t - 0.03) * 7))[:, None]


TRACKS = {
    "one-shot": [("hook", 2), ("world", 2), ("cast", 3), ("threat", 2), ("stakes", 2), ("tagline", 1), ("title", 2)],
    "campaign": [("previously", 2), ("hook", 2), ("world", 2), ("cast", 4), ("threat", 3), ("stakes", 2), ("tagline", 1), ("title", 2)],
}
EFFECTS = {
    "boom": boom,
    "braam": lambda: reverb(braam(), 3, 0.35, 2500),
    "bell-toll": bell,
    "hit-drum": lambda: reverb(drum(), 1.8, 0.25),
    "whoosh-in": lambda: air(1.0, 250, 2600, lambda u: u**2.2 * np.minimum(1, (1 - u) * 25)),
    "whoosh-by": lambda: air(1.3, 1800, 260, lambda u: np.sin(np.pi * u**0.6) ** 2),
    "riser": riser,
    "heartbeat": heartbeat,
    "drone": lambda: drone() * env(12 * SR, 1.5, 2.5)[:, None],
    "swords": swords,
    "wind": wind,
    "rain": rain,
    "fire": fire,
    "waves": waves,
    "thunder": thunder,
    "door": door,
    "footsteps": footsteps,
    "wolves": wolves,
    "dice": dice,
    "coins": coins,
    "page-turn": page_turn,
    "magic": magic,
    "puff": puff,
}


def build(name):
    global rng
    rng = np.random.default_rng([1974, *name.encode()])  # same result in any order
    if name in TRACKS:
        audio, cues = score(TRACKS[name])
        encode(master(audio), ASSETS / f"music/{name}.mp3", ["-b:a", "192k"])
        (ASSETS / f"music/{name}.cues.json").write_text(json.dumps(cues, indent=1) + "\n")
    else:
        x = EFFECTS[name]()
        encode(x / np.abs(x).max() * 0.85, ASSETS / f"sfx/{name}.ogg", ["-c:a", "libvorbis", "-q:a", "5"])


if __name__ == "__main__":
    # Name some to remake only those.
    with ProcessPoolExecutor(4) as pool:
        list(pool.map(build, sys.argv[1:] or [*TRACKS, *EFFECTS]))
