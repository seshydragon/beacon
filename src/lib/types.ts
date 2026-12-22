export type RouteName =
  | 'landing'
  | 'command'
  | 'defense'
  | 'people'
  | 'clinic'
  | 'isolate'
  | 'continuity'
  | 'notify'
  | 'recover'
  | 'readiness'
  | 'drill';

export type IncidentStatus = 'idle' | 'active' | 'contained' | 'recovering' | 'closed';
export type IncidentMode = 'live' | 'drill';

export type DeviceStatus = 'untouched' | 'isolated' | 'na' | 'help';

export type Device = {
  id: string;
  name: string;
  group: string;
  why: string;
  steps: string[];
  caution?: string;
  critical?: boolean;
};

export type DeviceState = {
  status: DeviceStatus;
  at?: string;
  owner?: string;
  note?: string;
};

export type FirstStep = {
  id: string;
  minute: string;
  title: string;
  detail: string;
  role: string;
};

export type Symptom = {
  id: string;
  label: string;
  weight: number;
};

export type Severity = 'unknown' | 'low' | 'moderate' | 'high' | 'critical';

export type Incident = {
  status: IncidentStatus;
  mode: IncidentMode;
  declaredAt: string | null;
  detectedAt: string | null;
  symptoms: string[];
  severity: Severity;
  devices: Record<string, DeviceState>;
  first: Record<string, boolean>;
  containedAt: string | null;
  recovery: Record<string, boolean>;
  notes: string;
  reviewNotes: string;
  location: string;
};

export type AuditEvent = {
  id: string;
  at: string;
  kind: 'incident' | 'contain' | 'care' | 'notice' | 'recover' | 'readiness' | 'security';
  label: string;
};

export type Entity = {
  name: string;
  type: 'clinic' | 'practice' | 'dental' | 'pharmacy' | 'hospital' | 'other';
  address: string;
  city: string;
  state: string;
  zip: string;
  privacyOfficer: string;
  phone: string;
  tollFree: string;
  email: string;
  website: string;
  director: string;
};

export type Med = {
  id: string;
  drug: string;
  dose: string;
  route: string;
  at: string;
  by: string;
  witness?: string;
  note?: string;
};

export type Vital = {
  id: string;
  at: string;
  bp: string;
  hr: string;
  rr: string;
  temp: string;
  spo2: string;
};

export type PatientStatus = 'waiting' | 'treating' | 'discharged' | 'transferred';

export type Patient = {
  id: string;
  createdAt: string;
  name: string;
  dob: string;
  mrn: string;
  arriveAt: string;
  complaint: string;
  esi: 1 | 2 | 3 | 4 | 5;
  allergies: string;
  clinician: string;
  room: string;
  notes: string;
  status: PatientStatus;
  meds: Med[];
  vitals: Vital[];
};

export type RiskFactor = 'low' | 'medium' | 'high';

export type RiskAssessment = {
  nature: RiskFactor;
  recipient: RiskFactor;
  acquired: 'yes' | 'no' | 'unknown';
  mitigation: RiskFactor;
  notes: string;
};

export type NoticeRole = 'covered' | 'business-associate';

export type Notice = {
  discoveredAt: string;
  affected: number;
  largestStateAffected: number;
  states: string[];
  encryption: 'yes' | 'no' | 'unknown';
  encryptionConfirmedSafe: boolean;
  lawEnforcement: boolean;
  leDelayDays: number;
  role: NoticeRole;
  risk: RiskAssessment;
  phiTypes: string[];
  individualsNotifiedAt: string;
  coveredEntityNotifiedAt: string;
  hhsSubmittedAt: string;
  mediaNotifiedAt: string;
  leContactedAt: string;
  notes: string;
  finalized: boolean;
};

export type RoleKey = 'lead' | 'clinical' | 'it' | 'privacy' | 'scribe' | 'comms';

export type Person = {
  name: string;
  mobile: string;
  backupName: string;
  backupMobile: string;
};

export type ContactGroup = 'clinic' | 'authority';

export type ClinicContact = {
  id: string;
  name: string;
  role: string;
  phone: string;
  web: string;
  note: string;
  group: ContactGroup;
};

export type CallDirection = 'out' | 'in';

export type CallOutcome = 'reached' | 'left-message' | 'no-answer' | 'wrong-number' | 'in-progress';

export type CallEntry = {
  id: string;
  at: string;
  contactId: string;
  contactName: string;
  direction: CallDirection;
  summary: string;
  outcome: CallOutcome;
  by: string;
};

export type AppState = {
  incident: Incident;
  entity: Entity;
  notice: Notice;
  readiness: Record<string, boolean>;
  log: AuditEvent[];
  patients: Patient[];
  phiProtected: boolean;
  roster: Record<RoleKey, Person>;
  contacts: ClinicContact[];
  calls: CallEntry[];
  updatedAt: string;
};

export type PageProps = {
  navigate: (route: RouteName, opts?: { hash?: string }) => void;
};
