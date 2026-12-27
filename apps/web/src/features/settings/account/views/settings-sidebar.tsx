'use client';

import type { ReactNode } from 'react';

import {
  SECTION_LABELS,
  type SettingsSection as SectionId,
} from '../../model/settings-types';
import {
  AlertTriangleIcon,
  AppearanceIcon,
  GithubIcon,
  UserIcon,
} from './settings-chrome';
import { settingsSidebarStyle } from './settings-layout';

function TeamIcon({ size = 14 }: Readonly<{ size?: number }>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function navButtonStateClass(isActive: boolean, isDanger: boolean): string {
  if (isActive && isDanger) return 'settings-nav-btn--active-danger';
  if (isActive) return 'settings-nav-btn--active';
  if (isDanger) return 'settings-nav-btn--inactive-danger';
  return 'settings-nav-btn--inactive';
}

function sectionIcon(sec: SectionId): ReactNode {
  if (sec === 'account') return <UserIcon size={14} />;
  if (sec === 'team') return <TeamIcon size={14} />;
  if (sec === 'appearance') return <AppearanceIcon size={14} />;
  if (sec === 'connections') return <GithubIcon size={14} />;
  return <AlertTriangleIcon size={14} />;
}

function SettingsNavButton({
  sec,
  isActive,
  onSelect,
}: Readonly<{
  sec: SectionId;
  isActive: boolean;
  onSelect: (sec: SectionId) => void;
}>) {
  const isDanger = sec === 'danger';
  return (
    <button
      key={sec}
      type="button"
      onClick={() => onSelect(sec)}
      aria-current={isActive ? 'true' : undefined}
      className={`settings-nav-btn ${navButtonStateClass(isActive, isDanger)}`}
    >
      {sectionIcon(sec)}
      {SECTION_LABELS[sec]}
    </button>
  );
}

export function SettingsSidebar({
  isCompactLayout,
  sections,
  activeSection,
  onSelectSection,
}: Readonly<{
  isCompactLayout: boolean;
  sections: readonly SectionId[];
  activeSection: SectionId;
  onSelectSection: (sec: SectionId) => void;
}>) {
  return (
    <nav
      className="settings-sidebar settings-sidebar-surface"
      aria-label="Settings sections"
      style={settingsSidebarStyle(isCompactLayout)}
    >
      {sections.map((sec) => (
        <SettingsNavButton
          key={sec}
          sec={sec}
          isActive={activeSection === sec}
          onSelect={onSelectSection}
        />
      ))}
    </nav>
  );
}
