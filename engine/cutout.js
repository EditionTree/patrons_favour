// Cuts a person or creature out of a picture, on this computer, with no AI. Plain arithmetic, shared by the Studio and the tests.
// It learns the colours outside a box and inside it, then finds the outline that parts them best, along the edges in the picture. A few strokes of a brush put it right where it guessed wrong.
const { min, max, sqrt, exp, log, round, ceil, floor } = Math, cl = (x) => min(1, max(0, x));
/** The longest side of the small copy the outline is found on. Its edge is then sharpened on the big one. */
export const WORK = 440;
/** Colours measured the way eyes compare them. */
function lab(px) {
  const n = px.length / 4, out = new Float32Array(n * 3), lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= .04045 ? i / 3294.6 : ((i / 255 + .055) / 1.055) ** 2.4)), f = (t) => (t > .008856 ? Math.cbrt(t) : 7.787 * t + .1379);
  for (let i = 0; i < n; i++) { const r = lin[px[i * 4]], g = lin[px[i * 4 + 1]], b = lin[px[i * 4 + 2]], x = f((.4124 * r + .3576 * g + .1805 * b) / .9505), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089); out[i * 3] = 116 * y - 16; out[i * 3 + 1] = 500 * (x - y); out[i * 3 + 2] = 200 * (y - z); }
  return out;
}
/** Sort some colours into a few kinds: the middle, spread and share of each. Always the same for the same colours. */
function kinds(c, who, K) {
  const step = max(1, floor(who.length / 6000)), s = []; for (let i = 0; i < who.length; i += step) s.push(who[i]); if (s.length < 20) return null;
  const at = (i, q) => c[i * 3 + q], mids = [[0, 1, 2].map((q) => s.reduce((n, i) => n + at(i, q), 0) / s.length)], near = new Float32Array(s.length).fill(1e9);
  while (mids.length < K) { const m = mids.at(-1); let far = 0, best = 0; s.forEach((i, j) => { const d = (at(i, 0) - m[0]) ** 2 + (at(i, 1) - m[1]) ** 2 + (at(i, 2) - m[2]) ** 2; near[j] = min(near[j], d); }); const order = Array.from(near.keys()).sort((a, b) => near[a] - near[b]); best = order[floor(order.length * .97)]; far = near[best]; if (far < 4) break; mids.push([0, 1, 2].map((q) => at(s[best], q))); }
  const own = new Uint8Array(s.length);
  for (let go = 0; go < 9; go++) { s.forEach((i, j) => { let b = 1e9; mids.forEach((m, k) => { const d = (at(i, 0) - m[0]) ** 2 + (at(i, 1) - m[1]) ** 2 + (at(i, 2) - m[2]) ** 2; if (d < b) { b = d; own[j] = k; } }); }); mids.forEach((m, k) => { const t = [0, 0, 0]; let n = 0; s.forEach((i, j) => { if (own[j] === k) { n++; for (let q = 0; q < 3; q++) t[q] += at(i, q); } }); if (n) for (let q = 0; q < 3; q++) m[q] = t[q] / n; }); }
  return mids.map((m, k) => {
    const v = [4, 0, 0, 4, 0, 4]; let n = 0; s.forEach((i, j) => { if (own[j] !== k) return; n++; const [a, b, d] = [0, 1, 2].map((q) => at(i, q) - m[q]); v[0] += a * a; v[1] += a * b; v[2] += a * d; v[3] += b * b; v[4] += b * d; v[5] += d * d; }); if (!n) return null;
    const [a, b, d, e, f, g] = v.map((x, i) => x / n + ([0, 3, 5].includes(i) ? 5 : 0)), A = e * g - f * f, B = d * f - b * g, C = b * f - d * e, det = a * A + b * B + d * C;
    return { m, i: [A / det, B / det, C / det, (a * g - d * d) / det, (b * d - a * f) / det, (a * e - b * b) / det], w: log(n / s.length) - .5 * log(det) };
  }).filter(Boolean);
}
/** How well each colour suits a set of kinds. other: how likely a colour like none of them is. */
function suits(c, set, n, other) {
  const out = new Float32Array(n); for (let p = 0; p < n; p++) { let sum = 0; for (const { m, i, w } of set) { const x = c[p * 3] - m[0], y = c[p * 3 + 1] - m[1], z = c[p * 3 + 2] - m[2]; sum += exp(w - .5 * (i[0] * x * x + i[3] * y * y + i[5] * z * z + 2 * (i[1] * x * y + i[2] * x * z + i[4] * y * z))); } out[p] = log(sum + other); } return out;
}
/** How like some known dots each dot is, from 0 to 1. near and wide: how far off a colour and a place may be. */
function like(c, known, w, h, near, wide) {
  const n = w * h, out = new Float32Array(n), step = max(1, known.length / 420), s = []; for (let k = 0; k < known.length; k += step) s.push(known[floor(k)]); if (!s.length) return out;
  const m = s.length, K = new Float32Array(m * 5), far = 1 / (wide * max(w, h)); s.forEach((i, j) => { for (let q = 0; q < 3; q++) K[j * 5 + q] = c[i * 3 + q] / near; K[j * 5 + 3] = i % w * far; K[j * 5 + 4] = floor(i / w) * far; });
  for (let i = 0; i < n; i++) { const a = c[i * 3] / near, b = c[i * 3 + 1] / near, d = c[i * 3 + 2] / near, x = i % w * far, y = floor(i / w) * far; let best = 9; for (let j = 0; j < m * 5; j += 5) { const v = (a - K[j]) ** 2 + (b - K[j + 1]) ** 2 + (d - K[j + 2]) ** 2 + (x - K[j + 3]) ** 2 + (y - K[j + 4]) ** 2; if (v < best) best = v; } out[i] = exp(-best / 2); } return out;
}
/** The outline that costs least: want is what each dot would rather be, and hx and hy what it costs to part it from the next. */
function settle(u, want, hx, hy, w, h, times) {
  const n = w * h, px = new Float32Array(n), py = new Float32Array(n), v = Float32Array.from(u), S = .35;
  for (let t = 0; t < times; t++) {
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { let a = x < w - 1 ? px[i] + S * (v[i + 1] - v[i]) : 0, b = y < h - 1 ? py[i] + S * (v[i + w] - v[i]) : 0; const A = hx[i], B = hy[i]; px[i] = a > A ? A : a < -A ? -A : a; py[i] = b > B ? B : b < -B ? -B : b; }
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const d = px[i] - (x ? px[i - 1] : 0) + py[i] - (y ? py[i - w] : 0), k = u[i] + S * (d + want[i]), z = k < 0 ? 0 : k > 1 ? 1 : k; v[i] = 2 * z - u[i]; u[i] = z; }
  } return u;
}
/** Joined-up areas of a mask, with the size of each. */
function areas(m, w, h) {
  const own = new Int32Array(w * h), size = [0], todo = []; for (let i = 0; i < w * h; i++) if (m[i] && !own[i]) { const id = size.push(0) - 1; own[i] = id; todo.push(i); while (todo.length) { const p = todo.pop(), x = p % w; size[id]++; for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < w * h && m[q] && !own[q]) { own[q] = id; todo.push(q); } } } return { own, size };
}
/** The mean of every square of side 2r+1. */
function mean(a, w, h, r) {
  const t = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let s = 0, n = 0; for (let x = 0; x < min(r, w); x++) { s += a[y * w + x]; n++; } for (let x = 0; x < w; x++) { if (x + r < w) { s += a[y * w + x + r]; n++; } if (x - r - 1 >= 0) { s -= a[y * w + x - r - 1]; n--; } t[y * w + x] = s / n; } }
  for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let y = 0; y < min(r, h); y++) { s += t[y * w + x]; n++; } for (let y = 0; y < h; y++) { if (y + r < h) { s += t[(y + r) * w + x]; n++; } if (y - r - 1 >= 0) { s -= t[(y - r - 1) * w + x]; n--; } out[y * w + x] = s / n; } } return out;
}
/**
 * Find someone on a small copy. px is its colours (r, g, b, a). box: [left, top, right, bottom] of whoever is wanted, from 0 to 1.
 * Gives what outline() needs, so that brushing afterwards is quick.
 */
