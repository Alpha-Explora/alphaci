'use client';

import { useEffect, useState } from 'react';

export const HIDDEN_PAUSE_MS = 30_000;

export function useHiddenPause(delayMs: number = HIDDEN_PAUSE_MS): boolean {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    function arm() {
      clearTimeout(timer);
      timer = setTimeout(() => setPaused(true), delayMs);
    }
    function onChange() {
      if (document.visibilityState === 'hidden') {
        arm();
        return;
      }
      clearTimeout(timer);
      setPaused(false);
    }
    if (document.visibilityState === 'hidden') arm();
    document.addEventListener('visibilitychange', onChange);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onChange);
    };
  }, [delayMs]);

  return paused;
}
