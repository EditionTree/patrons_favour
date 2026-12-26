// The prompt for chatbots that can't connect, and using the answer that is pasted back.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { TOOLS } from '../engine/ai.mjs';
import { changesIn } from '../engine/chatbot.mjs';
import { studio } from '../engine/studio.mjs';

const VAULT = fileURLToPath(new URL('../examples/vault', import.meta.url));
const call = (url, p, body, cookie = '') => new Promise((ok, bad) => { const q = http.request(new URL(p, url), { method: body === undefined ? 'GET' : 'POST', headers: { cookie, ...(body === undefined ? {} : { 'content-type': 'application/json' }) } }, (r) => { let t = ''; r.on('data', (d) => t += d); r.on('end', () => { let json; try { json = JSON.parse(t); } catch { /* not JSON */ } ok({ status: r.statusCode, headers: r.headers, json }); }); }); q.on('error', bad); q.end(body === undefined ? undefined : JSON.stringify(body)); });
async function open(t) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-')); t.after(() => fs.rmSync(out, { recursive: true, force: true })); const s = studio({ out }), url = await s.listen(); t.after(() => s.stop()); const u = new URL(url), cookie = (await call(url, u.pathname + u.search)).headers['set-cookie'][0].split(';')[0], post = (p, b) => call(url, `/api/${p}`, b, cookie);
  const made = (await post('new', { vault: VAULT, note: path.join(VAULT, 'Sessions/Session 12.md'), pace: 'steady', voice: 'none' })).json; assert.ok(made.board, JSON.stringify(made));
  return { post, made, disk: () => JSON.parse(fs.readFileSync(path.join(made.folder, 'trailer.json'), 'utf8')), prompt: async (b = {}) => (await post('prompt', b)).json, paste: async (changes) => (await post('paste', { text: typeof changes === 'string' ? changes : `Sure!\n\`\`\`json\n${JSON.stringify({ changes }, null, 2)}\n\`\`\`` })).json };
}
const one = { do: 'move_scene', scene: 'a', to: 1, what: 'Moved it' };

