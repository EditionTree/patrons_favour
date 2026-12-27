// A campaign's look: keeping one from a trailer, and looking after the ones already kept.
import { act, api, fill, h, say } from './ui.js';

const sentence = (list) => list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
/** What a saved look brings besides the mood, pace and voice, which show in their own lists. */
export const brings = (l) => l.brings.length ? `Also brings ${sentence(l.brings)}.` : 'Its mood, pace and voice are filled in below.';

/** Keep the open trailer's look for next time. before() finishes saving first. took(result) hears about the new list. */
export function lookSaver({ before, took }) {
  const body = h('div'), box = h('details', { className: 'keeps', ontoggle: act(async () => { if (box.open) await load(); }) }, h('summary', {}, 'Keep this look for next time'), body); let made = false;
  async function load() { await before(); show(await api('looks')); }
  function show(r) {
    const last = r.looks.find((l) => l.id === r.last), name = h('input', { type: 'text', maxLength: 60, value: last?.name ?? '', placeholder: 'For example: your campaign\'s name' }), picture = h('input', { type: 'checkbox' }), button = h('button', { className: 'main' }), same = () => r.looks.find((l) => l.name.toLowerCase() === name.value.trim().toLowerCase());
    const label = () => { button.textContent = same() ? `Replace “${same().name}”` : 'Keep this look'; }; name.addEventListener('input', () => { made = false; label(); }); label();
    button.addEventListener('click', act(async () => { await before(); const x = await api('keeplook', { id: same()?.id ?? null, name: name.value, picture: picture.checked }); made = true; await took(x); show(x); say('Kept. It will be ready when you make your next trailer.'); }));
    fill(body, h('p', { className: 'small quiet' }, 'This keeps the mood, pace, voice, lettering and music, and the title card\'s props, sounds and subtitle. The title and date stay with this trailer.'), h('label', {}, h('span', {}, 'Name'), name),
      r.picture && (r.allowed ? h('label', { className: 'check', style: 'margin:12px 0 0' }, picture, h('span', {}, 'Keep the title card\'s picture too. Players will see it at the end of every trailer with this look.'), h('img', { className: 'tiny', src: `/project/${r.picture}`, alt: 'The title card\'s picture' })) : h('p', { className: 'small quiet' }, 'The title card\'s picture came from a secret note you unlocked for this trailer only, so it isn\'t kept.')),
      h('div', { className: 'row', style: 'margin-top:12px' }, button, made && h('span', { className: 'small good' }, 'Kept')));
  }
  return box;
}

let open = false;
/** Rename or delete the looks already kept. changed() redraws the page around it. */
export function lookList({ start, changed }) {
  const box = h('div'); let naming = null, sure = null; const took = (r) => { start.looks = r.looks; naming = sure = null; changed(); }, link = (text, l, f) => h('button', { className: 'link', 'aria-label': `${text}: ${l.name}`, onclick: f }, text);
  function row(l) {
    if (naming === l.id) { const name = h('input', { type: 'text', maxLength: 60, value: l.name, 'aria-label': 'Name' }); queueMicrotask(() => name.focus()); return h('li', {}, h('form', { onsubmit: (e) => { e.preventDefault(); act(async () => took(await api('renamelook', { id: l.id, name: name.value })))(); } }, name, h('div', { className: 'row', style: 'margin-top:8px' }, h('button', { className: 'main', type: 'submit' }, 'Save'), h('button', { type: 'button', onclick: () => { naming = null; draw(); } }, 'Cancel')))); }
    if (sure === l.id) return h('li', {}, h('b', {}, l.name), h('div', { className: 'row' }, h('span', { className: 'small' }, 'This can\'t be undone. Trailers already made with it stay as they are.'), h('button', { onclick: act(async () => { took(await api('forgetlook', { id: l.id })); say(`Deleted “${l.name}”.`); }) }, 'Delete for good'), h('button', { onclick: () => { sure = null; draw(); } }, 'Keep it')));
    return h('li', {}, h('b', {}, l.name), h('div', { className: 'acts' }, link('Rename', l, () => { naming = l.id; draw(); }), link('Delete', l, () => { sure = l.id; draw(); })));
  }
  function draw() { fill(box, start.looks.length > 0 && h('details', { open, style: 'margin-top:20px', ontoggle: (e) => { open = e.currentTarget.open; } }, h('summary', {}, `Your saved looks (${start.looks.length})`), h('ul', { className: 'list' }, start.looks.map(row)))); }
  draw(); return box;
}
