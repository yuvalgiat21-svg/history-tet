// The student who signed in on this device with a personal code. The code itself is not kept, only the message keys.
import { DB } from './config.js';
import { studentKey, unlock } from './core.js';
const K = 'ht-me', ROOT = new URL('../', import.meta.url).href;
export const me = () => { try { return JSON.parse(localStorage.getItem(K)); } catch { return null; } };
export const signOut = () => { try { localStorage.removeItem(K); localStorage.removeItem('ht-push-m'); } catch {} };
export const keyFor = m => to => to === m.i ? m.key : ['both', 'ט1', 'ט8'].includes(to) ? m.keys[to] : null;
export async function signIn(code) { // -> error text, or '' when it worked
  code = code.trim().toUpperCase(); if (code.length < 6) return 'הקוד קצר מדי';
  try {
    const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ht2027|' + code)))].map(x => x.toString(16).padStart(2, '0')).join('');
    const r = await fetch(DB.replace(/ht2027push$/, 'ht2027g/') + h + '.json', { cache: 'no-store' }); if (!r.ok) throw new Error('code ' + r.status);
    const g = await r.json(); if (!g) return 'הקוד לא נמצא. בדקו שהקלדתם נכון';
    const { i, key } = await studentKey(code, g.cls, g.name);
    const all = await fetch(ROOT + 'push/members.json', { cache: 'no-cache' }); if (!all.ok) throw new Error('members');
    const mine = (await all.json())[i]; if (!mine) return 'הקוד תקין, אבל עוד לא חובר להודעות. פנו למורה';
    const m = await unlock(key, mine);
    localStorage.setItem(K, JSON.stringify({ i, key, cls: m.c, keys: m.k, name: g.name })); return '';
  } catch (e) { console.warn(e); return 'לא הצלחנו להתחבר. נסו שוב'; }
}
