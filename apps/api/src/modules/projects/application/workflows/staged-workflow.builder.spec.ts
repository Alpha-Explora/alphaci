import { loadYaml } from './yaml';
import {
  resolvePlatformBaseUrl,
  rewriteCiApiBase,
} from '#kernel/config/ci-api-base-url';
import { WorkflowFragmentRegistry } from '#kernel/ports/workflow-fragment.port';
import { renderWorkflowFragment } from '#modules/runtime/infrastructure/providers/render/render-workflow.fragment';
import { vercelWorkflowFragment } from '#modules/runtime/infrastructure/providers/vercel/vercel-workflow.fragment';

import type { WorkflowTemplate } from '../catalog/catalog.service';
import { TEMPLATE_STACK_KINDS } from '../catalog/catalog.service';
import {
  buildStagedWorkflowBundle,
  resolveDefaultCentralWorkflowRef,
} from './staged-workflow.builder';

const makeTemplate = (
  stack: WorkflowTemplate['stack'] = 'nestjs',
): WorkflowTemplate => ({
  id: 'be-nestjs',
  name: 'Backend API',
  description: 'NestJS service pipeline',
  iconName: 'server',
  categories: ['backend'],
  filePatterns: ['**/*.ts'],
  stack,
  kind: TEMPLATE_STACK_KINDS[stack],
  propertiesPath: '/properties.json',
  workflowPath: '/template.yml',
});

interface ParsedWorkflow {
  name: string;
  on: {
    workflow_run?: { workflows: string[] };
  };
  jobs: Record<
    string,
    | {
        if?: string;
        needs?: string[];
        uses?: string;
        with?: Record<string, unknown>;
        outputs?: Record<string, string>;
        secrets?: Record<string, string> | string;
        steps?: Array<{
          run?: string;
          env?: Record<string, string>;
        }>;
      }
    | undefined
  >;
}

