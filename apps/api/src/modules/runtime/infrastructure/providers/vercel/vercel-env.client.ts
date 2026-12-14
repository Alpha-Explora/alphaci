import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { AppConfig } from '#kernel/config/app.config';
import {
  fetchProviderConnection,
  throwIfRateLimited,
} from '../core/fetch-with-retry';
import type {
  CreateProviderTargetInput,
  DeleteProviderEnvInput,
  DeleteProviderTargetInput,
  DeleteProviderTargetResult,
  ProviderAccountSummary,
  ProviderDeployEvent,
  ProviderRollbackInput,
  ProviderRollbackResult,
  ProviderDeploymentTarget,
  ProviderLogEntry,
  ProviderLogPage,
  ProviderLogQuery,
  ProviderLogsInput,
  ProviderProvisionResult,
  ProviderTargetStatus,
  ProviderTargetStatusInput,
  UpsertProviderEnvInput,
  AddProviderDomainInput,
  ProviderDomainInput,
  ProviderDomainResult,
} from '../../../application/ports/runtime-env-provider.client';
import type { DeploymentProvider } from '../../../core/deployment-provider-runtime.contract';
import type { DeploymentLogLine } from '../../../core/deployment-logs.types';
import {
  filterVercelLogLines,
  mapVercelBuildEventLine,
  mapVercelDeployHistory,
  mapVercelRuntimeLogLine,
  mergeNewestFirst,
  type VercelBuildEventEntry,
  type VercelDeploymentRow,
  type VercelRuntimeLogEntry,
} from './vercel-env.mapping';

const VERCEL_API_URL = 'https://api.vercel.com';

const VERCEL_PROJECT_NAME_ATTEMPTS = 5;

const VERCEL_PROJECT_NAME_MAX_LENGTH = 100;

interface CreateProjectAttempt {
  nameAttempt: number;
  linkGit: boolean;
}

const VERCEL_PRODUCTION_BRANCH = 'main';

const VERCEL_AUTOMATION_BYPASS_SCOPE = 'automation-bypass';

const VERCEL_AUTOMATION_BYPASS_NOTE = 'ALPHACI verify stage';

function needsBranchScopedEnv(branchName: string): boolean {
  return branchName.trim() !== VERCEL_PRODUCTION_BRANCH;
}

const UNLINKED_PROJECT_REASON =
  'This Vercel project has no connected Git repository, and a variable scoped ' +
  'to a branch needs one. Connect GitHub to the Vercel account the platform ' +
  'token belongs to (Vercel > Account Settings > Login Connections), install ' +
  'the Vercel GitHub App for the repository owner, link the project under its ' +
  'Settings > Git, then provision again.';

function vercelProjectNameCandidate(requested: string, attempt: number) {
  if (attempt <= 1) {
    return requested;
  }

  const suffix = `-${String(attempt)}`;
  return `${requested.slice(0, VERCEL_PROJECT_NAME_MAX_LENGTH - suffix.length)}${suffix}`;
}

interface VercelErrorBody {
  action?: string;
  code?: string;
  link?: string;
  message?: string;
  repo?: string;
  resource?: string;
}

@Injectable()
export class VercelEnvClient implements DeploymentProvider {
  readonly provider = 'vercel' as const;
  private readonly logger = new Logger(VercelEnvClient.name);

  constructor(private readonly configService?: ConfigService) {}

  async validateConnection(token: string): Promise<ProviderAccountSummary> {
    const response = await fetchProviderConnection(
      'Vercel',
      this.withScope(`${VERCEL_API_URL}/v2/user`),
      this.headers(token),
    );
    await this.assertOk(response, 'Vercel connection validation failed');
    const payload = (await response.json()) as {
      user?: { uid?: string; username?: string; name?: string };
    };
    const accountId = payload.user?.uid ?? 'vercel-account';

    return {
      id: accountId,
      name: payload.user?.name ?? payload.user?.username ?? 'Vercel account',
      metadata: {
        accountType: 'user',
        orgId: accountId,
      },
    };
  }

