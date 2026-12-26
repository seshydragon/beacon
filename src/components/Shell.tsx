import { useEffect, useState, type ReactNode } from 'react';
import {
  Cable,
  ChevronLeft,
  ClipboardList,
  DoorOpen,
  FileText,
  Lock,
  PhoneCall,
  RotateCcw,
  Shield,
  ShieldCheck,
  Siren,
  Wifi,
  WifiOff,
  WifiOff as IsolateIcon,
} from 'lucide-react';
import type { RouteName } from '../lib/types';
import { Brand } from './Brand';
import { Button, Pill, useNow } from './ui';
import { useStore } from '../lib/store';
import { clockFromMs, elapsedMs, formatDate } from '../lib/utils';
import { deviceStats, notificationSnapshot } from '../lib/derive';
import { missingRoleKeys } from '../lib/people';
import { LangToggle } from './LangToggle';
import { useIncidentMode } from '../lib/incidentMode';
import { INCIDENT_FLOW, IncidentFlowBar } from './IncidentFlow';

type NavGroup = 'respond' | 'prepare';

const NAV: Array<{
  route: RouteName;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  group: NavGroup;
}> = [
  { route: 'command', label: 'Command', icon: Siren, group: 'respond' },
  { route: 'isolate', label: 'Isolate', icon: IsolateIcon, group: 'respond' },
  { route: 'continuity', label: 'Continuity', icon: ClipboardList, group: 'respond' },
  { route: 'notify', label: 'Notify', icon: FileText, group: 'respond' },
  { route: 'recover', label: 'Recover', icon: RotateCcw, group: 'respond' },
  { route: 'people', label: 'People', icon: PhoneCall, group: 'respond' },
  { route: 'readiness', label: 'Readiness', icon: ShieldCheck, group: 'prepare' },
  { route: 'defense', label: 'Defense', icon: Shield, group: 'prepare' },
  { route: 'clinic', label: 'Clinic', icon: Cable, group: 'prepare' },
];

const NAV_GROUP_LABELS: Record<NavGroup, string> = {
  respond: 'Respond',
  prepare: 'Prepare',
};

function useOnline() {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return online;
}

