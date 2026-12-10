# SSE — Synthetic Sound Effects

A CC0 sound effects library for Foundry VTT: lasers, energy weapons, robots and machines, alarms,
radiation (geiger), UFO drones, vehicles, doors, computers and creatures. Every file is public domain,
**no attribution required**, and every one can be traced back to the page and archive it came from.

- **160 sounds**, 12 categories, ~3.1 MB
- mono 44.1 kHz Ogg Vorbis, quality 4
- one-shots peak-normalised to −2 dBFS, loops to −24 dBFS RMS
- catalogue: [`audio-index.json`](audio-index.json) · vocabulary: [`tags.json`](tags.json) · sources: [`sources.json`](sources.json) · proof: [`provenance/`](provenance/)

## Listen to it

Open [`audition.html`](audition.html) in a browser. Filter by category or text, play each sound, tick
the ones you do not want, then **Export rejects** — that writes `rejects.json` with the ids to drop.

## Layout

```
audio/<category>/<name>_<nn>.ogg     the library
audio-index.json                     one record per sound (the catalogue the module reads)
tags.json                            facet vocabulary + group rules + per-group assignment
sources.json                         one record per source pack (licence, page, archive hash)
provenance/                          the evidence: page snapshots, licence files, hashes, report.md
raw/                                 the downloaded archives, kept unmodified as proof
tools/                               fetch, build, verify, audition
tests/                               smoke test for the Foundry module
module.json                          Foundry VTT manifest (id: sse)
scripts/sse.mjs                      the module: Sequencer database + API
lang/                                en and pt-BR settings strings
.github/workflows/release.yml        builds module.json and module.zip on a release
```

### Categories

| Category | Sounds | What it covers |
| --- | --- | --- |
| `laser` | 24 | light/heavy/retro/beam/burst/synth/pulse shots |
| `energy` | 18 | force fields, charge, zaps, power-ups, phase jumps |
| `impact` | 16 | blasts, low blasts, metal hits, retro blasts |
| `vehicle` | 14 | engine loops (circular, deep, steady, large, small), thrusters |
| `machine` | 15 | hums, pumps, rolling, saw, generator, loops, static |
| `alarm` | 10 | klaxons, sirens, warning tones, alerts |
| `computer` | 14 | hums, terminal, beeps, chimes, notification |
| `radiation` | 5 | geiger background/low/medium/extreme/hotspot loops |
| `ufo` | 10 | ambience, drones, signals, warp, strange loop |
| `animal` | 24 | roars, howls, monsters, growls, insects, aliens, birds, pets |
| `door` | 6 | open/close |
| `misc` | 4 | slime, teleport |

## The catalogue

Every record in `audio-index.json` carries:

| Field | Meaning |
| --- | --- |
| `id` | stable handle, `sse.<category>.<name>.<nn>` |
| `file` | path inside this repository |
| `category`, `group`, `variant` | browsing, and random pick within a group |
| `label` | short human name, for a picker |
| `role` | `shot`, `cast`, `impact`, `apply`, `loop`, `ambient`, `moment`, `ui`, `creature` |
| `facets` | the classification — see below |
| `groups` | derived from the facets, ready for dynamic selection |
| `tags` | flat searchable list (facets + extras + category) |
| `theme` | a visual theme key (`tech`, `electric`, `nature`…) for animation pairing |
| `damageType` | `radiant` for lasers, `blunt` for blasts, … where it applies |
| `weaponKind` | `laser` for the laser groups |
| `tech` | `oldtech` (analog) or `fantascience` (synth), from the `tech` facet |
| `moment` | `alarm`, `door`, `deployVehicle`, `recall` for cues a table event drives |
| `loop`, `fadeMs` | lasting sound: loop it, with a fade at its ends |
| `playback` | `global` (whole table) or `location` (at the token) |
| `cooldownMs` | minimum gap between two plays of the same group |
| `gainDb` | starting volume trim; a suggestion, tuned by ear |
| `duration`, `lufs`, `peakDb`, `rmsDb`, `truePeakDb` | measured on the built file |
| `sha256`, `bytes` | the built file |
| `source` | pack, archive, page, original file and original hash |

`lufs` is unreliable for very short, sparse sounds (a 0.2 s click measures below the gate) — `peakDb`
and `rmsDb` are the operative numbers.

## Tags and groups

`tags.json` holds three things: the **closed vocabulary** per facet, the **group rules**, and the
**assignment** of each group to its facets. Nothing else decides a group: `tools/build.mjs` derives
them, `tools/verify.mjs` rejects any value outside the vocabulary.

