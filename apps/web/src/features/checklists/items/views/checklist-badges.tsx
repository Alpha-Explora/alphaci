'use client';

import './checklist-items.css';

import type {
  ChecklistTargetPersona,
  ChecklistVerificationType,
} from '../../model/checklist-types';
import {
  targetPersonaLabel,
  verificationTypeLabel,
} from '../../model/checklist-rules';

export function PersonaBadge({
  persona,
}: Readonly<{ persona: ChecklistTargetPersona }>) {
  return (
    <span className={`qa-persona-badge qa-persona-badge--${persona}`}>
      {targetPersonaLabel(persona)}
    </span>
  );
}

export function VerificationBadge({
  type,
}: Readonly<{ type: ChecklistVerificationType }>) {
  return (
    <span className={`qa-verify-chip qa-verify-chip--${type}`}>
      <span className="qa-verify-chip__dot" aria-hidden="true" />
      {verificationTypeLabel(type)}
    </span>
  );
}
