'use client';

import { useEffect, useRef } from 'react';

function focusLost(): boolean {
  const active = document.activeElement;
  return active === null || active === document.body;
}

export function useFloatingChecklistFocus(mode: { isFullScreen: boolean }) {
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const previous = useRef(mode.isFullScreen);
  const { isFullScreen } = mode;

  useEffect(() => {
    const changed = previous.current !== isFullScreen;
    previous.current = isFullScreen;
    if (changed && focusLost()) toggleRef.current?.focus();
  }, [isFullScreen]);

  return { toggleRef };
}
