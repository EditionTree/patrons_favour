// Draws shadow puppets: black figures with light coming through their cuts, on lamplit paper. What they do is in puppets.js.
import { canvas, floorShade, g, H, LOOK, rng, SHARP, ss, TALL, W, wander } from './draw.js';
import { carried, puppetOf, stage, turned } from './puppets.js';
const { sin, cos, PI } = Math, SKINS = new Map(), made = new Map(), once = (key, f) => { if (!made.has(key)) made.set(key, f()); return made.get(key); };
/** Keep a puppet's picture, once it has loaded. */
export const skin = (who, picture) => SKINS.set(who, picture);
/** A GM may have changed their own characters since. */
export const forgetPuppets = () => { for (const k of made.keys()) if (k.startsWith('own-')) made.delete(k); };
/** Where the ground is, and how big things are beside a wide frame. */
const G = TALL ? 1190 : 845, U = TALL ? .72 : 1, HOLD = 30;
/** A layer as sharp as the frame, drawn in frame units. */
const layer = (w, h, f) => canvas(Math.ceil(w * SHARP), Math.ceil(h * SHARP), (x) => { x.scale(SHARP, SHARP); f(x); }), lay = (im, x, y) => { g.globalAlpha = im.solid ?? 1; g.drawImage(im, x, y, im.width / SHARP, im.height / SHARP); g.globalAlpha = 1; };
const LIGHT = { amber: ['#ffe9a8', '#fbc765', '#d17f2f', '#6d2f12', '#2a0f07'], moon: ['#f1f6ff', '#b9cfee', '#6f8fbd', '#2b3f66', '#0c1428'], blood: ['#ffd9a0', '#f28a4c', '#b83420', '#5a120d', '#1e0504'] }, SHADE = { amber: ['#7a3c1d', '#3a180d', '#160906'], moon: ['#3f5680', '#1a2645', '#080c18'], blood: ['#7a2415', '#380d08', '#140403'] };