export function Shell({
  route,
  navigate,
  children,
}: {
  route: RouteName;
  navigate: (route: RouteName, opts?: { hash?: string }) => void;
  children: ReactNode;
}) {
  const { app, phiProtected, phiLocked, lockPhi, pushToast } = useStore();
  const mode = useIncidentMode();
  const now = useNow(1000);
  const online = useOnline();
  const incident = app.incident;
  const live = mode.live;
  const start = incident.detectedAt || incident.declaredAt;
  const elapsed = clockFromMs(elapsedMs(start, now));
  const devices = deviceStats(incident);
  const notify = notificationSnapshot(app);
  const flowStep = INCIDENT_FLOW.find((step) => step.route === route);
  const navItem = NAV.find((item) => item.route === route);
  const label = mode.active && flowStep ? flowStep.title : navItem?.label || (route === 'drill' ? 'Drill' : 'Console');
  const flowIndex = INCIDENT_FLOW.findIndex((step) => step.route === route);

  const dotFor = (target: RouteName) => {
    if (target === 'command' && live) return <span className={incident.status === 'active' ? 'nav-dot danger' : 'nav-dot warn'} />;
    if (target === 'isolate' && devices.help > 0) return <span className="nav-dot warn" />;
    if (target === 'notify') {
      if (notify.overdue) return <span className="nav-dot danger" />;
      if (notify.next && notify.next.days !== null && notify.next.days <= 14) return <span className="nav-dot warn" />;
    }
    if (target === 'people' && missingRoleKeys(app.roster).length > 0) {
      return <span className="nav-dot warn" />;
    }
    return null;
  };

  return (
    <div className={mode.active ? 'shell incident-mode' : 'shell'}>
      <aside className="rail">
        <Brand onClick={() => navigate('landing')} />

        <div className={live ? 'rail-status active' : 'rail-status'}>
          <div className="status-top">
            <span>{live ? 'Incident elapsed' : 'Incident status'}</span>
            {live ? (
              <Pill tone={incident.mode === 'drill' ? 'info' : 'danger'} dot pulse>
                {incident.mode === 'drill' ? 'Drill' : incident.status === 'active' ? 'Live' : incident.status}
              </Pill>
            ) : (
              <span className="led" style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--mint)' }} />
            )}
          </div>
          {live ? (
            <>
              <div className="status-clock">{elapsed}</div>
              <div className="tiny dim" style={{ marginTop: 2 }}>
                since {formatDate(start)}
              </div>
            </>
          ) : (
            <>
              <div className="status-clock" style={{ fontSize: 14 }}>
                {incident.status === 'closed' ? 'Incident closed' : 'No active incident'}
              </div>
              <div className="tiny dim" style={{ marginTop: 2 }}>
                Console ready · offline
              </div>
            </>
          )}
        </div>

        {mode.active ? (
          <nav className="flow-nav" aria-label="Incident steps">
            <div className="flow-nav-head">
              <span className="flow-nav-kicker">Incident Mode</span>
              <span className="flow-nav-count">
                {flowIndex >= 0 ? `${flowIndex + 1}/${INCIDENT_FLOW.length}` : `–/${INCIDENT_FLOW.length}`}
              </span>
            </div>
            {INCIDENT_FLOW.map((step, index) => {
              const Icon = step.icon;
              const current = route === step.route;
              return (
                <button
                  key={step.route}
                  type="button"
                  className={current ? 'flow-nav-item active' : 'flow-nav-item'}
                  onClick={() => navigate(step.route)}
                  aria-current={current ? 'step' : undefined}
                >
                  <span className="flow-nav-num" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="flow-nav-icon" aria-hidden="true">
                    <Icon size={16} strokeWidth={1.9} />
                  </span>
                  <span className="flow-nav-copy">
                    <span className="flow-nav-title">{step.title}</span>
                    <span className="flow-nav-hint">{step.hint}</span>
                  </span>
                  {dotFor(step.route)}
                </button>
              );
            })}
            <button
              type="button"
              className={route === 'people' ? 'flow-nav-link active' : 'flow-nav-link'}
              onClick={() => navigate('people')}
            >
              <PhoneCall size={15} strokeWidth={1.9} aria-hidden="true" />
              <span>People &amp; call tree</span>
              {dotFor('people')}
            </button>
            <Button variant="ghost" size="sm" block icon={DoorOpen} className="flow-exit" onClick={mode.exitToDashboard}>
              Exit Incident Mode
            </Button>
            <p className="nav-note">
              Readiness, Defense and Clinic are hidden until you leave Incident Mode.
            </p>
          </nav>
        ) : (
          <>
            {mode.paused ? (
              <Button variant="primary" block icon={Siren} className="rail-start" onClick={mode.resumeIncidentMode}>
                Resume Incident Mode
              </Button>
            ) : (
              <Button
                variant="primary"
                block
                icon={Siren}
                className="rail-start"
                onClick={() => {
                  navigate('command');
                  mode.requestStart();
                }}
              >
                Start Incident
              </Button>
            )}
            <nav className="nav" aria-label="Console">
              {(['respond', 'prepare'] as NavGroup[]).map((group) => (
                <div className="nav-group" key={group}>
                  <div className="nav-group-label">{NAV_GROUP_LABELS[group]}</div>
                  {NAV.filter((item) => item.group === group).map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.route}
                        type="button"
                        className={route === item.route ? 'nav-link active' : 'nav-link'}
                        onClick={() => navigate(item.route)}
                      >
                        <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
                        <span className="nav-label">{item.label}</span>
                        {dotFor(item.route)}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
          </>
        )}

        <div className="rail-foot">
          <div className={online ? 'offline-chip' : 'offline-chip offline'}>
            <WifiOff size={11} />
            <span className="led" />
            {online ? 'Patient data local · link optional' : 'Offline · core operational'}
          </div>
          <p className="rail-legal">
            Patient records stay on this device. The optional clinic link never carries them.
          </p>
          <button
            type="button"
            className="nav-link"
            onClick={() => navigate('landing')}
            style={{ padding: '6px 10px', fontSize: 11.5 }}
          >
            <ChevronLeft size={14} /> Back to overview
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <div className="mobile-brand">
              <Brand onClick={() => navigate('landing')} />
            </div>
            <div className="topbar-path">
              BEACON <span className="dim">/</span> <strong>{label}</strong>
            </div>
          </div>
          <div className="topbar-right">
            <LangToggle />
            <span className={online ? 'offline-chip hide-mobile' : 'offline-chip offline hide-mobile'}>
              {online ? <Wifi size={11} /> : <WifiOff size={11} />}
              <span className="led" />
              {online ? 'PATIENT DATA LOCAL' : 'OFFLINE'}
            </span>
            {phiProtected &&
              (phiLocked ? (
                <Pill tone="warn">
                  <Lock size={10} /> PHI locked
                </Pill>
              ) : (
                <button
                  type="button"
                  className="pill warn"
                  onClick={() => {
                    lockPhi();
                    pushToast('Patient log locked. Key cleared from memory.', 'ok');
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <Lock size={10} /> Lock PHI
                </button>
              ))}
            {live && (
              <span className={incident.mode === 'drill' ? 'topbar-clock drill' : 'topbar-clock'}>
                <Siren size={11} />
                T+ {elapsed}
              </span>
            )}
            {mode.active ? (
              <Button
                size="sm"
                variant="ghost"
                icon={DoorOpen}
                onClick={mode.exitToDashboard}
                title="Exit Incident Mode"
                aria-label="Exit Incident Mode"
              >
                Exit
              </Button>
            ) : mode.paused ? (
              <Button
                size="sm"
                variant="primary"
                icon={Siren}
                onClick={mode.resumeIncidentMode}
                title="Resume Incident Mode"
                aria-label="Resume Incident Mode"
              >
                Resume
              </Button>
            ) : (
              <Button
                size="sm"
                variant="primary"
                icon={Siren}
                onClick={() => {
                  navigate('command');
                  mode.requestStart();
                }}
              >
                Start Incident
              </Button>
            )}
          </div>
        </header>
        <main className="content">
          {mode.paused && (
            <div className="banner warn mode-banner">
              <Siren size={16} />
              <div className="grow">
                <span className="banner-title">Incident Mode is paused.</span>
                An incident is still open. Resume the step-by-step flow or keep working from the full dashboard.
              </div>
              <Button size="sm" variant="primary" icon={Siren} onClick={mode.resumeIncidentMode}>
                Resume Incident Mode
              </Button>
            </div>
          )}
          <IncidentFlowBar route={route} navigate={navigate} />
          {children}
        </main>
      </div>
    </div>
  );
}
