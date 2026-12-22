import type { AppState } from './types';
import { DEVICES, FIRST_TEN } from './data';
import { ROLES, contactReachable } from './people';
import { htmlEscape, printHtmlDocument } from './print';
import { daysBetween, formatDate, formatDateLong, formatDateTime, formatTime, safeName } from './utils';

const STATUS_LABEL: Record<string, string> = {
  idle: 'No active incident',
  active: 'Active',
  contained: 'Contained',
  recovering: 'Recovering',
  closed: 'Closed',
};

const SEVERITY_LABEL: Record<string, string> = {
  unknown: 'Unassessed',
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
  critical: 'Critical',
};

const OUTCOME_LABEL: Record<string, string> = {
  reached: 'Reached',
  'left-message': 'Left message',
  'no-answer': 'No answer',
  'wrong-number': 'Wrong number',
  'in-progress': 'In progress',
};

const DEVICE_STATUS: Record<string, string> = {
  untouched: 'Not recorded',
  isolated: 'Isolated',
  na: 'Not present',
  help: 'Help requested',
};

function row(label: string, value: string): string {
  return `<tr><td class="lbl">${htmlEscape(label)}</td><td>${htmlEscape(value)}</td></tr>`;
}

function table(headers: string[], rows: string[][]): string {
  if (!rows.length) return '<p class="note">Nothing recorded.</p>';
  return `<table><thead><tr>${headers
    .map((header) => `<th>${htmlEscape(header)}</th>`)
    .join('')}</tr></thead><tbody>${rows
    .map((cells) => `<tr>${cells.map((cell) => `<td>${htmlEscape(cell)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;
}

export function notificationDaysLeft(app: AppState): number | null {
  if (app.notice.affected <= 0 || !app.notice.discoveredAt) return null;
  const discovered = new Date(app.notice.discoveredAt);
  if (Number.isNaN(discovered.getTime())) return null;
  return daysBetween(new Date(discovered.getTime() + 60 * 86_400_000), new Date());
}

export function buildIncidentPacketHtml(app: AppState): string {
  const { incident, entity, notice, roster, contacts, calls, log, patients } = app;
  const start = incident.detectedAt || incident.declaredAt;
  const daysLeft = notificationDaysLeft(app);
  const lead = roster.lead;
  const devices = Object.entries(incident.devices).filter(([, state]) => state && state.status !== 'untouched');
  const doneSteps = FIRST_TEN.filter((step) => incident.first[step.id]);

  const facts = [
    row('Entity', entity.name || 'Clinic name not set'),
    row('Location', incident.location || '—'),
    row('Mode', incident.mode === 'drill' ? 'Drill — not a real incident' : 'Live incident'),
    row('Status', STATUS_LABEL[incident.status] || incident.status),
    row('Severity', SEVERITY_LABEL[incident.severity] || incident.severity),
    row('Detected', formatDateTime(incident.detectedAt)),
    row('Declared', formatDateTime(incident.declaredAt)),
    row('Contained', formatDateTime(incident.containedAt)),
    row('Incident lead', lead?.name ? `${lead.name}${lead.mobile ? ` · ${lead.mobile}` : ''}` : 'Unassigned'),
    row('Downtime patients', `${patients.length} · ${app.phiProtected ? 'log encrypted at rest' : 'log not encrypted'}`),
    row('Packet generated', formatDateTime(new Date().toISOString())),
  ].join('');

  const firstRows = FIRST_TEN.map((step) => [
    step.minute,
    step.title,
    step.role,
    incident.first[step.id] ? 'Recorded' : 'Open',
  ]);

  const deviceRows = devices.map(([id, state]) => {
    const device = DEVICES.find((entry) => entry.id === id);
    return [
      device?.name || id,
      device?.group || '—',
      DEVICE_STATUS[state.status] || state.status,
      state.at ? formatDateTime(state.at) : '—',
      state.owner || '—',
      state.note || '—',
    ];
  });

  const rosterRows = ROLES.map((role) => {
    const person = roster[role.key];
    return [
      role.label,
      person?.name || 'Unassigned',
      person?.mobile || '—',
      person?.backupName ? `${person.backupName}${person.backupMobile ? ` · ${person.backupMobile}` : ''}` : '—',
    ];
  });

  const contactRows = contacts
    .filter((contact) => contactReachable(contact))
    .map((contact) => [contact.group === 'clinic' ? 'Clinic' : 'Authority', contact.name, contact.role, contact.phone || contact.web]);

  const callRows = [...calls]
    .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
    .map((call) => [
      formatDateTime(call.at),
      call.direction === 'out' ? 'Outgoing' : 'Incoming',
      call.contactName,
      OUTCOME_LABEL[call.outcome] || call.outcome,
      call.by || '—',
      call.summary || '—',
    ]);

  const timelineRows = [...log]
    .slice(0, 160)
    .reverse()
    .map((entry) => [formatDateTime(entry.at), entry.kind, entry.label]);

  const noticeRows = [
    row('Individuals affected', notice.affected > 0 ? String(notice.affected) : 'Not determined'),
    row('Largest count in one state', notice.largestStateAffected > 0 ? String(notice.largestStateAffected) : 'Not determined'),
    row('Day 60 deadline', daysLeft === null ? 'Not started' : daysLeft >= 0 ? `${daysLeft} days left` : `${Math.abs(daysLeft)} days overdue`),
    row('Individual notice sent', notice.individualsNotifiedAt ? formatDate(notice.individualsNotifiedAt) : 'Not recorded'),
    row('HHS submission', notice.hhsSubmittedAt ? formatDate(notice.hhsSubmittedAt) : 'Not recorded'),
    row('Media notice', notice.mediaNotifiedAt ? formatDate(notice.mediaNotifiedAt) : 'Not recorded'),
    row('Law enforcement contacted', notice.leContactedAt ? formatDate(notice.leContactedAt) : 'Not recorded'),
    row('Risk assessment', `${notice.risk.nature} nature · ${notice.risk.recipient} recipient · ${notice.risk.acquired} acquired · ${notice.risk.mitigation} mitigation`),
  ].join('');

  return `
    <h1>Incident packet</h1>
    <p class="sub">${htmlEscape(entity.name || 'Clinic')} · ${htmlEscape(incident.location || '')} · ${htmlEscape(STATUS_LABEL[incident.status] || incident.status)}${start ? ` · opened ${htmlEscape(formatDateLong(start))}` : ''}</p>
    <div class="banner">This is a working operational record generated on the clinic device. It contains no patient identifiers. Verify every fact before sending it to an insurer, counsel or a regulator.</div>

    <h2>Incident facts</h2>
    <table class="facts"><tbody>${facts}</tbody></table>

    <h2>First ten minutes</h2>
    ${table(['Time', 'Action', 'Owner', 'Record'], firstRows)}
    <p class="note">${doneSteps.length} of ${FIRST_TEN.length} steps recorded complete. Completion is recorded without a per-step timestamp; use the timeline below for exact times.</p>

    <h2>Containment record</h2>
    ${table(['Device', 'Group', 'Status', 'Recorded at', 'Owner', 'Note'], deviceRows)}

    <h2>Who was called</h2>
    ${table(['Role', 'Name', 'Mobile', 'Backup'], rosterRows)}
    <h3>Call tree</h3>
    ${table(['Group', 'Contact', 'Purpose', 'Number or link'], contactRows)}
    <h3>Call log</h3>
    ${table(['Time', 'Direction', 'Contact', 'Outcome', 'Logged by', 'What was said'], callRows)}

    <h2>Notification status</h2>
    <table class="facts"><tbody>${noticeRows}</tbody></table>
    ${notice.notes ? `<p class="note">${htmlEscape(notice.notes)}</p>` : ''}

    <h2>Incident timeline</h2>
    ${table(['Time', 'Kind', 'Entry'], timelineRows)}

    ${
      incident.notes
        ? `<h2>Shift notes</h2><div class="box">${htmlEscape(incident.notes)}</div>`
        : ''
    }
    ${
      incident.reviewNotes
        ? `<h2>Post-incident review</h2><div class="box">${htmlEscape(incident.reviewNotes)}</div>`
        : ''
    }

    <div class="sig"><div>Incident lead signature</div><div>Date and time</div></div>
  `;
}

export function printIncidentPacket(app: AppState): void {
  printHtmlDocument('Incident packet', buildIncidentPacketHtml(app));
}

export function incidentPacketJson(app: AppState): string {
  return JSON.stringify(
    {
      schema: 'beacon.incident-packet/1',
      generatedAt: new Date().toISOString(),
      entity: app.entity,
      incident: app.incident,
      notice: app.notice,
      roster: app.roster,
      contacts: app.contacts,
      calls: app.calls,
      timeline: app.log,
      patientLog: { count: app.patients.length, encryptedAtRest: app.phiProtected },
      disclaimer:
        'Operational working record. Contains no patient identifiers. Not legal advice; have counsel review before filing.',
    },
    null,
    2,
  );
}

export function packetFilename(app: AppState, extension: 'json' | 'html'): string {
  const date = new Date().toISOString().slice(0, 10);
  const entity = safeName(app.entity.name || 'clinic');
  return `${entity}-incident-packet-${date}.${extension}`;
}

export function callLogCsv(app: AppState): string {
  const header = ['time', 'direction', 'contact', 'outcome', 'logged_by', 'summary'];
  const rows = [...app.calls]
    .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
    .map((call) => [
      call.at,
      call.direction,
      call.contactName,
      call.outcome,
      call.by,
      call.summary.replace(/\s+/g, ' ').trim(),
    ]);
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  return [header, ...rows].map((line) => line.map(escape).join(',')).join('\r\n');
}

export function printCallTree(app: AppState): void {
  const rosterRows = ROLES.map((role) => {
    const person = app.roster[role.key];
    return [
      role.label,
      person?.name || 'Unassigned',
      person?.mobile || '—',
      person?.backupName || '—',
      person?.backupMobile || '—',
    ];
  });
  const contactRows = app.contacts.map((contact) => [
    contact.group === 'clinic' ? 'Clinic' : 'Authority',
    contact.name,
    contact.role,
    contact.phone || '—',
    contact.web || '—',
  ]);
  const callRows = [...app.calls]
    .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
    .map((call) => [
      formatTime(call.at),
      call.direction === 'out' ? 'Out' : 'In',
      call.contactName,
      OUTCOME_LABEL[call.outcome] || call.outcome,
      call.summary,
    ]);

  printHtmlDocument(
    'Call tree',
    `
      <h1>Call tree</h1>
      <p class="sub">${htmlEscape(app.entity.name || 'Clinic')} · printed ${htmlEscape(formatDateLong(new Date()))}</p>
      <div class="banner">Print two copies. Keep one at the front desk and one in the downtime kit. Update the numbers after any staffing change.</div>
      <h2>Incident roster</h2>
      ${table(['Role', 'Name', 'Mobile', 'Backup', 'Backup mobile'], rosterRows)}
      <h2>Call tree</h2>
      ${table(['Group', 'Contact', 'Purpose', 'Phone', 'Link'], contactRows)}
      <h2>Calls logged on this incident</h2>
      ${table(['Time', 'Dir', 'Contact', 'Outcome', 'What was said'], callRows)}
      <p class="note">Verify every caller by calling back on a number you already have. During an incident, attackers impersonate IT and insurers.</p>
    `,
  );
}
