// Drawn effects: shapes, light and movement written down as plain data, by an AI or by hand. Nothing in one is ever run as code.
// This file says what a drawing may hold, checks it, and works out where everything is at any moment. drawing-art.js puts it on the canvas.
import { fits } from './fits.js';
import { READY } from './ready.js';

const N = (minimum, maximum, description) => ({ type: 'number', minimum, maximum, description }), pick = (list, description) => ({ type: 'string', enum: list, description }), many = (minItems, maxItems, items, description) => ({ type: 'array', minItems, maxItems, items, description });
const thing = (description, properties, required = []) => ({ type: 'object', additionalProperties: false, description, properties, required });
const ID = (description) => ({ type: 'string', maxLength: 30, pattern: '^[A-Za-z0-9_-]+$', say: 'can use only letters, numbers, - and _.', description }), COLOUR = (description) => ({ type: 'string', maxLength: 9, pattern: '^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$', say: 'must be a colour such as #ffaa33, or #ffaa3380 to see through it.', description });
const X = N(-4000, 6000), Y = N(-4000, 6000);
/** What can change over time, what each starts as, and the least and most it can be. */
export const CHANGES = { opacity: [1, 0, 1], x: [0, -4000, 4000], y: [0, -4000, 4000], size: [1, 0, 20], width: [1, -20, 20], height: [1, -20, 20], turn: [0, -3600, 3600], draw: [1, 0, 1], shape: [0, 0, 1] };
const WHAT = 'opacity 0 to 1; x and y in pixels from where it was drawn; size, width and height where 1 is as drawn; turn in degrees; draw, how much of the outline has been drawn, 0 to 1; shape, 0 to 1 on the way to "becomes".';
export const LAYER = thing('One layer. Give it exactly one of path, circle, oval or specks.', {
  id: ID('A name, so other layers can follow it or stay inside it'),
  path: { type: 'string', maxLength: 6000, description: 'An SVG path, in pixels on the 1920 by 1080 frame' },
  becomes: { type: 'string', maxLength: 6000, description: 'Another path with the same number of lines and curves in the same order, for a shape that changes. Use a move with change "shape".' },
  circle: many(3, 3, X, 'Middle x, middle y, radius'), oval: many(4, 4, X, 'Middle x, middle y, half its width, half its height'),
  specks: thing('Many small dots, such as embers, snow, dust or rain. Fast ones are drawn as streaks.', { count: { type: 'integer', minimum: 1, maximum: 400 }, area: many(4, 4, X, 'Left, top, width, height'), size: N(.5, 40, 'Radius'), drift: many(2, 2, N(-3000, 3000), 'Pixels a second, across and down') }, ['count', 'area']),
  fill: many(1, 4, COLOUR('A colour'), 'One colour, or 2 to 4 that blend into each other'), way: pick(['down', 'across', 'out'], 'How the colours blend: top to bottom, left to right, or from the middle out. A circle of light is out, from a colour to the same colour ending in 00.'),
  stroke: COLOUR('Outline colour'), line: N(.5, 200, 'Outline thickness. 4 if left out.'),
  opacity: N(0, 1), blur: N(0, 120, 'Softness. Use it for shadows and mist.'), glow: N(0, 120, 'Light spilling out around the layer'), blend: pick(['normal', 'light', 'shade'], 'light brightens what is behind, for flames and magic. shade darkens it, for shadows.'),
  pivot: many(2, 2, X, 'The point it turns and grows around. The middle if left out.'), with: ID('The id of an earlier layer. This one moves, turns, grows and fades along with it. If that layer repeats, there is one of these for each copy.'), within: ID('The id of an earlier layer. Only the part inside its shape shows, such as a pupil inside an eye.'),
  moves: many(0, 12, thing('One change', { change: pick(Object.keys(CHANGES), WHAT), from: N(-4000, 4000, 'Leave out to carry on from where it was'), to: N(-4000, 4000), at: N(0, 1, 'When it starts, as a part of the scene: 0 is the start, .5 halfway. This way it still fits if the scene gets longer.'), takes: N(0, 60, 'Seconds'), how: pick(['smooth', 'steady', 'sudden', 'spring'], 'smooth if left out. sudden starts fast and settles; spring overshoots.') }, ['change', 'to', 'at', 'takes']), 'Changes, in order'),
  sway: many(0, 6, thing('A change that never stops, on top of the moves', { change: pick(Object.keys(CHANGES).filter((k) => k !== 'draw'), WHAT), by: N(-2000, 2000, 'How far each way'), every: N(.1, 60, 'Seconds for one round'), how: pick(['wave', 'flicker', 'wander'], 'wave if left out. flicker suits flames; wander is slow and uneven.') }, ['change', 'by', 'every'])),
  repeat: thing('Draw it several times', { count: { type: 'integer', minimum: 2, maximum: 80 }, step: many(2, 2, N(-2000, 2000), 'How far each copy is from the last'), turn: N(-360, 360, 'Degrees more for each copy'), around: many(2, 2, X, 'The point copies turn around, to make a ring'), scatter: many(2, 2, N(0, 3000), 'Up to how far each copy is moved at random, across and down'), vary: N(0, 1, 'How much the copies differ in size'), later: N(0, 10, 'Seconds each copy runs behind the last') }, ['count']),
});
export const LAYERS = many(1, 32, LAYER, 'The layers, back to front');
/** Most drawings in a scene, copies in a drawing, and soft layers, which are slow to draw. */
export const LIMIT = { drawings: 3, copies: 500, soft: 8, letters: 60000 };
const EXTRAS = { x: N(-1920, 1920), y: N(-1080, 1080), size: N(.2, 4), strength: N(.1, 1) }, DRAWING = thing('', { name: { type: 'string', minLength: 1, maxLength: 60 }, layers: LAYERS, ...EXTRAS }, ['name', 'layers']), PICKED = thing('', { ready: pick(Object.keys(READY)), ...EXTRAS }, ['ready']);

