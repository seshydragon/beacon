import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Cable,
  Check,
  ClipboardList,
  FileText,
  Fingerprint,
  Lock,
  Play,
  QrCode,
  RotateCcw,
  ShieldCheck,
  ShieldAlert,
  Siren,
  Timer,
  WifiOff,
} from 'lucide-react';
import type { RouteName } from '../lib/types';
import { Brand } from '../components/Brand';
import { Button, Pill, useNow } from '../components/ui';
import { LangToggle } from '../components/LangToggle';
import { clockFromMs } from '../lib/utils';

function MockConsole() {
  const [start] = useState(() => Date.now() - 872_000);
  const now = useNow(1000);
  return (
    <div className="mock-wrap">
      <div className="mock">
        <div className="mock-bar">
          <div className="mock-lights" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <span className="mock-bar-title">Cedar Hollow Family Medicine / incident 04-22</span>
          <span className="mock-badge">Sample</span>
        </div>
        <div className="mock-body">
          <div className="mock-incident">
            <div>
              <div className="mock-clock-label">Incident elapsed</div>
              <div className="mock-clock">T+ {clockFromMs(now - start)}</div>
              <div className="tiny dim" style={{ marginTop: 4 }}>
                08:12 · ransom note, front desk PC
              </div>
            </div>
            <Pill tone="danger" dot pulse>
              Active
            </Pill>
          </div>

          <div style={{ marginTop: 4 }}>
            <div className="mock-step">
              <span className="mock-check done">
                <Check size={10} strokeWidth={3} />
              </span>
              <span className="mock-step-text">
                <span className="t">08:13 · BACKUPS</span>
                Backup NAS and USB drives physically disconnected
              </span>
            </div>
            <div className="mock-step">
              <span className="mock-check done">
                <Check size={10} strokeWidth={3} />
              </span>
              <span className="mock-step-text">
                <span className="t">08:14 · WORKSTATIONS</span>
                3 front desk and exam room machines cut at the wall
              </span>
            </div>
            <div className="mock-step">
              <span className="mock-check" />
              <span className="mock-step-text">
                <span className="t">NEXT · 00:05</span>
                Disconnect the internet handoff — keep pumps and 911 line
              </span>
            </div>
          </div>

          <div className="mock-foot">
            <div className="mock-ring">
              <div className="mini-ring">
                <span>5/8</span>
              </div>
              <div>
                <div style={{ fontSize: 10.5, color: 'var(--ink-2)' }}>First 10 minutes</div>
                <div className="tiny dim">Containment 6 / 18 devices</div>
              </div>
            </div>
            <span className="pill safe" style={{ fontSize: 8 }}>
              <Lock size={9} /> PHI sealed
            </span>
          </div>
        </div>
      </div>
      <div className="floating-note">
        <span className="led" /> Demo console · runs without a network
      </div>
    </div>
  );
}

const SOURCES = [
  {
    label: 'HHS — HIPAA Breach Notification Rule (45 CFR 164.400–414)',
    href: 'https://www.hhs.gov/hipaa/for-professionals/breach-notification/index.html',
  },
  {
    label: 'HHS OCR — breach risk assessment guidance',
    href: 'https://www.hhs.gov/hipaa/for-professionals/breach-notification/guidance/index.html',
  },
  {
    label: 'CISA — #StopRansomware guidance and reporting',
    href: 'https://www.cisa.gov/stopransomware',
  },
  { label: 'FBI — Internet Crime Complaint Center (IC3)', href: 'https://www.ic3.gov' },
  {
    label: 'Columbus Dispatch — Central Ohio Primary Care breach, 1.4M patients',
    href: 'https://www.dispatch.com/story/news/healthcare/2026/10/15/central-ohio-primary-care-group-cyberattack-private-health-data-breach/92266445007/',
  },
  {
    label: 'Healthcare IT News — ransomware downtime costs $1.9M per day',
    href: 'https://www.healthcareitnews.com/news/ransomware-downtime-costs-us-healthcare-organizations-19m-daily',
  },
  { label: 'IBM — Cost of a Data Breach report', href: 'https://www.ibm.com/reports/data-breach' },
  { label: 'NIST — Cybersecurity Framework', href: 'https://www.nist.gov/cyberframework' },
];

