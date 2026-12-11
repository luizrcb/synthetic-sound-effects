const MODULE_ID = 'sse';

const CUES = [
  { pattern: /fire|flame|burn|scorch|inferno/i, cue: { energy: 'fire', role: 'cast' } },
  { pattern: /ice|frost|cold|freeze|snow/i, cue: { energy: 'cold', role: 'cast' } },
  { pattern: /lightning|shock|electric|thunder|storm/i, cue: { energy: 'electric', role: 'cast' } },
  { pattern: /necro|death|undead|vampire|wither/i, cue: { energy: 'necrotic', role: 'cast' } },
  { pattern: /radiant|holy|divine|heal|cure|bless/i, cue: { energy: 'light', role: 'cast' } },
  { pattern: /psychic|mind|dream|illusion/i, cue: { energy: 'psychic', role: 'cast' } },
  { pattern: /force|arcane|magic|missile|eldritch/i, cue: { energy: 'force', role: 'cast' } },
  { pattern: /acid|poison|slime|ooze/i, cue: { energy: 'acid', role: 'cast' } },
  { pattern: /gun|shot|rifle|pistol|shotgun/i, cue: { category: 'firearm' } },
  { pattern: /explos|grenade|bomb|cannon|artillery/i, cue: { category: 'explosive' } },
  { pattern: /door|gate|portal/i, cue: { category: 'door' } },
  { pattern: /dragon|wyrm|breath/i, cue: { category: 'dragon' } }
];

function cueFor(label) {
  return CUES.find(entry => entry.pattern.test(label))?.cue ?? null;
}

function tokenFrom(data) {
  return (
    data?.token ??
    data?.sourceToken ??
    data?.targetToken ??
    data?.actor?.getActiveTokens?.()[0] ??
    canvas.tokens?.controlled?.[0] ??
    null
  );
}

/**
 * Optional bridge for Automated Animations. It is off by default because AA may already play its own
 * sound; enable it when you want SSE to add or replace the cue.
 */
export function registerAABridge() {
  Hooks.on('aa.preAnimationStart', async data => {
    try {
      if (!game.settings.get(MODULE_ID, 'aaBridge')) return;
      const sse = game.modules.get(MODULE_ID)?.api;
      if (!sse) return;

      const label = [
        data?.item?.name,
        data?.animation?.name,
        data?.animationName,
        data?.name,
        data?.label
      ]
        .filter(Boolean)
        .join(' ');
      const cue = cueFor(label);
      if (!cue) return;

      await sse.ready;
      const sound = sse.resolve(cue);
      if (sound) sse.play(sound, { token: tokenFrom(data) });
    } catch (error) {
      console.warn(`${MODULE_ID} | AA bridge could not play a cue`, error);
    }
  });
}
