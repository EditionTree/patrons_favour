// The shapes a trailer can be drawn in. Shared by the page that draws and the program that saves.
export const FRAMES = {
  wide: { W: 1920, H: 1080, sharp: 1 },
  phone: { W: 1080, H: 1920, sharp: 1 },
  poster: { W: 1080, H: 1620, sharp: 2 },
};
/** Best quality draws a third more pixels each way (2560 by 1440), which is as sharp as the painted places are, and twice the frames. */
export const QUALITIES = { best: { sharp: 4 / 3, fps: 60 } };
export const frameOf = (name, quality) => { const f = Object.hasOwn(FRAMES, name ?? '') ? FRAMES[name] : FRAMES.wide; return Object.hasOwn(QUALITIES, quality ?? '') ? { ...f, sharp: Math.max(f.sharp, QUALITIES[quality].sharp) } : f; };
