'use client';

import { useSyncExternalStore } from 'react';

const epochs = new Map<string, number>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function announceIterationChanged(deliveryProjectId: string): void {
  epochs.set(deliveryProjectId, (epochs.get(deliveryProjectId) ?? 0) + 1);
  for (const listener of listeners) listener();
}

export function useIterationEpoch(deliveryProjectId: string | null): number {
  return useSyncExternalStore(
    subscribe,
    () => (deliveryProjectId ? (epochs.get(deliveryProjectId) ?? 0) : 0),
    () => 0,
  );
}
