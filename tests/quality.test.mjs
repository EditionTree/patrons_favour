// Best quality: the same trailer with more pixels and frames.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { ffmpeg, hasFfmpeg } from '../engine/ffmpeg.mjs';
import { frameOf } from '../engine/frames.js';
import { render } from '../engine/render.mjs';
import { shrink } from '../engine/share.mjs';
import { check, prepare } from '../engine/storyboard.mjs';

const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'best-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; }, needsFfmpeg = { skip: hasFfmpeg() ? false : 'FFmpeg is not installed', timeout: 180000 }, DEMO = path.join(import.meta.dirname, '../examples/drowned-bell-cinematic');
const facts = (f) => spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-count_packets', '-show_entries', 'stream=width,height,r_frame_rate,nb_read_packets,color_space,color_range', '-of', 'default=nw=1:nk=1', f], { encoding: 'utf8' }).stdout.trim().split(/\s+/).sort().join(' ');
const frame = (f, n, vf = '') => ffmpeg(['-i', f, '-vf', `select=eq(n\\,${n}),${vf}scale=240:135:flags=area,format=rgb24`, '-frames:v', '1', '-f', 'rawvideo', '-']), apart = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length;

test('quality is checked, and changes the size but not the layout', () => {
  assert.match(check(prepare({ quality: 'ultra', scenes: [{ effect: 'mist', seconds: 4 }] }, os.tmpdir())).errors.join(), /no quality called "ultra"/); assert.equal(check(prepare({ quality: 'best', scenes: [{ effect: 'mist', seconds: 4 }] }, os.tmpdir())).errors.join(), '');
  const a = frameOf(null), b = frameOf(null, 'best'); assert.deepEqual([b.W, b.H], [a.W, a.H]); assert.deepEqual([b.W * b.sharp, b.H * b.sharp], [2560, 1440]); assert.equal(frameOf('poster', 'best').sharp, 2, 'a poster is sharper already'); assert.equal(frameOf(null, 'toString').sharp, 1);
});
test('best quality is the same film, sharper and smoother, and each is kept', needsFfmpeg, async (t) => {
  const image = path.join(DEMO, 'images/quay.jpg'), dir = tmp(t); fs.mkdirSync(path.join(dir, 'images')); fs.copyFileSync(image, path.join(dir, 'images/quay.jpg')); const pic = 'images/quay.jpg';
  const looks = [{ effect: 'backdrop', place: 'crypt', who: 'knight', near: 'near', weather: 'dust' }, { effect: 'room', image: pic, who: 'stranger', stand: 'left', light: 'night' }, { effect: 'flow', image: pic, weather: 'snow' }, { effect: 'mist' }, { effect: 'corridor' }], board = { fps: 30, transition: 'blend', scenes: looks.map((s, i) => ({ id: `s${i}`, seconds: .3, captions: [{ text: 'Words', at: -2 }], ...s })) };
  const make = (quality) => { const out = path.join(dir, `${quality ?? 'standard'}.mp4`); return render(prepare({ ...board, ...(quality ? { quality } : {}) }, dir), out, { cache: path.join(dir, 'c') }).then((r) => ({ ...r, out })); };
  const plain = await make(), best = await make('best'); assert.equal(facts(plain.out), '1080 1920 30/1 45 bt709 tv'); assert.equal(facts(best.out), '1440 2560 60/1 90 bt709 tv');
  for (let i = 0; i < 5; i++) { const n = i * 9 + 5, d = apart(frame(plain.out, n), frame(best.out, n * 2)); assert.ok(d < 4, `${looks[i].effect} is laid out differently: ${d}`); }
  assert.equal((await make()).changed, 0); assert.equal((await make('best')).changed, 0);
  fs.copyFileSync(best.out, path.join(dir, 'trailer.mp4')); const small = await shrink(dir, 1.5, { bytes: 3e5 }); assert.match(facts(small), /30\/1/, 'a copy for Discord spends its size on 30 frames a second');
});
test('colours come out as they were drawn', needsFfmpeg, async (t) => {
  const dir = tmp(t), out = path.join(dir, 'o.mp4'); fs.mkdirSync(path.join(dir, 'images')); ffmpeg(['-f', 'lavfi', '-i', 'color=c=0xd07028:s=1920x1080', '-frames:v', '1', path.join(dir, 'images/a.png')]);
  await render(prepare({ fps: 30, transition: 'cut', scenes: [{ id: 'a', effect: 'room', image: 'images/a.png', seconds: .2, fadeIn: 0, fadeOut: 0 }] }, dir), out, { cache: path.join(dir, 'c') });
  const rgb = ffmpeg(['-i', out, '-vf', 'crop=200:200:860:440,scale=1:1:flags=area:in_color_matrix=bt709,format=rgb24', '-frames:v', '1', '-f', 'rawvideo', '-']); [0xd0, 0x70, 0x28].forEach((v, i) => assert.ok(Math.abs(rgb[i] - v) < 16, `${[...rgb]}`));
});
