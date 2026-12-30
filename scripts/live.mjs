// node scripts/live.mjs <folder>   bring site/data up to date with the four data files saved from the live page
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { load, save, combine } from './lib.mjs';
const names = ['incidents', 'reports', 'advice', 'trend'];
let r;
try { r = combine(Object.fromEntries(names.map(n => [n, load(n)])), Object.fromEntries(names.map(n => [n, JSON.parse(readFileSync(join(process.argv[2], n + '.json'), 'utf8'))]))); }
catch (e) { r = { errs: [e.message] }; }
if (r.errs.length) { console.error('REJECTED, nothing was written:\n- ' + r.errs.join('\n- ')); process.exit(1); }
for (const n of names) save(n, r.data[n]);
console.log(`OK: ${r.data.incidents.length} incidents, last report ${r.data.reports[0].date}`);
