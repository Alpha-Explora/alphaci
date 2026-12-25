import type { BoardCard, BoardStage } from './board-rules';
import { cardDue } from './board-rules';
import type { ProjectQaRunItem } from './project-run-types';
import { historyEventLabel, type QaHistoryEvent } from './qa-history-types';
import type { RequirementItem } from './requirement-types';
import type { TestCaseStatus } from './test-case-types';

export function dueText(
  card: Pick<BoardCard, 'dueDate'>,
  stage: BoardStage,
  today: string,
  locale?: string,
): { text: string; late: boolean } | null {
  if (!card.dueDate) return null;
  const [year = 0, month = 1, day = 1] = card.dueDate.split('-').map(Number);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(
    new Date(year, month - 1, day),
  );
  const due = cardDue(card, stage, today);
  return due?.late
    ? { text: `${date} · ${due.text}`, late: true }
    : { text: date, late: false };
}

const QA_RESULTS: Readonly<
  Record<
    NonNullable<BoardCard['qaResult']>,
    { text: string; tone: 'good' | 'bad' }
  >
> = {
  failed: { text: 'Failed', tone: 'bad' },
  passed: { text: 'Passed', tone: 'good' },
  accepted: { text: 'Accepted by the Product owner', tone: 'good' },
};

export function qaResultText(result: BoardCard['qaResult']) {
  return result ? QA_RESULTS[result] : null;
}

export interface PanelTestCase {
  id: string;
  title: string;
  expectedResult: string | null;
  status: TestCaseStatus;
}

export interface PanelTestCases {
  summary: string;
  cases: PanelTestCase[];
}

export function panelTestCases(
  item: Pick<RequirementItem, 'testCategories'> | null,
  runItem: Pick<ProjectQaRunItem, 'testCategories'> | null,
): PanelTestCases {
  const ran = (runItem?.testCategories ?? []).flatMap(
    ({ testCases }) => testCases,
  );
  const cases: PanelTestCase[] =
    ran.length > 0
      ? ran.map(({ id, title, expectedResult, status }) => ({
          id,
          title,
          expectedResult,
          status,
        }))
      : (item?.testCategories ?? [])
          .flatMap(({ testCases }) => testCases)
          .map(({ id, title, expectedResult }) => ({
            id,
            title,
            expectedResult,
            status: 'pending',
          }));
  const counted = cases.filter(({ status }) => status !== 'not_applicable');
  const passed = counted.filter(({ status }) => status === 'passed').length;
  return {
    cases,
    summary:
      cases.length > 0
        ? `${String(passed)} of ${String(counted.length)} passed`
        : '',
  };
}

const PROGRESS_EVENTS: Readonly<Record<string, string>> = {
  todo: 'Moved back to To do',
  in_progress: 'Started work',
  done: 'Sent to QA',
};
const RESULT_EVENTS: Readonly<Record<string, string>> = {
  passed: 'QA passed',
  failed: 'QA failed',
  blocked: 'QA blocked',
  pending: 'QA result cleared',
};

export function storyEventLabel(event: QaHistoryEvent): string {
  const to = event.toStatus ?? '';
  const plain =
    event.type === 'progress_changed'
      ? PROGRESS_EVENTS[to]
      : event.type === 'status_changed' && event.fromStatus !== to
        ? RESULT_EVENTS[to]
        : undefined;
  return plain ?? historyEventLabel(event);
}
