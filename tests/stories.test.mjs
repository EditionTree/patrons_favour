// Stories typed or pasted into the app. Most of these try to get a secret out.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { stories, tidy } from '../engine/stories.mjs';
import { studio } from '../engine/studio.mjs';
import { prepare } from '../skills/trailer/scripts/prepare_source.mjs';

const JPG = fs.readFileSync(fileURLToPath(new URL('../examples/vault/Images/bellkeeper.jpg', import.meta.url)));
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'story-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const who = (name, more) => ({ name, type: 'npc', ...more }), look = (st, r, shown = {}) => prepare(r.note, { vault: r.vault, names: st.names(r.vault), shown });
const parts = (p) => p.blocks.flatMap((b) => b.parts ?? []), page = (r, name) => r.pages.find((p) => p.name === name);
/** Pick everything offered, as a careless person or a tampered request would. */
const all = (r) => ({ main: { picked: parts(r.pages.find((p) => p.as === 'main')).map((x) => x.key), pictures: r.pages.find((p) => p.as === 'main').pictures.map((x) => x.file) }, notes: r.pages.filter((p) => p.as !== 'main').map((p) => ({ note: p.note, as: p.as, unlocked: p.secret && !p.locked, named: p.named, picked: parts(p).map((x) => x.key), pictures: p.pictures.map((x) => x.file) })) });

