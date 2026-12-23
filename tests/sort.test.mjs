import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { guess, lastSort, listNotes, readNote, sortNotes, undoSort } from '../engine/sort.mjs';
import { parseNote, prepare } from '../skills/trailer/scripts/prepare_source.mjs';

/** An invented vault, the way Obsidian Importer leaves one. */
function vault(t, notes) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sort-')), dir = path.join(root, 'Vault'), backups = path.join(root, 'Note backups'); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, '.obsidian'), { recursive: true }); for (const [n, text] of Object.entries(notes)) { const f = path.join(dir, n); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); }
  return { dir, backups, at: (n) => path.join(dir, n), text: (n) => fs.readFileSync(path.join(dir, n), 'utf8') };
}

test('sorting: guesses come from plain folder names and titles only', () => {
  for (const [n, want] of Object.entries({ 'World/NPCs/Mara.md': 'npc', 'Player Characters/Tam.md': 'pc', '02 Locations/Saltmere.md': 'location', 'Factions/The Tide/Oath.md': 'faction', 'Sessions/The storm.md': 'session', 'Session 12 - Fire.md': 'session', 'NPCs/Session 3 notes.md': 'session', 'Campaign overview.md': 'campaign', 'NPCs/Towns/Quay.md': 'location', 'Mara.md': null, 'Characters/Mara.md': null, 'Rules/Session zero.md': null, 'Partying/x.md': null })) assert.equal(guess(n), want, n);
});
test('sorting: only the top of a note changes, and undo restores every byte', (t) => {
  const notes = { 'NPCs/Mara.md': '\uFEFF# Mara\r\n\r\nShe lies. café 🎲\r\n', 'NPCs/Old.md': '---\nplayer: x\ntype: npc\nsecret: false\n---\nBody\n---\nmore', 'Zoë 名.md': 'no newline at the end', 'Empty.md': '', 'Rule.md': 'Text\n\n---\n\nMore' };
  const v = vault(t, notes), r = sortNotes(v.dir, [{ note: 'NPCs/Mara.md', type: 'npc' }, { note: 'NPCs/Old.md', type: 'pc' }, { note: 'Zoë 名.md', type: 'location' }, { note: 'Empty.md', type: 'faction' }, { note: 'Rule.md', type: 'campaign' }], v.backups);
  assert.equal(r.changed.length, 5); assert.deepEqual(r.skipped, []); const types = {};
  for (const [n, was] of Object.entries(notes)) { const { data, error } = parseNote(v.text(n)); assert.equal(error, null, n); types[n] = data.type; const body = was.replace(/^\uFEFF/, ''); if (n !== 'NPCs/Old.md') assert.ok(v.text(n).endsWith(body), n); }
  assert.deepEqual(Object.values(types), ['npc', 'pc', 'location', 'faction', 'campaign']); assert.ok(v.text('NPCs/Mara.md').startsWith('\uFEFF---\r\ntype: npc\r\nsecret: true\r\n')); assert.ok(!/[^\r]\n/.test(v.text('NPCs/Mara.md')));
  assert.match(v.text('NPCs/Old.md'), /^---\nplayer: x\ntype: pc\nsecret: false\nhook:/); assert.ok(v.text('NPCs/Old.md').endsWith('---\nBody\n---\nmore'));
  const u = undoSort(v.dir, r.undo.id, v.backups); assert.equal(u.restored.length, 5); assert.deepEqual(u.kept, []); for (const [n, was] of Object.entries(notes)) assert.equal(v.text(n), was, n); assert.equal(lastSort(v.dir, v.backups), null);
});
test('sorting: undo leaves alone a note that was edited since, and goes back one sort at a time', (t) => {
  const v = vault(t, { 'a.md': 'A', 'b.md': 'B', 'c.md': 'C' }), one = sortNotes(v.dir, [{ note: 'a.md', type: 'npc' }], v.backups), two = sortNotes(v.dir, ['b.md', 'c.md'].map((note) => ({ note, type: 'pc' })), v.backups);
  assert.throws(() => undoSort(v.dir, one.undo.id, v.backups), /nothing to undo/); fs.appendFileSync(v.at('b.md'), '\nmy new line'); const u = undoSort(v.dir, two.undo.id, v.backups);
  assert.deepEqual(u.restored, ['c.md']); assert.equal(u.kept[0].note, 'b.md'); assert.ok(v.text('b.md').endsWith('my new line')); assert.equal(fs.readFileSync(path.join(u.backup, 'notes/b.md'), 'utf8'), 'B'); assert.equal(lastSort(v.dir, v.backups).id, one.undo.id); assert.throws(() => undoSort(v.dir, '../..', v.backups), /nothing to undo/);
});
test('sorting: unreadable notes are left alone and named, and nothing outside the vault is touched', (t) => {
  const bad = Buffer.from([0x4d, 0xe9, 0x0a]), v = vault(t, { 'Old text.md': bad, 'Broken.md': '---\ntype npc\n---\nx', 'Two.md': '---\ntype: [npc, pc]\n---\nx', 'Good.md': 'x', 'Templates/NPC.md': 't', '../outside.md': 'out' }), list = Object.fromEntries(listNotes(v.dir).map((n) => [n.name, n]));
  assert.deepEqual(Object.keys(list).sort(), ['Broken', 'Good', 'Old text', 'Two']); assert.ok(list.Broken.locked && list.Two.locked && list['Old text'].locked && !list.Good.locked);
  const r = sortNotes(v.dir, ['Old text.md', 'Broken.md', 'Two.md', 'Good.md', '../outside.md', 'Templates/NPC.md', 'gone.md'].map((note) => ({ note, type: 'npc' })), v.backups);
  assert.deepEqual(r.changed.map((c) => c.note), ['Good.md']); assert.equal(r.skipped.length, 6); assert.deepEqual(fs.readFileSync(v.at('Old text.md')), bad); assert.equal(v.text('../outside.md'), 'out'); assert.equal(v.text('Templates/NPC.md'), 't');
  assert.throws(() => readNote(v.dir, '../outside.md'), /isn't there/); for (const c of [[], null, [{ note: 'Good.md', type: 'dragon' }], [{ note: 'Good.md', type: '__proto__' }], [null]]) assert.throws(() => sortNotes(v.dir, c, v.backups));
});
test('sorting: an imported session gives a trailer nothing until the GM adds a player-facing heading', (t) => {
  const v = vault(t, { 'Session 1.md': 'The duke is the murderer. [[Mara]] knows.\n\n## Plan\n\nThe duke flees.', 'NPCs/Mara.md': 'Mara is a spy.', '.obsidian/app.json': '{}' }); sortNotes(v.dir, [{ note: 'Session 1.md', type: 'session' }, { note: 'NPCs/Mara.md', type: 'npc' }], v.backups);
  let out; try { out = JSON.stringify(prepare(v.at('Session 1.md'), { vault: v.dir }).source); } catch (e) { out = e.message; } assert.ok(!/duke|murder|Mara|spy/i.test(out), out);
});
