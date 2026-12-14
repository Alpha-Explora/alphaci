'use client';

import { useEffect, useRef } from 'react';

import { AUTOMATION_POLL_INTERVAL_MS } from '../../model/qa-automation-rules';
import { usePageVisible } from './use-page-visible';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface PollWindow {
  since: number;
  until: number;
}

export function useAutomationPoll<T>(options: {
  key: string;
  poll: PollWindow | null;
  read: () => Promise<T>;
  onValue: (value: T) => void;
  settled: (value: T, sinceMs: number) => boolean;
  onStop: () => void;
}): void {
  const { key, poll } = options;
  const visible = usePageVisible();
  const callbacks = useRef(options);
  const requests = useLatestRequestSequence();

  useEffect(() => {
    callbacks.current = options;
  });

  useEffect(() => {
    if (!poll || !visible) return;
    const timer = window.setInterval(() => {
      if (Date.now() >= poll.until) {
        callbacks.current.onStop();
        return;
      }
      const lease = requests.begin();
      callbacks.current
        .read()
        .then((value) => {
          if (!lease.isCurrent()) return;
          callbacks.current.onValue(value);
          if (callbacks.current.settled(value, poll.since))
            callbacks.current.onStop();
        })
        .catch(() => undefined);
    }, AUTOMATION_POLL_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
      requests.invalidate();
    };
  }, [poll, visible, key, requests]);
}
