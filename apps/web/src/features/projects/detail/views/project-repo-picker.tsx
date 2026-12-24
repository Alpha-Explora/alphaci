'use client';

import './project-repo-picker.css';

import Link from 'next/link';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import { useDismiss } from '@/shared/browser/use-dismiss';
import { PageSwitcher } from '@/shared/layout/page-strip';

import type { ProjectDetailTab } from '../model/project-detail-tab-rules';
import {
  matchingRepositories,
  REPO_SEARCH_FROM,
  switchHref,
  UNLINKED_REPO_HINT,
} from '../model/project-folder-rules';
import type { RepoSwitchOption } from '../model/project-folder-types';

const STEPS: Readonly<Record<string, 1 | -1>> = { ArrowDown: 1, ArrowUp: -1 };

function moveFocus(event: KeyboardEvent<HTMLElement>) {
  const step = STEPS[event.key];
  if (!step) return;
  const stops = [
    ...event.currentTarget.querySelectorAll<HTMLElement>('input, a'),
  ];
  const at = stops.indexOf(document.activeElement as HTMLElement);
  event.preventDefault();
  stops[(at + step + stops.length) % stops.length]?.focus();
}

function OptionText({ option }: Readonly<{ option: RepoSwitchOption }>) {
  return (
    <>
      <span className="repo-picker__name">{option.label}</span>
      {option.roleLabel ? (
        <span className="repo-picker__role">{option.roleLabel}</span>
      ) : null}
    </>
  );
}

function CheckMark() {
  return (
    <svg
      className="repo-picker__check"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

function RepoList({
  options,
  hrefOf,
  onPick,
}: Readonly<{
  options: ReadonlyArray<RepoSwitchOption>;
  hrefOf: (projectId: string) => string;
  onPick: () => void;
}>): ReactNode {
  return (
    <ul className="repo-picker__list">
      {options.map((option) => (
        <li key={option.key}>
          {option.projectId === null ? (
            <span className="repo-picker__option" data-unlinked="true">
              <OptionText option={option} />
              <small>{UNLINKED_REPO_HINT}</small>
            </span>
          ) : (
            <Link
              className="repo-picker__option"
              href={hrefOf(option.projectId)}
              aria-current={option.current ? 'page' : undefined}
              onClick={onPick}
            >
              <OptionText option={option} />
              {option.current ? <CheckMark /> : null}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ProjectRepoPicker({
  options,
  projectName,
  currentTab,
  visibleTabs,
}: Readonly<{
  options: ReadonlyArray<RepoSwitchOption>;
  projectName: string;
  currentTab: ProjectDetailTab;
  visibleTabs: ReadonlyArray<ProjectDetailTab>;
}>) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const current = options.find((option) => option.current);
  const searchable = options.length >= REPO_SEARCH_FROM;
  const shown = matchingRepositories(options, search);

  useEffect(() => {
    if (!open) return;
    root.current
      ?.querySelector<HTMLElement>('input, a[aria-current], a')
      ?.focus();
  }, [open]);

  useDismiss(open, root, (reason) => {
    setOpen(false);
    if (reason === 'escape') trigger.current?.focus();
  });

  function toggle() {
    setSearch('');
    setOpen(!open);
  }

  return (
    <PageSwitcher>
      <div
        className="repo-picker"
        ref={root}
        onBlur={(event) => {
          const next = event.relatedTarget;
          if (next && !event.currentTarget.contains(next)) setOpen(false);
        }}
      >
        <button
          ref={trigger}
          type="button"
          className="repo-picker__trigger"
          aria-label={`Repository: ${current?.label ?? 'choose one'}`}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={toggle}
        >
          <span className="repo-picker__name">
            {current?.label ?? 'Choose a repository'}
          </span>
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
        {open ? (
          <nav
            className="repo-picker__panel"
            id={panelId}
            aria-label={`Repositories in ${projectName}`}
            onKeyDown={moveFocus}
          >
            {searchable ? (
              <input
                type="search"
                className="repo-picker__search"
                aria-label="Search repositories"
                placeholder="Search repositories"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            ) : null}
            {shown.length > 0 ? (
              <RepoList
                options={shown}
                hrefOf={(projectId) =>
                  switchHref(projectId, `#${currentTab}`, visibleTabs)
                }
                onPick={() => setOpen(false)}
              />
            ) : (
              <p className="repo-picker__empty">No repository matches.</p>
            )}
          </nav>
        ) : null}
      </div>
    </PageSwitcher>
  );
}
