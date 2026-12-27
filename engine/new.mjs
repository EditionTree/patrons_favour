// Turns a session or campaign note into a first storyboard: the GM's own player-safe words, placed by a template. No AI.
import fs from 'node:fs';
import path from 'node:path';
import { prepare as filter, REDACTED, write } from '../skills/trailer/scripts/prepare_source.mjs';
import { check, load } from './storyboard.mjs';
import { placeFor, setPlace } from './backdrops.js';
import { score } from './score.mjs';
import { LENGTHS, moodFor, PACES, paceFor, STYLES, VOICES } from './styles.js';
import { count, inkRows, timed } from './timing.js';
import { withheldList } from './withheld.mjs';

/** premise and recap are the most captions to take; cast is the most people and places to show. */
export const TEMPLATES = {
  intro: { about: 'sets up the next session', premise: 4, cast: 4 },
  recap: { about: 'the moments to remember from a session', recap: 5, premise: 2, cast: 1 },
  promo: { about: 'sells the whole campaign: the world, the party, the danger', premise: 4, cast: 6 },
  oneshot: { about: 'a short teaser for a single evening', premise: 2, cast: 2, subtitle: 'A one-shot adventure' },
};
const CHARS = 95;

// ---------------------------------------------------------------- words

/** Text by heading. Text before any heading is under ''. "For Players" stays apart: it is usually practical, such as what to bring. */
function sections(text) {
  const out = { '': [] }; let at = '';
  for (const l of (text ?? '').split('\n')) {
    const h = l.match(/^#{1,6}\s+(.*)$/), t = h?.[1].replace(/[*_:]/g, '').trim().toLowerCase();
    if (!h) out[at].push(l); else if (/^(premise|trailer beats|player safe|for (the )?players)$/.test(t)) out[at = t.startsWith('for ') ? 'for players' : t] ??= [];
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.join('\n').trim()]));
}
const tidy = (l) => l.replace(/^[\s>]+/, '').replace(/^\[![^\]]*\][+-]?\s*/, '').replace(/^(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?/, '').replace(/<[^>]+>|\[\^[^\]]*\]|\s\^[\w-]+$/g, '').replace(/(\*\*|__|~~|==|`)/g, '').replace(/(^|[^\p{L}\p{N}])[*_](\S(?:.*?\S)?)[*_](?![\p{L}\p{N}])/gu, '$1$2').trim();
const listItem = (l) => /^[\s>]*(?:[-*+]|\d+[.)])\s+/.test(l);
function halve(t, max) {
  if (count(t) <= max && t.length <= CHARS) return [t];
  const gaps = [...t.matchAll(/\s+/g)].map((m) => ({ i: m.index, clause: /[,;:.!?…—–]["”’')]*$/.test(t.slice(0, m.index)) })), near = (g) => Math.abs(g.i - t.length / 2) + (g.clause ? 0 : t.length * .3);
  if (!gaps.length) return [t];
  const g = gaps.reduce((a, b) => near(b) < near(a) ? b : a); return [...halve(t.slice(0, g.i), max), ...halve(t.slice(g.i).trim(), max)];
}
/** Captions, word for word. Anything from a redacted name to the end of its paragraph is dropped: what follows is probably about the secret. */
export function captionsFrom(text, max = PACES.slow.perCut) {
  const out = [], segment = new Intl.Segmenter('en', { granularity: 'sentence' });
  const paragraphs = (text ?? '').split(/\n\s*\n/).flatMap((p) => { const rows = p.split('\n').filter((l) => l.trim() && !/^\s*(\||[-*_]{3,}\s*$|#{1,6}\s)/.test(l)); return rows.some(listItem) ? rows.reduce((a, l) => { if (listItem(l) || !a.length) a.push([l]); else a.at(-1).push(l); return a; }, []) : [rows]; });
  for (const p of paragraphs) {
    const rows = p.map(tidy).filter(Boolean); if (!rows.length) continue;
    if (rows.length > 1 && rows.every((r) => r.length <= 48)) { if (!rows.some((r) => r.includes(REDACTED))) for (let i = 0; i < rows.length; i += 4) out.push(rows.slice(i, i + 4).join('\n')); continue; } // verse keeps its lines
    let joined = '';
    for (const { segment: raw } of segment.segment(rows.join(' '))) {
      const s = raw.trim(); if (s.includes(REDACTED)) break; if (!s) continue;
      const both = joined ? `${joined} ${s}` : s;
      if (count(both) <= max && both.length <= CHARS) { joined = both; continue; }
      if (joined) out.push(joined); const parts = halve(s, max); joined = parts.pop(); out.push(...parts);
    }
    if (joined) out.push(joined);
  }
  return out;
}
const ENDS = /[.!?…]["”’')\]]*$/;
/** At most n captions from all through a story, so a long write-up is recapped to its end. A sentence cut into several captions stays whole. */
export function spread(lines, n) {
  if (lines.length <= n) return lines; const whole = []; for (const l of lines) if (whole.length && !ENDS.test(whole.at(-1).at(-1))) whole.at(-1).push(l); else whole.push([l]);
  for (let k = Math.min(n, whole.length); k; k--) { const got = Array.from({ length: k }, (_, i) => whole[k > 1 ? Math.round(i * (whole.length - 1) / (k - 1)) : 0]).flat(); if (got.length <= n) return got; } return lines.slice(0, n);
}
const usable = (v) => v && !v.includes(REDACTED) ? v.trim() : '';
const quoted = (q) => `“${q.replace(/^["“”']+|["“”']+$/g, '')}”`;

// ---------------------------------------------------------------- pictures

/** Width and height from a picture's own header, given its file or its bytes, or null if it isn't a picture we can read. */
export function pictureSize(file) {
  const b = Buffer.isBuffer(file) ? file : fs.readFileSync(file);
  try {
    if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
    if (b.toString('latin1', 0, 3) === 'GIF') return [b.readUInt16LE(6), b.readUInt16LE(8)];
    if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
      const kind = b.toString('latin1', 12, 16);
      if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
      if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, (v >>> 14 & 0x3fff) + 1]; }
      if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    }
    if (b.readUInt16BE(0) === 0xffd8) for (let i = 2; i < b.length;) {
      if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m === 0xff) { i++; continue; } if (m === 1 || (m >= 0xd0 && m <= 0xd8)) { i += 2; continue; }
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2);
    }
  } catch { /* cut short */ }
  return null;
}

