"""Make the figures in engine/figures from public domain (CC0) pictures at The Metropolitan Museum of Art.
Only needed to add or change a figure, not to use the app:

    uv run --with numpy --with scipy --with pillow --with opencv-python-headless scripts/make_figures.py [name ...]

Each is one picture with nothing behind it, 1400 pixels high, and a small one to choose from.
How each one stands and moves is in engine/figures.js.
"""
import sys
import cv2, numpy as np
from PIL import Image
from scipy.ndimage import binary_fill_holes, gaussian_filter as blur, label
from make_backdrops import OUT, picture

FIGURES = OUT.parent / 'figures'
# met: object number. box: left, top, right, bottom of the figure in the museum's picture, from 0 to 1.
# plain: the background is one smooth colour, and the figure is whatever differs from it by this much.
# solid and away: outlines that are certainly the figure, and certainly not, in a box 1500 high. tone: colours from dark to light, to turn stone into cloth.
RECIPES = {
    'knight': dict(met=23198, box=(.21, .015, .80, .965), plain=14, white=196, tone=[(4, 5, 8), (34, 38, 46), (92, 99, 110), (166, 172, 180), (246, 244, 236)],
        solid=[[(205, 150), (230, 75), (272, 22), (290, 40), (358, 110), (362, 180), (340, 230), (285, 258), (230, 220)], [(150, 330), (220, 285), (370, 285), (440, 380), (435, 440), (400, 520), (290, 600), (180, 545), (155, 460)],
            [(80, 340), (140, 300), (120, 420), (50, 430)], [(50, 490), (120, 500), (125, 550), (50, 560)], [(40, 575), (110, 600), (110, 660), (45, 665)], [(60, 690), (110, 690), (130, 850), (70, 850)],
            [(400, 330), (480, 300), (552, 400), (470, 430)], [(480, 485), (580, 485), (580, 540), (505, 555)], [(510, 580), (572, 560), (560, 660), (500, 660)], [(490, 690), (560, 690), (520, 850), (455, 850)], [(155, 595), (430, 585), (450, 790), (390, 845), (170, 845)],
            [(162, 860), (268, 860), (258, 1040), (250, 1180), (240, 1330), (205, 1330), (180, 1150)], [(335, 860), (445, 860), (450, 1100), (438, 1330), (395, 1320), (378, 1130)], [(158, 1425), (210, 1350), (245, 1360), (235, 1428)], [(395, 1360), (438, 1370), (520, 1462), (425, 1465)]],
        away=[[(290, 850), (298, 850), (350, 1040), (360, 1150), (375, 1340), (378, 1445), (265, 1445), (265, 1340), (268, 1200), (274, 1050)], [(142, 470), (150, 470), (160, 540), (148, 590), (135, 650), (128, 610), (145, 560)], [(456, 455), (466, 460), (460, 500), (466, 560), (492, 600), (480, 670), (465, 640), (440, 590), (430, 545), (442, 490)],
            [(0, 900), (145, 890), (160, 1150), (195, 1330), (138, 1410), (136, 1445), (260, 1450), (380, 1455), (425, 1494), (545, 1478), (450, 1340), (470, 1100), (465, 900), (900, 900), (900, 1500), (0, 1500)]]),
    'stranger': dict(met=464366, box=(.27, .10, .69, .925), plain=20, tone=[(5, 5, 8), (22, 22, 28), (48, 47, 54), (84, 80, 82), (142, 132, 124)], away=[[(0, 1290), (95, 1290), (110, 1500), (0, 1500)]]),
    'keeper': dict(met=464369, box=(.27, .11, .69, .925), plain=20, tone=[(7, 5, 6), (34, 18, 17), (74, 38, 32), (124, 78, 60), (192, 152, 118)], away=[[(0, 1290), (120, 1290), (125, 1420), (160, 1500), (0, 1500)]]),
    'traveller': dict(met=337918, box=(.18, .06, .86, .98), plain=17, solid=[[(345, 160), (450, 150), (468, 170), (440, 228), (395, 252), (340, 215)], [(270, 266), (390, 290), (470, 278), (420, 235), (390, 245), (365, 262)], [(570, 1330), (600, 1330), (620, 1400), (690, 1458), (690, 1470), (560, 1450)]]),
}


