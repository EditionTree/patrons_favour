// Shared drawing helpers. Everything is a pure function of time, so any frame can be drawn on its own.
import { frameOf } from './frames.js';
import { FONTS, STYLES } from './styles.js';
/** The frame is wide for a trailer, or tall for a phone or a poster. SHARP is how many pixels each unit gets. */
export const { W, H, sharp: SHARP } = frameOf(...['frame', 'quality'].map((k) => new URLSearchParams(location.search).get(k))), TALL = H > W;
/** A place on the wide frame, moved to the matching place on this one. */
export const X = (x) => x / 1920 * W, Y = (y) => y / 1080 * H;
export const cv = document.getElementById('c'); cv.width = Math.round(W * SHARP); cv.height = Math.round(H * SHARP);
export const g = cv.getContext('2d');
export const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lin = (t, a, b) => cl((t - a) / (b - a));
export const ss = (t, a, b) => { const x = lin(t, a, b); return x * x * (3 - 2 * x); };
export const mix = (a, b, k) => a + (b - a) * k;
const BASE = { ink: '#2a1608', bone: '#eadcb8', gold: '#f6e3b4', brass: '#d9b878', cold: '#dfe7f5', dim: '#a99a7d' };
export const COLOURS = { ...BASE }, LOOK = {};
/** Use a storyboard's colours, lettering and paper. */
export function setLook(board) { const s = STYLES[board.style] ?? STYLES.mysterious; Object.assign(COLOURS, BASE, s.colours); LOOK.calm = board.calm === true; LOOK.paper = s.paper; LOOK.motes = s.motes; LOOK.font = FONTS[board.font ?? s.font] ?? FONTS.fell; }
setLook({});
/** A canvas font: kind is body or caps. */
export const type = (size, kind = 'body', italic = false) => `${italic && LOOK.font.italic ? 'italic ' : ''}${size * LOOK.font.scale}px ${LOOK.font[kind]}`;

export const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f?.(c.getContext('2d'), w, h); return c; };
export function noiseTile(seed, s = 256) {
  return canvas(s, s, (x) => { const d = x.createImageData(s, s), r = rng(seed); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = r() * 255; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); });
}
/** Smooth 1D noise, 0 to 1. */
export function wander(x, seed) {
  const f = (i) => { const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };
  const i = Math.floor(x), k = x - i; return mix(f(i), f(i + 1), k * k * (3 - 2 * k));
}
/** Candle brightness, around 1. With flashing reduced, it only breathes. */
export const flicker = (t, s) => LOOK.calm ? .84 + .2 * wander(t * .8, s) : .74 + .34 * wander(t * 3.1, s) + .22 * wander(t * 9.7, s + 9) - .3 * Math.pow(wander(t * 1.3, s + 20), 6);

export function cover(img, s = 1, x = 0, y = 0) { const k = Math.max(W / img.width, H / img.height) * s, w = img.width * k, h = img.height * k; g.drawImage(img, (W - w) / 2 + x, (H - h) / 2 + y, w, h); }
export function wash(k, c = '#000') { if (k > 0) { g.save(); g.globalAlpha = cl(k); g.fillStyle = c; g.fillRect(0, 0, W, H); g.restore(); } }
export function floorShade(a = .9, y = 640) { y = TALL ? H * .46 : y; const s = g.createLinearGradient(0, y, 0, TALL ? H * .84 : 1000); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(1, `rgba(0,0,0,${a})`); g.fillStyle = s; g.fillRect(0, y, W, H - y); }
export function motes(t, n, col, speed = 1, seed = 9, a = 1) {
  const r = rng(seed); g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) { const x0 = r() * W, y0 = r() * H, z = .4 + r() * 1.6, p = r() * 6.28, v = r(); const x = (x0 + Math.sin(t * .3 * speed + p) * 40 * z + W) % W, y = ((y0 - t * speed * 14 * z) % H + H) % H; g.globalAlpha = a * (.15 + .5 * v) * (.6 + .4 * Math.sin(t * speed * 1.3 + p)); g.fillStyle = col; g.beginPath(); g.arc(x, y, z * 1.4, 0, 7); g.fill(); }
  g.restore();
}

