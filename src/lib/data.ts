import type { Device, FirstStep, Symptom } from './types';

export const SYMPTOMS: Symptom[] = [
  { id: 'ransom-note', label: 'Ransom note on screen or in folders', weight: 5 },
  { id: 'encrypted-files', label: 'Files renamed or won’t open (.locked, .encrypted)', weight: 5 },
  { id: 'ehr-down', label: 'EHR / practice management system won’t load', weight: 4 },
  { id: 'server-down', label: 'Server or shared drive is unreachable', weight: 4 },
  { id: 'locked-out', label: 'Staff locked out of accounts or email', weight: 3 },
  { id: 'popups', label: 'Unexplained pop-ups or antivirus alerts', weight: 3 },
  { id: 'slow', label: 'Network or computers suddenly very slow', weight: 2 },
  { id: 'printers', label: 'Printers printing junk or dropping offline', weight: 2 },
  { id: 'patient-calls', label: 'Patients report strange emails or calls from us', weight: 3 },
  { id: 'threat', label: 'We received a threatening email or call', weight: 4 },
  { id: 'none', label: 'None of these — something else feels wrong', weight: 1 },
];

export const FIRST_TEN: FirstStep[] = [
  {
    id: 'freeze',
    minute: '00:00',
    title: 'Freeze the affected machine',
    detail:
      'Do not reboot, shut down or delete anything. Photograph the screen with a clinic phone. Memory can hold the only evidence of how they got in.',
    role: 'Whoever is at the screen',
  },
  {
    id: 'cut-cord',
    minute: '00:01',
    title: 'Cut the cord',
    detail:
      'Unplug the Ethernet cable at the wall jack — not at the computer. Turn off Wi-Fi. Leave the computer powered on. Put a DO NOT USE sign on it.',
    role: 'Front desk / clinician',
  },
  {
    id: 'backups',
    minute: '00:02',
    title: 'Protect the backups first',
    detail:
      'Ransomware hunts backups before it asks for money. Unplug USB and NAS backup drives. Power down a dedicated backup appliance. Do not browse it.',
    role: 'Practice manager',
  },
  {
    id: 'page',
    minute: '00:03',
    title: 'Page your people',
    detail:
      'Call the incident lead, your IT provider, the privacy officer and the medical director — on mobile phones, not clinic email or chat.',
    role: 'Practice manager',
  },
  {
    id: 'network',
    minute: '00:05',
    title: 'Stop the spread, not the care',
    detail:
      'Disconnect the clinic from the internet at the ISP handoff, not by switching off everything. Keep life-safety devices and at least one working phone line.',
    role: 'IT / incident lead',
  },
  {
    id: 'paper',
    minute: '00:07',
    title: 'Start the paper record',
    detail:
      'Open Continuity and record the downtime start time. Assign one scribe per shift. Every patient, dose and result gets a time and a signature.',
    role: 'Charge nurse',
  },
  {
    id: 'report',
    minute: '00:08',
    title: 'Report to the authorities',
    detail:
      'Call CISA at 1-888-282-0870 and file with the FBI at ic3.gov. Notify local police. Do not contact or negotiate with the attacker yourself.',
    role: 'Incident lead',
  },
  {
    id: 'evidence',
    minute: '00:10',
    title: 'Start an evidence log',
    detail:
      'Write down what happened, who touched what, and when. Keep the ransom note, screenshots and any USB drives. Do not reimage until forensics says so.',
    role: 'Incident lead',
  },
];

export const DEVICE_GROUPS: Array<{ name: string; blurb: string }> = [
  { name: 'Backups — do this first', blurb: 'The fastest way to turn a bad day into an unrecoverable one is to lose the backups.' },
  { name: 'Workstations', blurb: 'Isolate the machine you can see. Do not power it off; evidence lives in memory.' },
  { name: 'Servers', blurb: 'Cut the network, keep the power. Your IT provider needs the running state.' },
  { name: 'Network', blurb: 'Break the paths the attacker is using. Keep life-safety connectivity where it is safe to do so.' },
  { name: 'Clinical devices', blurb: 'Never disconnect something attached to a patient. Coordinate with biomed and the vendor.' },
  { name: 'Peripherals & communications', blurb: 'These are overlooked footholds and they also carry patient data.' },
];

