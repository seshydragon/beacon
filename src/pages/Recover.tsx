import { useState } from 'react';
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  DatabaseBackup,
  FileText,
  KeyRound,
  Printer,
  RotateCcw,
  Scale,
  ShieldCheck,
  Siren,
  Skull,
  TriangleAlert,
  Users,
} from 'lucide-react';
import type { RouteName } from '../lib/types';
import { useStore } from '../lib/store';
import { recoveryStats } from '../lib/derive';
import { formatDateTime, formatTime } from '../lib/utils';
import { htmlEscape, printHtmlDocument } from '../lib/print';
import { Button, CheckRow, Field, PageHead, Pill, Progress, Ring, SectionTitle } from '../components/ui';

type RecoveryPhase = {
  id: string;
  number: string;
  title: string;
  window: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  items: Array<{ id: string; title: string; detail: string }>;
};

const PHASES: RecoveryPhase[] = [
  {
    id: 'evidence',
    number: '01',
    title: 'Preserve the evidence',
    window: 'Before anything is wiped',
    icon: Skull,
    items: [
      {
        id: 'ev-forensics',
        title: 'Forensic image captured or examiner engaged',
        detail:
          'Do not reimage, wipe or rebuild a suspected host until the examiner has what they need. Memory dies when the power goes off.',
      },
      {
        id: 'ev-ransom',
        title: 'Ransom note, screens and logs preserved',
        detail:
          'Photograph screens, save the note file, export firewall/VPN/EHR logs to a clean device. Do not open attachments in the note.',
      },
      {
        id: 'ev-chain',
        title: 'Chain of custody recorded',
        detail:
          'Label evidence drives, note who handled them and when, and keep them separate from any machine that will be restored.',
      },
    ],
  },
  {
    id: 'eradicate',
    number: '02',
    title: 'Confirm eradication',
    window: 'Before any restore',
    icon: ShieldCheck,
    items: [
      {
        id: 'er-vector',
        title: 'Entry vector identified',
        detail:
          'Forensics or your IT provider has identified how the attacker got in — vishing, exposed VPN, vendor access, phishing — and it is closed.',
      },
      {
        id: 'er-access',
        title: 'Attacker access removed',
        detail:
          'Rogue accounts, scheduled tasks, remote tools and persistence removed. Do not assume a password change alone evicts them.',
      },
      {
        id: 'er-hosts',
        title: 'Compromised hosts rebuilt, not restored',
        detail:
          'Rebuild from known-good media. Restoring an infected system image re-introduces the attacker with your own backup.',
      },
    ],
  },
  {
    id: 'credentials',
    number: '03',
    title: 'Reset identity and access',
    window: 'From a clean device',
    icon: KeyRound,
    items: [
      {
        id: 'cr-passwords',
        title: 'All passwords reset from a clean device',
        detail:
          'User, admin, service and vendor accounts. Rotate shared clinical passwords and disable any account nobody can account for.',
      },
      {
        id: 'cr-tokens',
        title: 'Sessions, keys and certificates revoked',
        detail:
          'Revoke active sessions and API keys, rotate VPN certificates and backup credentials. Assume every secret on the network was readable.',
      },
      {
        id: 'cr-mfa',
        title: 'MFA enforced and unused remote access disabled',
        detail:
          'EHR, email, VPN, remote support and backup consoles. Review vendor accounts and remove any “temporary” access.',
      },
    ],
  },
  {
    id: 'restore',
    number: '04',
    title: 'Restore in the right order',
    window: 'Clean backup, staged',
    icon: DatabaseBackup,
    items: [
      {
        id: 'rs-backup',
        title: 'Backup verified clean and tested',
        detail:
          'Confirm the restore point predates the intrusion, scan it before use, and test a restore on an isolated host. A backup you never restored is a hope.',
      },
      {
        id: 'rs-order',
        title: 'Staged restoration: core → EHR → interfaces → endpoints',
        detail:
          'Network core, then EHR application and database, then lab/pharmacy/imaging interfaces, then endpoints. Bring printers, badges and phones back last.',
      },
      {
        id: 'rs-monitor',
        title: 'Reconnection monitored in stages',
        detail:
          'Do not reconnect everything at once. Watch EDR and network flow as each segment returns; keep the backup offline until the end.',
      },
    ],
  },
  {
    id: 'clinical',
    number: '05',
    title: 'Validate clinical safety',
    window: 'Clinician sign-off',
    icon: Users,
    items: [
      {
        id: 'cl-workflow',
        title: 'Clinical workflow tested end to end',
        detail:
          'A clinician places a test order, receives a result, documents a med, e-prescribes and prints. Do not declare recovery from an IT login screen.',
      },
      {
        id: 'cl-reconcile',
        title: 'Downtime records reconciled into the EHR',
        detail:
          'Every intake, dose, vital and critical result transcribed with original times and signed by the clinician. Controlled substances reconciled with a witness.',
      },
      {
        id: 'cl-safety',
        title: 'Patient safety events reviewed',
        detail:
          'Identify delayed care, missed doses, duplicate orders and disclosure obligations. Document the review and notify patients when care was affected.',
      },
    ],
  },
  {
    id: 'close',
    number: '06',
    title: 'Close the loop',
    window: '30 days after recovery',
    icon: ClipboardCheck,
    items: [
      {
        id: 'co-notices',
        title: 'Notification file complete',
        detail:
          'Individual, HHS, media and state filings recorded with dates and confirmation numbers. Six-year retention folder exists and is backed up offline.',
      },
      {
        id: 'co-review',
        title: 'Post-incident review held',
        detail:
          'What happened, what worked, what failed and who owns each fix. Blame-free, specific and scheduled within 30 days of recovery.',
      },
      {
        id: 'co-fixes',
        title: 'Fixes assigned with dates',
        detail:
          'Backups, MFA, segmentation, patching and training gaps turned into owned tasks with deadlines — then verify them with a drill.',
      },
    ],
  },
];

