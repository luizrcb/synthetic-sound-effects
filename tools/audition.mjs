#!/usr/bin/env node
/**
 * Writes audition.html: every sound in the catalogue with its player, grouped and filterable, so
 * the library can be listened to in one pass.
 *
 * Ticking a sound marks it for rejection; "Export rejects" downloads the ids as JSON. Nothing is
 * changed by the page itself.
 *
 *   node tools/audition.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'audio-index.json'), 'utf8'));

const escape = value =>
  `${value ?? ''}`.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const categories = Object.keys(manifest.categories).sort();

const rows = manifest.sounds
  .map(sound => {
    const facets = Object.entries(sound.facets ?? {})
      .flatMap(([key, value]) => [key, ...(Array.isArray(value) ? value : [value])])
      .join(' ');
    const groups = (sound.groups ?? []).slice(0, 6).map(group => `<span class="tag">${escape(group)}</span>`).join('');
    return `<tr data-category="${escape(sound.category)}" data-search="${escape(
      `${sound.id} ${sound.label} ${sound.tags.join(' ')} ${facets} ${(sound.groups ?? []).join(' ')} ${sound.source.pack}`.toLowerCase()
    )}">
  <td class="pick"><input type="checkbox" data-id="${escape(sound.id)}" aria-label="Reject ${escape(sound.label)}"></td>
  <td class="what">
    <strong>${escape(sound.label)}</strong>
    <code>${escape(sound.id)}</code>
    <div class="tags">${groups}</div>
  </td>
  <td class="meta">${escape(sound.category)}${sound.loop ? ' · loop' : ''}<br>${sound.duration.toFixed(2)} s</td>
  <td class="player"><audio controls preload="none" src="${escape(sound.file)}"></audio></td>
  <td class="src">${escape(sound.source.pack)}<br><span>${escape(sound.source.originalFile)}</span></td>
</tr>`;
  })
  .join('\n');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SSE — Synthetic Sound Effects · audition</title>
<style>
  :root { color-scheme: dark; --bg:#14161a; --panel:#1c1f25; --line:#2a2f38; --text:#e8e6e1; --dim:#9aa1ad; --tech:#63e0ff; --bad:#ff6b6b; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--text); font:14px/1.45 ui-sans-serif, system-ui, sans-serif; }
  header { position:sticky; top:0; z-index:2; background:rgba(20,22,26,.96); border-bottom:1px solid var(--line); padding:14px 20px; backdrop-filter:blur(6px); }
  h1 { margin:0 0 6px; font-size:16px; letter-spacing:.02em; }
  .sub { color:var(--dim); font-size:12px; }
  .sub b { color:var(--tech); font-weight:600; }
  .controls { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-top:12px; }
  button, input[type=search] { background:var(--panel); color:var(--text); border:1px solid var(--line); border-radius:6px; padding:5px 10px; font:inherit; }
  button { cursor:pointer; }
  button.on { border-color:var(--tech); color:var(--tech); }
  input[type=search] { min-width:240px; }
  .spacer { flex:1; }
  main { padding:10px 20px 60px; }
  table { width:100%; border-collapse:collapse; }
  th { text-align:left; font-size:11px; text-transform:uppercase; letter-spacing:.08em; color:var(--dim); padding:10px 8px; border-bottom:1px solid var(--line); }
  td { padding:8px; border-bottom:1px solid var(--line); vertical-align:middle; }
  tr:hover td { background:#191c22; }
  code { color:var(--dim); font-size:11px; display:block; }
  .tags { margin-top:4px; display:flex; flex-wrap:wrap; gap:4px; }
  .tag { font-size:10px; color:var(--dim); border:1px solid var(--line); border-radius:999px; padding:1px 7px; }
  .meta { color:var(--dim); font-size:12px; white-space:nowrap; }
  .src { color:var(--dim); font-size:11px; max-width:220px; }
  .src span { opacity:.65; }
  audio { width:270px; height:32px; }
  .pick { width:34px; }
  .pick input { accent-color:var(--bad); transform:scale(1.15); }
  tr.rejected { opacity:.45; }
  .hint { color:var(--dim); font-size:12px; }
  .count { color:var(--bad); font-weight:600; }
</style>
</head>
<body>
<header>
  <h1>SSE — Synthetic Sound Effects · audition</h1>
  <div class="sub"><b>${manifest.count}</b> sounds · <b>${categories.length}</b> categories · <b>${manifest.licence}</b> · no attribution required · ${(manifest.sounds.reduce((sum, s) => sum + s.bytes, 0) / 1048576).toFixed(1)} MB</div>
  <div class="controls">
    <button data-cat="" class="on">All</button>
    ${categories.map(category => `<button data-cat="${escape(category)}">${escape(category)} (${manifest.categories[category]})</button>`).join('\n    ')}
    <input type="search" id="q" placeholder="Filter by name, id or tag">
    <span class="spacer"></span>
    <span class="hint">Ticked <span class="count" id="rejected">0</span></span>
    <button id="export">Export rejects</button>
    <button id="clear">Clear</button>
  </div>
</header>
<main>
  <table>
    <thead><tr><th></th><th>Sound</th><th>Kind</th><th>Listen</th><th>Source</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>
</main>
<script>
  const buttons = [...document.querySelectorAll('button[data-cat]')];
  const rows = [...document.querySelectorAll('tbody tr')];
  const search = document.getElementById('q');
  let category = '';

  const apply = () => {
    const query = search.value.trim().toLowerCase();
    for (const row of rows) {
      const inCategory = !category || row.dataset.category === category;
      const matches = !query || row.dataset.search.includes(query);
      row.hidden = !(inCategory && matches);
    }
  };

  for (const button of buttons) {
    button.addEventListener('click', () => {
      category = button.dataset.cat;
      for (const other of buttons) other.classList.toggle('on', other === button);
      apply();
    });
  }
  search.addEventListener('input', apply);

  const boxes = [...document.querySelectorAll('input[type=checkbox]')];
  const counter = document.getElementById('rejected');
  const refresh = () => {
    const picked = boxes.filter(box => box.checked);
    counter.textContent = picked.length;
    for (const box of boxes) box.closest('tr').classList.toggle('rejected', box.checked);
    localStorage.setItem('sse-rejects', JSON.stringify(picked.map(box => box.dataset.id)));
  };
  for (const box of boxes) box.addEventListener('change', refresh);

  const saved = JSON.parse(localStorage.getItem('sse-rejects') || '[]');
  for (const box of boxes) box.checked = saved.includes(box.dataset.id);
  refresh();

  document.getElementById('export').addEventListener('click', () => {
    const ids = boxes.filter(box => box.checked).map(box => box.dataset.id);
    const blob = new Blob([JSON.stringify({ rejected: ids }, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'rejects.json';
    link.click();
    URL.revokeObjectURL(link.href);
  });

  document.getElementById('clear').addEventListener('click', () => {
    for (const box of boxes) box.checked = false;
    refresh();
  });
</script>
</body>
</html>
`;

fs.writeFileSync(path.join(ROOT, 'audition.html'), html);
console.log(`audition.html: ${manifest.count} sounds, ${categories.length} categories`);