// ---------------------------------------------------------------- storyboard

/** source is the filter's output; pictures maps an image id to { file, size, map }. */
export function draft(source, name, pictures = {}, { mood = 'mysterious', pace = 'slow', limits } = {}) {
  const T = { ...TEMPLATES[name], ...limits }, L = STYLES[mood], cut = (t) => captionsFrom(t, PACES[pace].perCut), sound = (k) => L.sounds[k] ? { sounds: [{ name: L.sounds[k][0], at: L.sounds[k][1], gain: L.sounds[k][2] }] } : {}, { session: s, previously } = source, scenes = [], used = new Set(), leftOut = [], notes = [];
  const add = (id, scene, lines) => { if (lines.length) scenes.push({ id, ...scene, captions: lines.map((text) => ({ text })) }); return lines.length > 0; };
  const pics = (n) => (n?.images ?? []).filter((i) => pictures[i]), fresh = (n) => { const i = pics(n).find((x) => !used.has(x)); if (i) used.add(i); return i && pictures[i]; };
  const main = pics(s).map((i) => pictures[i].file)[0];
  let shots = 0, mists = 0, told = false;
  const plain = (b) => b.backdrop ? { effect: 'float', ...b } : { effect: 'mist', tint: L.tints[mists % L.tints.length], seed: mists++ };
  /** A picture already seen can return dimly behind words, but not over and over. */
  const shown = (file) => scenes.map((x) => x.backdrop === file), behind = (file, own) => file && !shown(file).some(Boolean) && (own || !scenes.slice(-2).some((x) => x.image === file)) ? { backdrop: file } : {};
  /** Each picture is the subject of one scene only. Later mentions get a dim backdrop. */
  const look = (n) => {
    const p = fresh(n), own = pics(n).map((i) => pictures[i].file)[0]; if (!p) return plain(behind(own ?? main, own));
    if (p.map) return { effect: 'page', image: p.file }; const [w, h] = p.size; if (h > w * 1.1) return { effect: 'float', image: p.file, ...(main && main !== p.file ? { backdrop: main } : {}) };
    const c = [Math.round(w / 2), Math.round(h / 2)]; return { effect: 'room', image: p.file, camera: shots++ % 2 ? { from: [...c, 1.22], to: [...c, 1.08] } : { from: [...c, 1.06], to: [...c, 1.2] } };
  };
  /** With no picture to show, words that name a kind of place are set in a painted one. No place comes up twice. */
  const painted = (v, lines) => { const id = v.effect === 'mist' && placeFor(lines.join(' ')); if (!id || scenes.some((x) => x.place === id)) return v; const x = {}; setPlace(x, id); mists--; return x; };
  const story = (id, note, lines, max) => { leftOut.push(...lines.slice(max)); const l = lines.slice(0, max); const groups = l.reduce((a, c) => { const g = a.at(-1); if (g && (g.length < (pace === 'fast' ? 1 : 2) || (g.length < 3 && /^\p{Ll}/u.test(c)))) g.push(c); else a.push([c]); return a; }, []); // a sentence cut in two stays in one scene
    groups.forEach((g, k) => { const n = k + 1, seen = painted(look(note), g), v = !scenes.length && seen.effect === 'mist' ? { effect: 'page' } : seen; add(`${id}-${n}`, v, g); }); };

  if (name === 'recap') {
    // A session can recap itself, once it has been played. Otherwise the last session is the one before it.
    const self = s.recap || s.format === 'recap' || (s.shown && !previously); if (!previously && !self) throw new Error('The recap template needs "previously" in the session\'s properties: a link to the last session, which must not be secret.');
    const past = [previously, self && s].filter(Boolean), lines = past.flatMap((n) => { const t = sections(n.text); return cut(t['player safe'] || t.premise || t['']); });
    if (!lines.length && self) throw new Error('There is nothing to recap. Highlight something that happened.');
    if (!lines.length && previously.shown) throw new Error('There is nothing to recap. Go back to "What players see" and highlight something in the last session.');
    if (!lines.length) throw new Error('There is nothing to recap. In the last session\'s note, write what happened under a "## Player Safe" heading.');
    const shown = spread(lines, T.recap); leftOut.push(...lines.filter((l) => !shown.includes(l))); const first = shown.length < 3 || ENDS.test(shown[1]) ? 2 : ENDS.test(shown[0]) ? 1 : 3, images = past.flatMap(pics).map((i) => pictures[i].file);
    add('previously', images.length ? { effect: 'shards', images } : { effect: 'page' }, ['Previously…', ...shown.slice(0, first)]);
    if (shown.length > first) story('recap', { images: past.flatMap(pics) }, shown.slice(first), 99);
    told = Boolean(self);
  }
  const text = sections(s.text), premise = told ? [] : cut(text.premise || text['']);
  story('premise', s, premise.length ? premise : name === 'recap' ? [] : cut(text['player safe']), T.premise);
  notes.push(...(text['trailer beats'] ?? '').split('\n').map(tidy).filter((l) => l && !l.includes(REDACTED)));

  const rank = (n) => n.type === 'location' ? 0 : n.type === 'faction' ? 1 : n.type === 'pc' ? 2 : n.role?.toLowerCase() === 'ally' ? 3 : n.role?.toLowerCase() === 'villain' ? 5 : 4;
  const cast = source.featured.filter((n) => !n.isThreat && (n.shown ? usable(n.name) || n.text || pics(n).length : !['session', 'campaign'].includes(n.type) && usable(n.name)) && (n.shown || usable(n.hook) || usable(n.quote) || pics(n).length)).sort((a, b) => rank(a) - rank(b));
  const words = (n) => [...cut(usable(n.hook)), ...(n.shown ? cut(n.text) : []), ...(usable(n.quote) ? cut(usable(n.quote)).map((q, i, a) => a.length === 1 ? quoted(q) : i ? i === a.length - 1 ? q.replace(/["”]*$/, '”') : q : q.replace(/^["“]*/, '“')) : [])];
  cast.slice(0, T.cast).forEach((n, i) => {
    const all = words(n), v = painted(look(n), n.type === 'location' ? [...all, usable(n.name) ?? ''] : all), id = `cast-${i + 1}`; if (!all.length) return usable(n.name) ? add(id, v, [n.name]) : scenes.push({ id, ...v, captions: [] }); const most = pace === 'fast' ? 2 : n.shown ? 4 : 99, lines = all.slice(0, most); if (n.shown) leftOut.push(...all.slice(most));
    add(id, v, lines); if (usable(n.name)) scenes.at(-1).captions.push({ text: n.name, caps: true, italic: false, silent: true });
  });
  const missing = cast.slice(T.cast), missed = missing.map((n) => n.name || 'someone unnamed');
  let turn = -1; const foe = source.featured.find((n) => n.isThreat && (usable(n.name) || (n.shown && words(n).length)));
  if (foe) { const every = words(foe), l = foe.shown ? every.slice(0, 4) : every, at = scenes.length; leftOut.push(...every.slice(l.length)); if (add('threat', painted(look(foe), l), l.length ? l : [foe.name])) { turn = at; Object.assign(scenes[at], sound('threat')); } }
  if (usable(s.stakes) && T.stakes !== false) { const at = scenes.length; add('stakes', painted(plain(behind(main)), cut(s.stakes)), cut(s.stakes)); if (turn < 0 && scenes.length > at) turn = at; }
  if (usable(s.tagline)) {
    const rows = inkRows(usable(s.tagline)); if (rows) scenes.push({ id: 'tagline', effect: 'ink', captions: [{ text: rows }] }); else story('tagline', s, cut(s.tagline), 2);
  }
  // A session being recapped is over, so its own date isn't shown. A written recap can give the next one.
  const when = told && (s.format !== 'recap' || s.date === 'Coming soon') ? '' : usable(s.date), title = usable(s.title) || usable(s.name); if (!title) throw new Error('The title contains the name of a secret note. Change "title" in the note.');
  if (scenes[0] && turn !== 0) Object.assign(scenes[0], sound('open'));
  scenes.push({ id: 'title', effect: 'title', title, ...(T.subtitle ? { subtitle: T.subtitle } : {}), ...(when ? { date: when } : {}), ...(main ? { backdrop: main } : {}), ...sound('title') });
  const unused = [...leftOut, ...missing.flatMap(words)];
  const board = { fps: 30, style: mood, pace, transition: L.join, ...(turn > 0 ? { turn: scenes[turn].id } : {}), ...(notes.length ? { notes } : {}), ...(unused.length ? { unused } : {}), scenes: scenes.map((x) => timed(x, pace)) };
  return { board: score(board), leftOut, missed };
}

