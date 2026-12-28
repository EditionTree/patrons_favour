// Cutting a character out of a picture: nothing here needs a browser or FFmpeg.
import assert from 'node:assert/strict';
import test from 'node:test';
import { bare, bounds, find, lift, outline, pierce } from '../engine/cutout.js';
const W = 200, H = 300, hash = (i) => (Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) >>> 24) / 255 - .5;
/** Somebody in red with a pale head, in front of a grey-green wall with some noise. */
const person = (x, y) => (x - 100) ** 2 + (y - 60) ** 2 < 24 ** 2 ? 1 : x > 70 && x < 130 && y > 80 && y < 270 ? 2 : 0;
const picture = (k = 1) => { const px = new Uint8ClampedArray(W * k * H * k * 4); for (let y = 0, i = 0; y < H * k; y++) for (let x = 0; x < W * k; x++, i++) { const p = person(x / k, y / k), c = [[70, 86, 78], [226, 190, 160], [150, 40, 44]][p], n = hash(i) * 14; px.set([c[0] + n + y / k * .08, c[1] + n, c[2] + n, 255], i * 4); } return px; };
const wrong = (u) => { let n = 0; for (let i = 0; i < W * H; i++) n += (u[i] > .5) !== person(i % W, Math.floor(i / W)) > 0; return n / (W * H); };
const box = [.25, .08, .75, .95];

test('it finds somebody in a box, the same way every time', () => {
  const a = outline(find(picture(), W, H, box)); assert.ok(wrong(a) < .01, `${wrong(a)} wrong`); assert.deepEqual(outline(find(picture(), W, H, box)), a);
});
test('a stroke of the brush is always obeyed, and changes little further away', () => {
  const f = find(picture(), W, H, box), first = outline(f), at = (u, x, y) => u[Math.round(y * H) * W + Math.round(x * W)];
  const less = outline(f, [{ keep: false, size: .05, dots: [[.4, .6], [.6, .6]] }]); assert.ok(at(less, .5, .6) < .1 && at(less, .5, .2) > .9);
  const more = outline(f, [{ keep: true, size: .05, dots: [[.7, .5], [.9, .5]] }]); assert.ok(at(more, .8, .5) > .9, 'even outside the box'); assert.ok(at(more, .1, .1) < .1 && at(more, .5, .6) > .9);
  const both = outline(f, [{ keep: false, size: .05, dots: [[.5, .6]] }, { keep: true, size: .05, dots: [[.5, .6]] }]); assert.ok(at(both, .5, .6) > .9, 'the last stroke wins'); assert.deepEqual(outline(f), first, 'and brushing leaves what was found as it was');
});
test('the big picture gets a clean edge with none of the wall left in it', () => {
  const k = 3, px = picture(k); lift(px, W * k, H * k, outline(find(picture(), W, H, box)), W, H); const [a, b, c, d] = bounds(px, W * k, H * k); assert.ok(Math.abs(a - 210) < 9 && Math.abs(c - 390) < 9 && Math.abs(b - 108) < 9 && Math.abs(d - 810) < 9, `${[a, b, c, d]}`);
  for (let x = a; x < c; x++) { const i = (500 * W * k + x) * 4; if (px[i + 3] > 60) assert.ok(px[i] > px[i + 1] + 40, 'the edge is red, like the coat'); } assert.ok(bare(px)); assert.ok(!bare(picture()));
});
test('a puppet is black, keeps its outline, and lets light through only inside it', () => {
  const px = picture(); for (let i = 0; i < W * H; i++) { const x = i % W, y = Math.floor(i / W); px[i * 4 + 3] = person(x, y) ? 255 : 0; if (x > 95 && x < 105 && y > 150 && y < 175) px.set([250, 240, 210], i * 4); } const none = pierce(Uint8ClampedArray.from(px), W, H, 0), some = pierce(Uint8ClampedArray.from(px), W, H, .6), a = (p, x, y) => p[(y * W + x) * 4 + 3];
  assert.ok(some[(160 * W + 100) * 4] < 40); assert.ok(a(none, 100, 162) > 250 && a(some, 100, 162) < 60); assert.ok(a(some, 72, 160) > 250 && a(some, 60, 160) === 0);
});
test('an empty picture and a box around nothing do no harm', () => {
  const flat = new Uint8ClampedArray(W * H * 4).fill(90); for (const b of [box, [0, 0, 1, 1], [.5, .5, .5, .5]]) assert.ok(outline(find(flat, W, H, b)).every(Number.isFinite)); assert.equal(bounds(new Uint8ClampedArray(400), 10, 10), null);
});
