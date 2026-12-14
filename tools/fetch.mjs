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
 * A pack whose page does not state CC0 is refused: nothing is downloaded for it. Archives are also
 * unpacked into _scratch/packs/<slug>/ where tools/build.mjs reads them.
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
const SCRATCH = path.join(ROOT, '_scratch', 'packs');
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
  },
  {
    slug: 'rduck-80-rpg',
    pack: '80 CC0 RPG SFX (rubberduck)',
    author: 'rubberduck',
    page: 'https://opengameart.org/content/80-cc0-rpg-sfx',
    file: 'https://opengameart.org/sites/default/files/80-CC0-RPG-SFX_0.zip',
    out: 'rduck-80-rpg.zip'
  },
  {
    slug: 'rduck-40-water',
    pack: '40 CC0 water, splash and slime SFX (rubberduck)',
    author: 'rubberduck',
    page: 'https://opengameart.org/content/40-cc0-water-splash-slime-sfx',
    file: 'https://opengameart.org/sites/default/files/water-splash-slime-sfx.zip',
    out: 'rduck-40-water.zip'
  },
  {
    slug: 'qubodup-bottle',
    pack: 'Liquid Bottle Drink Set (qubodup)',
    author: 'qubodup',
    page: 'https://opengameart.org/content/liquid-bottle-drink-set',
    file: 'https://opengameart.org/sites/default/files/qubodup-bottle-and-drink-sounds.7z',
    out: 'qubodup-bottle.7z'
  },
  {
    slug: 'artisticdude-freeze',
    pack: 'Freeze Spell (artisticdude)',
    author: 'artisticdude',
    page: 'https://opengameart.org/content/freeze-spell-0',
    file: 'https://opengameart.org/sites/default/files/freeze.wav',
    out: 'freeze-spell.wav'
  },
  {
    slug: 'bart-ice-spells',
    pack: 'Ice spells (bart)',
    author: 'bart',
    page: 'https://opengameart.org/content/ice-spells',
    file: 'https://opengameart.org/sites/default/files/icespells.zip',
    out: 'ice-spells.zip'
  },
  {
    slug: 'pagdev-fireplace',
    pack: 'Fireplace sound loop (PagDev)',
    author: 'PagDev',
    page: 'https://opengameart.org/content/fireplace-sound-loop',
    file: 'https://opengameart.org/sites/default/files/fire.wav',
    out: 'fireplace-loop.wav'
  },
  {
    slug: 'antumdeluge-fire-crackling',
    pack: 'Fire crackling (AntumDeluge)',
    author: 'AntumDeluge',
    page: 'https://opengameart.org/content/fire-crackling',
    file: 'https://opengameart.org/sites/default/files/fire-1.ogg',
    out: 'fire-crackling.ogg'
  },
  {
    slug: 'ignasd-wind',
    pack: 'Wind (IgnasD)',
    author: 'IgnasD',
    page: 'https://opengameart.org/content/wind',
    file: 'https://opengameart.org/sites/default/files/wind.zip',
    out: 'wind-ignasd.zip'
  },
  {
    slug: 'remaxim-short-wind',
    pack: 'Short wind sound (remaxim)',
    author: 'remaxim',
    page: 'https://opengameart.org/content/short-wind-sound',
    file: 'https://opengameart.org/sites/default/files/short%20wind%20sound.wav',
    out: 'short-wind.wav'
  },
  {
    slug: 'faxcorp-electricity-charge',
    pack: 'Electricity Game Sound Pack: charge (faxcorp)',
    author: 'faxcorp',
    page: 'https://opengameart.org/content/electricity-game-sound-pack',
    file: 'https://opengameart.org/sites/default/files/charge.wav',
    out: 'electricity-charge.wav'
  },
  {
    slug: 'faxcorp-electricity-start',
    pack: 'Electricity Game Sound Pack: charge start (faxcorp)',
    author: 'faxcorp',
    page: 'https://opengameart.org/content/electricity-game-sound-pack',
    file: 'https://opengameart.org/sites/default/files/chargestart.wav',
    out: 'electricity-charge-start.wav'
  },
  {
    slug: 'faxcorp-electricity-hit',
    pack: 'Electricity Game Sound Pack: hit (faxcorp)',
    author: 'faxcorp',
    page: 'https://opengameart.org/content/electricity-game-sound-pack',
    file: 'https://opengameart.org/sites/default/files/hit.wav',
    out: 'electricity-hit.wav'
  },
  {
    slug: 'faxcorp-electricity-groundhit',
    pack: 'Electricity Game Sound Pack: ground hit (faxcorp)',
    author: 'faxcorp',
    page: 'https://opengameart.org/content/electricity-game-sound-pack',
    file: 'https://opengameart.org/sites/default/files/groundhit.wav',
    out: 'electricity-ground-hit.wav'
  },
  {
    slug: 'faxcorp-electricity-crackle',
    pack: 'Electricity Game Sound Pack: crackle loop (faxcorp)',
    author: 'faxcorp',
    page: 'https://opengameart.org/content/electricity-game-sound-pack',
    file: 'https://opengameart.org/sites/default/files/crackleelectricityloop.wav',
    out: 'electricity-crackle-loop.wav'
  },
  {
    slug: 'faxcorp-electricity-powerup',
    pack: 'Electricity Game Sound Pack: power up (faxcorp)',
    author: 'faxcorp',
    page: 'https://opengameart.org/content/electricity-game-sound-pack',
    file: 'https://opengameart.org/sites/default/files/powerup.wav',
    out: 'electricity-power-up.wav'
  },
  {
    slug: 'faxcorp-electricity-powerdown',
    pack: 'Electricity Game Sound Pack: power down (faxcorp)',
    author: 'faxcorp',
    page: 'https://opengameart.org/content/electricity-game-sound-pack',
    file: 'https://opengameart.org/sites/default/files/powerdown.wav',
    out: 'electricity-power-down.wav'
  },
  {
    slug: 'faxcorp-electricity-shield',
    pack: 'Electricity Game Sound Pack: shield loop (faxcorp)',
    author: 'faxcorp',
    page: 'https://opengameart.org/content/electricity-game-sound-pack',
    file: 'https://opengameart.org/sites/default/files/shieldloop.wav',
    out: 'electricity-shield-loop.wav'
  },
  {
    slug: 'faxcorp-electricity-teleport',
    pack: 'Electricity Game Sound Pack: teleport (faxcorp)',
    author: 'faxcorp',
    page: 'https://opengameart.org/content/electricity-game-sound-pack',
    file: 'https://opengameart.org/sites/default/files/teleport_1.wav',
    out: 'electricity-teleport.wav'
  },
  {
    slug: 'themightyglider-buzz',
    pack: 'Electric Buzz (themightyglider)',
    author: 'themightyglider',
    page: 'https://opengameart.org/content/electric-buzz',
    file: 'https://opengameart.org/sites/default/files/buzz.ogg',
    out: 'electric-buzz.ogg'
  },
  {
    slug: 'jaggedstone-magic-1',
    pack: 'Magic Spell SFX: magical 1 (JaggedStone)',
    author: 'JaggedStone',
    page: 'https://opengameart.org/content/magic-spell-sfx',
    file: 'https://opengameart.org/sites/default/files/magical_1_0.ogg',
    out: 'magical-1.ogg'
  },
  {
    slug: 'jaggedstone-magic-2',
    pack: 'Magic Spell SFX: magical 2 (JaggedStone)',
    author: 'JaggedStone',
    page: 'https://opengameart.org/content/magic-spell-sfx',
    file: 'https://opengameart.org/sites/default/files/magical_2.ogg',
    out: 'magical-2.ogg'
  },
  {
    slug: 'jaggedstone-magic-4',
    pack: 'Magic Spell SFX: magical 4 (JaggedStone)',
    author: 'JaggedStone',
    page: 'https://opengameart.org/content/magic-spell-sfx',
    file: 'https://opengameart.org/sites/default/files/magical_4.ogg',
    out: 'magical-4.ogg'
  },
  {
    slug: 'jaggedstone-magic-5',
    pack: 'Magic Spell SFX: magical 5 (JaggedStone)',
    author: 'JaggedStone',
    page: 'https://opengameart.org/content/magic-spell-sfx',
    file: 'https://opengameart.org/sites/default/files/magical_5.ogg',
    out: 'magical-5.ogg'
  },
  {
    slug: 'qubodup-power-drain',
    pack: 'Energy Drain (qubodup)',
    author: 'qubodup',
    page: 'https://opengameart.org/content/energy-drain',
    file: 'https://opengameart.org/sites/default/files/qubodup-PowerDrain.7z',
    out: 'power-drain.7z'
  },
  {
    slug: 'yd-ogazuhl',
    pack: 'Ogazuhl sound effects (yd)',
    author: 'yd',
    page: 'https://opengameart.org/content/ogazuhl-sound-effects',
    file: 'https://opengameart.org/sites/default/files/ogazuhl_sndfx.zip',
    out: 'ogazuhl.zip'
  },
  {
    slug: 'funnydude-light-switch',
    pack: 'Light Switch Turn On And Off SFX (FunnyDude)',
    author: 'FunnyDude',
    page: 'https://opengameart.org/content/light-switch-turn-on-and-off-sfx-0',
    file: 'https://opengameart.org/sites/default/files/lightswitch_1.zip',
    out: 'light-switch.zip'
  },
  {
    slug: 'themightyglider-catching-fire',
    pack: 'Catching fire (themightyglider)',
    author: 'themightyglider',
    page: 'https://opengameart.org/content/catching-fire',
    file: 'https://opengameart.org/sites/default/files/flame_0.ogg',
    out: 'catching-fire.ogg'
  },
  {
    slug: 'oga-150-combat',
    pack: '150 Combat Sound Effects (CC0 compilation)',
    author: 'Various (CC0)',
    page: 'https://opengameart.org/content/150-combat-sound-effects',
    file: 'https://opengameart.org/sites/default/files/150gameeffectsounds.zip',
    out: '150-combat-sound-effects.zip'
  },
  {
    slug: 'oga-rpg-sound-pack',
    pack: 'RPG Sound Pack (artisticdude)',
    author: 'artisticdude',
    page: 'https://opengameart.org/content/rpg-sound-pack',
    file: 'https://opengameart.org/sites/default/files/rpg_sound_pack.zip',
    out: 'rpg-sound-pack.zip'
  },
  {
    slug: 'oga-80-creature-2',
    pack: '80 CC0 creature SFX #2 (rubberduck)',
    author: 'rubberduck',
    page: 'https://opengameart.org/content/80-cc0-creture-sfx-2',
    file: 'https://opengameart.org/sites/default/files/80-CC0-creature-sfx-2.zip',
    out: '80-creature-sfx-2.zip'
  },
  {
    slug: 'oga-75-breaking',
    pack: '75 CC0 breaking / falling / hit sfx (rubberduck)',
    author: 'rubberduck',
    page: 'https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx',
    file: 'https://opengameart.org/sites/default/files/sfx_breaking_and_falling.zip',
    out: '75-breaking-falling-hit.zip'
  },
  {
    slug: 'oga-breaking-rock',
    pack: 'Breaking Rock (themightyglider)',
    author: 'themightyglider',
    page: 'https://opengameart.org/content/breaking-rock',
    file: 'https://opengameart.org/sites/default/files/rock_break.ogg',
    out: 'breaking-rock.ogg'
  },
  {
    slug: 'oga-various-break-stone',
    pack: 'Various Sound Effects: break stone (Spring Spring)',
    author: 'Spring Spring',
    page: 'https://opengameart.org/content/various-sound-effects-0',
    file: 'https://opengameart.org/sites/default/files/break_stone.wav',
    out: 'various-break-stone.wav'
  },
  {
    slug: 'oga-various-crush',
    pack: 'Various Sound Effects: crush (Spring Spring)',
    author: 'Spring Spring',
    page: 'https://opengameart.org/content/various-sound-effects-0',
    file: 'https://opengameart.org/sites/default/files/crush.wav',
    out: 'various-crush.wav'
  },
  {
    slug: 'oga-compressed-gas-leak',
    pack: 'Compressed Gas Leak SFX (0new4y)',
    author: '0new4y',
    page: 'https://opengameart.org/content/compressed-gas-leak-sfx',
    file: 'https://opengameart.org/sites/default/files/compressed_gas_leak.ogg',
    out: 'compressed-gas-leak.ogg'
  },
  {
    slug: 'oga-steam-release',
    pack: 'Steam release sounds (bart)',
    author: 'bart',
    page: 'https://opengameart.org/content/steam-release-sounds',
    file: 'https://opengameart.org/sites/default/files/steam_hisses.zip',
    out: 'steam-release.zip'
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

    // Unpack archives where build.mjs reads them. Single files stay in raw/ and are pointed at
    // directly by PACK_DIRS.
    if (['.zip', '.7z'].includes(path.extname(file).toLowerCase())) {
      const dir = path.join(SCRATCH, pack.slug);
      fs.mkdirSync(dir, { recursive: true });
      execFileSync('7z', ['x', '-y', `-o${dir}`, file], { stdio: 'ignore' });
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
