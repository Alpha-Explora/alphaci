'use client';

import { relativeTime } from '@/features/runs';
import type { WorkflowFileMetadata } from '@/shared/api/contracts';

import {
  headlineChipLabel,
  headlineTone,
  stageEntries,
} from '../../model/pipeline-run-card-rules';
import { workflowRows } from '../../model/pipeline-workflow-rules';
import type { BranchRunSection } from '../../model/runs-by-branch';
import {
  commitHeadline,
  type CommitRunGroup,
} from '../../model/runs-by-commit';
import type { WorkflowRunSummary } from '../../view-models/use-pipeline-runs-view-model';
import { VerdictIcon } from './pipeline-glyphs';

export interface CommitChoice {
  branch: string;
  commitSha: string;
}

function CommitButton({
  commit,
  title,
  files,
  chosen,
  onChoose,
}: Readonly<{
  commit: CommitRunGroup<WorkflowRunSummary>;
  title: string | null;
  files: readonly WorkflowFileMetadata[];
  chosen: boolean;
  onChoose: () => void;
}>) {
  const headline = commitHeadline(commit);
  const { latest } = commit;
  const rows = workflowRows(
    commit.runs,
    files,
    stageEntries(commit.report?.stages ?? [], commit.runs),
  );
  const shortSha = commit.commitSha.slice(0, 7);
  return (
    <li>
      <button
        type="button"
        className="pipe-pick"
        data-commit-pick
        data-tone={headlineTone(headline.tone)}
        aria-current={chosen || undefined}
        onClick={onChoose}
      >
        <span className="pipe-pick__head">
          <span className="pipe-pick__title">
            {title ?? `Commit ${shortSha}`}
          </span>
          <span className="pipe-pick__state">
            {headlineChipLabel(headline.label)}
          </span>
        </span>
        <span className="pipe-pick__meta">
          {title ? <code>{shortSha}</code> : null}
          {latest.actor ? <span>{latest.actor}</span> : null}
          <span>{relativeTime(latest.createdAt)}</span>
        </span>
        <span className="pipe-pick__marks">
          {rows.map((row) => (
            <span
              key={row.key}
              className="pipe-mark"
              data-tone={row.tone}
              title={`${row.label}: ${row.state}`}
            >
              <VerdictIcon tone={row.tone} />
              <span className="sr-only">
                {row.label}: {row.state}.
              </span>
            </span>
          ))}
        </span>
      </button>
    </li>
  );
}

export function CommitList({
  sections,
  titles,
  files,
  choice,
  headings,
  onChoose,
}: Readonly<{
  sections: readonly BranchRunSection<WorkflowRunSummary>[];
  titles: ReadonlyMap<string, string | null>;
  files: readonly WorkflowFileMetadata[];
  choice: CommitChoice | null;
  headings: boolean;
  onChoose: (choice: CommitChoice) => void;
}>) {
  return (
    <nav className="pipe-list" aria-label="Commits">
      {sections.map(({ branch, commits }) => (
        <section
          key={branch}
          className="ws-runsection"
          aria-label={`${branch} branch`}
        >
          {headings ? <h3 className="pipe-list__branch">{branch}</h3> : null}
          {commits.length === 0 ? (
            <p className="ws-runsection__empty">
              Nothing has run on this branch yet.
            </p>
          ) : (
            <ul>
              {commits.map((commit) => (
                <CommitButton
                  key={commit.commitSha}
                  commit={commit}
                  title={titles.get(commit.commitSha) ?? null}
                  files={files}
                  chosen={
                    choice?.branch === branch &&
                    choice.commitSha === commit.commitSha
                  }
                  onChoose={() =>
                    onChoose({ branch, commitSha: commit.commitSha })
                  }
                />
              ))}
            </ul>
          )}
        </section>
      ))}
    </nav>
  );
}
