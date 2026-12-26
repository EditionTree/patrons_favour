// A connected AI: what it can see and change, and that it can't get further. Most of these try to get a secret out.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { notesFor, TOOLS } from '../engine/ai.mjs';
import { merge } from '../engine/merge.mjs';
import { studio } from '../engine/studio.mjs';

const VAULT = fileURLToPath(new URL('../examples/vault', import.meta.url)), CLI = fileURLToPath(new URL('../engine/cli.mjs', import.meta.url));
const call = (url, p, body, headers) => new Promise((ok, bad) => { const q = http.request(new URL(p, url), { method: body === undefined ? 'GET' : 'POST', headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers } }, (r) => { let t = ''; r.on('data', (d) => t += d); r.on('end', () => { let json; try { json = JSON.parse(t); } catch { /* not JSON */ } ok({ status: r.statusCode, headers: r.headers, text: t, json }); }); }); q.on('error', bad); q.end(body === undefined ? undefined : JSON.stringify(body)); });
/** A Studio with a trailer open, and the AI's side of it. */
async function open(t, { note = 'Sessions/Session 12.md', share = true, ...more } = {}) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-')); t.after(() => fs.rmSync(out, { recursive: true, force: true })); const s = studio({ out }), url = await s.listen(); t.after(() => s.stop());
  const u = new URL(url), cookie = (await call(url, u.pathname + u.search)).headers['set-cookie'][0].split(';')[0], file = path.join(out, 'ai.json');
  const o = { out, url, file, s, cookie, get: (p) => call(url, p, undefined, { cookie }), post: (p, b) => call(url, p, b, { cookie }), pass: () => JSON.parse(fs.readFileSync(file, 'utf8')).key, raw: (name, input, key = o.pass()) => call(url, '/ai', { name, input }, { authorization: `Bearer ${key}` }) };
  o.ask = async (name, input) => { const r = await o.raw(name, input); if (r.status !== 200) return { status: r.status, error: r.json.error }; const { text } = r.json.content[0]; try { return JSON.parse(text); } catch { return text; } };
  o.made = (await o.post('/api/new', { vault: VAULT, note: path.join(VAULT, note), pace: 'steady', voice: 'none', ...more })).json; assert.ok(o.made.board, JSON.stringify(o.made)); o.disk = () => JSON.parse(fs.readFileSync(path.join(o.made.folder, 'trailer.json'), 'utf8')); if (share) assert.equal((await o.post('/api/share', { on: true })).json.ai.on, true); return o;
}

