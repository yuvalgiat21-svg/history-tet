// Shared by the admin page (browser) and build.mjs (GitHub Action, Node 22).
// Full course data is kept only encrypted (data.enc). public.json holds only what students may see today.

const ITER = 600000;
const enc = new TextEncoder(), dec = new TextDecoder();

const toB64 = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
export const utf8ToB64 = str => toB64(enc.encode(str));
export const b64ToUtf8 = b64 => dec.decode(fromB64(b64.replace(/\s/g, '')));

async function deriveKey(password, salt, iter) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptData(obj, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITER);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
  return { v: 1, iter: ITER, salt: toB64(salt), iv: toB64(iv), ct: toB64(ct) };
}

// Throws on a wrong password.
export async function decryptData(box, password) {
  const key = await deriveKey(password, fromB64(box.salt), box.iter);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv) }, key, fromB64(box.ct));
  return JSON.parse(dec.decode(pt));
}

// Today's date in Israel as YYYY-MM-DD (ISO strings compare correctly as text).
export const israelToday = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

// What students get: schedule for every unit, content only for what has opened.
export function toPublic(data, today) {
  const units = data.units.map(u => {
    const open = !!u.start && u.start <= today;
    const lessons = (u.lessons || []).map(l => {
      const lo = open && !!l.date && l.date <= today;
      return { date: l.date, title: l.title, open: lo, items: lo ? (l.items || []).filter(i => i[2] !== 'teacher') : [] }; // teacher-only links (e.g. Canva edit) stay private
    });
    const base = { id: u.id, name: u.name, color: u.color, img: u.img, start: u.start, end: u.end, quiz: u.quiz || [], tag: u.tag, open, lessons }; // images are not secret
    return open ? { ...base, big: u.big, skills: u.skills || [], book: u.book, note: u.note } : base;
  });
  return { start: data.start, weeks: data.weeks, hero: data.hero, units, extra: data.extra || [], marks: data.marks || [], notes: data.notes || [] };
}
