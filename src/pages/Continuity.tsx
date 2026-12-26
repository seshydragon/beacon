import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ClipboardList,
  Download,
  FileJson,
  FileText,
  HeartPulse,
  Lock,
  LockOpen,
  Plus,
  Printer,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import type { Med, Patient, PatientStatus, RouteName, Vital } from '../lib/types';
import { useStore } from '../lib/store';
import { MED_ROUTES, ESI_LABELS } from '../lib/data';
import { ageFromDob } from '../lib/derive';
import {
  clockFromMs,
  downloadFile,
  elapsedMs,
  formatDate,
  formatDateTime,
  formatTime,
  fromLocalInput,
  localInputValue,
  toCsv,
  uid,
} from '../lib/utils';
import {
  allBlankForms,
  coverSheet,
  filledPatientLog,
  intakeForm,
  marForm,
  transferForm,
  vitalsForm,
} from '../lib/forms';
import { printHtmlDocument, printTextDocument } from '../lib/print';
import { Button, CopyButton, Empty, Field, Modal, PageHead, Pill, SectionTitle, useNow } from '../components/ui';
import { QRRelay } from '../components/QRRelay';

type Tab = 'patients' | 'paper' | 'relay';

const STATUS_LABEL: Record<PatientStatus, string> = {
  waiting: 'Waiting',
  treating: 'In treatment',
  discharged: 'Discharged',
  transferred: 'Transferred',
};

function ageLabel(dob: string): string {
  const age = ageFromDob(dob);
  return age === null ? 'Age —' : `${age} yrs`;
}

