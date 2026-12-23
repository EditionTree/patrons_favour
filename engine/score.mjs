// Lays the bundled music under a storyboard, and credits what was used.
import { STYLES, TRACKS } from './styles.js';
const TRACK = 72;
/** True when the music is ours to rearrange. Someone's own tracks are left alone. */
export const bundledOnly = (board) => (board.music ?? []).every((m) => /^bundled:/.test(m?.file ?? ''));
/** Tracks are laid end to end so the music never stops. It changes at the scene called board.turn, where the story does. */
export function score(board) {
  if (!bundledOnly(board)) return board;
  const { scenes } = board, [open, change] = (STYLES[board.soundtrack ?? board.style] ?? STYLES.mysterious).tracks, starts = [], out = []; let t = 0; for (const s of scenes) { starts.push(t); t += s.seconds; }
  const lay = (name, from, to) => { for (let a = from; to - a > .1; a += TRACK - 4) { const i = starts.findLastIndex((x) => x <= a + 1e-6); out.push({ file: `bundled:${name}`, scene: scenes[i].id, at: +(a - starts[i]).toFixed(2), seconds: +Math.min(TRACK, to - a).toFixed(2), fadeIn: a === from && from ? .3 : 1.5, fadeOut: to - a <= TRACK && to >= t - .01 ? 3 : 4 }); if (to - a <= TRACK) break; } };
  let turn = scenes.findIndex((s) => s.id === board.turn); if (turn < 1 && scenes.length > 4) turn = Math.round(scenes.length * .6);
  const mid = turn > 0 ? starts[turn] : t; lay(open, 0, Math.min(t, mid + (mid < t ? 3 : 0))); if (mid < t) lay(change, mid, t);
  board.music = out; const names = [...new Set(out.map((m) => TRACKS[m.file.slice(8)]))].map((n) => `“${n}”`), last = scenes.findLast((s) => s.effect === 'title');
  if (last && names.length) last.credit = `Music: ${names.join(' and ')} by Kevin MacLeod (incompetech.com), CC BY 4.0, edited`; return board;
}
