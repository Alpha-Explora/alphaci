import { Inject, Injectable, Logger } from '@nestjs/common';
import type { QaMobileApp, QaMobileAppsResponse } from '@alphaci/api-contracts';

import {
  CAPABILITY_RESOLVER,
  type CapabilityResolverPort,
} from '#kernel/composition/capability-resolver.port.js';
import { QA_BRANCH } from '#kernel/config/pipeline-branches';
import { unavailable } from '#kernel/http/coded-errors';
import {
  GITHUB_PROJECT_PORT,
  type GithubProjectPort,
} from '#kernel/ports/github.port';
import {
  hasMobileRun,
  isMobileTemplate,
  qaApprovalHold,
  qaBuildOf,
  savedBuilds,
  type MobileRelease,
  type MobileWorkflowRun,
} from '../../domain/mobile-builds.rules';
import { QaProjectRunsRepository } from '../../infrastructure/qa-project-runs.repository';
import { ProjectsRepository } from '../../infrastructure/projects.repository';
import {
  QaProjectContextService,
  type QaProjectRepository,
} from '../qa-checklists/qa-project-context.service';
import type { QaRunActorContext } from './qa-runs.contracts';
import { QaUatHeadsService } from './qa-uat-heads.service';

const DISPLAY_MAX_AGE_MS = 30_000;
const CACHE_ENTRIES = 200;
const RUNS_READ = 50;

type CommitsByProject = ReadonlyMap<string, string>;

interface BuildFacts {
  releases: MobileRelease[];
  runs: MobileWorkflowRun[];
}

@Injectable()
export class QaMobileAppsService {
  private readonly logger = new Logger(QaMobileAppsService.name);
  private readonly recent = new Map<
    string,
    { at: number; facts: BuildFacts }
  >();

  constructor(
    private readonly projects: ProjectsRepository,
    private readonly projectContext: QaProjectContextService,
    private readonly projectRuns: QaProjectRunsRepository,
    private readonly heads: QaUatHeadsService,
    @Inject(GITHUB_PROJECT_PORT)
    private readonly github: Pick<
      GithubProjectPort,
      'listReleases' | 'listWorkflowRuns'
    >,
    @Inject(CAPABILITY_RESOLVER)
    private readonly capabilities: CapabilityResolverPort,
  ) {}

  async list(
    deliveryProjectId: string,
    actor: QaRunActorContext,
    runId?: string,
  ): Promise<QaMobileAppsResponse> {
    const { repositories } = await this.projectContext.requireProject(
      deliveryProjectId,
      actor.userId,
    );
    const apps = await this.read(
      repositories,
      actor,
      DISPLAY_MAX_AGE_MS,
      (candidates) =>
        runId
          ? this.commitsOfRun(runId)
          : this.currentCommits(candidates, actor),
    );
    return { apps, approvalHold: qaApprovalHold(apps) };
  }

  async approvalHold(
    repositories: readonly QaProjectRepository[],
    coverage: ReadonlyArray<{ project_id: string; head_sha: string }>,
    actor: QaRunActorContext,
  ): Promise<string | null> {
    const commits = commitsOf(coverage);
    const apps = await this.read(
      repositories.filter((repository) => commits.has(repository.projectId)),
      actor,
      0,
      () => Promise.resolve(commits),
    );
    return qaApprovalHold(apps);
  }

  private async read(
    repositories: readonly QaProjectRepository[],
    actor: QaRunActorContext,
    maxAgeMs: number,
    commitsFor: (
      candidates: readonly QaProjectRepository[],
    ) => Promise<CommitsByProject>,
  ): Promise<QaMobileApp[]> {
    if (!this.capabilities.deployment().has('projects.mobile-builds')) {
      return [];
    }
    const rows = new Map(
      (
        await this.projects.listMobileCandidates(
          repositories.map((repository) => repository.projectId),
        )
      ).map((row) => [row.id, isMobileTemplate(row.template_id)]),
    );
    const candidates = repositories.filter((entry) =>
      rows.has(entry.projectId),
    );
    if (candidates.length === 0) return [];
    const [commits, facts] = await Promise.all([
      commitsFor(candidates),
      Promise.all(
        candidates.map((repository) =>
          this.factsOf(
            repository,
            actor,
            rows.get(repository.projectId) === true,
            maxAgeMs,
          ),
        ),
      ),
    ]);
    return candidates.flatMap((repository, index) => {
      const known = facts[index];
      if (!known) return [];
      const commitSha = commits.get(repository.projectId) ?? null;
      return [
        {
          projectId: repository.projectId,
          repoFullName: repository.repoFullName,
          commitSha,
          ...qaBuildOf(known.releases, known.runs, commitSha),
        },
      ];
    });
  }

  private async factsOf(
    repository: QaProjectRepository,
    actor: QaRunActorContext,
    isMobile: boolean,
    maxAgeMs: number,
  ): Promise<BuildFacts | null> {
    try {
      const facts = await this.buildFacts(repository, actor, maxAgeMs);
      return isMobile ||
        savedBuilds(facts.releases).length > 0 ||
        hasMobileRun(facts.runs)
        ? facts
        : null;
    } catch (error) {
      this.logger.warn(
        `Could not read the mobile builds of ${repository.repoFullName}: ${String(error)}`,
      );
      if (!isMobile) return null;
      throw unavailable(
        'QA_MOBILE_BUILDS_UNREADABLE',
        `The builds of ${repository.name} could not be read from GitHub. Try again in a moment.`,
      );
    }
  }

  private async buildFacts(
    repository: QaProjectRepository,
    actor: QaRunActorContext,
    maxAgeMs: number,
  ): Promise<BuildFacts> {
    const key = repository.repoFullName.toLowerCase();
    const cached = this.recent.get(key);
    if (cached && Date.now() - cached.at < maxAgeMs) return cached.facts;
    const token = await this.heads.resolveReadToken(
      repository.repoFullName,
      actor.userId,
      actor.oauthToken,
    );
    if (!token) throw new Error('no GitHub access');
    const [releases, runs] = await Promise.all([
      this.github.listReleases(token, repository.repoFullName),
      this.github.listWorkflowRuns(
        token,
        repository.repoFullName,
        QA_BRANCH,
        RUNS_READ,
      ),
    ]);
    const facts = { releases, runs };
    if (this.recent.size >= CACHE_ENTRIES) this.recent.clear();
    this.recent.set(key, { at: Date.now(), facts });
    return facts;
  }

  private async commitsOfRun(runId: string): Promise<CommitsByProject> {
    const coverage = await this.projectRuns.listCoverageByRunIds([runId]);
    return commitsOf(coverage.get(runId) ?? []);
  }

  private async currentCommits(
    repositories: readonly QaProjectRepository[],
    actor: QaRunActorContext,
  ): Promise<CommitsByProject> {
    const readings = await this.heads.readHeads(repositories, actor, {
      maxAgeMs: DISPLAY_MAX_AGE_MS,
    });
    return new Map(
      readings.flatMap((reading) =>
        reading.kind === 'ok'
          ? [[reading.repository.projectId, reading.sha] as const]
          : [],
      ),
    );
  }
}

function commitsOf(
  coverage: ReadonlyArray<{ project_id: string; head_sha: string }>,
): CommitsByProject {
  return new Map(coverage.map((row) => [row.project_id, row.head_sha]));
}
