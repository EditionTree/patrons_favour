// A real twenty-sided die, turned and drawn frame by frame. It rolls while something is loading.
const P = (1 + 5 ** .5) / 2, V = []; for (const a of [-1, 1]) for (const b of [-P, P]) V.push([0, a, b], [a, b, 0], [b, 0, a]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], less = (a, b) => a.map((x, i) => x - b[i]), unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
const near = (i, j) => Math.abs(Math.hypot(...less(V[i], V[j])) - 2) < .01;
/** The twenty faces: corners in order, middle, the way it faces, and a number. Opposite faces add up to 21. */
export const FACES = [];
for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) if (near(i, j) && near(j, k) && near(i, k)) {
  const c = [0, 1, 2].map((q) => (V[i][q] + V[j][q] + V[k][q]) / 3), out = dot(cross(less(V[j], V[i]), less(V[k], V[i])), c) > 0; FACES.push({ v: out ? [i, j, k] : [i, k, j], c, n: unit(c) });
}
{ let next = 20; for (const f of FACES) if (!f.no) { f.no = next; FACES.find((g) => dot(g.n, f.n) < -.99).no = 21 - next; next--; } }

/** Draw it with one number facing us, then turned by an angle about an axis. */
function draw(canvas, no, angle, axis) {
  const g = canvas.getContext('2d'), s = canvas.width / 2, top = FACES.find((f) => f.no === no), up = unit(less(V[top.v[0]], top.c)), across = cross(up, top.n), cos = Math.cos(angle), sin = Math.sin(angle);
  const turn = (v) => { const p = [dot(across, v), dot(up, v), dot(top.n, v)], k = cross(axis, p), d = dot(axis, p) * (1 - cos); return p.map((x, i) => x * cos + k[i] * sin + axis[i] * d); }, flat = (v) => { const z = 5.5 / (6.5 - v[2] * .55); return [s + v[0] * z * s * .5, s - v[1] * z * s * .5]; };
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.lineJoin = 'round';
  for (const f of FACES) {
    const n = turn(f.n); if (n[2] < .12) continue; const p = f.v.map((i) => flat(turn(V[i]))), light = Math.max(0, dot(n, unit([-.4, .7, .75])));
    g.beginPath(); p.forEach((a, i) => i ? g.lineTo(...a) : g.moveTo(...a)); g.closePath(); g.fillStyle = `rgb(${50 + 88 * light},${14 + 38 * light},${50 + 80 * light})`; g.fill(); g.strokeStyle = '#eac268'; g.lineWidth = Math.max(1.2, s * .02); g.stroke();
    const m = flat(turn(f.c)), u = [p[0][0] - m[0], p[0][1] - m[1]], r = [(p[2][0] - p[1][0]) / 2, (p[2][1] - p[1][1]) / 2], landed = f === top && Math.abs(angle) < .02;
    g.save(); g.setTransform(r[0] / 100, r[1] / 100, -u[0] / 115, -u[1] / 115, m[0], m[1]); g.fillStyle = landed ? '#fff3d2' : '#eac268'; if (landed) { g.shadowColor = '#eac268'; g.shadowBlur = s * .15; } g.font = '58px Die, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(f.no === 6 || f.no === 9 ? `${f.no}.` : f.no, 0, 4); g.restore();
  }
}
const still = matchMedia('(prefers-reduced-motion: reduce)'), axis = () => unit([.9, Math.random() - .5, (Math.random() - .5) * .6]);
/**
 * A die on a canvas. With no number it keeps rolling, never landing on 20, until it leaves the page.
 * With a number it rolls once and stays there, or is simply shown if roll is false.
 */
export function die(size, number, roll = true) {
  const c = document.createElement('canvas'); c.width = c.height = size * 2; c.style.cssText = `width:${size}px;height:${size}px`; c.className = 'die'; c.setAttribute('aria-hidden', 'true');
  const next = () => number ?? 1 + Math.floor(Math.random() * 19); let no = next(), way = axis(), begun = null, seen = false; const long = number ? 2200 : 1700;
  const show = () => draw(c, no, 0, way); document.fonts.load('58px Die').then(() => { if (!roll || still.matches) show(); }, () => {});
  if (!roll || still.matches) { show(); return c; }
  const frame = (t) => { if (c.isConnected) seen = true; else if (seen) return; begun ??= t; const k = Math.min(1, (t - begun) / long); draw(c, no, Math.PI * 6 * (1 - k) ** 2.6, way); if (k === 1 && number) return; if (t - begun > long + 450) { begun = t; no = next(); way = axis(); } requestAnimationFrame(frame); };
  requestAnimationFrame(frame); return c;
}
/** What to show while something loads. It only appears if the wait is long enough to notice. */
export function waiting(text, size = 72) { const e = document.createElement('div'), p = document.createElement('p'); e.className = 'waiting'; p.textContent = text; e.append(die(size), p); return e; }
