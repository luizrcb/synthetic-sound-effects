#!/usr/bin/env node
/**
 * Builds the sound library and its catalogue.
 *
 * Every entry below names a source file, the category and name it goes under in the library, and
 * the data the system reads later (role, theme, damage type, weapon kind, tech tier, loop…).
 *
 * The source files are processed to mono 44.1 kHz Vorbis. One-shots are peak-normalised to -2 dBFS,
 * loops to -24 dBFS RMS (never above -2 peak), and the dense AI category is capped at -20 LUFS.
 * One-shots are trimmed and loops are faded and left long.
 * The catalogue records the measured levels, the duration, the hash of the built file and the hash of
 * the source it came from.
 *
 *   node tools/build.mjs                 # all entries
 *   node tools/build.mjs fire water      # only these categories (or `category.group`)
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { facetsOf, groupsOf, flatTags } from './lib/tags.mjs';
import { extraGroups } from './extra-groups.mjs';
import { shortGroups } from './short-groups.mjs';
import { packGroups } from './pack-groups.mjs';
import { packShortGroups } from './pack-short-groups.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRATCH = path.join(ROOT, '_scratch', 'packs');
const AUDIO = path.join(ROOT, 'audio');
const TMP = path.join(ROOT, '_scratch', 'tmp');
const SOURCES = JSON.parse(fs.readFileSync(path.join(ROOT, 'sources.json'), 'utf8')).sources;
const TAGS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tags.json'), 'utf8'));

const PACK_DIRS = {
  'kenney-scifi-sounds': path.join(SCRATCH, 'kenney-scifi-sounds'),
  'kenney-digital-sfx': path.join(SCRATCH, 'kenney-digital-sfx'),
  'rduck-50-scifi': path.join(SCRATCH, 'rduck-50-scifi'),
  'rduck-30-loops': path.join(SCRATCH, 'rduck-30-loops'),
  'rduck-50-retro': path.join(SCRATCH, 'rduck-50-retro'),
  'rduck-80-creature': path.join(SCRATCH, 'rduck-80-creature'),
  'space-bfxr': path.join(SCRATCH, 'space-bfxr'),
  'forest-birds': path.join(SCRATCH, 'forest-birds'),
  'baby-animals': path.join(SCRATCH, 'baby-animals'),
  'beast-animals': path.join(SCRATCH, 'beast-animals'),
  'sirens-aquinn': path.join(ROOT, 'raw'),
  'generator-loop': path.join(ROOT, 'raw'),
  'droning-ambience': path.join(ROOT, 'raw'),
  'freesound-geiger-low': path.join(ROOT, 'raw', 'freesound'),
  'freesound-geiger-med': path.join(ROOT, 'raw', 'freesound'),
  'freesound-geiger-extreme': path.join(ROOT, 'raw', 'freesound'),
  'freesound-geiger-bg': path.join(ROOT, 'raw', 'freesound'),
  'freesound-geiger-hotspot': path.join(ROOT, 'raw', 'freesound'),
  'rduck-80-rpg': path.join(SCRATCH, 'rduck-80-rpg'),
  'rduck-40-water': path.join(SCRATCH, 'rduck-40-water'),
  'qubodup-bottle': path.join(SCRATCH, 'qubodup-bottle'),
  'bart-ice-spells': path.join(SCRATCH, 'bart-ice-spells'),
  'ignasd-wind': path.join(SCRATCH, 'ignasd-wind'),
  'qubodup-power-drain': path.join(SCRATCH, 'qubodup-power-drain'),
  'yd-ogazuhl': path.join(SCRATCH, 'yd-ogazuhl'),
  'funnydude-light-switch': path.join(SCRATCH, 'funnydude-light-switch'),
  'themightyglider-catching-fire': path.join(ROOT, 'raw'),
  'artisticdude-freeze': path.join(ROOT, 'raw'),
  'pagdev-fireplace': path.join(ROOT, 'raw'),
  'antumdeluge-fire-crackling': path.join(ROOT, 'raw'),
  'remaxim-short-wind': path.join(ROOT, 'raw'),
  'faxcorp-electricity-charge': path.join(ROOT, 'raw'),
  'faxcorp-electricity-start': path.join(ROOT, 'raw'),
  'faxcorp-electricity-hit': path.join(ROOT, 'raw'),
  'faxcorp-electricity-groundhit': path.join(ROOT, 'raw'),
  'faxcorp-electricity-crackle': path.join(ROOT, 'raw'),
  'faxcorp-electricity-powerup': path.join(ROOT, 'raw'),
  'faxcorp-electricity-powerdown': path.join(ROOT, 'raw'),
  'faxcorp-electricity-shield': path.join(ROOT, 'raw'),
  'faxcorp-electricity-teleport': path.join(ROOT, 'raw'),
  'themightyglider-buzz': path.join(ROOT, 'raw'),
  'jaggedstone-magic-1': path.join(ROOT, 'raw'),
  'jaggedstone-magic-2': path.join(ROOT, 'raw'),
  'jaggedstone-magic-4': path.join(ROOT, 'raw'),
  'jaggedstone-magic-5': path.join(ROOT, 'raw'),
  'oga-150-combat': path.join(SCRATCH, 'oga-150-combat'),
  'oga-rpg-sound-pack': path.join(SCRATCH, 'oga-rpg-sound-pack'),
  'oga-80-creature-2': path.join(SCRATCH, 'oga-80-creature-2'),
  'oga-75-breaking': path.join(SCRATCH, 'oga-75-breaking'),
  'oga-breaking-rock': path.join(ROOT, 'raw'),
  'oga-various-break-stone': path.join(ROOT, 'raw'),
  'oga-various-crush': path.join(ROOT, 'raw'),
  'oga-compressed-gas-leak': path.join(ROOT, 'raw'),
  'oga-steam-release': path.join(SCRATCH, 'oga-steam-release')
};

// Freesound previews (and any other single-file source) live under raw/; derive their pack
// directory from the recorded archive path instead of listing every slug by hand.
for (const source of SOURCES) {
  if (!PACK_DIRS[source.slug] && source.archive?.startsWith('raw/')) {
    PACK_DIRS[source.slug] = path.join(ROOT, path.dirname(source.archive));
  }
}

/** The archive each single-file source was taken from, relative to the repository root. */
const PACK_ARCHIVE = Object.fromEntries(SOURCES.map(source => [source.slug, source.archive]));

const sha256 = buffer => crypto.createHash('sha256').update(buffer).digest('hex');
const run = (command, args) => execFileSync(command, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });

function probe(file, entries = 'format=duration') {
  return run('ffprobe', ['-v', 'error', '-show_entries', entries, '-of', 'csv=p=0', file]).trim();
}

/** One group of files that share everything but their variant number. */
const entries = [];

function group({
  pack,
  category,
  name,
  files,
  role,
  label = '',
  theme = 'tech',
  damageType = '',
  weaponKind = '',
  tech = '',
  moment = '',
  loop = false,
  playback = 'location',
  cooldownMs = 0,
  gainDb = 0,
  tags = [],
  trim = true,
  fadeMs = 0,
  start = null,
  seconds = null,
  slice = '',
  labelFormat = '',
  maxLufs = null
}) {
  files.forEach((file, index) => {
    const source = typeof file === 'string' ? file : file.file;
    entries.push({
      pack: typeof file === 'string' ? pack : file.pack ?? pack,
      source,
      category,
      name,
      variant: index + 1,
      label: labelFormat ? labelFormat.replace('{n}', String(index + 1)) : label || name,
      role,
      theme,
      damageType,
      weaponKind,
      tech,
      moment,
      loop,
      playback,
      cooldownMs,
      gainDb,
      tags,
      trim: loop ? false : trim,
      fadeMs,
      start,
      seconds,
      slice,
      // AI speech/glitch is dense and can sit 10-15 LU louder than the rest at the same peak.
      maxLufs: maxLufs ?? (category === 'ai' ? -20 : null)
    });
  });
}

/* ------------------------------ laser ------------------------------ */

group({
  pack: 'kenney-scifi-sounds',
  category: 'laser',
  name: 'light',
  files: ['Audio/laserSmall_000.ogg', 'Audio/laserSmall_001.ogg', 'Audio/laserSmall_002.ogg', 'Audio/laserSmall_003.ogg'],
  role: 'shot',
  theme: 'tech',
  damageType: 'radiant',
  weaponKind: 'laser',
  tech: 'fantascience',
  cooldownMs: 70,
  gainDb: 1,
  tags: ['laser', 'light', 'blaster', 'shot', 'futuristic', 'energy'],
  labelFormat: 'Laser, light {n}'
});
group({
  pack: 'kenney-scifi-sounds',
  category: 'laser',
  name: 'heavy',
  files: ['Audio/laserLarge_000.ogg', 'Audio/laserLarge_001.ogg', 'Audio/laserLarge_002.ogg', 'Audio/laserLarge_003.ogg'],
  role: 'shot',
  damageType: 'radiant',
  weaponKind: 'laser',
  tech: 'fantascience',
  cooldownMs: 120,
  gainDb: 2,
  tags: ['laser', 'heavy', 'cannon', 'shot', 'futuristic', 'energy'],
  labelFormat: 'Laser, heavy {n}'
});
group({
  pack: 'kenney-scifi-sounds',
  category: 'laser',
  name: 'retro',
  files: ['Audio/laserRetro_000.ogg', 'Audio/laserRetro_001.ogg', 'Audio/laserRetro_002.ogg'],
  role: 'shot',
  damageType: 'radiant',
  weaponKind: 'laser',
  tech: 'oldtech',
  cooldownMs: 80,
  gainDb: 1,
  tags: ['laser', 'retro', 'analog', 'oldtech', 'shot', 'beam'],
  labelFormat: 'Laser, retro {n}'
});
group({
  pack: 'kenney-digital-sfx',
  category: 'laser',
  name: 'beam',
  files: ['laser1.mp3', 'laser2.mp3', 'laser3.mp3', 'laser4.mp3'],
  role: 'shot',
  damageType: 'radiant',
  weaponKind: 'laser',
  tech: 'fantascience',
  cooldownMs: 90,
  gainDb: 1,
  tags: ['laser', 'beam', 'synth', 'shot', 'energy'],
  labelFormat: 'Laser beam {n}'
});
group({
  pack: 'space-bfxr',
  category: 'laser',
  name: 'burst',
  files: ['SpaceSFX1/laser1.ogg', 'SpaceSFX1/laser2.ogg', 'SpaceSFX1/laser3.ogg', 'SpaceSFX1/laser4.ogg'],
  role: 'shot',
  damageType: 'radiant',
  weaponKind: 'laser',
  tech: 'fantascience',
  cooldownMs: 70,
  gainDb: 1,
  tags: ['laser', 'burst', 'arcade', 'shot', 'energy'],
  labelFormat: 'Laser burst {n}'
});
group({
  pack: 'rduck-50-retro',
  category: 'laser',
  name: 'synth',
  files: ['synth_laser_01.ogg', 'synth_laser_02.ogg', 'synth_laser_03.ogg'],
  role: 'shot',
  damageType: 'radiant',
  weaponKind: 'laser',
  tech: 'fantascience',
  cooldownMs: 80,
  gainDb: 1,
  tags: ['laser', 'synth', 'retro', 'shot', 'energy'],
  labelFormat: 'Laser, synth {n}'
});
group({
  pack: 'rduck-50-scifi',
  category: 'laser',
  name: 'pulse',
  files: ['retro_laser_01.ogg', 'retro_laser_02.ogg'],
  role: 'shot',
  damageType: 'radiant',
  weaponKind: 'laser',
  tech: 'oldtech',
  cooldownMs: 90,
  gainDb: 1,
  tags: ['laser', 'pulse', 'retro', 'oldtech', 'shot'],
  labelFormat: 'Laser pulse {n}'
});

