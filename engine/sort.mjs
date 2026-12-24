// Sorts notes that are already in a vault, such as an import from OneNote, by giving each one a type.
// It adds properties at the top of a note and changes nothing else. Every note is copied first, so it can be undone.
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseNote } from '../skills/trailer/scripts/prepare_source.mjs';
import { KINDS, notesIn, withType } from '../skills/trailer/scripts/setup_vault.mjs';

export class SortError extends Error {}
const slashed = (f) => f.split(path.sep).join('/'), sha = (b) => createHash('sha256').update(b).digest('hex');
const LOCKED = ['EACCES', 'EPERM', 'EBUSY', 'EROFS'];

const FOLDERS = [
  ['pc', /^(?:the )?(?:pcs?|player characters?|players?|(?:the )?party|heroes)$/],
  ['npc', /^(?:npcs?|non.?player characters?|villains?|antagonists?|allies|enemies|people)$/],
  ['location', /^(?:locations?|places?|towns?|cities|city|settlements?|dungeons?|regions?|maps?)$/],
  ['faction', /^(?:factions?|guilds?|organi[sz]ations?|cults?|groups?)$/],
  ['session', /^(?:sessions?|session (?:notes?|recaps?|logs?|prep|plans?)|recaps?|episodes?)$/],
];
/** What a note probably is, from its folder's name or its own, or null. Only plain cases: a wrong guess is worse than none. */
export function guess(note) {
  const parts = note.replace(/\.md$/i, '').toLowerCase().replace(/[_-]+/g, ' ').split('/').map((p) => p.replace(/^[\d. ]+(?=\D)/, '').trim()), name = parts.pop();
  if (/^(?:the )?campaign(?: (?:overview|notes?|summary))?$/.test(name)) return 'campaign';
  if (/^(?:session|episode)\b.*\d/.test(name)) return 'session';
  for (const p of parts.reverse()) for (const [kind, is] of FOLDERS) if (is.test(p)) return kind;
  return null;
}

/** Every note in a vault that could be sorted. locked says why one can't be. */
export function listNotes(vault) {
  return notesIn(vault).map((f) => slashed(path.relative(vault, f))).filter((n) => n !== 'Dashboard/How to use.md').map((note) => {
    const i = note.lastIndexOf('/'), at = { note, name: note.slice(i + 1).replace(/\.md$/i, ''), folder: i < 0 ? '' : note.slice(0, i) };
    let raw; try { raw = fs.readFileSync(path.join(vault, note)); } catch { return { ...at, type: null, guess: null, locked: 'This computer won\'t let me read it.' }; }
    const text = raw.toString('utf8'), { data, error } = parseNote(text), type = typeof data.type === 'string' ? data.type.trim().toLowerCase() : '';
    const locked = !Buffer.from(text).equals(raw) ? 'It isn\'t saved as ordinary text.' : error ? 'Its properties have a mistake in them. Fix it in Obsidian first.' : Array.isArray(data.type) ? 'It has more than one type.' : null;
    return { ...at, type: type || null, guess: type || locked ? null : guess(note), locked };
  }).sort((a, b) => a.folder.localeCompare(b.folder, undefined, { numeric: true }) || a.name.localeCompare(b.name, undefined, { numeric: true }));
}
/** A note's text, for reading while sorting. */
export function readNote(vault, note, limit = 40000) {
  const full = known(vault).get(note); if (!full) throw new SortError('That note isn\'t there any more. Open the vault again.');
  const text = fs.readFileSync(full, 'utf8'); return { note, text: text.slice(0, limit), more: text.length > limit };
}
const known = (vault) => new Map(notesIn(vault).map((f) => [slashed(path.relative(vault, f)), f]));
/** Obsidian, OneDrive or a virus checker can hold a file for a moment. */
function put(file, bytes) { for (let i = 0; ; i++) try { return fs.writeFileSync(file, bytes); } catch (e) { if (i >= 10 || !LOCKED.includes(e.code)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30); } }

