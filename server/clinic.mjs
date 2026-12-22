import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Vault } from './vault.mjs';

export const SYSTEMS = [
  {
    id: 'm365',
    name: 'Microsoft 365',
    category: 'Identity & email',
    provider: 'Microsoft Graph',
    detail: '1,284 mailboxes · 42 privileged sessions · MFA 94%',
    metrics: ['3 risky sessions', '1 legacy-auth account', 'Conditional access on'],
  },
  {
    id: 'google',
    name: 'Google Workspace',
    category: 'Second site',
    provider: 'Google Admin SDK',
    detail: '18 accounts · billing shared drive · 2 OAuth apps',
    metrics: ['1 unverified OAuth app', '2 admin accounts', 'Drive audit on'],
  },
  {
    id: 'edr',
    name: 'Endpoint protection',
    category: 'Endpoints',
    provider: 'CrowdStrike Falcon',
    detail: '34 managed endpoints · 2 prevention policies',
    metrics: ['4 ransomware alerts', '3 servers', '1 life-safety device'],
  },
  {
    id: 'backup',
    name: 'Backup & snapshots',
    category: 'Recovery',
    provider: 'Veeam',
    detail: 'Last clean restore point 02:10 · immutable tier available',
    metrics: ['14 restore points', '1 immutable copy', 'Domain-joined host'],
  },
  {
    id: 'ehr',
    name: 'EHR / practice management',
    category: 'Clinical record',
    provider: 'athenahealth',
    detail: 'Read-only connector · 3 interfaces healthy',
    metrics: ['Scheduling', 'e-prescribing', 'Labs'],
  },
  {
    id: 'gateway',
    name: 'Clinic gateway',
    category: 'Local network',
    provider: 'Beacon gateway agent',
    detail: '34 devices · 6 life-safety on clinical VLAN 40',
    metrics: ['Switch + firewall', 'Wi-Fi controller', '911 line'],
  },
];

export const SAFEGUARDS = [
  {
    label: 'Life-safety stays connected',
    detail:
      'Infusion pumps, cardiac monitors, the MRI suite and the 911 line are never auto-isolated. Autopilot holds them for a human decision.',
  },
  {
    label: 'A person arms it',
    detail:
      'The playbook runs without per-action prompts only after an authorised admin arms it. Disarming is immediate and stops the next step.',
  },
  {
    label: 'No wipes, no restores',
    detail:
      'Autopilot contains identity, network and backup exposure. It never erases a disk or restores production data over a live clinical system.',
  },
  {
    label: 'Every action is attributable',
    detail:
      'Each connector action is timestamped with its target, result and whether it can be reversed.',
  },
];

export const DEFENSE_RINGS = [
  {
    id: 'perimeter',
    name: 'Perimeter',
    detail: 'Email, DNS and the internet edge',
    standing: 'Watching inbound mail, DNS and egress for hostile traffic.',
  },
  {
    id: 'identity',
    name: 'Identity',
    detail: 'Microsoft 365, Google Workspace and session tokens',
    standing: 'MFA enforced on every privileged account. Token replay is challenged.',
  },
  {
    id: 'endpoint',
    name: 'Endpoint',
    detail: '34 managed endpoints and 3 servers',
    standing: 'Every endpoint reporting. Prevention policy is in block mode.',
  },
  {
    id: 'vault',
    name: 'Data & backups',
    detail: 'Immutable vault and verified restore points',
    standing: 'The vault is sealed to a recovery account outside the domain.',
  },
  {
    id: 'clinical',
    name: 'Clinical safety',
    detail: 'EHR bridge, clinical VLAN 40 and the 911 line',
    standing: 'Care paths online. Nothing here is cut automatically.',
  },
];

export const SANCTUARY_STEPS = [
  { id: 'quiesce', label: 'Quiesce writes and interfaces' },
  { id: 'verify', label: 'Verify the last clean snapshot' },
  { id: 'restore', label: 'Restore into a clean enclave' },
  { id: 'reimage', label: 'Reimage the compromised host' },
  { id: 'rekey', label: 'Re-key identity and access' },
  { id: 'cutover', label: 'Validate and return to service' },
];

export function freshDefense({ raised = false } = {}) {
  const now = Date.now();
  return {
    shield: raised ? 'raised' : 'lowered',
    posture: 'watch',
    rings: DEFENSE_RINGS.map((ring) => ({
      id: ring.id,
      name: ring.name,
      detail: ring.detail,
      state: 'holding',
      blocked: 0,
      lastAction: ring.standing,
      lastAt: null,
    })),
    stats: {
      blocked: 0,
      wavesRepelled: 0,
      restores: 0,
      lastAttackAt: null,
      lastRestoreAt: null,
    },
    sanctuary: {
      status: 'ready',
      restorePoint: 'snap-8841',
      restorePointAt: new Date(now - 8 * 60_000).toISOString(),
      verifiedAt: raised ? new Date(now).toISOString() : null,
      rtoSeconds: null,
      rpoMinutes: 8,
      coverage: ['EHR database', 'Imaging store', 'Billing', 'File shares', 'Identity', 'Endpoint config'],
    },
    run: null,
  };
}

