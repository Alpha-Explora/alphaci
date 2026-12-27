import type { MergeTone } from '../../model/pull-request-merge-rules';
import type { VerdictTone } from '../../model/pipeline-run-card-rules';
import {
  STATE_LABELS,
  type PullRequestState,
} from '../../model/pull-request-view-rules';
import { VerdictIcon } from './pipeline-glyphs';

const STATE_PATHS: Readonly<Record<PullRequestState, string>> = {
  open: 'M4 5.6v4.8M12 10.4V7c0-1.4-.9-2.4-2.4-2.4H8M9.6 3 8 4.6l1.6 1.6',
  draft: 'M4 5.6v4.8M12 10.4V9.2M12 6.6v-.8',
  merged: 'M4 5.6v4.8M4 5.6c.4 2.6 2.4 4 6.4 4',
  closed: 'M4 5.6v4.8M12 10.4V8M10.4 3l3.2 3.2M13.6 3l-3.2 3.2',
};

export function StateIcon({ state }: Readonly<{ state: PullRequestState }>) {
  return (
    <svg
      className={`pull-state pull-state--${state}`}
      role="img"
      aria-label={STATE_LABELS[state]}
      fill="none"
      viewBox="0 0 16 16"
    >
      <circle cx="4" cy="4" r="1.6" />
      <circle cx="4" cy="12" r="1.6" />
      <circle cx="12" cy={state === 'merged' ? 9.6 : 12} r="1.6" />
      <path d={STATE_PATHS[state]} />
    </svg>
  );
}

const VERDICTS: Readonly<Record<MergeTone, VerdictTone>> = {
  ok: 'success',
  caution: 'warning',
  blocked: 'danger',
  pending: 'muted',
};

export function DecisionLine({
  tone,
  message,
}: Readonly<{ tone: MergeTone; message: string }>) {
  return (
    <p className={`pull-line pull-line--${tone}`} role="status">
      <VerdictIcon tone={VERDICTS[tone]} />
      <span>{message}</span>
    </p>
  );
}
