import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { hasFfmpeg } from '../engine/ffmpeg.mjs';
import { reverb } from '../engine/mix.mjs';
import { render, stills } from '../engine/render.mjs';
import { NEEDS, check, inside, load, prepare, script } from '../engine/storyboard.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEMO = path.join(ROOT, 'examples/drowned-bell-cinematic');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'engine-test-'));
const errors = (board, root = DEMO) => check(prepare(board, root)).errors.join('\n');
const scene = (o) => ({ scenes: [{ effect: 'corridor', seconds: 6, ...o }] });
const needsFfmpeg = { skip: hasFfmpeg() ? false : 'FFmpeg is not installed' };

test('the demo storyboard passes, with every line recorded', () => {
  const p = load(path.join(DEMO, 'trailer.json')), r = check(p);
  assert.deepEqual(r, { errors: [], warnings: [] }); assert.equal(p.seconds, 57); assert.ok(script(p).every((l) => l.done));
});
test('mistakes are explained in plain words', () => {
  for (const [board, want] of [
    [{ scenes: [] }, /no scenes/], [scene({ effect: 'explode' }), /no effect called "explode"/], [scene({ effect: 'constructor' }), /no effect called/], [scene({ seconds: 'six' }), /"seconds" must be/],
    [scene({ effect: 'room' }), /needs "image"/], [scene({ effect: 'room', image: 'nope.jpg' }), /can't find the picture/], [scene({ captions: [{ text: ' ' }] }), /no text/],
    [scene({ captions: [{ text: 'one two three four five six seven eight', at: 4.5 }] }), /haven't all appeared/], [scene({ sounds: [{ name: 'kazoo' }] }), /no sound called "kazoo"/],
    [{ scenes: [{ id: 'a', effect: 'shaft', seconds: 3 }, { id: 'a', effect: 'shaft', seconds: 3 }] }, /same id/], [{ ...scene({}), music: [{ file: 'bundled:darkest-child' }] }, /must be credited/], [{ ...scene({}), music: [{ file: 'bundled:darkest-child', until: 'end' }] }, /no scene "end"/],
  ]) assert.match(errors(board), want);
  assert.equal(errors(scene({ captions: [{ text: 'Down we go', at: 1 }] })), '');
});
test('a line touching a redacted secret is refused', () => assert.match(errors(scene({ captions: [{ text: 'It answers to [REDACTED].', at: 1 }] })), /touches a secret/));
test('nothing outside the project folder can be used', () => {
  const root = tmp(), other = tmp(); fs.writeFileSync(path.join(other, 'secret.jpg'), 'x'); fs.symlinkSync(path.join(other, 'secret.jpg'), path.join(root, 'link.jpg'));
  for (const p of ['../' + path.basename(other) + '/secret.jpg', path.join(other, 'secret.jpg'), 'link.jpg']) { assert.equal(inside(root, p), null); assert.match(errors(scene({ effect: 'room', image: p }), root), /can't find the picture/); }
});
test('a recording is picked up by its file name', () => {
  const root = tmp(); fs.mkdirSync(path.join(root, 'voice')); fs.writeFileSync(path.join(root, 'voice/scene-1-1.mp3'), 'x');
  assert.equal(prepare(scene({ captions: [{ text: 'Hello', at: 1 }] }), root).board.scenes[0].captions[0].voice, 'voice/scene-1-1.mp3');
});
test('the command line fails clearly', () => {
  const root = tmp(), f = path.join(root, 'trailer.json'), run = (...a) => spawnSync('node', [path.join(ROOT, 'engine/cli.mjs'), ...a], { encoding: 'utf8' });
  assert.match(run('check', f).stderr, /Can't open/); fs.writeFileSync(f, '{oops'); const r = run('check', f); assert.equal(r.status, 1); assert.match(r.stderr, /isn't valid JSON/); assert.equal(run('explode').status, 2);
});
test('echo keeps the voice and adds a tail', () => {
  const x = new Float32Array(9600); x[0] = x[1] = 1; const y = reverb(x, { wet: .3, seconds: .5, tone: 2600 }), tail = y.slice(4800).reduce((a, v) => a + v * v, 0);
  assert.ok(Math.abs(y[0] - 1) < 1e-6); assert.ok(y.slice(2, 2800).every((v) => Math.abs(v) < 1e-9)); assert.ok(tail > .01 && tail < .2, String(tail));
});
// A candlelit page peaks near 114 and a blank frame near 0.
test('every effect draws a picture', needsFfmpeg, async () => {
  const pic = { image: 'images/quay.jpg', images: ['images/quay.jpg'], title: 'Title', place: 'coast', play: 'journey', lead: 'knight', cards: [{ prop: 'key' }], book: { place: 'coast', front: 'sea', left: 'knight', title: 'Tales' } }, board = { scenes: Object.keys(NEEDS).map((effect) => ({ effect, seconds: 4, ...pic, captions: [{ text: 'Some words', at: .2 }] })) };
  const files = await stills(prepare(board, DEMO), tmp()); assert.equal(files.length, Object.keys(NEEDS).length);
  for (const f of files) { const r = spawnSync('ffmpeg', ['-i', f, '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.YMAX', '-f', 'null', '-'], { encoding: 'utf8' }); assert.ok(Number(/YMAX=([\d.]+)/.exec(r.stderr)[1]) > 90, path.basename(f)); }
});
test('rendering reuses scenes that have not changed', needsFfmpeg, async () => {
  const root = tmp(), board = { scenes: [{ effect: 'title', seconds: 1, title: 'One' }, { effect: 'title', seconds: 1, title: 'Two' }] }, out = path.join(root, 'out.mp4');
  assert.equal((await render(prepare(board, root), out)).changed, 2); board.scenes[1].title = 'Three'; assert.equal((await render(prepare(board, root), out)).changed, 1); assert.equal((await render(prepare(board, root), out)).changed, 0);
  const r = spawnSync('ffprobe', ['-v', 'error', '-count_packets', '-select_streams', 'v', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', out], { encoding: 'utf8' }); assert.equal(Number.parseInt(r.stdout, 10), 60, r.stdout) // newer versions add a comma;
});
