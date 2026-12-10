#!/usr/bin/env node
/**
 * Builds the sound library and its catalogue.
 *
 * Every entry below names a source file, the category and name it goes under in the library, and
 * the data the system reads later (role, theme, damage type, weapon kind, tech tier, loop…).
 *
 * The source files are processed to mono 44.1 kHz Vorbis. One-shots are peak-normalised to -2 dBFS,
 * loops to -24 dBFS RMS (never above -2 peak), trimmed (one-shots) or faded and left long (loops).
 * The catalogue records the measured levels, the duration, the hash of the built file and the hash of
 * the source it came from.
 *
 *   node tools/build.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { facetsOf, groupsOf, flatTags } from './lib/tags.mjs';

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
  'freesound-geiger-hotspot': path.join(ROOT, 'raw', 'freesound')
};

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
  labelFormat = ''
}) {
  files.forEach((file, index) => {
    entries.push({
      pack,
      source: file,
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
      slice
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
  pack: 'kenney-digital-sfx',
  category: 'energy',
  name: 'charge',
  files: ['phaserUp1.mp3', 'phaserUp2.mp3', 'phaserDown1.mp3', 'phaserDown2.mp3'],
  role: 'cast',
  tags: ['charge', 'phaser', 'energy', 'weapon', 'futuristic'],
  gainDb: 0,
  labelFormat: 'Energy charge {n}'
});
group({
  pack: 'kenney-digital-sfx',
  category: 'energy',
  name: 'zap',
  files: ['zap1.mp3', 'zap2.mp3', 'zapTwoTone.mp3'],
  role: 'impact',
  theme: 'electric',
  damageType: 'sonic',
  tags: ['zap', 'electric', 'energy', 'shock'],
  gainDb: 1,
  labelFormat: 'Energy zap {n}'
});
group({
  pack: 'kenney-digital-sfx',
  category: 'energy',
  name: 'powerup',
  files: ['powerUp1.mp3', 'powerUp2.mp3', 'powerUp3.mp3', 'powerUp4.mp3'],
  role: 'apply',
  tags: ['power up', 'device', 'energy', 'machine'],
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

  entries.forEach((entry, index) => {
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
    const processed = normalize(entry, toWav(entry, source));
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
    process.stdout.write(`\r${index + 1}/${entries.length} ${entry.id.padEnd(30)}`);
  });

  const categories = {};
  for (const sound of built) categories[sound.category] = (categories[sound.category] ?? 0) + 1;

  const manifest = {
    version: '1',
    namespace: 'sse',
    idPrefix: 'sse.',
    tagVocabulary: 'tags.json',
    generated: new Date().toISOString().slice(0, 10),
    licence: 'CC0-1.0',
    format: { codec: 'vorbis', sampleRate: 44100, channels: 1, quality: 4, oneShotPeakDb: -2, loopRmsDb: -24, loopPeakCapDb: -2 },
    count: built.length,
    categories,
    sounds: built
  };
  fs.writeFileSync(path.join(ROOT, 'audio-index.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`\n${built.length} sounds in ${Object.keys(categories).length} categories`);
}

main();
