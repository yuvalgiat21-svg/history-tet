// Device subscriptions are stored in a readable place, so they are sealed: anyone can seal with the public key,
// only the holder of the private key (push/keys.enc, opened with the site password) can read them.
// ECDH P-256 (one-time key) -> HKDF -> AES-GCM. Runs in the browser and in Node 22.
const E = new TextEncoder(), D = new TextDecoder();
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
const un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const EC = { name: 'ECDH', namedCurve: 'P-256' };
async function aes(priv, pub, use) {
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256);
  const k = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: E.encode('ht-push-v1') }, k, { name: 'AES-GCM', length: 256 }, false, [use]);
}
export async function seal(obj, pubB64) {
  const pub = await crypto.subtle.importKey('raw', un(pubB64), EC, false, []);
  const eph = await crypto.subtle.generateKey(EC, true, ['deriveBits']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(eph.privateKey, pub, 'encrypt'), E.encode(JSON.stringify(obj)));
  return [b64(await crypto.subtle.exportKey('raw', eph.publicKey)), b64(iv), b64(ct)].join('.');
}
export async function unseal(str, privJwk) {
  const [p, iv, ct] = str.split('.');
  const priv = await crypto.subtle.importKey('jwk', privJwk, EC, false, ['deriveBits']);
  const pub = await crypto.subtle.importKey('raw', un(p), EC, false, []);
  return JSON.parse(D.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(iv) }, await aes(priv, pub, 'decrypt'), un(ct))));
}
// Only the real push services - the server must never be sent to an address someone made up.
export const okEndpoint = e => { try { const u = new URL(e); return u.protocol === 'https:' && !u.port && /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(u.hostname); } catch { return false; } };
export const CLASSES = ['ט1', 'ט8', 'מורה'];
// rows: { id: {e, ts} } -> one entry per device, the newest registration wins (so changing class works)
export async function readDevices(rows, privJwk) {
  const m = new Map();
  for (const r of Object.values(rows || {})) {
    try {
      const o = await unseal(r.e, privJwk), s = o.s;
      if (!CLASSES.includes(o.c) || !okEndpoint(s.endpoint) || !s.keys?.p256dh || !s.keys?.auth) continue;
      const old = m.get(s.endpoint);
      if (!old || old.ts < r.ts) m.set(s.endpoint, { c: o.c, ts: r.ts, ...(o.i ? { i: o.i, k: o.k } : {}), s: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } } });
    } catch {}
  }
  return [...m.values()];
}
