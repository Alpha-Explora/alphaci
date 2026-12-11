import { loadYaml } from './yaml';

import { resolveCentralWorkflowBase } from '#kernel/config/central-workflow';
import { WorkflowFragmentRegistry } from '#kernel/ports/workflow-fragment.port';
import { renderWorkflowFragment } from '#modules/runtime/infrastructure/providers/render/render-workflow.fragment';
import { vercelWorkflowFragment } from '#modules/runtime/infrastructure/providers/vercel/vercel-workflow.fragment';

import type { WorkflowTemplate } from '../catalog/catalog.service';
import { TEMPLATE_STACK_KINDS } from '../catalog/catalog.service';
import { buildStagedWorkflowBundle } from './staged-workflow.builder';
import type { StagedWorkflowOptions } from './staged-workflow.builder';

const EXPECTED_CENTRAL_WORKFLOWS = [
  'backend-tests.yml',
  'bruno-api-test.yml',
  'docker-build.yml',
  'dotnet-analyze.yml',
  'dotnet-audit.yml',
  'dotnet-format.yml',
  'dotnet-license-scan.yml',
  'dotnet-sbom.yml',
  'dotnet-test.yml',
  'frontend-tests.yml',
  'gitleaks-scan.yml',
  'lint-check.yml',
  'playwright-e2e.yml',
  'production-gate.yml',
  'promotion.yml',
  'release.yml',
  'schemathesis-scan.yml',
  'security-scan.yml',
  'sonarcloud-dotnet-scan.yml',
  'sonarcloud-scan.yml',
  'vercel-deploy.yml',
];

const ALL_STACKS: WorkflowTemplate['stack'][] = [
  'nextjs',
  'react',
  'nestjs',
  'nodejs',
  'react-native',
  'expo',
  'dotnet',
];

const makeTemplate = (stack: WorkflowTemplate['stack']): WorkflowTemplate => ({
  id: `tpl-${stack}`,
  name: `${stack} pipeline`,
  description: `${stack} service pipeline`,
  iconName: 'server',
  categories: [stack],
  filePatterns: ['**/*.ts'],
  stack,
  kind: TEMPLATE_STACK_KINDS[stack],
  propertiesPath: '/properties.json',
  workflowPath: '/template.yml',
});

interface ParsedWorkflow {
  jobs: Record<string, { uses?: string } | undefined>;
}

function centralWorkflowsIn(yamlText: string): string[] {
  const parsed = loadYaml(yamlText) as ParsedWorkflow;
  const base = `${resolveCentralWorkflowBase()}/`;

  return Object.values(parsed.jobs ?? {})
    .map((job) => job?.uses)
    .filter((uses): uses is string => typeof uses === 'string')
    .filter((uses) => uses.startsWith(base))
    .map((uses) => uses.slice(base.length).split('@')[0]!);
}

describe('staged workflow generator: central workflow contract', () => {
  const registry = new WorkflowFragmentRegistry([
    renderWorkflowFragment,
    vercelWorkflowFragment,
  ]);

  function collectEveryEmittedWorkflow(): string[] {
    const emitted = new Set<string>();

    const targetSets: NonNullable<
      StagedWorkflowOptions['deploymentTargets']
    >[] = [
      [],
      [
        {
          slot: 'backend',
          provider: 'render',
          branchName: 'uat',
          deploymentStrategy: 'render_image_pushed',
          dockerContext: '.',
          dockerfilePath: 'Dockerfile',
          imageName: 'alphaci-backend',
          secretNames: {
            healthcheckUrl: 'RENDER_HEALTHCHECK_URL_UAT',
          },
        },
      ],
      [
        {
          slot: 'frontend',
          provider: 'vercel',
          branchName: 'main',
          deploymentStrategy: 'vercel_git',
          secretNames: {
            token: 'VERCEL_TOKEN',
            orgId: 'VERCEL_ORG_ID',
            projectId: 'VERCEL_PROJECT_ID',
          },
        },
      ],
    ];

    for (const stack of ALL_STACKS) {
      for (const deploymentTargets of targetSets) {
        const bundle = buildStagedWorkflowBundle(
          makeTemplate(stack),
          {
            templateId: `tpl-${stack}`,
            serviceName: 'orders-api',
            ...(deploymentTargets.length > 0 && { deploymentTargets }),
          },
          registry,
        );

        for (const file of bundle.workflowFiles) {
          for (const workflow of centralWorkflowsIn(file.yaml)) {
            emitted.add(workflow);
          }
        }
      }
    }

    return [...emitted].sort();
  }

  it('emits uses: for exactly the central workflows we expect to exist', () => {
    expect(collectEveryEmittedWorkflow()).toEqual(EXPECTED_CENTRAL_WORKFLOWS);
  });

  it('builds every uses: from the configured repository, never a literal', () => {
    const base = resolveCentralWorkflowBase();
    const bundle = buildStagedWorkflowBundle(
      makeTemplate('nestjs'),
      { templateId: 'tpl-nestjs', serviceName: 'orders-api' },
      registry,
    );

    const allUses = bundle.workflowFiles.flatMap((file) =>
      Object.values((loadYaml(file.yaml) as ParsedWorkflow).jobs ?? {})
        .map((job) => job?.uses)
        .filter((uses): uses is string => typeof uses === 'string'),
    );

    expect(allUses.length).toBeGreaterThan(0);
    for (const uses of allUses) {
      expect(uses.startsWith(`${base}/`)).toBe(true);
    }
  });

  it('has no GCP workflow fragment — known gap, deploy jobs are silently skipped', () => {
    expect(registry.get('render')).toBeDefined();
    expect(registry.get('vercel')).toBeDefined();
    expect(registry.get('gcp')).toBeUndefined();

    expect(EXPECTED_CENTRAL_WORKFLOWS).not.toContain(
      'gcp-cloud-run-deploy.yml',
    );
  });
});
