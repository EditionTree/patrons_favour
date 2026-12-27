// Stories typed or pasted into the app, for people who don't keep notes in Obsidian.
// story.json is what the person wrote. From it come ordinary notes in the same folder, so the one spoiler filter reads everything.
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { shelf } from './shelf.mjs';

export const PEOPLE = ['pc', 'npc', 'location', 'faction'], TYPES = ['session', 'oneshot', 'campaign', 'recap'];
const MAIN = 'story.md', LAST = 'last.md', PIC = /^pictures\/[a-f0-9]{12}\.(?:png|jpe?g|webp|gif)$/, ID = /^who-[a-f0-9]{8}$/;
const line = (t, n) => String(t ?? '').replace(/[\s\x00-\x1f\x7f]+/g, ' ').trim().slice(0, n), text = (t, n) => String(t ?? '').replace(/\r\n?|[\v\f\u2028\u2029]/g, '\n').replace(/[\x00-\x08\x0e-\x1f\x7f]/g, '').slice(0, n);

/** What came from the page, with anything unexpected taken out. A name is secret unless the GM said that players know it. */
export function tidy(s, has = () => true) {
  const pics = (x) => [...new Set(Array.isArray(x) ? x : [])].filter((p) => typeof p === 'string' && PIC.test(p) && has(p)).slice(0, 40), seen = new Set(); let danger = false;
  const people = (Array.isArray(s?.people) ? s.people : []).slice(0, 60).map((p) => {
    let id = ID.test(p?.id) && !seen.has(p.id) ? p.id : `who-${randomBytes(4).toString('hex')}`; seen.add(id); const is = p?.danger === true && !danger; danger ||= is;
    return { id, name: line(p?.name, 80), type: PEOPLE.includes(p?.type) ? p.type : 'npc', known: p?.known === true, danger: is, also: line(p?.also, 200), text: text(p?.text, 40000), pictures: pics(p?.pictures) };
  });
  return { title: line(s?.title, 120), type: TYPES.includes(s?.type) ? s.type : 'session', date: line(s?.date, 60), text: text(s?.text, 400000), last: text(s?.last, 400000), pictures: pics(s?.pictures), people };
}
export const empty = (s) => !s.title && !s.date && !s.text.trim() && !s.last.trim() && !s.pictures.length && !s.people.some((p) => p.name || p.text.trim() || p.pictures.length);

const quote = (t) => `"${t.replace(/["\\]/g, '\\$&')}"`;
/** Word and web pages give one line for each paragraph, so there a line break has to count as a new one. */
const spaced = (t) => t.split(/(\n[ \t]*\n)/).map((b) => b.split('\n').some((l) => l.length > 100) ? b.replace(/\n(?![ \t]*(?:=+|-+)[ \t]*(?:\n|$))/g, '\n\n') : b).join('');
// Pictures go first, so a GM Only heading in the writing can't swallow them.
const note = (props, pictures, body) => `---\n${props.filter(Boolean).join('\n')}\n---\n${pictures.map((p) => `![[${p}]]\n`).join('')}\n${spaced(body)}\n`;
/** The notes a story becomes: { file: words }. */
export function notesFrom(s) {
  const people = s.people.filter((p) => p.name || p.text.trim() || p.pictures.length), foe = people.find((p) => p.danger), out = {};
  out[MAIN] = note([`type: ${s.type === 'campaign' ? 'campaign' : 'session'}`, ['oneshot', 'recap'].includes(s.type) && `format: ${s.type}`, s.title && `title: ${quote(s.title)}`, s.date && `date: ${quote(s.date)}`, people.some((p) => !p.danger) && `featured:\n${people.filter((p) => !p.danger).map((p) => `  - "[[${p.id}]]"`).join('\n')}`, foe && `threat: "[[${foe.id}]]"`, s.last.trim() && 'previously: "[[last]]"'], s.pictures, s.text);
  if (s.last.trim()) out[LAST] = note(['type: session'], [], s.last);
  for (const p of people) { const also = p.also.split(',').map((x) => x.trim()).filter(Boolean); out[`${p.id}.md`] = note([`type: ${p.type}`, `secret: ${!p.known || !p.name}`, also.length && `aliases:\n${also.map((x) => `  - ${quote(x)}`).join('\n')}`], p.pictures, p.text); }
  return out;
}
/** What each note is called, since the files have plain names. */
const namesIn = (s) => ({ [MAIN]: s.title || 'Your story', [LAST]: 'Last session', ...Object.fromEntries(s.people.map((p) => [`${p.id}.md`, p.name || 'Someone unnamed'])) });

export function stories(out) {
  const root = path.join(out, 'Stories'), kept = shelf(root, { main: 'story.json', deleted: 'Deleted stories', what: 'story', titleOf: (x) => x.title || 'Untitled story' });
  const read = (dir) => tidy(JSON.parse(fs.readFileSync(path.join(dir, 'story.json'), 'utf8')), (p) => fs.existsSync(path.join(dir, p)));
  const put = (f, t) => { const tmp = `${f}.${process.pid}.tmp`; fs.writeFileSync(tmp, t); for (let i = 0; ; i++) try { fs.renameSync(tmp, f); return; } catch (e) { if (i >= 20 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); } };
  const fresh = () => { const dir = kept.free(new Date().toISOString().slice(0, 10)); fs.mkdirSync(path.join(dir, '.obsidian'), { recursive: true }); return dir; };
  const view = (dir) => ({ id: path.basename(dir), vault: dir, note: path.join(dir, MAIN), story: read(dir) });
  function write(dir, s) {
    s = tidy(s, (p) => fs.existsSync(path.join(dir, p))); const notes = notesFrom(s); put(path.join(dir, 'story.json'), JSON.stringify(s, null, 2) + '\n');
    for (const [f, t] of Object.entries(notes)) put(path.join(dir, f), t); for (const f of fs.readdirSync(dir)) if (/^(?:last|who-[a-f0-9]{8})\.md$/.test(f) && !Object.hasOwn(notes, f)) fs.rmSync(path.join(dir, f), { force: true }); return view(dir);
  }
  return {
    ...kept, open: (id) => view(kept.at(id)),
    /** Keep what was typed. One without an id is new. */
    save: (id, s) => write(id ? kept.at(id) : fresh(), s),
    /** Add a picture that has already been checked, and give back what to call it. */
    picture(id, bytes, ext) { const dir = kept.at(id), name = `pictures/${randomBytes(6).toString('hex')}${ext}`; fs.mkdirSync(path.join(dir, 'pictures'), { recursive: true }); fs.writeFileSync(path.join(dir, name), bytes); return name; },
    /** A new story with the same people and pictures, where this one becomes the last session. */
    next(id) { const from = kept.at(id), s = read(from), dir = fresh(); if (fs.existsSync(path.join(from, 'pictures'))) fs.cpSync(path.join(from, 'pictures'), path.join(dir, 'pictures'), { recursive: true }); return write(dir, { ...s, title: '', date: '', type: s.type === 'oneshot' ? 'session' : s.type, text: '', last: ['campaign', 'recap'].includes(s.type) ? '' : s.text }); },
    /** The real names of the notes in a folder, if it is one of these stories. */
    names(vault) { const dir = path.resolve(vault); if (path.dirname(dir) !== path.resolve(root)) return undefined; try { return namesIn(read(dir)); } catch { return undefined; } },
  };
}
