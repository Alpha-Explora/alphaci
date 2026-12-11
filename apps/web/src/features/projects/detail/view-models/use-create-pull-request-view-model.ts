'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  compareProjectBranches,
  createProjectPullRequest,
  getProjectBranches,
  type BranchComparisonResponse,
  type PullRequestSummary,
} from '../data/project-workspace-api';
import type { AppRole } from '@/shared/api/contracts';
import { apiErrorReason } from '../model/api-error-reason';
import { workspacePermissionErrorMessage } from '../model/workspace-permission-errors';
import {
  applyPreset,
  canCreatePullRequest,
  defaultComposeBase,
  defaultPresetId,
  describeComparison,
  isPullRequestRole,
  presetFor,
  PULL_REQUEST_PRESET_IDS,
  suggestTitle,
  type ComposeReadiness,
  type PullRequestPreset,
  type PullRequestPresetId,
} from '../model/pull-request-compose-rules';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type {
  BranchComparisonResponse,
  ComposeReadiness,
  PullRequestPreset,
  PullRequestPresetId,
  PullRequestSummary,
};

export type ComposeStatus =
  'loading' | 'choosing' | 'comparing' | 'ready' | 'submitting' | 'error';

export interface CreatePullRequestViewModel {
  status: ComposeStatus;
  error: string | null;
  branches: string[];
  base: string;
  head: string;
  preset: PullRequestPresetId;
  presets: PullRequestPreset[];
  compare: BranchComparisonResponse | null;
  readiness: ComposeReadiness | null;
  title: string;
  body: string;
  draft: boolean;
  submitMessage: string | null;
  canSubmit: boolean;
  selectPreset: (id: PullRequestPresetId) => void;
  setBase: (branch: string) => void;
  setHead: (branch: string) => void;
  swapBranches: () => void;
  setTitle: (title: string) => void;
  setBody: (body: string) => void;
  setDraft: (draft: boolean) => void;
  submit: () => Promise<void>;
  retry: () => void;
}

