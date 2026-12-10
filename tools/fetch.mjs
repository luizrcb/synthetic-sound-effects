#!/usr/bin/env node
/**
 * Downloads the source packs and records the licence evidence for each one.
 *
 * For every pack it keeps, under provenance/packs/<slug>/:
 *   page.html    a snapshot of the page the licence is stated on
 *   page.txt     the title, author and licence lines, verbatim
 *   LICENSE.txt  the licence file from inside the archive, when the pack has one
 *   evidence.json  url, author, licence, date, sha256 and size of the archive
 *
 * A pack whose page does not state CC0 is refused: nothing is downloaded for it.
 *
 *   node tools/fetch.mjs [slug ...]
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sanitizeHtml } from './lib/sanitize.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'raw');
const PROV = path.join(ROOT, 'provenance', 'packs');
const UA = 'sse-provenance/1.0 (+https://github.com/luizrcb/synthetic-sound-effects)';

/** Every source we take files from. `file` is the archive or single sound on the page. */
const PACKS = [
  {
    slug: 'kenney-scifi-sounds',
    pack: 'Kenney Sci-fi Sounds',
    author: 'Kenney',
    page: 'https://opengameart.org/content/sci-fi-sounds',
    file: 'https://opengameart.org/sites/default/files/sci-fi_sounds.zip',
    out: 'kenney-scifi-sounds.zip'
  },
  {
    slug: 'kenney-digital-sfx',
    pack: 'Kenney Digital SFX Set',
    author: 'Kenney',
    page: 'https://opengameart.org/content/63-digital-sound-effects-lasers-phasers-space-etc',
    file: 'https://opengameart.org/sites/default/files/Digital_SFX_Set.zip',
    out: 'kenney-digital-sfx.zip'
  },
  {
    slug: 'rduck-50-scifi',
    pack: '50 CC0 Sci-Fi SFX (rubberduck)',
    author: 'rubberduck',
    page: 'https://opengameart.org/content/50-cc0-sci-fi-sfx',
    file: 'https://opengameart.org/sites/default/files/sci-fi-sfx.zip',
    out: 'rduck-50-scifi.zip'
  },
  {
    slug: 'rduck-60-scifi',
    pack: '60 CC0 Sci-Fi SFX (rubberduck)',
    author: 'rubberduck',
    page: 'https://opengameart.org/content/60-cc0-sci-fi-sfx',
    file: 'https://opengameart.org/sites/default/files/60-sci-fi-sfx_0.zip',
    out: 'rduck-60-scifi.zip'
  },
  {
    slug: 'rduck-30-loops',
    pack: '30 CC0 SFX loops (rubberduck)',
    author: 'rubberduck',
    page: 'https://opengameart.org/content/30-cc0-sfx-loops',
    file: 'https://opengameart.org/sites/default/files/sfx_loops.zip',
    out: 'rduck-30-loops.zip'
  },
  {
    slug: 'rduck-50-retro',
    pack: '50 CC0 retro / synth SFX (rubberduck)',
    author: 'rubberduck',
    page: 'https://opengameart.org/content/50-cc0-retro-synth-sfx',
    file: 'https://opengameart.org/sites/default/files/50-CC0-retro-synth-SFX.zip',
    out: 'rduck-50-retro.zip'
  },
  {
    slug: 'rduck-80-creature',
    pack: '80 CC0 creature SFX (rubberduck)',
    author: 'rubberduck',
    page: 'https://opengameart.org/content/80-cc0-creature-sfx',
    file: 'https://opengameart.org/sites/default/files/80-CC0-creature-SFX_0.zip',
    out: 'rduck-80-creature.zip'
  },
  {
    slug: 'space-bfxr',
    pack: 'Space Sound Effects (messersm)',
    author: 'messersm',
    page: 'https://opengameart.org/content/space-sound-effects',
    file: 'https://opengameart.org/sites/default/files/SpaceSFX1.zip',
    out: 'space-bfxr.zip'
  },
  {
    slug: 'sirens-aquinn',
    pack: 'Sirens and Alarm Noise (aquinn)',
    author: 'aquinn',
    page: 'https://opengameart.org/content/sirens-and-alarm-noise',
    file: 'https://opengameart.org/sites/default/files/siren.mp3',
    out: 'sirens-aquinn.mp3'
  },
  {
    slug: 'generator-loop',
    pack: 'Generator (loop) (YCbCr)',
    author: 'YCbCr',
    page: 'https://opengameart.org/content/generator-loop',
    file: 'https://opengameart.org/sites/default/files/loop_generator_1.mp3',
    out: 'generator-loop.mp3'
  },
  {
    slug: 'forest-birds',
    pack: 'Forest bird sounds (pauliuw)',
    author: 'pauliuw',
    page: 'https://opengameart.org/content/forest-bird-sounds',
    file: 'https://opengameart.org/sites/default/files/forest_birds.7z',
    out: 'forest-birds.7z'
  },
  {
    slug: 'baby-animals',
    pack: 'Baby Animals - Sounds Pack (Technopeasant)',
    author: 'Technopeasant',
    page: 'https://opengameart.org/content/baby-animals-sounds-pack',
    file: 'https://opengameart.org/sites/default/files/baby-animals.zip',
    out: 'baby-animals.zip'
  },
  {
    slug: 'beast-animals',
    pack: 'Animal or beast sounds (pauliuw)',
    author: 'pauliuw',
    page: 'https://opengameart.org/content/animal-or-beast-sounds',
    file: 'https://opengameart.org/sites/default/files/beast_or_animal.7z',
    out: 'beast-animals.7z'
  },
  {
    slug: 'droning-ambience',
    pack: 'Droning Sound Effects (bretbernhoft)',
    author: 'bretbernhoft',
    page: 'https://opengameart.org/content/droning-sound-effects',
    file: 'https://opengameart.org/sites/default/files/drone53.wav',
    out: 'droning-ambience.wav'
  }
];

