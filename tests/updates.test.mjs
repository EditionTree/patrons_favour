// The notice about a new version. These never contact GitHub: a small server here stands in for it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { studio } from '../engine/studio.mjs';
import { VERSION, newer, newest } from '../engine/updates.mjs';

const rel = (tag_name, o = {}) => ({ tag_name, draft: false, prerelease: true, html_url: 'https://example.com/bad', assets: [{ name: 'Patrons-Favour-Setup.exe', state: 'uploaded' }], ...o });
test('updates: only a later, published version with an installer counts', () => {
  assert.equal(newer([rel('v0.4.0'), rel('v0.3.9')], '0.4.0'), null); assert.deepEqual(newer([rel('v0.9.0'), rel('v0.10.0'), rel('v0.5.1')], '0.4.0'), { version: '0.10.0', link: 'https://github.com/EditionTree/patrons_favour/releases/tag/v0.10.0' });
  for (const r of [rel('v1.0.0', { draft: true }), rel('v1.0.0', { assets: [] }), rel('v1.0.0', { assets: [{ name: 'Patrons-Favour-Setup.exe', state: 'starter' }] }), rel('v1.0.0', { assets: null }), rel('v1.0'), rel('v1.0.0/../../x'), rel('model-files'), rel(null), null]) assert.equal(newer([r], '0.4.0'), null, JSON.stringify(r));
  assert.equal(newer({ message: 'rate limited' }), null); assert.equal(newer([rel('v1.0.0')], 'odd'), null); assert.match(VERSION, /^\d+\.\d+\.\d+$/);
});
test('updates: it asks once, says nothing about anyone, and trouble is no news', async (t) => {
  let how = (q, r) => r.end(JSON.stringify([rel('v99.0.0')])), seen = []; const s = http.createServer((q, r) => { seen.push(q); how(q, r); }); await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); t.after(() => { s.closeAllConnections(); s.close(); }); const from = `http://127.0.0.1:${s.address().port}/`, ask = () => newest({ from, wait: 400 });
  assert.equal((await ask()).version, '99.0.0'); const q = seen[0]; assert.deepEqual([q.method, q.url, q.headers['user-agent'], q.headers.cookie, q.headers.authorization, q.headers.referer], ['GET', '/', 'Patrons-Favour', undefined, undefined, undefined]); const told = JSON.stringify(q.headers); for (const mine of [os.userInfo().username, os.hostname(), VERSION]) assert.ok(!told.includes(mine), mine);
  for (how of [(_, r) => { r.statusCode = 403; r.end('{}'); }, (_, r) => r.end('<html>'), () => {}, (x) => x.destroy(), (_, r) => r.end(Buffer.alloc(3e6, 32))]) assert.equal(await ask(), null);
});
test('updates: turning it off stops it asking, and the choice is kept', async (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'news-')); t.after(() => fs.rmSync(out, { recursive: true, force: true })); let asked = 0; const news = async () => { asked++; return { version: '99.0.0', link: 'x' }; };
  const run = async () => { const s = studio({ out, news }), url = await s.listen(), base = new URL(url).origin, cookie = (await fetch(url, { redirect: 'manual' })).headers.get('set-cookie').split(';')[0]; t.after(() => s.stop()); return async (name, body) => (await fetch(`${base}/api/${name}`, body ? { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) } : { headers: { cookie } })).json(); };
  let api = await run(); assert.equal(asked, 0); assert.deepEqual(await api('news'), { version: VERSION, on: true, newer: { version: '99.0.0', link: 'x' } }); await api('news'); assert.equal(asked, 1, 'once each time the app is opened');
  const vault = path.join(out, 'v'); fs.mkdirSync(path.join(vault, '.obsidian'), { recursive: true }); assert.deepEqual(await api('news', { on: false }), { version: VERSION, on: false, newer: null }); await api(`notes?vault=${encodeURIComponent(vault)}`);
  api = await run(); assert.deepEqual(await api('news'), { version: VERSION, on: false, newer: null }); assert.equal(asked, 1, 'opening a vault doesn\'t switch it back on'); assert.deepEqual((await api('start')).vaults, [vault]); assert.equal((await api('news', { on: true })).newer.version, '99.0.0');
});
