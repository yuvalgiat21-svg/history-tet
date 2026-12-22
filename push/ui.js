// The students' "turn on notifications" strip and window.
import { state, enable, disable, refresh, myClass, isIOS, standalone } from './client.js';
if (location.hash !== '#preview') start();
function start() {
  const css = document.createElement('style');
  css.textContent = `
.pstrip{max-width:1320px;margin:14px auto;padding:0 max(4vw,16px)}
.pstrip>div{display:flex;align-items:center;gap:10px 14px;flex-wrap:wrap;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:10px 14px}
.pstrip img{flex:none;border-radius:11px}.pstrip span{flex:1 1 200px;max-width:100%;font-weight:600;line-height:1.4}
.pbtn{font:700 15px Rubik,Heebo,sans-serif;border:0;border-radius:999px;min-height:44px;padding:8px 18px;cursor:pointer;background:var(--accent);color:#fff}
.pbtn.q{background:var(--soft);color:var(--ink)}
.plink{all:unset;cursor:pointer;color:var(--mute);text-decoration:underline;text-underline-offset:3px;padding:12px 6px}
.plink:focus-visible{outline:3px solid var(--accent)}
.pdlg{border:0;border-radius:22px;padding:22px;width:min(420px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;background:var(--card);color:var(--ink);box-shadow:0 24px 70px #0006}
.pdlg::backdrop{background:#0008}
.pdlg h2{font-size:23px;margin-bottom:8px}.pdlg p{margin:0 0 14px}.pdlg ol{margin:0 0 16px;padding-inline-start:22px}.pdlg li{margin-bottom:6px}
.pcls{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px}
.pcls label{display:grid;place-items:center;min-height:58px;border:2px solid var(--line);border-radius:14px;font:800 21px Rubik,Heebo,sans-serif;cursor:pointer}
.pcls input{position:absolute;opacity:0}.pcls label:has(:checked){border-color:var(--accent);background:var(--soft)}.pcls label:has(:focus-visible){outline:3px solid var(--accent)}
.pact{display:flex;gap:10px;flex-wrap:wrap}.perr{color:light-dark(#a8322a,#ffb4a5);font-weight:700;margin-top:12px!important}.perr:empty{display:none}`;
  document.head.append(css);
  const dlg = document.createElement('dialog'); dlg.className = 'pdlg'; dlg.setAttribute('aria-label', 'התראות לטלפון'); document.body.append(dlg);
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-x]')) dlg.close(); });
  const X = (t = 'סגירה') => `<button type="button" class="pbtn q" data-x>${t}</button>`;
  const show = html => { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); };
  function open() {
    const s = state(), c = myClass();
    if (s === 'ios') return show(`<h2>🔔 התראות באייפון</h2><p>כדי לקבל התראות, קודם מוסיפים את האתר למסך הבית:</p>
      <ol><li>פותחים את האתר בספארי</li><li>לוחצים על כפתור השיתוף (ריבוע עם חץ למעלה)</li><li>בוחרים "הוספה למסך הבית"</li><li>פותחים את האתר מהאייקון החדש ולוחצים שוב על "הפעלת התראות"</li></ol>
      <p>כבר הוספתם פעם? מחקו את האייקון הישן והוסיפו מחדש. צריך iOS 16.4 ומעלה</p><div class="pact">${X('הבנתי')}</div>`);
    if (s === 'none') return show(`<h2>🔔 התראות לטלפון</h2><p>הדפדפן הזה לא תומך בהתראות. פתחו את האתר בכרום ונסו שוב</p><div class="pact">${X()}</div>`);
    if (s === 'denied') return show(`<h2>🔕 ההתראות חסומות</h2><p>אפשר לשנות את זה בהגדרות של הטלפון או הדפדפן: מחפשים את האתר, נכנסים ל"התראות" ובוחרים "אישור". אחר כך פותחים את האתר מחדש</p><div class="pact">${X()}</div>`);
    show(`<h2>🔔 ${s === 'on' ? 'ההתראות פעילות' : 'התראות מהמורה'}</h2>
      <p>${s === 'on' ? 'אפשר להחליף כיתה או לכבות את ההתראות במכשיר הזה' : 'תזכורות על מבחנים, מטלות וחומר חדש, ישר לטלפון. באיזו כיתה אתם?'}</p>
      <form><div class="pcls">${['ט1', 'ט8'].map(k => `<label><input type="radio" name="c" value="${k}" ${c === k ? 'checked' : ''} required>${k}</label>`).join('')}</div>
      <div class="pact"><button class="pbtn">${s === 'on' ? 'שמירה' : 'הפעלת התראות'}</button>${s === 'on' ? '<button type="button" class="pbtn q" data-off>כיבוי</button>' : ''}${X()}</div><p class="perr" role="alert"></p></form>`);
    const f = dlg.querySelector('form'), err = dlg.querySelector('.perr');
    f.onsubmit = async e => {
      e.preventDefault(); const b = f.querySelector('.pbtn'); b.disabled = true; err.textContent = '';
      try {
        if (await enable(f.elements.c.value)) { paint(); show(`<h2>✅ ההתראות הופעלו</h2><p>מעכשיו הודעות מהמורה יופיעו בטלפון, גם כשהאתר סגור</p><div class="pact">${X('מעולה')}</div>`); return; }
        err.textContent = 'לא אישרתם התראות. לחצו שוב ובחרו "אישור"';
      } catch (x) { console.warn('push', x); err.textContent = 'ההפעלה לא הצליחה. נסו שוב בעוד רגע'; }
      b.disabled = false; if (state() === 'denied') open();
    };
    dlg.querySelector('[data-off]')?.addEventListener('click', async () => { try { await disable(); dlg.close(); paint(); } catch { err.textContent = 'הכיבוי לא הצליח. נסו שוב'; } });
  }
  // Adding the site's icon to the phone's home screen
  async function install() {
    const p = window.htInstall;
    if (p) { window.htInstall = null; p.prompt(); await p.userChoice; return paint(); }
    show(isIOS() ? `<h2>📲 האייקון במסך הבית</h2><ol><li>פותחים את האתר בספארי</li><li>לוחצים על כפתור השיתוף (ריבוע עם חץ למעלה)</li><li>בוחרים "הוספה למסך הבית"</li></ol><div class="pact">${X('הבנתי')}</div>`
      : `<h2>📲 האייקון במסך הבית</h2><ol><li>פותחים את האתר בכרום</li><li>לוחצים על שלוש הנקודות למעלה</li><li>בוחרים "הוספה למסך הבית" או "התקנה"</li></ol><div class="pact">${X('הבנתי')}</div>`);
  }
  const strip = document.createElement('div'); strip.className = 'pstrip';
  strip.innerHTML = `<div><img src="push/icon-192.png" alt="" width="46" height="46"><span>היסטוריה ט' בטלפון שלכם: אייקון במסך הבית והודעות מהמורה</span><button type="button" class="pbtn">📲 הורדת האייקון</button><button type="button" class="pbtn">🔔 הפעלת התראות</button><button type="button" class="pbtn q">לא עכשיו</button></div>`;
  const [inst, on, no] = strip.querySelectorAll('button'); inst.onclick = install; on.onclick = open;
  no.onclick = () => { try { localStorage.setItem('ht-push-no', Date.now()); } catch {} paint(); };
  document.querySelector('header.top').after(strip);
  const link = document.createElement('button'); link.type = 'button'; link.className = 'plink'; link.onclick = open;
  const link2 = document.createElement('button'); link2.type = 'button'; link2.className = 'plink'; link2.onclick = install; link2.textContent = '📲 הורדת האייקון למסך הבית';
  document.querySelector('footer').append(document.createElement('br'), link, link2);
  function paint() {
    const s = state(); let no = 0; try { no = +localStorage.getItem('ht-push-no') || 0; } catch {}
    on.hidden = !(s === 'off' || s === 'ios'); inst.hidden = link2.hidden = standalone();
    strip.hidden = (on.hidden && inst.hidden) || Date.now() - no < 14 * 864e5;
    link.textContent = s === 'on' ? '🔔 ההתראות פעילות' : '🔔 הפעלת התראות לטלפון';
  }
  addEventListener('appinstalled', () => { inst.hidden = link2.hidden = true; if (on.hidden) strip.hidden = true; });
  paint(); refresh();
}
