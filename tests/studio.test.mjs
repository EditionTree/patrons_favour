import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { create, restyle, suggest } from '../engine/new.mjs';
import { hasFfmpeg } from '../engine/ffmpeg.mjs';
import { isSpoken, spokenFile, toSpeak } from '../engine/narrator.mjs';
import { score } from '../engine/score.mjs';
import { check, ENGINE, prepare } from '../engine/storyboard.mjs';
import { studio } from '../engine/studio.mjs';
import { FLOWS, FREE, loudness, FONTS, moodFor, PACES, STYLES, TRACKS, VOICES } from '../engine/styles.js';
import { isLabel, readAt, timed } from '../engine/timing.js';

const VAULT = fileURLToPath(new URL('../examples/vault', import.meta.url)), tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const SECRET = fs.readdirSync(VAULT, { recursive: true }).filter((f) => f.endsWith('.md')).flatMap((f) => { const t = fs.readFileSync(path.join(VAULT, f), 'utf8'); return [...t.matchAll(/%%([\s\S]*?)%%/g)].map((m) => m[1]).concat([...t.matchAll(/^## GM Only\n([\s\S]*?)(?=^## |(?![\s\S]))/gm)].map((m) => m[1])); }).flatMap((t) => t.split(/[\n.!?]+/)).map((t) => t.replace(/[*_[\]!>#-]/g, '').trim()).filter((t) => t.length > 18);

test('every style has its music, fonts and sounds, and every track is credited', () => {
  const music = fs.readFileSync(path.join(ENGINE, 'music/README.md'), 'utf8'), css = fs.readFileSync(path.join(ENGINE, 'page.html'), 'utf8');
  for (const [id, s] of Object.entries(STYLES)) { for (const t of s.tracks) { assert.ok(fs.existsSync(path.join(ENGINE, `music/${t}.mp3`)), t); assert.ok(music.includes(TRACKS[t]), `${t} is not credited`); } const f = FONTS[s.font]; assert.ok(css.includes(`font-family:${f.body};`) && css.includes(`font-family:${f.caps};`), id); }
  for (const m of css.matchAll(/url\(\/engine\/([^)]+)\)/g)) assert.ok(fs.existsSync(path.join(ENGINE, m[1])), m[1]);
});
test('no mood, pace or length lets a secret through, and every draft passes its own check', (t) => {
  assert.ok(SECRET.length > 5); const out = tmp(t);
  for (const mood of Object.keys(STYLES)) for (const pace of Object.keys(PACES)) for (const note of ['Campaign.md', 'Sessions/Session 12.md']) {
    const r = create(path.join(VAULT, note), { vault: VAULT, out: path.join(out, `${mood}-${pace}-${path.basename(note)}`), mood, pace, length: 60, voice: 'none' }), text = fs.readFileSync(r.file, 'utf8');
    for (const s of SECRET) assert.ok(!text.includes(s), `${mood} ${pace} leaked: ${s}`); assert.ok(!text.includes('[REDACTED]')); assert.deepEqual(r.errors, []); assert.deepEqual(r.warnings.filter((w) => /read it/.test(w)), []);
    assert.ok(r.board.scenes.at(-1).credit.includes(TRACKS[STYLES[mood].tracks[0]]));
  }
});
test('faster paces are quicker, and lengths are kept to', (t) => {
  const out = tmp(t); let n = 0; const time = (pace, length) => create(path.join(VAULT, 'Campaign.md'), { vault: VAULT, out: path.join(out, String(n++)), mood: 'epic', pace, length }).project.seconds;
  assert.ok(time('fast') < time('steady') && time('steady') < time('slow')); for (const [pace, length] of [['fast', 30], ['steady', 30], ['steady', 60], ['slow', 60], ['slow', 90]]) { const s = time(pace, length); assert.ok(s <= length * 1.08 + .1 && s > length * .85, `${pace} ${length}: ${s}`); }
  assert.throws(() => time('fast', 5), /15 to 300/);
});
test('a note suggests its own mood and pace', () => {
  assert.equal(moodFor('gothic horror'), 'dread'); assert.equal(moodFor('high adventure'), 'epic'); assert.equal(moodFor('light and silly'), 'whimsical'); assert.equal(moodFor('mournful'), 'sombre'); assert.equal(moodFor(''), 'mysterious');
  assert.deepEqual(suggest({ type: 'campaign', tone: 'epic' }), { template: 'promo', mood: 'epic', pace: 'fast', length: 60, voice: 'none' });
});
test('a scene grows to fit a recording, and words stay up long enough to read', () => {
  const s = { id: 'a', effect: 'mist', captions: [{ text: 'One two three four five.', voice: 'voice/x.wav' }, { text: 'Six.' }] };
  for (const pace of Object.keys(PACES)) { const a = timed(s, pace), b = timed(s, pace, (c) => c.voice ? 9 : 0); assert.ok(b.seconds > a.seconds + 3); assert.ok(b.captions[1].at >= b.captions[0].at + 9); assert.ok(a.captions[0].until - a.captions[0].at >= 1.9); assert.deepEqual(timed(a, pace), a, 'timing twice changes nothing'); }
});
test('eyes have time to open, and the still shows them open', () => {
  for (const pace of Object.keys(PACES)) for (const text of ['Hush.', 'Nobody told the children what the scratching under the floorboards really was.']) { const s = timed({ id: 'a', effect: 'eyes', captions: [{ text }] }, pace), at = readAt(s); assert.ok(s.seconds >= 4.5); assert.ok(at > s.seconds * .5 + 1 && at < s.seconds - 1.05, `${pace} ${at} of ${s.seconds}`); assert.deepEqual(timed(s, pace), s); }
});
/** Where each piece of music is, in seconds from the start: [file, from, to, m]. */
const laid = (b) => { const at = {}; let t = 0; for (const s of b.scenes) { at[s.id] = t; t += s.seconds; } return b.music.map((m) => [m.file.slice(8), at[m.scene] + m.at, at[m.scene] + m.at + m.seconds, m]); };
const music = (seconds, o = {}) => laid(score({ style: 'epic', turn: 'c', scenes: ['a', 'b', 'c', 'd'].map((id) => ({ id, effect: 'mist', seconds })), ...o }));
test('one track plays all the way through unless the GM chooses otherwise', () => {
  assert.deepEqual(music(15).map((x) => x.slice(0, 3)), [['crusade', 0, 60]]); assert.deepEqual(music(15, { flow: 'second' }).map((x) => x.slice(0, 3)), [['five-armies', 0, 60]]); assert.deepEqual(music(30).map((x) => x.slice(0, 3)), [['crusade', 0, 120]], 'nothing restarts inside two minutes');
  for (const f of ['blend', 'cut']) assert.deepEqual(music(15, { flow: f }).map((x) => x[0]), ['crusade', 'five-armies']); assert.equal(music(15, { flow: 'cut' })[1][1], 30, 'a sudden change lands on the turn');
  const [a, b] = music(15, { flow: 'blend' }); assert.deepEqual([a[2], b[1]], [34, 26]); assert.ok(a[3].crossOut && b[3].crossIn); assert.deepEqual([music(15, { ends: 'long' })[0][3].fadeIn, music(15, { ends: 'none' })[0][3].fadeOut], [5, 0]);
});
test('music never stops or dips, in any mood, length or arrangement, and your own is left alone', () => {
  for (const style of Object.keys(STYLES)) for (const flow of Object.keys(FLOWS)) for (const seconds of [1, 4, 15, 34.6, 36, 90]) {
    const all = music(seconds, { style, flow }), total = seconds * 4, name = `${style} ${flow} ${total}`; for (const [, , , m] of all) assert.ok(m.seconds + (m.from ?? 0) <= 138.01, name);
    for (let t = 2; t < total - 3.1; t += .25) { const power = all.reduce((n, [, a, b, m]) => n + (t >= a && t < b ? loudness(m, t - a, b - a) ** 2 : 0), 0); assert.ok(power > .9 && power < 2.1, `${name}: ${power.toFixed(2)} at ${t}`); }
    assert.equal(all[0][1], 0); assert.ok(Math.abs(all.at(-1)[2] - total) < .05, name);
  }
  const own = { flow: 'cut', scenes: [{ id: 'a', effect: 'mist', seconds: 9 }], music: [{ file: 'mine.mp3' }] }; assert.deepEqual(score(own).music, [{ file: 'mine.mp3' }]);
});
test('your own music plays from where you say, comes round again if it is short, and is credited only as you ask', () => {
  const file = 'music/mine-0a1b2c.mp3', mine = (tune, seconds = 15, o = {}) => score({ style: 'epic', flow: 'own', tune: { file, label: 'Mine', level: -3, gain: 2, from: 0, ...tune }, scenes: [...['a', 'b', 'c'].map((id) => ({ id, effect: 'mist', seconds })), { id: 't', effect: 'title', title: 'T', seconds }], ...o });
  const one = mine({ seconds: 200, from: 30 }); assert.deepEqual(one.music.map((m) => [m.file, m.from, m.seconds, m.gain]), [[file, 30, 60, -1]]); assert.equal(one.scenes[3].credit, undefined); assert.deepEqual(score(structuredClone(one)), one, 'laying it twice changes nothing');
  for (const [seconds, from] of [[5, 0], [12, 6], [20, 0], [40, 30], [61, 1]]) { const b = mine({ seconds, from }), all = laid(b); assert.ok(b.music.every((m) => (m.from ?? 0) === from && from + m.seconds <= seconds + .01)); for (let t = 2; t < 56.9; t += .25) { const power = all.reduce((n, [, a, z, m]) => n + (t >= a && t < z ? loudness(m, t - a, z - a) ** 2 : 0), 0); assert.ok(power > .9 && power < 2.1, `${seconds} from ${from}: ${power.toFixed(2)} at ${t}`); } assert.ok(Math.abs(all.at(-1)[2] - 60) < .1); }
  const b = mine({ seconds: 99, credit: '“Night Road” by A. Composer' }); assert.equal(b.scenes[3].credit, 'Music: “Night Road” by A. Composer'); delete b.tune.credit; score(b); assert.equal(b.scenes[3].credit, undefined); b.tune.credit = 'X'; score(b); b.flow = 'free'; score(b); assert.equal(b.scenes[3].credit, undefined); assert.equal(b.music[0].file, 'bundled:banners-at-dawn'); b.flow = 'opening'; score(b); assert.match(b.scenes[3].credit, /Kevin MacLeod/); b.flow = 'own'; delete b.tune.credit; score(b); assert.equal(b.scenes[3].credit, undefined, 'nobody is credited for music that isn\'t playing');
});
test('music that needs no credit is there for every mood, and leaves none behind', () => {
  for (const [id, s] of Object.entries(STYLES)) {
    assert.ok(FREE[s.free], id); assert.ok(fs.existsSync(path.join(ENGINE, `music/${s.free}.mp3`))); const b = score({ style: id, scenes: [{ id: 'a', effect: 'mist', seconds: 60 }, { id: 't', effect: 'title', title: 'T', seconds: 8 }] }); assert.match(b.scenes[1].credit, /Kevin MacLeod/);
    score(Object.assign(b, { flow: 'free' })); assert.equal(b.scenes[1].credit, undefined); assert.deepEqual([...new Set(b.music.map((m) => m.file))], [`bundled:${s.free}`]); assert.deepEqual(check(prepare(b, ENGINE)).errors, []); score(Object.assign(b, { flow: 'opening' })); assert.match(b.scenes[1].credit, /Kevin MacLeod/);
  }
  const own = score({ flow: 'free', style: 'epic', scenes: [{ id: 't', effect: 'title', title: 'T', seconds: 8, credit: 'Art by a friend' }] }); assert.equal(own.scenes[0].credit, 'Art by a friend');
});
test('every computer voice has a sample to hear', () => { for (const [id, v] of Object.entries(VOICES)) assert.equal(fs.existsSync(path.join(ENGINE, `samples/${id}.mp3`)), Boolean(v.spec), id); });
test('changing mood swaps its sounds but keeps the GM\'s own', () => {
  const b = { style: 'mysterious', scenes: [{ id: 'a', effect: 'mist', tint: [1, 1, 1], seconds: 5, sounds: [{ name: 'drone', at: 0 }, { name: 'page-turn', at: 1 }] }, { id: 't', effect: 'title', title: 'T', seconds: 8, sounds: [{ name: 'boom', at: 0 }] }] }; restyle(b, 'whimsical');
  assert.deepEqual(b.scenes[0].sounds.map((s) => s.name), ['page-turn']); assert.deepEqual(b.scenes[1].sounds.map((s) => s.name), ['whoosh-by']); assert.deepEqual(b.scenes[0].tint, STYLES.whimsical.tints[0]);
});
test('the computer never reads over the GM\'s own recording, or reads out a name label', () => {
  const b = { voice: 'deep', pace: 'slow', scenes: [{ captions: [{ text: 'A' }, { text: 'B', voice: 'voice/mine-1.webm' }, { text: 'Name', silent: true, caps: true }] }] }; assert.deepEqual(toSpeak(b).map((c) => c.text), ['A']); assert.ok(isLabel(b.scenes[0].captions[2]));
  const f = spokenFile({ text: 'A' }, b); assert.ok(isSpoken(f)); assert.notEqual(f, spokenFile({ text: 'A.' }, b)); assert.notEqual(f, spokenFile({ text: 'A' }, { ...b, voice: 'soft' })); assert.deepEqual(toSpeak({ ...b, voice: 'none' }), []);
});

// Raw requests, because fetch won't send a false Host or Origin.
const ask = (base, p, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, bad) => { const u = new URL(base), q = http.request({ host: '127.0.0.1', port: u.port, path: p, method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers } }, (r) => { const d = []; r.on('data', (x) => d.push(x)); r.on('end', () => { const text = Buffer.concat(d).toString(); let json; try { json = JSON.parse(text); } catch { /* not JSON */ } ok({ status: r.statusCode, headers: r.headers, text, json }); }); }); q.on('error', bad); q.end(body ? JSON.stringify(body) : undefined); });
async function open(t) { const out = tmp(t), s = studio({ out }), url = await s.listen(); t.after(() => s.stop()); const u = new URL(url), first = await ask(url, u.pathname + u.search), cookie = first.headers['set-cookie'][0].split(';')[0]; return { out, url, first, get: (p, h) => ask(url, p, { headers: { cookie, ...h } }), post: (p, body, h) => ask(url, p, { method: 'POST', body, headers: { cookie, ...h } }) }; }

test('only the browser that was given the link gets in', async (t) => {
  const { url, first, get, post } = await open(t); assert.equal(first.status, 302); assert.match(first.headers['set-cookie'][0], /HttpOnly; SameSite=Strict/);
  for (const p of ['/', '/api/start', '/engine/studio/studio.js', '/?key=wrong']) assert.equal((await ask(url, p)).status, 403, p); assert.equal((await get('/api/start')).status, 200);
  assert.equal((await get('/api/start', { host: 'evil.example' })).status, 403); assert.equal((await get('/api/start', { origin: 'https://evil.example' })).status, 403); assert.equal((await post('/api/stop', {}, { origin: 'null' })).status, 403);
});
test('the Studio makes, edits and saves a trailer, and serves nothing else', async (t) => {
  const { out, get, post } = await open(t), before = fs.readdirSync(VAULT, { recursive: true }).join(); assert.equal((await get('/storyboard.json')).status, 409);
  const { notes } = (await get(`/api/notes?vault=${encodeURIComponent(VAULT)}`)).json; assert.equal(notes[0].type, 'campaign'); assert.equal((await get(`/api/notes?vault=${encodeURIComponent(out)}`)).status, 400);
  assert.equal((await post('/api/new', { vault: VAULT, note: path.join(VAULT, '../../README.md') })).status, 400);
  const made = (await post('/api/new', { vault: VAULT, note: notes[0].path, mood: 'epic', pace: 'fast', length: 30, voice: 'none' })).json; assert.deepEqual(made.errors, []); assert.ok(made.folder.startsWith(out)); const file = path.join(made.folder, 'trailer.json'), disk = () => JSON.parse(fs.readFileSync(file));
  const b = made.board; b.scenes[0].captions[0].text = 'New words that are quite a lot longer than the ones that were here before them.'; const had = b.scenes[0].seconds, saved = (await post('/api/save', { board: b, changed: [b.scenes[0].id] })).json; assert.ok(saved.board.scenes[0].seconds > had); assert.deepEqual(disk(), saved.board);
  assert.equal((await post('/api/save', { board: { scenes: [{ id: 'x', effect: 'constructor' }] } })).status, 400); assert.deepEqual(disk(), saved.board);
  const looked = (await post('/api/look', { style: 'dread', pace: 'slow' })).json; assert.equal(disk().style, 'dread'); assert.ok(looked.seconds > saved.seconds); assert.equal((await post('/api/look', { style: 'toString' })).status, 400);
  for (const p of ['/project/gm-report.md', '/project/withheld.json', '/project/images/../gm-report.md', '/project/images/..%2fgm-report.md', '/project/images/..%5cgm-report.md', '/engine/../CLAUDE.md', '/engine/..%2f..%2fREADME.md']) assert.equal((await get(p)).status, 404, p);
  assert.equal((await post('/api/voice?scene=nope&line=0', {})).status, 400); assert.equal((await post('/api/open', { id: '../..' })).status, 404); assert.equal((await get('/api/constructor')).status, 404);
  const again = (await post('/api/new', { vault: VAULT, note: notes[0].path })).json; assert.notEqual(again.folder, made.folder, 'an earlier trailer is never overwritten'); assert.equal(fs.readdirSync(VAULT, { recursive: true }).join(), before, 'the vault is untouched');
});
test('the page for choosing what players see gives only what the filter allows, and remembers the choice', async (t) => {
  const vault = tmp(t); for (const [n, x] of Object.entries({ '.obsidian/app.json': '{}', 'Session 1.md': '---\ntype: session\n---\nBells rang. The duke lies.\n\n## GM Only\nZXSECRET', 'Mara.md': '---\ntype: npc\nsecret: true\n---\nOne glove. She lies.' })) { fs.mkdirSync(path.dirname(path.join(vault, n)), { recursive: true }); fs.writeFileSync(path.join(vault, n), x); } fs.copyFileSync(path.join(VAULT, 'Images/bellkeeper.jpg'), path.join(vault, 'p.jpg')); fs.writeFileSync(path.join(path.dirname(vault), 'outside.jpg'), 'x'); t.after(() => fs.rmSync(path.join(path.dirname(vault), 'outside.jpg'), { force: true }));
  const o = await open(t), { url: base, get } = o, post = (n, body) => o.post(`/api/${n}`, body), note = path.join(vault, 'Session 1.md'), q = encodeURIComponent;
  const first = await post('players', { vault, note }); assert.equal(first.status, 200, first.text); assert.ok(!first.text.includes('ZXSECRET')); assert.equal((await post('players', { vault, note: path.join(vault, 'Mara.md') })).status, 400);
  const shut = await post('players', { vault, note, shown: { notes: [{ note: 'Mara.md', unlocked: 'yes', picked: ['text|One glove.'] }] } }); assert.ok(!shut.text.includes('glove')); assert.deepEqual((await get(`/api/people?vault=${q(vault)}`)).json.notes.map((n) => n.name), ['Mara', 'Session 1']);
  assert.equal((await get(`/vault-picture?vault=${q(vault)}&file=p.jpg`)).status, 200); for (const f of ['../outside.jpg', 'Mara.md', '.obsidian/app.json', path.join(path.dirname(vault), 'outside.jpg')]) assert.equal((await get(`/vault-picture?vault=${q(vault)}&file=${q(f)}`)).status, 404, f); assert.equal((await ask(base, `/vault-picture?vault=${q(vault)}&file=p.jpg`)).status, 403);
  const shown = { main: { picked: ['text|Bells rang.', 7, 'text|ZXSECRET'] }, notes: [{ note: 'Mara.md', unlocked: true, named: false, picked: ['text|One glove.'] }], __proto__: { x: 1 } }, made = await post('new', { vault, note, shown }); assert.equal(made.status, 200, made.text); assert.match(made.text, /Bells rang/); assert.match(made.text, /One glove/); assert.ok(!/duke|lies|ZXSECRET|Mara/.test(JSON.stringify(made.json.board)));
  const again = await post('players', { vault, note }); assert.equal(again.json.again, true); assert.deepEqual(again.json.pages.flatMap((p) => p.blocks.flatMap((b) => (b.parts ?? []).filter((x) => x.picked).map((x) => x.text))).sort(), ['Bells rang.', 'One glove.']);
});
test('sounds and pictures of your own can be added, and only sounds are served as sounds', async (t) => {
  const { get, post } = await open(t), { notes } = (await get(`/api/notes?vault=${encodeURIComponent(VAULT)}`)).json, made = (await post('/api/new', { vault: VAULT, note: notes[0].path })).json;
  assert.equal(made.board.transition, STYLES[made.board.style].join); assert.deepEqual(made.sounds, []); assert.equal((await post('/api/look', { transition: 'blend' })).json.board.transition, 'blend'); assert.equal((await post('/api/look', { transition: 'wipe' })).status, 400);
  assert.equal((await get('/sfx/rain.ogg')).status, 200); for (const p of ['/sfx/../README.md', '/sfx/..%2fREADME.md', '/sfx/..%2f..%2fscripts%2fprepare_source.mjs', '/project/sounds/..%2fgm-report.md']) assert.equal((await get(p)).status, 404, p);
  const b = made.board; b.scenes[0].sounds = 'x'; assert.equal((await post('/api/save', { board: b })).status, 400); b.scenes[0].sounds = [null]; assert.equal((await post('/api/save', { board: b })).status, 400);
  b.scenes[0].sounds = [{ name: 'door', when: 'words', gain: 0 }]; b.scenes[0].props = [{ name: 'key', x: 960, y: 400, size: 380 }]; const saved = (await post('/api/save', { board: b, changed: [b.scenes[0].id] })).json; assert.deepEqual(saved.errors, []); assert.equal(saved.board.scenes[0].sounds[0].at, saved.board.scenes[0].captions[0].at);
});
/** A WAV of a steady note. */
const wav = (seconds, loud = .3) => { const n = 8000 * seconds, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 8000 * 2 * Math.PI * 220) * 32767 * loud), 44 + i * 2); return b; };
const upload = (o, p, raw, type = 'audio/wav') => new Promise((ok, bad) => { const u = new URL(o.url), q = http.request({ host: '127.0.0.1', port: u.port, path: p, method: 'POST', headers: { cookie: o.first.headers['set-cookie'][0].split(';')[0], 'content-type': type } }, (r) => { let t = ''; r.on('data', (d) => t += d); r.on('end', () => ok({ status: r.statusCode, json: JSON.parse(t) })); }); q.on('error', bad); q.end(raw); });
test('a page can still reach the Studio after it has been busy for a while', async (t) => {
  const o = await open(t); for (const post of [false, true]) { assert.equal((await o.get('/api/job')).status, 200); await new Promise((r) => setTimeout(r, 30)); for (const from = Date.now(); Date.now() - from < 6200;); await new Promise((r) => setImmediate(r)); assert.equal((post ? await o.post('/api/news', { on: false }) : await o.get('/api/job')).status, 200); }
});
test('your own music can be added, set, swapped and heard in the mix', { skip: !hasFfmpeg() && 'needs FFmpeg' }, async (t) => {
  const o = await open(t), { get, post } = o, { notes } = (await get(`/api/notes?vault=${encodeURIComponent(VAULT)}`)).json, made = (await post('/api/new', { vault: VAULT, note: notes[0].path, mood: 'epic', pace: 'fast', length: 30 })).json, was = made.board.music[0].file; assert.equal((await post('/api/look', { flow: 'own' })).status, 400);
  assert.match((await upload(o, '/api/music?name=a.wav', wav(2))).json.error, /as a sound/); assert.match((await upload(o, '/api/music?name=a.wav', wav(8, 0))).json.error, /no sound/); assert.equal((await upload(o, '/api/music?name=a.exe', wav(8), 'application/x-msdownload')).status, 400); assert.equal((await upload(o, '/api/music?name=a.wav', Buffer.from('not music'))).status, 400); assert.deepEqual(fs.readdirSync(path.join(made.folder, 'music')), [], 'what was refused is not kept');
  const quiet = (await upload(o, `/api/music?name=${encodeURIComponent('Night  Road.wav')}`, wav(20, .02))).json, b = quiet.board; assert.equal(b.flow, 'own'); assert.equal(b.tune.label, 'Night Road'); assert.ok(Math.abs(b.tune.seconds - 20) < .1); assert.ok(b.tune.level > 12, 'a quiet track is turned up'); assert.ok(b.music.length > 1 && b.music.every((m) => m.file === b.tune.file)); assert.deepEqual(quiet.errors, []); assert.equal((await get(`/project/${b.tune.file}`)).status, 200); assert.equal((await get('/project/music/..%2fgm-report.md')).status, 404);
  const { mix } = await import('../engine/mix.mjs'), { ffmpeg } = await import('../engine/ffmpeg.mjs'), f = path.join(o.out, 'mix.wav'); mix(prepare(b, made.folder), f); const x = ffmpeg(['-i', f, '-ac', '1', '-ar', '8000', '-f', 'f32le', '-']), a = new Float32Array(x.buffer.slice(x.byteOffset, x.byteOffset + x.length)); for (let s = 3; s < Math.floor(quiet.seconds) - 4; s++) assert.ok(a.subarray(s * 8000, s * 8000 + 8000).some((v) => Math.abs(v) > .02), `silent at ${s} s`);
  b.tune = { ...b.tune, from: 900, gain: 'loud', credit: ' A\nB ', seconds: 1e9, label: 7 }; const saved = (await post('/api/save', { board: b })).json.board; assert.equal(saved.tune.from, 15); assert.equal(saved.tune.gain, -12); assert.ok(saved.tune.seconds < 21); assert.equal(saved.scenes.at(-1).credit, 'Music: A B');
  for (const file of ['../gm-report.md', 'gm-report.md', 'music/mine-ff.mp3', null]) { const r = (await post('/api/save', { board: { ...structuredClone(saved), tune: { file } } })).json; assert.equal(r.board.tune, undefined); assert.equal(r.board.music[0].file, was); assert.match(r.board.scenes.at(-1).credit, /Kevin MacLeod/); }
});
test('a trailer can be renamed, copied, deleted, put back and deleted for good', async (t) => {
  const o = await open(t), { get, post, out } = o, { notes } = (await get(`/api/notes?vault=${encodeURIComponent(VAULT)}`)).json, made = (await post('/api/new', { vault: VAULT, note: notes[0].path })).json, id = path.basename(made.folder), all = (d) => fs.readdirSync(d, { recursive: true }).map(String).sort(), start = async () => (await get('/api/start')).json, text = fs.readFileSync(path.join(made.folder, 'trailer.json'), 'utf8'); fs.writeFileSync(path.join(made.folder, 'trailer.mp4'), 'x'); const had = all(made.folder);
  const { projects: [p] } = (await post('/api/rename', { id, name: '  My\n<b>best</b> one ' })).json; assert.equal(p.title, 'My <b>best</b> one'); assert.equal(fs.readFileSync(path.join(made.folder, 'trailer.json'), 'utf8'), text, 'the words players see stay the same'); assert.equal((await get('/api/project')).json.video.stale, false);
  const c = (await post('/api/copy', { id })).json, d = (await post('/api/copy', { id: c.id })).json; assert.deepEqual([c.id, d.id], [`${id}-copy`, `${id}-copy-2`]); assert.deepEqual(d.projects.map((x) => x.title).sort(), ['My <b>best</b> one', 'My <b>best</b> one (copy 2)', 'My <b>best</b> one (copy)']); assert.deepEqual(all(path.join(out, c.id)), had.filter((f) => f !== 'trailer.mp4').concat('about.json').sort());
  assert.equal((await get('/api/project')).json.folder, made.folder); await post('/api/share', { on: true }); const gone = (await post('/api/remove', { id })).json; assert.equal(gone.closed, true); assert.equal((await get('/api/project')).status, 409); assert.equal((await post('/api/save', { board: made.board })).status, 409); assert.ok(!fs.existsSync(path.join(out, 'ai.json')), 'an AI is shut out'); assert.deepEqual(gone.deleted.map((x) => x.title), ['My <b>best</b> one']); assert.equal((await start()).projects.length, 2);
  const back = (await post('/api/restore', { id: gone.id })).json; assert.equal(back.id, id); assert.deepEqual(all(made.folder), [...had, 'about.json'].sort()); assert.equal((await post('/api/rename', { id, name: ' ' })).json.projects.find((x) => x.id === id).title, made.board.scenes.at(-1).title);
  await post('/api/remove', { id: c.id }); fs.cpSync(path.join(out, d.id), path.join(out, c.id), { recursive: true }); const two = (await post('/api/remove', { id: c.id })).json; assert.deepEqual(two.deleted.map((x) => x.id).sort(), [c.id, `${c.id}-2`]);
  for (const bad of ['..', '../..', '.', '', 'Deleted trailers', null, `Deleted trailers/${c.id}`]) for (const n of ['remove', 'copy', 'rename', 'restore', 'forget']) assert.equal((await post(`/api/${n}`, { id: bad })).status, 400, `${n} ${bad}`); assert.equal((await post('/api/forget', { id })).status, 400, 'only what was deleted first can be deleted for good');
  await post('/api/forget', { id: c.id }); assert.deepEqual((await post('/api/forget', { id: `${c.id}-2` })).json.deleted, []); assert.ok(!fs.existsSync(path.join(out, 'Deleted trailers'))); assert.deepEqual((await start()).projects.map((x) => x.id).sort(), [d.id, id].sort());
});
test('a typed secret name stops the trailer being made', async (t) => {
  const { get, post } = await open(t), { notes } = (await get(`/api/notes?vault=${encodeURIComponent(VAULT)}`)).json, made = (await post('/api/new', { vault: VAULT, note: notes.find((n) => n.name === 'Session 12').path })).json, held = JSON.parse(fs.readFileSync(path.join(made.folder, 'withheld.json')));
  assert.ok(Object.keys(held).length); const name = fs.readdirSync(VAULT, { recursive: true }).filter((f) => f.endsWith('.md') && /^secret: true/m.test(fs.readFileSync(path.join(VAULT, f), 'utf8'))).map((f) => path.basename(f, '.md'))[0]; assert.ok(name);
  made.board.scenes[0].captions[0].text = `Beware of ${name}.`; const r = (await post('/api/save', { board: made.board, changed: [] })).json; assert.ok(r.errors.length, name); assert.equal((await post('/api/render', {})).status, 400);
});
test('vault setup makes a working vault, and its placeholder text can never reach a trailer', async (t) => {
  const { get, post } = await open(t), home = tmp(t), made = await post('/api/vault', { title: 'The "Ash": Road', parent: home, name: 'Ash Road' }); assert.equal(made.status, 200, made.text);
  const dir = path.join(home, 'Ash Road'); assert.equal(made.json.vault, dir); for (const f of ['Campaign Dashboard.canvas', 'Templates/NPC.md', 'Sessions', 'Campaign.md']) assert.ok(fs.existsSync(path.join(dir, f)), f);
  const { notes } = (await get(`/api/notes?vault=${encodeURIComponent(dir)}`)).json; assert.equal(notes[0].title, 'The "Ash": Road'); assert.ok((await get('/api/start')).json.vaults.includes(dir));
  const r = (await post('/api/new', { vault: dir, note: notes[0].path })).json; assert.deepEqual(r.board.scenes.map((s) => s.effect), ['title']); assert.ok(!/already know|Write it below/.test(JSON.stringify(r.board)));
});
test('vault setup never overwrites, nests a vault, or accepts a name that Windows can\'t use', async (t) => {
  const { post } = await open(t), home = tmp(t), make = (name, parent = home, title = 'T') => post('/api/vault', { title, parent, name }); fs.mkdirSync(path.join(home, 'Taken')); fs.writeFileSync(path.join(home, 'Taken/mine.md'), 'mine'); fs.writeFileSync(path.join(home, 'file'), '');
  for (const n of ['', 'Taken', 'file', '..', '../up', 'a/b', 'a\\b', 'C:x', 'con', 'NUL.txt', 'end.', '.hidden', 'x'.repeat(81)]) assert.equal((await make(n)).status, 400, n); assert.deepEqual(fs.readdirSync(home).sort(), ['Taken', 'file']); assert.deepEqual(fs.readdirSync(path.join(home, 'Taken')), ['mine.md']);
  assert.equal((await make('A', home, ' ')).status, 400); assert.equal((await make('A', '')).status, 400); assert.equal((await make('A', path.join(home, 'nowhere'))).status, 400); assert.equal((await make('Good')).status, 200); assert.equal((await make('Good')).status, 400); assert.equal((await make('Inner', path.join(home, 'Good/NPCs'))).status, 400);
});
test('adding a dashboard shows the plan first, then adds exactly that and changes nothing else', async (t) => {
  const { get, post } = await open(t), dir = tmp(t), q = `/api/plan?vault=${encodeURIComponent(dir)}`; assert.equal((await get(q)).status, 400); assert.equal((await post('/api/dashboard', { vault: dir })).status, 400); assert.deepEqual(fs.readdirSync(dir), []);
  fs.mkdirSync(path.join(dir, '.obsidian')); fs.writeFileSync(path.join(dir, 'Campaign.md'), 'my own note'); const list = () => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/')).sort();
  const plan = (await get(q)).json; assert.deepEqual(list(), ['Campaign.md'], 'the plan writes nothing'); assert.ok(plan.files.includes('Campaign Dashboard.canvas'));
  const did = (await post('/api/dashboard', { vault: dir })).json; assert.deepEqual(did.files, plan.files); assert.deepEqual(list(), ['Campaign.md', ...plan.files].sort()); assert.equal(fs.readFileSync(path.join(dir, 'Campaign.md'), 'utf8'), 'my own note'); assert.deepEqual((await get(q)).json.files, []);
});
test('the sorting page shows every note, changes only what was chosen, and undoes it', async (t) => {
  const { get, post, out } = await open(t), dir = tmp(t), q = encodeURIComponent(dir); fs.mkdirSync(path.join(dir, '.obsidian')); fs.mkdirSync(path.join(dir, 'NPCs')); fs.writeFileSync(path.join(dir, 'NPCs/Mara.md'), 'A spy.'); fs.writeFileSync(path.join(dir, 'Shopping.md'), 'Eggs');
  const r = (await get(`/api/sort?vault=${q}`)).json; assert.deepEqual(r.notes.map((n) => [n.note, n.guess]), [['Shopping.md', null], ['NPCs/Mara.md', 'npc']]); assert.equal(r.undo, null); assert.equal(r.dashboard, false); assert.equal((await get(`/api/read?vault=${q}&note=NPCs%2FMara.md`)).json.text, 'A spy.'); assert.equal((await get(`/api/read?vault=${q}&note=..%2Fx.md`)).status, 400);
  const d = (await post('/api/sort', { vault: dir, changes: [{ note: 'NPCs/Mara.md', type: 'npc' }] })).json; assert.equal(d.changed.length, 1); assert.equal(fs.readFileSync(path.join(dir, 'Shopping.md'), 'utf8'), 'Eggs'); assert.ok(path.relative(dir, d.backup).startsWith('..'), 'copies are kept outside the vault');
  assert.equal((await post('/api/unsort', { vault: dir, id: d.undo.id })).json.restored.length, 1); assert.equal(fs.readFileSync(path.join(dir, 'NPCs/Mara.md'), 'utf8'), 'A spy.'); assert.equal((await post('/api/sort', { vault: VAULT, changes: [{ note: 'Campaign.md', type: 'npc' }] })).status, 400);
});

