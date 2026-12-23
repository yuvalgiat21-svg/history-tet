// Teacher page, "הודעות" tab: write a message, publish it, and see who opened it, who read it and who replied.
// Publishing needs only the site password. A GitHub key on the device makes the phone notification go out at once.
import { decryptData } from '../shared.js';
import { CLASSES, readDevices } from './crypto.js';
import { state, enable, myClass } from './client.js';
import { TO, TITLE, BODY, range, put, newMid, midAt, rowId, signed, lock, unlock, open, messageRows, readMessages, cancelled, readReceipts } from './core.js';
const LINKS = [['', 'בלי קישור'], ['./', 'דף הבית'], ['./#calendar', 'יומן השנה'], ['reading/', 'חומרי לימוד'], ['concepts/', 'מושגים'], ['grades/', 'הציונים שלי']];
const CSS = `
.mx-new{width:100%;justify-content:center;font-size:18px;min-height:54px;margin-bottom:14px}
.mx-item{all:unset;box-sizing:border-box;display:block;width:100%;cursor:pointer;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin-bottom:10px;overflow-wrap:anywhere}
.mx-item:hover{border-color:var(--sea)}.mx-item:focus-visible{outline:3px solid var(--now)}
.mx-wrap{position:relative}.mx-wrap .mx-item{padding-inline-end:104px}.mx-wrap>.btn{position:absolute;inset-inline-end:12px;top:12px;min-height:40px}
.mx-item b{font:800 18px Heebo,sans-serif;display:block}.mx-item>span{display:block;color:var(--mute);font-size:14px}
.mx-stat{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.mx-stat i{font-style:normal;font-weight:700;font-size:14px;background:var(--bg);border:1px solid var(--line);border-radius:999px;padding:3px 11px}
.mx-chips{display:flex;flex-wrap:wrap;gap:8px}.mx-chips label,.mx-chips button{font:700 16px Assistant,sans-serif;color:var(--ink);background:var(--card);border:2px solid var(--line);border-radius:999px;padding:8px 16px;min-height:44px;cursor:pointer;display:inline-flex;align-items:center;margin:0}
.mx-chips input{position:absolute;opacity:0;width:1px;min-height:0;height:1px;padding:0}
.mx-chips label:has(:checked),.mx-chips button[aria-pressed=true]{background:var(--sea);border-color:var(--sea);color:#fff}.mx-chips label:has(:focus-visible){outline:3px solid var(--now)}
.mx-pick{border:1px solid var(--line);border-radius:12px;padding:12px;margin-top:10px}.mx-list{max-height:300px;overflow:auto;margin-top:8px}
.mx-list label{display:flex;align-items:center;gap:10px;font-size:17px;font-weight:500;color:var(--ink);min-height:44px;margin:0;border-top:1px solid var(--line);cursor:pointer}.mx-list input{width:20px;height:20px;flex:none}
.mx-row{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;border-top:1px solid var(--line);padding:9px 0}.mx-row>span:last-child{color:var(--mute);font-size:14.5px}
.mx-rep{background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:10px 14px;margin-bottom:8px;overflow-wrap:anywhere}
.mx-h{font-size:20px;margin-bottom:8px}.mx-top{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px}`;
export function messages({ S, esc, store, dispatch }) {
  const blank = () => ({ mode: 'class', cls: '', ids: new Set(), title: '', body: '', url: '', reply: true });
  const fresh = () => ({ view: 'list', id: null, draft: blank(), q: '', filter: 'all', list: null, log: {}, rec: {}, devs: [], shown: 10, note: null, busy: false, err: '', waiting: {} });
  let X = fresh(), P = null, K = null, loading = null, timer = 0;
  const el = id => document.getElementById(id), here = () => S.tab === 'msg' && el('mx');
  const token = () => S.token || store.get('hp-token');
  const when = t => new Date(t).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  const who = i => P.students.find(s => s.i === i);
  const people = to => to.some(t => TO[t]) ? P.students.filter(s => to.includes('both') || to.includes(s.cls)) : P.students.filter(s => to.includes(s.i));
  const toText = to => TO[to[0]] || (to.length > 3 ? `${to.length} חניכים` : to.map(i => who(i)?.name || '?').join(', '));
  const file = async f => { const r = await fetch(f + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error(f + ' ' + r.status); return decryptData(await r.json(), S.password); };

  async function loadReceipts() {
    const need = X.view === 'item' ? [X.id] : (X.list || []).slice(0, X.shown).map(m => m.id), my = X;
    await Promise.all(need.map(async id => { const r = await readReceipts(await range('r' + id, 'r' + id + 'g'), K.box, P); my.rec[id] = r; }));
  }
  async function load() {
    const my = X;
    try {
      if (!P) { const [p, k] = await Promise.all([file('push/people.enc'), file('push/keys.enc')]); P = p; K = k; }
      const from = midAt(Date.now() - 200 * 864e5), any = t => P.keys[t] || who(t)?.key;
      const [m, x, g, d] = await Promise.all([range('m' + from, 'n'), range('x' + from, 'y'), range('g' + from, 'h'), range('0', 'g')]);
      const off = await cancelled(x), log = {};
      for (const [id, r] of Object.entries(g)) { const o = await open(id, r.e); if (o) try { log[o.mid] = await unlock(P.keys.me, o.payload); } catch {} }
      const list = (await readMessages(m, any)).filter(k => !off.has(k.id)), devs = await readDevices(d, K.box);
      if (my !== X) return;
      Object.assign(X, { list, log, devs, err: '' }); await loadReceipts();
    } catch (e) { console.warn(e); X.err = 'לא הצלחתי לטעון את ההודעות. בדוק שיש אינטרנט ונסה שוב.'; }
  }
  const refresh = () => loading ||= load().finally(() => { loading = null; paint(true); });
  function tick() { clearInterval(timer); timer = setInterval(() => { if (!here()) return clearInterval(timer); if (!document.hidden && X.view !== 'new') refresh(); }, 20000); }

  const phoneState = m => { const g = X.log[m.id], me = m.to[0] === 'me';
    if (g) return me ? (g.t ? 'הגיעה לטלפון שלך' : 'אין אצלך מכשיר עם התראות') : g.n ? `הגיעה ל-${g.n} טלפונים` : 'אין טלפונים עם התראות';
    return Date.now() - m.at < 100 * 6e4 ? 'ממתינה לשליחה לטלפונים' : 'לא נשלחה לטלפונים'; };
  const stat = m => { const all = people(m.to), r = X.rec[m.id], v = Object.values(r || {}); if (m.to[0] === 'me') return `<i>📲 ${phoneState(m)}</i>`;
    return `<i>📲 ${phoneState(m)}</i>` + (r ? `<i>👀 פתחו ${v.length} מתוך ${all.length}</i><i>✅ קראו ${v.filter(x => x.r).length}</i>${m.reply ? `<i>💬 הגיבו ${v.filter(x => x.a.length).length}</i>` : ''}` : ''); };
  const noteHtml = () => X.note ? `<div class="msg ${X.note.ok ? 'ok' : 'err'}" role="status">${esc(X.note.text)}</div>` : '';
  const phone = () => { const s = state(); return s === 'on' && myClass() === 'מורה' ? '<p class="help" style="margin:0">✅ המכשיר הזה מקבל עותק של כל הודעה</p>'
    : s === 'ios' ? '<p class="help" style="margin:0">באייפון: קודם מוסיפים את האתר למסך הבית ופותחים אותו מהאייקון</p>'
    : s === 'none' || s === 'denied' ? '<p class="help" style="margin:0">ההתראות חסומות או לא נתמכות בדפדפן הזה</p>'
    : '<button type="button" class="btn sea" data-mx="phone">הפעלת התראות במכשיר הזה</button>'; };
  const keyCard = () => token() ? '' : `<div class="card" style="margin-bottom:14px"><h3 class="mx-h">⚡ שליחה מיידית לטלפונים</h3>
    <p class="help">ההודעות מתפרסמות באתר מיד גם בלי זה. כדי שגם ההתראה לטלפון תצא תוך דקה-שתיים, מדביקים כאן מפתח GitHub פעם אחת בכל מכשיר. בלי מפתח ההתראה עלולה להתעכב, ואחרי שעה וחצי היא כבר לא תישלח.</p>
    <form id="mxKey"><div class="f"><label for="mxTok">מפתח GitHub</label><input id="mxTok" type="password" dir="ltr" autocomplete="off" required placeholder="github_pat_..."></div><button class="btn sea">בדיקה ושמירה</button></form>
    <details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">איך יוצרים מפתח?</summary><ol style="margin:8px 0 0;padding-inline-start:22px"><li>נכנסים ל<a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">דף יצירת מפתח ב-GitHub</a></li><li>ב-Repository access בוחרים Only select repositories ואז history-tet</li><li>ב-Permissions מוסיפים Contents ובוחרים Read and write</li><li>לוחצים Generate token, מעתיקים ומדביקים כאן</li></ol></details></div>`;

  const listHtml = () => `${noteHtml()}<button type="button" class="btn pri mx-new" data-mx="new">+ הודעה חדשה</button>
    ${X.err ? `<div class="msg err">${esc(X.err)}</div>` : ''}
    ${!X.list ? (X.err ? '' : '<div class="card" style="margin-bottom:14px">טוען את ההודעות...</div>') : !X.list.length ? '<div class="card" style="margin-bottom:14px">עוד לא פורסמו הודעות</div>'
    : X.list.slice(0, X.shown).map(m => `<div class="mx-wrap"><button type="button" class="mx-item" data-mx="item" data-id="${m.id}"><b>${esc(m.title)}</b><span>${esc(toText(m.to))} · פורסם ${when(m.at)}</span><div class="mx-stat">${stat(m)}</div></button><button type="button" class="btn sm del" data-mx="cancel" data-id="${m.id}" aria-label="מחיקת ההודעה ${esc(m.title)}">מחיקה</button></div>`).join('')
      + (X.list.length > X.shown ? '<button type="button" class="btn ghost" data-mx="more" style="margin-bottom:14px">הודעות קודמות</button>' : '')}
    ${keyCard()}<div class="card"><h3 class="mx-h">🔔 הטלפון שלי</h3>${phone()}</div>`;

  function reach() { // how many of the chosen students will also get it on the phone
    const d = X.draft, to = d.mode === 'some' ? [...d.ids] : d.mode === 'me' ? ['me'] : d.cls ? [d.cls] : []; if (!to.length || !X.list) return '';
    if (to[0] === 'me') return 'הודעת ניסיון. חניכים לא יראו אותה';
    if (d.mode === 'some') { const n = to.filter(i => X.devs.some(v => v.i === i && v.k === who(i)?.key)).length; return `נבחרו ${to.length}. אצל ${n} מהם ההתראות בטלפון פעילות עם קוד אישי. האחרים יראו את ההודעה באתר`; }
    const n = X.devs.filter(v => v.c !== 'מורה' && (d.cls === 'both' || v.c === d.cls)).length; return `ההודעה תופיע באתר לכל הכיתה. התראות פעילות כרגע ב-${n} מכשירים`;
  }
  const pickHtml = () => { const q = X.q.trim(); return ['ט1', 'ט8'].map(c => { const l = P.students.filter(s => s.cls === c && (!q || s.name.includes(q))); return l.length ? `<b>${c}</b>` + l.map(s => `<label><input type="checkbox" data-st="${s.i}" ${X.draft.ids.has(s.i) ? 'checked' : ''}>${esc(s.name)}</label>`).join('') : ''; }).join('') || '<p class="help">לא נמצא חניך בשם הזה</p>'; };
  const newHtml = () => { const d = X.draft, chip = (n, v, t, on) => `<label><input type="radio" name="${n}" value="${v}" ${on ? 'checked' : ''}>${t}</label>`;
    return `<div class="card"><div class="mx-top"><button type="button" class="btn sm ghost" data-mx="back">→ חזרה</button><h3 style="font-size:22px">הודעה חדשה</h3></div>
    <form id="mxForm"><div class="f"><label>למי?</label><div class="mx-chips" role="radiogroup" aria-label="למי">${chip('mode', 'class', 'כיתה שלמה', d.mode === 'class')}${chip('mode', 'some', 'חניכים מסוימים', d.mode === 'some')}${chip('mode', 'me', 'רק אליי (בדיקה)', d.mode === 'me')}</div>
      ${d.mode === 'class' ? `<div class="mx-pick"><div class="mx-chips" role="radiogroup" aria-label="כיתה">${chip('cls', 'ט1', 'ט1', d.cls === 'ט1')}${chip('cls', 'ט8', 'ט8', d.cls === 'ט8')}${chip('cls', 'both', 'שתי הכיתות', d.cls === 'both')}</div></div>` : ''}
      ${d.mode === 'some' ? P ? `<div class="mx-pick"><input id="mxQ" placeholder="חיפוש חניך..." aria-label="חיפוש חניך" value="${esc(X.q)}"><div class="mx-list" id="mxPick">${pickHtml()}</div></div>` : '<div class="mx-pick">טוען את רשימת החניכים...</div>' : ''}
      <p class="help" id="mxReach" style="margin:8px 0 0">${reach()}</p></div>
    <div class="f"><label for="mxTitle">כותרת</label><input id="mxTitle" data-m="title" maxlength="${TITLE}" value="${esc(d.title)}"></div>
    <div class="f"><label for="mxBody">תוכן ההודעה</label><textarea id="mxBody" data-m="body" maxlength="${BODY}" style="min-height:130px">${esc(d.body)}</textarea><p class="help" id="mxCount" style="margin:2px 0 0">${d.body.length} מתוך ${BODY} תווים</p></div>
    <div class="f"><label for="mxUrl">קישור בתוך ההודעה (לא חובה)</label><select id="mxUrl" data-m="url">${LINKS.map(([k, t]) => `<option value="${k}" ${k === d.url ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <label style="display:flex;gap:10px;align-items:center;min-height:44px;font-size:16px;color:var(--ink)"><input type="checkbox" id="mxReply" style="width:20px;height:20px" ${d.reply ? 'checked' : ''}> לאפשר לחניכים להגיב</label>
    <div id="mxNote">${noteHtml()}</div><button class="btn pri mx-new" id="mxSend" style="margin:10px 0 0" ${X.busy ? 'disabled' : ''}>${X.busy ? 'מפרסם...' : 'פרסום'}</button></form></div>`; };

  const itemHtml = () => { const m = (X.list || []).find(k => k.id === X.id); if (!m) return listHtml();
    const r = X.rec[m.id] || {}, all = people(m.to), me = m.to[0] === 'me', reps = all.flatMap(s => (r[s.i]?.a || []).map(a => ({ s, ...a }))).sort((a, b) => b.ts - a.ts);
    const st = s => { const v = r[s.i]; return !v ? 'לא נפתחה' : (v.r ? `✅ נקראה ${when(v.r)}` : `👀 נפתחה ${when(v.o)}`) + (v.a.length ? ' · 💬' : ''); };
    const F = { all: ['כולם', () => 1], no: ['לא פתחו', s => !r[s.i]], open: ['פתחו ולא סימנו "קראתי"', s => r[s.i] && !r[s.i].r], read: ['קראו', s => r[s.i]?.r] }, un = all.filter(F.no[1]);
    return `${noteHtml()}<div class="card" style="margin-bottom:14px"><div class="mx-top"><button type="button" class="btn sm ghost" data-mx="back">→ כל ההודעות</button></div>
      <h3 style="font-size:23px;overflow-wrap:anywhere">${esc(m.title)}</h3><p class="help">${esc(toText(m.to))} · פורסם ${when(m.at)}</p><p style="white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 10px">${esc(m.body)}</p>
      <div class="mx-stat">${stat(m)}</div><div class="mx-top" style="margin:14px 0 0"><button type="button" class="btn sm ghost" data-mx="copy">שימוש חוזר בטקסט</button><button type="button" class="btn sm del" data-mx="cancel">מחיקת ההודעה</button></div></div>
    ${me ? '' : `${m.reply ? `<div class="card" style="margin-bottom:14px"><h3 class="mx-h">💬 תגובות (${reps.length})</h3>${reps.map(a => `<div class="mx-rep"><b>${esc(a.s.name)}</b> <span class="help">${a.s.cls} · ${when(a.ts)}</span><div style="white-space:pre-wrap">${esc(a.x)}</div><button type="button" class="btn sm ghost" style="margin-top:6px" data-mx="answer" data-id="${a.s.i}">מענה</button></div>`).join('') || '<p class="help" style="margin:0">עוד אין תגובות</p>'}</div>` : ''}
    <div class="card"><h3 class="mx-h">מי פתח ומי קרא</h3><div class="mx-chips" style="margin-bottom:10px">${Object.entries(F).map(([k, [t, f]]) => `<button type="button" data-mx="filter" data-id="${k}" aria-pressed="${X.filter === k}">${t} (${all.filter(f).length})</button>`).join('')}</div>
      ${un.length ? '<button type="button" class="btn sea sm" data-mx="remind" style="margin-bottom:10px">תזכורת למי שלא פתח</button>' : ''}
      ${all.filter(F[X.filter][1]).map(s => `<div class="mx-row"><span>${esc(s.name)} <small class="help">${s.cls}</small></span><span>${st(s)}</span></div>`).join('') || '<p class="help">אין חניכים ברשימה הזו</p>'}
      <p class="help" style="margin-top:12px">הסימון נרשם רק אצל חניכים שנכנסו להודעות עם הקוד האישי. מי שראה רק את ההתראה הקופצת, או פתח בלי קוד, מופיע כ"לא נפתחה".</p></div>`}`; };

  const inner = () => X.view === 'new' ? newHtml() : X.view === 'item' ? itemHtml() : listHtml();
  function paint(auto) {
    if (!here()) return;
    if (auto && X.view === 'new') { if (el('mxReach')) el('mxReach').textContent = reach(); if (X.draft.mode === 'some' && P && !el('mxPick')) el('mx').innerHTML = inner(); return; } // typing is not interrupted
    if (auto && el('mxTok')?.value) return;
    el('mx').innerHTML = inner();
  }
  const go = (view, more = {}) => { Object.assign(X, { view, note: null }, more); paint(); scrollTo(0, 0); };
  async function kick(t) { // asks GitHub to send now -> '' or what went wrong
    try { const r = await dispatch(t); return r.status === 204 ? '' : r.status === 401 ? 'המפתח של GitHub לא תקין או שפג תוקפו' : r.status === 403 || r.status === 404 ? 'למפתח של GitHub אין הרשאת Contents: Read and write למאגר history-tet' : 'GitHub לא זמין כרגע'; }
    catch { return 'אין חיבור ל-GitHub כרגע'; }
  }
  async function publish() {
    const d = X.draft, to = d.mode === 'some' ? [...d.ids] : d.mode === 'me' ? 'me' : d.cls, bad = t => { X.note = { text: t }; el('mxNote').innerHTML = noteHtml(); };
    if (X.busy) return; if (!P) return bad('הנתונים עוד נטענים. נסה שוב בעוד רגע');
    if (!to.length) return bad(d.mode === 'some' ? 'בחר לפחות חניך אחד' : 'בחר כיתה');
    if (!d.title.trim()) return bad('חסרה כותרת'); if (!d.body.trim()) return bad('חסר תוכן');
    const label = Array.isArray(to) ? to.map(i => who(i).name).join(', ') : TO[to];
    if (!confirm(`לפרסם אל ${label}?\n\n${d.title.trim()}\n${d.body.trim()}`)) return;
    X.busy = true; X.note = null; el('mxNote').innerHTML = ''; el('mxSend').disabled = true; el('mxSend').textContent = 'מפרסם...';
    const m = { title: d.title.trim(), body: d.body.trim(), url: d.url, reply: d.reply }, id = newMid(), my = X;
    try { await put(await messageRows(id, m, to, P, K.sign)); }
    catch (e) { console.warn(e); X.busy = false; el('mxSend').disabled = false; el('mxSend').textContent = 'פרסום'; return bad('הפרסום נכשל. ההודעה עדיין כאן, אפשר לנסות שוב'); }
    const err = token() ? await kick(token()) : 'none'; if (my !== X) return;
    X.list = [{ ...m, id, at: Date.now(), to: [].concat(to) }, ...(X.list || [])]; X.rec[id] = {};
    Object.assign(X, { busy: false, draft: blank(), q: '' });
    go('list', {}); X.note = { ok: !err || err === 'none', text: !err ? 'פורסם ✓ ההודעה כבר באתר, וההתראה יוצאת לטלפונים תוך דקה-שתיים'
      : err === 'none' ? 'פורסם באתר ✓ במכשיר הזה אין מפתח GitHub, ולכן ההתראה לטלפונים עלולה להתעכב. אפשר להוסיף מפתח למטה' : `ההודעה פורסמה באתר, אבל ההתראה לטלפונים לא יצאה: ${err}` }; paint(); refresh();
  }
  async function cancel(from) {
    const id = from || X.id, m = (X.list || []).find(k => k.id === id); if (!m || !P) return;
    if (!confirm(`למחוק את ההודעה "${m.title}"?\n\nהיא תיעלם לך ולחניכים, יחד עם רשימת מי שקרא והתגובות. אי אפשר לשחזר. התראה שכבר הופיעה על מסך הטלפון לא נמחקת.`)) return;
    try { await put({ [rowId('x', id)]: await signed('x', id, 'off', await lock(P.keys.me, { at: Date.now() }), K.sign) }); X.list = X.list.filter(m => m.id !== id); go('list', {}); X.note = { ok: true, text: 'ההודעה נמחקה' }; }
    catch { X.note = { text: 'המחיקה נכשלה. נסה שוב' }; }
    paint();
  }
  const ACT = {
    new: () => go('new'), back: () => go('list'), more: () => { X.shown += 10; paint(); refresh(); },
    item: id => { go('item', { id, filter: 'all' }); refresh(); }, filter: id => { X.filter = id; paint(); }, cancel,
    copy: () => { const m = X.list.find(k => k.id === X.id); go('new', { draft: { ...blank(), title: m.title, body: m.body, url: m.url || '', reply: m.reply } }); },
    answer: id => { const m = X.list.find(k => k.id === X.id); go('new', { q: '', draft: { ...blank(), mode: 'some', ids: new Set([id]), title: ('תשובה: ' + m.title).slice(0, TITLE) } }); },
    remind: () => { const m = X.list.find(k => k.id === X.id), r = X.rec[m.id] || {}; go('new', { q: '', draft: { ...blank(), mode: 'some', ids: new Set(people(m.to).filter(s => !r[s.i]).map(s => s.i)), title: ('תזכורת: ' + m.title).slice(0, TITLE), body: m.body, url: m.url || '', reply: m.reply } }); },
    async phone() { try { if (!await enable(CLASSES[2])) X.note = { text: 'לא אושרו התראות במכשיר הזה' }; else X.note = { ok: true, text: 'ההתראות פעילות במכשיר הזה' }; } catch (x) { console.warn(x); X.note = { text: 'ההפעלה לא הצליחה. נסה שוב' }; } paint(); refresh(); },
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-mx]'); if (b && here()) ACT[b.dataset.mx](b.dataset.id); });
  document.addEventListener('input', e => { if (!here()) return; const t = e.target, d = X.draft;
    if (t.dataset.m) { d[t.dataset.m] = t.value; if (t.id === 'mxBody') el('mxCount').textContent = `${t.value.length} מתוך ${BODY} תווים`; }
    if (t.id === 'mxReply') d.reply = t.checked;
    if (t.id === 'mxQ') { X.q = t.value; el('mxPick').innerHTML = pickHtml(); }
    if (t.dataset.st) { t.checked ? d.ids.add(t.dataset.st) : d.ids.delete(t.dataset.st); el('mxReach').textContent = reach(); }
    if (t.name === 'cls') { d.cls = t.value; el('mxReach').textContent = reach(); }
    if (t.name === 'mode') { d.mode = t.value; X.note = null; paint(); el('mxForm').querySelector('[name=mode]:checked').focus(); } });
  document.addEventListener('submit', async e => { if (!here()) return;
    if (e.target.id === 'mxForm') { e.preventDefault(); publish(); }
    if (e.target.id === 'mxKey') { e.preventDefault(); const v = el('mxTok').value.trim(), b = e.target.querySelector('button'); b.disabled = true; const err = await kick(v);
      if (!err) { store.set('hp-token', v, true); X.note = { ok: true, text: 'המפתח נשמר במכשיר הזה. הודעות שמחכות יוצאות עכשיו לטלפונים' }; } else X.note = { text: err }; paint(); scrollTo(0, 0); } });
  return {
    html() { if (!el('mxCss')) { const s = document.createElement('style'); s.id = 'mxCss'; s.textContent = CSS; document.head.append(s); } setTimeout(() => { refresh(); tick(); }); return `<div id="mx">${inner()}</div>`; },
    reset() { X = fresh(); P = K = null; clearInterval(timer); },
  };
}
