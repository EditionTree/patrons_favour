// The optional computer voice. It runs on this computer: Python, a free voice model, and voice.py.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { ENGINE } from './storyboard.mjs';
import { PACES, VOICES } from './styles.js';
import { isLabel } from './timing.js';

export const HOME = process.env.TRAILER_NARRATOR || path.join(os.homedir(), '.dm-companion', 'narrator');
const FROM = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/', MODEL = [['kokoro-v1.0.onnx', 325532387], ['voices-v1.0.bin', 28214398]];
const PACKAGES = ['kokoro-onnx==0.6.1', 'soundfile>=0.12', 'pyworld>=0.3.5', 'numpy', 'setuptools<80'];
const inEnv = path.join(HOME, 'env', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'), ready = path.join(HOME, 'ready.json');
const have = ([name, size]) => { try { return fs.statSync(path.join(HOME, name)).size === size; } catch { return false; } };
export const installed = () => fs.existsSync(ready) && fs.existsSync(inEnv) && MODEL.every(have);

/** A Python the voice packages support, as [command, ...arguments], or null. */
export function findPython() {
  for (const [cmd, ...args] of [...(process.platform === 'win32' ? [['py', '-3.13'], ['py', '-3.12'], ['py', '-3.11'], ['py', '-3.10']] : []), ['python3.13'], ['python3.12'], ['python3.11'], ['python3.10'], ['python3'], ['python']]) {
    const r = spawnSync(cmd, [...args, '-c', 'import sys,venv;print(sys.version_info[0]*100+sys.version_info[1])'], { encoding: 'utf8', windowsHide: true, timeout: 15000 }), v = Number(r.stdout?.trim());
    if (r.status === 0 && v >= 310 && v <= 313) return [cmd, ...args];
  }
  return null;
}
/** Run a program, passing each line it prints to onLine. The child is handed to onStart so it can be stopped. */
export function run(cmd, args, { onLine = () => {}, onStart = () => {}, ...opts } = {}) {
  return new Promise((ok, bad) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, ...opts }); onStart(p); let err = '', rest = '';
    p.stdout.setEncoding('utf8').on('data', (d) => { const l = (rest + d).split(/\r?\n/); rest = l.pop(); l.filter(Boolean).forEach(onLine); }); p.stderr.setEncoding('utf8').on('data', (d) => err = (err + d).slice(-4000));
    p.on('error', bad); p.on('close', (code) => { if (rest) onLine(rest); code === 0 ? ok() : bad(new Error(err.trim().split(/\r?\n/).slice(-3).join('\n') || `${path.basename(cmd)} stopped.`)); });
  });
}
export async function install({ log = () => {}, percent = () => {}, onStart } = {}) {
  const py = findPython(); if (!py) throw new Error('The computer voice needs Python 3.10 to 3.13. Install 3.13 from python.org, then try again.');
  fs.mkdirSync(HOME, { recursive: true });
  if (!fs.existsSync(inEnv)) { log('Making a private folder for the voice tools'); await run(py[0], [...py.slice(1), '-m', 'venv', path.join(HOME, 'env')], { onStart }); }
  log('Fetching the voice tools'); await run(inEnv, ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', ...PACKAGES], { onStart }); percent(15);
  let done = 0; const all = MODEL.reduce((n, m) => n + m[1], 0);
  for (const m of MODEL) {
    const [name, size] = m, file = path.join(HOME, name); if (have(m)) { done += size; continue; }
    log(`Downloading ${name} (${Math.round(size / 1e6)} MB)`); const r = await fetch(FROM + name); if (!r.ok) throw new Error(`Couldn't download ${name}: the server said ${r.status}.`);
    const tmp = `${file}.part`; await pipeline(Readable.fromWeb(r.body), async function* (src) { for await (const c of src) { done += c.length; percent(15 + 80 * done / all); yield c; } }, fs.createWriteStream(tmp));
    if (fs.statSync(tmp).size !== size) { fs.rmSync(tmp); throw new Error(`${name} didn't download completely. Try again.`); } fs.renameSync(tmp, file);
  }
  log('Testing the voice'); await run(inEnv, ['-c', 'import kokoro_onnx, soundfile, pyworld'], { onStart }); fs.writeFileSync(ready, '{"version":1}\n'); percent(100);
}
/** The recording's name comes from its words, voice and pace, so a changed line never keeps an old reading. */
export const spokenFile = (c, board) => `voice/auto-${createHash('sha256').update([c.say ?? c.text, board.voice, c.delivery ?? '', board.pace ?? 'slow'].join('\0')).digest('hex').slice(0, 16)}.wav`;
export const isSpoken = (file) => /^voice\/auto-[0-9a-f]{16}\.wav$/.test(file ?? '');
/** Lines the computer should read: every one without the GM's own recording. */
export const toSpeak = (board) => VOICES[board.voice]?.spec ? board.scenes.flatMap((s) => (s.captions ?? []).filter((c) => !c.silent && !isLabel(c) && c.text?.trim() && (!c.voice || isSpoken(c.voice)))) : [];
export async function speak(board, root, { percent = () => {}, onStart } = {}) {
  const V = VOICES[board.voice], lines = toSpeak(board), todo = [...new Map(lines.map((c) => [spokenFile(c, board), c])).entries()].filter(([f]) => !fs.existsSync(path.join(root, f)));
  if (todo.length) {
    const list = path.join(root, `.lines-${process.pid}.json`); fs.writeFileSync(list, JSON.stringify(todo.map(([f, c]) => ({ file: path.join(root, f), text: c.say ?? c.text, whisper: (V.delivery ?? c.delivery) === 'whisper' }))));
    try { let n = 0; await run(inEnv, [path.join(ENGINE, 'voice.py'), '--lines', list, '--model', path.join(HOME, MODEL[0][0]), '--voices', path.join(HOME, MODEL[1][0]), '--narrator', V.spec, '--rate', String({ slow: 1, steady: 1.18, fast: 1.38 }[board.pace] ?? 1)], { onStart, onLine: () => percent(++n / todo.length * 100) }); } finally { fs.rmSync(list, { force: true }); }
  }
  for (const c of lines) c.voice = spokenFile(c, board); return todo.length;
}
