import { useMemo, useState, type ComponentType } from 'react';
import {
  Activity,
  ArrowRight,
  Bot,
  Cable,
  Check,
  Database,
  KeyRound,
  Lock,
  Mail,
  Network,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  ServerCog,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Timer,
  TriangleAlert,
  Unplug,
  Waypoints,
  X,
} from 'lucide-react';
import type { RouteName } from '../lib/types';
import { useClinic, type ClinicSystem } from '../lib/clinic';
import { useStore } from '../lib/store';
import { ConnectorLogin } from '../components/ConnectorLogin';
import {
  Button,
  CheckRow,
  Field,
  Modal,
  PageHead,
  Pill,
  SectionTitle,
} from '../components/ui';
import { formatDateTime, formatTime } from '../lib/utils';

const SYSTEM_ICONS: Record<string, ComponentType<{ size?: number; strokeWidth?: number }>> = {
  m365: Mail,
  google: Waypoints,
  edr: ShieldAlert,
  backup: Database,
  ehr: Stethoscope,
  gateway: Network,
};

const SYSTEM_LABELS: Record<string, string> = {
  m365: 'Microsoft 365',
  google: 'Google Workspace',
  edr: 'Endpoint protection',
  backup: 'Backup',
  ehr: 'EHR',
  gateway: 'Gateway',
  network: 'Network',
  clinic: 'Clinic link',
};

function statusTone(status: ClinicSystem['status']): 'safe' | 'warn' | 'muted' {
  if (status === 'connected') return 'safe';
  if (status === 'degraded') return 'warn';
  return 'muted';
}

function SystemCard({ system }: { system: ClinicSystem }) {
  const Icon = SYSTEM_ICONS[system.id] || ServerCog;
  const connected = system.status === 'connected';
  return (
    <article className={connected ? 'sys-card connected' : 'sys-card'}>
      <div className="sys-card-top">
        <span className="sys-icon">
          <Icon size={17} strokeWidth={1.7} />
        </span>
        <Pill tone={statusTone(system.status)} dot={connected}>
          {connected ? 'Linked' : system.status === 'degraded' ? 'Degraded' : 'Not linked'}
        </Pill>
      </div>
      <h3>{system.name}</h3>
      <div className="sys-provider">
        {system.provider} <span>·</span> {system.category}
      </div>
      <p className="sys-detail">
        {connected ? system.detail : 'Connect the clinic to read this control plane.'}
      </p>
      {connected && (
        <div className="sys-metrics">
          {system.metrics.map((metric) => (
            <span key={metric}>{metric}</span>
          ))}
        </div>
      )}
      <div className="sys-card-foot">
        <span>
          {connected && system.credentialFingerprint ? (
            <>
              <Lock size={9} /> sealed · {system.credentialFingerprint}
            </>
          ) : (
            <>
              <Unplug size={9} /> no credential
            </>
          )}
        </span>
        <span>{connected ? formatTime(system.lastSync) : '—'}</span>
      </div>
    </article>
  );
}

