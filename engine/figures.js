// People and creatures who can stand in a scene. Plain data, shared by the engine, the Studio and the AI tools.
// The pictures are public domain (CC0), from The Metropolitan Museum of Art. scripts/make_figures.py cuts them out.
/**
 * cloth: how much it moves in the air. beast: a creature. size: how big it is beside a person. eyes: where they are in the picture, across and down. glow: their colour when they shine.
 * from: the original's title, maker, date and museum number. Every figure looks to the left, or at you.
 */
export const FIGURES = {
  stranger: { label: 'Cloaked stranger', cloth: 1, eyes: [[.305, .084], [.395, .081]], glow: [255, 176, 84], from: ['Mourner', 'Étienne Bobillet and Paul Mosselman', 'about 1453', 464366] },
  knight: { label: 'Knight', cloth: 0, eyes: [[.38, .09], [.505, .089]], glow: [150, 200, 255], from: ['Armor', 'Kunz Lochner', '1548', 23198] },
  keeper: { label: 'Robed scholar', cloth: 1, eyes: [[.628, .088], [.72, .09]], glow: [255, 190, 100], from: ['Mourner', 'Étienne Bobillet and Paul Mosselman', 'about 1453', 464369] },
  traveller: { label: 'Traveller', cloth: .7, eyes: [[.45, .108], [.53, .109]], glow: [255, 200, 120], from: ['An Italian Pilgrim', 'Dominique-Ferréol-Louis Papety', '1800s', 337918] },
  dragon: { label: 'Dragon', beast: true, cloth: 0, size: 1.15, eyes: [[.335, .074]], glow: [255, 140, 40], from: ['Dragon', 'an unknown Italian artist', '1600s', 195357] },
  rider: { label: 'Skeleton rider', beast: true, cloth: 0, size: 1.1, eyes: [[.56, .1]], glow: [150, 230, 255], from: ['Death', 'an unknown German artist', 'mid-1600s', 193613] },
  hydra: { label: 'Hydra', beast: true, cloth: 0, size: 1.1, eyes: [[.117, .085], [.16, .167], [.297, .116], [.505, .116], [.58, .21], [.618, .283]], glow: [190, 255, 90], from: ['Hercules Killing the Hydra of Lerna', 'Battista Franco', 'after 1552', 371744] },
  fiend: { label: 'Three-headed fiend', beast: true, cloth: 0, eyes: [[.065, .179], [.113, .165], [.171, .125]], glow: [255, 60, 40], from: ['The Chimera', 'Louis Jean Desprez', 'about 1780', 336133] },
  griffin: { label: 'Griffin', beast: true, cloth: 0, eyes: [[.302, .095]], glow: [255, 210, 90], from: ['Griffin', 'Martin Schongauer', '1400s', 336196] },
};
/** What makes a GM's own character's id, and where a trailer keeps its pictures. */
export const OWN_ID = /^own-[0-9a-f]{10}$/, OWN_ART = /^people\/own-[0-9a-z-]+\.(webp|png)$/;
/** How a part of a GM's own character moves as a shadow puppet. puppets.js says how much. */
export const PARTS = { head: { label: 'Head' }, strike: { label: 'Arm that strikes' }, arm: { label: 'Other arm' }, leg: { label: 'Leg' }, sway: { label: 'Something that sways' } };
export const MOST_PARTS = 8, MOST_EYES = 6, LONGEST_NAME = 40;
const own = new Map();
/** Take in the GM's own characters that a trailer uses. people is the board's list of them. */
export function enrol(people) { own.clear(); for (const [id, p] of Object.entries(people ?? {})) own.set(id, { ...p, figure: { label: p.label, beast: Boolean(p.beast), cloth: 0, size: p.beast ? 1.1 : 1, blind: !p.eyes?.length, eyes: p.eyes?.length ? p.eyes : [[p.mid / p.wide, .09]], glow: [255, 205, 130] } }); }
export const isOwn = (id) => own.has(id), ownOf = (id) => own.get(id), figureOf = (id) => FIGURES[id] ?? own.get(id)?.figure;
/** Where a figure's picture is: [file, folder]. kind is "image" or "puppet". */
export const artOf = (id, kind = 'image') => own.has(id) ? [own.get(id)[kind], '/project/'] : [`figures/${id}${kind === 'puppet' ? '-puppet' : ''}.webp`, '/engine/'];
/** Everybody a trailer can use: ours, and the GM's own that are in it. */
export const everyone = (board, ours = FIGURES) => ({ ...ours, ...(board?.people ?? {}) });
/** Which figures a scene shows, by id. */
export const shownIn = (s) => [ROOMY.includes(s.effect) && s.who, ...(s.effect === 'puppets' ? [s.lead, s.other] : []), ...(s.effect === 'cards' ? (s.cards ?? []).map((c) => c?.who) : []), ...(s.effect === 'book' ? [s.book?.left, s.book?.right] : [])].filter(Boolean);
/** What is wrong with a trailer's own characters, in plain words. found(picture) says whether a picture is there. */
export function wrongPeople(people, found) {
  if (people == null) return []; if (typeof people !== 'object' || Array.isArray(people)) return ['"people" must be a list of characters by id.'];
  const num = (v, a, b) => typeof v === 'number' && v >= a && v <= b, dot = (p, a, b) => Array.isArray(p) && p.length === 2 && p.every((v) => num(v, a, b)), many = (l, most, f) => l == null || (Array.isArray(l) && l.length <= most && l.every(f));
  return Object.entries(people).flatMap(([id, p]) => {
    if (!OWN_ID.test(id) || !p || typeof p !== 'object') return [`there is no character called "${id.slice(0, 40)}".`]; const name = typeof p.label === 'string' && p.label.trim() && p.label.length <= LONGEST_NAME ? p.label : null; if (!name) return ['a character has no name, or a very long one.'];
    if (['image', 'puppet'].some((k) => !OWN_ART.test(p[k] ?? '') || !found(p[k]))) return [`the pictures of "${name}" are missing. Choose them again, or take them out of the scene.`];
    return num(p.wide, 20, 9000) && num(p.mid, 0, p.wide) && many(p.eyes, MOST_EYES, (e) => dot(e, 0, 1)) && many(p.parts, MOST_PARTS, (q) => q && Object.hasOwn(PARTS, q.kind) && dot(q.at, -500, 9500) && Array.isArray(q.cut) && q.cut.length > 2 && many(q.cut, 80, (c) => dot(c, -500, 9500))) ? [] : [`"${name}" can't be read. Open them again and save them.`];
  });
}
/** How a figure comes into the scene. */
export const ENTRANCES = {
  still: { label: 'Already there', about: 'They are there from the start.' },
  dark: { label: 'Step out of the dark', about: 'A black shape at first, then the light reaches them.' },
  eyes: { label: 'Only the eyes, then the rest', about: 'The scene is dark, two eyes open, and then you see who it is.' },
  shadow: { label: 'Just a shadow passing', about: 'Their shadow crosses the scene, and you never see them.' },
};
/** Where a figure stands, as a part of the frame's width: on a wide frame, and on a tall one. */
export const STANDS = { left: ['Left', .23, .3], middle: ['Middle', .5, .5], right: ['Right', .77, .7] };
/** How near it is: its height and where its feet are, as parts of the frame's height, wide then tall. haze is how much air is in front of it, and move is how much it passes what is behind. */
export const NEARNESS = {
  near: { label: 'Close', wide: [1.5, 1.68], tall: [.92, 1.03], haze: 0, move: .9 },
  middle: { label: 'A few steps away', wide: [.86, .99], tall: [.62, .86], haze: .1, move: .62 },
  far: { label: 'In the distance', wide: [.44, .87], tall: [.33, .74], haze: .3, move: .4 },
};
/** Looks a figure can stand in. */
export const ROOMY = ['backdrop', 'room', 'flow', 'mist', 'dark', 'corridor'];
/** Put a figure in a scene, or take it away with null. */
export function setWho(x, id) { if (id) { x.who = id; } else { delete x.who; delete x.stand; delete x.near; delete x.arrive; } }
