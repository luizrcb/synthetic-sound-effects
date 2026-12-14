# Integrating SSE

SSE is system-agnostic. It registers its groups with Sequencer when Sequencer is present and falls
back to Foundry's own audio helper when it is not.

Everything below starts with:

```js
const sse = game.modules.get('sse').api;
await sse.ready;
```

## Soundboard / picker

Open it from the **Token** scene controls (music icon), with **Alt+S**, or from a macro:

```js
game.modules.get('sse').api.soundboard();
```

The soundboard renders the catalogue in a Foundry window: category and text filters, and playback of
the module's own `audio/` files. It does not embed `audition.html`: Foundry serves a module's `.html`
files as `text/plain` and sandboxed. The reject checkboxes and **Export rejects** stay in the
standalone page opened from disk or the repository.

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

Stop sounds and loops started through the API:

```js
sse.stopAll();
```

Ready-to-paste macro examples live in [`macros/`](../macros/):

| Macro | Purpose |
| --- | --- |
| `open-soundboard.js` | open the in-Foundry picker |
| `play-random.js` | random variant from a group |
| `play-cue.js` | resolve a damage/role/mood cue |
| `stop-sounds.js` | stop API-started sounds and loops |
| `play-psfx-alias.js` | play a PSFX path through the alias map |
| `laser-shot.js` | recolored JB2A laser shot + SSE sound |

## System integration (including foundryvtt-sdm)

SSE never assumes a system is installed and never hooks a system's rolls, items or actors. A system
should treat it as an optional library:

```js
const sse = game.modules.get('sse')?.api;
if (sse) {
  await sse.ready;
  sse.playCue({ damageType: 'fire', role: 'cast' }, { token });
}
```

or, when the system already decided which sound it wants:

```js
sse.play(sse.resolve({ category: 'firearm', role: 'shot' }), { token });
```

### foundryvtt-sdm (When Time Fades)

SDM already ships its own adapter at `module/integrations/sse.mjs`. It uses only the stable surface:

- `api.resolve(cue)` to pick a sound for a damage type, weapon type or theme
- `api.path(record.id)` for the file when Sequencer is absent
- `api.groups()` for the Sound settings suggestions

SSE keeps those calls unchanged, so new categories and groups show up in SDM automatically. SDM's
sound suggestions include both group paths (`sse.misc.teleport`) and exact ids
(`sse.misc.teleport.02`); the exact id resolves to that single file. The system already has its own
`module/integrations/automatedAnimations.mjs`; leave SSE's optional **Automated Animations bridge**
off when running SDM to avoid double sounds.

For other systems, keep the call in the system's own sound/animation layer. Do not import SSE
internals, do not write to `sse.*` and do not rely on SSE being enabled.

The optional AA bridge is **off by default** for this reason. If SDM or AA already plays sound,
leave it off; otherwise enable **Automated Animations bridge** in the module settings.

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

Examples:

```text
Melee weapon hit     sse.impact.metal
Rifle shot           sse.firearm.rifle
Fireball             sse.fantasy.fire
Magic missile        sse.energy.field
Healing spell        sse.angelic.light
Dragon breath        sse.dragon.fire
```

If you already have a PSFX path in an AA preset, translate it once with:

```js
const sse = game.modules.get('sse').api;
await sse.ready;
sse.compat.psfx('psfx.3rd-level-spells.fireball'); // 'fantasy.fire'
```

A small macro that resolves a cue and plays it:

```js
const sse = game.modules.get('sse').api;
await sse.ready;
sse.play(sse.resolve({ damageType: 'fire', role: 'cast' }), { token: token });
```

### Laser shot variants

SSE does not ship animation files and cannot redistribute paid JB2A/Patreon assets. The free
`jb2a.lasershot.green` can still cover several looks: Sequencer can tint, scale and stretch it, so
one asset gives cyan, red, purple, green and amber shots. [`macros/laser-shot.js`](../macros/laser-shot.js)
does that and plays an SSE blaster sound at the same time. Change its palette or sound group. The
macro uses `.moveTowards(target)` for a travelling bolt; for a continuous beam use
`.stretchTo(target).anchor({ x: 0, y: 0.5 })` instead.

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
