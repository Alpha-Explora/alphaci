'use client';

import { useSyncExternalStore } from 'react';

function subscribe() {
  return () => {};
}

export function useDashboardOrigin(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => window.location.origin,
    () => null,
  );
}
