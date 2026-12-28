// The characters a GM has cut out of their own pictures. Each is a folder with character.json, the picture it came from, and its cut-outs.
// A trailer that uses one gets its own copies, so changing or deleting a character never breaks a trailer.
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { LONGEST_NAME, OWN_ID, wrongPeople } from './figures.js';
import { pictureSize } from './new.mjs';
import { shelf } from './shelf.mjs';

const KINDS = ['picture', 'image', 'puppet', 'small'], plain = (t) => String(t ?? '').replace(/[\s\x00-\x1f]+/g, ' ').trim().slice(0, LONGEST_NAME);
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
/** The kind of picture these bytes really are. */
const kindOf = (b) => b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : b.length > 8 && b.readUInt32BE(0) === 0x89504e47 ? 'png' : null;

export function characters(out) {
  const root = path.join(out, 'Characters'), kept = shelf(root, { main: 'character.json', deleted: 'Deleted characters', what: 'character', titleOf: (x) => x.name });
  const at = (id) => { if (!OWN_ID.test(id ?? '')) throw new Error('That character isn\'t there any more.'); const dir = kept.at(id), c = read(path.join(dir, 'character.json')); if (!c?.files) throw new Error('That character can\'t be read.'); return { dir, c }; };
  const file = (id, kind) => { try { const { dir, c } = at(id), f = path.join(dir, path.basename(String(c.files[kind] ?? ''))); return KINDS.includes(kind) && /\.(webp|png)$/.test(f) && fs.existsSync(f) ? f : null; } catch { return null; } };
  return {
    file,
    list: () => kept.list().filter((x) => OWN_ID.test(x.id)).flatMap((x) => { const c = read(path.join(root, x.id, 'character.json')); return c?.files ? [{ id: x.id, name: x.title, beast: Boolean(c.look?.beast), eyes: Boolean(c.look?.eyes?.length), made: c.made }] : []; }),
    open: (id) => { const { c } = at(id); return { id, name: c.name, recipe: c.recipe, made: c.made }; },
    /** Keep a character. look is what a trailer needs to know, recipe is how it was cut out, and pictures are in base64. With an id, it takes the place of that one. */
    keep({ id = null, name, look = {}, recipe = {}, pictures = {} }) {
      const n = plain(name); if (!n) throw new Error('Give them a name.'); const dir = id ? at(id).dir : null, made = randomBytes(4).toString('hex'), got = {};
      for (const k of KINDS) { const b = Buffer.from(String(pictures[k] ?? ''), 'base64'), ext = kindOf(b); if (!ext || !pictureSize(b)?.every((v) => v > 0 && v < 9000)) throw new Error('The picture didn\'t come through. Try again.'); got[k] = [`${k}-${made}.${ext}`, b]; }
      const { wide, mid, beast, eyes, parts } = look, kept1 = { wide, mid, beast: beast === true, ...(eyes?.length ? { eyes } : {}), ...(parts?.length ? { parts } : {}) }, mark = 'own-0000000000';
      const wrong = wrongPeople({ [mark]: { label: n, image: `people/${mark}.webp`, puppet: `people/${mark}.webp`, ...kept1 } }, () => true)[0]; if (wrong) throw new Error('That character can\'t be saved. Check its moving parts.'); if (JSON.stringify(recipe).length > 4e6) throw new Error('There are too many brush strokes to save.');
      const to = dir ?? path.join(root, id ?? `own-${randomBytes(5).toString('hex')}`), files = Object.fromEntries(KINDS.map((k) => [k, got[k][0]])), old = dir ? Object.values(read(path.join(dir, 'character.json')).files) : [];
      try { fs.mkdirSync(to, { recursive: true }); for (const [f, b] of Object.values(got)) fs.writeFileSync(path.join(to, f), b); const tmp = path.join(to, 'character.tmp'); fs.writeFileSync(tmp, JSON.stringify({ name: n, made, files, look: kept1, recipe }) + '\n'); fs.renameSync(tmp, path.join(to, 'character.json')); }
      catch (e) { if (dir) for (const [f] of Object.values(got)) fs.rmSync(path.join(to, f), { force: true }); else fs.rmSync(to, { recursive: true, force: true }); throw e; }
      for (const f of old) if (/^\w+-[0-9a-f]{8}\.(webp|png)$/.test(f)) try { fs.rmSync(path.join(to, f), { force: true }); } catch { /* a page is still showing it */ } return path.basename(to);
    },
    /** Copy one into a trailer. Its files are named after this version of it, so a trailer never shows an old picture. */
    use(id, project) {
      const { c } = at(id), give = (k) => { const from = file(id, k); if (!from) throw new Error('That character\'s pictures are missing.'); const to = `people/${id}-${c.made}${k === 'puppet' ? '-puppet' : ''}${path.extname(from)}`; fs.mkdirSync(path.join(project, 'people'), { recursive: true }); if (!fs.existsSync(path.join(project, to))) fs.copyFileSync(from, path.join(project, to)); return to; };
      return { id, person: { label: c.name, image: give('image'), puppet: give('puppet'), ...c.look } };
    },
    async forget(id) { at(id); await kept.forget(await kept.remove(id)); },
  };
}
