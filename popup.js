import { getNotes, h } from './shared.js';

const app = document.getElementById('app');
(async () => {
  const notes = await getNotes();
  let key = '';
  try { key = ((await chrome.commands.getAll()).find((c) => c.name === 'save-selection') || {}).shortcut || ''; } catch (e) { /* ignore */ }
  const recent = notes.slice(0, 4);
  app.replaceChildren(
    h('h1', {}, 'Dafter'),
    h('p', { class: 'sub' }, `${notes.length} saved. ` + (key ? `Select text, then press ${key}, or right-click → Save to Dafter.` : 'Select text, then right-click → Save to Dafter. (Set a shortcut at chrome://extensions/shortcuts.)')),
    h('div', {}, recent.length
      ? recent.map((n) => h('div', { class: 'note' }, h('p', { class: 'txt', dir: 'auto' }, n.text.length > 160 ? n.text.slice(0, 157) + '…' : n.text),
          n.host ? h('p', { class: 'src' }, n.host) : null))
      : h('p', { class: 'empty' }, 'Nothing saved yet.')),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: () => chrome.runtime.openOptionsPage() }, 'Open notebook')));
})();
