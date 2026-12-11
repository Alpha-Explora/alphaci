import type { ReleaseSigner } from '#kernel/config/release-signing.config';
import type { ToolchainFragmentResult } from '#kernel/ports/toolchain-fragment.port';
import type { WorkflowFragmentRegistry } from '#kernel/ports/workflow-fragment.port';
import {
  type StagedEnvironmentTarget,
  type StagedWorkflowBundle,
  type StagedWorkflowContext,
  type StagedWorkflowEnvironment,
  type StagedWorkflowFile,
  type StagedWorkflowOptions,
  orderedEnvironments,
} from './context';
import {
  buildAccessWorkflowFile,
  buildQualityWorkflowFile,
} from './stage-workflows';
import { buildEnvGuardWorkflowFile } from './env-guard-workflow';
import { buildVerifyWorkflowFile } from './verify-workflow';
import {
  ALPHACI_API_URL,
  ALPHACI_VALIDATE_URL,
  CENTRAL_WORKFLOW_BASE,
  CHAINED_STAGE_GATE,
  CI_REQUEST_HEADERS,
  HEAD_SHA_EXPR,
  INHERITED_RUN_NAME,
  PROMOTE_WORKFLOW_FILE,
  PROMOTE_WORKFLOW_NAME,
  UPSTREAM_WORK_JOB_ID,
  branchIsOneOf,
  dumpWorkflow,
} from './constants';
import { reportingJob } from './reporting-job';
import {
  upstreamWorkCheckJob,
  validationJob,
  withPipelineContext,
} from './jobs';

/**
 * The environment pipeline: the package workflow that deploys the first
 * environment, and the promote workflow that carries a release to the next.
 */

/**
 * Standalone secret-protection workflow seeded into every provisioned repo.
 *
 * Unlike the staged access/quality/package chain (which only watches
 * uat/main and authenticates against the platform), the env guard watches the
 * same protected branches and pull requests targeting them. It needs no
 * platform secrets and is fully self-contained:
 *
 *   1. Detect — scans the tracked tree for dotenv-style files (`.env`,
 *      `.env.local`, `backend/.env.production`, …) while allowing the
 *      committable placeholders `.env.example` / `.env.sample` /
 *      `.env.template` that the scaffold ships.
 *   2. Roll back — on push events it removes the offending file(s) in an
 *      automated follow-up commit (`[skip ci]` so the rollback does not
 *      re-trigger the full pipeline chain). If branch protection rejects the
 *      push, it degrades to a warning.
 *   3. Warn — opens (or comments on) a repo issue telling the committer the
 *      values remain in git history and every exposed secret must be rotated.
 *   4. Fail — the check itself fails on the offending commit, and because
 *      branch protection requires the `env-guard` context, a PR containing an
 *      environment file cannot be merged into uat/main.
 *
 * The rollback commit triggers one more guard run which finds a clean tree and
 * passes, so the loop always terminates. On fork pull requests the token is
 * read-only; the write steps are gated to `push` events so the guard still
 * detects and fails without attempting writes.
 */
/**
 * The pipeline for a project with configured environments.
 *
 * Access and quality run on every environment's source branch. The package
 * stage builds and deploys only the FIRST environment, on a push to its
 * branch: it builds each container image once, registers an immutable release
 * with AlphaCI, has it signed, and deploys that release to the first
 * environment's targets. A push to any later environment's branch runs the
 * checks and stops. Later environments receive a release only when AlphaCI
 * dispatches the promotion workflow after a signed-in promotion, which deploys
 * the release's pinned commit and image digests to that environment's own
 * targets. There is no branch-to-target inference anywhere: every deploy job
 * names its environment ID, GitHub Environment, and target ID.
 */
