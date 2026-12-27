'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useRouter } from 'next/navigation';

import { handleWelcomeModalKeyDown } from './welcome-modal-focus';

export interface WelcomeModalProps {
  displayName: string;
  onDismiss: () => void;
}

const EASE_SPRING: [number, number, number, number] = [0.16, 1, 0.3, 1];

const backdropVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
  exit: { opacity: 0 },
};

const panelVariants = {
  hidden: { opacity: 0, scale: 0.95, y: 8 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.28, ease: EASE_SPRING },
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 4,
    transition: { duration: 0.18, ease: 'easeIn' as const },
  },
};

function presenceProps(
  reduced: boolean | null,
  variants: typeof backdropVariants | typeof panelVariants,
) {
  if (reduced) {
    return {
      variants: undefined,
      initial: undefined,
      animate: undefined,
      exit: undefined,
    };
  }
  return {
    variants,
    initial: 'hidden' as const,
    animate: 'visible' as const,
    exit: 'exit' as const,
  };
}

function WelcomeCloseButton({
  onDismiss,
}: Readonly<{ onDismiss: () => void }>) {
  return (
    <button
      type="button"
      aria-label="Close welcome dialog"
      onClick={onDismiss}
      style={{
        position: 'absolute',
        top: '1rem',
        right: '1rem',
        background: 'transparent',
        border: '1px solid var(--border-soft)',
        borderRadius: '0.5rem',
        width: '2rem',
        height: '2rem',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        color: 'var(--text-muted)',
        transition:
          'background 0.15s ease, border-color 0.15s ease, color 0.15s ease',
        flexShrink: 0,
      }}
      onMouseEnter={(e) => {
        const t = e.currentTarget;
        t.style.background = 'rgba(255,255,255,0.06)';
        t.style.borderColor = 'var(--border-strong)';
        t.style.color = 'var(--text-primary)';
      }}
      onMouseLeave={(e) => {
        const t = e.currentTarget;
        t.style.background = 'transparent';
        t.style.borderColor = 'var(--border-soft)';
        t.style.color = 'var(--text-muted)';
      }}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    </button>
  );
}

function WelcomeModalActions({
  onOpenGuide,
  onDismiss,
}: Readonly<{
  onOpenGuide: () => void;
  onDismiss: () => void;
}>) {
  return (
    <footer style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
      <button
        type="button"
        className="primary-button"
        onClick={onOpenGuide}
        style={{ fontSize: '0.85rem' }}
      >
        Open the guide
      </button>
      <button
        type="button"
        onClick={onDismiss}
        style={{
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          fontSize: '0.82rem',
          color: 'var(--text-muted)',
          padding: '0.45rem 0.75rem',
          borderRadius: '0.45rem',
          transition: 'color 0.15s ease, background 0.15s ease',
          fontFamily: 'inherit',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.color = 'var(--text-secondary)';
          e.currentTarget.style.background = 'rgba(255,255,255,0.04)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.color = 'var(--text-muted)';
          e.currentTarget.style.background = 'transparent';
        }}
      >
        Skip for now
      </button>
    </footer>
  );
}

function WelcomeModalPanel({
  displayName,
  headingId,
  dialogRef,
  prefersReducedMotion,
  onDismiss,
  onOpenGuide,
}: Readonly<{
  displayName: string;
  headingId: string;
  dialogRef: RefObject<HTMLDivElement | null>;
  prefersReducedMotion: boolean | null;
  onDismiss: () => void;
  onOpenGuide: () => void;
}>) {
  const motionProps = presenceProps(prefersReducedMotion, panelVariants);
  return (
    <motion.div
      key="welcome-panel"
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      {...motionProps}
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'relative',
        background: 'color-mix(in srgb, var(--tint-shade) 97%, transparent)',
        border: '1px solid var(--border-strong)',
        borderRadius: 'var(--radius-card)',
        boxShadow:
          '0 24px 64px rgba(0, 0, 0, 0.6), 0 0 0 1px color-mix(in srgb, var(--tint-brand) 8%, transparent)',
        width: '100%',
        maxWidth: 520,
        display: 'flex',
        flexDirection: 'column',
        gap: '1.5rem',
        overflow: 'hidden',
      }}
    >
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '2px',
          background:
            'linear-gradient(90deg, var(--brand), var(--accent-violet))',
        }}
      />

      <div
        style={{
          padding: 'clamp(1.75rem, 4vw, 2.25rem)',
          paddingTop: 'calc(clamp(1.75rem, 4vw, 2.25rem) + 2px)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.5rem',
        }}
      >
        <WelcomeCloseButton onDismiss={onDismiss} />

        <header
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
            paddingRight: '2.5rem',
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.72rem',
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: 'var(--brand)',
              width: 'fit-content',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                background: 'var(--brand)',
                boxShadow:
                  '0 0 6px color-mix(in srgb, var(--tint-brand) 70%, transparent)',
              }}
            />
            New here
          </span>

          <h2
            id={headingId}
            style={{
              fontFamily: 'var(--font-dash-display, inherit)',
              fontSize: 'clamp(1.45rem, 3vw, 1.85rem)',
              fontWeight: 800,
              letterSpacing: '-0.025em',
              color: 'var(--text-primary)',
              margin: 0,
              lineHeight: 1.15,
            }}
          >
            {'Welcome to '}
            <span style={{ color: 'var(--brand)' }}>AlphaCI</span>
            {', '}
            <span style={{ color: 'var(--text-primary)' }}>@{displayName}</span>
          </h2>

          <p
            style={{
              margin: 0,
              fontSize: 'clamp(0.875rem, 1.2vw, 0.93rem)',
              color: 'var(--text-secondary)',
              lineHeight: 1.6,
            }}
          >
            The guide shows the steps for your role.
          </p>
        </header>

        <WelcomeModalActions onOpenGuide={onOpenGuide} onDismiss={onDismiss} />
      </div>
    </motion.div>
  );
}

export function WelcomeModal({ displayName, onDismiss }: WelcomeModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const router = useRouter();
  const dialogRef = useRef<HTMLDivElement>(null);
  const headingId = 'welcome-modal-heading';
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const el = dialogRef.current;
    if (!el) return;
    const focusable = el.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    focusable[0]?.focus();
    return () => {
      previousFocusRef.current?.focus();
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      handleWelcomeModalKeyDown(e, dialogRef.current, onDismiss);
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onDismiss]);

  function handleOpenGuide() {
    onDismiss();
    router.push('/guide');
  }

  const backdrop = presenceProps(prefersReducedMotion, backdropVariants);

  return (
    <AnimatePresence>
      <motion.div
        key="welcome-backdrop"
        {...backdrop}
        transition={{ duration: 0.2 }}
        onClick={onDismiss}
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          background:
            'color-mix(in srgb, var(--tint-shade-deep) 72%, transparent)',
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
          zIndex: 500,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 'clamp(1rem, 4vw, 2rem)',
        }}
      >
        <WelcomeModalPanel
          displayName={displayName}
          headingId={headingId}
          dialogRef={dialogRef}
          prefersReducedMotion={prefersReducedMotion}
          onDismiss={onDismiss}
          onOpenGuide={handleOpenGuide}
        />
      </motion.div>
    </AnimatePresence>
  );
}
