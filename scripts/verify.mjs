import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:3000';
const PROD = 'http://127.0.0.1:4173';
const ADMIN_PASSCODE = process.env.BEACON_ADMIN_PASSCODE || '';
const errors = [];
const results = [];
let adminCookie = '';

async function requireAdminCookie() {
  if (adminCookie) return;
  if (!ADMIN_PASSCODE) {
    throw new Error('Set BEACON_ADMIN_PASSCODE to the connector passcode before running this QA script.');
  }
  const response = await fetch(BASE + '/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: BASE },
    body: JSON.stringify({ passcode: ADMIN_PASSCODE }),
  });
  if (!response.ok) throw new Error(`Connector sign-in failed (${response.status}).`);
  const setCookie = response.headers.getSetCookie?.()[0] || response.headers.get('set-cookie') || '';
  adminCookie = setCookie.split(';')[0];
}

async function api(path, init = {}) {
  await requireAdminCookie();
  const method = (init.method || 'GET').toUpperCase();
  const headers = { origin: BASE, ...(init.headers || {}) };
  if (method !== 'GET' && method !== 'HEAD') headers['content-type'] = 'application/json';
  if (adminCookie) headers.cookie = adminCookie;
  return fetch(BASE + path, { ...init, headers });
}

async function signInClinic(page) {
  if (!ADMIN_PASSCODE) {
    throw new Error('Set BEACON_ADMIN_PASSCODE to the connector passcode before running this QA script.');
  }
  const field = page.getByLabel('Admin passcode');
  if (await field.count()) {
    await field.fill(ADMIN_PASSCODE);
    await page.getByRole('button', { name: 'Unlock connector' }).click();
  }
}

function pass(label) {
  results.push({ label, ok: true });
  console.log(`PASS  ${label}`);
}
function fail(label, error) {
  results.push({ label, ok: false, error: String(error) });
  console.log(`FAIL  ${label}: ${error instanceof Error ? error.message : error}`);
}

async function step(label, fn) {
  try {
    await fn();
    pass(label);
  } catch (error) {
    fail(label, error);
    throw error;
  }
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`console: ${message.text()}`);
});

