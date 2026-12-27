// Copies of a finished trailer for the places players will see it: a smaller one for Discord, a tall one for phones, and a poster.
import fs from 'node:fs';
import path from 'node:path';
import { FFMPEG } from './ffmpeg.mjs';
import { run } from './narrator.mjs';
import { fingerprint } from './storyboard.mjs';

/** The files that are safe to share, by what they are. Everything else in the folder has spoilers. */
export const SHARED = { wide: 'trailer.mp4', small: 'trailer-discord.mp4', phone: 'trailer-phone.mp4', poster: 'poster.jpg' };
/** Discord lets people without a paid plan send files of up to 20 MB (raised from 10 MB in August 2026). This leaves some room. */
export const DISCORD = 19e6;
const made = (root) => path.join(root, '.trailer-cache', 'made.json'), read = (root) => { try { return JSON.parse(fs.readFileSync(made(root), 'utf8')) ?? {}; } catch { return {}; } };
/** Remember what a file was made from, so the GM can be told when it is out of date. */
export function remember(root, what, mark) { fs.mkdirSync(path.dirname(made(root)), { recursive: true }); fs.writeFileSync(made(root), JSON.stringify({ ...read(root), [what]: mark })); }
/** Each shared file there is: when it was made, its size, and whether the scenes have changed since. */
export function shared(root, board, changed) {
  const was = read(root), out = {}; for (const [k, name] of Object.entries(SHARED)) { let s; try { s = fs.statSync(path.join(root, name)); } catch { out[k] = null; continue; } out[k] = { made: s.mtimeMs, size: s.size, stale: k === 'poster' ? false : k === 'small' ? out.wide?.stale !== false || s.mtimeMs < out.wide.made : was[k] ? was[k] !== fingerprint(board, k) : s.mtimeMs < changed }; }
  return out;
}
/** How to fit a video of this many seconds into so many bytes: bits a second for picture and sound, and how tall to make it. */
export function budget(seconds, bytes = DISCORD) { const all = bytes * 8 * .96 / Math.max(1, seconds), sound = all < 9e5 ? 96e3 : 128e3, picture = Math.max(12e4, Math.min(8e6, all - sound)); return { picture: Math.floor(picture), sound, height: picture >= 3e6 ? 1080 : picture >= 9e5 ? 720 : 480 }; }
/** Make the smaller copy, in two passes so the quality goes where it is needed. It is only put in place once it is known to fit. */
export async function shrink(root, seconds, { onStart, percent = () => {}, bytes = DISCORD, fps = 30 } = {}) {
  const from = path.join(root, SHARED.wide), cache = path.join(root, '.trailer-cache'), tmp = path.join(cache, 'small.tmp.mp4'), log = path.join(cache, 'small'); fs.mkdirSync(cache, { recursive: true });
  try {
    for (let aim = bytes, go = 0; go < 3; go++, aim *= .9 * Math.min(1, bytes / fs.statSync(tmp).size)) {
      const b = budget(seconds, aim), pass = (n, rest) => run(FFMPEG, ['-v', 'error', '-y', '-nostats', '-progress', 'pipe:1', '-i', from, '-vf', `fps=${fps},scale=-2:${b.height}`, '-c:v', 'libx264', '-preset', 'medium', '-b:v', String(b.picture), '-maxrate', String(b.picture * 2), '-bufsize', String(b.picture * 3), '-pix_fmt', 'yuv420p', '-pass', String(n), '-passlogfile', log, ...rest], { onStart, onLine: (l) => { const t = /^out_time_us=(\d+)/.exec(l); if (t) percent(Math.min(99, (t[1] / 1e6 / seconds * .5 + (n - 1) * .5) * 100)); } });
      await pass(1, ['-an', '-f', 'null', process.platform === 'win32' ? 'NUL' : '/dev/null']); await pass(2, ['-c:a', 'aac', '-b:a', String(b.sound), '-movflags', '+faststart', tmp]); if (fs.statSync(tmp).size <= bytes) { fs.renameSync(tmp, path.join(root, SHARED.small)); return path.join(root, SHARED.small); }
    }
    throw new Error('This trailer is too long to fit Discord\'s limit. Make a shorter one, or share it another way.');
  } finally { for (const f of fs.readdirSync(cache)) if (/^small[.-]/.test(f)) fs.rmSync(path.join(cache, f), { force: true }); }
}
