// Runs in the browser. Exposes ready (a promise) and shot(sceneIndex, seconds) for render.mjs.
import { W, H, SHARP, g, cv, canvas, ss, wash, finish, fog, LOOK, setLook } from './draw.js';
import { onrestore } from './shaders.js';
import { cast, EFFECTS, forget, show, titleBlock } from './effects.js';
import { artOf, enrol, ROOMY } from './figures.js';
import { KINDS, PLACES } from './backdrops.js';
import { FACE } from './card-art.js';
import { LEAVES } from './book-art.js';
import { bookAt, isBook } from './book.js';
import { skin } from './puppet-art.js';
import { box, OWN, propAt } from './prop-art.js';
import { joins, STYLES } from './styles.js';
import { readAt } from './timing.js';
import { inked, PARTS } from './trace.js';
const pictures = new Map();
const load = (src, from = '/project/') => { if (!pictures.has(src)) pictures.set(src, new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(`Can't open picture: ${src}`)); i.src = from + src.split('/').map(encodeURIComponent).join('/'); })); return pictures.get(src); };
let scenes, board; onrestore(() => window.redraw?.());
/** Read the storyboard again, after a change. */
window.reload = () => window.ready = (async () => {
  const got = await fetch('/storyboard.json', { cache: 'no-store' }); if (!got.ok) throw new Error('There is no trailer open.'); await open(await got.json());
})();
/** Show scenes that aren't in a trailer, to try out a character. given holds pictures by file name. */
window.trial = (b, given) => window.ready = (async () => { for (const k of pictures.keys()) if (k.startsWith('people/')) pictures.delete(k); for (const [k, v] of Object.entries(given)) pictures.set(k, Promise.resolve(v)); await open(b); })();
async function open(b) {
  enrol(b.people); setLook(b); const f = LOOK.font;
  await Promise.all([`40px ${f.body}`, ...(f.italic ? [`italic 40px ${f.body}`] : []), `40px ${f.caps}`, '40px CinzelBold'].map((x) => document.fonts.load(x)));
  const next = await Promise.all(b.scenes.map(async (s, n) => {
    const I = {}; for (const k of ['image', 'backdrop', 'mask', 'emblem']) if (s[k]) I[k] = await load(s[k]);
    if (s.images) I.images = await Promise.all(s.images.map((f) => load(f)));
    if (s.effect === 'backdrop') { const P = PLACES[s.place], [A, B, C, M] = await Promise.all(KINDS.map((k) => k === '' || k === '-map' || P.near ? load(`backdrops/${s.place}${k}.webp`, '/engine/') : null)); I.place = { A, B: B ?? A, C: C ?? A, M }; }
    if (s.who && ROOMY.includes(s.effect)) cast(s.who, await load(...artOf(s.who)));
    if (s.effect === 'cards') await Promise.all((s.cards ?? []).map(async (c) => { if (c.way === 'down') return; if (c.image) FACE.set(c.image, await load(c.image)); else if (c.who) FACE.set(c.who, await load(...artOf(c.who))); else if (c.place) FACE.set(c.place, await load(`backdrops/${c.place}.webp`, '/engine/')); }));
    if (isBook(s)) { const { place, image, left, right } = s.book; I.book = bookAt(b, n); for (const [k, src, from] of [[place, `backdrops/${place}.webp`, '/engine/'], [image, image], ...[left, right].map((w) => w ? [w, ...artOf(w)] : [w])]) if (k) LEAVES.set(k, await load(src, from)); }
    if (s.effect === 'puppets') await Promise.all([s.lead, s.other].filter(Boolean).map(async (w) => skin(w, await load(...artOf(w, 'puppet')))));
    for (const p of s.props ?? []) if (p.image) OWN.set(p.image, await load(p.image)); return { s, I };
  }));
  forget(); scenes = next; board = b;
}
if (!new URLSearchParams(location.search).has('trial')) window.reload().catch(() => {});
let under;
function paint(n, u) {
  const { s, I } = scenes[n], { enter, leave, seconds } = joins(board, n); LOOK.dawn = enter === 'fade' ? 1 : .02; LOOK.off = leave === 'blend' || leave === 'turn' ? Math.min(.6, seconds) : 0;
  g.setTransform(SHARP, 0, 0, SHARP, 0, 0); g.globalAlpha = 1; g.filter = 'none'; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); show(s, u, I);
}
window.draw = (n, u) => {
  const { s } = scenes[n], { enter, leave, seconds: T } = joins(board, n);
  if (enter === 'blend' && u < T) { paint(n - 1, scenes[n - 1].s.seconds + u); under ??= canvas(cv.width, cv.height); const x = under.getContext('2d'); x.drawImage(cv, 0, 0); paint(n, u); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1 - ss(u, 0, T); g.drawImage(under, 0, 0); g.restore(); } else paint(n, u);
  const a = enter === 'fade' ? s.fadeIn ?? .9 : 0, b = leave === 'fade' ? s.fadeOut ?? .8 : 0; if (a) wash(1 - ss(u, 0, a)); if (b) wash(ss(u, s.seconds - b, s.seconds));
  const tint = (STYLES[board.style] ?? STYLES.mysterious).tints[0]; if (enter === 'mist') fog(u, 1 - ss(u, 0, T), tint); if (leave === 'mist') fog(u - s.seconds, ss(u, s.seconds - T, s.seconds), tint); finish(u, inked(s) ? .3 + .7 * ss(u, PARTS.alive[0] * s.inkFor, s.inkFor) : 1); // paper is bright to its edges
};
/** A poster: one scene without its words, with the title across the bottom. words is { title, subtitle, date }. */
window.poster = (n, words) => {
  const { s, I } = scenes[n], bare = s.effect === 'ink' ? 'page' : s.effect, { coldAt, dustAt, begins, ...kept } = s, x = { ...kept, effect: bare, bare: true, captions: [], lights: s.lights?.map(({ outAt, ...l }) => l), props: s.props?.map((p) => ({ ...p, at: 0, arrive: 'fade' })) }, u = readAt(s); if (x.arrive !== 'shadow') delete x.arrive; LOOK.dawn = .02; LOOK.off = 0;
  g.setTransform(SHARP, 0, 0, SHARP, 0, 0); g.globalAlpha = 1; g.filter = 'none'; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); EFFECTS[bare](x, u, s.seconds, I); finish(u);
  const said = { title: String(words.title ?? '').trim() || ' ', subtitle: String(words.subtitle ?? '').trim(), date: String(words.date ?? '').trim() }, tall = titleBlock(said, -1, 1e6, 0, 1, 126), top = Math.max(H * .3, H - 110 - tall);
  const q = g.createLinearGradient(0, top - 340, 0, H); q.addColorStop(0, 'rgba(4,2,6,0)'); q.addColorStop(Math.min(.9, 340 / (H - top + 340)), 'rgba(4,2,6,.72)'); q.addColorStop(1, 'rgba(4,2,6,.95)'); g.fillStyle = q; g.fillRect(0, 0, W, H); titleBlock(said, 1e5, 1e6, top, 1, 126);
};
/** For dragging props in the Studio: which one is at a point, and moving it without saving. */
window.propAt = (n, x, y) => scenes ? propAt(scenes[n].s, x, y) : -1;
window.propPlace = (n, i) => { const s = scenes[n].s, b = box(s, s.props[i]); return [b.x, b.y]; };
window.nudge = (n, i, x, y) => { Object.assign(scenes[n].s.props[i], { x, y }); };
/** A scene at its best moment. */
window.still = (n) => window.draw(n, readAt(scenes[n].s));
window.picture = () => new Promise((r) => cv.toBlob(r, 'image/jpeg', SHARP > 1 ? .97 : .93));
window.shot = async (n, u, words) => {
  LOOK.film = true; try { if (words) window.poster(n, words); else window.draw(n, u); } finally { LOOK.film = false; }
  const blob = await window.picture(), d = new Uint8Array(await blob.arrayBuffer()); let o = ''; for (let i = 0; i < d.length; i += 32768) o += String.fromCharCode(...d.subarray(i, i + 32768)); return btoa(o);
};