const KILL_SWITCH = 'Kill switch: autopilot disarmed. The next step was stopped.';

function nowIso() {
  return new Date().toISOString();
}

function id(prefix) {
  return `${prefix}_${randomBytes(5).toString('hex')}`;
}

function freshState() {
  return {
    version: 1,
    clinic: {
      id: 'clinic_demo',
      name: 'Cedar Hollow Family Medicine',
      mode: 'demo',
      connected: false,
      connectedAt: null,
      gateway: { status: 'offline', host: 'clinic-gateway-01', version: '1.4.2', lastSeen: null },
      vault: { sealed: 0, keySource: 'local' },
    },
    systems: Object.fromEntries(
      SYSTEMS.map((system) => [
        system.id,
        {
          status: 'disconnected',
          mode: 'demo',
          lastSync: null,
          credentialFingerprint: null,
        },
      ]),
    ),
    autopilot: {
      armed: false,
      armedAt: null,
      armedBy: null,
      running: false,
      lastRun: null,
    },
    incident: null,
    defense: freshDefense(),
    feed: [],
  };
}

function mergeState(saved) {
  const base = freshState();
  if (!saved || typeof saved !== 'object') return base;
  return {
    ...base,
    ...saved,
    clinic: { ...base.clinic, ...(saved.clinic || {}), gateway: { ...base.clinic.gateway, ...(saved.clinic?.gateway || {}) } },
    systems: Object.fromEntries(
      SYSTEMS.map((system) => {
        const def = base.systems[system.id];
        return [system.id, { ...def, ...(saved.systems?.[system.id] || {}) }];
      }),
    ),
    autopilot: { ...base.autopilot, ...(saved.autopilot || {}) },
    defense: {
      ...base.defense,
      ...(saved.defense || {}),
      rings: DEFENSE_RINGS.map((definition) => {
        const stored = Array.isArray(saved.defense?.rings)
          ? saved.defense.rings.find((ring) => ring?.id === definition.id)
          : null;
        const fallback = base.defense.rings.find((ring) => ring.id === definition.id);
        return { ...fallback, ...(stored || {}) };
      }),
      stats: { ...base.defense.stats, ...(saved.defense?.stats || {}) },
      sanctuary: { ...base.defense.sanctuary, ...(saved.defense?.sanctuary || {}) },
      run: saved.defense?.run || null,
    },
    feed: Array.isArray(saved.feed) ? saved.feed.slice(0, 200) : [],
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class ClinicService {
  constructor({ dataDir, delayMs = 520 } = {}) {
    if (!dataDir) throw new Error('A data directory is required.');
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    this.dataDir = dataDir;
    this.stateFile = path.join(dataDir, 'clinic.json');
    this.delayMs = Math.max(0, Number(delayMs) || 0);
    this.vault = new Vault(dataDir);
    this.state = this.#load();
    this.running = false;
    this.defenseRunning = false;
    this.subscribers = new Set();
    this.state.clinic.vault.sealed = this.vault.size;
    this.state.clinic.vault.keySource = process.env.BEACON_VAULT_KEY ? 'env' : 'local';
    // A playbook cannot survive a process restart. Do not leave the UI showing
    // a run that no longer has a worker behind it.
    if (this.state.autopilot.running || this.state.incident?.status === 'running') {
      this.state.autopilot.running = false;
      if (this.state.incident?.status === 'running') {
        this.state.incident = {
          ...this.state.incident,
          status: 'aborted',
          finishedAt: nowIso(),
          summary: 'The connector restarted during containment. Manual review is required.',
        };
      }
      this.state.feed = [
        {
          id: id('evt'),
          at: nowIso(),
          level: 'warn',
          system: 'clinic',
          message: 'The connector restarted during containment. The in-flight run was marked aborted.',
          detail: 'Re-arm and run a new simulation, or continue manually in the incident console.',
        },
        ...this.state.feed,
      ].slice(0, 200);
      this.#save();
    }
    if (this.state.defense?.run?.status === 'running') {
      this.state.defense.run = {
        ...this.state.defense.run,
        status: 'aborted',
        finishedAt: nowIso(),
        summary: 'The connector restarted during the defense run. Raise the shield and run it again.',
        steps: (this.state.defense.run.steps || []).map((step) =>
          step.status === 'active' ? { ...step, status: 'pending' } : step,
        ),
      };
      this.state.defense.posture = 'watch';
      this.#event('warn', 'The connector restarted during a defense run. The shield is still raised.', {
        system: 'clinic',
        detail: 'Review the defense log, then run the drill again if you need a clean result.',
      });
      this.#save();
    }
  }

  #load() {
    try {
      return mergeState(JSON.parse(fs.readFileSync(this.stateFile, 'utf8')));
    } catch {
      return freshState();
    }
  }

  #save() {
    const tmp = `${this.stateFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, this.stateFile);
  }

  #broadcast() {
    const snapshot = this.getState();
    for (const subscriber of this.subscribers) {
      try {
        subscriber(snapshot);
      } catch {
        /* a disconnected browser must not break an incident action */
      }
    }
  }

  #touch() {
    this.state.clinic.vault.sealed = this.vault.size;
    this.#save();
    this.#broadcast();
  }

  #event(level, message, { system = 'clinic', detail = '' } = {}) {
    const event = {
      id: id('evt'),
      at: nowIso(),
      level,
      system,
      message,
      detail,
    };
    this.state.feed = [event, ...this.state.feed].slice(0, 200);
    return event;
  }

  getState() {
    const systems = SYSTEMS.map((definition) => ({
      ...definition,
      ...this.state.systems[definition.id],
    }));
    return {
      ...this.state,
      clinic: { ...this.state.clinic, vault: { ...this.state.clinic.vault, sealed: this.vault.size } },
      systems,
      serverTime: nowIso(),
    };
  }

  subscribe(listener) {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  }

  get connected() {
    return Boolean(this.state.clinic.connected);
  }

  connectDemo() {
    if (this.state.clinic.connected) return this.getState();
    this.state.clinic.connected = true;
    this.state.clinic.connectedAt = nowIso();
    for (const definition of SYSTEMS) {
      const credential = this.vault.put(definition.id, definition.provider, {
        mode: 'demo',
        issuedAt: nowIso(),
        token: randomBytes(24).toString('base64url'),
      });
      const target = this.state.systems[definition.id];
      target.status = 'connected';
      target.mode = 'demo';
      target.lastSync = nowIso();
      target.credentialFingerprint = credential.fingerprint;
      this.#event('success', `${definition.name} connected through ${definition.provider}.`, {
        system: definition.id,
        detail: `Credential sealed in the vault · fingerprint ${credential.fingerprint}`,
      });
    }
    this.state.clinic.gateway = {
      status: 'online',
      host: 'clinic-gateway-01',
      version: '1.4.2',
      lastSeen: nowIso(),
    };
    this.state.defense = freshDefense({ raised: true });
    this.state.defense.sanctuary.verifiedAt = nowIso();
    this.#event('success', 'Shield raised across five rings. The clinic is under active defence.', {
      system: 'clinic',
      detail:
        'Perimeter, identity, endpoint, data and clinical safety are watched automatically. Autopilot is still disarmed until an admin arms it.',
    });
    this.#event('info', 'Clinic link online. Autopilot is disarmed until an admin arms it.', {
      system: 'gateway',
      detail: 'Demo tenant. All six connectors are simulated; no real clinic system is contacted.',
    });
    this.#touch();
    return this.getState();
  }

  disconnectDemo() {
    this.#abort('Clinic disconnected. Any in-flight containment stopped.');
    this.#abortDefense('Clinic disconnected. Any in-flight defence run stopped.');
    this.state.defense = freshDefense();
    this.state.autopilot.armed = false;
    this.state.autopilot.armedAt = null;
    this.state.autopilot.armedBy = null;
    this.state.clinic.connected = false;
    this.state.clinic.connectedAt = null;
    this.state.clinic.gateway = { status: 'offline', host: 'clinic-gateway-01', version: '1.4.2', lastSeen: null };
    for (const definition of SYSTEMS) {
      this.vault.delete(definition.id);
      this.state.systems[definition.id] = {
        status: 'disconnected',
        mode: 'demo',
        lastSync: null,
        credentialFingerprint: null,
      };
    }
    this.state.incident = null;
    this.#event('warn', 'Demo clinic disconnected and sealed credentials deleted.', { system: 'clinic' });
    this.#touch();
    return this.getState();
  }

  arm({ confirm, operator }) {
    if (!this.state.clinic.connected) {
      throw Object.assign(new Error('Connect the clinic before arming autopilot.'), { status: 409 });
    }
    if (confirm !== 'ARM') {
      throw Object.assign(new Error('Explicit confirmation is required to arm autopilot.'), { status: 400 });
    }
    this.state.autopilot = {
      ...this.state.autopilot,
      armed: true,
      armedAt: nowIso(),
      armedBy: String(operator || 'Practice manager').slice(0, 80),
    };
    this.#event(
      'warn',
      `Autopilot armed by ${this.state.autopilot.armedBy}. Fully automatic containment is now enabled.`,
      {
        system: 'clinic',
        detail: 'Life-safety exclusions remain in force. Disarm at any time to stop the next action.',
      },
    );
    this.#touch();
    return this.getState();
  }

  disarm(reason = 'Disarmed by the incident lead.') {
    this.#abort(reason);
    this.state.autopilot.armed = false;
    this.state.autopilot.armedAt = null;
    this.state.autopilot.armedBy = null;
    this.#event('info', reason, { system: 'clinic' });
    this.#touch();
    return this.getState();
  }

  resetDemo() {
    this.#abort('Demo reset. In-flight containment stopped.');
    this.#abortDefense('Demo reset. In-flight defence run stopped.');
    this.state.incident = null;
    this.state.autopilot = { armed: false, armedAt: null, armedBy: null, running: false, lastRun: null };
    this.state.defense = freshDefense({ raised: this.connected });
    this.state.feed = [];
    this.#event('info', 'Demo reset. Systems are still connected and autopilot is disarmed.', { system: 'clinic' });
    this.#touch();
    return this.getState();
  }

  simulate() {
    if (!this.state.clinic.connected) {
      throw Object.assign(new Error('Connect the clinic before running the playbook.'), { status: 409 });
    }
    if (!this.state.autopilot.armed) {
      throw Object.assign(new Error('Autopilot is disarmed. Arm it before running a live playbook.'), { status: 409 });
    }
    if (this.running) {
      throw Object.assign(new Error('A containment playbook is already running.'), { status: 409 });
    }
    const runId = id('inc');
    this.running = true;
    this.state.autopilot.running = true;
    this.state.incident = {
      id: runId,
      status: 'running',
      trigger: 'Simulated ransomware',
      severity: 'critical',
      startedAt: nowIso(),
      finishedAt: null,
      durationMs: null,
      findings: [],
      actions: [],
      metrics: {},
      summary: '',
      safeguards: SAFEGUARDS,
      runMode: 'demo',
    };
    this.#event('danger', 'Ransomware behavior detected on the clinic network.', {
      system: 'edr',
      detail: 'Mass file encryption on BILLING-SRV and two workstations; a pump also raised a health alert.',
    });
    this.#touch();
    void this.#run(runId);
    return this.getState();
  }

  #checkpoint(runId) {
    if (
      !this.running ||
      !this.state.autopilot.armed ||
      !this.state.incident ||
      this.state.incident.id !== runId ||
      this.state.incident.status !== 'running'
    ) {
      throw Object.assign(new Error('Playbook stopped.'), { code: 'ABORT' });
    }
  }

  async #step(runId) {
    if (this.delayMs > 0) await sleep(this.delayMs);
    this.#checkpoint(runId);
  }

  #finding(system, severity, label, detail) {
    if (!this.state.incident) return;
    this.state.incident.findings.push({
      id: id('find'),
      at: nowIso(),
      system,
      severity,
      label,
      detail,
    });
  }

  #action({ system, action, target, detail, result = 'done', reversible = true, safety = false }) {
    if (!this.state.incident) return;
    const entry = {
      id: id('act'),
      at: nowIso(),
      system,
      action,
      target,
      detail,
      result,
      reversible,
      safety,
      mode: 'demo',
    };
    this.state.incident.actions.push(entry);
    const level = result === 'done' ? 'success' : result === 'skipped' ? 'warn' : 'danger';
    this.#event(level, `${action}: ${target}`, { system, detail });
    return entry;
  }

  async #run(runId) {
    const started = Date.now();
    try {
      this.#finding(
        'edr',
        'critical',
        'Mass encryption on three domain-joined hosts',
        'File writes at 1,900/min with the .cedarlock extension. Process lineage traces to a signed RMM binary.',
      );
      this.#finding(
        'm365',
        'high',
        'Risky session from a new autonomous system number',
        'Three interactive sessions and one legacy-auth token came from 185.220.101.7 in the last 40 minutes.',
      );
      this.#finding(
        'network',
        'high',
        'SMB lateral movement and a repeating beacon',
        'BILLING-SRV reached six hosts over SMB; one host beacons to 185.220.101.7:443 every 45 seconds.',
      );
      this.#finding(
        'backup',
        'medium',
        'Backup repository reachable from a domain-joined host',
        'The immutable tier exists but the staging host still holds domain credentials.',
      );
      this.#finding(
        'ehr',
        'medium',
        'Integration token used from an unrecognised host',
        'The read-only interface token was replayed from the billing server, not the EHR gateway.',
      );
      this.#event('warn', 'Autopilot built a containment plan that preserves clinical safety.', {
        system: 'clinic',
        detail: 'Identity, endpoint, network, backup and EHR actions queued. No life-safety asset is in scope.',
      });
      await this.#step(runId);

      this.#action({
        system: 'edr',
        action: 'Network-isolate endpoint',
        target: 'FRONTDESK-01 · EXAM-03 · BILLING-SRV',
        detail: 'Host isolation rule applied. Memory and local evidence were left intact; no reboot or wipe.',
      });
      this.#action({
        system: 'edr',
        action: 'Escalate life-safety device to biomed',
        target: 'INFUSION-PUMP-02',
        detail: 'Health alert observed, but a pump attached to a patient is never auto-isolated. Biomedical engineer paged for a manual decision.',
        result: 'skipped',
        reversible: false,
        safety: true,
      });
      await this.#step(runId);

      this.#action({
        system: 'm365',
        action: 'Revoke sessions and refresh tokens',
        target: '3 compromised users · 9 tokens',
        detail: 'All interactive and refresh tokens invalidated. Users must re-authenticate with MFA.',
      });
      this.#action({
        system: 'm365',
        action: 'Disable compromised account',
        target: 'jsmith@cedarhollow.example',
        detail: 'Sign-in blocked. Mailbox retained for investigation; re-enable is available after credential reset.',
      });
      this.#action({
        system: 'google',
        action: 'Suspend account and revoke OAuth grant',
        target: 'billing@cedarhollow.example · 1 unverified app',
        detail: 'Workspace session suspended and the third-party grant revoked before it could request more scopes.',
      });
      await this.#step(runId);

      this.#action({
        system: 'network',
        action: 'Block command-and-control destination',
        target: '185.220.101.7:443',
        detail: 'Egress block pushed to the gateway and the DNS sinkhole. Existing flows were terminated.',
      });
      this.#action({
        system: 'network',
        action: 'Quarantine lateral-movement VLAN',
        target: 'VLAN 20 · admin workstations',
        detail: 'East-west SMB blocked inside the admin segment. Internet egress remains available for clinical cloud services.',
      });
      this.#action({
        system: 'network',
        action: 'Preserve clinical VLAN',
        target: 'VLAN 40 · pumps, monitors, 911 line',
        detail: 'Left online by design. Autopilot does not cut a network path that carries care or life-safety traffic.',
        result: 'skipped',
        reversible: false,
        safety: true,
      });
      await this.#step(runId);

      this.#action({
        system: 'backup',
        action: 'Lock an immutable restore point',
        target: 'snap-8841 · 02:10',
        detail: 'Snapshot promoted to the immutable tier and locked for 30 days. It predates the first encrypted write.',
      });
      this.#action({
        system: 'backup',
        action: 'Revoke backup service account',
        target: 'svc-veeam · domain credentials',
        detail: 'Repository access switched to a local recovery account held outside the domain.',
      });
      await this.#step(runId);

      this.#action({
        system: 'ehr',
        action: 'Switch interfaces to downtime mode',
        target: 'athenahealth · scheduling, e-prescribing, labs',
        detail: 'Interfaces paused cleanly rather than failing mid-transaction. Beacon continuity log is ready.',
      });
      this.#action({
        system: 'ehr',
        action: 'Revoke integration token',
        target: 'beacon-readonly · replayed token',
        detail: 'Read-only token invalidated. EHR vendor ticket queued with the observed host and timestamp.',
      });
      await this.#step(runId);

      const evidenceHash = createHash('sha256')
        .update(`${runId}:${this.state.incident?.startedAt || ''}`)
        .digest('hex')
        .slice(0, 32);
      this.#action({
        system: 'gateway',
        action: 'Capture evidence bundle',
        target: '34 devices · 6 hours of network flows',
        detail: `Bundle written locally and hashed SHA-256 ${evidenceHash}. No patient records were copied.`,
        reversible: false,
      });
      this.#action({
        system: 'clinic',
        action: 'Page the incident lead',
        target: 'Dana Whitfield · privacy officer',
        detail: 'In-app page and phone tree notification queued. External delivery is simulated in the demo tenant.',
      });
      await this.#step(runId);

      const finishedAt = nowIso();
      const durationMs = Date.now() - started;
      if (!this.state.incident || this.state.incident.id !== runId) return;
      const metrics = {
        durationMs,
        actions: this.state.incident.actions.filter((entry) => entry.result === 'done').length,
        endpointsIsolated: 3,
        sessionsRevoked: 4,
        accountsDisabled: 2,
        backupSnapshots: 1,
        ehrTokensRevoked: 1,
        networkBlocks: 2,
        lifeSafetyHolds: this.state.incident.actions.filter((entry) => entry.safety).length,
      };
      this.state.incident = {
        ...this.state.incident,
        status: 'contained',
        finishedAt,
        durationMs,
        metrics,
        summary: `Autopilot contained the simulated event in ${(durationMs / 1000).toFixed(1)}s: 3 endpoints isolated, 4 sessions revoked, 2 accounts disabled, one immutable restore point locked, and life-safety devices preserved for human review.`,
      };
      this.state.autopilot.running = false;
      this.state.autopilot.lastRun = finishedAt;
      this.running = false;
      this.#event('success', 'Containment complete. The clinic is stable and care continues offline.', {
        system: 'clinic',
        detail: 'Endpoint isolation remains in place. Restore is deliberately not automatic; verify the backup first.',
      });
      this.#touch();
    } catch (error) {
      const aborted = error && error.code === 'ABORT';
      if (this.state.incident && this.state.incident.id === runId && this.state.incident.status === 'running') {
        this.state.incident = {
          ...this.state.incident,
          status: aborted ? 'aborted' : 'failed',
          finishedAt: nowIso(),
          summary: aborted ? 'Containment stopped by the kill switch.' : 'Containment failed. Manual response required.',
        };
      }
      this.state.autopilot.running = false;
      this.running = false;
      this.#event(
        aborted ? 'warn' : 'danger',
        aborted ? 'Playbook stopped by the kill switch.' : 'Autopilot failed. Manual containment is required.',
        {
          system: 'clinic',
          detail: aborted
            ? 'No further connector actions will run. Review the completed actions below.'
            : String(error?.message || 'Unknown connector error.'),
        },
      );
      this.#touch();
    }
  }

  /* ----------------------------- active defence ----------------------------- */

  setShield(raised) {
    if (!this.state.clinic.connected) {
      throw Object.assign(new Error('Connect the clinic before raising the shield.'), { status: 409 });
    }
    const next = Boolean(raised);
    if (next === (this.state.defense.shield === 'raised')) return this.getState();
    if (!next) {
      this.#abortDefense('Shield lowered by the operator. The next defense step was stopped.');
      this.state.defense.shield = 'lowered';
      this.state.defense.posture = 'watch';
      this.#event('warn', 'Shield lowered. The rings observe but no longer act.', {
        system: 'clinic',
        detail: 'Containment autopilot is unaffected. Raise the shield to resume automatic defence.',
      });
    } else {
      this.state.defense.shield = 'raised';
      this.state.defense.posture = 'watch';
      this.#event('success', 'Shield raised. All five rings are acting automatically.', {
        system: 'clinic',
        detail: 'Blocked traffic, revoked sessions and sealed backups are recorded in the defence log.',
      });
    }
    this.#touch();
    return this.getState();
  }

  defenseDrill(mode) {
    if (!this.state.clinic.connected) {
      throw Object.assign(new Error('Connect the clinic before running a defence drill.'), { status: 409 });
    }
    if (this.state.defense.shield !== 'raised') {
      throw Object.assign(new Error('Raise the shield before running a defence drill.'), { status: 409 });
    }
    if (this.defenseRunning) {
      throw Object.assign(new Error('A defence run is already in progress.'), { status: 409 });
    }
    if (mode !== 'assault' && mode !== 'bypass') {
      throw Object.assign(new Error('Unknown defence drill.'), { status: 400 });
    }

    const runId = id('def');
    this.defenseRunning = true;
    this.state.defense.posture = 'engaged';
    this.state.defense.rings = this.state.defense.rings.map((ring) => ({ ...ring, state: 'holding' }));
    this.state.defense.run = {
      id: runId,
      kind: mode,
      status: 'running',
      startedAt: nowIso(),
      finishedAt: null,
      rtoSeconds: null,
      rpoMinutes: this.state.defense.sanctuary.rpoMinutes,
      actions: [],
      metrics: {},
      summary: '',
      steps:
        mode === 'bypass'
          ? SANCTUARY_STEPS.map((step) => ({ ...step, status: 'pending' }))
          : [],
    };
    this.#event(
      'warn',
      mode === 'bypass'
        ? 'Bypass drill: a loader is allowed past the endpoint ring to prove the inner circle.'
        : 'Assault drill: a coordinated attack is hitting all five rings.',
      {
        system: 'clinic',
        detail:
          mode === 'bypass'
            ? 'The clinic will be sealed and restored from the immutable snapshot. Everything is simulated.'
            : 'The rings will block, revoke, isolate and seal without a prompt. Life-safety devices stay online.',
      },
    );
    this.#touch();
    void this.#defend(runId, mode);
    return this.getState();
  }

  stopDefense() {
    this.#abortDefense('Defense run stopped by the operator. The shield remains raised.');
    this.state.defense.posture = 'watch';
    this.#touch();
    return this.getState();
  }

  #defenseCheckpoint(runId) {
    const run = this.state.defense.run;
    if (
      !this.defenseRunning ||
      this.state.defense.shield !== 'raised' ||
      !this.state.clinic.connected ||
      !run ||
      run.id !== runId ||
      run.status !== 'running'
    ) {
      throw Object.assign(new Error('Defense run stopped.'), { code: 'ABORT' });
    }
  }

  async #dstep(runId) {
    if (this.delayMs > 0) await sleep(Math.min(this.delayMs, 600));
    this.#defenseCheckpoint(runId);
  }

  #defenseStep(stepId, status) {
    const run = this.state.defense.run;
    const step = run?.steps?.find((entry) => entry.id === stepId);
    if (step) step.status = status;
  }

  #defAction(ringId, action, detail, result = 'blocked', attempts = 1) {
    const run = this.state.defense.run;
    const ring = this.state.defense.rings.find((entry) => entry.id === ringId);
    if (!run || !ring) return;
    const at = nowIso();
    run.actions.push({
      id: id('defact'),
      at,
      ring: ring.id,
      ringName: ring.name,
      action,
      detail,
      result,
    });
    if (result === 'blocked') {
      ring.blocked += attempts;
      this.state.defense.stats.blocked += attempts;
    }
    if (result === 'breached') ring.state = 'breached';
    else if (result === 'sealed') ring.state = 'sealed';
    else if (result === 'restored' || result === 'blocked') ring.state = 'holding';
    ring.lastAction = action;
    ring.lastAt = at;
    const level =
      result === 'breached' ? 'danger' : result === 'held' || result === 'sealed' ? 'warn' : 'success';
    this.#event(level, `${ring.name}: ${action}`, { system: ringId, detail });
    this.#touch();
  }

  async #defend(runId, mode) {
    const started = Date.now();
    try {
      this.#defAction(
        'perimeter',
        'Block the opening barrage',
        '412 credential-stuffing attempts and 9 phishing deliveries dropped at the edge. Lookalike domains sinkholed.',
        'blocked',
        412,
      );
      await this.#dstep(runId);

      this.#defAction(
        'identity',
        'Challenge stolen sessions',
        '27 impossible-travel sign-ins challenged, 3 refresh tokens revoked and 2 accounts locked pending reset.',
        'blocked',
        27,
      );
      await this.#dstep(runId);

      if (mode === 'assault') {
        this.#defAction(
          'endpoint',
          'Kill the encryptors',
          'Two encryption processes terminated before the first write. FRONTDESK-01 quarantined with memory intact.',
          'blocked',
          2,
        );
        await this.#dstep(runId);

        this.#defAction(
          'vault',
          'Seal the vault',
          'Backup credentials rotated. The immutable tier is locked to the recovery account outside the domain.',
          'blocked',
          1,
        );
        await this.#dstep(runId);

        this.#defAction(
          'clinical',
          'Hold the care path',
          'No automatic action on VLAN 40, pumps or the 911 line. The clinical ring stays online throughout.',
          'held',
        );
        await this.#dstep(runId);

        const run = this.state.defense.run;
        if (!run || run.id !== runId) return;
        const finishedAt = nowIso();
        const durationMs = Date.now() - started;
        run.status = 'repelled';
        run.finishedAt = finishedAt;
        run.rtoSeconds = 0;
        run.metrics = {
          durationMs,
          blockedAttempts: 442,
          ringsHeld: DEFENSE_RINGS.length,
          endpointsSaved: 34,
          lifeSafetyHolds: 1,
        };
        run.summary =
          'All five rings held. 442 hostile actions were blocked, two encryptors were killed before their first write, and the vault was sealed. Nothing reached the clinic; care and the 911 line never stopped.';
        this.state.defense.posture = 'watch';
        this.state.defense.stats.wavesRepelled += 1;
        this.state.defense.stats.lastAttackAt = finishedAt;
        this.defenseRunning = false;
        this.#event('success', 'The line held. The clinic is untouched and the shield is still up.', {
          system: 'clinic',
          detail: `Assault repelled across five rings in ${(durationMs / 1000).toFixed(1)}s. No life-safety action was taken.`,
        });
        this.#touch();
        return;
      }

      this.#defAction(
        'endpoint',
        'A signed loader gets past the endpoint ring',
        'EXAM-03 ran an in-memory loader from a signed RMM binary. The prevention policy saw it but did not stop it.',
        'breached',
      );
      this.state.defense.posture = 'breached';
      this.#event('danger', 'A loader has bypassed the endpoint ring. The inner circle is taking the clinic.', {
        system: 'clinical',
        detail: 'The compromised host is contained in memory. One host is in scope, not the clinic.',
      });
      await this.#dstep(runId);

      this.#defenseStep('quiesce', 'active');
      this.#defAction(
        'clinical',
        'Seal the clinic and switch to the downtime bridge',
        'EHR writes paused cleanly. Clinical VLAN 40, pumps, monitors and the 911 line stay online.',
        'sealed',
      );
      this.#defenseStep('quiesce', 'done');
      this.state.defense.posture = 'sanctuary';
      await this.#dstep(runId);

      this.#defenseStep('verify', 'active');
      this.#defAction(
        'vault',
        'Verify the last clean snapshot',
        'snap-8841 is eight minutes old. The hash matches and the scan is clean: no attacker tooling, no encrypted blocks.',
        'restored',
      );
      this.#defenseStep('verify', 'done');
      await this.#dstep(runId);

      this.#defenseStep('restore', 'active');
      this.#defAction(
        'vault',
        'Restore into a clean enclave',
        '1.8 TB replayed into an isolated enclave with no domain trust. The live network and the backup original are untouched.',
        'restored',
      );
      this.#defenseStep('restore', 'done');
      await this.#dstep(runId);

      this.#defenseStep('reimage', 'active');
      this.#defAction(
        'endpoint',
        'Reimage the compromised host',
        'The evidence bundle is hashed first. EXAM-03 is rebuilt from the gold image; the loader and its persistence are gone.',
        'restored',
      );
      this.#defenseStep('reimage', 'done');
      await this.#dstep(runId);

      this.#defenseStep('rekey', 'active');
      this.#defAction(
        'identity',
        'Re-key every credential',
        'All 1,284 sessions killed, service accounts rotated and MFA enforced. No token held by the attacker still works.',
        'restored',
      );
      this.#defenseStep('rekey', 'done');
      await this.#dstep(runId);

      this.#defenseStep('cutover', 'active');
      this.#defAction(
        'clinical',
        'Validate and return to service',
        'EHR handshake, e-prescribing, labs, imaging and domain trust all pass. Care resumes on the clean estate.',
        'restored',
      );
      this.#defenseStep('cutover', 'done');
      await this.#dstep(runId);

      const run = this.state.defense.run;
      if (!run || run.id !== runId) return;
      const finishedAt = nowIso();
      const rtoSeconds = Math.max(1, Math.round((Date.now() - started) / 1000));
      run.status = 'restored';
      run.finishedAt = finishedAt;
      run.rtoSeconds = rtoSeconds;
      run.rpoMinutes = this.state.defense.sanctuary.rpoMinutes;
      run.metrics = {
        blockedAttempts: 439,
        hostsReimaged: 1,
        sessionsKilled: 1284,
        snapshotsRestored: 1,
        endpointsRestored: 34,
        lifeSafetyHolds: 1,
        rtoSeconds,
        rpoMinutes: this.state.defense.sanctuary.rpoMinutes,
      };
      run.summary =
        'One host got past the endpoint ring. The inner circle sealed the clinic, verified snap-8841, restored it into a clean enclave, reimaged the compromised host and re-keyed every credential. The clinic is back on a clean estate; clinical VLAN 40 and the 911 line never went down.';
      this.state.defense.posture = 'restored';
      this.state.defense.sanctuary.status = 'verified';
      this.state.defense.sanctuary.verifiedAt = finishedAt;
      this.state.defense.sanctuary.rtoSeconds = rtoSeconds;
      this.state.defense.stats.restores += 1;
      this.state.defense.stats.lastRestoreAt = finishedAt;
      this.state.defense.stats.lastAttackAt = finishedAt;
      this.defenseRunning = false;
      this.#event('success', 'The clinic is restored on a verified clean state.', {
        system: 'clinic',
        detail: `Snapshot snap-8841 restored, one host reimaged, every credential re-keyed. ${rtoSeconds}s in this demo; ${this.state.defense.sanctuary.rpoMinutes} minutes of records at risk.`,
      });
      this.#touch();
    } catch (error) {
      const aborted = error && error.code === 'ABORT';
      const run = this.state.defense.run;
      if (run && run.id === runId && run.status === 'running') {
        run.status = aborted ? 'aborted' : 'failed';
        run.finishedAt = nowIso();
        run.summary = aborted
          ? 'The defense run was stopped. The shield state is unchanged.'
          : 'The defense run failed. Manual recovery is required.';
        run.steps = (run.steps || []).map((step) =>
          step.status === 'active' ? { ...step, status: 'pending' } : step,
        );
      }
      this.state.defense.posture = 'watch';
      this.defenseRunning = false;
      this.#event(
        aborted ? 'warn' : 'danger',
        aborted ? 'Defense run stopped.' : 'Defense run failed. Manual recovery is required.',
        {
          system: 'clinic',
          detail: aborted
            ? 'No further defense actions will run.'
            : String(error?.message || 'Unknown defense error.'),
        },
      );
      this.#touch();
    }
  }

  #abortDefense(reason) {
    const wasRunning = this.defenseRunning;
    this.defenseRunning = false;
    const run = this.state.defense?.run;
    if (wasRunning && run && run.status === 'running') {
      run.status = 'aborted';
      run.finishedAt = nowIso();
      run.summary = reason;
      run.steps = (run.steps || []).map((step) =>
        step.status === 'active' ? { ...step, status: 'pending' } : step,
      );
      this.state.defense.posture = 'watch';
      this.#event('warn', reason, { system: 'clinic' });
    }
  }

  #abort(reason) {
    const running = this.running;
    this.running = false;
    this.state.autopilot.running = false;
    if (running && this.state.incident && this.state.incident.status === 'running') {
      this.state.incident = {
        ...this.state.incident,
        status: 'aborted',
        finishedAt: nowIso(),
        summary: reason,
      };
      this.#event('warn', reason, { system: 'clinic', detail: KILL_SWITCH });
    }
  }
}