  async validateTeamAccess(
    token: string,
    teamId: string,
  ): Promise<{ id: string; slug?: string; name?: string }> {
    const response = await fetchProviderConnection(
      'Vercel',
      `${VERCEL_API_URL}/v2/teams/${teamId}`,
      this.headers(token),
    );
    await this.assertOk(response, 'Vercel team access validation failed');
    const payload = (await response.json()) as {
      id?: string;
      slug?: string;
      name?: string;
    };
    if (!payload.id) {
      throw new Error('Vercel team validation returned an invalid response');
    }

    return {
      id: payload.id,
      ...(payload.slug ? { slug: payload.slug } : {}),
      ...(payload.name ? { name: payload.name } : {}),
    };
  }

  async listTargets(token: string): Promise<ProviderDeploymentTarget[]> {
    const response = await fetch(
      this.withScope(`${VERCEL_API_URL}/v9/projects`),
      {
        headers: this.headers(token),
      },
    );
    await this.assertOk(response, 'Vercel projects could not be loaded');
    const payload = (await response.json()) as {
      projects?: Array<{ id?: string; name?: string }>;
    };

    return (payload.projects ?? [])
      .filter((project): project is { id: string; name: string } =>
        Boolean(project.id && project.name),
      )
      .map((project) => ({
        id: project.id,
        name: project.name,
        provider: this.provider,
      }));
  }

  async createTarget(
    input: CreateProviderTargetInput,
  ): Promise<ProviderDeploymentTarget> {
    const [owner, repo] = input.repoFullName.split('/');
    const rootDirectory = this.normalizeRootDirectory(input.rootDirectory);
    const vercelOrgId = this.resolveVercelOrgId(input);
    let attempt: CreateProjectAttempt = {
      nameAttempt: 1,
      linkGit: Boolean(owner && repo),
    };

    for (;;) {
      const response = await fetch(
        this.withTargetScope(`${VERCEL_API_URL}/v11/projects`, input),
        {
          method: 'POST',
          headers: this.headers(input.token),
          body: JSON.stringify({
            name: vercelProjectNameCandidate(
              input.projectName,
              attempt.nameAttempt,
            ),
            ...(attempt.linkGit
              ? {
                  gitRepository: {
                    type: 'github',
                    repo: input.repoFullName,
                  },
                }
              : {}),
            rootDirectory,
            buildCommand: input.buildCommand,
          }),
        },
      );
      if (response.ok) {
        return this.createdTarget(
          response,
          input,
          vercelOrgId,
          attempt.linkGit,
        );
      }

      const body = await response.text().catch(() => '');
      const next = this.recoverCreateAttempt(
        input,
        attempt,
        response.status,
        body,
      );
      if (!next) {
        throw this.responseError(
          response.status,
          body,
          'Vercel project could not be created',
          this.gitLinkContext(input, body),
        );
      }
      attempt = next;
    }
  }

  private recoverCreateAttempt(
    input: CreateProviderTargetInput,
    attempt: CreateProjectAttempt,
    status: number,
    body: string,
  ): CreateProjectAttempt | null {
    const error = this.parseErrorBody(body);

    if (
      attempt.linkGit &&
      input.deploymentStrategy === 'vercel_ci_pushed' &&
      error &&
      this.isGitLinkRefusal(error)
    ) {
      if (needsBranchScopedEnv(input.branchName)) {
        this.logger.warn(
          `Vercel could not link ${input.repoFullName}, and ${input.projectName} tracks ${input.branchName}, whose variables are scoped to that branch. An unlinked project cannot hold them, so it is not created.`,
        );
        return null;
      }

      this.logger.warn(
        `Vercel could not link ${input.repoFullName}; creating ${input.projectName} without a Git link. The pipeline deploys it with the CLI.`,
      );
      return { ...attempt, linkGit: false };
    }

    const nameTaken = status === 409 || error?.code === 'conflict';
    if (nameTaken && attempt.nameAttempt < VERCEL_PROJECT_NAME_ATTEMPTS) {
      const nextAttempt = attempt.nameAttempt + 1;
      this.logger.warn(
        `Vercel project name ${vercelProjectNameCandidate(input.projectName, attempt.nameAttempt)} is taken; trying ${vercelProjectNameCandidate(input.projectName, nextAttempt)}.`,
      );
      return { ...attempt, nameAttempt: nextAttempt };
    }

    return null;
  }

