// Builds codes.enc: students' personal grade codes + the teacher key, encrypted with the site admin password.
// Shown only inside admin.html ("קודים" tab) after login. Run again whenever codes change: node tools/codes-enc.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { encryptData } from '../shared.js';
const H = process.env.USERPROFILE + '/.history-tet/';
const rd = async f => (await readFile(H + f, 'utf8')).replace(/^﻿/, '').trim();
const pw = await rd('key');
const codes = JSON.parse(await rd('grades/codes.json'));
const students = Object.entries(codes).map(([k, code]) => { const [cls, name] = k.split('|'); return { cls, name, code }; })
  .sort((a, b) => a.cls.localeCompare(b.cls) || a.name.localeCompare(b.name, 'he'));
const teacher = [{ label: 'מפתח מורה: אזור המורה בבחנים ובעבודה הקבוצתית', value: await rd('ww1-teacher-key') }];
await writeFile('codes.enc', JSON.stringify(await encryptData({ students, teacher, updated: new Date().toISOString().slice(0, 10) }, pw)));
console.log('codes.enc written:', students.length, 'students');
