// Painted places a scene can happen in, and the light and weather that work on any look. Plain data, shared by the engine, the Studio and the AI tools.
// The pictures are public domain (CC0), from The Metropolitan Museum of Art. scripts/make_backdrops.py cuts them into layers.
// Positions are on a frame 1000 wide and 562.5 high.
/** words: what it suits. near: how near the cut-out is, as [here, more to the right, more lower down], or null when nothing is cut out.
 *  flow: which way water goes (sideways by more than 2 is open water, and figures stand on the near shore), ripple: how much it shivers, sky: how fast clouds go, burst: spray thrown out from [x, y, how far], sway: how much leaves move.
 *  dark: the light in the room without its lamps. lamps: [x, y, how far, how near, a flame that shimmers], lit in the dark only when dark is null.
 *  focus: the middle of a tall frame. weather: what it starts with. */
export const PLACES = {
  coast: { label: 'Stormy coast', words: /\b(sea|seas|coast\w*|shores?|cliffs?|waves?|tides?|ocean|harbou?rs?|sail(s|ed|ing|ors?)?|ships?|shipwreck\w*|islands?|drown\w*|beach|lighthouses?)\b/i, near: [.86, 0, .12], flow: [16, 7], ripple: .8, sky: 7, burst: [235, 335, 260], sway: 0, dark: null, lamps: [], focus: 400, weather: 'rain', from: ['Northeaster', 'Winslow Homer', '1895', 11130] },
  forest: { label: 'Deep forest', words: /\b(forests?|woods|woodlands?|trees?|groves?|glades?|druids?|feywild|streams?|rivers?|thickets?)\b/i, near: [.62, 0, .2], flow: [2, 5], ripple: 1.3, sky: 6, burst: null, sway: 1.5, dark: null, lamps: [], focus: 640, weather: 'mist', from: ['The Forest Stream', 'Jacob van Ruisdael', 'about 1660', 437546] },
  mountains: { label: 'Mountain lake', words: /\b(mountains?|peaks?|lakes?|valleys?|highlands?|snow\w*|frozen|glaciers?|summits?)\b/i, near: [.68, -.28, 0], flow: [3, 0], ripple: 1.5, sky: 6, burst: null, sway: 0, dark: null, lamps: [], focus: 560, weather: 'mist', from: ['Mountain Scene', 'Albert Bierstadt', '1880 to 1890', 10151] },
  ruins: { label: 'Ancient ruins', words: /\b(ruins?|ruined|crumbl\w*|temples?|shrines?|relics?|monuments?)\b/i, near: [.52, 0, .5], flow: [0, 0], ripple: 0, sky: 8, burst: null, sway: 0, dark: null, lamps: [], focus: 640, weather: 'dust', from: ['Arches in Ruins', 'Hubert Robert', '1700s', 437472] },
  tavern: { label: 'Busy tavern', words: /\b(taverns?|inns?|ales?|drinking|feasts?|innkeepers?|barkeeps?|hearths?|tankards?)\b/i, near: [.68, 0, 0], flow: [0, 0], ripple: 0, sky: 0, burst: null, sway: 0, dark: [.30, .23, .23], lamps: [[985, 330, 330, .6, 1], [330, 90, 210, .3, 0], [560, 300, 330, .4, 0], [40, 330, 190, .6, 1]], focus: 520, weather: 'none', from: ['The Dance at the Inn', 'Adriaen van Ostade', '1652', 355165] },
  crypt: { label: 'Crypt', words: /\b(crypts?|tombs?|graves?|dungeons?|cellars?|catacombs?|buried|undead|prisons?|cells?|underground|sewers?)\b/i, near: [.86, 0, 0], flow: [0, 0], ripple: 0, sky: 0, burst: null, sway: 0, dark: [.36, .42, .50], lamps: [[577, 425, 300, .22, 1], [345, 425, 170, .22, 1], [715, 200, 260, .2, 0]], focus: 640, weather: 'mist', from: ['Design for a Stage Set of a Crypt', 'Carlo Ferrario', '1800s', 344911] },
  city: { label: 'Harbour city', words: /\b(city|cities|towns?|ports?|harbou?rs?|docks?|markets?|streets?|merchants?|guilds?|canals?)\b/i, near: null, flow: [2.5, 0], ripple: 1.7, sky: 5, burst: null, sway: 0, dark: null, lamps: [[62, 345, 62, .6, 0], [148, 345, 50, .45, 0], [262, 372, 56, .45, 0], [418, 382, 60, .45, 0], [742, 366, 48, .3, 0], [925, 318, 74, .6, 0]], focus: 460, weather: 'none', from: ['Venice, from the Porch of Madonna della Salute', 'J. M. W. Turner', 'about 1835', 437853] },
  throne: { label: 'Throne of the dead', words: /\b(lich(es)?|necromanc\w*|undead king|dead king|king of the dead|lord of the dead|death itself)\b/i, near: [.9, 0, 0], flow: [0, 0], ripple: 0, sky: 0, burst: null, sway: 0, dark: [.26, .27, .36], lamps: [[496, 172, 420, .24, 1], [885, 450, 90, .55, 1], [200, 520, 170, .5, 0]], focus: 500, weather: 'embers', from: ['Tomb with Death Enthroned as a Sphinx', 'Louis Jean Desprez', 'about 1779 to 1784', 405473] },
  palace: { label: 'Palace hall', words: /\b(kings?|queens?|princ(e|es|ess|esses)|emperors?|empress(es)?|thrones?|courts?|courtiers?|palaces?|castles?|crowns?|crowned|coronation|royal|dukes?|duchess(es)?|lords?|lad(y|ies)|nobles?)\b/i, near: [.72, 0, 0], flow: [0, 0], ripple: 0, sky: 0, burst: null, sway: 0, dark: [.52, .46, .44], lamps: [[590, 330, 260, .42, 1], [230, 330, 240, .3, 1], [90, 330, 220, .7, 1], [905, 330, 220, .7, 1]], focus: 640, weather: 'dust', from: ['Design for a Stage Set Showing the Interior of a Palace', 'Josef Platzer', 'late 1700s', 335795] },
};
export const KINDS = ['', '-behind', '-cut', '-map'];
/** The picture files a place is drawn from. */
export const filesOf = (id) => KINDS.filter((k) => PLACES[id].near || k === '' || k === '-map').map((k) => `backdrops/${id}${k}.webp`);
/** How the camera moves through a place. */
export const MOVES = { in: 'Slowly in', out: 'Slowly out', right: 'Left to right', left: 'Right to left', up: 'Upwards' };
/** mul is what the light does to red, green and blue. grey is how much colour it takes away. */
export const LIGHTS = {
  own: { label: 'As painted' },
  dusk: { label: 'Dusk', mul: [.97, .70, .58], grey: .1 },
  night: { label: 'Night', mul: [.29, .40, .58], grey: .6 },
  fire: { label: 'Firelight', mul: [.94, .60, .38], grey: .15 },
  cold: { label: 'Cold and pale', mul: [.62, .78, .84], grey: .6 },
  dread: { label: 'Blood red', mul: [.80, .31, .27], grey: .35 },
};
/** How much of each thing is in the air: [mist, rain, snow, embers, dust]. */
export const WEATHER = {
  none: { label: 'Clear', air: [0, 0, 0, 0, 0] },
  mist: { label: 'Light mist', air: [.5, 0, 0, 0, 0] },
  fog: { label: 'Thick fog', air: [1, 0, 0, 0, 0] },
  rain: { label: 'Rain', air: [.25, .7, 0, 0, 0] },
  storm: { label: 'Heavy rain', air: [.6, 1.25, 0, 0, 0] },
  snow: { label: 'Snow', air: [.25, 0, 1, 0, 0] },
  embers: { label: 'Embers', air: [.12, 0, 0, 1, 0] },
  dust: { label: 'Dust in the light', air: [.12, 0, 0, 0, 1] },
};
/** Looks that light and weather have no effect on. */
export const PLAIN = ['page', 'ink', 'puppets', 'cards', 'book', 'title'];
/** The place that suits some words best, or null. Give it only words players will see. */
export function placeFor(text) {
  const hits = (re) => new Set((text.match(new RegExp(re.source, 'gi')) ?? []).map((w) => w.toLowerCase())).size;
  const [best] = Object.entries(PLACES).map(([id, p]) => [id, hits(p.words)]).sort((a, b) => b[1] - a[1]); return best[1] ? best[0] : null;
}
/** Put a scene in a place. The place brings its own weather, unless the GM has chosen another. */
export function setPlace(x, id) {
  const usual = PLACES[x.place]?.weather ?? 'none'; if ((x.weather ?? 'none') === usual) { if (PLACES[id].weather === 'none') delete x.weather; else x.weather = PLACES[id].weather; } x.effect = 'backdrop'; x.place = id;
}
