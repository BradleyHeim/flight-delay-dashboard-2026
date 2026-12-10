// Decode every day file with the browser decoder and dump id, probability string, tier, rank, flags.
import { readFileSync, writeFileSync } from 'node:fs';
import { decodeDay, gunzipIfNeeded, f32repr, base64ToBuffer } from '../src/data/decode.js';
const meta = JSON.parse(readFileSync('public/data/meta.json', 'utf8'));
const out = ['flight_id,delay_probability,operational_tier,airline_day_risk_rank,priority_alert_top5,monitor_alert_top20'];
let n = 0;
for (const d of meta.dates) {
  const rows = decodeDay(await gunzipIfNeeded(base64ToBuffer(readFileSync(`public/data/days/${d}.txt`, 'utf8'))), meta);
  for (const r of rows) out.push(`${r.id},${f32repr(r.p)},${r.tier},${r.rk},${r.prio},${r.mon20}`);
  n += rows.length;
}
writeFileSync(process.argv[2] || '/tmp/js_scores.csv', out.join('\n'));
console.log('decoded', n, 'flights from', meta.dates.length, 'day files');
