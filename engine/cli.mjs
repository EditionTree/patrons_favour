#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { hasFfmpeg } from './ffmpeg.mjs';
import { check, load, script } from './storyboard.mjs';
const HELP = `Turn a storyboard into a trailer. Runs on this computer, with no AI and no account.

  node engine/cli.mjs studio                           set up a vault or make a trailer in your browser: start here
  node engine/cli.mjs app                              the same in its own window, which stops when you close it
  node engine/cli.mjs connect                          for an AI app to start: lets it work on the open trailer
  node engine/cli.mjs vault  new "My Vault"             make an Obsidian vault with a campaign dashboard
  node engine/cli.mjs new    "Session 12.md"          write a first storyboard from your notes, without secrets
        --template intro | recap | promo | oneshot    --mood mysterious | dread | epic | whimsical | sombre
        --pace slow | steady | fast    --length seconds    --out folder    --vault folder
  node engine/cli.mjs check  trailer.json              find mistakes before rendering
  node engine/cli.mjs script trailer.json              list the lines to record, and their file names
  node engine/cli.mjs stills trailer.json [seconds...] one picture per scene, or at the times given
  node engine/cli.mjs render trailer.json [out.mp4]    make the video
  node engine/cli.mjs render trailer.json --phone      make a tall one for phones
  node engine/cli.mjs discord trailer.json             make a copy of the finished video that fits Discord's limit`;
const [cmd, file, ...rest] = process.argv.slice(2);
/** `new`: say what was made, what was left out, and what to do next. */
async function start() {
  const { create, TEMPLATES } = await import('./new.mjs'), opts = {};
  for (let i = 0; i < rest.length; i += 2) { const k = rest[i].slice(2); if (!['--template', '--mood', '--pace', '--length', '--out', '--vault'].includes(rest[i]) || !rest[i + 1]) throw new Error(`I don't understand "${rest[i]}". Use --template, --mood, --pace, --length, --out or --vault, each followed by a value.`); opts[k] = k === 'length' ? Number(rest[i + 1]) : rest[i + 1]; }
  const r = create(file, opts), rel = path.relative(process.cwd(), r.file) || r.file, tell = (l) => console.log(l);
  tell(`Made a storyboard with the "${r.template}" template (${TEMPLATES[r.template].about}), ${r.board.style} mood and ${r.board.pace} pace.`); tell(`${r.board.scenes.length} scenes, ${Math.round(r.project.seconds)} seconds: ${r.file}\n`);
  for (const s of r.board.scenes) { tell(`  ${s.id} (${s.effect})`); for (const c of s.captions ?? [{ text: s.title }]) tell(`      ${c.text.replace(/\n/g, ' / ')}`); } tell('');
  for (const w of [...r.problems, ...r.warnings]) tell(`Check: ${w}`); for (const e of r.errors) console.error(`Fix: ${e}`);
  if (r.missed.length) tell(`Not shown, to keep it short: ${r.missed.join(', ')}.`); if (r.leftOut.length) tell(`${r.leftOut.length} more caption(s) of your text didn't fit. They are in player-safe-source.md.`);
  if (r.board.scenes.length === 1) tell('There is only a title so far. Write something under "## Premise" in the note, then try again.');
  tell(`${r.withheld} thing(s) were held back. gm-report.md lists them, so don't share that file.\n`); tell(`Next, look at the pictures:  node engine/cli.mjs stills "${rel}"\nThen make the video:          node engine/cli.mjs render "${rel}"`); process.exit(r.errors.length ? 1 : 0);
}
try {
  if (cmd === 'vault') { const { run } = await import('../skills/trailer/scripts/setup_vault.mjs'); run(process.argv.slice(3)); process.exit(0); }
  if (cmd === 'new' && file) await start();
  if (cmd === 'app') { const { app } = await import('./app.mjs'); await app(); process.exit(0); }
  if (cmd === 'connect') { const { connect } = await import('./connect.mjs'); await connect(); process.exit(0); }
  if (cmd === 'studio') {
    const { studio, openBrowser } = await import('./studio.mjs'), { dataFolder } = await import('./connect.mjs'), { newest } = await import('./updates.mjs'), args = process.argv.slice(3), quiet = args.includes('--no-open'), at = args.indexOf('--out');
    const s = studio({ keys: dataFolder(), news: newest, ...(at >= 0 && args[at + 1] ? { out: path.resolve(args[at + 1]) } : {}), log: console.error }), url = await s.listen();
    console.log(`Patron's Favour is open at:\n\n  ${url}\n\nKeep this window open while you use it. Press Ctrl+C here to close it.`); if (!quiet) openBrowser(url);
    for (const x of ['SIGINT', 'SIGTERM']) process.on(x, () => { s.stop(); process.exit(0); }); await new Promise(() => {});
  }
  if (!['check', 'script', 'stills', 'render', 'discord'].includes(cmd) || !file) { console.log(HELP); process.exit(cmd && cmd !== 'help' && cmd !== '--help' ? 2 : 0); }
  const project = load(file);
  if (cmd === 'script') { for (const l of script(project)) console.log(`${l.done ? '[done]  ' : '[needed]'} ${l.file}${l.delivery === 'narrator' ? '' : ` (${l.delivery})`}\n          ${l.text}`); process.exit(0); }
  const { errors, warnings } = check(project);
  for (const w of warnings) console.log(`Check: ${w}`); for (const e of errors) console.error(`Fix: ${e}`);
  if (errors.length) process.exit(1);
  if (cmd === 'check') { console.log(`Ready to render: ${project.board.scenes.length} scenes, ${project.seconds.toFixed(1)} seconds.`); process.exit(0); }
  if (!hasFfmpeg()) throw new Error('FFmpeg is missing. Install it from https://ffmpeg.org/download.html, then open a new terminal.');
  const { DISCORD, SHARED, shrink } = await import('./share.mjs');
  if (cmd === 'discord') { const f = path.join(project.root, SHARED.wide); if (!fs.existsSync(f)) throw new Error('Make the video first.'); console.log(fs.statSync(f).size <= DISCORD ? 'trailer.mp4 is already small enough.' : `Done: ${await shrink(project.root, project.seconds, { fps: project.board.fps })}`); process.exit(0); }
  const { render, stills } = await import('./render.mjs');
  if (cmd === 'stills') { const times = rest.map(Number); if (times.some((t) => !(t >= 0))) throw new Error('Times must be numbers of seconds.'); const out = path.join(project.root, 'stills'); await stills(project, out, times); console.log(`Pictures are in ${out}`); }
  else { const phone = rest.includes('--phone'), [to] = rest.filter((x) => x !== '--phone'), r = await render(project, to ?? path.join(project.root, SHARED[phone ? 'phone' : 'wide']), { log: console.log, ...(phone ? { frame: 'phone' } : {}) }); console.log(`Done: ${r.out} (${r.seconds.toFixed(1)} s)`); }
} catch (e) { console.error(e.message); process.exit(1); }
