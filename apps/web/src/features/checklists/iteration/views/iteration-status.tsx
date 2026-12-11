'use client';

import './iteration.css';

import {
  iterationLockedText,
  iterationStatusLabel,
  type IterationNameInput,
  type IterationTitleInput,
} from '../../model/iteration-rules';
import type { ProjectIteration } from '../../model/iteration-types';
import { useCurrentIterationViewModel } from '../view-models/use-current-iteration-view-model';

function LockGlyph() {
  return (
    <svg
      aria-hidden="true"
      className="iteration-glyph"
      fill="none"
      focusable="false"
      height="14"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.6"
      viewBox="0 0 16 16"
      width="14"
    >
      <rect x="3" y="7" width="10" height="7" rx="1.4" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

export function IterationStatusPill({
  iteration,
  locale,
}: Readonly<{
  iteration: Pick<ProjectIteration, 'number' | 'status' | 'deliveredAt'> &
    IterationTitleInput;
  locale?: string;
}>) {
  const label = iterationStatusLabel(iteration, locale);
  return (
    <span
      className="iteration-status"
      data-status={iteration.status}
      title={label}
    >
      <span className="iteration-status__dot" aria-hidden="true" />
      <span className="iteration-status__label">{label}</span>
    </span>
  );
}

export function IterationStatus({
  deliveryProjectId,
  enabled,
}: Readonly<{ deliveryProjectId: string | null; enabled: boolean }>) {
  const vm = useCurrentIterationViewModel({ deliveryProjectId, enabled });
  if (vm.status !== 'ready' || !vm.current) return null;
  return <IterationStatusPill iteration={vm.current.iteration} />;
}

export function IterationLockedNotice({
  iteration,
}: Readonly<{ iteration: IterationNameInput }>) {
  return (
    <div className="iteration-locked" role="status">
      <LockGlyph />
      <p className="iteration-locked__text">{iterationLockedText(iteration)}</p>
    </div>
  );
}