  private async createdTarget(
    response: Response,
    input: CreateProviderTargetInput,
    vercelOrgId: string,
    gitConnected: boolean,
  ): Promise<ProviderDeploymentTarget> {
    const payload = (await response.json()) as { id?: string; name?: string };
    if (!payload.id || !payload.name) {
      throw new Error('Vercel project creation returned an invalid response');
    }

    return {
      id: payload.id,
      name: payload.name,
      provider: this.provider,
      metadata: {
        deploymentStrategy: input.deploymentStrategy ?? 'vercel_git_connected',
        vercelProjectId: payload.id,
        vercelOrgId,
        ...(input.vercelTeamId ? { vercelTeamId: input.vercelTeamId } : {}),
        ...(input.vercelTeamSlug
          ? { vercelTeamSlug: input.vercelTeamSlug }
          : {}),
        gitConnected,
      },
    };
  }

  async upsertEnvironmentVariables(
    input: UpsertProviderEnvInput,
  ): Promise<ProviderProvisionResult> {
    if (
      input.lane === 'preview' &&
      input.gitBranch &&
      input.gitConnected === false
    ) {
      this.logger.warn(
        `Vercel project ${input.targetId} has no Git link, so ${String(input.vars.length)} variable(s) scoped to ${input.gitBranch} were not written.`,
      );
      return {
        provisioned: [],
        failed: input.vars.map((variable) => ({
          key: variable.key,
          status: 'failed' as const,
          errorSummary: UNLINKED_PROJECT_REASON,
        })),
      };
    }

    for (const variable of input.vars) {
      const response = await fetch(
        this.withScope(
          `${VERCEL_API_URL}/v10/projects/${input.targetId}/env?upsert=true`,
        ),
        {
          method: 'POST',
          headers: this.headers(input.token),
          body: JSON.stringify({
            key: variable.key,
            value: variable.value,
            type: 'sensitive',
            target: [input.lane],
            ...(input.lane === 'preview' && input.gitBranch
              ? { gitBranch: input.gitBranch }
              : {}),
          }),
        },
      );
      await this.assertOk(response, 'Vercel env var could not be updated');
    }

    return {
      provisioned: input.vars.map((variable) => ({
        key: variable.key,
        status: 'provisioned',
      })),
      failed: [],
    };
  }

  async deleteEnvironmentVariable(
    input: DeleteProviderEnvInput,
  ): Promise<{ key: string; status: 'removed' }> {
    const listResponse = await fetch(
      this.withScope(
        `${VERCEL_API_URL}/v9/projects/${input.targetId}/env?key=${encodeURIComponent(input.key)}&target=${input.lane}`,
      ),
      {
        headers: this.headers(input.token),
      },
    );
    await this.assertOk(listResponse, 'Vercel env vars could not be loaded');
    const payload = (await listResponse.json()) as {
      envs?: Array<{
        id?: string;
        key?: string;
        target?: string[];
        gitBranch?: string | null;
      }>;
    };
    const envId = (payload.envs ?? []).find(
      (env) =>
        env.key === input.key &&
        (input.lane === 'production'
          ? !env.gitBranch
          : env.gitBranch === input.gitBranch),
    )?.id;
    if (!envId) {
      return { key: input.key, status: 'removed' };
    }

    const deleteResponse = await fetch(
      this.withScope(
        `${VERCEL_API_URL}/v9/projects/${input.targetId}/env/${envId}`,
      ),
      {
        method: 'DELETE',
        headers: this.headers(input.token),
      },
    );
    await this.assertOk(deleteResponse, 'Vercel env var could not be deleted');

    return { key: input.key, status: 'removed' };
  }

