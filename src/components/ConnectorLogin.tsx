import { useState, type FormEvent, type ReactNode } from 'react';
import { Lock, TriangleAlert, Unlock } from 'lucide-react';
import { Button, Field, PageHead } from './ui';

export function ConnectorLogin({
  kicker,
  title,
  sub,
  error,
  pending,
  onSubmit,
  icon,
  tone = 'signal',
}: {
  kicker: string;
  title: string;
  sub: string;
  error: string | null;
  pending: boolean;
  onSubmit: (passcode: string) => Promise<void>;
  icon?: ReactNode;
  tone?: 'signal' | 'danger' | 'amber' | 'safe' | 'sky' | 'neutral';
}) {
  const [passcode, setPasscode] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!passcode.trim()) return;
    try {
      await onSubmit(passcode);
    } catch {
      /* the hook exposes the error below */
    }
  }

  return (
    <>
      <PageHead kicker={kicker} title={title} sub={sub} icon={icon} tone={tone} />
      <form className="card pad-lg" onSubmit={(event) => void submit(event)} style={{ maxWidth: 560 }}>
        <div className="eyebrow" style={{ marginBottom: 10 }}>
          <Lock size={11} /> Admin access
        </div>
        <Field
          label="Admin passcode"
          hint="Set by BEACON_ADMIN_PASSCODE, or printed once by the connector on first run."
        >
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            value={passcode}
            onChange={(event) => setPasscode(event.target.value)}
            autoFocus
          />
        </Field>
        {error && (
          <div className="banner danger" role="alert" style={{ marginTop: 14 }}>
            <TriangleAlert size={15} />
            <div>{error}</div>
          </div>
        )}
        <div className="row" style={{ gap: 8, marginTop: 16 }}>
          <Button
            variant="primary"
            icon={Unlock}
            type="submit"
            loading={pending}
            disabled={!passcode.trim()}
          >
            Unlock connector
          </Button>
        </div>
        <p className="tiny dim" style={{ marginTop: 14, lineHeight: 1.65 }}>
          The connector can contain clinic systems. The offline console, patient log and notices
          keep working without it.
        </p>
      </form>
    </>
  );
}
