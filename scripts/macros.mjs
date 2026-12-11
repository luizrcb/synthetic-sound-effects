const MODULE_ID = 'sse';

const MACROS = [
  {
    name: 'SSE: Soundboard',
    img: 'icons/svg/sound.svg',
    command: `const sse = game.modules.get('sse')?.api;
if (!sse) return ui.notifications.error('SSE is not active.');
await sse.ready;
sse.soundboard();`
  },
  {
    name: 'SSE: Play random group',
    img: 'icons/svg/dice-target.svg',
    command: `const sse = game.modules.get('sse')?.api;
if (!sse) return ui.notifications.error('SSE is not active.');
await sse.ready;
const token = canvas.tokens?.controlled?.[0];
if (!token) return ui.notifications.warn('Select a token first.');
sse.play('laser.heavy', { token });`
  },
  {
    name: 'SSE: Play cue',
    img: 'icons/svg/fire.svg',
    command: `const sse = game.modules.get('sse')?.api;
if (!sse) return ui.notifications.error('SSE is not active.');
await sse.ready;
const token = canvas.tokens?.controlled?.[0];
if (!token) return ui.notifications.warn('Select a token first.');
const sound = sse.resolve({ damageType: 'fire', role: 'cast', mood: 'danger' });
if (!sound) return ui.notifications.warn('No SSE sound fits that cue.');
sse.play(sound, { token });
ui.notifications.info('SSE: ' + sound.id);`
  },
  {
    name: 'SSE: Stop sounds',
    img: 'icons/svg/clockwork.svg',
    command: `const sse = game.modules.get('sse')?.api;
if (!sse) return ui.notifications.error('SSE is not active.');
await sse.ready;
sse.stopAll();
ui.notifications.info('SSE sounds stopped.');`
  },
  {
    name: 'SSE: Play PSFX alias',
    img: 'icons/svg/aura.svg',
    command: `const sse = game.modules.get('sse')?.api;
if (!sse) return ui.notifications.error('SSE is not active.');
await sse.ready;
const path = 'psfx.3rd-level-spells.fireball';
const group = sse.compat.psfx(path);
if (!group) return ui.notifications.warn('No SSE alias for ' + path + '.');
const token = canvas.tokens?.controlled?.[0];
sse.play(group, { token });`
  }
];

async function folder() {
  return game.folders?.find?.(entry => entry.type === 'Macro' && entry.name === 'SSE') ?? null;
}

/** Creates (or refreshes) a folder of ready-to-use SSE macros in the world. */
export async function installMacros() {
  if (!game.user?.isGM) {
    ui.notifications.warn('Only a GM can install the SSE macros.');
    return null;
  }

  let target = await folder();
  if (!target) target = await Folder.create({ name: 'SSE', type: 'Macro', color: '#63e0ff' });

  const existing = new Map(
    (game.macros?.contents ?? game.macros ?? [])
      .filter(macro => macro.folder?.id === target.id || macro.folder === target.id)
      .map(macro => [macro.name, macro])
  );

  const created = [];
  for (const definition of MACROS) {
    const current = existing.get(definition.name);
    if (current) {
      await current.update({ command: definition.command, img: definition.img, type: 'script' });
      created.push(current);
    } else {
      created.push(
        await Macro.create({
          name: definition.name,
          type: 'script',
          img: definition.img,
          command: definition.command,
          folder: target.id
        })
      );
    }
  }
  ui.notifications.info(`SSE: ${created.length} macros ready in the SSE folder.`);
  return created;
}

/** Adds the macro-installer button to the Token scene controls. */
export function registerMacroInstaller() {
  Hooks.on('getSceneControlButtons', controls => {
    const token = Array.isArray(controls)
      ? controls.find(control => control.name === 'token')
      : controls.tokens ?? controls.token;
    if (!token?.tools) return;

    const tool = {
      name: 'sse-macros',
      title: 'Install SSE macros',
      icon: 'fas fa-screwdriver-wrench',
      button: true,
      visible: true,
      onClick: () => installMacros()
    };

    if (Array.isArray(token.tools)) token.tools.push(tool);
    else token.tools[tool.name] = tool;
  });
}
