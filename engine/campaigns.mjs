// A campaign's look, kept for its next trailer: mood, pace, voice, lettering, music and the title card.
// Each one is a folder with look.json and its own copies of the music and pictures, so deleting the trailer it came from changes nothing.
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { OWN } from './score.mjs';
import { shelf } from './shelf.mjs';
import { inside } from './storyboard.mjs';
import { PACES, STYLES, VOICES } from './styles.js';
import { guard } from './withheld.mjs';

/** What is kept of the whole trailer, besides its mood, pace and voice. */
const BOARD = ['font', 'soundtrack', 'flow', 'ends', 'calm'];
/** What is kept of the title card. Its title, date and credit belong to one trailer. */
const CARD = ['subtitle', 'spin', 'props', 'drawings', 'sounds'], PICTURES = ['backdrop', 'emblem'];
const read = (f, or) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return or; } }, plain = (t) => String(t ?? '').replace(/[\s\x00-\x1f]+/g, ' ').trim().slice(0, 60);
const titleOf = (b) => b.scenes?.findLast?.((s) => s.effect === 'title'), known = (of, v) => typeof v === 'string' && Object.hasOwn(of, v) ? v : null;

/** Whether a trailer's picture may be used again. One from a secret note was unlocked for that trailer alone, so it may not. */
export function reusable(root, file) {
  if (/^images\/mine-/.test(file ?? '')) return true; if (typeof file !== 'string') return false;
  const f = path.join(root, 'player-view.json'); if (!fs.existsSync(f)) return true; const v = read(f, null); if (!v) return false;
  return Array.isArray(v.once) ? !v.once.includes(file) : !(v.shown?.notes ?? []).some((n) => n?.unlocked);
}
/** The title card's pictures, and whether they may be kept. */
export function cardPictures(root, board) { const t = titleOf(board), all = t ? PICTURES.map((k) => t[k]).filter(Boolean) : []; return { picture: all[0] ?? null, allowed: all.every((f) => reusable(root, f)) }; }

export function campaigns(out) {
  const root = path.join(out, 'Campaign looks'), kept = shelf(root, { main: 'look.json', deleted: 'Deleted looks', what: 'look', titleOf: (x) => x.name }), at = (id) => read(path.join(kept.at(id), 'look.json'), {});
  /** What it brings, in words for the page. */
  const brings = (l) => [l.tune ? `your music, “${l.tune.label}”` : l.board.flow || l.board.soundtrack ? 'its choice of music' : null, l.board.font && 'lettering', (Object.keys(l.card).length > 0) && 'title card', l.board.calm && 'reduced flashing'].filter(Boolean);
  const sees = (id) => { const l = at(id); return { mood: known(STYLES, l.style) ?? 'mysterious', pace: known(PACES, l.pace) ?? 'slow', voice: known(VOICES, l.voice) ?? 'none', brings: brings({ ...l, board: l.board ?? {}, card: l.card ?? {} }) }; };
  return {
    list: () => kept.list().map((x) => ({ id: x.id, name: x.title, ...sees(x.id) })),
    has: (id) => kept.list().some((x) => x.id === id),
    rename(id, name) { const f = path.join(kept.at(id), 'look.json'), n = plain(name); if (!n) throw new Error('Give the look a name.'); fs.writeFileSync(f, JSON.stringify({ ...at(id), name: n }, null, 2) + '\n'); },
    async remove(id) { return kept.remove(id); }, async restore(id) { return kept.restore(id); }, deleted: kept.deleted, forget: kept.forget,
    /** Keep the look of a trailer. With an id, it takes the place of that one. */
    keep(project, board, { id = null, name, picture = false }) {
      const n = plain(name); if (!n) throw new Error('Give the look a name.'); const dir = id ? kept.at(id) : kept.free(n.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'look'), files = new Set(['look.json']), fresh = !fs.existsSync(dir);
      const take = (f) => { const from = inside(project, f); if (!from) return null; const to = `${randomBytes(6).toString('hex')}${path.extname(f).toLowerCase()}`; fs.copyFileSync(from, path.join(dir, to)); files.add(to); return to; };
      try {
        fs.mkdirSync(dir, { recursive: true }); const t = titleOf(board) ?? {}, card = structuredClone(Object.fromEntries(CARD.filter((k) => t[k] != null && t[k] !== '').map((k) => [k, t[k]]))), look = { name: n, style: board.style ?? 'mysterious', pace: board.pace ?? 'slow', voice: board.voice ?? 'none', board: Object.fromEntries(BOARD.filter((k) => board[k] != null).map((k) => [k, board[k]])), card };
        if (board.transition && board.transition !== STYLES[look.style]?.join) look.board.transition = board.transition;
        if (OWN.test(board.tune?.file ?? '')) { const f = take(board.tune.file); if (f) look.tune = { ...board.tune, file: f }; } if (!look.tune && look.board.flow === 'own') delete look.board.flow;
        if (card.sounds) { card.sounds = card.sounds.flatMap((s) => { if (!/^sounds\//.test(s.name ?? '')) return [s]; const f = take(s.name); return f ? [{ ...s, name: `file:${f}` }] : []; }); if (!card.sounds.length) delete card.sounds; }
        if (picture) for (const k of PICTURES) if (t[k]) { if (!reusable(project, t[k])) throw new Error('That title picture came from a secret note you unlocked for this trailer only, so it can\'t be kept.'); const f = take(t[k]); if (f) card[k] = f; }
        const tmp = path.join(dir, 'look.tmp'); fs.writeFileSync(tmp, JSON.stringify(look, null, 2) + '\n'); fs.renameSync(tmp, path.join(dir, 'look.json'));
      } catch (e) { if (fresh) fs.rmSync(dir, { recursive: true, force: true }); else for (const f of files) if (f !== 'look.json') fs.rmSync(path.join(dir, f), { force: true }); throw e; }
      for (const f of fs.readdirSync(dir)) if (!files.has(f)) fs.rmSync(path.join(dir, f), { recursive: true, force: true }); return path.basename(dir);
    },
    /** Give a new trailer this look. Its mood, pace and voice were already used to write the draft, and may have been changed there. */
    use(id, project, board) {
      const dir = kept.at(id), l = at(id), t = titleOf(board), secret = guard(project);
      const give = (f, folder) => { const from = /^[0-9a-f]{12}\.\w+$/.test(f ?? '') && inside(dir, f); if (!from) return null; const to = `${folder}/mine-${f}`; fs.mkdirSync(path.join(project, folder), { recursive: true }); fs.copyFileSync(from, path.join(project, to)); return to; };
      for (const k of [...BOARD, 'transition']) if (l.board?.[k] != null) board[k] = l.board[k];
      if (l.tune) { const f = give(l.tune.file, 'music'); if (f) board.tune = { ...l.tune, file: f }; }
      if (!t) return board; const { sounds = [], subtitle, ...card } = structuredClone(l.card ?? {}); for (const k of ['spin', 'props', 'drawings']) if (card[k] != null) t[k] = card[k];
      if (subtitle && !secret(subtitle)) t.subtitle = subtitle; for (const k of PICTURES) { const f = card[k] && give(card[k], 'images'); if (f) t[k] = f; }
      const own = sounds.flatMap((s) => { const f = /^file:/.test(s.name ?? '') ? give(s.name.slice(5), 'sounds') : null; return f ? [{ ...s, name: f }] : []; }), rest = board.style === l.style ? sounds.filter((s) => !/^file:/.test(s.name ?? '')) : t.sounds ?? [], all = [...rest, ...own]; if (all.length) t.sounds = all; else delete t.sounds; return board;
    },
  };
}
