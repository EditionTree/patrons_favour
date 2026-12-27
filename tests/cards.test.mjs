// Fortune cards: when they turn, what can be on them, what the AI and the checks allow, and that a card left face down keeps nothing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { answer } from '../engine/ai.mjs';
import { cardAt, dealt, newCard, setFace, setWay, turnsAt, usualName, wrongCards } from '../engine/cards.js';
import { setLook } from '../engine/looks.js';
import { draft } from '../engine/new.mjs';
import { stills } from '../engine/render.mjs';
import { cues, SOUNDS } from '../engine/sounds.js';
import { check, load } from '../engine/storyboard.mjs';
import { timed } from '../engine/timing.js';
const line = (text) => ({ text, at: 1 }), scene = (more = {}) => ({ id: 'fate', effect: 'cards', cards: [{ who: 'knight' }, { prop: 'crown' }, { place: 'crypt' }], captions: [line('One was taken.'), line('One was given.')], ...more });

test('each card turns with its own words, never before it is dealt, and there is time to see the last', () => {
  for (const pace of ['slow', 'steady', 'fast']) for (const captions of [[], [line('Only one.')], [line('One.'), line('Two.'), line('Three.')]]) {
    const s = timed(scene({ captions }), pace, () => 0), t = turnsAt(s.cards, s.captions); assert.ok(t[0] >= dealt(3) - 1e-9); for (let i = 1; i < 3; i++) assert.ok(t[i] > t[i - 1]); assert.ok(s.seconds >= t[2] + 2, `${pace}: ${s.seconds} against ${t[2]}`);
    s.captions.forEach((c, i) => assert.ok(Math.abs(t[i] - c.at) < .6, 'the words and the turn go together'));
  }
});
test('a card that stays down never shows its face, and keeps nothing to give away', () => {
  for (let t = 0; t < 30; t += .05) assert.ok(cardAt(0, [1.2], 'down', t).turn < .5);
  const c = { who: 'dragon', name: 'The Secret Villain' }; setWay(c, 'down'); assert.ok(!/dragon|Villain/i.test(JSON.stringify(c))); assert.deepEqual(wrongCards([c], () => false, () => false), []); setWay(c, 'up'); assert.equal(c.way, undefined);
});
test('a name nobody typed follows the picture, and one that was typed stays', () => {
  const c = newCard(); setFace(c, { who: 'griffin' }); assert.equal(c.name, 'The Griffin'); assert.equal(usualName(c), c.name); c.name = 'The Last Watcher'; setFace(c, { place: 'crypt' }); assert.equal(c.name, 'The Last Watcher'); assert.equal(c.who, undefined);
});
test('the checks refuse what makes no sense and what gives something away', () => {
  const bad = (cards, secret = () => false) => wrongCards(cards, (p) => p === 'images/a.png', secret).length; assert.equal(bad([{ image: 'images/a.png' }]), 0);
  for (const cards of [undefined, [], Array(4).fill({ prop: 'key' }), [null], [{}], [{ prop: 'key', who: 'knight' }], [{ prop: 'toString' }], [{ who: '../x' }], [{ image: '../secret.png' }], [{ image: 5 }], [{ prop: 'key', way: 'sideways' }], [{ prop: 'key', name: 'x'.repeat(31) }], [{ prop: 'key', name: 'The [REDACTED]' }]]) assert.ok(bad(cards), JSON.stringify(cards));
  assert.equal(bad([{ prop: 'key', name: 'Vexmoor' }], (w) => w === 'Vexmoor'), 1);
});
test('the look brings one card and its sound, heard at each deal and turn, and takes them away again', () => {
  const x = { id: 'a', effect: 'mist', captions: [line('Three fates.')] }; setLook({ style: 'mysterious' }, x, 0, 'cards', []); assert.equal(x.cards.length, 1); x.cards.push(newCard(1), { prop: 'd20', way: 'down' });
  const s = timed(x, 'steady', () => 0), heard = cues([s], [10], 10 + s.seconds, (n) => SOUNDS[n].seconds).filter((c) => c.name === 'card'); assert.equal(heard.length, 5); assert.ok(heard.every((c) => c.at > 10 && c.at < 10 + s.seconds));
  setLook({ style: 'mysterious' }, x, 0, 'mist', []); assert.equal(x.cards, undefined); assert.equal(x.sounds, undefined);
});
test('cards are drawn in every shape, and the picture on one can be the GM\'s own', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-cards-')); fs.mkdirSync(path.join(root, 'images')); fs.copyFileSync(new URL('../examples/drowned-bell-cinematic/images/quay.jpg', import.meta.url), path.join(root, 'images/a.jpg'));
  try {
    const s = timed(scene({ cards: [{ image: 'images/a.jpg', name: 'The Quay' }, { who: 'hydra', way: 'reversed' }, { prop: 'd20', way: 'down' }] }), 'steady', () => 0); fs.writeFileSync(path.join(root, 'trailer.json'), JSON.stringify({ fps: 30, style: 'mysterious', pace: 'steady', scenes: [s] })); const p = load(path.join(root, 'trailer.json')); assert.deepEqual(check(p).errors.filter((e) => /card/i.test(e)), []);
    for (const frame of [undefined, 'phone', 'poster']) { const files = await stills(p, path.join(root, `out-${frame}`), [.02, s.seconds * .8], frame); const size = fs.readdirSync(path.join(root, `out-${frame}`)).filter((f) => /^\d/.test(f)).sort().map((f) => fs.statSync(path.join(root, `out-${frame}`, f)).size); assert.ok(files); assert.ok(size.at(-1) > 40000, `${frame}: ${size}`); }
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('an AI can deal cards, must show one thing on each, and a draft never deals any', async () => {
  const board = { fps: 30, scenes: [{ id: 'a', effect: 'mist', seconds: 5, captions: [{ text: 'Wait here.', at: 1 }] }] }, view = () => ({ board, pictures: [], sounds: [], seconds: 10, errors: [], warnings: [] }), on = { root: () => os.tmpdir(), idle: () => {}, view, edit: (what, f) => ({ change: 1, changed: f(board), view: view() }) }, go = (o) => answer('change_scene', { scene: 'a', what: 'x', ...o }, on), a = () => board.scenes[0], read = async () => (await answer('read_trailer', {}, on)).content[0].text;
  await assert.rejects(go({ cards: [{ prop: 'key' }] }), /Only the cards look/); await go({ look: 'cards', cards: [{ person: 'knight', name: 'The Drowned King' }, { backdrop: 'crypt', turns: 'reversed' }, { turns: 'down', person: 'dragon', name: 'Hidden' }], cloth: 'crimson' });
  assert.deepEqual([a().cards[0].who, a().cards[0].name, a().cards[1].place, a().cards[1].way, a().cards[2].way, a().cloth], ['knight', 'The Drowned King', 'crypt', 'reversed', 'down', 'crimson']); assert.ok(!/dragon|Hidden/.test(JSON.stringify(a().cards))); assert.match(await read(), /"The Drowned King"/);
  for (const [cards, want] of [[[{}], /exactly one/], [[{ prop: 'key', person: 'knight' }], /exactly one/], [[{ picture: 'images/nope.png' }], /picture/i], [[], /1 to 3/], [Array(4).fill({ prop: 'key' }), /1 to 3/], [[{ prop: 'constructor' }], /must be one of/]]) await assert.rejects(go({ cards }), want);
  assert.ok(draft({ session: { type: 'session', title: 'Night', text: '## Premise\nThe cards of fate foretell a dragon. A fortune is told.' }, featured: [] }, 'intro').board.scenes.every((x) => x.effect !== 'cards'));
});