export const DEVICES: Device[] = [
  {
    id: 'backup-nas',
    name: 'Backup drive or NAS',
    group: 'Backups — do this first',
    critical: true,
    why: 'Backups are the first thing modern ransomware deletes.',
    steps: [
      'Unplug the power cable and the network cable from the backup device.',
      'Do not open, browse or copy files from it.',
      'Photograph the label and serial number; note the time it went offline.',
      'Tell your IT provider the exact time it was disconnected.',
    ],
    caution: 'If the backup is cloud-only, sign in from a clean phone and check that snapshots are immutable. Do not delete anything.',
  },
  {
    id: 'backup-usb',
    name: 'USB / external backup disks',
    group: 'Backups — do this first',
    critical: true,
    why: 'A connected USB drive is encrypted along with everything else.',
    steps: [
      'Unplug every external drive from every computer, including the reception PC.',
      'Collect them in one locked drawer and label who removed each one.',
      'Do not plug any of them into another computer to “check”.',
    ],
  },
  {
    id: 'front-desk',
    name: 'Front desk workstation',
    group: 'Workstations',
    critical: true,
    why: 'Usually the first machine clicked, and it holds scheduling and payments.',
    steps: [
      'Unplug the Ethernet cable from the wall jack, not from the PC.',
      'Turn off Wi-Fi from the taskbar or the physical wireless switch.',
      'Leave the computer powered on. Do not sign out or restart.',
      'Tape a DO NOT USE — ISOLATED note to the monitor.',
    ],
    caution: 'If you see a ransom note, photograph it. Do not click it, close it or “see what happens”.',
  },
  {
    id: 'exam-pcs',
    name: 'Exam room workstations',
    group: 'Workstations',
    why: 'Lateral movement reaches these next, and they stay logged in all day.',
    steps: [
      'Unplug Ethernet at the wall in each room and disable Wi-Fi.',
      'Leave them powered on and logged in; do not lock or restart.',
      'Check the screen for ransom notes before walking away.',
    ],
  },
  {
    id: 'laptops',
    name: 'Laptops & home-use devices',
    group: 'Workstations',
    why: 'A laptop that reconnects later can reintroduce the infection.',
    steps: [
      'Turn off Wi-Fi and unplug any dock or Ethernet adapter.',
      'Collect clinic laptops in one place; do not let staff take them home.',
      'Note any device that was used off-site in the last 72 hours.',
    ],
  },
  {
    id: 'ehr-server',
    name: 'EHR / practice management server',
    group: 'Servers',
    critical: true,
    why: 'The clinical record system is the attacker’s leverage.',
    steps: [
      'Do not shut it down and do not let anyone sign in.',
      'Unplug the network cable from the server NIC — or disable its switch port.',
      'Photograph the console screen and any error or ransom message.',
      'Record the exact time; your IT provider will need it for forensics.',
    ],
    caution: 'Never “restore” over a live server in the middle of an incident. That destroys evidence and can re-encrypt the clean copy.',
  },
  {
    id: 'file-server',
    name: 'File server / shared drive',
    group: 'Servers',
    why: 'Shared drives are where lateral encryption does the most damage.',
    steps: [
      'Disconnect the server from the network at the switch port.',
      'Leave it powered on; isolate the console physically if you can.',
      'Write down which mapped drives staff had open.',
    ],
  },
  {
    id: 'domain',
    name: 'Domain controller / directory',
    group: 'Servers',
    critical: true,
    why: 'Whoever controls the directory can reset every password and lock you out.',
    steps: [
      'Take it off the network immediately — this is not the time to keep single sign-on alive.',
      'Do not sign in with a domain administrator account.',
      'Have IT reset the built-in administrator password from a trusted device.',
    ],
  },
  {
    id: 'isp',
    name: 'Internet handoff / ISP modem',
    group: 'Network',
    critical: true,
    why: 'This is the smallest cut that stops remote access and data theft.',
    steps: [
      'Find the cable running from the ISP device to your firewall or router.',
      'Unplug that one cable. Leave the internal network and phones as they are.',
      'Photograph the lights first if you can — they show activity.',
      'Call the ISP from a mobile phone and ask them to hold the circuit.',
    ],
    caution: 'Do not unplug the whole power strip. Life-safety devices and your phone line may share it.',
  },
  {
    id: 'wifi',
    name: 'Wi-Fi access points',
    group: 'Network',
    critical: true,
    why: 'Wireless lets an infected laptop reconnect without anyone noticing.',
    steps: [
      'Power off the access points at the PoE switch, or unplug them.',
      'Note which areas lose coverage.',
      'Do not broadcast a replacement hotspot from a phone on clinic premises.',
    ],
  },
  {
    id: 'firewall',
    name: 'Firewall / router',
    group: 'Network',
    why: 'This holds the evidence of who connected and when.',
    steps: [
      'Do not factory reset it.',
      'Have IT capture the configuration and logs before any change.',
      'Disable inbound remote access (VPN, RDP, port forwarding) for now.',
    ],
  },
  {
    id: 'pumps',
    name: 'Infusion pumps & patient monitors',
    group: 'Clinical devices',
    critical: true,
    why: 'These touch patients. A network response must never interrupt therapy.',
    steps: [
      'Do NOT disconnect anything attached to a patient and do not power off.',
      'Call the charge nurse and biomed before touching a network cable.',
      'Only isolate the wired port if clinical staff confirm it is safe.',
      'Record device name, room and serial number; call the vendor’s support line.',
    ],
    caution: 'If a device is delivering life-sustaining therapy, continuity of care outranks containment. Escalate instead of unplugging.',
  },
  {
    id: 'lab',
    name: 'Lab analyzer / middleware',
    group: 'Clinical devices',
    why: 'Results may be printing from a system nobody thought of.',
    steps: [
      'Stop sending results to the network; switch the analyzer to local print if supported.',
      'Unplug its Ethernet only after the lab lead confirms no run is in progress.',
      'Call the reference lab and ask for a downtime ordering route.',
    ],
  },
  {
    id: 'imaging',
    name: 'Imaging / PACS',
    group: 'Clinical devices',
    why: 'Imaging workstations are Windows machines with vendor remote access.',
    steps: [
      'Unplug the modality and viewing workstation network cables.',
      'Do not delete local studies; they may be the only copy.',
      'Call the imaging vendor and radiology group to arrange read-only transfers.',
    ],
  },
  {
    id: 'pharmacy',
    name: 'Pharmacy dispensing cabinet',
    group: 'Clinical devices',
    why: 'If e-prescribing is down you still need controlled-substance accountability.',
    steps: [
      'Switch to the manual override procedure with a witness.',
      'Record every removal on the paper controlled-substance log.',
      'Do not disable the cabinet’s audit trail.',
    ],
  },
  {
    id: 'mfp',
    name: 'Network printers & scanners',
    group: 'Peripherals & communications',
    critical: true,
    why: 'Multifunction printers hold documents, credentials and sometimes the attacker’s foothold.',
    steps: [
      'Power off the network printer or unplug its Ethernet cable.',
      'Remove any documents left in the output tray and secure them.',
      'If a printer is the only way to print downtime forms, keep one off-network printer available.',
    ],
  },
  {
    id: 'phones',
    name: 'VoIP phones & phone system',
    group: 'Peripherals & communications',
    why: 'A compromised phone system can be used to impersonate the clinic — and 911 must keep working.',
    steps: [
      'Confirm at least one phone can dial 911. Use a mobile phone if unsure.',
      'Unplug additional handsets if the phone system is behaving strangely.',
      'Warn staff that caller ID can be spoofed; verify callers with a callback.',
    ],
    caution: 'Never take away the last working phone line. Communication is part of patient safety.',
  },
  {
    id: 'badge',
    name: 'Badge & door access system',
    group: 'Peripherals & communications',
    why: 'Physical access follows digital access.',
    steps: [
      'Switch doors to mechanical key override if the system is down.',
      'Collect keys and assign a staff member to the front door.',
      'Ask building security to watch for unfamiliar visitors or “IT technicians”.',
    ],
  },
];

