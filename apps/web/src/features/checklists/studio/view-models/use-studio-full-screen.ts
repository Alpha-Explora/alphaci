'use client';

import { useCallback, useEffect, useState } from 'react';

export interface StudioFullScreenState {
  isFullScreen: boolean;
  enterFullScreen: () => void;
  exitFullScreen: () => void;
  toggleFullScreen: () => void;
}

export function escapeIsUnclaimed(
  event: Pick<KeyboardEvent, 'key' | 'defaultPrevented'>,
): boolean {
  if (event.key !== 'Escape' || event.defaultPrevented) return false;
  return document.querySelector('[role="dialog"]') === null;
}

function useFullScreenEffects(isFullScreen: boolean, exit: () => void) {
  useEffect(() => {
    if (!isFullScreen) return;
    const body = document.body;
    const previousOverflow = body.style.overflow;
    body.style.overflow = 'hidden';
    function onKeyDown(event: KeyboardEvent) {
      if (escapeIsUnclaimed(event)) exit();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      body.style.overflow = previousOverflow;
    };
  }, [isFullScreen, exit]);
}

export function useStudioFullScreen(): StudioFullScreenState {
  const [isFullScreen, setFullScreen] = useState(false);
  const exit = useCallback(() => setFullScreen(false), []);

  useFullScreenEffects(isFullScreen, exit);

  return {
    isFullScreen,
    enterFullScreen: () => setFullScreen(true),
    exitFullScreen: exit,
    toggleFullScreen: () => setFullScreen((value) => !value),
  };
}
