import { useCallback, useEffect, useRef, useState } from 'react';

export type ClinicSystemStatus = 'connected' | 'disconnected' | 'degraded';

export type ClinicSystem = {
  id: string;
  name: string;
  category: string;
  provider: string;
  detail: string;
  metrics: string[];
  status: ClinicSystemStatus;
  mode: 'demo' | 'live';
  lastSync: string | null;
  credentialFingerprint: string | null;
};

export type ClinicFeedItem = {
  id: string;
  at: string;
  level: 'info' | 'success' | 'warn' | 'danger';
  system: string;
  message: string;
  detail: string;
};

export type ClinicAction = {
  id: string;
  at: string;
  system: string;
  action: string;
  target: string;
  detail: string;
  result: 'done' | 'skipped' | 'failed';
  reversible: boolean;
  safety: boolean;
  mode: 'demo' | 'live';
};

export type ClinicFinding = {
  id: string;
  at: string;
  system: string;
  severity: 'medium' | 'high' | 'critical';
  label: string;
  detail: string;
};

export type ClinicIncident = {
  id: string;
  status: 'running' | 'contained' | 'aborted' | 'failed';
  trigger: string;
  severity: string;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
  findings: ClinicFinding[];
  actions: ClinicAction[];
  metrics: Record<string, number>;
  summary: string;
  runMode: 'demo' | 'live';
  safeguards: Array<{ label: string; detail: string }>;
};

export type DefenseRingState = 'holding' | 'pressured' | 'breached' | 'sealed';

export type DefenseRing = {
  id: string;
  name: string;
  detail: string;
  state: DefenseRingState;
  blocked: number;
  lastAction: string;
  lastAt: string | null;
};

export type DefenseAction = {
  id: string;
  at: string;
  ring: string;
  ringName: string;
  action: string;
  detail: string;
  result: 'blocked' | 'held' | 'sealed' | 'restored' | 'breached';
};

export type SanctuaryStep = {
  id: string;
  label: string;
  status: 'pending' | 'active' | 'done';
};

export type DefenseRun = {
  id: string;
  kind: 'assault' | 'bypass';
  status: 'running' | 'repelled' | 'restored' | 'failed' | 'aborted';
  startedAt: string;
  finishedAt: string | null;
  rtoSeconds: number | null;
  rpoMinutes: number;
  actions: DefenseAction[];
  metrics: Record<string, number>;
  summary: string;
  steps: SanctuaryStep[];
};

export type DefenseState = {
  shield: 'raised' | 'lowered';
  posture: 'watch' | 'engaged' | 'breached' | 'sanctuary' | 'restored';
  rings: DefenseRing[];
  stats: {
    blocked: number;
    wavesRepelled: number;
    restores: number;
    lastAttackAt: string | null;
    lastRestoreAt: string | null;
  };
  sanctuary: {
    status: 'ready' | 'sealed' | 'restoring' | 'verified';
    restorePoint: string;
    restorePointAt: string;
    verifiedAt: string | null;
    rtoSeconds: number | null;
    rpoMinutes: number;
    coverage: string[];
  };
  run: DefenseRun | null;
};

export type ClinicState = {
  version: number;
  clinic: {
    id: string;
    name: string;
    mode: 'demo' | 'live';
    connected: boolean;
    connectedAt: string | null;
    gateway: {
      status: 'online' | 'offline';
      host: string;
      version: string;
      lastSeen: string | null;
    };
    vault: { sealed: number; keySource: 'env' | 'local' };
  };
  systems: ClinicSystem[];
  autopilot: {
    armed: boolean;
    armedAt: string | null;
    armedBy: string | null;
    running: boolean;
    lastRun: string | null;
  };
  incident: ClinicIncident | null;
  defense: DefenseState;
  feed: ClinicFeedItem[];
  serverTime: string;
};

export type ConnectorAuthState = 'checking' | 'locked' | 'open';

class ClinicRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers: {
      'content-type': 'application/json',
      ...(init?.headers || {}),
    },
    cache: 'no-store',
  });
  const payload = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) {
    throw new ClinicRequestError(
      payload?.error || `Clinic link returned ${response.status}.`,
      response.status,
    );
  }
  return payload as T;
}