export type ReadinessItem = {
  id: string;
  group: string;
  label: string;
  detail: string;
  weight: number;
};

export const READINESS_GROUPS = [
  'Plan & people',
  'Backups',
  'Access control',
  'Detection & response',
  'Network hygiene',
  'Clinical continuity',
];

export const READINESS: ReadinessItem[] = [
  { id: 'plan-policy', group: 'Plan & people', label: 'Written downtime & cyber response plan', detail: 'One page, printed, with named roles and trigger conditions. Not in a shared drive that disappears with the network.', weight: 3 },
  { id: 'plan-roles', group: 'Plan & people', label: 'Incident lead and backup lead named', detail: 'Every shift knows who declares an incident and who takes over if they are unreachable.', weight: 3 },
  { id: 'plan-calltree', group: 'Plan & people', label: 'Printed call tree with mobile numbers', detail: 'Includes IT/MSP, privacy officer, medical director, insurer, counsel, CISA and the FBI.', weight: 2 },
  { id: 'plan-kit', group: 'Plan & people', label: 'Paper downtime kit stocked', detail: 'Intake, MAR, vitals, lab and transfer forms, clipboards, pens, stickers and a loud timer.', weight: 2 },
  { id: 'plan-drill', group: 'Plan & people', label: 'Ransomware drill in the last 12 months', detail: 'Include front desk, nursing, billing and leadership. Practice one hour with no EHR.', weight: 3 },
  { id: 'plan-training', group: 'Plan & people', label: 'Annual phishing & social-engineering training', detail: 'Short, repeated and blame-free. Staff should know how to report a suspicious message in one click.', weight: 2 },
  { id: 'backup-offline', group: 'Backups', label: 'Offline or immutable backup copy exists', detail: 'At least one copy cannot be reached from a domain-joined machine — disconnected drive, tape or immutable cloud.', weight: 3 },
  { id: 'backup-tested', group: 'Backups', label: 'Full restore tested in the last 12 months', detail: 'A backup you have never restored is a hope, not a control. Record how long it took.', weight: 3 },
  { id: 'backup-separate', group: 'Backups', label: 'Backups use separate credentials', detail: 'Backup console logins are unique, MFA-protected and not stored in the domain or a browser.', weight: 2 },
  { id: 'backup-scope', group: 'Backups', label: 'EHR, imaging and billing data all covered', detail: 'Confirm that image stores, interfaces and databases are inside the backup scope.', weight: 2 },
  { id: 'access-mfa', group: 'Access control', label: 'MFA on EHR, email, VPN and remote access', detail: 'Push notifications or hardware keys, not SMS where avoidable.', weight: 3 },
  { id: 'access-admin', group: 'Access control', label: 'Separate admin accounts, no shared logins', detail: 'Front desk should not be a domain administrator. Shared passwords destroy accountability.', weight: 2 },
  { id: 'access-remote', group: 'Access control', label: 'Remote access is inventoried and gated', detail: 'VPN with MFA, no open RDP, vendor remote sessions approved and logged.', weight: 3 },
  { id: 'access-vendor', group: 'Access control', label: 'Vendor accounts reviewed this year', detail: 'Disable former staff and unused vendor accounts. Ask vendors how they reach you.', weight: 2 },
  { id: 'detect-edr', group: 'Detection & response', label: 'EDR active on servers and endpoints', detail: 'Antivirus alone does not stop modern ransomware. Monitor alerts somewhere, not just a dashboard nobody opens.', weight: 3 },
  { id: 'detect-patch', group: 'Detection & response', label: 'Critical patches within 14 days', detail: 'Especially internet-facing VPN and remote-access appliances.', weight: 2 },
  { id: 'detect-ir', group: 'Detection & response', label: 'Incident response firm on retainer', detail: 'A named firm, a phone number and a contract — before you need it at 2am.', weight: 2 },
  { id: 'detect-insurance', group: 'Detection & response', label: 'Cyber insurance reviewed this year', detail: 'Know the notification requirements, panel vendors and sub-limits before an incident.', weight: 1 },
  { id: 'net-segment', group: 'Network hygiene', label: 'Medical devices on a separate network segment', detail: 'Pumps, imaging and lab devices should not share a flat network with email and browsing.', weight: 2 },
  { id: 'net-rdp', group: 'Network hygiene', label: 'No RDP or admin ports exposed to the internet', detail: 'Check for port forwarding and shadow IT remote tools stuck on by vendors.', weight: 3 },
  { id: 'net-guest', group: 'Network hygiene', label: 'Guest Wi-Fi isolated from clinical systems', detail: 'Guests and personal phones must not route into the EHR network.', weight: 1 },
  { id: 'net-reviews', group: 'Network hygiene', label: 'Firewall rules reviewed in the last year', detail: 'Remove old vendor rules and “temporary” openings nobody remembers.', weight: 1 },
  { id: 'care-phone', group: 'Clinical continuity', label: 'Analog or cellular backup phone line', detail: 'One phone that works when the VoIP system and internet are down — and can reach 911.', weight: 2 },
  { id: 'care-erx', group: 'Clinical continuity', label: 'Paper prescribing & pharmacy downtime route', detail: 'Know how to reach the pharmacy by phone and which prescriptions may be called in.', weight: 3 },
  { id: 'care-lab', group: 'Clinical continuity', label: 'Lab & imaging downtime procedures', detail: 'Reference lab route, manual requisitions and a way to receive critical results by phone.', weight: 2 },
  { id: 'care-mar', group: 'Clinical continuity', label: 'Paper MAR and controlled-substance log ready', detail: 'Witnessed, timed and reconciled into the EHR after recovery.', weight: 3 },
  { id: 'care-reconcile', group: 'Clinical continuity', label: 'Downtime record reconciliation policy', detail: 'Name who transcribes paper records, within how many hours, and how errors are corrected.', weight: 2 },
  { id: 'care-triage', group: 'Clinical continuity', label: 'Downtime patient tracking & triage plan', detail: 'Where patients wait, how the schedule is reconstructed, when to divert or close.', weight: 2 },
];

