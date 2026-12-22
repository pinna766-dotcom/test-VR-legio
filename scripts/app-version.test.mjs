import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { appVersion } from './app-version.mjs';

test('la versione cresce di uno per ogni modifica applicata e resta uguale dopo l’unione', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'vr-versione-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd, stdio: 'ignore' });
  const commit = async text => { await writeFile(join(cwd, 'file.txt'), text); git('add', '.'); git('commit', '-m', text); };

  assert.match(appVersion(cwd).label, /^build \d{10}$/);
  git('init', '-b', 'main');
  await commit('uno');
  const first = appVersion(cwd).label;
  assert.match(first, /^v1-[0-9a-f]{4}$/);

  git('checkout', '-b', 'modifica');
  await commit('due');
  await commit('tre');
  const proposed = appVersion(cwd).label;
  assert.match(proposed, /^v2-[0-9a-f]{4}$/);
  assert.notEqual(proposed.slice(3), first.slice(3));

  git('checkout', 'main');
  git('merge', '--no-ff', '-m', 'unione', 'modifica');
  assert.equal(appVersion(cwd).label, proposed);

  await writeFile(join(cwd, 'file.txt'), 'non registrata');
  assert.equal(appVersion(cwd).label, `${proposed}+`);
});