try {
  await step('Landing page renders with narrative', async () => {
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.locator('.hero-title').waitFor();
    const title = await page.locator('.hero-title').innerText();
    if (!/clinical emergency/i.test(title)) throw new Error('hero headline missing: ' + title);
    await page.locator('.stat-band').waitFor();
    const sources = await page.locator('.source-list a').count();
    if (sources < 6) throw new Error('source links missing');
  });

  await step('No horizontal overflow on desktop landing', async () => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 2) throw new Error(`horizontal overflow ${overflow}px`);
  });

  await step('Open console from hero', async () => {
    await page.getByRole('button', { name: 'Open the incident console' }).click();
    await page.waitForURL('**/command');
    await page.getByText('No active incident.').first().waitFor();
  });

  await step('Declare a critical incident from triage', async () => {
    await page.locator('.page-actions').getByRole('button', { name: 'Declare incident' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await dialog.locator('label.check').filter({ hasText: 'Ransom note on screen or in folders' }).locator('input').check();
    await dialog.locator('label.check').filter({ hasText: 'EHR / practice management system' }).locator('input').check();
    await dialog.getByRole('button', { name: 'Declare incident' }).click();
    await page.waitForURL('**/isolate');
    await page.getByText('Pull the right cable. Leave the power on.').waitFor();
  });

  await step('Isolate backup and see progress', async () => {
    const card = page.locator('.device-card').filter({ hasText: 'Backup drive or NAS' }).first();
    await card.getByRole('button', { name: 'Mark isolated' }).click();
    await card.getByText('Isolated', { exact: true }).first().waitFor();
    await page.getByText('Containment').first().waitFor();
    const recorded = await page.locator('.device-timestamp').count();
    if (!recorded) throw new Error('isolation timestamp not recorded');
  });

  await step('Command centre shows a live clock and checklist', async () => {
    await page.locator('.nav-link').filter({ hasText: 'Command' }).click();
    await page.waitForURL('**/command');
    const clock = await page.locator('.clock-value').innerText();
    if (!clock.includes(':')) throw new Error('elapsed clock missing: ' + clock);
    await page.getByText('The first ten minutes').waitFor();
    await page.locator('.mock-check').first().click();
    await page.getByRole('button', { name: 'Containment complete' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Mark contained' }).click();
    await page.getByText('Containment recorded').first().waitFor();
  });

  await step('People: name the roster and log a call', async () => {
    await page.goto(BASE + '/people', { waitUntil: 'networkidle' });
    await page.getByText('Who owns which decision').waitFor();
    const roles = [
      ['Incident lead', 'Test Lead', '(419) 555-0101'],
      ['Clinical lead', 'Dr. Test Clinical', '(419) 555-0102'],
      ['IT / MSP on-call', 'Test IT On-Call', '(419) 555-0103'],
      ['Privacy officer', 'Test Privacy', '(419) 555-0104'],
    ];
    for (const [label, name, mobile] of roles) {
      const row = page.locator('.roster-row').filter({ hasText: label });
      await row.locator('input').nth(0).fill(name);
      await row.locator('input').nth(1).fill(mobile);
    }
    await page.getByText('Core covered', { exact: true }).waitFor();

    await page.locator('.call-contact').filter({ hasText: 'Cyber insurer claims line' }).getByRole('button', { name: /Edit/ }).click();
    let dialog = page.getByRole('dialog');
    await dialog.getByLabel('Phone').fill('(800) 555-0177');
    await dialog.getByRole('button', { name: 'Save contact' }).click();
    await page.getByText('Contact updated.').waitFor();

    await page.getByRole('button', { name: 'Record a call' }).first().click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('Contact').selectOption({ label: 'Cyber insurer claims line' });
    await dialog
      .getByLabel('What was said or agreed')
      .fill('Opened claim CL-88214. Panel IR firm assigned, callback within the hour. Do not pay or negotiate.');
    await dialog.getByLabel('Logged by').fill('Test Lead');
    await dialog.getByRole('button', { name: 'Log this call' }).click();
    await page.locator('.call-log tbody tr').first().waitFor();
    const summary = await page.locator('.call-log tbody tr').first().innerText();
    if (!summary.includes('CL-88214')) throw new Error('call summary missing from log: ' + summary);

    await page.waitForTimeout(450);
    await page.reload({ waitUntil: 'networkidle' });
    const lead = page.locator('.roster-row').filter({ hasText: 'Incident lead' });
    if ((await lead.locator('input').nth(0).inputValue()) !== 'Test Lead') throw new Error('roster did not persist');
    if (!(await page.locator('.call-log tbody tr').count())) throw new Error('call log did not persist');
  });

  await step('People: calls land in the incident timeline', async () => {
    await page.locator('.nav-link').filter({ hasText: 'Command' }).click();
    await page.waitForURL('**/command');
    await page.getByText(/Call to Cyber insurer claims line/).first().waitFor();
  });

  await step('Command: incident packet includes roster, call tree and call log', async () => {
    await page.getByRole('button', { name: 'Incident packet' }).first().click();
    await page.waitForTimeout(700);
    const frame = page.frames().find((candidate) => candidate !== page.mainFrame());
    if (!frame) throw new Error('print frame was not created');
    const html = await frame.content();
    for (const needle of [
      'First ten minutes',
      'Test Lead',
      'Cyber insurer claims line',
      'CL-88214',
      'Call log',
      'Containment record',
    ]) {
      if (!html.includes(needle)) throw new Error(`incident packet missing: ${needle}`);
    }
    await page.waitForTimeout(1400);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'JSON', exact: true }).click();
    const packet = await downloadPromise;
    if (!packet.suggestedFilename().endsWith('.json')) {
      throw new Error('unexpected packet filename: ' + packet.suggestedFilename());
    }
    await packet.saveAs('/tmp/beacon-incident-packet.json');
  });

  await step('Continuity: load demo shift and record a medication', async () => {
    await page.locator('.nav-link').filter({ hasText: 'Continuity' }).click();
    await page.waitForURL('**/continuity');
    await page.getByRole('button', { name: 'Load demo shift', exact: true }).click();
    await page.getByText('M. Alvarez').waitFor();
    await page.locator('.patient-card').first().locator('.patient-head').click();
    await page.getByText('Medication administration').first().waitFor();
    await page.getByRole('button', { name: 'Record dose' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByPlaceholder('Aspirin').fill('Ibuprofen');
    await dialog.getByPlaceholder('324 mg').fill('400 mg');
    await dialog.getByPlaceholder('RN J. Lee').fill('RN Test');
    await dialog.getByRole('button', { name: 'Record dose' }).click();
    await page.getByText('Ibuprofen').first().waitFor();
  });

  await step('Encrypt patient log and enforce the lock screen', async () => {
    await page.getByRole('button', { name: 'Encrypt log' }).click();
    const dialog = page.getByRole('dialog');
    const pins = dialog.locator('input[type=password]');
    await pins.nth(0).fill('test-pass-1234');
    await pins.nth(1).fill('test-pass-1234');
    await dialog.getByRole('button', { name: 'Encrypt log' }).click();
    await page.getByText('Encrypted at rest with AES-256-GCM.').waitFor();
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByText('The patient log is sealed.').waitFor();
    await page.locator('input[type=password]').fill('test-pass-1234');
    await page.getByRole('button', { name: 'Unlock log' }).click();
    await page.getByText('Patient log').first().waitFor();
    await page.getByText('M. Alvarez').waitFor();
  });

  await step('Notify: 500+ individuals triggers media and drafts', async () => {
    await page.locator('.nav-link').filter({ hasText: 'Notify' }).click();
    await page.waitForURL('**/notify');
    await page.getByLabel('Individuals affected').fill('600');
    await page.getByLabel('Largest count in one state').fill('600');
    await page.getByText('Notify prominent media outlets').first().waitFor();
    const preview = await page.locator('.doc-preview').innerText();
    if (!preview.includes('What happened')) throw new Error('individual notice content missing');
    if (!preview.includes('For more information')) throw new Error('notice contact section missing');
    await page.getByRole('button', { name: 'HHS working record' }).click();
    await page.getByText('HHS OFFICE FOR CIVIL RIGHTS').first().waitFor();
    await page.getByRole('button', { name: 'Media statement' }).click();
    await page.getByText('FOR IMMEDIATE RELEASE').first().waitFor();
  });

  await step('Notify: print packet builds the full document set', async () => {
    await page.getByRole('button', { name: 'Print packet' }).click();
    await page.waitForTimeout(600);
    const printFrame = page.frames().find((frame) => frame !== page.mainFrame());
    if (!printFrame) throw new Error('print frame was not created');
    const html = await printFrame.content();
    if (!html.includes('Dear [Patient name]')) throw new Error('individual notice missing from packet');
    if (!html.includes('FOR IMMEDIATE RELEASE')) throw new Error('media statement missing from packet');
    if (!html.includes('HHS OFFICE FOR CIVIL RIGHTS')) throw new Error('HHS record missing from packet');
    if (html.includes('ATTORNEY WORK PRODUCT')) throw new Error('privileged internal brief leaked into outbound packet');
  });

  await step('Readiness: weighted score responds', async () => {
    await page.locator('.nav-link').filter({ hasText: 'Readiness' }).click();
    await page.waitForURL('**/readiness');
    await page.getByText('Baseline assessment').waitFor();
    await page.locator('.readiness-item').filter({ hasText: 'Written downtime & cyber response plan' }).locator('input').check();
    await page.getByText('1 of 28 controls verified').waitFor();
  });

  await step('Drill: complete all eight decisions', async () => {
    await page.getByRole('button', { name: 'Run the drill' }).first().click();
    await page.waitForURL('**/drill');
    await page.getByRole('button', { name: 'Start the drill' }).click();
    for (let i = 0; i < 8; i += 1) {
      await page.locator('.drill-option').first().click();
      await page.getByRole('button', { name: /Next decision|See results/ }).click();
      if (i < 7) await page.waitForTimeout(120);
    }
    await page.locator('.score-big').waitFor();
    await page.getByText('Decision review').waitFor();
  });

  await step('Recovery checklist records a control', async () => {
    await page.goto(BASE + '/recover', { waitUntil: 'networkidle' });
    await page.getByText('Restore. Then prove it is safe.').waitFor();
    await page.locator('.checklist-row').first().locator('input').check();
    await page.waitForTimeout(200);
  });

  await step('QR air-gap relay prepares encrypted frames', async () => {
    await page.goto(BASE + '/continuity', { waitUntil: 'networkidle' });
    if (await page.getByText('The patient log is sealed.').count()) {
      await page.locator('input[type=password]').fill('test-pass-1234');
      await page.getByRole('button', { name: 'Unlock log' }).click();
      await page.getByText('M. Alvarez').waitFor();
    }
    await page.getByRole('button', { name: 'Air-gap relay' }).click();
    await page.getByRole('button', { name: 'Prepare encrypted transfer' }).click();
    await page.locator('.qr-stage canvas').waitFor({ timeout: 15000 });
    const notice = await page.locator('.mint').first().innerText();
    if (!/Encrypted and split/.test(notice)) throw new Error('transfer did not prepare: ' + notice);
  });

  await step('QR receiver fails safely when no camera is available', async () => {
    await page.getByRole('button', { name: 'Receive records' }).click();
    await page.getByLabel('6-digit transfer code').fill('123456');
    await page.getByRole('button', { name: 'Start camera' }).click();
    await page
      .getByText('Camera permission was refused or no camera is available.')
      .waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: 'Send records' }).click();
  });

  await step('CSV export produces a file', async () => {
    await page.getByRole('button', { name: /Patient log/ }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export patients (CSV)' }).click();
    const download = await downloadPromise;
    const name = download.suggestedFilename();
    if (!name.endsWith('.csv')) throw new Error('unexpected filename ' + name);
    await download.saveAs('/tmp/beacon-patients.csv');
  });

  await step('Mobile layout has no horizontal overflow', async () => {
    const mobile = await context.newPage();
    await mobile.setViewportSize({ width: 390, height: 844 });
    await mobile.goto(BASE + '/', { waitUntil: 'networkidle' });
    let overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 2) throw new Error(`landing overflow ${overflow}px`);
    await mobile.goto(BASE + '/command', { waitUntil: 'networkidle' });
    overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 2) throw new Error(`console overflow ${overflow}px`);
    await mobile.goto(BASE + '/people', { waitUntil: 'networkidle' });
    overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 2) throw new Error(`people overflow ${overflow}px`);
    const railBox = await mobile.locator('.rail').boundingBox();
    if (!railBox || railBox.y < 700) throw new Error('mobile bottom navigation not fixed');
    await mobile.close();
  });

  await step('All console routes load directly', async () => {
    for (const route of ['/command', '/defense', '/people', '/isolate', '/continuity', '/notify', '/recover', '/readiness', '/drill']) {
      const response = await page.goto(BASE + route, { waitUntil: 'networkidle' });
      if (!response || response.status() !== 200) throw new Error(`${route} returned ${response?.status()}`);
    }
  });

  await step('Closed incident is protected from an accidental reset', async () => {
    await page.goto(BASE + '/command', { waitUntil: 'networkidle' });
    const closeButton = page.getByRole('button', { name: 'Close incident' });
    if (!(await closeButton.count())) {
      const debug = await page.evaluate(() => {
        const state = JSON.parse(localStorage.getItem('beacon.core.v1') || '{}');
        return { status: state.incident?.status, title: document.querySelector('.page-title')?.textContent || '' };
      });
      throw new Error(`close incident control missing (status=${debug.status}, title=${debug.title})`);
    }
    await closeButton.first().click();
    const closeDialog = page.getByRole('dialog');
    await closeDialog.getByRole('button', { name: 'Close incident' }).click();
    await page.getByText('Incident closed.').first().waitFor();
    await page.getByRole('button', { name: 'Start a new incident' }).click();
    await page.getByText('Start a blank incident?').waitFor();
    if (!(await page.getByText('Incident closed.').count())) {
      throw new Error('incident was reset before confirmation');
    }
    await page.getByRole('button', { name: 'Keep this record' }).click();
    await page.getByText('Incident closed.').first().waitFor();
  });

  await step('Offline production app reloads from the service worker', async () => {
    const offlineContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const offlinePage = await offlineContext.newPage();
    await offlinePage.goto(PROD + '/', { waitUntil: 'networkidle' });
    await offlinePage.waitForFunction(
      () => navigator.serviceWorker && navigator.serviceWorker.controller !== null,
      null,
      { timeout: 15000 },
    );
    await offlineContext.setOffline(true);
    await offlinePage.reload({ waitUntil: 'domcontentloaded' });
    await offlinePage.locator('.hero-title').waitFor({ timeout: 10000 });
    await offlinePage.getByRole('button', { name: /open the console/i }).click();
    await offlinePage.waitForURL('**/command');
    await offlinePage.getByText('No active incident.').first().waitFor();
    await offlineContext.close();
  });

  await step('Clinic link: connect, arm and automatically contain', async () => {
    await api('/api/incident/reset', { method: 'POST', body: '{}' });
    const clinicContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const clinicPage = await clinicContext.newPage();
    clinicPage.on('pageerror', (error) => errors.push(`clinic pageerror: ${error.message}`));
    clinicPage.on('console', (message) => {
      if (message.type() === 'error') errors.push(`clinic console: ${message.text()}`);
    });
    await clinicPage.goto(BASE + '/clinic', { waitUntil: 'networkidle' });
    await signInClinic(clinicPage);
    await clinicPage.locator('.sys-autopilot, .sys-connect').first().waitFor({ timeout: 10000 });

    if (await clinicPage.getByRole('button', { name: 'Connect demo clinic' }).count()) {
      await clinicPage.getByRole('button', { name: 'Connect demo clinic' }).click();
    }
    await clinicPage.waitForFunction(
      () => document.querySelectorAll('.sys-card.connected').length === 6,
      null,
      { timeout: 10000 },
    );
    await clinicPage.locator('.sys-autopilot').getByText('Disarmed', { exact: true }).waitFor();

    await clinicPage.locator('.sys-autopilot').getByRole('button', { name: 'Arm autopilot' }).click();
    const armDialog = clinicPage.getByRole('dialog');
    await armDialog.waitFor();
    const acknowledgements = armDialog.locator('label.check input');
    if ((await acknowledgements.count()) !== 2) throw new Error('arm acknowledgements missing');
    for (let i = 0; i < 2; i += 1) await acknowledgements.nth(i).check();
    await armDialog.getByLabel('Authorising operator').fill('Test lead');
    await armDialog.getByRole('button', { name: 'Arm autopilot' }).click();
    await clinicPage.locator('.sys-autopilot').getByText('Armed', { exact: true }).waitFor();

    await clinicPage.locator('.sys-autopilot').getByRole('button', { name: 'Simulate ransomware' }).click();
    await clinicPage.locator('.sys-console .pill').filter({ hasText: 'CONTAINED' }).waitFor({ timeout: 30000 });
    await clinicPage.waitForTimeout(400);

    const metrics = await clinicPage.locator('.sys-result-grid strong').allInnerTexts();
    if (metrics.join(',') !== '3,4,2,2') throw new Error('unexpected containment metrics: ' + metrics.join(','));
    const pump = clinicPage.locator('.sys-action').filter({ hasText: 'INFUSION-PUMP-02' });
    if (!(await pump.innerText()).includes('LIFE-SAFETY HOLD')) throw new Error('pump was not held for review');
    const vlan = clinicPage.locator('.sys-action').filter({ hasText: 'VLAN 40' });
    if (!(await vlan.innerText()).includes('Preserve clinical VLAN')) throw new Error('clinical VLAN action missing');
    if ((await clinicPage.locator('.sys-action').count()) !== 14) throw new Error('action count mismatch');

    await clinicPage.getByRole('button', { name: 'Continue in Command' }).click();
    await clinicPage.waitForURL('**/command');
    await clinicPage.waitForTimeout(700);
    const handedOff = await clinicPage.evaluate(() => JSON.parse(localStorage.getItem('beacon.core.v1')));
    if (handedOff.incident.status !== 'contained') throw new Error('handoff did not mark containment');
    if (!handedOff.incident.first.backups) throw new Error('handoff did not record backup protection');
    await clinicContext.close();

    await api('/api/incident/reset', { method: 'POST', body: '{}' });
    const clinicState = await (await api('/api/clinic')).json();
    if (clinicState.autopilot.armed || clinicState.incident) throw new Error('clinic reset left armed state');
  });

  await step('Clinic link has no horizontal overflow on mobile', async () => {
    const mobile = await context.newPage();
    await mobile.setViewportSize({ width: 390, height: 844 });
    await mobile.goto(BASE + '/clinic', { waitUntil: 'networkidle' });
    await signInClinic(mobile);
    await mobile.waitForTimeout(400);
    const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 2) throw new Error(`clinic overflow ${overflow}px`);
    await mobile.close();
  });

  await step('Defense: the assault is repelled by five rings', async () => {
    await api('/api/incident/reset', { method: 'POST', body: '{}' });
    const defenseContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const defensePage = await defenseContext.newPage();
    defensePage.on('pageerror', (error) => errors.push(`defense pageerror: ${error.message}`));
    defensePage.on('console', (message) => {
      if (message.type() === 'error') errors.push(`defense console: ${message.text()}`);
    });
    await defensePage.goto(BASE + '/defense', { waitUntil: 'networkidle' });
    await signInClinic(defensePage);
    await defensePage.locator('.def-hero-stats').waitFor({ timeout: 10000 });

    let clinic = await (await api('/api/clinic')).json();
    if (clinic.defense.shield !== 'raised') throw new Error('shield was not raised on connect');
    if (clinic.defense.run !== null) throw new Error('reset left a defense run behind');

    await defensePage.getByRole('button', { name: 'Run assault drill' }).first().click();
    await defensePage.waitForFunction(
      () => document.querySelector('.page-title')?.textContent?.includes('The line held.'),
      null,
      { timeout: 30000 },
    );
    await defensePage.locator('.def-action').first().waitFor();
    const blockedText = await defensePage
      .locator('.def-hero-stats > div')
      .filter({ hasText: 'Hostile actions blocked' })
      .locator('strong')
      .innerText();
    if (Number(blockedText.replace(/[^0-9]/g, '')) < 442) throw new Error('blocked count did not accumulate');

    clinic = await (await api('/api/clinic')).json();
    if (clinic.defense.run.status !== 'repelled') throw new Error('assault was not repelled');
    if (!clinic.defense.rings.every((ring) => ring.state === 'holding')) throw new Error('a ring did not hold');
    const clinicalAction = clinic.defense.run.actions.find((action) => action.ring === 'clinical');
    if (clinicalAction.result !== 'held') throw new Error('clinical ring was not held for a human');
    await defenseContext.close();
  });

  await step('Defense: a bypass seals the clinic and restores the snapshot', async () => {
    await api('/api/incident/reset', { method: 'POST', body: '{}' });
    const defenseContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const defensePage = await defenseContext.newPage();
    defensePage.on('pageerror', (error) => errors.push(`defense pageerror: ${error.message}`));
    defensePage.on('console', (message) => {
      if (message.type() === 'error') errors.push(`defense console: ${message.text()}`);
    });
    await defensePage.goto(BASE + '/defense', { waitUntil: 'networkidle' });
    await signInClinic(defensePage);
    await defensePage.locator('.def-hero-stats').waitFor({ timeout: 10000 });

    await defensePage.getByRole('button', { name: 'Test a bypass' }).first().click();
    await defensePage.getByRole('dialog').getByRole('button', { name: 'Run bypass drill' }).click();
    await defensePage.waitForFunction(
      () => document.querySelector('.page-title')?.textContent?.includes('The clinic is whole again.'),
      null,
      { timeout: 30000 },
    );
    await defensePage.locator('.def-recovery').waitFor();
    const doneSteps = await defensePage.locator('.def-step.done').count();
    if (doneSteps !== 6) throw new Error(`sanctuary steps completed: ${doneSteps}/6`);

    const clinic = await (await api('/api/clinic')).json();
    if (clinic.defense.run.status !== 'restored') throw new Error('bypass did not restore the clinic');
    if (clinic.defense.sanctuary.status !== 'verified') throw new Error('sanctuary was not verified');
    if (clinic.defense.stats.restores !== 1) throw new Error('restore was not counted');
    if (clinic.defense.run.metrics.hostsReimaged !== 1) throw new Error('compromised host was not reimaged');
    if (clinic.defense.run.metrics.sessionsKilled !== 1284) throw new Error('sessions were not re-keyed');
    if (clinic.defense.rings.find((ring) => ring.id === 'clinical').state !== 'holding') {
      throw new Error('clinical ring did not return online');
    }
    if (
      clinic.defense.run.actions.some(
        (action) => action.ring === 'clinical' && action.result === 'breached',
      )
    ) {
      throw new Error('a clinical action breached the care path');
    }

    await defensePage.setViewportSize({ width: 390, height: 844 });
    await defensePage.reload({ waitUntil: 'networkidle' });
    const overflow = await defensePage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 2) throw new Error(`defense overflow ${overflow}px`);
    await defenseContext.close();

    await api('/api/incident/reset', { method: 'POST', body: '{}' });
    const reset = await (await api('/api/clinic')).json();
    if (reset.defense.run !== null) throw new Error('reset left a defense run behind');
    if (reset.defense.shield !== 'raised') throw new Error('reset lowered the shield');
    if (!reset.clinic.connected) throw new Error('reset disconnected the clinic');
  });
} catch (error) {
  console.log('\nStopped on failure:', error instanceof Error ? error.message : error);
} finally {
  console.log('\n--- summary ---');
  const failed = results.filter((r) => !r.ok);
  console.log(`${results.length - failed.length}/${results.length} checks passed`);
  console.log('console/page errors:', errors.length ? errors : 'none');
  await browser.close();
  if (failed.length) process.exitCode = 1;
}