/* ------------------------------ energy ------------------------------ */

group({
  pack: 'kenney-scifi-sounds',
  category: 'energy',
  name: 'field',
  files: ['Audio/forceField_000.ogg', 'Audio/forceField_001.ogg', 'Audio/forceField_002.ogg', 'Audio/forceField_003.ogg'],
  role: 'cast',
  tags: ['force field', 'shield', 'energy', 'barrier', 'futuristic'],
  gainDb: 0,
  labelFormat: 'Force field {n}'
});
group({
  pack: 'faxcorp-electricity-charge',
  category: 'energy',
  name: 'charge',
  files: [
    { pack: 'faxcorp-electricity-charge', file: 'electricity-charge.wav' },
    { pack: 'faxcorp-electricity-start', file: 'electricity-charge-start.wav' },
    { pack: 'freesound-rising-hum', file: '616084.mp3' },
    { pack: 'freesound-tesla-hum', file: '675760.mp3' }
  ],
  role: 'cast',
  theme: 'electric',
  start: [0, 0, 0, 0],
  seconds: 4,
  tags: ['charge', 'electric', 'energy', 'rising', 'hum', 'sparks'],
  gainDb: 0,
  labelFormat: 'Energy charge {n}'
});
group({
  pack: 'freesound-electro-hit',
  category: 'energy',
  name: 'zap',
  files: [
    { pack: 'freesound-electro-hit', file: '535955.mp3' },
    { pack: 'freesound-sparks-fly', file: '524589.mp3' },
    { pack: 'freesound-hv-discharge', file: '415962.mp3' },
    { pack: 'freesound-electric-sparks', file: '396470.mp3' }
  ],
  role: 'impact',
  theme: 'electric',
  damageType: 'electric',
  start: [0, 0, 0, 0],
  seconds: 3,
  tags: ['zap', 'electric', 'sparks', 'discharge', 'shock'],
  gainDb: 0,
  labelFormat: 'Energy zap {n}'
});
group({
  pack: 'faxcorp-electricity-powerup',
  category: 'energy',
  name: 'powerup',
  files: [
    { pack: 'faxcorp-electricity-powerup', file: 'electricity-power-up.wav' },
    { pack: 'freesound-rising-hum', file: '616084.mp3' },
    { pack: 'freesound-tesla-coil', file: '362975.mp3' },
    { pack: 'freesound-hv-discharge', file: '415962.mp3' }
  ],
  role: 'apply',
  theme: 'electric',
  start: [0, 0, 5, 0],
  seconds: 4,
  tags: ['power up', 'electric', 'surge', 'device', 'energy'],
  gainDb: 0,
  labelFormat: 'Power up {n}'
});
group({
  pack: 'kenney-digital-sfx',
  category: 'energy',
  name: 'warp',
  files: ['phaseJump1.mp3', 'phaseJump2.mp3', 'phaseJump3.mp3'],
  role: 'apply',
  tags: ['warp', 'teleport', 'phase', 'jump', 'futuristic'],
  gainDb: 0,
  labelFormat: 'Phase jump {n}'
});

/* ------------------------------ impact ------------------------------ */

group({
  pack: 'kenney-scifi-sounds',
  category: 'impact',
  name: 'blast',
  files: ['Audio/explosionCrunch_000.ogg', 'Audio/explosionCrunch_001.ogg', 'Audio/explosionCrunch_002.ogg', 'Audio/explosionCrunch_003.ogg'],
  role: 'impact',
  damageType: 'blunt',
  tags: ['explosion', 'blast', 'impact', 'damage'],
  gainDb: 0,
  labelFormat: 'Blast {n}'
});
group({
  pack: 'kenney-scifi-sounds',
  category: 'impact',
  name: 'blast_low',
  files: ['Audio/lowFrequency_explosion_000.ogg', 'Audio/lowFrequency_explosion_001.ogg'],
  role: 'impact',
  damageType: 'blunt',
  tags: ['explosion', 'blast', 'low', 'deep', 'impact'],
  gainDb: 0,
  labelFormat: 'Blast, low {n}'
});
group({
  pack: 'kenney-scifi-sounds',
  category: 'impact',
  name: 'metal',
  files: ['Audio/impactMetal_000.ogg', 'Audio/impactMetal_001.ogg', 'Audio/impactMetal_002.ogg', 'Audio/impactMetal_003.ogg'],
  role: 'impact',
  damageType: 'blunt',
  tags: ['metal', 'impact', 'hit', 'armour', 'machine'],
  gainDb: 0,
  labelFormat: 'Metal impact {n}'
});
group({
  pack: 'freesound-518731',
  category: 'impact',
  name: 'metal_break',
  files: [
    { pack: 'freesound-518731', file: '518731.mp3' },
    { pack: 'freesound-497427', file: '497427.mp3' },
    { pack: 'freesound-876237', file: '876237.mp3' },
    { pack: 'freesound-587443', file: '587443.mp3' },
    { pack: 'freesound-705629', file: '705629.mp3' }
  ],
  role: 'impact',
  damageType: 'blunt',
  start: [0, 0, 1.0, 0, 0],
  seconds: 3,
  tags: ['metal', 'break', 'snap', 'crack', 'damage', 'impact'],
  labelFormat: 'Metal break {n}'
});
group({
  pack: 'oga-75-breaking',
  category: 'impact',
  name: 'damage',
  files: [
    { pack: 'oga-75-breaking', file: 'bfh1_hit_01.ogg' },
    { pack: 'oga-75-breaking', file: 'bfh1_hit_02.ogg' },
    { pack: 'oga-75-breaking', file: 'bfh1_hit_03.ogg' },
    { pack: 'oga-75-breaking', file: 'bfh1_hit_04.ogg' },
    { pack: 'oga-150-combat', file: '01_combat_melee/Impact_01_s01.wav' },
    { pack: 'oga-150-combat', file: '01_combat_melee/Impact_02_s01.wav' }
  ],
  role: 'impact',
  tags: ['damage', 'item', 'hit', 'dent', 'crack', 'impact'],
  labelFormat: 'Item damage {n}'
});
group({
  pack: 'space-bfxr',
  category: 'impact',
  name: 'space_blast',
  files: ['SpaceSFX1/explosion1.ogg', 'SpaceSFX1/explosion2.ogg', 'SpaceSFX1/explosion3.ogg'],
  role: 'impact',
  damageType: 'blunt',
  tags: ['explosion', 'space', 'arcade', 'impact'],
  gainDb: 0,
  labelFormat: 'Space blast {n}'
});
group({
  pack: 'rduck-50-scifi',
  category: 'impact',
  name: 'retro_blast',
  files: ['explosion_01.ogg', 'explosion_02.ogg', 'retro_explosion.ogg'],
  role: 'impact',
  damageType: 'blunt',
  tech: 'oldtech',
  tags: ['explosion', 'retro', 'oldtech', 'impact'],
  gainDb: 0,
  labelFormat: 'Retro blast {n}'
});

/* ------------------------------ vehicle ------------------------------ */

group({
  pack: 'kenney-scifi-sounds',
  category: 'vehicle',
  name: 'engine_loop',
  files: ['Audio/engineCircular_000.ogg', 'Audio/engineCircular_001.ogg', 'Audio/engineCircular_002.ogg'],
  role: 'loop',
  loop: true,
  playback: 'location',
  gainDb: -4,
  tags: ['engine', 'vehicle', 'machine', 'loop', 'hum'],
  labelFormat: 'Engine loop {n}'
});
group({
  pack: 'kenney-scifi-sounds',
  category: 'vehicle',
  name: 'engine_low_loop',
  files: ['Audio/spaceEngineLow_000.ogg', 'Audio/spaceEngineLow_001.ogg'],
  role: 'loop',
  loop: true,
  gainDb: -5,
  tags: ['engine', 'space', 'low', 'loop', 'vehicle'],
  labelFormat: 'Engine, deep loop {n}'
});
group({
  pack: 'kenney-scifi-sounds',
  category: 'vehicle',
  name: 'engine_mid_loop',
  files: ['Audio/spaceEngine_000.ogg', 'Audio/spaceEngine_001.ogg'],
  role: 'loop',
  loop: true,
  gainDb: -5,
  tags: ['engine', 'space', 'loop', 'vehicle'],
  labelFormat: 'Engine, steady loop {n}'
});
group({
  pack: 'kenney-scifi-sounds',
  category: 'vehicle',
  name: 'engine_large_loop',
  files: ['Audio/spaceEngineLarge_000.ogg', 'Audio/spaceEngineLarge_001.ogg'],
  role: 'loop',
  loop: true,
  gainDb: -6,
  tags: ['engine', 'large', 'ship', 'loop', 'vehicle'],
  labelFormat: 'Engine, large loop {n}'
});
group({
  pack: 'kenney-scifi-sounds',
  category: 'vehicle',
  name: 'engine_small_loop',
  files: ['Audio/spaceEngineSmall_000.ogg', 'Audio/spaceEngineSmall_001.ogg'],
  role: 'loop',
  loop: true,
  gainDb: -6,
  tags: ['engine', 'small', 'drone', 'loop', 'vehicle'],
  labelFormat: 'Engine, small loop {n}'
});
group({
  pack: 'kenney-scifi-sounds',
  category: 'vehicle',
  name: 'thruster',
  files: ['Audio/thrusterFire_000.ogg', 'Audio/thrusterFire_001.ogg', 'Audio/thrusterFire_002.ogg'],
  role: 'moment',
  moment: 'deployVehicle',
  gainDb: 0,
  tags: ['thruster', 'fire', 'vehicle', 'boost', 'launch'],
  labelFormat: 'Thruster {n}'
});

/* ------------------------------ machine ------------------------------ */

group({
  pack: 'rduck-30-loops',
  category: 'machine',
  name: 'hum',
  files: ['machine_01.ogg', 'machine_02.ogg', 'machine_03.ogg', 'machine_04.ogg', 'machine_05.ogg', 'machine_06.ogg'],
  role: 'loop',
  loop: true,
  gainDb: -7,
  tags: ['machine', 'hum', 'loop', 'industrial', 'robot'],
  labelFormat: 'Machine hum {n}'
});
group({
  pack: 'rduck-30-loops',
  category: 'machine',
  name: 'pump',
  files: ['pump_01.ogg', 'pump_02.ogg'],
  role: 'loop',
  loop: true,
  gainDb: -7,
  tags: ['pump', 'machine', 'loop', 'hydraulic'],
  labelFormat: 'Pump loop {n}'
});
group({
  pack: 'rduck-30-loops',
  category: 'machine',
  name: 'rolling',
  files: ['rolling.ogg'],
  role: 'loop',
  loop: true,
  gainDb: -8,
  tags: ['rolling', 'wheels', 'cart', 'machine', 'loop'],
  label: 'Rolling mechanism'
});
group({
  pack: 'rduck-30-loops',
  category: 'machine',
  name: 'saw',
  files: ['saw.ogg'],
  role: 'loop',
  loop: true,
  gainDb: -8,
  tags: ['saw', 'cutting', 'machine', 'loop', 'industrial'],
  label: 'Saw loop'
});
group({
  pack: 'generator-loop',
  category: 'machine',
  name: 'generator_loop',
  files: ['generator-loop.mp3'],
  role: 'loop',
  loop: true,
  gainDb: -8,
  tags: ['generator', 'motor', 'machine', 'loop', 'hum'],
  label: 'Generator loop'
});
group({
  pack: 'rduck-50-scifi',
  category: 'machine',
  name: 'loop',
  files: ['loop_machine_01.ogg', 'loop_machine_02.ogg', 'loop_machine_03.ogg'],
  role: 'loop',
  loop: true,
  gainDb: -7,
  tags: ['machine', 'loop', 'sci-fi', 'industrial'],
  labelFormat: 'Machine loop {n}'
});
group({
  pack: 'rduck-30-loops',
  category: 'machine',
  name: 'static',
  files: ['noise_01.ogg'],
  role: 'loop',
  loop: true,
  gainDb: -10,
  tags: ['static', 'noise', 'machine', 'loop', 'radio'],
  label: 'Static loop'
});

