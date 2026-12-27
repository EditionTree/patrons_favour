// Writing or pasting a story, for people who don't keep notes in Obsidian. It is saved as they type.
import { fromFile } from './toolkit.js';
import { act, api, fill, h, say } from './ui.js';

const KINDS = [['npc', 'NPC'], ['pc', 'Player character'], ['location', 'Place'], ['faction', 'Group']], SORTS = [['session', 'A session'], ['oneshot', 'A one-shot'], ['campaign', 'A whole campaign'], ['recap', 'A recap']];
const blank = (type = 'session') => ({ title: '', type, date: '', text: '', last: '', pictures: [], people: [] });
const select = (options, value, onchange, label) => h('select', { 'aria-label': label, onchange: (e) => onchange(e.target.value) }, options.map(([id, name]) => h('option', { value: id, selected: id === value }, name)));

/**
 * What was copied from Word, Google Docs, OneNote or a web page, as plain text that keeps its headings, lists and paragraphs.
 * It is read as a document that never runs or loads anything.
 */
export function plainFrom(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html'), out = []; let row = '';
  const end = (gap) => { const t = row.replace(/[ \t\u00a0\n]+/g, ' ').trim(); row = ''; if (t) out.push(t); if (gap && out.length && out.at(-1) !== '') out.push(''); };
  /** A short paragraph all in bold is usually a heading someone made by hand, such as “GM Notes”, so it keeps its bold. */
  const bold = (p) => { const t = p.textContent.trim(); if (!t || t.length > 80) return false; const it = doc.createTreeWalker(p, 4); for (let x; (x = it.nextNode());) { if (!x.data.trim()) continue; let e = x.parentElement, on = false; for (; e; e = e.parentElement) { const w = e.style?.fontWeight; if (w) { on = w === 'bold' || +w >= 600; break; } if (/^(b|strong)$/i.test(e.tagName)) { on = true; break; } if (e === p) break; } if (!on) return false; } return true; };
  const walk = (n) => {
    if (n.nodeType === 3) { row += n.data; return; } if (n.nodeType !== 1 || /^(style|script|head|title|meta|link|template|del|noscript|svg|o:p)$/i.test(n.tagName)) return;
    const css = n.getAttribute('style') ?? '', tag = n.tagName.toLowerCase(); if (/display:\s*none|mso-hide:\s*all|mso-element:\s*comment/i.test(css) || n.hidden) return;
    if (tag === 'br') { end(); return; } const head = /^h[1-6]$/.test(tag) ? +tag[1] : +(/MsoHeading([1-6])/.exec(n.className)?.[1] ?? 0), kids = () => n.childNodes.forEach(walk);
    if (head) { end(true); kids(); row = `${'#'.repeat(head)} ${row.trim()}`; if (row.trim() === '#'.repeat(head)) row = ''; end(true); }
    else if (tag === 'li') { end(); row = '- '; kids(); if (row.trim() === '-') row = ''; end(); } else if (tag === 'tr') { end(); [...n.cells].forEach((c, i) => { if (i) row += ' – '; row += c.textContent; }); end(true); }
    else if (/^(p|div|section|article|blockquote|ul|ol|table|pre)$/.test(tag)) { const list = /MsoListParagraph/.test(n.className); if (row.trim() !== '-') end(!n.closest('li') && tag === 'p' && !list); const was = out.length; kids(); if (tag === 'p' && !list && out.length === was && row.trim() && row.trim() !== '-' && !n.closest('li') && bold(n)) row = `**${row.trim()}**`; if (list) row = row.replace(/^[\s\u00a0]*(?:[·•o§\uf0b7\uf0a7]|\d+[.)])[\s\u00a0]+/, '- '); end(!n.closest('li') && !list && tag !== 'div'); }
    else kids();
  };
  walk(doc.body); end(); return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Bring what the GM already chose to show up to date with the people they have added, taken out or changed. */
export function carry(shown, was, now) {
  if (!shown?.send?.notes) return shown; const old = new Map(was.people.map((p) => [p.id, p])), notes = shown.send.notes.filter((n) => { const id = /^(who-\w+)\.md$/.exec(n.note)?.[1]; return !id || now.people.some((p) => p.id === id); });
  for (const p of now.people) {
    const file = `${p.id}.md`, at = notes.findIndex((n) => n.note === file), before = old.get(p.id), as = p.danger ? 'threat' : 'cast';
    if (at < 0) { if (!before && (p.name || p.text.trim() || p.pictures.length)) notes.push({ note: file, as }); continue; }
    const e = { ...notes[at], ...(before?.danger !== p.danger ? { as } : {}) }; if (before?.known !== p.known || Boolean(before?.name) !== Boolean(p.name)) { delete e.named; delete e.unlocked; delete e.picked; delete e.pictures; } notes[at] = e;
  }
  const foes = notes.filter((n) => n.as === 'threat'); foes.slice(0, -1).forEach((n) => { n.as = 'cast'; });
  const last = notes.findIndex((n) => n.note === 'last.md'); if (last < 0 && now.last.trim() && !was.last.trim()) notes.push({ note: 'last.md', as: 'previously' }); else if (last >= 0 && !now.last.trim()) notes.splice(last, 1);
  return { ...shown, send: { ...shown.send, notes } };
}

