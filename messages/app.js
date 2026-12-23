// The students' messages page. Signed in with the personal code: all messages, "I read it" and replies to the teacher.
// Without a code: only the message that arrived on this phone.
import { me, signIn, signOut } from '../push/me.js';
import { inbox, report, seen } from '../push/inbox.js';
import { refresh } from '../push/client.js';
import { okMid, timeOf, range, cancelled, REPLY } from '../push/core.js';
const app = document.getElementById('app'), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const want = new URLSearchParams(location.search).get('m'), root = new URL('../', import.meta.url).href;
const when = t => new Date(t).toLocaleString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const NAMES = { './': 'לדף הבית', './#calendar': 'ליומן השנה', 'reading/': 'לחומרי הלימוד', 'concepts/': 'למושגים', 'grades/': 'לציונים שלי' };
const link = u => u && NAMES[u] ? `<a class="b q" href="${esc(new URL(u, root).href)}">${NAMES[u]}</a>` : '';
const MY = () => 'ht-rep-' + me().i, replies = () => { try { return JSON.parse(localStorage.getItem(MY())) || {}; } catch { return {}; } };
const isOff = async mid => (await cancelled(await range('x' + mid, 'x' + mid + 'g'))).has(mid); // deleted by the teacher
let list = [], openId = okMid(want) ? want : null;
async function onPhone(mid) { try { const c = await caches.open('ht-msg'), u = root + 'messages/m-' + mid, r = await c.match(u);
  if (r && await isOff(mid).catch(() => false)) { await c.delete(u); return null; } return r ? { ...await r.json(), at: timeOf(mid), local: true } : null; } catch { return null; } }
const actions = m => { const s = seen(me())[m.id], mine = replies()[m.id] || [];
  return `<div class="act">${s === 'r' ? '<b>✓ סימנתם שקראתם</b>' : `<button type="button" class="b" data-read="${m.id}">✓ קראתי</button>`}${link(m.url)}</div>
  ${m.reply ? `<div class="rep">${mine.map(x => `<div class="mine"><small>התגובה שלכם</small><br>${esc(x)}</div>`).join('')}${mine.length < 10 ? `<form data-rep="${m.id}"><label for="t${m.id}">תגובה למורה</label><textarea id="t${m.id}" maxlength="${REPLY}" required></textarea><button class="b q">שליחת התגובה</button></form>` : ''}<p class="note" style="margin:8px 0 0">רק המורה רואה את התגובה, עם השם שלכם</p></div>` : ''}<p class="err" role="alert"></p>`; };
const item = m => `<details class="it" data-id="${m.id}" ${m.id === openId ? 'open' : ''}><summary><b>${esc(m.title)}</b><small>${when(m.at)}</small>${!m.local && !seen(me())[m.id] ? '<span class="new">חדש</span>' : ''}</summary>
  <div class="in"><p>${esc(m.body)}</p>${m.local ? `<div class="act">${link(m.url)}</div>` : actions(m)}</div></details>`;
const loginBox = (err = '') => `<form class="login" id="f"><h1 style="font-size:25px">הודעות מהמורה</h1><p class="note" style="margin:6px 0 0">נכנסים פעם אחת עם הקוד האישי, זה שמשמש גם לציונים. כך תראו את כל ההודעות ותוכלו להגיב</p>
  <input id="code" autocomplete="off" autocapitalize="characters" maxlength="12" aria-label="קוד אישי" placeholder="קוד" required><br><button class="b">כניסה</button><p class="err" role="alert">${esc(err)}</p><p class="note" style="margin:12px 0 0">המורה רואה מי פתח כל הודעה ומי סימן שקרא</p></form>`;
async function guest(err) { const m = openId && await onPhone(openId); app.innerHTML = (m ? item(m) : '') + loginBox(err);
  document.getElementById('f').onsubmit = async e => { e.preventDefault(); const b = e.target.querySelector('button'), c = document.getElementById('code').value; b.disabled = true; b.textContent = 'בודק...';
    const bad = await signIn(c); if (bad) { b.disabled = false; b.textContent = 'כניסה'; e.target.querySelector('.err').textContent = bad; return; } refresh(); start(); }; }
function paint() {
  app.innerHTML = `<div class="row"><h1 style="font-size:clamp(22px,4vw,30px)">שלום ${esc(me().name)}</h1><button type="button" class="b q" id="out">יציאה</button></div>
    ${list.length ? list.map(item).join('') : '<p class="note">עוד אין הודעות. כשהמורה יפרסם הודעה, היא תופיע כאן</p>'}<p class="note">המורה רואה מי פתח כל הודעה ומי סימן שקרא</p>`;
  document.getElementById('out').onclick = () => { signOut(); location.href = './'; };
}
async function opened(id) { const m = me(); if (!m || !list.some(x => x.id === id && !x.local)) return; try { await report(m, id, 'o'); app.querySelector(`[data-id="${id}"] .new`)?.remove(); } catch (e) { console.warn(e); } }
async function start() {
  const m = me(); if (!m) return guest();
  app.innerHTML = '<p class="note">טוען את ההודעות...</p>';
  try { list = await inbox(m); } catch (e) { console.warn(e); app.innerHTML = '<p class="err">לא הצלחנו לטעון את ההודעות. בדקו את האינטרנט ונסו שוב</p><br><button type="button" class="b" id="again">ניסיון נוסף</button>'; document.getElementById('again').onclick = start; return; }
  const gone = openId && !list.some(x => x.id === openId) && await onPhone(openId); if (gone && Date.now() - gone.at < 6e5) list.unshift(gone);
  paint(); const el = openId && app.querySelector(`[data-id="${openId}"]`); if (el) el.scrollIntoView({ block: 'center' });
}
app.addEventListener('toggle', e => { if (e.target.matches('.it') && e.target.open) { openId = e.target.dataset.id; opened(openId); } }, true);
app.addEventListener('click', async e => { const b = e.target.closest('[data-read]'); if (!b) return; b.disabled = true;
  const err = b.closest('.in').querySelector('.err'); err.textContent = '';
  try { await report(me(), b.dataset.read, 'r'); b.outerHTML = '<b>✓ סימנתם שקראתם</b>'; } catch (x) { console.warn(x); b.disabled = false; err.textContent = 'הסימון לא נשמר. נסו שוב'; } });
app.addEventListener('submit', async e => { const id = e.target.dataset.rep; if (!id) return; e.preventDefault();
  const t = e.target.querySelector('textarea'), x = t.value.trim(), b = e.target.querySelector('button'), err = e.target.closest('.in').querySelector('.err'); if (!x) return;
  b.disabled = true; b.textContent = 'שולח...'; err.textContent = '';
  try { await report(me(), id, 'a', x); const r = replies(); (r[id] ||= []).push(x); try { localStorage.setItem(MY(), JSON.stringify(r)); } catch {} openId = id; paint(); }
  catch (y) { console.warn(y); b.disabled = false; b.textContent = 'שליחת התגובה'; err.textContent = 'התגובה לא נשלחה. נסו שוב'; } });
start(); if (me()) refresh();
