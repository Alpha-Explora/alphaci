import { createHash } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';

import type {
  VisualApprovalInput,
  VisualImageQuery,
  VisualRegressionPort,
  VisualRunFacts,
  VisualSnapshotFacts,
} from '#kernel/ports/visual-regression.port';
import type {
  VisualResultFileFieldsDto,
  VisualSummaryBodyDto,
} from '../api/dto/visual.dto';
import {
  VisualRegressionRepository,
  type VisualBaselineMetaRow,
} from '../infrastructure/visual-regression.repository';
import {
  VISUAL_INHERIT_FROM_BRANCH,
  VISUAL_MAX_PNG_BYTES,
  VISUAL_MAX_SNAPSHOTS_PER_RUN,
  baselineBranchesFor,
  hasPngSignature,
} from './visual-regression.rules';
import { badRequest, conflict, notFound } from '#kernel/http/coded-errors';

export interface VisualBaselineListing {
  name: string;
  sha256: string;
  url: string;
  inheritedFrom?: 'uat';
}

export interface UploadedVisualFile {
  buffer: Buffer;
  size: number;
}

@Injectable()
export class VisualRegressionService implements VisualRegressionPort {
  constructor(private readonly repository: VisualRegressionRepository) {}

  async listBaselinesForPipeline(
    repoFullName: string,
    branch: string,
  ): Promise<{ baselines: VisualBaselineListing[] }> {
    const metas = await this.repository.listBaselineMeta(
      repoFullName,
      baselineBranchesFor(branch),
    );
    const resolved = this.resolveBaselines(branch, metas);

    return {
      baselines: [...resolved.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([name, meta]) => ({
          name,
          sha256: meta.sha256,
          url: `/api/v1/ci/visual-baselines/file?repoFullName=${encodeURIComponent(repoFullName)}&branch=${encodeURIComponent(branch)}&name=${encodeURIComponent(name)}`,
          ...(meta.branch !== branch &&
            meta.branch === VISUAL_INHERIT_FROM_BRANCH && {
              inheritedFrom: VISUAL_INHERIT_FROM_BRANCH,
            }),
        })),
    };
  }

  async readBaselineForPipeline(
    repoFullName: string,
    branch: string,
    name: string,
  ): Promise<Buffer> {
    for (const candidate of baselineBranchesFor(branch)) {
      const png = await this.repository.getBaselinePng(
        repoFullName,
        candidate,
        name,
      );
      if (png) return png;
    }
    throw new NotFoundException('No baseline exists for that snapshot name.');
  }

  async ingestSummary(
    repoFullName: string,
    body: VisualSummaryBodyDto,
  ): Promise<{ received: true }> {
    const names = new Set<string>();
    for (const snapshot of body.snapshots) {
      if (names.has(snapshot.name)) {
        throw badRequest(
          'VISUAL_DUPLICATE_SNAPSHOT',
          `Snapshot "${snapshot.name}" appears more than once.`,
        );
      }
      names.add(snapshot.name);
    }

    const key = {
      repoFullName,
      branch: body.branch,
      runId: body.runId,
      browser: body.browser,
    };
    await this.repository.replaceSnapshots(
      key,
      body.commitSha,
      body.runAttempt,
      body.snapshots.map(({ name, status }) => ({ name, status })),
    );
    await this.repository.pruneRuns(repoFullName, body.branch);

    return { received: true };
  }

  async ingestFile(
    repoFullName: string,
    fields: VisualResultFileFieldsDto,
    file: UploadedVisualFile | undefined,
  ): Promise<{ received: true; sha256: string }> {
    if (!file?.buffer || file.size === 0) {
      throw badRequest(
        'VISUAL_FILE_REQUIRED',
        'A PNG must be uploaded in the "file" field.',
      );
    }
    if (file.size > VISUAL_MAX_PNG_BYTES) {
      throw new PayloadTooLargeException(
        `Screenshots are limited to ${String(VISUAL_MAX_PNG_BYTES / (1024 * 1024))} MB.`,
      );
    }
    if (!hasPngSignature(file.buffer)) {
      throw badRequest(
        'VISUAL_NOT_PNG',
        'The uploaded file is not a PNG image.',
      );
    }

    const key = {
      repoFullName,
      branch: fields.branch,
      runId: Number(fields.runId),
      browser: fields.browser,
    };

    const known = await this.repository.countRunNames(key, fields.name);
    if (!known.present && known.total >= VISUAL_MAX_SNAPSHOTS_PER_RUN) {
      throw badRequest(
        'VISUAL_TOO_MANY_SNAPSHOTS',
        `A run accepts at most ${String(VISUAL_MAX_SNAPSHOTS_PER_RUN)} snapshots per browser.`,
      );
    }

    const sha256 = createHash('sha256').update(file.buffer).digest('hex');
    await this.repository.upsertImage({
      ...key,
      commitSha: fields.commitSha,
      name: fields.name,
      kind: fields.kind,
      png: file.buffer,
      sha256,
    });
    await this.repository.pruneRuns(repoFullName, fields.branch);

    return { received: true, sha256 };
  }

