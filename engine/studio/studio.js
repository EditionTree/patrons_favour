// The start page, and the trailer Studio. Vault setup is in vault.js.
import { cues, SOUNDS } from '/engine/sounds.js';
import { FREE, loudness, paceFor, STYLES, TRACKS, VOICES } from '/engine/styles.js';
import { enrol, ENTRANCES, figureOf, FIGURES, NEARNESS, ROOMY, setWho, STANDS } from '/engine/figures.js';
import { FRONTS, LONGEST_TITLE, setBook } from '/engine/book.js';
import { CLOTHS, LONGEST, MOST_CARDS, newCard, setFace, setWay, TURNS } from '/engine/cards.js';
import { LAMPS, LAND, PLAYS, setPlay } from '/engine/puppets.js';
import { BEGINS, INKY } from '/engine/trace.js';
import { LIGHTS, MOVES, PLACES, PLAIN, placeFor, setPlace, WEATHER } from '/engine/backdrops.js';
import { LOOKS, canInk, mist, setBegins, setLook, setPicture } from '/engine/looks.js';
import { inkRows, isLabel, readAt } from '/engine/timing.js';

import { characterPage } from './character.js';
import { chatbotPanel } from './chatbot.js';
import { connectPage, linkLine, sees } from './connect.js';
import { die, waiting as loading } from './die.js';
import { $, act, api, fill, folderPicker, h, say, stars } from './ui.js';
import { brings, lookList, lookSaver } from './look.js';
import { playersPage } from './players.js';
import { trailersPanel } from './trailers.js';
import { PROPS } from '/engine/props.js';
import { nameOf } from '/engine/drawing.js';
import { dragProps, effectsPanel, fromFile, icon, propName, propsPanel, soundName, soundSource, soundsPanel } from './toolkit.js';
import { sharePage } from './share.js';
import { sortPage } from './sort.js';
import { carry, storyList, storyPage } from './story.js';
import { vaultPage } from './vault.js';

const main = $('#main');
const S = { start: null, vault: null, notes: null, note: null, shown: null, look: null, recap: false, choice: null, view: null, scene: 0, step: 'home', undo: [], approved: false, job: null, told: [], tab: 'words', landed: false, chat: {}, way: null, story: null, writing: null };
const B = () => S.view.board, sceneNow = () => B().scenes[S.scene], minutes = (s) => s < 60 ? `${Math.round(s)} seconds` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
const STEPS = [['note', 'Story'], ['players', 'What players see'], ['style', 'Style'], ['scenes', 'Scenes'], ['make', 'Video'], ['share', 'Share']];
const trailer = async (v) => { await openVault(v); go('note'); };
const PAGES = { home: homePage, characters: charactersPage, character: makingPage, vault: (at) => vaultPage({ start: S.start, refresh, trailer, at, sort: (v) => go('sort', v) }), sort: (at) => sortPage({ start: S.start, refresh, trailer, at, setup: (v) => go('vault', v) }), connect: () => { api('ready', {}).catch(() => {}); return connectPage({ make: () => go('note') }); }, note: notePage, players: () => playersPage({ vault: S.vault, note: S.note, shown: S.shown, recap: S.recap, keep: (x) => { S.shown = x; }, typed: Boolean(S.story), next: () => go('style') }), style: stylePage, scenes: scenesPage, make: makePage, share: () => { const p = sharePage({ view: () => S.view, make: async (what) => { const go = api('version', { what }); try { await job(await go, () => p.draw()); } finally { S.view = await api('project'); } }, progress: () => progress(false), running: () => S.job?.state === 'running' ? S.job.kind : null, crop: async (id, side) => adopt(await api('crop', { id, side })), words: async (blob, w) => { S.view = await api(`poster?${new URLSearchParams(w)}`, blob, 'image/jpeg'); } }); return p.nodes; } };
function go(step, at) {
  const early = step === 'share' && (!S.view?.video || S.view.video.stale); if (early) step = 'make';
  S.making?.close(); S.making = null; silence(); if (step !== 'note') S.writing = null; say(early ? 'You have changed the trailer. Make it again first.' : ''); S.step = step; const trailer = STEPS.some(([id]) => id === step); $('#where').textContent = trailer ? '' : { vault: 'Set up a vault', sort: 'Sort your notes', connect: 'Connect your AI', characters: 'Your characters', character: 'Add a character' }[step] ?? ''; $('#home').hidden = step === 'home';
  fill($('#steps'), trailer && STEPS.map(([id, label], i) => h('li', {}, h('button', { disabled: id === 'players' ? !S.note : id === 'style' ? !S.note || !S.shown?.ready : id === 'share' ? !S.view?.video || S.view.video.stale : id !== 'note' && !S.view, 'aria-current': id === step ? 'step' : null, onclick: act(async () => { if (S.writing) { if (id !== 'note') await S.writing.finish(id); return; } await settle(); if (id === 'note' && S.story) write(await api(`story?id=${encodeURIComponent(S.story.id)}`)); else go(id); }) }, `${i + 1}. ${label}`))));
  const page = PAGES[step](at); document.body.classList.toggle('editing', step === 'scenes' || step === 'players' || (step === 'note' && Boolean(S.writing))); document.body.classList.toggle('front', step === 'home'); main.replaceChildren(...page); window.scrollTo(0, 0);
}
const refresh = async () => { S.start = await api('start'); };
async function openVault(path) { S.way = 'vault'; if (S.story) { S.story = S.note = S.shown = null; } const r = await api(`notes?vault=${encodeURIComponent(path)}`); S.vault = r.vault; S.notes = r.notes; S.look = r.look; }
/** Start from what suits the note, or from the look this vault or story used last. */
function fitting(note, look) { const l = S.start.looks.find((x) => x.id === look); return { ...note.suggest, ...(S.recap ? { template: 'recap', length: 30, pace: paceFor(note.suggest.mood, 'recap') } : {}), look: l?.id ?? null, ...(l ? { mood: l.mood, pace: l.pace, voice: l.voice } : {}) }; }
$('#home').addEventListener('click', act(async () => { if (S.making?.unsaved()) { say('Your character isn\'t saved yet. Click again to leave without them.'); return; } await settle(); await refresh(); go('home'); }));

// -------------------------------------------------------------------- start
function homePage() {
  const tool = (title, text, points, main, step) => h('section', { className: 'panel fine tool' }, stars(), h('div', {}, h('h2', {}, title), h('p', {}, text), h('ul', {}, points.map((x) => h('li', {}, x)))), h('button', { className: main ? 'main' : '', onclick: () => go(step) }, title));
  const news = h('p', { className: 'news', role: 'status', hidden: true }), foot = h('div', { className: 'small quiet version' });
  /** Whether there is a later version. The page doesn't wait for this. */
  const show = (n) => {
    news.hidden = !n.newer; if (n.newer) fill(news, h('b', {}, `Version ${n.newer.version} is ready.`), ` You have ${n.version}. `, h('a', { href: n.newer.link, target: '_blank', rel: 'noreferrer' }, 'See what\'s new and download it'));
    fill(foot, h('span', {}, `Version ${n.version}`), h('label', { className: 'check', title: 'Asks GitHub when the app opens. Nothing about you or your stories is sent.' }, h('input', { type: 'checkbox', checked: n.on, onchange: act(async (e) => show(await api('news', { on: e.target.checked }))) }), h('span', {}, 'Tell me about new versions')));
  };
  api('news').then(show, () => {});
  return [h('div', { className: 'home' }, h('div', { className: 'mark' }, h('img', { src: '/engine/studio/mark.webp', alt: '' })), h('div', { className: 'tools' }, h('p', { className: 'patron' }, 'Your patron grants two favours.'), news,
    tool('Make a trailer', 'Turn your story into a video for your players.', ['Write it, open a file, or choose a note from Obsidian', 'Recaps, promos and teasers, with music and a voice', 'Keeps your GM secrets out'], true, 'note'),
    tool('Set up a vault', 'Get your campaign organised in Obsidian.', ['Folders, templates and a dashboard', 'For a new campaign or a vault you already have', 'Sorts notes you\'ve imported, such as from OneNote'], false, 'vault'),
    h('p', { className: 'small quiet' }, 'Each tool works without the other. Everything stays on this computer, unless you let your own AI help. ', h('button', { className: 'link', onclick: () => go('connect') }, 'Connect your AI'), ' · ', h('button', { className: 'link', onclick: () => go('characters') }, 'Your characters')), foot))];
}

