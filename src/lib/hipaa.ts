import type { AppState, Entity, Notice } from './types';
import { addDays, daysBetween, formatDateLong, toCsv } from './utils';
import { PHI_TYPES } from './data';

/** HIPAA Breach Notification Rule: outer limit is 60 days after discovery. */
export const NOTICE_WINDOW_DAYS = 60;

export type ObligationState = 'due' | 'met' | 'overdue' | 'review' | 'annual' | 'advisory';

export type Obligation = {
  id: string;
  title: string;
  agency: string;
  state: ObligationState;
  due: Date | null;
  days: number | null;
  rule: string;
  detail: string;
  metAt?: string;
};

function parse(value: string): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function getDiscovery(notice: Notice): Date | null {
  return parse(notice.discoveredAt);
}

export function getOuterDeadline(notice: Notice): Date | null {
  const discovery = getDiscovery(notice);
  return discovery ? addDays(discovery, NOTICE_WINDOW_DAYS) : null;
}

export function evaluateObligations(notice: Notice, now = new Date()): Obligation[] {
  const discovery = getDiscovery(notice);
  const deadline = discovery ? addDays(discovery, NOTICE_WINDOW_DAYS) : null;
  const days = deadline ? daysBetween(deadline, now) : null;
  const big = notice.affected >= 500;
  const mediaTriggered = notice.largestStateAffected >= 500;
  const obligations: Obligation[] = [];

  const clockState = (metAt: string): ObligationState => {
    if (metAt) return 'met';
    if (!deadline) return 'review';
    return deadline.getTime() < now.getTime() ? 'overdue' : 'due';
  };

  obligations.push({
    id: 'individuals',
    title: 'Notify affected individuals',
    agency: 'HIPAA · 45 CFR 164.404',
    state: clockState(notice.individualsNotifiedAt),
    due: deadline,
    days,
    rule: 'Without unreasonable delay, no later than 60 days after discovery',
    detail:
      'First-class mail to the last known address (email only if the patient agreed to electronic notice). The letter must describe what happened, the dates, the PHI involved, what patients should do, what you are doing, and how to reach you.',
    metAt: notice.individualsNotifiedAt || undefined,
  });

  obligations.push(
    big
      ? {
          id: 'hhs',
          title: 'Notify HHS OCR',
          agency: 'HIPAA · 45 CFR 164.408(b)',
          state: clockState(notice.hhsSubmittedAt),
          due: deadline,
          days,
          rule: '500 or more individuals: concurrently with individual notice, no later than 60 days',
          detail:
            'Submit through the HHS OCR breach portal. A single submission covers the incident; keep the confirmation number and a copy of everything you filed.',
          metAt: notice.hhsSubmittedAt || undefined,
        }
      : {
          id: 'hhs',
          title: 'Log for the HHS annual report',
          agency: 'HIPAA · 45 CFR 164.408(c)',
          state: notice.hhsSubmittedAt ? 'met' : 'annual',
          due: discovery ? new Date(discovery.getFullYear() + 1, 2, 1) : null,
          days: discovery ? daysBetween(new Date(discovery.getFullYear() + 1, 2, 1), now) : null,
          rule: 'Fewer than 500 individuals: log and submit within 60 days after the end of the calendar year',
          detail:
            'Record the incident now and submit the annual log by March 1 of the following year. Do not treat “under 500” as “no notice” — individuals still must be notified within 60 days.',
          metAt: notice.hhsSubmittedAt || undefined,
        },
  );

  if (notice.affected > 0 || notice.largestStateAffected > 0) {
    const mediaState: ObligationState = mediaTriggered
      ? clockState(notice.mediaNotifiedAt)
      : notice.largestStateAffected > 0
        ? 'advisory'
        : 'review';
    obligations.push({
      id: 'media',
      title: 'Notify prominent media outlets',
      agency: 'HIPAA · 45 CFR 164.406',
      state: notice.states.length ? mediaState : 'review',
      due: mediaTriggered ? deadline : null,
      days: mediaTriggered ? days : null,
      rule: '500+ residents of a State or jurisdiction: without unreasonable delay, no later than 60 days',
      detail: mediaTriggered
        ? 'Issue a press release to prominent media outlets serving the affected state(s). Use the same required content as the individual notice.'
        : notice.largestStateAffected > 0
          ? 'The largest count in any single state is below 500, so the HIPAA media notice is not triggered. State law may still require a public statement or attorney general notice.'
          : 'Enter the largest number of affected individuals in any one state above. The media threshold applies per state, not nationwide.',
      metAt: notice.mediaNotifiedAt || undefined,
    });
  }

  if (notice.role === 'business-associate') {
    obligations.push({
      id: 'covered-entity',
      title: 'Notify the covered entity you serve',
      agency: 'HIPAA · 45 CFR 164.410',
      state: clockState(notice.coveredEntityNotifiedAt || ''),
      due: deadline,
      days,
      rule: 'Business associate: without unreasonable delay, no later than 60 days after discovery',
      detail:
        'Identify the covered entity or entities whose PHI was involved, describe what happened, the data involved and the dates, and coordinate who notifies patients. Put the agreement in writing.',
      metAt: notice.coveredEntityNotifiedAt || undefined,
    });
  }

  obligations.push({
    id: 'states',
    title: 'State attorney general & state breach law',
    agency: `${notice.states.length ? notice.states.join(', ') : 'State'} · state law`,
    state: notice.states.length ? 'review' : 'advisory',
    due: null,
    days: null,
    rule: 'Deadlines and thresholds vary by state — often shorter than HIPAA',
    detail:
      'Check each affected state’s breach notification statute and attorney general portal. Several states require notice faster than 60 days, and some require it even for encrypted data if the key was exposed. Track the date you filed for each state.',
  });

  obligations.push({
    id: 'risk',
    title: 'Document the four-factor risk assessment',
    agency: 'HHS OCR guidance',
    state: 'review',
    due: null,
    days: null,
    rule: 'Breach is presumed unless you demonstrate low probability of compromise',
    detail:
      'Assess the nature and extent of PHI, the unauthorized recipient, whether the PHI was actually acquired or viewed, and the extent of mitigation. Keep the written analysis for six years.',
  });

  obligations.push({
    id: 'le',
    title: notice.lawEnforcement ? 'Law enforcement coordination' : 'Report the crime',
    agency: 'FBI IC3 · CISA · local police',
    state: notice.lawEnforcement ? (notice.leContactedAt ? 'met' : 'due') : 'advisory',
    due: null,
    days: null,
    rule: 'A law-enforcement delay must be requested and documented — it does not pause the 60-day clock by default',
    detail:
      notice.lawEnforcement
        ? 'Record the agency, case number and the officer who requested any delay in notification. Only a documented law-enforcement determination can justify delaying patient notice, and the delay must be limited.'
        : 'Report to the FBI at ic3.gov and CISA at 1-888-282-0870. Report to local police if there is a physical threat. Do not negotiate with the attacker.',
    metAt: notice.leContactedAt || undefined,
  });

  obligations.push({
    id: 'records',
    title: 'Retain the incident file for six years',
    agency: 'HIPAA · 45 CFR 164.530(j)',
    state: 'advisory',
    due: null,
    days: null,
    rule: 'Documentation supporting notification decisions',
    detail:
      'Keep the risk assessment, notices sent, dates, recipient lists, HHS submission confirmations and remediation records. Your future self — and your auditor — will need them.',
  });

  return obligations;
}