/** made is a story from the server, or null for a new one. done(result, page) goes on to choosing what players see. */
export function storyPage({ made, type, saved, done, leave }) {
  let id = made?.id ?? null, vault = made?.vault, story = structuredClone(made?.story ?? blank(type)), timer = null, dirty = false, saving = null, latest = made;
  const status = h('span', { className: 'small quiet', role: 'status' }, made ? 'Saved' : 'Saved on this computer as you type'), people = h('div'), pics = h('div');
  const hasAny = () => story.title.trim() || story.text.trim() || story.last.trim() || story.date.trim() || story.pictures.length || story.people.some((p) => p.name.trim() || p.text.trim() || p.pictures.length);
  /** Save everything typed so far. Typing during a save starts another. */
  function save() {
    clearTimeout(timer); timer = null; if (saving) return saving; if (!dirty || (!id && !hasAny())) return Promise.resolve();
    return saving = (async () => { try { while (dirty) { dirty = false; status.textContent = 'Saving…'; const r = await api('story', { id, story }); id = r.id; vault = r.vault; latest = r; story.people.forEach((p, i) => { p.id = r.story.people[i]?.id ?? p.id; }); saved(r); } status.textContent = 'Saved'; } catch (e) { dirty = true; status.textContent = 'Not saved'; throw e; } finally { saving = null; } })();
  }
  const touch = () => { dirty = true; clearTimeout(timer); timer = setTimeout(() => save().catch((e) => say(e.message, true)), 700); };
  const field = (label, o, k, more = {}) => h('label', {}, h('span', {}, label), h('input', { type: 'text', value: o[k], oninput: (e) => { o[k] = e.target.value; touch(); }, ...more }));
  /** A box for a lot of writing. Pasting into it keeps headings, lists and paragraphs, and takes a copied picture too. */
  const area = (o, k, more) => {
    const box = h('textarea', { value: o[k], oninput: () => { o[k] = box.value; touch(); }, onpaste: (e) => {
      const html = e.clipboardData.getData('text/html'), files = images(e.clipboardData.files); if (html) { const t = plainFrom(html); if (!t) return; e.preventDefault(); if (!document.execCommand('insertText', false, t)) { box.setRangeText(t, box.selectionStart, box.selectionEnd, 'end'); box.dispatchEvent(new Event('input')); } } else if (files.length && more.pictures) { e.preventDefault(); act(() => add(more.pictures(), files))(); }
    }, ...Object.fromEntries(Object.entries(more).filter(([n]) => n !== 'pictures')) }); return box;
  };
  const images = (files) => [...files].filter((f) => /^image\/(png|jpeg|webp|gif)$/.test(f.type));

  // --------------------------------------------------------------- files
  /** Bring in a Word or text file. Its words go after anything already there. */
  async function openFile(f, k = 'text') {
    await save(); say(`Reading ${f.name}…`); const r = await api(`storyfile?name=${encodeURIComponent(f.name)}${id ? `&id=${encodeURIComponent(id)}` : ''}`, f, 'application/octet-stream'); id = r.id; vault = r.vault;
    const was = story[k].trimEnd(); if (was.length + r.text.length > 400000) throw new Error('That is too much writing for one story. Copy the part you need and paste it in.');
    story[k] = was ? `${was}\n\n${r.text}` : r.text; if (k === 'text') { tale.value = story[k]; } else { past.value = story[k]; past.closest('details').open = true; } story.pictures.push(...r.pictures.slice(0, 40 - story.pictures.length));
    const named = k === 'text' && !story.title.trim() && r.title; if (named) story.title = titleBox.querySelector('input').value = r.title; touch(); draw(); await save();
    say([was ? 'Added after what was already there.' : 'Opened.', named && 'Check the title, because players will see it.', ...r.told].filter(Boolean).join(' '));
  }
  const DOC = /\.(docx?|txt|md|markdown|pdf|odt|rtf)$/i, opener = (k, label) => fromFile('Open a file', '.docx,.txt,.md,.markdown', (f) => openFile(f, k)).map((e) => { if (e.tagName === 'BUTTON') e.setAttribute('aria-label', label); return e; });

  // ------------------------------------------------------------ pictures
  async function add(list, files) {
    const good = images(files); if (!good.length) throw new Error('Use a JPG, PNG, WebP or GIF picture.'); if (list.length + good.length > 40) throw new Error('That is too many pictures. Use up to 40 in one place.');
    if (!id) { dirty = true; if (!hasAny()) story.title = 'Untitled story'; await save(); if (story.title === 'Untitled story') { story.title = ''; dirty = true; } } let wrong = '';
    for (const f of good) try { list.push((await api(`storypicture?id=${encodeURIComponent(id)}`, f, f.type)).picture); } catch (e) { wrong = `${f.name}: ${e.message}`; }
    touch(); draw(); if (wrong) say(wrong, true);
  }
  function gallery(list, label) {
    const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', multiple: true, hidden: true, onchange: act(async () => { const f = [...file.files]; file.value = ''; if (f.length) await add(list, f); }) });
    const zone = h('div', { className: 'drop', ondragover: (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); zone.classList.add('over'); } }, ondragleave: (e) => { if (!zone.contains(e.relatedTarget)) zone.classList.remove('over'); }, ondrop: (e) => { e.preventDefault(); e.stopPropagation(); zone.classList.remove('over'); const f = [...e.dataTransfer.files]; if (f.length) act(() => add(list, f))(); } },
      list.length > 0 && h('div', { className: 'shots' }, list.map((p, i) => h('div', {}, h('img', { src: `/vault-picture?vault=${encodeURIComponent(vault)}&file=${encodeURIComponent(p)}`, alt: `Picture ${i + 1}` }), h('button', { className: 'link', 'aria-label': `Take out picture ${i + 1}`, onclick: () => { list.splice(i, 1); touch(); draw(); } }, 'Take out')))),
      h('div', { className: 'row' }, h('button', { 'aria-label': label, onclick: () => file.click() }, list.length ? 'Add more pictures' : 'Add pictures'), h('span', { className: 'small quiet' }, 'or drag them here')), file); return zone;
  }

  // -------------------------------------------------------------- people
  function person(p, i) {
    const more = h('div', { hidden: p.known }, field('Nicknames or other names to keep secret, with commas between (optional)', p, 'also', { maxLength: 200 })), n = p.name || `number ${i + 1}`;
    return h('div', { className: 'person' }, h('div', { className: 'who' }, field('Name', p, 'name', { maxLength: 80 }), h('label', {}, h('span', {}, 'What it is'), select(KINDS, p.type, (v) => { p.type = v; touch(); }))),
      h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: p.known, onchange: (e) => { p.known = e.target.checked; more.hidden = p.known; touch(); } }), h('span', {}, 'Players know this name. Leave it unticked to keep it secret.')), more,
      h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: p.danger, onchange: (e) => { story.people.forEach((x) => { x.danger = false; }); p.danger = e.target.checked; touch(); draw(); } }), h('span', {}, 'This is the danger in the story')),
      h('label', { style: 'margin-bottom:12px' }, h('span', {}, 'About them'), area(p, 'text', { rows: 3, pictures: () => p.pictures })), gallery(p.pictures, `Add pictures of ${n}`), h('button', { className: 'link', style: 'margin-top:10px', 'aria-label': `Remove ${n}`, onclick: () => { story.people.splice(i, 1); touch(); draw(); } }, 'Remove'));
  }
  function draw() {
    fill(pics, h('h2', {}, 'Pictures'), h('p', { className: 'small quiet' }, 'Maps, scenes or artwork you have the right to use. You can make a trailer without any.'), gallery(story.pictures, 'Add pictures of the story'));
    fill(people, h('h2', {}, 'People and places'), h('p', { className: 'small quiet' }, 'Optional. Each one you add can have a scene of its own.'), story.people.map(person), h('button', { disabled: story.people.length >= 60, onclick: () => { story.people.push({ id: '', name: '', type: 'npc', known: false, danger: false, also: '', text: '', pictures: [] }); touch(); draw(); people.querySelector('.person:last-of-type input')?.focus(); } }, 'Add a person or place'));
  }
  const titleBox = field('Title players will see', story, 'title', { maxLength: 120 }), past = area(story, 'last', { rows: 6, 'aria-label': 'What happened last time' });
  const tale = area(story, 'text', { className: 'tale', 'aria-label': 'Your story', placeholder: 'Six nights running, a bell has tolled from beneath the harbour…', pictures: () => story.pictures });
  draw(); const when = field('When you play (optional)', story, 'date', { maxLength: 60, placeholder: 'For example: Friday at seven' }), top = h('h2'), before = h('details', { open: Boolean(story.last), style: 'margin-top:14px' }, h('summary', {}, 'What happened last time (optional)'), h('p', { className: 'small quiet' }, 'Add this to make a “Previously on…” recap.'), past, h('div', { className: 'row', style: 'margin-top:10px' }, opener('last', 'Open a file about last time')));
  /** A recap is about what happened, so it needs only the one box. */
  function suit() { const recap = story.type === 'recap'; before.hidden = recap && !story.last.trim(); when.firstChild.textContent = recap ? 'Next session (optional)' : 'When you play (optional)'; top.textContent = recap ? 'What happened' : 'Your story'; tale.setAttribute('aria-label', top.textContent); tale.placeholder = recap ? 'The party followed the bell to the harbour, and found the ferry adrift…' : 'Six nights running, a bell has tolled from beneath the harbour…'; } suit();
  const finish = async (to) => {
    if (!story.title.trim()) { page.querySelector('input').focus(); throw new Error('Give your story a title first. Players see it on the last scene.'); }
    if (!story.text.trim() && !story.last.trim() && !story.people.some((p) => p.name.trim() || p.text.trim())) { page.querySelector('textarea').focus(); throw new Error('Write or paste your story first.'); } dirty = true; await save(); await done(latest, to);
  };
  const page = h('div', { className: 'telling', ondragover: (e) => e.preventDefault(), ondrop: (e) => { if (e.dataTransfer.files.length) { e.preventDefault(); const f = e.dataTransfer.files[0]; if (DOC.test(f.name)) act(() => openFile(f))(); else say('Drop pictures onto one of the picture boxes, or a Word or text file here.'); } } }, h('div', { className: 'cols' },
    h('section', { className: 'panel' }, top, h('div', { className: 'three' }, titleBox, when, h('label', {}, h('span', {}, 'What it is'), select(SORTS, story.type, (v) => { story.type = v; suit(); touch(); }))),
      h('div', { className: 'bring' }, h('p', { className: 'small quiet' }, 'Write or paste it here, or open a Word or text file. Secrets can stay in: nothing is shown to players until you highlight it on the next page.'), opener('text', 'Open a file with your story')),
      tale,
      before),
    h('div', { className: 'side' }, h('section', { className: 'panel' }, people), h('section', { className: 'panel' }, pics))),
  h('div', { className: 'foot' }, h('div', { className: 'row' }, h('button', { onclick: act(async () => { await save(); await leave(); }) }, '← Back'), status), h('button', { className: 'main', onclick: act(() => finish('players')) }, 'Next →')));
  return { page: [page], settle: save, finish, openFile, dirty: () => dirty || Boolean(saving) };
}

