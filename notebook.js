import { getNotes, saveNotes, getSettings, saveSettings, addNote, parseTags, filterNotes, allTags, searchLinks, toMarkdown, toCsv, h } from './shared.js';

const app = document.getElementById('app');
const toast = document.getElementById('toast');
let notes = [], settings, query = '', tag = '', editing = null, delArm = null, toastTimer;

function say(m) { toast.textContent = m; toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 1600); }
async function copy(text) { try { await navigator.clipboard.writeText(text); say('Copied'); } catch (e) { say('Could not copy'); } }
function download(name, text, type) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove();
}
const day = (ms) => new Date(ms).toISOString().slice(0, 10);

function noteCard(n) {
  const links = searchLinks(n.text);
  const card = h('div', { class: 'note' }, h('p', { class: 'txt', dir: 'auto' }, n.text));
  const src = [];
  if (n.url) src.push(h('a', { href: n.url, target: '_blank', rel: 'noopener noreferrer' }, n.title || n.host || n.url));
  src.push((n.url ? ' · ' : '') + 'saved ' + day(n.created));
  card.append(h('p', { class: 'src' }, src));
  if (n.tags.length) card.append(h('div', { class: 'tags' }, n.tags.map((t) => h('span', { class: 'tag' }, '#' + t))));
  if (n.note) card.append(h('div', { class: 'mine', dir: 'auto' }, n.note));
  card.append(h('div', { class: 'more' }, 'Read more:', links.map((l) => h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer' }, l.name))));
  if (editing === n.id) {
    const tags = h('input', { type: 'text', value: n.tags.join(', '), placeholder: 'tags, separated by commas', 'aria-label': 'Tags' });
    const note = h('textarea', { 'aria-label': 'Your note', placeholder: 'Your note (optional)', dir: 'auto' }, n.note);
    card.append(h('div', { class: 'row' }, tags), h('div', { class: 'row' }, note),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: async () => {
        n.tags = parseTags(tags.value); n.note = note.value.trim().slice(0, 2000); editing = null; await saveNotes(notes); render(); } }, 'Save'),
        h('button', { type: 'button', onclick: () => { editing = null; render(); } }, 'Cancel')));
  } else {
    const armed = delArm === n.id;
    card.append(h('div', { class: 'row' },
      h('button', { type: 'button', onclick: () => copy(n.text) }, 'Copy'),
      h('button', { type: 'button', onclick: () => { editing = n.id; render(); } }, 'Tags & note'),
      h('button', { type: 'button', onclick: async () => {
        if (!armed) { delArm = n.id; render(); setTimeout(() => { if (delArm === n.id) { delArm = null; render(); } }, 3000); return; }
        notes = notes.filter((x) => x.id !== n.id); delArm = null; await saveNotes(notes); render(); } }, armed ? 'Click again to delete' : 'Delete')));
  }
  return card;
}

function render() {
  const shown = filterNotes(notes, query, tag);
  const tags = allTags(notes);
  const search = h('input', { type: 'search', id: 'q', value: query, placeholder: 'Search your notebook', 'aria-label': 'Search',
    oninput: (e) => { query = e.target.value; const pos = e.target.selectionStart; render(); const q = document.getElementById('q'); q.focus(); q.setSelectionRange(pos, pos); } });
  const add = h('textarea', { 'aria-label': 'Add a note', placeholder: 'Add something by hand…', dir: 'auto' });
  const hours = h('input', { type: 'number', min: 1, max: 24, value: settings.hours, 'aria-label': 'Hours between reminders',
    onchange: async (e) => { settings.hours = Math.min(24, Math.max(1, parseInt(e.target.value, 10) || 4)); e.target.value = settings.hours; await saveSettings(settings); say('Saved'); } });
  app.replaceChildren(
    h('h1', {}, 'Dafter'),
    h('p', { class: 'sub' }, `${notes.length} saved. Select text on any page, then use your shortcut or right-click → Save to Dafter.`),
    h('section', { class: 'section' }, search,
      tags.length ? h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by tag' }, [h('button', { type: 'button', class: 'chip' + (!tag ? ' on' : ''), onclick: () => { tag = ''; render(); } }, 'All'),
        ...tags.map((t) => h('button', { type: 'button', class: 'chip' + (tag === t ? ' on' : ''), 'aria-pressed': String(tag === t), onclick: () => { tag = t; render(); } }, '#' + t))]) : null),
    h('div', {}, shown.length ? shown.map(noteCard) : h('p', { class: 'empty' }, notes.length ? 'Nothing matches.' : 'Nothing saved yet. Select a phrase on any page and save it.')),
    h('section', { class: 'section' }, h('h2', {}, 'Add by hand'), add,
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: async () => {
        const r = await addNote({ text: add.value }); if (r.status === 'saved') { notes = await getNotes(); render(); say('Saved'); } else say(r.status === 'dup' ? 'Already saved' : 'Type something first'); } }, 'Add'))),
    h('section', { class: 'section' }, h('h2', {}, 'Gentle reminders'),
      h('p', { class: 'sub' }, 'Every few hours, a system notification shows one of your saved notes so it does not get forgotten. Off by default.'),
      h('div', { class: 'field' }, h('label', {}, h('input', { type: 'checkbox', checked: settings.resurface, onchange: async (e) => { settings.resurface = e.target.checked; await saveSettings(settings); say('Saved'); } }), ' Remind me'),
        h('span', {}, 'every'), hours, h('span', {}, 'hours, between'),
        h('input', { type: 'time', value: settings.start, 'aria-label': 'From', onchange: async (e) => { if (e.target.value) { settings.start = e.target.value; await saveSettings(settings); say('Saved'); } } }), h('span', {}, 'and'),
        h('input', { type: 'time', value: settings.end, 'aria-label': 'To', onchange: async (e) => { if (e.target.value) { settings.end = e.target.value; await saveSettings(settings); say('Saved'); } } })),
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: async () => { const r = await chrome.runtime.sendMessage({ type: 'remind-now' }); if (!r || !r.shown) say('Save a note first'); } }, 'Show one now'))),
    h('section', { class: 'section' }, h('h2', {}, 'Export'),
      h('div', { class: 'row' },
        h('button', { type: 'button', onclick: () => copy(toMarkdown(shown)) }, `Copy as text (${shown.length})`),
        h('button', { type: 'button', onclick: () => download('dafter.md', toMarkdown(shown), 'text/markdown') }, 'Download .md'),
        h('button', { type: 'button', onclick: () => download('dafter.csv', toCsv(shown), 'text/csv') }, 'Download .csv')),
      h('p', { class: 'sub' }, 'Exports what is currently shown (use search or a tag to export part of it). Open the .csv in Excel; paste the text into Word.')),
    h('p', { class: 'sub' }, 'Everything stays on this device. Dafter reads only the text you select when you save it, and never sends anything anywhere.'));
}
(async () => { notes = await getNotes(); settings = await getSettings(); render(); })();
