import { Inject, Injectable, Logger } from '@nestjs/common';

import { QA_PROMOTION_TARGET_BRANCH } from '#kernel/config/pipeline-branches';
import {
  AuditEventPublisher,
  NotificationEventPublisher,
} from '#kernel/events/platform-event-publisher.js';
import {
  GITHUB_PROJECT_PORT,
  type GithubBranchesPort,
} from '#kernel/ports/github.port';
import {
  coveredRepositoriesOf,
  deliveryEntryFor,
  describeCovered,
  isDeliveryComplete,
  mainContainsHead,
  parseDeliveryEntries,
  type RunCoverageRepository,
} from '../../domain/project-delivery.rules';
import {
  evaluateProjectPromotionGate,
  type QaProjectGateResult,
} from '../../domain/qa-promotion.rules';
import { canMergeQaPromotion } from '../../domain/qa-run-access.rules';
import type { ProjectIterationRow } from '../../infrastructure/project-iterations.repository';
import {
  QaProjectRunsRepository,
  type QaProjectLatestSignoff,
} from '../../infrastructure/qa-project-runs.repository';
import { QaRequirementsRepository } from '../../infrastructure/qa-requirements.repository';
import type {
  DeliveredRepository,
  ProjectIterationCurrent,
} from '../qa-checklists/project-iterations.contracts';
import { ProjectIterationsService } from '../qa-checklists/project-iterations.service';
import { QaAccessService } from '../qa-checklists/qa-access.service';
import {
  QaProjectContextService,
  type QaProjectContext,
  type QaProjectRepository,
} from '../qa-checklists/qa-project-context.service';
import type { QaRunActorContext } from './qa-runs.contracts';
import { QaUatHeadsService } from './qa-uat-heads.service';

export const QA_ITERATION_DELIVERED_EVENT = 'qa.iteration.delivered';

const NOTIFICATION_BODY_TRUNCATE_LENGTH = 300;
const DISPLAY_HEADS_MAX_AGE_MS = 30_000;

export interface ProjectGateEvaluation {
  iteration: ProjectIterationRow;
  requirements: Array<{ id: string; name: string }>;
  latest: QaProjectLatestSignoff | null;
  gate: QaProjectGateResult;
  covered: RunCoverageRepository[];
}

export interface DeliverySettleInput {
  project: QaProjectContext;
  iteration: ProjectIterationRow;
  runId: string;
  covered: readonly RunCoverageRepository[];
  actor: QaRunActorContext;
  entry: DeliveredRepository | null;
  probeOthers: boolean;
}

export interface DeliverySettleResult {
  iteration: ProjectIterationRow;
  deliveredNow: boolean;
}

@Injectable()
export class QaProjectDeliveryService {
  private readonly logger = new Logger(QaProjectDeliveryService.name);

  constructor(
    private readonly access: QaAccessService,
    private readonly projectContext: QaProjectContextService,
    private readonly requirements: QaRequirementsRepository,
    private readonly projectRuns: QaProjectRunsRepository,
    private readonly heads: QaUatHeadsService,
    private readonly iterations: ProjectIterationsService,
    @Inject(GITHUB_PROJECT_PORT)
    private readonly githubService: GithubBranchesPort,
    @Inject(AuditEventPublisher)
    private readonly auditEventsService: AuditEventPublisher,
    @Inject(NotificationEventPublisher)
    private readonly notificationEventsService: NotificationEventPublisher,
  ) {}

