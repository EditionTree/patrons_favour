// Shadow puppets.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { answer } from '../engine/ai.mjs';
import { ffmpeg, hasFfmpeg } from '../engine/ffmpeg.mjs';
import { FIGURES } from '../engine/figures.js';
import { setLook } from '../engine/looks.js';
import { draft } from '../engine/new.mjs';
import { carried, LAMPS, LAND, PLAYS, PLAYTIME, PUPPETS, setPlay, stage, turned } from '../engine/puppets.js';
import { stills } from '../engine/render.mjs';
import { check, prepare } from '../engine/storyboard.mjs';
import { timed } from '../engine/timing.js';

const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'puppet-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; }, needsFfmpeg = { skip: hasFfmpeg() ? false : 'FFmpeg is not installed' };

test('every figure is a puppet, with joints on its own pieces', () => {
  assert.deepEqual(Object.keys(PUPPETS).sort(), Object.keys(FIGURES).sort());
  for (const [id, p] of Object.entries(PUPPETS)) for (const q of p.parts) { const xs = q.cut.map((c) => c[0]), ys = q.cut.map((c) => c[1]), [x, y] = q.at; assert.ok(x > Math.min(...xs) - 30 && x < Math.max(...xs) + 30 && y > Math.min(...ys) - 30 && y < Math.max(...ys) + 30, `${id} ${q.id}`); if (q.on) assert.ok(p.parts.some((o) => o.id === q.on && !o.on), `${id} ${q.id} hangs from nothing`); }
});
test('every play runs smoothly for anyone in it, at any length, even past its end', () => {
  const who = Object.keys(PUPPETS); for (const play of Object.keys(PLAYS)) who.forEach((lead, i) => { const other = who[(i + 3) % who.length], D = [6.5, 9, 20][i % 3]; let last = null;
    for (let u = 0; u <= D + 1; u += 1 / 30) { const { puppets, fire, red } = stage(play, D, u, lead, other); assert.equal(puppets.length, PLAYS[play].two ? 2 : 1); assert.ok(fire >= 0 && fire <= 1 && red >= 0 && red <= 1);
      const now = puppets.flatMap((m) => [m.x * 3, m.up, ...PUPPETS[m.who].parts.map((q) => turned(q, m, u)), carried(m, u).tip]); assert.ok(now.every(Number.isFinite)); if (last) now.forEach((v, k) => assert.ok(Math.abs(v - last[k]) < .35, `${play} ${lead} jumps at ${u}`)); last = now; } });
  assert.ok(stage('attack', 8, 8 * .75, 'knight', 'dragon').fire > .9 && stage('attack', 8, 8 * .75, 'knight', 'griffin').fire === 0); assert.ok(stage('fall', 8, 7.5, 'knight').puppets[0].fallen > .95);
});
test('choosing the look gives a play that works, with time to act it, and leaving it takes everything away', () => {
  const x = { id: 'a', effect: 'mist', who: 'knight', captions: [{ text: 'Run.', at: 1 }] }; setLook({}, x, 0, 'puppets', []); assert.ok(!('who' in x)); assert.equal(check(prepare({ fps: 30, scenes: [timed(x, 'fast', () => 0)] }, os.tmpdir())).errors.join(), ''); assert.ok(timed(x, 'fast', () => 0).seconds >= PLAYTIME && timed({ ...x, captions: [] }, 'fast', () => 0).seconds >= PLAYTIME);
  setPlay(x, { play: 'attack' }); assert.ok(PUPPETS[x.other]); setPlay(x, { play: 'fall' }); assert.ok(!('other' in x)); setLook({}, x, 0, 'dark', []); for (const k of ['play', 'lead', 'other', 'behind', 'lamp']) assert.ok(!(k in x), k);
});
test('mistakes with puppets are explained, an AI can direct a play, and a draft never does', async () => {
  const errors = (s) => check(prepare({ fps: 30, scenes: [{ id: 'a', effect: 'puppets', seconds: 8, ...s }] }, os.tmpdir())).errors.join();
  for (const [s, want] of [[{ lead: 'knight' }, /needs "play"/], [{ play: 'journey', lead: 'wizard' }, /no puppet called "wizard"/], [{ play: 'attack', lead: 'knight' }, /needs a second puppet/], [{ play: 'opera', lead: 'knight' }, /no puppet play called "opera"/], [{ play: 'fall', lead: 'knight', lamp: 'green' }, /no lamp for puppets called/]]) assert.match(errors(s), want);
  const board = { fps: 30, scenes: [{ id: 'a', effect: 'mist', seconds: 5, captions: [{ text: 'Wait here.', at: 1 }] }] }, view = () => ({ board, pictures: [], sounds: [], seconds: 10, errors: [], warnings: [] }), on = { root: () => os.tmpdir(), idle: () => {}, view, edit: (what, f) => ({ change: 1, changed: f(board), view: view() }) }, go = (o) => answer('change_scene', { scene: 'a', what: 'x', ...o }, on), [a] = board.scenes;
  await assert.rejects(go({ puppets: { play: 'fall' } }), /Only the puppets look/); await go({ look: 'puppets', puppets: { play: 'attack', lead: 'rider', other: 'dragon', behind: 'sea', lamp: 'moon' } }); assert.deepEqual([a.play, a.lead, a.other, a.behind, a.lamp], ['attack', 'rider', 'dragon', 'sea', 'moon']); assert.match((await answer('read_trailer', {}, on)).content[0].text, /"other": "dragon"/); await assert.rejects(go({ puppets: { play: 'journey', other: 'dragon' } }), /only one puppet/);
  assert.ok(draft({ session: { type: 'session', title: 'Night', text: '## Premise\nA dragon attacks the knight in the forest. Legends say it sleeps.' }, featured: [] }, 'intro').board.scenes.every((s) => s.effect !== 'puppets'));
});
test('every play, puppet, land and lamp is drawn, in every shape', { ...needsFfmpeg, timeout: 600000 }, async (t) => {
  const dir = tmp(t), who = Object.keys(PUPPETS), plays = Object.keys(PLAYS), lands = Object.keys(LAND), lamps = Object.keys(LAMPS), grey = (f) => ffmpeg(['-i', f, '-vf', 'scale=96:96,format=gray', '-f', 'rawvideo', '-']), differ = (a, b) => a.reduce((n, v, i) => n + (Math.abs(v - b[i]) > 10), 0);
  const scenes = who.map((lead, i) => { const play = plays[i % plays.length]; return { id: `s${i}`, effect: 'puppets', play, lead, ...(PLAYS[play].two ? { other: who[(i + 4) % who.length] } : {}), behind: lands[i % 4], lamp: lamps[i % 3], seconds: 8, fadeIn: 0, fadeOut: 0 }; });
  await Promise.all([undefined, 'phone', 'poster'].map(async (frame) => { const f = await stills(prepare({ fps: 30, transition: 'cut', scenes }, dir), path.join(dir, `${frame}`), who.flatMap((_, i) => frame === 'poster' ? [i * 8 + 5] : [i * 8 + .6, i * 8 + 5]), frame); if (frame === 'poster') { for (const x of f) assert.ok(grey(x).reduce((n, v) => n + v, 0) / 9216 > 12, x); return; } for (let i = 0; i < f.length; i += 2) assert.ok(differ(grey(f[i]), grey(f[i + 1])) > 250, `${scenes[i / 2].play} ${scenes[i / 2].lead}`); }));
  const again = prepare({ fps: 30, transition: 'cut', scenes: scenes.slice(0, 1) }, dir), [one] = await stills(again, path.join(dir, 'x'), [5]), [, two] = await stills(again, path.join(dir, 'y'), [1, 5]); assert.ok(fs.readFileSync(one).equals(fs.readFileSync(two)), 'a frame is the same wherever drawing begins');
});
