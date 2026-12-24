'use client';

import './tool-bar.css';

import {
  useEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';

import { useDismiss } from '../browser/use-dismiss';

function ToolIcon({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function FilterIcon() {
  return (
    <ToolIcon>
      <path d="M4 7h16M7 12h10M10 17h4" />
    </ToolIcon>
  );
}

export function ViewIcon() {
  return (
    <ToolIcon>
      <path d="M4 8h9M19 8h1M4 16h1M11 16h9" />
      <circle cx="16" cy="8" r="2.5" />
      <circle cx="8" cy="16" r="2.5" />
    </ToolIcon>
  );
}

export function DownloadIcon() {
  return (
    <ToolIcon>
      <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
    </ToolIcon>
  );
}

export function ToolSearch(
  props: Readonly<InputHTMLAttributes<HTMLInputElement>>,
) {
  return (
    <label className="tool-search">
      <ToolIcon>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </ToolIcon>
      <input type="search" placeholder="Search" {...props} />
    </label>
  );
}

export function MenuChoice({
  chosen,
  onChoose,
  children,
}: Readonly<{ chosen: boolean; onChoose: () => void; children: ReactNode }>) {
  return (
    <button type="button" aria-pressed={chosen} onClick={onChoose}>
      <span>{children}</span>
      {chosen ? (
        <ToolIcon>
          <path d="m5 12 5 5 9-10" />
        </ToolIcon>
      ) : null}
    </button>
  );
}

export function ToolMenu({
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
    <div className="tool-menu" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="tool-button"
        aria-expanded={open}
        aria-label={count > 0 ? `${label}, ${String(count)} on` : label}
        data-on={count > 0 || undefined}
        onClick={() => setOpen(!open)}
      >
        {icon}
        {label}
        {count > 0 ? <span className="tool-button__count">{count}</span> : null}
      </button>
      {open ? <div className="tool-menu__panel">{children(close)}</div> : null}
    </div>
  );
}
