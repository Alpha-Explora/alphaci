'use client';

import { useState, useSyncExternalStore, type ReactNode } from 'react';

import { homeRowsFor, type HomeRows } from '../../model/home-overview-rules';

function subscribeToResize(onChange: () => void) {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

const viewportHeight = () => window.innerHeight;
const serverHeight = () => 768;

export function Paged<T>({
  items,
  rows,
  label,
  children,
}: Readonly<{
  items: ReadonlyArray<T>;
  rows: keyof HomeRows;
  label: string;
  children: (shown: ReadonlyArray<T>) => ReactNode;
}>) {
  const height = useSyncExternalStore(
    subscribeToResize,
    viewportHeight,
    serverHeight,
  );
  const size = homeRowsFor(height)[rows];
  const last = Math.max(0, Math.ceil(items.length / size) - 1);
  const [wanted, setWanted] = useState(0);
  const page = Math.min(wanted, last);
  const start = page * size;
  return (
    <>
      {children(items.slice(start, start + size))}
      {last > 0 ? (
        <nav className="home-pager" aria-label={label}>
          <button
            type="button"
            aria-label="Previous"
            disabled={page === 0}
            onClick={() => setWanted(page - 1)}
          >
            ‹
          </button>
          <span aria-live="polite">
            {page + 1} / {last + 1}
          </span>
          <button
            type="button"
            aria-label="Next"
            disabled={page === last}
            onClick={() => setWanted(page + 1)}
          >
            ›
          </button>
        </nav>
      ) : null}
    </>
  );
}