/** The fullest draft that fits the length asked for. When even the shortest is too long, the shortest. */
export function draftToLength(source, name, pictures, opts = {}) {
  if (!opts.length) return draft(source, name, pictures, opts);
  const total = (d) => d.board.scenes.reduce((n, s) => n + s.seconds, 0), key = name === 'recap' ? 'recap' : 'premise', tried = [];
  for (const stakes of [true, false]) for (let story = 1; story <= 9; story++) for (let cast = 0; cast <= 8; cast++) { const d = draft(source, name, pictures, { ...opts, limits: { [key]: story, ...(name === 'recap' ? { premise: 2 } : {}), cast, stakes } }); tried.push({ d, time: total(d), uneven: Math.abs(story / 2 - cast) + (stakes ? 0 : 20) }); }
  const fits = tried.filter((x) => x.time <= opts.length * 1.08); if (!fits.length) return tried.reduce((a, b) => b.time < a.time ? b : a).d;
  // What happened matters most in a recap, so it goes in before anything else.
  if (name === 'recap') { const told = (x) => x.d.board.scenes.filter((s) => /^(previously|recap)/.test(s.id)).reduce((n, s) => n + s.captions.length, 0), most = Math.max(...fits.map(told)); return fits.filter((x) => told(x) === most).reduce((a, b) => b.time > a.time ? b : a).d; }
  const longest = Math.max(...fits.map((x) => x.time)); return fits.filter((x) => x.time >= longest - (longest > opts.length * .9 ? opts.length * .12 : .01)).reduce((a, b) => b.uneven < a.uneven ? b : a).d;
}
/** Change the mood of a storyboard that already exists: mist colours and the mood's own sounds follow it. */
export function restyle(board, mood) {
  const old = STYLES[board.style] ?? STYLES.mysterious, L = STYLES[mood], ours = Object.values(old.sounds).filter(Boolean).map((x) => x[0]), { scenes } = board; let mists = 0;
  const give = (s, k) => { if (s && L.sounds[k]) (s.sounds ??= []).push({ name: L.sounds[k][0], at: L.sounds[k][1], gain: L.sounds[k][2] }); };
  for (const s of scenes) { if (s.effect === 'mist') s.tint = L.tints[mists++ % L.tints.length]; if (s.sounds) { s.sounds = s.sounds.filter((x) => x.when || !ours.includes(x.name)); if (!s.sounds.length) delete s.sounds; } }
  const turn = scenes.find((s) => s.id === board.turn); if (scenes[0] !== turn && scenes[0].effect !== 'title') give(scenes[0], 'open'); if (turn?.id === 'threat') give(turn, 'threat'); give(scenes.findLast((s) => s.effect === 'title'), 'title'); if (board.transition === old.join) board.transition = L.join; board.style = mood; return board;
}
/** What to suggest for a note, before anyone chooses. */
export function suggest(data) {
  const one = (v) => String((Array.isArray(v) ? v[0] : v) ?? '').toLowerCase(), template = one(data.type) === 'campaign' ? 'promo' : ['oneshot', 'recap'].includes(one(data.format)) ? one(data.format) : 'intro', mood = moodFor(one(data.tone));
  return { template, mood, pace: paceFor(mood, template), length: ['oneshot', 'recap'].includes(template) ? 30 : 60, voice: 'none' };
}

