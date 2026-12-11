'use client';

import { useCallback, useEffect, useState } from 'react';

import type { ProjectStatus } from '../../model/projects-types';
import {
  addProjectBrowserTests,
  getProjectBrowserTests,
} from '../data/project-browser-tests-api';
import {
  browserTestsError,
  browserTestsVisual,
  type BrowserTestsAdded,
  type BrowserTestsError,
  type BrowserTestsStatus,
  type BrowserTestsVisual,
} from '../model/browser-test-rules';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface BrowserTestsViewModel {
  status: ProjectStatus;
  browserTests: BrowserTestsStatus | null;
  visual: BrowserTestsVisual | null;
  adding: boolean;
  added: BrowserTestsAdded | null;
  addError: BrowserTestsError | null;
  add: () => void;
}

export function useBrowserTestsViewModel(options: {
  projectId: string;
}): BrowserTestsViewModel {
  const { projectId } = options;
  const [status, setStatus] = useState<ProjectStatus>('loading');
  const [browserTests, setBrowserTests] = useState<BrowserTestsStatus | null>(
    null,
  );
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<BrowserTestsAdded | null>(null);
  const [addError, setAddError] = useState<BrowserTestsError | null>(null);
  const requests = useLatestRequestSequence();

  useEffect(() => {
    const lease = requests.begin();
    getProjectBrowserTests(projectId)
      .then((result) => {
        if (!lease.isCurrent()) return;
        setBrowserTests(result);
        setStatus('ready');
      })
      .catch(() => {
        if (!lease.isCurrent()) return;
        setStatus('error');
      });
  }, [projectId, requests]);

  const add = useCallback(() => {
    if (adding) return;
    setAdding(true);
    setAddError(null);
    addProjectBrowserTests(projectId)
      .then((result) => setAdded(result))
      .catch((cause: unknown) => {
        const failure = browserTestsError(cause, projectId);
        setAddError(failure);
        if (failure.kind === 'forbidden') {
          setBrowserTests((current) =>
            current ? { ...current, canAdd: false } : current,
          );
        }
      })
      .finally(() => setAdding(false));
  }, [adding, projectId]);

  return {
    status,
    browserTests,
    visual: browserTestsVisual(browserTests),
    adding,
    added,
    addError,
    add,
  };
}
