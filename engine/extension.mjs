// Makes the file that adds Patron's Favour to Claude Desktop: a .mcpb, which is a zip with a manifest.
// It only points at this copy of the program, so an update never needs a new one. It's made on, and only works on, this computer.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { TOOLS } from './ai.mjs';

const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = (b) => { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** A plain zip, with nothing squeezed. files is a list of [name, contents]. */
export function zip(files) {
  const body = [], index = []; let at = 0;
  for (const [name, data] of files) {
    const n = Buffer.from(name), d = Buffer.from(data), h = Buffer.alloc(30), c = Buffer.alloc(46), sum = crc(d);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0x21, 12); h.writeUInt32LE(sum, 14); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(at, 42); body.push(h, n, d); index.push(c, n); at += 30 + n.length + d.length;
  }
  const dir = Buffer.concat(index), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16); return Buffer.concat([...body, dir, end]);
}
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
/** Write the file into the program's own folder, and return where it is. */
export function extension(data) {
  const { version, description, license } = JSON.parse(fs.readFileSync(here('../package.json'), 'utf8')), to = path.join(data, 'Patrons Favour.mcpb');
  const manifest = {
    manifest_version: '0.3', name: 'patrons-favour', display_name: 'Patron\'s Favour', version, description: 'Lets Claude help with the trailer that is open in Patron\'s Favour.',
    long_description: `${description}\n\nClaude sees a trailer only after you press "Let my AI help" in Patron's Favour, and only what you chose for that trailer. It can't open your vault. You can undo each change it makes.`,
    author: { name: 'Patron\'s Favour' }, icon: 'icon.png', license, server: { type: 'node', entry_point: 'server/index.js', mcp_config: { command: 'node', args: ['${__dirname}/server/index.js'], env: {} } },
    tools: TOOLS.map((t) => ({ name: t.name, description: t.description })), compatibility: { platforms: [process.platform] },
  };
  const start = `// Starts the connector that came with Patron's Favour on this computer.\nimport(${JSON.stringify(pathToFileURL(here('./connect.mjs')).href)}).then((m) => m.connect({ data: ${JSON.stringify(data)} })).then(() => process.exit(0), (e) => { console.error("Patron's Favour isn't where it was. Open it, go to Connect your AI, and add it to Claude again. " + e.message); process.exit(1); });\n`;
  fs.mkdirSync(data, { recursive: true }); fs.writeFileSync(to, zip([['manifest.json', JSON.stringify(manifest, null, 2)], ['server/index.js', start], ['icon.png', fs.readFileSync(here('./studio/icon.png'))]])); return to;
}
/** What any other AI app that supports MCP needs to know. */
export const settings = (data) => ({ mcpServers: { 'patrons-favour': { command: process.execPath, args: [here('./cli.mjs'), 'connect'], env: { DM_DATA: data } } } });
