import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Cable,
  Check,
  Lock,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldCheck,
  Siren,
  TriangleAlert,
  X,
  Zap,
} from 'lucide-react';
import type { RouteName } from '../lib/types';
import { useClinic, type DefenseRing, type DefenseRun } from '../lib/clinic';
import { useStore } from '../lib/store';
import { ConnectorLogin } from '../components/ConnectorLogin';
import { Button, Modal, PageHead, Pill, SectionTitle } from '../components/ui';
import { formatDateTime, formatTime } from '../lib/utils';

const RING_TONE: Record<DefenseRing['state'], 'safe' | 'warn' | 'danger' | 'info'> = {
  holding: 'safe',
  pressured: 'warn',
  breached: 'danger',
  sealed: 'info',
};

const RING_LABEL: Record<DefenseRing['state'], string> = {
  holding: 'Holding',
  pressured: 'Pressured',
  breached: 'Breached',
  sealed: 'Sealed',
};

const POSTURE_LABEL: Record<string, string> = {
  watch: 'Watch',
  engaged: 'Engaged',
  breached: 'Breached',
  sanctuary: 'Sanctuary',
  restored: 'Restored',
};

const RESULT_LABEL: Record<string, string> = {
  blocked: 'blocked',
  held: 'held for a human',
  sealed: 'sealed',
  restored: 'restored',
  breached: 'breached',
};

const RING_RADII = [176, 144, 112, 80, 48];

const RING_COLORS: Record<string, string> = {
  perimeter: 'var(--ring-perimeter, #4c9dff)',
  identity: 'var(--ring-identity, #a78bfa)',
  endpoint: 'var(--ring-endpoint, #ff6b7a)',
  vault: 'var(--ring-vault, #34d9b0)',
  clinical: 'var(--ring-clinical, #f2b44c)',
};

const RING_SHORT: Record<string, string> = {
  perimeter: 'Perimeter',
  identity: 'Identity',
  endpoint: 'Endpoint',
  vault: 'Data',
  clinical: 'Clinical',
};

const DEF_TICKS = Array.from({ length: 72 }, (_, index) => {
  const angle = (index * 5 * Math.PI) / 180;
  const inner = index % 6 === 0 ? 179 : 182;
  return {
    x1: 190 + Math.cos(angle) * inner,
    y1: 190 + Math.sin(angle) * inner,
    x2: 190 + Math.cos(angle) * 186,
    y2: 190 + Math.sin(angle) * 186,
    major: index % 6 === 0,
  };
});

const HOSTILES = [9, 33, 58, 87, 119, 151, 177, 206, 232, 261, 288, 314, 339, 354];

function ShieldDiagram({
  rings,
  activeRing,
  running,
}: {
  rings: DefenseRing[];
  activeRing: string | null | undefined;
  running: boolean;
}) {
  const activeIndex = rings.findIndex((ring) => ring.id === activeRing);
  return (
    <div className={running ? 'def-visual running' : 'def-visual'}>
      <svg
        viewBox="0 0 380 380"
        className="def-svg"
        role="img"
        aria-label={`Five defensive rings: ${rings.map((ring) => `${ring.name} ${ring.state}`).join(', ')}`}
      >
        <g className="def-ticks" aria-hidden="true">
          {DEF_TICKS.map((tick, index) => (
            <line
              key={index}
              x1={tick.x1}
              y1={tick.y1}
              x2={tick.x2}
              y2={tick.y2}
              className={tick.major ? 'def-tick major' : 'def-tick'}
            />
          ))}
        </g>
        <g className="def-scan" aria-hidden="true">
          <line x1="190" y1="190" x2="190" y2="8" />
        </g>
        {RING_RADII.map((radius, index) => {
          const ring = rings[index];
          return (
            <circle
              key={radius}
              cx="190"
              cy="190"
              r={radius}
              className={`def-orbit ${ring?.state || 'holding'} ${activeRing === ring?.id ? 'active' : ''}`}
              style={ring ? { stroke: RING_COLORS[ring.id] } : undefined}
            />
          );
        })}
        {activeIndex >= 0 && (
          <circle
            cx="190"
            cy="190"
            r={RING_RADII[activeIndex]}
            className="def-orbit-pulse"
            style={{ stroke: RING_COLORS[rings[activeIndex].id] }}
          />
        )}
        <g className="def-hostiles" aria-hidden="true">
          {HOSTILES.map((angle, index) => {
            const rad = (angle * Math.PI) / 180;
            return (
              <circle
                key={angle}
                cx={190 + Math.cos(rad) * 184}
                cy={190 + Math.sin(rad) * 184}
                r={index % 3 === 0 ? 2.6 : 1.8}
                className="def-hostile"
                style={{ animationDelay: `${index * 0.21}s` }}
              />
            );
          })}
        </g>
      </svg>
      <div className="def-core">
        <ShieldCheck size={17} />
        <strong>CLINIC</strong>
        <span>VLAN 40</span>
      </div>
    </div>
  );
}

