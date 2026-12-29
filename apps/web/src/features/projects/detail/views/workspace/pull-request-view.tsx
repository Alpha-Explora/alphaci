'use client';

import { PersonName } from '@/features/people/names';
import type { AppRole } from '@/shared/api/contracts';

import {
  changeTotals,
  filesLabel,
  pullRequestState,
  STATE_LABELS,
} from '../../model/pull-request-view-rules';
import { usePullRequestFilesViewModel } from '../../view-models/use-pull-requests-view-model';
import { usePullRequestChecksViewModel } from '../../view-models/use-pull-request-checks-view-model';
import {
  usePullRequestReviewViewModel,
  type PullRequestDetail,
  type PullRequestDetailResponse,
  type PullRequestReviewViewModel,
} from '../../view-models/use-pull-request-review-view-model';
import { DevLeadReview } from './dev-lead-review';
import { DiffView } from './diff-view';
import { ChecksList, ChecksOverview } from './pull-request-checks';
import { StateIcon } from './pull-request-glyphs';
import { PullRequestMerge } from './pull-request-merge';
import { WorkspaceError, WorkspaceLoading } from './workspace-states';

export function PullRequestView({
  projectId,
  pullNumber,
  appRole,
  onBack,
  onMerged,
  onOpenPoStudio,
}: Readonly<{
  projectId: string;
  pullNumber: number;
  appRole?: AppRole;
  onBack: () => void;
  onMerged: (pullNumber: number) => void;
  onOpenPoStudio?: () => void;
}>) {
  const vm = usePullRequestReviewViewModel({
    projectId,
    pullNumber,
    enabled: true,
    onMerged,
  });
  const { detail } = vm;

  return (
    <article className="pull-view">
      <button type="button" className="pull-back" onClick={onBack}>
        <span aria-hidden="true">←</span> Pull requests
      </button>
      {vm.status === 'error' ? (
        <>
          <WorkspaceError
            message={vm.error ?? 'This pull request could not be read.'}
            onRetry={vm.reload}
          />
          <PullRequestFiles projectId={projectId} pullNumber={pullNumber} />
        </>
      ) : detail ? (
        <LoadedPullRequest
          projectId={projectId}
          detail={detail}
          vm={vm}
          appRole={appRole}
          onOpenPoStudio={onOpenPoStudio}
        />
      ) : (
        <WorkspaceLoading rows={4} />
      )}
    </article>
  );
}

function LoadedPullRequest({
  projectId,
  detail,
  vm,
  appRole,
  onOpenPoStudio,
}: Readonly<{
  projectId: string;
  detail: PullRequestDetailResponse;
  vm: PullRequestReviewViewModel;
  appRole?: AppRole;
  onOpenPoStudio?: () => void;
}>) {
  const checks = usePullRequestChecksViewModel(detail.checks);
  return (
    <>
      <header className="pull-top">
        <PullRequestTitle pr={detail.pullRequest} />
        <ChecksOverview vm={checks} unavailable={detail.checksUnavailable} />
      </header>
      <div className="pull-layout">
        <aside className="pull-side" aria-label="Decision">
          <DevLeadReview detail={detail} vm={vm} />
          <PullRequestMerge
            detail={detail}
            vm={vm}
            appRole={appRole}
            onOpenPoStudio={onOpenPoStudio}
          />
        </aside>
        <div className="pull-main">
          <ChecksList projectId={projectId} vm={checks} />
          <ConflictFiles detail={detail} />
          <PullRequestFiles
            projectId={projectId}
            pullNumber={detail.pullRequest.number}
            totals={detail.pullRequest}
          />
        </div>
      </div>
    </>
  );
}

function PullRequestTitle({ pr }: Readonly<{ pr: PullRequestDetail }>) {
  const state = pullRequestState(pr);
  return (
    <div className="pull-head">
      <h3>
        {pr.title} <span>#{pr.number}</span>
      </h3>
      <p>
        <StateIcon state={state} />
        <strong>{STATE_LABELS[state]}</strong>
        <span>
          <code>{pr.headRef}</code> into <code>{pr.baseRef}</code>
          {pr.author ? (
            <>
              , by <PersonName login={pr.author} />
            </>
          ) : null}
        </span>
      </p>
    </div>
  );
}

function PullRequestFiles({
  projectId,
  pullNumber,
  totals,
}: Readonly<{
  projectId: string;
  pullNumber: number;
  totals?: PullRequestDetail;
}>) {
  const { files, error, retry } = usePullRequestFilesViewModel({
    projectId,
    pullNumber,
  });
  if (error) return <WorkspaceError message={error} onRetry={retry} />;
  if (!files) return <WorkspaceLoading rows={3} />;
  if (files.length === 0) return <p className="pull-none">No files changed.</p>;
  const { count, additions, deletions } = changeTotals(files, totals);
  return (
    <section aria-label="Files changed">
      <DiffView
        files={files}
        truncated={count > files.length}
        heading={
          <h4 className="pull-title">
            {filesLabel(count)}{' '}
            <span className="pull-counts">
              <span className="ws-add">+{additions}</span>{' '}
              <span className="ws-del">−{deletions}</span>
            </span>
          </h4>
        }
      />
    </section>
  );
}

function ConflictFiles({
  detail,
}: Readonly<{ detail: PullRequestDetailResponse }>) {
  const conflicts = detail.conflicts;
  if (!conflicts || detail.pullRequest.merged) return null;
  const { baseRef, headRef } = detail.pullRequest;
  return (
    <section className="pull-conflicts" role="note" aria-label="Conflicts">
      <h4 className="pull-title">
        {conflicts.files.length > 0
          ? `Changed on both ${headRef} and ${baseRef}`
          : 'No file was changed on both sides'}
      </h4>
      {conflicts.files.length > 0 ? (
        <ul>
          {conflicts.files.map((file) => (
            <li key={file.path}>
              <code>{file.path}</code> ({file.headChanges} lines here,{' '}
              {file.baseChanges} on {baseRef})
            </li>
          ))}
        </ul>
      ) : null}
      {conflicts.truncated ? (
        <p className="ws-hint">
          GitHub listed only part of a large comparison.
        </p>
      ) : null}
      <ol>
        <li>
          Merge <code>{baseRef}</code> into <code>{headRef}</code> locally.
        </li>
        <li>Resolve the conflicts in the files above, then commit.</li>
        <li>
          Push <code>{headRef}</code>. This pull request updates by itself.
        </li>
      </ol>
    </section>
  );
}