// ----------------------------------------------------------------- 1. story
/** Write a story, or carry on with one. made is null for a new one. */
function write(made, type) {
  if (made && S.story?.id !== made.id) { S.story = S.vault = S.note = S.shown = null; }
  S.writing = storyPage({ made, type, saved: (r) => { S.start.stories = r.stories; }, leave: () => { S.writing = null; go('note'); }, done: (r, to) => {
    S.shown = S.story?.id === r.id ? carry(S.shown, S.story.told, r.story) : null; const again = S.story?.id === r.id && S.story.told.type === r.story.type; S.story = { id: r.id, told: r.story }; S.vault = r.vault; S.notes = null; S.note = r.note; S.recap = r.story.type === 'recap'; if (!again || !S.choice) S.choice = fitting(r.note, r.look); go(S.shown ? to : 'players');
  } }); go('note');
}
function notePage() {
  if (S.writing) return S.writing.page;
  S.way ??= S.start.vaults.length && !S.start.stories.length ? 'vault' : 'write'; const vaultNow = S.story ? '' : S.vault ?? '';
  const recent = S.start.vaults.filter((v) => v !== S.vault);
  const box = h('div'), open = async (p) => { await openVault(p); pick.box.value = S.vault; pick.close(); list(); };
  const pick = folderPicker({ label: 'Vault folder', value: vaultNow, want: 'vault', onpick: (p, typing) => typing ? null : open(p), extra: h('button', { className: 'main', onclick: act(() => open(pick.box.value)) }, 'Open vault') });
  const use = async (n, recap) => { S.look = await lastLook(); if (S.note?.path !== n.path || S.recap !== recap) S.shown = null; S.note = n; S.recap = recap; S.choice = fitting(n, S.look); go('players'); };
  function list() {
    if (!S.notes) return box.replaceChildren();
    box.replaceChildren(h('h2', {}, S.way === 'recap' ? 'Which session do you want to recap?' : 'What is the trailer about?'), (S.way === 'recap' ? S.notes.filter((n) => n.type === 'session') : S.notes).length ? h('ul', { className: 'list' }, S.notes.filter((n) => S.way !== 'recap' || n.type === 'session').map((n) => h('li', {}, h('button', { className: 'pick', disabled: Boolean(n.blocked), onclick: act(() => use(n, S.way === 'recap')) }, h('b', {}, n.title ? `${n.title} (${n.name})` : n.name), h('span', {}, n.blocked ?? [n.type === 'campaign' ? 'Whole campaign' : 'Session', n.date].filter(Boolean).join(' · ')))))) : [h('p', {}, 'No session or campaign notes yet. If this vault has imported notes, say which ones are sessions first.'), h('button', { onclick: () => go('sort', S.vault) }, 'Sort my notes')]);
  }
  list();
  /** Vault owners can recap a session note straight away. */
  const fromNotes = () => { const last = S.start.vaults[0] ?? (S.start.example || null); return S.notes && S.vault && !S.story ? h('div', { style: 'margin-top:24px' }, box) : last && h('p', { className: 'small', style: 'margin-top:14px' }, 'Or ', h('button', { className: 'link', onclick: act(async () => { await openVault(last); S.way = 'recap'; go('note'); }) }, S.start.vaults.length ? 'choose a session from your vault' : 'try it with the example vault')); };
  return [!S.start.ffmpeg && h('div', { className: 'panel' }, h('h3', { className: 'bad' }, 'FFmpeg is missing'), h('p', {}, 'You can write and preview a trailer, but not make the video or use a voice. Install FFmpeg from ffmpeg.org/download.html, then start Patron\'s Favour again.')), h('div', { className: 'start' },
    h('section', { className: 'panel' }, h('h2', {}, 'Where is your story?'), h('div', { className: 'ways' }, [['write', 'Write, paste or open it', 'Type it, copy it from anywhere, or open a Word or text file.'], ['vault', 'Use my Obsidian vault', 'Choose a session or campaign note you already have.'], ['recap', 'Recap last session', 'A quick “Previously on…” from what happened.']].map(([id, label, about]) => h('button', { 'aria-pressed': String(S.way === id), onclick: () => { S.way = id; go('note'); } }, h('b', {}, label), h('span', { className: 'small quiet' }, about)))),
      S.way !== 'vault' ? [S.way === 'recap' && h('p', { className: 'quiet' }, 'Paste your write-up of the session, or open it. You then highlight the moments your players should remember.'), h('div', { className: 'row' }, h('button', { className: 'main', onclick: () => write(null, S.way === 'recap' ? 'recap' : undefined) }, S.way === 'recap' ? 'Write or paste what happened' : S.start.stories.length ? 'Write a new one' : 'Start writing'), fromFile('Open a file', '.docx,.txt,.md,.markdown', async (f) => { write(null, S.way === 'recap' ? 'recap' : undefined); try { await S.writing.openFile(f); } catch (e) { S.writing = null; go('note'); throw e; } })), S.way === 'recap' && fromNotes(), storyList({ start: S.start, open: write })] : [h('p', { className: 'quiet' }, 'Making a trailer only reads your vault. It never changes a note, and your notes stay on this computer.'),
      pick.row, pick.browse, recent.length > 0 && h('p', { className: 'small', style: 'margin-top:12px' }, 'Recent: ', recent.map((v) => [h('button', { className: 'link', onclick: act(() => open(v)) }, v), h('br')])), S.start.example && !S.notes && h('p', { className: 'small', style: 'margin-top:12px' }, 'New here? ', h('button', { className: 'link', onclick: act(() => open(S.start.example)) }, 'Try it with the example vault')), h('div', { style: 'margin-top:24px' }, box)]),
    trailersPanel({ start: S.start, settle, open: async (id) => { adopt(await api('open', { id })); S.told = []; S.undo = []; S.scene = 0; S.approved = false; go('scenes'); }, closed: () => { S.view = null; S.undo = []; S.told = []; go('note'); } }))].filter(Boolean);
}

// ----------------------------------------------------------------- 2. style
let tune; /** Stop whatever is playing. */
function silence() { tune?.pause(); tune = null; player.stop(); }
/** A labelled dropdown with a line of explanation under it. */
function choose(label, list, value, onchange, note) {
  const small = h('small', {}), tell = () => { small.textContent = note === false ? '' : (list.find((o) => String(o.id) === sel.value)?.about ?? '').replace(/^./, (x) => x.toUpperCase()); };
  const sel = h('select', { onchange: (e) => { tell(); onchange(e.target.value, e); } }, list.map((o) => h('option', { value: o.id, selected: String(o.id) === String(value), disabled: o.off }, o.label))); tell(); return h('div', {}, h('label', {}, h('span', {}, label), sel), note !== false && small);
}
/** Play a track or a voice sample. The same button again stops it. */
function sound(src, volume) { const was = tune?.dataset.src; silence(); if (was === src) return; tune = new Audio(src); tune.dataset.src = src; tune.volume = volume; tune.play().catch(() => say('The browser blocked the sound. Press the button again.', true)); }
const listen = (mood) => sound(`/engine/music/${STYLES[mood].tracks[0]}.mp3`, .7);
const speakSample = (voice) => VOICES[voice]?.spec ? sound(`/engine/samples/${voice}.mp3`, 1) : say('Choose one of the computer voices to hear it.');
function stylePage() {
  const o = S.start, c = S.choice, n = S.note, set = (k) => (v) => { c[k] = k === 'length' ? Number(v) || null : v; if (k === 'mood' || k === 'voice') silence(); };
  const saved = o.looks.find((l) => l.id === c.look), pick = (id) => { const l = o.looks.find((x) => x.id === id), best = fitting(n, null); silence(); Object.assign(c, l ? { look: l.id, mood: l.mood, pace: l.pace, voice: l.voice } : { look: null, mood: best.mood, pace: best.pace, voice: best.voice }); go('style'); };
  return [h('section', { className: 'panel' }, h('h2', {}, n.title || n.name), h('p', { className: 'quiet' }, `These ${saved ? `come from “${saved.name}”, the look you saved` : `are suggestions based on your ${S.story ? 'story' : 'note'}`}. Change any of them, or go straight to the draft.`),
    o.looks.length > 0 && h('div', { className: 'looks' }, choose('Campaign look', [{ id: '', label: 'None', about: 'Start fresh, with a mood that suits the story' }, ...o.looks.map((l) => ({ id: l.id, label: l.name, about: brings(l) }))], c.look ?? '', pick)),
    h('div', { className: 'choices' },
      choose('Type', o.templates.filter((t) => t.id !== 'recap' || S.shown?.recap || n.type === 'session').map((t) => (t)), c.template, set('template')), choose('Mood', o.moods, c.mood, set('mood')), choose('Pace', o.paces, c.pace, set('pace')),
      choose('Length', [...o.lengths.map((l) => ({ id: l, label: `About ${l} seconds`, about: 'Uses as much of what you highlighted as fits' })), { id: 0, label: 'Whatever it needs', about: 'Uses everything you highlighted' }], c.length ?? 0, set('length')), choose('Voice', o.voices, c.voice, set('voice'))),
    !S.recap && !S.shown?.recap && n.type === 'session' && h('p', { className: 'small quiet' }, `“Previously on…” recaps what you highlighted here. To recap the session before this one and then lead into it, go back to ${S.story ? '“Story” and add what happened last time' : '“What players see” and add your last session'}.`),
    h('div', { className: 'row' }, h('button', { className: 'main', onclick: act(async () => { const r = await api('new', { vault: S.vault, note: n.path, shown: S.shown.send, ...c }); S.told = [...r.notes.map((t) => t.replace(/Do not use.*$/, 'Lines with a hidden name were left out.')), ...(r.short ? ['What you highlighted isn\'t enough to fill the length you asked for. Go back to "What players see" and highlight more, or add more people and places.'] : [])]; S.withheld = r.withheld; adopt(r); S.undo = []; S.scene = 0; S.approved = false; S.start = await api('start'); go('scenes'); }) }, 'Write the first draft'), h('button', { onclick: () => listen(c.mood) }, 'Hear the music'), h('button', { onclick: () => speakSample(c.voice) }, 'Hear the voice')), lookList({ start: o, changed: () => { if (!o.looks.some((l) => l.id === c.look)) c.look = null; go('style'); } }))];
}

