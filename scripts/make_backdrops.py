"""Make the layered backdrops in engine/backdrops from public domain (CC0) pictures at The Metropolitan Museum of Art.
Only needed to add or change a backdrop, not to use the app:

    uv run --with numpy --with scipy --with pillow --with opencv-python-headless scripts/make_backdrops.py [name ...]

Each backdrop is five files: the picture (.webp), what is behind its near things (-behind), a cut-out of the near things (-cut),
a map (-map: red is how near, green is water, blue is sky) and a small one to choose from (-small).
Positions are on a frame 1000 wide and 562.5 high. How each one moves and is lit is in engine/backdrops.js.
"""
import pathlib, sys, tempfile, urllib.request
import cv2, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter as blur, distance_transform_edt as distance
from scipy.interpolate import RBFInterpolator

W, H, K = 2560, 1440, 2.56
OUT = pathlib.Path(__file__).parent.parent / 'engine/backdrops'
KEEP = pathlib.Path(tempfile.gettempdir()) / 'met-pictures'

# met: object number. crop: left, top, width in the museum's picture. depth: points (x, y, how near from 0 to 1), joined smoothly.
# raised: shapes that stand out from that (points, how near, softness). cut: outlines of near things; edge is how far, in pixels,
# the true edge may be from the outline (0 trusts the outline). below: leaves against a sky are cut where they are darker than this
# (sure, not at all), and never outside the outline lower than this. tone: colours from dark to light, for a drawing without colour.
RECIPES = {
    'coast': dict(met=11130, crop=(62, 420, 3667), edge=26,
        cut=[[(-20, 332), (60, 334), (110, 327), (150, 331), (205, 341), (215, 353), (255, 361), (330, 380), (420, 405), (500, 431), (580, 460), (680, 493), (705, 520), (740, 535), (778, 562), (790, 600), (-20, 600)]],
        depth=[(0, 0, .3), (300, 60, .3), (500, 60, .03), (999, 60, .03), (500, 170, .14), (999, 190, .14), (700, 230, .3), (450, 260, .36), (250, 300, .45), (999, 400, .55), (600, 400, .55), (0, 330, .45), (999, 562, .85), (750, 562, .8), (0, 562, .8)],
        water=[([(0, 0), (330, 0), (370, 90), (330, 150), (400, 150), (560, 185), (800, 175), (830, 130), (870, 190), (1000, 192), (1000, 562), (0, 562)], 10)], sky=[([(420, 0), (1000, 0), (1000, 95), (420, 95)], 14)]),
    'forest': dict(met=437546, crop=(70, 560, 3760), edge=70, lift=1.35, below=(96, 126, 235),
        cut=[[(-20, 230), (45, 215), (65, 100), (110, 35), (230, 40), (290, 110), (325, 140), (310, 210), (420, 240), (415, 310), (345, 320), (290, 330), (262, 420), (330, 430), (385, 490), (385, 600), (-20, 600)],
             [(400, 175), (440, 100), (520, 30), (640, -20), (930, -20), (965, 140), (1020, 165), (1020, 600), (665, 600), (690, 500), (705, 450), (780, 405), (815, 390), (775, 280), (735, 200), (715, 150), (560, 165), (500, 210), (440, 225)]],
        solid=[[(-20, 430), (240, 430), (370, 500), (370, 600), (-20, 600)], [(720, 470), (830, 420), (1020, 330), (1020, 600), (690, 600)], [(735, 90), (770, 90), (790, 240), (880, 380), (830, 390), (760, 250)]],
        depth=[(0, 0, 0), (500, 0, 0), (999, 0, 0), (300, 150, 0), (450, 200, .03), (500, 270, .16), (420, 350, .16), (640, 180, .56), (640, 270, .48), (550, 330, .42), (700, 200, .58), (740, 300, .6), (900, 330, .6), (450, 430, .5), (560, 430, .55), (250, 430, .5), (0, 430, .5), (650, 460, .65), (520, 562, .95), (0, 562, .95), (999, 562, .95)],
        holes=[[(520, 176), (590, 160), (715, 160), (745, 215), (790, 320), (780, 390), (690, 430), (430, 330), (440, 245)]],
        water=[([(385, 482), (560, 478), (690, 492), (660, 562), (330, 562)], 9)], sky=[([(330, 0), (640, 0), (400, 200), (300, 380)], 25), ([(0, 0), (60, 0), (40, 200), (0, 230)], 20)]),
    'mountains': dict(met=10151, crop=(60, 300, 3690), edge=26,
        cut=[[(-20, 228), (75, 228), (125, 270), (200, 285), (225, 318), (290, 325), (312, 365), (342, 372), (345, 434), (-20, 440)], [(406, 428), (404, 368), (432, 350), (468, 352), (474, 318), (490, 330), (495, 352), (560, 356), (597, 385), (601, 430)]],
        depth=[(0, 0, .02), (500, 0, .0), (999, 0, .02), (580, 220, .06), (300, 200, .16), (380, 140, .14), (120, 200, .24), (870, 150, .2), (999, 300, .3), (700, 370, .26), (500, 405, .3), (999, 405, .3), (0, 430, .6), (330, 430, .56), (500, 430, .45), (700, 430, .36), (999, 430, .36), (0, 562, 1), (500, 562, 1), (999, 562, 1)],
        water=[([(0, 440), (345, 434), (405, 430), (600, 430), (765, 410), (1000, 404), (1000, 562), (0, 562)], 5)], sky=[([(0, 0), (830, 0), (790, 120), (560, 130), (480, 95), (300, 75), (0, 130)], 22)]),
    'ruins': dict(met=437472, crop=(1300, 50, 2489), edge=20,
        cut=[[(-20, 418), (100, 420), (150, 415), (150, 360), (133, 318), (165, 300), (160, 275), (185, 235), (225, 212), (222, 180), (168, 172), (170, 160), (212, 122), (212, 100), (235, 70), (290, 65), (325, 95), (330, 112), (370, 118), (385, 102), (440, 100), (445, 82), (560, 62), (580, 90), (640, 85), (675, 95), (680, 72), (770, 62), (780, 75), (800, 72), (805, 50), (890, 35), (945, 45), (950, 60), (975, 40), (1020, 36), (1020, 600), (-20, 600)]],
        holes=[[(440, 440), (446, 350), (465, 325), (497, 318), (500, 335), (497, 400), (475, 405), (455, 440)], [(850, 440), (850, 380), (868, 320), (900, 283), (930, 268), (945, 280), (948, 372), (920, 375), (922, 392), (948, 400), (944, 500), (900, 480), (845, 470)]],
        depth=[(0, 0, 0), (500, 0, 0), (999, 0, 0), (0, 200, 0), (0, 300, .06), (100, 380, .14), (0, 410, .2), (470, 400, .12), (900, 400, .12), (999, 562, .3), (0, 562, .3)],
        water=[], sky=[([(0, 0), (1000, 0), (1000, 40), (560, 60), (330, 100), (160, 160), (120, 280), (0, 290)], 25)]),
    'tavern': dict(met=355165, crop=(110, 560, 3330), edge=0, tone=[(10, 6, 8), (54, 27, 16), (150, 88, 44), (232, 172, 102), (255, 232, 184)],
        cut=[[(620, 552), (640, 540), (672, 528), (680, 505), (670, 485), (690, 474), (718, 462), (740, 420), (752, 405), (735, 392), (738, 370), (758, 358), (783, 364), (790, 385), (782, 402), (815, 418), (832, 455), (828, 500), (845, 512), (842, 548), (825, 552), (820, 600), (620, 600)], [(386, 486), (524, 530), (520, 548), (500, 560), (498, 600), (386, 600)], [(-20, 440), (30, 440), (98, 470), (116, 480), (114, 540), (98, 548), (98, 600), (-20, 600)]],
        depth=[(0, 0, .75), (200, 0, .4), (400, 0, .25), (600, 0, .3), (800, 0, .5), (999, 0, .8), (0, 200, .7), (200, 200, .35), (400, 200, .2), (600, 200, .22), (720, 200, .22), (900, 200, .45), (999, 250, .6), (400, 330, .3), (600, 400, .4), (300, 420, .5), (125, 420, .6), (880, 400, .6), (400, 470, .55), (600, 480, .6), (250, 520, .75), (999, 500, .85), (0, 562, .95), (500, 562, .85), (999, 562, .95)],
        water=[], sky=[]),
    'crypt': dict(met=344911, crop=(130, 240, 3270), edge=0, tone=[(4, 7, 12), (22, 32, 42), (66, 80, 88), (146, 150, 142), (226, 216, 190)], mend=[[(0, 0), (110, 0), (90, 14), (45, 24), (0, 34)], [(960, 0), (1000, 0), (1000, 16), (975, 12)]],
        cut=[[(-20, -20), (80, -20), (98, 60), (92, 180), (105, 230), (110, 480), (104, 600), (-20, 600)], [(105, 268), (185, 262), (212, 290), (204, 480), (235, 512), (240, 600), (90, 600), (92, 495), (108, 470)], [(925, 100), (905, 60), (900, -20), (1020, -20), (1020, 600), (900, 600), (915, 520), (915, 405), (890, 370), (905, 350), (925, 360)]],
        depth=[(0, 0, .8), (200, 0, .6), (350, 60, .6), (420, 0, .5), (560, 0, .55), (700, 20, .45), (850, 20, .55), (999, 0, .8), (700, 130, .3), (700, 220, .15), (600, 300, .16), (715, 400, .08), (840, 300, .25), (860, 450, .3), (580, 420, .22), (480, 200, .45), (445, 380, .6), (445, 520, .65), (300, 330, .25), (260, 480, .25), (345, 520, .22), (150, 330, .6), (80, 200, .7), (960, 300, .7), (715, 562, .3), (550, 562, .45), (860, 562, .45)],
        water=[], sky=[]),
    'city': dict(met=437853, crop=(30, 330, 1895), edge=0, cut=[],
        depth=[(0, 0, .0), (500, 0, 0), (999, 0, .05), (300, 80, 0), (700, 100, 0), (0, 120, .3), (0, 250, .6), (0, 370, .68), (100, 230, .42), (110, 360, .5), (190, 180, .2), (200, 350, .4), (270, 200, .24), (270, 370, .45), (440, 180, .24), (440, 380, .45), (540, 320, .04), (620, 330, .16), (670, 280, .16), (760, 320, .3), (850, 250, .35), (900, 160, .5), (950, 90, .5), (960, 260, .62), (960, 380, .7), (700, 410, .5), (0, 562, 1), (500, 562, 1), (999, 562, 1), (540, 370, .25)],
        water=[([(0, 390), (110, 378), (230, 392), (400, 420), (530, 405), (545, 350), (590, 352), (600, 400), (620, 432), (780, 440), (800, 385), (850, 400), (999, 470), (999, 562), (0, 562)], 6)], sky=[([(0, 0), (1000, 0), (1000, 40), (850, 150), (780, 210), (640, 250), (520, 270), (500, 180), (400, 100), (330, 160), (240, 120), (150, 140), (0, 90)], 25)]),
    'throne': dict(met=405473, crop=(180, 210, 1500), edge=0, tone=[(5, 6, 10), (30, 26, 34), (92, 78, 80), (178, 158, 138), (248, 232, 200)],
        cut=[[(-20, -20), (330, -20), (330, 0), (250, 34), (170, 86), (100, 150), (51, 222), (51, 540), (100, 552), (100, 600), (-20, 600)], [(1020, -20), (670, -20), (670, 0), (750, 34), (830, 86), (900, 152), (956, 228), (956, 552), (900, 556), (900, 600), (1020, 600)]],
        depth=[(500, 0, .75), (300, 50, .75), (700, 50, .75), (120, 180, .75), (890, 180, .75), (500, 100, .35), (300, 160, .35), (700, 160, .35), (240, 220, .3), (770, 220, .3), (500, 230, .2), (300, 300, .2), (700, 300, .2), (150, 400, .5), (860, 400, .5), (60, 400, .7), (950, 400, .7), (400, 420, .25), (610, 420, .25), (300, 500, .45), (710, 500, .45), (500, 552, .5), (100, 562, .75), (900, 562, .75), (500, 600, .8)],
        raised=[([(485, 262), (522, 262), (545, 320), (560, 360), (595, 380), (590, 420), (560, 470), (562, 550), (430, 550), (440, 450), (425, 400), (445, 360), (468, 320)], .42, 8), ([(245, 375), (350, 375), (335, 540), (262, 540)], .42, 8), ([(650, 375), (762, 375), (748, 540), (668, 540)], .42, 8)],
        water=[], sky=[]),
    'palace': dict(met=335795, crop=(45, 795, 3545), edge=0, tone=[(16, 10, 14), (68, 42, 40), (144, 98, 74), (214, 170, 130), (250, 226, 194)],
        cut=[[(-22, -18), (174, -18), (174, -1), (215, 15), (215, 32), (176, 51), (181, 74), (176, 86), (185, 98), (182, 111), (172, 117), (172, 466), (181, 472), (181, 572), (-22, 572)], [(811, -18), (811, 32), (779, 40), (785, 54), (809, 69), (798, 86), (802, 106), (809, 117), (809, 466), (798, 474), (790, 488), (790, 572), (1043, 572), (1043, -18)]],
        depth=[(0, 0, .8), (170, 100, .7), (0, 562, .8), (180, 520, .72), (999, 0, .8), (815, 100, .7), (999, 562, .8), (795, 520, .72), (200, 0, .5), (350, 0, .4), (480, 0, .42), (350, 150, .34), (250, 300, .3), (300, 420, .3), (440, 200, .42), (440, 480, .45), (560, 200, .4), (580, 480, .42), (560, 0, .4), (700, 0, .2), (700, 200, .1), (640, 350, .1), (760, 350, .08), (680, 520, .3), (330, 540, .5), (500, 562, .62), (700, 562, .6)],
        water=[], sky=[]),
}


