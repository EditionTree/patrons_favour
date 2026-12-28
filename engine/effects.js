// One function per effect: draw(scene, u, seconds, images). u is seconds since the scene began.
// Options are described in engine/README.md. Defaults must always give a usable picture.
import { cv, W, H, SHARP, TALL, X, Y, stacked, evenly, g, cl, lin, ss, mix, rng, canvas, noiseTile, flicker, wander, cover, wash, floorShade, motes, parchmentBg, lightPool, caption, filmed, COLOURS, LOOK, type } from './draw.js';
import { drawProps } from './prop-art.js';
import { LIGHTS, PLACES, PLAIN, WEATHER } from './backdrops.js';
import { figureOf, NEARNESS, ROOMY, STANDS } from './figures.js';
import { drawDie, unit } from './d20.js';
import { LANDS } from './timing.js';
import { heldAt, inked, PARTS, pictureTime, trace } from './trace.js';
import { book as storybook, forgetBook } from './book-art.js';
import { cards as table, forgetCards } from './card-art.js';
import { puppets as theatre } from './puppet-art.js';
import { forgetPuppets } from './puppet-art.js';
import { shade, forget as forgetTextures } from './shaders.js';
export const memo = new Map(), forget = () => { memo.clear(); forgetCards(); forgetBook(); forgetPuppets(); forgetTextures(); }, once = (key, f) => { if (!memo.has(key)) memo.set(key, f()); return memo.get(key); };
/** Props, then the words on top of them. */
const BAND = { page: 'page', centre: 'centre', high: 'high' };
const say = (s, u, D, base) => { if (s.who && s.effect !== 'backdrop' && ROOMY.includes(s.effect)) { person(s, u, D); if (s.captions?.length) floorShade(.6, 620); } if (!PLAIN.includes(s.effect)) { light(s); weather(s, u); } drawProps(s, u); if (inked(s)) drawing(s, clock); words(s, inked(s) ? clock : u, D, base); };
function words(s, u, D, base) {
  if (!TALL) { (s.captions ?? []).forEach((c) => caption(c, u, D, base)); return; }
  if (s.captions) once(s.captions, () => stacked(s.captions, base ?? {}, D, BAND[s.effect === 'page' ? s.image ? 'page' : 'centre' : base?.place] ?? 'low')).forEach((c) => caption(c, u, D, base));
}
const IT = { italic: true };
/** Which part of a wide picture a tall frame shows, when the GM has chosen. */
const SIDES = { left: .22, middle: .5, right: .78 };
/** Camera move as [x, y, zoom] in picture pixels, where zoom 1 just fills the frame. */
function camera(s, img, u, D) {
  const mid = [img.width / 2, img.height / 2, 1.06], a = s.camera?.from ?? mid, b = s.camera?.to ?? [a[0], a[1], a[2] + .14], k = lin(u, 0, D), fill = Math.max(W / img.width, H / img.height), side = TALL && SIDES[s.phone];
  if (side) return [cl(img.width * side, W / 2 / fill / 1.1, img.width - W / 2 / fill / 1.1), img.height / 2, fill * mix(1.02, 1.1, k)];
  const z = Math.max(1, mix(a[2], b[2], k)) * fill, hw = W / 2 / z, hh = H / 2 / z;
  return [cl(mix(a[0], b[0], k), hw, img.width - hw), cl(mix(a[1], b[1], k), hh, img.height - hh), z];
}