export function Landing({ navigate }: { navigate: (route: RouteName) => void }) {
  return (
    <div className="land">
      <header className="land-nav">
        <div className="land-nav-inner">
          <Brand onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} />
          <nav className="land-links" aria-label="Overview">
            <a href="#why">Why</a>
            <a href="#response">The response</a>
            <a href="#modules">What’s inside</a>
            <a href="#engineering">Engineering</a>
            <a href="#sources">Sources</a>
          </nav>
          <div className="row" style={{ gap: 8 }}>
            <LangToggle />
            <Button
              variant="ghost"
              size="sm"
              icon={Play}
              onClick={() => navigate('drill')}
              className="hide-mobile"
            >
              Run a drill
            </Button>
            <Button variant="primary" size="sm" icon={Siren} onClick={() => navigate('command')}>
              Open console
            </Button>
          </div>
        </div>
      </header>

      <main>
        <section className="hero">
          <div>
            <div className="hero-kicker">Clinic ransomware response · offline</div>
            <h1 className="hero-title">
              A ransomware attack
              <span className="serif">is a clinical emergency.</span>
            </h1>
            <p className="hero-sub">
              Beacon is an offline console for small clinics. It tells staff which cable to pull,
              keeps patient care on paper, and tracks every HIPAA notice from discovery to deadline.
              No account, no server, no patient data sent anywhere.
            </p>
            <div className="hero-actions">
              <Button variant="primary" size="lg" icon={Siren} onClick={() => navigate('command')}>
                Open the incident console
              </Button>
              <Button variant="secondary" size="lg" icon={Play} onClick={() => navigate('drill')}>
                Run the drill
              </Button>
            </div>
            <div className="hero-trust">
              <span>
                <WifiOff size={11} /> Works with the internet down
              </span>
              <span>
                <Lock size={11} /> Patient data stays local
              </span>
              <span>
                <Cable size={11} /> Clinic link optional
              </span>
            </div>
          </div>
          <MockConsole />
        </section>

        <section className="stat-band">
          <div className="stat-band-inner">
            <div className="stat-block">
              <div className="stat-big">
                $1.9<em>M</em>
              </div>
              <div className="stat-desc">
                Reported cost of a single day of ransomware downtime for a US healthcare organization.
              </div>
            </div>
            <div className="stat-block">
              <div className="stat-big">
                1.4<em>M</em>
              </div>
              <div className="stat-desc">
                Patients in the August 2026 Central Ohio Primary Care breach. Reported initial access:
                a vishing call.
              </div>
            </div>
            <div className="stat-block">
              <div className="stat-big">
                ~10<em>×</em>
              </div>
              <div className="stat-desc">
                Reported resale value of a health record on criminal markets compared with a payment
                card.
              </div>
            </div>
            <div className="stat-block">
              <div className="stat-big">
                60<em> days</em>
              </div>
              <div className="stat-desc">
                The federal outer limit to notify patients after discovering a breach. It starts
                whether you are ready or not.
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="why">
          <div className="section-head">
            <div>
              <div className="section-kicker">The failure mode</div>
              <h2 className="section-title">
                A clinic has hospital-sized risk and <span className="serif">no security team.</span>
              </h2>
            </div>
            <p className="section-lede">
              Ransomware is not a data problem that happens to also affect care. It is a care problem
              that arrives through a phone call, a spreadsheet, or an appliance nobody patched.
            </p>
          </div>

          <div className="steps-3">
            <article className="step-big">
              <div className="num">01</div>
              <h3>The record disappears</h3>
              <p>
                Scheduling, notes, e-prescribing, labs and imaging all sit behind the same network.
                One credential phished during a busy morning can take every one of them offline at
                once — including the printers.
              </p>
              <div className="step-tag">Minutes, not days</div>
            </article>
            <article className="step-big">
              <div className="num">02</div>
              <h3>The room improvises</h3>
              <p>
                Staff reach for sticky notes and personal phones. Doses get missed, allergies go
                unrecorded, and a well-meaning workaround becomes a second privacy breach before the
                first one is even understood.
              </p>
              <div className="step-tag">The second emergency</div>
            </article>
            <article className="step-big">
              <div className="num">03</div>
              <h3>The law keeps moving</h3>
              <p>
                HIPAA starts the 60-day notification clock at discovery. Five hundred patients in a
                state triggers HHS and media notice. Nobody at the front desk has ever drafted those
                letters — or knows who has to sign them.
              </p>
              <div className="step-tag">60 days, then penalties</div>
            </article>
          </div>

          <div className="bento" style={{ marginTop: 14 }}>
            <article className="bento-card wide">
              <div className="bento-kicker">
                <ShieldAlert size={13} /> August 2026 · Ohio
              </div>
              <h3>1.4 million patients. One convincing conversation.</h3>
              <p>
                Central Ohio Primary Care discovered a ransomware intrusion on 25 August 2026 and
                disclosed a breach affecting about 1.4 million people in October. Reporting points to
                social engineering — vishing — as the way in. No advanced exploit required. A human
                being talked into opening a door.
              </p>
              <a
                className="link small"
                href="https://www.dispatch.com/story/news/healthcare/2026/10/15/central-ohio-primary-care-group-cyberattack-private-health-data-breach/92266445007/"
                target="_blank"
                rel="noreferrer noopener"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 16 }}
              >
                Read the reporting <ArrowUpRight size={12} />
              </a>
            </article>
            <article className="bento-card full">
              <div className="bento-kicker">
                <ClipboardList size={13} /> Who it is for
              </div>
              <h3>Small enough to be exposed.</h3>
              <ul className="mini-list" style={{ marginTop: 14 }}>
                <li className="mini-row">Independent practices &amp; clinics</li>
                <li className="mini-row">Dental and specialty offices</li>
                <li className="mini-row">Rural health &amp; FQHC sites</li>
                <li className="mini-row">The manager, nurse or privacy officer on call</li>
              </ul>
            </article>
          </div>
        </section>

        <section className="section" id="response" style={{ paddingTop: 20 }}>
          <div className="section-head">
            <div>
              <div className="section-kicker">The response</div>
              <h2 className="section-title">
                Three things must happen <span className="serif">at the same time.</span>
              </h2>
            </div>
            <p className="section-lede">
              Stop the spread, keep treating patients, and start the legal clock. Beacon runs all three
              as one guided incident — not three binders in a cupboard.
            </p>
          </div>
          <div className="steps-3">
            <article className="step-big">
              <div className="num">CONTAIN</div>
              <h3>Pull the right cable.</h3>
              <p>
                Device-by-device physical steps written for non-technical staff. Protect the backups
                first, disconnect the internet handoff without killing life-safety devices, timestamp
                every action, and preserve evidence instead of rebooting it.
              </p>
              <div className="step-tag">Interactive isolation checklist</div>
            </article>
            <article className="step-big">
              <div className="num">CONTINUE</div>
              <h3>Care continues on paper.</h3>
              <p>
                A downtime intake log, medication administration record and vitals flow sheet that
                print and work with no power beyond the laptop. Every entry is timed and exportable
                for reconciliation into the EHR. Records stay in memory only unless you encrypt them
                with a passphrase.
              </p>
              <div className="step-tag">Offline clinical record</div>
            </article>
            <article className="step-big">
              <div className="num">NOTIFY</div>
              <h3>Start the clock. Then the letters.</h3>
              <p>
                A deadline engine counts from discovery, applies the 500-person and per-state media
                thresholds, scores the four-factor risk test, and drafts individual, HHS, media and
                business-associate notices with every required HIPAA element.
              </p>
              <div className="step-tag">Deadlines &amp; legal drafts</div>
            </article>
          </div>
        </section>

        <section className="section" id="modules" style={{ paddingTop: 26 }}>
          <div className="section-head">
            <div>
              <div className="section-kicker">What’s inside</div>
              <h2 className="section-title">
                Seven tools. One <span className="serif">incident.</span>
              </h2>
            </div>
            <p className="section-lede">
              Every offline screen is usable at 2am by someone who has never handled an incident.
              The optional clinic link is the one part that needs a network — and the console still
              opens without it.
            </p>
          </div>

          <div className="bento">
            <article className="bento-card wide">
              <div className="bento-kicker">
                <WifiOff size={13} /> 01 · Isolate
              </div>
              <h3>Pull the right cable, not all of them.</h3>
              <p>
                Eighteen device types with plain-language steps, warnings for life-safety equipment,
                and a rule that backups get disconnected before anybody investigates. Critical devices
                cannot be quietly skipped.
              </p>
              <div className="bento-visual">
                <div className="mini-list">
                  <div className="mini-row">
                    <span className="ok">
                      <Check size={9} strokeWidth={3} />
                    </span>
                    Backup NAS — disconnected 08:16
                    <span className="tag">critical</span>
                  </div>
                  <div className="mini-row">
                    <span className="ok">
                      <Check size={9} strokeWidth={3} />
                    </span>
                    Front desk workstation — isolated 08:14
                    <span className="tag">critical</span>
                  </div>
                  <div className="mini-row">
                    <span className="todo" />
                    Wi-Fi access points — step 1 of 3
                    <span className="tag">next</span>
                  </div>
                  <div className="mini-row">
                    <span className="todo" />
                    Infusion pumps — call biomed first
                    <span className="tag">care</span>
                  </div>
                </div>
              </div>
            </article>

            <article className="bento-card full">
              <div className="bento-kicker">
                <ClipboardList size={13} /> 02 · Continuity
              </div>
              <h3>Care continues on paper.</h3>
              <p>
                Structured intake, MAR and vitals entries. One tap generates a printable downtime kit
                and a shift handoff that a covering clinician can actually use.
              </p>
              <div className="bento-visual">
                <div className="mini-list">
                  <div className="mini-row">
                    M. Alvarez <span className="tag">ESI 2</span>
                  </div>
                  <div className="mini-row">
                    T. Nguyen <span className="tag">ESI 4</span>
                  </div>
                  <div className="mini-row">
                    R. Patel <span className="tag">ESI 3</span>
                  </div>
                </div>
                <div className="tiny dim" style={{ marginTop: 9 }}>
                  3 patients · 5 meds · 3 vitals sets · all offline
                </div>
              </div>
            </article>

            <article className="bento-card full">
              <div className="bento-kicker">
                <FileText size={13} /> 03 · Notify
              </div>
              <h3>The clock is already running.</h3>
              <p>
                Deadline cards for individuals, HHS, media and state law. Letter drafts include the
                five required elements — not a blank template.
              </p>
              <div className="deadline-visual">
                <div>
                  <div className="big">T− 47</div>
                  <div className="lbl">days to individual notice</div>
                  <div className="bar">
                    <span />
                  </div>
                </div>
                <Pill tone="warn">60-day</Pill>
              </div>
            </article>

            <article className="bento-card half">
              <div className="bento-kicker">
                <RotateCcw size={13} /> 04 · Recover
              </div>
              <h3>Restore. Don’t re-infect.</h3>
              <p>
                A phased restoration order that starts with evidence and credentials, not a clean
                backup dropped onto a compromised domain.
              </p>
              <div className="hero-trust" style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
                <span>
                  <Check size={10} /> Evidence preserved
                </span>
                <span>
                  <Check size={10} /> Clinician sign-off
                </span>
              </div>
            </article>

            <article className="bento-card half">
              <div className="bento-kicker">
                <ShieldCheck size={13} /> 05 · Readiness
              </div>
              <h3>Rehearse before you’re forced to.</h3>
              <p>
                Twenty-eight weighted controls, a plain-English score, and a no-EHR drill that scores
                the decisions staff make while the screen is dark.
              </p>
              <div className="bento-visual">
                <div className="category-bars">
                  <div className="category-row">
                    <span className="cat-name">Backups</span>
                    <div className="progress">
                      <span style={{ width: '62%' }} />
                    </div>
                    <span className="cat-value">62%</span>
                  </div>
                  <div className="category-row">
                    <span className="cat-name">Access</span>
                    <div className="progress">
                      <span style={{ width: '38%' }} />
                    </div>
                    <span className="cat-value">38%</span>
                  </div>
                  <div className="category-row">
                    <span className="cat-name">Continuity</span>
                    <div className="progress">
                      <span style={{ width: '80%' }} />
                    </div>
                    <span className="cat-value">80%</span>
                  </div>
                </div>
              </div>
            </article>

            <article className="bento-card full">
              <div className="bento-kicker">
                <QrCode size={13} /> 06 · Air-gap relay
              </div>
              <h3>Move records with a camera, not a network.</h3>
              <p>
                Encrypted records split into QR frames, read by the receiving device’s camera, with a
                checksum on every frame. No Wi-Fi, no USB stick, no email.
              </p>
              <div className="bento-visual" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="qr-progress" style={{ margin: 0, maxWidth: 170 }}>
                  {Array.from({ length: 9 }).map((_, index) => (
                    <i key={index} className={index < 6 ? 'got' : undefined} />
                  ))}
                </div>
                <span className="mono" style={{ fontSize: 9, color: 'var(--mint)' }}>
                  6 / 9
                </span>
              </div>
            </article>

            <article className="bento-card full">
              <div className="bento-kicker">
                <Cable size={13} /> 07 · Clinic link
              </div>
              <h3>See the systems. Contain them before the call.</h3>
              <p>
                An optional connector holds sealed credentials for identity, endpoint protection,
                backup, EHR and the local gateway. When a ransomware signal matches, autopilot can
                revoke sessions, isolate hosts and lock a clean restore point without waiting for a
                click. Life-safety devices are excluded. The current build runs against a demo tenant.
              </p>
              <div className="bento-visual">
                <div className="mini-list">
                  <div className="mini-row">
                    <span className="ok">
                      <Check size={9} strokeWidth={3} />
                    </span>
                    Microsoft 365 — sessions revoked
                    <span className="tag">identity</span>
                  </div>
                  <div className="mini-row">
                    <span className="ok">
                      <Check size={9} strokeWidth={3} />
                    </span>
                    BILLING-SRV — isolated, power on
                    <span className="tag">endpoint</span>
                  </div>
                  <div className="mini-row">
                    <span className="todo" />
                    INFUSION-PUMP-02 — held for biomed
                    <span className="tag">life safety</span>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </section>

        <section className="section tight" id="engineering">
          <div className="section-head">
            <div>
              <div className="section-kicker">Engineering</div>
              <h2 className="section-title">
                The hard part isn’t the checklist. It’s <span className="serif">offline.</span>
              </h2>
            </div>
            <p className="section-lede">
              The emergency console has to work with no server at all. Beacon keeps that console
              static and local, and puts the optional clinic connector in a separate process that can
              fail without taking the patient log, notices or recovery plan with it.
            </p>
          </div>

          <div className="tech-block">
            <div className="tech-list">
              {[
                {
                  n: '01',
                  h: 'Offline by construction',
                  p: 'A generated service worker precaches the entire app shell at install. Fonts, icons and code are bundled — not fetched from a CDN. Reload with Wi-Fi off and it still opens.',
                  code: 'service worker',
                },
                {
                  n: '02',
                  h: 'No plaintext patient records at rest',
                  p: 'The downtime log stays in memory only until you seal it with AES-256-GCM using a passphrase stretched with PBKDF2-SHA-256 (210,000 iterations). The key lives only in memory and is destroyed on auto-lock.',
                  code: 'Web Crypto',
                },
                {
                  n: '03',
                  h: 'Resilient local state',
                  p: 'Incident state is written to localStorage behind a debounced queue. Patient records are never written in plaintext; an encrypted envelope holds them only after you set a passphrase. Survives reloads mid-incident without a server dependency.',
                  code: 'localStorage only',
                },
                {
                  n: '04',
                  h: 'Air-gapped transfer',
                  p: 'Records are gzip-compressed, encrypted, base64-chunked into QR frames and checksummed with CRC32. A camera receiver reassembles only complete frames and merges by record ID.',
                  code: 'QR + jsQR',
                },
                {
                  n: '05',
                  h: 'A real deadline engine',
                  p: 'Dates are computed from discovery, not from the forensic report. The 500-individual threshold switches HHS and media obligations, and every letter carries the five required notice elements.',
                  code: '45 CFR 164.404–410',
                },
                {
                  n: '06',
                  h: 'Recovery-safe by design',
                  p: 'Destructive actions are gated, every containment action is timestamped for the evidence log, and the entire downtime packet prints without a network printer or a cloud account.',
                  code: 'print-native',
                },
                {
                  n: '07',
                  h: 'An optional, separate connector',
                  p: 'Clinic credentials live in a Node service behind AES-256-GCM, never in the browser. The console does not call it unless you open Clinic, and the automatic playbook is disarmed until an authorised operator arms it.',
                  code: 'AES-256-GCM',
                },
              ].map((item) => (
                <div className="tech-item" key={item.n}>
                  <span className="tech-index">{item.n}</span>
                  <div>
                    <h4>{item.h}</h4>
                    <p>
                      {item.p} <code>{item.code}</code>
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div>
              <div className="offline-proof">
                <div className="row-between" style={{ marginBottom: 10 }}>
                  <div className="eyebrow">Offline proof</div>
                  <Pill tone="safe" dot>
                    Console local
                  </Pill>
                </div>
                {[
                  ['Console third-party requests', 'none'],
                  ['Accounts required', 'none'],
                  ['Third-party scripts', 'none'],
                  ['Patient data location', 'this device'],
                  ['Clinic connector', 'optional'],
                  ['Console works offline', 'by design'],
                ].map(([label, value]) => (
                  <div className="proof-row" key={label}>
                    <span>{label}</span>
                    <span>{value}</span>
                  </div>
                ))}
                <p className="tiny dim" style={{ marginTop: 12, lineHeight: 1.6 }}>
                  Try it: open the console, switch off Wi-Fi, then reload. The incident clock keeps
                  running.
                </p>
              </div>

              <div className="card pad" style={{ marginTop: 14 }}>
                <div className="eyebrow" style={{ marginBottom: 10 }}>
                  Stack
                </div>
                <div className="row wrap" style={{ gap: 6 }}>
                  {['React 19', 'TypeScript', 'Vite', 'Web Crypto', 'Service Worker', 'jsQR', 'Optional connector'].map(
                    (tech) => (
                      <Pill key={tech}>{tech}</Pill>
                    ),
                  )}
                </div>
                <div className="row" style={{ gap: 10, marginTop: 16, alignItems: 'flex-start' }}>
                  <Fingerprint size={16} style={{ color: 'var(--signal)', flexShrink: 0, marginTop: 2 }} />
                  <p className="tiny muted" style={{ lineHeight: 1.6 }}>
                    Designed so the tool that helps you survive a breach does not create a second one.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="sources" id="sources">
          <div className="sources-inner">
            <div className="section-kicker">Sources &amp; limits</div>
            <h2 className="section-title" style={{ fontSize: 32 }}>
              Show your work.
            </h2>
            <p className="section-lede" style={{ marginTop: 12 }}>
              Incident statistics are industry and press reporting, not measured by this project.
              Legal content is a drafting aid based on the federal Breach Notification Rule; state law
              and counsel still decide.
            </p>
            <div className="source-list">
              {SOURCES.map((source) => (
                <a key={source.label} href={source.href} target="_blank" rel="noreferrer noopener">
                  <span>{source.label}</span>
                  <ArrowUpRight size={13} />
                </a>
              ))}
            </div>
            <p className="legal-note">
              <strong>Not legal advice.</strong> Beacon generates draft notices and deadline
              calculations for operational use. Notification obligations depend on facts known at the
              time, the entity’s role, the states involved and current HHS guidance. Have qualified
              counsel review before you send anything. Beacon does not transmit, store or back up data
              anywhere except the browser on which it runs. If you clear site data or lose the device,
              the record is gone. Print or export it.
            </p>
          </div>
        </section>

        <section className="cta-final">
          <div className="cta-inner">
            <div className="section-kicker" style={{ justifyContent: 'center' }}>
              Before the next incident
            </div>
            <h2>
              Read the plan now.
              <br />
              <span className="serif">Not at 8am with a dark screen.</span>
            </h2>
            <p>
              Walk through a sample incident, run the drill, or open the console and declare one for
              real. No sign-up, and patient records never reach the clinic connector.
            </p>
            <div className="hero-actions">
              <Button variant="primary" size="lg" icon={Siren} onClick={() => navigate('command')}>
                Open the console
              </Button>
              <Button variant="ghost" size="lg" icon={ArrowRight} onClick={() => navigate('drill')}>
                Run the drill
              </Button>
            </div>
            <div
              className="row"
              style={{ justifyContent: 'center', gap: 16, marginTop: 22, flexWrap: 'wrap' }}
            >
              <span className="pill safe">
                <span className="dot" /> Offline ready
              </span>
              <span className="pill">
                <Timer size={10} /> 60-day tracker
              </span>
              <span className="pill">
                <ShieldCheck size={10} /> AES-256-GCM
              </span>
            </div>
          </div>
        </section>
      </main>

      <footer className="land-footer">
        <div className="row">
          <Brand compact />
          <span>Clinic ransomware response, offline.</span>
        </div>
        <div className="row">
          <span>Built for the 2026 Congressional App Challenge</span>
          <span>Cedar Hollow Family Medicine is fictional sample data</span>
        </div>
      </footer>
    </div>
  );
}
