// Resolves a cue to a sound and plays it at the selected token.
// The resolver relaxes filters, so it still finds something if the exact combination is missing.
const sse = game.modules.get('sse')?.api;
if (!sse) return ui.notifications.error('SSE is not active.');
await sse.ready;

const token = canvas.tokens?.controlled?.[0];
if (!token) return ui.notifications.warn('Select a token first.');

const cue = {
  damageType: 'fire',
  role: 'cast',
  mood: 'danger'
};

const sound = sse.resolve(cue);
if (!sound) return ui.notifications.warn('No SSE sound fits that cue.');

sse.play(sound, { token });
ui.notifications.info(`SSE: ${sound.id}`);
