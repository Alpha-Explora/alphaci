import type { ReactNode } from 'react';

import type { TestCaseStatus } from '../../model/test-case-types';

function Icon({ children }: Readonly<{ children: ReactNode }>) {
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

export function PlusIcon() {
  return (
    <Icon>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  );
}

export function ImageIcon() {
  return (
    <Icon>
      <path d="M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM4 16l4.5-4.5 5 5M13 14l2.5-2.5L20 16M9 8.5h.01" />
    </Icon>
  );
}

export function CommentIcon() {
  return (
    <Icon>
      <path d="M20 4H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h3v4l5-4h8a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1Z" />
    </Icon>
  );
}

export function UrgentIcon() {
  return (
    <Icon>
      <path d="M5 21V4M5 4h13l-3 4.5L18 13H5" fill="currentColor" />
    </Icon>
  );
}

export function CloseIcon() {
  return (
    <Icon>
      <path d="M18 6 6 18M6 6l12 12" />
    </Icon>
  );
}

export function UpIcon() {
  return (
    <Icon>
      <path d="m18 15-6-6-6 6" />
    </Icon>
  );
}

export function DownIcon() {
  return (
    <Icon>
      <path d="m6 9 6 6 6-6" />
    </Icon>
  );
}

export function FoldIcon() {
  return (
    <Icon>
      <path d="m11 17-5-5 5-5M18 17l-5-5 5-5" />
    </Icon>
  );
}

export function MoreIcon() {
  return (
    <Icon>
      <circle cx="4" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="20" cy="12" r="1.2" />
    </Icon>
  );
}

export function TrashIcon() {
  return (
    <Icon>
      <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
    </Icon>
  );
}

const TEST_CASE_MARKS: Readonly<Record<TestCaseStatus, string>> = {
  pending: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14',
  passed: 'm5 12 5 5 9-10',
  failed: 'M18 6 6 18M6 6l12 12',
  blocked: 'M12 5v8M12 18v.5',
  not_applicable: 'M6 12h12',
};

export function TestCaseIcon({ status }: Readonly<{ status: TestCaseStatus }>) {
  return (
    <Icon>
      <path d={TEST_CASE_MARKS[status]} />
    </Icon>
  );
}