  async getTargetStatus(
    input: ProviderTargetStatusInput,
  ): Promise<ProviderTargetStatus> {
    const response = await fetch(
      this.withInputScope(
        `${VERCEL_API_URL}/v9/projects/${input.targetId}`,
        input,
      ),
      { headers: this.headers(input.token) },
    );
    if (response.status === 404) {
      return { exists: false };
    }
    await this.assertOk(response, 'Vercel project status could not be loaded');
    const payload = (await response.json()) as {
      id?: string;
      name?: string;
      latestDeployments?: Array<{ url?: string }>;
    };

    const url = payload.latestDeployments?.[0]?.url;

    return {
      exists: true,
      ...(url !== undefined ? { url } : {}),
    };
  }

  async ensureAutomationBypassSecret(
    input: ProviderTargetStatusInput,
  ): Promise<string> {
    const before = await this.protectionBypassEntries(input);
    const existing = this.preferredAutomationBypassSecret(before);
    if (existing) {
      return existing;
    }

    const response = await fetch(
      this.withInputScope(
        `${VERCEL_API_URL}/v1/projects/${encodeURIComponent(input.targetId)}/protection-bypass`,
        input,
      ),
      {
        method: 'PATCH',
        headers: this.headers(input.token),
        body: JSON.stringify({
          generate: { note: VERCEL_AUTOMATION_BYPASS_NOTE },
        }),
      },
    );
    await this.assertOk(
      response,
      'Vercel automation bypass secret could not be created',
    );
    const payload = (await response.json()) as {
      protectionBypass?: Record<string, unknown>;
    };
    const created = Object.keys(payload.protectionBypass ?? {}).find(
      (key) => !(key in before),
    );
    if (!created) {
      throw new Error(
        'Vercel accepted the automation bypass request but did not return a new secret',
      );
    }

    return created;
  }

  async ensurePublicPreviews(
    input: ProviderTargetStatusInput,
  ): Promise<'disabled' | 'unchanged'> {
    const url = this.withInputScope(
      `${VERCEL_API_URL}/v9/projects/${encodeURIComponent(input.targetId)}`,
      input,
    );
    const current = await fetch(url, { headers: this.headers(input.token) });
    await this.assertOk(current, 'Vercel project could not be loaded');
    const project = (await current.json()) as { ssoProtection?: unknown };
    if (project.ssoProtection === null || project.ssoProtection === undefined) {
      return 'unchanged';
    }

    const response = await fetch(url, {
      method: 'PATCH',
      headers: this.headers(input.token),
      body: JSON.stringify({ ssoProtection: null }),
    });
    await this.assertOk(
      response,
      'Vercel Authentication could not be turned off for this project',
    );
    return 'disabled';
  }

  private async protectionBypassEntries(
    input: ProviderTargetStatusInput,
  ): Promise<Record<string, { scope?: string; note?: string }>> {
    const response = await fetch(
      this.withInputScope(
        `${VERCEL_API_URL}/v9/projects/${encodeURIComponent(input.targetId)}`,
        input,
      ),
      { headers: this.headers(input.token) },
    );
    await this.assertOk(response, 'Vercel project could not be loaded');
    const payload = (await response.json()) as {
      protectionBypass?: Record<string, { scope?: string; note?: string }>;
    };

    return payload.protectionBypass ?? {};
  }

  private preferredAutomationBypassSecret(
    entries: Record<string, { scope?: string; note?: string }>,
  ): string | null {
    const automationSecrets = Object.entries(entries).filter(
      ([, meta]) => meta.scope === VERCEL_AUTOMATION_BYPASS_SCOPE,
    );
    if (automationSecrets.length === 0) {
      return null;
    }

    const ownNote = automationSecrets.find(
      ([, meta]) => meta.note === VERCEL_AUTOMATION_BYPASS_NOTE,
    );

    return (ownNote ?? automationSecrets[0])![0];
  }

  async deleteTarget(
    input: DeleteProviderTargetInput,
  ): Promise<DeleteProviderTargetResult> {
    const response = await fetch(
      this.withScope(`${VERCEL_API_URL}/v9/projects/${input.targetId}`),
      { method: 'DELETE', headers: this.headers(input.token) },
    );
    if (response.status === 404) {
      return { deleted: true };
    }
    await this.assertOk(response, 'Vercel project could not be deleted');

    return { deleted: true };
  }

