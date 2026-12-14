'use client';

import { useState } from 'react';

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {}
}

export function useRememberedChoice<T extends string>(
  key: string,
  resolve: (stored: string | null) => T,
): [T, (next: T) => void] {
  const [value, setValue] = useState(() => resolve(readStored(key)));

  function choose(next: T) {
    setValue(next);
    writeStored(key, next);
  }

  return [value, choose];
}

type FlagValue = '1' | '0';

function flagOf(value: boolean): FlagValue {
  return value ? '1' : '0';
}

export function useRememberedFlag(
  key: string,
  fallback: boolean,
): [boolean, () => void] {
  const [stored, choose] = useRememberedChoice<FlagValue>(key, (raw) =>
    raw === null ? flagOf(fallback) : flagOf(raw === '1'),
  );
  const value = stored === '1';
  return [value, () => choose(flagOf(!value))];
}

export function useDisclosure(initial = false): [boolean, () => void] {
  const [open, setOpen] = useState(initial);
  return [open, () => setOpen((value) => !value)];
}