/* ------------------------------ alarm ------------------------------ */

group({
  pack: 'rduck-30-loops',
  category: 'alarm',
  name: 'klaxon',
  files: ['alarm_01.ogg', 'alarm_02.ogg', 'alarm_03.ogg'],
  role: 'moment',
  moment: 'alarm',
  loop: true,
  playback: 'global',
  gainDb: 1,
  tags: ['alarm', 'klaxon', 'danger', 'warning', 'loop'],
  labelFormat: 'Klaxon {n}'
});
group({
  pack: 'sirens-aquinn',
  category: 'alarm',
  name: 'siren',
  files: ['sirens-aquinn.mp3', 'sirens-aquinn.mp3', 'sirens-aquinn.mp3'],
  role: 'moment',
  moment: 'alarm',
  loop: true,
  playback: 'global',
  gainDb: 1,
  trim: false,
  fadeMs: 300,
  start: [16.2, 24.2, 0],
  seconds: 8,
  tags: ['siren', 'alarm', 'danger', 'emergency', 'loop'],
  labelFormat: 'Siren {n}'
});
group({
  pack: 'kenney-digital-sfx',
  category: 'alarm',
  name: 'warning',
  files: ['threeTone1.mp3', 'twoTone1.mp3', 'lowThreeTone.mp3'],
  role: 'moment',
  moment: 'alarm',
  playback: 'global',
  gainDb: 1,
  tags: ['warning', 'alarm', 'tone', 'computer', 'danger'],
  labelFormat: 'Warning tone {n}'
});
group({
  pack: 'kenney-digital-sfx',
  category: 'alarm',
  name: 'alert',
  files: ['highDown.mp3'],
  role: 'moment',
  moment: 'alarm',
  playback: 'global',
  gainDb: 1,
  tags: ['alert', 'alarm', 'beep', 'computer'],
  label: 'Alert tone'
});

/* ------------------------------ computer ------------------------------ */

group({
  pack: 'kenney-scifi-sounds',
  category: 'computer',
  name: 'hum',
  files: ['Audio/computerNoise_000.ogg', 'Audio/computerNoise_001.ogg', 'Audio/computerNoise_002.ogg'],
  role: 'loop',
  loop: true,
  gainDb: -8,
  tags: ['computer', 'hum', 'terminal', 'loop', 'futuristic'],
  labelFormat: 'Computer hum {n}'
});
group({
  pack: 'rduck-50-scifi',
  category: 'computer',
  name: 'terminal',
  files: ['terminal_01.ogg', 'terminal_02.ogg', 'terminal_03.ogg', 'terminal_04.ogg', 'terminal_05.ogg'],
  role: 'ui',
  gainDb: -5,
  tags: ['terminal', 'computer', 'ui', 'data', 'futuristic'],
  labelFormat: 'Terminal {n}'
});
group({
  pack: 'rduck-50-retro',
  category: 'computer',
  name: 'beep',
  files: ['synth_beep_01.ogg', 'synth_beep_02.ogg', 'synth_beep_03.ogg'],
  role: 'ui',
  gainDb: -6,
  tags: ['beep', 'ui', 'synth', 'computer', 'retro'],
  labelFormat: 'Beep {n}'
});
group({
  pack: 'kenney-digital-sfx',
  category: 'computer',
  name: 'chime',
  files: ['pepSound1.mp3', 'pepSound2.mp3'],
  role: 'ui',
  gainDb: -5,
  tags: ['chime', 'ui', 'computer', 'confirm', 'notification'],
  labelFormat: 'Chime {n}'
});
group({
  pack: 'space-bfxr',
  category: 'computer',
  name: 'notify',
  files: ['SpaceSFX1/message1.ogg'],
  role: 'ui',
  playback: 'global',
  gainDb: -4,
  tags: ['notification', 'message', 'ui', 'computer'],
  label: 'Notification'
});

/* ------------------------------ radiation ------------------------------ */

const GEIGER = [
  ['freesound-geiger-bg', 'bg', 'Geiger, background', 0, 555922],
  ['freesound-geiger-low', 'low', 'Geiger, low', 0, 555919],
  ['freesound-geiger-med', 'med', 'Geiger, medium', 0, 555923],
  ['freesound-geiger-extreme', 'high', 'Geiger, extreme', 0, 555921],
  ['freesound-geiger-hotspot', 'hotspot', 'Geiger, hotspot', 0, 555930]
];
for (const [pack, suffix, label, gainDb, id] of GEIGER) {
  group({
    pack,
    category: 'radiation',
    name: `geiger_${suffix}`,
    files: [`${id}.mp3`],
    role: 'loop',
    loop: true,
    playback: 'global',
    gainDb,
    damageType: 'radiant',
    fadeMs: 0,
    slice: 'geiger',
    tags: ['radiation', 'geiger', 'counter', 'clicks', 'loop', 'radiation gauge'],
    label
  });
}

/* ------------------------------ ufo ------------------------------ */

group({
  pack: 'rduck-50-scifi',
  category: 'ufo',
  name: 'ambient',
  files: ['loop_ambient_01.ogg', 'loop_ambient_weird.ogg'],
  role: 'ambient',
  loop: true,
  gainDb: -10,
  tags: ['ufo', 'ambient', 'strange', 'loop', 'space'],
  labelFormat: 'UFO ambience {n}'
});
group({
  pack: 'droning-ambience',
  category: 'ufo',
  name: 'drone',
  files: ['droning-ambience.wav', 'droning-ambience.wav', 'droning-ambience.wav'],
  role: 'ambient',
  loop: true,
  gainDb: -12,
  trim: false,
  fadeMs: 500,
  start: [6, 44, 86],
  seconds: 10,
  tags: ['ufo', 'drone', 'hum', 'ambient', 'loop', 'space'],
  labelFormat: 'Drone {n}'
});
group({
  pack: 'kenney-digital-sfx',
  category: 'ufo',
  name: 'signal',
  files: ['spaceTrash1.mp3', 'spaceTrash2.mp3', 'spaceTrash3.mp3'],
  role: 'ui',
  playback: 'global',
  gainDb: -3,
  tags: ['ufo', 'signal', 'transmission', 'alien', 'futuristic'],
  labelFormat: 'UFO signal {n}'
});
group({
  pack: 'space-bfxr',
  category: 'ufo',
  name: 'warp',
  files: ['SpaceSFX1/warpout.ogg'],
  role: 'moment',
  moment: 'recall',
  tags: ['warp', 'ufo', 'departure', 'teleport', 'space'],
  label: 'Warp out'
});
group({
  pack: 'rduck-30-loops',
  category: 'ufo',
  name: 'weird',
  files: ['weird_01.ogg'],
  role: 'ambient',
  loop: true,
  gainDb: -12,
  tags: ['ufo', 'weird', 'alien', 'loop', 'strange'],
  label: 'Strange signal loop'
});

/* ------------------------------ animal ------------------------------ */

group({
  pack: 'rduck-80-creature',
  category: 'animal',
  name: 'roar',
  files: ['roar_01.ogg', 'roar_02.ogg', 'roar_03.ogg'],
  role: 'creature',
  theme: 'nature',
  gainDb: 0,
  tags: ['animal', 'roar', 'beast', 'creature', 'danger'],
  labelFormat: 'Roar {n}'
});
group({
  pack: 'rduck-80-creature',
  category: 'animal',
  name: 'howl',
  files: ['howl.ogg'],
  role: 'creature',
  theme: 'nature',
  gainDb: 0,
  tags: ['animal', 'howl', 'wolf', 'creature'],
  label: 'Howl'
});
group({
  pack: 'rduck-80-creature',
  category: 'animal',
  name: 'monster',
  files: ['monster_01.ogg', 'monster_02.ogg', 'monster_03.ogg'],
  role: 'creature',
  theme: 'nature',
  gainDb: 0,
  tags: ['animal', 'monster', 'creature', 'growl'],
  labelFormat: 'Monster {n}'
});
group({
  pack: 'rduck-80-creature',
  category: 'animal',
  name: 'hurt',
  files: ['hurt_01.ogg', 'hurt_02.ogg'],
  role: 'creature',
  theme: 'nature',
  gainDb: 0,
  tags: ['animal', 'hurt', 'wound', 'creature', 'pain'],
  labelFormat: 'Creature hurt {n}'
});
group({
  pack: 'rduck-80-creature',
  category: 'animal',
  name: 'bug',
  files: ['bug_01.ogg', 'bug_02.ogg'],
  role: 'creature',
  theme: 'nature',
  gainDb: -2,
  tags: ['animal', 'bug', 'insect', 'creature', 'chitin'],
  labelFormat: 'Insect {n}'
});
group({
  pack: 'rduck-80-creature',
  category: 'animal',
  name: 'alien',
  files: ['alien_01.ogg', 'alien_02.ogg'],
  role: 'creature',
  theme: 'nature',
  gainDb: 0,
  tags: ['alien', 'creature', 'voice', 'xeno', 'animal'],
  labelFormat: 'Alien voice {n}'
});
group({
  pack: 'beast-animals',
  category: 'animal',
  name: 'growl',
  files: ['Beast or Animal/Growl 1.wav', 'Beast or Animal/Growl 2.wav'],
  role: 'creature',
  theme: 'nature',
  gainDb: 0,
  tags: ['animal', 'growl', 'beast', 'creature'],
  labelFormat: 'Growl {n}'
});
group({
  pack: 'beast-animals',
  category: 'animal',
  name: 'voice',
  files: ['Beast or Animal/Voice 1.wav', 'Beast or Animal/Voice 2.wav'],
  role: 'creature',
  theme: 'nature',
  gainDb: 0,
  tags: ['animal', 'voice', 'beast', 'creature'],
  labelFormat: 'Beast voice {n}'
});
group({
  pack: 'forest-birds',
  category: 'animal',
  name: 'bird',
  files: ['Forest Birds/Forest Birds 1.wav', 'Forest Birds/Forest Birds 2.wav', 'Forest Birds/Forest Birds 3.wav'],
  role: 'ambient',
  theme: 'nature',
  gainDb: -6,
  tags: ['animal', 'bird', 'forest', 'ambient', 'nature'],
  labelFormat: 'Birds {n}'
});
group({
  pack: 'baby-animals',
  category: 'animal',
  name: 'pet',
  files: ['Bark.ogg', 'Meow.ogg', 'Moo.ogg', 'Whinny.ogg'],
  role: 'creature',
  theme: 'nature',
  gainDb: -1,
  tags: ['animal', 'dog', 'cat', 'cow', 'horse', 'farm'],
  labelFormat: 'Animal {n}'
});

