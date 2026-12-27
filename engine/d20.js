// The shape of a real twenty-sided die, and how to draw it at any turn. Shared by the Studio's loading die and the dice roll scene.
const P = (1 + 5 ** .5) / 2, V = []; for (const a of [-1, 1]) for (const b of [-P, P]) V.push([0, a, b], [a, b, 0], [b, 0, a]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], less = (a, b) => a.map((x, i) => x - b[i]);
export const unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
const near = (i, j) => Math.abs(Math.hypot(...less(V[i], V[j])) - 2) < .01;
/** The twenty faces: corners in order, middle, the way it faces, and a number. Opposite faces add up to 21. */
export const FACES = [];
for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) if (near(i, j) && near(j, k) && near(i, k)) {
  const c = [0, 1, 2].map((q) => (V[i][q] + V[j][q] + V[k][q]) / 3), out = dot(cross(less(V[j], V[i]), less(V[k], V[i])), c) > 0; FACES.push({ v: out ? [i, j, k] : [i, k, j], c, n: unit(c) });
}
{ let next = 20; for (const f of FACES) if (!f.no) { f.no = next; FACES.find((g) => dot(g.n, f.n) < -.99).no = 21 - next; next--; } }

/**
 * Draw it on g with its middle at x, y and r pixels in size, one number facing us, then turned by an angle about an axis.
 * look: base and lit, the darkest and lightest colour of its faces; line, its edges and numbers; bright, the colour of the number it landed on; glow, how much that shines.
 */
export function drawDie(g, x, y, r, no, angle, axis, { base = [50, 14, 50], lit = [138, 52, 130], line = '#eac268', bright = '#fff3d2', glow = 1, font = 'Die', width = Math.max(1.2, r * .02) } = {}) {
  const top = FACES.find((f) => f.no === no), up = unit(less(V[top.v[0]], top.c)), across = cross(up, top.n), cos = Math.cos(angle), sin = Math.sin(angle);
  const turn = (v) => { const p = [dot(across, v), dot(up, v), dot(top.n, v)], k = cross(axis, p), d = dot(axis, p) * (1 - cos); return p.map((q, i) => q * cos + k[i] * sin + axis[i] * d); }, flat = (v) => { const z = 5.5 / (6.5 - v[2] * .55); return [x + v[0] * z * r * .5, y - v[1] * z * r * .5]; };
  g.save(); g.lineJoin = 'round';
  for (const f of FACES) {
    const n = turn(f.n); if (n[2] < .12) continue; const p = f.v.map((i) => flat(turn(V[i]))), light = Math.max(0, dot(n, unit([-.4, .7, .75])));
    g.beginPath(); p.forEach((a, i) => i ? g.lineTo(...a) : g.moveTo(...a)); g.closePath(); g.fillStyle = `rgb(${base.map((v, i) => v + (lit[i] - v) * light)})`; g.fill(); g.strokeStyle = line; g.lineWidth = width; g.stroke();
    const m = flat(turn(f.c)), u = [p[0][0] - m[0], p[0][1] - m[1]], w = [(p[2][0] - p[1][0]) / 2, (p[2][1] - p[1][1]) / 2], landed = f === top && Math.abs(angle) < .02;
    g.save(); g.transform(w[0] / 100, w[1] / 100, -u[0] / 115, -u[1] / 115, m[0], m[1]); g.fillStyle = landed ? bright : line; if (landed && glow) { g.shadowColor = line; g.shadowBlur = r * .15 * glow; } g.font = `58px ${font}, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(f.no === 6 || f.no === 9 ? `${f.no}.` : f.no, 0, 4); g.restore();
  }
  g.restore();
}
