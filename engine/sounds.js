// The bundled sound effects, and when each one plays. Used by the mix, the preview and the Studio, so it must stay plain data.
import { dealt, turnsAt } from './cards.js';
/** seconds is the length of the file. long ones can run under a whole scene. words are what in a line suggests it. gain is where its volume starts, in decibels. */
export const SOUNDS = {
  wind: { label: 'Wind', group: 'Weather and places', seconds: 14, long: true, gain: -10, words: /\b(winds?|gales?|bree\w*|howl\w*|cold|mountains?|snow\w*|desert|plains?|cliffs?)\b/i },
  rain: { label: 'Rain', group: 'Weather and places', seconds: 12, long: true, gain: -10, words: /\b(rain\w*|storm\w*|downpour|wet|autumn)\b/i },
  thunder: { label: 'Thunder', group: 'Weather and places', seconds: 9.5, gain: 2, words: /\b(thunder\w*|storm\w*|lightning|tempest)\b/i },
  fire: { label: 'Fire crackling', group: 'Weather and places', seconds: 12, long: true, gain: -10, words: /\b(fires?|flames?|burn\w*|camp\w*|hearth|torch\w*|embers?|ash(es)?|inn|tavern)\b/i },
  waves: { label: 'Waves', group: 'Weather and places', seconds: 16, long: true, gain: -10, words: /\b(seas?|ocean|waves?|tides?|shores?|coast\w*|ships?|harbou?r|lakes?|sail\w*|beach|drown\w*)\b/i },
  tavern: { label: 'Tavern crowd', group: 'Weather and places', seconds: 14, long: true, gain: -6, words: /\b(taverns?|inn|inns|ale|crowd\w*|market\w*|feasts?|bar|drink\w*|festival)\b/i },
  door: { label: 'Creaking door', group: 'People and things', seconds: 4.9, gain: 0, words: /\b(doors?|gates?|hinges?|crypts?|cellars?|enter\w*|opens?|opened)\b/i },
  footsteps: { label: 'Footsteps', group: 'People and things', seconds: 6.2, gain: 0, words: /\b(footsteps?|walk\w*|steps?|follow\w*|corridors?|halls?|stairs?|behind)\b/i },
  swords: { label: 'Swords clashing', group: 'People and things', seconds: 3.6, gain: 0, words: /\b(swords?|blades?|battles?|fight\w*|fought|war|duels?|steel|knights?|armies|army|attack\w*)\b/i },
  dice: { label: 'Dice rolling', group: 'People and things', seconds: 2.4, gain: 0, words: /\b(dice|die|roll\w*|luck\w*|chance|fate|gambl\w*|initiative)\b/i },
  coins: { label: 'Coins', group: 'People and things', seconds: 2.4, gain: -2, words: /\b(coins?|gold|silver|treasure\w*|pay|paid|price|reward\w*|thie(f|ves)|merchants?|debts?)\b/i },
  'page-turn': { label: 'Page turning', group: 'People and things', seconds: .9, gain: 0, words: /\b(books?|pages?|letters?|scrolls?|librar\w*|journal|written|wrote|tomes?|maps?)\b/i },
  pen: { label: 'Pen on paper', group: 'People and things', seconds: 3.5, gain: -4, words: /\b(ink|quills?|wrote|written|writ\w*|letters?|sign(ed|s)?|draw(n|s|ing)?|sketch\w*|scribes?)\b/i },
  card: { label: 'Card on a table', group: 'People and things', seconds: 1.4, gain: 0, words: /\b(cards?|fortunes?|fates?|omens?|prophec\w*|gambl\w*|deals?|dealt)\b/i },
  puff: { label: 'Flame going out', group: 'People and things', seconds: .7, gain: 0, words: /\b(candles?|snuff\w*|lanterns?|lamps?|went out|goes out)\b/i },
  chains: { label: 'Chains', group: 'People and things', seconds: 6.2, gain: 0, words: /\b(chain\w*|shackle\w*|prison\w*|dungeons?|captives?|captured|bound|jail\w*|cells?|manacle\w*)\b/i },
  roar: { label: "Dragon's roar", group: 'Creatures and magic', seconds: 7, gain: 2, words: /\b(dragons?|roar\w*|wyrms?|wyverns?|drakes?|monsters?|lair)\b/i },
  wingbeats: { label: 'Great wings beating', group: 'Creatures and magic', seconds: 7.2, gain: 2, words: /\b(wings?|winged|flew|fly|flying|flies|soar\w*|dragons?|griffins?|overhead)\b/i },
  growl: { label: "Monster's growl", group: 'Creatures and magic', seconds: 6.4, gain: 0, words: /\b(growl\w*|snarl\w*|monsters?|beasts?|creatures?|demons?|fiends?|lurk\w*|claws?|teeth|fangs?|hungry|hunger)\b/i },
  wolves: { label: 'Wolves howling', group: 'Creatures and magic', seconds: 10.5, gain: 0, words: /\b(wol(f|ves)|howl\w*|beasts?|pack|moon\w*|hunt\w*|forests?|woods?)\b/i },
  whispers: { label: 'Ghostly whispers', group: 'Creatures and magic', seconds: 14, long: true, gain: -10, words: /\b(whisper\w*|ghosts?|ghostly|spirits?|haunt\w*|voices?|souls?|spect(re|er)s?|undead|madness)\b/i },
  spell: { label: 'Spell being cast', group: 'Creatures and magic', seconds: 5.4, gain: 0, words: /\b(spells?|cast|casts|casting|fireballs?|sorcer\w*|wizards?|warlocks?|mages?|arcane|ritual)\b/i },
  magic: { label: 'Magic', group: 'Creatures and magic', seconds: 6.2, gain: -2, words: /\b(magic\w*|spells?|wizards?|witch\w*|enchant\w*|fey|curse\w*|portals?|arcane|stars?)\b/i },
  'bell-toll': { label: 'Bell', group: 'For drama', seconds: 9.5, gain: 0, words: /\b(bells?|toll\w*|church\w*|temples?|funeral|midnight|dead)\b/i },
  heartbeat: { label: 'Heartbeat', group: 'For drama', seconds: 1.5, gain: 0, words: /\b(hearts?|fear\w*|afraid|blood|dread|hid(e|ing|den))\b/i },
  drone: { label: 'Low hum', group: 'For drama', seconds: 12, long: true, gain: -3, words: /\b(dark\w*|deep|silen\w*|void|tombs?)\b/i },
  boom: { label: 'Deep boom', group: 'For drama', seconds: 8.5, gain: 0 },
  'hit-drum': { label: 'Drum hit', group: 'For drama', seconds: 3.2, gain: 0 },
  braam: { label: 'Brass blast', group: 'For drama', seconds: 6.5, gain: 0 },
  riser: { label: 'Rising tension', group: 'For drama', seconds: 3, gain: 0 },
  'whoosh-in': { label: 'Whoosh, building', group: 'For drama', seconds: 1, gain: 0 },
  'whoosh-by': { label: 'Whoosh, passing', group: 'For drama', seconds: 1.3, gain: 0 },
};
/** Each card heard as it lands, more softly, and then as it turns. */
const cardSounds = (s) => [...s.cards.map((_, i) => [dealt(i + 1) - .35, 7]), ...turnsAt(s.cards, (s.captions ?? []).filter((c) => !(c.silent && c.caps))).flatMap((at, i) => s.cards[i].way === 'down' ? [] : [[at + .3, 0]])];
/** When a sound plays. Without one of these, "at" is a number of seconds that stays put. */
export const WHEN = { start: 'At the start', words: 'With the words', end: 'As the scene ends', scene: 'All through the scene', trailer: 'All through the trailer', cards: 'With each card' };
/** The times that make sense in a scene. Only a card scene has cards. */
export const whens = (s) => Object.entries(WHEN).filter(([id]) => id !== 'cards' || s.effect === 'cards');
const OVER = 1.5, r = (n) => +n.toFixed(3);

