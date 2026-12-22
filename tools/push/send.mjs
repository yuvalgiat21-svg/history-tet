// Sends new teacher messages to the registered phones. Runs in GitHub Actions.
// The log of a public repository is public: print counts only, never text, names or device addresses.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { decryptData } from '../../shared.js';
import { readDevices } from '../../push/crypto.js';
import { VAPID } from '../../push/config.js';
import { range, put, readMessages, cancelled, open, midAt, rowId, signed, lock } from '../../push/core.js';
const FRESH = 90 * 6e4; // an old message is never sent late
// people: which student a phone belongs to counts only when it holds that student's key
export const audience = (devs, to, people) => { const st = new Map(people.students.map(s => [s.i, s.key]));
  return devs.filter(d => d.c === 'מורה' || to.includes('both') || to.includes(d.c) || (d.i && to.includes(d.i) && st.get(d.i) === d.k)); }; // the teacher gets a copy of everything
export async function deliver(m, devs, people, sendOne) {
  const list = audience(devs, m.to, people); let f = 0, n = 0, t = 0; const p = new Set();
  const payload = JSON.stringify({ id: m.id, title: m.title, body: m.body, url: m.url });
  for (let i = 0; i < list.length; i += 20) { const part = list.slice(i, i + 20);
    (await Promise.allSettled(part.map(async d => sendOne(d.s, payload)))).forEach((r, j) => { const d = part[j]; if (r.status !== 'fulfilled') return f++; d.c === 'מורה' ? t++ : n++; if (d.i && people.students.some(s => s.i === d.i && s.key === d.k)) p.add(d.i); }); }
  return { n, f, t, p: [...p], at: Date.now() };
}
export async function pending(people, now = Date.now()) {
  const from = midAt(now - FRESH), any = to => people.keys[to] || people.students.find(s => s.i === to)?.key;
  const [m, g, x] = await Promise.all(['m', 'g', 'x'].map(k => range(k + from, String.fromCharCode(k.charCodeAt(0) + 1))));
  const done = await cancelled(x); for (const [id, r] of Object.entries(g)) { const o = await open(id, r.e); if (o) done.add(o.mid); }
  return (await readMessages(m, any)).filter(k => !done.has(k.id) && k.at < now + 6e5);
}
async function main() {
  const pw = (process.env.SITE_PASSWORD || '').trim(); if (!pw) throw new Error('Missing secret SITE_PASSWORD');
  const load = async f => decryptData(JSON.parse(await readFile(f, 'utf8')), pw);
  const people = await load('push/people.enc'), todo = await pending(people); console.log(`${todo.length} new message(s)`); if (!todo.length) return;
  const { default: webpush } = await import('web-push');
  const keys = await load('push/keys.enc'), devs = await readDevices(await range('0', 'g'), keys.box); console.log(`${devs.length} device(s)`);
  const vapidDetails = { subject: 'https://yuvalgiat21-svg.github.io/history-tet/', publicKey: VAPID, privateKey: keys.vapid.privateKey };
  for (const m of todo.reverse()) {
    const r = await deliver(m, devs, people, (s, p) => webpush.sendNotification(s, p, { vapidDetails, TTL: 86400, urgency: 'high', timeout: 10000 }));
    // the mark that this message went out: without it the next run would send it again
    const mark = { [rowId('g', m.id)]: await signed('g', m.id, 'log', await lock(people.keys.me, { ...r, p: r.p.length }), keys.sign) };
    for (let i = 0; ; i++) try { await put(mark); break; } catch (e) { if (i === 4) throw e; await new Promise(s => setTimeout(s, 3000)); }
    console.log(`sent ${r.n}, failed ${r.f}`);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
