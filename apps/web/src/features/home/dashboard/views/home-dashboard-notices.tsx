'use client';

import Link from 'next/link';

export function DashboardErrorNotice({
  message,
}: Readonly<{ message: string | null }>) {
  if (!message) return null;
  return (
    <div className="dashboard-load-errors" role="alert">
      <span aria-hidden="true">!</span>
      <p>{message}</p>
    </div>
  );
}

export function GuestPreviewBanner() {
  return (
    <div
      className="guest-banner glass-panel"
      role="alert"
      style={{
        background:
          'linear-gradient(135deg, color-mix(in srgb, var(--tint-brand) 8%, transparent) 0%, color-mix(in srgb, var(--tint-shade) 70%, transparent) 100%)',
        border: '1px solid var(--border-brand)',
        padding: '1rem var(--layout-gutter)',
        borderRadius: '0',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1rem',
      }}
    >
      <p
        style={{
          margin: 0,
          color: 'var(--text-primary)',
          fontWeight: 500,
          fontSize: '0.88rem',
        }}
      >
        You are viewing ALPHACI in preview mode. Sign up to unlock all features.
      </p>
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <Link
          className="primary-button"
          href="/signup"
          style={{ padding: '0.4rem 1rem', fontSize: '0.82rem' }}
        >
          Sign up free
        </Link>
        <Link
          className="ghost-button"
          href="/login"
          style={{ padding: '0.4rem 0.9rem', fontSize: '0.82rem' }}
        >
          Log in
        </Link>
      </div>
    </div>
  );
}

export function DashboardLoadErrors({
  message,
  onRetry,
}: Readonly<{
  message: string;
  onRetry: () => void;
}>) {
  return (
    <div className="dashboard-load-errors" role="alert">
      <span aria-hidden="true">!</span>
      <p>{message}</p>
      <button className="error-retry-btn" type="button" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}
