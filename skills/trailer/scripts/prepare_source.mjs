#!/usr/bin/env node
/**
 * Spoiler filter for /trailer. No dependencies; Node 22+.
 *
 *   node prepare_source.mjs "path/to/Session 12.md" [--vault DIR] [--out DIR]
 *
 * Reads one Obsidian session (or campaign) note plus the notes it features (one level deep)
 * and writes to the output directory:
 *
 *   player-safe-source.md    everything the trailer is allowed to know
 *   player-safe-source.json  the same, structured
 *   images/                  copies of the images the trailer may show
 *   gm-report.md             what was withheld and why. CONTAINS SPOILERS.
 *
 * Nothing about withheld material is printed to stdout or put in the
 * player-safe files, because the agent writing the trailer reads those.
 *
 * A note's text is hidden unless it is under a player-facing heading, or the GM
 * picked it word for word (see "Picking by hand"). Rule of thumb throughout:
 * when the markup is ambiguous, hide more.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const TYPES = new Set(['campaign', 'session', 'pc', 'npc', 'location', 'faction']);
const MAIN = new Set(['campaign', 'session']); // notes a trailer can be about
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const SESSION_FIELDS = ['title', 'date', 'format', 'stakes', 'status', 'tagline', 'tone'];
const NOTE_FIELDS = ['hook', 'quote', 'role'];
const LINK_FIELDS = ['featured', 'threat', 'previously', 'image'];
const KNOWN = new Set(['type', 'secret', 'trailer', 'aliases', 'alias', ...SESSION_FIELDS, ...NOTE_FIELDS, ...LINK_FIELDS]);
export const REDACTED = '[REDACTED]';

export class FatalError extends Error {}

// ---------------------------------------------------------------- frontmatter

function scalar(raw) {
  const s = raw.trim();
  let m;
  if ((m = s.match(/^"((?:[^"\\]|\\.)*)"\s*(?:#.*)?$/))) return m[1].replace(/\\(["\\])/g, '$1').replace(/\\n/g, ' ');
  if ((m = s.match(/^'((?:[^']|'')*)'\s*(?:#.*)?$/))) return m[1].replace(/''/g, "'");
  if (s.startsWith('#')) return '';
  return s.replace(/\s+#.*$/, '').trim();
}

function inlineList(raw) {
  const inner = raw.trim().replace(/\s+#.*$/, '').replace(/^\[|\]$/g, '');
  const items = inner.match(/\s*"(?:[^"\\]|\\.)*"|\s*'(?:[^']|'')*'|[^,]+/g) ?? [];
  return items.map(scalar).filter(Boolean);
}

/**
 * Parse the subset of YAML that Obsidian properties use.
 * Returns { data, body, error }. An error means the note cannot be trusted.
 */
export function parseNote(text) {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  // Obsidian Importer escapes [[links]] that were typed by hand in OneNote.
  text = text.replace(/\\\[\\\[([^\]\n]+?)\\\]\\\]/g, '[[$1]]');
  const lines = text.split('\n');
  const data = Object.create(null);
  if (lines[0].trimEnd() !== '---') return { data, body: text, error: null };
  const end = lines.findIndex((l, i) => i > 0 && l.trimEnd() === '---');
  if (end < 0) return { data, body: '', error: 'the properties block is never closed' };

  const set = (key, value) => {
    // Duplicate key: keep every value, so `secret: true` cannot be overridden.
    if (key in data) data[key] = [].concat(data[key], value);
    else data[key] = value;
  };
  for (let i = 1; i < end; i++) {
    const line = lines[i];
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const m = line.match(/^(?:"([^"]+)"|'([^']+)'|([^\s:#'"-][^:]*?))\s*:(?:\s+(.*))?$/);
    if (!m) return { data, body: '', error: `property line ${i + 1} is not readable` };
    const key = (m[1] ?? m[2] ?? m[3]).trim().toLowerCase();
    const rest = (m[4] ?? '').trim();
    const block = [];
    while (i + 1 < end && (/^\s+\S/.test(lines[i + 1]) || /^-\s/.test(lines[i + 1]) || !lines[i + 1].trim())) block.push(lines[++i]);
    // `secret` buried inside a nested property still counts.
    if (block.some((l) => /^\s*(?:-\s+)?["']?secret["']?\s*:(?!\s*["']?false\b)/i.test(l))) set('secret', 'true');
    if (/^[|>][+-]?\d?$/.test(rest)) set(key, block.map((l) => l.trim()).filter(Boolean).join(' '));
    else if (!rest || rest.startsWith('#')) {
      const items = block.filter((l) => /^\s*-\s+/.test(l)).map((l) => scalar(l.replace(/^\s*-\s+/, '')));
      set(key, items.length ? items : '');
    } else if (/^\[(?!\[)/.test(rest) || /^\[\[[^\]]*\]\]\s*,/.test(rest)) set(key, inlineList(rest));
    else set(key, [scalar(rest), ...block.map((l) => l.trim())].filter(Boolean).join(' '));
  }
  return { data, body: lines.slice(end + 1).join('\n'), error: null };
}

const first = (v) => (Array.isArray(v) ? v[0] : v) ?? '';
const list = (v) => (v === undefined || v === '' ? [] : [].concat(v).filter(Boolean));

