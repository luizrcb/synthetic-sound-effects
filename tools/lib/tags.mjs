/**
 * The tag vocabulary in tags.json, and the two functions that decide a sound's facets and groups.
 * Shared by tools/build.mjs (which writes them) and tools/verify.mjs (which re-derives and compares).
 */

export function facetsOf(tags, group) {
  const assigned = tags.assign[group];
  if (!assigned) throw new Error(`tags.json has no assignment for group ${group}`);
  const facets = {};
  for (const key of tags.required) {
    const value = assigned[key];
    const allowed = tags.facets[key] ?? [];
    const values = Array.isArray(value) ? value : [value];
    if (!value || values.some(item => !allowed.includes(item))) {
      throw new Error(`tags.json: ${group} has an invalid "${key}": ${JSON.stringify(value)}`);
    }
    facets[key] = value;
  }
  facets.gameplay = Array.isArray(facets.gameplay) ? facets.gameplay : [facets.gameplay];
  return { facets, extra: assigned.extra ?? [] };
}

export function groupsOf(tags, facets, category) {
  const values = { ...facets, category };
  const groups = new Set();
  for (const rule of tags.rules) {
    if (rule.includes('{gameplay}')) {
      for (const value of facets.gameplay) groups.add(rule.replace('{gameplay}', value));
    } else {
      groups.add(rule.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? ''));
    }
  }
  return [...groups].filter(Boolean).sort();
}

export function flatTags(facets, extra, category) {
  const set = new Set([category, ...extra]);
  for (const value of Object.values(facets)) {
    for (const item of Array.isArray(value) ? value : [value]) set.add(item);
  }
  return [...set].sort();
}

/** Words that must never appear in an id, label, group or tag (spelled from codes, not written out). */
const BANNED = [
  [115, 100, 109],
  [119, 116, 102]
].map(codes => String.fromCharCode(...codes));

export function banned(value) {
  const text = `${value ?? ''}`.toLowerCase();
  return BANNED.some(word => text.includes(word));
}