export function find(px, w, h, box = [.04, .02, .96, .99]) {
  const n = w * h, c = lab(px), set = new Int8Array(n), clear = new Uint8Array(n); for (let i = 0; i < n; i++) clear[i] = px[i * 4 + 3] < 20;
  const [x0, y0, x1, y1] = [box[0] * w, box[1] * h, box[2] * w, box[3] * h]; for (let i = 0; i < n; i++) { const x = i % w, y = floor(i / w); if (clear[i] || x < x0 || x >= x1 || y < y0 || y >= y1) set[i] = -1; }
  // What it costs to cut between two dots: little where the colour changes, more where it doesn't.
  const gap = (i, j) => (c[i * 3] - c[j * 3]) ** 2 + (c[i * 3 + 1] - c[j * 3 + 1]) ** 2 + (c[i * 3 + 2] - c[j * 3 + 2]) ** 2; let all = 0; for (let i = 0; i < n - w; i++) all += gap(i, i + w); const usual = 2 * all / n + 1, hx = new Float32Array(n), hy = new Float32Array(n);
  for (let i = 0; i < n; i++) { hx[i] = i % w < w - 1 ? .12 + 2.4 * exp(-gap(i, i + 1) / usual) : 0; hy[i] = i < n - w ? .12 + 2.4 * exp(-gap(i, i + w) / usual) : 0; }
  // At first, only what is outside the box is known to be behind. If there is hardly anything outside it, its sides will have to do.
  const u = new Float32Array(n), want = new Float32Array(n), known = []; for (let i = 0; i < n; i++) if (set[i] < 0 && !clear[i]) known.push(i); const few = known.length < n * .05, behind = like(c, known, w, h, 7, .1);
  for (let i = 0; i < n; i++) { const x = i % w, e = min(x - x0, x1 - x, floor(i / w) - y0) / (x1 - x0); u[i] = set[i] === 0 && (!few || e > .07) ? 1 : 0; }
  for (let go = 0; go < 5; go++) {
    const A = [], B = []; for (let i = 0; i < n; i++) if (!clear[i]) if (u[i] > .5) A.push(i); else B.push(i); const a = kinds(c, A, 6), b = kinds(c, B, 7); if (!a || !b) break; const fa = suits(c, a, n, 3e-6), fb = suits(c, b, n, 3e-9);
    for (let i = 0; i < n; i++) want[i] = set[i] ? -60 : max(-4, min(4, fa[i] - fb[i])) * .5 - 1.2 * behind[i]; settle(u, want, hx, hy, w, h, go < 4 ? 110 : 260);
  }
  return { w, h, c, u, want, hx, hy, clear };
}
/**
 * The outline of what find() found, put right by strokes of a brush: [{ keep, size, dots: [[x, y], …] }], with places from 0 to 1 and size as a part of the longer side. A later stroke wins.
 * A stroke is always obeyed, and spreads to what looks the same just beside it. Gives how much of each dot is wanted, from 0 to 1.
 */
