// A GM's own characters: keeping them, using them in a trailer, and drawing them everywhere a figure can go.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { characters } from '../engine/characters.mjs';
import { setFace } from '../engine/cards.js';
import { hasFfmpeg } from '../engine/ffmpeg.mjs';
import { enrol, figureOf, OWN_ID, PARTS, wrongPeople } from '../engine/figures.js';
import { merge } from '../engine/merge.mjs';
import { create } from '../engine/new.mjs';
import { carried, puppetOf, turned } from '../engine/puppets.js';
import { render, stills } from '../engine/render.mjs';
import { check, prepare } from '../engine/storyboard.mjs';
import { studio } from '../engine/studio.mjs';

const VAULT = fileURLToPath(new URL('../examples/vault', import.meta.url)), tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cast-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
/** A small PNG: a block of one colour standing in empty space. */
function png([r, g, b], w = 60, h = 120) {
  const row = Buffer.alloc(w * 4 + 1), raw = []; for (let x = 10; x < w - 10; x++) row.set([r, g, b, 255], x * 4 + 1); for (let y = 0; y < h; y++) raw.push(row);
  const part = (name, d) => { const n = Buffer.from(name), out = Buffer.alloc(d.length + 12); out.writeUInt32BE(d.length); n.copy(out, 4); d.copy(out, 8); out.writeUInt32BE(zlib.crc32(Buffer.concat([n, d])), d.length + 8); return out; }, head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(Buffer.concat(raw))), part('IEND', Buffer.alloc(0))]).toString('base64');
}
const LOOK = { wide: 500, mid: 250, beast: false, parts: [{ kind: 'strike', cut: [[0, 200], [250, 200], [250, 400], [0, 400]], at: [250, 300] }] }, sent = (o = {}) => { const p = png(o.colour ?? [40, 220, 60]); return { name: 'Captain Vey', look: LOOK, recipe: { box: [0, 0, 1, 1] }, pictures: { picture: p, image: p, puppet: png([10, 5, 5]), small: p }, ...o }; };

