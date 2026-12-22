// Sends new teacher messages (push/outbox.enc) to the registered phones. Runs in GitHub Actions.
// The log of a public repository is public: print counts only, never text or device addresses.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import webpush from 'web-push';
import { encryptData, decryptData } from '../../shared.js';
import { readDevices } from '../../push/crypto.js';
import { VAPID, DB } from '../../push/config.js';
const FRESH = 2 * 36e5; // an old message is never sent late
export const audience = (devs, to) => devs.filter(d => d.c === 'מורה' || to === 'both' || d.c === to); // the teacher gets a copy of everything
export const pending = (box, log, now) => box.filter(m => !log[m.id] && m.at <= now + 6e5 && now - m.at < FRESH);
export async function deliver(m, devs, sendOne) {
  const list = audience(devs, m.to); let n = 0, f = 0;
  const payload = JSON.stringify({ id: m.id, title: m.title, body: m.body, url: m.url });
  for (let i = 0; i < list.length; i += 20)
    for (const r of await Promise.allSettled(list.slice(i, i + 20).map(async d => sendOne(d.s, payload)))) r.status === 'fulfilled' ? n++ : f++;
  return { n, f, at: Date.now() };
}
async function main() {
  const pw = (process.env.SITE_PASSWORD || '').trim(); if (!pw) throw new Error('Missing secret SITE_PASSWORD');
  const open = async (f, none) => { let t; try { t = await readFile(f, 'utf8'); } catch { return none; } return decryptData(JSON.parse(t), pw); };
  const box = await open('push/outbox.enc', []), log = await open('push/log.enc', {}), keys = await open('push/keys.enc');
  const todo = pending(box, log, Date.now()); console.log(`${todo.length} new message(s)`); if (!todo.length) return;
  const r = await fetch(DB + '.json', { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('devices ' + r.status);
  const devs = await readDevices(await r.json(), keys.box); console.log(`${devs.length} device(s)`);
  const vapidDetails = { subject: 'https://yuvalgiat21-svg.github.io/history-tet/', publicKey: VAPID, privateKey: keys.vapid.privateKey };
  for (const m of todo) {
    log[m.id] = await deliver(m, devs, (s, p) => webpush.sendNotification(s, p, { vapidDetails, TTL: 86400, urgency: 'high', timeout: 10000 }));
    console.log(`sent ${log[m.id].n}, failed ${log[m.id].f}`);
  }
  const keep = new Set(box.map(m => m.id));
  await writeFile('push/log.enc', JSON.stringify(await encryptData(Object.fromEntries(Object.entries(log).filter(([k]) => keep.has(k))), pw)));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
