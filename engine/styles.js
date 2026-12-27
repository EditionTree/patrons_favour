// The choices people pick from. Used by the engine, the browser and the Studio, so it must stay plain data.
/** body and caps are font families from fonts.css. scale evens out how large they look. */
export const FONTS = {
  fell: { label: 'Old printed book', body: 'Fell', caps: 'FellSC', scale: 1, italic: true },
  cinzel: { label: 'Carved stone', body: 'Cinzel', caps: 'CinzelBold', scale: .86, italic: false },
  almendra: { label: 'Storybook', body: 'Almendra', caps: 'AlmendraSC', scale: 1, italic: true },
  cormorant: { label: 'Elegant and light', body: 'Cormorant', caps: 'CormorantSC', scale: 1.06, italic: true },
};
/** tints colour the mist. paper tints parchment. join is how one scene becomes the next. tracks are the opening and the turn, and free is a piece that needs no credit. sounds are [name, seconds, gain]. */
export const STYLES = {
  mysterious: { label: 'Mysterious', about: 'slow bells, moonlit mist, old print', font: 'fell', colours: {}, paper: null, motes: ['#cfd6e6', 30, .4], tints: [[.50, .62, .74], [.74, .56, .36], [.44, .66, .58], [.62, .52, .72]], join: 'mist', tracks: ['darkest-child', 'long-note-two'], free: 'under-still-water', sounds: { open: ['drone', 0, -3], threat: ['heartbeat', 2.5, 0], title: ['boom', 0, 0] } },
  dread: { label: 'Dread', about: 'cold, wrong and closing in', font: 'fell', colours: { bone: '#d5d8d2', gold: '#e6ddd0', brass: '#b9574a' }, paper: [.70, .74, .72], motes: ['#9aa79c', 22, .3], tints: [[.36, .44, .50], [.60, .20, .16], [.38, .46, .34]], join: 'fade', tracks: ['lost-frontier', 'unseen-horrors'], free: 'the-door-below', sounds: { open: ['drone', 0, 0], threat: ['heartbeat', 1.2, 3], title: ['thunder', 0, 2] } },
  epic: { label: 'Epic', about: 'brass, drums, embers and carved letters', font: 'cinzel', colours: { bone: '#f4ead2', gold: '#ffd98a', brass: '#e8a24c' }, paper: [1.08, 1, .88], motes: ['#ffab4a', 90, 1.8], tints: [[.92, .60, .26], [.86, .36, .16], [.52, .64, .84]], join: 'cut', tracks: ['crusade', 'five-armies'], free: 'banners-at-dawn', sounds: { open: ['boom', 0, -2], threat: ['braam', 0, 0], title: ['hit-drum', 0, 2] } },
  whimsical: { label: 'Whimsical', about: 'light, playful and a little magical', font: 'almendra', colours: { bone: '#fbf0d6', gold: '#ffe6a6', brass: '#a9dcc0' }, paper: [1.14, 1.12, 1.06], motes: ['#ffe9a8', 110, .9], tints: [[1.0, .78, .46], [.52, .92, .76], [.86, .68, 1.0], [.56, .78, 1.0]], join: 'blend', tracks: ['enchanted-valley', 'goblin-king'], free: 'lantern-fair', sounds: { open: null, threat: null, title: ['whoosh-by', 0, -4] } },
  sombre: { label: 'Sombre', about: 'grief, memory and quiet strings', font: 'cormorant', colours: { bone: '#dfe0e2', gold: '#ece6da', brass: '#a8b4c4' }, paper: [.84, .86, .90], motes: ['#c4ccd8', 26, .25], tints: [[.46, .52, .60], [.58, .52, .46], [.42, .48, .56]], join: 'blend', tracks: ['heavy-heart', 'lost-time'], free: 'what-the-snow-kept', sounds: { open: null, threat: null, title: ['bell-toll', 0, -4] } },
};
/** word: seconds between words. join: how long one scene takes to become the next. settle: least time after the words start to finish. perCut: most words in one caption. book: how long a storybook takes to open, or turn a page. */
export const PACES = {
  slow: { label: 'Slow burn', about: 'words appear one by one; 7 to 10 seconds a scene', word: .34, lead: 1.2, gap: .3, tail: .8, settle: 2.4, fadeIn: .9, fadeOut: .8, title: 10, join: 1.2, perCut: 16, letter: .1, ink: 5.4, book: 3 },
  steady: { label: 'Steady', about: '5 to 7 seconds a scene', word: .2, lead: .7, gap: .2, tail: .4, settle: 1.7, fadeIn: .5, fadeOut: .5, title: 8, join: .7, perCut: 13, letter: .07, ink: 4.2, book: 2.4 },
  fast: { label: 'Fast', about: 'quick cuts and short lines; 3 to 5 seconds a scene', word: .07, lead: .25, gap: .12, tail: .15, settle: 1.2, fadeIn: .15, fadeOut: .15, title: 6.5, join: .35, perCut: 12, letter: .045, ink: 2.8, book: 1.7 },
};
/** How one scene becomes the next. A storyboard without a choice fades through black. */
export const TRANSITIONS = {
  fade: { label: 'Fade through black', about: 'each scene goes dark before the next' },
  blend: { label: 'Blend', about: 'one scene melts into the next' },
  cut: { label: 'Cut', about: 'straight to the next, with no pause' },
  mist: { label: 'Drifting mist', about: 'mist rolls over and clears on the next scene' },
};
/** How scene n arrives, how it leaves, and the seconds that takes. Between two scenes of a storybook the page turns, whatever was chosen. */
export function joins(board, n) {
  const how = (i) => board.scenes[i]?.effect === 'book' && board.scenes[i - 1]?.effect === 'book' ? 'turn' : i > 0 && i < board.scenes.length ? board.scenes[i].transition ?? board.transition ?? 'fade' : 'fade';
  return { enter: how(n), leave: how(n + 1), seconds: Math.min((PACES[board.pace] ?? PACES.slow).join, ...board.scenes.slice(Math.max(0, n - 1), n + 2).map((s) => s.seconds / 3)) };
}
export const VOICES = {
  none: { label: 'No voice', about: 'words and music only' },
  record: { label: 'Record my own', about: 'read each line into your microphone' },
  deep: { label: 'Man: deep', about: 'a low, flat storyteller', spec: 'bm_lewis*.45+am_onyx*.55' },
  warm: { label: 'Man: warm', about: 'a lighter, friendlier storyteller', spec: 'bm_george*.5+am_michael*.5' },
  soft: { label: 'Woman: soft', about: 'a quiet, close voice', spec: 'bf_emma*.6+af_nicole*.4' },
  clear: { label: 'Woman: clear', about: 'a bright, steady storyteller', spec: 'bf_emma*.5+af_heart*.5' },
  whisper: { label: 'Woman: whisper', about: 'breath, with no voice behind it', spec: 'bf_emma', delivery: 'whisper' },
};
/** How the music moves through a trailer, and how it starts and finishes. The first of each is what happens if nothing is chosen. */
export const FLOWS = {
  opening: { label: 'One track all the way through', about: 'the same music from start to finish' },
  second: { label: 'One track: the other one', about: 'the mood\'s second track, from start to finish' },
  free: { label: 'One track that needs no credit', about: 'written for Patron\'s Favour, so no name has to appear on the title card' },
  blend: { label: 'Two tracks, blended', about: 'one melts into the other over 8 seconds' },
  cut: { label: 'Two tracks, sudden change', about: 'the music switches as the story turns' },
};
export const ENDS = {
  normal: { label: 'Short fades', about: 'in over 1.5 seconds, out over 3' },
  long: { label: 'Long fades', about: 'in over 5 seconds, out over 7' },
  none: { label: 'No fades', about: 'starts and stops at full volume' },
};
/** Where the exciting part of a track starts, in seconds, for when it takes over halfway. */
export const CLIMAX = { 'five-armies': 72, 'goblin-king': 54 };
/** How loud a piece of music is, from 0 to 1, x seconds in. Two that cross stay equally loud together. Used by the mix and the preview. */
export function loudness(m, x, length) {
  const fadeIn = m.fadeIn ?? 1, fadeOut = m.fadeOut ?? 3, a = fadeIn ? Math.min(1, Math.max(0, x / fadeIn)) : 1, b = fadeOut ? Math.min(1, Math.max(0, (length - x) / fadeOut)) : 1;
  return Math.min(a ** (m.crossIn ? .5 : 1.5), b ** (m.crossOut ? .5 : 1.5));
}
export const LENGTHS = [30, 60, 90];
/** By Kevin MacLeod. Any trailer that uses one must credit it. */
export const TRACKS = { 'darkest-child': 'Darkest Child', 'long-note-two': 'Long Note Two', 'lost-frontier': 'Lost Frontier', 'unseen-horrors': 'Unseen Horrors', crusade: 'Crusade', 'five-armies': 'Five Armies', 'enchanted-valley': 'Enchanted Valley', 'goblin-king': 'The Path of the Goblin King', 'heavy-heart': 'Heavy Heart', 'lost-time': 'Lost Time' };
/** Written for this project and free of copyright (CC0). */
export const FREE = { 'under-still-water': 'Under Still Water', 'the-door-below': 'The Door Below', 'banners-at-dawn': 'Banners at Dawn', 'lantern-fair': 'Lantern Fair', 'what-the-snow-kept': 'What the Snow Kept' };

/** The mood that a note's "tone" property describes. */
export function moodFor(tone = '') {
  for (const [mood, words] of [['dread', /dread|horror|terr(or|ify)|scar[ey]|gothic|creep|grim|nightmare/i], ['epic', /epic|hero|war\b|battle|action|adventur|glor|triumph/i], ['whimsical', /whims|light|fun|com(ic|edy)|play|silly|fey|fairy|cosy|cozy|charm/i], ['sombre', /som(br|b)|sad|grie|melanchol|mourn|tragic|bitter|elegi/i]]) if (words.test(tone)) return mood;
  return 'mysterious';
}
export const paceFor = (mood, template) => mood === 'epic' ? 'fast' : ['promo', 'oneshot', 'recap'].includes(template) || mood === 'whimsical' ? 'steady' : 'slow';
