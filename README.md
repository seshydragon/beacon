# Beacon

**An offline-first ransomware response console for small clinics.**

When ransomware locks the front desk, the people in the building are not incident responders. They are receptionists, medical assistants and a practice manager trying to keep patients safe. Beacon turns that first hour into a guided response: pull the right cable, start a paper record that holds up clinically, and start the federal notification clock before anyone has to Google “HIPAA breach” on a phone.

The emergency console has no account, no analytics and no server dependency. It is precached by a service worker and keeps working with Wi-Fi off. An optional **clinic connector** runs separately, holds encrypted provider credentials and can contain a ransomware event automatically after an admin unlocks it with a passcode; the console still opens if that connector is down.

---

## The problem

- A ransomware attack on **Central Ohio Primary Care** in August 2026 exposed the data of **1.4 million people**. The initial access was a voice-phishing call, not a sophisticated exploit.
- Healthcare ransomware downtime has been reported at **$1.9 million per day**, before recovery, regulatory and legal costs. Small clinics do not have a 24/7 security team or a spare data center.
- The federal Breach Notification Rule starts a **60-day outer clock** at discovery. Not at the end of the forensic investigation. Most small practices have never drafted the four notices that clock requires.

Beacon is built for the gap between “the screens are locked” and “the lawyers have arrived.”

### Who it is for

- **Front desk and clinical staff** who need to act in the first ten minutes without a network diagram.
- **Practice managers and privacy officers** who must keep care running and document what happened.
- **Small independent clinics and dental practices** that cannot afford a retainer-based incident response platform.

It is a **drafting and operations aid**, not legal advice and not a certified compliance product.

---

## What is inside

| Module | What it does |
| --- | --- |
| **Incident command** | Ten-minute checklist, live elapsed clock, severity triage, incident timeline, evidence log, and a printable or JSON incident packet tying the record together. |
| **People & call tree** | Named incident roles with backups, an editable vendor/insurer/counsel/authority call tree, and a timestamped call log that feeds the incident timeline. Prints a paper copy for the front desk. |
| **Clinic link** | Optional connector to Microsoft 365, Google Workspace, endpoint protection, backup, EHR and the clinic gateway. AES-256-GCM credential vault, live signal feed and automatic containment after an admin arms it. |
| **Device isolation** | 18 device types with plain-language steps, port-level guidance and explicit warnings for life-safety equipment. Nothing is marked isolated without a timestamp. |
| **Continuity log** | Offline intake, triage acuity, medication administration, vitals, handoff and transfer records. Printable paper kit for when the EHR is gone. |
| **Air-gap relay** | Moves downtime records between isolated devices using animated QR frames. Gzip → AES-256-GCM → CRC-checked chunks. No network, no pairing, no cloud. |
| **Notification assistant** | 60-day deadline engine, four-factor risk analysis, per-state review, and generated individual, substitute, media, HHS and business-associate drafts. |
| **Recovery** | Restore order, identity and access, validation, return-to-service and post-incident review — with an explicit “do not restore the attacker” sequence. |
| **Readiness** | 28 weighted controls across backups, identity, segmentation, clinical downtime procedure and rehearsal. |
| **Tabletop drill** | Eight decisions with immediate teaching points, a score and a printable decision review. |

### The first ten minutes

1. **Declare** — check the symptoms and affected systems. The console starts a clock and a timestamped log.
2. **Call** — the incident lead, clinical lead, IT on-call, insurer and counsel. Log who answered and what they said on the call tree page.
3. **Isolate** — backups first, then the internet handoff, then infected machines. Keep the power on for forensics. Keep the pumps and the 911 line.
4. **Switch to paper** — load the downtime kit, start the patient log, print the forms you need.
5. **Start the clock** — the notification assistant computes the federal deadline from discovery and drafts the notices.
6. **Recover deliberately** — verify backups, rotate credentials, validate before reconnecting.
7. **Rehearse** — run the drill and score readiness before the next bad Tuesday.

If the clinic connector is linked and armed, step 2 may already be running before staff finish reading the ransom note. Autopilot is opt-in, never touches life-safety devices, and never restores production data.

---

## Run it

Requires Node.js 20+ (built and tested on Node 24).

```bash
npm ci
npm run dev       # Vite on :3000 + clinic connector on :8787
```

On first run the connector creates an admin passcode and prints it once in the terminal:

```text
[beacon] first-run admin passcode (shown once, save it now):
[beacon]   XXXXX-XXXXX-XXXXX-XXXXX
```

Enter it on the **Clinic** or **Defense** page. Set `BEACON_ADMIN_PASSCODE` (12+ characters) to choose the passcode yourself. The connector stores only a scrypt hash in `.data/auth.json`. If you lose a generated passcode, set the environment variable or delete `.data/auth.json` and restart.

