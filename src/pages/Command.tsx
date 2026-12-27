import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Check,
  ChevronDown,
  ClipboardList,
  FileText,
  HardDriveDownload,
  HeartPulse,
  History,
  ListChecks,
  Lock,
  Phone,
  PhoneCall,
  Printer,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Snowflake,
  Stethoscope,
  Timer,
  TriangleAlert,
  Unplug,
  WifiOff,
  X,
} from 'lucide-react';
import type { ClinicContact, RouteName, Severity } from '../lib/types';
import { useStore } from '../lib/store';
import { useIncidentMode } from '../lib/incidentMode';
import { FIRST_TEN, SYMPTOMS } from '../lib/data';
import {
  deviceStats,
  nextFirstStep,
  notificationSnapshot,
  readinessGrade,
  readinessStats,
  severityFromSymptoms,
  severityLabel,
} from '../lib/derive';
import {
  clockFromMs,
  daysBetween,
  downloadFile,
  elapsedMs,
  formatDate,
  formatDateTime,
  formatTime,
  localInputValue,
  fromLocalInput,
} from '../lib/utils';
import { incidentPacketJson, packetFilename, printIncidentPacket } from '../lib/packet';
import {
  Button,
  CheckRow,
  Field,
  Modal,
  PageHead,
  Pill,
  Progress,
  Ring,
  SectionTitle,
  useNow,
} from '../components/ui';

function emergencyContacts(contacts: ClinicContact[]): ClinicContact[] {
  const authority = contacts.filter(
    (contact) => contact.group === 'authority' && (contact.phone || contact.web),
  );
  const clinic = contacts.filter((contact) => contact.group === 'clinic' && contact.phone);
  return [...authority, ...clinic].slice(0, 6);
}

