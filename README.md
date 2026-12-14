# SSE — Synthetic Sound Effects

A CC0 sound effects library for Foundry VTT: lasers, energy, machines, vehicles, doors, computers,
radiation (geiger), UFOs, creatures, bears, game-style melee attacks, gas and refuelling, potions,
elements, light, fantasy, nature, undead, robots, AI, human shouts, firearms, explosives, foley,
instruments, ambience, rest themes and dream/psychedelic textures. Every file is public domain,
**no attribution required**, and every one can be traced back to the page and archive it came from.

- **926 sounds**, 53 categories, ~30.5 MB
- mono 44.1 kHz Ogg Vorbis, quality 4
- one-shots peak-normalised to −2 dBFS, loops to −24 dBFS RMS, AI speech/glitch capped at −20 LUFS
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
docs/INTEGRATIONS.md                 AA, Sequencer, PSFX and macro examples
macros/                              ready-to-paste Foundry macros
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
| `impact` | 27 | blasts, metal hits and breaks, item damage, retro blasts |
| `melee` | 28 | game-style claws, animal fangs, bear mauls and rock crushes |
| `gas` | 10 | tank and canister fills, gas and steam releases, refuelling |
| `vehicle` | 14 | engine loops (circular, deep, steady, large, small), thrusters |
| `machine` | 19 | hums, pumps, rolling, saw, generator, loops, static |
| `alarm` | 12 | klaxons, sirens, warning tones, alerts |
| `computer` | 14 | hums, terminal, beeps, chimes, notification |
| `radiation` | 5 | geiger background/low/medium/extreme/hotspot loops |
| `ufo` | 14 | ambience, drones, signals, warp, strange loop |
| `animal` | 24 | roars, howls, monsters, growls, insects, aliens, birds, pets |
| `potion` | 24 | uncork, cork, shake, drink, recharge/refill |
| `water` | 17 | splashes, bubbles, stream and rain loops |
| `ice` | 3 | freeze and shatter |
| `lightning` | 8 | charge, strike, crackle |
| `air` | 6 | gusts and wind loops |
| `aura` | 5 | shimmer, pulse, drain |
| `shapeshift` | 13 | dark beast/mystical morphing, squelch and ooze |
| `technomagic` | 4 | surge, shield, teleport |
| `fire` | 12 | fire bursts, crackle, fireplace loops |
| `light` | 11 | torch and lantern loops, lamp on/off, ignite |
| `energy` | 52 | force fields, electric charges, discharges, power-downs, hums and arcs |
| `door` | 24 | open/close, automatic, sliding, airlock, hydraulic |
| `misc` | 36 | slime, teleport, metal, glass, steam, hydraulics, servos, switches |
| `fantasy` | 36 | spell casts, fire/ice, portals, enchantments, blasts, arcane ambience |
| `cat` | 48 | meows, purrs, hisses, growls, yowls, chirps, fights, eating |
| `wolf` | 12 | howls, growls, calls |
| `bear` | 9 | angry growls, roars, charges and attacks |
| `snake` | 7 | hisses, rattles |
| `bat` | 7 | screeches, wings |
| `dragon` | 15 | roars, fire breath, wings |
| `undead` | 24 | zombies, skeletons, vampires, ghosts |
| `angelic` | 12 | choirs, holy light, fanfares, short samples |
| `demonic` | 10 | voices, laughs, growls |
| `shamanic` | 12 | drums, chants, rituals, short samples |
| `nature` | 34 | forest, leaves, wood, vines, streams, druid magic, short samples |
| `robot` | 21 | movement, droids, androids, mechs |
| `ai` | 10 | voices, glitches, speech |
| `shout` | 14 | war cries, combat efforts, crowds |
| `firearm` | 14 | pistol, rifle, shotgun, gun reload |
| `glass` | 24 | impact, break, shatter, bottle, crystal |
| `explosive` | 17 | grenades, cannon, artillery, fuse |
| `smoke` | 12 | smoke grenade, flare, extinguisher |
| `instrument` | 16 | strings, winds, percussion |
| `footsteps` | 18 | wood, stone, grass |
| `ambience` | 25 | rain, thunder, tavern, dungeon, campfire loops |
| `rest` | 22 | sleep, short rest, long rest, music themes and 2s cues |
| `crafting` | 21 | blacksmith, saw, lockpick, rope |
| `food` | 18 | pour, glass clink, sizzle, bite |
| `ui` | 16 | click, confirm, error, page turn, dice |
| `voice` | 16 | pain, effort, whisper, crowd murmur |
| `dream` | 15 | dream ambience, nightmare, lucid |
| `psychedelic` | 15 | swirl, hallucination, reality shift |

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
npm run fetch:freesound  # the CC0 Freesound sounds (public previews)
npm run build            # process audio/ and write audio-index.json
npm run build -- fire    # rebuild only one category (or group), leaving the rest untouched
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

See [`docs/INTEGRATIONS.md`](docs/INTEGRATIONS.md) for AA, Sequencer, PSFX and macro examples.

Open the in-Foundry soundboard from the **Token** scene controls (music icon) or with **Alt+S**. It
lists the catalogue with category and text filters and plays each sound. The standalone
`audition.html` page keeps the reject export; Foundry serves module `.html` files as text, so the
window cannot embed it.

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