  async getDeployHistory(
    input: ProviderTargetStatusInput,
  ): Promise<ProviderDeployEvent[]> {
    const response = await fetch(
      this.withInputScope(
        `${VERCEL_API_URL}/v6/deployments?projectId=${encodeURIComponent(input.targetId)}&limit=20`,
        input,
      ),
      { headers: this.headers(input.token) },
    );
    if (response.status === 404) {
      return [];
    }
    await this.assertOk(response, 'Vercel deploy history could not be loaded');
    const payload = (await response.json()) as {
      deployments?: VercelDeploymentRow[];
    };

    return mergeNewestFirst(
      mapVercelDeployHistory(payload.deployments),
      await this.recentProductionDeployments(input),
    );
  }

  private async recentProductionDeployments(
    input: ProviderTargetStatusInput,
  ): Promise<ProviderDeployEvent[]> {
    try {
      const response = await fetch(
        this.withInputScope(
          `${VERCEL_API_URL}/v6/deployments?projectId=${encodeURIComponent(input.targetId)}&target=production&limit=10`,
          input,
        ),
        { headers: this.headers(input.token) },
      );
      if (!response.ok) return [];
      const payload = (await response.json()) as {
        deployments?: VercelDeploymentRow[];
      };
      return mapVercelDeployHistory(payload.deployments);
    } catch {
      return [];
    }
  }

  async rollbackDeploy(
    input: ProviderRollbackInput,
  ): Promise<ProviderRollbackResult> {
    const response = await fetch(
      this.withInputScope(
        `${VERCEL_API_URL}/v9/projects/${encodeURIComponent(input.targetId)}/rollback/${encodeURIComponent(input.deployId)}`,
        input,
      ),
      { method: 'POST', headers: this.headers(input.token) },
    );
    await this.assertOk(
      response,
      'Vercel could not roll back to that deployment',
    );
    return {
      deployId: input.deployId,
      status: 'rolling_back',
      holdsNewDeploys: true,
    };
  }

  async resumeDeploys(
    input: ProviderTargetStatusInput,
  ): Promise<{ deployId: string | null }> {
    const listed = await fetch(
      this.withInputScope(
        `${VERCEL_API_URL}/v6/deployments?projectId=${encodeURIComponent(input.targetId)}&target=production&state=READY&limit=1`,
        input,
      ),
      { headers: this.headers(input.token) },
    );
    await this.assertOk(
      listed,
      'Vercel production deployments could not be loaded',
    );
    const payload = (await listed.json()) as {
      deployments?: Array<{ uid?: string }>;
    };
    const deployId = payload.deployments?.[0]?.uid ?? null;
    if (!deployId) return { deployId: null };
    const promoted = await fetch(
      this.withInputScope(
        `${VERCEL_API_URL}/v10/projects/${encodeURIComponent(input.targetId)}/promote/${encodeURIComponent(deployId)}`,
        input,
      ),
      { method: 'POST', headers: this.headers(input.token) },
    );
    await this.assertOk(
      promoted,
      'Vercel could not put the newest deployment back live',
    );
    return { deployId };
  }

  async queryLogs(input: ProviderLogQuery): Promise<ProviderLogPage> {
    const deploymentsUrl = this.withInputScope(
      `${VERCEL_API_URL}/v6/deployments?projectId=${encodeURIComponent(input.targetId)}&limit=1`,
      input,
    );
    const depResponse = await fetch(deploymentsUrl, {
      headers: this.headers(input.token),
    });
    throwIfRateLimited(depResponse, 'Vercel');
    await this.assertOk(depResponse, 'Vercel deployments could not be loaded');
    const depData = (await depResponse.json()) as {
      deployments?: Array<{ uid?: string }>;
    };
    const latestDeploymentId = depData.deployments?.[0]?.uid;
    if (!latestDeploymentId) {
      return { logs: [], hasMore: false, next: null };
    }

    const types = input.type ?? [];
    const wantsBuildOnly =
      types.length > 0 && types.every((t) => t === 'build');
    const rawLines = wantsBuildOnly
      ? await this.fetchVercelBuildLogLines(input, latestDeploymentId)
      : await this.fetchVercelRuntimeLogLines(input, latestDeploymentId);

    const logs = filterVercelLogLines(rawLines, {
      ...(input.level ? { level: input.level } : {}),
      ...(input.text ? { text: input.text } : {}),
    }).sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

    return { logs, hasMore: false, next: null };
  }