let binOpen = false;
/** The stories someone has written: open one, start the next from it, or delete it. */
export function storyList({ start, open }) {
  const box = h('div'); let sure = null; const when = (s) => new Date(s.changed).toLocaleDateString(), took = (r) => { for (const k of ['stories', 'deletedStories']) if (r[k]) start[k] = r[k]; sure = null; draw(); };
  const button = (text, s, f) => h('button', { className: 'link', 'aria-label': `${text}: ${s.title}`, onclick: act(f) }, text);
  function draw() {
    fill(box, start.stories.length > 0 && [h('h3', { style: 'margin-top:24px' }, 'Stories you\'ve written'), h('ul', { className: 'list' }, start.stories.map((s) => h('li', {}, h('button', { className: 'pick', onclick: act(async () => open(await api(`story?id=${encodeURIComponent(s.id)}`))) }, h('b', {}, s.title), h('span', {}, when(s))), h('div', { className: 'acts' },
      button('Start the next session', s, async () => { const r = await api('storynext', { id: s.id }); start.stories = r.stories; open(r); say(`This has the same people and pictures.${r.story.last ? ' The old story is now “What happened last time”.' : ''}`); }), button('Delete', s, async () => { binOpen = true; took(await api('storyremove', { id: s.id })); say(`Deleted “${s.title}”. You can put it back from the list below.`); })))))],
      start.deletedStories.length > 0 && h('details', { open: binOpen, style: 'margin-top:16px', ontoggle: (e) => { binOpen = e.currentTarget.open; } }, h('summary', {}, `Deleted stories (${start.deletedStories.length})`), h('ul', { className: 'list' }, start.deletedStories.map((s) => h('li', {}, h('b', {}, s.title), h('span', { className: 'small quiet' }, ` · ${when(s)}`), sure === s.id
        ? h('div', { className: 'row' }, h('span', { className: 'small' }, 'Its words and pictures can\'t be brought back.'), h('button', { onclick: act(async () => took(await api('storyforget', { id: s.id }))) }, 'Delete for good'), h('button', { onclick: () => { sure = null; draw(); } }, 'Keep it'))
        : h('div', { className: 'acts' }, button('Put back', s, async () => took(await api('storyrestore', { id: s.id }))), button('Delete for good', s, () => { sure = s.id; draw(); })))))));
  }
  draw(); return box;
}
