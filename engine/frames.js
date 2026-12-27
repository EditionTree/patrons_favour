// The shapes a trailer can be drawn in. Shared by the page that draws and the program that saves.
export const FRAMES = {
  wide: { W: 1920, H: 1080, sharp: 1 },
  phone: { W: 1080, H: 1920, sharp: 1 },
  poster: { W: 1080, H: 1620, sharp: 2 },
};
export const frameOf = (name) => Object.hasOwn(FRAMES, name ?? '') ? FRAMES[name] : FRAMES.wide;
