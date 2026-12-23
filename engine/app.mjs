// Runs Patron's Favour as a program: its own window, no terminal, and it stops when the window is closed.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { openBrowser, studio } from './studio.mjs';

const { env, platform } = process, PORT = 47613;
/** Edge first on Windows, because every copy has it. */
function browser() {
  if (env.TRAILER_BROWSER) return env.TRAILER_BROWSER; const at = [];
  if (platform === 'win32') for (const app of ['Microsoft/Edge/Application/msedge.exe', 'Google/Chrome/Application/chrome.exe']) for (const root of [env['ProgramFiles(x86)'], env.ProgramFiles, env.LOCALAPPDATA]) root && at.push(path.join(root, app));
  else if (platform === 'darwin') at.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
  else at.push('/usr/bin/google-chrome', '/usr/bin/microsoft-edge', '/usr/bin/chromium'); return at.find((f) => fs.existsSync(f));
}
/** Whether a copy that is already open answers at this link. */
const answers = (url) => new Promise((ok) => { try { http.get(url, { timeout: 2000 }, (r) => { r.resume(); ok(r.statusCode === 302); }).on('error', () => ok(false)).on('timeout', function late() { this.destroy(); }); } catch { ok(false); } });
/** The first folder that can be written to. Windows can block programs from Videos and Documents. */
function writable(dirs) { for (const d of dirs) { if (!d) continue; try { fs.mkdirSync(d, { recursive: true }); const t = path.join(d, `.test-${process.pid}`); fs.writeFileSync(t, ''); fs.rmSync(t); return d; } catch { /* try the next */ } } throw new Error('Patron\'s Favour can\'t save files in your Videos folder or its own.'); }

export async function app() {
  const data = env.DM_DATA || (platform === 'win32' && env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Patrons Favour') : path.join(os.homedir(), '.patrons-favour')), note = path.join(data, 'open.json'); fs.mkdirSync(data, { recursive: true });
  const show = (url) => { const exe = browser(); if (!exe) { openBrowser(url); return null; } return spawn(exe, [`--app=${url}`, `--user-data-dir=${path.join(data, 'window')}`, '--no-first-run', '--no-default-browser-check', '--disable-background-mode', '--window-size=1600,1000', ...(env.DM_WINDOW_ARGS ? env.DM_WINDOW_ARGS.split(' ') : [])], { stdio: 'ignore' }).on('error', () => openBrowser(url)); };
  let old; try { old = JSON.parse(fs.readFileSync(note, 'utf8')).url; } catch { /* not open */ } if (old && await answers(old)) { show(old)?.unref(); return; }
  const videos = env.DM_VIDEOS || path.join(os.homedir(), 'Videos'), out = writable([path.join(videos, 'Patrons Favour'), path.join(data, 'Trailers')]);
  let child, timer, seen = false, finish; const over = new Promise((r) => { finish = r; }), quit = (why) => { clearTimeout(timer); finish(why); };
  // Reloading drops the page for a moment, and a sleeping PC for longer, so wait before stopping.
  const present = (n) => { clearTimeout(timer); if (n) { seen = true; return; } const closed = !child || child.exitCode !== null || child.signalCode !== null; timer = setTimeout(quit, closed ? 5000 : 45000); };
  const s = studio({ out, data, present, log: console.error }); let url; try { url = await s.listen(PORT); } catch { url = await s.listen(0); }
  fs.writeFileSync(note, JSON.stringify({ url, pid: process.pid }), { mode: 0o600 }); child = show(url); child?.on('exit', () => { if (seen && !s.watching()) present(0); });
  timer = setTimeout(() => quit('The window didn\'t open. Try again, or check that Microsoft Edge or Chrome is installed.'), 120000); for (const x of ['SIGINT', 'SIGTERM']) process.on(x, () => quit());
  const why = await over; s.stop(); try { fs.rmSync(note); } catch { /* already gone */ } if (why && !seen) throw new Error(why);
}