  async getLogs(input: ProviderLogsInput): Promise<ProviderLogEntry[]> {
    const { type, ...rest } = input;
    const page = await this.queryLogs({
      ...rest,
      ...(type ? { type: [type] } : {}),
    });

    return page.logs.map((line) => ({
      timestamp: line.timestamp,
      message: line.message,
      level: line.level,
    }));
  }

  private async fetchVercelRuntimeLogLines(
    input: ProviderLogQuery,
    deploymentId: string,
  ): Promise<DeploymentLogLine[]> {
    const logsUrl = this.withInputScope(
      `${VERCEL_API_URL}/v1/projects/${encodeURIComponent(
        input.targetId,
      )}/deployments/${encodeURIComponent(deploymentId)}/runtime-logs?limit=100`,
      input,
    );
    const logsResponse = await fetch(logsUrl, {
      headers: this.headers(input.token),
    });
    throwIfRateLimited(logsResponse, 'Vercel');
    await this.assertOk(
      logsResponse,
      'Vercel runtime logs could not be loaded',
    );
    const logsData = (await logsResponse.json()) as
      VercelRuntimeLogEntry[] | { logs?: VercelRuntimeLogEntry[] };
    const logsList = Array.isArray(logsData) ? logsData : (logsData.logs ?? []);

    return logsList.map((line, index) => mapVercelRuntimeLogLine(line, index));
  }

  private async fetchVercelBuildLogLines(
    input: ProviderLogQuery,
    deploymentId: string,
  ): Promise<DeploymentLogLine[]> {
    const eventsUrl = this.withInputScope(
      `${VERCEL_API_URL}/v2/deployments/${encodeURIComponent(deploymentId)}/events?limit=100`,
      input,
    );
    const response = await fetch(eventsUrl, {
      headers: this.headers(input.token),
    });
    throwIfRateLimited(response, 'Vercel');
    await this.assertOk(response, 'Vercel build logs could not be loaded');
    const events = (await response.json()) as VercelBuildEventEntry[];

    return events
      .map((event, index) => mapVercelBuildEventLine(event, index))
      .filter((line): line is DeploymentLogLine => line !== null);
  }

  async addDomain(
    input: AddProviderDomainInput,
  ): Promise<ProviderDomainResult> {
    const response = await fetch(
      this.withInputScope(
        `${VERCEL_API_URL}/v10/projects/${encodeURIComponent(input.targetId)}/domains`,
        input,
      ),
      {
        method: 'POST',
        headers: this.headers(input.token),
        body: JSON.stringify({
          name: input.hostname,
          ...(input.gitBranch ? { gitBranch: input.gitBranch } : {}),
        }),
      },
    );

    if (response.status === 409) {
      throw new Error(
        `${input.hostname} is already assigned to a Vercel project. Remove it there first, or use a different hostname.`,
      );
    }
    await this.assertOk(response, 'Vercel domain could not be added');

    return this.toDomainResult(await response.json());
  }

  async listDomains(
    input: ProviderTargetStatusInput,
  ): Promise<ProviderDomainResult[]> {
    const response = await fetch(
      this.withInputScope(
        `${VERCEL_API_URL}/v9/projects/${encodeURIComponent(input.targetId)}/domains`,
        input,
      ),
      { headers: this.headers(input.token) },
    );
    if (response.status === 404) {
      return [];
    }
    await this.assertOk(response, 'Vercel domains could not be loaded');

    const payload = (await response.json()) as { domains?: unknown[] };
    return (payload.domains ?? []).map((domain) => this.toDomainResult(domain));
  }

