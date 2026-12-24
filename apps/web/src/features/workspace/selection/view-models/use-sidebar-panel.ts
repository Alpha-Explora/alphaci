'use client';

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react';

import { createStoredSetting } from '@/shared/browser/create-stored-setting';
import { useDismiss } from '@/shared/browser/use-dismiss';

import {
  DOCKED_PANEL_QUERY,
  isPanelShortcut,
  panelWidthFrom,
  SIDEBAR_PINNED_KEY,
  SIDEBAR_WIDTH_KEY,
  sidebarPinnedFrom,
  storedSidebarPinned,
} from '../model/sidebar-panel';

const useStoredPinned = createStoredSetting(
  SIDEBAR_PINNED_KEY,
  sidebarPinnedFrom,
  storedSidebarPinned,
);

const useStoredWidth = createStoredSetting(
  SIDEBAR_WIDTH_KEY,
  panelWidthFrom,
  String,
);

function dockedQuery(): MediaQueryList | null {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia(DOCKED_PANEL_QUERY)
    : null;
}

function subscribeDocked(listener: () => void): () => void {
  const query = dockedQuery();
  query?.addEventListener('change', listener);
  return () => query?.removeEventListener('change', listener);
}

function useDocked(): boolean {
  return useSyncExternalStore(
    subscribeDocked,
    () => dockedQuery()?.matches ?? true,
    () => true,
  );
}

export interface SidebarPanel {
  open: boolean;
  docked: boolean;
  width: number;
  setWidth: (width: number) => void;
  toggle: () => void;
  closeFloating: () => void;
}

export function useSidebarPanel(
  navigation: RefObject<HTMLElement | null>,
): SidebarPanel {
  const docked = useDocked();
  const [pinned, setPinned] = useStoredPinned();
  const [width, setWidth] = useStoredWidth();
  const [floating, setFloating] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const floatingOpen = !docked && floating;

  function toggle() {
    if (docked) {
      setPinned(!pinned);
      return;
    }
    opener.current = document.activeElement as HTMLElement | null;
    setFloating(!floating);
  }

  useDismiss(floatingOpen, navigation, (reason) => {
    setFloating(false);
    if (reason === 'escape') opener.current?.focus();
  });

  useEffect(() => {
    if (floatingOpen)
      navigation.current
        ?.querySelector<HTMLElement>('.app-sidebar')
        ?.focus({ preventScroll: true });
  }, [floatingOpen, navigation]);

  const latestToggle = useRef(toggle);
  useEffect(() => {
    latestToggle.current = toggle;
  });
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!isPanelShortcut(event) || event.defaultPrevented) return;
      if ((event.target as HTMLElement | null)?.isContentEditable) return;
      event.preventDefault();
      latestToggle.current();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return {
    open: docked ? pinned : floating,
    docked,
    width,
    setWidth,
    toggle,
    closeFloating: () => setFloating(false),
  };
}
