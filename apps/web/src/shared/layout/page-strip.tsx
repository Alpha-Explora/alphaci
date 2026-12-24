'use client';

import Link from 'next/link';
import {
  createContext,
  Fragment,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

export interface PageCrumb {
  label: string;
  href?: string;
}

type SlotName = 'path' | 'title' | 'switcher' | 'actions';

interface PageStripSlots {
  path: HTMLElement | null;
  title: HTMLElement | null;
  switcher: HTMLElement | null;
  actions: HTMLElement | null;
  setPath: (element: HTMLElement | null) => void;
  setTitle: (element: HTMLElement | null) => void;
  setSwitcher: (element: HTMLElement | null) => void;
  setActions: (element: HTMLElement | null) => void;
}

const PageStripContext = createContext<PageStripSlots | null>(null);

export function PageStripProvider({
  children,
}: Readonly<{ children: ReactNode }>) {
  const [path, setPath] = useState<HTMLElement | null>(null);
  const [title, setTitle] = useState<HTMLElement | null>(null);
  const [switcher, setSwitcher] = useState<HTMLElement | null>(null);
  const [actions, setActions] = useState<HTMLElement | null>(null);
  const slots = useMemo(
    () => ({
      path,
      title,
      switcher,
      actions,
      setPath,
      setTitle,
      setSwitcher,
      setActions,
    }),
    [path, title, switcher, actions],
  );
  return (
    <PageStripContext.Provider value={slots}>
      {children}
    </PageStripContext.Provider>
  );
}

export function PageStripHeading({ fallback }: Readonly<{ fallback: string }>) {
  const slots = useContext(PageStripContext);
  return (
    <div className="app-strip-heading">
      <div className="app-strip-path" ref={slots?.setPath} />
      <div className="app-strip-title-slot" ref={slots?.setTitle} />
      <div className="app-strip-switcher" ref={slots?.setSwitcher} />
      <p className="app-strip-fallback">{fallback}</p>
    </div>
  );
}

export function PageStripActions() {
  const slots = useContext(PageStripContext);
  return <div className="app-strip-actions" ref={slots?.setActions} />;
}

function InStrip({
  slot,
  inline,
  children,
}: Readonly<{ slot: SlotName; inline: ReactNode; children: ReactNode }>) {
  const slots = useContext(PageStripContext);
  if (!slots) return inline;
  const target = slots[slot];
  return target ? createPortal(children, target) : null;
}

export function PagePath({
  items,
  inline = null,
}: Readonly<{ items: readonly PageCrumb[]; inline?: ReactNode }>) {
  return (
    <InStrip slot="path" inline={inline}>
      <nav aria-label="Breadcrumb">
        {items.map((item, index) => (
          <Fragment key={`${item.label}-${index}`}>
            {item.href ? (
              <>
                <Link href={item.href}>{item.label}</Link>
                <span className="app-strip-path-sep" aria-hidden="true">
                  /
                </span>
              </>
            ) : (
              <span className="app-strip-path-current" aria-current="page">
                {item.label}
              </span>
            )}
          </Fragment>
        ))}
      </nav>
    </InStrip>
  );
}

export function PageTitle({
  children,
  className,
  path,
}: Readonly<{
  children: ReactNode;
  className?: string;
  path?: readonly PageCrumb[];
}>) {
  return (
    <>
      {path ? <PagePath items={path} /> : null}
      <InStrip slot="title" inline={<h1 className={className}>{children}</h1>}>
        <h1 className="app-strip-title">{children}</h1>
      </InStrip>
    </>
  );
}

export function PageSwitcher({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <InStrip slot="switcher" inline={children}>
      <span className="app-strip-path-sep" aria-hidden="true">
        /
      </span>
      {children}
    </InStrip>
  );
}

export function PageActions({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return (
    <InStrip
      slot="actions"
      inline={<div className={className}>{children}</div>}
    >
      {children}
    </InStrip>
  );
}
