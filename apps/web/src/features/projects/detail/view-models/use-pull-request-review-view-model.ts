'use client';

import { useCallback, useEffect, useState } from 'react';

import {
  getProjectPullRequestDetail,
  mergeProjectPullRequest,
  reviewProjectPullRequest,
  type PullRequestCheck,
  type PullRequestDetail,
  type PullRequestDetailResponse,
  type PullRequestReviewInput,
} from '../data/project-workspace-api';

import { apiErrorReason } from '../model/api-error-reason';
import { workspacePermissionErrorMessage } from '../model/workspace-permission-errors';
import type { ProjectStatus } from '../../model/projects-types';
export type { PullRequestCheck, PullRequestDetail, PullRequestDetailResponse };

export type MergeMethod = 'merge' | 'squash' | 'rebase';

export interface PullRequestReviewViewModel {
  status: ProjectStatus;
  detail: PullRequestDetailResponse | null;
  error: string | null;
  merging: boolean;
  mergeMessage: string | null;
  mergeFailed: boolean;
  mergeMethod: MergeMethod;
  setMergeMethod: (method: MergeMethod) => void;
  merge: (overrideReason?: string) => Promise<void>;
  reviewing: boolean;
  reviewError: string | null;
  review: (
    decision: PullRequestReviewInput['decision'],
    note: string,
  ) => Promise<boolean>;
  reload: () => void;
}

export function usePullRequestReviewViewModel(options: {
  projectId: string;
  pullNumber: number;
  enabled: boolean;
  onMerged?: (pullNumber: number) => void;
}): PullRequestReviewViewModel {
  const { projectId, pullNumber, enabled, onMerged } = options;

  const [status, setStatus] = useState<ProjectStatus>('loading');
  const [detail, setDetail] = useState<PullRequestDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [merging, setMerging] = useState(false);
  const [mergeMessage, setMergeMessage] = useState<string | null>(null);
  const [mergeFailed, setMergeFailed] = useState(false);
  const [mergeMethod, setMergeMethod] = useState<MergeMethod>('merge');

  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const load = useCallback(() => {
    return getProjectPullRequestDetail(projectId, pullNumber)
      .then((result) => {
        setDetail(result);
        setError(null);
        setStatus('ready');
      })
      .catch((cause: unknown) => {
        setError(apiErrorReason(cause, 'This pull request could not be read.'));
        setStatus('error');
      });
  }, [projectId, pullNumber]);

  useEffect(() => {
    if (!enabled) return;
    void load();
  }, [enabled, load]);

  const reload = useCallback(() => {
    setStatus('loading');
    void load();
  }, [load]);

  const headSha = detail?.pullRequest.headSha;
  const review = useCallback(
    async (decision: PullRequestReviewInput['decision'], note: string) => {
      if (!headSha) return false;
      setReviewing(true);
      setReviewError(null);
      let sent = false;
      try {
        await reviewProjectPullRequest(projectId, pullNumber, {
          decision,
          headSha,
          ...(note.trim() && { note: note.trim() }),
        });
        sent = true;
      } catch (cause: unknown) {
        setReviewError(
          apiErrorReason(cause, 'The review could not be sent. Try again.'),
        );
      }
      await load();
      setReviewing(false);
      return sent;
    },
    [projectId, pullNumber, headSha, load],
  );

  const merge = useCallback(
    async (overrideReason?: string) => {
      setMerging(true);
      setMergeMessage(null);
      setMergeFailed(false);
      try {
        const result = await mergeProjectPullRequest(
          projectId,
          pullNumber,
          mergeMethod,
          ...(overrideReason === undefined ? [] : [overrideReason]),
        );
        setMergeMessage(result.message);
        setMergeFailed(!result.merged);
        await load();
        if (result.merged) onMerged?.(pullNumber);
      } catch (cause: unknown) {
        setMergeMessage(
          workspacePermissionErrorMessage(
            cause,
            'The merge request could not be sent.',
          ),
        );
        setMergeFailed(true);
      } finally {
        setMerging(false);
      }
    },
    [projectId, pullNumber, mergeMethod, load, onMerged],
  );

  return {
    status,
    detail,
    error,
    merging,
    mergeMessage,
    mergeFailed,
    mergeMethod,
    setMergeMethod,
    merge,
    reviewing,
    reviewError,
    review,
    reload,
  };
}
