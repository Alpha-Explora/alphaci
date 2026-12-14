import type { HostingTone } from '../model/hosting-environment-rules';

export function HostingDot({ tone }: Readonly<{ tone: HostingTone }>) {
  return (
    <span aria-hidden="true" className={`hosting-dot hosting-dot--${tone}`} />
  );
}

export function HostingPill({
  tone,
  label,
}: Readonly<{ tone: HostingTone; label: string }>) {
  return (
    <span className={`hosting-pill hosting-pill--${tone}`}>
      <HostingDot tone={tone} />
      {label}
    </span>
  );
}

export function ProviderMark({ provider }: Readonly<{ provider: string }>) {
  return (
    <span
      aria-hidden="true"
      className={`hosting-service__mark hosting-service__mark--${provider}`}
    >
      {provider === 'vercel' ? (
        <svg viewBox="0 0 24 24" width="14" height="14" focusable="false">
          <path d="M12 3.5 22 20.5H2z" fill="currentColor" />
        </svg>
      ) : (
        provider.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}
