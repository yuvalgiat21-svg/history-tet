// Messages between the teacher and the students. Everything sits in the same create-only database node as the phone
// registrations, readable by anyone, so every row is encrypted, and only rows signed by the teacher count as messages.
// Row names (32 characters): 0-f... phone | m<mid>... message | x<mid>... cancelled | g<mid>... sent to phones | r<mid>... opened / read / reply
// mid = 12 hex digits that start with the time, so rows sort by date. Works in the browser and in Node 22.
import { DB, SIGN } from './config.js';
import { seal, unseal } from './crypto.js';
const E = new TextEncoder(), D = new TextDecoder();
export const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
export const un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const hex = n => [...crypto.getRandomValues(new Uint8Array(Math.ceil(n / 2)))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, n);
export const midAt = t => Math.max(0, Math.floor(t)).toString(16).padStart(11, '0');
export const newMid = (t = Date.now()) => midAt(t) + hex(1);
export const timeOf = mid => parseInt(mid.slice(0, 11), 16);
export const okMid = m => /^[0-9a-f]{12}$/.test(m || '');
export const rowId = (kind, mid) => kind + mid + hex(19);
export const TITLE = 60, BODY = 500, REPLY = 300;

const aes = (k, use) => crypto.subtle.importKey('raw', un(k), 'AES-GCM', false, [use]);
export async function lock(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return b64(iv) + '.' + b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(key, 'encrypt'), E.encode(JSON.stringify(obj))));
}
export async function unlock(key, str) {
  const [iv, ct] = str.split('.');
  return JSON.parse(D.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(iv) }, await aes(key, 'decrypt'), un(ct))));
}
const EC = { name: 'ECDSA', namedCurve: 'P-256' }, SHA = { name: 'ECDSA', hash: 'SHA-256' };
async function sign(jwk, text) { return b64(await crypto.subtle.sign(SHA, await crypto.subtle.importKey('jwk', jwk, EC, false, ['sign']), E.encode(text))); }
let pub;
async function verify(sig, text) { try { pub ||= await crypto.subtle.importKey('raw', un(SIGN), EC, false, ['verify']); return await crypto.subtle.verify(SHA, pub, un(sig), E.encode(text)); } catch { return false; } }
// Signed row: "<to>|<payload>|<signature>". The signature covers the kind and the message id, so a row cannot be moved to another place.
export async function signed(kind, mid, to, payload, jwk) { return `${to}|${payload}|${await sign(jwk, `${kind}${mid}|${to}|${payload}`)}`; }
export async function open(id, e) {
  const [to, payload, sig, more] = String(e).split('|'), kind = id[0], mid = id.slice(1, 13);
  return more === undefined && okMid(mid) && sig && await verify(sig, `${kind}${mid}|${to}|${payload}`) ? { kind, mid, to, payload } : null;
}

// A student signs in with the personal code. The key is slow to compute and depends on the name too, so it cannot be guessed in bulk.
export async function studentKey(code, cls, name) {
  const base = await crypto.subtle.importKey('raw', E.encode(code.trim().toUpperCase()), 'PBKDF2', false, ['deriveBits']);
  const m = await crypto.subtle.importKey('raw', await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: E.encode(`ht2027-msg|${cls}|${name}`), iterations: 600000 }, base, 256), 'HKDF', false, ['deriveBits']);
  const part = async (info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: E.encode(info) }, m, n));
  return { i: [...await part('id', 48)].map(x => x.toString(16).padStart(2, '0')).join(''), key: b64(await part('key', 256)) };
}

export async function range(from, to) {
  const r = await fetch(`${DB}.json?orderBy=${encodeURIComponent('"$key"')}&startAt=${encodeURIComponent(`"${from}"`)}&endAt=${encodeURIComponent(`"${to}"`)}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('read ' + r.status);
  return await r.json() || {};
}
export async function put(rows) { // { id: text } - all or nothing
  const body = Object.fromEntries(Object.entries(rows).map(([id, e]) => [id, { e, ts: { '.sv': 'timestamp' } }]));
  const r = await fetch(DB + '.json', { method: 'PATCH', body: JSON.stringify(body) });
  if (!r.ok) throw new Error('save ' + r.status);
}
export const TO = { both: 'ט1 + ט8', 'ט1': 'ט1', 'ט8': 'ט8', me: 'רק אליי (בדיקה)' };
// m: { title, body, url, reply }, to: a key of TO or a list of student ids. people = push/people.enc
export async function messageRows(mid, m, to, people, jwk) {
  const out = {}, one = async (t, key) => { out[rowId('m', mid)] = await signed('m', mid, t, await lock(key, m), jwk); };
  if (Array.isArray(to)) for (const i of to) await one(i, people.students.find(s => s.i === i).key);
  else await one(to, people.keys[to]);
  return out;
}
// rows -> messages, newest first. keyFor(to) gives the key, or nothing when the message is not for this reader
export async function readMessages(rows, keyFor) {
  const by = new Map();
  await Promise.all(Object.entries(rows).map(async ([id, r]) => {
    const k0 = String(r?.e).split('|')[0], key = keyFor(k0); if (!key || id[0] !== 'm') return;
    const o = await open(id, r.e); if (!o) return;
    try { const m = await unlock(key, o.payload), old = by.get(o.mid); old ? old.to.push(o.to) : by.set(o.mid, { ...m, id: o.mid, at: timeOf(o.mid), to: [o.to] }); } catch {}
  }));
  return [...by.values()].sort((a, b) => b.at - a.at);
}
export async function cancelled(rows) {
  const s = new Set(); for (const [id, r] of Object.entries(rows)) { const o = id[0] === 'x' && await open(id, r.e); if (o) s.add(o.mid); } return s;
}
// t: o = opened, r = pressed "read", a = reply (x = text)
export const receipt = async (mid, me, t, x, box) => ({ [rowId('r', mid)]: await seal({ m: mid, i: me.i, k: me.key, t, ...(x ? { x: x.slice(0, REPLY) } : {}) }, box) });
export async function readReceipts(rows, boxKey, people) { // -> { studentId: { o, r, a: [{x, ts}] } }
  const by = {}, st = new Map(people.students.map(s => [s.i, s]));
  await Promise.all(Object.entries(rows).map(async ([id, r]) => { try {
    const o = await unseal(r.e, boxKey), s = st.get(o.i); if (!s || s.key !== o.k || o.m !== id.slice(1, 13)) return;
    const b = by[o.i] ||= { o: 0, r: 0, a: [] }, first = (a, t) => a ? Math.min(a, t) : t;
    b.o = first(b.o, r.ts); if (o.t !== 'o') b.r = first(b.r, r.ts);
    if (o.t === 'a' && typeof o.x === 'string') b.a.push({ x: o.x.slice(0, REPLY), ts: r.ts });
  } catch {} }));
  for (const b of Object.values(by)) b.a = b.a.sort((x, y) => x.ts - y.ts).slice(-20);
  return by;
}
