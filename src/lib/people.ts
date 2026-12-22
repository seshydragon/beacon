import type { ClinicContact, Person, RoleKey } from './types';

export type RoleMeta = {
  key: RoleKey;
  label: string;
  short: string;
  detail: string;
  critical: boolean;
};

export const ROLES: RoleMeta[] = [
  {
    key: 'lead',
    label: 'Incident lead',
    short: 'Lead',
    detail: 'Declares the incident, owns the decision log and talks to the insurer.',
    critical: true,
  },
  {
    key: 'clinical',
    label: 'Clinical lead',
    short: 'Clinical',
    detail: 'Decides what care continues, what diverts and when to close the schedule.',
    critical: true,
  },
  {
    key: 'it',
    label: 'IT / MSP on-call',
    short: 'IT',
    detail: 'Runs containment and forensics. Call the mobile, not the ticket queue.',
    critical: true,
  },
  {
    key: 'privacy',
    label: 'Privacy officer',
    short: 'Privacy',
    detail: 'Owns the risk assessment and the breach notification file.',
    critical: true,
  },
  {
    key: 'scribe',
    label: 'Scribe',
    short: 'Scribe',
    detail: 'Records times, decisions and instructions so the next shift can take over.',
    critical: false,
  },
  {
    key: 'comms',
    label: 'Communications',
    short: 'Comms',
    detail: 'One voice for staff, patients and the press. Never speculates about data.',
    critical: false,
  },
];

export const CONTACT_GROUPS: Array<{ id: ClinicContact['group']; label: string }> = [
  { id: 'clinic', label: 'Clinic, vendors and advisors' },
  { id: 'authority', label: 'Authorities and regulators' },
];

export function emptyPerson(): Person {
  return { name: '', mobile: '', backupName: '', backupMobile: '' };
}

export function defaultRoster(): Record<RoleKey, Person> {
  return ROLES.reduce(
    (acc, role) => ({ ...acc, [role.key]: emptyPerson() }),
    {} as Record<RoleKey, Person>,
  );
}

/**
 * Seeded contacts. Clinic-specific lines start blank on purpose: a fabricated
 * number is worse than an obvious gap. The national lines are real.
 */
export function defaultContacts(): ClinicContact[] {
  return [
    {
      id: 'c-it',
      name: 'IT provider / MSP',
      role: '24/7 on-call engineer',
      phone: '',
      web: '',
      note: 'Ask for the on-call engineer, not the help desk queue. Confirm their name and callback number.',
      group: 'clinic',
    },
    {
      id: 'c-insurer',
      name: 'Cyber insurer claims line',
      role: 'Incident and claim notification',
      phone: '',
      web: '',
      note: 'Have the policy number ready. Ask whether they require their panel IR firm and counsel.',
      group: 'clinic',
    },
    {
      id: 'c-counsel',
      name: 'Breach counsel',
      role: 'Outside counsel',
      phone: '',
      web: '',
      note: 'Not your general practice lawyer. Ask about privilege before writing down findings.',
      group: 'clinic',
    },
    {
      id: 'c-ehr',
      name: 'EHR vendor support',
      role: 'Downtime and restore support',
      phone: '',
      web: '',
      note: 'Ask for the downtime access route and whether the hosted environment is affected.',
      group: 'clinic',
    },
    {
      id: 'c-lab',
      name: 'Reference lab',
      role: 'Downtime results by phone',
      phone: '',
      web: '',
      note: 'Confirm how critical results reach a clinician while the interface is down.',
      group: 'clinic',
    },
    {
      id: 'c-answering',
      name: 'Answering service',
      role: 'Patient calls and diversion message',
      phone: '',
      web: '',
      note: 'Switch the after-hours message before patients start calling about the outage.',
      group: 'clinic',
    },
    {
      id: 'c-building',
      name: 'Building / locksmith',
      role: 'Physical access',
      phone: '',
      web: '',
      note: 'Needed if badge readers or door controllers go down with the network.',
      group: 'clinic',
    },
    {
      id: 'c-police',
      name: 'Local police non-emergency',
      role: 'Local report',
      phone: '',
      web: '',
      note: 'Use 911 only for a life-safety emergency. Ask for the case number.',
      group: 'clinic',
    },
    {
      id: 'c-cisa',
      name: 'CISA Central',
      role: 'Report the incident · 24/7',
      phone: '1-888-282-0870',
      web: 'https://www.cisa.gov/report',
      note: 'Federal reporting and technical guidance. They will not take over the response.',
      group: 'authority',
    },
    {
      id: 'c-hhs',
      name: 'HHS Office for Civil Rights',
      role: 'HIPAA breach support',
      phone: '1-800-368-1019',
      web: 'https://www.hhs.gov/ocr',
      note: 'The 60-day clock runs from discovery, not from the end of the investigation.',
      group: 'authority',
    },
    {
      id: 'c-ic3',
      name: 'FBI Internet Crime Complaint Center',
      role: 'File a federal report',
      phone: '',
      web: 'https://www.ic3.gov',
      note: 'File online and keep the complaint number. Your local FBI field office may follow up.',
      group: 'authority',
    },
    {
      id: 'c-fbi',
      name: 'FBI field office',
      role: 'Local federal contact',
      phone: '',
      web: 'https://www.fbi.gov/contact-us/field-offices',
      note: 'Find your field office once, write the number here, and keep it with the printed tree.',
      group: 'authority',
    },
    {
      id: 'c-ag',
      name: 'State attorney general',
      role: 'State breach notification',
      phone: '',
      web: '',
      note: 'Thresholds and portals vary by state. Confirm with counsel before filing.',
      group: 'authority',
    },
    {
      id: 'c-county',
      name: 'County health department',
      role: 'Local public health',
      phone: '',
      web: '',
      note: 'Useful for outbreak, diversion and patient-notice coordination.',
      group: 'authority',
    },
  ];
}

export function contactReachable(contact: ClinicContact): boolean {
  return Boolean(contact.phone.trim() || contact.web.trim());
}

export function missingRoleKeys(roster: Record<RoleKey, Person>): RoleKey[] {
  return ROLES.filter((role) => {
    const person = roster[role.key];
    return role.critical && (!person?.name.trim() || !person?.mobile.trim());
  }).map((role) => role.key);
}

export function rosterCoverage(roster: Record<RoleKey, Person>): {
  assigned: number;
  total: number;
  missing: RoleKey[];
} {
  const assigned = ROLES.filter((role) => Boolean(roster[role.key]?.name.trim())).length;
  return { assigned, total: ROLES.length, missing: missingRoleKeys(roster) };
}

export function unreachableContacts(contacts: ClinicContact[]): ClinicContact[] {
  return contacts.filter((contact) => !contactReachable(contact));
}

/** The three lines that decide how the first hour goes. */
export const ESSENTIAL_CONTACT_IDS = ['c-it', 'c-insurer', 'c-counsel'];

export function essentialContactGaps(contacts: ClinicContact[]): ClinicContact[] {
  return ESSENTIAL_CONTACT_IDS.map((id) => contacts.find((contact) => contact.id === id)).filter(
    (contact): contact is ClinicContact => Boolean(contact) && !contactReachable(contact as ClinicContact),
  );
}

export function roleLabel(key: RoleKey): string {
  return ROLES.find((role) => role.key === key)?.label || key;
}
