import { conflict } from '#kernel/http/coded-errors';

export function assertPipelineSetUp(project: { status?: string }): void {
  if (project.status !== 'connected') return;
  throw conflict(
    'PIPELINE_NOT_SET_UP',
    'Set up the pipeline for this repository first.',
  );
}
