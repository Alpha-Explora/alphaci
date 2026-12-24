'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

import { useDismiss } from '@/shared/browser/use-dismiss';

import { CheckIcon } from './board-icons';

export function MenuChoice({
  chosen,
  onChoose,
  children,
}: Readonly<{ chosen: boolean; onChoose: () => void; children: ReactNode }>) {
  return (
    <button type="button" aria-pressed={chosen} onClick={onChoose}>
      <span>{children}</span>
      {chosen ? <CheckIcon /> : null}
    </button>
  );
}

export function BoardToolMenu({
  label,
  icon,
  count = 0,
  children,
}: Readonly<{
  label: string;
  icon: ReactNode;
  count?: number;
  children: (close: () => void) => ReactNode;
}>) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  useDismiss(open, root, close);
  useEffect(() => {
    if (!open) return;
    const opener = trigger.current;
    return () => {
      if (document.activeElement === document.body) opener?.focus();
    };
  }, [open]);
  return (
    <div className="board-menu" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="board-tool"
        aria-expanded={open}
        aria-label={count > 0 ? `${label}, ${String(count)} on` : label}
        data-on={count > 0 || undefined}
        onClick={() => setOpen(!open)}
      >
        {icon}
        {label}
        {count > 0 ? <span className="board-tool__count">{count}</span> : null}
      </button>
      {open ? (
        <div className="board-menu__panel board-menu__panel--tool">
          {children(close)}
        </div>
      ) : null}
    </div>
  );
}