let clouds;
/** Mist rolling across the whole frame. k is how thick, from 0 to 1, where 1 hides everything. t is seconds from the moment it is thickest. */
export function fog(t, k, tint = [.50, .62, .74]) {
  if (k <= 0) return; const rgb = (m) => tint.map((v) => Math.min(255, v * 255 * m) | 0);
  clouds ??= [51, 52].map((seed) => canvas(1400, 700, (x, w, h) => {
    x.imageSmoothingQuality = 'high'; x.filter = 'blur(26px)'; [[4, 1], [7, .5], [13, .3]].forEach(([size, a], i) => { x.globalAlpha = a; x.drawImage(noiseTile(seed + i * 9, 64), 0, 0, size, size, -60, -60, w + 120, h + 120); });
    const d = x.getImageData(0, 0, w, h), p = d.data; for (let i = 0; i < p.length; i += 4) { const X = (i / 4) % w, edge = Math.min(1, X / 200, (w - X) / 200); p[i + 3] = ss(p[i], 80, 190) * 255 * edge; p[i] = p[i + 1] = p[i + 2] = 255; } x.putImageData(d, 0, 0);
  }));
  g.save(); g.globalAlpha = ss(k, .25, 1); g.fillStyle = `rgb(${rgb(.3)})`; g.fillRect(0, 0, W, H);
  const puff = once2(`${tint}`, () => clouds.map((c) => canvas(c.width, c.height, (x, w, h) => { x.drawImage(c, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = `rgb(${rgb(.52)})`; x.fillRect(0, 0, w, h); })));
  g.globalAlpha = ss(k, 0, .7) * .85; g.drawImage(puff[0], -700 + t * 330, -200, 3300, H + 420); g.globalAlpha *= .8; g.drawImage(puff[1], -600 - t * 230, -120, 3200, H + 320); g.restore();
}
const made = new Map(), once2 = (key, f) => { if (!made.has(key)) made.set(key, f()); return made.get(key); };

let parchment, vignette, grain;
export function parchmentBg(t, warm = 1) {
  parchment ??= canvas(W + 200, H + 120, (x, w, h) => {
    x.fillStyle = '#c79d63'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high';
    [[8, .22], [24, .16], [70, .10], [300, .07]].forEach(([n, a], k) => { const q = noiseTile(7 + k, Math.max(8, n)); x.globalAlpha = a; x.globalCompositeOperation = k % 2 ? 'overlay' : 'soft-light'; x.drawImage(q, 0, 0, n, n * .6, 0, 0, w, h); });
    x.globalCompositeOperation = 'multiply'; x.globalAlpha = .1; x.fillStyle = x.createPattern(noiseTile(3), 'repeat'); x.fillRect(0, 0, w, h); x.globalAlpha = 1;
    const q = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .35, w / 2, h / 2, Math.max(w, h) * .62); q.addColorStop(0, 'rgba(120,70,20,0)'); q.addColorStop(.7, 'rgba(80,42,12,.5)'); q.addColorStop(1, 'rgba(30,14,4,.95)'); x.fillStyle = q; x.fillRect(0, 0, w, h);
  });
  const f = (.74 + .035 * Math.sin(t * 6.1) + .025 * Math.sin(t * 10.7) + .02 * Math.sin(t * 2.3)) * warm;
  g.drawImage(parchment, -100 + Math.sin(t * .1) * 10, -60); g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${255 * f},${232 * f},${200 * f})`; g.fillRect(0, 0, W, H); if (LOOK.paper) { const m = Math.max(1, ...LOOK.paper); if (m > 1) { g.globalCompositeOperation = 'color-dodge'; g.fillStyle = `rgb(${LOOK.paper.map((v) => Math.max(0, v - 1) * 255 | 0)})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'multiply'; } g.fillStyle = `rgb(${LOOK.paper.map((v) => Math.min(1, v) * 255 | 0)})`; g.fillRect(0, 0, W, H); } g.restore();
}
/** Candlelight pooled on a page, dark at the edges. */
export function lightPool(t, x = 850, y = 530, sx = 1.5) {
  if (TALL) { x = W / 2; y = H * .47; sx = 1; }
  g.save(); g.translate(x, y); g.scale(sx, TALL ? 1.5 : 1); g.translate(-x, -y);
  const f = 1 + .03 * Math.sin(t * 6.1) + .02 * Math.sin(t * 10.7), q = g.createRadialGradient(x, y, 330, x, y, 960 * f); q.addColorStop(0, 'rgba(10,4,1,0)'); q.addColorStop(.55, 'rgba(10,4,1,.5)'); q.addColorStop(1, 'rgba(6,2,0,.96)'); g.fillStyle = q; g.fillRect(-2000, -500, 6000, 2100); g.restore();
}
/** Vignette and film grain over every scene. dark is how strong the vignette is. */
/** Draw something that moves fast. In a film it is drawn times over in the moment one frame lasts, so that it blurs as a filmed thing does and doesn't flicker. draw(u) must cover the whole frame. */
let trail; export function filmed(u, times, draw) {
  if (!LOOK.film || times < 2) return draw(u); trail ??= canvas(cv.width, cv.height); const x = trail.getContext('2d'); x.globalCompositeOperation = 'copy';
  for (let i = 0; i < times; i++) { draw(u + ((i + .5) / times - .5) / 60); x.globalAlpha = 1 / (i + 1); x.drawImage(cv, 0, 0); x.globalCompositeOperation = 'source-over'; }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(trail, 0, 0); g.restore();
}
export function finish(t, dark = 1) {
  vignette ??= canvas(W, H, (x) => { const q = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .42, W / 2, H / 2, Math.max(W, H) * .62); q.addColorStop(0, 'transparent'); q.addColorStop(1, 'rgba(0,0,0,.72)'); x.fillStyle = q; x.fillRect(0, 0, W, H); });
  grain ??= Array.from({ length: 6 }, (_, i) => noiseTile(100 + i));
  g.save(); g.globalAlpha = dark; g.drawImage(vignette, 0, 0); g.globalCompositeOperation = 'overlay'; g.globalAlpha = .075; const n = Math.floor(t * 30 + 1e-6); g.fillStyle = g.createPattern(grain[n % 6], 'repeat'); g.translate((n * 37) % 256 - 256, (n * 91) % 256 - 256); g.fillRect(0, 0, W + 512, H + 512); g.restore();
}

