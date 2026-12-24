'use client';

import Link from 'next/link';

import {
  FEATURE_NUDGE_MESSAGE,
  FEATURES_REQUIRED_NOTE,
  type AddRepositoryState,
} from '../model/project-folder-rules';
import { FeatureIcon, LockIcon, PlusIcon } from './project-folder-icons';

export function AddRepositoryAction({
  state,
  href,
  className,
  ariaLabel,
  noteId,
  showLabel = true,
}: Readonly<{
  state: AddRepositoryState;
  href: string;
  className: string;
  ariaLabel?: string;
  noteId?: string;
  showLabel?: boolean;
}>) {
  if (state === 'hidden') return null;
  const label = showLabel ? (
    'Add repository'
  ) : (
    <span className="pf-card__manage-label">Add repository</span>
  );
  if (state === 'enabled') {
    return (
      <Link className={className} href={href} aria-label={ariaLabel}>
        <PlusIcon />
        {label}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={`${className} pf-add--blocked`}
      aria-label={ariaLabel}
      aria-disabled="true"
      aria-describedby={noteId}
    >
      <LockIcon />
      {label}
    </button>
  );
}

export function FeaturesRequiredNote({
  id,
  className = 'pf-gate-note',
}: Readonly<{ id: string; className?: string }>) {
  return (
    <p className={className} id={id}>
      <LockIcon />
      {FEATURES_REQUIRED_NOTE}
    </p>
  );
}

export function FeatureNudgeText() {
  return (
    <span className="pf-nudge__text">
      <FeatureIcon />
      {FEATURE_NUDGE_MESSAGE}
    </span>
  );
}

export function AddFeatureButton({
  projectName,
  onAddFeature,
}: Readonly<{ projectName: string; onAddFeature: () => void }>) {
  return (
    <button
      type="button"
      className="pf-nudge__action"
      aria-label={'Add a Feature to ' + projectName}
      onClick={onAddFeature}
    >
      <PlusIcon />
      Add a Feature
    </button>
  );
}

export function FeatureNudge({
  projectName,
  onAddFeature,
  className = 'pf-nudge',
}: Readonly<{
  projectName: string;
  onAddFeature: () => void;
  className?: string;
}>) {
  return (
    <div className={className}>
      <FeatureNudgeText />
      <AddFeatureButton projectName={projectName} onAddFeature={onAddFeature} />
    </div>
  );
}
