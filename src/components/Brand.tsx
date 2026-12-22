export function BeaconMark({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="16" cy="22" r="3.2" fill="currentColor" />
      <path
        d="M10.4 16.4a8 8 0 0 1 11.2 0"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M6.3 12.1a13.7 13.7 0 0 1 19.4 0"
        stroke="currentColor"
        strokeOpacity="0.55"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M2.9 8.1a19 19 0 0 1 26.2 0"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path d="M13.7 25.4h4.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Brand({ onClick, compact = false }: { onClick?: () => void; compact?: boolean }) {
  return (
    <button
      type="button"
      className="brand"
      onClick={onClick}
      style={{ background: 'transparent', border: 0, textAlign: 'left' }}
      aria-label="Beacon home"
    >
      <BeaconMark className="brand-mark" />
      {!compact && (
        <span>
          <span className="brand-name">BEACON</span>
          <span className="brand-sub">Clinic incident console</span>
        </span>
      )}
    </button>
  );
}
