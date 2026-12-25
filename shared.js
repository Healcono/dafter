// Storage and pure helpers for Dafter (background, popup and notebook).
export const MAX_LEN = 5000;

export function defaultSettings() {
  return { resurface: false, hours: 4, start: '09:00', end: '20:00' };
}
export async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return { ...defaultSettings(), ...(settings || {}) };
}
export async function saveSettings(settings) { await chrome.storage.local.set({ settings }); }
export async function getNotes() {
  const { notes } = await chrome.storage.local.get('notes');
  return Array.isArray(notes) ? notes : [];
}
export async function saveNotes(notes) { await chrome.storage.local.set({ notes }); }
// Changes the notes as they are stored now, so nothing saved meanwhile elsewhere is lost.
export async function updateNotes(change) {
  const notes = change(await getNotes());
  await saveNotes(notes);
  return notes;
}

export function normText(s) {
  return String(s || '').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN);
}

export function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
}

function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

// Adds a note unless the same text from the same page is already saved.
export async function addNote({ text, url = '', title = '' }) {
  const t = normText(text);
  if (!t) return { status: 'empty' };
  const notes = await getNotes();
  const cleanUrl = /^https?:/i.test(url) ? url : '';
  if (notes.some((n) => n.text === t && n.url === cleanUrl)) return { status: 'dup' };
  const note = { id: newId(), text: t, url: cleanUrl, title: String(title || '').slice(0, 200), host: hostOf(cleanUrl), created: Date.now(), tags: [], note: '' };
  notes.unshift(note);
  await saveNotes(notes);
  return { status: 'saved', note };
}

export function parseTags(s) {
  return [...new Set(String(s || '').split(/[,،؛;\n#]/).map((x) => x.trim().toLowerCase()).filter(Boolean))].slice(0, 12);
}

export function filterNotes(notes, query = '', tag = '') {
  const q = fold(query).trim();
  return notes.filter((n) => (!tag || n.tags.includes(tag)) &&
    (!q || fold(n.text + ' ' + n.note + ' ' + n.title + ' ' + n.host + ' ' + n.tags.join(' ')).includes(q)));
}

export function allTags(notes) {
  const c = new Map();
  for (const n of notes) for (const t of n.tags) c.set(t, (c.get(t) || 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
}

export function searchLinks(text) {
  const q = encodeURIComponent(normText(text).replace(/[.,;:!?؟،؛]+$/, '').slice(0, 200));
  return [
    { name: 'Google Scholar', url: 'https://scholar.google.com/scholar?q=' + q },
    { name: 'PubMed', url: 'https://pubmed.ncbi.nlm.nih.gov/?term=' + q },
    { name: 'Google', url: 'https://www.google.com/search?q=' + q }
  ];
}

/** Local date in the Persian calendar. */
export const dayOf = (ms) => new Date(ms).toLocaleDateString('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit' });
const day = dayOf;

// Search treats Arabic and Persian forms of ye and kaf, and the half-space, as the same.
const fold = (s) => String(s).toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ');

/** Persian digits for counts shown in the interface. */
export const fa = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);

export function toMarkdown(notes) {
  return notes.map((n) => {
    const lines = ['- “' + n.text + '”'];
    const src = n.url ? `[${n.title || n.host || n.url}](${n.url})` : '';
    lines.push('  — ' + [src, 'ذخیره در ' + day(n.created)].filter(Boolean).join('، '));
    if (n.tags.length) lines.push('  برچسب‌ها: ' + n.tags.map((t) => '#' + t).join(' '));
    if (n.note) lines.push('  یادداشت: ' + n.note.replace(/\n/g, ' '));
    return lines.join('\n');
  }).join('\n\n') + '\n';
}

const csvCell = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
export function toCsv(notes) {
  const head = ['متن', 'عنوان منبع', 'نشانی منبع', 'برچسب‌ها', 'یادداشت', 'تاریخ ذخیره'];
  const rows = notes.map((n) => [n.text, n.title, n.url, n.tags.join(' '), n.note, day(n.created)].map(csvCell).join(','));
  return '﻿' + [head.join(','), ...rows].join('\r\n') + '\r\n';
}

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
