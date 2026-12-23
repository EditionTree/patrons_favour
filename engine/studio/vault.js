// Vault setup: a new vault, or the campaign dashboard for one that exists.
import { act, api, fill, folderPicker, h, say } from './ui.js';

/** A campaign name as a folder name that Windows and Mac both allow. */
const folderName = (t) => t.replace(/[<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80).trim();
const copy = (text) => h('button', { onclick: act(async () => { await navigator.clipboard.writeText(text); say('Copied.'); }) }, 'Copy');
const files = (list) => h('ul', { className: 'small' }, list.filter((f) => !f.startsWith('.obsidian')).map((f) => h('li', {}, f.replace(/\.(md|canvas|base)$/, ''))));
const BOARD = 'Campaign Dashboard.canvas';

/** trailer(path) opens the trailer tool on a vault. */
export function vaultPage({ start, refresh, trailer, sort, at }) {
  const page = h('div', { className: 'tools', style: 'align-items:start;margin-top:0' });
  page.append(fresh({ start, refresh, trailer, page }), existing({ start, refresh, trailer, page, at }), h('section', { className: 'panel' }, h('h2', {}, 'Sort notes you\'ve imported'), h('p', { className: 'quiet' }, 'For notes brought in from OneNote or anywhere else. Say which are NPCs, places, sessions and so on, and they\'ll appear on your dashboard.'), h('p', { className: 'small quiet' }, 'You see each note before anything changes, and you can undo it.'), h('button', { className: 'main', onclick: () => sort() }, 'Sort my notes'))); return [page];
}
function fresh({ start, page, ...rest }) {
  let named = false; const will = h('p', { className: 'small quiet' });
  const show = () => { const p = where.box.value.trim().replace(/[\\/]+$/, ''); will.textContent = name.value.trim() && p ? `This makes a new folder: ${p}${start.slash}${name.value.trim()}` : ''; };
  const title = h('input', { type: 'text', maxLength: 120, placeholder: 'The Drowned Coast', oninput: () => { if (!named) name.value = folderName(title.value); show(); } }), name = h('input', { type: 'text', maxLength: 80, spellcheck: false, oninput: () => { named = Boolean(name.value); show(); } });
  const where = folderPicker({ label: 'Where to keep it', value: start.documents, onpick: show });
  return h('section', { className: 'panel' }, h('h2', {}, 'Start a new vault'), h('p', { className: 'quiet' }, 'Folders, note templates and a dashboard, ready to open in Obsidian.'),
    h('label', { className: 'field' }, h('span', {}, 'Campaign name'), title), h('div', { className: 'field' }, where.row, where.browse), h('label', { className: 'field' }, h('span', {}, 'Folder name'), name), will,
    h('button', { className: 'main', onclick: act(async () => { const r = await api('vault', { title: title.value, parent: where.box.value, name: name.value }); await rest.refresh(); done(page, r, rest, true); }) }, 'Create the vault'));
}
function existing({ start, page, at, ...rest }) {
  const result = h('div', { style: 'margin-top:16px' }), title = h('input', { type: 'text', maxLength: 120, placeholder: 'Optional', oninput: () => fill(result) });
  const look = async (p) => { fill(result); const r = await api(`plan?vault=${encodeURIComponent(p)}&title=${encodeURIComponent(title.value)}`); where.box.value = r.vault; where.close();
    if (!r.files.length) return fill(result, h('p', { className: 'good' }, 'This vault already has the dashboard and everything it needs.'));
    fill(result, h('h3', {}, `This will add ${r.files.length} file${r.files.length > 1 ? 's' : ''}`), files(r.files), h('p', { className: 'small quiet' }, 'Your own notes and files won\'t be changed.'), h('button', { className: 'main', onclick: act(async () => { const d = await api('dashboard', { vault: r.vault, title: title.value }); await rest.refresh(); done(page, d, rest, false); }) }, 'Add them')); };
  const where = folderPicker({ label: 'Vault folder', want: 'vault', onpick: (p, typing) => typing ? fill(result) : look(p) });
  if (at) act(() => look(at))();
  return h('section', { className: 'panel' }, h('h2', {}, 'Use a vault you already have'), h('p', { className: 'quiet' }, 'Adds the campaign dashboard. You see what will be added first.'),
    h('div', { className: 'field' }, where.row, where.browse), start.vaults.length > 0 && h('p', { className: 'small' }, 'Recent: ', start.vaults.map((v) => [h('button', { className: 'link', onclick: act(() => look(v)) }, v), h('br')])),
    h('label', { className: 'field' }, h('span', {}, 'Campaign name'), title), h('button', { onclick: act(() => look(where.box.value)) }, 'See what it adds'), result,
    h('p', { className: 'small quiet', style: 'margin:16px 0 0' }, 'The dashboard lists notes by their "type" property, such as npc or location. Notes without one won\'t show up on it, so sort them too.'));
}
function done(page, r, { trailer }, isNew) {
  const board = BOARD.replace('.canvas', ''), obsidian = h('a', { href: 'https://obsidian.md/download', target: '_blank', rel: 'noreferrer', style: 'color:var(--gold)' }, 'obsidian.md');
  page.className = ''; fill(page, h('section', { className: 'panel' }, h('h2', {}, isNew ? `Your vault for ${r.title} is ready` : 'Your vault has its dashboard'), h('div', { className: 'row', style: 'margin-bottom:20px' }, h('code', {}, r.vault), copy(r.vault)), h('h3', {}, 'What to do next'),
    h('ol', { className: 'next' },
      isNew ? h('li', {}, 'In Obsidian, choose "Open folder as vault" and pick that folder. If you don\'t have Obsidian yet, it\'s free from ', obsidian, '. You need version 1.9.10 or newer.') : h('li', {}, `In Obsidian, open "${board}". You need version 1.9.10 or newer.`),
      isNew && h('li', {}, 'It opens on your dashboard, with a guide on the board.'),
      h('li', {}, 'In your campaign note, write what the players already know under "Premise". That\'s what a trailer uses.'), h('li', {}, 'Come back here when you want a trailer.')),
    h('p', { className: 'small quiet' }, 'The dashboard shows your GM secrets, so keep it off a shared screen.'), h('div', { className: 'row' }, h('button', { onclick: act(() => trailer(r.vault)) }, 'Make a trailer from this vault')),
    h('details', {}, h('summary', {}, 'What was added'), files(r.files))));
}
