// The pop-up storybook: when it opens and turns, how words share its pages, what the AI and the checks allow, and that a turning page is drawn again when either side of it changes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { answer } from '../engine/ai.mjs';
import { bookAt, frontFor, FRONTS, MOST_LETTERS, opened, pages, setBook, turnedOver, wrongBook } from '../engine/book.js';
import { PLACES } from '../engine/backdrops.js';
import { setLook } from '../engine/looks.js';
import { draft } from '../engine/new.mjs';
import { render, stills } from '../engine/render.mjs';
import { check, load } from '../engine/storyboard.mjs';
import { joins } from '../engine/styles.js';
import { timed } from '../engine/timing.js';
const line = (text) => ({ text, at: 1 }), spread = (more = {}) => ({ id: 'tale', effect: 'book', book: { place: 'forest', front: 'forest' }, captions: [line('Once there was a wood.'), line('Nobody left it.')], ...more }), text = (p) => p.map((w) => w ? w.text : '|').join(' ');

test('the words wait until the book is open, stay on the page, and there is time to read them', () => {
  for (const pace of ['slow', 'steady', 'fast']) {
    const s = timed(spread(), pace, () => 0); assert.equal(opened(0, s.bookFor), 0); assert.equal(turnedOver(0, s.bookFor), 0); assert.ok(s.captions[0].at >= s.bookFor * .95); assert.equal(opened(s.captions[0].at, s.bookFor), 1); assert.equal(turnedOver(s.captions[0].at, s.bookFor), 1);
    assert.ok(s.captions.every((c) => c.until === undefined)); assert.ok(s.seconds > s.captions[1].at + 1); assert.ok(timed(spread({ captions: [] }), pace, () => 0).seconds >= s.bookFor + 2.5);
  }
  const x = timed(spread(), 'slow', () => 0); setLook({ style: 'mysterious' }, x, 0, 'mist', []); assert.equal(timed(x, 'slow', () => 0).bookFor, undefined);
});
test('words are shared between the pages in order, at a natural break, and none is lost', () => {
  for (const t of ['Short.', 'It waits in the hall for a guest who will never come home again, and it counts the years by candle.', 'One. '.repeat(40).trim()]) { const [l, r] = pages([line(t)]); assert.equal([...l, ...r].filter(Boolean).map((w) => w.text).join(' '), t); assert.ok(l.length); }
  const two = pages([line('The king made a promise to the sea.'), line('The sea came to collect it.')]); assert.equal(text(two[0]), 'The king made a promise to the sea.'); assert.equal(text(two[1]), 'The sea came to collect it.'); assert.deepEqual(pages([]), [[], []]);
});
test('scenes side by side make one book, whose page turns whatever the transition', () => {
  const T = { id: 'end', effect: 'title', title: 'The Long Wood', seconds: 8 }, b = { transition: 'cut', scenes: [{ effect: 'mist', seconds: 5 }, spread({ seconds: 6 }), spread({ seconds: 7, transition: 'mist' }), T] };
  assert.deepEqual([joins(b, 1).enter, joins(b, 1).leave, joins(b, 2).enter, joins(b, 2).leave], ['cut', 'turn', 'turn', 'cut']); assert.equal(bookAt(b, 1).before, null); assert.equal(bookAt(b, 1).title, 'The Long Wood'); assert.equal(bookAt(b, 2).before, b.scenes[1]); assert.equal(bookAt(b, 2).since, 6); assert.equal(joins({ scenes: [spread({ seconds: 6 })] }, 0).enter, 'fade');
});
test('cut paper follows the place until the GM chooses it, and a place and a picture take turns', () => {
  for (const p of Object.keys(PLACES)) assert.ok(Object.hasOwn(FRONTS, frontFor(p))); const x = {}; setBook(x, { place: 'coast' }); assert.equal(x.book.front, 'sea'); setBook(x, { place: 'crypt' }); assert.equal(x.book.front, 'graves'); setBook(x, { front: 'meadow' }); setBook(x, { place: 'coast' }); assert.equal(x.book.front, 'meadow');
  setBook(x, { image: 'images/a.png' }); assert.equal(x.book.place, undefined); setBook(x, { left: 'knight' }); setBook(x, { left: null, image: null }); assert.deepEqual([x.book.left, x.book.image, x.book.place], [undefined, undefined, 'forest']);
});
test('the checks refuse what makes no sense and what gives something away', () => {
  const bad = (book, more, secret = () => false) => wrongBook({ book, captions: [], ...more }, (p) => p === 'images/a.png', secret).length; assert.equal(bad({ image: 'images/a.png', front: 'hall', right: 'dragon' }), 0);
  for (const b of [undefined, [], 'x', {}, { place: 'forest', image: 'images/a.png' }, { place: 'toString' }, { place: 'forest', front: 'x' }, { place: 'forest', left: '../x' }, { image: '../secret.png' }, { image: 5 }, { place: 'forest', title: 'x'.repeat(41) }, { place: 'forest', title: 'The [REDACTED]' }]) assert.ok(bad(b), JSON.stringify(b));
  assert.equal(bad({ place: 'forest', title: 'Vexmoor' }, {}, (w) => w === 'Vexmoor'), 1); assert.equal(bad({ place: 'forest' }, { captions: [line('x'.repeat(MOST_LETTERS + 1))] }), 1);
});
test('the look brings a page and its sound, puts nobody on it, and takes them away again', () => {
  const x = { id: 'a', effect: 'backdrop', place: 'crypt', who: 'dragon', captions: [line('It is quiet.')] }; setLook({ style: 'mysterious' }, x, 0, 'book', []); assert.deepEqual(x.book, { place: 'crypt', front: 'graves' }); assert.equal(x.who, undefined); assert.ok(timed(x, 'slow', () => 0).sounds.some((q) => q.name === 'page-turn' && q.at > 0));
  setLook({ style: 'mysterious' }, x, 0, 'mist', []); assert.equal(x.book, undefined); assert.equal(x.sounds, undefined);
});
const project = (scenes) => { const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-book-')); fs.mkdirSync(path.join(root, 'images')); fs.copyFileSync(new URL('../examples/drowned-bell-cinematic/images/quay.jpg', import.meta.url), path.join(root, 'images/a.jpg')); const save = (s) => { fs.writeFileSync(path.join(root, 'trailer.json'), JSON.stringify({ fps: 30, style: 'mysterious', pace: 'fast', scenes: s })); return load(path.join(root, 'trailer.json')); }; return { root, save, p: save(scenes) }; };
test('a book opens, stands and turns in every shape, with the GM\'s own picture too', { timeout: 600000 }, async () => {
  const a = timed(spread({ id: 'a', book: { place: 'coast', front: 'sea', left: 'knight', right: 'hydra', title: 'Tales' } }), 'fast', () => 0), b = timed(spread({ id: 'b', book: { image: 'images/a.jpg', front: 'graves', right: 'keeper' } }), 'fast', () => 0), { root, p } = project([a, b]);
  try {
    assert.deepEqual(check(p).errors.filter((e) => /book|page/i.test(e)), []);
    await Promise.all([undefined, 'phone', 'poster'].map(async (frame) => { const files = await stills(p, path.join(root, `out-${frame}`), [.05, a.seconds * .8, a.seconds + b.bookFor * .45, a.seconds + b.seconds * .8], frame), size = files.map((f) => fs.statSync(f).size); assert.equal(new Set(files.map((f) => fs.readFileSync(f).toString('base64'))).size, 4); assert.ok(size.every((n) => n > 40000), `${frame}: ${size}`); }));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('a change to one page draws the page that turns from it again, and no other', { timeout: 600000 }, async () => {
  const short = (id, place) => ({ id, effect: 'book', seconds: 1, bookFor: .7, book: { place, front: 'meadow' }, captions: [] }), list = [short('a', 'forest'), short('b', 'crypt'), short('c', 'coast')], { root, save, p } = project(list), out = path.join(root, 'out.mp4');
  try { assert.equal((await render(p, out)).changed, 3); assert.equal((await render(p, out)).changed, 0); list[0].book.left = 'stranger'; assert.equal((await render(save(list), out)).changed, 2); } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('an AI can make a book, must name one picture, and a draft never makes one', async () => {
  const board = { fps: 30, scenes: [{ id: 'a', effect: 'mist', seconds: 5, captions: [{ text: 'Wait here.', at: 1 }] }] }, view = () => ({ board, pictures: ['images/a.png'], sounds: [], seconds: 10, errors: [], warnings: [] }), on = { root: () => os.tmpdir(), idle: () => {}, view, edit: (what, f) => ({ change: 1, changed: f(board), view: view() }) }, go = (o) => answer('change_scene', { scene: 'a', what: 'x', ...o }, on), a = () => board.scenes[0];
  await assert.rejects(go({ book: { left: 'knight' } }), /Only the book look/); await go({ look: 'book', book: { backdrop: 'coast', left: 'knight', title: 'Tales' } }); assert.deepEqual(a().book, { place: 'coast', front: 'sea', left: 'knight', title: 'Tales' }); await go({ book: { left: 'nobody', picture: 'images/a.png' } }); assert.deepEqual([a().book.left, a().book.image, a().book.place], [undefined, 'images/a.png', undefined]);
  assert.match((await answer('read_trailer', {}, on)).content[0].text, /"left": ?"nobody"/); for (const [book, want] of [[{ backdrop: 'coast', picture: 'images/a.png' }, /either/], [{ picture: 'images/nope.png' }, /no picture/], [{ left: 'constructor' }, /must be one of/], [{ title: 'x'.repeat(41) }, /too long/]]) await assert.rejects(go({ book }), want);
  assert.ok(draft({ session: { type: 'session', title: 'Night', text: '## Premise\nAn old storybook tells a legend of a dragon. The page turns.' }, featured: [] }, 'intro').board.scenes.every((x) => x.effect !== 'book'));
});

test('a page leaves gently, never goes back, and lands softly', () => {
  const at = Array.from({ length: 101 }, (_, i) => turnedOver(i * .024, 2.4)), step = at.slice(1).map((v, i) => v - at[i]); assert.ok(step.every((v) => v >= 0)); assert.equal(at[100], 1);
  const most = Math.max(...step); assert.ok(step[6] < most * .3 && step[94] < most * .3, 'both ends are slow'); assert.ok(step.slice(1).every((v, i) => Math.abs(v - step[i]) < most * .08), 'no jolts');
});
