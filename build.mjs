// Runs in GitHub Actions: decrypts data.enc and writes public.json with only what is open today (Israel time).
import { readFile, writeFile } from 'node:fs/promises';
import { decryptData, toPublic, israelToday } from './shared.js';

let box;
try { box = JSON.parse(await readFile('data.enc', 'utf8')); }
catch { console.log('data.enc not found yet - nothing to publish.'); process.exit(0); }

const pw = process.env.SITE_PASSWORD;
if (!pw) { console.error('Missing secret SITE_PASSWORD'); process.exit(1); }

// A pasted secret often picks up a trailing newline or spaces - try the exact value first, then trimmed.
let data;
for (const candidate of [...new Set([pw, pw.trim(), pw.replace(/[\r\n]+$/, '')])]) {
  try { data = await decryptData(box, candidate); break; } catch {}
}
if (!data) { console.error('SITE_PASSWORD does not match the admin password'); process.exit(1); }

const today = israelToday();
const out = JSON.stringify(toPublic(data, today)) + '\n';
let old = '';
try { old = await readFile('public.json', 'utf8'); } catch {}
if (old === out) console.log(`No change for ${today}.`);
else { await writeFile('public.json', out); console.log(`public.json updated for ${today}.`); }
