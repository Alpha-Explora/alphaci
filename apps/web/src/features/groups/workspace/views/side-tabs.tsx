'use client';

import { useEffect, useRef } from 'react';

import { revealScrollDelta } from '../../model/side-tab-scroll';

export interface SideTabItem<T extends string> {
  id: T;
  label: string;
  badge?: number;
}

export interface SideTabGroup<T extends string> {
  heading?: string;
  items: ReadonlyArray<SideTabItem<T>>;
}

export function SideTabs<T extends string>({
  groups,
  value,
  onChange,
  label,
  idPrefix,
  footer,
}: Readonly<{
  groups: ReadonlyArray<SideTabGroup<T>>;
  value: T;
  onChange: (id: T) => void;
  label: string;
  idPrefix: string;
  footer?: React.ReactNode;
}>) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const list = listRef.current;
    const item = refs.current[value];
    if (!list || !item || list.scrollWidth <= list.clientWidth) return;
    const delta = revealScrollDelta(
      list.getBoundingClientRect(),
      item.getBoundingClientRect(),
    );
    if (delta !== 0) list.scrollLeft += delta;
  }, [value]);

  const flat = groups.flatMap((group) => group.items);

  function handleKeyDown(event: React.KeyboardEvent) {
    const delta =
      event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    let next: SideTabItem<T> | undefined;

    if (delta !== 0) {
      const at = flat.findIndex((item) => item.id === value);
      next = flat[(at + delta + flat.length) % flat.length];
    } else if (event.key === 'Home') {
      next = flat[0];
    } else if (event.key === 'End') {
      next = flat[flat.length - 1];
    }
    if (!next) return;

    event.preventDefault();
    onChange(next.id);
    refs.current[next.id]?.focus();
  }

  return (
    <div className="side-tabs">
      <div
        role="tablist"
        aria-label={label}
        aria-orientation="vertical"
        onKeyDown={handleKeyDown}
        tabIndex={-1}
        ref={listRef}
        className="side-tabs-list"
      >
        {groups.map((group, groupIndex) => (
          <div
            key={group.heading ?? `group-${String(groupIndex)}`}
            role="presentation"
            className="side-tabs-group"
          >
            {group.heading ? (
              <p role="presentation" className="side-tabs-heading">
                {group.heading}
              </p>
            ) : null}
            {group.items.map((item) => {
              const selected = item.id === value;
              return (
                <button
                  key={item.id}
                  ref={(element) => {
                    refs.current[item.id] = element;
                  }}
                  type="button"
                  role="tab"
                  id={`${idPrefix}-tab-${item.id}`}
                  aria-selected={selected}
                  aria-controls={`${idPrefix}-panel-${item.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => onChange(item.id)}
                  className={`side-tab${selected ? ' side-tab--selected' : ''}`}
                >
                  <span className="side-tab-label">{item.label}</span>
                  {item.badge !== undefined ? (
                    <span className="side-tab-badge">{item.badge}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {footer ? <div className="side-tabs-footer">{footer}</div> : null}
    </div>
  );
}
