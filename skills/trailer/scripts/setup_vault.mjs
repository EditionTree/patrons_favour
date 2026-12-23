#!/usr/bin/env node
/**
 * Set up an Obsidian vault for trailers. No dependencies; Node 22+.
 *
 *   node setup_vault.mjs new "path/to/My Vault" [--title "Campaign name"]
 *       Folders, note templates and a campaign dashboard.
 *
 *   node setup_vault.mjs dashboard "path/to/Existing Vault" [--title "Campaign name"]
 *       Add only the dashboard, and a campaign note if there isn't one.
 *
 *   node setup_vault.mjs tag "path/to/folder" --type npc [--retype] [--write]
 *       Add the missing properties to every note in a folder, for example a
 *       section imported from OneNote. Shows what would change unless --write
 *       is given. Text is never altered. --retype also replaces a different
 *       type, for example to turn npc notes into player characters (pc).
 *
 * Nothing here overwrites a file that already exists.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CANVAS, dashboardFiles } from './dashboard.mjs';
import { parseNote } from './prepare_source.mjs';

const CAMPAIGN = ['title', 'date', 'featured', 'threat', 'stakes', 'tagline', 'tone', 'image'];
const PROPERTIES = {
  campaign: CAMPAIGN,
  session: ['title', 'date', 'format', 'status', 'featured', 'threat', 'stakes', 'tagline', 'tone', 'previously', 'image'],
  pc: ['player', 'hook', 'quote', 'image'],
  npc: ['hook', 'quote', 'role', 'image'],
  location: ['hook', 'image'],
  faction: ['hook', 'image'],
};
const SECTIONS = {
  session: '## Premise\n\n\n## Trailer beats\n\n\n## GM Only\n\n',
  other: '## Player Safe\n\n\n## GM Only\n\n',
};
const TEMPLATES = [['session', 'Session'], ['pc', 'Player Character'], ['npc', 'NPC'], ['location', 'Location'], ['faction', 'Faction']];
export class UsageError extends Error {}

/** With dry, nothing is written: made lists what would be. */
function creator(dir, dry) {
  const made = [], texts = new Map();
  return { made, file(name, text) {
    const full = path.join(dir, name);
    if (fs.existsSync(full)) return;
    if (dry) texts.set(name, text);
    else {
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, text, { flag: 'wx' }); // refuses to replace a file, even one made a moment ago
    }
    made.push(name);
  }, read: (name) => texts.get(name) ?? fs.readFileSync(path.join(dir, name), 'utf8') };
}
const report = (dir, made) => {
  console.log(`Vault ready: ${dir}`);
  console.log(made.length ? `Created: ${made.join(', ')}` : 'Everything was already there.');
  if (made.includes(CANVAS)) console.log(`In Obsidian, open "${CANVAS}" to begin.`);
};

