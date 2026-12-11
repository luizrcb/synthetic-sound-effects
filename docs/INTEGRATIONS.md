# Integrating SSE

SSE is system-agnostic. It registers its groups with Sequencer when Sequencer is present and falls
back to Foundry's own audio helper when it is not.

Everything below starts with:

```js
const sse = game.modules.get('sse').api;
await sse.ready;
```

## Generic macros

```js
// A random variant from a group
sse.play('laser.heavy', { token });

// A specific file
sse.play('sse.laser.heavy.01', { token });

// A sound that fits a cue
const sound = sse.resolve({ damageType: 'fire', role: 'cast' });
if (sound) sse.play(sound, { token });

// A group path for Sequencer
sse.databasePath('laser.heavy'); // "sse.laser.heavy"
```

`play` uses Sequencer when it is active, so positional sound works. Without Sequencer it uses
`foundry.audio.AudioHelper` and the sound still plays.

## Sequencer

Every group is registered as:

```text
sse.<category>.<group>
```

Examples:

```text
sse.laser.heavy
sse.firearm.pistol
sse.explosive.grenade
sse.ambience.tavern
sse.fantasy.fireball
sse.glass.shatter
sse.dream.nightmare
```

The leaf value is the array of variant files, so Sequencer picks one at random.

## Automated Animations

In an AA/Sequencer sound field, use the same paths:

```text
sse.firearm.rifle
sse.fantasy.fire
sse.lightning.strike
```

AA stores those paths in its own item or effect configuration. SSE does not ship AA presets yet, so
the first time you map a weapon or spell you need to type or paste the `sse.*` path.

A small macro that resolves a cue and plays it:

```js
const sse = game.modules.get('sse').api;
await sse.ready;
sse.play(sse.resolve({ damageType: 'fire', role: 'cast' }), { token: token });
```

## PSFX

SSE does not write into the `psfx` namespace and does not replace PSFX. Both modules can be enabled
at the same time.

A best-effort alias layer maps common PSFX paths to SSE groups:

```js
sse.compat.psfx('psfx.weapon-swooshes.fire');       // "fantasy.fire"
sse.compat.psfx('psfx.3rd-level-spells.fireball');  // "fantasy.fire"

sse.compat.playPsfx('psfx.3rd-level-spells.fireball', { token });
```

The mapping lives in [`scripts/psfx-map.mjs`](../scripts/psfx-map.mjs). It covers the PSFX top-level
categories and the common spell/cantrip leaves. Unmapped paths return `null`; add your own entry if
your PSFX version uses a different leaf.

This is an alias layer, not a drop-in replacement: the sounds are different files, and PSFX's own
macros/AA presets still point at PSFX paths unless you change them.

## API quick reference

| Call | Use |
| --- | --- |
| `sse.find(filters)` | all records matching facets |
| `sse.resolve(cue)` | one record that fits a cue |
| `sse.play(ref, options)` | play an id, group or record |
| `sse.variants(group)` | ids in a group |
| `sse.path(ref)` | runtime path of a file |
| `sse.databasePath(group)` | Sequencer database path |
| `sse.groups()` | group -> ids |
| `sse.compat.psfx(path)` | PSFX path -> SSE group |
| `sse.compat.playPsfx(path, options)` | play the aliased group |

## Notes

- `sse.ready` is a promise; await it before querying the catalogue.
- Loops are marked with `loop: true` in `audio-index.json`; `play` uses a persistent Sequencer sound.
- Per-client volume is the module setting **Master volume**.
- The catalogue is `audio-index.json`; the facets and group rules are in `tags.json`.
