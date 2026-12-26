// Connect your AI: adding Patron's Favour to Claude Desktop, and seeing that it worked.
import { act, api, fill, h, say } from './ui.js';

/** What the GM's AI sees, said the same way wherever they are asked. */
export const sees = () => [h('p', { className: 'small' }, h('b', {}, 'What it will see: '), 'the words and pictures in that trailer, and the text you chose for players. These go to the company that makes your AI. It can\'t see your vault, a locked note, or what was held back.'), h('p', { className: 'small quiet' }, 'If your AI can also open your vault another way, such as through an Obsidian plugin, it may already know your secrets. Check its words before you share the trailer.')];
let timer;
/** Keep a line up to date with whether an AI app is connected, for as long as it is on the page. */
export function linkLine(off, seen = () => {}) {
  const p = h('p', { className: 'link-line', role: 'status' }); let was;
  const look = async () => { const l = await api('link').catch(() => null); if (!l || was === (l.client ?? '')) return; was = l.client ?? ''; p.classList.toggle('good', Boolean(was)); p.textContent = was ? `✓ ${was} is connected.` : off; seen(Boolean(was)); };
  clearInterval(timer); look(); timer = setInterval(() => p.isConnected ? look() : clearInterval(timer), 2000); return p;
}
export function connectPage({ make }) {
  let info; const add = (show) => act(async () => { await api('extension', { show }); say(show ? 'The file is selected in the folder that just opened.' : 'Claude should open and ask you to install it.'); });
  const after = h('section', { className: 'panel' }, h('h2', {}, 'Use it'), h('ol', { className: 'next' },
    h('li', {}, 'Open a trailer here. Under the preview, press ', h('b', {}, 'Let my AI help'), '. You do this for each trailer, so nothing is shared until you say so.'),
    h('li', {}, 'In Claude, start a new chat and ask for what you want. For example:', h('ul', {}, h('li', {}, '“Look at my trailer in Patron\'s Favour. What would make it more tense?”'), h('li', {}, '“Cut the third scene to one short line.”'), h('li', {}, '“Add a scene after that with eyes opening under a bed.”'), h('li', {}, '“Draw claw marks burning through a door in the last scene.”'))),
    h('li', {}, 'Claude may ask before it uses each tool. Changes appear in your preview straight away, each with its own Undo.')), h('div', { className: 'row' }, h('button', { onclick: make }, 'Go to my trailers')));
  const code = h('pre', {}), other = h('details', { ontoggle: act(async () => { if (!other.open || info) return; info = JSON.stringify((await api('link')).settings, null, 2); code.textContent = info; }) }, h('summary', {}, 'Another AI app, or Claude didn\'t open'),
    h('p', { className: 'small' }, h('b', {}, 'If Claude didn\'t open: '), 'in Claude Desktop, go to Settings, then Extensions. If there\'s no Extensions, choose Desktop app, then Manage next to Extensions. Press ', h('b', {}, 'Show the file'), ' below and drag it onto that page.'), h('button', { onclick: add(true) }, 'Show the file'),
    h('p', { className: 'small', style: 'margin-top:16px' }, h('b', {}, 'Another app that supports MCP, '), 'such as LM Studio: add these settings to it. Small AI models that run on your own computer may use it badly. Close that app before you update Patron\'s Favour.'), code, h('button', { onclick: act(async () => { await navigator.clipboard.writeText(info); say('Copied.'); }) }, 'Copy the settings'));
  after.append(h('h2', { style: 'margin-top:26px' }, 'No Claude Desktop?'), h('p', {}, 'You can use ChatGPT, Gemini or any other chatbot by copy and paste. On the Scenes page of a trailer, open ', h('b', {}, 'Use ChatGPT, Gemini or another chatbot'), '. It gives you a prompt to copy, and a box for the answer.'));
  const page = h('div', { className: 'halves' }, h('section', { className: 'panel fine' }, h('h2', {}, 'Connect your AI'), h('p', {}, 'Claude can help with a trailer while you watch: tighten words, reorder scenes, and add props and sounds. It\'s optional, and everything here works without it.'),
    h('ol', { className: 'next' }, h('li', {}, 'You need Claude Desktop, signed in. Get it from ', h('a', { href: 'https://claude.com/download', target: '_blank', rel: 'noreferrer', style: 'color:var(--gold)' }, 'claude.com/download'), '.'), h('li', {}, 'Press ', h('b', {}, 'Add to Claude'), '. Claude opens and shows what it\'s adding. Press Install there.'), h('li', {}, 'Come back here. This page says when Claude has connected.')),
    h('div', { className: 'row' }, h('button', { className: 'main', onclick: add(false) }, 'Add to Claude')), linkLine('Not connected yet.'), ...sees(), other), after);
  return [page];
}
