// The start page and its two tools, vault setup and the trailer Studio, on this computer.
// It listens only to this machine, and only to a browser that opened the link it printed.
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { CANVAS } from '../skills/trailer/scripts/dashboard.mjs';
import { dashboard, newVault } from '../skills/trailer/scripts/setup_vault.mjs';
import { prepare as filter, parseNote, secretReason } from '../skills/trailer/scripts/prepare_source.mjs';
import { PLACES } from './backdrops.js';
import { QUALITIES } from './frames.js';
import { ENTRANCES, everyone, NEARNESS, shownIn, STANDS, wrongPeople } from './figures.js';
import { wrongBook } from './book.js';
import { CLOTHS, wrongCards } from './cards.js';
import { LAMPS, LAND, PLAYS } from './puppets.js';
import { BEGINS } from './trace.js';
import { ffmpeg, hasFfmpeg } from './ffmpeg.mjs';
import * as narrator from './narrator.mjs';
import { answer, hush, NotAllowed } from './ai.mjs';
import { promptFor, useAnswer } from './chatbot.mjs';
import { CantOpen, openDocument } from './document.mjs';
import { DISCORD, SHARED, shared as copies, shrink } from './share.mjs';
import { VERSION } from './updates.mjs';
import { flashes } from './drawing.js';
import { extension, settings } from './extension.mjs';
import { merge } from './merge.mjs';
import { create, pictureSize, restyle, suggest, TEMPLATES } from './new.mjs';
import { OWN, score, SHORTEST } from './score.mjs';
import { shelf } from './shelf.mjs';
import { lastSort, listNotes, readNote, sortNotes, undoSort } from './sort.mjs';
import { campaigns, cardPictures } from './campaigns.mjs';
import { characters } from './characters.mjs';
import { empty, stories, tidy } from './stories.mjs';
import { check, ENGINE, inside, NEEDS, prepare, SFX } from './storyboard.mjs';
import { guard } from './withheld.mjs';
import { ENDS, FLOWS, FONTS, LENGTHS, PACES, STYLES, TRANSITIONS, VOICES } from './styles.js';
import { timed } from './timing.js';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.ico': 'image/x-icon', '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4', '.wav': 'audio/wav', '.webm': 'audio/webm', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.flac': 'audio/flac' };
const HEARD = { 'audio/webm': '.webm', 'audio/ogg': '.ogg', 'audio/mp4': '.m4a', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/mpeg': '.mp3', 'audio/x-m4a': '.m4a', 'audio/flac': '.flac', 'audio/x-flac': '.flac' };
class Refused extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const readJson = (f, fallback) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fallback; } };
/** Write whole or not at all, so closing the Studio mid-save can't lose a storyboard. */
function writeJson(file, value) {
  const tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n');
  // On Windows, a virus checker or OneDrive can hold a file for a moment.
  for (let i = 0; ; i++) try { fs.renameSync(tmp, file); return; } catch (e) { if (i >= 20 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); }
}
const one = (v) => String((Array.isArray(v) ? v[0] : v) ?? '');

/** Session and campaign notes in a vault, newest first. Secret ones are named only by their reason. */
export function notesIn(vault) {
  const out = [], walk = (dir, depth) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name); if (e.name.startsWith('.') || e.name === 'node_modules' || /^(Templates|trailer-output.*)$/.test(e.name)) continue;
      if (e.isDirectory()) { if (depth < 8) walk(f, depth + 1); continue; } if (!e.isFile() || !/\.md$/i.test(e.name)) continue;
      const n = parseNote(fs.readFileSync(f, 'utf8')), type = one(n.data.type).toLowerCase(); if (!['session', 'campaign'].includes(type)) continue;
      const why = secretReason(n, n.body); out.push({ path: f, name: e.name.replace(/\.md$/i, ''), title: one(n.data.title), date: one(n.data.date), type, recap: Boolean(one(n.data.previously)), blocked: why ? 'This note is marked secret.' : null, suggest: suggest(n.data) });
    }
  };
  walk(vault, 0); return out.sort((a, b) => (b.type === 'campaign') - (a.type === 'campaign') || b.date.localeCompare(a.date) || b.name.localeCompare(a.name, undefined, { numeric: true }));
}

/** Why a name can't be a folder on Windows or Mac, or null. */
export function badName(name) {
  if (!name) return 'Give the folder a name.';
  if (name.length > 80) return 'That folder name is too long. Keep it under 80 characters.';
  if (/[<>:"/\\|?*\x00-\x1f]/.test(name)) return 'A folder name can\'t contain any of these: < > : " / \\ | ? *';
  if (/^\.|[. ]$/.test(name)) return 'A folder name can\'t begin or end with a full stop.';
  return /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(name) ? 'Windows keeps that name for itself. Choose another.' : null;
}
/** The vault a folder is inside, or null. */
function vaultAround(dir) { for (let d = dir; ; d = path.dirname(d)) { if (fs.existsSync(path.join(d, '.obsidian'))) return d; if (path.dirname(d) === d) return null; } }
/** Where people keep documents. On Windows, OneDrive often takes the folder over. */
const documents = () => [process.env.DM_DOCUMENTS, process.env.OneDrive && path.join(process.env.OneDrive, 'Documents'), path.join(os.homedir(), 'Documents'), os.homedir()].find((d) => d && fs.existsSync(d));

const EXAMPLE = path.join(ENGINE, '../examples/vault');

/** How far to turn a track up or down so it sits as loud as the bundled music. Quiet passages don't count, and nothing is pushed until it breaks up. */
function levelOf(b) {
  const a = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length - b.length % 4)), parts = []; let peak = 1e-6; for (let i = 0; i < a.length; i += 3200) { let e = 0; const n = Math.min(3200, a.length - i); for (let k = 0; k < n; k++) { const x = a[i + k]; e += x * x; if (Math.abs(x) > peak) peak = Math.abs(x); } parts.push(e / n); }
  const mean = (x) => x.reduce((p, c) => p + c, 0) / x.length, all = mean(parts), heard = mean(parts.filter((e) => e >= all / 10)), db = (x) => 10 * Math.log10(x); return all < 1e-9 ? null : +Math.max(-20, Math.min(-20 - db(heard), 3 - 2 * db(peak))).toFixed(1);
}
const within = (v, a, b) => Math.max(a, Math.min(b, Number.isFinite(v) ? v : a)), flat = (t, n) => String(t ?? '').replace(/[\s\x00-\x1f]+/g, ' ').trim().slice(0, n);