// ---------------------------------------------------------------- 3. scenes
let stage, desk = {}, version = 0, saving = null;
function adopt(v) { if (S.view?.folder !== v.folder) S.chat = {}; S.view = v; } // what was typed for a chatbot belongs to one trailer
const keep = () => { S.undo.push(JSON.stringify(B())); if (S.undo.length > 60) S.undo.shift(); if (desk.undo) desk.undo.disabled = false; };
/** Send edits to be saved. Typing during a save starts another one, so an old answer never replaces newer words. */
let waiting = new Set(), flush = null;
/** Finish saving, including words typed a moment ago. */
async function settle() { await S.writing?.settle(); flush?.(); while (saving) await saving; }
function save(changed, redraw) {
  version++; S.approved = false; if (changed === 'all') waiting = 'all'; else if (waiting !== 'all') changed.forEach((x) => waiting.add(x));
  if (redraw) paint(); saving ??= (async () => { try { while (true) { const at = version, what = waiting; waiting = new Set(); const r = await api('save', { board: B(), base: S.view.rev, changed: what === 'all' ? 'all' : [...what] }); if (at === version) { adopt(r); break; } S.view.rev = r.sent; if (what === 'all') waiting = 'all'; else if (waiting !== 'all') what.forEach((x) => waiting.add(x)); } } finally { saving = null; } await fresh(redraw); })().catch((e) => say(e.message, true)); return saving;
}
/** The GM's own AI changed the trailer. Finish anything being typed, then show the new version, with a step to undo it. */
async function changed({ rev, what }) {
  if (!S.view) return; let r; do { await settle(); r = await api('project'); } while (flush || saving);
  const typing = desk.editor?.contains(document.activeElement) && document.activeElement, boxes = () => [...desk.editor.querySelectorAll('input, textarea, select, button')], n = typing ? boxes().indexOf(typing) : -1, scene = sceneNow()?.id, caret = typing && 'selectionStart' in typing ? typing.selectionStart : null;
  if (S.view.rev < rev) keep(); adopt(r); S.approved = false; const at = B().scenes.findIndex((s) => s.id === scene); S.scene = at < 0 ? Math.min(S.scene, B().scenes.length - 1) : at;
  if (S.step === 'make' || S.step === 'share') go('make'); if (S.step === 'scenes') { player.stop(); paint(); if (n >= 0 && at >= 0) { const box = boxes()[n]; box?.focus(); if (caret != null) try { box.setSelectionRange(caret, caret); } catch { /* not a text box */ } } styleBar(); helper(); await fresh(); }
  say(`Your AI: ${what}`);
}
const edit = (f, changed, redraw = true) => { flush?.(); keep(); f(B()); return save(changed, redraw); };
async function look(change) { flush?.(); keep(); await settle(); adopt(await api('look', change)); S.approved = false; paint(); await fresh(); }
async function fresh(redraw) { if (S.step !== 'scenes') return; facts(); if (redraw) paint(); await stage?.contentWindow?.reload?.(); thumbs(); still(); }

