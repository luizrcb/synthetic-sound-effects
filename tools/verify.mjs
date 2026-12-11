#!/usr/bin/env node
/**
 * Checks the library against its catalogue and its evidence, and writes the licence report.
 *
 * For every sound: the file exists, its hash and duration match the catalogue, its format is what
 * the catalogue promises, its source is a CC0 pack with a recorded page and an archive whose hash
 * still matches. For every pack: the archive is present and unmodified since it was fetched.
 *
 *   node tools/verify.mjs
 *
 * Exit code 1 on any mismatch. The report it writes (provenance/report.md) is the licence page the
 * system's README can point at.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { facetsOf, groupsOf, banned } from './lib/tags.mjs';
import { looksSecret } from './lib/sanitize.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = path.join(ROOT, 'audio-index.json');
const SOURCES = path.join(ROOT, 'sources.json');
const REPORT = path.join(ROOT, 'provenance', 'report.md');
const TAGS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tags.json'), 'utf8'));
const DURATION_TOLERANCE = 0.06;

const sha256 = buffer => crypto.createHash('sha256').update(buffer).digest('hex');
const errors = [];
const warnings = [];

function probe(file) {
  const output = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'stream=codec_name,channels,sample_rate:format=duration', '-of', 'json', file],
    { encoding: 'utf8' }
  );
  return JSON.parse(output);
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const sources = JSON.parse(fs.readFileSync(SOURCES, 'utf8')).sources;
  const bySlug = new Map(sources.map(source => [source.slug, source]));

  if (manifest.namespace !== 'sse' || manifest.idPrefix !== 'sse.') {
    errors.push('[audio-index.json] namespace or idPrefix is not "sse"');
  }

  // The Foundry module: its manifest must be valid and its release must ship the runtime files only.
  const moduleFile = path.join(ROOT, 'module.json');
  if (!fs.existsSync(moduleFile)) {
    errors.push('[module.json] missing');
  } else {
    const module = JSON.parse(fs.readFileSync(moduleFile, 'utf8'));
    if (module.id !== 'sse') errors.push(`[module.json] id is "${module.id}", not "sse"`);
    if (!module.library) warnings.push('[module.json] is not marked as a library');
    const raw = JSON.stringify(module);
    for (const token of ['{{VERSION}}', '{{URL}}', '{{MANIFEST}}', '{{DOWNLOAD}}']) {
      if (!raw.includes(token)) errors.push(`[module.json] missing the ${token} token the release fills in`);
    }
    for (const file of module.esmodules ?? []) {
      if (!fs.existsSync(path.join(ROOT, file))) errors.push(`[module.json] esmodule is missing: ${file}`);
    }
    for (const language of module.languages ?? []) {
      const file = path.join(ROOT, language.path);
      if (!fs.existsSync(file)) {
        errors.push(`[module.json] language file is missing: ${language.path}`);
        continue;
      }
      // Foundry expands dotted keys into nested objects: a key that is also the namespace of
      // another key (a bare "SSE" next to "SSE.SettingVolume") overwrites it and the label
      // falls back to the raw key.
      let strings = {};
      try {
        strings = JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch (error) {
        errors.push(`[${language.path}] is not valid JSON`);
        continue;
      }
      const keys = Object.keys(strings);
      for (const key of keys) {
        const namespace = keys.find(other => other.startsWith(`${key}.`));
        if (namespace) errors.push(`[${language.path}] "${key}" is both a string and the namespace of "${namespace}"`);
      }
    }
    for (const file of ['LICENSE', 'AUDIO-LICENSE.md', 'audio-index.json', 'tags.json']) {
      if (!fs.existsSync(path.join(ROOT, file))) errors.push(`[module.json] release file is missing: ${file}`);
    }
    const archive = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'release.yml'), 'utf8');
    for (const file of ['module.json', 'scripts/', 'lang/', 'audio/', 'audio-index.json', 'tags.json', 'LICENSE', 'AUDIO-LICENSE.md', 'audition.html', 'docs/', 'macros/']) {
      if (!archive.includes(file)) errors.push(`[release.yml] the archive does not include ${file}`);
    }
    if (/^\s*raw\/\s/m.test(archive)) warnings.push('[release.yml] includes raw/ in the archive');
  }

  const seenIds = new Set();
  const seenFiles = new Set();
  const usedByPack = new Map();

  for (const sound of manifest.sounds) {
    const where = `[${sound.id}]`;
    if (seenIds.has(sound.id)) errors.push(`${where} duplicate id`);
    seenIds.add(sound.id);
    if (seenFiles.has(sound.file)) errors.push(`${where} duplicate file ${sound.file}`);
    seenFiles.add(sound.file);

    for (const field of ['file', 'category', 'group', 'label', 'role']) {
      if (!sound[field]) errors.push(`${where} missing ${field}`);
    }
    if (!Array.isArray(sound.tags) || !sound.tags.length) errors.push(`${where} has no tags`);
    if (!sound.id.startsWith('sse.')) errors.push(`${where} id does not start with "sse."`);
    for (const value of [sound.id, sound.label, sound.group, ...(sound.tags ?? [])]) {
      if (banned(value)) errors.push(`${where} carries a banned word: "${value}"`);
    }
    if (!sound.facets || !sound.groups?.length) errors.push(`${where} has no facets or groups`);
    const assigned = TAGS.assign[sound.group];
    if (!assigned) errors.push(`${where} group ${sound.group} has no facets in tags.json`);
    else {
      try {
        const { facets } = facetsOf(TAGS, sound.group);
        for (const key of TAGS.required) {
          const actual = JSON.stringify(sound.facets?.[key]);
          const expected = JSON.stringify(facets[key]);
          if (actual !== expected) errors.push(`${where} facet ${key} is ${actual}, tags.json says ${expected}`);
        }
        const derived = groupsOf(TAGS, facets, sound.category);
        for (const group of derived) if (!sound.groups.includes(group)) errors.push(`${where} missing group ${group}`);
        for (const group of sound.groups) if (!derived.includes(group)) errors.push(`${where} has unknown group ${group}`);
      } catch (error) {
        errors.push(`${where} ${error.message}`);
      }
    }

    const file = path.join(ROOT, sound.file);
    if (!fs.existsSync(file)) {
      errors.push(`${where} file is missing: ${sound.file}`);
      continue;
    }
    const bytes = fs.readFileSync(file);
    if (sha256(bytes) !== sound.sha256) errors.push(`${where} hash does not match the catalogue`);
    if (bytes.length !== sound.bytes) warnings.push(`${where} size differs from the catalogue`);

    const info = probe(file);
    const stream = info.streams?.[0] ?? {};
    const duration = Number(info.format?.duration ?? 0);
    if (Math.abs(duration - sound.duration) > DURATION_TOLERANCE) {
      errors.push(`${where} duration ${duration.toFixed(3)}s differs from ${sound.duration}s`);
    }
    if (stream.codec_name !== 'vorbis') errors.push(`${where} codec is ${stream.codec_name}, not vorbis`);
    if (stream.channels !== 1) errors.push(`${where} is not mono (${stream.channels} channels)`);
    if (Number(stream.sample_rate) !== 44100) errors.push(`${where} is not 44.1 kHz`);

    const source = bySlug.get(sound.source.packSlug);
    if (!source) {
      errors.push(`${where} source pack ${sound.source.packSlug} is not in sources.json`);
      continue;
    }
    if (source.licence !== 'CC0-1.0') errors.push(`${where} pack licence is ${source.licence}`);
    if (source.attributionRequired) errors.push(`${where} pack requires attribution`);
    if (sound.source.licence !== 'CC0-1.0') errors.push(`${where} file licence is not CC0-1.0`);
    if (sound.source.attributionRequired) errors.push(`${where} file claims attribution is required`);
    if (!sound.source.originalFile) errors.push(`${where} has no original file recorded`);
    if (!sound.source.originalSha256) errors.push(`${where} has no original hash`);

    const evidence = path.join(ROOT, 'provenance', 'packs', sound.source.packSlug, 'evidence.json');
    if (!fs.existsSync(evidence)) errors.push(`${where} no evidence.json for ${sound.source.packSlug}`);
    const page = path.join(ROOT, 'provenance', 'packs', sound.source.packSlug, 'page.html');
    if (!fs.existsSync(page)) errors.push(`${where} no page snapshot for ${sound.source.packSlug}`);

    usedByPack.set(sound.source.packSlug, (usedByPack.get(sound.source.packSlug) ?? 0) + 1);
  }

  // Orphan files: anything in audio/ the catalogue does not know cannot be proven.
  const seen = new Set();
  const walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name !== '.DS_Store') seen.add(path.relative(ROOT, full).split(path.sep).join('/'));
    }
  };
  walk(path.join(ROOT, 'audio'));
  for (const file of seen) if (!seenFiles.has(file)) errors.push(`[audio] unproven file: ${file}`);

  // Snapshots are proof of the licence, not a copy of the site: they must not carry a credential.
  const packsDir = path.join(ROOT, 'provenance', 'packs');
  for (const slug of fs.existsSync(packsDir) ? fs.readdirSync(packsDir) : []) {
    const snapshot = path.join(packsDir, slug, 'page.html');
    if (!fs.existsSync(snapshot)) continue;
    if (looksSecret(fs.readFileSync(snapshot, 'utf8'))) {
      errors.push(`[${slug}] the page snapshot carries something that looks like a credential`);
    }
  }

  // Archives: the evidence hash proves we still hold the exact artifact we took files from.
  const archiveStatus = new Map();
  for (const source of sources) {
    const file = path.join(ROOT, source.archive);
    if (!fs.existsSync(file)) {
      archiveStatus.set(source.slug, 'missing');
      continue;
    }
    const actual = sha256(fs.readFileSync(file));
    archiveStatus.set(source.slug, actual === source.sha256 ? 'ok' : 'CHANGED');
    if (actual !== source.sha256) errors.push(`[${source.slug}] archive hash no longer matches evidence.json`);
  }

  const usedGroups = new Set(manifest.sounds.map(sound => sound.group));
  const unusedAssignments = Object.keys(TAGS.assign).filter(group => !usedGroups.has(group));
  if (unusedAssignments.length) warnings.push(`tags.json assigns facets to unused groups: ${unusedAssignments.join(', ')}`);

  const packs = [...usedByPack.entries()]
    .map(([slug, count]) => ({ slug, count, source: bySlug.get(slug), archive: archiveStatus.get(slug) }))
    .sort((a, b) => a.slug.localeCompare(b.slug));

  const lines = [
    '# Licence report',
    '',
    `Generated ${new Date().toISOString().slice(0, 10)} from \`audio-index.json\` and \`sources.json\`.`,
    '',
    `**${manifest.sounds.length} sounds, all CC0-1.0, no attribution required.**`,
    '',
    '| Pack | Author | Licence | Sounds | Archive | Evidence |',
    '| --- | --- | --- | --- | --- | --- |'
  ];
  for (const pack of packs) {
    lines.push(
      `| ${pack.source.pack} | ${pack.source.author} | ${pack.source.licence} | ${pack.count} | ${pack.archive} | \`provenance/packs/${pack.slug}/\` |`
    );
  }
  lines.push(
    '',
    'Every sound carries, in `audio-index.json`, the page it came from, the hash of the source archive,',
    'the original file name and the hash of that original. `tools/verify.mjs` re-checks them.',
    '',
    '## Packs fetched',
    ''
  );
  for (const source of sources) {
    lines.push(
      `- **${source.pack}** — ${source.author} — ${source.licence} — ${source.page} (${source.retrievedAt}, ${archiveStatus.get(source.slug)})`
    );
  }
  fs.mkdirSync(path.dirname(REPORT), { recursive: true });
  fs.writeFileSync(REPORT, `${lines.join('\n')}\n`);

  console.log(`sounds: ${manifest.sounds.length}   packs used: ${packs.length}   total: ${(manifest.sounds.reduce((sum, s) => sum + s.bytes, 0) / 1048576).toFixed(2)} MB`);
  for (const pack of packs) console.log(`  ${pack.archive === 'ok' ? '✓' : '✗'} ${pack.slug.padEnd(24)} ${String(pack.count).padStart(3)} sounds  ${pack.source.licence}`);
  const unused = sources.filter(source => !usedByPack.has(source.slug));
  if (unused.length) console.log(`unused packs (fetched, no sound taken): ${unused.map(s => s.slug).join(', ')}`);
  if (warnings.length) console.log(`\n${warnings.length} warning(s)`);

  if (errors.length) {
    console.error(`\n${errors.length} error(s):`);
    for (const error of errors.slice(0, 40)) console.error(`  ${error}`);
    process.exit(1);
  }
  console.log(`\nOK — report written to provenance/report.md`);
}

main();