  async verifyDomain(
    input: ProviderDomainInput,
  ): Promise<ProviderDomainResult> {
    const response = await fetch(
      this.withInputScope(
        `${VERCEL_API_URL}/v10/projects/${encodeURIComponent(input.targetId)}/domains/${encodeURIComponent(input.hostname)}/verify`,
        input,
      ),
      { method: 'POST', headers: this.headers(input.token) },
    );
    await this.assertOk(response, 'Vercel domain could not be verified');

    const result = this.toDomainResult(await response.json());
    return { ...result, misconfigured: await this.domainMisconfigured(input) };
  }

  async removeDomain(input: ProviderDomainInput): Promise<{ removed: true }> {
    const response = await fetch(
      this.withInputScope(
        `${VERCEL_API_URL}/v9/projects/${encodeURIComponent(input.targetId)}/domains/${encodeURIComponent(input.hostname)}`,
        input,
      ),
      { method: 'DELETE', headers: this.headers(input.token) },
    );
    if (response.status === 404) {
      return { removed: true };
    }
    await this.assertOk(response, 'Vercel domain could not be removed');

    return { removed: true };
  }

  private async domainMisconfigured(
    input: ProviderDomainInput,
  ): Promise<boolean | null> {
    try {
      const response = await fetch(
        this.withInputScope(
          `${VERCEL_API_URL}/v6/domains/${encodeURIComponent(input.hostname)}/config`,
          input,
        ),
        { headers: this.headers(input.token) },
      );
      if (!response.ok) {
        return null;
      }
      const payload = (await response.json()) as { misconfigured?: boolean };
      return payload.misconfigured ?? null;
    } catch {
      return null;
    }
  }

  private toDomainResult(payload: unknown): ProviderDomainResult {
    const domain = payload as {
      name?: string;
      apexName?: string;
      verified?: boolean;
      verification?: Array<{
        type?: string;
        domain?: string;
        value?: string;
        reason?: string;
      }>;
    };

    return {
      hostname: domain.name ?? '',
      apexDomain: domain.apexName ?? null,
      verified: domain.verified === true,
      verification: (domain.verification ?? []).map((challenge) => ({
        type: challenge.type ?? '',
        domain: challenge.domain ?? '',
        value: challenge.value ?? '',
        reason: challenge.reason ?? '',
      })),
      misconfigured: null,
    };
  }

  private withInputScope(
    url: string,
    input: ProviderTargetStatusInput,
  ): string {
    const teamId = input.vercelTeamId?.trim();
    const slug = input.vercelTeamSlug?.trim();
    if (!teamId && !slug) {
      return this.withScope(url);
    }

    const scopedUrl = new URL(url);
    if (teamId) {
      scopedUrl.searchParams.set('teamId', teamId);
    } else if (slug) {
      scopedUrl.searchParams.set('slug', slug);
    }

    return scopedUrl.toString();
  }

  private withScope(url: string): string {
    const config = this.configService?.getOrThrow<AppConfig>('app');
    const teamId =
      config?.envProvisioning.flowciManaged.vercelTeamId?.trim() ?? '';
    const slug =
      config?.envProvisioning.flowciManaged.vercelTeamSlug?.trim() ?? '';
    if (!teamId && !slug) {
      return url;
    }

    const scopedUrl = new URL(url);
    if (teamId) {
      scopedUrl.searchParams.set('teamId', teamId);
    } else {
      scopedUrl.searchParams.set('slug', slug);
    }

    return scopedUrl.toString();
  }

  private headers(token: string): Record<string, string> {
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  }

  private withTargetScope(
    url: string,
    input: CreateProviderTargetInput,
  ): string {
    const teamId = input.vercelTeamId?.trim();
    const slug = input.vercelTeamSlug?.trim();
    if (teamId || slug) {
      const scopedUrl = new URL(url);
      if (teamId) {
        scopedUrl.searchParams.set('teamId', teamId);
      } else if (slug) {
        scopedUrl.searchParams.set('slug', slug);
      }

      return scopedUrl.toString();
    }

    if (input.deploymentStrategy === 'vercel_ci_pushed') {
      return url;
    }

    return this.withScope(url);
  }