const player = { on: false, sounds: [], stop() { this.on = false; clearInterval(this.fader); this.sounds.forEach((a) => a.pause()); this.sounds = []; if (desk.play) { desk.play.textContent = 'Play scene'; desk.all.textContent = 'Play all'; } }, start(from, to) {
  this.stop(); const w = stage.contentWindow, { scenes, music } = B(), starts = S.view.starts, t0 = starts[from], end = starts[to] + scenes[to].seconds, begun = performance.now(), run = Symbol(); this.on = run; (from === to ? desk.play : desk.all).textContent = 'Stop';
  const fading = [], hear = (src, at, volume, len, m) => { const now = at - t0; if (now + (len ?? 99) <= 0 || at >= end) return; const a = new Audio(src); a.volume = m ? 0 : volume; this.sounds.push(a); if (m) fading.push([a, m, len, volume, -now]); const go = () => { if (this.on === run) a.play().catch(() => {}); }; a.currentTime = Math.max(0, -now) + (m?.from ?? 0); if (now < 0) go(); else setTimeout(go, now * 1000); if (len) setTimeout(() => a.pause(), Math.max(0, now + len) * 1000); };
  for (const m of music ?? []) if (/^(bundled:|music\/)/.test(m.file)) { const i = scenes.findIndex((s) => s.id === m.scene); hear(/^bundled:/.test(m.file) ? `/engine/music/${m.file.slice(8)}.mp3` : `/project/${m.file}`, starts[Math.max(0, i)] + (m.at ?? 0), Math.min(1, .35 * 10 ** ((m.gain ?? 0) / 20)), m.seconds, m); }
  const level = () => { const t = (performance.now() - begun) / 1000; for (const [a, m, len, volume, was] of fading) a.volume = volume * loudness(m, t + was, len); }; level(); this.fader = setInterval(level, 50);
  for (const c of cues(scenes, starts, S.view.seconds, (n) => SOUNDS[n]?.seconds ?? S.view.sounds.find((x) => x.file === n)?.seconds)) if (c.seconds || c.at + (SOUNDS[c.name]?.seconds ?? 99) > t0) hear(soundSource(c.name), c.at, Math.min(1, .19 * 10 ** (c.gain / 20)), c.seconds, c.seconds ? c : undefined);
  for (let i = from; i <= to; i++) if (scenes[i].effect === 'room') for (const l of scenes[i].lights ?? []) if (l.outAt != null) hear('/sfx/puff.ogg', starts[i] + l.outAt, .08);
  if (B().voice !== 'none') scenes.forEach((s, i) => { if (i >= from && i <= to) for (const c of s.captions ?? []) if (c.voice) hear(`/project/${c.voice}`, starts[i] + c.at, 1); });
  const tick = () => { if (this.on !== run) return; const t = t0 + (performance.now() - begun) / 1000; if (t >= end || S.step !== 'scenes') { halt(); return; } const n = Math.max(from, starts.findLastIndex((x) => x <= t)); if (n !== S.scene && from !== to) { S.scene = n; marks(); } clock(t); try { w.draw(n, Math.min(t - starts[n], scenes[n].seconds - .01)); } catch (e) { this.stop(); return; } requestAnimationFrame(tick); }; tick();
} };
const halt = () => { player.stop(); if (S.step === 'scenes') { editor(); still(); } };
function still() { if (player.on || S.step !== 'scenes') return; const w = stage?.contentWindow, s = sceneNow(); if (s) clock((S.view.starts[S.scene] ?? 0) + readAt(s)); if (s && w?.draw) try { w.draw(S.scene, readAt(s)); } catch { /* the pictures are still loading */ } }
/** The bar under the preview: where we are in the whole trailer. Dragging it looks around without playing. */
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function clock(t) { if (!desk.time) return; const all = S.view.seconds; desk.time.max = all; desk.time.value = t; desk.time.style.setProperty('--at', `${Math.min(100, t / all * 100)}%`); desk.time.setAttribute('aria-valuetext', `${mmss(t)} of ${mmss(all)}`); desk.now.textContent = `${mmss(t)} / ${mmss(all)}`; }
function seek(t) { player.stop(); const { starts } = S.view, n = Math.max(0, starts.findLastIndex((x) => x <= t)), s = B().scenes[n]; if (n !== S.scene) { S.scene = n; marks(); editor(); } clock(t); try { stage.contentWindow.draw(n, Math.min(t - starts[n], s.seconds - .01)); } catch { /* the pictures are still loading */ } }
const drawn = new WeakMap(); let round = 0;
/** Small pictures for the list, drawn one at a time so the page stays quick. */
async function thumbs() {
  const mine = ++round, w = stage?.contentWindow, b = B(); if (!w?.draw) return;
  for (const [i, s] of b.scenes.entries()) { await new Promise((r) => setTimeout(r, 15)); if (mine !== round || S.step !== 'scenes' || stage.contentWindow !== w) return; if (player.on) { await new Promise((r) => { const t = setInterval(() => { if (!player.on) { clearInterval(t); r(); } }, 300); }); if (mine !== round || stage.contentWindow !== w) return; } const c = desk.cards?.[i]?.querySelector('canvas'), key = JSON.stringify([s, b.style, b.font]); if (!c || drawn.get(c) === key) continue; try { w.draw(i, readAt(s)); c.getContext('2d').drawImage(w.document.getElementById('c'), 0, 0, c.width, c.height); drawn.set(c, key); } catch { return; } } still();
}
function marks() { desk.cards?.forEach((c, i) => { c.classList.toggle('on', i === S.scene); c.firstChild.setAttribute('aria-pressed', i === S.scene); }); desk.cards?.[S.scene]?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
const words = (s) => s.effect === 'title' ? s.title : (s.captions ?? []).filter((c) => !isLabel(c)).map((c) => c.text.replace(/\n/g, ' ')).join(' ') || (s.captions ?? [])[0]?.text || '(no words)';
function facts() { const v = S.view; desk.facts?.replaceChildren(h('b', {}, minutes(v.seconds)), ` · ${v.board.scenes.length} scenes`, h('span', { className: 'small quiet keys' }, 'Space plays the scene. ↑ and ↓ change scene. Ctrl+Z undoes. Drag a scene to move it.'), ...v.errors.map((e) => h('p', { className: 'bad small' }, `Fix: ${e}`)), ...v.warnings.map((e) => h('p', { className: 'small quiet' }, `Check: ${e}`))); v.board.scenes.forEach((s, i) => { const c = desk.cards?.[i]; if (c) { c.querySelector('.time').textContent = `${s.seconds.toFixed(1)} s`; c.querySelector('.words').textContent = words(s); } }); if (desk.length) desk.length.textContent = `${sceneNow()?.seconds.toFixed(1)} seconds, set by the words and the pace`; voiceBar(); }

function scenesPage() {
  desk = {}; stage = h('iframe', { title: 'Preview', src: '/engine/page.html', tabIndex: -1 }); const wait = loading('Drawing your scenes…');
  stage.addEventListener('load', async () => { const d = stage.contentDocument, st = d.createElement('style'); st.textContent = 'html,body{height:100%;overflow:hidden}canvas{width:100%!important;height:100%!important;display:block}'; d.head.append(st); for (let i = 0; i < 200 && !stage.contentWindow?.draw; i++) await new Promise((r) => setTimeout(r, 50)); stage.contentWindow.redraw = () => { still(); thumbs(); }; dragProps(stage, { ready: () => S.step === 'scenes' && !player.on, scene: () => S.scene, still, moved: (k, x, y) => edit((b) => { Object.assign(b.scenes[S.scene].props[k], { x, y }); }, []) }); try { await stage.contentWindow.ready; still(); thumbs(); } catch (e) { say(e.message, true); } finally { wait.remove(); } });
  desk.play = h('button', { className: 'main', onclick: () => player.on ? halt() : player.start(S.scene, S.scene) }, 'Play scene'); desk.all = h('button', { onclick: () => player.on ? halt() : player.start(0, B().scenes.length - 1) }, 'Play all');
  desk.undo = h('button', { disabled: !S.undo.length, onclick: act(async () => { await settle(); const x = S.undo.pop(); if (!x) return; S.view.board = JSON.parse(x); S.scene = Math.min(S.scene, B().scenes.length - 1); await save([], true); go('scenes'); }) }, 'Undo');
  desk.list = h('ol', { className: 'scenes', 'aria-label': 'Scenes' }); dragging(desk.list); desk.editor = h('div'); desk.facts = h('div'); desk.voice = h('div'); desk.more = h('div'); desk.has = h('div', { className: 'has' });
  desk.time = h('input', { type: 'range', min: 0, step: .05, className: 'time-bar', 'aria-label': 'Look through the trailer', oninput: (e) => seek(Number(e.target.value)) }); desk.now = h('span', { className: 'small quiet now' });
  desk.style = h('div'); desk.ai = h('div'); styleBar(); helper();
  const told = S.told.length > 0 && h('details', { className: 'panel', open: true }, h('summary', {}, 'About this draft'), S.told.map((t) => h('p', { className: 'small' }, t)), h('button', { className: 'link', onclick: () => { S.told = []; go('scenes'); } }, 'Dismiss'));
  const page = [h('div', { className: 'editor' }, h('div', { className: 'desk' }, desk.list,
    h('div', { className: 'middle' }, h('div', { className: 'stage' }, stage, wait), h('div', { className: 'row controls' }, desk.play, desk.all, desk.time, desk.now, desk.undo), desk.has,
      h('section', { className: 'panel' }, h('h3', {}, 'Whole trailer'), desk.style, desk.voice, keepLook()), desk.ai, told),
    h('div', { className: 'side' }, desk.editor, desk.more)), h('div', { className: 'foot' }, desk.facts, h('button', { className: 'main', onclick: act(async () => { await settle(); go('make'); }) }, 'Next →')))];
  paint(); facts(); return page;
}
const lastLook = async () => (await api(`lastlook?vault=${encodeURIComponent(S.vault)}`)).look;
/** After keeping a look, the Style page for the same story starts with it too. */
const keepLook = () => lookSaver({ before: settle, took: async (r) => { S.start.looks = r.looks; const l = r.looks.find((x) => x.id === r.last); if (l && S.choice && S.vault && await lastLook() === l.id) Object.assign(S.choice, { look: l.id, mood: l.mood, pace: l.pace, voice: l.voice }); } });
/** Mood, pace, voice, music and lettering, for the whole trailer. */
function styleBar() {
  const o = S.start, b = B(), open = desk.style.querySelector('details')?.open ?? true, same = (label) => ({ id: '', label: `Same as mood (${label})` });
  const bar = () => h('div', { className: 'bar' }, choose('Mood', o.moods, b.style, act2((v) => look({ style: v }).then(() => go('scenes'))), false), choose('Pace', o.paces, b.pace, act2((v) => look({ pace: v })), false), choose('Voice', o.voices, b.voice ?? 'none', act2((v) => look({ voice: v })), false), choose('Between scenes', o.transitions.map((t) => ({ ...t, label: t.id === STYLES[b.style ?? 'mysterious'].join ? `${t.label} (suits this mood)` : t.label })), b.transition ?? 'fade', act2((v) => look({ transition: v })), false));
  const [one, two] = STYLES[b.soundtrack ?? b.style ?? 'mysterious'].tracks.map((t) => TRACKS[t]), tracks = { opening: `“${one}” throughout`, second: `“${two}” throughout`, free: `“${FREE[STYLES[b.soundtrack ?? b.style ?? 'mysterious'].free]}” throughout, no credit needed`, blend: 'Blend from the first to the second', cut: 'Change suddenly at the turning point' }, mine = b.flow === 'own' && b.tune;
  const adjust = h('details', { open }, h('summary', {}, 'Music, lettering and flashing'), h('div', { className: 'bar' }, choose('Lettering', [same(o.fonts.find((f) => f.id === STYLES[b.style ?? 'mysterious'].font).label), ...o.fonts], b.font ?? '', act2((v) => look({ font: v || null })), false), !mine && choose('Music from', [same(STYLES[b.style ?? 'mysterious'].label), ...o.moods.map((m) => ({ id: m.id, label: m.label }))], b.soundtrack ?? '', act2((v) => look({ soundtrack: v || null }).then(() => go('scenes'))), false), choose('Which music', [...(b.tune ? [{ id: 'own', label: `Your own: “${b.tune.label}”` }] : []), ...o.flows.map((f) => ({ ...f, label: tracks[f.id] ?? f.label }))], b.flow ?? (new Set(b.music?.map((m) => m.file)).size > 1 ? 'cut' : 'opening'), act2((v) => look({ flow: v }).then(() => styleBar())), false), choose('Start and end', o.ends, b.ends ?? 'normal', act2((v) => look({ ends: v })), false)),
    h('label', { className: 'check', style: 'margin:14px 0 0' }, h('input', { type: 'checkbox', checked: b.calm === true, onchange: (e) => act2((on) => look({ calm: on || null }))(e.target.checked) }), h('span', {}, 'Reduce flashing. Lightning, candles and other quick changes of light become slow and soft, for anyone sensitive to them.')));
  adjust.append(mine ? ownMusic(b.tune) : ownButton('Use your own music')); fill(desk.style, bar(), adjust);
}
/** Choose a music file. It takes over from the mood's music straight away. */
const ownButton = (label) => h('div', { className: 'row', style: 'margin-top:14px' }, fromFile(label, 'audio/*', async (f) => { await settle(); silence(); say('Reading your music…'); keep(); try { adopt(await api(`music?name=${encodeURIComponent(f.name)}`, f, f.type || 'application/octet-stream')); } catch (e) { S.undo.pop(); throw e; } S.approved = false; say('Your music is in.'); styleBar(); facts(); }), h('span', { className: 'small quiet grow' }, 'Only use music you have the right to share. Most songs you\'ve bought or stream don\'t count.'));
/** The GM's own track: where it starts, how loud it is, and who to credit. */
function ownMusic(t) {
  const set = (f) => { const done = edit((b) => { f(b.tune); if (!b.tune.credit) delete b.tune.credit; }, [], false); styleBar(); return done; }, trailer = S.view.seconds, plays = t.seconds - t.from;
  const hear = (from, gain) => { silence(); tune = new Audio(`/project/${t.file}`); tune.volume = Math.min(1, .6 * 10 ** ((t.level + gain) / 20)); tune.currentTime = from; tune.play().catch(() => say('This browser can\'t play that file here, but it will still be in the video.', true)); };
  const at = h('b', {}, mmss(t.from)), last = Math.max(0, Math.floor(t.seconds - 5));
  return h('div', { className: 'own' }, h('div', { className: 'slides' },
    h('label', {}, h('span', {}, 'Start the track at ', at), h('input', { type: 'range', min: 0, max: last, step: 1, value: t.from, 'aria-label': 'Where the track starts', oninput: (e) => { at.textContent = mmss(Number(e.target.value)); }, onchange: (e) => { const v = Number(e.target.value); hear(v, t.gain); set((x) => { x.from = v; }); } })),
    h('label', {}, h('span', {}, 'Volume'), h('input', { type: 'range', min: -12, max: 12, step: 1, value: t.gain, 'aria-label': 'Music volume', onchange: (e) => { const v = Number(e.target.value); hear(t.from, v); set((x) => { x.gain = v; }); } }))),
    h('label', { style: 'margin-top:12px' }, h('span', {}, 'Credit for the title card, if the music needs one'), h('input', { type: 'text', maxLength: 160, value: t.credit ?? '', placeholder: 'For example: “Night Road” by A. Composer, CC BY 4.0', onchange: (e) => set((x) => { x.credit = e.target.value.trim(); }) })),
    h('p', { className: 'small quiet' }, plays < trailer ? `This is ${mmss(plays)} long and your trailer is ${mmss(trailer)}, so it plays again from the same place, blended together.` : 'It dips under speech by itself, and fades out at the end.'),
    h('div', { className: 'row' }, h('button', { onclick: () => tune && !tune.paused ? silence() : hear(t.from, t.gain) }, 'Hear it'), h('button', { onclick: act(async () => { silence(); await edit((b) => { delete b.tune; delete b.flow; }, [], false); styleBar(); }) }, 'Remove it')), ownButton('Choose another file'));
}
/** Letting the GM's own AI work on this trailer: what it will see, and what it has changed. */
function helper() {
  const { on, changes } = S.view.ai, share = (x) => act(async () => { await settle(); adopt(await api('share', { on: x })); helper(); });
  const undo = (c) => act(async () => { await settle(); keep(); adopt(await api('takeback', { id: c.id })); S.approved = false; go('scenes'); });
  fill(desk.ai, h('section', { className: 'panel' }, h('h3', {}, 'Help from your own AI'), on
    ? [linkLine('Your AI app isn\'t connected. Open it, or add it on the Connect your AI page.'), h('p', { className: 'small' }, 'Your AI can see and change this trailer until you stop it or close the app. Ask it in its own window. Each change appears here.'), h('button', { onclick: share(false) }, 'Stop sharing')]
    : [h('p', { className: 'small' }, 'If you use Claude Desktop, it can help with this trailer: tighten words, reorder scenes, and add props and sounds. You can undo anything it does. Connect it once, then switch it on for each trailer.'), ...sees(), h('div', { className: 'row' }, h('button', { onclick: share(true) }, 'Let my AI help'), h('button', { className: 'link', onclick: act(async () => { await settle(); go('connect'); }) }, 'Connect your AI'))],
  chatbotPanel({ state: S.chat, settle, use: async (text) => { await settle(); player.stop(); keep(); let r; try { r = await api('paste', { text }); } finally { if (!r?.pasted.done.length) { S.undo.pop(); if (desk.undo) desk.undo.disabled = !S.undo.length; } } if (r.pasted.done.length) { adopt(r); S.approved = false; S.scene = Math.min(S.scene, B().scenes.length - 1); } return r.pasted; }, shown: () => { styleBar(); paint(); helper(); return fresh(); } }),
  changes.length > 0 && h('div', { className: 'did' }, h('b', { className: 'small' }, 'What your AI changed'), h('ul', { className: 'heard' }, [...changes].reverse().map((c) => h('li', {}, h('span', {}, c.what), h('button', { 'aria-label': `Undo: ${c.what}`, onclick: undo(c) }, 'Undo')))))));
}
const act2 = (f) => async (v) => { try { await f(v); } catch (e) { say(e.message, true); go('scenes'); } };
function showScene(i) { player.stop(); S.scene = i; marks(); editor(); still(); }
const moveScene = (from, to) => edit((b) => { const [x] = b.scenes.splice(from, 1); b.scenes.splice(to, 0, x); S.scene = to; }, []);
/** Drag a scene with the mouse. The title card always stays last. */
function dragging(list) {
  let from = -1; const card = (e) => e.target.closest?.('.card'), at = (c) => desk.cards.indexOf(c), clear = () => desk.cards.forEach((c) => c.classList.remove('before', 'after', 'held'));
  const drop = (e) => { const c = card(e), i = at(c); if (from < 0 || i < 0) return null; const r = c.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2 && i < desk.cards.length - 1; return { c, after, to: i + after - (from < i + after) }; };
  list.addEventListener('dragstart', (e) => { from = at(card(e)); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); card(e).classList.add('held'); });
  list.addEventListener('dragover', (e) => { const d = drop(e); if (!d) return; e.preventDefault(); desk.cards.forEach((c) => c.classList.remove('before', 'after')); d.c.classList.add(d.after ? 'after' : 'before'); });
  list.addEventListener('drop', (e) => { const d = drop(e); clear(); if (!d) return; e.preventDefault(); const was = from; from = -1; if (d.to !== was) moveScene(was, d.to); });
  list.addEventListener('dragend', () => { from = -1; clear(); });
}
/** Keyboard shortcuts for the scene editor. They never take a key from a box someone is typing in. */
document.addEventListener('keydown', (e) => {
  if (S.step !== 'scenes' || !desk.cards || e.altKey || e.target.closest?.('input, textarea, select, summary')) return; const other = e.target.closest?.('button') && !e.target.closest('.card > button');
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); if (!e.repeat) desk.undo.click(); return; } if (e.ctrlKey || e.metaKey) return;
  if (e.key === ' ' && !other) { e.preventDefault(); if (!e.repeat) (player.on ? halt() : desk.play.click()); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const i = S.scene + (e.key === 'ArrowDown' ? 1 : -1); if (!B().scenes[i]) return; showScene(i); if (document.activeElement?.closest('.card')) desk.cards[i].firstChild.focus(); }
});
function paint() {
  if (S.step !== 'scenes' || !desk.list) return; const { scenes } = B(); S.scene = Math.min(S.scene, scenes.length - 1); const old = new Map((desk.cards ?? []).map((c) => [c.dataset.id, c.querySelector('canvas')]));
  desk.cards = scenes.map((s, i) => { const last = s.effect === 'title', at = i, move = (d) => moveScene(at, at + d); const c = h('li', { className: 'card', draggable: !last },  h('button', { 'aria-label': `Scene ${i + 1}: ${words(s)}`, onclick: () => showScene(i) }, old.get(s.id) ?? h('canvas', { width: 480, height: 270 }), h('span', { className: 'time' }, `${s.seconds.toFixed(1)} s`), h('span', { className: 'words' }, words(s))), !last && h('div', { className: 'moves' }, h('button', { disabled: i === 0, 'aria-label': `Move scene ${i + 1} up`, onclick: () => move(-1) }, '↑ Up'), h('button', { disabled: i >= scenes.length - 2, 'aria-label': `Move scene ${i + 1} down`, onclick: () => move(1) }, '↓ Down'), h('button', { disabled: scenes.length < 3, 'aria-label': `Remove scene ${i + 1}`, onclick: () => edit((b) => { b.scenes.splice(at, 1); S.scene = Math.max(0, at - 1); }, []) }, 'Remove'))); c.dataset.id = s.id; return c; });
  desk.list.replaceChildren(...desk.cards); marks(); editor(); extras();
}
const newId = () => { const have = new Set(B().scenes.map((s) => s.id)); let i = 1; while (have.has(`extra-${i}`)) i++; return `extra-${i}`; };
function addScene(text) { const id = newId(), n = B().scenes.filter((s) => s.effect === 'mist').length, at = Math.min(S.scene + 1, B().scenes.length - 1); return edit((b) => { b.scenes.splice(at, 0, { id, effect: 'mist', ...mist(b, n), seconds: 4, captions: [{ text, at: 1 }] }); const place = placeFor(text), x = b.scenes[at]; if (place) { delete x.tint; delete x.seed; setPlace(x, place); } if (b.unused) { const u = b.unused.indexOf(text); if (u >= 0) b.unused.splice(u, 1); if (!b.unused.length) delete b.unused; } S.scene = at; }, [id]); }
function extras() { const { unused = [], notes = [] } = B(); desk.more.replaceChildren(h('section', { className: 'panel' }, h('h3', {}, 'Add a scene after this one'), h('div', { className: 'row' }, h('button', { onclick: () => addScene('New words') }, 'New scene')), unused.length > 0 && h('details', { open: true }, h('summary', {}, `From your note, not used yet (${unused.length})`), h('ul', { className: 'list' }, unused.map((t) => h('li', { className: 'row' }, h('button', { 'aria-label': `Add: ${t}`, onclick: () => addScene(t) }, 'Add'), h('span', { className: 'grow' }, t))))), notes.length > 0 && h('details', { open: true }, h('summary', {}, 'Trailer beats you wrote'), h('ul', {}, notes.map((t) => h('li', {}, t)))))); }

