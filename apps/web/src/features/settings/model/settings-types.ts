export type SettingsSection =
  'account' | 'team' | 'appearance' | 'connections' | 'danger';

export const SECTION_LABELS: Record<SettingsSection, string> = {
  account: 'Account',
  team: 'Team',
  appearance: 'Appearance',
  connections: 'Connections',
  danger: 'Danger Zone',
};