/* ------------------------------ door ------------------------------ */

group({
  pack: 'kenney-scifi-sounds',
  category: 'door',
  name: 'open',
  files: ['Audio/doorOpen_000.ogg', 'Audio/doorOpen_001.ogg', 'Audio/doorOpen_002.ogg'],
  role: 'moment',
  moment: 'door',
  gainDb: -2,
  tags: ['door', 'open', 'airlock', 'machine', 'futuristic'],
  labelFormat: 'Door open {n}'
});
group({
  pack: 'kenney-scifi-sounds',
  category: 'door',
  name: 'close',
  files: ['Audio/doorClose_000.ogg', 'Audio/doorClose_001.ogg', 'Audio/doorClose_002.ogg'],
  role: 'moment',
  moment: 'door',
  gainDb: -2,
  tags: ['door', 'close', 'airlock', 'machine', 'futuristic'],
  labelFormat: 'Door close {n}'
});

/* ------------------------------ misc ------------------------------ */

group({
  pack: 'kenney-scifi-sounds',
  category: 'misc',
  name: 'slime',
  files: ['Audio/slime_000.ogg', 'Audio/slime_001.ogg'],
  role: 'apply',
  theme: 'acid',
  damageType: 'acid',
  gainDb: -2,
  tags: ['slime', 'goo', 'acid', 'splash', 'creature'],
  labelFormat: 'Slime {n}'
});
group({
  pack: 'rduck-50-scifi',
  category: 'misc',
  name: 'teleport',
  files: ['teleport_01.ogg', 'teleport_02.ogg'],
  role: 'moment',
  moment: 'recall',
  gainDb: 0,
  tags: ['teleport', 'recall', 'phase', 'futuristic'],
  labelFormat: 'Teleport {n}'
});

/* ------------------------------ potion ------------------------------ */

group({
  pack: 'qubodup-bottle',
  category: 'potion',
  name: 'uncork',
  files: [
    'qubodup-bottle-and-drink-sounds/bottle-open-01.flac',
    'qubodup-bottle-and-drink-sounds/bottle-open-02.flac',
    'qubodup-bottle-and-drink-sounds/bottle-open-03.flac',
    'qubodup-bottle-and-drink-sounds/bottle-open-04.flac',
    'qubodup-bottle-and-drink-sounds/bottle-open-05.flac'
  ],
  role: 'apply',
  theme: 'arcane',
  gainDb: -1,
  tags: ['potion', 'bottle', 'uncork', 'cork', 'open', 'liquid'],
  labelFormat: 'Potion uncork {n}'
});
group({
  pack: 'qubodup-bottle',
  category: 'potion',
  name: 'cork',
  files: [
    'qubodup-bottle-and-drink-sounds/bottle-close-01.flac',
    'qubodup-bottle-and-drink-sounds/bottle-close-02.flac',
    'qubodup-bottle-and-drink-sounds/bottle-close-03.flac',
    'qubodup-bottle-and-drink-sounds/bottle-close-04.flac',
    'qubodup-bottle-and-drink-sounds/bottle-close-05.flac'
  ],
  role: 'apply',
  theme: 'arcane',
  gainDb: -1,
  tags: ['potion', 'bottle', 'cork', 'close', 'liquid'],
  labelFormat: 'Potion cork {n}'
});
group({
  pack: 'qubodup-bottle',
  category: 'potion',
  name: 'shake',
  files: [
    'qubodup-bottle-and-drink-sounds/bottle-shake-05.flac',
    'qubodup-bottle-and-drink-sounds/bottle-shake-06.flac',
    'qubodup-bottle-and-drink-sounds/bottle-shake-07.flac',
    'qubodup-bottle-and-drink-sounds/bottle-shake-08.flac',
    'qubodup-bottle-and-drink-sounds/bottle-shake-10.flac'
  ],
  role: 'apply',
  theme: 'arcane',
  gainDb: -2,
  tags: ['potion', 'bottle', 'shake', 'mix', 'brew', 'liquid'],
  labelFormat: 'Potion shake {n}'
});
group({
  pack: 'qubodup-bottle',
  category: 'potion',
  name: 'drink',
  files: [
    'qubodup-bottle-and-drink-sounds/swallow-01.flac',
    'qubodup-bottle-and-drink-sounds/swallow-02.flac',
    'qubodup-bottle-and-drink-sounds/swallow-03.flac',
    'qubodup-bottle-and-drink-sounds/swallow-04.flac',
    'qubodup-bottle-and-drink-sounds/swallow-05.flac'
  ],
  role: 'apply',
  theme: 'arcane',
  gainDb: -1,
  tags: ['potion', 'drink', 'swallow', 'gulp', 'liquid'],
  labelFormat: 'Potion drink {n}'
});

group({
  pack: 'freesound-710550',
  category: 'potion',
  name: 'recharge',
  files: [
    { pack: 'freesound-710550', file: '710550.mp3' },
    { pack: 'freesound-624776', file: '624776.mp3' },
    { pack: 'rduck-40-water', file: 'bubble_01.ogg' },
    { pack: 'rduck-40-water', file: 'bubble_02.ogg' }
  ],
  role: 'apply',
  theme: 'arcane',
  gainDb: -1,
  tags: ['potion', 'recharge', 'refill', 'pour', 'bubble', 'liquid'],
  labelFormat: 'Potion recharge {n}'
});

/* ------------------------------ fire ------------------------------ */

group({
  pack: 'rduck-80-rpg',
  category: 'fire',
  name: 'burst',
  files: [
    'spell_fire_01.ogg',
    'spell_fire_02.ogg',
    'spell_fire_03.ogg',
    'spell_fire_04.ogg',
    'spell_fire_05.ogg',
    'spell_fire_06.ogg',
    'spell_fire_07.ogg'
  ],
  role: 'cast',
  theme: 'fire',
  damageType: 'fire',
  gainDb: 0,
  tags: ['fire', 'spell', 'burst', 'flame', 'burn'],
  labelFormat: 'Fire burst {n}'
});
group({
  pack: 'antumdeluge-fire-crackling',
  category: 'fire',
  name: 'crackle',
  files: ['fire-crackling.ogg'],
  role: 'ambient',
  theme: 'fire',
  gainDb: -4,
  tags: ['fire', 'crackle', 'flame', 'burn', 'ambient'],
  label: 'Fire crackle'
});
group({
  pack: 'pagdev-fireplace',
  category: 'fire',
  name: 'loop',
  files: ['fireplace-loop.wav', 'fireplace-loop.wav'],
  role: 'loop',
  theme: 'fire',
  loop: true,
  gainDb: -9,
  start: [2, 14],
  seconds: 12,
  tags: ['fire', 'fireplace', 'campfire', 'loop', 'ambient'],
  labelFormat: 'Fireplace loop {n}'
});
/* ------------------------------ light ------------------------------ */

group({
  pack: 'yd-ogazuhl',
  category: 'light',
  name: 'torch',
  files: ['ogazuhl_sndfx/torchBurning.ogg', 'ogazuhl_sndfx/torchBurning.ogg'],
  role: 'loop',
  theme: 'fire',
  loop: true,
  gainDb: 0,
  start: [5, 50],
  seconds: 12,
  tags: ['light', 'torch', 'lantern', 'flame', 'loop', 'ambient'],
  labelFormat: 'Torch loop {n}'
});
group({
  pack: 'yd-ogazuhl',
  category: 'light',
  name: 'lantern',
  files: ['ogazuhl_sndfx/torchBurning.ogg', 'ogazuhl_sndfx/torchBurning.ogg'],
  role: 'loop',
  theme: 'fire',
  loop: true,
  gainDb: 0,
  start: [20, 70],
  seconds: 12,
  tags: ['light', 'lantern', 'torch', 'flame', 'loop', 'ambient'],
  labelFormat: 'Lantern loop {n}'
});
group({
  pack: 'funnydude-light-switch',
  category: 'light',
  name: 'lamp_on',
  files: ['light_switch_turn_on.mp3'],
  role: 'moment',
  theme: 'tech',
  gainDb: 0,
  trim: false,
  tags: ['light', 'lamp', 'switch', 'on', 'electric'],
  label: 'Lamp on'
});
group({
  pack: 'funnydude-light-switch',
  category: 'light',
  name: 'lamp_off',
  files: ['light_switch_turn_off.mp3'],
  role: 'moment',
  theme: 'tech',
  gainDb: 0,
  trim: false,
  tags: ['light', 'lamp', 'switch', 'off', 'electric'],
  label: 'Lamp off'
});
group({
  pack: 'themightyglider-catching-fire',
  category: 'light',
  name: 'ignite',
  files: ['catching-fire.ogg'],
  role: 'moment',
  theme: 'fire',
  gainDb: 0,
  tags: ['light', 'ignite', 'flame', 'fire', 'match'],
  label: 'Ignite'
});

/* ------------------------------ water ------------------------------ */

group({
  pack: 'rduck-40-water',
  category: 'water',
  name: 'splash',
  files: ['splash_01.ogg', 'splash_02.ogg', 'splash_03.ogg', 'splash_04.ogg', 'splash_05.ogg', 'splash_06.ogg'],
  role: 'impact',
  theme: 'water',
  gainDb: -1,
  tags: ['water', 'splash', 'impact', 'liquid', 'wet'],
  labelFormat: 'Water splash {n}'
});
group({
  pack: 'rduck-40-water',
  category: 'water',
  name: 'bubble',
  files: ['bubble_01.ogg', 'bubble_02.ogg', 'bubble_03.ogg'],
  role: 'ambient',
  theme: 'water',
  gainDb: -3,
  tags: ['water', 'bubble', 'ambient', 'liquid'],
  labelFormat: 'Water bubble {n}'
});
group({
  pack: 'rduck-40-water',
  category: 'water',
  name: 'loop',
  files: ['loop_water_01.ogg', 'loop_water_02.ogg', 'loop_water_03.ogg'],
  role: 'loop',
  theme: 'water',
  loop: true,
  gainDb: -9,
  tags: ['water', 'stream', 'loop', 'ambient', 'liquid'],
  labelFormat: 'Water loop {n}'
});
group({
  pack: 'rduck-40-water',
  category: 'water',
  name: 'rain',
  files: ['loop_rain.ogg'],
  role: 'ambient',
  theme: 'water',
  loop: true,
  gainDb: -10,
  tags: ['water', 'rain', 'loop', 'ambient', 'weather'],
  label: 'Rain loop'
});

/* ------------------------------ ice ------------------------------ */

group({
  pack: 'artisticdude-freeze',
  category: 'ice',
  name: 'freeze',
  files: [
    { pack: 'artisticdude-freeze', file: 'freeze-spell.wav' },
    { pack: 'bart-ice-spells', file: 'coldsnap.wav' }
  ],
  role: 'cast',
  theme: 'ice',
  damageType: 'cold',
  gainDb: 0,
  tags: ['ice', 'freeze', 'cold', 'spell', 'snap'],
  labelFormat: 'Freeze spell {n}'
});
group({
  pack: 'bart-ice-spells',
  category: 'ice',
  name: 'shatter',
  files: ['ice.wav'],
  role: 'impact',
  theme: 'ice',
  damageType: 'cold',
  gainDb: 0,
  tags: ['ice', 'shatter', 'crack', 'cold', 'impact'],
  label: 'Ice shatter'
});

