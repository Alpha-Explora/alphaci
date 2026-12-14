import { Injectable } from '@nestjs/common';

import { parseDeliveryEntries } from '../../domain/project-delivery.rules';
import {
  nextIterationVersion,
  versionLabel,
  type RevisionType,
} from '../../domain/iteration-version.rules';
import {
  canStartNextIteration,
  isIterationWritable,
} from '../../domain/project-iteration.rules';
import {
  ITERATION_UNIQUE_VIOLATION,
  ProjectIterationsRepository,
  type ProjectIterationRow,
} from '../../infrastructure/project-iterations.repository';
import type {
  DeliveredRepository,
  ProjectIteration,
  ProjectIterationCurrentBase,
  ProjectIterationList,
  ProjectIterationRef,
} from './project-iterations.contracts';
import {
  iterationActive,
  iterationDelivered,
  iterationNotFound,
} from './project-iterations.errors';
import { QaAccessService } from './qa-access.service';
import { QaProjectContextService } from './qa-project-context.service';

type HasIteration = { iteration_id: string | null };

@Injectable()
export class ProjectIterationsService {
  constructor(
    private readonly iterations: ProjectIterationsRepository,
    private readonly access: QaAccessService,
    private readonly projectContext: QaProjectContextService,
  ) {}

  async ensureActiveIteration(
    deliveryProjectId: string,
  ): Promise<ProjectIterationRow> {
    const existing = await this.iterations.findCurrent(deliveryProjectId);
    if (existing) {
      return existing;
    }
    await this.iterations.insertFirstIfNone([deliveryProjectId]);
    const created = await this.iterations.findCurrent(deliveryProjectId);
    if (!created) {
      throw new Error(
        `Could not create Iteration 1 for Project ${deliveryProjectId}`,
      );
    }
    return created;
  }

  async ensureForProjects(
    deliveryProjectIds: readonly string[],
  ): Promise<Map<string, ProjectIterationRow>> {
    const found =
      await this.iterations.findCurrentByDeliveryProjects(deliveryProjectIds);
    const missing = deliveryProjectIds.filter((id) => !found.has(id));
    if (missing.length === 0) {
      return found;
    }
    await this.iterations.insertFirstIfNone(missing);
    return this.iterations.findCurrentByDeliveryProjects(deliveryProjectIds);
  }

  findCurrentForProjects(
    deliveryProjectIds: readonly string[],
  ): Promise<Map<string, ProjectIterationRow>> {
    return this.iterations.findCurrentByDeliveryProjects(deliveryProjectIds);
  }

  async findRef(iterationId: string): Promise<ProjectIterationRef | null> {
    const row = await this.iterations.findById(iterationId);
    return row ? this.toRef(row) : null;
  }

  toRef(
    row: Pick<ProjectIterationRow, 'id' | 'number' | 'status'> &
      Partial<
        Pick<
          ProjectIterationRow,
          'version_major' | 'version_minor' | 'version_patch'
        >
      >,
  ): ProjectIterationRef {
    return {
      id: row.id,
      number: row.number,
      status: row.status,
      versionLabel: this.versionOf(row).label,
    };
  }

  versionOf(
    row: Pick<ProjectIterationRow, 'number'> &
      Partial<
        Pick<
          ProjectIterationRow,
          'version_major' | 'version_minor' | 'version_patch'
        >
      >,
  ): { major: number; minor: number; patch: number; label: string } {
    const version = {
      major: row.version_major ?? 1,
      minor: row.version_minor ?? row.number - 1,
      patch: row.version_patch ?? 0,
    };
    return { ...version, label: versionLabel(version) };
  }

  assertWritable(
    iteration: Pick<ProjectIterationRow, 'number' | 'status'>,
  ): void {
    if (!isIterationWritable(iteration.status)) {
      throw iterationDelivered(iteration.number);
    }
  }