export function buildEnvironmentWorkflowBundle(
  ctx: StagedWorkflowContext,
  toolchain: ToolchainFragmentResult,
  dto: StagedWorkflowOptions,
  registry: WorkflowFragmentRegistry | undefined,
): StagedWorkflowBundle {
  if (!registry) {
    throw new Error(
      'Environment pipelines need the workflow fragment registry.',
    );
  }
  const environments = orderedEnvironments(dto.environments ?? []);
  const targets = dto.environmentTargets ?? [];
  for (const target of targets) {
    if (!environments.some(({ id }) => id === target.environmentId)) {
      throw new Error(
        'Deployment target ' +
          target.targetId +
          ' names an unknown environment.',
      );
    }
  }

  const files: StagedWorkflowFile[] = [
    buildAccessWorkflowFile(ctx),
    buildQualityWorkflowFile(ctx, toolchain),
    buildEnvironmentPackageWorkflowFile(
      ctx,
      toolchain,
      registry,
      environments,
      targets,
      dto.releaseSigner,
      dto.releaseSigning === 'server',
    ),
  ];
  // Verify, as in the hosted bundle, needs a suite and somewhere deployed.
  if (
    (toolchain.apiVerification || toolchain.uiVerification) &&
    targets.length > 0
  ) {
    files.push(
      buildVerifyWorkflowFile(
        ctx,
        { api: toolchain.apiVerification, ui: toolchain.uiVerification },
        'dispatched',
      ),
    );
  }
  if (dto.workflowVariant !== 'frontend') {
    files.push(buildPromoteWorkflowFile(ctx, registry, environments, targets));
    files.push(buildEnvGuardWorkflowFile(ctx.branches));
  }

  return {
    workflowFiles: files,
    metadata: files.map((file) => ({
      stage: file.stage,
      name: file.name,
      path: file.path,
      gated: file.gated,
    })),
  };
}

/** A deploy job for one environment target, built by its provider's fragment. */
function environmentDeployJob(
  ctx: StagedWorkflowContext,
  registry: WorkflowFragmentRegistry,
  environment: StagedWorkflowEnvironment,
  target: StagedEnvironmentTarget,
  input: {
    needs: string[];
    if: string;
    commitSha: string;
    artifact: string | undefined;
  },
) {
  return registry.environmentDeployJob(
    target.provider,
    {
      environment,
      targetId: target.targetId,
      target: {
        slot: target.slot,
        ownershipMode: target.ownershipMode,
        deploymentStrategy: target.deploymentStrategy,
      },
      ...input,
    },
    {
      serviceName: ctx.serviceName,
      servicePath: ctx.servicePath,
      centralWorkflowRef: ctx.centralWorkflowRef,
    },
  );
}

const imageJobId = (slot: string) => 'image-' + slot;

const releaseImageOutput = (slot: string) => 'image-' + slot;

/**
 * Slots whose target, in any environment, runs a container image built by
 * this pipeline. A later environment can need an image the first one does
 * not: a frontend on Vercel in test and on an on-prem host in production is
 * built from source in test and pulled by digest in production.
 */
function containerSlots(
  registry: WorkflowFragmentRegistry,
  targets: StagedEnvironmentTarget[],
): string[] {
  return [
    ...new Set(
      targets
        .filter(({ provider }) => registry.deploysBuiltImage(provider))
        .map(({ slot }) => slot),
    ),
  ];
}

/** The image reference a target deploys, if its provider deploys one. */
function targetArtifact(
  registry: WorkflowFragmentRegistry,
  target: StagedEnvironmentTarget,
  slots: string[],
  reference: (slot: string) => string,
): string | undefined {
  return registry.deploysBuiltImage(target.provider) &&
    slots.includes(target.slot)
    ? reference(target.slot)
    : undefined;
}

