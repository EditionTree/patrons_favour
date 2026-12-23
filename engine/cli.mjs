#!/usr/bin/env node
import path from 'node:path';
import { hasFfmpeg } from './ffmpeg.mjs';
import { check, load, script } from './storyboard.mjs';
const HELP = `Turn a storyboard into a trailer. Runs on this computer, with no AI and no account.

  node engine/cli.mjs check  trailer.json              find mistakes before rendering
  node engine/cli.mjs script trailer.json              list the lines to record, and their file names
  node engine/cli.mjs stills trailer.json [seconds...] one picture per scene, or at the times given
  node engine/cli.mjs render trailer.json [out.mp4]    make the video`;
const [cmd, file, ...rest] = process.argv.slice(2);
try {
  if (!['check', 'script', 'stills', 'render'].includes(cmd) || !file) { console.log(HELP); process.exit(cmd && cmd !== 'help' && cmd !== '--help' ? 2 : 0); }
  const project = load(file);
  if (cmd === 'script') { for (const l of script(project)) console.log(`${l.done ? '[done]  ' : '[needed]'} ${l.file}${l.delivery === 'narrator' ? '' : ` (${l.delivery})`}\n          ${l.text}`); process.exit(0); }
  const { errors, warnings } = check(project);
  for (const w of warnings) console.log(`Check: ${w}`); for (const e of errors) console.error(`Fix: ${e}`);
  if (errors.length) process.exit(1);
  if (cmd === 'check') { console.log(`Ready to render: ${project.board.scenes.length} scenes, ${project.seconds.toFixed(1)} seconds.`); process.exit(0); }
  if (!hasFfmpeg()) throw new Error('FFmpeg is missing. Install it from https://ffmpeg.org/download.html, then open a new terminal.');
  const { render, stills } = await import('./render.mjs');
  if (cmd === 'stills') { const times = rest.map(Number); if (times.some((t) => !(t >= 0))) throw new Error('Times must be numbers of seconds.'); const out = path.join(project.root, 'stills'); await stills(project, out, times); console.log(`Pictures are in ${out}`); }
  else { const r = await render(project, rest[0] ?? path.join(project.root, 'trailer.mp4'), { log: console.log }); console.log(`Done: ${r.out} (${r.seconds.toFixed(1)} s)`); }
} catch (e) { console.error(e.message); process.exit(1); }