  async getRun(
    repoFullName: string,
    branch: string,
    runId?: number,
  ): Promise<VisualRunFacts | null> {
    const header = await this.repository.findRunHeader(
      repoFullName,
      branch,
      runId,
    );
    if (!header) return null;

    const [rows, baselineMetas] = await Promise.all([
      this.repository.listRunSnapshots({
        repoFullName,
        branch,
        runId: header.runId,
        browser: header.browser,
      }),
      this.repository.listBaselineMeta(
        repoFullName,
        baselineBranchesFor(branch),
      ),
    ]);
    const baselines = this.resolveBaselines(branch, baselineMetas);

    const snapshots: VisualSnapshotFacts[] = rows.map((row) => {
      const baseline = baselines.get(row.name) ?? null;
      const inherited = baseline !== null && baseline.branch !== branch;
      return {
        name: row.name,
        status: row.status,
        baseline: baseline
          ? {
              sha256: baseline.sha256,
              approvedByLogin: baseline.approvedByLogin,
              approvedAt: baseline.approvedAt,
              inheritedFrom: inherited ? VISUAL_INHERIT_FROM_BRANCH : null,
            }
          : null,
        hasActual: row.hasActual,
        hasDiff: row.hasDiff,
        approved:
          baseline !== null &&
          !inherited &&
          row.actualSha256 !== null &&
          baseline.sha256 === row.actualSha256,
      };
    });

    return {
      branch,
      runId: header.runId,
      commitSha: header.commitSha,
      reportedAt: header.reportedAt,
      browser: header.browser,
      snapshots,
    };
  }

  async readImage(query: VisualImageQuery): Promise<Buffer | null> {
    if (query.kind === 'baseline') {
      for (const candidate of baselineBranchesFor(query.branch)) {
        const png = await this.repository.getBaselinePng(
          query.repoFullName,
          candidate,
          query.name,
        );
        if (png) return png;
      }
      return null;
    }

    if (query.runId === undefined) return null;
    const header = await this.repository.findRunHeader(
      query.repoFullName,
      query.branch,
      query.runId,
    );
    if (!header) return null;

    return this.repository.getRunImagePng(
      {
        repoFullName: query.repoFullName,
        branch: query.branch,
        runId: header.runId,
        browser: header.browser,
      },
      query.name,
      query.kind,
    );
  }

  async approve(input: VisualApprovalInput): Promise<string[]> {
    const names = [...new Set(input.names)];
    const header = await this.repository.findRunHeader(
      input.repoFullName,
      input.branch,
      input.runId,
    );
    if (!header) {
      throw notFound(
        'VISUAL_RUN_NOT_FOUND',
        'That visual run is not available (it may have aged out).',
      );
    }

    const latest = await this.repository.findRunHeader(
      input.repoFullName,
      input.branch,
    );
    if (latest && latest.runId !== header.runId) {
      throw conflict(
        'VISUAL_RUN_SUPERSEDED',
        'A newer visual run exists for this branch; approve that one.',
        { latestRunId: latest.runId },
      );
    }

    const key = {
      repoFullName: input.repoFullName,
      branch: input.branch,
      runId: header.runId,
      browser: header.browser,
    };
    const rows = new Map(
      (await this.repository.listRunSnapshots(key)).map((row) => [
        row.name,
        row,
      ]),
    );
    const notApprovable = names.filter((name) => {
      const row = rows.get(name);
      return !row || row.status === 'passed' || !row.hasActual;
    });
    if (notApprovable.length > 0) {
      throw this.notApprovable(notApprovable);
    }

    const approved = await this.repository.promoteActualsToBaselines({
      ...key,
      names,
      approvedByUserId: input.approvedByUserId,
      approvedByLogin: input.approvedByLogin,
    });
    if (approved.length !== names.length) {
      const done = new Set(approved);
      throw this.notApprovable(names.filter((name) => !done.has(name)));
    }

    return names;
  }

  private resolveBaselines(
    branch: string,
    metas: VisualBaselineMetaRow[],
  ): Map<string, VisualBaselineMetaRow> {
    const resolved = new Map<string, VisualBaselineMetaRow>();
    for (const meta of metas) {
      const current = resolved.get(meta.name);
      if (!current || meta.branch === branch) {
        resolved.set(meta.name, meta);
      }
    }
    return resolved;
  }

  private notApprovable(names: string[]): ConflictException {
    return conflict(
      'VISUAL_NOT_APPROVABLE',
      'Only changed or new snapshots that have a captured image can be approved.',
      { names },
    );
  }
}