function buildEnvironmentPackageWorkflowFile(
  ctx: StagedWorkflowContext,
  toolchain: ToolchainFragmentResult,
  registry: WorkflowFragmentRegistry,
  environments: StagedWorkflowEnvironment[],
  targets: StagedEnvironmentTarget[],
  releaseSigner: ReleaseSigner | undefined,
  serverSigned: boolean,
): StagedWorkflowFile {
  const { packageName, qualityName, fileSuffix } = ctx.names;
  const first = environments[0]!;
  const firstTargets = targets.filter(
    ({ environmentId }) => environmentId === first.id,
  );
  const onFirstBranch = branchIsOneOf([first.sourceBranch]);
  // A release carries only slots the first environment has a target for.
  const slots = containerSlots(registry, targets).filter((slot) =>
    firstTargets.some((target) => target.slot === slot),
  );
  // An on-prem first environment is deployed and reported by its host.
  const hostDelivered =
    firstTargets.length > 0 &&
    firstTargets.every(({ provider }) => registry.deliveredByHost(provider));
  const imageJobs = Object.fromEntries(
    slots.map((slot) => [
      imageJobId(slot),
      {
        needs: ['build'],
        if: onFirstBranch,
        // docker-build's scan job uploads SARIF; a reusable workflow that
        // asks for more than its caller grants fails at startup.
        permissions: {
          contents: 'read',
          packages: 'write',
          'security-events': 'write',
        },
        uses: `${CENTRAL_WORKFLOW_BASE}/docker-build.yml@${ctx.centralWorkflowRef}`,
        with: {
          'working-directory': ctx.servicePath,
          // Named after the repository, which is unique in its owner, not the
          // service name, which is free text: a GHCR package belongs to the
          // repository that first pushed it, so two projects sharing a service
          // name collided and the second one's push was refused with 403.
          'image-name': '${{ github.event.repository.name }}-' + slot,
          'push-image': true,
          'checkout-ref': HEAD_SHA_EXPR,
          'pipeline-branch': first.sourceBranch,
        },
        secrets: 'inherit',
      },
    ]),
  );
  const imageEnv = Object.fromEntries(
    slots.map((slot) => [
      'IMAGE_' + slot.toUpperCase(),
      `\${{ needs.${imageJobId(slot)}.outputs.image-ref }}`,
    ]),
  );
  const artifactsProgram =
    '[' +
    slots
      .map(
        (slot) => `{slot:"${slot}",reference:env.IMAGE_${slot.toUpperCase()}}`,
      )
      .join(',') +
    ']';

  const deployJobs = Object.fromEntries(
    firstTargets
      .filter(({ provider }) => !registry.deliveredByHost(provider))
      .map((target) => {
        const artifact = targetArtifact(
          registry,
          target,
          slots,
          (slot) => `\${{ needs.${imageJobId(slot)}.outputs.image-ref }}`,
        );
        return [
          'deploy-' + first.slug + '-' + target.slot,
          environmentDeployJob(ctx, registry, first, target, {
            needs: [
              'register-release',
              ...(artifact ? [imageJobId(target.slot)] : []),
            ],
            if: onFirstBranch,
            commitSha: HEAD_SHA_EXPR,
            artifact,
          }),
        ];
      }),
  );
  const deployJobIds = Object.keys(deployJobs);

  return {
    stage: 'package',
    name: packageName,
    path: `.github/workflows/20-alphaci-package${fileSuffix}.yml`,
    gated: true,
    yaml: dumpWorkflow({
      name: packageName,
      'run-name': INHERITED_RUN_NAME,
      on: {
        workflow_run: { workflows: [qualityName], types: ['completed'] },
        workflow_dispatch: {},
      },
      /*
       * Read-only for the whole workflow. The jobs that write (the image
       * builds: packages, SARIF upload) grant it to themselves, so a job that
       * only reads cannot push to the registry.
       */
      permissions: { contents: 'read' },
      env: {
        ALPHACI_VALIDATE_URL,
        ALPHACI_REPORT_URL: '${{ secrets.ALPHACI_REPORT_URL }}',
      },
      jobs: withPipelineContext({
        [UPSTREAM_WORK_JOB_ID]: upstreamWorkCheckJob(),
        'validate-access': {
          needs: [UPSTREAM_WORK_JOB_ID],
          if: CHAINED_STAGE_GATE,
          ...validationJob('package'),
        },
        build: toolchain.packageBuildJob,
        ...imageJobs,
        'register-release': {
          needs: ['build', ...Object.keys(imageJobs)],
          if: onFirstBranch,
          runs_on: 'ubuntu-latest',
          outputs: { 'release-id': '${{ steps.register.outputs.release-id }}' },
          steps: [
            {
              name: 'Register the release with AlphaCI',
              id: 'register',
              env: {
                ALPHACI_TOKEN: '${{ secrets.ALPHACI_TOKEN }}',
                ALPHACI_API_URL,
                HEAD_SHA: HEAD_SHA_EXPR,
                SOURCE_ENVIRONMENT_ID: first.id,
                SOURCE_BRANCH: first.sourceBranch,
                ...imageEnv,
              },
              run: [
                'set -euo pipefail',
                `ARTIFACTS=$(jq -n '${artifactsProgram}')`,
                'BODY=$(jq -n --arg repo "$GITHUB_REPOSITORY" --arg env "$SOURCE_ENVIRONMENT_ID" --arg branch "$SOURCE_BRANCH" --arg sha "$HEAD_SHA" --arg run "$GITHUB_RUN_ID" --arg url "$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID" --argjson artifacts "$ARTIFACTS" \'{repoFullName:$repo, sourceEnvironmentId:$env, sourceBranch:$branch, commitSha:$sha, artifacts:$artifacts, workflowRun:{provider:"github_actions", repo:$repo, runId:$run, url:$url}}\')',
                `RESPONSE=$(curl -sf --max-time 30 -X POST "$ALPHACI_API_URL/api/v1/ci/releases" ${CI_REQUEST_HEADERS} -d "$BODY")`,
                "RELEASE_ID=$(printf '%s' \"$RESPONSE\" | jq -r '.releaseId')",
                ...(hostDelivered
                  ? []
                  : [
                      `curl -sf --max-time 30 -X POST "$ALPHACI_API_URL/api/v1/ci/releases/$RELEASE_ID/deployment-status" ${CI_REQUEST_HEADERS} -d "$(jq -n --arg repo "$GITHUB_REPOSITORY" '{repoFullName:$repo,status:"deploying"}')"`,
                    ]),
                'echo "release-id=$RELEASE_ID" >> "$GITHUB_OUTPUT"',
              ].join('\n'),
            },
          ],
        },
        ...(serverSigned
          ? {}
          : {
              'sign-release': {
                needs: ['register-release'],
                // Keyless Cloud KMS signing exchanges the job's OIDC token.
                permissions: { contents: 'read', 'id-token': 'write' },
                uses: `${CENTRAL_WORKFLOW_BASE}/sign-release.yml@${ctx.centralWorkflowRef}`,
                with: {
                  'release-id':
                    '${{ needs.register-release.outputs.release-id }}',
                  'api-url': ALPHACI_API_URL,
                  ...(releaseSigner && {
                    'workload-identity-provider':
                      releaseSigner.workloadIdentityProvider,
                    'service-account': releaseSigner.serviceAccount,
                  }),
                },
                // Named, not `inherit`: inheriting only works between repositories
                // of one organization, and the central workflows live in another.
                secrets: {
                  ALPHACI_TOKEN: '${{ secrets.ALPHACI_TOKEN }}',
                  ALPHACI_RELEASE_SIGNING_KEY:
                    '${{ secrets.ALPHACI_RELEASE_SIGNING_KEY }}',
                },
              },
            }),
        ...deployJobs,
        ...(hostDelivered
          ? serverSigned
            ? {}
            : {
                'report-signing-failure': {
                  needs: ['register-release', 'sign-release'],
                  if: "${{ always() && needs.register-release.result == 'success' && needs.sign-release.result != 'success' }}",
                  runs_on: 'ubuntu-latest',
                  steps: [
                    {
                      name: 'Clear the unsigned host deployment after signing fails',
                      env: {
                        ALPHACI_TOKEN: '${{ secrets.ALPHACI_TOKEN }}',
                        ALPHACI_API_URL,
                        RELEASE_ID:
                          '${{ needs.register-release.outputs.release-id }}',
                      },
                      run: [
                        'set -euo pipefail',
                        `curl -sf --max-time 30 -X POST "$ALPHACI_API_URL/api/v1/ci/releases/$RELEASE_ID/deployment-status" ${CI_REQUEST_HEADERS} -d "$(jq -n --arg repo "$GITHUB_REPOSITORY" '{repoFullName:$repo,status:"failed",detail:"Release signing failed or was cancelled before host delivery."}')"`,
                      ].join('\n'),
                    },
                  ],
                },
              }
          : {
              'report-deployment': {
                needs: ['register-release', ...deployJobIds],
                if: "${{ always() && needs.register-release.result == 'success' }}",
                runs_on: 'ubuntu-latest',
                steps: [
                  {
                    name: 'Report the first environment deployment',
                    env: {
                      ALPHACI_TOKEN: '${{ secrets.ALPHACI_TOKEN }}',
                      ALPHACI_API_URL,
                      RELEASE_ID:
                        '${{ needs.register-release.outputs.release-id }}',
                      RESULTS: "${{ join(needs.*.result, ' ') }}",
                    },
                    run: [
                      'set -euo pipefail',
                      'STATUS=healthy',
                      'for RESULT in $RESULTS; do [ "$RESULT" = success ] || STATUS=failed; done',
                      `curl -sf --max-time 30 -X POST "$ALPHACI_API_URL/api/v1/ci/releases/$RELEASE_ID/deployment-status" ${CI_REQUEST_HEADERS} -d "$(jq -n --arg repo "$GITHUB_REPOSITORY" --arg status "$STATUS" '{repoFullName:$repo,status:$status}')"`,
                      '[ "$STATUS" = healthy ]',
                    ].join('\n'),
                  },
                ],
              },
            }),
        'report-results': reportingJob(
          'package',
          [
            'validate-access',
            'build',
            'register-release',
            ...(serverSigned ? [] : ['sign-release']),
            ...deployJobIds,
          ],
          { workJobIds: ['build'] },
        ),
      }),
    }),
  };
}