test('the die has twenty numbers, with opposite faces adding up to 21', async () => {
  const { FACES } = await import('../engine/d20.js'); assert.deepEqual(FACES.map((f) => f.no).sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i + 1));
  for (const f of FACES) { const back = FACES.find((g) => g.n.every((x, i) => Math.abs(x + f.n[i]) < 1e-9)); assert.equal(f.no + back.no, 21); }
});
test('every picture and font the pages ask for is there', () => {
  const css = fs.readFileSync(path.join(ENGINE, 'studio/studio.css'), 'utf8'), js = fs.readFileSync(path.join(ENGINE, 'studio/studio.js'), 'utf8'), html = fs.readFileSync(path.join(ENGINE, 'studio/index.html'), 'utf8');
  const all = [...`${css}${js}${html}`.matchAll(/\/engine\/((?:studio|fonts)\/[\w.-]+\.(?:webp|png|ico|woff2|css|js))/g)].map((m) => m[1]); assert.ok(all.length > 8); for (const f of all) assert.ok(fs.existsSync(path.join(ENGINE, f)), f);
});
test('safety: a trailer folder from someone else can\'t bring a page or script with it', async (t) => {
  const out = tmp(t), s = studio({ out }), url = await s.listen(); t.after(() => s.stop()); const get = (p, cookie = '', o = {}) => new Promise((ok, bad) => http.request(new URL(p, url), { headers: { cookie, 'content-type': 'application/json' }, ...o }, (r) => { let x = ''; r.on('data', (d) => x += d); r.on('end', () => ok({ status: r.statusCode, headers: r.headers, text: x })); }).on('error', bad).end(o.body)), u = new URL(url), cookie = (await get(u.pathname + u.search)).headers['set-cookie'][0].split(';')[0];
  const made = JSON.parse((await get('/api/new', cookie, { method: 'POST', body: JSON.stringify({ vault: VAULT, note: path.join(VAULT, 'Campaign.md') }) })).text); for (const f of ['images/x.html', 'images/x.js', 'images/x.css', 'images/x.png']) fs.writeFileSync(path.join(made.folder, f), 'x');
  for (const [f, code] of [['x.html', 404], ['x.js', 404], ['x.css', 404], ['x.png', 200]]) assert.equal((await get(`/project/images/${f}`, cookie)).status, code, f);
});
test('safety: a file that is really a list of web addresses is never fetched', { skip: !hasFfmpeg() && 'needs FFmpeg' }, async (t) => {
  const dir = tmp(t), f = path.join(dir, 'song.m3u8'); let asked = 0; const s = http.createServer((q, r) => { asked++; r.end(); }); await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); t.after(() => s.close());
  fs.writeFileSync(f, `#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\nhttp://127.0.0.1:${s.address().port}/a.ts\n#EXT-X-ENDLIST\n`); const { spawn } = await import('node:child_process'), code = `import { ffmpeg } from ${JSON.stringify(new URL('../engine/ffmpeg.mjs', import.meta.url).href)}; ffmpeg(['-i', ${JSON.stringify(f)}, '-f', 'null', '-']);`;
  const end = (cmd, args) => new Promise((ok) => { const p = spawn(cmd, args, { stdio: 'ignore' }), k = setTimeout(() => p.kill(), 15000); p.on('close', (c) => { clearTimeout(k); ok(c); }); }); assert.notEqual(await end(process.execPath, ['--input-type=module', '-e', code]), 0); assert.equal(asked, 0);
});