| Facet | Values |
| --- | --- |
| `role` | shot · cast · impact · apply · loop · ambient · moment · ui · creature |
| `domain` | weapon · machine · robot · vehicle · ufo · computer · door · hazard · environment · creature · body |
| `energy` | kinetic · energy · electric · radiation · fire · cold · acid · sonic · force · necrotic · psychic · light · neutral |
| `tech` | primitive · industrial · oldtech · modern · fantascience · alien · organic · arcane |
| `size` | tiny · small · medium · large · huge |
| `intensity` | subtle · normal · strong · extreme |
| `shape` | transient · burst · sustained · loop · swell · fade |
| `mood` | calm · tense · danger · alarm · eerie · heroic |
| `material` | metal · glass · wood · stone · flesh · plastic · energy · air · liquid · neutral |
| `gameplay` | attack · hit · miss · heal · buff · debuff · death · spawn · despawn · travel · interact · ambient |

A sound lands in many groups at once, so a consumer can ask for what it needs instead of a hard-coded
path:

```
category.laser  domain.weapon  role.shot  energy.energy  tech.fantascience
size.small  mood.danger  gameplay.attack  gameplay.hit
any.weapon.energy  any.shot.weapon  any.weapon.fantascience
```

Dynamic selection is then a filter: *"a small fantascience weapon shot with energy"* →
`find({ domain: 'weapon', role: 'shot', tech: 'fantascience', size: 'small' })`.

## Rebuilding

```sh
npm run fetch            # download the packs, record licence evidence
npm run fetch:freesound  # the CC0 geiger sounds (public previews)
npm run build            # process audio/ and write audio-index.json
npm run verify           # hashes, formats, licences, facets; writes provenance/report.md
npm run audition         # write audition.html
npm run all              # build + verify + audition
```

Sources are chosen in `tools/build.mjs`: each group names its files, category, name and metadata.
Adding a pack means adding it to `tools/fetch.mjs` (or a single sound to
`tools/fetch-freesound.mjs`), then a group in `tools/build.mjs` and its facets in `tags.json`.

## Licence

Everything here is **CC0 1.0 Universal** — public domain, commercial use, modification and
redistribution allowed, **no attribution required**. The authors are credited anyway, in
[`AUDIO-LICENSE.md`](AUDIO-LICENSE.md) and [`provenance/report.md`](provenance/report.md), and the
proof for each pack lives in [`provenance/packs/`](provenance/packs/).

Nothing was copied from PSFX, JB2A or any other module whose assets cannot be redistributed.

## Using it in Foundry

The repository is also a Foundry VTT module (`module.json`, id `sse`). Install it from the manifest of
the latest release:

```
https://github.com/luizrcb/synthetic-sound-effects/releases/latest/download/module.json
```

Publishing a release (tag `v1.0.0`) makes the workflow build `module.json` with the tag's version and
two ready URLs, and a `module.zip` with **only what the module needs at runtime**: `module.json`,
`scripts/`, `lang/`, `audio/`, `audio-index.json`, `tags.json`, `README.md`, `LICENSE`,
`AUDIO-LICENSE.md`. Raw archives, provenance and tooling stay out of the package.

### What the module does

- Registers every group in the Sequencer database as `sse.<category>.<name>`, where the leaf is the
  array of its files, so Sequencer picks a variant at random:
  `sse.laser.heavy`, `sse.alarm.klaxon`, `sse.radiation.geiger_med`…
- Never writes into PSFX's namespace. Sequencer flattens a module's paths before processing a
  registration, so a foreign branch under `psfx` would make PSFX's own `registerEntries` walk a part of
  its tree that does not exist and fail. Consumers find these sounds under `sse.*`, through the API or
  the catalogue.
- Sequencer is optional: without it, playback falls back to `foundry.audio.AudioHelper` (no positional
  sound, but everything plays).
- Exposes an API on the module, for this or any other system:

```js
const sse = game.modules.get('sse').api;
await sse.ready;

sse.find({ domain: 'weapon', role: 'shot', tech: 'fantascience', size: 'small' });
sse.resolve({ damageType: 'radiant' });        // a sound that fits the cue
sse.resolve({ moment: 'alarm' });
sse.play('laser.heavy', { token });            // random variant
sse.play('sse.laser.heavy.01', { point });     // that exact file
sse.variants('laser.heavy');                   // ['sse.laser.heavy.01', …]
sse.path('sse.laser.heavy.01');                // modules/sse/audio/laser/heavy_01.ogg
```

`resolve(cue)` accepts any facet (`role`, `domain`, `energy`, `tech`, `size`, `intensity`, `shape`,
`mood`, `material`, `gameplay`, `category`, `loop`) plus `damageType`, `weaponKind` and `moment`, and
relaxes the filters until something fits.

A master volume setting (per client) sits in the module's configuration.
