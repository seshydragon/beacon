import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleHelp,
  Lock,
  Printer,
  RotateCcw,
  ShieldCheck,
  Siren,
  TriangleAlert,
  WifiOff,
} from 'lucide-react';
import type { Device, DeviceStatus, RouteName } from '../lib/types';
import { useStore } from '../lib/store';
import { DEVICES, DEVICE_GROUPS } from '../lib/data';
import { deviceStats } from '../lib/derive';
import { formatTime } from '../lib/utils';
import { printHtmlDocument, htmlEscape } from '../lib/print';
import { Button, Field, Modal, PageHead, Pill, Progress, Ring } from '../components/ui';

type Filter = 'all' | 'todo' | 'done' | 'help';

function statusLabel(status: DeviceStatus): string {
  if (status === 'isolated') return 'Isolated';
  if (status === 'na') return 'Not present';
  if (status === 'help') return 'Help needed';
  return 'Still open';
}

function statusTone(status: DeviceStatus): 'safe' | 'warn' | 'danger' | 'muted' {
  if (status === 'isolated') return 'safe';
  if (status === 'help') return 'warn';
  if (status === 'na') return 'muted';
  return 'danger';
}

export function Isolate({ navigate }: { navigate: (route: RouteName) => void }) {
  const { app, setDevice, markContained, updateIncident, pushToast } = useStore();
  const incident = app.incident;
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<Record<string, boolean>>({ 'backup-nas': true });
  const [containOpen, setContainOpen] = useState(false);

  const stats = deviceStats(incident);
  const statusOf = (device: Device): DeviceStatus => incident.devices[device.id]?.status || 'untouched';

  const filtered = useMemo(() => {
    if (filter === 'todo') return DEVICES.filter((d) => statusOf(d) === 'untouched');
    if (filter === 'done') return DEVICES.filter((d) => statusOf(d) === 'isolated');
    if (filter === 'help') return DEVICES.filter((d) => statusOf(d) === 'help');
    return DEVICES;
  }, [filter, incident.devices]);

  const todoCount = DEVICES.filter((d) => statusOf(d) === 'untouched').length;
  const helpCount = DEVICES.filter((d) => statusOf(d) === 'help').length;

  if (!['active', 'contained', 'recovering'].includes(incident.status)) {
    return (
      <>
        <PageHead
        icon={<WifiOff size={24} strokeWidth={1.9} />}
        tone="danger"
          kicker="02 · Isolate"
          title="Nothing to contain yet."
          sub="Isolation is only available during an active incident. Declare one from Command and Beacon will walk you through the physical steps."
          actions={
            <Button variant="primary" icon={Siren} onClick={() => navigate('command')}>
              Go to Command
            </Button>
          }
        />
        <div className="empty">
          <div className="empty-icon">
            <WifiOff size={18} />
          </div>
          <h3>An incident starts the checklist</h3>
          <p>
            You can still review the plan in a drill from Command, or print the blank isolation
            worksheet to keep with your downtime kit.
          </p>
          <div className="hero-actions">
            <Button variant="ghost" icon={Printer} onClick={() => printWorksheet(incident, pushToast)}>
              Print blank worksheet
            </Button>
          </div>
        </div>
      </>
    );
  }

  function setStatus(device: Device, status: DeviceStatus) {
    setDevice(device.id, { status });
    if (status === 'isolated') pushToast(`${device.name} marked isolated.`, 'ok');
    if (status === 'help') pushToast(`Help requested for ${device.name}.`, 'warn');
  }

  return (
    <>
      <PageHead
        icon={<WifiOff size={24} strokeWidth={1.9} />}
        tone="danger"
        kicker="02 · Isolate"
        title="Pull the right cable. Leave the power on."
        sub="Work top to bottom. Backups first, then the machine you can see, then the network — without taking life-safety devices or your last phone line down with it."
        actions={
          <>
            <Button variant="ghost" icon={Printer} onClick={() => printWorksheet(incident, pushToast)}>
              Worksheet
            </Button>
            <Button variant="secondary" icon={ArrowRight} onClick={() => navigate('command')}>
              Command
            </Button>
          </>
        }
      />

      {incident.mode === 'drill' && (
        <div className="banner info" style={{ marginBottom: 16 }}>
          <ShieldCheck size={15} />
          <div>
            <span className="banner-title">Drill mode</span>
            Steps behave exactly as live. Nothing in this screen touches a real device — it is your
            team’s written record.
          </div>
        </div>
      )}

      {incident.status !== 'active' && (
        <div className="banner safe" style={{ marginBottom: 16 }}>
          <ShieldCheck size={15} />
          <div>
            <span className="banner-title">Containment already recorded.</span>
            You can still update device status. Move to Recover only after the evidence and backups are
            confirmed.
            <div style={{ marginTop: 8 }}>
              <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => navigate('recover')}>
                Open recovery
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="banner warn" style={{ marginBottom: 22 }}>
        <TriangleAlert size={16} />
        <div>
          <span className="banner-title">Sequence matters — and so does what you leave running.</span>
          Affected machine → backups → internet handoff → everything else. Never power off a suspected
          host; memory is evidence. Never disconnect a pump, monitor or the last working phone.
        </div>
      </div>

      <div className="split">
        <div>
          <div className="row-between" style={{ marginBottom: 16 }}>
            <div className="status-tabs">
              <button
                className={filter === 'all' ? 'status-tab active' : 'status-tab'}
                onClick={() => setFilter('all')}
                type="button"
              >
                All <span className="count">{DEVICES.length}</span>
              </button>
              <button
                className={filter === 'todo' ? 'status-tab active' : 'status-tab'}
                onClick={() => setFilter('todo')}
                type="button"
              >
                To do <span className="count">{todoCount}</span>
              </button>
              <button
                className={filter === 'done' ? 'status-tab active' : 'status-tab'}
                onClick={() => setFilter('done')}
                type="button"
              >
                Isolated <span className="count">{stats.isolated}</span>
              </button>
              <button
                className={filter === 'help' ? 'status-tab active' : 'status-tab'}
                onClick={() => setFilter('help')}
                type="button"
              >
                Help <span className="count">{helpCount}</span>
              </button>
            </div>
            <span className="mono tiny dim">{stats.progress === 1 ? 'ALL HANDLED' : 'IN PROGRESS'}</span>
          </div>

          {DEVICE_GROUPS.map((group) => {
            const groupDevices = filtered.filter((d) => d.group === group.name);
            if (!groupDevices.length) return null;
            const relevant = DEVICES.filter((d) => d.group === group.name && statusOf(d) !== 'na');
            const done = DEVICES.filter((d) => d.group === group.name && statusOf(d) === 'isolated');
            return (
              <section className="device-group" key={group.name}>
                <div className="device-group-head">
                  <div>
                    <h3>
                      {group.name}
                      {group.name.startsWith('Backups') && <Pill tone="danger">first</Pill>}
                    </h3>
                    <p>{group.blurb}</p>
                  </div>
                  <span className="device-group-count">
                    {done.length}/{relevant.length} done
                  </span>
                </div>
                <div className="device-list">
                  {groupDevices.map((device) => {
                    const state = incident.devices[device.id];
                    const status = state?.status || 'untouched';
                    const expanded = Boolean(open[device.id]);
                    return (
                      <article
                        className={`device-card ${status === 'isolated' ? 'isolated' : ''} ${
                          status === 'na' ? 'na' : ''
                        } ${status === 'help' ? 'help' : ''}`}
                        key={device.id}
                      >
                        <button
                          type="button"
                          className="device-head"
                          onClick={() => setOpen((prev) => ({ ...prev, [device.id]: !prev[device.id] }))}
                          aria-expanded={expanded}
                        >
                          <span className={`esi-badge ${device.critical ? 'two' : ''}`}>
                            {device.critical ? <Lock size={11} /> : <WifiOff size={11} />}
                          </span>
                          <span className="dh-main">
                            <h4>
                              {device.name}
                              {device.critical && <span className="critical-flag">critical</span>}
                              {state?.at && status === 'isolated' && (
                                <span className="mono tiny dim">{formatTime(state.at)}</span>
                              )}
                            </h4>
                            <span className="dh-why">{device.why}</span>
                          </span>
                          <span className="dh-right">
                            <Pill tone={statusTone(status)} dot={status === 'help'}>
                              {statusLabel(status)}
                            </Pill>
                            <ChevronDown className={expanded ? 'chev open' : 'chev'} size={16} />
                          </span>
                        </button>

                        {expanded && (
                          <div className="device-body">
                            <div className={status === 'isolated' ? 'banner safe' : 'banner'}>
                              {status === 'isolated' ? <Check size={14} /> : <CircleHelp size={14} />}
                              <div>
                                {status === 'isolated'
                                  ? `Marked isolated at ${formatTime(state?.at)}. Leave it powered on and off the network.`
                                  : status === 'na'
                                    ? 'Not present at this location. It is excluded from the containment total.'
                                    : 'Unchecked devices count against containment. Work the steps, then record what you did.'}
                              </div>
                            </div>

                            <div className="device-steps" style={{ marginTop: 14 }}>
                              {device.steps.map((step, index) => (
                                <div className="device-step" key={step}>
                                  <span className="step-n">{index + 1}</span>
                                  <span>{step}</span>
                                </div>
                              ))}
                            </div>

                            {device.caution && (
                              <div className="device-caution">
                                <TriangleAlert size={14} />
                                <span>{device.caution}</span>
                              </div>
                            )}

                            <div className="device-controls">
                              {status !== 'isolated' && (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  icon={Check}
                                  onClick={() => setStatus(device, 'isolated')}
                                >
                                  Mark isolated
                                </Button>
                              )}
                              {status === 'isolated' && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  icon={RotateCcw}
                                  onClick={() => setStatus(device, 'untouched')}
                                >
                                  Undo
                                </Button>
                              )}
                              {status !== 'help' && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  icon={CircleHelp}
                                  onClick={() => setStatus(device, 'help')}
                                >
                                  Need help
                                </Button>
                              )}
                              {status !== 'na' && (
                                <Button
                                  variant="quiet"
                                  size="sm"
                                  onClick={() => setStatus(device, 'na')}
                                >
                                  Not present
                                </Button>
                              )}
                              {status === 'na' && (
                                <Button
                                  variant="quiet"
                                  size="sm"
                                  onClick={() => setStatus(device, 'untouched')}
                                >
                                  Restore to list
                                </Button>
                              )}
                              {state?.at && (
                                <span className="device-timestamp">recorded {formatTime(state.at)}</span>
                              )}
                            </div>

                            <div className="device-meta">
                              <Field label="Who handled it?">
                                <input
                                  className="input sm"
                                  placeholder="Name / role"
                                  value={state?.owner || ''}
                                  onChange={(event) =>
                                    setDevice(device.id, { owner: event.target.value })
                                  }
                                />
                              </Field>
                              <Field label="Note for the evidence log">
                                <input
                                  className="input sm"
                                  placeholder="Port, cable colour, time, anything odd"
                                  value={state?.note || ''}
                                  onChange={(event) => setDevice(device.id, { note: event.target.value })}
                                />
                              </Field>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {!filtered.length && (
            <div className="empty">
              <div className="empty-icon">
                <Check size={18} />
              </div>
              <h3>Nothing in this view</h3>
              <p>Switch back to All to review every device.</p>
            </div>
          )}
        </div>

        <aside className="stack-lg sticky-side">
          <section className="card pad">
            <div className="row-between" style={{ marginBottom: 14 }}>
              <div className="eyebrow">Containment</div>
              <Pill tone={stats.progress === 1 ? 'safe' : 'warn'} dot>
                {stats.progress === 1 ? 'Complete' : 'In progress'}
              </Pill>
            </div>
            <div className="readiness-score">
              <Ring value={stats.progress} size={100} tone={stats.progress === 1 ? 'mint' : 'warm'} caption="isolated" />
              <div className="score-copy">
                <div className="score-title">
                  {stats.isolated} of {stats.relevant}
                </div>
                <p>
                  {stats.criticalOpen > 0
                    ? `${stats.criticalOpen} critical device${stats.criticalOpen === 1 ? '' : 's'} still open.`
                    : 'Every critical device is handled.'}
                </p>
              </div>
            </div>
            <div className="stack-sm" style={{ marginTop: 16 }}>
              <div className="row-between small">
                <span className="muted">Help requested</span>
                <span className="mono tiny" style={{ color: stats.help ? 'var(--amber)' : 'var(--dim)' }}>
                  {stats.help}
                </span>
              </div>
              <div className="row-between small">
                <span className="muted">Not present</span>
                <span className="mono tiny">{stats.na}</span>
              </div>
              <div className="row-between small">
                <span className="muted">Still open</span>
                <span className="mono tiny" style={{ color: 'var(--signal)' }}>
                  {todoCount}
                </span>
              </div>
            </div>
            <Progress value={stats.progress} warm={stats.progress < 1} label="Containment progress" />
            <div className="hero-actions" style={{ marginTop: 16 }}>
              {incident.status === 'active' ? (
                <Button
                  variant="primary"
                  block
                  icon={ShieldCheck}
                  onClick={() => setContainOpen(true)}
                  disabled={stats.progress === 0}
                >
                  Mark containment
                </Button>
              ) : (
                <Button variant="mint" block icon={ArrowRight} onClick={() => navigate('recover')}>
                  Next: recover
                </Button>
              )}
            </div>
          </section>

          <section className="card pad">
            <div className="eyebrow" style={{ marginBottom: 10 }}>
              What to leave running
            </div>
            <ul className="mini-list">
              <li className="mini-row">
                <span className="ok">
                  <Check size={9} strokeWidth={3} />
                </span>
                At least one phone that can dial 911
              </li>
              <li className="mini-row">
                <span className="ok">
                  <Check size={9} strokeWidth={3} />
                </span>
                Infusion pumps and monitors in use
              </li>
              <li className="mini-row">
                <span className="ok">
                  <Check size={9} strokeWidth={3} />
                </span>
                Refrigeration for vaccines &amp; meds
              </li>
              <li className="mini-row">
                <span className="ok">
                  <Check size={9} strokeWidth={3} />
                </span>
                Door access and physical security
              </li>
            </ul>
            <p className="tiny dim" style={{ marginTop: 12, lineHeight: 1.6 }}>
              If isolating something would interrupt therapy, stop and escalate. Document the decision
              in the evidence log.
            </p>
          </section>

          <section className="card pad">
            <div className="eyebrow" style={{ marginBottom: 10 }}>
              Record it
            </div>
            <div className="stack-sm">
              <p className="tiny dim">
                Names and timestamps belong in the evidence log. Add an owner to each device, then
                print the worksheet for your incident file before closing.
              </p>
              <Button variant="ghost" size="sm" icon={Printer} onClick={() => printWorksheet(incident, pushToast)}>
                Print worksheet
              </Button>
            </div>
          </section>
        </aside>
      </div>

      <Modal
        open={containOpen}
        onClose={() => setContainOpen(false)}
        kicker="Containment"
        title="Mark containment?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setContainOpen(false)}>
              Not yet
            </Button>
            <Button
              variant="primary"
              icon={ShieldCheck}
              onClick={() => {
                markContained();
                setContainOpen(false);
              }}
            >
              Mark contained
            </Button>
          </>
        }
      >
        <p className="small ink-2" style={{ lineHeight: 1.6 }}>
          This records the containment time. It does not clean or restore anything. Confirm that the
          infected machines are off the network and still powered on, the backups are disconnected, and
          your IT provider knows the scope.
        </p>
        {stats.criticalOpen > 0 && (
          <div className="banner warn" style={{ marginTop: 14 }}>
            <TriangleAlert size={15} />
            <div>
              <strong>{`${stats.criticalOpen} critical device${stats.criticalOpen === 1 ? '' : 's'} still open.`}</strong>{' '}
              Recording containment now means the evidence log will show that gap.
            </div>
          </div>
        )}
        <div className="stack-sm" style={{ marginTop: 14 }}>
          {[
            'Backups are physically disconnected or immutable.',
            'Affected endpoints are off the network but still powered on.',
            'The internet handoff is disconnected; life-safety devices remain.',
            'The privacy officer and medical director know.',
          ].map((item) => (
            <div className="mini-row" key={item}>
              <span className="ok">
                <Check size={9} strokeWidth={3} />
              </span>
              {item}
            </div>
          ))}
        </div>
      </Modal>
    </>
  );
}

function printWorksheet(
  incident: ReturnType<typeof useStore>['app']['incident'],
  pushToast: (message: string, tone?: 'ok' | 'warn' | 'error') => void,
) {
  try {
    const rows = DEVICES.map((device) => {
      const state = incident.devices[device.id];
      return `<tr>
        <td>${htmlEscape(device.name)}${device.critical ? ' <strong>(critical)</strong>' : ''}</td>
        <td>${htmlEscape(device.group)}</td>
        <td>${htmlEscape(statusLabel(state?.status || 'untouched'))}</td>
        <td>${state?.owner ? htmlEscape(state.owner) : ''}</td>
        <td>${state?.at ? formatTime(state.at) : ''}</td>
        <td>${state?.note ? htmlEscape(state.note) : ''}</td>
      </tr>`;
    }).join('');
    const detail = DEVICES.map(
      (device) => `<h2>${htmlEscape(device.name)}${device.critical ? ' — CRITICAL' : ''}</h2>
      <p class="note">${htmlEscape(device.why)}</p>
      <ol class="note" style="line-height:1.7; padding-left:18px;">${device.steps
        .map((step) => `<li>${htmlEscape(step)}</li>`)
        .join('')}</ol>
      ${device.caution ? `<p class="banner">${htmlEscape(device.caution)}</p>` : ''}
      <p class="note">Owner: ____________________  Time isolated: __________  Notes: ________________________________</p>`,
    ).join('');

    printHtmlDocument(
      'Device isolation worksheet',
      `<h1>Device isolation worksheet</h1>
      <p class="sub">${incident.detectedAt ? `Incident detected ${htmlEscape(formatTime(incident.detectedAt))}` : 'Blank worksheet'} · ${htmlEscape(incident.location)} · Do not power off suspected hosts.</p>
      <table><tr><th>Device</th><th>Group</th><th>Status</th><th>Owner</th><th>Time</th><th>Note</th></tr>${rows}</table>
      <div class="page-break"></div>${detail}`,
    );
  } catch {
    pushToast('Could not open the print view in this browser.', 'error');
  }
}
