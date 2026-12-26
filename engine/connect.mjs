// The connector: lets the GM's own AI app, such as Claude Desktop, work on the trailer that is open in Patron's Favour.
// The AI app starts this and talks to it in MCP, one JSON message a line. It passes each request to the app that is open on this computer, and has no abilities of its own.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { ABOUT, TOOLS } from './ai.mjs';

/** Where the program keeps its own files. */
export const dataFolder = ({ env, platform } = process) => env.DM_DATA || (platform === 'win32' && env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Patrons Favour') : path.join(os.homedir(), '.patrons-favour'));
/** Says where the open app is, and holds a key that opens nothing but the AI's own tools, and those only for a trailer the GM is sharing. The app makes it and removes it. */
export const pass = (data) => path.join(data, 'ai.json');
const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'], SHUT = 'Patron\'s Favour isn\'t sharing a trailer. Ask the GM to open Patron\'s Favour, open their trailer, and press "Let my AI help" on the Scenes page. Then try again.';

function ask(data, name, input) {
  return new Promise((ok, bad) => {
    let to; try { to = JSON.parse(fs.readFileSync(pass(data), 'utf8')); } catch { return bad(new Error(SHUT)); }
    const { hostname, port } = new URL(to.url); if (hostname !== '127.0.0.1') return bad(new Error(SHUT));
    const q = http.request({ host: '127.0.0.1', port, path: '/ai', method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${to.key}` }, timeout: 90000 }, (r) => {
      const parts = []; r.on('data', (d) => parts.push(d)); r.on('error', bad); r.on('end', () => { try { const d = JSON.parse(Buffer.concat(parts)); if (r.statusCode === 200) ok(d); else bad(new Error(r.statusCode === 403 ? SHUT : d.error)); } catch { bad(new Error(SHUT)); } });
    });
    q.on('timeout', () => q.destroy(new Error('Patron\'s Favour took too long to answer. Try again.'))); q.on('error', (e) => bad(e.code ? new Error(SHUT) : e)); q.end(JSON.stringify({ name, input }));
  });
}
/** Answer MCP messages until the AI app closes the connection. */
export async function connect({ data = dataFolder(), input = process.stdin, output = process.stdout, every = 5000 } = {}) {
  const send = (m) => output.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`), { version } = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8')), busy = new Set();
  // Now and then, tell the app this is here, so its page can say that the AI is connected.
  let client = '', timer; const hello = () => ask(data, 'hello', { client }).catch(() => {});
  const METHODS = {
    initialize: (p) => { client = String(p?.clientInfo?.name ?? ''); clearInterval(timer); timer = setInterval(hello, every); timer.unref?.(); hello(); return { protocolVersion: VERSIONS.includes(p?.protocolVersion) ? p.protocolVersion : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: 'patrons-favour', title: 'Patron\'s Favour', version }, instructions: ABOUT }; },
    ping: () => ({}), 'tools/list': () => ({ tools: TOOLS }),
    // A refusal goes back as an answer the AI can read, so it can put things right or tell the GM.
    'tools/call': async (p) => { try { return await ask(data, String(p?.name), p?.arguments); } catch (e) { return { content: [{ type: 'text', text: e.message }], isError: true }; } },
  };
  const take = async (line) => {
    let m; try { m = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: 'That wasn\'t JSON.' } }); }
    if (!m || typeof m !== 'object' || Array.isArray(m) || m.jsonrpc !== '2.0') return send({ id: null, error: { code: -32600, message: 'That wasn\'t a request.' } });
    if (m.id === undefined || m.method === undefined) return; // a notice, or an answer to nothing we asked
    if (!Object.hasOwn(METHODS, m.method)) return send({ id: m.id, error: { code: -32601, message: 'There is no such method.' } }); send({ id: m.id, result: await METHODS[m.method](m.params) });
  };
  for await (const line of readline.createInterface({ input, crlfDelay: Infinity })) if (line.trim()) { const p = take(line).finally(() => busy.delete(p)); busy.add(p); } clearInterval(timer); await Promise.all(busy);
}
