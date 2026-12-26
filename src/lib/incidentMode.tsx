/* eslint-disable react-refresh/only-export-components */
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
import { useStore } from './store';

const HIDDEN_KEY = 'beacon.incidentmode.v1';

type IncidentModeValue = {
  /** True while the focused incident flow replaces the peacetime tabs. */
  active: boolean;
  /** True while an incident or drill is running (the existing app state). */
  live: boolean;
  /** True when an incident is running but the user chose the full dashboard. */
  paused: boolean;
  /** Set when the user asks to open the Start Incident dialog. */
  startRequested: boolean;
  requestStart: () => void;
  consumeStart: () => void;
  exitToDashboard: () => void;
  resumeIncidentMode: () => void;
};

const IncidentModeContext = createContext<IncidentModeValue>({
  active: false,
  live: false,
  paused: false,
  startRequested: false,
  requestStart: () => undefined,
  consumeStart: () => undefined,
  exitToDashboard: () => undefined,
  resumeIncidentMode: () => undefined,
});

function readHidden(): boolean {
  try {
    return window.sessionStorage.getItem(HIDDEN_KEY) === 'dashboard';
  } catch {
    return false;
  }
}

function writeHidden(hidden: boolean): void {
  try {
    if (hidden) window.sessionStorage.setItem(HIDDEN_KEY, 'dashboard');
    else window.sessionStorage.removeItem(HIDDEN_KEY);
  } catch {
    /* storage may be unavailable in private mode */
  }
}

/**
 * UI-only Incident Mode. It never changes saved incident data: it reads the
 * existing incident status and decides whether the peacetime tabs or the
 * guided response flow are shown.
 */
export function IncidentModeProvider({ children }: { children: ReactNode }) {
  const { app } = useStore();
  const live = ['active', 'contained', 'recovering'].includes(app.incident.status);
  const [hidden, setHidden] = useState<boolean>(() =>
    typeof window === 'undefined' ? false : readHidden(),
  );
  const [startRequested, setStartRequested] = useState(false);
  const wasLive = useRef(live);

  // Starting or ending an incident always resets the view: live opens the
  // focused flow, peacetime returns the full dashboard.
  useEffect(() => {
    if (live !== wasLive.current) {
      wasLive.current = live;
      writeHidden(false);
      setHidden(false);
    }
  }, [live]);

  const requestStart = useCallback(() => setStartRequested(true), []);
  const consumeStart = useCallback(() => setStartRequested(false), []);
  const exitToDashboard = useCallback(() => {
    writeHidden(true);
    setHidden(true);
  }, []);
  const resumeIncidentMode = useCallback(() => {
    writeHidden(false);
    setHidden(false);
  }, []);

  const value = useMemo<IncidentModeValue>(
    () => ({
      active: live && !hidden,
      live,
      paused: live && hidden,
      startRequested,
      requestStart,
      consumeStart,
      exitToDashboard,
      resumeIncidentMode,
    }),
    [live, hidden, startRequested, requestStart, consumeStart, exitToDashboard, resumeIncidentMode],
  );

  return <IncidentModeContext.Provider value={value}>{children}</IncidentModeContext.Provider>;
}

export function useIncidentMode(): IncidentModeValue {
  return useContext(IncidentModeContext);
}