test('ai: it gets in only while the GM is sharing, and only to its own tools', async (t) => {
  const o = await open(t, { share: false }); assert.ok(!fs.existsSync(o.file)); assert.equal((await o.raw('read_trailer', {}, 'undefined')).status, 403); assert.equal((await o.raw('read_trailer', {}, 'null')).status, 403);
  await o.post('/api/share', { on: true }); const key = o.pass(); assert.equal((await o.raw('read_trailer')).status, 200); if (process.platform !== 'win32') assert.equal(fs.statSync(o.file).mode & 0o777, 0o600);
  // Its key isn't the page's key, and the page's cookie isn't its key.
  for (const p of ['/api/start', '/api/held', '/api/source', '/api/project', `/api/notes?vault=${encodeURIComponent(VAULT)}`, '/storyboard.json', '/']) for (const h of [{ authorization: `Bearer ${key}` }, { cookie: `studio${new URL(o.url).port}=${key}` }]) assert.equal((await call(o.url, p, undefined, h)).status, 403, p);
  assert.equal((await call(o.url, `/?key=${key}`)).status, 403); assert.equal((await call(o.url, '/ai', { name: 'read_trailer' }, { cookie: o.cookie })).status, 403); assert.equal((await call(o.url, '/ai', { name: 'read_trailer' }, { authorization: `Bearer ${key}`, origin: 'https://evil.example' })).status, 403); assert.equal((await call(o.url, '/ai', { name: 'read_trailer' }, { authorization: `Bearer ${key}`, host: 'evil.example' })).status, 403);
  for (const name of ['read_vault', 'held', 'share', 'render', 'constructor', '__proto__', undefined]) assert.equal((await o.raw(name, {})).status, 400, name);
  await o.post('/api/share', { on: false }); for (const k of [key, o.pass()]) for (const x of TOOLS) assert.equal((await o.raw(x.name, {}, k)).status, 403, 'an old key stops working, and the new one opens nothing');
  await o.post('/api/share', { on: true }); assert.notEqual(o.pass(), key); await o.post('/api/new', { vault: VAULT, note: path.join(VAULT, 'Campaign.md') }); assert.equal((await o.raw('read_trailer')).status, 403, 'sharing one trailer doesn\'t share the next');
  o.s.stop(); assert.ok(!fs.existsSync(o.file));
});
test('ai: before anything is shared, all it can do is say hello', async (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-')); t.after(() => fs.rmSync(out, { recursive: true, force: true })); const s = studio({ out }), url = await s.listen(); t.after(() => s.stop()); const u = new URL(url), cookie = (await call(url, u.pathname + u.search)).headers['set-cookie'][0].split(';')[0], link = async () => (await call(url, '/api/link', undefined, { cookie })).json.client;
  assert.equal((await call(url, '/ai', { name: 'hello' }, { authorization: 'Bearer null' })).status, 403); await call(url, '/api/ready', {}, { cookie }); const { key } = JSON.parse(fs.readFileSync(path.join(out, 'ai.json'))), h = { authorization: `Bearer ${key}` }; assert.equal(await link(), null);
  for (const x of TOOLS) assert.equal((await call(url, '/ai', { name: x.name, input: {} }, h)).status, 403, `${x.name}, with no trailer open`); assert.equal((await call(url, '/ai', { name: 'hello', input: { client: '<b>claude-ai' } }, h)).status, 200); assert.equal(await link(), 'Claude'); await call(url, '/ai', { name: 'hello', input: { client: '<img src=x>LM Studio' } }, h); assert.equal(await link(), 'img srcxLM Studio');
});
test('ai: the file for Claude Desktop starts this copy of the program, and holds no key', async (t) => {
  const o = await open(t), { file } = (await o.post('/api/extension', { quiet: true })).json, b = fs.readFileSync(file), got = {}; let at = 0;
  while (b.readUInt32LE(at) === 0x04034b50) { const size = b.readUInt32LE(at + 18), n = b.readUInt16LE(at + 26), name = b.toString('utf8', at + 30, at + 30 + n), d = b.subarray(at + 30 + n, at + 30 + n + size); assert.equal(crc32(d), b.readUInt32LE(at + 14), name); got[name] = d; at += 30 + n + size; }
  const m = JSON.parse(got['manifest.json']); assert.deepEqual(m.tools.map((x) => x.name), TOOLS.map((x) => x.name)); assert.equal(m.server.entry_point, 'server/index.js'); assert.ok(!b.includes(o.pass())); assert.ok(got['icon.png'].length > 1000);
  const dir = path.join(o.out, 'as installed é'); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'index.js'), got['server/index.js']); const p = spawn(process.execPath, [path.join(dir, 'index.js')], { stdio: ['pipe', 'pipe', 'inherit'], cwd: os.tmpdir() }); t.after(() => p.kill()); let out = ''; p.stdout.on('data', (d) => out += d);
  for (const [i, x] of [[1, ['initialize', { protocolVersion: '2025-06-18', clientInfo: { name: 'claude-ai' } }]], [2, ['tools/call', { name: 'read_trailer', arguments: {} }]]]) p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: i, method: x[0], params: x[1] })}\n`); for (let i = 0; i < 100 && out.split('\n').length < 3; i++) await new Promise((r) => setTimeout(r, 50));
  assert.ok(JSON.parse(JSON.parse(out.split('\n').find((l) => /"id":2/.test(l))).result.content[0].text).scenes.length); assert.equal((await o.get('/api/link')).json.client, 'Claude'); const { settings } = (await o.get('/api/link')).json; assert.deepEqual(settings.mcpServers['patrons-favour'].args, [CLI, 'connect']);
});
test('ai: nothing held back reaches it, nor that anything was', async (t) => {
  const o = await open(t), held = fs.readFileSync(path.join(o.made.folder, 'gm-report.md'), 'utf8'), secrets = fs.readdirSync(VAULT, { recursive: true }).filter((f) => f.endsWith('.md')).flatMap((f) => { const x = fs.readFileSync(path.join(VAULT, f), 'utf8'); return [...x.matchAll(/%%([\s\S]*?)%%/g), ...x.matchAll(/^## GM Only\n([\s\S]*?)(?=^## |(?![\s\S]))/gm)].map((m) => m[1]); }).flatMap((x) => x.split(/[\n.!?]+/)).map((x) => x.replace(/[*_[\]!>#-]/g, '').trim()).filter((x) => x.length > 18);
  assert.ok(secrets.length > 3 && held.length > 50); const all = (await o.raw('read_trailer')).text + (await o.raw('read_notes')).text;
  for (const s of secrets) assert.ok(!all.includes(s), s); assert.ok(all.includes('Saltmere') && all.includes('Oilskin coat')); assert.ok(!/REDACTED|redacted|secret|held back|gm-report/i.test(all), 'it isn\'t told that something is missing'); assert.ok(!all.includes(o.out) && !all.includes(os.homedir() + path.sep), 'no folder names'); assert.ok(!all.includes('seen only from behind'), 'planning notes stay with the GM');
  assert.equal(notesFor('# X\n\n## Warnings\n\n- "Moth" is hidden\n\n## Session: A\n\n- **images:** img-01\n\n> Fine.\n> She serves [REDACTED].\n>\n> ## Trailer beats\n>\n> - The twist\n>\n> ### More\n> - Another\n>\n> ## After\n> Open.\n\n## Images\n\n- img-01 from Moth\n'), '## Session: A\n\nFine.\n\n## After\nOpen.');
});
test('ai: only what the GM picked for this trailer is offered', async (t) => {
  const shown = { main: { picked: [] }, notes: [] }, seen = (await (await open(t, { share: false })).post('/api/players', { vault: VAULT, note: path.join(VAULT, 'Sessions/Session 12.md') })).json, parts = seen.pages[0].blocks.flatMap((b) => b.parts ?? []).filter((p) => p.key && p.text); assert.ok(parts.length > 3);
  shown.main.picked = [parts[0].key]; const o = await open(t, { shown }), all = (await o.raw('read_trailer')).text + (await o.raw('read_notes')).text; assert.ok(all.includes(parts[0].text.slice(0, 30))); for (const p of parts.slice(1)) if (p.text.length > 25) assert.ok(!all.includes(p.text.slice(0, 25)), p.text);
});
test('ai: a secret name can\'t be put on screen, or read back if the GM types it', async (t) => {
  const o = await open(t), list = JSON.parse(fs.readFileSync(path.join(o.made.folder, 'withheld.json'))); assert.ok(list.names.length); const names = fs.readdirSync(VAULT, { recursive: true }).filter((f) => f.endsWith('.md') && /^secret: true/m.test(fs.readFileSync(path.join(VAULT, f), 'utf8'))).map((f) => path.basename(f, '.md')); assert.ok(names.length);
  const id = o.made.board.scenes[0].id; let caught = 0;
  for (const n of names) for (const [tool, input] of [['change_scene', { scene: id, words: [`Beware ${n} tonight.`] }], ['add_scene', { words: [n] }], ['change_scene', { scene: 'title', title: n }], ['change_scene', { scene: id, name: n }]]) { const r = await o.ask(tool, { what: 'Test', ...input }); if (r.error) { caught++; assert.ok(!/secret|REDACTED/i.test(r.error), r.error); } }
  assert.ok(caught >= 3, String(caught));
  const bad = names[0], b = o.disk(); b.scenes[0].captions[0].text = `Beware ${bad}.`; const typed = (await o.post('/api/save', { board: b, changed: [id] })).json; if (typed.errors.length) { const all = (await o.raw('read_trailer')).text; assert.ok(!all.includes(bad), all); assert.ok(all.includes('The GM needs to fix this line')); assert.ok(!/secret/i.test(all)); } else assert.fail('the example has no guarded name to test with');
});
test('ai: it edits scenes through the same checks as the GM', async (t) => {
  const o = await open(t), first = await o.ask('read_trailer'), [a, b] = first.scenes; assert.equal(first.scenes.at(-1).title_card, true);
  const r = await o.ask('change_scene', { scene: a.id, what: 'Shorter', words: ['The bell tolls again.'], props: [{ name: 'lantern', arrive: 'draw' }], sounds: [{ name: 'bell-toll', when: 'words' }, { name: 'waves', when: 'scene', gain: -4 }], transition: 'blend' }); assert.equal(r.change, 1, JSON.stringify(r)); assert.deepEqual(r.scene.words, ['The bell tolls again.']); assert.ok(r.scene.seconds < a.seconds, 'the scene is timed again');
  const s = o.disk().scenes[0]; assert.equal(s.props[0].x, 960); assert.equal(s.sounds[0].at, s.captions[0].at); assert.equal(s.transition, 'blend');
  const eyes = await o.ask('add_scene', { what: 'Eyes under the bed', after: b.id, words: ['Don\'t look down.'], look: 'eyes', eyes: { where: 'bed', pupil: 'round' } }); assert.equal(eyes.scene.place, 3); assert.equal(o.disk().scenes[2].pupil, 'round');
  const moved = await o.ask('move_scene', { scene: eyes.scene.id, to: 99, what: 'Later' }); assert.equal(moved.order.at(-2), eyes.scene.id); assert.equal(moved.order.at(-1), first.scenes.at(-1).id, 'the title stays last');
  await o.ask('change_style', { what: 'Brighter', mood: 'epic', pace: 'fast', between_scenes: 'cut', lettering: 'almendra' }); assert.deepEqual([o.disk().style, o.disk().pace, o.disk().transition, o.disk().font], ['epic', 'fast', 'cut', 'almendra']); await o.ask('change_style', { what: 'Same', lettering: 'same' }); assert.equal(o.disk().font, undefined);
  const ink = await o.ask('change_scene', { scene: a.id, what: 'Handwritten', look: 'ink' }); assert.equal(ink.scene.look, 'ink'); assert.match((await o.ask('change_scene', { scene: a.id, what: 'x', words: ['a '.repeat(100)] })).error, /single line/);
  const held = JSON.stringify(o.disk()); for (const [tool, input] of [
    ['change_scene', { scene: a.id, what: 'x', picture: '../gm-report.md' }], ['change_scene', { scene: a.id, what: 'x', look: 'constructor' }], ['change_scene', { scene: a.id, what: 'x', props: [{ picture: '../../withheld.json' }] }], ['change_scene', { scene: a.id, what: 'x', sounds: [{ name: '../../../etc/passwd' }] }], ['change_scene', { scene: a.id, what: 'x', voice: 'voice/x.wav' }], ['change_scene', { scene: a.id, what: 'x', words: [{ text: 'x', voice: 'y' }] }], ['change_scene', { scene: a.id, what: 'x', props: [{ name: 'd20', x: 1e9 }] }], ['change_scene', { scene: a.id, what: 'x' }], ['change_scene', { scene: a.id, words: ['No reason given'] }], ['change_scene', { scene: 'nope', what: 'x', words: ['x'] }], ['change_scene', { scene: a.id, what: 'x', title: 'x' }],
    ['change_scene', { scene: 'title', what: 'x', credit: '' }], ['remove_scene', { scene: 'title', what: 'x' }], ['move_scene', { scene: 'title', to: 1, what: 'x' }], ['add_scene', { what: 'x', after: 'title', words: ['x'] }], ['add_scene', { what: 'x', words: [] }], ['change_style', { what: 'x', mood: 'toString' }], ['change_style', { what: 'x' }], ['undo_change', { change: 999 }], ['change_scene', []], ['change_scene', 'x'], ['read_trailer', { vault: VAULT }],
  ]) { const r = await o.ask(tool, input); assert.equal(r.status, 400, `${tool} ${JSON.stringify(input)} ${JSON.stringify(r)}`); assert.ok(!r.error.includes('couldn\'t do that'), `${tool} ${JSON.stringify(input)}`); } assert.equal(JSON.stringify(o.disk()), held, 'a refused change leaves the trailer alone');
});
test('ai: it can draw an effect, read it, change it and take it out', async (t) => {
  const o = await open(t), id = o.disk().scenes[1].id, scene = () => o.disk().scenes.find((s) => s.id === id), layers = [{ circle: [960, 400, 200], fill: ['#ffcc66', '#ffcc6600'], way: 'out', moves: [{ change: 'opacity', from: 0, to: 1, at: 0, takes: 1 }] }], draw = (more) => o.ask('draw_effect', { scene: id, what: 'Lit a lamp', ...more });
  const r = await draw({ name: 'Lamp', layers, x: 100 }); assert.ok(!r.error, JSON.stringify(r)); assert.deepEqual(scene().drawings, [{ name: 'Lamp', layers, x: 100 }]); assert.deepEqual((await o.ask('read_effect', { scene: id, effect: 'Lamp' })).layers, layers); assert.ok(JSON.stringify(await o.ask('read_trailer', {})).includes('Lamp'));
  assert.ok(!(await draw({ name: 'Lamp', layers, size: 2 })).error); assert.equal(scene().drawings.length, 1, 'the same name replaces it'); assert.equal(scene().drawings[0].size, 2); assert.ok(!(await draw({ ready: 'rune' })).error); assert.equal(scene().drawings.length, 2); assert.equal((await o.ask('read_effect', { ready: 'portal' })).ready, 'portal');
  for (const [bad, why] of [[{ name: 'x' }, /either ready or layers/], [{ ready: 'rune', layers }, /not both/], [{ layers }, /name/], [{ name: 'x', layers: [{ circle: [1, 2, 3] }] }, /a fill or a stroke/], [{ name: 'x', layers: [{ ...layers[0], script: 'alert(1)' }] }, /has no "script"/], [{ name: 'x', layers: [{ path: 'M0 0;alert(1)', stroke: '#ffffff' }] }, /can't be read/], [{ ready: 'constructor' }, /must be one of/]]) { const e = await draw(bad); assert.match(e.error ?? '', why, JSON.stringify(e)); } assert.equal(scene().drawings.length, 2, 'nothing refused was kept');
  await draw({ ready: 'snow' }); assert.match((await draw({ ready: 'rain' })).error, /3 drawn effects/); assert.match((await o.ask('remove_effect', { scene: id, what: 'x', effect: 'Nothing' })).error, /It has: Lamp/); for (const effect of ['Lamp', 'rune', 'Falling snow']) assert.ok(!(await o.ask('remove_effect', { scene: id, what: 'Took it out', effect })).error); assert.equal(scene().drawings, undefined);
});
test('ai: the GM\'s recordings are kept, and it is told when one no longer matches', async (t) => {
  const o = await open(t), id = o.made.board.scenes[0].id, b = o.disk(), dir = path.join(o.made.folder, 'voice'); fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(fileURLToPath(new URL('../skills/trailer/assets/sfx/dice.ogg', import.meta.url)), path.join(dir, 'mine-1.ogg')); b.voice = 'record'; Object.assign(b.scenes[0].captions[0], { voice: 'voice/mine-1.ogg', recorded: b.scenes[0].captions[0].text }); await o.post('/api/save', { board: b, changed: [id] });
  const s = (await o.ask('read_trailer')).scenes[0]; assert.deepEqual(s.recorded_lines, [1]); const more = await o.ask('change_scene', { scene: id, what: 'One more', words: ['Before it all.', s.words[0]] }); assert.deepEqual(more.scene.recorded_lines, [2]); assert.equal(more.note, undefined);
  const other = await o.ask('change_scene', { scene: id, what: 'Reworded', words: ['Before it all.', 'Different words.'] }); assert.match(other.note, /recording/); assert.equal(o.disk().scenes[0].captions[1].voice, 'voice/mine-1.ogg');
});
test('ai: every change can be taken back by itself, by either of them', async (t) => {
  const o = await open(t), was = o.disk(), [a, b, c] = was.scenes.map((s) => s.id); await o.ask('change_scene', { scene: a, what: 'First', words: ['One.'] }); await o.ask('change_scene', { scene: b, what: 'Second', words: ['Two.'] }); await o.ask('remove_scene', { scene: c, what: 'Third' });
  let v = (await o.get('/api/project')).json; assert.deepEqual(v.ai.changes.map((x) => x.what), ['First', 'Second', 'Third']);
  v = (await o.post('/api/takeback', { id: 1 })).json; assert.deepEqual(v.board.scenes[0], was.scenes[0]); assert.equal(v.board.scenes[1].captions[0].text, 'Two.', 'a later change stays'); assert.equal((await o.post('/api/takeback', { id: 1 })).status, 400);
  assert.equal((await o.ask('undo_change')).undone, 'Third'); assert.deepEqual(o.disk().scenes.map((s) => s.id), was.scenes.map((s) => s.id)); await o.ask('undo_change', { change: 2 }); assert.deepEqual(o.disk(), was, 'everything is as it was');
});
test('ai: changes made by both at the same time are both kept', async (t) => {
  const o = await open(t), page = (await o.get('/api/project')).json, [a, b] = page.board.scenes.map((s) => s.id); await o.ask('change_scene', { scene: a, what: 'AI', words: ['From the AI.'] }); await o.ask('add_scene', { what: 'AI', after: a, words: ['A new one.'] });
  // The page hasn't heard yet, and saves what it has.
  page.board.scenes[1].captions[0].text = 'From the GM.'; const r = (await o.post('/api/save', { board: page.board, changed: [b], base: page.rev })).json; assert.deepEqual(r.board.scenes.slice(0, 3).map((s) => s.captions[0].text), ['From the AI.', 'A new one.', 'From the GM.']);
  // Typing went on during that save, so the page hasn't got the answer: what it sent is now what it starts from.
  page.board.scenes[1].captions[0].text = 'From the GM, again.'; const r2 = (await o.post('/api/save', { board: page.board, changed: [b], base: r.sent })).json; assert.deepEqual(r2.board.scenes.slice(0, 3).map((s) => s.captions[0].text), ['From the AI.', 'A new one.', 'From the GM, again.']);
  await o.post('/api/new', { vault: VAULT, note: path.join(VAULT, 'Campaign.md') }); assert.equal((await o.post('/api/save', { board: r2.board, changed: [], base: r2.rev })).status, 409, 'a page left open can\'t write over another trailer');
  assert.equal((await o.post('/api/render', { rev: 1 })).status, 409, 'nothing is made from words the GM hasn\'t checked');
});
test('ai: merging keeps each side\'s changes', () => {
  const B = (ids, more = {}) => ({ pace: 'slow', ...more, scenes: ids.map((x) => typeof x === 'string' ? { id: x } : x) }), ids = (r) => r.board.scenes.map((s) => s.id).join(''), w = B(['a', 'b', 'c', 't']);
  assert.equal(ids(merge(w, B(['b', 'a', 'c', 't']), B(['a', 'b', 'x', 'c', 't']))), 'bxac' + 't'); assert.equal(ids(merge(w, B(['a', 'c', 't']), B(['a', 'b', 'c', 'x', 't']))), 'acxt'); assert.equal(ids(merge(w, B(['a', 'b', 'y', 'c', 't']), B(['a', 'c', 't']))), 'ayct');
  assert.equal(ids(merge(w, B(['a', { id: 'b', n: 1 }, 'c', 't']), B(['a', 'c', 't']))), 'abct', 'a scene the GM is working on isn\'t lost'); const both = merge(w, B([{ id: 'a', n: 1 }, 'b', 'c', 't']), B([{ id: 'a', n: 2 }, 'b', 'c', 't'], { pace: 'fast', font: 'fell' })); assert.equal(both.board.scenes[0].n, 1); assert.equal(both.board.pace, 'fast'); assert.equal(both.board.font, 'fell'); assert.deepEqual(both.changed, ['a']); assert.equal(merge(w, w, B(['a', 'b', 'c', 't'], { font: 'fell' })).board.font, 'fell');
});
test('ai: the connector speaks MCP, and says so plainly when nothing is shared', async (t) => {
  const o = await open(t), p = spawn(process.execPath, [CLI, 'connect'], { env: { ...process.env, DM_DATA: o.out }, stdio: ['pipe', 'pipe', 'inherit'] }); t.after(() => p.kill()); let text = ''; const waits = []; p.stdout.on('data', (d) => { text += d; for (const w of waits) w(); });
  const got = (id) => new Promise((ok) => { const look = () => { const m = text.split('\n').slice(0, -1).map((l) => JSON.parse(l)).find((x) => x.id === id); if (m) ok(m); }; waits.push(look); look(); }), send = (m) => p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`), rpc = (id, method, params) => { send({ id, method, params }); return got(id); };
  const hi = await rpc(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } }); assert.equal(hi.result.protocolVersion, '2025-06-18'); assert.match(hi.result.instructions, /Players will watch this/); send({ method: 'notifications/initialized' });
  assert.deepEqual((await rpc(2, 'tools/list')).result.tools.map((x) => x.name), TOOLS.map((x) => x.name)); assert.equal((await rpc(3, 'nope')).error.code, -32601); const r = await rpc(4, 'tools/call', { name: 'read_trailer', arguments: {} }); assert.equal(JSON.parse(r.result.content[0].text).scenes[0].place, 1);
  const no = await rpc(5, 'tools/call', { name: 'remove_scene', arguments: { scene: 'title', what: 'x' } }); assert.equal(no.result.isError, true); assert.match(no.result.content[0].text, /has to stay/); p.stdin.write('garbage\n'); assert.equal((await got(null)).error.code, -32700);
  await o.post('/api/share', { on: false }); const shut = await rpc(6, 'tools/call', { name: 'read_trailer' }); assert.equal(shut.result.isError, true); assert.match(shut.result.content[0].text, /isn't sharing a trailer/); const ended = new Promise((ok) => p.on('exit', ok)); p.stdin.end(); assert.equal(await ended, 0);
});