export function useCreatePullRequestViewModel(options: {
  projectId: string;
  appRole?: AppRole;
  viewerLogin?: string | null;
  onCreated: (pullRequest: PullRequestSummary) => void;
}): CreatePullRequestViewModel {
  const { projectId, appRole, viewerLogin, onCreated } = options;

  const [status, setStatus] = useState<ComposeStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [branchesLoaded, setBranchesLoaded] = useState(false);
  const [branches, setBranches] = useState<string[]>([]);
  const [base, setBaseState] = useState('');
  const [head, setHeadState] = useState('');
  const [preset, setPreset] = useState<PullRequestPresetId>('custom');
  const [compare, setCompare] = useState<BranchComparisonResponse | null>(null);
  const [title, setTitleState] = useState('');
  const titleEdited = useRef(false);
  const [body, setBody] = useState('');
  const [draft, setDraft] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);

  const compareRequests = useLatestRequestSequence();

  const runCompare = useCallback(
    (nextBase: string, nextHead: string) => {
      const lease = compareRequests.begin();
      setCompare(null);
      setSubmitMessage(null);

      if (!nextBase || !nextHead || nextBase === nextHead) {
        setStatus('choosing');
        return;
      }

      setStatus('comparing');
      compareProjectBranches(projectId, nextBase, nextHead)
        .then((result) => {
          if (!lease.isCurrent()) return;
          setCompare(result);
          setError(null);
          setStatus('ready');
          if (!titleEdited.current) {
            setTitleState(suggestTitle(nextHead, result.comparison.commits));
          }
        })
        .catch((cause: unknown) => {
          if (!lease.isCurrent()) return;
          setError(
            apiErrorReason(cause, 'The branches could not be compared.'),
          );
          setStatus('error');
        });
    },
    [projectId, compareRequests],
  );

  const loadBranches = useCallback(() => {
    return getProjectBranches(projectId)
      .then((result) => {
        const names = result.branches.map((branch) => branch.name);
        setBranches(names);
        setBranchesLoaded(true);
        setError(null);
        const context = { branches: names, role: appRole, login: viewerLogin };
        const initial = defaultPresetId(context);
        const applied = applyPreset(initial, context);
        setPreset(initial);
        setBaseState(applied?.base ?? defaultComposeBase(names, appRole));
        setHeadState(applied?.head ?? '');
        if (applied?.head) {
          runCompare(applied.base, applied.head);
        } else {
          setStatus('choosing');
        }
      })
      .catch((cause: unknown) => {
        setError(
          apiErrorReason(cause, 'The branches could not be read from GitHub.'),
        );
        setStatus('error');
      });
  }, [projectId, appRole, viewerLogin, runCompare]);

  useEffect(() => {
    void loadBranches();
  }, [loadBranches]);

  const setBase = useCallback(
    (branch: string) => {
      setBaseState(branch);
      runCompare(branch, head);
    },
    [head, runCompare],
  );

  const context = useMemo(
    () => ({ branches, role: appRole, login: viewerLogin }),
    [branches, appRole, viewerLogin],
  );

  const presets = useMemo(
    () =>
      isPullRequestRole(appRole)
        ? PULL_REQUEST_PRESET_IDS.filter(
            (id) => !(appRole === 'member' && id === 'custom'),
          ).map((id) => presetFor(id, context))
        : [],
    [appRole, context],
  );

  const selectPreset = useCallback(
    (id: PullRequestPresetId) => {
      if (!presetFor(id, context).available) return;
      setPreset(id);
      const applied = applyPreset(id, context);
      if (!applied) return;
      setBaseState(applied.base);
      setHeadState(applied.head);
      runCompare(applied.base, applied.head);
    },
    [context, runCompare],
  );

  const setHead = useCallback(
    (branch: string) => {
      setHeadState(branch);
      runCompare(base, branch);
    },
    [base, runCompare],
  );

  const swapBranches = useCallback(() => {
    setPreset('custom');
    setBaseState(head);
    setHeadState(base);
    runCompare(head, base);
  }, [base, head, runCompare]);

  const setTitle = useCallback((next: string) => {
    setTitleState(next);
    titleEdited.current = true;
  }, []);

  const retry = useCallback(() => {
    setStatus('loading');
    if (branchesLoaded) {
      runCompare(base, head);
    } else {
      void loadBranches();
    }
  }, [branchesLoaded, base, head, runCompare, loadBranches]);

  const readiness = useMemo(
    () => (compare ? describeComparison(compare) : null),
    [compare],
  );

  const canSubmit =
    status === 'ready' &&
    readiness?.canCreate === true &&
    title.trim().length > 0 &&
    canCreatePullRequest(appRole, base, head);

  const submit = useCallback(async () => {
    if (!canSubmit) return;
    setStatus('submitting');
    setSubmitMessage(null);
    try {
      const result = await createProjectPullRequest(projectId, {
        base,
        head,
        title: title.trim(),
        ...(body.trim() ? { body } : {}),
        draft,
      });
      if (result.created) {
        onCreated(result.pullRequest);
        return;
      }
      setSubmitMessage(result.message);
      setStatus('ready');
    } catch (cause: unknown) {
      setSubmitMessage(
        workspacePermissionErrorMessage(
          cause,
          'The pull request could not be opened.',
        ),
      );
      setStatus('ready');
    }
  }, [canSubmit, projectId, base, head, title, body, draft, onCreated]);

  return {
    status,
    error,
    branches,
    base,
    head,
    preset,
    presets,
    compare,
    readiness,
    title,
    body,
    draft,
    submitMessage,
    canSubmit,
    selectPreset,
    setBase,
    setHead,
    swapBranches,
    setTitle,
    setBody,
    setDraft,
    submit,
    retry,
  };
}
