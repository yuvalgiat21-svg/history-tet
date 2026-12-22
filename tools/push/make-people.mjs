// Run after the students' codes change: node tools/push/make-people.mjs
// push/people.enc (site password): names and message keys, for the teacher page and the sender.
// push/members.json (public, no names): what each student needs to read class messages, locked with the student's own key.
import { readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { webcrypto as c } from 'node:crypto';
import { encryptData, decryptData } from '../../shared.js';
import { studentKey, lock, b64 } from '../../push/core.js';
const pw = (await readFile(homedir() + '/.history-tet/key', 'utf8')).replace(/^\uFEFF/, '').trim();
const load = async f => decryptData(JSON.parse(await readFile(f, 'utf8')), pw);
const rnd = () => b64(c.getRandomValues(new Uint8Array(32)));
const keys = await load('push/keys.enc');
if (!keys.sign) { // the existing keys stay as they are: phones are registered to them
  const k = await c.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  keys.sign = await c.subtle.exportKey('jwk', k.privateKey);
  const p = b64(await c.subtle.exportKey('raw', k.publicKey));
  await writeFile('push/keys.enc', JSON.stringify(await encryptData(keys, pw)));
  await writeFile('push/config.js', (await readFile('push/config.js', 'utf8')).replace(/\nexport const SIGN.*\n/, '\n').trimEnd() + `\nexport const SIGN = '${p}';\n`);
}
let old = {}; try { old = await load('push/people.enc'); } catch {}
const ck = old.keys || { both: rnd(), 'ט1': rnd(), 'ט8': rnd(), me: rnd() };
const { students } = await load('codes.enc'), out = [], pub = {};
for (const s of students) {
  const { i, key } = await studentKey(s.code, s.cls, s.name);
  if (pub[i]) throw new Error('duplicate id');
  out.push({ i, key, cls: s.cls, name: s.name });
  pub[i] = await lock(key, { c: s.cls, k: { both: ck.both, [s.cls]: ck[s.cls] } });
}
await writeFile('push/people.enc', JSON.stringify(await encryptData({ keys: ck, students: out }, pw)));
await writeFile('push/members.json', JSON.stringify(Object.fromEntries(Object.entries(pub).sort(([a], [b]) => a.localeCompare(b)))));
console.log('students:', out.length);
