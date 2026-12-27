// The trailers someone has made: listing, naming, copying, deleting and putting back.
// Deleting moves a trailer into its own folder first. Only "forget" removes anything for good.
import fs from 'node:fs';
import path from 'node:path';
import { SHARED } from './share.mjs';

const ABOUT = 'about.json', BUSY = ['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY'];
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
/** A name as someone typed it, on one line. */
const plain = (t) => String(t ?? '').replace(/[\s\x00-\x1f]+/g, ' ').trim().slice(0, 80);
/** On Windows a virus checker, OneDrive or an open folder window can hold on to files for a moment. */
async function patient(work) {
  for (let i = 0; ; i++) try { return work(); } catch (e) { if (!BUSY.includes(e.code)) throw e; if (i >= 20) throw new Error('Something on this computer is using that trailer\'s files. Close any window showing its folder or video, then try again.'); await new Promise((r) => setTimeout(r, 100)); }
}
/** Also keeps the stories people write. main is the file each one must have, and titleOf reads its title. */
export function shelf(out, { main = 'trailer.json', deleted: BIN = 'Deleted trailers', what = 'trailer', titleOf = (x) => x.scenes?.findLast?.((s) => s?.effect === 'title')?.title } = {}) {
  const bin = path.join(out, BIN);
  const list = (root) => fs.existsSync(root) ? fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(root, e.name, main))).map((e) => {
    const dir = path.join(root, e.name), f = path.join(dir, main), title = titleOf(read(f));
    return { id: e.name, title: plain(read(path.join(dir, ABOUT)).name) || plain(title) || e.name, changed: fs.statSync(f).mtimeMs };
  }).sort((a, b) => b.changed - a.changed) : [];
  const find = (root, id) => { const p = list(root).find((x) => x.id === id); if (!p) throw new Error(`That ${what} isn't there any more.`); return { ...p, dir: path.join(root, p.id) }; };
  /** A folder that isn't taken yet: name, then name-2, name-3. */
  const free = (root, name) => { let dir = path.join(root, name); for (let i = 2; fs.existsSync(dir); i++) dir = path.join(root, `${name}-${i}`); return dir; };
  /** The name is only for the GM's own list. The folder and the title card keep theirs. */
  const label = (dir, name) => { const f = path.join(dir, ABOUT); if (name) fs.writeFileSync(f, JSON.stringify({ ...read(f), name }) + '\n'); else fs.rmSync(f, { force: true }); };
  return {
    list: () => list(out), deleted: () => list(bin), free: (name) => free(out, name), at: (id) => find(out, id).dir,
    rename(id, name) { label(find(out, id).dir, plain(name)); },
    /** Everything but the finished videos and poster, which would only go out of date. */
    copy(id) {
      const p = find(out, id), dir = free(out, `${p.id.replace(/-copy(-\d+)?$/, '')}-copy`), names = new Set(list(out).map((x) => x.title)), base = p.title.replace(/ \(copy( \d+)?\)$/, '').slice(0, 68); let name = `${base} (copy)`; for (let i = 2; names.has(name); i++) name = `${base} (copy ${i})`;
      try { fs.cpSync(p.dir, dir, { recursive: true, errorOnExist: true, force: false, filter: (f) => path.dirname(f) !== p.dir || ![...Object.values(SHARED), 'trailer.json'].includes(path.basename(f)) }); label(dir, name); fs.copyFileSync(path.join(p.dir, 'trailer.json'), path.join(dir, 'trailer.json')); } catch (e) { fs.rmSync(dir, { recursive: true, force: true }); throw e; }
      return path.basename(dir);
    },
    async remove(id) { const p = find(out, id); fs.mkdirSync(bin, { recursive: true }); const to = free(bin, p.id); await patient(() => fs.renameSync(p.dir, to)); return path.basename(to); },
    async restore(id) { const p = find(bin, id), to = free(out, p.id); await patient(() => fs.renameSync(p.dir, to)); return path.basename(to); },
    async forget(id) { const p = find(bin, id); await patient(() => fs.rmSync(p.dir, { recursive: true, force: true, maxRetries: 3 })); if (!fs.readdirSync(bin).length) fs.rmdirSync(bin); },
  };
}