export type RiskResult = {
  score: number;
  level: 'low' | 'moderate' | 'high';
  headline: string;
  body: string;
  safeHarbor: boolean;
  determination: 'presumed-breach' | 'review' | 'possible-safe-harbor';
};

export function assessRisk(notice: Notice): RiskResult {
  const points: Record<string, number> = { low: 0, medium: 1, high: 2 };
  // Mitigation is protective: "high" mitigation lowers assessed risk.
  const mitigationRisk = notice.risk.mitigation === 'high' ? 0 : notice.risk.mitigation === 'medium' ? 1 : 2;
  let score = points[notice.risk.nature] + points[notice.risk.recipient] + mitigationRisk;
  if (notice.risk.acquired === 'yes') score += 2;
  if (notice.risk.acquired === 'unknown') score += 1;

  const safeHarbor = notice.encryption === 'yes' && notice.encryptionConfirmedSafe;
  const level: RiskResult['level'] = score <= 2 ? 'low' : score <= 4 ? 'moderate' : 'high';

  const body =
    level === 'low'
      ? 'The documented factors lean toward a low probability that the PHI was compromised. That determination must still be written down, reviewed by counsel, and supported by evidence — not assumed because the breach looked small.'
      : level === 'moderate'
        ? 'The factors are mixed. Treat this as a reportable breach unless a documented, counsel-reviewed analysis shows a low probability of compromise. Prepare notices while the investigation continues.'
        : 'The factors point strongly toward a reportable breach. The unauthorized recipient and the likelihood that PHI was acquired raise the risk; prepare individual and HHS notices now, plus media notices if 500+ residents of a single state are affected.';

  return {
    score,
    level,
    headline:
      level === 'low' ? 'Lower assessed risk' : level === 'moderate' ? 'Reportable unless rebutted' : 'High risk — presume reportable',
    body,
    safeHarbor,
    determination: safeHarbor ? 'possible-safe-harbor' : level === 'low' ? 'review' : 'presumed-breach',
  };
}

