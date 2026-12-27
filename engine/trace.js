// Turns a picture into an ink drawing, and works out when the pen reaches each part of it. Plain arithmetic, so it can be tested without a browser.
/** The looks that can begin as an ink drawing: the ones with a picture to draw. */
export const INKY = ['backdrop', 'room', 'float', 'flow'];
/** Ways a scene can begin. */
export const BEGINS = { shown: { label: 'Already there' }, ink: { label: 'Drawn in ink, then coloured' } };
/** Whether a scene begins as a drawing. */
export const inked = (s) => s.begins === 'ink' && INKY.includes(s.effect) && s.inkFor > 0;
/** The parts of the drawing, as shares of its time: the pen, the colour, and the picture coming alive. */
export const PARTS = { pen: [.05, .48], colour: [.38, .72], alive: [.7, 1] };
/** The middle of the picture's slow start. Until it begins to move, the picture is held as it will be then, so afterwards every clock agrees. */
export const heldAt = (s) => inked(s) ? s.inkFor * (PARTS.alive[0] + 1) / 2 : 0;
/** What time it is inside the picture, u seconds into the scene. It stands still while it is drawn, then gathers speed. */
export function pictureTime(s, u) {
  if (!inked(s) || u >= s.inkFor) return u; const a = s.inkFor * PARTS.alive[0], T = s.inkFor - a, x = Math.max(0, (u - a) / T); return heldAt(s) + T * (x ** 3 - x ** 4 / 2);
}

/** Soften a picture of single numbers: three quick averages are as good as a true blur. */
export function soften(src, w, h, sigma) {
  let a = Float32Array.from(src), b = new Float32Array(a.length); const n = 3, ideal = Math.sqrt(12 * sigma * sigma / n + 1); let low = Math.floor(ideal); if (low % 2 === 0) low--; low = Math.max(1, low); const m = Math.round((12 * sigma * sigma - n * low * low - 4 * n * low - 3 * n) / (-4 * low - 4));
  const pass = (from, to, len, lines, step, jump, r) => { const k = 1 / (2 * r + 1); for (let l = 0; l < lines; l++) { const o = l * jump, end = o + (len - 1) * step; let sum = from[o] * (r + 1); for (let i = 1; i <= r; i++) sum += from[Math.min(end, o + i * step)]; for (let i = 0; i < len; i++) { to[o + i * step] = sum * k; sum += from[Math.min(end, o + (i + r + 1) * step)] - from[Math.max(o, o + (i - r) * step)]; } } };
  for (let i = 0; i < n; i++) { const r = ((i < m ? low : low + 2) - 1) / 2; pass(a, b, w, h, 1, w, r); pass(b, a, h, w, w, 1, r); } return a;
}
const any = (seed) => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/**
 * Draw a picture in ink. px is its colours, four bytes a pixel, w by h. unit is how many pixels make 1/1920 of a wide frame, so lines are as thick at any size.
 * Returns pixels where red is how dark the ink is and green is when the pen gets there, from 0 at the start to 255 at the end.
 */
export function trace(px, w, h, unit = 1) {
  const n = w * h, light = new Float32Array(n); for (let i = 0; i < n; i++) light[i] = (px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11) / 255;
  // Even out dark and bright parts, so a crypt has as many lines as a snowy hill.
  const mean = soften(light, w, h, 60 * unit), sq = light.map((v, i) => (v - mean[i]) ** 2), spread = soften(sq, w, h, 60 * unit), even = light.map((v, i) => Math.min(1, Math.max(0, .55 + (v - mean[i]) / (Math.sqrt(spread[i]) + .025) * .2)));
  const edge = (size, sharp, cut, hard) => { const a = soften(even, w, h, size * unit), b = soften(even, w, h, size * 1.6 * unit); return a.map((v, i) => { const d = (1 + sharp) * v - sharp * b[i]; return d >= cut ? 0 : Math.min(1, Math.tanh(hard * (cut - d))); }); };
  const fine = edge(1.1, 14, .34, 3.2), bold = edge(2.2, 18, .24, 3), line = fine.map((v, i) => Math.max(v * .8, bold[i]));
  // The drawing thins out towards the edges of the paper.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const f = Math.min(1, Math.max(0, 3 * (1 - Math.hypot((x / w - .5) / .56, (y / h - .5) / .55) ** 6))); line[y * w + x] *= f; }
  // Clear skies and still water stay as bare paper, but only beside the rest of this picture, so a dark one keeps its lines.
  const rough = spread.map(Math.sqrt), usual = Float32Array.from(rough).sort()[n * .6 | 0] || 1; for (let i = 0; i < n; i++) line[i] *= Math.min(1, Math.max(0, (rough[i] / usual - .3) / .35));
  // Leave out specks.
  const seen = new Uint8Array(n), stack = new Int32Array(n), least = 30 * unit * unit, R = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1], near = (i, d) => { const j = i + d; return j >= 0 && j < n && Math.abs(j % w - i % w) <= 1 ? j : -1; };
  for (let i = 0; i < n; i++) { if (seen[i] || line[i] < .3) continue; let top = 0, end = 1; stack[0] = i; seen[i] = 1; while (top < end) { const p = stack[top++]; for (const d of R) { const j = near(p, d); if (j >= 0 && !seen[j] && line[j] >= .3) { seen[j] = 1; stack[end++] = j; } } } if (end < least * (rough[i] < usual * .9 ? 5 : 1)) for (let k = 0; k < end; k++) line[stack[k]] = 0; }
  // Many pens start one after another, working outwards, and each follows its lines.
  const LEVELS = 256, when = new Float32Array(n).fill(Infinity), rows = Array.from({ length: LEVELS + 1 }, () => []), r = any(7), cell = Math.max(4, Math.round(46 * unit)), cx = w * .55, cy = h * .42, far = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));
  for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) { let best = -1, dark = .45; for (let yy = y; yy < Math.min(h, y + cell); yy += 2) for (let xx = x; xx < Math.min(w, x + cell); xx += 2) { const v = line[yy * w + xx] * (.6 + .4 * r()); if (v > dark) { dark = v; best = yy * w + xx; } } if (best >= 0) { const t = Math.max(0, Math.hypot(best % w - cx, (best / w | 0) - cy) / far * 205 + (r() - .5) * 44); when[best] = t; rows[t | 0].push(best); } }
  const pace = .55 / unit; // how much of the time it takes to draw one pixel
  for (let t = 0; t <= LEVELS; t++) for (let k = 0; k < rows[t].length; k++) { const p = rows[t][k]; if ((when[p] | 0) !== t) continue; for (let q = 0; q < 8; q++) { const j = near(p, R[q]); if (j < 0) continue; const at = Math.fround(when[p] + pace * (q > 3 ? 1.41 : 1) * (line[j] > .15 ? 1 : 7)); if (at < when[j]) { when[j] = at; if (at < LEVELS) rows[at | 0].push(j); } } }
  const out = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { out[i * 4] = line[i] * 255; out[i * 4 + 1] = Math.min(255, when[i]); out[i * 4 + 3] = 255; } return out;
}
