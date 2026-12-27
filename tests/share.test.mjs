// Copies of a finished trailer: one that fits Discord, a tall one for phones, and a poster.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { ffmpeg } from '../engine/ffmpeg.mjs';
import { FRAMES, frameOf } from '../engine/frames.js';
import { poster, render, stills } from '../engine/render.mjs';
import { budget, DISCORD, remember, shared, SHARED, shrink } from '../engine/share.mjs';
import { shelf } from '../engine/shelf.mjs';
import { fingerprint, load } from '../engine/storyboard.mjs';
import { studio } from '../engine/studio.mjs';

const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'share-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const probe = (f) => spawnSync('ffmpeg', ['-hide_banner', '-i', f], { encoding: 'utf8' }).stderr, size = (f) => probe(f).match(/, (\d{3,4})x(\d{3,4})/).slice(1).map(Number);
const BOARD = { fps: 10, scenes: [{ id: 'a', effect: 'dark', seconds: 1.5, fadeIn: 0, fadeOut: 0, captions: [{ text: 'Rain falls', at: 0, pace: 0, fade: 0.1 }] }, { id: 'b', effect: 'title', seconds: 1.5, title: 'The Drowned Bell', tempo: 0.01 }] };
const put = (dir, board = BOARD) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'trailer.json'), JSON.stringify(board)); return load(path.join(dir, 'trailer.json')); };

