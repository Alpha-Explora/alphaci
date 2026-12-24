'use client';

import { useSyncExternalStore } from 'react';

export function createStoredSetting<T extends string | number | boolean>(
  key: string,
  parse: (stored: string | null) => T,
  serialize: (value: T) => string,
): () => [T, (next: T) => void] {
  const listeners = new Set<() => void>();
  let unsaved: { value: T } | null = null;

  function read(): T {
    if (unsaved) return unsaved.value;
    try {
      return parse(window.localStorage.getItem(key));
    } catch {
      return parse(null);
    }
  }

  function notify(): void {
    for (const listener of listeners) listener();
  }

  function write(next: T): void {
    try {
      window.localStorage.setItem(key, serialize(next));
      unsaved = null;
    } catch {
      unsaved = { value: next };
    }
    notify();
  }

  function onStorage(event: StorageEvent): void {
    if (event.key === key) notify();
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    if (listeners.size === 1) window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0)
        window.removeEventListener('storage', onStorage);
    };
  }

  return function useStoredSetting() {
    return [useSyncExternalStore(subscribe, read, () => parse(null)), write];
  };
}
