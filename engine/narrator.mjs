// The optional computer voice. It runs on this computer: a private copy of Python, a free voice model, and voice.py.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { ENGINE } from './storyboard.mjs';
import { PACES, VOICES } from './styles.js';
import { isLabel } from './timing.js';

export const HOME = process.env.TRAILER_NARRATOR || path.join(os.homedir(), '.patrons-favour', 'narrator');
const MODELS = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/', PYTHONS = 'https://github.com/astral-sh/python-build-standalone/releases/download/20261215/cpython-3.13.18+20261215-';
/** Every download is an exact version, checked against its known SHA-256. */
const MODEL = [
  { name: 'kokoro-v1.0.onnx', size: 325532387, sha: '7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5', what: 'the voice' },
  { name: 'voices-v1.0.bin', size: 28214398, sha: 'bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d', what: 'the speakers' },
];
const PYTHON = {
  'win32-x64': ['x86_64-pc-windows-msvc', '8eeb270d51cc9cd544cb6c314719f170b251859b61016ec7915494d016ef5932'], 'linux-x64': ['x86_64-unknown-linux-gnu', 'ff74eb4cbfedf13968cb04545b4626bbcd1c05bf976f7dbaa625cb5143ef44b7'],
  'darwin-arm64': ['aarch64-apple-darwin', 'd48c41b0e03bb060c3a87e18b00e4b1947671fb0286fa6c9066e1637f40c82c8'], 'darwin-x64': ['x86_64-apple-darwin', 'f42a1c210e73a27dcbecb5bafc0ef6733b5d9f2606c73fc714ecef3e3428cfc0'],
}[`${process.platform}-${process.arch}`];
// The last one brings the Microsoft files that onnxruntime needs, which a new PC may not have.
const PACKAGES = ['kokoro-onnx==0.6.1', 'onnxruntime==1.32.0', 'numpy==2.5.5', 'soundfile==0.14.0', 'pyworld==0.3.5', 'espeakng-loader==0.2.4', 'phonemizer==3.6.0', 'setuptools==79.0.1', ...(process.platform === 'win32' ? ['msvc-runtime==14.51.36231'] : [])];
/** Our own Python, used by nothing else. It never looks at, or changes, one that is already on the computer. */
const python = path.join(HOME, 'python', process.platform === 'win32' ? 'python.exe' : 'bin/python3'), ready = path.join(HOME, 'ready.json'), VERSION = 2;
const have = ({ name, size }) => { try { return fs.statSync(path.join(HOME, name)).size === size; } catch { return false; } };
export const installed = () => { try { return JSON.parse(fs.readFileSync(ready, 'utf8')).version === VERSION && fs.existsSync(python) && MODEL.every(have); } catch { return false; } };

