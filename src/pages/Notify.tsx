import { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  Download,
  ExternalLink,
  FileText,
  Info,
  MapPin,
  Pencil,
  Printer,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Siren,
  X,
} from 'lucide-react';
import type { Entity, Notice, RiskFactor, RouteName } from '../lib/types';
import { useStore } from '../lib/store';
import { PHI_TYPES, US_STATES } from '../lib/data';
import {
  assessRisk,
  breachRegisterCsv,
  businessAssociateNotice,
  evaluateObligations,
  getOuterDeadline,
  hhsRecord,
  individualLetter,
  internalBrief,
  mediaStatement,
  notificationTimeline,
  substituteNotice,
  type Obligation,
  type ObligationState,
} from '../lib/hipaa';
import {
  daysBetween,
  downloadFile,
  formatDate,
  formatDateLong,
  formatDateTime,
  fromLocalInput,
  localInputValue,
} from '../lib/utils';
import { printHtmlDocument, printTextDocument, htmlEscape } from '../lib/print';
import {
  Button,
  CheckRow,
  CopyButton,
  Field,
  Modal,
  PageHead,
  Pill,
  SectionTitle,
  useNow,
} from '../components/ui';

type DocId = 'individual' | 'substitute' | 'media' | 'hhs' | 'ba' | 'internal';
type FilingField =
  | 'individualsNotifiedAt'
  | 'hhsSubmittedAt'
  | 'mediaNotifiedAt'
  | 'coveredEntityNotifiedAt'
  | 'leContactedAt';

const FILING_FIELDS: Record<string, FilingField> = {
  individuals: 'individualsNotifiedAt',
  hhs: 'hhsSubmittedAt',
  media: 'mediaNotifiedAt',
  'covered-entity': 'coveredEntityNotifiedAt',
  le: 'leContactedAt',
};

const STATE_LABELS: Record<ObligationState, { label: string; tone: 'safe' | 'warn' | 'danger' | 'info' | 'violet' | 'muted' }> = {
  due: { label: 'Due', tone: 'warn' },
  met: { label: 'Filed', tone: 'safe' },
  overdue: { label: 'Overdue', tone: 'danger' },
  review: { label: 'Review', tone: 'info' },
  annual: { label: 'Annual log', tone: 'info' },
  advisory: { label: 'Guidance', tone: 'muted' },
};

const RISK_OPTIONS: Array<{ value: RiskFactor; label: string }> = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

/** Date input helper: store ISO, display YYYY-MM-DD without timezone drift. */
function dateValue(iso: string): string {
  return iso ? iso.slice(0, 10) : '';
}