export function Clinic({ navigate }: { navigate: (route: RouteName) => void }) {
  const { app, pushToast, declareIncident, updateIncident, addLog } = useStore();
  const {
    state,
    auth,
    loading,
    error,
    pending,
    refresh,
    login,
    logout,
    connect,
    disconnect,
    arm,
    disarm,
    simulate,
    reset,
  } = useClinic();
  const [armOpen, setArmOpen] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [ackAction, setAckAction] = useState(false);
  const [ackSafety, setAckSafety] = useState(false);
  const [operator, setOperator] = useState('');
  const [disconnectText, setDisconnectText] = useState('');

  const connected = Boolean(state?.clinic.connected);
  const systems = state?.systems || [];
  const linked = systems.filter((system) => system.status === 'connected').length;
  const autopilot = state?.autopilot;
  const incident = state?.incident;
  const running = Boolean(autopilot?.running);
  const armed = Boolean(autopilot?.armed);
  const feed = state?.feed || [];

  const lastRun = useMemo(() => {
    if (!incident) return { value: 'Ready', sub: 'no containment run yet', tone: '' };
    if (incident.status === 'running') {
      return { value: 'Live', sub: 'containment in progress', tone: 'danger' };
    }
    if (incident.status === 'aborted') {
      return { value: 'Stopped', sub: 'kill switch used', tone: 'danger' };
    }
    if (incident.status === 'failed') {
      return { value: 'Failed', sub: 'manual response required', tone: 'danger' };
    }
    const seconds = incident.metrics?.durationMs
      ? `${(incident.metrics.durationMs / 1000).toFixed(1)}s`
      : 'Finished';
    return {
      value: seconds,
      sub: `${incident.metrics?.actions || 0} automatic actions`,
      tone: '',
    };
  }, [incident]);

  async function handleConnect() {
    try {
      await connect();
      pushToast('Demo clinic linked. Six credentials are sealed in the vault.', 'ok');
    } catch {
      /* the hook exposes the error in the page banner */
    }
  }

  async function handleArm() {
    if (!ackAction || !ackSafety) return;
    try {
      await arm(operator.trim() || 'Practice manager');
      setArmOpen(false);
      setAckAction(false);
      setAckSafety(false);
      pushToast('Autopilot armed. It will act without per-action prompts.', 'warn');
    } catch {
      /* keep the modal open so the operator can read the error */
    }
  }

  async function handleSimulate() {
    if (!armed) {
      setArmOpen(true);
      return;
    }
    try {
      await simulate();
      pushToast('Ransomware signal injected. Autopilot is containing it now.', 'warn');
    } catch {
      /* the hook exposes the error in the page banner */
    }
  }

  async function handleDisarm() {
    try {
      await disarm();
      pushToast('Autopilot disarmed. No further actions will run.', 'ok');
    } catch {
      /* the hook exposes the error in the page banner */
    }
  }

  async function handleDisconnect() {
    if (disconnectText !== 'DISCONNECT') return;
    try {
      await disconnect();
      setDisconnectOpen(false);
      setDisconnectText('');
      pushToast('Demo clinic disconnected and sealed credentials deleted.', 'warn');
    } catch {
      /* the hook exposes the error in the page banner */
    }
  }

  async function handleReset() {
    try {
      await reset();
      pushToast('Demo reset. Autopilot is disarmed.', 'ok');
    } catch {
      /* the hook exposes the error in the page banner */
    }
  }

  function handleHandoff() {
    if (!incident || incident.status !== 'contained') return;
    const existing = ['active', 'contained', 'recovering'].includes(app.incident.status);
    if (!existing) {
      declareIncident({
        symptoms: ['ransom-note', 'encrypted-files', 'ehr-down'],
        detectedAt: incident.startedAt,
        mode: 'live',
        location: 'Main clinic',
        severity: 'critical',
      });
      updateIncident({
        status: 'contained',
        containedAt: incident.finishedAt || new Date().toISOString(),
        first: {
          'cut-cord': true,
          backups: true,
          page: true,
          network: true,
          evidence: true,
        },
      });
      addLog(
        'contain',
        `Autopilot contained a ransomware event in ${((incident.metrics.durationMs || 0) / 1000).toFixed(1)}s. ` +
          `${incident.metrics.endpointsIsolated || 0} endpoints isolated, ${incident.metrics.sessionsRevoked || 0} sessions revoked.`,
      );
      pushToast('Containment loaded into the incident console. Recovery is still manual.', 'ok');
    }
    navigate('command');
  }

  if (auth === 'checking') {
    return (
      <>
        <PageHead
        icon={<Cable size={24} strokeWidth={1.9} />}
        tone="signal"
          kicker="Clinic link"
          title="Checking connector access."
          sub="Beacon is checking whether this browser holds an admin session for the connector."
        />
        <div className="card pad-lg sys-loading">
          <Activity size={18} />
          Contacting the clinic connector…
        </div>
      </>
    );
  }

  if (auth === 'locked') {
    return (
      <ConnectorLogin
        icon={<Cable size={24} strokeWidth={1.9} />}
        tone="signal"
        kicker="Clinic link"
        title="Connector locked."
        sub="The connector needs the admin passcode before it will show clinic systems or accept containment actions."
        error={error}
        pending={pending === 'login'}
        onSubmit={login}
      />
    );
  }

  if (loading && !state) {
    return (
      <>
        <PageHead
        icon={<Cable size={24} strokeWidth={1.9} />}
        tone="signal"
          kicker="Clinic link"
          title="Connecting to the clinic."
          sub="Beacon is checking the hosted connector and its encrypted credential vault."
        />
        <div className="card pad-lg sys-loading">
          <Activity size={18} />
          Contacting the clinic connector…
        </div>
      </>
    );
  }

  if (!state) {
    return (
      <>
        <PageHead
        icon={<Cable size={24} strokeWidth={1.9} />}
        tone="signal"
          kicker="Clinic link"
          title="The connector is offline."
          sub="The clinic link is a separate backend process. The offline console, patient log and notices still work without it."
          actions={
            <Button variant="secondary" icon={RefreshCw} onClick={() => void refresh()}>
              Try again
            </Button>
          }
        />
        <div className="banner danger">
          <TriangleAlert size={16} />
          <div>
            <strong>No clinic backend on this origin.</strong>
            <p style={{ marginTop: 5 }}>
              {error || 'The connector did not answer.'}{' '}
              {import.meta.env.DEV ? (
                <>
                  Run <code>npm run dev</code> to start both Vite and the connector, or{' '}
                  <code>npm run dev:api</code> for the API alone.
                </>
              ) : (
                <>
                  Start the connector and confirm <code>/api</code> is routed to it. The offline
                  console still works without it.
                </>
              )}
            </p>
          </div>
        </div>
        <div className="card pad-lg" style={{ marginTop: 16 }}>
          <SectionTitle
            kicker="Why it is separate"
            title="The emergency console stays offline."
            sub="The connector reaches identity, endpoint, backup and network APIs. None of those calls carry patient records, and losing the backend must never take the downtime console with it."
          />
          <div className="sys-architecture-grid">
            <div>
              <span>01</span>
              <strong>Static app</strong>
              <p>Patient log, notices and recovery stay in the browser and work with Wi-Fi off.</p>
            </div>
            <div>
              <span>02</span>
              <strong>Connector API</strong>
              <p>Holds sealed credentials, watches provider signals and runs the containment playbook.</p>
            </div>
            <div>
              <span>03</span>
              <strong>Clinic systems</strong>
              <p>Microsoft 365, Google Workspace, endpoint protection, backup, EHR and the local gateway.</p>
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHead
        icon={<Cable size={24} strokeWidth={1.9} />}
        tone="signal"
        kicker="Clinic link · demo tenant"
        title={
          <>
            Your clinic systems.
            <br />
            <span style={{ color: 'var(--muted)' }}>One connection.</span>
          </>
        }
        sub="Beacon reads identity, endpoint, backup, EHR and network inventory. Once armed, it can contain a ransomware event without a click between steps. This tenant is fully simulated."
        actions={
          <>
            <Button variant="ghost" size="sm" icon={Shield} onClick={() => navigate('defense')}>
              Open the shield
            </Button>
            <Button variant="ghost" size="sm" icon={RefreshCw} onClick={() => void refresh()}>
              Refresh
            </Button>
            <Button variant="ghost" size="sm" icon={Lock} onClick={() => void logout()}>
              Sign out
            </Button>
            {connected && (
              <Button
                variant="ghost"
                size="sm"
                icon={Unplug}
                onClick={() => setDisconnectOpen(true)}
              >
                Disconnect
              </Button>
            )}
            <Pill tone="info">
              <Lock size={9} /> vault {state.clinic.vault.sealed}
            </Pill>
          </>
        }
      />

      {error && (
        <div className="banner danger" role="alert" style={{ marginBottom: 16 }}>
          <TriangleAlert size={16} />
          <div>
            <strong>Clinic link error.</strong>
            <p style={{ marginTop: 4 }}>{error}</p>
          </div>
        </div>
      )}

      {!connected ? (
        <>
          <section className="card sys-connect">
            <div className="sys-connect-copy">
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <Pill tone="info">
                  <Cable size={9} /> Demo connector
                </Pill>
                <Pill tone="muted">6 control planes</Pill>
              </div>
              <h2>
                Link the clinic.
                <br />
                <span className="serif">Six systems, one sealed connection.</span>
              </h2>
              <p>
                This connects six simulated systems through the hosted connector. Sealed credentials,
                read-only inventory and a live containment path are real; the clinic itself is
                fictional so nothing outside this machine is touched.
              </p>
              <Button
                variant="primary"
                size="lg"
                icon={Cable}
                loading={pending === 'connect'}
                onClick={() => void handleConnect()}
              >
                Connect demo clinic
              </Button>
              <p className="tiny dim" style={{ marginTop: 10 }}>
                No real credentials. No patient record is sent to the connector.
              </p>
            </div>
            <div className="sys-connect-side">
              <div className="sys-vault-badge">
                <KeyRound size={18} />
              </div>
              <h3>Credentials sealed before use.</h3>
              <p>
                Each connector credential is encrypted with AES-256-GCM. The browser only receives a
                fingerprint and a health state — never a token.
              </p>
              <div className="sys-vault-rows">
                <div>
                  <span>Identity</span>
                  <Check size={12} /> Microsoft 365
                </div>
                <div>
                  <span>Identity</span>
                  <Check size={12} /> Google Workspace
                </div>
                <div>
                  <span>Endpoint</span>
                  <Check size={12} /> Falcon
                </div>
                <div>
                  <span>Recovery</span>
                  <Check size={12} /> Immutable backup
                </div>
                <div>
                  <span>Clinical</span>
                  <Check size={12} /> EHR interfaces
                </div>
                <div>
                  <span>Network</span>
                  <Check size={12} /> Clinic gateway
                </div>
              </div>
            </div>
          </section>
          <div className="sys-architecture card pad-lg" style={{ marginTop: 16 }}>
            <SectionTitle
              kicker="What happens next"
              title="Connect. Arm. Contain."
              sub="Connection is read-only. Arming is a separate, explicit decision. Containment is fully automatic after that."
            />
            <div className="sys-architecture-grid">
              <div>
                <span>01 · Connect</span>
                <strong>Six control planes</strong>
                <p>Seal a credential per system and read the inventory the clinic already has.</p>
              </div>
              <div>
                <span>02 · Arm</span>
                <strong>One authorised decision</strong>
                <p>An admin accepts that actions will run without per-step prompts.</p>
              </div>
              <div>
                <span>03 · Contain</span>
                <strong>No waiting for a click</strong>
                <p>Identity, endpoints, network, backups and EHR interfaces are contained in sequence.</p>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="banner info sys-demo-banner">
            <ShieldCheck size={16} />
            <div>
              <strong>Demo tenant.</strong> The six adapters are simulated and no real clinic system is
              contacted. Live provider apps need their own OAuth registration and credentials before
              this can run against production.
            </div>
          </div>

          <div className="stat-strip">
            <div className="stat-card">
              <div className="sc-top">
                <span>Clinic link</span>
                <Cable size={12} />
              </div>
              <div className="sc-value">
                Online
                <small>v{state.clinic.gateway.version}</small>
              </div>
              <div className="sc-sub">{state.clinic.gateway.host}</div>
            </div>
            <div className="stat-card">
              <div className="sc-top">
                <span>Systems linked</span>
                <ServerCog size={12} />
              </div>
              <div className="sc-value">
                {linked}
                <small>/ {systems.length}</small>
              </div>
              <div className="sc-sub">demo adapters</div>
            </div>
            <div className={armed ? 'stat-card' : 'stat-card'}>
              <div className="sc-top">
                <span>Autopilot</span>
                <Bot size={12} />
              </div>
              <div className="sc-value" style={{ color: armed ? 'var(--mint)' : undefined }}>
                {armed ? 'Armed' : 'Disarmed'}
                {running && <small>running</small>}
              </div>
              <div className="sc-sub">
                {armed ? `by ${autopilot?.armedBy || 'admin'}` : 'no automatic actions'}
              </div>
            </div>
            <div className={lastRun.tone ? 'stat-card danger' : 'stat-card'}>
              <div className="sc-top">
                <span>Last containment</span>
                <Timer size={12} />
              </div>
              <div className="sc-value">{lastRun.value}</div>
              <div className="sc-sub">{lastRun.sub}</div>
            </div>
          </div>

          <SectionTitle              kicker="The connection"
              title="Six connected systems."
            sub="These are the systems a small clinic actually runs. Each link is read-only until autopilot is armed."
            actions={
              <span className="tiny dim">
                <Lock size={9} /> {state.clinic.vault.sealed} sealed credentials
              </span>
            }
          />
          <div className="sys-grid">
            {systems.map((system) => (
              <SystemCard key={system.id} system={system} />
            ))}
          </div>

          <div className="sys-layout">
            <section className="card sys-console">
              <div className="card-head">
                <div>
                  <div className="eyebrow">Automatic containment</div>
                  <h2 className="card-title" style={{ fontSize: 18, marginTop: 5 }}>
                    {incident
                      ? incident.status === 'running'
                        ? 'Containing the signal.'
                        : incident.status === 'contained'
                          ? 'Containment recorded.'
                          : incident.status === 'aborted'
                            ? 'Stopped by the kill switch.'
                            : 'Autopilot could not finish.'
                      : 'Listening on every control plane.'}
                  </h2>
                  <p className="card-sub">
                    {incident
                      ? incident.summary ||
                        'The playbook is running. Every connector action is timestamped below.'
                      : 'No ransomware signal has been observed. When one arrives and autopilot is armed, containment starts without a prompt.'}
                  </p>
                </div>
                {incident && (
                  <Pill
                    tone={
                      incident.status === 'contained'
                        ? 'safe'
                        : incident.status === 'running'
                          ? 'danger'
                          : 'warn'
                    }
                    dot
                    pulse={incident.status === 'running'}
                  >
                    {incident.status === 'contained'
                      ? 'Contained'
                      : incident.status === 'running'
                        ? 'Live'
                        : incident.status === 'aborted'
                          ? 'Stopped'
                          : 'Failed'}
                  </Pill>
                )}
              </div>

              {!incident ? (
                <div className="sys-console-empty">
                  <div className="sys-radar" aria-hidden="true">
                    <Activity size={24} />
                  </div>
                  <h3>Monitoring six systems.</h3>
                  <p>
                    Identity sessions, endpoint health, backup immutability, network egress and EHR
                    interfaces are being watched. A signal here starts containment, not a notification
                    queue.
                  </p>
                  <div className="sys-console-actions">
                    {!armed ? (
                      <Button variant="primary" icon={Power} onClick={() => setArmOpen(true)}>
                        Arm autopilot
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        icon={Play}
                        loading={pending === 'simulate'}
                        onClick={() => void handleSimulate()}
                      >
                        Simulate ransomware
                      </Button>
                    )}
                    {armed && (
                      <Button variant="ghost" icon={X} onClick={() => void handleDisarm()}>
                        Disarm
                      </Button>
                    )}
                  </div>
                  <span className="tiny dim">
                    {armed
                      ? 'Armed means the next matching signal runs the whole playbook.'
                      : 'Armed is required before any automatic action.'}
                  </span>
                </div>
              ) : (
                <div className="card-body" aria-live="polite">
                  {incident.status === 'contained' && (
                    <div className="sys-result-grid">
                      <div>
                        <span>Endpoints isolated</span>
                        <strong>{incident.metrics.endpointsIsolated || 0}</strong>
                      </div>
                      <div>
                        <span>Sessions revoked</span>
                        <strong>{incident.metrics.sessionsRevoked || 0}</strong>
                      </div>
                      <div>
                        <span>Accounts disabled</span>
                        <strong>{incident.metrics.accountsDisabled || 0}</strong>
                      </div>
                      <div>
                        <span>Life-safety holds</span>
                        <strong className="mint">{incident.metrics.lifeSafetyHolds || 0}</strong>
                      </div>
                    </div>
                  )}

                  {incident.findings.length > 0 && (
                    <div className="sys-findings">
                      <div className="sys-subhead">
                        <span>Signals</span>
                        <span>{incident.findings.length} findings</span>
                      </div>
                      {incident.findings.map((finding) => (
                        <div className="sys-finding" key={finding.id}>
                          <span className={finding.severity === 'critical' ? 'sys-sev critical' : 'sys-sev'}>
                            {finding.severity}
                          </span>
                          <div>
                            <strong>{finding.label}</strong>
                            <p>{finding.detail}</p>
                          </div>
                          <span className="sys-finding-system">
                            {SYSTEM_LABELS[finding.system] || finding.system}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="sys-actions">
                    <div className="sys-subhead">
                      <span>Actions</span>
                      <span>
                        {`${incident.actions.length} taken · ${incident.actions.filter((action) => action.safety).length} safety ${incident.actions.filter((action) => action.safety).length === 1 ? 'hold' : 'holds'}`}
                      </span>
                    </div>
                    {incident.actions.length === 0 && (
                      <p className="small muted" style={{ padding: '12px 0' }}>
                        Building the containment plan…
                      </p>
                    )}
                    {incident.actions.map((action) => (
                      <div
                        className={
                          action.result === 'skipped'
                            ? 'sys-action skipped'
                            : action.result === 'failed'
                              ? 'sys-action failed'
                              : 'sys-action'
                        }
                        key={action.id}
                      >
                        <span className="sys-action-time">{formatTime(action.at)}</span>
                        <span className="sys-action-mark" aria-hidden="true">
                          {action.result === 'done' ? (
                            <Check size={10} strokeWidth={3} />
                          ) : action.result === 'skipped' ? (
                            <TriangleAlert size={10} />
                          ) : (
                            <X size={10} />
                          )}
                        </span>
                        <div className="sys-action-copy">
                          <div>
                            <strong>{action.action}</strong>
                            <span className="sys-action-target">{action.target}</span>
                          </div>
                          <p>{action.detail}</p>
                          <div className="sys-action-meta">
                            <span>{SYSTEM_LABELS[action.system] || action.system}</span>
                            {action.safety && <span className="tag safe">life-safety hold</span>}
                            {!action.reversible && <span className="tag">not reversible</span>}
                            {action.result === 'done' && <span>automatic</span>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="sys-console-foot">
                    {incident.status === 'running' ? (
                      <Button variant="danger" icon={X} onClick={() => void handleDisarm()}>
                        Kill switch
                      </Button>
                    ) : armed ? (
                      <Button
                        variant="secondary"
                        icon={RotateCcw}
                        loading={pending === 'simulate'}
                        onClick={() => void handleSimulate()}
                      >
                        Simulate again
                      </Button>
                    ) : (
                      <Button variant="secondary" icon={Power} onClick={() => setArmOpen(true)}>
                        Re-arm autopilot
                      </Button>
                    )}
                    <Button variant="ghost" icon={RotateCcw} onClick={() => void handleReset()}>
                      Reset demo
                    </Button>
                    <span className="tiny dim">
                      {incident.finishedAt
                        ? `Finished ${formatDateTime(incident.finishedAt)} · demo tenant`
                        : 'Autopilot is acting now · demo tenant'}
                    </span>
                  </div>
                </div>
              )}
            </section>

            <div className="stack-lg">
              <section className={armed ? 'card pad sys-autopilot armed' : 'card pad sys-autopilot'}>
                <div className="sys-ap-head">
                  <span className="sys-ap-icon">
                    <Bot size={18} />
                  </span>
                  <div>
                    <div className="eyebrow">Automatic containment</div>
                    <h2>Autopilot</h2>
                  </div>
                  <Pill tone={armed ? 'safe' : 'muted'} dot pulse={armed && running}>
                    {armed ? (running ? 'Acting' : 'Armed') : 'Disarmed'}
                  </Pill>
                </div>
                <p className="sys-ap-copy">
                  {armed
                    ? 'The next matching ransomware signal runs the entire playbook without asking between steps. Disarming stops the next action immediately.'
                    : 'Disarmed. Beacon can read every system, but it will not revoke a session, isolate a host or touch a backup.'}
                </p>
                <div className="sys-ap-actions">
                  {!armed ? (
                    <Button variant="primary" block icon={Power} onClick={() => setArmOpen(true)}>
                      Arm autopilot
                    </Button>
                  ) : (
                    <>
                      <Button
                        variant="primary"
                        block
                        icon={running ? X : Play}
                        loading={pending === 'simulate'}
                        onClick={() => (running ? void handleDisarm() : void handleSimulate())}
                      >
                        {running ? 'Kill switch' : 'Simulate ransomware'}
                      </Button>
                      <Button variant="ghost" block icon={X} onClick={() => void handleDisarm()}>
                        Disarm
                      </Button>
                    </>
                  )}
                </div>
                <div className="sys-ap-meta">
                  <div>
                    <span>Armed by</span>
                    <strong>{autopilot?.armedBy || '—'}</strong>
                  </div>
                  <div>
                    <span>Last run</span>
                    <strong>{formatDateTime(autopilot?.lastRun || null)}</strong>
                  </div>
                </div>
                <p className="tiny dim sys-ap-note">
                  <ShieldCheck size={10} /> Life-safety devices are excluded from every automatic
                  action.
                </p>
              </section>

              <section className="card sys-feed">
                <div className="card-head">
                  <div>
                    <div className="eyebrow">Signal feed</div>
                    <h2 className="card-title" style={{ marginTop: 4 }}>
                      What the clinic sees
                    </h2>
                  </div>
                  <Pill tone={running ? 'danger' : 'muted'} dot pulse={running}>
                    {running ? 'Live' : 'Idle'}
                  </Pill>
                </div>
                <div className="card-body" aria-live="polite">
                  {feed.length === 0 ? (
                    <p className="small muted">No activity yet.</p>
                  ) : (
                    <div className="sys-feed-list">
                      {feed.slice(0, 10).map((item) => (
                        <div className={`sys-feed-item ${item.level}`} key={item.id}>
                          <span className="sys-feed-time">{formatTime(item.at)}</span>
                          <span className="sys-feed-dot" aria-hidden="true" />
                          <div>
                            <div className="sys-feed-msg">
                              <span>{SYSTEM_LABELS[item.system] || item.system}</span>
                              {item.message}
                            </div>
                            {item.detail && <p>{item.detail}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="sys-feed-foot">
                  <span>
                    <Lock size={9} /> credentials never reach this page
                  </span>
                  <span>{feed.length} events</span>
                </div>
              </section>

              <section className="card pad sys-safety">
                <div className="eyebrow">Hard limits</div>
                <h3>What autopilot will never do.</h3>
                <div className="sys-safety-list">
                  {incident?.safeguards?.length
                    ? incident.safeguards.map((item) => (
                        <div key={item.label}>
                          <ShieldCheck size={12} />
                          <span>
                            <strong>{item.label}</strong>
                            <p>{item.detail}</p>
                          </span>
                        </div>
                      ))
                    : [
                        'Isolate a pump, monitor, MRI or the 911 line.',
                        'Wipe a disk or restore over a live clinical system.',
                        'Act while disarmed or continue after the kill switch.',
                        'Expose a connector credential to the browser.',
                      ].map((item) => (
                        <div key={item}>
                          <ShieldCheck size={12} />
                          <span>{item}</span>
                        </div>
                      ))}
                </div>
              </section>
            </div>
          </div>

          <section className="card pad sys-cta">
            <div>
              <div className="eyebrow">The handoff</div>
              <h3>Containment is not recovery.</h3>
              <p>
                Autopilot leaves the evidence intact and never restores production data. Take the
                contained incident into the manual console to verify the backup, document the
                decision and start the notification clock.
              </p>
            </div>
            <Button
              variant="secondary"
              icon={ArrowRight}
              onClick={handleHandoff}
              disabled={incident?.status !== 'contained'}
            >
              Continue in Command
            </Button>
          </section>
        </>
      )}

      <Modal
        open={armOpen}
        onClose={() => setArmOpen(false)}
        kicker="Automatic containment"
        title="Arm autopilot?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setArmOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={Power}
              disabled={!ackAction || !ackSafety || !operator.trim()}
              loading={pending === 'arm'}
              onClick={() => void handleArm()}
            >
              Arm autopilot
            </Button>
          </>
        }
      >
        <p className="small ink-2" style={{ lineHeight: 1.65 }}>
          Once armed, Beacon will run the full containment playbook without asking between steps:
          revoke sessions, disable accounts, isolate endpoints, block egress, lock a backup snapshot
          and switch EHR interfaces to downtime.
        </p>
        <div className="banner warn" style={{ marginTop: 14 }}>
          <TriangleAlert size={15} />
          <div>
            <strong>This connection is a demo tenant.</strong> Every action is simulated. Do not arm a
            live tenant until its connector credentials, provider apps and clinical safety review are
            complete.
          </div>
        </div>
        <div className="stack-sm" style={{ marginTop: 16 }}>
          <CheckRow
            checked={ackAction}
            onChange={() => setAckAction((value) => !value)}
            title="It will act without per-action prompts."
            detail="Disarming is the only intervention between steps. The kill switch stops the next action, not the ones already taken."
          />
          <CheckRow
            checked={ackSafety}
            onChange={() => setAckSafety((value) => !value)}
            title="I verified the life-safety exclusions."
            detail="Pumps, monitors, MRI, the 911 line and clinical VLAN 40 are outside every automatic action."
          />
        </div>
        <Field
          label="Authorising operator"
          hint="Recorded in the event feed and on every action."
          className="field"
        >
          <input
            value={operator}
            onChange={(event) => setOperator(event.target.value)}
            maxLength={80}
            placeholder="Name and role"
          />
        </Field>
      </Modal>

      <Modal
        open={disconnectOpen}
        onClose={() => setDisconnectOpen(false)}
        kicker="Clinic link"
        title="Disconnect the demo clinic?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDisconnectOpen(false)}>
              Keep connected
            </Button>
            <Button
              variant="danger"
              icon={Unplug}
              disabled={disconnectText !== 'DISCONNECT'}
              loading={pending === 'disconnect'}
              onClick={() => void handleDisconnect()}
            >
              Disconnect
            </Button>
          </>
        }
      >
        <p className="small ink-2" style={{ lineHeight: 1.65 }}>
          This stops the connector, deletes the six sealed demo credentials and clears the containment
          run. The offline patient log, notices and recovery record are not touched.
        </p>
        <Field label="Type DISCONNECT to confirm">
          <input
            value={disconnectText}
            onChange={(event) => setDisconnectText(event.target.value.toUpperCase())}
            placeholder="DISCONNECT"
            autoComplete="off"
            translate="no"
          />
        </Field>
      </Modal>
    </>
  );
}
