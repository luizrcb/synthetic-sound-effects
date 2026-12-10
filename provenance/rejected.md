# Sources considered and not used

Kept so the exclusions are as traceable as the inclusions.

## Licence does not allow what we need

| Source | Licence | Why it was dropped |
| --- | --- | --- |
| [Sci-Fi Sound Effects Library — Little Robot Sound Factory](https://opengameart.org/content/sci-fi-sound-effects-library) | CC-BY 3.0 | Requires attribution (alarms, robots, warp drives — exactly our gaps). Would break "no attribution required". |
| Sonniss GDC Audio Bundles | Royalty-free for use in a project | The licence forbids redistributing the sounds as a library, which a Foundry package does. |
| Mixkit | Free for use in projects | Forbids redistributing the sound files themselves. |
| Pixabay sound effects | Content licence | Same restriction on standalone redistribution. |
| ZapSplat (free tier) | Requires attribution | Attribution required. |
| PSFX (Peri's Sound Effects) | Module assets | Cannot be copied out of the module and bundled. |
| JB2A | Module assets | Same; also visual only. |

## Fetched but not used

| Source | Why |
| --- | --- |
| [60 CC0 Sci-Fi SFX — rubberduck](https://opengameart.org/content/60-cc0-sci-fi-sfx) | CC0 and downloaded, but the files are named `sfx_01a`, `sfx_02c`… with no description per file. They cannot be classified by name, and listening to 60 unidentified sounds to guess their role is not a reliable way to build a catalogue. Kept in `raw/` in case a later pass identifies them by ear. |
| Kenney Digital SFX Set, partially | Only the laser, phaser, zap, power-up and tone files were taken; the remaining beeps and sweeps are too generic to add value. |

## Freesound

Only sounds whose page states **CC0** were taken. The geiger family by
[cookies+policy](https://freesound.org/people/cookies+policy/) is marked "PUBLIC -(CC0)- DOMAIN" by
the author. Freesound serves originals only to logged-in users, so the public HQ preview MP3 was
used; each sound's page and licence box is snapshotted in `provenance/packs/freesound-*/`.