/* ---------------------------------- docs --------------------------------- */

const NONE = '[complete before sending]';

function entityBlock(entity: Entity, notice: Notice): string {
  const place = [entity.address, [entity.city, entity.state, entity.zip].filter(Boolean).join(', ')]
    .filter(Boolean)
    .join('\n');
  return [
    entity.name || NONE,
    place,
    entity.phone ? `Phone: ${entity.phone}` : '',
    entity.tollFree ? `Toll-free: ${entity.tollFree}` : '',
    entity.email ? `Email: ${entity.email}` : '',
    entity.website ? `Website: ${entity.website}` : '',
    '',
    formatDateLong(new Date()),
    '',
    `Re: Notice of data security incident`,
    `Incident discovery date: ${notice.discoveredAt ? formatDateLong(notice.discoveredAt) : NONE}`,
  ]
    .filter((line) => line !== '')
    .join('\n');
}

function phiTypeText(notice: Notice): string {
  if (!notice.phiTypes.length) return '[describe the types of protected health information involved]';
  const labels = notice.phiTypes.map((id) => PHI_TYPES.find((p) => p.id === id)?.label || id);
  return labels.join('; ');
}

function contactLine(entity: Entity): string {
  return [
    entity.tollFree ? `call ${entity.tollFree}` : entity.phone ? `call ${entity.phone}` : 'call our office',
    entity.email ? `email ${entity.email}` : '',
    entity.website ? `visit ${entity.website}` : '',
    [entity.address, entity.city, entity.state, entity.zip].filter(Boolean).length
      ? `or write to ${[entity.address, entity.city, entity.state, entity.zip].filter(Boolean).join(', ')}`
      : '',
  ]
    .filter(Boolean)
    .join(', ');
}

