import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  AppState,
  AuditEvent,
  CallEntry,
  ClinicContact,
  DeviceState,
  Entity,
  Incident,
  IncidentMode,
  Med,
  Notice,
  Patient,
  Person,
  RoleKey,
  Vital,
} from './types';
import { DEVICES, READINESS, SAMPLE_PATIENTS } from './data';
import { defaultContacts, defaultRoster } from './people';
import { uid } from './utils';
import {
  isSealed,
  openSealWithSession,
  sealWithSession,
  createSessionKey,
  type Sealed,
  type SessionKey,
} from './crypto';

const CORE_KEY = 'beacon.core.v1';
const PHI_KEY = 'beacon.phi.v1';
const AUTO_LOCK_MS = 10 * 60 * 1000;

export type Toast = { id: string; message: string; tone: 'ok' | 'warn' | 'error' };

export function emptyIncident(): Incident {
  return {
    status: 'idle',
    mode: 'live',
    declaredAt: null,
    detectedAt: null,
    symptoms: [],
    severity: 'unknown',
    devices: {},
    first: {},
    containedAt: null,
    recovery: {},
    notes: '',
    reviewNotes: '',
    location: 'Main clinic',
  };
}

export function defaultEntity(): Entity {
  return {
    name: 'Cedar Hollow Family Medicine',
    type: 'practice',
    address: '412 Mill Street',
    city: 'Ashland',
    state: 'OH',
    zip: '44805',
    privacyOfficer: 'Dana Whitfield',
    phone: '(419) 555-0142',
    tollFree: '(855) 555-0199',
    email: 'privacy@cedarhollow.example',
    website: 'cedarhollow.example',
    director: 'Dr. Miriam Okafor',
  };
}

export function defaultNotice(): Notice {
  return {
    discoveredAt: new Date().toISOString(),
    affected: 0,
    largestStateAffected: 0,
    states: ['OH'],
    encryption: 'unknown',
    encryptionConfirmedSafe: false,
    lawEnforcement: false,
    leDelayDays: 0,
    role: 'covered',
    risk: { nature: 'medium', recipient: 'high', acquired: 'unknown', mitigation: 'low', notes: '' },
    phiTypes: [],
    individualsNotifiedAt: '',
    coveredEntityNotifiedAt: '',
    hhsSubmittedAt: '',
    mediaNotifiedAt: '',
    leContactedAt: '',
    notes: '',
    finalized: false,
  };
}

function defaultState(): AppState {
  return {
    incident: emptyIncident(),
    entity: defaultEntity(),
    notice: defaultNotice(),
    readiness: {},
    log: [
      {
        id: uid('log'),
        at: new Date().toISOString(),
        kind: 'security',
        label: 'Beacon initialized on this device. No patient record has been uploaded.',
      },
    ],
    patients: [],
    phiProtected: false,
    roster: defaultRoster(),
    contacts: defaultContacts(),
    calls: [],
    updatedAt: new Date().toISOString(),
  };
}

type StoredCore = AppState & { patientCount?: number };

type Shape = { app: AppState; phiLocked: boolean; phiCount: number };

