'use client';

import './automation.css';

import { useId } from 'react';

import { TestCaseList } from '@/features/runs/test-report';

import { TonePill } from '../../items';
import {
  automationStages,
  failuresToggleLabel,
  listedFailures,
  stageCoverage,
  stageMissingLine,
  stageName,
  stageNoCountsLine,
  stagePassShare,
  stageRunLabel,
  stageRunTone,
  stageTestCases,
  stageTestsLabel,
  unlistedFailuresNote,
} from '../../model/qa-automation-rules';
import type {
  QaAutomationStage,
  QaRunAutomationResult,
  QaStageResult,
  QaStageTests,
} from '../../model/qa-automation-types';
import {
  liveWaitingConfirmation,
  type LiveConfirmationMode,
} from '../../model/playwright-live-rules';
import { formatReportDate } from '../../model/qa-report-rules';
import { agoLabel } from '../../model/qa-run-rules';
import type { AutomationDispatchControls } from '../view-models/use-project-automation-view-model';
import { useDisclosure } from '../view-models/use-remembered-flag';
import {
  ChevronDownIcon,
  CrossIcon,
  PlayIcon,
  WarningIcon,
} from './studio-icons';

function StageFigures({ result }: Readonly<{ result: QaStageResult }>) {
  const { tests } = result;
  const label = stageTestsLabel(tests);
  const share = stagePassShare(tests);
  if (!label) {
    const line = stageNoCountsLine(result);
    return (
      <span
        className={
          line.isReason ? 'qa-auto-stage__reason' : 'qa-auto-stage__none'
        }
        title={line.text}
      >
        {line.text}
      </span>
    );
  }
  return (
    <span className="qa-auto-stage__figures">
      <span className="qa-auto-stage__count">{label}</span>
      {share === null ? null : (
        <span className="qa-auto-stage__bar" aria-hidden="true">
          <span
            className="qa-auto-stage__fill"
            style={{ width: `${share}%` }}
          />
        </span>
      )}
    </span>
  );
}

