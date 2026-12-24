import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createClinicServer } from './server.mjs';
import { ClinicService } from './clinic.mjs';
import { Vault } from './vault.mjs';
import { ConnectorAuth } from './auth.mjs';

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'beacon-test-'));
}

async function waitFor(check, timeout = 3000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('Timed out waiting for the playbook.');
}

test('vault encrypts credentials and rejects tampering', () => {
  const dir = tempDir();
  const vault = new Vault(dir);
  const metadata = vault.put('m365', 'Microsoft Graph', {
    tenantId: 'demo-tenant',
    clientSecret: 'not-a-real-secret',
  });
  assert.equal(metadata.provider, 'Microsoft Graph');
  assert.match(metadata.fingerprint, /^[a-f0-9]{12}$/);
  assert.deepEqual(vault.get('m365'), {
    tenantId: 'demo-tenant',
    clientSecret: 'not-a-real-secret',
  });

  const file = path.join(dir, 'secrets.enc.json');
  const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(JSON.stringify(stored).includes('not-a-real-secret'), false);
  const ciphertext = Buffer.from(stored.records.m365.data, 'base64');
  ciphertext[0] ^= 0xff;
  stored.records.m365.data = ciphertext.toString('base64');
  fs.writeFileSync(file, JSON.stringify(stored));
  const tampered = new Vault(dir);
  assert.throws(() => tampered.get('m365'), /could not be decrypted/);
});

test('autopilot cannot simulate before it is armed, and life-safety assets are skipped', async () => {
  const service = new ClinicService({ dataDir: tempDir(), delayMs: 4 });
  service.connectDemo();
  assert.equal(service.getState().clinic.connected, true);
  assert.equal(service.getState().systems.filter((s) => s.status === 'connected').length, 6);
  assert.equal(service.getState().clinic.vault.sealed, 6);

  assert.throws(() => service.simulate(), /disarmed/i);
  assert.throws(() => service.arm({ confirm: 'yes' }), /confirmation/i);

  service.arm({ confirm: 'ARM', operator: 'Test lead' });
  assert.equal(service.getState().autopilot.armed, true);
  service.simulate();
  await waitFor(() => service.getState().incident?.status === 'contained');

  const state = service.getState();
  assert.equal(state.autopilot.running, false);
  assert.equal(state.incident.status, 'contained');
  assert.equal(state.incident.actions.length, 14);
  assert.equal(state.incident.metrics.lifeSafetyHolds, 2);
  assert.equal(state.incident.metrics.endpointsIsolated, 3);

  const pump = state.incident.actions.find((action) => action.target.includes('INFUSION-PUMP-02'));
  assert.ok(pump, 'the pump finding must be in the record');
  assert.equal(pump.result, 'skipped');
  assert.equal(pump.safety, true);

  const vlan = state.incident.actions.find((action) => action.target.includes('VLAN 40'));
  assert.ok(vlan, 'the clinical VLAN must be in the record');
  assert.equal(vlan.result, 'skipped');
  assert.match(state.incident.summary, /life-safety devices preserved/i);
});

test('the kill switch stops the next action', async () => {
  const service = new ClinicService({ dataDir: tempDir(), delayMs: 80 });
  service.connectDemo();
  service.arm({ confirm: 'ARM', operator: 'Test lead' });
  service.simulate();
  service.disarm('Test kill switch.');
  await waitFor(() => service.getState().incident?.status === 'aborted');
  const state = service.getState();
  assert.equal(state.autopilot.armed, false);
  assert.equal(state.autopilot.running, false);
  assert.equal(state.incident.status, 'aborted');
  assert.match(state.incident.summary, /Test kill switch/);
});