function bootstrap(): Shape {
  if (typeof window === 'undefined') {
    return { app: defaultState(), phiLocked: false, phiCount: 0 };
  }
  const fallback = defaultState();
  let core: StoredCore = { ...fallback } as StoredCore;
  try {
    const raw = localStorage.getItem(CORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredCore>;
      core = {
        ...fallback,
        ...parsed,
        incident: { ...fallback.incident, ...(parsed.incident || {}) },
        entity: { ...fallback.entity, ...(parsed.entity || {}) },
        notice: {
          ...fallback.notice,
          ...(parsed.notice || {}),
          risk: { ...fallback.notice.risk, ...(parsed.notice?.risk || {}) },
        },
        readiness: parsed.readiness || {},
        log: parsed.log || fallback.log,
        patients: [],
        phiProtected: Boolean(parsed.phiProtected),
        roster: { ...fallback.roster, ...(parsed.roster || {}) },
        contacts: Array.isArray(parsed.contacts) ? parsed.contacts : fallback.contacts,
        calls: Array.isArray(parsed.calls) ? parsed.calls : [],
      };
    }
  } catch {
    core = { ...fallback } as StoredCore;
  }

  let patients: Patient[] = [];
  let protectedByEnvelope = Boolean(core.phiProtected);
  let envelopeCount: number | null = null;
  let hasEnvelope = false;
  let hadPlaintext = false;
  try {
    const rawPhi = localStorage.getItem(PHI_KEY);
    if (rawPhi) {
      hasEnvelope = true;
      const parsed = JSON.parse(rawPhi) as
        | { protected: false; patients: Patient[] }
        | { protected: true; sealed: Sealed; count?: number };
      if (parsed.protected) {
        // The encrypted envelope is the source of truth. If the app was closed
        // before the core flag was flushed, we still must come up locked.
        protectedByEnvelope = true;
        envelopeCount = typeof parsed.count === 'number' ? parsed.count : null;
      } else {
        // Plaintext records from an older build are read into memory once and
        // then purged. Unencrypted patient data is never written back.
        protectedByEnvelope = false;
        patients = Array.isArray(parsed.patients) ? parsed.patients : [];
        hadPlaintext = patients.length > 0;
      }
    }
  } catch {
    patients = [];
  }
  if (hadPlaintext) {
    try {
      localStorage.removeItem(PHI_KEY);
    } catch {
      /* storage may be unavailable in private mode */
    }
  }

  const app: AppState = { ...core, patients, phiProtected: protectedByEnvelope };
  return {
    app,
    phiLocked: protectedByEnvelope || (core.phiProtected && !hasEnvelope),
    phiCount:
      envelopeCount ??
      (protectedByEnvelope ? core.patientCount ?? patients.length : patients.length),
  };
}