export type DrillOption = { text: string; correct: boolean; feedback: string };
export type DrillQuestion = {
  id: string;
  scenario: string;
  prompt: string;
  options: DrillOption[];
  teach: string;
};

export const DRILL: DrillQuestion[] = [
  {
    id: 'note',
    scenario: '08:12 — Front desk',
    prompt: 'A receptionist calls you over. Her screen shows a black window with a countdown and every file on the desktop is renamed .LOCKED. What is the first action?',
    options: [
      { text: 'Reboot the computer to clear the ransom window.', correct: false, feedback: 'A reboot destroys volatile memory and can finish encryption. Never restart a suspected ransomware host.' },
      { text: 'Unplug the Ethernet at the wall jack, disable Wi-Fi, and leave the machine powered on.', correct: true, feedback: 'Correct. Sever the network path, preserve power and memory, and keep your hands off the ransom note.' },
      { text: 'Restore the PC from last night’s backup immediately.', correct: false, feedback: 'Restoring before containment can re-infect the machine and destroys the evidence your insurer and forensics need.' },
    ],
    teach: 'Contain first, preserve second, restore much later. Ransomware often keeps a live connection while it spreads.',
  },
  {
    id: 'backups',
    scenario: '08:19 — Back office',
    prompt: 'The practice manager remembers the backup NAS is still plugged in and asks whether to shut it down. What do you tell her?',
    options: [
      { text: 'Unplug the NAS power and network immediately, and do not browse it.', correct: true, feedback: 'Correct. Backups are a primary target. Isolate before you investigate.' },
      { text: 'Leave it online so IT can check whether the backups are intact.', correct: false, feedback: 'Checking can wait; encryption cannot. A reachable backup is at risk right now.' },
      { text: 'Copy the newest backup to a USB drive from the NAS before disconnecting.', correct: false, feedback: 'That may copy encrypted data — and uses the compromised network. Disconnect first.' },
    ],
    teach: 'The safest backup is offline or immutable. Ransomware groups explicitly hunt backup consoles and delete snapshots.',
  },
  {
    id: 'ehr',
    scenario: '08:31 — Exam room 2',
    prompt: 'The EHR is offline. A patient with asthma needs an albuterol refill today. What is the best documented downtime action?',
    options: [
      { text: 'Use another clinician’s still-logged-in session on an unaffected laptop.', correct: false, feedback: 'Shared or borrowed sessions break accountability and may spread the compromise. Never share credentials.' },
      { text: 'Record the dose and prescriber on the paper downtime form, call the pharmacy, and reconcile when the EHR returns.', correct: true, feedback: 'Correct. Use approved downtime forms, verify verbally, and reconcile every entry after restoration.' },
      { text: 'Ask the patient to come back after the system is fixed.', correct: false, feedback: 'That can be a patient-safety failure. Care continues on paper; delays must be clinically justified and documented.' },
    ],
    teach: 'Downtime care is not “no record.” It is a parallel paper record with times, names and signatures.',
  },
  {
    id: 'pay',
    scenario: '09:04 — Leadership huddle',
    prompt: 'The attacker’s note offers a decryption key for $40,000 in Bitcoin. Leadership asks if paying is fastest. What is the strongest guidance?',
    options: [
      { text: 'Pay quickly and quietly — it is the only guaranteed way to restore files.', correct: false, feedback: 'No guarantee, funds crime, may breach sanctions rules, and marks the clinic as a payer for future attacks.' },
      { text: 'Do not pay. Engage law enforcement, counsel and your incident response firm; restore from a verified backup.', correct: true, feedback: 'Correct. Paying is not a recovery plan and can create legal exposure. FBI and CISA both advise against it.' },
      { text: 'Let the IT vendor negotiate quietly to save time.', correct: false, feedback: 'Unauthorized negotiation can compromise the investigation and violate insurer or legal requirements.' },
    ],
    teach: 'Recovery comes from clean backups and eradication, not from trusting criminals. Loop in counsel before any contact.',
  },
  {
    id: 'phone',
    scenario: '09:20 — Front desk',
    prompt: 'A caller says, “This is IT support. We’re fixing the outage — read me the code from your authenticator app.” What should the receptionist do?',
    options: [
      { text: 'Read the code — IT is helping during an emergency.', correct: false, feedback: 'This is a real attack pattern: vishing during an incident. A code grants immediate access.' },
      { text: 'Hang up, call IT back on a known number, and report the call to the incident lead.', correct: true, feedback: 'Correct. Verify through a known channel, never the caller’s number. Report it; it may be the entry vector.' },
      { text: 'Transfer the call to the practice manager without saying anything.', correct: false, feedback: 'Warm-transferring an unverified caller spreads the risk. Hang up and call back on a known number.' },
    ],
    teach: 'Attackers exploit the chaos they created. Out-of-band verification is mandatory during an incident.',
  },
  {
    id: 'press',
    scenario: '10:02 — Lobby',
    prompt: 'A local reporter walks in asking whether patient records were stolen in “the cyberattack.” A patient is within earshot. What is the right response?',
    options: [
      { text: 'Confirm there was an attack but say no data was taken to calm the public.', correct: false, feedback: 'You do not know that yet, and a false statement can complicate legal notice and trust.' },
      { text: 'Say you are caring for patients and refer them to the designated spokesperson; document the contact.', correct: true, feedback: 'Correct. One voice, verified facts only, and protect patient privacy in the lobby.' },
      { text: 'Say “no comment” and ask them to leave immediately.', correct: false, feedback: 'You can be brief and respectful. A plan and a named spokesperson serve you better than a wall.' },
    ],
    teach: 'Coordinate all public statements with counsel and your privacy officer. Never speculate about affected data.',
  },
  {
    id: 'clock',
    scenario: '11:40 — Privacy officer’s desk',
    prompt: 'Forensics has not finished, but the clinic knows PHI was accessible on the encrypted server. When does the 60-day HIPAA notification clock start?',
    options: [
      { text: 'When the forensic report is finalized.', correct: false, feedback: 'The clock is about discovery, not the end of investigation. Waiting for a final report can run out the deadline.' },
      { text: 'On the day the clinic first knew — or should reasonably have known — about the breach.', correct: true, feedback: 'Correct. Document discovery carefully. Investigation can continue while notice is prepared.' },
      { text: 'Only after patients complain or a regulator asks.', correct: false, feedback: 'Notification is a legal duty, not a reaction to complaints. Delays carry penalties.' },
    ],
    teach: 'HIPAA requires notice without unreasonable delay and no later than 60 days after discovery. The 500+ threshold also triggers media and immediate HHS notice.',
  },
  {
    id: 'second-breach',
    scenario: '13:15 — Records room',
    prompt: 'The team is handwriting intake forms and needs to finish them at home. Which action creates a second privacy breach?',
    options: [
      { text: 'Photographing the handwritten log and emailing it to a personal Gmail account.', correct: true, feedback: 'Correct — that is unsecured PHI leaving the clinic’s control. Use encrypted clinic storage or keep paper on site.' },
      { text: 'Locking paper forms in the clinic’s records room at the end of the shift.', correct: false, feedback: 'That is the right control. Paper records stay secured on site.' },
      { text: 'Typing the entries into Beacon on the isolated clinic laptop.', correct: false, feedback: 'That is acceptable, especially with patient-data protection enabled. Keep the device on site.' },
    ],
    teach: 'A ransomware response can easily become a second breach. Treat every workaround as a new place PHI can leak.',
  },
];

