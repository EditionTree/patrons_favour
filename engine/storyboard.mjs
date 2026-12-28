// Loads a storyboard and checks it in plain language, before any time is spent rendering.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { QUALITIES } from './frames.js';
import { ENTRANCES, everyone, NEARNESS, shownIn, STANDS, wrongPeople } from './figures.js';
import { wrongBook } from './book.js';
import { CLOTHS, wrongCards } from './cards.js';
import { LAMPS, LAND, PLAYS } from './puppets.js';
import { BEGINS, INKY } from './trace.js';
import { LIGHTS, MOVES, PLACES, WEATHER } from './backdrops.js';
import { flashes, LIMIT, open } from './drawing.js';
import { ARRIVALS, MOST, PROPS } from './props.js';
import { FONTS, FREE, STYLES, TRANSITIONS } from './styles.js';
import { WHEN } from './sounds.js';
import { guard } from './withheld.mjs';

export const ENGINE = path.dirname(fileURLToPath(import.meta.url));
export const SFX = path.join(ENGINE, '../skills/trailer/assets/sfx');
export const NEEDS = { backdrop: ['place'], float: [], page: [], room: ['image'], flow: ['image'], shards: ['images'], figure: ['image'], shaft: [], corridor: [], mist: [], dark: [], eyes: [], roll: [], ink: [], puppets: ['play', 'lead'], cards: ['cards'], book: [], title: ['title'] };
const VOICE_TYPES = ['.wav', '.mp3', '.m4a', '.ogg', '.flac', '.webm'];
const PICTURES = ['image', 'backdrop', 'mask', 'emblem'];
const num = (v) => typeof v === 'number' && Number.isFinite(v);

/** A file inside the project, or null. Follows links, so nothing outside the folder can be pulled in. */
export function inside(root, rel) {
  if (typeof rel !== 'string' || !rel) return null;
  try { const r = fs.realpathSync(root), f = fs.realpathSync(path.resolve(root, rel)); return f.startsWith(r + path.sep) && fs.statSync(f).isFile() ? f : null; } catch { return null; }
}
export const soundFile = (root, name) => typeof name !== 'string' ? null : /^[\w-]+$/.test(name) && fs.existsSync(path.join(SFX, name + '.ogg')) ? path.join(SFX, name + '.ogg') : inside(root, name);
export const musicFile = (root, name) => /^bundled:[\w-]+$/.test(name) ? [path.join(ENGINE, 'music', name.slice(8) + '.mp3')].find((f) => fs.existsSync(f)) ?? null : inside(root, name);

