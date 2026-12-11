// Opens the SSE soundboard inside Foundry.
const sse = game.modules.get('sse')?.api;
if (!sse) return ui.notifications.error('SSE is not active.');
await sse.ready;
sse.soundboard();