test('active defence repels an assault and restores the clinic after a bypass', async () => {
  const service = new ClinicService({ dataDir: tempDir(), delayMs: 4 });
  service.connectDemo();
  const initial = service.getState();
  assert.equal(initial.defense.shield, 'raised');
  assert.equal(initial.defense.rings.length, 5);
  assert.equal(initial.defense.sanctuary.status, 'ready');

  service.setShield(false);
  assert.throws(() => service.defenseDrill('assault'), /Raise the shield/i);
  service.setShield(true);

  service.defenseDrill('assault');
  await waitFor(() => service.getState().defense.run?.status === 'repelled', 5000);
  let state = service.getState();
  assert.equal(state.defense.stats.blocked, 442);
  assert.equal(state.defense.stats.wavesRepelled, 1);
  assert.ok(state.defense.rings.every((ring) => ring.state === 'holding'));
  const clinical = state.defense.run.actions.find((action) => action.ring === 'clinical');
  assert.equal(clinical.result, 'held');
  assert.equal(state.defense.run.metrics.lifeSafetyHolds, 1);

  service.defenseDrill('bypass');
  await waitFor(() => service.getState().defense.run?.status === 'restored', 9000);
  state = service.getState();
  assert.equal(state.defense.posture, 'restored');
  assert.equal(state.defense.sanctuary.status, 'verified');
  assert.equal(state.defense.stats.restores, 1);
  assert.ok(state.defense.run.steps.every((step) => step.status === 'done'));
  assert.equal(state.defense.run.metrics.hostsReimaged, 1);
  assert.equal(state.defense.run.metrics.sessionsKilled, 1284);
  assert.equal(state.defense.rings.find((ring) => ring.id === 'clinical').state, 'holding');
  assert.match(state.defense.run.summary, /clean estate/i);
  assert.equal(
    state.defense.run.actions.some((action) => action.ring === 'clinical' && action.result === 'breached'),
    false,
  );
});

function rawRequest({ port, method = 'GET', requestPath = '/', headers = {}, body }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, method, path: requestPath, headers },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
      },
    );
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

test('connector auth generates a one-time passcode and stores only a scrypt hash', () => {
  const dir = tempDir();
  const auth = new ConnectorAuth({ dataDir: dir });
  assert.match(auth.bootstrapPasscode, /^[A-Z2-9]{5}(-[A-Z2-9]{5}){3}$/);
  const stored = fs.readFileSync(path.join(dir, 'auth.json'), 'utf8');
  assert.equal(stored.includes(auth.bootstrapPasscode), false);
  assert.match(stored, /"algorithm": "scrypt"/);
  assert.equal(fs.statSync(path.join(dir, 'auth.json')).mode & 0o777, 0o600);

  const session = auth.login(auth.bootstrapPasscode);
  assert.equal(auth.validate(session.token), true);
  auth.logout(session.token);
  assert.equal(auth.validate(session.token), false);

  const reopened = new ConnectorAuth({ dataDir: dir });
  assert.equal(reopened.bootstrapPasscode, null);
  assert.equal(reopened.verifyPasscode(auth.bootstrapPasscode).ok, true);
});

test('connector auth locks after repeated failed attempts and expires sessions', async () => {
  const dir = tempDir();
  const passcode = 'auth-test-passcode-2026';
  const auth = new ConnectorAuth({ dataDir: dir, adminPasscode: passcode, sessionTtlMs: 25, idleTtlMs: 25 });
  assert.throws(() => new ConnectorAuth({ dataDir: tempDir(), adminPasscode: 'too-short' }), /at least 12/);

  for (let attempt = 0; attempt < 4; attempt += 1) {
    assert.equal(auth.verifyPasscode('wrong-passcode-000').ok, false);
  }
  const fifth = auth.verifyPasscode('wrong-passcode-000');
  assert.equal(fifth.ok, false);
  assert.ok(fifth.retryAfter > 0);
  let lockedError;
  try {
    auth.login(passcode);
  } catch (error) {
    lockedError = error;
  }
  assert.equal(lockedError?.status, 429);

  const fresh = new ConnectorAuth({ dataDir: tempDir(), adminPasscode: passcode, sessionTtlMs: 25, idleTtlMs: 25 });
  const session = fresh.login(passcode);
  assert.equal(fresh.validate(session.token), true);
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(fresh.validate(session.token), false);
});

