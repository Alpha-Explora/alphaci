'use client';

import { useEffect, useState } from 'react';

import type { MobileBuildsResponse } from '@/shared/api/contracts';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';
import { mobileBuildsApi } from '../data/mobile-builds-api';

type MobileBuildsStatus = 'loading' | 'ready' | 'error';

export interface MobileBuildsViewModel {
  status: MobileBuildsStatus;
  mobile: MobileBuildsResponse | null;
  busy: number | 'setup' | null;
  message: string | null;
  reload: () => void;
  download: (assetId: number) => Promise<void>;
  setUp: (appPath: string) => Promise<void>;
}

function reason(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function useMobileBuildsViewModel({
  projectId,
  enabled,
  openUrl = (url) => window.location.assign(url),
}: {
  projectId: string;
  enabled: boolean;
  openUrl?: (url: string) => void;
}): MobileBuildsViewModel {
  const [status, setStatus] = useState<MobileBuildsStatus>('loading');
  const [mobile, setMobile] = useState<MobileBuildsResponse | null>(null);
  const [busy, setBusy] = useState<number | 'setup' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const requests = useLatestRequestSequence();

  useEffect(() => {
    if (!enabled || !projectId) return;
    const lease = requests.begin();
    mobileBuildsApi
      .list(projectId)
      .then((response) => {
        if (!lease.isCurrent()) return;
        setMobile(response);
        setStatus('ready');
      })
      .catch(() => {
        if (lease.isCurrent()) setStatus('error');
      });
    return () => lease.cancel();
  }, [projectId, enabled, nonce, requests]);

  const reload = () => {
    setStatus('loading');
    setMessage(null);
    setNonce((value) => value + 1);
  };

  return {
    status,
    mobile,
    busy,
    message,
    reload,
    download: async (assetId) => {
      setBusy(assetId);
      setMessage(null);
      try {
        openUrl((await mobileBuildsApi.downloadLink(projectId, assetId)).url);
      } catch (error) {
        setMessage(reason(error, 'The download could not start. Try again.'));
      } finally {
        setBusy(null);
      }
    },
    setUp: async (appPath) => {
      setBusy('setup');
      setMessage(null);
      try {
        await mobileBuildsApi.setUp(projectId, appPath);
        setNonce((value) => value + 1);
      } catch (error) {
        setMessage(reason(error, 'Setup failed. Try again.'));
      } finally {
        setBusy(null);
      }
    },
  };
}
