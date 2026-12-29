'use client';

import { PersonName } from '@/features/people/names';
import type { ReactNode } from 'react';

import { useQaHistoryViewModel } from '../../history';
import { SeverityBadge } from '../../items';
import type { BoardCard } from '../../model/board-rules';
import {
  historyEventDetails,
  type QaHistoryEvent,
} from '../../model/qa-history-types';
import type { ProjectQaRunItem } from '../../model/project-run-types';
import { agoLabel } from '../../model/qa-run-rules';
import type { RequirementItem } from '../../model/requirement-types';
import {
  panelTestCases,
  storyEventLabel,
  type PanelTestCase,
} from '../../model/story-panel-rules';
import { verdictsBySourceItem } from '../../model/story-verdict-rules';
import { testCaseStatusLabel, testCaseTone } from '../../model/test-case-rules';
import { QaFindings } from '../../returned';
import { useProjectRunViewModel } from '../../studio';
import { DownIcon, TestCaseIcon } from './board-icons';

function Line({
  children,
  more,
}: Readonly<{ children: ReactNode; more: readonly string[] }>) {
  if (more.length === 0) return <div className="story-line">{children}</div>;
  return (
    <details>
      <summary className="story-line">
        {children}
        <DownIcon />
      </summary>
      {more.map((text) => (
        <p key={text}>{text}</p>
      ))}
    </details>
  );
}

function StoryFindings({ runItem }: Readonly<{ runItem: ProjectQaRunItem }>) {
  return (
    <section className="story-panel__section" aria-label="What QA found">
      <header>
        <h3>What QA found</h3>
        {runItem.defectSeverity ? (
          <SeverityBadge severity={runItem.defectSeverity} />
        ) : null}
      </header>
      <QaFindings runItem={runItem} />
    </section>
  );
}

function TestCaseLine({ testCase }: Readonly<{ testCase: PanelTestCase }>) {
  const { status, title, expectedResult } = testCase;
  return (
    <li>
      <Line more={expectedResult ? [`Expected: ${expectedResult}`] : []}>
        <span className="story-line__mark" data-tone={testCaseTone(status)}>
          <TestCaseIcon status={status} />
          <span className="sr-only">{testCaseStatusLabel(status)}: </span>
        </span>
        <span>{title}</span>
      </Line>
    </li>
  );
}

export function StoryQa({
  deliveryProjectId,
  card,
  item,
}: Readonly<{
  deliveryProjectId: string;
  card: BoardCard;
  item: RequirementItem | null;
}>) {
  const failed = card.qaResult === 'failed';
  const { run } = useProjectRunViewModel({
    deliveryProjectId,
    enabled: failed || card.testCaseCount > 0,
  });
  const runItem = verdictsBySourceItem(run).get(card.id) ?? null;
  const { cases, summary } = panelTestCases(item, runItem);
  return (
    <>
      {failed && runItem ? <StoryFindings runItem={runItem} /> : null}
      <section className="story-panel__section">
        <header>
          <h3>Test cases</h3>
          <span>{summary}</span>
        </header>
        {cases.length > 0 ? (
          <ul>
            {cases.map((testCase) => (
              <TestCaseLine key={testCase.id} testCase={testCase} />
            ))}
          </ul>
        ) : (
          <p className="story-panel__text">No test cases yet.</p>
        )}
      </section>
    </>
  );
}

function EventLine({ event }: Readonly<{ event: QaHistoryEvent }>) {
  return (
    <li>
      <Line more={historyEventDetails(event)}>
        <span>
          <strong>
            {event.actorLogin ? (
              <PersonName login={event.actorLogin} />
            ) : (
              'AlphaCI'
            )}
          </strong>{' '}
          {storyEventLabel(event)}
        </span>
        <time
          dateTime={event.createdAt}
          title={new Date(event.createdAt).toLocaleString()}
        >
          {agoLabel(event.createdAt)}
        </time>
      </Line>
    </li>
  );
}

export function StoryActivity({
  deliveryProjectId,
  itemId,
}: Readonly<{ deliveryProjectId: string; itemId: string }>) {
  const history = useQaHistoryViewModel(deliveryProjectId, itemId, undefined, {
    open: true,
  });
  return (
    <section className="story-panel__section" aria-busy={history.loading}>
      <header>
        <h3>Activity</h3>
      </header>
      {history.error ? (
        <p className="story-edit__error" role="alert">
          {history.error}{' '}
          <button
            type="button"
            className="story-edit__open"
            onClick={history.reload}
          >
            Try again
          </button>
        </p>
      ) : null}
      {history.status === 'ready' && history.events.length === 0 ? (
        <p className="story-panel__text">Nothing has happened yet.</p>
      ) : null}
      <ul>
        {history.events.map((event) => (
          <EventLine key={event.id} event={event} />
        ))}
      </ul>
      {history.nextCursor ? (
        <button
          type="button"
          className="story-edit__open"
          disabled={history.loading}
          onClick={history.loadMore}
        >
          Show older
        </button>
      ) : null}
    </section>
  );
}