test('HTTP connector requires sign-in and validates Host and Origin', async () => {
  const dir = tempDir();
  const passcode = 'http-test-passcode-2026';
  const { server } = createClinicServer({
    dataDir: dir,
    delayMs: 4,
    distDir: path.join(dir, 'no-dist'),
    adminPasscode: passcode,
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const post = (requestPath, body, cookie, headers = {}) =>
    fetch(`${base}${requestPath}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: base,
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
      body: JSON.stringify(body ?? {}),
    });
  try {
    const health = await fetch(`${base}/api/health`);
    assert.equal(health.status, 200);
    const healthPayload = await health.json();
    assert.equal(healthPayload.connectors, 6);
    assert.equal(healthPayload.authRequired, true);
    const csp = health.headers.get('content-security-policy') || '';
    assert.match(csp, /default-src 'self'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(health.headers.get('x-frame-options'), 'DENY');
    assert.equal(health.headers.get('referrer-policy'), 'no-referrer');

    // DNS-rebinding style Host headers are rejected before any route runs.
    const badHost = await rawRequest({ port, requestPath: '/api/health', headers: { Host: 'evil.example' } });
    assert.equal(badHost.status, 403);
    assert.match(badHost.body, /Host not allowed/);

    assert.equal((await fetch(`${base}/api/clinic`)).status, 401);
    assert.equal((await post('/api/clinic/connect-demo', {}, null)).status, 401);
    assert.deepEqual(await (await fetch(`${base}/api/auth/session`)).json(), { authenticated: false });

    const crossSite = await post('/api/auth/login', { passcode }, null, { origin: 'https://evil.example' });
    assert.equal(crossSite.status, 403);
    const noOrigin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    assert.equal(noOrigin.status, 403);

    const wrong = await post('/api/auth/login', { passcode: 'wrong-passcode-000' });
    assert.equal(wrong.status, 401);
    assert.match((await wrong.json()).error, /Incorrect passcode/);

    const login = await post('/api/auth/login', { passcode });
    assert.equal(login.status, 200);
    assert.equal((await login.json()).authenticated, true);
    const setCookie = login.headers.getSetCookie?.()[0] || login.headers.get('set-cookie') || '';
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Strict/);
    assert.match(setCookie, /Path=\/api/);
    const cookie = setCookie.split(';')[0];
    assert.match(cookie, /^beacon_admin=/);
    assert.deepEqual(
      await (await fetch(`${base}/api/auth/session`, { headers: { cookie } })).json(),
      { authenticated: true },
    );

    const stateResponse = await fetch(`${base}/api/clinic`, { headers: { cookie } });
    assert.equal(stateResponse.status, 200);
    const initial = await stateResponse.json();
    assert.equal(JSON.stringify(initial).includes('not-a-real-secret'), false);

    const badOrigin = await post('/api/clinic/connect-demo', {}, cookie, { origin: 'https://evil.example' });
    assert.equal(badOrigin.status, 403);
    const badSite = await fetch(`${base}/api/clinic`, {
      headers: { cookie, 'sec-fetch-site': 'cross-site' },
    });
    assert.equal(badSite.status, 403);

    assert.equal((await post('/api/clinic/connect-demo', {}, cookie)).status, 200);

    const formPost = await fetch(`${base}/api/clinic/connect-demo`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', origin: base, cookie },
    });
    assert.equal(formPost.status, 415);

    const badArm = await post('/api/autopilot/arm', { confirm: 'no' }, cookie);
    assert.equal(badArm.status, 400);
    const arm = await post('/api/autopilot/arm', { confirm: 'ARM', operator: 'HTTP test' }, cookie);
    assert.equal(arm.status, 200);

    assert.equal((await post('/api/incident/simulate', {}, cookie)).status, 202);
    await waitFor(() => {
      return fs.readFileSync(path.join(dir, 'clinic.json'), 'utf8').includes('"status": "contained"');
    });

    const final = await (await fetch(`${base}/api/clinic`, { headers: { cookie } })).json();
    assert.equal(final.incident.status, 'contained');
    assert.equal(final.incident.metrics.lifeSafetyHolds, 2);
    assert.equal(JSON.stringify(final).includes('clientSecret'), false);
    assert.equal(JSON.stringify(final).includes('"data"'), false);
    assert.equal((await fetch(`${base}/api/nope`, { headers: { cookie } })).status, 404);

    assert.equal((await post('/api/auth/logout', {}, cookie)).status, 200);
    assert.equal((await fetch(`${base}/api/clinic`, { headers: { cookie } })).status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    server.closeAllConnections?.();
  }
});
