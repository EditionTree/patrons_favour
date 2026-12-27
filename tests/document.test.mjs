// Opening Word and text files for a story. The Word files are made here, one part at a time.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { crc32, deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { openDocument } from '../engine/document.mjs';
import { studio } from '../engine/studio.mjs';

const pic = (n) => fs.readFileSync(fileURLToPath(new URL(`../examples/vault/Images/${n}.jpg`, import.meta.url))), JPG = pic('bellkeeper'), MAP = pic('saltmere-map');
function zip(files) {
  const parts = [], list = []; let at = 0;
  for (const [name, data] of Object.entries(files)) { const b = Buffer.from(data), z = deflateRawSync(b), n = Buffer.from(name), h = Buffer.alloc(30), c = Buffer.alloc(46); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(crc32(b), 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(b.length, 22); h.writeUInt16LE(n.length, 26); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(b.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42); parts.push(h, n, z); list.push(c, n); at += 30 + n.length + z.length; }
  const dir = Buffer.concat(list), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(list.length / 2, 8); e.writeUInt16LE(list.length / 2, 10); e.writeUInt32LE(dir.length, 12); e.writeUInt32LE(at, 16); return Buffer.concat([...parts, dir, e]);
}
const STYLES = '<w:styles xmlns:w="w"><w:style w:styleId="berschrift1"><w:name w:val="heading 1"/></w:style><w:style w:styleId="Mine"><w:name w:val="My heading"/><w:basedOn w:val="H2"/></w:style><w:style w:styleId="H2"><w:name w:val="heading 2"/></w:style><w:style w:styleId="T"><w:name w:val="Title"/></w:style><w:style w:styleId="LP"><w:name w:val="List Bullet"/><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:style><w:style w:styleId="Loop"><w:name w:val="Loop"/><w:basedOn w:val="Loop"/></w:style></w:styles>';
const word = (body, more = {}) => zip({ 'word/document.xml': `<?xml version="1.0"?><w:document xmlns:w="w"><w:body>${body}</w:body></w:document>`, 'word/styles.xml': STYLES, 'word/_rels/document.xml.rels': '<Relationships><Relationship Id="a" Target="media/a.jpeg"/><Relationship Id="b" Target="/word/media/b.jpg"/><Relationship Id="c" Target="media/c.emf"/><Relationship Id="far" TargetMode="External" Target="http://example.com/x.png"/><Relationship Id="up" Target="../../../../etc/passwd"/></Relationships>', 'word/media/a.jpeg': JPG, 'word/media/b.jpg': MAP, 'word/media/c.emf': 'x', ...more });
const r = (t, how = '') => `<w:r>${how && `<w:rPr>${how}</w:rPr>`}<w:t xml:space="preserve">${t}</w:t></w:r>`, p = (t, style = '') => `<w:p>${style && `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>`}${t.startsWith('<') ? t : r(t)}</w:p>`, shot = (id) => `<w:r><w:drawing><a:blip r:embed="${id}"/></w:drawing></w:r>`;
const open = (body, more) => openDocument('My_story.docx', word(body, more));

test('document: Word headings, lists, tables, breaks and letters come through', () => {
  const d = open(p('The Drowned Bell', 'T') + p('Eins', 'berschrift1') + p(r('Fish &amp; ') + r('chips &#x2014; caf\u00e9 &lt;b&gt;')) + p('Part', 'Mine') + p('One', 'LP') + p('Two', 'LP') + p('<w:r><w:t>Horn</w:t><w:br/><w:t>bone</w:t></w:r>') + p(r('Loud', '<w:b/>'), 'Loop') + `<w:tbl><w:tr><w:tc>${p('A')}</w:tc><w:tc>${p('B')}${p('C')}</w:tc></w:tr></w:tbl>` + p('') + p('End.'));
  assert.equal(d.title, 'The Drowned Bell'); assert.equal(d.text, '# The Drowned Bell\n\n# Eins\n\nFish & chips — café <b>\n\n## Part\n\n- One\n- Two\n\nHorn\nbone\n\n**Loud**\n\nA – B C\n\nEnd.'); assert.deepEqual(d.told, []); assert.equal(open(p('Hi')).title, 'My story');
});
test('document: deleted words, hidden text and comments are left out', () => {
  const X = 'ZXSECRET', d = open(p('Kept.') + p(`<w:del><w:r><w:delText>${X}1</w:delText></w:r></w:del>${r('New.')}<w:moveFrom>${r(`${X}2`)}</w:moveFrom>`) + p(r(`${X}3`, '<w:vanish/>') + r('Shown.', '<w:vanish w:val="0"/>')) + p(`<mc:AlternateContent><mc:Choice><w:txbxContent>${p('In a box.')}</w:txbxContent></mc:Choice><mc:Fallback><w:txbxContent>${p('In a box.')}</w:txbxContent></mc:Fallback></mc:AlternateContent>`), { 'word/comments.xml': `<w:comments>${X}4</w:comments>`, 'word/footnotes.xml': `<w:footnotes>${X}5</w:footnotes>` });
  assert.ok(!JSON.stringify(d).includes(X), d.text); assert.deepEqual(d.text.split('\n\n'), ['Kept.', 'New.', 'Shown.', 'In a box.']); assert.match(d.told.join(), /Hidden text/); assert.throws(() => open(p(r('x', '<w:vanish/>'))), /hidden text/);
});
test('document: a picture that is only in a hidden part never comes in', () => {
  let d = open(p('Open.') + p(shot('a')) + p('GM Only', 'H2') + p(shot('b')) + p('He did it.')); assert.deepEqual(d.pictures.map((x) => x.bytes.equals(JPG)), [true]); assert.match(d.told.join(), /A picture in a GM Only part was left out/); assert.ok(!/[\uE000-\uF8FF]/.test(d.text));
  for (const [open1, close] of [[p(r('GM Notes', '<w:b/>')), ''], [p('GM only'), ''], [p('%% '), p(' %%')], [`<w:tbl><w:tr><w:tc>${p('DM Notes', 'H2')}`, '</w:tc></w:tr></w:tbl>'], ['<w:p><w:r><w:t>&lt;!-- x</w:t></w:r></w:p>', '']]) assert.deepEqual(open(p('Open.') + open1 + p(shot('b')) + close).pictures, [], open1);
  d = open(p(shot('a')) + p('GM Only', 'H2') + p(shot('a')) + p('After', 'H2') + p(shot('b'))); assert.equal(d.pictures.length, 2, 'one that is also in the open may be used'); d = open(p('x') + p(shot('far')) + p(shot('up')) + p(shot('c')) + p('\uE0000\uE001')); assert.deepEqual(d.pictures, []); assert.match(d.told.join(), /couldn't be used/);
});
test('document: damaged, hostile and wrong files are refused in plain words', () => {
  const no = (name, b, why) => assert.throws(() => openDocument(name, Buffer.from(b)), (e) => e.constructor.name === 'CantOpen' && why.test(e.message), name), good = word(p('Hi'));
  no('x.docx', 'hello', /can't be read/); no('x.docx', good.subarray(0, good.length - 60), /can't be read/); no('x.docx', zip({ 'a.txt': 'x' }), /isn't a Word document/); no('x.docx', word('', { 'word/document.xml': '<!DOCTYPE x [<!ENTITY a "aaaa">]><w:document><w:body><w:p><w:r><w:t>&a;</w:t></w:r></w:p></w:body></w:document>' }), /can't be read/);
  no('x.docx', word('', { 'word/document.xml': Buffer.alloc(80e6, 32) }), /can't be read/); no('x.docx', word('<w:sdt>'.repeat(5000)), /can't be read/); no('x.docx', word(''), /no writing/); no('x.doc', Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(9)]), /older kind/); no('x.docx', Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(9)]), /password/);
  no('x.pdf', '%PDF-1.7', /PDFs/); no('x.odt', 'x', /Use a Word/); no('x.txt', [1, 0, 2, 0, 0, 5, 0], /isn't writing/); no('x.txt', 'a'.repeat(400001), /too long/); no('x.txt', ' \n', /no writing/);
  for (let i = 0, s = 7; i < 300; i++) { const b = Buffer.from(good); for (let k = 0; k < 4; k++) { s = (s * 1103515245 + 12345) & 0x7fffffff; b[s % b.length] = s >> 8; } try { openDocument('x.docx', b); } catch (e) { assert.equal(e.constructor.name, 'CantOpen', e.stack); } }
});
test('document: text in any common encoding, and Markdown from Obsidian', () => {
  const t = 'Zoë’s café', of = (b, n = 'My tale.txt') => openDocument(n, b); for (const b of [Buffer.from(t), Buffer.from('\uFEFF' + t), Buffer.from('\uFEFF' + t, 'utf16le'), Buffer.from('\uFEFF' + t, 'utf16le').swap16(), Buffer.from('5a6feb927320636166e9', 'hex')]) assert.equal(of(b).text, t); assert.equal(of(Buffer.from('a\r\nb')).text, 'a\nb'); assert.equal(of(Buffer.from('a')).title, 'My tale');
  const md = of(Buffer.from('---\ntitle: The Bell\nsecret: false\n---\n# Hi\n\n![[gm.jpg]] Rain ![x](y.png)'), 'n.md'); assert.deepEqual([md.title, md.text.replace(/ +/g, ' ')], ['The Bell', '# Hi\n\n Rain']);
  for (const s of ['---\nsecret: true\n---\nx', '---\nsecret:\n---\nx', 'x\nsecret:: true']) assert.throws(() => of(Buffer.from(s), 'n.md'), /marked secret/); assert.throws(() => of(Buffer.from('---\nsecret true\n---\nx'), 'n.md'), /can't tell/);
});
test('document: opened in the app, its words are kept and nothing is picked', async (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-')); t.after(() => fs.rmSync(out, { recursive: true, force: true })); const s = studio({ out }), url = await s.listen(); t.after(() => s.stop()); const base = new URL(url).origin, cookie = (await fetch(url, { redirect: 'manual' })).headers.get('set-cookie').split(';')[0];
  const post = async (name, body, type) => (await fetch(`${base}/api/${name}`, { method: 'POST', headers: { cookie, 'content-type': type ?? 'application/json' }, body: type ? body : JSON.stringify(body) })).json();
  const raw = (n, b, id = '') => post(`storyfile?name=${encodeURIComponent(n)}&id=${id}`, b, 'application/octet-stream'); assert.match((await raw('../../x.pdf', 'x')).error, /PDFs/); assert.ok(!fs.existsSync(path.join(out, 'Stories')), 'a file that can\'t be opened leaves nothing behind'); assert.ok((await raw('a.txt', 'x', '../../..')).error);
  const f = await raw('Bell.docx', word(p('A bell rings.') + p(shot('a')) + p('GM Only', 'H2') + p('He did it.') + p(shot('b')))); assert.equal(f.pictures.length, 1); const w = await post('story', { id: f.id, story: { title: f.title, text: f.text, pictures: f.pictures } }), seen = await post('players', { vault: w.vault, note: w.note.path }), page = seen.pages[0];
  assert.equal(page.pictures.length, 1); assert.ok(!page.pictures[0].picked && !page.blocks.some((b) => b.parts?.some((x) => x.picked))); assert.ok(!/He did it/.test(JSON.stringify(seen))); assert.match(JSON.stringify(seen), /A bell rings/);
});