function protectionSteps(notice: Notice): string {
  const steps = [
    'Review the explanation of benefits and any medical bills you receive from your health insurer. If you see services you did not receive, contact the insurer immediately.',
    'Watch for unfamiliar accounts, credit inquiries or tax filings. You may request a free credit report at annualcreditreport.com.',
    'Consider placing a free fraud alert or a credit freeze with the three nationwide credit bureaus (Equifax, Experian and TransUnion).',
    'Be cautious of anyone contacting you and asking for your Social Security number, insurance information or payment because of this incident. We will not ask for that information by text message.',
  ];
  if (!notice.phiTypes.includes('ssn') && !notice.phiTypes.includes('payment')) {
    steps.unshift(
      'Keep a copy of this letter. If you receive suspicious messages that reference your care, contact us using the number below before responding.',
    );
  }
  return steps.map((step, i) => `${i + 1}. ${step}`).join('\n');
}

export function individualLetter(entity: Entity, notice: Notice): string {
  return [
    entityBlock(entity, notice),
    '',
    'NOTICE OF DATA BREACH',
    '',
    '[Patient name]',
    '[Mailing address]',
    '[City, State ZIP]',
    '',
    'Dear [Patient name]:',
    '',
    `${entity.name || '[Practice name]'} is writing to tell you about a data security incident that may have involved your protected health information. We take the privacy of your health information seriously, and we want to give you the facts and the steps you can take.`,
    '',
    'What happened',
    `On or about ${notice.discoveredAt ? formatDateLong(notice.discoveredAt) : NONE}, we identified unusual activity on our computer network. We immediately began an investigation with independent cybersecurity specialists${notice.lawEnforcement ? ' and notified law enforcement' : ''}. Based on the investigation to date, an unauthorized person gained access to some of our systems between [start date] and [end date] and may have accessed or acquired files that contain patient information.`,
    '',
    'What information was involved',
    `The information involved may have included: ${phiTypeText(notice)}. The investigation is ongoing, and we will update you if we learn that additional information was affected. [Describe any information that was NOT involved.]`,
    '',
    'What we are doing',
    `We took steps to contain the incident, disconnected affected systems, and are working to restore them from verified backups. We have engaged independent forensic investigators${notice.lawEnforcement ? ', notified federal law enforcement' : ''}, and are strengthening our technical safeguards, including [multi-factor authentication / network segmentation / endpoint detection]. We are also reviewing our policies and providing additional training to our workforce.`,
    '',
    'What you can do',
    protectionSteps(notice),
    '',
    'For more information',
    `We are sorry this happened. If you have questions, ${contactLine(entity)}. Please have this letter available so we can help you quickly. You may also contact the U.S. Department of Health and Human Services, Office for Civil Rights, at 1-800-368-1019 or www.hhs.gov/ocr.`,
    '',
    'Sincerely,',
    '',
    entity.privacyOfficer ? `${entity.privacyOfficer}` : '[Privacy Officer name]',
    `Privacy Officer, ${entity.name || '[Practice name]'}`,
    '',
    '— This notice is provided without unreasonable delay and in no case later than 60 days after discovery, consistent with the HIPAA Breach Notification Rule (45 CFR 164.404). —',
  ].join('\n');
}

export function substituteNotice(entity: Entity, notice: Notice): string {
  return [
    `${entity.name || '[Practice name]'} — Important notice about a data security incident`,
    '',
    `Date: ${formatDateLong(new Date())}`,
    `Affected individuals: ${notice.affected || '[number]'}`,
    '',
    `We are trying to reach patients whose contact information is insufficient or out of date. We recently discovered a data security incident affecting some of our systems. The information involved may have included: ${phiTypeText(notice)}.`,
    '',
    `What happened: an unauthorized person accessed our network and may have acquired files containing patient information. We took steps to contain the incident, engaged independent cybersecurity specialists${notice.lawEnforcement ? ', notified law enforcement' : ''}, and are working to restore systems from verified backups.`,
    '',
    'What you can do: monitor your insurance statements and medical bills for services you did not receive, request a free credit report at annualcreditreport.com, and consider a fraud alert or credit freeze if your Social Security number was involved.',
    '',
    `For more information, ${contactLine(entity)}.`,
    '',
    'If you believe you are affected and have not received a letter, please contact us using the information above. This substitute notice is provided under 45 CFR 164.404(d) for individuals with insufficient or out-of-date contact information.',
    '',
    entity.privacyOfficer ? `${entity.privacyOfficer}, Privacy Officer` : '[Privacy Officer name]',
  ].join('\n');
}

