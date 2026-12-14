import type {
  ProjectRunFailureEntry,
  RunFailureLogResponse,
} from '../../../../../src/shared/api/contracts';

export type FailureLogInput = Partial<Omit<RunFailureLogResponse, 'failures'>> &
  Pick<RunFailureLogResponse, 'available'> & {
    failures?: ProjectRunFailureEntry[];
  };

export function failureLog(input: FailureLogInput): RunFailureLogResponse {
  if (input.failures) return { ...input, failures: input.failures };
  if (!input.available) return { ...input, failures: [] };
  const entry: ProjectRunFailureEntry = {
    jobId: input.jobId ?? 1,
    jobName: input.jobName ?? 'Failed job',
    lines: input.lines ?? [],
    truncated: input.truncated ?? false,
    foundErrorMarker: input.foundErrorMarker ?? false,
    ...(input.stepName && { stepName: input.stepName }),
    ...(input.jobUrl && { jobUrl: input.jobUrl }),
    ...(input.hint && { hint: input.hint }),
  };
  return { ...input, jobId: entry.jobId, failures: [entry] };
}
