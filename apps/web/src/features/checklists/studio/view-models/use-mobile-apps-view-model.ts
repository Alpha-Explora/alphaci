'use client';

import { useEffect, useState } from 'react';

import type { QaMobileApp, QaMobileAppsResponse } from '@/shared/api/contracts';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

import { qaMobileAppsRepository } from '../../data/qa-mobile-apps-repository';
import {
  appsInOrder,
  waitsForBuild,
  type StudioContent,
} from '../../model/qa-mobile-app-rules';
import { usePageVisible } from './use-page-visible';

const REFRESH_MS = 30_000;
const NO_APPS: QaMobileAppsResponse = { apps: [], approvalHold: null };

type MobileAppsStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface MobileAppsViewModel {
  status: MobileAppsStatus;
  apps: QaMobileApp[];
  approvalHold: string | null;
  chosen: StudioContent | null;
  choose: (content: StudioContent) => void;
  busy: number | null;
  message: string | null;
  download: (projectId: string, assetId: number) => Promise<void>;
  retry: () => void;
}

interface Loaded {
  key: string;
  response: QaMobileAppsResponse | null;
}

function statusOf(active: boolean, loaded: Loaded | null): MobileAppsStatus {
  if (!active) return 'idle';
  if (!loaded) return 'loading';
  return loaded.response ? 'ready' : 'error';
}

function useApkDownload(openUrl: (url: string) => void) {
  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function download(projectId: string, assetId: number) {
    setBusy(assetId);
    setMessage(null);
    try {
      openUrl(await qaMobileAppsRepository.downloadUrl(projectId, assetId));
    } catch (error) {
      setMessage(
        error instanceof Error && error.message
          ? error.message
          : 'The download could not start. Try again.',
      );
    } finally {
      setBusy(null);
    }
  }

  return { busy, message, download };
}

function useMobileApps(deliveryProjectId: string | null, runId: string | null) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [nonce, setNonce] = useState(0);
  const requests = useLatestRequestSequence();
  const visible = usePageVisible();

  useEffect(() => {
    if (deliveryProjectId === null) return;
    const key = `${deliveryProjectId}|${String(runId)}`;
    const lease = requests.begin();
    qaMobileAppsRepository
      .list(deliveryProjectId, runId)
      .then((response) => {
        if (lease.isCurrent()) setLoaded({ key, response });
      })
      .catch(() => {
        if (!lease.isCurrent()) return;
        setLoaded((current) =>
          current?.key === key ? current : { key, response: null },
        );
      });
    return () => lease.cancel();
  }, [deliveryProjectId, runId, nonce, requests]);

  const active = deliveryProjectId !== null;
  const response = (active && loaded?.response) || NO_APPS;
  const refreshes = visible && waitsForBuild(response.apps);

  useEffect(() => {
    if (!refreshes) return;
    const timer = setInterval(() => setNonce((value) => value + 1), REFRESH_MS);
    return () => clearInterval(timer);
  }, [refreshes]);

  return {
    status: statusOf(active, loaded),
    response,
    retry: () => {
      setLoaded(null);
      setNonce((value) => value + 1);
    },
  };
}

export function useMobileAppsViewModel({
  deliveryProjectId,
  runId,
  projectId,
  enabled,
  openUrl = (url) => window.location.assign(url),
}: {
  deliveryProjectId: string | null;
  runId: string | null;
  projectId: string;
  enabled: boolean;
  openUrl?: (url: string) => void;
}): MobileAppsViewModel {
  const [chosen, choose] = useState<StudioContent | null>(null);
  const apk = useApkDownload(openUrl);
  const { status, response, retry } = useMobileApps(
    enabled ? deliveryProjectId : null,
    runId,
  );
  return {
    ...apk,
    status,
    retry,
    chosen,
    choose,
    apps: appsInOrder(response.apps, projectId),
    approvalHold: response.approvalHold,
  };
}