export function Continuity({ navigate }: { navigate: (route: RouteName) => void }) {
  const store = useStore();
  const {
    app,
    phiProtected,
    phiLocked,
    phiCount,
    unlockPhi,
    lockPhi,
    enablePhiProtection,
    disablePhiProtection,
    loadSamplePatients,
    clearPatients,
    deletePatient,
    addPatient,
    updatePatient,
  } = store;
  const now = useNow(1000);
  const [tab, setTab] = useState<Tab>('patients');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PatientStatus>('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [patientModal, setPatientModal] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [medFor, setMedFor] = useState<Patient | null>(null);
  const [vitalFor, setVitalFor] = useState<Patient | null>(null);
  const [protectOpen, setProtectOpen] = useState(false);
  const [disableOpen, setDisableOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearText, setClearText] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [unlockPin, setUnlockPin] = useState('');
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState('');

  useEffect(() => {
    if (phiLocked) {
      setPatientModal(false);
      setEditing(null);
      setMedFor(null);
      setVitalFor(null);
      setHandoffOpen(false);
    }
  }, [phiLocked]);

  const patients = app.patients;
  const incident = app.incident;
  const downtimeRunning = ['active', 'contained', 'recovering'].includes(incident.status);
  const downtime = downtimeRunning ? clockFromMs(elapsedMs(incident.detectedAt, now)) : 'Not running';
  const meds = patients.reduce((sum, p) => sum + p.meds.length, 0);
  const vitals = patients.reduce((sum, p) => sum + p.vitals.length, 0);
  const lastEntry = useMemo(() => {
    const times = patients.flatMap((p) => [
      p.createdAt,
      ...p.meds.map((m) => m.at),
      ...p.vitals.map((v) => v.at),
    ]);
    return times.sort().at(-1) || null;
  }, [patients]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return patients
      .filter((patient) => statusFilter === 'all' || patient.status === statusFilter)
      .filter((patient) => {
        if (!query) return true;
        return [patient.name, patient.mrn, patient.complaint, patient.clinician]
          .join(' ')
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) => {
        if (a.esi !== b.esi) return a.esi - b.esi;
        return new Date(b.arriveAt).getTime() - new Date(a.arriveAt).getTime();
      });
  }, [patients, search, statusFilter]);

  const counts = useMemo(() => {
    const base: Record<PatientStatus, number> = { waiting: 0, treating: 0, discharged: 0, transferred: 0 };
    for (const patient of patients) base[patient.status] += 1;
    return base;
  }, [patients]);

  function loadDemo() {
    if (
      patients.length &&
      !window.confirm('Loading the demo shift replaces the current patient log. Continue?')
    ) {
      return;
    }
    loadSamplePatients();
  }

  async function handleUnlock() {
    setUnlockBusy(true);
    setUnlockError('');
    try {
      await unlockPhi(unlockPin);
      setUnlockPin('');
    } catch (error) {
      setUnlockError(error instanceof Error ? error.message : 'Could not unlock the log.');
    } finally {
      setUnlockBusy(false);
    }
  }

  function exportPatientsCsv() {
    const rows: Array<Array<string | number>> = [
      ['Arrived', 'Name', 'DOB', 'Age', 'MRN', 'ESI', 'Complaint', 'Allergies', 'Clinician', 'Room', 'Status', 'Meds', 'Last vitals', 'Notes'],
      ...patients.map((p) => [
        formatDateTime(p.arriveAt),
        p.name,
        p.dob,
        ageLabel(p.dob),
        p.mrn,
        p.esi,
        p.complaint,
        p.allergies,
        p.clinician,
        p.room,
        STATUS_LABEL[p.status],
        p.meds.map((m) => `${formatTime(m.at)} ${m.drug} ${m.dose} ${m.route}`).join(' | '),
        p.vitals[0]
          ? `${formatTime(p.vitals[0].at)} BP ${p.vitals[0].bp} HR ${p.vitals[0].hr} RR ${p.vitals[0].rr} T ${p.vitals[0].temp} SpO2 ${p.vitals[0].spo2}`
          : '',
        p.notes,
      ]),
    ];
    downloadFile(`beacon-patient-log-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows), 'text/csv');
  }

  function exportMarCsv() {
    const rows: Array<Array<string | number>> = [
      ['Patient', 'MRN', 'Time', 'Drug', 'Dose', 'Route', 'Given by', 'Witness', 'Note'],
      ...patients.flatMap((p) =>
        p.meds.map((m) => [p.name, p.mrn, formatDateTime(m.at), m.drug, m.dose, m.route, m.by, m.witness || '', m.note || '']),
      ),
    ];
    downloadFile(`beacon-mar-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows), 'text/csv');
  }

  function exportJson() {
    downloadFile(
      `beacon-downtime-log-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          entity: app.entity.name,
          incident: { detectedAt: incident.detectedAt, status: incident.status },
          patients,
        },
        null,
        2,
      ),
      'application/json',
    );
  }

  function printLog() {
    try {
      printHtmlDocument('Downtime patient log', filledPatientLog(patients, app.entity));
    } catch {
      store.pushToast('Could not open the print view in this browser.', 'error');
    }
  }

  function printKit() {
    try {
      printHtmlDocument('Downtime paper kit', allBlankForms(app.entity, incident));
    } catch {
      store.pushToast('Could not open the print view in this browser.', 'error');
    }
  }

  function printOne(label: string, html: string) {
    try {
      printHtmlDocument(label, html);
    } catch {
      store.pushToast('Could not open the print view in this browser.', 'error');
    }
  }

  const handoffText = useMemo(() => buildHandoff(app, downtime), [app, downtime]);

  if (phiProtected && phiLocked) {
    return (
      <>
        <PageHead
        icon={<ClipboardList size={24} strokeWidth={1.9} />}
        tone="safe"
          kicker="03 · Continuity"
          title="The patient log is sealed."
          sub={`${phiCount} downtime record${phiCount === 1 ? '' : 's'} are encrypted on this device. Enter the passphrase to open the clinical record.`}
          actions={
            <Button variant="ghost" onClick={() => navigate('command')}>
              Command
            </Button>
          }
        />
        <div className="lock-gate">
          <div className="lock-icon">
            <Lock size={21} />
          </div>
          <h2>Unlock the downtime log</h2>
          <p>
            The passphrase is never stored. The key is destroyed when the log locks, after ten minutes
            without activity, or when this tab is closed.
          </p>
          <form
            className="lock-form"
            onSubmit={(event) => {
              event.preventDefault();
              void handleUnlock();
            }}
          >
            <Field label="Passphrase">
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                value={unlockPin}
                onChange={(event) => setUnlockPin(event.target.value)}
                autoFocus
              />
            </Field>
            <Button type="submit" variant="primary" block icon={Unlock} disabled={unlockBusy || !unlockPin}>
              {unlockBusy ? 'Decrypting…' : 'Unlock log'}
            </Button>
          </form>
          {unlockError && (
            <p className="small danger-text" style={{ marginTop: 10 }}>
              {unlockError}
            </p>
          )}
          <div className="banner warn" style={{ marginTop: 20, textAlign: 'left' }}>
            <ShieldAlert size={15} />
            <div>
              There is no recovery key. If the passphrase is lost, the encrypted records cannot be
              opened by anyone — including us. Your printed charts remain the record.
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHead
        icon={<ClipboardList size={24} strokeWidth={1.9} />}
        tone="safe"
        kicker="03 · Continuity"
        title="The chart is paper now. Treat it like one."
        sub="Track every patient, dose and vital sign while the EHR is down. Print the paper kit before the printer dies, and reconcile every entry when the system returns."
        actions={
          <>
            <Button variant="ghost" icon={Printer} onClick={printKit}>
              Print kit
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => setPatientModal(true)}>
              Add patient
            </Button>
          </>
        }
      />

      {!phiProtected ? (
        <div className="phi-banner" style={{ borderColor: 'rgba(242,180,76,.28)', background: 'rgba(242,180,76,.06)' }}>
          <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
            <ShieldAlert size={16} style={{ color: 'var(--amber)', flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong style={{ color: 'var(--ink)' }}>Patient records are kept in memory only.</strong>
              <div className="tiny muted" style={{ marginTop: 2 }}>
                They are not saved to this device. Encrypt the log with a passphrase you control to
                keep records across reloads — no account, no recovery, no cloud.
              </div>
            </div>
          </div>
          <Button variant="secondary" size="sm" icon={Lock} onClick={() => setProtectOpen(true)}>
            Encrypt log
          </Button>
        </div>
      ) : (
        <div className="phi-banner">
          <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
            <ShieldCheck size={16} style={{ color: 'var(--mint)', flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong style={{ color: 'var(--ink)' }}>Encrypted at rest with AES-256-GCM.</strong>
              <div className="tiny muted" style={{ marginTop: 2 }}>
                Passphrase-derived key kept in memory only · auto-locks after 10 minutes idle · no
                server copy.
              </div>
            </div>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <Button variant="quiet" size="sm" icon={Lock} onClick={lockPhi}>
              Lock now
            </Button>
            <Button variant="quiet" size="sm" onClick={() => setDisableOpen(true)}>
              Turn off
            </Button>
          </div>
        </div>
      )}

      <div className="segmented" style={{ margin: '18px 0' }}>
        <button type="button" className={tab === 'patients' ? 'active' : undefined} onClick={() => setTab('patients')}>
          <ClipboardList size={13} /> Patient log
          <span className="count mono tiny dim">{phiCount}</span>
        </button>
        <button type="button" className={tab === 'paper' ? 'active' : undefined} onClick={() => setTab('paper')}>
          <Printer size={13} /> Paper kit
        </button>
        <button type="button" className={tab === 'relay' ? 'active' : undefined} onClick={() => setTab('relay')}>
          <QrCode size={13} /> Air-gap relay
        </button>
      </div>

      {tab === 'patients' && (
        <div className="split">
          <div className="stack-lg">
            <div className="row-between" style={{ gap: 12 }}>
              <div className="row grow" style={{ gap: 8, maxWidth: 420, position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: 12, color: 'var(--dim)' }} />
                <input
                  className="input sm"
                  placeholder="Search name, MRN, complaint"
                  style={{ paddingLeft: 34 }}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Search downtime patients"
                />
              </div>
              <div className="status-tabs">
                <button
                  type="button"
                  className={statusFilter === 'all' ? 'status-tab active' : 'status-tab'}
                  onClick={() => setStatusFilter('all')}
                >
                  All <span className="count">{patients.length}</span>
                </button>
                {(['waiting', 'treating', 'transferred', 'discharged'] as PatientStatus[]).map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={statusFilter === status ? 'status-tab active' : 'status-tab'}
                    onClick={() => setStatusFilter(status)}
                  >
                    {STATUS_LABEL[status]} <span className="count">{counts[status]}</span>
                  </button>
                ))}
              </div>
            </div>

            {!patients.length ? (
              <Empty
                icon={<Users size={18} />}
                title="No patients on the downtime log yet"
                action={
                  <>
                    <Button variant="primary" icon={Plus} onClick={() => setPatientModal(true)}>
                      Add the first patient
                    </Button>
                    <Button variant="ghost" onClick={loadDemo}>
                      Load demo shift
                    </Button>
                  </>
                }
              >
                Every entry is timestamped and stored on this device. Load three fictional patients to
                see the MAR and handoff, or start a real log.
              </Empty>
            ) : !filtered.length ? (
              <Empty icon={<Search size={18} />} title="No matching records">
                Clear the search or switch the status filter.
              </Empty>
            ) : (
              <div className="patient-list">
                {filtered.map((patient) => (
                  <PatientCard
                    key={patient.id}
                    patient={patient}
                    open={expanded === patient.id}
                    onToggle={() => setExpanded(expanded === patient.id ? null : patient.id)}
                    onEdit={() => setEditing(patient)}
                    onAddMed={() => setMedFor(patient)}
                    onAddVital={() => setVitalFor(patient)}
                    onStatus={(status) => updatePatient(patient.id, { status })}
                    onDelete={() => setDeleteId(patient.id)}
                    onDeleteMed={(medId) => {
                      if (window.confirm('Delete this medication entry? This cannot be undone.')) {
                        store.deleteMed(patient.id, medId);
                      }
                    }}
                    onDeleteVital={(vitalId) => {
                      if (window.confirm('Delete this vital sign entry? This cannot be undone.')) {
                        store.deleteVital(patient.id, vitalId);
                      }
                    }}
                    entityName={app.entity.name}
                    onPrint={() => {
                      try {
                        printHtmlDocument(
                          `Downtime chart — ${patient.name}`,
                          filledPatientLog([patient], app.entity),
                        );
                      } catch {
                        store.pushToast('Could not open the print view.', 'error');
                      }
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          <aside className="stack-lg sticky-side">
            <section className="card pad">
              <div className="row-between" style={{ marginBottom: 8 }}>
                <div className="eyebrow">Downtime clock</div>
                <Pill tone={downtimeRunning ? 'warn' : 'muted'} dot={downtimeRunning}>
                  {downtimeRunning ? 'Running' : 'Standby'}
                </Pill>
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 30, letterSpacing: '-0.04em' }} className="tnum">
                {downtime}
              </div>
              <p className="tiny dim" style={{ marginTop: 4 }}>
                {incident.detectedAt
                  ? `Detected ${formatDateTime(incident.detectedAt)}`
                  : 'No incident clock. Start one in Command.'}
              </p>
              <div className="hairline" style={{ margin: '14px 0' }} />
              <div className="grid-2" style={{ gap: 10 }}>
                <div>
                  <div className="stat-value" style={{ fontSize: 22 }}>{patients.length}</div>
                  <div className="stat-label">Patients</div>
                </div>
                <div>
                  <div className="stat-value" style={{ fontSize: 22 }}>{meds}</div>
                  <div className="stat-label">Doses</div>
                </div>
                <div>
                  <div className="stat-value" style={{ fontSize: 22 }}>{vitals}</div>
                  <div className="stat-label">Vital sets</div>
                </div>
                <div>
                  <div className="stat-value" style={{ fontSize: 22 }}>{lastEntry ? formatTime(lastEntry) : '—'}</div>
                  <div className="stat-label">Last entry</div>
                </div>
              </div>
              {!downtimeRunning && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={ClipboardList}
                  block
                  style={{ marginTop: 14 }}
                  onClick={() => navigate('command')}
                >
                  Start an incident
                </Button>
              )}
            </section>

            <section className="card pad">
              <SectionTitle kicker="Shift change" title="Handoff summary" />
              <p className="small muted" style={{ lineHeight: 1.55 }}>
                Compile every open patient, dose and last set of vitals into a printable SBAR-style
                handoff for the incoming clinician.
              </p>
              <Button
                variant="secondary"
                block
                icon={FileText}
                style={{ marginTop: 14 }}
                disabled={!patients.length}
                onClick={() => setHandoffOpen(true)}
              >
                Build handoff
              </Button>
            </section>

            <section className="card pad">
              <SectionTitle kicker="Take it with you" title="Export the record" />
              <div className="stack-sm">
                <Button variant="ghost" size="sm" icon={Printer} onClick={printLog} disabled={!patients.length}>
                  Print patient log
                </Button>
                <Button variant="ghost" size="sm" icon={Download} onClick={exportPatientsCsv} disabled={!patients.length}>
                  Export patients (CSV)
                </Button>
                <Button variant="ghost" size="sm" icon={Download} onClick={exportMarCsv} disabled={!meds}>
                  Export medications (CSV)
                </Button>
                <Button variant="ghost" size="sm" icon={FileJson} onClick={exportJson} disabled={!patients.length}>
                  Export JSON backup
                </Button>
              </div>
              <p className="tiny dim" style={{ marginTop: 12, lineHeight: 1.5 }}>
                Exports contain PHI. Move them on an encrypted clinic device — never personal email or
                text.
              </p>
            </section>

            <section className="card pad">
              <div className="eyebrow">Training &amp; cleanup</div>
              <div className="stack-sm" style={{ marginTop: 10 }}>
                <Button variant="quiet" size="sm" icon={Plus} onClick={loadDemo}>
                  Load demo shift (fictional)
                </Button>
                <Button
                  variant="quiet"
                  size="sm"
                  icon={Trash2}
                  onClick={() => {
                    setClearText('');
                    setClearOpen(true);
                  }}
                  disabled={!patients.length}
                >
                  Clear patient log
                </Button>
              </div>
              <p className="tiny dim" style={{ marginTop: 10, lineHeight: 1.5 }}>
                Demo records are fictional. Loading the demo replaces the current patient log, with a
                confirmation if the log is not empty.
              </p>
            </section>
          </aside>
        </div>
      )}

      {tab === 'paper' && (
        <div className="stack-lg">
          <div className="banner warn">
            <Printer size={16} />
            <div className="grow">
              <span className="banner-title">Print the kit while a printer still works.</span>
              Five forms, no network required. Print extra intake and MAR sheets — you will run out of
              those first.
            </div>
            <Button variant="primary" size="sm" icon={Printer} onClick={printKit}>
              Print all five
            </Button>
          </div>

          <div className="grid-3">
            {[
              {
                code: 'DT-00',
                title: 'Downtime cover sheet',
                text: 'Start time, roles, rules, phone tree blanks and the six documentation rules for the whole packet.',
                render: () => coverSheet(app.entity, incident),
                rows: ['Downtime start', 'Incident lead', 'Call tree', 'Documentation rules'],
              },
              {
                code: 'DT-01',
                title: 'Patient intake',
                text: 'Name, DOB, MRN, arrival, complaint, allergies, ESI, vitals and clinical plan on one page.',
                render: () => intakeForm(app.entity),
                rows: ['Demographics', 'Triage & ESI', 'Vital signs', 'Notes & signatures'],
              },
              {
                code: 'DT-02',
                title: 'Medication administration',
                text: 'Fourteen timed dose rows, witness sign-off and verbal order capture for the paper MAR.',
                render: () => marForm(app.entity),
                rows: ['Drug & dose', 'Route', 'Given by / witness', 'Verbal orders'],
              },
              {
                code: 'DT-03',
                title: 'Vital signs flow sheet',
                text: 'Twenty-two sets with BP, HR, RR, temperature, SpO₂, pain and glucose.',
                render: () => vitalsForm(app.entity),
                rows: ['BP / HR / RR', 'Temp / SpO₂', 'Pain / glucose', 'Initials'],
              },
              {
                code: 'DT-04',
                title: 'Transfer & handoff',
                text: 'SBAR handoff, current meds, allergies and a record of exactly what was sent with the patient.',
                render: () => transferForm(app.entity),
                rows: ['SBAR', 'Meds & allergies', 'Copies released', 'Receiving signature'],
              },
            ].map((form) => (
              <article className="card pad-sm" key={form.code}>
                <div className="row-between" style={{ marginBottom: 10 }}>
                  <span className="mono tiny dim">{form.code}</span>
                  <Pill tone="muted">10 pt · letter</Pill>
                </div>
                <h3 style={{ fontSize: 15 }}>{form.title}</h3>
                <p className="tiny muted" style={{ marginTop: 5, lineHeight: 1.55 }}>{form.text}</p>
                <div className="mini-list" style={{ marginTop: 12 }}>
                  {form.rows.map((row) => (
                    <div className="mini-row" key={row}>
                      <span className="ok">
                        <CheckMark />
                      </span>
                      {row}
                    </div>
                  ))}
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  block
                  icon={Printer}
                  style={{ marginTop: 12 }}
                  onClick={() => printOne(form.title, form.render())}
                >
                  Print {form.code}
                </Button>
              </article>
            ))}
            <article className="card pad-sm" style={{ borderStyle: 'dashed', background: 'transparent' }}>
              <div className="eyebrow">No printer?</div>
              <h3 style={{ fontSize: 15, marginTop: 8 }}>Print to PDF on a clinic device.</h3>
              <p className="tiny muted" style={{ marginTop: 5, lineHeight: 1.6 }}>
                Choose “Save as PDF” in the print dialog and keep the file on an encrypted clinic
                drive or USB. Do not email the packet to a personal account.
              </p>
            </article>
          </div>

          <div className="card pad">
            <SectionTitle
              kicker="Reconciliation"
              title="The paper record is not finished until it is in the EHR"
            />
            <div className="grid-3">
              {[
                ['1 · Transcribe', 'Enter every intake, medication, vital and order with the original time — not the time you type it.'],
                ['2 · Sign', 'The clinician who provided care signs the reconciliation. Name the person who transcribed.'],
                ['3 · Reconcile', 'Compare the paper MAR against the pharmacy and nursing record. Report discrepancies the same day.'],
              ].map(([title, detail]) => (
                <div key={title}>
                  <div className="eyebrow" style={{ marginBottom: 4 }}>{title}</div>
                  <p className="tiny muted" style={{ lineHeight: 1.6 }}>{detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'relay' && (
        <div className="stack-lg">
          <div className="banner">
            <QrCode size={16} />
            <div>
              <span className="banner-title">A data path that does not need a network.</span>
              Move downtime records from an isolated laptop to another clinic device using only the
              screen and a camera. Encrypted, checksummed per frame, and merged without duplicates.
              Export remains the safer route for large logs.
            </div>
          </div>
          {patients.length === 0 && (
            <div className="banner warn">
              <ShieldAlert size={15} />
              <div>There are no records to transfer yet. Add patients first or load the demo shift.</div>
            </div>
          )}
          <QRRelay />
        </div>
      )}

      <PatientFormModal
        open={patientModal || Boolean(editing)}
        patient={editing}
        onClose={() => {
          setPatientModal(false);
          setEditing(null);
        }}
        onSave={(draft) => {
          if (editing) {
            updatePatient(editing.id, draft);
            store.pushToast('Patient details updated.', 'ok');
          } else {
            addPatient(draft);
            store.pushToast('Patient added to the downtime log.', 'ok');
            setExpanded(null);
          }
          setPatientModal(false);
          setEditing(null);
        }}
      />

      <MedModal
        patient={medFor}
        onClose={() => setMedFor(null)}
        onSave={(med) => {
          if (medFor) store.addMed(medFor.id, med);
          setMedFor(null);
          store.pushToast('Dose recorded on the paper MAR.', 'ok');
        }}
      />

      <VitalModal
        patient={vitalFor}
        onClose={() => setVitalFor(null)}
        onSave={(vital) => {
          if (vitalFor) store.addVital(vitalFor.id, vital);
          setVitalFor(null);
          store.pushToast('Vital signs recorded.', 'ok');
        }}
      />

      <ProtectModal
        open={protectOpen}
        onClose={() => setProtectOpen(false)}
        onProtect={enablePhiProtection}
        count={patients.length}
      />

      <Modal
        open={disableOpen}
        onClose={() => setDisableOpen(false)}
        kicker="Patient data"
        title="Turn off encrypted storage?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDisableOpen(false)}>
              Keep encryption
            </Button>
            <Button
              variant="danger"
              icon={Unlock}
              onClick={() => {
                disablePhiProtection();
                setDisableOpen(false);
              }}
            >
              Keep in memory only
            </Button>
          </>
        }
      >
        <div className="banner warn">
          <ShieldAlert size={15} />
          <div>
            This removes the encrypted patient log from this browser. The records stay in memory
            for this session only and will be cleared on reload.
          </div>
        </div>
      </Modal>

      <Modal
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        kicker="Destructive action"
        title="Clear the patient log?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setClearOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={Trash2}
              disabled={clearText !== 'DELETE'}
              onClick={() => {
                clearPatients();
                setClearOpen(false);
              }}
            >
              Delete {patients.length} records
            </Button>
          </>
        }
      >
        <p className="small ink-2" style={{ lineHeight: 1.6 }}>
          This permanently deletes every downtime patient, medication and vital sign on this device.
          Print or export the log first. Type <strong className="mono">DELETE</strong> to confirm.
        </p>
        <input
          className="input"
          value={clearText}
          onChange={(event) => setClearText(event.target.value)}
          placeholder="DELETE"
          style={{ marginTop: 12 }}
          aria-label="Type DELETE to confirm"
        />
      </Modal>

      <Modal
        open={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        kicker="Patient record"
        title="Delete this patient?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteId(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={Trash2}
              onClick={() => {
                if (deleteId) deletePatient(deleteId);
                setDeleteId(null);
                store.pushToast('Patient deleted from the downtime log.', 'warn');
              }}
            >
              Delete record
            </Button>
          </>
        }
      >
        <p className="small ink-2">
          This removes the patient and all associated doses and vitals from this device. It cannot be
          undone. Print the chart first if it is part of the legal record.
        </p>
      </Modal>

      <Modal
        open={handoffOpen}
        onClose={() => setHandoffOpen(false)}
        kicker="Shift change"
        title="Downtime handoff"
        wide
        footer={
          <>
            <CopyButton text={handoffText} label="Copy handoff" size="md" />
            <Button
              variant="ghost"
              icon={Printer}
              onClick={() => {
                try {
                  printTextDocument('Downtime shift handoff', handoffText);
                } catch {
                  store.pushToast('Could not open the print view.', 'error');
                }
              }}
            >
              Print
            </Button>
            <Button variant="secondary" onClick={() => setHandoffOpen(false)}>
              Close
            </Button>
          </>
        }
      >
        <pre className="handoff">{handoffText}</pre>
        <p className="tiny dim" style={{ marginTop: 10 }}>
          Contains PHI. Keep it on site and reconcile against the paper charts at shift change.
        </p>
      </Modal>
    </>
  );
}

function CheckMark() {
  return (
    <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

/* ------------------------------- patient card ------------------------------ */

function PatientCard({
  patient,
  open,
  onToggle,
  onEdit,
  onAddMed,
  onAddVital,
  onStatus,
  onDelete,
  onDeleteMed,
  onDeleteVital,
  onPrint,
}: {
  patient: Patient;
  open: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onAddMed: () => void;
  onAddVital: () => void;
  onStatus: (status: PatientStatus) => void;
  onDelete: () => void;
  onDeleteMed: (id: string) => void;
  onDeleteVital: (id: string) => void;
  entityName: string;
  onPrint: () => void;
}) {
  const esiClass = patient.esi === 1 ? 'one' : patient.esi === 2 ? 'two' : patient.esi === 3 ? 'three' : '';
  const allergy = patient.allergies.trim();
  const allergyImportant = allergy && !/^(none|nkda|not asked)/i.test(allergy);
  return (
    <article className={`patient-card esi-${patient.esi}`}>
      <button type="button" className="patient-head" onClick={onToggle} aria-expanded={open}>
        <span className={`esi-badge ${esiClass}`}>{patient.esi}</span>
        <span className="patient-main">
          <span className="patient-name">
            {patient.name}
            <span className="mono tiny dim">{patient.mrn || 'no MRN'}</span>
            {allergyImportant && <Pill tone="danger">allergy</Pill>}
          </span>
          <span className="patient-sub">
            <span>{ageLabel(patient.dob)}</span>
            <span>{patient.complaint || 'No complaint recorded'}</span>
            <span>{patient.clinician || 'Unassigned'}</span>
            {patient.room && <span>Room {patient.room}</span>}
          </span>
        </span>
        <span className="dh-right">
          <Pill tone={patient.status === 'treating' ? 'warn' : patient.status === 'discharged' || patient.status === 'transferred' ? 'safe' : 'muted'} dot>
            {STATUS_LABEL[patient.status]}
          </Pill>
          <ChevronDown size={16} className={open ? 'chev open' : 'chev'} />
        </span>
      </button>

      {open && (
        <div className="patient-body">
          <div className="patient-fields">
            <div>
              <div className="field-label">DOB / age</div>
              <div className="small">{patient.dob ? formatDate(patient.dob) : '—'} · {ageLabel(patient.dob)}</div>
            </div>
            <div>
              <div className="field-label">Arrived</div>
              <div className="small">{formatDateTime(patient.arriveAt)}</div>
            </div>
            <div>
              <div className="field-label">ESI</div>
              <div className="small">{ESI_LABELS[patient.esi]}</div>
            </div>
            <div>
              <div className="field-label">Allergies</div>
              <div className="small" style={{ color: allergyImportant ? 'var(--signal)' : undefined }}>{patient.allergies || '—'}</div>
            </div>
            <div>
              <div className="field-label">Clinician</div>
              <div className="small">{patient.clinician || '—'}</div>
            </div>
            <div>
              <div className="field-label">Room</div>
              <div className="small">{patient.room || '—'}</div>
            </div>
          </div>

          {patient.notes && (
            <div style={{ marginTop: 12 }}>
              <div className="field-label">Notes</div>
              <div className="small muted" style={{ marginTop: 3, lineHeight: 1.55 }}>{patient.notes}</div>
            </div>
          )}

          <div className="hero-actions" style={{ marginTop: 16 }}>
            <Button size="sm" variant="secondary" onClick={onAddMed} icon={HeartPulse}>
              Record dose
            </Button>
            <Button size="sm" variant="ghost" onClick={onAddVital} icon={HeartPulse}>
              Add vitals
            </Button>
            <Button size="sm" variant="ghost" onClick={onEdit}>
              Edit details
            </Button>
            <Button size="sm" variant="quiet" icon={Printer} onClick={onPrint}>
              Print chart
            </Button>
            <Button size="sm" variant="quiet" icon={Trash2} onClick={onDelete}>
              Delete
            </Button>
          </div>

          <div className="entry-section">
            <div className="entry-head">
              <div className="entry-title">
                <HeartPulse size={12} /> Medication administration · {patient.meds.length}
              </div>
              <Button size="sm" variant="quiet" icon={Plus} onClick={onAddMed}>
                Add
              </Button>
            </div>
            {patient.meds.length ? (
              patient.meds.map((med) => (
                <div className="med-entry" key={med.id}>
                  <span className="med-drug">{med.drug}</span>
                  <span>{med.dose}</span>
                  <span className="mono tiny dim">{med.route}</span>
                  <span className="entry-time">{formatTime(med.at)}</span>
                  <span className="med-meta">
                    {med.by}
                    {med.witness ? ` · witness ${med.witness}` : ''}
                    {med.note ? ` · ${med.note}` : ''}
                  </span>
                  <button className="icon-x" onClick={() => onDeleteMed(med.id)} aria-label="Delete medication entry">
                    <X size={13} />
                  </button>
                </div>
              ))
            ) : (
              <p className="tiny dim">No doses recorded. Every dose, including a hold or refusal, belongs on the MAR.</p>
            )}
          </div>

          <div className="entry-section">
            <div className="entry-head">
              <div className="entry-title">
                <Users size={12} /> Vital signs · {patient.vitals.length}
              </div>
              <Button size="sm" variant="quiet" icon={Plus} onClick={onAddVital}>
                Add
              </Button>
            </div>
            {patient.vitals.length ? (
              patient.vitals.map((vital) => (
                <div className="vital-entry" key={vital.id}>
                  <span className="entry-time">{formatTime(vital.at)}</span>
                  <span>BP {vital.bp || '—'}</span>
                  <span>HR {vital.hr || '—'}</span>
                  <span>RR {vital.rr || '—'}</span>
                  <span>T {vital.temp || '—'}</span>
                  <span>SpO₂ {vital.spo2 || '—'}</span>
                  <button className="icon-x" onClick={() => onDeleteVital(vital.id)} aria-label="Delete vital signs entry">
                    <X size={13} />
                  </button>
                </div>
              ))
            ) : (
              <p className="tiny dim">No vital signs recorded.</p>
            )}
          </div>

          <div className="row-between" style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
            <div className="row" style={{ gap: 8 }}>
              <span className="field-label">Disposition</span>
              <select
                className="select sm"
                style={{ width: 160 }}
                value={patient.status}
                onChange={(event) => onStatus(event.target.value as PatientStatus)}
                aria-label="Patient disposition"
              >
                {Object.entries(STATUS_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <span className="tiny dim">Created {formatDateTime(patient.createdAt)}</span>
          </div>
        </div>
      )}
    </article>
  );
}

/* -------------------------------- patient form ----------------------------- */

function PatientFormModal({
  open,
  patient,
  onClose,
  onSave,
}: {
  open: boolean;
  patient: Patient | null;
  onClose: () => void;
  onSave: (draft: Partial<Patient>) => void;
}) {
  const [draft, setDraft] = useState<Partial<Patient>>({});
  useEffect(() => {
    if (!open) return;
    setDraft(
      patient
        ? { ...patient }
        : {
            arriveAt: new Date().toISOString(),
            esi: 3,
            status: 'waiting',
            allergies: '',
            notes: '',
            name: '',
            dob: '',
            mrn: '',
            complaint: '',
            clinician: '',
            room: '',
          },
    );
  }, [open, patient]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      kicker={patient ? 'Edit patient' : 'New downtime patient'}
      title={patient ? 'Update the record.' : 'Open a paper chart.'}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            icon={patient ? ClipboardList : Plus}
            disabled={!String(draft.name || '').trim()}
            onClick={() => onSave(draft)}
          >
            {patient ? 'Save changes' : 'Add patient'}
          </Button>
        </>
      }
    >
      <div className="field-grid">
        <Field label="Patient name" hint="Use the name on the ID band or the patient’s stated name.">
          <input
            className="input"
            value={draft.name || ''}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            placeholder="Last, First"
            autoFocus
          />
        </Field>
        <Field label="Date of birth">
          <input
            className="input"
            type="date"
            value={(draft.dob || '').slice(0, 10)}
            onChange={(event) => setDraft({ ...draft, dob: event.target.value })}
          />
        </Field>
        <Field label="Downtime MRN" hint="Assign a sequential paper number if the EHR MRN is unavailable.">
          <input
            className="input"
            value={draft.mrn || ''}
            onChange={(event) => setDraft({ ...draft, mrn: event.target.value })}
            placeholder="DT-1045"
          />
        </Field>
        <Field label="Arrival time">
          <input
            className="input"
            type="datetime-local"
            value={localInputValue(draft.arriveAt)}
            onChange={(event) => setDraft({ ...draft, arriveAt: fromLocalInput(event.target.value) })}
          />
        </Field>
        <Field label="Triage acuity (ESI)" hint="1 is immediate resuscitation; 5 is non-urgent.">
          <select
            className="select"
            value={draft.esi || 3}
            onChange={(event) => setDraft({ ...draft, esi: Number(event.target.value) as Patient['esi'] })}
          >
            {[1, 2, 3, 4, 5].map((level) => (
              <option key={level} value={level}>{ESI_LABELS[level]}</option>
            ))}
          </select>
        </Field>
        <Field label="Disposition">
          <select
            className="select"
            value={draft.status || 'waiting'}
            onChange={(event) => setDraft({ ...draft, status: event.target.value as PatientStatus })}
          >
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </Field>
        <Field label="Chief complaint" className="span-2">
          <input
            className="input"
            value={draft.complaint || ''}
            onChange={(event) => setDraft({ ...draft, complaint: event.target.value })}
            placeholder="Chest tightness, onset 40 minutes ago"
          />
        </Field>
        <Field label="Allergies" hint="Write “Not asked” rather than leaving this blank.">
          <input
            className="input"
            value={draft.allergies || ''}
            onChange={(event) => setDraft({ ...draft, allergies: event.target.value })}
            placeholder="Penicillin — rash / None known"
          />
        </Field>
        <Field label="Clinician">
          <input
            className="input"
            value={draft.clinician || ''}
            onChange={(event) => setDraft({ ...draft, clinician: event.target.value })}
            placeholder="Dr. Okafor"
          />
        </Field>
        <Field label="Room / bay" className="span-2">
          <input
            className="input"
            value={draft.room || ''}
            onChange={(event) => setDraft({ ...draft, room: event.target.value })}
            placeholder="2"
          />
        </Field>
        <Field label="Notes" className="span-2">
          <textarea
            className="textarea"
            value={draft.notes || ''}
            onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
            placeholder="Facts, times, decisions, who was notified. No speculation."
          />
        </Field>
      </div>
      <div className="banner warn" style={{ marginTop: 16 }}>
        <ShieldAlert size={15} />
        <div>
          <span className="banner-title">This is a medical record.</span>
          Document care as it happens. Late entries must be marked as late with the actual time written.
          Never back-date.
        </div>
      </div>
    </Modal>
  );
}

/* ---------------------------------- meds ---------------------------------- */

function MedModal({
  patient,
  onClose,
  onSave,
}: {
  patient: Patient | null;
  onClose: () => void;
  onSave: (med: Omit<Med, 'id'>) => void;
}) {
  const [draft, setDraft] = useState({ drug: '', dose: '', route: 'PO', at: localInputValue(), by: '', witness: '', note: '' });
  useEffect(() => {
    if (patient) {
      setDraft({
        drug: '',
        dose: '',
        route: 'PO',
        at: localInputValue(),
        by: '',
        witness: '',
        note: '',
      });
    }
  }, [patient]);
  return (
    <Modal
      open={Boolean(patient)}
      onClose={onClose}
      kicker="Paper MAR"
      title={patient ? `Record a dose for ${patient.name}` : 'Record a dose'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            icon={HeartPulse}
            disabled={!draft.drug.trim() || !draft.dose.trim() || !draft.by.trim()}
            onClick={() => onSave({ ...draft, at: fromLocalInput(draft.at) })}
          >
            Record dose
          </Button>
        </>
      }
    >
      <div className="field-grid">
        <Field label="Medication">
          <input
            className="input"
            value={draft.drug}
            onChange={(event) => setDraft({ ...draft, drug: event.target.value })}
            placeholder="Aspirin"
            autoFocus
          />
        </Field>
        <Field label="Dose">
          <input
            className="input"
            value={draft.dose}
            onChange={(event) => setDraft({ ...draft, dose: event.target.value })}
            placeholder="324 mg"
          />
        </Field>
        <Field label="Route">
          <select
            className="select"
            value={draft.route}
            onChange={(event) => setDraft({ ...draft, route: event.target.value })}
          >
            {MED_ROUTES.map((route) => (
              <option key={route} value={route}>{route}</option>
            ))}
          </select>
        </Field>
        <Field label="Time given">
          <input
            className="input"
            type="datetime-local"
            value={draft.at}
            onChange={(event) => setDraft({ ...draft, at: event.target.value })}
          />
        </Field>
        <Field label="Given by">
          <input
            className="input"
            value={draft.by}
            onChange={(event) => setDraft({ ...draft, by: event.target.value })}
            placeholder="RN J. Lee"
          />
        </Field>
        <Field label="Witness" hint="Required for high-alert drugs and controlled substances.">
          <input
            className="input"
            value={draft.witness}
            onChange={(event) => setDraft({ ...draft, witness: event.target.value })}
            placeholder="RN A. Cole"
          />
        </Field>
        <Field label="Site / response / note" className="span-2">
          <input
            className="input"
            value={draft.note}
            onChange={(event) => setDraft({ ...draft, note: event.target.value })}
            placeholder="BP 138/84 before dose; chewed"
          />
        </Field>
      </div>
      <div className="banner warn" style={{ marginTop: 16 }}>
        <ShieldAlert size={15} />
        <div>
          Verify the five rights before you record: right patient, drug, dose, route and time. A
          witnessed dose needs a second name.
        </div>
      </div>
    </Modal>
  );
}

/* --------------------------------- vitals --------------------------------- */

function VitalModal({
  patient,
  onClose,
  onSave,
}: {
  patient: Patient | null;
  onClose: () => void;
  onSave: (vital: Omit<Vital, 'id'>) => void;
}) {
  const [draft, setDraft] = useState({ at: localInputValue(), bp: '', hr: '', rr: '', temp: '', spo2: '' });
  useEffect(() => {
    if (patient) setDraft({ at: localInputValue(), bp: '', hr: '', rr: '', temp: '', spo2: '' });
  }, [patient]);
  return (
    <Modal
      open={Boolean(patient)}
      onClose={onClose}
      kicker="Vital signs"
      title={patient ? `Add vitals for ${patient.name}` : 'Add vitals'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            icon={HeartPulse}
            disabled={!draft.bp && !draft.hr}
            onClick={() => onSave({ ...draft, at: fromLocalInput(draft.at) })}
          >
            Save vitals
          </Button>
        </>
      }
    >
      <div className="field-grid">
        <Field label="Time recorded">
          <input className="input" type="datetime-local" value={draft.at} onChange={(event) => setDraft({ ...draft, at: event.target.value })} />
        </Field>
        <Field label="Blood pressure">
          <input className="input" value={draft.bp} onChange={(event) => setDraft({ ...draft, bp: event.target.value })} placeholder="138/84" />
        </Field>
        <Field label="Heart rate">
          <input className="input" value={draft.hr} onChange={(event) => setDraft({ ...draft, hr: event.target.value })} placeholder="96" />
        </Field>
        <Field label="Respiratory rate">
          <input className="input" value={draft.rr} onChange={(event) => setDraft({ ...draft, rr: event.target.value })} placeholder="18" />
        </Field>
        <Field label="Temperature (°C)">
          <input className="input" value={draft.temp} onChange={(event) => setDraft({ ...draft, temp: event.target.value })} placeholder="36.8" />
        </Field>
        <Field label="SpO₂">
          <input className="input" value={draft.spo2} onChange={(event) => setDraft({ ...draft, spo2: event.target.value })} placeholder="97%" />
        </Field>
      </div>
    </Modal>
  );
}

/* --------------------------------- protect -------------------------------- */

function ProtectModal({
  open,
  onClose,
  onProtect,
  count,
}: {
  open: boolean;
  onClose: () => void;
  onProtect: (pin: string) => Promise<void>;
  count: number;
}) {
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setPin('');
      setConfirm('');
      setError('');
    }
  }, [open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      kicker="Protect patient data"
      title="Encrypt the downtime log"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            icon={Lock}
            disabled={busy || pin.length < 6 || pin !== confirm}
            onClick={async () => {
              setBusy(true);
              setError('');
              try {
                await onProtect(pin);
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Could not encrypt the log.');
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Encrypting…' : 'Encrypt log'}
          </Button>
        </>
      }
    >
      <div className="banner info" style={{ marginBottom: 16 }}>
        <Lock size={15} />
        <div>
          <span className="banner-title">AES-256-GCM · PBKDF2-SHA-256 · 210,000 iterations</span>
          The key is derived from this passphrase and kept in memory only. Locking, closing the tab or
          ten minutes idle destroys it. Without encryption, records stay in memory only and clear on
          reload.
        </div>
      </div>
      <div className="field-grid">
        <Field label="Passphrase" hint="At least 6 characters. A phrase you can type under pressure.">
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            value={pin}
            onChange={(event) => setPin(event.target.value)}
            autoFocus
          />
        </Field>
        <Field label="Confirm passphrase">
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </Field>
      </div>
      {error && <p className="small danger-text" style={{ marginTop: 10 }}>{error}</p>}
      <div className="banner danger" style={{ marginTop: 16 }}>
        <ShieldAlert size={15} />
        <div>
          <span className="banner-title">There is no recovery.</span>
          Beacon stores no hint and no reset key. If you lose this passphrase,{' '}
          {`${count} record${count === 1 ? '' : 's'} cannot be decrypted.`} Print the chart if you need a fallback.
        </div>
      </div>
    </Modal>
  );
}

/* -------------------------------- handoff --------------------------------- */

function buildHandoff(app: ReturnType<typeof useStore>['app'], downtime: string): string {
  const patients = app.patients;
  const counts = patients.reduce<Record<string, number>>((acc, p) => {
    acc[p.status] = (acc[p.status] || 0) + 1;
    return acc;
  }, {});
  const lines: string[] = [];
  lines.push('DOWNTIME SHIFT HANDOFF');
  lines.push(`${app.entity.name} · generated ${formatDateTime(new Date().toISOString())}`);
  lines.push(`Downtime clock: ${downtime} · incident lead / charge: __________________`);
  lines.push(
    `Patients: ${patients.length} (${counts.waiting || 0} waiting, ${counts.treating || 0} in treatment, ${counts.transferred || 0} transferred, ${counts.discharged || 0} discharged)`,
  );
  lines.push('Reconcile every paper entry into the EHR when access returns. Do not discard this sheet.');
  lines.push('');
  for (const p of [...patients].sort((a, b) => a.esi - b.esi)) {
    const lastVital = p.vitals[0];
    lines.push(
      `${p.name} · ${ageLabel(p.dob)} · MRN ${p.mrn || '—'} · ESI ${p.esi} · ${STATUS_LABEL[p.status]} · Room ${p.room || '—'}`,
    );
    lines.push(`  Complaint: ${p.complaint || '—'}`);
    lines.push(`  Allergies: ${p.allergies || 'NOT ASKED'}`);
    lines.push(`  Clinician: ${p.clinician || 'Unassigned'} · arrived ${formatTime(p.arriveAt)}`);
    lines.push(
      `  Meds (${p.meds.length}): ${
        p.meds.length
          ? p.meds.map((m) => `${formatTime(m.at)} ${m.drug} ${m.dose} ${m.route} (${m.by})`).join('; ')
          : 'none recorded'
      }`,
    );
    lines.push(
      `  Last vitals: ${
        lastVital
          ? `${formatTime(lastVital.at)} BP ${lastVital.bp || '—'} HR ${lastVital.hr || '—'} RR ${lastVital.rr || '—'} T ${lastVital.temp || '—'} SpO2 ${lastVital.spo2 || '—'}`
          : 'none recorded'
      }`,
    );
    if (p.notes) lines.push(`  Notes: ${p.notes}`);
    lines.push('');
  }
  lines.push('OPEN ITEMS / SAFETY CHECKS');
  lines.push('☐ Paper charts match the patient tracking board');
  lines.push('☐ Controlled substances witnessed and reconciled');
  lines.push('☐ Critical results communicated by phone and documented');
  lines.push('☐ Patients with pending labs/imaging identified');
  lines.push('☐ EHR downtime policy reconciliation deadline: ________');
  lines.push('');
  lines.push('Handoff given by: ____________________  Time: ______');
  lines.push('Handoff received by: _________________  Time: ______');
  return lines.join('\n');
}