export function hhsRecord(entity: Entity, notice: Notice, incidentSummary: string): string {
  return [
    'HHS OFFICE FOR CIVIL RIGHTS — BREACH REPORT WORKING RECORD',
    '(For internal use before submitting through the OCR breach portal)',
    '',
    `Covered entity: ${entity.name || NONE}`,
    `Entity type: ${entity.type}`,
    `Address: ${[entity.address, entity.city, entity.state, entity.zip].filter(Boolean).join(', ') || NONE}`,
    `Privacy officer: ${entity.privacyOfficer || NONE}`,
    `Contact: ${entity.phone || NONE} · ${entity.email || NONE}`,
    '',
    `Date of discovery: ${notice.discoveredAt ? formatDateLong(notice.discoveredAt) : NONE}`,
    `Date of breach (known or approximate): [enter]`,
    `Number of individuals affected: ${notice.affected || '[enter]'}`,
    `States/jurisdictions of affected individuals: ${notice.states.join(', ') || '[enter]'}`,
    `Largest number affected in one state: ${notice.largestStateAffected || '[enter]'}`,
    `Business associate involved: ${notice.role === 'business-associate' ? 'This entity is the business associate' : '[yes/no — name]'}`,
    `Encryption at rest: ${notice.encryption === 'yes' ? (notice.encryptionConfirmedSafe ? 'Yes — key not compromised' : 'Yes — key status unclear') : notice.encryption}`,
    '',
    'Description of the breach',
    incidentSummary || '[Describe how the breach occurred, the systems involved, and how it was discovered.]',
    '',
    'Types of PHI involved',
    phiTypeText(notice),
    '',
    'Risk assessment summary',
    `Assessed risk level: ${assessRisk(notice).level.toUpperCase()} (score ${assessRisk(notice).score}/8).`,
    notice.risk.notes || '[Document the four factors and the conclusion.]',
    '',
    'Containment and mitigation',
    '[Summarise containment steps, backup integrity, forensic findings, law enforcement coordination, and safeguards added.]',
    '',
    'Notification status',
    `Individuals notified: ${notice.individualsNotifiedAt ? formatDateLong(notice.individualsNotifiedAt) : 'Pending'}`,
    `Media notified: ${notice.mediaNotifiedAt ? formatDateLong(notice.mediaNotifiedAt) : notice.largestStateAffected >= 500 ? 'Pending (500+ in a state)' : 'Not triggered under 45 CFR 164.406 on current facts'}`,
    `Law enforcement contacted: ${notice.leContactedAt ? formatDateLong(notice.leContactedAt) : 'Pending'}`,
    '',
    'Attachments',
    '☐ Copy of individual notice   ☐ Media statement   ☐ Risk assessment   ☐ Forensic summary   ☐ Notification log',
    '',
    'Prepared by: [name]     Date: [date]',
    '— Verify the current OCR portal requirements before submission. This working record is not a filing. —',
  ].join('\n');
}

