// Best-effort aliases from PSFX database paths to SSE groups.
// PSFX paths are `psfx.<category>.<sub>...`; SSE looks up the longest matching prefix.
// These are suggestions, not a claim that the two libraries sound identical.
export const PSFX_MAP = {
  'weapon-swooshes': 'air.gust',
  'weapon-swooshes.light': 'air.gust',
  'weapon-swooshes.heavy': 'air.gust',
  'weapon-swooshes.fire': 'fantasy.fire',
  'weapon-swooshes.cold': 'fantasy.ice',
  'weapon-swooshes.necrotic': 'undead.ghost',
  'weapon-swooshes.psychic': 'psychedelic.hallucination',
  'weapon-swooshes.lightning': 'lightning.crackle',

  'impacts': 'impact.metal',
  'impacts.slashing': 'impact.metal',
  'impacts.bludgeoning': 'impact.blast',
  'impacts.magicaleffects': 'energy.field',

  'cantrips': 'fantasy.cast',
  'cantrips.fire-bolt': 'fantasy.fire',
  'cantrips.ray-of-frost': 'fantasy.ice',
  'cantrips.toll-the-dead': 'undead.ghost',
  'cantrips.mind-sliver': 'psychedelic.hallucination',
  'cantrips.eldritch-blast': 'energy.zap',
  'cantrips.acid-splash': 'misc.slime',
  'cantrips.shocking-grasp': 'lightning.strike',
  'cantrips.dancing-lights': 'light.lamp_on',
  'cantrips.light': 'light.lamp_on',
  'cantrips.create-bonfire': 'fire.loop',
  'cantrips.poison-spray': 'misc.slime',
  'cantrips.thunderclap': 'air.gust',
  'cantrips.gust': 'air.gust',
  'cantrips.sacred-flame': 'angelic.light',
  'cantrips.mending': 'ui.confirm',
  'cantrips.thaumaturgy': 'aura.pulse',
  'cantrips.prestidigitation': 'fantasy.cast',
  'cantrips.produce-flame': 'fire.crackle',
  'cantrips.chill-touch': 'fantasy.ice',

  'ranged-weapons': 'firearm.pistol',
  'ranged-weapons.longbow': 'air.gust',
  'ranged-weapons.guns': 'firearm.pistol',
  'weapon-attacks': 'impact.metal',
  'weapon-attacks.spear': 'impact.metal',
  'weapon-attacks.sword': 'impact.metal',

  'ambient': 'ambience.rain',
  'ambient.firesources': 'fire.loop',
  'doors': 'door.auto',
  'doors.clean': 'door.auto',

  '1st-level-spells': 'fantasy.cast',
  '1st-level-spells.entangle': 'nature.vines',
  '1st-level-spells.burning-hands': 'fantasy.fire',
  '1st-level-spells.arms-of-hadar': 'demonic.voice',
  '1st-level-spells.cure-wounds': 'angelic.light',
  '1st-level-spells.magic-missile': 'energy.field',
  '1st-level-spells.bless': 'angelic.light',
  '1st-level-spells.shield-spell': 'energy.field',
  '1st-level-spells.sleep': 'dream.ambient',
  '1st-level-spells.detect-magic': 'aura.shimmer',
  '1st-level-spells.dissonant-whispers': 'voice.whisper',
  '1st-level-spells.hideous-laughter': 'demonic.laugh',

  '2nd-level-spells': 'fantasy.cast',
  '2nd-level-spells.scorching-ray': 'fantasy.fire',
  '2nd-level-spells.misty-step': 'fantasy.portal',
  '2nd-level-spells.moonbeam': 'angelic.light',

  '3rd-level-spells': 'fantasy.cast',
  '3rd-level-spells.fireball': 'fantasy.fire',
  '3rd-level-spells.call-lightning': 'fantasy.lightning',

  '5th-level-spells': 'fantasy.ice',
  '5th-level-spells.cone-of-cold': 'fantasy.ice',

  'class-features': 'energy.powerup',
  'class-features.divine-smite': 'angelic.light',
  'class-features.bardic-inspiration': 'instrument.strings',

  'casting': 'fantasy.cast',
  'casting.fire': 'fantasy.fire',
  'casting.earth': 'nature.druid',
  'casting.water': 'water.splash',
  'casting.sound': 'voice.whisper',
  'casting.generic': 'fantasy.cast',
  'casting.on-token': 'aura.pulse',

  'ranged-magic': 'fantasy.cast',
  'ranged-magic.generic': 'fantasy.cast',

  'creature': 'animal.monster',
  'creature.movement': 'footsteps.grass',
  'creature.dragons': 'dragon.roar',
  'creature.sleeping': 'dream.ambient',

  'magic-signs': 'aura.pulse',
  'magic-signs.circle': 'aura.pulse',
  'magic-signs.rune': 'aura.shimmer',

  'incantations': 'voice.whisper',
  'incantations.masculine': 'voice.effort',
  'incantations.feminine': 'voice.whisper',
  'incantations.whispers': 'voice.whisper',

  'conditions': 'voice.pain',
  'conditions.boon': 'angelic.light',

  'consumables': 'potion.drink',
  'consumables.potions-vials': 'potion.drink',
  'consumables.food-and-drink': 'food.clink',

  'musical-instruments': 'instrument.strings',
  'musical-instruments.lute': 'instrument.strings'
};