export type Store = {
  app: AppState;
  phiLocked: boolean;
  phiProtected: boolean;
  phiCount: number;
  toasts: Toast[];
  dismissToast: (id: string) => void;
  pushToast: (message: string, tone?: Toast['tone']) => void;
  declareIncident: (input: {
    symptoms: string[];
    detectedAt: string;
    mode: IncidentMode;
    location: string;
    severity: Incident['severity'];
  }) => void;
  updateIncident: (patch: Partial<Incident>) => void;
  newIncident: () => void;
  markContained: () => void;
  setDevice: (id: string, patch: Partial<DeviceState>) => void;
  toggleFirst: (id: string) => void;
  setContainedAt: (iso: string) => void;
  setEntity: (patch: Partial<Entity>) => void;
  setNotice: (patch: Partial<Notice>) => void;
  toggleReadiness: (id: string) => void;
  setReadinessAll: (value: boolean) => void;
  setRoster: (key: RoleKey, patch: Partial<Person>) => void;
  saveContact: (contact: ClinicContact) => void;
  removeContact: (id: string) => void;
  addCall: (input: Omit<CallEntry, 'id' | 'at'> & { at?: string }) => void;
  deleteCall: (id: string) => void;
  addLog: (kind: AuditEvent['kind'], label: string) => void;
  addPatient: (input: Partial<Patient>) => void;
  updatePatient: (id: string, patch: Partial<Patient>) => void;
  deletePatient: (id: string) => void;
  addMed: (patientId: string, med: Omit<Med, 'id'>) => void;
  deleteMed: (patientId: string, medId: string) => void;
  addVital: (patientId: string, vital: Omit<Vital, 'id'>) => void;
  deleteVital: (patientId: string, vitalId: string) => void;
  mergePatients: (incoming: Patient[]) => number;
  loadSamplePatients: () => void;
  clearPatients: () => void;
  enablePhiProtection: (pin: string) => Promise<void>;
  disablePhiProtection: () => void;
  unlockPhi: (pin: string) => Promise<void>;
  lockPhi: () => void;
  resetAll: () => void;
};

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [shape, setShape] = useState<Shape>(() => bootstrap());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const sessionRef = useRef<SessionKey | null>(null);
  const phiWriteChain = useRef<Promise<void>>(Promise.resolve());
  const toastTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const latestCore = useRef({ app: shape.app, count: shape.phiCount });

  // Keep a synchronous snapshot for page-hide flushes. The debounced write
  // below is cancelled when the page unloads, which would otherwise lose the
  // last action taken just before a reload or navigation.
  latestCore.current = { app: shape.app, count: shape.phiCount };

  const pushToast = useCallback((message: string, tone: Toast['tone'] = 'ok') => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    toastTimers.current[id] = setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
      delete toastTimers.current[id];
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    if (toastTimers.current[id]) {
      clearTimeout(toastTimers.current[id]);
      delete toastTimers.current[id];
    }
  }, []);

  const addLog = useCallback((kind: AuditEvent['kind'], label: string) => {
    setShape((prev) => {
      const entry: AuditEvent = { id: uid('log'), at: new Date().toISOString(), kind, label };
      return {
        ...prev,
        app: { ...prev.app, log: [entry, ...prev.app.log].slice(0, 600) as AuditEvent[], updatedAt: entry.at },
      };
    });
  }, []);

  /* --------------------------- persistence --------------------------- */

  const persistCore = useCallback(() => {
    try {
      const { patients: _patients, ...rest } = latestCore.current.app;
      void _patients;
      localStorage.setItem(
        CORE_KEY,
        JSON.stringify({ ...rest, patientCount: latestCore.current.count }),
      );
    } catch {
      /* storage full or blocked — the app still works in memory */
    }
  }, []);

  useEffect(() => {
    const handle = setTimeout(persistCore, 180);
    return () => clearTimeout(handle);
  }, [shape.app, shape.phiCount, persistCore]);

  useEffect(() => {
    const onHide = () => persistCore();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') persistCore();
    };
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisibility);
      persistCore();
    };
  }, [persistCore]);

  useEffect(() => {
    const protectedNow = shape.app.phiProtected;
    if (protectedNow && !sessionRef.current) return;
    const patients = shape.app.patients;
    const handle = setTimeout(() => {
      const write = async () => {
        try {
          if (protectedNow) {
            const session = sessionRef.current;
            if (!session) return;
            const sealed = await sealWithSession(patients, session);
            localStorage.setItem(
              PHI_KEY,
              JSON.stringify({
                protected: true,
                sealed,
                count: patients.length,
                at: new Date().toISOString(),
              }),
            );
          } else {
            // No passphrase, no disk copy. Unencrypted records live in memory
            // for this tab and are cleared on reload.
            localStorage.removeItem(PHI_KEY);
          }
        } catch {
          /* keep the in-memory record even if storage is unavailable */
        }
      };
      phiWriteChain.current = phiWriteChain.current.then(write);
    }, 260);
    return () => clearTimeout(handle);
  }, [shape.app.patients, shape.app.phiProtected]);

  const lockPhi = useCallback(() => {
    if (!shape.app.phiProtected) return;
    sessionRef.current = null;
    setShape((prev) => {
      if (prev.phiLocked) return prev;
      return {
        ...prev,
        phiLocked: true,
        app: {
          ...prev.app,
          patients: [],
          log: [
            {
              id: uid('log'),
              at: new Date().toISOString(),
              kind: 'security',
              label: 'Patient log auto-locked. Decryption key cleared from memory.',
            },
            ...prev.app.log,
          ].slice(0, 600) as AuditEvent[],
        },
      };
    });
  }, [shape.app.phiProtected]);

  // Auto-lock the continuity log after 10 minutes without interaction.
  useEffect(() => {
    if (!shape.app.phiProtected || shape.phiLocked) return;
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(lockPhi, AUTO_LOCK_MS);
    };
    const events: Array<keyof DocumentEventMap> = ['pointerdown', 'keydown', 'touchstart'];
    events.forEach((event) => document.addEventListener(event, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((event) => document.removeEventListener(event, reset));
    };
  }, [shape.app.phiProtected, shape.phiLocked, lockPhi]);

  /* ---------------------------- actions ------------------------------ */

  const declareIncident = useCallback<Store['declareIncident']>((input) => {
    const at = new Date().toISOString();
    setShape((prev) => {
      const incident: Incident = {
        ...prev.app.incident,
        status: 'active',
        mode: input.mode,
        declaredAt: at,
        detectedAt: input.detectedAt,
        symptoms: input.symptoms,
        severity: input.severity,
        location: input.location,
      };
      return {
        ...prev,
        app: {
          ...prev.app,
          incident,
          notice: { ...prev.app.notice, discoveredAt: input.detectedAt },
          log: [
            {
              id: uid('log'),
              at,
              kind: 'incident',
              label: `${input.mode === 'drill' ? 'Drill incident' : 'Incident'} declared. ${input.symptoms.length} symptom${input.symptoms.length === 1 ? '' : 's'} reported.`,
            },
            ...prev.app.log,
          ].slice(0, 600) as AuditEvent[],
        },
      };
    });
  }, []);

  const updateIncident = useCallback<Store['updateIncident']>((patch) => {
    setShape((prev) => ({
      ...prev,
      app: { ...prev.app, incident: { ...prev.app.incident, ...patch }, updatedAt: new Date().toISOString() },
    }));
  }, []);

  const newIncident = useCallback(() => {
    const at = new Date().toISOString();
    setShape((prev) => ({
      ...prev,
      app: {
        ...prev.app,
        incident: emptyIncident(),
        notice: defaultNotice(),
        calls: [],
        log: [
          { id: uid('log'), at, kind: 'incident', label: 'Incident closed out. A new blank incident is ready.' },
          ...prev.app.log,
        ].slice(0, 600) as AuditEvent[],
      },
    }));
    pushToast('Incident reset. Readiness and patient log kept.', 'ok');
  }, [pushToast]);

  const markContained = useCallback(() => {
    const at = new Date().toISOString();
    setShape((prev) => ({
      ...prev,
      app: {
        ...prev.app,
        incident: { ...prev.app.incident, status: 'contained', containedAt: at, severity: prev.app.incident.severity },
        log: [
          { id: uid('log'), at, kind: 'contain', label: 'Containment declared. Network isolation recorded.' },
          ...prev.app.log,
        ].slice(0, 600) as AuditEvent[],
      },
    }));
    pushToast('Containment recorded. Keep the isolation in place.', 'ok');
  }, [pushToast]);

  const setDevice = useCallback<Store['setDevice']>((id, patch) => {
    const at = new Date().toISOString();
    setShape((prev) => {
      const current = prev.app.incident.devices[id] || { status: 'untouched' };
      const next: DeviceState = {
        ...current,
        ...patch,
        at: patch.status && patch.status !== 'untouched' ? at : current.at,
      };
      const device = DEVICES.find((d) => d.id === id);
      const statusChanged = Boolean(patch.status && patch.status !== current.status);
      const label =
        patch.status === 'isolated'
          ? `Isolated: ${device?.name || id}`
          : patch.status === 'na'
            ? `Not present: ${device?.name || id}`
            : patch.status === 'help'
              ? `Help requested: ${device?.name || id}`
              : `Updated: ${device?.name || id}`;
      return {
        ...prev,
        app: {
          ...prev.app,
          incident: {
            ...prev.app.incident,
            devices: { ...prev.app.incident.devices, [id]: next },
          },
          log: statusChanged
            ? [{ id: uid('log'), at, kind: 'contain', label }, ...prev.app.log].slice(0, 600) as AuditEvent[]
            : prev.app.log,
        },
      };
    });
  }, []);

  const toggleFirst = useCallback<Store['toggleFirst']>((id) => {
    setShape((prev) => {
      const done = !prev.app.incident.first[id];
      const stepTitles: Record<string, string> = {
        freeze: 'Froze the affected device',
        'cut-cord': 'Cut the affected machine off the network',
        backups: 'Protected the backups',
        page: 'Paged the response team',
        network: 'Disconnected the clinic from the internet',
        paper: 'Started the paper record',
        report: 'Reported to authorities',
        evidence: 'Started the evidence log',
      };
      return {
        ...prev,
        app: {
          ...prev.app,
          incident: { ...prev.app.incident, first: { ...prev.app.incident.first, [id]: done } },
          log: done
            ? [
                {
                  id: uid('log'),
                  at: new Date().toISOString(),
                  kind: 'incident',
                  label: stepTitles[id] || `Completed step ${id}`,
                },
                ...prev.app.log,
              ].slice(0, 600) as AuditEvent[]
            : prev.app.log,
        },
      };
    });
  }, []);

  const setContainedAt = useCallback<Store['setContainedAt']>((iso) => {
    setShape((prev) => ({ ...prev, app: { ...prev.app, incident: { ...prev.app.incident, containedAt: iso } } }));
  }, []);

  const setEntity = useCallback<Store['setEntity']>((patch) => {
    setShape((prev) => ({ ...prev, app: { ...prev.app, entity: { ...prev.app.entity, ...patch } } }));
  }, []);

  const setNotice = useCallback<Store['setNotice']>((patch) => {
    setShape((prev) => ({
      ...prev,
      app: {
        ...prev.app,
        notice: { ...prev.app.notice, ...patch, risk: { ...prev.app.notice.risk, ...(patch.risk || {}) } },
      },
    }));
  }, []);

  const toggleReadiness = useCallback<Store['toggleReadiness']>((id) => {
    setShape((prev) => {
      const value = !prev.app.readiness[id];
      return {
        ...prev,
        app: {
          ...prev.app,
          readiness: { ...prev.app.readiness, [id]: value },
          log: value
            ? [
                {
                  id: uid('log'),
                  at: new Date().toISOString(),
                  kind: 'readiness',
                  label: `Readiness control met: ${id}`,
                },
                ...prev.app.log,
              ].slice(0, 600) as AuditEvent[]
            : prev.app.log,
        },
      };
    });
  }, []);

  const setReadinessAll = useCallback<Store['setReadinessAll']>((value) => {
    setShape((prev) => {
      const next: Record<string, boolean> = {};
      if (value) for (const item of READINESS) next[item.id] = true;
      return { ...prev, app: { ...prev.app, readiness: next } };
    });
    pushToast(value ? 'All readiness controls marked met.' : 'Readiness assessment reset.', value ? 'ok' : 'warn');
  }, [pushToast]);

  const setRoster = useCallback<Store['setRoster']>((key, patch) => {
    setShape((prev) => ({
      ...prev,
      app: {
        ...prev.app,
        roster: { ...prev.app.roster, [key]: { ...prev.app.roster[key], ...patch } },
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const saveContact = useCallback<Store['saveContact']>((contact) => {
    const at = new Date().toISOString();
    setShape((prev) => {
      const exists = prev.app.contacts.some((entry) => entry.id === contact.id);
      const contacts = exists
        ? prev.app.contacts.map((entry) => (entry.id === contact.id ? contact : entry))
        : [...prev.app.contacts, contact];
      return {
        ...prev,
        app: {
          ...prev.app,
          contacts,
          log: exists
            ? prev.app.log
            : [
                {
                  id: uid('log'),
                  at,
                  kind: 'incident',
                  label: `Call tree contact added: ${contact.name}.`,
                },
                ...prev.app.log,
              ].slice(0, 600) as AuditEvent[],
        },
      };
    });
  }, []);

  const removeContact = useCallback<Store['removeContact']>((id) => {
    const at = new Date().toISOString();
    setShape((prev) => {
      const contact = prev.app.contacts.find((entry) => entry.id === id);
      return {
        ...prev,
        app: {
          ...prev.app,
          contacts: prev.app.contacts.filter((entry) => entry.id !== id),
          log: contact
            ? [
                {
                  id: uid('log'),
                  at,
                  kind: 'incident',
                  label: `Call tree contact removed: ${contact.name}.`,
                },
                ...prev.app.log,
              ].slice(0, 600) as AuditEvent[]
            : prev.app.log,
        },
      };
    });
  }, []);

  const addCall = useCallback<Store['addCall']>((input) => {
    const at = input.at || new Date().toISOString();
    const entry: CallEntry = { ...input, at, id: uid('call') };
    const outcome =
      input.outcome === 'reached'
        ? 'reached'
        : input.outcome === 'left-message'
          ? 'left a message'
          : input.outcome === 'no-answer'
            ? 'no answer'
            : input.outcome === 'wrong-number'
              ? 'wrong number'
              : 'in progress';
    setShape((prev) => ({
      ...prev,
      app: {
        ...prev.app,
        calls: [entry, ...prev.app.calls],
        log: [
          {
            id: uid('log'),
            at,
            kind: 'incident',
            label: `Call ${input.direction === 'out' ? 'to' : 'from'} ${input.contactName}: ${outcome}.`,
          },
          ...prev.app.log,
        ].slice(0, 600) as AuditEvent[],
      },
    }));
  }, []);

  const deleteCall = useCallback<Store['deleteCall']>((id) => {
    const at = new Date().toISOString();
    setShape((prev) => ({
      ...prev,
      app: {
        ...prev.app,
        calls: prev.app.calls.filter((entry) => entry.id !== id),
        log: [
          {
            id: uid('log'),
            at,
            kind: 'incident',
            label: 'A call log entry was deleted by the operator.',
          },
          ...prev.app.log,
        ].slice(0, 600) as AuditEvent[],
      },
    }));
  }, []);

  const addPatient = useCallback<Store['addPatient']>((input) => {
    const at = new Date().toISOString();
    const patient: Patient = {
      id: uid('pat'),
      createdAt: at,
      name: input.name?.trim() || 'Unidentified patient',
      dob: input.dob || '',
      mrn: input.mrn || '',
      arriveAt: input.arriveAt || at,
      complaint: input.complaint || '',
      esi: (input.esi as Patient['esi']) || 4,
      allergies: input.allergies || 'Not asked',
      clinician: input.clinician || '',
      room: input.room || '',
      notes: input.notes || '',
      status: input.status || 'waiting',
      meds: [],
      vitals: [],
    };
    setShape((prev) => {
      const patients = [patient, ...prev.app.patients];
      return {
        ...prev,
        phiCount: patients.length,
        app: {
          ...prev.app,
          patients,
          log: [
            { id: uid('log'), at, kind: 'care', label: 'Downtime patient added. Clinical details stay in the patient log.' },
            ...prev.app.log,
          ].slice(0, 600) as AuditEvent[],
        },
      };
    });
  }, []);

  const updatePatient = useCallback<Store['updatePatient']>((id, patch) => {
    setShape((prev) => ({
      ...prev,
      app: {
        ...prev.app,
        patients: prev.app.patients.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      },
    }));
  }, []);

  const deletePatient = useCallback<Store['deletePatient']>((id) => {
    setShape((prev) => {
      const patients = prev.app.patients.filter((p) => p.id !== id);
      return {
        ...prev,
        phiCount: patients.length,
        app: {
          ...prev.app,
          patients,
          log: [
            {
              id: uid('log'),
              at: new Date().toISOString(),
              kind: 'care',
              label: 'A downtime patient record was deleted by the operator.',
            },
            ...prev.app.log,
          ].slice(0, 600) as AuditEvent[],
        },
      };
    });
  }, []);

  const addMed = useCallback<Store['addMed']>((patientId, med) => {
    setShape((prev) => ({
      ...prev,
      app: {
        ...prev.app,
        patients: prev.app.patients.map((p) =>
          p.id === patientId ? { ...p, meds: [{ ...med, id: uid('med') }, ...p.meds] } : p,
        ),
        log: [
          {
            id: uid('log'),
            at: new Date().toISOString(),
            kind: 'care',
            label: 'Medication dose recorded on the paper MAR. Clinical details stay in the patient log.',
          },
          ...prev.app.log,
        ].slice(0, 600) as AuditEvent[],
      },
    }));
  }, []);

  const deleteMed = useCallback<Store['deleteMed']>((patientId, medId) => {
    setShape((prev) => ({
      ...prev,
      app: {
        ...prev.app,
        patients: prev.app.patients.map((p) =>
          p.id === patientId ? { ...p, meds: p.meds.filter((m) => m.id !== medId) } : p,
        ),
      },
    }));
  }, []);

  const addVital = useCallback<Store['addVital']>((patientId, vital) => {
    setShape((prev) => ({
      ...prev,
      app: {
        ...prev.app,
        patients: prev.app.patients.map((p) =>
          p.id === patientId ? { ...p, vitals: [{ ...vital, id: uid('vit') }, ...p.vitals] } : p,
        ),
      },
    }));
  }, []);

  const deleteVital = useCallback<Store['deleteVital']>((patientId, vitalId) => {
    setShape((prev) => ({
      ...prev,
      app: {
        ...prev.app,
        patients: prev.app.patients.map((p) =>
          p.id === patientId ? { ...p, vitals: p.vitals.filter((v) => v.id !== vitalId) } : p,
        ),
      },
    }));
  }, []);

  const mergePatients = useCallback<Store['mergePatients']>((incoming) => {
    let added = 0;
    setShape((prev) => {
      const existing = new Set(prev.app.patients.map((p) => p.id));
      const fresh = incoming.filter((p) => p && p.id && !existing.has(p.id));
      added = fresh.length;
      const patients = [...fresh, ...prev.app.patients];
      return {
        ...prev,
        phiCount: patients.length,
        app: {
          ...prev.app,
          patients,
          log: [
            {
              id: uid('log'),
              at: new Date().toISOString(),
              kind: 'care',
              label: `Air-gap relay received ${fresh.length} patient record${fresh.length === 1 ? '' : 's'}.`,
            },
            ...prev.app.log,
          ].slice(0, 600) as AuditEvent[],
        },
      };
    });
    return added;
  }, []);

  const loadSamplePatients = useCallback(() => {
    const now = Date.now();
    const patients: Patient[] = SAMPLE_PATIENTS.map((sample, index) => ({
      id: uid('demo'),
      createdAt: new Date(now - (180 - index * 26) * 60_000).toISOString(),
      name: sample.name,
      dob: sample.dob,
      mrn: sample.mrn,
      arriveAt: new Date(now - (168 - index * 32) * 60_000).toISOString(),
      complaint: sample.complaint,
      esi: sample.esi,
      allergies: sample.allergies,
      clinician: sample.clinician,
      room: sample.room,
      notes: sample.notes,
      status: sample.status,
      meds: sample.meds.map((med, medIndex) => ({
        ...med,
        id: uid('demo-med'),
        at: new Date(now - (120 - medIndex * 15) * 60_000).toISOString(),
      })),
      vitals: sample.vitals.map((vital, vitalIndex) => ({
        ...vital,
        id: uid('demo-vit'),
        at: new Date(now - (100 - vitalIndex * 20) * 60_000).toISOString(),
      })),
    }));
    setShape((prev) => ({
      ...prev,
      phiCount: patients.length,
      app: {
        ...prev.app,
        patients,
        log: [
          {
            id: uid('log'),
            at: new Date().toISOString(),
            kind: 'care',
            label: 'Demo shift loaded (fictional patients) for training and evaluation.',
          },
          ...prev.app.log,
        ].slice(0, 600) as AuditEvent[],
      },
    }));
    pushToast('Demo shift loaded — all three patients are fictional.', 'ok');
  }, [pushToast]);

  const clearPatients = useCallback(() => {
    setShape((prev) => ({
      ...prev,
      phiCount: 0,
      app: {
        ...prev.app,
        patients: [],
        log: [
          {
            id: uid('log'),
            at: new Date().toISOString(),
            kind: 'security',
            label: 'All downtime patient records were deleted by the operator.',
          },
          ...prev.app.log,
        ].slice(0, 600) as AuditEvent[],
      },
    }));
    pushToast('Patient log cleared.', 'warn');
  }, [pushToast]);

  const enablePhiProtection = useCallback<Store['enablePhiProtection']>(async (pin) => {
    if (pin.length < 6) throw new Error('Use at least 6 characters.');
    const session = await createSessionKey(pin);
    const sealed = await sealWithSession(shape.app.patients, session);
    localStorage.setItem(
      PHI_KEY,
      JSON.stringify({
        protected: true,
        sealed,
        count: shape.app.patients.length,
        at: new Date().toISOString(),
      }),
    );
    sessionRef.current = session;
    setShape((prev) => ({
      ...prev,
      phiLocked: false,
      app: {
        ...prev.app,
        phiProtected: true,
        log: [
          {
            id: uid('log'),
            at: new Date().toISOString(),
            kind: 'security',
            label: 'Patient log encrypted at rest with AES-256-GCM (PBKDF2 key derivation).',
          },
          ...prev.app.log,
        ].slice(0, 600) as AuditEvent[],
      },
    }));
    pushToast('Patient data is now encrypted on this device.', 'ok');
  }, [shape.app.patients, pushToast]);

  const disablePhiProtection = useCallback(() => {
    sessionRef.current = null;
    setShape((prev) => ({
      ...prev,
      app: {
        ...prev.app,
        phiProtected: false,
        log: [
          {
            id: uid('log'),
            at: new Date().toISOString(),
            kind: 'security',
                          label: 'Patient log protection disabled. The encrypted copy was removed; records stay in memory only.',
          },
          ...prev.app.log,
        ].slice(0, 600) as AuditEvent[],
      },
    }));
    pushToast('Encryption disabled — records stay in memory only and clear on reload.', 'warn');
  }, [pushToast]);

  const unlockPhi = useCallback<Store['unlockPhi']>(async (pin) => {
    const raw = localStorage.getItem(PHI_KEY);
    if (!raw) throw new Error('No encrypted patient log exists on this device.');
    const parsed = JSON.parse(raw) as { protected: true; sealed: Sealed };
    if (!parsed.protected || !isSealed(parsed.sealed)) {
      throw new Error('The patient log is not encrypted.');
    }
    try {
      const { data, session } = await openSealWithSession<Patient[]>(parsed.sealed, pin);
      sessionRef.current = session;
      setShape((prev) => ({
        ...prev,
        phiLocked: false,
        phiCount: data.length,
        app: {
          ...prev.app,
          patients: data,
          log: [
            {
              id: uid('log'),
              at: new Date().toISOString(),
              kind: 'security',
              label: 'Patient log unlocked for this session.',
            },
            ...prev.app.log,
          ].slice(0, 600) as AuditEvent[],
        },
      }));
    } catch {
      throw new Error('That passphrase did not unlock the patient log.');
    }
  }, []);

  const resetAll = useCallback(() => {
    sessionRef.current = null;
    localStorage.removeItem(CORE_KEY);
    localStorage.removeItem(PHI_KEY);
    setShape(bootstrap());
    pushToast('All local Beacon data erased from this device.', 'warn');
  }, [pushToast]);

  const value = useMemo<Store>(
    () => ({
      app: shape.app,
      phiLocked: shape.phiLocked,
      phiProtected: shape.app.phiProtected,
      phiCount: shape.phiCount,
      toasts,
      dismissToast,
      pushToast,
      declareIncident,
      updateIncident,
      newIncident,
      markContained,
      setDevice,
      toggleFirst,
      setContainedAt,
      setEntity,
      setNotice,
      toggleReadiness,
      setReadinessAll,
      setRoster,
      saveContact,
      removeContact,
      addCall,
      deleteCall,
      addLog,
      addPatient,
      updatePatient,
      deletePatient,
      addMed,
      deleteMed,
      addVital,
      deleteVital,
      mergePatients,
      loadSamplePatients,
      clearPatients,
      enablePhiProtection,
      disablePhiProtection,
      unlockPhi,
      lockPhi,
      resetAll,
    }),
    [
      shape,
      toasts,
      dismissToast,
      pushToast,
      declareIncident,
      updateIncident,
      newIncident,
      markContained,
      setDevice,
      toggleFirst,
      setContainedAt,
      setEntity,
      setNotice,
      toggleReadiness,
      setReadinessAll,
      setRoster,
      saveContact,
      removeContact,
      addCall,
      deleteCall,
      addLog,
      addPatient,
      updatePatient,
      deletePatient,
      addMed,
      deleteMed,
      addVital,
      deleteVital,
      mergePatients,
      loadSamplePatients,
      clearPatients,
      enablePhiProtection,
      disablePhiProtection,
      unlockPhi,
      lockPhi,
      resetAll,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}
