import { getNotes, updateNotes, dayOf as day, getSettings, saveSettings, addNote, parseTags, filterNotes, allTags, searchLinks, toMarkdown, toCsv, h, fa } from './shared.js';

const app = document.getElementById('app');
const toast = document.getElementById('toast');
let notes = [], settings, query = '', tag = '', editing = null, delArm = null, draft = '', toastTimer;

function say(m) { toast.textContent = m; toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 1600); }
async function copy(text) { try { await navigator.clipboard.writeText(text); say('کپی شد'); } catch (e) { say('کپی نشد'); } }
function download(name, text, type) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove();
}

function noteCard(n) {
  const links = searchLinks(n.text);
  const card = h('div', { class: 'note' }, h('p', { class: 'txt', dir: 'auto' }, n.text));
  const src = [];
  if (n.url) src.push(h('a', { href: n.url, target: '_blank', rel: 'noopener noreferrer' }, n.title || n.host || n.url));
  src.push((n.url ? ' · ' : '') + 'ذخیره در ' + day(n.created));
  card.append(h('p', { class: 'src' }, src));
  if (n.tags.length) card.append(h('div', { class: 'tags' }, n.tags.map((t) => h('span', { class: 'tag' }, '#' + t))));
  if (n.note) card.append(h('div', { class: 'mine', dir: 'auto' }, n.note));
  card.append(h('div', { class: 'more' }, 'بیشتر بخوانید:', links.map((l) => h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer' }, l.name))));
  if (editing === n.id) {
    const tags = h('input', { type: 'text', value: n.tags.join(', '), placeholder: 'برچسب‌ها، جداشده با ویرگول', 'aria-label': 'برچسب‌ها' });
    const note = h('textarea', { 'aria-label': 'یادداشت شما', placeholder: 'یادداشت شما (اختیاری)', dir: 'auto' }, n.note);
    card.append(h('div', { class: 'row' }, tags), h('div', { class: 'row' }, note),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: async () => {
        editing = null; notes = await updateNotes((list) => list.map((x) => (x.id === n.id ? { ...x, tags: parseTags(tags.value), note: note.value.trim().slice(0, 2000) } : x))); render(); } }, 'ذخیره'),
        h('button', { type: 'button', onclick: () => { editing = null; render(); } }, 'انصراف')));
  } else {
    const armed = delArm === n.id;
    card.append(h('div', { class: 'row' },
      h('button', { type: 'button', onclick: () => copy(n.text) }, 'کپی'),
      h('button', { type: 'button', onclick: () => { editing = n.id; render(); } }, 'برچسب و یادداشت'),
      h('button', { type: 'button', onclick: async () => {
        if (!armed) { delArm = n.id; render(); setTimeout(() => { if (delArm === n.id) { delArm = null; render(); } }, 3000); return; }
        delArm = null; notes = await updateNotes((list) => list.filter((x) => x.id !== n.id)); render(); } }, armed ? 'برای حذف دوباره بزنید' : 'حذف')));
  }
  return card;
}

