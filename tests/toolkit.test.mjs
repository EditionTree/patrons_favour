// Props, sounds and transitions.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ffmpeg, hasFfmpeg } from '../engine/ffmpeg.mjs';
import { mix } from '../engine/mix.mjs';
import { restyle } from '../engine/new.mjs';
import { PROPS, shapes, spotFor, SPOTS } from '../engine/props.js';
import { render, stills } from '../engine/render.mjs';
import { cues, SOUNDS, WHEN } from '../engine/sounds.js';
import { check, NEEDS, prepare, SFX } from '../engine/storyboard.mjs';
import { joins, loudness, STYLES, TRANSITIONS } from '../engine/styles.js';
import { isLabel, timed } from '../engine/timing.js';

const DEMO = fileURLToPath(new URL('../examples/drowned-bell-cinematic', import.meta.url)), needsFfmpeg = { skip: hasFfmpeg() ? false : 'FFmpeg is not installed' };
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const errors = (board) => check(prepare(board, DEMO)).errors.join('\n'), scene = (o) => ({ effect: 'mist', seconds: 5, ...o });

test('every sound listed is there, and is as long as it says', needsFfmpeg, () => {
  assert.deepEqual(fs.readdirSync(SFX).map((f) => path.basename(f, '.ogg')).sort(), Object.keys(SOUNDS).sort());
  for (const [id, s] of Object.entries(SOUNDS)) { const long = ffmpeg(['-i', path.join(SFX, `${id}.ogg`), '-ac', '1', '-ar', '8000', '-f', 'f32le', '-']).length / 32000; assert.ok(Math.abs(long - s.seconds) < .06, `${id}: ${long}`); }
  for (const s of Object.values(STYLES)) { assert.ok(Object.hasOwn(TRANSITIONS, s.join)); for (const x of Object.values(s.sounds)) if (x) assert.ok(SOUNDS[x[0]], x[0]); }
});
test('every prop is made of real lines inside its square, and starts away from the words', () => {
  for (const [id, p] of Object.entries(PROPS)) { assert.ok(p.label); for (const s of shapes(p)) for (const d of [s.edge, ...s.lines, s.glow].filter(Boolean)) { assert.match(d, /^M[\d\s.MLHVCAacalhvZz-]+$/, `${id}: ${d}`); } }
  for (const effect of Object.keys(NEEDS)) assert.ok(SPOTS[spotFor({ effect })], effect);
});
test('mistakes with props, sounds and transitions are explained', () => {
  for (const [o, want] of [[{ props: [{ name: 'spoon' }] }, /no prop called "spoon"/], [{ props: [{ name: 'constructor' }] }, /no prop called/], [{ props: [{ image: '../x.png' }] }, /can't find the picture/], [{ props: {} }, /must be a list/], [{ props: [null] }, /no prop called/], [{ props: [{ name: 'd20', x: 'left' }] }, /"x" must be a number/], [{ props: Array(7).fill({ name: 'd20' }) }, /at most 6/], [{ props: [{ name: 'd20', arrive: 'explode' }] }, /can't arrive by/], [{ transition: 'wipe' }, /no transition called "wipe"/], [{ sounds: 'rain' }, /"sounds" must be a list/], [{ sounds: [{ name: 7 }] }, /no sound called/], [{ sounds: [{ name: 'rain', when: 'later' }] }, /can't play at "later"/], [{ sounds: [{ name: 'rain', gain: 'loud' }] }, /must be numbers/]]) assert.match(errors({ scenes: [scene(o)] }), want);
  assert.match(errors({ transition: 'toString', scenes: [scene()] }), /no transition called/); assert.equal(errors({ transition: 'mist', scenes: [scene({ props: [{ name: 'd20' }], sounds: [{ name: 'rain', when: 'scene' }] })] }), '');
});
test('a sound stays with its moment when a scene is timed again', () => {
  for (const pace of ['slow', 'fast']) { const s = timed({ effect: 'mist', captions: [{ text: 'NAME', caps: true, silent: true }, { text: 'Rain fell on the hill all night long' }], sounds: [{ name: 'door', when: 'words' }, { name: 'boom', when: 'end' }, { name: 'dice', at: 2 }, { name: 'rain', when: 'scene' }] }, pace), at = s.sounds.map((x) => x.at); assert.equal(at[0], s.captions.find((c) => !isLabel(c)).at); assert.ok(Math.abs(at[1] - (s.seconds - 1)) < .01); assert.equal(at[2], 2); assert.equal(at[3], 0); }
  assert.deepEqual(Object.keys(WHEN).filter((w) => !Number.isFinite(timed({ effect: 'title', title: 'T', sounds: [{ name: 'boom', when: w }] }).sounds[0].at)), []);
});
test('a sound that runs on never has a hole in it, and carries across scenes that share it', () => {
  const scenes = [5, 9, 20, 4].map((seconds, i) => ({ seconds, sounds: i < 3 ? [{ name: 'rain', when: 'scene', gain: -10 }] : [{ name: 'wind', when: 'trailer' }] })), starts = [0, 5, 14, 34], all = cues(scenes, starts, 38, (n) => SOUNDS[n].seconds);
  const level = (name, t) => Math.sqrt(all.filter((c) => c.name === name && t >= c.at && t <= c.at + c.seconds).reduce((n, c) => n + loudness(c, t - c.at, c.seconds) ** 2, 0));
  for (let t = 1.1; t < 32.9; t += .1) assert.ok(Math.abs(level('rain', t) - 1) < .02, `rain at ${t}: ${level('rain', t)}`); assert.equal(level('rain', 34.5), 0); for (let t = 1.1; t < 36.9; t += .1) assert.ok(Math.abs(level('wind', t) - 1) < .02); assert.equal(level('wind', 0), 0);
  assert.deepEqual(cues([{ seconds: 5, sounds: [{ name: 'gone', when: 'scene' }] }], [0], 5, () => undefined), []);
});
test('the mood suggests a transition, and a choice of your own is kept', () => {
  const b = { style: 'mysterious', transition: 'mist', scenes: [scene({ sounds: [{ name: 'drone', at: 0 }, { name: 'drone', when: 'scene', at: 0 }] }), { effect: 'title', title: 'T', seconds: 8 }] }; restyle(b, 'epic'); assert.equal(b.transition, 'cut'); assert.deepEqual(b.scenes[0].sounds.filter((x) => x.name === 'drone').length, 1); b.transition = 'blend'; restyle(b, 'dread'); assert.equal(b.transition, 'blend');
  const old = { style: 'mysterious', scenes: [scene(), scene()] }; assert.equal(joins(old, 1).enter, 'fade'); restyle(old, 'epic'); assert.equal(old.transition, undefined, 'an older trailer keeps its fades');
  assert.deepEqual([joins({ transition: 'blend', scenes: [scene(), scene({ transition: 'cut' }), scene()] }, 1).enter, joins({ transition: 'blend', scenes: [scene(), scene()] }, 0).enter, joins({ transition: 'blend', scenes: [scene(), scene()] }, 1).leave], ['cut', 'fade', 'fade']);
});
test('sounds reach the mix where they should', needsFfmpeg, (t) => {
  const dir = tmp(t), out = path.join(dir, 'x.wav'); mix(prepare({ scenes: [scene({ seconds: 4 }), scene({ seconds: 4, sounds: [{ name: 'swords', at: 1 }] })] }, dir), out);
  const b = ffmpeg(['-i', out, '-ac', '1', '-ar', '8000', '-f', 'f32le', '-']), x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), peak = (a, z) => x.slice(a * 8000, z * 8000).reduce((m, v) => Math.max(m, Math.abs(v)), 0); assert.ok(peak(0, 4.9) < .001); assert.ok(peak(5, 6) > .05);
});
/** The average brightness of a picture, from 0 to 255. */
const bright = (f) => Number(/YAVG=([\d.]+)/.exec(spawnSync('ffmpeg', ['-i', f, '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.YAVG', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1]);
test('transitions: black in a fade, never black in the others', needsFfmpeg, async (t) => {
  const seam = async (transition) => bright((await stills(prepare({ transition, pace: 'steady', scenes: [{ effect: 'page', seconds: 3 }, { effect: 'page', seconds: 3 }] }, DEMO), tmp(t), [3.0]))[0]);
  const [fade, ...rest] = await Promise.all(['fade', 'blend', 'cut', 'mist'].map(seam)); assert.ok(fade < 20, String(fade)); for (const r of rest) assert.ok(r > 30, rest.join());
});
test('props draw on every kind of scene, and only what changed is drawn again', needsFfmpeg, async (t) => {
  const pic = { image: 'images/quay.jpg', images: ['images/quay.jpg'], title: 'T', place: 'coast', play: 'journey', lead: 'knight', cards: [{ prop: 'key' }], book: { place: 'coast', front: 'sea', left: 'knight', title: 'Tales' } }, scenes = Object.keys(NEEDS).map((effect, i) => ({ effect, seconds: 2, ...pic, props: [{ name: Object.keys(PROPS)[i % Object.keys(PROPS).length], x: 960, y: 540, size: 900, at: 0 }] }));
  const [bare, full] = await Promise.all([scenes.map(({ props, ...s }) => s), scenes].map((s) => stills(prepare({ scenes: s }, DEMO), tmp(t)))); bare.forEach((f, i) => assert.ok(!fs.readFileSync(f).equals(fs.readFileSync(full[i])), scenes[i].effect));
  const dir = tmp(t), b = { transition: 'cut', scenes: [1, 2, 3].map((n) => ({ effect: 'title', title: String(n), seconds: 1 })) }, go = async () => (await render(prepare(b, dir), path.join(dir, 'o.mp4'))).changed; assert.equal(await go(), 3);
  b.scenes[2].sounds = [{ name: 'dice', at: 0 }]; assert.equal(await go(), 0); b.scenes[2].transition = 'blend'; assert.equal(await go(), 2); b.scenes[1].props = [{ name: 'd20' }]; assert.equal(await go(), 2, 'the scene that blends out of it is drawn again too');
});
test('every recording behind a sound is credited, though none has to be', () => {
  const made = fs.readFileSync(path.join(SFX, '../../../../scripts/make_creatures.py'), 'utf8'), thanks = fs.readFileSync(path.join(SFX, '../README.md'), 'utf8'), clips = [...made.matchAll(/^ {4}(\d+): \("(.+)", "(.+)"\),$/gm)];
  assert.ok(clips.length > 10); for (const [, id, title, by] of clips) assert.ok(thanks.includes(`[${title}](https://freesound.org/s/${id}/) | ${by} |`), id);
  for (const [, name] of made.match(/^SOUNDS = .*$/m)[0].matchAll(/"([\w-]+)":/g)) assert.ok(SOUNDS[name] && thanks.includes(`\`${name}\``), name);
});
