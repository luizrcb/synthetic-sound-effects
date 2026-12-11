// Plays one random variant from a group, at the selected token.
// Change the group to any path from the soundboard, e.g. 'firearm.rifle', 'fantasy.fire'.
const sse = game.modules.get('sse')?.api;
if (!sse) return ui.notifications.error('SSE is not active.');
await sse.ready;

const group = 'laser.heavy';
const token = canvas.tokens?.controlled?.[0];
if (!token) return ui.notifications.warn('Select a token first.');

sse.play(group, { token });
