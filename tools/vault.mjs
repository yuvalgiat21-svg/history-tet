// Lock a file until a date: node tools/vault.mjs <path> <YYYY-MM-DD> [more pairs...]
// Encrypts the file into vault/<random>.enc and removes the plain file. The daily GitHub Action (build.mjs)
// decrypts it back to <path> on its open date. Password = site admin password (~/.history-tet/key).
import { readFile, writeFile, unlink, mkdir } from 'node:fs/promises';
import { randomBytes, createHash } from 'node:crypto';
import { encryptData } from '../shared.js';
const pw = (await readFile(process.env.USERPROFILE + '/.history-tet/key', 'utf8')).replace(/^﻿/, '').trim();
const a = process.argv.slice(2);
if (!a.length || a.length % 2) { console.error('usage: node tools/vault.mjs <path> <YYYY-MM-DD> ...'); process.exit(1); }
await mkdir('vault', { recursive: true });
let idx = {}; try { idx = JSON.parse(await readFile('vault/index.json', 'utf8')); } catch {}
for (let i = 0; i < a.length; i += 2) {
  const path = a[i].replace(/\\/g, '/'), open = a[i + 1];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(open)) throw new Error('bad date ' + open);
  const b64 = (await readFile(path)).toString('base64');
  const box = await encryptData({ path, open, b64 }, pw);
  const name = 'vault/' + randomBytes(8).toString('hex') + '.enc';
  await writeFile(name, JSON.stringify(box));
  await unlink(path);
  idx[createHash('sha256').update(path).digest('hex')] = name.slice(6);
  console.log('locked', path, 'until', open);
}
await writeFile('vault/index.json', JSON.stringify(idx));
await import('./vault-index.mjs'); // refresh index + encrypted manifest
