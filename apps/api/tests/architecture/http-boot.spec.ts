import type { OpenAPIObject } from '@nestjs/swagger';
import request from 'supertest';

import type { ProviderReleaserRegistryPort } from '../../src/modules/runtime/application/ports/provider-releaser.port';

Object.assign(process.env, {
  NODE_ENV: 'test',
  SESSION_SECRET: 'test-only-session-secret-that-is-at-least-32-bytes',
  HIERARCHY_GITHUB_SYNC_MODE: 'stub',
  SESSION_STORE_DRIVER: 'memory',
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'test-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
  ALLOWED_ORIGINS: 'http://localhost:3000',
  FRONTEND_URL: 'http://localhost:3000',
  GITHUB_CLIENT_ID: 'test-client-id',
  GITHUB_CLIENT_SECRET: 'test-client-secret',
  ENV_PROVISIONING_ENABLED: 'false',
  ENV_PROVISIONING_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createHttpApplication } =
  require('../../src/main.js') as typeof import('../../src/main.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createApiDocument } =
  require('../../src/kernel/http/api-docs/api-document.js') as typeof import('../../src/kernel/http/api-docs/api-document.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DeploymentStrategyResolver } =
  require('../../src/modules/runtime/domain/deployment-strategy.resolver.js') as typeof import('../../src/modules/runtime/domain/deployment-strategy.resolver.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { PROVIDER_RELEASER_REGISTRY } =
  require('../../src/modules/runtime/application/ports/provider-releaser.port.js') as typeof import('../../src/modules/runtime/application/ports/provider-releaser.port.js');
const { MemberDirectoryService, MemberDirectorySource } =
  require('../../src/modules/identity-access/directory/index.js') as typeof import('../../src/modules/identity-access/directory/index.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CI_STAGE_RESULTS_LOOKUP } =
  require('../../src/kernel/ports/ci-stage-results.port.js') as typeof import('../../src/kernel/ports/ci-stage-results.port.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { PROJECT_VISIBILITY_LOOKUP } =
  require('../../src/kernel/ports/project-visibility.port.js') as typeof import('../../src/kernel/ports/project-visibility.port.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CiRunReportsRepository } =
  require('../../src/modules/pipelines/ci/infrastructure/ci-run-reports.repository.js') as typeof import('../../src/modules/pipelines/ci/infrastructure/ci-run-reports.repository.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ProjectsRepository } =
  require('../../src/modules/projects/infrastructure/projects.repository.js') as typeof import('../../src/modules/projects/infrastructure/projects.repository.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { AuditEventPublisher } =
  require('../../src/kernel/events/platform-event-publisher.js') as typeof import('../../src/kernel/events/platform-event-publisher.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { QaAutomationDispatchService } =
  require('../../src/modules/projects/application/qa-runs/qa-automation-dispatch.service.js') as typeof import('../../src/modules/projects/application/qa-runs/qa-automation-dispatch.service.js');

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { QaCommitResolutionService } =
  require('../../src/modules/projects/application/qa-runs/qa-commit-resolution.service.js') as typeof import('../../src/modules/projects/application/qa-runs/qa-commit-resolution.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ProjectProvisioningApplicationService } =
  require('../../src/modules/projects/application/lifecycle/project-provisioning-application.service.js') as typeof import('../../src/modules/projects/application/lifecycle/project-provisioning-application.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { NotificationEventPublisher } =
  require('../../src/kernel/events/platform-event-publisher.js') as typeof import('../../src/kernel/events/platform-event-publisher.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { QaProjectRunsService } =
  require('../../src/modules/projects/application/qa-runs/qa-project-runs.service.js') as typeof import('../../src/modules/projects/application/qa-runs/qa-project-runs.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { StoryUpdateService } =
  require('../../src/modules/projects/application/qa-checklists/story-update.service.js') as typeof import('../../src/modules/projects/application/qa-checklists/story-update.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { QaRequirementsService } =
  require('../../src/modules/projects/application/qa-checklists/qa-requirements.service.js') as typeof import('../../src/modules/projects/application/qa-checklists/qa-requirements.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { QaProjectContextService } =
  require('../../src/modules/projects/application/qa-checklists/qa-project-context.service.js') as typeof import('../../src/modules/projects/application/qa-checklists/qa-project-context.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DELIVERY_PROJECT_DATA_CLEANUP } =
  require('../../src/kernel/ports/delivery-project-data-cleanup.port.js') as typeof import('../../src/kernel/ports/delivery-project-data-cleanup.port.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { PROJECT_REQUIREMENTS_READINESS } =
  require('../../src/kernel/ports/project-requirements-readiness.port.js') as typeof import('../../src/kernel/ports/project-requirements-readiness.port.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ProjectRequirementsReadinessAdapter } =
  require('../../src/modules/projects/application/qa-checklists/project-requirements-readiness.adapter.js') as typeof import('../../src/modules/projects/application/qa-checklists/project-requirements-readiness.adapter.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { RepositoriesService } =
  require('../../src/modules/identity-access/hierarchy/application/repositories.service.js') as typeof import('../../src/modules/identity-access/hierarchy/application/repositories.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ProjectFoldersService } =
  require('../../src/modules/identity-access/hierarchy/application/project-folders.service.js') as typeof import('../../src/modules/identity-access/hierarchy/application/project-folders.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DeliveryProjectsService } =
  require('../../src/modules/identity-access/hierarchy/application/delivery-projects.service.js') as typeof import('../../src/modules/identity-access/hierarchy/application/delivery-projects.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { QaChecklistsService } =
  require('../../src/modules/projects/application/qa-checklists/qa-checklists.service.js') as typeof import('../../src/modules/projects/application/qa-checklists/qa-checklists.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ProjectWorkflowsService } =
  require('../../src/modules/projects/application/workflows/project-workflows.service.js') as typeof import('../../src/modules/projects/application/workflows/project-workflows.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { QaUatHeadsService } =
  require('../../src/modules/projects/application/qa-runs/qa-uat-heads.service.js') as typeof import('../../src/modules/projects/application/qa-runs/qa-uat-heads.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { QaPromotionService } =
  require('../../src/modules/projects/application/qa-runs/qa-promotion.service.js') as typeof import('../../src/modules/projects/application/qa-runs/qa-promotion.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ProjectIterationsService } =
  require('../../src/modules/projects/application/qa-checklists/project-iterations.service.js') as typeof import('../../src/modules/projects/application/qa-checklists/project-iterations.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ProjectIterationsRepository } =
  require('../../src/modules/projects/infrastructure/project-iterations.repository.js') as typeof import('../../src/modules/projects/infrastructure/project-iterations.repository.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { QaProjectDeliveryService } =
  require('../../src/modules/projects/application/qa-runs/qa-project-delivery.service.js') as typeof import('../../src/modules/projects/application/qa-runs/qa-project-delivery.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ProjectIterationStartService } =
  require('../../src/modules/projects/application/qa-runs/project-iteration-start.service.js') as typeof import('../../src/modules/projects/application/qa-runs/project-iteration-start.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { QaRunAttachmentsService } =
  require('../../src/modules/projects/application/qa-runs/qa-run-attachments.service.js') as typeof import('../../src/modules/projects/application/qa-runs/qa-run-attachments.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { APP_ROLE_LOOKUP } =
  require('../../src/kernel/ports/app-role.port.js') as typeof import('../../src/kernel/ports/app-role.port.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { AccessDirectoryService } =
  require('../../src/modules/identity-access/access-directory/access-directory.service.js') as typeof import('../../src/modules/identity-access/access-directory/access-directory.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CustomDomainsService } =
  require('../../src/modules/runtime/application/custom-domains.service.js') as typeof import('../../src/modules/runtime/application/custom-domains.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DeploymentTargetsService } =
  require('../../src/modules/runtime/application/deployment-targets.service.js') as typeof import('../../src/modules/runtime/application/deployment-targets.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ProviderConnectionsService } =
  require('../../src/modules/runtime/application/provider-connections.service.js') as typeof import('../../src/modules/runtime/application/provider-connections.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { RepoConfigBrokerService } =
  require('../../src/modules/identity-access/hierarchy/application/repo-config-broker.service.js') as typeof import('../../src/modules/identity-access/hierarchy/application/repo-config-broker.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { AssignmentsService } =
  require('../../src/modules/identity-access/hierarchy/application/assignments.service.js') as typeof import('../../src/modules/identity-access/hierarchy/application/assignments.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ExistingReposService } =
  require('../../src/modules/projects/application/existing-repos/existing-repos.service.js') as typeof import('../../src/modules/projects/application/existing-repos/existing-repos.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { GithubController } =
  require('../../src/modules/pipelines/github/api/github.controller.js') as typeof import('../../src/modules/pipelines/github/api/github.controller.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DEPLOYMENT_PROJECT_REFERENCE_LOOKUP } =
  require('../../src/kernel/ports/deployment-runtime.port.js') as typeof import('../../src/kernel/ports/deployment-runtime.port.js');

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { AUDIT_EXTERNAL_INGEST_PORT } =
  require('../../src/kernel/ports/audit.port.js') as typeof import('../../src/kernel/ports/audit.port.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ProjectGithubActivityService } =
  require('../../src/modules/projects/application/github-activity/project-github-activity.service.js') as typeof import('../../src/modules/projects/application/github-activity/project-github-activity.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ProjectBranchProtectionService } =
  require('../../src/modules/projects/application/branch-protection/project-branch-protection.service.js') as typeof import('../../src/modules/projects/application/branch-protection/project-branch-protection.service.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ProjectAuditService } =
  require('../../src/modules/projects/application/audit/project-audit.service.js') as typeof import('../../src/modules/projects/application/audit/project-audit.service.js');

type OperationObject = NonNullable<OpenAPIObject['paths'][string]['post']>;

function bodyReference(body: OperationObject['requestBody']): string | null {
  const schema =
    body && 'content' in body ? body.content['application/json']?.schema : null;
  return schema && '$ref' in schema
    ? (schema.$ref.split('/').at(-1) ?? null)
    : null;
}

describe('HTTP application boot', () => {
  it('documents the fields of every request body', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const { paths, components } = createApiDocument(app);
      const bodies = Object.values(paths).flatMap((path) =>
        Object.values(path as Record<string, OperationObject>).flatMap(
          ({ requestBody }) => bodyReference(requestBody) ?? [],
        ),
      );
      const undocumented = [...new Set(bodies)].filter((name) => {
        const schema = components?.schemas?.[name];
        return (
          !schema ||
          !('properties' in schema) ||
          !Object.keys(schema.properties ?? {}).length
        );
      });

      expect(bodies.length).toBeGreaterThan(50);
      expect(undocumented).toEqual([]);
    } finally {
      await app.close();
    }
  }, 60_000);

  it('initializes the real Express middleware and serves health without a DB', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const response = await request(app.getHttpServer())
        .get('/api/v1/health')
        .set('x-correlation-id', 'architecture-smoke-correlation-id');

      expect([200, 503]).toContain(response.status);
      expect(response.headers['x-correlation-id']).toBe(
        'architecture-smoke-correlation-id',
      );
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      if (response.status === 200) {
        expect(response.body).toEqual(
          expect.objectContaining({
            status: expect.any(String),
            checks: expect.any(Object),
          }),
        );
      } else {
        expect(response.body).toEqual(
          expect.objectContaining({
            statusCode: 503,
            path: '/api/v1/health',
            correlationId: 'architecture-smoke-correlation-id',
          }),
        );
      }
    } finally {
      await app.close();
    }
  }, 60_000);

  it('resolves managed hosting to the strategies the secrets installers act on', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const resolver = app.get(DeploymentStrategyResolver, { strict: false });

      expect(
        resolver.resolve({
          provider: 'vercel',
          ownershipMode: 'flowci_managed',
        }),
      ).toBe('vercel_ci_pushed');
      expect(
        resolver.resolve({
          provider: 'render',
          ownershipMode: 'flowci_managed',
        }),
      ).toBe('render_image_pushed');
    } finally {
      await app.close();
    }
  }, 60_000);

  it('composes a releaser for the provider that needs one', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const releasers = app.get<ProviderReleaserRegistryPort>(
        PROVIDER_RELEASER_REGISTRY,
        { strict: false },
      );

      expect(releasers.get('render')).toBeDefined();
      expect(releasers.get('vercel')).toBeUndefined();
    } finally {
      await app.close();
    }
  }, 60_000);

  it('composes the member directory with the GitHub org source by default', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const source = app.get(MemberDirectorySource, { strict: false });
      const service = app.get(MemberDirectoryService, { strict: false });

      expect(source.constructor.name).toBe('GithubOrgDirectorySource');
      expect(service.describe().source).toBe('github_org');
    } finally {
      await app.close();
    }
  }, 60_000);

  it('resolves CI_STAGE_RESULTS_LOOKUP to the real CI reports repository', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const lookup = app.get(CI_STAGE_RESULTS_LOOKUP, { strict: false });
      expect(lookup).toBeInstanceOf(CiRunReportsRepository);
      expect(typeof lookup.latestStageReports).toBe('function');
    } finally {
      await app.close();
    }
  }, 60_000);

  it('resolves PROJECT_VISIBILITY_LOOKUP globally, without Pipelines importing Projects', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const lookup = app.get(PROJECT_VISIBILITY_LOOKUP, { strict: false });
      expect(lookup).toBeInstanceOf(ProjectsRepository);
      expect(typeof lookup.listVisibleReportProjects).toBe('function');
    } finally {
      await app.close();
    }
  }, 60_000);

  it('gives QaAutomationDispatchService a real AuditEventPublisher, not a silently-undefined optional', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const auditEventPublisher = app.get(AuditEventPublisher, {
        strict: false,
      });
      const dispatchService = app.get(QaAutomationDispatchService, {
        strict: false,
      });
      const injected = (
        dispatchService as unknown as { auditEventsService?: unknown }
      ).auditEventsService;

      expect(auditEventPublisher).toBeInstanceOf(AuditEventPublisher);
      expect(injected).toBeInstanceOf(AuditEventPublisher);
      expect(injected).toBe(auditEventPublisher);
    } finally {
      await app.close();
    }
  }, 60_000);

  it('gives the QA write paths the real QaUatHeadsService write-credential resolver', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const heads = app.get(QaUatHeadsService, { strict: false });
      expect(typeof heads.resolveWriteCredential).toBe('function');
      for (const service of [QaAutomationDispatchService, QaPromotionService]) {
        const resolved: unknown = app.get(service, { strict: false });
        const instance = resolved as { heads?: unknown };
        expect(instance.heads).toBeInstanceOf(QaUatHeadsService);
        expect(instance.heads).toBe(heads);
      }
    } finally {
      await app.close();
    }
  }, 60_000);

  it('wires the returned-to-dev author lookup and the project_created fan-out', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const resolved: unknown = app.get(QaCommitResolutionService, {
        strict: false,
      });
      const resolution = resolved as {
        platformAdmin?: { findUserIdByGithubLogin?: unknown };
      };
      expect(typeof resolution.platformAdmin?.findUserIdByGithubLogin).toBe(
        'function',
      );

      const provisioningResolved: unknown = app.get(
        ProjectProvisioningApplicationService,
        { strict: false },
      );
      const provisioning = provisioningResolved as {
        support: { notificationEventPublisher?: unknown };
      };
      expect(provisioning.support.notificationEventPublisher).toBe(
        app.get(NotificationEventPublisher, { strict: false }),
      );
    } finally {
      await app.close();
    }
  }, 60_000);
  it.each([
    ['QaProjectRunsService', () => QaProjectRunsService, true],
    ['QaRequirementsService', () => QaRequirementsService, false],
    ['ProjectWorkflowsService', () => ProjectWorkflowsService, true],
    ['QaPromotionService', () => QaPromotionService, true],
  ] as const)(
    'gives %s its real audit (and notification) publishers',
    async (_name, service, hasNotifications) => {
      const app = await createHttpApplication();
      await app.init();

      try {
        const resolved: unknown = app.get(service(), { strict: false });
        const instance = resolved as {
          auditEventsService?: unknown;
          notificationEventsService?: unknown;
        };
        expect(instance.auditEventsService).toBe(
          app.get(AuditEventPublisher, { strict: false }),
        );
        if (hasNotifications) {
          expect(instance.notificationEventsService).toBe(
            app.get(NotificationEventPublisher, { strict: false }),
          );
        }
      } finally {
        await app.close();
      }
    },
    60_000,
  );

  it('gives the story update its real audit and notification publishers', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const service: unknown = app.get(StoryUpdateService, { strict: false });
      const stories = service as Record<
        string,
        Record<string, unknown> | undefined
      >;
      const audit = app.get(AuditEventPublisher, { strict: false });
      const notifications = app.get(NotificationEventPublisher, {
        strict: false,
      });
      expect(stories['audit']).toBe(audit);
      expect(stories['cardEvents']?.['audit']).toBe(audit);
      expect(stories['cardEvents']?.['notifications']).toBe(notifications);
      expect(stories['readyForQa']?.['notifications']).toBe(notifications);
    } finally {
      await app.close();
    }
  }, 60_000);

  it('wires the Project requirements readiness port to its real implementation', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const readiness = app.get(PROJECT_REQUIREMENTS_READINESS, {
        strict: false,
      });
      expect(readiness).toBeInstanceOf(ProjectRequirementsReadinessAdapter);

      const repositories: unknown = app.get(RepositoriesService, {
        strict: false,
      });
      expect(
        (repositories as { requirementsReadiness?: unknown })
          .requirementsReadiness,
      ).toBe(readiness);
      const folders: unknown = app.get(ProjectFoldersService, {
        strict: false,
      });
      expect(
        (folders as { requirementsReadiness?: unknown }).requirementsReadiness,
      ).toBe(readiness);

      const provisioning: unknown = app.get(
        ProjectProvisioningApplicationService,
        { strict: false },
      );
      const support = (
        provisioning as {
          support: { requirementsReadiness?: unknown };
        }
      ).support;
      expect(support.requirementsReadiness).toBe(readiness);
    } finally {
      await app.close();
    }
  });

  it('wires ProjectIterationsService into every Project-scoped QA service', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const iterations = app.get(ProjectIterationsService, { strict: false });
      const wired = iterations as unknown as {
        iterations?: unknown;
        access?: unknown;
        projectContext?: unknown;
      };
      expect(wired.iterations).toBeInstanceOf(ProjectIterationsRepository);
      expect(wired.projectContext).toBe(
        app.get(QaProjectContextService, { strict: false }),
      );
      expect(typeof wired.access).toBe('object');

      for (const service of [
        QaProjectRunsService,
        QaRequirementsService,
        QaChecklistsService,
        QaPromotionService,
        QaRunAttachmentsService,
        QaAutomationDispatchService,
        ProjectRequirementsReadinessAdapter,
      ]) {
        const resolved: unknown = app.get(service, { strict: false });
        expect((resolved as { iterations?: unknown }).iterations).toBe(
          iterations,
        );
      }
    } finally {
      await app.close();
    }
  }, 60_000);

  it('wires the start-iteration service with its real collaborators (no undefined optional publishers)', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const starter = app.get(ProjectIterationStartService, { strict: false });
      const wired = starter as unknown as Record<string, unknown>;
      for (const dependency of [
        'access',
        'projectContext',
        'iterations',
        'auditEventsService',
        'notificationEventsService',
      ]) {
        expect([dependency, wired[dependency]]).toEqual([
          dependency,
          expect.anything(),
        ]);
      }
      expect(wired['iterations']).toBe(
        app.get(ProjectIterationsService, { strict: false }),
      );
    } finally {
      await app.close();
    }
  }, 60_000);

  it('wires the delivery service with its real collaborators and gives the promotion service the same one', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const delivery = app.get(QaProjectDeliveryService, { strict: false });
      const wired = delivery as unknown as Record<string, unknown>;
      for (const dependency of [
        'access',
        'projectContext',
        'requirements',
        'projectRuns',
        'heads',
        'iterations',
        'githubService',
        'auditEventsService',
        'notificationEventsService',
      ]) {
        expect([dependency, wired[dependency]]).toEqual([
          dependency,
          expect.anything(),
        ]);
      }
      expect(
        typeof (wired['githubService'] as Record<string, unknown>)[
          'getBranchRelation'
        ],
      ).toBe('function');
      expect(wired['iterations']).toBe(
        app.get(ProjectIterationsService, { strict: false }),
      );

      const promotion = app.get(QaPromotionService, { strict: false });
      expect((promotion as unknown as { delivery?: unknown }).delivery).toBe(
        delivery,
      );
    } finally {
      await app.close();
    }
  }, 60_000);

  it('serves Merge all behind the session guard', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const response = await request(app.getHttpServer()).post(
        '/api/v1/delivery-projects/11111111-1111-4111-8111-111111111111/promotion/merge-all',
      );
      expect(response.status).toBe(401);
    } finally {
      await app.close();
    }
  }, 60_000);

  it('serves the Iteration routes behind the session guard', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      for (const path of [
        '/api/v1/delivery-projects/11111111-1111-4111-8111-111111111111/iterations',
        '/api/v1/delivery-projects/11111111-1111-4111-8111-111111111111/iterations/current',
      ]) {
        const response = await request(app.getHttpServer()).get(path);
        expect(response.status).toBe(401);
      }
      const start = await request(app.getHttpServer()).post(
        '/api/v1/delivery-projects/11111111-1111-4111-8111-111111111111/iterations',
      );
      expect(start.status).toBe(401);
    } finally {
      await app.close();
    }
  }, 60_000);

  it('wires the Project context ports and the Project delete cleanup', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const context: unknown = app.get(QaProjectContextService, {
        strict: false,
      });
      const wired = context as {
        projectLink?: {
          getDeliveryProject?: unknown;
          listDeliveryProjectsForGroup?: unknown;
        };
        deploymentTargets?: { listDeploymentTargets?: unknown };
      };
      expect(typeof wired.projectLink?.getDeliveryProject).toBe('function');
      expect(typeof wired.projectLink?.listDeliveryProjectsForGroup).toBe(
        'function',
      );
      expect(typeof wired.deploymentTargets?.listDeploymentTargets).toBe(
        'function',
      );

      const cleanup = app.get(DELIVERY_PROJECT_DATA_CLEANUP, { strict: false });
      expect(cleanup).toBe(app.get(QaRequirementsService, { strict: false }));

      const deliveryProjects: unknown = app.get(DeliveryProjectsService, {
        strict: false,
      });
      expect(
        (deliveryProjects as { deliveryProjectDataCleanup?: unknown })
          .deliveryProjectDataCleanup,
      ).toBe(cleanup);
    } finally {
      await app.close();
    }
  }, 60_000);

  it.each([
    ['CustomDomainsService', () => CustomDomainsService],
    ['DeploymentTargetsService', () => DeploymentTargetsService],
    ['ProviderConnectionsService', () => ProviderConnectionsService],
    ['RepoConfigBrokerService', () => RepoConfigBrokerService],
    ['AssignmentsService', () => AssignmentsService],
    ['ExistingReposService', () => ExistingReposService],
    ['GithubController', () => GithubController],
  ] as const)(
    'gives %s the real APP_ROLE_LOOKUP, not a silently-undefined optional',
    async (_name, target) => {
      const app = await createHttpApplication();
      await app.init();

      try {
        const lookup = app.get(APP_ROLE_LOOKUP, { strict: false });
        expect(lookup).toBeInstanceOf(AccessDirectoryService);
        const resolved: unknown = app.get(target(), { strict: false });
        const instance = resolved as {
          appRoleLookup?: unknown;
          support?: { appRoleLookup?: unknown };
        };
        expect(instance.appRoleLookup ?? instance.support?.appRoleLookup).toBe(
          lookup,
        );
      } finally {
        await app.close();
      }
    },
    60_000,
  );

  it('gives CustomDomainsService the real project-visibility reference lookup', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const lookup = app.get(DEPLOYMENT_PROJECT_REFERENCE_LOOKUP, {
        strict: false,
      });
      const resolved: unknown = app.get(CustomDomainsService, {
        strict: false,
      });
      const instance = resolved as { projectReferenceLookup?: unknown };
      expect(
        typeof (lookup as { findProjectReference?: unknown })
          .findProjectReference,
      ).toBe('function');
      expect(instance.projectReferenceLookup).toBe(lookup);
    } finally {
      await app.close();
    }
  }, 60_000);

  it('wires the GitHub activity sync, the audit ingest port and branch protection auditing', async () => {
    const app = await createHttpApplication();
    await app.init();

    try {
      const ingest = app.get(AUDIT_EXTERNAL_INGEST_PORT, { strict: false });
      const publisher = app.get(AuditEventPublisher, { strict: false });
      const activity = app.get(ProjectGithubActivityService, {
        strict: false,
      });
      const audit = app.get(ProjectAuditService, { strict: false });
      const protection = app.get(ProjectBranchProtectionService, {
        strict: false,
      });

      expect(typeof ingest.ingestExternalEvents).toBe('function');
      expect((activity as unknown as { ingest?: unknown }).ingest).toBe(ingest);
      expect(
        (audit as unknown as { githubActivity?: unknown }).githubActivity,
      ).toBe(activity);
      expect(
        (protection as unknown as { auditEventPublisher?: unknown })
          .auditEventPublisher,
      ).toBe(publisher);
    } finally {
      await app.close();
    }
  }, 60_000);
});