function FailureList({
  id,
  stage,
  tests,
  hidden,
}: Readonly<{
  id: string;
  stage: QaAutomationStage;
  tests: QaStageTests | null;
  hidden: boolean;
}>) {
  const failures = listedFailures(tests);
  const note = unlistedFailuresNote(tests);
  if (failures.length === 0 && !note) return null;
  return (
    <div
      id={id}
      className="qa-auto-failures"
      hidden={failures.length > 0 && hidden}
    >
      {failures.length > 0 ? (
        <ol
          className="qa-auto-failures__list"
          aria-label={`${stageName(stage)} failures`}
        >
          {failures.map((failure, index) => (
            <li key={`${index}-${failure.name}`} className="qa-auto-failure">
              <CrossIcon />
              <div className="qa-auto-failure__body">
                <code className="qa-auto-failure__name">{failure.name}</code>
                {failure.message ? (
                  <p
                    className="qa-auto-failure__message"
                    title={failure.message}
                  >
                    {failure.message}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      ) : null}
      {note ? <p className="qa-auto-failures__note">{note}</p> : null}
    </div>
  );
}

interface FailuresDisclosure {
  id: string;
  open: boolean;
  onToggle: () => void;
}

function FailedToggle({
  tests,
  disclosure,
}: Readonly<{
  tests: QaStageTests | null;
  disclosure: FailuresDisclosure | null;
}>) {
  const failed = tests?.failed ?? 0;
  const toggleLabel = disclosure
    ? failuresToggleLabel(tests, disclosure.open)
    : null;
  if (!toggleLabel || !disclosure)
    return failed > 0 ? (
      <span className="qa-auto-stage__failed">{failed} failed</span>
    ) : null;
  const listed = listedFailures(tests).length;
  return (
    <button
      type="button"
      className="qa-auto-stage__failed qa-auto-stage__toggle"
      aria-expanded={disclosure.open}
      aria-controls={disclosure.id}
      title={toggleLabel}
      onClick={disclosure.onToggle}
    >
      {failed > 0
        ? `${failed} failed`
        : `${listed} ${listed === 1 ? 'failure' : 'failures'}`}
      <span className="sr-only">{` — ${toggleLabel.toLowerCase()}`}</span>
      <ChevronDownIcon />
    </button>
  );
}

function StageMeta({
  result,
  disclosure,
}: Readonly<{ result: QaStageResult; disclosure: FailuresDisclosure | null }>) {
  const ago = agoLabel(result.reportedAt);
  return (
    <p className="qa-auto-stage__meta">
      <StageFigures result={result} />
      <FailedToggle tests={result.tests} disclosure={disclosure} />
      {ago ? (
        <span>
          <span className="sr-only">Reported </span>
          <time
            dateTime={result.reportedAt ?? undefined}
            title={`Reported ${formatReportDate(result.reportedAt)}`}
          >
            {ago}
          </time>
        </span>
      ) : null}
    </p>
  );
}

function StageCard({ result }: Readonly<{ result: QaStageResult }>) {
  const headingId = useId();
  const failuresId = useId();
  const [open, toggle] = useDisclosure();
  const tone = stageRunTone(result.status);
  const cases = stageTestCases(result.tests);
  return (
    <article
      className={`qa-auto-stage qa-auto-stage--${tone}`}
      aria-labelledby={headingId}
    >
      <div className="qa-auto-stage__row">
        <h4 id={headingId} className="qa-auto-stage__title">
          {stageName(result.stage)}
          <span className="qa-auto-stage__coverage">
            {' '}
            — {stageCoverage(result.stage)}
          </span>
        </h4>
        <TonePill tone={tone} label={stageRunLabel(result.status)} />
      </div>
      <StageMeta
        result={result}
        disclosure={cases ? null : { id: failuresId, open, onToggle: toggle }}
      />
      {cases ? (
        <TestCaseList
          cases={cases}
          total={result.tests?.total}
          label={`${stageName(result.stage)} tests`}
          foldable
        />
      ) : (
        <FailureList
          id={failuresId}
          stage={result.stage}
          tests={result.tests}
          hidden={!open}
        />
      )}
    </article>
  );
}

function StageMissing({
  stage,
  commitSha,
  upstream,
}: Readonly<{
  stage: QaAutomationStage;
  commitSha: string | null;
  upstream: QaStageResult | null;
}>) {
  return (
    <p className="qa-auto-stage qa-auto-stage--missing">
      <span className="qa-auto-stage__title">
        {stageName(stage)}
        <span className="qa-auto-stage__coverage">
          {' '}
          — {stageCoverage(stage)}
        </span>
      </span>
      <span className="qa-auto-stage__none">
        {stageMissingLine(stage, commitSha, upstream)}
      </span>
    </p>
  );
}

function runButtonLabel(vm: AutomationDispatchControls): string {
  if (vm.status === 'dispatching') return 'Starting…';
  return vm.status === 'watching' || vm.status === 'dispatched'
    ? 'Run Playwright again'
    : 'Run Playwright';
}

export function RunPlaywrightButton({
  vm,
  reasonId,
}: Readonly<{ vm: AutomationDispatchControls; reasonId: string }>) {
  if (!vm.canDispatch) return null;
  return (
    <button
      type="button"
      className="qa-auto__run"
      disabled={vm.status === 'dispatching' || vm.blockedReason !== null}
      aria-describedby={vm.blockedReason ? reasonId : undefined}
      onClick={() => void vm.dispatch()}
    >
      <PlayIcon />
      {runButtonLabel(vm)}
    </button>
  );
}

export function DispatchReason({
  vm,
  id,
}: Readonly<{ vm: AutomationDispatchControls; id: string }>) {
  if (!vm.canDispatch || !vm.blockedReason) return null;
  return (
    <p id={id} className="qa-auto__reason">
      {vm.blockedReason}
    </p>
  );
}

function DispatchFailureList({
  lines,
  lead,
}: Readonly<{ lines: string[]; lead?: string }>) {
  if (lines.length === 0) return null;
  return (
    <div className="qa-auto__failures">
      {lead ? <p className="qa-auto__failures-lead">{lead}</p> : null}
      <ul>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

function confirmationLine(
  vm: AutomationDispatchControls,
  live: LiveConfirmationMode,
): { text: string; watching: boolean } | null {
  if (!vm.confirmation || live === 'hidden') return null;
  if (live === 'waiting')
    return { text: liveWaitingConfirmation(vm.confirmation), watching: true };
  return { text: vm.confirmation, watching: vm.status === 'watching' };
}

function Confirmation({
  line,
  live,
}: Readonly<{
  line: { text: string; watching: boolean };
  live: LiveConfirmationMode;
}>) {
  return (
    <p className="qa-auto__confirm">
      <span
        className="qa-auto__pulse"
        data-watching={line.watching ? 'true' : 'false'}
        aria-hidden="true"
      />
      <span>
        {line.text}
        {line.watching && live === 'as-is' ? (
          <span className="qa-auto__watching"> Checking every 20 seconds.</span>
        ) : null}
      </span>
    </p>
  );
}

export function DispatchFeedback({
  vm,
  live = 'as-is',
}: Readonly<{ vm: AutomationDispatchControls; live?: LiveConfirmationMode }>) {
  const line = confirmationLine(vm, live);
  return (
    <>
      <div className="qa-auto__live" role="status" aria-live="polite">
        {line ? <Confirmation line={line} live={live} /> : null}
        {vm.warning ? (
          <p className="qa-auto__warning">
            <WarningIcon />
            <span>{vm.warning}</span>
          </p>
        ) : null}
        <DispatchFailureList lines={vm.failures} lead="Not started in:" />
      </div>
      {vm.error ? (
        <div className="qa-inline-alert qa-auto__error" role="alert">
          <p>{vm.error.message}</p>
          <DispatchFailureList lines={vm.error.failures} />
          {vm.error.signIn ? (
            <a className="ghost-button qa-auto__signin" href={vm.signInHref}>
              Sign in again
            </a>
          ) : null}
          <button type="button" className="qa-text-button" onClick={vm.dismiss}>
            Dismiss
          </button>
        </div>
      ) : null}
    </>
  );
}

export function AutomationStages({
  automation,
  commitSha,
  stages,
}: Readonly<{
  automation: QaRunAutomationResult;
  commitSha: string | null;
  stages?: ReadonlyArray<QaAutomationStage>;
}>) {
  const shown = automationStages(automation).filter(
    ({ stage }) => !stages || stages.includes(stage),
  );
  return (
    <div className="qa-auto__stages">
      {shown.map(({ stage, result }) =>
        result ? (
          <StageCard key={stage} result={result} />
        ) : (
          <StageMissing
            key={stage}
            stage={stage}
            commitSha={commitSha}
            upstream={automation.quality}
          />
        ),
      )}
    </div>
  );
}