/** Break words into rows that fit, at "\n" and wherever a row gets too long. */
const rowsIn = (text, room) => text.split('\n').flatMap((r) => r.split(' ').reduce((a, w) => { const j = a.at(-1) + ' ' + w; if (a.at(-1) && g.measureText(j).width > room) a.push(w); else a[a.length - 1] = a.at(-1) ? j : w; return a; }, ['']));
/** The same, with rows of about equal length, so no word is left on its own. */
export function evenly(text, room) { const n = rowsIn(text, room).length; if (n < 2) return rowsIn(text, room); let a = room / 2, b = room; for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (rowsIn(text, m).length > n) a = m; else b = m; } return rowsIn(text, b); }
/** Where words sit on a tall frame, as shares of its height: where a block ends (low), is centred (centre, page) or begins (high). They keep clear of the buttons a phone app puts at the bottom. */
const BANDS = { low: .8, centre: .5, page: .68, high: .17 }, LEAD = 1.28;
/**
 * Lay out a scene's words on a tall frame, where the places chosen for a wide one don't fit. Lines shown one after another
 * share a place; lines on screen together are stacked. Returns each caption with its rows and position worked out.
 */
export function stacked(list, base, end, band) {
  const all = list.map((c) => { const o = { size: 80, italic: false, spacing: 0, ...base, ...c }, size = Math.min(o.size, 104), room = W - 130; g.save(); g.letterSpacing = o.spacing + 'px'; g.font = type(size, o.caps ? 'caps' : 'body', o.italic); const rows = evenly(o.text.replace(/\n/g, ' '), room); g.restore(); return { c, size, rows, tall: rows.length * size * LEAD, name: Boolean(c.silent && c.caps) }; });
  const said = all.filter((x) => !x.name), names = all.filter((x) => x.name), until = (c) => c.until ?? end, meet = said.some((a, i) => said.some((b, j) => j > i && a.c.at < until(b.c) - .3 && b.c.at < until(a.c) - .3));
  if (meet) said.sort((a, b) => (a.c.y ?? 0) - (b.c.y ?? 0) || a.c.at - b.c.at); const sum = said.reduce((n, x) => n + x.tall, 0), most = meet ? sum : Math.max(0, ...said.map((x) => x.tall)), above = names.reduce((n, x) => n + x.tall + 26, 0), limit = H * (band === 'centre' ? .7 : .5), k = Math.min(1, limit / Math.max(1, most + above));
  const top = (tall) => band === 'high' ? H * BANDS.high : H * BANDS[band] - tall * k / (band === 'low' ? 1 : 2); let y = top(most), first = y;
  for (const x of said) { x.y = meet ? y : top(x.tall); y += x.tall * k; first = Math.min(first, x.y); } let up = first; for (const x of [...names].reverse()) { up -= (x.tall + 26) * k; x.y = up; }
  return all.map((x) => ({ ...x.c, text: x.rows.join('\n'), size: x.size * k, x: W / 2, y: x.y + x.size * k * .95, place: 'centre' }));
}
const PLACES = { low: [W / 2, Y(850), 'center'], centre: [W / 2, Y(510), 'center'], high: [W / 2, Y(330), 'center'], left: [130, 500, 'left'], right: [1010, 500, 'left'] };
/** Words appear in turn, then stay still. "\n" starts a new line, and long lines wrap. */
export function caption(c, u, end, base = {}) {
  const o = { place: 'low', size: 80, italic: false, colour: 'bone', pace: .34, fade: .8, shadow: 26, spacing: 0, ...base, ...c };
  if (u < o.at) return;
  const [px, py, align] = PLACES[o.place] ?? PLACES.low, x0 = o.x ?? px, y0 = o.y ?? py, room = align === 'center' ? W - (TALL ? 120 : 200) : Math.min(W - x0 - 90, o.width ?? W);
  // When the next scene blends in, the words go first, so two sets never overlap.
  const until = o.until ?? (LOOK.off ? end : end + 9), gone = 1 - ss(u, until - (o.until ? .6 : LOOK.off || .6), until);
  g.save(); g.letterSpacing = o.spacing + 'px'; g.textBaseline = 'alphabetic'; g.fillStyle = COLOURS[o.colour] ?? o.colour;
  const font = (s) => type(s, o.caps ? 'caps' : 'body', o.italic); g.font = font(o.size);
  const rows = rowsIn(o.text, room);
  const size = o.size * Math.min(1, room / Math.max(...rows.map((r) => g.measureText(r).width))); g.font = font(size);
  let n = 0;
  rows.forEach((row, ri) => {
    const words = row.split(' '), sp = g.measureText(' ').width, w = words.map((q) => g.measureText(q).width), total = w.reduce((a, b) => a + b, 0) + sp * (words.length - 1);
    let cx = align === 'center' ? x0 - total / 2 : x0;
    words.forEach((q, i) => {
      const t0 = o.at + n++ * o.pace + ri * .35, k = ss(u, t0, t0 + o.fade);
      if (k > 0) { g.globalAlpha = k * gone; g.filter = k < 1 ? `blur(${((1 - k) * 7).toFixed(2)}px)` : 'none'; if (o.shadow) { g.shadowColor = '#000'; g.shadowBlur = o.shadow; } g.fillText(q, cx, y0 + ri * size * 1.28); }
      cx += w[i] + sp;
    });
  });
  g.restore();
}
