'use client';

import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';

import type { ProjectStatus } from '../../model/projects-types';
import { projectQueryStatus } from '../model/project-detail-tab-rules';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface LazyProjectQuery<T> {
  data: T | null;
  error: string | null;
  status: ProjectStatus;
  replace: (next: T) => void;
  fail: (message: string) => void;
  clearError: () => void;
  setData: Dispatch<SetStateAction<T | null>>;
  /** Read again, keeping what is shown until the new answer arrives. */
  reload: () => void;
}

/**
 * Lazy per-project read. Skips while `enabled` is false and does not refetch
 * after a successful load for the same project id (tab switches keep the cache).
 *
 * State updates happen in promise callbacks or handlers — never synchronously
 * inside the effect body.
 */
export function useLazyProjectQuery<T>(options: {
  projectId: string;
  enabled: boolean;
  load: (projectId: string) => Promise<T>;
  errorMessage: string;
}): LazyProjectQuery<T> {
  const { projectId, enabled, load, errorMessage } = options;

  const [data, setData] = useState<T | null>(null);
  const [dataProjectId, setDataProjectId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorProjectId, setErrorProjectId] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const loadedForId = useRef<string | null>(null);
  const requests = useLatestRequestSequence();

  useEffect(() => {
    if (!enabled || !projectId) return;
    if (loadedForId.current === projectId) return;

    const lease = requests.begin();

    load(projectId)
      .then((response) => {
        if (!lease.isCurrent()) return;
        loadedForId.current = projectId;
        setData(response);
        setDataProjectId(projectId);
        setError(null);
        setErrorProjectId(null);
      })
      .catch(() => {
        if (!lease.isCurrent()) return;
        setError(errorMessage);
        setErrorProjectId(projectId);
      });

    return () => lease.cancel();
  }, [enabled, errorMessage, load, projectId, nonce, requests]);

  const selectedData = dataProjectId === projectId ? data : null;
  const selectedError = errorProjectId === projectId ? error : null;

  function replace(next: T) {
    loadedForId.current = projectId;
    setData(next);
    setDataProjectId(projectId);
    setError(null);
    setErrorProjectId(null);
  }

  function fail(message: string) {
    setError(message);
    setErrorProjectId(projectId);
  }

  function clearError() {
    setError(null);
    setErrorProjectId(null);
  }

  function reload() {
    loadedForId.current = null;
    setNonce((current) => current + 1);
  }

  return {
    data: selectedData,
    error: selectedError,
    status: projectQueryStatus(selectedData !== null, selectedError),
    replace,
    fail,
    clearError,
    setData,
    reload,
  };
}
