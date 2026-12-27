import type {
  GitHubPullRequestDetail,
  GitHubPullRequestSummary,
  ProjectPullRequestReview,
  ProjectPullRequestReviewInput,
} from '@alphaci/api-contracts';
import { Inject, Injectable } from '@nestjs/common';

import { NotificationEventPublisher } from '#kernel/events/platform-event-publisher.js';
import { badRequest, conflict, forbidden } from '#kernel/http/coded-errors';
import {
  GITHUB_PROJECT_PORT,
  type GithubPullRequestsPort,
} from '#kernel/ports/github.port';
import {
  PROJECT_DEV_LEADS,
  type ProjectDevLead,
  type ProjectDevLeadPort,
} from '#kernel/ports/project-dev-lead.port';
import { OVERRIDE_REASON_MIN_LENGTH } from '#kernel/rules/special-access.rules';
import {
  latestVerdict,
  reviewState,
  sameLogin,
  waitsForDevLead,
} from '../../domain/dev-lead-review.rules';
import { ProjectsRepository } from '../../infrastructure/projects.repository';

const REVIEW_REQUESTED = 'pull_request.review_requested';
const APPROVED = 'pull_request.approved';
const CHANGES_REQUESTED = 'pull_request.changes_requested';
const NOTE_MAX = 300;

export interface ReviewSubject {
  projectId: string;
  userId: string;
  token: string;
  repoFullName: string;
  pullRequest: GitHubPullRequestDetail;
}

export interface MergeClearance {
  overrideReason: string | null;
}

@Injectable()
export class DevLeadReviewService {
  constructor(
    @Inject(PROJECT_DEV_LEADS)
    private readonly devLeads: ProjectDevLeadPort,
    @Inject(GITHUB_PROJECT_PORT)
    private readonly github: Pick<
      GithubPullRequestsPort,
      'listPullRequestReviews' | 'submitPullRequestReview'
    >,
    private readonly projects: ProjectsRepository,
    @Inject(NotificationEventPublisher)
    private readonly notifications: Pick<NotificationEventPublisher, 'record'>,
  ) {}

  async describe(
    subject: ReviewSubject,
  ): Promise<ProjectPullRequestReview | null> {
    const devLead = await this.devLeadFor(subject);
    if (!devLead) return null;
    const { pullRequest, userId } = subject;
    const verdict = latestVerdict(
      await this.github.listPullRequestReviews(
        subject.token,
        subject.repoFullName,
        pullRequest.number,
      ),
      devLead.login,
    );
    const state = reviewState(verdict, pullRequest.headSha);
    const viewerIsDevLead = devLead.userId === userId;
    const canMerge = viewerIsDevLead || state === 'approved';
    return {
      devLead: { login: devLead.login, name: devLead.name },
      state,
      note: verdict?.body ?? null,
      viewerIsDevLead,
      canReview:
        viewerIsDevLead && !sameLogin(pullRequest.author, devLead.login),
      canMerge,
      canOverride:
        !canMerge && (await this.projects.findAppRole(userId)) === 'admin',
    };
  }

  async clearForMerge(
    subject: ReviewSubject,
    overrideReason: string | undefined,
  ): Promise<MergeClearance | null> {
    const review = await this.describe(subject);
    if (!review) return null;
    if (review.canMerge) return { overrideReason: null };
    if (review.canOverride && overrideReason !== undefined) {
      const reason = overrideReason.trim();
      if (reason.length < OVERRIDE_REASON_MIN_LENGTH) {
        throw badRequest(
          'OVERRIDE_REASON_REQUIRED',
          `Explain why in at least ${String(OVERRIDE_REASON_MIN_LENGTH)} characters.`,
        );
      }
      return { overrideReason: reason };
    }
    const devLead =
      review.devLead.name ?? review.devLead.login ?? 'The dev lead';
    throw conflict(
      'DEV_LEAD_APPROVAL_REQUIRED',
      `${devLead} has to approve this pull request before it can merge.`,
    );
  }

