// The trailers someone has made: open one, or rename, copy or delete it.
import { act, api, fill, h, say } from './ui.js';

let shown = false; // whether the deleted ones are in view
export function trailersPanel({ start, settle, open, closed }) {
  const box = h('section', { className: 'panel' }); let naming = null, sure = null;
  const took = (r) => { for (const k of ['projects', 'deleted']) if (r[k]) start[k] = r[k]; naming = sure = null; draw(); };
  const button = (text, title, f) => h('button', { className: 'link', 'aria-label': `${text}: ${title}`, onclick: f }, text), when = (p) => new Date(p.changed).toLocaleDateString();
  const focus = (id) => box.querySelector(`[data-id="${CSS.escape(id)}"] .pick`)?.focus();
  const rename = (p) => {
    const name = h('input', { type: 'text', value: p.title, maxLength: 80, 'aria-label': 'Name' }), stop = () => { naming = null; draw(); focus(p.id); };
    const keep = act(async () => { took(await api('rename', { id: p.id, name: name.value })); focus(p.id); }); queueMicrotask(() => { name.focus(); name.select(); });
    return h('form', { onsubmit: (e) => { e.preventDefault(); keep(); }, onkeydown: (e) => { if (e.key === 'Escape') stop(); } }, name, h('div', { className: 'row', style: 'margin-top:8px' }, h('button', { className: 'main', type: 'submit' }, 'Save'), h('button', { type: 'button', onclick: stop }, 'Cancel')), h('p', { className: 'small quiet' }, 'This changes the name in your list, not the title players see. Leave it empty to use the title.'));
  };
  const row = (p) => h('li', { 'data-id': p.id }, naming === p.id ? rename(p) : [h('button', { className: 'pick', onclick: act(() => open(p.id)) }, h('b', {}, p.title), h('span', {}, `${when(p)} · ${p.id}`)), h('div', { className: 'acts' },
    button('Rename', p.title, () => { naming = p.id; draw(); }), button('Copy', p.title, act(async () => { await settle(); const r = await api('copy', { id: p.id }); took(r); focus(r.id); say('Copied. The copy has everything but the finished video.'); })),
    button('Delete', p.title, act(async () => { await settle(); const r = await api('remove', { id: p.id }); shown = true; took(r); if (r.closed) closed(); say(`Deleted “${p.title}”. You can put it back from the list below.`); })))]);
  const gone = (p) => h('li', {}, h('b', {}, p.title), h('span', { className: 'small quiet' }, ` · ${when(p)}`), sure === p.id
    ? h('div', { className: 'row' }, h('span', { className: 'small' }, 'Its scenes, recordings and video can\'t be brought back.'), h('button', { onclick: act(async () => { took(await api('forget', { id: p.id })); say('Deleted for good.'); }) }, 'Delete for good'), h('button', { onclick: () => { sure = null; draw(); } }, 'Keep it'))
    : h('div', { className: 'acts' }, button('Put back', p.title, act(async () => { const r = await api('restore', { id: p.id }); took(r); focus(r.id); })), button('Delete for good', p.title, () => { sure = p.id; draw(); })));
  function draw() {
    const { projects, deleted } = start;
    fill(box, h('h2', {}, 'Carry on with one'), projects.length ? h('ul', { className: 'list' }, projects.map(row)) : h('p', { className: 'quiet' }, 'Trailers you make will be listed here.'),
      deleted.length > 0 && h('details', { open: shown, style: 'margin-top:20px', ontoggle: (e) => { shown = e.currentTarget.open; } }, h('summary', {}, `Deleted (${deleted.length})`), h('p', { className: 'small quiet' }, 'These still take up space until you delete them for good.'), h('ul', { className: 'list' }, deleted.map(gone))));
  }
  draw(); return box;
}