test('share: the smaller copy fits, whatever the length, and keeps the most it can', async (t) => {
  assert.ok(DISCORD < 20e6); for (const s of [1, 32, 90, 180, 600]) { const b = budget(s); assert.ok((b.picture + b.sound) * s / 8 < DISCORD, `${s} s`); } assert.deepEqual([20, 90, 400].map((s) => budget(s).height), [1080, 720, 480]);
  // Noise is the hardest thing there is to make small.
  const dir = tmp(t), f = path.join(dir, SHARED.wide); ffmpeg(['-f', 'lavfi', '-i', 'nullsrc=s=640x360:r=10:d=4,geq=random(1)*255:128:128', '-f', 'lavfi', '-i', 'sine=d=4', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', f]); const heard = [];
  const out = await shrink(dir, 4, { bytes: 3e5, percent: (p) => heard.push(p) }); assert.ok(fs.statSync(out).size <= 3e5 && fs.statSync(f).size > 6e5); assert.match(probe(out), /h264[\s\S]*aac/); assert.ok(heard.at(-1) > 50); assert.deepEqual(fs.readdirSync(path.join(dir, '.trailer-cache')), [], 'nothing is left behind');
  await assert.rejects(shrink(dir, 4, { bytes: 2e4 }), /too long to fit/); assert.ok(fs.statSync(out).size > 2e4, 'the copy that was there is kept');
});
test('share: a phone gets a tall video of its own, and the wide one is left alone', async (t) => {
  const dir = tmp(t), p = put(dir), wide = path.join(dir, SHARED.wide), tall = path.join(dir, SHARED.phone); await render(p, wide); const was = fs.readFileSync(wide); await render(p, tall, { frame: 'phone' });
  assert.deepEqual([size(wide), size(tall)], [[1920, 1080], [1080, 1920]]); assert.ok(fs.readFileSync(wide).equals(was)); assert.deepEqual(frameOf('toString'), FRAMES.wide); const cut = put(dir, { ...BOARD, scenes: BOARD.scenes.map((s) => ({ ...s, phone: 'left' })) });
  assert.equal((await render(cut, wide)).changed, 0, 'how a picture is cut for phones doesn\'t redraw the wide one'); const files = await stills(p, path.join(dir, 's'), [], 'phone'); assert.deepEqual(size(files[0]), [1080, 1920]);
  const one = path.join(dir, SHARED.poster); await poster(p, one, 0, { title: 'The Drowned Bell', date: 'Friday' }); assert.deepEqual(size(one), [2160, 3240]);
});
test('share: each file says when it is out of date', (t) => {
  const dir = tmp(t), { board } = put(dir), at = (n) => fs.writeFileSync(path.join(dir, SHARED[n]), 'x'), now = () => Object.fromEntries(Object.entries(shared(dir, board, Date.now() + 9e4)).map(([k, v]) => [k, v?.stale])); assert.deepEqual(shared(dir, board, 0), { wide: null, small: null, phone: null, poster: null });
  at('wide'); at('phone'); at('small'); at('poster'); assert.deepEqual(now(), { wide: true, small: true, phone: true, poster: false }, 'with nothing written down, the times decide'); remember(dir, 'wide', fingerprint(board, 'wide')); remember(dir, 'phone', fingerprint(board, 'phone')); assert.deepEqual(now(), { wide: false, small: false, phone: false, poster: false });
  board.scenes[0].phone = 'left'; assert.deepEqual(now(), { wide: false, small: false, phone: true, poster: false }); delete board.scenes[0].phone; board.scenes[0].captions[0].text = 'Snow falls'; assert.deepEqual(now(), { wide: true, small: true, phone: true, poster: false }); fs.writeFileSync(path.join(dir, '.trailer-cache/made.json'), 'junk'); assert.equal(now().wide, true);
});
test('share: the app only shares a checked trailer, and only the four safe files', async (t) => {
  const out = tmp(t), dir = path.join(out, 'bell'), p = put(dir), s = studio({ out }), url = await s.listen(); t.after(() => s.stop()); const base = new URL(url).origin, cookie = (await fetch(url, { redirect: 'manual' })).headers.get('set-cookie').split(';')[0];
  const post = async (name, body, type) => { const r = await fetch(`${base}/api/${name}`, { method: 'POST', headers: { cookie, 'content-type': type ?? 'application/json' }, body: type ? body : JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; }, get = (f) => fetch(`${base}/share/${f}`, { headers: { cookie } });
  assert.equal((await post('version', { what: 'phone' })).status, 409); assert.ok((await post('open', { id: 'bell' })).board); assert.match((await post('version', { what: 'phone' })).error, /Make the trailer first/); for (const what of ['wide', 'poster', '../x', undefined]) assert.match((await post('version', { what })).error, /no such version/);
  fs.writeFileSync(path.join(dir, SHARED.wide), 'video'); remember(dir, 'wide', 'old'); assert.match((await post('version', { what: 'small' })).error, /Make the trailer first/, 'not after a change'); fs.writeFileSync(path.join(dir, 'gm-report.md'), 'ZXSECRET');
  for (const f of ['gm-report.md', '..%2fgm-report.md', 'toString', 'small', 'phone']) assert.equal((await get(f)).status, 404, f); const r = await get('wide?save'); assert.equal(r.headers.get('content-disposition'), 'attachment; filename="trailer.mp4"'); assert.equal(await r.text(), 'video'); assert.equal((await fetch(`${base}/share/wide`)).status, 403);
  remember(dir, 'wide', fingerprint(load(path.join(dir, 'trailer.json')).board, 'wide')); let c = await post('crop', { id: 'a', side: 'left' }); assert.deepEqual([c.board.scenes[0].phone, c.video.stale], ['left', false]); c = await post('crop', { id: 'a', side: '<b>' }); assert.ok(!('phone' in c.board.scenes[0])); assert.ok((await post('crop', { id: 'z', side: 'left' })).error);
  const jpg = path.join(out, 'p.jpg'); await poster(p, jpg, 0, { title: 'x' }); const pic = fs.readFileSync(jpg); assert.ok((await post('poster?title=Bell', pic, 'image/jpeg')).shared.poster); assert.ok((await post('poster', Buffer.from('<html>'), 'image/jpeg')).error); assert.ok((await post('poster', pic, 'image/png')).error);
  fs.writeFileSync(path.join(dir, SHARED.phone), 'x'); const copy = path.join(out, shelf(out).copy('bell')); for (const f of Object.values(SHARED)) assert.ok(!fs.existsSync(path.join(copy, f)), `${f} isn't copied`);
});
