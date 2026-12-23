// Sort notes that are already in a vault: read each one, say what it is, then apply it all at once.
import { act, api, fill, folderPicker, h, say } from './ui.js';

const KINDS = [['session', 'Session', 'sessions'], ['pc', 'Player character', 'player characters'], ['npc', 'NPC', 'NPCs'], ['location', 'Place', 'places'], ['faction', 'Faction', 'factions'], ['campaign', 'Campaign overview', 'campaign overviews']];
const label = (k) => KINDS.find(([id]) => id === k)?.[1] ?? k, notes = (n) => `${n} note${n === 1 ? '' : 's'}`;
/** Choices not applied yet, by vault, so leaving the page doesn't lose them. */
const drafts = new Map();

/** at is a vault to open straight away. trailer and setup open the other pages on a vault. */
export function sortPage({ start, refresh, trailer, setup, at }) {
  const page = h('div'), rest = { refresh, trailer, setup, page };
  const open = async (p) => { const r = await api(`sort?vault=${encodeURIComponent(p)}`); await refresh(); sorter(r, rest); };
  const pick = folderPicker({ label: 'Vault folder', want: 'vault', onpick: (p, typing) => typing ? null : open(p), extra: h('button', { className: 'main', onclick: act(() => open(pick.box.value)) }, 'Open vault') });
  fill(page, h('section', { className: 'panel' }, h('h2', {}, 'Which vault are your notes in?'), h('p', { className: 'quiet' }, 'Opening it changes nothing. If your notes are still in OneNote, bring them into Obsidian first with its free Importer plugin.'), pick.row, pick.browse,
    start.vaults.length > 0 && h('p', { className: 'small', style: 'margin:12px 0 0' }, 'Recent: ', start.vaults.map((v) => [h('button', { className: 'link', onclick: act(() => open(v)) }, v), h('br')]))));
  if (at) act(() => open(at))(); return [page];
}
const wide = (on) => document.body.classList.toggle('editing', on);

