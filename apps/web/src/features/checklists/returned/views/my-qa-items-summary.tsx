'use client';

import './returned.css';
import './summary.css';

import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';

import { IterationWaitingNotice } from '../../iteration';
import { summaryChipLabel } from '../../model/my-qa-items-summary-rules';
import { MY_ITEMS_BUCKETS } from '../../model/project-run-rules';
import { REPOSITORY_SCOPE, type QaScope } from '../../model/qa-scope';
import {
  useMyQaItemsSummaryViewModel,
  type MyQaItemsSummaryViewModel,
} from '../view-models/use-my-qa-items-summary-view-model';

function useFocusWhenReady(requested: boolean, ready: boolean) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const done = useRef(false);
  const prefersReducedMotion = useReducedMotion();
  useEffect(() => {
    if (!requested || !ready || done.current) return;
    const node = headingRef.current;
    if (!node) return;
    done.current = true;
    node.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'center',
    });
    node.focus({ preventScroll: true });
  }, [requested, ready, prefersReducedMotion]);
  return headingRef;
}

function SummaryChips({ vm }: Readonly<{ vm: MyQaItemsSummaryViewModel }>) {
  return (
    <ul className="qa-summary__chips" aria-label="Progress by state">
      {MY_ITEMS_BUCKETS.map((bucket) => (
        <li
          key={bucket}
          className="qa-summary__chip"
          data-bucket={bucket}
          data-empty={vm.counts[bucket] === 0 ? 'true' : undefined}
        >
          <span className="qa-summary__chip-count">{vm.counts[bucket]}</span>
          <span className="qa-summary__chip-label">
            {summaryChipLabel(bucket)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function MyQaItemsSummary({
  enabled,
  qaScope = REPOSITORY_SCOPE,
  highlightRequested = false,
  onOpenBoard,
}: Readonly<{
  enabled: boolean;
  qaScope?: QaScope;
  highlightRequested?: boolean;
  onOpenBoard: () => void;
}>) {
  const vm = useMyQaItemsSummaryViewModel({ enabled, qaScope });
  const headingRef = useFocusWhenReady(
    highlightRequested,
    vm.status === 'ready',
  );

  if (vm.status === 'hidden') return null;
  if (vm.status === 'error') {
    return (
      <div className="qa-returned-error" role="alert">
        <p>{vm.error}</p>
        <button type="button" className="ghost-button" onClick={vm.reload}>
          Try again
        </button>
      </div>
    );
  }
  return (
    <section
      className={`qa-returned qa-mine qa-summary${highlightRequested ? ' qa-mine--focused' : ''}`}
      data-tone={vm.counts.returned > 0 ? 'returned' : 'checks'}
      aria-labelledby="qa-summary-title"
      data-testid="my-qa-items-summary"
    >
      <div className="qa-summary__head">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="qa-returned__heading"
          id="qa-summary-title"
        >
          Progress
          {vm.waiting ? null : (
            <span className="qa-mine__count">{vm.total}</span>
          )}
        </h2>
        <button
          type="button"
          className="ghost-button qa-summary__open"
          onClick={onOpenBoard}
        >
          Open the Board
        </button>
      </div>
      {vm.waiting ? (
        <IterationWaitingNotice text={vm.waiting} />
      ) : (
        <SummaryChips vm={vm} />
      )}
    </section>
  );
}
