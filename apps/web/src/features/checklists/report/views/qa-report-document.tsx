'use client';

import type { ReactNode } from 'react';

import { itemStatusLabel } from '../../model/qa-run-rules';
import {
  percentFloor,
  reportStateLabel,
  reportVerdictLabel,
  reportVerdictTone,
  summaryBreakdown,
} from '../../model/qa-report-rules';
import type { QaReportSummary } from '../../model/qa-report-types';
import { LockIcon, PulseIcon } from './report-icons';

export function ReportSection({
  id,
  number,
  title,
  children,
}: Readonly<{
  id: string;
  number: string;
  title: string;
  children: ReactNode;
}>) {
  return (
    <section className="qa-report-section" aria-labelledby={id}>
      <header className="qa-report-section__head">
        <span className="qa-report-section__num" aria-hidden="true">
          {number}
        </span>
        <h2 id={id} className="qa-report-section__title">
          {title}
        </h2>
      </header>
      {children}
    </section>
  );
}

export function Meta({
  label,
  children,
}: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="qa-report-meta__cell">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function VerdictStamp({
  report,
}: Readonly<{ report: { summary: QaReportSummary } }>) {
  const verdict = report.summary.verdict;
  return (
    <div
      className={`qa-report-stamp qa-report-stamp--${reportVerdictTone(verdict)}`}
    >
      <span className="qa-report-stamp__label">Verdict</span>
      <span className="qa-report-stamp__value">
        {reportVerdictLabel(verdict)}
      </span>
    </div>
  );
}

export function StateNote({ frozen }: Readonly<{ frozen: boolean }>) {
  return (
    <p
      className={`qa-report-state-note qa-report-state-note--${frozen ? 'frozen' : 'live'}`}
    >
      {frozen ? <LockIcon /> : <PulseIcon />}
      <strong>{reportStateLabel(frozen)}</strong>
      <span>
        {frozen
          ? 'Results are the copy recorded when the run was signed off; later edits to the checklist are not reflected.'
          : 'Results can still change while the run is open. Export again before relying on this copy.'}
      </span>
    </p>
  );
}

function CompletionBar({
  report,
}: Readonly<{ report: { summary: QaReportSummary } }>) {
  const { summary } = report;
  const breakdown = summaryBreakdown(summary);
  const label = breakdown.length
    ? breakdown
        .map(
          (entry) =>
            `${entry.count} ${itemStatusLabel(entry.status).toLowerCase()}`,
        )
        .join(', ')
    : 'No items';
  return (
    <>
      <div className="qa-report-bar" role="img" aria-label={label}>
        {breakdown.map((entry) => (
          <span
            key={entry.status}
            className={`qa-report-bar__segment qa-report-bar__segment--${entry.status}`}
            style={{
              width: `${(entry.count / Math.max(1, summary.totalItems)) * 100}%`,
            }}
          />
        ))}
      </div>
      <ul className="qa-report-legend" aria-hidden="true">
        {breakdown.map((entry) => (
          <li key={entry.status}>
            <span
              className={`qa-report-legend__swatch qa-report-bar__segment--${entry.status}`}
            />
            {itemStatusLabel(entry.status)} <strong>{entry.count}</strong>
          </li>
        ))}
      </ul>
    </>
  );
}

function SummaryFact({
  label,
  value,
  tone,
}: Readonly<{ label: string; value: number; tone: 'danger' | 'warning' }>) {
  return (
    <div
      className={`qa-report-fact${value > 0 ? ` qa-report-fact--${tone}` : ''}`}
    >
      <span className="qa-report-fact__value">{value}</span>
      <span className="qa-report-fact__label">{label}</span>
    </div>
  );
}

export function ExecutiveSummary({
  report,
}: Readonly<{ report: { summary: QaReportSummary } }>) {
  const { summary } = report;
  return (
    <ReportSection id="qa-report-summary" number="01" title="Executive summary">
      <div className="qa-report-summary">
        <div className="qa-report-summary__completion">
          <p className="qa-report-summary__label">Completion</p>
          <p className="qa-report-summary__figure">
            <span className="qa-report-summary__big">
              {summary.passed} / {summary.totalItems}
            </span>{' '}
            passed{' '}
            <span className="qa-report-summary__pct">
              ({percentFloor(summary.passed, summary.totalItems)}%)
            </span>
          </p>
          <CompletionBar report={report} />
        </div>
        <div className="qa-report-summary__facts">
          <SummaryFact
            label="Open defects"
            value={summary.openDefects}
            tone="warning"
          />
          <SummaryFact
            label="Blockers"
            value={summary.blockers}
            tone="danger"
          />
        </div>
      </div>
    </ReportSection>
  );
}
