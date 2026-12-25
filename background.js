import { addNote, getNotes, getSettings } from './shared.js';

const MENU = 'dafter-save';
// Firefox has no buttons on notifications; clicking the notification opens the notebook.
const FIREFOX = navigator.userAgent.includes('Firefox/');

// Runs inside the page (injected on demand after your shortcut or right-click).
function readSelection() {
  let s = String(window.getSelection ? window.getSelection() : '');
  if (!s.trim()) {
    const a = document.activeElement;
    if (a && typeof a.selectionStart === 'number' && a.selectionEnd > a.selectionStart) s = a.value.slice(a.selectionStart, a.selectionEnd);
  }
  return s;
}
function showToast(message) {
  try {
    const face = new FontFace('HC Vazirmatn', `url("${chrome.runtime.getURL('fonts/vazirmatn.woff2')}")`, { weight: '100 900' });
    face.load().then((f) => document.fonts.add(f)).catch(() => {});
  } catch (e) { /* the system font is used instead */ }
  const old = document.getElementById('dafter-toast');
  if (old) old.remove();
  const host = document.createElement('div');
  host.id = 'dafter-toast';
  const root = host.attachShadow({ mode: 'closed' });
  const box = document.createElement('div');
  box.textContent = message;
  box.setAttribute('role', 'status');
  box.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483647;background:#56675a;color:#fff;font:700 14px "HC Vazirmatn",Vazirmatn,Tahoma,sans-serif;direction:rtl;padding:10px 18px;border-radius:24px;box-shadow:0 6px 20px rgba(0,0,0,.25);opacity:0;transition:opacity .25s';
  root.append(box);
  (document.body || document.documentElement).appendChild(host);
  requestAnimationFrame(() => { box.style.opacity = '1'; });
  setTimeout(() => { box.style.opacity = '0'; setTimeout(() => host.remove(), 300); }, 1800);
}

const MSG = { saved: 'در دفتر ذخیره شد', dup: 'این متن قبلاً در دفتر هست', empty: 'اول متنی را انتخاب کنید' };

async function feedback(tab, status) {
  try {
    await chrome.action.setBadgeBackgroundColor({ color: '#56675a' });
    await chrome.action.setBadgeText({ text: status === 'empty' ? '!' : '✓' });
    setTimeout(() => chrome.action.setBadgeText({ text: '' }), 1800);
  } catch (e) { /* optional */ }
  if (tab && tab.id != null) {
    try { await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: showToast, args: [MSG[status]] }); } catch (e) { /* page does not allow it */ }
  }
}

async function saveFromTab(tab, text) {
  const res = await addNote({ text, url: tab && tab.url, title: tab && tab.title });
  await feedback(tab, res.status);
  return res;
}

function createMenu() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU, title: 'ذخیره در دفتر', contexts: ['selection'] });
  });
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU) return;
  await saveFromTab({ ...(tab || {}), url: (tab && tab.url) || info.pageUrl }, info.selectionText);
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'save-selection') return;
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab || tab.id == null) return;
  let text = '';
  try {
    const out = await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, func: readSelection });
    text = (out.map((r) => r.result).find((r) => r && String(r).trim()) || '');
  } catch (e) { /* e.g. chrome:// pages */ }
  await saveFromTab(tab, text);
});

// ---- optional gentle reminders (system notifications; no site access needed) ----
const mins = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
let recent = [];

async function schedule() {
  const s = await getSettings();
  await chrome.alarms.clear('resurface');
  if (s.resurface) await chrome.alarms.create('resurface', { delayInMinutes: s.hours * 60, periodInMinutes: s.hours * 60 });
}

async function remind(force) {
  const s = await getSettings();
  if (!force) {
    const now = new Date();
    const cur = now.getHours() * 60 + now.getMinutes();
    if (cur < mins(s.start) || cur > mins(s.end)) return { shown: false };
    if ((await chrome.idle.queryState(120)) !== 'active') return { shown: false };
  }
  const notes = await getNotes();
  if (!notes.length) return { shown: false };
  const fresh = notes.filter((n) => !recent.includes(n.id));
  const list = fresh.length ? fresh : notes;
  const n = list[Math.floor(Math.random() * list.length)];
  recent = [...recent, n.id].slice(-Math.max(1, Math.min(20, notes.length - 1)));
  chrome.notifications.create('r:' + n.id + ':' + Date.now(), {
    type: 'basic', iconUrl: 'icons/icon-128.png', title: 'از دفتر شما',
    message: n.text.length > 240 ? n.text.slice(0, 237) + '…' : n.text,
    contextMessage: n.title || n.host || '',
    ...(FIREFOX ? {} : { buttons: [{ title: 'باز کردن دفتر' }, { title: 'یکی دیگر' }] })
  });
  return { shown: true, id: n.id };
}

chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'resurface') remind(false); });
chrome.notifications.onButtonClicked?.addListener(async (nid, i) => {
  chrome.notifications.clear(nid);
  if (i === 0) chrome.runtime.openOptionsPage(); else remind(true);
});
chrome.notifications.onClicked.addListener((nid) => { chrome.notifications.clear(nid); chrome.runtime.openOptionsPage(); });
chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.settings) schedule(); });
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'remind-now') remind(true).then(sendResponse);
  else sendResponse({ ok: true });
  return true;
});
chrome.runtime.onInstalled.addListener(() => { createMenu(); schedule(); });
chrome.runtime.onStartup.addListener(() => { createMenu(); schedule(); });
