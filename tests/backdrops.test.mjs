// Painted places, light and weather.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { answer, TOOLS } from '../engine/ai.mjs';
import { filesOf, LIGHTS, MOVES, PLACES, placeFor, PLAIN, setPlace, WEATHER } from '../engine/backdrops.js';
import { ENTRANCES, FIGURES, NEARNESS, ROOMY, STANDS } from '../engine/figures.js';
import { ffmpeg, hasFfmpeg } from '../engine/ffmpeg.mjs';
import { LOOKS, setLook } from '../engine/looks.js';
import { draft } from '../engine/new.mjs';
import { stills } from '../engine/render.mjs';
import { check, ENGINE, NEEDS, prepare } from '../engine/storyboard.mjs';
import { LANDS, timed } from '../engine/timing.js';

const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'place-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; }, needsFfmpeg = { skip: hasFfmpeg() ? false : 'FFmpeg is not installed' };
const errors = (s) => check(prepare({ scenes: [{ seconds: 5, ...s }] }, os.tmpdir())).errors.join('\n');

test('every backdrop has its pictures, a credit and settings that exist', () => {
  const have = fs.readdirSync(path.join(ENGINE, 'backdrops')).filter((f) => f.endsWith('.webp')).map((f) => `backdrops/${f}`), want = Object.keys(PLACES).flatMap((id) => [...filesOf(id), `backdrops/${id}-small.webp`]);
  assert.deepEqual(have.sort(), want.sort());
  for (const [id, p] of Object.entries(PLACES)) { assert.ok(p.label && WEATHER[p.weather], id); assert.equal(p.from.length, 4, id); assert.ok(p.lamps.length <= 6, id); for (const [x, y] of p.lamps) assert.ok(x >= 0 && x <= 1000 && y >= 0 && y <= 563, id); assert.match(fs.readFileSync(path.join(ENGINE, 'backdrops/README.md'), 'utf8'), new RegExp(`/${p.from[3]}\\)`), id); }
  for (const x of PLAIN) assert.ok(Object.hasOwn(NEEDS, x));
});
test('mistakes with a backdrop, light and weather are explained', () => {
  for (const [s, want] of [[{ effect: 'backdrop' }, /needs "place"/], [{ effect: 'backdrop', place: 'constructor' }, /no backdrop called/], [{ effect: 'mist', light: 'noon' }, /no light called "noon"/], [{ effect: 'mist', weather: 'toString' }, /no weather called/], [{ effect: 'backdrop', place: 'city', move: 'spin' }, /no camera move called/], [{ effect: 'mist', who: 'toString' }, /no figure called/], [{ effect: 'mist', who: 'knight', stand: 'up' }, /no place to stand called/], [{ effect: 'mist', who: 'knight', near: '3' }, /no distance called/]]) assert.match(errors(s), want);
  for (const light of Object.keys(LIGHTS)) for (const weather of Object.keys(WEATHER)) assert.equal(errors({ effect: 'backdrop', place: 'coast', light, weather }), '');
});
test('words choose a place only when they name one', () => {
  for (const [t, id] of [['The harbour drowned in a single tide.', 'coast'], ['Deep in the forest, an old grove stirs.', 'forest'], ['A letter waits at the inn.', 'tavern'], ['Something is moving in the crypt.', 'crypt'], ['The necromancer has raised an army.', 'throne'], ['The king wears his crown.', 'palace'], ['The lich king waits.', 'throne'], ['Friends become enemies.', null], ['', null]]) assert.equal(placeFor(t), id, t);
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
test('every figure has its picture and a credit, and a look with no room for one loses it', () => {
  assert.deepEqual(fs.readdirSync(path.join(ENGINE, 'figures')).filter((f) => f.endsWith('.webp')).sort(), Object.keys(FIGURES).flatMap((id) => [`${id}.webp`, `${id}-small.webp`, `${id}-puppet.webp`]).sort());
  for (const [id, f] of Object.entries(FIGURES)) assert.match(fs.readFileSync(path.join(ENGINE, 'figures/README.md'), 'utf8'), new RegExp(`/${f.from[3]}\\)`), id); for (const x of ROOMY) assert.ok(Object.hasOwn(NEEDS, x));
  const x = { effect: 'mist', who: 'knight', stand: 'left', near: 'far', captions: [] }; setLook({}, x, 0, 'dark', []); assert.equal(x.who, 'knight'); setLook({}, x, 0, 'page', []); assert.ok(!('who' in x) && !('stand' in x) && !('near' in x));
});
test('a draft never adds a figure, and an AI can, where there is room', async () => {
  const text = '## Premise\nA cloaked stranger waits at the inn. The knight has not come home.'; assert.ok(draft({ session: { type: 'session', title: 'Night', text }, featured: [] }, 'intro').board.scenes.every((s) => !s.who));
  const board = { fps: 30, scenes: [{ id: 'a', effect: 'mist', seconds: 5, captions: [{ text: 'Wait here.', at: 1 }] }, { id: 'title', effect: 'title', title: 'X', seconds: 5 }] }, view = () => ({ board, pictures: [], sounds: [], seconds: 10, errors: [], warnings: [] }), on = { root: () => os.tmpdir(), idle: () => {}, view, edit: (what, f) => ({ change: 1, changed: f(board), view: view() }) }, go = (o) => answer('change_scene', { scene: 'a', what: 'x', ...o }, on), [a] = board.scenes;
  await assert.rejects(go({ person_near: 'far' }), /nobody in that scene/); await go({ person: 'stranger', person_where: 'left', person_near: 'far' }); assert.deepEqual([a.who, a.stand, a.near], ['stranger', 'left', 'far']); assert.match((await answer('read_trailer', {}, on)).content[0].text, /"person": "stranger"/);
  await go({ person: 'none' }); assert.ok(!('who' in a) && !('stand' in a)); await assert.rejects(go({ look: 'page', person: 'knight' }), /Nobody can stand in the page look/); await assert.rejects(go({ person: 'wizard' }), /must be one of/);
});
test('a figure is drawn in every look with room for one, in every shape, and moves', { ...needsFfmpeg, timeout: 180000 }, async (t) => {
  const dir = tmp(t), who = Object.keys(FIGURES), stand = Object.keys(STANDS), near = Object.keys(NEARNESS), looks = ROOMY.filter((x) => !NEEDS[x].includes('image')), grey = (f) => ffmpeg(['-i', f, '-vf', 'scale=96:96,format=gray', '-f', 'rawvideo', '-']), differ = (a, b) => a.reduce((n, v, i) => n + (Math.abs(v - b[i]) > 6), 0);
  const scenes = [...looks, ...who.map(() => 'backdrop')].map((effect, i) => ({ id: `s${i}`, effect, ...(effect === 'backdrop' ? { place: 'mountains' } : {}), who: who[(i + who.length - looks.length) % who.length], ...(i % 4 === 3 ? { arrive: 'dark' } : {}), stand: stand[i % 3], near: near[(i / 2 | 0) % 3], seconds: 6 }));
  await Promise.all([undefined, 'phone', 'poster'].map(async (frame) => { const [withThem, without] = await Promise.all([scenes, scenes.map(({ who, ...s }) => s)].map((s, i) => stills(prepare({ fps: 30, scenes: s }, dir), path.join(dir, `${frame}${i}`), undefined, frame))); withThem.forEach((f, i) => assert.ok(differ(grey(f), grey(without[i])) > 60, `${scenes[i].who} in ${scenes[i].effect}, ${frame ?? 'wide'}`)); }));
});
test('a figure can come out of the dark, show only its eyes first, or pass by as a shadow', { ...needsFfmpeg, timeout: 180000 }, async (t) => {
  for (const f of Object.values(FIGURES)) assert.ok(f.eyes.length && f.eyes.flat().every((v) => v > 0 && v < 1) && f.glow.length === 3, f.label);
  const bad = check(prepare({ fps: 30, scenes: [{ id: 'a', effect: 'mist', who: 'dragon', arrive: 'leap', seconds: 5 }] }, os.tmpdir())); assert.match(bad.errors.join(), /no way to arrive called "leap"/);
  const x = { effect: 'mist', who: 'dragon', arrive: 'eyes', captions: [] }; setLook({}, x, 0, 'page', []); assert.ok(!('arrive' in x));
  const dir = tmp(t), light = (f) => { const b = ffmpeg(['-i', f, '-vf', 'scale=96:54,format=gray', '-f', 'rawvideo', '-']); return b.reduce((n, v) => n + v, 0) / b.length; }, brightest = (f) => ffmpeg(['-i', f, '-vf', 'crop=iw:ih*.6:0:0,scale=640:-1,format=gray', '-f', 'rawvideo', '-']).reduce((n, v) => Math.max(n, v), 0);
  const f = await stills(prepare({ fps: 30, transition: 'cut', scenes: Object.keys(ENTRANCES).map((arrive) => ({ id: arrive, effect: 'backdrop', place: 'mountains', who: 'dragon', ...(arrive === 'still' ? {} : { arrive }), seconds: 6, fadeIn: 0, fadeOut: 0 })) }, dir), dir, [0, 6, 12, 18].flatMap((a) => [a + 1.2, a + 5.5])), [still, , dark, darkEnd, eyes, eyesEnd, , shadowEnd] = f, at = Object.keys(ENTRANCES);
  assert.deepEqual(at, ['still', 'dark', 'eyes', 'shadow']); assert.ok(light(dark) < light(darkEnd), 'the light reaches it'); assert.ok(light(eyes) < light(eyesEnd) / 3, 'dark at first'); assert.ok(brightest(eyes) > 150, 'but for its eyes'); assert.ok(light(shadowEnd) > light(still), 'and the shadow has gone');
});
test('a die lands on the number chosen, and the words wait for it', { ...needsFfmpeg, timeout: 180000 }, async (t) => {
  const x = { id: 'a', effect: 'mist', captions: [{ text: 'It held.', at: 1 }] }; setLook({}, x, 0, 'roll', []); assert.equal(x.roll, 20); assert.deepEqual(x.sounds.map((s) => s.name), ['dice']);
  for (const pace of ['slow', 'steady', 'fast']) assert.ok(timed(x, pace, () => 0).captions[0].at >= LANDS + .3, pace); const gone = structuredClone(x); setLook({}, gone, 0, 'dark', []); assert.ok(!('roll' in gone) && !('sounds' in gone));
  for (const [roll, ok] of [[1, true], [20, true], [0, false], [21, false], [2.5, false], ['20', false]]) assert.equal(check(prepare({ fps: 30, scenes: [{ id: 'a', effect: 'roll', roll, seconds: 5 }] }, os.tmpdir())).errors.length === 0, ok, String(roll));
  const dir = tmp(t), colour = (f) => ffmpeg(['-i', f, '-vf', 'scale=1:1:flags=area,format=rgb24', '-f', 'rawvideo', '-']), rolls = [20, 1, 7], f = await stills(prepare({ fps: 30, transition: 'cut', scenes: rolls.map((roll) => ({ id: `r${roll}`, effect: 'roll', roll, seconds: 5, fadeIn: 0, fadeOut: 0 })) }, dir), dir, rolls.flatMap((_, i) => [i * 5 + .9, i * 5 + 2])), [a, gold, b, red, , plain] = f.map(colour);
  assert.ok(Math.abs(a[0] - b[0]) < 3 && Math.abs(a[1] - b[1]) < 3, 'the roll gives nothing away'); assert.ok(gold[1] > red[1] * 1.5 && red[0] > red[1] * 2 && gold[0] > plain[0], `${[...gold]} ${[...red]} ${[...plain]}`);
});
