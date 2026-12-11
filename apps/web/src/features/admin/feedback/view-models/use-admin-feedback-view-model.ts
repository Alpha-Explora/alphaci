'use client';

import { useEffect, useState } from 'react';

import { adminRepository } from '../../data/admin-repository';
import { NEXT_FEEDBACK_STATUS } from '../../model/admin-rules';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';
import type {
  AdminStatus,
  FeedbackRecord,
  FeedbackStatus,
} from '../../model/admin-types';

export interface AdminFeedbackViewModel {
  items: FeedbackRecord[];
  status: AdminStatus;
  error: string | null;
  filter: FeedbackStatus | 'all';
  setFilter: (filter: FeedbackStatus | 'all') => void;
  busyId: string | null;
  advance: (item: FeedbackRecord) => Promise<void>;
  retry: () => void;
}

export function useAdminFeedbackViewModel(): AdminFeedbackViewModel {
  const [items, setItems] = useState<FeedbackRecord[]>([]);
  const [status, setStatus] = useState<AdminStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FeedbackStatus | 'all'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [nonce, setNonce] = useState(0);
  const requests = useLatestRequestSequence();

  useEffect(() => {
    const lease = requests.begin();

    adminRepository
      .feedback(filter)
      .then((next) => {
        if (!lease.isCurrent()) return;
        setItems(next);
        setError(null);
        setStatus('ready');
      })
      .catch(() => {
        if (!lease.isCurrent()) return;
        setError('Could not load feedback.');
        setStatus('error');
      });

    return () => lease.cancel();
  }, [filter, nonce, requests]);

  async function advance(item: FeedbackRecord) {
    setBusyId(item.id);
    try {
      await adminRepository.triageFeedback(
        item.id,
        NEXT_FEEDBACK_STATUS[item.status],
      );
      setNonce((n) => n + 1);
    } finally {
      setBusyId(null);
    }
  }

  return {
    items,
    status,
    error,
    filter,
    setFilter: (next) => {
      setStatus('loading');
      setFilter(next);
    },
    busyId,
    advance,
    retry: () => {
      setStatus('loading');
      setNonce((n) => n + 1);
    },
  };
}