function editor() {
  const s = sceneNow(), i = S.scene; if (!s) return; enrol(B().people); const me = s.id, mine = (b) => b.scenes.find((x) => x.id === me); let timer, typed = false;
  /** One undo step for each burst of typing. */
  const typing = (f) => (e) => { if (!typed) { keep(); typed = true; } f(mine(B()), e.target.value); clearTimeout(timer); flush = () => { clearTimeout(timer); flush = null; typed = false; save([me], false); }; timer = setTimeout(() => flush?.(), 600); version++; };
  const text = (label, value, f, more) => h('label', { style: 'margin-bottom:12px' }, h('span', {}, label), h('input', { type: 'text', value: value ?? '', oninput: typing(f), ...more }));
  desk.length = h('p', { className: 'small quiet' });
  const change = (f) => edit((b) => f(mine(b)), [me]), o = { scene: s, change, view: S.view, play: () => { if (S.step === 'scenes') player.start(S.scene, S.scene); }, ask: () => { if (S.view.ai.on) { say('Ask it in your AI\'s own window. The effect will appear here.'); return; } desk.ai.scrollIntoView({ block: 'center', behavior: 'smooth' }); desk.ai.querySelector('button')?.focus({ preventScroll: true }); }, hear: (name, gain) => sound(soundSource(name), Math.min(1, .45 * 10 ** ((gain ?? 0) / 20))), upload: async (kind, f) => { const r = await api(kind, f, f.type || 'application/octet-stream'); S.view[`${kind}s`] = r[`${kind}s`]; return r[kind]; } };
  const arrives = i > 0 && !(s.effect === 'book' && B().scenes[i - 1].effect === 'book') && h('div', { className: 'pair' }, choose('How this scene arrives', [{ id: '', label: `Same as the rest (${S.start.transitions.find((t) => t.id === (B().transition ?? 'fade')).label})` }, ...S.start.transitions], s.transition ?? '', (v) => change((x) => { if (v) x.transition = v; else delete x.transition; }), false));
  /** The scene's five tabs. The one that was open stays open when the scene changes. */
  const show = (title, wordsTab, pictureTab) => {
    const tabs = [['words', 'Words', wordsTab], ['picture', 'Picture', pictureTab], ['props', 'Props', propsPanel(o)], ['effects', 'Effects', effectsPanel(o)], ['sounds', 'Sounds', soundsPanel(o)]], bar = h('div', { className: 'tabs', role: 'tablist', 'aria-label': title }), panes = tabs.map(([id, , kids]) => h('div', { role: 'tabpanel', id: `pane-${id}`, 'aria-labelledby': `tab-${id}` }, kids));
    const open = (id, focus) => { S.tab = id; tabs.forEach(([t], k) => { const on = t === id, b = bar.children[k]; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; panes[k].hidden = !on; if (on && focus) b.focus(); }); };
    bar.append(...tabs.map(([id, name], k) => h('button', { role: 'tab', id: `tab-${id}`, 'aria-controls': `pane-${id}`, onclick: () => open(id), onkeydown: (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); open(tabs[(k + d + tabs.length) % tabs.length][0], true); } } }, name))); open(S.tab);
    desk.editor.replaceChildren(h('section', { className: 'panel' }, h('h2', {}, title), bar, panes));
    const own = (s.captions ?? []).some((c) => c.voice && !/^voice\/auto-/.test(c.voice)), read = !own && B().voice !== 'none' && (s.captions ?? []).some((c) => c.voice), n = s.effect === 'room' ? s.lights?.length ?? 0 : 0;
    const things = [own && ['Your recording', 'words'], read && ['Computer voice', 'words'], n > 0 && [n === 1 ? '1 lamp' : `${n} lamps`, 'picture'], ...(s.props ?? []).map((p) => [propName(p), 'props']), ...(s.drawings ?? []).map((d) => [nameOf(d), 'effects']), ...(s.sounds ?? []).map((x) => [soundName(x), 'sounds'])].filter(Boolean);
    fill(desk.has, h('h3', {}, 'In this scene'), things.length ? things.map(([t, id]) => h('button', { className: 'chip', title: 'Show this on the right', onclick: () => open(id) }, t)) : h('span', { className: 'small quiet' }, 'No voice, props, effects or sounds yet.'));
  };
  if (s.effect === 'title') { const put = (k) => (x, v) => { if (v.trim() || k === 'title') x[k] = v; else delete x[k]; }; show('Title card', [text('Title', s.title, put('title')), text('Line underneath', s.subtitle, put('subtitle')), text('Date', s.date, put('date')), s.credit && h('p', { className: 'small quiet' }, s.credit), arrives], [pictures('Picture behind the title', s.backdrop, (x, p) => { if (p) x.backdrop = p; else delete x.backdrop; }, true)]); return; }
  const isInk = s.effect === 'ink', lines = (s.captions ?? []).map((c, k) => [c, k]), label = lines.find(([c]) => isLabel(c)), clean = (v) => isInk ? inkRows(v.replace(/\n/g, ' ')) ?? v.replace(/\n/g, ' ') : v;
  const line = ([c, k], n) => h('div', { className: 'line' }, h('label', {}, h('span', {}, `Words ${n + 1}`), h('textarea', { rows: 2, value: isInk ? c.text.replace(/\n/g, ' ') : c.text, oninput: typing((x, v) => { x.captions[k].text = clean(v); }) })), h('div', { className: 'row', style: 'margin-top:8px' }, B().voice && B().voice !== 'none' && recorder(me, k), lines.filter(([x]) => !isLabel(x)).length > 1 && h('button', { onclick: () => edit((b) => { mine(b).captions.splice(k, 1); }, [me]) }, 'Remove these words')));
  const lookList = Object.entries(LOOKS).map(([id, [name, pic]]) => ({ id, label: name, off: (pic && !S.view.pictures.length) || (id === 'ink' && !canInk(s)) }));
  const swap = (id) => edit((b) => setLook(b, mine(b), S.scene, id, S.view.pictures), [me]);
  const showsPicture = LOOKS[s.effect]?.[1] || s.effect === 'page';
  show(`Scene ${i + 1}`, [label && text('Name shown above', label[0].text, (x, v) => { x.captions[label[1]].text = v || ' '; }), lines.filter(([c]) => !isLabel(c)).map(line), (B().voice ?? 'none') === 'none' && h('p', { className: 'small quiet' }, 'To record these words or have them read out, choose a voice under "Whole trailer".'), !isInk && h('button', { onclick: () => edit((b) => { const x = mine(b); (x.captions ??= []).push({ text: 'More words', at: 1 }); }, [me]) }, 'Add more words'), desk.length, arrives],
    [choose('What we see', lookList, s.effect, swap, false), s.effect === 'backdrop' && places(s, change),
      s.effect === 'shards' ? pictures('Pictures', s.images, (x, p) => { const a = x.images ?? []; x.images = a.includes(p) ? a.filter((y) => y !== p) : [...a, p]; if (!x.images.length) x.images = [p]; }) : showsPicture ? pictures('Picture', s.image, setPicture, s.effect === 'page') : null, s.effect === 'room' && lamps(s, mine),
      s.effect === 'puppets' && theatre(s, change),
      s.effect === 'book' && pageOf(s, i, change, text),
      s.effect === 'cards' && spread(s, change, text),
      s.effect === 'roll' && choose('The die lands on', Array.from({ length: 20 }, (_, n) => ({ id: 20 - n, label: { 20: '20, and shines gold', 1: '1, and turns red' }[20 - n] ?? String(20 - n) })), s.roll ?? 20, (v) => change((x) => { x.roll = Number(v); }), false),
      INKY.includes(s.effect) && choose('How the picture begins', options(BEGINS), s.begins ?? 'shown', (v) => change((x) => setBegins(x, v))),
      ROOMY.includes(s.effect) && people(s, change),
      !PLAIN.includes(s.effect) && h('div', { className: 'pair', style: 'margin-top:16px' }, choose('Light', options(LIGHTS), s.light ?? 'own', (v) => change((x) => { if (v === 'own') delete x.light; else x.light = v; }), false), choose('In the air', options(WEATHER), s.weather ?? 'none', (v) => change((x) => { if (v === 'none') delete x.weather; else x.weather = v; }), false)),
      s.effect === 'backdrop' && h('div', { className: 'pair', style: 'margin-top:16px' }, choose('Camera', Object.entries(MOVES).map(([id, label]) => ({ id, label })), s.move ?? 'in', (v) => change((x) => { if (v === 'in') delete x.move; else x.move = v; }), false))]);
  desk.length.textContent = `${s.seconds.toFixed(1)} seconds, set by the words and the pace`;
}
/** The GM's own characters, and a way to add one. is(id) says whether one is chosen, and put(scene, id) puts one there. */
function ownTiles(is, put, plain) {
  const me = sceneNow().id, kept = S.start.characters.map((c) => ({ ...c, src: `/character/${c.id}/small?${c.made}` })), here = Object.entries(B().people ?? {}).filter(([id]) => !kept.some((c) => c.id === id)).map(([id, p]) => ({ id, name: p.label, src: `/project/${p.image}`, only: true }));
  const label = (t) => plain ? null : h('span', {}, t), use = (c) => act(async () => { if (is(c.id)) return; if (c.only) { edit((b) => put(b.scenes.find((x) => x.id === me), c.id), [me]); return; } await useCharacter(c.id, me, put); });
  return [...kept, ...here].map((c) => h('button', { 'aria-pressed': String(is(c.id)), 'aria-label': c.name, title: c.name, onclick: use(c) }, h('img', { src: c.src, alt: '', loading: 'lazy' }), label(c.name))).concat(h('button', { className: 'adds', 'aria-label': 'Add your own character', title: 'Add your own character', onclick: act(async () => { await settle(); player.stop(); go('character', { scene: me, put }); }) }, h('div', { className: 'nobody' }, '+'), label('Add your own')));
}
/** Put a character in the open trailer. scene and put say where, and without them only what the trailer holds is brought up to date. */
async function useCharacter(id, scene, put) {
  await settle(); const r = await api('usecharacter', { id }), at = B().scenes.find((s) => s.id === scene);
  await edit((b) => { (b.people ??= {})[id] = r.person; enrol(b.people); if (at && put) put(b.scenes.find((s) => s.id === scene), id); }, at ? [scene] : [], S.step === 'scenes');
}
/** at.id is one to change, and at.scene and at.put say where a new one goes. */
function makingPage(at = {}) {
  const back = () => at.scene ? go('scenes') : go('characters', at);
  S.making = characterPage({ id: at.id ?? null, leave: back, done: async (id, list) => { S.start.characters = list; const inUse = S.view && B().people?.[id]; if (at.put || inUse) await useCharacter(id, at.scene, at.put); back(); say(at.id ? 'Your changes are saved.' : 'Your character is ready to use.'); } }); return S.making.nodes;
}
function charactersPage(at = {}) {
  const from = at.from ?? 'home', list = h('div', { className: 'cast' }); let sure = null;
  const draw = () => fill(list, S.start.characters.map((c) => h('section', { className: 'panel' }, h('img', { src: `/character/${c.id}/small?${c.made}`, alt: '' }), h('h3', {}, c.name), h('div', { className: 'row' }, h('button', { onclick: () => go('character', { id: c.id, from }) }, 'Change'), h('button', { onclick: act(async () => { if (sure !== c.id) { sure = c.id; draw(); return; } S.start.characters = (await api('forgetcharacter', { id: c.id })).characters; sure = null; draw(); }) }, sure === c.id ? 'Delete for good?' : 'Delete')))));
  draw(); return [h('section', { className: 'panel' }, h('h2', {}, 'Your characters'), h('p', {}, S.start.characters.length ? 'Use them in any trailer: standing in a scene, in the storybook, on a card or as a shadow puppet. A trailer keeps its own copy, so deleting one here doesn\'t change trailers you have already made.' : 'Cut a character out of your own picture, and they can stand in a scene, step into the storybook, appear on a card or become a shadow puppet.'), h('div', { className: 'row' }, h('button', { className: 'main', onclick: () => go('character', { from }) }, 'Add a character'), h('button', { onclick: () => go(from) }, 'Back'))), list];
}
const options = (o) => Object.entries(o).map(([id, { label }]) => ({ id, label }));
/** The painted places, to pick from. */
function places(s, change) {
  const [title, by, when] = PLACES[s.place].from;
  return h('div', { style: 'margin-top:16px' }, h('h3', {}, 'Place'), h('div', { className: 'pics places' }, Object.entries(PLACES).map(([id, p]) => h('button', { 'aria-pressed': String(s.place === id), onclick: () => change((x) => setPlace(x, id)) }, h('img', { src: `/engine/backdrops/${id}-small.webp`, alt: '', loading: 'lazy' }), h('span', {}, p.label)))), h('p', { className: 'small quiet', style: 'margin-top:8px' }, `From "${title}" by ${by}, ${when}. It is in the public domain, so no credit is needed.`));
}
/** Two pages of a storybook: what stands behind, in front and between, and the title if this is where the book opens. */
function pageOf(s, i, change, text) {
  const b = s.book, on = (what) => change((x) => setBook(x, what)), first = B().scenes[i - 1]?.effect !== 'book', tile = (is, what, pic, label) => h('button', { 'aria-pressed': String(is), onclick: () => on(what) }, pic, h('span', {}, label)), img = (src) => h('img', { src, alt: '', loading: 'lazy' });
  const who = (k, label) => h('div', { style: 'margin-top:16px' }, h('h3', {}, label), h('div', { className: 'pics places people' }, tile(!b[k], { [k]: null }, h('span', { className: 'nobody' }), 'Nobody'), Object.entries(FIGURES).map(([id, f]) => tile(b[k] === id, { [k]: id }, img(`/engine/figures/${id}-small.webp`), f.label)), ownTiles((id) => b[k] === id, (x, id) => setBook(x, { [k]: id }))));
  return h('div', { style: 'margin-top:16px' }, h('p', { className: 'small quiet' }, first ? 'The book opens here. Give the next scene this look too, and the page turns to it.' : 'The page turns to this from the scene before.'),
    first && text('Title on the cover', b.title ?? B().scenes.find((x) => x.effect === 'title')?.title ?? '', (x, v) => setBook(x, { title: v.slice(0, LONGEST_TITLE) }), { maxLength: LONGEST_TITLE }),
    h('h3', {}, 'At the back'), h('div', { className: 'pics places' }, Object.entries(PLACES).map(([id, p]) => tile(b.place === id, { place: id }, img(`/engine/backdrops/${id}-small.webp`), p.label))), h('div', { style: 'height:14px' }), pictures('Or a picture of your own', b.image, (x, p) => setBook(x, { image: p })),
    choose('Cut paper in front', options(FRONTS), b.front, (v) => on({ front: v }), false), who('left', 'On the left'), who('right', 'On the right'));
}
/** Fortune cards: how many, and what is on each. S.card is the one being changed. */
function spread(s, change, text) {
  const n = Math.min(S.card ?? 0, s.cards.length - 1), c = s.cards[n], way = c.way ?? 'up', on = (f) => change((x) => f(x.cards[n])), show = (i) => { S.card = i; paint(); }, face = (k, id, pic, label) => h('button', { 'aria-pressed': String(c[k] === id), 'aria-label': label, title: label, onclick: () => on((x) => setFace(x, { [k]: id })) }, pic);
  const img = (src) => h('img', { src, alt: '', loading: 'lazy' }), kind = ['who', 'place', 'image'].find((k) => c[k]) ?? 'prop', first = { prop: 'crown', who: 'stranger', place: 'ruins', image: S.view.pictures[0] };
  const faces = { prop: () => Object.entries(PROPS).map(([id, p]) => face('prop', id, icon(p), p.label)), who: () => Object.entries(FIGURES).map(([id, f]) => face('who', id, img(`/engine/figures/${id}-small.webp`), f.label)).concat(ownTiles((id) => c.who === id, (x, id) => setFace(x.cards[n], { who: id }), true)), place: () => Object.entries(PLACES).map(([id, p]) => face('place', id, img(`/engine/backdrops/${id}-small.webp`), p.label)) }, own = (label) => pictures(label, c.image, (x, p) => setFace(x.cards[n], { image: p }));
  return h('div', { style: 'margin-top:16px' }, h('h3', {}, 'Cards'), h('div', { className: 'row', style: 'margin:8px 0 12px' }, s.cards.map((_, i) => h('button', { 'aria-pressed': String(i === n), onclick: () => show(i) }, `Card ${i + 1}`)), s.cards.length < MOST_CARDS && h('button', { onclick: () => { S.card = s.cards.length; change((x) => { x.cards.push(newCard(x.cards.length)); }); } }, 'Add a card')),
    choose('What it does', options(TURNS), way, (v) => on((x) => setWay(x, v)), false), way === 'down' && h('p', { className: 'small quiet' }, 'It stirs and lets out some light, but players never see its face. Nothing about it is kept.'),
    way !== 'down' && [h('div', { style: 'height:12px' }), text('Its name', c.name, (x, v) => { x.cards[n].name = v.slice(0, LONGEST); }, { maxLength: LONGEST }), choose('What it shows', [{ id: 'prop', label: 'A drawing' }, { id: 'who', label: 'Someone, or a creature' }, { id: 'place', label: 'A painted place' }, { id: 'image', label: 'Your own picture', off: !S.view.pictures.length }], kind, (v) => on((x) => setFace(x, { [v]: first[v] })), false), kind === 'image' ? own('Picture') : h('div', { className: `pics faces faces-${kind}` }, faces[kind]()), !S.view.pictures.length && own('Or use a picture of your own')],
    s.cards.length > 1 && h('button', { onclick: () => { S.card = Math.max(0, n - 1); change((x) => { x.cards.splice(n, 1); }); } }, `Remove card ${n + 1}`),
    h('p', { className: 'small quiet', style: 'margin-top:12px' }, 'Each card turns with its own words: the first card with the first words, and so on.'), choose('The cloth', options(CLOTHS), s.cloth ?? 'violet', (v) => change((x) => { x.cloth = v; }), false));
}
/** A shadow play: what happens, who is in it, and where. */
function theatre(s, change) {
  const cast = (key, label) => h('div', { style: 'margin-top:16px' }, h('h3', {}, label), h('div', { className: 'pics places people' }, Object.entries(FIGURES).map(([id, f]) => h('button', { 'aria-pressed': String(s[key] === id), onclick: () => change((x) => setPlay(x, { [key]: id })) }, h('img', { src: `/engine/figures/${id}-small.webp`, alt: '', loading: 'lazy' }), h('span', {}, f.label))), ownTiles((id) => s[key] === id, (x, id) => setPlay(x, { [key]: id })))), two = PLAYS[s.play].two;
  return h('div', {}, choose('What happens', options(PLAYS), s.play, (v) => change((x) => setPlay(x, { play: v }))), h('p', { className: 'small quiet' }, `${PLAYS[s.play].about[0].toUpperCase()}${PLAYS[s.play].about.slice(1)}.`), cast('lead', two ? 'First puppet' : 'Puppet'), two && cast('other', s.play === 'attack' ? 'Second puppet, which strikes' : 'Second puppet'),
    h('div', { className: 'pair', style: 'margin-top:16px' }, choose('Behind them', options(LAND), s.behind ?? 'hills', (v) => change((x) => { x.behind = v; }), false), choose('The lamp', options(LAMPS), s.lamp ?? 'amber', (v) => change((x) => { x.lamp = v; }), false)));
}
/** Somebody to stand in the scene, or nobody. */
function people(s, change) {
  const tile = (id, label) => h('button', { 'aria-pressed': String((s.who ?? null) === id), onclick: () => change((x) => setWho(x, id)) }, id ? h('img', { src: `/engine/figures/${id}-small.webp`, alt: '', loading: 'lazy' }) : h('div', { className: 'nobody' }), h('span', {}, label)), from = FIGURES[s.who]?.from;
  return h('div', { style: 'margin-top:16px' }, h('h3', {}, 'Someone in the scene'), [false, true].map((beast) => [beast && h('h3', { style: 'margin-top:14px' }, 'Creatures'), h('div', { className: 'pics places people' }, !beast && tile(null, 'No one'), Object.entries(FIGURES).filter(([, f]) => Boolean(f.beast) === beast).map(([id, f]) => tile(id, f.label)))]), h('h3', { style: 'margin-top:14px' }, 'Your own'), h('div', { className: 'pics places people' }, ownTiles((id) => s.who === id, (x, id) => setWho(x, id))),
    s.who && h('div', { className: 'pair' }, choose('Where', Object.entries(STANDS).map(([id, [label]]) => ({ id, label })), s.stand ?? 'right', (v) => change((x) => { x.stand = v; }), false), choose('How near', options(NEARNESS), s.near ?? 'middle', (v) => change((x) => { x.near = v; }), false)),
    s.who && choose('How they arrive', options(ENTRANCES).map((x) => ({ ...x, off: x.id === 'eyes' && figureOf(s.who).blind })), s.arrive ?? 'still', (v) => change((x) => { if (v === 'still') delete x.arrive; else x.arrive = v; })),
    from && h('p', { className: 'small quiet', style: 'margin-top:8px' }, `From "${from[0]}" by ${from[1]}, ${from[2]}. No credit is needed.`));
}
function pictures(label, value, pick, none) {
  const me = sceneNow().id, put = (p) => edit((b) => pick(b.scenes.find((x) => x.id === me), p), [me]), on = (p) => Array.isArray(value) ? value.includes(p) : value === p, file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true, onchange: act(async () => { const f = file.files[0]; if (!f) return; const r = await api('picture', f, f.type || 'application/octet-stream'); S.view.pictures = r.pictures; await put(r.picture); }) });
  return h('div', { style: 'margin-top:16px' }, h('h3', {}, label), h('div', { className: 'pics' }, none && h('button', { 'aria-pressed': String(!value), onclick: () => put(null) }, 'None'), S.view.pictures.map((p, n) => h('button', { 'aria-pressed': String(on(p)), 'aria-label': `Picture ${n + 1}`, onclick: () => put(p) }, h('img', { src: `/project/${p}`, alt: '', loading: 'lazy' })))), h('button', { onclick: () => file.click() }, 'Add a picture from this computer'), file, h('p', { className: 'small quiet', style: 'margin-top:8px' }, 'Check what a picture gives away, not just the words. A picture you add yourself hasn\'t been through the spoiler filter.'));
}
/** Click the picture to place lamps that flicker, and can go out. */
function lamps(s, mine) {
  const me = s.id, list = s.lights ?? [], img = h('img', { src: `/project/${s.image}`, alt: 'Click where a lamp should be', draggable: false }), box = h('div', { className: 'lamps', onclick: (e) => { if (e.target !== img || list.length >= 16) return; const r = img.getBoundingClientRect(), k = img.naturalWidth / r.width; edit((b) => { (mine(b).lights ??= []).push({ x: Math.round((e.clientX - r.left) * k), y: Math.round((e.clientY - r.top) * k), radius: Math.round(img.naturalWidth * .07) }); outs(mine(b)); }, [me]); } }, img), out = list.some((l) => l.outAt != null);
  const outs = (x, on = out) => (x.lights ?? []).forEach((l, i, a) => { if (on) l.outAt = +(1 + (x.seconds - 2.2) * (i + 1) / (a.length + .5)).toFixed(1); else delete l.outAt; });
  const place = () => box.append(...list.map((l, i) => h('button', { 'aria-label': `Remove lamp ${i + 1}`, title: 'Remove this lamp', style: `left:${l.x / img.naturalWidth * 100}%;top:${l.y / img.naturalHeight * 100}%`, onclick: () => edit((b) => { const x = mine(b); x.lights.splice(i, 1); if (!x.lights.length) delete x.lights; else outs(x); }, [me]) }, '×'))); img.addEventListener('load', place, { once: true });
  return h('details', { open: list.length > 0 }, h('summary', {}, 'Lamps and candles'), h('p', { className: 'small quiet' }, 'Click each flame in the picture and it will flicker. The light then comes only from the lamps you place. Click a marker to remove it.'), box, list.length > 0 && h('label', { className: 'check', style: 'margin-top:12px' }, h('input', { type: 'checkbox', checked: out, onchange: (e) => { const on = e.target.checked; edit((b) => outs(mine(b), on), [me]); } }), 'They go out one by one'));
}