export function outline({ w, h, c, u: first, want: wish, hx, hy, clear }, strokes = []) {
  const n = w * h, brushed = new Int8Array(n), u = Float32Array.from(first);
  for (const { keep, size, dots } of strokes) { const r = max(1, size * max(w, h) / 2), to = keep ? 1 : -1; dots.forEach(([a, b], i) => { const [p, q] = dots[max(0, i - 1)], len = max(1, ceil(sqrt(((a - p) * w) ** 2 + ((b - q) * h) ** 2) / (r * .5))); for (let k = i ? 1 : len; k <= len; k++) { const X = (p + (a - p) * k / len) * w, Y = (q + (b - q) * k / len) * h; for (let y = max(0, floor(Y - r)); y <= min(h - 1, Y + r); y++) for (let x = max(0, floor(X - r)); x <= min(w - 1, X + r); x++) if ((x - X) ** 2 + (y - Y) ** 2 <= r * r && !clear[y * w + x]) brushed[y * w + x] = to; } }); }
  if (strokes.length) {
    const of = (v) => { const t = []; for (let i = 0; i < n; i++) if (brushed[i] === v) t.push(i); return t; }, yes = like(c, of(1), w, h, 4, .035), no = like(c, of(-1), w, h, 5, .06), want = new Float32Array(n);
    for (let i = 0; i < n; i++) want[i] = brushed[i] ? brushed[i] * 60 : wish[i] < -9 ? wish[i] : wish[i] + 4 * yes[i] - 4 * no[i]; settle(u, want, hx, hy, w, h, 200);
  }
  // Leave out loose scraps, unless they are close by, as a face is above a dark collar. And close pinholes.
  const m = u.map((v) => (v > .5 ? 1 : 0)), on = areas(mean(m, w, h, 6).map((v) => (v > .001 ? 1 : 0)), w, h), most = max(...on.size), held = new Set(); for (let i = 0; i < n; i++) if (brushed[i] > 0) held.add(on.own[i]); for (let i = 0; i < n; i++) if (m[i] && on.size[on.own[i]] < most * .03 && !held.has(on.own[i])) u[i] = 0; const bits = areas(m, w, h), least = max(...bits.size) * .004, kept = new Set(); for (let i = 0; i < n; i++) if (brushed[i] > 0) kept.add(bits.own[i]); for (let i = 0; i < n; i++) if (m[i] && bits.size[bits.own[i]] < least && !kept.has(bits.own[i])) u[i] = 0;
  const off = areas(m.map((v) => 1 - v), w, h), scrubbed = new Set(); for (let i = 0; i < n; i++) if (brushed[i] < 0) scrubbed.add(off.own[i]); for (let i = 0; i < n; i++) if (!m[i] && off.size[off.own[i]] < n * .0006 && !scrubbed.has(off.own[i]) && !clear[i]) u[i] = 1;
  return u.map((v) => cl((v - .5) * 2.5 + .5));
}
/** Bring an outline up to the size of the big picture and settle its edge on what is there. Changes px: its clearness, and the colours along the edge, so no rim of the old background is left. */
export function lift(px, w, h, u, uw, uh) {
  const n = w * h, m = new Float32Array(n), k = w / uw, kind = [0, 1, 2].map(() => new Float32Array(n)); for (let y = 0; y < h; y++) { const Y = min(uh - 1.001, max(0, (y + .5) * uh / h - .5)), a = floor(Y), f = Y - a; for (let x = 0; x < w; x++) { const X = min(uw - 1.001, max(0, (x + .5) * uw / w - .5)), b = floor(X), g = X - b, i = a * uw + b; m[y * w + x] = (u[i] * (1 - g) + u[i + 1] * g) * (1 - f) + (u[i + uw] * (1 - g) + u[i + uw + 1] * g) * f; } }
  for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) kind[q][i] = px[i * 4 + q] / 255;
  // Within a narrow band, follow the picture's own colours.
  const r = max(2, round(k * 1.6)), M = mean(m, w, h, r), I = kind.map((c) => mean(c, w, h, r)), pair = (a, b, A, B) => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = a[i] * b[i]; const e = mean(t, w, h, r); for (let i = 0; i < n; i++) e[i] -= A[i] * B[i]; return e; }, cm = kind.map((c, q) => pair(c, m, I[q], M)), [rr, rg, rb, gg, gb, bb] = [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]].map(([a, b]) => pair(kind[a], kind[b], I[a], I[b])), A = [0, 1, 2].map(() => new Float32Array(n)), B = new Float32Array(n), e = 2e-4;
  for (let i = 0; i < n; i++) { const a = rr[i] + e, b = rg[i], c = rb[i], d = gg[i] + e, f = gb[i], g = bb[i] + e, P = d * g - f * f, Q = c * f - b * g, R = b * f - c * d, det = a * P + b * Q + c * R, x = cm[0][i], y = cm[1][i], z = cm[2][i]; A[0][i] = (P * x + Q * y + R * z) / det; A[1][i] = (Q * x + (a * g - c * c) * y + (b * c - a * f) * z) / det; A[2][i] = (R * x + (b * c - a * f) * y + (a * d - b * b) * z) / det; B[i] = M[i] - A[0][i] * I[0][i] - A[1][i] * I[1][i] - A[2][i] * I[2][i]; }
  const S = A.map((a) => mean(a, w, h, r)), T = mean(B, w, h, r), al = new Float32Array(n), near = mean(m, w, h, r * 2); for (let i = 0; i < n; i++) { const v = S[0][i] * kind[0][i] + S[1][i] * kind[1][i] + S[2][i] * kind[2][i] + T[i]; al[i] = near[i] > .999 ? 1 : near[i] < .001 ? 0 : cl((v - .5) * 1.7 + .42); }
  const deep = al.map((a) => (a > .97 ? 1 : 0)), D = mean(mean(deep, w, h, r), w, h, r), C = kind.map((c) => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = c[i] * deep[i]; return mean(mean(t, w, h, r), w, h, r); });
  for (let i = 0; i < n; i++) { if (!deep[i] && D[i] > .01) for (let q = 0; q < 3; q++) px[i * 4 + q] = C[q][i] / D[i] * 255; px[i * 4 + 3] = al[i] * px[i * 4 + 3]; }
  return px;
}
/** Does the picture come with nothing behind it already? */
export const bare = (px) => { let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] < 20) n++; return n > px.length / 4 * .04; };
/** The box that holds everything still there: left, top, right and bottom, in dots. */
export function bounds(px, w, h) { let a = w, b = h, c = -1, d = -1; for (let i = 0; i < w * h; i++) if (px[i * 4 + 3] > 40) { const x = i % w, y = floor(i / w); a = min(a, x); b = min(b, y); c = max(c, x); d = max(d, y); } return c < 0 ? null : [a, b, c + 1, d + 1]; }
/**
 * Turn a cut-out into a shadow puppet: black, with its brightest details cut through to let the light in. Changes px.
 * cuts: how much light it lets through, from 0 to 1.
 */
