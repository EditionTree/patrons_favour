// For people whose AI can't connect: a prompt to copy into any chatbot, and a way to use the answer they paste back.
// The prompt holds what a connected AI could read, and the answer can do only what a connected AI could do, through the same checks.
import { answer, hush, NotAllowed, RULES, TOOLS } from './ai.mjs';
import { READY } from './ready.js';
import { guard } from './withheld.mjs';

const DRAW = 'draw_effect', CAN = ['change_scene', 'add_scene', 'move_scene', 'remove_scene', 'change_style', DRAW, 'remove_effect'], MOST = 30, END = '(End of the prompt from Patron\'s Favour.)';

/** What a value may be, in few words. Written from the same description the checks use, so the two always agree. */
function says(s) {
  const about = s.description ?? '', listed = s.enum?.every((x) => new RegExp(`\\b${x}\\b`).test(about));
  const kind = s.enum ? listed ? '' : `one of ${s.enum.join(', ')}` : s.type === 'array' ? `list of ${s.minItems === s.maxItems ? s.maxItems : `${s.minItems ?? 0} to ${s.maxItems}`}${s.items.type === 'object' ? '' : `, each ${says(s.items) || s.items.type}`}` : s.type === 'object' ? 'object' : s.type === 'string' ? s.maxLength ? `text, at most ${s.maxLength} letters` : 'text' : `${s.type === 'integer' ? 'whole number' : 'number'} from ${s.minimum} to ${s.maximum}`;
  return [kind, about].filter(Boolean).join('. ').replace(/, from read_trailer/g, '').replace(/listed by read_trailer/g, 'listed under The trailer').replace(/from read_trailer/g, 'from The trailer');
}
function fields(s, depth = 0, skip = []) {
  return Object.entries(s.properties).filter(([k]) => !skip.includes(k)).flatMap(([k, v]) => [`${'  '.repeat(depth)}- "${k}"${s.required?.includes(k) ? ' (needed)' : ''}: ${says(v)}`, ...(v.type === 'object' ? fields(v, depth + 1) : v.items?.type === 'object' ? fields(v.items, depth + 1) : [])]);
}
const NEW_ID = '- "new_id": a short name you make up for this scene, so a later change in the same list can use it as "scene" or "after"';

