// Choose what players may see: highlight sentences and pictures in the GM's own notes. Everything else stays secret.
// The server filters every note first, so what is on this page is all that could ever be picked.
import { waiting } from './die.js';
import { act, api, fill, h, padlock, say } from './ui.js';

const KIND = { session: 'Session', campaign: 'Campaign', pc: 'Player character', npc: 'NPC', location: 'Place', faction: 'Faction' }, kind = (t) => KIND[t] ?? 'Not sorted';
const PROP = { hook: 'Hook', quote: 'Quote', stakes: 'Stakes', tagline: 'Tagline' }, HIDDEN = '[REDACTED]';
const isPast = (p) => ['session', 'campaign'].includes(p.type), many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const parts = (p) => p.blocks.flatMap((b) => b.parts ?? []), words = (p) => parts(p).filter((x) => x.picked), pics = (p) => p.pictures.filter((x) => x.picked);
const inUse = (p) => !p.locked && !p.never && (words(p).length > 0 || pics(p).length > 0 || (!['main', 'previously'].includes(p.as) && p.named));

/** shown is what this page last gave to keep(), or null. */
export function playersPage({ vault, note, shown, recap, typed, keep, next }) {
  const page = h('div', { style: 'height:100%' }, waiting(typed ? 'Reading your story…' : 'Reading your note…')); let pages = [], mentions = [], now = note, all = null, lost = 0;
  const list = h('div', { className: 'chosen' }), middle = h('section', { className: 'panel reader' }), side = h('section', { className: 'panel' }), sum = h('span', {}), go = h('button', { className: 'main', onclick: next }, 'Next →');
  const find = h('input', { type: 'text', placeholder: 'Find a person, place or session', 'aria-label': 'Find a note to add', oninput: () => results() }), found = h('ul', { className: 'found' });
  const picks = (p) => ({ picked: words(p).map((x) => x.key), pictures: pics(p).map((x) => x.file) });
  const current = () => ({ main: picks(pages[0]), ...(recap ? { recap: true } : {}), notes: pages.slice(1).map((p) => ({ note: p.note, as: p.as, unlocked: p.secret && !p.locked, named: p.named, ...(p.locked || p.never ? {} : picks(p)) })) });
  const store = () => { const past = pages.find((p) => p.as === 'previously'); keep({ send: current(), ready: pages.some(inUse), recap: Boolean(past && words(past).length) }); };

  /** Ask the server again, because a name, a lock or the list of notes has changed. */
  async function refresh(change) {
    const send = current(); change?.(send); const r = await api('players', { vault, note: note.path, shown: send }); take(r); draw();
    if (lost) say(`${many(lost, 'highlight')} removed, because ${lost === 1 ? 'it names' : 'they name'} something you are keeping secret.`);
  }
  const take = (r) => { pages = r.pages; mentions = r.mentions; const main = pages.findIndex((p) => p.as === 'main'); pages.unshift(...pages.splice(main, 1)); lost = pages.reduce((n, p) => n + (p.lost ?? 0), 0); store(); };
  const at = () => pages.find((p) => p.note === now) ?? pages[0];
  function draw() { now = at().note; notes(); read(); tally(); }

  // ---------------------------------------------------------------- the notes in this trailer
  function notes() {
    fill(list, h('h3', {}, 'In this trailer'), h('ul', { className: 'notes' }, pages.map((p) => h('li', { className: p.note === now ? 'on' : '' }, h('button', { title: p.name, onclick: () => { now = p.note; draw(); } }, h('b', {}, p.name), (p.secret || p.never) && padlock(!p.locked && !p.never), h('span', { className: 'small quiet' }, p.never || p.locked ? 'Locked' : `${p.as === 'main' ? typed ? 'Your story' : 'Main note' : p.as === 'threat' ? 'The danger' : p.as === 'previously' ? 'Last session' : kind(p.type)} · ${count(p)}`))))),
      h('h3', { style: 'margin-top:20px' }, typed ? 'Add another person or place' : 'Add another note'), find, found); results();
  }
  const count = (p) => inUse(p) ? [words(p).length && many(words(p).length, 'line'), pics(p).length && many(pics(p).length, 'picture')].filter(Boolean).join(', ') || 'name only' : 'nothing shown';
  async function results() {
    if (!all) { all = []; all = (await api(`people?vault=${encodeURIComponent(vault)}`).catch(() => ({ notes: [] }))).notes; }
    const q = find.value.trim().toLowerCase(), used = new Set(pages.map((p) => p.note)), free = all.filter((n) => !used.has(n.note)), hits = q ? free.filter((n) => `${n.note} ${n.name}`.toLowerCase().includes(q)) : [...free.filter((n) => mentions.includes(n.note)), ...free.filter((n) => !mentions.includes(n.note) && ['session', 'pc', 'location', 'npc', 'faction'].includes(n.type))];
    fill(found, hits.slice(0, 40).map((n) => h('li', {}, h('button', { title: typed ? null : n.note, onclick: act(() => add(n)) }, h('span', {}, `+ ${n.name}`), h('span', { className: 'small quiet' }, !q && mentions.includes(n.note) ? 'Mentioned' : kind(n.type))))), hits.length > 40 && h('li', { className: 'small quiet' }, `${hits.length - 40} more. Type a name to find one.`), !hits.length && h('li', { className: 'small quiet' }, q ? 'No notes match that.' : typed ? 'Everyone you wrote about is in this trailer.' : 'There are no other notes to add.'));
  }
  async function add(n) {
    const past = ['session', 'campaign'].includes(n.type); if (past && pages.some((p) => p.as === 'previously')) return say('You already have a last session. Remove it first to use another.', true);
    await refresh((s) => s.notes.push({ note: n.note, as: past ? 'previously' : 'cast' })); find.value = ''; now = n.note; draw();
  }

  // ---------------------------------------------------------------- the note being read
  let paint = null; const stop = () => { paint = null; }; addEventListener('pointerup', stop);
  function set(x, on, el) { if (x.held || x.picked === on) return; x.picked = on; el?.setAttribute('aria-pressed', on); store(); tally(); }
  function bit(x) {
    if (x.held) return h('span', { className: 'held', title: x.text.includes(HIDDEN) ? 'Names something secret, so it can\'t be shown' : null }, x.text.replaceAll(HIDDEN, '[secret name]'), ' ');
    const e = h('span', { className: 'bit', role: 'button', tabIndex: 0, 'aria-pressed': String(x.picked), onpointerdown: (v) => { if (v.button) return; v.preventDefault(); e.focus({ focusVisible: false }); paint = !x.picked; set(x, paint, e); }, onpointerenter: () => { if (paint !== null) set(x, paint, e); }, onkeydown: (v) => { if (v.key === 'Enter' || v.key === ' ') { v.preventDefault(); set(x, !x.picked, e); } } }, x.text); return [e, ' '];
  }
  function block(b) {
    if (b.heading) return h('h3', {}, b.heading.replaceAll(HIDDEN, '[secret name]'));
    const free = b.parts.filter((x) => !x.held), body = h(b.verse || b.table ? 'div' : 'p', { className: b.verse ? 'verse' : '' }, b.parts.map(bit));
    return h('div', { className: 'para' }, free.length > 1 ? h('button', { className: 'whole', title: 'Highlight or clear this whole paragraph', onclick: () => { const on = !free.every((x) => x.picked); free.forEach((x, i) => set(x, on, body.querySelectorAll('.bit')[i])); } }, 'All') : h('span', {}), h('div', {}, b.kind !== 'text' && h('span', { className: 'small quiet' }, PROP[b.kind]), b.beats && h('span', { className: 'small quiet' }, 'Your planning notes. These sit beside your scenes and never go on screen.'), body));
  }
  function read() {
    const p = at(), main = p.as === 'main', shut = p.locked || p.never, tools = !main && h('div', { className: 'row tidy' },
      !shut && h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: p.named, onchange: act(async (e) => { const on = e.target.checked; await refresh((s) => { s.notes.find((n) => n.note === p.note).named = on; }); }) }), 'Show the name'),
      !shut && !isPast(p) && h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: p.as === 'threat', onchange: act(async (e) => { const on = e.target.checked; await refresh((s) => { for (const n of s.notes) if (n.as === 'threat') n.as = 'cast'; s.notes.find((n) => n.note === p.note).as = on ? 'threat' : 'cast'; }); }) }), 'This is the danger'),
      p.secret && !shut && h('button', { onclick: act(() => refresh((s) => { const n = s.notes.find((x) => x.note === p.note); n.unlocked = n.named = false; n.picked = []; n.pictures = []; })) }, 'Lock it again'),
      h('button', { onclick: act(async () => { await refresh((s) => { s.notes = s.notes.filter((n) => n.note !== p.note); }); now = pages[0].note; draw(); }) }, 'Take it out'));
    fill(middle, h('h2', {}, p.name), h('p', { className: 'small quiet' }, main ? `Click a sentence to let players see it, or drag across several. Click again to hide it.${recap ? ' Five or six good moments are plenty for a recap.' : ''}` : `${kind(p.type)}. ${shut ? '' : p.named ? 'The name can appear.' : 'The name stays secret, wherever it is mentioned.'}`), tools,
      p.never ? h('p', { className: 'bad' }, `This note can't be used. ${p.never}`) : p.locked ? h('div', { className: 'lock' }, padlock(false), h('h3', {}, typed ? 'This name is secret' : p.type ? 'This note is secret' : 'This note hasn\'t been sorted, so it counts as secret'), h('p', {}, `You can unlock it for this trailer only. Nothing in it is shown until you highlight it, the name stays hidden until you say otherwise, and ${typed ? 'what you wrote' : 'the note itself'} isn\'t changed.`), h('button', { className: 'main', onclick: act(() => refresh((s) => { s.notes.find((n) => n.note === p.note).unlocked = true; })) }, 'Unlock for this trailer')) :
        [h('div', { className: 'note' }, p.blocks.some((b) => b.parts) ? p.blocks.map(block) : h('p', { className: 'quiet' }, 'There is no text here that can be shown.')),
          p.pictures.length > 0 && [h('h3', {}, 'Pictures'), h('p', { className: 'small quiet' }, 'Check what a picture gives away, not only the words.'), h('div', { className: 'pics' }, p.pictures.map((x) => { const b = h('button', { 'aria-pressed': String(x.picked), title: x.file, onclick: () => { x.picked = !x.picked; b.setAttribute('aria-pressed', x.picked); store(); tally(); } }, h('img', { src: `/vault-picture?vault=${encodeURIComponent(vault)}&file=${encodeURIComponent(x.file)}`, alt: x.file.split('/').pop(), draggable: false })); return b; }))],
          h('p', { className: 'small quiet' }, 'Text in GM Only sections and %% comments %% is left out of this page, and can\'t be shown. Secret names are only spotted when written in full, so look out for nicknames and half names.')]);
  }

  // ---------------------------------------------------------------- the check
  function tally() {
    const using = pages.filter(inUse), lines = using.reduce((n, p) => n + words(p).length, 0), shots = using.reduce((n, p) => n + pics(p).length, 0);
    fill(side, h('h2', {}, 'Players will see'), using.length ? using.map((p) => h('div', { className: 'seen' }, h('b', {}, p.as === 'main' ? 'The story' : p.named ? p.name : 'Someone unnamed'), p.as === 'threat' && h('span', { className: 'small quiet' }, ' (the danger)'), p.as === 'previously' && h('span', { className: 'small quiet' }, ' (last session)'), p.blocks.map((b) => { const got = (b.parts ?? []).filter((x) => x.picked).map((x) => x.text); return got.length > 0 && h('p', { className: 'small' }, got.join(b.verse ? ' / ' : ' ')); }), pics(p).length > 0 && h('p', { className: 'small quiet' }, many(pics(p).length, 'picture')))) : h('p', { className: 'quiet' }, typed ? 'Nothing yet. Click a sentence in your story.' : 'Nothing yet. Highlight at least one sentence in your note.'), h('p', { className: 'small quiet' }, `The trailer\'s title and date come from ${typed ? 'your story' : 'the main note'}. You can change them later.`));
    sum.textContent = using.length ? `${many(lines, 'line')} and ${many(shots, 'picture')} chosen. Everything else stays secret.` : 'Nothing chosen yet.'; go.disabled = !using.length;
    const li = list.querySelector('li.on .small'); if (li && !at().locked && !at().never) li.textContent = li.textContent.replace(/· .*$/, `· ${count(at())}`);
  }

  act(async () => {
    const r = await api('players', { vault, note: note.path, recap, ...(shown ? { shown: { ...shown.send, recap } } : {}) }); take(r);
    fill(page, h('div', { className: 'players' }, h('div', { className: 'cols' }, list, middle, side), h('div', { className: 'foot' }, h('div', {}, sum, h('div', { className: 'small quiet' }, typed ? 'Your story isn\'t changed. This choice is only for this trailer.' : 'Your notes aren\'t changed. This choice is only for this trailer.')), h('div', { className: 'row' }, go)))); draw(); if (r.again) say(`Your choices from the last trailer you made with this ${typed ? 'story' : 'note'} are filled in.`);
  })();
  return [page];
}
