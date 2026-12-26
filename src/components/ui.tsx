import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Copy, Info, Loader2, TriangleAlert, X, XCircle } from 'lucide-react';
import { copyText, cx } from '../lib/utils';
import { useStore } from '../lib/store';

/* ---------------------------------- button -------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'quiet' | 'danger' | 'mint';

export function Button({
  variant = 'secondary',
  size,
  block,
  icon: Icon,
  iconRight: IconRight,
  className,
  children,
  loading,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  icon?: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  iconRight?: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  loading?: boolean;
}) {
  return (
    <button
      type="button"
      className={cx('btn', variant, size === 'sm' && 'sm', size === 'lg' && 'lg', block && 'block', className)}
      {...props}
      disabled={loading || props.disabled}
    >
      {loading ? (
        <Loader2 className="spin" size={size === 'sm' ? 14 : 16} strokeWidth={1.9} />
      ) : (
        Icon && <Icon size={size === 'sm' ? 14 : 16} strokeWidth={1.9} />
      )}
      {children}
      {IconRight && <IconRight size={size === 'sm' ? 14 : 16} strokeWidth={1.9} />}
    </button>
  );
}

/* ---------------------------------- pill ---------------------------------- */

type PillTone = 'safe' | 'warn' | 'danger' | 'info' | 'violet' | 'muted';

export function Pill({
  tone = 'muted',
  children,
  dot,
  pulse,
  lg,
}: {
  tone?: PillTone;
  children: ReactNode;
  dot?: boolean;
  pulse?: boolean;
  lg?: boolean;
}) {
  return (
    <span className={cx('pill', tone, lg && 'lg', pulse && 'pulse')}>
      {dot && <span className="dot" />}
      {children}
    </span>
  );
}

/* ---------------------------------- ring ---------------------------------- */

export function Ring({
  value,
  size = 96,
  stroke = 7,
  tone = 'mint',
  caption,
  display,
}: {
  value: number;
  size?: number;
  stroke?: number;
  tone?: 'mint' | 'warm' | 'amber';
  caption?: string;
  display?: string;
}) {
  const safe = Math.max(0, Math.min(1, value));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - safe);
  return (
    <div
      className={cx('ring', tone === 'warm' && 'warm', tone === 'amber' && 'amber')}
      style={{ ['--size' as string]: `${size}px` }}
      role="img"
      aria-label={`${Math.round(safe * 100)} percent${caption ? ` ${caption}` : ''}`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          className="ring-track"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
        />
        <circle
          className="ring-fill"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="ring value">
        <span className="ring-value">{display ?? `${Math.round(safe * 100)}%`}</span>
        {caption && <span className="ring-caption">{caption}</span>}
      </div>
    </div>
  );
}

