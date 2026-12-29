'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { peopleNamesRepository } from '../../data/people-names-repository';

export type NameOf = (login: string) => string;

const FRESH_MS = 5 * 60_000;
const NOBODY: ReadonlyMap<string, string> = new Map();

let names = NOBODY;
let askedAt = 0;
const listeners = new Set<() => void>();

export async function refreshNames(): Promise<void> {
  askedAt = Date.now();
  try {
    names = await peopleNamesRepository.list();
    listeners.forEach((listener) => listener());
  } catch {}
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useNameOf(): NameOf {
  const known = useSyncExternalStore(
    subscribe,
    () => names,
    () => NOBODY,
  );
  useEffect(() => {
    if (Date.now() - askedAt > FRESH_MS) void refreshNames();
  }, []);
  return useCallback(
    (login: string) => known.get(login.toLowerCase()) ?? login,
    [known],
  );
}