const NEEDS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
/** An SVG path as absolute moves, curves and closes: [['M', x, y], ['C', x1, y1, x2, y2, x, y], ['Z']]. Throws in plain words if it can't be read. */
export function curves(d) {
  const out = []; let i = 0, x = 0, y = 0, sx = 0, sy = 0, last = '', px = 0, py = 0;
  const space = () => { while (/[\s,]/.test(d[i] ?? '')) i++; }, fail = () => { throw new Error(`can't be read near "${d.slice(Math.max(0, i - 8), i + 12)}".`); };
  const num = () => { space(); const m = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(d.slice(i, i + 40)); if (!m) fail(); i += m[0].length; const v = Number(m[0]); if (!Number.isFinite(v) || Math.abs(v) > 20000) fail(); return v; }, flag = () => { space(); if (!/[01]/.test(d[i] ?? '')) fail(); return Number(d[i++]); };
  const curve = (...p) => { out.push(['C', ...p]); [x, y] = p.slice(4); }, line = (X, Y) => curve(x + (X - x) / 3, y + (Y - y) / 3, x + (X - x) * 2 / 3, y + (Y - y) * 2 / 3, X, Y);
  for (space(); i < d.length; space()) {
    let c = d[i]; if (/[a-zA-Z]/.test(c)) { if (!Object.hasOwn(NEEDS, c.toUpperCase())) fail(); i++; } else { if (!last || /z/i.test(last)) fail(); c = last === 'M' ? 'L' : last === 'm' ? 'l' : last; }
    const C = c.toUpperCase(), rel = c !== C, ox = rel ? x : 0, oy = rel ? y : 0; if (!out.length && C !== 'M') fail();
    if (C === 'A') { const [rx, ry, turn] = [num(), num(), num()], big = flag(), sweep = flag(), X = ox + num(), Y = oy + num(); arc(x, y, rx, ry, turn, big, sweep, X, Y).forEach((p) => curve(...p)); x = X; y = Y; }
    else {
      const a = Array.from({ length: NEEDS[C] }, num), p = a.map((v, k) => v + (C === 'V' ? oy : C === 'H' ? ox : k % 2 ? oy : ox)), was = last.toUpperCase();
      if (C === 'M') { [x, y] = p; sx = x; sy = y; out.push(['M', x, y]); } else if (C === 'Z') { out.push(['Z']); x = sx; y = sy; } else if (C === 'H') line(p[0], y); else if (C === 'V') line(x, p[0]); else if (C === 'L') line(...p);
      else if (C === 'C') { px = p[2]; py = p[3]; curve(...p); } else if (C === 'S') { const q = 'CS'.includes(was) ? [2 * x - px, 2 * y - py] : [x, y]; px = p[0]; py = p[1]; curve(...q, ...p); }
      else { const [qx, qy, X, Y] = C === 'Q' ? p : [...('QT'.includes(was) ? [2 * x - px, 2 * y - py] : [x, y]), ...p]; px = qx; py = qy; curve(x + (qx - x) * 2 / 3, y + (qy - y) * 2 / 3, X + (qx - X) * 2 / 3, Y + (qy - Y) * 2 / 3, X, Y); }
    }
    last = c; if (out.length > 1500) throw new Error('has too many points. Simplify it.');
  }
  if (out.length < 2) throw new Error('has no lines in it.'); return out;
}
/** Part of an oval as curves, by the method in the SVG standard. */
function arc(x1, y1, rx, ry, deg, big, sweep, x2, y2) {
  rx = Math.abs(rx); ry = Math.abs(ry); if (x1 === x2 && y1 === y2) return []; if (!rx || !ry) return [[x1, y1, x2, y2, x2, y2]];
  const f = deg * Math.PI / 180, c = Math.cos(f), s = Math.sin(f), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, a = c * dx + s * dy, b = c * dy - s * dx, over = Math.sqrt(a * a / rx / rx + b * b / ry / ry); if (over > 1) { rx *= over; ry *= over; }
  const n = rx * rx * ry * ry, m = rx * rx * b * b + ry * ry * a * a, k = (big === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (n - m) / m)), u = k * rx * b / ry, v = -k * ry * a / rx, cx = c * u - s * v + (x1 + x2) / 2, cy = s * u + c * v + (y1 + y2) / 2;
  const from = Math.atan2((b - v) / ry, (a - u) / rx); let by = Math.atan2((-b - v) / ry, (-a - u) / rx) - from; if (sweep && by < 0) by += 2 * Math.PI; if (!sweep && by > 0) by -= 2 * Math.PI;
  const steps = Math.max(1, Math.ceil(Math.abs(by) / (Math.PI / 2) - 1e-9)), w = by / steps, h = 4 / 3 * Math.tan(w / 4), at = (p, q) => [cx + c * rx * p - s * ry * q, cy + s * rx * p + c * ry * q];
  return Array.from({ length: steps }, (_, i) => { const p = from + i * w, q = p + w; return [...at(Math.cos(p) - h * Math.sin(p), Math.sin(p) + h * Math.cos(p)), ...at(Math.cos(q) + h * Math.sin(q), Math.sin(q) - h * Math.cos(q)), ...(i === steps - 1 ? [x2, y2] : at(Math.cos(q), Math.sin(q)))]; });
}
const oval = (x, y, rx, ry) => { const k = .5523; return [['M', x + rx, y], ['C', x + rx, y + k * ry, x + k * rx, y + ry, x, y + ry], ['C', x - k * rx, y + ry, x - rx, y + k * ry, x - rx, y], ['C', x - rx, y - k * ry, x - k * rx, y - ry, x, y - ry], ['C', x + k * rx, y - ry, x + rx, y - k * ry, x + rx, y], ['Z']]; };
/** The lines of a layer, its box [left, top, right, bottom] and how long its outline is. */
function measure(l) {
  const c = l.path ? curves(l.path) : l.circle ? oval(l.circle[0], l.circle[1], Math.abs(l.circle[2]), Math.abs(l.circle[2])) : l.oval ? oval(...l.oval.map((v, i) => i > 1 ? Math.abs(v) : v)) : null;
  if (!c) { const [x, y, w, h] = l.specks.area; return { curves: null, box: [x, y, x + w, y + h], long: 0 }; }
  const box = [Infinity, Infinity, -Infinity, -Infinity], see = (X, Y) => { box[0] = Math.min(box[0], X); box[1] = Math.min(box[1], Y); box[2] = Math.max(box[2], X); box[3] = Math.max(box[3], Y); }; let long = 0, x = 0, y = 0, most = 0;
  for (const [k, ...p] of c) {
    if (k === 'M') { [x, y] = p; see(x, y); most = Math.max(most, long); long = 0; } if (k !== 'C') continue;
    let was = [x, y]; for (let i = 1; i <= 10; i++) { const t = i / 10, q = 1 - t, at = [0, 1].map((a) => q ** 3 * (a ? y : x) + 3 * q * q * t * p[a] + 3 * q * t * t * p[2 + a] + t ** 3 * p[4 + a]); see(...at); long += Math.hypot(at[0] - was[0], at[1] - was[1]); was = at; } [x, y] = p.slice(4);
  }
  return { curves: c, box, long: Math.max(most, long) * 1.02, ...(l.becomes ? (() => { const b = measure({ path: l.becomes }); return { to: b.curves, toBox: b.box }; })() : { to: null }) };
}
const known = new WeakMap();
/** A drawing ready to be drawn, or a list of what is wrong with it: { layers, wrong }. */
export function open(d) {
  if (!d || typeof d !== 'object') return { layers: [], wrong: ['The effect must be a set of named values.'] }; if (known.has(d)) return known.get(d);
  const r = (() => {
    const wrong = [], isReady = d.ready !== undefined; try { fits(d, isReady ? PICKED : DRAWING, 'The effect'); } catch (e) { return { layers: [], wrong: [e.message] }; }
    const from = isReady ? READY[d.ready].layers : d.layers; if (JSON.stringify(from).length > LIMIT.letters) return { layers: [], wrong: ['The effect is too big. Use fewer or simpler layers.'] };
    const ids = new Map(), counts = new Map(); let copies = 0, soft = 0;
    const layers = from.map((l, i) => {
      const at = `Layer ${i + 1}${l.id ? ` (${l.id})` : ''}`, shapes = ['path', 'circle', 'oval', 'specks'].filter((k) => l[k]); let m = { box: [0, 0, 0, 0] };
      if (shapes.length !== 1) wrong.push(`${at} needs exactly one of path, circle, oval or specks.`); else try { m = measure(l); } catch (e) { wrong.push(`${at}: the path ${e.message}`); }
      if (l.becomes) { if (!l.path) wrong.push(`${at}: only a path can use "becomes".`); else if (m.to && (m.to.length !== m.curves?.length || m.to.some((c, k) => c[0] !== m.curves[k][0]))) wrong.push(`${at}: "becomes" must have the same lines and curves in the same order as the path. It has ${m.to.length} parts and the path has ${m.curves?.length}.`); }
      if (!l.fill && !l.stroke) wrong.push(`${at} needs a fill or a stroke.`); if (l.specks && !l.fill) wrong.push(`${at}: specks need a fill.`);
      for (const x of [...(l.moves ?? []), ...(l.sway ?? [])]) { const [, lo, hi] = CHANGES[x.change]; for (const k of ['from', 'to']) if (x[k] != null && (x[k] < lo || x[k] > hi)) wrong.push(`${at}: ${x.change} goes from ${lo} to ${hi}.`); if (x.change === 'shape' && !l.becomes) wrong.push(`${at}: to change its shape it needs "becomes".`); if (x.change === 'draw' && !l.stroke) wrong.push(`${at}: only an outline can be drawn bit by bit, so it needs a stroke.`); }
      for (const k of ['with', 'within']) if (l[k] && !ids.has(l[k])) wrong.push(`${at}: "${k}" must name an earlier layer. There is none called "${l[k]}".`); if (l.within && ids.get(l.within)?.specks) wrong.push(`${at}: it can't be within specks.`);
      if (l.id) { if (ids.has(l.id)) wrong.push(`${at}: another layer has the same id.`); ids.set(l.id, l); } const each = l.repeat?.count ?? counts.get(l.with) ?? 1; if (l.id) counts.set(l.id, each); copies += each * (l.specks ? l.specks.count / 20 : 1); if (l.blur || l.glow) soft++;
      return { ...l, ...m, moves: [...(l.moves ?? [])].sort((a, b) => a.at - b.at), seed: i + 1, pivot: l.pivot ?? [(m.box[0] + m.box[2]) / 2, (m.box[1] + m.box[3]) / 2] };
    });
    if (copies > LIMIT.copies) wrong.push(`The effect repeats too many shapes. The most is ${LIMIT.copies} copies in all.`); if (soft > LIMIT.soft) wrong.push(`At most ${LIMIT.soft} layers can have blur or glow, because they are slow to draw.`);
    const byId = new Map(layers.filter((l) => l.id).map((l) => [l.id, l])); for (const l of layers) { l.parent = byId.get(l.with); l.mask = byId.get(l.within); l.copies = l.repeat?.count ?? l.parent?.copies ?? 1; l.later = l.repeat?.later ?? l.parent?.later ?? 0; } return { layers: wrong.length ? [] : layers, wrong };
  })(); known.set(d, r); return r;
}
/** What someone calls an effect. */
export const nameOf = (d) => d?.ready ? READY[d.ready]?.label ?? 'Effect' : d?.name ?? 'Effect';