/** One piece of a puppet, cut from its picture at the size it is drawn. */
function piece(who, id, scale) {
  return once(`${who} ${id} ${scale}`, () => {
    const p = puppetOf(who), im = SKINS.get(who), wide = im.width / im.height * 1000, k = scale * SHARP, part = p.parts.find((q) => q.id === id), box = part ? [Math.min(...part.cut.map((c) => c[0])), Math.min(...part.cut.map((c) => c[1])), Math.max(...part.cut.map((c) => c[0])), Math.max(...part.cut.map((c) => c[1]))] : [0, 0, wide, 1000], [x0, y0] = [Math.max(0, box[0]) - 12, Math.max(0, box[1]) - 12], w = Math.min(wide, box[2]) + 12 - x0, h = Math.min(1000, box[3]) + 12 - y0;
    const line = (x, c) => { x.beginPath(); c.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.closePath(); };
    const cut = canvas(Math.ceil(w * k), Math.ceil(h * k), (x) => {
      x.imageSmoothingQuality = 'high'; x.scale(k, k); x.translate(-x0, -y0); const kids = p.parts.filter((q) => q.on === id && q !== part);
      if (part) { x.lineJoin = 'round'; x.lineWidth = 6; line(x, part.cut); x.fill(); x.stroke(); x.globalCompositeOperation = 'source-in'; } x.drawImage(im, 0, 0, wide, 1000); // A piece reaches a little under its neighbour, so no light shows between them.
      x.globalCompositeOperation = 'destination-out'; for (const c of [...(part ? kids : p.parts).map((q) => q.cut), ...(part ? [] : p.gone ?? [])]) { line(x, c); x.fill(); }
      // Both sides of a joint keep a round overlap, so it never opens into a gap.
      x.globalCompositeOperation = 'source-over'; if (!part) for (const c of p.under ?? []) { x.fillStyle = '#1a0b07'; line(x, c); x.fill(); } for (const [a, b, hold] of [...(part ? [part] : p.parts.filter((q) => !q.on)), ...kids].flatMap((q) => [[...q.at, q.hold], ...(q.also ?? [])])) { x.save(); x.beginPath(); x.arc(a, b, hold ?? HOLD, 0, 7); x.clip(); x.drawImage(im, 0, 0, wide, 1000); x.restore(); }
    }); tidy(cut, 260 * k * k, (part ? [part, ...p.parts.filter((q) => q.on === id)] : p.parts).map((q) => [(q.at[0] - x0) * k, (q.at[1] - y0) * k]));
    return { im: canvas(cut.width, cut.height, (x) => { x.filter = `blur(${(part?.soft ? 6 : 1.1) * SHARP * U}px)`; x.drawImage(cut, 0, 0); }), x0, y0, w: cut.width / k, h: cut.height / k };
  });
}
/** Take away crumbs: scraps of the picture that no longer hold on to anything. Scraps that hold a joint stay. */
function tidy(c, least, joints) {
  const w = c.width, h = c.height, x = c.getContext('2d'), d = x.getImageData(0, 0, w, h), a = d.data, seen = new Uint8Array(w * h), kept = new Set(joints.map(([X, Y]) => Math.round(Y) * w + Math.round(X))), todo = []; let gone = false;
  for (let i = 0; i < w * h; i++) if (!seen[i] && a[i * 4 + 3] > 8) {
    const all = [i]; let holds = false; seen[i] = 1; todo.push(i);
    while (todo.length) { const p = todo.pop(), X = p % w; if (kept.has(p)) holds = true; for (const q of [X ? p - 1 : -1, X < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < w * h && !seen[q] && a[q * 4 + 3] > 8) { seen[q] = 1; todo.push(q); if (all.length <= least) all.push(q); } }
    if (!holds && all.length <= least) { gone = true; for (const p of all) a[p * 4 + 3] = 0; }
  }
  if (gone) x.putImageData(d, 0, 0);
}
const PIN = '#1a0b08';
/** A boat for a puppet to stand in, with its bow to the left. */
function boat(x, y, way, size) { g.save(); g.translate(x, y); g.scale(way * size * U, size * U); g.fillStyle = PIN; g.beginPath(); g.moveTo(-262, -118); g.quadraticCurveTo(-215, -92, -196, -44); g.quadraticCurveTo(0, -18, 196, -52); g.quadraticCurveTo(222, -84, 250, -92); g.quadraticCurveTo(246, 40, 150, 78); g.lineTo(-140, 78); g.quadraticCurveTo(-236, 30, -262, -118); g.fill(); g.strokeStyle = 'rgba(230,160,80,.55)'; g.lineWidth = 3; g.setLineDash([22, 14]); for (const d of [0, 34]) { g.beginPath(); g.moveTo(-190 + d * .5, -14 + d); g.quadraticCurveTo(0, 12 + d, 196 - d * .6, -20 + d); g.stroke(); } g.restore(); }
/** Draw a puppet, and say where its mouth is and which way it points. */
function puppet(m, t, light, sea) {
  const p = puppetOf(m.who), im = SKINS.get(m.who); if (!im) return null; const afloat = sea && !p.sunk && m.up === 1; if (afloat) { m = { ...m, go: 0 }; g.save(); const y = 14 * sin(t * 1.5 + m.x * 5); g.translate(m.x * W, G + 6 + y); g.rotate(.035 * sin(t * 1.1 + m.x * 7)); g.translate(-m.x * W, -G - 6); boat(m.x * W, G + 6, m.right ? -1 : 1, p.gallop || p.parts.length > 4 ? 1.25 : 1); } const s = p.scale * U * m.big, wide = im.width / im.height * 1000, { tip, lift } = carried(m, t), base = p.base ?? 985, foot = p.foot ?? [wide / 2, base], y = G + (p.sunk ?? 0) * U * m.big + (1 - m.up) * 900 * s - lift * U; let mouth = null;
  const hold = ([a, b]) => { const q = new DOMPoint(a, b).matrixTransform(g.getTransform()); return [q.x / SHARP, q.y / SHARP]; }, draw = (id) => { const c = piece(m.who, id, s); g.drawImage(c.im, c.x0, c.y0, c.w, c.h); };
  g.save(); g.translate(m.x * W, y); if (Boolean(m.right) !== Boolean(p.flip)) g.scale(-1, 1); g.scale(s, s); g.translate(0, -m.fallen * 40); g.rotate(tip); g.translate(-foot[0], -base);
  const rods = m.fallen > .1 ? [] : p.rods.map(hold), pins = [];
  const show = (q) => { g.save(); g.translate(...q.at); g.rotate(turned(q, m, t)); g.translate(-q.at[0], -q.at[1]); if (q.soft) g.globalAlpha = q.soft; for (const c of p.parts) if (c.on === q.id && c.behind) show(c); draw(q.id); for (const c of p.parts) if (c.on === q.id && !c.behind) show(c); if (p.mouth && q.id === 'neck') { const [a, b] = p.mouth.map(hold); mouth = [...a, Math.atan2(b[1] - a[1], b[0] - a[0])]; } g.restore(); if (!q.soft && !q.on) pins.push(q.at); };
  for (const q of p.parts) if (!q.on && q.behind) show(q); draw('body'); for (const q of p.parts) if (!q.on && !q.behind) show(q);
  const r = 9 / s * U; for (const [a, b] of pins) { g.fillStyle = PIN; g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); g.fillStyle = light; g.beginPath(); g.arc(a, b, r * .28, 0, 7); g.fill(); } g.restore();
  if (afloat) g.restore(); rods.forEach(([a, b], i) => { g.save(); g.filter = `blur(${2.5 * SHARP}px)`; g.strokeStyle = 'rgba(30,12,8,.4)'; g.lineWidth = 6 * U; g.beginPath(); g.moveTo(a, b); g.lineTo(a + (i ? -70 : 50) * U + 20 * sin(t * 1.3 + i), Math.max(b + 100, G + 260)); g.stroke(); g.restore(); });
  return mouth;
}
/** Tongues of cut-paper flame that lick outwards along the breath. */
function flame([x, y, a], t, power) {
  if (power <= .01) return; const L = 800 * power * U; g.save(); g.translate(x, y); g.rotate(a + .05 * sin(t * 5)); g.scale(1, (.18 + .82 * power) * U); g.filter = `blur(${2.5 * SHARP}px)`;
  for (const [k, col, w] of [[1, 'rgba(170,26,8,.74)', 1], [.86, 'rgba(224,84,10,.8)', .66], [.66, 'rgba(255,194,70,.9)', .36]]) {
    const N = 9, F = L * k, wide = (u) => (10 + 219 * u ** .8 * (1 - u) ** .42) * w; g.fillStyle = col; g.beginPath(); g.moveTo(0, -7);
    for (const side of [-1, 1]) { const q = []; for (let i = 1; i <= N; i++) { const flow = ((i + t * 5.5) % N) / N; q.push([flow * .93, .9 + .5 * wander(Math.floor(i + t * 5.5 - flow * N) * 3.1 + side * 7 + 40, 4)]); } q.sort((m, n) => m[0] - n[0]); if (side > 0) q.reverse(); for (const [u, m] of q) { const X = F * u, Y = side * wide(u); if (side < 0) { g.quadraticCurveTo(X - F * .02, Y * .72, X + F * .075, Y * 1.18 * m); g.quadraticCurveTo(X + F * .03, Y * .86, X + F * .045, Y * .66); } else { g.quadraticCurveTo(X + F * .03, Y * .86, X + F * .075, Y * 1.18 * m); g.quadraticCurveTo(X - F * .02, Y * .72, X, Y * .62); } } if (side < 0) g.quadraticCurveTo(F * .93, -20 * w, F * (1.06 + .04 * sin(t * 15)), 26 * sin(t * 8)); }
    g.lineTo(0, 7); g.closePath(); g.fill();
  } g.restore();
}
const pine = (q, x, b, h) => { q.beginPath(); q.moveTo(x, b - h); for (let j = 1; j <= 5; j++) { q.lineTo(x + h * .075 * j, b - h + h * .2 * j); q.lineTo(x + h * .04 * j, b - h + h * .2 * j - 3); } q.lineTo(x - h * .2, b); for (let j = 5; j >= 1; j--) { q.lineTo(x - h * .075 * j, b - h + h * .2 * j); q.lineTo(x - h * .04 * (j - 1), b - h + h * .2 * (j - 1)); } q.fill(); };
/** Three rows of land, far to near. Each is wider than the frame, so it can slide. */
const land = (kind, lamp) => once(`${kind} ${lamp}`, () => [[-35, 60, 8, .55, 3], [48, 75, 4, .9, 7], [150, 44, 1.5, 1, 11]].map(([down, amp, soft, a, seed], i) => Object.assign(layer(W + 400, H, (q) => {
  q.filter = `blur(${soft * SHARP}px)`; q.fillStyle = SHADE[lamp][i]; const y0 = G + down * U, wave = kind === 'sea', top = (x) => { const u = x / (i ? 150 : 210) / U; return y0 - amp * U * (wave ? .35 + 1.15 * (1 - Math.abs(sin(u * 1.35 + seed + .5 * sin(u * .7 + seed)))) ** 1.6 * (.6 + .5 * wander(u * .5 + 9, seed)) : i ? wander(u + 9, seed) * 1.5 + wander(u * 2.7 + 9, seed + 1) * .5 : 2.4 * Math.pow(1 - Math.abs(((u * .55 + seed) % 2) - 1), 1.3) + .4 * wander(u * 3 + 9, seed)); };
  q.beginPath(); q.moveTo(-20, H + 60); for (let x = -20; x <= W + 420; x += 5) q.lineTo(x, top(x)); q.lineTo(W + 440, H + 60); q.fill(); const r = rng(seed);
  if (kind === 'castle' && i === 0) { const x = W * .5 + 60, b = G - 20 * U, box = (dx, w, h) => { q.fillRect(x + dx * U, b - h * U, w * U, (h + 90) * U); for (let k = 0; k * 22 < w; k += 2) q.fillRect(x + (dx + k * 22) * U, b - (h + 16) * U, 18 * U, 20 * U); }, spire = (dx, w, h) => { q.fillRect(x + dx * U, b - h * U, w * U, (h + 90) * U); q.beginPath(); q.moveTo(x + (dx - 10) * U, b - h * U); q.lineTo(x + (dx + w / 2) * U, b - (h + 95) * U); q.lineTo(x + (dx + w + 10) * U, b - h * U); q.fill(); }; box(-210, 420, 130); box(-120, 200, 230); spire(-230, 62, 235); spire(170, 62, 260); spire(-50, 74, 360); }
  if (kind === 'forest' && i < 2) for (let k = 0; k < (i ? 13 : 22); k++) { const x = (k + r()) * (W + 400) / (i ? 13 : 22), edge = Math.abs(x - 200 - W / 2) / (W / 2); pine(q, x, top(x) + 30 * U, (i ? 170 + 330 * edge ** 2 : 190 + 150 * r()) * U); }
  if (i === 2 && !wave) { const n = kind === 'forest' ? 34 : 24; for (let k = 0; k < n; k++) { const x = (k + r()) * (W + 400) / n, middle = Math.abs(x - 200 - W / 2) < W * .32; if (middle && k % 3) continue; pine(q, x, top(x) + 26 * U, (middle ? 60 : 80 + 90 * r()) * U); } }
}), { solid: a })));
const paper = () => once('paper', () => canvas(W / 2, H / 2, (q, w, h) => { const d = q.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = wander(x * .026 + wander(y * .022, 3) * 4, 1) * .5 + wander(y * .034 + wander(x * .018, 4) * 5, 2) * .5, k = .9 + .1 * v + .05 * (wander(x * .9 + y * .2, 8) * .5 + wander(y * .9 + x * .1, 9) * .5 - .5), i = (y * w + x) * 4; d.data[i] = 255 * k; d.data[i + 1] = 250 * k; d.data[i + 2] = 236 * k * k; d.data[i + 3] = 255; } q.putImageData(d, 0, 0); }));
/** The dark wooden front of the theatre, with a scalloped edge and stars cut in it. */
const front = () => once('front', () => layer(W, H, (q) => {
  const m = TALL ? 40 : 64, N = TALL ? 5 : 8, w = (W - 2 * m - 140) / N, star = (x, y, r, n) => { q.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * PI / n - PI / 2, k = i % 2 ? r * .38 : r; q.lineTo(x + cos(a) * k, y + sin(a) * k); } q.fill(); };
  q.fillStyle = '#0d0504'; q.filter = `blur(${SHARP}px)`; q.beginPath(); q.rect(0, 0, W, H); q.moveTo(m, H - 24); q.lineTo(m, 250); q.quadraticCurveTo(m, 150, m + 70, 132); for (let i = 0; i < N; i++) { const x = m + 70 + w * i; q.quadraticCurveTo(x + w * .25, 84, x + w * .5, 84); q.quadraticCurveTo(x + w * .75, 84, x + w, 132); } q.quadraticCurveTo(W - m, 150, W - m, 250); q.lineTo(W - m, H - 24); q.closePath(); q.fill('evenodd');
  q.globalCompositeOperation = 'destination-out'; for (let i = 0; i <= N; i++) star(m + (W - 2 * m) / N * i, 44, 15, i % 2 ? 4 : 6); for (let y = 300; y < H - 80; y += 100) for (const x of [m / 2 - 2, W - m / 2 + 2]) star(x, y, TALL ? 8 : 11, 4);
}));
/** A whole play, u seconds in. */
export function puppets(s, u, D) {
  const lamp = LIGHT[s.lamp] ? s.lamp : 'amber', kind = s.behind ?? 'hills', { puppets: cast, fire, red } = stage(s.play, D, u, s.lead, s.other), t = u, lit = ss(u, -.1, LOOK.dawn < .1 ? .1 : 1.2) * (LOOK.calm ? .97 + .03 * wander(t, 1) : .93 + .07 * wander(t * 7, 1)), lx = W * .52 + 16 * sin(t * 1.7), ly = G * .72;
  const glow = (c, a = 1) => { const q = g.createRadialGradient(lx, ly, 40, lx, ly, Math.max(W * .62, H * .56)); c.forEach((v, i) => q.addColorStop([0, .22, .55, .85, 1][i], v)); g.globalAlpha = a; g.fillStyle = q; g.fillRect(0, 0, W, H); g.globalAlpha = 1; };
  g.save(); g.drawImage(paper(), 0, 0, W, H); g.globalCompositeOperation = 'multiply'; glow(LIGHT[lamp]); g.globalCompositeOperation = 'source-over'; if (red > 0 && lamp !== 'blood') { g.save(); glow(LIGHT.blood, red * .75); g.restore(); }
  if (TALL && cast.length === 1) cast[0].big *= 1.45; // room to spare
  const [far, middle, near] = land(kind, lamp), pan = Math.min(170, u * (s.play === 'journey' ? 14 : 5)), swell = kind === 'sea' ? 1 : 0; lay(far, -30 - pan * .4 - swell * 20 * sin(t * .5), swell * 6 * sin(t * .9));
  const behind = (m) => m.up < 1 || puppetOf(m.who).sunk > 100; let mouth = null; for (const m of cast) if (behind(m)) mouth = puppet(m, t, LIGHT[lamp][2], swell) ?? mouth;
  lay(middle, -100 - pan + swell * 40 * sin(t * .6 + 1), swell * 9 * sin(t * 1.1 + 2)); for (const m of cast) if (!behind(m)) mouth = puppet(m, t, LIGHT[lamp][2], swell) ?? mouth; if (mouth) flame(mouth, t, fire);
  lay(near, -20 - pan * 1.05 - swell * 60 * sin(t * .7), swell * 12 * sin(t * 1.3)); if (fire) { g.globalCompositeOperation = 'soft-light'; g.fillStyle = `rgba(255,110,20,${.45 * fire})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
  lay(front(), 0, 0); if (s.captions?.length) floorShade(.85, G - 30); g.fillStyle = `rgba(0,0,0,${1 - Math.min(1, lit)})`; g.fillRect(0, 0, W, H); g.restore();
}
