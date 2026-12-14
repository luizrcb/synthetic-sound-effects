// Fires a recolored JB2A laser shot from the selected token to the targeted token.
// Requires Sequencer and the free JB2A animation pack. SSE supplies the sound.
// Change `soundGroup`, the palette, or the scale to taste.
const sse = game.modules.get('sse')?.api;
if (!sse) return ui.notifications.error('SSE is not active.');
await sse.ready;

const token = canvas.tokens?.controlled?.[0];
const target = [...(game.user.targets ?? [])][0];
if (!token) return ui.notifications.warn('Select a token first.');
if (!target) return ui.notifications.warn('Target a token first.');

const soundGroup = 'laser.heavy'; // 'laser.light', 'laser.beam', 'energy.zap'
const palette = ['#33ccff', '#ff3344', '#cc66ff', '#66ff99', '#ffaa33'];
const color = palette[Math.floor(Math.random() * palette.length)];
const scale = 0.8 + Math.random() * 0.4;

new Sequence()
  .effect()
  .file('jb2a.lasershot.green') // free JB2A asset; tint changes the color
  .atLocation(token)
  .moveTowards(target) // travels from the selected token to the target
  .moveSpeed(20) // grid units per second; lower = slower bolt
  .rotateTowards(target)
  .tint(color)
  .scale(scale)
  .play();

// For a continuous beam instead of a travelling bolt, replace the three
// move/rotate lines above with:
//   .stretchTo(target)
//   .anchor({ x: 0, y: 0.5 })

sse.play(soundGroup, { token });