export function Recover({ navigate }: { navigate: (route: RouteName) => void }) {
  const { app, updateIncident, addLog, toggleReadiness, pushToast } = useStore();
  const incident = app.incident;
  const [notes, setNotes] = useState(incident.reviewNotes || '');
  const stats = recoveryStats(incident, PHASES);
  const live = ['active', 'contained', 'recovering'].includes(incident.status);

  if (!live && incident.status !== 'closed') {
    return (
      <>
        <PageHead
        icon={<RotateCcw size={24} strokeWidth={1.9} />}
        tone="signal"
          kicker="05 · Recover"
          title="Recovery starts after containment."
          sub="This checklist protects the evidence, sequences the restore, and forces clinical sign-off before anyone declares the clinic open."
          actions={
            <Button variant="primary" icon={Siren} onClick={() => navigate('command')}>
              Go to Command
            </Button>
          }
        />
        <div className="empty">
          <div className="empty-icon">
            <RotateCcw size={18} />
          </div>
          <h3>No incident is open</h3>
          <p>
            You can still read the restoration plan below. Start or declare an incident to record
            progress against it.
          </p>
        </div>
        <div className="card pad-lg" style={{ marginTop: 18 }}>
          <SectionTitle kicker="The order" title="Never restore onto a compromised foundation" />
          <div className="grid-3" style={{ marginTop: 12 }}>
            {PHASES.slice(0, 6).map((phase) => (
              <div key={phase.id}>
                <div className="eyebrow" style={{ marginBottom: 4 }}>{phase.number} · {phase.title}</div>
                <p className="tiny muted" style={{ lineHeight: 1.6 }}>{phase.window}</p>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  }

  function printChecklist() {
    try {
      const html = `<h1>Recovery &amp; restoration checklist</h1>
      <p class="sub">${htmlEscape(app.entity.name)} · detected ${formatDateTime(incident.detectedAt)} · printed ${formatDateTime(new Date().toISOString())}</p>
      ${PHASES.map(
        (phase) => `<h2>${phase.number} · ${phase.title} — ${phase.window}</h2>
        <table><tr><th style="width:8%">Done</th><th>Control</th><th style="width:25%">Owner / date</th></tr>
        ${phase.items
          .map(
            (item) => `<tr><td>${incident.recovery[item.id] ? '✓' : ''}</td><td>${item.title}<br><span class="caption">${item.detail}</span></td><td></td></tr>`,
          )
          .join('')}</table>`,
      ).join('')}
      <h2>Sign-off</h2>
      <div class="sig"><div>Restoration lead</div><div>Clinical sign-off</div></div>`;
      printHtmlDocument('Recovery checklist', html);
    } catch {
      pushToast('Could not open the print view in this browser.', 'error');
    }
  }

  return (
    <>
      <PageHead
        icon={<RotateCcw size={24} strokeWidth={1.9} />}
        tone="signal"
        kicker="05 · Recover"
        title="Restore. Then prove it is safe."
        sub="A clean backup restored onto a compromised domain is a second incident. Work the six phases in order and get a clinician to sign off before you reopen."
        actions={
          <>
            <Button variant="ghost" icon={Printer} onClick={printChecklist}>
              Checklist
            </Button>
            <Button variant="secondary" icon={ArrowRight} onClick={() => navigate('command')}>
              Command
            </Button>
          </>
        }
      />

      {incident.status === 'active' && (
        <div className="banner warn" style={{ marginBottom: 16 }}>
          <TriangleAlert size={15} />
          <div>
            <span className="banner-title">Containment has not been recorded.</span>
            Finish isolation and mark containment before restoring anything. Recovery steps can be
            reviewed now, but do not reconnect a host until the spread is stopped.
          </div>
        </div>
      )}

      <div className="banner danger" style={{ marginBottom: 22 }}>
        <Skull size={16} />
        <div>
          <span className="banner-title">The most dangerous moment is “we’re back.”</span>
          Attackers often wait in backups and dormant accounts for the recovery. Rebuild compromised
          hosts, rotate every credential, restore in stages, and watch the network as it comes back.
        </div>
      </div>

      <div className="split">
        <div className="stack-lg">
          {PHASES.map((phase) => {
            const Icon = phase.icon;
            const done = phase.items.filter((item) => incident.recovery[item.id]).length;
            return (
              <section className="card pad-lg" key={phase.id}>
                <div className="row-between" style={{ alignItems: 'flex-start', marginBottom: 14 }}>
                  <div className="row-top">
                    <span className="phase-badge">{phase.number}</span>
                    <div>
                      <h3 style={{ fontSize: 17 }}>{phase.title}</h3>
                      <p className="tiny dim" style={{ marginTop: 3 }}>{phase.window}</p>
                    </div>
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <Icon size={15} />
                    <Pill tone={done === phase.items.length ? 'safe' : done ? 'warn' : 'muted'}>
                      {done}/{phase.items.length}
                    </Pill>
                  </div>
                </div>
                <div className="checklist">
                  {phase.items.map((item) => (
                    <div className="checklist-row" key={item.id}>
                      <CheckRow
                        checked={Boolean(incident.recovery[item.id])}
                        onChange={() =>
                          updateIncident({
                            recovery: { ...incident.recovery, [item.id]: !incident.recovery[item.id] },
                            status: incident.status === 'contained' ? 'recovering' : incident.status,
                          })
                        }
                        title={item.title}
                        detail={item.detail}
                      />
                    </div>
                  ))}
                </div>
              </section>
            );
          })}

          <section className="card pad-lg">
            <SectionTitle
              kicker="Post-incident review"
              title="What actually happened?"
              sub="Blame-free, specific, and tied to an owner and a date. This is the document that changes the next outcome."
            />
            <Field
              label="Review notes"
              hint="Facts, decisions, what failed, what to change, who owns it and when it will be verified. No patient identifiers."
            >
              <textarea
                className="textarea"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                onBlur={() => {
                  updateIncident({ reviewNotes: notes });
                  addLog('recover', 'Post-incident review notes updated.');
                }}
                placeholder="e.g. Vishing call led to remote access. Backups were offline and restored in 6 hours. Gap: no MFA on VPN. Owner: practice manager. Due: 30 Nov."
                style={{ minHeight: 130 }}
              />
            </Field>
            <div className="hero-actions" style={{ marginTop: 14 }}>
              <Button
                variant="secondary"
                icon={Check}
                onClick={() => {
                  updateIncident({ reviewNotes: notes });
                  addLog('recover', 'Post-incident review signed off.');
                  pushToast('Review notes saved to the incident record.', 'ok');
                }}
              >
                Save review
              </Button>
              <Button variant="ghost" icon={ShieldCheck} onClick={() => navigate('readiness')}>
                Turn gaps into readiness
              </Button>
            </div>
          </section>
        </div>

        <aside className="stack-lg sticky-side">
          <section className="card pad">
            <div className="row-between" style={{ marginBottom: 14 }}>
              <div className="eyebrow">Restoration</div>
              <Pill tone={stats.progress === 1 ? 'safe' : 'warn'} dot>
                {stats.progress === 1 ? 'Complete' : 'In progress'}
              </Pill>
            </div>
            <div className="readiness-score">
              <Ring
                value={stats.progress}
                size={100}
                tone={stats.progress === 1 ? 'mint' : 'amber'}
                caption="verified"
              />
              <div className="score-copy">
                <div className="score-title">{stats.done} of {stats.total}</div>
                <p>Only check a control when it is true and verified — not when it is scheduled.</p>
              </div>
            </div>
            <Progress value={stats.progress} warm={stats.progress < 1} label="Recovery progress" />
            <div className="stack-sm" style={{ marginTop: 16 }}>
              {PHASES.map((phase) => {
                const done = phase.items.filter((item) => incident.recovery[item.id]).length;
                return (
                  <div className="row-between tiny" key={phase.id}>
                    <span className="muted">{phase.number} · {phase.title}</span>
                    <span className="mono" style={{ color: done === phase.items.length ? 'var(--mint)' : 'var(--dim)' }}>
                      {done}/{phase.items.length}
                    </span>
                  </div>
                );
              })}
            </div>
            {stats.progress >= 0.8 && (
              <Button
                variant="primary"
                block
                icon={ArrowRight}
                style={{ marginTop: 16 }}
                onClick={() => navigate('command')}
              >
                Review &amp; close incident
              </Button>
            )}
          </section>

          <section className="card pad">
            <SectionTitle kicker="Restore order" title="Bring it back in stages" />
            <div className="mini-list">
              {[
                'Network core & firewall',
                'EHR application + database',
                'Lab, pharmacy, imaging interfaces',
                'Clinical endpoints',
                'Printers, badges, phones',
              ].map((item, index) => (
                <div className="mini-row" key={item}>
                  <span className="mono tiny dim" style={{ width: 16 }}>{index + 1}</span>
                  {item}
                </div>
              ))}
            </div>
            <p className="tiny dim" style={{ marginTop: 10, lineHeight: 1.6 }}>
              Reconnect one segment at a time and watch. Keep the backup offline until the very end.
            </p>
          </section>

          <section className="card pad">
            <div className="eyebrow" style={{ marginBottom: 10 }}>Do not skip</div>
            <ul className="mini-list">
              <li className="mini-row">
                <span className="ok"><Check size={9} strokeWidth={3} /></span>
                Chain of custody for evidence
              </li>
              <li className="mini-row">
                <span className="ok"><Check size={9} strokeWidth={3} /></span>
                Password + token rotation
              </li>
              <li className="mini-row">
                <span className="ok"><Check size={9} strokeWidth={3} /></span>
                Clinician workflow test
              </li>
              <li className="mini-row">
                <span className="ok"><Check size={9} strokeWidth={3} /></span>
                Paper chart reconciliation
              </li>
            </ul>
          </section>

          <div className="banner warn">
            <Scale size={15} />
            <div>
              <span className="banner-title">Recovery does not erase the notice duty.</span>
              The 60-day clock keeps running while you restore. Keep the notification file current.
            </div>
          </div>

          <section className="card pad">
            <div className="eyebrow">Incident facts</div>
            <div className="stack-sm" style={{ marginTop: 10 }}>
              <div className="row-between tiny">
                <span className="muted">Detected</span>
                <span className="mono">{formatDateTime(incident.detectedAt)}</span>
              </div>
              <div className="row-between tiny">
                <span className="muted">Contained</span>
                <span className="mono">{incident.containedAt ? formatTime(incident.containedAt) : 'Not recorded'}</span>
              </div>
              <div className="row-between tiny">
                <span className="muted">Devices isolated</span>
                <span className="mono">
                  {Object.values(incident.devices).filter((d) => d.status === 'isolated').length}
                </span>
              </div>
            </div>
            <div className="hero-actions" style={{ marginTop: 12 }}>
              <Button variant="ghost" size="sm" icon={FileText} onClick={() => navigate('notify')}>
                Notification file
              </Button>
              <Button variant="ghost" size="sm" icon={RotateCcw} onClick={printChecklist}>
                Print checklist
              </Button>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