/** Why this note must not be used, or null. Anything but a clear "false" is secret. */
export function secretReason({ data, error }, rawBody) {
  if (error) return error;
  if ('secret' in data) {
    const values = [].concat(data.secret);
    if (values.some((v) => String(v).toLowerCase() !== 'false')) return `marked "secret: ${values.join(', ')}"${values.join('') ? '' : ' (empty; set it to false or remove it)'}`;
  }
  // Dataview inline field in the body, e.g. "secret:: true" or "[secret:: true]".
  if (/(?:^|[\s[(>*_-])secret[*_]*::(?![*_ \t]*false\b)/im.test(rawBody)) return 'marked secret by an inline field';
  return null;
}

// ----------------------------------------------------------------------- body

/**
 * Remove %% comments %%, <!-- comments --> and code. Fail-closed cases (an
 * unclosed marker, or one marker nested in another so that open and close can
 * be paired two ways) hide everything from there to the end of the note.
 */
export function stripComments(body) {
  const hidden = [];
  let out = '';
  let i = 0;
  const keepLines = (s) => s.replace(/[^\n]/g, '');
  const hideRest = (why) => {
    hidden.push(why);
    return { text: out, hidden };
  };
  while (i < body.length) {
    const atLineStart = i === 0 || body[i - 1] === '\n';
    if (atLineStart) {
      const fence = body.slice(i).match(/^[ \t>]*(?:[-*+]\s+)?(`{3,}|~{3,})[^\n]*/);
      if (fence) {
        const start = i + fence[0].length;
        const close = new RegExp(`\\n[ \\t>]*${fence[1][0]}{${fence[1].length},}[ \\t]*(?=\\n|$)`).exec(body.slice(start));
        if (!close) return hideRest('an unclosed code block, and everything after it');
        const stop = start + close.index + close[0].length;
        if (/%%|<!--/.test(body.slice(i, stop))) return hideRest('a code block containing comment markers, and everything after it');
        out += keepLines(body.slice(i, stop));
        i = stop;
        continue;
      }
    }
    if (body.startsWith('%%', i)) {
      const stop = body.indexOf('%%', i + 2);
      if (stop < 0) return hideRest('an unclosed %% comment, and everything after it');
      const inner = body.slice(i + 2, stop);
      if (inner.includes('<!--')) return hideRest('overlapping comment markers, and everything after them');
      hidden.push('a %% comment');
      out += keepLines(inner);
      i = stop + 2;
      continue;
    }
    if (body.startsWith('<!--', i)) {
      const stop = body.indexOf('-->', i + 4);
      if (stop < 0) return hideRest('an unclosed HTML comment, and everything after it');
      const inner = body.slice(i + 4, stop);
      if (inner.includes('%%')) return hideRest('overlapping comment markers, and everything after them');
      hidden.push('an HTML comment');
      out += keepLines(inner);
      i = stop + 3;
      continue;
    }
    if (body[i] === '`') {
      const run = body.slice(i).match(/^`+/)[0];
      const para = body.slice(i + run.length).split(/\n\s*\n/)[0];
      const stop = para.indexOf(run);
      if (stop >= 0 && /%%|<!--/.test(para.slice(0, stop))) return hideRest('inline code containing comment markers, and everything after it');
      out += run;
      i += run.length;
      continue;
    }
    out += body[i++];
  }
  return { text: out, hidden };
}

const plain = (s) => s.replace(/[*_~=`#]/g, '').replace(/^[^\p{L}\p{N}]+/u, '').replace(/[\s\u00a0_-]+/g, ' ').trim();
const isGmTitle = (s) => /^(?:for )?(?:[gd]m|game master|dungeon master)(?:'?s)?\b|^secrets?(?: (?:and|&) clues)?$|^spoilers?\b/i.test(plain(s));
const GM_MARK = /\b(?:[gd]m|game master|dungeon master)[\s\u00a0*_-]*(?:only|eyes)\b|\[!\s*(?:[gd]m|secret|spoiler)/i;

/** Drop GM Only sections. Expects text that has been through stripComments. */
export function stripGmSections(text) {
  const hidden = [];
  const kept = [];
  const lines = text.split('\n');
  // Open hidden runs, outermost first. Each ends at the next heading of its own
  // level (0 = any heading), which also ends the deeper runs opened inside it.
  let open = [];
  const overrun = new Set();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const atx = line.match(/^[ \t>]*(?:[-*+]\s+)?(#{1,6})[\s\u00a0]+(.*)$/);
    const setext = !atx && line.trim() && /^ {0,3}(=+|-+)\s*$/.test(lines[i + 1] ?? '');
    const title = atx ? atx[2] : setext ? line : null;
    const level = atx ? atx[1].length : setext ? (lines[i + 1].trim()[0] === '=' ? 1 : 2) : null;

    if (title !== null && (isGmTitle(title) || GM_MARK.test(title))) {
      hidden.push(`section "${title.trim()}"`);
      if (!open.some((o) => o.level === level)) open.push({ level, title: title.trim() });
      continue;
    }
    // Only a plain, unquoted heading ends a hidden run.
    if (open.length && atx && /^#/.test(line)) {
      const at = open.findIndex((o) => o.level === level);
      open = open.filter((o, j) => o.level !== 0 && o.level !== level && !(at >= 0 && j > at && o.level > level));
      for (const o of open) if (level < o.level) overrun.add(`"${title.trim()}", because it follows "${o.title}" with no level ${o.level} heading in between`);
    }
    if (open.length) continue;
    // "**GM Notes**" or a typed "## GM Notes" that the importer escaped.
    const pseudo = /^[ \t>]*(?:\\?#{1,6}\s|(?:[*_]{2}|<u>|==).*(?:[*_]{2}|<\/u>|==):?\s*$)/.test(line) && isGmTitle(line.replace(/<\/?u>|\\/g, ''));
    if (pseudo || GM_MARK.test(line)) {
      hidden.push('text marked for the GM outside a heading, up to the next heading');
      open.push({ level: 0, title: 'GM only text' });
      continue;
    }
    kept.push(line);
  }
  for (const o of overrun) hidden.push(`section ${o}`);
  return { text: kept.join('\n'), hidden, overrun: overrun.size > 0 };
}

/**
 * Keep only text under a "Player Safe" heading, or in a session note also
 * "Premise" and "Trailer beats". Everything else is presumed to be GM notes.
 * Expects text that has been through stripGmSections.
 */
export function keepPlayerSafe(text, isSession) {
  const kept = [];
  const lines = text.split('\n');
  let withheld = false;
  let inside = 0; // level of the player-facing heading we are under; 0 = none
  for (let i = 0; i < lines.length; i++) {
    const atx = lines[i].match(/^(#{1,6})[\s\u00a0]+(.*)$/);
    const setext = !atx && lines[i].trim() && /^ {0,3}(=+|-+)\s*$/.test(lines[i + 1] ?? '');
    const level = atx ? atx[1].length : setext ? (lines[i + 1].trim()[0] === '=' ? 1 : 2) : 0;
    if (level && inside && level <= inside) inside = 0;
    if (atx && !inside) {
      const title = plain(atx[2]).replace(/:$/, '');
      if (/^(?:player safe|for (?:the )?players)$/i.test(title)) { inside = level; if (isSession) kept.push(lines[i]); continue; }
      if (isSession && /^(?:premise|trailer beats)$/i.test(title)) inside = level;
    }
    if (inside) kept.push(lines[i]);
    else if (lines[i].trim() && !level) withheld = true;
  }
  return { text: kept.join('\n'), withheld };
}

// ---------------------------------------------------------------------- vault

const norm = (s) => s.normalize('NFC').toLowerCase();

export function findVault(start) {
  for (let dir = path.resolve(start); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.obsidian'))) return dir;
    if (dir === path.dirname(dir)) return null;
  }
}

function indexVault(root) {
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      // Symlinks are skipped: they can point outside the vault.
      if (e.name.startsWith('.') || e.name === 'node_modules' || /^trailer-output/.test(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.isFile()) files.push(path.relative(root, full).split(path.sep).join('/'));
    }
  };
  walk(root);
  return files;
}

/** Every vault file a link target could mean. */
function resolve(files, target, wantNote) {
  let t = target.split('#')[0].split('^')[0].trim().replace(/^(?:\.{0,2}\/)+/, '');
  if (!t) return [];
  if (wantNote && !/\.md$/i.test(t)) t += '.md';
  t = norm(t);
  const hits = files.filter((f) => norm(f) === t || norm(f).endsWith('/' + t));
  // A link written with a folder names an exact path when one exists.
  const exact = t.includes('/') ? hits.filter((f) => norm(f) === t) : [];
  return exact.length ? exact : hits;
}

const LINK = /(!?)\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]|(!?)\[([^\]\n]*)\]\(\s*(?:<([^>\n]+)>|((?:[^()\s]|\([^()\s]*\))+))(?:\s+["'][^\n]*?["'])?\s*\)/g;

function* linksIn(text) {
  for (const m of text.matchAll(LINK)) {
    const wiki = m[2] !== undefined;
    let target = wiki ? m[2] : (m[6] ?? m[7]);
    if (!wiki) try { target = decodeURIComponent(target); } catch { /* keep as written */ }
    target = target.trim().replace(/\\$/, ''); // "\|" inside tables
    const external = /^[a-z][a-z0-9+.-]*:/i.test(target);
    const embed = Boolean(m[1] || m[4]);
    const ext = path.posix.extname(target.split('#')[0]).toLowerCase();
    yield {
      raw: m[0], embed, target, external,
      isImage: IMAGE_EXT.has(ext),
      isNote: !external && (wiki ? !IMAGE_EXT.has(ext) : ext === '.md' || !/^\.[a-z0-9]{1,5}$/.test(ext)),
      display: (wiki ? m[3] || target.split('#')[0].split('/').pop().replace(/\.md$/i, '') : m[5]).trim(),
    };
  }
}

const linkTarget = (value) => [...linksIn(value)][0]?.target ?? value.replace(/^!?\[\[|\]\]$/g, '').split('|')[0].trim();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const nameOf = (file) => path.posix.basename(file).replace(/\.md$/i, '');

function displayDate(raw) {
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/);
  if (!m) return raw;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCMonth() !== +m[2] - 1) return raw;
  return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d).replace(',', '');
}

// ------------------------------------------------------------ picking by hand

/** Undo the escapes and entities that importers leave, so they can't disguise a heading, a comment or a secret name. */
const loosen = (s) => s.replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, '$1').replace(/&nbsp;|&#160;|\u00a0/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&(?:#39|apos);/gi, "'").replace(/&amp;/gi, '&');
/** A line as people read it, without its markup. */
const readable = (l) => l.replace(/^[\s>]+/, '').replace(/^#{1,6}\s+/, '').replace(/^\[![^\]]*\][+-]?\s*/, '').replace(/^(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?/, '').replace(/<[^>]+>|\[\^[^\]]*\]|\s\^[\w-]+$/g, '').replace(/(\*\*|__|~~|==|`)/g, '').replace(/(^|[^\p{L}\p{N}])[*_](\S(?:.*?\S)?)[*_](?![\p{L}\p{N}])/gu, '$1$2').trim();
const sentences = (s) => [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(s)].map((x) => x.segment.trim()).filter((x) => /[\p{L}\p{N}]/u.test(x));

/**
 * Split text that has been filtered and redacted into headings and paragraphs of sentences.
 * redact is run again on each paragraph, because taking markup out can complete a name.
 */
function paragraphs(text, isSession, redact) {
  const out = [], lines = text.split('\n'); let inside = 0, area = '', run = [];
  const flush = () => {
    const rows = run.map(readable).filter(Boolean); run = []; if (!rows.length) return;
    const verse = rows.length > 1 && rows.every((r) => r.length <= 48);
    const parts = verse ? redact(rows.join('\n')).split('\n').filter((x) => /[\p{L}\p{N}]/u.test(x)) : sentences(redact(rows.join(' ')));
    if (parts.length) out.push({ area, verse, parts });
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], atx = line.match(/^(#{1,6})[\s\u00a0]+(.*)$/), setext = !atx && line.trim() && /^ {0,3}(=+|-+)\s*$/.test(lines[i + 1] ?? '');
    if (atx || setext) {
      flush(); const level = atx ? atx[1].length : lines[i + 1].trim()[0] === '=' ? 1 : 2, title = plain(atx ? atx[2] : line).replace(/:$/, '').toLowerCase();
      if (inside && level <= inside) { inside = 0; area = ''; }
      const kind = !atx ? '' : title === 'player safe' ? title : /^for (?:the )?players$/.test(title) ? 'for players' : isSession && /^(?:premise|trailer beats)$/.test(title) ? title : '';
      if (kind) { inside ||= level; area = kind; }
      const shown = redact(readable(atx ? atx[2] : line)); if (shown) out.push({ heading: shown }); if (setext) i++; continue;
    }
    if (!line.trim() || /^\s*[-*_]{3,}\s*$/.test(line)) { flush(); continue; }
    if (/^\s*\|/.test(line)) { flush(); if (!/^[\s|:-]+$/.test(line)) { const parts = line.split('|').map(readable).map(redact).filter((x) => /[\p{L}\p{N}]/u.test(x)); if (parts.length) out.push({ area, table: true, parts }); } continue; }
    if (/^[\s>]*(?:[-*+]|\d+[.)])\s+/.test(line)) flush();
    run.push(line);
  }
  flush(); return out;
}

// ----------------------------------------------------------------------- main

/**
 * shown is the GM's own choice of what players may see, instead of the headings and properties:
 *   { main: { picked, pictures }, notes: [{ note, as, unlocked, named, picked, pictures }] }
 * note is a path in the vault. as is "cast", "threat" or "previously". picked lists sentences as "text|…",
 * "hook|…" and so on, and pictures lists files. What is left out of an entry is suggested from the note, and
 * an entry without unlocked: true is never opened if its note is secret. The result's pages describe
 * every note in full, for the GM alone.
 *
 * names gives the real name of a note whose file is called something else, by its path in the vault.
 */
export function prepare(sessionPath, { vault, format, shown, names = {} } = {}) {
  if (!fs.existsSync(sessionPath)) throw new FatalError(`No such note: ${sessionPath}`);
  const sessionReal = fs.realpathSync(sessionPath);
  const rootGuess = vault ?? findVault(path.dirname(sessionReal));
  if (!rootGuess) throw new FatalError('No .obsidian folder found above this note. Pass the vault folder with --vault.');
  const root = fs.realpathSync(rootGuess);
  const sessionFile = path.relative(root, sessionReal).split(path.sep).join('/');
  const files = indexVault(root);
  if (!files.includes(sessionFile)) throw new FatalError('The session note is not inside the vault.');
  const noteFiles = files.filter((f) => /\.md$/i.test(f));

  const warnings = []; // safe for the agent to see
  const report = []; // GM only: { note, what }

  // Load every note, so links to secret notes can be recognised anywhere.
  const notes = new Map();
  for (const file of noteFiles) {
    const parsed = parseNote(fs.readFileSync(path.join(root, file), 'utf8'));
    notes.set(file, { file, name: Object.hasOwn(names, file) ? names[file] : nameOf(file), ...parsed, secret: secretReason(parsed, parsed.body) });
  }
  const session = notes.get(sessionFile);
  if (session.error) throw new FatalError(`The session note's properties can't be read: ${session.error}.`);
  if (session.secret) throw new FatalError('The session note is marked secret, so there is nothing a trailer may show.');
  const typeOf = (n) => String(first(n.data.type)).toLowerCase();
  if (!MAIN.has(typeOf(session))) throw new FatalError('The session note needs "type: session" in its properties (or "type: campaign" for a campaign note).');
  const blocked = (n) => list(n.data.trailer).some((v) => String(v).toLowerCase() !== 'true');
  if (blocked(session)) throw new FatalError('The session note has "trailer: false".');

  const clean = (note) => {
    if (note.safe === undefined) {
      const a = stripComments(note.body);
      const b = stripGmSections(a.text);
      const c = keepPlayerSafe(b.text, MAIN.has(typeOf(note)));
      note.safe = c.text;
      note.open = b.text;
      if (c.withheld) report.push({ note: note.name, what: 'text that is not under a player-facing heading' });
      for (const what of [...a.hidden, ...b.hidden]) report.push({ note: note.name, what });
      if (b.overrun) warnings.push('A GM Only section ran on past a higher-level heading and hid what followed; see gm-report.md.');
    }
    return note.safe;
  };
  clean(session);

  // Which notes may be used -------------------------------------------------
  const admitted = [];
  const admit = (value, via) => {
    const target = linkTarget(value);
    const hits = resolve(noteFiles, target, true);
    const refuse = (why, publicWarning) => {
      report.push({ note: target, what: `whole note skipped: ${why} (linked from ${via})` });
      if (publicWarning) warnings.push(publicWarning);
      return null;
    };
    if (!hits.length) return refuse('no such note', `A note linked from "${via}" does not exist; see gm-report.md.`);
    if (hits.length > 1) return refuse(`the link could mean ${hits.length} notes; write the folder in the link`, `A link in "${via}" is ambiguous and was skipped; see gm-report.md.`);
    const note = notes.get(hits[0]);
    if (note === session) return null;
    if (note.secret) return refuse(note.secret);
    if (blocked(note)) return refuse('marked trailer: false');
    if (!TYPES.has(typeOf(note))) return refuse(`type is "${typeOf(note) || 'missing'}", not one of ${[...TYPES].join(', ')}`, `A note linked from "${via}" has a missing or unsupported type and was skipped; see gm-report.md.`);
    if (!admitted.includes(note)) admitted.push(note);
    return note;
  };

  // The GM's own choice. A secret note stays shut until this trailer unlocks it.
  const entries = new Map();
  const shut = (note) => note.secret ?? (TYPES.has(typeOf(note)) ? null : 'not sorted yet');
  const named = (note, e) => e?.named ?? !shut(note);
  if (shown) {
    const add = (note, e) => { if (note && note !== session && !entries.has(note)) entries.set(note, e); };
    if (shown.notes) for (const e of shown.notes) { const note = notes.get(e?.note); if (note) add(note, { ...e, as: ['cast', 'threat', 'previously'].includes(e.as) ? e.as : MAIN.has(typeOf(note)) ? 'previously' : 'cast' }); else warnings.push('A note you had chosen isn\'t in the vault any more, so it was left out.'); }
    else {
      const find = (value) => { const hits = value ? resolve(noteFiles, linkTarget(value), true) : []; return hits.length === 1 ? notes.get(hits[0]) : null; };
      add(find(first(session.data.threat)), { as: 'threat' }); if (!shown.recap) add(find(first(session.data.previously)), { as: 'previously' }); // a recap tells what happened in this note, not the one before
      const cast = list(session.data.featured).map(find); for (const n of cast.length ? cast : [...linksIn(session.safe)].filter((l) => l.isNote && !l.embed).map((l) => find(l.target))) if (n && !MAIN.has(typeOf(n))) add(n, { as: 'cast' });
    }
    for (const as of ['threat', 'previously']) if ([...entries.values()].filter((e) => e.as === as).length > 1) throw new FatalError(as === 'threat' ? 'Only one note can be the danger.' : 'Only one note can be the last session.');
    for (const [note, e] of entries) { e.open = !note.error && !blocked(note) && (!shut(note) || e.unlocked === true); if (e.open) { clean(note); admitted.push(note); if (shut(note)) report.push({ note: note.name, what: `unlocked for this trailer (${shut(note)}); only what was picked is used` }); } else report.push({ note: note.name, what: 'whole note skipped: not unlocked' }); }
  }

  let featured = list(session.data.featured);
  const bodyLinks = [...linksIn(session.safe)].filter((l) => l.isNote && !l.embed);
  if (shown) featured = [];
  else if (featured.length) {
    for (const v of featured) admit(v, 'featured');
  } else {
    warnings.push('No "featured" list: the cast and places were guessed from the links in Premise and Trailer beats.');
    let inside = 0;
    for (const line of session.safe.split('\n')) {
      const h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h && inside && h[1].length <= inside) inside = 0;
      if (h && /^(premise|trailer beats)$/i.test(plain(h[2]))) inside = h[1].length;
      if (inside) for (const l of linksIn(line)) if (l.isNote && !l.embed) admit(l.target, 'the Premise and Trailer beats sections');
    }
  }
  const chosenAs = (as) => admitted.find((n) => entries.get(n)?.as === as) ?? null;
  const threatValue = shown ? '' : first(session.data.threat);
  const threat = shown ? chosenAs('threat') : threatValue ? admit(threatValue, 'threat') : null;
  if (threatValue && !threat) warnings.push('The threat is withheld. Tease it without a name, a face or any guess at what it is.');
  const prevValue = shown ? '' : first(session.data.previously);
  const previously = shown ? chosenAs('previously') : prevValue ? admit(prevValue, 'previously') : null;
  for (const l of bodyLinks) {
    const hits = resolve(noteFiles, l.target, true);
    if (hits.length && !hits.some((h) => h === sessionFile || admitted.some((n) => n.file === h))) {
      const what = `not read: linked in the session text but not featured`;
      if (!report.some((r) => r.note === l.target)) report.push({ note: l.target, what });
    }
  }

  // Redaction: secret names must not survive in otherwise safe text ----------
  const isSecretFile = (f) => { const n = notes.get(f), e = entries.get(n); return e?.open ? !named(n, e) : Boolean(n?.secret); };
  const secretNames = new Set();
  for (const n of notes.values()) {
    const e = entries.get(n), free = e?.open && named(n, e); // its name may be shown, but not its other names
    if (!n.secret && !(e?.open && !free)) continue;
    for (const s of [n.name, ...list(n.data.aliases), ...list(n.data.alias), first(n.data.title)]) if (s && s.length >= 3 && !(free && norm(s) === norm(n.name))) secretNames.add(s.normalize('NFC'));
  }
  const safeNames = [session, ...admitted].filter((n) => !entries.has(n) || named(n, entries.get(n))).flatMap((n) => n.secret ? [n.name] : [n.name, ...list(n.data.aliases), ...list(n.data.alias)])
    .filter((s) => s && ![...secretNames].some((x) => norm(x) === norm(s)));
  const alternation = (names) => [...names].sort((a, b) => b.length - a.length).map((s) => escapeRe(s.normalize('NFC')).replace(/\s+/g, '\\s+')).join('|');
  const secretRe = secretNames.size
    ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${safeNames.length ? `(?<ok>${alternation(safeNames)})|` : '(?<ok>(?!))|'}(?:${alternation(secretNames)}))(?![\\p{L}\\p{N}])`, 'giu')
    : null;

  const publicText = (text, where, quiet) => {
    let redactions = 0;
    let s = stripGmSections(stripComments(text).text).text;
    s = s.replace(LINK, (raw) => {
      const l = [...linksIn(raw)][0];
      if (l.embed) return '';
      if (l.isNote && resolve(noteFiles, l.target, true).some(isSecretFile)) { redactions++; return REDACTED; }
      return l.display;
    });
    s = s.normalize('NFC');
    if (secretRe) s = s.replace(secretRe, (m, ...rest) => (rest.at(-1).ok ? m : (redactions++, REDACTED)));
    if (redactions && !quiet) {
      report.push({ note: where, what: `${redactions} mention${redactions > 1 ? 's' : ''} of a secret note's name redacted` });
      warnings.push(`"${where}" had a name redacted. Do not use, complete or guess at any line containing ${REDACTED}.`);
    }
    return s.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
  };

  // Images ------------------------------------------------------------------
  const images = [];
  const imageAt = (file, note) => {
    let img = images.find((x) => x.source === file);
    if (!img) {
      // Neutral names: a file called "vex-true-form.png" is itself a spoiler.
      img = { id: `img-${String(images.length + 1).padStart(2, '0')}`, source: file, notes: [] };
      img.file = `images/${img.id}${path.posix.extname(file).toLowerCase()}`;
      images.push(img);
    }
    const from = entries.has(note) && !named(note, entries.get(note)) ? 'a note whose name is hidden' : note.name;
    if (!img.notes.includes(from)) img.notes.push(from);
    return img;
  };
  const imageFor = (note) => {
    const refs = list(note.data.image).map((v) => ({ target: linkTarget(v), hero: true }))
      .concat([...linksIn(note.safe)].filter((l) => l.embed && l.isImage).map((l) => ({ target: l.target, hero: false })));
    const ids = [];
    for (const { target, hero } of refs) {
      const skip = (why) => report.push({ note: note.name, what: `image "${target}" skipped: ${why}` });
      if (/^[a-z][a-z0-9+.-]*:/i.test(target)) { skip('not a file in the vault'); continue; }
      if (!IMAGE_EXT.has(path.posix.extname(target).toLowerCase())) { skip(`only ${[...IMAGE_EXT].join(' ')} are supported`); continue; }
      const hits = resolve(files, target, false);
      if (hits.length !== 1) { skip(hits.length ? 'several files have this name; write the folder in the link' : 'file not found'); continue; }
      const img = imageAt(hits[0], note);
      if (!ids.includes(img.id)) hero ? ids.unshift(img.id) : ids.push(img.id);
    }
    return ids;
  };

  // Assemble ----------------------------------------------------------------
  const describe = (note, fields) => {
    clean(note);
    const out = { name: publicText(note.name, note.name), type: typeOf(note) };
    for (const f of fields) {
      const v = list(note.data[f]).join(' ');
      if (v) out[f] = publicText(v, note.name);
    }
    const unknown = Object.keys(note.data).filter((k) => !KNOWN.has(k));
    if (unknown.length) report.push({ note: note.name, what: `properties not passed on: ${unknown.join(', ')}` });
    out.images = imageFor(note);
    out.text = publicText(note.safe, note.name);
    return out;
  };

  // What the GM can pick from a note, and what is picked. Anything naming a secret can't be.
  const pages = [];
  const page = (note, e) => {
    const main = note === session, type = typeOf(note), why = main ? null : shut(note);
    const out = { note: note.file, name: note.name, type: TYPES.has(type) ? type : null, as: main ? 'main' : e.as, locked: why && !e.unlocked ? why : null, never: note.error ? 'Its properties have a mistake in them. Fix it in Obsidian first.' : blocked(note) ? 'It is marked "trailer: false".' : null, secret: Boolean(why), named: main || named(note, e), blocks: [], pictures: [] };
    pages.push(out); if (!main && !e.open) return out;
    const redact = (t) => publicText(t, note.name, true);
    const props = (main ? ['stakes', 'tagline'] : ['hook', 'quote']).flatMap((k) => { const v = readable(redact(loosen(list(note.data[k]).join(' ')))); return v ? [{ kind: k, area: k, parts: [redact(v)] }] : []; });
    const body = paragraphs(redact(loosen(note.open)), MAIN.has(type), redact), has = (area) => body.some((b) => b.area === area && b.parts?.length);
    const start = why ? null : main && !shown.recap ? (has('premise') ? 'premise' : 'player safe') : main || e.as === 'previously' ? (has('player safe') ? 'player safe' : 'premise') : props.length ? null : 'player safe';
    const chosen = Array.isArray(e?.picked) ? new Set(e.picked) : null; out.lost = 0; const seen = new Set();
    for (const b of [...props, ...body]) {
      if (b.heading) { out.blocks.push({ heading: b.heading }); continue; }
      const beats = b.area === 'trailer beats', kind = b.kind ?? 'text';
      out.blocks.push({ kind, ...(b.verse ? { verse: true } : {}), ...(beats ? { beats } : {}), parts: b.parts.map((text) => { const key = `${kind}|${text}`, held = beats || text.includes(REDACTED); if (!held) seen.add(key); return { text, key, ...(held ? { held } : {}), picked: !held && (chosen ? chosen.has(key) : b.kind ? !why : b.area === start) }; }) });
    }
    if (chosen) out.lost = [...chosen].filter((k) => !seen.has(k)).length;
    const files2 = new Map(), offer = (target, ok) => { if (/^[a-z][a-z0-9+.-]*:/i.test(target) || !IMAGE_EXT.has(path.posix.extname(target).toLowerCase())) return; const hits = resolve(files, target, false); if (hits.length === 1 && !files2.get(hits[0])) files2.set(hits[0], ok); };
    for (const v of list(note.data.image)) offer(linkTarget(v), !why);
    const safe = new Set([...linksIn(note.safe)].filter((l) => l.embed && l.isImage).map((l) => l.target)); for (const l of linksIn(note.open)) if (l.embed && l.isImage) offer(l.target, !why && safe.has(l.target));
    const pics = Array.isArray(e?.pictures) ? new Set(e.pictures) : null; out.pictures = [...files2].map(([file, ok]) => ({ file, picked: pics ? pics.has(file) : ok }));
    return out;
  };
  /** The same shape as describe(), from nothing but what was picked. */
  const describePicked = (note, e) => {
    const p = page(note, e), main = note === session, out = { name: p.named ? publicText(note.name, note.name) : '', type: p.type ?? 'other', shown: true };
    if (main) for (const f of ['title', 'date', 'format', 'status', 'tone']) { const v = list(note.data[f]).join(' '); if (v) out[f] = publicText(v, note.name); }
    const text = [];
    for (const b of p.blocks) { const got = b.parts?.filter((x) => x.picked).map((x) => x.text) ?? []; if (!got.length) continue; if (b.kind === 'text') text.push(got.join(b.verse ? '\n' : ' ')); else out[b.kind] = got.join(' '); }
    const beats = p.blocks.filter((b) => b.beats).flatMap((b) => b.parts.filter((x) => !x.text.includes(REDACTED)).map((x) => `- ${x.text}`));
    out.text = [...(text.length && e?.as === 'previously' ? ['## Player Safe'] : text.length && main ? ['## Premise'] : []), ...text, ...(main && beats.length ? ['## Trailer beats', beats.join('\n')] : [])].join('\n\n');
    out.images = p.pictures.filter((x) => x.picked).map((x) => imageAt(x.file, note).id); return out;
  };

  const s = shown ? describePicked(session, shown.main) : describe(session, SESSION_FIELDS);
  if (shown) for (const [note, e] of entries) if (!e.open) page(note, e);
  s.title ||= s.name;
  if (shown?.recap) s.recap = true;
  s.date = s.date ? displayDate(s.date) : 'Coming soon';
  if (format) s.format = format;
  if (s.format && !['oneshot', 'campaign', 'recap'].includes(s.format.toLowerCase())) {
    warnings.push(`Unknown format "${s.format}"; treating it as a campaign session.`);
    s.format = 'campaign';
  }
  s.format = (s.format || 'campaign').toLowerCase();
  if (/^played$/i.test(s.status ?? '')) warnings.push('This session is marked as already played.');

  const cast = admitted.filter((n) => n !== previously || n === threat).map((n) => ({ ...(shown ? describePicked(n, entries.get(n)) : describe(n, NOTE_FIELDS)), isThreat: n === threat }));
  const previous = previously && previously !== threat ? shown ? describePicked(previously, entries.get(previously)) : describe(previously, ['title']) : null;
  for (const n of cast) {
    if (shown || n.hook || MAIN.has(n.type)) continue;
    warnings.push(n.text ? `"${n.name}" has no hook; write one using only its text below.` : `"${n.name}" has no hook and no player-safe text. Show its name and image only, and ask the GM for a hook.`);
  }

  const source = { session: s, featured: cast, previously: previous, images: images.map(({ id, file, notes: from }) => ({ id, file, from })), warnings: [...new Set(warnings)] };
  // Notes the main one links to, wherever the link is: the likeliest to be added next.
  const mentions = shown ? [...new Set([...linksIn(loosen(session.open))].filter((l) => l.isNote && !l.embed).map((l) => resolve(noteFiles, l.target, true)).filter((h) => h.length === 1).map((h) => h[0]))].filter((f) => f !== sessionFile && !entries.has(notes.get(f))) : [];
  return { source, report, images, root, secretNames: [...secretNames], safeNames, ...(shown ? { pages, mentions, file: sessionFile } : {}) };
}

function toMarkdown({ session, featured, previously, images, warnings }) {
  const out = ['# Player-safe source', '', 'This is everything the trailer knows. If a line here would spoil the session, fix the note and run the filter again.', ''];
  if (warnings.length) out.push('## Warnings', '', ...warnings.map((w) => `- ${w}`), '');
  const block = (heading, n, fields) => {
    out.push(`## ${heading}`, '');
    for (const f of fields) if (n[f]) out.push(`- **${f}:** ${n[f]}`);
    if (n.images.length) out.push(`- **images:** ${n.images.join(', ')}`);
    // Indented so that headings inside notes don't break this file's outline.
    out.push('', ...(n.text ? n.text.split('\n').map((l) => (l ? `> ${l}` : '>')) : ['> (no player-safe text)']), '');
  };
  block(`${session.type === 'campaign' ? 'Campaign' : 'Session'}: ${session.title}`, session, SESSION_FIELDS.slice(1));
  for (const n of featured) block(`${n.isThreat ? 'Threat' : n.type === 'npc' ? 'NPC' : n.type === 'pc' ? 'Player character' : n.type[0].toUpperCase() + n.type.slice(1)}: ${n.name || '(name hidden)'}`, n, NOTE_FIELDS);
  if (previously) block(`Previously: ${previously.title || previously.name || '(name hidden)'}`, previously, []);
  out.push('## Images', '', ...(images.length ? images.map((i) => `- ${i.id}: ![](${i.file}) from ${i.from.join(', ')}`) : ['None. Use text cards throughout.']), '');
  return out.join('\n');
}

function toReport({ report, images }, sessionName) {
  const byNote = Map.groupBy(report, (r) => r.note);
  const out = ['# GM report: contains spoilers', '', `What the filter withheld while preparing "${sessionName}". Don't share this file with players.`, ''];
  for (const [note, rows] of byNote) out.push(`## ${note}`, '', ...[...new Set(rows.map((r) => r.what))].map((w) => `- ${w}`), '');
  if (!report.length) out.push('Nothing was withheld.', '');
  out.push('## Images that may be shown', '', ...(images.length ? images.map((i) => `- ${i.id}: ${i.source}`) : ['None.']), '');
  return out.join('\n');
}

export function write(result, out) {
  const { source, images, root } = result;
  fs.mkdirSync(path.join(out, 'images'), { recursive: true });
  for (const i of images) fs.copyFileSync(path.join(root, i.source), path.join(out, i.file));
  fs.writeFileSync(path.join(out, 'player-safe-source.md'), toMarkdown(source));
  fs.writeFileSync(path.join(out, 'player-safe-source.json'), JSON.stringify(source, null, 2) + '\n');
  fs.writeFileSync(path.join(out, 'gm-report.md'), toReport(result, source.session.name));
}

function main(argv) {
  const opts = {};
  const paths = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--vault' || a === '--out') {
      opts[a.slice(2)] = argv[++i];
      if (!opts[a.slice(2)]) throw new FatalError(`${a} needs a folder.`);
    } else if (a === '--oneshot' || a === '--campaign') opts.format = a.slice(2);
    else if (a.startsWith('--')) throw new FatalError(`Unknown option ${a}`);
    else paths.push(a);
  }
  if (paths.length !== 1) throw new FatalError('Usage: prepare_source.mjs "path/to/Session.md" [--vault DIR] [--out DIR] [--oneshot|--campaign]');
  const result = prepare(paths[0], opts);
  let out = opts.out ?? 'trailer-output';
  if (fs.existsSync(out) && fs.readdirSync(out).length) {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    out += `-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  }
  write(result, out);
  const { source, report } = result;
  console.log(`Output folder: ${out}`);
  console.log(`Player-safe source: ${path.join(out, 'player-safe-source.md')}`);
  console.log(`Using ${source.featured.length} featured note(s) and ${source.images.length} image(s). ${report.length} item(s) withheld or skipped.`);
  for (const w of source.warnings) console.log(`Warning: ${w}`);
  console.log(`The GM (not the agent) should read ${path.join(out, 'gm-report.md')}: it contains spoilers.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    if (!(e instanceof FatalError)) throw e;
    console.error(`Error: ${e.message}`);
    process.exit(1);
  }
}