/** present(n) is told how many pages are open each time that changes. news() looks for a later version; without it, nothing is asked. */
export function studio({ out = path.resolve('trailer-output'), data = out, keys = data, log = () => {}, present = () => {}, news = async () => null } = {}) {
  const pages = new Set(), tellPages = (what, value) => { for (const r of pages) r.write(`event: ${what}\ndata: ${JSON.stringify(value)}\n\n`); };
  // Every saved storyboard gets a number, so a page that was open while an AI made a change can be caught up without losing either.
  let rev = 0; const past = new Map(), mark = (b) => { past.set(++rev, { project, text: JSON.stringify(b) }); if (past.size > 80) past.delete(past.keys().next().value); return rev; };
  // The trailer an AI may work on, the key it uses, and the changes it has made. All gone when the program closes.
  let shared = null, pass = null, aiChanges = [], greeted = null;
  const token = randomBytes(24).toString('hex'), prefs = path.join(out, 'studio.json'), made = shelf(out), written = stories(out), looks = campaigns(out), cast = characters(out), sending = new Set(); let project = null, job = null;
  const lengths = new Map();
  /** Seconds of sound in a recording. Browser recordings don't say, so it is decoded and counted. */
  const seconds = (root, file) => { const f = inside(root, file); if (!f) return 0; const key = `${f}|${fs.statSync(f).mtimeMs}`; if (!lengths.has(key)) { try { lengths.set(key, ffmpeg(['-i', f, '-vn', '-ac', '1', '-ar', '8000', '-f', 'f32le', '-']).length / 32000); } catch { lengths.set(key, 0); } } return lengths.get(key); };
  const file = () => path.join(project, 'trailer.json');
  const need = () => { if (!project) throw new Refused('Open a trailer first.', 409); return project; };
  const board = () => { const b = readJson(file(), null); if (!b || typeof b !== 'object') throw new Refused('trailer.json is missing or damaged.'); if (Array.isArray(b.scenes)) b.scenes.forEach((s, i) => { if (s) s.id ??= `scene-${i + 1}`; }); return b; };
  const measured = (b) => (c) => c.voice && b.voice && b.voice !== 'none' ? seconds(project, c.voice) : 0;
  const pictures = () => { const dir = path.join(project, 'images'); return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f)).sort().map((f) => `images/${f}`) : []; };
  /** Sounds the GM added, with how long each one is. */
  const sounds = () => { const dir = path.join(project, 'sounds'); return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => Object.values(HEARD).includes(path.extname(f).toLowerCase())).sort().map((f) => ({ file: `sounds/${f}`, seconds: seconds(project, `sounds/${f}`) })) : []; };
  function view() {
    const b = board(), p = prepare(b, project), { errors, warnings } = check(p), files = copies(project, p.board, fs.statSync(file()).mtimeMs);
    return { board: b, rev, ai: { on: shared === project, changes: aiChanges.map(({ id, what }) => ({ id, what })) }, folder: project, seconds: p.seconds, starts: p.board.scenes.map((s) => s.start), flashing: p.board.scenes.some((s) => flashes(s, b.calm) > 0), errors, warnings, pictures: pictures(), sounds: sounds(), speak: narrator.toSpeak(b).filter((c) => c.voice !== narrator.spokenFile(c, b)).length, video: files.wide, shared: files, discord: DISCORD };
  }
  /** Work out the timings, voices and music of an edited storyboard. Scenes named in changed get new timings; the music is laid again to fit. */
  function fit(b, changed = []) {
    if (!b || !Array.isArray(b.scenes) || !b.scenes.length) throw new Refused('That storyboard has no scenes.'); if (wrongPeople(b.people, () => true).length) throw new Refused('A character in this trailer can\'t be read.'); const people = everyone(b);
    if (b.scenes.some((s) => !s || typeof s !== 'object' || !Object.hasOwn(NEEDS, s.effect) || (s.effect === 'cards' && wrongCards(s.cards, () => true, () => false, people).length) || (s.effect === 'book' && wrongBook({ book: s.book }, () => true, () => false, people).length) || (s.effect === 'puppets' && (!Object.hasOwn(PLAYS, s.play ?? '') || !Object.hasOwn(people, s.lead ?? '') || (PLAYS[s.play].two && !s.other))) || (s.effect === 'backdrop' && !Object.hasOwn(PLACES, s.place ?? '')) || [[s.who, people], [s.stand, STANDS], [s.near, NEARNESS], [s.arrive, ENTRANCES], [s.begins, BEGINS], [s.play, PLAYS], [s.lead, people], [s.other, people], [s.behind, LAND], [s.lamp, LAMPS], [s.cloth, CLOTHS]].some(([v, l]) => v != null && !Object.hasOwn(l, v)) || (s.captions != null && (!Array.isArray(s.captions) || s.captions.some((c) => typeof c?.text !== 'string'))) || [s.props, s.sounds, s.drawings].some((x) => x != null && (!Array.isArray(x) || x.some((y) => !y || typeof y !== 'object'))))) throw new Refused('That storyboard has a scene the Studio can\'t read.');
    if (b.people) { const seen = new Set(b.scenes.flatMap(shownIn)); b.people = Object.fromEntries(Object.entries(b.people).filter(([id]) => seen.has(id))); if (!Object.keys(b.people).length) delete b.people; }
    for (const s of b.scenes) for (const c of s.captions ?? []) if (narrator.isSpoken(c.voice) && c.voice !== narrator.spokenFile(c, b)) delete c.voice; // read out in other words, or another voice
    if (b.tune) { const { file: f, label, level, gain, from, credit } = b.tune, long = OWN.test(f ?? '') ? seconds(project, f) : 0; if (long < SHORTEST) delete b.tune; else b.tune = { file: f, label: flat(label, 60) || 'Your music', seconds: +long.toFixed(2), level: within(level ?? 0, -20, 40), gain: within(gain ?? 0, -12, 12), from: +within(from ?? 0, 0, long - SHORTEST).toFixed(1), ...(flat(credit, 160) ? { credit: flat(credit, 160) } : {}) }; }
    if (b.flow === 'own' && !b.tune) delete b.flow;
    const all = changed === 'all', heard = measured(b); b.scenes = b.scenes.map((s) => all || changed.includes(s.id) ? timed(s, b.pace, heard) : s);
    return score(b);
  }
  /** Save an edited storyboard. base is the number of the one the page started from. If an AI has changed the trailer since, both sets of changes are kept. */
  function save({ board: b, changed = [], base }) {
    let sent; if (base != null) {
      const was = past.get(base); if (!was || was.project !== project) throw new Refused('Another trailer has been opened since. Open this one again from the start page.', 409);
      if (!Array.isArray(b?.scenes)) throw new Refused('That storyboard has no scenes.'); const now = rev; sent = mark(b);
      if (base !== now) { const m = merge(JSON.parse(was.text), b, board()); b = m.board; changed = changed === 'all' || m.changed === 'all' ? 'all' : [...new Set([...changed, ...m.changed])]; }
    }
    fit(b, changed); writeJson(file(), b); mark(b); return { ...view(), sent };
  }
  const restyled = (b, choices) => { for (const [k, v] of Object.entries(choices)) if (k === 'style' && v) restyle(b, v); else if (v === null) delete b[k]; else b[k] = v; return b; };
  /** What the AI's tools can reach. Everything they do goes through the same checks as the GM's own edits. */
  const forAi = {
    view, idle: () => idle(), root: () => project, restyled,
    edit(what, change, tell = true) {
      idle(); const was = board(), b = structuredClone(was), changed = change(b); fit(b, changed); if (JSON.stringify(b) === JSON.stringify(was)) return { view: view() };
      const old = new Set(check(prepare(was, project)).errors), wrong = check(prepare(b, project)).errors.find((e) => !old.has(e)); if (wrong) throw new Refused(wrong);
      writeJson(file(), b); mark(b); const id = (aiChanges.at(-1)?.id ?? 0) + 1; aiChanges.push({ id, what, before: was, after: b }); if (aiChanges.length > 40) aiChanges.shift(); if (tell) tellPages('changed', { rev, what }); return { view: view(), change: id };
    },
    undo(id) { const r = takeBack(id); tellPages('changed', { rev, what: `Took back: ${r.what}` }); return r; },
  };
  /** The same for an answer pasted from a chatbot. The page that pasted it shows the changes itself. */
  const byHand = { ...forAi, edit: (what, change) => forAi.edit(what, change, false), expected: (e) => e instanceof Refused || e instanceof NotAllowed };
  /** Take back one of the AI's changes, and keep whatever the GM or the AI did to other scenes since. */
  function takeBack(id) {
    idle(); const i = id == null ? aiChanges.length - 1 : aiChanges.findIndex((c) => c.id === id), c = aiChanges[i]; if (!c) throw new Refused('That change isn\'t there to undo.');
    const m = merge(c.after, c.before, board()); fit(m.board, m.changed); writeJson(file(), m.board); mark(m.board); aiChanges.splice(i, 1); return { what: c.what, view: view() };
  }
  const passFile = path.join(keys, 'ai.json'), unshare = () => { if (pass) try { fs.rmSync(passFile, { force: true }); } catch { /* the key in it no longer works */ } shared = pass = null; };
  /** Leave a key where the connector looks for it. By itself it lets an AI app say hello, and nothing more. */
  const leavePass = () => { if (pass && fs.existsSync(passFile)) return; const key = randomBytes(24).toString('hex'); fs.mkdirSync(keys, { recursive: true }); fs.rmSync(passFile, { force: true }); fs.writeFileSync(passFile, JSON.stringify({ url: `http://127.0.0.1:${server.address().port}`, key }), { mode: 0o600 }); pass = key; };
  /** The AI app that said hello in the last few seconds, by a name people know. */
  const client = () => greeted && Date.now() - greeted.at < 14000 ? greeted.name : null;
  function begin(kind, work) {
    if (job?.state === 'running') throw new Refused('Something is already being made. Wait for it, or stop it.', 409);
    const j = job = { id: randomUUID(), kind, state: 'running', percent: 0, text: 'Starting', notes: [], child: null };
    work({ log: (t) => { j.text = t; }, note: (t) => j.notes.push(t), percent: (n) => { j.percent = Math.min(100, Math.round(n)); }, onStart: (p) => { j.child = p; if (j.state === 'stopped') p.kill(); } })
      .then(() => { if (j.state === 'running') Object.assign(j, { state: 'done', percent: 100, text: 'Done' }); }, (e) => { if (j.state === 'running') Object.assign(j, { state: 'failed', text: e.message }); }).finally(() => { j.child = null; });
    return status();
  }
  /** Draw a video in a program of its own, and report how it is going. */
  const drawing = (t, args) => narrator.run(process.execPath, [path.join(ENGINE, 'cli.mjs'), 'render', ...args], { onStart: t.onStart, onLine: (l) => { const p = l.match(/^\s*(\d+)%/); if (p) t.percent(p[1] * .95); else if (/^Check:/.test(l)) t.note(l.slice(7)); else if (!/^Done/.test(l)) t.log(l.trim()); } });
  const status = () => { if (!job) return null; const { child, ...j } = job; return j; };
  const projects = made.list;
  const remember = (vault) => { fs.mkdirSync(out, { recursive: true }); const had = readJson(prefs, {}), old = had.vaults ?? []; writeJson(prefs, { ...had, vaults: [vault, ...old.filter((v) => v !== vault)].slice(0, 6) }); };
  /** Asked at most once each time the app is opened, and only when the start page wants it. */
  let looked = null; const latest = async () => { const on = readJson(prefs, {}).news !== false; return { version: VERSION, on, newer: on ? await (looked ??= news()) : null }; };
  const folder = (p) => { const f = path.resolve(String(p ?? '').trim().replace(/^["']|["']$/g, '') || os.homedir()); let ok = false; try { ok = fs.statSync(f).isDirectory(); } catch { /* not there */ } if (!ok) throw new Refused(`There is no folder at ${f}.`); return f; };
  const vaultAt = (p) => { const v = folder(p); if (!fs.existsSync(path.join(v, '.obsidian'))) throw new Refused('That folder isn\'t an Obsidian vault. Choose the folder you open in Obsidian.'); return v; };
  const mine = (p) => { const v = vaultAt(p); if (!path.relative(EXAMPLE, v)) throw new Refused('That is the example vault, which stays as it is. Choose your own.'); return v; }, backups = path.join(data, 'Note backups');
  const listed = (v, p) => { const note = notesIn(v).find((n) => n.path === p); if (!note) throw new Refused('Choose a note from the list.'); if (note.blocked) throw new Refused(note.blocked); return note; };
  /** The GM's choice, as it came from the page, with anything unexpected taken out. */
  const choice = (c) => {
    const words = (x) => Array.isArray(x) ? x.filter((t) => typeof t === 'string').slice(0, 5000) : undefined, picks = (e) => ({ ...(words(e?.picked) ? { picked: words(e.picked) } : {}), ...(words(e?.pictures) ? { pictures: words(e.pictures) } : {}) });
    return { main: picks(c?.main), ...(c?.recap === true ? { recap: true } : {}), ...(Array.isArray(c?.notes) ? { notes: c.notes.slice(0, 100).map((e) => ({ note: String(e?.note), ...(typeof e?.as === 'string' ? { as: e.as } : {}), ...(e?.unlocked === true ? { unlocked: true } : {}), ...(typeof e?.named === 'boolean' ? { named: e.named } : {}), ...picks(e) })) } : {}) };
  };
  /** The saved look each vault or story used last. A null means the GM chose none. */
  const home = (v) => { try { return fs.realpathSync(v); } catch { return path.resolve(v); } }, isStory = (v) => path.dirname(v) === path.join(home(out), 'Stories');
  const lookFor = (at) => {
    const vault = home(at);    const { looks: used = {}, storyLook = null } = readJson(prefs, {}), id = Object.hasOwn(used, vault) ? used[vault] : isStory(vault) ? storyLook : null; return id && looks.has(id) ? id : null;
  };
  const useLook = (at, id) => { const vault = home(at), had = readJson(prefs, {}), used = Object.entries(had.looks ?? {}).filter(([v]) => v !== vault).slice(-200); fs.mkdirSync(out, { recursive: true }); writeJson(prefs, { ...had, looks: Object.fromEntries([...used, [vault, id]]), ...(isStory(vault) ? { storyLook: id } : {}) }); };
  /** The vault or story the open trailer was made from. */
  const fromVault = () => readJson(path.join(need(), 'player-view.json'), null)?.vault ?? null;
  const titled = (t) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  /** Turn the computer's own refusals into something a person can act on. */
  const writing = (where, f) => { try { return f(); } catch (e) { if (['EACCES', 'EPERM', 'EROFS'].includes(e.code)) throw new Refused(`This computer won't let me write in ${where}. Choose another folder.`); if (e.code === 'ENOSPC') throw new Refused('The disk is full.'); throw e; } };
  const options = (o) => Object.entries(o).map(([id, { label, about }]) => ({ id, label, about }));
  const NAMES = { intro: 'Session intro', recap: 'Previously on…', promo: 'Campaign promo', oneshot: 'One-shot teaser' };

  const opened = () => { mark(board()); };
  /** A story someone typed, with what the next page needs to start from it. */
  const told = ({ id, vault, note, story }) => { const n = notesIn(vault).find((x) => x.path === note); return { id, vault, story, look: lookFor(vault), note: { ...n, name: story.title || 'Your story' }, stories: written.list() }; };
  const IMAGE = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
  const GET = {
    news: () => latest(),
    story: (q) => told(written.open(q.get('id'))),
    start: () => ({ templates: Object.entries(TEMPLATES).map(([id, t]) => ({ id, label: NAMES[id], about: t.about })), moods: options(STYLES).map((m) => ({ ...m, font: STYLES[m.id].font })), paces: options(PACES), voices: options(VOICES), fonts: options(FONTS), flows: options(FLOWS), transitions: options(TRANSITIONS), ends: options(ENDS), lengths: LENGTHS, needs: NEEDS, vaults: (readJson(prefs, {}).vaults ?? []).filter((v) => fs.existsSync(v)), projects: projects(), deleted: made.deleted(), stories: written.list(), deletedStories: written.deleted(), looks: looks.list(), characters: cast.list(), out, documents: documents(), example: fs.existsSync(EXAMPLE) ? EXAMPLE : null, slash: path.sep, ffmpeg: hasFfmpeg(), narrator: narrator.installed() }),
    folder: (q) => { const f = folder(q.get('path')); const drives = process.platform === 'win32' && path.dirname(f) === f ? 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((d) => `${d}:\\`).filter((d) => fs.existsSync(d) && d !== f) : []; let list; try { list = fs.readdirSync(f, { withFileTypes: true }); } catch { throw new Refused(`This computer won't let me look in ${f}.`); } return { path: f, up: path.dirname(f) === f ? null : path.dirname(f), vault: fs.existsSync(path.join(f, '.obsidian')), folders: [...drives.map((d) => ({ name: d, path: d, vault: false })), ...list.filter((e) => e.isDirectory() && !/^[.$]/.test(e.name)).map((e) => ({ name: e.name, path: path.join(f, e.name), vault: fs.existsSync(path.join(f, e.name, '.obsidian')) }))].sort((a, b) => b.vault - a.vault || a.name.localeCompare(b.name)) }; },
    notes: (q) => { const v = vaultAt(q.get('vault')); if (path.relative(EXAMPLE, v)) remember(v); return { vault: v, notes: notesIn(v), look: lookFor(v) }; },
    plan: (q) => { const v = vaultAt(q.get('vault')); return { vault: v, files: dashboard(v, { title: titled(q.get('title')), dry: true }) }; },
    sort: (q) => { const v = mine(q.get('vault')); remember(v); return { vault: v, notes: listNotes(v), undo: lastSort(v, backups), dashboard: fs.existsSync(path.join(v, CANVAS)) }; },
    read: (q) => readNote(vaultAt(q.get('vault')), q.get('note')),
    people: (q) => { const v = vaultAt(q.get('vault')); return { notes: listNotes(v).map(({ note, name, folder: at, type }) => ({ note, name: written.names(v)?.[note] ?? name, folder: at, type })) }; },
    project: () => (need(), view()), job: status,
    /** The look a vault or story used last, asked for afresh because one may just have been kept. */
    lastlook: (q) => ({ look: lookFor(folder(q.get('vault'))) }),
    /** What keeping this trailer's look would keep, and the look it would take the place of. */
    looks: () => { const b = board(), v = fromVault(), id = v && lookFor(v); return { looks: looks.list(), last: id, ...cardPictures(need(), b) }; },
    /** Whether an AI app is connected, and what one needs to know to connect. */
    link: () => ({ client: client(), settings: settings(keys) }),
    /** What is needed to change a character again. */
    character: (q) => cast.open(q.get('id')),
    source: () => ({ text: fs.readFileSync(path.join(need(), 'player-safe-source.md'), 'utf8') }),
    held: () => ({ text: fs.readFileSync(path.join(need(), 'gm-report.md'), 'utf8') }),
  };
  const POST = {
    news: (_, body) => { fs.mkdirSync(out, { recursive: true }); writeJson(prefs, { ...readJson(prefs, {}), news: body.on === true }); return latest(); },
    story: (_, body) => { if (!body.id && empty(tidy(body.story))) throw new Refused('Write something first.'); return told(writing(out, () => written.save(body.id ?? null, body.story))); },
    storypicture: (q, _, raw, type) => { const ext = IMAGE[type]; if (!ext || !raw?.length || !pictureSize(raw)?.every((n) => n > 0)) throw new Refused('Use a JPG, PNG, WebP or GIF picture.'); return { picture: writing(out, () => written.picture(q.get('id'), raw, ext)) }; },
    /** Read a Word or text file for a story. Its pictures are kept with the story; its words go to the page, to be looked over. */
    storyfile: (q, _, raw) => {
      if (!raw?.length) throw new Refused('That file is empty.'); let d; try { d = openDocument(q.get('name'), raw); } catch (e) { throw e instanceof CantOpen ? new Refused(e.message) : e; }
      return writing(out, () => { const id = q.get('id') || written.save(null, { title: d.title }).id, pictures = d.pictures.map((p) => written.picture(id, p.bytes, p.ext)), s = written.open(id); return { id, vault: s.vault, title: d.title, text: d.text, pictures, told: d.told }; });
    },
    storynext: (_, body) => told(writing(out, () => { const n = written.next(body.id), was = lookFor(written.open(body.id).vault); if (was) useLook(n.vault, was); return n; })),
    storyremove: async (_, body) => { const id = await written.remove(body.id); return { id, stories: written.list(), deletedStories: written.deleted() }; },
    storyrestore: async (_, body) => { const id = await written.restore(body.id); return { id, stories: written.list(), deletedStories: written.deleted() }; },
    storyforget: async (_, body) => { await written.forget(body.id); return { stories: written.list(), deletedStories: written.deleted() }; },
    vault: (_, body) => {
      const title = titled(body.title), name = String(body.name ?? '').trim(), bad = badName(name); if (!title) throw new Refused('Give your campaign a name.'); if (bad) throw new Refused(bad); if (!String(body.parent ?? '').trim()) throw new Refused('Choose where to keep the vault.');
      const parent = folder(body.parent), dir = path.join(parent, name), around = vaultAround(parent); if (around) throw new Refused(`That is inside another vault, ${around}. Choose a folder outside it.`);
      if (fs.existsSync(dir) && (!fs.statSync(dir).isDirectory() || fs.readdirSync(dir).length)) throw new Refused(`There is already something called "${name}" there. Choose another name.`);
      const files = writing(parent, () => newVault(dir, { title })); remember(dir); return { vault: dir, title, files };
    },
    dashboard: (_, body) => { const v = vaultAt(body.vault), files = writing(v, () => dashboard(v, { title: titled(body.title) })); remember(v); return { vault: v, files }; },
    sort: (_, body) => { const v = mine(body.vault); return writing(v, () => sortNotes(v, body.changes, backups)); },
    unsort: (_, body) => { const v = mine(body.vault); return writing(v, () => undoSort(v, String(body.id), backups)); },
    /** What the GM can show players from a note and the ones with it. Starts from their last choice for that note, if there is one. */
    players: (_, body) => {
      const v = vaultAt(body.vault), note = listed(v, body.note), at = path.relative(v, note.path).split(path.sep).join('/'), real = fs.realpathSync(v);
      const was = body.shown ? null : projects().map((p) => readJson(path.join(out, p.id, 'player-view.json'), null)).find((x) => x?.vault === real && x.note === at && Boolean(x.shown?.recap) === (body.recap === true))?.shown;
      const see = (shown) => { const { pages, mentions } = filter(note.path, { vault: v, shown, names: written.names(v) }); return { pages, mentions }; };
      if (was) try { return { ...see(was), again: true }; } catch { /* the notes have changed too much */ } return see(choice(body.shown ?? { recap: body.recap }));
    },
    new: (_, body) => {
      const v = folder(body.vault), note = listed(v, body.note), shown = body.shown ? choice(body.shown) : undefined;
      const names = written.names(v), title = filter(note.path, { vault: v, shown, names }).source.session.title, base = `${title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'trailer'}-${body.template ?? note.suggest.template}`;
      const dir = made.free(base);
      const r = create(note.path, { vault: v, out: dir, template: body.template, mood: body.mood, pace: body.pace, length: body.length ?? undefined, voice: body.voice ?? 'none', shown, names }); project = r.dir; aiChanges = [];
      const look = body.look && looks.has(body.look) ? body.look : null; if (look) { const b = looks.use(look, project, board()); fit(b, 'all'); writeJson(file(), b); } if ('look' in body) useLook(v, look);
      opened(); return { ...view(), notes: [...r.problems, ...r.warnings], short: Boolean(body.length && r.project.seconds < body.length * .8), withheld: r.withheld };
    },
    open: (_, body) => { const p = projects().find((x) => x.id === body.id); if (!p) throw new Refused('That trailer isn\'t there any more.', 404); const next = path.join(out, p.id); if (next !== project) aiChanges = []; project = next; opened(); return view(); },
    keeplook: (_, body) => { const b = board(), root = need(), id = writing(out, () => looks.keep(root, b, { id: body.id ?? null, name: body.name, picture: body.picture === true })), v = fromVault(); if (v) useLook(v, id); return { id, looks: looks.list(), last: id, ...cardPictures(root, b) }; },
    renamelook: (_, body) => { looks.rename(body.id, body.name); return { looks: looks.list() }; },
    forgetlook: async (_, body) => { await looks.forget(await looks.remove(body.id)); return { looks: looks.list() }; },
    character: (_, body) => { const id = writing(out, () => cast.keep(body)); return { id, characters: cast.list() }; },
    /** Copy a character's pictures into the open trailer, and say what the trailer has to know about them. */
    usecharacter: (_, body) => { need(); idle(); return writing(out, () => cast.use(body.id, project)); },
    forgetcharacter: async (_, body) => { await cast.forget(body.id); return { characters: cast.list() }; },
    rename: (_, body) => { made.rename(body.id, body.name); return { projects: projects() }; },
    copy: (_, body) => { idle(); const id = writing(out, () => made.copy(body.id)); return { id, projects: projects() }; },
    /** Put a trailer with the deleted ones. If it's the open one, it is closed, and an AI can no longer reach it. */
    remove: async (_, body) => {
      idle(); const dir = made.at(body.id), was = project; if (dir === project) { if (shared === project) unshare(); project = null; aiChanges = []; } for (const [f, x] of sending) if (f.startsWith(dir + path.sep)) x.destroy();
      let id; try { id = await made.remove(body.id); } catch (e) { project ??= was; throw e; } return { id, closed: dir === was, projects: projects(), deleted: made.deleted() };
    },
    restore: async (_, body) => { const id = await made.restore(body.id); return { id, projects: projects(), deleted: made.deleted() }; },
    forget: async (_, body) => { await made.forget(body.id); return { deleted: made.deleted() }; },
    save: (_, body) => (need(), idle(), save(body)),
    look: (_, body) => {
      need(); idle(); const b = board(), of = { style: STYLES, pace: PACES, voice: VOICES, font: FONTS, soundtrack: STYLES, calm: { true: 1 }, quality: QUALITIES, flow: b.tune ? { ...FLOWS, own: true } : FLOWS, ends: ENDS, transition: TRANSITIONS };
      for (const [k, v] of Object.entries(body)) if (!Object.hasOwn(of, k) || (v !== null && !Object.hasOwn(of[k], v))) throw new Refused('That isn\'t one of the choices.');
      return save({ board: restyled(b, body), changed: Object.keys(body).join() === 'quality' ? [] : 'all' });
    },
    voice: (q, body, raw, type) => {
      need(); idle(); const b = board(), s = b.scenes.find((x) => x.id === q.get('scene')), c = s?.captions?.[Number(q.get('line'))]; if (!c) throw new Refused('That line isn\'t there any more.');
      if (raw) { const ext = HEARD[type]; if (!ext) throw new Refused('That isn\'t a kind of recording I can use. Try WAV, MP3 or M4A.'); const name = `voice/mine-${randomBytes(6).toString('hex')}${ext}`; fs.mkdirSync(path.join(project, 'voice'), { recursive: true }); fs.writeFileSync(path.join(project, name), raw); if (seconds(project, name) < .2) { fs.rmSync(path.join(project, name)); throw new Refused('That recording is empty. Check the microphone and try again.'); } c.voice = name; c.recorded = c.text; } else { delete c.voice; delete c.recorded; }
      return save({ board: b, changed: [s.id] });
    },
    picture: (q, _, raw, type) => { need(); const ext = IMAGE[type]; if (!ext || !raw?.length) throw new Refused('Use a JPG, PNG, WebP or GIF picture.'); const name = `images/mine-${randomBytes(5).toString('hex')}${ext}`; fs.mkdirSync(path.join(project, 'images'), { recursive: true }); fs.writeFileSync(path.join(project, name), raw); return { picture: name, pictures: pictures() }; },
    sound: (q, _, raw, type) => { need(); const ext = HEARD[type]; if (!ext || !raw?.length) throw new Refused('Use a WAV, MP3, M4A, OGG or FLAC sound.'); const name = `sounds/mine-${randomBytes(5).toString('hex')}${ext}`; fs.mkdirSync(path.join(project, 'sounds'), { recursive: true }); fs.writeFileSync(path.join(project, name), raw); if (seconds(project, name) < .05) { fs.rmSync(path.join(project, name)); throw new Refused('There is no sound in that file, or it can\'t be read. Try a WAV or MP3.'); } return { sound: name, sounds: sounds() }; },
    /** The GM's own music. It plays from now on, and the tracks that came with the mood stay a choice. */
    music: (q, _, raw, type) => {
      need(); idle(); const ext = HEARD[type]; if (!ext || !raw?.length) throw new Refused('Use a WAV, MP3, M4A, OGG or FLAC file.'); const name = `music/mine-${randomBytes(6).toString('hex')}${ext}`, f = path.join(project, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, raw);
      let long = 0, level = null; try { const x = ffmpeg(['-i', f, '-vn', '-ac', '1', '-ar', '8000', '-f', 'f32le', '-']); long = x.length / 32000; level = levelOf(x); } catch { /* not sound */ }
      const wrong = long < .05 || level == null ? 'There is no sound in that file, or it can\'t be read. Try a WAV or MP3.' : long < SHORTEST ? `That is only ${long.toFixed(1)} seconds long. Add it as a sound instead, or choose a longer piece.` : null; if (wrong) { fs.rmSync(f, { force: true }); throw new Refused(wrong); }
      const b = board(); b.tune = { file: name, label: flat(q.get('name'), 60).replace(/\.\w{2,4}$/, ''), level }; b.flow = 'own'; return save({ board: b });
    },
    install: () => begin('install', (t) => narrator.install(t)),
    speak: () => { need(); const b = board(); if (!narrator.toSpeak(b).length) throw new Refused('Choose a computer voice first.'); if (!narrator.installed()) throw new Refused('Set up the computer voice first.'); return begin('speak', async (t) => { t.log('Reading the lines'); await narrator.speak(b, project, t); save({ board: b, changed: 'all' }); }); },
    /** Let the GM's own AI work on this trailer, or stop it. Each time gives a new key. */
    share: (_, body) => {
need(); if (body.on !== true) { unshare(); leavePass(); return view(); } unshare(); leavePass(); shared = project; return view();
    },
    /** Get ready for an AI app to connect. It shares nothing. */
    ready: () => { leavePass(); return {}; },
    extension: (_, body) => { const f = writing(keys, () => extension(keys)); if (body.quiet !== true) (body.show ? reveal : openFile)(f); return { file: f }; },
    /** For a chatbot that can't connect: a prompt to copy, and its answer to use. */
    prompt: async (_, body) => { need(); try { return { text: await promptFor(byHand, body) }; } catch (e) { throw e instanceof NotAllowed ? new Refused(e.message) : e; } },
    paste: async (_, body) => { need(); try { const r = await useAnswer(byHand, body.text); return { ...view(), pasted: r }; } catch (e) { throw e instanceof NotAllowed ? new Refused(e.message) : e; } },
    takeback: (_, body) => { need(); return takeBack(Number(body.id)).view; },
    render: (_, body) => { need(); if (body.rev != null && body.rev !== rev) throw new Refused('The trailer has changed since you checked it. Read it through again first.', 409); const { errors } = view(); if (errors.length) throw new Refused(errors[0]); const target = file(); return begin('render', (t) => { t.log('Opening the drawing board'); return drawing(t, [target]); }); },
    /** Another copy of the finished trailer: "small" for Discord, or "phone". Its words are the ones already checked, so the trailer must be up to date. */
    version: (_, body) => {
      need(); const v = view(); if (!['small', 'phone'].includes(body.what)) throw new Refused('There is no such version.'); if (!v.video || v.video.stale) throw new Refused('Make the trailer first, so its words have been checked.'); if (v.errors.length) throw new Refused(v.errors[0]); const root = project;
      return begin(body.what, body.what === 'small' ? (t) => { t.log('Making a smaller copy'); return shrink(root, v.seconds, { ...t, fps: v.board.fps }); } : (t) => { t.log('Opening the drawing board'); return drawing(t, [path.join(root, 'trailer.json'), path.join(root, SHARED.phone), '--phone']); });
    },
    /** Which part of a scene's picture a phone shows. Nothing else about the trailer changes, so its video stays up to date. */
    crop: (_, body) => { need(); idle(); const b = board(), s = b.scenes.find((x) => x.id === body.id); if (!s) throw new Refused('That scene isn\'t there any more.'); if (['left', 'middle', 'right'].includes(body.side)) s.phone = body.side; else delete s.phone; writeJson(file(), b); mark(b); return view(); },
    /** A poster, drawn by the page just as the preview shows it. */
    poster: (q, _, raw, type) => {
      const root = need(), secret = guard(root), words = ['title', 'subtitle', 'date'].map((k) => q.get(k) ?? ''); if (words.some((w) => secret(w) || /\[REDACTED\]/i.test(w))) throw new Refused('Those words name something you marked secret. Change them.');
      if (type !== 'image/jpeg' || !raw || !pictureSize(raw)?.every((n) => n > 500)) throw new Refused('The poster didn\'t come through. Try again.'); fs.writeFileSync(path.join(root, SHARED.poster), raw); return view();
    },
    reveal: (_, body) => { const name = Object.hasOwn(SHARED, body.what ?? 'wide') ? SHARED[body.what ?? 'wide'] : null, f = name && path.join(need(), name); if (!f || !fs.existsSync(f)) throw new Refused('Make the trailer first.'); reveal(f); return {}; },
    stop: () => { if (job?.state === 'running') { job.state = 'stopped'; job.text = 'Stopped'; job.child?.kill(); } return status(); },
  };
  const idle = () => { if (job?.state === 'running' && job.kind !== 'install') throw new Refused('Wait until the trailer has finished being made, or stop it.', 409); };

  function send(q, r, f, { download } = {}) {
    const type = TYPES[path.extname(f).toLowerCase()]; if (!type) { r.writeHead(404); return r.end(); }
    const { size } = fs.statSync(f), m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range ?? ''), head = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(type.startsWith('text/html') ? { 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; frame-ancestors 'self'; form-action 'none'; base-uri 'none'", 'referrer-policy': 'no-referrer' } : {}), ...(download ? { 'content-disposition': 'attachment; filename="' + path.basename(f) + '"' } : {}) };
    let a = 0, b = size - 1; if (m && (m[1] || m[2])) { if (m[1]) { a = +m[1]; if (m[2]) b = Math.min(b, +m[2]); } else a = Math.max(0, size - +m[2]); if (a > b) { r.writeHead(416, { 'content-range': `bytes */${size}` }); return r.end(); } head['content-range'] = `bytes ${a}-${b}/${size}`; }
    r.writeHead(head['content-range'] ? 206 : 200, { ...head, 'content-length': size ? b - a + 1 : 0 }); if (!size || q.method === 'HEAD') return r.end(); const x = fs.createReadStream(f, { start: a, end: b }), kept = [f, x]; sending.add(kept); x.on('close', () => sending.delete(kept)).on('error', () => r.destroy()).pipe(r); r.on('close', () => x.destroy());
  }
  const body = (q) => new Promise((ok, bad) => { const parts = []; let n = 0; q.on('data', (d) => { n += d.length; if (n > 60e6) { bad(new Refused('That file is too big. The limit is 60 MB.', 413)); q.pause(); } else parts.push(d); }); q.on('end', () => ok(Buffer.concat(parts))); q.on('error', bad); });
  const same = (a, b = token) => { const x = Buffer.from(String(a ?? '')), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
  const server = http.createServer(async (q, r) => {
    const reply = (code, value) => { r.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); r.end(JSON.stringify(value)); };
    try {
      const { port } = server.address(), url = new URL(q.url, `http://127.0.0.1:${port}`), p = decodeURIComponent(url.pathname), home = `http://127.0.0.1:${port}`;
      // Another site can't reach this by pointing its own name here, or by posting to it from a page.
      if (q.headers.host !== `127.0.0.1:${port}` || (q.headers.origin && q.headers.origin !== home)) return reply(403, { error: 'Not allowed.' });
      // An AI's key opens this and nothing else, and the page's key doesn't open it.
      if (p === '/ai') {
        if (q.method !== 'POST' || q.headers.origin || !pass || !same(/^Bearer (\w+)$/.exec(q.headers.authorization ?? '')?.[1], pass) ) return reply(403, { error: 'Not allowed.' });
        let a; try { a = JSON.parse(await body(q)); } catch { throw new Refused('That request was garbled.'); } if (!pass) return reply(403, { error: 'Not allowed.' });
        if (a?.name === 'hello') { const n = String(a.input?.client ?? '').replace(/[^\w .-]/g, '').slice(0, 40); greeted = { at: Date.now(), name: /claude/i.test(n) ? 'Claude' : n || 'Your AI app' }; return reply(200, {}); }
        if (!project || shared !== project) return reply(403, { error: 'Not allowed.' }); greeted = { at: Date.now(), name: greeted?.name ?? 'Your AI app' };
        try { return reply(200, await answer(a?.name, a?.input, forAi)); } catch (e) { if (!(e instanceof Refused) && !(e instanceof NotAllowed)) { log(e); return reply(400, { error: 'Patron\'s Favour couldn\'t do that. Tell the GM, and try something simpler.' }); } return reply(400, { error: hush(e.message) }); }
      }
      if (p === '/' && same(url.searchParams.get('key'))) { r.writeHead(302, { location: '/', 'set-cookie': `studio${port}=${token}; HttpOnly; SameSite=Strict; Path=/`, 'referrer-policy': 'no-referrer' }); return r.end(); }
      if (!same(new RegExp(`(?:^|; )studio${port}=([^;]*)`).exec(q.headers.cookie ?? '')?.[1])) { r.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }); return r.end('Open Patron\'s Favour with the link shown in its window.'); }
      if (p === '/api/alive' && q.method === 'GET') { r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); r.write(':\n\n'); pages.add(r); present(pages.size); r.on('close', () => { pages.delete(r); present(pages.size); }); return; }
      if (p.startsWith('/api/')) {
        const name = p.slice(5), table = q.method === 'GET' ? GET : q.method === 'POST' ? POST : {}; if (!Object.hasOwn(table, name)) return reply(404, { error: 'There is nothing here.' });
        const type = (q.headers['content-type'] ?? '').split(';')[0].trim(), raw = q.method === 'POST' ? await body(q) : null, json = type === 'application/json'; let data = {}; if (json && raw.length) try { data = JSON.parse(raw); } catch { throw new Refused('That request was garbled.'); }
        return reply(200, table === GET ? await GET[name](url.searchParams) : await POST[name](url.searchParams, data, json || !raw.length ? null : raw, type));
      }
      if (q.method !== 'GET' && q.method !== 'HEAD') return reply(405, { error: 'Not allowed.' });
      if (p === '/vault-picture') { const v = vaultAt(url.searchParams.get('vault')), f = inside(v, url.searchParams.get('file') ?? ''); if (!f || !/\.(png|jpe?g|webp|gif)$/i.test(f)) return reply(404, { error: 'There is no such picture.' }); return send(q, r, f); }
      if (p.startsWith('/character/')) { const [id, name] = p.slice(11).split('/'), f = cast.file(id, name); if (!f) return reply(404, { error: 'There is no such picture.' }); return send(q, r, f); }
      if (p === '/storyboard.json') return reply(200, prepare(board(need()), project).board);
      if (p === '/trailer.mp4') { const f = inside(need(), 'trailer.mp4'); if (!f) return reply(404, { error: 'No video yet.' }); return send(q, r, f, { download: url.searchParams.has('save') }); }
      if (p.startsWith('/share/') && Object.hasOwn(SHARED, p.slice(7))) { const f = inside(need(), SHARED[p.slice(7)]); if (!f) return reply(404, { error: 'It hasn\'t been made yet.' }); return send(q, r, f, { download: url.searchParams.has('save') }); }
      // A trailer folder may have come from someone else, so only its pictures and sounds are served, never a page or script.
      const f = p === '/' ? path.join(ENGINE, 'studio/index.html') : p.startsWith('/engine/') ? inside(ENGINE, p.slice(8)) : p.startsWith('/sfx/') ? inside(SFX, p.slice(5)) : p.startsWith('/project/') && /^\/project\/(images|voice|sounds|music|people)\//.test(p) && /^(image|audio)\//.test(TYPES[path.extname(p).toLowerCase()] ?? '') ? inside(need(), p.slice(9)) : null;
      if (!f) return reply(404, { error: 'There is nothing here.' }); send(q, r, f);
    } catch (e) { if (r.headersSent) return r.destroy(); if (!(e instanceof Refused) && !e.message) log(e); reply(e.status ?? 400, { error: e.message }); }
  });
  server.keepAliveTimeout = 0; // after a few busy seconds, such as mixing sound, the usual limit would cut off the page's next request
  return { server, token, watching: () => pages.size, stop: () => { unshare(); POST.stop(); server.close(); server.closeAllConnections?.(); }, listen: (port = 0) => new Promise((ok, bad) => server.once('error', bad).listen(port, '127.0.0.1', () => ok(`http://127.0.0.1:${server.address().port}/?key=${token}`))) };
}
/** Show a file in the computer's own file browser. */
function reveal(file) {
  const [cmd, args, o] = process.platform === 'win32' ? ['explorer.exe', [`/select,"${file}"`], { windowsVerbatimArguments: true }] : process.platform === 'darwin' ? ['open', ['-R', file]] : ['xdg-open', [path.dirname(file)]];
  const p = spawn(cmd, args, { stdio: 'ignore', detached: true, ...o }); p.on('error', () => {}); p.unref();
}
/** Open a file in whichever program looks after its kind. */
function openFile(file) {
  const [cmd, args, o] = process.platform === 'win32' ? ['explorer.exe', [`"${file}"`], { windowsVerbatimArguments: true }] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [file]];
  const p = spawn(cmd, args, { stdio: 'ignore', detached: true, ...o }); p.on('error', () => {}); p.unref();
}
/** Open a link in the usual browser. If that fails, the link is on screen to copy. */
export function openBrowser(url) {
  const [cmd, ...args] = process.platform === 'win32' ? ['rundll32', 'url.dll,FileProtocolHandler', url] : process.platform === 'darwin' ? ['open', url] : ['xdg-open', url];
  const p = spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }); p.on('error', () => {}); p.unref();
}
