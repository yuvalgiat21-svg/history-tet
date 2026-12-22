// node tools/push/test.mjs  - runs against a pretend database, nothing is sent and nothing is saved
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { homedir } from 'node:os'; import { createECDH, randomBytes } from 'node:crypto';
import webpush from 'web-push';
import { decryptData } from '../../shared.js';
import { seal, readDevices, okEndpoint } from '../../push/crypto.js';
import { VAPID, BOX } from '../../push/config.js';
import * as C from '../../push/core.js';
import { audience, pending, deliver } from './send.mjs';
const pw = readFileSync(homedir() + '/.history-tet/key', 'utf8').replace(/^\uFEFF/, '').trim(), load = f => decryptData(JSON.parse(readFileSync(f, 'utf8')), pw);
const keys = await load('push/keys.enc'), P = await load('push/people.enc'), codes = (await load('codes.enc')).students, members = JSON.parse(readFileSync('push/members.json'));
let db = {}, clock = Date.now();
globalThis.fetch = async (u, o = {}) => { const q = new URL(u).searchParams;
  if (o.method === 'PATCH') { const b = JSON.parse(o.body); for (const [k, v] of Object.entries(b)) if (k.length !== 32 || db[k] || v.e.length >= 2000) return new Response('{}', { status: 401 }); for (const [k, v] of Object.entries(b)) db[k] = { e: v.e, ts: clock++ }; return new Response('{}'); }
  const a = JSON.parse(q.get('startAt')), z = JSON.parse(q.get('endAt')); return new Response(JSON.stringify(Object.fromEntries(Object.entries(db).filter(([k]) => k >= a && k <= z)))); };
assert.equal(keys.vapid.publicKey, VAPID); assert.equal(P.students.length, codes.length); assert.equal(Object.keys(members).length, codes.length);
const [A, B] = ['ט1', 'ט8'].map(c => P.students.find(s => s.cls === c)), ca = codes.find(s => s.name === A.name);
const k = await C.studentKey(ca.code, ca.cls, ca.name); assert.deepEqual([k.i, k.key], [A.i, A.key]);
const ma = await C.unlock(A.key, members[A.i]), mb = await C.unlock(B.key, members[B.i]); assert.equal(ma.c, 'ט1'); assert.equal(ma.k['ט8'], undefined);
await assert.rejects(C.unlock(A.key, members[B.i])); assert.ok(!/[\u0590-\u05ff]/.test(readFileSync('push/members.json', 'utf8')));
const kf = (s, m) => t => t === s.i ? s.key : m.k[t], any = t => P.keys[t] || P.students.find(s => s.i === t)?.key;
const big = { title: 'ש'.repeat(C.TITLE), body: '"\nא'.repeat(200).slice(0, C.BODY), url: './#calendar', reply: true }, now = Date.now();
const ids = {}; let t = now - 5000; for (const [n, to] of [['one', 'ט1'], ['both', 'both'], ['priv', [B.i]], ['all', P.students.map(s => s.i)], ['me', 'me']]) { ids[n] = C.newMid(t += 100); await C.put(await C.messageRows(ids[n], big, to, P, keys.sign)); }
console.log('longest row', Math.max(...Object.values(db).map(r => r.e.length)));
const see = async (s, m) => (await C.readMessages(await C.range('m', 'n'), kf(s, m))).map(x => Object.keys(ids).find(n => ids[n] === x.id)).sort().join();
assert.equal(await see(A, ma), 'all,both,one'); assert.equal(await see(B, mb), 'all,both,priv');
assert.equal((await C.readMessages(await C.range('m', 'n'), any)).find(x => x.id === ids.all).to.length, codes.length);
// forged: signed by someone else, or a real row moved to another id
const bad = await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])).privateKey);
await C.put(await C.messageRows(C.newMid(now), big, 'both', P, bad)); const real = Object.entries(db).find(([i]) => i.startsWith('m' + ids.one)); db[C.rowId('m', C.newMid(now))] = real[1];
assert.equal((await C.readMessages(await C.range('m', 'n'), any)).length, 5);
// opened, read, replied - and a receipt that claims to be another student
await C.put(await C.receipt(ids.both, A, 'o', '', BOX)); await C.put(await C.receipt(ids.both, B, 'a', 'שאלה '.repeat(100), BOX)); await C.put(await C.receipt(ids.both, { i: B.i, key: A.key }, 'a', 'זיוף', BOX));
const rec = await C.readReceipts(await C.range('r' + ids.both, 'r' + ids.both + 'g'), keys.box, P);
assert.ok(rec[A.i].o && !rec[A.i].r); assert.ok(rec[B.i].r); assert.deepEqual([rec[B.i].a.length, rec[B.i].a[0].x.length], [1, C.REPLY]);
// phones
const e = createECDH('prime256v1'); e.generateKeys(); const sub = n => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, keys: { p256dh: e.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') } });
const phone = async (o, n) => { db[C.hex(32)] = { e: await seal({ s: sub(n), ...o }, BOX), ts: clock++ }; };
await phone({ c: 'ט1' }, 'a'); await phone({ c: 'ט8', i: B.i, k: B.key }, 'b'); await phone({ c: 'ט8', i: A.i, k: B.key }, 'fake'); await phone({ c: 'מורה' }, 't'); db['f'.repeat(32)] = { e: 'test', ts: 1 };
const devs = await readDevices(await C.range('0', 'g'), keys.box); assert.equal(devs.length, 4);
assert.deepEqual([['both'], ['ט1'], ['ט8'], ['me'], [B.i], [A.i]].map(x => audience(devs, x, P).length), [4, 2, 3, 1, 2, 1]);
const todo = await pending(P); assert.equal(todo.length, 5);
const res = await deliver(todo.find(m => m.id === ids.both), devs, P, async (s, p) => { assert.ok(p.length < 3000 && Buffer.byteLength(p) < 3900); webpush.generateRequestDetails(s, p, { vapidDetails: { subject: 'https://yuvalgiat21-svg.github.io/history-tet/', ...keys.vapid } }); if (s.endpoint.endsWith('/a')) throw 0; });
assert.deepEqual([res.n, res.f, res.t, res.p], [2, 1, 1, [B.i]]);
await C.put({ [C.rowId('g', ids.both)]: await C.signed('g', ids.both, 'log', await C.lock(P.keys.me, { n: 1 }), keys.sign) }); await C.put({ [C.rowId('x', ids.one)]: await C.signed('x', ids.one, 'off', 'z', keys.sign) }); await C.put({ [C.rowId('g', ids.priv)]: 'log|x|y' });
assert.deepEqual((await pending(P)).map(m => m.id).sort(), [ids.priv, ids.all, ids.me].sort()); assert.equal((await pending(P, now + 2 * 36e5)).length, 0);
for (const [u, w] of [['https://web.push.apple.com/a', 1], ['https://fcm.googleapis.com.evil.io/a', 0], ['https://127.0.0.1/', 0]]) assert.equal(okEndpoint(u), !!w, u);
console.log('all ok');
