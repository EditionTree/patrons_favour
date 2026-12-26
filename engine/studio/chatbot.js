// Using a chatbot that can't connect: copy a prompt into it, then paste its answer back.
import { act, api, fill, h, say } from './ui.js';

/** state keeps what was typed while the page is redrawn. use(text) makes the changes, and shown() redraws the page. */
export function chatbotPanel({ state: c, settle, use, shown }) {
  const result = h('div', { role: 'status' }), whole = h('details', { hidden: !c.prompt }, h('summary', {}, 'Read the prompt'), h('textarea', { readOnly: true, rows: 10, value: c.prompt ?? '', 'aria-label': 'The prompt' }));
  const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); say(done); } catch { whole.hidden = false; whole.open = true; say('Your browser didn\'t allow copying. Copy it from the box instead.', true); } };
  const report = () => { const r = c.result; fill(result, r && [r.done.length > 0 && h('p', { className: 'good small' }, `✓ ${r.done.length === 1 ? '1 change is' : `${r.done.length} changes are`} in. Undo takes ${r.done.length === 1 ? 'it' : 'them all'} back, or use the list below.`), !r.done.length && !r.refused.length && h('p', { className: 'small' }, 'Nothing changed, because the trailer was already like that.'),
    r.refused.length > 0 && [h('p', { className: 'small' }, r.refused.length === 1 ? 'One change couldn\'t be used:' : `${r.refused.length} changes couldn't be used:`), h('ul', { className: 'small' }, r.refused.map((x) => h('li', {}, h('b', {}, `${x.what}: `), x.why))), h('button', { onclick: act(() => copy(r.reply, 'Copied. Paste it into the same chat.')) }, 'Copy this to send back')]]); };
  const box = h('textarea', { rows: 3, value: c.answer ?? '', placeholder: 'Paste the whole answer', oninput: (e) => { c.answer = e.target.value; } }); report();
  return h('details', { className: 'chatbot', open: Boolean(c.open), ontoggle: (e) => { c.open = e.target.open; } }, h('summary', {}, 'Use ChatGPT, Gemini or another chatbot'),
    h('p', { className: 'small quiet' }, 'Any chatbot will do, free ones included. You carry the messages between them. The prompt holds this trailer\'s words and the text you chose for players, and goes to the company that makes the chatbot. It holds nothing from your vault that you kept back.'),
    h('label', {}, h('span', {}, '1. What would you like help with?'), h('textarea', { rows: 2, maxLength: 1500, value: c.ask ?? '', placeholder: 'For example: make the ending more tense, and cut anything wordy', oninput: (e) => { c.ask = e.target.value; } })),
    h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: Boolean(c.draw), onchange: (e) => { c.draw = e.target.checked; } }), h('span', {}, 'Let it draw new effects. This makes the prompt longer.')),
    h('div', { className: 'row' }, h('button', { onclick: act(async () => { await settle(); const { text } = await api('prompt', { ask: c.ask ?? '', draw: Boolean(c.draw) }); c.prompt = text; c.result = null; report(); whole.hidden = false; whole.querySelector('textarea').value = text; await copy(text, 'Copied. Paste it into your chatbot.'); }) }, 'Copy the prompt')), whole,
    h('label', { style: 'margin-top:14px' }, h('span', {}, '2. Paste the chatbot\'s answer here'), box),
    h('div', { className: 'row' }, h('button', { onclick: act(async () => { const r = await use(c.answer ?? ''); c.result = r; say(''); if (r.done.length) { c.answer = ''; await shown(); } else report(); }) }, 'Use this answer')), result);
}
