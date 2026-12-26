'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { RefObject } from 'react';

import type { AppRole } from '@/shared/api/contracts';
import {
  filterBranchNames,
  pickableHeadBranches,
} from '../model/pull-request-compose-rules';

export interface BranchPickerViewModel {
  open: boolean;
  query: string;
  total: number;
  names: string[];
  setQuery: (query: string) => void;
  toggle: () => void;
  close: () => void;
  dismiss: () => void;
  choose: (name: string) => void;
}

export function useBranchPickerViewModel(options: {
  branches: readonly string[];
  role?: AppRole;
  base: string;
  required: boolean;
  onChoose: (name: string) => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
  searchRef: RefObject<HTMLInputElement | null>;
}): BranchPickerViewModel {
  const { branches, role, base, required, onChoose, triggerRef, searchRef } =
    options;
  const [opened, setOpened] = useState(false);
  const [query, setQuery] = useState('');

  const candidates = useMemo(
    () => pickableHeadBranches(branches, role, base),
    [branches, role, base],
  );
  const names = useMemo(
    () => filterBranchNames(candidates, query),
    [candidates, query],
  );

  useEffect(() => {
    if (opened) searchRef.current?.focus();
  }, [opened, searchRef]);

  const close = useCallback(() => {
    setOpened(false);
    setQuery('');
  }, []);

  const dismiss = useCallback(() => {
    close();
    triggerRef.current?.focus();
  }, [close, triggerRef]);

  const toggle = useCallback(() => {
    if (required) {
      searchRef.current?.focus();
      return;
    }
    setQuery('');
    setOpened((current) => !current);
  }, [required, searchRef]);

  const choose = useCallback(
    (name: string) => {
      onChoose(name);
      dismiss();
    },
    [dismiss, onChoose],
  );

  return {
    open: opened || required,
    query,
    total: candidates.length,
    names,
    setQuery,
    toggle,
    close,
    dismiss,
    choose,
  };
}