export function load(file) {
  const full = path.resolve(file); let raw;
  try { raw = fs.readFileSync(full, 'utf8'); } catch { throw new Error(`Can't open ${file}.`); }
  let board; try { board = JSON.parse(raw.replace(/^\uFEFF/, '')); } catch (e) { throw new Error(`${file} isn't valid JSON: ${e.message}`); }
  return prepare(board, path.dirname(full));
}
/** Fill in ids, start times and recorded voices. */
export function prepare(input, root) {
  const board = structuredClone(input), fps = board.fps ??= 30; let frame = 0;
  if (!Array.isArray(board.scenes)) board.scenes = [];
  board.scenes.forEach((s, i) => {
    s.id ??= `scene-${i + 1}`; if (s.begins === 'ink' && !num(s.inkFor)) s.inkFor = Math.min(5.4, (num(s.seconds) ? s.seconds : 0) * .6); s.frames = Math.max(1, Math.round((num(s.seconds) ? s.seconds : 0) * fps)); s.firstFrame = frame; s.start = frame / fps; frame += s.frames;
    (Array.isArray(s.captions) ? s.captions : []).forEach((c, k) => { c.at ??= .8; c.voice ??= VOICE_TYPES.map((x) => `voice/${s.id}-${k + 1}${x}`).find((f) => inside(root, f)); });
  });
  return { board, root, frames: frame, seconds: frame / fps };
}
/** A short mark that changes when anything that shows or sounds does. frame is "wide" or "phone"; how a picture is cut for a phone doesn't matter to a wide one. */
export const fingerprint = (board, frame) => createHash('sha256').update(JSON.stringify(frame === 'phone' ? board : { ...board, scenes: board.scenes.map(({ phone, ...s }) => s) })).digest('hex').slice(0, 20);
export function check({ board, root }) {
  const errors = [], warnings = [], ids = new Set(), known = Object.keys(NEEDS).join(', '), secret = guard(root);
  if (!board.scenes.length) errors.push('There are no scenes.'); const people = everyone(board), cast = new Set(board.scenes.flatMap((s) => s && typeof s === 'object' ? shownIn(s) : []));
  errors.push(...wrongPeople(board.people && typeof board.people === 'object' ? Object.fromEntries(Object.entries(board.people).filter(([id]) => cast.has(id))) : board.people, (p) => inside(root, p)).map((e) => e[0].toUpperCase() + e.slice(1)));
  if (!Number.isInteger(board.fps) || board.fps < 1 || board.fps > 60) errors.push('"fps" must be a whole number from 1 to 60.');
  if (board.style != null && !Object.hasOwn(STYLES, board.style)) errors.push(`There is no style called "${board.style}". Choose from: ${Object.keys(STYLES).join(', ')}.`);
  if (board.font != null && !Object.hasOwn(FONTS, board.font)) errors.push(`There is no lettering called "${board.font}". Choose from: ${Object.keys(FONTS).join(', ')}.`);
  if (board.transition != null && !Object.hasOwn(TRANSITIONS, board.transition)) errors.push(`There is no transition called "${board.transition}". Choose from: ${Object.keys(TRANSITIONS).join(', ')}.`);
  if (board.quality != null && !Object.hasOwn(QUALITIES, board.quality)) errors.push(`There is no quality called "${board.quality}". Use "best", or leave it out.`);
  if (board.calm != null && typeof board.calm !== 'boolean') errors.push('"calm" must be true or false.');
  for (const s of board.scenes) {
    const at = `Scene "${s.id}"`;
    if (ids.has(s.id)) errors.push(`${at}: another scene has the same id.`); ids.add(s.id);
    if (!/^[\w-]+$/.test(s.id)) errors.push(`${at}: use only letters, numbers, - and _ in an id.`);
    if (!Object.hasOwn(NEEDS, s.effect)) { errors.push(`${at}: there is no effect called "${s.effect}". Choose from: ${known}.`); continue; }
    if (!num(s.seconds) || s.seconds < 1) errors.push(`${at}: "seconds" must be 1 or more.`);
    for (const k of NEEDS[s.effect]) if (!s[k]?.length) errors.push(`${at}: the ${s.effect} effect needs "${k}".`);
    if (s.effect === 'backdrop' && s.place && !Object.hasOwn(PLACES, s.place)) { errors.push(`${at}: there is no backdrop called "${s.place}". Choose from: ${Object.keys(PLACES).join(', ')}.`); continue; }
    for (const [k, list, what] of [['light', LIGHTS, 'light'], ['weather', WEATHER, 'weather'], ['move', MOVES, 'camera move'], ['who', people, 'figure'], ['stand', STANDS, 'place to stand'], ['near', NEARNESS, 'distance'], ['arrive', ENTRANCES, 'way to arrive'], ['begins', BEGINS, 'way to begin'], ['play', PLAYS, 'puppet play'], ['lead', people, 'puppet'], ['other', people, 'puppet'], ['behind', LAND, 'land for puppets'], ['lamp', LAMPS, 'lamp for puppets'], ['cloth', CLOTHS, 'cloth for cards']]) if (s[k] != null && !Object.hasOwn(list, s[k])) errors.push(`${at}: there is no ${what} called "${s[k]}". Choose from: ${Object.keys(list).join(', ')}.`);
    if (s.effect === 'cards' && s.cards) for (const e of wrongCards(s.cards, (p) => inside(root, p), secret, people)) errors.push(`${at}: ${e}`);
    if (s.effect === 'book') for (const e of wrongBook(s, (p) => inside(root, p), secret, people)) errors.push(`${at}: ${e}`);
    if (s.effect === 'puppets' && Object.hasOwn(PLAYS, s.play ?? '') && PLAYS[s.play].two && !s.other) errors.push(`${at}: "${s.play}" needs a second puppet, as "other".`);
    if (s.begins === 'ink' && Object.hasOwn(NEEDS, s.effect) && !INKY.includes(s.effect)) errors.push(`${at}: the ${s.effect} effect can't begin in ink. Use it with: ${INKY.join(', ')}.`);
    if (s.images != null && !Array.isArray(s.images)) errors.push(`${at}: "images" must be a list.`);
    for (const p of [...PICTURES.map((k) => s[k]).filter(Boolean), ...(Array.isArray(s.images) ? s.images : [])]) if (!inside(root, p)) errors.push(`${at}: can't find the picture "${p}" inside the project folder.`);
    if (s.transition != null && !Object.hasOwn(TRANSITIONS, s.transition)) errors.push(`${at}: there is no transition called "${s.transition}". Choose from: ${Object.keys(TRANSITIONS).join(', ')}.`);
    if (s.props != null && !Array.isArray(s.props)) errors.push(`${at}: "props" must be a list.`);
    else if (s.props?.length > MOST) errors.push(`${at}: a scene can have at most ${MOST} props.`);
    for (const p of Array.isArray(s.props) ? s.props : []) {
      if (p?.image) { if (!inside(root, p.image)) errors.push(`${at}: can't find the picture "${p.image}" inside the project folder.`); } else if (!Object.hasOwn(PROPS, p?.name ?? '')) errors.push(`${at}: there is no prop called "${p?.name}". Choose from: ${Object.keys(PROPS).join(', ')}.`);
      for (const k of ['x', 'y', 'size', 'at', 'turn']) if (p?.[k] != null && !num(p[k])) errors.push(`${at}: a prop's "${k}" must be a number.`); if (p?.size <= 0) errors.push(`${at}: a prop's "size" must be more than 0.`);
      if (p?.arrive != null && !Object.hasOwn(ARRIVALS, p.arrive)) errors.push(`${at}: a prop can't arrive by "${p.arrive}". Choose from: ${Object.keys(ARRIVALS).join(', ')}.`);
    }
    if (s.ground != null && !(Array.isArray(s.ground) && s.ground.length === 2 && s.ground.every((c) => /^#[0-9a-f]{6}$/i.test(c)))) errors.push(`${at}: "ground" must be two colours, such as ["#0b0d13", "#040508"].`);
    if (s.drawings != null && !Array.isArray(s.drawings)) errors.push(`${at}: "drawings" must be a list.`);
    else { if (s.drawings?.length > LIMIT.drawings) errors.push(`${at}: a scene can have at most ${LIMIT.drawings} drawn effects.`); for (const d of s.drawings ?? []) for (const e of open(d).wrong.slice(0, 3)) errors.push(`${at}, effect "${String(d?.name ?? d?.ready ?? '').slice(0, 60)}": ${e}`); }
    if (s.effect === 'roll' && s.roll != null && !(Number.isInteger(s.roll) && s.roll >= 1 && s.roll <= 20)) errors.push(`${at}: a die can only land on a whole number from 1 to 20.`);
    if (s.sounds != null && !Array.isArray(s.sounds)) { errors.push(`${at}: "sounds" must be a list.`); continue; }
    if (flashes(s, board.calm) > 3) warnings.push(`${at}: it flashes more than three times in a second, which can trigger seizures in some people. Turn on "Reduce flashing".`);
    if (s.effect === 'room' && s.lights?.some((l) => !num(l.x) || !num(l.y))) errors.push(`${at}: every light needs an x and a y.`);
    if (s.lights?.length > 16) errors.push(`${at}: a room can have at most 16 lights.`);
    for (const k of ['title', 'subtitle', 'date', 'credit']) if (/\[REDACTED\]/i.test(s[k] ?? '') || secret(s[k])) errors.push(`${at}: the ${k} names something you marked secret. Change it.`);
    if (s.captions != null && !Array.isArray(s.captions)) { errors.push(`${at}: "captions" must be a list.`); continue; }
    (s.captions ?? []).forEach((c, i) => {
      const which = `${at}, caption ${i + 1}`;
      if (typeof c.text !== 'string' || !c.text.trim()) return errors.push(`${which}: there is no text.`);
      if (/\[REDACTED\]/i.test(c.text)) errors.push(`${which}: contains [REDACTED], so it touches a secret. Cut the line.`);
      if (secret(c.text) || secret(c.say)) errors.push(`${which}: names something you marked secret. Cut or change the line.`);
      if (!num(c.at)) return errors.push(`${which}: "at" must be a number of seconds.`);
      const words = c.text.trim().split(/\s+/).length, shown = s.effect === 'ink' ? c.text.length * (c.perLetter ?? .1) : (words - 1) * (c.pace ?? .34) + .8, end = Math.min(c.until ?? s.seconds, s.seconds - (s.fadeOut ?? .8) / 2);
      if (c.at + shown > end) errors.push(`${which}: the words haven't all appeared before it goes. Make the scene at least ${(s.seconds + c.at + shown - end + .5).toFixed(1)} s, or start it sooner.`);
      else if (end - c.at < .45 + .3 * words) warnings.push(`${which}: gone before most people can read it. Allow about ${(.5 + .3 * words).toFixed(1)} s.`);
      if (c.voice && !inside(root, c.voice)) errors.push(`${which}: can't find the recording "${c.voice}".`);
    });
    for (const x of s.sounds ?? []) if (!x?.name || !soundFile(root, x.name)) errors.push(`${at}: there is no sound called "${x?.name}".`); else if (x.when != null && !Object.hasOwn(WHEN, x.when)) errors.push(`${at}: a sound can't play at "${x.when}". Choose from: ${Object.keys(WHEN).join(', ')}.`); else if ((x.at != null && !num(x.at)) || (x.gain != null && !num(x.gain))) errors.push(`${at}: a sound's "at" and "gain" must be numbers.`);
  }
  for (const m of board.music ?? []) {
    if (!m?.file || !musicFile(root, m.file)) errors.push(`Music: can't find "${m?.file}".`);
    if (m?.scene && !ids.has(m.scene)) errors.push(`Music: there is no scene "${m.scene}".`);
    if (m?.until && !ids.has(m.until)) errors.push(`Music: there is no scene "${m.until}".`);
  }
  if ((board.music ?? []).some((m) => m?.file?.startsWith?.('bundled:') && !Object.hasOwn(FREE, m.file.slice(8))) && !board.scenes.some((s) => s.effect === 'title' && /Kevin MacLeod/.test(s.credit ?? '') && /CC BY/.test(s.credit ?? ''))) errors.push('The bundled music must be credited. Add "credit" to the title scene; the wording is in engine/music/README.md.');
  return { errors, warnings };
}
/** Lines for someone to record, with the file name that makes each one play. */
export const script = ({ board, root }) => board.scenes.flatMap((s) => (s.captions ?? []).map((c, i) => ({ file: `voice/${s.id}-${i + 1}.wav`, text: c.text.replace(/\n/g, ' '), delivery: c.delivery ?? 'narrator', done: Boolean(c.voice && inside(root, c.voice)), silent: c.silent })).filter((l) => !l.silent).map(({ silent, ...l }) => l));