const sha256 = buffer => crypto.createHash('sha256').update(buffer).digest('hex');

async function get(url, binary = false) {
  const response = await fetch(url, { headers: { 'user-agent': UA } });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`);
  return binary ? Buffer.from(await response.arrayBuffer()) : await response.text();
}

const htmlToText = html =>
  `${html}`
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();

/** The licence lines the page states, plus the author, kept verbatim as evidence. */
function licenceLines(text) {
  const lines = text.split('\n').map(line => line.trim()).filter(Boolean);
  const found = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/licen[cs]e/i.test(line) && line.length < 160) {
      found.push(line);
      const next = lines[i + 1] ?? '';
      if (next && next.length < 60 && !/licen[cs]e/i.test(next)) found.push(next);
    }
    if (/creative commons zero|cc0/i.test(line) && line.length < 200) found.push(line);
  }
  return [...new Set(found)].slice(0, 12);
}

function archiveLicence(file) {
  const ext = path.extname(file).toLowerCase();
  if (!['.zip', '.7z'].includes(ext)) return null;
  try {
    const list = execFileSync('7z', ['l', '-ba', file], { encoding: 'utf8' });
    const name = list.split('\n').map(line => line.trim().split(/\s+/).slice(-1)[0]).find(entry => /licen[cs]e|readme/i.test(entry));
    if (!name) return null;
    const content = execFileSync('7z', ['e', '-so', file, name], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
    return { name, content };
  } catch {
    return null;
  }
}

async function main() {
  const wanted = process.argv.slice(2);
  const packs = wanted.length ? PACKS.filter(p => wanted.includes(p.slug)) : PACKS;
  const sources = [];

  for (const pack of packs) {
    const dir = path.join(PROV, pack.slug);
    fs.mkdirSync(dir, { recursive: true });
    process.stdout.write(`${pack.slug} … `);

    const html = await get(pack.page);
    fs.writeFileSync(path.join(dir, 'page.html'), sanitizeHtml(html));
    const text = htmlToText(html);
    const lines = licenceLines(text);
    fs.writeFileSync(path.join(dir, 'page.txt'), `${pack.pack}\n${pack.page}\n\n${lines.join('\n')}\n`);

    if (!/cc0|creative commons zero/i.test(lines.join('\n') + text.slice(0, 5000))) {
      console.log('REFUSED (no CC0 on the page)');
      continue;
    }

    const file = path.join(RAW, pack.out);
    let bytes;
    if (fs.existsSync(file)) {
      bytes = fs.readFileSync(file);
    } else {
      bytes = await get(pack.file, true);
      fs.writeFileSync(file, bytes);
    }

    const inside = archiveLicence(file);
    let licenceFile = null;
    if (inside) {
      licenceFile = path.join(dir, 'LICENSE.txt');
      fs.writeFileSync(licenceFile, inside.content);
    }

    const evidence = {
      pack: pack.pack,
      slug: pack.slug,
      author: pack.author,
      page: pack.page,
      fileUrl: pack.file,
      licence: 'CC0-1.0',
      licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      attributionRequired: false,
      retrievedAt: new Date().toISOString().slice(0, 10),
      archive: `raw/${pack.out}`,
      bytes: bytes.length,
      sha256: sha256(bytes),
      pageSnapshot: `provenance/packs/${pack.slug}/page.html`,
      licenceLines: lines,
      licenceFileInside: inside?.name ?? null
    };
    fs.writeFileSync(path.join(dir, 'evidence.json'), `${JSON.stringify(evidence, null, 2)}\n`);
    sources.push(evidence);
    console.log(`${(bytes.length / 1024 / 1024).toFixed(1)} MB  sha256 ${evidence.sha256.slice(0, 12)}…`);
  }

  const out = path.join(ROOT, 'sources.json');
  const previous = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : { sources: [] };
  const merged = new Map(previous.sources.map(entry => [entry.slug, entry]));
  for (const entry of sources) merged.set(entry.slug, entry);
  fs.writeFileSync(
    out,
    `${JSON.stringify({ licence: 'CC0-1.0', updated: new Date().toISOString().slice(0, 10), sources: [...merged.values()] }, null, 2)}\n`
  );
  console.log(`\n${sources.length} pack(s) recorded in sources.json`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
