// Plays the SSE group aliased to a PSFX path.
// Change the path to the PSFX entry your AA preset or macro uses.
const sse = game.modules.get('sse')?.api;
if (!sse) return ui.notifications.error('SSE is not active.');
await sse.ready;

const token = canvas.tokens?.controlled?.[0];
const path = 'psfx.3rd-level-spells.fireball';
const group = sse.compat.psfx(path);

if (!group) return ui.notifications.warn(`No SSE alias for ${path}.`);
sse.play(group, { token });
ui.notifications.info(`SSE: ${path} → ${group}`);
