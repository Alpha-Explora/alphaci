export interface RunDiagnosis {
  title: string;
  message: string;
  isFailure: boolean;
}

export interface RunDiagnosisInput {
  status: string;
  conclusion: string | null;
}

export function diagnoseRunWithoutJobs(run: RunDiagnosisInput): RunDiagnosis {
  if (run.status !== 'completed') {
    return {
      title: 'No jobs yet',
      message:
        'This run has not started its jobs. They appear here once GitHub schedules them.',
      isFailure: false,
    };
  }

  if (run.conclusion === 'cancelled') {
    return {
      title: 'Cancelled before starting',
      message: 'This run was cancelled before any job began.',
      isFailure: false,
    };
  }

  if (run.conclusion === 'skipped') {
    return {
      title: 'Skipped',
      message:
        'Every job in this run was skipped, usually because no branch condition matched.',
      isFailure: false,
    };
  }

  if (run.conclusion === 'failure' || run.conclusion === 'startup_failure') {
    return {
      title: 'The workflow was rejected before it ran',
      message:
        'This run finished without starting a single job, which means GitHub refused the workflow file itself. The usual causes are a referenced workflow it cannot resolve, a secret the called workflow does not declare, or invalid YAML. Nothing ran, so there are no logs to show here; a team lead should check the workflow file.',
      isFailure: true,
    };
  }

  return {
    title: 'No jobs',
    message: 'This run recorded no jobs.',
    isFailure: false,
  };
}
