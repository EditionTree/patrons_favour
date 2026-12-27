// Puts drawn effects on the canvas. What they hold is checked in drawing.js first, and one with a mistake in it isn't drawn.
import { W, H, TALL, g, canvas, floorShade, LOOK } from './draw.js';
import { open, placed, shaped, specks, times } from './drawing.js';

const still = new WeakMap(), pads = [];
function trace(curves) { const p = new Path2D(); for (const [k, ...a] of curves) if (k === 'M') p.moveTo(...a); else if (k === 'C') p.bezierCurveTo(...a); else p.closePath(); return p; }
/** A layer's path. One that never changes shape is made once. */
const pathOf = (l, v) => l.to ? trace(shaped(l, v.shape)) : still.get(l) ?? (still.set(l, trace(l.curves)), still.get(l));
/** Fill a path with one colour, or a blend. One that goes from the middle out follows the shape of the layer, so an oval of light fades evenly to its edge. */
function fill(x, l, p) {
  const c = l.fill; if (c.length === 1) { x.fillStyle = c[0]; x.fill(p, 'evenodd'); return; } const [a, b, r, d] = l.box, w = Math.max(1, (r - a) / 2), h = Math.max(1, (d - b) / 2), out = l.way === 'out', q = out ? x.createRadialGradient(0, 0, 0, 0, 0, 1) : l.way === 'across' ? x.createLinearGradient(a, 0, r, 0) : x.createLinearGradient(0, b, 0, d);
  c.forEach((k, i) => q.addColorStop(i / (c.length - 1), k)); x.fillStyle = q; if (!out) { x.fill(p, 'evenodd'); return; } x.save(); x.clip(p, 'evenodd'); x.translate((a + r) / 2, (b + d) / 2); x.scale(w, h); x.fillRect(-9, -9, 18, 18); x.restore();
}
/** One layer, sharp, with all its copies. */
function layer(x, l, t, D) {
  x.save(); x.lineJoin = x.lineCap = 'round'; x.lineWidth = l.line ?? 4;
  for (let i = 0; i < l.copies; i++) {
    const { m, v, solid } = placed(l, t, D, i, LOOK.calm); if (solid <= .002) continue; x.save();
    if (l.mask) { const q = placed(l.mask, t, D, l.mask.copies > i ? i : 0, LOOK.calm), was = x.getTransform(); if (q.solid <= .002) { x.restore(); continue; } x.transform(...q.m); x.clip(pathOf(l.mask, q.v), 'evenodd'); x.setTransform(was); }
    x.transform(...m); x.globalAlpha = solid;
    if (l.specks) { const [dx, dy] = l.specks.drift ?? [0, 0], fast = Math.hypot(dx, dy) > 250; for (const [px, py, r, a, c] of specks(l, t)) { if (a <= .01) continue; x.globalAlpha = solid * a; x.beginPath(); if (fast) { x.strokeStyle = l.fill[c]; x.lineWidth = r * 1.4; x.moveTo(px, py); x.lineTo(px - dx * .035, py - dy * .035); x.stroke(); } else { x.fillStyle = l.fill[c]; x.arc(px, py, r, 0, 7); x.fill(); } } }
    else { const p = pathOf(l, v); if (l.fill) fill(x, l, p); if (l.stroke && v.draw > 0) { if (v.draw < 1) x.setLineDash([l.long * v.draw, l.long * 2]); x.strokeStyle = l.stroke; x.stroke(p); } }
    x.restore();
  }
  x.restore();
}
/** The part of the frame a layer covers, with room for its soft edge, or null if none of it shows: [left, top, width, height]. */
function area(l, t, D, base, soft) {
  const b = [Infinity, Infinity, -Infinity, -Infinity], [x0, y0, x1, y1] = l.box, edge = Math.max(l.stroke ? (l.line ?? 4) : 0, (l.specks?.size ?? 0) * 3) + 100 * (l.specks ? 1 : 0), boxes = [[x0, y0, x1, y1], ...(l.toBox ? [l.toBox] : [])];
  for (let i = 0; i < l.copies; i++) { const { m, solid } = placed(l, t, D, i, LOOK.calm); if (solid <= .002) continue; const n = times(base, m); for (const [a, c, d, e] of boxes) for (const [x, y] of [[a - edge, c - edge], [d + edge, c - edge], [a - edge, e + edge], [d + edge, e + edge]]) { const X = n[0] * x + n[2] * y + n[4], Y = n[1] * x + n[3] * y + n[5]; b[0] = Math.min(b[0], X); b[1] = Math.min(b[1], Y); b[2] = Math.max(b[2], X); b[3] = Math.max(b[3], Y); } }
  // What is just outside the frame still spills light into it.
  const far = soft * 3, x = Math.floor(Math.max(-far, b[0] - far)), y = Math.floor(Math.max(-far, b[1] - far)), w = Math.ceil(Math.min(W + far, b[2] + far)) - x, h = Math.ceil(Math.min(H + far, b[3] + far)) - y; return w > 0 && h > 0 ? [x, y, w, h] : null;
}
function pad(n, w, h) { const c = pads[n] ??= canvas(16, 16), x = c.getContext('2d'); if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); } x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.filter = 'none'; x.clearRect(0, 0, w + 2, h + 2); return [c, x]; }
/** Draw a layer softened by each of these amounts. It is drawn small, softened and enlarged, only where it is, which is many times quicker and looks the same. */
function softly(l, t, D, base, amounts) {
  const [rx, ry, rw, rh] = area(l, t, D, base, amounts[0]) ?? []; if (!rw) return; const least = Math.min(...amounts), k = least >= 8 ? .25 : least >= 3 ? .5 : 1, w = Math.ceil(rw * k), h = Math.ceil(rh * k);
  const [c, x] = pad(0, w, h); x.setTransform(k, 0, 0, k, -rx * k, -ry * k); x.save(); x.transform(...base); layer(x, l, t, D); x.restore(); g.imageSmoothingQuality = 'medium';
  for (const b of amounts) { const [c2, y] = pad(1, w, h); if (b) y.filter = `blur(${b * k}px)`; y.drawImage(c, 0, 0, w, h, 0, 0, w, h); y.filter = 'none'; g.drawImage(c2, 0, 0, w, h, rx, ry, w / k, h / k); }
}
/** Effects are drawn for a wide frame. On a tall one, a layer that filled the wide frame fills this one, and everything else is moved and sized to fit, all together. */
const wash = (l) => !l.stroke && !l.with && !l.mask && l.box[2] - l.box[0] >= 1700 && l.box[3] - l.box[1] >= 400 && l.copies === 1;
function fitted(d, layers) {
  const k = d.size ?? 1, dx = d.x ?? 0, dy = d.y ?? 0; if (!TALL) { const b = [k, 0, 0, k, W / 2 * (1 - k) + dx, H / 2 * (1 - k) + dy]; return () => b; }
  const main = layers.filter((l) => !wash(l) && !(l.blend === 'light' && l.fill && !l.stroke)), of = main.length ? main : layers, b = of.reduce((a, { box: q }) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[2]), Math.max(a[3], q[3])], [1920, 1080, 0, 0]);
  const half = Math.max(200, Math.min(960, Math.max(960 - b[0], b[2] - 960))), down = b[1] < -10, up = !down && b[3] > 1090, s = Math.max(down ? 1.1 : .68, Math.min(1.25, W * .47 / half)), n = s * k, focus = [n, 0, 0, n, W / 2 - 960 * n + dx * W / 1920, down ? 540 * (s - n) + dy : up ? H - 1080 * n + dy : H * .37 - 400 * n + dy];
  const whole = [W / 1920, 0, 0, H / 1080, 0, 0], big = Math.max(W / 1920, H / 1080), specked = [big, 0, 0, big, W / 2 - 960 * big, 0]; return (l) => wash(l) ? l.specks ? specked : whole : focus;
}
const BLEND = { light: 'screen', shade: 'multiply' }, BARE = ['page', 'ink', 'shards', 'title', 'eyes'];
export function drawDrawings(s, u) {
  let any = false;
  for (const d of Array.isArray(s.drawings) ? s.drawings : []) {
    const { layers } = open(d), k = d.size ?? 1; if (!layers.length) continue; any = true; const place = fitted(d, layers);
    for (const l of layers) {
      const base = place(l);
      const soft = (l.blur ?? 0) * k, glow = (l.glow ?? 0) * k, strength = d.strength ?? 1; g.save(); g.globalAlpha = strength;
      if (glow) { g.globalCompositeOperation = 'screen'; softly(l, u, s.seconds, base, glow > 12 ? [glow, glow / 3] : [glow]); }
      g.globalCompositeOperation = BLEND[l.blend] ?? 'source-over';
      if (soft || strength < 1) softly(l, u, s.seconds, base, [soft]); else { g.transform(...base); layer(g, l, u, s.seconds); }
      g.restore();
    }
  }
  if (any && s.captions?.length && !BARE.includes(s.effect)) floorShade(.6, 700); // so words stay readable over whatever was drawn
}
