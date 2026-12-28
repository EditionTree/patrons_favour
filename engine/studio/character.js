// Adding a character: draw a box round them, tidy the outline, and say what moves. Everything happens on this computer.
import { bare, bounds, WORK } from '/engine/cutout.js';
import { MOST_EYES, MOST_PARTS, LONGEST_NAME, PARTS } from '/engine/figures.js';
import { waiting } from './die.js';
import { act, api, fill, h, say } from './ui.js';
import { fromFile } from './toolkit.js';

const { min, max, round, hypot } = Math, INK = ['#2f7d8f', '#8f2f6e', '#3d7a35', '#6a4fb3', '#a3541c', '#2b5fa8', '#8a6a00', '#a02f35'], TRY = 'own-0000000000', LONGEST = 2000;
const cl = (v, a = 0, b = 1) => min(b, max(a, v)), canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = max(1, round(w)); c.height = max(1, round(h)); f?.(c.getContext('2d', { willReadFrequently: true }), c); return c; };
const pixels = (c) => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;
/** A picture as text, to send. WebP keeps it small; a browser that can't make one gives a PNG. */
const packed = async (c, q = .92) => { const b = await new Promise((r) => c.toBlob(r, 'image/webp', q)), d = new Uint8Array(await b.arrayBuffer()); let o = ''; for (let i = 0; i < d.length; i += 32768) o += String.fromCharCode(...d.subarray(i, i + 32768)); return btoa(o); };

/**
 * id: a character to change, or null for a new one. done(id, characters) hears about a saved one. leave() goes back.
 * Gives the page, and close() to stop everything on it.
 */
