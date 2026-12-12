'use client';

import { useEffect, useRef } from 'react';

export type QaReportStatus = 'loading' | 'ready' | 'error';

function forgetPrintFlag() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('print')) return;
  url.searchParams.delete('print');
  window.history.replaceState(
    window.history.state,
    '',
    `${url.pathname}${url.search}${url.hash}`,
  );
}

export function useAutoPrint(enabled: boolean) {
  const printed = useRef(false);
  useEffect(() => {
    if (!enabled || printed.current) return;
    let cancelled = false;
    const fontsReady =
      typeof document !== 'undefined' && document.fonts
        ? document.fonts.ready
        : Promise.resolve();
    void Promise.resolve(fontsReady).then(() => {
      if (cancelled || printed.current) return;
      printed.current = true;
      window.print();
      forgetPrintFlag();
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
}
