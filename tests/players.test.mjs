// Choosing what players see by hand. Most of these try to get a secret out.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { create } from '../engine/new.mjs';
import { prepare } from '../skills/trailer/scripts/prepare_source.mjs';
const EXAMPLES = fileURLToPath(new URL('../examples/vault', import.meta.url)), JPG = path.join(EXAMPLES, 'Images/bellkeeper.jpg');
function vault(t, files) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'players-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); fs.mkdirSync(path.join(dir, 'v/.obsidian'), { recursive: true }); for (const [n, text] of Object.entries(files)) { const f = path.join(dir, 'v', n); fs.mkdirSync(path.dirname(f), { recursive: true }); text === null ? fs.copyFileSync(JPG, f) : fs.writeFileSync(f, text); } return { dir: path.join(dir, 'v'), out: path.join(dir, 'out') }; }
const look = (v, shown, note = 'S.md') => prepare(path.join(v.dir, note), { vault: v.dir, shown });
const parts = (p) => p.blocks.flatMap((b) => b.parts ?? []), page = (r, note) => r.pages.find((p) => p.note === note), text = (p) => p.blocks.flatMap((b) => b.heading ?? b.parts.map((x) => x.text)).join('\n');
/** Pick everything a page offers, held or not, as a careless person or a tampered request would. */
const all = (r) => ({ main: { picked: parts(r.pages.find((p) => p.as === 'main')).map((x) => x.key), pictures: r.pages.find((p) => p.as === 'main').pictures.map((x) => x.file) }, notes: r.pages.filter((p) => p.as !== 'main').map((p) => ({ note: p.note, as: p.as, unlocked: p.secret && !p.locked, named: p.named, picked: parts(p).map((x) => x.key), pictures: p.pictures.map((x) => x.file) })) });
const S = '---\ntype: session\n---\n';

