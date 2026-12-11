'use client';

import { useEffect, useRef, type ReactNode } from 'react';

import type { SideTabGroup } from '@/features/groups/workspace';

export function ProjectDetailTopTabs<T extends string>({
  groups,
  value,
  onChange,
  label,
  idPrefix,
  trailing,
}: Readonly<{
  groups: ReadonlyArray<SideTabGroup<T>>;
  value: T;
  onChange: (id: T) => void;
  label: string;
  idPrefix: string;
  trailing?: ReactNode;
}>) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  const flat = groups.flatMap((group) => group.items);

  useEffect(() => {
    refs.current[value]?.scrollIntoView?.({
      block: 'nearest',
      inline: 'nearest',
    });
  }, [value]);

  function handleKeyDown(event: React.KeyboardEvent) {
    const delta =
      event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    let next: SideTabGroup<T>['items'][number] | undefined;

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

  const strip = (
    <div className="project-tabs">
      <div
        role="tablist"
        aria-label={label}
        aria-orientation="horizontal"
        onKeyDown={handleKeyDown}
        tabIndex={-1}
        className="project-tabs__list"
      >
        {groups.map((group, groupIndex) => (
          <div
            key={group.heading ?? `group-${String(groupIndex)}`}
            role="presentation"
            className="project-tabs__group"
          >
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
                  className={`project-tab${selected ? ' project-tab--selected' : ''}`}
                >
                  <span className="project-tab__label">{item.label}</span>
                  {item.badge !== undefined ? (
                    <span className="project-tab__badge">{item.badge}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
  if (!trailing) return strip;
  return (
    <div className="project-tabs-row">
      {strip}
      <div className="project-tabs-row__trailing">{trailing}</div>
    </div>
  );
}