/** Pictures from secret notes, unlocked for this trailer and no other. */
const onlyOnce = ({ pages, images }) => { const from = new Set(pages.filter((p) => p.secret).flatMap((p) => p.pictures.filter((x) => x.picked).map((x) => x.file))); return images.filter((i) => from.has(i.source)).map((i) => i.file); };

const slug = (t) => t.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'trailer';
export function create(note, { template, out, vault, mood, pace, length, voice, shown, names } = {}) {
  for (const [what, v, of] of [['mood', mood, STYLES], ['pace', pace, PACES], ['voice', voice, VOICES]]) if (v && !Object.hasOwn(of, v)) throw new Error(`There is no ${what} called "${v}". Choose from: ${Object.keys(of).join(', ')}.`);
  if (length != null && !(length >= 15 && length <= 300)) throw new Error(`The length must be from 15 to 300 seconds, such as ${LENGTHS.join(', ')}.`);
  if (template && !Object.hasOwn(TEMPLATES, template)) throw new Error(`There is no template called "${template}". Choose from: ${Object.keys(TEMPLATES).join(', ')}.`);
  const result = filter(note, { vault, shown, names }), { session } = result.source, best = suggest(session), name = template ?? best.template, opts = { mood: mood ?? best.mood, length }; opts.pace = pace ?? paceFor(opts.mood, name);
  if (shown && !length) opts.limits = { premise: 99, cast: 99, recap: 99 }; // everything the GM picked
  const dir = path.resolve(out ?? path.join('trailer-output', `${slug(usable(session.title) || 'trailer')}-${name}`));
  if (fs.existsSync(dir) && (!fs.statSync(dir).isDirectory() || fs.readdirSync(dir).length)) throw new Error(`${dir} already has something in it, and your edits may be there. Use --out to name a new folder.`);
  let real = dir; const tail = []; while (!fs.existsSync(real)) { tail.unshift(path.basename(real)); real = path.dirname(real); } const rel = path.relative(result.root, path.join(fs.realpathSync(real), ...tail)), inVault = rel.split(path.sep);
  // On Windows, the way to another drive is a full path such as C:\Videos.
  if (inVault[0] !== '..' && !path.isAbsolute(rel) && !inVault.some((p) => p.startsWith('trailer-output'))) throw new Error('That folder is inside your vault, so its copies would be mistaken for notes. Choose one outside the vault, or call it trailer-output.');
  draft(result.source, name, {}, opts); // fails here, before anything is written, if the template can't be filled
  write(result, dir); fs.writeFileSync(path.join(dir, 'withheld.json'), JSON.stringify(withheldList(result.secretNames, result.safeNames)) + '\n');
  if (shown) fs.writeFileSync(path.join(dir, 'player-view.json'), JSON.stringify({ vault: result.root, note: result.file, shown, once: onlyOnce(result) }, null, 2) + '\n');
  const problems = [], pictures = {};
  for (const i of result.images) { const size = pictureSize(path.join(dir, i.file)); if (size?.every((n) => n > 0)) pictures[i.id] = { file: i.file, size, map: /map/i.test(path.basename(i.source)) }; else problems.push(`${i.file} can't be read as a picture, so it wasn't used.`); }
  const d = draftToLength(result.source, name, pictures, opts); if (voice) d.board.voice = voice; const file = path.join(dir, 'trailer.json'); fs.writeFileSync(file, JSON.stringify(d.board, null, 2) + '\n');
  const project = load(file), found = check(project); return { ...d, ...found, dir, file, project, template: name, problems, warnings: [...result.source.warnings, ...found.warnings], withheld: result.report.length };
}
