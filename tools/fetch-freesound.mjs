#!/usr/bin/env node
/**
 * Fetches the CC0 sounds we take from Freesound, one page at a time.
 *
 * Freesound only serves originals to logged-in users, so this takes the public preview
 * (the hq mp3 the page itself plays) and records the sound page, its licence line and the
 * preview url as evidence. Only pages that state CC0 are accepted.
 *
 *   node tools/fetch-freesound.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { sanitizeHtml } from './lib/sanitize.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'raw', 'freesound');
const PROV = path.join(ROOT, 'provenance', 'packs');
const UA = 'sse-provenance/1.0 (+https://github.com/luizrcb/synthetic-sound-effects)';

/** Every Freesound sound we take. All CC0; the page is checked before anything is kept. */
const SOUNDS = [
  { id: 555919, slug: 'freesound-geiger-low', page: 'https://freesound.org/people/cookies+policy/sounds/555919/', title: 'Geiger counter clicks (LOW)' },
  { id: 555923, slug: 'freesound-geiger-med', page: 'https://freesound.org/people/cookies+policy/sounds/555923/', title: 'Geiger counter clicks (MED)' },
  { id: 555921, slug: 'freesound-geiger-extreme', page: 'https://freesound.org/people/cookies+policy/sounds/555921/', title: 'Geiger counter clicks (EXTREME)' },
  { id: 555922, slug: 'freesound-geiger-bg', page: 'https://freesound.org/people/cookies+policy/sounds/555922/', title: 'Geiger counter clicks (BG, NO RADIATION)' },
  { id: 555930, slug: 'freesound-geiger-hotspot', page: 'https://freesound.org/people/cookies+policy/sounds/555930/', title: 'Geiger Counter Hotspot (Slow)' }
];

const sha256 = buffer => crypto.createHash('sha256').update(buffer).digest('hex');

async function get(url, binary = false) {
  const response = await fetch(url, { headers: { 'user-agent': UA } });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`);
  return binary ? Buffer.from(await response.arrayBuffer()) : await response.text();
}

const text = html =>
  `${html}`
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();

async function main() {
  fs.mkdirSync(RAW, { recursive: true });
  const sources = [];

  for (const sound of SOUNDS) {
    const dir = path.join(PROV, sound.slug);
    fs.mkdirSync(dir, { recursive: true });
    process.stdout.write(`${sound.slug} … `);

    const html = await get(sound.page);
    fs.writeFileSync(path.join(dir, 'page.html'), sanitizeHtml(html));
    const pageText = text(html);

    const cc0 = /creative commons 0|cc0|public domain/i.test(pageText);
    const lines = pageText
      .split('\n')
      .map(line => line.trim())
      .filter(line => /cc0|public domain|creative commons|copy, modify, distribute/i.test(line))
      .slice(0, 6);
    fs.writeFileSync(path.join(dir, 'page.txt'), `${sound.title}\n${sound.page}\n\n${lines.join('\n')}\n`);

    if (!cc0) {
      console.log('REFUSED (the page does not state CC0)');
      continue;
    }

    const preview = [...html.matchAll(/https:\/\/cdn\.freesound\.org\/previews\/[^"'\s]+?-hq\.(?:mp3|ogg)/g)]
      .map(match => match[0])
      .sort((a, b) => (a.endsWith('.mp3') ? -1 : 1) - (b.endsWith('.mp3') ? -1 : 1))[0];
    if (!preview) {
      console.log('REFUSED (no public preview found)');
      continue;
    }

    const file = path.join(RAW, `${sound.id}.mp3`);
    let bytes;
    if (fs.existsSync(file)) bytes = fs.readFileSync(file);
    else {
      bytes = await get(preview, true);
      fs.writeFileSync(file, bytes);
    }

    const author = (html.match(/\/people\/([^/"]+)\//)?.[1] ?? '').replace(/\+/g, ' ');
    const evidence = {
      pack: `Freesound: ${sound.title}`,
      slug: sound.slug,
      author: decodeURIComponent(author),
      page: sound.page,
      fileUrl: preview,
      previewOnly: true,
      licence: 'CC0-1.0',
      licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      attributionRequired: false,
      retrievedAt: new Date().toISOString().slice(0, 10),
      archive: `raw/freesound/${sound.id}.mp3`,
      bytes: bytes.length,
      sha256: sha256(bytes),
      pageSnapshot: `provenance/packs/${sound.slug}/page.html`,
      licenceLines: lines
    };
    fs.writeFileSync(path.join(dir, 'evidence.json'), `${JSON.stringify(evidence, null, 2)}\n`);
    sources.push(evidence);
    console.log(`${(bytes.length / 1024).toFixed(0)} KB`);
  }

  const out = path.join(ROOT, 'sources.json');
  const previous = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : { sources: [] };
  const merged = new Map(previous.sources.map(entry => [entry.slug, entry]));
  for (const entry of sources) merged.set(entry.slug, entry);
  fs.writeFileSync(
    out,
    `${JSON.stringify({ licence: 'CC0-1.0', updated: new Date().toISOString().slice(0, 10), sources: [...merged.values()] }, null, 2)}\n`
  );
  console.log(`\n${sources.length} sound(s) recorded in sources.json`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
