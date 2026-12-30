// node scripts/add.mjs <proposal.json>   check one night's proposal and write it to docs/data
import { readFileSync } from 'node:fs';
import { load, save, merge } from './lib.mjs';
let p; try { p = JSON.parse(readFileSync(process.argv[2], 'utf8')); } catch (e) { console.error('Cannot read proposal: ' + e.message); process.exit(1); }
const data = Object.fromEntries(['incidents', 'reports', 'advice', 'trend'].map(n => [n, load(n)]));
const r = merge(data, p);
if (r.errs.length) { console.error('REJECTED, nothing was written:\n- ' + r.errs.join('\n- ')); process.exit(1); }
for (const n of ['incidents', 'reports', 'advice', 'trend']) save(n, r.data[n]);
const t = r.data.reports[0], late = (p.new || []).filter(x => !t.new.includes(x.id)).length;
console.log(`OK ${t.date}: ${t.level}, ${t.new.length} new, ${t.updated.length} updated, ${late} older cases filed under history, ${(p.advice || []).length} advice`);
