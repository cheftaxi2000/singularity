// node scripts/sync.mjs <folder>   check the four data files saved from the live page and push them to main,
// where GitHub Pages serves them. The session that runs this never reads the web, and nothing but these files can go out.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from './lib.mjs';
const files = ['incidents', 'reports', 'advice', 'trend'].map(n => `docs/data/${n}.json`);
const run = (cmd, ...a) => execFileSync(cmd, a, { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8', stdio: 'pipe' }).trim();
try {
  run('git', 'fetch', '-q', 'origin', 'main');
  if (run('git', 'rev-parse', 'HEAD') !== run('git', 'rev-parse', 'FETCH_HEAD')) throw new Error('this copy is not the newest main');
  console.log(run(process.execPath, 'scripts/live.mjs', resolve(process.argv[2] || '')));
  if (run('git', 'status', '--porcelain', '--', ...files)) {
    run('git', 'commit', '-q', '-m', `Nightly report ${load('reports')[0].date}`, '--', ...files);
    run('git', 'push', '-q', 'origin', 'HEAD:main');
    console.log('PUSHED ' + run('git', 'log', '-1', '--format=%h %s'));
  } else console.log('NOTHING NEW, main already has this data');
} catch (e) {
  try { run('git', 'checkout', '-q', '--', ...files); } catch { /* the message below matters more */ }
  console.error('STOPPED, nothing was pushed: ' + (e.stderr || e.message).trim());
  process.exit(1);
}
