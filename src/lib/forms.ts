import type { Entity, Incident, Patient } from './types';
import { formatDate, formatDateTime, formatTime } from './utils';
import { htmlEscape } from './print';
import { ESI_LABELS } from './data';

export { htmlEscape };

function head(entity: Entity, form: string, code: string): string {
  return `<h1>${htmlEscape(entity.name || 'Clinic name')}</h1>
  <p class="sub">${htmlEscape([entity.address, entity.city, entity.state, entity.zip].filter(Boolean).join(', '))} · ${htmlEscape(entity.phone)}<br>${form} · ${code}</p>`;
}

function footerNote(text: string): string {
  return `<p class="note">${text}</p>`;
}

export function coverSheet(entity: Entity, incident: Incident): string {
  return `${head(entity, 'Downtime kit — cover sheet', 'DT-00')}
  <div class="banner"><strong>This packet is the legal medical record while the EHR is unavailable.</strong> Complete every field in ink, keep it on site, and reconcile into the EHR when access is restored.</div>
  <table>
    <tr><td class="lbl">Downtime start</td><td>${incident.detectedAt ? formatDateTime(incident.detectedAt) : '____ / ____ / ______  ____:____'}</td><td class="lbl">Incident lead</td><td>_____________________________</td></tr>
    <tr><td class="lbl">Charge nurse</td><td>_____________________________</td><td class="lbl">Scribe</td><td>_____________________________</td></tr>
    <tr><td class="lbl">EHR status</td><td><span class="checkbox"></span>Down <span class="checkbox"></span>Read-only <span class="checkbox"></span>Intermittent</td><td class="lbl">Phone line verified</td><td><span class="checkbox"></span>Yes  ${entity.tollFree ? htmlEscape(entity.tollFree) : ''}</td></tr>
    <tr><td class="lbl">Paper forms in use</td><td colspan="3"><span class="checkbox"></span>Intake <span class="checkbox"></span>MAR <span class="checkbox"></span>Vitals <span class="checkbox"></span>Transfer <span class="checkbox"></span>Controlled substance log <span class="checkbox"></span>Lab requisition</td></tr>
  </table>
  <h2>Rules for every entry</h2>
  <ol class="note" style="line-height:1.7; padding-left:18px;">
    <li>Write the date, 24-hour time and your initials on every entry.</li>
    <li>Never back-date or guess. If an entry is late, note “late entry” and the time it was actually written.</li>
    <li>Medication doses need a second signature for high-alert drugs and controlled substances.</li>
    <li>Record allergies on every form, even if “none known.”</li>
    <li>Keep forms locked when not in use. Do not photograph them or send them by personal email or text.</li>
    <li>Number pages: ___ of ___. Reconcile into the EHR within the timeframe in your downtime policy.</li>
  </ol>
  <h2>Reach a human</h2>
  <div class="cols">
    <div class="box"><div class="caption">IT / MSP</div><div class="line"></div><div class="line"></div></div>
    <div class="box"><div class="caption">Privacy officer</div><div class="line">${htmlEscape(entity.privacyOfficer || '')}</div><div class="line">${htmlEscape(entity.phone || '')}</div></div>
    <div class="box"><div class="caption">Medical director</div><div class="line">${htmlEscape(entity.director || '')}</div><div class="line"></div></div>
    <div class="box"><div class="caption">Pharmacy / reference lab</div><div class="line"></div><div class="line"></div></div>
  </div>
  ${footerNote('CISA 1-888-282-0870 · FBI IC3 at ic3.gov. Do not contact the attacker. Preserve the ransom note and evidence.')}`;
}

