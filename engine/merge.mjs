// Joins two sets of changes to one storyboard, made at the same time by the GM and by a connected AI.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/**
 * was is the storyboard both started from. Where only one side changed a scene or a setting, that change is kept. Where both did, mine wins.
 * Also takes one old change back out: was is how things stood after it, mine is before it, and theirs is now.
 */
export function merge(was, mine, theirs) {
  const map = (b) => new Map(b.scenes.map((s) => [s.id, s])), [W, M, T] = [was, mine, theirs].map(map), out = {}, ids = (b) => b.scenes.map((s) => s.id);
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) { if (k === 'scenes') continue; const v = same(mine[k], was[k]) ? theirs[k] : mine[k]; if (v !== undefined) out[k] = v; }
  if (mine.people || theirs.people) out.people = { ...theirs.people, ...mine.people }; // whoever isn't in a scene is left out when it is saved
  const kept = (id) => {
    const w = W.get(id), m = M.get(id), t = T.get(id);
    if (!w) return m ?? t; if (!m) return null; if (!t) return same(m, w) ? null : m; return same(m, w) ? t : m;
  };
  const [first, other] = same(ids(mine), ids(was)) ? [ids(theirs), ids(mine)] : [ids(mine), ids(theirs)], order = [...first];
  // A scene only the other side has goes after the one it followed there.
  other.forEach((id, i) => { if (order.includes(id)) return; let at = -1; for (let k = i - 1; k >= 0 && at < 0; k--) at = order.indexOf(other[k]); order.splice(at + 1, 0, id); });
  out.scenes = order.map(kept).filter(Boolean); const changed = out.scenes.filter((s) => !same(s, T.get(s.id))).map((s) => s.id);
  return { board: structuredClone(out), changed: out.pace === theirs.pace ? changed : 'all' };
}
