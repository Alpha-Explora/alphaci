'use client';

import { PersonName } from '@/features/people/names';
import './returned.css';

import { agoLabel } from '../../model/qa-run-rules';
import type { ProjectQaRunItem } from '../../model/project-run-types';

function Detail({
  label,
  text,
}: Readonly<{ label: string; text: string | null }>) {
  if (!text) return null;
  return (
    <div className="qa-returned__detail">
      <span className="qa-returned__detail-label">{label}</span>
      <p>{text}</p>
    </div>
  );
}

const VERDICT_VERBS: Partial<Record<ProjectQaRunItem['status'], string>> = {
  failed: 'Failed',
  blocked: 'Blocked',
};

export function hasQaFindings(
  runItem: ProjectQaRunItem | null | undefined,
): runItem is ProjectQaRunItem {
  return Boolean(runItem && VERDICT_VERBS[runItem.status]);
}

export function QaFindings({
  runItem,
}: Readonly<{ runItem: ProjectQaRunItem | null | undefined }>) {
  if (!hasQaFindings(runItem)) return null;
  const by = runItem.verifiedBy;
  const ago = agoLabel(runItem.verifiedAt);
  return (
    <>
      {by ? (
        <p className="qa-returned__meta">
          <span>
            {VERDICT_VERBS[runItem.status]} by{' '}
            <strong>
              <PersonName login={by.login} />
            </strong>
            {ago ? ` · ${ago}` : ''}
          </span>
        </p>
      ) : null}
      <Detail label="QA notes" text={runItem.notes} />
      <Detail label="Reproduction steps" text={runItem.reproductionSteps} />
    </>
  );
}
