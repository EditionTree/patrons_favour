// People who can stand in a scene. Plain data, shared by the engine, the Studio and the AI tools.
// The pictures are public domain (CC0), from The Metropolitan Museum of Art. scripts/make_figures.py cuts them out.
/** cloth: how much it moves in the air. from: the original's title, maker, date and museum number. */
export const FIGURES = {
  stranger: { label: 'Cloaked stranger', cloth: 1, from: ['Mourner', 'Étienne Bobillet and Paul Mosselman', 'about 1453', 464366] },
  knight: { label: 'Knight', cloth: 0, from: ['Armor', 'Kunz Lochner', '1548', 23198] },
  keeper: { label: 'Robed scholar', cloth: 1, from: ['Mourner', 'Étienne Bobillet and Paul Mosselman', 'about 1453', 464369] },
  traveller: { label: 'Traveller', cloth: .7, from: ['An Italian Pilgrim', 'Dominique-Ferréol-Louis Papety', '1800s', 337918] },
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
export function setWho(x, id) { if (id) { x.who = id; } else { delete x.who; delete x.stand; delete x.near; } }