export function characterPage({ id = null, done, leave }) {
  const C = { name: '', step: 0, pic: null, clear: false, box: [.12, .04, .88, .97], strokes: [], cut: null, eyes: [], parts: [], right: false, beast: false, cuts: .5 }, page = h('div', { className: 'making' });
  // ---- The slow sums, one at a time.
  const worker = new Worker('/engine/studio/cutter.js', { type: 'module' }), asked = new Map(); let next = 0, closed = false;
  worker.onmessage = ({ data }) => { const [ok, bad] = asked.get(data.id); asked.delete(data.id); if (data.failed) bad(new Error('That didn\'t work. Try another picture.')); else ok(data); }; worker.onerror = () => { for (const [, bad] of asked.values()) bad(new Error('This browser couldn\'t cut out the picture. Try Edge or Chrome.')); asked.clear(); };
  const ask = (does, m = {}, give = []) => new Promise((ok, bad) => { asked.set(++next, [ok, bad]); worker.postMessage({ id: next, does, ...m }, give); });

  // ---- The picture, which can be zoomed with the wheel and moved with the right button.
  const cv = h('canvas', { tabIndex: 0 }), g = cv.getContext('2d'), wait = waiting('Finding them…'), view = h('section', { className: 'panel cutting' }, cv, wait), V = { k: 1, x: 0, y: 0, far: 1 }; wait.hidden = true; let at = null, dpr = 1, held = null, painted = null;
  const fit = () => { dpr = min(2, devicePixelRatio || 1); cv.width = max(1, cv.clientWidth * dpr); cv.height = max(1, cv.clientHeight * dpr); if (!C.pic) return; V.far = min(cv.width / C.pic.width, cv.height / C.pic.height); V.k = V.far; V.x = (cv.width - C.pic.width * V.k) / 2; V.y = (cv.height - C.pic.height * V.k) / 2; draw(); };
  const zoom = (by, X = cv.width / 2, Y = cv.height / 2) => { const k = cl(V.k * by, V.far, V.far * 8), f = k / V.k; V.x = X - (X - V.x) * f; V.y = Y - (Y - V.y) * f; V.k = k; if (k === V.far) { V.x = (cv.width - C.pic.width * k) / 2; V.y = (cv.height - C.pic.height * k) / 2; } draw(); };
  const point = (e) => { const r = cv.getBoundingClientRect(), X = (e.clientX - r.left) * dpr, Y = (e.clientY - r.top) * dpr; return { X, Y, x: (X - V.x) / V.k / C.pic.width, y: (Y - V.y) / V.k / C.pic.height }; }, inside = (p) => [cl(p.x), cl(p.y)], S = (x, y) => [x * C.pic.width * V.k + V.x, y * C.pic.height * V.k + V.y];
  const watch = new ResizeObserver(() => { if (!closed && cv.clientWidth) fit(); }); watch.observe(view);

  // ---- 1. The box.
  const near = (p) => { const [a, b, c, d] = C.box, r = 14 * dpr, [x0, y0] = S(a, b), [x1, y1] = S(c, d), on = (v, w) => Math.abs(v - w) < r; const h1 = on(p.X, x0) ? 0 : on(p.X, x1) ? 2 : -1, v1 = on(p.Y, y0) ? 1 : on(p.Y, y1) ? 3 : -1, ok = p.X > x0 - r && p.X < x1 + r && p.Y > y0 - r && p.Y < y1 + r; return ok ? [h1, v1].filter((i) => i >= 0) : []; };
  // ---- 2. The brush.
  let keep = true, size = .025, cutting = null, again = false, tried = null;
  /** Cut them out with the strokes so far. Strokes made meanwhile are taken together afterwards. */
  function recut() {
    if (cutting) { again = true; return cutting; }
    return cutting = (async () => { try { do { again = false; settling.hidden = false; const r = await ask('cut', { strokes: C.strokes }); if (closed) return; took(r); } while (again); } finally { cutting = null; settling.hidden = true; } })();
  }
  function took(r) {
    C.cut = r.empty ? null : { pic: canvas(r.w, r.h, (x) => x.putImageData(new ImageData(r.px, r.w, r.h), 0, 0)), x: r.x, y: r.y, all: r.all }; show(); trial(); draw(); buttons();
  }
  /** The picture gone dark, and whoever was found standing out from it with a gold line round them. */
  function show() {
    const { width: w, height: q } = C.pic; painted = canvas(w, q, (x) => { x.drawImage(C.pic, 0, 0); x.fillStyle = 'rgba(11,6,12,.8)'; x.fillRect(0, 0, w, q); if (!C.cut) return; const { pic, x: X, y: Y } = C.cut, r = max(2, max(w, q) / 420), line = canvas(w, q, (z) => { for (let i = 0; i < 20; i++) z.drawImage(pic, X + Math.cos(i / 20 * 6.283) * r, Y + Math.sin(i / 20 * 6.283) * r); z.globalCompositeOperation = 'source-in'; z.fillStyle = '#eac268'; z.fillRect(0, 0, w, q); }); x.drawImage(line, 0, 0); x.drawImage(pic, X, Y); });
  }
  // ---- 3. What moves.
  let tool = 'look', puppet = null, chosen = -1;
  /** Their pictures for a trailer: cut to size, and facing left. to() turns a place in the whole picture into one in theirs, in thousandths of their height. */
  function dressed() {
    const [a, b, c, d] = C.cut.all, w = c - a, q = d - b, k = min(1, 1400 / q, 2600 / w), pic = canvas(w * k, q * k, (x, o) => { x.imageSmoothingQuality = 'high'; if (C.right) { x.translate(o.width, 0); x.scale(-1, 1); } x.drawImage(C.cut.pic, a - C.cut.x, b - C.cut.y, w, q, 0, 0, o.width, o.height); }), wide = w / q * 1000;
    const to = ([x, y]) => { const X = (x * C.pic.width - a) / q * 1000; return [+(C.right ? wide - X : X).toFixed(1), +((y * C.pic.height - b) / q * 1000).toFixed(1)].map((v) => cl(v, -500, 9500)); };
    let sum = 0, n = 0; const px = pixels(pic); for (let i = 3; i < px.length; i += 28) if (px[i] > 128) { sum += (i - 3) / 4 % pic.width; n++; }
    return { pic, look: { wide: +wide.toFixed(1), mid: +cl(sum / max(1, n) / pic.width * wide, 0, wide).toFixed(1), beast: C.beast, eyes: C.eyes.map(to).map(([x, y]) => [cl(x / wide), cl(y / 1000)]), parts: C.parts.map((p) => ({ kind: p.kind, cut: p.cut.map(to), at: to(p.at) })) } };
  }
  async function blackened(pic) { const px = pixels(pic), r = await ask('pierce', { px, w: pic.width, h: pic.height, cuts: C.cuts }, [px.buffer]); return canvas(pic.width, pic.height, (x) => x.putImageData(new ImageData(r.px, pic.width, pic.height), 0, 0)); }
  /** Where a loop crosses the figure, which is where the piece joins the rest. */
  function joint(loop) {
    const { pic, x: X, y: Y } = C.cut, x = pic.getContext('2d', { willReadFrequently: true }), px = x.getImageData(0, 0, pic.width, pic.height).data, dots = loop.flatMap((p, i) => { const q = loop[(i + 1) % loop.length]; return Array.from({ length: 12 }, (_, k) => [p[0] + (q[0] - p[0]) * k / 12, p[1] + (q[1] - p[1]) * k / 12]); }), on = dots.map(([a, b]) => { const u = round(a * C.pic.width - X), v = round(b * C.pic.height - Y); return u >= 0 && v >= 0 && u < pic.width && v < pic.height && px[(v * pic.width + u) * 4 + 3] > 128; });
    let best = [], run = []; for (let i = 0; i < dots.length * 2; i++) { if (on[i % dots.length]) { run.push(dots[i % dots.length]); if (run.length > best.length && run.length <= dots.length) best = [...run]; } else run = []; } const from = best.length ? best : loop; return [0, 1].map((k) => from.reduce((n, p) => n + p[k], 0) / from.length);
  }
  const thin = (l) => { const far = 70; if (l.length <= far) return l; return Array.from({ length: far }, (_, i) => l[floorAt(i / far * l.length)]); }, floorAt = Math.floor;

  function draw() {
    if (!C.pic || closed) return; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.imageSmoothingQuality = 'high'; const [x0, y0] = S(0, 0), w = C.pic.width * V.k, q = C.pic.height * V.k, line = (dots) => { g.beginPath(); dots.forEach((p, i) => i ? g.lineTo(...S(...p)) : g.moveTo(...S(...p))); };
    if (C.step === 0) { g.drawImage(C.pic, x0, y0, w, q); if (C.clear) return; const [a, b, c, d] = C.box, [X, Y] = S(a, b), [X1, Y1] = S(c, d); g.fillStyle = 'rgba(11,6,12,.7)'; g.beginPath(); g.rect(x0, y0, w, q); g.rect(X, Y, X1 - X, Y1 - Y); g.fill('evenodd'); g.strokeStyle = g.fillStyle = '#eac268'; g.lineWidth = 2 * dpr; g.strokeRect(X, Y, X1 - X, Y1 - Y); for (const i of [X, (X + X1) / 2, X1]) for (const j of [Y, (Y + Y1) / 2, Y1]) if (i !== (X + X1) / 2 || j !== (Y + Y1) / 2) { g.beginPath(); g.arc(i, j, 6 * dpr, 0, 7); g.fill(); } return; }
    if (C.step === 1) {
      if (painted) g.drawImage(painted, x0, y0, w, q); g.lineCap = g.lineJoin = 'round'; for (const s of C.strokes.slice(C.shown ?? C.strokes.length)) { g.strokeStyle = s.keep ? 'rgba(169,214,160,.65)' : 'rgba(245,161,147,.65)'; g.lineWidth = s.size * max(C.pic.width, C.pic.height) * V.k; line(s.dots.length > 1 ? s.dots : [s.dots[0], s.dots[0]]); g.stroke(); }
      if (at && !held?.move) { g.strokeStyle = keep ? '#a9d6a0' : '#f5a193'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(at.X, at.Y, max(3, size * max(C.pic.width, C.pic.height) * V.k / 2), 0, 7); g.stroke(); } return;
    }
    const l = g.createRadialGradient(x0 + w / 2, y0 + q * .45, 0, x0 + w / 2, y0 + q / 2, max(w, q) * .75); for (const [k, c] of [[0, '#ffe9a8'], [.35, '#fbc765'], [.75, '#d17f2f'], [1, '#6d2f12']]) l.addColorStop(k, c); g.fillStyle = l; g.fillRect(x0, y0, w, q); if (!C.cut) return;
    const [a, b, c, d] = C.cut.all, [X, Y] = S(a / C.pic.width, b / C.pic.height); if (puppet) { g.save(); g.translate(X, Y); if (C.right) { g.translate((c - a) * V.k, 0); g.scale(-1, 1); } g.drawImage(puppet, 0, 0, (c - a) * V.k, (d - b) * V.k); g.restore(); }
    C.parts.forEach((p, i) => { const on = i === chosen; g.strokeStyle = INK[i]; g.fillStyle = `${INK[i]}${on ? '40' : '22'}`; g.lineWidth = (on ? 3.5 : 2) * dpr; g.setLineDash([9 * dpr, 6 * dpr]); line(p.cut); g.closePath(); g.fill(); g.stroke(); g.setLineDash([]); const [u, v] = S(...p.at); g.fillStyle = '#1a0b08'; g.beginPath(); g.arc(u, v, 8 * dpr, 0, 7); g.fill(); g.strokeStyle = '#fff3d2'; g.lineWidth = 2.5 * dpr; g.stroke(); });
    if (held?.loop) { g.strokeStyle = INK[C.parts.length]; g.lineWidth = 3 * dpr; line(held.loop); g.stroke(); } for (const e of C.eyes) { const [u, v] = S(...e); g.fillStyle = '#ffcd82'; g.strokeStyle = '#1a0b08'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(u, v, 6 * dpr, 0, 7); g.fill(); g.stroke(); }
  }
  // ---- The mouse, for all three.
  cv.addEventListener('contextmenu', (e) => e.preventDefault()); cv.addEventListener('wheel', (e) => { if (!C.pic) return; e.preventDefault(); const p = point(e); zoom(Math.exp(-e.deltaY * .0015), p.X, p.Y); at = point(e); draw(); }, { passive: false });
  cv.addEventListener('pointerdown', (e) => {
    if (!C.pic || busy) return; cv.setPointerCapture(e.pointerId); const p = point(e); at = p; if (e.button) { held = { move: [p.X - V.x, p.Y - V.y] }; return; }
    if (C.step === 0 && !C.clear) { const n = near(p), [x, y] = inside(p); held = n.length ? { edges: n } : { from: [x, y] }; }
    if (C.step === 1) { C.shown ??= C.strokes.length; held = { stroke: { keep, size, dots: [inside(p)] } }; C.strokes.push(held.stroke); }
    if (C.step === 2) { const pin = C.parts.findIndex((q) => { const [u, v] = S(...q.at); return hypot(u - p.X, v - p.Y) < 14 * dpr; }); if (pin >= 0) { chosen = pin; held = { pin }; } else if (tool === 'loop' && C.parts.length < MOST_PARTS) held = { loop: [inside(p)] }; else if (tool === 'eyes') { const k = C.eyes.findIndex((q) => { const [u, v] = S(...q); return hypot(u - p.X, v - p.Y) < 12 * dpr; }); if (k >= 0) C.eyes.splice(k, 1); else if (C.eyes.length < MOST_EYES) C.eyes.push(inside(p)); side(); trial(); } } draw();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!C.pic) return; const p = point(e); at = p; if (C.step === 0) { const n = held ? [] : near(p); cv.style.cursor = n.length === 2 ? (n.includes(0) === n.includes(1) ? 'nwse-resize' : 'nesw-resize') : n.length ? n[0] % 2 ? 'ns-resize' : 'ew-resize' : 'crosshair'; } else cv.style.cursor = C.step === 1 ? 'none' : tool === 'look' ? 'default' : 'crosshair';
    if (held?.move) { V.x = p.X - held.move[0]; V.y = p.Y - held.move[1]; } if (held?.edges) for (const i of held.edges) C.box[i] = i < 2 ? min(cl(i ? p.y : p.x), C.box[i + 2] - .05) : max(cl(i === 3 ? p.y : p.x), C.box[i - 2] + .05);
    if (held?.from) { const [x, y] = inside(p), [a, b] = held.from; if (Math.abs(x - a) > .05 && Math.abs(y - b) > .05) C.box = [min(a, x), min(b, y), max(a, x), max(b, y)]; }
    for (const l of [held?.stroke?.dots, held?.loop]) if (l) { const [x, y] = inside(p), [a, b] = l.at(-1); if (hypot((x - a) * C.pic.width, (y - b) * C.pic.height) * V.k > 3 * dpr) l.push([+x.toFixed(4), +y.toFixed(4)]); } if (held?.pin >= 0) C.parts[held.pin].at = inside(p); draw();
  });
  const up = () => {
    const was = held; held = null; if (was?.stroke) { buttons(); const n = C.strokes.length; recut().then(() => { if (C.strokes.length === n || !cutting) C.shown = null; draw(); }, (e) => say(e.message, true)); }
    if (was?.loop) { const l = thin(was.loop), box = l.reduce(([a, b, c, d], [x, y]) => [min(a, x), min(b, y), max(c, x), max(d, y)], [1, 1, 0, 0]); if (l.length > 5 && (box[2] - box[0]) * C.pic.width * (box[3] - box[1]) * C.pic.height > 200) { C.parts.push({ kind: ['head', 'strike', 'arm', 'leg', 'leg'].find((k, i, all) => C.parts.filter((p) => p.kind === k).length < all.filter((z) => z === k).length) ?? 'sway', cut: l, at: joint(l) }); chosen = C.parts.length - 1; tool = 'look'; side(); trial(); } } if (was?.pin >= 0) trial(); draw();
  }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { at = null; draw(); });
  const undo = () => { if (C.step !== 1 || !C.strokes.length || held) return; C.strokes.pop(); C.shown = null; buttons(); recut().catch((e) => say(e.message, true)); };
  const keys = (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !e.target.closest?.('input[type=text]')) { e.preventDefault(); undo(); } }; document.addEventListener('keydown', keys);

  // ---- Trying them out, in the same drawing the video uses.
  const stage = h('iframe', { src: '/engine/page.html?trial', title: 'Preview', tabIndex: -1 }), modes = { puppet: 'Shadow puppet', place: 'In a place', book: 'Storybook' }, tabs = h('div', { className: 'kinds' }); let mode = 'place', timer, plays = 0, ready = null, turn = 0;
  stage.addEventListener('load', () => { const d = stage.contentDocument, st = d.createElement('style'); st.textContent = 'html,body{height:100%;overflow:hidden}canvas{width:100%!important;height:100%!important;display:block}'; d.head.append(st); trial(); });
  const scenes = { puppet: { effect: 'puppets', play: 'attack', lead: 'knight', other: TRY, behind: 'hills', lamp: 'amber', seconds: 6.5 }, place: { effect: 'backdrop', place: 'ruins', who: TRY, stand: 'middle', near: 'middle', seconds: 7 }, book: { effect: 'book', book: { title: '', place: 'mountains', front: 'meadow', left: TRY }, bookFor: 2, seconds: 6 } };
  function trial() { clearTimeout(timer); timer = setTimeout(() => attempt().catch(() => {}), 250); }
  async function attempt() {
    if (closed || !C.cut || C.step === 0) return; const mine = ++turn, { pic, look } = dressed(), key = `${C.right} ${C.cuts}`; if (tried?.cut !== C.cut || tried.key !== key) { const p = await blackened(pic); if (mine !== turn || closed) return; puppet = p; tried = { cut: C.cut, key }; draw(); }
    const w = stage.contentWindow; for (let i = 0; i < 100 && !w?.trial; i++) await new Promise((r) => setTimeout(r, 50)); if (!w?.trial || mine !== turn || closed) return; const image = `people/${turn}.webp`, dark = `people/${turn}-puppet.webp`;
    ready = null; await w.trial({ fps: 30, style: 'mysterious', transition: 'cut', people: { [TRY]: { label: C.name || 'You', image, puppet: dark, ...look } }, scenes: [{ id: 'try', captions: [], fadeIn: 0, fadeOut: 0, ...scenes[mode] }] }, { [image]: pic, [dark]: puppet }); if (mine !== turn) return; ready = scenes[mode].seconds; stage.hidden = false;
  }
  const tick = (t) => { if (closed) return; if (ready && !held && !cutting) { plays ||= t; try { stage.contentWindow.draw(0, min(ready - .02, (t - plays) / 1000 % (ready + 1.2))); } catch { /* it is being changed */ } } requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  function modeTabs() { fill(tabs, Object.entries(modes).map(([k, label]) => h('button', { 'aria-pressed': String(mode === k), onclick: () => { mode = k; plays = 0; modeTabs(); trial(); } }, label))); }

  // ---- The page around it.
  const stages = h('ol', { className: 'stages' }), aside = h('aside'), settling = h('p', { className: 'small quiet', role: 'status', hidden: true }, 'Settling the edge…'), row = h('div', { className: 'tools' }); let busy = false, sure = false, first = null, warned = false;
  const name = h('input', { type: 'text', maxLength: LONGEST_NAME, placeholder: 'For example: Captain Vey', oninput: () => { C.name = name.value; buttons(); } });
  const work = async (text, f) => { busy = true; wait.hidden = false; wait.querySelector('p')?.replaceChildren(text); buttons(); try { return await f(); } finally { busy = false; wait.hidden = true; buttons(); } };
  function go(n) { C.step = n; if (n === 1 && mode === 'puppet') mode = 'place'; if (n === 2) { mode = 'puppet'; tool = 'look'; } plays = 0; at = null; side(); fit(); trial(); }
  /** Open a picture, make it a sensible size, and see whether anything is behind them. */
  async function open(f) {
    const im = new Image(), url = URL.createObjectURL(f); try { im.src = url; await im.decode(); } catch { throw new Error('That picture can\'t be opened. Use a JPG, PNG, WebP or GIF.'); } finally { URL.revokeObjectURL(url); } if (im.naturalWidth < 60 || im.naturalHeight < 60) throw new Error('That picture is too small. Use one at least a few hundred dots high.');
    const k = min(1, LONGEST / max(im.naturalWidth, im.naturalHeight)); C.pic = canvas(im.naturalWidth * k, im.naturalHeight * k, (x, c) => { x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); }); const big = pixels(C.pic); C.clear = bare(big); if (C.clear) { const b = bounds(big, C.pic.width, C.pic.height); if (!b) throw new Error('There is nothing in that picture.'); C.cut = { pic: C.pic, x: 0, y: 0, all: b }; return; }
    const s = WORK / max(C.pic.width, C.pic.height), small = canvas(C.pic.width * min(1, s), C.pic.height * min(1, s), (x, c) => { x.imageSmoothingQuality = 'high'; x.drawImage(C.pic, 0, 0, c.width, c.height); }), px = pixels(small); await ask('open', { big, W: C.pic.width, H: C.pic.height, small: px, w: small.width, h: small.height }, [big.buffer, px.buffer]);
  }
  async function choose(f) { Object.assign(C, { box: [.12, .04, .88, .97], strokes: [], shown: null, cut: null, eyes: [], parts: [] }); painted = puppet = tried = first = null; await work('Opening it…', () => open(f)); if (!C.name) { name.value = C.name = ''; } go(0); }
  const find = () => work('Finding them…', async () => { const box = C.box.join(); if (first !== box) { await ask('find', { box: C.box }); first = box; } const r = await ask('cut', { strokes: C.strokes }); if (r.empty) throw new Error('Nobody was found in that box. Draw it a little bigger, or choose a clearer picture.'); C.shown = null; took(r); go(1); });
  const save = () => work('Saving them…', async () => {
    if (!C.name.trim()) { name.focus(); throw new Error('Give them a name first.'); } const { pic, look } = dressed(), dark = await blackened(pic), small = canvas(180, 320, (x) => { x.fillStyle = '#26202e'; x.fillRect(0, 0, 180, 320); x.imageSmoothingQuality = 'high'; const k = min(pic.width > pic.height * .62 ? 172 / pic.width * (C.beast ? 1.25 : 1) : 9, 300 / pic.height), w = pic.width * k, q = pic.height * k; x.drawImage(pic, (180 - w) / 2, 320 - q - (320 - q) * .16, w, q); });
    const r = await api('character', { id, name: C.name, look, recipe: { box: C.box, strokes: C.strokes, eyes: C.eyes, parts: C.parts, right: C.right, cuts: C.cuts }, pictures: { picture: await packed(C.pic), image: await packed(pic), puppet: await packed(dark, .8), small: await packed(small, .85) } }); await done(r.id, r.characters);
  });
  const pickFile = (label) => fromFile(label, 'image/png,image/jpeg,image/webp,image/gif', (f) => choose(f));
  const range = (label, value, a, b, step, f) => h('label', {}, h('span', {}, label), h('input', { type: 'range', min: a, max: b, step, value, oninput: (e) => f(Number(e.target.value)) }));
  const select = (label, list, value, f) => h('label', {}, h('span', {}, label), h('select', { onchange: (e) => f(e.target.value) }, list.map(([k, t]) => h('option', { value: k, selected: k === value }, t))));
  const preview = h('section', { className: 'panel tryout' }, h('h3', {}, 'How they\'ll look'), tabs, h('div', { className: 'stage' }, stage)), back = h('button', {}), on = h('button', { className: 'main' }), zooms = h('div', { className: 'row zooms' }, h('button', { 'aria-label': 'Zoom in', onclick: () => zoom(1.5) }, '+'), h('button', { 'aria-label': 'Zoom out', onclick: () => zoom(1 / 1.5) }, '−'), h('span', { className: 'small quiet' }, 'Or use the mouse wheel. Drag with the right button to move around.')), panel = h('div');
  back.addEventListener('click', () => { if (busy) return; if (C.step === 0) { if (!C.pic || sure || id) return leave(); sure = true; back.textContent = 'Leave without saving'; return; } go(C.clear ? 0 : C.step - 1); }); on.addEventListener('click', act(async () => { if (busy) return; if (C.step === 0) return C.clear ? go(2) : find(); if (C.step === 1) { await cutting; if (!C.cut) throw new Error('There is nobody left. Undo a stroke or two.'); return go(2); } await save(); }));
  function buttons() {
    if (closed) return; back.textContent = C.step ? 'Back' : 'Cancel'; sure = false; on.textContent = C.step === 0 ? C.clear ? 'Next' : 'Cut them out' : C.step === 1 ? 'Looks right' : 'Save character'; on.hidden = !C.pic; on.disabled = busy; back.disabled = busy;
    if (C.step === 1) fill(row, h('button', { disabled: !C.strokes.length, onclick: undo }, 'Undo'), h('button', { disabled: !C.strokes.length, onclick: () => { C.strokes = []; C.shown = null; buttons(); recut().catch((e) => say(e.message, true)); } }, 'Start again'));
  }
  function side() {
    fill(stages, (C.clear ? ['Name them', null, 'Make them move'] : ['Draw a box', 'Tidy the outline', 'Make them move']).map((t, i) => t && h('li', { 'aria-current': i === C.step ? 'step' : null }, h('b', {}, C.clear && i ? 2 : i + 1), t))); view.classList.toggle('empty', !C.pic); drop.hidden = Boolean(C.pic); zooms.hidden = !C.pic || (C.step === 0 && C.clear); preview.hidden = C.step === 0; preview.classList.toggle('early', C.step === 2); modeTabs();
    const tips = h('section', { className: 'panel' }, h('h3', {}, 'Pictures that work best'), h('p', { className: 'small quiet' }, 'The whole figure, head to foot, on a plain background. One with nothing behind it already works straight away.'), h('p', { className: 'small quiet', style: 'margin:0' }, 'Use a picture you made, or one you have permission to use. It stays on this computer. Think about what it gives away too, because the spoiler filter only reads words.'));
    if (!C.pic) fill(panel, h('section', { className: 'panel' }, h('h2', {}, 'Add a character'), h('p', { style: 'margin-bottom:0' }, 'Cut someone out of your own picture, and they can stand in a scene, step into the storybook, appear on a card or become a shadow puppet.')), tips);
    else if (C.step === 0) fill(panel, h('section', { className: 'panel' }, h('h2', {}, 'Who is it?'), h('p', {}, C.clear ? 'This picture has nothing behind them, so they\'re already cut out.' : 'Draw a box around the character. Keep it close, but leave in everything that belongs to them, such as a sword or a cloak.'), h('label', {}, h('span', {}, 'Their name'), name), h('div', { className: 'row', style: 'margin-top:14px' }, pickFile('Choose another picture'))), tips);
    else if (C.step === 1) fill(panel, h('section', { className: 'panel' }, h('h2', {}, 'Tidy the outline'), h('p', {}, 'Paint roughly over anything it got wrong. The edge settles by itself.'), h('div', { className: 'tools' }, [[true, 'Keep this', 'good'], [false, 'Remove this', 'bad']].map(([k, t, c]) => h('button', { 'aria-pressed': String(keep === k), onclick: () => { keep = k; side(); } }, h('i', { className: `dot ${c}` }), t))), range('Brush size', size, .006, .09, .001, (v) => { size = v; }), row, settling));
    else fill(panel, h('section', { className: 'panel' }, h('h2', {}, 'Make them move'), h('p', {}, 'As a shadow puppet they already glide, bob and lean. To bend something too, draw a loop around it. The pin goes where it joins the body, and you can drag it.'),
      C.parts.map((p, i) => h('div', { className: 'part' }, h('i', { className: 'dot', style: `background:${INK[i]}` }), h('select', { 'aria-label': `What part ${i + 1} is`, onfocus: () => { chosen = i; draw(); }, onchange: (e) => { p.kind = e.target.value; trial(); } }, Object.entries(PARTS).map(([k, { label }]) => h('option', { value: k, selected: k === p.kind }, label))), h('button', { 'aria-label': `Remove part ${i + 1}`, onclick: () => { C.parts.splice(i, 1); chosen = -1; side(); draw(); trial(); } }, 'Remove'))),
      h('button', { className: 'wide', disabled: C.parts.length >= MOST_PARTS, 'aria-pressed': String(tool === 'loop'), onclick: () => { tool = tool === 'loop' ? 'look' : 'loop'; side(); draw(); } }, tool === 'loop' ? 'Now draw a loop on the picture' : C.parts.length ? 'Add another moving part' : 'Add a moving part'),
      h('div', { className: 'duo' }, select('They face', [['left', 'Left'], ['right', 'Right']], C.right ? 'right' : 'left', (v) => { C.right = v === 'right'; trial(); }), select('They are', [['person', 'A person'], ['beast', 'A creature']], C.beast ? 'beast' : 'person', (v) => { C.beast = v === 'beast'; trial(); })),
      range('Light through the cuts', C.cuts, 0, 1, .05, (v) => { C.cuts = v; trial(); }), h('div', { className: 'row', style: 'margin-top:12px' }, h('button', { 'aria-pressed': String(tool === 'eyes'), onclick: () => { tool = tool === 'eyes' ? 'look' : 'eyes'; side(); draw(); } }, tool === 'eyes' ? 'Done' : 'Mark their eyes'), h('span', { className: 'small quiet grow' }, tool === 'eyes' ? 'Click each eye. Click it again to remove it.' : 'Optional. Lets their eyes glow in the dark before you see them.')), h('label', { style: 'margin-top:14px' }, h('span', {}, 'Their name'), name)));
    buttons();
  }
  const chooser = pickFile('Choose a picture'); chooser[0].className = 'main'; const drop = h('div', { className: 'drop' }, h('p', {}, 'Drop a picture here'), h('div', { className: 'row' }, chooser)); view.append(drop);
  view.addEventListener('dragover', (e) => { e.preventDefault(); view.classList.add('over'); }); view.addEventListener('dragleave', () => view.classList.remove('over')); view.addEventListener('drop', (e) => { e.preventDefault(); view.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f && C.step === 0 && !busy) choose(f).catch((x) => say(x.message, true)); });
  const ends = h('div', { className: 'ends' }, back, on); fill(aside, panel, preview, ends); fill(page, stages, h('div', { className: 'work' }, h('div', { className: 'left' }, view, zooms), aside)); stage.hidden = true; side();
  if (id) work('Opening them…', async () => {
    const r = await api(`character?id=${id}`), blob = await (await fetch(`/character/${id}/picture?${r.made}`)).blob(), q = r.recipe ?? {}; await open(blob); Object.assign(C, { name: r.name, box: q.box ?? C.box, strokes: q.strokes ?? [], eyes: q.eyes ?? [], parts: q.parts ?? [], right: Boolean(q.right), cuts: q.cuts ?? .5 }); name.value = r.name;
  }).then(() => C.clear ? go(2) : find()).catch((e) => { say(e.message, true); side(); });
  return { nodes: [page], /** Says yes the first time it is asked, so leaving takes two clicks. */
    unsaved: () => { const ask = Boolean(C.pic) && !warned; warned = true; return ask; }, close: () => { closed = true; worker.terminate(); watch.disconnect(); clearTimeout(timer); document.removeEventListener('keydown', keys); } };
}
