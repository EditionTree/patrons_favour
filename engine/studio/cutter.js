// The slow sums behind the character page, away from the page itself so it never freezes.
import { bounds, find, lift, outline, pierce } from '/engine/cutout.js';
let big, W, H, small, w, h, found;
const part = (px, W, [a, b, c, d]) => { const out = new Uint8ClampedArray((c - a) * (d - b) * 4); for (let y = b; y < d; y++) out.set(px.subarray((y * W + a) * 4, (y * W + c) * 4), (y - b) * (c - a) * 4); return out; };
const work = {
  open(m) { ({ big, W, H, small, w, h } = m); found = null; return {}; },
  /** Find whoever is in the box. */
  find({ box }) { found = find(small, w, h, box); return {}; },
  /** Cut them out, with every stroke so far. Only the part of the picture they are in is worked on. */
  cut({ strokes }) {
    const u = outline(found, strokes); let a = w, b = h, c = -1, d = -1; for (let i = 0; i < w * h; i++) if (u[i] > .02) { const x = i % w, y = Math.floor(i / w); a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } if (c < 0) return { empty: true };
    a = Math.max(0, a - 6); b = Math.max(0, b - 6); c = Math.min(w, c + 7); d = Math.min(h, d + 7); const uw = c - a, uh = d - b, sub = new Float32Array(uw * uh); for (let y = 0; y < uh; y++) sub.set(u.subarray((b + y) * w + a, (b + y) * w + c), y * uw);
    const box = [a / w * W, b / h * H, c / w * W, d / h * H].map(Math.round), pw = box[2] - box[0], ph = box[3] - box[1], px = lift(part(big, W, box), pw, ph, sub, uw, uh), all = bounds(px, pw, ph); if (!all || all[2] - all[0] < 12 || all[3] - all[1] < 12) return { empty: true };
    return { px, w: pw, h: ph, x: box[0], y: box[1], all: all.map((v, i) => v + box[i % 2]) };
  },
  pierce({ px, w, h, cuts }) { return { px: pierce(px, w, h, cuts) }; },
};
self.onmessage = ({ data }) => { let r; try { r = work[data.does](data); } catch (e) { r = { failed: e.message }; } self.postMessage({ id: data.id, ...r }, r.px ? [r.px.buffer] : []); };