export function intakeForm(entity: Entity): string {
  return `${head(entity, 'Downtime patient intake', 'DT-01')}
  <p class="sub">One patient per sheet. Use the patient’s own words for the chief complaint.</p>
  <table>
    <tr><td class="lbl">Patient name</td><td colspan="3"></td></tr>
    <tr><td class="lbl">DOB</td><td style="width:22%"></td><td class="lbl">MRN / downtime #</td><td></td></tr>
    <tr><td class="lbl">Arrival date</td><td>____ / ____ / ______</td><td class="lbl">Arrival time</td><td>____:____</td></tr>
    <tr><td class="lbl">Arrival mode</td><td colspan="3"><span class="checkbox"></span>Walk-in <span class="checkbox"></span>Ambulance <span class="checkbox"></span>Transfer <span class="checkbox"></span>Telehealth</td></tr>
    <tr><td class="lbl">Chief complaint</td><td colspan="3" style="height:46px"></td></tr>
    <tr><td class="lbl">Allergies</td><td colspan="3">☐ None known  ☐ Not asked  ______________________________________________  reaction: ______________________</td></tr>
    <tr><td class="lbl">Triage (ESI)</td><td colspan="3"><span class="checkbox"></span>1 <span class="checkbox"></span>2 <span class="checkbox"></span>3 <span class="checkbox"></span>4 <span class="checkbox"></span>5 &nbsp;&nbsp; Room: ________  Clinician: ____________________</td></tr>
  </table>
  <h2>Vital signs</h2>
  <table>
    <tr><th>Time</th><th>BP</th><th>HR</th><th>RR</th><th>Temp</th><th>SpO₂</th><th>Pain / notes</th><th>Initials</th></tr>
    ${Array.from({ length: 4 }, () => '<tr><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>').join('')}
  </table>
  <h2>Notes &amp; plan</h2>
  <div class="rows">${Array.from({ length: 6 }, () => '<div class="line"></div>').join('')}</div>
  <div class="sig"><div>Patient signature / consent (if applicable)</div><div>Clinician signature &amp; time</div></div>
  ${footerNote('This sheet is part of the medical record. Reconcile into the EHR; retain per your state retention schedule.')}`;
}

export function marForm(entity: Entity): string {
  return `${head(entity, 'Downtime medication administration record', 'DT-02')}
  <p class="sub">One sheet per patient. Record the time given, not the time ordered. High-alert drugs require a witness.</p>
  <table>
    <tr><td class="lbl">Patient</td><td colspan="2"></td><td class="lbl">MRN / downtime #</td><td></td></tr>
    <tr><td class="lbl">Allergies</td><td colspan="4">☐ None known  ☐ Not asked  ______________________________________________________</td></tr>
    <tr><td class="lbl">Weight</td><td>________ kg</td><td class="lbl">Renal / hepatic</td><td colspan="2">____________________________________</td></tr>
  </table>
  <table>
    <tr><th style="width:11%">Date</th><th style="width:9%">Time</th><th>Medication &amp; dose</th><th style="width:9%">Route</th><th style="width:15%">Given by</th><th style="width:15%">Witness</th><th>Site / response / notes</th></tr>
    ${Array.from({ length: 14 }, () => '<tr><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>').join('')}
  </table>
  <h2>Verbal / telephone orders</h2>
  <table>
    <tr><th>Time</th><th>Order</th><th>Prescriber</th><th>Read back by</th><th>Verified</th></tr>
    ${Array.from({ length: 3 }, () => '<tr><td></td><td></td><td></td><td></td><td></td></tr>').join('')}
  </table>
  ${footerNote('Controlled substances: record on the witnessed controlled-substance log as well. Reconcile every dose into the EHR; report discrepancies to the charge nurse immediately.')}`;
}

export function vitalsForm(entity: Entity): string {
  return `${head(entity, 'Downtime vital signs flow sheet', 'DT-03')}
  <table>
    <tr><td class="lbl">Patient</td><td colspan="2"></td><td class="lbl">MRN</td><td></td></tr>
    <tr><td class="lbl">Room</td><td></td><td class="lbl">Allergies</td><td colspan="2"></td></tr>
  </table>
  <table>
    <tr><th style="width:12%">Date / time</th><th>BP</th><th>HR</th><th>RR</th><th>Temp</th><th>SpO₂ / O₂</th><th>Pain 0–10</th><th>Glucose</th><th>Initials</th></tr>
    ${Array.from({ length: 22 }, () => '<tr><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>').join('')}
  </table>
  ${footerNote('Notify the clinician of abnormal values using your escalation protocol. Document the notification and the response.')}`;
}

export function transferForm(entity: Entity): string {
  return `${head(entity, 'Downtime transfer / handoff record', 'DT-04')}
  <table>
    <tr><td class="lbl">Patient</td><td colspan="2"></td><td class="lbl">DOB</td><td></td></tr>
    <tr><td class="lbl">Sending clinician</td><td></td><td class="lbl">Receiving facility</td><td colspan="2"></td></tr>
    <tr><td class="lbl">Reason for transfer</td><td colspan="4" style="height:40px"></td></tr>
    <tr><td class="lbl">Allergies</td><td colspan="4"></td></tr>
    <tr><td class="lbl">Current medications</td><td colspan="4" style="height:52px"></td></tr>
  </table>
  <h2>Handoff summary (SBAR)</h2>
  <div class="cols">
    <div class="box"><div class="caption">Situation</div></div>
    <div class="box"><div class="caption">Background</div></div>
    <div class="box"><div class="caption">Assessment</div></div>
    <div class="box"><div class="caption">Recommendation</div></div>
  </div>
  <h2>Copies released</h2>
  <p class="note"><span class="checkbox"></span>Intake sheet <span class="checkbox"></span>MAR <span class="checkbox"></span>Vitals <span class="checkbox"></span>Imaging / disc <span class="checkbox"></span>Lab results <span class="checkbox"></span>Insurance card</p>
  <div class="sig"><div>Receiving provider / RN signature &amp; time</div><div>Sending provider signature &amp; time</div></div>
  ${footerNote('Send only the minimum necessary PHI. Use a secure handoff; never email or text patient records from a personal device.')}`;
}

