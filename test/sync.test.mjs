import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url)), env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };

test('the copy to GitHub sends the data and nothing else', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nightwatch-')), repo = join(dir, 'repo'), live = join(dir, 'live'), bare = join(dir, 'origin.git');
  const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', env }).trim();
  const main = () => execFileSync('git', ['-C', bare, 'rev-parse', 'main'], { encoding: 'utf8', env }).trim();
  const sync = () => { const r = spawnSync(process.execPath, [join(repo, 'scripts/sync.mjs'), live], { encoding: 'utf8', env }); return r.stdout + r.stderr; };
  const edit = change => { const f = join(live, 'incidents.json'), rows = JSON.parse(readFileSync(f, 'utf8')); change(rows[0]); writeFileSync(f, JSON.stringify(rows)); };
  try {
    for (const d of ['scripts', 'docs/data', 'docs/earth/countries.json']) cpSync(join(here, d), join(repo, d), { recursive: true });
    cpSync(join(here, 'docs/data'), live, { recursive: true });
    execFileSync('git', ['init', '-q', '-b', 'main', repo], { env });
    git('config', 'user.name', 'Test'); git('config', 'user.email', 'test@example.invalid'); git('add', '.'); git('commit', '-q', '-m', 'start');
    execFileSync('git', ['clone', '-q', '--bare', repo, bare], { env }); git('remote', 'add', 'origin', bare);
    const start = main();
    assert.match(sync(), /NOTHING NEW/); assert.equal(main(), start);

    edit(x => { x.count = 4321; }); writeFileSync(join(repo, 'scripts/sources.json'), '{"official":[],"media":[]}\n'); git('add', '.');
    assert.match(sync(), /STOPPED/); assert.equal(main(), start); // a changed source list no longer fits the data

    git('checkout', '-q', 'HEAD', '--', '.'); writeFileSync(join(repo, 'scripts/extra.mjs'), '// not data\n'); git('add', '.');
    assert.match(sync(), /PUSHED/); const next = main(); assert.notEqual(next, start);
    assert.equal(git('diff', '--name-only', start, next), 'docs/data/incidents.json');

    edit(x => { x.what.en = 'Call <b>now</b>'; });
    assert.match(sync(), /STOPPED/); assert.equal(main(), next); assert.equal(git('status', '--porcelain', '--', 'docs/data'), '');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
