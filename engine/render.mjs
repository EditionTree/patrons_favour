// Draws frames in the user's own browser and joins them with FFmpeg. Nothing leaves the computer.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { ffmpeg, ffmpegPipe } from './ffmpeg.mjs';
import { filesOf } from './backdrops.js';
import { bookAt, isBook } from './book.js';
import { shownIn } from './figures.js';
import { frameOf, QUALITIES } from './frames.js';
import { mix } from './mix.mjs';
import { remember } from './share.mjs';
import { ENGINE, fingerprint, inside } from './storyboard.mjs';
import { joins } from './styles.js';
import { readAt } from './timing.js';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' };
function serve({ board, root }) {
  const server = http.createServer((q, r) => {
    let p; try { p = decodeURIComponent(q.url.split('?')[0]); } catch { r.writeHead(400); return r.end(); }
    if (p === '/storyboard.json') { r.writeHead(200, { 'content-type': TYPES['.json'] }); return r.end(JSON.stringify(board)); }
    const f = p.startsWith('/engine/') ? inside(ENGINE, p.slice(8)) : p.startsWith('/project/') ? inside(root, p.slice(9)) : null, type = f && TYPES[path.extname(f).toLowerCase()];
    if (!type) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': type }); fs.createReadStream(f).pipe(r);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}
async function launch() {
  const need = createRequire(import.meta.url); let pw; for (const m of ['playwright-core', 'playwright']) { try { pw = need(m); break; } catch { /* try the next */ } }
  if (!pw) throw new Error('Run "npm install" in this folder first.');
  const own = process.env.TRAILER_BROWSER, tries = own ? [{ executablePath: own }] : [{ channel: 'chrome' }, { channel: 'msedge' }, {}]; let last;
  for (const t of tries) { try { return await pw.chromium.launch({ ...t, args: ['--disable-gpu-watchdog'] }); } catch (e) { last = e; } }
  throw new Error(`Couldn't start Chrome or Edge. Install one, or set TRAILER_BROWSER to its program file.\n${last?.message.split('\n')[0]}`);
}
async function page1(server, frame, quality) {
  const { W: width, H: height } = frameOf(frame), q = new URLSearchParams({ ...(frame ? { frame } : {}), ...(quality ? { quality } : {}) }), browser = await launch(), page = await browser.newPage({ viewport: { width, height } }), faults = []; page.on('pageerror', (e) => faults.push(e.message));
  try { await page.goto(`http://127.0.0.1:${server.address().port}/engine/page.html?${q}`, { timeout: 120000 }); await page.waitForFunction(() => 'shot' in window, null, { timeout: 60000 }); await page.evaluate(() => window.ready); } catch (e) { await browser.close(); throw new Error(faults[0] ?? e.message); }
  return { browser, shot: async (n, u, words) => Buffer.from(await page.evaluate(([n, u, words]) => window.shot(n, u, words), [n, u, words]), 'base64') };
}
/** A page to draw in. If the graphics card or the browser stops, a new one is opened and the frame is drawn again. */
async function open(server, frame, quality) {
  let view = await page1(server, frame, quality); const close = () => view.browser.close().catch(() => {});
  return { close, shot: async (n, u, words) => { for (let i = 0; ; i++) try { return await view.shot(n, u, words); } catch (e) { if (i >= 4 || !/graphics card stopped|crashed|has been closed/i.test(e.message)) throw e; await close(); await new Promise((r) => setTimeout(r, 500 * (i + 1))); view = await page1(server, frame, quality); } } };
}
const hash = (...parts) => { const h = createHash('sha256'); for (const p of parts) h.update(p).update('\0'); return h.digest('hex').slice(0, 20); };
/** Everything that decides how scene n looks. While one scene blends into the next, or a page turns, that includes the scene before. */
function sceneKey(board, n, root, engine, frame) {
  const { fps, style, font, calm, quality } = board, join = joins(board, n), shown = [n, ...(['blend', 'turn'].includes(join.enter) ? [n - 1] : [])].map((i) => board.scenes[i]), files = shown.flatMap((s) => ['image', 'backdrop', 'mask', 'emblem'].map((k) => s[k]).concat(s.images ?? [], (s.props ?? []).map((p) => p.image), (s.cards ?? []).map((c) => c.image), s.book?.image)).filter(Boolean);
  const book = isBook(board.scenes[n]) && bookAt(board, n), look = shown.map(({ captions, sounds, id, start, firstFrame, transition, phone, ...x }) => [x, (captions ?? []).map(({ voice, delivery, ...c }) => c), ...(frame && phone ? [phone] : [])]);
  return hash(engine, String(fps), JSON.stringify([style, font, join, look, ...(book ? [[book.since, book.title]] : []), ...(calm ? ['calm'] : []), ...(quality ? [quality] : []), ...(frame ? [frame] : [])]), ...files.map((f) => fs.readFileSync(inside(root, f))), ...shown.flatMap((s) => shownIn(s).filter((w) => board.people?.[w]).flatMap((w) => [JSON.stringify(board.people[w]), ...['image', 'puppet'].map((k) => fs.readFileSync(inside(root, board.people[w][k])))])), ...shown.flatMap((s) => [...(s.effect === 'backdrop' ? filesOf(s.place) : []), ...shownIn(s).filter((w) => !board.people?.[w]).map((w) => `figures/${w}${s.effect === 'puppets' ? '-puppet' : ''}.webp`), ...(s.effect === 'cards' ? (s.cards ?? []).filter((c) => c.place).map((c) => `backdrops/${c.place}.webp`) : []), ...(isBook(s) && s.book.place ? [`backdrops/${s.book.place}.webp`] : [])]).map((f) => fs.readFileSync(path.join(ENGINE, f))));
}
const workers = () => Number(process.env.TRAILER_WORKERS) || Math.max(1, Math.min(4, Math.floor(os.cpus().length * .75), Math.floor(os.totalmem() / 2 ** 31)));

/** One picture from each scene, once its words are up (or at given times), plus a contact sheet. */
export async function stills(project, out, times, frame) {
  fs.mkdirSync(out, { recursive: true }); const { board } = project, server = await serve(project); let view;
  const want = times?.length ? times.map((t) => { const s = board.scenes.findLast((x) => x.start <= t) ?? board.scenes[0]; return [board.scenes.indexOf(s), Math.min(t - s.start, s.seconds - .01)]; }) : board.scenes.map((s, i) => [i, readAt(s)]);
  const files = [];
  try { view = await open(server, frame); for (const [k, [n, u]] of want.entries()) { const f = path.join(out, `${String(k + 1).padStart(2, '0')}-${board.scenes[n].id}.jpg`); fs.writeFileSync(f, await view.shot(n, u)); files.push(f); } } finally { await view?.close(); server.close(); }
  const cols = Math.min(frame ? 6 : 3, files.length);
  ffmpeg(['-f', 'image2pipe', '-c:v', 'mjpeg', '-r', '1', '-i', '-', '-vf', `scale=${frame ? 360 : 640}:-1,tile=${cols}x${Math.ceil(files.length / cols)}:padding=6`, '-frames:v', '1', '-update', '1', path.join(out, 'contact-sheet.jpg')], Buffer.concat(files.map((f) => fs.readFileSync(f))));
  return files;
}
/** Draw a poster from one scene. words is { title, subtitle, date }. */
export async function poster(project, out, scene, words) { const server = await serve(project); let view; try { view = await open(server, 'poster'); fs.writeFileSync(out, await view.shot(scene, 0, words)); } finally { await view?.close(); server.close(); } }
/** Render the video. A scene that hasn't changed is reused from the cache. frame is another shape, such as "phone". */
export async function render(project, out, { frame, log = () => {}, cache = path.join(project.root, '.trailer-cache') } = {}) {
  const { board, root } = project, { quality } = board, best = QUALITIES[quality], times = best ? Math.max(1, Math.floor(best.fps / board.fps)) : 1, fps = board.fps * times; fs.mkdirSync(cache, { recursive: true }); fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const engine = hash(...['frames.js', 'draw.js', 'props.js', 'prop-art.js', 'drawing.js', 'drawing-art.js', 'ready.js', 'fits.js', 'backdrops.js', 'figures.js', 'd20.js', 'trace.js', 'puppets.js', 'puppet-art.js', 'cards.js', 'card-art.js', 'book.js', 'book-art.js', 'timing.js', 'shaders.js', 'effects.js', 'page.js', 'page.html', 'styles.js', 'render.mjs'].map((f) => fs.readFileSync(path.join(ENGINE, f)))), clips = [], todo = [];
  board.scenes.forEach((s, n) => { const key = sceneKey(board, n, root, engine, frame); const frames = s.frames * times; for (let a = 0, i = 0; a < frames; a += 90, i++) { const file = path.join(cache, `${key}-${i}.mp4`); clips.push(file); if (!fs.existsSync(file)) todo.push({ n, from: a, to: Math.min(a + 90, frames), file }); } });
  const jobs = [...new Map(todo.map((j) => [j.file, j])).values()], total = jobs.length, changed = new Set(jobs.map((j) => j.n)).size; let done = 0;
  log(total ? `Drawing ${changed} of ${board.scenes.length} scenes` : 'No scene has changed, so only the sound is remade');
  if (total) {
    const server = await serve(project), views = [];
    const work = async () => {
      const view = await open(server, frame, quality); views.push(view);
      for (let j; (j = jobs.shift());) {
        const tmp = `${j.file}.${process.pid}.tmp.mp4`, p = ffmpegPipe(['-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(fps), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', ...(best ? ['-preset', 'medium', '-crf', '18', '-maxrate', '30M', '-bufsize', '60M'] : ['-preset', 'veryfast', '-crf', '22', '-maxrate', '8M', '-bufsize', '16M']), '-pix_fmt', 'yuv420p', '-threads', '1', tmp]); let err = ''; p.stderr.on('data', (d) => err += d); p.stdin.on('error', () => {});
        const ended = new Promise((ok, bad) => { p.on('error', bad); p.on('close', (c) => c ? bad(new Error(`FFmpeg failed: ${err}`)) : ok()); }); ended.catch(() => {});
        try { for (let f = j.from; f < j.to; f++) if (!p.stdin.write(await view.shot(j.n, f / fps))) await Promise.race([new Promise((r) => p.stdin.once('drain', r)), ended]); } catch (e) { p.kill(); throw e; }
        p.stdin.end(); await ended; fs.renameSync(tmp, j.file); log(`  ${Math.round(++done / total * 100)}%`);
      }
    };
    try { await Promise.all(Array.from({ length: Math.min(workers(), total) }, work)); } finally { await Promise.all(views.map((v) => v.close())); server.close(); }
  }
  log('Mixing sound'); const wav = path.join(cache, 'sound.wav'), list = path.join(cache, 'clips.txt'); for (const w of mix(project, wav)) log(`Check: ${w}`);
  fs.writeFileSync(list, clips.map((f) => `file '${path.basename(f)}'`).join('\n'));
  ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '224k', '-movflags', '+faststart', path.resolve(out)]);
  remember(root, frame ?? 'wide', fingerprint(board, frame ?? 'wide')); return { out, seconds: project.seconds, changed };
}
