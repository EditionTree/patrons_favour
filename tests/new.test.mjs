import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { TEMPLATES, captionsFrom, create, pictureSize } from '../engine/new.mjs';
import { check, prepare } from '../engine/storyboard.mjs';
import { guard, withheldList } from '../engine/withheld.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), VAULT = path.join(ROOT, 'examples/vault'), JPG = path.join(VAULT, 'Images/bellkeeper.jpg');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'new-test-'));
const out = () => path.join(tmp(), 'project');
/** A vault from { 'Folder/Note.md': 'text' }. Names ending in .jpg get a real picture. */
function vault(files) { const dir = tmp(); fs.mkdirSync(path.join(dir, '.obsidian')); for (const [name, text] of Object.entries(files)) { const f = path.join(dir, name); fs.mkdirSync(path.dirname(f), { recursive: true }); if (text === null) fs.copyFileSync(JPG, f); else fs.writeFileSync(f, text); } return dir; }
const note = (props, body = '') => `---\n${Object.entries(props).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n${body}`;
const onScreen = (b) => b.scenes.flatMap((s) => [s.title, s.subtitle, s.date, ...(s.captions ?? []).map((c) => c.text)]).filter(Boolean).join('\n');

test('every template makes a storyboard that is ready to render, from the example vault', () => {
  for (const [name, from] of [['oneshot', 'Sessions/Session 12.md'], ['intro', 'Sessions/Session 13.md'], ['recap', 'Sessions/Session 13.md'], ['promo', 'Campaign.md']]) {
    const r = create(path.join(VAULT, from), { template: name, out: out() }); assert.deepEqual(r.errors, [], name); assert.ok(r.board.scenes.length >= 4, name); assert.ok(r.project.seconds < 150, `${name}: ${r.project.seconds}`);
    const all = fs.readFileSync(r.file, 'utf8'); for (const secret of ['Thing Below', 'Mawgrim', 'bargain', 'eleven years', 'paid the toll', 'Tam ', 'saltmere', 'bellkeeper.jpg', 'REDACTED', 'warm to drink']) assert.ok(!all.includes(secret), `${name}: ${secret}`);
  }
});
test('the template follows the note when none is named', () => {
  assert.equal(create(path.join(VAULT, 'Campaign.md'), { out: out() }).template, 'promo'); assert.equal(create(path.join(VAULT, 'Sessions/Session 12.md'), { out: out() }).template, 'oneshot'); assert.equal(create(path.join(VAULT, 'Sessions/Session 13.md'), { out: out() }).template, 'intro');
});
test('secrets stay out of every template, wherever they are planted', () => {
  const S = 'ZXSECRET', dir = vault({
    'S.md': note({ type: 'session', title: 'Night', featured: '["[[Ally]]", "[[Hidden]]", "[[Untyped]]", "[[Half]]"]', threat: '"[[Villain]]"', previously: '"[[Last]]"', stakes: 'If Villain wakes, all is lost.', tagline: 'Fear Villain.' }, `${S} loose\n## Premise\nThe town is quiet. It is Villain who waits. ${S} follows the name.\n\nThe lamps burn. %% ${S} %%\n\n> [!gm] ${S}\n\n## Trailer beats\n- A lamp\n- Villain at the door\n## GM Only\n${S}\n![[gm.jpg]]\n`),
    'Last.md': note({ type: 'session', secret: false }, `## Player Safe\nYou opened the gate.\n### GM notes\n${S}\n## GM Only\n${S}`),
    'Ally.md': note({ type: 'npc', secret: false, hook: 'She knows Villain well.', quote: 'Run.', real_name: S }, S),
    'Half.md': note({ type: 'npc', secret: 'yes', hook: S }), 'Hidden.md': note({ type: 'npc', secret: true, hook: S, image: '"[[hidden.jpg]]"' }), 'Villain.md': note({ type: 'npc', secret: true, hook: S }), 'Untyped.md': S, 'gm.jpg': null, 'hidden.jpg': null,
  });
  for (const template of Object.keys(TEMPLATES)) {
    const r = create(path.join(dir, 'S.md'), { template, out: out() }), shown = fs.readFileSync(r.file, 'utf8'); assert.deepEqual(r.errors, []);
    for (const bad of [S, 'Villain', 'Hidden', 'Half', 'images/', 'REDACTED']) assert.ok(!shown.includes(bad), `${template}: ${bad}`); assert.match(shown, /The town is quiet\./);
    const list = fs.readFileSync(path.join(r.dir, 'withheld.json'), 'utf8'); assert.ok(!/Villain|Hidden|Half/i.test(list)); assert.ok(!r.board.scenes.some((s) => s.id === 'threat'));
  }
});
test('a withheld name typed in later is caught, in any case, spacing or punctuation', () => {
  const root = tmp(); fs.writeFileSync(path.join(root, 'withheld.json'), JSON.stringify(withheldList(['The Thing Below', 'Tallow', 'Zoë'], ['Wren Tallow']))); const bad = guard(root);
  for (const t of ['It is THE  THING\nBELOW.', 'the-thing-below’s hour', 'Beware Tallow!', 'Wren Tallow and Tallow', 'ZOE\u0308 sleeps']) assert.ok(bad(t), t); for (const t of ['The thing under us', 'Wren Tallow waits', 'Shallow', '', undefined]) assert.ok(!bad(t), String(t));
  const errors = (s) => check(prepare({ scenes: [s] }, root)).errors.join('\n');
  assert.match(errors({ effect: 'float', seconds: 6, captions: [{ text: 'Tallow wakes', at: 1 }] }), /caption 1: names something you marked secret/); assert.match(errors({ effect: 'title', seconds: 6, title: 'Night', subtitle: 'Return of Tallow' }), /subtitle names something/); assert.ok(!errors({ effect: 'title', seconds: 6, title: 'Tallow' }).includes('Tallow'));
  fs.writeFileSync(path.join(root, 'withheld.json'), '{'); assert.throws(() => guard(root), /damaged/);
});
test('missing details never break a template', () => {
  for (const props of [{}, { stakes: 'x' }, { tagline: 'word '.repeat(60) }, { image: '"[[missing.jpg]]"' }, { featured: '["[[Bare]]"]', threat: '"[[Bare]]"' }, { date: 'soonish' }]) for (const body of ['', '## Premise\n', '## Premise\n' + 'verylongword'.repeat(20) + ' and '.repeat(80)]) {
    const dir = vault({ 'S.md': note({ type: 'session', ...props }, body), 'Bare.md': note({ type: 'npc', secret: false }) });
    for (const template of ['intro', 'promo', 'oneshot']) { const r = create(path.join(dir, 'S.md'), { template, out: out() }); assert.deepEqual(r.errors, [], JSON.stringify([props, body.slice(0, 20), template])); assert.equal(r.board.scenes.at(-1).title, 'S'); }
    assert.throws(() => create(path.join(dir, 'S.md'), { template: 'recap', out: out() }), /needs "previously"/);
  }
});
test('the words are the GM\'s own, and stay on screen long enough', () => {
  const text = 'The *old* **king** is dead, and nobody will say how it happened, because the doors were locked from the inside and the only key was in his hand. Dr. Vane laughed.\n\nHorn and bone\nblood and stone\n\n- One lamp\n- Two doors';
  const c = captionsFrom(text); assert.equal(c.join(' ').replace(/\s+/g, ' '), text.replace(/[*]|^- /gm, '').replace(/\s+/g, ' ')); assert.ok(c.includes('Horn and bone\nblood and stone')); assert.ok(c.every((x) => x.length <= 95), c.join('|'));
  const r = create(path.join(VAULT, 'Campaign.md'), { out: out() }); assert.deepEqual(check(r.project).warnings, []);
});
test('music covers the whole trailer without a gap', () => {
  for (const from of ['Campaign.md', 'Sessions/Session 12.md', 'Sessions/Session 13.md']) {
    const { board: b, project: p } = create(path.join(VAULT, from), { out: out() }), spans = b.music.map((m) => { const at = p.board.scenes.find((s) => s.id === m.scene).start + m.at; return [at, at + m.seconds]; }).sort((x, y) => x[0] - y[0]); let end = 0;
    for (const [x, y] of spans) { assert.ok(x <= end + 1e-6, `${from}: gap at ${end}`); assert.ok(y - x <= 75); end = Math.max(end, y); } assert.ok(end >= p.seconds - .2, `${from}: music ends at ${end} of ${p.seconds}`);
  }
});
test('earlier work and the vault are never written over', () => {
  const dir = out(), from = path.join(VAULT, 'Campaign.md'); create(from, { out: dir }); fs.writeFileSync(path.join(dir, 'trailer.json'), 'edited'); assert.throws(() => create(from, { out: dir }), /already has something in it/); assert.equal(fs.readFileSync(path.join(dir, 'trailer.json'), 'utf8'), 'edited');
  const v = vault({ 'S.md': note({ type: 'session' }) }); assert.throws(() => create(path.join(v, 'S.md'), { out: path.join(v, 'My trailer') }), /inside your vault/); assert.ok(!fs.existsSync(path.join(v, 'My trailer'))); create(path.join(v, 'S.md'), { out: path.join(v, 'trailer-output/one') });
});
test('pictures are measured, tall ones float, and unreadable ones are left out', () => {
  assert.deepEqual(pictureSize(JPG), [2400, 1500]); const f = path.join(tmp(), 'x.png'); fs.writeFileSync(f, 'not a picture'); assert.equal(pictureSize(f), null);
  const png = Buffer.alloc(33); png.writeUInt32BE(0x89504e47); png.writeUInt32BE(400, 16); png.writeUInt32BE(900, 20);
  const dir = vault({ 'S.md': note({ type: 'session', featured: '["[[A]]", "[[B]]"]' }), 'A.md': note({ type: 'npc', secret: false, hook: 'Tall.', image: '"[[tall.png]]"' }), 'B.md': note({ type: 'npc', secret: false, hook: 'Broken.', image: '"[[bad.jpg]]"' }), 'bad.jpg': 'nope' }); fs.writeFileSync(path.join(dir, 'tall.png'), png);
  const r = create(path.join(dir, 'S.md'), { out: out() }), [a, b] = r.board.scenes; assert.equal(a.effect, 'float'); assert.ok(a.image); assert.ok(!b.image); assert.equal(r.problems.length, 1);
});
test('command line: new, then check, and plain errors', () => {
  const run = (...a) => spawnSync('node', [path.join(ROOT, 'engine/cli.mjs'), ...a], { encoding: 'utf8' }), dir = out(), from = path.join(VAULT, 'Sessions/Session 13.md');
  const r = run('new', from, '--template', 'recap', '--out', dir); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /Previously…/); assert.equal(run('check', path.join(dir, 'trailer.json')).status, 0);
  assert.match(run('new', from, '--template', 'opera').stderr, /no template called "opera"/); assert.match(run('new', from, '--colour', 'red').stderr, /don't understand/); assert.match(run('new', 'nope.md').stderr, /No such note/); assert.match(run('vault', 'explode').stderr, /Usage/); assert.equal(run('vault', 'new', path.join(tmp(), 'V')).status, 0);
});