describe('buildStagedWorkflowBundle', () => {
  const workflowFragmentRegistry = new WorkflowFragmentRegistry([
    renderWorkflowFragment,
    vercelWorkflowFragment,
  ]);
  it('resolves platform callback URLs from deployment configuration', () => {
    expect(
      resolvePlatformBaseUrl({
        PLATFORM_PUBLIC_URL: 'https://alphaci-api.example.com/api/v1/',
      }),
    ).toBe('https://alphaci-api.example.com');

    expect(
      resolvePlatformBaseUrl({
        GITHUB_CALLBACK_URL:
          'https://alphaci-api.example.com/api/v1/auth/github/callback',
      }),
    ).toBe('https://alphaci-api.example.com');

    expect(resolvePlatformBaseUrl({})).toBe('http://localhost:4000');
  });

  it('defaults the central workflow ref to v1 but honors CENTRAL_WORKFLOW_REF', () => {
    expect(resolveDefaultCentralWorkflowRef({})).toBe('v1');
    expect(
      resolveDefaultCentralWorkflowRef({ CENTRAL_WORKFLOW_REF: 'internal-v1' }),
    ).toBe('internal-v1');
    expect(
      resolveDefaultCentralWorkflowRef({ CENTRAL_WORKFLOW_REF: '  ' }),
    ).toBe('v1');
  });

  it('pins internal pipelines to internal-v1 when the ref is provided', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'payments',
      centralWorkflowRef: 'internal-v1',
    });
    const allYaml = bundle.workflowFiles.map((f) => f.yaml).join('\n');
    expect(allYaml).toContain('@internal-v1');
    expect(allYaml).not.toContain('lint-check.yml@v1');
  });

  it('emits the staged bundle plus env guard with unsuffixed names and paths by default', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
    });

    expect(bundle.workflowFiles.map((file) => file.path)).toEqual([
      '.github/workflows/00-alphaci-access.yml',
      '.github/workflows/10-alphaci-quality.yml',
      '.github/workflows/20-alphaci-package.yml',
      '.github/workflows/05-alphaci-env-guard.yml',
    ]);
    expect(bundle.workflowFiles.map((file) => file.name)).toEqual([
      'ALPHACI 1 Access',
      'ALPHACI 2 Quality',
      'ALPHACI 3 Build and Deploy',
      'ALPHACI Env Guard',
    ]);
  });

  it('triggers generated workflows for the dev, uat and main promotion flow', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
    });
    const access = loadYaml(bundle.workflowFiles[0]!.yaml) as Record<
      string,
      unknown
    >;

    expect(access['on']).toEqual({
      push: { branches: ['dev', 'uat', 'main'] },
      pull_request: { branches: ['dev', 'uat', 'main'] },
      workflow_dispatch: {},
    });
  });

  it('includes a best-effort report-results job in every stage', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
    });

    for (const file of bundle.workflowFiles.filter(
      (item) => item.stage !== 'guard',
    )) {
      const wf = loadYaml(file.yaml) as ParsedWorkflow;
      const reportJob = wf.jobs['report-results'];

      expect(reportJob).toBeDefined();
      expect(reportJob?.if).toBe(
        "${{ always() && ((github.event_name != 'workflow_run' || github.event.workflow_run.head_repository.full_name == github.repository) && (github.event_name != 'workflow_run' || github.event.workflow_run.event != 'pull_request' || !contains(fromJSON('[\"dev\",\"uat\",\"main\"]'), github.event.workflow_run.pull_requests[0].head.ref))) }}",
      );
    }

    const access = loadYaml(bundle.workflowFiles[0]!.yaml) as ParsedWorkflow;
    expect(access.jobs['report-results']?.needs).toEqual(['validate-access']);

    const quality = loadYaml(bundle.workflowFiles[1]!.yaml) as ParsedWorkflow;
    expect(quality.jobs['report-results']?.needs).toContain('backend-tests');
    expect(quality.jobs['report-results']?.needs).toContain('sonar');
    expect(quality.jobs['report-results']?.needs).toContain('typecheck');

    const pkg = loadYaml(bundle.workflowFiles[2]!.yaml) as ParsedWorkflow;
    expect(pkg.jobs['report-results']?.needs).toEqual([
      'pipeline-context',
      'validate-access',
      'build',
      'production-gate',
      'promote-to-uat',
      'promote-to-main',
    ]);
  });

  it('quality report step reads coverage from upstream job outputs, not local files', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
    });

    const qualityYaml = bundle.workflowFiles[1]!.yaml;
    expect(qualityYaml).toContain('--json');
    expect(qualityYaml).toContain('--outputFile=test-results.json');
    expect(qualityYaml).toContain(
      'needs.backend-tests.outputs.coverage-percent',
    );
    expect(qualityYaml).toContain(
      'needs.branch-policy.outputs.coverage-threshold',
    );
    expect(qualityYaml).not.toContain('coverage/coverage-summary.json');
    expect(qualityYaml).toContain('jq -n');
    expect(qualityYaml).toContain('ALPHACI_REPORT_URL');
    expect(qualityYaml).toContain('ALPHACI_TOKEN');
  });

  it('all three stages expose ALPHACI_REPORT_URL in env and curl uses it', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
    });

    for (const file of bundle.workflowFiles.filter(
      (item) => item.stage !== 'guard',
    )) {
      expect(file.yaml).toContain('ALPHACI_REPORT_URL');
      expect(file.yaml).toContain('FAILED_JOBS');
      expect(file.yaml).toContain('rawLogs');
      expect(file.yaml).toContain(
        '|| echo "::warning::Failed to report pipeline results to ALPHACI"',
      );
    }
  });

  it('suffixes paths and workflow names for a variant so slots do not collide', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
      servicePath: 'backend',
      workflowVariant: 'backend',
    });

    expect(bundle.workflowFiles.map((file) => file.path)).toEqual([
      '.github/workflows/00-alphaci-access-backend.yml',
      '.github/workflows/10-alphaci-quality-backend.yml',
      '.github/workflows/20-alphaci-package-backend.yml',
      '.github/workflows/05-alphaci-env-guard.yml',
    ]);

    const quality = loadYaml(bundle.workflowFiles[1]!.yaml) as ParsedWorkflow;
    const pkg = loadYaml(bundle.workflowFiles[2]!.yaml) as ParsedWorkflow;

    expect(quality.name).toBe('ALPHACI 2 Quality (backend)');
    expect(quality.on.workflow_run?.workflows).toEqual([
      'ALPHACI 1 Access (backend)',
    ]);
    expect(pkg.name).toBe('ALPHACI 3 Build and Deploy (backend)');
    expect(pkg.on.workflow_run?.workflows).toEqual([
      'ALPHACI 2 Quality (backend)',
    ]);
  });

  it('produces disjoint file sets for backend and frontend variants', () => {
    const backend = buildStagedWorkflowBundle(makeTemplate('nestjs'), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
      workflowVariant: 'backend',
    });
    const frontend = buildStagedWorkflowBundle(makeTemplate('nextjs'), {
      templateId: 'fe-nextjs',
      serviceName: 'orders-web',
      workflowVariant: 'frontend',
    });

    const backendPaths = new Set(backend.workflowFiles.map((f) => f.path));
    for (const file of frontend.workflowFiles) {
      expect(backendPaths.has(file.path)).toBe(false);
    }
  });

  it('normalizes trailing slashes in servicePath for working-directory inputs', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
      servicePath: 'backend/',
    });

    const quality = loadYaml(bundle.workflowFiles[1]!.yaml) as ParsedWorkflow;
    expect(quality.jobs['backend-tests']?.with?.['working-directory']).toBe(
      'backend',
    );
    expect(quality.jobs['lint']?.with?.['working-directory']).toBe('backend');
    expect(quality.jobs['typecheck']).toBeDefined();
  });

  it('selects the backend or frontend test workflow based on the template stack', () => {
    const backend = buildStagedWorkflowBundle(makeTemplate('nodejs'), {
      templateId: 'be-nodejs',
      serviceName: 'orders-api',
    });
    const frontend = buildStagedWorkflowBundle(makeTemplate('react'), {
      templateId: 'fe-react',
      serviceName: 'orders-web',
    });

    expect(backend.workflowFiles[1]!.yaml).toContain('backend-tests.yml@v1');
    expect(frontend.workflowFiles[1]!.yaml).toContain('frontend-tests.yml@v1');
  });

  it('enforces tests/unit for scaffolded repos and falls back to src for BYO', () => {
    const scaffolded = buildStagedWorkflowBundle(makeTemplate('react'), {
      templateId: 'fe-react',
      serviceName: 'orders-web',
      hasTestsDirectory: true,
    });
    const byo = buildStagedWorkflowBundle(makeTemplate('react'), {
      templateId: 'fe-react',
      serviceName: 'orders-web',
    });

    const scaffoldedQuality = loadYaml(
      scaffolded.workflowFiles[1]!.yaml,
    ) as ParsedWorkflow;
    const byoQuality = loadYaml(byo.workflowFiles[1]!.yaml) as ParsedWorkflow;

    expect(
      scaffoldedQuality.jobs['frontend-tests']?.with?.['unit-tests-directory'],
    ).toBe('tests/unit');
    expect(scaffoldedQuality.jobs['sonar']?.with?.['tests-path']).toBe(
      'src,tests',
    );

    expect(
      byoQuality.jobs['frontend-tests']?.with?.['unit-tests-directory'],
    ).toBe('src');
    expect(byoQuality.jobs['sonar']?.with?.['tests-path']).toBe('src');
  });

  it('resolves per-branch governance through the branch-policy job', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
      coverageThreshold: 80,
    });

    const quality = loadYaml(bundle.workflowFiles[1]!.yaml) as ParsedWorkflow;
    const policy = bundle.workflowFiles[1]!.yaml;

    expect(policy.match(/COVERAGE_THRESHOLD=\d+/g)).toEqual([
      'COVERAGE_THRESHOLD=80',
    ]);
    expect(policy).not.toContain('COVERAGE_THRESHOLD=90');
    expect(policy).toContain(
      'github.event.workflow_run.head_branch || github.ref_name',
    );

    expect(quality.jobs['backend-tests']?.with?.['coverage-threshold']).toBe(
      '${{ fromJson(needs.branch-policy.outputs.coverage-threshold) }}',
    );
    expect(policy).toContain(
      'echo "promotion-coverage-threshold=$COVERAGE_THRESHOLD"',
    );
    expect(
      quality.jobs['branch-policy']?.outputs?.['promotion-coverage-threshold'],
    ).toBe('${{ steps.resolve.outputs.promotion-coverage-threshold }}');
    expect(quality.jobs['lint']?.with?.['fail-on-warning']).toBe(
      '${{ fromJson(needs.branch-policy.outputs.fail-on-warning) }}',
    );
  });

  it('adds a dedicated typecheck job to the quality stage', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate('nextjs'), {
      templateId: 'fe-nextjs',
      serviceName: 'orders-web',
      servicePath: 'frontend',
      nodeVersion: '24',
    });

    const quality = loadYaml(bundle.workflowFiles[1]!.yaml) as ParsedWorkflow;
    const typecheck = quality.jobs['typecheck'];
    const qualityYaml = bundle.workflowFiles[1]!.yaml;

    expect(typecheck?.needs).toEqual(['pipeline-context', 'branch-policy']);
    expect(qualityYaml).toContain('working-directory: ./frontend');
    expect(qualityYaml).toContain('npm run typecheck');
    expect(qualityYaml).toContain('npx tsc --noEmit');
    expect(qualityYaml).toContain(
      'github.event.workflow_run.head_sha || github.sha',
    );
  });

  it('keeps a high Project threshold as is on every branch, with no uat/main bonus', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
      coverageThreshold: 92,
    });

    const quality = bundle.workflowFiles[1]!.yaml;
    expect(quality.match(/COVERAGE_THRESHOLD=\d+/g)).toEqual([
      'COVERAGE_THRESHOLD=92',
    ]);
    expect(quality).not.toContain('COVERAGE_THRESHOLD=95');
  });

  it('adds a secret-gated SonarCloud job that consumes the coverage artifact', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
    });

    const quality = loadYaml(bundle.workflowFiles[1]!.yaml) as ParsedWorkflow;
    const sonar = quality.jobs['sonar'];

    expect(sonar?.uses).toBe(
      'Alpha-Explora/alphaci-workflow/.github/workflows/sonarcloud-scan.yml@v1',
    );
    expect(sonar?.if).toBe(
      "${{ needs.branch-policy.outputs.sonar-enabled == 'true' }}",
    );
    expect(sonar?.needs).toEqual([
      'pipeline-context',
      'branch-policy',
      'backend-tests',
    ]);
    expect(sonar?.with?.['coverage-artifact-name']).toBe('orders-api-coverage');
    expect(sonar?.secrets).toEqual({
      SONAR_TOKEN: '${{ secrets.SONAR_TOKEN }}',
      SONAR_PROJECT_KEY: '${{ secrets.SONAR_PROJECT_KEY }}',
      SONAR_ORGANIZATION: '${{ secrets.SONAR_ORGANIZATION }}',
    });
    expect(quality.jobs['backend-tests']?.with?.['test-command']).toContain(
      '--coverageReporters=lcov',
    );
  });

  it('gates main behind the production-gate job in the package stage', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
      enhancements: ['strictProductionApproval'],
    });

    const pkg = loadYaml(bundle.workflowFiles[2]!.yaml) as ParsedWorkflow;
    const gate = pkg.jobs['production-gate'];

    expect(gate?.uses).toBe(
      'Alpha-Explora/alphaci-workflow/.github/workflows/production-gate.yml@v1',
    );
    expect(gate?.if).toBe(
      "${{ (needs.pipeline-context.outputs.branch) == 'main' }}",
    );
    expect(gate?.with?.['app-type']).toBe('api');
    expect(gate?.with?.['require-approval']).toBe(true);
  });

  it('emits branch-scoped Vercel deploy jobs when deployment targets are present', () => {
    const bundle = buildStagedWorkflowBundle(
      makeTemplate('nextjs'),
      {
        templateId: 'fe-nextjs',
        serviceName: 'orders-web',
        deploymentTargets: [
          {
            slot: 'standalone',
            provider: 'vercel',
            deploymentStrategy: 'vercel_ci_pushed',
            secretNames: {
              token: 'VERCEL_TOKEN_STANDALONE',
              orgId: 'VERCEL_ORG_ID_STANDALONE',
              projectId: 'VERCEL_PROJECT_ID_STANDALONE',
            },
          },
        ],
      },
      workflowFragmentRegistry,
    );

    const pkg = loadYaml(bundle.workflowFiles[2]!.yaml) as ParsedWorkflow;
    const packageYaml = bundle.workflowFiles[2]!.yaml;

    expect(pkg.jobs['deploy-vercel-standalone-uat']?.uses).toBe(
      'Alpha-Explora/alphaci-workflow/.github/workflows/vercel-deploy.yml@v1',
    );
    expect(pkg.jobs['deploy-vercel-standalone-uat']?.with?.environment).toBe(
      'preview',
    );
    expect(pkg.jobs['deploy-vercel-standalone-main']?.with?.environment).toBe(
      'production',
    );
    expect(packageYaml).toContain('VERCEL_TOKEN_STANDALONE');
  });

  it('does not emit Render deploy jobs without deployment target details', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
      deploymentProvider: 'render',
    });

    const pkg = loadYaml(bundle.workflowFiles[2]!.yaml) as ParsedWorkflow;
    const packageYaml = bundle.workflowFiles[2]!.yaml;

    expect(pkg.jobs['deploy-render']).toBeUndefined();
    expect(packageYaml).not.toContain('render-deploy.yml');
  });

  it('emits Render docker and deploy jobs per branch when targets are present', () => {
    const bundle = buildStagedWorkflowBundle(
      makeTemplate(),
      {
        templateId: 'be-nestjs',
        serviceName: 'orders-api',
        deploymentTargets: [
          {
            slot: 'backend',
            provider: 'render',
            branchName: 'uat',
            deploymentStrategy: 'render_image_pushed',
            dockerContext: 'backend',
            dockerfilePath: 'Dockerfile',
            imageName: 'alphaci-backend-uat-orders-api',
          },
        ],
      },
      workflowFragmentRegistry,
    );

    const pkg = loadYaml(bundle.workflowFiles[2]!.yaml) as ParsedWorkflow;

    expect(pkg.jobs['docker-backend-uat']?.uses).toBe(
      'Alpha-Explora/alphaci-workflow/.github/workflows/docker-build.yml@v1',
    );
    expect(pkg.jobs['deploy-render-backend-uat']?.uses).toBe(
      'Alpha-Explora/alphaci-workflow/.github/workflows/release.yml@v1',
    );
    expect(
      Object.keys(pkg.jobs['deploy-render-backend-uat']?.secrets ?? {}),
    ).toEqual(['ALPHACI_TOKEN', 'ALPHACI_API_URL']);
    expect(pkg.jobs['deploy-render-backend-uat']?.needs).toEqual([
      'pipeline-context',
      'docker-backend-uat',
    ]);
  });

  it('creates one promotion PR job per hop, each gated to its source branch', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
    });

    const pkg = loadYaml(bundle.workflowFiles[2]!.yaml) as ParsedWorkflow;
    const toUat = pkg.jobs['promote-to-uat'];
    const toMain = pkg.jobs['promote-to-main'];

    for (const job of [toUat, toMain]) {
      expect(job?.uses).toBe(
        'Alpha-Explora/alphaci-workflow/.github/workflows/promotion.yml@v1',
      );
      expect(job?.with?.['system1-name']).toBe('orders-api');
      expect(job?.secrets).toEqual({
        PR_TOKEN:
          "${{ secrets.GH_PR_TOKEN != '' && secrets.GH_PR_TOKEN || github.token }}",
      });
    }

    expect(toUat?.with?.['direction']).toBe('dev-to-uat');
    expect(toUat?.if).toContain("== 'dev'");
    expect(toUat?.if).not.toContain("== 'uat'");

    expect(toMain?.with?.['direction']).toBe('uat-to-main');
    expect(toMain?.if).toContain("== 'uat'");
    expect(toMain?.if).not.toContain("== 'dev'");
  });

  it('keeps promotion independent when no deployment targets are present', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
      deploymentProvider: 'render',
    });

    const pkg = loadYaml(bundle.workflowFiles[2]!.yaml) as ParsedWorkflow;
    const toMain = pkg.jobs['promote-to-main'];

    expect(toMain?.needs).toEqual(['pipeline-context', 'build']);
    expect(toMain?.if).not.toContain('deploy-render');
  });

  describe('env guard workflow', () => {
    const guardOf = (variant?: 'backend' | 'frontend') => {
      const bundle = buildStagedWorkflowBundle(makeTemplate(), {
        templateId: 'be-nestjs',
        serviceName: 'orders-api',
        ...(variant !== undefined && { workflowVariant: variant }),
      });
      return bundle.workflowFiles.find((file) => file.stage === 'guard');
    };

    it('is included once per repo: default and backend variants only', () => {
      expect(guardOf()).toBeDefined();
      expect(guardOf('backend')).toBeDefined();
      expect(guardOf('frontend')).toBeUndefined();
    });

    it('watches every promotion-flow branch on push and pull request', () => {
      const guard = guardOf()!;
      const wf = loadYaml(guard.yaml) as Record<string, unknown>;

      expect(wf['on']).toEqual({
        push: { branches: ['dev', 'uat', 'main'] },
        pull_request: { branches: ['dev', 'uat', 'main'] },
      });
      expect(wf['permissions']).toEqual({ contents: 'read' });
      const jobs = wf['jobs'] as Record<
        string,
        { permissions?: Record<string, string> }
      >;
      expect(Object.keys(jobs)).toEqual(['env-guard']);
      expect(jobs['env-guard']?.permissions).toEqual({
        contents: 'write',
        issues: 'write',
      });
    });

    it('detects dotenv files but allows committable placeholders', () => {
      const guard = guardOf()!;
      expect(guard.yaml).toContain('git ls-files');
      expect(guard.yaml).toContain('(^|/)\\.env(\\.[^/]*)?$');
      expect(guard.yaml).toContain('(^|/)\\.env\\.(example|sample|template)$');
    });

    it('rolls back on push, skips CI on the rollback commit, and fails the run', () => {
      const guard = guardOf()!;
      expect(guard.yaml).toContain('git rm --quiet --ignore-unmatch');
      expect(guard.yaml).toContain('[skip ci]');
      expect(guard.yaml).toContain('rotate any exposed secrets');
      expect(guard.yaml).toContain('gh issue create');
      expect(guard.yaml).toContain('exit 1');
      expect(guard.yaml).toContain("github.event_name == 'push'");
    });
  });
});