/* ------------------------------ lightning ------------------------------ */

group({
  pack: 'faxcorp-electricity-charge',
  category: 'lightning',
  name: 'charge',
  files: [
    { pack: 'faxcorp-electricity-charge', file: 'electricity-charge.wav' },
    { pack: 'faxcorp-electricity-start', file: 'electricity-charge-start.wav' }
  ],
  role: 'cast',
  theme: 'electric',
  damageType: 'electric',
  gainDb: 0,
  start: [0, 0],
  seconds: 6,
  tags: ['lightning', 'electric', 'charge', 'spell', 'energy'],
  labelFormat: 'Lightning charge {n}'
});
group({
  pack: 'faxcorp-electricity-hit',
  category: 'lightning',
  name: 'strike',
  files: [
    { pack: 'faxcorp-electricity-hit', file: 'electricity-hit.wav' },
    { pack: 'faxcorp-electricity-groundhit', file: 'electricity-ground-hit.wav' }
  ],
  role: 'impact',
  theme: 'electric',
  damageType: 'electric',
  gainDb: 0,
  tags: ['lightning', 'strike', 'shock', 'electric', 'impact'],
  labelFormat: 'Lightning strike {n}'
});
group({
  pack: 'faxcorp-electricity-crackle',
  category: 'lightning',
  name: 'crackle',
  files: [
    { pack: 'faxcorp-electricity-crackle', file: 'electricity-crackle-loop.wav' },
    { pack: 'themightyglider-buzz', file: 'electric-buzz.ogg' }
  ],
  role: 'ambient',
  theme: 'electric',
  damageType: 'electric',
  gainDb: -2,
  tags: ['lightning', 'crackle', 'buzz', 'electric', 'energy'],
  labelFormat: 'Electric crackle {n}'
});

/* ------------------------------ air ------------------------------ */

group({
  pack: 'remaxim-short-wind',
  category: 'air',
  name: 'gust',
  files: [
    { pack: 'remaxim-short-wind', file: 'short-wind.wav' },
    { pack: 'ignasd-wind', file: 'wind/Wind3.ogg' }
  ],
  role: 'cast',
  theme: 'air',
  gainDb: -2,
  tags: ['air', 'wind', 'gust', 'whoosh', 'blow'],
  labelFormat: 'Wind gust {n}'
});
group({
  pack: 'ignasd-wind',
  category: 'air',
  name: 'loop',
  files: ['wind/Wind.ogg', 'wind/Wind2.ogg'],
  role: 'loop',
  theme: 'air',
  loop: true,
  gainDb: -9,
  tags: ['air', 'wind', 'loop', 'ambient', 'weather'],
  labelFormat: 'Wind loop {n}'
});

/* ------------------------------ aura ------------------------------ */

group({
  pack: 'jaggedstone-magic-1',
  category: 'aura',
  name: 'shimmer',
  files: [
    { pack: 'jaggedstone-magic-1', file: 'magical-1.ogg' },
    { pack: 'jaggedstone-magic-2', file: 'magical-2.ogg' }
  ],
  role: 'apply',
  theme: 'arcane',
  gainDb: -2,
  tags: ['aura', 'magic', 'shimmer', 'buff', 'spell'],
  labelFormat: 'Aura shimmer {n}'
});
group({
  pack: 'jaggedstone-magic-4',
  category: 'aura',
  name: 'pulse',
  files: [
    { pack: 'jaggedstone-magic-4', file: 'magical-4.ogg' },
    { pack: 'jaggedstone-magic-5', file: 'magical-5.ogg' }
  ],
  role: 'cast',
  theme: 'arcane',
  gainDb: -1,
  tags: ['aura', 'magic', 'pulse', 'spell', 'energy'],
  labelFormat: 'Aura pulse {n}'
});
group({
  pack: 'qubodup-power-drain',
  category: 'aura',
  name: 'drain',
  files: ['qubodup-PowerDrain/ogg/qubodup-PowerDrain.ogg'],
  role: 'apply',
  theme: 'arcane',
  damageType: 'necrotic',
  gainDb: 0,
  tags: ['aura', 'drain', 'necrotic', 'debuff', 'magic'],
  label: 'Aura drain'
});

/* ------------------------------ shapeshift ------------------------------ */

group({
  pack: 'freesound-444444',
  category: 'shapeshift',
  name: 'morph',
  files: [
    { pack: 'freesound-444444', file: '444444.mp3' },
    { pack: 'freesound-472401', file: '472401.mp3' },
    { pack: 'freesound-474427', file: '474427.mp3' },
    { pack: 'freesound-238073', file: '238073.mp3' },
    { pack: 'freesound-730963', file: '730963.mp3' }
  ],
  role: 'apply',
  theme: 'necrotic',
  gainDb: -1,
  start: [4.5, 0, 29.0, 20.5, 7.0],
  seconds: 3,
  tags: ['shapeshift', 'morph', 'transform', 'beast', 'dark', 'mystical'],
  labelFormat: 'Shapeshift {n}'
});
group({
  pack: 'freesound-213509',
  category: 'shapeshift',
  name: 'squelch',
  files: [
    { pack: 'freesound-213509', file: '213509.mp3' },
    { pack: 'freesound-847400', file: '847400.mp3' },
    { pack: 'freesound-659757', file: '659757.mp3' },
    { pack: 'freesound-506665', file: '506665.mp3' }
  ],
  role: 'apply',
  theme: 'necrotic',
  gainDb: -1,
  start: [3.5, 7.5, 0, 0],
  seconds: 3,
  tags: ['shapeshift', 'squelch', 'flesh', 'dark', 'animal'],
  labelFormat: 'Shapeshift squelch {n}'
});
group({
  pack: 'freesound-442767',
  category: 'shapeshift',
  name: 'ooze',
  files: [
    { pack: 'freesound-442767', file: '442767.mp3' },
    { pack: 'freesound-568116', file: '568116.mp3' },
    { pack: 'freesound-698722', file: '698722.mp3' },
    { pack: 'freesound-735401', file: '735401.mp3' }
  ],
  role: 'apply',
  theme: 'necrotic',
  gainDb: -1,
  start: [27.0, 43.5, 9.0, 2.5],
  seconds: 3,
  tags: ['shapeshift', 'ooze', 'mystical', 'dark', 'eerie'],
  labelFormat: 'Shapeshift ooze {n}'
});

/* ------------------------------ technomagic ------------------------------ */

group({
  pack: 'faxcorp-electricity-powerup',
  category: 'technomagic',
  name: 'surge',
  files: [
    { pack: 'faxcorp-electricity-powerup', file: 'electricity-power-up.wav' },
    { pack: 'faxcorp-electricity-powerdown', file: 'electricity-power-down.wav' }
  ],
  role: 'apply',
  theme: 'electric',
  damageType: 'electric',
  gainDb: 0,
  tags: ['technomagic', 'surge', 'power', 'electric', 'energy'],
  labelFormat: 'Technomagic surge {n}'
});
group({
  pack: 'faxcorp-electricity-shield',
  category: 'technomagic',
  name: 'shield',
  files: ['electricity-shield-loop.wav'],
  role: 'apply',
  theme: 'electric',
  gainDb: -2,
  tags: ['technomagic', 'shield', 'barrier', 'electric', 'buff'],
  label: 'Technomagic shield'
});
group({
  pack: 'faxcorp-electricity-teleport',
  category: 'technomagic',
  name: 'teleport',
  files: ['electricity-teleport.wav'],
  role: 'moment',
  moment: 'recall',
  theme: 'electric',
  gainDb: 0,
  tags: ['technomagic', 'teleport', 'phase', 'electric', 'travel'],
  label: 'Technomagic teleport'
});

/* ------------------------------ realistic energy ------------------------------ */

group({
  pack: 'freesound-mains-hum',
  category: 'energy',
  name: 'mains_hum',
  files: ['733737.mp3'],
  role: 'loop',
  theme: 'electric',
  loop: true,
  gainDb: -6,
  tags: ['hum', 'mains', 'electric', 'transformer', 'realistic', 'loop'],
  label: 'Mains hum'
});
group({
  pack: 'freesound-transformer-hum',
  category: 'energy',
  name: 'transformer',
  files: ['648726.mp3'],
  role: 'loop',
  theme: 'electric',
  loop: true,
  gainDb: -6,
  tags: ['hum', 'transformer', 'electric', 'industrial', 'realistic', 'loop'],
  label: 'Transformer hum'
});
group({
  pack: 'freesound-streetlamp-hum',
  category: 'energy',
  name: 'streetlamp',
  files: ['637854.mp3'],
  role: 'loop',
  theme: 'electric',
  loop: true,
  gainDb: -8,
  start: 10,
  seconds: 12,
  tags: ['hum', 'street lamp', 'electric', 'urban', 'realistic', 'loop'],
  label: 'Street lamp hum'
});
group({
  pack: 'freesound-tesla-coil',
  category: 'energy',
  name: 'tesla',
  files: ['362975.mp3'],
  role: 'ambient',
  theme: 'electric',
  loop: true,
  gainDb: -6,
  start: 5,
  seconds: 12,
  tags: ['tesla', 'arc', 'electric', 'high voltage', 'realistic', 'loop'],
  label: 'Tesla coil'
});
group({
  pack: 'freesound-hv-discharge',
  category: 'energy',
  name: 'discharge',
  files: ['415962.mp3'],
  role: 'impact',
  theme: 'electric',
  damageType: 'electric',
  gainDb: 0,
  tags: ['discharge', 'arc', 'electric', 'high voltage', 'impact', 'realistic'],
  label: 'High-voltage discharge'
});
group({
  pack: 'freesound-348249',
  category: 'energy',
  name: 'powerdown',
  files: [
    { pack: 'freesound-348249', file: '348249.mp3' },
    { pack: 'freesound-348250', file: '348250.mp3' },
    { pack: 'freesound-348251', file: '348251.mp3' },
    { pack: 'freesound-443465', file: '443465.mp3' },
    { pack: 'freesound-169994', file: '169994.mp3' }
  ],
  role: 'moment',
  theme: 'electric',
  damageType: 'electric',
  tags: ['powerdown', 'battery', 'discharge', 'runs out', 'device', 'electric'],
  labelFormat: 'Power down {n}'
});
group({
  pack: 'freesound-jacobs-ladder',
  category: 'energy',
  name: 'arc',
  files: ['449013.mp3'],
  role: 'loop',
  theme: 'electric',
  loop: true,
  gainDb: -6,
  start: 8,
  seconds: 12,
  tags: ['arc', 'jacobs ladder', 'electric', 'realistic', 'loop'],
  label: 'Jacobs ladder arc'
});
group({
  pack: 'freesound-electric-sparks',
  category: 'energy',
  name: 'sparks',
  files: ['396470.mp3'],
  role: 'impact',
  theme: 'electric',
  damageType: 'electric',
  gainDb: -2,
  tags: ['sparks', 'electric', 'impact', 'realistic'],
  label: 'Electric sparks'
});
group({
  pack: 'freesound-breaker-switch',
  category: 'energy',
  name: 'breaker',
  files: ['131599.mp3'],
  role: 'moment',
  theme: 'electric',
  gainDb: 0,
  tags: ['breaker', 'switch', 'electric', 'power', 'realistic'],
  label: 'Breaker switch'
});
group({
  pack: 'freesound-rising-hum',
  category: 'energy',
  name: 'rising',
  files: ['616084.mp3'],
  role: 'cast',
  theme: 'electric',
  gainDb: -2,
  start: 0,
  seconds: 6,
  tags: ['rising', 'hum', 'charge', 'electric', 'realistic'],
  label: 'Rising electric hum'
});
group({
  pack: 'freesound-tesla-hum',
  category: 'energy',
  name: 'arc_hum',
  files: ['675760.mp3'],
  role: 'loop',
  theme: 'electric',
  loop: true,
  gainDb: -6,
  start: 3,
  seconds: 12,
  tags: ['tesla', 'arc', 'hum', 'electric', 'realistic', 'loop'],
  label: 'Tesla arc loop'
});

