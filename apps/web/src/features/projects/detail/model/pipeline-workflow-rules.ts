import type { StageReport, WorkflowFileMetadata } from '@/shared/api/contracts';

import {
  githubStatusChip,
  workflowRunLabel,
  type LabelledRun,
  type LiveRunState,
  type StageEntry,
  type VerdictTone,
} from './pipeline-run-card-rules';

export interface WorkflowRunFacts extends LabelledRun, LiveRunState {
  workflowPath: string | null;
}

export interface WorkflowRow<T extends WorkflowRunFacts> {
  key: string;
  label: string;
  run: T | null;
  tone: VerdictTone;
  state: string;
}

export function requiredWorkflows(
  files: readonly WorkflowFileMetadata[],
): WorkflowFileMetadata[] {
  return files.filter(({ stage }) => stage !== 'promote');
}

function isRunOf(
  run: WorkflowRunFacts,
  file: WorkflowFileMetadata,
  stages: readonly StageReport[],
): boolean {
  if (run.workflowPath) return run.workflowPath === file.path;
  return (
    run.name === file.name ||
    stages.some((stage) => stage.stage === file.stage && stage.runId === run.id)
  );
}

export function workflowRows<T extends WorkflowRunFacts>(
  runs: readonly T[],
  files: readonly WorkflowFileMetadata[],
  entries: readonly StageEntry[],
): WorkflowRow<T>[] {
  const stages = entries.map(({ stage }) => stage);
  const listed = new Set<T>();
  const rowOf = (run: T, label: string): WorkflowRow<T> => {
    listed.add(run);
    const { tone, label: state } = githubStatusChip(run.status, run.conclusion);
    return { key: `run-${String(run.id)}`, label, run, tone, state };
  };
  const required = requiredWorkflows(files).flatMap((file) => {
    const own = runs.filter(
      (run) => !listed.has(run) && isRunOf(run, file, stages),
    );
    if (own.length > 0) return own.map((run) => rowOf(run, file.name));
    const verdict = entries.find(
      ({ stage }) => stage.stage === file.stage,
    )?.verdict;
    return [
      {
        key: file.path,
        label: file.name,
        run: null,
        tone: verdict?.tone ?? ('muted' as const),
        state: verdict?.label ?? 'No result',
      },
    ];
  });
  const others = runs
    .filter((run) => !listed.has(run))
    .map((run) => rowOf(run, workflowRunLabel(run, stages)));
  return [...required, ...others];
}