describe('failure capture in the reporting job', () => {
  const reportScript = (): string => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
    });
    const quality = bundle.workflowFiles.find((file) =>
      file.path.includes('10-alphaci-quality'),
    );
    const parsed = loadYaml(quality!.yaml) as {
      jobs: Record<
        string,
        { permissions?: Record<string, string>; steps?: { run?: string }[] }
      >;
    };
    return parsed.jobs['report-results']!.steps![0]!.run!;
  };

  it('grants the reporting job the scopes its API calls need', () => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
    });
    const quality = bundle.workflowFiles.find((file) =>
      file.path.includes('10-alphaci-quality'),
    );
    const parsed = loadYaml(quality!.yaml) as {
      jobs: Record<string, { permissions?: Record<string, string> }>;
    };

    expect(parsed.jobs['report-results']!.permissions).toEqual({
      contents: 'read',
      actions: 'read',
      statuses: 'write',
      checks: 'read',
    });
  });

  it('keeps jq string interpolation intact through the JS string literal', () => {
    const script = reportScript();

    expect(script).toContain('\\($job.name)');
    expect(script).not.toContain('"Failed GitHub Actions job: ($job.name)"');
  });

  it('names the step that failed, not just the job', () => {
    expect(reportScript()).toContain('$job.steps[]?');
  });

  it('collects annotations and sends them with the report', () => {
    const script = reportScript();

    expect(script).toContain('/check-runs/$JOB_ID/annotations');
    expect(script).toContain('annotations:$annotations');
    expect(script).toContain('--argjson annotations "$ANNOTATIONS"');
  });

  it('keeps the shell line continuations that build the payload', () => {
    const line = reportScript()
      .split('\n')
      .find((l) => l.includes('--argjson annotations'));

    expect(line).toBeDefined();
    expect(line!.endsWith('\\')).toBe(true);
    expect(line!.endsWith('\\\\')).toBe(false);
  });
});

