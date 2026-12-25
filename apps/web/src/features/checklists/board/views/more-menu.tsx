'use client';

import { useRef, useState, type ReactNode } from 'react';

import { useDismiss } from '@/shared/browser/use-dismiss';

import { MoreIcon } from './board-icons';

export function MoreMenu({
  label,
  children,
}: Readonly<{
  label: string;
  children: (choose: (action: () => void) => () => void) => ReactNode;
}>) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useDismiss(open, root, () => setOpen(false));
  return (
    <span
      className="board-menu"
      ref={root}
      onKeyDown={(event) => {
        if (!open || event.key !== 'Escape') return;
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="board-icon-button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <MoreIcon />
      </button>
      {open ? (
        <span className="board-menu__panel">
          {children((action) => () => {
            setOpen(false);
            trigger.current?.focus();
            action();
          })}
        </span>
      ) : null}
    </span>
  );
}
