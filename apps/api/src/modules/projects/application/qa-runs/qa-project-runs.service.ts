import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { QA_BRANCH } from '#kernel/config/pipeline-branches';
import { conflict, forbidden } from '#kernel/http/coded-errors';
import {
  CAPABILITY_OPTIONS,
  type CapabilityOptionsPort,
} from '#kernel/composition/capability-options.port.js';
import {
  AuditEventPublisher,
  NotificationEventPublisher,
} from '#kernel/events/platform-event-publisher.js';
import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import { isIterationWritable } from '../../domain/project-iteration.rules';
import { bucketMyQaItem } from '../../domain/qa-my-items.rules';
import {
  canCreateRun,
  canAcceptRunItems,
  canAddEvidence,
  canDispatchAutomation,
  canManageTestCases,
  canRecordTestCaseResults,
  canReopenRun,
  canSetVerification,
  canSignOff,
} from '../../domain/qa-run-access.rules';
import {
  QaChecklistsRepository,
  type QaChecklistItemRow,
  type QaChecklistRow,
} from '../../infrastructure/qa-checklists.repository';
import { QaProjectRunsRepository } from '../../infrastructure/qa-project-runs.repository';
import { QaRequirementsRepository } from '../../infrastructure/qa-requirements.repository';
import {
  QaProgressNotDoneError,
  QaSelfVerificationError,
  QaRunItemChangedError,
  QaRunItemsChangedError,
  QaRunNotOpenError,
  QaRunNotSignedOffError,
  QaRunsRepository,
  QaTestCasesOpenError,
  type QaProjectRunRow,
  type QaRunItemRow,
  type QaRunRepositoryRow,
  type QaRunSignoffRow,
} from '../../infrastructure/qa-runs.repository';
import {
  QaTestCasesRepository,
  type QaRunTestCaseRow,
} from '../../infrastructure/qa-test-cases.repository';
import { QaAccessService } from '../qa-checklists/qa-access.service';
import type { ProjectIterationRef } from '../qa-checklists/project-iterations.contracts';
import { ProjectIterationsService } from '../qa-checklists/project-iterations.service';
import {
  QaProjectContextService,
  type QaProjectContext,
  type QaProjectRepository,
} from '../qa-checklists/qa-project-context.service';
import {
  qaNoRepositories,
  qaNoRequirements,
  qaProgressNotDone,
  qaTestCasesOpen,
  qaUatBranchMissing,
  qaUatHeadUnreadable,
  testCaseStale,
  testCaseResultForbidden,
  verificationForbidden,
  verificationStatusInvalid,
} from '../qa-checklists/qa-errors';
import { QaRequirementsService } from '../qa-checklists/qa-requirements.service';
import type { QaProgress } from '../qa-checklists/qa-requirements.contracts';
import { testCaseAuthorsOf } from '../qa-checklists/test-case-authors';
import { QaAutomationService } from './qa-automation.service';
import { QaMobileAppsService } from './qa-mobile-apps.service';
import { QaRunAttachmentsService } from './qa-run-attachments.service';
import { matchAutomatedResult } from './qa-automation-matching';
import { buildQaProjectReport } from './qa-project-report';
import type { QaProjectReport } from './qa-report.contracts';
import { frozenRunFrom } from './qa-frozen-run';
import { toSignoffHistoryEntry } from './qa-report.mapper';
import { computeSummary, toRunItem, toSignoff } from './qa-run.mappers';
import { groupRunTestCases } from './qa-run-test-cases';
import {
  QA_PROJECT_RUN_BRANCH,
  QA_PROJECT_VERIFICATION_STATUSES,
  QA_RUNS_LIST_DEFAULT_LIMIT,
  QA_RUNS_LIST_MAX_LIMIT,
  type ProjectMyQaItems,
  type ProjectQaCurrentRun,
  type ProjectQaRun,
  type ProjectQaRunItem,
  type ProjectQaRunListItem,
  type QaAutomatedResult,
  type QaHeadStatus,
  type QaMyItemsFeedItem,
  type QaProjectRunsPage,
  type QaRunActorContext,
  type QaRunAutomation,
  type QaRunItemAttachmentRef,
  type QaRunItemPrevious,
} from './qa-runs.contracts';
import {
  QaUatHeadsService,
  fingerprintHeads,
  type QaUatHeadReading,
} from './qa-uat-heads.service';
import type { PatchQaRunItemDto } from './dto/patch-qa-run-item.dto';
import type { AcceptQaRunItemDto } from './dto/accept-qa-run-item.dto';
import type { PatchRunTestCaseDto } from './dto/patch-run-test-case.dto';
import type { SignoffQaRunDto } from './dto/signoff-qa-run.dto';

type AuditEventSink = Pick<AuditEventPublisher, 'recordBestEffort'>;
type NotificationEventSink = Pick<NotificationEventPublisher, 'record'>;

const QA_RUN_EVENTS = {
  created: 'qa.run.created',
  signedOff: 'qa.run.signed_off',
  reopened: 'qa.run.reopened',
  itemStatusChanged: 'qa.item.status_changed',
  poAccepted: 'qa.item.po_accepted',
  poRejected: 'qa.item.po_rejected',
} as const;

const NOTIFICATION_BODY_TRUNCATE_LENGTH = 300;
const SIGNOFF_SUMMARY_TRUNCATE_LENGTH = 300;

const QA_REFUSAL_NOTICES: Partial<
  Record<QaRunItemRow['status'], { eventCode: string; verb: string }>
> = {
  failed: { eventCode: 'qa.item.failed', verb: 'failed and returned' },
  blocked: { eventCode: 'qa.item.blocked', verb: 'blocked' },
};

const OPEN_DEFECT_STATUSES: ReadonlySet<QaRunItemRow['status']> = new Set([
  'failed',
  'blocked',
]);
const DISPLAY_HEAD_MAX_AGE_MS = 15_000;

function itemStale(expectedRowVersion: number): ConflictException {
  return new ConflictException({
    code: 'QA_ITEM_STALE',
    message: `This item has changed (expected row version ${expectedRowVersion}); reload and try again.`,
  });
}