def shape(points, soft=0, size=(W, H)):
    k = size[0] / 1000; m = Image.new('L', size); [ImageDraw.Draw(m).polygon([(x * k, y * k) for x, y in p], fill=255) for p in points]
    a = np.asarray(m).astype(np.float32) / 255; return blur(a, soft * k) if soft else a


def picture(met):
    KEEP.mkdir(exist_ok=True); f = KEEP / f'{met}.jpg'
    if not f.exists(): urllib.request.urlretrieve(f'https://storage.googleapis.com/gcs-public-data--met/{met}/0.jpg', f)
    return Image.open(f).convert('RGB')


def outline(rgb, r):
    """The near things, from 0 to 1. Near a rough outline, the picture's own colours decide where the edge is."""
    m = shape(r['cut']);
    if r.get('holes'): m = m * (1 - shape(r['holes']))
    if not r['edge']: return blur(m, 1.6)
    if r.get('below'):
        lo, hi, low = r['below']; yy = np.mgrid[:H, :W][0] / K; near = blur((distance(m < .5) < r['edge']).astype(np.float32), 8) * np.clip((low - yy) / 20, 0, 1) * (1 - shape(r['holes'], 3)); g = blur(rgb.astype(np.float32) @ np.array([.3, .59, .11], np.float32), .7)
        return np.maximum(np.clip((hi - g) / (hi - lo), 0, 1) * np.maximum(blur(m, 1.6), near), blur(shape(r['solid']) * m, 2))
    s = (W // 2, H // 2); small = cv2.resize(rgb, s, interpolation=cv2.INTER_AREA); hard = cv2.resize(m, s) > .5; far = distance(hard) + distance(~hard)
    t = np.where(hard, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8); t[hard & (far > r['edge'])] = cv2.GC_FGD; t[~hard & (far > r['edge'])] = cv2.GC_BGD
    if r.get('solid'): t[shape(r['solid'], size=s) > .5] = cv2.GC_FGD
    cv2.setRNGSeed(1); cv2.grabCut(small[..., ::-1].copy(), t, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    p = cv2.resize(((t == 1) | (t == 3)).astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR); guide = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    box = lambda a: cv2.boxFilter(a, -1, (13, 13)); mi, mp = box(guide), box(p); a = (box(guide * p) - mi * mp) / (box(guide * guide) - mi * mi + 1e-4); b = mp - a * mi
    return np.clip((box(a) * guide + box(b) - .5) * 1.5 + .5, 0, 1)


def fill(rgb, hole):
    """Carry the colours around a hole into it, wide ones first, so there is something there when the near things move."""
    s = (W // 2, H // 2); rgb = cv2.resize(rgb, s, interpolation=cv2.INTER_AREA); sure = cv2.erode((cv2.resize(hole, s, interpolation=cv2.INTER_AREA) < .02).astype(np.float32), np.ones((5, 5))); out = None
    for wide in (200, 80, 32, 12, 4):
        k = max(1, wide // 6); t = (s[0] // k, s[1] // k); small = lambda a: cv2.resize(blur(cv2.resize(a, t, interpolation=cv2.INTER_AREA), wide / k, mode='nearest'), s, interpolation=cv2.INTER_LINEAR)
        w = small(sure) + 1e-6; c = np.dstack([small(rgb[..., i] * sure) / w for i in range(3)]); m = np.clip(w * 6, 0, 1)[..., None]; out = c if out is None else out * (1 - m) + c * m
    grain = np.random.default_rng(1).normal(0, 5, rgb.shape[:2]); return np.where(sure[..., None] > 0, rgb, np.clip(out + blur(grain, .8)[..., None] * 1.3, 0, 255))


def make(name):
    r = RECIPES[name]; x, y, w = r['crop']; im = picture(r['met']).crop((x, y, x + w, y + w * 9 // 16)).resize((W, H), Image.LANCZOS); rgb = np.asarray(im).astype(np.float32)
    if r.get('mend'): m = shape(r['mend'], 3)[..., None]; rgb = rgb * (1 - m) + m * 70
    if r.get('lift'): rgb = 255 * (rgb / 255) ** (1 / r['lift'])
    if r.get('tone'):
        g = rgb @ np.array([.3, .59, .11], np.float32); lo, hi = np.percentile(g, [1, 99.5]); g = np.clip((g - lo) / (hi - lo), 0, 1); stops = np.linspace(0, 1, len(r['tone'])); rgb = np.dstack([np.interp(g, stops, [c[i] for c in r['tone']]) for i in range(3)]).astype(np.float32)
    save = lambda a, end, size, q: Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize(size, Image.LANCZOS).save(OUT / f'{name}{end}.webp', quality=q, method=6)
    save(rgb, '', (W, H), 82); save(rgb, '-small', (320, 180), 74)
    if r['cut']: c = outline(np.clip(rgb, 0, 255).astype(np.uint8), r); save(c * 255, '-cut', (W, H), 80); save(fill(rgb, c), '-behind', (1280, 720), 74)
    s = (640, 360); yy, xx = np.mgrid[:s[1], :s[0]] / .64; p = np.array(r['depth'], float); d = RBFInterpolator(p[:, :2] / 1000, p[:, 2], kernel='linear', smoothing=1e-4)(np.stack([xx.ravel(), yy.ravel()], 1) / 1000).reshape(s[1], s[0])
    for points, near, soft in r.get('raised', []): m = shape([points], soft, s); d = d * (1 - m) + near * m
    layer = lambda kind: np.clip(sum((shape([p], soft, s) for p, soft in r[kind]), np.zeros((s[1], s[0]))), 0, 1)
    Image.fromarray((np.clip(np.dstack([blur(d, 5), layer('water'), layer('sky')]), 0, 1) * 255).astype(np.uint8)).save(OUT / f'{name}-map.webp', lossless=True, method=6)
    print(name, sum(f.stat().st_size for f in OUT.glob(f'{name}*.webp')) // 1024, 'KB')


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    for n in sys.argv[1:] or RECIPES: make(n)
