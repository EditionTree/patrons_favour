// Props and sounds for one scene of the trailer Studio.
import { ARRIVALS, MOST, PROPS, shapes, SIZES, SPOTS, spotFor } from '/engine/props.js';
import { LIMIT, nameOf } from '/engine/drawing.js';
import { READY } from '/engine/ready.js';
import { SOUNDS, WHEN } from '/engine/sounds.js';
import { act, h } from './ui.js';

const own = (name) => !Object.hasOwn(SOUNDS, name);
/** Where the browser finds a sound. */
export const soundSource = (name) => own(name) ? `/project/${name}` : `/sfx/${name}.ogg`;
const text = (s) => [s.title, s.subtitle, ...(s.captions ?? []).map((c) => c.text)].filter(Boolean).join(' ');
/** The choices, with the ones the scene's words bring to mind first. No AI: each has a list of words. */
const suited = (all, s) => { const t = text(s), is = ([, x]) => Boolean(x.words?.test(t)); return Object.entries(all).map((e) => [...e, is(e)]).sort((a, b) => b[2] - a[2]); };
function icon(p) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 200 200'); svg.setAttribute('aria-hidden', 'true');
  for (const s of shapes(p)) for (const [d, fill] of [[s.edge, 'var(--bg)'], ...s.lines.map((l) => [l, 'none']), ...(s.glow ? [[s.glow, 'var(--gold)']] : [])]) { const e = document.createElementNS(NS, 'path'); e.setAttribute('d', d); e.setAttribute('fill', fill); svg.append(e); }
  return svg;
}
const pick = (label, list, value, onchange) => h('label', {}, h('span', {}, label), h('select', { onchange: (e) => onchange(e.target.value) }, list.map(([id, name]) => h('option', { value: id, selected: id === value }, name))));
export const fromFile = (label, accept, use) => { const file = h('input', { type: 'file', accept, hidden: true, onchange: act(async () => { const f = file.files[0]; file.value = ''; if (f) await use(f); }) }); return [h('button', { onclick: () => file.click() }, label), file]; };
/** What a prop or a sound is called on screen. */
export const propName = (p) => p.image ? 'Your picture' : PROPS[p.name]?.label ?? p.name, soundName = (x) => SOUNDS[x.name]?.label ?? x.label ?? 'Your sound';

export function propsPanel({ scene: s, change, view, upload }) {
  const list = s.props ?? [], [, dx, dy] = SPOTS[spotFor(s)], full = list.length >= MOST;
  const add = (p) => change((x) => { const n = (x.props ??= []).length, spot = SPOTS[spotFor(s)]; x.props.push({ ...p, x: Math.max(200, Math.min(1720, spot[1] + [0, -420, 420, -210, 210, 0][n % 6] * (spot[1] > 1400 ? -1 : 1))), y: spot[2], size: s.effect === 'title' || spotFor(s) === 'topright' ? SIZES.small[1] : SIZES.medium[1], arrive: 'fade' }); });
  const where = (p) => Object.entries(SPOTS).find(([, [, x, y]]) => x === (p.x ?? dx) && y === (p.y ?? dy))?.[0] ?? '', big = (p) => Object.entries(SIZES).find(([, [, n]]) => n === (p.size ?? 380))?.[0] ?? '';
  const card = (p, k) => { const name = propName(p), set = (f) => change((x) => f(x.props[k])); return h('div', { className: 'thing' },
    h('div', { className: 'top' }, p.image ? h('img', { src: `/project/${p.image}`, alt: '' }) : PROPS[p.name] && icon(PROPS[p.name]), h('b', {}, name), h('button', { 'aria-label': `Remove ${name}`, onclick: () => change((x) => { x.props.splice(k, 1); if (!x.props.length) delete x.props; }) }, 'Remove')),
    h('div', { className: 'set' }, pick('Where', [...(where(p) ? [] : [['', 'Where you put it']]), ...Object.entries(SPOTS).map(([id, [l]]) => [id, l])], where(p), (v) => v && set((y) => { [, y.x, y.y] = SPOTS[v]; })), pick('Size', [...(big(p) ? [] : [['', 'As it is']]), ...Object.entries(SIZES).map(([id, [l]]) => [id, l])], big(p), (v) => v && set((y) => { y.size = SIZES[v][1]; })), pick('Appears', Object.entries(ARRIVALS).filter(([id]) => !p.image || id !== 'draw'), p.arrive ?? 'fade', (v) => set((y) => { y.arrive = v; })))); };
  return h('div', { className: 'kit' }, list.map(card), list.length > 0 && h('p', { className: 'small quiet' }, 'Drag a prop in the preview to move it.'),
    full ? h('p', { className: 'small quiet' }, `A scene can hold ${MOST} props.`) : [h('h3', {}, 'Add a prop'), h('div', { className: 'shelf' }, suited(PROPS, s).map(([id, p, suits]) => h('button', { className: suits ? 'suits' : '', title: suits ? 'Suits the words in this scene' : '', onclick: () => add({ name: id }) }, icon(p), p.label))), h('div', { className: 'row' }, fromFile('Add your own', 'image/png,image/webp,image/jpeg,image/gif', async (f) => add({ image: await upload('picture', f) }))), h('p', { className: 'small quiet', style: 'margin-top:8px' }, 'Your own works best as a PNG with a see-through background. Only use pictures you have the right to.')]);
}