function addDashboard(dir, { file, read }, title) {
  const found = notesIn(dir).find((f) => String(parseNote(fs.readFileSync(f, 'utf8')).data.type).toLowerCase() === 'campaign');
  let campaign = found ? path.relative(dir, found).split(path.sep).join('/') : 'Campaign.md';
  if (!found && fs.existsSync(path.join(dir, campaign))) campaign = 'Dashboard/Campaign overview.md'; // someone's own note has the name
  if (!found) {
    const name = title?.trim() || 'Your campaign title';
    const props = CAMPAIGN.map((p) => (p === 'title' && title ? `title: ${JSON.stringify(name)}` : `${p}:`)).join('\n');
    file(campaign, `---\ntype: campaign\nsecret: false\n${props}\n---\n\n# ${name}\n\n## Overview\n\nThe campaign in a paragraph or two, for you: the setting, what the party wants and where things stand. Trailers never see this.\n\n## Premise\n\n%% What the players already know. Write it below this line: it can appear in a trailer. %%\n\n## GM Only\n\nWhat is really going on, and where it is heading.\n`);
  }
  // Someone's own campaign note may have no Overview heading, so then the panel shows the whole note.
  const text = read(campaign), { data } = parseNote(text), overview = text.match(/^#{1,6}[ \t]+(overview)[ \t]*\r?$/im)?.[1];
  const heading = title?.trim() || (typeof data.title === 'string' && data.title.trim()) || text.match(/^#[ \t]+(.+?)[ \t]*\r?$/m)?.[1] || path.basename(campaign, '.md');
  for (const [name, body] of dashboardFiles({ campaign, title: heading, overview })) file(name, body);
}

/** Returns the files it made. */
export function newVault(dir, { title } = {}) {
  const fresh = !fs.existsSync(path.join(dir, '.obsidian'));
  for (const d of ['Sessions', 'Player Characters', 'NPCs', 'Locations', 'Factions', 'Images', '.obsidian']) fs.mkdirSync(path.join(dir, d), { recursive: true });
  const c = creator(dir);
  c.file('.obsidian/templates.json', '{\n  "folder": "Templates"\n}\n');
  // Open on the dashboard the first time. Obsidian looks after this file from then on.
  if (fresh) c.file('.obsidian/workspace.json', JSON.stringify({ main: { id: 'main', type: 'split', children: [{ id: 'tabs', type: 'tabs', children: [{ id: 'board', type: 'leaf', state: { type: 'canvas', state: { file: CANVAS } } }] }], direction: 'vertical' }, active: 'board', lastOpenFiles: [CANVAS] }, null, 2) + '\n');
  for (const [type, name] of TEMPLATES) {
    const props = PROPERTIES[type].map((p) => `${p}:`).join('\n');
    c.file(`Templates/${name}.md`, `---\ntype: ${type}\nsecret: ${['session', 'pc'].includes(type) ? 'false' : 'true'}\n${props}\n---\n\n${SECTIONS[type] ?? SECTIONS.other}`);
  }
  addDashboard(dir, c, title);
  return c.made;
}

/** Returns the files it made, or with dry, the files it would make. */
export function dashboard(dir, { title, dry } = {}) {
  if (!fs.existsSync(path.join(dir, '.obsidian'))) throw new UsageError(`${dir} isn't an Obsidian vault: it has no .obsidian folder. Use "new" to make one.`);
  const c = creator(dir, dry);
  addDashboard(dir, c, title);
  return c.made;
}

export function notesIn(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || /^(?:Templates|trailer-output.*)$/.test(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...notesIn(full));
    else if (e.isFile() && /\.md$/i.test(e.name)) out.push(full);
  }
  return out;
}

/** The kinds a note can be sorted into. */
export const KINDS = Object.keys(PROPERTIES);
/**
 * A note's text with a type and that type's missing properties added. The rest is never altered.
 * Returns { text, added, was }, where was is a type that was replaced, or { skip } with the reason.
 */
export function withType(text, type, { retype } = {}) {
  const { data, error } = parseNote(text);
  if (error) return { skip: error };
  // Imported notes start out secret, so that nothing is usable until reviewed.
  const wanted = [['type', type], ['secret', ['session', 'campaign'].includes(type) ? 'false' : 'true'], ...PROPERTIES[type].map((p) => [p, ''])];
  const missing = wanted.filter(([k]) => !(k in data)), differs = 'type' in data && data.type !== type;
  if (differs && typeof data.type !== 'string') return { skip: 'it has more than one type' };
  if (differs && !retype) return { skip: `it already has type "${data.type}"`, typed: true };
  if (!missing.length && !differs) return { text, added: [] };
  const eol = /\r\n/.test(text) ? '\r\n' : '\n', bom = text.startsWith('\uFEFF') ? '\uFEFF' : '', body = text.slice(bom.length);
  const lines = missing.map(([k, v]) => (v ? `${k}: ${v}` : `${k}:`) + eol).join('');
  const existing = body.match(/^---[ \t]*\r?\n(?:[\s\S]*?\r?\n)?(?=---[ \t]*(?:\r?\n|$))/)?.[0];
  const head = existing && differs ? existing.replace(/^(["']?type["']?[ \t]*:)[^\r\n]*/im, `$1 ${type}`) : existing;
  return { text: bom + (existing ? head + lines + body.slice(existing.length) : `---${eol}${lines}---${eol}${body}`), added: missing.map(([k]) => k), ...(differs ? { was: data.type } : {}) };
}

export function tag(dir, { type, write, retype } = {}) {
  if (!Object.hasOwn(PROPERTIES, type ?? '')) throw new UsageError(`--type must be one of ${KINDS.join(', ')}.`);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new UsageError(`No such folder: ${dir}`);
  let changed = 0;
  for (const full of notesIn(dir)) {
    const name = path.relative(dir, full), text = fs.readFileSync(full, 'utf8'), r = withType(text, type, { retype });
    if (r.skip) {
      console.log(`Skipped ${name}: ${r.skip}${r.typed ? '. Add --retype to change it.' : ''}`);
      continue;
    }
    if (r.text === text) continue;
    changed++;
    console.log(`${write ? 'Updated' : 'Would update'} ${name}: ${[...('was' in r ? [`type from ${r.was || 'blank'} to ${type}`] : []), ...r.added].join(', ')}`);
    if (write) fs.writeFileSync(full, r.text);
  }
  if (!changed) console.log('Nothing needs changing.');
  else if (!write) console.log(`\n${changed} note(s) would change. Nothing has been changed yet; add --write to do it.`);
}

export function run([command, target, ...rest]) {
  const opts = {};
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--write' || rest[i] === '--retype') opts[rest[i].slice(2)] = true;
    else if ((rest[i] === '--type' || rest[i] === '--title') && rest[i + 1]) opts[rest[i].slice(2)] = rest[++i];
    else throw new UsageError(`Unknown option ${rest[i]}`);
  }
  const f = { new: newVault, dashboard, tag }[Object.hasOwn({ new: 1, dashboard: 1, tag: 1 }, command ?? '') ? command : ''];
  if (!f || !target) throw new UsageError('Usage: new "<vault folder>" [--title "..."]  |  dashboard "<vault folder>" [--title "..."]  |  tag "<folder>" --type campaign|session|pc|npc|location|faction [--retype] [--write]');
  const made = f(target, opts);
  if (made) report(target, made);
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  try {
    run(process.argv.slice(2));
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    console.error(`Error: ${e.message}`);
    process.exit(1);
  }
}
