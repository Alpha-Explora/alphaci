'use client';

import { useSyncExternalStore } from 'react';

import {
  SIDEBAR_PINNED_ATTRIBUTE,
  SIDEBAR_PINNED_KEY,
  sidebarPinnedFrom,
  storedSidebarPinned,
} from '../model/sidebar-pin';

const listeners = new Set<() => void>();

let unsaved: boolean | null = null;

function readPinned(): boolean {
  if (unsaved !== null) return unsaved;
  try {
    return sidebarPinnedFrom(window.localStorage.getItem(SIDEBAR_PINNED_KEY));
  } catch {
    return false;
  }
}

function applyPinned(pinned: boolean): void {
  if (pinned)
    document.documentElement.setAttribute(SIDEBAR_PINNED_ATTRIBUTE, 'true');
  else document.documentElement.removeAttribute(SIDEBAR_PINNED_ATTRIBUTE);
}

function notify(): void {
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent): void {
  if (event.key !== SIDEBAR_PINNED_KEY) return;
  applyPinned(readPinned());
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

export function useSidebarPin(): [boolean, () => void] {
  const pinned = useSyncExternalStore(subscribe, readPinned, () => false);

  function toggle() {
    const next = !readPinned();
    try {
      window.localStorage.setItem(
        SIDEBAR_PINNED_KEY,
        storedSidebarPinned(next),
      );
      unsaved = null;
    } catch {
      unsaved = next;
    }
    applyPinned(next);
    notify();
  }

  return [pinned, toggle];
}
