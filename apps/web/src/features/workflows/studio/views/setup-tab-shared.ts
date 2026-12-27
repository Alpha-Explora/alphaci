import type { CSSProperties } from 'react';

export const EXISTING_REPO_MODE_ENABLED = true;

export const WIZARD_STEPS = ['Repository', 'Hosting', 'Review'] as const;

export const labelAccentStyle: CSSProperties = {
  borderLeft: '2px solid var(--brand)',
  paddingLeft: '0.5rem',
  color: 'var(--text-secondary)',
  fontSize: '0.72rem',
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
};