The dev launcher starts both processes. To run them separately:

```bash
npm run dev:web   # Vite only
npm run dev:api   # connector only
```

Production:

```bash
npm run build     # typecheck + production build + service-worker generation
npm start         # serve dist/ and the connector on :8787
```

`npm run preview` serves the production build through Vite on port 3000 and proxies `/api` to the connector. Use one of `dev` or `preview` at a time — both bind port 3000.

### Deploying the console as static files

The app uses the History API. Configure the host to rewrite unknown paths to `/index.html` so `/command`, `/notify` and the other routes work on a hard refresh. The generated service worker also falls back to the cached shell when offline. If you deploy only `dist/`, the clinic link shows an offline state and every offline module still works.

### Hosting the connector

The connector is a Node.js process (`server/index.mjs`) and cannot be deployed to a static host. It binds to `127.0.0.1:8787` by default. For a hosted deployment:

1. Set `HOST` and `PORT`, put the process behind HTTPS, and ensure only your reverse proxy can reach it. The connector requires an admin passcode and validates `Host` and `Origin` on every request. Add the public hostname to `BEACON_ALLOWED_HOSTS` and, when the browser origin differs from the API host, add its exact origin to `BEACON_ALLOWED_ORIGINS`.
2. Set `BEACON_ADMIN_PASSCODE` from the host's secret store (12+ characters). If it is unset, a random passcode is printed once on first start and stored only as a scrypt hash in `BEACON_DATA_DIR/auth.json`. Sessions last 8 hours, lock after 30 minutes idle and are held in an `HttpOnly; SameSite=Strict` cookie. Five failed logins trigger a five-minute lockout.
3. Persist `BEACON_DATA_DIR` on an encrypted volume. It contains clinic state, the sealed credential records and the passcode hash.
4. Provide `BEACON_VAULT_KEY` from the host's secret store as 32 base64-encoded bytes. If omitted, the connector creates `.data/vault.key` on first run.
5. Do not commit `.data/`, `.env` or the vault key.
6. A live tenant still needs provider app registrations and credentials. The current demo tenant does not contact a real clinic.

---

## Architecture and security model

### Stack

- **React 19 + TypeScript + Vite 8** — zero-install, works in the browser staff already have, and exposes the camera and clipboard APIs without a native app.
- **Offline console: no backend dependency, no third-party scripts, no analytics.** Fonts and libraries are bundled. The optional clinic connector is the only runtime API.
- **Node connector** — built-in `node:http`, no runtime dependencies. Credentials are sealed with AES-256-GCM; the browser receives only a fingerprint and connector status.
- **Web Crypto** — AES-256-GCM with PBKDF2-SHA-256 key derivation (`210,000` iterations for the at-rest log, `80,000` for a short-lived QR transfer).
- **Service worker** generated after the Vite build. Every emitted asset is precached; `/api/` is deliberately network-only; navigation is network-first with a cached shell fallback; assets are cache-first with `ignoreVary` (Vite marks module assets `Vary: Origin`, which otherwise breaks offline boot).
- **QR relay** — `qrcode` renders the frames; `jsQR` analyzes camera frames entirely in memory.
- **Print** — escaped fields and a sandboxed iframe (`allow-same-origin allow-modals`, no scripts) with Letter-size CSS, so no network printer or PDF service is required.
- **Content Security Policy** — strict same-origin policy in the connector's HTTP headers and the built `index.html`. Third-party scripts, frames and connections are blocked.
- **Connector access** — admin passcode (scrypt hash, 12+ characters), `HttpOnly; SameSite=Strict` session cookie, 8-hour session with a 30-minute idle lock, rate-limited login, Host allowlist and Origin checks on every API request. Cross-site and DNS-rebinding requests are rejected before any route runs.

### Data at rest

| Key | Contents |
| --- | --- |
| `beacon.core.v1` | Incident, entity, notice, readiness, roster, call tree, call log and audit log (no patient records). |
| `beacon.phi.v1` | Encrypted envelope for patient records, written only after the operator sets a passphrase. Plaintext patient records are never saved. |
| `.data/clinic.json` | Server-side demo connector state, findings and audit feed. No patient records. |
| `.data/secrets.enc.json` | Connector credentials, AES-256-GCM sealed. The key is in the host secret store or `.data/vault.key`. |
| `.data/auth.json` | scrypt hash of the connector admin passcode. The passcode itself is never stored. |

The encrypted envelope is treated as the source of truth. If the app is closed immediately after encryption is enabled, the next boot still comes up locked even if the small state flag did not flush. A non-sensitive record count travels beside the envelope so the lock screen can show how many records are sealed. The audit log deliberately records actions and timestamps, not patient names, MRNs or medication details.