const wander = (x, seed) => { const f = (i) => { const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); }, i = Math.floor(x), k = x - i; return f(i) + (f(i + 1) - f(i)) * k * k * (3 - 2 * k); };
const EASE = { smooth: (k) => k * k * (3 - 2 * k), steady: (k) => k, sudden: (k) => 1 - (1 - k) ** 4, spring: (k) => k >= 1 ? 1 : 1 - Math.exp(-6 * k) * Math.cos(k * 11) };
/** Weights for looking at the second around a moment, close enough together that even the shortest flash is caught. */
const AROUND = Array.from({ length: 41 }, (_, i) => [(i - 20) * .03, .5 + .5 * Math.cos((i - 20) / 21 * Math.PI)]), ALL = AROUND.reduce((n, [, w]) => n + w, 0);
/** How far along everything about a layer is, t seconds into a scene that lasts D. copy is which of its copies. calm evens it out over about a second, so nothing can flash. */
export function state(l, t, D, copy = 0, calm = false) {
  if (calm && (l.moves?.length || l.sway?.length)) { const v = {}; for (const [d, w] of AROUND) for (const [k, x] of Object.entries(state(l, t + d, D, copy))) v[k] = (v[k] ?? 0) + x * w / ALL; return v; }
  const u = t - copy * (l.later ?? 0), v = {};
  for (const [k, [start, lo, hi]] of Object.entries(CHANGES)) {
    let x = null; for (const m of l.moves ?? []) if (m.change === k) { const a = m.at * D, from = m.from ?? x ?? start, p = m.takes ? Math.min(1, Math.max(0, (u - a) / m.takes)) : u >= a ? 1 : 0; if (x === null || u >= a) x = from + (m.to - from) * EASE[m.how ?? 'smooth'](p); }
    x ??= start; for (const w of l.sway ?? []) if (w.change === k) x += w.by * (w.how === 'flicker' ? (wander(u * 6 / w.every, l.seed + copy * 3) + wander(u * 17 / w.every, l.seed + copy * 3 + 9) - 1) : w.how === 'wander' ? wander(u * 2 / w.every, l.seed + copy * 3) * 2 - 1 : Math.sin(u / w.every * 2 * Math.PI + copy * 1.7));
    v[k] = Math.min(hi, Math.max(lo, x));
  }
  return v;
}
/** Six numbers that move, turn and grow points, the way a canvas takes them. */
export const times = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const about = (px, py, turn, sx, sy, dx = 0, dy = 0) => { const a = turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [c * sx, s * sx, -s * sy, c * sy, px + dx - c * sx * px + s * sy * py, py + dy - s * sx * px - c * sy * py]; };
/** Where a copy of a layer is, and how solid, with anything it follows counted in. */
export function placed(l, t, D, copy = 0, calm = false) {
  const v = state(l, t, D, copy, calm), [px, py] = l.pivot, r = l.repeat; let m = about(px, py, v.turn, v.size * v.width, v.size * v.height, v.x, v.y), solid = v.opacity * (l.opacity ?? 1);
  if (r) { const any = (n) => { const q = Math.sin((copy + 1) * 91.7 + n * 37.3 + l.seed * 12.9) * 43758.5453; return q - Math.floor(q); }, k = 1 + (any(3) - .5) * 1.4 * (r.vary ?? 0), [cx, cy] = r.around ?? l.pivot; m = times(about(cx, cy, (r.turn ?? 0) * copy, 1, 1, (r.step?.[0] ?? 0) * copy + (any(1) * 2 - 1) * (r.scatter?.[0] ?? 0), (r.step?.[1] ?? 0) * copy + (any(2) * 2 - 1) * (r.scatter?.[1] ?? 0)), times(m, about(px, py, 0, k, k))); }
  if (l.parent) { const p = placed(l.parent, t, D, r ? 0 : copy, calm); m = times(p.m, m); solid *= p.solid; } return { m, v, solid };
}
/** A layer's lines part of the way to what it becomes. */
export const shaped = (l, k) => !l.to || !k ? l.curves : l.curves.map((c, i) => c.map((x, j) => j ? x + (l.to[i][j] - x) * k : x));
/** Where each speck is, and how bright: [x, y, radius, brightness, which colour]. */
export function specks({ specks: s, seed, fill }, t) {
  const [x0, y0, w, h] = s.area, [dx, dy] = s.drift ?? [0, 0], wrap = (v, n) => n ? ((v % n) + n) % n : 0, edge = (v, n) => n ? Math.min(1, v / n * 6, (n - v) / n * 6) : 1;
  return Array.from({ length: s.count }, (_, i) => { const r = (n) => { const q = Math.sin((i + 1) * 12.9898 + n * 78.233 + seed * 3.7) * 43758.5453; return q - Math.floor(q); }, z = .5 + r(3), sway = Math.hypot(dx, dy) < 250 ? Math.sin(t * .8 + r(5) * 6.3) * 24 * z : 0, x = wrap(r(1) * w + dx * t * z + sway, w), y = wrap(r(2) * h + dy * t * z, h); return [x0 + x, y0 + y, (s.size ?? 3) * z, (.45 + .55 * Math.sin(t * (1 + r(6) * 2) + r(7) * 6.3) ** 2) * edge(x, w) * edge(y, h), Math.floor(r(4) * fill.length)]; });
}