function sorter(r, rest) {
  const { page } = rest, { vault } = r, chosen = drafts.get(vault) ?? new Map(r.notes.filter((n) => n.guess).map((n) => [n.note, n.guess])); drafts.set(vault, chosen);
  const by = new Map(r.notes.map((n) => [n.note, n])), rows = new Map(); for (const k of [...chosen.keys()]) if (!by.has(k) || by.get(k).locked || by.get(k).type === chosen.get(k)) chosen.delete(k);
  const fresh = r.notes.filter((n) => !n.type).length; let now = null, turn = 0;
  if (!r.notes.length) { wide(false); return fill(page, h('section', { className: 'panel' }, h('h2', {}, 'There are no notes in this vault yet'), h('p', { className: 'quiet' }, 'Bring your notes into Obsidian first, then come back.'), h('button', { onclick: () => rest.setup(vault) }, 'Back to vault setup'))); }
  const show = h('select', { onchange: () => draw() }, h('option', { value: 'new' }, `Not sorted yet (${fresh})`), h('option', { value: 'all' }, `All notes (${r.notes.length})`)); if (!fresh) show.value = 'all';
  const find = h('input', { type: 'text', placeholder: 'Find a note or folder', oninput: () => draw() }), list = h('div', { onkeydown: keys }), reader = h('section', { className: 'panel reader' }), sum = h('span', {}), go = h('button', { className: 'main', onclick: act(apply) }, 'Sort them'), clear = h('button', { onclick: () => { chosen.clear(); paint(); } }, 'Clear my choices');
  const shown = () => { const q = find.value.trim().toLowerCase(); return r.notes.filter((n) => (show.value === 'all' || !n.type) && (!q || n.note.toLowerCase().includes(q))); };

  function set(n, kind) { if (n.locked) return; if (!kind || kind === n.type) chosen.delete(n.note); else chosen.set(n.note, kind); paint(); }
  function paint() {
    for (const [id, { li, sel }] of rows) { li.classList.toggle('set', chosen.has(id)); li.classList.toggle('on', id === now); if (sel) sel.value = chosen.get(id) ?? by.get(id).type ?? ''; }
    const c = new Map(); for (const k of chosen.values()) c.set(k, (c.get(k) ?? 0) + 1);
    sum.textContent = chosen.size ? `${notes(chosen.size)} will change: ${KINDS.filter(([k]) => c.has(k)).map(([k, one, many]) => `${c.get(k)} ${c.get(k) === 1 ? (k === 'npc' ? one : one.toLowerCase()) : many}`).join(', ')}.` : 'Nothing chosen yet. Pick a type for a note, or for a whole folder.';
    go.disabled = clear.disabled = !chosen.size; go.textContent = chosen.size ? `Sort ${notes(chosen.size)}` : 'Sort them';
    for (const b of reader.querySelectorAll('.kinds button')) b.setAttribute('aria-pressed', String((chosen.get(now) ?? by.get(now)?.type ?? '') === b.value));
  }
  const kindOf = (n) => n.type && !KINDS.some(([k]) => k === n.type) ? [h('option', { value: n.type }, `Other: ${n.type}`)] : !n.type ? [h('option', { value: '' }, 'Leave as it is')] : [];
  function draw() {
    const groups = new Map(); for (const n of shown()) { if (!groups.has(n.folder)) groups.set(n.folder, []); groups.get(n.folder).push(n); } rows.clear();
    fill(list, groups.size ? [...groups].map(([folder, all]) => { const plain = all.filter((n) => !n.type && !n.locked); return [
      h('div', { className: 'group' }, h('b', {}, folder ? folder.replaceAll('/', ' › ') : 'Not in a folder'), plain.length > 1 && h('select', { 'aria-label': `Set every unsorted note in ${folder || 'this group'}`, onchange: (e) => { const k = e.target.value; e.target.value = 'x'; for (const n of plain) k ? chosen.set(n.note, k) : chosen.delete(n.note); paint(); } }, h('option', { value: 'x', disabled: true, selected: true }, `Set all ${plain.length} to…`), KINDS.map(([k, t]) => h('option', { value: k }, t)), h('option', { value: '' }, 'Leave as they are'))),
      h('ul', { className: 'notes' }, all.map((n) => { const sel = !n.locked && h('select', { 'aria-label': `What is ${n.name}?`, onchange: (e) => set(n, e.target.value) }, kindOf(n), KINDS.map(([k, t]) => h('option', { value: k }, t))), li = h('li', {}, h('button', { title: n.name, onclick: act(() => view(n)) }, n.name), n.locked ? h('span', { className: 'small bad' }, 'Can\'t be sorted') : sel); rows.set(n.note, { li, sel }); return li; }))]; })
      : h('p', { className: 'quiet' }, find.value ? 'No notes match that.' : 'Every note in this vault has a type.')); paint();
  }
  async function view(n, focus) {
    now = n.note; const mine = ++turn, i = n.folder ? n.folder.replaceAll('/', ' › ') : 'Not in a folder'; paint(); const { li } = rows.get(n.note) ?? {}; if (focus) { li?.querySelector('button').focus(); li?.scrollIntoView({ block: 'nearest' }); }
    const pre = h('pre', { tabIndex: 0 }, 'Opening…'); fill(reader, h('p', { className: 'small quiet', style: 'margin:0' }, i), h('h2', {}, n.name), n.locked ? h('p', { className: 'bad' }, `This note can't be sorted here. ${n.locked}`) : h('div', { className: 'kinds' }, [...KINDS, ...(n.type ? [] : [['', 'Leave as it is']])].map(([k, t], x) => h('button', { value: k, onclick: act(async () => { set(n, k); await step(1); }) }, h('kbd', {}, k ? x + 1 : 0), t))), pre); paint();
    const t = await api(`read?vault=${encodeURIComponent(vault)}&note=${encodeURIComponent(n.note)}`).catch((e) => ({ text: e.message })); if (mine === turn) pre.textContent = (t.text.trim() || 'This note is empty.') + (t.more ? '\n\n… The rest is in Obsidian.' : '');
  }
  async function step(d) { const all = shown(), i = all.findIndex((n) => n.note === now), n = all[Math.max(0, Math.min(all.length - 1, i + d))]; if (n && n.note !== now) await view(n, true); }
  /** Up and down move through the list; a number says what the note is and moves on. */
  function keys(e) {
    if (e.target.tagName !== 'BUTTON' || e.ctrlKey || e.altKey || e.metaKey) return; const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); return void step(d); } const n = by.get(now); if (!n || !/^[0-6]$/.test(e.key)) return; e.preventDefault(); if (e.key === '0' && n.type) return; set(n, e.key === '0' ? '' : KINDS[e.key - 1][0]); step(1);
  }
  async function apply() { const d = await api('sort', { vault, changes: [...chosen].map(([note, type]) => ({ note, type })) }); drafts.delete(vault); finished(d, r, rest); }

  wide(true); fill(page, h('div', { className: 'sorting' },
    h('div', { className: 'row' }, h('label', {}, show), h('label', { className: 'grow' }, find), r.undo && undoButton(r.undo, vault, rest)),
    h('div', { className: 'cols' }, list, reader),
    h('div', { className: 'foot' }, h('div', {}, sum, h('div', { className: 'small quiet' }, 'This adds a type and blank properties at the top of each note. Your writing isn\'t touched, and a copy is kept.')), h('div', { className: 'row' }, clear, go)))); page.style.height = '100%';
  fill(reader, h('h2', {}, fresh ? `${notes(fresh)} to sort` : 'Every note has a type'), h('ol', { className: 'next' }, h('li', {}, 'Choose a note on the left to read it here.'), h('li', {}, 'Say what it is. To save time, set a whole folder at once, or use the number keys and the arrow keys.'), h('li', {}, 'Leave anything that doesn\'t fit, such as rules or shopping lists.'), h('li', {}, 'When the list looks right, press the gold button.')), chosen.size > 0 && h('p', {}, `${notes(chosen.size)} already ${chosen.size === 1 ? 'has' : 'have'} a type chosen, going by folder names and titles. Check them before you sort.`), h('p', { className: 'small quiet' }, 'Notes stay in their folders. The dashboard finds them by type, wherever they are.'));
  draw();
}
const undoButton = (u, vault, rest) => h('button', { onclick: act(async () => { const d = await api('unsort', { vault, id: u.id }); drafts.delete(vault); undone(d, vault, rest); }) }, `Undo the last sort (${notes(u.count)})`);
const left = (list) => h('ul', { className: 'small' }, list.map((x) => h('li', {}, h('b', {}, x.note.replace(/\.md$/i, '')), `: ${x.why}`)));
const again = (vault, rest) => act(async () => sorter(await api(`sort?vault=${encodeURIComponent(vault)}`), rest));