/** Give notes their types: changes is [{ note, type }]. Copies of the originals go in backups first. */
export function sortNotes(vault, changes, backups) {
  if (!Array.isArray(changes) || !changes.length) throw new SortError('Choose a type for at least one note first.');
  const files = known(vault), skipped = [], ready = [];
  for (const { note, type } of new Map(changes.map((c) => [c?.note, c ?? {}])).values()) {
    if (!KINDS.includes(type)) throw new SortError('That isn\'t one of the types.');
    const full = files.get(note); if (!full) { skipped.push({ note: String(note), why: 'It isn\'t there any more.' }); continue; }
    try {
      const raw = fs.readFileSync(full), text = raw.toString('utf8'); if (!Buffer.from(text).equals(raw)) { skipped.push({ note, why: 'It isn\'t saved as ordinary text.' }); continue; }
      const r = withType(text, type, { retype: true }); if (r.skip) skipped.push({ note, why: `Its properties need fixing in Obsidian first: ${r.skip}.` }); else if (r.text !== text) ready.push({ note, full, type, raw, next: Buffer.from(r.text) });
    } catch (e) { if (!LOCKED.includes(e.code)) throw e; skipped.push({ note, why: 'This computer won\'t let me read it.' }); }
  }
  if (!ready.length) return { changed: [], skipped, undo: null };
  // Names sort by time, so two sorts in the same instant must not share one.
  const used = new Set(fs.existsSync(backups) ? fs.readdirSync(backups).map((d) => d.slice(0, 23)) : []), stamp = (n) => new Date(n).toISOString().slice(0, 23).replace('T', ' ').replaceAll(':', '-'); let when = Date.now(); while (used.has(stamp(when))) when++;
  const id = `${stamp(when)} ${randomBytes(3).toString('hex')}`, dir = path.join(backups, id), record = { vault, when: Date.now(), files: ready.map(({ note, raw, next }) => ({ note, before: sha(raw), after: sha(next) })) };
  for (const { note, raw } of ready) { const f = path.join(dir, 'notes', note); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, raw, { flag: 'wx' }); }
  fs.writeFileSync(path.join(dir, 'undo.json'), JSON.stringify(record, null, 2) + '\n');
  const changed = []; for (const { note, full, type, next } of ready) try { put(full, next); changed.push({ note, type }); } catch (e) { if (e.code !== 'ENOSPC' && !LOCKED.includes(e.code)) throw e; skipped.push({ note, why: e.code === 'ENOSPC' ? 'The disk is full.' : 'Another program is using it, or it can\'t be changed.' }); }
  return { changed, skipped, undo: lastSort(vault, backups), backup: dir };
}

const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
/** The latest sort of this vault that can still be undone, or null. */
export function lastSort(vault, backups) {
  let ids; try { ids = fs.readdirSync(backups).sort().reverse(); } catch { return null; }
  for (const id of ids) { const r = read(path.join(backups, id, 'undo.json')); if (r?.vault === vault && !r.undone) return { id, when: r.when, count: r.files.length }; } return null;
}
/** Put the notes back as they were. One that has been edited since is left alone, and named. */
export function undoSort(vault, id, backups) {
  if (lastSort(vault, backups)?.id !== id) throw new SortError('There is nothing to undo.');
  const dir = path.join(backups, id), file = path.join(dir, 'undo.json'), r = read(file), files = known(vault), restored = [], kept = [];
  for (const { note, before, after } of r.files) {
    const full = files.get(note); if (!full) { kept.push({ note, why: 'It has been moved, renamed or deleted.' }); continue; }
    try { const now = sha(fs.readFileSync(full)); if (now === before) continue; if (now !== after) { kept.push({ note, why: 'You have edited it since.' }); continue; } const old = fs.readFileSync(path.join(dir, 'notes', note)); if (sha(old) !== before) { kept.push({ note, why: 'Its copy is damaged.' }); continue; } put(full, old); restored.push(note); } catch (e) { if (!e.code) throw e; kept.push({ note, why: 'It couldn\'t be put back.' }); }
  }
  fs.writeFileSync(file, JSON.stringify({ ...r, undone: Date.now() }, null, 2) + '\n'); return { restored, kept, backup: dir };
}