  async evaluateGate(
    deliveryProjectId: string,
    repositories: readonly QaProjectRepository[],
    actor: QaRunActorContext,
    options: { maxAgeMs?: number } = {},
  ): Promise<ProjectGateEvaluation> {
    const iteration =
      await this.iterations.ensureActiveIteration(deliveryProjectId);
    const [readings, requirementRows, latest] = await Promise.all([
      this.heads.readHeads(
        repositories,
        actor,
        options.maxAgeMs ? { maxAgeMs: options.maxAgeMs } : {},
      ),
      this.requirements.listActiveByIteration(iteration.id),
      this.projectRuns.findLatestSignedOff(iteration.id),
    ]);
    const [itemsNotPassed, requirementsChangedAfterSignoff, itemsNotAccepted] =
      latest
        ? await Promise.all([
            this.projectRuns.countIterationItemsNotPassed(
              iteration.id,
              latest.run.id,
            ),
            this.requirements.requirementsChangedSince(
              iteration.id,
              latest.signoff.signed_at,
            ),
            this.projectRuns.countItemsNotAccepted(latest.run.id),
          ])
        : [0, false, 0];

    const gate = evaluateProjectPromotionGate({
      repositories: readings.map((reading) => ({
        projectId: reading.repository.projectId,
        repoFullName: reading.repository.repoFullName,
        currentSha: reading.kind === 'ok' ? reading.sha : null,
      })),
      requirementCount: requirementRows.length,
      latestSignedOffRun: latest
        ? {
            id: latest.run.id,
            verdict: latest.signoff.verdict,
            signedAt: latest.signoff.signed_at,
            coverage: latest.repositories.map((row) => ({
              projectId: row.project_id,
              headSha: row.head_sha,
            })),
          }
        : null,
      itemsNotPassed,
      requirementsChangedAfterSignoff,
      itemsNotAccepted,
    });

    return {
      iteration,
      requirements: requirementRows.map((row) => ({
        id: row.id,
        name: row.name,
      })),
      latest,
      gate,
      covered: latest
        ? coveredRepositoriesOf(
            latest.repositories.map((row) => ({
              projectId: row.project_id,
              repoFullName: row.repo_full_name,
              headSha: row.head_sha,
            })),
            new Set(repositories.map((repository) => repository.projectId)),
          )
        : [],
    };
  }

  async current(
    deliveryProjectId: string,
    actor: QaRunActorContext,
  ): Promise<ProjectIterationCurrent> {
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      actor.userId,
    );
    const iteration =
      await this.iterations.ensureActiveIteration(deliveryProjectId);
    const base = await this.iterations.describeCurrent(iteration, actor.userId);
    const entries = this.iterations.toDeliveredRepositories(iteration);

    if (iteration.status === 'delivered') {
      return {
        ...base,
        coveredRepositories: entries.map((entry) => ({
          projectId: entry.projectId,
          repoFullName: entry.repoFullName,
          delivered: true,
          how: entry.how,
        })),
        canMergeAll: false,
      };
    }

    const latest = await this.projectRuns.findLatestSignedOff(iteration.id);
    if (latest?.signoff.verdict !== 'APPROVED') {
      return { ...base, coveredRepositories: [], canMergeAll: false };
    }
    const covered = coveredRepositoriesOf(
      latest.repositories.map((row) => ({
        projectId: row.project_id,
        repoFullName: row.repo_full_name,
        headSha: row.head_sha,
      })),
      new Set(project.repositories.map((repository) => repository.projectId)),
    );
    const coveredRepositories = describeCovered(covered, entries, 'active');