describe('test results in the reporting payload', () => {
  const qualityStep = (): { run: string; env: Record<string, string> } => {
    const bundle = buildStagedWorkflowBundle(makeTemplate('dotnet'), {
      templateId: 'dotnet-service-pipeline',
      serviceName: 'orders-api',
    });
    const quality = bundle.workflowFiles.find((file) =>
      file.path.includes('10-alphaci-quality'),
    );
    const parsed = loadYaml(quality!.yaml) as {
      jobs: Record<
        string,
        { steps?: { run?: string; env?: Record<string, string> }[] }
      >;
    };
    const step = parsed.jobs['report-results']!.steps![0]!;
    return { run: step.run!, env: step.env ?? {} };
  };

  it('reads the test outputs the central workflow publishes', () => {
    const { env } = qualityStep();

    expect(env['TESTS_TOTAL']).toContain('outputs.tests-total');
    expect(env['TESTS_FAILED']).toContain('outputs.tests-failed');
    expect(env['TESTS_FAILURES']).toContain('outputs.tests-failures');
  });

  it('reads the vulnerability outputs the security job publishes', () => {
    const { env } = qualityStep();

    expect(env['VULN_CRITICAL']).toContain(
      'needs.security.outputs.vulnerabilities-critical',
    );
    expect(env['VULN_HIGH']).toContain(
      'needs.security.outputs.vulnerabilities-high',
    );
    expect(env['VULN_ITEMS']).toContain(
      'needs.security.outputs.vulnerabilities-items',
    );
  });

  it('builds a security object with the fields CiResults declares', () => {
    const { run } = qualityStep();

    expect(run).toContain('--argjson critical "${VULN_CRITICAL:-0}"');
    expect(run).toContain('--argjson items "${VULN_ITEMS:-[]}"');
    expect(run).toContain('{critical:$critical,high:$high,items:$items}');
    expect(run).toContain('. + {security:$security}');
  });

  it('omits security when the security job published nothing', () => {
    const { run } = qualityStep();

    expect(run).toContain('if echo "$VULN_CRITICAL$VULN_HIGH" | grep -qE');
  });

  it('builds a tests object with the fields CiResults declares', () => {
    const { run } = qualityStep();

    expect(run).toContain('--argjson total "$TESTS_TOTAL"');
    expect(run).toContain('--argjson failures "${TESTS_FAILURES:-[]}"');
    expect(run).toContain(
      '{total:$total,passed:$passed,failed:$failed,failures:$failures}',
    );
    expect(run).toContain('. + {tests:$tests}');
  });

  it('omits tests when the central workflow published nothing', () => {
    const { run } = qualityStep();

    expect(run).toContain('if echo "$TESTS_TOTAL" | grep -qE');
    expect(run).toContain('[ "$TESTS_TOTAL" -gt 0 ]');
  });

  it('still sends coverage alongside, not instead', () => {
    const { run } = qualityStep();

    expect(run).toContain('"coverage":{"pct":$pct,"threshold":$threshold}');
  });
});

