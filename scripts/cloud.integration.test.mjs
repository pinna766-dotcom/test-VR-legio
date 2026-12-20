import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { scryptSync } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const password = 'test-password-for-cloud';
const salt = Buffer.alloc(16, 1);
const credential = `${salt.toString('hex')}:${scryptSync(password, salt, 64).toString('hex')}`;
const users = JSON.stringify({ telefono: credential, altro: credential });

test('isolamento account, revisioni, retry, riavvio e ripristino SQLite', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'vracu-cloud-test-'));
  const original = join(dir, 'current.sqlite');
  const restored = join(dir, 'restore.sqlite');
  let server;
  let url;
  async function start(database, configured = users) {
    server = spawn(process.execPath, ['dist/app/server/server.mjs'], {
      env: { ...process.env, PORT: '0', VRACU_DB_PATH: database, VRACU_CLOUD_USERS: configured },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let logs = '';
    server.stderr.on('data', chunk => { logs += chunk; });
    const output = await Promise.race([
      once(server.stdout, 'data').then(([chunk]) => String(chunk)),
      once(server, 'exit').then(() => { throw new Error(logs); })
    ]);
    const port = /localhost:(\d+)/.exec(output)?.[1];
    assert.ok(port, output);
    url = `http://127.0.0.1:${port}/api/`;
  }
  async function stop() {
    if (!server || server.exitCode !== null) return;
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  }
  function call(path, { session, method = 'GET', body, trusted = true } = {}) {
    return fetch(url + path, { method, headers: {
      ...(trusted ? { 'X-VRACU-Request': '1' } : {}),
      ...(session ? { 'X-VRACU-Account': session.account, Cookie: session.cookie } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
    }, body: body === undefined ? undefined : JSON.stringify(body) });
  }
  async function login(account) {
    const response = await call('session', { method: 'POST', body: { account, password } });
    assert.equal(response.status, 200);
    const cookie = response.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly; Secure; SameSite=Strict/i);
    return { account, cookie: cookie.split(';')[0] };
  }
  const survey = (name) => ({
    surveyId: 'demo', general: { denominazione: name }, frAnswers: {},
    photos: [{ id: 'foto-demo', dataUrl: 'data:image/png;base64,AAAA' }],
    firme: { tecnicoFirmaDataUrl: 'data:image/png;base64,BBBB' }
  });
  const put = (session, baseRevision, operationId, name) => call('surveys/demo', {
    session, method: 'PUT', body: { baseRevision, operationId, survey: survey(name) }
  });

  try {
    await start(original, '');
    assert.equal((await call('surveys')).status, 503);
    await stop();
    await start(original);
    assert.equal((await call('surveys')).status, 401);
    const phone = await login('telefono');
    const pc = await login('telefono');
    const other = await login('altro');
    const created = await (await put(phone, 0, 'create', 'Primo rilievo')).json();
    assert.equal(created.revision, 1);
    assert.deepEqual(await (await put(phone, 0, 'create', 'Primo rilievo')).json(), created);
    assert.equal((await call('surveys/demo', { session: other })).status, 404);
    assert.equal((await call('surveys/demo', { session: { ...other, account: 'telefono' } })).status, 401);
    assert.deepEqual((await (await call('surveys', { session: other })).json()).surveys, []);
    assert.equal((await call('surveys/demo', { method: 'DELETE', session: phone, trusted: false })).status, 403);
    const updated = await (await put(phone, 1, 'phone-edit', 'Modifica telefono')).json();
    assert.equal(updated.revision, 2);
    assert.equal((await put(pc, 1, 'pc-edit', 'Modifica PC')).status, 409);

    execFileSync(process.execPath, ['scripts/cloud-backup.mjs', restored], {
      env: { ...process.env, VRACU_DB_PATH: original }
    });
    await stop();
    for (const database of [original, restored]) {
      await start(database);
      const response = await call('surveys/demo', { session: phone });
      assert.equal(response.status, 200);
      assert.deepEqual((await response.json()).survey.photos, survey('Modifica telefono').photos);
      const current = await (await call('surveys/demo', { session: phone })).json();
      assert.equal(current.survey.general.denominazione, 'Modifica telefono');
      assert.deepEqual(current.survey.firme, survey('Modifica telefono').firme);
      assert.equal(current.revision, 2);
      await stop();
    }
    await start(original);
    const deletion = await call('surveys/demo', { session: phone, method: 'DELETE', body: { baseRevision: 2, operationId: 'delete' } });
    assert.equal((await deletion.json()).revision, 3);
    assert.equal((await call('surveys/demo', { session: phone })).status, 404);
    assert.equal((await put(pc, 2, 'late-edit', 'Versione obsoleta')).status, 409);
    assert.equal((await call('session', { session: phone, method: 'DELETE' })).status, 204);
    assert.equal((await call('surveys', { session: phone })).status, 401);
  } finally {
    await stop();
    await rm(dir, { recursive: true, force: true });
  }
});