export function Progress({ value, warm, label }: { value: number; warm?: boolean; label?: string }) {
  return (
    <div
      className={cx('progress', warm && 'warm')}
      role="progressbar"
      aria-valuenow={Math.round(value * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || 'Progress'}
    >
      <span style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

/* --------------------------------- fields --------------------------------- */

export function Field({
  label,
  hint,
  children,
  htmlFor,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  const autoId = useId();
  const isDirectControl =
    isValidElement(children) &&
    typeof children.type === 'string' &&
    ['input', 'select', 'textarea'].includes(children.type);
  const controlId = isDirectControl ? `field-${autoId}` : undefined;
  const content =
    isDirectControl && controlId
      ? cloneElement(children as ReactElement<Record<string, unknown>>, {
          id: controlId,
          'aria-describedby': hint ? `${controlId}-hint` : undefined,
        })
      : children;
  return (
    <div className={cx('field', className)}>
      <label className="field-label" htmlFor={htmlFor ?? controlId}>
        {label}
      </label>
      {content}
      {hint && (
        <span className="field-hint" id={controlId ? `${controlId}-hint` : undefined}>
          {hint}
        </span>
      )}
    </div>
  );
}

export function CheckRow({
  checked,
  onChange,
  title,
  detail,
  weight,
  radio,
  disabled,
}: {
  checked: boolean;
  onChange: () => void;
  title: ReactNode;
  detail?: ReactNode;
  weight?: number;
  radio?: boolean;
  disabled?: boolean;
}) {
  return (
    <label className={cx('check', radio && 'radio')}>
      <input type="checkbox" checked={checked} onChange={onChange} disabled={disabled} />
      <span className="check-text">
        <span className="check-title">
          {title}
          {weight ? <span className="ri-weight">{weight}</span> : null}
        </span>
        {detail && <span className="tiny muted" style={{ lineHeight: 1.55 }}>{detail}</span>}
      </span>
    </label>
  );
}

/* --------------------------------- modal ---------------------------------- */

export function Modal({
  open,
  onClose,
  title,
  kicker,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  kicker?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={cx('modal', wide && 'wide')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div>
            {kicker && <div className="modal-kicker">{kicker}</div>}
            <h2 className="modal-title">{title}</h2>
          </div>
          <Button variant="quiet" size="sm" className="icon" onClick={onClose} aria-label="Close dialog">
            <X size={16} />
          </Button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* -------------------------------- page head -------------------------------- */

type HeadTone = 'signal' | 'danger' | 'amber' | 'safe' | 'sky' | 'neutral';

export function PageHead({
  kicker,
  title,
  sub,
  actions,
  icon,
  tone = 'signal',
}: {
  kicker: string;
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  tone?: HeadTone;
}) {
  return (
    <header className="page-head">
      <div className="page-head-copy">
        <div className="page-head-row">
          {icon && (
            <span className={`page-head-icon tone-${tone}`} aria-hidden="true">
              {icon}
            </span>
          )}
          <div className="page-head-text">
            <div className="page-kicker">{kicker}</div>
            <h1 className="page-title">{title}</h1>
            {sub && <p className="page-sub">{sub}</p>}
          </div>
        </div>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function SectionTitle({
  kicker,
  title,
  sub,
  actions,
  icon,
  tone = 'neutral',
}: {
  kicker?: string;
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  tone?: HeadTone;
}) {
  return (
    <div className="row-between" style={{ marginBottom: 14, alignItems: icon ? 'flex-start' : 'flex-end' }}>
      <div className={icon ? 'row' : undefined} style={icon ? { gap: 12, alignItems: 'flex-start' } : undefined}>
        {icon && (
          <span className={`icon-tile tone-${tone}`} aria-hidden="true">
            {icon}
          </span>
        )}
        <div>
          {kicker && <div className="eyebrow" style={{ marginBottom: 6 }}>{kicker}</div>}
          <h2 style={{ fontSize: 17, letterSpacing: '-0.02em' }}>{title}</h2>
          {sub && <p className="small muted" style={{ marginTop: 4, maxWidth: '68ch' }}>{sub}</p>}
        </div>
      </div>
      {actions}
    </div>
  );
}

/* --------------------------------- empty ---------------------------------- */

export function Empty({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      {icon && <div className="empty-icon">{icon}</div>}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action && <div className="hero-actions">{action}</div>}
    </div>
  );
}

/* --------------------------------- copy ----------------------------------- */

export function CopyButton({
  text,
  label = 'Copy',
  size = 'sm',
}: {
  text: string;
  label?: string;
  size?: 'sm' | 'md';
}) {
  const { pushToast } = useStore();
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size={size === 'sm' ? 'sm' : undefined}
      variant="ghost"
      icon={copied ? CheckCircle2 : Copy}
      onClick={async () => {
        try {
          await copyText(text);
          setCopied(true);
          pushToast('Copied to clipboard.', 'ok');
          setTimeout(() => setCopied(false), 2200);
        } catch {
          pushToast('Could not access the clipboard.', 'error');
        }
      }}
    >
      {copied ? 'Copied' : label}
    </Button>
  );
}

/* -------------------------------- toasts ---------------------------------- */

export function Toaster() {
  const { toasts, dismissToast } = useStore();
  if (!toasts.length) return null;
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((toast) => (
        <div className={cx('toast', toast.tone)} key={toast.id}>
          {toast.tone === 'error' ? (
            <XCircle size={15} />
          ) : toast.tone === 'warn' ? (
            <TriangleAlert size={15} />
          ) : (
            <CheckCircle2 size={15} />
          )}
          <span>{toast.message}</span>
          <button
            className="toast-close"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
          >
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}

/* --------------------------------- hooks ---------------------------------- */

export function useNow(interval = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(id);
  }, [interval]);
  return now;
}

export function InfoNote({ children }: { children: ReactNode }) {
  return (
    <div className="banner info">
      <Info size={15} />
      <div>{children}</div>
    </div>
  );
}