/** Run a program, passing each line it prints to onLine. The child is handed to onStart so it can be stopped. */
export function run(cmd, args, { onLine = () => {}, onStart = () => {}, ...opts } = {}) {
  return new Promise((ok, bad) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, ...opts }); onStart(p); let err = '', rest = '';
    p.stdout.setEncoding('utf8').on('data', (d) => { const l = (rest + d).split(/\r?\n/); rest = l.pop(); l.filter(Boolean).forEach(onLine); }); p.stderr.setEncoding('utf8').on('data', (d) => err = (err + d).slice(-4000));
    p.on('error', bad); p.on('close', (code) => { if (rest) onLine(rest); code === 0 ? ok() : bad(new Error(err.trim().split(/\r?\n/).slice(-3).join('\n') || `${path.basename(cmd)} stopped.`)); });
  });
}
/** A virus checker can hold a new file for a moment, so try for a while. */
async function move(from, to) { for (let i = 0; ; i++) try { fs.renameSync(from, to); return; } catch (e) { if (i >= 40 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e; await new Promise((r) => setTimeout(r, 250)); } }
/** Download a file, and keep it only if it is exactly the one expected. */
async function download(url, file, { sha, what, onStart, onBytes }) {
  const stop = new AbortController(), hash = createHash('sha256'), tmp = `${file}.part`; onStart?.({ kill: () => stop.abort() });
  try {
    const r = await fetch(url, { signal: stop.signal }).catch((e) => { throw stop.signal.aborted ? e : new Error(`Couldn't download ${what}. Check your internet connection, then try again.`); }); if (!r.ok) throw new Error(`Couldn't download ${what}: the server said ${r.status}. Try again later.`);
    await pipeline(Readable.fromWeb(r.body), async function* (src) { for await (const c of src) { hash.update(c); onBytes?.(c.length); yield c; } }, fs.createWriteStream(tmp), { signal: stop.signal });
    if (hash.digest('hex') !== sha) throw new Error(`The download of ${what} was damaged. Try again.`); await move(tmp, file);
  } finally { fs.rmSync(tmp, { force: true }); }
}
export async function install({ log = () => {}, percent = () => {}, onStart } = {}) {
  if (!PYTHON) throw new Error('The computer voice doesn\'t work on this kind of computer yet.'); fs.mkdirSync(HOME, { recursive: true }); fs.rmSync(ready, { force: true });
  if (!fs.existsSync(python)) {
    log('Downloading the voice tools'); const zip = path.join(HOME, 'python.tar.gz'), into = path.join(HOME, 'unpacking'); await download(`${PYTHONS}${PYTHON[0]}-install_only_stripped.tar.gz`, zip, { sha: PYTHON[1], what: 'the voice tools', onStart }); percent(4);
    log('Unpacking the voice tools'); fs.rmSync(into, { recursive: true, force: true }); fs.mkdirSync(into); await run(process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32/tar.exe') : 'tar', ['-xzf', zip, '-C', into], { onStart });
    fs.rmSync(path.dirname(process.platform === 'win32' ? python : path.dirname(python)), { recursive: true, force: true }); await move(path.join(into, 'python'), path.join(HOME, 'python')); fs.rmSync(into, { recursive: true, force: true }); fs.rmSync(zip, { force: true });
  }
  percent(7); log('Adding the voice tools'); await run(python, ['-I', '-m', 'pip', '--isolated', 'install', '--quiet', '--no-input', '--no-cache-dir', '--disable-pip-version-check', '--no-warn-script-location', '--only-binary=:all:', ...(process.platform === 'win32' ? [] : ['--no-binary=pyworld']), ...PACKAGES], { onStart }); percent(18);
  let done = 0; const all = MODEL.reduce((n, m) => n + m.size, 0), show = (n) => { done += n; percent(18 + 78 * done / all); };
  for (const m of MODEL) { if (have(m)) { show(m.size); continue; } log(`Downloading ${m.what} (${Math.round(m.size / 1e6)} MB)`); await download(MODELS + m.name, path.join(HOME, m.name), { ...m, onStart, onBytes: show }); }
  log('Testing the voice'); await run(python, ['-I', '-c', 'import kokoro_onnx, soundfile, pyworld'], { onStart });
  fs.rmSync(path.join(HOME, 'env'), { recursive: true, force: true }); // from version 1, which used the computer's own Python
  fs.writeFileSync(ready, JSON.stringify({ version: VERSION }) + '\n'); percent(100);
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
    try { let n = 0; await run(python, ['-I', path.join(ENGINE, 'voice.py'), '--lines', list, '--model', path.join(HOME, MODEL[0].name), '--voices', path.join(HOME, MODEL[1].name), '--narrator', V.spec, '--rate', String({ slow: 1, steady: 1.18, fast: 1.38 }[board.pace] ?? 1)], { onStart, onLine: () => percent(++n / todo.length * 100) }); } finally { fs.rmSync(list, { force: true }); }
  }
  for (const c of lines) c.voice = spokenFile(c, board); return todo.length;
}
