// When each caption comes and goes, and where it sits. Shared by the draft, the renderer and the Studio.
import { placed } from './sounds.js';
import { PACES } from './styles.js';
import { dealt, TURN, turnsAt } from './cards.js';
import { PLAYTIME } from './puppets.js';
import { INKY } from './trace.js';
/** When the die in a dice roll comes to rest, in seconds. */
export const LANDS = 1.8;
export const count = (t) => t.trim().split(/\s+/).length;
const tenth = (n) => Math.ceil(n * 10 - 1e-6) / 10, ROW = 102;
/** A name shown above a line is a label, not something to read out. */
export const isLabel = (c) => Boolean(c.silent && c.caps);

/** Break a short line across a written page, or null if it is too long to write. */
export function inkRows(text) {
  const rows = text.trim().split(/\s+/).reduce((a, w) => { const j = `${a.at(-1)} ${w}`.trim(); if (j.length > 22 && a.at(-1)) a.push(w); else a[a.length - 1] = j; return a; }, ['']);
  return rows.length <= 4 ? rows.join('\n') : null;
}
/**
 * Set every time in a scene from its words, the pace and any recordings, and make the scene long enough for them.
 * voiceSeconds(caption) gives the length of its recording, or 0.
 */
export const timed = (scene, pace, voiceSeconds) => { const s = laid(scene, pace, voiceSeconds); if (s.effect === 'cards' && s.cards?.length) s.seconds = Math.max(s.seconds, tenth(turnsAt(s.cards, (s.captions ?? []).filter((c) => !isLabel(c))).at(-1) + TURN + (PACES[pace] ?? PACES.slow).settle)); // time to look at the last card
  if (s.drawings?.length && s.effect !== 'title') s.seconds = Math.max(4.5, s.seconds); return placed(s, isLabel); }; // time for an effect to play out
function laid(scene, pace = 'slow', voiceSeconds = () => 0) {
  let P = PACES[pace] ?? PACES.slow; const s = { ...scene }, slow = P === PACES.slow;
  if (s.begins === 'ink' && INKY.includes(s.effect)) { s.inkFor = P.ink; P = { ...P, lead: P.ink * .9 }; } else delete s.inkFor; // the words wait for the picture
  if (slow) { if (s.effect !== 'title') delete s.fadeOut; delete s.fadeIn; delete s.tempo; } else { s.fadeIn = P.fadeIn; if (s.effect !== 'title') s.fadeOut = P.fadeOut; }
  if (s.effect === 'book') s.bookFor = P.book; else delete s.bookFor;
  if (s.effect === 'title') { s.seconds = P.title; if (!slow) s.tempo = P.title / PACES.slow.title; s.fadeOut = slow ? 2 : 1; return s; }
  const all = (s.captions ?? []).map((c) => ({ ...c })), lines = all.filter((c) => !isLabel(c)); s.captions = all;
  if (!all.length) { s.seconds = Math.max(s.effect === 'roll' ? LANDS + 2.2 : s.effect === 'puppets' ? PLAYTIME : s.bookFor ? s.bookFor + 2.5 : 2.5, P.settle + P.lead); return s; }
  if (s.effect === 'ink') {
    let at = tenth(Math.max(.3, P.lead - .2)); for (const c of lines) { c.at = at; if (slow) delete c.perLetter; else c.perLetter = P.letter; delete c.pace; delete c.until; at = tenth(at + Math.max(c.text.length * P.letter + Math.max(P.settle - .4, .3 * count(c.text)), voiceSeconds(c) + .4)); } s.seconds = tenth(at + P.tail); return s;
  }
  if (s.effect === 'book') { // every line stays on the page
    let at = P.book * .97; for (const c of all) { for (const k of ['x', 'y', 'place', 'size', 'until', 'colour', 'spacing']) delete c[k]; if (slow) delete c.pace; else c.pace = P.word; if (isLabel(c)) { c.at = tenth(P.book * .9); c.size = 54; c.colour = 'brass'; c.spacing = 4; } }
    for (const c of lines) { const w = count(c.text), voice = voiceSeconds(c); c.at = tenth(at); at = c.at + Math.max(.5 + .3 * w, (w - 1) * P.word + P.settle, voice ? voice + .5 : 0) + P.gap; } s.seconds = tenth(Math.max(at - P.gap + P.tail, P.book + 2.5)); return s;
  }
  const page = s.effect === 'page', width = page ? s.image ? 24 : 44 : 50, low = !page && s.effect !== 'shards'; let at = s.effect === 'roll' ? Math.max(P.lead, LANDS + .35) : s.effect === 'cards' ? Math.max(P.lead, dealt(s.cards?.length ?? 1) + .25) : P.lead;
  lines.forEach((c, i) => {
    const w = count(c.text), voice = voiceSeconds(c), hold = Math.max(.5 + .3 * w, (w - 1) * P.word + P.settle, voice ? voice + .5 : 0), rows = c.text.split('\n').reduce((n, r) => n + Math.ceil(r.length / width), 0);
    c.at = tenth(at); if (slow) delete c.pace; else c.pace = P.word;
    if (low) { if (rows > 2) c.y = 850 - (rows - 2) * ROW; else delete c.y; delete c.x; delete c.place; delete c.size; } else delete c.y;
    if (page) { c.size = 72; c.y = Math.max(200, 570 - (rows - 1) * 46); if (s.image) { c.x = 200; delete c.place; } else { c.place = 'centre'; delete c.x; } } if (s.effect === 'shards') { c.size = 84; delete c.x; delete c.place; }
    const end = c.at + hold; if (i < lines.length - 1) c.until = tenth(end); else delete c.until; at = end + P.gap;
  });
  const top = Math.min(...lines.map((c) => c.y ?? (low ? 850 : 510)), lines.length ? Infinity : 850);
  for (const c of all) if (isLabel(c)) { c.at = tenth(s.effect === 'roll' ? LANDS : s.inkFor ? P.lead - .2 : P.lead * .4); c.y = lines.length ? top - 115 : 850; if (page) { c.size = 58; delete c.colour; delete c.spacing; if (s.image) { c.x = 200; delete c.place; } else { c.place = 'centre'; delete c.x; } } else { c.size = 54; c.colour = 'brass'; c.spacing = 4; delete c.x; delete c.place; } if (slow) delete c.pace; else c.pace = P.word; }
  if (!lines.length) at = Math.max(P.lead, s.effect === 'roll' ? LANDS : 0) + 2.5; s.seconds = tenth(at - P.gap + P.tail);
  if (s.effect === 'eyes') s.seconds = Math.max(4.5, s.seconds); if (s.effect === 'puppets') s.seconds = Math.max(PLAYTIME, s.seconds); return s; // time for them to open, blink and stare
}
/** The best moment of a scene for a still picture: once its last words have all appeared, or while its eyes are open. */
export function readAt(s) {
  if (s.effect === 'title') return s.seconds * .72;
  if (s.effect === 'eyes') { const a = s.openAt ?? s.seconds * .5, b = s.closeAt ?? s.seconds - 1; if (b > a) return a + (b - a) * .85; } // while they are open
  const done = Math.max(0, ...(s.captions ?? []).map((c) => c.at + (s.effect === 'ink' ? c.text.length * (c.perLetter ?? .1) + .4 : (count(c.text) - 1) * (c.pace ?? .34) + 1.6)));
  return done ? Math.max(0, Math.min(done, s.seconds - Math.max(.6, s.fadeOut ?? .8) - .05)) : s.seconds * .6;
}
