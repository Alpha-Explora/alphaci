import type { ProjectQaRun } from './project-run-types';
import type { QaPromotionStatus } from './qa-promotion-types';
import type { QaScope } from './qa-scope';

export type PoAcceptanceState =
  'loading' | 'unfiled' | 'waiting' | 'ready' | 'delivered';

export function poAcceptanceState(input: {
  scope: QaScope;
  promotionStatus: 'loading' | 'ready' | 'error' | 'unavailable';
  promotion: QaPromotionStatus | null;
}): PoAcceptanceState {
  const { scope, promotionStatus, promotion } = input;
  if (scope.kind === 'pending' || promotionStatus === 'loading')
    return 'loading';
  if (scope.kind === 'repository' || promotion?.scope === 'unfiled')
    return 'unfiled';
  if (promotion?.iterationDelivered === true) return 'delivered';
  return promotion?.eligible === true ? 'ready' : 'waiting';
}

export const PO_WAITING_TITLE = 'Waiting for QA sign-off';
export const PO_CHECK_TITLE = 'Waiting for your check';

const UNLOCK =
  'PO Studio unlocks once the QA Team verifies every requirement on uat and signs the Project off as Approved.';

function plural(count: number, one: string, many: string): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

export function poChecking(
  run: Pick<ProjectQaRun, 'status' | 'signoff' | 'stale'> | null,
): boolean {
  return Boolean(
    run &&
    !run.stale &&
    run.status === 'signed_off' &&
    run.signoff?.verdict === 'APPROVED',
  );
}

export function poWaitingTitle(
  run: Pick<ProjectQaRun, 'status' | 'signoff' | 'stale'> | null,
): string {
  return poChecking(run) ? PO_CHECK_TITLE : PO_WAITING_TITLE;
}

export function poWaitingText(
  run: Pick<
    ProjectQaRun,
    'status' | 'summary' | 'signoff' | 'stale' | 'items'
  > | null,
): string {
  if (!run)
    return `The QA Team has not started QA testing for this Project yet. ${UNLOCK}`;
  if (run.stale)
    return `uat moved since this run started, so the QA Team verifies the current heads again. ${UNLOCK}`;
  if (poChecking(run)) {
    const left = run.items.filter(
      (item) => item.poAcceptance.status !== 'passed',
    ).length;
    return `QA signed this run off as Approved. Pass or fail each item below: ${plural(left, 'item is', 'items are')} still waiting for you. Merge to main unlocks once you passed them all.`;
  }
  if (
    run.status === 'signed_off' &&
    run.signoff &&
    run.signoff.verdict !== 'APPROVED'
  ) {
    const verdict =
      run.signoff.verdict === 'REJECTED' ? 'Rejected' : 'Conditional';
    return `QA signed this run off as ${verdict}. Only an Approved sign-off on the current uat heads unlocks the merge.`;
  }
  const passed = run.summary.byStatus.passed;
  const left = run.summary.total - passed;
  return `${String(passed)} of ${plural(run.summary.total, 'item', 'items')} passed, ${String(left)} still with QA. ${UNLOCK}`;
}
