// Rebuilds vault/index.json: sha256(path) -> vault file, so the teacher viewer (vault/view.html) can open a locked file.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { decryptData, encryptData } from '../shared.js';
const pw = (await readFile(process.env.USERPROFILE + '/.history-tet/key', 'utf8')).replace(/^﻿/, '').trim();
const idx = {}, man = [];
for (const f of (await readdir('vault')).filter(f => f.endsWith('.enc') && f !== 'manifest.enc')) {
  const it = await decryptData(JSON.parse(await readFile('vault/' + f, 'utf8')), pw);
  idx[createHash('sha256').update(it.path).digest('hex')] = f;
  man.push({ path: it.path, open: it.open });
}
await writeFile('vault/index.json', JSON.stringify(idx));
man.sort((a, b) => a.open.localeCompare(b.open) || a.path.localeCompare(b.path));
await writeFile('vault/manifest.enc', JSON.stringify(await encryptData(man, pw))); // list of locked files, for the teacher area
console.log('vault/index.json:', Object.keys(idx).length, 'files');