function inputToIso(value: string): string {
  if (!value) return '';
  const parsed = new Date(`${value}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
}

export function Notify({ navigate }: { navigate: (route: RouteName) => void }) {
  const { app, setNotice, setEntity, pushToast } = useStore();
  const now = useNow(60_000);
  const [docId, setDocId] = useState<DocId>('individual');
  const [entityOpen, setEntityOpen] = useState(false);
  const [statesOpen, setStatesOpen] = useState(false);

  const notice = app.notice;
  const entity = app.entity;
  const incident = app.incident;
  const today = new Date(now);

  const obligations = useMemo(() => evaluateObligations(notice, today), [notice, now]);
  const due = getOuterDeadline(notice);
  const daysLeft = due ? daysBetween(due, today) : null;
  const risk = assessRisk(notice);
  const filedCount = obligations.filter((o) => o.state === 'met').length;
  const overdue = obligations.filter((o) => o.state === 'overdue').length;
  const openCount = obligations.filter((o) => o.state === 'due' || o.state === 'review').length;
  const step1Done = Boolean(notice.discoveredAt && notice.affected > 0 && notice.states.length);
  const step2Done = notice.phiTypes.length > 0;
  const step3Done = Boolean(notice.individualsNotifiedAt || notice.hhsSubmittedAt || notice.mediaNotifiedAt);
  const missingEntity = !entity.name || !entity.address || !entity.privacyOfficer || !entity.phone;

  const incidentSummary = useMemo(() => {
    const symptoms = incident.symptoms.length
      ? `Reported symptoms: ${incident.symptoms.join(', ')}.`
      : 'Suspected ransomware intrusion affecting clinic systems.';
    const detection = incident.detectedAt
      ? `Detected ${formatDateTime(incident.detectedAt)} at ${incident.location}.`
      : '';
    return [symptoms, detection, incident.notes].filter(Boolean).join(' ');
  }, [incident]);

  const docs = useMemo(
    () => [
      {
        id: 'individual' as DocId,
        label: 'Individual notice',
        file: 'individual-notice',
        description: 'Mail-ready patient letter with every required HIPAA element.',
        text: individualLetter(entity, notice),
      },
      {
        id: 'substitute' as DocId,
        label: 'Substitute notice',
        file: 'substitute-notice',
        description: 'For individuals whose contact information is insufficient or out of date.',
        text: substituteNotice(entity, notice),
      },
      {
        id: 'media' as DocId,
        label: 'Media statement',
        file: 'media-statement',
        description: 'Press release for 500+ residents of a state — 45 CFR 164.406.',
        text: mediaStatement(entity, notice),
      },
      {
        id: 'hhs' as DocId,
        label: 'HHS working record',
        file: 'hhs-breach-record',
        description: 'Facts, risk analysis and notification status for the OCR portal.',
        text: hhsRecord(entity, notice, incidentSummary),
      },
      {
        id: 'ba' as DocId,
        label: 'Business associate notice',
        file: 'business-associate-notice',
        description: 'Required if you are a business associate notifying a covered entity.',
        text: businessAssociateNotice(entity, notice),
      },
      {
        id: 'internal' as DocId,
        label: 'Internal incident brief',
        file: 'internal-incident-brief',
        description: 'Privileged working brief for leadership and counsel.',
        text: internalBrief(entity, notice, incidentSummary),
      },
    ],
    [entity, notice, incidentSummary],
  );

  const activeDoc = docs.find((doc) => doc.id === docId) || docs[0];

  function updateFiling(id: string, value: string) {
    const field = FILING_FIELDS[id];
    if (!field) return;
    setNotice({ [field]: value } as Partial<Notice>);
  }

  function printPacket() {
    try {
      const applicable = docs.filter((doc) => {
        if (doc.id === 'substitute') return false;
        if (doc.id === 'media') return notice.largestStateAffected >= 500;
        if (doc.id === 'ba') return notice.role === 'business-associate';
        // The internal brief is privileged working product, not an outbound notice.
        if (doc.id === 'internal') return false;
        return true;
      });
      const html = applicable
        .map(
          (doc) =>
            `<div class="letter-text" style="page-break-after:always">${htmlEscape(doc.text)}</div>`,
        )
        .join('');
      printHtmlDocument('Notification packet', html);
    } catch {
      pushToast('Could not open the print view in this browser.', 'error');
    }
  }

  function printDoc() {
    try {
      printTextDocument(activeDoc.label, activeDoc.text);
    } catch {
      pushToast('Could not open the print view in this browser.', 'error');
    }
  }

  function exportRegister() {
    downloadFile(
      `breach-register-${new Date().toISOString().slice(0, 10)}.csv`,
      breachRegisterCsv(app),
      'text/csv',
    );
    pushToast('Breach register exported.', 'ok');
  }

  const deadlineLabel =
    daysLeft === null
      ? '—'
      : daysLeft < 0
        ? `${Math.abs(daysLeft)}`
        : `${daysLeft}`;

  return (
    <>
      <PageHead
        icon={<FileText size={24} strokeWidth={1.9} />}
        tone="amber"
        kicker="04 · Notify"
        title="The 60-day clock is already running."
        sub="Discovery starts the federal clock — not the end of the forensic report. Enter what you know, see what is triggered, and draft every notice from the same facts."
        actions={
          <>
            <Button variant="ghost" icon={Download} onClick={exportRegister}>
              Register (CSV)
            </Button>
            <Button variant="secondary" icon={Printer} onClick={printPacket}>
              Print packet
            </Button>
          </>
        }
      />

      {incident.status === 'idle' && (
        <div className="banner info" style={{ marginBottom: 16 }}>
          <Info size={15} />
          <div className="grow">
            <span className="banner-title">No incident is declared.</span>
            You can still build a notification file from a real past event, but the live clock and
            incident record stay disconnected. Declare an incident to link them.
          </div>
          <Button size="sm" variant="ghost" icon={Siren} onClick={() => navigate('command')}>
            Command
          </Button>
        </div>
      )}

      {overdue > 0 && (
        <div className="banner danger" style={{ marginBottom: 16 }}>
          <ShieldAlert size={15} />
          <div>
            <span className="banner-title">{`${overdue} obligation${overdue === 1 ? '' : 's'} overdue.`}</span>
            HIPAA requires notice without unreasonable delay. Contact counsel now and document why the
            deadline was missed.
          </div>
        </div>
      )}

      <div className="notify-layout">
        <div className="stack-lg">
          {/* ------------------------------ step 1 ------------------------------ */}
          <section className="card pad-lg">
            <div className={`step-block ${step1Done ? 'done' : 'active'}`} style={{ paddingBottom: 0 }}>
              <div className="step-num-big">{step1Done ? <Check size={12} /> : '1'}</div>
              <h3>What happened, and when did you know?</h3>
              <p className="step-desc">
                Use the day the clinic first knew — or should reasonably have known — not the day the
                forensic report arrives. That date drives every deadline below.
              </p>

              <div className="field-grid">
                <Field
                  label="Date of discovery"
                  hint="The federal outer limit is 60 days after this date."
                >
                  <input
                    className="input"
                    type="datetime-local"
                    value={localInputValue(notice.discoveredAt)}
                    onChange={(event) => setNotice({ discoveredAt: fromLocalInput(event.target.value) })}
                  />
                </Field>
                <Field label="Individuals affected" hint="Estimate now; refine as the investigation develops.">
                  <input
                    className="input"
                    type="number"
                    min={0}
                    value={notice.affected || ''}
                    placeholder="0"
                    onChange={(event) =>
                      setNotice({ affected: Math.max(0, Number(event.target.value) || 0) })
                    }
                  />
                </Field>
                <Field
                  label="Largest count in one state"
                  hint="HIPAA media notice applies at 500+ residents of a single state — not 500 nationwide."
                >
                  <input
                    className="input"
                    type="number"
                    min={0}
                    value={notice.largestStateAffected || ''}
                    placeholder="0"
                    onChange={(event) =>
                      setNotice({
                        largestStateAffected: Math.max(0, Number(event.target.value) || 0),
                      })
                    }
                  />
                </Field>
                <Field label="Your role">
                  <select
                    className="select"
                    value={notice.role}
                    onChange={(event) =>
                      setNotice({ role: event.target.value as Notice['role'] })
                    }
                  >
                    <option value="covered">Covered entity (clinic / practice)</option>
                    <option value="business-associate">Business associate (vendor / billing)</option>
                  </select>
                </Field>
                <Field
                  label="Affected states"
                  hint="A state triggers its own breach law and, at 500+ residents, HIPAA media notice."
                >
                  <div className="row wrap" style={{ gap: 6 }}>
                    {notice.states.length === 0 && <span className="small dim">None selected</span>}
                    {notice.states.map((state) => (
                      <button
                        type="button"
                        className="pill clickable"
                        key={state}
                        onClick={() =>
                          setNotice({ states: notice.states.filter((item) => item !== state) })
                        }
                        aria-label={`Remove ${state}`}
                      >
                        {state} <X size={9} />
                      </button>
                    ))}
                    <Button size="sm" variant="quiet" icon={MapPin} onClick={() => setStatesOpen(true)}>
                      {notice.states.length ? 'Edit' : 'Select'}
                    </Button>
                  </div>
                </Field>
              </div>

              <div style={{ marginTop: 16 }}>
                <CheckRow
                  checked={notice.lawEnforcement}
                  onChange={() => setNotice({ lawEnforcement: !notice.lawEnforcement })}
                  title="Law enforcement has been contacted"
                  detail="Record the agency and case number. A request to delay notice must be documented, and it does not automatically pause the 60-day clock."
                />
                {notice.lawEnforcement && (
                  <div style={{ maxWidth: 240, marginTop: 10 }}>
                    <Field label="Date contacted">
                      <input
                        className="input sm"
                        type="date"
                        value={dateValue(notice.leContactedAt)}
                        onChange={(event) => setNotice({ leContactedAt: inputToIso(event.target.value) })}
                      />
                    </Field>
                  </div>
                )}
              </div>

              <div className="banner warn" style={{ marginTop: 16 }}>
                <Scale size={15} />
                <div>
                  <span className="banner-title">The deadline is an outer limit, not a target.</span>
                  HIPAA requires notice “without unreasonable delay.” Waiting until day 59 because the
                  investigation is incomplete is a common and expensive mistake.
                </div>
              </div>
            </div>
          </section>

          {/* ------------------------------ step 2 ------------------------------ */}
          <section className="card pad-lg">
            <div className={`step-block ${step2Done ? 'done' : ''}`} style={{ paddingBottom: 0 }}>
              <div className="step-num-big">{step2Done ? <Check size={12} /> : '2'}</div>
              <h3>What data was involved?</h3>
              <p className="step-desc">
                The type of PHI and the likelihood it was actually acquired decide how hard you must
                push on notification. Select everything the investigation has confirmed.
              </p>

              <div className="grid-2" style={{ gap: '10px 20px' }}>
                {PHI_TYPES.map((type) => (
                  <CheckRow
                    key={type.id}
                    checked={notice.phiTypes.includes(type.id)}
                    onChange={() =>
                      setNotice({
                        phiTypes: notice.phiTypes.includes(type.id)
                          ? notice.phiTypes.filter((item) => item !== type.id)
                          : [...notice.phiTypes, type.id],
                      })
                    }
                    title={type.label}
                  />
                ))}
              </div>

              <div className="field-grid" style={{ marginTop: 20 }}>
                <Field label="Was the PHI encrypted at rest?" hint="Encryption can create a safe harbor only if the key was not compromised.">
                  <select
                    className="select"
                    value={notice.encryption}
                    onChange={(event) =>
                      setNotice({
                        encryption: event.target.value as Notice['encryption'],
                        encryptionConfirmedSafe:
                          event.target.value === 'yes' ? notice.encryptionConfirmedSafe : false,
                      })
                    }
                  >
                    <option value="unknown">Unknown / not yet determined</option>
                    <option value="no">No</option>
                    <option value="yes">Yes</option>
                  </select>
                </Field>
                {notice.encryption === 'yes' && (
                  <Field label="Safe harbor status">
                    <CheckRow
                      checked={notice.encryptionConfirmedSafe}
                      onChange={() =>
                        setNotice({ encryptionConfirmedSafe: !notice.encryptionConfirmedSafe })
                      }
                      title="The key was not compromised and encryption meets HHS guidance"
                      detail="Document who verified this. Do not rely on the safe harbor without evidence."
                    />
                  </Field>
                )}
              </div>

              <div className="divider" style={{ margin: '20px 0' }} />
              <div className="row-between" style={{ marginBottom: 12 }}>
                <div>
                  <div className="eyebrow">Four-factor risk assessment</div>
                  <p className="small muted" style={{ marginTop: 4 }}>
                    HHS presumes a breach unless you demonstrate a low probability of compromise.
                  </p>
                </div>
                <Pill tone={risk.level === 'high' ? 'danger' : risk.level === 'moderate' ? 'warn' : 'safe'}>
                  {risk.score}/8 · {risk.level}
                </Pill>
              </div>

              <div className="field-grid">
                <Field label="1 · Nature and extent of PHI">
                  <select
                    className="select"
                    value={notice.risk.nature}
                    onChange={(event) =>
                      setNotice({ risk: { ...notice.risk, nature: event.target.value as RiskFactor } })
                    }
                  >
                    {RISK_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.value === 'low'
                          ? 'Low — limited data, low re-identification risk'
                          : option.value === 'medium'
                            ? 'Medium — identifiable clinical or billing data'
                            : 'High — full record, SSN, or sensitive categories'}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="2 · The unauthorized recipient">
                  <select
                    className="select"
                    value={notice.risk.recipient}
                    onChange={(event) =>
                      setNotice({ risk: { ...notice.risk, recipient: event.target.value as RiskFactor } })
                    }
                  >
                    {RISK_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.value === 'low'
                          ? 'Low — known workforce member, contained internally'
                          : option.value === 'medium'
                            ? 'Medium — unknown, no evidence of misuse'
                            : 'High — criminal actor or public exposure'}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="3 · Was the PHI actually acquired or viewed?">
                  <select
                    className="select"
                    value={notice.risk.acquired}
                    onChange={(event) =>
                      setNotice({
                        risk: { ...notice.risk, acquired: event.target.value as Notice['risk']['acquired'] },
                      })
                    }
                  >
                    <option value="yes">Yes — evidence indicates access or acquisition</option>
                    <option value="unknown">Unknown — cannot determine yet</option>
                    <option value="no">No — access was not completed</option>
                  </select>
                </Field>
                <Field label="4 · Extent of risk mitigation">
                  <select
                    className="select"
                    value={notice.risk.mitigation}
                    onChange={(event) =>
                      setNotice({ risk: { ...notice.risk, mitigation: event.target.value as RiskFactor } })
                    }
                  >
                    {RISK_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.value === 'low'
                          ? 'Low — data still exposed, little containment'
                          : option.value === 'medium'
                            ? 'Medium — contained quickly, some uncertainty remains'
                            : 'High — data recovered or confirmed destroyed, no copy retained'}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label="Risk analysis notes"
                  className="span-2"
                  hint="What evidence supports each answer? Name the source. No patient identifiers."
                >
                  <textarea
                    className="textarea"
                    value={notice.risk.notes}
                    onChange={(event) => setNotice({ risk: { ...notice.risk, notes: event.target.value } })}
                    placeholder="Facts, forensic findings, who verified them. Do not fill gaps with assumptions."
                  />
                </Field>
              </div>

              <div
                className="card pad-sm"
                style={{
                  marginTop: 16,
                  borderColor:
                    risk.level === 'high'
                      ? 'rgba(255,95,109,.32)'
                      : risk.level === 'moderate'
                        ? 'rgba(242,180,76,.28)'
                        : 'rgba(52,217,176,.26)',
                  background:
                    risk.level === 'high'
                      ? 'rgba(255,95,109,.06)'
                      : risk.level === 'moderate'
                        ? 'rgba(242,180,76,.06)'
                        : 'rgba(52,217,176,.05)',
                }}
              >
                <div className="row-between">
                  <strong style={{ fontSize: 13 }}>{risk.headline}</strong>
                  <div className={`risk-scale ${risk.level}`} style={{ width: 130 }}>
                    {Array.from({ length: 8 }).map((_, index) => (
                      <i
                        key={index}
                        className={`${index < risk.score ? 'on' : ''} ${risk.level}`}
                      />
                    ))}
                  </div>
                </div>
                <p className="small muted" style={{ marginTop: 8, lineHeight: 1.6 }}>{risk.body}</p>
                {risk.safeHarbor && (
                  <div className="banner safe" style={{ marginTop: 12 }}>
                    <ShieldCheck size={15} />
                    <div>
                      <span className="banner-title">Possible encryption safe harbor.</span>
                      If the PHI was encrypted to HHS guidance and the key was not compromised, the
                      data may not be “unsecured” and notification may not be required. Confirm with
                      counsel and document the evidence before relying on this.
                    </div>
                  </div>
                )}
                {notice.encryption === 'yes' && !notice.encryptionConfirmedSafe && (
                  <div className="banner warn" style={{ marginTop: 12 }}>
                    <ShieldAlert size={15} />
                    <div>
                      Encryption alone is not a safe harbor. You must confirm the key was not
                      compromised. Until then, assume notice is required.
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* ------------------------------ step 3 ------------------------------ */}
          <section className="card pad-lg">
            <div className={`step-block ${step3Done ? 'done' : ''}`} style={{ paddingBottom: 0 }}>
              <div className="step-num-big">{step3Done ? <Check size={12} /> : '3'}</div>
              <h3>What must be filed — and by when?</h3>
              <p className="step-desc">
                The engine applies the 60-day outer limit and the 500-individual threshold. Record the
                date each notice actually went out; the status updates automatically.
              </p>

              <div className="stack-sm">
                {obligations.map((obligation) => (
                  <ObligationCard
                    key={obligation.id}
                    obligation={obligation}
                    notice={notice}
                    onFile={(value) => updateFiling(obligation.id, value)}
                  />
                ))}
              </div>

              <div className="row wrap" style={{ marginTop: 14, gap: 14 }}>
                <a
                  className="link small row"
                  href="https://www.hhs.gov/hipaa/for-professionals/breach-notification/index.html"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  HHS OCR breach notification <ExternalLink size={11} />
                </a>
                <a
                  className="link small row"
                  href="https://www.cisa.gov/stopransomware"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  CISA ransomware reporting <ExternalLink size={11} />
                </a>
              </div>
            </div>
          </section>

          {/* ------------------------------ step 4 ------------------------------ */}
          <section className="card pad-lg" id="notify-drafts">
            <div className={`step-block ${notice.finalized ? 'done' : ''}`} style={{ paddingBottom: 0 }}>
              <div className="step-num-big">{notice.finalized ? <Check size={12} /> : '4'}</div>
              <h3>Draft the notices.</h3>
              <p className="step-desc">
                Every draft is generated from the facts above. Placeholders in brackets still need a
                human. Have counsel review before anything is mailed or posted.
              </p>

              {missingEntity && (
                <div className="banner warn" style={{ marginBottom: 14 }}>
                  <Pencil size={15} />
                  <div className="grow">
                    <span className="banner-title">Finish the practice details first.</span>
                    Legal notices need the entity name, address, privacy officer and a contact number.
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => setEntityOpen(true)}>
                    Edit details
                  </Button>
                </div>
              )}

              <div className="doc-tabs">
                {docs.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    className={doc.id === docId ? 'doc-tab active' : 'doc-tab'}
                    onClick={() => setDocId(doc.id)}
                  >
                    {doc.label}
                  </button>
                ))}
              </div>

              <div className="row-between" style={{ marginBottom: 10, gap: 8 }}>
                <p className="tiny dim" style={{ maxWidth: '55ch' }}>{activeDoc.description}</p>
                <div className="row" style={{ gap: 6 }}>
                  <CopyButton text={activeDoc.text} label="Copy" />
                  <Button size="sm" variant="ghost" icon={Download} onClick={() => downloadFile(`${activeDoc.file}.txt`, activeDoc.text)}>
                    Download
                  </Button>
                  <Button size="sm" variant="ghost" icon={Printer} onClick={printDoc}>
                    Print
                  </Button>
                </div>
              </div>

              <pre className="doc-preview">{activeDoc.text}</pre>

              <div style={{ marginTop: 16 }}>
                <CheckRow
                  checked={notice.finalized}
                  onChange={() => setNotice({ finalized: !notice.finalized })}
                  title="Legal review and factual accuracy confirmed"
                  detail="Counsel has reviewed the packet, the affected count and the state obligations. Drafts are ready to send."
                />
              </div>

              <div className="banner warn" style={{ marginTop: 14 }}>
                <Scale size={15} />
                <div>
                  <span className="banner-title">Drafting aid, not legal advice.</span>
                  The 60-day limit, the five required elements and the 500-person threshold are federal
                  requirements. State deadlines, content rules and regulator portals vary — verify each
                  one before filing.
                </div>
              </div>
            </div>
          </section>

          {/* ------------------------------ step 5 ------------------------------ */}
          <section className="card pad-lg">
            <div className="step-block" style={{ paddingBottom: 0 }}>
              <div className="step-num-big">5</div>
              <h3>Prove it later.</h3>
              <p className="step-desc">
                HIPAA requires documentation supporting your notification decisions for six years.
                Export the register and file it with the incident record.
              </p>

              <div className="timeline">
                {notificationTimeline(notice).map((item) => (
                  <div className="timeline-item" key={item.label}>
                    <span className="tl-time">{item.date ? formatDate(item.date) : '—'}</span>
                    <span className={item.date && item.date.getTime() < now ? 'tl-dot ok' : 'tl-dot hot'} />
                    <span className="tl-text">
                      <strong style={{ color: 'var(--ink-2)' }}>{item.label}</strong> · {item.hint}
                    </span>
                  </div>
                ))}
              </div>

              <Field
                label="Filing notes"
                hint="Record state portals, confirmation numbers, the officer you spoke to, and any law-enforcement delay. No patient identifiers."
                className="mt-16"
              >
                <textarea
                  className="textarea"
                  value={notice.notes}
                  onChange={(event) => setNotice({ notes: event.target.value })}
                  placeholder="e.g. 10/24 — CA AG portal confirmation #A-12345; state counsel advised notice within 30 days."
                />
              </Field>

              <div className="hero-actions" style={{ marginTop: 14 }}>
                <Button variant="secondary" icon={Download} onClick={exportRegister}>
                  Export breach register
                </Button>
                <Button
                  variant="ghost"
                  icon={FileText}
                  onClick={() => {
                    setDocId('internal');
                    document
                      .getElementById('notify-drafts')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                >
                  Open internal brief
                </Button>
              </div>
            </div>
          </section>
        </div>

        {/* ------------------------------ sidebar ------------------------------ */}
        <aside className="stack-lg sticky-side">
          <div className="deadline-hero">
            <div className="row-between">
              <div className="dh-label">Federal outer limit</div>
              <Pill tone={overdue ? 'danger' : daysLeft !== null && daysLeft <= 14 ? 'warn' : 'info'}>
                {notice.affected >= 500 ? '500+ threshold' : '60-day'}
              </Pill>
            </div>
            <div className="dh-num">{notice.affected > 0 ? deadlineLabel : '—'}</div>
            <div className="dh-sub">
              {notice.affected === 0
                ? 'Add the number of affected individuals to start the obligation calculation.'
                : daysLeft === null
                  ? 'Add a discovery date.'
                  : daysLeft < 0
                    ? `days past the deadline. Notify now and document the delay.`
                    : `days left to notify individuals${notice.affected >= 500 ? ' and HHS' : ' and log with HHS'}${notice.largestStateAffected >= 500 ? '; media notice also triggered.' : '.'}`}
            </div>
            <div className="progress warm" style={{ marginTop: 12 }}>
              <span
                style={{
                  width: `${Math.min(100, Math.max(0, ((60 - Math.max(0, daysLeft ?? 60)) / 60) * 100))}%`,
                }}
              />
            </div>
            <div className="row-between tiny mono dim" style={{ marginTop: 8 }}>
              <span>{formatDate(notice.discoveredAt)}</span>
              <span>{due ? formatDate(due) : 'No due date'}</span>
            </div>
          </div>

          <section className="card pad">
            <div className="row-between" style={{ marginBottom: 12 }}>
              <div className="eyebrow">Obligation status</div>
              <Pill tone={overdue ? 'danger' : openCount ? 'warn' : 'safe'}>
                {overdue ? 'Action needed' : openCount ? 'In progress' : 'All clear'}
              </Pill>
            </div>
            <div className="grid-2" style={{ gap: 10 }}>
              <div>
                <div className="stat-value" style={{ fontSize: 22 }}>{filedCount}</div>
                <div className="stat-label">Filed</div>
              </div>
              <div>
                <div className="stat-value" style={{ fontSize: 22, color: overdue ? 'var(--danger)' : undefined }}>
                  {overdue}
                </div>
                <div className="stat-label">Overdue</div>
              </div>
              <div>
                <div className="stat-value" style={{ fontSize: 22 }}>{openCount}</div>
                <div className="stat-label">Open</div>
              </div>
              <div>
                <div className="stat-value" style={{ fontSize: 22 }}>{risk.level}</div>
                <div className="stat-label">Risk level</div>
              </div>
            </div>
          </section>

          <section className="card pad">
            <SectionTitle kicker="45 CFR 164.404(b)" title="Every notice must contain" />
            <ul className="mini-list">
              {[
                'Description of what happened, including dates',
                'Types of unsecured PHI involved',
                'Steps individuals should take to protect themselves',
                'What you are doing to investigate and mitigate',
                'Contact procedures: toll-free number, email, website, address',
              ].map((item) => (
                <li className="mini-row" key={item}>
                  <span className="ok">
                    <Check size={9} strokeWidth={3} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <p className="tiny dim" style={{ marginTop: 10 }}>
              Media notices must contain the same elements. Substitute notices are for insufficient or
              out-of-date contact information.
            </p>
          </section>

          <section className="card pad">
            <div className="row-between" style={{ marginBottom: 10 }}>
              <div className="eyebrow">On the record</div>
              <Button size="sm" variant="quiet" icon={Pencil} onClick={() => setEntityOpen(true)}>
                Edit
              </Button>
            </div>
            <div className="small" style={{ fontWeight: 550 }}>{entity.name || 'Practice name missing'}</div>
            <div className="tiny muted" style={{ marginTop: 3, lineHeight: 1.6 }}>
              {[entity.address, entity.city, entity.state, entity.zip].filter(Boolean).join(', ') || 'Address missing'}
            </div>
            <div className="hairline" style={{ margin: '10px 0' }} />
            <div className="row-between tiny">
              <span className="muted">Privacy officer</span>
              <span>{entity.privacyOfficer || '—'}</span>
            </div>
            <div className="row-between tiny" style={{ marginTop: 4 }}>
              <span className="muted">Phone</span>
              <span className="mono">{entity.phone || '—'}</span>
            </div>
            <div className="row-between tiny" style={{ marginTop: 4 }}>
              <span className="muted">Toll-free</span>
              <span className="mono">{entity.tollFree || '—'}</span>
            </div>
          </section>

          <div className="banner">
            <CalendarClock size={15} />
            <div>
              <span className="banner-title">Discovery is a legal term.</span>
              It is the first day the clinic knew or should have known — not the day the ransom note
              appeared, and not the day the report was finished.
            </div>
          </div>

          <div className="banner warn">
            <Scale size={15} />
            <div>
              <span className="banner-title">Counsel reviews, Beacon drafts.</span>
              State breach laws differ, and several are stricter than HIPAA. Verify every recipient
              before filing.
            </div>
          </div>
        </aside>
      </div>

      <EntityModal open={entityOpen} onClose={() => setEntityOpen(false)} entity={entity} onSave={setEntity} />
      <StatesModal
        open={statesOpen}
        onClose={() => setStatesOpen(false)}
        selected={notice.states}
        onToggle={(state) =>
          setNotice({
            states: notice.states.includes(state)
              ? notice.states.filter((item) => item !== state)
              : [...notice.states, state],
          })
        }
      />
    </>
  );
}

/* ------------------------------ obligation card --------------------------- */

function ObligationCard({
  obligation,
  notice,
  onFile,
}: {
  obligation: Obligation;
  notice: Notice;
  onFile: (value: string) => void;
}) {
  const meta = STATE_LABELS[obligation.state];
  const field = FILING_FIELDS[obligation.id];
  const value = field ? (notice[field] as string) : '';
  return (
    <div className={`obligation ${obligation.state}`}>
      <div className="obligation-head">
        <div>
          <h4>{obligation.title}</h4>
          <div className="agency">{obligation.agency}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <Pill tone={meta.tone}>{meta.label}</Pill>
          <div className="ob-due" style={{ marginTop: 6 }}>
            {obligation.due
              ? obligation.state === 'met' && obligation.metAt
                ? `filed ${formatDate(obligation.metAt)}`
                : `${formatDate(obligation.due)}${obligation.days !== null ? ` · ${obligation.days < 0 ? `${Math.abs(obligation.days)}d over` : `${obligation.days}d`}` : ''}`
              : 'No fixed date'}
          </div>
        </div>
      </div>
      <p className="ob-detail">{obligation.detail}</p>
      <div className="ob-rule">{obligation.rule}</div>
      {field && (
        <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
          <span className="field-label">Filed on</span>
          <input
            className="input sm"
            type="date"
            style={{ width: 150 }}
            value={dateValue(value)}
            onChange={(event) => onFile(inputToIso(event.target.value))}
            aria-label={`Date filed for ${obligation.title}`}
          />
          {value && (
            <Button
              size="sm"
              variant="quiet"
              icon={X}
              onClick={() => onFile('')}
            >
              Clear
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------- entity modal ---------------------------- */

function EntityModal({
  open,
  onClose,
  entity,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  entity: Entity;
  onSave: (patch: Partial<Entity>) => void;
}) {
  const [draft, setDraft] = useState<Entity>(entity);
  useEffect(() => {
    if (open) setDraft(entity);
  }, [open, entity]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      kicker="Legal notices"
      title="Practice details"
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            icon={Check}
            onClick={() => {
              onSave(draft);
              onClose();
            }}
          >
            Save details
          </Button>
        </>
      }
    >
      <p className="small muted" style={{ marginBottom: 16 }}>
        These details appear on every notice, letter and media statement. Use the legal entity name and
        a contact a patient can actually reach.
      </p>
      <div className="field-grid">
        <Field label="Legal entity name" className="span-2">
          <input className="input" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        </Field>
        <Field label="Entity type">
          <select
            className="select"
            value={draft.type}
            onChange={(event) => setDraft({ ...draft, type: event.target.value as Entity['type'] })}
          >
            <option value="practice">Medical practice</option>
            <option value="clinic">Clinic</option>
            <option value="dental">Dental office</option>
            <option value="pharmacy">Pharmacy</option>
            <option value="hospital">Hospital</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <Field label="Privacy officer">
          <input className="input" value={draft.privacyOfficer} onChange={(event) => setDraft({ ...draft, privacyOfficer: event.target.value })} />
        </Field>
        <Field label="Street address" className="span-2">
          <input className="input" value={draft.address} onChange={(event) => setDraft({ ...draft, address: event.target.value })} />
        </Field>
        <Field label="City">
          <input className="input" value={draft.city} onChange={(event) => setDraft({ ...draft, city: event.target.value })} />
        </Field>
        <Field label="State">
          <select className="select" value={draft.state} onChange={(event) => setDraft({ ...draft, state: event.target.value })}>
            {US_STATES.map(([code, name]) => (
              <option key={code} value={code}>{code} — {name}</option>
            ))}
          </select>
        </Field>
        <Field label="ZIP">
          <input className="input" value={draft.zip} onChange={(event) => setDraft({ ...draft, zip: event.target.value })} />
        </Field>
        <Field label="Main phone">
          <input className="input" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} />
        </Field>
        <Field label="Toll-free assistance line" hint="Required in the individual notice.">
          <input className="input" value={draft.tollFree} onChange={(event) => setDraft({ ...draft, tollFree: event.target.value })} />
        </Field>
        <Field label="Email">
          <input className="input" type="email" value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} />
        </Field>
        <Field label="Website">
          <input className="input" value={draft.website} onChange={(event) => setDraft({ ...draft, website: event.target.value })} />
        </Field>
        <Field label="Medical director">
          <input className="input" value={draft.director} onChange={(event) => setDraft({ ...draft, director: event.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

/* -------------------------------- states modal ---------------------------- */

function StatesModal({
  open,
  onClose,
  selected,
  onToggle,
}: {
  open: boolean;
  onClose: () => void;
  selected: string[];
  onToggle: (state: string) => void;
}) {
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (open) setQuery('');
  }, [open]);
  const list = US_STATES.filter(([code, name]) => {
    const q = query.trim().toLowerCase();
    return !q || code.toLowerCase().includes(q) || name.toLowerCase().includes(q);
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      kicker="State obligations"
      title="Where do affected patients live?"
      footer={<Button variant="secondary" onClick={onClose}>Done</Button>}
    >
      <p className="small muted" style={{ marginBottom: 12, lineHeight: 1.55 }}>
        Select every state with affected residents. Each has its own breach statute and attorney
        general portal — some require notice faster than the federal 60 days.
      </p>
      <input
        className="input"
        placeholder="Search states"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        aria-label="Search states"
      />
      <div className="state-grid" style={{ marginTop: 12 }}>
        {list.map(([code, name]) => (
          <button
            type="button"
            key={code}
            className={selected.includes(code) ? 'state-btn on' : 'state-btn'}
            onClick={() => onToggle(code)}
            title={name}
          >
            {code}
          </button>
        ))}
      </div>
      <div className="row wrap" style={{ marginTop: 12, gap: 6 }}>
        {selected.length ? (
          selected.map((state) => (
            <button type="button" className="pill clickable" key={state} onClick={() => onToggle(state)}>
              {state} <X size={9} />
            </button>
          ))
        ) : (
          <span className="tiny dim">No states selected</span>
        )}
      </div>
    </Modal>
  );
}
