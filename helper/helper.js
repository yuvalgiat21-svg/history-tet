// The floating "איפה מוצאים?" chat window.
import { build } from './engine.js';
const ROOT = new URL('../', import.meta.url).href;
const get = p => fetch(ROOT + p, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
let asking;
const load = () => asking ||= (async () => {
  const [pub, cal, ru, skills] = await Promise.all(['public.json', 'calendar.json', 'reading/units.json', 'concepts/skills.json'].map(get));
  if (!pub) { asking = null; throw new Error('no data'); }
  const open = pub.units.filter(u => u.open).map(u => u.id), ready = (ru?.units || []).filter(u => u.ready && open.includes(u.id)).map(u => u.id);
  const all = (list, f) => Promise.all(list.map(i => get(f(i)))).then(r => r.filter(Boolean));
  const [concepts, figures, readings] = await Promise.all([all(['method', ...open.filter(i => i !== 'intro')], i => `concepts/c-${i}.json`), all(open, i => `figures/f-${i}.json`), all(ready, i => `reading/${i}.json`)]);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return build({ pub, cal: cal || {}, concepts, figures: figures.flatMap(f => f.figures || []), readings, skills, today });
})();
const css = document.createElement('style');
css.textContent = `
.hb,.hp{--c1:light-dark(#fffdf8,#221a13);--i1:light-dark(#2a1d14,#f3ece2);--m1:light-dark(#6b5744,#c4b39e);--l1:light-dark(#eadcc3,#4a3a29);--s1:light-dark(#f3e7d2,#32261b);font-family:Assistant,Arial,sans-serif}
.hb{position:fixed;inset-inline-end:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:40;border:0;border-radius:999px;min-height:52px;padding:10px 18px;background:#c2410c;color:#fff;font:700 16px Rubik,Heebo,Arial,sans-serif;cursor:pointer;box-shadow:0 8px 24px #0005}
.hp{position:fixed;inset-inline-end:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:41;width:min(390px,calc(100vw - 32px));height:min(580px,calc(100dvh - 32px));display:flex;flex-direction:column;background:var(--c1);color:var(--i1);border:1px solid var(--l1);border-radius:20px;box-shadow:0 20px 60px #0007;overflow:hidden;font-size:16px;line-height:1.45}
.hp[hidden],.hb[hidden]{display:none}.hp *{box-sizing:border-box}
.hh{display:flex;align-items:center;gap:10px;background:#7b2d1e;color:#fff;padding:8px 14px}.hh b{flex:1;font:800 18px Rubik,Heebo,Arial,sans-serif}
.hx{all:unset;cursor:pointer;width:44px;height:44px;text-align:center;font-size:20px;border-radius:50%}
.hl{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:14px;display:flex;flex-direction:column;gap:10px;overflow-wrap:anywhere}
.hl>*{flex:none}.hq{align-self:flex-start;background:#c2410c;color:#fff;border-radius:16px 4px 16px 16px;padding:8px 14px;max-width:85%}
.ha{background:var(--s1);border-radius:4px 16px 16px 16px;padding:10px 14px;margin:0}
.hc{display:block;text-decoration:none;color:inherit;border:1px solid var(--l1);border-inline-start:5px solid #d99a3c;border-radius:12px;padding:10px 12px;background:var(--c1)}
.hc small{color:var(--m1);font-weight:700}.hc strong{display:block;font-size:17px}.hc span{display:block}.hc em{font-style:normal;font-weight:700;color:light-dark(#b03a0a,#ff9d6b)}
.hs{display:flex;flex-wrap:wrap;gap:8px}.hs button{font:600 15px Assistant,Arial,sans-serif;min-height:44px;padding:6px 14px;border-radius:999px;border:1px solid var(--l1);background:var(--c1);color:inherit;cursor:pointer}
.hf{display:flex;gap:8px;padding:10px;border-top:1px solid var(--l1);margin:0}.hf input{flex:1;min-width:0;font:16px Assistant,Arial,sans-serif;min-height:46px;padding:8px 14px;border-radius:999px;border:1px solid var(--l1);background:var(--s1);color:inherit;margin:0}
.hf button{font:700 15px Rubik,Heebo,Arial,sans-serif;min-height:46px;border:0;border-radius:999px;padding:8px 16px;background:#c2410c;color:#fff;cursor:pointer}
.hb:focus-visible,.hp :focus-visible{outline:3px solid #d99a3c;outline-offset:2px}
body{padding-bottom:76px}
@media(max-width:600px){.hp{inset:auto 0 0 0;width:100%;height:min(620px,88dvh);border-radius:20px 20px 0 0}.hf{padding-bottom:calc(10px + env(safe-area-inset-bottom))}}
@media print{.hb,.hp{display:none}}`;
document.head.append(css);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const fab = el('button', 'hb', '💬 איפה מוצאים?'); fab.type = 'button';
const box = el('section', 'hp'); box.hidden = true; box.dir = 'rtl'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'עוזר ההתמצאות באתר');
const head = el('div', 'hh'), x = el('button', 'hx', '✕'), log = el('div', 'hl'), form = el('form', 'hf'), inp = el('input'), go = el('button', '', 'שאלה');
x.type = 'button'; x.setAttribute('aria-label', 'סגירה'); log.setAttribute('aria-live', 'polite'); inp.maxLength = 150; inp.placeholder = 'למשל: מתי הבוחן?'; inp.setAttribute('aria-label', 'השאלה שלך'); inp.autocomplete = 'off';
head.append(el('b', '', '💬 איפה מוצאים?'), x); form.append(inp, go); box.append(head, log, form); document.body.append(fab, box);
const down = n => { log.append(n); return n; };
const chips = L => { const d = el('div', 'hs'); for (const t of L) { const b = el('button', '', t); b.type = 'button'; b.onclick = () => ask(t); d.append(b); } down(d); };
const START = ['מתי הבוחן הבא?', 'מה השיעור הבא?', 'איפה המצגות?', 'איפה הציונים שלי?', 'מה זה נאורות?'];
const close = () => { box.hidden = true; fab.hidden = false; fab.focus(); };
function open() {
  box.hidden = false; fab.hidden = true; load().catch(() => {});
  if (!log.childElementCount) { down(el('p', 'ha', 'היי! אפשר לשאול אותי איפה מוצאים דברים באתר, מתי יש בוחן ומה פירוש של מושג. אני עוזר אוטומטי ועונה רק מתוך האתר')); chips(START); }
  inp.focus();
}
async function ask(t) {
  t = t.trim(); if (!t) return; const q = down(el('div', 'hq', t)); inp.value = '';
  let r; try { r = (await load())(t); } catch { down(el('p', 'ha', 'לא הצלחתי לטעון את תוכן האתר. נסו שוב בעוד רגע')); return; }
  if (!r.length) { down(el('p', 'ha', 'לא מצאתי את זה באתר. נסו במילים אחרות, או שאלו את המורה. אפשר גם להתחיל מכאן:')); chips(START.slice(0, 4)); }
  for (const c of r) { const a = el('a', 'hc'); a.href = /^https?:/.test(c.url) ? c.url : ROOT + (c.url === '#' ? '' : c.url); if (/^https?:/.test(c.url)) { a.target = '_blank'; a.rel = 'noopener'; }
    if (c.kind) a.append(el('small', '', c.kind)); a.append(el('strong', '', c.title), el('span', '', c.text.length > 260 ? c.text.slice(0, 257) + '...' : c.text), el('em', '', 'מעבר לעמוד ←')); a.addEventListener('click', () => { if (!a.target) close(); }); down(a); }
  log.scrollTo({ top: q.offsetTop - log.offsetTop - 10 });
}
fab.onclick = open; x.onclick = close; form.onsubmit = e => { e.preventDefault(); ask(inp.value); };
box.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
