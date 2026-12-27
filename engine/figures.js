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