/**
 * Deploys a registered release to one later environment. AlphaCI dispatches
 * it after a promotion; the inputs name the release, the deployment record,
 * and the destination environment. The commit and image digests come from
 * the release itself, so nothing is rebuilt for a container target.
 */
function buildPromoteWorkflowFile(
  ctx: StagedWorkflowContext,
  registry: WorkflowFragmentRegistry,
  environments: StagedWorkflowEnvironment[],
  targets: StagedEnvironmentTarget[],
): StagedWorkflowFile {
  const slots = containerSlots(registry, targets);
  // A host-delivered environment is never dispatched; its host pulls instead.
  const workflowTargets = targets.filter(
    ({ provider }) => !registry.deliveredByHost(provider),
  );
  const later = environments
    .slice(1)
    .filter(({ id }) =>
      workflowTargets.some(({ environmentId }) => environmentId === id),
    );
  const deployJobs = Object.fromEntries(
    later.flatMap((environment) =>
      workflowTargets
        .filter(({ environmentId }) => environmentId === environment.id)
        .map((target) => [
          'deploy-' + environment.slug + '-' + target.slot,
          environmentDeployJob(ctx, registry, environment, target, {
            needs: ['release'],
            if: `\${{ inputs.environment-id == '${environment.id}' }}`,
            commitSha: '${{ needs.release.outputs.commit-sha }}',
            artifact: targetArtifact(
              registry,
              target,
              slots,
              (slot) =>
                `\${{ needs.release.outputs.${releaseImageOutput(slot)} }}`,
            ),
          }),
        ]),
    ),
  );
  const knownEnvironments = later.map(({ id }) => id).join(' ');

  return {
    stage: 'promote',
    name: PROMOTE_WORKFLOW_NAME,
    path: '.github/workflows/' + PROMOTE_WORKFLOW_FILE,
    gated: false,
    yaml: dumpWorkflow({
      name: PROMOTE_WORKFLOW_NAME,
      'run-name': 'Promote ${{ inputs.release-id }}',
      on: {
        workflow_dispatch: {
          inputs: {
            'release-id': { required: true, type: 'string' },
            'deployment-id': { required: true, type: 'string' },
            'environment-id': { required: true, type: 'string' },
          },
        },
      },
      permissions: { contents: 'read' },
      concurrency: {
        group: 'alphaci-promote-${{ inputs.environment-id }}',
        'cancel-in-progress': false,
      },
      jobs: {
        release: {
          runs_on: 'ubuntu-latest',
          outputs: {
            'commit-sha': '${{ steps.release.outputs.commit-sha }}',
            ...Object.fromEntries(
              slots.map((slot) => [
                releaseImageOutput(slot),
                `\${{ steps.release.outputs.${releaseImageOutput(slot)} }}`,
              ]),
            ),
          },
          steps: [
            {
              name: 'Read the release and start the deployment',
              id: 'release',
              env: {
                ALPHACI_TOKEN: '${{ secrets.ALPHACI_TOKEN }}',
                ALPHACI_API_URL,
                RELEASE_ID: '${{ inputs.release-id }}',
                DEPLOYMENT_ID: '${{ inputs.deployment-id }}',
                ENVIRONMENT_ID: '${{ inputs.environment-id }}',
                KNOWN_ENVIRONMENTS: knownEnvironments,
                EXPECTED_TARGETS: JSON.stringify(
                  Object.fromEntries(
                    later.map(({ id }) => [
                      id,
                      workflowTargets
                        .filter(({ environmentId }) => environmentId === id)
                        .map(({ targetId }) => targetId)
                        .sort(),
                    ]),
                  ),
                ),
              },
              run: [
                'set -euo pipefail',
                'case " $KNOWN_ENVIRONMENTS " in *" $ENVIRONMENT_ID "*) ;; *) echo "::error::Unknown environment $ENVIRONMENT_ID"; exit 1 ;; esac',
                'RELEASE=$(curl -sf --max-time 30 -G "$ALPHACI_API_URL/api/v1/ci/releases/$RELEASE_ID" --data-urlencode "repo=$GITHUB_REPOSITORY" -H "Authorization: Bearer $ALPHACI_TOKEN")',
                'printf \'%s\' "$RELEASE" | jq -e --arg deployment "$DEPLOYMENT_ID" --arg environment "$ENVIRONMENT_ID" --argjson expected "$EXPECTED_TARGETS" \'.deployments[] | select(.id == $deployment and .environmentId == $environment and .delivery == "workflow") | (.targetIds | sort) == ($expected[$environment] | sort)\' >/dev/null || { echo "::error::Deployment targets changed; regenerate this project workflow before promoting."; exit 1; }',
                'echo "commit-sha=$(printf \'%s\' "$RELEASE" | jq -r \'.commitSha\')" >> "$GITHUB_OUTPUT"',
                ...slots.map(
                  (slot) =>
                    `echo "${releaseImageOutput(slot)}=$(printf '%s' "$RELEASE" | jq -r '.artifacts[] | select(.slot == "${slot}") | .image + "@" + .digest')" >> "$GITHUB_OUTPUT"`,
                ),
                `curl -sf --max-time 30 -X POST "$ALPHACI_API_URL/api/v1/ci/deployments/$DEPLOYMENT_ID/status" ${CI_REQUEST_HEADERS} -d "$(jq -n --arg repo "$GITHUB_REPOSITORY" '{repoFullName:$repo,status:"deploying"}')"`,
              ].join('\n'),
            },
          ],
        },
        ...deployJobs,
        'report-deployment': {
          needs: ['release', ...Object.keys(deployJobs)],
          if: '${{ always() }}',
          runs_on: 'ubuntu-latest',
          steps: [
            {
              name: 'Report the promoted deployment',
              env: {
                ALPHACI_TOKEN: '${{ secrets.ALPHACI_TOKEN }}',
                ALPHACI_API_URL,
                DEPLOYMENT_ID: '${{ inputs.deployment-id }}',
                RESULTS: "${{ join(needs.*.result, ' ') }}",
              },
              run: [
                'set -euo pipefail',
                'STATUS=healthy',
                'for RESULT in $RESULTS; do case "$RESULT" in success|skipped) ;; *) STATUS=failed ;; esac; done',
                `curl -sf --max-time 30 -X POST "$ALPHACI_API_URL/api/v1/ci/deployments/$DEPLOYMENT_ID/status" ${CI_REQUEST_HEADERS} -d "$(jq -n --arg repo "$GITHUB_REPOSITORY" --arg status "$STATUS" '{repoFullName:$repo,status:$status}')"`,
                '[ "$STATUS" = healthy ]',
              ].join('\n'),
            },
          ],
        },
      },
    }),
  };
}