Unencrypted patient records stay in memory for the current tab only and are cleared on reload. Plaintext records left by older builds are read into memory once and then purged from storage. To keep records across reloads, the operator must set a passphrase and encrypt the log. **There is no recovery phrase.** A forgotten passphrase means the local records are unrecoverable; the app says so before enabling it.

### What this does and does not protect

- Unencrypted patient records are never written to storage. Encrypted records are protected with AES-256-GCM, and the key is destroyed after the 10-minute idle auto-lock.
- The connector passcode, session cookie, Host check and Origin check protect the API from other web pages, cross-site requests and DNS-rebinding pages while the connector runs.
- Does **not** protect against a compromised operating system, a keylogger or malware running as the same user.
- `localStorage` is origin-scoped and can be cleared by the browser or the user. There is no cloud backup. Print or export what matters.
- No independent penetration test has been completed. Before live patient use, have the clinic's security reviewer test the deployment and add HTTPS at the reverse proxy.
- The QR relay is deliberately line-of-sight. Anyone who can see both screens can capture the frames; the 6-digit code and short transfer window protect the contents, not the fact that a transfer occurred.
- The air-gap relay caps a transfer at 60 frames and tells the user to use a file export for larger logs.
- The connector never receives patient records. It carries connector credentials, system inventory, findings and containment actions.
- Demo connector credentials are random placeholders. They are sealed in the vault, but they are not valid for any provider.
- Autopilot contains infrastructure only after an authorised operator arms it. It excludes pumps, monitors, MRI, the 911 line and clinical VLAN 40, and it never restores production data. Disarming stops the next action.

### Notification engine

The deadline engine is built around 45 CFR 164.404–410:

- **Individuals:** without unreasonable delay, 60 days after discovery.
- **HHS OCR:** concurrently with individual notice at 500+ individuals; otherwise an annual log by March 1 of the following year.
- **Media:** 500+ residents of a **single state** — not 500 nationwide. The form collects the largest count in one state separately.
- **Business associates:** notify the covered entity within 60 days.
- **State law:** every selected state is flagged for review because deadlines, thresholds and attorney-general portals vary.
- **Risk:** four-factor assessment (nature/extent, recipient, acquisition, mitigation). High mitigation *lowers* the score; the previous inverted weighting was fixed during verification.
- Presumed-breach language is cautious: the app tells the user to document a low-probability determination, not assume one.

The generated letters use the facts entered above them. Law-enforcement language only appears when the user has recorded that law enforcement was contacted. Placeholders remain for facts the app cannot know.

**Not legal advice.** Have qualified counsel review every notice before it is sent.

---

## Verification

The production build passes TypeScript and bundles successfully. The main end-to-end suite exercises the real UI in Chromium:

- Landing narrative, sources, desktop and mobile layout (no horizontal overflow).
- Declare a critical incident from triage; isolate a backup device; live clock and checklist.
- Name the incident roster, fill an insurer line, log a call, and confirm it reaches the timeline and the incident packet.
- Load a demo shift, record a medication, encrypt the patient log, reload, unlock it, and confirm records survive.
- The 500+ path, media statement, HHS working record, print packet contents.
- Readiness scoring, the eight-decision drill, recovery controls.
- QR relay preparation, camera-denied failure path, and CSV export.
- Direct navigation to every console route.
- **Offline:** install the service worker, switch the browser offline, reload, and open the console.
- **Air-gap transfer:** decode the animated QR frames back out of the canvas, verify every CRC, reassemble the ciphertext, decrypt it with the transfer code, gunzip it and compare all three patient records.

The clinic connector has its own test suite (`npm run test:clinic`): the vault round-trip and tamper detection, passcode hashing and rate limiting, session expiry, unauthenticated rejection, Host and Origin checks, CSP headers, the arm gate, the full playbook, the kill switch, the life-safety skips, and the HTTP flow. It uses only Node's built-in test runner.

Two UI helper scripts are included for the browser QA (`scripts/verify.mjs` and `scripts/verify-transfer.mjs`). They require Playwright and a Chromium binary, which are intentionally not application dependencies:

```bash
npm i -D playwright
npx playwright install chromium
node scripts/verify.mjs
node scripts/verify-transfer.mjs
```

Not verified here: a physical phone camera scanning a laptop screen, screen-reader traversal, every state’s current breach statute, or real clinical/legal review. Those remain explicit limitations.

---

## Project map