export function mediaStatement(entity: Entity, notice: Notice): string {
  return [
    'FOR IMMEDIATE RELEASE',
    '',
    `${entity.name || '[Practice name]'} notifies patients of data security incident`,
    '',
    `${entity.city || '[City]'}, ${entity.state || '[State]'} — ${formatDateLong(new Date())}`,
    '',
    `${entity.name || '[Practice name]'} is notifying patients about a data security incident that may have involved their protected health information.`,
    '',
    `On ${notice.discoveredAt ? formatDateLong(notice.discoveredAt) : '[date]'}, we identified unauthorized activity on our network and immediately began an investigation with independent cybersecurity specialists. We took steps to contain the incident${notice.lawEnforcement ? ' and notified federal law enforcement' : ''}. Based on the investigation to date, an unauthorized person may have accessed or acquired files containing patient information, which may have included ${phiTypeText(notice)}.`,
    '',
    `We are notifying approximately ${notice.affected || '[number]'} individuals by mail. We have established a dedicated assistance line and are offering guidance on protecting personal information, including monitoring insurance statements and credit reports.`,
    '',
    `"Patient care and privacy are our first responsibilities," said ${entity.director || '[Medical Director]'}, ${entity.type === 'dental' ? 'Dental Director' : 'Medical Director'}. "We are sorry this happened, and we are doing everything we can to support our patients and prevent it from happening again."`,
    '',
    `Patients with questions can ${contactLine(entity)}.`,
    '',
    `We are cooperating fully with ${notice.lawEnforcement ? 'law enforcement and ' : ''}regulators. Because this is an active investigation, we will not comment on specific technical details or speculate about the identity of the attacker.`,
    '',
    `Media contact: ${entity.privacyOfficer || '[Name]'} · ${entity.phone || '[phone]'} · ${entity.email || '[email]'}`,
    '',
    '###',
  ].join('\n');
}

export function businessAssociateNotice(entity: Entity, notice: Notice): string {
  return [
    entityBlock(entity, notice),
    '',
    '[Covered Entity name]',
    '[Address]',
    '',
    'Re: Notification of breach of unsecured protected health information — 45 CFR 164.410',
    '',
    'Dear [Privacy Officer]:',
    '',
    `${entity.name || '[Business associate name]'} is providing notice of a breach of unsecured protected health information that we discovered on ${notice.discoveredAt ? formatDateLong(notice.discoveredAt) : NONE}. We are providing this notice without unreasonable delay and within 60 days of discovery, as required by our business associate agreement and 45 CFR 164.410.`,
    '',
    '1. Identification of each individual whose unsecured PHI was or is reasonably believed to have been accessed, acquired, used or disclosed: [attached list / number and categories].',
    `2. A description of what happened: [describe]. The affected systems included [systems]. The incident was discovered on ${notice.discoveredAt ? formatDateLong(notice.discoveredAt) : NONE}.`,
    `3. The types of unsecured PHI involved: ${phiTypeText(notice)}.`,
    '4. The steps individuals should take to protect themselves: [attach the guidance provided to individuals].',
    '5. What we are doing to investigate, mitigate and protect against further breaches: [containment, forensics, remediation].',
    '6. Contact procedures: [name, toll-free number, email, website].',
    '',
    'We are coordinating with you on patient notification and will not notify your patients without your direction unless required by law. Please confirm receipt and the name of your designated contact.',
    '',
    'Sincerely,',
    '',
    entity.privacyOfficer || '[Name]',
    `Privacy Officer, ${entity.name || '[Business associate name]'}`,
  ].join('\n');
}

