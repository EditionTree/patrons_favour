// Mixes music, sounds and voices into one track. Music dips under speech and never needs to stop for it.
import path from 'node:path';
import { ffmpeg } from './ffmpeg.mjs';
import { inside, musicFile, soundFile } from './storyboard.mjs';
const SR = 48000, db = (d) => 10 ** (d / 20);
const samples = (b) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length - b.length % 8));
const read = (file, filter, from) => samples(ffmpeg([...(from ? ['-ss', String(from)] : []), '-i', file, ...(filter ? ['-af', filter] : []), '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-']));
function random(seed) { let s = seed; return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2147483648 - 1; }; }
function add(bus, x, at, gain) { const o = Math.max(0, Math.round(at * SR)) * 2, n = Math.min(x.length, bus.length - o); for (let i = 0; i < n; i++) bus[o + i] += x[i] * gain; }
function fades(x, a, b) { const n = x.length / 2; for (let i = 0; i < n; i++) { const k = Math.min(1, a ? i / (a * SR) : 1, b ? (n - i) / (b * SR) : 1) ** 1.5; x[i * 2] *= k; x[i * 2 + 1] *= k; } return x; }

/** Filtered noise: a flame going out, or distant thunder. */
function made(name, seed) {
  const [sec, lo, hi, attack] = name === 'thunder' ? [4, 30, 140, .05] : [.7, 140, 900, .03], n = sec * SR | 0, out = new Float32Array(n * 2), a = 1 - Math.exp(-2 * Math.PI * hi / SR), b = 1 - Math.exp(-2 * Math.PI * lo / SR); let peak = 0;
  for (let c = 0; c < 2; c++) { const r = random(seed * 7 + c + 1); let l1 = 0, l2 = 0, h = 0; for (let i = 0; i < n; i++) { l1 += (r() - l1) * a; l2 += (l1 - l2) * a; h += (l2 - h) * b; const t = i / SR, v = (l2 - h) * Math.min(1, t / attack) * Math.exp(-Math.max(0, t - attack) / (sec * .2)); out[i * 2 + c] = v; peak = Math.max(peak, Math.abs(v)); } }
  return out.map((v) => v / peak);
}
function fft(re, im, inverse) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]];[im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const h = len / 2, w = (inverse ? 2 : -2) * Math.PI / len, c = new Float64Array(h), s = new Float64Array(h); for (let k = 0; k < h; k++) { c[k] = Math.cos(w * k); s[k] = Math.sin(w * k); } for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) { const p = i + k, q = p + h, x = re[q] * c[k] - im[q] * s[k], y = re[q] * s[k] + im[q] * c[k]; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; } }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
/** Stone-hall echo. The two channels ride through one transform as its real and imaginary parts. */
export function reverb(x, { wet, seconds, tone }) {
  const nx = x.length / 2, ni = seconds * SR | 0, pre = .03 * SR | 0, total = nx + ni + pre; let n = 1; while (n < total) n <<= 1;
  const out = new Float32Array(total * 2); out.set(x); const a = 1 - Math.exp(-2 * Math.PI * tone / SR), b = 1 - Math.exp(-2 * Math.PI * 180 / SR);
  for (let c = 0; c < 2; c++) {
    const r = random(31 + c), re = new Float64Array(n), im = new Float64Array(n); let l = 0, h = 0, e = 0;
    for (let i = 0; i < nx; i++) re[i] = x[i * 2 + c];
    for (let i = 0; i < ni; i++) { l += (r() - l) * a; h += (l - h) * b; im[i] = (l - h) * Math.exp(-6.9 * i / ni); e += im[i] ** 2; } e = 1 / Math.sqrt(e); for (let i = 0; i < ni; i++) im[i] *= e;
    fft(re, im); const R = new Float64Array(n), I = new Float64Array(n); // product of two real signals' spectra, taken from one transform
    for (let k = 0; k < n; k++) { const m = (n - k) % n, ar = (re[k] + re[m]) / 2, ai = (im[k] - im[m]) / 2, br = (im[k] + im[m]) / 2, bi = (re[m] - re[k]) / 2; R[k] = ar * br - ai * bi; I[k] = ar * bi + ai * br; }
    fft(R, I, true); for (let i = 0; i + pre < total; i++) out[(i + pre) * 2 + c] += R[i] * wet;
  }
  return out;
}
const VOICE = {
  narrator: { filter: 'highpass=f=50,equalizer=f=110:t=q:w=1:g=3,equalizer=f=350:t=q:w=1:g=-2,equalizer=f=4200:t=q:w=1.5:g=2,acompressor=threshold=-22dB:ratio=3:attack=8:release=180', wet: .3, seconds: 2.4, tone: 2600 },
  whisper: { filter: 'highpass=f=120,acompressor=threshold=-22dB:ratio=3:attack=5:release=150', wet: .32, seconds: 3.2, tone: 5200 },
};
function voice(file, delivery) {
  const v = VOICE[delivery] ?? VOICE.narrator, x = read(file, v.filter); let e = 0, n = 0; for (const q of x) if (Math.abs(q) > .01) { e += q * q; n++; }
  const k = n ? .115 / Math.sqrt(e / n) : 0; return { sound: reverb(x.map((q) => q * k), v), seconds: x.length / 2 / SR };
}
export function mix({ board, root, seconds }, out) {
  const n = Math.round(seconds * SR), bed = new Float32Array(n * 2), speech = new Float32Array(n * 2), start = Object.fromEntries(board.scenes.map((s) => [s.id, s]));
  for (const m of board.music ?? []) {
    const at = (m.scene ? start[m.scene].start : 0) + (m.at ?? 0), end = m.until ? start[m.until].start + start[m.until].frames / board.fps : seconds, len = m.seconds ?? end - at, sp = m.speed ?? 1;
    if (len <= 0) continue; const x = read(musicFile(root, m.file), `aresample=${SR},asetrate=${Math.round(SR * sp)},aresample=${SR}${m.tone ? `,lowpass=f=${m.tone}` : ''}`, m.from);
    add(bed, fades(x.slice(0, Math.round(len * SR) * 2), m.fadeIn ?? 1, m.fadeOut ?? 3), at, .55 * db(m.gain ?? 0));
  }
  const warnings = []; let last;
  board.scenes.forEach((s, i) => {
    for (const x of s.sounds ?? []) { const f = soundFile(root, x.name); add(bed, f === x.name ? made(f, i + 1) : read(f), s.start + (x.at ?? 0), .3 * db(x.gain ?? 0)); }
    if (s.effect === 'room') (s.lights ?? []).forEach((l, k) => { if (l.outAt != null) add(bed, made('puff', k + 1), s.start + l.outAt - .03, .12); });
    for (const c of s.captions ?? []) if (c.voice && board.voice !== 'none') {
      const v = voice(inside(root, c.voice), c.delivery), at = s.start + c.at; add(speech, v.sound, at, 1);
      if (last && last.end > at + .05) warnings.push(`"${last.name}" is still talking when "${c.voice}" starts. Leave ${(last.end - at + .3).toFixed(1)} s more.`); last = { name: c.voice, end: at + v.seconds };
    }
  });
  let duck = 0, hold = 0; const y = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { hold = Math.abs(speech[i * 2]) > .02 ? 480 : hold - 1; const w = hold > 0 ? 1 : 0; duck += (w - duck) * (w ? 2.2e-4 : 2.5e-5); const k = 1 - .45 * duck; for (let c = 0; c < 2; c++) y[i * 2 + c] = Math.tanh((bed[i * 2 + c] * k + speech[i * 2 + c]) * 1.1); }
  const quiet = !y.some((v) => Math.abs(v) > 1e-4);
  ffmpeg(['-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', '-', '-af', quiet ? 'anull' : 'loudnorm=I=-17:TP=-1.5:LRA=18', '-ar', String(SR), path.resolve(out)], Buffer.from(y.buffer));
  return warnings;
}
