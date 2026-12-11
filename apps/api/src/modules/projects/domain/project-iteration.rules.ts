import type { ProjectIterationStatus } from '../application/qa-checklists/project-iterations.contracts';

export function isIterationWritable(status: ProjectIterationStatus): boolean {
  return status === 'active';
}

export function canStartNextIteration(input: {
  mayManage: boolean;
  hasActiveIteration: boolean;
}): boolean {
  return input.mayManage && !input.hasActiveIteration;
}
