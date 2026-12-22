// Turning notifications on for this device (used by the student site and by the teacher page).
import { VAPID, BOX, DB } from './config.js';
import { seal } from './crypto.js';
import { me } from './me.js';
const ROOT = new URL('../', import.meta.url).href;
const ls = { get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: k => { try { localStorage.removeItem(k); } catch {} } };
export const myClass = () => ls.get('ht-push-c');
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
// on | off | denied | ios (needs home screen) | none
export function state() {
  if (!supported()) return isIOS() && !standalone() ? 'ios' : 'none';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && myClass() ? 'on' : 'off';
}
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function register(cls) {
  await navigator.serviceWorker.register(ROOT + 'sw.js', { scope: ROOT });
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(VAPID) });
  const who = cls === 'מורה' ? null : me(); if (who) cls = who.cls; // with a personal code, messages can also be sent to this student only
  const mark = cls + '|' + (who ? who.i + '|' : '') + sub.endpoint;
  if (ls.get('ht-push-m') === mark) return;
  const id = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
  const r = await fetch(`${DB}/${id}.json`, { method: 'PUT', body: JSON.stringify({ e: await seal({ c: cls, s: sub.toJSON(), ...(who ? { i: who.i, k: who.key } : {}) }, BOX), ts: { '.sv': 'timestamp' } }) });
  if (!r.ok) throw new Error('save ' + r.status);
  ls.set('ht-push-m', mark); ls.set('ht-push-c', cls);
}
export async function enable(cls) {
  if (await Notification.requestPermission() !== 'granted') return false; // must be the first await: iPhone needs the tap
  await register(cls); return true;
}
export async function disable() {
  const reg = await navigator.serviceWorker.getRegistration(ROOT);
  const sub = await reg?.pushManager.getSubscription(); if (sub) await sub.unsubscribe();
  ls.del('ht-push-c'); ls.del('ht-push-m');
}
// Phones replace their address from time to time - renew quietly on each visit.
export const refresh = () => state() === 'on' ? register(myClass()).catch(() => {}) : null;