export function useClinic() {
  const [state, setState] = useState<ClinicState | null>(null);
  const [auth, setAuth] = useState<ConnectorAuthState>('checking');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await request<ClinicState>('/api/clinic');
      if (!mounted.current) return;
      setState(next);
      setError(null);
    } catch (cause) {
      if (!mounted.current) return;
      if (cause instanceof ClinicRequestError && cause.status === 401) {
        setAuth('locked');
        setState(null);
        setError(null);
        return;
      }
      setError(
        cause instanceof Error
          ? cause.message
          : 'The clinic connector is not reachable. Start it with npm run dev.',
      );
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  const checkSession = useCallback(async () => {
    try {
      const session = await request<{ authenticated: boolean }>('/api/auth/session');
      if (!mounted.current) return;
      if (session.authenticated) {
        setAuth('open');
        setLoading(true);
      } else {
        setAuth('locked');
        setLoading(false);
      }
    } catch (cause) {
      if (!mounted.current) return;
      // A missing connector is not a locked connector. Let the pages show the
      // offline notice so the rest of the console keeps working.
      setAuth('open');
      setState(null);
      setLoading(false);
      setError(
        cause instanceof Error
          ? cause.message
          : 'The clinic connector is not reachable. Start it with npm run dev.',
      );
    }
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  const active = Boolean(state?.autopilot.running || state?.defense?.run?.status === 'running');

  useEffect(() => {
    if (auth !== 'open') return undefined;
    void load();
    const interval = window.setInterval(() => void load(), active ? 600 : 4000);
    return () => window.clearInterval(interval);
  }, [auth, load, active]);

  const login = useCallback(async (passcode: string) => {
    setPending('login');
    setError(null);
    try {
      await request<{ authenticated: boolean }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      if (!mounted.current) return;
      setAuth('open');
      setState(null);
      setLoading(true);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not unlock the connector.';
      if (mounted.current) setError(message);
      throw cause;
    } finally {
      if (mounted.current) setPending(null);
    }
  }, []);

  const logout = useCallback(async () => {
    setPending('logout');
    try {
      await request<{ authenticated: boolean }>('/api/auth/logout', {
        method: 'POST',
        body: '{}',
      });
    } catch {
      /* the connector may already have dropped the session */
    } finally {
      if (mounted.current) {
        setAuth('locked');
        setState(null);
        setError(null);
        setPending(null);
        setLoading(false);
      }
    }
  }, []);

  const mutate = useCallback(
    async (key: string, path: string, body?: Record<string, unknown>) => {
      setPending(key);
      setError(null);
      try {
        const next = await request<ClinicState>(path, {
          method: 'POST',
          body: JSON.stringify(body || {}),
        });
        if (mounted.current) setState(next);
        return next;
      } catch (cause) {
        if (mounted.current) {
          if (cause instanceof ClinicRequestError && cause.status === 401) {
            setAuth('locked');
            setState(null);
            setError('Clinic session expired. Enter the passcode again.');
          } else {
            const message = cause instanceof Error ? cause.message : 'The clinic link rejected that action.';
            setError(message);
          }
        }
        throw cause;
      } finally {
        if (mounted.current) setPending(null);
      }
    },
    [],
  );

  return {
    state,
    auth,
    loading,
    error,
    pending,
    refresh: load,
    login,
    logout,
    connect: () => mutate('connect', '/api/clinic/connect-demo'),
    disconnect: () => mutate('disconnect', '/api/clinic/disconnect'),
    arm: (operator: string) =>
      mutate('arm', '/api/autopilot/arm', { confirm: 'ARM', operator }),
    disarm: () => mutate('disarm', '/api/autopilot/disarm', { reason: 'Disarmed from the clinic link.' }),
    simulate: () => mutate('simulate', '/api/incident/simulate'),
    reset: () => mutate('reset', '/api/incident/reset'),
    setShield: (raised: boolean) => mutate('shield', '/api/defense/shield', { raised }),
    defenseDrill: (mode: 'assault' | 'bypass') =>
      mutate('defense', '/api/defense/drill', { mode }),
    stopDefense: () => mutate('stop-defense', '/api/defense/stop'),
  };
}