const bright = (c) => { const n = parseInt(c.slice(1, 7), 16), a = c.length > 7 ? parseInt(c.slice(7, 9), 16) / 255 : 1; return (.2126 * ((n >> 16) / 255) ** 2.2 + .7152 * ((n >> 8 & 255) / 255) ** 2.2 + .0722 * ((n & 255) / 255) ** 2.2) * a; };
const counted = new Map();
/**
 * The most times a scene's effects flash within any one second. More than 3 is the point where accessibility guidelines warn of seizures.
 * Only light covering a good part of the picture counts. It is an estimate from what the effects are told to do, not a medical test.
 */
export function flashes(s, calm = false) {
  if (calm) return 0; const key = JSON.stringify([s.seconds, s.effect === 'flow' && s.flashes, s.drawings]); if (counted.has(key)) return counted.get(key);
  const D = Math.min(60, s.seconds || 0), hits = s.effect === 'flow' && Array.isArray(s.flashes) ? s.flashes.filter(Number.isFinite) : [];
  for (const d of Array.isArray(s.drawings) ? s.drawings : []) {
    const k = d?.size ?? 1, lit = open(d).layers.filter((l) => (l.fill || l.stroke) && !l.specks && l.blend !== 'shade').map((l) => {
      const [a, b, c, e] = l.box, n = Math.min(l.copies, 6), share = Math.min(1, Math.min(1920, (c - a) * k) * Math.min(1080, (e - b) * k) * l.copies / (1920 * 1080)), colours = l.fill ?? [l.stroke]; return { l, n, share, light: Math.max(...colours.map(bright)) * (l.fill ? 1 : .2) };
    }).filter((x) => x.share >= .1 && x.light >= .1); if (!lit.length) continue;
    let low = 0, high = 0, up = false, last = 0;
    for (let f = 0; f <= D * 30; f++) {
      let y = 0; for (const { l, n, light } of lit) { let q = 0; for (let i = 0; i < n; i++) { const { solid, v } = placed(l, f / 30, D, i); q = Math.max(q, solid * Math.min(1, v.size * v.size * v.width * v.height)); } y += light * q; } y = Math.min(1, y * (d.strength ?? 1));
      if (up) { high = Math.max(high, y); if (y < high - .08) { up = false; low = y; if (f / 30 - last < 1) hits.push(last); } } else { low = Math.min(low, y); if (y > low + .08) { up = true; high = y; last = f / 30; } }
    }
  }
  hits.sort((a, b) => a - b); const most = hits.reduce((m, x, i) => Math.max(m, hits.filter((y, j) => j >= i && y - x < 1).length), 0); if (counted.size > 400) counted.clear(); counted.set(key, most); return most;
}
