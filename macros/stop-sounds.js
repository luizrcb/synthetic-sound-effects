// Stops sounds and loops started through the SSE API.
const sse = game.modules.get('sse')?.api;
if (!sse) return ui.notifications.error('SSE is not active.');
await sse.ready;
sse.stopAll();
ui.notifications.info('SSE sounds stopped.');
