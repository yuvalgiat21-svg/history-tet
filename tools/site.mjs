// Content manager for the history site, run on Yuval's computer (by Claude).
//   node tools/site.mjs check            – is the saved key OK?
//   node tools/site.mjs pull             – get latest from GitHub, decrypt data.enc -> data.json (local only, gitignored)
//   node tools/site.mjs push "message"   – validate data.json, encrypt -> data.enc, commit and push (site updates in ~2 min)
//   node tools/site.mjs show             – short summary of what is in data.json
// The key is read from %USERPROFILE%\.history-tet\key (saved once with tools/set-key.ps1). It is never printed.
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import { encryptData, decryptData } from '../shared.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY_FILE = process.env.HISTORY_TET_KEY_FILE || path.join(os.homedir(), '.history-tet', 'key');
const DATA = path.join(ROOT, 'data.json'), ENC = path.join(ROOT, 'data.enc');
const git = (...a) => execFileSync('git', ['-C', ROOT, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const die = m => { console.error('✗ ' + m); process.exit(1); };

async function key() {
  if (!existsSync(KEY_FILE)) die(`No key saved yet. Yuval needs to run tools/set-key.ps1 once (${KEY_FILE}).`);
  const k = (await readFile(KEY_FILE, 'utf8')).replace(/^﻿/, '').replace(/[\r\n]+$/, '');
  if (!k) die('The key file is empty.');
  return k;
}
async function open(k) {
  try { return await decryptData(JSON.parse(await readFile(ENC, 'utf8')), k); }
  catch { die('The saved key does not open data.enc (wrong password?). Run tools/set-key.ps1 again.'); }
}
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

function validate(d) {
  const errs = [], ids = new Set();
  if (!Array.isArray(d.units)) return ['data.json has no units array'];
  if (!isDate(d.start) || !(d.weeks > 0)) errs.push('start / weeks missing');
  d.units.forEach((u, i) => {
    const n = u.name || `unit #${i + 1}`;
    if (!u.id) errs.push(`${n}: missing id`); else if (ids.has(u.id)) errs.push(`${n}: duplicate id ${u.id}`); else ids.add(u.id);
    if (!isDate(u.start) || !isDate(u.end) || u.start > u.end) errs.push(`${n}: bad start/end`);
    u.quiz = (u.quiz || []).map(q => typeof q === 'string' ? { d: q, t: '', k: 'quiz' } : q);
    u.quiz.forEach(q => { if (!isDate(q.d)) errs.push(`${n}: quiz/task without a valid date`); if (q.k !== 'task') q.k = 'quiz'; });
    u.quiz.sort((a, b) => a.d.localeCompare(b.d));
    (u.lessons || []).forEach(l => {
      if (!isDate(l.date)) errs.push(`${n}: lesson "${l.title}" has a bad date`);
      l.items = (l.items || []).filter(it => it && (it[0] || it[1]));
      l.items.forEach(([t, h]) => { if (!/^https?:\/\//.test(h || '')) errs.push(`${n} / ${l.title}: link "${t}" is not http(s)`); });
    });
    (u.lessons || []).sort((a, b) => a.date.localeCompare(b.date));
    if (u.img && !existsSync(path.join(ROOT, u.img))) errs.push(`${n}: image ${u.img} not found in the repo`);
  });
  (d.marks || []).forEach(m => { if (!isDate(m.d)) errs.push(`mark "${m.t}" has a bad date`); });
  return errs;
}

const cmd = process.argv[2];
if (cmd === 'check') {
  const d = await open(await key());
  console.log(`✓ Key OK – data.enc opens (${d.units.length} units).`);
} else if (cmd === 'pull') {
  const k = await key();
  try { git('pull', '-q', '--rebase', 'origin', 'main'); } catch (e) { die('git pull failed: ' + e.stderr); }
  const d = await open(k);
  await writeFile(DATA, JSON.stringify(d, null, 1) + '\n');
  console.log(`✓ data.json updated from the site (${d.units.length} units).`);
} else if (cmd === 'push') {
  const msg = process.argv[3] || 'Update course content';
  const k = await key();
  const d = JSON.parse(await readFile(DATA, 'utf8'));
  delete d.__cal;
  const errs = validate(d);
  if (errs.length) die('Not published, fix first:\n  - ' + errs.join('\n  - '));
  // refuse to overwrite edits made in the admin page since the last pull
  try { git('fetch', '-q', 'origin', 'main'); } catch {}
  const remote = git('show', 'origin/main:data.enc');
  const local = await readFile(ENC, 'utf8');
  if (remote.trim() !== local.trim()) die('data.enc changed on GitHub since the last pull. Run pull, re-apply the change, then push.');
  await writeFile(DATA, JSON.stringify(d, null, 1) + '\n');
  await writeFile(ENC, JSON.stringify(await encryptData(d, k)));
  git('add', 'data.enc');
  git('commit', '-q', '-m', msg, '-m', 'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>');
  try { git('push', '-q', 'origin', 'main'); } catch (e) { die('git push failed: ' + e.stderr); }
  console.log('✓ Published. The student site updates in about 2 minutes.');
} else if (cmd === 'show') {
  const d = JSON.parse(await readFile(DATA, 'utf8'));
  for (const u of d.units) {
    console.log(`${u.id.padEnd(6)} ${u.start}..${u.end}  ${u.name}${u.img ? '  [img]' : ''}`);
    for (const l of u.lessons || []) console.log(`        ${l.date}  ${l.title}  (${(l.items || []).length} links)`);
  }
} else {
  console.log('usage: node tools/site.mjs check | pull | push "message" | show');
}
