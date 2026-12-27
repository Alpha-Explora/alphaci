import type { ReactNode } from 'react';

interface IconProps {
  size?: number;
}

function NavIcon({
  size = 16,
  children,
}: Readonly<IconProps & { children: ReactNode }>) {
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
      {children}
    </svg>
  );
}

export function DashboardIcon(props: Readonly<IconProps>) {
  return (
    <NavIcon {...props}>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </NavIcon>
  );
}

export function GuideNavIcon(props: Readonly<IconProps>) {
  return (
    <NavIcon {...props}>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </NavIcon>
  );
}

export function ProjectsIcon(props: Readonly<IconProps>) {
  return (
    <NavIcon {...props}>
      <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z" />
    </NavIcon>
  );
}

export function TeamsIcon(props: Readonly<IconProps>) {
  return (
    <NavIcon {...props}>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </NavIcon>
  );
}

export function HostsIcon(props: Readonly<IconProps>) {
  return (
    <NavIcon {...props}>
      <rect x="2" y="3" width="20" height="8" rx="2" />
      <rect x="2" y="13" width="20" height="8" rx="2" />
      <line x1="6" y1="7" x2="6.01" y2="7" />
      <line x1="6" y1="17" x2="6.01" y2="17" />
    </NavIcon>
  );
}

export function InboxIcon(props: Readonly<IconProps>) {
  return (
    <NavIcon {...props}>
      <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
      <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
    </NavIcon>
  );
}

export function ChecklistsIcon(props: Readonly<IconProps>) {
  return (
    <NavIcon {...props}>
      <path d="M9 11l2 2 4-4" />
      <path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1z" />
      <path d="M16 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2" />
      <line x1="9" y1="17" x2="15" y2="17" />
    </NavIcon>
  );
}

export function SettingsIcon(props: Readonly<IconProps>) {
  return (
    <NavIcon {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
    </NavIcon>
  );
}

export function AdminIcon(props: Readonly<IconProps>) {
  return (
    <NavIcon {...props}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="M9 12l2 2 4-4" />
    </NavIcon>
  );
}

export function SignOutIcon(props: Readonly<IconProps>) {
  return (
    <NavIcon {...props}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </NavIcon>
  );
}

export function PanelToggleIcon({
  open,
  ...props
}: Readonly<IconProps & { open: boolean }>) {
  return (
    <NavIcon {...props}>
      {open ? (
        <path d="m11 17-5-5 5-5M18 17l-5-5 5-5" />
      ) : (
        <path d="m6 17 5-5-5-5M13 17l5-5-5-5" />
      )}
    </NavIcon>
  );
}

export function PlusIcon(props: Readonly<IconProps>) {
  return (
    <NavIcon {...props}>
      <path d="M12 5v14M5 12h14" />
    </NavIcon>
  );
}

export function MenuIcon(props: Readonly<IconProps>) {
  return (
    <NavIcon {...props}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </NavIcon>
  );
}
