'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import type { AppRole } from '@/shared/api/contracts';
import { getApiBaseUrl } from '@/shared/api/request';
import { downloadBlob } from '@/shared/browser/download-blob';

import {
  approveProjectVisualChecks,
  getProjectVisualChecks,
  getVisualImageBlob,
} from '../data/project-visual-api';
import {
  isVisualBranch,
  markApproved,
  visualApproveError,
  visualDownloadError,
  visualDownloadFileName,
  visualDownloadKey,
  visualImageFor,
  visualReadOnlyReason,
  withImageUrls,
  type VisualApproveError,
  type VisualImageKind,
  type VisualReadOnlyReason,
} from '../model/visual-check-rules';
import type { VisualChecksResponse } from '../model/visual-check-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type VisualChecksStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface VisualChecksViewModel {
  status: VisualChecksStatus;
  checks: VisualChecksResponse | null;
  error: string | null;
  readOnly: VisualReadOnlyReason | null;
  approving: readonly string[];
  approveError: VisualApproveError | null;
  approve: (names: readonly string[]) => void;
  loadLatest: () => void;
  reload: () => void;
  downloading: readonly string[];
  downloadError: string | null;
  download: (name: string, kind: VisualImageKind) => void;
}

const READ_ERROR = 'The visual checks could not be read.';

export function useVisualChecksViewModel(options: {
  projectId: string;
  branch: string;
  runId: number | null;
  enabled: boolean;
  appRole?: AppRole;
  repoFullName?: string | null;
}): VisualChecksViewModel {
  const { projectId, branch, runId, enabled, appRole, repoFullName } = options;
  const active = enabled && isVisualBranch(branch);

  const [stored, setStored] = useState<VisualChecksStatus>('idle');
  const [checks, setChecks] = useState<VisualChecksResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [latest, setLatest] = useState(false);
  const [approving, setApproving] = useState<readonly string[]>([]);
  const [approveError, setApproveError] = useState<VisualApproveError | null>(
    null,
  );
  const [roleForbidden, setRoleForbidden] = useState(false);
  const [downloading, setDownloading] = useState<readonly string[]>([]);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const requested = useRef(false);
  const downloadsInFlight = useRef(new Set<string>());
  const requests = useLatestRequestSequence();

  const fetchChecks = useCallback(
    (target: number | null, quiet: boolean) => {
      if (!isVisualBranch(branch)) return Promise.resolve();
      const lease = requests.begin();
      return getProjectVisualChecks(projectId, branch, target)
        .then((result) => {
          if (!lease.isCurrent()) return;
          setChecks(withImageUrls(result, getApiBaseUrl()));
          setError(null);
          setStored('ready');
        })
        .catch(() => {
          if (!lease.isCurrent() || quiet) return;
          setError(READ_ERROR);
          setStored('error');
        });
    },
    [projectId, branch, requests],
  );

  useEffect(() => {
    if (!active || requested.current) return;
    requested.current = true;
    void fetchChecks(runId, false);
  }, [active, runId, fetchChecks]);

  const reload = useCallback(() => {
    setStored('loading');
    void fetchChecks(latest ? null : runId, false);
  }, [fetchChecks, latest, runId]);

  const loadLatest = useCallback(() => {
    setLatest(true);
    setApproveError(null);
    setStored('loading');
    void fetchChecks(null, false);
  }, [fetchChecks]);

  const approve = useCallback(
    (names: readonly string[]) => {
      const target = checks?.runId ?? null;
      if (
        target === null ||
        names.length === 0 ||
        approving.length > 0 ||
        !isVisualBranch(branch)
      )
        return;
      setApproving(names);
      setApproveError(null);
      approveProjectVisualChecks(projectId, {
        branch,
        runId: target,
        names: [...names],
      })
        .then((result) => {
          setChecks((current) =>
            current
              ? markApproved(current, result?.approved ?? names)
              : current,
          );
          return fetchChecks(target, true);
        })
        .catch((cause: unknown) => {
          const failure = visualApproveError(cause);
          if (failure.kind === 'forbidden') setRoleForbidden(true);
          setApproveError(failure);
        })
        .finally(() => setApproving([]));
    },
    [checks, approving, branch, projectId, fetchChecks],
  );

  const download = useCallback(
    (name: string, kind: VisualImageKind) => {
      const snapshot =
        checks?.runId === null
          ? undefined
          : checks?.snapshots.find((entry) => entry.name === name);
      const url = snapshot ? visualImageFor(snapshot, kind) : null;
      const key = visualDownloadKey(name, kind);
      if (!url || downloadsInFlight.current.has(key)) return;
      downloadsInFlight.current.add(key);
      setDownloading((current) => [...current, key]);
      setDownloadError(null);
      getVisualImageBlob(url)
        .then((blob) =>
          downloadBlob(
            visualDownloadFileName({ repoFullName, branch, name, kind }),
            blob,
          ),
        )
        .catch(() => setDownloadError(visualDownloadError(name, kind)))
        .finally(() => {
          downloadsInFlight.current.delete(key);
          setDownloading((current) => current.filter((entry) => entry !== key));
        });
    },
    [checks, repoFullName, branch],
  );

  return {
    status: stored === 'idle' && active ? 'loading' : stored,
    checks,
    error,
    readOnly: visualReadOnlyReason({
      canApprove: checks?.canApprove ?? false,
      appRole,
      roleForbidden,
    }),
    approving,
    approveError,
    approve,
    loadLatest,
    reload,
    downloading,
    downloadError,
    download,
  };
}
