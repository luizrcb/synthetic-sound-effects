const MODULE_ID = 'sse';
const WINDOW_ID = 'sse-soundboard';
const CATALOGUE_PATH = `modules/${MODULE_ID}/audio-index.json`;

/** The catalogue is read once per session: the soundboard and the API share it. */
let catalogue = null;

const STYLE = `
  .sse-soundboard { display:flex; flex-direction:row; gap:10px; height:100%; min-height:0; }
  .sse-soundboard-categories { flex:0 0 170px; display:flex; flex-direction:column; gap:2px; overflow:auto;
    min-height:0; padding-right:6px; border-right:1px solid rgba(127,127,127,.35); }
  .sse-soundboard-categories button { text-align:left; white-space:nowrap; }
  .sse-soundboard-categories button.is-active { font-weight:700; outline:1px solid currentColor; }
  .sse-soundboard-main { flex:1 1 auto; display:flex; flex-direction:column; gap:6px; min-width:0; min-height:0; }
  .sse-soundboard-controls { display:flex; gap:6px; flex-wrap:wrap; align-items:center; }
  .sse-soundboard-controls input[type=search] { flex:1 1 220px; min-width:160px; }
  .sse-soundboard-status { font-size:12px; opacity:.8; min-height:1.2em; }
  .sse-soundboard-list { flex:1 1 auto; overflow:auto; min-height:0; border-top:1px solid rgba(127,127,127,.35); }
  .sse-soundboard table { width:100%; border-collapse:collapse; }
  .sse-soundboard th { position:sticky; top:0; z-index:1; text-align:left; font-size:11px; text-transform:uppercase;
    letter-spacing:.06em; padding:4px 6px; background:var(--color-bg-option, #f3f0e8); }
  .sse-soundboard td { padding:3px 6px; border-bottom:1px solid rgba(127,127,127,.2); vertical-align:middle; }
  .sse-soundboard tr.is-playing td { background:rgba(99,224,255,.14); }
  .sse-soundboard .sse-play { width:28px; height:24px; padding:0; line-height:1; }
  .sse-soundboard code { font-size:11px; opacity:.7; display:block; }
  .sse-soundboard .sse-meta { font-size:11px; opacity:.7; white-space:nowrap; }
  @media (max-width:700px) {
    .sse-soundboard { flex-direction:column; }
    .sse-soundboard-categories { flex:0 0 auto; flex-direction:row; flex-wrap:wrap; max-height:28%;
      border-right:0; border-bottom:1px solid rgba(127,127,127,.35); padding:0 0 6px; }
  }
`;

const soundFile = sound => `modules/${MODULE_ID}/${sound.file}`;

/** The module's own volume and the sound's starting trim, as the API does. */
function volumeOf(sound) {
  let master = 0.8;
  try {
    master = Number(game.settings.get(MODULE_ID, 'masterVolume')) || 0.8;
  } catch {
    /* settings not ready */
  }
  const gain = Number(sound?.gainDb ?? 0);
  return Math.min(1, Math.max(0, master * 10 ** (gain / 20)));
}