describe('annotation capture keeps the real diagnostics', () => {
  const captureLine = (): string => {
    const bundle = buildStagedWorkflowBundle(makeTemplate('dotnet'), {
      templateId: 'dotnet-service-pipeline',
      serviceName: 'orders-api',
    });
    const quality = bundle.workflowFiles.find((file) =>
      file.path.includes('10-alphaci-quality'),
    );
    const parsed = loadYaml(quality!.yaml) as {
      jobs: Record<string, { steps?: { run?: string }[] }>;
    };
    const run = parsed.jobs['report-results']!.steps![0]!.run!;
    return run.split('\n').find((line) => line.includes('unique_by'))!;
  };

  it('does not filter code annotations on annotation_level, which dropped every real one', () => {
    expect(captureLine()).not.toMatch(/select\(\.annotation_level/);
    expect(captureLine()).not.toMatch(/select\(\.path and \.annotation_level/);
  });

  it('drops warning-level annotations pointing at the workflow file', () => {
    expect(captureLine()).toContain('startswith(".github")');
  });

  it('keeps failure-level annotations that point at the workflow file', () => {
    expect(captureLine()).toContain(
      'select(.path and ((.path | startswith(".github") | not) or .annotation_level == "failure"))',
    );
  });

  it('keeps dropping the exit-code notice even though it is failure-level and on .github', () => {
    const line = captureLine();
    expect(line.indexOf('Process completed with exit code')).toBeGreaterThan(
      line.indexOf('annotation_level == "failure"'),
    );
  });

  it("drops the runner's own exit-code notice", () => {
    expect(captureLine()).toContain('Process completed with exit code');
  });

  it('deduplicates, since a second build pass repeats every diagnostic', () => {
    expect(captureLine()).toContain('unique_by([.path, .line, .message])');
  });

  it('keeps the location, which is the point of an annotation', () => {
    const line = captureLine();

    expect(line).toContain('path: .path');
    expect(line).toContain('line: .start_line');
    expect(line).toContain('message: .message');
  });
});

describe('a stage that never ran reports nothing', () => {
  const stageStep = (
    pathFragment: string,
  ): { run: string; env: Record<string, string> } => {
    const bundle = buildStagedWorkflowBundle(makeTemplate('dotnet'), {
      templateId: 'dotnet-service-pipeline',
      serviceName: 'orders-api',
    });
    const file = bundle.workflowFiles.find((candidate) =>
      candidate.path.includes(pathFragment),
    );
    const parsed = loadYaml(file!.yaml) as {
      jobs: Record<
        string,
        { steps?: { run?: string; env?: Record<string, string> }[] }
      >;
    };
    const step = parsed.jobs['report-results']!.steps![0]!;
    return { run: step.run!, env: step.env ?? {} };
  };

  it('asks whether the package stage built, not whether its gate passed', () => {
    const { env } = stageStep('20-alphaci-package');

    expect(env['STAGE_WORK_RAN']).toBe(
      "${{ needs.build.result != 'skipped' }}",
    );
  });

  it('ignores the gate, the policy job and Sonar in the quality stage', () => {
    const { env } = stageStep('10-alphaci-quality');

    expect(env['STAGE_WORK_RAN']).not.toContain('validate-access');
    expect(env['STAGE_WORK_RAN']).not.toContain('branch-policy');
    expect(env['STAGE_WORK_RAN']).not.toContain('sonar');
    expect(env['STAGE_WORK_RAN']).toContain(
      "needs.dotnet-tests.result != 'skipped'",
    );
  });

  it('gives every stage the guard, so none can report a phantom', () => {
    for (const fragment of [
      '00-alphaci-access',
      '10-alphaci-quality',
      '20-alphaci-package',
    ]) {
      const { run, env } = stageStep(fragment);

      expect(env['STAGE_WORK_RAN']).toBeDefined();
      expect(run).toContain('"$STAGE_WORK_RAN" != "true"');
      expect(env['STAGE_SUCCEEDED']).toBeUndefined();
      expect(run).not.toContain('STAGE_SUCCEEDED');
    }
  });

  it('lets a real failure outrank the guard', () => {
    const lines = stageStep('20-alphaci-package')
      .run.split('\n')
      .map((line) => line.trim());

    const failed = lines.findIndex((line) =>
      line.startsWith('if [ "$STAGE_FAILED"'),
    );
    const cancelled = lines.findIndex((line) =>
      line.startsWith('elif [ "$STAGE_CANCELLED"'),
    );
    const workRan = lines.findIndex((line) =>
      line.startsWith('elif [ "$STAGE_WORK_RAN"'),
    );

    expect(failed).toBeGreaterThanOrEqual(0);
    expect(cancelled).toBeGreaterThan(failed);
    expect(workRan).toBeGreaterThan(cancelled);
  });

  it('leaves before it can send anything', () => {
    const run = stageStep('20-alphaci-package').run;

    const guard = run.indexOf('"$STAGE_WORK_RAN" != "true"');
    const exit = run.indexOf('exit 0', guard);

    expect(guard).toBeGreaterThan(-1);
    expect(exit).toBeGreaterThan(guard);

    const branch = run.slice(guard, exit);

    expect(branch).not.toContain('curl');
    expect(branch).not.toContain('post_commit_status ');
  });

  describe('the commit status a stage puts on its commit', () => {
    const reportRun = (file: string) => stageStep(file).run;

    it('posts to the statuses API for the sha pipeline-context resolved', () => {
      const run = reportRun('10-alphaci-quality');

      expect(run).toContain(
        'https://api.github.com/repos/${GH_REPO}/statuses/${GH_SHA}',
      );
    });

    it('names a context per stage, so each can be required separately', () => {
      const bundle = buildStagedWorkflowBundle(makeTemplate(), {
        templateId: 'be-nestjs',
        serviceName: 'orders-api',
      });

      const contextFor = (path: string) => {
        const parsed = loadYaml(
          bundle.workflowFiles.find((f) => f.path.includes(path))!.yaml,
        ) as {
          jobs: Record<string, { steps?: { env?: Record<string, string> }[] }>;
        };
        return parsed.jobs['report-results']!.steps!.map(
          (step) => step.env?.['STATUS_CONTEXT'],
        ).find(Boolean);
      };

      expect(contextFor('10-alphaci-quality')).toBe('alphaci/quality');
      expect(contextFor('20-alphaci-package')).toBe('alphaci/package');
      expect(contextFor('00-alphaci-access')).toBe('alphaci/access');
    });

    it('reports a verdict on every path that reaches one', () => {
      const run = reportRun('10-alphaci-quality');

      expect(run).toContain('post_commit_status "failure"');
      expect(run).toContain('post_commit_status "error"');
      expect(run).toContain('post_commit_status "success"');
    });

    it('defines the helper before anything can exit', () => {
      const run = reportRun('10-alphaci-quality');

      expect(run.indexOf('post_commit_status() {')).toBeLessThan(
        run.indexOf('exit 0'),
      );
    });

    it('never fails the stage, and never fails it quietly', () => {
      const run = reportRun('10-alphaci-quality');

      expect(run).toContain('|| echo "::warning::Could not post the');
      expect(run).toContain('Branch protection requiring it');
    });

    it('says so rather than posting against an empty sha', () => {
      const run = reportRun('10-alphaci-quality');

      expect(run).toContain('if [ -z "${GH_SHA}" ]; then');
      expect(run).toContain('No commit sha resolved');
    });
  });

  it('posts no commit status for a stage that did no work', () => {
    const run = stageStep('20-alphaci-package').run;

    const guard = run.indexOf('"$STAGE_WORK_RAN" != "true"');
    const exit = run.indexOf('exit 0', guard);

    expect(run.slice(guard, exit)).not.toContain('post_commit_status');
  });
});

describe('the reporting job captures on success, not only on failure', () => {
  const qualityStep = (
    stack: WorkflowTemplate['stack'] = 'dotnet',
  ): { run: string; env: Record<string, string> } => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(stack), {
      templateId: 'svc',
      serviceName: 'orders-api',
    });
    const file = bundle.workflowFiles.find((candidate) =>
      candidate.path.includes('10-alphaci-quality'),
    );
    const parsed = loadYaml(file!.yaml) as {
      jobs: Record<
        string,
        { steps?: { run?: string; env?: Record<string, string> }[] }
      >;
    };
    const step = parsed.jobs['report-results']!.steps![0]!;
    return { run: step.run!, env: step.env ?? {} };
  };

  const codeLines = (run: string): string[] =>
    run
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#'));

  it('fetches the job list outside any failure conditional', () => {
    const lines = codeLines(qualityStep().run);

    const fetchAt = lines.findIndex((line) => line.startsWith('JOBS_JSON='));
    const firstFailureGuard = lines.findIndex((line) =>
      line.includes('"$CONCLUSION" = "failure"'),
    );

    expect(fetchAt).toBeGreaterThanOrEqual(0);
    expect(firstFailureGuard).toBeGreaterThanOrEqual(0);
    expect(fetchAt).toBeLessThan(firstFailureGuard);
  });

  it('collects annotations for every job, not only the failed ones', () => {
    const lines = codeLines(qualityStep().run);

    const idsAt = lines.findIndex((line) => line.startsWith('ANNOTATION_IDS='));
    const firstFailureGuard = lines.findIndex((line) =>
      line.includes('"$CONCLUSION" = "failure"'),
    );

    expect(idsAt).toBeGreaterThan(firstFailureGuard);
    const ids = lines[idsAt]!;
    expect(ids).toContain('sort_by(.conclusion != "failure")');
    expect(ids).not.toContain('select(.conclusion == "failure")');
  });

  it('sends a row per tool so one bar does not cover seven checks', () => {
    const { run } = qualityStep();

    expect(run).toContain('CHECKS=$(');
    expect(run).toContain('--argjson checks "$CHECKS"');
    expect(run).toContain('checks:$checks');
    expect(run).toContain('select(.name != "report-results")');
  });

  it('keeps the annotation level, which is what separates advice from a block', () => {
    expect(qualityStep().run).toContain('level: .annotation_level');
  });

  it('reads the advisory counts only for a stack that declares those jobs', () => {
    const dotnet = qualityStep('dotnet').env;

    expect(dotnet['SECRETS_FINDINGS']).toBe(
      '${{ needs.secrets.outputs.findings-count }}',
    );
    expect(dotnet['LICENSE_FORBIDDEN']).toBe(
      '${{ needs.licenses.outputs.forbidden-count }}',
    );
    expect(dotnet['SBOM_COMPONENTS']).toBe(
      '${{ needs.sbom.outputs.component-count }}',
    );

    const node = qualityStep('nestjs').env;

    expect(node['SECRETS_FINDINGS']).toBeUndefined();
    expect(node['LICENSE_FORBIDDEN']).toBeUndefined();
    expect(node['SBOM_COMPONENTS']).toBeUndefined();
  });

  it('omits a count that arrived empty rather than posting it as zero', () => {
    const { run } = qualityStep();

    expect(run).toContain(
      'if echo "$SECRETS_FINDINGS" | grep -qE \'^[0-9]+$\'; then',
    );
    expect(run).toContain('if [ "$FINDINGS" != "{}" ]; then');
  });
});