test('a character is kept, changed and deleted, and only real pictures are taken', async (t) => {
  const c = characters(tmp(t)), id = c.keep(sent({ name: ' Captain\n Vey ' })); assert.match(id, OWN_ID); const [one] = c.list(); assert.deepEqual([one.id, one.name, one.eyes], [id, 'Captain Vey', false]); assert.deepEqual(c.open(id).recipe, { box: [0, 0, 1, 1] });
  assert.ok(c.file(id, 'small')); for (const k of ['character.json', '../character.json', 'nothing', undefined]) assert.equal(c.file(id, k), null); for (const bad of ['../x', 'own-zz', '', null]) { assert.equal(c.file(bad, 'small'), null); assert.throws(() => c.open(bad)); }
  assert.equal(c.keep(sent({ id, name: 'Admiral Vey' })), id); assert.notEqual(c.list()[0].made, one.made); assert.equal(c.list()[0].name, 'Admiral Vey'); assert.equal(fs.readdirSync(path.dirname(c.file(id, 'small'))).length, 5, 'the old pictures are gone');
  assert.throws(() => c.keep(sent({ name: ' ' })), /name/); assert.throws(() => c.keep(sent({ pictures: { ...sent().pictures, image: Buffer.from('<svg onload="x()">').toString('base64') } })), /didn't come through/); assert.throws(() => c.keep(sent({ look: { ...LOOK, parts: [{ kind: 'wing', cut: LOOK.parts[0].cut, at: [0, 0] }] } })), /moving parts/); assert.throws(() => c.keep(sent({ look: { wide: 'a' } }))); assert.equal(c.list().length, 1, 'nothing is left behind by one that is refused');
  await c.forget(id); assert.deepEqual(c.list(), []);
});
test('anything wrong with a trailer\'s own characters is said in plain words', () => {
  const p = { label: 'Vey', image: 'people/own-0123456789-ab.webp', puppet: 'people/own-0123456789-ab-puppet.webp', ...LOOK }, id = 'own-0123456789'; assert.deepEqual(wrongPeople({ [id]: p }, () => true), []); assert.match(wrongPeople({ [id]: p }, () => false)[0], /missing/);
  for (const x of [{ image: '../secret.png' }, { image: 'images/a.png' }, { label: '' }, { label: 'x'.repeat(41) }, { wide: 0 }, { wide: null }, { mid: 900 }, { eyes: [[2, 0]] }, { eyes: 'no' }, { parts: [{}] }, { parts: Array(9).fill(LOOK.parts[0]) }]) assert.equal(wrongPeople({ [id]: { ...p, ...x } }, () => true).length, 1, JSON.stringify(x)); assert.ok(wrongPeople([], () => true).length && wrongPeople({ knight: p }, () => true).length && wrongPeople({ [id]: null }, () => true).length);
});
test('a character\'s arm swings towards whoever they face, and a figure facing right leans the same way', (t) => {
  const id = 'own-0123456789', arm = (cut, at) => { enrol({ [id]: { label: 'Vey', image: 'a', puppet: 'b', ...LOOK, parts: [{ kind: 'strike', cut, at }] } }); return puppetOf(id).parts[0]; }; t.after(() => enrol());
  const ahead = (cut, at) => { const p = arm(cut, at), [x, y] = [0, 1].map((k) => cut.reduce((n, c) => n + c[k], 0) / cut.length - at[k]), a = turned(p, { who: id, go: 0, wind: 0, hit: 1, beat: 0 }, 0), was = turned(p, { who: id, go: 0, wind: 0, hit: 0, beat: 0 }, 0); return x * Math.cos(a) - y * Math.sin(a) < x * Math.cos(was) - y * Math.sin(was); };
  assert.ok(ahead([[240, 60], [260, 60], [260, 280], [240, 280]], [250, 300]), 'from above'); assert.ok(ahead([[240, 320], [260, 320], [260, 540], [240, 540]], [250, 300]), 'from below'); for (const kind of Object.keys(PARTS)) { enrol({ [id]: { label: 'Vey', ...LOOK, parts: [{ kind, cut: LOOK.parts[0].cut, at: [250, 300] }] } }); assert.ok(Number.isFinite(turned(puppetOf(id).parts[0], { who: id, go: 1, wind: 1, hit: 1, beat: 1 }, 2)), kind); }
  const lean = (who) => carried({ who, go: 0, wind: 0, hit: 1, fallen: 0 }, 0).tip; assert.ok(lean('stranger') < 0 && lean('traveller') > 0, 'the traveller\'s picture is turned round, so their lean is too'); enrol({ [id]: { label: 'Captain Vey', ...LOOK } }); const c = { prop: 'crown', name: 'The Crown' }; setFace(c, { who: id }); assert.equal(c.name, 'Captain Vey'); assert.ok(figureOf(id).blind);
});
test('two sets of changes can each bring somebody in', () => {
  const s = (id, who) => ({ id, effect: 'mist', ...(who ? { who } : {}) }), was = { scenes: [s('a'), s('b')] }, m = merge(was, { scenes: [s('a', 'own-1'), s('b')], people: { 'own-1': 1 } }, { scenes: [s('a'), s('b', 'own-2')], people: { 'own-2': 2 } }); assert.deepEqual(m.board.people, { 'own-1': 1, 'own-2': 2 });
});
test('the Studio keeps a character, puts them in a trailer, and drops them when no scene shows them', { skip: !hasFfmpeg() && 'needs FFmpeg' }, async (t) => {
  const out = tmp(t); create(path.join(VAULT, 'Campaign.md'), { vault: VAULT, out: path.join(out, 'demo'), mood: 'epic', pace: 'fast', length: 30, voice: 'none' }); const s = studio({ out }), url = new URL(await s.listen()); t.after(() => s.stop());
  const ask = (p, body, cookie) => new Promise((ok, bad) => { const q = http.request(new URL(p, url), { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) } }, (r) => { const d = []; r.on('data', (x) => d.push(x)); r.on('end', () => { const b = Buffer.concat(d); let json; try { json = JSON.parse(b); } catch { /* not JSON */ } ok({ status: r.statusCode, headers: r.headers, json }); }); }); q.on('error', bad); q.end(body && JSON.stringify(body)); }), cookie = (await ask(url.pathname + url.search)).headers['set-cookie'][0].split(';')[0], go = (p, b) => ask(p, b, cookie);
  assert.equal((await ask('/api/character', sent())).status, 403); const { id, characters: list } = (await go('/api/character', sent())).json; assert.equal(list.length, 1); const start = (await go('/api/start')).json; assert.ok(start.characters, JSON.stringify(start).slice(0, 300)); assert.equal(start.characters[0].name, 'Captain Vey'); assert.equal((await go(`/character/${id}/small`)).headers['content-type'], 'image/png'); for (const p of [`/character/${id}/character.json`, `/character/${id}/..%2Fcharacter.json`, '/character/..%2Fdemo/small', '/character/']) assert.equal((await go(p)).status, 404, p);
  assert.equal((await go('/api/usecharacter', { id })).status, 409, 'no trailer is open'); const v = (await go('/api/open', { id: 'demo' })).json, { person } = (await go('/api/usecharacter', { id })).json, [a] = v.board.scenes; assert.equal((await go(`/project/${person.image}`)).status, 200);
  const put = (x, people) => go('/api/save', { board: { ...v.board, people, scenes: [{ ...a, ...x }, ...v.board.scenes.slice(1)] }, changed: [a.id] }); assert.equal((await put({ effect: 'mist', who: id }, {})).status, 400, 'a scene can\'t show somebody the trailer doesn\'t have');
  let r = (await put({ effect: 'mist', who: id }, { [id]: person })).json; assert.deepEqual(r.errors, []); assert.deepEqual(Object.keys(r.board.people), [id]); assert.equal((await put({ effect: 'mist', who: id }, { [id]: { ...person, image: 'trailer.json' } })).status, 400); await go('/api/forgetcharacter', { id }); assert.deepEqual((await go('/api/project')).json.errors, [], 'the trailer has its own copy'); r = (await put({ effect: 'mist', who: undefined }, { [id]: person })).json; assert.equal(r.board.people, undefined);
});
test('a character is drawn wherever a figure can go, and changing them draws their scenes again', { skip: !hasFfmpeg() && 'needs FFmpeg' }, async (t) => {
  const out = tmp(t), dir = path.join(out, 'demo'); fs.mkdirSync(dir); const c = characters(out), id = c.keep(sent()), board = (people, who) => ({ fps: 30, style: 'epic', transition: 'cut', ...(people ? { people } : {}), scenes: [{ id: 'a', effect: 'backdrop', place: 'crypt', who, stand: 'middle', near: 'middle', seconds: 1 }, { id: 'b', effect: 'puppets', play: 'journey', lead: who ?? 'knight', seconds: 1 }, { id: 'c', effect: 'cards', cards: [who ? { who, name: 'Vey' } : { prop: 'crown', name: 'Crown' }], seconds: 3 }, { id: 'd', effect: 'book', book: { place: 'forest', front: 'forest', ...(who ? { left: who } : {}) }, seconds: 3 }].map((s) => ({ ...s, captions: [], fadeIn: 0, fadeOut: 0 })) });
  const with1 = board({ [id]: c.use(id, dir).person }, id), at = [.6, 1.5, 4.7, 7.7]; assert.deepEqual(check(prepare(with1, dir)).errors, []); assert.match(check(prepare({ ...with1, people: {} }, dir)).errors.join(), /no figure called/);
  const [mine, none] = [path.join(out, 'mine'), path.join(out, 'none')]; await stills(prepare(with1, dir), mine, at); await stills(prepare(board(null), dir), none, at); const files = fs.readdirSync(mine).filter((f) => f !== 'contact-sheet.jpg'); assert.equal(files.length, 4); for (const f of files) assert.ok(!fs.readFileSync(path.join(mine, f)).equals(fs.readFileSync(path.join(none, f))), f);
  const short = (b) => ({ ...b, scenes: [{ ...b.scenes[0], seconds: 1 }, { id: 'z', effect: 'title', title: 'Z', seconds: 1 }] }), go = async (b) => (await render(prepare(short(b), dir), path.join(dir, 'o.mp4'))).changed; assert.equal(await go(with1), 2); assert.equal(await go(with1), 0); c.keep(sent({ id, colour: [220, 40, 40] })); assert.equal(await go(board({ [id]: c.use(id, dir).person }, id)), 1);
});
