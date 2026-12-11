/*
 * The shapes a stored CI run is returned in (GET /ci/runs). They are defined
 * once in @alphaci/api-contracts, which the web app imports too, and live
 * apart from CiReportsService so the report builder (ci-run-report.ts) can
 * describe a run without importing the service that builds it.
 *
 * `results` on a StageReport is what ingest stored, minus the per-tool list
 * `checks` carries and the `skipped` marker the status already reflects: see
 * CiResults in translate-results.ts.
 */
export type {
  RunGroup,
  RunsResponse,
  StageCheck,
  StageReport,
  StageResults,
} from '@alphaci/api-contracts';
