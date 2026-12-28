// The pop-up storybook: what can stand on a page, where the words go, and when it opens and turns. Plain data and arithmetic, shared by the engine, the Studio and the AI tools.
// book-art.js draws it.
import { PLACES } from './backdrops.js';
import { FIGURES } from './figures.js';
/** Cut paper in front of the picture. */
export const FRONTS = { forest: { label: 'Forest' }, meadow: { label: 'Meadow' }, sea: { label: 'Sea, with boats' }, graves: { label: 'Graveyard' }, hall: { label: 'Great hall' } };
/** The cut paper that suits a place. */
export const frontFor = (place) => ({ coast: 'sea', city: 'sea', forest: 'forest', mountains: 'forest', crypt: 'graves', throne: 'graves', tavern: 'hall', palace: 'hall' })[place] ?? 'meadow';
/** The most letters that two pages hold, and the most in a title on the cover. */
export const MOST_LETTERS = 240, LONGEST_TITLE = 40;
const cl = (x) => Math.min(1, Math.max(0, x)), ss = (t, a, b) => { const k = cl((t - a) / (b - a)); return k * k * (3 - 2 * k); };
export const isBook = (s) => s?.effect === 'book';
/** How scene n fits into its book: the page before it, if there is one, whether another follows, how long the book has been out, and the words for the cover. */
export function bookAt(board, n) {
  let since = 0; for (let i = n - 1; i >= 0 && isBook(board.scenes[i]); i--) since += board.scenes[i].seconds;
  return { before: isBook(board.scenes[n - 1]) ? board.scenes[n - 1] : null, turns: isBook(board.scenes[n + 1]), since, title: (board.scenes[n].book?.title ?? board.scenes.find((s) => s.effect === 'title')?.title ?? '').trim() };
}
/** How far the cover has opened, or the page has turned, from 0 to 1. ready is when it is done. */
export const opened = (u, ready) => ss(u, ready * .27, ready * .97), turnedOver = (u, ready) => { const k = cl((u / ready - .03) / .95); return (k * k * (3 - 2 * k) + k ** 3 * (k * (k * 6 - 15) + 10)) / 2; }; // it leaves gently and lands softly
/** What a spread shows. what has place or image, front, left, right and title, and only what is given changes. null takes one away. */
export function setBook(x, what = {}) {
  const b = x.book ??= {}, usual = !b.front || (b.place && b.front === frontFor(b.place));
  for (const [k, v] of Object.entries(what)) if (v == null || v === '') delete b[k]; else b[k] = v;
  if (what.place) delete b.image; if (what.image) delete b.place; if (!b.place && !b.image) b.place = 'forest'; if (usual && !what.front) b.front = b.place ? frontFor(b.place) : b.front ?? 'meadow';
}
/** The words of a scene shared between its two pages, each word with the moment it appears: [left, right]. A gap in the list starts a new line. */
export function pages(lines) {
  const all = lines.flatMap((c, i) => { const w = c.text.trim().split(/\s+/).map((text, k) => ({ text, at: (c.at ?? 0) + k * (c.pace ?? .34) })); return i ? [null, ...w] : w; }), size = (a) => a.reduce((n, w) => n + (w ? w.text.length + 1 : 0), 0), sum = size(all); if (sum <= (lines.length > 1 ? 30 : 64)) return [all, []];
  let best = all.length, cost = Infinity, left = 0; all.forEach((w, i) => { if (w) left += w.text.length + 1; if (i === all.length - 1) return; const c = Math.abs(left - sum / 2) + (w === null || all[i + 1] === null ? 0 : /[.!?…]["'”’]?$/.test(w.text) ? 5 : /[,;:]$/.test(w.text) ? 10 : 24); if (c < cost) { cost = c; best = i + 1; } });
  const trim = (a) => a.slice(a[0] === null ? 1 : 0, a.at(-1) === null ? -1 : undefined); return [trim(all.slice(0, best)), trim(all.slice(best))];
}
/** What is wrong with a scene's book, in plain words. found(picture) says whether a picture is there, and secret(words) whether they give something away. */
export function wrongBook(s, found, secret, people = FIGURES) {
  const b = s.book, out = []; if (!b || typeof b !== 'object' || Array.isArray(b)) return ['"book" must say what the page shows, such as { "place": "forest" }.'];
  if (Boolean(b.place) === Boolean(b.image)) out.push('a book page needs either a place or an image, and not both.');
  for (const [k, from] of [['place', PLACES], ['front', FRONTS], ['left', people], ['right', people]]) if (b[k] != null && !Object.hasOwn(from, b[k])) out.push(`a book page has no ${k} called "${b[k]}". Choose from: ${Object.keys(from).join(', ')}.`);
  if (b.image != null && (typeof b.image !== 'string' || !found(b.image))) out.push(`can't find the picture "${b.image}" inside the project folder.`);
  if (b.title != null && (typeof b.title !== 'string' || b.title.length > LONGEST_TITLE)) out.push(`the title on the cover can be at most ${LONGEST_TITLE} letters.`); else if (/\[REDACTED\]/i.test(b.title ?? '') || secret(b.title)) out.push('the title on the cover gives away something you marked secret. Change it.');
  const n = (Array.isArray(s.captions) ? s.captions : []).reduce((a, c) => a + String(c?.text ?? '').length, 0); if (n > MOST_LETTERS) out.push(`two pages hold about ${MOST_LETTERS} letters, and this has ${n}. Move some of the words to a page of their own.`);
  return out;
}
