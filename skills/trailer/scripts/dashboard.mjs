// The campaign dashboard: an Obsidian canvas whose panels are live lists of the vault's own notes.
// Uses Obsidian's built-in Canvas and Bases, so nothing has to be installed or refreshed.
import path from 'node:path';

export const CANVAS = 'Campaign Dashboard.canvas';
const COLUMN = { note: 'file.name' };
/** One Bases file: every note of a type, wherever it is kept. */
function base({ where, views }) {
  const out = ['filters:', '  and:', `    - ${JSON.stringify(where)}`, `    - '!file.inFolder("Templates")'`, 'properties:', '  file.name:', '    displayName: Name'];
  out.push('views:');
  for (const v of views) {
    out.push(`  - type: ${v.type}`, `    name: ${v.name}`);
    if (v.where) out.push('    filters:', '      and:', ...v.where.map((w) => `        - ${JSON.stringify(w)}`));
    out.push('    order:', ...v.show.map((p) => `      - ${COLUMN[p] ?? p}`));
    if (v.sort) out.push('    sort:', `      - property: ${v.sort[0]}`, `        direction: ${v.sort[1]}`);
    if (v.type === 'cards') out.push('    image: note.image', '    imageFit: cover', '    cardSize: 190', '    imageAspectRatio: 0.8');
    if (v.widths) out.push('    columnSize:', ...Object.entries(v.widths).map(([k, w]) => `      ${COLUMN[k] ?? `note.${k}`}: ${w}`));
  }
  return out.join('\n') + '\n';
}
const BASES = {
  'Player Characters': base({ where: 'type == "pc"', views: [{ type: 'cards', name: 'Party', show: ['note', 'player', 'hook'] }] }),
  Sessions: base({ where: 'type == "session"', views: [{ type: 'table', name: 'All sessions', show: ['note', 'title', 'date', 'status'], sort: ['date', 'DESC'], widths: { note: 300, title: 270, date: 120, status: 100 } }] }),
  'Next Session': base({ where: 'type == "session"', views: [{ type: 'table', name: 'Not played yet', where: ['status != "played"'], show: ['note', 'date', 'status'], sort: ['date', 'ASC'], widths: { note: 400, date: 150, status: 120 } }] }),
  NPCs: base({ where: 'type == "npc"', views: [{ type: 'table', name: 'Everyone', show: ['note', 'role', 'secret'], sort: ['file.name', 'ASC'], widths: { note: 260, role: 100, secret: 80 } }] }),
  Locations: base({ where: 'type == "location"', views: [{ type: 'table', name: 'Everywhere', show: ['note', 'secret'], sort: ['file.name', 'ASC'], widths: { note: 330, secret: 80 } }] }),
  Factions: base({ where: 'type == "faction"', views: [{ type: 'table', name: 'All factions', show: ['note', 'secret'], sort: ['file.name', 'ASC'], widths: { note: 330, secret: 80 } }] }),
  'Shown to Players': base({ where: 'secret != true', views: [{ type: 'table', name: 'Can appear in a trailer', where: ['["campaign", "session", "pc", "npc", "location", "faction"].contains(type)'], show: ['note', 'type', 'hook', 'image'], sort: ['type', 'ASC'], widths: { note: 190, type: 90, hook: 330, image: 170 } }] }),
};
const guide = (campaign) => `> [!warning] This board is for the GM
> It shows secrets. Don't share your screen while it is open.

**1. Describe the campaign.** Open [[${campaign}]] and fill it in. **Overview** appears on the board.

**2. Add notes.** Make a new note, press \`Ctrl/Cmd + P\`, choose **Templates: Insert template**, then pick a kind. It joins the right panel by itself, because each panel looks for the note's \`type\`: \`session\`, \`pc\`, \`npc\`, \`location\` or \`faction\`. It doesn't matter which folder you use.

**3. Open anything** by clicking its name in a panel. The details live in the notes, not here.

**4. Keep secrets.** Everything is treated as GM notes unless you say otherwise. Players can only be shown:
- the text under **Player Safe**, **Premise** or **Trailer beats**
- one-liners such as \`hook\`, \`quote\` and \`tagline\`, and the \`image\`

\`secret: true\` hides a whole note, including its name. New NPCs, places and factions start that way, so untick it when players may see one. Look over the red **Trailer check** panel before you make a trailer.

**5. Make a trailer.** Open Patron's Favour, choose **Make a trailer** and pick this vault. If you didn't use the Windows installer, run \`npm start\` in the tool's folder to open it.

**6. Rearrange the board.** Drag and resize panels as you like. Updating the vault never overwrites this board.
`;
/** Files to create: [path in vault, contents]. campaign is the campaign note's path; overview is a heading in it to show. */
export function dashboardFiles({ campaign, title, overview }) {
  const link = campaign.replace(/\.md$/i, ''), nodes = [];
  /** A labelled box with one note or list inside it. */
  const panel = (id, label, file, color, [x, y, width, height]) => nodes.push(
    { id: `${id}-box`, type: 'group', label, x, y, width, height, color },
    { id, type: 'file', file, x: x + 20, y: y + 50, width: width - 40, height: height - 70 });
  const list = (name) => `Dashboard/${name}.base`;
  nodes.push({ id: 'title', type: 'text', text: `# ${title}\n[[${link}|Open the campaign note]] · double-click here to change the title`, x: -1160, y: -200, width: 2540, height: 130, color: '6' });
  panel('guide', 'How to use', 'Dashboard/How to use.md', '4', [-1160, 0, 560, 1080]);
  panel('campaign', 'Campaign overview', campaign, '6', [-560, 0, 1040, 500]);
  // An embed redraws once Obsidian has read the note; a panel on one heading shows raw properties the first time a vault opens.
  if (overview) { const { file, ...at } = nodes.pop(); nodes.push({ ...at, type: 'text', text: `![[${link}#${overview}]]` }); }
  panel('next', 'Coming up', list('Next Session'), '2', [520, 0, 860, 500]);
  panel('party', 'Player characters', list('Player Characters'), '5', [-560, 560, 1040, 520]);
  panel('sessions', 'All sessions', list('Sessions'), '2', [520, 560, 860, 520]);
  panel('npcs', 'NPCs', list('NPCs'), '3', [-1160, 1140, 560, 520]);
  panel('locations', 'Locations', list('Locations'), '3', [-560, 1140, 500, 520]);
  panel('factions', 'Factions', list('Factions'), '3', [-20, 1140, 500, 520]);
  panel('shown', 'Trailer check: what players may be shown', list('Shown to Players'), '1', [520, 1140, 860, 520]);
  return [
    ['Dashboard/How to use.md', guide(link)],
    ...Object.entries(BASES).map(([name, text]) => [path.posix.join('Dashboard', name + '.base'), text]),
    [CANVAS, JSON.stringify({ nodes, edges: [] }, null, '\t') + '\n'],
  ];
}