/** Drawn effects: the ready-made ones, and any that the GM's own AI has drawn. */
export function effectsPanel({ scene: s, change, play, ask }) {
  const list = s.drawings ?? [], near = (v, all) => Object.keys(all).find((k) => all[k] === v) ?? '', WHERE = { left: -480, middle: 0, right: 480 }, BIG = { small: .6, normal: 1, large: 1.5 }, SOLID = { faint: .4, half: .7, full: 1 };
  const card = (d, k) => { const name = nameOf(d), set = (key, all, none) => (v) => { if (v) change((x) => { if (all[v] === none) delete x.drawings[k][key]; else x.drawings[k][key] = all[v]; }); }, one = (label, key, all, names, none) => { const on = near(d[key] ?? none, all); return pick(label, [...(on ? [] : [['', 'As it is']]), ...Object.keys(all).map((id, i) => [id, names[i]])], on, set(key, all, none)); }; return h('div', { className: 'thing' },
    h('div', { className: 'top' }, h('b', {}, name), h('button', { 'aria-label': `Remove ${name}`, onclick: () => change((x) => { x.drawings.splice(k, 1); if (!x.drawings.length) delete x.drawings; }) }, 'Remove')),
    h('div', { className: 'set' }, one('Where', 'x', WHERE, ['Left', 'Middle', 'Right'], 0), one('Size', 'size', BIG, ['Small', 'Normal', 'Large'], 1), one('Strength', 'strength', SOLID, ['Faint', 'Half', 'Full'], 1))); };
  return h('div', { className: 'kit' }, list.map(card), list.length >= LIMIT.drawings ? h('p', { className: 'small quiet' }, `A scene can hold ${LIMIT.drawings} effects.`) : [h('h3', {}, 'Add an effect'), h('p', { className: 'small quiet' }, 'These move, so the scene plays when you add one.'),
    h('ul', { className: 'heard' }, suited(READY, s).filter(([id]) => !list.some((d) => d.ready === id)).map(([id, x, suits]) => h('li', { title: suits ? 'Suits the words in this scene' : '' }, h('span', { className: suits ? 'suits' : '' }, x.label, h('small', { className: 'quiet', style: 'display:block' }, x.about.replace(/^./, (c) => c.toUpperCase()))), h('button', { 'aria-label': `Add ${x.label}`, onclick: act(async () => { await change((y) => { (y.drawings ??= []).push({ ready: id }); }); play(); }) }, 'Add'))))],
    h('h3', { style: 'margin-top:16px' }, 'Something else in mind?'), h('p', { className: 'small quiet' }, 'Your own AI can draw it from a description, such as “a claw scratching at the inside of the door”.'), h('button', { className: 'link', onclick: ask }, 'Ask your AI to draw it'));
}

