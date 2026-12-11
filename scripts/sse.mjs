/**
 * SSE — Synthetic Sound Effects.
 *
 * Registers the library in the Sequencer database under `sse.<category>.<name>`, where the leaf is an
 * array of files so Sequencer picks a variant at random (the same shape PSFX uses).
 *
 * It never writes into PSFX's namespace: Sequencer flattens every path of a module before processing
 * a registration, so a foreign branch under `psfx` makes PSFX's own `registerEntries` walk a part of
 * its tree that does not exist and fail. The library is `sse.*`, addressed through this module's api
 * or its catalogue.
 *
 * The catalogue (`audio-index.json`) is the source of truth: every sound carries its facets and its
 * derived groups, so callers ask for what they need instead of a path:
 *
 *   const sse = game.modules.get('sse').api;
 *   await sse.ready;
 *   sse.find({ domain: 'weapon', role: 'shot', tech: 'fantascience' });
 *   sse.resolve({ damageType: 'radiant' });
 *   sse.play('laser.heavy', { token });
 *
 * No system dependency: Sequencer is optional, and playback falls back to Foundry's own audio.
 */

import { PSFX_MAP } from './psfx-map.mjs';
import { openSoundboard, registerSoundboard } from './soundboard.mjs';
import { installMacros, registerMacroInstaller } from './macros.mjs';
import { registerAABridge } from './aa-bridge.mjs';

const MODULE_ID = 'sse';
const FACETS = [
  'role',
  'domain',
  'energy',
  'tech',
  'size',
  'intensity',
  'shape',
  'mood',
  'material',
  'gameplay'
];

/** Damage types mapped to the energy they sound like (used by resolve). */
const DAMAGE_ENERGY = {
  blunt: 'kinetic',
  slashing: 'kinetic',
  piercing: 'kinetic',
  acid: 'acid',
  poison: 'acid',
  necrotic: 'necrotic',
  fire: 'fire',
  cold: 'cold',
  lightning: 'electric',
  thunder: 'sonic',
  sonic: 'sonic',
  radiant: 'energy',
  force: 'force',
  stuckforce: 'force',
  psychic: 'psychic',
  electric: 'electric',
  radiation: 'radiation'
};

const state = {
  manifest: null,
  byId: new Map(),
  groupIds: new Map(),
  ready: null
};

/** Sounds/sequences started through the API, so a macro can stop them again. */
const active = new Set();

const modulePath = file => `modules/${MODULE_ID}/${file}`;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function volumeOf(sound, extra = 1) {
  let master = 0.8;
  try {
    master = Number(game.settings.get(MODULE_ID, 'masterVolume')) || 0.8;
  } catch {
    /* settings not ready yet */
  }
  const gain = Number(sound?.gainDb ?? 0);
  return clamp(master * extra * 10 ** (gain / 20), 0, 1);
}

/* ------------------------------ catalogue ------------------------------ */

async function loadManifest() {
  const url = `modules/${MODULE_ID}/audio-index.json`;
  const response =
    typeof foundry?.utils?.fetchJsonWithTimeout === 'function'
      ? await foundry.utils.fetchJsonWithTimeout(url)
      : await (await fetch(url)).json();
  state.manifest = response;
  state.byId.clear();
  state.groupIds.clear();
  for (const sound of response.sounds ?? []) {
    state.byId.set(sound.id, sound);
    if (!state.groupIds.has(sound.group)) state.groupIds.set(sound.group, []);
    state.groupIds.get(sound.group).push(sound);
  }
  return response;
}

/* ------------------------------ querying ------------------------------ */

const asList = value => (Array.isArray(value) ? value : [value]);

function matches(sound, filters = {}) {
  for (const facet of FACETS) {
    const wanted = filters[facet];
    if (wanted == null || wanted === '') continue;
    const have = asList(sound.facets?.[facet] ?? []);
    if (!asList(wanted).some(value => have.includes(value))) return false;
  }
  if (filters.category && sound.category !== filters.category) return false;
  if (filters.group && sound.group !== filters.group) return false;
  if (filters.loop != null && !!filters.loop !== !!sound.loop) return false;
  if (filters.playback && sound.playback !== filters.playback) return false;
  if (filters.tags && !asList(filters.tags).every(tag => sound.tags.includes(tag))) return false;
  if (filters.anyTags && !asList(filters.anyTags).some(tag => sound.tags.includes(tag))) return false;
  if (filters.minDuration != null && sound.duration < filters.minDuration) return false;
  if (filters.maxDuration != null && sound.duration > filters.maxDuration) return false;
  if (filters.not) {
    const not = filters.not;
    if (not.id?.includes(sound.id)) return false;
    if (not.group?.includes(sound.group)) return false;
    if (not.tags?.some(tag => sound.tags.includes(tag))) return false;
  }
  return true;
}

