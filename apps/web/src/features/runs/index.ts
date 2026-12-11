export type {
  BranchRunGroup,
  ProjectRunGroup,
  RunGroup,
  RunOverallStatus,
  RunsResponse,
  RunsStatus,
  RunsSummary,
  StageReport,
} from './model/runs-types';

export {
  groupRunsByBranch,
  groupRunsByProject,
  summarizeRuns,
} from './model/runs-rules';

export {
  checkLabel,
  checkTone,
  summarizeChecks,
  checkSummaryLabel,
  plainFriendlyMessage,
  relativeTime,
} from './model/runs-presentation';
export type { CheckSummary, CheckTone } from './model/runs-presentation';

export { parseJobLog } from './model/job-log-sections';
export type {
  JobLogLine,
  JobLogSection,
  JobLogSeverity,
} from './model/job-log-sections';
export { summarizeJobLog, toolResultForSection } from './model/tool-results';
export type { ToolOutcome, ToolResult } from './model/tool-results';
export type * from './data/runs-api';
