// Checks a value against a description of it, in the style of JSON Schema. Anything unexpected is refused, not ignored.
export class NotAllowed extends Error {}
export function fits(v, s, at) {
  const bad = (t) => { throw new NotAllowed(`${at} ${t}`); }, keys = Object.keys;
  if (s.type === 'object') { if (!v || typeof v !== 'object' || Array.isArray(v)) bad('must be a set of named values.'); for (const k of s.required ?? []) if (v[k] == null) bad(`needs "${k}".`); for (const k of keys(v)) { if (!Object.hasOwn(s.properties, k)) bad(`has no "${k.slice(0, 40)}". Use: ${keys(s.properties).join(', ') || 'nothing'}.`); fits(v[k], s.properties[k], at === 'The request' ? `"${k}"` : `${at}, "${k}",`); } }
  else if (s.type === 'array') { if (!Array.isArray(v)) bad('must be a list.'); if (v.length < (s.minItems ?? 0) || v.length > s.maxItems) bad(s.minItems === s.maxItems ? `must have ${s.maxItems} items.` : `must have ${s.minItems ?? 0} to ${s.maxItems} items.`); v.forEach((x, i) => fits(x, s.items, `${at.replace(/,$/, '')}, item ${i + 1},`)); }
  else if (s.type === 'string') { if (typeof v !== 'string') bad('must be text.'); if (s.enum && !s.enum.includes(v)) bad(`must be one of: ${s.enum.join(', ')}.`); if (s.pattern && !new RegExp(s.pattern).test(v)) bad(s.say ?? 'isn\'t written the right way.'); if (v.length > (s.maxLength ?? 1000)) bad(`is too long. The most is ${s.maxLength ?? 1000} letters.`); if (v.trim().length < (s.minLength ?? 0)) bad('is empty.'); }
  else if (typeof v !== 'number' || !Number.isFinite(v) || v < s.minimum || v > s.maximum || (s.type === 'integer' && !Number.isInteger(v))) bad(`must be a ${s.type === 'integer' ? 'whole ' : ''}number from ${s.minimum} to ${s.maximum}.`);
}