describe('the verify stage', () => {
  const workflowFragmentRegistry = new WorkflowFragmentRegistry([
    renderWorkflowFragment,
    vercelWorkflowFragment,
  ]);

  const renderTarget = (branchName: 'uat' | 'main') => ({
    slot: 'backend',
    provider: 'render',
    branchName,
    deploymentStrategy: 'render_image_pushed',
    dockerContext: '.',
    dockerfilePath: 'Dockerfile',
    imageName: `alphaci-backend-${branchName}-orders-api`,
    secretNames: {
      deployHookUrl: `RENDER_DEPLOY_HOOK_URL_${branchName.toUpperCase()}`,
      healthcheckUrl: `RENDER_HEALTHCHECK_URL_${branchName.toUpperCase()}`,
    },
  });

  const bundleWith = (deploymentTargets: unknown[]) =>
    buildStagedWorkflowBundle(
      makeTemplate('dotnet'),
      {
        templateId: 'be-dotnet',
        serviceName: 'orders-api',
        ...(deploymentTargets.length > 0 && { deploymentTargets }),
      } as never,
      workflowFragmentRegistry,
    );

  const verifyOf = (deploymentTargets: unknown[]) => {
    const file = bundleWith(deploymentTargets).workflowFiles.find(
      (candidate) => candidate.stage === 'verify',
    );
    return file ? (loadYaml(file.yaml) as ParsedWorkflow) : null;
  };

  it('is not emitted when nothing is deployed', () => {
    expect(verifyOf([])).toBeNull();
  });

  it('points the contract tests at the schema the running service serves', () => {
    const verify = verifyOf([renderTarget('uat')]);
    expect(verify?.jobs['contract-tests-uat']?.with?.['schema-url-path']).toBe(
      '/openapi/v1.json',
    );
  });

  describe('for a NestJS service', () => {
    const nestVerifyOf = (hasApiTestCollection: boolean | undefined) => {
      const file = buildStagedWorkflowBundle(
        makeTemplate('nestjs'),
        {
          templateId: 'be-nestjs',
          serviceName: 'orders-api',
          deploymentTargets: [renderTarget('uat'), renderTarget('main')],
          ...(hasApiTestCollection !== undefined && { hasApiTestCollection }),
        } as never,
        workflowFragmentRegistry,
      ).workflowFiles.find((candidate) => candidate.stage === 'verify');
      return file ? (loadYaml(file.yaml) as ParsedWorkflow) : null;
    };

    it('runs the scaffolded API suite against each deployed branch', () => {
      const jobs = nestVerifyOf(true)?.jobs ?? {};

      expect(jobs['api-tests-uat']?.with?.['collection-path']).toBe(
        'tests/api',
      );
      expect(jobs['api-tests-main']?.with?.['folder']).toBe('smoke');
    });

    it('skips the contract scan, because the starter publishes no schema', () => {
      expect(nestVerifyOf(true)?.jobs).not.toHaveProperty('contract-tests-uat');
    });

    it('declares no API suite for a repository that was not scaffolded with one', () => {
      expect(nestVerifyOf(undefined)?.jobs ?? {}).not.toHaveProperty(
        'api-tests-uat',
      );
    });
  });

  describe('browser-suite results', () => {
    const uiVerify = () => {
      const bundle = buildStagedWorkflowBundle(
        makeTemplate('react'),
        {
          templateId: 'fe-react',
          serviceName: 'orders-web',
          deploymentTargets: [
            {
              slot: 'standalone',
              provider: 'vercel',
              deploymentStrategy: 'vercel_ci_pushed',
              secretNames: {
                token: 'VERCEL_TOKEN_STANDALONE',
                orgId: 'VERCEL_ORG_ID_STANDALONE',
                projectId: 'VERCEL_PROJECT_ID_STANDALONE',
              },
            },
          ],
        } as never,
        workflowFragmentRegistry,
      );
      return loadYaml(
        bundle.workflowFiles.find((file) => file.stage === 'verify')!.yaml,
      ) as ParsedWorkflow;
    };

    const reportStep = (parsed: ParsedWorkflow) =>
      (parsed.jobs['report-results']?.steps ?? []).find(
        (step) => step.env?.['E2E_TOTAL_0'] !== undefined,
      );

    it('reads the counts from both branch jobs', () => {
      const env = reportStep(uiVerify())?.env ?? {};

      expect(env['E2E_TOTAL_0']).toBe(
        '${{ needs.ui-tests-uat.outputs.tests-total }}',
      );
      expect(env['E2E_FAILURES_0']).toBe(
        '${{ needs.ui-tests-uat.outputs.tests-failures }}',
      );
      expect(env['E2E_TOTAL_1']).toBe(
        '${{ needs.ui-tests-main.outputs.tests-total }}',
      );
    });

    it('puts the browser counts on results.tests, where every other tool reports', () => {
      const run = reportStep(uiVerify())?.run ?? '';

      expect(run).toContain('{tests:$tests}');
      expect(run).toContain('E2E_FAILURES_');
    });

    it('omits the counts rather than posting zeros when none were published', () => {
      const run = reportStep(uiVerify())?.run ?? '';

      expect(run).toContain("grep -qE '^[0-9]+$'");
      expect(run).toContain('-eq 0 ]; then continue');
    });

    it('reads nothing for a stack with no browser suite', () => {
      const parsed = verifyOf([renderTarget('uat')])!;

      expect(reportStep(parsed)).toBeUndefined();
    });
  });

  it('gives a browser stack UI jobs and no API jobs', () => {
    const bundle = buildStagedWorkflowBundle(
      makeTemplate('react'),
      {
        templateId: 'fe-react',
        serviceName: 'orders-web',
        deploymentTargets: [
          {
            slot: 'standalone',
            provider: 'vercel',
            deploymentStrategy: 'vercel_ci_pushed',
            secretNames: {
              token: 'VERCEL_TOKEN_STANDALONE',
              orgId: 'VERCEL_ORG_ID_STANDALONE',
              projectId: 'VERCEL_PROJECT_ID_STANDALONE',
            },
          },
        ],
      } as never,
      workflowFragmentRegistry,
    );

    const file = bundle.workflowFiles.find(
      (candidate) => candidate.stage === 'verify',
    );
    expect(file).toBeDefined();

    const parsed = loadYaml(file!.yaml) as ParsedWorkflow;
    const jobs = Object.keys(parsed.jobs);

    expect(jobs).toContain('ui-tests-uat');
    expect(jobs).toContain('ui-tests-main');
    expect(jobs.some((id) => id.startsWith('api-tests'))).toBe(false);
    expect(jobs.some((id) => id.startsWith('contract-tests'))).toBe(false);
  });

  it('hands the browser suite the Vercel automation bypass secret, for both branches', () => {
    const bundle = buildStagedWorkflowBundle(
      makeTemplate('react'),
      {
        templateId: 'fe-react',
        serviceName: 'orders-web',
        deploymentTargets: [
          {
            slot: 'standalone',
            provider: 'vercel',
            deploymentStrategy: 'vercel_ci_pushed',
            secretNames: {
              token: 'VERCEL_TOKEN_STANDALONE',
              orgId: 'VERCEL_ORG_ID_STANDALONE',
              projectId: 'VERCEL_PROJECT_ID_STANDALONE',
            },
          },
        ],
      } as never,
      workflowFragmentRegistry,
    );

    const verify = loadYaml(
      bundle.workflowFiles.find((candidate) => candidate.stage === 'verify')!
        .yaml,
    ) as ParsedWorkflow;

    for (const jobId of ['ui-tests-uat', 'ui-tests-main']) {
      expect(verify.jobs[jobId]?.secrets).toEqual({
        VERCEL_AUTOMATION_BYPASS_SECRET:
          '${{ secrets.VERCEL_FRONTEND_AUTOMATION_BYPASS_SECRET }}',
        ALPHACI_TOKEN: '${{ secrets.ALPHACI_TOKEN }}',
      });
    }
  });

  it('reads one alias variable and derives each branch hostname from it', () => {
    const bundle = buildStagedWorkflowBundle(
      makeTemplate('react'),
      {
        templateId: 'fe-react',
        serviceName: 'orders-web',
        deploymentTargets: [
          {
            slot: 'standalone',
            provider: 'vercel',
            deploymentStrategy: 'vercel_ci_pushed',
            secretNames: {
              token: 'VERCEL_TOKEN_STANDALONE',
              orgId: 'VERCEL_ORG_ID_STANDALONE',
              projectId: 'VERCEL_PROJECT_ID_STANDALONE',
            },
          },
        ],
      } as never,
      workflowFragmentRegistry,
    );

    const parsed = loadYaml(
      bundle.workflowFiles.find((candidate) => candidate.stage === 'verify')!
        .yaml,
    ) as ParsedWorkflow;
    const step = parsed.jobs['resolve-targets']?.steps?.[0];

    expect(
      Object.keys(step?.env ?? {}).filter((key) => key.startsWith('VERCEL')),
    ).toEqual(['VERCEL_ALIAS']);
    expect(step?.env?.['VERCEL_ALIAS']).toBe('${{ vars.VERCEL_ALIAS }}');
    expect(step?.run).toContain('echo "ui-main=${VERCEL_ALIAS}"');
    expect(step?.run).toContain('echo "ui-uat=uat-${VERCEL_ALIAS}"');
    expect(step?.run).toContain('require ui "VERCEL_ALIAS"');
  });

  it('tells a preview deploy which branch to pull variables for', () => {
    const bundle = buildStagedWorkflowBundle(
      makeTemplate('react'),
      {
        templateId: 'fe-react',
        serviceName: 'orders-web',
        deploymentTargets: [
          {
            slot: 'frontend',
            provider: 'vercel',
            deploymentStrategy: 'vercel_ci_pushed',
            secretNames: {
              token: 'VERCEL_FRONTEND_TOKEN',
              orgId: 'VERCEL_FRONTEND_ORG_ID',
              projectId: 'VERCEL_FRONTEND_PROJECT_ID',
            },
          },
        ],
      } as never,
      workflowFragmentRegistry,
    );

    const parsed = loadYaml(
      bundle.workflowFiles.find((candidate) => candidate.stage === 'package')!
        .yaml,
    ) as ParsedWorkflow;

    expect(
      parsed.jobs['deploy-vercel-frontend-uat']?.with?.['git-branch'],
    ).toBe('uat');
    expect(
      parsed.jobs['deploy-vercel-frontend-main']?.with?.['git-branch'],
    ).toBeUndefined();
  });

  it('checks each required variable in its own branch arm', () => {
    const verify = verifyOf([renderTarget('uat'), renderTarget('main')])!;
    const run = verify.jobs['resolve-targets']?.steps?.[0]?.run ?? '';

    expect(run).toContain('require() {');
    expect(run).toContain('require api "RENDER_HEALTHCHECK_URL_UAT"');
    expect(run).toContain('require api "RENDER_HEALTHCHECK_URL_MAIN"');
    expect(run).toContain(
      'echo "Branch ${BRANCH} runs no tests against a deployed environment."',
    );
  });

  it('disables the browser suite inner branch gate, having already scoped it', () => {
    const bundle = buildStagedWorkflowBundle(
      makeTemplate('react'),
      {
        templateId: 'fe-react',
        serviceName: 'orders-web',
        deploymentTargets: [
          {
            slot: 'standalone',
            provider: 'vercel',
            deploymentStrategy: 'vercel_ci_pushed',
            secretNames: {
              token: 'VERCEL_TOKEN_STANDALONE',
              orgId: 'VERCEL_ORG_ID_STANDALONE',
              projectId: 'VERCEL_PROJECT_ID_STANDALONE',
            },
          },
        ],
      } as never,
      workflowFragmentRegistry,
    );

    const verify = loadYaml(
      bundle.workflowFiles.find((candidate) => candidate.stage === 'verify')!
        .yaml,
    ) as ParsedWorkflow;

    for (const jobId of ['ui-tests-uat', 'ui-tests-main']) {
      expect(verify.jobs[jobId]?.with?.['run-only-on-branch']).toBe('*');
    }
    expect(verify.jobs['ui-tests-uat']?.if).toContain("== 'uat'");
    expect(verify.jobs['ui-tests-main']?.if).toContain("== 'main'");
  });

  it('takes the collection path from the toolchain, not a hardcoded guess', () => {
    const verify = verifyOf([renderTarget('uat'), renderTarget('main')])!;

    expect(verify.jobs['api-tests-uat']?.with?.['collection-path']).toBe(
      'tests/api',
    );
  });

  it('is emitted once there is a deployment to verify', () => {
    const verify = verifyOf([renderTarget('uat')]);

    expect(verify).not.toBeNull();
    expect(verify!.on.workflow_run?.workflows).toEqual([
      'ALPHACI 3 Build and Deploy',
    ]);
  });

  it('runs the whole collection on uat and only the read-only folder on main', () => {
    const verify = verifyOf([renderTarget('uat'), renderTarget('main')])!;

    expect(verify.jobs['api-tests-uat']?.with?.['folder']).toBeUndefined();
    expect(verify.jobs['api-tests-main']?.with?.['folder']).toBe('smoke');
  });

  it('points each branch at its own deployment', () => {
    const verify = verifyOf([renderTarget('uat'), renderTarget('main')])!;

    expect(verify.jobs['api-tests-uat']?.with?.['base-url']).toBe(
      '${{ needs.resolve-targets.outputs.api-uat }}',
    );
    expect(verify.jobs['api-tests-main']?.with?.['base-url']).toBe(
      '${{ needs.resolve-targets.outputs.api-main }}',
    );
  });

  it('gates each API job to its own branch', () => {
    const verify = verifyOf([renderTarget('uat'), renderTarget('main')])!;

    expect(verify.jobs['api-tests-uat']?.if).toContain("== 'uat'");
    expect(verify.jobs['api-tests-main']?.if).toContain("== 'main'");
  });

  it('counts only the test jobs as the work of the stage', () => {
    const bundle = bundleWith([renderTarget('uat'), renderTarget('main')]);
    const file = bundle.workflowFiles.find(
      (candidate) => candidate.stage === 'verify',
    );
    const parsed = loadYaml(file!.yaml) as {
      jobs: Record<string, { steps?: { env?: Record<string, string> }[] }>;
    };
    const env = parsed.jobs['report-results']!.steps![0]!.env!;

    expect(env['STAGE_WORK_RAN']).toBe(
      "${{ needs.api-tests-uat.result != 'skipped' || " +
        "needs.api-tests-main.result != 'skipped' || " +
        "needs.contract-tests-uat.result != 'skipped' }}",
    );
    expect(env['STAGE_WORK_RAN']).not.toContain('validate-access');
  });
});