/* ------------------------------ realistic doors ------------------------------ */

group({
  pack: 'freesound-auto-door-mall',
  category: 'door',
  name: 'auto',
  files: [
    { pack: 'freesound-auto-door-mall', file: '232957.mp3' },
    { pack: 'freesound-auto-door-glass', file: '369500.mp3' },
    { pack: 'freesound-auto-door-campus', file: '377891.mp3' }
  ],
  role: 'moment',
  moment: 'door',
  theme: 'tech',
  gainDb: 0,
  tags: ['door', 'automatic', 'sliding', 'glass', 'realistic'],
  labelFormat: 'Automatic door {n}'
});
group({
  pack: 'freesound-glass-slide-1',
  category: 'door',
  name: 'slide',
  files: [
    { pack: 'freesound-glass-slide-1', file: '378865.mp3' },
    { pack: 'freesound-glass-slide-2', file: '378866.mp3' },
    { pack: 'freesound-metal-track-door', file: '509114.mp3' }
  ],
  role: 'moment',
  moment: 'door',
  theme: 'tech',
  gainDb: 0,
  start: [0, 0, 0],
  seconds: 10,
  tags: ['door', 'sliding', 'glass', 'metal', 'realistic'],
  labelFormat: 'Sliding door {n}'
});
group({
  pack: 'freesound-pressurized-door',
  category: 'door',
  name: 'airlock',
  files: [
    { pack: 'freesound-pressurized-door', file: '425090.mp3' },
    { pack: 'freesound-forgotten-airlock', file: '663390.mp3' },
    { pack: 'freesound-space-hatch', file: '402500.mp3' }
  ],
  role: 'moment',
  moment: 'door',
  theme: 'tech',
  gainDb: 0,
  start: [0, 0, 0],
  seconds: 8,
  tags: ['door', 'airlock', 'hatch', 'pressurized', 'scifi', 'realistic'],
  labelFormat: 'Airlock door {n}'
});
group({
  pack: 'freesound-hydraulic-door',
  category: 'door',
  name: 'hydraulic',
  files: [
    { pack: 'freesound-hydraulic-door', file: '841192.mp3' },
    { pack: 'freesound-hydraulic-door-2002', file: '83887.mp3' },
    { pack: 'freesound-servo-door', file: '543058.mp3' }
  ],
  role: 'moment',
  moment: 'door',
  theme: 'tech',
  gainDb: 0,
  start: [0, 0, 0],
  seconds: 8,
  tags: ['door', 'hydraulic', 'servo', 'mechanical', 'scifi', 'realistic'],
  labelFormat: 'Hydraulic door {n}'
});

/* ------------------------------ realistic misc ------------------------------ */

group({
  pack: 'freesound-metal-clank',
  category: 'misc',
  name: 'metal',
  files: [
    { pack: 'freesound-metal-clank', file: '741356.mp3' },
    { pack: 'freesound-metal-clanking', file: '864409.mp3' },
    { pack: 'freesound-metal-concrete', file: '345080.mp3' }
  ],
  role: 'impact',
  theme: 'tech',
  gainDb: -1,
  tags: ['metal', 'clank', 'foley', 'realistic'],
  labelFormat: 'Metal clank {n}'
});
group({
  pack: 'freesound-steam-release',
  category: 'misc',
  name: 'steam',
  files: [
    { pack: 'freesound-steam-release', file: '457294.mp3' },
    { pack: 'freesound-steam-hiss', file: '398077.mp3' },
    { pack: 'freesound-air-hiss', file: '234782.mp3' }
  ],
  role: 'moment',
  theme: 'tech',
  gainDb: -2,
  tags: ['steam', 'hiss', 'pressure', 'foley', 'realistic'],
  labelFormat: 'Steam release {n}'
});
group({
  pack: 'freesound-hydraulics',
  category: 'misc',
  name: 'hydraulic',
  files: ['212941.mp3'],
  role: 'ambient',
  theme: 'tech',
  gainDb: -4,
  tags: ['hydraulic', 'machine', 'foley', 'realistic'],
  label: 'Hydraulic machinery'
});
group({
  pack: 'freesound-servo-motor',
  category: 'misc',
  name: 'servo',
  files: [
    { pack: 'freesound-servo-motor', file: '723999.mp3' },
    { pack: 'freesound-servo-arm', file: '875419.mp3' },
    { pack: 'freesound-spaceship-servo', file: '675726.mp3' }
  ],
  role: 'moment',
  theme: 'tech',
  gainDb: -3,
  tags: ['servo', 'motor', 'robot', 'foley', 'realistic'],
  labelFormat: 'Servo motor {n}'
});
group({
  pack: 'freesound-latch-switch',
  category: 'misc',
  name: 'switch',
  files: [
    { pack: 'freesound-latch-switch', file: '815493.mp3' },
    { pack: 'freesound-switch-flip', file: '278205.mp3' }
  ],
  role: 'moment',
  theme: 'tech',
  gainDb: -1,
  tags: ['switch', 'latch', 'click', 'foley', 'realistic'],
  labelFormat: 'Switch {n}'
});
group({
  pack: 'freesound-crossbar-relays',
  category: 'misc',
  name: 'relay',
  files: ['513818.mp3'],
  role: 'ambient',
  theme: 'electric',
  loop: true,
  gainDb: -6,
  start: 4,
  seconds: 12,
  tags: ['relay', 'switch', 'electric', 'loop', 'realistic'],
  label: 'Relay rack'
});
group({
  pack: 'freesound-glass-breaks',
  category: 'misc',
  name: 'glass',
  files: [
    { pack: 'freesound-glass-breaks', file: '574882.mp3' },
    { pack: 'freesound-glass-break', file: '199906.mp3' },
    { pack: 'freesound-glass-shatter', file: '560768.mp3' }
  ],
  role: 'impact',
  theme: 'tech',
  gainDb: 0,
  tags: ['glass', 'break', 'shatter', 'foley', 'realistic'],
  labelFormat: 'Glass break {n}'
});
group({
  pack: 'freesound-sparks-fly',
  category: 'misc',
  name: 'sparks',
  files: [
    { pack: 'freesound-sparks-fly', file: '524589.mp3' },
    { pack: 'freesound-small-sparks', file: '655812.mp3' }
  ],
  role: 'impact',
  theme: 'electric',
  damageType: 'electric',
  gainDb: 0,
  tags: ['sparks', 'electric', 'foley', 'realistic'],
  labelFormat: 'Sparks {n}'
});

/* ------------------------------ fantasy ------------------------------ */

group({
  pack: 'freesound-magic-cast',
  category: 'fantasy',
  name: 'cast',
  files: [
    { pack: 'freesound-magic-cast', file: '864540.mp3' },
    { pack: 'freesound-magic-invocation', file: '522699.mp3' },
    { pack: 'freesound-magic-cliche', file: '817466.mp3' },
    { pack: 'freesound-fairy-dust', file: '683323.mp3' }
  ],
  role: 'cast',
  theme: 'arcane',
  gainDb: 0,
  start: [0, 0, 0, 0],
  seconds: 10,
  tags: ['fantasy', 'magic', 'spell', 'cast', 'arcane'],
  labelFormat: 'Spell cast {n}'
});
group({
  pack: 'freesound-fireball-woosh',
  category: 'fantasy',
  name: 'fire',
  files: [
    { pack: 'freesound-fireball-woosh', file: '522705.mp3' },
    { pack: 'freesound-fireball-jm', file: '346917.mp3' },
    { pack: 'freesound-fireball-explosion', file: '431174.mp3' }
  ],
  role: 'cast',
  theme: 'fire',
  damageType: 'fire',
  gainDb: 0,
  tags: ['fantasy', 'magic', 'fireball', 'fire', 'spell'],
  labelFormat: 'Fireball {n}'
});
group({
  pack: 'freesound-ice-arrow',
  category: 'fantasy',
  name: 'ice',
  files: [
    { pack: 'freesound-ice-arrow', file: '709888.mp3' },
    { pack: 'freesound-ice-freeze', file: '880760.mp3' },
    { pack: 'freesound-ice-spell', file: '160420.mp3' }
  ],
  role: 'cast',
  theme: 'ice',
  damageType: 'cold',
  gainDb: 0,
  tags: ['fantasy', 'magic', 'ice', 'frost', 'spell'],
  labelFormat: 'Ice spell {n}'
});
group({
  pack: 'freesound-electro-hit',
  category: 'fantasy',
  name: 'lightning',
  files: ['535955.mp3'],
  role: 'cast',
  theme: 'electric',
  damageType: 'electric',
  gainDb: 0,
  tags: ['fantasy', 'magic', 'lightning', 'electric', 'spell'],
  label: 'Lightning spell'
});
group({
  pack: 'freesound-portal-gate',
  category: 'fantasy',
  name: 'portal',
  files: [
    { pack: 'freesound-portal-gate', file: '768664.mp3' },
    { pack: 'freesound-portal-sfx', file: '647448.mp3' },
    { pack: 'freesound-air-portal', file: '329028.mp3' }
  ],
  role: 'moment',
  moment: 'recall',
  theme: 'arcane',
  gainDb: 0,
  start: [0, 0, 0],
  seconds: 10,
  tags: ['fantasy', 'magic', 'portal', 'warp', 'arcane'],
  labelFormat: 'Portal {n}'
});
group({
  pack: 'freesound-invisibility',
  category: 'fantasy',
  name: 'enchant',
  files: [
    { pack: 'freesound-invisibility', file: '467697.mp3' },
    { pack: 'freesound-misty-step', file: '516081.mp3' },
    { pack: 'freesound-chronomancy', file: '467693.mp3' },
    { pack: 'freesound-dispell', file: '817464.mp3' }
  ],
  role: 'apply',
  theme: 'arcane',
  gainDb: 0,
  start: [0, 0, 0, 0],
  seconds: 12,
  tags: ['fantasy', 'magic', 'enchant', 'spell', 'arcane'],
  labelFormat: 'Enchantment {n}'
});
group({
  pack: 'freesound-fairy',
  category: 'fantasy',
  name: 'ambient',
  files: [
    { pack: 'freesound-fairy', file: '410259.mp3' },
    { pack: 'freesound-arcane-temple', file: '351900.mp3' },
    { pack: 'freesound-arcane-chant', file: '553453.mp3' }
  ],
  role: 'ambient',
  theme: 'arcane',
  loop: true,
  gainDb: -8,
  start: [2, 20, 10],
  seconds: 12,
  tags: ['fantasy', 'magic', 'arcane', 'ambient', 'loop'],
  labelFormat: 'Arcane ambience {n}'
});
group({
  pack: 'freesound-creation-blast',
  category: 'fantasy',
  name: 'blast',
  files: [
    { pack: 'freesound-creation-blast', file: '814044.mp3' },
    { pack: 'freesound-fantasy-implosion', file: '814047.mp3' },
    { pack: 'freesound-mirror-blast', file: '814051.mp3' }
  ],
  role: 'cast',
  theme: 'arcane',
  damageType: 'force',
  gainDb: 0,
  start: [0, 0, 0],
  seconds: 8,
  tags: ['fantasy', 'magic', 'blast', 'spell', 'arcane'],
  labelFormat: 'Magic blast {n}'
});

