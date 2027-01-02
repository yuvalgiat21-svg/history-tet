// "איפה מוצאים?" - answers questions from the site's own content. No AI service, and nothing the student types is sent anywhere.
const FIN = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
export const norm = s => String(s ?? '').toLowerCase().replace(/[\u0591-\u05c7]/g, '').replace(/["'׳״`´’]/g, '').replace(/[ךםןףץ]/g, c => FIN[c]).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const STOP = new Set(norm('איפה היכן מה מי מתי איך למה כמה האם יש את של על עם אל זה זאת הזה הוא היא אני אנחנו לי לנו לך אפשר אפשרי רוצה צריך צריכים מוצאים מוצא למצוא נמצא נמצאת נמצאים לראות רואים להגיע מגיעים אתה באתר האתר כאן שם גם או כל הסבר תסביר להסביר תגיד בבקשה היי שלום היה היתה הייתה היו קרה פירוש אומר אומרת המושג מושג').split(' '));
const words = s => norm(s).split(' ').filter(w => w.length > 1 && !STOP.has(w));
const forms = w => { const f = [w]; let x = w; for (let i = 0; i < 2 && x.length > 3 && 'והבלמשכ'.includes(x[0]); i++) { x = x.slice(1); f.push(x); } return f; };
function near(a, b) { // one wrong, missing or extra letter
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 5) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let j = 0; while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}
function same(q, w) { let best = 0;
  for (const a of forms(q)) for (const b of forms(w)) {
    if (a !== q && b !== w && Math.min(a.length, b.length) < 5) continue; // short leftovers match by accident
    if (a === b) return 1;
    const s = Math.min(a.length, b.length);
    if (s >= 4 && (a.startsWith(b) || b.startsWith(a))) best = Math.max(best, .85);
    else if (s >= 6 && a.slice(0, 5) === b.slice(0, 5)) best = Math.max(best, .7);
    else if (a[0] === b[0] && near(a, b)) best = Math.max(best, .7);
  } return best; }
const P = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const day = s => `יום ${DAYS[P(s).getDay()]} ${P(s).getDate()}.${P(s).getMonth() + 1}`;
const clean = s => String(s ?? '').replace(/\*\*/g, '');

export function build(D) { // D: { pub, cal, concepts: [], figures: [], readings: [], skills, today }
  const T = D.today, units = D.pub.units, E = [];
  const add = (kind, title, text, url, kw = '') => E.push({ kind, title: clean(title), text: clean(text), url, tw: words(title), kw: words(kw) });
  for (const u of units) {
    if (u.open) add('פרק', u.name, u.big || u.tag, '#p-' + u.id, 'פרק נושא');
    else add('פרק', u.name, `הפרק עוד נעול. הוא ייפתח ב${day(u.start)}`, '#calendar', 'פרק נושא');
    if (u.book?.[1]) add('ספר', u.book[0], u.name, u.book[1], 'ספר לימוד');
    for (const l of u.lessons || []) for (const [t, h] of l.open ? l.items || [] : []) add('חומר משיעור', t, `${l.title} · ${u.name}`, h, `${l.title} ${u.name}`);
  }
  for (const c of D.concepts) for (const i of c.items || []) add('מושג', i.t, i.d, 'concepts/?g=' + c.id, c.name);
  for (const f of D.figures) add('דמות', f.name, `${f.role ? f.role + '. ' : ''}${f.sum}`, 'figures/#' + f.id);
  for (const r of D.readings) for (const x of r.readings || []) add('קריאה', x.title, `${x.pages || ''} · ${r.title}`, `reading/?u=${r.id}&r=${x.n}`, `${r.title} קריאה לקרוא עמודים`);
  for (const s of D.skills?.skills || []) add('מיומנות', s.name, s.why, 'concepts/skills.html#' + s.id, 'מיומנות');
  const df = new Map(); for (const e of E) for (const w of new Set([...e.tw, ...e.kw])) df.set(w, (df.get(w) || 0) + 1);
  const idf = w => Math.log(1 + E.length / (df.get(w) || 1));

  const card = (title, text, url, kind = '') => ({ kind, title, text, url });
  const unitOf = q => units.map(u => [u, words(u.name).filter(w => !['מהפכה', 'המהפכה', 'מבוא', 'היסטוריה', 'להיסטוריה', 'מלחמת', 'העולמ', 'עולמ'].includes(w)).reduce((m, w) => Math.max(m, ...q.map(x => same(x, w)), 0), 0)]).filter(x => x[1] >= .7).sort((a, b) => b[1] - a[1])[0]?.[0];
  const tasks = units.flatMap(u => (u.quiz || []).filter(q => q.d).map(q => ({ d: q.d, u, k: q.k, t: q.t || `${q.k === 'task' ? 'מטלה' : 'בוחן'}: ${u.name}` }))).sort((a, b) => a.d.localeCompare(b.d));
  const lessons = units.flatMap(u => (u.lessons || []).map(l => ({ ...l, u }))).sort((a, b) => a.date.localeCompare(b.date));
  const INTENTS = [
    [/(התראו|נוטיפיק|הודעו|הודעה|תזכור|להגיב למורה|לכתוב למורה)/, () => [card('הפעלת התראות', 'בתחתית דף הבית לוחצים על "הפעלת התראות לטלפון", מקלידים את הקוד האישי ומאשרים. באייפון קודם מוסיפים את האתר למסך הבית', '#', 'עזרה'), card('הודעות מהמורה', 'כל ההודעות במקום אחד, ואפשר גם להגיב. נכנסים עם הקוד האישי', 'messages/', 'עזרה')]],
    [/(אייקונ|אפליקצי|להוריד את האתר|הורדת האתר|מסכ הבית|להתקינ|התקנה)/, () => [card('האייקון במסך הבית', 'בתחתית דף הבית לוחצים על "הורדת האייקון למסך הבית". באייפון: כפתור השיתוף בספארי, ואז "הוספה למסך הבית"', '#', 'עזרה')]],
    [/(קוד|סיסמ)/, () => [card('הקוד האישי', 'הקוד נשלח לכל אחד בהודעה בסמארט סקול. לא מוצאים אותו? פנו למורה. את הקוד לא מעבירים לחברים', 'grades/', 'עזרה')]],
    [/(ציונ|ממוצע|תעודה|סימולטור|תלמידאות)/, () => [card('הציונים שלי', 'נכנסים עם הקוד האישי ורואים את הציונים. יש גם סימולטור לציון המחצית', 'grades/', 'עמוד')]],
    [/(בוחנ|מבחנ|מטלה|מטלות|בחינה|להגיש|הגשה)/, q => { const u = unitOf(q), up = tasks.filter(t => t.d >= T && (!u || t.u === u)), old = tasks.filter(t => t.d < T && t.u === u);
      const L = (up.length ? up.slice(0, 3) : old.slice(-2)); return L.length ? L.map(t => card(t.t, `${day(t.d)}${t.d === T ? ' · היום!' : t.d < T ? ' · כבר היה' : ''}`, t.u.open ? '#p-' + t.u.id : '#calendar', t.k === 'task' ? 'מטלה' : 'בוחן')) : [card('יומן השנה', u ? `לא רשומים בוחן או מטלה בפרק ${u.name}` : 'אין כרגע בוחן או מטלה ביומן', '#calendar', 'עמוד')]; }],
    [/(חופש|חנוכה|פסח|פורימ|סוכות|שבועות|ראש השנה|(יומ|חג) העצמאות|מתי .*חג)/, q => { const H = (D.cal.holidays || []).filter(h => (h.end || h.start) >= T), hit = H.filter(h => words(h.name).some(w => q.some(x => same(x, w) >= .85)));
      return (hit.length ? hit : H.slice(0, 2)).map(h => card(h.name, h.end && h.end !== h.start ? `מ${day(h.start)} עד ${day(h.end)}` : day(h.start), '#calendar', 'חופשה')); }],
    [/(שיעור הבא|השיעור הקרוב|מתי .*שיעור|מה לומדימ|מה נלמד|איפה אנחנו)/, () => { const n = lessons.find(l => l.date >= T); return n ? [card(n.title, `${day(n.date)} · ${n.u.name}`, n.u.open ? '#p-' + n.u.id : '#calendar', n.date === T ? 'השיעור היום' : 'השיעור הבא')] : [card('יומן השנה', 'אין עוד שיעורים ביומן השנה', '#calendar', 'עמוד')]; }],
    [/(כותבימ|לכתוב|עונימ|לענות) .*(תשוב|שאל)/, () => [card('מיומנויות', 'איך עונים נכון, שלב אחרי שלב', 'concepts/skills.html', 'עמוד')]],
    [/(יומנ|לוח שנה|לוח שיעורימ|תאריכ|גאנט)/, () => [card('יומן השנה', 'כל השיעורים, הבחנים והחופשות לפי שבועות', '#calendar', 'עמוד')]],
  ];
  const PAGES = [[/^(מושגימ|רשימת מושגימ|המושגימ)$/, card('מושגים', 'כל המושגים עם הסבר', 'concepts/', 'עמוד')], [/^(דמויות|הדמויות)$/, card('דמויות', 'מי עשה מה בהיסטוריה', 'figures/', 'עמוד')],
    [/^(סרטונ(ימ)?|הסרטונימ)$/, card('סרטונים', 'סרטונים קצרים על הנושאים שלמדנו', 'videos/', 'עמוד')],
    [/^(חומרי? (קריאה|לימוד|הלימוד)|קריאה|קריאות|לקרוא)$/, card('חומר קריאה', 'הקריאות לכל שיעור', 'reading/', 'עמוד')], [/^(מיומנויות|המיומנויות|לענות( על)?( שאלה| שאלות)?)$/, card('מיומנויות', 'איך עונים נכון', 'concepts/skills.html', 'עמוד')]];
  return function ask(text) {
    const n = norm(String(text).slice(0, 200)), q = words(text), core = n.split(' ').filter(w => !STOP.has(w)).join(' ');
    if (!n) return [];
    for (const [re, c] of PAGES) if (re.test(core)) return [c];
    for (const [re, f] of INTENTS) if (re.test(n)) { const r = f(q); if (r.length) return r; }
    const wantDeck = /מצגת|מצגות|שקפימ/.test(n), wantVid = /סרטונ|וידאו|סרט/.test(n), u = unitOf(q);
    if ((wantDeck || wantVid) && u && q.length <= 4) { // "the deck about X"
      if (!u.open) return [card(u.name, `הפרק ייפתח ב${day(u.start)}, ואז יופיעו בו המצגות`, '#calendar', 'פרק')];
      const L = E.filter(e => e.kind === 'חומר משיעור' && e.text.endsWith(u.name) && (wantDeck ? /מצגת/ : /סרטון/).test(e.title)); if (L.length) return [...L.slice(-3), card(u.name, 'כל השיעורים והחומרים של הפרק', '#p-' + u.id, 'פרק')];
    }
    if (/^(ה)?(מצגת|מצגות|סרטונ|סרטונימ|חומרימ|שיעורימ)$/.test(core)) { const o = units.filter(u => u.open && (u.lessons || []).some(l => l.open && l.items?.length)).slice(-3).reverse();
      return o.map(u => card(u.name, 'המצגות והחומרים של כל שיעור נמצאים בתוך הפרק', '#p-' + u.id, 'פרק')); }
    const total = q.length || 1;
    const scored = E.map(e => { let s = 0, hit = 0;
      for (const w of q) { let t = 0, k = 0; for (const x of e.tw) t = Math.max(t, same(w, x) * idf(x)); for (const x of e.kw) k = Math.max(k, same(w, x) * idf(x) * .35); const b = Math.max(t, k); if (b) hit++; s += b; }
      const cover = e.tw.length ? e.tw.filter(x => q.some(w => same(w, x) >= .7)).length / e.tw.length : 0;
      return { e, hit, s: s * (hit / total) * (.5 + cover) }; }).filter(x => x.s > 1 && x.hit >= total / 2).sort((a, b) => b.s - a.s);
    return scored.filter(x => x.s >= scored[0].s * .55).slice(0, 3).map(x => x.e);
  };
}
