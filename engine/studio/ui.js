// Small helpers shared by the pages. Nothing is typed into a page as HTML, so a note's text can't become code.
export const $ = (s) => document.querySelector(s);
/** Make an element: h('button', { onclick }, 'Text', child). */
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && !k.startsWith('aria') && k !== 'list') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat(Infinity).filter((x) => x != null && x !== false)); return e;
}
/** Replace what is inside an element, leaving out anything false or missing. */
export const fill = (e, ...kids) => e.replaceChildren(...kids.flat(Infinity).filter((x) => x != null && x !== false));
let hush; export function say(text, bad) { const p = $('#say'); p.textContent = text; p.className = bad ? 'bad' : ''; p.hidden = !text; clearTimeout(hush); if (text) hush = setTimeout(() => { p.hidden = true; }, bad ? 9000 : 4000); }
export async function api(name, body, type) {
  const r = await fetch(`/api/${name}`, body === undefined ? {} : { method: 'POST', headers: { 'content-type': type ?? 'application/json' }, body: type ? body : JSON.stringify(body) }).catch(() => { throw new Error('Patron\'s Favour has been closed. Start it again from its window.'); });
  const d = await r.json(); if (!r.ok) throw new Error(d.error); return d;
}
/** Run something from a button: block double clicks and show what went wrong. */
export const act = (f) => async (e) => { const b = e?.currentTarget; if (b) b.disabled = true; try { await f(e); } catch (x) { say(x.message, true); } finally { if (b?.isConnected) b.disabled = false; } };

/**
 * A folder box with a Browse button. want is 'vault' to accept only Obsidian vaults, or 'folder' for any.
 * Returns the row and the browser to put on the page, and the text box itself.
 */
export function folderPicker({ label, value = '', want = 'folder', onpick = () => {}, extra }) {
  const box = h('input', { type: 'text', value, placeholder: 'Paste the folder path, or browse for it', spellcheck: false, oninput: () => onpick(box.value, true) }), browse = h('div', { hidden: true });
  const use = act(async (e) => { box.value = e.currentTarget.dataset.path; browse.hidden = true; await onpick(box.value, false); });
  const look = async (p) => {
    const r = await api(`folder?path=${encodeURIComponent(p ?? '')}`), ok = want === 'folder' || r.vault; browse.hidden = false;
    fill(browse, h('p', { className: 'small quiet', style: 'margin-top:12px' }, r.path), h('div', { className: 'row' }, r.up && h('button', { onclick: act(() => look(r.up)) }, 'Up one folder'), h('button', { disabled: !ok, className: ok ? 'main' : '', 'data-path': r.path, onclick: use }, !ok ? 'Not a vault' : want === 'vault' ? 'Use this vault' : 'Use this folder'), h('button', { onclick: () => { browse.hidden = true; } }, 'Cancel')),
      h('ul', { className: 'list folders' }, r.folders.map((f) => h('li', {}, h('button', { className: 'pick', onclick: act(() => look(f.path)) }, h('b', {}, f.name), f.vault && h('span', { className: 'good' }, 'Obsidian vault'))))));
  };
  return { box, browse, close: () => { browse.hidden = true; }, row: h('div', { className: 'row' }, h('label', { className: 'grow' }, h('span', {}, label), box), extra, h('button', { onclick: act(() => look(box.value)) }, 'Browse…')) };
}
