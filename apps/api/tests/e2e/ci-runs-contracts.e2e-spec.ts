import type { z } from 'zod';

import {
  startApplication,
  type E2eApplication,
  type SignedInAgent,
} from './support/application';
import {
  CI_RUNS_CONTRACTS,
  ROUTE_CONTRACTS,
  type ContractRoute,
} from './support/contracts/routes';
import { required } from './support/database';

/*
 * The CI run responses declared in @alphaci/api-contracts, checked against
 * what the running API sends: the pipeline's reports grouped by run, which the
 * Runs screen reads, and a project's workflow runs. Run tracking is off unless
 * CI_RUN_TRACKING_ENABLED is set, and the local provider serves a fixture run
 * per workflow file only with CI_RUN_LOCAL_FIXTURES_ENABLED, which is what
 * gives the single-run route a run to answer for.
 */

const FLAGS = {
  CI_RUN_TRACKING_ENABLED: 'true',
  CI_RUN_LOCAL_FIXTURES_ENABLED: 'true',
} as const;

const exercised = new Set<ContractRoute>();

/** supertest's own message omits the body; the body says why a request failed. */
function expectStatus(status: number) {
  return (response: { status: number; body: unknown }): void => {
    if (response.status !== status) {
      throw new Error(
        `expected ${String(status)}, got ${String(response.status)}: ${JSON.stringify(response.body)}`,
      );
    }
  };
}

/** The body of `route`, checked against the contract declared for it. */
function conforms<Route extends ContractRoute>(
  route: Route,
  body: unknown,
): z.output<(typeof ROUTE_CONTRACTS)[Route]> {
  exercised.add(route);
  const result = ROUTE_CONTRACTS[route].safeParse(body);
  if (!result.success) {
    throw new Error(
      `${route}\n${JSON.stringify(result.error.issues, null, 2)}\nin ${JSON.stringify(body)}`,
    );
  }
  return result.data as z.output<(typeof ROUTE_CONTRACTS)[Route]>;
}

describe('CI run response contracts', () => {
  const repo = 'e2e-org/ci-run-contracts';
  const previousFlags: Record<string, string | undefined> = {};
  let e2e: E2eApplication;
  let agent: SignedInAgent;
  let projectId: string;
  let listedRunId: string;

  beforeAll(async () => {
    for (const [name, value] of Object.entries(FLAGS)) {
      previousFlags[name] = process.env[name];
      process.env[name] = value;
    }
    e2e = await startApplication();
    let userId: string;
    ({ agent, userId } = await e2e.signIn());

    const [project] = await e2e.query<{ id: string }>(
      `INSERT INTO projects.provisioned_projects
         (user_id, repo_full_name, template_id, service_name, workflow_path, status)
       VALUES ($1, $2, 'node-api', 'api', '.github/workflows/ci.yml', 'provisioned')
       RETURNING id`,
      [userId, repo],
    );
    projectId = required(project).id;

    // A passed access stage and a failed quality stage carrying figures,
    // per-tool checks and the failed jobs' output.
    await e2e.query(
      `INSERT INTO workflow.ci_run_reports
         (user_id, repo_full_name, branch, commit_sha, run_id, stage, status,
          results, friendly_messages, raw_logs, project_id)
       VALUES
         ($1, $2, 'dev', $3, 4100, 'access', 'success', '{}', '[]', NULL, $4),
         ($1, $2, 'dev', $3, 4101, 'quality', 'failure', $5, '[]', 'lint failed', $4)`,
      [
        userId,
        repo,
        'd'.repeat(40),
        projectId,
        JSON.stringify({
          tests: {
            passed: 3,
            failed: 1,
            total: 4,
            failures: [{ name: 'adds', message: 'expected 2' }],
          },
          coverage: { pct: 81, threshold: 80 },
          checks: [{ name: 'lint', conclusion: 'failure' }],
        }),
      ],
    );
  });

  afterAll(async () => {
    await e2e.close();
    for (const [name, value] of Object.entries(previousFlags)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it('GET /ci/runs groups the stored reports into one run', async () => {
    const response = conforms(
      'GET /api/v1/ci/runs',
      (
        await agent
          .get('/api/v1/ci/runs')
          .query({ repoFullName: repo })
          .expect(expectStatus(200))
      ).body,
    );
    const run = required(response.runs[0]);
    const quality = required(
      run.stages.find((stage) => stage.stage === 'quality'),
    );
    expect(quality.checks).toEqual([{ name: 'lint', conclusion: 'failure' }]);
    expect(quality.results?.tests?.failed).toBe(1);
  });

  it('GET /projects/:id/ci-runs lists a run per workflow file', async () => {
    const response = conforms(
      'GET /api/v1/projects/{id}/ci-runs',
      (
        await agent
          .get(`/api/v1/projects/${projectId}/ci-runs`)
          .expect(expectStatus(200))
      ).body,
    );
    expect(response.runs).toHaveLength(1);
    listedRunId = required(response.runs[0]).id;
  });

  it('GET /projects/:id/ci-runs/:runId returns a listed run', async () => {
    const runId = listedRunId;
    const run = conforms(
      'GET /api/v1/projects/{id}/ci-runs/{runId}',
      (
        await agent
          .get(`/api/v1/projects/${projectId}/ci-runs/${runId}`)
          .expect(expectStatus(200))
      ).body,
    );
    expect(run.id).toBe(runId);
  });

  it('POST /projects/:id/ci-runs/:runId/rerun says rerun is unavailable', async () => {
    const answer = conforms(
      'POST /api/v1/projects/{id}/ci-runs/{runId}/rerun',
      (
        await agent
          .post(`/api/v1/projects/${projectId}/ci-runs/any-run/rerun`)
          .expect(expectStatus(201))
      ).body,
    );
    expect(answer.enabled).toBe(false);
  });

  it('exercises every route it declares a contract for', () => {
    expect([...exercised].sort()).toEqual(
      Object.keys(CI_RUNS_CONTRACTS).sort(),
    );
  });
});
