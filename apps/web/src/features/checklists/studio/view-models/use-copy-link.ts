'use client';

import { useEffect, useRef, useState } from 'react';

export type CopyLinkStatus = 'idle' | 'copied' | 'failed';

export const COPY_LINK_RESET_MS = 2_000;

export interface CopyLinkState {
  status: CopyLinkStatus;
  copy: () => Promise<void>;
}

export function useCopyLink(url: string | null): CopyLinkState {
  const [status, setStatus] = useState<CopyLinkStatus>('idle');
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  async function copy() {
    if (!url) return;
    let next: CopyLinkStatus = 'copied';
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      next = 'failed';
    }
    setStatus(next);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => setStatus('idle'),
      COPY_LINK_RESET_MS,
    );
  }

  return { status, copy };
}