interface RunView {
  project: QaProjectContext;
  run: QaProjectRunRow;
  items: QaRunItemRow[];
  signoff: QaRunSignoffRow | null;
  coverage: QaRunRepositoryRow[];
  role: PlatformAppRole;
  readings: QaUatHeadReading[] | null;
}

export function buildHeadStatuses(
  repositories: readonly QaProjectRepository[],
  readings: readonly QaUatHeadReading[] | null,
  coverage: readonly QaRunRepositoryRow[] | null,
): QaHeadStatus[] {
  const captured = new Map(
    (coverage ?? []).map((row) => [row.project_id, row.head_sha]),
  );
  const current = new Map(
    (readings ?? []).map((reading) => [
      reading.repository.projectId,
      reading.kind === 'ok' ? reading.sha : null,
    ]),
  );
  return repositories.map((repository) => {
    const runSha = coverage
      ? (captured.get(repository.projectId) ?? null)
      : null;
    const currentSha = current.get(repository.projectId) ?? null;
    return {
      projectId: repository.projectId,
      repoFullName: repository.repoFullName,
      runSha,
      currentSha,
      moved: coverage !== null && currentSha !== null && runSha !== currentSha,
    };
  });
}

@Injectable()
export class QaProjectRunsService {
  constructor(
    private readonly runs: QaRunsRepository,
    private readonly projectRuns: QaProjectRunsRepository,
    private readonly checklists: QaChecklistsRepository,
    private readonly requirements: QaRequirementsRepository,
    private readonly requirementsService: QaRequirementsService,
    private readonly access: QaAccessService,
    private readonly projectContext: QaProjectContextService,
    private readonly heads: QaUatHeadsService,
    private readonly automation: QaAutomationService,
    private readonly attachments: QaRunAttachmentsService,
    private readonly iterations: ProjectIterationsService,
    private readonly testCases: QaTestCasesRepository,
    private readonly mobileApps: QaMobileAppsService,
    @Inject(AuditEventPublisher)
    private readonly auditEventsService: AuditEventSink,
    @Inject(NotificationEventPublisher)
    private readonly notificationEventsService: NotificationEventSink,
    @Inject(CAPABILITY_OPTIONS)
    private readonly capabilityOptions: CapabilityOptionsPort,
  ) {}

  async list(
    deliveryProjectId: string,
    userId: string,
    options: { limit: number | undefined; cursor: string | undefined },
  ): Promise<QaProjectRunsPage> {
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      userId,
    );
    const limit = this.clampLimit(options.limit);
    const iteration =
      await this.iterations.ensureActiveIteration(deliveryProjectId);
    const rows = await this.projectRuns.listProjectRuns(iteration.id, {
      limit: limit + 1,
      cursor: this.decodeCursor(options.cursor),
    });
    const iterationRef = this.iterations.toRef(iteration);
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    const next = rows.length > limit && last ? this.encodeCursor(last) : null;
    if (page.length === 0) {
      return { runs: [], next: null };
    }

