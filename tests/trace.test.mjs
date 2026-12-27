// Scenes that begin as an ink drawing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { answer } from '../engine/ai.mjs';
import { ffmpeg, hasFfmpeg } from '../engine/ffmpeg.mjs';
import { setBegins, setLook } from '../engine/looks.js';
import { stills } from '../engine/render.mjs';
import { check, prepare } from '../engine/storyboard.mjs';
import { timed } from '../engine/timing.js';
import { heldAt, INKY, inked, PARTS, pictureTime, soften, trace } from '../engine/trace.js';

const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'trace-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; }, needsFfmpeg = { skip: hasFfmpeg() ? false : 'FFmpeg is not installed' };

test('softening keeps the overall brightness, and spreads a dot out evenly', () => {
  const a = new Float32Array(41 * 41); a[20 * 41 + 20] = 1; const b = soften(a, 41, 41, 3); assert.ok(Math.abs(b.reduce((n, v) => n + v, 0) - 1) < 1e-3); assert.ok(b[20 * 41 + 20] < .05); for (const [x, y] of [[14, 20], [26, 20], [20, 14], [20, 26]]) assert.ok(Math.abs(b[y * 41 + x] - b[20 * 41 + 14]) < 1e-5);
  assert.ok(soften(new Float32Array(30).fill(.5), 6, 5, 20).every((v) => Math.abs(v - .5) < 1e-5));
});
test('the pen draws the edges of things, leaves plain areas alone, and works outwards', () => {
  const w = 480, h = 270, px = new Uint8ClampedArray(w * h * 4).fill(210); for (let y = 60; y < 210; y++) for (let x = 90; x < 390; x++) if (x < 96 || x > 383 || y < 66 || y > 203 || (x > 250 && x < 256)) px.fill(20, (y * w + x) * 4, (y * w + x) * 4 + 3);
  const a = trace(px, w, h, .25), ink = (x, y) => a[(y * w + x) * 4], when = (x, y) => a[(y * w + x) * 4 + 1]; assert.ok(ink(253, 120) > 90 && ink(93, 130) > 60); assert.ok(ink(170, 130) < 20 && ink(320, 130) < 20); assert.ok(when(253, 115) < when(93, 190), 'the middle comes first');
  assert.deepEqual(trace(px, w, h, .25), a, 'the same every time'); assert.ok(trace(new Uint8ClampedArray(w * h * 4).fill(90), w, h, .25).every((v, i) => i % 4 || !v), 'a plain picture has no lines');
});
test('the picture stands still while it is drawn, then gathers speed until the clocks agree', () => {
  const s = { effect: 'backdrop', begins: 'ink', inkFor: 5 }, a = PARTS.alive[0] * 5; assert.equal(pictureTime(s, 0), heldAt(s)); assert.equal(pictureTime(s, a), heldAt(s)); assert.ok(Math.abs(pictureTime(s, 4.9999) - 5) < .001); assert.equal(pictureTime(s, 7), 7);
  for (let u = a, last = 0; u < 4.99; u += .1) { const v = pictureTime(s, u + .001) - pictureTime(s, u); assert.ok(v >= last - 1e-9 && v <= .001001); last = v; } assert.equal(pictureTime({ effect: 'backdrop' }, 2), 2); assert.ok(!inked({ ...s, effect: 'dark' }));
});
test('the words wait for the drawing, and choosing it brings the sound of a pen', () => {
  for (const pace of ['slow', 'steady', 'fast']) { const x = { id: 'a', effect: 'backdrop', place: 'crypt', captions: [{ text: 'Do not wake him.', at: 1 }, { text: 'The crypt', caps: true, silent: true, at: 1 }] }, plain = timed(x, pace, () => 0); setBegins(x, 'ink'); const s = timed(x, pace, () => 0); assert.ok(s.captions.every((c) => c.at > s.inkFor * .8), pace); assert.ok(s.seconds > plain.seconds + 1); assert.deepEqual(s.sounds.map((q) => q.name), ['pen']); setBegins(x, 'shown'); assert.ok(!('begins' in x) && !('sounds' in x)); assert.ok(!('inkFor' in timed({ ...s, begins: undefined }, pace, () => 0))); }
  const x = { effect: 'room', image: 'a.jpg', captions: [], sounds: [{ name: 'wind', when: 'scene' }] }; setBegins(x, 'ink'); setLook({}, x, 0, 'float', ['a.jpg']); assert.equal(x.begins, 'ink'); setLook({}, x, 0, 'dark', []); assert.ok(!('begins' in x)); assert.deepEqual(x.sounds.map((q) => q.name), ['wind']);
});
test('a storyboard can only begin in ink where there is a picture to draw, by hand or with an AI', async () => {
  const errors = (s) => check(prepare({ fps: 30, scenes: [{ id: 'a', seconds: 9, ...s }] }, os.tmpdir())).errors.join(); assert.equal(errors({ effect: 'backdrop', place: 'ruins', begins: 'ink' }), ''); assert.match(errors({ effect: 'mist', begins: 'ink' }), /can't begin in ink/); assert.match(errors({ effect: 'mist', begins: 'song' }), /no way to begin called "song"/);
  assert.equal(prepare({ scenes: [{ effect: 'backdrop', place: 'ruins', begins: 'ink', seconds: 5 }] }, os.tmpdir()).board.scenes[0].inkFor, 3);
  const board = { fps: 30, scenes: [{ id: 'a', effect: 'mist', seconds: 5, captions: [{ text: 'Wait here.', at: 1 }] }] }, view = () => ({ board, pictures: [], sounds: [], seconds: 10, errors: [], warnings: [] }), on = { root: () => os.tmpdir(), idle: () => {}, view, edit: (what, f) => ({ change: 1, changed: f(board), view: view() }) }, go = (o) => answer('change_scene', { scene: 'a', what: 'x', ...o }, on), [a] = board.scenes;
  await assert.rejects(go({ begins: 'ink' }), /can't begin in ink/); await go({ backdrop: 'ruins', begins: 'ink' }); assert.equal(a.begins, 'ink'); assert.match((await answer('read_trailer', {}, on)).content[0].text, /"begins": "ink"/); await go({ begins: 'shown' }); assert.ok(!('begins' in a));
});
test('every look that can begin in ink starts as paper and ends as its picture, in every shape', { ...needsFfmpeg, timeout: 180000 }, async (t) => {
  const dir = tmp(t); ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=s=960x540:d=1', '-frames:v', '1', path.join(dir, 'a.png')]);
  const make = (ink) => prepare({ fps: 30, transition: 'cut', scenes: INKY.map((effect) => ({ id: effect, effect, ...(effect === 'backdrop' ? { place: 'crypt', who: 'knight', arrive: 'dark' } : { image: 'a.png' }), ...(ink ? { begins: 'ink', inkFor: 4 } : {}), seconds: 8, fadeIn: 0, fadeOut: 0 })) }, dir);
  const px = (f) => ffmpeg(['-i', f, '-vf', 'scale=32:32:flags=area,format=rgb24', '-f', 'rawvideo', '-']), gap = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length, paper = (b) => b.reduce((n, v, i) => n + (i % 3 === 0 ? v - b[i + 2] : 0), 0) / 1024;
  await Promise.all([undefined, 'phone'].map(async (frame) => {
    const at = INKY.flatMap((_, i) => [.05, 1.9, 6].map((x) => i * 8 + x)), [a, b] = await Promise.all([true, false].map((ink) => stills(make(ink), path.join(dir, `${frame}${ink}`), at, frame)));
    INKY.forEach((id, i) => { const [start, lines, end] = a.slice(i * 3, i * 3 + 3).map(px); assert.ok(paper(start) > 15 && Math.min(...start.filter((_, k) => k % 3 === 0)) > 120, `${id} starts as paper`); assert.ok(gap(start, lines) > 2, `${id} is drawn`); if (id !== 'backdrop') assert.ok(gap(end, px(b[i * 3 + 2])) < 1.5, `${id} ends the same as without ink`); });
  }));
  const [one] = await stills(make(true), path.join(dir, 'x'), [3.4]), [, two] = await stills(make(true), path.join(dir, 'y'), [.5, 3.4]); assert.ok(fs.readFileSync(one).equals(fs.readFileSync(two)), 'a frame is the same wherever drawing begins');
});