/** Work out where each sound in a scene starts, once its words have been timed. */
export function placed(s, isLabel = () => false) {
  if (Array.isArray(s.sounds)) s.sounds = s.sounds.map((x) => {
    if (!x || typeof x !== 'object' || !Object.hasOwn(WHEN, x.when ?? '')) return x;
    const first = (s.captions ?? []).find((c) => !isLabel(c))?.at ?? (s.effect === 'title' ? .1 : 0); return { ...x, at: x.when === 'words' ? first : x.when === 'end' ? r(Math.max(0, s.seconds - 1)) : x.name === 'page-turn' && s.bookFor ? r(s.bookFor * .3) : 0 }; // heard as the page of a storybook moves
  });
  return s;
}
/**
 * Every sound in a trailer, in seconds from its beginning. One that runs on is laid in overlapping pieces, and carries straight through
 * neighbouring scenes that share it. lengthOf(name) gives the seconds in a sound.
 */
export function cues(scenes, starts, total, lengthOf) {
  const out = [], runs = [];
  scenes.forEach((s, i) => {
    for (const x of s.sounds ?? []) {
      const gain = x.gain ?? 0, end = starts[i] + s.seconds;
      if (x.when === 'trailer') { if (!runs.some((q) => q.all && q.name === x.name)) runs.push({ name: x.name, gain, from: 0, to: total, all: true }); }
      else if (x.when === 'scene') { const q = runs.find((y) => !y.all && y.name === x.name && y.gain === gain && Math.abs(y.to - starts[i]) < .05); if (q) q.to = end; else runs.push({ name: x.name, gain, from: starts[i], to: end }); }
      else if (x.when === 'cards' && s.cards?.length) for (const [at, less] of cardSounds(s)) out.push({ name: x.name, gain: gain - less, at: r(starts[i] + at) });
      else out.push({ name: x.name, gain, at: starts[i] + (x.at ?? 0) });
    }
  });
  for (const { name, gain, from, to } of runs) {
    const len = lengthOf(name); if (!(len > 0)) continue; const over = Math.min(OVER, len / 3), edge = Math.min(1, (to - from) / 3);
    for (let at = from; ; at += len - over) { const last = to - at <= len; out.push({ name, gain, at: r(at), seconds: r(Math.min(len, to - at)), fadeIn: at === from ? edge : over, fadeOut: last ? edge : over, ...(at === from ? {} : { crossIn: true }), ...(last ? {} : { crossOut: true }) }); if (last) break; }
  }
  return out;
}