/** One small element, so the board needs no template file. */
function element(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

async function readCatalogue() {
  if (catalogue) return catalogue;
  const response = await fetch(CATALOGUE_PATH);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  catalogue = await response.json();
  return catalogue;
}

/**
 * Builds the board in the rendered window: search, category, play and stop. It reads the same
 * catalogue as the API, so there is no page to embed and nothing a browser can sandbox.
 */
function buildSoundboard(host) {
  host.style.cssText = 'height:70vh;min-height:0;display:flex;flex-direction:column';
  const sheet = element('style');
  sheet.textContent = STYLE;
  host.replaceChildren(sheet);

  const root = element('div', 'sse-soundboard');
  const sidebar = element('div', 'sse-soundboard-categories');
  const main = element('div', 'sse-soundboard-main');
  const controls = element('div', 'sse-soundboard-controls');
  const search = element('input');
  search.type = 'search';
  search.placeholder = 'Filter by name, id or tag';
  const stop = element('button', 'sse-stop', 'Stop');
  stop.type = 'button';
  stop.disabled = true;
  const count = element('span', 'sse-meta');
  controls.append(search, stop, count);

  const status = element('div', 'sse-soundboard-status', 'Loading…');
  const list = element('div', 'sse-soundboard-list');
  main.append(controls, status, list);
  root.append(sidebar, main);
  host.append(root);

  let playing = null;
  let playingButton = null;
  let playingSound = null;

  /** A play button is a toggle: ▶ starts, ■ stops the sound it belongs to. */
  const setButtonState = (button, isPlaying, sound) => {
    button.textContent = isPlaying ? '■' : '▶';
    button.title = `${isPlaying ? 'Stop' : 'Play'} ${sound.label}`;
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
    button.closest('tr')?.classList.toggle('is-playing', isPlaying);
  };

  const stopPlaying = () => {
    if (playing) {
      try {
        playing.stop();
      } catch {
        /* already stopped */
      }
    }
    if (playingButton && playingSound) setButtonState(playingButton, false, playingSound);
    playing = null;
    playingButton = null;
    playingSound = null;
    stop.disabled = true;
  };

  const play = async (sound, button) => {
    stopPlaying();
    try {
      const played = await Promise.resolve(
        foundry.audio.AudioHelper.play(
          { src: soundFile(sound), volume: volumeOf(sound), loop: !!sound.loop, autoplay: true },
          false
        )
      );
      playing = played;
      playingButton = button;
      playingSound = sound;
      setButtonState(button, true, sound);
      stop.disabled = false;
      status.textContent = sound.loop ? `${sound.label} (loop)` : sound.label;
      if (!sound.loop) {
        window.setTimeout(() => {
          if (playing === played) stopPlaying();
        }, Math.max(500, Math.ceil((Number(sound.duration) || 4) * 1000) + 200));
      }
    } catch (error) {
      console.warn(`${MODULE_ID} | could not play ${sound.id}`, error);
      status.textContent = `Could not play ${sound.id}`;
    }
  };

  stop.addEventListener('click', stopPlaying);

  readCatalogue()
    .then(data => {
      const sounds = [...(data.sounds ?? [])].sort(
        (a, b) => `${a.category}`.localeCompare(`${b.category}`) || `${a.label}`.localeCompare(`${b.label}`)
      );
      const byId = new Map(sounds.map(sound => [sound.id, sound]));
      const categories = [...new Set(sounds.map(sound => sound.category))].sort();

      const counts = new Map();
      for (const sound of sounds) {
        counts.set(sound.category, (counts.get(sound.category) ?? 0) + 1);
      }
      let chosen = '';

      const makeCategory = (value, label, total) => {
        const button = element('button', 'sse-category', `${label} (${total})`);
        button.type = 'button';
        button.dataset.category = value;
        button.classList.toggle('is-active', value === chosen);
        button.setAttribute('aria-pressed', value === chosen ? 'true' : 'false');
        return button;
      };

      sidebar.append(makeCategory('', 'All', sounds.length));
      for (const name of categories) sidebar.append(makeCategory(name, name, counts.get(name) ?? 0));

      sidebar.addEventListener('click', event => {
        const button = event.target.closest('button[data-category]');
        if (!button) return;
        chosen = button.dataset.category;
        for (const other of sidebar.querySelectorAll('button[data-category]')) {
          const active = other === button;
          other.classList.toggle('is-active', active);
          other.setAttribute('aria-pressed', active ? 'true' : 'false');
        }
        apply();
      });

      const table = element('table');
      const head = element('thead');
      const headRow = element('tr');
      for (const label of ['', 'Sound', 'Category', 'Length']) headRow.append(element('th', '', label));
      head.append(headRow);
      const body = element('tbody');
      const fragment = document.createDocumentFragment();
      const rows = [];

      for (const sound of sounds) {
        const row = element('tr');
        row.dataset.category = sound.category;
        row.dataset.search = `${sound.id} ${sound.label} ${sound.category} ${(sound.tags ?? []).join(' ')}`.toLowerCase();

        const playCell = element('td');
        const playButton = element('button', 'sse-play', '▶');
        playButton.type = 'button';
        playButton.dataset.id = sound.id;
        setButtonState(playButton, false, sound);
        playCell.append(playButton);

        const what = element('td');
        what.append(element('strong', '', sound.label), element('code', '', sound.id));

        const meta = element('td', '', sound.category);
        const length = element('td', 'sse-meta',
          `${Number(sound.duration || 0).toFixed(2)} s${sound.loop ? ' · loop' : ''}`);

        row.append(playCell, what, meta, length);
        fragment.append(row);
        rows.push(row);
      }

      body.append(fragment);
      table.append(head, body);
      list.append(table);

      body.addEventListener('click', event => {
        const button = event.target.closest('button[data-id]');
        if (!button) return;
        if (playingButton === button) {
          stopPlaying();
          return;
        }
        const sound = byId.get(button.dataset.id);
        if (sound) play(sound, button);
      });

      const apply = () => {
        const query = search.value.trim().toLowerCase();
        let visible = 0;
        for (const row of rows) {
          const show = (!chosen || row.dataset.category === chosen) &&
            (!query || row.dataset.search.includes(query));
          row.hidden = !show;
          if (show) visible += 1;
        }
        count.textContent = `${visible} / ${rows.length} sounds`;
        status.textContent = '';
      };

      search.addEventListener('input', apply);
      apply();
    })
    .catch(error => {
      console.warn(`${MODULE_ID} | the catalogue could not be read`, error);
      status.textContent = 'The catalogue could not be read.';
    });
}

/**
 * Opens the soundboard in a Foundry window. The catalogue is rendered in the window itself:
 * Foundry serves a module's .html files as text/plain and sandboxed, so an iframe cannot run them.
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
      id: WINDOW_ID,
      window: { title: 'SSE Soundboard', resizable: true },
      position: { width, height },
      content: '<div class="sse-soundboard-host"></div>',
      buttons: [
        {
          action: 'close',
          label: 'Close',
          default: true,
          callback: () => {}
        }
      ]
    });
    dialog.render({ force: true }).then(() => {
      const host =
        dialog.element?.querySelector('.sse-soundboard-host') ??
        dialog.element?.querySelector('.dialog-content');
      if (host) buildSoundboard(host);
    });
    return dialog;
  }

  // Older cores: a plain browser window is the last resort.
  window.open(CATALOGUE_PATH, WINDOW_ID, `width=${width},height=${height}`);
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
      onChange: () => openSoundboard()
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