describe('generated workflows never put a secret in a reusable call input', () => {
  const registry = new WorkflowFragmentRegistry([
    renderWorkflowFragment,
    vercelWorkflowFragment,
  ]);

  const targetsFor = (stack: 'dotnet' | 'react') =>
    stack === 'dotnet'
      ? (['uat', 'main'] as const).map((branchName) => ({
          slot: 'backend',
          provider: 'render',
          branchName,
          deploymentStrategy: 'render_image_pushed',
          dockerContext: '.',
          dockerfilePath: 'Dockerfile',
          imageName: `alphaci-backend-${branchName}-svc`,
          secretNames: {
            deployHookUrl: `RENDER_DEPLOY_HOOK_URL_${branchName.toUpperCase()}`,
            healthcheckUrl: `RENDER_HEALTHCHECK_URL_${branchName.toUpperCase()}`,
          },
        }))
      : (['dev', 'uat', 'main'] as const).map((branchName) => ({
          slot: 'frontend',
          provider: 'vercel',
          branchName,
          deploymentStrategy: 'vercel_cli',
          secretNames: {
            token: 'VERCEL_FRONTEND_TOKEN',
            orgId: 'VERCEL_FRONTEND_ORG_ID',
            projectId: 'VERCEL_FRONTEND_PROJECT_ID',
          },
        }));

  it.each(['dotnet', 'react'] as const)(
    'holds for every %s workflow',
    (stack) => {
      const bundle = buildStagedWorkflowBundle(
        makeTemplate(stack),
        {
          templateId: stack === 'dotnet' ? 'be-dotnet' : 'fe-react',
          serviceName: 'orders-svc',
          deploymentTargets: targetsFor(stack),
        } as never,
        registry,
      );

      const offenders: string[] = [];
      for (const file of bundle.workflowFiles) {
        const parsed = loadYaml(file.yaml) as {
          jobs?: Record<
            string,
            { uses?: string; with?: Record<string, unknown> }
          >;
        };
        for (const [jobId, job] of Object.entries(parsed.jobs ?? {})) {
          if (!job?.uses || !job.with) continue;
          for (const [input, value] of Object.entries(job.with)) {
            if (typeof value === 'string' && value.includes('secrets.')) {
              offenders.push(`${file.path} → ${jobId}.with.${input}`);
            }
          }
        }
      }

      expect(offenders).toEqual([]);
    },
  );
});