// ------------------------------------------------------------------- voices
let mic; function recorder(scene, line) {
  const c = B().scenes.find((s) => s.id === scene).captions[line], q = `voice?scene=${encodeURIComponent(scene)}&line=${line}`, own = c.voice && !/^voice\/auto-/.test(c.voice), after = (r) => { adopt(r); S.approved = false; paint(); return fresh(); };
  const file = h('input', { type: 'file', accept: 'audio/*', hidden: true, onchange: act(async () => { const f = file.files[0]; if (f) { await settle(); await after(await api(q, f, f.type || 'application/octet-stream')); } }) });
  const rec = h('button', { onclick: act(async () => {
    if (mic) return mic.stop(); await settle(); let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { throw new Error('The browser can\'t use a microphone. Allow it when asked, or add a recording from your phone.'); }
    const parts = [], m = mic = new MediaRecorder(stream), kind = m.mimeType.split(';')[0] || 'audio/webm'; m.ondataavailable = (e) => parts.push(e.data); m.onstop = async () => { mic = null; stream.getTracks().forEach((t) => t.stop()); try { await after(await api(q, new Blob(parts, { type: kind }), kind)); say('Recorded.'); } catch (e) { rec.textContent = 'Record'; say(e.message, true); } }; m.start(); rec.textContent = '■ Stop'; rec.className = 'main';
  }) }, own ? 'Record again' : 'Record');
  return h('span', { className: 'row' }, rec, h('button', { onclick: () => file.click() }, 'Use a file'), file, c.voice && h('button', { onclick: () => { silence(); tune = new Audio(`/project/${c.voice}`); tune.play().catch(() => {}); } }, 'Listen'), own && h('button', { onclick: act(async () => { await settle(); await after(await api(q, {})); }) }, 'Delete recording'), own && c.recorded && c.recorded !== c.text && h('span', { className: 'small bad' }, 'The words have changed since you recorded this.'));
}
function voiceBar() {
  if (!desk.voice) return; const v = B().voice, V = S.start.voices.find((x) => x.id === v), left = S.view.speak; if (!V || !VOICES[v]?.spec) return desk.voice.replaceChildren(v === 'record' ? h('p', { className: 'small quiet', style: 'margin:12px 0 0' }, 'Each line has a Record button under Words. Slow and flat sounds more mysterious than lively.') : '');
  const busy = S.job?.state === 'running'; fill(desk.voice, h('div', { className: 'row', style: 'margin-top:12px' }, h('button', { onclick: () => { player.stop(); speakSample(B().voice); } }, 'Hear this voice'), !S.start.narrator ? [h('span', { className: 'grow small' }, 'The computer voice needs a one-time download of about 420 MB. It then runs on this computer, without the internet.'), h('button', { className: 'main', disabled: busy, onclick: act(async () => { await job(await api('install', {})); S.start = await api('start'); voiceBar(); }) }, 'Set up the voice')] : left ? [h('span', { className: 'grow small' }, `${left} line${left > 1 ? 's have' : ' has'} not been read out yet.`), h('button', { className: 'main', disabled: busy, onclick: act(async () => { await settle(); await job(await api('speak', {})); adopt(await api('project')); go('scenes'); }) }, 'Read the lines')] : h('span', { className: 'small good' }, 'Every line has a voice. Your own recordings are never replaced.')), busy && progress());
}
/** How far along a job is, with a die that rolls until it's done. */
const progress = (big) => h('div', { className: big ? 'job big' : 'job' }, die(big ? 190 : 56), h('div', {}, big && h('h2', {}, 'Making your trailer'), h('p', { className: big ? 'quiet' : 'small', 'aria-live': 'polite' }, S.job?.text ?? ''), h('div', { className: 'meter', style: `--at:${S.job?.percent ?? 0}%` }, h('progress', { max: 100, value: S.job?.percent ?? 0 })), h('button', { onclick: act(() => api('stop', {})) }, 'Stop')));
/** Follow a long job until it ends. */
async function job(j, begun) {
  S.job = j; const show = () => { const box = document.querySelector('.job'); if (box) { box.querySelector('p').textContent = `${S.job.text} · ${S.job.percent}%`; box.querySelector('progress').value = S.job.percent; box.querySelector('.meter').style.setProperty('--at', `${S.job.percent}%`); } }; if (S.step === 'scenes') voiceBar(); if (S.step === 'make') making(); begun?.();
  while (S.job.state === 'running') { await new Promise((r) => setTimeout(r, 700)); S.job = await api('job'); show(); } if (S.job.state === 'failed') throw new Error(S.job.text); if (S.job.state === 'stopped') throw new Error('Stopped. Nothing was lost.');
}