/** The prompt. ask is what the GM wants, and draw is whether to explain how to draw new effects, which makes it much longer. */
export async function promptFor(on, { ask = '', draw = false } = {}) {
  const want = String(ask).replace(/\s+/g, ' ').trim().slice(0, 1500); if (want && guard(on.root())(want)) throw new NotAllowed('What you typed names something you marked secret, so nothing was copied. Take the name out first.');
  const read = async (name) => (await answer(name, {}, on)).content[0].text, trailer = await read('read_trailer'), notes = await read('read_notes');
  const tools = CAN.map((n) => TOOLS.find((t) => t.name === n)).map((t) => `### ${t.name}\n${t.description}${t.name === DRAW && !draw ? ' Here, use only the ready-made ones.' : ''}\n${[...fields(t.inputSchema, 0, t.name === DRAW && !draw ? ['layers', 'name'] : []), ...(t.name === 'add_scene' ? [NEW_ID] : [])].join('\n')}`);
  return `You are helping a tabletop game master (GM) with a short trailer that they will show to their players. They made it in an app called Patron's Favour. You can't see or open the app. Everything you need is in this message. If I sent you an earlier copy, this one replaces it.

## What I want
${want || 'Read the trailer and suggest how to make it stronger. Then make the changes you think matter most.'}

## Rules
${RULES}
- If you need to ask me something first, just ask, and leave out the code block. Otherwise answer in two parts: one or two plain sentences on what you changed and why, then the changes in one code block.${draw ? '\n- You can\'t see how a drawing turns out. Keep it simple, and tell me what to look for so I can describe it back to you.' : ''}

## How to write the changes
One code block, holding only JSON, with at most ${MOST} changes in the order to make them. Each has "do", the name of a change from the list below, and "what", a few plain words for me. For example:

\`\`\`json
{ "changes": [
  { "do": "change_scene", "scene": "the-scene-id", "what": "Shortened the opening line", "words": ["The bell rings at midnight."] },
  { "do": "change_style", "what": "Made it more ominous", "mood": "dread" }
] }
\`\`\`

Include only what should change. Use only the names, ids and settings given here, because the app refuses anything else.

## Changes you can make
${tools.join('\n\n')}
${draw ? `\n## An example of a drawing\nThis is the "layers" of the ready-made rune:\n${JSON.stringify(READY.rune.layers)}\n` : ''}
## The trailer
${trailer}

## The words and facts I chose to share
This is all you may draw on.

${notes}

${END}`;
}

/** Read JSON the way chatbots and copying leave it: curly quotes, line breaks inside a string, a comma too many. Starts at i and stops where the first { or [ closes. Returns null if it never does. */
function lenient(t, i) {
  let out = '', depth = 0; const next = (k) => { while (/\s/.test(t[k] ?? '')) k++; return t[k]; };
  for (; i < t.length; i++) {
    const c = t[i];
    if (/["“”„]/.test(c)) {
      const curly = c !== '"'; let s = '';
      for (i++; ; i++) {
        const d = t[i]; if (d === undefined) return null;
        if (d === '\\') { const e = t[++i]; if (e === undefined) return null; s += /["\\/bfnrtu]/.test(e) ? `\\${e}` : e; }
        else if (curly ? /["”“]/.test(d) && /[,:}\]]/.test(next(i + 1) ?? '') : d === '"') break;
        else s += d === '"' ? '\\"' : d === '\n' ? '\\n' : d < ' ' ? ' ' : d;
      }
      out += `"${s}"`;
    } else if (c === ',') { if (!/[}\]]/.test(next(i + 1) ?? '')) out += c; } else if (/\s/.test(c)) out += ' ';
    else { out += c; if (/[{[]/.test(c)) depth++; else if (/[}\]]/.test(c) && --depth === 0) return { json: out, end: i }; }
  }
  return null;
}
/** The list of changes in a chatbot's answer. */
export function changesIn(pasted) {
  let t = String(pasted ?? '').slice(0, 400000); if (!t.trim()) throw new NotAllowed('Paste the chatbot\'s answer into the box first.');
  // Someone may paste the whole conversation, with the prompt and its example in it.
  const at = t.lastIndexOf(END); if (at >= 0) { t = t.slice(at + END.length); if (!t.trim()) throw new NotAllowed('That\'s the prompt itself. Paste it into your chatbot, then bring back its answer.'); }
  const found = []; let cut = false, past = 0; for (const m of t.matchAll(/[{]\s*["“”„]changes["“”„]\s*:/g)) { if (m.index < past) continue; const r = lenient(t, m.index); if (!r) { cut = true; break; } past = r.end; try { found.push(JSON.parse(r.json).changes); } catch { found.push(null); } if (found.length > 1) break; }
  if (cut) throw new NotAllowed('The answer stops partway through. Copy all of it, or ask the chatbot for fewer changes at a time.'); if (!found.length) throw new NotAllowed('There are no changes in that. If the chatbot asked you something, answer it there and paste its next answer. Otherwise ask it for the changes in one code block.');
  if (found.length > 1) throw new NotAllowed('There is more than one set of changes in that. Paste only the latest answer.'); if (!Array.isArray(found[0])) throw new NotAllowed('The changes aren\'t written in a way the app can read. Ask the chatbot to send the code block again, as plain JSON.');
  if (!found[0].length) throw new NotAllowed('The chatbot sent an empty list of changes.'); if (found[0].length > MOST) throw new NotAllowed(`That's too many changes at once. Ask the chatbot for at most ${MOST}.`); return found[0];
}
/** Make the changes in a pasted answer, one at a time. One that can't be used doesn't stop the others. */
export async function useAnswer(on, pasted) {
  const list = changesIn(pasted); on.idle(); const done = [], refused = [], ids = new Map();
  for (const [i, c] of list.entries()) {
    let what = `Change ${i + 1}`; try {
      if (!c || typeof c !== 'object' || Array.isArray(c)) throw new NotAllowed('It must be a set of named values.'); const { do: name, new_id: mine, ...input } = c;
      if (typeof c.what === 'string' && c.what.trim()) what = c.what.trim().slice(0, 120); if (!CAN.includes(name)) throw new NotAllowed(`"do" must be one of: ${CAN.join(', ')}.`); if (what.startsWith(`Change ${i + 1}`) && !c.what) what = TOOLS.find((t) => t.name === name).title; input.what = what;
      for (const k of ['scene', 'after']) if (ids.has(input[k])) input[k] = ids.get(input[k]);
      const r = JSON.parse(await answer(name, input, on).then((x) => x.content[0].text.replace(/^Nothing changed.*/, '{}'))); if (typeof mine === 'string' && r.scene) ids.set(mine, r.scene.id); if (r.change) done.push({ id: r.change, what });
    } catch (e) { if (!on.expected(e)) throw e; refused.push({ what, why: e.message }); }
  }
  return { done, refused, reply: refused.length ? `${done.length ? 'The other changes are in, but the app couldn\'t use these' : 'The app couldn\'t use these changes'}:\n\n${refused.map((r, i) => `${i + 1}. ${r.what}: ${hush(r.why)}`).join('\n')}\n\nPlease correct only these, and send them in one code block in the same format.` : undefined };
}
