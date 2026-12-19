// Runs in GitHub Actions: decrypts data.enc and writes public.json with only what is open today (Israel time).
import { readFile, writeFile, readdir, unlink, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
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

// Vault: files locked until their open date (see tools/vault.mjs). Release the ones whose date has come.
let vault = [];
try { vault = (await readdir('vault')).filter(f => f.endsWith('.enc') && f !== 'manifest.enc'); } catch {}
let vidx = null; try { vidx = JSON.parse(await readFile('vault/index.json', 'utf8')); } catch {}
for (const f of vault) {
  const box = JSON.parse(await readFile('vault/' + f, 'utf8'));
  let item;
  for (const candidate of [...new Set([pw, pw.trim(), pw.replace(/[\r\n]+$/, '')])]) {
    try { item = await decryptData(box, candidate); break; } catch {}
  }
  if (!item) { console.error('cannot open vault/' + f); continue; }
  if (item.open > today) continue;
  if (item.path.includes('..') || item.path.startsWith('/')) { console.error('bad path in vault/' + f); continue; }
  await mkdir(dirname(item.path), { recursive: true });
  await writeFile(item.path, Buffer.from(item.b64, 'base64'));
  await unlink('vault/' + f);
  if (vidx) for (const k in vidx) if (vidx[k] === f) delete vidx[k];
  console.log(`released ${item.path} (open ${item.open})`);
}
if (vidx) await writeFile('vault/index.json', JSON.stringify(vidx));
