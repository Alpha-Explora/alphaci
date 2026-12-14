'use client';

import { TonePill } from '../../items';
import {
  automationStages,
  listedFailures,
  stageCoverage,
  stageName,
  stageRunLabel,
  stageRunTone,
  unlistedFailuresNote,
} from '../../model/qa-automation-rules';
import type {
  QaAutomationStage,
  QaRunAutomationResult,
  QaStageResult,
  QaStageTests,
} from '../../model/qa-automation-types';
import { formatReportDate } from '../../model/qa-report-rules';

function testsCell(tests: QaStageTests | null) {
  if (!tests || tests.passed === null || tests.total === null) {
    return <span className="qa-report-muted">—</span>;
  }
  return (
    <>
      <span className="qa-report-auto__count">
        {tests.passed} / {tests.total}
      </span>
      {tests.failed ? (
        <span className="qa-report-table__sub qa-report-auto__failed">
          {tests.failed} failed
        </span>
      ) : null}
    </>
  );
}

function StageRow({
  stage,
  result,
}: Readonly<{ stage: QaAutomationStage; result: QaStageResult | null }>) {
  return (
    <tr>
      <th scope="row">
        <span className="qa-report-table__title">{stageName(stage)}</span>
        <span className="qa-report-table__sub">{stageCoverage(stage)}</span>
      </th>
      <td>
        {result ? (
          <TonePill
            tone={stageRunTone(result.status)}
            label={stageRunLabel(result.status)}
          />
        ) : (
          <span className="qa-report-muted">Not reported</span>
        )}
      </td>
      <td>{testsCell(result?.tests ?? null)}</td>
      <td>
        {result?.reportedAt ? (
          formatReportDate(result.reportedAt)
        ) : (
          <span className="qa-report-muted">—</span>
        )}
      </td>
    </tr>
  );
}

function StageFailures({ result }: Readonly<{ result: QaStageResult }>) {
  const failures = listedFailures(result.tests);
  const note = unlistedFailuresNote(result.tests);
  if (failures.length === 0 && !note) return null;
  return (
    <div className="qa-report-auto__failures">
      <h3 className="qa-report-auto__failures-title">
        {stageName(result.stage)} failures
        {failures.length > 0 ? ` (${failures.length} listed)` : ''}
      </h3>
      {failures.length > 0 ? (
        <ol className="qa-report-auto__list">
          {failures.map((failure, index) => (
            <li key={`${index}-${failure.name}`}>
              <code className="qa-report-auto__name">{failure.name}</code>
              {failure.message ? (
                <p className="qa-report-auto__message">{failure.message}</p>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
      {note ? <p className="qa-report-auto__note">{note}</p> : null}
    </div>
  );
}

export function AutomationTable({
  automation,
}: Readonly<{ automation: QaRunAutomationResult }>) {
  const stages = automationStages(automation);
  return (
    <>
      <div className="qa-report-table-wrap">
        <table className="qa-report-table qa-report-auto__table">
          <colgroup>
            <col className="qa-report-auto__col-stage" />
            <col className="qa-report-auto__col-status" />
            <col className="qa-report-auto__col-tests" />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Stage</th>
              <th scope="col">Status</th>
              <th scope="col">Tests passed</th>
              <th scope="col">Reported</th>
            </tr>
          </thead>
          <tbody>
            {stages.map(({ stage, result }) => (
              <StageRow key={stage} stage={stage} result={result} />
            ))}
          </tbody>
        </table>
      </div>
      {stages.map(({ stage, result }) =>
        result ? <StageFailures key={stage} result={result} /> : null,
      )}
    </>
  );
}
