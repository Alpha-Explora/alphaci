import type {
  QaProjectReportDefect,
  QaProjectReportRepository,
  QaProjectReportWire,
} from '@/shared/api/contracts';

import type { ProjectQaRun } from './project-run-types';

export type { QaProjectReportDefect, QaProjectReportRepository };

export interface QaProjectReport extends Omit<
  QaProjectReportWire,
  'run' | 'automatedResults'
> {
  run: ProjectQaRun;
}
