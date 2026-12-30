// node scripts/status.mjs   what the nightly agent needs to know before it searches
import { load } from './lib.mjs';
const inc = load('incidents'), rep = load('reports')[0];
console.log(`Last report: ${rep.date} (${rep.level}). Today (UTC): ${new Date().toISOString().slice(0, 10)}`);
console.log('Already listed (use "updates" for these):');
for (const x of inc.slice(0, 200)) console.log(`${x.date}  ${x.id}  |  ${x.org}  |  ${x.status}, count ${x.count ?? 'unknown'}`);
console.log('Official advice already listed:\n' + load('advice').map(a => `${a.id}  |  ${a.url}`).join('\n'));
