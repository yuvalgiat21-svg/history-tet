// What a signed-in student sees: the messages of the last 120 days, and which of them were opened on this device.
import { range, readMessages, cancelled, midAt, put, receipt } from './core.js';
import { BOX } from './config.js';
import { keyFor } from './me.js';
const read = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
const seenKey = m => 'ht-seen-' + m.i;
export const seen = m => read(seenKey(m)); // { mid: 'o' | 'r' }
export async function inbox(m) {
  const from = midAt(Date.now() - 120 * 864e5);
  const [a, x] = await Promise.all([range('m' + from, 'n'), range('x' + from, 'y')]), off = await cancelled(x);
  return (await readMessages(a, keyFor(m))).filter(k => !off.has(k.id));
}
export async function report(m, mid, t, text) { // remembered only after it was saved, so a failed report is sent again on the next opening
  const s = seen(m); if (t !== 'a' && (s[mid] === 'r' || s[mid] === t)) return;
  await put(await receipt(mid, m, t, text, BOX));
  const n = seen(m); n[mid] = t === 'o' ? n[mid] || 'o' : 'r'; localStorage.setItem(seenKey(m), JSON.stringify(n));
}
