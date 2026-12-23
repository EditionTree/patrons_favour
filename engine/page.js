// Runs in the browser. Exposes ready (a promise) and shot(sceneIndex, seconds) for render.mjs.
import { W, H, g, cv, ss, wash, finish, LOOK, setLook } from './draw.js';
import { onrestore } from './shaders.js';
import { EFFECTS, forget } from './effects.js';
const pictures = new Map();
const load = (src) => { if (!pictures.has(src)) pictures.set(src, new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(`Can't open picture: ${src}`)); i.src = '/project/' + src.split('/').map(encodeURIComponent).join('/'); })); return pictures.get(src); };
let scenes; onrestore(() => window.redraw?.());
/** Read the storyboard again, after a change. */
window.reload = () => window.ready = (async () => {
  const board = await (await fetch('/storyboard.json', { cache: 'no-store' })).json(); setLook(board); const f = LOOK.font;
  await Promise.all([`40px ${f.body}`, ...(f.italic ? [`italic 40px ${f.body}`] : []), `40px ${f.caps}`].map((x) => document.fonts.load(x)));
  const next = await Promise.all(board.scenes.map(async (s) => {
    const I = {}; for (const k of ['image', 'backdrop', 'mask', 'emblem']) if (s[k]) I[k] = await load(s[k]);
    if (s.images) I.images = await Promise.all(s.images.map(load)); return { s, I };
  }));
  forget(); scenes = next;
})();
window.reload().catch(() => {});
window.draw = (n, u) => {
  const { s, I } = scenes[n]; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none'; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  EFFECTS[s.effect](s, u, s.seconds, I);
  const a = s.fadeIn ?? .9, b = s.fadeOut ?? .8; if (a) wash(1 - ss(u, 0, a)); if (b) wash(ss(u, s.seconds - b, s.seconds)); finish(u);
};
window.shot = async (n, u) => {
  window.draw(n, u);
  const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', .93)), d = new Uint8Array(await blob.arrayBuffer()); let o = ''; for (let i = 0; i < d.length; i += 32768) o += String.fromCharCode(...d.subarray(i, i + 32768)); return btoa(o);
};
