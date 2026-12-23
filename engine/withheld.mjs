// Catches the name of a secret note typed into a storyboard by hand or by an AI.
// The names are kept as salted hashes, so opening the project folder doesn't give them away.
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const tokens = (t) => t.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const hash = (salt, t) => createHash('sha256').update(salt + t.join(' ')).digest('hex').slice(0, 24);

export function withheldList(secret, safe = []) {
  const salt = randomBytes(12).toString('hex'), names = secret.map(tokens).filter((t) => t.length);
  return { about: 'Scrambled names of secret notes. The checker uses these to stop them reaching the screen.', salt, longest: Math.max(0, ...names.map((t) => t.length)), names: [...new Set(names.map((t) => hash(salt, t)))].sort(), allowed: safe };
}
/** A function that says whether text contains a withheld name. Does nothing when the project has no list. */
export function guard(root) {
  let list; const file = path.join(root, 'withheld.json');
  if (!fs.existsSync(file)) return () => false;
  try { list = JSON.parse(fs.readFileSync(file, 'utf8')); if (!Array.isArray(list.names) || !Array.isArray(list.allowed) || typeof list.salt !== 'string' || !Number.isInteger(list.longest)) throw 0; } catch { throw new Error('withheld.json is damaged, so secret names can\'t be checked. Make the project again with "new".'); }
  const names = new Set(list.names), allowed = list.allowed.map(tokens).filter((t) => t.length).sort((a, b) => b.length - a.length);
  return (text) => {
    const w = tokens(String(text ?? ''));
    for (let i = 0; i < w.length; i++) {
      // A longer allowed name wins, so "Wren Tallow" is fine when only "Tallow" is secret.
      const ok = allowed.find((a) => a.every((x, k) => w[i + k] === x))?.length ?? 0;
      for (let n = Math.min(list.longest, w.length - i); n > ok; n--) if (names.has(hash(list.salt, w.slice(i, i + n)))) return true;
      if (ok) i += ok - 1;
    }
    return false;
  };
}