function find(filters = {}) {
  return (state.manifest?.sounds ?? []).filter(sound => matches(sound, filters));
}

function pickOne(list) {
  return list.length ? list[Math.floor(Math.random() * list.length)] : null;
}

/** The facets a cue names, ignoring the ones it does not. */
function filtersFromCue(cue = {}) {
  const filters = {};
  for (const facet of FACETS) if (cue[facet] != null) filters[facet] = cue[facet];
  if (cue.category) filters.category = cue.category;
  if (cue.loop != null) filters.loop = cue.loop;
  if (cue.damageType) filters.energy ??= DAMAGE_ENERGY[cue.damageType] ?? 'kinetic';
  if (cue.weaponKind === 'laser') {
    filters.domain ??= 'weapon';
    filters.role ??= 'shot';
    filters.energy ??= 'energy';
    filters.tech ??= 'fantascience';
  }
  if (cue.moment === 'alarm') filters.mood ??= 'alarm';
  return filters;
}

/**
 * A sound for a cue, relaxing the filters until something fits: exact, then without size and mood,
 * then by role and domain alone, then anything. Never returns null unless the catalogue is empty.
 */
function resolve(cue = {}) {
  const base = filtersFromCue(cue);
  const without = keys => {
    const copy = { ...base };
    for (const key of keys) delete copy[key];
    return copy;
  };
  const chain = [
    base,
    without(['size', 'intensity', 'material', 'mood', 'shape']),
    without(['size', 'intensity', 'material', 'mood', 'shape', 'tech']),
    { role: base.role, domain: base.domain },
    { role: base.role },
    {}
  ];
  for (const filters of chain) {
    const list = find(filters);
    if (list.length) return pickOne(list);
  }
  return null;
}

/* ------------------------------ playback ------------------------------ */

function hasSequencer() {
  return !!globalThis.Sequencer?.Database;
}

/**
 * Plays a catalogue id, a group name or a record.
 *
 *   sse.play('sse.laser.heavy.01', { token })
 *   sse.play('laser.heavy', { point: { x, y }, volume: 0.7 })
 *   sse.play({ id: 'sse.alarm.klaxon.01' }, { local: true })
 *
 * A group plays a random variant; a record plays that exact file.
 */
function play(ref, options = {}) {
  const sound = typeof ref === 'object' && ref ? ref : state.byId.get(ref) ?? null;
  const group = sound?.group ?? (state.groupIds.has(ref) ? ref : null);
  if (!sound && !group) return null;

  const record = sound ?? pickOne(state.groupIds.get(group));
  if (!record) return null;

  const volume = volumeOf(record, options.volume ?? 1);
  const local = !!options.local;
  const token = options.token ?? null;
  const point = options.point ?? null;

  if (hasSequencer()) {
    try {
      const sequence = new Sequence({ moduleName: MODULE_ID });
      // A group goes through the database, so Sequencer picks the variant; a record is that file.
      const file = sound ? modulePath(record.file) : `${MODULE_ID}.${group}`;
      let section = sequence.sound().file(file);
      if (point) section = section.atLocation(point);
      else if (token) section = section.atLocation(token);
      if (record.playback === 'global' || (!point && !token)) section = section.globalSound();
      section = section.volume(volume);
      if (record.loop) {
        // Sequencer has no .loop(); a persistent sound with loops: 0 repeats until stopped.
        section = section.persist(true);
        if (typeof section.loopOptions === 'function') section = section.loopOptions({ loops: 0 });
      }
      active.add(sequence);
      return sequence.play({ local });
    } catch (error) {
      console.warn(`${MODULE_ID} | Sequencer could not play ${record.id}`, error);
    }
  }

  try {
    const src = modulePath(record.file);
    const playing = foundry.audio.AudioHelper.play(
      { src, volume, loop: !!record.loop, autoplay: true },
      false
    );
    playing?.then?.(sound => active.add(sound)).catch?.(() => {});
    return playing;
  } catch (error) {
    console.warn(`${MODULE_ID} | could not play ${record.id}`, error);
    return null;
  }
}

/** Resolves a cue and plays it in one call; useful for system integrations. */
function playCue(cue = {}, options = {}) {
  const sound = resolve(cue);
  return sound ? play(sound, options) : null;
}

/** Stops sounds and sequences started through this API. */
function stopAll() {
  for (const handle of active) {
    try {
      if (typeof handle?.end === 'function') handle.end();
      else if (typeof handle?.stop === 'function') handle.stop();
      else if (typeof handle?.destroy === 'function') handle.destroy();
    } catch (error) {
      console.warn(`${MODULE_ID} | could not stop a sound`, error);
    }
  }
  active.clear();
}