export function pierce(px, w, h, cuts = .5) {
  const n = w * h, a = new Float32Array(n), g = new Float32Array(n), s = h / 1400, R = (x) => max(1, round(x * s)), blur = (v, r) => mean(mean(mean(v, w, h, R(r)), w, h, R(r)), w, h, R(r)); for (let i = 0; i < n; i++) { a[i] = px[i * 4 + 3] / 255; g[i] = (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 3; }
  const fine = blur(g, 1.6), A = blur(a, 14), G = blur(g.map((v, i) => v * a[i]), 14), d = fine.map((v, i) => v - G[i] / (A[i] + 1e-3)), E = blur(d.map((v, i) => v * v * a[i]), 40), F = blur(a, 40), whole = mean(a, w, h, R(10)), over = 1.75 - .9 * cuts, m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = cuts > 0 && whole[i] > .995 && d[i] / (sqrt(E[i] / (F[i] + 1e-3)) + 4) > over ? 1 : 0;
  const { own, size } = areas(m, w, h), least = 90 * s * s, hole = blur(Float32Array.from(m, (v, i) => (v && size[own[i]] > least ? 1 : 0)), 1); for (let i = 0; i < n; i++) { px[i * 4] = 26; px[i * 4 + 1] = 11; px[i * 4 + 2] = 8; px[i * 4 + 3] = a[i] * (1 - .93 * cl(hole[i] * 1.5)) * 255; } return px;
}
