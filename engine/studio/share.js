// The last step: getting a finished trailer to the players.
import { act, api, fill, h, say } from './ui.js';
const size = (n) => n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`, CROPS = [['', 'Follow the camera'], ['left', 'Left side'], ['middle', 'Middle'], ['right', 'Right side']];
const pick = (label, list, value, set) => h('label', {}, h('span', {}, label), h('select', { onchange: (e) => set(e.target.value) }, list.map(([v, t]) => h('option', { value: v, selected: v === value }, t))));

/** view() is the trailer as it stands. make(what) runs a job and ends when it does. busy is the job's progress to show, or null. */
export function sharePage({ view, make, progress, running, crop, words }) {
  const v = () => view(), scenes = () => v().board.scenes, title = scenes().find((s) => s.effect === 'title'), label = (s, i) => [i, `${i + 1}. ${(s.title ?? s.captions?.filter((c) => !c.silent)[0]?.text ?? 'No words').replace(/\n/g, ' ').slice(0, 44)}`];
  const save = (what, name) => { const f = v().shared[what]; return [h('div', { className: 'row' }, h('a', { href: `/share/${what}?save`, download: name }, h('button', { className: 'main', tabIndex: -1 }, 'Save it')), h('button', { onclick: act(() => api('reveal', { what })) }, 'Show in folder'), h('span', { className: 'small quiet' }, size(f.size)))]; };
  const boxes = {}, card = (id, name, about) => { const body = h('div'); boxes[id] = body; return h('section', { className: 'panel ship' }, h('h2', {}, name), h('p', { className: 'quiet small' }, about), body); };
  const go = (what, text, again) => { const f = v().shared[what]; return h('button', { className: f && !f.stale ? '' : 'main', disabled: Boolean(running()), onclick: act(async () => { try { await make(what); say('It\'s ready.'); } finally { draw(); } }) }, f ? again : text); };
  // Previews are drawn by the same code that makes the video, in a small frame of its own.
  const frame = (shape, paint) => {
    const e = h('iframe', { title: shape === 'phone' ? 'Phone preview' : 'Poster preview', src: `/engine/page.html?frame=${shape}`, tabIndex: -1 }), shown = h('canvas', { role: 'img', 'aria-label': shape === 'phone' ? 'How this scene looks on a phone' : 'How the poster looks' }), box = h('div', { className: `peek ${shape}` }, e, shown); let ready = false;
    e.addEventListener('load', async () => { for (let i = 0; i < 200 && !e.contentWindow?.draw; i++) await new Promise((r) => setTimeout(r, 50)); try { await e.contentWindow.ready; ready = true; e.contentWindow.redraw = show; show(); } catch (x) { say(x.message, true); } });
    const show = () => { if (ready && e.isConnected) try { paint(e.contentWindow); const c = e.contentDocument.getElementById('c'), k = Math.min(1, box.clientWidth * Math.max(1, devicePixelRatio) / c.width); shown.width = c.width * k; shown.height = c.height * k; const x = shown.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, shown.width, shown.height); } catch { /* the graphics card stopped, and will ask again */ } }; return { box, show, win: () => ready ? e.contentWindow : null, reload: async () => { if (ready) { await e.contentWindow.reload(); show(); } } };
  };
  let at = Math.max(0, scenes().findIndex((s) => s.image)), base = at; const poster = { title: title?.title ?? '', subtitle: title?.subtitle ?? '', date: title?.date ?? '' };
  const phone = frame('phone', (w) => w.still(at)), sheet = frame('poster', (w) => w.poster(base, poster)), turn = h('div'), steps = (n) => { at = (at + n + scenes().length) % scenes().length; turned(); phone.show(); };
  const turned = () => { const s = scenes()[at], wide = s.effect === 'backdrop' || (['room', 'flow'].includes(s.effect) && s.image); fill(turn, h('div', { className: 'row turn' }, h('button', { 'aria-label': 'Scene before', onclick: () => steps(-1) }, '‹'), h('span', { className: 'small' }, `Scene ${at + 1} of ${scenes().length}`), h('button', { 'aria-label': 'Next scene', onclick: () => steps(1) }, '›')), wide ? pick('Part of the picture to show', CROPS, s.phone ?? '', act(async (x) => { await crop(s.id, x); await phone.reload(); draw(); })) : h('p', { className: 'small quiet' }, 'This scene is laid out again to fit.')); };
  const text = (k, name) => h('label', {}, h('span', {}, name), h('input', { type: 'text', maxLength: 120, value: poster[k], oninput: (e) => { poster[k] = e.target.value; sheet.show(); } }));
  const nodes = [h('div', { className: 'ships' },
    card('small', 'For Discord', 'Discord takes files of up to 20 MB from people without a paid plan. This keeps the picture as good as it can be within that.'),
    h('section', { className: 'panel ship' }, h('h2', {}, 'For phones'), h('p', { className: 'quiet small' }, 'A tall version that fills a phone, for messages, stories and shorts. Look through the scenes first.'), h('div', { className: 'beside' }, phone.box, h('div', {}, turn, boxes.phone = h('div')))),
    h('section', { className: 'panel ship' }, h('h2', {}, 'Poster'), h('p', { className: 'quiet small' }, 'A picture to post or print, about 18 by 27 cm.'), h('div', { className: 'beside' }, sheet.box, h('div', {}, pick('Scene behind it', scenes().map(label), base, (x) => { base = Number(x); sheet.show(); }), text('title', 'Title'), text('subtitle', 'Line below'), text('date', 'Date'),
      boxes.print = h('button', { className: 'main', onclick: act(async () => { const w = sheet.win(); if (!w) throw new Error('The preview is still loading.'); w.poster(base, poster); await words(await w.picture(), poster); draw(); say('Your poster is saved.'); }) }, 'Make the poster'), boxes.poster = h('div'))))),
  h('p', { className: 'small quiet' }, `They are also in ${v().folder}. Share only trailer.mp4, trailer-discord.mp4, trailer-phone.mp4 and poster.jpg. The other files there contain spoilers.`)];
  const old = (f) => f?.stale && h('p', { className: 'bad small' }, 'You have changed the trailer since this was made.');
  function draw() {
    const { small, phone: tall, poster: page, wide } = v().shared, job = running(), limit = v().discord;
    fill(boxes.small, job === 'small' ? progress() : wide.size <= limit ? [h('p', {}, 'Your trailer is already small enough. Send it as it is.'), save('wide', 'trailer.mp4')] : [old(small), small && !small.stale && [h('video', { controls: true, src: `/share/small?at=${small.made}` }), save('small', 'trailer-discord.mp4')], h('p', {}, go('small', 'Make a smaller copy', 'Make it again'))]);
    fill(boxes.phone, job === 'phone' ? progress() : [old(tall), tall && !tall.stale && save('phone', 'trailer-phone.mp4'), h('p', {}, go('phone', 'Make the phone version', 'Make it again')), !tall && h('p', { className: 'small quiet' }, 'This takes about as long as the trailer did.')]);
    boxes.print.className = page ? '' : 'main'; boxes.print.textContent = page ? 'Make it again' : 'Make the poster'; fill(boxes.poster, page && h('div', { style: 'margin-top:14px' }, save('poster', 'poster.jpg')));
  }
  turned(); draw(); return { nodes, draw };
}
