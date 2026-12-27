// Asks GitHub whether there is a newer version. It sends nothing about the person or their stories, and never downloads or installs anything.
import fs from 'node:fs';

const REPO = 'EditionTree/patrons_favour', INSTALLER = 'Patrons-Favour-Setup.exe', MOST = 2e6;
export const VERSION = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
const parts = (v) => /^v?(\d{1,5})\.(\d{1,5})\.(\d{1,5})$/.exec(v ?? '')?.slice(1).map(Number), after = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };

/** The newest published version if it is later than this one, or null. Test versions count, because every release so far is one. */
export function newer(list, now = VERSION) {
  let best = parts(now); if (!best || !Array.isArray(list)) return null; const from = best;
  for (const r of list) { const v = parts(r?.tag_name); if (v && r.draft === false && r.assets?.some?.((a) => a?.name === INSTALLER && a.state === 'uploaded') && after(v, best)) best = v; }
  // The link is built from the number alone, so nothing in the answer can send anyone elsewhere.
  return best === from ? null : { version: best.join('.'), link: `https://github.com/${REPO}/releases/tag/v${best.join('.')}` };
}
/** Being offline, blocked or busy is not worth telling anyone about, so any trouble is the same as no news. */
export async function newest({ from = `https://api.github.com/repos/${REPO}/releases?per_page=20`, now = VERSION, wait = 6000 } = {}) {
  try {
    const r = await fetch(from, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'Patrons-Favour' }, signal: AbortSignal.timeout(wait) }); if (!r.ok) return null;
    const got = []; let size = 0; for await (const c of r.body) { if ((size += c.length) > MOST) return null; got.push(c); } return newer(JSON.parse(Buffer.concat(got).toString('utf8')), now);
  } catch { return null; }
}
