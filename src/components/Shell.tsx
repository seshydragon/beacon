import { useEffect, useState, type ReactNode } from 'react';
import {
  Cable,
  ClipboardList,
  FileText,
  PhoneCall,
  Lock,
  RotateCcw,
  Shield,
  ShieldCheck,
  Siren,
  WifiOff,
  Wifi,
  ChevronLeft,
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

const NAV: Array<{
  route: RouteName;
  label: string;
  number: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}> = [
  { route: 'command', label: 'Command', number: '01', icon: Siren },
  { route: 'defense', label: 'Defense', number: '02', icon: Shield },
  { route: 'people', label: 'People', number: '03', icon: PhoneCall },
  { route: 'clinic', label: 'Clinic', number: '00', icon: Cable },
  { route: 'isolate', label: 'Isolate', number: '04', icon: IsolateIcon },
  { route: 'continuity', label: 'Continuity', number: '05', icon: ClipboardList },
  { route: 'notify', label: 'Notify', number: '06', icon: FileText },
  { route: 'recover', label: 'Recover', number: '07', icon: RotateCcw },
  { route: 'readiness', label: 'Readiness', number: '08', icon: ShieldCheck },
];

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
  const now = useNow(1000);
  const online = useOnline();
  const incident = app.incident;
  const live = ['active', 'contained', 'recovering'].includes(incident.status);
  const start = incident.detectedAt || incident.declaredAt;
  const elapsed = clockFromMs(elapsedMs(start, now));
  const devices = deviceStats(incident);
  const notify = notificationSnapshot(app);
  const current = NAV.find((item) => item.route === route);
  const label = current?.label || (route === 'drill' ? 'Drill' : 'Console');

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
    <div className="shell">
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

        <nav className="nav" aria-label="Console">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.route}
                type="button"
                className={route === item.route ? 'nav-link active' : 'nav-link'}
                onClick={() => navigate(item.route)}
              >
                <Icon size={16} strokeWidth={1.8} />
                <span className="nav-label">{item.label}</span>
                {dotFor(item.route) || <span className="nav-num">{item.number}</span>}
              </button>
            );
          })}
        </nav>

        <div className="rail-foot">
          <div className={online ? 'offline-chip' : 'offline-chip offline'}>
            {online ? <WifiOff size={11} /> : <WifiOff size={11} />}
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
            {!live && (
              <Button size="sm" variant="secondary" icon={Siren} onClick={() => navigate('command')}>
                Declare incident
              </Button>
            )}
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