    let canMergeAll = false;
    if (
      covered.length > 0 &&
      canMergeQaPromotion(await this.access.findAppRole(actor.userId))
    ) {
      const evaluation = await this.evaluateGate(
        deliveryProjectId,
        project.repositories,
        actor,
        { maxAgeMs: DISPLAY_HEADS_MAX_AGE_MS },
      );
      canMergeAll = evaluation.gate.eligible;
    }
    return { ...base, coveredRepositories, canMergeAll };
  }

  async mainContainsHead(
    token: string,
    repoFullName: string,
    headSha: string,
  ): Promise<boolean> {
    try {
      return mainContainsHead(
        await this.githubService.getBranchRelation(
          token,
          repoFullName,
          headSha,
          QA_PROMOTION_TARGET_BRANCH,
        ),
      );
    } catch (error) {
      this.logger.warn(
        `Could not compare ${headSha.slice(0, 7)} with ${QA_PROMOTION_TARGET_BRANCH} in ${repoFullName}: ${String(error)}`,
      );
      return false;
    }
  }

  async settle(input: DeliverySettleInput): Promise<DeliverySettleResult> {
    let row = input.iteration;
    if (input.entry) {
      const updated = await this.iterations.recordRepositoryDelivery(
        row.id,
        input.entry,
      );
      row = updated ?? (await this.iterations.findRow(row.id)) ?? row;
    }
    if (row.status === 'delivered') {
      return { iteration: row, deliveredNow: false };
    }
    if (input.probeOthers) {
      row = await this.recordAlreadyInMain(input, row);
    }
    return this.deliverIfComplete(input, row);
  }

  private async recordAlreadyInMain(
    input: DeliverySettleInput,
    start: ProjectIterationRow,
  ): Promise<ProjectIterationRow> {
    const entries = parseDeliveryEntries(start.delivery_json);
    const missing = input.covered.filter(
      (repository) => !deliveryEntryFor(entries, repository, 'active'),
    );
    const found = (
      await Promise.all(
        missing.map(async (repository) => {
          const token = await this.heads.resolveReadToken(
            repository.repoFullName,
            input.actor.userId,
            input.actor.oauthToken,
          );
          return token &&
            (await this.mainContainsHead(
              token,
              repository.repoFullName,
              repository.headSha,
            ))
            ? repository
            : null;
        }),
      )
    ).filter((repository) => repository !== null);

    let row = start;
    for (const repository of found) {
      const updated = await this.iterations.recordRepositoryDelivery(row.id, {
        projectId: repository.projectId,
        repoFullName: repository.repoFullName,
        uatHeadSha: repository.headSha,
        mergeSha: null,
        prNumber: null,
        how: 'already_in_main',
        at: new Date().toISOString(),
      });
      if (!updated) {
        return (await this.iterations.findRow(row.id)) ?? row;
      }
      row = updated;
    }
    return row;
  }

  private async deliverIfComplete(
    input: DeliverySettleInput,
    row: ProjectIterationRow,
  ): Promise<DeliverySettleResult> {
    const entries = parseDeliveryEntries(row.delivery_json);
    if (!isDeliveryComplete(input.covered, entries, 'active')) {
      return { iteration: row, deliveredNow: false };
    }
    const repositories = input.covered.flatMap((repository) => {
      const entry = deliveryEntryFor(entries, repository, 'active');
      return entry ? [entry] : [];
    });

    const won = await this.iterations.markDelivered(row.id, {
      deliveredBy: input.actor.userId,
      deliveredByLogin: input.actor.userLogin,
      signoffRunId: input.runId,
      repositories,
    });
    if (!won) {
      return {
        iteration: (await this.iterations.findRow(row.id)) ?? row,
        deliveredNow: false,
      };
    }
    await this.announce(input.project, won, repositories, input.actor);
    return { iteration: won, deliveredNow: true };
  }

  private async announce(
    project: QaProjectContext,
    iteration: ProjectIterationRow,
    repositories: readonly DeliveredRepository[],
    actor: QaRunActorContext,
  ): Promise<void> {
    try {
      const anchor = await this.projectContext.anchorProjectId(project);
      const version = this.iterations.versionOf(iteration).label;
      await this.auditEventsService.recordProjectEvent({
        workspaceId: project.groupId,
        projectId: anchor,
        actorUserId: actor.userId,
        eventCode: QA_ITERATION_DELIVERED_EVENT,
        message: `Iteration ${String(iteration.number)} (${version}) of Project "${project.name}" was delivered`,
        metadata: {
          deliveryProjectId: project.deliveryProjectId,
          iterationId: iteration.id,
          number: iteration.number,
          version,
          revisionType: iteration.revision_type ?? null,
          signoffRunId: iteration.signoff_run_id,
          repositories: repositories.map((repository) => ({ ...repository })),
        },
      });
      await this.notifyTeam(project, iteration, repositories, actor, anchor);
    } catch (error) {
      this.logger.warn(
        `Iteration ${iteration.id} was delivered but announcing it failed: ${String(error)}`,
      );
    }
  }

  private async notifyTeam(
    project: QaProjectContext,
    iteration: ProjectIterationRow,
    repositories: readonly DeliveredRepository[],
    actor: QaRunActorContext,
    anchor: string | null,
  ): Promise<void> {
    const notifications = this.notificationEventsService;
    if (!notifications || !anchor) {
      return;
    }
    const [leadsAndDevelopers, qa] = await Promise.all([
      this.access.listWorkspaceLeadAndDeveloperIds(
        project.groupId,
        project.deliveryProjectId,
      ),
      this.access.listWorkspaceQaIds(
        project.groupId,
        project.deliveryProjectId,
      ),
    ]);
    const recipients = new Set(
      [...leadsAndDevelopers, ...qa].filter((id) => id !== actor.userId),
    );
    if (recipients.size === 0) {
      return;
    }
    const names = repositories
      .map((repository) => repository.repoFullName)
      .join(', ');
    const body = this.truncate(
      `Now on main: ${names}.`,
      NOTIFICATION_BODY_TRUNCATE_LENGTH,
    );
    await Promise.all(
      [...recipients].map((userId) =>
        notifications.record({
          userId,
          projectId: anchor,
          eventCode: QA_ITERATION_DELIVERED_EVENT,
          title: `Iteration ${String(iteration.number)} (${this.iterations.versionOf(iteration).label}) of ${project.name} was delivered`,
          body,
        }),
      ),
    );
  }

  private truncate(value: string, max: number): string {
    return value.length > max ? `${value.slice(0, max)}…` : value;
  }
}
