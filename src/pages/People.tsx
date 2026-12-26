import { useState } from 'react';
import {
  ArrowRight,
  Check,
  ClipboardList,
  Download,
  FileText,
  Pencil,
  Phone,
  PhoneCall,
  Plus,
  Printer,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import type { CallDirection, CallOutcome, ClinicContact, RouteName } from '../lib/types';
import { useStore } from '../lib/store';
import {
  CONTACT_GROUPS,
  ROLES,
  contactReachable,
  essentialContactGaps,
  missingRoleKeys,
  rosterCoverage,
} from '../lib/people';
import { callLogCsv, printCallTree } from '../lib/packet';
import { downloadFile, formatTime, fromLocalInput, localInputValue, uid } from '../lib/utils';
import { Button, Empty, Field, Modal, PageHead, Pill, SectionTitle } from '../components/ui';

const OUTCOMES: Array<{ value: CallOutcome; label: string }> = [
  { value: 'reached', label: 'Reached a person' },
  { value: 'left-message', label: 'Left a message' },
  { value: 'no-answer', label: 'No answer' },
  { value: 'wrong-number', label: 'Wrong number' },
  { value: 'in-progress', label: 'Still in progress' },
];

const OUTCOME_LABEL: Record<string, string> = OUTCOMES.reduce(
  (acc, option) => ({ ...acc, [option.value]: option.label }),
  {},
);

function telHref(value: string): string {
  return `tel:${value.replace(/[^\d+]/g, '')}`;
}

export function People({ navigate }: { navigate: (route: RouteName) => void }) {
  const { app, setRoster, saveContact, removeContact, addCall, deleteCall, pushToast } = useStore();
  const [contactOpen, setContactOpen] = useState(false);
  const [editing, setEditing] = useState<ClinicContact | null>(null);
  const [callOpen, setCallOpen] = useState(false);

  const coverage = rosterCoverage(app.roster);
  const missing = missingRoleKeys(app.roster);
  const essentialGaps = essentialContactGaps(app.contacts);
  const reachable = app.contacts.filter(contactReachable);

  function openNewContact() {
    setEditing(null);
    setContactOpen(true);
  }

  function openEditContact(contact: ClinicContact) {
    setEditing(contact);
    setContactOpen(true);
  }

  function print() {
    try {
      printCallTree(app);
    } catch {
      pushToast('Could not open the print view in this browser.', 'error');
    }
  }

  function exportCalls() {
    downloadFile(`beacon-call-log-${new Date().toISOString().slice(0, 10)}.csv`, callLogCsv(app), 'text/csv');
    pushToast('Call log exported.', 'ok');
  }

  return (
    <>
      <PageHead
        icon={<PhoneCall size={24} strokeWidth={1.9} />}
        tone="signal"
        kicker="People & call tree"
        title={
          <>
            Names and numbers,
            <br />
            <span style={{ color: 'var(--muted)' }}>before the network is gone.</span>
          </>
        }
        sub="During an outage nobody has time to search for the insurer's claims line. Keep the roster, the call tree and the calls you made on this device — and print a copy while the printer still works."
        actions={
          <>
            <Button variant="ghost" icon={Printer} onClick={print}>
              Print call tree
            </Button>
            <Button variant="primary" icon={PhoneCall} onClick={() => setCallOpen(true)}>
              Record a call
            </Button>
          </>
        }
      />

      {missing.length > 0 || essentialGaps.length > 0 ? (
        <div className="banner warn" style={{ marginBottom: 20 }}>
          <TriangleAlert size={16} />
          <div>
            <span className="banner-title">
              {missing.length > 0
                ? `${missing.length} critical role${missing.length === 1 ? '' : 's'} still unassigned`
                : `${essentialGaps.length} essential line${essentialGaps.length === 1 ? '' : 's'} missing a number`}
            </span>
            {missing.length > 0
              ? ' An incident does not wait for an org chart. Fill in the lead, clinical lead, IT on-call and privacy officer before the next bad morning.'
              : ` Add a number for the ${essentialGaps.map((contact) => contact.name).join(', ')}. A blank line is an honest gap — until the morning you need it.`}
          </div>
        </div>
      ) : (
        <div className="banner safe" style={{ marginBottom: 20 }}>
          <Check size={16} />
          <div>
            <span className="banner-title">The core roles are covered.</span>
            Print the tree and keep a copy at the front desk. A plan that lives only on this device is one lost browser profile away from gone.
          </div>
        </div>
      )}

      <div className="split">
        <div className="stack-lg">
          <section className="card pad-lg" id="roster">
            <SectionTitle
              kicker="The roster"
              title="Who owns which decision"
              sub="A role without a name is a meeting, not a plan. The backup is the person who takes over when the first call does not answer."
              actions={
                <Pill tone={missing.length ? 'warn' : 'safe'}>
                  {coverage.assigned}/{coverage.total} named
                </Pill>
              }
            />
            <div className="roster">
              {ROLES.map((role) => {
                const person = app.roster[role.key];
                const gap = missing.includes(role.key);
                return (
                  <div className={gap ? 'roster-row gap' : 'roster-row'} key={role.key}>
                    <div className="roster-role">
                      <div className="row" style={{ gap: 7 }}>
                        <span className="roster-name">{role.label}</span>
                        {role.critical && <span className="roster-flag">Critical</span>}
                      </div>
                      <p className="tiny muted">{role.detail}</p>
                    </div>
                    <Field label="Name">
                      <input
                        className="input sm"
                        value={person?.name || ''}
                        placeholder="Full name"
                        onChange={(event) => setRoster(role.key, { name: event.target.value })}
                      />
                    </Field>
                    <Field label="Mobile">
                      <input
                        className="input sm"
                        type="tel"
                        value={person?.mobile || ''}
                        placeholder="(555) 555-0100"
                        onChange={(event) => setRoster(role.key, { mobile: event.target.value })}
                      />
                    </Field>
                    <Field label="Backup">
                      <input
                        className="input sm"
                        value={person?.backupName || ''}
                        placeholder="Backup name"
                        onChange={(event) => setRoster(role.key, { backupName: event.target.value })}
                      />
                    </Field>
                    <Field label="Backup mobile">
                      <input
                        className="input sm"
                        type="tel"
                        value={person?.backupMobile || ''}
                        placeholder="Backup number"
                        onChange={(event) => setRoster(role.key, { backupMobile: event.target.value })}
                      />
                    </Field>
                  </div>
                );
              })}
            </div>
            <p className="tiny dim" style={{ marginTop: 12, lineHeight: 1.6 }}>
              Stored only on this device. Use mobile numbers, not extensions: the phone system may be
              down with everything else.
            </p>
          </section>

          <section className="card pad-lg" id="call-tree">
            <SectionTitle
              kicker="The call tree"
              title="Vendors, counsel, insurer, authorities"
              sub="Call the people who can actually act. Ask for a name and a callback number, and write down what they tell you."
              actions={
                <Button variant="secondary" size="sm" icon={Plus} onClick={openNewContact}>
                  Add contact
                </Button>
              }
            />
            {CONTACT_GROUPS.map((group) => (
              <div className="contact-group" key={group.id}>
                <div className="contact-group-head">
                  <span className="eyebrow">{group.label}</span>
                  <span className="mono tiny dim">
                    {app.contacts.filter((contact) => contact.group === group.id && contactReachable(contact)).length} reachable
                  </span>
                </div>
                {app.contacts
                  .filter((contact) => contact.group === group.id)
                  .map((contact) => (
                    <div className={contactReachable(contact) ? 'call-contact' : 'call-contact gap'} key={contact.id}>
                      <div className="call-contact-copy">
                        <div className="contact-name">
                          {contact.name}
                          {!contactReachable(contact) && <span className="roster-flag gap">No number</span>}
                        </div>
                        <div className="contact-role">
                          {contact.role}
                          {contact.note ? ` · ${contact.note}` : ''}
                        </div>
                      </div>
                      <div className="call-contact-actions">
                        {contact.phone && (
                          <a className="contact-number" href={telHref(contact.phone)}>
                            {contact.phone}
                          </a>
                        )}
                        {contact.web && (
                          <a className="link tiny" href={contact.web} target="_blank" rel="noreferrer noopener">
                            Open site
                          </a>
                        )}
                        <Button
                          variant="quiet"
                          size="sm"
                          icon={Pencil}
                          aria-label={`Edit ${contact.name}`}
                          onClick={() => openEditContact(contact)}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            ))}
            <div className="banner" style={{ marginTop: 16 }}>
              <Phone size={15} />
              <div>
                Ask every caller for their name and call them back on a number you already have. During
                an incident, attackers impersonate IT, insurers and counsel.
              </div>
            </div>
          </section>

          <section className="card pad-lg" id="call-log">
            <SectionTitle
              kicker="The record"
              title="Calls made on this incident"
              sub="Who you reached, what they told you and when. Every entry is stamped into the incident timeline automatically."
              actions={
                <div className="row" style={{ gap: 6 }}>
                  <Button variant="ghost" size="sm" icon={Download} onClick={exportCalls} disabled={!app.calls.length}>
                    CSV
                  </Button>
                  <Button variant="secondary" size="sm" icon={Plus} onClick={() => setCallOpen(true)}>
                    Log call
                  </Button>
                </div>
              }
            />
            {app.calls.length === 0 ? (
              <Empty
                icon={<PhoneCall size={22} />}
                title="No calls logged yet."
                action={
                  <Button variant="secondary" icon={PhoneCall} onClick={() => setCallOpen(true)}>
                    Record the first call
                  </Button>
                }
              >
                Log the time, the number you dialed and what you were told. If this becomes a claim or
                a regulator's question, “we think we called the insurer around nine” is not an answer.
              </Empty>
            ) : (
              <div className="call-log-wrap">
                <table className="call-log">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Dir</th>
                      <th>Contact</th>
                      <th>Outcome</th>
                      <th>What was said</th>
                      <th aria-label="Remove" />
                    </tr>
                  </thead>
                  <tbody>
                    {app.calls.map((call) => (
                      <tr key={call.id}>
                        <td className="mono">{formatTime(call.at)}</td>
                        <td>
                          <Pill tone={call.direction === 'out' ? 'muted' : 'info'}>
                            {call.direction === 'out' ? 'Out' : 'In'}
                          </Pill>
                        </td>
                        <td>{call.contactName}</td>
                        <td>{OUTCOME_LABEL[call.outcome] || call.outcome}</td>
                        <td>
                          {call.summary}
                          {call.by && <div className="tiny dim">logged by {call.by}</div>}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="call-delete"
                            aria-label={`Delete call with ${call.contactName}`}
                            onClick={() => deleteCall(call.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="tiny dim" style={{ marginTop: 12, lineHeight: 1.6 }}>
              Do not write patient names, MRNs or clinical details here. The call log is for operational
              facts; patient records belong in Continuity.
            </p>
          </section>
        </div>

        <aside className="stack-lg sticky-side">
          <section className="card pad">
            <div className="row-between" style={{ marginBottom: 12 }}>
              <div className="eyebrow">Coverage</div>
              <Pill tone={missing.length ? 'warn' : 'safe'}>
                {missing.length ? `${missing.length} gaps` : 'Core covered'}
              </Pill>
            </div>
            <div className="coverage-figures">
              <div>
                <strong>{coverage.assigned}</strong>
                <span>of {coverage.total} roles named</span>
              </div>
              <div>
                <strong>{reachable.length}</strong>
                <span>of {app.contacts.length} contacts reachable</span>
              </div>
              <div>
                <strong>{app.calls.length}</strong>
                <span>calls on this incident</span>
              </div>
            </div>
            {missing.length > 0 && (
              <>
                <div className="hairline" style={{ margin: '14px 0' }} />
                <div className="tiny dim" style={{ marginBottom: 6 }}>Unassigned critical roles</div>
                <div className="stack-sm">
                  {ROLES.filter((role) => missing.includes(role.key)).map((role) => (
                    <div className="mini-row" key={role.key}>
                      <span className="todo" />
                      {role.label}
                    </div>
                  ))}
                </div>
              </>
            )}
            <Button
              variant="ghost"
              block
              icon={ArrowRight}
              onClick={() => navigate('command')}
              style={{ marginTop: 14 }}
            >
              Back to incident command
            </Button>
          </section>

          <section className="card pad">
            <div className="eyebrow">Before you dial</div>
            <ul className="mini-list" style={{ marginTop: 10 }}>
              <li className="mini-row">Use a mobile, not clinic email or chat</li>
              <li className="mini-row">Ask for a name and a case number</li>
              <li className="mini-row">Write the time before the call, not after</li>
              <li className="mini-row">Verify callers by calling back on a known number</li>
              <li className="mini-row">Never read an MFA code to anyone</li>
            </ul>
          </section>

          <section className="card pad">
            <div className="eyebrow">If the insurer answers</div>
            <div className="script-box">
              <p>“This is [name] at [clinic]. We have a suspected ransomware incident. Our policy number is [number]. I need the claims line, your panel incident response firm, and whether we should engage counsel before writing down findings.”</p>
            </div>
            <p className="tiny dim" style={{ marginTop: 10, lineHeight: 1.6 }}>
              Ask them to email the claim number to a clinic address that still works. If email is
              compromised, use a callback instead.
            </p>
          </section>

          <div className="banner">
            <FileText size={15} />
            <div>
              <span className="banner-title">The paperwork comes later</span>
              Insurers and counsel will ask who was notified, when and by whom. That is what this page
              records. The printable incident packet on Command collects it with the timeline.
            </div>
          </div>

          <Button variant="secondary" block icon={ClipboardList} onClick={() => navigate('continuity')}>
            Open the downtime record
          </Button>
        </aside>
      </div>

      {contactOpen && (
        <ContactModal
          contact={editing}
          onClose={() => setContactOpen(false)}
          onSave={(contact) => {
            saveContact(contact);
            setContactOpen(false);
            pushToast(editing ? 'Contact updated.' : 'Contact added to the call tree.', 'ok');
          }}
          onRemove={(id) => {
            removeContact(id);
            setContactOpen(false);
            pushToast('Contact removed from the call tree.', 'warn');
          }}
        />
      )}

      {callOpen && (
        <CallModal
          contacts={app.contacts}
          defaultBy={app.roster.lead.name}
          onClose={() => setCallOpen(false)}
          onSave={(call) => {
            addCall(call);
            setCallOpen(false);
            pushToast('Call logged and added to the incident timeline.', 'ok');
          }}
        />
      )}
    </>
  );
}

function ContactModal({
  contact,
  onClose,
  onSave,
  onRemove,
}: {
  contact: ClinicContact | null;
  onClose: () => void;
  onSave: (contact: ClinicContact) => void;
  onRemove: (id: string) => void;
}) {
  const [name, setName] = useState(contact?.name || '');
  const [role, setRole] = useState(contact?.role || '');
  const [phone, setPhone] = useState(contact?.phone || '');
  const [web, setWeb] = useState(contact?.web || '');
  const [note, setNote] = useState(contact?.note || '');
  const [group, setGroup] = useState<ClinicContact['group']>(contact?.group || 'clinic');
  const [confirmRemove, setConfirmRemove] = useState(false);

  return (
    <Modal
      open
      onClose={onClose}
      kicker={contact ? 'Edit contact' : 'Add contact'}
      title={contact ? contact.name : 'Who else should be on the tree?'}
      footer={
        <>
          {contact && (
            <Button
              variant="danger"
              icon={Trash2}
              style={{ marginRight: 'auto' }}
              onClick={() => {
                if (!confirmRemove) {
                  setConfirmRemove(true);
                  return;
                }
                onRemove(contact.id);
              }}
            >
              {confirmRemove ? 'Confirm remove' : 'Remove'}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            icon={Check}
            disabled={!name.trim()}
            onClick={() =>
              onSave({
                id: contact?.id || uid('contact'),
                name: name.trim(),
                role: role.trim(),
                phone: phone.trim(),
                web: web.trim(),
                note: note.trim(),
                group,
              })
            }
          >
            {contact ? 'Save contact' : 'Add contact'}
          </Button>
        </>
      }
    >
      <div className="stack">
        <Field label="Name" hint="The clinic, firm, agency or person you are calling.">
          <input
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Cyber insurer claims line"
            autoFocus
          />
        </Field>
        <Field label="What they are for">
          <input
            className="input"
            value={role}
            onChange={(event) => setRole(event.target.value)}
            placeholder="Incident and claim notification"
          />
        </Field>
        <div className="grid-2">
          <Field label="Phone">
            <input
              className="input"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="(555) 555-0100"
            />
          </Field>
          <Field label="Website or portal">
            <input
              className="input"
              value={web}
              onChange={(event) => setWeb(event.target.value)}
              placeholder="https://"
            />
          </Field>
        </div>
        <Field label="What to ask for" hint="One line the person at the front desk can read out loud.">
          <input
            className="input"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Ask for the on-call engineer, not the help desk"
          />
        </Field>
        <Field label="Group">
          <select className="select" value={group} onChange={(event) => setGroup(event.target.value as ClinicContact['group'])}>
            <option value="clinic">Clinic, vendor or advisor</option>
            <option value="authority">Authority or regulator</option>
          </select>
        </Field>
      </div>
    </Modal>
  );
}

function CallModal({
  contacts,
  defaultBy,
  onClose,
  onSave,
}: {
  contacts: ClinicContact[];
  defaultBy: string;
  onClose: () => void;
  onSave: (call: {
    contactId: string;
    contactName: string;
    direction: CallDirection;
    summary: string;
    outcome: CallOutcome;
    by: string;
    at: string;
  }) => void;
}) {
  const [contactId, setContactId] = useState(contacts[0]?.id || 'other');
  const [otherName, setOtherName] = useState('');
  const [direction, setDirection] = useState<CallDirection>('out');
  const [outcome, setOutcome] = useState<CallOutcome>('reached');
  const [summary, setSummary] = useState('');
  const [by, setBy] = useState(defaultBy);
  const [at, setAt] = useState(() => localInputValue());

  const selected = contacts.find((contact) => contact.id === contactId);
  const contactName = contactId === 'other' ? otherName.trim() : selected?.name || '';
  const ready = contactName && summary.trim() && at;

  return (
    <Modal
      open
      onClose={onClose}
      kicker="Call log"
      title="What was said, and when?"
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            icon={PhoneCall}
            disabled={!ready}
            onClick={() =>
              onSave({
                contactId: contactId === 'other' ? '' : contactId,
                contactName,
                direction,
                summary: summary.trim(),
                outcome,
                by: by.trim(),
                at: fromLocalInput(at),
              })
            }
          >
            Log this call
          </Button>
        </>
      }
    >
      <div className="stack">
        <div className="grid-2">
          <Field label="Contact">
            <select className="select" value={contactId} onChange={(event) => setContactId(event.target.value)}>
              {contacts.map((contact) => (
                <option value={contact.id} key={contact.id}>
                  {contact.name}
                </option>
              ))}
              <option value="other">Someone else…</option>
            </select>
          </Field>
          <Field label="Time" hint="Backdate this if you are logging the call afterwards.">
            <input
              className="input"
              type="datetime-local"
              value={at}
              onChange={(event) => setAt(event.target.value)}
            />
          </Field>
        </div>

        {contactId === 'other' && (
          <Field label="Who did you call?">
            <input
              className="input"
              value={otherName}
              onChange={(event) => setOtherName(event.target.value)}
              placeholder="Name, firm or agency"
            />
          </Field>
        )}

        <div className="grid-2">
          <Field label="Direction">
            <div className="segmented">
              <button type="button" className={direction === 'out' ? 'active' : ''} onClick={() => setDirection('out')}>
                We called them
              </button>
              <button type="button" className={direction === 'in' ? 'active' : ''} onClick={() => setDirection('in')}>
                They called us
              </button>
            </div>
          </Field>
          <Field label="Outcome">
            <select className="select" value={outcome} onChange={(event) => setOutcome(event.target.value as CallOutcome)}>
              {OUTCOMES.map((option) => (
                <option value={option.value} key={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="What was said or agreed" hint="Facts and instructions only — no patient names or clinical details.">
          <textarea
            className="textarea"
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            placeholder="Spoke to the on-call engineer. Case IR-2291. Told us to keep the server powered on and not to restore. Callback in 30 minutes."
            style={{ minHeight: 110 }}
          />
        </Field>

        <Field label="Logged by">
          <input
            className="input"
            value={by}
            onChange={(event) => setBy(event.target.value)}
            placeholder="Your name"
          />
        </Field>
      </div>
    </Modal>
  );
}
