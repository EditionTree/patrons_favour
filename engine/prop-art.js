// Draws the props of a scene, over any drawn effects. Like everything else, a prop's look depends only on the time, so any frame can be drawn on its own.
import { W, H, TALL, X, Y, g, cl, ss, wander, COLOURS } from './draw.js';
import { drawDrawings } from './drawing-art.js';
import { PROPS, shapes, spotFor, SPOTS } from './props.js';
/** Pictures the GM added as props, by file name. */
export const OWN = new Map();
const parts = new Map(), PAPER = ['page', 'ink'];
/** Each stroke with its length, so it can be drawn a little at a time. */
export function strokes(name) {
  if (!parts.has(name)) parts.set(name, shapes(PROPS[name]).map((s) => { const cut = (d) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('d', d); return { path: new Path2D(d), long: e.getTotalLength() }; }; return { edge: cut(s.edge), lines: s.lines.map(cut), glow: s.glow && new Path2D(s.glow), light: s.light }; }));
  return parts.get(name);
}
/** Where a prop is in the frame: its middle, and the side of the square it fits. */
export const box = (s, p) => { const [, x, y] = SPOTS[spotFor(s)]; const size = p.size ?? 380, at = { x: p.x ?? x, y: p.y ?? y, size }; if (!TALL) return at;
  const half = Math.min(size, W * .84) / 2, edge = (v, top) => Math.max(half * .9, Math.min(top - half * .9, v)); return { x: edge(X(at.x), W), y: edge(Y(at.y), H), size: half * 2 };
};
export function drawProps(s, u) {
  drawDrawings(s, u);
  (s.props ?? []).forEach((p, i) => {
    const { x, y, size } = box(s, p), t = u - (p.at ?? .5 + i * .35), how = p.arrive ?? 'fade', k = ss(t, 0, how === 'tumble' ? .35 : 1.1), paper = PAPER.includes(s.effect), own = p.image && OWN.get(p.image); if (t <= 0) return;
    let dy = Math.sin(u * .9 + i * 2) * size * .012, turn = Math.sin(u * .6 + i * 1.7) * .018, grow = 1 + u * .004;
    if (how === 'tumble') { const q = 1 - cl(t / 1.15), e = q * q * q; turn += -e * 9; dy -= Math.abs(Math.sin(Math.min(1, t / 1.15) * Math.PI * 2.5)) * q * size * .55; }
    if (how === 'rise') dy += (1 - ss(t, 0, 1.6)) * size * .35;
    g.save(); g.translate(x + (how === 'tumble' ? -(1 - ss(t, 0, 1.15)) * size * 1.3 : 0), y + dy); g.rotate(turn + (p.turn ?? 0) * Math.PI / 180); g.scale(grow, grow); g.globalAlpha = k;
    if (own) { const q = size / Math.max(own.width, own.height); g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = paper ? 0 : 40; if (paper) g.globalCompositeOperation = 'multiply'; g.drawImage(own, -own.width * q / 2, -own.height * q / 2, own.width * q, own.height * q); g.restore(); return; }
    if (!Object.hasOwn(PROPS, p.name)) { g.restore(); return; }
    const ink = p.colour ? COLOURS[p.colour] ?? p.colour : paper ? COLOURS.ink : COLOURS.gold, drawn = (from, len) => how === 'draw' ? cl((t - from) / len) : 1, q = size / 200; g.scale(q, q); g.translate(-100, -100); g.lineJoin = g.lineCap = 'round';
    const thin = Math.max(1.1, 2.1 / Math.sqrt(q)), trace = ({ path, long }, wide, done) => { if (done <= 0) return; g.lineWidth = wide; g.setLineDash(done < 1 ? [long * done, long + 9] : []); g.stroke(path); };
    for (const shape of strokes(p.name)) {
      g.fillStyle = paper ? 'rgba(214,176,120,.55)' : 'rgba(10,7,4,.72)'; g.globalAlpha = k * ss(drawn(0, 1.8), .5, 1); g.fill(shape.edge.path); g.globalAlpha = k; g.strokeStyle = ink;
      if (!paper) { g.save(); g.shadowColor = COLOURS.brass; g.shadowBlur = 22; trace(shape.edge, thin * 1.7, drawn(0, 1.8)); g.restore(); } else trace(shape.edge, thin * 1.7, drawn(0, 1.8));
      g.globalAlpha = k * .82; shape.lines.forEach((l, j) => trace(l, thin, drawn(.7 + j * .09, .9))); g.setLineDash([]); g.globalAlpha = k;
      if (shape.glow) { const lit = ss(t, how === 'draw' ? 2 : .4, how === 'draw' ? 2.6 : 1.2), f = .8 + .35 * wander(u * 6, 5 + i), [lx, ly] = shape.light; g.globalAlpha = k * lit; if (!paper) { g.save(); g.globalCompositeOperation = 'lighter'; const r = g.createRadialGradient(lx, ly, 2, lx, ly, 95 * f); r.addColorStop(0, 'rgba(255,190,90,.5)'); r.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = r; g.fillRect(lx - 110, ly - 110, 220, 220); g.restore(); } g.fillStyle = paper ? '#a8551c' : '#ffcf7a'; g.fill(shape.glow); }
    }
    g.restore();
  });
}
/** The front-most prop under a point of the frame, or -1. */
export const propAt = (s, x, y) => (s.props ?? []).findLastIndex((p) => { const b = box(s, p); return Math.abs(x - b.x) < b.size / 2 && Math.abs(y - b.y) < b.size / 2; });
