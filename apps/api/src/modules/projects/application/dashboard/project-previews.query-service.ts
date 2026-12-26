import { Inject, Injectable } from '@nestjs/common';

import {
  DEPLOYMENT_CAPABILITY_RESOLVER,
  type CapabilityResolverPort,
} from '#kernel/composition/capability-resolver.port.js';
import {
  DEPLOYMENT_HISTORY_QUERY,
  type DeploymentEnvironment,
  type DeploymentHistoryItem,
  type DeploymentHistoryQuery,
  type DeploymentProjectReference,
  type DeploymentSuspension,
} from '#kernel/ports/deployment-runtime.port';
import {
  DEPLOYMENT_PROVIDER_CATALOG,
  type DeploymentProviderCatalogEntry,
  type DeploymentProviderCatalogPort,
} from '#kernel/ports/deployment-provider-catalog.port';
import { resolvePreviewSurface } from '../../domain/preview-surface.rule';
import { DeployCommitMessages, messageFor } from './deploy-commit-messages';
import type {
  ProjectBranchPreview,
  ProjectPreviewDeploy,
  ProjectPreviewsResponse,
} from './project-previews.types';
import { UrlEmbeddabilityProbe } from './url-embeddability.probe';

export const RECENT_DEPLOYS_PER_ENVIRONMENT = 5;

@Injectable()
export class ProjectPreviewsService {
  constructor(
    @Inject(DEPLOYMENT_HISTORY_QUERY)
    private readonly deploymentsService: DeploymentHistoryQuery,
    private readonly embeddabilityProbe: UrlEmbeddabilityProbe,
    @Inject(DEPLOYMENT_CAPABILITY_RESOLVER)
    private readonly capabilityResolver: CapabilityResolverPort,
    @Inject(DEPLOYMENT_PROVIDER_CATALOG)
    private readonly providerCatalog: DeploymentProviderCatalogPort,
    private readonly commitMessages: DeployCommitMessages,
  ) {}

  async listPreviews(
    project: DeploymentProjectReference,
  ): Promise<ProjectPreviewsResponse> {
    if (!this.enabled()) {
      return {
        enabled: false,
        liveProvidersEnabled: false,
        branches: [],
        providerError: null,
      };
    }

    const [history, environments, suspensions] = await Promise.all([
      this.deploymentsService.listDeployments(project),
      this.deploymentsService.listEnvironments(project),
      this.deploymentsService.listSuspensions(project),
    ]);

    const stableUrls = new Map(
      environments.map((environment) => [
        `${environment.targetId}::${environment.branch}`,
        environment.url,
      ]),
    );

    const isProduction = productionBranchRule(environments);
    const recentPerBranch = await this.withCommitMessages(
      project,
      this.recentPerBranch(history.deployments),
    );
    const branches = await Promise.all(
      [...recentPerBranch.values()].map((recent) => {
        const deployment = recent[0] as DeploymentHistoryItem;
        return this.toBranchPreview(
          deployment,
          recent,
          stableUrls.get(`${deployment.targetId}::${deployment.branch}`) ??
            null,
          isProduction(deployment),
          suspensions.get(deployment.targetId) ?? null,
        );
      }),
    );

    const deployed = new Set(
      branches.map((preview) => `${preview.targetId}::${preview.branch}`),
    );
    const pending = environments
      .filter(
        (environment) =>
          !deployed.has(`${environment.targetId}::${environment.branch}`),
      )
      .map((environment) =>
        toPendingPreview(
          environment,
          this.logsAvailable(environment.provider),
          this.providerLabel(environment.provider),
        ),
      );

    return {
      enabled: true,
      liveProvidersEnabled: history.liveProvidersEnabled,
      branches: [...branches, ...pending].sort(comparePreviews),
      providerError: history.providerError,
    };
  }

  private recentPerBranch(
    deployments: DeploymentHistoryItem[],
  ): Map<string, DeploymentHistoryItem[]> {
    const groups = new Map<string, DeploymentHistoryItem[]>();

    for (const deployment of deployments) {
      if (!deployment.branch) {
        continue;
      }

      const key = `${deployment.targetId}::${deployment.branch}`;
      groups.set(key, [...(groups.get(key) ?? []), deployment]);
    }

    for (const [key, group] of groups) {
      groups.set(
        key,
        group
          .sort((a, b) => (isNewer(a, b) ? -1 : isNewer(b, a) ? 1 : 0))
          .slice(0, RECENT_DEPLOYS_PER_ENVIRONMENT),
      );
    }
    return groups;
  }

  private async withCommitMessages(
    project: DeploymentProjectReference,
    groups: Map<string, DeploymentHistoryItem[]>,
  ): Promise<Map<string, DeploymentHistoryItem[]>> {
    if (!project.repoFullName) return groups;
    const filled = new Map<string, DeploymentHistoryItem[]>();
    await Promise.all(
      [...groups].map(async ([key, group]) => {
        const branch = group[0]?.branch;
        const missing = group.some(
          (deployment) => deployment.commitSha && !deployment.commitMessage,
        );
        if (!branch || !missing) {
          filled.set(key, group);
          return;
        }
        const messages = await this.commitMessages.forBranch(
          project.repoFullName,
          project.userId,
          branch,
        );
        filled.set(
          key,
          group.map((deployment) =>
            deployment.commitMessage
              ? deployment
              : {
                  ...deployment,
                  commitMessage: messageFor(messages, deployment.commitSha),
                },
          ),
        );
      }),
    );
    return new Map(
      [...groups.keys()].map((key) => [key, filled.get(key) ?? []]),
    );
  }