export const PHI_TYPES: Array<{ id: string; label: string }> = [
  { id: 'demographics', label: 'Names, addresses, dates of birth' },
  { id: 'ssn', label: 'Social Security numbers' },
  { id: 'insurance', label: 'Insurance & billing information' },
  { id: 'clinical', label: 'Diagnoses, treatment notes, prescriptions' },
  { id: 'imaging', label: 'Images, pathology or lab results' },
  { id: 'credentials', label: 'Patient portal credentials' },
  { id: 'payment', label: 'Payment card or bank details' },
  { id: 'substance', label: 'Substance-use or behavioral health records' },
  { id: 'unknown', label: 'Not yet determined' },
];

export const MED_ROUTES = ['PO', 'IV', 'IM', 'SC', 'SL', 'PR', 'INH', 'TOP', 'Ophthalmic', 'Other'];

export const US_STATES = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'],
  ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'],
  ['FL', 'Florida'], ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'],
  ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'],
  ['ME', 'Maine'], ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'],
  ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'],
  ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'],
  ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'],
  ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'],
  ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'], ['VA', 'Virginia'],
  ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming'],
] as const;

export const ESI_LABELS: Record<number, string> = {
  1: '1 · Resuscitation',
  2: '2 · Emergent',
  3: '3 · Urgent',
  4: '4 · Less urgent',
  5: '5 · Non-urgent',
};

