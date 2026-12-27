// Draws fortune cards being dealt onto a cloth and turned over. When each thing happens is in cards.js.
import { PLACES } from './backdrops.js';
import { cardAt, turnsAt, usualName } from './cards.js';
import { canvas, cl, filmed, floorShade, g, H, LOOK, motes, noiseTile, rng, SHARP, ss, TALL, type, W, wander } from './draw.js';
import { strokes } from './prop-art.js';
import { isLabel } from './timing.js';
const { sin, cos, PI, hypot } = Math, CW = 600, CH = 1020;
/** Pictures for the cards, by figure, place or file name. */
export const FACE = new Map();
let made = new Map(); const once = (key, f) => { if (!made.has(key)) made.set(key, f()); return made.get(key); };
/** Forget drawn cards when the storyboard is read again. The cloth and the backs stay. */
export const forgetCards = () => { made = new Map([...made].filter(([k]) => !k.startsWith('face'))); };
const GOLD = ['#8a5f22', '#e9c878', '#fff2c4', '#d3a24a', '#7d551d'];
const gold = (x, a = 0, b = 0, c = CW, d = CH) => { const q = x.createLinearGradient(a, b, c, d); GOLD.forEach((v, i) => q.addColorStop(i / 4, v)); return q; };
const round = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); }, star = (x, a, b, r, n = 4, thin = .32, turn = 0) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const k = i % 2 ? r * thin : r, q = i * PI / n - PI / 2 + turn; x.lineTo(a + cos(q) * k, b + sin(q) * k); } x.closePath(); x.fill(); };
/** The window a card's picture is seen through, with a pointed arch. */
const arch = (x, m = 0) => { const l = 62 + m, r = CW - 62 - m, t = 74 + m, b = 838 - m; x.beginPath(); x.moveTo(l, b); x.lineTo(l, t + 170); x.bezierCurveTo(l, t + 70, CW / 2 - 90, t + 45, CW / 2, t); x.bezierCurveTo(CW / 2 + 90, t + 45, r, t + 70, r, t + 170); x.lineTo(r, b); x.closePath(); };
const SKIES = [['#0d1838', '#2d4470', '#c9a25a'], ['#2a0a18', '#7a2230', '#e8a35c'], ['#0d2621', '#2c5a4a', '#d9b866'], ['#1f1036', '#553a7c', '#e0b070'], ['#2c1508', '#8a4a1c', '#f0c070']];
/** Rays, a halo and stars for a figure or an emblem to stand before. */
function sky(x, n) {
  const [a, b, c] = SKIES[n % SKIES.length], r = rng(n + 3), my = 370, q = x.createRadialGradient(CW / 2, my, 40, CW / 2, my, 620); q.addColorStop(0, c); q.addColorStop(.3, b); q.addColorStop(1, a); x.fillStyle = q; x.fillRect(0, 0, CW, CH);
  x.save(); x.translate(CW / 2, my); for (let i = 0; i < 32; i++) { x.rotate(PI / 16); x.fillStyle = i % 2 ? 'rgba(255,226,150,.17)' : 'rgba(255,226,150,.08)'; x.beginPath(); x.moveTo(-5, -170); if (i % 2) { x.lineTo(-34, -760); x.lineTo(34, -760); } else { x.quadraticCurveTo(-46, -330, 0, -560); x.quadraticCurveTo(46, -330, 5, -170); } x.lineTo(5, -170); x.fill(); } x.restore();
  x.strokeStyle = gold(x); x.lineWidth = 5; x.beginPath(); x.arc(CW / 2, my, 176, 0, 7); x.stroke(); x.lineWidth = 2; for (const d of [190, 160]) { x.beginPath(); x.arc(CW / 2, my, d, 0, 7); x.stroke(); } x.fillStyle = 'rgba(255,236,180,.13)'; x.beginPath(); x.arc(CW / 2, my, 160, 0, 7); x.fill();
  x.fillStyle = '#ffe9b0'; for (let i = 0; i < 26; i++) { const X = 80 + r() * 440, Y = 110 + r() * 560; if (hypot(X - CW / 2, Y - my) > 215) { x.globalAlpha = .35 + .6 * r(); star(x, X, Y, 4 + 9 * r() ** 2); } } x.globalAlpha = 1;
}
const hills = (x, n) => { const r = rng(n + 40), top = (X, i) => 690 + i * 55 - 26 * sin(X * .012 + r1[i]) - 14 * sin(X * .031 + r1[i] * 3), r1 = [r() * 6, r() * 6, r() * 6]; [['rgba(20,12,24,.55)', 0], ['rgba(14,8,14,.8)', 1], ['#0b070b', 2]].forEach(([c, i]) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, CH); for (let X = 0; X <= CW; X += 8) x.lineTo(X, top(X, i)); x.lineTo(CW, CH); x.fill(); }); };
const card = (f) => { const k = SHARP * (TALL ? 1.05 : .72) * 1.12; return canvas(Math.round(CW * k), Math.round(CH * k), (x) => { x.scale(k, k); x.imageSmoothingQuality = 'high'; round(x, 0, 0, CW, CH, 30); x.clip(); f(x, k); }); };
const wear = (x, seed, a = .16) => { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'overlay'; x.globalAlpha = a * .6; x.fillStyle = x.createPattern(noiseTile(seed), 'repeat'); x.fillRect(0, 0, 9999, 9999); x.restore(); const q = x.createRadialGradient(CW / 2, CH / 2, 360, CW / 2, CH / 2, 640); q.addColorStop(0, 'rgba(40,16,4,0)'); q.addColorStop(1, 'rgba(40,16,4,.5)'); x.fillStyle = q; x.fillRect(0, 0, CW, CH); };
const corner = (x, f) => { for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { x.save(); x.translate(a > 0 ? 0 : CW, b > 0 ? 0 : CH); x.scale(a, b); f(); x.restore(); } };
/** The back that every card shares: a die in a ring of stars, the same either way up. */
const back = () => once('back', () => card((x) => {
  const q = x.createRadialGradient(CW / 2, CH / 2, 60, CW / 2, CH / 2, 640); q.addColorStop(0, '#43285a'); q.addColorStop(.6, '#25123a'); q.addColorStop(1, '#130821'); x.fillStyle = q; x.fillRect(0, 0, CW, CH); x.strokeStyle = 'rgba(222,178,96,.16)'; x.lineWidth = 2;
  for (let i = -12; i < 24; i++) { x.beginPath(); x.moveTo(i * 60, 0); x.lineTo(i * 60 + CH * .577, CH); x.moveTo(i * 60, CH); x.lineTo(i * 60 + CH * .577, 0); x.stroke(); }
  x.fillStyle = '#25123a'; x.beginPath(); x.arc(CW / 2, CH / 2, 214, 0, 7); x.fill(); x.strokeStyle = x.fillStyle = gold(x); x.lineWidth = 9; round(x, 20, 20, CW - 40, CH - 40, 18); x.stroke(); x.lineWidth = 2.5; round(x, 37, 37, CW - 74, CH - 74, 10); x.stroke();
  for (const [r, w] of [[214, 6], [200, 2], [142, 2]]) { x.lineWidth = w; x.beginPath(); x.arc(CW / 2, CH / 2, r, 0, 7); x.stroke(); } for (let i = 0; i < 16; i++) { const a = i * PI / 8; star(x, CW / 2 + cos(a) * 171, CH / 2 + sin(a) * 171, i % 2 ? 8 : 17); }
  for (const d of [-1, 1]) { star(x, CW / 2, CH / 2 + d * 330, 46, 8, .42); x.lineWidth = 3; x.beginPath(); x.arc(CW / 2, CH / 2 + d * 330, 60, 0, 7); x.stroke(); star(x, CW / 2 - 130, CH / 2 + d * 390, 15); star(x, CW / 2 + 130, CH / 2 + d * 390, 15); } corner(x, () => { x.lineWidth = 4; x.beginPath(); x.arc(38, 38, 74, 0, PI / 2); x.stroke(); star(x, 66, 66, 19); });
  emblem(x, 'd20', CW / 2, CH / 2, 220, '#25123a'); wear(x, 61);
}));
/** One of the line drawings, in gold. */
function emblem(x, name, X, Y, size, fill) {
  x.save(); x.translate(X, Y); x.scale(size / 200, size / 200); x.translate(-100, -100); x.lineJoin = x.lineCap = 'round'; const shine = gold(x, 0, 0, 200, 200);
  for (const s of strokes(name)) { x.fillStyle = fill; x.fill(s.edge.path); x.strokeStyle = shine; x.lineWidth = 3.4; x.stroke(s.edge.path); x.lineWidth = 1.9; for (const l of s.lines) x.stroke(l.path); if (s.glow) { const [a, b] = s.light, q = x.createRadialGradient(a, b, 2, a, b, 70); q.addColorStop(0, 'rgba(255,200,100,.6)'); q.addColorStop(1, 'rgba(255,150,50,0)'); x.fillStyle = q; x.fillRect(a - 70, b - 70, 140, 140); x.fillStyle = '#ffdf95'; x.fill(s.glow); } } x.restore();
}
const face = (c, i) => once(`face ${JSON.stringify([c, i, LOOK.font.caps])}`, () => card((x) => {
  const q = x.createLinearGradient(0, 0, CW, CH); q.addColorStop(0, '#eadbb6'); q.addColorStop(.5, '#f4e8c9'); q.addColorStop(1, '#dcc695'); x.fillStyle = q; x.fillRect(0, 0, CW, CH); const im = FACE.get(c.who ?? c.place ?? c.image), n = [...(c.who ?? c.prop ?? '')].reduce((a, v) => a + v.charCodeAt(0), 0);
  x.save(); arch(x); x.clip();
  if (c.who && im) { sky(x, n); hills(x, n); const h = Math.min(690, 470 * im.height / im.width), w = h * im.width / im.height, y = 822 - h, own = canvas(im.width, im.height, (z, a, b) => { z.drawImage(im, 0, 0); z.globalCompositeOperation = 'source-atop'; const s = z.createLinearGradient(0, 0, 0, b); s.addColorStop(0, 'rgba(255,220,150,.1)'); s.addColorStop(1, 'rgba(20,6,16,.5)'); z.fillStyle = s; z.fillRect(0, 0, a, b); }); x.shadowColor = 'rgba(255,220,150,.75)'; x.shadowBlur = 26 * SHARP; x.drawImage(own, CW / 2 - w / 2, y, w, h); x.shadowBlur = 0; }
  else if (c.prop) { sky(x, n); hills(x, n); emblem(x, c.prop, CW / 2, 395, 400, 'rgba(24,12,20,.86)'); }
  else if (im) { const W0 = CW - 124, H0 = 764, k = Math.max(W0 / im.width, H0 / im.height) * 1.02, mid = c.place ? PLACES[c.place].focus / 1000 * im.width : im.width / 2, w = im.width * k; x.filter = c.place && PLACES[c.place].dark ? 'brightness(.8) sepia(.25)' : 'sepia(.25)'; x.drawImage(im, Math.min(62, Math.max(CW - 62 - w, CW / 2 - mid * k)), 74 + H0 / 2 - im.height * k / 2, w, im.height * k); x.filter = 'none'; const v = x.createRadialGradient(CW / 2, 430, 180, CW / 2, 450, 520); v.addColorStop(0, 'rgba(20,8,4,0)'); v.addColorStop(1, 'rgba(20,8,4,.6)'); x.fillStyle = v; x.fillRect(0, 0, CW, CH); }
  x.restore(); x.strokeStyle = gold(x); x.lineWidth = 9; arch(x); x.stroke(); x.strokeStyle = 'rgba(70,34,12,.75)'; x.lineWidth = 2; arch(x, 9); x.stroke(); arch(x, -8); x.stroke();
  x.fillStyle = '#7d4d1c'; for (const s of [-1, 1]) { x.save(); x.translate(CW / 2, 0); x.scale(s, 1); star(x, 196, 116, 25, 8, .4); star(x, 142, 92, 9); star(x, 222, 168, 9); x.restore(); }
  x.strokeStyle = gold(x); x.lineWidth = 8; round(x, 20, 20, CW - 40, CH - 40, 18); x.stroke(); x.strokeStyle = 'rgba(70,34,12,.7)'; x.lineWidth = 2; round(x, 33, 33, CW - 66, CH - 66, 11); x.stroke();
  const name = c.name ?? usualName(c), y = 912; x.fillStyle = '#3a1a0c'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.letterSpacing = '3px'; const fit = (s) => { x.font = type(s, 'caps'); return x.measureText(name).width; }, one = Math.min(62, 62 * 440 / fit(62)), words = name.split(' ');
  if (one > 38 || words.length < 2) { fit(one); x.fillText(name, CW / 2, y); } else { let cut = 1, best = Infinity; fit(48); for (let k = 1; k < words.length; k++) { const d = Math.max(x.measureText(words.slice(0, k).join(' ')).width, x.measureText(words.slice(k).join(' ')).width); if (d < best) { best = d; cut = k; } } x.font = type(Math.min(48, 48 * 440 / best), 'caps'); x.fillText(words.slice(0, cut).join(' '), CW / 2, y - 25); x.fillText(words.slice(cut).join(' '), CW / 2, y + 27); }
  x.fillStyle = '#9a6a2a'; for (const s of [-1, 1]) star(x, CW / 2 + s * 248, y, 13); wear(x, 67 + i, .2);
}));
const CLOTH = { violet: ['#35204d', '#150a22'], crimson: ['#5a1420', '#1d0509'], green: ['#174034', '#061511'], black: ['#2a2730', '#0a090d'] };
/** Heavy cloth with a ring of stars sewn into it. */
const cloth = (kind) => once(`cloth ${kind}`, () => canvas(Math.ceil((W + 160) * SHARP), Math.ceil((H + 160) * SHARP), (x) => {
  x.scale(SHARP, SHARP); const w = W + 160, h = H + 160, [a, b] = CLOTH[kind]; x.fillStyle = a; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.globalCompositeOperation = 'soft-light'; for (const [n, v] of [[6, .3], [17, .3]]) { x.globalAlpha = v; x.drawImage(noiseTile(80 + n, 64), 0, 0, n, n, -40, -40, w + 80, h + 80); }
  x.globalCompositeOperation = 'overlay'; x.globalAlpha = .3; x.save(); x.scale(1 / SHARP, 1 / SHARP); x.fillStyle = x.createPattern(noiseTile(90), 'repeat'); x.fillRect(0, 0, w * SHARP, h * SHARP); x.restore(); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = .2; x.fillStyle = x.createPattern(canvas(6, 6, (z) => { z.fillStyle = 'rgba(0,0,0,.42)'; z.fillRect(0, 0, 3, 1); z.fillRect(3, 3, 3, 1); z.fillStyle = 'rgba(255,255,255,.13)'; z.fillRect(3, 0, 1, 3); z.fillRect(0, 3, 1, 3); }), 'repeat'); x.fillRect(0, 0, w * SHARP, h * SHARP); x.restore(); // the weave
  x.translate(w / 2, h * .42); x.strokeStyle = x.fillStyle = 'rgba(226,186,108,.5)'; const R = TALL ? 560 : 640; for (const [r, l] of [[R, 5], [R - 22, 2], [R - 118, 2]]) { x.lineWidth = l; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); } for (let i = 0; i < 24; i++) { const q = i * PI / 12; star(x, cos(q) * (R - 70), sin(q) * (R - 70), i % 2 ? 11 : 27); }
  x.setTransform(SHARP, 0, 0, SHARP, 0, 0); const q = x.createRadialGradient(w / 2, h * .42, 200, w / 2, h * .45, Math.max(w, h) * .62); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, b); x.fillStyle = q; x.fillRect(0, 0, w, h);
}));
/** Draw a card turned about its long middle line, by a in radians, seen from above. Narrow strips stand in for true perspective. */
function turned(im, w, h, a) { const c = cos(a), s = sin(a), far = 3.4 * h, n = Math.abs(s) < .01 ? 1 : 56, at = (u) => { const z = far / (far + u * w * s); return [u * w * c * z, h * z]; }; for (let i = 0; i < n; i++) { const [x0, h0] = at(i / n - .5), [x1, h1] = at((i + 1) / n - .5), l = Math.min(x0, x1), wide = Math.abs(x1 - x0), tall = (h0 + h1) / 2; g.drawImage(im, i / n * im.width, 0, im.width / n, im.height, l, -tall / 2, wide + (i < n - 1 || n > 1 ? .7 : 0), tall); } }
/** The deal and the turn, u seconds in. */
export function cards(s, u) {
  const list = s.cards ?? [], turns = turnsAt(list, (s.captions ?? []).filter((c) => !isLabel(c))), times = Math.max(1, ...list.map((c, i) => { const { slide, turn } = cardAt(i, turns, c.way, u); return slide > 0 && slide < .995 ? Math.ceil(3 + 9 * (1 - slide)) : turn > 0 && turn < 1 ? 5 : 1; })); filmed(u, times, (v) => laid(s, v));
}
function laid(s, u) {
  const list = s.cards ?? [], n = list.length, turns = turnsAt(list, (s.captions ?? []).filter((c) => !isLabel(c))), h = TALL ? [1060, 780, 520][n - 1] : [668, 640, 612][n - 1], w = h * CW / CH, gap = TALL ? [0, 510, 336][n - 1] : [0, 480, 452][n - 1], my = TALL ? H * (n === 1 ? .36 : .38) : 402, near = 1 + u * .006;
  g.save(); g.translate(W / 2, my); g.scale(near, near); g.translate(-W / 2 + 6 * sin(u * .23), -my + 4 * sin(u * .31)); const base = cloth(CLOTH[s.cloth] ? s.cloth : 'violet'); g.drawImage(base, -80, -80, W + 160, H + 160);
  const warm = LOOK.calm ? .15 : .12 + .06 * wander(u * 4, 3), q = g.createRadialGradient(W * .5, my - 60, 60, W * .5, my, Math.max(W, H) * .5); q.addColorStop(0, `rgba(255,190,110,${warm})`); q.addColorStop(1, 'rgba(255,150,60,0)'); g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.fillRect(-80, -80, W + 160, H + 160); g.globalCompositeOperation = 'source-over';
  list.forEach((c, i) => {
    const { slide, turn, stir } = cardAt(i, turns, c.way, u); if (!slide) return; const k = i - (n - 1) / 2, rest = [.012, -.017, .014][i], x = W / 2 + k * gap + (1 - slide) * W * .62, y = my + Math.abs(k) * (n === 3 ? 14 : 0) + (1 - slide) * H * .75, lift = sin(turn * PI), up = 1 + .08 * lift, seen = turn > .5, a = turn * PI;
    g.save(); g.translate(x, y); g.rotate(rest + (1 - slide) * 1.5 + k * .012); const flat = Math.max(.06, Math.abs(cos(a)));
    if (stir > .02) { const r = g.createRadialGradient(w * .3, 0, 10, w * .3, 0, h * .62); r.addColorStop(0, `rgba(255,214,130,${.75 * stir})`); r.addColorStop(1, 'rgba(255,170,70,0)'); g.globalCompositeOperation = 'lighter'; g.fillStyle = r; g.fillRect(-w * 1.2, -h, w * 2.6, h * 2); g.globalCompositeOperation = 'source-over'; }
    g.save(); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = (16 + 46 * lift + 30 * (1 - slide)) * SHARP; g.shadowOffsetX = (7 + 30 * lift) * SHARP; g.shadowOffsetY = (10 + 40 * lift) * SHARP; g.fillStyle = '#1a0f12'; const low = h * up * (1 - .1 * lift) - 6; g.beginPath(); g.roundRect(-w * flat / 2 + 2, -low / 2, Math.max(4, w * flat - 4), low, 16 * flat); g.fill(); g.restore();
    g.scale(up, up); g.imageSmoothingQuality = 'high'; if (seen) { if (c.way === 'reversed') g.rotate(PI); turned(face(c, i), w, h, c.way === 'reversed' ? PI - a : a - PI); } else turned(back(), w, h, a);
    if (lift > .02) { g.globalAlpha = .35 * lift * (1 - Math.abs(cos(a)) * .5); g.fillStyle = '#0a0408'; g.fillRect(-w * flat / 2, -h * .46, w * flat, h * .92); g.globalAlpha = 1; }
    // Candlelight runs across the gold once it is face up, and now and then after that.
    const since = u - turns[i] - .75, sweep = since < 0 || !seen ? -1 : since % 6 / 1.3; if (sweep >= 0 && sweep < 1) { g.save(); g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, w * .05); g.clip(); g.globalCompositeOperation = 'overlay'; const p = -w + sweep * w * 2, z = g.createLinearGradient(p - w * .3, -h * .15, p + w * .3, h * .15); z.addColorStop(0, 'rgba(255,240,200,0)'); z.addColorStop(.5, `rgba(255,240,200,${.6 * sin(sweep * PI)})`); z.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = z; g.fillRect(-w / 2, -h / 2, w, h); g.restore(); }
    g.restore();
  });
  g.restore(); motes(u, 40, '#ffcf8a', .6, 13, .45); if (s.captions?.length && !s.bare) floorShade(.9, 700); if (LOOK.dawn < .1) return; const dark = 1 - ss(u, -.3, .5); if (dark > 0) { g.fillStyle = `rgba(0,0,0,${cl(dark)})`; g.fillRect(0, 0, W, H); }
}