    const runIds = page.map((run) => run.id);
    const [itemsByRun, signoffsByRun] = await Promise.all([
      this.runs.listItemsByRunIds(runIds),
      this.runs.findActiveSignoffsByRunIds(runIds),
    ]);
    return {
      runs: page.map((run) =>
        this.toListItem(
          run,
          project.name,
          itemsByRun.get(run.id) ?? [],
          signoffsByRun.get(run.id) ?? null,
          iterationRef,
        ),
      ),
      next,
    };
  }

  async current(
    deliveryProjectId: string,
    actor: QaRunActorContext,
  ): Promise<ProjectQaCurrentRun> {
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      actor.userId,
    );
    const role = await this.access.findQaRole(actor.userId);
    const iteration =
      await this.iterations.ensureActiveIteration(deliveryProjectId);
    const readings = await this.heads.readHeads(project.repositories, actor);

    if (this.allReadable(readings)) {
      const run = await this.projectRuns.findRunByFingerprint(
        iteration.id,
        this.fingerprintOf(readings),
      );
      if (run) {
        const assembled = await this.assembleStored(
          project,
          run,
          role,
          readings,
        );
        return { run: assembled, heads: assembled.repositories, stale: false };
      }
    }

    const latest = await this.projectRuns.findNewestProjectRun(iteration.id, {
      openOnly: false,
    });
    const coverage = latest
      ? ((await this.projectRuns.listCoverageByRunIds([latest.id])).get(
          latest.id,
        ) ?? [])
      : null;
    const headStatuses = buildHeadStatuses(
      project.repositories,
      readings,
      coverage,
    );
    const stale = headStatuses.some((head) => head.moved);
    if (
      latest?.status === 'open' &&
      !stale &&
      readings.some((head) => head.kind === 'unreadable') &&
      readings.every((head) => head.kind !== 'branch_missing')
    ) {
      const run = await this.assembleStored(project, latest, role, readings);
      return { run, heads: run.repositories, stale };
    }
    return {
      run: null,
      heads: headStatuses,
      stale,
    };
  }

  async getById(
    deliveryProjectId: string,
    actor: QaRunActorContext,
    runId: string,
  ): Promise<ProjectQaRun> {
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      actor.userId,
    );
    const run = await this.requireRun(deliveryProjectId, runId);
    const role = await this.access.findQaRole(actor.userId);
    return this.assembleStored(
      project,
      run,
      role,
      await this.heads.readHeads(project.repositories, actor, {
        maxAgeMs: DISPLAY_HEAD_MAX_AGE_MS,
      }),
    );
  }

  async buildReport(
    deliveryProjectId: string,
    actor: QaRunActorContext,
    runId: string,
  ): Promise<QaProjectReport> {
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      actor.userId,
    );
    const runRow = await this.requireRun(deliveryProjectId, runId);
    const activeSignoff =
      runRow.status === 'signed_off'
        ? await this.runs.findActiveSignoff(runRow.id)
        : null;
    const frozen = activeSignoff !== null;
    const run = frozen
      ? frozenRunFrom(activeSignoff.report_json)
      : this.withAttachmentRefs(
          await this.getById(project.deliveryProjectId, actor, runId),
          await this.attachments.referencesForRun(runRow.id),
        );
    const history = await this.runs.listSupersededSignoffs(runRow.id);
    return buildQaProjectReport({
      generatedAt: new Date().toISOString(),
      frozen,
      run,
      signoffHistory: history.map(toSignoffHistoryEntry),
    });
  }

  async myItems(
    deliveryProjectId: string,
    actor: QaRunActorContext,
  ): Promise<ProjectMyQaItems> {
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      actor.userId,
    );
    const role = await this.access.findAppRole(actor.userId);
    const iteration =
      await this.iterations.ensureActiveIteration(deliveryProjectId);

    const [rows, readings] = await Promise.all([
      this.requirements.listActiveByIteration(iteration.id),
      this.heads.readHeads(project.repositories, actor, {
        maxAgeMs: DISPLAY_HEAD_MAX_AGE_MS,
      }),
    ]);
    const itemsByRequirement = await this.checklists.listItemsByChecklistIds(
      rows.map((row) => row.id),
    );
    const testCategories = await this.requirementsService.testCategoriesFor(
      [...itemsByRequirement.values()].flat().map((item) => item.id),
    );

    const run = await this.pickRunForFeed(iteration.id, readings);
    const assembled = run
      ? await this.assembleStored(project, run, role, readings)
      : null;
    const runItemBySource = new Map<string, ProjectQaRunItem>();
    for (const item of assembled?.items ?? []) {
      if (item.sourceItemId) {
        runItemBySource.set(item.sourceItemId, item);
      }
    }

    const feed: ProjectMyQaItems = {
      returned: [],
      inProgress: [],
      todo: [],
      readyForQa: [],
    };
    for (const row of rows) {
      for (const item of itemsByRequirement.get(row.id) ?? []) {
        const runItem = runItemBySource.get(item.id) ?? null;
        const entry: QaMyItemsFeedItem = {
          requirement: { id: row.id, name: row.name, kind: row.kind },
          item: this.requirementsService.toItem(
            item,
            role,
            row,
            testCategories.get(item.id),
          ),
          runId: runItem ? (run?.id ?? null) : null,
          runItem,
        };
        const bucket = bucketMyQaItem(item.progress, runItem?.status ?? null);
        if (bucket) {
          feed[bucket].push(entry);
        }
      }
    }
    return feed;
  }

  async create(
    deliveryProjectId: string,
    actor: QaRunActorContext,
  ): Promise<{ created: boolean; run: ProjectQaRun }> {
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      actor.userId,
    );
    const role = await this.access.findQaRole(actor.userId);
    if (!canCreateRun(role)) {
      throw new ForbiddenException(
        'Only QA, a lead, or an admin may start a verification run.',
      );
    }
    if (project.repositories.length === 0) {
      throw qaNoRepositories();
    }
    const iteration =
      await this.iterations.ensureActiveIteration(deliveryProjectId);
    this.iterations.assertWritable(iteration);

    const requirementRows = await this.requirements.listActiveByIteration(
      iteration.id,
    );
    const itemsByRequirement = await this.checklists.listItemsByChecklistIds(
      requirementRows.map((row) => row.id),
    );
    const snapshot = this.snapshotItems(requirementRows, itemsByRequirement);
    if (snapshot.length === 0) {
      throw qaNoRequirements();
    }

    const readings = await this.heads.readHeads(project.repositories, actor);
    const unreadable = readings.filter(
      (reading) => reading.kind === 'unreadable',
    );
    if (unreadable.length > 0) {
      throw qaUatHeadUnreadable(
        unreadable.map((reading) => reading.repository.repoFullName),
      );
    }
    const missing = readings.filter(
      (reading) => reading.kind === 'branch_missing',
    );
    if (missing.length > 0) {
      throw qaUatBranchMissing(
        missing.map((reading) => reading.repository.repoFullName),
      );
    }
    const captured = readings.flatMap((reading) =>
      reading.kind === 'ok'
        ? [
            {
              projectId: reading.repository.projectId,
              repoFullName: reading.repository.repoFullName,
              headSha: reading.sha,
            },
          ]
        : [],
    );

    const result = await this.projectRuns.createRun({
      deliveryProjectId,
      iterationId: iteration.id,
      projectName: project.name,
      headsFingerprint: fingerprintHeads(captured),
      repositories: captured,
      createdBy: actor.userId,
      createdByLogin: actor.userLogin,
      items: snapshot,
    });

    if (result.created) {
      await this.recordAudit(
        QA_RUN_EVENTS.created,
        project,
        actor.userId,
        result.run,
        {
          repositories: captured.map((head) => ({
            repoFullName: head.repoFullName,
            headSha: head.headSha,
          })),
        },
      );
    }

    const signoff = result.created
      ? null
      : await this.runs.findActiveSignoff(result.run.id);
    if (result.created) {
      await this.testCases.syncOpenRuns(iteration.id);
    }
    const run = await this.assembleRun({
      project,
      run: result.run,
      items: result.created
        ? await this.runs.listItemsByRunId(result.run.id)
        : result.items,
      signoff,
      coverage: result.repositories,
      role,
      readings,
    });
    return { created: result.created, run };
  }

  async updateItem(
    deliveryProjectId: string,
    actor: QaRunActorContext,
    runId: string,
    itemId: string,
    dto: PatchQaRunItemDto,
  ): Promise<ProjectQaRun> {
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      actor.userId,
    );
    const run = await this.requireRun(deliveryProjectId, runId);
    const item = await this.requireItem(run.id, itemId);
    await this.iterations.assertRowWritable(run);
    this.requireRunOpen(run);

    const role = await this.access.findQaRole(actor.userId);
    if (!canSetVerification(role)) {
      throw verificationForbidden();
    }
    if (
      dto.status !== undefined &&
      !(QA_PROJECT_VERIFICATION_STATUSES as readonly string[]).includes(
        dto.status,
      )
    ) {
      throw verificationStatusInvalid(dto.status);
    }

    const effectiveSeverity =
      dto.defectSeverity !== undefined
        ? dto.defectSeverity
        : item.defect_severity;
    if (dto.status === 'failed' && !effectiveSeverity) {
      throw new BadRequestException(
        'A defect severity is required to mark this item failed.',
      );
    }

    const runActor = { id: actor.userId, login: actor.userLogin };
    const forbidSelfVerification =
      dto.status === 'passed' &&
      role === 'qa' &&
      (await this.access.findAppRole(actor.userId)) === 'member';
    let updated: QaRunItemRow | null;
    try {
      updated = await this.runs.updateItem(
        run.id,
        itemId,
        dto.expectedRowVersion,
        {
          status: dto.status,
          notes: dto.notes,
          defectSeverity: dto.defectSeverity,
          reproductionSteps: dto.reproductionSteps,
        },
        runActor,
        item.status,
        {
          requireProgressDoneForPass: true,
          resetProgressOnReturn: true,
          requireTestCasesResolvedForPass: true,
          ...(forbidSelfVerification && { forbidSelfVerification }),
        },
      );
    } catch (error) {
      if (error instanceof QaProgressNotDoneError) {
        throw qaProgressNotDone();
      }
      if (error instanceof QaSelfVerificationError) {
        throw forbidden(
          'QA_SELF_VERIFICATION',
          'Ask another verifier to pass a story you marked Done.',
        );
      }
      if (error instanceof QaTestCasesOpenError) {
        throw qaTestCasesOpen(error.open, 'item');
      }
      if (error instanceof QaRunNotOpenError) {
        throw new ConflictException(
          'This run is signed off. Reopen it to make changes.',
        );
      }
      throw error;
    }
    if (!updated) {
      throw new ConflictException({
        code: 'QA_ITEM_STALE',
        message: `This item has changed (expected row version ${dto.expectedRowVersion}); reload and try again.`,
      });
    }

    if (dto.status !== undefined) {
      await this.recordAudit(
        QA_RUN_EVENTS.itemStatusChanged,
        project,
        actor.userId,
        run,
        {
          itemId,
          itemTitle: updated.title,
          featureName: updated.requirement_name,
          fromStatus: item.status,
          toStatus: updated.status,
        },
      );
      await this.notifyOnStatusChange(
        project,
        updated,
        item.status,
        actor.userId,
      );
    }

    return this.reload(project, run, role, actor);
  }

  async updateTestCase(
    deliveryProjectId: string,
    actor: QaRunActorContext,
    runId: string,
    itemId: string,
    testCaseId: string,
    dto: PatchRunTestCaseDto,
  ): Promise<ProjectQaRun> {
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      actor.userId,
    );
    const run = await this.requireRun(deliveryProjectId, runId);
    await this.requireItem(run.id, itemId);
    await this.iterations.assertRowWritable(run);
    this.requireRunOpen(run);

    const role = await this.access.findQaRole(actor.userId);
    if (
      !canRecordTestCaseResults(role, testCaseAuthorsOf(this.capabilityOptions))
    ) {
      throw testCaseResultForbidden();
    }

    let updated: QaRunTestCaseRow | null;
    try {
      updated = await this.testCases.recordResult(
        run.id,
        itemId,
        testCaseId,
        dto.expectedRowVersion,
        { status: dto.status, notes: dto.notes },
        { id: actor.userId, login: actor.userLogin },
      );
    } catch (error) {
      if (error instanceof QaRunNotOpenError) {
        throw new ConflictException(
          'This run is signed off. Reopen it to make changes.',
        );
      }
      throw error;
    }
    if (!updated) {
      const exists = (await this.testCases.listForRun(run.id)).some(
        (row) => row.id === testCaseId && row.run_item_id === itemId,
      );
      if (!exists) {
        throw new NotFoundException('Test case not found in this run');
      }
      throw testCaseStale(dto.expectedRowVersion);
    }
    return this.reload(project, run, role, actor);
  }

  async signoff(
    deliveryProjectId: string,
    actor: QaRunActorContext,
    runId: string,
    dto: SignoffQaRunDto,
  ): Promise<ProjectQaRun> {
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      actor.userId,
    );
    const run = await this.requireRun(deliveryProjectId, runId);
    await this.iterations.assertRowWritable(run);
    this.requireRunOpen(run);

    const role = await this.access.findQaRole(actor.userId);
    if (!canSignOff(role)) {
      throw new ForbiddenException(
        'Only QA, a lead, or an admin may sign off a run.',
      );
    }

    const items = await this.runs.listItemsByRunId(run.id);
    this.validateVerdict(dto, items);
    const coverage = await this.coverageOf(run.id);
    if (dto.verdict === 'APPROVED') {
      const openTestCases = await this.testCases.countOpenForRun(run.id);
      if (openTestCases > 0) {
        throw qaTestCasesOpen(openTestCases, 'run');
      }
      await this.assertRunCoversIteration(run);
      const hold = await this.mobileApps.approvalHold(
        project.repositories,
        coverage,
        actor,
      );
      if (hold) {
        throw conflict('QA_MOBILE_BUILD_NOT_READY', hold);
      }
    }

    const now = new Date().toISOString();
    const signoffId = randomUUID();
    const summary = dto.summary ?? null;
    const conditions = dto.conditions ?? null;
    const readings = await this.heads.readHeads(project.repositories, actor);

    const attachmentRefs = await this.attachments.referencesForRun(run.id);
    const reportBase = await this.assembleRun({
      project,
      run: { ...run, status: 'signed_off', updated_at: now },
      items,
      signoff: null,
      coverage,
      role,
      readings,
    });
    const report: ProjectQaRun = {
      ...this.withAttachmentRefs(reportBase, attachmentRefs),
      signoff: {
        id: signoffId,
        verdict: dto.verdict,
        summary,
        conditions,
        signedBy: { id: actor.userId, login: actor.userLogin },
        signedAt: now,
      },
    };

    const result = await this.runs
      .createSignoff({
        id: signoffId,
        runId: run.id,
        verdict: dto.verdict,
        summary,
        conditions,
        signedBy: actor.userId,
        signedByLogin: actor.userLogin,
        signedAt: now,
        reportJson: report as unknown as Record<string, unknown>,
        expectedItems: {
          count: items.length,
          rowVersionSum: items.reduce((sum, item) => sum + item.row_version, 0),
        },
        expectedAttachmentIds: [...attachmentRefs.values()].flatMap((refs) =>
          refs.map((ref) => ref.id),
        ),
      })
      .catch((error: unknown) => {
        if (error instanceof QaRunItemsChangedError) {
          throw new ConflictException({
            code: 'QA_RUN_CHANGED',
            message:
              'This run changed while you were signing off. Review the latest results and sign off again.',
          });
        }
        throw error;
      });
    if (!result) {
      throw new ConflictException(
        'This run is signed off. Reopen it to make changes.',
      );
    }

    await this.recordAudit(
      QA_RUN_EVENTS.signedOff,
      project,
      actor.userId,
      run,
      { verdict: dto.verdict },
    );
    await this.notifySignoff(project, run, result.signoff, actor.userId);

    return this.assembleRun({
      project,
      run: result.run as QaProjectRunRow,
      items,
      signoff: result.signoff,
      coverage,
      role,
      readings,
    });
  }

  async reopen(
    deliveryProjectId: string,
    actor: QaRunActorContext,
    runId: string,
  ): Promise<ProjectQaRun> {
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      actor.userId,
    );
    const run = await this.requireRun(deliveryProjectId, runId);
    await this.iterations.assertRowWritable(run);

    const role = await this.access.findQaRole(actor.userId);
    if (!canReopenRun(role)) {
      throw new ForbiddenException(
        'Only a lead or admin may reopen a signed-off run.',
      );
    }
    if (run.status !== 'signed_off') {
      throw new ConflictException('This run is not signed off.');
    }

    const reopened = await this.runs.reopenRun(run.id, {
      id: actor.userId,
      login: actor.userLogin,
    });
    if (!reopened) {
      throw new ConflictException('This run is not signed off.');
    }
    if (run.iteration_id) {
      await this.projectRuns.appendMissingItemsToOpenRuns(run.iteration_id);
    }
    await this.recordAudit(
      QA_RUN_EVENTS.reopened,
      project,
      actor.userId,
      run,
      {},
    );

    return this.reload(project, reopened as QaProjectRunRow, role, actor);
  }

  async acceptItem(
    deliveryProjectId: string,
    actor: QaRunActorContext,
    runId: string,
    itemId: string,
    dto: AcceptQaRunItemDto,
  ): Promise<ProjectQaRun> {
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      actor.userId,
    );
    const run = await this.requireRun(deliveryProjectId, runId);
    const item = await this.requireItem(run.id, itemId);
    await this.iterations.assertRowWritable(run);

    const role = await this.access.findQaRole(actor.userId);
    if (!canAcceptRunItems(role)) {
      throw new ForbiddenException(
        'Only a Product owner or an admin may accept a signed-off run.',
      );
    }
    if (run.status !== 'signed_off') {
      throw new ConflictException(
        'QA has not signed this run off yet: the Product owner checks it after QA.',
      );
    }
    const signoff = await this.runs.findActiveSignoff(run.id);
    if (!signoff || signoff.verdict === 'REJECTED') {
      throw new ConflictException(
        'QA signed this run off as Rejected: there is nothing to accept.',
      );
    }
    if (item.row_version !== dto.expectedRowVersion) {
      throw itemStale(dto.expectedRowVersion);
    }
    const runActor = { id: actor.userId, login: actor.userLogin };

    if (dto.decision === 'passed') {
      let accepted: QaRunItemRow | null;
      try {
        accepted = await this.runs.acceptItem(
          run.id,
          itemId,
          dto.expectedRowVersion,
          runActor,
        );
      } catch (error) {
        if (error instanceof QaRunNotSignedOffError) {
          throw new ConflictException(
            'This run was reopened. Reload it and try again.',
          );
        }
        throw error;
      }
      if (!accepted) {
        throw itemStale(dto.expectedRowVersion);
      }
      await this.recordAudit(
        QA_RUN_EVENTS.poAccepted,
        project,
        actor.userId,
        run,
        {
          itemId,
          itemTitle: item.title,
          featureName: item.requirement_name,
        },
      );
      return this.reload(project, run, role, actor);
    }

    const notes = dto.notes?.trim();
    if (!notes) {
      throw new BadRequestException(
        'Say what is wrong, so the Developers know what to fix.',
      );
    }
    let rejection: Awaited<ReturnType<QaRunsRepository['rejectItem']>>;
    try {
      rejection = await this.runs.rejectItem({
        runId: run.id,
        itemId,
        expectedRowVersion: dto.expectedRowVersion,
        notes: `Product owner: ${notes}`,
        defectSeverity: dto.defectSeverity ?? item.defect_severity ?? 'major',
        previousStatus: item.status,
        actor: runActor,
      });
    } catch (error) {
      if (error instanceof QaRunNotSignedOffError) {
        throw new ConflictException(
          'This run was reopened. Reload it and try again.',
        );
      }
      if (error instanceof QaRunItemChangedError)
        throw itemStale(dto.expectedRowVersion);
      throw error;
    }
    const { run: reopened, item: failed } = rejection;
    if (run.iteration_id) {
      await this.projectRuns.appendMissingItemsToOpenRuns(run.iteration_id);
    }
    await this.recordAudit(QA_RUN_EVENTS.reopened, project, actor.userId, run, {
      reason: 'po_rejected',
      itemId,
      itemTitle: item.title,
      featureName: item.requirement_name,
    });
    await this.recordAudit(
      QA_RUN_EVENTS.poRejected,
      project,
      actor.userId,
      run,
      {
        itemId,
        itemTitle: item.title,
        featureName: item.requirement_name,
        fromStatus: item.status,
        toStatus: failed.status,
      },
    );
    await this.notifyPoRejection(
      project,
      run,
      signoff,
      failed,
      notes,
      actor.userId,
    );

    return this.reload(project, reopened as QaProjectRunRow, role, actor);
  }

  private snapshotItems(
    requirementRows: QaChecklistRow[],
    itemsByRequirement: Map<string, QaChecklistItemRow[]>,
  ) {
    let position = 0;
    return requirementRows.flatMap((requirement) =>
      (itemsByRequirement.get(requirement.id) ?? []).map((item) => ({
        sourceItemId: item.id,
        requirementId: requirement.id,
        requirementName: requirement.name,
        requirementKind: requirement.kind,
        position: position++,
        title: item.title,
        description: item.description,
        verificationType: item.verification_type,
        testIdentifier: item.test_identifier,
        acceptanceCriteria: item.acceptance_criteria,
      })),
    );
  }

  private allReadable(
    readings: readonly QaUatHeadReading[],
  ): readings is Array<Extract<QaUatHeadReading, { kind: 'ok' }>> {
    return readings.length > 0 && readings.every((r) => r.kind === 'ok');
  }

  private fingerprintOf(readings: readonly QaUatHeadReading[]): string {
    return fingerprintHeads(
      readings.flatMap((reading) =>
        reading.kind === 'ok'
          ? [{ projectId: reading.repository.projectId, headSha: reading.sha }]
          : [],
      ),
    );
  }

  private async pickRunForFeed(
    iterationId: string,
    readings: readonly QaUatHeadReading[],
  ): Promise<QaProjectRunRow | null> {
    if (this.allReadable(readings)) {
      const run = await this.projectRuns.findRunByFingerprint(
        iterationId,
        this.fingerprintOf(readings),
      );
      if (run) {
        return run;
      }
    }
    return this.projectRuns.findNewestProjectRun(iterationId, {
      openOnly: true,
    });
  }

  private async coverageOf(runId: string): Promise<QaRunRepositoryRow[]> {
    return (
      (await this.projectRuns.listCoverageByRunIds([runId])).get(runId) ?? []
    );
  }

  private async assembleStored(
    project: QaProjectContext,
    run: QaProjectRunRow,
    role: PlatformAppRole,
    readings: QaUatHeadReading[] | null,
  ): Promise<ProjectQaRun> {
    const [items, signoff, coverage] = await Promise.all([
      this.runs.listItemsByRunId(run.id),
      this.runs.findActiveSignoff(run.id),
      this.coverageOf(run.id),
    ]);
    return this.assembleRun({
      project,
      run,
      items,
      signoff,
      coverage,
      role,
      readings,
    });
  }

  private async reload(
    project: QaProjectContext,
    run: QaProjectRunRow,
    role: PlatformAppRole,
    actor: QaRunActorContext,
  ): Promise<ProjectQaRun> {
    const readings = await this.heads.readHeads(project.repositories, actor, {
      maxAgeMs: DISPLAY_HEAD_MAX_AGE_MS,
    });
    return this.assembleStored(project, run, role, readings);
  }

  private async requireRun(
    deliveryProjectId: string,
    runId: string,
  ): Promise<QaProjectRunRow> {
    const run = await this.projectRuns.findProjectRun(deliveryProjectId, runId);
    if (!run) {
      throw new NotFoundException('QA run not found');
    }
    return run;
  }

  private async requireItem(
    runId: string,
    itemId: string,
  ): Promise<QaRunItemRow> {
    const item = await this.runs.findItemForRun(runId, itemId);
    if (!item) {
      throw new NotFoundException('QA run item not found');
    }
    return item;
  }

  private requireRunOpen(run: QaProjectRunRow): void {
    if (run.status === 'signed_off') {
      throw new ConflictException(
        'This run is signed off. Reopen it to make changes.',
      );
    }
  }

  private clampLimit(raw: number | undefined): number {
    if (raw === undefined || !Number.isFinite(raw)) {
      return QA_RUNS_LIST_DEFAULT_LIMIT;
    }
    return Math.max(1, Math.min(QA_RUNS_LIST_MAX_LIMIT, Math.trunc(raw)));
  }

  private encodeCursor(run: QaProjectRunRow): string {
    return Buffer.from(`${run.created_at}|${run.id}`, 'utf8').toString(
      'base64url',
    );
  }

  private decodeCursor(
    cursor: string | undefined,
  ): { createdAt: string; id: string } | null {
    if (!cursor) {
      return null;
    }
    const [createdAt, id] = Buffer.from(cursor, 'base64url')
      .toString('utf8')
      .split('|');
    if (
      !createdAt ||
      !id ||
      Number.isNaN(Date.parse(createdAt)) ||
      !/^[0-9a-f-]{36}$/i.test(id)
    ) {
      throw new BadRequestException('cursor is not valid');
    }
    return { createdAt, id };
  }

  private async assertRunCoversIteration(run: QaProjectRunRow): Promise<void> {
    if (!run.iteration_id) {
      return;
    }
    const missing = await this.projectRuns.countIterationItemsNotPassed(
      run.iteration_id,
      run.id,
    );
    if (missing > 0) {
      await this.projectRuns.appendMissingItemsToOpenRuns(run.iteration_id);
      throw new ConflictException({
        code: 'QA_RUN_MISSING_ITEMS',
        message:
          missing === 1
            ? '1 requirement item was added after this run started, so QA has not verified it. It is now in the run as Pending: verify it, then sign off.'
            : `${String(missing)} requirement items were added after this run started, so QA has not verified them. They are now in the run as Pending: verify them, then sign off.`,
        missingItems: missing,
      });
    }
  }

  private validateVerdict(dto: SignoffQaRunDto, items: QaRunItemRow[]): void {
    const openDefects = items.filter((item) =>
      OPEN_DEFECT_STATUSES.has(item.status),
    ).length;
    if (openDefects > 0) {
      throw new ConflictException({
        code: 'QA_RUN_OPEN_DEFECTS',
        message: `${openDefects} item${openDefects === 1 ? ' is' : 's are'} failed or blocked. Sign off once QA has verified the fix${openDefects === 1 ? '' : 'es'}.`,
        openDefects,
      });
    }
    if (dto.verdict === 'APPROVED') {
      const notPassed = items.filter((item) => item.status !== 'passed').length;
      if (notPassed > 0) {
        throw new ConflictException(
          `${notPassed} item(s) are not yet passed; an APPROVED sign-off requires every item to be passed.`,
        );
      }
      return;
    }
    if (dto.verdict === 'CONDITIONAL') {
      const stillInProgress = items.some((item) => item.status === 'pending');
      if (stillInProgress) {
        throw new ConflictException(
          'A CONDITIONAL sign-off requires no item to remain pending.',
        );
      }
      if (!dto.conditions || dto.conditions.trim().length === 0) {
        throw new BadRequestException(
          'conditions is required for a CONDITIONAL verdict.',
        );
      }
    }
  }

  private async assembleRun(view: RunView): Promise<ProjectQaRun> {
    const { project, run, items, signoff, coverage, role, readings } = view;

    const sourceIds = items
      .map((item) => item.source_item_id)
      .filter((id): id is string => id !== null);
    const runIsOpen = run.status === 'open';
    const [
      priorSummaries,
      progressBySource,
      automationByRepository,
      changed,
      attachmentCounts,
      iterationRef,
      testCaseCopies,
      liveTestCategories,
    ] = await Promise.all([
      this.runs.findPriorItemSummaries(
        items
          .map((item) => item.prior_run_item_id)
          .filter((id): id is string => id !== null),
      ),
      this.requirements.listItemsByIds(sourceIds),
      this.automationFor(coverage),
      this.requirements.requirementsChangedSince(
        run.iteration_id,
        signoff?.signed_at ?? run.created_at,
      ),
      this.attachments.countsByItem(run.id),
      this.iterations.findRef(run.iteration_id),
      this.testCases.listForRun(run.id),
      runIsOpen
        ? this.requirementsService.testCategoriesFor(sourceIds)
        : Promise.resolve(null),
    ]);
    const copiesByItem = new Map<string, QaRunTestCaseRow[]>();
    for (const copy of testCaseCopies) {
      const list = copiesByItem.get(copy.run_item_id) ?? [];
      list.push(copy);
      copiesByItem.set(copy.run_item_id, list);
    }

    const repositories = buildHeadStatuses(
      project.repositories,
      readings,
      coverage,
    );
    const writable =
      iterationRef === null || isIterationWritable(iterationRef.status);
    const open = run.status === 'open' && writable;
    const mayVerify = open && canSetVerification(role);
    const authors = testCaseAuthorsOf(this.capabilityOptions);
    const mayAccept =
      run.status === 'signed_off' &&
      writable &&
      signoff !== null &&
      signoff.verdict !== 'REJECTED' &&
      canAcceptRunItems(role);
    const merged = this.mergeAutomation(automationByRepository);

    const runItems: ProjectQaRunItem[] = items.map((row) => {
      const previous: QaRunItemPrevious | null = row.prior_run_item_id
        ? (priorSummaries.get(row.prior_run_item_id) ?? null)
        : null;
      const progress: QaProgress | null = row.source_item_id
        ? (progressBySource.get(row.source_item_id)?.progress ?? null)
        : null;
      return {
        ...toRunItem(
          row,
          previous,
          mayVerify,
          this.automatedFor(row, automationByRepository),
        ),
        sourceItemId: row.source_item_id,
        requirementId: row.requirement_id,
        requirementName: row.requirement_name,
        requirementKind: row.requirement_kind,
        acceptanceCriteria: row.acceptance_criteria,
        progress,
        attachmentCount: attachmentCounts.get(row.id) ?? 0,
        testCategories: groupRunTestCases(
          copiesByItem.get(row.id) ?? [],
          liveTestCategories && row.source_item_id
            ? (liveTestCategories.get(row.source_item_id) ?? [])
            : null,
        ),
        poAcceptance: {
          status: row.po_status ?? 'pending',
          acceptedBy: row.po_by
            ? { id: row.po_by, login: row.po_by_login ?? '' }
            : null,
          acceptedAt: row.po_at ?? null,
        },
      };
    });

    return {
      ...this.toListItem(run, project.name, items, signoff, iterationRef),
      repositories,
      stale: repositories.some((repository) => repository.moved),
      requirementsChanged: changed,
      items: runItems,
      permissions: {
        canSetVerification: mayVerify,
        canSignOff: open && canSignOff(role),
        canReopen: run.status !== 'open' && writable && canReopenRun(role),
        canDispatch: open && canDispatchAutomation(role),
        canManageTestCases: open && canManageTestCases(role, authors),
        canRecordTestCases: open && canRecordTestCaseResults(role, authors),
        canAccept: mayAccept,
      },
      attachments: {
        enabled: this.attachments.isEnabled(),
        canAdd: open && canAddEvidence(role),
      },
      automation: merged,
      automationByRepository,
    };
  }

  private withAttachmentRefs(
    run: ProjectQaRun,
    refs: ReadonlyMap<string, QaRunItemAttachmentRef[]>,
  ): ProjectQaRun {
    return {
      ...run,
      items: run.items.map((item) => ({
        ...item,
        attachments: refs.get(item.id) ?? [],
      })),
    };
  }

  private async automationFor(
    coverage: QaRunRepositoryRow[],
  ): Promise<ProjectQaRun['automationByRepository']> {
    return Promise.all(
      coverage.map(async (row) => ({
        projectId: row.project_id,
        repoFullName: row.repo_full_name,
        automation: await this.automation.forRun(
          row.project_id,
          row.repo_full_name,
          QA_PROJECT_RUN_BRANCH,
          row.head_sha,
        ),
      })),
    );
  }

  private mergeAutomation(
    byRepository: ProjectQaRun['automationByRepository'],
  ): QaRunAutomation {
    return {
      verify:
        byRepository.find((entry) => entry.automation.verify)?.automation
          .verify ?? null,
      quality:
        byRepository.find((entry) => entry.automation.quality)?.automation
          .quality ?? null,
    };
  }

  private automatedFor(
    row: QaRunItemRow,
    byRepository: ProjectQaRun['automationByRepository'],
  ): QaAutomatedResult | null {
    const results = byRepository
      .map((entry) =>
        matchAutomatedResult(
          {
            verificationType: row.verification_type,
            testIdentifier: row.test_identifier,
          },
          entry.automation,
        ),
      )
      .filter((result): result is QaAutomatedResult => result !== null);
    return (
      results.find((result) => result.status !== 'not_run') ??
      results[0] ??
      null
    );
  }

  private toListItem(
    run: QaProjectRunRow,
    projectName: string,
    items: QaRunItemRow[],
    signoff: QaRunSignoffRow | null,
    iteration: ProjectIterationRef | null,
  ): ProjectQaRunListItem {
    return {
      id: run.id,
      scope: 'project',
      deliveryProjectId: run.delivery_project_id,
      iteration,
      deliveryProjectName: projectName || run.checklist_name,
      branch: run.branch,
      status: run.status,
      createdBy: { id: run.created_by, login: run.created_by_login },
      createdAt: run.created_at,
      updatedAt: run.updated_at,
      summary: computeSummary(items),
      signoff: signoff ? toSignoff(signoff) : null,
    };
  }

  private async recordAudit(
    eventCode: string,
    project: QaProjectContext,
    actorUserId: string,
    run: QaProjectRunRow,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.auditEventsService.recordBestEffort({
      workspaceId: project.groupId,
      projectId: await this.projectContext.anchorProjectId(project),
      actorUserId,
      eventCode,
      message: `QA run for Project "${project.name}": ${eventCode.split('.').pop()}`,
      metadata: {
        runId: run.id,
        deliveryProjectId: project.deliveryProjectId,
        branch: QA_BRANCH,
        ...metadata,
      },
    });
  }

  private async notifyOnStatusChange(
    project: QaProjectContext,
    updated: QaRunItemRow,
    fromStatus: QaRunItemRow['status'],
    actorId: string,
  ): Promise<void> {
    const notice = QA_REFUSAL_NOTICES[updated.status];
    if (!notice || fromStatus === updated.status) {
      return;
    }
    const [anchor, teamIds] = await Promise.all([
      this.projectContext.anchorProjectId(project),
      this.access.listWorkspaceLeadAndDeveloperIds(
        project.groupId,
        project.deliveryProjectId,
      ),
    ]);
    const ownerId = anchor
      ? await this.access.findProjectOwnerId(anchor)
      : null;
    const parts = [
      updated.defect_severity ? `Severity: ${updated.defect_severity}.` : null,
      updated.notes
        ? this.truncate(updated.notes, NOTIFICATION_BODY_TRUNCATE_LENGTH)
        : null,
    ].filter((part): part is string => Boolean(part));
    const owners = await this.access.filterProjectRecipients(
      project.groupId,
      project.deliveryProjectId,
      [ownerId],
    );
    await this.notifyMany(
      this.dedupeExcludingActor([...owners, ...teamIds], actorId),
      anchor,
      notice.eventCode,
      `QA ${notice.verb} "${updated.title}" in ${project.name}`,
      parts.length > 0 ? parts.join(' ') : 'No additional notes.',
    );
  }

  private async notifySignoff(
    project: QaProjectContext,
    run: QaProjectRunRow,
    signoff: QaRunSignoffRow,
    actorId: string,
  ): Promise<void> {
    const [anchor, leadIds] = await Promise.all([
      this.projectContext.anchorProjectId(project),
      signoff.verdict === 'REJECTED'
        ? this.access.listWorkspaceLeadAndDeveloperIds(
            project.groupId,
            project.deliveryProjectId,
          )
        : this.access.listWorkspaceLeadIds(project.groupId),
    ]);
    const ownerId = anchor
      ? await this.access.findProjectOwnerId(anchor)
      : null;
    const participants = await this.access.filterProjectRecipients(
      project.groupId,
      project.deliveryProjectId,
      [run.created_by, ownerId],
    );
    await this.notifyMany(
      this.dedupeExcludingActor([...participants, ...leadIds], actorId),
      anchor,
      signoff.verdict === 'REJECTED' ? 'qa.run.rejected' : 'qa.run.signed_off',
      `QA run signed off (${signoff.verdict}) for ${project.name}`,
      signoff.summary
        ? this.truncate(signoff.summary, SIGNOFF_SUMMARY_TRUNCATE_LENGTH)
        : `Verdict: ${signoff.verdict}.`,
    );
  }

  private async notifyPoRejection(
    project: QaProjectContext,
    run: QaProjectRunRow,
    signoff: QaRunSignoffRow,
    item: QaRunItemRow,
    notes: string,
    actorId: string,
  ): Promise<void> {
    const [anchor, qaIds, teamIds] = await Promise.all([
      this.projectContext.anchorProjectId(project),
      this.access.listWorkspaceQaIds(
        project.groupId,
        project.deliveryProjectId,
      ),
      this.access.listWorkspaceLeadAndDeveloperIds(
        project.groupId,
        project.deliveryProjectId,
      ),
    ]);
    const ownerId = anchor
      ? await this.access.findProjectOwnerId(anchor)
      : null;
    const participants = await this.access.filterProjectRecipients(
      project.groupId,
      project.deliveryProjectId,
      [run.created_by, signoff.signed_by, ownerId],
    );
    await this.notifyMany(
      this.dedupeExcludingActor(
        [...participants, ...qaIds, ...teamIds],
        actorId,
      ),
      anchor,
      QA_RUN_EVENTS.poRejected,
      `Product owner rejected "${item.title}" in ${project.name}`,
      this.truncate(notes, NOTIFICATION_BODY_TRUNCATE_LENGTH),
    );
  }
  private dedupeExcludingActor(
    ids: Array<string | null | undefined>,
    excludeUserId: string,
  ): string[] {
    const set = new Set<string>();
    for (const id of ids) {
      if (id && id !== excludeUserId) {
        set.add(id);
      }
    }
    return [...set];
  }

  private truncate(value: string, max: number): string {
    return value.length > max ? `${value.slice(0, max)}…` : value;
  }

  private async notifyMany(
    userIds: string[],
    projectId: string | null,
    eventCode: string,
    title: string,
    body: string,
  ): Promise<void> {
    const notifications = this.notificationEventsService;
    if (!notifications || !projectId || userIds.length === 0) {
      return;
    }
    await Promise.all(
      userIds.map((userId) =>
        notifications.record({ userId, projectId, eventCode, title, body }),
      ),
    );
  }
}