function finished(d, r, rest) {
  const { page } = rest, { vault } = r, has = (...k) => d.changed.some((c) => k.includes(c.type)); wide(false); page.style.height = '';
  fill(page, h('section', { className: 'panel' }, h('h2', {}, d.changed.length ? `${notes(d.changed.length)} sorted` : 'Nothing was changed'), d.changed.length > 0 && h('p', { className: 'quiet' }, r.dashboard ? 'They are on your dashboard in Obsidian now.' : 'To see them in one place, add the dashboard to this vault.'),
    d.skipped.length > 0 && [h('h3', { className: 'bad' }, `${notes(d.skipped.length)} couldn't be sorted`), left(d.skipped)],
    d.changed.length > 0 && [h('h3', {}, 'What to do next'), h('ol', { className: 'next' }, has('npc', 'pc', 'location', 'faction') && h('li', {}, 'Characters, places and factions are marked secret, so trailers can\'t use them. When players may see one, open it in Obsidian and untick "secret".'), has('session', 'campaign') && h('li', {}, 'In a session or campaign note, put what players may know under a "Premise" heading. Text under any other heading stays private, apart from "Trailer beats" and "Player Safe".'), h('li', {}, 'Fill in the blank properties when you need them. None are required.'))],
    h('div', { className: 'row' }, !r.dashboard && d.changed.length > 0 && h('button', { className: 'main', onclick: () => rest.setup(vault) }, 'Add the dashboard'), h('button', { onclick: again(vault, rest) }, 'Sort more notes'), has('session', 'campaign') && h('button', { onclick: act(() => rest.trailer(vault)) }, 'Make a trailer from this vault'), d.undo && undoButton(d.undo, vault, rest)),
    d.backup && h('p', { className: 'small quiet', style: 'margin:16px 0 0' }, 'Copies of the notes as they were are in ', h('code', {}, d.backup))));
}
function undone(d, vault, rest) {
  wide(false); rest.page.style.height = ''; say('');
  fill(rest.page, h('section', { className: 'panel' }, h('h2', {}, `${notes(d.restored.length)} put back as ${d.restored.length === 1 ? 'it was' : 'they were'}`), d.kept.length > 0 && [h('h3', { className: 'bad' }, `${notes(d.kept.length)} left alone`), left(d.kept), h('p', { className: 'small' }, 'The copies from before the sort are in ', h('code', {}, d.backup))], h('button', { onclick: again(vault, rest) }, 'Sort notes')));
}