/* ------------------------------ melee ------------------------------ */

group({
  pack: 'oga-150-combat',
  category: 'melee',
  name: 'claw',
  files: [
    { pack: 'oga-150-combat', file: '01_combat_melee/knife_slice_48kHz_16bit_0.51s_9438a1db_s03.wav' },
    { pack: 'oga-150-combat', file: '01_combat_melee/knife_slice2_48kHz_16bit_0.56s_d1b73212_s03.wav' },
    { pack: 'oga-rpg-sound-pack', file: 'RPG Sound Pack/battle/swing.wav' },
    { pack: 'oga-150-combat', file: '01_combat_melee/impact_punch_medium_000_48kHz_16bit_0.36s_bd322da3_s02.wav' },
    { pack: 'oga-150-combat', file: '01_combat_melee/impact_punch_medium_002_48kHz_16bit_0.42s_212c5895_s02.wav' },
    { pack: 'oga-150-combat', file: '01_combat_melee/Impact_01_s01.wav' }
  ],
  role: 'creature',
  theme: 'nature',
  damageType: 'slashing',
  tags: ['melee', 'claw', 'slash', 'rake', 'beast', 'creature'],
  labelFormat: 'Claw {n}'
});
group({
  pack: 'oga-80-creature-2',
  category: 'melee',
  name: 'bite',
  files: [
    { pack: 'freesound-467701', file: '467701.mp3' },
    { pack: 'freesound-27476', file: '27476.mp3' },
    { pack: 'freesound-457475', file: '457475.mp3' },
    { pack: 'oga-80-creature-2', file: 'attack_02.ogg' },
    { pack: 'oga-80-creature-2', file: 'attack_04.ogg' },
    { pack: 'oga-80-creature-2', file: 'monster_19.ogg' }
  ],
  role: 'creature',
  theme: 'nature',
  damageType: 'piercing',
  tags: ['melee', 'bite', 'chomp', 'fangs', 'animal', 'creature'],
  labelFormat: 'Bite {n}'
});
group({
  pack: 'oga-150-combat',
  category: 'melee',
  name: 'sting',
  files: [
    { pack: 'oga-150-combat', file: '01_combat_melee/SmallImpact_01_s01.wav' },
    { pack: 'oga-150-combat', file: '01_combat_melee/SmallImpact_02_s01.wav' },
    { pack: 'oga-150-combat', file: '01_combat_melee/SmallImpact_03_s01.wav' },
    { pack: 'oga-150-combat', file: '01_combat_melee/Impact_01_s01.wav' }
  ],
  role: 'creature',
  theme: 'nature',
  damageType: 'piercing',
  tags: ['melee', 'sting', 'insect', 'venom', 'bug', 'creature'],
  labelFormat: 'Sting {n}'
});
group({
  pack: 'freesound-455549',
  category: 'melee',
  name: 'maul',
  files: [
    { pack: 'freesound-455549', file: '455549.mp3' },
    { pack: 'freesound-519600', file: '519600.mp3' },
    { pack: 'freesound-439441', file: '439441.mp3' },
    { pack: 'oga-80-creature-2', file: 'attack_02.ogg' },
    { pack: 'oga-80-creature-2', file: 'attack_04.ogg' },
    { pack: 'oga-150-combat', file: '01_combat_melee/knife_slice2_48kHz_16bit_0.56s_d1b73212_s03.wav' }
  ],
  role: 'creature',
  theme: 'nature',
  damageType: 'blunt',
  start: [17, 6, 0, 0, 0, 0],
  seconds: 4,
  tags: ['melee', 'maul', 'bear', 'fang', 'claw', 'creature'],
  labelFormat: 'Maul {n}'
});
group({
  pack: 'oga-75-breaking',
  category: 'melee',
  name: 'crush',
  files: [
    { pack: 'oga-75-breaking', file: 'bfh1_rock_breaking_01.ogg' },
    { pack: 'oga-75-breaking', file: 'bfh1_rock_breaking_02.ogg' },
    { pack: 'oga-75-breaking', file: 'bfh1_rock_breaking_03.ogg' },
    { pack: 'oga-breaking-rock', file: 'breaking-rock.ogg' },
    { pack: 'oga-various-break-stone', file: 'various-break-stone.wav' },
    { pack: 'oga-various-crush', file: 'various-crush.wav' }
  ],
  role: 'impact',
  theme: 'nature',
  damageType: 'blunt',
  tags: ['melee', 'crush', 'rock', 'stone', 'break'],
  labelFormat: 'Crush {n}'
});

/* ------------------------------ gas ------------------------------ */

group({
  pack: 'freesound-452651',
  category: 'gas',
  name: 'fill',
  files: [
    { pack: 'freesound-452651', file: '452651.mp3' },
    { pack: 'freesound-140578', file: '140578.mp3' },
    { pack: 'freesound-382268', file: '382268.mp3' }
  ],
  role: 'apply',
  theme: 'air',
  start: [27.5, 0.3, 4.0],
  seconds: 3,
  tags: ['gas', 'fill', 'tank', 'canister', 'fuel'],
  labelFormat: 'Gas fill {n}'
});
group({
  pack: 'oga-compressed-gas-leak',
  category: 'gas',
  name: 'release',
  files: [
    { pack: 'oga-compressed-gas-leak', file: 'compressed-gas-leak.ogg' },
    { pack: 'freesound-457294', file: '457294.mp3' },
    { pack: 'freesound-393901', file: '393901.mp3' },
    { pack: 'oga-steam-release', file: 'steam hisses - Marker #1.wav' }
  ],
  role: 'moment',
  theme: 'air',
  start: [0, 7.5, 0, 0],
  seconds: 4,
  tags: ['gas', 'release', 'hiss', 'leak', 'consume'],
  labelFormat: 'Gas release {n}'
});
group({
  pack: 'freesound-396492',
  category: 'gas',
  name: 'refuel',
  files: [
    { pack: 'freesound-396492', file: '396492.mp3' },
    { pack: 'freesound-750486', file: '750486.mp3' },
    { pack: 'freesound-382268', file: '382268.mp3' }
  ],
  role: 'moment',
  theme: 'tech',
  start: [30, 0, 4.0],
  seconds: 5,
  tags: ['gas', 'refuel', 'fuel', 'pump', 'vehicle'],
  labelFormat: 'Refuel {n}'
});

/* ------------------------------ bear ------------------------------ */

group({
  pack: 'freesound-763026',
  category: 'bear',
  name: 'growl',
  files: [
    { pack: 'freesound-763026', file: '763026.mp3' },
    { pack: 'freesound-519599', file: '519599.mp3' },
    { pack: 'freesound-728102', file: '728102.mp3' }
  ],
  role: 'creature',
  theme: 'nature',
  start: [0, 9.5, 0],
  seconds: 4,
  tags: ['bear', 'growl', 'beast', 'warning', 'creature'],
  labelFormat: 'Bear growl {n}'
});
group({
  pack: 'freesound-439441',
  category: 'bear',
  name: 'roar',
  files: [
    { pack: 'freesound-439441', file: '439441.mp3' },
    { pack: 'freesound-728101', file: '728101.mp3' },
    { pack: 'freesound-170454', file: '170454.mp3' }
  ],
  role: 'creature',
  theme: 'nature',
  damageType: 'sonic',
  start: [0, 0, 7.5],
  seconds: 5,
  tags: ['bear', 'roar', 'beast', 'intimidate', 'creature'],
  labelFormat: 'Bear roar {n}'
});
group({
  pack: 'freesound-519600',
  category: 'bear',
  name: 'attack',
  files: [
    { pack: 'freesound-519600', file: '519600.mp3' },
    { pack: 'freesound-455549', file: '455549.mp3' },
    { pack: 'freesound-77637', file: '77637.mp3' }
  ],
  role: 'creature',
  theme: 'nature',
  damageType: 'blunt',
  start: [6, 17, 0],
  seconds: 4,
  tags: ['bear', 'attack', 'charge', 'maul', 'creature'],
  labelFormat: 'Bear attack {n}'
});

/* ------------------------------ rest ------------------------------ */

group({
  pack: 'freesound-862788',
  category: 'rest',
  name: 'sleep',
  files: [
    { pack: 'freesound-862788', file: '862788.mp3' },
    { pack: 'freesound-116801', file: '116801.mp3' },
    { pack: 'freesound-273643', file: '273643.mp3' }
  ],
  role: 'ambient',
  theme: 'arcane',
  loop: true,
  gainDb: -8,
  start: [8, 8, 8],
  seconds: 12,
  fadeMs: 500,
  tags: ['rest', 'sleep', 'dream', 'ambient', 'loop'],
  labelFormat: 'Sleep {n}'
});
group({
  pack: 'freesound-657367',
  category: 'rest',
  name: 'music',
  files: [
    { pack: 'freesound-657367', file: '657367.mp3' },
    { pack: 'freesound-659251', file: '659251.mp3' },
    { pack: 'freesound-441969', file: '441969.mp3' },
    { pack: 'freesound-315706', file: '315706.mp3' },
    { pack: 'freesound-55954', file: '55954.mp3' },
    { pack: 'freesound-159136', file: '159136.mp3' }
  ],
  role: 'ambient',
  theme: 'arcane',
  gainDb: -8,
  start: [0, 0, 0, 0, 0, 0],
  seconds: 6,
  tags: ['rest', 'music', 'sleep', 'theme', 'short'],
  labelFormat: 'Rest music {n}'
});
group({
  pack: 'freesound-657367',
  category: 'rest',
  name: 'music_short',
  files: [
    { pack: 'freesound-657367', file: '657367.mp3' },
    { pack: 'freesound-659251', file: '659251.mp3' },
    { pack: 'freesound-441969', file: '441969.mp3' },
    { pack: 'freesound-315706', file: '315706.mp3' },
    { pack: 'freesound-55954', file: '55954.mp3' },
    { pack: 'freesound-159136', file: '159136.mp3' }
  ],
  role: 'ambient',
  theme: 'arcane',
  gainDb: -8,
  start: [0.25, 9.0, 13.0, 0, 0.5, 0],
  seconds: 2,
  tags: ['rest', 'music', 'sleep', 'theme', 'short', '2 second'],
  labelFormat: 'Rest music short {n}'
});
group({
  pack: 'freesound-660298',
  category: 'rest',
  name: 'short',
  files: [
    { pack: 'freesound-660298', file: '660298.mp3' },
    { pack: 'freesound-453784', file: '453784.mp3' },
    { pack: 'freesound-695769', file: '695769.mp3' }
  ],
  role: 'ambient',
  theme: 'fire',
  loop: true,
  gainDb: -10,
  start: [8, 8, 8],
  seconds: 12,
  fadeMs: 500,
  tags: ['rest', 'short rest', 'campfire', 'ambient', 'loop'],
  labelFormat: 'Short rest {n}'
});
group({
  pack: 'freesound-695769',
  category: 'rest',
  name: 'long',
  files: [
    { pack: 'freesound-695769', file: '695769.mp3' },
    { pack: 'freesound-573336', file: '573336.mp3' },
    { pack: 'freesound-564436', file: '564436.mp3' },
    { pack: 'freesound-441969', file: '441969.mp3' }
  ],
  role: 'ambient',
  theme: 'nature',
  loop: true,
  gainDb: -10,
  start: [8, 8, 8, 0],
  seconds: 12,
  fadeMs: 500,
  tags: ['rest', 'long rest', 'night', 'ambient', 'loop'],
  labelFormat: 'Long rest {n}'
});