def cut(rgb, r):
    """The figure, from 0 to 1. The background is guessed from the edges, then the picture's own colours decide where the outline is."""
    h, w = rgb.shape[:2]; lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32); x0, y0, x1, y1 = (int(v * k) for v, k in zip(r['box'], (w, h, w, h)))
    out = np.ones((h, w), bool); out[y0:y1, x0:x1] = False; yy, xx = np.mgrid[:h, :w] / np.array([h, w]).reshape(2, 1, 1); terms = np.stack([np.ones_like(xx), xx, yy, xx * yy, xx ** 2, yy ** 2], -1)
    back = np.dstack([terms @ np.linalg.lstsq(terms[out], lab[..., i][out], rcond=None)[0] for i in range(3)]); off = np.sqrt((((lab - back) * [1, 1.6, 1.6]) ** 2).sum(-1)); off = blur(off, 1)
    t = np.full((h, w), cv2.GC_PR_BGD, np.uint8); t[off > r['plain']] = cv2.GC_PR_FGD; t[off > r['plain'] * 3] = cv2.GC_FGD; 
    def mark(polygons, kind):
        m = np.zeros((h, w), np.uint8); [cv2.fillPoly(m, [np.array([[round(x0 + x * (y1 - y0) / 1500), round(y0 + y * (y1 - y0) / 1500)] for x, y in p], np.int32)], 1) for p in polygons]; t[m > 0] = kind; return m > 0
    solid = mark(r.get('solid', []), cv2.GC_FGD); mark(r.get('away', []), cv2.GC_BGD); t[out] = cv2.GC_BGD
    cv2.setRNGSeed(1); cv2.grabCut(rgb[..., ::-1].copy(), t, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK); m = (t == 1) | (t == 3) | solid
    m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3))) > 0; parts, n = label(m); size = np.bincount(parts.ravel()); size[0] = 0; m = (size > size.max() * .02)[parts]
    holes, n = label(~m); size = np.bincount(holes.ravel()); m |= (size < h * w * .0004)[holes] & ~m
    if r.get('white'):  # slivers of a white wall, joined to the outside
        bright = ~m | ((rgb.min(-1) > r['white']) & ~solid); parts, n = label(bright); m &= ~np.isin(parts, np.unique(parts[~m & (parts > 0)])); m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5))) > 0
    return np.clip((blur(m.astype(np.float32), 1.5) - .5) * 1.6 + .32, 0, 1)


def make(name):
    r = RECIPES[name]; im = picture(r['met']); k = 1500 / (im.height * (r['box'][3] - r['box'][1])); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); rgb = np.asarray(im); a = cut(rgb, r); c = rgb.astype(np.float32)
    if r.get('tone'):
        g = c @ np.array([.3, .59, .11], np.float32); lo, hi = np.percentile(g[a > .5], [1, 99.5]); g = np.clip((g - lo) / (hi - lo), 0, 1); stops = np.linspace(0, 1, len(r['tone'])); c = np.dstack([np.interp(g, stops, [t[i] for t in r['tone']]) for i in range(3)])
    inside = blur((a > .98).astype(np.float32), 3) + 1e-6; c = np.where(a[..., None] > .98, c, np.dstack([blur(c[..., i] * (a > .98), 3) / inside for i in range(3)]))  # no background colour along the edge
    ys, xs = np.where(a > .1); p = Image.fromarray(np.dstack([np.clip(c, 0, 255), a * 255]).astype(np.uint8)).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)); p = p.resize((round(p.width * 1400 / p.height), 1400), Image.LANCZOS)
    p.save(FIGURES / f'{name}.webp', quality=84, method=6); small = Image.new('RGB', (180, 320), (38, 32, 46)); q = p.resize((round(p.width * 300 / 1400), 300), Image.LANCZOS); q = q.crop((max(0, (q.width - 180) // 2), 0, min(q.width, (q.width + 180) // 2), 300)); small.paste(q, ((180 - q.width) // 2, 14), q); small.save(FIGURES / f'{name}-small.webp', quality=78, method=6)
    print(name, p.size, (FIGURES / f'{name}.webp').stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    FIGURES.mkdir(exist_ok=True)
    for n in sys.argv[1:] or RECIPES: make(n)
