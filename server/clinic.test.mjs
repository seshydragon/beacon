import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createClinicServer } from './server.mjs';
import { ClinicService } from './clinic.mjs';
import { Vault } from './vault.mjs';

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

test('HTTP connector exposes the full demo flow without leaking credentials', async () => {
  const dir = tempDir();
  const { server } = createClinicServer({
    dataDir: dir,
    delayMs: 4,
    distDir: path.join(dir, 'no-dist'),
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  try {
    const health = await fetch(`${base}/api/health`);
    assert.equal(health.status, 200);
    assert.equal((await health.json()).connectors, 6);

    const unauth = await fetch(`${base}/api/clinic`);
    assert.equal(unauth.status, 200);
    assert.equal(JSON.stringify(await unauth.json()).includes('not-a-real-secret'), false);

    assert.equal(
      (
        await fetch(`${base}/api/clinic/connect-demo`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
        })
      ).status,
      200,
    );

    const formPost = await fetch(`${base}/api/clinic/connect-demo`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    });
    assert.equal(formPost.status, 415);

    const badArm = await fetch(`${base}/api/autopilot/arm`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ confirm: 'no' }),
    });
    assert.equal(badArm.status, 400);

    const arm = await fetch(`${base}/api/autopilot/arm`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ confirm: 'ARM', operator: 'HTTP test' }),
    });
    assert.equal(arm.status, 200);

    assert.equal(
      (
        await fetch(`${base}/api/incident/simulate`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
        })
      ).status,
      202,
    );
    await waitFor(() => {
      return fs.readFileSync(path.join(dir, 'clinic.json'), 'utf8').includes('"status": "contained"');
    });

    const final = await (await fetch(`${base}/api/clinic`)).json();
    assert.equal(final.incident.status, 'contained');
    assert.equal(final.incident.metrics.lifeSafetyHolds, 2);
    assert.equal(JSON.stringify(final).includes('clientSecret'), false);
    assert.equal(JSON.stringify(final).includes('"data"'), false);
    assert.equal((await fetch(`${base}/api/nope`)).status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    server.closeAllConnections?.();
  }
});