function runLabel(run: DefenseRun | null): string {
  if (!run) return 'Shield ready';
  if (run.status === 'running') return 'Defending';
  if (run.status === 'repelled') return 'Repelled';
  if (run.status === 'restored') return 'Restored';
  if (run.status === 'aborted') return 'Stopped';
  return 'Failed';
}

export function Defense({ navigate }: { navigate: (route: RouteName) => void }) {
  const { state, auth, loading, error, pending, refresh, login, logout, connect, setShield, defenseDrill, stopDefense, reset } =
    useClinic();
  const { pushToast } = useStore();
  const [bypassOpen, setBypassOpen] = useState(false);

  const connected = Boolean(state?.clinic.connected);
  const defense = state?.defense;
  const run = defense?.run || null;
  const running = run?.status === 'running';
  const shieldUp = defense?.shield === 'raised';
  const sanctuary = defense?.sanctuary;
  const activeRing = running ? run?.actions[run.actions.length - 1]?.ring : null;

  const title = running
    ? run?.kind === 'bypass'
      ? 'The inner circle is rebuilding the clinic.'
      : 'The rings are holding.'
    : run?.status === 'restored'
      ? 'The clinic is whole again.'
      : run?.status === 'repelled'
        ? 'The line held.'
        : 'The clinic is not undefended.';

  const heroTitle = running
    ? run?.kind === 'bypass'
      ? 'The inner circle has the clinic.'
      : 'The rings are taking the hit.'
    : run?.status === 'restored'
      ? 'Clean ground. Care online.'
      : run?.status === 'repelled'
        ? 'Nothing got through.'
        : !shieldUp
          ? 'The wall is down.'
          : 'Five rings. One clinic.';

  const heroCopy = running
    ? 'Every ring is acting without a prompt. The actions below are the record: blocked traffic, revoked sessions, sealed backups and, if needed, a restore from the verified snapshot.'
    : run?.status === 'restored'
      ? 'The compromised host is gone, the credentials are new, and the clinic is running from a snapshot verified before cutover. Care never left the building.'
      : run?.status === 'repelled'
        ? 'The outer rings absorbed the attack and the inner rings never had to open. The shield is still raised and the clinic never stopped treating patients.'
        : !shieldUp
          ? 'The rings still watch and log, but nothing acts. Raise the shield to put all five back on the wall.'
          : 'The outer rings absorb the noise. The inner rings assume they will fail. If one does, the inner circle seals the clinic and rebuilds it from a verified snapshot.';

  const sub = connected
    ? 'Five rings watch the clinic continuously. They block what they can. If something gets through, the inner circle seals the clinic, restores the last verified snapshot and reimages the compromised host — while clinical VLAN 40 and the 911 line stay online.'
    : 'Connect the clinic to raise the shield. Five rings then watch identity, endpoints, email, backups and the clinical network — and act without waiting for a person to read a vendor alert.';

  async function handleConnect() {
    try {
      await connect();
      pushToast('Demo clinic connected. Shield raised across five rings.', 'ok');
    } catch {
      /* the hook exposes the error */
    }
  }

  async function handleShield() {
    try {
      await setShield(!shieldUp);
      pushToast(shieldUp ? 'Shield lowered. The rings observe only.' : 'Shield raised. The rings act automatically.', shieldUp ? 'warn' : 'ok');
    } catch {
      /* the hook exposes the error */
    }
  }

  async function startDrill(mode: 'assault' | 'bypass') {
    try {
      await defenseDrill(mode);
      setBypassOpen(false);
      pushToast(
        mode === 'bypass'
          ? 'Bypass drill running. The clinic will be sealed and restored.'
          : 'Assault drill running. All five rings are engaging.',
        'warn',
      );
    } catch {
      /* the hook exposes the error */
    }
  }

  async function handleStop() {
    try {
      await stopDefense();
      pushToast('Defence run stopped. The shield remains raised.', 'ok');
    } catch {
      /* the hook exposes the error */
    }
  }

  async function handleReset() {
    try {
      await reset();
      pushToast('Demo reset. The clinic is connected and the shield is raised.', 'ok');
    } catch {
      /* the hook exposes the error */
    }
  }

  if (auth === 'checking') {
    return (
      <>
        <PageHead
        icon={<Shield size={24} strokeWidth={1.9} />}
        tone="signal"
          kicker="Active defense"
          title="Checking the shield."
          sub="Beacon is reading the clinic connector and the state of all five rings."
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
        icon={<Shield size={24} strokeWidth={1.9} />}
        tone="signal"
        kicker="Active defense"
        title="Connect to the shield."
        sub="The defense engine sits behind the same admin passcode as the clinic connector."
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
        icon={<Shield size={24} strokeWidth={1.9} />}
        tone="signal"
          kicker="Active defense"
          title="Checking the shield."
          sub="Beacon is reading the clinic connector and the state of all five rings."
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
        icon={<Shield size={24} strokeWidth={1.9} />}
        tone="signal"
          kicker="Active defense"
          title="The shield needs the connector."
          sub="The defense engine runs beside the clinic link, not in the browser. The offline console still works without it."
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
            <p style={{ marginTop: 5 }}>{error || 'The connector did not answer.'}</p>
          </div>
        </div>
      </>
    );
  }

  if (!connected) {
    return (
      <>
        <PageHead
        icon={<Shield size={24} strokeWidth={1.9} />}
        tone="signal"
          kicker="Active defense · demo tenant"
          title={
            <>
              The clinic is not
              <br />
              <span style={{ color: 'var(--muted)' }}>undefended.</span>
            </>
          }
          sub="Connect the simulated clinic to bring the shield online. Five rings will watch the control planes, block hostile traffic and seal the backups. A bypass test proves the inner circle can rebuild the clinic from a verified snapshot."
          actions={
            <Button variant="primary" icon={Cable} loading={pending === 'connect'} onClick={() => void handleConnect()}>
              Connect demo clinic
            </Button>
          }
        />

        {error && (
          <div className="banner danger" style={{ marginBottom: 16 }}>
            <TriangleAlert size={16} />
            <div>{error}</div>
          </div>
        )}

        <section className="card pad-lg def-brief">
          <div className="eyebrow">What comes online</div>
          <h2>The shield has five rings.</h2>
          <p>
            Each ring owns one way into the clinic. They share a single decision: anything that is not
            a patient-care path can be cut. VLAN 40, pumps, monitors and the 911 line are never cut
            automatically.
          </p>
          <div className="def-intro-grid">
            {[
              ['01', 'Perimeter', 'Email, DNS and egress. Phishing and command-and-control die here.'],
              ['02', 'Identity', 'Stolen sessions are challenged and revoked before they become access.'],
              ['03', 'Endpoint', 'Encryptors are killed, hosts are quarantined and memory is preserved.'],
              ['04', 'Data', 'The immutable vault is sealed on a credential outside the domain.'],
              ['05', 'Clinical', 'The EHR drops to a downtime bridge. Care paths stay up.'],
            ].map(([number, name, detail]) => (
              <div key={number} className="def-intro-item">
                <span>{number}</span>
                <strong>{name}</strong>
                <p>{detail}</p>
              </div>
            ))}
          </div>
          <div className="def-intro-foot">
            <Button variant="primary" icon={Cable} loading={pending === 'connect'} onClick={() => void handleConnect()}>
              Connect and raise the shield
            </Button>
            <Button variant="ghost" icon={ArrowRight} onClick={() => navigate('clinic')}>
              Clinic link setup
            </Button>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <PageHead
        icon={<Shield size={24} strokeWidth={1.9} />}
        tone="signal"
        kicker="Active defense · demo tenant"
        title={title}
        sub={sub}
        actions={
          <>
            <Button variant="ghost" size="sm" icon={RefreshCw} onClick={() => void refresh()}>
              Refresh
            </Button>
            <Button variant="ghost" size="sm" icon={Lock} onClick={() => void logout()}>
              Sign out
            </Button>
            {running ? (
              <Button variant="danger" icon={X} onClick={() => void handleStop()}>
                Stop run
              </Button>
            ) : (
              <Button
                variant={shieldUp ? 'ghost' : 'primary'}
                icon={Shield}
                loading={pending === 'shield'}
                onClick={() => void handleShield()}
              >
                {shieldUp ? 'Lower shield' : 'Raise shield'}
              </Button>
            )}
            {shieldUp && !running && (
              <Button variant="primary" icon={Zap} onClick={() => void startDrill('assault')} loading={pending === 'defense'}>
                Run assault drill
              </Button>
            )}
          </>
        }
      />

      {error && (
        <div className="banner danger" role="alert" style={{ marginBottom: 16 }}>
          <TriangleAlert size={16} />
          <div>{error}</div>
        </div>
      )}

      {!shieldUp && (
        <div className="banner warn" style={{ marginBottom: 18 }}>
          <Shield size={16} />
          <div>
            <span className="banner-title">The shield is down.</span>
            Every ring is still watching, but none will act. Autopilot is a separate switch and is
            unaffected. Raise the shield to resume automatic defence.
          </div>
        </div>
      )}

      {run?.status === 'restored' && (
        <div className="banner safe" style={{ marginBottom: 18 }}>
          <ShieldCheck size={16} />
          <div>
            <span className="banner-title">Restored from a verified snapshot.</span>
            Snapshot {sanctuary?.restorePoint} was mounted into a clean enclave and every clinical
            interface was validated before cutover. Care paths never went offline.
          </div>
        </div>
      )}

      <section className={running ? 'def-hero running' : 'def-hero'}>
        <div
          className={
            run?.status === 'restored'
              ? 'def-stage restored'
              : running
                ? 'def-stage engaged'
                : 'def-stage'
          }
        >
          <ShieldDiagram rings={defense?.rings || []} activeRing={activeRing} running={running} />
          <div className="def-stage-caption">
            <span>
              <i className={running ? 'def-live-dot on' : 'def-live-dot'} />
              {running ? 'Engaged' : shieldUp ? 'Watching' : 'Observe only'}
            </span>
            <span>
              {(() => {
                const pressed = defense?.rings.filter((ring) => ring.state !== 'holding').length || 0;
                if (pressed > 0) return `${pressed} ${pressed === 1 ? 'ring' : 'rings'} under pressure`;
                return 'All five holding';
              })()}
            </span>
          </div>
        </div>
        <div className="def-hero-copy">
          <div className="row-between" style={{ gap: 10 }}>
            <div className="eyebrow">Shield array · five rings</div>
            <Pill tone={shieldUp ? 'safe' : 'warn'} dot pulse={running}>
              {shieldUp ? (running ? 'Engaged' : 'Shield raised') : 'Shield lowered'}
            </Pill>
          </div>
          <h2>{heroTitle}</h2>
          <p>{heroCopy}</p>
          <div className="def-hero-stats">
            <div>
              <span>Shield</span>
              <strong style={{ color: shieldUp ? 'var(--mint)' : 'var(--danger)' }}>
                {shieldUp ? 'Raised' : 'Lowered'}
              </strong>
              <small>{postureText(defense?.posture)} across five rings</small>
            </div>
            <div>
              <span>Hostile actions blocked</span>
              <strong>{(defense?.stats.blocked || 0).toLocaleString()}</strong>
              <small>
                {`${defense?.stats.wavesRepelled || 0} assault${defense?.stats.wavesRepelled === 1 ? '' : 's'} repelled`}
              </small>
            </div>
            <div>
              <span>Run</span>
              <strong>{runLabel(run)}</strong>
              <small>
                {running ? 'in flight now' : run?.finishedAt ? formatDateTime(run.finishedAt) : 'no run yet'}
              </small>
            </div>
            <div>
              <span>Sanctuary</span>
              <strong>{sanctuary?.status === 'verified' ? 'Verified' : 'Ready'}</strong>
              <small>
                {sanctuary?.restorePoint} · {sanctuary?.rpoMinutes} min RPO
              </small>
            </div>
          </div>
          <div className="def-legend">
            {(defense?.rings || []).map((ring) => (
              <div key={ring.id} className={ring.state}>
                <i style={{ background: RING_COLORS[ring.id] }} />
                <span>{RING_SHORT[ring.id] || ring.name}</span>
                <em>{RING_LABEL[ring.state]}</em>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="split">
        <div className="stack-lg">
          <section className="card pad-lg">
            <SectionTitle
              kicker="The defence"
              title="What each ring is doing"
              sub="Each ring is independent. They escalate in order, but any ring can act alone. A held ring is a decision, not a failure."
              actions={
                <Pill tone={shieldUp ? 'safe' : 'warn'} dot pulse={running}>
                  {shieldUp ? (running ? 'Engaged' : 'Watching') : 'Observe only'}
                </Pill>
              }
            />
            <div className="def-rings">
              {(defense?.rings || []).map((ring, index) => (
                <div
                  className={`def-ring ${ring.state} ${activeRing === ring.id ? 'active' : ''}`}
                  key={ring.id}
                >
                  <span className="def-ring-index" style={{ color: RING_COLORS[ring.id] }}>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="def-ring-copy">
                    <div className="def-ring-title">
                      <strong>{ring.name}</strong>
                      <span>{ring.detail}</span>
                    </div>
                    <p>{ring.lastAction}</p>
                  </div>
                  <div className="def-ring-side">
                    <Pill tone={RING_TONE[ring.state]} dot={ring.state !== 'holding'}>
                      {RING_LABEL[ring.state]}
                    </Pill>
                    <span className="def-ring-count">
                      {`${ring.blocked} blocked${ring.lastAt ? ` · ${formatTime(ring.lastAt)}` : ''}`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <p className="tiny dim" style={{ marginTop: 12, lineHeight: 1.6 }}>
              Blocked counts are simulated actions taken by this demo tenant. No real clinic system is
              contacted. Life-safety holds are recorded separately and never counted as containment.
            </p>
          </section>

          <section className="card pad-lg" id="inner-circle">
            <div className="def-inner-head">
              <div>
                <div className="eyebrow">The inner circle</div>
                <h2>If a ring fails, the clinic is rebuilt.</h2>
                <p>
                  The inner circle has one job: take the clinic away from the attacker. It freezes
                  writes, verifies the last clean snapshot, restores it into a clean enclave, reimages
                  the compromised host and re-keys every credential before care returns.
                </p>
              </div>
              <Pill tone={run?.status === 'restored' ? 'safe' : run?.kind === 'bypass' && running ? 'danger' : 'muted'} dot={running}>
                {run?.kind === 'bypass' ? (running ? 'Sanctuary active' : run.status === 'restored' ? 'Restored' : 'Sanctuary') : 'Standing by'}
              </Pill>
            </div>

            <div className="def-sanctuary-grid">
              <div>
                <span>Restore point</span>
                <strong>{sanctuary?.restorePoint}</strong>
                <small>{formatDateTime(sanctuary?.restorePointAt)} · immutable</small>
              </div>
              <div>
                <span>Coverage</span>
                <strong>{sanctuary?.coverage.length || 0} systems</strong>
                <small>{sanctuary?.coverage.slice(0, 4).join(' · ')}</small>
              </div>
              <div>
                <span>Records at risk</span>
                <strong>{sanctuary?.rpoMinutes} min</strong>
                <small>recovery point objective</small>
              </div>
              <div>
                <span>Last verified</span>
                <strong>{sanctuary?.verifiedAt ? 'Clean' : 'Unverified'}</strong>
                <small>{formatDateTime(sanctuary?.verifiedAt)}</small>
              </div>
            </div>

            {run?.kind === 'bypass' ? (
              <>
                <div className="def-steps" aria-live="polite">
                  {run.steps.map((step, index) => (
                    <div className={`def-step ${step.status}`} key={step.id}>
                      <span className="def-step-mark">
                        {step.status === 'done' ? (
                          <Check size={11} strokeWidth={3} />
                        ) : step.status === 'active' ? (
                          <Activity size={12} />
                        ) : (
                          String(index + 1).padStart(2, '0')
                        )}
                      </span>
                      <span>{step.label}</span>
                    </div>
                  ))}
                </div>
                {run.status === 'restored' && <RecoveryReport run={run} />}
                {run.status === 'running' && (
                  <p className="tiny dim" style={{ marginTop: 10 }}>
                    The inner circle is working. Clinical VLAN 40, pumps, monitors and the 911 line are
                    held online throughout.
                  </p>
                )}
              </>
            ) : (
              <div className="def-inner-idle">
                <ShieldCheck size={15} />
                <p>
                  The inner circle is idle. Run a bypass drill to let one loader through and watch it
                  seal the clinic, restore {sanctuary?.restorePoint} and return the clinic to service.
                </p>
                <Button variant="danger" size="sm" icon={Siren} onClick={() => setBypassOpen(true)}>
                  Test a bypass
                </Button>
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <div className="eyebrow">Defence log</div>
                <h2 className="card-title" style={{ fontSize: 18, marginTop: 5 }}>
                  What the rings did
                </h2>
                <p className="card-sub">
                  Every automatic action is timestamped. A stopped run leaves the actions already taken
                  in place.
                </p>
              </div>
              <Pill tone="muted">{run?.actions.length || 0} actions</Pill>
            </div>
            <div className="card-body">
              {!run?.actions.length ? (
                <div className="def-log-empty">
                  <Shield size={22} />
                  <h3>No defense actions yet.</h3>
                  <p>
                    The rings are watching. Run an assault drill to see them block, revoke, isolate and
                    seal in sequence.
                  </p>
                  <Button variant="secondary" size="sm" icon={Zap} onClick={() => void startDrill('assault')}>
                    Run assault drill
                  </Button>
                </div>
              ) : (
                <div className="def-log">
                  {run.actions.map((action) => (
                    <div className={`def-action ${action.result}`} key={action.id}>
                      <span className="def-action-time">{formatTime(action.at)}</span>
                      <div>
                        <div className="def-action-title">
                          <strong>{action.action}</strong>
                          <span className="def-action-ring">{action.ringName}</span>
                        </div>
                        <p>{action.detail}</p>
                        <span className={`def-action-result ${action.result}`}>{RESULT_LABEL[action.result]}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {run && (
              <div className="sys-console-foot">
                {running ? (
                  <Button variant="danger" icon={X} onClick={() => void handleStop()}>
                    Stop the run
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    icon={Zap}
                    disabled={!shieldUp}
                    onClick={() => void startDrill('assault')}
                  >
                    Run again
                  </Button>
                )}
                <Button variant="ghost" icon={RotateCcw} onClick={() => void handleReset()}>
                  Reset demo
                </Button>
                <span className="tiny dim">{run.summary}</span>
              </div>
            )}
          </section>
        </div>

        <aside className="stack-lg sticky-side">
          <section className={shieldUp ? 'card pad def-shield up' : 'card pad def-shield down'}>
            <span className="def-shield-mark">
              <Shield size={22} />
            </span>
            <div className="eyebrow">The shield</div>
            <h2>{shieldUp ? 'Raised.' : 'Lowered.'}</h2>
            <p>
              {shieldUp
                ? 'All five rings act automatically. Blocked traffic, revoked sessions and sealed backups are recorded below.'
                : 'The rings still watch and log, but nothing acts. Raise the shield to put them back on the wall.'}
            </p>
            <Button
              variant={shieldUp ? 'ghost' : 'primary'}
              block
              icon={Shield}
              loading={pending === 'shield'}
              onClick={() => void handleShield()}
            >
              {shieldUp ? 'Lower shield' : 'Raise shield'}
            </Button>
            <div className="def-shield-meta">
              <div>
                <span>Autopilot</span>
                <strong>{state.autopilot.armed ? 'Armed' : 'Disarmed'}</strong>
              </div>
              <div>
                <span>Last attack</span>
                <strong>{formatDateTime(defense?.stats.lastAttackAt)}</strong>
              </div>
            </div>
            <button type="button" className="def-link" onClick={() => navigate('clinic')}>
              Manage the clinic connection <ArrowRight size={12} />
            </button>
          </section>

          <section className="card pad">
            <div className="eyebrow">Prove it</div>
            <h3 className="def-aside-title">Two drills, two outcomes.</h3>
            <p className="small muted" style={{ lineHeight: 1.6 }}>
              The assault drill throws a coordinated attack at all five rings. The bypass drill lets one
              loader through so you can watch the inner circle rebuild the clinic.
            </p>
            <div className="stack-sm" style={{ marginTop: 14 }}>
              <Button
                variant="secondary"
                block
                icon={Zap}
                disabled={!shieldUp || running}
                loading={pending === 'defense'}
                onClick={() => void startDrill('assault')}
              >
                Run assault drill
              </Button>
              <Button
                variant="danger"
                block
                icon={Siren}
                disabled={!shieldUp || running}
                onClick={() => setBypassOpen(true)}
              >
                Test a bypass
              </Button>
            </div>
            <p className="tiny dim" style={{ marginTop: 12, lineHeight: 1.55 }}>
              Both drills are simulated. No real clinic system is contacted, isolated or restored.
            </p>
          </section>

          <section className="card pad">
            <div className="eyebrow">Rules of engagement</div>
            <ul className="mini-list" style={{ marginTop: 10 }}>
              <li className="mini-row"><Check size={10} /> Clinical VLAN 40 and the 911 line are never cut</li>
              <li className="mini-row"><Check size={10} /> Pumps and monitors are held for a human</li>
              <li className="mini-row"><Check size={10} /> Containment never wipes a disk</li>
              <li className="mini-row"><Check size={10} /> Recovery uses a verified snapshot only</li>
              <li className="mini-row"><Check size={10} /> The compromised host is reimaged after evidence</li>
              <li className="mini-row"><Check size={10} /> Every action is timestamped and attributable</li>
            </ul>
          </section>

          <div className="banner">
            <Lock size={15} />
            <div>
              <span className="banner-title">Demo tenant</span>
              Five simulated adapters. The defence engine, state machine and restore sequence are real;
              the clinic is fictional. Live tenants need provider app registrations and a clinical safety
              review before the shield is raised.
            </div>
          </div>
        </aside>
      </div>

      <Modal
        open={bypassOpen}
        onClose={() => setBypassOpen(false)}
        kicker="Bypass drill"
        title="Let one through?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setBypassOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={Siren}
              loading={pending === 'defense'}
              onClick={() => void startDrill('bypass')}
            >
              Run bypass drill
            </Button>
          </>
        }
      >
        <p className="small ink-2" style={{ lineHeight: 1.65 }}>
          This deliberately lets a loader past the endpoint ring. The inner circle will seal the clinic,
          switch the EHR to a downtime bridge, verify and restore {sanctuary?.restorePoint}, reimage the
          compromised host and re-key every credential.
        </p>
        <div className="banner warn" style={{ marginTop: 14 }}>
          <TriangleAlert size={15} />
          <div>
            <strong>This is simulated.</strong> No real endpoint is reimaged and no patient record is
            touched. Clinical VLAN 40 and the 911 line stay online for the whole run.
          </div>
        </div>
      </Modal>
    </>
  );
}

function postureText(posture?: string): string {
  if (posture === 'engaged') return 'engaged';
  if (posture === 'breached') return 'breached';
  if (posture === 'sanctuary') return 'sanctuary';
  if (posture === 'restored') return 'restored';
  return 'watching';
}

function RecoveryReport({ run }: { run: DefenseRun }) {
  return (
    <div className="def-recovery">
      <div className="def-recovery-head">
        <span className="def-recovery-mark">
          <ShieldCheck size={15} />
        </span>
        <div>
          <strong>The clinic is back.</strong>
          <p>
            Snapshot restored into a clean enclave, one host reimaged, every credential re-keyed, and
            every clinical interface validated before cutover.
          </p>
        </div>
      </div>
      <div className="def-recovery-grid">
        <div>
          <span>Time to restore</span>
          <strong>{run.rtoSeconds}s</strong>
          <small>demo run</small>
        </div>
        <div>
          <span>Records at risk</span>
          <strong>{run.rpoMinutes} min</strong>
          <small>recovery point objective</small>
        </div>
        <div>
          <span>Hosts reimaged</span>
          <strong>{run.metrics.hostsReimaged || 1}</strong>
          <small>after evidence hash</small>
        </div>
        <div>
          <span>Sessions killed</span>
          <strong>{(run.metrics.sessionsKilled || 0).toLocaleString()}</strong>
          <small>every token re-keyed</small>
        </div>
        <div>
          <span>Systems restored</span>
          <strong>{run.metrics.endpointsRestored || 34}</strong>
          <small>clean estate</small>
        </div>
        <div>
          <span>Life-safety holds</span>
          <strong>{run.metrics.lifeSafetyHolds || 1}</strong>
          <small>VLAN 40 stayed online</small>
        </div>
      </div>
    </div>
  );
}