  async submit(
    subject: ReviewSubject,
    input: ProjectPullRequestReviewInput,
  ): Promise<ProjectPullRequestReview> {
    const { pullRequest } = subject;
    const devLead = await this.devLeadFor(subject);
    if (devLead?.userId !== subject.userId) {
      throw forbidden(
        'DEV_LEAD_ONLY',
        "Only this Project's dev lead reviews pull requests into dev and uat.",
      );
    }
    const note = input.note?.trim() ?? '';
    this.assertReviewable(pullRequest, devLead, input, note);
    const result = await this.github.submitPullRequestReview(
      subject.token,
      subject.repoFullName,
      pullRequest.number,
      {
        approve: input.decision === 'approve',
        commitSha: pullRequest.headSha,
        note,
      },
    );
    if (!result.submitted) {
      throw conflict('REVIEW_REFUSED_BY_GITHUB', result.message);
    }
    await this.tellAuthor(subject, devLead, input.decision, note);
    return {
      devLead: { login: devLead.login, name: devLead.name },
      state: input.decision === 'approve' ? 'approved' : 'changes_requested',
      note: note || null,
      viewerIsDevLead: true,
      canReview: true,
      canMerge: true,
      canOverride: false,
    };
  }

  async requestReview(subject: {
    projectId: string;
    userId: string;
    pullRequest: GitHubPullRequestSummary;
  }): Promise<void> {
    const { projectId, userId, pullRequest } = subject;
    if (pullRequest.draft) return;
    const devLead = await this.devLeadFor(subject);
    if (!devLead || devLead.userId === userId) return;
    await this.notifications.record({
      userId: devLead.userId,
      projectId,
      workspaceId: devLead.groupId,
      eventCode: REVIEW_REQUESTED,
      title: `Review requested: #${String(pullRequest.number)} ${pullRequest.title}`,
      body: `${pullRequest.headRef} into ${pullRequest.baseRef} in ${devLead.projectName}.`,
    });
  }

  private async devLeadFor(subject: {
    projectId: string;
    pullRequest: Pick<GitHubPullRequestSummary, 'baseRef' | 'state'>;
  }): Promise<ProjectDevLead | null> {
    const { baseRef, state } = subject.pullRequest;
    if (state !== 'open' || !waitsForDevLead(baseRef)) return null;
    return this.devLeads.findForRepository(subject.projectId);
  }

  private assertReviewable(
    pullRequest: GitHubPullRequestDetail,
    devLead: ProjectDevLead,
    input: ProjectPullRequestReviewInput,
    note: string,
  ): void {
    if (sameLogin(pullRequest.author, devLead.login)) {
      throw conflict(
        'OWN_PULL_REQUEST',
        'GitHub does not let you review your own pull request. You can merge it yourself.',
      );
    }
    if (pullRequest.headSha !== input.headSha) {
      throw conflict(
        'PULL_REQUEST_MOVED',
        'New commits arrived while you were reading. Look at them, then review again.',
      );
    }
    if (input.decision === 'request_changes' && !note) {
      throw badRequest(
        'REVIEW_NOTE_REQUIRED',
        'Say what has to change before you send it back.',
      );
    }
  }

  private async tellAuthor(
    subject: ReviewSubject,
    devLead: ProjectDevLead,
    decision: ProjectPullRequestReviewInput['decision'],
    note: string,
  ): Promise<void> {
    const { author, number, title } = subject.pullRequest;
    const authorId = author
      ? await this.projects.findUserIdByLogin(author)
      : null;
    if (!authorId || authorId === devLead.userId) return;
    const approved = decision === 'approve';
    const label = `#${String(number)} ${title}`;
    await this.notifications.record({
      userId: authorId,
      projectId: subject.projectId,
      workspaceId: devLead.groupId,
      eventCode: approved ? APPROVED : CHANGES_REQUESTED,
      title: approved ? `Approved: ${label}` : `Changes requested: ${label}`,
      body: note.slice(0, NOTE_MAX) || 'You can merge it now.',
    });
  }
}