describe('chained stages read the branch from the context job', () => {
  const registry = new WorkflowFragmentRegistry([
    renderWorkflowFragment,
    vercelWorkflowFragment,
  ]);

  const vercelTargets = (['dev', 'uat', 'main'] as const).map((branchName) => ({
    slot: 'frontend',
    provider: 'vercel',
    branchName,
    deploymentStrategy: 'vercel_cli',
    secretNames: {
      token: 'VERCEL_FRONTEND_TOKEN',
      orgId: 'VERCEL_FRONTEND_ORG_ID',
      projectId: 'VERCEL_FRONTEND_PROJECT_ID',
    },
  }));

  const chainedFiles = () =>
    buildStagedWorkflowBundle(
      makeTemplate('react'),
      {
        templateId: 'fe-react',
        serviceName: 'orders-web',
        deploymentTargets: vercelTargets,
      } as never,
      registry,
    ).workflowFiles.filter((file) =>
      ['quality', 'package', 'verify'].includes(file.stage),
    );

  it('never branch-scopes a job on the event', () => {
    const offenders: string[] = [];

    for (const file of chainedFiles()) {
      const parsed = loadYaml(file.yaml) as {
        jobs?: Record<string, { if?: string }>;
      };
      for (const [jobId, job] of Object.entries(parsed.jobs ?? {})) {
        if (
          typeof job?.if === 'string' &&
          job.if.includes('github.event.workflow_run.head_branch')
        ) {
          offenders.push(`${file.path} → ${jobId}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  it('checks out the originating commit, not the default branch', () => {
    const offenders: string[] = [];

    for (const file of chainedFiles()) {
      const parsed = loadYaml(file.yaml) as {
        jobs?: Record<string, { with?: Record<string, unknown> }>;
      };
      for (const [jobId, job] of Object.entries(parsed.jobs ?? {})) {
        const ref = job?.with?.['checkout-ref'];
        if (
          typeof ref === 'string' &&
          ref.includes('github.event.workflow_run.head_sha')
        ) {
          offenders.push(`${file.path} → ${jobId}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  it('gives every chained stage a context job to read from', () => {
    for (const file of chainedFiles()) {
      const parsed = loadYaml(file.yaml) as { jobs?: Record<string, unknown> };
      expect(Object.keys(parsed.jobs ?? {})).toContain('pipeline-context');
    }
  });
});

describe('no chained stage can cancel another branch', () => {
  const bundle = () =>
    buildStagedWorkflowBundle(
      makeTemplate('dotnet'),
      { templateId: 'be-dotnet', serviceName: 'orders-api' },
      new WorkflowFragmentRegistry([
        renderWorkflowFragment,
        vercelWorkflowFragment,
      ]),
    );

  it('gives no chained stage a concurrency group at all', () => {
    const chained = bundle().workflowFiles.filter((file) =>
      ['quality', 'package', 'verify'].includes(file.stage),
    );

    expect(chained.length).toBeGreaterThan(0);
    for (const file of chained) {
      const parsed = loadYaml(file.yaml) as { concurrency?: unknown };
      expect(parsed.concurrency).toBeUndefined();
    }
  });

  it('leaves the push-triggered access stage alone', () => {
    const access = bundle().workflowFiles.find(
      (file) => file.stage === 'access',
    );
    const parsed = loadYaml(access!.yaml) as { concurrency?: unknown };

    expect(parsed.concurrency).toBeUndefined();
  });

  it('keeps the env guard serialized per ref, where the branch is knowable', () => {
    const guard = bundle().workflowFiles.find((file) => file.stage === 'guard');
    const parsed = loadYaml(guard!.yaml) as {
      concurrency?: { group?: string; 'cancel-in-progress'?: boolean };
    };

    expect(parsed.concurrency?.group).toContain('github.ref');
    expect(parsed.concurrency?.['cancel-in-progress']).toBe(false);
  });
});

describe('promotion PR pairing input (sibling-repo)', () => {
  const promotionJobs = (options: { siblingRepoFullName?: string } = {}) => {
    const bundle = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
      ...options,
    });
    const pkg = loadYaml(bundle.workflowFiles[2]!.yaml) as ParsedWorkflow;
    return {
      bundle,
      toUat: pkg.jobs['promote-to-uat'],
      toMain: pkg.jobs['promote-to-main'],
    };
  };

  it('passes the sibling repo to both promotion hops for a multi-repo pair', () => {
    const { toUat, toMain } = promotionJobs({
      siblingRepoFullName: 'org/orders-fe',
    });

    expect(toUat?.with?.['sibling-repo']).toBe('org/orders-fe');
    expect(toMain?.with?.['sibling-repo']).toBe('org/orders-fe');
  });

  it('omits the input entirely for single-repo pipelines', () => {
    const { toUat, toMain } = promotionJobs();

    expect(Object.keys(toUat?.with ?? {})).toEqual([
      'pipeline-kind',
      'direction',
      'system1-name',
      'pipeline-result',
    ]);
    expect(toMain?.with).not.toHaveProperty('sibling-repo');
  });

  it('leaves every generated file byte-for-byte identical when there is no sibling', () => {
    const plain = promotionJobs().bundle.workflowFiles.map((f) => f.yaml);
    const explicitUndefined = buildStagedWorkflowBundle(makeTemplate(), {
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
    }).workflowFiles.map((f) => f.yaml);

    expect(explicitUndefined).toEqual(plain);
    expect(plain.join('\n')).not.toContain('sibling-repo');
  });

  it('changes nothing but the two sibling-repo lines when a sibling is set', () => {
    const before = promotionJobs().bundle.workflowFiles.map((f) => f.yaml);
    const after = promotionJobs({
      siblingRepoFullName: 'org/orders-fe',
    }).bundle.workflowFiles.map((f) => f.yaml);

    expect(
      after.map((y) => y.split('\n').length - before[0]!.split('\n').length),
    ).toBeDefined();
    const strip = (y: string) =>
      y
        .split('\n')
        .filter((line) => !line.includes('sibling-repo'))
        .join('\n');
    expect(after.map(strip)).toEqual(before);
    expect(
      after
        .join('\n')
        .split('\n')
        .filter((l) => l.includes('sibling-repo')),
    ).toHaveLength(2);
  });
});

describe('generated CI against a stale API base', () => {
  const STALE = 'http://localhost:4000';
  const CURRENT = 'https://api.alphaci.test';
  const registry = new WorkflowFragmentRegistry([
    renderWorkflowFragment,
    vercelWorkflowFragment,
  ]);

  function buildUnder(
    base: string,
    extra: Partial<Parameters<typeof buildStagedWorkflowBundle>[1]> = {},
  ): ReturnType<typeof buildStagedWorkflowBundle> {
    const previous = process.env['PLATFORM_PUBLIC_URL'];
    process.env['PLATFORM_PUBLIC_URL'] = base;
    try {
      let built: ReturnType<typeof buildStagedWorkflowBundle> | undefined;
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const fresh =
          require('./staged-workflow.builder') as typeof import('./staged-workflow.builder');
        built = fresh.buildStagedWorkflowBundle(
          makeTemplate(),
          {
            templateId: 'be-nestjs',
            serviceName: 'orders-api',
            ...extra,
          },
          registry,
        );
      });
      if (!built) throw new Error('the builder did not produce a bundle');
      return built;
    } finally {
      if (previous === undefined) {
        delete process.env['PLATFORM_PUBLIC_URL'];
      } else {
        process.env['PLATFORM_PUBLIC_URL'] = previous;
      }
    }
  }

  it('leaves no trace of the stale base once every generated file is rewritten', () => {
    const bundle = buildUnder(STALE);

    expect(
      bundle.workflowFiles.filter((file) => file.yaml.includes(STALE)).length,
    ).toBeGreaterThan(0);
    for (const file of bundle.workflowFiles) {
      const rewritten = rewriteCiApiBase(file.yaml, CURRENT).content;
      expect({ path: file.path, stale: rewritten.includes(STALE) }).toEqual({
        path: file.path,
        stale: false,
      });
    }
  });

  it('leaves no stale base in an environment pipeline, whose promote and release jobs name the base too', () => {
    const bundle = buildUnder(STALE, {
      environments: [
        {
          id: 'env-develop',
          slug: 'develop',
          sourceBranch: 'develop',
          position: 0,
          role: 'non_production',
        },
        {
          id: 'env-staging',
          slug: 'staging',
          sourceBranch: 'staging',
          position: 1,
          role: 'non_production',
        },
        {
          id: 'env-main',
          slug: 'main',
          sourceBranch: 'main',
          position: 2,
          role: 'production',
        },
      ],
      environmentTargets: [
        {
          environmentId: 'env-develop',
          slot: 'backend',
          targetId: 'target-develop',
          provider: 'render',
        },
        {
          environmentId: 'env-staging',
          slot: 'backend',
          targetId: 'target-staging',
          provider: 'render',
        },
        {
          environmentId: 'env-main',
          slot: 'backend',
          targetId: 'target-main',
          provider: 'render',
        },
      ],
    });

    expect(
      bundle.workflowFiles.filter((file) => file.yaml.includes(STALE)).length,
    ).toBeGreaterThan(0);
    for (const file of bundle.workflowFiles) {
      const rewritten = rewriteCiApiBase(file.yaml, CURRENT).content;
      expect({ path: file.path, stale: rewritten.includes(STALE) }).toEqual({
        path: file.path,
        stale: false,
      });
    }
  });

  it('generates the current base when the builder runs under it', () => {
    const bundle = buildUnder(CURRENT);

    expect(
      bundle.workflowFiles.some((file) => file.yaml.includes(CURRENT)),
    ).toBe(true);
  });
});