function webLabel(value: string): string {
  return value.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

type StepIcon = React.ComponentType<{ size?: number; strokeWidth?: number }>;

const STEP_ICONS: Record<string, StepIcon> = {
  freeze: Snowflake,
  'cut-cord': Unplug,
  backups: HardDriveDownload,
  page: PhoneCall,
  network: WifiOff,
  paper: ClipboardList,
  report: ShieldAlert,
  evidence: FileText,
};

export function Command({ navigate }: { navigate: (route: RouteName) => void }) {
  const {
    app,
    phiCount,
    declareIncident,
    toggleFirst,
    markContained,
    updateIncident,
    addLog,
    newIncident,
    pushToast,
  } = useStore();
  const { startRequested, consumeStart } = useIncidentMode();
  const now = useNow(1000);
  const [declareOpen, setDeclareOpen] = useState(false);
  const [triageOpen, setTriageOpen] = useState(false);
  const [containOpen, setContainOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [detectedAt, setDetectedAt] = useState(() => localInputValue());
  const [location, setLocation] = useState('Main clinic');
  const [mode, setMode] = useState<'live' | 'drill'>('live');

  useEffect(() => {
    if (startRequested) {
      setDeclareOpen(true);
      consumeStart();
    }
  }, [startRequested, consumeStart]);

  const incident = app.incident;
  const live = ['active', 'contained', 'recovering'].includes(incident.status);
  const severity = useMemo(() => severityFromSymptoms(symptoms), [symptoms]);
  const activeSeverity = severityLabel(incident.severity);
  const devices = deviceStats(incident);
  const readiness = readinessStats(app.readiness);
  const grade = readinessGrade(readiness.percent);
  const notify = notificationSnapshot(app);
  const start = incident.detectedAt || incident.declaredAt;
  const elapsed = clockFromMs(elapsedMs(start, now));
  const firstDone = Object.values(incident.first).filter(Boolean).length;
  const nextId = nextFirstStep(incident);
  const nextStep = FIRST_TEN.find((step) => step.id === nextId) || null;
  const meds = app.patients.reduce((sum, patient) => sum + patient.meds.length, 0);
  const dueDays = getDaysToDeadline(app.notice.discoveredAt, app.notice.affected, notify.next?.days ?? null);
  const reachableContacts = emergencyContacts(app.contacts);

  function printPacket() {
    try {
      printIncidentPacket(app);
    } catch {
      pushToast('Could not open the print view in this browser.', 'error');
    }
  }

  function exportPacket() {
    downloadFile(packetFilename(app, 'json'), incidentPacketJson(app), 'application/json');
    pushToast('Incident packet exported. It contains no patient identifiers.', 'ok');
  }

  function toggleSymptom(id: string) {
    setSymptoms((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
  }

  function submitDeclare() {
    if (!symptoms.length) return;
    declareIncident({
      symptoms,
      detectedAt: fromLocalInput(detectedAt),
      mode,
      location: location.trim() || 'Main clinic',
      severity: severity as Severity,
    });
    setDeclareOpen(false);
    pushToast(
      mode === 'drill'
        ? 'Drill started. Every step is timestamped but no real notice is filed.'
        : 'Incident declared. Start by protecting the backups.',
      mode === 'drill' ? 'warn' : 'ok',
    );
    navigate('isolate');
  }

  function closeIncident() {
    updateIncident({ status: 'closed' });
    addLog('incident', 'Incident closed by the incident lead.');
    setCloseOpen(false);
    pushToast('Incident closed. Keep the record for six years.', 'ok');
  }

  if (!live && incident.status !== 'closed') {
    return (
      <>
        <PageHead
          icon={<Siren size={24} strokeWidth={1.9} />}
          tone="danger"
          kicker="Incident command"
          title={
            <>
              No active incident.
              <br />
              <span style={{ color: 'var(--muted)' }}>Start with what you can see.</span>
            </>
          }
          sub="If a machine is showing a ransom note or files have stopped opening, declare now and ask questions later. Beacon will not send anything anywhere."
          actions={
            <Button variant="ghost" icon={ShieldCheck} onClick={() => navigate('readiness')}>
              Readiness
            </Button>
          }
        />

        <div className="split">
          <div className="stack-lg">
            <section className="card pad-lg first-moves">
              <div className="fm-head">
                <div>
                  <div className="eyebrow fm-kicker">Start here</div>
                  <h2 className="fm-heading">The first three moves</h2>
                  <p className="small muted fm-sub">
                    These are safe to do while you are still deciding whether this is real.
                  </p>
                </div>
                <Button variant="primary" icon={Siren} onClick={() => setDeclareOpen(true)}>
                  Start Incident
                </Button>
              </div>
              <div className="first-moves-list">
                {FIRST_TEN.slice(0, 3).map((step, index) => {
                  const MoveIcon = [Snowflake, Unplug, HardDriveDownload][index] || Siren;
                  return (
                    <div key={step.id} className={`first-move tone-${index}`}>
                      <span className="fm-icon" aria-hidden="true">
                        <MoveIcon size={22} strokeWidth={1.9} />
                        <span className="fm-num">{index + 1}</span>
                      </span>
                      <div className="grow">
                        <div className="fm-title">{step.title}</div>
                        <p className="fm-detail">{step.detail}</p>
                        <span className="fi-role">{step.role}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="card symptom-panel">
              <button
                type="button"
                className="symptom-toggle"
                aria-expanded={triageOpen}
                onClick={() => setTriageOpen((open) => !open)}
              >
                <span className="icon-tile tone-neutral" aria-hidden="true">
                  <Stethoscope size={19} strokeWidth={1.9} />
                </span>
                <span className="grow">
                  <span className="eyebrow symptom-kicker">Not sure yet?</span>
                  <span className="symptom-title">Check the symptom list</span>
                  <span className="symptom-sub">
                    Optional: tick what you see to get a severity reading. You can also start an incident right away.
                  </span>
                </span>
                <ChevronDown size={20} className={triageOpen ? 'chev open' : 'chev'} aria-hidden="true" />
              </button>
              {triageOpen && (
                <div className="symptom-body">
                  <div className="grid-2" style={{ gap: '10px 20px' }}>
                    {SYMPTOMS.map((symptom) => (
                      <CheckRow
                        key={symptom.id}
                        checked={symptoms.includes(symptom.id)}
                        onChange={() => toggleSymptom(symptom.id)}
                        title={symptom.label}
                      />
                    ))}
                  </div>
                  {symptoms.length > 0 && (
                    <div className="banner danger" style={{ marginTop: 18, alignItems: 'center' }}>
                      <TriangleAlert size={16} />
                      <div className="grow">
                        <span className="banner-title">
                          Assessed severity: {severityLabel(severity).label}
                        </span>
                        {symptoms.includes('ransom-note') || symptoms.includes('encrypted-files')
                          ? 'Encryption is present. Presume ransomware, protect backups and disconnect the affected machine — do not reboot it.'
                          : 'Do not wait for confirmation. If the EHR or a server is affected, declare and work the first ten minutes.'}
                      </div>
                      <Button variant="primary" size="sm" icon={Siren} onClick={() => setDeclareOpen(true)}>
                        Declare
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </section>

            <section className="card pad">
              <SectionTitle
                icon={<PhoneCall size={19} strokeWidth={1.9} />}
                tone="neutral"
                kicker="Emergency lines"
                title="Call a human, not a portal"
              />
              <ContactList contacts={reachableContacts} />
              <Button
                variant="ghost"
                block
                icon={PhoneCall}
                onClick={() => navigate('people')}
                style={{ marginTop: 12 }}
              >
                Open the full call tree
              </Button>
            </section>
          </div>

          <aside className="stack-lg sticky-side">
            <section className="card pad">
              <div className="row-between" style={{ marginBottom: 14 }}>
                <div className="row" style={{ gap: 10 }}>
                  <span className="icon-tile tone-signal" aria-hidden="true">
                    <ShieldCheck size={19} strokeWidth={1.9} />
                  </span>
                  <div className="eyebrow">Readiness baseline</div>
                </div>
                <Pill tone={grade.tone}>{grade.label}</Pill>
              </div>
              <div className="readiness-score">
                <Ring value={readiness.percent} size={92} caption="weighted" />
                <div className="score-copy">
                  <div className="score-title">
                    {readiness.met} of {readiness.count} controls
                  </div>
                  <p>
                    Answer the 28-point assessment honestly. A “yes” means it is true today — not
                    planned for next quarter.
                  </p>
                </div>
              </div>
              <Button
                variant="secondary"
                block
                icon={ArrowRight}
                onClick={() => navigate('readiness')}
                style={{ marginTop: 16 }}
              >
                Open assessment
              </Button>
            </section>

            <section className="card pad">
              <div className="row" style={{ gap: 10 }}>
                <span className="icon-tile tone-neutral" aria-hidden="true">
                  <Timer size={19} strokeWidth={1.9} />
                </span>
                <div className="eyebrow">Practice</div>
              </div>
              <h3 style={{ fontSize: 17, marginTop: 8 }}>Run the no-EHR drill</h3>
              <p className="small muted" style={{ marginTop: 5, lineHeight: 1.55 }}>
                Eight decisions, three minutes, zero patient data. Find the gaps before a real
                incident does.
              </p>
              <Button variant="ghost" block icon={Timer} onClick={() => navigate('drill')} style={{ marginTop: 14 }}>
                Start the drill
              </Button>
            </section>

            <div className="banner">
              <Lock size={15} />
              <div>
                <span className="banner-title">Patient data stays local</span>
                The offline console has no account and no analytics. The optional clinic connector
                never receives patient records. Patient records stay in memory only unless you
                encrypt the log with a passphrase you control.
              </div>
            </div>
          </aside>
        </div>

        <DeclareModal
          open={declareOpen}
          onClose={() => setDeclareOpen(false)}
          symptoms={symptoms}
          toggleSymptom={toggleSymptom}
          detectedAt={detectedAt}
          setDetectedAt={setDetectedAt}
          location={location}
          setLocation={setLocation}
          mode={mode}
          setMode={setMode}
          severity={severity}
          onSubmit={submitDeclare}
        />
      </>
    );
  }

  if (incident.status === 'closed') {
    return (
      <>
        <PageHead
          icon={<ShieldCheck size={24} strokeWidth={1.9} />}
          tone="safe"
          kicker="Incident command"
          title="Incident closed."
          sub="The operational record stays on this device. Keep it for six years, reconcile the paper charts, and use the post-incident review to close the gap that let this in."
          actions={
            <>
              <Button variant="ghost" icon={FileText} onClick={() => navigate('notify')}>
                Notification file
              </Button>
              <Button variant="primary" icon={Siren} onClick={() => setNewOpen(true)}>
                Start a new incident
              </Button>
            </>
          }
        />
        <div className="grid-2">
          <section className="card pad-lg">
            <div className="eyebrow">Closed incident</div>
            <div className="clock-value" style={{ color: 'var(--mint)' }}>
              {formatDate(incident.declaredAt)}
            </div>
            <p className="small muted" style={{ marginTop: 10, lineHeight: 1.6 }}>
              Detected {formatDateTime(incident.detectedAt)} · {devices.isolated} devices isolated ·
              containment recorded {formatDateTime(incident.containedAt)}.
            </p>
            <div className="stack" style={{ marginTop: 20 }}>
              <Button variant="secondary" icon={ClipboardList} onClick={() => navigate('continuity')}>
                Reconcile downtime records
              </Button>
              <Button variant="secondary" icon={FileText} onClick={() => navigate('notify')}>
                Review notification obligations
              </Button>
              <Button variant="secondary" icon={RotateCcw} onClick={() => navigate('recover')}>
                Post-incident review
              </Button>
            </div>
            <div className="row" style={{ marginTop: 12, gap: 8, flexWrap: 'wrap' }}>
              <Button variant="ghost" size="sm" icon={Printer} onClick={printPacket}>
                Print incident packet
              </Button>
              <Button variant="ghost" size="sm" icon={FileText} onClick={exportPacket}>
                Export JSON
              </Button>
            </div>
          </section>
          <section className="card pad-lg">
            <SectionTitle kicker="The file" title="What must survive" />
            <ul className="mini-list">
              {[
                'The written four-factor risk assessment',
                'Copies of every notice and the date sent',
                'HHS submission confirmation',
                'Containment and restoration timeline',
                'Downtime charts reconciled into the EHR',
                'Evidence log and forensic reports',
              ].map((item) => (
                <li className="mini-row" key={item}>
                  <span className="ok">
                    <Check size={9} strokeWidth={3} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <p className="tiny dim" style={{ marginTop: 14, lineHeight: 1.6 }}>
              Retain for six years from the date the notice was sent (45 CFR 164.530(j)).
            </p>
          </section>
        </div>
        <Modal
          open={newOpen}
          onClose={() => setNewOpen(false)}
          kicker="New incident"
          title="Start a blank incident?"
          footer={
            <>
              <Button variant="ghost" onClick={() => setNewOpen(false)}>
                Keep this record
              </Button>
              <Button
                variant="danger"
                icon={Siren}
                onClick={() => {
                  newIncident();
                  setNewOpen(false);
                }}
              >
                Start a new incident
              </Button>
            </>
          }
        >
          <p className="small ink-2" style={{ lineHeight: 1.6 }}>
            This clears the current incident checklist, the call log and all notification drafts
            from Beacon. The audit log keeps a summary, but the full packet will be gone. Print or
            export the incident packet first if you need the closed record.
          </p>
          <div className="banner warn" style={{ marginTop: 14 }}>
            <TriangleAlert size={15} />
            <div>Readiness answers and the downtime patient log are kept.</div>
          </div>
        </Modal>
      </>
    );
  }

  return (
    <>
      <PageHead
        icon={<Siren size={24} strokeWidth={1.9} />}
        tone={incident.mode === 'drill' ? 'sky' : 'danger'}
        kicker={incident.mode === 'drill' ? 'Drill · incident command' : 'Incident command'}
        title={
          <>
            {incident.status === 'active' ? 'Contain the spread.' : 'Recover without re-infecting.'}
            <span style={{ color: 'var(--muted)' }}>{' '}Keep treating patients.</span>
          </>
        }
        sub={`${formatDateTime(incident.detectedAt)} · ${incident.location} · ${incident.symptoms.length} reported symptoms`}
        actions={
          <>
            <Button variant="ghost" icon={Timer} onClick={() => navigate('drill')}>
              Drill
            </Button>
            <Button variant="ghost" icon={Printer} onClick={printPacket}>
              Incident packet
            </Button>
            <Button variant="secondary" icon={ArrowRight} onClick={() => navigate('notify')}>
              Notification clock
            </Button>
          </>
        }
      />

      {incident.mode === 'drill' && (
        <div className="banner info" style={{ marginBottom: 16 }}>
          <Siren size={16} />
          <div>
            <span className="banner-title">This is a drill — not a real incident.</span>
            Every screen behaves exactly as it would live. Use it to walk your team through the
            response. Clear the incident from Command when you are done.
          </div>
        </div>
      )}

      <section className={incident.status === 'active' ? 'incident-hero' : 'incident-hero contained'}>
        <div>
          <div className="ih-label">
            <Siren size={12} />
            {incident.mode === 'drill' ? 'Drill' : incident.status === 'active' ? 'Incident live' : 'Containment recorded'} ·{' '}
            {incident.location}
          </div>
          <div className="clock-value">{elapsed}</div>
          <div className="clock-sub">
            Since detection on {formatDate(incident.detectedAt)} at {formatTime(incident.detectedAt)}.
            {incident.status !== 'active' && incident.containedAt
              ? ` Contained ${formatTime(incident.containedAt)}.`
              : ' Keep this clock running.'}
          </div>
          <div className="hero-actions" style={{ marginTop: 18 }}>
            <Button variant="primary" icon={WifiOff} onClick={() => navigate('isolate')}>
              Open isolation checklist
            </Button>
            <Button variant="secondary" icon={ClipboardList} onClick={() => navigate('continuity')}>
              Downtime record
            </Button>
            {incident.status === 'active' ? (
              <Button variant="ghost" icon={Check} onClick={() => setContainOpen(true)}>
                Mark contained
              </Button>
            ) : (
              <Button variant="ghost" icon={RotateCcw} onClick={() => navigate('recover')}>
                Recovery checklist
              </Button>
            )}
          </div>
        </div>
        <div className="ih-side">
          <div className="row-between">
            <span className="eyebrow">Assessed severity</span>
            <Pill tone={activeSeverity.tone} dot>
              {activeSeverity.label}
            </Pill>
          </div>
          <div className="row-between">
            <span className="eyebrow">First 10 minutes</span>
            <span className="mono tiny">
              {firstDone}/{FIRST_TEN.length} done
            </span>
          </div>
          <Progress value={firstDone / FIRST_TEN.length} warm={firstDone < FIRST_TEN.length} label="First ten minutes" />
          {nextStep ? (
            <div className="next-action">
              <span className="na-num">{nextStep.minute}</span>
              <div className="grow">
                <h4>Next: {nextStep.title}</h4>
                <p>{nextStep.detail}</p>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={Check}
                  style={{ marginTop: 10 }}
                  onClick={() => toggleFirst(nextStep.id)}
                >
                  Mark done
                </Button>
              </div>
            </div>
          ) : (
            <div className="banner safe">
              <ShieldCheck size={15} />
              <div>
                <span className="banner-title">First ten minutes complete</span>
                Keep documenting. Preserve the evidence and confirm the backups are clean before any
                restore.
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="stat-strip">
        <div className="stat-card">
          <div className="sc-top">
            <span>Containment</span>
            <WifiOff size={12} />
          </div>
          <div className="sc-value">
            {devices.isolated}
            <small>/ {devices.relevant} devices</small>
          </div>
          <div className="progress" style={{ marginTop: 9 }}>
            <span style={{ width: `${devices.progress * 100}%` }} />
          </div>
        </div>
        <div className="stat-card">
          <div className="sc-top">
            <span>Downtime</span>
            <Timer size={12} />
          </div>
          <div className="sc-value">{elapsed}</div>
          <div className="sc-sub">since detection</div>
        </div>
        <div className="stat-card">
          <div className="sc-top">
            <span>Patients logged</span>
            <ClipboardList size={12} />
          </div>
          <div className="sc-value">
            {phiCount}
            <small>{meds > 0 ? `${meds} meds` : 'paper record'}</small>
          </div>
          <div className="sc-sub">
            {app.phiProtected ? 'encrypted at rest' : 'memory only · not saved'}
          </div>
        </div>
        <div className="stat-card danger">
          <div className="sc-top">
            <span>Notice window</span>
            <FileText size={12} />
          </div>
          <div className="sc-value">
            {app.notice.affected > 0 ? `T− ${dueDays > 0 ? dueDays : 0}` : 'Set up'}
            {app.notice.affected > 0 && <small>days</small>}
          </div>
          <div className="sc-sub">
            {app.notice.affected > 0
              ? `60-day limit · ${app.notice.affected} individuals`
              : 'Add affected count in Notify'}
          </div>
        </div>
      </div>

      <div className="split">
        <div className="stack-lg">
          <section className="card">
            <div className="card-head">
              <div className="card-head-copy">
                <span className="icon-tile tone-signal" aria-hidden="true">
                  <ListChecks size={19} strokeWidth={1.9} />
                </span>
                <div>
                  <div className="eyebrow">Run the sequence</div>
                  <h2 className="card-title" style={{ fontSize: 18, marginTop: 5 }}>
                    The first ten minutes
                  </h2>
                  <p className="card-sub">
                    Order matters: protect the evidence, protect the backups, then cut connectivity —
                    without taking life-safety devices with it.
                  </p>
                </div>
              </div>
              <Pill tone={firstDone === FIRST_TEN.length ? 'safe' : 'warn'}>
                {firstDone}/{FIRST_TEN.length}
              </Pill>
            </div>
            <div className="card-body first-list">
              {FIRST_TEN.map((step) => {
                const done = Boolean(incident.first[step.id]);
                const isNext = step.id === nextId;
                const StepIcon = STEP_ICONS[step.id] || ListChecks;
                return (
                  <div
                    className={done ? 'first-item done' : isNext ? 'first-item next' : 'first-item'}
                    key={step.id}
                  >
                    <span className="first-step" aria-hidden="true">
                      {done ? <Check size={16} strokeWidth={3} /> : <StepIcon size={17} strokeWidth={1.9} />}
                    </span>
                    <div>
                      <div className="fi-title">
                        <span className="first-time">{done ? 'done' : step.minute}</span>
                        {step.title}
                        <span className="fi-role">{step.role}</span>
                      </div>
                      <div className="fi-detail">{step.detail}</div>
                    </div>
                    <button
                      type="button"
                      className={done ? 'mock-check done' : 'mock-check'}
                      style={{ width: 22, height: 22, cursor: 'pointer' }}
                      onClick={() => toggleFirst(step.id)}
                      aria-pressed={done}
                      aria-label={`Mark ${step.title} ${done ? 'not done' : 'done'}`}
                    >
                      {done && <Check size={12} strokeWidth={3} />}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div className="card-head-copy">
                <span className="icon-tile tone-signal" aria-hidden="true">
                  <Activity size={19} strokeWidth={1.9} />
                </span>
                <div>
                  <div className="eyebrow">The response</div>
                  <h2 className="card-title" style={{ fontSize: 18, marginTop: 5 }}>
                    Everything else
                  </h2>
                </div>
              </div>
            </div>
            <div className="card-body">
              <div className="module-grid">
                <button className="module-tile tone-danger" type="button" onClick={() => navigate('isolate')}>
                  <div className="mt-top">
                    <WifiOff size={17} className="mt-icon" />
                    <span className="mt-meta">{devices.isolated}/{devices.relevant}</span>
                  </div>
                  <h4>Isolate devices</h4>
                  <div className="progress">
                    <span style={{ width: `${devices.progress * 100}%` }} />
                  </div>
                  <span className="mt-meta">
                    {devices.criticalOpen > 0
                      ? `${devices.criticalOpen} critical still open`
                      : 'No critical devices open'}
                  </span>
                </button>
                <button className="module-tile tone-safe" type="button" onClick={() => navigate('continuity')}>
                  <div className="mt-top">
                    <ClipboardList size={17} className="mt-icon" />
                    <span className="mt-meta">{phiCount} records</span>
                  </div>
                  <h4>Run the downtime record</h4>
                  <span className="mt-meta">
                    {app.phiProtected ? 'Encrypted · auto-lock on' : 'Memory only · encrypt to keep'}
                  </span>
                  <span className="mt-meta">Intake · MAR · vitals · handoff</span>
                </button>
                <button className="module-tile tone-warn" type="button" onClick={() => navigate('notify')}>
                  <div className="mt-top">
                    <FileText size={17} className="mt-icon" />
                    <span className="mt-meta">
                      {app.notice.affected > 0 ? `T− ${Math.max(0, dueDays)} days` : 'Not started'}
                    </span>
                  </div>
                  <h4>Start the notification file</h4>
                  <span className="mt-meta">HIPAA · HHS · media · state</span>
                  <span className="mt-meta">
                    {notify.overdue ? 'A deadline is overdue' : 'Deadline engine + letter drafts'}
                  </span>
                </button>
                <button className="module-tile tone-info" type="button" onClick={() => navigate('recover')}>
                  <div className="mt-top">
                    <RotateCcw size={17} className="mt-icon" />
                    <span className="mt-meta">
                      {Object.values(incident.recovery).filter(Boolean).length} done
                    </span>
                  </div>
                  <h4>Restore safely</h4>
                  <span className="mt-meta">Evidence first. Clean backup next.</span>
                  <span className="mt-meta">Reconcile paper charts into the EHR</span>
                </button>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div className="card-head-copy">
                <span className="icon-tile tone-signal" aria-hidden="true">
                  <History size={19} strokeWidth={1.9} />
                </span>
                <div>
                  <div className="eyebrow">Evidence</div>
                  <h2 className="card-title" style={{ fontSize: 18, marginTop: 5 }}>
                    Incident timeline
                  </h2>
                  <p className="card-sub">
                    Timestamped actions are part of the record. Do not reimage or wipe anything until
                    forensics has what it needs.
                  </p>
                </div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <Pill tone="muted">{app.log.length} entries</Pill>
                <Button variant="ghost" size="sm" icon={FileText} onClick={exportPacket}>
                  JSON
                </Button>
              </div>
            </div>
            <div className="card-body">
              <div className="timeline">
                {app.log.slice(0, 10).map((entry, index) => (
                  <div className="timeline-item" key={entry.id}>
                    <span className="tl-time">{formatTime(entry.at)}</span>
                    <span
                      className={
                        index === 0
                          ? 'tl-dot hot'
                          : entry.kind === 'security'
                            ? 'tl-dot ok'
                            : 'tl-dot'
                      }
                    />
                    <span className="tl-text">{entry.label}</span>
                  </div>
                ))}
              </div>
              <p className="tiny dim" style={{ marginTop: 12 }}>
                Local-only audit log. Print it before closing the incident.
              </p>
            </div>
          </section>

          <section className="card pad">
            <SectionTitle
              icon={<FileText size={19} strokeWidth={1.9} />}
              tone="neutral"
              kicker="Notes"
              title="What the next shift needs to know"
            />
            <textarea
              className="textarea"
              value={incident.notes}
              onChange={(event) => updateIncident({ notes: event.target.value })}
              placeholder="Facts only: what is down, what was isolated, who was called, what is still unknown."
              aria-label="Incident notes"
            />
            <p className="tiny dim" style={{ marginTop: 8 }}>
              Stored on this device. Do not paste patient identifiers here — use the Continuity log.
            </p>
          </section>
        </div>

        <aside className="stack-lg sticky-side">
          <section className="card pad">
            <div className="row-between" style={{ marginBottom: 12 }}>
              <div className="row" style={{ gap: 10 }}>
                <span className="icon-tile tone-neutral" aria-hidden="true">
                  <FileText size={19} strokeWidth={1.9} />
                </span>
                <div className="eyebrow">Incident facts</div>
              </div>
              <Pill tone={incident.mode === 'drill' ? 'info' : 'danger'} dot>
                {incident.mode === 'drill' ? 'Drill' : 'Live'}
              </Pill>
            </div>
            <div className="stack-sm">
              <div className="row-between small">
                <span className="muted">Detected</span>
                <span className="mono tiny">{formatDateTime(incident.detectedAt)}</span>
              </div>
              <div className="row-between small">
                <span className="muted">Declared</span>
                <span className="mono tiny">{formatDateTime(incident.declaredAt)}</span>
              </div>
              <div className="row-between small">
                <span className="muted">Contained</span>
                <span className="mono tiny">{formatDateTime(incident.containedAt)}</span>
              </div>
              <div className="row-between small">
                <span className="muted">Devices helped</span>
                <span className="mono tiny">{devices.help}</span>
              </div>
            </div>
            <div className="hairline" style={{ margin: '14px 0' }} />
            <Field label="Severity">
              <select
                className="select sm"
                value={incident.severity}
                onChange={(event) =>
                  updateIncident({ severity: event.target.value as Severity })
                }
              >
                <option value="unknown">Unassessed</option>
                <option value="low">Low</option>
                <option value="moderate">Moderate</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </Field>
            <Field label="Location" className="mt-12">
              <input
                className="input sm"
                value={incident.location}
                onChange={(event) => updateIncident({ location: event.target.value })}
              />
            </Field>
            <div className="hero-actions" style={{ marginTop: 16 }}>
              {incident.status === 'active' ? (
                <Button variant="secondary" block icon={Check} onClick={() => setContainOpen(true)}>
                  Containment complete
                </Button>
              ) : (
                <Button variant="ghost" block icon={X} onClick={() => setCloseOpen(true)}>
                  Close incident
                </Button>
              )}
            </div>
          </section>

          <section className="card pad">
            <SectionTitle
              icon={<PhoneCall size={19} strokeWidth={1.9} />}
              tone="neutral"
              kicker="Reach a human"
              title="Emergency lines"
            />
            <ContactList contacts={reachableContacts} />
            <Button
              variant="ghost"
              block
              icon={PhoneCall}
              onClick={() => navigate('people')}
              style={{ marginTop: 10 }}
            >
              Roster &amp; full call tree
            </Button>
            <div className="hairline" style={{ margin: '12px 0' }} />
            <div className="contact-row">
              <div>
                <div className="contact-name">{app.entity.privacyOfficer || 'Privacy officer'}</div>
                <div className="contact-role">Privacy officer · {app.entity.name}</div>
              </div>
              <a className="contact-number" href={`tel:${app.entity.phone.replace(/[^\d+]/g, '')}`}>
                {app.entity.phone || 'Add number'}
              </a>
            </div>
          </section>

          <div className="banner warn">
            <TriangleAlert size={15} />
            <div>
              <span className="banner-title">Do not pay the ransom.</span>
              Payment does not guarantee recovery, funds criminal operations and can create sanctions
              exposure. Talk to counsel, law enforcement and your insurer first.
            </div>
          </div>

          <section className="card pad">
            <div className="row" style={{ gap: 10 }}>
              <span className="icon-tile tone-neutral" aria-hidden="true">
                <HeartPulse size={19} strokeWidth={1.9} />
              </span>
              <div className="eyebrow">Patient safety</div>
            </div>
            <ul className="mini-list" style={{ marginTop: 10 }}>
              <li className="mini-row">Keep one phone able to dial 911</li>
              <li className="mini-row">Never disconnect a pump from a patient</li>
              <li className="mini-row">Divert or close when care is unsafe</li>
              <li className="mini-row">Reconcile paper records the same day</li>
            </ul>
          </section>
        </aside>
      </div>

      <DeclareModal
        open={declareOpen}
        onClose={() => setDeclareOpen(false)}
        symptoms={symptoms}
        toggleSymptom={toggleSymptom}
        detectedAt={detectedAt}
        setDetectedAt={setDetectedAt}
        location={location}
        setLocation={setLocation}
        mode={mode}
        setMode={setMode}
        severity={severity}
        onSubmit={submitDeclare}
      />

      <Modal
        open={containOpen}
        onClose={() => setContainOpen(false)}
        kicker="Containment"
        title="Record containment?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setContainOpen(false)}>
              Not yet
            </Button>
            <Button
              variant="primary"
              icon={Check}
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
          Confirming stops the live clock narrative but does not clean anything. Before you mark
          containment, make sure:
        </p>
        <div className="stack-sm" style={{ marginTop: 14 }}>
          {[
            'Affected machines are off the network and still powered on.',
            'Backups are physically disconnected or immutable.',
            'Your IT provider and incident lead know the scope.',
            'At least one phone line and life-safety devices still work.',
          ].map((item) => (
            <div className="mini-row" key={item}>
              <span className="ok">
                <Check size={9} strokeWidth={3} />
              </span>
              {item}
            </div>
          ))}
        </div>
        {devices.criticalOpen > 0 && (
          <div className="banner warn" style={{ marginTop: 14 }}>
            <TriangleAlert size={15} />
            <div>
              <strong>{devices.criticalOpen} critical devices are still marked open.</strong> You can
              record containment, but the incident is not contained until backups and critical systems
              are handled.
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        kicker="Close incident"
        title="Close the operational incident?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCloseOpen(false)}>
              Keep open
            </Button>
            <Button variant="danger" icon={X} onClick={closeIncident}>
              Close incident
            </Button>
          </>
        }
      >
        <p className="small ink-2" style={{ lineHeight: 1.6 }}>
          This closes the incident in Beacon. Keep the record for six years. Do not close it until
          downtime records are reconciled and your notification file reflects the actual facts.
        </p>
        <div className="banner info" style={{ marginTop: 14 }}>
          <FileText size={15} />
          <div>
            If notices are still pending, closing the incident does not stop the 60-day clock. Check
            Notify before you close.
          </div>
        </div>
      </Modal>
    </>
  );
}

function ContactList({ contacts }: { contacts: ClinicContact[] }) {
  if (!contacts.length) {
    return (
      <p className="small muted" style={{ lineHeight: 1.6 }}>
        No reachable numbers yet. Add them on the call tree page before you need them.
      </p>
    );
  }
  return (
    <div>
      {contacts.map((contact) => (
        <div className="contact-row" key={contact.id}>
          <div className="row" style={{ gap: 9 }}>
            <Phone size={13} style={{ color: 'var(--dim)' }} />
            <div>
              <div className="contact-name">{contact.name}</div>
              <div className="contact-role">{contact.role}</div>
            </div>
          </div>
          {contact.phone ? (
            <a className="contact-number" href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}>
              {contact.phone}
            </a>
          ) : (
            <a className="contact-number" href={contact.web} target="_blank" rel="noreferrer noopener">
              {webLabel(contact.web)}
            </a>
          )}
        </div>
      ))}
    </div>
  );
}

function getDaysToDeadline(discoveredAt: string, affected: number, fallback: number | null): number {
  if (affected <= 0) return 0;
  if (fallback !== null) return fallback;
  const d = new Date(discoveredAt);
  if (Number.isNaN(d.getTime())) return 0;
  return daysBetween(new Date(d.getTime() + 60 * 86_400_000), new Date());
}

function DeclareModal({
  open,
  onClose,
  symptoms,
  toggleSymptom,
  detectedAt,
  setDetectedAt,
  location,
  setLocation,
  mode,
  setMode,
  severity,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  symptoms: string[];
  toggleSymptom: (id: string) => void;
  detectedAt: string;
  setDetectedAt: (value: string) => void;
  location: string;
  setLocation: (value: string) => void;
  mode: 'live' | 'drill';
  setMode: (value: 'live' | 'drill') => void;
  severity: Severity;
  onSubmit: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      kicker="Declare an incident"
      title="Start the response clock."
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" icon={Siren} onClick={onSubmit} disabled={!symptoms.length}>
            {mode === 'drill' ? 'Declare drill' : 'Declare incident'}
          </Button>
        </>
      }
    >
      <div className="banner warn" style={{ marginBottom: 16 }}>
        <TriangleAlert size={15} />
        <div>
          <span className="banner-title">Declaring does not send anything.</span>
          It starts a local, timestamped record and unlocks the isolation, continuity and notification
          work. You can reset it later.
        </div>
      </div>

      <div className="segmented" style={{ marginBottom: 16 }}>
        <button
          type="button"
          className={mode === 'live' ? 'active' : undefined}
          onClick={() => setMode('live')}
        >
          <Siren size={13} /> Real incident
        </button>
        <button
          type="button"
          className={mode === 'drill' ? 'active' : undefined}
          onClick={() => setMode('drill')}
        >
          <ShieldCheck size={13} /> Training drill
        </button>
      </div>

      <div className="field-grid">
        <Field label="When was it first noticed?" hint="The 60-day HIPAA clock starts at discovery, not when the forensic report lands.">
          <input
            className="input"
            type="datetime-local"
            value={detectedAt}
            onChange={(event) => setDetectedAt(event.target.value)}
          />
        </Field>
        <Field label="Where is the clinic?">
          <input
            className="input"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            placeholder="Main clinic"
          />
        </Field>
      </div>

      <div className="divider" style={{ margin: '18px 0' }} />
      <div className="row-between" style={{ marginBottom: 10 }}>
        <div className="eyebrow">Symptoms observed</div>
        <Pill tone={severity === 'critical' || severity === 'high' ? 'danger' : severity === 'moderate' ? 'warn' : 'muted'}>
          {severityLabel(severity).label}
        </Pill>
      </div>
      <div className="grid-2" style={{ gap: '10px 18px' }}>
        {SYMPTOMS.filter((s) => s.id !== 'none').map((symptom) => (
          <CheckRow
            key={symptom.id}
            checked={symptoms.includes(symptom.id)}
            onChange={() => toggleSymptom(symptom.id)}
            title={symptom.label}
          />
        ))}
      </div>
      <div className="banner danger" style={{ marginTop: 16 }}>
        <TriangleAlert size={15} />
        <div>
          If a ransom note or encrypted files are present, presume ransomware now. Do not reboot the
          machine. Do not pay. Protect the backups before anything else.
        </div>
      </div>
    </Modal>
  );
}