  async assertRowWritable(row: HasIteration): Promise<void> {
    if (row.iteration_id === null) {
      return;
    }
    const iteration = await this.iterations.findById(row.iteration_id);
    if (!iteration) {
      throw iterationNotFound();
    }
    this.assertWritable(iteration);
  }

  async listForProject(
    deliveryProjectId: string,
    userId: string,
  ): Promise<ProjectIterationList> {
    await this.projectContext.requireProject(deliveryProjectId, userId);
    await this.ensureActiveIteration(deliveryProjectId);
    const rows = await this.iterations.list(deliveryProjectId);
    return { iterations: rows.map((row) => this.toIteration(row)) };
  }

  async currentForProject(
    deliveryProjectId: string,
    userId: string,
  ): Promise<ProjectIterationCurrentBase> {
    await this.projectContext.requireProject(deliveryProjectId, userId);
    const iteration = await this.ensureActiveIteration(deliveryProjectId);
    return this.describeCurrent(iteration, userId);
  }

  async describeCurrent(
    iteration: ProjectIterationRow,
    userId: string,
  ): Promise<ProjectIterationCurrentBase> {
    return {
      iteration: this.toIteration(iteration),
      canStartNext: canStartNextIteration({
        mayManage: await this.access.canManage(userId),
        hasActiveIteration: iteration.status === 'active',
      }),
      deliveredRepositories: this.toDeliveredRepositories(iteration),
    };
  }

  toIteration(row: ProjectIterationRow): ProjectIteration {
    return {
      ...this.toRef(row),
      deliveryProjectId: row.delivery_project_id,
      goal: row.goal,
      version: this.versionOf(row),
      revisionType: row.revision_type ?? (row.number === 1 ? 'major' : 'minor'),
      startedAt: toIso(row.started_at),
      startedBy: row.started_by_login
        ? { id: row.started_by, login: row.started_by_login }
        : null,
      deliveredAt: row.delivered_at ? toIso(row.delivered_at) : null,
      deliveredBy: row.delivered_by_login
        ? { id: row.delivered_by, login: row.delivered_by_login }
        : null,
      signoffRunId: row.signoff_run_id,
    };
  }

  toDeliveredRepositories(row: ProjectIterationRow): DeliveredRepository[] {
    return parseDeliveryEntries(row.delivery_json);
  }

  recordRepositoryDelivery(
    iterationId: string,
    entry: DeliveredRepository,
  ): Promise<ProjectIterationRow | null> {
    return this.iterations.recordRepositoryDelivery(iterationId, entry);
  }

  markDelivered(
    iterationId: string,
    input: {
      deliveredBy: string;
      deliveredByLogin: string;
      signoffRunId: string;
      repositories: DeliveredRepository[];
    },
  ): Promise<ProjectIterationRow | null> {
    return this.iterations.markDelivered(iterationId, {
      deliveredBy: input.deliveredBy,
      deliveredByLogin: input.deliveredByLogin,
      signoffRunId: input.signoffRunId,
      deliveryJson: { repositories: input.repositories },
    });
  }

  findRow(iterationId: string): Promise<ProjectIterationRow | null> {
    return this.iterations.findById(iterationId);
  }

  async startNext(input: {
    source: ProjectIterationRow;
    startedBy: string;
    startedByLogin: string;
    goal: string | null;
    revisionType: RevisionType;
  }): Promise<ProjectIterationRow> {
    try {
      const base = this.versionOf(input.source);
      const version = nextIterationVersion(base, input.revisionType);
      return await this.iterations.startNext({
        deliveryProjectId: input.source.delivery_project_id,
        startedBy: input.startedBy,
        startedByLogin: input.startedByLogin,
        goal: input.goal,
        version,
        revisionType: input.revisionType,
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: unknown }).code === ITERATION_UNIQUE_VIOLATION
      ) {
        const winner = await this.iterations.findCurrent(
          input.source.delivery_project_id,
        );
        throw iterationActive(winner?.number ?? input.source.number + 1);
      }
      throw error;
    }
  }
}

function toIso(value: string | Date): string {
  return new Date(value).toISOString();
}
