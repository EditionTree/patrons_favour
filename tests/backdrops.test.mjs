// Painted places, light and weather.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { answer, TOOLS } from '../engine/ai.mjs';
import { filesOf, LIGHTS, MOVES, PLACES, placeFor, PLAIN, setPlace, WEATHER } from '../engine/backdrops.js';
import { ffmpeg, hasFfmpeg } from '../engine/ffmpeg.mjs';
import { LOOKS, setLook } from '../engine/looks.js';
import { draft } from '../engine/new.mjs';
import { stills } from '../engine/render.mjs';
import { check, ENGINE, NEEDS, prepare } from '../engine/storyboard.mjs';

const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'place-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; }, needsFfmpeg = { skip: hasFfmpeg() ? false : 'FFmpeg is not installed' };
const errors = (s) => check(prepare({ scenes: [{ seconds: 5, ...s }] }, os.tmpdir())).errors.join('\n');

test('every backdrop has its pictures, a credit and settings that exist', () => {
  const have = fs.readdirSync(path.join(ENGINE, 'backdrops')).filter((f) => f.endsWith('.webp')).map((f) => `backdrops/${f}`), want = Object.keys(PLACES).flatMap((id) => [...filesOf(id), `backdrops/${id}-small.webp`]);
  assert.deepEqual(have.sort(), want.sort());
  for (const [id, p] of Object.entries(PLACES)) { assert.ok(p.label && WEATHER[p.weather], id); assert.equal(p.from.length, 4, id); assert.ok(p.lamps.length <= 6, id); for (const [x, y] of p.lamps) assert.ok(x >= 0 && x <= 1000 && y >= 0 && y <= 563, id); assert.match(fs.readFileSync(path.join(ENGINE, 'backdrops/README.md'), 'utf8'), new RegExp(`/${p.from[3]}\\)`), id); }
  for (const x of PLAIN) assert.ok(Object.hasOwn(NEEDS, x));
});
test('mistakes with a backdrop, light and weather are explained', () => {
  for (const [s, want] of [[{ effect: 'backdrop' }, /needs "place"/], [{ effect: 'backdrop', place: 'constructor' }, /no backdrop called/], [{ effect: 'mist', light: 'noon' }, /no light called "noon"/], [{ effect: 'mist', weather: 'toString' }, /no weather called/], [{ effect: 'backdrop', place: 'city', move: 'spin' }, /no camera move called/]]) assert.match(errors(s), want);
  for (const light of Object.keys(LIGHTS)) for (const weather of Object.keys(WEATHER)) assert.equal(errors({ effect: 'backdrop', place: 'coast', light, weather }), '');
});
test('words choose a place only when they name one', () => {
  for (const [t, id] of [['The harbour drowned in a single tide.', 'coast'], ['Deep in the forest, an old grove stirs.', 'forest'], ['A letter waits at the inn.', 'tavern'], ['Something is moving in the crypt.', 'crypt'], ['The necromancer has raised an army.', 'throne'], ['The king wears his crown.', null], ['Friends become enemies.', null], ['', null]]) assert.equal(placeFor(t), id, t);
});
test('a place brings its weather, and gives way to the GM\'s choice', () => {
  const x = { effect: 'mist', tint: [1, 1, 1] }; setPlace(x, 'coast'); assert.equal(x.weather, 'rain'); setPlace(x, 'tavern'); assert.equal(x.weather, undefined); setPlace(x, 'crypt'); x.weather = 'embers'; setPlace(x, 'forest'); assert.equal(x.weather, 'embers');
  const y = { effect: 'mist', captions: [{ text: 'The old temple is in ruins.' }] }; setLook({}, y, 0, 'backdrop', []); assert.deepEqual([y.effect, y.place, y.weather], ['backdrop', 'ruins', 'dust']); setLook({}, y, 0, 'dark', []); assert.deepEqual([y.effect, y.place, y.weather], ['dark', undefined, undefined]); assert.ok(LOOKS.backdrop);
});
test('a story without pictures is set in the places it names, once each', () => {
  const story = (text, extra) => draft({ session: { type: 'session', title: 'Night', text, ...extra }, featured: [] }, 'intro').board.scenes, all = story('## Premise\nThe storm broke the harbour wall. The sea took nine ships.\n\nThe inn stayed open all night. The tavern was full of strangers.\n\nNobody speaks of it. They only wait.');
  const places = all.map((s) => s.place).filter(Boolean); assert.ok(places.includes('coast'), JSON.stringify(all.map((s) => [s.effect, s.place]))); assert.equal(new Set(places).size, places.length); assert.equal(check(prepare({ fps: 30, scenes: all }, os.tmpdir())).errors.filter((e) => !/music|credit/i.test(e)).join(), '');
  assert.ok(story('## Premise\nNobody speaks of it. They only wait.').every((s) => !s.place));
});
test('an AI can choose a place, its light, weather and camera', async (t) => {
  const root = tmp(t), board = { fps: 30, scenes: [{ id: 'a', effect: 'mist', seconds: 5, captions: [{ text: 'Wait here.', at: 1 }] }, { id: 'b', effect: 'page', seconds: 5, captions: [{ text: 'And here.', at: 1 }] }, { id: 'title', effect: 'title', title: 'X', seconds: 5 }] };
  const on = { root: () => root, idle: () => {}, view: () => ({ board, pictures: [], sounds: [], seconds: 15, errors: [], warnings: [] }), edit: (what, f) => { const changed = f(board); return { change: 1, changed, view: on.view() }; } }, go = (scene, o) => answer('change_scene', { scene, what: 'x', ...o }, on);
  await go('a', { backdrop: 'crypt', light: 'night', weather: 'fog', camera: 'up' }); assert.deepEqual([board.scenes[0].effect, board.scenes[0].place, board.scenes[0].light, board.scenes[0].weather, board.scenes[0].move], ['backdrop', 'crypt', 'night', 'fog', 'up']); assert.equal(board.scenes[0].tint, undefined);
  assert.match((await answer('read_trailer', {}, on)).content[0].text, /"backdrop": "crypt"/); await assert.rejects(go('b', { weather: 'rain' }), /page look has no weather/); await assert.rejects(go('b', { camera: 'in' }), /Only a backdrop/); await assert.rejects(go('a', { backdrop: 'moon' }), /must be one of/); await assert.rejects(go('title', { backdrop: 'city' }), /title card has no "backdrop"/);
  await go('a', { light: 'own', weather: 'none' }); assert.ok(!('light' in board.scenes[0]) && !('weather' in board.scenes[0])); assert.deepEqual(TOOLS.find((x) => x.name === 'change_scene').inputSchema.properties.camera.enum, Object.keys(MOVES));
});
test('every place is drawn in every shape, fills the frame, and moves', { ...needsFfmpeg, timeout: 180000 }, async (t) => {
  const dir = tmp(t), ids = Object.keys(PLACES), at = (f, x) => ffmpeg(['-i', f, '-vf', `${x}scale=16:16,format=gray`, '-f', 'rawvideo', '-']), mean = (b) => b.reduce((a, v) => a + v, 0) / b.length;
  const p = prepare({ fps: 30, scenes: ids.map((place, i) => ({ id: place, effect: 'backdrop', place, seconds: 6, fadeIn: 0, fadeOut: 0, move: Object.keys(MOVES)[i % 5], ...(i % 2 ? { light: 'night', weather: 'snow' } : { weather: 'fog' }) })) }, dir);
  await Promise.all([undefined, 'phone', 'poster'].map(async (frame) => {
    const out = path.join(dir, frame ?? 'wide'), f = await stills(p, out, ids.flatMap((_, i) => frame ? [i * 6 + 3] : [i * 6 + .1, i * 6 + 5.8]), frame);
    f.forEach((x) => { assert.ok(mean(at(x, '')) > 8, `${x} is nearly black`); }); if (!frame) for (let i = 0; i < f.length; i += 2) { const a = at(f[i], ''), b = at(f[i + 1], ''); assert.ok(a.some((v, k) => Math.abs(v - b[k]) > 3), `${ids[i / 2]} stands still`); }
  }));
});
