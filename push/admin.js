// Teacher page, "הודעות" tab. A message is saved encrypted in push/outbox.enc; saving it starts the GitHub Action
// (.github/workflows/push.yml) that sends it and writes the result, also encrypted, to push/log.enc.
import { encryptData, decryptData, utf8ToB64, b64ToUtf8 } from '../shared.js';
import { CLASSES } from './crypto.js';
import { state, enable, myClass } from './client.js';
export const TARGETS = [['both', 'ט1 + ט8'], ['ט1', 'ט1'], ['ט8', 'ט8'], ['me', 'רק אליי (בדיקה)']];
const LINKS = [['./', 'דף הבית'], ['./#calendar', 'יומן השנה'], ['reading/', 'חומרי לימוד'], ['grades/', 'הציונים שלי']];
const label = t => (TARGETS.find(x => x[0] === t) || ['', t])[1];
export function messages({ S, api, esc }) {
  const blank = () => ({ title: '', body: '', to: 'both', url: './' });
  let draft = blank(), box = [], log = {}, loaded = false, busy = false, note = null;
  const el = id => document.getElementById(id);
  async function read(path) {
    const r = await api(`/contents/${path}?ref=main`);
    if (r.status === 404) return { sha: null, data: null };
    if (!r.ok) throw new Error('read ' + r.status);
    const j = await r.json(); return { sha: j.sha, data: await decryptData(JSON.parse(b64ToUtf8(j.content)), S.password) };
  }
  async function load() {
    try { const [a, b] = await Promise.all([read('push/outbox.enc'), read('push/log.enc')]); box = a.data || []; log = b.data || {}; loaded = true; }
    catch { note = { text: 'לא הצלחתי לטעון את ההודעות הקודמות.' }; }
    paint();
  }
  const status = m => { const r = log[m.id]; if (!r) return Date.now() - m.at < 6e5 ? 'בשליחה...' : 'אין אישור שליחה';
    return r.n ? `הגיעה ל-${r.n} מכשירים${r.f ? ` (${r.f} לא זמינים)` : ''}` : 'אין מכשירים רשומים לקבוצה הזו'; };
  const history = () => !loaded ? '<p class="help">טוען...</p>' : !box.length ? '<p class="help">עוד לא נשלחו הודעות</p>'
    : [...box].reverse().map(m => `<div style="border-top:1px solid var(--line);padding:10px 0;overflow-wrap:anywhere"><b>${esc(m.title)}</b><div>${esc(m.body)}</div>
      <div class="help" style="margin:4px 0 0">${esc(label(m.to))} · ${new Date(m.at).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })} · ${esc(status(m))}</div></div>`).join('');
  function paint() { // never redraws the form, so typing is not interrupted
    if (el('msgHist')) el('msgHist').innerHTML = history();
    if (el('msgNote')) { el('msgNote').className = note ? 'msg ' + (note.ok ? 'ok' : 'err') : ''; el('msgNote').textContent = note?.text || ''; }
    if (el('msgSend')) { el('msgSend').disabled = busy; el('msgSend').textContent = busy ? 'שולח...' : 'שליחה'; }
  }
  const phone = () => { const s = state(); return s === 'on' && myClass() === 'מורה' ? '<p class="help" style="margin:0">✅ המכשיר הזה מקבל עותק של כל הודעה</p>'
    : s === 'ios' ? '<p class="help" style="margin:0">באייפון: קודם מוסיפים את האתר למסך הבית ופותחים אותו מהאייקון</p>'
    : s === 'none' || s === 'denied' ? '<p class="help" style="margin:0">ההתראות חסומות או לא נתמכות בדפדפן הזה</p>'
    : '<button type="button" class="btn sea" id="msgPhone">הפעלת התראות במכשיר הזה</button>'; };
  function html() {
    if (S.viewOnly) return '<div class="msg err">כדי לשלוח הודעות צריך להיכנס עם מפתח GitHub.</div>';
    if (!loaded) load();
    const opts = (list, v) => list.map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${t}</option>`).join('');
    return `<div class="card" style="margin-bottom:14px"><h3 style="font-size:20px;margin-bottom:6px">🔔 הודעה חדשה לטלפונים</h3>
      <p class="help">מגיעה רק למי שהפעיל התראות באתר. לא כותבים ציונים, קודים או מידע אישי.</p>
      <form id="msgForm">
      <div class="f"><label for="mTitle">כותרת</label><input id="mTitle" data-m="title" maxlength="60" required value="${esc(draft.title)}"></div>
      <div class="f"><label for="mBody">ההודעה</label><textarea id="mBody" data-m="body" maxlength="240" required>${esc(draft.body)}</textarea></div>
      <div class="row"><div class="f"><label for="mTo">למי</label><select id="mTo" data-m="to">${opts(TARGETS, draft.to)}</select></div>
      <div class="f"><label for="mUrl">לחיצה על ההודעה פותחת</label><select id="mUrl" data-m="url">${opts(LINKS, draft.url)}</select></div></div>
      <button class="btn pri" id="msgSend">שליחה</button></form><div id="msgNote" role="status"></div></div>
    <div class="card" style="margin-bottom:14px"><h3 style="font-size:20px;margin-bottom:8px">הטלפון שלי</h3>${phone()}</div>
    <div class="card"><h3 style="font-size:20px;margin-bottom:8px">הודעות שנשלחו</h3><div id="msgHist">${history()}</div></div>`;
  }
  async function watch(id) { // the Action usually needs about a minute
    for (let i = 0; i < 30 && S.password; i++) {
      await new Promise(r => setTimeout(r, 8000));
      try { log = (await read('push/log.enc')).data || {}; } catch {}
      if (log[id]) { note = { ok: true, text: status({ id, at: 0 }) }; break; }
    }
    if (!log[id]) note = { text: 'ההודעה נשמרה, אבל עוד לא התקבל אישור שליחה. כדאי לבדוק שוב בעוד כמה דקות.' };
    paint();
  }
  async function send() {
    const m = { ...draft, title: draft.title.trim(), body: draft.body.trim() };
    if (busy || !m.title || !m.body) return;
    if (!confirm(`לשלוח אל ${label(m.to)}?\n\n${m.title}\n${m.body}`)) return;
    busy = true; note = null; paint();
    try {
      const cur = await read('push/outbox.enc');
      Object.assign(m, { id: crypto.randomUUID(), at: Date.now() });
      const next = [...(cur.data || []), m].slice(-30);
      const r = await api('/contents/push/outbox.enc', { method: 'PUT', body: JSON.stringify({ message: 'הודעה חדשה', branch: 'main',
        content: utf8ToB64(JSON.stringify(await encryptData(next, S.password))), ...(cur.sha ? { sha: cur.sha } : {}) }) });
      if (!r.ok) throw new Error('save ' + r.status);
      box = next; draft = blank(); el('msgForm')?.reset(); ['mTitle', 'mBody'].forEach(i => { if (el(i)) el(i).value = ''; });
      if (el('mTo')) { el('mTo').value = draft.to; el('mUrl').value = draft.url; }
      note = { ok: true, text: 'נשמר. ההודעה יוצאת לטלפונים תוך דקה-שתיים.' }; watch(m.id);
    } catch (e) { console.warn(e); note = { text: 'השליחה נכשלה. ההודעה עדיין כאן, אפשר לנסות שוב.' }; }
    busy = false; paint();
  }
  document.addEventListener('input', e => { const k = e.target.dataset?.m; if (k) draft[k] = e.target.value; });
  document.addEventListener('submit', e => { if (e.target.id === 'msgForm') { e.preventDefault(); send(); } });
  document.addEventListener('click', async e => {
    if (e.target.id !== 'msgPhone') return;
    try { const ok = await enable(CLASSES[2]); if (ok) e.target.parentElement.innerHTML = '<h3 style="font-size:20px;margin-bottom:8px">הטלפון שלי</h3>' + phone(); else note = { text: 'לא אושרו התראות במכשיר הזה.' }; }
    catch (x) { console.warn(x); note = { text: 'ההפעלה לא הצליחה. נסה שוב.' }; }
    paint();
  });
  return { html, reset() { draft = blank(); box = []; log = {}; loaded = false; note = null; } };
}
