import { canManageTeamSettings } from '@/features/teams';

import type { SettingsSection } from './settings-types';

export const NAME_MAX = 60;

const TEAM_LEAD_APP_ROLES: ReadonlySet<string> = new Set(['lead', 'admin']);

export function canSeeTeamSettingsTab(
  teamRole: string | null | undefined,
  appRole: string | null | undefined,
): boolean {
  if (!teamRole) return false;
  return (
    canManageTeamSettings(teamRole) || TEAM_LEAD_APP_ROLES.has(appRole ?? '')
  );
}

export function canDeleteAccount(
  typed: string,
  login: string | undefined,
): boolean {
  return Boolean(login) && typed === login;
}

export function settingsNavSections(canManageTeam: boolean): SettingsSection[] {
  return [
    'account',
    ...(canManageTeam ? (['team'] as const) : []),
    'appearance',
    'connections',
    'danger',
  ];
}

const SECTIONS: ReadonlySet<string> = new Set<SettingsSection>([
  'account',
  'team',
  'appearance',
  'connections',
  'danger',
]);

export function settingsSectionFromSearch(search: string): SettingsSection {
  const tab = new URLSearchParams(search).get('tab') ?? '';
  return SECTIONS.has(tab) ? (tab as SettingsSection) : 'account';
}

export function visibleSettingsSection(
  active: SettingsSection,
  canManageTeam: boolean,
): SettingsSection {
  return active === 'team' && !canManageTeam ? 'account' : active;
}
