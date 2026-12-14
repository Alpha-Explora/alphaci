'use client';

import { useSyncExternalStore } from 'react';

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}

function pageVisible(): boolean {
  return document.visibilityState !== 'hidden';
}

function serverVisible(): boolean {
  return true;
}

export function usePageVisible(): boolean {
  return useSyncExternalStore(subscribeVisibility, pageVisible, serverVisible);
}
