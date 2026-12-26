import type { ComponentType } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardList,
  DoorOpen,
  FileText,
  RotateCcw,
  Siren,
  WifiOff,
} from 'lucide-react';
import type { RouteName } from '../lib/types';
import { useIncidentMode } from '../lib/incidentMode';
import { Button } from './ui';

export type FlowStep = {
  route: RouteName;
  title: string;
  hint: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
};

/** The one short flow staff follow while Incident Mode is on. */
export const INCIDENT_FLOW: FlowStep[] = [
  { route: 'command', title: 'First moves', hint: 'Freeze, unplug, protect backups', icon: Siren },
  { route: 'isolate', title: 'Isolate', hint: 'Pull the right cables', icon: WifiOff },
  { route: 'continuity', title: 'Paper log', hint: 'Keep treating patients', icon: ClipboardList },
  { route: 'notify', title: 'Notify', hint: 'Start the legal clock', icon: FileText },
  { route: 'recover', title: 'Recover', hint: 'Restore safely and verify', icon: RotateCcw },
];

export function IncidentFlowBar({
  route,
  navigate,
}: {
  route: RouteName;
  navigate: (route: RouteName) => void;
}) {
  const { active, exitToDashboard } = useIncidentMode();
  if (!active) return null;

  const index = INCIDENT_FLOW.findIndex((step) => step.route === route);
  if (index < 0) {
    return (
      <nav className="flow-bar" aria-label="Incident flow">
        <div className="flow-bar-main">
          <span className="flow-badge">
            <Siren size={12} aria-hidden="true" /> Incident Mode
          </span>
          <span className="flow-offpath">You are off the guided steps.</span>
        </div>
        <div className="flow-bar-actions">
          <Button variant="secondary" size="sm" icon={ArrowLeft} onClick={() => navigate('command')}>
            Back to the flow
          </Button>
          <Button variant="ghost" size="sm" icon={DoorOpen} onClick={exitToDashboard}>
            Exit Incident Mode
          </Button>
        </div>
      </nav>
    );
  }

  const step = INCIDENT_FLOW[index];
  const prev = INCIDENT_FLOW[index - 1];
  const next = INCIDENT_FLOW[index + 1];
  const Icon = step.icon;

  return (
    <nav className="flow-bar" aria-label="Incident flow">
      <div className="flow-bar-main">
        <span className="flow-badge">
          <Siren size={12} aria-hidden="true" /> Incident Mode
        </span>
        <div className="flow-progress">
          <div className="flow-progress-copy">
            <span className="flow-step-icon" aria-hidden="true">
              <Icon size={15} strokeWidth={2} />
            </span>
            <span className="flow-step-label">{`Step ${index + 1} of ${INCIDENT_FLOW.length} · ${step.title}`}</span>
            <span className="flow-step-hint">{step.hint}</span>
          </div>
          <div className="flow-track" aria-hidden="true">
            {INCIDENT_FLOW.map((item, i) => (
              <span key={item.route} className={i <= index ? 'flow-seg done' : 'flow-seg'} />
            ))}
          </div>
        </div>
      </div>
      <div className="flow-bar-actions">
        <Button
          variant="secondary"
          size="sm"
          icon={ArrowLeft}
          disabled={!prev}
          onClick={() => prev && navigate(prev.route)}
        >
          Back
        </Button>
        {next ? (
          <Button variant="primary" size="sm" iconRight={ArrowRight} onClick={() => navigate(next.route)}>
            Next
          </Button>
        ) : (
          <Button variant="primary" size="sm" icon={Check} onClick={() => navigate('command')}>
            Finish
          </Button>
        )}
      </div>
    </nav>
  );
}