let lit = [], glow; const lampLight = [1, .74, .46];
/** Change the light of whatever has been drawn. Lamps in it, as [x, y, how far, how bright], keep their own colour. */
function light(s) {
  const L = LIGHTS[s.light], room = s.effect === 'backdrop' ? PLACES[s.place].dark : null, lamps = lit; lit = []; if (!L?.mul && !room) return;
  const mul = L?.mul ? room ? L.mul.map((v, i) => (v + room[i]) * .5) : L.mul : room, a = L?.grey ?? 0; g.save(); if (a) { g.globalCompositeOperation = 'saturation'; g.globalAlpha = a; g.fillStyle = '#808080'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  glow ??= canvas(W / 8, H / 8); const x = glow.getContext('2d'), css = (c, k = 1) => `rgb(${c.map((v) => Math.min(255, v * k * 255) | 0)})`; x.globalCompositeOperation = 'source-over'; x.fillStyle = css(mul); x.fillRect(0, 0, W, H); x.globalCompositeOperation = s.light === 'dusk' && !room ? 'lighten' : 'lighter';
  for (const [X, Y, r, v] of lamps) { const q = x.createRadialGradient(X / 8, Y / 8, 0, X / 8, Y / 8, r / 8); q.addColorStop(0, css(lampLight, .95 * v)); q.addColorStop(.35, css(lampLight, .5 * v)); q.addColorStop(.7, css(lampLight, .13 * v)); q.addColorStop(1, '#000'); x.fillStyle = q; x.fillRect((X - r) / 8, (Y - r) / 8, r / 4, r / 4); }
  g.imageSmoothingQuality = 'high'; g.globalCompositeOperation = 'multiply'; g.drawImage(glow, 0, 0, W, H); g.globalCompositeOperation = 'lighter';
  for (const [X, Y, r, v] of lamps) { const q = g.createRadialGradient(X, Y, 0, X, Y, r * .55); q.addColorStop(0, `rgba(255,150,60,${.26 * v})`); q.addColorStop(.4, `rgba(255,130,50,${.07 * v})`); q.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = q; g.fillRect(X - r, Y - r, r * 2, r * 2); }
  g.restore();
}
/** The colour of mist in a light. */
const air = (s) => { const m = LIGHTS[s.light]?.mul ?? (s.effect === 'backdrop' && PLACES[s.place].dark ? [.5, .56, .62] : [.80, .84, .88]), top = Math.max(...m); return m.map((v) => (v / top * .7 + .3) * (.3 + .7 * top)); };
function weather(s, u) {
  const a = WEATHER[s.weather]?.air; if (!a?.some(Boolean)) return; g.save(); g.globalCompositeOperation = 'screen'; const [m, ...bits] = a, tint = air(s);
  if (m) shade('air', u + 4, W / 4, H / 4, { air: [m, 0, 0, 0], tint, dust: 0 }); // mist has no fine detail, and is slow to draw
  if (bits.some(Boolean)) shade('air', u + 4, W, H, { air: [0, ...bits.slice(0, 3)], tint, dust: bits[3] }); g.restore();
}
let clock = 0, tracing = null;
/** Draw a scene's picture and words, u seconds in. One that begins as an ink drawing is first looked at as it will be when it comes alive, to find its lines. */
export function show(s, u, I) {
  if (!inked(s)) return EFFECTS[s.effect](s, u, s.seconds, I);
  if (u < s.inkFor) once(`ink ${s.id}`, () => { tracing = {}; EFFECTS[s.effect]({ ...s, captions: [] }, heldAt(s), s.seconds, I); const made = tracing; tracing = null; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); return made; });
  clock = u; EFFECTS[s.effect](s, pictureTime(s, u), s.seconds, I);
}
/** Finding the lines takes about a second, so the last few are kept while a scene's words are being edited. */
const kept = new Map(), traced = (px, w, h, k) => { let id = w; for (let i = 0; i < px.length; i += 4) id = Math.imul(id ^ (px[i] | px[i + 1] << 8 | px[i + 2] << 16), 16777619) + i | 0; if (!kept.has(id)) { if (kept.size > 5) kept.delete(kept.keys().next().value); kept.set(id, trace(px, w, h, k)); } return kept.get(id); };
/** The ink drawing, over the picture it was made from. */
function drawing(s, u) {
  if (tracing) {
    const k = 1600 / Math.max(W, H), w = Math.round(W * k), h = Math.round(H * k); tracing.pic = canvas(cv.width, cv.height, (x) => x.drawImage(cv, 0, 0));
    tracing.lines = canvas(w, h, (x) => { x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, w, h); const d = x.getImageData(0, 0, w, h); d.data.set(traced(d.data, w, h, k)); x.putImageData(d, 0, 0); }); return;
  }
  if (u >= s.inkFor) return; const T = s.inkFor, part = ([a, b]) => [a * T, (b - a) * T]; shade('ink', u, W, H, { pen: part(PARTS.pen), wet: part(PARTS.colour), alive: ss(u, PARTS.alive[0] * T, T) }, { A: once(`ink ${s.id}`).pic, B: once(`ink ${s.id}`).lines });
}
const PEOPLE = new Map();
/** Somebody standing in the scene. seen, in a painted place, moves them with the camera. */
function person(s, u, D, seen) {
  if (s.arrive === 'eyes' && figureOf(s.who).blind) s = { ...s, arrive: 'dark' }; // nobody has said where their eyes are
  const late = s.arrive ? heldAt(s) : 0; // in a drawing, someone who arrives does so once it comes alive
  const im = PEOPLE.get(s.who), F = figureOf(s.who), N = NEARNESS[s.near ?? 'middle'], close = s.near === 'near', [tall, ground] = N[TALL ? 'tall' : 'wide'], full = tall * H * (close ? 1 : F.size ?? 1), h = Math.min(full, W * { near: TALL ? 1.9 : 1.1, middle: .74, far: .4 }[s.near ?? 'middle'] * im.height / im.width), floor = close ? ground - (full - h) / H : ground, foot = !TALL && s.effect === 'backdrop' && PLACES[s.place].flow[0] > 2 ? Math.max(floor, 1.05) : floor, [, a, b] = STANDS[s.stand ?? 'right'], mist = air(s), w = h * im.width / im.height, turn = (s.stand ?? 'right') === 'left';
  const body = once(`${s.who} ${h | 0} ${turn} ${mist} ${s.light} ${s.place}`, () => canvas(Math.ceil(w * SHARP) + 40, Math.ceil(h * SHARP) + 20, (x, cw, ch) => {
    const put = (c) => { c.save(); if (turn) { c.translate(cw, 0); c.scale(-1, 1); } c.imageSmoothingQuality = 'high'; c.drawImage(im, 20, 10, w * SHARP, h * SHARP); c.restore(); }; put(x);
    const day = s.effect === 'backdrop' && !PLACES[s.place].dark, k = day ? .5 : s.effect === 'backdrop' ? .95 : { mist: .36, corridor: .34 }[s.effect] ?? .5;
    // Darker than what is behind it, more so lower down, so it belongs to the scene rather than being stuck on.
    x.globalCompositeOperation = 'multiply'; const q = x.createLinearGradient(0, 0, 0, ch), c = (v) => `rgb(${mist.map((m) => Math.min(255, 255 * v * (.55 + .45 * m)) | 0)})`; q.addColorStop(0, c(k)); q.addColorStop(.45, c(k * .82)); q.addColorStop(1, c(k * .34)); x.fillStyle = q; x.fillRect(0, 0, cw, ch);
    if (N.haze) { x.globalCompositeOperation = 'source-over'; x.globalAlpha = N.haze * (day ? .8 : .45); x.fillStyle = `rgb(${mist.map((m) => m * (day ? 150 : 90) | 0)})`; x.fillRect(0, 0, cw, ch); x.globalAlpha = 1; }
    // A thin line of light down the edge nearest the middle, where the light comes from.
    const r = Math.max(2, h * SHARP / 260), rim = canvas(cw, ch, (c) => { put(c); c.globalCompositeOperation = 'source-in'; c.fillStyle = `rgb(${(PLACES[s.place]?.dark ? [1, .78, .5] : mist).map((m) => Math.min(255, 70 + m * 190) | 0)})`; c.fillRect(0, 0, cw, ch); c.globalCompositeOperation = 'destination-out'; const e = c.createLinearGradient(0, ch * .5, 0, ch); e.addColorStop(0, 'transparent'); e.addColorStop(1, 'rgba(0,0,0,.85)'); c.fillStyle = e; c.fillRect(0, 0, cw, ch); c.filter = `blur(${r}px)`; c.translate(turn ? -r * 1.7 : r * 1.7, r * 1.2); put(c); });
    x.globalCompositeOperation = 'lighter'; x.globalAlpha = day ? .42 : .6; x.drawImage(rim, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; put(x);
  }));
  // As the camera moves in, their head stays in the picture and their feet leave it.
  const push = 1 + (seen ? 0 : .05 * N.move * u / D); let [X, Y, z] = seen ? seen(TALL ? b : a, foot, N.move) : [W * (TALL ? b : a), H * foot, push]; if (TALL && close && w > W * 1.1) X = W * .5 + (turn ? -1 : 1) * (.5 - F.eyes[0][0]) * w * z * .8; Y = Math.max(Y, H * .03 + body.height / SHARP * z); const cw0 = body.width / SHARP * z, ch0 = body.height / SHARP * z, step = F.cloth ? Math.max(4, Math.round(body.height / 70)) : body.height, breath = 1 + (F.beast ? .0045 : .0022) * Math.sin(u * 1.5), pace = cl((D - late) / 4.4, .55, 1), t = (u - late) / pace;
  if (s.arrive === 'shadow') return passing(s, t, (D - late) / pace, body, mist);
  const shown = s.arrive === 'dark' ? ss(t, 1, 3) : s.arrive === 'eyes' ? ss(t, 2.1, 3.6) : ss(u - late, -.2, .9), shape = s.arrive === 'dark' ? ss(t, .1, 1) : 0, stepUp = s.arrive === 'dark' ? .93 + .07 * ss(t, 0, 3) : 1;
  if (s.arrive === 'eyes') { g.fillStyle = `rgba(3,3,6,${.9 * (1 - ss(t, 2.1, 3.9))})`; g.fillRect(0, 0, W, H); for (const l of lit) l[3] *= .08 + .92 * ss(t, 2.1, 3.9); }
  const cw = cw0 * stepUp, ch = ch0 * stepUp, black = shape && shown < 1 && once(`${s.who} black ${body.width}`, () => canvas(body.width, body.height, (x, a, b) => { x.drawImage(body, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#050409'; x.fillRect(0, 0, a, b); }));
  if (foot < 1) { g.save(); g.globalAlpha = Math.max(shown, shape); g.translate(X, Y - 6 * z); g.scale(1, .16); const q = g.createRadialGradient(0, 0, 0, 0, 0, w * z * .8); q.addColorStop(0, 'rgba(0,0,0,.7)'); q.addColorStop(.5, 'rgba(0,0,0,.4)'); q.addColorStop(1, 'transparent'); g.fillStyle = q; g.fillRect(-w * z, -w * z, w * z * 2, w * z * 2); g.restore(); }
  for (const l of lit) l[3] *= .12 + .88 * ss(Math.max(Math.abs(l[0] - X) - w * z * .45, Y - ch - l[1]), 0, w * z * .25); // a lamp behind them doesn't shine through
  g.save(); g.imageSmoothingQuality = 'low'; // cloth stirs more towards the hem
  for (const [pic, seenBy] of [[black, shape], [body, shown]]) { if (!pic || seenBy <= 0) continue; g.globalAlpha = seenBy; for (let y = 0; y < body.height; y += step) { const v = y / body.height, low = ss(v, .3, 1), d = F.cloth * low * h / 900 * z * (5 * Math.sin(u * 1.1 + v * 5) + 3 * Math.sin(u * 1.9 + v * 9 + 1)), e = Math.min(step, body.height - y); g.drawImage(pic, 0, y, body.width, e, X - cw / 2 + d * .6, Y - ch * breath + v * ch * breath, cw, e / SHARP * z * stepUp * breath + .7); } }
  g.restore();
  if (s.arrive === 'eyes') { // they open one after another, and blink once
    g.save(); g.globalCompositeOperation = 'lighter'; const after = 1 - (F.beast ? .55 : 1) * ss(t, 2.6, 4), [r0, g0, b0] = F.glow, big = h * z * (F.eyes.length > 2 ? .85 : F.eyes.length > 1 ? 1 : 1.35) * .011;
    F.eyes.forEach(([ex, ey], i) => {
      const open = ss(t, .45 + i * .14, .85 + i * .14) * (1 - ss(t, 1.5, 1.58) * (1 - ss(t, 1.62, 1.74))), px = X + (turn ? .5 - ex : ex - .5) * w * z, py = Y - ch * breath + (10 + ey * h * SHARP) / SHARP * z * breath, a = open * after; if (a < .01) return;
      const q = g.createRadialGradient(px, py, 0, px, py, big * 5); q.addColorStop(0, `rgba(${r0},${g0},${b0},${.55 * a})`); q.addColorStop(.3, `rgba(${r0},${g0},${b0},${.16 * a})`); q.addColorStop(1, 'transparent'); g.fillStyle = q; g.fillRect(px - big * 5, py - big * 5, big * 10, big * 10);
      g.fillStyle = `rgba(${[r0, g0, b0].map((v) => (v + 510) / 3 | 0)},${a})`; g.beginPath(); g.ellipse(px, py, big, Math.max(.3, big * .52 * open), 0, 0, 7); g.fill();
    }); g.restore();
  }
}
/** Something big goes by, and only its shadow is seen. */
function passing(s, t, D, body, mist) {
  const low = once(`${s.who} shadow ${body.width}`, () => { const k = 260 / body.height, m = 40; return canvas(Math.round(body.width * k) + m * 2, 260 + m * 2, (x, a, b) => { x.filter = 'blur(6px)'; x.drawImage(body, m, m, a - m * 2, b - m * 2); x.filter = 'none'; x.globalCompositeOperation = 'source-in'; x.fillStyle = '#030306'; x.fillRect(0, 0, a, b); }); });
  const k = ss(t, .1, D * .92), to = (s.stand ?? 'right') === 'left' ? 1 : -1, ch = H * (TALL ? .8 : 1.3), cw = ch * low.width / low.height, x = W / 2 - to * (W / 2 + cw / 2) * (1 - 2 * k), y = H * .5 - H * .06 * Math.sin(k * Math.PI);
  if (['dark', 'mist', 'corridor'].includes(s.effect)) { const q = g.createRadialGradient(W / 2, H * .45, 0, W / 2, H * .45, Math.max(W, H) * .6), a = .34 * ss(t, 0, D * .3) * (1 - ss(t, D * .75, D)), c = mist.map((m) => 40 + m * 150 | 0); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(0, 0, W, H); } // a shadow needs some light behind it
  g.save(); g.globalAlpha = .8; g.translate(x, y); g.rotate(to * .05 * Math.sin(k * 5)); g.drawImage(low, -cw / 2, -ch / 2, cw, ch); g.restore(); for (const l of lit) l[3] *= .25 + .75 * ss(Math.abs(l[0] - x), cw * .2, cw * .45);
}
export const cast = (who, picture) => PEOPLE.set(who, picture);
/** A painted place, with near things that move past far ones. */
function backdrop(s, u, D, I) {
  const P = PLACES[s.place], k = u / D - .5, z = H / 562.5, hand = [.9 * (wander(u * .35, 3) - .5), .7 * (wander(u * .31, 8) - .5)], to = s.move ?? 'in', side = to === 'right' ? 1 : to === 'left' ? -1 : 0, up = to === 'up' ? 1 : 0, go = to === 'out' ? -k : to === 'in' ? k : 0;
  const push = side || up ? .05 : .07 + .11 * go, zoom = (side || up ? 1.1 : 1.085 + .05 * go) * Math.max(1, W / H / (16 / 9)), Z = z * zoom, hw = W / 2 / Z, hh = H / 2 / Z, pan = [hand[0] - side * k * 34, hand[1] + up * k * 20 + go * -5];
  const x = cl((TALL ? s.phone ? SIDES[s.phone] * 1000 : P.focus : 500) + side * k * 26, hw + 20, 980 - hw), y = cl(281 - up * k * 14, hh + 10, 552 - hh), seen = ([X, Y, , d]) => { const q = [X + pan[0] * d + (X - x) * push * d, Y + pan[1] * d + (Y - y) * push * d]; return [W / 2 + (q[0] - x) * Z, H / 2 + (q[1] - y) * Z]; };
  const lamps = new Float32Array(24), dark = P.dark || ['night', 'dusk', 'fire', 'dread'].includes(s.light); if (dark) P.lamps.forEach((l, i) => { lamps.set([l[0], l[1], l[2], l[4]], i * 4); lit.push([...seen(l), l[2] * Z, (P.dark ? 1 : .8) * flicker(u + 5, i + 1)]); });
  shade('place', u + 5, W, H, { cam: [x, y, 1 / Z, push], pan, near: P.near ?? [0, 0, 0], drift: [...P.flow, P.ripple, P.sky], burst: P.burst ?? [0, 0, 0], L: lamps, cut: P.near ? 1 : 0, sway: P.sway, haze: WEATHER[s.weather]?.air[0] ?? 0, tint: air({ ...s, light: null }) }, I.place);
  if (s.who) { const base = z * 1.085; person(s, u, D, (a, foot, d) => { const [px, py] = seen([500 + (a - .5) * W / base + (TALL ? x - 500 : 0), 281 + (foot - .5) * H / base, 0, d]); return [px, py, Z / base * (1 + push * d)]; }); }
  if (s.captions?.length) floorShade(.78, 660); say(s, u, D, IT);
}

/** An object (book, letter, relic) floating over a backdrop. */
function float(s, u, D, I) {
  if (I.backdrop) { g.save(); g.globalAlpha = .42; cover(I.backdrop, 1.12 + u * .012); g.restore(); }
  motes(u, 60, '#cfd6e6', .5, 4, .3);
  if (I.image) { const h = (TALL ? 900 : 680) * (1 + u * .025), w = h * I.image.width / I.image.height; g.save(); g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 80; g.translate(W / 2, (TALL ? H * .37 : H / 2) - 6 * Math.sin(u * .6)); g.rotate(-.012 + u * .003); const k = Math.min(1, (TALL ? 960 : 1500) / w); g.drawImage(I.image, -w * k / 2, -h * k / 2, w * k, h * k); g.restore(); }
  if (s.captions?.length) floorShade(.9, 700); say(s, u, D, IT);
}
/** A candlelit parchment page with an engraving on one side. */
function page(s, u, D, I) {
  parchmentBg(u); const left = s.side === 'left';
  if (I.image) {
    const e = once(I.image, () => { const k = 1000 / Math.max(I.image.width, I.image.height), w = I.image.width * k | 0, h = I.image.height * k | 0; return canvas(w, h, (x) => { x.drawImage(I.image, 0, 0, w, h); x.globalCompositeOperation = 'destination-in'; x.translate(w / 2, h / 2); x.scale(w / 2, h / 2); const q = x.createRadialGradient(0, 0, .6, 0, 0, 1); q.addColorStop(0, '#000'); q.addColorStop(1, 'transparent'); x.fillStyle = q; x.fillRect(-1, -1, 2, 2); }); });
    const z = (.92 + u * .008) * (s.scale ?? 1); g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(e, (TALL ? W / 2 : left ? 500 : 1425) - e.width * z / 2, (TALL ? H * .31 : 545) - e.height * z / 2 + Math.sin(u * .7) * 8, e.width * z, e.height * z); g.restore();
  }
  lightPool(u); say(s, u, D, { place: left ? 'right' : 'left', width: 780, colour: 'ink', size: 72, shadow: 0, italic: true });
}
/** A picture of a room whose lights flicker, and can go out. With no lights it is a slow push-in on any picture. */
function room(s, u, D, I) {
  const im = I.image, k0 = im.width / 1536, a = new Float32Array(64);
  (s.lights ?? []).slice(0, 16).forEach((l, i) => {
    let v = flicker(u + 5, i + 1); const o = l.outAt; if (o != null) v = LOOK.calm ? Math.max(.012, v * (1 - ss(u, o - .4, o + .6))) : u < o ? v * (1 + .35 * ss(u, o - .18, o)) : Math.max(.012, 1.3 * Math.exp(-(u - o) * 13));
    a.set([l.x, l.y, l.radius ?? 110 * k0, v], i * 4);
    if (s.light) { const [x, y, z] = camera(s, im, u, D); lit.push([W / 2 + (l.x - x) * z, H / 2 + (l.y - y) * z, (l.radius ?? 110 * k0) * z * 2.4, v]); }
  });
  shade('room', u + 5, W, H, { cam: camera(s, im, u, D), L: a, dim: [im.width, im.height], k0 }, { A: im });
  motes(u, 50, '#ffcf8a', .7, 5, .4); if (s.captions?.length) floorShade(); say(s, u, D, IT);
}
/** Part of a picture (sky, sea, portal) swirls while the rest stays still. */
function flow(s, u, D, I) {
  const im = I.image, k0 = im.width / 1536, dim = [im.width, im.height];
  const { mask, fill } = once(s, () => {
    const mask = canvas(...dim, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); if (I.mask) return x.drawImage(I.mask, 0, 0, w, h); x.fillStyle = '#fff'; if (!s.opening) return x.fillRect(0, 0, w, h); x.filter = `blur(${2 * k0}px)`; x.beginPath(); s.opening.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.fill(); });
    // Spread the moving part's colours outwards, so the still part never smears into it.
    const cut = canvas(...dim, (x, w, h) => { x.drawImage(mask, 0, 0); const d = x.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) d.data[i + 3] = d.data[i] > 235 ? 255 : 0; x.putImageData(d, 0, 0); x.globalCompositeOperation = 'source-in'; x.drawImage(im, 0, 0); });
    const fill = canvas(...dim, (x) => { x.drawImage(im, 0, 0); for (const b of [90, 45, 22, 10, 4]) { x.filter = `blur(${b * k0}px)`; for (let i = 0; i < 5; i++) x.drawImage(cut, 0, 0); } x.filter = 'none'; x.drawImage(cut, 0, 0); });
    return { mask, fill };
  });
  const fl = (s.flashes ?? []).reduce((a, x) => a + (LOOK.calm ? .3 * ss(u, x - .5, x + .3) * (1 - ss(u, x + .3, x + 1.8)) : u > x ? Math.exp(-(u - x) * 5) : 0), 0), c = s.centre ?? [im.width / 2, im.height / 2], fa = s.flashAt ?? [...c, 250 * k0];
  shade('flow', u + 3, W, H, { cam: camera(s, im, u, D), dim, k0, speed: s.speed ?? 1, swirl: [...c, s.clockwise ? -1 : 1], flash: [fa[0], fa[1], fa[2] ?? 250 * k0, Math.min(1.2, fl)] }, { A: im, B: fill, M: mask });
  if (s.captions?.length) floorShade(.95, 620); say(s, u, D, IT);
}
/** Broken pieces of several pictures drift apart in the dark. */
function shards(s, u, D, I) {
  g.fillStyle = '#0a0705'; g.fillRect(0, 0, W, H); const im = I.images ?? [];
  const list = once(s, () => { const r = rng(21); return Array.from({ length: 13 }, (_, i) => { const n = 3 + (r() * 3 | 0), pg = [], R = 150 + r() * 170, a0 = r() * 6.3; for (let k = 0; k < n; k++) { const a = a0 + (k + r() * .55) / n * 6.283; pg.push([Math.cos(a) * R * (.65 + r() * .5), Math.sin(a) * R * (.65 + r() * .5)]); } return { pg, x: [.12, .32, .52, .72, .9, .2, .42, .64, .84, .1, .36, .6, .88][i] * W, y: (i < 5 ? .2 : i < 9 ? .5 : .8) * H + (r() - .5) * Y(120), rot: (r() - .5) * .5, sx: r(), sy: r(), z: .6 + r() * .7, d: r() }; }); });
  list.forEach((p, i) => {
    const a = ss(u, p.d * 2.2, p.d * 2.2 + .9), m = im[i % im.length]; if (!a || !m) return;
    g.save(); g.globalAlpha = a; g.translate(p.x + (p.x - W / 2) * .028 * u, p.y + (p.y - H / 2) * .028 * u + Math.sin(u * .35 + p.d * 9) * 10); g.rotate(p.rot + u * .02 * (p.d - .5)); g.scale(p.z, p.z); g.beginPath(); p.pg.forEach((q, k) => k ? g.lineTo(...q) : g.moveTo(...q)); g.closePath();
    g.save(); g.clip(); const q = Math.max(900 / m.width, 900 / m.height), w = m.width * q, h = m.height * q; g.drawImage(m, -w * (.3 + .4 * p.sx), -h * (.3 + .4 * p.sy), w, h); g.restore();
    g.strokeStyle = 'rgba(255,226,160,.75)'; g.lineWidth = 2; g.shadowColor = '#ffb84d'; g.shadowBlur = 14; g.stroke(); g.restore();
  });
  const q = g.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, TALL ? 800 : 900); q.addColorStop(0, 'rgba(8,5,3,.88)'); q.addColorStop(.5, 'rgba(8,5,3,.5)'); q.addColorStop(1, 'rgba(8,5,3,.1)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  say(s, u, D, { place: 'centre', size: 84 });
}
/** A bright drawing on black becomes a figure of light, can turn cold, and can crumble to dust. */
function figure(s, u, D, I) {
  const im = I.image, cold = s.coldAt == null ? 0 : ss(u, s.coldAt, s.coldAt + 1.4), die = s.dustAt == null ? -9 : u - s.dustAt;
  const { warm, blue, pts } = once(s, () => {
    const tint = (f) => canvas(im.width, im.height, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = f(x, h); x.fillRect(0, 0, w, h); });
    const warm = tint((x, h) => { const q = x.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#fff1c9'); q.addColorStop(.6, '#ffc970'); q.addColorStop(1, '#c9791f'); return q; }), blue = tint(() => '#b9cbe8');
    const w = 374, h = Math.max(1, Math.round(w * im.height / im.width)), d = canvas(w, h, (x) => x.drawImage(warm, 0, 0, w, h)).getContext('2d').getImageData(0, 0, w, h).data, r = rng(5), pts = [];
    for (let i = 0; i < 900000 && pts.length < 16000; i++) { const x = r() * w | 0, y = r() * h | 0, l = d[(y * w + x) * 4]; if (l > 60 && r() * 255 < l) pts.push([x / w, y / h, l / 255, r(), r(), r()]); }
    return { warm, blue, pts };
  });
  if (I.backdrop) { g.save(); cover(I.backdrop, 1.2 + u * .014, -u * 5); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${mix(84, 5, cold)},${mix(82, 6, cold)},${mix(118, 12, cold)})`; g.fillRect(0, 0, W, H); g.restore(); } else motes(u, 90, '#cfd6e6', .4, 4, .4 * (1 - .8 * cold));
  const z = 1 + u * .012 + .2 * cold, hh = Math.min(TALL ? 1150 : 940, (TALL ? 1000 : 900) * im.height / im.width) * z, ww = hh * im.width / im.height, x0 = (TALL ? W / 2 : s.side === 'left' ? 560 : s.side === 'centre' ? 960 : 1310) - ww / 2, y0 = TALL ? H * .36 - hh * .48 : 560 - hh * .48;
  const v = ss(u, .1, 2) * (1 - ss(die, 0, .8)); g.save(); g.globalCompositeOperation = 'screen';
  if (v > 0) { const d = (m, a) => { if (a > .005) { g.globalAlpha = a; g.drawImage(m, x0, y0, ww, hh); } }; d(warm, v * (1 - cold) * .85); d(blue, v * cold * .62); g.filter = 'blur(20px)'; d(warm, v * (1 - cold) * .3); d(blue, v * cold * .22); } g.restore();
  if (die > -.1) { g.save(); g.globalCompositeOperation = 'lighter'; for (const p of pts) { const k = cl((die - p[3] * 1.1 - (1 - p[1]) * .4 + .35) / 4), a = (1 - k) * ss(die, -.1, .3) * Math.min(1, p[2] * 1.2); if (a < .01) continue; const e = k * k, q = 1.8 + p[5] * 3; g.globalAlpha = a; g.fillStyle = cold > .5 ? (p[4] > .5 ? '#c9d6ea' : '#8fa3c4') : (p[4] > .5 ? '#ffd98a' : '#d08a34'); g.fillRect(x0 + p[0] * ww + e * (p[4] - .35) * 420 + Math.sin(p[3] * 30 + k * 4) * 26 * k, y0 + p[1] * hh + e * (300 + p[5] * 700), q, q); } g.restore(); }
  if (!TALL && s.side !== 'left' && s.side !== 'centre') { const q = g.createLinearGradient(0, 0, 1100, 0); q.addColorStop(0, 'rgba(2,2,8,.85)'); q.addColorStop(1, 'rgba(2,2,8,0)'); g.fillStyle = q; g.fillRect(0, 0, 1100, H); }
  if (TALL || s.side === 'centre') floorShade();
  say(s, u, D, { place: s.side === 'left' ? 'right' : s.side === 'centre' ? 'low' : 'left', width: 800, size: 84 });
}
/** Falling down a stone shaft with glowing veins. */
function shaft(s, u, D) {
  g.fillStyle = '#020204'; g.fillRect(0, 0, W, H); const vein = s.vein ?? [255, 176, 70], N = 17, cx = W / 2 + Math.sin(u * .33) * 50, cy = H / 2 + Math.cos(u * .27) * 32, pos = .55 * u + .0225 * u * u, dark = 1 - .6 * ss(u, D * .55, D);
  const rings = once('rings', () => { const r = rng(33); return Array.from({ length: 46 }, () => ({ c: Array.from({ length: 4 }, () => { let a = r() * 6.283, rad = 0; return Array.from({ length: 6 }, () => { const p = [a, rad]; a += (r() - .5) * .16; rad += .18 + r() * .08; return p; }); }), j: Array.from({ length: 40 }, () => r()), rot: r() * 6 })); });
  g.save();
  for (let i = 0; i <= N; i++) {
    const z = i + 1 - pos % 1, n = Math.floor(pos) + i, R = 820 / z, R2 = 820 / (z + 1), cr = rings[n % 46]; if (z < .02) continue;
    const l = Math.pow(cl(1 - z / N), 1.5) * dark * ss(z, .05, .7), rot = cr.rot + u * .02; g.beginPath();
    for (let k = 0; k <= 40; k++) { const a = k / 40 * 6.283 + rot, rr = R * (1 + (cr.j[k % 40] - .5) * .05); g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    const q = g.createRadialGradient(cx, cy, R2 * .9, cx, cy, R * 1.03); q.addColorStop(0, `rgb(${4 + 8 * l | 0},${6 + 15 * l | 0},${12 + 24 * l | 0})`); q.addColorStop(.86, `rgb(${14 + 42 * l | 0},${13 + 38 * l | 0},${20 + 50 * l | 0})`); q.addColorStop(1, `rgb(${20 + 105 * l | 0},${18 + 94 * l | 0},${26 + 118 * l | 0})`); g.fillStyle = q; g.fill(); g.strokeStyle = 'rgba(0,0,0,.9)'; g.lineWidth = Math.max(1, 12 / z); g.stroke();
    g.globalCompositeOperation = 'lighter';
    for (const p of cr.c) { g.beginPath(); p.forEach(([a, r], k) => { const rr = 820 / Math.max(.05, z + 1 - r); g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a + rot) * rr, cy + Math.sin(a + rot) * rr); }); g.strokeStyle = `rgba(${vein},${Math.min(1, l * (.55 + .45 * Math.sin(u * 1.7 + n * 1.3)) * 1.5).toFixed(3)})`; g.lineWidth = Math.max(.8, 6 / z); g.stroke(); }
    g.globalCompositeOperation = 'source-over';
  }
  g.restore(); const q = g.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, 900); q.addColorStop(0, 'rgba(0,0,0,.72)'); q.addColorStop(.55, 'rgba(0,0,0,.42)'); q.addColorStop(1, 'rgba(0,0,0,.05)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  say(s, u, D, { place: 'centre', italic: true });
}
/** Mist over dark water, for when there is no picture. */
function mist(s, u, D) {
  shade('mist', u, TALL ? 720 : 1280, TALL ? 1280 : 720, { tint: s.tint ?? [.50, .62, .74], seen: ss(u, 0, 1.6 * LOOK.dawn), seed: s.seed ?? 0 }); motes(u, LOOK.motes[1], LOOK.motes[0], LOOK.motes[2], 7, .35);
  if (s.captions?.length) floorShade(.8, 700); say(s, u, D, IT);
}
/** Walking through winding stone corridors, with nothing at the end to give the way. */
function corridor(s, u, D) {
  shade('corridor', u, TALL ? 720 : 1280, TALL ? 1280 : 720, { z0: 3 + u * 1.45 * (s.speed ?? 1), seen: ss(u, .1 * LOOK.dawn, 1.8 * LOOK.dawn) * (.9 + .12 * wander(u * 2.2, 3)), stone: s.stone ?? [.58, .47, .36] });
  if (s.captions?.length) floorShade(.9, 700); say(s, u, D, IT);
}
/** Nearly black, for a scene that is all words, props or drawn effects. */
/** The table a die rolls on: dark leather in the light of one candle. */
const TABLE = () => canvas(W, H, (x) => {
  x.fillStyle = '#1d120e'; x.fillRect(0, 0, W, H); [[90, .5, 'overlay'], [260, .5, 'soft-light'], [520, .35, 'overlay']].forEach(([n, a, how], i) => { x.globalAlpha = a; x.globalCompositeOperation = how; x.imageSmoothingQuality = 'high'; const q = noiseTile(40 + i, n), z = H / n * (i ? 1 : .4); for (let y = 0; y < H; y += n * z) for (let c = 0; c < W; c += n * z) x.drawImage(q, c, y, n * z, n * z); });
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
});
const SPIN = unit([.82, .52, -.24]);
/** A twenty-sided die tumbles in and lands on a number. A 20 shines gold, and a 1 goes cold and red. */
function roll(s, u, D) { filmed(u, u < LANDS ? Math.ceil(9 * (1 - u / LANDS) ** .75) : 1, (v) => rolling(s, v)); if (s.captions?.length) floorShade(.72, 700); say(s, u, D, IT); }
function rolling(s, u) {
  const no = s.roll ?? 20, k = cl(u / LANDS, 0, 1), left = 1 - k, r = Math.min(W * .3, H * .245), cx = W / 2, cy = TALL ? H * .42 : H * .385, since = u - LANDS, soft = LOOK.calm ? .5 : 0;
  g.drawImage(once('table', TABLE), 0, 0); const f = 1 + .03 * Math.sin(u * 6.1) + .02 * Math.sin(u * 10.7), best = no === 20, worst = no === 1, hit = ss(since, -.02 - soft, .1 + soft), warm = worst ? [255, 176 - 116 * hit, 96 - 56 * hit] : [255, 176, 96];
  const pool = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * .62 * f); pool.addColorStop(0, `rgba(${warm.map((v) => v | 0)},.34)`); pool.addColorStop(.4, 'rgba(60,24,12,.2)'); pool.addColorStop(1, 'rgba(4,2,3,.94)'); g.fillStyle = pool; g.fillRect(0, 0, W, H);
  // It comes in from the right, bounces three times, and slows until it stops.
  const x = cx + (W * .62 + r) * left ** 1.7, high = Math.abs(Math.cos(k * Math.PI * 3.5)) * left ** 1.25 * H * .34, y = cy - high, turn = Math.PI * 7 * left ** 1.75, big = r * (1 + high / H * .5), shine = best ? hit * (.8 + .2 * Math.sin(since * 2.2)) : worst ? hit * .6 : hit * .35, gold = worst ? [255, 60, 34] : [255, 204, 110];
  g.save(); g.translate(x + high * .35, cy + r * .82); g.scale(1, .3); const spread = r * (1.05 + high / H * 1.4), dim = .8 / (1 + high / H * 5), sh = g.createRadialGradient(0, 0, 0, 0, 0, spread); sh.addColorStop(0, `rgba(0,0,0,${dim})`); sh.addColorStop(.55, `rgba(0,0,0,${dim * .7})`); sh.addColorStop(1, 'transparent'); g.fillStyle = sh; g.fillRect(-spread, -spread, spread * 2, spread * 2); g.restore();
  if (since > -soft) {
    g.save(); g.globalCompositeOperation = 'lighter'; const glow = (a, size) => { const q = g.createRadialGradient(cx, cy, r * .4, cx, cy, size); q.addColorStop(0, `rgba(${gold},${a})`); q.addColorStop(.35, `rgba(${gold},${a * .32})`); q.addColorStop(1, 'transparent'); g.fillStyle = q; g.fillRect(0, 0, W, H); };
    glow(shine * .5, r * 2.9); const burst = Math.exp(-Math.max(0, since) * 3.4) * hit; glow(burst * (LOOK.calm ? .2 : .55) * (best || worst ? 1 : .35), r * 5);
    if (best || worst) { const ring = r * (1 + 4.4 * (1 - Math.exp(-Math.max(0, since) * 2.1))); g.strokeStyle = `rgba(${gold},${burst * .8})`; g.lineWidth = r * .05 * burst + .5; g.beginPath(); g.arc(cx, cy, ring, 0, 7); g.stroke(); }
    if (best) { const q = rng(77); for (let i = 0; i < 90; i++) { const a = q() * 6.283, far = r * (1.1 + 3.6 * q()) * (1 - Math.exp(-Math.max(0, since) * (1.3 + q()))), life = 1.6 + 2.6 * q(), v = cl(1 - since / life, 0, 1) * hit, px = cx + Math.cos(a) * far, py = cy + Math.sin(a) * far * .85 + since * since * r * .05; g.fillStyle = `rgba(255,${200 + 40 * q() | 0},130,${v * (.5 + .5 * Math.sin(since * (5 + 6 * q()) + i))})`; g.beginPath(); g.arc(px, py, r * (.008 + .014 * q()), 0, 7); g.fill(); } }
    g.restore();
  }
  const to = worst ? hit : 0, tone = worst ? { base: [44 + 4 * to, 13 - 5 * to, 46 - 32 * to], lit: [146 + 24 * to, 56 - 34 * to, 138 - 112 * to], line: hit > .5 ? '#ff8a66' : '#eac268', bright: '#ffe0d2' } : { base: [44, 13, 46], lit: [146, 56, 138] };
  drawDie(g, x, y, big, no, turn, SPIN, { ...tone, glow: hit * (best || worst ? 2.2 : 1), font: 'CinzelBold', width: r * .017 });
}
function dark(s, u, D) {
  const [a, b] = s.ground ?? ['#0b0d13', '#040508'], q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, W, H);
  motes(u, 40, LOOK.motes[0], .4, 6, .2); say(s, u, D, IT);
}
/** Eyes open in the dark, blink, look at the viewer and vanish. */
function eyes(s, u, D) {
  const under = s.where !== 'dark', rgb = s.colour ?? [222, 158, 40], a = s.openAt ?? D * .5, gone = s.closeAt ?? D - 1;
  g.save(); const z = 1 + u * .012, deep = H / 1080; g.translate(W / 2, 740 * deep); g.scale(z, z); g.translate(-W / 2, -740 * deep);
  if (under) g.drawImage(once('bed', bed), 0, 0); else { g.fillStyle = '#020203'; g.fillRect(-99, -99, W + 200, H + 200); motes(u, 40, '#8fa3c4', .3, 6, .25); }
  if (TALL) { g.translate(W / 2, s.bare ? -H * .24 : 0); g.scale(deep, deep); g.translate(-W / 2, 0); } // everything under the bed is closer
  const b = a + (gone - a) * .5; let o = ss(u, a, a + 1) * .8; if (u > b) o = u < b + .08 ? .8 * (1 - lin(u, b, b + .08)) : ss(u, b + .15, b + .29); if (u > gone) o = 1 - ss(u, gone, gone + .09);
  const look = mix(-.75, 0, ss(u, b + .05, b + .15)), y = (under ? 748 : 620) + Math.sin(u * 1.6) * 2.5; for (const sd of [-1, 1]) eye(W / 2 + sd * 118, y, 50, o, look, .8 + .2 * ss(u, b, b + .3), -sd, rgb, s.pupil ?? 'slit');
  g.restore(); say(s, u, D, { place: 'high', size: 92, italic: true });
}
function eye(x, y, s, open, look, br, sd, [r, gr, b], pupil) {
  if (open <= .01) return; g.save(); g.translate(x, y); g.globalCompositeOperation = 'lighter'; const h = g.createRadialGradient(0, 0, 0, 0, 0, s * 3.4); h.addColorStop(0, `rgba(${r},${gr},${b},${.24 * br * open})`); h.addColorStop(1, `rgba(${r},${gr},${b},0)`); g.fillStyle = h; g.fillRect(-s * 4, -s * 4, s * 8, s * 8); g.globalCompositeOperation = 'source-over';
  const o = open * s * .56, cx = look * s * .25; g.rotate(.13 * sd); g.beginPath(); g.moveTo(-s * 1.02, 0); g.bezierCurveTo(-s * .5, -o * 1.35, s * .5, -o * 1.35, s * 1.02, 0); g.bezierCurveTo(s * .5, o * 1.2, -s * .5, o * 1.2, -s * 1.02, 0); g.clip(); g.fillStyle = '#0d0702'; g.fillRect(-s * 2, -s, s * 4, s * 2);
  const q = g.createRadialGradient(cx, 0, s * .06, cx, 0, s * .68), lift = (v) => mix(v, 255, .6) | 0; q.addColorStop(0, `rgba(${lift(r)},${lift(gr)},${lift(b)},${br})`); q.addColorStop(.5, `rgba(${r},${gr},${b},${br})`); q.addColorStop(.85, `rgba(${r * .5 | 0},${gr * .4 | 0},${b * .3 | 0},${br})`); q.addColorStop(1, '#120600'); g.fillStyle = q; g.beginPath(); g.arc(cx, 0, s * .68, 0, 7); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 1.2; for (let i = 0; i < 30; i++) { const a = i * .2094; g.beginPath(); g.moveTo(cx + Math.cos(a) * s * .2, Math.sin(a) * s * .2); g.lineTo(cx + Math.cos(a + .06) * s * .62, Math.sin(a + .06) * s * .62); g.stroke(); }
  g.fillStyle = '#030100'; g.beginPath(); g.ellipse(cx, 0, s * (pupil === 'round' ? .27 : .115), s * (pupil === 'round' ? .27 : .5), 0, 0, 7); g.fill(); g.fillStyle = 'rgba(235,240,255,.85)'; g.beginPath(); g.arc(cx - s * .2, -s * .2, s * .065, 0, 7); g.fill();
  const lid = g.createLinearGradient(0, -o, 0, o); lid.addColorStop(0, 'rgba(0,0,0,.75)'); lid.addColorStop(.45, 'rgba(0,0,0,0)'); g.fillStyle = lid; g.fillRect(-s * 2, -o * 1.1, s * 4, o * 2.2); g.restore();
}
const bed = () => canvas(W, H, (x) => {
  const k = H / 1080; x.setTransform(k, 0, 0, k, W / 2 - 960 * k, 0); // drawn wide, and a tall frame shows the middle
  x.fillStyle = '#050608'; x.fillRect(0, 0, 1920, 1080); const r = rng(4), fl = x.createLinearGradient(0, 800, 0, 1080); fl.addColorStop(0, '#0a0c10'); fl.addColorStop(1, '#1d232c'); x.fillStyle = fl; x.fillRect(0, 800, 1920, 280);
  for (let i = -14; i <= 14; i++) for (const [d, c, w] of [[0, 'rgba(0,0,0,.75)', 5], [5, 'rgba(120,140,165,.10)', 2]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(960 + d + i * 88, 800); x.lineTo(960 + d + i * 158, 1080); x.stroke(); }
  x.globalAlpha = .2; x.globalCompositeOperation = 'overlay'; x.drawImage(noiseTile(40, 64), 0, 800, 1920, 900); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  const gp = x.createLinearGradient(0, 560, 0, 905); gp.addColorStop(.75, '#000'); gp.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gp; x.fillRect(0, 560, 1920, 345);
  const hem = Array.from({ length: 193 }, (_, i) => [i * 10, 604 + 9 * Math.sin(i * .043 + 1) + 5 * Math.abs(Math.sin(i * .125 + .4)) + 3 * Math.abs(Math.sin(i * .31))]), trace = (dy = 0) => hem.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1] + dy));
  x.save(); x.beginPath(); trace(); x.lineTo(1920, 0); x.lineTo(0, 0); x.clip(); x.fillStyle = '#10141b'; x.fillRect(0, 0, 1920, 700);
  for (let i = 0; i < 46; i++) { const X = r() * 1920, w = 26 + r() * 80, q = x.createLinearGradient(X - w, 0, X + w, 0); q.addColorStop(0, 'transparent'); q.addColorStop(.5, r() > .5 ? 'rgba(96,114,142,.17)' : 'rgba(0,0,0,.42)'); q.addColorStop(1, 'transparent'); x.save(); x.transform(1, 0, (r() - .5) * .09, 1, 0, 0); x.fillStyle = q; x.fillRect(X - w, 0, w * 2, 700); x.restore(); }
  const tp = x.createLinearGradient(0, 0, 0, 640); tp.addColorStop(0, 'rgba(2,3,5,.96)'); tp.addColorStop(.6, 'rgba(2,3,5,.62)'); tp.addColorStop(1, 'rgba(2,3,5,.12)'); x.fillStyle = tp; x.fillRect(0, 0, 1920, 700); x.restore();
  x.setLineDash([9, 7]); x.strokeStyle = 'rgba(120,140,170,.16)'; x.lineWidth = 1.5; for (const d of [-26, -34]) { x.beginPath(); trace(d); x.stroke(); } x.setLineDash([]); x.strokeStyle = 'rgba(130,152,184,.22)'; x.lineWidth = 2; x.beginPath(); trace(); x.stroke();
  const v = x.createRadialGradient(960, 720, 300, 960, 720, 1150); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.93)'); x.fillStyle = v; x.fillRect(0, 0, 1920, 1080);
});
/** Words written on a page as you watch. */
function ink(s, u, D) {
  parchmentBg(u, .85); lightPool(u, 860, 580, 1.35); drawProps(s, u);
  for (const c of s.captions ?? []) {
    const rows = c.text.split('\n'), size = c.size ?? 118, step = TALL ? 40 : 200, left = TALL ? 90 : 300; let at = c.at;
    rows.forEach((row, i) => {
      g.save(); g.font = type(size, 'body', true); const fit = Math.min(1, ((TALL ? W - 160 : 1500) - i * step) / g.measureText(row).width); g.font = type(size * fit, 'body', true); const w = g.measureText(row).width, need = row.length * (c.perLetter ?? .1), k = lin(u, at, at + need), x = left + i * (TALL ? step : 240), y = (TALL ? H * .47 - (rows.length - 1) * size * .68 : rows.length > 1 ? 500 : 570) + i * size * 1.36;
      if (u >= at) { g.save(); g.beginPath(); g.rect(x - 30, y - size * 1.2, w * k + 30 + (k === 1 ? 60 : 0), size * 1.9); g.clip(); g.fillStyle = '#1c0d05'; g.fillText(row, x, y); g.restore(); if (k < 1) { g.fillStyle = '#120803'; g.beginPath(); g.arc(x + w * k, y - 24 + Math.sin(k * 70) * 26, 6, 0, 7); g.fill(); } }
      g.restore(); at += need + .15;
    });
  }
}
/** The words a little lower than usual, clear of what stands or lies above them. */
const lower = (s, by) => TALL ? s : { ...s, captions: (s.captions ?? []).map((c) => ({ ...c, y: (c.y ?? 850) + by })) };
/** Shadow puppets on lamplit paper. */
function puppets(s, u, D) { theatre(s, u, D); say(lower(s, 80), u, D, IT); }
/** Fortune cards, dealt and turned over. */
function cards(s, u, D) { table(s, u); say(lower(s, 70), u, D, IT); }
/** A pop-up storybook. Its words are printed on the pages, but a phone is too narrow to read them there, so they go under the book. */
function book(s, u, D, I) {
  storybook(s, u, I.book); const k = I.book.turns ? ss(u, D - .5, D - .05) : 0, plain = k && canvas(cv.width, cv.height, (x) => x.drawImage(cv, 0, 0)); say(TALL ? s : { ...s, captions: [] }, u, D, IT);
  if (plain) { g.save(); g.globalAlpha = k; g.drawImage(plain, 0, 0, W, H); g.restore(); } // whatever is in front of the book goes before its page turns
}
/** An emblem in gold, on nothing. */
const gilded = (m) => once(m, () => canvas(m.width, m.height, (x, w, h) => { x.drawImage(m, 0, 0); const d = x.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { d.data[i + 3] = Math.max(d.data[i], d.data[i + 1], d.data[i + 2]) * d.data[i + 3] / 255; d.data[i] = 236; d.data[i + 1] = 200; d.data[i + 2] = 128; } x.putImageData(d, 0, 0); }));
/** Title, subtitle and date, one under another, on a tall frame. from is where they start, and still draws them all at once. Returns where they end. */
export function titleBlock(s, u, D, from, tempo = 1, big = 168) {
  g.save(); g.letterSpacing = '6px'; const room = W - 130; g.font = type(big, 'caps'); const list = s.title.split(/\s+/), wide = Math.max(...list.map((w) => g.measureText(w).width)); let size = big * Math.min(1, room / wide);
  let rows; for (;;) { g.font = type(size, 'caps'); rows = evenly(s.title, room); if (rows.length <= 4 || size < 50) break; size *= .92; }
  g.globalAlpha = ss(u, .1, 1.6 * tempo); g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = 30; g.fillStyle = COLOURS.gold; let y = from + size * .8; rows.forEach((r, i) => g.fillText(r, W / 2 + 3, y + i * size * 1.06)); y += (rows.length - 1) * size * 1.06; g.restore();
  const under = (text, o) => { const [c] = stacked([{ text, ...o }], {}, D, 'low'), n = c.text.split('\n').length; y += (o.gap ?? 60) + c.size * .9; caption({ ...c, y }, u, D); y += (n - 1) * c.size * 1.28; };
  if (s.subtitle) under(s.subtitle, { at: 2.6 * tempo, size: 58, colour: 'brass', spacing: 2, pace: .12, gap: 74 }); if (s.date) under(s.date, { at: 4.6 * tempo, size: 66, colour: 'gold', caps: true, spacing: 5, fade: 1.1, gap: 66 }); return y;
}
function tallTitle(s, u, D, I, tempo) {
  let y = H * .36;
  if (I.emblem) { const e = gilded(I.emblem), k = 560 / Math.max(e.width, e.height) * (1.1 - .1 * ss(u, 0, 2.4) + u * .004); g.save(); g.translate(W / 2, H * .27); g.rotate(s.spin ? -.4 * (1 - ss(u, 0, 3.4)) : 0); g.shadowColor = '#ff9d33'; g.shadowBlur = 46 + 14 * Math.sin(u * 2); g.drawImage(e, -e.width * k / 2, -e.height * k / 2, e.width * k, e.height * k); g.restore(); y = H * .46; }
  if (s.bare) return; const end = titleBlock(s, u, D, y, tempo);
  if (s.credit) { const [c] = stacked([{ text: s.credit, at: 3.6 * tempo, size: 30, colour: 'dim', pace: .01, shadow: 10 }], {}, D, 'low'); caption({ ...c, y: Math.max(H * .85, end + 100) }, u, D); }
}
/** The last card: emblem, title, subtitle, date and credit. */
function title(s, u, D, I) {
  if (I.backdrop) { g.save(); g.globalAlpha = .3; cover(I.backdrop, 1.15 + u * .012); g.restore(); } motes(u, 120, LOOK.motes[1] === 30 ? '#ffb45a' : LOOK.motes[0], 1.2, 31, .9);
  drawProps(s, u); const tempo = s.tempo ?? 1; if (TALL) { tallTitle(s, u, D, I, tempo); return; } let y = 560;
  if (I.emblem) {
    const e = gilded(I.emblem);
    const k = 470 / Math.max(e.width, e.height) * (1.1 - .1 * ss(u, 0, 2.4) + u * .004); g.save(); g.translate(W / 2, 320); g.rotate(s.spin ? -.4 * (1 - ss(u, 0, 3.4)) : 0); g.shadowColor = '#ff9d33'; g.shadowBlur = 46 + 14 * Math.sin(u * 2); g.drawImage(e, -e.width * k / 2, -e.height * k / 2, e.width * k, e.height * k); g.restore(); y = 735;
  }
  g.save(); g.globalAlpha = ss(u, .1, 1.6 * tempo); g.textAlign = 'center'; g.letterSpacing = '10px'; g.font = type(150, 'caps'); g.font = type(150 * Math.min(1, 1660 / g.measureText(s.title).width), 'caps'); g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = 30; g.fillStyle = COLOURS.gold; g.fillText(s.title, W / 2 + 5, y); g.restore();
  if (s.subtitle) caption({ text: s.subtitle, at: 2.6 * tempo, x: W / 2, y: y + 100, size: 54, colour: 'brass', spacing: 3, pace: .12 }, u, D);
  if (s.date) caption({ text: s.date, at: 4.6 * tempo, x: W / 2, y: y + 208, size: 62, colour: 'gold', caps: true, spacing: 8, fade: 1.1 }, u, D);
  if (s.credit) caption({ text: s.credit, at: 3.6 * tempo, x: W / 2, y: 1026, size: 24, colour: 'dim', pace: .01, shadow: 10 }, u, D);
}
export const EFFECTS = { backdrop, float, page, room, flow, shards, figure, shaft, corridor, mist, dark, eyes, roll, ink, puppets, cards, book, title };