```text
src/
  lib/
    crypto.ts     AES-GCM sealing, PBKDF2, CRC32, base64 helpers
    data.ts       Device library, PHI types, readiness controls, drill, states
    derive.ts     Readiness math, gaps, grades
    forms.ts      Printable downtime forms
    hipaa.ts      Deadlines, risk analysis, notice drafts, CSV register
    print.ts      Letter-size iframe printing
    people.ts     Roster and call-tree seed data, coverage gaps
    packet.ts     Incident packet, call-tree print and call-log CSV
    store.tsx     localStorage persistence, encryption lifecycle, audit log
    clinic.ts     Typed connector client and polling hook
    types.ts      Domain types
  components/     Shell, brand, QR relay, UI primitives
  pages/          Landing, Command, People, Clinic, Isolate, Continuity, Notify, Recover, Readiness, Drill
server/
  index.mjs       Connector entrypoint
  server.mjs      HTTP API, SSE stream and built-app serving
  clinic.mjs      Demo connectors, detection, autopilot and safety gates
  vault.mjs       AES-256-GCM credential vault
  clinic.test.mjs Node test suite
scripts/
  dev.mjs         Starts Vite and the connector together
  build-sw.mjs    Post-build service worker and asset manifest
```

---

## Submission notes

### 1. Purpose and audience

Beacon is an emergency console for small clinics under ransomware attack. Its audience is the people already in the building — front desk, medical assistants, the practice manager and the privacy officer — not a security operations center. It converts a panic into a sequenced response: isolate the right hardware, keep care running on paper, and start the legally required notification work.

### 2. Inspiration

The 2026 Central Ohio Primary Care breach exposed 1.4 million patients after a voice-phishing call. Health records are unusually valuable, and small clinics cannot staff the defenses of a hospital system. The gap is not another dashboard: it is the first hour, when staff do not know which cable to pull and the 60-day clock has already started. The app is designed around that gap.

### 3. Stack and technical choices

React, TypeScript and Vite were chosen because the tool has to run on the browser a clinic already has, install as a PWA, work with no network, and reach the camera and Web Crypto APIs without an app store. AES-256-GCM and PBKDF2 protect the downtime log at rest. A generated service worker makes the app shell available offline. `qrcode` and `jsQR` implement the air-gap relay entirely in the browser. The optional clinic connector is a separate Node process: it holds provider credentials in an AES-256-GCM vault, exposes only fingerprints to the browser, and can contain identity, endpoint, network, backup and EHR exposure. The demo tenant is simulated; live provider adapters still need their own app registrations and credentials.

### 4. Technical hurdle

A static QR code cannot carry a patient log. The relay compresses the records with gzip, seals them with AES-GCM, base64-encodes the envelope, splits it into 620-character chunks and labels each frame `BCN1|transferId|index|total|crc32|payload`. The sender cycles frames every 650 ms; the receiver checks every CRC, rejects corrupt frames, waits until all chunks for one transfer ID are present, then decrypts and merges by patient ID. A second real bug was offline boot: Vite serves module assets with `Vary: Origin`, so the precache and the `crossorigin` module request did not match. The service worker now uses `ignoreVary` for cache lookups and returns a 504 for a missing asset instead of the HTML shell, which previously produced a blank screen.

### 5. Future work

- WebAuthn/biometric unlock in front of the passphrase, plus hardware-key support for the privacy officer.
- Adaptive QR density and fountain coding so a large log can be relayed in fewer, faster frames.
- A maintained state-by-state deadline library with attorney-general portal links and filing evidence.
- Encrypted local mesh sync for multiple clinic devices, without introducing a cloud dependency.
- Live provider adapters for Microsoft Graph, Google Admin SDK, CrowdStrike, Veeam and the chosen EHR, with vendor app review and credential onboarding.
- Signed, append-only audit records and SSO or hardware-key sign-in for hosted multi-user deployments.
- Accessibility audit and a facilitator mode for tabletop drills.

---

## Sources

- [HHS — HIPAA Breach Notification Rule](https://www.hhs.gov/hipaa/for-professionals/breach-notification/index.html)
- [HHS OCR — breach risk assessment guidance](https://www.hhs.gov/hipaa/for-professionals/breach-notification/guidance/index.html)
- [CISA — #StopRansomware](https://www.cisa.gov/stopransomware)
- [FBI IC3](https://www.ic3.gov)
- [Columbus Dispatch — Central Ohio Primary Care breach](https://www.dispatch.com/story/news/healthcare/2026/10/15/central-ohio-primary-care-group-cyberattack-private-health-data-breach/92266445007/)
- [Healthcare IT News — ransomware downtime costs $1.9M per day](https://www.healthcareitnews.com/news/ransomware-downtime-costs-us-healthcare-organizations-19m-daily)
- [IBM — Cost of a Data Breach](https://www.ibm.com/reports/data-breach)
- [NIST Cybersecurity Framework](https://www.nist.gov/cyberframework)

Incident statistics are third-party reporting, not measurements made by this project. Legal content is a drafting aid; state law and counsel decide.
