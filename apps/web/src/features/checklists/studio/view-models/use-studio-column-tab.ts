'use client';

import { useRef, useState, type KeyboardEvent } from 'react';

import {
  resolveStudioColumnTab,
  STUDIO_COLUMN_TABS,
  studioColumnTabKey,
  type StudioColumnTab,
} from '../../model/playwright-tab-rules';
import { useRememberedChoice } from './use-remembered-flag';

export interface StudioColumnTabViewModel {
  tab: StudioColumnTab;
  playwrightOpened: boolean;
  select: (tab: StudioColumnTab) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  tabRef: (tab: StudioColumnTab) => (node: HTMLButtonElement | null) => void;
}

const STEPS: Readonly<Record<string, number>> = {
  ArrowDown: 1,
  ArrowUp: -1,
  ArrowRight: 1,
  ArrowLeft: -1,
};

function keyTarget(
  key: string,
  current: StudioColumnTab,
): StudioColumnTab | null {
  if (key === 'Home') return STUDIO_COLUMN_TABS[0];
  if (key === 'End') return STUDIO_COLUMN_TABS[STUDIO_COLUMN_TABS.length - 1];
  const step = STEPS[key];
  if (!step) return null;
  const count = STUDIO_COLUMN_TABS.length;
  return STUDIO_COLUMN_TABS[
    (STUDIO_COLUMN_TABS.indexOf(current) + step + count) % count
  ];
}

export function useStudioColumnTab(
  studio: 'qa' | 'po',
): StudioColumnTabViewModel {
  const [tab, choose] = useRememberedChoice(
    studioColumnTabKey(studio),
    resolveStudioColumnTab,
  );
  const [playwrightOpened, setPlaywrightOpened] = useState(
    tab === 'playwright',
  );
  const nodes = useRef<
    Partial<Record<StudioColumnTab, HTMLButtonElement | null>>
  >({});

  function select(next: StudioColumnTab) {
    if (next === 'playwright') setPlaywrightOpened(true);
    if (next !== tab) choose(next);
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const next = keyTarget(event.key, tab);
    if (!next) return;
    event.preventDefault();
    select(next);
    nodes.current[next]?.focus();
  }

  return {
    tab,
    playwrightOpened,
    select,
    onKeyDown,
    tabRef: (key) => (node) => {
      nodes.current[key] = node;
    },
  };
}
