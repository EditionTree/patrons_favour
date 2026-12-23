"""Draw the extra pictures for examples/drowned-bell-cinematic. Needs numpy and Pillow. Output is CC0."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).parent.parent
OUT = ROOT / "examples/drowned-bell-cinematic/images"
OUT.mkdir(parents=True, exist_ok=True)
W, H = 1600, 1000
rng = np.random.default_rng(6)
LAMPS = [(1010, 455, 60), (920, 435, 75), (1120, 420, 95), (760, 395, 120), (1290, 365, 150), (470, 320, 200)]


def noise(w, h, base, octaves=5):
    total = np.zeros((h, w))
    for o in range(octaves):
        n = base * 2**o
        cells = (rng.random((max(2, n * h // w) + 1, n + 1)) * 255).astype("uint8")
        total += 0.55**o * np.asarray(Image.fromarray(cells).resize((w, h), Image.BICUBIC), float) / 255
    return (total - total.min()) / np.ptp(total)


def quay():
    base = Image.new("RGB", (W, H), (46, 56, 66))
    d = ImageDraw.Draw(base)
    d.rectangle((0, 540, W, H), fill=(26, 38, 46))
    for i in range(26):  # crooked houses behind the quay
        x, w, h = i * 64 - 20, int(rng.integers(58, 90)), int(rng.integers(90, 210))
        c = int(rng.integers(20, 34))
        d.polygon([(x, 545), (x + int(rng.integers(-6, 7)), 545 - h), (x + w // 2, 505 - h), (x + w, 545 - h), (x + w, 545)], fill=(c + 8, c + 10, c + 14))
        if rng.random() < 0.4:
            d.rectangle((x + w // 3, 575 - h, x + w // 3 + 9, 590 - h), fill=(12, 14, 18))
    d.polygon([(0, 760), (900, 540), (1170, 540), (W, 720), (W, H), (0, H)], fill=(96, 88, 78))
    for k in range(1, 13):  # paving
        y = 540 + 460 * (k / 12) ** 1.9
        d.line((0, y, W, y), fill=(52, 48, 44), width=1 + k // 3)
    for k in range(-14, 15):
        d.line((1035 + k * 12, 540, 1035 + k * 190, H), fill=(56, 52, 47), width=2)
    for x, y, r in LAMPS:
        k = r / 200
        d.line((x, y + 26 * k, x, y + 380 * k + 40), fill=(14, 14, 16), width=max(3, int(13 * k)))
        d.rectangle((x - 24 * k, y - 34 * k, x + 24 * k, y + 30 * k), outline=(20, 18, 16), width=max(2, int(6 * k)))
        d.polygon([(x - 30 * k, y - 34 * k), (x, y - 62 * k), (x + 30 * k, y - 34 * k)], fill=(18, 16, 15))
    a = np.asarray(base.filter(ImageFilter.GaussianBlur(0.8)), float)
    yy, xx = np.mgrid[0:H, 0:W]
    light = np.full((H, W, 3), 0.20) * np.array([0.8, 1.0, 1.25])
    for x, y, r in LAMPS:
        dist = np.hypot(xx - x, (yy - y - r * 0.6) * 0.8)
        light += (1.5 / (1 + (dist / (r * 1.15)) ** 2))[..., None] * np.array([1.0, 0.68, 0.36])
    a = a * light * (0.72 + 0.5 * noise(W, H, 9))[..., None]
    for x, y, r in LAMPS:
        dist = np.hypot(xx - x, (yy - y) * 0.8) / (r * 0.11)
        a += (np.exp(-dist**2) * 235 + np.exp(-dist * 0.45) * 70)[..., None] * np.array([1.0, 0.78, 0.42])
    Image.fromarray(np.clip(a, 0, 255).astype("uint8")).save(OUT / "quay.jpg", quality=88)


def bell():
    """White engraving on black, which the figure and title effects turn to light."""
    s = 1000
    yy, xx = np.mgrid[0:s, 0:s] / s
    t = np.clip((yy - 0.16) / 0.62, 0, 1)
    half = 0.13 + 0.10 * np.sqrt(np.clip(t * 4, 0, 1)) + 0.13 * t**5
    body = (yy > 0.16) & (yy < 0.78) & (np.abs(xx - 0.5) < half)
    u = np.clip((xx - 0.5) / half, -1, 1)
    shade = np.clip(0.95 - 0.75 * np.abs(u + 0.35), 0.10, 1)
    hatch = 0.55 + 0.45 * np.sin(np.arcsin(u) * 70 + 4 * noise(s, s, 6))
    img = np.where(body, shade * hatch, 0)
    for y, k in ((0.24, 0.008), (0.27, 0.004), (0.60, 0.004), (0.64, 0.010), (0.75, 0.014)):
        img = np.where(body & (np.abs(yy - y - 0.012 * (1 - u**2)) < k), 0.95 * shade + 0.15, img)
    pic = Image.fromarray((np.clip(img, 0, 1) * 255).astype("uint8"))
    d = ImageDraw.Draw(pic)
    d.arc((430, 70, 570, 210), 180, 360, fill=220, width=22)
    d.ellipse((462, 770, 538, 846), fill=190)
    d.line([(560, 280), (585, 380), (556, 450), (600, 560), (578, 640)], fill=0, width=9, joint="curve")
    pic.filter(ImageFilter.GaussianBlur(0.7)).convert("RGB").save(OUT / "bell.png")


quay()
bell()
for src in ("saltmere-map", "bellkeeper"):  # both are shown to players in the example vault
    Image.open(ROOT / f"examples/vault/Images/{src}.jpg").resize((W, H), Image.LANCZOS).save(OUT / f"{src}.jpg", quality=86)