// ------------------------------------------------------------------ 4. make
let makeBox;
function makePage() {
  const v = S.view, all = v.board.scenes.flatMap((s) => s.effect === 'title' ? [[s.title, s.subtitle, s.date].filter(Boolean).join(' / ')] : [...(s.captions ?? [])].sort((a, b) => isLabel(b) - isLabel(a)).map((c) => c.text.replace(/\n/g, ' '))), show = (name, title) => { const box = h('details', { ontoggle: act(async () => { if (box.open && !box.querySelector('pre')) box.append(h('pre', {}, (await api(name)).text)); }) }, h('summary', {}, title)); return box; };
  makeBox = h('section', { className: 'panel fine' }); making();
  return [h('div', { className: 'halves' }, h('section', { className: 'panel' }, h('h2', {}, 'Check it for spoilers'), h('p', { className: 'quiet' }, 'These are all the words your players will see.'), h('ol', { className: 'script' }, all.map((t) => h('li', {}, t))), show('source', 'Everything the draft was allowed to know'), show('held', 'What was held back from your note (contains spoilers)')), h('div', {}, makeBox, h('section', { className: 'panel' }, keepLook())))];
}
function making() {
  if (S.step !== 'make') return; const v = S.view, busy = S.job?.state === 'running', kind = S.job?.kind, needVoice = v.speak > 0;
  const go1 = h('button', { className: 'main', disabled: !S.approved || busy || v.errors.length > 0 || !S.start.ffmpeg, onclick: act(async () => { try { await job(await api('render', { rev: S.view.rev })); S.landed = true; } finally { S.view = await api('project'); making(); } }) }, v.video ? 'Make it again' : 'Make the trailer');
  const best = v.board.quality === 'best', quality = choose('Quality', [{ id: '', label: 'Standard', about: '1080p, 30 frames a second. The quickest, and right for Discord and phones.' }, { id: 'best', label: 'Best', about: '1440p, 60 frames a second. Sharper and smoother, for a big screen or YouTube. It takes about four times as long, and the file is about four times bigger.' }], v.board.quality ?? '', act(async (x) => { const read = S.approved; adopt(await api('look', { quality: x || null })); S.approved = read; making(); })); if (busy) quality.querySelector('select').disabled = true;
  if (busy && kind === 'render') { fill(makeBox, stars(), progress(true)); return; }
  const pleased = v.video && !v.video.stale, roll = S.landed; S.landed = false;
  fill(makeBox, stars(), pleased ? h('div', { className: 'pleased', role: 'status' }, die(88, 20, roll), h('div', {}, h('h2', {}, 'Your patron is pleased'), h('p', { className: 'quiet' }, 'Your trailer is ready.'))) : h('h2', {}, 'Make the trailer'), ...v.errors.map((e) => h('p', { className: 'bad' }, `Fix: ${e}`)), !S.start.ffmpeg && h('p', { className: 'bad' }, 'Install FFmpeg first, from ffmpeg.org/download.html.'), needVoice && h('p', {}, `${v.speak} lines have no voice yet. Go back to the scenes and press "Read the lines", or carry on without them.`),
    v.flashing && h('div', { className: 'link-line' }, h('p', { className: 'small', style: 'margin:0 0 8px' }, 'This trailer has flashing light, which can trigger seizures in people with photosensitive epilepsy. Warn your players before they watch, or make the flashes slow and soft.'), h('button', { disabled: busy, onclick: act(async () => { await look({ calm: true }); go('make'); }) }, 'Reduce flashing')),
    h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: S.approved, disabled: busy, onchange: (e) => { S.approved = e.target.checked; making(); } }), h('span', {}, 'I\'ve read the words and looked at the pictures, and nothing here spoils the story.')),
    quality, h('div', { className: 'row', style: 'margin-top:16px' }, go1, h('span', { className: 'quiet small' }, `${minutes(v.seconds)} long. ${best ? 'You can leave it running and come back.' : 'The first time takes a few minutes; later changes are quicker.'}`)), ...(S.job?.kind === 'render' && !busy ? S.job.notes ?? [] : []).map((t) => h('p', { className: 'small' }, `Check: ${t}`)),
    v.video && !busy && h('div', { style: 'margin-top:20px' }, v.video.stale && h('p', { className: 'bad' }, 'You have changed the trailer since this video was made.'), h('video', { controls: true, src: `/trailer.mp4?at=${v.video.made}` }), h('div', { className: 'row' }, h('a', { href: '/trailer.mp4?save', download: 'trailer.mp4' }, h('button', { className: 'main', tabIndex: -1 }, 'Save the video')), h('button', { onclick: act(() => api('reveal', {})) }, 'Show in folder'), !v.video.stale && h('button', { onclick: () => go('share') }, 'Discord, phones and poster →'))), h('p', { className: 'small quiet', style: 'margin:16px 0 0' }, 'Share only the video. The other files in that folder contain spoilers.'));
}
window.addEventListener('beforeunload', (e) => { if (saving || S.writing?.dirty() || S.job?.state === 'running') e.preventDefault(); });
const alive = new EventSource('/api/alive'); // tells the program that its window is still open
let queue = Promise.resolve(); alive.addEventListener('changed', (e) => { queue = queue.then(() => changed(JSON.parse(e.data))).catch((x) => say(x.message, true)); });
main.append(loading('Opening…'));
try { S.start = await api('start'); S.job = await api('job'); go('home'); } catch (e) { main.replaceChildren(h('p', { className: 'bad' }, e.message)); }
