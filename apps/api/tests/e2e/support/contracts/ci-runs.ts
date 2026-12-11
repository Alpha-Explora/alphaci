import type {
  ProjectCiRun,
  ProjectCiRunRerunResponse,
  ProjectCiRunsResponse,
  RunsResponse,
} from '@alphaci/api-contracts';
import { z } from 'zod';

/*
 * Runtime schemas for the CI run responses declared in @alphaci/api-contracts:
 * the pipeline's reports grouped by run (GET /ci/runs) and a project's
 * workflow runs. As in hierarchy.ts, strictObject fails a response that sends
 * an undeclared field, and Matches fails the compile when a schema and its
 * type stop describing the same shape. Optional fields use exactOptional:
 * the API compiles with exactOptionalPropertyTypes, so a field that is absent
 * is never present as `undefined`.
 */

type Matches<Schema extends z.ZodType, Contract> =
  z.output<Schema> extends Contract
    ? Contract extends z.output<Schema>
      ? true
      : never
    : never;

const timestamp = z.iso.datetime({ offset: true });

const FriendlyMessageSchema = z.strictObject({
  severity: z.enum(['info', 'warning', 'error', 'success']),
  title: z.string(),
  detail: z.string(),
  hint: z.string(),
  items: z
    .array(
      z.strictObject({ label: z.string(), sub: z.string().exactOptional() }),
    )
    .exactOptional(),
});

const StageCheckSchema = z.strictObject({
  name: z.string(),
  conclusion: z.string(),
  startedAt: z.string().exactOptional(),
  completedAt: z.string().exactOptional(),
});

const TestCaseSchema = z.strictObject({
  title: z.string(),
  file: z.string().exactOptional(),
  line: z.number().exactOptional(),
  project: z.string().exactOptional(),
  status: z.enum(['passed', 'failed', 'flaky', 'skipped']),
  durationMs: z.number().exactOptional(),
  retries: z.number().exactOptional(),
  description: z.string().exactOptional(),
  notes: z
    .array(z.strictObject({ type: z.string(), text: z.string() }))
    .exactOptional(),
  steps: z
    .array(
      z.strictObject({
        title: z.string(),
        durationMs: z.number().exactOptional(),
        failed: z.boolean().exactOptional(),
      }),
    )
    .exactOptional(),
  error: z
    .strictObject({ message: z.string(), location: z.string().exactOptional() })
    .exactOptional(),
});

const StageResultsSchema = z.strictObject({
  tests: z
    .strictObject({
      passed: z.number(),
      failed: z.number(),
      total: z.number(),
      failures: z
        .array(
          z.strictObject({
            name: z.string(),
            message: z.string().exactOptional(),
          }),
        )
        .exactOptional(),
      passes: z.array(z.string()).exactOptional(),
      cases: z.array(TestCaseSchema).exactOptional(),
    })
    .exactOptional(),
  coverage: z
    .strictObject({ pct: z.number(), threshold: z.number() })
    .exactOptional(),
  lint: z
    .strictObject({
      errors: z.number(),
      warnings: z.number(),
      issues: z
        .array(
          z.strictObject({
            rule: z.string().exactOptional(),
            file: z.string().exactOptional(),
            line: z.number().exactOptional(),
            message: z.string().exactOptional(),
          }),
        )
        .exactOptional(),
    })
    .exactOptional(),
  security: z
    .strictObject({
      high: z.number(),
      critical: z.number(),
      items: z
        .array(
          z.strictObject({
            package: z.string().exactOptional(),
            id: z.string().exactOptional(),
            title: z.string().exactOptional(),
            severity: z.string().exactOptional(),
          }),
        )
        .exactOptional(),
    })
    .exactOptional(),
  findings: z
    .strictObject({
      secrets: z.number().exactOptional(),
      forbiddenLicenses: z.number().exactOptional(),
      sbomComponents: z.number().exactOptional(),
      undeterminedLicenses: z.number().exactOptional(),
      secretItems: z
        .array(
          z.strictObject({
            rule: z.string().exactOptional(),
            file: z.string().exactOptional(),
            line: z.number().exactOptional(),
          }),
        )
        .exactOptional(),
      licenseItems: z
        .array(
          z.strictObject({
            package: z.string().exactOptional(),
            version: z.string().exactOptional(),
            license: z.string().exactOptional(),
          }),
        )
        .exactOptional(),
    })
    .exactOptional(),
  sonar: z
    .strictObject({
      gate: z.string().exactOptional(),
      blockedBy: z.string().exactOptional(),
      failedConditions: z
        .array(
          z.strictObject({
            metric: z.string(),
            status: z.string().exactOptional(),
            actual: z.string().exactOptional(),
            threshold: z.string().exactOptional(),
          }),
        )
        .exactOptional(),
      measures: z.record(z.string(), z.string()).exactOptional(),
      issues: z
        .array(
          z.strictObject({
            rule: z.string(),
            severity: z.string().exactOptional(),
            type: z.string().exactOptional(),
            message: z.string(),
            file: z.string().exactOptional(),
            line: z.number().exactOptional(),
          }),
        )
        .exactOptional(),
    })
    .exactOptional(),
});

const StageReportSchema = z.strictObject({
  stage: z.enum(['access', 'quality', 'package', 'verify']),
  status: z.enum([
    'success',
    'failure',
    'running',
    'cancelled',
    'pending',
    'blocked',
    'stalled',
    'not_applicable',
  ]),
  runId: z.number().int(),
  friendlyMessages: z.array(FriendlyMessageSchema),
  githubRunUrl: z.string(),
  updatedAt: z.string(),
  rawLogs: z.string().nullable(),
  checks: z.array(StageCheckSchema),
  results: StageResultsSchema.exactOptional(),
});

export const RunsResponseSchema = z.strictObject({
  runs: z.array(
    z.strictObject({
      runId: z.number().int(),
      repoFullName: z.string(),
      branch: z.string(),
      commitSha: z.string(),
      startedAt: z.string(),
      overallStatus: z.enum([
        'success',
        'failure',
        'running',
        'cancelled',
        'partial',
      ]),
      stages: z.array(StageReportSchema),
    }),
  ),
});

export const ProjectCiRunSchema = z.strictObject({
  id: z.string(),
  stage: z.enum([
    'access_gate',
    'quality',
    'package',
    'deploy_render',
    'deploy_vercel',
    'unknown',
  ]),
  workflowName: z.string(),
  branch: z.string(),
  commitSha: z.string().nullable(),
  actor: z.string(),
  status: z.enum(['queued', 'in_progress', 'completed']),
  conclusion: z.enum(['success', 'failure', 'cancelled', 'skipped']).nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
  htmlUrl: z.string(),
  canRerun: z.boolean(),
});

export const ProjectCiRunsResponseSchema = z.strictObject({
  enabled: z.boolean(),
  mode: z.literal('local_mock'),
  liveGithubEnabled: z.boolean(),
  githubActionsUrl: z.string(),
  runs: z.array(ProjectCiRunSchema),
});

export const ProjectCiRunRerunResponseSchema = z.strictObject({
  enabled: z.literal(false),
  runId: z.string(),
  reason: z.string(),
});

export const _runs: Matches<typeof RunsResponseSchema, RunsResponse> = true;
export const _projectCiRun: Matches<typeof ProjectCiRunSchema, ProjectCiRun> =
  true;
export const _projectCiRuns: Matches<
  typeof ProjectCiRunsResponseSchema,
  ProjectCiRunsResponse
> = true;
export const _projectCiRunRerun: Matches<
  typeof ProjectCiRunRerunResponseSchema,
  ProjectCiRunRerunResponse
> = true;
