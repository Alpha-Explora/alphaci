'use client';

import { SelectedTeamSettings } from '@/features/teams/settings';

import { SettingsSection, UserIcon } from './settings-chrome';

export function SettingsTeamSection({
  teamName,
}: Readonly<{ teamName: string | null }>) {
  return (
    <SettingsSection
      icon={<UserIcon />}
      title={teamName ? `Team · ${teamName}` : 'Team'}
      index={0}
    >
      <SelectedTeamSettings />
    </SettingsSection>
  );
}