export function allBlankForms(entity: Entity, incident: Incident): string {
  return [
    coverSheet(entity, incident),
    `<div class="page-break"></div>${intakeForm(entity)}`,
    `<div class="page-break"></div>${marForm(entity)}`,
    `<div class="page-break"></div>${vitalsForm(entity)}`,
    `<div class="page-break"></div>${transferForm(entity)}`,
  ].join('');
}

export function filledPatientLog(patients: Patient[], entity: Entity): string {
  const rows = patients
    .map(
      (p) => `<tr>
        <td>${formatDateTime(p.arriveAt)}</td>
        <td>${htmlEscape(p.name)}<br><span class="caption">MRN ${htmlEscape(p.mrn || '—')}</span></td>
        <td>${htmlEscape(p.complaint || '—')}</td>
        <td>${p.esi}</td>
        <td>${htmlEscape(p.status)}</td>
        <td>${p.meds.length}</td>
        <td>${htmlEscape(p.clinician || '—')}</td>
      </tr>`,
    )
    .join('');

  const detail = patients
    .map(
      (p) => `<div class="page-break"></div>
      <h2>${htmlEscape(p.name)} · MRN ${htmlEscape(p.mrn || '—')}</h2>
      <p class="sub">DOB ${htmlEscape(p.dob || '—')} · arrived ${formatDateTime(p.arriveAt)} · ESI ${p.esi} · ${htmlEscape(p.clinician || 'No clinician recorded')}</p>
      <table>
        <tr><td class="lbl">Chief complaint</td><td colspan="3">${htmlEscape(p.complaint || '—')}</td></tr>
        <tr><td class="lbl">Allergies</td><td>${htmlEscape(p.allergies || '—')}</td><td class="lbl">Room</td><td>${htmlEscape(p.room || '—')}</td></tr>
        <tr><td class="lbl">Notes</td><td colspan="3">${htmlEscape(p.notes || '—')}</td></tr>
      </table>
      <h2>Medication administration</h2>
      <table><tr><th>Time</th><th>Drug</th><th>Dose</th><th>Route</th><th>Given by</th><th>Witness</th><th>Notes</th></tr>
      ${p.meds.length ? p.meds.map((m) => `<tr><td>${formatTime(m.at)}</td><td>${htmlEscape(m.drug)}</td><td>${htmlEscape(m.dose)}</td><td>${htmlEscape(m.route)}</td><td>${htmlEscape(m.by)}</td><td>${htmlEscape(m.witness || '—')}</td><td>${htmlEscape(m.note || '')}</td></tr>`).join('') : '<tr><td colspan="7">No medications recorded.</td></tr>'}
      </table>
      <h2>Vital signs</h2>
      <table><tr><th>Time</th><th>BP</th><th>HR</th><th>RR</th><th>Temp</th><th>SpO₂</th></tr>
      ${p.vitals.length ? p.vitals.map((v) => `<tr><td>${formatTime(v.at)}</td><td>${htmlEscape(v.bp)}</td><td>${htmlEscape(v.hr)}</td><td>${htmlEscape(v.rr)}</td><td>${htmlEscape(v.temp)}</td><td>${htmlEscape(v.spo2)}</td></tr>`).join('') : '<tr><td colspan="6">No vitals recorded.</td></tr>'}
      </table>
      <p class="note">ESI ${p.esi}: ${ESI_LABELS[p.esi]}. Reconcile this record into the EHR and have the charge nurse sign below.</p>
      <div class="sig"><div>Charge nurse signature / date</div><div>Reconciled into EHR by / date</div></div>`,
    )
    .join('');

  return `<h1>Downtime patient log</h1>
  <p class="sub">${htmlEscape(entity.name)} · generated ${formatDate(new Date())} · ${patients.length} patient record${patients.length === 1 ? '' : 's'}</p>
  <table><tr><th>Arrived</th><th>Patient</th><th>Complaint</th><th>ESI</th><th>Status</th><th>Meds</th><th>Clinician</th></tr>
  ${rows || '<tr><td colspan="7">No patients recorded.</td></tr>'}</table>
  ${detail}`;
}