  private async toBranchPreview(
    deployment: DeploymentHistoryItem,
    recent: DeploymentHistoryItem[],
    stableUrl: string | null,
    isProduction: boolean,
    suspendedBy: DeploymentSuspension | null,
  ): Promise<ProjectBranchPreview> {
    const status = suspendedBy ? 'suspended' : deployment.status;
    const previewUrl = stableUrl ?? deployment.deploymentUrl;
    const logsAvailable = this.logsAvailable(deployment.provider);
    const surface = resolvePreviewSurface(deployment.slot, logsAvailable);
    const verdict = await this.resolveEmbedVerdict(surface, status, previewUrl);

    return {
      branch: deployment.branch as string,
      isProduction,
      deploymentId: deployment.id,
      targetId: deployment.targetId,
      targetName: deployment.targetName,
      provider: deployment.provider,
      slot: deployment.slot,
      surface,
      providerLabel: this.providerLabel(deployment.provider),
      logsAvailable,
      logWindow: { startTime: deployment.createdAt, endTime: null },
      status,
      suspendedBy,
      commitSha: deployment.commitSha,
      commitMessage: deployment.commitMessage,
      pullRequestNumber: deployment.pullRequestNumber,
      createdBy: deployment.createdBy,
      trigger: deployment.trigger ?? null,
      previewUrl,
      deploymentUrl: deployment.deploymentUrl,
      inspectorUrl: deployment.inspectorUrl,
      createdAt: deployment.createdAt,
      startedAt: deployment.startedAt ?? null,
      readyAt: deployment.readyAt,
      recentDeploys: recent.map(toPreviewDeploy),
      embeddable: verdict.embeddable,
      embedBlockedReason: verdict.reason,
    };
  }

  private async resolveEmbedVerdict(
    surface: ReturnType<typeof resolvePreviewSurface>,
    status: ProjectBranchPreview['status'],
    previewUrl: string | null,
  ): Promise<{ embeddable: boolean | null; reason: string | null }> {
    if (surface === 'logs') {
      return { embeddable: false, reason: null };
    }
    if (status !== 'ready') {
      return { embeddable: null, reason: null };
    }
    return this.embeddabilityProbe.check(previewUrl);
  }

  private catalogEntry(
    provider: string,
  ): DeploymentProviderCatalogEntry | undefined {
    return this.providerCatalog.list().find((entry) => entry.id === provider);
  }

  private providerLabel(provider: string): string {
    return this.catalogEntry(provider)?.label ?? provider;
  }

  private logsAvailable(provider: string): boolean {
    return this.catalogEntry(provider)?.logs ?? false;
  }

  private enabled(): boolean {
    return this.capabilityResolver
      .deployment()
      .has('runtime.preview-deployments');
  }
}

function productionBranchRule(
  environments: DeploymentEnvironment[],
): (deployment: DeploymentHistoryItem) => boolean {
  const productionBranches = new Map<string, Set<string>>();
  for (const environment of environments) {
    if (environment.environment !== 'production') continue;
    const branches =
      productionBranches.get(environment.targetId) ?? new Set<string>();
    branches.add(environment.branch);
    productionBranches.set(environment.targetId, branches);
  }

  return (deployment) => {
    const branches = productionBranches.get(deployment.targetId);
    if (!branches) return deployment.environment === 'production';
    return deployment.branch !== null && branches.has(deployment.branch);
  };
}

function isNewer(
  candidate: DeploymentHistoryItem,
  incumbent: DeploymentHistoryItem,
): boolean {
  return Date.parse(candidate.createdAt) > Date.parse(incumbent.createdAt);
}

function toPreviewDeploy(
  deployment: DeploymentHistoryItem,
): ProjectPreviewDeploy {
  return {
    id: deployment.id,
    status: deployment.status,
    commitSha: deployment.commitSha,
    commitMessage: deployment.commitMessage,
    trigger: deployment.trigger ?? null,
    createdAt: deployment.createdAt,
    startedAt: deployment.startedAt ?? null,
    readyAt: deployment.readyAt,
  };
}

function toPendingPreview(
  environment: DeploymentEnvironment,
  logsAvailable: boolean,
  providerLabel: string,
): ProjectBranchPreview {
  return {
    branch: environment.branch,
    isProduction: environment.environment === 'production',
    deploymentId: null,
    targetId: environment.targetId,
    targetName: environment.targetName,
    provider: environment.provider,
    slot: environment.slot,
    surface: resolvePreviewSurface(environment.slot, logsAvailable),
    providerLabel,
    logsAvailable,
    logWindow: null,
    status: 'not_deployed',
    suspendedBy: null,
    commitSha: null,
    commitMessage: null,
    pullRequestNumber: null,
    createdBy: null,
    trigger: null,
    deploymentUrl: null,
    previewUrl: environment.url,
    inspectorUrl:
      environment.dashboardUrl === '' ? null : environment.dashboardUrl,
    createdAt: null,
    startedAt: null,
    readyAt: null,
    recentDeploys: [],
    embeddable: false,
    embedBlockedReason: null,
  };
}

function comparePreviews(
  a: ProjectBranchPreview,
  b: ProjectBranchPreview,
): number {
  if (a.isProduction !== b.isProduction) {
    return a.isProduction ? -1 : 1;
  }
  if ((a.createdAt === null) !== (b.createdAt === null)) {
    return a.createdAt === null ? 1 : -1;
  }
  if (a.createdAt === null || b.createdAt === null) {
    return 0;
  }
  return Date.parse(b.createdAt) - Date.parse(a.createdAt);
}