function render() {
  const shown = filterNotes(notes, query, tag);
  const tags = allTags(notes);
  const search = h('input', { type: 'search', id: 'q', value: query, placeholder: 'جستجو در دفتر', 'aria-label': 'جستجو',
    oninput: (e) => { query = e.target.value; if (e.isComposing) return; const pos = e.target.selectionStart; render(); const q = document.getElementById('q'); q.focus(); q.setSelectionRange(pos, pos); } });
  const add = h('textarea', { 'aria-label': 'افزودن یادداشت', placeholder: 'چیزی را خودتان بنویسید…', dir: 'auto', oninput: (e) => { draft = e.target.value; } }, draft);
  const hours = h('input', { type: 'number', min: 1, max: 24, value: settings.hours, 'aria-label': 'فاصلهٔ یادآوری‌ها به ساعت',
    onchange: async (e) => { settings.hours = Math.min(24, Math.max(1, parseInt(e.target.value, 10) || 4)); e.target.value = settings.hours; await saveSettings(settings); say('ذخیره شد'); } });
  app.replaceChildren(
    h('div', { class: 'cafe-head' }, h('img', { src: 'cup.svg', alt: '' }), h('div', {}, h('h1', {}, 'دفتر'), h('p', { class: 'sub' }, `${fa(notes.length)} یادداشت ذخیره شده. در هر صفحه متنی را انتخاب کنید و میان‌بر را بزنید، یا راست‌کلیک کنید و «ذخیره در دفتر» را بزنید.`))),
    h('section', { class: 'section' }, search,
      tags.length ? h('div', { class: 'chips', role: 'group', 'aria-label': 'فیلتر بر اساس برچسب' }, [h('button', { type: 'button', class: 'chip' + (!tag ? ' on' : ''), onclick: () => { tag = ''; render(); } }, 'همه'),
        ...tags.map((t) => h('button', { type: 'button', class: 'chip' + (tag === t ? ' on' : ''), 'aria-pressed': String(tag === t), onclick: () => { tag = t; render(); } }, '#' + t))]) : null),
    h('div', {}, shown.length ? shown.map(noteCard) : h('p', { class: 'empty' }, notes.length ? 'چیزی پیدا نشد.' : 'هنوز چیزی ذخیره نشده است. در هر صفحه عبارتی را انتخاب و ذخیره کنید.')),
    h('section', { class: 'section' }, h('h2', {}, 'نوشتن دستی'), add,
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: async () => {
        const r = await addNote({ text: add.value }); if (r.status === 'saved') { draft = ''; notes = await getNotes(); render(); say('ذخیره شد'); } else say(r.status === 'dup' ? 'قبلاً ذخیره شده' : 'اول چیزی بنویسید'); } }, 'افزودن'))),
    h('section', { class: 'section' }, h('h2', {}, 'یادآوری ملایم'),
      h('p', { class: 'sub' }, 'هر چند ساعت، یک اعلان یکی از یادداشت‌های ذخیره‌شده را نشان می‌دهد تا فراموش نشود. به‌طور پیش‌فرض خاموش است.'),
      h('div', { class: 'field' }, h('label', {}, h('input', { type: 'checkbox', checked: settings.resurface, onchange: async (e) => { settings.resurface = e.target.checked; await saveSettings(settings); say('ذخیره شد'); } }), ' یادآوری کن'),
        h('span', {}, 'هر'), hours, h('span', {}, 'ساعت، بین'),
        h('input', { type: 'time', value: settings.start, 'aria-label': 'از ساعت', onchange: async (e) => { if (e.target.value) { settings.start = e.target.value; await saveSettings(settings); say('ذخیره شد'); } } }), h('span', {}, 'و'),
        h('input', { type: 'time', value: settings.end, 'aria-label': 'تا ساعت', onchange: async (e) => { if (e.target.value) { settings.end = e.target.value; await saveSettings(settings); say('ذخیره شد'); } } })),
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: async () => { const r = await chrome.runtime.sendMessage({ type: 'remind-now' }); if (!r || !r.shown) say('اول یک یادداشت ذخیره کنید'); } }, 'الان یکی را نشان بده'))),
    h('section', { class: 'section' }, h('h2', {}, 'خروجی'),
      h('div', { class: 'row' },
        h('button', { type: 'button', onclick: () => copy(toMarkdown(shown)) }, `کپی به‌صورت متن (${fa(shown.length)})`),
        h('button', { type: 'button', onclick: () => download('dafter.md', toMarkdown(shown), 'text/markdown') }, 'دانلود فایل Markdown'),
        h('button', { type: 'button', onclick: () => download('dafter.csv', toCsv(shown), 'text/csv') }, 'دانلود CSV برای اکسل')),
      h('p', { class: 'sub' }, 'هر چه الان نمایش داده می‌شود خروجی گرفته می‌شود (برای بخشی از آن، جستجو یا برچسب را به کار ببرید). فایل CSV را در اکسل باز کنید و متن را در Word بچسبانید.')),
    h('p', { class: 'sub' }, 'همه‌چیز روی همین دستگاه می‌ماند. دفتر فقط متنی را می‌خواند که هنگام ذخیره انتخاب کرده‌اید و هیچ چیزی را به جایی نمی‌فرستد.'));
}
// A note saved from another tab appears here at once (unless you are in the middle of editing one).
chrome.storage.onChanged.addListener(async (c, area) => {
  if (area !== 'local' || !c.notes) return;
  notes = Array.isArray(c.notes.newValue) ? c.notes.newValue : [];
  if (editing === null && !/^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName)) render();
});
(async () => { notes = await getNotes(); settings = await getSettings(); render(); })();
