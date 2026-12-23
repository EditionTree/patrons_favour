"""Optional: speak a storyboard's lines with Kokoro, a free voice model that runs on this computer.

    pip install kokoro-onnx phonemizer==3.6.0 soundfile pyworld numpy "setuptools<80"
    python engine/voice.py trailer.json --model kokoro-v1.0.onnx --voices voices-v1.0.bin

Both files come from https://github.com/thewh1teagle/kokoro-onnx/releases (about 350 MB).
Skips any line that already has a recording, so your own voice always wins.

Computer voices sound upbeat because their pitch swings about. For each line this tries several
readings and keeps the lowest, flattest one that falls at the end.
"""
import argparse, json, os, re, sys
from pathlib import Path
import numpy as np, soundfile as sf, pyworld as pw
import espeakng_loader
from kokoro_onnx import Kokoro
from phonemizer.backend.espeak.api import EspeakAPI

NARRATOR, WHISPER = "bm_lewis*.45+am_onyx*.55", "af_nicole*.7+bf_emma*.3"
TYPES = (".wav", ".mp3", ".m4a", ".ogg", ".flac")


def plain_paths():
    """On Windows, espeak-ng can't open its files if their path has an accent in it, as many user
    names do. So work from its own folder, and give it a path with nothing in it but a dot."""
    os.chdir(Path(espeakng_loader.get_data_path()).parent)
    EspeakAPI._data_path_argument = staticmethod(lambda data_path, version, tempdir=None: b".")


def blend(k, spec):
    return sum(k.get_voice_style(n) * float(w or 1) for n, _, w in (p.partition("*") for p in spec.split("+")))


def trim(a):
    i = np.where(abs(a) > 0.01)[0]
    return a[max(0, i[0] - 400): i[-1] + 2500] if len(i) else a


def narrate(k, voice, text, lang, rate=1.0):
    best = None
    plain = re.sub(r"[“”\"]", "", text).replace("\n", " ")
    for t in dict.fromkeys((plain, re.sub(r"[“”\"]", "", text).replace("\n", ", ").replace(",,", ","))):
        for speed in (0.68 * rate, 0.74 * rate):
            a, sr = k.create(t, voice=voice, speed=speed, lang=lang)
            a = np.asarray(a, float)
            f, _ = pw.dio(a, sr, f0_floor=50, f0_ceil=350)
            f = f[f > 0]
            if len(f) < 12:
                score = 99
            else:
                st = 12 * np.log2(f / np.median(f))
                score = np.percentile(st, 90) - np.percentile(st, 10) + max(0, np.median(st[-12:]) + 1) * 1.5 + (np.median(f) - 75) * 0.04
            if best is None or score < best[0]:
                best = (score, a, sr)
    return trim(best[1]), best[2]


def whisper(k, voice, text, lang):
    """Rebuild the voice from breath alone: no pitch, little low end, stretched slightly."""
    a, sr = k.create(re.sub(r"[“”\"]", "", text).replace("\n", "... "), voice=voice, speed=0.66, lang=lang)
    a = trim(np.asarray(a, float))
    f, t = pw.harvest(a, sr)
    sp = np.log(pw.cheaptrick(a, f, t, sr) + 1e-16)
    ix = np.clip(np.arange(int(len(f) * 1.22)) / 1.22, 0, len(f) - 1)
    lo, hi, fr = ix.astype(int), np.minimum(ix.astype(int) + 1, len(f) - 1), (ix % 1)[:, None]
    s = np.exp(sp[lo] * (1 - fr) + sp[hi] * fr)
    s *= 10 ** (np.interp(np.linspace(0, sr / 2, s.shape[1]), [0, 300, 900, 2500, 6000, 12000], [-20, -12, -2, 5, 4, 0]) / 10)
    y = pw.synthesize(np.zeros(len(s)), s.copy(order="C"), np.ones_like(s), sr)
    return y * 0.1 / np.sqrt((y**2).mean()), sr


def main():
    p = argparse.ArgumentParser(description="Speak a storyboard's lines.")
    p.add_argument("storyboard", type=Path, nargs="?")
    p.add_argument("--lines", type=Path, help="used by the Studio: a list of {file, text, whisper} to speak instead")
    p.add_argument("--rate", type=float, default=1.0, help="1 is slow and grave, 1.35 is brisk")
    p.add_argument("--model", required=True)
    p.add_argument("--voices", required=True)
    p.add_argument("--narrator", default=NARRATOR)
    p.add_argument("--whisper", default=WHISPER)
    p.add_argument("--lang", default="en-gb")
    p.add_argument("--redo", nargs="*", default=[], help="lines to speak again, such as quay-1")
    a = p.parse_args()
    for name in ("model", "voices", "lines", "storyboard"):
        if getattr(a, name):
            setattr(a, name, Path(getattr(a, name)).resolve())
    plain_paths()
    k = Kokoro(str(a.model), str(a.voices))
    if a.lines:
        for line in json.loads(a.lines.read_text(encoding="utf-8")):
            y, sr = whisper(k, blend(k, a.whisper), line["text"], a.lang) if line.get("whisper") else narrate(k, blend(k, a.narrator), line["text"], a.lang, a.rate)
            Path(line["file"]).parent.mkdir(exist_ok=True)
            sf.write(line["file"], y, sr)
            print("spoken", flush=True)
        return
    if not a.storyboard:
        p.error("name a storyboard")
    out = a.storyboard.parent / "voice"
    for n, scene in enumerate(json.loads(a.storyboard.read_text(encoding="utf-8-sig"))["scenes"], 1):
        sid = scene.get("id", f"scene-{n}")
        if not re.fullmatch(r"[\w-]+", sid):
            sys.exit(f'Scene id "{sid}" can only use letters, numbers, - and _.')
        for i, c in enumerate(scene.get("captions", []), 1):
            name = f"{sid}-{i}"
            if c.get("voice") or c.get("silent") or (name not in a.redo and any((out / (name + x)).exists() for x in TYPES)):
                continue
            hushed = c.get("delivery") == "whisper"
            y, sr = (whisper if hushed else narrate)(k, blend(k, a.whisper if hushed else a.narrator), c.get("say", c["text"]), a.lang, *(() if hushed else (a.rate,)))
            out.mkdir(exist_ok=True)
            sf.write(out / f"{name}.wav", y, sr)
            print(f"{name}.wav  {len(y) / sr:.1f} s", flush=True)


if __name__ == "__main__":
    main()
