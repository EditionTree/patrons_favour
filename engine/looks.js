// What a scene can show, and how to change it. Used by the Studio's page and by a connected AI, so both do exactly the same thing.
import { PLACES, placeFor, setPlace } from './backdrops.js';
import { ROOMY, setWho } from './figures.js';
import { SOUNDS } from './sounds.js';
import { setBook } from './book.js';
import { newCard } from './cards.js';
import { setPlay } from './puppets.js';
import { STYLES } from './styles.js';
import { inkRows, isLabel } from './timing.js';
import { INKY } from './trace.js';
/** Each look: its name, and whether it needs a picture. */
export const LOOKS = { backdrop: ['Painted place', 0], room: ['Picture, slow camera move', 1], float: ['Picture floating in the dark', 1], page: ['Old page', 0], flow: ['Picture that swirls (sea, sky, magic)', 1], figure: ['Figure of light (needs a drawing on black)', 1], shards: ['Broken pieces of pictures', 1], mist: ['Mist over dark water', 0], dark: ['Plain darkness, for words, props or effects', 0], corridor: ['Winding stone corridor', 0], shaft: ['Falling down a shaft', 0], eyes: ['Eyes in the dark', 0], roll: ['Dice roll, landing on a number', 0], puppets: ['Shadow puppets', 0], cards: ['Fortune cards', 0], book: ['Pop-up storybook', 0], ink: ['Written by hand as you watch', 0] };
/** Settings that belong to one look, and make no sense in the next. */
const EXTRA = ['image', 'images', 'backdrop', 'lights', 'camera', 'mask', 'opening', 'centre', 'speed', 'swirl', 'flashes', 'flashAt', 'clockwise', 'side', 'scale', 'coldAt', 'dustAt', 'vein', 'stone', 'tint', 'seed', 'where', 'openAt', 'closeAt', 'colour', 'pupil', 'ground', 'phone', 'move', 'roll', 'play', 'lead', 'other', 'behind', 'lamp', 'cards', 'cloth', 'book', 'bookFor'];
/** The colour of a new misty scene: the mood's, in turn. */
export const mist = (board, n) => { const L = STYLES[board.style] ?? STYLES.mysterious; return { tint: L.tints[n % L.tints.length], seed: n }; };
/** The words of a scene, without the name above them. */
export const linesOf = (s) => (s.captions ?? []).filter((c) => !isLabel(c));
/** Whether a scene's words can be written by hand: one line, and not too long. */
export const canInk = (s) => { const l = linesOf(s); return l.length === 1 && Boolean(inkRows(l[0].text.replace(/\n/g, ' '))); };
/** Give scene x, the nth on the board, another look. pictures are the ones in the project. */
export function setLook(board, x, n, look, pictures) {
  const was = x.effect, { image, place } = x, pic = x.image ?? x.backdrop ?? x.images?.[0] ?? pictures[0]; for (const k of EXTRA) delete x[k]; x.effect = look; if (!ROOMY.includes(look)) setWho(x, null); if (!INKY.includes(look)) setBegins(x, 'shown');
  if (look === 'backdrop') setPlace(x, placeFor(linesOf(x).map((c) => c.text).join(' ')) ?? Object.keys(PLACES)[n % 4]); else if (x.place) { if (x.weather === PLACES[x.place].weather) delete x.weather; delete x.place; }
  if (was === 'roll') { x.sounds = x.sounds?.filter((q) => q.name !== 'dice'); if (!x.sounds?.length) delete x.sounds; } if (look === 'roll') { x.roll = 20; if (!x.sounds?.some((q) => q.name === 'dice')) (x.sounds ??= []).push({ name: 'dice', when: 'start', at: 0, gain: 0 }); }
  if (look === 'puppets') setPlay(x); if (was === 'cards') { x.sounds = x.sounds?.filter((q) => q.when !== 'cards'); if (!x.sounds?.length) delete x.sounds; } if (look === 'cards') { x.cards = [newCard()]; (x.sounds ??= []).push({ name: 'card', when: 'cards', gain: SOUNDS.card.gain }); }
  if (was === 'book') { x.sounds = x.sounds?.filter((q) => q.name !== 'page-turn' || q.when !== 'start'); if (!x.sounds?.length) delete x.sounds; }
  if (look === 'book') { setBook(x, image ? { image } : { place: place ?? placeFor(linesOf(x).map((c) => c.text).join(' ')) ?? 'forest' }); if (!x.sounds?.some((q) => q.name === 'page-turn')) (x.sounds ??= []).push({ name: 'page-turn', when: 'start', at: 0, gain: SOUNDS['page-turn'].gain }); }
  if (look === 'shards') x.images = pictures.slice(0, 6); else if (LOOKS[look][1]) x.image = pic; if (look === 'mist') Object.assign(x, mist(board, n));
  if (look === 'ink') x.captions = linesOf(x).map((c) => ({ text: inkRows(c.text.replace(/\n/g, ' ')) ?? c.text, at: 1, ...(c.voice ? { voice: c.voice, recorded: c.recorded } : {}) })); else if (was === 'ink') for (const c of x.captions ?? []) { c.text = c.text.replace(/\n/g, ' '); delete c.perLetter; }
}
/** Begin a scene with its picture there, or as an ink drawing, with the sound of the pen. */
export function setBegins(x, how) {
  if (how === 'ink' && x.begins !== 'ink') { x.begins = 'ink'; if (!x.sounds?.some((q) => q.name === 'pen')) (x.sounds ??= []).push({ name: 'pen', when: 'start', at: 0, gain: SOUNDS.pen.gain }); }
  else if (how !== 'ink' && x.begins) { delete x.begins; delete x.inkFor; x.sounds = x.sounds?.filter((q) => q.name !== 'pen' || q.when !== 'start'); if (!x.sounds?.length) delete x.sounds; }
}
/** Give a scene another picture, or none. Lamps and camera moves were placed for the old one. */
export function setPicture(x, p) { for (const k of ['lights', 'camera', 'opening', 'mask', 'centre', 'flashAt', 'phone']) delete x[k]; if (p) x.image = p; else delete x.image; }
