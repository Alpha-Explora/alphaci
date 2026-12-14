'use client';

import { useCallback, useEffect, useState } from 'react';

import {
  createProviderConnection,
  listProviderConnections,
  revokeProviderConnection,
} from '@/features/workflows/studio/data/env-provisioning-api';
import type {
  CreateProviderConnectionRequest,
  ProviderConnection,
} from '@/shared/api/contracts';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export function useProviderConnections(enabled = true) {
  const [connections, setConnections] = useState<ProviderConnection[]>([]);
  // Loading until a read settles; `loadConnections` (a handler) clears it to read again.
  const [settled, setSettled] = useState(false);
  const [saving, setSaving] = useState(false);
  const requests = useLatestRequestSequence();
  const loading = enabled && !settled;

  const read = useCallback(() => {
    const lease = requests.begin();
    return listProviderConnections()
      .then((next) => {
        if (lease.isCurrent()) setConnections(next);
      })
      .finally(() => {
        if (lease.isCurrent()) setSettled(true);
      });
  }, [requests]);

  useEffect(() => {
    if (enabled) void read();
  }, [enabled, read]);

  const loadConnections = useCallback(async () => {
    if (!enabled) return;
    setSettled(false);
    await read();
  }, [enabled, read]);

  async function saveConnection(payload: CreateProviderConnectionRequest) {
    setSaving(true);
    try {
      const connection = await createProviderConnection(payload);
      setConnections((current) => [connection, ...current]);
      return connection;
    } finally {
      setSaving(false);
    }
  }

  async function revokeConnection(id: string) {
    await revokeProviderConnection(id);
    setConnections((current) =>
      current.map((connection) =>
        connection.id === id
          ? { ...connection, status: 'revoked' }
          : connection,
      ),
    );
  }

  return {
    connections,
    loadConnections,
    loading,
    revokeConnection,
    saveConnection,
    saving,
  };
}