export function soundsPanel({ scene: s, change, view, hear, upload }) {
  const list = s.sounds ?? [], name = soundName;
  const add = (id, label) => change((x) => { const d = SOUNDS[id]; (x.sounds ??= []).push({ name: id, when: d?.long ? 'scene' : 'words', gain: d?.gain ?? 0, ...(label ? { label } : {}) }); });
  const card = (x, k) => { const set = (f) => change((y) => f(y.sounds[k])); return h('div', { className: 'thing' },
    h('div', { className: 'top' }, h('b', {}, name(x)), h('button', { 'aria-label': `Hear ${name(x)}`, onclick: () => hear(x.name, x.gain) }, 'Hear it'), h('button', { 'aria-label': `Remove ${name(x)}`, onclick: () => change((y) => { y.sounds.splice(k, 1); if (!y.sounds.length) delete y.sounds; }) }, 'Remove')),
    h('div', { className: 'set' }, pick('Plays', [...(x.when ? [] : [['', `After ${x.at ?? 0} seconds`]]), ...Object.entries(WHEN)], x.when ?? '', (v) => v && set((y) => { y.when = v; })), h('label', {}, h('span', {}, 'Volume'), h('input', { type: 'range', min: -24, max: 12, step: 1, value: x.gain ?? 0, onchange: (e) => { const v = Number(e.target.value); hear(x.name, v); set((y) => { y.gain = v; }); } })))); };
  const groups = [...new Set(Object.values(SOUNDS).map((x) => x.group))], all = suited(SOUNDS, s), row = ([id, x, suits]) => h('li', {}, h('span', { className: suits ? 'suits' : '' }, x.label), h('button', { 'aria-label': `Hear ${x.label}`, onclick: () => hear(id, x.gain) }, 'Hear it'), h('button', { 'aria-label': `Add ${x.label}`, onclick: () => add(id) }, 'Add')), hits = all.filter((e) => e[2]);
  return h('div', { className: 'kit' }, list.map(card), h('h3', {}, 'Add a sound'),
    hits.length > 0 && [h('p', { className: 'small quiet', style: 'margin:8px 0 0' }, 'Suits the words in this scene'), h('ul', { className: 'heard' }, hits.map(row))],
    groups.map((g) => { const some = all.filter((e) => !e[2] && e[1].group === g); return some.length > 0 && [h('p', { className: 'small quiet', style: 'margin:8px 0 0' }, g), h('ul', { className: 'heard' }, some.map(row))]; }),
    view.sounds.length > 0 && [h('p', { className: 'small quiet', style: 'margin:8px 0 0' }, 'Sounds you added'), h('ul', { className: 'heard' }, view.sounds.map((x, n) => h('li', {}, h('span', {}, `Your sound ${n + 1} (${x.seconds.toFixed(1)} s)`), h('button', { onclick: () => hear(x.file, 0) }, 'Hear it'), h('button', { onclick: () => add(x.file, `Your sound ${n + 1}`) }, 'Add'))))],
    h('div', { className: 'row', style: 'margin-top:10px' }, fromFile('Add your own', 'audio/*', async (f) => add(await upload('sound', f), f.name.replace(/\.\w+$/, '').slice(0, 60)))), h('p', { className: 'small quiet', style: 'margin-top:8px' }, 'Only use sounds you have the right to.'));
}

/** Move props by dragging them in the preview. */
export function dragProps(frame, { ready, scene, still, moved }) {
  const w = frame.contentWindow, c = w.document.getElementById('c'); let held = null;
  const spot = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 1920, (e.clientY - r.top) / r.height * 1080]; };
  c.addEventListener('pointerdown', (e) => { if (!ready()) return; const [x, y] = spot(e), n = scene(), k = w.propAt(n, x, y); if (k < 0) return; held = { n, k, x, y, was: w.propPlace(n, k), to: null }; c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing'; e.preventDefault(); });
  c.addEventListener('pointermove', (e) => { const [x, y] = spot(e); if (!held) { c.style.cursor = ready() && w.propAt(scene(), x, y) >= 0 ? 'grab' : ''; return; } const lim = (v, top) => Math.round(Math.max(0, Math.min(top, v))); held.to = [lim(held.was[0] + x - held.x, 1920), lim(held.was[1] + y - held.y, 1080)]; w.nudge(held.n, held.k, ...held.to); still(); });
  const drop = () => { const d = held; held = null; c.style.cursor = ''; if (d?.to && d.n === scene()) moved(d.k, ...d.to); }; c.addEventListener('pointerup', drop); c.addEventListener('pointercancel', drop);
}