/* ------------------------------ PSFX compatibility ------------------------------ */

/**
 * Maps a PSFX database path to an SSE group, longest prefix first.
 *
 *   sse.compat.psfx('psfx.weapon-swooshes.fire') // 'fantasy.fire'
 *   sse.compat.psfx('psfx.3rd-level-spells.fireball') // 'fantasy.fire'
 */
function psfxGroup(path) {
  if (!path) return null;
  const parts = `${path}`.replace(/^psfx\./, '').split('.').filter(Boolean);
  for (let length = parts.length; length > 0; length -= 1) {
    const target = PSFX_MAP[parts.slice(0, length).join('.')];
    if (target) return target;
  }
  return null;
}

/** Plays the SSE group aliased to a PSFX path, if one exists. */
function playPsfx(path, options = {}) {
  const target = psfxGroup(path);
  return target ? play(target, options) : null;
}

/* ------------------------------ database ------------------------------ */

function databaseTree() {
  const tree = {};
  for (const sound of state.manifest?.sounds ?? []) {
    const [category, name] = sound.group.split('.');
    tree[category] ??= {};
    tree[category][name] ??= [];
    tree[category][name].push(modulePath(sound.file));
  }
  return tree;
}

function registerDatabase() {
  if (!state.manifest || !globalThis.Sequencer?.Database) return false;
  try {
    // Our own namespace: replacing it wholesale is the point (a reload must not stack entries).
    Sequencer.Database.registerEntries(MODULE_ID, databaseTree(), false, true);
  } catch (error) {
    console.warn(`${MODULE_ID} | could not register the Sequencer database`, error);
    return false;
  }
  return true;
}

/* ------------------------------ api ------------------------------ */

function createApi() {
  const api = {
    moduleId: MODULE_ID,
    get ready() {
      return state.ready;
    },
    get catalog() {
      return state.manifest;
    },
    get sounds() {
      return state.manifest?.sounds ?? [];
    },
    /** Every group and the ids in it. */
    groups() {
      return Object.fromEntries([...state.groupIds.entries()].map(([group, list]) => [group, list.map(sound => sound.id)]));
    },
    /** The group a sound belongs to. */
    group(id) {
      return state.byId.get(id)?.group ?? null;
    },
    /** The variants of a group, in order. */
    variants(group) {
      return (state.groupIds.get(group) ?? []).map(sound => sound.id);
    },
    /** The file of an id, relative to Foundry's data folder. */
    path(ref) {
      const sound = typeof ref === 'object' ? ref : state.byId.get(ref);
      return sound ? modulePath(sound.file) : null;
    },
    /** The Sequencer database path of a group (`sse.laser.heavy`). */
    databasePath(group) {
      return `${MODULE_ID}.${group}`;
    },
    find,
    resolve,
    play,
    playCue,
    /** Stops everything this API has started. */
    stopAll,
    /** Best-effort PSFX aliases; SSE still lives under its own namespace. */
    compat: {
      psfx: psfxGroup,
      playPsfx
    },
    /** Opens the in-Foundry audition/soundboard window. */
    soundboard: openSoundboard,
    /** Creates the ready-to-use macro folder in the world (GM only). */
    installMacros,
    /** Re-reads the catalogue (a module update without a page reload). */
    async reload() {
      await loadManifest();
      registerDatabase();
      return state.manifest;
    },
    /** Registers the database again; safe to call from a macro. */
    register: registerDatabase
  };
  return api;
}

/* ------------------------------ wiring ------------------------------ */

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, 'masterVolume', {
    name: 'SSE.SettingVolume',
    hint: 'SSE.SettingVolumeHint',
    scope: 'client',
    config: true,
    type: Number,
    range: { min: 0, max: 1, step: 0.05 },
    default: 0.8
  });

  game.settings.register(MODULE_ID, 'aaBridge', {
    name: 'SSE.SettingAABridge',
    hint: 'SSE.SettingAABridgeHint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: false
  });

  registerSoundboard();
  registerMacroInstaller();
  registerAABridge();

  const api = createApi();
  state.ready = loadManifest()
    .then(() => registerDatabase())
    .catch(error => {
      console.error(`${MODULE_ID} | the catalogue could not be read`, error);
      return null;
    });

  const module = game.modules.get(MODULE_ID);
  if (module) module.api = api;

  // Every module script has run before init, so Sequencer is there by now if it is active; ready is
  // a second attempt for anything that finished late.
  registerDatabase();
  Hooks.once('ready', () => registerDatabase());
});
