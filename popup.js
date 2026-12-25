import { getNotes, h, fa } from './shared.js';

const app = document.getElementById('app');
(async () => {
  const notes = await getNotes();
  let key = '';
  try { key = ((await chrome.commands.getAll()).find((c) => c.name === 'save-selection') || {}).shortcut || ''; } catch (e) { /* ignore */ }
  const recent = notes.slice(0, 4);
  app.replaceChildren(
    h('div', { class: 'cafe-head' }, h('img', { src: 'cup.svg', alt: '' }), h('div', {}, h('h1', {}, 'دفتر'), h('p', { class: 'sub' }, `${fa(notes.length)} یادداشت ذخیره شده. ` + (key ? 'متنی را انتخاب کنید و میان‌بر را بزنید، یا راست‌کلیک کنید و «ذخیره در دفتر» را بزنید.' : 'متنی را انتخاب کنید، راست‌کلیک کنید و «ذخیره در دفتر» را بزنید. (میان‌بر را در chrome://extensions/shortcuts تنظیم کنید.)')))),
    key ? h('p', { class: 'key' }, 'میان‌بر ذخیره: ', h('kbd', { dir: 'ltr' }, key)) : null,
    h('div', {}, recent.length
      ? recent.map((n) => h('div', { class: 'note' }, h('p', { class: 'txt', dir: 'auto' }, n.text.length > 160 ? n.text.slice(0, 157) + '…' : n.text),
          n.host ? h('p', { class: 'src' }, n.host) : null))
      : h('p', { class: 'empty' }, 'هنوز چیزی ذخیره نشده است.')),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: () => chrome.runtime.openOptionsPage() }, 'باز کردن دفتر')));
})();
