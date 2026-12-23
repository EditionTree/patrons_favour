// Turns a session or campaign note into a first storyboard: the GM's own player-safe words, placed by a template. No AI.
import fs from 'node:fs';
import path from 'node:path';
import { prepare as filter, REDACTED, write } from '../skills/trailer/scripts/prepare_source.mjs';
import { check, load } from './storyboard.mjs';
import { withheldList } from './withheld.mjs';

/** premise and recap are the most captions to take; cast is the most people and places to show. */
export const TEMPLATES = {
  intro: { about: 'sets up the next session', premise: 4, cast: 4 },
  recap: { about: '"previously on": what happened last time, then what comes next', recap: 5, premise: 2, cast: 1 },
  promo: { about: 'sells the whole campaign: the world, the party, the danger', premise: 4, cast: 6 },
  oneshot: { about: 'a short teaser for a single evening', premise: 2, cast: 2, subtitle: 'A one-shot adventure' },
};
const CREDIT = 'Music: “Darkest Child” and “Long Note Two” by Kevin MacLeod (incompetech.com), CC BY 4.0, edited';
const MIST = [[.50, .62, .74], [.74, .56, .36], [.44, .66, .58], [.62, .52, .72]]; // moonlight, lamplight, marsh, dusk
const TRACK = 72, WORDS = 16, CHARS = 95, ROW = 102;
const count = (t) => t.trim().split(/\s+/).length;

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
function halve(t) {
  if (count(t) <= WORDS && t.length <= CHARS) return [t];
  const gaps = [...t.matchAll(/\s+/g)].map((m) => ({ i: m.index, clause: /[,;:.!?…—–]["”’')]*$/.test(t.slice(0, m.index)) })), near = (g) => Math.abs(g.i - t.length / 2) + (g.clause ? 0 : t.length * .3);
  if (!gaps.length) return [t];
  const g = gaps.reduce((a, b) => near(b) < near(a) ? b : a); return [...halve(t.slice(0, g.i)), ...halve(t.slice(g.i).trim())];
}
/** Captions, word for word. Anything from a redacted name to the end of its paragraph is dropped: what follows is probably about the secret. */
export function captionsFrom(text) {
  const out = [], segment = new Intl.Segmenter('en', { granularity: 'sentence' });
  const paragraphs = (text ?? '').split(/\n\s*\n/).flatMap((p) => { const rows = p.split('\n').filter((l) => l.trim() && !/^\s*(\||[-*_]{3,}\s*$|#{1,6}\s)/.test(l)); return rows.some(listItem) ? rows.reduce((a, l) => { if (listItem(l) || !a.length) a.push([l]); else a.at(-1).push(l); return a; }, []) : [rows]; });
  for (const p of paragraphs) {
    const rows = p.map(tidy).filter(Boolean); if (!rows.length) continue;
    if (rows.length > 1 && rows.every((r) => r.length <= 48)) { if (!rows.some((r) => r.includes(REDACTED))) for (let i = 0; i < rows.length; i += 4) out.push(rows.slice(i, i + 4).join('\n')); continue; } // verse keeps its lines
    let joined = '';
    for (const { segment: raw } of segment.segment(rows.join(' '))) {
      const s = raw.trim(); if (s.includes(REDACTED)) break; if (!s) continue;
      const both = joined ? `${joined} ${s}` : s;
      if (count(both) <= WORDS && both.length <= CHARS) { joined = both; continue; }
      if (joined) out.push(joined); const parts = halve(s); joined = parts.pop(); out.push(...parts);
    }
    if (joined) out.push(joined);
  }
  return out;
}
const usable = (v) => v && !v.includes(REDACTED) ? v.trim() : '';
const quoted = (q) => `“${q.replace(/^["“”']+|["“”']+$/g, '')}”`;

// ---------------------------------------------------------------- pictures

/** Width and height from a picture's own header, or null if it isn't a picture we can read. */
export function pictureSize(file) {
  const b = fs.readFileSync(file);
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

const hold = (t) => Math.max(.5 + .3 * count(t), (count(t) - 1) * .34 + 2.4);
const tenth = (n) => Math.ceil(n * 10 - 1e-6) / 10;
/** Give captions their times, one after another, and make the scene long enough to read them all. */
function timed(scene, lines, { size = 80, width = 50 } = {}) {
  let at = 1.2; const low = !['page', 'shards', 'ink'].includes(scene.effect);
  const captions = lines.map((l, i) => {
    const c = { text: l, at: tenth(at) }, end = c.at + hold(l), rows = l.split('\n').reduce((n, r) => n + Math.ceil(r.length / width), 0);
    if (low && rows > 2) c.y = 850 - (rows - 2) * ROW; if (scene.effect === 'page') { c.y = Math.max(200, 570 - (rows - 1) * 46); if (scene.image) c.x = 200; else c.place = 'centre'; } if (size !== 80) c.size = size;
    if (i < lines.length - 1) c.until = tenth(end); at = end + .3; return c;
  });
  return { ...scene, seconds: tenth(at + .8), captions };
}
/** Lay the bundled tracks end to end, so the music never stops. It changes where the story turns. */
function music(scenes, turn) {
  const starts = []; let t = 0; for (const s of scenes) { starts.push(t); t += s.seconds; }
  const out = [], lay = (file, from, to) => { for (let a = from; to - a > .1; a += TRACK - 4) { const i = starts.findLastIndex((x) => x <= a + 1e-6); out.push({ file, scene: scenes[i].id, at: +(a - starts[i]).toFixed(2), seconds: +Math.min(TRACK, to - a).toFixed(2), fadeIn: a === from && from ? .3 : 2, fadeOut: 4 }); if (to - a <= TRACK) break; } };
  const mid = turn > 0 ? starts[turn] : t; lay('bundled:darkest-child', 0, Math.min(t, mid + (mid < t ? 3 : 0))); if (mid < t) lay('bundled:long-note-two', mid, t); return out;
}

/** source is the filter's output; pictures maps an image id to { file, size, map }. */
export function draft(source, name, pictures = {}) {
  const T = TEMPLATES[name], { session: s, previously } = source, scenes = [], used = new Set(), leftOut = [], notes = [];
  const add = (id, scene, lines, o) => { if (lines.length) scenes.push(timed({ id, ...scene }, lines, o)); return lines.length > 0; };
  const pics = (n) => (n?.images ?? []).filter((i) => pictures[i]), fresh = (n) => { const i = pics(n).find((x) => !used.has(x)); if (i) used.add(i); return i && pictures[i]; };
  const mood = pics(s).map((i) => pictures[i].file)[0];
  let shots = 0, mists = 0;
  const plain = (b) => b.backdrop ? { effect: 'float', ...b } : { effect: 'mist', tint: MIST[mists % MIST.length], seed: mists++ };
  /** A picture already seen can return dimly behind words, but not over and over. */
  const shown = (file) => scenes.map((x) => x.backdrop === file), behind = (file, own) => file && !shown(file).some(Boolean) && (own || !scenes.slice(-2).some((x) => x.image === file)) ? { backdrop: file } : {};
  /** Each picture is the subject of one scene only. Later mentions get a dim backdrop. */
  const look = (n) => {
    const p = fresh(n), own = pics(n).map((i) => pictures[i].file)[0]; if (!p) return plain(behind(own ?? mood, own));
    if (p.map) return { effect: 'page', image: p.file }; const [w, h] = p.size; if (h > w * 1.1) return { effect: 'float', image: p.file, ...(mood && mood !== p.file ? { backdrop: mood } : {}) };
    const c = [Math.round(w / 2), Math.round(h / 2)]; return { effect: 'room', image: p.file, camera: shots++ % 2 ? { from: [...c, 1.22], to: [...c, 1.08] } : { from: [...c, 1.06], to: [...c, 1.2] } };
  };
  const story = (id, note, lines, max) => { leftOut.push(...lines.slice(max)); const l = lines.slice(0, max); const groups = l.reduce((a, c) => { const g = a.at(-1); if (g && (g.length < 2 || (g.length < 3 && /^\p{Ll}/u.test(c)))) g.push(c); else a.push([c]); return a; }, []); // a sentence cut in two stays in one scene
    groups.forEach((g, k) => { const n = k + 1, seen = look(note), v = !scenes.length && seen.effect === 'mist' ? { effect: 'page' } : seen; add(`${id}-${n}`, v, g, v.effect === 'page' ? { size: 72, width: v.image ? 24 : 44 } : {}); }); };

  if (name === 'recap') {
    if (!previously) throw new Error('The recap template needs "previously" in the session\'s properties: a link to the last session, which must not be secret.');
    const t = sections(previously.text), lines = captionsFrom(t['player safe'] || t.premise || t['']);
    if (!lines.length) throw new Error('There is nothing to recap. In the last session\'s note, write what happened under a "## Player Safe" heading.');
    leftOut.push(...lines.slice(T.recap)); const shown = lines.slice(0, T.recap), images = pics(previously).map((i) => pictures[i].file);
    add('previously', images.length ? { effect: 'shards', images } : { effect: 'page' }, ['Previously…', ...shown.slice(0, 2)], images.length ? { size: 84 } : { size: 72, width: 44 });
    if (shown.length > 2) story('recap', previously, shown.slice(2), 9);
  }
  const text = sections(s.text), premise = captionsFrom(text.premise || text['']);
  story('premise', s, premise.length ? premise : name === 'recap' ? [] : captionsFrom(text['player safe']), T.premise);
  notes.push(...(text['trailer beats'] ?? '').split('\n').map(tidy).filter((l) => l && !l.includes(REDACTED)));

  const rank = (n) => n.type === 'location' ? 0 : n.type === 'faction' ? 1 : n.type === 'pc' ? 2 : n.role?.toLowerCase() === 'ally' ? 3 : n.role?.toLowerCase() === 'villain' ? 5 : 4;
  const cast = source.featured.filter((n) => !n.isThreat && !['session', 'campaign'].includes(n.type) && usable(n.name) && (usable(n.hook) || usable(n.quote) || pics(n).length)).sort((a, b) => rank(a) - rank(b));
  const words = (n) => [...captionsFrom(usable(n.hook)), ...(usable(n.quote) ? captionsFrom(usable(n.quote)).map((q, i, a) => a.length === 1 ? quoted(q) : i ? i === a.length - 1 ? q.replace(/["”]*$/, '”') : q : q.replace(/^["“]*/, '“')) : [])];
  cast.slice(0, T.cast).forEach((n, i) => {
    const v = look(n), lines = words(n), id = `cast-${i + 1}`; if (!lines.length) return add(id, v, [n.name]);
    add(id, v, lines, v.effect === 'page' ? { size: 72, width: 24 } : {}); const c = scenes.at(-1).captions, top = Math.min(...c.map((x) => x.y ?? 850));
    c.push({ text: n.name, at: .5, y: top - 115, ...(v.effect === 'page' ? { size: 58 } : { size: 54, colour: 'brass', spacing: 4 }), caps: true, italic: false, silent: true });
  });
  const missed = cast.slice(T.cast).map((n) => n.name);
  let turn = -1; const foe = source.featured.find((n) => n.isThreat && usable(n.name));
  if (foe) { const l = words(foe), at = scenes.length; if (add('threat', look(foe), l.length ? l : [foe.name])) { turn = at; scenes[at].sounds = [{ name: 'heartbeat', at: 2.5 }]; } }
  if (usable(s.stakes)) { const at = scenes.length; add('stakes', plain(behind(mood)), captionsFrom(s.stakes)); if (turn < 0 && scenes.length > at) turn = at; }
  if (usable(s.tagline)) {
    const rows = usable(s.tagline).split(/\s+/).reduce((a, w) => { const j = `${a.at(-1)} ${w}`.trim(); if (j.length > 22 && a.at(-1)) a.push(w); else a[a.length - 1] = j; return a; }, ['']);
    if (rows.length <= 4) scenes.push({ id: 'tagline', effect: 'ink', seconds: tenth(1 + rows.join('\n').length * .1 + Math.max(2, .3 * count(s.tagline)) + .8), captions: [{ text: rows.join('\n'), at: 1 }] }); else story('tagline', s, captionsFrom(s.tagline), 2);
  }
  const title = usable(s.title) || usable(s.name); if (!title) throw new Error('The title contains the name of a secret note. Change "title" in the note.');
  if (scenes[0]) scenes[0].sounds = [{ name: 'drone', at: 0, gain: -3 }];
  scenes.push({ id: 'title', effect: 'title', seconds: 10, title, ...(T.subtitle ? { subtitle: T.subtitle } : {}), ...(usable(s.date) ? { date: usable(s.date) } : {}), credit: CREDIT, ...(mood ? { backdrop: mood } : {}), fadeOut: 2, sounds: [{ name: 'boom', at: 0 }] });
  return { board: { fps: 30, ...(notes.length ? { notes } : {}), scenes, music: music(scenes, turn) }, leftOut, missed };
}

const slug = (t) => t.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'trailer';
export function create(note, { template, out, vault } = {}) {
  if (template && !Object.hasOwn(TEMPLATES, template)) throw new Error(`There is no template called "${template}". Choose from: ${Object.keys(TEMPLATES).join(', ')}.`);
  const result = filter(note, { vault }), { session } = result.source, name = template ?? (session.type === 'campaign' ? 'promo' : session.format === 'oneshot' ? 'oneshot' : 'intro');
  const dir = path.resolve(out ?? path.join('trailer-output', `${slug(usable(session.title) || 'trailer')}-${name}`));
  if (fs.existsSync(dir) && (!fs.statSync(dir).isDirectory() || fs.readdirSync(dir).length)) throw new Error(`${dir} already has something in it, and your edits may be there. Use --out to name a new folder.`);
  let real = dir; const tail = []; while (!fs.existsSync(real)) { tail.unshift(path.basename(real)); real = path.dirname(real); } const inVault = path.relative(result.root, path.join(fs.realpathSync(real), ...tail)).split(path.sep);
  if (inVault[0] !== '..' && !path.isAbsolute(inVault[0]) && !inVault.some((p) => p.startsWith('trailer-output'))) throw new Error('That folder is inside your vault, so its copies would be mistaken for notes. Choose one outside the vault, or call it trailer-output.');
  draft(result.source, name); // fails here, before anything is written, if the template can't be filled
  write(result, dir); fs.writeFileSync(path.join(dir, 'withheld.json'), JSON.stringify(withheldList(result.secretNames, result.safeNames)) + '\n');
  const problems = [], pictures = {};
  for (const i of result.images) { const size = pictureSize(path.join(dir, i.file)); if (size?.every((n) => n > 0)) pictures[i.id] = { file: i.file, size, map: /map/i.test(path.basename(i.source)) }; else problems.push(`${i.file} can't be read as a picture, so it wasn't used.`); }
  const d = draft(result.source, name, pictures), file = path.join(dir, 'trailer.json'); fs.writeFileSync(file, JSON.stringify(d.board, null, 2) + '\n');
  const project = load(file), found = check(project); return { ...d, ...found, dir, file, project, template: name, problems, warnings: [...result.source.warnings, ...found.warnings], withheld: result.report.length };
}
