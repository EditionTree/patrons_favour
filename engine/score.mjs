// Lays the bundled music under a storyboard, and credits what was used.
import { CLIMAX, STYLES, TRACKS } from './styles.js';
/** Seconds of a track that are used before it comes round again, and how long two tracks overlap. */
const TRACK = 138, OVER = 6, BLEND = 8;
/** The GM's own track, as the Studio keeps it: { file, label, seconds, level, gain, from, credit }. It plays when board.flow is 'own'. */
export const OWN = /^music\/mine-[0-9a-f]+\.\w+$/, SHORTEST = 5;
/** True when the music is ours to rearrange. Tracks named in a storyboard by hand are left alone. */
export const bundledOnly = (board) => (board.music ?? []).every((m) => /^bundled:/.test(m?.file ?? '') || OWN.test(m?.file ?? ''));
/**
 * Lays the music so it never stops. By default one track plays all the way through. board.flow can make it
 * change at the scene called board.turn, where the story does. board.ends sets how it starts and finishes.
 */
export function score(board) {
  const mine = board.flow === 'own' && board.tune?.seconds >= SHORTEST ? board.tune : null; if (!mine && !bundledOnly(board)) return board;
  const { scenes } = board, flow = board.flow ?? 'opening', { tracks: [open, change], free } = STYLES[board.soundtrack ?? board.style] ?? STYLES.mysterious, starts = [], out = []; let t = 0; for (const s of scenes) { starts.push(t); t += s.seconds; }
  const [start, finish] = { long: [5, 7], none: [0, 0] }[board.ends] ?? [1.5, 3], r = (n) => +n.toFixed(2);
  /** One track from a to b. in and end say how it meets its neighbours: [seconds, true to cross evenly with another]. */
  const lay = (name, a, b, skip, [fadeIn, crossIn], [fadeOut, crossOut]) => {
    const long = mine ? mine.seconds : TRACK, again = mine ? skip : 0, over = Math.min(OVER, (long - again) / 3);
    for (let at = a, from = skip, first = true; ; from = again, first = false) {
      const room = long - from, last = b - at <= room, i = Math.max(0, starts.findLastIndex((x) => x <= at + 1e-6)), [x, evenIn] = first ? [fadeIn, crossIn] : [over, true], [y, evenOut] = last ? [fadeOut, crossOut] : [over, true];
      out.push({ file: mine ? mine.file : `bundled:${name}`, scene: scenes[i].id, at: r(at - starts[i]), seconds: r(Math.min(room, b - at)), ...(from ? { from: r(from) } : {}), ...(mine ? { gain: r((mine.level ?? 0) + (mine.gain ?? 0)) } : {}), fadeIn: r(x), fadeOut: r(y), ...(evenIn ? { crossIn: true } : {}), ...(evenOut ? { crossOut: true } : {}) });
      if (last) return; at += room - over;
    }
  };
  let turn = scenes.findIndex((s) => s.id === board.turn); if (turn < 1 && scenes.length > 4) turn = Math.round(scenes.length * .6);
  const mid = turn > 0 ? starts[turn] : t, later = CLIMAX[change] ?? 0;
  if (mine) lay(null, 0, t, mine.from ?? 0, [start], [finish]);
  else if (!['blend', 'cut'].includes(flow) || mid >= t) lay(flow === 'second' ? change : flow === 'free' ? free : open, 0, t, 0, [start], [finish]);
  else if (flow === 'cut') { lay(open, 0, Math.min(t, mid + 1.5), 0, [start], [1.5]); lay(change, mid, t, later, [.1], [finish]); }
  else { const half = Math.min(BLEND / 2, mid / 2, (t - mid) / 2); lay(open, 0, mid + half, 0, [start], [half * 2, true]); lay(change, mid - half, t, later, [half * 2, true], [finish]); }
  board.music = out; const names = mine ? [] : [...new Set(out.map((m) => TRACKS[m.file.slice(8)]))].filter(Boolean).map((n) => `“${n}”`), last = scenes.findLast((s) => s.effect === 'title');
  if (last && board.credited && last.credit === board.credited) delete last.credit; delete board.credited;
  if (last && mine?.credit) last.credit = board.credited = `Music: ${mine.credit}`;
  else if (last && names.length) last.credit = `Music: ${names.join(' and ')} by Kevin MacLeod (incompetech.com), CC BY 4.0, edited`; else if (last && /^Music: “.*Kevin MacLeod/.test(last.credit ?? '')) delete last.credit; return board;
}
