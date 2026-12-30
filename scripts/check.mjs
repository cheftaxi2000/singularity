// node scripts/check.mjs   validate everything in site/data
import { load, checkAll } from './lib.mjs';
const errs = checkAll(Object.fromEntries(['incidents', 'reports', 'advice', 'trend'].map(n => [n, load(n)])));
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log('Data OK');