/* ------------------------------ generated extra groups ------------------------------ */

for (const spec of extraGroups) group(spec);
for (const spec of shortGroups) group(spec);
for (const spec of packGroups) group(spec);
for (const spec of packShortGroups) group(spec);

/* ------------------------------ processing ------------------------------ */

const LIMIT_SECONDS = 6;

function sourceFile(entry) {
  const dir = PACK_DIRS[entry.pack];
  const file = path.join(dir, entry.source);
  if (!fs.existsSync(file)) throw new Error(`missing source: ${entry.pack}/${entry.source}`);
  return file;
}

/**
 * A short, seamless window of a geiger recording: starts and ends in the gaps between clicks, so the
 * loop does not cut one in half. Aimed at about two seconds, never shorter than 1.2 s or longer than
 * 2.5 s.
 */
function geigerWindow(file) {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'silencedetect=n=-35dB:d=0.05', '-f', 'null', '-'], {
    encoding: 'utf8'
  });
  const lines = `${result.stderr ?? ''}`.split('\n');
  const gaps = [];
  let open = null;
  for (const line of lines) {
    const start = line.match(/silence_start:\s*(-?[\d.]+)/);
    if (start) open = Number(start[1]);
    const end = line.match(/silence_end:\s*(-?[\d.]+)/);
    if (end && open != null) {
      gaps.push({ start: open, end: Number(end[1]) });
      open = null;
    }
  }
  const begin = gaps.find(gap => gap.end >= 0.8 && gap.start <= 2.2)?.end ?? 1.2;
  const finish = gaps.find(gap => gap.start > begin + 1.2);
  let end = finish ? finish.start : begin + 2;
  if (end - begin > 2.5) end = begin + 2.5;
  if (end - begin < 1.2) end = begin + 1.2;
  return { start: Number(begin.toFixed(3)), seconds: Number((end - begin).toFixed(3)) };
}

function toWav(entry, source) {
  const filters = [];
  if (entry.start != null) filters.push(`atrim=start=${entry.start}:end=${entry.start + entry.seconds}`);
  if (entry.trim) {
    filters.push(
      'silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB:detection=peak',
      'areverse',
      'silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB:detection=peak',
      'areverse'
    );
  }
  const duration = Number(probe(source));
  if (!entry.loop && !entry.seconds && duration > LIMIT_SECONDS) filters.push(`atrim=0:${LIMIT_SECONDS}`);
  const out = path.join(TMP, `${entry.id}.wav`);
  run('ffmpeg', ['-y', '-loglevel', 'error', '-i', source, ...(filters.length ? ['-af', filters.join(',')] : []), '-ac', '1', '-ar', '44100', out]);
  return out;
}

/** RMS and sample peak of a file, in dBFS (astats prints the summary twice). */
function stats(file) {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'astats=metadata=1:reset=0', '-f', 'null', '-'], {
    encoding: 'utf8'
  });
  const text = `${result.stderr ?? ''}`;
  const rms = [...text.matchAll(/RMS level dB:\s+(-?[\d.]+|-inf)/g)].pop();
  const peak = [...text.matchAll(/Peak level dB:\s+(-?[\d.]+|-inf)/g)].pop();
  return {
    rmsDb: rms ? Number(rms[1]) : null,
    peakDb: peak ? Number(peak[1]) : null
  };
}

/**
 * Levels: a one-shot is brought to a -2 dBFS peak (its own energy then decides how loud it feels),
 * a loop to -24 dBFS RMS (a hum held at peak level would bury everything else), never above -2 peak.
 */
function normalize(entry, wav) {
  const measured = stats(wav);
  if (measured.peakDb == null || !Number.isFinite(measured.peakDb)) return wav;
  let gain = entry.loop ? -24 - (measured.rmsDb ?? measured.peakDb) : -2 - measured.peakDb;
  if (measured.peakDb + gain > -2) gain = -2 - measured.peakDb;
  if (Math.abs(gain) < 0.2) return wav;
  const out = path.join(TMP, `${entry.id}.norm.wav`);
  run('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-af', `volume=${gain.toFixed(2)}dB`, '-ac', '1', '-ar', '44100', out]);
  fs.rmSync(wav, { force: true });
  return out;
}

/**
 * Caps perceived loudness (integrated LUFS) without boosting. Peak/RMS normalisation alone lets a
 * dense, heavily compressed clip feel much louder than its peak suggests.
 */
function capLoudness(entry, wav) {
  if (entry.maxLufs == null) return wav;
  const loud = measure(wav);
  if (!Number.isFinite(loud.lufs) || loud.lufs <= entry.maxLufs) return wav;
  const gain = entry.maxLufs - loud.lufs;
  const out = path.join(TMP, `${entry.id}.lufs.wav`);
  run('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-af', `volume=${gain.toFixed(2)}dB`, '-ac', '1', '-ar', '44100', out]);
  fs.rmSync(wav, { force: true });
  return out;
}

function encode(entry, wav) {
  const seconds = Number(probe(wav));
  const out = path.join(AUDIO, `${entry.category}/${entry.name}_${String(entry.variant).padStart(2, '0')}.ogg`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  let input = wav;
  if (entry.fadeMs && entry.loop) {
    const fade = Math.min(entry.fadeMs / 1000, seconds / 4);
    input = path.join(TMP, `${entry.id}.fade.wav`);
    run('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-i',
      wav,
      '-af',
      `afade=t=in:st=0:d=${fade.toFixed(3)},afade=t=out:st=${(seconds - fade).toFixed(3)}:d=${fade.toFixed(3)}`,
      '-ac',
      '1',
      '-ar',
      '44100',
      input
    ]);
  }
  run('oggenc', ['--quiet', '--quality', '4', '--output', out, input]);
  fs.rmSync(input, { force: true });
  return out;
}

function measure(file) {
  const result = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
    { encoding: 'utf8' }
  );
  const text = `${result.stderr ?? ''}`;
  const integrated = [...text.matchAll(/I:\s+(-?[\d.]+|-inf) LUFS/g)].pop();
  const truePeak = [...text.matchAll(/Peak:\s+(-?[\d.]+|-inf) dBFS/g)].pop();
  return {
    lufs: integrated && integrated[1] !== '-inf' ? Number(integrated[1]) : null,
    truePeakDb: truePeak && truePeak[1] !== '-inf' ? Number(truePeak[1]) : null
  };
}

/* ------------------------------ main ------------------------------ */

function main() {
  fs.mkdirSync(TMP, { recursive: true });
  const built = [];

  // Positional arguments limit a rebuild to those categories or groups, leaving the rest of the
  // catalogue and its existing files untouched: `node tools/build.mjs fire water`.
  const wanted = process.argv.slice(2).filter(arg => !arg.startsWith('-'));
  const categoriesWanted = new Set(wanted.filter(arg => !arg.includes('.')));
  const groupsWanted = new Set(wanted.filter(arg => arg.includes('.')));
  const selected = wanted.length
    ? entries.filter(entry => categoriesWanted.has(entry.category) || groupsWanted.has(`${entry.category}.${entry.name}`))
    : entries;
  if (!selected.length) throw new Error(`no entry matches ${wanted.join(', ')}`);

  selected.forEach((entry, index) => {
    entry.id = `sse.${entry.category}.${entry.name}.${String(entry.variant).padStart(2, '0')}`;
    // Slices share a source file: keep each variant's own offset
    if (Array.isArray(entry.start)) entry.start = entry.start[entry.variant - 1];
    const groupId = `${entry.category}.${entry.name}`;
    const { facets, extra } = facetsOf(TAGS, groupId);
    const groups = groupsOf(TAGS, facets, entry.category);
    const source = sourceFile(entry);
    if (entry.slice === 'geiger') {
      const window = geigerWindow(source);
      entry.start = window.start;
      entry.seconds = window.seconds;
    }
    const processed = capLoudness(entry, normalize(entry, toWav(entry, source)));
    const ogg = encode(entry, processed);
    const relative = path.relative(ROOT, ogg).split(path.sep).join('/');
    const fileBytes = fs.readFileSync(ogg);
    const sourceBytes = fs.readFileSync(source);
    const duration = Number(probe(ogg));
    const loud = measure(ogg);
    const level = stats(ogg);
    fs.rmSync(processed, { force: true });
    built.push({
      id: entry.id,
      file: relative,
      category: entry.category,
      group: groupId,
      variant: entry.variant,
      label: entry.label,
      role: entry.role,
      facets,
      groups,
      extra,
      tags: flatTags(facets, extra, entry.category),
      theme: entry.theme,
      damageType: entry.damageType,
      weaponKind: entry.weaponKind,
      tech: facets.tech,
      moment: entry.moment,
      loop: entry.loop,
      fadeMs: entry.fadeMs,
      playback: entry.playback,
      cooldownMs: entry.cooldownMs,
      gainDb: entry.gainDb,
      duration: Number(duration.toFixed(3)),
      lufs: loud.lufs,
      peakDb: level.peakDb,
      rmsDb: level.rmsDb,
      truePeakDb: loud.truePeakDb,
      bytes: fileBytes.length,
      sha256: sha256(fileBytes),
      source: {
        pack: SOURCES.find(s => s.slug === entry.pack)?.pack ?? entry.pack,
        packSlug: entry.pack,
        archive: PACK_ARCHIVE[entry.pack],
        originalFile: entry.source,
        originalSha256: sha256(sourceBytes),
        page: SOURCES.find(s => s.slug === entry.pack)?.page ?? '',
        licence: 'CC0-1.0',
        attributionRequired: false
      }
    });
    process.stdout.write(`\r${index + 1}/${selected.length} ${entry.id.padEnd(30)}`);
  });

  // A partial build keeps the sounds outside the requested categories/groups, and their files,
  // exactly as they were.
  const manifestFile = path.join(ROOT, 'audio-index.json');
  let sounds = built;
  if (wanted.length && fs.existsSync(manifestFile)) {
    const previous = JSON.parse(fs.readFileSync(manifestFile, 'utf8')).sounds ?? [];
    const kept = previous.filter(
      sound => !categoriesWanted.has(sound.category) && !groupsWanted.has(sound.group)
    );
    sounds = [...kept, ...built];
  }

  const categories = {};
  for (const sound of sounds) categories[sound.category] = (categories[sound.category] ?? 0) + 1;

  const manifest = {
    version: '1',
    namespace: 'sse',
    idPrefix: 'sse.',
    tagVocabulary: 'tags.json',
    generated: new Date().toISOString().slice(0, 10),
    licence: 'CC0-1.0',
    format: { codec: 'vorbis', sampleRate: 44100, channels: 1, quality: 4, oneShotPeakDb: -2, loopRmsDb: -24, loopPeakCapDb: -2 },
    count: sounds.length,
    categories,
    sounds
  };
  fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`\n${built.length} built, ${sounds.length} sounds in ${Object.keys(categories).length} categories`);
}

main();