test('chatbot: the prompt says everything needed, and nothing held back', async (t) => {
  const o = await open(t), { text } = await o.prompt({ ask: 'Make the ending\nmore tense' }); assert.match(text, /## What I want\nMake the ending more tense/); for (const s of o.disk().scenes) assert.ok(text.includes(`"id": "${s.id}"`)); for (const n of ['change_scene', 'add_scene', 'draw_effect', 'change_style']) assert.ok(text.includes(`### ${n}`));
  assert.ok(!/look_at_scene|read_trailer|read_notes|read_effect|undo_change/.test(text), 'it can\'t use those'); assert.ok(!/undefined|\[object/.test(text)); assert.ok(!text.includes('"layers"')); assert.ok(text.length < 32000, `${text.length} letters`); assert.ok(!text.includes(VAULT) && !text.includes(os.tmpdir()));
  for (const x of Object.keys(TOOLS.find((y) => y.name === 'change_scene').inputSchema.properties)) assert.ok(text.includes(`"${x}"`), x); const more = (await o.prompt({ draw: true })).text; assert.ok(more.includes('"layers"') && more.includes('An example of a drawing')); assert.match(more, /suggest how to make it stronger/);
  // Every secret name and line in the example vault, as the Studio itself works them out.
  const report = fs.readFileSync(path.join(o.made.folder, 'gm-report.md'), 'utf8'), names = [...report.matchAll(/\[\[([^\]|]+)/g)].map((m) => m[1]); for (const n of names) assert.ok(!more.includes(n), n); assert.ok(!/REDACTED|gm-report|withheld|held back/i.test(more));
});
test('chatbot: a secret name in the GM\'s own request isn\'t copied', async (t) => {
  const o = await open(t), file = path.join(o.made.folder, 'withheld.json'), { withheldList } = await import('../engine/withheld.mjs'); fs.writeFileSync(file, JSON.stringify(withheldList(['Old Marrow'])));
  const r = await o.post('prompt', { ask: 'Hint at old marrow' }); assert.equal(r.status, 400); assert.match(r.json.error, /marked secret/); const bad = await o.paste([{ do: 'change_scene', scene: o.disk().scenes[0].id, what: 'x', words: ['Old Marrow wakes.'] }]); assert.equal(bad.pasted.done.length, 0); assert.ok(!/secret/i.test(bad.pasted.reply)); assert.ok(!JSON.stringify(o.disk()).includes('Marrow'));
});
test('chatbot: an answer is used, one change at a time, and each can be undone', async (t) => {
  const o = await open(t), was = o.disk(), id = was.scenes[1].id;
  const r = await o.paste([{ do: 'add_scene', new_id: 'hush', what: 'Added a hush', words: ['Then, nothing.'], look: 'dark' }, { do: 'draw_effect', scene: 'hush', ready: 'rune', what: 'Lit a rune' }, { do: 'change_scene', scene: id, what: 'Tightened it', words: ['Too late.'] }, { do: 'change_scene', scene: 'nowhere', what: 'Lost one', words: ['x'] }, { do: 'change_scene', scene: id, words: ['Far too late.'] }, { do: 'read_notes' }, 'junk']);
  assert.deepEqual(r.pasted.done.map((c) => c.what), ['Added a hush', 'Lit a rune', 'Tightened it', 'Change a scene']); assert.equal(r.pasted.refused.length, 3); assert.match(r.pasted.reply, /1\. Lost one: There is no scene "nowhere"/); assert.match(r.pasted.reply, /"do" must be one of/);
  const now = o.disk(); assert.equal(now.scenes[0].captions[0].text, 'Then, nothing.'); assert.deepEqual(now.scenes[0].drawings, [{ ready: 'rune' }]); assert.equal(now.scenes.find((s) => s.id === id).captions[0].text, 'Far too late.'); assert.equal(r.ai.on, false, 'nothing is shared with a connected AI'); assert.equal(r.ai.changes.length, 4);
  for (const c of [...r.pasted.done].reverse()) assert.equal((await o.post('takeback', { id: c.id })).status, 200); assert.deepEqual(o.disk().scenes.map((s) => s.captions?.[0]?.text), was.scenes.map((s) => s.captions?.[0]?.text));
});
test('chatbot: answers are read the way people paste them', () => {
  const j = JSON.stringify({ changes: [one] }), same = (t) => assert.deepEqual(changesIn(t), [one], t); same(j); same(`Here:\n\`\`\`json\n${j}\n\`\`\`\nHope it {helps}!`); same('json\nCopy code\n' + j); same(`{"changes": [${JSON.stringify(one)},],}`); same(j.replace(/"/g, (_, i) => i % 2 ? '“' : '”')); same(j.replace(/:/g, ':\u00a0'));
  assert.equal(changesIn('{ “changes”: [{ “do”: “x”, “words”: [“She said "run".”, “It’s here”] }] }')[0].words.join('|'), 'She said "run".|It’s here'); assert.equal(changesIn('{"changes":[{"what":"two\nlines \\_ok\\_ \\"hi\\" } ]"}]}')[0].what, 'two\nlines _ok_ "hi" } ]');
  for (const [t, why] of [['', /Paste the chatbot/], ['What tone would you like?', /no changes in that/], [j.slice(0, -4), /partway/], [`${j}\n${j}`, /more than one set/], ['{"changes": "all"}', /can read/], ['{"changes": [nope]}', /can read/], ['{"changes": []}', /empty list/], [JSON.stringify({ changes: Array(31).fill(one) }), /at most 30/]]) assert.throws(() => changesIn(t), why, t);
});
test('chatbot: pasting the whole conversation uses the answer, not the example', async (t) => {
  const o = await open(t), { text } = await o.prompt(); assert.throws(() => changesIn(text), /That's the prompt itself/); assert.deepEqual(changesIn(`${text}\n\n${JSON.stringify({ changes: [one] })}`), [one]); assert.match((await o.paste(text)).error, /prompt itself/);
});
test('chatbot: a huge or hostile answer is turned down quickly', () => {
  const t = Date.now(); assert.throws(() => changesIn('{"changes":['.repeat(30000)), /partway/); assert.throws(() => changesIn('{"changes":[]}'.repeat(28000)), /more than one/); assert.throws(() => changesIn(`{"changes":[${'['.repeat(300000)}`), /partway/); assert.ok(Date.now() - t < 3000, `${Date.now() - t} ms`);
  assert.equal(changesIn('{"changes":[{"what":"{\\"changes\\": []}"}]}').length, 1, 'words that look like changes are only words');
});
