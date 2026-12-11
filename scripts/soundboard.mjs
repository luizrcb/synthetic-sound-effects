const MODULE_ID = 'sse';
const WINDOW_ID = 'sse-soundboard';

const auditionUrl = () => `modules/${MODULE_ID}/audition.html`;

/** The iframe that hosts the same page as the repository's audition.html. */
function frame() {
  return `<iframe
    src="${auditionUrl()}"
    title="SSE Soundboard"
    allow="autoplay"
    style="width:100%;height:75vh;min-height:520px;border:0;border-radius:4px;background:#14161a"
  ></iframe>`;
}

/**
 * Opens the soundboard in a Foundry window. Falls back to a browser window if the Foundry
 * dialog classes are unavailable.
 */
export function openSoundboard() {
  const existing = Object.values(ui.windows ?? {}).find(app => app.id === WINDOW_ID);
  if (existing) {
    existing.bringToTop?.();
    return existing;
  }

  const width = Math.min((window.innerWidth || 1280) - 80, 1280);
  const height = Math.min((window.innerHeight || 900) - 80, 900);
  const V2 = globalThis.foundry?.applications?.api?.DialogV2;

  if (V2) {
    const dialog = new V2({
      window: { title: 'SSE Soundboard', resizable: true },
      position: { width, height },
      content: frame(),
      buttons: [
        {
          action: 'close',
          label: 'Close',
          default: true,
          callback: () => {}
        }
      ]
    });
    dialog.render({ force: true });
    return dialog;
  }

  if (typeof Dialog !== 'undefined') {
    const dialog = new Dialog(
      {
        title: 'SSE Soundboard',
        content: frame(),
        buttons: { close: { label: 'Close' } }
      },
      { width, height, resizable: true, id: WINDOW_ID }
    );
    dialog.render(true);
    return dialog;
  }

  // Last resort: a normal browser window still gives the full audition page.
  window.open(auditionUrl(), WINDOW_ID, `width=${width},height=${height}`);
  return null;
}

/** Adds the scene-control button and the Alt+S keybinding. Safe to call more than once. */
export function registerSoundboard() {
  Hooks.on('getSceneControlButtons', controls => {
    const token = Array.isArray(controls)
      ? controls.find(control => control.name === 'token')
      : controls.tokens ?? controls.token;
    if (!token?.tools) return;

    const tool = {
      name: 'sse-soundboard',
      title: 'SSE Soundboard',
      icon: 'fas fa-music',
      button: true,
      visible: true,
      onClick: () => openSoundboard()
    };

    if (Array.isArray(token.tools)) token.tools.push(tool);
    else token.tools[tool.name] = tool;
  });

  if (game.keybindings?.register) {
    game.keybindings.register(MODULE_ID, 'soundboard', {
      name: 'SSE.Soundboard',
      hint: 'SSE.SoundboardHint',
      editable: [{ key: 'KeyS', modifiers: ['Alt'] }],
      onDown: () => {
        openSoundboard();
        return true;
      }
    });
  }
}
