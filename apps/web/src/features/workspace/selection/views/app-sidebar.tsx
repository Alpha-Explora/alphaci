'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { BrandMark } from '@/shared/layout/brand-mark';

import {
  APP_ROLE_BADGE_LABELS,
  type SidebarMainItem,
  type WorkspaceAppRole,
} from '../model/workspace-types';
import type { SidebarPanel } from '../view-models/use-sidebar-panel';
import {
  AdminIcon,
  ChecklistsIcon,
  DashboardIcon,
  HostsIcon,
  InboxIcon,
  PanelToggleIcon,
  ProjectsIcon,
  SettingsIcon,
  TeamsIcon,
} from './nav-icons';
import { PanelResizer } from './panel-resizer';

interface NavItem {
  href: string;
  label: string;
  icon: (props: { size?: number }) => ReactNode;
  isActive: (pathname: string) => boolean;
}

const MAIN_ITEMS: Record<SidebarMainItem, NavItem> = {
  home: {
    href: '/home',
    label: 'Home',
    icon: DashboardIcon,
    isActive: (p) => p === '/home',
  },
  projects: {
    href: '/workflows',
    label: 'Projects',
    icon: ProjectsIcon,
    isActive: (p) => p === '/workflows' || p.startsWith('/projects/'),
  },
  teams: {
    href: '/teams',
    label: 'Teams',
    icon: TeamsIcon,
    isActive: (p) => p === '/teams' || p.startsWith('/groups'),
  },
  hosts: {
    href: '/hosts',
    label: 'Hosts',
    icon: HostsIcon,
    isActive: (p) => p === '/hosts',
  },
  checklists: {
    href: '/checklists',
    label: 'Checklists',
    icon: ChecklistsIcon,
    isActive: (p) => p === '/checklists',
  },
  inbox: {
    href: '/inbox',
    label: 'Inbox',
    icon: InboxIcon,
    isActive: (p) => p === '/inbox',
  },
};

const SETTINGS_ITEM: NavItem = {
  href: '/settings',
  label: 'Settings',
  icon: SettingsIcon,
  isActive: (p) => p === '/settings',
};

const ADMIN_ITEM: NavItem = {
  href: '/admin',
  label: 'Admin',
  icon: AdminIcon,
  isActive: (p) => p.startsWith('/admin'),
};

function SidebarLink({
  item,
  pathname,
  open,
  unread = 0,
  onNavigate,
}: Readonly<{
  item: NavItem;
  pathname: string;
  open: boolean;
  unread?: number;
  onNavigate: () => void;
}>) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      className="sidebar-nav-item"
      aria-current={item.isActive(pathname) ? 'page' : undefined}
      title={open ? undefined : item.label}
    >
      <span className="sidebar-nav-item-icon">
        <Icon size={16} />
      </span>
      <span className="sidebar-nav-item-label">{item.label}</span>
      {unread > 0 ? (
        <>
          <span className="sidebar-nav-dot" aria-hidden="true" />
          <span className="sidebar-nav-count" aria-label={`${unread} unread`}>
            {unread > 99 ? '99+' : unread}
          </span>
        </>
      ) : null}
    </Link>
  );
}

function SidebarIdentity({
  login,
  appRole,
}: Readonly<{ login: string; appRole: WorkspaceAppRole }>) {
  return (
    <p
      className="sidebar-identity"
      title={login + ' · ' + APP_ROLE_BADGE_LABELS[appRole]}
    >
      <span className="sidebar-identity-login">{login}</span>
      <span aria-hidden="true">·</span>
      <span className={`sidebar-role sidebar-role--${appRole}`}>
        {APP_ROLE_BADGE_LABELS[appRole]}
      </span>
    </p>
  );
}

export function AppSidebar({
  panel,
  pathname,
  guest,
  login,
  appRole,
  mainItems,
  isPlatformAdmin,
  unreadCount,
  teamName,
}: Readonly<{
  panel: SidebarPanel;
  pathname: string;
  guest: boolean;
  login: string;
  appRole: WorkspaceAppRole;
  mainItems: readonly SidebarMainItem[];
  isPlatformAdmin: boolean;
  unreadCount: number;
  teamName: ReactNode;
}>) {
  const { open } = panel;
  const link = { pathname, open, onNavigate: panel.closeFloating };
  return (
    <aside
      className="app-sidebar"
      aria-label="Primary navigation"
      tabIndex={-1}
    >
      <Link
        href="/home"
        className="sidebar-brand"
        aria-label="AlphaCI home"
        onClick={panel.closeFloating}
      >
        <BrandMark
          variant={open ? 'lockup' : 'icon'}
          height={open ? 30 : 26}
          decorative
        />
      </Link>
      {guest ? null : (
        <div className="sidebar-team">
          {teamName}
          <SidebarIdentity login={login} appRole={appRole} />
        </div>
      )}
      <nav className="sidebar-nav" aria-label="Primary">
        {mainItems.map((id) => (
          <SidebarLink
            key={id}
            item={MAIN_ITEMS[id]}
            unread={id === 'inbox' ? unreadCount : 0}
            {...link}
          />
        ))}
        {guest ? null : (
          <>
            <span className="sidebar-divider" aria-hidden="true" />
            <SidebarLink item={SETTINGS_ITEM} {...link} />
          </>
        )}
        {isPlatformAdmin ? <SidebarLink item={ADMIN_ITEM} {...link} /> : null}
      </nav>
      <div className="sidebar-foot">
        <p className="sidebar-byline">by Alphaexplora</p>
        <button
          type="button"
          className="sidebar-toggle"
          aria-label={open ? 'Collapse panel' : 'Expand panel'}
          aria-expanded={open}
          title={open ? 'Collapse panel (Ctrl+B)' : 'Expand panel (Ctrl+B)'}
          onClick={panel.toggle}
        >
          <PanelToggleIcon open={open} size={16} />
        </button>
      </div>
      {open && panel.docked ? (
        <PanelResizer width={panel.width} onResize={panel.setWidth} />
      ) : null}
    </aside>
  );
}