export const SAMPLE_PATIENTS = [
  {
    name: 'M. Alvarez',
    dob: '1968-03-14',
    mrn: 'DT-1042',
    complaint: 'Chest tightness, onset 40 min ago',
    esi: 2 as const,
    allergies: 'Penicillin — rash',
    clinician: 'Dr. Okafor',
    room: '2',
    status: 'treating' as const,
    notes: 'EKG on paper; copy to chart. Troponin drawn, result by phone.',
    meds: [
      { drug: 'Aspirin', dose: '324 mg', route: 'PO', by: 'RN J. Lee', witness: '', note: 'Chewed' },
      { drug: 'Nitroglycerin', dose: '0.4 mg', route: 'SL', by: 'RN J. Lee', witness: '', note: 'BP 138/84 before dose' },
    ],
    vitals: [
      { bp: '138/84', hr: '96', rr: '18', temp: '36.8', spo2: '97%' },
    ],
  },
  {
    name: 'T. Nguyen',
    dob: '1991-11-02',
    mrn: 'DT-1043',
    complaint: 'Laceration, right forearm',
    esi: 4 as const,
    allergies: 'None known',
    clinician: 'PA Ruiz',
    room: '4',
    status: 'waiting' as const,
    notes: 'Tetanus status being verified with patient.',
    meds: [],
    vitals: [{ bp: '122/76', hr: '78', rr: '16', temp: '36.6', spo2: '99%' }],
  },
  {
    name: 'R. Patel',
    dob: '1944-07-21',
    mrn: 'DT-1044',
    complaint: 'Weakness and dizziness, missed insulin dose',
    esi: 3 as const,
    allergies: 'Sulfa — hives',
    clinician: 'Dr. Okafor',
    room: '3',
    status: 'treating' as const,
    notes: 'Glucose 210 on clinic meter at 09:12. Daughter notified by phone.',
    meds: [{ drug: 'Insulin glargine', dose: '10 units', route: 'SC', by: 'RN A. Cole', witness: '', note: 'Verified with Dr. Okafor' }],
    vitals: [{ bp: '104/62', hr: '92', rr: '18', temp: '36.4', spo2: '96%' }],
  },
];
