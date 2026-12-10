/**
 * The page snapshots in provenance/ are kept as proof of the licence, not as a copy of the site.
 * Scripts and inline handlers are dropped: they carry third-party tokens (Freesound's public Mapbox
 * one, for instance) that have nothing to do with the licence and make a push look like a leak.
 */

export function sanitizeHtml(html) {
  return `${html}`
    .replace(/<script[\s\S]*?<\/script>/gi, '<!-- script removed by tools/lib/sanitize.mjs -->')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '')
    .replace(/\bpk\.[A-Za-z0-9._-]{20,}/g, 'pk.REMOVED');
}

/** Anything that looks like a credential, to refuse a snapshot that still carries one. */
export const SECRET_PATTERNS = [
  /\bpk\.[A-Za-z0-9._-]{20,}/,
  /\bsk\.[A-Za-z0-9._-]{20,}/,
  /\bAIza[A-Za-z0-9_-]{20,}/,
  /\bAKIA[0-9A-Z]{12,}/,
  /\bghp_[A-Za-z0-9]{20,}/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}/,
  /-----BEGIN [A-Z ]+-----/
];

export function looksSecret(html) {
  return SECRET_PATTERNS.some(pattern => pattern.test(`${html ?? ''}`));
}
