// Reads a Word, text or Markdown file into plain writing for a story. It runs nothing in the file and follows no links.
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { parseNote, secretReason, stripComments, stripGmSections } from '../skills/trailer/scripts/prepare_source.mjs';
import { pictureSize } from './new.mjs';

export class CantOpen extends Error {}
export const MOST = 400000;
const BIG = 60e6, WORD = 'That Word file can\'t be read. It may be damaged. Open it in Word, save a new copy as .docx, and try again.';

// ------------------------------------------------------------------- zip

/** The files inside a .docx, which is a zip. Each is unpacked only when asked for, and never beyond a sensible size. */
function unzip(b) {
  let end = b.length - 22; while (end >= 0 && end > b.length - 66000 && b.readUInt32LE(end) !== 0x06054b50) end--; if (end < 0 || b.readUInt32LE(end) !== 0x06054b50) throw new CantOpen(WORD);
  const files = new Map(); let at = b.readUInt32LE(end + 16);
  for (let n = b.readUInt16LE(end + 10); n > 0; n--) { if (b.readUInt32LE(at) !== 0x02014b50) throw new CantOpen(WORD); const name = b.readUInt16LE(at + 28); files.set(b.toString('utf8', at + 46, at + 46 + name).replace(/^\//, ''), { how: b.readUInt16LE(at + 10), size: b.readUInt32LE(at + 20), at: b.readUInt32LE(at + 42) }); at += 46 + name + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32); }
  return (name) => { const f = files.get(name); if (!f) return null; const from = f.at + 30 + b.readUInt16LE(f.at + 26) + b.readUInt16LE(f.at + 28), raw = b.subarray(from, from + f.size); if (f.how === 0) return raw; if (f.how !== 8) throw new CantOpen(WORD); return inflateRawSync(raw, { maxOutputLength: BIG }); };
}

// ------------------------------------------------------------------- xml

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' }, letters = (s) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, n, name) => { if (name) return NAMED[name] ?? all; const c = hex ? parseInt(hex, 16) : +n; return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; });
/** A tree of { tag, set, kids }, with the prefixes taken off. A document that defines its own words is refused. */
function tree(bytes) {
  const xml = bytes.toString('utf8').replace(/^\uFEFF/, ''); if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new CantOpen(WORD);
  const top = { tag: '', set: {}, kids: [] }, open = [top], bare = (n) => n.slice(n.indexOf(':') + 1);
  for (const m of xml.matchAll(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([\w:.-]+)((?:[^<>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g)) {
    if (m[6] !== undefined || m[1] !== undefined) { open.at(-1).kids.push(m[1] ?? letters(m[6])); continue; } if (!m[3]) continue; if (m[2]) { if (open.length > 1) open.pop(); continue; } if (open.length > 400) throw new CantOpen(WORD);
    const set = {}; for (const a of m[4].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) set[bare(a[1])] = letters(a[2] ?? a[3]); const e = { tag: bare(m[3]), set, kids: [] }; open.at(-1).kids.push(e); if (!m[5]) open.push(e);
  }
  return top;
}
const kid = (e, tag) => e?.kids.find((k) => k.tag === tag), on = (e) => Boolean(e) && !/^(0|false|off|none)$/.test(e.set.val ?? '');
function* within(e, tag) { for (const k of e.kids) if (k.tag) { if (k.tag === tag) yield k; yield* within(k, tag); } }

// ------------------------------------------------------------------ word

/** Word's own styles say what is a heading, whatever language it was written in. */
function styles(bytes) {
  const all = new Map(); if (bytes) for (const s of within(tree(bytes), 'style')) all.set(s.set.styleId, s);
  const look = (id, f) => { for (let s = all.get(id), n = 0; s && n < 20; s = all.get(kid(s, 'basedOn')?.set.val), n++) { const v = f(s); if (v != null) return v; } return null; };
  return {
    title: (id) => look(id, (s) => /^title$/i.test(kid(s, 'name')?.set.val ?? '') || null) ?? false,
    level: (id) => look(id, (s) => { const n = /^heading ([1-9])$/i.exec(kid(s, 'name')?.set.val ?? '')?.[1], o = kid(kid(s, 'pPr'), 'outlineLvl')?.set.val; return n ? +n : o != null && +o < 9 ? +o + 1 : null; }),
    list: (id) => look(id, (s) => kid(kid(s, 'pPr'), 'numPr') ? true : null) ?? false, bold: (id) => look(id, (s) => { const b = kid(kid(s, 'rPr'), 'b'); return b ? on(b) : null; }) ?? false, hidden: (id) => look(id, (s) => { const v = kid(kid(s, 'rPr'), 'vanish'); return v ? on(v) : null; }) ?? false,
  };
}
const MARK = (n) => `\uE000${n}\uE001`, MARKS = /\uE000(\d+)\uE001/g;
function fromWord(bytes) {
  const get = unzip(bytes), part = get('word/document.xml'); if (!part) throw new CantOpen('That isn\'t a Word document. Use a .docx, .txt or .md file.');
  const look = styles(get('word/styles.xml')), links = new Map(), rels = get('word/_rels/document.xml.rels'); if (rels) for (const r of within(tree(rels), 'Relationship')) if (r.set.TargetMode !== 'External') links.set(r.set.Id, r.set.Target.startsWith('/') ? r.set.Target.slice(1) : path.posix.join('word', r.set.Target));
  const out = [], shots = []; let title = '', hid = false;
  const picture = (id) => { const f = links.get(id); if (!f) return ''; let i = shots.indexOf(f); if (i < 0) i = shots.push(f) - 1; return MARK(i); };
  /** An empty line after a list, so what follows isn't taken for part of it. */
  const gap = () => out.at(-1)?.startsWith('- ') ? [''] : [];
  /** One paragraph. Text boxes inside it are read after it, because Word keeps them in the middle of its words. */
  function paragraph(p, cell) {
    const set = kid(p, 'pPr'), style = kid(set, 'pStyle')?.set.val, own = kid(set, 'outlineLvl')?.set.val, level = own != null && +own < 9 ? +own + 1 : look.level(style), boxes = []; let text = '', plain = false, bold = false;
    const run = (r) => {
      const how = kid(r, 'rPr'), rs = kid(how, 'rStyle')?.set.val, v = kid(how, 'vanish'); if (v ? on(v) : look.hidden(rs) || look.hidden(style)) { if ([...within(r, 't')].length) hid = true; return; }
      const b = kid(how, 'b'), strong = b ? on(b) : look.bold(rs) || look.bold(style), was = text.length; walk(r); if (text.slice(was).replace(MARKS, '').trim()) if (strong) bold = true; else plain = true;
    };
    const walk = (e) => { for (const k of e.kids) {
      if (!k.tag) continue; if (['del', 'moveFrom', 'Fallback', 'pPr', 'rPr', 'instrText', 'delText'].includes(k.tag)) continue;
      if (k.tag === 't') text += k.kids.filter((x) => typeof x === 'string').join(''); else if (k.tag === 'tab') text += ' '; else if (k.tag === 'br' || k.tag === 'cr') text += '\n'; else if (k.tag === 'noBreakHyphen') text += '-'; else if (k.tag === 'sym') text += ' ';
      else if (k.tag === 'blip') text += picture(k.set.embed); else if (k.tag === 'imagedata') text += picture(k.set.id); else if (k.tag === 'txbxContent') boxes.push(k); else if (k.tag === 'r') run(k); else walk(k);
    } };
    walk(p); text = text.replace(/[\uE002-\uF8FF]/g, '').split('\n').map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim()).join('\n').trim(); const said = text.replace(MARKS, '').trim();
    if (said) {
      if (!title && look.title(style)) title = said.replace(/\s+/g, ' ');
      if (cell) out.push(text); else if (level || look.title(style)) out.push(...gap(), `${'#'.repeat(Math.min(6, level ?? 1))} ${text.replace(/\n/g, ' ')}`, ''); else if (kid(set, 'numPr') ? kid(kid(set, 'numPr'), 'numId')?.set.val !== '0' : look.list(style)) out.push(`- ${text.replace(/\n/g, ' ')}`);
      else out.push(...gap(), bold && !plain && said.length <= 80 && !said.includes('\n') ? text.replace(said, `**${said}**`) : text, '');
    } else if (text) out.push(text, '');
    boxes.forEach((x) => blocks(x));
  }
  function blocks(e, cell) {
    for (const k of e.kids) {
      if (!k.tag || ['del', 'moveFrom', 'Fallback', 'sectPr'].includes(k.tag)) continue; if (k.tag === 'p') { paragraph(k, cell); continue; } if (k.tag !== 'tbl') { blocks(k, cell); continue; }
      for (const row of k.kids.filter((x) => x.tag === 'tr')) { const cells = [...row.kids.filter((x) => x.tag === 'tc'), ...row.kids.filter((x) => x.tag === 'sdt').flatMap((x) => [...within(x, 'tc')])]; if (cells.length === 1 && !cell) { blocks(cells[0]); continue; } // a box round some writing
        const said = cells.map((c) => { const from = out.length; blocks(c, true); return out.splice(from).filter(Boolean).join(' ').replace(/\s*\n\s*/g, ' '); }).filter(Boolean); if (said.length) out.push(...gap(), said.join(' – '), ''); }
    }
  }
  const body = kid(kid(tree(part), 'document'), 'body'); if (!body) throw new CantOpen(WORD); blocks(body);
  const marked = out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  // A picture that is only in a hidden part of the document stays out, by the same rules as its words.
  const free = new Set([...stripGmSections(stripComments(marked).text).text.matchAll(MARKS)].map((m) => +m[1])), pictures = []; let odd = 0, held = 0;
  shots.forEach((f, i) => { if (!free.has(i)) { held++; return; } let b = null; try { b = get(f); } catch { /* too big, or damaged */ } const ext = path.posix.extname(f).toLowerCase().replace('.jpeg', '.jpg'); if (!b || !['.png', '.jpg', '.gif', '.webp'].includes(ext) || !pictureSize(b)?.every((n) => n > 0) || pictures.length >= 40) { odd++; return; } pictures.push({ bytes: b, ext }); });
  return { title, text: marked.replace(MARKS, '').replace(/\n{3,}/g, '\n\n').trim(), pictures, hid, held, odd };
}

// ------------------------------------------------------------------ text

function words(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  const some = b.subarray(0, 4000); let odd = 0, even = 0; some.forEach((x, i) => { if (!x) i % 2 ? odd++ : even++; }); if (odd > some.length / 5 && !even) return new TextDecoder('utf-16le').decode(b); if (odd || even) throw new CantOpen('That file isn\'t writing I can read. Use a .docx, .txt or .md file.');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}
function fromText(b, ext) {
  const text = words(b).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'); if (ext === '.txt') return { title: '', text: text.trim() };
  // It may be a note from Obsidian, with its own say on whether it's secret.
  const note = parseNote(text), why = secretReason(note, note.body); if (why) throw new CantOpen(note.error ? 'The properties at the top of that note have a mistake in them, so I can\'t tell whether it\'s secret. Fix them and try again.' : 'That note is marked secret, so it wasn\'t opened.');
  return { title: String([].concat(note.data.title ?? '')[0] ?? ''), text: note.body.replace(/!\[\[[^\]\n]*\]\]|!\[[^\]\n]*\]\([^)\n]*\)/g, '').trim() };
}

/** name is only used to tell what kind of file it is, and as a title if the file has none. */
export function openDocument(name, bytes) {
  const file = path.basename(String(name ?? '').replaceAll('\\', '/')), ext = path.extname(file).toLowerCase();
  if (bytes.subarray(0, 4).toString('latin1') === '%PDF' || ext === '.pdf') throw new CantOpen('PDFs can\'t be opened yet, because their words often come out jumbled. Copy the part you need and paste it in.');
  if (bytes.length > 7 && bytes.readUInt32BE(0) === 0xd0cf11e0) throw new CantOpen(ext === '.docx' ? 'That Word file has a password. Take the password off in Word, or copy the words and paste them in.' : 'That is an older kind of file. Open it in Word, save it as .docx, and try again.');
  if (!['.docx', '.txt', '.md', '.markdown'].includes(ext)) throw new CantOpen('Use a Word (.docx), text (.txt) or Markdown (.md) file. From Google Docs, choose File, Download, Microsoft Word.');
  let r; try { r = ext === '.docx' ? fromWord(bytes) : fromText(bytes, ext); } catch (e) { throw e instanceof CantOpen ? e : new CantOpen(WORD); }
  if (r.text.length > MOST) throw new CantOpen(`That file is too long. Copy the part you need and paste it in. The limit is about ${Math.round(MOST / 6000)},000 words.`); if (!r.text && !r.pictures?.length) throw new CantOpen(r.hid ? 'All the writing in that file is hidden text, so nothing was brought in.' : 'There is no writing in that file.');
  const told = []; if (r.hid) told.push('Hidden text was left out.'); if (r.held) told.push(`${r.held === 1 ? 'A picture' : `${r.held} pictures`} in a GM Only part ${r.held === 1 ? 'was' : 'were'} left out.`); if (r.odd) told.push(`${r.odd === 1 ? 'A picture' : `${r.odd} pictures`} couldn't be used. Save ${r.odd === 1 ? 'it' : 'them'} as JPG or PNG and add ${r.odd === 1 ? 'it' : 'them'} here.`);
  return { title: (r.title || file.slice(0, file.length - ext.length).replace(/[_\s]+/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 120), text: r.text, pictures: r.pictures ?? [], told };
}