export function internalBrief(entity: Entity, notice: Notice, incidentSummary: string): string {
  const risk = assessRisk(notice);
  return [
    'CONFIDENTIAL — ATTORNEY WORK PRODUCT / INCIDENT RESPONSE',
    '',
    'DATA SECURITY INCIDENT — INTERNAL BRIEF',
    '',
    `Entity: ${entity.name || NONE}`,
    `Prepared: ${formatDateLong(new Date())}`,
    `Incident discovered: ${notice.discoveredAt ? formatDateLong(notice.discoveredAt) : NONE}`,
    `Individuals affected (est.): ${notice.affected || '[enter]'}`,
    `States affected: ${notice.states.join(', ') || '[enter]'}`,
    `Role: ${notice.role === 'business-associate' ? 'Business associate' : 'Covered entity'}`,
    '',
    '1. What we know',
    incidentSummary || '[Summarise the incident facts. Separate facts from assumptions.]',
    '',
    '2. Data involved',
    phiTypeText(notice),
    '',
    '3. Risk assessment',
    `Score ${risk.score}/8 — ${risk.headline}.`,
    risk.body,
    notice.risk.notes || '',
    '',
    '4. Containment status',
    '[Systems isolated, backups verified, eradication status, restoration progress.]',
    '',
    '5. Legal notification analysis',
    notice.affected >= 500
      ? `500+ individuals: individual notice and HHS OCR notice are triggered. HIPAA media notice is separate and applies only if 500+ residents of one state — largest reported in a single state: ${notice.largestStateAffected || 'not entered'}. The outer limit is 60 days after discovery.`
      : 'Fewer than 500 individuals: individual notice within 60 days; HHS annual log by March 1 of the following year. Media notice is not triggered unless 500+ residents of one state are affected.',
    notice.encryption === 'yes'
      ? 'Encryption was in place. Confirm the key was not compromised and that the encryption meets HHS guidance before relying on the safe harbor. Document the conclusion.'
      : 'No confirmed encryption safe harbor is available.',
    'State breach statutes may impose shorter deadlines or different thresholds. Confirm each affected state.',
    '',
    '6. Decisions and owners',
    '☐ Preserve evidence   ☐ Engage counsel   ☐ Notify insurer   ☐ File HHS   ☐ Notify individuals',
    '☐ Notify media (500+ in a state)   ☐ Notify state AGs   ☐ Reconcile downtime records   ☐ Post-incident review',
    '',
    '7. Open questions',
    '[List unknowns. Do not fill gaps with assumptions.]',
    '',
    '— Draft only. Legal notice decisions require review by qualified counsel. —',
  ].join('\n');
}

/** HHS annual breach log / internal register, exportable as CSV. */
export function breachRegisterCsv(state: AppState): string {
  const { entity, notice, incident } = state;
  const header = [
    'Entity',
    'Discovery date',
    'Breach description',
    'Individuals affected',
    'Largest count in one state',
    'States',
    'PHI types',
    'Encryption',
    'Risk level',
    'Individuals notified',
    'HHS submitted',
    'Media notified',
    'Status',
  ];
  const row = [
    entity.name,
    notice.discoveredAt ? notice.discoveredAt.slice(0, 10) : '',
    incident.symptoms.join('; ') || 'Ransomware incident',
    notice.affected,
    notice.largestStateAffected,
    notice.states.join('; '),
    notice.phiTypes.join('; '),
    notice.encryption,
    assessRisk(notice).level,
    notice.individualsNotifiedAt,
    notice.hhsSubmittedAt,
    notice.mediaNotifiedAt,
    incident.status,
  ];
  return toCsv([header, row]);
}

export function notificationTimeline(notice: Notice): Array<{ label: string; date: Date | null; hint: string }> {
  const discovery = getDiscovery(notice);
  const due = getOuterDeadline(notice);
  const annualDue = discovery ? new Date(discovery.getFullYear() + 1, 2, 1) : null;
  return [
    { label: 'Discovery', date: discovery, hint: 'Day the incident was known or should have been known.' },
    { label: 'Individual notice due', date: due, hint: 'Without unreasonable delay — 60-day outer limit.' },
    {
      label: 'HHS OCR',
      date: notice.affected >= 500 ? due : annualDue,
      hint:
        notice.affected >= 500
          ? 'Concurrent with individual notice — 60-day outer limit.'
          : 'Under 500: annual log by March 1 of the following year.',
    },
    {
      label: 'Media notice',
      date: notice.largestStateAffected >= 500 ? due : null,
      hint:
        notice.largestStateAffected >= 500
          ? '500+ residents of a state.'
          : notice.largestStateAffected > 0
            ? 'Not triggered: largest single state is below 500.'
            : 'Enter the largest count in one state to assess this.',
    },
    { label: 'Six-year retention', date: discovery ? new Date(discovery.getFullYear() + 6, discovery.getMonth(), discovery.getDate()) : null, hint: 'Keep the documentation file.' },
  ];
}