test('stories: nothing is shown until it is picked, and GM Only text and comments never can be', (t) => {
  const st = stories(tmp(t)), X = 'ZXSECRET', r = st.save(null, { title: 'The "Bell": part 2?', date: 'Friday: 7', text: `The bell rings.\n\n%% ${X}a %% It rings again.\n\n<!-- ${X}b -->\n\n## GM Only\n${X}c\n\n## Next\nThe tide is high.\n\nSecrets\n---\n${X}d ${'long '.repeat(30)}\n\n## Later\nMorning comes.\n\nGM only: ${X}e`, last: `They rowed out. ${X}f %% x %%`.replace(`${X}f`, ''), people: [who('Wren', { known: true, text: `She waits.\n\n## GM Notes\n${X}g` })] });
  const p = look(st, r); assert.equal(p.source.session.title, 'The "Bell": part 2?'); assert.equal(p.source.session.date, 'Friday: 7'); assert.ok(p.pages.every((x) => !parts(x).some((y) => y.picked))); assert.ok(!JSON.stringify(p).replace(/"report":.*/, '').includes(X), 'none of it is even offered');
  const f = look(st, r, all(p)); for (const w of ['The bell rings.', 'It rings again.', 'The tide is high.', 'Morning comes.', 'She waits.', 'They rowed out.']) assert.ok(JSON.stringify(f.source).includes(w), w); assert.ok(!JSON.stringify(f.source).includes(X));
  const forged = look(st, r, { main: { picked: ['a', 'b', 'c', 'd', 'e'].map((k) => `text|${X}${k}`), pictures: ['story.json', '../x.png'] }, notes: [] }); assert.ok(!JSON.stringify(forged.source).includes(X)); assert.deepEqual(forged.images, []);
});
test('stories: a name is secret until the GM says players know it, with its nicknames', (t) => {
  const st = stories(tmp(t)), text = 'Vex: the Cruel came. The Hollow Queen woke. Wren rowed.', r = st.save(null, { title: 'T', text, people: [who('Vex: the Cruel', { also: 'The Hollow Queen, "Vex"', text: 'She lies.', danger: true }), who('Wren', { known: true })] });
  let p = look(st, r); assert.ok(page(p, 'Vex: the Cruel').locked); assert.equal(page(p, 'Vex: the Cruel').as, 'threat'); assert.ok(!page(p, 'Wren').locked); p = look(st, r, all(p)); assert.ok(!/Vex|Cruel|Hollow|lies/.test(JSON.stringify(p.source)), JSON.stringify(p.source)); assert.match(JSON.stringify(p.source), /Wren rowed/);
  const s = r.story; s.people[0].known = true; const now = st.save(r.id, s); assert.equal(now.story.people[0].id, r.story.people[0].id, 'they are still the same person'); p = look(st, now, all(look(st, now))); assert.match(JSON.stringify(p.source), /Vex: the Cruel came/); assert.ok(!/undefined/.test(fs.readFileSync(now.note, 'utf8')));
  const missing = st.save(null, { title: 'T', text: 'x', people: [who('', { known: true, text: 'Someone here.' })] }); assert.ok(look(st, missing).pages[1].locked, 'someone with no name stays secret');
});
test('stories: writing can\'t break out of its place in a note', (t) => {
  const st = stories(tmp(t)), r = st.save(null, { title: 'A"\nsecret: false\ntype: npc\\', date: '" #', text: '---\ntype: npc\n---\nHello there.', people: [who('B"\nsecret: false', { also: 'C"\nsecret: false', text: '---\nsecret: false\n---\nHidden.' })] });
  const p = look(st, r); assert.equal(p.source.session.title, 'A" secret: false type: npc\\'); assert.ok(p.pages[1].locked); assert.ok(!JSON.stringify(look(st, r, { notes: [{ note: p.pages[1].note, picked: ['text|Hidden.'] }] }).source).includes('Hidden'));
  const s = tidy({ title: 5, type: 'constructor', text: null, pictures: ['pictures/../../x.png', '/etc/passwd', 'pictures/aaaaaaaaaaaa.svg', {}], people: [null, { id: '../x', type: 'toString', known: 'yes', danger: 1 }, { danger: true }, { danger: true }] });
  assert.deepEqual([s.type, s.text, s.pictures], ['session', '', []]); assert.ok(s.people.every((p) => /^who-[a-f0-9]{8}$/.test(p.id) && p.type === 'npc' && !p.known)); assert.equal(s.people.filter((p) => p.danger).length, 1);
});
test('stories: pasted paragraphs stay apart, and verse stays together', (t) => {
  const st = stories(tmp(t)), long = 'This is a paragraph that runs on for well over a hundred letters, the way one from a word processor does when it is pasted.', r = st.save(null, { title: 'T', text: `${long}\nThe second one.\nThe third one.\n\nHorn and bone,\nash and stone.` }), blocks = look(st, r).pages[0].blocks;
  assert.deepEqual(blocks.map((b) => [Boolean(b.verse), b.parts.length]), [[false, 1], [false, 1], [false, 1], [true, 2]]);
});
test('stories: keeping, starting the next one, deleting and putting back', (t) => {
  const out = tmp(t), st = stories(out), r = st.save(null, { title: 'One', text: 'They won.', people: [who('Wren', { known: true })] }), pic = st.picture(r.id, JPG, '.jpg'), s = st.save(r.id, { ...r.story, pictures: [pic] }); assert.deepEqual(s.story.pictures, [pic]); assert.deepEqual(look(st, s).pages[0].pictures, [{ file: pic, picked: false }]);
  const n = st.next(r.id); assert.deepEqual([n.story.title, n.story.text, n.story.last, n.story.people[0].name, n.story.pictures], ['', '', 'They won.', 'Wren', [pic]]); assert.notEqual(n.id, r.id); assert.ok(look(st, n).pages.some((p) => p.as === 'previously')); assert.equal(st.list().length, 2);
  st.save(n.id, { ...n.story, last: '', people: [] }); assert.deepEqual(fs.readdirSync(n.vault).filter((f) => f.endsWith('.md')), ['story.md'], 'notes for things taken out go too');
  return (async () => { const gone = await st.remove(r.id); assert.equal(st.list().length, 1); assert.equal(st.deleted()[0].title, 'One'); const back = await st.restore(gone); assert.equal(st.open(back).story.text, 'They won.'); for (const id of ['..', '../x', 'nope', '']) assert.throws(() => st.open(id)); })();
});
test('stories: from writing to a storyboard through the app', async (t) => {
  const out = tmp(t), s = studio({ out }), url = await s.listen(); t.after(() => s.stop()); const base = new URL(url).origin, cookie = (await fetch(url, { redirect: 'manual' })).headers.get('set-cookie').split(';')[0];
  const post = async (name, body, type) => { const r = await fetch(`${base}/api/${name}`, { method: 'POST', headers: { cookie, 'content-type': type ?? 'application/json' }, body: type ? body : JSON.stringify(body) }); return { ok: r.ok, ...(await r.json()) }; };
  assert.equal((await post('story', { story: {} })).ok, false, 'an empty story isn\'t kept'); const r = await post('story', { story: { title: 'The Bell', type: 'oneshot', text: 'A bell rings.\n\nThe miller did it.', people: [who('Odd: name?', { known: true })] } }); assert.ok(r.ok, r.error); assert.equal(r.note.suggest.template, 'oneshot'); assert.equal(r.stories.length, 1);
  assert.equal((await post(`storypicture?id=${r.id}`, 'not a picture', 'image/png')).ok, false); const { picture } = await post(`storypicture?id=${r.id}`, JPG, 'image/jpeg'); const w = await post('story', { id: r.id, story: { ...r.story, pictures: [picture] } });
  const p = await post('players', { vault: w.vault, note: w.note.path }); assert.ok(p.ok, p.error); assert.deepEqual(p.pages.map((x) => x.name), ['The Bell', 'Odd: name?']);
  const made = await post('new', { vault: w.vault, note: w.note.path, shown: { main: { picked: ['text|A bell rings.'], pictures: [picture] }, notes: [{ note: p.pages[1].note, as: 'cast' }] }, template: 'oneshot' }); assert.ok(made.ok, made.error); assert.deepEqual(made.errors, []); const board = JSON.stringify(made.board); assert.match(board, /A bell rings/); assert.match(board, /Odd: name\?/); assert.match(board, /img-01/); assert.ok(!/miller/.test(board));
  const start = await (await fetch(`${base}/api/start`, { headers: { cookie } })).json(); assert.equal(start.projects.length, 1, 'stories aren\'t listed as trailers'); assert.deepEqual(start.vaults, []); assert.equal((await post('players', { vault: w.vault, note: w.note.path })).again, true);
});
