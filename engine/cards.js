// Fortune cards: what can be on one, when each is dealt and turned, and how to change them. Plain data and arithmetic, shared by the engine, the Studio and the AI tools.
// The cards are this project's own design, not a copy of any deck. card-art.js draws them.
import { PLACES } from './backdrops.js';
import { figureOf, FIGURES, isOwn } from './figures.js';
import { PROPS } from './props.js';
export const MOST_CARDS = 3, LONGEST = 30;
/** What a card does when its moment comes. */
export const TURNS = { up: { label: 'Turns over' }, reversed: { label: 'Turns over, upside down' }, down: { label: 'Stays face down', about: 'it stirs and lets out some light, but players never see it' } };
export const CLOTHS = { violet: { label: 'Violet' }, crimson: { label: 'Crimson' }, green: { label: 'Green' }, black: { label: 'Black' } };
/** What a card can show: one of these, from the list beside it. */
export const FACES = { prop: PROPS, who: FIGURES, place: PLACES };
/** The name a card gets until the GM types one. */
export const usualName = (c) => isOwn(c.who) ? figureOf(c.who).label.slice(0, LONGEST) : c.image ? 'The Omen' : c.prop === 'd20' ? 'The Die' : `The ${(figureOf(c.who) ?? FACES.place[c.place] ?? PROPS[c.prop] ?? { label: 'Unknown' }).label.replace(/(?<![\w'])(?!(?:of|the)\b)[a-z]/g, (l) => l.toUpperCase())}`;
/** Seconds from the start until a scene's cards are all on the table. */
export const dealt = (n) => .35 + (n - 1) * .32 + .75;
/** How long a card takes to turn. */
export const TURN = .95;
/** When each card turns: with its own line, if it has one, and otherwise soon after the card before. captions are the scene's, once timed. */
export function turnsAt(cards, lines) { const out = []; cards.forEach((_, i) => { const line = lines[i]?.at; out.push(line != null ? Math.max(line - .25, i ? out[i - 1] + .5 : dealt(cards.length)) : i ? out[i - 1] + .75 : dealt(cards.length)); }); return out; }
/** Where card i of n is in the deal and the turn, t seconds in: slide 0 to 1, and turn 0 (its back) to 1 (its face). */
export function cardAt(i, turns, way, t) {
  const from = .35 + i * .32, x = Math.min(1, Math.max(0, (t - from) / .75)), slide = 1 - (1 - x) ** 3, k = Math.min(1, Math.max(0, (t - turns[i]) / TURN));
  if (way === 'down') { const q = Math.min(1, Math.max(0, (t - turns[i]) / 1.7)); return { slide, turn: .13 * Math.sin(q * Math.PI) ** 2 * (1 + .25 * Math.sin(q * 40)), stir: Math.sin(q * Math.PI) }; }
  return { slide, turn: k * k * (3 - 2 * k), stir: 0 };
}
/** Change what card c shows. what is { prop }, { who }, { place } or { image }. A name nobody typed changes with it. */
export function setFace(c, what) { const usual = !c.name || c.name === usualName(c); for (const k of ['prop', 'who', 'place', 'image']) delete c[k]; Object.assign(c, what); if (usual) c.name = usualName(c); }
/** Change what card c does. One that stays face down forgets its picture and name, so there is nothing hidden to give away. */
export function setWay(c, way) { if (way === 'down') { for (const k of ['who', 'place', 'image', 'name']) delete c[k]; c.prop = 'd20'; setFace(c, { prop: 'd20' }); } if (way === 'up') delete c.way; else c.way = way; }
/** A new card. */
export const newCard = (i = 0) => { const c = {}; setFace(c, { prop: ['lantern', 'crown', 'sword'][i % 3] }); return c; };
/** What is wrong with a scene's cards, in plain words. found(picture) says whether a picture is there, and secret(words) whether they give something away. */
export function wrongCards(cards, found, secret, people = FIGURES) {
  if (!Array.isArray(cards) || !cards.length || cards.length > MOST_CARDS) return [`"cards" must be a list of 1 to ${MOST_CARDS} cards.`]; const out = [];
  cards.forEach((c, i) => {
    const at = `card ${i + 1}`, shows = c && typeof c === 'object' ? ['prop', 'who', 'place', 'image'].filter((k) => c[k] != null) : []; if (shows.length !== 1) { out.push(`${at} needs exactly one of prop, who, place or image.`); return; }
    const [k] = shows; if (k === 'image' ? typeof c.image !== 'string' || !found(c.image) : !Object.hasOwn(k === 'who' ? people : FACES[k], c[k])) out.push(k === 'image' ? `${at}: can't find the picture "${c.image}" inside the project folder.` : `${at}: there is no ${k} called "${c[k]}". Choose from: ${Object.keys(FACES[k]).join(', ')}.`);
    if (c.way != null && !Object.hasOwn(TURNS, c.way)) out.push(`${at}: "way" must be one of: ${Object.keys(TURNS).join(', ')}.`);
    if (c.name != null && (typeof c.name !== 'string' || c.name.length > LONGEST)) out.push(`${at}: its name can be at most ${LONGEST} letters.`); else if (/\[REDACTED\]/i.test(c.name ?? '') || secret(c.name)) out.push(`${at}: its name gives away something you marked secret. Change it.`);
  }); return out;
}
