import { useState } from 'react';
import {
  ArrowRight,
  Database,
  Download,
  FileText,
  Play,
  Printer,
  RotateCcw,
  ShieldCheck,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import type { RouteName } from '../lib/types';
import { useStore } from '../lib/store';
import { READINESS, READINESS_GROUPS } from '../lib/data';
import { readinessGrade, readinessStats, topGaps } from '../lib/derive';
import { downloadFile } from '../lib/utils';
import { htmlEscape, printHtmlDocument } from '../lib/print';
import { allBlankForms } from '../lib/forms';
import {
  Button,
  CheckRow,
  Modal,
  PageHead,
  Pill,
  Progress,
  Ring,
  SectionTitle,
} from '../components/ui';

export function Readiness({ navigate }: { navigate: (route: RouteName) => void }) {
  const { app, toggleReadiness, setReadinessAll, resetAll, pushToast } = useStore();
  const [eraseOpen, setEraseOpen] = useState(false);
  const [eraseText, setEraseText] = useState('');
  const [resetOpen, setResetOpen] = useState(false);

  const stats = readinessStats(app.readiness);
  const grade = readinessGrade(stats.percent);
  const gaps = topGaps(app.readiness, 3);

  function printKit() {
    try {
      printHtmlDocument('Downtime go-kit', allBlankForms(app.entity, app.incident));
    } catch {
      pushToast('Could not open the print view in this browser.', 'error');
    }
  }

  function printReport() {
    try {
      const rows = READINESS_GROUPS.map((group) => {
        const items = READINESS.filter((item) => item.group === group);
        const bucket = stats.byGroup[group];
        return `<h2>${group} — ${bucket.earned}/${bucket.total} points</h2>
        <table><tr><th style="width:8%">Met</th><th>Control</th><th style="width:8%">Weight</th></tr>
        ${items
          .map(
            (item) =>
              `<tr><td>${app.readiness[item.id] ? '✓' : ''}</td><td>${item.label}<br><span class="caption">${item.detail}</span></td><td>${item.weight}</td></tr>`,
          )
          .join('')}</table>`;
      }).join('');
      printHtmlDocument(
        'Readiness report',
        `<h1>${htmlEscape(app.entity.name)} — readiness baseline</h1>
        <p class="sub">Assessed ${new Date().toLocaleDateString('en-US', { dateStyle: 'long' })} · weighted score ${Math.round(stats.percent * 100)}% (${stats.earned}/${stats.total} points) · ${stats.met}/${stats.count} controls met</p>
        <div class="banner"><strong>Grade: ${grade.label}.</strong> A “yes” means the control is true today and verified — not planned.</div>
        ${rows}
        <p class="note">This is a self-assessment, not a certification. Reassess after every incident and at least annually.</p>`,
      );
    } catch {
      pushToast('Could not open the print view in this browser.', 'error');
    }
  }

  function exportBackup() {
    const includePatients = !app.phiProtected;
    const archive = includePatients
      ? app
      : {
          ...app,
          patients: [],
          archiveNote:
            'The encrypted patient log is excluded from this archive. Export patient records from Continuity while the log is unlocked.',
        };
    downloadFile(
      `beacon-archive-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(archive, null, 2),
      'application/json',
    );
    pushToast(
      includePatients
        ? 'Data archive exported. Protect the file — it contains unencrypted PHI.'
        : 'Archive exported without the encrypted patient log.',
      includePatients ? 'warn' : 'ok',
    );
  }

  return (
    <>
      <PageHead
        icon={<ShieldCheck size={24} strokeWidth={1.9} />}
        tone="signal"
        kicker="06 · Readiness"
        title="You cannot improvise the first hour."
        sub="Twenty-eight weighted controls across the things that actually decide a clinic’s outcome: offline backups, identity, segmentation, clinical downtime procedure and rehearsal."
        actions={
          <>
            <Button variant="ghost" icon={Printer} onClick={printKit}>
              Print go-kit
            </Button>
            <Button variant="primary" icon={Play} onClick={() => navigate('drill')}>
              Run the drill
            </Button>
          </>
        }
      />

      <div className="split">
        <section className="card pad-lg">
          <div className="row-between" style={{ marginBottom: 20 }}>
            <div>
              <div className="eyebrow">Baseline assessment</div>
              <h2 style={{ fontSize: 22, marginTop: 6 }}>How ready is this clinic today?</h2>
            </div>
            <Pill tone={grade.tone} dot>
              {grade.label}
            </Pill>
          </div>

          <div className="readiness-score">
            <Ring value={stats.percent} size={136} stroke={9} caption="weighted" />
            <div className="score-copy">
              <div className="score-title">
                {stats.met} of {stats.count} controls verified
              </div>
              <p>
                A “yes” means true today, with evidence — not planned for next quarter. The score is
                weighted: backups, MFA, drills and clinical downtime procedure matter more than a
                firewall rule review.
              </p>
              <div className="row wrap" style={{ marginTop: 14, gap: 8 }}>
                <span className="pill mono">{stats.earned} / {stats.total} points</span>
                <span className="pill">~5 min assessment</span>
              </div>
            </div>
          </div>

          <div className="hairline" style={{ margin: '20px 0' }} />

          <div className="grid-2" style={{ gap: '14px 28px' }}>
            {READINESS_GROUPS.map((group) => {
              const bucket = stats.byGroup[group];
              const pct = bucket.total ? bucket.earned / bucket.total : 0;
              return (
                <div className="category-row" key={group}>
                  <span className="cat-name">{group}</span>
                  <div className="progress">
                    <span style={{ width: `${pct * 100}%` }} />
                  </div>
                  <span className="cat-value">{Math.round(pct * 100)}%</span>
                </div>
              );
            })}
          </div>

          <div className="hero-actions" style={{ marginTop: 22 }}>
            <Button variant="ghost" icon={Printer} onClick={printReport}>
              Print report
            </Button>
            <Button variant="quiet" icon={RotateCcw} onClick={() => setResetOpen(true)}>
              Reset assessment
            </Button>
          </div>
        </section>

        <aside className="stack-lg sticky-side">
          <section className="card pad">
            <SectionTitle
              kicker="Do these first"
              title={gaps.length ? 'Highest-weight gaps' : 'No gaps found'}
              sub={gaps.length ? 'Weighted by consequence, not effort.' : 'Reassess after every incident and at least annually.'}
            />
            <div className="stack-sm">
              {gaps.map((gap) => (
                <div key={gap.id} className="mini-row" style={{ alignItems: 'flex-start', padding: '10px 11px' }}>
                  <span className="pill warn" style={{ marginTop: 1 }}>{gap.weight}</span>
                  <div>
                    <div style={{ color: 'var(--ink)', fontSize: 12 }}>{gap.label}</div>
                    <div className="tiny dim" style={{ marginTop: 2 }}>{gap.group}</div>
                  </div>
                </div>
              ))}
            </div>
            {!gaps.length && (
              <div className="banner safe" style={{ marginTop: 10 }}>
                <ShieldCheck size={15} />
                <div>Every control is marked met. Verify that with evidence, then rehearse.</div>
              </div>
            )}
          </section>

          <section className="card pad" style={{ borderColor: 'rgba(108,200,255,.24)' }}>
            <div className="eyebrow" style={{ color: 'var(--sky)' }}>Three minutes · no PHI</div>
            <h3 style={{ fontSize: 18, marginTop: 7 }}>The no-EHR drill</h3>
            <p className="small muted" style={{ marginTop: 5, lineHeight: 1.55 }}>
              Eight decisions a real staff member has to make while the screen is dark. Scores the
              answer, not the speed.
            </p>
            <Button variant="secondary" block icon={Play} style={{ marginTop: 14 }} onClick={() => navigate('drill')}>
              Start the drill
            </Button>
          </section>

          <section className="card pad">
            <div className="eyebrow" style={{ marginBottom: 10 }}>Your data</div>
            <div className="stack-sm">
              <Button variant="quiet" size="sm" icon={Download} onClick={exportBackup}>
                Export data archive
              </Button>
              <Button variant="quiet" size="sm" icon={Printer} onClick={printKit}>
                Print downtime go-kit
              </Button>
              <Button variant="quiet" size="sm" icon={Trash2} onClick={() => { setEraseText(''); setEraseOpen(true); }}>
                Erase all local data
              </Button>
            </div>
            <p className="tiny dim" style={{ marginTop: 10, lineHeight: 1.5 }}>
              Beacon has no cloud backup. If this browser profile is cleared, the data is gone. Print
              and export what matters. {app.phiProtected && 'The archive excludes the encrypted patient log.'}
            </p>
          </section>
        </aside>
      </div>

      <div className="row-between" style={{ margin: '34px 0 14px', alignItems: 'flex-end' }}>
        <div>
          <div className="eyebrow">The assessment</div>
          <h2 style={{ fontSize: 22, marginTop: 5 }}>Every control, in plain English</h2>
        </div>
        <Pill tone="muted">{stats.met}/{stats.count} met</Pill>
      </div>

      <div className="grid-2">
        {READINESS_GROUPS.map((group) => {
          const items = READINESS.filter((item) => item.group === group);
          const bucket = stats.byGroup[group];
          return (
            <section className="card pad" key={group} id={group.toLowerCase().replace(/[^a-z]+/g, '-')}>
              <div className="row-between" style={{ marginBottom: 6 }}>
                <h3 style={{ fontSize: 15 }}>{group}</h3>
                <span className="mono tiny dim">
                  {bucket.met}/{bucket.count} · {bucket.earned}/{bucket.total} pts
                </span>
              </div>
              <Progress value={bucket.total ? bucket.earned / bucket.total : 0} label={`${group} readiness`} />
              <div style={{ marginTop: 10 }}>
                {items.map((item) => (
                  <div className="readiness-item" key={item.id}>
                    <CheckRow
                      checked={Boolean(app.readiness[item.id])}
                      onChange={() => toggleReadiness(item.id)}
                      title={item.label}
                      detail={item.detail}
                      weight={item.weight}
                    />
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <div className="banner" style={{ marginTop: 18 }}>
        <Database size={15} />
        <div>
          <span className="banner-title">Readiness is a floor, not a certificate.</span>
          Reassess after every incident, after any new vendor or remote-access tool, and at least once a
          year. Run the drill with the people who will actually be on shift.
        </div>
      </div>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        kicker="Assessment"
        title="Reset every readiness answer?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              icon={RotateCcw}
              onClick={() => {
                setReadinessAll(false);
                setResetOpen(false);
              }}
            >
              Reset assessment
            </Button>
          </>
        }
      >
        <p className="small ink-2" style={{ lineHeight: 1.6 }}>
          This clears all {stats.count} answers so you can reassess from scratch. Incident, patient and
          notification data are not touched.
        </p>
      </Modal>

      <Modal
        open={eraseOpen}
        onClose={() => setEraseOpen(false)}
        kicker="Destructive action"
        title="Erase all local Beacon data?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEraseOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              icon={Trash2}
              disabled={eraseText !== 'ERASE'}
              onClick={() => {
                resetAll();
                setEraseOpen(false);
                setEraseText('');
                navigate('command');
              }}
            >
              Erase this device
            </Button>
          </>
        }
      >
        <div className="banner danger">
          <TriangleAlert size={15} />
          <div>
            This permanently deletes the incident, patient log, notification drafts, readiness answers
            and audit trail from this browser. There is no cloud copy and no undo. Type{' '}
            <strong className="mono">ERASE</strong> to confirm.
          </div>
        </div>
        <input
          className="input"
          value={eraseText}
          onChange={(event) => setEraseText(event.target.value)}
          placeholder="ERASE"
          style={{ marginTop: 12 }}
          aria-label="Type ERASE to confirm"
        />
      </Modal>
    </>
  );
}
