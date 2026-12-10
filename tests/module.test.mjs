#!/usr/bin/env node
/**
 * Smoke test for scripts/sse.mjs outside Foundry.
 *
 * Stubs the handful of Foundry globals the module touches, loads the module, runs its init hook and
 * checks the catalogue queries, the cue resolution, playback (without Sequencer) and the Sequencer
 * database registration, including the PSFX alias.
 *
 *   node tests/module.test.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'audio-index.json'), 'utf8'));

const hooks = new Map();
const played = [];
const registered = [];
const moduleEntry = {};

globalThis.Hooks = {
  once(event, callback) {
    hooks.set(event, [...(hooks.get(event) ?? []), callback]);
  },
  on() {}
};

globalThis.game = {
  modules: {
    get: id => (id === 'sse' ? moduleEntry : id === 'psfx' ? psfxEntry : undefined)
  },
  settings: { get: () => 0.8, register() {} }
};
const psfxEntry = { active: false };

globalThis.foundry = {
  utils: {
    async fetchJsonWithTimeout(url) {
      const file = path.join(ROOT, url.replace(/^modules\/sse\//, ''));
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  },
  audio: {
    AudioHelper: {
      play(options) {
        played.push(options);
        return Promise.resolve();
      }
    }
  }
};

await import('../scripts/sse.mjs');
for (const callback of hooks.get('init') ?? []) await callback();

const api = moduleEntry.api;
assert.ok(api, 'the module exposes an api');
await api.ready;

assert.equal(api.sounds.length, manifest.count, 'the whole catalogue is loaded');
assert.deepEqual(
  api.variants('laser.light'),
  ['sse.laser.light.01', 'sse.laser.light.02', 'sse.laser.light.03', 'sse.laser.light.04'],
  'a group lists its variants'
);

const shots = api.find({ domain: 'weapon', role: 'shot', tech: 'fantascience', size: 'small' });
assert.ok(shots.length > 0, 'facet filtering returns sounds');
for (const sound of shots) {
  assert.equal(sound.facets.domain, 'weapon');
  assert.equal(sound.facets.role, 'shot');
  assert.equal(sound.facets.tech, 'fantascience');
  assert.equal(sound.facets.size, 'small');
}

const radiant = api.resolve({ damageType: 'radiant' });
assert.ok(radiant, 'a damage type resolves to a sound');
assert.equal(radiant.facets.energy, 'energy', 'radiant resolves to energy');

const alarm = api.resolve({ moment: 'alarm' });
assert.ok(alarm, 'an alarm moment resolves');
assert.equal(alarm.facets.mood, 'alarm');

const loop = api.find({ category: 'radiation', loop: true });
assert.equal(loop.length, 5, 'the five geiger loops are found');
assert.ok(loop.every(sound => sound.loop), 'they are all loops');

api.play('sse.laser.heavy.01', { volume: 0.5 });
assert.equal(played.length, 1, 'a record plays through Foundry audio when Sequencer is absent');
assert.match(played[0].src, /^modules\/sse\/audio\/laser\/heavy_01\.ogg$/);
assert.ok(played[0].volume > 0 && played[0].volume <= 1, 'the volume is applied');

api.play('laser.light');
assert.match(played[1].src, /^modules\/sse\/audio\/laser\/light_0\d\.ogg$/, 'a group plays one of its files');

assert.equal(api.play('no.such.sound'), null, 'an unknown reference plays nothing');

// Sequencer registration, without PSFX first
globalThis.Sequencer = {
  Database: {
    registerEntries(moduleId, tree, isPrivate, override) {
      registered.push({ moduleId, tree, isPrivate, override });
      return true;
    }
  }
};
api.register();
assert.equal(registered.length, 1, 'the database is registered once');
const entry = registered[0];
assert.equal(entry.moduleId, 'sse');
assert.equal(entry.tree.laser.light.length, 4, 'the laser light group has four files');
assert.match(entry.tree.laser.light[0], /^modules\/sse\/audio\/laser\/light_01\.ogg$/);
assert.equal(entry.tree.alarm.klaxon.length, 3);

// With PSFX active, a separate branch of its namespace is added and PSFX's own tree is untouched
psfxEntry.active = true;
api.register();
assert.equal(registered.length, 3, 'its own tree is registered again with the alias');
assert.equal(registered[1].moduleId, 'sse');
assert.equal(registered[2].moduleId, 'psfx');
assert.deepEqual(Object.keys(registered[2].tree), ['sse'], 'only the sse branch is added to psfx');
assert.equal(registered[2].override, false, 'the alias merges, so PSFX keeps its own sounds');

api.register();
assert.equal(registered.length, 4, 'the alias is registered once per session');
assert.equal(registered[3].moduleId, 'sse');

console.log('module ok');
