// One time: creates the notification keys. Private keys -> push/keys.enc (site password), public keys -> push/config.js
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import webpush from 'web-push';
import { encryptData } from '../../shared.js';
if (existsSync('push/keys.enc')) { console.error('push/keys.enc already exists - replacing it would disconnect every registered phone'); process.exit(1); }
const v = webpush.generateVAPIDKeys();
const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
const box = Buffer.from(await crypto.subtle.exportKey('raw', k.publicKey)).toString('base64');
const priv = await crypto.subtle.exportKey('jwk', k.privateKey);
const pw = readFileSync(homedir() + '/.history-tet/key', 'utf8').trim();
writeFileSync('push/keys.enc', JSON.stringify(await encryptData({ vapid: v, box: priv }, pw)));
writeFileSync('push/config.js', `// Public values only.\nexport const VAPID = '${v.publicKey}';\nexport const BOX = '${box}';\nexport const DB = 'https://civics-hub-default-rtdb.europe-west1.firebasedatabase.app/ht2027push';\n`);
console.log('keys ready');
