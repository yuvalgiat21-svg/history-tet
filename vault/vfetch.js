// Teacher mode for the study pages: if a file is still locked (404) and the teacher is signed in
// (admin password in sessionStorage 'vpw', set by admin.html), read it from the vault and decrypt it here.
import { decryptData } from '../shared.js';
const here = new URL('./', import.meta.url);
let idxP = null;
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const index = () => idxP ||= fetch(new URL('index.json', here), { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
export const teacher = () => !!sessionStorage.getItem('vpw');
export async function inVault(path) { return teacher() && !!(await index())[await sha(path)]; }
export async function vjson(path) {
  const r = await fetch(new URL('../' + path, here), { cache: 'no-cache' }).catch(() => null);
  if (r && r.ok) return r.json();
  const pw = sessionStorage.getItem('vpw'); if (!pw) return null;
  const f = (await index())[await sha(path)]; if (!f) return null;
  try {
    const it = await decryptData(await fetch(new URL(f, here), { cache: 'no-store' }).then(x => x.json()), pw);
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(it.b64), c => c.charCodeAt(0))));
  } catch { return null; }
}
