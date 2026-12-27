// The die that rolls while something is loading.
import { drawDie, FACES, unit } from '/engine/d20.js';
export { FACES };
function draw(canvas, no, angle, axis) { const g = canvas.getContext('2d'), s = canvas.width / 2; g.clearRect(0, 0, canvas.width, canvas.height); drawDie(g, s, s, s, no, angle, axis); }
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