test('players: an imported note becomes a trailer from only the sentences picked', (t) => {
  const v = vault(t, { 'S.md': `${S}# Session 4\n\nThe party left the mill at dawn. The miller leads the cult.\n\nThey heard bells under the lake.\n\n![[lake.jpg]]`, 'Mara.md': '---\ntype: npc\nsecret: true\n---\nA ferrywoman with one glove. She drowned her brother.', 'lake.jpg': null });
  const first = look(v, {}); assert.ok(parts(first.pages[0]).length === 3 && !parts(first.pages[0]).some((x) => x.picked), 'nothing is picked for them');
  const shown = { main: { picked: ['text|The party left the mill at dawn.', 'text|They heard bells under the lake.'], pictures: ['lake.jpg'] }, notes: [{ note: 'Mara.md', unlocked: true, named: true, picked: ['text|A ferrywoman with one glove.'] }] };
  const before = fs.readFileSync(path.join(v.dir, 'Mara.md')), r = create(path.join(v.dir, 'S.md'), { vault: v.dir, out: v.out, shown }), all = fs.readFileSync(r.file, 'utf8') + fs.readFileSync(path.join(v.out, 'player-safe-source.md'), 'utf8');
  assert.deepEqual(r.errors, []); for (const w of ['left the mill', 'bells under the lake', 'one glove', '"Mara"', 'images/img-01.jpg']) assert.ok(all.includes(w), w); assert.ok(!/miller|cult|drowned|brother/.test(all)); assert.deepEqual(fs.readFileSync(path.join(v.dir, 'Mara.md')), before);
});
test('players: GM Only text and comments can\'t be picked, however they are disguised', (t) => {
  const X = 'ZXSECRET', v = vault(t, { 'S.md': `${S}Fine. %% ${X}a %% Still fine.\n\n<!-- ${X}b -->\n\n\\<!-- ${X}c -->\n\n&lt;!-- ${X}d --&gt;\n\n> [!gm] note\n> ${X}e\n\n## Scene\nOpen.\n\n## GM Only\n${X}f ![[gm.jpg]]\n\n### Deeper\n${X}g\n\n## Next\nAlso open.\n\n\\## GM Notes\n${X}h\n\n## Then\nOpen too.\n\n## GM&nbsp;Only\n${X}i\n\n## Trailer beats\n- A lamp\n`, 'gm.jpg': null });
  const r = look(v, {}), p = page(r, 'S.md'); assert.ok(!text(p).includes(X), text(p)); assert.deepEqual(p.pictures, []); for (const w of ['Fine.', 'Open.', 'Also open.']) assert.ok(text(p).includes(w), `${w}\n${text(p)}`);
  const forged = { main: { picked: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].flatMap((k) => [`text|${X}${k}`, `text|${X}${k} ![[gm.jpg]]`]).concat('text|Open.'), pictures: ['gm.jpg', '../../etc/passwd', '.obsidian/app.json'] } };
  const f = look(v, forged); assert.equal(f.source.session.text.replace(/\s+/g, ' '), '## Premise Open. ## Trailer beats - A lamp'); assert.deepEqual(f.images, []); assert.ok(!JSON.stringify(f.source).includes(X));
});
test('players: a secret note stays shut until it is unlocked, and its name stays hidden until allowed', (t) => {
  const v = vault(t, { 'S.md': `${S}Vex Tormund came. She met [[Vex Tormund|a tall stranger]]. **Vex** Tormund\\_ laughed. V<b>ex Tormund</b> left. The Hollow Queen woke.\n\nVex\nTormund waits.\n\nBells rang.`, 'Vex Tormund.md': '---\ntype: npc\nsecret: true\naliases: [The Hollow Queen]\nhook: Vex Tormund smiles.\nimage: "[[vex.jpg]]"\n---\nVex Tormund is tall. She carries a lamp.', 'vex.jpg': null });
  const note = 'Vex Tormund.md', shut = look(v, { notes: [{ note, picked: ['text|She carries a lamp.'], pictures: ['vex.jpg'], named: true }] }), p = page(shut, note);
  assert.ok(p.locked && !p.blocks.length && !p.pictures.length); assert.deepEqual([shut.source.featured, shut.images], [[], []]);
  const spoken = (r) => JSON.stringify(r.source); let r = look(v, { notes: [{ note, unlocked: true }] }); assert.ok(!parts(page(r, note)).some((x) => x.picked) && !page(r, note).pictures.some((x) => x.picked) && !page(r, note).named);
  r = look(v, all(r)); assert.ok(!/Vex|Tormund|Hollow|stranger/i.test(spoken(r)), spoken(r)); assert.match(spoken(r), /carries a lamp/); assert.match(spoken(r), /Bells rang/); assert.equal(r.source.featured[0].name, ''); assert.ok(!/vex/i.test(spoken(r)));
  r = look(v, { ...all(r), notes: [{ note, unlocked: true, named: true }] }); r = look(v, all(r)); assert.match(spoken(r), /Vex Tormund is tall/); assert.ok(!/Hollow Queen/.test(spoken(r)), 'its other names stay secret'); assert.ok(r.secretNames.includes('The Hollow Queen'));
});
test('players: hiding an ordinary note\'s name hides it everywhere, and one note can\'t free another\'s name', (t) => {
  const v = vault(t, { 'S.md': `${S}Mara rows. The bell rings.`, 'Mara.md': '---\ntype: npc\nsecret: false\nhook: She rows alone.\n---\nMara hums.', 'x/Twin.md': '---\ntype: npc\nsecret: true\naliases: Mara\n---\nx' });
  const go = (named) => { const r = look(v, { main: {}, notes: [{ note: 'Mara.md', named }] }); return look(v, all(r)); };
  assert.ok(!/Mara/.test(JSON.stringify(go(false).source))); const r = go(true); assert.ok(r.secretNames.includes('Mara')); assert.equal(r.source.featured[0].hook, 'She rows alone.'); assert.equal(r.source.featured[0].name, '[REDACTED]');
});
test('players: "trailer: false", broken properties and unsorted notes', (t) => {
  const v = vault(t, { 'S.md': `${S}[[No]] [[Broken]] [[Loose]]`, 'No.md': '---\ntype: npc\ntrailer: false\n---\nnever this', 'Broken.md': '---\ntype npc\n---\nnor this', 'Loose.md': 'maybe this' }), notes = ['No.md', 'Broken.md', 'Loose.md'].map((note) => ({ note, unlocked: true, named: true, picked: ['text|never this', 'text|nor this', 'text|maybe this'] }));
  const r = look(v, { notes }); assert.ok(page(r, 'No.md').never && page(r, 'Broken.md').never); assert.deepEqual(r.source.featured.map((n) => n.text), ['maybe this']); assert.ok(page(look(v, { notes: notes.map(({ unlocked, ...n }) => n) }), 'Loose.md').locked); assert.equal(look(v, {}).pages.length, 1); assert.equal(look(v, { notes: [] }).mentions.length, 3);
});
test('players: a note already marked up starts as it always did', () => {
  for (const [note, template] of [['Sessions/Session 12.md', 'oneshot'], ['Sessions/Session 13.md', 'intro'], ['Sessions/Session 13.md', 'recap'], ['Campaign.md', 'promo']]) {
    const file = path.join(EXAMPLES, note), dir = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'players-')), 'out'), said = (r) => r.board.scenes.map((s) => (s.captions ?? []).map((c) => c.text)).flat();
    const plain = prepare(file, { vault: EXAMPLES }).source, r = prepare(file, { vault: EXAMPLES, shown: {} }), shown = all(r); for (const n of [shown.main, ...shown.notes]) { delete n.picked; delete n.pictures; }
    const a = create(file, { template, length: 60, out: dir() }), b = create(file, { template, length: 60, out: dir(), shown }); assert.deepEqual(b.errors, []);
    for (const w of ['Thing Below', 'Mawgrim', 'bargain', 'eleven years', 'paid the toll', 'bellkeeper.jpg']) assert.ok(!JSON.stringify([r.source, b.board]).includes(w), `${note}: ${w}`);
    assert.deepEqual(r.source.featured.map((n) => [n.name, n.hook, n.quote]).sort(), plain.featured.map((n) => [n.name, n.hook, n.quote]).sort(), note); assert.deepEqual(said(b).sort(), said(a).sort(), `${note} ${template}`);
  }
});
test('players: last session, recap, danger, hidden names and pictures alone all make a trailer', (t) => {
  const v = vault(t, { 'S.md': `${S}The gate is open.`, 'Old.md': `${S}You stole the key. The guard saw. Nobody spoke. Rain fell. You ran.`, 'P.md': '---\ntype: npc\nsecret: true\nimage: "[[p.jpg]]"\n---\nIt waits.', 'p.jpg': null }), old = { note: 'Old.md', picked: ['You stole the key.', 'Nobody spoke.', 'Rain fell.', 'You ran.'].map((x) => `text|${x}`) }, main = { picked: ['text|The gate is open.'] };
  let n = 0; const go = (o) => { const r = create(path.join(v.dir, 'S.md'), { vault: v.dir, out: `${v.out}${n++}`, ...o }); assert.deepEqual(r.errors, []); return JSON.stringify(r.board); };
  const recap = go({ template: 'recap', shown: { main, notes: [old] } }); assert.match(recap, /You stole the key/); assert.match(recap, /You ran/); assert.ok(!/guard/.test(recap));
  const foe = go({ shown: { main, notes: [{ note: 'P.md', as: 'threat', unlocked: true, named: false, picked: ['text|It waits.'], pictures: ['p.jpg'] }] } }); assert.match(foe, /"id":"threat"/); assert.match(foe, /It waits/); assert.match(foe, /images\/img-01/);
  assert.match(go({ shown: { main, notes: [{ note: 'P.md', unlocked: true, named: false, picked: [], pictures: ['p.jpg'] }] } }), /images\/img-01/, 'a picture with no words');
  assert.throws(() => create(path.join(v.dir, 'S.md'), { template: 'recap', vault: v.dir, out: v.out, shown: { main, notes: [{ ...old, picked: [] }] } }), /highlight something in the last session/); assert.throws(() => look(v, { notes: [old, { note: 'S.md' }, { note: 'P.md', as: 'previously' }] }), /Only one/);
});