  private normalizeRootDirectory(
    rootDirectory: string | null | undefined,
  ): string | undefined {
    const normalized = rootDirectory?.trim().replace(/\\/g, '/');
    if (!normalized || normalized === '.') {
      return undefined;
    }

    const withoutLeadingDotSlash = normalized.replace(/^(\.\/)+/, '');
    if (
      !withoutLeadingDotSlash ||
      withoutLeadingDotSlash.startsWith('/') ||
      withoutLeadingDotSlash.includes('..')
    ) {
      return undefined;
    }

    return withoutLeadingDotSlash;
  }

  private resolveVercelOrgId(input: CreateProviderTargetInput): string {
    if (input.vercelOrgId?.trim()) {
      return input.vercelOrgId.trim();
    }

    if (input.vercelTeamId?.trim()) {
      return input.vercelTeamId.trim();
    }

    if (input.deploymentStrategy === 'vercel_ci_pushed') {
      throw new Error(
        'Vercel org id is required when creating CI-pushed deployment targets',
      );
    }

    return 'vercel-account';
  }

  private async assertOk(response: Response, message: string): Promise<void> {
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw this.responseError(response.status, body, message);
    }
  }

  private responseError(
    status: number,
    body: string,
    message: string,
    context?: string,
  ): Error {
    const actionableError = this.toActionableError(body);
    if (actionableError) {
      return new Error(`${actionableError}${context ?? ''}`);
    }

    const summary = body ? ` ${body.slice(0, 300)}` : '';
    return new Error(`${message}: ${status}${summary}`);
  }

  private gitLinkContext(
    input: CreateProviderTargetInput,
    body: string,
  ): string | undefined {
    const error = this.parseErrorBody(body);
    if (
      !error ||
      !this.isGitLinkRefusal(error) ||
      !needsBranchScopedEnv(input.branchName)
    ) {
      return undefined;
    }

    return (
      ` This project tracks ${input.branchName}, whose variables are scoped to that ` +
      'branch, and Vercel accepts a branch-scoped variable only on a project with a ' +
      'connected repository — so it was not created unlinked.'
    );
  }

  private parseErrorBody(body: string): VercelErrorBody | null {
    if (!body) {
      return null;
    }

    try {
      const payload = JSON.parse(body) as { error?: VercelErrorBody };
      return payload.error ?? null;
    } catch {
      return null;
    }
  }

  private toActionableError(body: string): string | null {
    const error = this.parseErrorBody(body);
    if (!error) {
      return null;
    }

    return this.gitLinkMessage(error) ?? this.forbiddenMessage(error);
  }

  private isGitLinkRefusal(error: VercelErrorBody): boolean {
    const message = error.message ?? '';
    return (
      error.action === 'Install GitHub App' ||
      error.action === 'Add a Login Connection' ||
      /failed to link|install the github integration|login connection/i.test(
        message,
      )
    );
  }

  private gitLinkMessage(error: VercelErrorBody): string | null {
    if (!this.isGitLinkRefusal(error)) {
      return null;
    }

    const repo = error.repo?.trim() || 'the GitHub repository';
    const needsLoginConnection =
      error.action === 'Add a Login Connection' ||
      /login connection/i.test(error.message ?? '');

    const remedy = needsLoginConnection
      ? 'Connect a GitHub account to the Vercel account the platform token belongs to (Vercel → Account Settings → Login Connections), then retry.'
      : 'Install the Vercel GitHub App for that GitHub owner and grant it access to the repository, then retry.';

    return `Vercel would not link ${repo}. ${remedy}`;
  }

  private forbiddenMessage(error: VercelErrorBody): string | null {
    if (error.code !== 'forbidden') {
      return null;
    }

    const operation =
      error.action && error.resource
        ? `${error.action} a ${error.resource}`
        : 'complete that request';

    return (
      `Vercel refused to ${operation} (403). The token is valid but is not allowed to act ` +
      'on the team ALPHACI_VERCEL_TEAM_ID names. Check, in this order: the Vercel account ' +
      'has no overdue invoice, because billing restrictions block writes while reads keep ' +
      "working; the token's owner is an Owner or Admin of that team; and the token's scope " +
      'covers that team. Then retry.'
    );
  }
}
