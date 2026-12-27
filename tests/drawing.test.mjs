import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { CHANGES, curves, flashes, LIMIT, open, placed, shaped, specks, state } from '../engine/drawing.js';
import { ffmpeg, hasFfmpeg } from '../engine/ffmpeg.mjs';
import { READY } from '../engine/ready.js';
import { check, prepare } from '../engine/storyboard.mjs';
import { timed } from '../engine/timing.js';

const needsFfmpeg = { skip: !hasFfmpeg() && 'needs FFmpeg' }, one = (layer, more) => ({ name: 'Test', layers: [].concat(layer), ...more }), wrong = (layer, more) => open(one(layer, more)).wrong.join(' | '), dot = { circle: [100, 100, 50], fill: ['#ffffff'] }, near = (a, b, m) => assert.ok(Math.abs(a - b) < .6, `${m ?? ''} ${a} is not ${b}`);

test('drawing: every ready-made effect passes its own check, and stays quick to draw', () => {
  for (const [id, r] of Object.entries(READY)) { assert.deepEqual(open({ ready: id }).wrong, [], id); assert.deepEqual(open({ name: r.label, layers: r.layers }).wrong, [], `${id}, as an AI would send it`); assert.ok(r.label && r.about && r.words, id); }
});
test('drawing: paths in every style come out as the same curves', () => {
  const ends = (d) => curves(d).map((c) => c.slice(-2).map((v) => typeof v === 'number' ? Math.round(v) : v)); assert.deepEqual(ends('M10 10H30V40L10 40Z'), ends('m10,10h20v30l-20 0z')); assert.deepEqual(ends('M0 0 10 10 20 0'), ends('M0 0L10 10L20 0'));
  const half = curves('M0 0A50 50 0 0 1 100 0'); assert.equal(half.length, 3); near(half[1][5], 50); near(half[1][6], -50, 'a half circle goes over the top'); near(half[2][5], 100); assert.deepEqual(ends('M0 0a50 50 0 01100 0'), ends('M0 0A50 50 0 0 1 100 0'));
  const s = curves('M0 0C0 10 10 10 10 0S20 -10 20 0'); assert.deepEqual(s[2].slice(1, 3), [10, -10]); const q = curves('M0 0Q10 20 20 0T40 0'); near(q[2][2], -13.3);
  for (const bad of ['', 'hello', 'L10 10', 'M10', 'M0 0L5', 'M0 0Z5 5', 'M0 0L1e999 5', 'M0 0;alert(1)', 'M0 0', 'M0 0A5 5 0 2 0 9 9', `M0 0${'L1 1'.repeat(1600)}`]) assert.throws(() => curves(bad), Error, bad);
});
test('drawing: mistakes are refused, in words an AI can act on', () => {
  assert.equal(wrong(dot), ''); assert.match(wrong({ fill: ['#ffffff'] }), /exactly one of path/); assert.match(wrong({ ...dot, path: 'M0 0L9 9' }), /exactly one/); assert.match(wrong({ circle: [1, 2, 3] }), /a fill or a stroke/); assert.match(wrong({ ...dot, fill: ['red'] }), /such as #ffaa33/); assert.match(wrong({ ...dot, fill: ['url(http://x)'] }), /colour/);
  assert.match(wrong({ ...dot, onclick: 'x' }), /has no "onclick"/); assert.match(wrong({ path: 'M0 0L9 9', becomes: 'M0 0L9 9L4 4', stroke: '#ffffff' }), /3 parts|4 parts|same lines/); assert.match(wrong({ ...dot, with: 'nobody' }), /none called "nobody"/); assert.match(wrong([{ ...dot, with: 'b' }, { ...dot, id: 'b' }]), /earlier layer/); assert.match(wrong([{ ...dot, id: 'b', with: 'b' }]), /earlier layer/); assert.match(wrong([{ ...dot, id: 'a' }, { ...dot, id: 'a' }]), /same id/);
  assert.match(wrong({ ...dot, moves: [{ change: 'draw', to: 1, at: 0, takes: 1 }] }), /needs a stroke/); assert.match(wrong({ ...dot, moves: [{ change: 'opacity', to: 7, at: 0, takes: 1 }] }), /from 0 to 1/); assert.match(wrong({ ...dot, moves: [{ change: 'shape', to: 1, at: 0, takes: 1 }] }), /becomes/);
  assert.match(wrong(Array.from({ length: 9 }, () => ({ ...dot, blur: 9 }))), /slow to draw/); assert.match(wrong(Array.from({ length: 8 }, () => ({ ...dot, repeat: { count: 80 } }))), /too many/); assert.match(wrong([{ ...dot, id: 'a', repeat: { count: 80 } }, ...Array.from({ length: 7 }, () => ({ ...dot, with: 'a' }))]), /too many/); assert.match(wrong(Array.from({ length: 33 }, () => dot)), /1 to 32/); assert.equal(open({ name: 'x', layers: [dot], x: 1e9 }).layers.length, 0);
  for (const d of [null, 5, 'x', [], {}, { ready: 'toString' }, { ready: 'rune', layers: [] }, { name: 'x', layers: {} }, { name: 'x', layers: [null] }, one({ specks: {} }), one({ ...dot, moves: 'x' }), one({ ...dot, repeat: { count: 2.5 } })]) { const r = open(d); assert.ok(r.wrong.length, JSON.stringify(d)); assert.deepEqual(r.layers, []); }
});
test('drawing: things move when they should, and follow each other', () => {
  const get = (l) => open(one(l)).layers, [a] = get({ ...dot, moves: [{ change: 'x', from: 10, to: 100, at: .5, takes: 1, how: 'steady' }, { change: 'x', to: 0, at: .8, takes: 0 }] }), x = (t, D = 10) => state(a, t, D).x; assert.deepEqual([x(0), x(5), x(5.5), x(7), x(8)], [10, 10, 55, 100, 0]); assert.equal(x(10.5, 20), 55, 'a longer scene starts it later'); assert.equal(state(get({ ...dot, moves: [{ change: 'x', to: 0, at: .8, takes: 0 }, { change: 'x', from: 1, to: 5, at: 0, takes: 1 }] })[0], 3, 10).x, 5, 'in any order');
  const [p, q] = get([{ ...dot, id: 'p', moves: [{ change: 'x', to: 40, at: 0, takes: 0 }, { change: 'opacity', to: .5, at: 0, takes: 0 }] }, { ...dot, with: 'p', opacity: .5 }]), w = placed(q, 1, 10); assert.equal(w.m[4], 40); assert.equal(w.solid, .25);
  const [r, s] = get([{ ...dot, id: 'r', repeat: { count: 3, step: [100, 0], later: 1 } }, { circle: [100, 100, 5], fill: ['#000000'], with: 'r', within: 'r' }]); assert.equal(s.copies, 3); assert.equal(placed(s, 5, 10, 2).m[4], placed(r, 5, 10, 2).m[4]); assert.equal(s.later, 1);
  const [m] = get({ path: 'M0 0L10 0', becomes: 'M0 0L10 20', stroke: '#ffffff' }); assert.equal(shaped(m, .5)[1][6], 10); for (const [id] of Object.entries(READY)) for (const l of open({ ready: id }).layers) for (let t = 0; t <= 7; t += .25) for (let c = 0; c < l.copies; c++) { const z = placed(l, t, 7, c); assert.ok([...z.m, z.solid].every(Number.isFinite), id); for (const [k, [, lo, hi]] of Object.entries(CHANGES)) assert.ok(z.v[k] >= lo && z.v[k] <= hi); }
  const [e] = get({ specks: { count: 50, area: [0, 0, 100, 0], drift: [900, 0] }, fill: ['#ffffff', '#000000'] }); assert.deepEqual(specks(e, 3), specks(e, 3)); assert.ok(specks(e, 3).every((v) => v.every(Number.isFinite) && v[0] >= 0 && v[0] <= 100 && v[4] < 2));
});
test('drawing: rubbish of any shape is refused, and never breaks the checker', () => {
  let n = 7; const any = () => (n = n * 16807 % 2147483647) / 2147483647, junk = [null, -1, 1e308, NaN, '', 'M0 0', '#fff', [], {}, [1, 2, 3], true, 'a', { count: 5 }], keys = ['id', 'path', 'becomes', 'circle', 'oval', 'specks', 'fill', 'way', 'stroke', 'line', 'opacity', 'blur', 'glow', 'blend', 'pivot', 'with', 'within', 'moves', 'sway', 'repeat'];
  for (let i = 0; i < 4000; i++) { const l = { ...dot }; for (let k = 0; k < 3; k++) l[keys[Math.floor(any() * keys.length)]] = junk[Math.floor(any() * junk.length)]; const r = open(one(l)); assert.ok(Array.isArray(r.wrong)); if (!r.wrong.length) for (const v of [placed(r.layers[0], 1, 5)]) assert.ok(v.m.every(Number.isFinite)); }
});
test('drawing: a storyboard says what is wrong, and gives an effect time to play', () => {
  const errors = (s) => check(prepare({ scenes: [{ id: 'a', effect: 'dark', seconds: 5, ...s }] }, os.tmpdir())).errors.join(' | '); assert.equal(errors({ drawings: [{ ready: 'bats' }] }), ''); assert.match(errors({ drawings: 'x' }), /must be a list/); assert.match(errors({ drawings: [null] }), /set of named values/); assert.match(errors({ drawings: [one({ circle: [1, 1, 1] })] }), /effect "Test": Layer 1 needs a fill/); assert.match(errors({ drawings: Array(LIMIT.drawings + 1).fill({ ready: 'snow' }) }), /at most 3/); assert.match(errors({ ground: ['red', 'x'] }), /two colours/);
  const s = { id: 'a', effect: 'dark', captions: [{ text: 'Hush.' }], drawings: [{ ready: 'rune' }] }; assert.ok(timed(s, 'fast').seconds >= 4.5); assert.ok(timed({ ...s, drawings: undefined }, 'fast').seconds < 4);
});
test('drawing: effects show in the picture, stay the same each time, and one with a mistake is left out', needsFfmpeg, async (t) => {
  const { stills } = await import('../engine/render.mjs'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'draw-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const scene = (id, drawings) => ({ id, effect: 'dark', seconds: 6, ground: ['#000000', '#000000'], drawings }), full = (more) => one({ circle: [960, 540, 300], fill: ['#ffffff'], ...more }), light = (f) => { const b = ffmpeg(['-i', f, '-vf', 'scale=64:36', '-pix_fmt', 'gray', '-f', 'rawvideo', '-']); return b[18 * 64 + 32]; };
  const list = [['empty', []], ['plain', [full()]], ['broken', [full({ blur: 'x' })]], ['soft', [full({ blur: 40 })]], ['lit', [full({ blend: 'light', glow: 30 })]], ['inside', [one([{ circle: [960, 540, 300], fill: ['#ffffff'], id: 'o' }, { path: 'M0 0H1920V1080H0Z', fill: ['#000000'], within: 'o' }])]], ['moved', [full({ moves: [{ change: 'x', to: 900, at: 0, takes: 0 }] })]], ['half', [{ ...full(), strength: .5 }]], ...Object.keys(READY).map((k) => [k, [{ ready: k }]])];
  const p = prepare({ scenes: list.map(([id, d]) => scene(id, d)) }, dir), times = list.map((_, i) => i * 6 + 2.6), a = await stills(p, path.join(dir, 'a'), times), b = await stills(p, path.join(dir, 'b'), times.slice(-4)), at = Object.fromEntries(list.map(([id], i) => [id, light(a[i])]));
  assert.ok(at.empty < 25); assert.ok(at.broken < 25); assert.ok(at.moved < 25); assert.ok(at.inside < 40); for (const k of ['plain', 'soft', 'lit']) assert.ok(at[k] > 200, `${k} ${at[k]}`); assert.ok(at.half > 80 && at.half < 190, `half ${at.half}`); b.forEach((f, i) => assert.ok(fs.readFileSync(f).equals(fs.readFileSync(a.at(i - 4))), 'the same every time'));
  const none = fs.statSync(a[0]).size; Object.keys(READY).forEach((k, i) => { if (k !== 'lightning') assert.ok(fs.statSync(a[8 + i]).size > none * 1.03, `${k} can be seen`); });
});
test('drawing: strong flashing is spotted, and "Reduce flashing" takes it out', needsFfmpeg, async (t) => {
  const all = { path: 'M0 0H1920V1080H0Z', fill: ['#ffffff'] }, strobe = one({ ...all, opacity: .5, sway: [{ change: 'opacity', by: 1, every: .2 }] }), scene = (d, more) => ({ id: 's', effect: 'dark', seconds: 5, drawings: [].concat(d), ...more }), tell = (board) => check(prepare(board, os.tmpdir())).warnings.filter((w) => /seizures/.test(w)).length;
  assert.ok(flashes(scene(strobe)) > 3); assert.equal(tell({ scenes: [scene(strobe)] }), 1); assert.equal(tell({ calm: true, scenes: [scene(strobe)] }), 0); assert.ok(flashes({ effect: 'flow', seconds: 5, flashes: [1, 1.2, 1.4, 1.6] }) > 3);
  for (const id of Object.keys(READY)) for (const seconds of [4.5, 8, 20]) assert.ok(flashes(scene({ ready: id }, { seconds })) <= 3, `${id} stays within the guideline`); assert.ok(flashes(scene({ ready: 'lightning' })) > 0, 'the GM is still told that lightning flashes'); assert.equal(flashes(scene({ ready: 'snow' })), 0);
  const l = open(strobe).layers[0], bolt = open({ ready: 'lightning' }).layers[0]; for (const [x, D] of [[l, 5], [bolt, 5]]) for (let f = 0; f < D * 30; f++) assert.ok(Math.abs(placed(x, (f + 1) / 30, D, 0, true).solid - placed(x, f / 30, D, 0, true).solid) < .05, 'light only ever changes slowly');
  const { stills } = await import('../engine/render.mjs'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'calm-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); const light = (f) => ffmpeg(['-i', f, '-vf', 'scale=1:1', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'])[0], times = Array.from({ length: 13 }, (_, i) => 1.5 + i / 30);
  const swing = async (calm) => { const v = (await stills(prepare({ ...(calm ? { calm } : {}), scenes: [scene(strobe)] }, dir), path.join(dir, `${calm}`), times)).map(light); return Math.max(...v) - Math.min(...v); }; const was = await swing(false), now = await swing(true); assert.ok(was > 60 && now < 8, `${was}, then ${now}`);
});
